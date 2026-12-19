-- Reuse successful first-conversation inserts. A concurrent winner still
-- requires a new statement and a row lock. No change to message DML.
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '10s';

DO $migration$
DECLARE
  v_target record;
  v_original text;
  v_definition text;
  v_body text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.whatsapp_messages'::regclass
      AND c.confrelid = 'public.whatsapp_conversations'::regclass
      AND c.convalidated AND NOT c.condeferrable
      AND pg_catalog.pg_get_constraintdef(c.oid) =
        'FOREIGN KEY (conversation_id) REFERENCES whatsapp_conversations(id) ON DELETE CASCADE'
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger AS t
    WHERE t.tgrelid = 'public.whatsapp_conversations'::regclass
      AND NOT t.tgisinternal AND (t.tgtype & 4) <> 0
      AND (t.tgfoid <> 'private.broadcast_table_refresh()'::regprocedure OR t.tgtype <> 28)
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_rewrite AS r
    WHERE r.ev_class = 'public.whatsapp_conversations'::regclass
  ) THEN
    RAISE EXCEPTION 'Recheck conversation integrity and insert side effects';
  END IF;

  FOR v_target IN
    SELECT * FROM (VALUES
      ('public.customer_support_receive_message_echo(text,text,text,text,text,text,jsonb)'::regprocedure, 'c5b94bcfb1bdb3829710adf4563d66ff', true),
      ('public.customer_support_receive_message(text,text,text,text,text,text,jsonb)'::regprocedure, 'b9bd94943ba9ffddaa8dae73aa03ced3', false)
    ) AS targets(fn, body_hash, is_echo)
  LOOP
    SELECT p.prosrc, pg_catalog.pg_get_functiondef(p.oid) INTO v_original, v_definition
    FROM pg_catalog.pg_proc AS p
    WHERE p.oid = v_target.fn
      AND NOT p.prosecdef AND p.provolatile = 'v' AND NOT p.proisstrict
      AND p.proconfig = ARRAY['search_path=""', 'statement_timeout=10s', 'lock_timeout=5s']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE');
    v_body := pg_catalog.replace(v_original, E'\r\n', E'\n');
    IF pg_catalog.md5(v_body) IS DISTINCT FROM v_target.body_hash THEN
      RAISE EXCEPTION 'Unexpected receipt function or access for %', v_target.fn;
    END IF;

    v_body := pg_catalog.replace(v_body,
      $old$    -- A concurrent first message can win the insert. In either case,
    -- read and lock the winning row in a separate statement.$old$,
      $new$    -- Our new row is already protected by this transaction. Only a conflict
    -- needs a fresh statement to see and lock the winning conversation.$new$);
    IF v_target.is_echo THEN
      v_body := pg_catalog.replace(v_body,
      $old$    RETURNING channel = 'whatsapp'$old$,
      $new$    RETURNING id, channel = 'whatsapp'$new$);
      v_body := pg_catalog.replace(v_body,
      $old$    INTO v_created_complete;

    SELECT id INTO STRICT v_conversation
    FROM public.whatsapp_conversations
    WHERE business_phone_number_id = p_business_phone_number_id
      AND contact_wa_id = p_contact_wa_id
    FOR UPDATE;$old$,
      $new$      AS created_complete
    INTO v_conversation;

    IF FOUND THEN
      v_created_complete := v_conversation.created_complete;
    ELSE
      SELECT id INTO STRICT v_conversation
      FROM public.whatsapp_conversations
      WHERE business_phone_number_id = p_business_phone_number_id
        AND contact_wa_id = p_contact_wa_id
      FOR UPDATE;
    END IF;$new$);
      IF pg_catalog.strpos(v_body, 'RETURNING id, channel =') = 0
        OR pg_catalog.strpos(v_body, 'v_conversation.created_complete') = 0 THEN
        RAISE EXCEPTION 'Echo projection did not match';
      END IF;
    ELSE
      v_body := pg_catalog.replace(v_body,
      $old$  v_message_was_already_read boolean := false;$old$,
      $new$  v_created_here boolean := false;
  v_message_was_already_read boolean := false;$new$);
      v_body := pg_catalog.replace(v_body,
      $old$    ON CONFLICT (business_phone_number_id, contact_wa_id) DO NOTHING;

    SELECT id, channel, is_archived, tags INTO STRICT v_conversation FROM public.whatsapp_conversations
      WHERE business_phone_number_id = p_business_phone_number_id AND contact_wa_id = p_contact_wa_id
      FOR UPDATE;$old$,
      $new$    ON CONFLICT (business_phone_number_id, contact_wa_id) DO NOTHING
    RETURNING id, channel, is_archived, tags INTO v_conversation;

    v_created_here := FOUND;
    IF NOT v_created_here THEN
      SELECT id, channel, is_archived, tags INTO STRICT v_conversation FROM public.whatsapp_conversations
        WHERE business_phone_number_id = p_business_phone_number_id AND contact_wa_id = p_contact_wa_id
        FOR UPDATE;
    END IF;$new$);
      v_body := pg_catalog.replace(v_body,
      $old$  IF v_conversation.channel = 'whatsapp' THEN
    SELECT max(outbound.timestamp)$old$,
      $new$  -- The immediate conversation FK precludes a previous outbound message
  -- for a row just inserted here. Existing conversations still use the lock.
  IF NOT v_created_here AND v_conversation.channel = 'whatsapp' THEN
    SELECT max(outbound.timestamp)$new$);
      IF pg_catalog.strpos(v_body, 'RETURNING id, channel, is_archived, tags') = 0
        OR pg_catalog.strpos(v_body, 'v_created_here := FOUND') = 0
        OR pg_catalog.strpos(v_body, 'IF NOT v_created_here AND') = 0 THEN
        RAISE EXCEPTION 'Inbound projection did not match';
      END IF;
    END IF;

    EXECUTE pg_catalog.replace(v_definition, v_original, v_body);
    IF (SELECT p.prosrc FROM pg_catalog.pg_proc AS p WHERE p.oid = v_target.fn) IS DISTINCT FROM v_body THEN
      RAISE EXCEPTION 'Receipt function installation mismatch';
    END IF;
  END LOOP;
END;
$migration$;

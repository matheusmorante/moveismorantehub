-- Avoid a duplicate conversation write and a second list refresh on the
-- first WhatsApp Business echo. Leave the message and read receipts intact.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.customer_support_receive_message_echo(text,text,text,text,text,text,jsonb)'::pg_catalog.regprocedure
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = '69f23e317ab47f8e2439778e7dd15f3a'
      AND NOT p.prosecdef AND p.provolatile = 'v' AND NOT p.proisstrict
      AND p.proconfig = ARRAY['search_path=""', 'statement_timeout=10s', 'lock_timeout=5s']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
      AND pg_catalog.has_table_privilege('service_role', 'public.whatsapp_conversations', 'SELECT')
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.whatsapp_conversations'::pg_catalog.regclass
      AND c.contype = 'u' AND c.convalidated AND NOT c.condeferrable
      AND pg_catalog.pg_get_constraintdef(c.oid) = 'UNIQUE (business_phone_number_id, contact_wa_id)'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.whatsapp_messages'::pg_catalog.regclass
      AND c.confrelid = 'public.whatsapp_conversations'::pg_catalog.regclass
      AND c.conname = 'whatsapp_messages_conversation_id_fkey'
      AND c.contype = 'f' AND c.convalidated AND NOT c.condeferrable
  ) THEN
    RAISE EXCEPTION 'Review the WhatsApp echo function, permissions and keys';
  END IF;

  -- A new side effect on conversation updates or message inserts could
  -- require the second write. Confirm the reviewed triggers are in place.
  IF EXISTS (
    WITH actual AS (
      SELECT t.tgname::text AS name, t.tgtype AS kind, t.tgenabled AS enabled,
             pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) AS body
      FROM pg_catalog.pg_trigger AS t
      JOIN pg_catalog.pg_proc AS p ON p.oid = t.tgfoid
      WHERE NOT t.tgisinternal AND (
        (t.tgrelid = 'public.whatsapp_conversations'::pg_catalog.regclass AND (t.tgtype & 20) <> 0)
        OR (t.tgrelid = 'public.whatsapp_messages'::pg_catalog.regclass AND (t.tgtype & 4) <> 0)
      )
    )
    SELECT 1 FROM actual FULL JOIN (VALUES
      ('customer_support_test_conversation_guard', 27, 'a73be9c1ae03e007692e61a3c06d8a1a'),
      ('erp_whatsapp_conversations_broadcast_refresh', 28, '5ea534d8a6852c2d5acc9030e4363355'),
      ('customer_support_mark_prior_inbound_messages_read', 21, '7816b7f3248fbd91f6470a54a14af416'),
      ('customer_support_test_message_guard', 31, 'a73be9c1ae03e007692e61a3c06d8a1a'),
      ('erp_whatsapp_messages_broadcast_change', 29, '7978ab1b8632088406eeb269ffe57c38'),
      ('stamp_support_message_change', 23, '4b0b3e4d6e41782ef840288a8755baa0')
    ) AS expected(name, kind, body) USING (name, kind, body)
    WHERE actual.enabled IS DISTINCT FROM 'O' OR expected.name IS NULL
  ) THEN
    RAISE EXCEPTION 'Review WhatsApp trigger effects before removing the redundant update';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.customer_support_receive_message_echo(p_business_phone_number_id text, p_contact_wa_id text, p_contact_phone text, p_contact_name text, p_customer_id text, p_customer_link_status text, p_message jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
 SET statement_timeout TO '10s'
 SET lock_timeout TO '5s'
AS $function$
DECLARE
  v_conversation record;
  v_created_complete boolean := false;
  v_existing_message record;
  v_message_id uuid;
  v_wamid text := p_message->>'api_message_id';
  v_timestamp timestamptz;
BEGIN
  IF nullif(btrim(p_business_phone_number_id), '') IS NULL
    OR nullif(btrim(p_contact_wa_id), '') IS NULL
    OR nullif(btrim(p_contact_phone), '') IS NULL
    OR jsonb_typeof(p_message) IS DISTINCT FROM 'object'
    OR nullif(btrim(v_wamid), '') IS NULL
    OR coalesce(p_message->>'message_type', '') NOT IN
      ('text','image','document','audio','video','interactive','sticker','location','contacts','unsupported')
    OR nullif(p_message->>'timestamp', '') IS NULL
    OR coalesce(p_customer_link_status, '') NOT IN ('unlinked','ambiguous','auto_matched')
    OR (p_customer_id IS NOT NULL AND p_customer_link_status <> 'auto_matched')
    OR (p_customer_link_status = 'auto_matched' AND p_customer_id IS NULL) THEN
    RAISE EXCEPTION 'Mensagem enviada pelo app inválida.' USING ERRCODE = '22023';
  END IF;
  v_timestamp := (p_message->>'timestamp')::timestamptz;
  IF NOT isfinite(v_timestamp) THEN
    RAISE EXCEPTION 'Data da mensagem enviada pelo app inválida.' USING ERRCODE = '22023';
  END IF;

  SELECT id, conversation_id, direction, raw_payload->>'source' AS message_source INTO v_existing_message
  FROM public.whatsapp_messages WHERE api_message_id = v_wamid;
  IF FOUND THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.whatsapp_conversations
      WHERE id = v_existing_message.conversation_id
        AND business_phone_number_id = p_business_phone_number_id
        AND contact_wa_id = p_contact_wa_id
    ) OR v_existing_message.direction <> 'outbound'
      OR v_existing_message.message_source IS DISTINCT FROM 'whatsapp_business_app' THEN
      RAISE EXCEPTION 'Identidade da mensagem enviada pelo app conflitante.' USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object('conversation_id', v_existing_message.conversation_id,
      'message_id', v_existing_message.id, 'inserted', false);
  END IF;

  -- An INSERT with no rows still broadcasts a statement-level refresh.
  -- Lock an existing conversation directly. Its final UPDATE sends the refresh.
  SELECT id INTO v_conversation
  FROM public.whatsapp_conversations
  WHERE business_phone_number_id = p_business_phone_number_id
    AND contact_wa_id = p_contact_wa_id
  FOR UPDATE;

  IF NOT FOUND THEN
    -- A concurrent first message can win the insert. In either case,
    -- read and lock the winning row in a separate statement.
    INSERT INTO public.whatsapp_conversations(
      business_phone_number_id, contact_wa_id, contact_phone, contact_name,
      customer_id, customer_link_status, last_message_at, last_message_text,
      unread_count, is_archived
    )
    VALUES (
      p_business_phone_number_id, p_contact_wa_id, p_contact_phone, p_contact_name,
      p_customer_id, p_customer_link_status, v_timestamp, p_message->>'text_content',
      0, false
    )
    ON CONFLICT (business_phone_number_id, contact_wa_id) DO NOTHING
    -- Only an insert by this call can qualify. A conflict returns no row.
    RETURNING channel = 'whatsapp'
      AND business_phone_number_id NOT LIKE 'test-artifact:%'
      AND contact_name IS NOT DISTINCT FROM coalesce(nullif(btrim(p_contact_name), ''), contact_name)
      AND customer_id IS NOT DISTINCT FROM p_customer_id
      AND customer_link_status = p_customer_link_status
      AND last_message_at = v_timestamp
      AND last_message_text IS NOT DISTINCT FROM (p_message->>'text_content')
      AND updated_at = now()
    INTO v_created_complete;

    SELECT id INTO STRICT v_conversation
    FROM public.whatsapp_conversations
    WHERE business_phone_number_id = p_business_phone_number_id
      AND contact_wa_id = p_contact_wa_id
    FOR UPDATE;
  END IF;

  INSERT INTO public.whatsapp_messages(
    conversation_id, api_message_id, direction, message_type, text_content,
    media_id, media_mime_type, media_filename, media_caption, reply_to_wamid,
    error_code, failure_reason, status, raw_payload, timestamp
  )
  VALUES (
    v_conversation.id, v_wamid, 'outbound', p_message->>'message_type', p_message->>'text_content',
    p_message->>'media_id', p_message->>'media_mime_type', p_message->>'media_filename',
    p_message->>'media_caption', p_message->>'reply_to_wamid',
    nullif(btrim(p_message->>'error_code'), ''), nullif(btrim(p_message->>'failure_reason'), ''), 'sent',
    coalesce(
      CASE WHEN jsonb_typeof(p_message->'raw_payload') = 'object'
        THEN p_message->'raw_payload' ELSE '{}'::jsonb END,
      '{}'::jsonb
    ) || jsonb_build_object('source', 'whatsapp_business_app', 'author_name', 'WhatsApp Business (celular)'),
    v_timestamp
  )
  ON CONFLICT (api_message_id) DO NOTHING
  RETURNING id INTO v_message_id;

  IF v_message_id IS NULL THEN
    SELECT id, conversation_id, direction, raw_payload->>'source' AS message_source INTO STRICT v_existing_message
    FROM public.whatsapp_messages WHERE api_message_id = v_wamid;
    IF v_existing_message.conversation_id <> v_conversation.id
      OR v_existing_message.direction <> 'outbound'
      OR v_existing_message.message_source IS DISTINCT FROM 'whatsapp_business_app' THEN
      RAISE EXCEPTION 'Identidade da mensagem enviada pelo app conflitante.' USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object('conversation_id', v_conversation.id,
      'message_id', v_existing_message.id, 'inserted', false);
  END IF;

  -- The insert already broadcasts a refresh. Avoid the second write only
  -- when the new conversation already has every final field.
  IF v_created_complete IS NOT TRUE THEN
    UPDATE public.whatsapp_conversations SET
      contact_name = coalesce(nullif(btrim(p_contact_name), ''), contact_name),
      customer_id = CASE WHEN customer_id IS NULL AND customer_link_status <> 'manually_linked'
        THEN p_customer_id ELSE customer_id END,
      customer_link_status = CASE WHEN customer_id IS NULL AND customer_link_status <> 'manually_linked'
        THEN p_customer_link_status ELSE customer_link_status END,
      last_message_text = CASE WHEN v_timestamp >= last_message_at
        THEN p_message->>'text_content' ELSE last_message_text END,
      last_message_at = greatest(last_message_at, v_timestamp),
      updated_at = now()
    WHERE id = v_conversation.id;
  END IF;

  RETURN jsonb_build_object('conversation_id', v_conversation.id,
    'message_id', v_message_id, 'inserted', true);
END;
$function$;

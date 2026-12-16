-- Limit receipt lookups to identifiers, routing state and the applicable time range.
-- Keep duplicate and concurrent message handling, locks and job recovery intact.
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '5s';

DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('public.customer_support_receive_message(text,text,text,text,text,text,jsonb)'::pg_catalog.regprocedure, '3dd02d573e166dedfddae8515e7e7ed1'),
      ('public.customer_support_receive_message_echo(text,text,text,text,text,text,jsonb)'::pg_catalog.regprocedure, '4253ac6fee450c784f906d4c9eb72a94'),
      ('public.customer_support_receive_message_with_ai_job(text,text,text,text,text,text,jsonb)'::pg_catalog.regprocedure, 'e24d9d04d365a243ad499d63a2c7bb81'),
      ('public.customer_support_mark_prior_inbound_messages_read()'::pg_catalog.regprocedure, '7816b7f3248fbd91f6470a54a14af416')
    ) AS expected(fn, body_hash)
    LEFT JOIN pg_catalog.pg_proc AS p ON p.oid = expected.fn
    WHERE pg_catalog.md5(p.prosrc) IS DISTINCT FROM expected.body_hash
  ) THEN
    RAISE EXCEPTION 'Recheck WhatsApp receipt functions before changing read paths';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.customer_support_receive_message(p_business_phone_number_id text, p_contact_wa_id text, p_contact_phone text, p_contact_name text, p_customer_id text, p_customer_link_status text, p_message jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
 SET statement_timeout TO '10s'
 SET lock_timeout TO '5s'
AS $function$
DECLARE
  v_conversation record;
  v_existing_message record;
  v_message_id uuid;
  v_wamid text := p_message->>'api_message_id';
  v_timestamp timestamptz;
  v_last_outbound_at timestamptz;
  v_message_was_already_read boolean := false;
  v_previous_status text;
  v_tags text[];
  v_reopened boolean;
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
    RAISE EXCEPTION 'Mensagem recebida inválida.' USING ERRCODE = '22023';
  END IF;
  v_timestamp := (p_message->>'timestamp')::timestamptz;
  IF NOT isfinite(v_timestamp) THEN
    RAISE EXCEPTION 'Data da mensagem inválida.' USING ERRCODE = '22023';
  END IF;

  SELECT id, conversation_id, direction INTO v_existing_message
  FROM public.whatsapp_messages WHERE api_message_id = v_wamid;
  IF FOUND THEN
    IF NOT EXISTS (SELECT 1 FROM public.whatsapp_conversations
      WHERE id = v_existing_message.conversation_id
        AND business_phone_number_id = p_business_phone_number_id AND contact_wa_id = p_contact_wa_id)
      OR v_existing_message.direction <> 'inbound' THEN
      RAISE EXCEPTION 'Identidade da mensagem recebida conflitante.' USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object('conversation_id', v_existing_message.conversation_id,
      'message_id', v_existing_message.id, 'inserted', false, 'reopened', false);
  END IF;

  -- A concurrent first message may create this conversation while we wait.
  -- The unique channel/contact constraint resolves that race without a new ID.
  INSERT INTO public.whatsapp_conversations(business_phone_number_id, contact_wa_id,
    contact_phone, contact_name, customer_id, customer_link_status,
    last_message_at, last_customer_message_at, unread_count, is_archived)
  VALUES (p_business_phone_number_id, p_contact_wa_id, p_contact_phone, p_contact_name,
    p_customer_id, p_customer_link_status, v_timestamp, v_timestamp, 0, false)
  ON CONFLICT (business_phone_number_id, contact_wa_id) DO NOTHING;

  -- Same row lock as manual status/assignment and outbound read receipts.
  SELECT id, channel, is_archived, tags INTO STRICT v_conversation FROM public.whatsapp_conversations
    WHERE business_phone_number_id = p_business_phone_number_id AND contact_wa_id = p_contact_wa_id
    FOR UPDATE;

  -- A delayed webhook for an older message must respect a reply sent from any device.
  IF v_conversation.channel = 'whatsapp' THEN
    SELECT max(outbound.timestamp) INTO v_last_outbound_at
    FROM public.whatsapp_messages AS outbound
    WHERE outbound.conversation_id = v_conversation.id
      -- An earlier reply can never mark this inbound message as read.
      AND outbound.timestamp >= v_timestamp
      AND outbound.direction = 'outbound'
      AND outbound.message_type <> 'system_event'
      AND outbound.status IN ('sent', 'delivered', 'read')
      AND outbound.raw_payload->>'test_sender' IS DISTINCT FROM 'true';

    v_message_was_already_read := v_last_outbound_at IS NOT NULL
      AND v_timestamp <= v_last_outbound_at;
  END IF;

  INSERT INTO public.whatsapp_messages(conversation_id, api_message_id, direction,
    message_type, text_content, media_id, media_mime_type, media_filename,
    media_caption, reply_to_wamid, error_code, failure_reason, raw_payload, status, timestamp)
  VALUES (v_conversation.id, v_wamid, 'inbound', p_message->>'message_type',
    p_message->>'text_content', p_message->>'media_id', p_message->>'media_mime_type',
    p_message->>'media_filename', p_message->>'media_caption', p_message->>'reply_to_wamid',
    p_message->>'error_code', p_message->>'failure_reason',
    nullif(p_message->'raw_payload', 'null'::jsonb),
    CASE WHEN v_message_was_already_read THEN 'read' ELSE 'received' END,
    v_timestamp)
  ON CONFLICT (api_message_id) DO NOTHING
  RETURNING id INTO v_message_id;

  IF v_message_id IS NULL THEN
    SELECT id, conversation_id, direction INTO STRICT v_existing_message
    FROM public.whatsapp_messages WHERE api_message_id = v_wamid;
    IF v_existing_message.conversation_id <> v_conversation.id OR v_existing_message.direction <> 'inbound' THEN
      -- Roll back a newly created conversation too if another contact/channel
      -- tried to reuse the same provider ID.
      RAISE EXCEPTION 'Identidade da mensagem recebida conflitante.' USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object('conversation_id', v_conversation.id,
      'message_id', v_existing_message.id, 'inserted', false, 'reopened', false);
  END IF;

  v_previous_status := CASE
    WHEN v_conversation.is_archived OR 'status:closed' = ANY(coalesce(v_conversation.tags, ARRAY[]::text[])) THEN 'closed'
    WHEN 'status:snoozed' = ANY(coalesce(v_conversation.tags, ARRAY[]::text[])) THEN 'snoozed'
    ELSE 'open' END;
  v_reopened := NOT v_message_was_already_read AND v_previous_status <> 'open';
  v_tags := array_remove(array_remove(coalesce(v_conversation.tags, ARRAY[]::text[]), 'status:closed'), 'status:snoozed');

  UPDATE public.whatsapp_conversations SET
    contact_name = coalesce(nullif(btrim(p_contact_name), ''), contact_name),
    customer_id = CASE WHEN customer_id IS NULL AND customer_link_status <> 'manually_linked'
      THEN p_customer_id ELSE customer_id END,
    customer_link_status = CASE WHEN customer_id IS NULL AND customer_link_status <> 'manually_linked'
      THEN p_customer_link_status ELSE customer_link_status END,
    last_message_text = CASE WHEN v_timestamp >= last_message_at THEN p_message->>'text_content' ELSE last_message_text END,
    last_message_at = greatest(last_message_at, v_timestamp),
    last_customer_message_at = greatest(last_customer_message_at, v_timestamp),
    unread_count = unread_count + CASE WHEN v_message_was_already_read THEN 0 ELSE 1 END,
    is_archived = CASE WHEN v_message_was_already_read THEN is_archived ELSE false END,
    tags = CASE WHEN v_message_was_already_read THEN tags ELSE v_tags END,
    updated_at = now()
  WHERE id = v_conversation.id;

  IF v_reopened THEN
    INSERT INTO public.whatsapp_messages(conversation_id, direction, message_type, text_content, status, raw_payload, timestamp)
    VALUES (v_conversation.id, 'outbound', 'system_event',
      'Atendimento reaberto após nova mensagem do cliente.', 'received',
      jsonb_build_object('event', 'status', 'status', 'open', 'author_name', 'Sistema',
        'reason', 'inbound_message', 'previous_status', v_previous_status,
        'source_message_id', v_message_id, 'source_api_message_id', v_wamid), now());
  END IF;
  RETURN jsonb_build_object('conversation_id', v_conversation.id,
    'message_id', v_message_id, 'inserted', true, 'reopened', v_reopened);
END;
$function$;

CREATE OR REPLACE FUNCTION public.customer_support_receive_message_echo(p_business_phone_number_id text, p_contact_wa_id text, p_contact_phone text, p_contact_name text, p_customer_id text, p_customer_link_status text, p_message jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
 SET statement_timeout TO '10s'
 SET lock_timeout TO '5s'
AS $function$
DECLARE
  v_conversation record;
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
  ON CONFLICT (business_phone_number_id, contact_wa_id) DO NOTHING;

  SELECT id INTO STRICT v_conversation
  FROM public.whatsapp_conversations
  WHERE business_phone_number_id = p_business_phone_number_id
    AND contact_wa_id = p_contact_wa_id
  FOR UPDATE;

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

  RETURN jsonb_build_object('conversation_id', v_conversation.id,
    'message_id', v_message_id, 'inserted', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.customer_support_receive_message_with_ai_job(p_business_phone_number_id text, p_contact_wa_id text, p_contact_phone text, p_contact_name text, p_customer_id text, p_customer_link_status text, p_message jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_receipt jsonb; v_job uuid;
BEGIN
  v_receipt := public.customer_support_receive_message(p_business_phone_number_id, p_contact_wa_id,
    p_contact_phone, p_contact_name, p_customer_id, p_customer_link_status, p_message);
  IF p_message->>'message_type' = 'text' AND nullif(btrim(p_message->>'text_content'), '') IS NOT NULL THEN
    IF (v_receipt->>'inserted')::boolean THEN
      INSERT INTO public.whatsapp_ai_message_jobs(message_id, conversation_id)
      VALUES ((v_receipt->>'message_id')::uuid, (v_receipt->>'conversation_id')::uuid)
      ON CONFLICT (message_id) DO NOTHING
      RETURNING id INTO v_job;
    END IF;
    -- Redelivery or a conflict still needs the durable job created earlier.
    IF v_job IS NULL THEN
      SELECT id INTO v_job FROM public.whatsapp_ai_message_jobs
      WHERE message_id = (v_receipt->>'message_id')::uuid;
    END IF;
  END IF;
  RETURN v_receipt || jsonb_build_object('ai_job_id', v_job);
END;
$function$;

-- Only pending inbound messages qualify for the existing read-through
-- trigger. Preserve the general history index for all other message reads.
CREATE INDEX idx_whatsapp_received_conversation_time
  ON public.whatsapp_messages (conversation_id, "timestamp")
  WHERE direction = 'inbound' AND status = 'received';

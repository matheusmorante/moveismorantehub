BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE OR REPLACE FUNCTION private.broadcast_whatsapp_message_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_conv_id uuid;
  v_row_json jsonb;
  v_payload jsonb;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN
    RETURN NULL;
  END IF;

  v_conv_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.conversation_id ELSE NEW.conversation_id END;
  IF v_conv_id IS NULL THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_payload := pg_catalog.jsonb_build_object(
      'eventType', TG_OP,
      'conversation_id', v_conv_id
    );
  ELSE
    v_row_json := pg_catalog.to_jsonb(NEW);
    IF pg_catalog.octet_length(v_row_json::text) <= 65536 THEN
      v_payload := pg_catalog.jsonb_build_object(
        'eventType', TG_OP,
        'new', v_row_json
      );
    ELSE
      v_payload := pg_catalog.jsonb_build_object(
        'eventType', TG_OP,
        'conversation_id', v_conv_id
      );
    END IF;
  END IF;

  PERFORM realtime.send(
    v_payload,
    'whatsapp_message',
    'erp-whatsapp-messages:' || v_conv_id::text,
    true
  );

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.broadcast_whatsapp_message_change()
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.broadcast_whatsapp_dispatch_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.api_message_id IS NULL OR NEW.api_message_id = '' THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.error_code IS NOT DISTINCT FROM OLD.error_code
     AND NEW.failure_reason IS NOT DISTINCT FROM OLD.failure_reason THEN
    RETURN NULL;
  END IF;

  PERFORM realtime.send(
    pg_catalog.jsonb_build_object(
      'api_message_id', NEW.api_message_id,
      'status', NEW.status,
      'error_code', NEW.error_code,
      'failure_reason', NEW.failure_reason
    ),
    'dispatch_status',
    'erp-whatsapp-dispatch:' || NEW.api_message_id,
    true
  );

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.broadcast_whatsapp_dispatch_status()
  FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'realtime'
      AND tablename = 'messages'
      AND policyname = 'Support operators can receive whatsapp realtime broadcasts'
  ) THEN
    CREATE POLICY "Support operators can receive whatsapp realtime broadcasts"
      ON realtime.messages
      FOR SELECT
      TO authenticated
      USING (
        (
          realtime.topic() = 'erp-whatsapp-conversations-refresh'::text
          OR realtime.topic() LIKE 'erp-whatsapp-messages:%'::text
        )
        AND (SELECT public.customer_support_can_view())
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'realtime'
      AND tablename = 'messages'
      AND policyname = 'Authenticated users can receive whatsapp dispatch broadcasts'
  ) THEN
    CREATE POLICY "Authenticated users can receive whatsapp dispatch broadcasts"
      ON realtime.messages
      FOR SELECT
      TO authenticated
      USING (
        realtime.topic() LIKE 'erp-whatsapp-dispatch:%'::text
      );
  END IF;
END $$;

DROP TRIGGER IF EXISTS erp_whatsapp_conversations_broadcast_refresh ON public.whatsapp_conversations;
CREATE TRIGGER erp_whatsapp_conversations_broadcast_refresh
  AFTER INSERT OR UPDATE OR DELETE ON public.whatsapp_conversations
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.broadcast_table_refresh('erp-whatsapp-conversations-refresh');

DROP TRIGGER IF EXISTS erp_whatsapp_messages_broadcast_change ON public.whatsapp_messages;
CREATE TRIGGER erp_whatsapp_messages_broadcast_change
  AFTER INSERT OR UPDATE OR DELETE ON public.whatsapp_messages
  FOR EACH ROW
  EXECUTE FUNCTION private.broadcast_whatsapp_message_change();

DROP TRIGGER IF EXISTS erp_whatsapp_dispatches_broadcast_status ON public.whatsapp_dispatches;
CREATE TRIGGER erp_whatsapp_dispatches_broadcast_status
  AFTER INSERT OR UPDATE ON public.whatsapp_dispatches
  FOR EACH ROW
  EXECUTE FUNCTION private.broadcast_whatsapp_dispatch_status();

COMMIT;

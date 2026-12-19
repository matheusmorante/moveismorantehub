-- Ignore rows already excluded by the receipt function before PostgreSQL
-- queues its AFTER event. Keep all original checks in the function too.
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '8s';

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_trigger AS t
    JOIN pg_catalog.pg_proc AS p ON p.oid = t.tgfoid
    WHERE t.tgrelid = 'public.whatsapp_messages'::regclass
      AND t.tgname = 'customer_support_mark_prior_inbound_messages_read'
      AND t.tgfoid = 'public.customer_support_mark_prior_inbound_messages_read()'::regprocedure
      AND NOT t.tgisinternal AND t.tgenabled = 'O'
      AND t.tgqual IS NULL AND t.tgconstraint = 0 AND t.tgparentid = 0
      AND t.tgtype = 21 AND t.tgnargs = 0
      AND t.tgattr::text = (
        SELECT a.attnum::text FROM pg_catalog.pg_attribute AS a
        WHERE a.attrelid = t.tgrelid AND a.attname = 'status' AND NOT a.attisdropped
      )
      AND NOT p.prosecdef
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = '7816b7f3248fbd91f6470a54a14af416'
  ) THEN
    RAISE EXCEPTION 'Review the WhatsApp read receipt trigger before installing';
  END IF;
END;
$preflight$;

-- Preserve the original three-valued IF semantics for any future nullable
-- column. The test marker and old status stay inside the function.
CREATE OR REPLACE TRIGGER customer_support_mark_prior_inbound_messages_read
  AFTER INSERT OR UPDATE OF status ON public.whatsapp_messages
  FOR EACH ROW
  WHEN ((
    NEW.direction <> 'outbound'
    OR NEW.message_type = 'system_event'
    OR NEW.status NOT IN ('sent', 'delivered', 'read')
  ) IS NOT TRUE)
  EXECUTE FUNCTION public.customer_support_mark_prior_inbound_messages_read();

-- Read the newest visible notifications in RPC order. Keep the existing
-- predicate on order_data and the 50-row limit in the invoker function.
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '5s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc AS p
      WHERE p.oid = 'public.list_app_notification_summaries(integer)'::pg_catalog.regprocedure
        AND NOT p.prosecdef AND p.provolatile = 's')
      IS DISTINCT FROM '2186198b3324275e1fa64381901e96ca' THEN
    RAISE EXCEPTION 'Review notification list ordering and filtering before indexing';
  END IF;
END;
$preflight$;

CREATE INDEX idx_app_notifications_created_at_id
  ON public.app_notifications USING btree (created_at DESC, id ASC);

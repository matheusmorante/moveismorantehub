BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION public.cleanup_operational_bloat()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
DECLARE
  v_deleted_telemetry bigint := 0;
  v_deleted_cron_runs bigint := 0;
BEGIN
  DELETE FROM public.supabase_telemetry
  WHERE recorded_at < pg_catalog.now() - interval '14 days';
  GET DIAGNOSTICS v_deleted_telemetry = ROW_COUNT;

  DELETE FROM cron.job_run_details
  WHERE end_time < pg_catalog.now() - interval '7 days';
  GET DIAGNOSTICS v_deleted_cron_runs = ROW_COUNT;

  RETURN pg_catalog.jsonb_build_object(
    'deleted_telemetry', v_deleted_telemetry,
    'deleted_cron_runs', v_deleted_cron_runs
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.cleanup_operational_bloat() FROM PUBLIC, anon, authenticated;

SELECT public.cleanup_operational_bloat();

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'cleanup-operational-bloat' LIMIT 1;
  IF v_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_job_id);
  END IF;
  PERFORM cron.schedule(
    'cleanup-operational-bloat',
    '45 6 * * *',
    'SELECT public.cleanup_operational_bloat();'
  );
END $$;

COMMIT;

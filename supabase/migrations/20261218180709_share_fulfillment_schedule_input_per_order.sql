-- Project the parent date or the sale operations in one step.
-- Only the candidate SELECT changes. Preserve due times, all guards and writes.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $migration$
DECLARE
  v_oid oid := 'public.auto_fulfill_scheduled_orders()'::pg_catalog.regprocedure;
  v_original text;
  v_definition text;
  v_body text;
BEGIN
  SELECT p.prosrc, pg_catalog.pg_get_functiondef(p.oid) INTO v_original, v_definition
    FROM pg_catalog.pg_proc AS p
    WHERE p.oid = v_oid
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = '83cc9b009dd35c20a20c1baf9933da5a'
      AND p.prosecdef AND p.provolatile = 'v' AND NOT p.proisstrict
      AND p.proconfig = ARRAY['search_path=pg_catalog, public, extensions']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND NOT pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Function or access changed since review of %', v_oid::regprocedure;
  END IF;

  v_body := pg_catalog.replace(v_original, E'\r\n', E'\n');
  v_body := pg_catalog.replace(v_body,
    $old$      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN (
            pg_catalog.lower(COALESCE(schedule.data ->> 'dateType', '')) = 'range'
            OR pg_catalog.lower(COALESCE(schedule.data ->> 'type', '')) = 'range'
          ) AND NULLIF(pg_catalog.btrim(schedule.data ->> 'endDate'), '') IS NOT NULL
            THEN NULLIF(pg_catalog.btrim(schedule.data ->> 'endDate'), '')
          ELSE COALESCE(
            o.scheduled_date::text,
            NULLIF(pg_catalog.btrim(schedule.data ->> 'date'), ''),
            NULLIF(pg_catalog.btrim(eligible_order.order_data ->> 'scheduledDate'), '')
          )
        END AS raw_date
        -- Reuse the fallback once when recognizing both legacy date formats.
        OFFSET 0
      ) AS raw_schedule_date
$old$,
    $new$      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN o.order_type = 'sale' THEN NULL
          WHEN (
            pg_catalog.lower(COALESCE(schedule.data ->> 'dateType', '')) = 'range'
            OR pg_catalog.lower(COALESCE(schedule.data ->> 'type', '')) = 'range'
          ) AND NULLIF(pg_catalog.btrim(schedule.data ->> 'endDate'), '') IS NOT NULL
            THEN NULLIF(pg_catalog.btrim(schedule.data ->> 'endDate'), '')
          ELSE COALESCE(
            o.scheduled_date::text,
            NULLIF(pg_catalog.btrim(schedule.data ->> 'date'), ''),
            NULLIF(pg_catalog.btrim(eligible_order.order_data ->> 'scheduledDate'), '')
          )
        END AS raw_date,
        CASE
          WHEN o.order_type = 'sale'
            AND pg_catalog.jsonb_typeof(schedule.data -> 'appointments') = 'array'
            AND pg_catalog.jsonb_array_length(schedule.data -> 'appointments') > 0
            THEN schedule.data -> 'appointments'
          -- A sale without appointments uses the parent schedule and delivery method.
          WHEN o.order_type = 'sale' THEN '[null]'::jsonb
          ELSE '[]'::jsonb
        END AS operations
        -- One projection for the parent date or the sale operations.
        -- Sales resolve each date below, with their own fallback order.
        OFFSET 0
      ) AS schedule_input
$new$);
  v_body := pg_catalog.replace(v_body,
    $remove$      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN o.order_type = 'sale'
            AND pg_catalog.jsonb_typeof(schedule.data -> 'appointments') = 'array'
            AND pg_catalog.jsonb_array_length(schedule.data -> 'appointments') > 0
            THEN schedule.data -> 'appointments'
          -- A sale without appointments uses the parent schedule and delivery method.
          WHEN o.order_type = 'sale' THEN '[null]'::jsonb
          ELSE '[]'::jsonb
        END AS operations
        -- Share this row's array between the single and multiple branches.
        OFFSET 0
      ) AS sale_operations
$remove$, '');
  v_body := pg_catalog.replace(v_body, 'raw_schedule_date.raw_date', 'schedule_input.raw_date');
  v_body := pg_catalog.replace(v_body, 'sale_operations.operations', 'schedule_input.operations');
  IF pg_catalog.strpos(v_body, 'sale_operations') <> 0 OR pg_catalog.strpos(v_body, 'raw_schedule_date') <> 0
     OR pg_catalog.strpos(v_body, 'AS schedule_input') = 0 THEN
    RAISE EXCEPTION 'Unexpected schedule projection';
  END IF;

  EXECUTE pg_catalog.replace(v_definition, v_original, v_body);
  IF (SELECT p.prosrc FROM pg_catalog.pg_proc AS p WHERE p.oid = v_oid) IS DISTINCT FROM v_body THEN
    RAISE EXCEPTION 'Function installation mismatch for %', v_oid::regprocedure;
  END IF;
END;
$migration$;

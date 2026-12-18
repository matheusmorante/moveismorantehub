-- Keep only route dates and the match result across the two schedule passes.
-- Reuse one payload after the early exclusions. Preserve all calendar scopes.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $migration$
DECLARE
  v_oid oid := 'public.list_order_schedule_ids(text,jsonb,integer,integer,boolean)'::pg_catalog.regprocedure;
  v_original text;
  v_definition text;
  v_body text;
BEGIN
  SELECT p.prosrc, pg_catalog.pg_get_functiondef(p.oid) INTO v_original, v_definition
    FROM pg_catalog.pg_proc AS p
    WHERE p.oid = v_oid
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r\n', E'\n')) = '2955731ebb7a1f6efc1c3af07498deee'
      AND NOT p.prosecdef AND p.provolatile = 's' AND NOT p.proisstrict
      AND p.proconfig = ARRAY['search_path=""', 'statement_timeout=20s']
      AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
      AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Function or access changed since review of %', v_oid::regprocedure;
  END IF;

  v_body := pg_catalog.replace(v_original, E'\r\n', E'\n');
  v_body := pg_catalog.replace(v_body,
    $old$  v_need_consumer_row boolean := p_scope IN ('route', 'assembly_web', 'assembly_mobile');$old$,
    $new$  v_need_assembly_row boolean := p_scope IN ('assembly_web', 'assembly_mobile');$new$);
  v_body := pg_catalog.replace(v_body,
    $old$      CASE WHEN v_need_consumer_row THEN payload.value END AS row$old$,
    $new$      CASE WHEN v_need_assembly_row THEN payload.value END AS row,
      CASE WHEN v_need_second_pass THEN public.order_schedule_matches_trusted(
        payload.value, p_scope, COALESCE(p_filters, '{}'::jsonb), v_options,
        v_include_assembly_labels, v_outside_labels, v_internal_labels, v_known_labels,
        v_today, v_tomorrow
      ) ELSE true END AS matches_filters,
      -- Date counters use the first pass, including out-of-scope dates.
      -- Retain one value per qualifying appointment, never a whole route order.
      CASE WHEN p_scope = 'route' THEN ARRAY(
        SELECT CASE WHEN rc.appointments IS NULL
          THEN public.order_operational_schedule_date(payload.value, false, true)
          ELSE public.order_schedule_appointment_date(payload.value, a.value, false, true)
        END
        FROM (
          SELECT CASE
            WHEN pg_catalog.jsonb_typeof(payload.value#>'{order_data,shipping,scheduling,appointments}') = 'array'
              THEN payload.value#>'{order_data,shipping,scheduling,appointments}'
            WHEN pg_catalog.jsonb_typeof(payload.value#>'{shipping,scheduling,appointments}') = 'array'
              THEN payload.value#>'{shipping,scheduling,appointments}'
            ELSE NULL END AS appointments
          OFFSET 0
        ) AS rc
        CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
          COALESCE(rc.appointments, '[null]'::jsonb)
        ) AS a(value)
        WHERE CASE WHEN rc.appointments IS NULL THEN true
          ELSE public.order_schedule_appointment_matches(
            payload.value, 'route', COALESCE(p_filters, '{}'::jsonb) - 'dateScope', v_options, a.value)
        END
      ) END AS route_days$new$);
  v_body := pg_catalog.replace(v_body,
    $old$      ) AS value
    ) AS payload
    WHERE (decoded.order_data->>'deleted') IS DISTINCT FROM 'true'$old$,
    $new$      ) AS value
      WHERE (decoded.order_data->>'deleted') IS DISTINCT FROM 'true'$new$);
  v_body := pg_catalog.replace(v_body,
    $old$        ELSE public.order_schedule_matches_trusted(
          payload.value, p_scope, v_first_pass_filters, v_options,
          v_include_assembly_labels, v_outside_labels, v_internal_labels, v_known_labels,
          v_today, v_tomorrow
        )
      END
  ), matched AS MATERIALIZED (
    SELECT id, created_at FROM candidate_rows c
    WHERE CASE
      WHEN v_need_second_pass THEN public.order_schedule_matches_trusted(
        c.row, p_scope, COALESCE(p_filters, '{}'::jsonb), v_options,
        v_include_assembly_labels, v_outside_labels, v_internal_labels, v_known_labels,
        v_today, v_tomorrow
      )
      ELSE true END$old$,
    $new$        ELSE true
      END
      OFFSET 0
    ) AS payload
    WHERE public.order_schedule_matches_trusted(
      payload.value, p_scope, v_first_pass_filters, v_options,
      v_include_assembly_labels, v_outside_labels, v_internal_labels, v_known_labels,
      v_today, v_tomorrow
    )
  ), matched AS MATERIALIZED (
    SELECT id, created_at FROM candidate_rows c
    WHERE c.matches_filters$new$);
  v_body := pg_catalog.replace(v_body,
    $old$  ), route_candidates AS NOT MATERIALIZED (
    SELECT c.row,
      CASE
        WHEN pg_catalog.jsonb_typeof(c.row#>'{order_data,shipping,scheduling,appointments}') = 'array'
          THEN c.row#>'{order_data,shipping,scheduling,appointments}'
        WHEN pg_catalog.jsonb_typeof(c.row#>'{shipping,scheduling,appointments}') = 'array'
          THEN c.row#>'{shipping,scheduling,appointments}'
        ELSE NULL END AS appointments
    FROM candidate_rows c WHERE p_scope = 'route'
    OFFSET 0
  ), route_dates AS MATERIALIZED (
    SELECT CASE WHEN rc.appointments IS NULL
      THEN public.order_operational_schedule_date(rc.row, false, true)
      ELSE public.order_schedule_appointment_date(rc.row, a.value, false, true)
    END AS date
    FROM route_candidates AS rc
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
      COALESCE(rc.appointments, '[null]'::jsonb)
    ) AS a(value)
    WHERE CASE WHEN rc.appointments IS NULL THEN true
      ELSE public.order_schedule_appointment_matches(
        rc.row, 'route', COALESCE(p_filters, '{}'::jsonb) - 'dateScope', v_options, a.value)
    END$old$,
    $new$  ), route_dates AS MATERIALIZED (
    SELECT d.day_value AS date
    FROM candidate_rows AS c
    CROSS JOIN LATERAL pg_catalog.unnest(c.route_days) AS d(day_value)
    WHERE p_scope = 'route'$new$);
  IF pg_catalog.strpos(v_body, 'v_need_consumer_row') <> 0
     OR pg_catalog.strpos(v_body, 'route_candidates') <> 0
     OR pg_catalog.strpos(v_body, 'AS route_days') = 0
     OR pg_catalog.strpos(v_body, 'WHERE c.matches_filters') = 0
     OR pg_catalog.strpos(v_body, E'OFFSET 0\n    ) AS payload') = 0 THEN
    RAISE EXCEPTION 'Unexpected schedule query structure';
  END IF;

  EXECUTE pg_catalog.replace(v_definition, v_original, v_body);
  IF (SELECT p.prosrc FROM pg_catalog.pg_proc AS p WHERE p.oid = v_oid) IS DISTINCT FROM v_body THEN
    RAISE EXCEPTION 'Function installation mismatch for %', v_oid::regprocedure;
  END IF;
END;
$migration$;

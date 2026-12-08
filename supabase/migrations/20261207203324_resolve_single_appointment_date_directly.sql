BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.order_schedule_appointment_date(jsonb,jsonb,boolean,boolean,timestamptz)'::pg_catalog.regprocedure)
     IS DISTINCT FROM '9d0b1dc167f51e5760935f92ed25ad09' THEN
    RAISE EXCEPTION 'order_schedule_appointment_date changed since the reviewed definition';
  END IF;
  IF (SELECT pg_catalog.md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.order_operational_schedule_date(jsonb,boolean,boolean,timestamptz)'::pg_catalog.regprocedure)
     IS DISTINCT FROM '637c8880e6d2e43b18c688abc796beab' THEN
    RAISE EXCEPTION 'order_operational_schedule_date changed since the reviewed definition';
  END IF;
  IF (SELECT pg_catalog.md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.order_schedule_option(jsonb)'::pg_catalog.regprocedure)
     IS DISTINCT FROM 'b323403d2831765ae8ed31db95a82fb9' THEN
    RAISE EXCEPTION 'order_schedule_option changed since the reviewed definition';
  END IF;
  IF (SELECT pg_catalog.md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.order_schedule_date_value(text)'::pg_catalog.regprocedure)
     IS DISTINCT FROM 'de0b8f0212919392963da7b3d0f8c6db' THEN
    RAISE EXCEPTION 'order_schedule_date_value changed since the reviewed definition';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.order_schedule_appointment_date(
  p_row jsonb, p_appointment jsonb, p_normalized boolean DEFAULT false,
  p_mobile boolean DEFAULT false, p_reference timestamptz DEFAULT CURRENT_TIMESTAMP
)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_data jsonb;
  v_shipping jsonb;
  v_schedule jsonb := CASE WHEN pg_catalog.jsonb_typeof(p_appointment->'scheduling') = 'object'
    THEN p_appointment->'scheduling' ELSE '{}'::jsonb END;
BEGIN
  IF pg_catalog.jsonb_typeof(p_row) IS DISTINCT FROM 'object' THEN
    RETURN public.order_operational_schedule_date(p_row - 'schedule', p_normalized, p_mobile, p_reference);
  END IF;

  -- Without alternatives, the generic resolver writes the normalized primary
  -- date into its temporary schedule and reads it back for both date paths.
  -- Preserve the second normalization for legacy date strings.
  IF pg_catalog.jsonb_typeof(v_schedule->'alternatives') IS DISTINCT FROM 'array'
     OR v_schedule->'alternatives' = '[]'::jsonb THEN
    RETURN public.order_schedule_date_value(public.order_schedule_date_value(COALESCE(
      NULLIF(v_schedule->>'date', ''),
      NULLIF(v_schedule->>'startDate', ''),
      NULLIF(v_schedule->>'scheduledDate', ''),
      NULLIF(v_schedule->>'scheduled_date', ''),
      ''
    )));
  END IF;

  v_data := CASE WHEN pg_catalog.jsonb_typeof(p_row->'order_data') = 'object'
    THEN p_row->'order_data' ELSE '{}'::jsonb END;
  v_shipping := CASE
    WHEN pg_catalog.jsonb_typeof(v_data->'shipping') = 'object' THEN v_data->'shipping'
    WHEN pg_catalog.jsonb_typeof(p_row->'shipping') = 'object' THEN p_row->'shipping'
    ELSE '{}'::jsonb END;

  -- Alternative dates still use the appointment schedule and completion signals.
  RETURN public.order_operational_schedule_date(pg_catalog.jsonb_build_object(
    'status', p_row->'status',
    'delivery_status', p_row->'delivery_status',
    'order_data', pg_catalog.jsonb_build_object(
      'status', v_data->'status',
      'deliveryStatus', v_data->'deliveryStatus',
      'handling', pg_catalog.jsonb_build_object('status', v_data #> '{handling,status}'),
      'shipping', pg_catalog.jsonb_build_object(
        'deliveryStatus', v_shipping->'deliveryStatus',
        'scheduling', v_schedule - 'appointments'
      )
    )
  ), p_normalized, p_mobile, p_reference);
END;
$function$;

COMMIT;

BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE OR REPLACE FUNCTION public.validate_promotion_schedule()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_conflict uuid;
  v_new_range tstzrange;
BEGIN
  IF NEW.status <> 'scheduled' THEN
    RETURN NEW;
  END IF;

  IF NEW.starts_on IS NULL OR NEW.ends_on IS NULL THEN
    RAISE EXCEPTION 'PROMOTION_SCHEDULE_REQUIRES_DATES' USING ERRCODE = '22023';
  END IF;

  IF NEW.timezone_name NOT IN (
    'America/Sao_Paulo',
    'America/Fortaleza',
    'America/Recife',
    'America/Bahia',
    'America/Belem',
    'America/Manaus',
    'America/Cuiaba',
    'America/Campo_Grande',
    'America/Porto_Velho',
    'America/Boa_Vista',
    'America/Rio_Branco',
    'America/Maceio',
    'America/Araguaina',
    'America/Santarem',
    'America/Noronha',
    'UTC'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_timezone_names AS zone WHERE zone.name = NEW.timezone_name
  ) THEN
    RAISE EXCEPTION 'PROMOTION_TIMEZONE_INVALID' USING ERRCODE = '22023';
  END IF;

  -- Serialize all scheduled-window changes so two concurrent operators cannot overlap campaigns.
  PERFORM pg_catalog.pg_advisory_xact_lock(761204, 1);
  v_new_range := pg_catalog.tstzrange(
    (NEW.starts_on::timestamp AT TIME ZONE NEW.timezone_name),
    ((NEW.ends_on + 1)::timestamp AT TIME ZONE NEW.timezone_name),
    '[)'
  );

  SELECT promotion.id INTO v_conflict
  FROM public.promotions AS promotion
  WHERE promotion.status = 'scheduled'
    AND promotion.id IS DISTINCT FROM NEW.id
    AND promotion.starts_on IS NOT NULL
    AND promotion.ends_on IS NOT NULL
    AND pg_catalog.tstzrange(
      (promotion.starts_on::timestamp AT TIME ZONE promotion.timezone_name),
      ((promotion.ends_on + 1)::timestamp AT TIME ZONE promotion.timezone_name),
      '[)'
    ) && v_new_range
  LIMIT 1;

  IF v_conflict IS NOT NULL THEN
    RAISE EXCEPTION 'PROMOTION_PERIOD_OVERLAP' USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$function$;

COMMIT;

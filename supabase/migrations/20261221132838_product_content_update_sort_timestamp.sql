ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS content_updated_at timestamptz;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS product_list_updated_at timestamptz
  GENERATED ALWAYS AS (
    COALESCE(
      content_updated_at,
      updated_at,
      created_at,
      '1970-01-01 00:00:00+00'::timestamptz
    )
  ) STORED;

COMMENT ON COLUMN public.products.content_updated_at IS
  'Timestamp for product list recency; excludes active, status, and draft-state changes.';

COMMENT ON COLUMN public.products.product_list_updated_at IS
  'Generated product list sort time with legacy updated_at fallback.';

CREATE OR REPLACE FUNCTION public.touch_products_content_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.content_updated_at := pg_catalog.clock_timestamp();
  ELSIF (pg_catalog.to_jsonb(NEW) - ARRAY[
      'updated_at', 'content_updated_at', 'active', 'status', 'is_draft'
    ]) IS DISTINCT FROM (pg_catalog.to_jsonb(OLD) - ARRAY[
      'updated_at', 'content_updated_at', 'active', 'status', 'is_draft'
    ]) THEN
    NEW.content_updated_at := pg_catalog.clock_timestamp();
  ELSE
    NEW.content_updated_at := COALESCE(
      OLD.content_updated_at,
      OLD.updated_at,
      OLD.created_at,
      '1970-01-01 00:00:00+00'::timestamptz
    );
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.touch_products_content_updated_at()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS products_content_updated_at ON public.products;
CREATE TRIGGER products_content_updated_at
BEFORE INSERT OR UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.touch_products_content_updated_at();

DO $migration$
DECLARE
  v_definition text;
  v_old_expression constant text := 'coalesce(p.updated_at, p.created_at) AS freshness';
BEGIN
  SELECT pg_catalog.pg_get_functiondef(
    'public.catalog_product_card_page_compact(text,uuid[],uuid[],text,numeric,numeric,integer,integer,text)'::regprocedure
  )
  INTO v_definition;

  IF pg_catalog.strpos(v_definition, v_old_expression) = 0 THEN
    RAISE EXCEPTION 'Expected catalog freshness expression was not found';
  END IF;

  v_definition := pg_catalog.replace(
    v_definition,
    v_old_expression,
    'coalesce(p.product_list_updated_at, p.updated_at, p.created_at) AS freshness'
  );
  EXECUTE v_definition;
END;
$migration$;

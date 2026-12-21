COMMENT ON COLUMN public.products.content_updated_at IS
  'Timestamp for product list recency; excludes inventory stock and active, status, and draft-state changes.';

CREATE OR REPLACE FUNCTION public.touch_products_content_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.content_updated_at := pg_catalog.clock_timestamp();
  ELSIF (pg_catalog.to_jsonb(NEW) - ARRAY[
      'updated_at', 'content_updated_at', 'active', 'status', 'is_draft', 'stock'
    ]) IS DISTINCT FROM (pg_catalog.to_jsonb(OLD) - ARRAY[
      'updated_at', 'content_updated_at', 'active', 'status', 'is_draft', 'stock'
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

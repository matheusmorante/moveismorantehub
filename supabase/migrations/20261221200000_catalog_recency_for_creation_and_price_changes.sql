ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS catalog_sort_updated_at timestamptz;

ALTER TABLE public.product_variations
  ADD COLUMN IF NOT EXISTS catalog_sort_updated_at timestamptz;

COMMENT ON COLUMN public.products.catalog_sort_updated_at IS
  'Digital catalog recency, updated only when a product is created or its catalog price changes.';

COMMENT ON COLUMN public.product_variations.catalog_sort_updated_at IS
  'Digital catalog recency, updated only when a variation is created, reassigned, or its effective price settings change.';

CREATE OR REPLACE FUNCTION public.touch_products_content_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.content_updated_at := pg_catalog.clock_timestamp();
  ELSIF (pg_catalog.to_jsonb(NEW) - ARRAY[
      'updated_at', 'content_updated_at', 'active', 'status', 'is_draft',
      'stock', 'catalog_sort_updated_at'
    ]) IS DISTINCT FROM (pg_catalog.to_jsonb(OLD) - ARRAY[
      'updated_at', 'content_updated_at', 'active', 'status', 'is_draft',
      'stock', 'catalog_sort_updated_at'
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

-- Existing rows keep NULL and use created_at as the initial catalog recency.
-- Avoids rewriting product rows during this schema migration.

CREATE OR REPLACE FUNCTION public.touch_product_catalog_sort_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.catalog_sort_updated_at := pg_catalog.clock_timestamp();
  ELSIF (NEW.unit_price, NEW.price, NEW.promo_price)
      IS DISTINCT FROM (OLD.unit_price, OLD.price, OLD.promo_price) THEN
    NEW.catalog_sort_updated_at := pg_catalog.clock_timestamp();
  ELSE
    NEW.catalog_sort_updated_at := OLD.catalog_sort_updated_at;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS products_catalog_sort_updated_at ON public.products;
CREATE TRIGGER products_catalog_sort_updated_at
BEFORE INSERT OR UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.touch_product_catalog_sort_updated_at();

REVOKE ALL ON FUNCTION public.touch_product_catalog_sort_updated_at()
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.touch_product_variation_catalog_sort_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.catalog_sort_updated_at := pg_catalog.clock_timestamp();
  ELSIF NEW.product_id IS DISTINCT FROM OLD.product_id
      OR (NEW.price, NEW.promo_price, NEW.use_parent_price, NEW.use_parent_promo_price)
        IS DISTINCT FROM (OLD.price, OLD.promo_price, OLD.use_parent_price, OLD.use_parent_promo_price) THEN
    NEW.catalog_sort_updated_at := pg_catalog.clock_timestamp();
  ELSE
    NEW.catalog_sort_updated_at := OLD.catalog_sort_updated_at;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS product_variations_catalog_sort_updated_at ON public.product_variations;
CREATE TRIGGER product_variations_catalog_sort_updated_at
BEFORE INSERT OR UPDATE ON public.product_variations
FOR EACH ROW
EXECUTE FUNCTION public.touch_product_variation_catalog_sort_updated_at();

REVOKE ALL ON FUNCTION public.touch_product_variation_catalog_sort_updated_at()
FROM PUBLIC, anon, authenticated;

DO $search_catalog_migration$
DECLARE
  v_definition text;
  v_old_projection constant text := 'p.is_salvado, p.opportunity_id, p.created_at';
  v_new_projection constant text := $projection$
           p.is_salvado, p.opportunity_id, p.created_at,
           p.catalog_sort_updated_at,
           (SELECT pg_catalog.max(v.catalog_sort_updated_at)
            FROM public.product_variations AS v
            WHERE v.product_id = p.id AND v.status = 'published') AS variation_catalog_sort_updated_at$projection$;
  v_old_order constant text := $old_order$
               ep.created_at DESC,
               ps.product_id$old_order$;
  v_new_order constant text := $new_order$
               GREATEST(
                 COALESCE(ep.catalog_sort_updated_at, ep.created_at),
                 COALESCE(ep.variation_catalog_sort_updated_at, ep.created_at)
               ) DESC NULLS LAST,
               ep.created_at DESC,
               ps.product_id$new_order$;
BEGIN
  SELECT pg_catalog.pg_get_functiondef(
    'public.search_catalog_product_page(text,uuid[],uuid[],text,numeric,numeric,integer,integer,text)'::regprocedure
  ) INTO v_definition;

  IF pg_catalog.strpos(v_definition, v_old_projection) = 0
      OR pg_catalog.strpos(v_definition, v_old_order) = 0 THEN
    RAISE EXCEPTION 'search_catalog_product_page changed since the reviewed definition';
  END IF;

  v_definition := pg_catalog.replace(v_definition, v_old_projection, v_new_projection);
  v_definition := pg_catalog.replace(v_definition, v_old_order, v_new_order);
  EXECUTE v_definition;
END;
$search_catalog_migration$;

DO $compact_catalog_migration$
DECLARE
  v_definition text;
  v_old_freshness constant text := 'coalesce(p.product_list_updated_at, p.updated_at, p.created_at) AS freshness';
  v_new_freshness constant text := $freshness$
        GREATEST(
          COALESCE(p.catalog_sort_updated_at, p.created_at),
          COALESCE(pg_catalog.max(v.catalog_sort_updated_at), p.created_at)
        ) AS freshness$freshness$;
BEGIN
  SELECT pg_catalog.pg_get_functiondef(
    'public.catalog_product_card_page_compact(text,uuid[],uuid[],text,numeric,numeric,integer,integer,text)'::regprocedure
  ) INTO v_definition;

  IF pg_catalog.strpos(v_definition, v_old_freshness) = 0 THEN
    RAISE EXCEPTION 'catalog_product_card_page_compact changed since the reviewed definition';
  END IF;

  v_definition := pg_catalog.replace(v_definition, v_old_freshness, v_new_freshness);
  EXECUTE v_definition;
END;
$compact_catalog_migration$;

BEGIN;

-- Keep the draft outside orders so no commercial trigger, version or stock
-- transaction runs when the operator reviews or discards fiscal data.
CREATE TABLE public.nfe_sale_drafts (
  order_id text NOT NULL REFERENCES public.orders (id) ON DELETE CASCADE,
  environment smallint NOT NULL CHECK (environment IN (1, 2)),
  draft jsonb CHECK (
    draft IS NULL OR (
      jsonb_typeof(draft) = 'object'
      AND (draft - ARRAY['recipientTaxId', 'acquisitionPurpose', 'items']) = '{}'::jsonb
      AND jsonb_typeof(draft->'items') IS NOT DISTINCT FROM 'array'
    )
  ),
  revision integer NOT NULL CHECK (revision > 0),
  order_updated_at timestamptz NOT NULL,
  PRIMARY KEY (order_id, environment)
);

ALTER TABLE public.nfe_sale_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nfe_sale_drafts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.nfe_sale_drafts TO authenticated;
GRANT UPDATE (draft, revision, order_updated_at) ON public.nfe_sale_drafts TO authenticated;

CREATE POLICY nfe_sale_drafts_fiscal_operator ON public.nfe_sale_drafts
  FOR ALL TO authenticated
  USING (
    (SELECT EXISTS (
      SELECT 1 FROM public.profiles AS profile
      WHERE profile.id = (SELECT auth.uid())
        AND (profile.role IN ('administrator', 'manager')
          OR profile.roles && ARRAY['administrator', 'manager'])
    ))
    AND EXISTS (
      SELECT 1 FROM public.orders AS sale
      WHERE sale.id = nfe_sale_drafts.order_id
        AND sale.order_type IN ('sale', 'showroom')
        AND NOT coalesce(sale.deleted, false)
        AND lower(coalesce(sale.status, '')) NOT IN ('', 'draft', 'cancelled', 'cancelado')
        AND (
          NOT public.test_artifact_is_test(jsonb_build_object('order_data', sale.order_data))
          OR (
            nfe_sale_drafts.environment = 2 AND (SELECT public.is_administrator())
            AND public.test_artifact_identity(public.test_artifact_row_data(
              'orders', jsonb_build_object('order_data', sale.order_data)
            ))->>'ownerId' = (SELECT auth.uid())::text
          )
        )
    )
  );

CREATE POLICY nfe_sale_drafts_current_sale_version ON public.nfe_sale_drafts
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (true)
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.orders AS sale
    WHERE sale.id = nfe_sale_drafts.order_id
      AND sale.updated_at = nfe_sale_drafts.order_updated_at
  ));

-- Capture the catalog fallback for legacy lines without a complete snapshot.
-- The same function runs again at reservation to compare the signed facts
-- against the locked source. Existing callers without this field stay valid.
CREATE FUNCTION public.capture_nfe_sale_legacy_catalog(p_order_id text)
RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = ''
AS $function$
  WITH legacy_refs AS MATERIALIZED (
    SELECT DISTINCT
      coalesce(nullif(item->>'productId', ''), item->>'fiscalSnapshotProductId') AS product_id,
      coalesce(nullif(item->>'variationId', ''), item->>'fiscalSnapshotVariationId', '') AS variation_id
    FROM public.orders AS sale
    CROSS JOIN LATERAL jsonb_array_elements(sale.order_data->'items') AS line(item)
    WHERE sale.id = p_order_id
      AND item->>'itemType' IS DISTINCT FROM 'service'
      AND NOT (
        CASE WHEN jsonb_typeof(item->'fiscalSnapshotVersion') = 'number'
          THEN (item->>'fiscalSnapshotVersion')::numeric > 0
            AND trunc((item->>'fiscalSnapshotVersion')::numeric) = (item->>'fiscalSnapshotVersion')::numeric
          ELSE false
        END
        AND jsonb_typeof(item#>'{fiscal,commercialUnit}') IS NOT DISTINCT FROM 'string'
        AND jsonb_typeof(item#>'{fiscal,taxableUnit}') IS NOT DISTINCT FROM 'string'
        AND btrim(item#>>'{fiscal,commercialUnit}') <> ''
        AND btrim(item#>>'{fiscal,taxableUnit}') <> ''
      )
  ), refs AS MATERIALIZED (
    SELECT DISTINCT product_id::uuid AS product_id, variation_id
    FROM legacy_refs
    WHERE product_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ), products AS MATERIALIZED (
    SELECT product.id, product.unit, product.fiscal, product.technical_specs->'variationDetails' AS details
    FROM public.products AS product
    WHERE product.id IN (SELECT product_id FROM refs)
    ORDER BY product.id
    FOR SHARE OF product
  )
  SELECT coalesce(jsonb_object_agg(
    product.id::text || ':' || ref.variation_id,
    jsonb_build_object('unit', product.unit, 'fiscal', product.fiscal, 'variationFiscal', variation.fiscal)
  ), '{}'::jsonb)
  FROM refs AS ref
  JOIN products AS product ON product.id = ref.product_id
  LEFT JOIN LATERAL (
    SELECT detail->'fiscal' AS fiscal
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(product.details) = 'array' THEN product.details ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS rows(detail, position)
    WHERE ref.variation_id <> '' AND detail->>'id' = ref.variation_id
    ORDER BY position DESC LIMIT 1
  ) AS variation ON true;
$function$;

REVOKE ALL ON FUNCTION public.capture_nfe_sale_legacy_catalog(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_nfe_sale_legacy_catalog(text) TO service_role;

DO $migration$
DECLARE
  definition text := pg_get_functiondef(
    'public.prepare_nfe_outbound_attempt(jsonb,text,text,jsonb,uuid,uuid,integer)'::regprocedure
  );
  original text := $original$IF v_customer IS NULL OR v_inputs IS DISTINCT FROM jsonb_build_object('products',v_products,'customer',v_customer,
    'contributionDecision',v_contribution,'fiscalDefaults',v_app->'fiscalDefaults') THEN$original$;
BEGIN
  IF strpos(definition, original) = 0
    OR strpos(definition, 'OUTBOUND_PREPARATION_FAIL_FAST_V1') = 0
    OR strpos(definition, 'legacyItemCatalog') <> 0 THEN
    RAISE EXCEPTION 'A validação da fonte fiscal de saída diverge da versão revisada';
  END IF;

  EXECUTE replace(definition, original, $replacement$IF v_customer IS NULL OR v_inputs IS DISTINCT FROM (
    jsonb_build_object('products',v_products,'customer',v_customer,
      'contributionDecision',v_contribution,'fiscalDefaults',v_app->'fiscalDefaults')
    || CASE WHEN v_inputs ? 'legacyItemCatalog' THEN
      jsonb_build_object('legacyItemCatalog',public.capture_nfe_sale_legacy_catalog(v_order_id))
      ELSE '{}'::jsonb END
  ) THEN$replacement$);
END;
$migration$;

COMMIT;

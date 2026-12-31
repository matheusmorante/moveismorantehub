-- Preserva a ordem real da galeria em public.product_images com a coluna sort_order.
ALTER TABLE public.product_images
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_product_images_product_sort_order
  ON public.product_images (product_id, sort_order, created_at, id);

-- Backfill da ordem existente usando products.images (jsonb) como fonte da posição.
WITH ranked AS (
  SELECT
    pi.id,
    (row_number() OVER (
      PARTITION BY pi.product_id
      ORDER BY
        COALESCE(ord.pos, 2147483647),
        CASE WHEN pi.is_main IS TRUE THEN 0 ELSE 1 END,
        pi.created_at ASC NULLS LAST,
        pi.id ASC
    ) - 1)::integer AS new_sort_order
  FROM public.product_images AS pi
  LEFT JOIN public.products AS p
    ON p.id = pi.product_id
  LEFT JOIN LATERAL (
    SELECT min(elem.ordinality)::integer AS pos
    FROM jsonb_array_elements_text(
      CASE
        WHEN jsonb_typeof(p.images) = 'array' THEN p.images
        ELSE '[]'::jsonb
      END
    ) WITH ORDINALITY AS elem(url, ordinality)
    WHERE btrim(elem.url) = btrim(pi.image_url)
  ) AS ord ON true
)
ALTER TABLE public.product_images DISABLE TRIGGER sync_single_variation_after_product_image_change;

UPDATE public.product_images AS pi
SET sort_order = ranked.new_sort_order
FROM ranked
WHERE pi.id = ranked.id;

ALTER TABLE public.product_images ENABLE TRIGGER sync_single_variation_after_product_image_change;

CREATE OR REPLACE FUNCTION public.sync_single_variation_parent_data(p_product_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_product public.products%ROWTYPE;
  v_image_urls text;
  v_variation_id uuid;
  v_details jsonb;
  v_has_detail boolean;
BEGIN
  SELECT * INTO v_product FROM public.products WHERE id = p_product_id;
  IF NOT FOUND OR COALESCE(v_product.item_type, 'product') <> 'product' THEN RETURN; END IF;
  IF (SELECT count(*) FROM public.product_variations WHERE product_id = p_product_id) <> 1 THEN RETURN; END IF;

  SELECT COALESCE(
    NULLIF(string_agg(pi.image_url, ',' ORDER BY pi.sort_order ASC NULLS LAST, pi.is_main DESC, pi.created_at, pi.id), ''),
    NULLIF((SELECT string_agg(parent_image.image_url, ',' ORDER BY parent_image.ordinality)
            FROM jsonb_array_elements_text(COALESCE(v_product.images, '[]'::jsonb))
                 WITH ORDINALITY AS parent_image(image_url, ordinality)), '')
  ) INTO v_image_urls
  FROM public.product_images pi WHERE pi.product_id = p_product_id;

  UPDATE public.product_variations
     SET image_url = v_image_urls,
         name = COALESCE(NULLIF(v_product.name, ''), v_product.description, name),
         price = COALESCE(v_product.unit_price, v_product.price, 0),
         promo_price = v_product.promo_price,
         cost_price = COALESCE(v_product.cost_price, 0),
         description = v_product.description,
         width = v_product.width::text,
         depth = v_product.depth::text,
         height = v_product.height::text,
         use_parent_price = true,
         use_parent_promo_price = true,
         use_parent_dimensions = true,
         use_parent_description = true,
         use_parent_name = true
   WHERE product_id = p_product_id;

  SELECT id INTO v_variation_id
    FROM public.product_variations WHERE product_id = p_product_id;
  SELECT EXISTS (
    SELECT 1
      FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(v_product.technical_specs->'variationDetails') = 'array'
             THEN v_product.technical_specs->'variationDetails' ELSE '[]'::jsonb END
      ) AS details(detail)
     WHERE detail->>'id' = v_variation_id::text
  ) INTO v_has_detail;
  SELECT COALESCE(jsonb_agg(
    CASE WHEN detail->>'id' = v_variation_id::text THEN detail || jsonb_build_object(
      'syncWithParent', true, 'syncUnitPrice', true, 'syncPromoPrice', true,
      'syncCostPrice', true, 'syncCondition', true, 'syncDescription', true,
      'syncDimensions', true, 'syncFiscal', true, 'syncWidth', true,
      'syncHeight', true, 'syncDepth', true, 'syncWeight', true,
      'syncIpi', true, 'syncFreight', true
    ) ELSE detail END ORDER BY ordinality
  ), '[]'::jsonb) INTO v_details
  FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(v_product.technical_specs->'variationDetails') = 'array'
         THEN v_product.technical_specs->'variationDetails' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS details(detail, ordinality);
  IF NOT v_has_detail THEN
    v_details := v_details || jsonb_build_array(jsonb_build_object(
      'id', v_variation_id, 'syncWithParent', true, 'syncUnitPrice', true,
      'syncPromoPrice', true, 'syncCostPrice', true, 'syncCondition', true,
      'syncDescription', true, 'syncDimensions', true, 'syncFiscal', true,
      'syncWidth', true, 'syncHeight', true, 'syncDepth', true,
      'syncWeight', true, 'syncIpi', true, 'syncFreight', true
    ));
  END IF;
  UPDATE public.products
     SET technical_specs = jsonb_set(COALESCE(technical_specs, '{}'::jsonb),
                                     '{variationDetails}', v_details, true)
   WHERE id = p_product_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.replace_product_images(
  p_product_id uuid,
  p_image_urls text[]
)
RETURNS void
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF p_product_id IS NULL THEN
    RAISE EXCEPTION 'product_id is required' USING ERRCODE = '22004';
  END IF;

  IF p_image_urls IS NULL THEN
    RAISE EXCEPTION 'image_urls is required' USING ERRCODE = '22004';
  END IF;

  DELETE FROM public.product_images AS existing_image
  WHERE existing_image.product_id = p_product_id;

  INSERT INTO public.product_images (product_id, image_url, is_main, sort_order)
  SELECT
    p_product_id,
    image.image_url,
    image.ordinality = 1,
    (image.ordinality - 1)::integer
  FROM pg_catalog.unnest(p_image_urls) WITH ORDINALITY AS image(image_url, ordinality)
  ORDER BY image.ordinality;
END;
$function$;

COMMENT ON FUNCTION public.replace_product_images(uuid, text[]) IS
  'Atomically replaces one product image gallery, preserving input order (sort_order) and marking the first image as main.';


CREATE OR REPLACE FUNCTION public.save_mobile_product_transaction(p_operation_id uuid, p_expected_updated_at timestamp with time zone, p_is_edit boolean, p_product_id uuid, p_product jsonb, p_images jsonb, p_category_ids uuid[], p_variations jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_product_id uuid := COALESCE(p_product_id, gen_random_uuid());
  v_request_payload jsonb;
  v_request_variations jsonb;
  v_existing_request jsonb;
  v_existing_product_id uuid;
  v_rows_inserted integer;
  v_product_row public.products;
  v_variation_row public.product_variations;
  v_item jsonb;
  v_image_url text;
  v_category_id uuid;
  v_variation_id uuid;
  v_existing_stock integer;
  v_expected_updated_at timestamptz;
  v_retained_variation_ids uuid[] := ARRAY[]::uuid[];
  v_slug_base text;
  v_slug text;
  v_slug_suffix integer := 2;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'É necessário estar autenticado para salvar o produto.'
      USING ERRCODE = '28000';
  END IF;
  IF p_operation_id IS NULL THEN
    RAISE EXCEPTION 'A operação de salvamento não possui identificador.';
  END IF;
  IF jsonb_typeof(p_product) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Os dados do produto estão inválidos.';
  END IF;
  IF p_images IS NOT NULL AND jsonb_typeof(p_images) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'A lista de imagens está inválida.';
  END IF;
  IF jsonb_typeof(p_variations) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'A lista de variações está inválida.';
  END IF;

  SELECT COALESCE(jsonb_agg(value - 'updated_at' ORDER BY ordinality), '[]'::jsonb)
    INTO v_request_variations
    FROM jsonb_array_elements(COALESCE(p_variations, '[]'::jsonb)) WITH ORDINALITY AS items(value, ordinality);

  v_request_payload := jsonb_build_object(
    'product_id', p_product_id,
    'expected_updated_at', p_expected_updated_at,
    'is_edit', p_is_edit,
    'product', p_product - 'updated_at',
    'images', p_images,
    'category_ids', p_category_ids,
    'variations', v_request_variations
  );

  INSERT INTO public.mobile_product_save_operations (
    user_id, operation_id, request_payload, product_id
  )
  VALUES (v_user_id, p_operation_id, v_request_payload, v_product_id)
  ON CONFLICT (user_id, operation_id) DO NOTHING;
  GET DIAGNOSTICS v_rows_inserted = ROW_COUNT;

  IF v_rows_inserted = 0 THEN
    SELECT request_payload, product_id
      INTO v_existing_request, v_existing_product_id
      FROM public.mobile_product_save_operations
     WHERE user_id = v_user_id AND operation_id = p_operation_id
     FOR UPDATE;

    IF v_existing_request IS DISTINCT FROM v_request_payload THEN
      RAISE EXCEPTION 'Este salvamento já foi concluído com outros dados. Reabra o produto para continuar.'
        USING ERRCODE = '22000';
    END IF;

    RETURN v_existing_product_id;
  END IF;

  v_product_row := jsonb_populate_record(NULL::public.products, p_product);

  v_slug_base := btrim(
    regexp_replace(
      lower(public.immutable_unaccent(
        COALESCE(NULLIF(btrim(v_product_row.slug), ''), NULLIF(btrim(v_product_row.name), ''), 'produto')
      )),
      '[^a-z0-9]+', '-', 'g'
    ),
    '-'
  );
  IF v_slug_base = '' THEN
    v_slug_base := 'produto';
  END IF;

  PERFORM pg_advisory_xact_lock(
    pg_catalog.hashtextextended('mobile-product-slug:' || v_slug_base, 0)
  );
  v_slug := v_slug_base;
  WHILE EXISTS (
    SELECT 1
      FROM public.products AS existing
     WHERE existing.slug = v_slug
       AND (NOT COALESCE(p_is_edit, false) OR existing.id <> v_product_id)
  ) LOOP
    v_slug := v_slug_base || '-' || v_slug_suffix::text;
    v_slug_suffix := v_slug_suffix + 1;
  END LOOP;
  v_product_row.slug := v_slug;

  IF NOT COALESCE(p_is_edit, false) THEN
    IF EXISTS (SELECT 1 FROM public.products WHERE id = v_product_id) THEN
      RAISE EXCEPTION 'Este produto já existe. Reabra o cadastro antes de salvar novamente.'
        USING ERRCODE = '23505';
    END IF;

    INSERT INTO public.products (
      id, name, description, code, category, category_id, product_kind, condition,
      opportunity_id, observations, slug, marketplace_title, brand, environment, include_environment,
      include_brand, title_order, featured, item_type, is_combo, unit_price, price,
      promo_price, cost_price, freight_type, freight_cost, ipi_percent,
      final_purchase_price, initial_stock, stock, min_stock, unit, depth_use_length,
      technical_specs, fiscal, combo_items, images, width, height, depth, active,
      is_draft, status, supplier_id, main_supplier_id, supplier_ids, has_variations,
      updated_at, is_salvado, deleted
    ) VALUES (
      v_product_id, v_product_row.name, v_product_row.description, v_product_row.code,
      v_product_row.category, v_product_row.category_id, v_product_row.product_kind,
      v_product_row.condition, v_product_row.opportunity_id, v_product_row.observations,
      v_product_row.slug, v_product_row.marketplace_title, v_product_row.brand, v_product_row.environment,
      v_product_row.include_environment, v_product_row.include_brand,
      v_product_row.title_order, v_product_row.featured, v_product_row.item_type,
      v_product_row.is_combo, v_product_row.unit_price, v_product_row.price,
      v_product_row.promo_price, v_product_row.cost_price, v_product_row.freight_type,
      v_product_row.freight_cost, v_product_row.ipi_percent,
      v_product_row.final_purchase_price, 0, 0, v_product_row.min_stock,
      v_product_row.unit, v_product_row.depth_use_length, v_product_row.technical_specs,
      v_product_row.fiscal, v_product_row.combo_items, COALESCE(v_product_row.images, '[]'::jsonb),
      v_product_row.width, v_product_row.height, v_product_row.depth,
      COALESCE(v_product_row.active, false), COALESCE(v_product_row.is_draft, false),
      COALESCE(v_product_row.status, 'hidden'), v_product_row.supplier_id,
      v_product_row.main_supplier_id, v_product_row.supplier_ids,
      COALESCE(v_product_row.has_variations, true), COALESCE(v_product_row.updated_at, now()),
      COALESCE(v_product_row.is_salvado, false), false
    );
  ELSE
    IF p_product_id IS NULL THEN
      RAISE EXCEPTION 'A edição precisa informar o produto.';
    END IF;
    SELECT updated_at
      INTO v_expected_updated_at
      FROM public.products
     WHERE id = v_product_id AND COALESCE(deleted, false) = false
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'O produto não existe ou foi removido.'
        USING ERRCODE = 'P0002';
    END IF;
    IF v_expected_updated_at IS DISTINCT FROM p_expected_updated_at THEN
      RAISE EXCEPTION 'O produto foi alterado em outro lugar. Atualize o cadastro antes de salvar.'
        USING ERRCODE = '40001';
    END IF;

    UPDATE public.products AS product SET
      name = v_product_row.name,
      description = v_product_row.description,
      code = v_product_row.code,
      category = v_product_row.category,
      category_id = v_product_row.category_id,
      product_kind = v_product_row.product_kind,
      condition = v_product_row.condition,
      opportunity_id = v_product_row.opportunity_id,
      observations = v_product_row.observations,
      slug = v_product_row.slug,
      marketplace_title = v_product_row.marketplace_title,
      brand = v_product_row.brand,
      environment = v_product_row.environment,
      include_environment = v_product_row.include_environment,
      include_brand = v_product_row.include_brand,
      title_order = v_product_row.title_order,
      featured = v_product_row.featured,
      item_type = v_product_row.item_type,
      is_combo = v_product_row.is_combo,
      unit_price = v_product_row.unit_price,
      price = v_product_row.price,
      promo_price = v_product_row.promo_price,
      cost_price = v_product_row.cost_price,
      freight_type = v_product_row.freight_type,
      freight_cost = v_product_row.freight_cost,
      ipi_percent = v_product_row.ipi_percent,
      final_purchase_price = v_product_row.final_purchase_price,
      min_stock = v_product_row.min_stock,
      unit = v_product_row.unit,
      depth_use_length = v_product_row.depth_use_length,
      technical_specs = v_product_row.technical_specs,
      fiscal = v_product_row.fiscal,
      combo_items = v_product_row.combo_items,
      images = COALESCE(v_product_row.images, '[]'::jsonb),
      width = v_product_row.width,
      height = v_product_row.height,
      depth = v_product_row.depth,
      active = v_product_row.active,
      is_draft = v_product_row.is_draft,
      status = v_product_row.status,
      supplier_id = v_product_row.supplier_id,
      main_supplier_id = v_product_row.main_supplier_id,
      supplier_ids = v_product_row.supplier_ids,
      has_variations = v_product_row.has_variations,
      updated_at = COALESCE(v_product_row.updated_at, now()),
      is_salvado = v_product_row.is_salvado
    WHERE product.id = v_product_id;
  END IF;

  IF p_images IS NOT NULL THEN
    DELETE FROM public.product_images WHERE product_id = v_product_id;
    INSERT INTO public.product_images (product_id, image_url, is_main, sort_order)
    SELECT
      v_product_id,
      img.image_url,
      (row_number() OVER (ORDER BY img.ordinality)) = 1,
      (row_number() OVER (ORDER BY img.ordinality) - 1)::integer
    FROM jsonb_array_elements_text(p_images) WITH ORDINALITY AS img(image_url, ordinality)
    WHERE NULLIF(btrim(img.image_url), '') IS NOT NULL
    ORDER BY img.ordinality;
  END IF;

  IF p_category_ids IS NOT NULL THEN
    DELETE FROM public.product_categories WHERE product_id = v_product_id;
    FOR v_category_id IN
      SELECT DISTINCT category_id
        FROM unnest(p_category_ids) AS categories(category_id)
       WHERE category_id IS NOT NULL
    LOOP
      INSERT INTO public.product_categories (product_id, category_id)
      VALUES (v_product_id, v_category_id);
    END LOOP;
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(COALESCE(p_variations, '[]'::jsonb))
  LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Uma das variações está inválida.';
    END IF;

    v_variation_row := jsonb_populate_record(
      NULL::public.product_variations,
      v_item - 'stock' - 'created_at' - 'opening_cost_price' - 'merged_to_variation_id'
    );
    v_variation_id := NULLIF(v_item->>'id', '')::uuid;

    IF NULLIF(btrim(v_variation_row.sku), '') IS NOT NULL THEN
      PERFORM pg_advisory_xact_lock(hashtext(v_variation_row.sku)::bigint);
      IF EXISTS (
        SELECT 1 FROM public.product_variations AS existing
         WHERE existing.sku = v_variation_row.sku
           AND existing.product_id <> v_product_id
      ) THEN
        RAISE EXCEPTION 'O SKU da variação "%" já está em uso por outro produto.', v_variation_row.sku
          USING ERRCODE = '23505';
      END IF;
    END IF;

    IF v_variation_id IS NULL THEN
      INSERT INTO public.product_variations (
        id, product_id, name, sku, price, stock, image_url, attributes, promo_price,
        description, width, depth, height, use_parent_price, use_parent_promo_price,
        use_parent_dimensions, use_parent_description, status, active, updated_at,
        cost_price, combo_items
      ) VALUES (
        gen_random_uuid(), v_product_id, v_variation_row.name, v_variation_row.sku,
        v_variation_row.price, 0, v_variation_row.image_url,
        COALESCE(v_variation_row.attributes, '[]'::jsonb), v_variation_row.promo_price,
        v_variation_row.description, v_variation_row.width, v_variation_row.depth,
        v_variation_row.height, v_variation_row.use_parent_price,
        v_variation_row.use_parent_promo_price, v_variation_row.use_parent_dimensions,
        v_variation_row.use_parent_description, v_variation_row.status,
        COALESCE(v_variation_row.active, false), COALESCE(v_variation_row.updated_at, now()),
        v_variation_row.cost_price, COALESCE(v_variation_row.combo_items, '[]'::jsonb)
      ) RETURNING id INTO v_variation_id;
    ELSE
      SELECT stock
        INTO v_existing_stock
        FROM public.product_variations
       WHERE id = v_variation_id AND product_id = v_product_id
       FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'A variação % não pertence a este produto.', v_variation_id;
      END IF;

      UPDATE public.product_variations SET
        name = v_variation_row.name,
        sku = v_variation_row.sku,
        price = v_variation_row.price,
        stock = v_existing_stock,
        image_url = v_variation_row.image_url,
        attributes = COALESCE(v_variation_row.attributes, '[]'::jsonb),
        promo_price = v_variation_row.promo_price,
        description = v_variation_row.description,
        width = v_variation_row.width,
        depth = v_variation_row.depth,
        height = v_variation_row.height,
        use_parent_price = v_variation_row.use_parent_price,
        use_parent_promo_price = v_variation_row.use_parent_promo_price,
        use_parent_dimensions = v_variation_row.use_parent_dimensions,
        use_parent_description = v_variation_row.use_parent_description,
        status = v_variation_row.status,
        active = v_variation_row.active,
        updated_at = COALESCE(v_variation_row.updated_at, now()),
        cost_price = v_variation_row.cost_price,
        combo_items = COALESCE(v_variation_row.combo_items, '[]'::jsonb)
       WHERE id = v_variation_id;
    END IF;

    v_retained_variation_ids := array_append(v_retained_variation_ids, v_variation_id);
  END LOOP;

  FOR v_variation_id IN
    SELECT id FROM public.product_variations
     WHERE product_id = v_product_id
       AND NOT (id = ANY(v_retained_variation_ids))
     FOR UPDATE
  LOOP
    IF EXISTS (SELECT 1 FROM public.inventory_moves WHERE variation_id = v_variation_id::text)
       OR EXISTS (SELECT 1 FROM public.goods_receipt_items WHERE variation_id = v_variation_id)
       OR EXISTS (SELECT 1 FROM public.inbound_invoice_items WHERE variation_id = v_variation_id)
       OR EXISTS (SELECT 1 FROM public.product_supplier_codes WHERE product_variation_id = v_variation_id)
       OR EXISTS (SELECT 1 FROM public.composition_variation_items WHERE variation_id = v_variation_id)
       OR EXISTS (SELECT 1 FROM public.product_variations WHERE merged_to_variation_id = v_variation_id) THEN
      RAISE EXCEPTION 'A variação % possui histórico ou vínculos e não pode ser removida.', v_variation_id;
    END IF;
    DELETE FROM public.product_variations WHERE id = v_variation_id;
  END LOOP;

  RETURN v_product_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.public_catalog_product_detail(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'slug', p.slug,
    'description', p.description,
    'price', p.price,
    'promo_price', p.promo_price,
    'code', p.code,
    'status', p.status,
    'is_salvado', p.is_salvado,
    'opportunity_id', p.opportunity_id,
    'width', p.width,
    'depth', p.depth,
    'height', p.height,
    'depth_use_length', p.depth_use_length,
    'technical_specs', p.technical_specs,
    'has_chair_count_category', EXISTS (
      SELECT 1
      FROM public.product_categories AS pc
      JOIN public.categories AS c ON c.id = pc.category_id
      WHERE pc.product_id = p.id
        AND c.type = 'category'
        AND c.name = 'Conjunto Mesa e Cadeiras'
    ),
    'product_images', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object('id', i.id, 'image_url', i.image_url, 'is_main', i.is_main, 'sort_order', i.sort_order)
        ORDER BY i.sort_order ASC NULLS LAST, i.is_main DESC NULLS LAST, i.created_at, i.id
      )
      FROM public.product_images AS i
      WHERE i.product_id = p.id
    ), '[]'::jsonb),
    'opportunities', (
      SELECT jsonb_build_object(
        'id', o.id, 'name', o.name, 'slug', o.slug,
        'badge_color', o.badge_color, 'border_color', o.border_color,
        'border_style', o.border_style, 'badge_animation', o.badge_animation,
        'title_color', o.title_color
      )
      FROM public.opportunities AS o
      WHERE o.id = p.opportunity_id
    ),
    'product_variations', coalesce((
      SELECT jsonb_agg(to_jsonb(v) - 'cost_price' - 'opening_cost_price' - 'combo_items' ORDER BY v.created_at, v.id)
      FROM public.product_variations AS v
      WHERE v.product_id = p.id AND v.status = 'published'
    ), '[]'::jsonb)
  )
  FROM public.products AS p
  WHERE p.slug = p_slug
    AND p.status = 'published'
    AND p.deleted_at IS NULL
    AND (
      NOT EXISTS (
        SELECT 1 FROM public.product_variations AS v WHERE v.product_id = p.id
      )
      OR EXISTS (
        SELECT 1 FROM public.product_variations AS v
        WHERE v.product_id = p.id AND v.status = 'published'
      )
    )
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.public_catalog_product_detail_page_compact(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  WITH candidate_product AS MATERIALIZED (
    SELECT
      p.id,
      p.name,
      p.slug,
      p.description,
      p.code,
      p.status,
      p.is_salvado,
      p.opportunity_id,
      p.width,
      p.depth,
      p.height,
      p.depth_use_length,
      CASE
        WHEN pg_catalog.jsonb_typeof(p.technical_specs) = 'object'
          AND p.technical_specs ? 'variationDetails'
        THEN p.technical_specs - 'variationDetails'
        ELSE p.technical_specs
      END AS technical_specs,
      (
        pg_catalog.jsonb_typeof(p.technical_specs -> 'technicalValues') = 'object'
        AND (p.technical_specs -> 'technicalValues') <> '{}'::jsonb
      ) AS has_technical_values,
      p.unit_price,
      p.price,
      p.promo_price,
      COALESCE(p.unit_price, p.price, 0)::numeric AS regular_price,
      (
        p.active IS TRUE
        AND p.deleted IS NOT TRUE
        AND p.deleted_at IS NULL
        AND p.is_draft IS NOT TRUE
        AND p.item_type IS DISTINCT FROM 'service'
        AND p.item_type IS DISTINCT FROM 'composition'
        AND p.is_combo IS NOT TRUE
      ) AS campaign_eligible
    FROM public.products AS p
    WHERE p.slug = p_slug
      AND p.status = 'published'
      AND p.deleted_at IS NULL
    LIMIT 1
  ),
  all_variations AS MATERIALIZED (
    SELECT
      v.id,
      v.product_id,
      v.name,
      v.attributes,
      v.image_url,
      v.price,
      v.promo_price,
      v.description,
      v.width,
      v.depth,
      v.height,
      v.use_parent_name,
      v.use_parent_price,
      v.use_parent_promo_price,
      v.use_parent_description,
      v.use_parent_dimensions,
      v.status,
      v.active,
      v.merged_to_variation_id,
      v.created_at
    FROM candidate_product AS cp
    JOIN public.product_variations AS v ON v.product_id = cp.id
  ),
  variation_summary AS MATERIALIZED (
    SELECT
      count(*) > 0 AS has_any_variation,
      count(*) FILTER (WHERE status = 'published') > 0 AS has_published_variation
    FROM all_variations
  ),
  selected_product AS MATERIALIZED (
    SELECT
      cp.*,
      vs.has_any_variation
    FROM candidate_product AS cp
    CROSS JOIN variation_summary AS vs
    WHERE NOT vs.has_any_variation OR vs.has_published_variation
  ),
  active_promo_items AS MATERIALIZED (
    SELECT
      item.variation_id,
      promotion.id AS promotion_id,
      promotion.name AS promotion_name,
      promotion.conditions AS promotion_conditions,
      COALESCE(promotion.general_discount_percent, item.discount_percent) AS promotion_discount_percent
    FROM selected_product AS p
    JOIN public.promotions AS promotion
      ON promotion.status = 'scheduled'
     AND promotion.starts_on IS NOT NULL
     AND promotion.ends_on IS NOT NULL
     AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
     AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
    JOIN public.promotion_items AS item
      ON item.promotion_id = promotion.id
     AND item.product_id = p.id
    WHERE p.campaign_eligible
  ),
  parent_price AS (
    SELECT
      p.regular_price,
      CASE
        WHEN p.promo_price > 0 AND p.promo_price < p.regular_price THEN p.promo_price
        ELSE p.regular_price
      END AS product_price,
      promo.promotion_id,
      promo.promotion_name,
      promo.promotion_discount_percent,
      promo.promotion_conditions
    FROM selected_product AS p
    LEFT JOIN active_promo_items AS promo ON promo.variation_id IS NULL
    WHERE NOT p.has_any_variation
  )
  SELECT pg_catalog.jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'slug', p.slug,
    'description', p.description,
    'price', COALESCE(pp.regular_price, p.regular_price),
    'promo_price', CASE WHEN pp.product_price < pp.regular_price THEN pp.product_price ELSE NULL END,
    'promotion', CASE WHEN pp.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
      'id', pp.promotion_id,
      'name', pp.promotion_name,
      'discount_percent', pp.promotion_discount_percent,
      'final_price', NULL,
      'conditions', pp.promotion_conditions
    ) ELSE NULL END,
    'code', p.code,
    'status', p.status,
    'is_salvado', p.is_salvado,
    'opportunity_id', p.opportunity_id,
    'width', p.width,
    'depth', p.depth,
    'height', p.height,
    'depth_use_length', p.depth_use_length,
    'technical_specs', p.technical_specs,
    'characteristic_units', CASE
      WHEN p.has_technical_values THEN public.public_catalog_product_characteristic_units(p.id)
      ELSE '{}'::jsonb
    END,
    'has_chair_count_category', EXISTS (
      SELECT 1
      FROM public.product_categories AS pc
      JOIN public.categories AS c ON c.id = pc.category_id
      WHERE pc.product_id = p.id
        AND c.type = 'category'
        AND c.name = 'Conjunto Mesa e Cadeiras'
    ),
    'product_images', COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', i.id, 'image_url', i.image_url, 'is_main', i.is_main, 'sort_order', i.sort_order)
        ORDER BY i.sort_order ASC NULLS LAST, i.is_main DESC NULLS LAST, i.created_at, i.id
      )
      FROM public.product_images AS i
      WHERE i.product_id = p.id
    ), '[]'::jsonb),
    'opportunities', (
      SELECT pg_catalog.jsonb_build_object(
        'id', o.id,
        'name', o.name,
        'slug', o.slug,
        'badge_color', o.badge_color,
        'border_color', o.border_color,
        'border_style', o.border_style,
        'badge_animation', o.badge_animation,
        'title_color', o.title_color,
        'observations', o.observations
      )
      FROM public.opportunities AS o
      WHERE o.id = p.opportunity_id
    ),
    'product_variations', COALESCE((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', v.id,
        'name', v.name,
        'attributes', v.attributes,
        'image_url', v.image_url,
        'price', vp.regular_price,
        'promo_price', CASE WHEN vp.product_price < vp.regular_price THEN vp.product_price ELSE NULL END,
        'promotion', CASE WHEN promo.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
          'id', promo.promotion_id,
          'name', promo.promotion_name,
          'discount_percent', promo.promotion_discount_percent,
          'final_price', NULL,
          'conditions', promo.promotion_conditions
        ) ELSE NULL END,
        'description', v.description,
        'width', v.width,
        'depth', v.depth,
        'height', v.height,
        'use_parent_name', v.use_parent_name,
        'use_parent_price', v.use_parent_price,
        'use_parent_promo_price', v.use_parent_promo_price,
        'use_parent_description', v.use_parent_description,
        'use_parent_dimensions', v.use_parent_dimensions,
        'status', v.status
      ) ORDER BY v.created_at, v.id)
      FROM all_variations AS v
      CROSS JOIN LATERAL (
        SELECT
          CASE
            WHEN v.use_parent_price IS FALSE THEN COALESCE(v.price, p.unit_price, p.price, 0::numeric)
            ELSE COALESCE(p.unit_price, p.price, v.price, 0::numeric)
          END AS regular_price,
          CASE
            WHEN v.use_parent_promo_price IS FALSE THEN COALESCE(v.promo_price, p.promo_price)
            ELSE p.promo_price
          END AS raw_promo_price
      ) AS vraw
      CROSS JOIN LATERAL (
        SELECT
          vraw.regular_price,
          CASE
            WHEN vraw.raw_promo_price > 0 AND vraw.raw_promo_price < vraw.regular_price THEN vraw.raw_promo_price
            ELSE vraw.regular_price
          END AS product_price
      ) AS vp
      LEFT JOIN active_promo_items AS promo
        ON promo.variation_id = v.id
       AND v.active IS TRUE
       AND v.merged_to_variation_id IS NULL
      WHERE v.status = 'published'
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM selected_product AS p
  LEFT JOIN parent_price AS pp ON true;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.public_catalog_product_detail_with_campaign_compact(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
WITH selected_product AS MATERIALIZED (
  SELECT
    p.id,
    p.name,
    p.slug,
    p.description,
    p.code,
    p.status,
    p.is_salvado,
    p.opportunity_id,
    p.width,
    p.depth,
    p.height,
    p.depth_use_length,
    p.technical_specs,
    p.unit_price,
    p.price,
    p.promo_price,
    COALESCE(p.unit_price, p.price, 0)::numeric AS regular_price,
    (
      p.active IS TRUE
      AND p.deleted IS NOT TRUE
      AND p.deleted_at IS NULL
      AND p.is_draft IS NOT TRUE
      AND p.item_type IS DISTINCT FROM 'service'
      AND p.item_type IS DISTINCT FROM 'composition'
      AND p.is_combo IS NOT TRUE
    ) AS campaign_eligible,
    EXISTS (
      SELECT 1 FROM public.product_variations AS v WHERE v.product_id = p.id
    ) AS has_any_variation
  FROM public.products AS p
  WHERE p.slug = p_slug
    AND p.status = 'published'
    AND p.deleted_at IS NULL
    AND (
      NOT EXISTS (
        SELECT 1
        FROM public.product_variations AS v
        WHERE v.product_id = p.id
      )
      OR EXISTS (
        SELECT 1
        FROM public.product_variations AS v
        WHERE v.product_id = p.id
          AND v.status = 'published'
      )
    )
  LIMIT 1
),
active_promo_items AS MATERIALIZED (
  SELECT
    item.variation_id,
    promotion.id AS promotion_id,
    promotion.name AS promotion_name,
    promotion.conditions AS promotion_conditions,
    COALESCE(promotion.general_discount_percent, item.discount_percent) AS promotion_discount_percent
  FROM selected_product AS p
  JOIN public.promotions AS promotion
    ON promotion.status = 'scheduled'
   AND promotion.starts_on IS NOT NULL
   AND promotion.ends_on IS NOT NULL
   AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date >= promotion.starts_on
   AND (pg_catalog.now() AT TIME ZONE promotion.timezone_name)::date <= promotion.ends_on
  JOIN public.promotion_items AS item
    ON item.promotion_id = promotion.id
   AND item.product_id = p.id
  WHERE p.campaign_eligible
),
parent_price AS (
  SELECT
    p.regular_price,
    CASE
      WHEN p.promo_price > 0 AND p.promo_price < p.regular_price THEN p.promo_price
      ELSE p.regular_price
    END AS product_price,
    promo.promotion_id,
    promo.promotion_name,
    promo.promotion_discount_percent,
    promo.promotion_conditions
  FROM selected_product AS p
  LEFT JOIN active_promo_items AS promo ON promo.variation_id IS NULL
  WHERE NOT p.has_any_variation
)
SELECT pg_catalog.jsonb_build_object(
  'id', p.id,
  'name', p.name,
  'slug', p.slug,
  'description', p.description,
  'price', COALESCE(pp.regular_price, p.regular_price),
  'promo_price', CASE WHEN pp.product_price < pp.regular_price THEN pp.product_price ELSE NULL END,
  'promotion', CASE WHEN pp.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
    'id', pp.promotion_id,
    'name', pp.promotion_name,
    'discount_percent', pp.promotion_discount_percent,
    'final_price', NULL,
    'conditions', pp.promotion_conditions
  ) ELSE NULL END,
  'code', p.code,
  'status', p.status,
  'is_salvado', p.is_salvado,
  'opportunity_id', p.opportunity_id,
  'width', p.width,
  'depth', p.depth,
  'height', p.height,
  'depth_use_length', p.depth_use_length,
  'technical_specs', p.technical_specs,
  'characteristic_units', public.public_catalog_product_characteristic_units(p.id),
  'has_chair_count_category', EXISTS (
    SELECT 1
    FROM public.product_categories AS pc
    JOIN public.categories AS c ON c.id = pc.category_id
    WHERE pc.product_id = p.id
      AND c.type = 'category'
      AND c.name = 'Conjunto Mesa e Cadeiras'
  ),
  'product_images', COALESCE((
    SELECT pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('id', i.id, 'image_url', i.image_url, 'is_main', i.is_main, 'sort_order', i.sort_order)
      ORDER BY i.sort_order ASC NULLS LAST, i.is_main DESC NULLS LAST, i.created_at, i.id
    )
    FROM public.product_images AS i
    WHERE i.product_id = p.id
  ), '[]'::jsonb),
  'opportunities', (
    SELECT pg_catalog.jsonb_build_object(
      'id', o.id,
      'name', o.name,
      'slug', o.slug,
      'badge_color', o.badge_color,
      'border_color', o.border_color,
      'border_style', o.border_style,
      'badge_animation', o.badge_animation,
      'title_color', o.title_color,
      'observations', o.observations
    )
    FROM public.opportunities AS o
    WHERE o.id = p.opportunity_id
  ),
  'product_variations', COALESCE((
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', v.id,
      'name', v.name,
      'attributes', v.attributes,
      'image_url', v.image_url,
      'price', vp.regular_price,
      'promo_price', CASE WHEN vp.product_price < vp.regular_price THEN vp.product_price ELSE NULL END,
      'promotion', CASE WHEN promo.promotion_id IS NOT NULL THEN pg_catalog.jsonb_build_object(
        'id', promo.promotion_id,
        'name', promo.promotion_name,
        'discount_percent', promo.promotion_discount_percent,
        'final_price', NULL,
        'conditions', promo.promotion_conditions
      ) ELSE NULL END,
      'description', v.description,
      'width', v.width,
      'depth', v.depth,
      'height', v.height,
      'use_parent_name', v.use_parent_name,
      'use_parent_price', v.use_parent_price,
      'use_parent_promo_price', v.use_parent_promo_price,
      'use_parent_description', v.use_parent_description,
      'use_parent_dimensions', v.use_parent_dimensions,
      'status', v.status
    ) ORDER BY v.created_at, v.id)
    FROM public.product_variations AS v
    CROSS JOIN LATERAL (
      SELECT
        CASE
          WHEN v.use_parent_price IS FALSE THEN COALESCE(v.price, p.unit_price, p.price, 0::numeric)
          ELSE COALESCE(p.unit_price, p.price, v.price, 0::numeric)
        END AS regular_price,
        CASE
          WHEN v.use_parent_promo_price IS FALSE THEN COALESCE(v.promo_price, p.promo_price)
          ELSE p.promo_price
        END AS raw_promo_price
    ) AS vraw
    CROSS JOIN LATERAL (
      SELECT
        vraw.regular_price,
        CASE
          WHEN vraw.raw_promo_price > 0 AND vraw.raw_promo_price < vraw.regular_price THEN vraw.raw_promo_price
          ELSE vraw.regular_price
        END AS product_price
    ) AS vp
    LEFT JOIN active_promo_items AS promo
      ON promo.variation_id = v.id
     AND v.active IS TRUE
     AND v.merged_to_variation_id IS NULL
    WHERE v.product_id = p.id
      AND v.status = 'published'
  ), '[]'::jsonb)
)
FROM selected_product AS p
LEFT JOIN parent_price AS pp ON true;
$function$;

-- Keep Marca and Modelo/Linha linked, optional, and visible by default
-- in every category in both category-attribute configuration tables.
DO $migration$
DECLARE
  v_identity_attribute_count integer;
  v_category_count integer;
  v_expected_rows integer;
  v_legacy_link_count integer;
  v_application_link_count integer;
  v_updated_rows integer;
BEGIN
  SELECT count(*)
  INTO v_identity_attribute_count
  FROM public.attributes
  WHERE active IS DISTINCT FROM false
    AND lower(name) IN ('marca', 'modelo/linha');

  SELECT count(*)
  INTO v_category_count
  FROM public.categories
  WHERE type = 'category';

  v_expected_rows := v_identity_attribute_count * v_category_count;

  SELECT count(*)
  INTO v_legacy_link_count
  FROM public.category_attributes AS category_attribute
  JOIN public.categories AS category
    ON category.id = category_attribute.category_id
   AND category.type = 'category'
  JOIN public.attributes AS attribute
    ON attribute.id = category_attribute.attribute_id
  WHERE attribute.active IS DISTINCT FROM false
    AND lower(attribute.name) IN ('marca', 'modelo/linha');

  SELECT count(*)
  INTO v_application_link_count
  FROM public.attribute_category_applications AS application
  JOIN public.categories AS category
    ON category.id = application.category_id
   AND category.type = 'category'
  JOIN public.attributes AS attribute
    ON attribute.id = application.attribute_id
  WHERE attribute.active IS DISTINCT FROM false
    AND lower(attribute.name) IN ('marca', 'modelo/linha');

  IF v_identity_attribute_count <> 2
    OR v_category_count = 0
    OR v_legacy_link_count <> v_expected_rows
    OR v_application_link_count <> v_expected_rows THEN
    RAISE EXCEPTION
      'Expected Marca and Modelo/Linha linked in every category; found % attributes, % categories, % legacy links, and % application links.',
      v_identity_attribute_count,
      v_category_count,
      v_legacy_link_count,
      v_application_link_count;
  END IF;

  UPDATE public.category_attributes AS category_attribute
  SET is_required = false
  FROM public.categories AS category,
       public.attributes AS attribute
  WHERE category.id = category_attribute.category_id
    AND category.type = 'category'
    AND attribute.id = category_attribute.attribute_id
    AND attribute.active IS DISTINCT FROM false
    AND lower(attribute.name) IN ('marca', 'modelo/linha');

  GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
  IF v_updated_rows <> v_expected_rows THEN
    RAISE EXCEPTION 'Updated % of % expected category attribute links.',
      v_updated_rows, v_expected_rows;
  END IF;

  UPDATE public.attribute_category_applications AS application
  SET application = 'optional',
      is_configured = true,
      show_by_default = true,
      updated_at = now()
  FROM public.categories AS category,
       public.attributes AS attribute
  WHERE category.id = application.category_id
    AND category.type = 'category'
    AND attribute.id = application.attribute_id
    AND attribute.active IS DISTINCT FROM false
    AND lower(attribute.name) IN ('marca', 'modelo/linha');

  GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
  IF v_updated_rows <> v_expected_rows THEN
    RAISE EXCEPTION 'Updated % of % expected category characteristic applications.',
      v_updated_rows, v_expected_rows;
  END IF;
END;
$migration$;

-- Otimiza uso de CPU, RAM e I/O no Supabase:
-- 1. Remove índice duplicado em public.product_variations (0009_duplicate_index)
-- 2. Corrige auth_rls_initplan e políticas redundantes preservando permissões e guardas existentes
-- 3. Reescreve get_products_trash_eligibility em lote (elimina loop N+1 e varreduras repetidas)
-- 4. Poda histórico antigo de supabase_telemetry (> 14 dias) e cron.job_run_details (> 7 dias),
--    agenda retenção diária e atualiza estatísticas (ANALYZE) de tabelas críticas.

-- 1) Índice duplicado em public.product_variations
DROP INDEX IF EXISTS public.idx_mobile_product_save_merged_variation;

-- 2) Políticas RLS: auth_rls_initplan + remoção de duplicatas idênticas
--    Mantém exatamente as políticas verificadas por cleanup_stale_dashboard_drafts e get_dashboard_metrics.
DROP POLICY IF EXISTS "allow_all_products" ON public.products;
DROP POLICY IF EXISTS "allow_public_select_products" ON public.products;
DROP POLICY IF EXISTS "allow_public_select_variations" ON public.product_variations;

ALTER POLICY "allow_select" ON public.product_variations
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_insert" ON public.product_variations
  WITH CHECK ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_update" ON public.product_variations
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_delete" ON public.product_variations
  USING ((SELECT auth.role()) = 'authenticated'::text);

ALTER POLICY "allow_insert" ON public.product_categories
  WITH CHECK ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_update" ON public.product_categories
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "allow_delete" ON public.product_categories
  USING ((SELECT auth.role()) = 'authenticated'::text);

ALTER POLICY "Enable all access for authenticated users" ON public.compositions
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "Enable all access for authenticated users" ON public.composition_variations
  USING ((SELECT auth.role()) = 'authenticated'::text);
ALTER POLICY "Enable all access for authenticated users" ON public.composition_variation_items
  USING ((SELECT auth.role()) = 'authenticated'::text);

ALTER POLICY "dashboard_daily_metrics_read_authenticated" ON public.dashboard_daily_metrics
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND CASE
          WHEN COALESCE(pg_catalog.cardinality(p.roles), 0) > 0 THEN p.roles && ARRAY['administrator'::text, 'manager'::text]
          ELSE p.role = ANY (ARRAY['administrator'::text, 'manager'::text])
        END
    )
  );

ALTER POLICY "inbound_supplier_item_mappings_authenticated_read" ON public.inbound_supplier_item_mappings
  USING ((SELECT auth.uid()) IS NOT NULL);
ALTER POLICY "inbound_supplier_item_mapping_components_authenticated_read" ON public.inbound_supplier_item_mapping_components
  USING ((SELECT auth.uid()) IS NOT NULL);

ALTER POLICY "Modificação de NCMs restrita a service_role" ON public.ncms
  USING ((SELECT auth.role()) = 'service_role'::text);

ALTER POLICY "order_delivery_operations_insert" ON public.order_delivery_operations
  WITH CHECK (
    ((SELECT pg_catalog.current_setting('morantehub.delivery_operation_write'::text, true)) = '1'::text)
    AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_delivery_operations.order_id)
  );
ALTER POLICY "order_delivery_operations_update" ON public.order_delivery_operations
  USING (
    ((SELECT pg_catalog.current_setting('morantehub.delivery_operation_write'::text, true)) = '1'::text)
    AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_delivery_operations.order_id)
  )
  WITH CHECK (
    ((SELECT pg_catalog.current_setting('morantehub.delivery_operation_write'::text, true)) = '1'::text)
    AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_delivery_operations.order_id)
  );

ALTER POLICY "Permitir leitura para administradores autenticados" ON public.product_analytics
  USING ((SELECT auth.role()) = 'authenticated'::text);

ALTER POLICY "Authenticated users can insert own profile" ON public.profiles
  WITH CHECK ((id = (SELECT auth.uid())) OR (SELECT public.is_administrator()));
ALTER POLICY "Authenticated users can view own profile" ON public.profiles
  USING ((id = (SELECT auth.uid())) OR (SELECT public.is_administrator()));
ALTER POLICY "Users update own profile or administrators" ON public.profiles
  USING ((id = (SELECT auth.uid())) OR (SELECT public.is_administrator()))
  WITH CHECK ((id = (SELECT auth.uid())) OR (SELECT public.is_administrator()));

ALTER POLICY "Admin gerencia configurações do catálogo" ON public.facebook_catalog_settings
  USING ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text)
  WITH CHECK ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text);
ALTER POLICY "Admin gerencia materiais" ON public.materials
  USING ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text);
ALTER POLICY "Admin gerencia oportunidades" ON public.opportunities
  USING ((SELECT auth.email()) = 'matheusmorante002@gmail.com'::text);

-- 3) get_products_trash_eligibility em lote (elimina N+1 e multi-scans em JSONB)
CREATE OR REPLACE FUNCTION public.get_products_trash_eligibility(p_product_ids uuid[])
 RETURNS TABLE(product_id uuid, can_trash boolean, trash_block_reason text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_has_permission boolean := false;
  v_pending_ids uuid[] := ARRAY[]::uuid[];
  v_pending_text text[] := ARRAY[]::text[];
  v_var_ids_uuid uuid[] := ARRAY[]::uuid[];
  v_var_ids_text text[] := ARRAY[]::text[];
  v_reasons jsonb := '{}'::jsonb;
  v_matched_ids uuid[];
  v_id uuid;
  v_reason text;
  v_prod_regex text;
  v_combined_regex text;
  v_reference record;
BEGIN
  IF p_product_ids IS NULL OR pg_catalog.cardinality(p_product_ids) = 0 THEN
    RETURN;
  END IF;

  IF v_uid IS NOT NULL THEN
    v_has_permission := app_private.has_delete_products_permission();
  END IF;

  -- Passo 1: existência, rascunho, lixeira, permissão e estoque físico em uma única consulta
  FOR v_id, v_reason IN
    WITH distinct_input AS (
      SELECT DISTINCT u AS id
      FROM pg_catalog.unnest(p_product_ids) AS u
      WHERE u IS NOT NULL
    ),
    var_stock AS (
      SELECT DISTINCT v.product_id
      FROM public.product_variations AS v
      WHERE v.product_id IN (SELECT id FROM distinct_input)
        AND COALESCE(v.stock::numeric, 0) <> 0
    )
    SELECT
      d.id,
      CASE
        WHEN p.id IS NULL THEN 'Produto não encontrado'
        WHEN COALESCE(p.is_draft, false) IS TRUE OR p.status = 'draft' THEN 'Rascunhos devem ser descartados diretamente'
        WHEN COALESCE(p.deleted, false) IS TRUE THEN 'Produto já está na lixeira'
        WHEN NOT v_has_permission THEN 'Seu perfil não possui permissão para mover produtos para a lixeira.'
        WHEN COALESCE(p.stock::numeric, 0) <> 0 OR vs.product_id IS NOT NULL
          THEN 'Produto possui estoque físico que deve ser baixado antes de mover para a lixeira.'
        ELSE NULL
      END AS reason
    FROM distinct_input AS d
    LEFT JOIN public.products AS p ON p.id = d.id
    LEFT JOIN var_stock AS vs ON vs.product_id = d.id
  LOOP
    IF v_reason IS NOT NULL THEN
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, v_reason);
    ELSE
      v_pending_ids := pg_catalog.array_append(v_pending_ids, v_id);
    END IF;
  END LOOP;

  -- Passo 2: devoluções (order_items + orders) em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT
      COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text
    FROM pg_catalog.unnest(v_pending_ids) AS u;

    SELECT
      COALESCE(pg_catalog.array_agg(v.id), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_uuid, v_var_ids_text
    FROM public.product_variations AS v
    WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT CASE
        WHEN item.product_id = ANY(v_pending_text) THEN item.product_id::uuid
        ELSE v.product_id
      END AS matched_pid
      FROM public.order_items AS item
      JOIN public.orders AS order_record ON order_record.id = item.order_id
      LEFT JOIN public.product_variations AS v
        ON item.variation_id = v.id::text
        AND v.product_id = ANY(v_pending_ids)
      WHERE (item.product_id = ANY(v_pending_text) OR item.variation_id = ANY(v_var_ids_text))
        AND (
          order_record.return_order_id IS NOT NULL
          OR order_record.linked_order_id IS NOT NULL
          OR order_record.order_type = 'return'
          OR order_record.status = 'returned'
        )
    ) AS m
    WHERE matched_pid IS NOT NULL;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto vinculado a uma devolução');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 3a: vendas normalizadas (order_items) em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text FROM pg_catalog.unnest(v_pending_ids) AS u;
    SELECT COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_text FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT CASE
        WHEN item.product_id = ANY(v_pending_text) THEN item.product_id::uuid
        ELSE v.product_id
      END AS matched_pid
      FROM public.order_items AS item
      LEFT JOIN public.product_variations AS v
        ON item.variation_id = v.id::text
        AND v.product_id = ANY(v_pending_ids)
      WHERE item.product_id = ANY(v_pending_text) OR item.variation_id = ANY(v_var_ids_text)
    ) AS m
    WHERE matched_pid IS NOT NULL;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto possui variações vinculadas a vendas');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 3b: vendas legadas em JSON (uma varredura única apenas para os IDs restantes)
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT '(' || pg_catalog.string_agg(u::text, '|') || ')'
    INTO v_prod_regex FROM pg_catalog.unnest(v_pending_ids) AS u;

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT (rm[1])::uuid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM public.orders AS o
    CROSS JOIN LATERAL pg_catalog.regexp_matches(
      COALESCE(o.items::text, '') || ' ' || COALESCE(o.order_data::text, ''),
      v_prod_regex,
      'g'
    ) AS rm
    WHERE COALESCE(o.items::text, '') ~ v_prod_regex
       OR COALESCE(o.order_data::text, '') ~ v_prod_regex;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto possui variações vinculadas a vendas');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 4: movimentações de estoque em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text FROM pg_catalog.unnest(v_pending_ids) AS u;
    SELECT COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_text FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT CASE
        WHEN move.product_id = ANY(v_pending_text) THEN move.product_id::uuid
        ELSE v.product_id
      END AS matched_pid
      FROM public.inventory_moves AS move
      LEFT JOIN public.product_variations AS v
        ON move.variation_id = v.id::text
        AND v.product_id = ANY(v_pending_ids)
      WHERE move.product_id = ANY(v_pending_text) OR move.variation_id = ANY(v_var_ids_text)
    ) AS m
    WHERE matched_pid IS NOT NULL;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(
        v_id::text, 'Produto com movimentação histórica de estoque que deve ser preservada'
      );
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 5a: documentos fiscais, recebimentos e compras normalizados em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text FROM pg_catalog.unnest(v_pending_ids) AS u;
    SELECT
      COALESCE(pg_catalog.array_agg(v.id), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_uuid, v_var_ids_text
    FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT COALESCE(item.product_id, v.product_id) AS matched_pid
      FROM public.goods_receipt_items AS item
      LEFT JOIN public.product_variations AS v ON v.id = item.variation_id AND v.product_id = ANY(v_pending_ids)
      WHERE item.product_id = ANY(v_pending_ids) OR item.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT COALESCE(item.product_id, v.product_id) AS matched_pid
      FROM public.inbound_invoice_items AS item
      LEFT JOIN public.product_variations AS v ON v.id = item.variation_id AND v.product_id = ANY(v_pending_ids)
      WHERE item.product_id = ANY(v_pending_ids) OR item.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT CASE WHEN item.product_id = ANY(v_pending_text) THEN item.product_id::uuid ELSE v.product_id END AS matched_pid
      FROM public.purchase_items AS item
      LEFT JOIN public.product_variations AS v ON v.id::text = item.variation_id AND v.product_id = ANY(v_pending_ids)
      WHERE item.product_id = ANY(v_pending_text) OR item.variation_id = ANY(v_var_ids_text)
    ) AS m
    WHERE matched_pid = ANY(v_pending_ids);

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto vinculado a documento fiscal');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 5b: JSON legado de inbound_invoices, purchases e goods_receipts (varredura única)
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT '(' || pg_catalog.string_agg(u::text, '|') || ')'
    INTO v_prod_regex FROM pg_catalog.unnest(v_pending_ids) AS u;

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT (rm[1])::uuid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT pg_catalog.regexp_matches(COALESCE(invoice.itens::text, ''), v_prod_regex, 'g') AS rm
      FROM public.inbound_invoices AS invoice
      WHERE COALESCE(invoice.itens::text, '') ~ v_prod_regex
      UNION ALL
      SELECT pg_catalog.regexp_matches(COALESCE(purchase.items::text, ''), v_prod_regex, 'g') AS rm
      FROM public.purchases AS purchase
      WHERE COALESCE(purchase.items::text, '') ~ v_prod_regex
      UNION ALL
      SELECT pg_catalog.regexp_matches(COALESCE(receipt.items::text, ''), v_prod_regex, 'g') AS rm
      FROM public.goods_receipts AS receipt
      WHERE COALESCE(receipt.items::text, '') ~ v_prod_regex
    ) AS hits;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(v_id::text, 'Produto vinculado a documento fiscal');
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 6a: referências indexadas / FKs conhecidas de produtos e variações em lote
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    SELECT COALESCE(pg_catalog.array_agg(u::text), ARRAY[]::text[])
    INTO v_pending_text FROM pg_catalog.unnest(v_pending_ids) AS u;
    SELECT
      COALESCE(pg_catalog.array_agg(v.id), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_uuid, v_var_ids_text
    FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids);

    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT l.product_id AS matched_pid FROM public.inventory_labels l WHERE l.product_id = ANY(v_pending_ids) OR l.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT s.product_id FROM public.product_code_sanitation_log s WHERE s.product_id = ANY(v_pending_ids) OR s.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT ph.product_id FROM public.product_price_history ph WHERE ph.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT v.product_id FROM public.product_price_history ph JOIN public.product_variations v ON v.id::text = ph.variation_id::text WHERE v.product_id = ANY(v_pending_ids) AND ph.variation_id::text = ANY(v_var_ids_text)
      UNION ALL
      SELECT sc.product_id FROM public.product_supplier_codes sc WHERE sc.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT v.product_id FROM public.product_supplier_codes sc JOIN public.product_variations v ON v.id = sc.product_variation_id WHERE v.product_id = ANY(v_pending_ids) AND sc.product_variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT su.product_id FROM public.stock_unavailabilities su WHERE su.product_id = ANY(v_pending_ids) OR su.variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT pa.product_id FROM public.product_analytics pa WHERE pa.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT dm.product_id FROM public.desire_matches dm WHERE dm.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT nr.product_id FROM public.ncm_product_reviews nr WHERE nr.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT pi.product_id FROM public.promotion_items pi WHERE pi.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT im.product_id FROM public.inbound_supplier_item_mappings im WHERE im.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT imc.product_id FROM public.inbound_supplier_item_mapping_components imc WHERE imc.product_id = ANY(v_pending_ids)
      UNION ALL
      SELECT v.product_id FROM public.composition_variation_items cvi JOIN public.product_variations v ON v.id = cvi.variation_id OR v.id = cvi.composition_variation_id WHERE v.product_id = ANY(v_pending_ids) AND (cvi.variation_id = ANY(v_var_ids_uuid) OR cvi.composition_variation_id = ANY(v_var_ids_uuid))
      UNION ALL
      SELECT v.product_id FROM public.product_variations pv JOIN public.product_variations v ON v.id = pv.merged_to_variation_id WHERE v.product_id = ANY(v_pending_ids) AND pv.merged_to_variation_id = ANY(v_var_ids_uuid)
      UNION ALL
      SELECT v.product_id FROM public.inventory_move_identity_audit a JOIN public.product_variations v ON v.id::text = a.variation_id::text WHERE v.product_id = ANY(v_pending_ids) AND a.variation_id::text = ANY(v_var_ids_text)
      UNION ALL
      SELECT v.product_id FROM public.catalog_identity_repair_log r JOIN public.product_variations v ON v.id::text = r.old_variation_id OR v.id::text = r.new_variation_id WHERE v.product_id = ANY(v_pending_ids) AND (r.old_variation_id = ANY(v_var_ids_text) OR r.new_variation_id = ANY(v_var_ids_text))
      UNION ALL
      SELECT v.product_id FROM public.catalog_variation_repair_map r JOIN public.product_variations v ON v.id::text = r.old_variation_id OR v.id = r.new_variation_id WHERE v.product_id = ANY(v_pending_ids) AND (r.old_variation_id = ANY(v_var_ids_text) OR r.new_variation_id = ANY(v_var_ids_uuid))
      UNION ALL
      SELECT v.product_id FROM public.post_share_tokens t JOIN public.product_variations v ON v.id::text = t.variation_id WHERE v.product_id = ANY(v_pending_ids) AND t.variation_id = ANY(v_var_ids_text)
    ) AS m
    WHERE matched_pid = ANY(v_pending_ids);

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(
        v_id::text, 'Este produto não pode ser movido para a lixeira porque possui operações históricas vinculadas a uma ou mais variações.'
      );
    END LOOP;
    IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
      v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
    END IF;
  END IF;

  -- Passo 6b: FKs dinâmicas extras (caso haja tabela nova referenciando public.products)
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    FOR v_reference IN
      SELECT
        source_namespace.nspname AS schema_name,
        source_table.relname AS table_name,
        source_column.attname AS column_name,
        pg_catalog.format_type(source_column.atttypid, source_column.atttypmod) AS column_type
      FROM pg_catalog.pg_constraint AS foreign_key
      JOIN pg_catalog.pg_class AS source_table ON source_table.oid = foreign_key.conrelid
      JOIN pg_catalog.pg_namespace AS source_namespace ON source_namespace.oid = source_table.relnamespace
      CROSS JOIN LATERAL ROWS FROM (pg_catalog.unnest(foreign_key.conkey), pg_catalog.unnest(foreign_key.confkey)) AS fkc(source_attnum, target_attnum)
      JOIN pg_catalog.pg_attribute AS source_column ON source_column.attrelid = foreign_key.conrelid AND source_column.attnum = fkc.source_attnum
      WHERE foreign_key.contype = 'f'
        AND foreign_key.confrelid = 'public.products'::regclass
        AND source_namespace.nspname = 'public'
        AND source_table.relname NOT IN (
          'product_variations', 'product_categories', 'product_images',
          'goods_receipt_items', 'product_analytics', 'desire_matches',
          'product_price_history', 'inbound_invoice_items', 'product_supplier_codes',
          'stock_unavailabilities', 'composition_variation_items', 'ncm_product_reviews',
          'promotion_items', 'inbound_supplier_item_mappings', 'inbound_supplier_item_mapping_components'
        )
        AND fkc.target_attnum = (
          SELECT id_col.attnum FROM pg_catalog.pg_attribute AS id_col
          WHERE id_col.attrelid = 'public.products'::regclass AND id_col.attname = 'id' AND NOT id_col.attisdropped
        )
    LOOP
      EXIT WHEN pg_catalog.cardinality(v_pending_ids) = 0;
      EXECUTE pg_catalog.format(
        'SELECT COALESCE(pg_catalog.array_agg(DISTINCT %1$I::uuid), ARRAY[]::uuid[]) FROM %2$I.%3$I WHERE %1$I = ANY($1::%4$s[])',
        v_reference.column_name, v_reference.schema_name, v_reference.table_name, v_reference.column_type
      )
      INTO v_matched_ids
      USING v_pending_ids;

      FOREACH v_id IN ARRAY v_matched_ids LOOP
        v_reasons := v_reasons || pg_catalog.jsonb_build_object(
          v_id::text, 'Este produto não pode ser movido para a lixeira porque possui operações históricas vinculadas a uma ou mais variações.'
        );
      END LOOP;
      IF pg_catalog.cardinality(v_matched_ids) > 0 THEN
        v_pending_ids := ARRAY(SELECT u FROM pg_catalog.unnest(v_pending_ids) AS u WHERE NOT (u = ANY(v_matched_ids)));
      END IF;
    END LOOP;
  END IF;

  -- Passo 6c: varredura única por regex nos snapshots JSONB/auditoria para os IDs restantes (produto + variações)
  IF pg_catalog.cardinality(v_pending_ids) > 0 THEN
    WITH remaining_ids AS (
      SELECT u AS uid, u AS pid FROM pg_catalog.unnest(v_pending_ids) AS u
      UNION ALL
      SELECT v.id AS uid, v.product_id AS pid FROM public.product_variations AS v WHERE v.product_id = ANY(v_pending_ids)
    ),
    regex_src AS (
      SELECT '(' || pg_catalog.string_agg(DISTINCT uid::text, '|') || ')' AS rx FROM remaining_ids
    ),
    raw_hits AS (
      SELECT (pg_catalog.regexp_matches(COALESCE(item.item_snapshot::text, ''), rs.rx, 'g'))[1]::uuid AS hit_uid
      FROM public.goods_receipt_items AS item CROSS JOIN regex_src AS rs WHERE COALESCE(item.item_snapshot::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(item.raw_item::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.inbound_invoice_items AS item CROSS JOIN regex_src AS rs WHERE COALESCE(item.raw_item::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(item.item_snapshot::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.order_items AS item CROSS JOIN regex_src AS rs WHERE COALESCE(item.item_snapshot::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(item.item_snapshot::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.purchase_items AS item CROSS JOIN regex_src AS rs WHERE COALESCE(item.item_snapshot::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(inv.itens::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.inbound_invoices AS inv CROSS JOIN regex_src AS rs WHERE COALESCE(inv.itens::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(o.items::text, '') || ' ' || COALESCE(o.order_data::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.orders AS o CROSS JOIN regex_src AS rs WHERE COALESCE(o.items::text, '') ~ rs.rx OR COALESCE(o.order_data::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(p.items::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.purchases AS p CROSS JOIN regex_src AS rs WHERE COALESCE(p.items::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(r.items::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.goods_receipts AS r CROSS JOIN regex_src AS rs WHERE COALESCE(r.items::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(pg_catalog.to_jsonb(r)::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.catalog_identity_repair_log AS r CROSS JOIN regex_src AS rs WHERE COALESCE(pg_catalog.to_jsonb(r)::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(pg_catalog.to_jsonb(a)::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.inventory_move_identity_audit AS a CROSS JOIN regex_src AS rs WHERE COALESCE(pg_catalog.to_jsonb(a)::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(pg_catalog.to_jsonb(r)::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.catalog_variation_repair_map AS r CROSS JOIN regex_src AS rs WHERE COALESCE(pg_catalog.to_jsonb(r)::text, '') ~ rs.rx
      UNION ALL
      SELECT (pg_catalog.regexp_matches(COALESCE(pg_catalog.to_jsonb(s)::text, ''), rs.rx, 'g'))[1]::uuid
      FROM public.post_share_tokens AS s CROSS JOIN regex_src AS rs WHERE COALESCE(pg_catalog.to_jsonb(s)::text, '') ~ rs.rx
    )
    SELECT COALESCE(pg_catalog.array_agg(DISTINCT ri.pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM raw_hits AS rh
    JOIN remaining_ids AS ri ON ri.uid = rh.hit_uid;

    FOREACH v_id IN ARRAY v_matched_ids LOOP
      v_reasons := v_reasons || pg_catalog.jsonb_build_object(
        v_id::text, 'Este produto não pode ser movido para a lixeira porque possui operações históricas vinculadas a uma ou mais variações.'
      );
    END LOOP;
  END IF;

  -- Retorna preservando exatamente a ordem dos IDs de entrada
  FOREACH v_id IN ARRAY p_product_ids LOOP
    IF v_id IS NULL THEN
      v_reason := 'ID do produto não informado.';
    ELSE
      v_reason := v_reasons ->> v_id::text;
    END IF;
    product_id := v_id;
    can_trash := (v_reason IS NULL);
    trash_block_reason := v_reason;
    RETURN NEXT;
  END LOOP;
END;
$function$;

-- 4) Retenção de telemetria e logs do pg_cron + atualização de estatísticas (ANALYZE)
CREATE OR REPLACE FUNCTION public.cleanup_operational_bloat()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
DECLARE
  v_deleted_telemetry bigint := 0;
  v_deleted_cron_runs bigint := 0;
BEGIN
  DELETE FROM public.supabase_telemetry
  WHERE recorded_at < pg_catalog.now() - interval '14 days';
  GET DIAGNOSTICS v_deleted_telemetry = ROW_COUNT;

  DELETE FROM cron.job_run_details
  WHERE end_time < pg_catalog.now() - interval '7 days';
  GET DIAGNOSTICS v_deleted_cron_runs = ROW_COUNT;

  RETURN pg_catalog.jsonb_build_object(
    'deleted_telemetry', v_deleted_telemetry,
    'deleted_cron_runs', v_deleted_cron_runs
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.cleanup_operational_bloat() FROM PUBLIC, anon, authenticated;

SELECT public.cleanup_operational_bloat();

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'cleanup-operational-bloat' LIMIT 1;
  IF v_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_job_id);
  END IF;
  PERFORM cron.schedule(
    'cleanup-operational-bloat',
    '45 6 * * *',
    'SELECT public.cleanup_operational_bloat();'
  );
END $$;

ALTER TABLE public.orders SET (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);
ALTER TABLE public.people SET (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);
ALTER TABLE public.whatsapp_messages SET (autovacuum_vacuum_scale_factor = 0.05);

ANALYZE public.people;
ANALYZE public.orders;
ANALYZE public.products;
ANALYZE public.product_variations;
ANALYZE public.whatsapp_messages;
ANALYZE public.supabase_telemetry;

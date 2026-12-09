-- A product linked to an existing temporary sale line is an original sale exit.
-- Keep the existing transaction, lineage and reversal guards intact.
BEGIN;

DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.reconcile_sale_order_stock_lines(text,text,jsonb,jsonb,jsonb,boolean)'::regprocedure)
       IS DISTINCT FROM '9a03dbd94f8c0b834fe6a88901968763'
     OR (SELECT md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.create_order_with_inventory_transaction(text,jsonb,jsonb,jsonb,boolean)'::regprocedure)
       IS DISTINCT FROM 'ff83716f53759010da264c3d22959ee7' THEN
    RAISE EXCEPTION 'As funções de estoque do pedido mudaram; revise a migration.';
  END IF;

  v_definition := pg_catalog.pg_get_functiondef(
    'public.reconcile_sale_order_stock_lines(text,text,jsonb,jsonb,jsonb,boolean)'::regprocedure);

  v_old := $old$  v_is_combo boolean;$old$;
  v_new := $new$  v_is_combo boolean;
  v_historical_link boolean;
  v_move_date timestamptz;$new$;
  IF length(v_definition) - length(replace(v_definition, v_old, '')) <> length(v_old) THEN
    RAISE EXCEPTION 'Declaração da função de estoque não corresponde ao esperado.';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);

  v_old := $old$    v_reason := 'sale-stock-adjustment:' || v_tag;$old$;
  v_new := $new$    v_reason := 'sale-stock-adjustment:' || v_tag;
    v_move_date := now();
    v_historical_link := false;

    -- Prefer the stable line ID; only use position for a legacy line without an ID.
    IF v_action.value->>'action' = 'add' AND jsonb_typeof(v_after) = 'object' THEN
      SELECT EXISTS (
        SELECT 1
          FROM jsonb_array_elements(p_previous_items) WITH ORDINALITY old_item(value, item_index)
         WHERE (NULLIF(btrim(old_item.value->>'productId'), '') IS NULL
                OR COALESCE((old_item.value->>'isTemporaryProduct')::boolean, false))
           AND old_item.value->>'itemType' IS DISTINCT FROM 'service'
           AND COALESCE(old_item.value->>'condition', '') NOT IN ('usado', 'salvado')
           AND (
             (NULLIF(v_after->>'itemId', '') IS NOT NULL
              AND old_item.value->>'orderItemId' = v_after->>'itemId')
             OR (old_item.item_index = (v_after->>'index')::integer
                 AND (NULLIF(v_after->>'itemId', '') IS NULL
                      OR NULLIF(old_item.value->>'orderItemId', '') IS NULL))
           )
      ) INTO v_historical_link;

      IF v_historical_link THEN
        SELECT COALESCE(NULLIF(p_previous_lineage->>'originalSaleDate', '')::timestamptz,
                        NULLIF(o.order_data->>'date', '')::timestamptz, o.created_at)
          INTO v_move_date FROM public.orders o WHERE o.id = p_order_id;
        IF v_move_date IS NULL THEN
          RAISE EXCEPTION 'Não foi possível identificar a data original da venda.';
        END IF;
      END IF;
    END IF;$new$;
  IF length(v_definition) - length(replace(v_definition, v_old, '')) <> length(v_old) THEN
    RAISE EXCEPTION 'Ponto de criação das saídas não corresponde ao esperado.';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);

  v_old := $old$'exit', v_component_quantity, now(), 'Saída - Pedido #'$old$;
  v_new := $new$'exit', v_component_quantity, v_move_date, 'Saída - Pedido #'$new$;
  IF length(v_definition) - length(replace(v_definition, v_old, '')) <> length(v_old) THEN
    RAISE EXCEPTION 'Data do componente não corresponde ao esperado.';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);

  v_old := $old$'exit', v_quantity, now(), 'Saída - Pedido #'$old$;
  v_new := $new$'exit', v_quantity, v_move_date, 'Saída - Pedido #'$new$;
  IF length(v_definition) - length(replace(v_definition, v_old, '')) <> length(v_old) THEN
    RAISE EXCEPTION 'Data da saída não corresponde ao esperado.';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);

  v_old := $old$jsonb_build_object('status', 'effective', 'orderId', p_order_id, 'note', v_note)::text$old$;
  v_new := $new$(jsonb_build_object('status', 'effective', 'orderId', p_order_id)
              || CASE WHEN v_historical_link THEN '{}'::jsonb
                      ELSE jsonb_build_object('note', v_note) END)::text$new$;
  IF length(v_definition) - length(replace(v_definition, v_old, '')) <> 2 * length(v_old) THEN
    RAISE EXCEPTION 'Observações das saídas não correspondem ao esperado.';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;

  v_definition := pg_catalog.pg_get_functiondef(
    'public.create_order_with_inventory_transaction(text,jsonb,jsonb,jsonb,boolean)'::regprocedure);

  -- Pass the persisted date from before the edit to the line-level routine.
  v_old := $old$COALESCE(v_existing.items, '[]'::jsonb), p_items, v_stock_lineage, false$old$;
  v_new := $new$COALESCE(v_existing.items, '[]'::jsonb), p_items,
      (CASE WHEN v_stock_lineage IS NULL OR v_stock_lineage = 'null'::jsonb
            THEN jsonb_build_object('version', 1, 'lines', '[]'::jsonb)
            ELSE v_stock_lineage END)
        || jsonb_build_object('originalSaleDate',
             COALESCE(NULLIF(v_existing.order_data->>'date', ''), v_existing.created_at::text)), false$new$;
  IF length(v_definition) - length(replace(v_definition, v_old, '')) <> length(v_old) THEN
    RAISE EXCEPTION 'Chamada da função de linhas não corresponde ao esperado.';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);

  -- Orders with no previous stock exit take the existing full-write path.
  v_old := $old$v_date := COALESCE(NULLIF(p_order_payload->'order_data'->>'date', '')::timestamptz, now());$old$;
  v_new := $new$v_date := COALESCE(
    CASE WHEN p_is_update AND v_order_type = 'sale' AND v_prior_effect = 'exit'
      AND EXISTS (
        SELECT 1
          FROM jsonb_array_elements(COALESCE(v_existing.items, '[]'::jsonb)) WITH ORDINALITY old_item(value, item_index)
          JOIN jsonb_array_elements(p_items) WITH ORDINALITY new_item(value, item_index)
            ON (NULLIF(new_item.value->>'orderItemId', '') IS NOT NULL
                AND old_item.value->>'orderItemId' = new_item.value->>'orderItemId')
            OR (old_item.item_index = new_item.item_index
                AND (NULLIF(old_item.value->>'orderItemId', '') IS NULL
                     OR NULLIF(new_item.value->>'orderItemId', '') IS NULL))
         WHERE (NULLIF(btrim(old_item.value->>'productId'), '') IS NULL
                OR COALESCE((old_item.value->>'isTemporaryProduct')::boolean, false))
           AND old_item.value->>'itemType' IS DISTINCT FROM 'service'
           AND COALESCE(old_item.value->>'condition', '') NOT IN ('usado', 'salvado')
           AND NULLIF(btrim(new_item.value->>'productId'), '') IS NOT NULL
           AND NOT COALESCE((new_item.value->>'isTemporaryProduct')::boolean, false)
           AND new_item.value->>'itemType' IS DISTINCT FROM 'service'
           AND COALESCE(new_item.value->>'condition', '') NOT IN ('usado', 'salvado')
      ) THEN COALESCE(NULLIF(v_existing.order_data->>'date', '')::timestamptz,
                      v_existing.created_at) END,
    NULLIF(p_order_payload->'order_data'->>'date', '')::timestamptz, now());$new$;
  IF length(v_definition) - length(replace(v_definition, v_old, '')) <> length(v_old) THEN
    RAISE EXCEPTION 'Data do pedido não corresponde ao esperado.';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$migration$;

COMMIT;

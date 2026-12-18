-- Limit variation lookups to this STABLE call. The original pending set
-- can only shrink. Keep each step's product filter and reason precedence.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';

DO $migration$
DECLARE
  v_oid constant oid := 'public.get_products_trash_eligibility(uuid[])'::pg_catalog.regprocedure;
  v_body text;
  v_definition text;
  v_head text;
  v_tail text;
  v_new_body text;
  v_split integer;
  v_documents constant text := pg_catalog.replace($sql$    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT COALESCE(item.product_id, v.product_id) AS matched_pid$sql$, E'\r', '');
  v_history constant text := pg_catalog.replace($sql$    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid), ARRAY[]::uuid[])
    INTO v_matched_ids
    FROM (
      SELECT l.product_id AS matched_pid FROM public.inventory_labels$sql$, E'\r', '');
  v_rows constant text := 'ROWS FROM (pg_catalog.unnest(v_batch_variation_ids), pg_catalog.unnest(v_batch_parent_ids)) AS v(id, product_id)';
  v_shared constant text := $sql$    WITH batch_variations AS MATERIALIZED (
      SELECT v.id, v.product_id FROM ROWS FROM (pg_catalog.unnest(v_batch_variation_ids), pg_catalog.unnest(v_batch_parent_ids)) AS v(id, product_id)
      WHERE v.product_id = ANY(v_pending_ids)
    )
$sql$;
BEGIN
  SELECT pg_catalog.replace(p.prosrc, E'\r\n', E'\n'),
         pg_catalog.replace(pg_catalog.pg_get_functiondef(p.oid), E'\r\n', E'\n')
  INTO v_body, v_definition
  FROM pg_catalog.pg_proc AS p
  WHERE p.oid = v_oid AND p.prosecdef AND p.provolatile = 's'
    AND p.proconfig = ARRAY['search_path=""', 'row_security=off']
    AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
    AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
    AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE');

  IF pg_catalog.md5(v_body) IS DISTINCT FROM '978f245e902042536e78960e4d76e6d2'
    OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint AS c
      WHERE c.conrelid = 'public.product_variations'::pg_catalog.regclass
        AND c.contype = 'p' AND pg_catalog.pg_get_constraintdef(c.oid) = 'PRIMARY KEY (id)'
    ) OR 2 <> (
      SELECT count(*) FROM pg_catalog.pg_attribute
      WHERE attrelid = 'public.product_variations'::pg_catalog.regclass
        AND attname IN ('id', 'product_id') AND atttypid = 'uuid'::pg_catalog.regtype
        AND attnotnull AND NOT attisdropped
    ) THEN
    RAISE EXCEPTION 'Recheck trash eligibility and variation identity';
  END IF;

  -- Keep the stock check and initial table lookup. Parallel arrays are
  -- paired by the same unique ordering and live only for this invocation.
  v_split := pg_catalog.strpos(v_body, '    SELECT COALESCE(pg_catalog.array_agg(DISTINCT matched_pid)');
  v_head := pg_catalog.left(v_body, v_split - 1);
  v_tail := pg_catalog.substr(v_body, v_split);
  v_head := pg_catalog.replace(v_head, '  v_reasons jsonb', $sql$  v_batch_variation_ids uuid[];
  v_batch_parent_ids uuid[];
  v_reasons jsonb$sql$);
  v_head := pg_catalog.replace(v_head, pg_catalog.replace($sql$    SELECT
      COALESCE(pg_catalog.array_agg(v.id), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_var_ids_uuid, v_var_ids_text
    FROM public.product_variations AS v
    WHERE v.product_id = ANY(v_pending_ids);$sql$, E'\r', ''), $sql$    -- O lote de pendentes só diminui. Ordene ambas as colunas pela mesma chave única.
    SELECT
      COALESCE(pg_catalog.array_agg(v.id ORDER BY v.id), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(v.product_id ORDER BY v.id), ARRAY[]::uuid[]),
      COALESCE(pg_catalog.array_agg(v.id::text), ARRAY[]::text[])
    INTO v_batch_variation_ids, v_batch_parent_ids, v_var_ids_text
    FROM public.product_variations AS v
    WHERE v.product_id = ANY(v_pending_ids);$sql$);

  -- Only alias v represents eligible variations. The merge source pv
  -- must still search outside the batch for references to a destination.
  v_tail := pg_catalog.replace(v_tail, 'public.product_variations AS v', v_rows);
  v_tail := pg_catalog.replace(v_tail, 'LEFT JOIN ' || v_rows || ' ON v.id',
                               'LEFT JOIN batch_variations v ON v.id');
  v_tail := pg_catalog.replace(v_tail, 'JOIN public.product_variations v ON',
                               'JOIN batch_variations v ON');

  -- Reuse one narrow set for the three document joins and another for
  -- the eight history joins. Other checks need just one pass each.
  v_tail := pg_catalog.replace(v_tail, v_documents, v_shared || v_documents);
  v_tail := pg_catalog.replace(v_tail, v_history, v_shared || v_history);

  v_new_body := pg_catalog.replace(v_head || v_tail, E'\r\n', E'\n');
  IF pg_catalog.md5(v_new_body) IS DISTINCT FROM 'dad2df01fc7024e5d83b4ebf1147620b' THEN
    RAISE EXCEPTION 'Unexpected transformation of trash eligibility';
  END IF;
  EXECUTE pg_catalog.replace(v_definition, v_body, v_new_body);
  IF (SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc p WHERE p.oid = v_oid)
    IS DISTINCT FROM 'dad2df01fc7024e5d83b4ebf1147620b' THEN
    RAISE EXCEPTION 'Installed trash eligibility does not match the reviewed definition';
  END IF;
END;
$migration$;

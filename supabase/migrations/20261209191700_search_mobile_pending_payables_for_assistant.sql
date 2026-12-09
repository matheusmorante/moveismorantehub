BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $precondition$
BEGIN
  IF to_regclass('public.financial_transactions') IS NULL THEN
    RAISE EXCEPTION 'Required table public.financial_transactions is missing';
  END IF;

  IF to_regclass('public.financial_categories') IS NULL THEN
    RAISE EXCEPTION 'Required table public.financial_categories is missing';
  END IF;

  IF to_regprocedure('public.search_mobile_pending_payables_for_assistant(text,text,numeric,integer)') IS NOT NULL THEN
    RAISE EXCEPTION 'Function public.search_mobile_pending_payables_for_assistant already exists';
  END IF;
END
$precondition$;

-- Search and narrow pending transactions on the server before returning rows.
-- The caller continues applying its existing match rules to this candidate set.
CREATE FUNCTION public.search_mobile_pending_payables_for_assistant(
  p_query text DEFAULT NULL,
  p_supplier text DEFAULT NULL,
  p_amount numeric DEFAULT NULL,
  p_limit integer DEFAULT 100
) RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_query text := nullif(
    public.immutable_unaccent(pg_catalog.lower(pg_catalog.btrim(coalesce(p_query, '')))),
    ''
  );
  v_supplier text := nullif(
    public.immutable_unaccent(pg_catalog.lower(pg_catalog.btrim(coalesce(p_supplier, '')))),
    ''
  );
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 100);
  v_tokens text[] := ARRAY[]::text[];
  v_rows jsonb := '[]'::jsonb;
BEGIN
  IF p_amount IS NULL AND v_query IS NULL AND v_supplier IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('rows', v_rows);
  END IF;

  SELECT coalesce(
    pg_catalog.array_agg(DISTINCT split_token),
    ARRAY[]::text[]
  )
  INTO v_tokens
  FROM pg_catalog.regexp_split_to_table(coalesce(v_query, ''), '\s+') AS token(split_token)
  WHERE pg_catalog.length(split_token) > 3;

  WITH source_rows AS (
    SELECT
      transaction_row.id,
      transaction_row.type,
      transaction_row.amount,
      transaction_row.date,
      transaction_row.transaction_time,
      transaction_row.description,
      transaction_row.payment_method,
      transaction_row.category_id,
      coalesce(category.name, transaction_row.category_name, 'Despesa não classificada') AS category_name,
      transaction_row.result_nature,
      transaction_row.counterparty,
      transaction_row.collaborator_id,
      transaction_row.collaborator_name,
      transaction_row.purpose,
      transaction_row.vehicle_id,
      coalesce(transaction_row.due_date, transaction_row.date) AS due_date,
      transaction_row.due_day,
      transaction_row.is_recurring,
      transaction_row.installments_total,
      transaction_row.installment_number,
      transaction_row.notes,
      transaction_row.origin,
      transaction_row.created_by,
      transaction_row.status,
      transaction_row.created_at,
      transaction_row.updated_at,
      public.immutable_unaccent(pg_catalog.lower(coalesce(transaction_row.description, ''))) AS normalized_description,
      public.immutable_unaccent(pg_catalog.lower(coalesce(transaction_row.counterparty, ''))) AS normalized_counterparty,
      public.immutable_unaccent(
        pg_catalog.lower(coalesce(category.name, transaction_row.category_name, 'Despesa não classificada'))
      ) AS normalized_category
    FROM public.financial_transactions AS transaction_row
    LEFT JOIN public.financial_categories AS category
      ON category.id::text = transaction_row.category_id
    WHERE transaction_row.status::text = 'PENDING'
  ), matched AS (
    SELECT *
    FROM source_rows
    WHERE
      (p_amount IS NOT NULL AND pg_catalog.abs(amount - p_amount) < 0.01)
      OR (
        v_supplier IS NOT NULL
        AND (
          pg_catalog.strpos(normalized_description, v_supplier) > 0
          OR pg_catalog.strpos(normalized_counterparty, v_supplier) > 0
        )
      )
      OR (
        v_query IS NOT NULL
        AND (
          (normalized_description <> '' AND pg_catalog.strpos(v_query, normalized_description) > 0)
          OR (normalized_counterparty <> '' AND pg_catalog.strpos(v_query, normalized_counterparty) > 0)
          OR EXISTS (
            SELECT 1
            FROM pg_catalog.unnest(v_tokens) AS token(value)
            WHERE pg_catalog.strpos(normalized_description, token.value) > 0
              OR pg_catalog.strpos(normalized_counterparty, token.value) > 0
              OR pg_catalog.strpos(normalized_category, token.value) > 0
          )
        )
      )
  ), limited AS (
    SELECT *
    FROM matched
    ORDER BY date ASC
    LIMIT v_limit
  )
  SELECT coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', id,
        'type', type,
        'amount', amount,
        'date', date,
        'transaction_time', transaction_time,
        'description', description,
        'payment_method', payment_method,
        'category_id', category_id,
        'category_name', category_name,
        'result_nature', result_nature,
        'counterparty', counterparty,
        'collaborator_id', collaborator_id,
        'collaborator_name', collaborator_name,
        'purpose', purpose,
        'vehicle_id', vehicle_id,
        'due_date', due_date,
        'due_day', due_day,
        'is_recurring', is_recurring,
        'installments_total', installments_total,
        'installment_number', installment_number,
        'notes', notes,
        'origin', origin,
        'created_by', created_by,
        'status', status,
        'created_at', created_at,
        'updated_at', updated_at
      ) ORDER BY date ASC
    ),
    '[]'::jsonb
  ) INTO v_rows
  FROM limited;

  RETURN pg_catalog.jsonb_build_object('rows', v_rows);
END;
$function$;

REVOKE ALL ON FUNCTION public.search_mobile_pending_payables_for_assistant(text, text, numeric, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_mobile_pending_payables_for_assistant(text, text, numeric, integer)
  TO authenticated, service_role;

COMMIT;

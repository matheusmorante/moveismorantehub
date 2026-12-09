BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

DO $preflight$
BEGIN
  IF (SELECT pg_catalog.md5(prosrc) FROM pg_catalog.pg_proc
      WHERE oid = 'public.search_mobile_pending_payables_for_assistant(text,text,numeric,integer)'::pg_catalog.regprocedure)
      IS DISTINCT FROM 'c1b44fd209806d12ceb121b48e97d16a'
     OR pg_catalog.to_regcollation('pg_catalog."und-x-icu"') IS NULL THEN
    RAISE EXCEPTION 'Pending payables search or text collation changed since review';
  END IF;
END;
$preflight$;

-- The mobile service normalizes the input and supplies the same words used by
-- its three existing matching rules. Apply the matching rule before the limit.
CREATE FUNCTION public.find_mobile_pending_payables(
  p_mode text,
  p_query text,
  p_supplier text,
  p_words text[],
  p_amount double precision,
  p_legacy_category_names jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_rows jsonb;
  v_whitespace constant text := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
  v_marks constant text := U&'[\0300-\036F]';
  v_query text := coalesce(p_query, '');
  v_supplier text := coalesce(p_supplier, '');
  v_words text[] := coalesce(p_words, ARRAY[]::text[]);
  v_has_catalog boolean;
BEGIN
  IF p_mode IS NULL OR p_mode NOT IN ('draft', 'lookup', 'payment') THEN
    RAISE EXCEPTION 'Invalid pending payables search mode' USING ERRCODE = '22023';
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.financial_categories) INTO v_has_catalog;
  IF NOT v_has_catalog AND p_legacy_category_names IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('rows', '[]'::jsonb, 'needs_legacy_categories', true);
  END IF;

  WITH pending AS (
    SELECT
      t.id, t.type, t.amount, t.date, t.transaction_time, t.description, t.payment_method, t.category_id,
      coalesce(
        CASE WHEN v_has_catalog THEN nullif(c.name, '')
          ELSE nullif(p_legacy_category_names->>t.category_id, '') END,
        nullif(t.category_name, ''), 'Despesa não classificada'
      ) AS category_name,
      t.category_name AS stored_category_name,
      t.result_nature, t.counterparty, t.collaborator_id, t.collaborator_name, t.purpose, t.vehicle_id,
      coalesce(t.due_date, t.date) AS due_date,
      t.due_day, t.is_recurring, t.installments_total, t.installment_number,
      t.notes, t.origin, t.created_by, t.status, t.created_at, t.updated_at
    FROM public.financial_transactions AS t
    LEFT JOIN public.financial_categories AS c ON c.id::text = t.category_id
    WHERE t.status = 'PENDING'
  ), matched AS (
    SELECT p.*, amount_match.value AS matches_amount
    FROM pending AS p
    CROSS JOIN LATERAL (
      SELECT
        pg_catalog.btrim(pg_catalog.lower(pg_catalog.regexp_replace(
          pg_catalog.normalize(coalesce(p.description, ''), 'NFD'), v_marks, '', 'g'
        ) COLLATE pg_catalog."und-x-icu"), v_whitespace) AS description,
        pg_catalog.btrim(pg_catalog.lower(pg_catalog.regexp_replace(
          pg_catalog.normalize(coalesce(p.counterparty, ''), 'NFD'), v_marks, '', 'g'
        ) COLLATE pg_catalog."und-x-icu"), v_whitespace) AS counterparty,
        pg_catalog.btrim(pg_catalog.lower(pg_catalog.regexp_replace(
          pg_catalog.normalize(p.category_name, 'NFD'), v_marks, '', 'g'
        ) COLLATE pg_catalog."und-x-icu"), v_whitespace) AS category
    ) AS normalized
    CROSS JOIN LATERAL (
      SELECT coalesce(p_mode = 'payment' AND p_amount > 0
        AND pg_catalog.abs(p.amount::double precision - p_amount) < 0.01, false)
        AS value
    ) AS amount_match
    CROSS JOIN LATERAL (
      SELECT v_supplier <> '' AND (
        pg_catalog.strpos(normalized.description, v_supplier) > 0
        OR pg_catalog.strpos(normalized.counterparty, v_supplier) > 0
      ) AS supplier,
      normalized.counterparty <> '' AND pg_catalog.strpos(v_query, normalized.counterparty) > 0 AS counterparty,
      normalized.description <> '' AND pg_catalog.strpos(v_query, normalized.description) > 0 AS description
    ) AS text_match
    WHERE CASE p_mode
      WHEN 'draft' THEN v_supplier <> '' AND (text_match.supplier OR text_match.counterparty)
      WHEN 'lookup' THEN
        text_match.supplier OR text_match.counterparty OR text_match.description
        OR EXISTS (
          SELECT 1 FROM pg_catalog.unnest(v_words) AS word(value)
          WHERE pg_catalog.strpos(normalized.description, word.value) > 0
             OR pg_catalog.strpos(normalized.counterparty, word.value) > 0
             OR pg_catalog.strpos(normalized.category, word.value) > 0
        )
      WHEN 'payment' THEN
        amount_match.value OR (
          pg_catalog.cardinality(v_words) > 0 AND (
            NOT EXISTS (SELECT 1 FROM pg_catalog.unnest(v_words) AS word(value)
                        WHERE pg_catalog.strpos(normalized.description, word.value) = 0)
            OR NOT EXISTS (SELECT 1 FROM pg_catalog.unnest(v_words) AS word(value)
                           WHERE pg_catalog.strpos(normalized.counterparty, word.value) = 0)
            OR NOT EXISTS (SELECT 1 FROM pg_catalog.unnest(v_words) AS word(value)
                           WHERE pg_catalog.strpos(normalized.category, word.value) = 0)
          )
        )
    END
    ORDER BY amount_match.value DESC, p.date ASC
    LIMIT CASE WHEN p_mode = 'payment' THEN 1 ELSE 1000 END
  )
  SELECT coalesce(
    pg_catalog.jsonb_agg(pg_catalog.to_jsonb(matched) - 'matches_amount' ORDER BY matches_amount DESC, date ASC),
    '[]'::jsonb
  ) INTO v_rows FROM matched;

  RETURN pg_catalog.jsonb_build_object('rows', v_rows);
END;
$function$;

REVOKE ALL ON FUNCTION public.find_mobile_pending_payables(text, text, text, text[], double precision, jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_mobile_pending_payables(text, text, text, text[], double precision, jsonb)
  TO authenticated, service_role;

COMMIT;

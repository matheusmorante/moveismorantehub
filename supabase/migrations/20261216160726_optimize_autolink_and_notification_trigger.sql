SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '20s';

CREATE OR REPLACE FUNCTION public.customer_support_auto_link_conversations(p_conversation_ids uuid[])
RETURNS TABLE(conversation_id uuid, customer_id text, customer_link_status text, customer_full_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET statement_timeout TO '10s'
AS $$
DECLARE
  v_requested_count integer := pg_catalog.cardinality(COALESCE(p_conversation_ids, ARRAY[]::uuid[]));
BEGIN
  IF auth.uid() IS NULL OR NOT public.customer_support_can_view() THEN
    RAISE EXCEPTION 'CUSTOMER_SUPPORT_PERMISSION_DENIED' USING ERRCODE = '42501';
  END IF;
  IF NOT public.customer_support_can_view_commercial_info() THEN
    RAISE EXCEPTION 'CUSTOMER_SUPPORT_COMMERCIAL_PERMISSION_DENIED' USING ERRCODE = '42501';
  END IF;
  IF v_requested_count > 100 THEN
    RAISE EXCEPTION 'CUSTOMER_SUPPORT_AUTO_LINK_BATCH_INVALID' USING ERRCODE = '22023';
  END IF;
  IF v_requested_count = 0 THEN
    RETURN;
  END IF;

  WITH target_numbers AS (
    SELECT
      conversation.id AS conversation_id,
      pg_catalog.regexp_replace(pg_catalog.regexp_replace(phone.value, '[^0-9]', '', 'g'), '^0+', '') AS digits
    FROM public.whatsapp_conversations AS conversation
    CROSS JOIN LATERAL (VALUES
      (NULLIF(conversation.contact_wa_id, '')),
      (NULLIF(conversation.contact_phone, ''))
    ) AS phone(value)
    WHERE conversation.id = ANY(COALESCE(p_conversation_ids, ARRAY[]::uuid[]))
      AND conversation.customer_id IS NULL
      AND conversation.customer_link_status <> 'manually_linked'
      AND conversation.business_phone_number_id NOT LIKE 'test-artifact:%'
      AND phone.value IS NOT NULL
  ),
  target_parsed AS MATERIALIZED (
    SELECT
      target.conversation_id,
      target.digits,
      pg_catalog.right(target.digits, 8) AS last8,
      CASE
        WHEN target.digits LIKE '55%' AND pg_catalog.length(target.digits) IN (12, 13) THEN pg_catalog.substr(target.digits, 3)
        WHEN pg_catalog.length(target.digits) IN (10, 11) THEN target.digits
        ELSE NULL
      END AS brazilian_local
    FROM target_numbers AS target
    WHERE pg_catalog.length(target.digits) >= 8
  ),
  target_last8 AS MATERIALIZED (
    SELECT ARRAY(SELECT DISTINCT t.last8 FROM target_parsed AS t) AS vals
  ),
  person_numbers AS (
    SELECT
      person.id,
      pg_catalog.regexp_replace(pg_catalog.regexp_replace(person.phone, '[^0-9]', '', 'g'), '^0+', '') AS digits
    FROM public.people AS person
    WHERE (person.deleted IS NULL OR person.deleted = false)
      AND NULLIF(person.phone, '') IS NOT NULL
      AND pg_catalog.right(pg_catalog.regexp_replace(person.phone, '[^0-9]', '', 'g'), 8)
          = ANY((SELECT vals FROM target_last8))
  ),
  person_parsed AS (
    SELECT
      person.id,
      person.digits,
      pg_catalog.right(person.digits, 8) AS last8,
      CASE
        WHEN person.digits LIKE '55%' AND pg_catalog.length(person.digits) IN (12, 13) THEN pg_catalog.substr(person.digits, 3)
        WHEN pg_catalog.length(person.digits) IN (10, 11) THEN person.digits
        ELSE NULL
      END AS brazilian_local
    FROM person_numbers AS person
    WHERE pg_catalog.length(person.digits) >= 8
  ),
  matches AS (
    SELECT DISTINCT target.conversation_id, person.id AS customer_id
    FROM target_parsed AS target
    JOIN person_parsed AS person
      ON person.last8 = target.last8
     AND CASE
       WHEN target.brazilian_local IS NOT NULL AND person.brazilian_local IS NOT NULL THEN
         pg_catalog.left(target.brazilian_local, 2) = pg_catalog.left(person.brazilian_local, 2)
         AND pg_catalog.right(target.brazilian_local, 8) = pg_catalog.right(person.brazilian_local, 8)
       ELSE
         pg_catalog.right(target.digits, pg_catalog.length(person.digits)) = person.digits
         OR pg_catalog.right(person.digits, pg_catalog.length(target.digits)) = target.digits
     END
  ),
  unique_matches AS (
    SELECT match.conversation_id, pg_catalog.min(match.customer_id) AS customer_id
    FROM matches AS match
    GROUP BY match.conversation_id
    HAVING count(*) = 1
  )
  UPDATE public.whatsapp_conversations AS conversation
  SET customer_id = unique_match.customer_id,
      customer_link_status = 'auto_matched',
      updated_at = pg_catalog.now()
  FROM unique_matches AS unique_match
  WHERE conversation.id = unique_match.conversation_id
    AND conversation.customer_id IS NULL
    AND conversation.customer_link_status <> 'manually_linked'
    AND conversation.business_phone_number_id NOT LIKE 'test-artifact:%';

  RETURN QUERY
  SELECT conversation.id, conversation.customer_id, conversation.customer_link_status, person.full_name
  FROM public.whatsapp_conversations AS conversation
  JOIN public.people AS person ON person.id = conversation.customer_id
  WHERE conversation.id = ANY(COALESCE(p_conversation_ids, ARRAY[]::uuid[]))
    AND (person.deleted IS NULL OR person.deleted = false)
    AND conversation.business_phone_number_id NOT LIKE 'test-artifact:%';
END;
$$;

CREATE OR REPLACE FUNCTION public.suppress_test_artifact_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_order_data jsonb;
BEGIN
  IF NEW.order_data IS NOT NULL
     AND public.test_artifact_is_test(pg_catalog.jsonb_build_object('order_data', NEW.order_data)) THEN
    RETURN NULL;
  END IF;

  IF NULLIF(NEW.order_id, '') IS NOT NULL THEN
    SELECT o.order_data INTO v_order_data
    FROM public.orders AS o
    WHERE o.id = NEW.order_id;

    IF v_order_data IS NOT NULL
       AND public.test_artifact_is_test(pg_catalog.jsonb_build_object('order_data', v_order_data)) THEN
      RETURN NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

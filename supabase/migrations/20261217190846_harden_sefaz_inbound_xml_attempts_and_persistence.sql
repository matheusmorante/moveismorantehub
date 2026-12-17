ALTER TABLE public.sefaz_inbound_xml_consult_attempts
  DROP CONSTRAINT IF EXISTS sefaz_inbound_xml_consult_attempts_result_check,
  ADD CONSTRAINT sefaz_inbound_xml_consult_attempts_result_check
    CHECK (
      (result)::text = ANY (
        (ARRAY[
          'full_received'::character varying,
          'summary'::character varying,
          'no_document'::character varying,
          'full_without_commercial_data'::character varying
        ])::text[]
      )
    ),
  DROP CONSTRAINT IF EXISTS sefaz_inbound_xml_consult_attempts_access_key_check,
  ADD CONSTRAINT sefaz_inbound_xml_consult_attempts_access_key_check
    CHECK (((access_key)::text ~ '^[0-9]{6}[A-Z0-9]{12}[0-9]{26}$'::text));

CREATE OR REPLACE FUNCTION public.persist_sefaz_inbound_invoice(
  p_invoice jsonb,
  p_received_full_xml boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_invoice public.inbound_invoices%ROWTYPE;
  v_invoice_id uuid;
  v_incoming_items jsonb;
  v_has_commercial_items boolean := false;
  v_accept_full_xml boolean := false;
  v_is_salvados_only boolean := false;
  v_emitter_doc text;
  v_resolved_serie text;
  v_resolved_nsu text;
BEGIN
  IF p_invoice IS NULL
     OR pg_catalog.jsonb_typeof(p_invoice) IS DISTINCT FROM 'object'
     OR p_received_full_xml IS NULL
     OR NULLIF(pg_catalog.btrim(p_invoice ->> 'chave_acesso'), '') IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'INVALID_INBOUND_INVOICE_PAYLOAD';
  END IF;

  v_invoice := pg_catalog.jsonb_populate_record(
    NULL::public.inbound_invoices,
    p_invoice
  );

  v_resolved_serie := COALESCE(NULLIF(pg_catalog.btrim(v_invoice.serie), ''), '1');
  v_resolved_nsu := NULLIF(NULLIF(pg_catalog.btrim(COALESCE(v_invoice.nsu, '')), ''), '0');

  v_emitter_doc := NULLIF(
    pg_catalog.regexp_replace(
      pg_catalog.upper(COALESCE(v_invoice.emitente_cnpj, '')),
      '[^A-Z0-9]',
      '',
      'g'
    ),
    ''
  );

  IF v_invoice.supplier_id IS NULL AND v_emitter_doc IS NOT NULL THEN
    SELECT s.id
      INTO v_invoice.supplier_id
      FROM public.people s
     WHERE s.person_type IN ('supplier', 'suppliers')
       AND s.deleted IS NOT TRUE
       AND pg_catalog.regexp_replace(
             pg_catalog.upper(COALESCE(s.cpf_cnpj, '')),
             '[^A-Z0-9]',
             '',
             'g'
           ) = v_emitter_doc
     ORDER BY
       (CASE
          WHEN s.active IS TRUE
           AND COALESCE('salvados' = ANY(s.stock_origins), false)
           AND NOT COALESCE('normal' = ANY(s.stock_origins), false)
          THEN 0
          WHEN COALESCE('salvados' = ANY(s.stock_origins), false)
           AND NOT COALESCE('normal' = ANY(s.stock_origins), false)
          THEN 1
          WHEN s.active IS TRUE THEN 2
          ELSE 3
        END),
       s.full_name ASC
     LIMIT 1;
  END IF;

  IF v_invoice.supplier_id IS NULL THEN
    SELECT s.id INTO v_invoice.supplier_id
      FROM public.find_inbound_invoice_history_supplier(
        v_invoice.emitente_cnpj,
        v_invoice.ambiente,
        v_invoice.chave_acesso
      ) s;
  END IF;

  IF v_invoice.supplier_id IS NOT NULL THEN
    SELECT COALESCE('salvados' = ANY(s.stock_origins), false)
           AND NOT COALESCE('normal' = ANY(s.stock_origins), false)
      INTO v_is_salvados_only
      FROM public.people s
     WHERE s.id = v_invoice.supplier_id;
  END IF;

  v_incoming_items := CASE
    WHEN pg_catalog.jsonb_typeof(v_invoice.itens) = 'array' THEN v_invoice.itens
    ELSE '[]'::jsonb
  END;

  SELECT EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_array_elements(v_incoming_items) AS elem(item)
     WHERE pg_catalog.jsonb_typeof(elem.item) = 'object'
       AND (
         (COALESCE(elem.item ->> 'quantity', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$'
           AND (elem.item ->> 'quantity')::numeric <> 0)
         OR (COALESCE(elem.item ->> 'unitCost', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$'
           AND (elem.item ->> 'unitCost')::numeric <> 0)
         OR (COALESCE(elem.item ->> 'totalCost', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$'
           AND (elem.item ->> 'totalCost')::numeric <> 0)
       )
  ) INTO v_has_commercial_items;

  v_accept_full_xml := p_received_full_xml
    AND v_has_commercial_items
    AND COALESCE(v_invoice.xml_conteudo, '') ~* '<([[:alnum:]_.-]+:)?(nfeProc|infNFe)([[:space:]>])';

  IF v_accept_full_xml THEN
    IF COALESCE(v_is_salvados_only, false) THEN
      SELECT COALESCE(
        pg_catalog.jsonb_agg(
          CASE
            WHEN pg_catalog.jsonb_typeof(elem.item) = 'object'
              THEN elem.item || pg_catalog.jsonb_build_object('linkMode', 'not_applicable')
            ELSE elem.item
          END
          ORDER BY elem.pos
        ),
        '[]'::jsonb
      )
      INTO v_incoming_items
      FROM pg_catalog.jsonb_array_elements(v_incoming_items) WITH ORDINALITY AS elem(item, pos);
    END IF;
    v_invoice.itens := v_incoming_items;
  ELSIF p_received_full_xml THEN
    v_invoice.itens := '[]'::jsonb;
    v_invoice.xml_conteudo := NULL;
  ELSE
    v_invoice.itens := '[]'::jsonb;
  END IF;

  INSERT INTO public.inbound_invoices AS existing_invoice (
    chave_acesso,
    modelo,
    ambiente,
    numero_nfe,
    serie,
    series,
    data_emissao,
    data_saida_entrada,
    natureza_operacao,
    protocolo,
    informacoes_adicionais,
    emitente_cnpj,
    emitente_ie,
    emitente_endereco,
    supplier_id,
    emitente_nome,
    emitente_fantasia,
    emitente_uf,
    destinatario_cnpj,
    destinatario_nome,
    valor_produtos,
    valor_total,
    valor_frete,
    valor_ipi,
    valor_desconto,
    valor_seguro,
    outras_despesas,
    valor_icms,
    valor_icms_st,
    status_sefaz,
    status_recebimento,
    xml_conteudo,
    itens,
    nsu,
    updated_at
  ) VALUES (
    v_invoice.chave_acesso,
    v_invoice.modelo,
    v_invoice.ambiente,
    v_invoice.numero_nfe,
    v_resolved_serie,
    v_resolved_serie,
    v_invoice.data_emissao,
    v_invoice.data_saida_entrada,
    v_invoice.natureza_operacao,
    v_invoice.protocolo,
    v_invoice.informacoes_adicionais,
    v_invoice.emitente_cnpj,
    v_invoice.emitente_ie,
    COALESCE(v_invoice.emitente_endereco, '{}'::jsonb),
    v_invoice.supplier_id,
    v_invoice.emitente_nome,
    v_invoice.emitente_fantasia,
    v_invoice.emitente_uf,
    v_invoice.destinatario_cnpj,
    v_invoice.destinatario_nome,
    v_invoice.valor_produtos,
    v_invoice.valor_total,
    v_invoice.valor_frete,
    v_invoice.valor_ipi,
    COALESCE(v_invoice.valor_desconto, 0),
    COALESCE(v_invoice.valor_seguro, 0),
    COALESCE(v_invoice.outras_despesas, 0),
    v_invoice.valor_icms,
    v_invoice.valor_icms_st,
    v_invoice.status_sefaz,
    COALESCE(v_invoice.status_recebimento, 'pendente'),
    v_invoice.xml_conteudo,
    v_invoice.itens,
    v_resolved_nsu,
    pg_catalog.now()
  )
  ON CONFLICT (chave_acesso) DO UPDATE SET
    modelo = COALESCE(EXCLUDED.modelo, existing_invoice.modelo),
    ambiente = COALESCE(EXCLUDED.ambiente, existing_invoice.ambiente),
    numero_nfe = COALESCE(NULLIF(EXCLUDED.numero_nfe, 0), existing_invoice.numero_nfe),
    serie = COALESCE(NULLIF(EXCLUDED.serie, ''), existing_invoice.serie),
    series = COALESCE(NULLIF(EXCLUDED.series, ''), existing_invoice.series),
    data_emissao = COALESCE(EXCLUDED.data_emissao, existing_invoice.data_emissao),
    data_saida_entrada = COALESCE(EXCLUDED.data_saida_entrada, existing_invoice.data_saida_entrada),
    natureza_operacao = COALESCE(NULLIF(EXCLUDED.natureza_operacao, ''), existing_invoice.natureza_operacao),
    protocolo = COALESCE(NULLIF(EXCLUDED.protocolo, ''), existing_invoice.protocolo),
    informacoes_adicionais = COALESCE(NULLIF(EXCLUDED.informacoes_adicionais, ''), existing_invoice.informacoes_adicionais),
    emitente_cnpj = COALESCE(NULLIF(EXCLUDED.emitente_cnpj, ''), existing_invoice.emitente_cnpj),
    emitente_ie = COALESCE(NULLIF(EXCLUDED.emitente_ie, ''), existing_invoice.emitente_ie),
    emitente_endereco = CASE
      WHEN v_accept_full_xml AND EXCLUDED.emitente_endereco IS NOT NULL AND EXCLUDED.emitente_endereco <> '{}'::jsonb
        THEN EXCLUDED.emitente_endereco
      ELSE existing_invoice.emitente_endereco
    END,
    supplier_id = COALESCE(existing_invoice.supplier_id, EXCLUDED.supplier_id),
    updated_at = CASE
      WHEN v_accept_full_xml
        OR (existing_invoice.supplier_id IS NULL AND EXCLUDED.supplier_id IS NOT NULL)
        THEN pg_catalog.now()
      ELSE existing_invoice.updated_at
    END,
    emitente_nome = COALESCE(NULLIF(EXCLUDED.emitente_nome, ''), existing_invoice.emitente_nome),
    emitente_fantasia = COALESCE(NULLIF(EXCLUDED.emitente_fantasia, ''), existing_invoice.emitente_fantasia),
    emitente_uf = COALESCE(NULLIF(EXCLUDED.emitente_uf, ''), existing_invoice.emitente_uf),
    destinatario_cnpj = COALESCE(NULLIF(EXCLUDED.destinatario_cnpj, ''), existing_invoice.destinatario_cnpj),
    destinatario_nome = COALESCE(NULLIF(EXCLUDED.destinatario_nome, ''), existing_invoice.destinatario_nome),
    valor_produtos = CASE
      WHEN v_accept_full_xml THEN EXCLUDED.valor_produtos
      ELSE COALESCE(NULLIF(EXCLUDED.valor_produtos, 0), existing_invoice.valor_produtos)
    END,
    valor_total = CASE
      WHEN v_accept_full_xml THEN EXCLUDED.valor_total
      ELSE COALESCE(NULLIF(EXCLUDED.valor_total, 0), existing_invoice.valor_total)
    END,
    valor_frete = CASE
      WHEN v_accept_full_xml THEN EXCLUDED.valor_frete
      ELSE COALESCE(NULLIF(EXCLUDED.valor_frete, 0), existing_invoice.valor_frete)
    END,
    valor_ipi = CASE
      WHEN v_accept_full_xml THEN EXCLUDED.valor_ipi
      ELSE COALESCE(NULLIF(EXCLUDED.valor_ipi, 0), existing_invoice.valor_ipi)
    END,
    valor_desconto = CASE WHEN v_accept_full_xml THEN EXCLUDED.valor_desconto ELSE existing_invoice.valor_desconto END,
    valor_seguro = CASE WHEN v_accept_full_xml THEN EXCLUDED.valor_seguro ELSE existing_invoice.valor_seguro END,
    outras_despesas = CASE WHEN v_accept_full_xml THEN EXCLUDED.outras_despesas ELSE existing_invoice.outras_despesas END,
    valor_icms = CASE
      WHEN v_accept_full_xml THEN EXCLUDED.valor_icms
      ELSE COALESCE(NULLIF(EXCLUDED.valor_icms, 0), existing_invoice.valor_icms)
    END,
    valor_icms_st = CASE
      WHEN v_accept_full_xml THEN EXCLUDED.valor_icms_st
      ELSE COALESCE(NULLIF(EXCLUDED.valor_icms_st, 0), existing_invoice.valor_icms_st)
    END,
    status_sefaz = EXCLUDED.status_sefaz,
    status_recebimento = COALESCE(existing_invoice.status_recebimento, EXCLUDED.status_recebimento),
    xml_conteudo = CASE
      WHEN v_accept_full_xml THEN EXCLUDED.xml_conteudo
      WHEN p_received_full_xml
       AND COALESCE(existing_invoice.xml_conteudo, '') ~* '<([[:alnum:]_.-]+:)?resNFe([[:space:]>])'
        THEN existing_invoice.xml_conteudo
      ELSE COALESCE(EXCLUDED.xml_conteudo, existing_invoice.xml_conteudo)
    END,
    itens = CASE
      WHEN v_accept_full_xml THEN EXCLUDED.itens
      ELSE existing_invoice.itens
    END,
    nsu = COALESCE(NULLIF(NULLIF(EXCLUDED.nsu, ''), '0'), existing_invoice.nsu)
  WHERE NOT (
    CASE
      WHEN v_accept_full_xml THEN
        COALESCE(existing_invoice.xml_conteudo, '') ~* '<([[:alnum:]_.-]+:)?(nfeProc|infNFe)([[:space:]>])'
        AND pg_catalog.jsonb_typeof(existing_invoice.itens) = 'array'
        AND EXISTS (
          SELECT 1
            FROM pg_catalog.jsonb_array_elements(existing_invoice.itens) AS ex(item)
           WHERE pg_catalog.jsonb_typeof(ex.item) = 'object'
             AND (
               (COALESCE(ex.item ->> 'quantity', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$'
                 AND (ex.item ->> 'quantity')::numeric <> 0)
               OR (COALESCE(ex.item ->> 'unitCost', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$'
                 AND (ex.item ->> 'unitCost')::numeric <> 0)
               OR (COALESCE(ex.item ->> 'totalCost', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$'
                 AND (ex.item ->> 'totalCost')::numeric <> 0)
             )
        )
      ELSE
        (
          pg_catalog.jsonb_typeof(existing_invoice.itens) = 'array'
          AND pg_catalog.jsonb_array_length(existing_invoice.itens) > 0
        )
        OR COALESCE(existing_invoice.xml_conteudo, '') ~* '<([[:alnum:]_.-]+:)?(nfeProc|infNFe)([[:space:]>])'
    END
  )
  RETURNING id INTO v_invoice_id;

  IF v_invoice_id IS NOT NULL AND v_accept_full_xml THEN
    INSERT INTO public.inbound_invoice_items (
      invoice_id,
      item_number,
      product_code,
      product_description,
      ean,
      ncm,
      cest,
      cfop,
      unit,
      quantity,
      unit_cost,
      total_cost,
      ipi_percent,
      ipi_value,
      icms_percent,
      icms_value,
      icms_base_value,
      icms_st_percent,
      icms_st_value,
      icms_st_base_value,
      freight_value,
      insurance_value,
      discount_value,
      other_expenses_value,
      raw_item
    )
    SELECT
      v_invoice_id,
      CASE
        WHEN COALESCE(j.item ->> 'itemNumber', '') ~ '^[0-9]{1,8}$'
          THEN (j.item ->> 'itemNumber')::integer
        ELSE j.pos::integer
      END,
      COALESCE(j.item ->> 'productCode', ''),
      COALESCE(NULLIF(j.item ->> 'productDescription', ''), 'Item sem descrição'),
      NULLIF(j.item ->> 'ean', ''),
      NULLIF(j.item ->> 'ncm', ''),
      NULLIF(j.item ->> 'cest', ''),
      NULLIF(j.item ->> 'cfop', ''),
      COALESCE(NULLIF(j.item ->> 'unit', ''), 'UN'),
      CASE WHEN COALESCE(j.item ->> 'quantity', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'quantity')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'unitCost', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'unitCost')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'totalCost', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'totalCost')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'ipiPercent', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'ipiPercent')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'ipiValue', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'ipiValue')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'icmsPercent', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'icmsPercent')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'icmsValue', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'icmsValue')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'icmsBaseValue', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'icmsBaseValue')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'icmsStPercent', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'icmsStPercent')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'icmsStValue', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'icmsStValue')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'icmsStBaseValue', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'icmsStBaseValue')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'freightValue', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'freightValue')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'insuranceValue', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'insuranceValue')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'discountValue', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'discountValue')::numeric ELSE 0 END,
      CASE WHEN COALESCE(j.item ->> 'otherExpensesValue', '') ~ '^[+-]?([0-9]+(\.[0-9]+)?|\.[0-9]+)$' THEN (j.item ->> 'otherExpensesValue')::numeric ELSE 0 END,
      j.item
    FROM pg_catalog.jsonb_array_elements(v_invoice.itens) WITH ORDINALITY AS j(item, pos)
    WHERE pg_catalog.jsonb_typeof(j.item) = 'object'
    ON CONFLICT (invoice_id, item_number) DO UPDATE SET
      product_code = EXCLUDED.product_code,
      product_description = EXCLUDED.product_description,
      ean = EXCLUDED.ean,
      ncm = EXCLUDED.ncm,
      cest = EXCLUDED.cest,
      cfop = EXCLUDED.cfop,
      unit = EXCLUDED.unit,
      quantity = EXCLUDED.quantity,
      unit_cost = EXCLUDED.unit_cost,
      total_cost = EXCLUDED.total_cost,
      ipi_percent = EXCLUDED.ipi_percent,
      ipi_value = EXCLUDED.ipi_value,
      icms_percent = EXCLUDED.icms_percent,
      icms_value = EXCLUDED.icms_value,
      icms_base_value = EXCLUDED.icms_base_value,
      icms_st_percent = EXCLUDED.icms_st_percent,
      icms_st_value = EXCLUDED.icms_st_value,
      icms_st_base_value = EXCLUDED.icms_st_base_value,
      freight_value = EXCLUDED.freight_value,
      insurance_value = EXCLUDED.insurance_value,
      discount_value = EXCLUDED.discount_value,
      other_expenses_value = EXCLUDED.other_expenses_value,
      raw_item = COALESCE(public.inbound_invoice_items.raw_item, '{}'::jsonb) || EXCLUDED.raw_item;

    IF NOT COALESCE(v_is_salvados_only, false) THEN
      PERFORM public.reuse_pending_inbound_invoice_links(v_invoice_id, false);
    END IF;
  END IF;

  IF v_invoice_id IS NULL AND v_invoice.supplier_id IS NOT NULL THEN
    UPDATE public.inbound_invoices AS existing_invoice
       SET supplier_id = v_invoice.supplier_id,
           updated_at = pg_catalog.now()
     WHERE existing_invoice.chave_acesso = v_invoice.chave_acesso
       AND existing_invoice.supplier_id IS NULL
       AND existing_invoice.status_recebimento IN ('pendente', 'manifestada')
       AND existing_invoice.status_sefaz IS DISTINCT FROM 'cancelada'
       AND existing_invoice.receipt_id IS NULL;
  END IF;

  RETURN v_invoice_id IS NOT NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.persist_sefaz_inbound_invoice(jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.persist_sefaz_inbound_invoice(jsonb, boolean) TO service_role;

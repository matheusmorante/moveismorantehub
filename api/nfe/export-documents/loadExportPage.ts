import {
  buildDocumentsQuery,
  buildInboundQuery,
  DOCUMENT_XML_COLUMNS,
  EXPORT_PAGE_SIZE,
  MAX_DOCUMENTS,
  type ExportFilters,
} from './exportQueriesAndSummary';

export async function loadExportPage(
  db: any,
  filters: ExportFilters,
  offset: unknown
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!Number.isInteger(offset) || (offset as number) < 0 || (offset as number) >= MAX_DOCUMENTS) {
    return { status: 422, body: { success: false, error: 'Página de exportação inválida.' } };
  }
  const numericOffset = offset as number;

  let outboundCount = 0;
  const outboundQuery = buildDocumentsQuery(db, filters);
  if (outboundQuery) {
    const { count, error } = await buildDocumentsQuery(db, filters, false, true);
    if (error) {
      return {
        status: 503,
        body: { success: false, error: 'Não foi possível contar as notas fiscais de saída.' },
      };
    }
    outboundCount = Number(count || 0);
  }
  let inboundCount = 0;
  const inboundQuery = buildInboundQuery(db, filters);
  if (inboundQuery) {
    const { count, error } = await buildInboundQuery(db, filters, false, true);
    if (error) {
      return {
        status: 503,
        body: { success: false, error: 'Não foi possível contar as notas fiscais de entrada.' },
      };
    }
    inboundCount = Number(count || 0);
  }
  if (outboundCount + inboundCount > MAX_DOCUMENTS || numericOffset >= outboundCount + inboundCount) {
    return {
      status: 413,
      body: {
        success: false,
        error:
          'A lista de exportação mudou ou ultrapassou o limite. Gere uma nova prévia ou reduza o período.',
      },
    };
  }

  const pageEnd = Math.min(numericOffset + EXPORT_PAGE_SIZE, outboundCount + inboundCount);
  const outboundStart = Math.min(numericOffset, outboundCount);
  const outboundEnd = Math.min(pageEnd, outboundCount);
  let data: any[] = [];
  if (outboundEnd > outboundStart && outboundQuery) {
    const outboundPageQuery = buildDocumentsQuery(db, filters, true);
    if (!outboundPageQuery) {
      return {
        status: 503,
        body: {
          success: false,
          error: 'Não foi possível preparar a página de documentos fiscais.',
        },
      };
    }
    const { data: outboundPage, error } = await outboundPageQuery.range(outboundStart, outboundEnd - 1);
    if (error || !Array.isArray(outboundPage)) {
      return {
        status: 503,
        body: { success: false, error: 'Não foi possível carregar os XMLs fiscais de saída.' },
      };
    }
    data = outboundPage;
  }

  let inboundDocuments: any[] = [];
  const inboundStart = Math.max(0, numericOffset - outboundCount);
  const inboundEnd = Math.min(pageEnd - outboundCount, inboundCount);
  if (inboundEnd > inboundStart && inboundQuery) {
    const inboundPageQuery = buildInboundQuery(db, filters, true);
    if (!inboundPageQuery) {
      return {
        status: 503,
        body: {
          success: false,
          error: 'Não foi possível preparar a página de entradas fiscais.',
        },
      };
    }
    const { data: inboundPage, error } = await inboundPageQuery.range(inboundStart, inboundEnd - 1);
    if (error || !Array.isArray(inboundPage)) {
      return {
        status: 503,
        body: { success: false, error: 'Não foi possível carregar os XMLs fiscais de entrada.' },
      };
    }
    inboundDocuments = inboundPage.map((document: any) => ({
      id: `inbound-${document.id}`,
      order_id: null,
      numero_nfe: Number(document.numero_nfe),
      serie: String(document.serie || '1'),
      chave_acesso: String(document.chave_acesso || ''),
      modelo: String(document.modelo) === '65' ? '65' : '55',
      ambiente: document.ambiente,
      status: document.status_sefaz,
      numero_protocolo: document.protocolo || null,
      valor_total: Number(document.valor_total || 0),
      created_at: document.data_emissao,
      document_type: 'inbound',
      original_document_id: null,
      xml_nfe: document.xml_conteudo,
      xml_protocolo: null,
      source_status: document.status_recebimento || null,
    }));
  }

  const originalIds = [
    ...new Set(
      data
        .flatMap((document: any) => [document.original_document_id, document.supersedes_document_id])
        .filter(Boolean)
        .map(String)
    ),
  ];
  let linkedDocuments: any[] = [];
  if (originalIds.length) {
    const { data: originals, error: originalsError } = await db
      .from('nfe_documents')
      .select(DOCUMENT_XML_COLUMNS)
      .in('id', originalIds)
      .eq('ambiente', filters.environment);
    if (originalsError || !Array.isArray(originals) || originals.length !== originalIds.length) {
      return {
        status: 503,
        body: {
          success: false,
          error: 'Não foi possível carregar todas as notas originais referenciadas.',
        },
      };
    }
    linkedDocuments = originals
      .filter((document: any) => filters.purpose !== 'accounting' || document.status !== 'cancelada')
      .map((document: any) => ({ ...document, isContextDocument: true }));
  }

  const allDocuments = [...data, ...linkedDocuments];
  const allIds = [...new Set(allDocuments.map((document: any) => String(document.id)))];
  let events: any[] = [];
  if (filters.includeEvents && allIds.length) {
    const { data: registeredEvents, error: eventsError } = await db
      .from('nfe_document_events')
      .select(
        'id,document_id,event_type,event_sequence,attempt_number,environment,status,protocol_number,protocol_date,requested_at,signed_xml,response_xml'
      )
      .in('document_id', allIds)
      .eq('environment', filters.environment)
      .eq('event_type', '110111')
      .eq('status', 'registered')
      .order('requested_at', { ascending: true })
      .limit(500);
    if (eventsError || !Array.isArray(registeredEvents)) {
      return {
        status: 503,
        body: { success: false, error: 'Não foi possível carregar os XMLs de eventos fiscais.' },
      };
    }
    events = registeredEvents;
  }

  if (filters.includeEvents && inboundDocuments.length) {
    const inboundAccessKeys = inboundDocuments
      .map((document) => String(document.chave_acesso))
      .filter(Boolean);
    const inboundIdByKey = new Map(
      inboundDocuments.map((document) => [document.chave_acesso, document.id])
    );
    const { data: manifestations, error: manifestationsError } = await db
      .from('inbound_manifestation_events')
      .select(
        'id,access_key,event_type,event_sequence,attempt_number,environment,status,protocol_number,protocol_date,requested_at,signed_xml,response_xml'
      )
      .in('access_key', inboundAccessKeys)
      .eq('environment', filters.environment)
      .eq('event_type', '210210')
      .eq('status', 'registered')
      .order('requested_at', { ascending: true })
      .limit(500);
    if (manifestationsError || !Array.isArray(manifestations)) {
      return {
        status: 503,
        body: {
          success: false,
          error: 'Não foi possível carregar os XMLs dos eventos de entrada registrados.',
        },
      };
    }
    events = events.concat(
      manifestations
        .map((event: any) => ({
          ...event,
          document_id: inboundIdByKey.get(String(event.access_key)) || '',
        }))
        .filter((event: any) => event.document_id)
    );
  }

  const orderIds = [
    ...new Set(allDocuments.map((document: any) => document.order_id).filter(Boolean).map(String)),
  ];
  let orderNumbers: Record<string, number> = {};
  if (orderIds.length) {
    const { data: orders, error: ordersError } = await db
      .from('orders')
      .select('id,order_number')
      .in('id', orderIds);
    if (ordersError || !Array.isArray(orders)) {
      return {
        status: 503,
        body: {
          success: false,
          error: 'Não foi possível carregar os números dos pedidos vinculados.',
        },
      };
    }
    orderNumbers = Object.fromEntries(
      orders.map((order: any) => [String(order.id), Number(order.order_number)])
    );
  }

  return {
    status: 200,
    body: {
      success: true,
      documents: [...data, ...inboundDocuments],
      linkedDocuments,
      events,
      orderNumbers,
      nextOffset: pageEnd < outboundCount + inboundCount ? pageEnd : null,
    },
  };
}

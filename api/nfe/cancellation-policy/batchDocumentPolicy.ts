import type { VercelResponse } from '@vercel/node';
import {
  evaluateDocumentEligibility,
  evaluateOperationDocumentEligibility,
} from './documentEligibility';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function handleBatchDocumentCancellationPolicy(
  db: any,
  documentIds: string[],
  res: VercelResponse
) {
  if (!documentIds.length || documentIds.length > 30 || documentIds.some((id) => !uuid.test(id)))
    return res.status(400).json({ error: 'Lista de documentos inválida.' });

  const { data: documents, error: documentsError } = await db
    .from('nfe_documents')
    .select(
      'id,order_id,document_type,status,ambiente,modelo,chave_acesso,xml_nfe,xml_protocolo,numero_protocolo,created_at,original_document_id,related_return_order_id'
    )
    .in('id', documentIds);
  if (documentsError)
    return res.status(503).json({ error: 'Não foi possível validar as notas fiscais.' });

  const linkedOrderIds = [
    ...new Set((documents || []).map((document: any) => document.order_id).filter(Boolean)),
  ];
  const { data: authorizedDocuments, error: authorizedDocumentsError } = linkedOrderIds.length
    ? await db
        .from('nfe_documents')
        .select('id,order_id')
        .in('order_id', linkedOrderIds)
        .eq('document_type', 'outbound')
        .in('status', ['autorizada', 'homologada'])
    : { data: [], error: null };
  if (authorizedDocumentsError)
    return res.status(503).json({ error: 'Não foi possível conferir as NF-e do pedido.' });

  const authorizedCounts = new Map<string, number>();
  for (const document of authorizedDocuments || []) {
    const orderId = String((document as any).order_id || '');
    if (orderId) authorizedCounts.set(orderId, (authorizedCounts.get(orderId) || 0) + 1);
  }
  const { data: orders, error: ordersError } = linkedOrderIds.length
    ? await db
        .from('orders')
        .select(
          'id,status,delivery_status,delivery_started_at,delivery_arrived_at,delivery_finished_at,delivery_method,order_type,order_data'
        )
        .in('id', linkedOrderIds)
    : { data: [], error: null };
  if (ordersError)
    return res.status(503).json({ error: 'Não foi possível validar os pedidos de origem.' });

  const { data: events, error: eventsError } = await db
    .from('nfe_document_events')
    .select('document_id,status,requested_at,attempt_number')
    .in('document_id', documentIds)
    .eq('event_type', '110111')
    .order('attempt_number', { ascending: false });
  if (eventsError)
    return res.status(503).json({ error: 'Não foi possível validar tentativas anteriores.' });

  const documentsById = new Map<string, any>(
    (documents || []).map((document: any) => [String(document.id), document])
  );
  const ordersById = new Map<string, any>(
    (orders || []).map((order: any) => [String(order.id), order])
  );
  const latestEvents = new Map<string, any>();
  for (const event of events || []) {
    if (!latestEvents.has(String(event.document_id)))
      latestEvents.set(String(event.document_id), event);
  }
  const now = Date.now();
  const eligibility = Object.fromEntries(
    await Promise.all(
      documentIds.map(async (id) => {
        const document = documentsById.get(id);
        return [
          id,
          ['return', 'estorno'].includes(String(document?.document_type))
            ? await evaluateOperationDocumentEligibility(db, document, latestEvents.get(id), now)
            : evaluateDocumentEligibility(
                document,
                document?.order_id ? ordersById.get(String(document.order_id)) : null,
                latestEvents.get(id),
                now,
                document?.order_id ? authorizedCounts.get(String(document.order_id)) || 0 : 0
              ),
        ];
      })
    )
  );
  return res.status(200).json({ documents: eligibility });
}

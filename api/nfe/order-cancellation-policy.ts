import { getSupabaseSecretKey } from '../supabaseSecretKey';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { authorizeFiscalOperator } from './fiscalAuthorization';
import { getGoodsCirculationState } from '../../erp/src/pages/utils/nfe/cancellationEligibility';
import { canCancelOrderDirectly } from '../../erp/src/pages/utils/orderStatusTransitionRules';
import { handleBatchDocumentCancellationPolicy } from './cancellation-policy/batchDocumentPolicy';
import {
  evaluateDocumentEligibility,
  evaluateOperationDocumentEligibility,
} from './cancellation-policy/documentEligibility';

export { evaluateDocumentEligibility, evaluateOperationDocumentEligibility };

const supabaseUrl =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://hkoxhourxwlddgsfdgws.supabase.co';
const serviceKey = getSupabaseSecretKey() || '';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
  if (!supabaseUrl || !serviceKey)
    return res.status(503).json({ error: 'Backend fiscal indisponível.' });

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const authorization = await authorizeFiscalOperator(db, req.headers.authorization);
  if (!authorization.ok)
    return res.status(authorization.status).json({ error: authorization.message });

  const documentIds = Array.isArray(req.body?.documentIds)
    ? [...new Set((req.body.documentIds as unknown[]).map((id) => String(id)))]
    : null;
  if (documentIds) {
    return handleBatchDocumentCancellationPolicy(db, documentIds, res);
  }

  const orderId = String(req.body?.orderId || '');
  const preview = req.body?.preview === true;
  if (!uuid.test(orderId)) return res.status(400).json({ error: 'Pedido inválido.' });

  const { data: order, error: orderError } = await db
    .from('orders')
    .select(
      'id,status,delivery_status,delivery_started_at,delivery_arrived_at,delivery_finished_at,delivery_method,order_type,order_data,return_order_id'
    )
    .eq('id', orderId)
    .maybeSingle();
  if (orderError) return res.status(503).json({ error: 'Não foi possível validar o pedido.' });
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });

  const orderStatus = String(order.status || '').toLowerCase();
  const orderType = String(order.order_type || order.order_data?.orderType || 'sale').toLowerCase();
  if (!['sale', 'showroom'].includes(orderType))
    return res.status(409).json({ error: 'O tratamento fiscal está disponível somente para venda.' });
  if (
    preview
      ? ['cancelled', 'cancelado', 'draft'].includes(orderStatus)
      : !['cancelled', 'cancelado'].includes(orderStatus)
  )
    return res.status(409).json({
      error: preview
        ? 'O pedido não está em um estado que permita iniciar cancelamento ou devolução.'
        : 'O fluxo comercial do pedido precisa estar confirmado antes de aplicar o tratamento fiscal.',
    });

  const { data: documents, error: documentsError } = await db
    .from('nfe_documents')
    .select(
      'id,order_id,document_type,status,ambiente,modelo,chave_acesso,numero_protocolo,xml_protocolo,created_at'
    )
    .eq('order_id', orderId)
    .eq('document_type', 'outbound')
    .order('created_at', { ascending: false });
  if (documentsError)
    return res.status(503).json({ error: 'Não foi possível consultar as NF-e do pedido.' });

  const circulation = getGoodsCirculationState(order);
  const allAuthorizedDocuments = (documents || []).filter((document: any) =>
    ['autorizada', 'homologada'].includes(String(document.status || '').toLowerCase())
  );
  const requestedDocumentId = String(req.body?.documentId || '');
  if (requestedDocumentId && !uuid.test(requestedDocumentId))
    return res.status(400).json({ error: 'Documento inválido.' });
  if (
    requestedDocumentId &&
    !allAuthorizedDocuments.some((document: any) => String(document.id) === requestedDocumentId)
  )
    return res.status(404).json({ error: 'A nota autorizada não pertence a este pedido.' });
  const authorizedDocuments = requestedDocumentId
    ? allAuthorizedDocuments.filter((document: any) => String(document.id) === requestedDocumentId)
    : allAuthorizedDocuments;
  const terminalWithoutAuthorization = new Set([
    'cancelada',
    'cancelled',
    'canceled',
    'rejeitada',
    'rejeitado',
    'denegada',
    'rejected',
    'erro',
    'error',
    'abandonada',
    'abandoned',
    'inutilizada',
  ]);
  const policyDocuments = requestedDocumentId
    ? (documents || []).filter((document: any) => String(document.id) === requestedDocumentId)
    : documents || [];
  const unresolvedDocuments = policyDocuments.filter((document: any) => {
    const status = String(document.status || '').toLowerCase();
    return (
      !['autorizada', 'homologada'].includes(status) && !terminalWithoutAuthorization.has(status)
    );
  });
  const pendingDocuments = unresolvedDocuments.filter((document: any) =>
    ['pendente', 'processando', 'transmitting', 'unknown'].includes(
      String(document.status || '').toLowerCase()
    )
  );
  const unknownFiscalDocuments = unresolvedDocuments.filter((document: any) =>
    !['pendente', 'processando', 'transmitting', 'unknown'].includes(
      String(document.status || '').toLowerCase()
    )
  );
  const hasAuthorizedInvoice = authorizedDocuments.length > 0;
  if (circulation === 'completed') {
    if (orderType !== 'sale')
      return res.status(preview ? 200 : 409).json({
        action: 'blocked',
        hasAuthorizedInvoice,
        reason:
          'A mercadoria foi entregue ou retirada, mas este tipo de pedido ainda não possui fluxo de devolução fiscal habilitado.',
      });

    let returnOrderId =
      String(order.return_order_id || order.order_data?.returnOrderId || '') || undefined;
    let returnOrderStatus: string | undefined;
    if (!returnOrderId) {
      const { data: returnOrders, error: returnError } = await db
        .from('orders')
        .select('id,status,order_index')
        .eq('order_type', 'return')
        .eq('linked_order_id', orderId)
        .order('created_at', { ascending: false })
        .limit(1);
      if (returnError)
        return res.status(503).json({
          error: 'Não foi possível conferir se já existe devolução vinculada ao pedido.',
        });
      const existingReturn = returnOrders?.[0];
      if (existingReturn) {
        returnOrderId = String(existingReturn.id);
        returnOrderStatus = String(existingReturn.status || '');
      }
    }
    return res.status(200).json({
      action: 'return',
      hasAuthorizedInvoice,
      reason: returnOrderId
        ? 'Este pedido já foi entregue. Continue a devolução vinculada existente para controlar os itens e quantidades.'
        : 'Este pedido já foi entregue. Inicie a devolução e selecione os itens e quantidades; o cancelamento da venda não será feito por este fluxo.',
      returnOrderId,
      returnOrderStatus,
    });
  }
  if (circulation === 'in_progress') {
    const result = {
      action: 'blocked',
      hasAuthorizedInvoice,
      reason:
        'Há evidência de saída ou trânsito sem confirmação de entrega; não cancele nem classifique como estorno. Confirme recusa ou retorno da mercadoria antes de decidir.',
    };
    return preview ? res.status(200).json(result) : res.status(409).json(result);
  }

  if (pendingDocuments.length) {
    const result = {
      action: 'pending',
      hasAuthorizedInvoice,
      reason:
        'Há uma NF-e/NFC-e em emissão ou sem resultado final. Consulte e reconcilie a situação fiscal antes de cancelar a venda.',
    };
    return preview ? res.status(200).json(result) : res.status(409).json(result);
  }
  if (unknownFiscalDocuments.length) {
    const result = {
      action: 'reconcile',
      hasAuthorizedInvoice,
      reason:
        'Há um documento fiscal vinculado com status não reconhecido. Consulte o documento e reconcilie a situação antes de cancelar a venda.',
    };
    return preview ? res.status(200).json(result) : res.status(409).json(result);
  }

  if (
    preview &&
    !canCancelOrderDirectly({
      ...order,
      orderType,
      status: orderStatus,
    })
  ) {
    return res.status(200).json({
      action: 'blocked',
      hasAuthorizedInvoice,
      reason: 'O estado atual do pedido não permite cancelamento comercial.',
    });
  }
  if (!preview && circulation !== 'none')
    return res.status(409).json({ action: 'blocked', error: 'A circulação impede o cancelamento fiscal.' });
  if (!authorizedDocuments.length)
    return res.status(200).json({ action: 'none', hasAuthorizedInvoice: false });
  const { data: events, error: eventsError } = await db
    .from('nfe_document_events')
    .select('document_id,status,requested_at,attempt_number')
    .in('document_id', authorizedDocuments.map((document: any) => String(document.id)))
    .eq('event_type', '110111')
    .order('attempt_number', { ascending: false });
  if (eventsError)
    return res.status(503).json({ error: 'Não foi possível conferir tentativas fiscais anteriores.' });
  const latestEventByDocumentId = new Map<string, any>();
  for (const event of events || []) {
    if (!latestEventByDocumentId.has(String(event.document_id)))
      latestEventByDocumentId.set(String(event.document_id), event);
  }
  const operations = authorizedDocuments.map((document: any) => {
    const decision = evaluateDocumentEligibility(
      document,
      order,
      latestEventByDocumentId.get(String(document.id)) || null,
      Date.now(),
      authorizedDocuments.length
    );
    return {
      ...decision,
      hasAuthorizedInvoice: true,
      model: document.modelo,
      status: document.status,
      documentId: document.id,
      environment: document.ambiente,
      requestedBy: authorization.userId,
    };
  });
  if (operations.length === 1) return res.status(200).json(operations[0]);
  return res.status(200).json({
    action: 'batch',
    hasAuthorizedInvoice: operations.length > 0,
    operations,
  });
}

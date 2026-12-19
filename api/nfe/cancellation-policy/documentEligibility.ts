import { ACCESS_KEY_PATTERN } from '../../../shared-utils/fiscalIdentifiers.js';
import { getGoodsCirculationState } from '../../../erp/src/pages/utils/nfe/cancellationEligibility';
import { getFiscalCancellationPolicy } from '../../../erp/src/pages/utils/nfe/fiscalCancellationPolicy';
import {
  getAuthorizedAt,
  getCancellationWindow,
} from '../../../erp/src/pages/utils/nfe/nfeEventRules';
import { canCancelOrderDirectly } from '../../../erp/src/pages/utils/orderStatusTransitionRules';
import {
  validateCancellationDocumentRecord,
  validateOperationCancellationContext,
} from '../cancellationPreflight';

function cancellationAttemptBlock(priorEvent: any, now: number) {
  if (priorEvent?.status === 'registered' || priorEvent?.status === 'unknown')
    return {
      action: 'reconcile',
      reason:
        'A situação da tentativa de cancelamento precisa ser consultada na SEFAZ antes de qualquer nova ação.',
    };
  if (priorEvent?.status === 'transmitting') {
    const requestedAt = new Date(priorEvent.requested_at || '').getTime();
    if (!Number.isFinite(requestedAt) || now - requestedAt < 30_000)
      return {
        action: 'pending',
        reason: 'Há uma tentativa de cancelamento em processamento. Aguarde antes de repetir.',
      };
    return {
      action: 'reconcile',
      reason:
        'A tentativa anterior não foi confirmada. Consulte a SEFAZ antes de qualquer nova ação.',
    };
  }
  return null;
}

export async function evaluateOperationDocumentEligibility(
  db: any,
  document: any,
  priorEvent: any,
  now: number
) {
  const authorizedAt = getAuthorizedAt(document?.xml_protocolo || '', '');
  const base = {
    orderId: document?.order_id || null,
    authorizedAt,
    deadline:
      getCancellationWindow(String(document?.modelo || ''), authorizedAt, now).deadline?.toISOString() ||
      null,
  };
  const blocked = (reason: string, action = 'none') => ({
    ...base,
    canProceed: false,
    action,
    reason,
  });
  const record = validateCancellationDocumentRecord(document, true);
  if (!record.ok) return blocked(record.error || 'Documento fiscal inválido.');
  const attempt = cancellationAttemptBlock(priorEvent, now);
  if (attempt) return blocked(attempt.reason, attempt.action);
  const context = await validateOperationCancellationContext({
    supabase: db,
    doc: document,
    viaOrderEdit: false,
    now,
  });
  if (!context.ok) return blocked(context.error || 'Não foi possível validar o vínculo fiscal.');
  return { ...base, canProceed: true, action: 'cancel', reason: null };
}

export function evaluateDocumentEligibility(
  document: any,
  order: any,
  priorEvent: any,
  now: number,
  authorizedDocumentCount = 1
) {
  void authorizedDocumentCount;
  const authorizationDateFor = (candidate: any) =>
    getAuthorizedAt(candidate?.xml_protocolo || '', '');
  const deadlineFor = (candidate: any) => {
    const window = getCancellationWindow(
      String(candidate?.modelo || ''),
      authorizationDateFor(candidate),
      now
    );
    return window.deadline?.toISOString() || null;
  };
  const blocked = (reason: string, action = 'manual_review') => ({
    canProceed: false,
    action,
    reason,
    orderId: document?.order_id || null,
    orderStatus: order?.status || null,
    authorizedAt: authorizationDateFor(document),
    deadline: deadlineFor(document),
  });

  if (!document) return blocked('Documento fiscal não encontrado.', 'none');
  if (document.document_type !== 'outbound' || !document.order_id)
    return blocked('A nota não está vinculada a um pedido de venda.', 'none');
  if (!order) return blocked('Pedido de origem não encontrado.', 'none');
  if (
    !['55', '65'].includes(String(document.modelo)) ||
    ![1, 2].includes(Number(document.ambiente))
  )
    return blocked('Modelo ou ambiente fiscal inválido.', 'none');
  if (
    !['autorizada', 'homologada'].includes(String(document.status)) ||
    (document.status === 'homologada' && Number(document.ambiente) !== 2) ||
    (document.status === 'autorizada' && Number(document.ambiente) !== 1)
  )
    return blocked(
      'Somente uma NF-e autorizada no ambiente correspondente pode receber cancelamento.',
      'none'
    );
  if (!document.numero_protocolo)
    return blocked('A nota não tem protocolo original para referenciar o evento.', 'none');
  if (!ACCESS_KEY_PATTERN.test(String(document.chave_acesso || '')))
    return blocked('A nota não tem uma chave de acesso válida para o evento fiscal.', 'none');
  if (String(document.chave_acesso).slice(20, 22) !== String(document.modelo))
    return blocked('O modelo gravado diverge do modelo informado na chave de acesso.', 'none');
  const orderStatus = String(order.status || '').toLowerCase();
  const circulation = getGoodsCirculationState(order);
  if (circulation === 'completed')
    return blocked(
      'Pedido entregue ou retirado; preserve a NF-e original e encaminhe ao fluxo de devolução comercial.',
      'return'
    );
  if (circulation === 'in_progress')
    return blocked(
      'Há evidência de saída ou trânsito sem confirmação de entrega; não cancele nem classifique como estorno. Confirme recusa ou retorno da mercadoria antes de decidir.',
      'blocked'
    );
  const orderType = String(order.order_type || order.order_data?.orderType || 'sale').toLowerCase();
  if (!['sale', 'showroom'].includes(orderType))
    return blocked(
      'Este documento não está ligado a uma venda elegível para cancelamento direto.',
      'none'
    );
  if (
    !['cancelled', 'cancelado'].includes(orderStatus) &&
    !canCancelOrderDirectly({ ...order, status: orderStatus })
  )
    return blocked('O estado atual do pedido não permite cancelamento comercial.', 'blocked');

  const attempt = cancellationAttemptBlock(priorEvent, now);
  if (attempt) return blocked(attempt.reason, attempt.action);

  const policy = getFiscalCancellationPolicy({
    model: String(document.modelo),
    authorizedAt: authorizationDateFor(document),
    status: String(document.status),
    environment: Number(document.ambiente) as 1 | 2,
    goodsCirculated: false,
    operationDidNotOccur: true,
    issuerUf: String(document.chave_acesso).slice(0, 2) === '41' ? 'PR' : '',
    now,
  });
  return {
    canProceed: policy.action === 'cancel' || policy.action === 'estorno',
    action: policy.action,
    reason: policy.reason || null,
    orderId: document.order_id,
    orderStatus: order.status,
    authorizedAt: authorizationDateFor(document),
    deadline: policy.deadline?.toISOString() || null,
  };
}

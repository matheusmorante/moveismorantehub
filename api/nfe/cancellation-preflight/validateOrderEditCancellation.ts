import type { SupabaseClient } from '@supabase/supabase-js';
import {
  assertAuthorizedFiscalSnapshot,
  findFiscalOrderEditChanges,
  hasPotentialFiscalOrderEdit,
  projectOrderDataForFiscalEdit,
  type AuthorizedFiscalDocumentForEdit,
} from '../orderEditFiscalAudit';
import type { FiscalSnapshotCandidate } from '../fiscalSnapshot';
import type { PreflightValidationResult } from '../cancellationPreflight';

export async function validateOrderEditCancellation(params: {
  supabase: SupabaseClient;
  doc: Record<string, any>;
  linkedOrder: Record<string, any>;
  orderEditOrderId?: string;
  orderEditVersion?: string;
  proposedOrder?: any;
  replacementId?: string;
}): Promise<PreflightValidationResult> {
  const { supabase, doc, linkedOrder, orderEditOrderId, replacementId } = params;
  let orderEditVersion = params.orderEditVersion;
  let proposedOrder = params.proposedOrder;

  if (!linkedOrder || orderEditOrderId !== String(doc.order_id)) {
    return {
      ok: false,
      status: 409,
      error: 'A edição fiscal não corresponde ao pedido vinculado à nota.',
    };
  }

  if (!replacementId) {
    return {
      ok: false,
      status: 409,
      error: 'Registre a substituição fiscal antes de cancelar a nota por edição.',
    };
  }

  const { data: replacement, error } = await supabase
    .from('nfe_order_edit_replacements')
    .select('id,edited_order_data,expected_updated_at,original_order_data')
    .eq('id', replacementId)
    .eq('order_id', doc.order_id)
    .eq('original_document_id', doc.id)
    .eq('environment', doc.ambiente)
    .eq('reversal_kind', 'cancel')
    .eq('status', 'awaiting_reversal')
    .maybeSingle();

  if (
    error ||
    !replacement ||
    linkedOrder?.status !== 'scheduled' ||
    new Date(linkedOrder.updated_at).getTime() !==
      new Date(replacement.expected_updated_at).getTime()
  ) {
    return {
      ok: false,
      status: 409,
      error: 'Substituição fiscal não registrada ou pedido indisponível.',
    };
  }
  proposedOrder = replacement.edited_order_data;
  orderEditVersion = replacement.expected_updated_at;

  if (String(linkedOrder?.updated_at || '') !== orderEditVersion) {
    return {
      ok: false,
      status: 409,
      error:
        'O pedido foi alterado desde a conferência. Confira novamente os dados antes de cancelar a nota.',
    };
  }

  const currentOrderData = (linkedOrder?.order_data || {}) as Record<string, any>;
  const proposedOrderData = projectOrderDataForFiscalEdit(
    currentOrderData,
    proposedOrder as Record<string, any>
  );

  if (!replacementId && !hasPotentialFiscalOrderEdit(currentOrderData, proposedOrderData)) {
    return {
      ok: false,
      status: 409,
      error: 'A edição proposta não altera dados fiscais; a nota não será cancelada.',
    };
  }

  const { data: pendingDocuments, error: pendingDocumentsError } = await supabase
    .from('nfe_documents')
    .select('id,status')
    .eq('order_id', doc.order_id)
    .in('status', ['processando', 'pendente', 'unknown', 'transmitting']);

  if (pendingDocumentsError) {
    return {
      ok: false,
      status: 503,
      error: 'Não foi possível verificar tentativas fiscais em andamento para o pedido.',
    };
  }

  if (pendingDocuments?.length) {
    return {
      ok: false,
      status: 409,
      error:
        'Existe uma tentativa fiscal sem resultado confirmado. Consulte a SEFAZ antes de alterar o pedido.',
    };
  }

  const { data: snapshotRow, error: snapshotError } = await supabase
    .from('nfe_fiscal_snapshots')
    .select('snapshot_data')
    .eq('emission_request_id', doc.emission_request_id)
    .eq('order_id', doc.order_id)
    .maybeSingle();

  if (snapshotError || !snapshotRow?.snapshot_data) {
    return {
      ok: false,
      status: 409,
      error:
        'Não existe fotografia fiscal imutável para validar o cancelamento desta edição.',
    };
  }

  try {
    const snapshot = snapshotRow.snapshot_data as FiscalSnapshotCandidate;
    const fiscalDocument = assertAuthorizedFiscalSnapshot(
      snapshot,
      doc as AuthorizedFiscalDocumentForEdit
    );
    const changes = findFiscalOrderEditChanges(snapshot, proposedOrderData, fiscalDocument);
    if (!changes.length) {
      return {
        ok: false,
        status: 409,
        error:
          'O pedido proposto corresponde ao XML autorizado; a nota não será cancelada.',
      };
    }
  } catch (error) {
    return {
      ok: false,
      status: 409,
      error:
        error instanceof Error
          ? error.message
          : 'Não foi possível validar a edição contra o XML autorizado.',
    };
  }

  return { ok: true, proposedOrder, orderEditVersion };
}

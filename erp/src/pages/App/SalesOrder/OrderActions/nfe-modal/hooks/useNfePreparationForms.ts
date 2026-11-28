import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import type Order from '@/pages/types/order.type';
import type { FiscalAcquisitionPurpose } from '@/pages/types/order.type';
import { nfeAcquisitionPurposeFormSchema, nfeEmissionDraftFormSchema } from '../../../../../../../../shared-utils/nfeEmissionFormValidation';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import type { NfeItemWithFiscal } from '../NfeItemsSection';
import { buildNfeSaleDraft, saveNfeSaleDraft, type NfeSaleDraft } from '../services/nfeDraftService';

interface Props {
  order: Order | null;
  environment: 1 | 2;
  operatorId?: string;
  canOperateFiscal: boolean;
  draftRevision: number | null | undefined;
  acquisitionPurpose: FiscalAcquisitionPurpose | null;
  nfeItems: NfeItemWithFiscal[];
  recipientTaxId: string;
  isLoadingFiscalData: boolean;
  onPurposeSaved: (purpose: FiscalAcquisitionPurpose) => void;
  isFiscalOperationActive: () => boolean;
}

/** Compare the submitted fiscal fields, independently of JSON object key order. */
function matchesSavedFields(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length && expected.every((value, index) => matchesSavedFields(actual[index], value));
  if (expected && typeof expected === 'object') {
    if (!actual || typeof actual !== 'object') return false;
    return Object.entries(expected).every(([key, value]) => value === undefined || matchesSavedFields((actual as Record<string, unknown>)[key], value));
  }
  return Object.is(actual, expected);
}

export function useNfePreparationForms({ order, environment, operatorId, canOperateFiscal, draftRevision, acquisitionPurpose, nfeItems, recipientTaxId, isLoadingFiscalData, onPurposeSaved, isFiscalOperationActive }: Props) {
  const environmentKey = environment === 1 ? '1' : '2';
  const initialDraft = order?.nfeDraft?.[environmentKey] ?? null;
  const context = JSON.stringify([
    order?.id,
    order?.updatedAt,
    environment,
    operatorId,
    canOperateFiscal,
    draftRevision === undefined ? 'loading' : draftRevision,
  ]);
  const ownerRef = useRef({
    context, initialDraft, currentDraft: initialDraft, revision: draftRevision,
    pending: 0, purposes: 0, error: null as string | null, blocked: false,
  });
  if (ownerRef.current.context !== context) {
    ownerRef.current = {
      context, initialDraft, currentDraft: initialDraft, revision: draftRevision,
      pending: 0, purposes: 0, error: null, blocked: false,
    };
  }
  const owner = ownerRef.current;
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [feedback, setFeedback] = useState({ owner, pending: 0, purposes: 0, error: null as string | null, blocked: false });
  useEffect(() => () => { ownerRef.current = { ...ownerRef.current }; }, []);
  const purposeForm = useZodForm(nfeAcquisitionPurposeFormSchema, { orderId: order?.id || '', purpose: acquisitionPurpose || 'use_consumption' });
  const draftForm = useZodForm(nfeEmissionDraftFormSchema, { order: order as Order, environment, recipientTaxId, nfeItems });
  const isCurrent = () => ownerRef.current === owner;
  const publish = () => {
    if (isCurrent()) setFeedback({ owner, pending: owner.pending, purposes: owner.purposes, error: owner.error, blocked: owner.blocked });
  };
  const report = (message: string) => {
    if (!isCurrent()) return;
    owner.error = message;
    publish();
    toast.error(message);
  };
  const enqueue = (purpose: boolean, operation: () => Promise<unknown>) => {
    if (isFiscalOperationActive()) { report('Aguarde a conclusão da operação fiscal antes de salvar outros dados.'); return Promise.resolve(); }
    if (owner.blocked) { report(owner.error || 'Reabra a emissão para conferir o pedido atualizado.'); return Promise.resolve(); }
    if (!canOperateFiscal) { report('Seu perfil não pode salvar dados fiscais.'); return Promise.resolve(); }
    if (owner.revision === undefined) { report('Aguarde o carregamento do rascunho fiscal.'); return Promise.resolve(); }
    owner.pending++;
    if (purpose) owner.purposes++;
    publish();
    const pending = queue.current.then(async () => {
      if (!isCurrent() || owner.blocked) return;
      if (isFiscalOperationActive()) { report('Aguarde a conclusão da operação fiscal antes de salvar outros dados.'); return; }
      owner.error = null;
      publish();
      await operation();
    }).catch((error: unknown) => report(error instanceof Error ? error.message : 'Não foi possível confirmar o salvamento fiscal.'))
      .finally(() => { owner.pending--; if (purpose) owner.purposes--; publish(); });
    queue.current = pending;
    return pending;
  };
  const persist = async (draft: NfeSaleDraft | null, discarding = false) => {
    if (!order?.id || !order.updatedAt || owner.revision === undefined) {
      throw new Error('Não foi possível confirmar a versão do pedido para salvar o rascunho fiscal.');
    }
    if (matchesSavedFields(owner.currentDraft, draft) && matchesSavedFields(draft, owner.currentDraft)) return true;
    const revision = await withTimeout(
      saveNfeSaleDraft({
        orderId: order.id,
        orderUpdatedAt: order.updatedAt,
        environment,
        draft,
        expectedRevision: owner.revision,
      }), 30_000, undefined, 'nfe:salvar-preparacao'
    );
    if (!isCurrent()) return false;
    if (revision === undefined) {
      owner.blocked = true;
      throw new Error('Não foi possível confirmar o salvamento fiscal no prazo. Reabra a emissão para conferir o rascunho antes de continuar.');
    }
    if (revision === null) {
      // Another session owns the newer revision. Closing leaves its draft intact.
      if (discarding) return true;
      owner.blocked = true;
      throw new Error('O rascunho fiscal mudou em outra sessão. Reabra a emissão para conferir os dados atuais.');
    }
    owner.revision = revision;
    owner.currentDraft = draft;
    return true;
  };
  const discardNfeDraft = () => {
    owner.pending++;
    publish();
    const pending = queue.current.then(async () => {
      if (!isCurrent()) return false;
      if (owner.blocked || owner.initialDraft === owner.currentDraft) return true;
      return persist(owner.initialDraft, true);
    }).catch((error: unknown) => {
      report(error instanceof Error ? error.message : 'Não foi possível desfazer os dados fiscais do modal.');
      return false;
    }).finally(() => {
      owner.pending--;
      publish();
    });
    queue.current = pending.then(() => undefined);
    return pending;
  };
  const handleAcquisitionPurposeChange = (purpose: FiscalAcquisitionPurpose) => {
    if (!order?.id) { report('Salve o pedido antes de registrar a finalidade da compra.'); return Promise.resolve(); }
    return enqueue(true, () => purposeForm.validateAndRun({ orderId: String(order.id), purpose }, async (values) => {
      if (!isCurrent() || values.orderId !== order.id) return;
      const draft = { ...(owner.currentDraft ?? { items: [] }), acquisitionPurpose: values.purpose };
      if (await persist(draft)) onPurposeSaved(values.purpose);
    }, (errors) => report(Object.values(flattenFormErrors(errors))[0])));
  };
  const handleSaveDraft = () => {
    if (!order?.id || isLoadingFiscalData) return Promise.resolve();
    return enqueue(false, () => draftForm.validateAndRun({ order, environment, recipientTaxId, nfeItems }, async (values) => {
      if (!isCurrent() || values.order.id !== order.id || values.environment !== environment) return;
      await persist(buildNfeSaleDraft(values.recipientTaxId, values.nfeItems, owner.currentDraft?.acquisitionPurpose ?? acquisitionPurpose));
    }, (errors) => report(Object.values(flattenFormErrors(errors))[0])));
  };
  const currentFeedback = feedback.owner === owner ? feedback : { pending: 0, purposes: 0, error: null, blocked: false };
  return {
    handleAcquisitionPurposeChange, handleSaveDraft,
    discardNfeDraft,
    isSavingAcquisitionPurpose: currentFeedback.purposes > 0,
    isSavingPreparation: currentFeedback.pending > 0,
    preparationSaveError: currentFeedback.error,
    preparationSaveBlocked: currentFeedback.blocked,
    canUsePreparation: () => isCurrent() && owner.revision !== undefined && owner.pending === 0 && !owner.error && !owner.blocked,
  };
}

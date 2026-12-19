// @vitest-environment happy-dom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_NFE_ENVIRONMENT } from '@/pages/utils/nfe/nfeEnvironment';
import { fetchOrderFiscalBadgeStatuses } from '@/pages/utils/nfe/orderFiscalBadgeService';
import { NfeEmissionModal } from '../NfeEmissionModal';
import PostOrderActionsModal from '../PostOrderActionsModal';
import { useNfeItemEnrichment } from './hooks/useNfeItemEnrichment';
import { clearFiscalEmissionDrafts, useNfeEmission } from './useNfeEmission';
import { registerNfeEmissionDraftPersistenceCases } from './useNfeEmissionDraftPersistenceCases';
import { registerNfeEmissionEnvironmentChoiceCases } from './useNfeEmissionEnvironmentChoiceCases';
import type { NfeSaleDraftRow, saveNfeSaleDraft } from './services/nfeDraftService';
import { registerNfeEmissionDraftQueueAndPurposeCases } from './nfe-emission-cases/draftQueueAndPurposeCases';
import { registerNfeEmissionPreparationAndPreviewCases } from './nfe-emission-cases/preparationAndPreviewCases';
import { registerNfeEmissionConsultationAndRetryCases } from './nfe-emission-cases/consultationAndRetryCases';
import { registerNfeEmissionNumberingAndRetry217Cases } from './nfe-emission-cases/numberingAndRetry217Cases';
import { registerNfeEmissionReconciliationAndNoticesCases } from './nfe-emission-cases/reconciliationAndNoticesCases';
import { registerNfeEmissionItemSnapshotsAndInterstateCases } from './nfe-emission-cases/itemSnapshotsAndInterstateCases';
import { registerNfeEmissionRecipientValidationCases } from './nfe-emission-cases/recipientValidationCases';
import {
  registerNfeEmissionFieldErrorsCases,
  registerNfeEmissionPostOrderCases,
} from './nfe-emission-cases/fieldErrorsAndPostOrderCases';

const mocks = vi.hoisted(() => ({
  prepare: vi.fn(),
  emit: vi.fn(),
  preview: vi.fn(),
  toast: vi.fn(),
  nextNumber: vi.fn(),
  getFullProduct: vi.fn(),
  getProductsFiscalData: vi.fn(),
  getSession: vi.fn(),
  findDocument: vi.fn(),
  pendingAttempt: vi.fn(),
  abandonAttempt: vi.fn(),
  clearRequest: vi.fn(),
  setReplacementSource: vi.fn(),
  beginConfirmedReplacement: vi.fn(),
  buildFiscalChoices: vi.fn(),
  updateOrder: vi.fn(),
  saveDraft: vi.fn(),
  persistedDrafts: new Map<string, NfeSaleDraftRow>(),
  prepareOrderSnapshot: vi.fn(),
  profileRole: 'administrator' as string,
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    profile: { role: mocks.profileRole },
    isRealAdministrator: mocks.profileRole === 'administrator',
    activeRoleMode: null,
  }),
}));
vi.mock('@/pages/utils/nfe/csosnConfigurationService', () => ({
  prepareHmlItemCsosns: mocks.prepare,
}));
vi.mock('@/pages/utils/nfe/nfeEmissionRequestState', () => ({
  findPendingFiscalEmission: mocks.pendingAttempt,
  beginConfirmedFiscalEmissionReplacement: mocks.beginConfirmedReplacement,
}));
vi.mock('@/pages/utils/nfe/nfeService', () => ({
  emitNfeForOrder: (...args: any[]) => {
    const options = args[args.length - 1];
    return options?.previewOnly ? mocks.preview(...args) : mocks.emit(...args);
  },
  findFiscalDocumentForRequest: mocks.findDocument,
  getNextNfeNumberPreview: mocks.nextNumber,
  getCachedFiscalNumberPreview: vi.fn(() => null),
  updateFiscalNumberPreviewCache: vi.fn(),
  clearFiscalEmissionRequest: mocks.clearRequest,
  abandonUntransmittedHmlAttempt: mocks.abandonAttempt,
  setFiscalEmissionReplacementSource: mocks.setReplacementSource,
  buildFiscalItemSelectionPayload: mocks.buildFiscalChoices,
  printOrderDanfe: vi.fn(),
}));
vi.mock('@/pages/utils/settingsService', () => ({
  getSettings: () => ({ companyUF: 'PR', companyCRT: '1', fiscalDefaults: { cst: '103' } }),
}));
vi.mock('@/pages/utils/productService/productService', () => ({ getFullProduct: mocks.getFullProduct }));
vi.mock('@/pages/utils/productService/productFiscalDataService', () => ({
  getProductsFiscalData: mocks.getProductsFiscalData,
}));
vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: { auth: { getSession: mocks.getSession } },
}));
vi.mock('@/pages/utils/nfe/orderFiscalBadgeService', () => ({
  fetchOrderFiscalBadgeStatuses: vi.fn().mockResolvedValue({}),
}));
vi.mock('@/pages/utils/nfeEmissionSnapshotService', () => ({
  prepareOrderFiscalSnapshotForEmission: mocks.prepareOrderSnapshot,
}));
vi.mock('@/pages/utils/orderHistoryService', () => ({
  updateOrder: mocks.updateOrder,
}));
vi.mock('./services/nfeDraftService', async (importOriginal) => ({
  ...await importOriginal<typeof import('./services/nfeDraftService')>(),
  loadNfeSaleDrafts: async (orderId: string) => [1, 2].flatMap((environment) => {
    const row = mocks.persistedDrafts.get(`${orderId}:${environment}`);
    return row ? [structuredClone(row)] : [];
  }),
  saveNfeSaleDraft: async (input: Parameters<typeof saveNfeSaleDraft>[0]) => {
    await mocks.saveDraft(input);
    const key = `${input.orderId}:${input.environment}`;
    if ((mocks.persistedDrafts.get(key)?.revision ?? null) !== input.expectedRevision) return null;
    const revision = (input.expectedRevision ?? 0) + 1;
    mocks.persistedDrafts.set(key, { environment: input.environment, draft: structuredClone(input.draft), revision });
    return revision;
  },
}));
vi.mock('./NcmSelect', () => ({
  NcmSelect: ({
    id,
    hasError,
    value,
    onChange,
  }: {
    id?: string;
    hasError?: boolean;
    value: string;
    onChange: (value: string) => void;
  }) => (
    <input
      id={id}
      data-has-error={hasError ? 'true' : undefined}
      aria-label="NCM"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));
vi.mock('react-toastify', () => ({
  toast: { error: mocks.toast, success: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
describe('preenchimento dos itens da NF-e', () => {
  afterEach(() => {
    cleanup();
    expect(mocks.updateOrder).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    clearFiscalEmissionDrafts();
    mocks.profileRole = 'administrator';
    mocks.pendingAttempt.mockResolvedValue(null);
    mocks.prepareOrderSnapshot.mockImplementation(async (currentOrder: any) => currentOrder);
    mocks.preview.mockResolvedValue({
      success: true,
      preview: true,
      environment: 2,
      model: '55',
      nfeNumber: 102,
      series: '1',
      accessKey: '4'.repeat(44),
      xml: '<NFe><infNFe><ide><tpAmb>2</tpAmb></ide></infNFe></NFe>',
      previewProof: {
        fingerprint: 'a'.repeat(64),
        capturedAt: '2026-10-09T12:00:00.000Z',
        issuedAt: '2026-10-09T12:00:00.000Z',
        model: '55',
        series: '1',
        number: 102,
        accessKey: '4'.repeat(44),
      },
    });
    mocks.nextNumber.mockResolvedValue(102);
    mocks.updateOrder.mockResolvedValue(undefined);
    mocks.persistedDrafts.clear();
    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: 'synthetic-test-token' } },
      error: null,
    });
    mocks.abandonAttempt.mockResolvedValue({ success: true, alreadyAbandoned: false });
    mocks.buildFiscalChoices.mockReturnValue({
      itemCsosnOverrides: {},
      itemFiscalSelections: {
        '1': { ncm: '94035000', cfop: '5102', origem: '2', cest: '', csosn: '103' },
      },
    });
    mocks.prepare.mockResolvedValue([
      { itemNumber: 1, csosn: '103', source: 'default' },
      { itemNumber: 2, csosn: '103', source: 'default' },
    ]);
    mocks.getProductsFiscalData.mockImplementation(
      async (productIds: string[]) =>
        new Map(productIds.map((id) => [id, { id, ncm: '94036000', cfop: '5102', origem: '0' }]))
    );
    vi.mocked(fetchOrderFiscalBadgeStatuses).mockResolvedValue({});
  });

  async function requestXmlPreview(): Promise<void> {
    await prepareNfeEmission();
    const button = screen.getByTestId('nfe-emit-button') as HTMLButtonElement;
    await act(async () => { fireEvent.click(button); });
  }

  async function prepareNfeEmission(): Promise<void> {
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Emitir nota fiscal de saída' }).getAttribute('aria-busy')).toBe('false');
      expect((screen.getByTestId('nfe-emit-button') as HTMLButtonElement).disabled).toBe(false);
    });
  }
  const order: any = {
    id: 'synthetic-order',
    updatedAt: '2026-10-01T00:00:00Z',
    fiscalContext: { finalConsumer: false },
    shipping: { deliveryMethod: 'pickup' },
    customerData: { cpfCnpj: '12345678909', ieIndicator: '1', ie: '1234567890' },
    items: [
      {
        quantity: 1,
        description: 'ITEM A',
        fiscalSnapshotVersion: 1,
        fiscal: { ncm: '94036000', cfop: '5102', origem: '2', commercialUnit: 'UN', taxableUnit: 'UN' },
      },
      {
        quantity: 1,
        description: 'ITEM B',
        fiscalSnapshotVersion: 1,
        fiscal: { cst: '500', ncm: '94036000', origem: '0', commercialUnit: 'UN', taxableUnit: 'UN' },
      },
    ],
  };
  it('restaura a tentativa durável ao reabrir e consulta sem emitir', async () => {
    mocks.pendingAttempt.mockResolvedValue({
      documentId: 'pending-document', orderId: order.id, environment: 2,
      emissionRequestId: 'original-request', nfeNumber: 654, series: '1', model: '65',
    });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: false, pending: true }) });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useNfeEmission(order));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(result.current.emissionResult).toMatchObject({ pending: true, documentId: 'pending-document', nfeNumber: 654 });
    expect(result.current.numberPreview).toBe('654');
    await act(async () => { await result.current.handleEmit(false); });
    expect(mocks.emit).not.toHaveBeenCalled();
    await act(async () => { await result.current.handleReconcile(); });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ documentId: 'pending-document' });
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('bloqueia emissão durante a leitura inicial e após falha de restauração', async () => {
    let rejectLookup!: (error: Error) => void;
    mocks.pendingAttempt.mockImplementation(() => new Promise((_, reject) => { rejectLookup = reject; }));
    const { result } = renderHook(() => useNfeEmission(order));
    await act(async () => { await result.current.handleEmit(false); });
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(result.current.isLoadingFiscalData).toBe(true);
    await act(async () => { rejectLookup(new Error('Não foi possível conferir as tentativas fiscais.')); });
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(result.current.emissionResult).toMatchObject({ success: false, pending: true });
    await act(async () => { await result.current.handleEmit(false); });
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it.each(['pedido', 'ambiente'])('descarta a resposta anterior ao trocar %s', async context => {
    let completeLookup!: (value: unknown) => void;
    mocks.pendingAttempt.mockImplementationOnce(() => new Promise(resolve => { completeLookup = resolve; }));
    const { result, rerender } = renderHook(({ id }) => useNfeEmission({ ...order, id }), { initialProps: { id: 'old-order' } });
    if (context === 'pedido') rerender({ id: 'new-order' });
    else await act(async () => { result.current.setEnvironment(1); });
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => { completeLookup({ documentId: 'old-document', orderId: 'old-order', environment: 2 }); });
    expect(result.current.emissionResult).toBeNull();
  });

  it('consulta novamente ao fechar e reabrir o mesmo pedido sem remontar o modal', async () => {
    const { rerender } = render(<NfeEmissionModal isOpen={false} order={order} onClose={vi.fn()} />);
    expect(mocks.pendingAttempt).not.toHaveBeenCalled();
    rerender(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    await prepareNfeEmission();
    rerender(<NfeEmissionModal isOpen={false} order={order} onClose={vi.fn()} />);
    mocks.pendingAttempt.mockResolvedValue({ documentId: 'pending-document', orderId: order.id,
      environment: 2, nfeNumber: 654, series: '1', model: '65' });
    rerender(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('nfe-consult-pending-footer-button')).toBeTruthy());
    expect(screen.queryByTestId('nfe-emit-button')).toBeNull();
    expect(screen.getByText(/Número reservado na tentativa pendente/)).toBeTruthy();
    expect(mocks.pendingAttempt).toHaveBeenCalledTimes(2);
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('bloqueia prévia e emissão de revenda para não contribuinte antes do serviço fiscal', async () => {
    const invalid = { ...order, id: 'resale-non-taxpayer',
      fiscalContext: { acquisitionPurpose: 'resale', finalConsumer: false, recipientIeIndicator: '9' },
      customerData: { cpfCnpj: '12345678909', ieIndicator: '9', ie: '' } };
    const { result } = renderHook(() => useNfeEmission(invalid));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handlePreviewXml());
    await act(async () => result.current.handleEmit());
    expect(mocks.preview).not.toHaveBeenCalled();
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(expect.stringContaining('consumidor final'));
  });
  registerNfeEmissionDraftPersistenceCases({
    mocks,
    order,
    useNfeEmission,
  });

  const caseContext = { mocks, order, prepareNfeEmission, requestXmlPreview };
  registerNfeEmissionDraftQueueAndPurposeCases(caseContext);
  registerNfeEmissionPreparationAndPreviewCases(caseContext);
  registerNfeEmissionConsultationAndRetryCases(caseContext);
  registerNfeEmissionNumberingAndRetry217Cases(caseContext);
  registerNfeEmissionReconciliationAndNoticesCases(caseContext);
  registerNfeEmissionItemSnapshotsAndInterstateCases(caseContext);
  registerNfeEmissionRecipientValidationCases(caseContext);
  registerNfeEmissionFieldErrorsCases(caseContext);
  registerNfeEmissionEnvironmentChoiceCases({ mocks, order });
  registerNfeEmissionPostOrderCases(caseContext);
});

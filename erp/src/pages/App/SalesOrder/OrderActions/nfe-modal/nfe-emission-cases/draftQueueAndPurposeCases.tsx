import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DEFAULT_NFE_ENVIRONMENT } from '@/pages/utils/nfe/nfeEnvironment';
import { fetchOrderFiscalBadgeStatuses } from '@/pages/utils/nfe/orderFiscalBadgeService';
import { NfeEmissionModal } from '../../NfeEmissionModal';
import PostOrderActionsModal from '../../PostOrderActionsModal';
import { useNfeItemEnrichment } from '../hooks/useNfeItemEnrichment';
import { clearFiscalEmissionDrafts, useNfeEmission } from '../useNfeEmission';

type NfeEmissionCaseContext = {
  mocks: Record<string, any>;
  order: any;
  prepareNfeEmission: () => Promise<void>;
  requestXmlPreview: () => Promise<void>;
};

export function registerNfeEmissionDraftQueueAndPurposeCases({
  mocks,
  order,
  prepareNfeEmission,
  requestXmlPreview,
}: NfeEmissionCaseContext) {
  it('desfaz o preenchimento ao fechar pelo botão do rodapé', async () => {
    const id = 'discard-from-emission-footer';
    const environmentKey = String(DEFAULT_NFE_ENVIRONMENT);
    const originalDraft = {
      recipientTaxId: '12345678909',
      acquisitionPurpose: 'use_consumption',
      items: [],
    };
    const sourceOrder = {
      ...order,
      id,
      updatedAt: '2026-10-27T12:00:00.000Z',
      nfeDraft: { [environmentKey]: originalDraft },
    };
    const draftKey = `${id}:${DEFAULT_NFE_ENVIRONMENT}`;
    const onClose = vi.fn();
    render(<NfeEmissionModal isOpen order={sourceOrder as any} onClose={onClose} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByRole('tab', { name: 'Informações do Cliente' }));

    const recipientField = screen.getByLabelText('CPF');
    fireEvent.change(recipientField, { target: { value: '11144477735' } });
    fireEvent.blur(recipientField);
    await waitFor(() => {
      expect(mocks.persistedDrafts.get(draftKey)?.draft?.recipientTaxId).not.toBe(
        originalDraft.recipientTaxId
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(mocks.persistedDrafts.get(draftKey)?.draft).toEqual(originalDraft);
    expect(sourceOrder.nfeDraft[environmentKey]).toEqual(originalDraft);
  });

  it('descarta o rascunho ainda na fila quando o proprietário muda de pedido', async () => {
    let finishFirst!: () => void;
    mocks.saveDraft.mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve; }));
    const { result, rerender } = renderHook(({ id }) => useNfeEmission({ ...order, id }), { initialProps: { id: 'old-outbound-draft' } });
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    let first!: Promise<void>;
    act(() => { first = result.current.handleSaveDraft(); });
    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalledTimes(1));
    let queued!: Promise<void>;
    act(() => { queued = result.current.handleSaveDraft(); });
    rerender({ id: 'new-outbound-draft' });
    await act(async () => { finishFirst(); await Promise.all([first, queued]); });
    expect(mocks.saveDraft).toHaveBeenCalledTimes(1);
    expect(mocks.saveDraft.mock.calls[0][0].orderId).toBe('old-outbound-draft');
  });

  it.each(['ambiente', 'desmontagem', 'ida e volta'])(
    'descarta autosave obsoleto na fila após %s', async (transition) => {
      let finishFirst!: () => void;
      mocks.saveDraft.mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve; }));
      const { result, rerender, unmount } = renderHook(({ id }) => useNfeEmission({ ...order, id }), { initialProps: { id: 'draft-context-a' } });
      await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
      let first!: Promise<void>;
      act(() => { first = result.current.handleSaveDraft(); });
      await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalledTimes(1));
      let queued!: Promise<void>;
      act(() => { queued = result.current.handleSaveDraft(); });
      if (transition === 'ambiente') {
        act(() => result.current.setEnvironment(result.current.environment === 1 ? 2 : 1));
      } else if (transition === 'desmontagem') {
        unmount();
      } else {
        rerender({ id: 'draft-context-b' });
        rerender({ id: 'draft-context-a' });
      }
      await act(async () => { finishFirst(); await Promise.all([first, queued]); });
      expect(mocks.saveDraft).toHaveBeenCalledTimes(1);
    }
  );

  it('continua a fila de rascunhos após uma falha de persistência sem repetir o envio falho', async () => {
    let rejectFirst!: (reason: Error) => void;
    mocks.saveDraft.mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { rejectFirst = reject; }));
    const { result } = renderHook(() => useNfeEmission({ ...order, id: 'failed-outbound-queue' }));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    act(() => result.current.handleUpdateItemFiscal(0, { ncm: '94035000' }));
    let first!: Promise<void>;
    act(() => { first = result.current.handleSaveDraft(); });
    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalledTimes(1));
    act(() => result.current.handleUpdateItemFiscal(0, { ncm: '94036000' }));
    let queued!: Promise<void>;
    act(() => { queued = result.current.handleSaveDraft(); });
    await act(async () => { rejectFirst(new Error('synthetic rejected save')); await Promise.all([first, queued]); });
    expect(mocks.saveDraft).toHaveBeenCalledTimes(2);
    expect(mocks.saveDraft.mock.calls[1][0].draft.items[0].fiscal.ncm).toBe('94036000');
    expect(mocks.toast).toHaveBeenCalledWith('synthetic rejected save');
  });

  it('não aplica finalidade antiga ao trocar o pedido durante a gravação', async () => {
    let finish!: () => void;
    mocks.saveDraft.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    const { result, rerender } = renderHook(({ id, purpose }) => useNfeEmission({ ...order, id, fiscalContext: { acquisitionPurpose: purpose } }), { initialProps: { id: 'purpose-old', purpose: 'use_consumption' as 'use_consumption' | 'fixed_asset' } });
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.handleAcquisitionPurposeChange('resale'); });
    expect(mocks.saveDraft).toHaveBeenCalledTimes(1);
    rerender({ id: 'purpose-new', purpose: 'fixed_asset' });
    await act(async () => { finish(); await pending; });
    expect(result.current.acquisitionPurpose).toBe('fixed_asset');
  });

  it.each(['rascunho', 'finalidade'])('serializa finalidade e rascunho quando %s começa primeiro', async (firstKind) => {
    let finish!: () => void;
    mocks.saveDraft.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    const { result } = renderHook(() => useNfeEmission({ ...order, id: 'preparation-shared-queue' }));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    let first!: Promise<void>;
    await act(async () => { first = firstKind === 'rascunho' ? result.current.handleSaveDraft() : result.current.handleAcquisitionPurposeChange('fixed_asset'); });
    act(() => result.current.handleUpdateItemFiscal(0, { ncm: '94035000' }));
    let second!: Promise<void>;
    await act(async () => { second = firstKind === 'rascunho' ? result.current.handleAcquisitionPurposeChange('fixed_asset') : result.current.handleSaveDraft(); });
    const concurrentCalls = mocks.saveDraft.mock.calls.length;
    await act(async () => { finish(); await Promise.all([first, second]); });
    expect(concurrentCalls).toBe(1);
    expect(mocks.saveDraft).toHaveBeenCalledTimes(2);
    expect(mocks.saveDraft.mock.calls[1][0].draft.acquisitionPurpose).toBe('fixed_asset');
    expect(result.current.acquisitionPurpose).toBe('fixed_asset');
  });

  it('limita a espera da finalidade sem aceitar a confirmação tardia', async () => {
    let finish!: () => void;
    mocks.saveDraft.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    const { result } = renderHook(() => useNfeEmission({ ...order, id: 'purpose-timeout', fiscalContext: { acquisitionPurpose: 'fixed_asset' } }));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let pending!: Promise<void>;
    try {
      await act(async () => { pending = result.current.handleAcquisitionPurposeChange('resale'); });
      await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
      expect(result.current.isSavingAcquisitionPurpose).toBe(false);
      expect(result.current.acquisitionPurpose).toBe('fixed_asset');
    } finally {
      await act(async () => { finish(); await pending; });
      vi.useRealTimers();
    }
    expect(result.current.acquisitionPurpose).toBe('fixed_asset');
  });
}

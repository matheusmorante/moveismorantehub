import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';

type NfeEmissionDraftPersistenceCaseDependencies = {
  mocks: any;
  order: any;
  useNfeEmission: (order: any) => any;
};

export function registerNfeEmissionDraftPersistenceCases({
  mocks,
  order,
  useNfeEmission,
}: NfeEmissionDraftPersistenceCaseDependencies): void {
  it('preserva em fila o último rascunho quando outro salvamento ainda está pendente', async () => {
    let finishFirst!: () => void;
    mocks.saveDraft.mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve; }));
    const { result } = renderHook(() => useNfeEmission({ ...order, id: 'queued-outbound-draft' }));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    act(() => result.current.handleUpdateItemFiscal(0, { ncm: '94035000' }));
    let first!: Promise<void>;
    act(() => { first = result.current.handleSaveDraft(); });
    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalledTimes(1));
    act(() => result.current.handleUpdateItemFiscal(0, { ncm: '94036000' }));
    let second!: Promise<void>;
    act(() => { second = result.current.handleSaveDraft(); });
    expect(mocks.saveDraft).toHaveBeenCalledTimes(1);
    await act(async () => { finishFirst(); await Promise.all([first, second]); });
    expect(mocks.saveDraft).toHaveBeenCalledTimes(2);
    const [firstChanges, lastChanges] = mocks.saveDraft.mock.calls.map((call) => call[0]);
    expect(firstChanges.draft.items[0].fiscal.ncm).toBe('94035000');
    expect(lastChanges.draft.items[0].fiscal.ncm).toBe('94036000');
    expect(firstChanges.environment).toBe(result.current.environment);
    expect(lastChanges.expectedRevision).toBe(1);
  });

  it('valida cada rascunho da fila e mantém a edição válida depois de um CPF inválido', async () => {
    let finishFirst!: () => void;
    mocks.saveDraft.mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve; }));
    const { result } = renderHook(() => useNfeEmission({ ...order, id: 'validated-outbound-queue', customerData: { personType: 'PF', cpfCnpj: '52998224725' } }));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    act(() => result.current.setEnvironment(1));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    let first!: Promise<void>;
    act(() => { first = result.current.handleSaveDraft(); });
    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalledTimes(1));
    act(() => result.current.setRecipientTaxId('11111111111'));
    let invalid!: Promise<void>;
    act(() => { invalid = result.current.handleSaveDraft(); });
    act(() => result.current.setRecipientTaxId('11144477735'));
    let last!: Promise<void>;
    act(() => { last = result.current.handleSaveDraft(); });
    await act(async () => { finishFirst(); await Promise.all([first, invalid, last]); });
    expect(mocks.saveDraft).toHaveBeenCalledTimes(2);
    const changes = mocks.saveDraft.mock.calls[1][0];
    expect(changes.draft.recipientTaxId).toBe('11144477735');
    expect(changes.draft).not.toHaveProperty('customerData');
    expect(mocks.toast).toHaveBeenCalled();
  });

  it('descarta os dados preenchidos no modal e restaura o rascunho fiscal anterior', async () => {
    const id = 'discard-outbound-draft';
    const originalDraft = {
      recipientTaxId: '12345678909',
      acquisitionPurpose: 'use_consumption',
      items: [],
    };
    const sourceOrder = { ...order, id, nfeDraft: { '1': originalDraft } };
    const key = `${id}:1`;
    const { result } = renderHook(() => useNfeEmission(sourceOrder));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    act(() => result.current.setEnvironment(1));
    await waitFor(() => expect(result.current.environment).toBe(1));
    act(() => result.current.setRecipientTaxId('11144477735'));

    await act(async () => { await result.current.handleSaveDraft(); });
    expect(mocks.persistedDrafts.get(key).draft.recipientTaxId).toBe('11144477735');

    await act(async () => { expect(await result.current.discardNfeDraft()).toBe(true); });
    expect(mocks.persistedDrafts.get(key).draft).toEqual(originalDraft);
    expect(mocks.saveDraft).toHaveBeenCalledTimes(2);
  });

  it('preserva o rascunho gravado por outra sessão ao fechar', async () => {
    const id = 'concurrent-outbound-draft';
    const { result } = renderHook(() => useNfeEmission({ ...order, id }));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    const environment = result.current.environment;
    const key = `${id}:${environment}`;
    await act(async () => { await result.current.handleSaveDraft(); });
    const externalDraft = { environment, revision: 2, draft: { items: [], recipientTaxId: '11144477735' } };
    mocks.persistedDrafts.set(key, externalDraft);

    await act(async () => { expect(await result.current.discardNfeDraft()).toBe(true); });
    expect(mocks.persistedDrafts.get(key)).toEqual(externalDraft);
  });

  it('reabre o rascunho isolado e preserva o rascunho de outro ambiente', async () => {
    const id = 'reopen-outbound-draft';
    const production = { environment: 1, revision: 1, draft: { items: [], recipientTaxId: '11144477735' } };
    const homologation = { environment: 2, revision: 1, draft: { items: [], recipientTaxId: '52998224725' } };
    mocks.persistedDrafts.set(`${id}:1`, production);
    mocks.persistedDrafts.set(`${id}:2`, homologation);
    const sourceOrder = { ...order, id };
    const { result } = renderHook(() => useNfeEmission(sourceOrder));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(result.current.orderWithFiscalDraft?.nfeDraft?.['1']).toEqual(production.draft);
    expect(result.current.orderWithFiscalDraft?.nfeDraft?.['2']).toEqual(homologation.draft);

    act(() => result.current.setEnvironment(1));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => { await result.current.handleSaveDraft(); });

    expect(mocks.saveDraft.mock.calls[0][0]).toMatchObject({ orderId: id, environment: 1, expectedRevision: 1 });
    expect(mocks.persistedDrafts.get(`${id}:2`)).toEqual(homologation);
    expect(sourceOrder.nfeDraft).toBeUndefined();
  });
}

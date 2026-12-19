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

export function registerNfeEmissionConsultationAndRetryCases({
  mocks,
  order,
  prepareNfeEmission,
  requestXmlPreview,
}: NfeEmissionCaseContext) {
  it('encaminha à consulta a identidade parseada pelo resolver real', async () => {
    mocks.emit.mockResolvedValue({ success: false, pending: true, environment: 2, documentId: '  current-attempt  ' });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: false, pending: true }) });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useNfeEmission(order));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handleEmit());
    await act(async () => { await result.current.handleReconcile(); });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ documentId: 'current-attempt' });
    expect(mocks.emit).toHaveBeenCalledTimes(1);
  });

  it('mantém a consulta pendente após timeout e ignora a autorização que chega atrasada', async () => {
    let completeFetch!: (response: unknown) => void;
    mocks.emit.mockResolvedValue({ success: false, pending: true, environment: 2, documentId: 'timeout-query' });
    const fetchMock = vi.fn(() => new Promise((resolve) => { completeFetch = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useNfeEmission(order, onSuccess));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handleEmit());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let query!: ReturnType<typeof result.current.handleReconcile>;
      await act(async () => { query = result.current.handleReconcile(); });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await act(async () => { await vi.advanceTimersByTimeAsync(30_000); await query; });
      expect(result.current.isSubmitting).toBe(false);
      expect(result.current.emissionResult).toMatchObject({ pending: true, success: false });
      await act(async () => { completeFetch({ ok: true, json: async () => ({ success: true, state: 'authorized', protocolNumber: 'late-protocol' }) }); });
      expect(onSuccess).not.toHaveBeenCalled();
      expect(result.current.emissionResult).toMatchObject({ pending: true, success: false });
      expect(mocks.emit).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignora a consulta do pedido anterior e não fecha o novo proprietário', async () => {
    let completeFetch!: (response: unknown) => void;
    mocks.emit.mockResolvedValue({ success: false, pending: true, environment: 2, documentId: 'previous-owner-query' });
    const fetchMock = vi.fn(() => new Promise((resolve) => { completeFetch = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    const onSuccess = vi.fn();
    const { result, rerender } = renderHook(({ id }) => useNfeEmission({ ...order, id }, onSuccess), { initialProps: { id: 'query-owner-a' } });
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handleEmit());
    let query!: ReturnType<typeof result.current.handleReconcile>;
    await act(async () => { query = result.current.handleReconcile(); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    rerender({ id: 'query-owner-b' });
    await act(async () => {
      completeFetch({ ok: true, json: async () => ({ success: true, state: 'authorized', protocolNumber: 'old-query-protocol' }) });
      await query;
    });
    expect(onSuccess).not.toHaveBeenCalled();
    expect(result.current.emissionResult).toBeNull();
    expect(result.current.isSubmitting).toBe(false);
  });

  it('ignora o retorno da emissão iniciada pelo pedido anterior', async () => {
    let completeEmission!: (response: unknown) => void;
    mocks.emit.mockImplementationOnce(() => new Promise((resolve) => { completeEmission = resolve; }));
    const onSuccess = vi.fn();
    const { result, rerender } = renderHook(({ id }) => useNfeEmission({ ...order, id }, onSuccess), { initialProps: { id: 'emission-owner-a' } });
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    let emission!: Promise<void>;
    await act(async () => { emission = result.current.handleEmit(); });
    expect(mocks.emit).toHaveBeenCalledTimes(1);
    rerender({ id: 'emission-owner-b' });
    await act(async () => { completeEmission({ success: true, environment: 2 }); await emission; });
    expect(onSuccess).not.toHaveBeenCalled();
    expect(result.current.emissionResult).toBeNull();
    expect(result.current.isSubmitting).toBe(false);
  });

  it('preserva o resultado autorizado se a permissão mudar durante a emissão', async () => {
    let completeEmission!: (response: unknown) => void;
    mocks.emit.mockImplementationOnce(() => new Promise((resolve) => { completeEmission = resolve; }));
    const onSuccess = vi.fn();
    const { result, rerender } = renderHook(() => useNfeEmission(order, onSuccess));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));

    let emission!: Promise<void>;
    await act(async () => { emission = result.current.handleEmit(); });
    expect(mocks.emit).toHaveBeenCalledTimes(1);

    mocks.profileRole = 'sales';
    rerender();
    await act(async () => {
      completeEmission({
        success: true,
        documentId: 'authorized-before-permission-refresh',
        environment: 2,
        model: '55',
        nfeNumber: 735,
      });
      await emission;
    });

    expect(onSuccess).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, documentId: 'authorized-before-permission-refresh' })
    );
    expect(result.current.emissionResult).toMatchObject({ success: true, nfeNumber: 735 });
    mocks.profileRole = 'administrator';
  });

  it('localiza a intenção com resposta perdida e consulta sem outra emissão', async () => {
    mocks.emit.mockResolvedValue({
      success: false,
      pending: true,
      emissionRequestId: 'aa1146c0-ea67-47aa-9ec6-8af7e5907dcd',
      environment: 2,
    });
    mocks.findDocument.mockResolvedValue('durable-document');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        success: false,
        pending: false,
        state: 'not_found',
        code: 'HML_CONFIRMED_NOT_FOUND',
        cStat: '217',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useNfeEmission(order));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handlePreviewXml());
    await act(async () => result.current.handleEmit());
    await act(async () => {
      await result.current.handleReconcile();
    });
    expect(mocks.findDocument).toHaveBeenCalledWith(
      order.id,
      2,
      'aa1146c0-ea67-47aa-9ec6-8af7e5907dcd'
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ documentId: 'durable-document' });
    expect(mocks.emit).toHaveBeenCalledTimes(1);
    expect(result.current.emissionResult).toMatchObject({
      pending: false,
      hmlConfirmedNotFound: true,
      documentId: 'durable-document',
    });
  });
  it.each([
    { orderId: 'different-order' }, { environment: 1 }, { documentId: '   ' }, { pending: true }, { success: true },
  ])('valida a retomada HML antes de arquivar ou limpar a tentativa: %j', async (override) => {
    mocks.emit.mockResolvedValue({ success: false, pending: false, environment: 2, orderId: order.id, documentId: 'restart-doc', emissionRequestId: 'restart-request', hmlCanAbandonTlsFailure: true, ...override });
    const { result } = renderHook(() => useNfeEmission(order));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handleEmit());
    await act(async () => result.current.handleStartFreshHmlEmission());
    expect(mocks.abandonAttempt).not.toHaveBeenCalled();
    expect(mocks.clearRequest).not.toHaveBeenCalled();
    expect(mocks.setReplacementSource).not.toHaveBeenCalled();
    expect(mocks.emit).toHaveBeenCalledTimes(1);
  });

  it('bloqueia retomada HML com dados novos inválidos antes do arquivamento', async () => {
    mocks.emit.mockResolvedValue({ success: false, pending: false, environment: 2, documentId: 'restart-doc', emissionRequestId: 'restart-request', hmlCanAbandonTlsFailure: true });
    const { result } = renderHook(() => useNfeEmission(order));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handleEmit());
    act(() => result.current.handleUpdateItemFiscal(0, { ncm: '' }));
    await act(async () => result.current.handleStartFreshHmlEmission());
    expect(mocks.abandonAttempt).not.toHaveBeenCalled();
    expect(mocks.clearRequest).not.toHaveBeenCalled();
    expect(mocks.emit).toHaveBeenCalledTimes(1);
  });

  it('usa identidades parseadas e impede duplo envio na retomada HML', async () => {
    let finish!: () => void;
    mocks.abandonAttempt.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve({ success: true, alreadyAbandoned: false }); }));
    mocks.emit.mockResolvedValue({ success: false, pending: false, environment: 2, documentId: '  restart-doc  ', emissionRequestId: '  restart-request  ', hmlCanAbandonTlsFailure: true });
    const { result } = renderHook(() => useNfeEmission(order));
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handleEmit());
    let first!: Promise<void>;
    await act(async () => { first = result.current.handleStartFreshHmlEmission(); });
    await act(async () => result.current.handleStartFreshHmlEmission());
    expect(mocks.abandonAttempt).toHaveBeenCalledTimes(1);
    expect(mocks.abandonAttempt.mock.calls[0].slice(0, 3)).toEqual([order.id, 'restart-doc', 'restart-request']);
    await act(async () => { finish(); await first; });
    expect(mocks.emit).toHaveBeenCalledTimes(2);
  });

  it('não limpa nem retransmite HML após trocar o pedido durante o arquivamento', async () => {
    let finish!: () => void;
    mocks.abandonAttempt.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve({ success: true, alreadyAbandoned: false }); }));
    mocks.emit.mockResolvedValue({ success: false, pending: false, environment: 2, documentId: 'restart-doc', emissionRequestId: 'restart-request', hmlCanAbandonTlsFailure: true });
    const { result, rerender } = renderHook(({ id }) => useNfeEmission({ ...order, id }), { initialProps: { id: 'restart-old' } });
    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    await act(async () => result.current.handleEmit());
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.handleStartFreshHmlEmission(); });
    rerender({ id: 'restart-new' });
    await act(async () => { finish(); await pending; });
    expect(mocks.clearRequest).not.toHaveBeenCalled();
    expect(mocks.setReplacementSource).not.toHaveBeenCalled();
    expect(mocks.emit).toHaveBeenCalledTimes(1);
    expect(result.current.emissionResult).toBeNull();
  });

  it('preserva a tentativa TLS, depois da ação explícita inicia uma nova emissão vinculada', async () => {
    const requestId = 'd81628e1-7874-42cf-9ae2-fcfd551903e3';
    mocks.emit
      .mockResolvedValueOnce({
        success: false,
        pending: false,
        emissionRequestId: requestId,
        documentId: 'hml-document-616',
        orderId: order.id,
        environment: 2,
        model: '65',
        nfeNumber: 616,
        hmlCanAbandonTlsFailure: true,
        fiscalMismatchFields: [
          {
            field: 'Item 1 · NCM',
            snapshotValue: '94036000',
            currentValue: '94035000',
          },
        ],
        technicalDetails: {
          apiCode: 'HML_IDEMPOTENCY_MISMATCH',
          httpStatus: 409,
          diagnosticStage: 'snapshot-comparison',
        },
        error:
          'A tentativa fiscal existente não pode ser reutilizada porque os dados fiscais foram alterados após a criação do snapshot.',
      })
      .mockResolvedValueOnce({ success: false, pending: true, documentId: 'hml-document-new' });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);

    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    const mismatch = await screen.findByTestId('nfe-fiscal-mismatch-fields');
    expect(mismatch.textContent).toContain('Item 1 · NCM');
    expect(mismatch.textContent).toContain('Antes: 94036000 · Agora: 94035000');
    expect(screen.getByTestId('fiscal-issue-card').className).toContain('border-amber-300');
    const technicalDetails = screen.getByTestId('fiscal-technical-details') as HTMLDetailsElement;
    expect(technicalDetails.open).toBe(false);
    const issueCard = screen.getByTestId('fiscal-issue-card');
    const userFacingText = [...issueCard.childNodes]
      .filter((node) => node !== technicalDetails)
      .map((node) => node.textContent || '')
      .join(' ');
    expect(userFacingText).not.toMatch(/HML_IDEMPOTENCY_MISMATCH|\b409\b/);
    expect(technicalDetails.querySelector('dd')?.textContent).toBe('HML_IDEMPOTENCY_MISMATCH');
    fireEvent.click(screen.getByText('Ver detalhes técnicos'));
    expect(screen.getByText('HML_IDEMPOTENCY_MISMATCH')).toBeTruthy();
    expect(screen.getByText('409')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nfe-start-fresh-hml-emission'));
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(2));
    expect(mocks.abandonAttempt).toHaveBeenCalledWith(order.id, 'hml-document-616', requestId, {
      itemCsosnOverrides: {},
      itemFiscalSelections: {
        '1': { ncm: '94035000', cfop: '5102', origem: '2', cest: '', csosn: '103' },
      },
    });
    expect(mocks.setReplacementSource).toHaveBeenCalledWith(order.id, 2, 'hml-document-616');
    expect(mocks.emit.mock.calls[1][15]).toBe(true);
  });

  it('mostra o campo CSOSN real que mudou e mantém os dois valores legíveis', async () => {
    mocks.emit.mockResolvedValueOnce({
      success: false,
      pending: false,
      environment: 2,
      model: '65',
      documentId: 'hml-document-csosn',
      emissionRequestId: 'hml-request-csosn',
      hmlCanAbandonTlsFailure: true,
      fiscalMismatchFields: [
        {
          field: 'Item 1 · CSOSN',
          snapshotValue: '103',
          currentValue: '500',
        },
      ],
      technicalDetails: { apiCode: 'HML_IDEMPOTENCY_MISMATCH' },
      error: 'A tentativa existente contém dados fiscais anteriores.',
    });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);

    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    const mismatch = await screen.findByTestId('nfe-fiscal-mismatch-fields');
    expect(mismatch.textContent).toContain('Item 1 · CSOSN');
    expect(mismatch.textContent).toContain('Antes: 103 · Agora: 500');
    expect(screen.getByText('Os dados fiscais deste pedido mudaram')).toBeTruthy();
  });

  it('traduz a rejeição de NCM e mantém o código técnico recolhido', async () => {
    mocks.emit.mockResolvedValueOnce({
      success: false,
      pending: false,
      environment: 2,
      model: '65',
      documentId: 'hml-document-rejected',
      cStat: '778',
      sefazMessage: '778: Informado NCM inexistente [nItem: 1]',
      technicalDetails: { apiCode: 'HML_SEFAZ_REJECTED', httpStatus: 422, sefazCode: '778' },
      error: 'A SEFAZ rejeitou a nota.',
    });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);

    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));

    expect(await screen.findByText('Não foi possível autorizar a nota')).toBeTruthy();
    expect(screen.getByTestId('fiscal-issue-card').textContent).toMatch(
      /O NCM informado para um dos produtos não existe/
    );
    expect((screen.getByTestId('fiscal-technical-details') as HTMLDetailsElement).open).toBe(false);
    expect(screen.queryByRole('button', { name: 'Consultar SEFAZ agora' })).toBeNull();
  });

  it('mantém transmissão incerta bloqueada e oferece apenas consultar a SEFAZ', async () => {
    mocks.emit.mockResolvedValueOnce({
      success: false,
      pending: true,
      environment: 2,
      model: '65',
      documentId: 'hml-document-uncertain',
      emissionRequestId: 'hml-request-uncertain',
      technicalDetails: {
        apiCode: 'HML_TRANSMISSION_UNCERTAIN',
        httpStatus: 502,
        transportCode: 'SELF_SIGNED_CERT_IN_CHAIN',
        diagnosticStage: 'sefaz-transmission',
        diagnosticId: 'diagnostic-uncertain',
      },
      error: 'A resposta da emissão não foi confirmada.',
    });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);

    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));

    expect(
      await screen.findByText('Estamos confirmando o que aconteceu com esta nota')
    ).toBeTruthy();
    expect(screen.queryByTestId('nfe-emit-button')).toBeNull();
    expect(screen.queryByTestId('nfe-start-fresh-hml-emission')).toBeNull();
    expect(screen.queryByTestId('nfe-retry-same-document')).toBeNull();
    expect(screen.getByRole('button', { name: 'Consultar SEFAZ agora' })).toBeTruthy();
    expect(screen.getByTestId('fiscal-issue-card').querySelector('h2')?.textContent).not.toContain(
      'HML_TRANSMISSION_UNCERTAIN'
    );
  });

}

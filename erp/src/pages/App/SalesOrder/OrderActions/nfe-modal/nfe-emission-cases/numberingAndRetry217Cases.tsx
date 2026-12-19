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

export function registerNfeEmissionNumberingAndRetry217Cases({
  mocks,
  order,
  prepareNfeEmission,
  requestXmlPreview,
}: NfeEmissionCaseContext) {
  it('fecha o modal de emissão ao receber a NFC-e em homologação e entrega o resultado ao chamador', async () => {
    mocks.emit.mockResolvedValueOnce({
      success: true,
      documentId: 'fiscal-document-615',
      environment: 2,
      model: '65',
      nfeNumber: 615,
      series: '1',
      protocolNumber: 'synthetic-protocol',
      accessKey: '41261000000000000000650010000006151000006150',
      xml: '<NFe />',
    });
    const onClose = vi.fn();
    const onSuccess = vi.fn();
    render(<NfeEmissionModal isOpen order={order} onClose={onClose} onSuccess={onSuccess} />);

    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        documentId: 'fiscal-document-615',
        model: '65',
        environment: 2,
      })
    );
    expect(screen.queryByText('Nota recebida em homologação · sem valor fiscal')).toBeNull();
  });

  it('mostra o número da nota em campo numérico e permite edição manual', async () => {
    mocks.nextNumber.mockResolvedValue(112);
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);

    const preview = (await screen.findByRole('spinbutton', {
      name: 'Número da nota',
    })) as HTMLInputElement;
    await waitFor(() => expect(preview.value).toBe('112'));
    expect(preview.type).toBe('number');
    expect(preview.min).toBe('1');
    expect(preview.max).toBe('999999999');
    expect(preview.step).toBe('1');
    expect(screen.getByText('Número da nota')).toBeTruthy();
    expect(screen.queryByText('Número da nota (prévia)')).toBeNull();
    expect(preview.readOnly).toBe(false);
    expect(screen.getByTestId('nfe-number-preview-context').textContent).toContain(
      'Série 1 · Homologação'
    );
    expect(mocks.nextNumber).toHaveBeenCalledWith('55', DEFAULT_NFE_ENVIRONMENT, '1', 102);

    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(1));
    expect(mocks.emit.mock.calls[0][4]).toBeUndefined();
    expect(mocks.emit.mock.calls[0][15]).toBe(false);
  });

  it('mantém a reserva automática se a consulta da prévia falhar', async () => {
    mocks.nextNumber
      .mockRejectedValueOnce(new Error('preview unavailable'))
      .mockResolvedValueOnce(120);
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);

    expect(await screen.findByText(/Prévia indisponível/)).toBeTruthy();
    const numberField = screen.getByRole('spinbutton', { name: 'Número da nota' }) as HTMLInputElement;
    expect(numberField.placeholder).toBe('Prévia indisponível');
    expect(numberField.readOnly).toBe(false);
    expect(mocks.nextNumber).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('nfe-number-preview-retry'));
    await waitFor(() => expect(numberField.value).toBe('120'));
    expect(screen.queryByTestId('nfe-number-preview-retry')).toBeNull();
    expect(mocks.nextNumber).toHaveBeenCalledTimes(2);

    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(1));
    expect(mocks.emit.mock.calls[0][4]).toBeUndefined();
  });

  it('permite retransmitir a mesma NFC-e depois da reconciliação 217 confirmada', async () => {
    mocks.emit
      .mockResolvedValueOnce({
        success: false,
        pending: true,
        documentId: 'hml-document-609',
        environment: 2,
        model: '65',
        nfeNumber: 609,
        error: 'Transmissão sem resposta confirmada.',
      })
      .mockResolvedValueOnce({
        success: false,
        pending: true,
        documentId: 'hml-document-609',
        error: 'HML_RETRY_CONTROLLED',
      });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({
          success: false,
          code: 'HML_CONFIRMED_NOT_FOUND',
          state: 'not_found',
          pending: false,
          documentId: 'hml-document-609',
          xMotivo: '217: NF-e não encontrada.',
        }),
      })
    );

    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));

    fireEvent.click(await screen.findByRole('button', { name: /Consultar SEFAZ agora/i }));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    const retrySameDocument = await screen.findByRole('button', {
      name: 'Retransmitir a mesma NFC-e',
    });
    expect(screen.queryByTestId('nfe-emit-button')).toBeNull();
    expect(screen.getByTestId('fiscal-issue-card').className).toContain('border-blue-300');

    fireEvent.click(retrySameDocument);
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(2));
    expect(mocks.emit.mock.calls[1][3]).toBe('hml-document-609');
    expect(mocks.emit.mock.calls[1][15]).toBe(false);
  });

  it('consulta 217 com XML vencido exige clique explícito e nova reserva automática', async () => {
    mocks.emit
      .mockResolvedValueOnce({
        success: false,
        pending: true,
        documentId: 'hml-old',
        environment: 2,
        model: '65',
        nfeNumber: 614,
        error: 'Transmissão incerta.',
      })
      .mockResolvedValueOnce({ success: false, pending: true, documentId: 'hml-new' });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({
          success: false,
          pending: false,
          state: 'not_found',
          cStat: '217',
          code: 'HML_NEW_EMISSION_REQUIRED',
          safeNewEmission: true,
          error: 'XML vencido; é necessária uma nova emissão.',
        }),
      })
    );
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    const number = await screen.findByRole('spinbutton', { name: 'Número da nota' });
    fireEvent.change(number, { target: { value: '615' } });
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    fireEvent.click(await screen.findByRole('button', { name: /Consultar SEFAZ agora/i }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    const fresh = await screen.findByTestId('nfe-start-fresh-hml-emission');
    await waitFor(() => expect((fresh as HTMLButtonElement).disabled).toBe(false));
    expect(mocks.emit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Retransmitir a mesma NFC-e' })).toBeNull();
    fireEvent.click(fresh);
    fireEvent.click(fresh);
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(2));
    expect(mocks.emit.mock.calls[1][3]).toBeUndefined();
    expect(mocks.emit.mock.calls[1][4]).toBeUndefined();
  });

  it('retoma o 217 retornado pela emissão com o número original, mesmo após edição manual', async () => {
    mocks.nextNumber.mockResolvedValue(614);
    mocks.emit
      .mockResolvedValueOnce({
        success: false,
        pending: false,
        hmlConfirmedNotFound: true,
        documentId: 'hml-document-613',
        environment: 2,
        model: '65',
        nfeNumber: 613,
        series: '1',
        cStat: '217',
        error: 'NF-e não consta na SEFAZ.',
      })
      .mockResolvedValueOnce({ success: false, pending: true, documentId: 'hml-document-613' });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    const number = await screen.findByRole('spinbutton', { name: 'Número da nota' });
    fireEvent.change(number, { target: { value: '615' } });
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    const retry = await screen.findByRole('button', { name: 'Retransmitir a mesma NFC-e' });
    expect((number as HTMLInputElement).value).toBe('613');
    expect((number as HTMLInputElement).readOnly).toBe(true);
    expect(screen.queryByTestId('nfe-emit-button')).toBeNull();
    fireEvent.click(retry);
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(2));
    expect(mocks.emit.mock.calls[1][3]).toBe('hml-document-613');
    expect(mocks.emit.mock.calls[1][4]).toBeUndefined();
  });

  it('duplo clique e conflito ativo mantêm uma emissão e oferecem consulta sem nova transmissão', async () => {
    let resolveEmission!: (result: unknown) => void;
    mocks.emit.mockReturnValue(
      new Promise((resolve) => {
        resolveEmission = resolve;
      })
    );
    const onSuccess = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        state: 'authorized',
        protocolNumber: 'synthetic-protocol',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} onSuccess={onSuccess} />);
    await prepareNfeEmission();
    const emit = screen.getByTestId('nfe-emit-button');
    fireEvent.click(emit);
    fireEvent.click(emit);
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(1));
    await act(async () =>
      resolveEmission({
        success: false,
        pending: true,
        databaseReason: 'ALREADY_ACTIVE_FISCAL_ATTEMPT',
        documentId: 'existing-hml-document',
        model: '65',
        nfeNumber: 611,
        error:
          'Já existe uma tentativa fiscal em andamento para este pedido. Consulte o status antes de emitir novamente.',
      })
    );
    expect(screen.queryByTestId('nfe-emit-button')).toBeNull();
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    expect(screen.getByTestId('fiscal-issue-card').className).toContain('border-amber-300');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Consultar tentativa em andamento' })
    );
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      documentId: 'existing-hml-document',
    });
    expect(mocks.emit).toHaveBeenCalledTimes(1);
  });

}

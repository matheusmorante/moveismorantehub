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

export function registerNfeEmissionReconciliationAndNoticesCases({
  mocks,
  order,
  prepareNfeEmission,
  requestXmlPreview,
}: NfeEmissionCaseContext) {
  it('retoma uma reserva sem documento pelo fluxo de emissão original', async () => {
    mocks.emit
      .mockResolvedValueOnce({
        success: false,
        pending: true,
        databaseReason: 'ALREADY_ACTIVE_FISCAL_ATTEMPT',
        reservationRecoveryRequired: true,
        error: 'Retome a reserva existente.',
      })
      .mockResolvedValueOnce({ success: false, error: 'TEST_AUT_RESUMED' });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    fireEvent.click(await screen.findByRole('button', { name: 'Retomar reserva existente' }));
    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(2));
    expect(mocks.emit.mock.calls[1][3]).toBeUndefined();
    expect(mocks.emit.mock.calls[1][15]).toBe(false);
  });

  it('consulta inconclusiva mantém a emissão bloqueada e rejeição persistida libera correção', async () => {
    mocks.emit.mockResolvedValue({
      success: false,
      pending: true,
      documentId: 'existing-attempt',
      databaseReason: 'ALREADY_ACTIVE_FISCAL_ATTEMPT',
      error: 'Tentativa em andamento.',
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          success: false,
          pending: true,
          code: 'HML_RECONCILIATION_REQUIRED',
          error: 'Consulta indisponível',
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          success: false,
          pending: false,
          code: 'HML_SEFAZ_REJECTED',
          cStat: '753',
          error: 'Rejeição persistida da emissão',
        }),
      });
    vi.stubGlobal('fetch', fetchMock);
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    const consult = await screen.findByRole('button', { name: 'Consultar tentativa em andamento' });
    fireEvent.click(consult);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    expect(
      await screen.findByText('Estamos confirmando o que aconteceu com esta nota')
    ).toBeTruthy();
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(screen.queryByTestId('nfe-emit-button')).toBeNull();
    expect(mocks.emit).toHaveBeenCalledTimes(1);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Consultar tentativa em andamento' })
    );
    await waitFor(() => expect(screen.getByTestId('nfe-emit-button')).toBeTruthy());
    await prepareNfeEmission();
    expect(mocks.emit).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));
    const rejectionCard = screen.getByTestId('fiscal-issue-card');
    expect(rejectionCard.textContent).toContain('Não foi possível autorizar a nota');
    expect(rejectionCard.className).toContain('border-rose-300');
    const rejectionDetails = rejectionCard.querySelector('details') as HTMLDetailsElement;
    expect(rejectionDetails.open).toBe(false);
    const rejectionText = [...rejectionCard.childNodes]
      .filter((node) => node !== rejectionDetails)
      .map((node) => node.textContent || '')
      .join(' ');
    expect(rejectionText).not.toMatch(/HML_SEFAZ_REJECTED|\b753\b/);
    expect(rejectionDetails.textContent).toContain('HML_SEFAZ_REJECTED');
    expect(rejectionDetails.textContent).toContain('753');
  });

  it('mostra somente consulta para uma transmissão incerta', async () => {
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

  it('mostra CSOSN e valores anterior/atual sem inventar outro campo', async () => {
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
    expect(mismatch.textContent).not.toContain('NCM');
  });

  it('traduz rejeição de NCM sem mostrar o código na mensagem principal', async () => {
    mocks.emit.mockResolvedValueOnce({
      success: false,
      pending: false,
      environment: 2,
      model: '65',
      documentId: 'hml-document-rejected-ncm',
      cStat: '778',
      sefazMessage: '778: Informado NCM inexistente [nItem: 1]',
      technicalDetails: { apiCode: 'HML_SEFAZ_REJECTED', httpStatus: 422, sefazCode: '778' },
      error: 'A SEFAZ rejeitou a nota.',
    });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));

    const card = await screen.findByTestId('fiscal-issue-card');
    expect(await screen.findByText('Não foi possível autorizar a nota')).toBeTruthy();
    expect(card.textContent).toContain('O NCM informado para um dos produtos não existe');
    const details = card.querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(
      [...card.childNodes]
        .filter((node) => node !== details)
        .map((node) => node.textContent)
        .join(' ')
    ).not.toMatch(/HML_SEFAZ_REJECTED|\b778\b|HTTP 422/);
  });

  it('mostra rejeição SEFAZ no aviso fiscal mesmo sem código de erro da API', async () => {
    mocks.emit.mockResolvedValueOnce({
      success: false,
      pending: false,
      environment: 2,
      model: '65',
      cStat: '391',
      sefazMessage: '391: Dados do pagamento com cartão não informados.',
      technicalDetails: { httpStatus: 200, sefazCode: '391' },
      error: 'Dados do pagamento com cartão não informados.',
    });
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    fireEvent.click(await screen.findByTestId('nfe-fiscal-issue-trigger'));

    expect(await screen.findByText('Não foi possível autorizar a nota')).toBeTruthy();
    expect(screen.getByTestId('fiscal-issue-card').textContent).toContain(
      'Dados do pagamento com cartão não informados'
    );
    expect(screen.getByTestId('nfe-fiscal-footer-error').textContent).not.toContain('UNKNOWN');
  });

  it('não renderiza o card de sucesso fiscal na tela de emissão', async () => {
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
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} onSuccess={vi.fn()} />);
    await prepareNfeEmission();
    fireEvent.click(screen.getByTestId('nfe-emit-button'));

    await waitFor(() => expect(mocks.emit).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Nota recebida em homologação · sem valor fiscal')).toBeNull();
  });

}

import React from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Order } from '@/pages/types/order.type';
import { fetchFiscalDocumentDetails } from '../../services/fiscalDocumentsService';
import { createDanfeShareFile, downloadXml, printDanfe } from '../../services/fiscalDanfeXmlService';
import { IssuedFiscalDocumentDetailsModal } from '../../modals/IssuedFiscalDocumentDetailsModal';
import type { FiscalDocumentDetails } from '../../types/fiscalDocuments.types';

export function registerIssuedFiscalDetailsActionsAndNoticeCases(ctx: {
  fiscalDetails: FiscalDocumentDetails;
  emissionResult: any;
  order: Order;
}): void {
  const { fiscalDetails, emissionResult, order } = ctx;
  it('imprime DANFE, baixa XML, compartilha arquivo e fecha o modal', async () => {
    const onClose = vi.fn();
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: vi.fn(() => true),
    });
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(fiscalDetails);
    vi.mocked(createDanfeShareFile).mockResolvedValueOnce(
      new File(['danfe'], 'DANFE_NFCe_000615.png', { type: 'image/png' })
    );
    vi.mocked(printDanfe).mockResolvedValueOnce(undefined);
    vi.mocked(downloadXml).mockResolvedValueOnce(undefined);

    render(
      <IssuedFiscalDocumentDetailsModal
        emissionResult={emissionResult}
        order={order}
        onClose={onClose}
      />
    );

    await screen.findByText('VENDA DE MERCADORIA');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Compartilhar DANFE' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir DANFE' }));
    fireEvent.click(screen.getByRole('button', { name: 'Baixar XML' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar DANFE' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fechar detalhes da nota fiscal' }));

    await waitFor(() => {
      expect(printDanfe).toHaveBeenCalledWith(fiscalDetails.document);
      expect(downloadXml).toHaveBeenCalledWith(fiscalDetails.document);
      expect(share).toHaveBeenCalledWith({
        files: [expect.any(File)],
        title: 'DANFE NFC-e 615',
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('exibe a aba Transporte de forma humanizada para modFrete = 3 sem vazar código cru nem cards vazios', async () => {
    const transportDetails: FiscalDocumentDetails = {
      ...fiscalDetails,
      parsedXml: {
        ...fiscalDetails.parsedXml!,
        transport: {
          modFrete: '3',
        },
      },
    };
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(transportDetails);
    vi.mocked(createDanfeShareFile).mockResolvedValueOnce(
      new File(['danfe'], 'DANFE_NFe_000615.png', { type: 'image/png' })
    );

    render(
      <IssuedFiscalDocumentDetailsModal
        document={transportDetails.document}
        onClose={vi.fn()}
      />
    );

    await screen.findByText('VENDA DE MERCADORIA');
    fireEvent.click(screen.getByRole('tab', { name: 'Transporte' }));

    // Deve exibir rótulo e valor legíveis para modFrete = 3
    expect(screen.getByText('Transporte próprio da empresa')).toBeTruthy();
    expect(
      screen.getByText(/Transporte próprio por conta do remetente/)
    ).toBeTruthy();

    // NUNCA deve expor código cru nem tag do XML
    expect(screen.queryByText('modFrete')).toBeNull();
    expect(screen.queryByText('MODFRETE')).toBeNull();

    // Como não há transportador, veículo nem volumes cadastrados, não deve criar cards vazios
    expect(screen.queryByText('Dados da transportadora')).toBeNull();
    expect(screen.queryByText('Veículo de transporte')).toBeNull();
    expect(screen.queryByText('Volumes e pesos')).toBeNull();
    expect(
      screen.getByText(
        'Sem informações adicionais de transportador, veículo ou volumes para esta operação.'
      )
    ).toBeTruthy();
  });

  it('exibe indicador de IE e origem do item traduzidos nas abas de Cliente e Itens', async () => {
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(fiscalDetails);
    vi.mocked(createDanfeShareFile).mockResolvedValueOnce(
      new File(['danfe'], 'DANFE_NFCe_000615.png', { type: 'image/png' })
    );

    render(
      <IssuedFiscalDocumentDetailsModal
        document={fiscalDetails.document}
        onClose={vi.fn()}
      />
    );

    await screen.findByText('VENDA DE MERCADORIA');

    // Aba Cliente: indIEDest = 9 deve mostrar "Não contribuinte"
    fireEvent.click(screen.getByRole('tab', { name: 'Cliente' }));
    expect(screen.getByText('Não contribuinte')).toBeTruthy();

    // Aba Itens: origem 0 deve mostrar "Nacional", não "origem 0"
    fireEvent.click(screen.getByRole('tab', { name: 'Itens' }));
    expect(screen.getByText(/Nacional/)).toBeTruthy();
    expect(screen.queryByText(/origem 0/)).toBeNull();
  });
  it('renderiza NFC-e com consumidor não identificado sem quebrar', async () => {
    const anonymousNfceDetails: FiscalDocumentDetails = {
      ...fiscalDetails,
      parsedXml: {
        ...fiscalDetails.parsedXml!,
        recipient: {
          name: '',
          taxId: '',
          stateRegistration: '',
          stateRegistrationIndicator: '',
          email: '',
          phone: '',
          street: '',
          number: '',
          complement: '',
          district: '',
          municipality: '',
          municipalityCode: '',
          state: '',
          postalCode: '',
          country: '',
        },
      },
      events: [],
    };
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(anonymousNfceDetails);
    vi.mocked(createDanfeShareFile).mockResolvedValueOnce(
      new File(['danfe'], 'DANFE_NFCe_000615.png', { type: 'image/png' })
    );

    render(
      <IssuedFiscalDocumentDetailsModal
        document={anonymousNfceDetails.document}
        onClose={vi.fn()}
      />
    );

    await screen.findByText('VENDA DE MERCADORIA');
    fireEvent.click(screen.getByRole('tab', { name: 'Cliente' }));
    expect(screen.getByText('Consumidor não identificado')).toBeTruthy();
    expect(screen.getByText(/sem identificação do destinatário/)).toBeTruthy();

    // Aba Eventos vazia
    fireEvent.click(screen.getByRole('tab', { name: 'Eventos' }));
    expect(screen.getByText('Nenhum evento registrado')).toBeTruthy();
  });

  it('renders estorno details modal with dedicated header and shows rejection reason in events tab', async () => {
    const estornoDetails: FiscalDocumentDetails = {
      document: {
        id: 'estorno-doc-1',
        numero_nfe: 644,
        serie: '1',
        chave_acesso: '41261012345678000195550010000006441000006441',
        modelo: '55',
        ambiente: 2,
        status: 'pendente',
        motivo_status: 'Nota Fiscal de Estorno (Modelo 55) preparada para regularização',
        numero_protocolo: null,
        created_at: '2026-10-14T02:05:09Z',
        updated_at: '2026-10-14T02:05:09Z',
        document_type: 'estorno',
        xml_nfe: fiscalDetails.document.xml_nfe,
        xml_protocolo: null,
        valor_total: 849,
      },
      parsedXml: fiscalDetails.parsedXml,
      events: [
        {
          id: 'event-1',
          event_type: '110111',
          status: 'rejected',
          requested_at: '2026-10-14T02:05:09Z',
          attempt_number: 1,
          cstat: null,
          xmotivo:
            'Falha local antes do envio à SEFAZ: Prazo de cancelamento da NFC-e (30 minutos no Paraná) ultrapassado. Necessário emitir NF-e de estorno (Modelo 55).',
          justification: 'Cancelamento solicitado pelo operador após cancelamento do pedido #5753.',
          requested_by: null,
          protocol_number: null,
        },
      ],
      operationDrafts: [
        {
          id: 'draft-1',
          operation_kind: 'estorno',
          environment: 2,
          status: 'draft',
          reason: 'Pedido #5753 cancelado; operação não realizada.',
          created_at: '2026-10-14T02:05:09Z',
        },
      ],
    };

    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(estornoDetails);

    render(
      <IssuedFiscalDocumentDetailsModal
        documentId="estorno-doc-1"
        orderNumber={5753}
        onClose={vi.fn()}
      />
    );

    await screen.findByText(/Detalhes da nota fiscal de estorno/);
    expect(screen.getByText(/NF-e de Estorno.*nº 644 · Série 1/)).toBeTruthy();
    expect(screen.getByText(/Pedido #5753/)).toBeTruthy();

    // Navega para aba de Eventos
    fireEvent.click(screen.getByRole('tab', { name: /Eventos/ }));
    expect(screen.getByText('Cancelamento Fiscal Rejeitado / Bloqueado')).toBeTruthy();
    expect(
      screen.getByText(
        'Falha local antes do envio à SEFAZ: Prazo de cancelamento da NFC-e (30 minutos no Paraná) ultrapassado. Necessário emitir NF-e de estorno (Modelo 55).'
      )
    ).toBeTruthy();
    expect(
      screen.getByText('Cancelamento solicitado pelo operador após cancelamento do pedido #5753.')
    ).toBeTruthy();
    expect(screen.getByText(/Orientação Fiscal:/)).toBeTruthy();
  });

  it('renderiza o aviso contextual de situação fiscal (FiscalSituationNotice) na aba Detalhes quando nova emissão é necessária', async () => {
    const detailsWithFiscalSituation: FiscalDocumentDetails = {
      ...fiscalDetails,
      linkedDocuments: [
        {
          id: 'doc-estorno-733',
          order_id: 'order-7001',
          numero_nfe: 733,
          serie: '1',
          chave_acesso: '41261044512248000107550010000007331046645952',
          modelo: '55',
          ambiente: 2,
          status: 'homologada',
          numero_protocolo: '141260000000733',
          created_at: '2026-10-19T22:15:00Z',
          updated_at: '2026-10-19T22:15:00Z',
          document_type: 'estorno',
          xml_nfe: '<nfeProc />',
        },
      ],
      fiscalSituation: {
        status: 'reissue_required',
        environment: 2,
        title: 'Nova nota fiscal necessária',
        description: 'A nota anterior foi regularizada e o pedido foi alterado. É necessário emitir a nova NF.',
        actionRequired: true,
        blockingRegularization: false,
      },
    };

    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(detailsWithFiscalSituation);

    render(
      <IssuedFiscalDocumentDetailsModal
        documentId="fiscal-document-615"
        orderNumber={7001}
        onClose={vi.fn()}
      />
    );

    await screen.findByText('Nova nota fiscal necessária');
    expect(
      screen.getByText(
        'A nota fiscal anterior foi cancelada ou estornada após a alteração do pedido. É necessário emitir uma nova nota fiscal com os dados atualizados.'
      )
    ).toBeTruthy();

    const linkedNavButton = screen.getByRole('button', { name: /Ver documentos vinculados/i });
    expect(linkedNavButton).toBeTruthy();

    // Clicar no botão navega para a aba Vinculadas
    fireEvent.click(linkedNavButton);

    const linkedTab = screen.getByRole('tab', { name: /Vinculadas/i });
    expect(linkedTab.getAttribute('aria-selected')).toBe('true');
  });
}

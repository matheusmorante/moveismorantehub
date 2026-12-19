import React from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { render } from '@testing-library/react';
import type { Order } from '@/pages/types/order.type';
import { fetchFiscalDocumentDetails } from '../../services/fiscalDocumentsService';
import { createDanfeShareFile, downloadXml } from '../../services/fiscalDanfeXmlService';
import { IssuedFiscalDocumentDetailsModal } from '../../modals/IssuedFiscalDocumentDetailsModal';
import type { FiscalDocumentDetails } from '../../types/fiscalDocuments.types';

export function registerIssuedFiscalDetailsXmlAndDraftCases(ctx: {
  fiscalDetails: FiscalDocumentDetails;
  emissionResult: any;
  order: Order;
}): void {
  const { fiscalDetails, emissionResult, order } = ctx;
  it.each(['estorno', 'return'] as const)('mostra o XML do %s selecionado somente por solicitação, sem trocar pela origem nem alterar as abas', async operation_kind => {
    const xml = `<NFe><infNFe Id="${operation_kind}-selecionado" /></NFe>`;
    const issued = { ...fiscalDetails, document: { ...fiscalDetails.document, document_type: operation_kind, xml_nfe: xml } };
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(issued);
    vi.mocked(createDanfeShareFile).mockResolvedValueOnce(new File(['danfe'], 'DANFE.png', { type: 'image/png' }));
    const onClose = vi.fn();
    render(<IssuedFiscalDocumentDetailsModal documentId={issued.document.id} onClose={onClose} />);
    await screen.findByText('VENDA DE MERCADORIA');
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Cliente' }));
    const openXml = screen.getByRole('button', { name: 'Ver XML' });
    openXml.focus();
    fireEvent.click(openXml);
    const field = screen.getByRole('textbox', { name: 'XML completo do documento fiscal' }) as HTMLTextAreaElement;
    expect(field.value).toBe(xml);
    expect(field.readOnly).toBe(true);
    const closeXml = screen.getByRole('button', { name: 'Fechar XML' });
    expect(document.activeElement).toBe(closeXml);
    fireEvent.keyDown(closeXml, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(field);
    fireEvent.keyDown(field, { key: 'Tab' });
    expect(document.activeElement).toBe(closeXml);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.activeElement).toBe(openXml);
    expect(screen.getByRole('tab', { name: 'Cliente' }).getAttribute('aria-selected')).toBe('true');
    expect(onClose).not.toHaveBeenCalled();
    expect(downloadXml).not.toHaveBeenCalled();
    expect(issued.document.xml_nfe).toBe(xml);
  });
  it('identifica o rascunho sem exportar a nota original e abre a revisão existente', async () => {
    const sourceDocument = { id: 'source-647', order_id: 'sale', modelo: '65' as const, ambiente: 2 as const, numero_nfe: 647, serie: '1', chave_acesso: fiscalDetails.document.chave_acesso };
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce({
      document: { ...fiscalDetails.document, id: 'draft-647', numero_nfe: 0, serie: '', chave_acesso: '', modelo: '55', status: 'pendente', document_type: 'estorno', xml_nfe: null, xml_protocolo: null, numero_protocolo: null },
      events: [], parsedXml: null,
      operationDrafts: [{ id: 'draft-647', operation_kind: 'estorno', environment: 2, status: 'draft', created_at: fiscalDetails.document.created_at, sourceDocument }],
    });
    render(<IssuedFiscalDocumentDetailsModal documentId="draft-647" onClose={vi.fn()} />);
    await screen.findByText('Rascunho em revisão');
    expect(screen.getByText(/Documento de origem: NFC-e nº 647/)).toBeTruthy();
    expect(screen.queryByText('VENDA DE MERCADORIA')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Imprimir DANFE' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Baixar XML' })).toBeNull();
    expect(createDanfeShareFile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Revisar estorno fiscal' }));
    expect(screen.getByRole('dialog', { name: 'Revisão fiscal' }).textContent).toContain('source-647 draft-647');
  });
  it.each(['estorno', 'return'] as const)('libera arquivos do %s autorizado mesmo quando documento e rascunho usam o mesmo UUID', async operation_kind => {
    const issued = { ...fiscalDetails, document: { ...fiscalDetails.document, document_type: operation_kind },
      operationDrafts: [{ id: fiscalDetails.document.id, operation_kind, environment: 2, status: 'authorized', created_at: fiscalDetails.document.created_at }],
    };
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(issued);
    vi.mocked(createDanfeShareFile).mockResolvedValueOnce(new File(['danfe'], 'DANFE.png', { type: 'image/png' }));
    render(<IssuedFiscalDocumentDetailsModal documentId={issued.document.id} onClose={vi.fn()} />);
    const share = await screen.findByRole('button', { name: /Compartilhar DANFE/ });
    expect((share as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole('button', { name: /Baixar XML/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Revisar estorno fiscal|Revisar devolução fiscal/ })).toBeNull();
    expect(createDanfeShareFile).toHaveBeenCalledWith(issued.document);
  });
  it('mostra abas somente leitura com os dados fiscais persistidos no XML', async () => {
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(fiscalDetails);
    vi.mocked(createDanfeShareFile).mockResolvedValueOnce(
      new File(['danfe'], 'DANFE_NFCe_000615.png', { type: 'image/png' })
    );

    render(
      <IssuedFiscalDocumentDetailsModal
        emissionResult={emissionResult}
        order={order}
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByText('VENDA DE MERCADORIA')).toBeTruthy();
    expect(screen.getByText('Consumidor final')).toBeTruthy();
    expect(screen.queryByText(/sem valor fiscal/i)).toBeNull();
    expect(document.querySelector('input, textarea, select')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Cliente' }));
    expect(screen.getByText('Rua das Flores, 25, Casa 2')).toBeTruthy();
    expect(screen.getByText('Centro')).toBeTruthy();
    expect(screen.getByText('Colombo - PR')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Itens' }));
    expect(screen.getByText('Sofá de teste')).toBeTruthy();
    expect(screen.getByText('NCM 94016100')).toBeTruthy();
    expect(screen.getByText('CFOP 5102')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Transporte' }));
    expect(screen.getByText('Retirada pelo cliente')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Pagamento' }));
    expect(screen.getByText('PIX')).toBeTruthy();
  });

  it('abre os mesmos detalhes a partir de um documento da lista fiscal', async () => {
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(fiscalDetails);
    vi.mocked(createDanfeShareFile).mockResolvedValueOnce(
      new File(['danfe'], 'DANFE_NFCe_000615.png', { type: 'image/png' })
    );

    render(
      <IssuedFiscalDocumentDetailsModal
        document={fiscalDetails.document}
        orderNumber={7001}
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByText('VENDA DE MERCADORIA')).toBeTruthy();
    expect(fetchFiscalDocumentDetails).toHaveBeenCalledWith(fiscalDetails.document.id);
    expect(screen.getByText(/Pedido #7001/)).toBeTruthy();
    expect(screen.getByText('Recebida em homologação')).toBeTruthy();
    expect(document.querySelector('input, textarea, select')).toBeNull();
  });

  it('renderiza em tela cheia quando chamado pelo rótulo de produção', async () => {
    const productionDetails: FiscalDocumentDetails = {
      ...fiscalDetails,
      document: { ...fiscalDetails.document, ambiente: 1, status: 'autorizada' },
    };
    vi.mocked(fetchFiscalDocumentDetails).mockResolvedValueOnce(productionDetails);
    vi.mocked(createDanfeShareFile).mockResolvedValueOnce(
      new File(['danfe'], 'DANFE_NFCe_000615.png', { type: 'image/png' })
    );

    render(
      <IssuedFiscalDocumentDetailsModal
        documentId={productionDetails.document.id}
        initialEnvironment={1}
        fullScreen
        onClose={vi.fn()}
      />
    );

    await screen.findByText('VENDA DE MERCADORIA');
    expect(screen.getByRole('dialog').className).toContain('max-w-none');
    expect(screen.getAllByText('Produção').length).toBeGreaterThan(0);
    expect(screen.getByText('Autorizada')).toBeTruthy();
  });
}

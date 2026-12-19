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

export function registerNfeEmissionFieldErrorsCases({
  mocks,
  order,
  prepareNfeEmission,
  requestXmlPreview,
}: NfeEmissionCaseContext) {
  it('mantém as linhas e o botão acessíveis para explicar a falha da preparação', async () => {
    mocks.prepare.mockRejectedValue(new Error('Configuração indisponível'));
    const orderWithUnregisteredItem: any = {
      ...order,
      items: [
        {
          ...order.items[0],
          productId: undefined,
          isTemporaryProduct: true,
          description: 'Item avulso para conferência',
        },
      ],
    };

    render(<NfeEmissionModal isOpen order={orderWithUnregisteredItem} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Itens' }));

    expect(await screen.findByText('Item avulso para conferência')).toBeTruthy();
    expect(await screen.findByTestId('nfe-fiscal-footer-error')).toBeTruthy();
    expect(screen.getByTestId('nfe-emit-button').hasAttribute('disabled')).toBe(false);
    fireEvent.click(screen.getByTestId('nfe-emit-button'));
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('informa exatamente o campo NCM faltante com toast específico, alterna para a aba de itens e destaca o campo', async () => {
    const orderMissingNcm: any = {
      ...order,
      id: 'missing-ncm-order',
      items: [
        {
          quantity: 1,
          description: 'CADEIRA GAMER',
          fiscalSnapshotVersion: 1,
          fiscal: { ...order.items[0].fiscal, ncm: '', cfop: '5102', cst: '102', origem: '0' },
        },
      ],
    };

    render(<NfeEmissionModal isOpen order={orderMissingNcm} onClose={vi.fn()} />);
    await requestXmlPreview();

    expect(mocks.toast).toHaveBeenCalledWith('Informe o NCM do produto "CADEIRA GAMER".');
    expect(mocks.emit).not.toHaveBeenCalled();

    // Deve alternar para a aba de Itens e renderizar o elemento de erro
    await waitFor(() => {
      const ncmInput = document.getElementById('nfe-item-ncm-0');
      expect(ncmInput).toBeTruthy();
      expect(ncmInput?.getAttribute('data-has-error')).toBe('true');
    });
  });

  it('informa exatamente quando o NCM não possui 8 dígitos', async () => {
    const orderInvalidNcm: any = {
      ...order,
      id: 'invalid-ncm-length',
      items: [
        {
          quantity: 1,
          description: 'MESA OFFICE',
          fiscalSnapshotVersion: 1,
          fiscal: { ...order.items[0].fiscal, ncm: '9403', cfop: '5102', cst: '102', origem: '0' },
        },
      ],
    };

    render(<NfeEmissionModal isOpen order={orderInvalidNcm} onClose={vi.fn()} />);
    await requestXmlPreview();

    expect(mocks.toast).toHaveBeenCalledWith(
      'NCM do produto "MESA OFFICE" deve conter exatamente 8 dígitos.'
    );
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('restaura o CFOP determinado pela matriz após limpar a busca e transmite o valor resolvido', async () => {
    mocks.emit.mockResolvedValue({ success: false, error: 'TEST_AUT_CONTROLLED' });
    const orderMissingCfop: any = {
      ...order,
      id: 'missing-cfop-order',
      items: [
        {
          quantity: 1,
          description: 'ESTANTE DE LIVROS',
          merchandiseOrigin: 'own_production',
          fiscalSnapshotVersion: 1,
          fiscal: { ...order.items[0].fiscal, ncm: '94036000', cfop: '5101', cst: '102', origem: '0' },
        },
      ],
    };

    render(<NfeEmissionModal isOpen order={orderMissingCfop} onClose={vi.fn()} />);

    await prepareNfeEmission();

    // Na interface, o usuário limpa o CFOP do item
    fireEvent.click(screen.getByRole('tab', { name: 'Itens' }));
    // Abre a sanfona de campos fiscais
    const expandButtons = screen.getAllByTitle('Ver / editar CFOP, CSOSN, Origem e CEST');
    fireEvent.click(expandButtons[0]);
    const cfopSelect = document.getElementById('nfe-item-cfop-0') as HTMLInputElement;
    fireEvent.change(cfopSelect, { target: { value: '' } });

    expect((screen.getByTestId('nfe-emit-button') as HTMLButtonElement).disabled).toBe(false);
    await requestXmlPreview();

    expect(mocks.emit).toHaveBeenCalledTimes(1);
    expect(mocks.emit.mock.calls[0][0].items[0].fiscal.cfop).toBe('5101');
    fireEvent.blur(cfopSelect);
    await waitFor(() => expect(cfopSelect.value).toBe('5101'));
    expect(mocks.toast).not.toHaveBeenCalledWith(expect.stringContaining('Selecione o CFOP'));
  });

  it('exibe o CSOSN 103 por padrão e permite edição manual', async () => {
    render(<NfeEmissionModal isOpen order={order} onClose={vi.fn()} />);
    await prepareNfeEmission();

    fireEvent.click(screen.getByRole('tab', { name: 'Itens' }));
    const expandButtons = screen.getAllByTitle('Ver / editar CFOP, CSOSN, Origem e CEST');
    fireEvent.click(expandButtons[0]);

    const csosnSelect = document.getElementById('nfe-item-csosn-0') as HTMLSelectElement;
    expect(csosnSelect).toBeTruthy();
    expect(csosnSelect.value).toBe('103');
    expect(csosnSelect.disabled).toBe(false);
    fireEvent.change(csosnSelect, { target: { value: '102' } });
    expect(csosnSelect.value).toBe('102');
  });

}

export function registerNfeEmissionPostOrderCases({
  mocks,
  order,
  prepareNfeEmission,
}: NfeEmissionCaseContext) {
  it('desativa o botão de emitir nota fiscal de saída nas ações pós-venda com tooltip informativo quando já emitida', async () => {
    const orderWithNfe: any = {
      ...order,
      id: 'post-order-nfe-issued',
      nfeData: {
        status: 'autorizada',
        accessKey: '41260400000000000000550010000000031000000030',
      },
    };

    render(<PostOrderActionsModal order={orderWithNfe} onClose={vi.fn()} />);

    const issueNfeButton = screen.getByText(/Emissão de NF de saída/i).closest('button');
    expect(issueNfeButton).toBeTruthy();
    expect(issueNfeButton?.hasAttribute('disabled')).toBe(true);
    expect(issueNfeButton?.getAttribute('title')).toBe('Nota fiscal já emitida para este pedido.');
    expect(issueNfeButton?.className).toContain('cursor-not-allowed');
  });

  it('nas ações pós-venda, ao clicar em emitir nota fiscal abre primeiramente a escolha de ambiente', async () => {
    const freshOrder: any = {
      ...order,
      id: 'fresh-post-order',
      nfeData: null,
    };

    render(<PostOrderActionsModal order={freshOrder} onClose={vi.fn()} />);

    const issueNfeButton = screen.getByText(/Emissão de NF de saída/i);
    fireEvent.click(issueNfeButton);

    expect(screen.getByText('Selecione o ambiente fiscal', { exact: false })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Homologação/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Produção/i })).toBeTruthy();
  });

  it('prepara novamente a resolução fiscal quando a condição do destinatário muda', async () => {
    mocks.prepare.mockClear();

    const registeredOrder: any = {
      ...order,
      id: 'stable-deps-order',
      items: [{ ...order.items[0], productId: 'stable-prod-1' }],
      customerData: { ...order.customerData, personType: 'PF' },
    };

    const { result, rerender } = renderHook(({ orderProp }) => useNfeEmission(orderProp), {
      initialProps: { orderProp: registeredOrder },
    });

    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    const initialCallCount = mocks.prepare.mock.calls.length;
    expect(initialCallCount).toBeGreaterThanOrEqual(1);

    // Re-render simulando atualização de dados do cliente (ex: personType alterado de PF para PJ)
    rerender({
      orderProp: {
        ...registeredOrder,
        customerData: {
          ...registeredOrder.customerData,
          personType: 'PJ',
          fullName: 'Novo Nome do Cliente',
        },
      },
    });

    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    expect(mocks.prepare.mock.calls.length).toBe(initialCallCount + 1);
    expect(mocks.getProductsFiscalData).not.toHaveBeenCalled();
  });

  it('não reinicia o carregamento fiscal dos itens enquanto o CPF do destinatário é digitado', async () => {
    mocks.prepare.mockClear();
    const registeredOrder: any = {
      ...order,
      id: 'typing-tax-id-order',
      items: [{ ...order.items[0], productId: 'typing-product' }],
      customerData: { ...order.customerData, personType: 'PF' },
    };
    const { result } = renderHook(() => useNfeEmission(registeredOrder));

    await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
    const initialCallCount = mocks.prepare.mock.calls.length;
    expect(initialCallCount).toBe(1);

    for (const value of ['1', '12', '123', '1234', '12345']) {
      await act(async () => result.current.setRecipientTaxId(value));
      await waitFor(() => expect(result.current.isLoadingFiscalData).toBe(false));
      expect(result.current.recipientTaxId).toBe(value);
    }

    expect(mocks.prepare).toHaveBeenCalledTimes(initialCallCount);
    expect(mocks.getProductsFiscalData).not.toHaveBeenCalled();
  });
}

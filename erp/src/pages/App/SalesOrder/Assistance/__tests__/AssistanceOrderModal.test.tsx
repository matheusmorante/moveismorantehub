// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import AssistanceOrderModal from '../AssistanceOrderModal';
import type Order from '@/pages/types/order.type';
import { saveOrder } from '@/pages/utils/orderHistoryService';
import { getAddressByCep } from '@/pages/utils/maps';
import { toast } from 'react-toastify';

// Mock dependencies
vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        not: vi.fn(() => ({
          order: vi.fn(() => ({
            limit: vi.fn().mockResolvedValue({ data: [], error: null }),
          })),
        })),
      })),
    })),
  },
}));

vi.mock('@/components/inputs/SmartInput', () => ({
  default: ({ label, value, onValueChange, placeholder }: any) => (
    <input
      data-testid={label || 'smart-input'}
      placeholder={placeholder}
      value={value || ''}
      onChange={(e) => onValueChange?.(e.target.value)}
    />
  ),
}));

vi.mock('react-number-format', () => ({
  PatternFormat: ({ onValueChange, format: _format, mask: _mask, ...props }: any) => (
    <input
      {...props}
      onChange={(event) =>
        onValueChange?.({ formattedValue: event.target.value, value: event.target.value })
      }
    />
  ),
  NumericFormat: ({ onValueChange, ...props }: any) => (
    <input {...props} onChange={(event) => onValueChange?.({ floatValue: Number(event.target.value) })} />
  ),
}));

vi.mock('@/pages/App/SalesOrder/ShippingComponents/Agendamento', () => ({
  default: () => <div data-testid="agendamento-mock" />,
}));

vi.mock('@/pages/utils/maps', () => ({
  getAddressByCep: vi.fn(),
}));

vi.mock('@/pages/utils/orderHistoryService', () => ({
  subscribeToOrders: vi.fn((cb) => {
    cb([]);
    return () => {};
  }),
  fetchOrderById: vi.fn().mockImplementation(() => Promise.resolve(null)),
  saveOrder: vi.fn().mockImplementation(() => Promise.resolve('new-ast-id')),
  getNoticeFrequency: vi.fn().mockImplementation(() => Promise.resolve({})),
}));

vi.mock('@/pages/utils/settingsService', () => ({
  getSettings: vi.fn(() => ({
    requiredFields: {},
    deliveryHandlingOptions: [],
    pickupHandlingOptions: [],
  })),
}));

vi.mock('@/pages/utils/personService', () => ({
  subscribeToPeople: vi.fn(() => () => {}),
}));

vi.mock('react-toastify', () => ({
  toast: {
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}));

const advanceAssistanceSteps = (count: number) => {
  for (let step = 0; step < count; step += 1) {
    fireEvent.click(screen.getByRole('button', { name: 'Próxima Etapa' }));
  }
};

describe('AssistanceOrderModal', () => {
  it('reinicia os campos ao trocar a assistência no mesmo modal', () => {
    const common = { status: 'draft', orderType: 'assistance', customerData: { fullName: 'Cliente', phone: '', noPhone: true }, items: [] } as any;
    const callbacks = { onClose: vi.fn(), onSaveSuccess: vi.fn() };
    const view = render(<AssistanceOrderModal {...callbacks} order={{ ...common, id: 'ast-a', assistanceDescription: 'Serviço A' }} />);
    advanceAssistanceSteps(1);
    expect(screen.getByDisplayValue('Serviço A')).toBeInTheDocument();
    view.rerender(<AssistanceOrderModal {...callbacks} order={{ ...common, id: 'ast-b', assistanceDescription: 'Serviço B' }} />);
    advanceAssistanceSteps(1);
    expect(screen.getByDisplayValue('Serviço B')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Serviço A')).toBeNull();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(saveOrder).mockReset().mockResolvedValue('new-ast-id');
    vi.mocked(getAddressByCep).mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('bloqueia campos e todos os fechamentos enquanto a gravação está pendente', async () => {
    let resolve!: (id: string) => void; vi.mocked(saveOrder).mockReturnValue(new Promise(done => { resolve = done; }));
    const defaultNotices = { callBeforeDelivery: false, bringCardMachine: false, callOnArrival: false };
    const order = { id: 'ast-1', status: 'draft', customerData: { fullName: 'Cliente', phone: '', noPhone: true }, items: [], assistanceDescription: 'Consertar sofá', shipping: { deliveryMethod: 'delivery', notices: defaultNotices, scheduling: { date: '', time: '', type: 'fixed' } } } as any;
    const onClose = vi.fn(); render(<AssistanceOrderModal order={order} onClose={onClose} onSaveSuccess={vi.fn()} />);
    advanceAssistanceSteps(2);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Finalizar' })); });
    expect(saveOrder).toHaveBeenCalledTimes(1);
    expect(document.querySelector('fieldset')).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Fechar formulário de assistência' })).toBeDisabled();
    fireEvent.keyDown(window, { key: 'Escape' }); fireEvent.click(screen.getByRole('dialog', { name: 'Formulário de assistência' })); expect(onClose).not.toHaveBeenCalled();
    await act(async () => { resolve('ast-1'); }); expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('mantém campos confirmados bloqueados e repete apenas o callback após falha do painel', async () => {
    vi.mocked(saveOrder).mockResolvedValue('ast-1'); const onSaveSuccess = vi.fn().mockRejectedValueOnce(new Error('Painel indisponível')).mockResolvedValue(true); const onClose = vi.fn();
    const defaultNotices = { callBeforeDelivery: false, bringCardMachine: false, callOnArrival: false };
    const order = { id: 'ast-1', status: 'draft', customerData: { fullName: 'Cliente', phone: '', noPhone: true }, items: [], assistanceDescription: 'Consertar sofá', shipping: { deliveryMethod: 'delivery', notices: defaultNotices, scheduling: { date: '', time: '', type: 'fixed' } } } as any;
    render(<AssistanceOrderModal order={order} onClose={onClose} onSaveSuccess={onSaveSuccess} />);
    advanceAssistanceSteps(2);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Finalizar' })); });
    expect(screen.getByRole('alert').textContent).toContain('Assistência já gravada'); expect(document.querySelector('fieldset')).toHaveProperty('disabled', true);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Finalizar' })); });
    expect(saveOrder).toHaveBeenCalledTimes(1); expect(onSaveSuccess).toHaveBeenCalledTimes(2); expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('não fecha a nova assistência quando o salvamento da anterior responde depois da troca', async () => {
    let resolve!: (id: string) => void; vi.mocked(saveOrder).mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValue('ast-b');
    const defaultNotices = { callBeforeDelivery: false, bringCardMachine: false, callOnArrival: false };
    const common = { status: 'draft', customerData: { fullName: 'Cliente', phone: '', noPhone: true }, items: [], shipping: { deliveryMethod: 'delivery', notices: defaultNotices, scheduling: { date: '', time: '', type: 'fixed' } } } as any; const onClose = vi.fn(); const onSaveSuccess = vi.fn();
    const view = render(<AssistanceOrderModal order={{ ...common, id: 'ast-a', assistanceDescription: 'Serviço A' }} onClose={onClose} onSaveSuccess={onSaveSuccess} />);
    advanceAssistanceSteps(2);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Finalizar' })); });
    view.rerender(<AssistanceOrderModal order={{ ...common, id: 'ast-b', assistanceDescription: 'Serviço B' }} onClose={onClose} onSaveSuccess={onSaveSuccess} />);
    advanceAssistanceSteps(1);
    await act(async () => { resolve('ast-a'); }); expect(onClose).not.toHaveBeenCalled(); expect(onSaveSuccess).not.toHaveBeenCalled(); expect(screen.getByDisplayValue('Serviço B')).toBeInTheDocument();
    advanceAssistanceSteps(1);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Finalizar' })); });
    expect(vi.mocked(saveOrder).mock.calls[1][0]).toMatchObject({ id: 'ast-b', assistanceDescription: 'Serviço B' }); expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('substitui Buscar Endereço / CEP por CEP (opcional) e preenche o endereço ao informar 8 dígitos', async () => {
    vi.mocked(saveOrder).mockResolvedValue('ast-1');
    vi.mocked(getAddressByCep).mockResolvedValue({
      cep: '83401000',
      street: 'Rua Nova',
      neighborhood: 'Centro',
      city: 'Colombo',
      state: 'pr',
      service: 'open-cep',
    });
    const defaultNotices = { callBeforeDelivery: false, bringCardMachine: false, callOnArrival: false };
    const order = { id: 'ast-1', status: 'draft', items: [], assistanceDescription: 'Consertar sofá', shipping: { deliveryMethod: 'delivery', notices: defaultNotices, scheduling: { date: '', time: '', type: 'fixed' } }, customerData: { fullName: 'Cliente', phone: '', noPhone: true, fullAddress: { cep: '', street: 'Rua Antiga', number: '10', neighborhood: '', city: 'Curitiba', state: 'PR', coords: [-49, -25], placeId: 'old-place' } } } as any;
    render(<AssistanceOrderModal order={order} onClose={vi.fn()} onSaveSuccess={vi.fn()} />);

    expect(screen.queryByTestId('Buscar Endereço / CEP')).not.toBeInTheDocument();
    const cepInput = screen.getByLabelText('CEP (opcional)');
    await act(async () => {
      fireEvent.change(cepInput, { target: { value: '83401-000' } });
      fireEvent.blur(cepInput);
    });

    expect(getAddressByCep).toHaveBeenCalledTimes(1);
    expect(getAddressByCep).toHaveBeenCalledWith('83401000');
    expect(screen.getByTestId('Logradouro')).toHaveValue('Rua Nova');
    expect(screen.getByTestId('Bairro')).toHaveValue('Centro');
    expect(screen.getByTestId('Cidade')).toHaveValue('Colombo');

    advanceAssistanceSteps(2);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Finalizar' })); });
    const address = vi.mocked(saveOrder).mock.calls[0][0].customerData.fullAddress;
    expect(address.cep).toBe('83401-000');
    expect(address.street).toBe('Rua Nova');
    expect(address.neighborhood).toBe('Centro');
    expect(address.city).toBe('Colombo');
    expect(address.state).toBe('PR');
    expect(address.coords).toBeUndefined();
    expect(address.placeId).toBe('');
  });

  it('valida CEP incompleto ao sair do campo e ignora resposta obsoleta após alteração do CEP', async () => {
    let resolveFirst!: (value: any) => void;
    vi.mocked(getAddressByCep)
      .mockReturnValueOnce(new Promise((done) => { resolveFirst = done; }))
      .mockResolvedValueOnce({
        cep: '80000000',
        street: 'Rua Atual',
        neighborhood: 'Batel',
        city: 'Curitiba',
        state: 'PR',
        service: 'open-cep',
      });

    render(<AssistanceOrderModal onClose={vi.fn()} onSaveSuccess={vi.fn()} />);
    const cepInput = screen.getByLabelText('CEP (opcional)');

    await act(async () => {
      fireEvent.change(cepInput, { target: { value: '8000' } });
      fireEvent.blur(cepInput);
    });
    expect(getAddressByCep).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Informe um CEP com 8 dígitos.');

    await act(async () => {
      fireEvent.change(cepInput, { target: { value: '83401-000' } });
    });
    await act(async () => {
      fireEvent.change(cepInput, { target: { value: '80000-000' } });
    });
    await act(async () => {
      resolveFirst({
        cep: '83401000',
        street: 'Rua Obsoleta',
        neighborhood: 'Antigo',
        city: 'Colombo',
        state: 'PR',
        service: 'open-cep',
      });
    });

    expect(screen.getByTestId('Logradouro')).toHaveValue('Rua Atual');
    expect(screen.getByTestId('Bairro')).toHaveValue('Batel');
    expect(screen.getByTestId('Cidade')).toHaveValue('Curitiba');
  });

  it('renderiza o modal de nova assistência avulsa sem seção de vínculo de venda e com título correto', () => {
    render(
      <AssistanceOrderModal
        onClose={vi.fn()}
        onSaveSuccess={vi.fn()}
      />
    );

    // Cabeçalho deve ser Pedido de Assistência Avulso
    expect(screen.getByText('Pedido de Assistência Avulso')).toBeInTheDocument();

    // Não deve existir campo/seção de vincular venda
    expect(screen.queryByText('Vínculo com Venda')).not.toBeInTheDocument();
    expect(screen.queryByText('Pedido de Venda Vinculado')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Selecionar Pedido Original/i })).not.toBeInTheDocument();

    // Seção de cliente
    expect(screen.getByText('Dados do Cliente')).toBeInTheDocument();
    expect(screen.queryByText('Atendente Principal')).not.toBeInTheDocument();

    advanceAssistanceSteps(1);

    // Seção de atendente principal
    expect(screen.getByText('Atendente Principal')).toBeInTheDocument();

    // Seção de descrição e valores financeiros
    expect(screen.getByText('Detalhes da Assistência')).toBeInTheDocument();
    expect(screen.getByText(/Valor Cobrado do Serviço/i)).toBeInTheDocument();
    expect(screen.getByText(/Custo Interno da Assistência/i)).toBeInTheDocument();

    // O formulário não oferece mais inclusão de peças/materiais avulsos.
    expect(screen.queryByText('Peças e Materiais Utilizados')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adicionar Item/i })).not.toBeInTheDocument();

    advanceAssistanceSteps(1);
    expect(screen.getByTestId('agendamento-mock')).toBeInTheDocument();
    expect(screen.getByText('Avisos sobre a Assistência')).toBeInTheDocument();
    expect(screen.getByText('Ligar antes da entrega?')).toBeInTheDocument();
    expect(screen.getByText('Levar máquina de cartão?')).toBeInTheDocument();
    expect(screen.getByText('Ligar ao chegar?')).toBeInTheDocument();

    // Botões de ação
    expect(screen.getByRole('button', { name: /Cancelar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Finalizar' })).toBeInTheDocument();
  });

  it('salva avisos estruturados da assistência no mesmo formato da venda', async () => {
    vi.mocked(saveOrder).mockResolvedValue('ast-notices');
    const order = {
      id: 'ast-notices',
      status: 'draft',
      customerData: { fullName: 'Cliente', phone: '', noPhone: true },
      items: [],
      assistanceDescription: 'Ajustar porta',
    } as any;
    render(<AssistanceOrderModal order={order} onClose={vi.fn()} onSaveSuccess={vi.fn()} />);

    advanceAssistanceSteps(2);

    fireEvent.click(document.querySelector('input[name="appointment-assistance-callBeforeDelivery"][value="true"]')!);
    fireEvent.click(document.querySelector('input[name="appointment-assistance-bringCardMachine"][value="false"]')!);
    fireEvent.click(document.querySelector('input[name="appointment-assistance-callOnArrival"][value="true"]')!);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }));
    });

    expect(saveOrder).toHaveBeenCalledTimes(1);
    const savedPayload = vi.mocked(saveOrder).mock.calls[0][0];
    expect(savedPayload.shipping?.callBeforeDelivery).toBe(true);
    expect(savedPayload.shipping?.bringCardMachine).toBe(false);
    expect(savedPayload.shipping?.callOnArrival).toBe(true);
    expect(savedPayload.shipping?.notices).toMatchObject({
      callBeforeDelivery: true,
      bringCardMachine: false,
      callOnArrival: true,
    });
    expect(savedPayload.shipping?.notices?.instructions).toContain('Ligar antes da entrega');
    expect(savedPayload.shipping?.notices?.instructions).toContain('Ligar ao chegar');
  });

  it('permite fechar o modal clicando em Cancelar', () => {
    const onClose = vi.fn();
    render(
      <AssistanceOrderModal
        onClose={onClose}
        onSaveSuccess={vi.fn()}
      />
    );

    const cancelButton = screen.getByRole('button', { name: /Cancelar/i });
    fireEvent.click(cancelButton);

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('renderiza modal de assistência vinculada ao receber sourceOrder com card de venda vinculado e seleção de produtos', () => {
    const sourceOrder: Order = {
      id: 'sale-999',
      orderIndex: 10045,
      orderCode: '010045',
      orderType: 'sale',
      status: 'fulfilled',
      date: '2026-10-10',
      seller: 'Vendedora Ana',
      customerData: {
        id: 'cust-1',
        fullName: 'Carlos Eduardo',
        phone: '41988887777',
        noPhone: false,
        fullAddress: {
          cep: '80000-000',
          street: 'Rua das Flores',
          number: '123',
          neighborhood: 'Centro',
          city: 'Curitiba',
          state: 'PR',
        },
      },
      items: [
        {
          productId: 'prod-1',
          description: 'Sofá Retrátil 3 Lugares',
          quantity: 2,
          unitPrice: 2500,
          unitDiscount: 0,
          discountType: 'fixed',
          handlingType: 'Standard',
        },
      ],
      paymentsSummary: {
        totalOrderValue: 5000,
        totalPaymentsFee: 0,
        totalAmountPaid: 5000,
        amountRemaining: 0,
      },
    } as unknown as Order;

    render(
      <AssistanceOrderModal
        sourceOrder={sourceOrder}
        onClose={vi.fn()}
        onSaveSuccess={vi.fn()}
      />
    );

    // Cabeçalho deve ser Nova Assistência Vinculada com badge do pedido
    expect(screen.getByText('Nova Assistência Vinculada')).toBeInTheDocument();
    expect(screen.getByText(/Venda #010045/i)).toBeInTheDocument();

    // Card do Pedido Vinculado deve estar visível com informações da venda
    expect(screen.getByText('Pedido de Venda Vinculado')).toBeInTheDocument();
    expect(screen.getByText(/#010045 — Carlos Eduardo/i)).toBeInTheDocument();
    expect(screen.getByText(/Vendedor: Vendedora Ana/i)).toBeInTheDocument();

    // Itens da venda devem estar listados para seleção
    expect(screen.getByText('Sofá Retrátil 3 Lugares')).toBeInTheDocument();
    expect(screen.getByText(/Qtd na Venda: 2/i)).toBeInTheDocument();

    // Clicar no item para selecioná-lo
    const itemCard = screen.getByText('Sofá Retrátil 3 Lugares').closest('div[class*="rounded-2xl"]');
    expect(itemCard).not.toBeNull();
    if (itemCard) fireEvent.click(itemCard);

    // Deve exibir o seletor de quantidade
    expect(screen.getByRole('button', { name: /Aumentar quantidade/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Diminuir quantidade/i })).toBeInTheDocument();
  });

  it('renderiza modal de edição de assistência vinculada preservando dados', () => {
    const existingLinkedOrder: Order = {
      id: 'ast-1',
      orderCode: 'AST-01',
      orderType: 'assistance',
      status: 'scheduled',
      date: '2026-10-15',
      linkedOrderId: 'sale-888',
      seller: 'Vendedor João',
      customerData: {
        id: 'c-1',
        fullName: 'Cliente Com Vínculo',
        phone: '41999990000',
        noPhone: false,
        fullAddress: {
          cep: '80000-000',
          street: 'Rua Central',
          number: '50',
          neighborhood: 'Batel',
          city: 'Curitiba',
          state: 'PR',
        },
      },
      assistanceDescription: 'Ajuste de corrediça',
      items: [],
      assistanceItems: [
        {
          id: 'item-1',
          description: 'Armário Multiuso',
          quantity: 1,
          originalOrderId: 'sale-888',
        },
      ],
      paymentsSummary: {
        totalOrderValue: 0,
        totalPaymentsFee: 0,
        totalAmountPaid: 0,
        amountRemaining: 0,
      },
    } as unknown as Order;

    render(
      <AssistanceOrderModal
        order={existingLinkedOrder}
        onClose={vi.fn()}
        onSaveSuccess={vi.fn()}
      />
    );

    // Deve exibir o cabeçalho de edição vinculada
    expect(screen.getByText('Editar Assistência Vinculada')).toBeInTheDocument();
  });

  it('permite fechar o modal pressionando a tecla Escape quando não estiver ocupado', () => {
    const onClose = vi.fn();
    render(
      <AssistanceOrderModal
        onClose={onClose}
        onSaveSuccess={vi.fn()}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });
});


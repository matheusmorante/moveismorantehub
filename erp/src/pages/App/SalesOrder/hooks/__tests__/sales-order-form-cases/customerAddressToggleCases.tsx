import React from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type Order from '@/pages/types/order.type';
import { assertValidMutationScheduling } from '@/pages/utils/orderMutation/orderUpdateSchema';
import { useSalesOrderForm } from '../../form-flow/useSalesOrderForm';
import { OrderAppointments } from '../../../ShippingComponents/OrderAppointments';

type Owner = ReturnType<typeof useSalesOrderForm>;

export type SalesOrderFormCaseContext = {
  mocks: Record<string, any>;
  valid: () => Order;
  fill: (owner: Owner) => void;
  creationOptions: { idempotencyKey: unknown };
};

export function registerCustomerAddressToggleCases({
  mocks,
  valid,
  fill,
  creationOptions,
}: SalesOrderFormCaseContext) {
  const customerWithAddress = {
    id: 'cliente-com-endereco',
    fullName: 'Carlos Eduardo',
    phone: '41999998888',
    noPhone: false,
    noAddress: false,
    fullAddress: {
      street: 'Rua Marechal Deodoro',
      number: '500',
      neighborhood: 'Centro',
      city: 'Curitiba',
      cep: '80010-010',
      complement: '',
      observation: '',
    },
  };

  const customerWithoutAddress = {
    id: 'cliente-sem-endereco',
    fullName: 'Ana Beatriz',
    phone: '41988887777',
    noPhone: false,
    noAddress: true,
    fullAddress: {
      street: '',
      number: '',
      neighborhood: '',
      city: '',
      cep: '',
      complement: '',
      observation: '',
    },
  };

  it('liga automaticamente useCustomerAddress quando vincula cliente com endereço preenchido', () => {
    const { result } = renderHook(() => useSalesOrderForm());
    act(() => {
      result.current.actions.setCustomerData(customerWithAddress);
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);
  });

  it.each(['novo pedido', 'troca de cliente'])('salva o endereço do cliente no snapshot de entrega durante %s', async (scenario) => {
    const { result } = renderHook(() => useSalesOrderForm());
    act(() => {
      fill(result.current);
      result.current.actions.setShipping({
        ...valid().shipping,
        deliveryMethod: 'delivery',
        noAddress: true,
        useCustomerAddress: false,
      });
      if (scenario === 'troca de cliente') {
        result.current.actions.setCustomerData(customerWithoutAddress);
      }
      result.current.actions.setCustomerData(customerWithAddress);
    });

    expect(result.current.state.shipping.noAddress).toBe(false);
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);

    await act(async () => {
      await result.current.actions.handleSaveOrder();
    });

    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        customerData: expect.objectContaining({
          id: customerWithAddress.id,
          fullAddress: expect.objectContaining({ street: 'Rua Marechal Deodoro' }),
        }),
        shipping: expect.objectContaining({
          deliveryMethod: 'delivery',
          useCustomerAddress: true,
          noAddress: false,
        }),
      }),
      creationOptions
    );
  });

  it('desliga automaticamente useCustomerAddress quando vincula cliente com endereço "Não informar" (noAddress: true)', () => {
    const { result } = renderHook(() => useSalesOrderForm());
    act(() => {
      result.current.actions.setCustomerData(customerWithoutAddress);
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);
  });

  it('desliga automaticamente useCustomerAddress quando cliente tem flag legada fullAddress.noAddress: true', () => {
    const { result } = renderHook(() => useSalesOrderForm());
    act(() => {
      result.current.actions.setCustomerData({
        ...customerWithoutAddress,
        noAddress: false,
        fullAddress: {
          ...customerWithoutAddress.fullAddress,
          noAddress: true,
        } as any,
      });
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);
  });

  it('desliga automaticamente useCustomerAddress quando cliente não tem noAddress marcado mas todos os campos de endereço estão vazios', () => {
    const { result } = renderHook(() => useSalesOrderForm());
    act(() => {
      result.current.actions.setCustomerData({
        id: 'cliente-vazio',
        fullName: 'Cliente Vazio',
        phone: '41911112222',
        noPhone: false,
        noAddress: false,
        fullAddress: {
          street: '',
          number: '',
          neighborhood: '',
          city: '',
          cep: '',
          complement: '',
          observation: '',
        },
      });
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);
  });

  it('desliga automaticamente ao vincular Consumidor Final', () => {
    const { result } = renderHook(() => useSalesOrderForm());
    act(() => {
      result.current.actions.setCustomerData(customerWithAddress);
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);

    act(() => {
      result.current.actions.setCustomerData({
        fullName: 'Consumidor Final',
        phone: '',
        noPhone: true,
        noAddress: true,
        fullAddress: {
          street: '',
          number: '',
          neighborhood: '',
          city: '',
          cep: '',
          complement: '',
          observation: '',
        },
      });
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);
  });

  it('alterna automaticamente entre clientes com e sem endereço', () => {
    const { result } = renderHook(() => useSalesOrderForm());

    // 1. Vincula cliente com endereço -> Liga
    act(() => {
      result.current.actions.setCustomerData(customerWithAddress);
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);

    // 2. Troca para cliente sem endereço -> Desliga
    act(() => {
      result.current.actions.setCustomerData(customerWithoutAddress);
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);

    // 3. Volta para cliente com endereço -> Liga novamente
    act(() => {
      result.current.actions.setCustomerData(customerWithAddress);
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);
  });

  it('permite desligar manualmente e preserva o estado ao preencher outros campos da venda', () => {
    const { result } = renderHook(() => useSalesOrderForm());

    // Vincula cliente com endereço
    act(() => {
      result.current.actions.setCustomerData(customerWithAddress);
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);

    // Operador desliga manualmente o toggle
    act(() => {
      result.current.actions.setShipping((prev) => ({
        ...prev,
        useCustomerAddress: false,
      }));
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);

    // Operador preenche outros dados da venda
    act(() => {
      result.current.actions.setSeller('Vendedor Teste');
      result.current.actions.setObservation('Entrega em outro local');
      result.current.actions.setPayments([{ method: 'Pix', amount: 100, fee: 0, feeType: 'fixed', status: 'Pago' }]);
    });

    // O toggle manual do operador deve continuar desligado
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);
  });

  it('permite ligar manualmente mesmo com cliente sem endereço e preserva', () => {
    const { result } = renderHook(() => useSalesOrderForm());

    // Vincula cliente sem endereço
    act(() => {
      result.current.actions.setCustomerData(customerWithoutAddress);
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);

    // Operador liga manualmente o toggle
    act(() => {
      result.current.actions.setShipping((prev) => ({
        ...prev,
        useCustomerAddress: true,
      }));
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);

    // Operador atualiza vendedor
    act(() => {
      result.current.actions.setSeller('Outro Vendedor');
    });

    // O toggle manual do operador deve continuar ligado
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);
  });

  it('atualiza useCustomerAddress quando o cadastro do cliente vinculado é editado no modal', () => {
    const { result } = renderHook(() => useSalesOrderForm());

    // Vincula cliente com endereço
    act(() => {
      result.current.actions.setCustomerData(customerWithAddress);
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);

    // Cliente é editado via modal para marcar "Não Informar"
    act(() => {
      result.current.actions.setCustomerData((prev) => ({
        ...prev,
        noAddress: true,
      }));
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);

    // Cliente é editado novamente para desmarcar "Não Informar" e preencher endereço
    act(() => {
      result.current.actions.setCustomerData((prev) => ({
        ...prev,
        noAddress: false,
        fullAddress: {
          ...prev.fullAddress,
          street: 'Avenida Sete de Setembro',
          city: 'Curitiba',
        },
      }));
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);
  });

  it('preserva preferência explícita salva ao carregar pedido existente', () => {
    const { result } = renderHook(() => useSalesOrderForm());

    // Carrega pedido com useCustomerAddress explicitamente false
    act(() => {
      result.current.actions.loadOrderForEditing({
        ...valid(),
        customerData: customerWithAddress,
        shipping: {
          ...valid().shipping,
          useCustomerAddress: false,
        },
      });
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(false);

    // Carrega pedido com useCustomerAddress explicitamente true
    act(() => {
      result.current.actions.loadOrderForEditing({
        ...valid(),
        customerData: customerWithoutAddress,
        shipping: {
          ...valid().shipping,
          useCustomerAddress: true,
        },
      });
    });
    expect(result.current.state.shipping.useCustomerAddress).toBe(true);
  });

  it('mantém trava contra autosave mesmo após re-renderizações durante a submissão', async () => {
    vi.useFakeTimers();
    let finishSave!: (id: string) => void;
    mocks.save.mockImplementationOnce(() => new Promise((resolve) => { finishSave = resolve; }));

    const { result } = renderHook(() => useSalesOrderForm());
    act(() => { fill(result.current); });

    let pendingComplete!: Promise<unknown>;
    await act(async () => {
      pendingComplete = result.current.actions.handleCompleteOrder();
    });
    expect(result.current.state.isSaving).toBe(true);
    expect(mocks.save).toHaveBeenCalledTimes(1);

    // Simula alteração/re-renderização enquanto a submissão ainda aguarda resposta do banco
    act(() => { result.current.actions.setObservation('Editando durante envio'); });
    await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
    expect(mocks.save).toHaveBeenCalledTimes(1);

    await act(async () => {
      finishSave('pedido-finalizado');
      await pendingComplete;
    });
    expect(result.current.state.isSaving).toBe(false);
  });

  it('limpa itens removidos das operações anteriores para não marcar dados faltantes ao criar novo item e nova operação', async () => {
    const base = valid();
    const itemA = { ...base.items[0], orderItemId: 'item-a', description: 'Mesa', unitPrice: 100 };
    const itemB = { ...base.items[0], orderItemId: 'item-b', description: 'Cadeira', unitPrice: 50 };
    const itemC = { ...base.items[0], orderItemId: 'item-c', description: 'Sofá', unitPrice: 200 };
    const op1 = {
      id: 'principal',
      deliveryMethod: 'pickup' as const,
      itemIds: ['item-a', 'item-b'],
      itemQuantities: { 'item-a': 1, 'item-b': 1 },
      itemHandlings: {
        'item-a': { handlingType: 'Na caixa', assemblyResponsible: '' as const },
        'item-b': { handlingType: 'Na caixa', assemblyResponsible: '' as const },
      },
      scheduling: base.shipping.scheduling,
    };
    const existing = {
      ...base,
      id: 'venda-existente',
      orderIndex: 1201,
      items: [itemA, itemB],
      payments: [{ method: 'Dinheiro', status: 'Pago', amount: 300 }],
      shipping: {
        ...base.shipping,
        orderType: 'Na caixa',
        scheduling: { ...base.shipping.scheduling, appointments: [op1] },
      },
    };

    let formRef!: Owner;
    const FlowHarness = () => {
      const form = useSalesOrderForm();
      formRef = form;
      React.useEffect(() => { form.actions.loadOrderForEditing(existing); }, []);
      if (!form.state.currentOrderId) return null;
      return (
        <OrderAppointments
          shipping={form.state.shipping}
          setShipping={form.actions.setShipping}
          items={form.state.items}
          customerData={form.state.customerData}
          errors={form.state.errors}
          isNewSale={form.state.isNewSaleFlow}
          isSale
        />
      );
    };

    render(<FlowHarness />);
    expect(screen.queryByText('Falta preencher')).toBeNull();

    // 1. Tira item-b e cria novo item-c
    act(() => {
      formRef.actions.setItems([itemA, itemC]);
    });
    expect(formRef.state.shipping.scheduling.appointments?.[0].itemIds).toEqual(['item-a']);
    expect(formRef.state.shipping.scheduling.appointments?.[0].itemQuantities).toEqual({ 'item-a': 1 });
    expect(formRef.state.shipping.scheduling.appointments?.[0].itemHandlings).toEqual({
      'item-a': { handlingType: 'Na caixa', assemblyResponsible: '' },
    });

    // 2. Cria uma segunda operação vinculando o novo item-c
    act(() => {
      formRef.actions.setShipping((previous) => ({
        ...previous,
        scheduling: {
          ...previous.scheduling,
          appointments: [
            ...(previous.scheduling.appointments || []),
            {
              id: 'op-2',
              deliveryMethod: 'pickup',
              itemIds: ['item-c'],
              itemQuantities: { 'item-c': 1 },
              itemHandlings: { 'item-c': { handlingType: 'Na caixa', assemblyResponsible: '' } },
              scheduling: base.shipping.scheduling,
            },
          ],
        },
      }));
    });

    // 3. Nenhuma operação (especialmente a anterior) deve acusar "Falta preencher"
    expect(screen.queryByText('Falta preencher')).toBeNull();
    expect(screen.getAllByText('1 item').length).toBeGreaterThanOrEqual(2);

    // 4. A finalização deve concluir sem erro de item removido na operação anterior
    let completed: unknown;
    await act(async () => {
      completed = await formRef.actions.handleCompleteOrder();
    });
    expect(completed).toBeTruthy();
    expect(formRef.state.errors).toEqual({});
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        shipping: expect.objectContaining({
          scheduling: expect.objectContaining({
            appointments: [
              expect.objectContaining({ id: 'principal', itemIds: ['item-a'], itemQuantities: { 'item-a': 1 } }),
              expect.objectContaining({ id: 'op-2', itemIds: ['item-c'], itemQuantities: { 'item-c': 1 } }),
            ],
          }),
        }),
      }),
    );
  });

  it('recalcula distância, frete e rota das operações que usam endereço do cliente ao editar o cliente no formulário da venda', async () => {
    mocks.route.mockResolvedValueOnce({
      distanceKm: 7.5,
      durationMinutes: 16,
      destinationCoords: [-49.27, -25.42],
      routeGeoJSON: { type: 'LineString', coordinates: [[-49.2, -25.4], [-49.27, -25.42]] },
    });

    const { result } = renderHook(() => useSalesOrderForm());
    act(() => {
      result.current.actions.loadOrderForEditing({
        ...valid(),
        customerData: customerWithAddress,
        shipping: {
          ...valid().shipping,
          deliveryMethod: 'delivery',
          noAddress: false,
          useCustomerAddress: true,
          value: 80,
          distance: 12,
          destinationCoords: [-25.4, -49.2],
          scheduling: {
            date: '2026-11-18',
            time: '09:00',
            startTime: '09:00',
            type: 'fixed',
            appointments: [
              {
                id: 'op-cliente',
                deliveryMethod: 'delivery',
                itemIds: ['item-1'],
                useCustomerAddress: true,
                distance: 12,
                freightValue: 30,
                destinationCoords: [-25.4, -49.2],
                scheduling: { date: '2026-11-18', time: '09:00', startTime: '09:00', type: 'fixed' },
              },
              {
                id: 'op-outro',
                deliveryMethod: 'delivery',
                itemIds: ['item-2'],
                useCustomerAddress: false,
                deliveryAddress: {
                  street: 'Rua Alternativa',
                  number: '50',
                  neighborhood: 'Batel',
                  city: 'Curitiba',
                  cep: '80000-000',
                  complement: '',
                  observation: '',
                },
                distance: 5,
                freightValue: 50,
                destinationCoords: [-25.5, -49.3],
                scheduling: { date: '2026-11-18', time: '10:00', startTime: '10:00', type: 'fixed' },
              },
            ],
          },
        },
      });
    });

    act(() => {
      result.current.actions.setCustomerData({
        ...customerWithAddress,
        fullAddress: {
          ...customerWithAddress.fullAddress,
          street: 'Rua Atualizada no Modal',
          number: '999',
        },
      });
    });

    await waitFor(() => {
      expect(mocks.route).toHaveBeenCalledWith(
        expect.objectContaining({ street: 'Rua Atualizada no Modal', number: '999' }),
        expect.any(Function),
      );
      const appointments = result.current.state.shipping.scheduling.appointments!;
      expect(appointments[0]).toMatchObject({
        distance: 7.5,
        freightValue: 75,
        durationMinutes: 16,
        destinationCoords: [-49.27, -25.42],
      });
      expect(appointments[1]).toMatchObject({
        distance: 5,
        freightValue: 50,
        destinationCoords: [-25.5, -49.3],
      });
      expect(result.current.state.shipping.value).toBe(125);
    });
  });

  it('refreshCustomerData busca o cliente atualizado sem cache e limpa rotas antigas quando o endereço mudou', async () => {
    mocks.fetchPersonById.mockResolvedValueOnce({
      ...customerWithAddress,
      active: true,
      deleted: false,
      fullAddress: {
        ...customerWithAddress.fullAddress,
        street: 'Avenida Nova do Banco',
        number: '321',
      },
    });

    const { result } = renderHook(() => useSalesOrderForm());
    act(() => {
      result.current.actions.loadOrderForEditing({
        ...valid(),
        customerData: customerWithAddress,
        shipping: {
          ...valid().shipping,
          deliveryMethod: 'delivery',
          noAddress: false,
          useCustomerAddress: true,
          scheduling: {
            date: '2026-11-18',
            time: '09:00',
            startTime: '09:00',
            type: 'fixed',
            appointments: [
              {
                id: 'op-cliente',
                deliveryMethod: 'delivery',
                itemIds: ['item-1'],
                useCustomerAddress: true,
                distance: 12,
                freightValue: 30,
                destinationCoords: [-25.4, -49.2],
                scheduling: { date: '2026-11-18', time: '09:00', startTime: '09:00', type: 'fixed' },
              },
            ],
          },
        },
      });
    });

    let refreshed: any;
    await act(async () => {
      refreshed = await result.current.actions.refreshCustomerData();
    });

    expect(mocks.fetchPersonById).toHaveBeenCalledWith(customerWithAddress.id, { bypassCache: true });
    expect(refreshed?.fullAddress.street).toBe('Avenida Nova do Banco');
    expect(result.current.state.customerData.fullAddress.street).toBe('Avenida Nova do Banco');
    expect(result.current.state.shipping.scheduling.appointments?.[0].distance).toBeUndefined();
    expect(result.current.state.shipping.scheduling.appointments?.[0].destinationCoords).toBeUndefined();
  });
}

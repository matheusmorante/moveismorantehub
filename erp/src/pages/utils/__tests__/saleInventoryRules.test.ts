import { describe, expect, it } from 'vitest';
import type Order from '../../types/order.type';
import {
  canCreateSaleExitForItem,
  canMaintainSaleStock,
  hasTemporarySaleItem,
  isPartialSaleStockMovement,
  isStockEligibleSaleItem,
  isUnregisteredConventionalSaleItem,
  isTemporarySaleItemReconciliation,
  removeNonStockItemLinks,
  getSaleInventoryDate,
  shouldProcessSaleStock,
} from '../sales/saleInventoryRules';

const sale = (status: string, item: any): Order =>
  ({ orderType: 'sale', status, items: [item] }) as Order;

describe('regras de estoque de pedido de venda', () => {
  it('limita o vínculo pendente a produtos convencionais sem cadastro', () => {
    const base = { description: 'Produto', quantity: 1, unitPrice: 1, unitDiscount: 0, discountType: 'fixed' as const, handlingType: '' };
    expect(isUnregisteredConventionalSaleItem({ ...base, condition: 'novo' })).toBe(true);
    expect(isUnregisteredConventionalSaleItem({ ...base, productId: 'produto', isTemporaryProduct: true })).toBe(true);
    expect(isUnregisteredConventionalSaleItem({ ...base, productId: 'produto' })).toBe(false);
    expect(isUnregisteredConventionalSaleItem({ ...base, itemType: 'service' })).toBe(false);
    expect(isUnregisteredConventionalSaleItem({ ...base, condition: 'usado' })).toBe(false);
    expect(isUnregisteredConventionalSaleItem({ ...base, condition: 'salvado' })).toBe(false);
  });

  it('mantém estoque somente para venda agendada ou atendida', () => {
    expect(canMaintainSaleStock(sale('draft', {}))).toBe(false);
    expect(canMaintainSaleStock({ orderType: 'budget', status: 'quoted' } as Order)).toBe(false);
    expect(canMaintainSaleStock(sale('scheduled', {}))).toBe(true);
    expect(canMaintainSaleStock(sale('fulfilled', {}))).toBe(true);
    expect(canMaintainSaleStock(sale('cancelled', {}))).toBe(false);
  });

  it('não considera item temporário como produto apto a movimentar', () => {
    const temporary = {
      description: 'TESTE_ERP_temporário',
      quantity: 1,
      unitPrice: 1,
      unitDiscount: 0,
      discountType: 'fixed' as const,
      handlingType: '',
      isTemporaryProduct: true,
    };
    const linked = { ...temporary, productId: 'produto-de-teste', isTemporaryProduct: false };

    expect(hasTemporarySaleItem(sale('scheduled', temporary))).toBe(true);
    expect(isTemporarySaleItemReconciliation(temporary, linked)).toBe(true);
    expect(hasTemporarySaleItem(sale('scheduled', linked))).toBe(false);
    expect(canCreateSaleExitForItem(sale('scheduled', temporary), temporary, false)).toBe(false);
    expect(canCreateSaleExitForItem(sale('scheduled', linked), linked, false)).toBe(true);
    expect(canCreateSaleExitForItem(sale('scheduled', linked), linked, true)).toBe(false);
  });

  it('movimenta apenas itens normais e remove vínculos legados de salvados e usados', () => {
    const base = {
      description: 'Produto',
      quantity: 1,
      unitPrice: 100,
      unitDiscount: 0,
      discountType: 'fixed' as const,
      handlingType: '',
      isTemporaryProduct: false,
    };
    const normal = { ...base, productId: 'normal', condition: 'novo' as const };
    const salvado = {
      ...base,
      productId: 'salvado',
      variationId: 'variacao-s',
      condition: 'salvado' as const,
    };
    const usado = {
      ...base,
      productId: 'usado',
      variationId: 'variacao-u',
      condition: 'usado' as const,
    };

    for (const status of ['scheduled', 'fulfilled']) {
      const order = { orderType: 'sale', status, items: [normal, salvado, usado] } as Order;
      const sanitized = removeNonStockItemLinks(order);
      expect(sanitized.items?.[0].productId).toBe('normal');
      expect(sanitized.items?.slice(1)).toEqual([
        expect.objectContaining({
          condition: 'salvado',
          productId: undefined,
          variationId: undefined,
          isTemporaryProduct: true,
        }),
        expect.objectContaining({
          condition: 'usado',
          productId: undefined,
          variationId: undefined,
          isTemporaryProduct: true,
        }),
      ]);
      expect(removeNonStockItemLinks(sanitized)).toBe(sanitized);
      expect(canCreateSaleExitForItem(order, normal, false)).toBe(true);
      expect(canCreateSaleExitForItem(order, salvado, false)).toBe(false);
      expect(canCreateSaleExitForItem(order, usado, false)).toBe(false);
      expect(isStockEligibleSaleItem(salvado)).toBe(false);
      expect(isStockEligibleSaleItem(usado)).toBe(false);
    }
  });

  it('define a data da movimentação de saída com base na data de cadastro do pedido', () => {
    const saleWithDate = {
      orderType: 'sale',
      status: 'scheduled',
      date: '2026-09-08T14:30:00.000Z',
    } as any;
    expect(getSaleInventoryDate(saleWithDate)).toBe('2026-09-08T14:30:00.000Z');

    const fakeNow = new Date('2026-09-10T12:00:00.000Z');
    const saleWithoutDate = { orderType: 'sale', status: 'scheduled' } as any;
    expect(getSaleInventoryDate(saleWithoutDate, false, fakeNow)).toBe('2026-09-10T12:00:00.000Z');
  });

  it('não processa a mesma saída duas vezes depois que o pedido foi marcado', () => {
    const pending = sale('scheduled', {});
    const processed = { ...pending, stockProcessed: true };

    expect(shouldProcessSaleStock(pending, ['scheduled'])).toBe(true);
    expect(shouldProcessSaleStock(processed, ['scheduled'])).toBe(false);
    expect(shouldProcessSaleStock(processed, ['scheduled'], true)).toBe(true);
  });

  it('identifica corretamente quando apenas alguns itens tiveram movimentação de saída gerada', () => {
    const itemReal1 = {
      productId: 'prod-1',
      isTemporaryProduct: false,
      quantity: 1,
      unitPrice: 100,
    };
    const itemReal2 = {
      productId: 'prod-2',
      isTemporaryProduct: false,
      quantity: 2,
      unitPrice: 50,
    };
    const itemTemp = {
      description: 'Item sem cadastro',
      isTemporaryProduct: true,
      quantity: 1,
      unitPrice: 30,
    };

    // Pedido com 2 itens reais que gerou saída para todos: NÃO é parcial (saída completa)
    const orderCompleto: Order = {
      orderType: 'sale',
      status: 'scheduled',
      stockProcessed: true,
      items: [itemReal1, itemReal2],
    } as Order;
    expect(isPartialSaleStockMovement(orderCompleto)).toBe(false);

    // Pedido misto com item real e item temporário com saída gerada: É PARCIAL
    const orderMisto: Order = {
      orderType: 'sale',
      status: 'scheduled',
      stockProcessed: true,
      isPartialStockProcessed: true,
      items: [itemReal1, itemTemp],
    } as Order;
    expect(isPartialSaleStockMovement(orderMisto)).toBe(true);

    // Pedido com 2 itens reais, mas apenas 1 no movedProductIds do banco: É PARCIAL
    expect(isPartialSaleStockMovement(orderCompleto, new Set(['prod-1']))).toBe(true);

    // Pedido que antes tinha isPartialStockProcessed=true no banco, mas agora todos os itens são reais e movimentados: NÃO é parcial
    const orderAntesParcialAgoraCompleto: Order = {
      orderType: 'sale',
      status: 'scheduled',
      stockProcessed: true,
      isPartialStockProcessed: true, // flag antigo defasado
      items: [itemReal1, itemReal2],
    } as Order;
    expect(
      isPartialSaleStockMovement(orderAntesParcialAgoraCompleto, new Set(['prod-1', 'prod-2']))
    ).toBe(false);
    // Sem IDs de movimentação consultados, o estado persistido continua sendo a evidência disponível.
    expect(isPartialSaleStockMovement(orderAntesParcialAgoraCompleto)).toBe(true);

    // Pedido sem saída processada: NÃO é parcial
    const orderSemSaida: Order = {
      orderType: 'sale',
      status: 'scheduled',
      stockProcessed: false,
      items: [itemReal1, itemTemp],
    } as Order;
    expect(isPartialSaleStockMovement(orderSemSaida)).toBe(false);

    // Pedido cancelado: NÃO é parcial
    const orderCancelado: Order = {
      orderType: 'sale',
      status: 'cancelled',
      stockProcessed: true,
      stockReversed: true,
      items: [itemReal1, itemTemp],
    } as Order;
    expect(isPartialSaleStockMovement(orderCancelado)).toBe(false);

    // Devolução parcial do pedido original, com toda a entrada dessa devolução processada.
    const devolucaoParcial: Order = {
      orderType: 'return',
      status: 'fulfilled',
      returnStockProcessed: true,
      returnKind: 'partial',
      items: [itemReal1],
    } as Order;
    expect(isPartialSaleStockMovement(devolucaoParcial, new Set(['prod-1']))).toBe(false);

    // Duas linhas de devolução, mas entrada confirmada para somente uma delas: movimento parcial.
    const devolucaoComEntradaParcial = {
      ...devolucaoParcial,
      items: [itemReal1, itemReal2],
    } as Order;
    expect(
      isPartialSaleStockMovement(devolucaoComEntradaParcial, new Set(['prod-1']))
    ).toBe(true);
  });
});

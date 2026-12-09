// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../utils/orderEditPayload', () => ({
  buildUpdatedOrder: ({ formState }: any) => formState.currentOrder,
}));

import { useOrderEditActions } from './useOrderEditActions';

const item = { productId: 'product-a', variationId: 'variation-a', quantity: 2, unitPrice: 10 };
const existing = { id: 'order-1', status: 'scheduled', items: [item] } as any;

function setup(items: any[], previousItems: any[] = [item], status = 'scheduled') {
  const saveWithFiscalAudit = vi.fn(async () => 'order-1');
  const setPendingUpdate = vi.fn();
  const effectiveOrder = { ...existing, status, items: previousItems };
  const formState = { currentOrder: { ...effectiveOrder, items }, items, currentStep: 1 } as any;
  const formActions = { validateOrder: () => ({}), setErrors: vi.fn(), jumpToStep: vi.fn() } as any;
  const hook = renderHook(() => useOrderEditActions({
    effectiveOrder, formState, formActions, saveWithFiscalAudit,
    setPendingUpdate, onSaveSuccess: vi.fn(), onClose: vi.fn(),
  }));
  return { ...hook, saveWithFiscalAudit, setPendingUpdate };
}

describe('salvar edição de venda com estoque já movimentado', () => {
  it.each(['scheduled', 'fulfilled'])('vincula o produto de uma linha temporária sem confirmação em venda %s', async (status) => {
    const temporary = { orderItemId: 'line-1', description: 'Mesa', quantity: 2, isTemporaryProduct: true };
    const linked = { ...temporary, productId: 'product-a', variationId: 'variation-a', isTemporaryProduct: false };
    const test = setup([linked], [temporary], status);
    await act(async () => { await test.result.current.handleUpdate(); });
    expect(test.setPendingUpdate).not.toHaveBeenCalled();
    expect(test.saveWithFiscalAudit).toHaveBeenCalledOnce();
  });

  it('não trata duas linhas com identificadores diferentes como o mesmo item', async () => {
    const temporary = { orderItemId: 'line-old', description: 'Mesa', quantity: 2, isTemporaryProduct: true };
    const linked = { ...temporary, orderItemId: 'line-new', productId: 'product-a', isTemporaryProduct: false };
    const test = setup([linked], [temporary]);
    await act(async () => { await test.result.current.handleUpdate(); });
    expect(test.setPendingUpdate).toHaveBeenCalledOnce();
    expect(test.saveWithFiscalAudit).not.toHaveBeenCalled();
  });

  it('ainda confirma alterações em outro item da mesma venda', async () => {
    const temporary = { orderItemId: 'line-1', description: 'Mesa', quantity: 2, isTemporaryProduct: true };
    const linked = { ...temporary, productId: 'product-a', variationId: 'variation-a', isTemporaryProduct: false };
    const existingItem = { ...item, orderItemId: 'line-2' };
    const test = setup([linked, { ...existingItem, quantity: 3 }], [temporary, existingItem]);
    await act(async () => { await test.result.current.handleUpdate(); });
    expect(test.setPendingUpdate).toHaveBeenCalledOnce();
    expect(test.saveWithFiscalAudit).not.toHaveBeenCalled();
  });

  it('salva mudança somente de preço sem solicitar confirmação de estoque', async () => {
    const test = setup([{ ...item, unitPrice: 15 }]);
    expect(test.saveWithFiscalAudit).not.toHaveBeenCalled();
    await act(async () => { await test.result.current.handleUpdate(); });
    expect(test.setPendingUpdate).not.toHaveBeenCalled();
    expect(test.saveWithFiscalAudit).toHaveBeenCalledOnce();
  });

  it.each([
    ['acrescentar unidades', [{ ...item, quantity: 5 }]],
    ['reduzir unidades', [{ ...item, quantity: 1 }]],
    ['trocar o produto', [{ ...item, productId: 'product-b', variationId: 'variation-b' }]],
    ['acrescentar item', [item, { ...item, productId: 'product-b' }]],
  ])('%s exige confirmação antes de salvar', async (_name, items) => {
    const test = setup(items);
    await act(async () => { await test.result.current.handleUpdate(); });
    expect(test.setPendingUpdate).toHaveBeenCalledOnce();
    expect(test.saveWithFiscalAudit).not.toHaveBeenCalled();
  });
});

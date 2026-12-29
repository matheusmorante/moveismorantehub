// @vitest-environment happy-dom
import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Order from '@/pages/types/order.type';
import { assertValidMutationScheduling } from '@/pages/utils/orderMutation/orderUpdateSchema';
const mocks = vi.hoisted(() => ({ save: vi.fn(), update: vi.fn(), ensure: vi.fn(), generate: vi.fn(), route: vi.fn(), fetchPersonById: vi.fn(), error: vi.fn(), success: vi.fn(), warn: vi.fn() }));
vi.mock('@/pages/utils/orderHistoryService', async () => ({
  saveOrder: mocks.save,
  updateOrder: mocks.update,
  ...await import('@/pages/utils/orderSchedulingStatus'),
}));
vi.mock('@/pages/utils/settingsService', () => ({ getSettings: () => ({ requiredFields: {} }) }));
vi.mock('react-toastify', () => ({ toast: { error: mocks.error, success: mocks.success, warn: mocks.warn } }));
vi.mock('@/pages/utils/personService', () => ({ fetchPersonById: mocks.fetchPersonById }));
vi.mock('@/pages/utils/maps', () => ({ autoCalculateRouteDistance: mocks.route }));
vi.mock('@/pages/utils/shippingPricing', () => ({ calculateFreightByDistance: (distance: number) => distance * 10 }));
vi.mock('../items-pricing/useOrderProductSelection', () => ({ useOrderProductSelection: () => ({ handleSelectProduct: vi.fn(), handleItemChange: vi.fn() }) }));
vi.mock('../../ShippingComponents/Agendamento', () => ({ default: () => null }));
vi.mock('../../ShippingComponents/AppointmentHandling', () => ({ AppointmentHandling: () => null }));
vi.mock('@/pages/utils/orderCode', () => ({ getOrderIndex: (order: any) => order?.orderIndex || null }));
vi.mock('../drafts/useOrderCodeGenerator', () => ({ useOrderCodeGenerator: (_id: unknown, latest: any) => {
  const [orderIndex, setOrderIndex] = React.useState<number | null>(1201);
  return { orderIndex, setOrderIndex, isGeneratingCode: false, generateCodeForCopyOrNew: mocks.generate,
    ensureOrderCode: async () => { const code = await mocks.ensure(); if (code) latest.current.orderIndex = code; return code; },
  };
} }));
import { useSalesOrderForm } from '../form-flow/useSalesOrderForm';
import { OrderAppointments } from '../../ShippingComponents/OrderAppointments';

const valid = () => ({
  orderType: 'sale', status: 'draft', date: '2026-10-15T12:00:00.000Z', seller: 'Atendente',
  customerData: { fullName: 'Cliente', phone: '', noPhone: true, fullAddress: { street: '', cep: '' } },
  items: [{ productId: 'produto', description: 'Mesa', quantity: 1, unitPrice: 100, handlingType: 'Na caixa', condition: 'novo', fiscalSnapshot: { historical: true } }],
  payments: [{ method: 'Dinheiro', status: 'Pago', amount: 100 }],
  shipping: { value: 0, deliveryMethod: 'pickup', noAddress: true, scheduling: { date: '', notInformed: true, immediatePickup: true } },
  observation: 'Observação preservada',
} as unknown as Order);
type Owner = ReturnType<typeof useSalesOrderForm>;
const creationOptions = { idempotencyKey: expect.any(String) };
const fill = (owner: Owner) => {
  const order = valid();
  owner.actions.setItems(order.items); owner.actions.setCustomerData(order.customerData);
  owner.actions.setShipping(order.shipping); owner.actions.setPayments(order.payments); owner.actions.setSeller(order.seller);
  owner.actions.setSellerId('atendente-id'); owner.actions.setObservation(order.observation!);
};
beforeEach(() => { vi.clearAllMocks(); mocks.save.mockResolvedValue('pedido-id'); mocks.ensure.mockResolvedValue(1201); mocks.generate.mockResolvedValue(1202); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

import { registerDraftLifecycleCases } from './sales-order-form-cases/draftLifecycleCases';
import { registerAutosaveAndRecoveryCases } from './sales-order-form-cases/autosaveAndRecoveryCases';
import { registerCustomerAddressToggleCases } from './sales-order-form-cases/customerAddressToggleCases';

describe('proprietário do pedido, rascunho e finalização', () => {
  const ctx = { mocks, valid, fill, creationOptions };
  registerDraftLifecycleCases(ctx);
  registerAutosaveAndRecoveryCases(ctx);
});

describe('vinculação de cliente e toggle de usar mesmo endereço (useCustomerAddress)', () => {
  registerCustomerAddressToggleCases({ mocks, valid, fill, creationOptions });
});

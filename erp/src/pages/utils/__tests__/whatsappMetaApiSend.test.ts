import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isSamePhoneNumber } from '../whatsapp/whatsapp';
import { clearRecentSendTimestamps } from '../whatsapp/metaDirectSend';
import type Order from '../../types/order.type';
import { registerMetaSendValidationAndFallbackCases } from './whatsapp-meta-api-cases/metaSendValidationAndFallbackCases';
import { registerMetaTemplateParamsAndProtectionCases } from './whatsapp-meta-api-cases/metaTemplateParamsAndProtectionCases';

vi.mock('../settingsService', () => ({
  getSettings: vi.fn(),
}));

vi.mock('../whatsapp/whatsappGraphService', () => ({
  whatsappGraphService: {
    sendTemplateMessage: vi.fn(),
    sendTextMessage: vi.fn(),
  },
}));

vi.mock('react-toastify', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

describe('sendDirectCustomerOrderViaMetaApi', () => {
  const baseOrder = {
    id: 'ord-meta-1',
    customerData: {
      fullName: 'Consumidor Teste',
      phone: '41999998888',
      fullAddress: {
        street: 'Rua das Flores',
        number: '123',
        neighborhood: 'Centro',
        city: 'Curitiba',
        state: 'PR',
      },
    },
    shipping: {
      deliveryMethod: 'delivery',
      scheduling: {
        date: '2026-10-25',
        type: 'fixed',
        time: '10:00',
      },
    },
    items: [
      {
        id: 'item-1',
        description: 'Mesa de Jantar',
        quantity: 1,
        unitPrice: 1500,
      },
    ],
    paymentsSummary: {
      totalOrderValue: 1500,
    },
  } as unknown as Order;

  beforeEach(() => {
    vi.clearAllMocks();
    clearRecentSendTimestamps();
  });
  registerMetaSendValidationAndFallbackCases(baseOrder);
  registerMetaTemplateParamsAndProtectionCases(baseOrder);
});

describe('isSamePhoneNumber', () => {
  it('identifica corretamente números iguais em diferentes formatos e variações de nono dígito', () => {
    expect(isSamePhoneNumber('(41) 99749-3547', '(41) 99749-3547')).toBe(true);
    expect(isSamePhoneNumber('(41) 99749-3547', '5541997493547')).toBe(true);
    expect(isSamePhoneNumber('(41) 99749-3547', '+55 41 9749-3547')).toBe(true);
    expect(isSamePhoneNumber('(41) 99749-3547', '4197493547')).toBe(true);
    expect(isSamePhoneNumber('(41) 99749-3547', '(41) 98888-7777')).toBe(false);
    expect(isSamePhoneNumber('(41) 99749-3547', '(42) 99749-3547')).toBe(false);
    expect(isSamePhoneNumber(null, '(41) 99749-3547')).toBe(false);
  });
});

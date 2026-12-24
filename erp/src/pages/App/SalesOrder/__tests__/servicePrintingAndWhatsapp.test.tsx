// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import Order from '@/pages/types/order.type';
import { buildSalesOrderHtml, buildReceiptHtml } from '@/pages/utils/printing/printHtmlBuilder';
import { OrderPrintDocument } from '@/pages/OrderPage/OrderPrintDocument';
import { buildDeliveryMessage, buildCustomerOrderMessage, buildAssistanceServiceOrderMessage } from '@/pages/utils/whatsapp/whatsappTemplates';
import { getSettings } from '@/pages/utils/settingsService';
import { buildAssistanceOsHtml } from '@/pages/App/SalesOrder/OrderActions/printers/printAssistanceOs';
import { buildOrderMetaTemplateParams } from '@/pages/utils/whatsapp/metaOrderParams';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { CustomerSection } from '@/pages/App/DeliverySchedule/OrderDetailsModalComponents/CustomerSection';

vi.mock('@/pages/utils/supabaseConfig', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: null, error: null }),
          order: () => ({ limit: async () => ({ data: [], error: null }) }),
        }),
        order: () => ({ limit: async () => ({ data: [], error: null }) }),
      }),
      insert: async () => ({ data: null, error: null }),
      update: () => ({ eq: async () => ({ data: null, error: null }) }),
    }),
  },
}));

vi.mock('@/pages/utils/settingsService', () => ({
  getSettings: vi.fn(() => ({
    deliveryHandlingOptions: [{ label: 'Entrega Padrão' }],
    pickupHandlingOptions: [{ label: 'Retirada na Loja' }],
    whatsappTemplates: {
      deliveryInfo:
        'Pedido para {{customerName}}\nEndereço: {{address}}\n\n📍🗺️ *Google Maps Rota:*\n{{routeUrl}}\n\nItens:\n{{items}}\nTotal: {{totalValue}}',
      orderConfirmation:
        'Olá {{customerName}}, seu pedido foi confirmado!\n{{items}}\nTotal: {{totalValue}}',
    },
  })),
}));

describe('Serviços como itens normais no Recibo, Pedido Impresso e WhatsApp', () => {
  const mockOrder: Order = {
    id: 'ord-123',
    orderNumber: 1001,
    date: '2026-09-25T19:00:00.000Z',
    status: 'pending',
    orderType: 'sale',
    customerData: {
      fullName: 'Carlos Alberto',
      phone: '41999998888',
      fullAddress: {
        street: 'Rua das Flores',
        number: '123',
        neighborhood: 'Centro',
        city: 'Curitiba',
      },
    },
    items: [
      {
        description: 'Guarda-Roupa Casal 6 Portas',
        quantity: 1,
        unitPrice: 1200,
        unitDiscount: 0,
        discountType: 'fixed',
        handlingType: 'Entrega Padrão',
        itemType: 'product',
      },
      {
        description: 'Serviço de Montagem e Fixação',
        quantity: 1,
        unitPrice: 150,
        unitDiscount: 0,
        discountType: 'fixed',
        handlingType: '',
        itemType: 'service',
      },
    ],
    itemsSummary: {
      totalQuantity: 2,
      itemsSubtotal: 1350,
      totalFixedDiscount: 0,
      itemsTotalValue: 1350,
      totalItemsCost: 700,
    },
    shipping: {
      deliveryMethod: 'delivery',
      value: 50,
      scheduling: {
        date: '2026-09-26',
      },
    },
    payments: [
      {
        method: 'PIX',
        value: 1400,
        status: 'paid',
      },
    ],
    paymentsSummary: {
      totalOrderValue: 1400,
      totalAmountPaid: 1400,
      amountRemaining: 0,
      change: 0,
      totalPaymentsFee: 0,
    },
    seller: 'Matheus',
  };

  it('deve incluir o serviço na tabela de itens do Pedido de Venda impresso', () => {
    const html = buildSalesOrderHtml(mockOrder);
    expect(html).toContain('Guarda-Roupa Casal 6 Portas');
    expect(html).toContain('Serviço de Montagem e Fixação');
    expect(html).toContain('DESC. PRODUTO/SERVIÇO');
  });

  it('deve incluir o serviço na tabela de itens do Recibo impresso', () => {
    const html = buildReceiptHtml(mockOrder);
    expect(html).toContain('Guarda-Roupa Casal 6 Portas');
    expect(html).toContain('Serviço de Montagem e Fixação');
  });

  it('agrupa os números próprios e identifica terceiros nos detalhes do pedido', () => {
    const fullAddress = { ...mockOrder.customerData.fullAddress, phoneContactName: 'Ana de Exemplo' };
    const html = renderToStaticMarkup(createElement(CustomerSection, {
      ...mockOrder.customerData,
      phone: '(41) 90000-0001',
      fullAddress,
      additionalContacts: [
        { type: 'own', name: '', phone: '(41) 90000-0002' },
        { name: '', phone: '(41) 90000-0003' },
        { name: 'Bruno de Exemplo', phone: '(41) 90000-0004' },
      ],
    }));
    const document = new DOMParser().parseFromString(html, 'text/html');
    const label = (text: string) =>
      Array.from(document.querySelectorAll('span, p')).find((element) => element.textContent === text);
    const ownPhones = label('(41) 90000-0002, (41) 90000-0003');
    expect(ownPhones).toBeDefined();
    expect(label('Carlos Alberto')?.parentElement?.contains(ownPhones!)).toBe(true);
    expect(label('Ana de Exemplo')?.parentElement?.textContent).toContain('(41) 90000-0001');
    expect(label('Bruno de Exemplo')?.parentElement?.textContent).toContain('(41) 90000-0004');
  });

  it('exibe todos os números de contato com nome do terceiro entre parênteses no recibo, papel da entrega e mensagens da venda', () => {
    const fullAddress = { ...mockOrder.customerData.fullAddress, phoneContactName: 'Ana de Exemplo' };
    const orderWithContacts: Order = {
      ...mockOrder,
      customerData: {
        ...mockOrder.customerData,
        phone: '(41) 90000-0001',
        fullAddress,
        additionalContacts: [
          { type: 'own', name: '', phone: '(41) 90000-0002' },
          { name: '', phone: '(41) 90000-0003' },
          { type: 'third_party', name: 'Bruno de Exemplo', phone: '(41) 90000-0004' },
        ],
      },
      shipping: {
        ...mockOrder.shipping,
        useCustomerAddress: false,
        deliveryAddress: { ...mockOrder.customerData.fullAddress, street: 'Rua da Entrega' },
      },
    };
    const expectedContacts =
      '(41) 90000-0001 (Ana de Exemplo), (41) 90000-0002, (41) 90000-0003, (41) 90000-0004 (Bruno de Exemplo)';

    for (const html of [
      buildReceiptHtml(orderWithContacts),
      buildSalesOrderHtml(orderWithContacts),
      renderToStaticMarkup(createElement(OrderPrintDocument, { order: orderWithContacts, isOperationInfo: true })),
    ]) {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const contactsNode = Array.from(doc.querySelectorAll('span')).find(
        (element) => element.textContent === expectedContacts,
      );
      expect(contactsNode).toBeDefined();
    }

    const deliveryWithoutPhoneTag = buildDeliveryMessage(orderWithContacts);
    expect(deliveryWithoutPhoneTag).toContain(`📞 *Contato:* ${expectedContacts}`);

    const customerWithoutPhoneTag = buildCustomerOrderMessage(orderWithContacts);
    expect(customerWithoutPhoneTag).toContain(`*Contatos:* ${expectedContacts}`);

    vi.mocked(getSettings).mockReturnValueOnce({
      deliveryHandlingOptions: [{ label: 'Entrega Padrão' }],
      pickupHandlingOptions: [{ label: 'Retirada na Loja' }],
      whatsappTemplates: {
        deliveryInfo:
          '*Nova venda para {{customerName}}*\n\n{{operations}}\n\n📞 *Contato:*\n{{phone}}\n{{additionalContacts}}\n\nTotal: {{totalValue}}',
      },
    } as any);
    const deliveryWithPhoneAndAdditionalTags = buildDeliveryMessage(orderWithContacts);
    expect(deliveryWithPhoneAndAdditionalTags).toContain(`📞 *Contato:*\n${expectedContacts}`);
    expect(deliveryWithPhoneAndAdditionalTags.split('(41) 90000-0004 (Bruno de Exemplo)')).toHaveLength(2);

    vi.mocked(getSettings).mockReturnValueOnce({
      deliveryHandlingOptions: [{ label: 'Entrega Padrão' }],
      pickupHandlingOptions: [{ label: 'Retirada na Loja' }],
      whatsappTemplates: { orderConfirmation: '' },
    } as any);
    const customerDefaultTemplate = buildCustomerOrderMessage(orderWithContacts);
    expect(customerDefaultTemplate).toContain(`*Contato:* ${expectedContacts}`);

    vi.mocked(getSettings).mockReturnValueOnce({
      deliveryHandlingOptions: [{ label: 'Entrega Padrão' }],
      pickupHandlingOptions: [{ label: 'Retirada na Loja' }],
      whatsappTemplates: { orderConfirmation: '' },
    } as any);
    const noPhoneCustomerMessage = buildCustomerOrderMessage({
      ...mockOrder,
      customerData: { ...mockOrder.customerData, phone: '', noPhone: true, additionalContacts: [] },
    });
    expect(noPhoneCustomerMessage).not.toContain('*Contato:*');
  });

  it('gera um recibo único com a programação de cada entrega e omite retiradas', () => {
    const orderWithMultipleOperations = {
      ...mockOrder,
      shipping: {
        ...mockOrder.shipping,
        deliveryMethod: 'delivery',
        scheduling: {
          date: '2026-11-30',
          time: '08:00',
          type: 'fixed',
          appointments: [
            {
              id: 'pickup-operation',
              deliveryMethod: 'pickup',
              itemIds: ['item-1'],
              scheduling: { date: '2026-11-20', time: '21:00', type: 'fixed' },
            },
            {
              id: 'first-delivery',
              deliveryMethod: 'delivery',
              itemIds: ['item-2'],
              scheduling: {
                date: '2026-11-18',
                dateType: 'fixed',
                time: '13:00',
                startTime: '13:00',
                endTime: '18:00',
                type: 'range',
              },
            },
            {
              id: 'second-delivery',
              deliveryMethod: 'delivery',
              itemIds: ['item-3'],
              scheduling: {
                date: '2026-11-19',
                endDate: '2026-11-20',
                dateType: 'range',
                time: '09:00',
                startTime: '09:00',
                endTime: '12:00',
                type: 'range',
                alternatives: [{ id: 'alternate-date', date: '2026-11-25', time: '10:00', type: 'fixed' }],
              },
            },
          ],
        },
      },
    } as Order;

    const html = buildReceiptHtml(orderWithMultipleOperations);

    expect(html.match(/<title>Recibo de Venda/g)).toHaveLength(1);
    expect(html).toContain('Programações das entregas');
    expect(html).toContain('Entrega 1');
    expect(html).toContain('Entrega 2');
    expect(html).toContain('18/11/2026');
    expect(html).toContain('13:00 às 18:00');
    expect(html).toContain('19/11/2026');
    expect(html).toContain('20/11/2026');
    expect(html).toContain('Alternativas:');
    expect(html).toContain('25/11/2026');
    expect(html).not.toContain('20/11/2026 · 21:00');
    expect(html).not.toContain('30/11/2026');
    expect(html).not.toContain('Retirada');
  });

  it('omite a seção de programação quando o pedido contém somente retiradas', () => {
    const pickupOrder = {
      ...mockOrder,
      shipping: {
        ...mockOrder.shipping,
        deliveryMethod: 'pickup',
        scheduling: {
          date: '2026-11-30',
          time: '08:00',
          type: 'fixed',
          appointments: [{
            id: 'pickup-operation',
            deliveryMethod: 'pickup',
            itemIds: ['item-1'],
            scheduling: { date: '2026-11-20', time: '21:00', type: 'fixed' },
          }],
        },
      },
    } as Order;

    const html = buildReceiptHtml(pickupOrder);

    expect(html).not.toContain('Programação da entrega');
    expect(html).not.toContain('20/11/2026');
    expect(html).not.toContain('30/11/2026');
  });

  it('mostra agendamento pendente sem reaproveitar data ou horário antigos', () => {
    const pendingDeliveryOrder = {
      ...mockOrder,
      shipping: {
        ...mockOrder.shipping,
        scheduling: {
          ...mockOrder.shipping.scheduling,
          appointments: [{
            id: 'pending-delivery',
            deliveryMethod: 'delivery',
            itemIds: ['item-1'],
            scheduling: {
              date: '2026-11-20',
              time: '21:00',
              startTime: '21:00',
              type: 'fixed',
              pendingScheduling: true,
            },
          }],
        },
      },
    } as Order;

    const html = buildReceiptHtml(pendingDeliveryOrder);

    expect(html).toContain('Agendamento pendente');
    expect(html).not.toContain('20/11/2026');
    expect(html).not.toContain('21:00');
  });

  it('deve incluir o serviço na mensagem do WhatsApp de entrega e confirmação', () => {
    const deliveryMsg = buildDeliveryMessage(mockOrder);
    expect(deliveryMsg).toContain('Guarda-Roupa Casal 6 Portas');
    expect(deliveryMsg).toContain('Serviço de Montagem e Fixação');

    const customerMsg = buildCustomerOrderMessage(mockOrder);
    expect(customerMsg).toContain('Guarda-Roupa Casal 6 Portas');
    expect(customerMsg).toContain('Serviço de Montagem e Fixação');
  });

  it('associa os itens à operação correta na confirmação, no modelo Meta, na equipe e no impresso da venda', () => {
    const multiOperationOrder = {
      ...mockOrder,
      items: [
        { ...mockOrder.items[0], orderItemId: 'dresser-line', description: 'Cômoda 5 gavetas' },
        { ...mockOrder.items[1], orderItemId: 'panel-line', description: 'Paneleiro 4 portas' },
      ],
      shipping: {
        ...mockOrder.shipping,
        scheduling: {
          ...mockOrder.shipping.scheduling,
          appointments: [
            {
              id: 'delivery-one',
              deliveryMethod: 'delivery',
              itemIds: ['dresser-line'],
              itemQuantities: { 'dresser-line': 1 },
              scheduling: { date: '2026-11-18', time: '13:00', type: 'fixed' },
            },
            {
              id: 'delivery-two',
              deliveryMethod: 'delivery',
              itemIds: ['panel-line'],
              itemQuantities: { 'panel-line': 1 },
              scheduling: { date: '2026-11-19', time: '09:00', type: 'fixed' },
            },
          ],
        },
      },
    } as Order;

    const customerMessage = buildCustomerOrderMessage(multiOperationOrder);
    const firstDelivery = customerMessage.indexOf('*Entrega 1:*');
    const secondDelivery = customerMessage.indexOf('*Entrega 2:*');
    expect(customerMessage.slice(firstDelivery, secondDelivery)).toContain('Cômoda 5 gavetas');
    expect(customerMessage.slice(firstDelivery, secondDelivery)).not.toContain('Paneleiro 4 portas');
    expect(customerMessage.slice(secondDelivery)).toContain('Paneleiro 4 portas');
    expect(customerMessage.slice(secondDelivery)).not.toContain('Cômoda 5 gavetas');

    const metaItems = buildOrderMetaTemplateParams(multiOperationOrder, { templateVariableCount: 8 })[5];
    expect(metaItems).toContain('Entrega 1: Cômoda 5 gavetas');
    expect(metaItems).toContain('Entrega 2: Paneleiro 4 portas');

    const teamMessage = buildDeliveryMessage(multiOperationOrder);
    const firstTeamOperation = teamMessage.indexOf('*Operação 1 - Entrega*');
    const secondTeamOperation = teamMessage.indexOf('*Operação 2 - Entrega*');
    expect(teamMessage.slice(firstTeamOperation, secondTeamOperation)).toContain('Cômoda 5 gavetas');
    expect(teamMessage.slice(firstTeamOperation, secondTeamOperation)).not.toContain('Paneleiro 4 portas');
    expect(teamMessage.slice(secondTeamOperation)).toContain('Paneleiro 4 portas');
    expect(teamMessage.slice(secondTeamOperation)).not.toContain('Cômoda 5 gavetas');

    const salesOrderHtml = buildSalesOrderHtml(multiOperationOrder);
    const firstPrintedOperation = salesOrderHtml.indexOf('Operação 1 — Entrega');
    const secondPrintedOperation = salesOrderHtml.indexOf('Operação 2 — Entrega');
    expect(salesOrderHtml.slice(firstPrintedOperation, secondPrintedOperation)).toContain('Cômoda 5 gavetas');
    expect(salesOrderHtml.slice(firstPrintedOperation, secondPrintedOperation)).not.toContain('Paneleiro 4 portas');
    expect(salesOrderHtml.slice(secondPrintedOperation)).toContain('Paneleiro 4 portas');
    expect(salesOrderHtml.slice(secondPrintedOperation)).not.toContain('Cômoda 5 gavetas');
  });

  it('usa o endereço do cliente na mensagem da equipe quando o pedido reutiliza o cadastro', () => {
    const orderWithCustomerAddress = {
      ...mockOrder,
      shipping: {
        ...mockOrder.shipping,
        useCustomerAddress: true,
        deliveryAddress: {
          street: '',
          number: '',
          complement: '',
          observation: '',
          neighborhood: '',
          city: '',
          state: 'PR',
        },
      },
    };
    const deliveryMessage = buildDeliveryMessage(orderWithCustomerAddress);
    const salesOrderHtml = buildSalesOrderHtml(orderWithCustomerAddress);
    const receiptHtml = buildReceiptHtml(orderWithCustomerAddress);

    expect(deliveryMessage).toContain('Rua das Flores, 123, Centro, Curitiba');
    expect(deliveryMessage).not.toContain('Endereço não informado');
    expect(deliveryMessage).not.toContain('Google Maps Rota');
    expect(salesOrderHtml).not.toContain('Rota no Google Maps');
    expect(receiptHtml).not.toContain('Rota no Google Maps');
  });

  it('usa o endereço de entrega selecionado no recibo e no pedido impresso', () => {
    const orderWithCustomDeliveryAddress = {
      ...mockOrder,
      customerData: {
        ...mockOrder.customerData,
        fullAddress: {
          ...mockOrder.customerData.fullAddress,
          street: 'Rua Residencial',
        },
      },
      shipping: {
        ...mockOrder.shipping,
        useCustomerAddress: false,
        deliveryAddress: {
          street: 'Avenida Destino',
          number: '456',
          complement: '',
          observation: '',
          neighborhood: 'Centro',
          city: 'Colombo',
          state: 'PR',
          mapsUrl: 'https://maps.google.com/?q=Avenida+Destino+456',
        },
      },
    } as Order;

    const salesOrderHtml = buildSalesOrderHtml(orderWithCustomDeliveryAddress);
    const receiptHtml = buildReceiptHtml(orderWithCustomDeliveryAddress);
    const deliveryMessage = buildDeliveryMessage(orderWithCustomDeliveryAddress);

    expect(salesOrderHtml).toContain('Avenida Destino');
    expect(salesOrderHtml).not.toContain('Rua Residencial');
    expect(salesOrderHtml).toContain('https://maps.google.com/?q=Avenida+Destino+456');
    expect(receiptHtml).toContain('Avenida Destino');
    expect(receiptHtml).not.toContain('Rua Residencial');
    expect(receiptHtml).not.toContain('https://maps.google.com/?q=Avenida+Destino+456');
    expect(deliveryMessage).toContain('Google Maps Rota');
    expect(deliveryMessage).toContain('https://maps.google.com/?q=Avenida+Destino+456');
  });

  it('formata avisos da assistência na mensagem da equipe e no papel da OS no mesmo estilo da venda', () => {
    const assistanceOrder: Order = {
      ...mockOrder,
      id: 'ast-99',
      orderNumber: 2020,
      orderType: 'assistance',
      assistanceDescription: 'Regular portas do guarda-roupa',
      assistanceItems: [
        {
          id: 'ai-1',
          description: 'Guarda-Roupa Casal 6 Portas',
          quantity: 1,
          originalOrderId: 'ord-123',
        },
      ],
      observation: 'Levar calço de madeira',
      shipping: {
        ...mockOrder.shipping,
        callBeforeDelivery: true,
        bringCardMachine: false,
        callOnArrival: true,
        notices: {
          callBeforeDelivery: true,
          bringCardMachine: false,
          callOnArrival: true,
          instructions: 'Ligar antes da entrega\nLigar ao chegar\nLevar calço de madeira',
        },
      },
    };

    const teamMsg = buildAssistanceServiceOrderMessage(assistanceOrder);
    expect(teamMsg).toContain(
      '⚠️ *Avisos importantes:* Levar calço de madeira; Ligar antes da entrega; Ligar ao chegar',
    );
    expect(teamMsg).not.toContain('Observações internas');
    expect(teamMsg).not.toContain('Levar máquina de cartão');

    const osHtml = buildAssistanceOsHtml(assistanceOrder);
    expect(osHtml).toContain('Avisos importantes');
    expect(osHtml).toContain('background: #fef2f2');
    expect(osHtml).toContain('border: 1px solid #fecaca');
    expect(osHtml).toContain('Ligar antes da entrega');
    expect(osHtml).toContain('Ligar ao chegar');
    expect(osHtml).toContain('Levar calço de madeira');
    expect(osHtml).not.toContain('Levar máquina de cartão');
  });
});

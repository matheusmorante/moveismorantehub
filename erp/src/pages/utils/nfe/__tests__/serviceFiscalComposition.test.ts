import { describe, expect, it } from 'vitest';
import type { Item } from '@/pages/types/items.type';
import { assertServiceFiscalCompositionReady, composeServiceFiscalValues } from '../serviceFiscalComposition';
import { HOMOLOGATION_FIRST_ITEM_DESCRIPTION } from '../../../../../../shared-utils/fiscalDocumentModel';
import { buildItemsXml } from '../xml/xmlItemsBlock';
import { buildTotalsAndPaymentXml } from '../xml/xmlTotalsBlock';

const product = (
  id: string,
  unitPrice: number,
  quantity = 1
): Item & {
  fiscal: { ncm: string; cfop: string; cst: string; origem: string };
} => ({
  orderItemId: id,
  itemType: 'product',
  description: `Produto ${id}`,
  code: id,
  quantity,
  unitPrice,
  unitDiscount: 0,
  discountType: 'fixed',
  handlingType: '',
  fiscal: { ncm: '94036000', cfop: '5102', cst: '103', origem: '2' },
});

const service = (
  unitPrice: number,
  description = 'Montagem',
  quantity = 1,
  linkedProductOrderItemIds?: string | string[]
): Item => ({
  orderItemId: `serv-${unitPrice}`,
  itemType: 'service',
  description,
  quantity,
  unitPrice,
  unitDiscount: 0,
  discountType: 'fixed',
  handlingType: '',
  linkedProductOrderItemIds: Array.isArray(linkedProductOrderItemIds)
    ? linkedProductOrderItemIds
    : linkedProductOrderItemIds
      ? [linkedProductOrderItemIds]
      : undefined,
});

const settings = { companyCRT: '1', fiscalDefaults: { ncm: '94036000' } } as any;

describe('service fiscal composition', () => {
  it('serializes CSOSN 103 in ICMSSN102, preserving origin and other taxes', () => {
    const item = product('A', 100);
    const before = structuredClone(item);
    const { itemsXml } = buildItemsXml({ items: [item] } as any, settings, true, '65');
    expect(itemsXml).toContain('<ICMSSN102>');
    expect(itemsXml).toContain('<CSOSN>103</CSOSN>');
    expect(itemsXml).toContain('<orig>2</orig>');
    expect(itemsXml).not.toContain('<ICMSSN103>');
    expect(itemsXml).toContain('<NCM>94036000</NCM>');
    expect(itemsXml).toContain('<CFOP>5102</CFOP>');
    expect(itemsXml.match(/<CST>49<\/CST>/g)).toHaveLength(2);
    expect(item).toEqual(before);
  });

  it('requires resolved CSOSN and a supported group/regime instead of fabricating a default', () => {
    for (const cst of ['', '500']) {
      const item = product('A', 100);
      item.fiscal.cst = cst;
      expect(() => buildItemsXml({ items: [item] } as any, settings, true, '65')).toThrow();
    }
    expect(() =>
      buildItemsXml(
        { items: [product('A', 100)] } as any,
        { ...settings, companyCRT: '3' },
        true,
        '65'
      )
    ).toThrow(/CRT 1/);
  });

  it('routes all services to vOutro proportionally to net product value without requiring product links', () => {
    const result = composeServiceFiscalValues([
      product('A', 1500),
      product('B', 500),
      service(100, 'Montagem'),
      service(50, 'Instalação', 1, 'A'),
      service(50, 'Ajuste'),
    ]);
    expect(result.products.map((line) => line.vProdCents)).toEqual([150000, 50000]);
    expect(result.products.map((line) => line.vOutroCents)).toEqual([15000, 5000]);
    expect(result.vOutroCents).toBe(20000);
    expect(result.incorporatedServiceCents).toBe(0);
    expect(result.pendingServices).toEqual([]);
    expect(result.additionalInformation).toContain('R$ 200,00 em serviços acessórios do pedido');
    expect(result.additionalInformation).toContain('"Montagem" (R$ 100,00)');
    expect(result.additionalInformation).toContain('"Instalação" (R$ 50,00)');
    expect(result.additionalInformation).toContain('"Ajuste" (R$ 50,00)');
    expect(result.additionalInformation).toContain('outras despesas acessórias (vOutro)');
  });

  it('does not mutate commercial order items or require legacy link metadata', () => {
    const orderItems = [product('A', 1500), service(100, 'Montagem')];
    const before = structuredClone(orderItems);
    const composition = composeServiceFiscalValues(orderItems, '55');
    expect(composition.products[0].vProdCents).toBe(150000);
    expect(composition.products[0].vOutroCents).toBe(10000);
    expect(composition.pendingServices).toEqual([]);
    expect(composition.vOutroCents).toBe(10000);
    expect(orderItems).toEqual(before);
    expect(orderItems[0].unitPrice).toBe(1500);
  });

  it('distributes service vOutro cents proportionally by net value with stable remainder order', () => {
    const composition = composeServiceFiscalValues([
      product('A', 10, 2),
      product('B', 10, 1),
      service(1, 'Montagem'),
    ]);
    expect(composition.products.map((line) => line.vProdCents)).toEqual([2000, 1000]);
    expect(composition.products.map((line) => line.vOutroCents)).toEqual([67, 33]);
    expect(composition.vOutroCents).toBe(100);
    expect(composition.additionalInformation).toContain('"Montagem" (R$ 1,00)');
    expect(composition.additionalInformation).toContain('rateados proporcionalmente ao valor líquido dos produtos');
  });

  it('preserves product discounts, keeps vProd pure, and places service value in vOutro XML', () => {
    const result = composeServiceFiscalValues([
      { ...product('A', 10.01, 3), unitDiscount: 10, discountType: 'percentage' },
      service(1, 'Montagem'),
    ]);
    expect(result.products[0].vProdCents).toBe(3003);
    expect(result.products[0].vDescCents).toBe(300);
    expect(result.products[0].vOutroCents).toBe(100);
    expect(result.vOutroCents).toBe(100);

    const serialized = buildItemsXml(
      {
        items: [
          { ...product('Q', 10.01, 3), unitDiscount: 10, discountType: 'percentage' },
          service(1, 'Montagem'),
        ],
      } as any,
      settings,
      true,
      '55'
    );
    expect(serialized.itemsXml).toContain('<qCom>3.0000</qCom>');
    expect(serialized.itemsXml).toContain('<vUnCom>10.0100000000</vUnCom>');
    expect(serialized.itemsXml).toContain('<vProd>30.03</vProd>');
    expect(serialized.itemsXml).toContain('<vDesc>3.00</vDesc>');
    expect(serialized.itemsXml).toContain('<vOutro>1.00</vOutro>');
  });

  it('uses the exact homologation description only on the first NFC-e item', () => {
    const order = { items: [product('A', 100), product('B', 200)] } as any;
    const nfce = buildItemsXml(order, settings, true, '65').itemsXml;
    const nfe = buildItemsXml(order, settings, true, '55').itemsXml;
    const productionNfce = buildItemsXml(order, settings, false, '65').itemsXml;

    expect(nfce.match(/<det /g)).toHaveLength(2);
    expect(nfce).toContain(`<xProd>${HOMOLOGATION_FIRST_ITEM_DESCRIPTION}</xProd>`);
    expect(nfce).toContain('<xProd>Produto B</xProd>');
    expect(nfe).toContain('<xProd>Produto A</xProd>');
    expect(nfe).toContain('<xProd>Produto B</xProd>');
    expect(productionNfce).toContain('<xProd>Produto A</xProd>');
  });

  it('composes two units at R$ 500 with a R$ 100 service as vProd 1000 and vOutro 100', () => {
    const order = {
      items: [product('A', 500, 2), service(100, 'Montagem')],
      shipping: { value: 0, deliveryMethod: 'pickup' },
      payments: [],
    } as any;

    for (const model of ['55', '65'] as const) {
      const composition = composeServiceFiscalValues(order.items, model);
      const serialized = buildItemsXml(order, settings, true, model);
      const totals = buildTotalsAndPaymentXml(order, serialized.vProdTotal, serialized.vDescTotal, model);
      expect(composition.products[0].vProdCents).toBe(100000);
      expect(composition.products[0].vOutroCents).toBe(10000);
      expect(serialized.itemsXml.match(/<det /g)).toHaveLength(1);
      expect(serialized.itemsXml).toContain('<qCom>2.0000</qCom>');
      expect(serialized.itemsXml).toContain('<vUnCom>500.0000000000</vUnCom>');
      expect(serialized.itemsXml).toContain('<vProd>1000.00</vProd>');
      expect(serialized.itemsXml).toContain('<vOutro>100.00</vOutro>');
      expect(totals).toContain('<vOutro>100.00</vOutro>');
      expect(totals).toContain('<vNF>1100.00</vNF>');
      expect(totals).toContain(`O valor total desta ${model === '65' ? 'NFC-e' : 'NF-e'} inclui R$ 100,00`);
      expect(totals).toContain('outras despesas acessórias (vOutro)');
      expect(totals).toContain('não sendo cobrados novamente em separado');
    }
  });

  it('permits unlinked services in both models/environments and blocks only when order has no products', () => {
    for (const model of ['55', '65'] as const) {
      const unlinkedOrder = { items: [product('A', 500), service(100, 'Montagem')] } as any;
      const composition = composeServiceFiscalValues(unlinkedOrder.items, model);
      expect(() => assertServiceFiscalCompositionReady(composition)).not.toThrow();
      const productionXml = buildItemsXml(unlinkedOrder, settings, false, model);
      expect(productionXml.itemsXml).toContain('<vProd>500.00</vProd>');
      expect(productionXml.itemsXml).toContain('<vOutro>100.00</vOutro>');

      const serviceOnlyOrder = { items: [service(100, 'Montagem')] } as any;
      expect(() => buildItemsXml(serviceOnlyOrder, settings, true, model)).toThrow(
        /exige pelo menos um produto/
      );
    }
  });
});

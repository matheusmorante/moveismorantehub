import { expect, it, vi } from 'vitest';
import forge from 'node-forge';
import { createHmlNormalSaleRuleSet } from '../../../../../../../api/nfe/hmlNormalSaleRuleSet';
import { createNormalSaleRuleSet } from '../../../../../../../api/nfe/normalSaleRuleSet';
import { initialHmlCsosnConfiguration } from '../../../../../../../api/nfe/csosnPolicy';
import {
  resolveFiscalDocument,
  type FiscalSnapshotCandidate,
} from '../../../../../../../api/nfe/fiscalSnapshot';
import { serializeFiscalDocument } from '../../../../../../../api/nfe/fiscalXmlSerializer';
import {
  validateNfeAgainstOfficialSchema,
  validateUnsignedNfeStructure,
} from '../../../../../../../api/nfe/schemaValidator';
import { signNfeXml } from '../../../../../../../api/nfe/nfeSigner';
import { generateNfeAccessKey } from '../../nfeAccessKey';

type MakeFacts = () => FiscalSnapshotCandidate;

export function registerServiceVoutroAndBillingCases({ makeFacts }: { makeFacts: MakeFacts }) {
  it.each([
    [{ method: 'Pix', status: 'Pendente', amount: 379 }],
    [
      { method: 'Pix', status: 'Pendente', amount: 200, dueDate: '2026-10-05' },
      { method: 'Dinheiro', status: 'Pendente', amount: 179 },
    ],
    [{ method: 'Promissória', status: 'Pendente', amount: 379, installments: 3 }],
  ])('preserva pagamentos pendentes sem inventar duplicatas com datas incompletas (%j)', async (...payments) => {
    const facts = makeFacts();
    facts.order.data.payments = payments;
    const original = structuredClone(facts);
    const rules = await createNormalSaleRuleSet(facts);
    const result = resolveFiscalDocument(facts, rules);
    if (result.status !== 'ready') throw new Error(JSON.stringify(result.blockers));
    expect(result.document.model).toBe('55');
    expect(result.document.billingInstallments).toBeUndefined();
    expect(result.document.payments.every((payment) => payment.paymentIndicator === '1')).toBe(true);
    expect(result.document.payments.reduce((sum, payment) => sum + payment.amount, 0)).toBe(379);
    expect(facts).toEqual(original);
  });
  it('mantém toda a cobrança quando os vencimentos reais estão completos e ordena as parcelas', async () => {
    const facts = makeFacts();
    facts.order.data.payments = [
      { method: 'Pix', status: 'Pendente', amount: 179, dueDate: '2026-10-10' },
      { method: 'Dinheiro', status: 'Pendente', amount: 200, dueDate: '2026-10-05' },
    ];
    const rules = await createNormalSaleRuleSet(facts);
    const result = resolveFiscalDocument(facts, rules);
    if (result.status !== 'ready') throw new Error(JSON.stringify(result.blockers));
    expect(result.document.billingInstallments).toEqual([
      { number: '001', dueDate: '2026-10-05', amount: 200 },
      { number: '002', dueDate: '2026-10-10', amount: 179 },
    ]);
  });
  it('lança serviço sem vínculo em vOutro e explica em infCpl em HML e Produção', async () => {
    const facts = makeFacts();
    facts.order.data.items = [
      {
        orderItemId: 'line-armario',
        productId: 'P-1',
        quantity: 2,
        description: 'ARMÁRIO AÉREO',
        unitPrice: 500,
        unitDiscount: 0,
        discountType: 'fixed',
      },
      {
        orderItemId: 'line-installation',
        itemType: 'service',
        quantity: 1,
        description: 'Instalação de 1 armário',
        unitPrice: 100,
        unitDiscount: 0,
        discountType: 'fixed',
      },
    ];
    facts.order.data.shipping = { value: 0, deliveryMethod: 'pickup' };
    facts.order.data.payments = [{ method: 'Cartão de Crédito', amount: 1100 }];
    facts.emissionRequest.itemFiscalSelections = {
      '1': { ncm: '94034000', cfop: '5102', origem: '2', cest: '', csosn: '103' },
    };

    const rules = await createHmlNormalSaleRuleSet(facts, initialHmlCsosnConfiguration());
    const result = resolveFiscalDocument(facts, rules);
    if (result.status !== 'ready') throw new Error(JSON.stringify(result.blockers));
    expect(result.document.items).toHaveLength(1);
    expect(result.document.items[0].product).toMatchObject({
      quantity: 2,
      unitValue: 500,
      gross: 1000,
      otherExpenses: 100,
    });
    expect(result.document.totals).toMatchObject({ products: 1000, otherExpenses: 100, invoice: 1100, payment: 1100 });

    const key = generateNfeAccessKey({
      ufCode: '41',
      yearMonth: '2609',
      cnpj: '12345678000195',
      model: '55',
      series: 900,
      number: 702,
      emissionType: '1',
      randomCode: '12345678',
    }).accessKey;
    const xml = serializeFiscalDocument(facts, result.document, rules, {
      accessKey: key,
      series: 900,
      number: 702,
      issuedAt: '2026-09-30T10:00:00-03:00',
    });
    expect(xml).toContain('<tpAmb>2</tpAmb>');
    expect(xml).toContain('<qCom>2.0000</qCom><vUnCom>500.0000000000</vUnCom><vProd>1000.00</vProd>');
    expect(xml.match(/<vOutro>100.00<\/vOutro>/g)).toHaveLength(2);
    expect(xml).toContain('<vNF>1100.00</vNF>');
    expect(xml).toContain('<infCpl>O valor total desta NF-e inclui R$ 100,00');
    expect(xml).toContain('Instalação de 1 armário');
    expect(xml).toContain('outras despesas acessórias (vOutro)');
    expect(xml).toContain('não sendo cobrados novamente em separado');
    await expect(validateUnsignedNfeStructure(xml)).resolves.toBeUndefined();
    const pair = forge.pki.rsa.generateKeyPair({ bits: 2048, workers: 0 });
    const signed = signNfeXml(
      xml,
      forge.pki.privateKeyToPem(pair.privateKey),
      Buffer.from('certificado sintético').toString('base64')
    );
    await expect(validateNfeAgainstOfficialSchema(signed)).resolves.toBeUndefined();

    facts.emissionRequest.environment = 1;
    const productionRules = await createNormalSaleRuleSet(facts);
    const productionResult = resolveFiscalDocument(facts, productionRules);
    if (productionResult.status !== 'ready')
      throw new Error(JSON.stringify(productionResult.blockers));
    expect(productionResult.document.items[0].product).toMatchObject({
      quantity: 2,
      unitValue: 500,
      gross: 1000,
      otherExpenses: 100,
    });
    const productionXml = serializeFiscalDocument(facts, productionResult.document, productionRules, {
      accessKey: key,
      series: 900,
      number: 702,
      issuedAt: '2026-09-30T10:00:00-03:00',
    });
    expect(productionXml).toContain('<tpAmb>1</tpAmb>');
    expect(productionXml).toContain('<qCom>2.0000</qCom><vUnCom>500.0000000000</vUnCom><vProd>1000.00</vProd>');
    expect(productionXml.match(/<vOutro>100.00<\/vOutro>/g)).toHaveLength(2);
    expect(productionXml).toContain('<vNF>1100.00</vNF>');
    expect(productionXml).toContain('Instalação de 1 armário');
  });
  it('rateia serviço em vOutro proporcionalmente ao valor líquido na NFC-e 65 e valida infCpl no XSD', async () => {
    const facts = makeFacts();
    facts.emissionRequest.finalConsumer = true;
    facts.emissionRequest.recipientIeIndicator = '9';
    facts.emissionRequest.recipientIe = '';
    facts.order.data.items = [
      {
        orderItemId: 'line-armario',
        productId: 'P-1',
        quantity: 2,
        description: 'ARMÁRIO AÉREO',
        unitPrice: 500,
        unitDiscount: 0,
        discountType: 'fixed',
      },
      {
        orderItemId: 'line-balcony',
        productId: 'P-2',
        quantity: 1,
        description: 'BALCÃO',
        unitPrice: 300,
        unitDiscount: 0,
        discountType: 'fixed',
      },
      {
        orderItemId: 'line-installation',
        itemType: 'service',
        quantity: 1,
        description: 'Instalação de 1 armário',
        unitPrice: 100,
        unitDiscount: 0,
        discountType: 'fixed',
      },
    ];
    facts.order.data.shipping = { value: 0, deliveryMethod: 'pickup' };
    facts.order.data.payments = [{ method: 'Pix', amount: 1400 }];
    facts.emissionRequest.itemFiscalSelections = {
      '1': { ncm: '94034000', cfop: '5102', origem: '2', cest: '', csosn: '103' },
      '2': { ncm: '94036000', cfop: '5102', origem: '2', cest: '', csosn: '103' },
    };

    const rules = await createHmlNormalSaleRuleSet(facts, initialHmlCsosnConfiguration());
    const result = resolveFiscalDocument(facts, rules);
    if (result.status !== 'ready') throw new Error(JSON.stringify(result.blockers));
    expect(result.document.model).toBe('65');
    expect(result.document.items).toHaveLength(2);
    expect(result.document.items[0].product).toMatchObject({
      quantity: 2,
      unitValue: 500,
      gross: 1000,
      otherExpenses: 76.92,
    });
    expect(result.document.items[1].product).toMatchObject({
      quantity: 1,
      unitValue: 300,
      gross: 300,
      otherExpenses: 23.08,
    });
    expect(result.document.totals).toMatchObject({ products: 1300, otherExpenses: 100, invoice: 1400, payment: 1400 });
    expect(result.document.additionalInformation).toContain('NFC-e');
    expect(result.document.additionalInformation).toContain('outras despesas acessórias (vOutro)');
    expect(result.document.additionalInformation).toContain('rateados proporcionalmente ao valor líquido dos produtos');

    const key = generateNfeAccessKey({
      ufCode: '41', yearMonth: '2609', cnpj: '12345678000195', model: '65',
      series: '1', number: 705, emissionType: '1', randomCode: '12345678',
    }).accessKey;
    const xml = serializeFiscalDocument(facts, result.document, rules, {
      accessKey: key, series: 1, number: 705, issuedAt: '2026-09-30T10:00:00-03:00',
    });
    expect(xml).toContain('<mod>65</mod>');
    expect(xml).toContain('<qCom>2.0000</qCom><vUnCom>500.0000000000</vUnCom><vProd>1000.00</vProd>');
    expect(xml).toContain('<qCom>1.0000</qCom><vUnCom>300.0000000000</vUnCom><vProd>300.00</vProd>');
    expect(xml).toContain('<vOutro>76.92</vOutro>');
    expect(xml).toContain('<vOutro>23.08</vOutro>');
    expect(xml).toContain('<vOutro>100.00</vOutro>');
    expect(xml).toContain('<infCpl>O valor total desta NFC-e inclui R$ 100,00');
    expect(xml).toContain('Instalação de 1 armário');
    await expect(validateUnsignedNfeStructure(xml)).resolves.toBeUndefined();
    const pair = forge.pki.rsa.generateKeyPair({ bits: 2048, workers: 0 });
    const signed = signNfeXml(xml, forge.pki.privateKeyToPem(pair.privateKey), Buffer.from('certificado sintético').toString('base64'));
    await expect(validateNfeAgainstOfficialSchema(signed)).resolves.toBeUndefined();
  });
  it('soma serviço e taxa de pagamento em vOutro e concatena explicações em infCpl', async () => {
    const facts = makeFacts();
    facts.order.data.shipping = { value: 0, deliveryMethod: 'pickup' };
    facts.order.data.items = [
      {
        orderItemId: 'line-a',
        productId: 'P-1',
        quantity: 1,
        description: 'PRODUTO A',
        unitPrice: 600,
        unitDiscount: 0,
        discountType: 'fixed',
      },
      {
        orderItemId: 'line-b',
        productId: 'P-2',
        quantity: 1,
        description: 'PRODUTO B',
        unitPrice: 400,
        unitDiscount: 0,
        discountType: 'fixed',
      },
      {
        orderItemId: 'line-serv',
        itemType: 'service',
        quantity: 1,
        description: 'Montagem',
        unitPrice: 100,
        unitDiscount: 0,
        discountType: 'fixed',
      },
    ];
    facts.order.data.payments = [
      { method: 'Cartão de Crédito', status: 'Pago', amount: 1100, fee: 20, feeType: 'fixed', installments: 2 },
    ];
    facts.order.data.paymentsSummary = {
      totalPaymentsFee: 20,
      totalOrderValue: 1120,
      totalAmountPaid: 1120,
      amountRemaining: 0,
    };
    facts.emissionRequest.itemFiscalSelections = {
      '1': { ncm: '94034000', cfop: '5102', origem: '2', cest: '', csosn: '103' },
      '2': { ncm: '94036000', cfop: '5102', origem: '2', cest: '', csosn: '103' },
    };

    const rules = await createHmlNormalSaleRuleSet(facts, initialHmlCsosnConfiguration());
    const result = resolveFiscalDocument(facts, rules);
    if (result.status !== 'ready') throw new Error(JSON.stringify(result.blockers));
    expect(result.document.items.map((item) => item.product.otherExpenses)).toEqual([72, 48]);
    expect(result.document.totals).toMatchObject({
      products: 1000,
      otherExpenses: 120,
      invoice: 1120,
      payment: 1120,
    });
    expect(result.document.additionalInformation).toContain('"Montagem" (R$ 100,00)');
    expect(result.document.additionalInformation).toContain('outras despesas acessórias (vOutro)');
    expect(result.document.additionalInformation).toContain('acréscimos da modalidade de pagamento');
  });
  it('classifica saldo vencível no dia da emissão como à vista e omite cobrança', async () => {
    const facts = makeFacts();
    facts.order.data.shipping = {
      value: 30,
      deliveryMethod: 'pickup',
      scheduling: { date: '2026-09-30', dateType: 'fixed' },
    };
    facts.order.data.payments = [{ method: 'Pix', status: 'Pendente', amount: 379 }];
    const rules = await createNormalSaleRuleSet(facts);
    const result = resolveFiscalDocument(facts, rules);
    if (result.status !== 'ready') throw new Error(JSON.stringify(result.blockers));

    expect(result.document.model).toBe('55');
    expect(result.document.payments[0].paymentIndicator).toBe('0');
    expect(result.document.payments[0].paymentDate).toBeUndefined();
    expect(result.document.billingInstallments).toBeUndefined();

    const key = generateNfeAccessKey({
      ufCode: '41',
      yearMonth: '2609',
      cnpj: '12345678000195',
      model: '55',
      series: 1,
      number: 702,
      emissionType: '1',
      randomCode: '12345678',
    });
    const xml = serializeFiscalDocument(facts, result.document, rules, {
      accessKey: key.accessKey,
      series: 1,
      number: 702,
      issuedAt: '2026-09-30T10:00:00-03:00',
    });
    expect(xml).toContain('<detPag><indPag>0</indPag><tPag>17</tPag>');
    expect(xml).not.toContain('<cobr>');
    await expect(validateUnsignedNfeStructure(xml)).resolves.toBeUndefined();

    const pair = forge.pki.rsa.generateKeyPair({ bits: 2048, workers: 0 });
    const signed = signNfeXml(
      xml,
      forge.pki.privateKeyToPem(pair.privateKey),
      Buffer.from('synthetic certificate').toString('base64')
    );
    await expect(validateNfeAgainstOfficialSchema(signed)).resolves.toBeUndefined();
  });
}

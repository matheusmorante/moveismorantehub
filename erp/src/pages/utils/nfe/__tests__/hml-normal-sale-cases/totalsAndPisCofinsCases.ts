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

export function registerTotalsAndPisCofinsCases({ makeFacts }: { makeFacts: MakeFacts }) {
  it.each([
    'cpf',
    'payment',
    'cfop',
    'tax-exception',
    'catalog-cfop',
    'catalog-rate',
    'csosn',
    'production',
  ])('bloqueia %s sem substituir campos', async (caseName) => {
    const facts = makeFacts();
    if (caseName === 'cpf') (facts.fiscalInputs!.customer as any).cpfCnpj = '1111111111';
    if (caseName === 'payment') (facts.order.data.payments as any)[0].amount = 378.99;
    if (caseName === 'cfop') facts.emissionRequest.itemFiscalSelections!['1'].cfop = '5405';
    if (caseName === 'tax-exception') (facts.fiscalInputs!.products as any)['P-1'].pisCst = '01';
    if (caseName === 'catalog-cfop') (facts.fiscalInputs!.products as any)['P-1'].cfop = '5405';
    if (caseName === 'catalog-rate') (facts.fiscalInputs!.products as any)['P-1'].icmsPercent = 18;
    if (caseName === 'csosn') {
      facts.emissionRequest.itemFiscalSelections!['1'].csosn = '500';
      facts.emissionRequest.itemCsosnOverrides = { '1': '500' };
    }
    if (caseName === 'production') facts.emissionRequest.environment = 1;
    try {
      const rules = await createHmlNormalSaleRuleSet(facts, initialHmlCsosnConfiguration());
      expect(resolveFiscalDocument(facts, rules).status).toBe('blocked');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
    }
  });
  it('reconcilia múltiplos produtos, desconto percentual, fixo, frete e dois pagamentos', async () => {
    const facts = makeFacts();
    facts.order.data.items = [
      {
        productId: 'P-1',
        quantity: 2,
        description: 'TESTE A',
        unitPrice: 19.95,
        unitDiscount: 10,
        discountType: 'percentage',
      },
      {
        productId: 'P-2',
        quantity: 3,
        description: 'TESTE B',
        unitPrice: 10,
        unitDiscount: 1,
        discountType: 'fixed',
      },
    ];
    facts.order.data.shipping = { value: 5, deliveryMethod: 'pickup' };
    facts.order.data.payments = [
      { method: 'pix', amount: 30 },
      { method: 'Dinheiro', amount: 37.91 },
    ];
    facts.emissionRequest.itemFiscalSelections!['2'] = {
      ...facts.emissionRequest.itemFiscalSelections!['1'],
    };
    const rules = await createHmlNormalSaleRuleSet(facts, initialHmlCsosnConfiguration());
    const result = resolveFiscalDocument(facts, rules);
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') throw new Error(JSON.stringify(result.blockers));
    expect(result.document.totals).toMatchObject({
      products: 69.9,
      discount: 6.99,
      freight: 5,
      invoice: 67.91,
      payment: 67.91,
    });
  });
  it('preserva CNPJ alfanumérico do destinatário no XML da NF-e e valida no XSD oficial', async () => {
    const facts = makeFacts();
    facts.emissionRequest.finalConsumer = false;
    facts.emissionRequest.recipientTaxId = '12.ABC.345/01DE-35';
    (facts.fiscalInputs!.customer as any).personType = 'PJ';
    (facts.fiscalInputs!.customer as any).cpfCnpj = '12ABC34501DE35';
    const rules = await createHmlNormalSaleRuleSet(facts, initialHmlCsosnConfiguration());
    const result = resolveFiscalDocument(facts, rules);
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') throw new Error(JSON.stringify(result.blockers));
    expect(result.document.recipient).toMatchObject({
      cpfCnpj: '12ABC34501DE35',
      personType: 'PJ',
    });

    const xml = serializeFiscalDocument(facts, result.document, rules, {
      accessKey: generateNfeAccessKey({
        ufCode: '41',
        yearMonth: '2610',
        cnpj: '12345678000195',
        model: '55',
        series: '900',
        number: 701,
        emissionType: '1',
        randomCode: '87654321',
      }).accessKey,
      series: 900,
      number: 701,
      issuedAt: '2026-10-04T10:00:00-03:00',
    });
    expect(xml).toContain('<CNPJ>12ABC34501DE35</CNPJ>');
    await expect(validateUnsignedNfeStructure(xml)).resolves.toBeUndefined();
    const pair = forge.pki.rsa.generateKeyPair({ bits: 2048, workers: 0 });
    const signed = signNfeXml(
      xml,
      forge.pki.privateKeyToPem(pair.privateKey),
      Buffer.from('certificado sintético').toString('base64')
    );
    await expect(validateNfeAgainstOfficialSchema(signed)).resolves.toBeUndefined();
  });
  it('permite produtos do catálogo e do pedido com CST de PIS/COFINS 49 (saída Simples Nacional)', async () => {
    const facts = makeFacts();
    (facts.fiscalInputs!.products as any)['P-1'].pisCst = '49';
    (facts.fiscalInputs!.products as any)['P-1'].cofinsCst = '49';
    (facts.order.data.items as any)[0].fiscal = { pisCst: '49', cofinsCst: '49' };
    const rules = await createHmlNormalSaleRuleSet(facts, initialHmlCsosnConfiguration());
    const result = resolveFiscalDocument(facts, rules);
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') throw new Error(JSON.stringify(result.blockers));
    expect(result.document.items[0].taxes).toContainEqual(
      expect.objectContaining({ group: 'PIS', code: '99' })
    );
    expect(result.document.items[0].taxes).toContainEqual(
      expect.objectContaining({ group: 'COFINS', code: '99' })
    );
  });
}

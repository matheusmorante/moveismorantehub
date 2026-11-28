import type { Item } from '../../types/items.type.js';

const toCents = (value: number) => Math.round((Number(value) || 0) * 100);
const fromCents = (value: number) => value / 100;
const normalizeLabel = (value: unknown) => String(value || '').replace(/\s+/g, ' ').trim();
const formatBrl = (cents: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    .format(cents / 100)
    .replace(/\u00a0/g, ' ');
const normalizeInfCplText = (value: string) =>
  value
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\u0009\u000a\u000d\u0020-\u00ff]/g, '');

export const getItemNetCents = (item: Item) => {
  const unitPrice = Number(item.unitPrice) || 0;
  const quantity = Number(item.quantity) || 1;
  const unitDiscount = Number(item.unitDiscount) || 0;
  const fixedDiscount =
    item.discountType === 'fixed' ? unitDiscount : (unitPrice * unitDiscount) / 100;
  return toCents(Math.max(0, unitPrice - fixedDiscount) * quantity);
};

export interface FiscalServiceLine {
  item: Item;
  amountCents: number;
  reason: 'missing_products_for_service';
}

export interface FiscalServiceSummary {
  description: string;
  amountCents: number;
}

export interface FiscalProductItem {
  item: Item;
  itemIndex: number;
  vProdCents: number;
  vDescCents: number;
  vOutroCents: number;
  incorporatedServices: Array<{
    description: string;
    allocatedCents: number;
    totalServiceCents: number;
  }>;
}

export interface ServiceFiscalComposition {
  products: FiscalProductItem[];
  /** Service values are allocated proportionally across products in vOutro (Outras Despesas Acessórias). */
  vOutroCents: number;
  services: FiscalServiceSummary[];
  pendingServices: FiscalServiceLine[];
  additionalInformation?: string;
  incorporatedServiceCents: number;
}

export type ServiceFiscalCompositionMode = '55' | '65';

function allocateCentsProportionally(amountCents: number, weights: number[]): number[] {
  if (amountCents <= 0 || !weights.length) return weights.map(() => 0);

  const sanitizedWeights = weights.map((weight) =>
    Number.isFinite(weight) && weight > 0 ? weight : 0
  );
  const totalWeight = sanitizedWeights.reduce((sum, weight) => sum + weight, 0);
  const effectiveWeights = totalWeight > 0 ? sanitizedWeights : weights.map(() => 1);
  const effectiveTotal = effectiveWeights.reduce((sum, weight) => sum + weight, 0);

  const exactShares = effectiveWeights.map((weight) => (amountCents * weight) / effectiveTotal);
  const shares = exactShares.map(Math.floor);
  const remainingCents = amountCents - shares.reduce((sum, share) => sum + share, 0);

  const byLargestRemainder = exactShares
    .map((exact, index) => ({ index, remainder: exact - shares[index] }))
    .sort((left, right) => right.remainder - left.remainder || left.index - right.index);

  for (let index = 0; index < remainingCents; index += 1) {
    shares[byLargestRemainder[index % byLargestRemainder.length].index] += 1;
  }

  return shares;
}

export function servicesMissingProductLinksMessage(
  composition: Pick<ServiceFiscalComposition, 'pendingServices'>
): string {
  if (!composition.pendingServices.length) return '';
  const issues = composition.pendingServices.map(({ item, amountCents }) => {
    const name = normalizeLabel(item.description) || 'Serviço sem descrição';
    const amount = formatBrl(amountCents);
    return `“${name}” (${amount})`;
  });
  return `A nota fiscal de venda de mercadoria exige pelo menos um produto para ratear os serviços em outras despesas acessórias: ${issues.join(', ')}.`;
}

export function assertServiceFiscalCompositionReady(
  composition: ServiceFiscalComposition
): void {
  const pendingMessage = servicesMissingProductLinksMessage(composition);
  if (pendingMessage) throw new Error(pendingMessage);
}

/**
 * Creates a fiscal-only view of the order. Service lines do not require manual
 * product links: their net values are summed into vOutro (Outras Despesas
 * Acessórias), allocated proportionally to the net value of each product line
 * with deterministic cent remainders, and explained in infCpl. Commercial item
 * prices are never modified.
 */
export function composeServiceFiscalValues(
  items: Item[] = [],
  mode: ServiceFiscalCompositionMode = '55'
): ServiceFiscalComposition {
  const products = items
    .map((item, itemIndex) => ({ item, itemIndex }))
    .filter(({ item }) => item.itemType !== 'service');
  const serviceItems = items.filter((item) => item.itemType === 'service');

  const services: FiscalServiceSummary[] = [];
  const pendingServices: FiscalServiceLine[] = [];
  let totalServiceCents = 0;

  for (const service of serviceItems) {
    const netCents = getItemNetCents(service);
    if (netCents <= 0) continue;

    if (!products.length) {
      pendingServices.push({
        item: service,
        amountCents: netCents,
        reason: 'missing_products_for_service',
      });
      continue;
    }

    services.push({
      description: normalizeLabel(service.description) || 'Serviço sem descrição',
      amountCents: netCents,
    });
    totalServiceCents += netCents;
  }

  const baseProducts = products.map(({ item, itemIndex }) => {
    const quantity = Number(item.quantity) || 1;
    const grossCents = toCents((Number(item.unitPrice) || 0) * quantity);
    const netCents = getItemNetCents(item);
    return {
      item,
      itemIndex,
      vProdCents: grossCents,
      vDescCents: Math.max(0, grossCents - netCents),
      netCents,
    };
  });

  const netWeights = baseProducts.map((product) => product.netCents);
  const grossWeights = baseProducts.map((product) => product.vProdCents);
  const quantityWeights = baseProducts.map((product) =>
    Math.max(1, Number(product.item.quantity) || 1)
  );
  const weights = netWeights.some((weight) => weight > 0)
    ? netWeights
    : grossWeights.some((weight) => weight > 0)
      ? grossWeights
      : quantityWeights;

  const allocatedVOutroCents = allocateCentsProportionally(totalServiceCents, weights);

  const fiscalProducts: FiscalProductItem[] = baseProducts.map(
    ({ item, itemIndex, vProdCents, vDescCents }, index) => ({
      item,
      itemIndex,
      vProdCents,
      vDescCents,
      vOutroCents: allocatedVOutroCents[index] || 0,
      incorporatedServices: [],
    })
  );

  const invoiceModel = mode === '65' ? 'NFC-e' : 'NF-e';
  const additionalInformation =
    totalServiceCents > 0
      ? normalizeInfCplText(
          `O valor total desta ${invoiceModel} inclui ${formatBrl(totalServiceCents)} em serviços acessórios do pedido, já considerados no total comercial: ${services
            .map(({ description, amountCents }) => `"${description}" (${formatBrl(amountCents)})`)
            .join('; ')}. Os valores de serviço foram lançados em outras despesas acessórias (vOutro) e rateados proporcionalmente ao valor líquido dos produtos, não sendo cobrados novamente em separado na ${invoiceModel}.`
        )
      : '';

  if (additionalInformation.length > 5000) {
    throw new Error(
      'O detalhamento dos serviços em outras despesas excede o limite de informações adicionais da nota fiscal.'
    );
  }

  return {
    products: fiscalProducts,
    vOutroCents: totalServiceCents,
    services,
    pendingServices,
    ...(additionalInformation ? { additionalInformation } : {}),
    incorporatedServiceCents: 0,
  };
}

export const fiscalMoneyFromCents = fromCents;

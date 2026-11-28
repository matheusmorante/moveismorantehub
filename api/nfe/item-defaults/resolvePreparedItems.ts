import { determineSaleCfop, getCfopDefinition } from '../../../shared-utils/fiscalCfopModel';
import { type HmlCsosnConfiguration, resolveItemCsosn } from '../csosnPolicy';
import type { FiscalSnapshotItem } from '../../../shared-utils/orderItemFiscalSnapshot';
import { isRecord } from '../../../shared-utils/fiscalDocumentModel';
import { getLegacyItemCatalogSource, resolveLegacyItemFiscal } from '../normal-sale/legacyItemFiscalSource';

type OrderItem = FiscalSnapshotItem & Record<string, unknown>;

export function resolvePreparedItems(params: {
  items: readonly OrderItem[];
  legacyItemCatalog: unknown;
  configuration: HmlCsosnConfiguration;
  issuerCrt: string;
  destination: '1' | '2' | '3';
  isInterstate: boolean;
  recipientIeIndicator: string;
  finalConsumer?: boolean;
}) {
  const {
    items,
    legacyItemCatalog,
    configuration,
    issuerCrt,
    destination,
    isInterstate,
    recipientIeIndicator,
    finalConsumer,
  } = params;
  const inputs = { legacyItemCatalog };
  return items.map((item, index) => {
    const catalog = getLegacyItemCatalogSource(item, inputs);
    const productFiscal = isRecord(catalog?.fiscal) ? catalog.fiscal : {};
    const variationFiscal = isRecord(catalog?.variationFiscal) ? catalog.variationFiscal : {};
    const itemFiscal = resolveLegacyItemFiscal(item, inputs) ?? (isRecord(item.fiscal) ? item.fiscal : {});
    const catalogCst = variationFiscal.cst ?? productFiscal.cst;
    const catalogCfop = variationFiscal.cfop ?? productFiscal.cfop;
    const savedCfop = typeof itemFiscal.cfop === 'string' ? itemFiscal.cfop : undefined;
    const rawSourceCfop = savedCfop || (typeof catalogCfop === 'string' ? catalogCfop : undefined);
    const sourceCfop =
      rawSourceCfop && ['1949', '2949', '1202', '2202'].includes(rawSourceCfop)
        ? destination === '2'
          ? '6102'
          : '5102'
        : rawSourceCfop;
    const sourceDefinition = getCfopDefinition(sourceCfop || '');
    if (sourceCfop && !sourceDefinition)
      throw new Error(
        `CFOP ${sourceCfop} não classificado; revise a origem fiscal antes de preparar os itens.`
      );
    if (sourceDefinition && sourceDefinition.operationType !== 'sale')
      throw new Error(
        `CFOP ${sourceCfop} exige tratamento fiscal específico e não pode ser convertido em venda padrão.`
      );

    let cfop: string | undefined;
    let cfopSource: string | undefined;
    try {
      cfop = determineSaleCfop({
        destination,
        itemType: 'product',
        isSt:
          catalogCst === '500' ||
          itemFiscal.cst === '500' ||
          itemFiscal.hasSt === true ||
          itemFiscal.isSt === true ||
          sourceDefinition?.stApplicability === 'required',
        isOwnProduction:
          itemFiscal.isOwnProduction === true ||
          itemFiscal.merchandiseOrigin === 'own_production' ||
          sourceDefinition?.merchandiseOrigin === 'own_production',
        recipientIeIndicator,
        finalConsumer,
      });
      cfopSource = isInterstate ? 'INTERSTATE_RULE' : 'INTERNAL_RULE';
    } catch {
      cfop = undefined;
      cfopSource = undefined;
    }

    return {
      itemNumber: index + 1,
      ...resolveItemCsosn({
        configuration,
        environment: 2,
        issuerCrt,
        catalog:
          typeof itemFiscal.cst === 'string'
            ? itemFiscal.cst
            : typeof catalogCst === 'string'
              ? catalogCst
              : undefined,
      }),
      ...(cfop ? { cfop, cfopSource } : {}),
      ...(typeof itemFiscal.commercialUnit === 'string'
        ? { commercialUnit: itemFiscal.commercialUnit }
        : {}),
      ...(typeof itemFiscal.taxableUnit === 'string' ||
        typeof itemFiscal.commercialUnit === 'string'
        ? { taxableUnit: String(itemFiscal.taxableUnit || itemFiscal.commercialUnit) }
        : {}),
    };
  });
}

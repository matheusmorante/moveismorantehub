import {
  getCurrentInboundInvoiceMappingItems,
  getInboundInvoiceSupplierCodes,
  getInboundSupplierMappingKey,
  normalizeInboundSupplierProductCode,
  type GlobalInboundSupplierItemMapping,
} from '../../../../../../../shared-utils/inboundInvoiceMappingState';
import { markInboundInvoiceItemsNotApplicable } from '../../../../../../../shared-utils/inboundInvoiceSupplierRules';
import {
  getSupplierStockOriginsFromRelation,
  isSalvadosOnlySupplier,
} from '../../../../../../../shared-utils/productSupplierStockOrigin';
import { supabase } from '../../../supabaseConfig';
import type { InboundInvoice, InboundInvoiceItem } from '../../types/inboundNfeTypes';
import { parseInboundNfeXml } from '../../utils/inboundXmlParser';
import {
  normalizeAdditionalCost,
  normalizeAdditionalCosts,
  normalizeInvoiceItem,
  toInboundInvoiceStatus,
} from '../inboundInvoicesMapper';

function computeFreightPercent(totalFreight: unknown, totalProducts: unknown): number {
  const productsTotal = Number(totalProducts || 0);
  if (productsTotal <= 0) return 0;
  return Number(((Number(totalFreight || 0) / productsTotal) * 100).toFixed(4));
}

function mapCommonInboundInvoiceFields(row: any): Omit<InboundInvoice, 'itemsCount' | 'items'> {
  return {
    id: row.id,
    nfeKey: row.chave_acesso || '',
    nfeNumber: String(row.numero_nfe || ''),
    series: row.series || row.serie || '1',
    issuedAt: row.data_emissao,
    emitterCnpj: row.emitente_cnpj || '',
    emitterName: row.emitente_nome || '',
    emitterTradeName: row.emitente_fantasia,
    emitterIe: row.emitente_ie || undefined,
    emitterAddress: row.emitente_endereco || {},
    supplierId: row.supplier_id || undefined,
    supplierStockOrigins: getSupplierStockOriginsFromRelation(row.supplier),
    recipientCnpj: row.destinatario_cnpj || '',
    recipientName: row.destinatario_nome || '',
    totalProducts: Number(row.valor_produtos || 0),
    totalFreight: Number(row.valor_frete || 0),
    totalIpi: Number(row.valor_ipi || 0),
    totalDiscount: Number(row.valor_desconto || 0),
    totalInsurance: Number(row.valor_seguro || 0),
    totalOtherExpenses: Number(row.outras_despesas || 0),
    totalIcms: Number(row.valor_icms || 0),
    totalIcmsSt: Number(row.valor_icms_st || 0),
    freightPercent: computeFreightPercent(row.valor_frete, row.valor_produtos),
    entryExitAt: row.data_saida_entrada || undefined,
    operationNature: row.natureza_operacao || undefined,
    model: row.modelo || undefined,
    environment: row.ambiente === 1 || row.ambiente === 2 ? row.ambiente : undefined,
    protocol: row.protocolo || undefined,
    additionalInfo: row.informacoes_adicionais || undefined,
    totalInvoice: Number(row.valor_total || 0),
    status: toInboundInvoiceStatus(row.status_recebimento),
    receiptId: row.receipt_id,
    receivedAt: row.updated_at,
    rawXml: row.xml_conteudo,
    createdAt: row.created_at,
  };
}

function extractFactItems(row: any): any[] {
  if (Array.isArray(row.inbound_invoice_items) && row.inbound_invoice_items.length > 0) {
    return row.inbound_invoice_items.map((item: any) => ({
      ...(item.raw_item && typeof item.raw_item === 'object' ? item.raw_item : {}),
      ...item,
    }));
  }
  if (Array.isArray(row.itens) && row.itens.length > 0) return row.itens;
  if (Array.isArray(row.raw_extraction?.items) && row.raw_extraction.items.length > 0) {
    return row.raw_extraction.items;
  }
  if (Array.isArray(row.raw_extraction?.itens) && row.raw_extraction.itens.length > 0) {
    return row.raw_extraction.itens;
  }
  if (row.xml_conteudo) {
    try {
      return parseInboundNfeXml(row.xml_conteudo).items || [];
    } catch {
      return [];
    }
  }
  return [];
}

/** Busca os vínculos globais de produtos por fornecedor para o lote de notas recebido. */
export async function fetchInboundSupplierMappingsMap(
  rows: any[]
): Promise<Map<string, GlobalInboundSupplierItemMapping>> {
  const mappingKeys = new Map<string, { supplier_id: string; supplier_product_code: string }>();
  for (const row of rows) {
    for (const key of getInboundInvoiceSupplierCodes(row)) {
      mappingKeys.set(getInboundSupplierMappingKey(key.supplier_id, key.supplier_product_code), key);
    }
  }
  if (!mappingKeys.size) return new Map();
  const { data: mappingRows, error: mappingError } = await (supabase as any).rpc(
    'find_inbound_supplier_item_mappings',
    { p_keys: [...mappingKeys.values()] }
  );
  if (mappingError) throw mappingError;
  return new Map(
    ((mappingRows || []) as GlobalInboundSupplierItemMapping[]).map((mapping) => [
      getInboundSupplierMappingKey(mapping.supplier_id, mapping.supplier_product_code),
      mapping,
    ])
  );
}

/** Mapeia um registro completo de `inbound_invoices` da listagem paginada para `InboundInvoice`. */
export function mapInboundInvoiceListRow(
  row: any,
  globalMappings: Map<string, GlobalInboundSupplierItemMapping>
): InboundInvoice {
  const base = mapCommonInboundInvoiceFields(row);
  const supplierStockOrigins = base.supplierStockOrigins || [];
  const factItems = extractFactItems(row);
  const mappingItems = getCurrentInboundInvoiceMappingItems(
    { ...row, itens: factItems, inbound_invoice_items: [] },
    isSalvadosOnlySupplier(supplierStockOrigins) ? new Map() : globalMappings
  );

  const childItems: InboundInvoiceItem[] = factItems.map((source, index) => {
    const normalized = normalizeInvoiceItem(source, index);
    const mappingItem = mappingItems.find(
      (item) =>
        item.itemNumber === normalized.itemNumber &&
        normalizeInboundSupplierProductCode(item.productCode) ===
          normalizeInboundSupplierProductCode(normalized.productCode)
    );
    return {
      ...normalized,
      matchedProductId: mappingItem?.matchedProductId,
      matched_product_id: mappingItem?.matchedProductId,
      matchedVariationId: mappingItem?.matchedVariationId,
      matched_variation_id: mappingItem?.matchedVariationId,
      productErpName: mappingItem?.productErpName,
      linkedProductCode: mappingItem?.linkedProductCode,
      sellingPrice: mappingItem?.sellingPrice,
      linkMode: mappingItem?.linkMode,
      link_mode: mappingItem?.linkMode,
      inheritedSupplierLink: mappingItem?.inheritedSupplierLink,
      compositionLinks: mappingItem?.compositionLinks || [],
      composition_links: mappingItem?.compositionLinks || [],
    };
  });

  return {
    ...base,
    additionalFreight: row.additional_freight
      ? normalizeAdditionalCost(row.additional_freight)
      : undefined,
    additionalCosts: normalizeAdditionalCosts(row.additional_costs),
    additionalCostsTotal: Number(row.additional_costs_total || 0),
    additionalCostAllocations: Array.isArray(row.additional_cost_allocations)
      ? row.additional_cost_allocations
      : [],
    originalDocumentPath: row.documento_original_path || undefined,
    originalDocumentMime: row.documento_original_mime || undefined,
    extractionWarnings: Array.isArray(row.extraction_warnings) ? row.extraction_warnings : [],
    extractionConfidence: row.extraction_confidence || {},
    extractionStatus: row.extraction_status || 'completed',
    processedAt: row.extraction_processed_at || undefined,
    aiModel: row.extraction_ai_model || undefined,
    rawExtraction: row.raw_extraction || undefined,
    itemsCount: childItems.length,
    items: isSalvadosOnlySupplier(supplierStockOrigins)
      ? markInboundInvoiceItemsNotApplicable(childItems)
      : childItems,
  };
}

/** Mapeia um registro simples de `inbound_invoices` para conferência de duplicidade de chave. */
export function mapSingleInboundInvoiceKeyCheckRow(data: any): InboundInvoice {
  const base = mapCommonInboundInvoiceFields(data);
  return {
    ...base,
    itemsCount: Array.isArray(data.itens) ? data.itens.length : 0,
    items: Array.isArray(data.itens) ? data.itens : [],
  };
}

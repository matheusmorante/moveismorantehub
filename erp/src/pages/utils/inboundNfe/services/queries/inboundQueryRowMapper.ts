import { supabase } from '../../../supabaseConfig';
import type { InboundInvoice, InboundInvoiceItem } from '../../types/inboundNfeTypes';
import { parseInboundNfeXml } from '../../utils/inboundXmlParser';
import {
  normalizeAdditionalCost,
  normalizeAdditionalCosts,
  normalizeInvoiceItem,
  toInboundInvoiceStatus,
} from '../inboundNormalizationService';

const resolveFreightPercent = (valorFrete: unknown, valorProdutos: unknown): number => {
  const productsTotal = Number(valorProdutos || 0);
  if (productsTotal <= 0) return 0;
  return Number(((Number(valorFrete || 0) / productsTotal) * 100).toFixed(4));
};

export const reconcileInboundRowItems = (row: any): InboundInvoiceItem[] => {
  const sources: any[][] = [];
  if (Array.isArray(row.inbound_invoice_items) && row.inbound_invoice_items.length > 0)
    sources.push(row.inbound_invoice_items);
  if (Array.isArray(row.itens) && row.itens.length > 0) sources.push(row.itens);
  if (row.raw_extraction?.items && Array.isArray(row.raw_extraction.items))
    sources.push(row.raw_extraction.items);
  if (row.raw_extraction?.itens && Array.isArray(row.raw_extraction.itens))
    sources.push(row.raw_extraction.itens);
  if (row.xml_conteudo) {
    try {
      const parsedFromXml = parseInboundNfeXml(row.xml_conteudo);
      if (parsedFromXml.items && parsedFromXml.items.length > 0)
        sources.push(parsedFromXml.items);
    } catch {
      /* no-op: intencionalmente silencioso */
    }
  }

  const maxLen = Math.max(0, ...sources.map((s) => s.length));
  const childItems: InboundInvoiceItem[] = [];

  for (let idx = 0; idx < maxLen; idx++) {
    const candidates = sources.map((s) => s[idx]).filter(Boolean);
    const normalized = candidates.map((c) => normalizeInvoiceItem(c, idx));

    const desc =
      normalized
        .map((c) => c.productDescription)
        .find((d) => d && d !== 'Item sem descrição') ||
      normalized[0]?.productDescription ||
      'Item sem descrição';
    const code =
      normalized.map((c) => c.productCode).find((c) => c && c.trim() !== '') ||
      normalized[0]?.productCode ||
      '';
    const qty =
      normalized.map((c) => c.quantity).find((q) => q > 0) || normalized[0]?.quantity || 0;
    const uCost =
      normalized.map((c) => c.unitCost).find((u) => u > 0) || normalized[0]?.unitCost || 0;
    const tCost =
      normalized.map((c) => c.totalCost).find((t) => t > 0) ||
      normalized[0]?.totalCost ||
      qty * uCost;
    const ncm =
      normalized.map((c) => c.ncm).find((n) => n && n.trim() !== '') || normalized[0]?.ncm || '';
    const cfop =
      normalized.map((c) => c.cfop).find((c) => c && c.trim() !== '') ||
      normalized[0]?.cfop ||
      '';
    const unit =
      normalized.map((c) => c.unit).find((u) => u && u.trim() !== '') ||
      normalized[0]?.unit ||
      'UN';

    const matchedProductId = normalized.map((c) => c.matchedProductId).find(Boolean);
    const matchedVariationId = normalized.map((c) => c.matchedVariationId).find(Boolean);
    const productErpName = normalized.map((c) => c.productErpName).find(Boolean);
    const linkedProductCode = normalized.map((c) => c.linkedProductCode).find(Boolean);

    childItems.push({
      ...normalized[0],
      itemNumber: idx + 1,
      productDescription: desc,
      productCode: code,
      quantity: qty,
      unitCost: uCost,
      totalCost: tCost,
      ncm,
      cfop,
      unit,
      matchedProductId,
      matchedVariationId,
      productErpName,
      linkedProductCode,
    });
  }

  return childItems;
};

export const mapSupabaseInboundInvoicePageRow = (row: any): InboundInvoice => {
  const childItems = reconcileInboundRowItems(row);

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
    recipientCnpj: row.destinatario_cnpj || '',
    recipientName: row.destinatario_nome || '',
    totalProducts: Number(row.valor_produtos || 0),
    totalFreight: Number(row.valor_frete || 0),
    totalIpi: Number(row.valor_ipi || 0),
    totalDiscount: Number(row.valor_desconto || 0),
    totalInsurance: Number(row.valor_seguro || 0),
    totalOtherExpenses: Number(row.outras_despesas || 0),
    additionalFreight: row.additional_freight
      ? normalizeAdditionalCost(row.additional_freight)
      : undefined,
    additionalCosts: normalizeAdditionalCosts(row.additional_costs),
    additionalCostsTotal: Number(row.additional_costs_total || 0),
    additionalCostAllocations: Array.isArray(row.additional_cost_allocations)
      ? row.additional_cost_allocations
      : [],
    totalIcms: Number(row.valor_icms || 0),
    totalIcmsSt: Number(row.valor_icms_st || 0),
    freightPercent: resolveFreightPercent(row.valor_frete, row.valor_produtos),
    entryExitAt: row.data_saida_entrada || undefined,
    operationNature: row.natureza_operacao || undefined,
    model: row.modelo || undefined,
    protocol: row.protocolo || undefined,
    additionalInfo: row.informacoes_adicionais || undefined,
    originalDocumentPath: row.documento_original_path || undefined,
    originalDocumentMime: row.documento_original_mime || undefined,
    extractionWarnings: Array.isArray(row.extraction_warnings) ? row.extraction_warnings : [],
    extractionConfidence: row.extraction_confidence || {},
    extractionStatus: row.extraction_status || 'completed',
    processedAt: row.extraction_processed_at || undefined,
    aiModel: row.extraction_ai_model || undefined,
    rawExtraction: row.raw_extraction || undefined,
    totalInvoice: Number(row.valor_total || 0),
    status: toInboundInvoiceStatus(row.status_recebimento),
    itemsCount: childItems.length,
    receiptId: row.receipt_id,
    receivedAt: row.updated_at,
    rawXml: row.xml_conteudo,
    items: childItems,
    createdAt: row.created_at,
  };
};

export const mapDuplicateKeyInboundInvoiceRow = (data: any): InboundInvoice => ({
  id: data.id,
  nfeKey: data.chave_acesso || '',
  nfeNumber: String(data.numero_nfe || ''),
  series: data.series || data.serie || '1',
  issuedAt: data.data_emissao,
  emitterCnpj: data.emitente_cnpj || '',
  emitterName: data.emitente_nome || '',
  emitterTradeName: data.emitente_fantasia,
  emitterIe: data.emitente_ie || undefined,
  emitterAddress: data.emitente_endereco || {},
  supplierId: data.supplier_id || undefined,
  recipientCnpj: data.destinatario_cnpj || '',
  recipientName: data.destinatario_nome || '',
  totalProducts: Number(data.valor_produtos || 0),
  totalFreight: Number(data.valor_frete || 0),
  totalIpi: Number(data.valor_ipi || 0),
  totalDiscount: Number(data.valor_desconto || 0),
  totalInsurance: Number(data.valor_seguro || 0),
  totalOtherExpenses: Number(data.outras_despesas || 0),
  totalIcms: Number(data.valor_icms || 0),
  totalIcmsSt: Number(data.valor_icms_st || 0),
  freightPercent: resolveFreightPercent(data.valor_frete, data.valor_produtos),
  entryExitAt: data.data_saida_entrada || undefined,
  operationNature: data.natureza_operacao || undefined,
  model: data.modelo || undefined,
  protocol: data.protocolo || undefined,
  additionalInfo: data.informacoes_adicionais || undefined,
  totalInvoice: Number(data.valor_total || 0),
  status: toInboundInvoiceStatus(data.status_recebimento),
  itemsCount: Array.isArray(data.itens) ? data.itens.length : 0,
  receiptId: data.receipt_id,
  receivedAt: data.updated_at,
  rawXml: data.xml_conteudo,
  items: Array.isArray(data.itens) ? data.itens : [],
  createdAt: data.created_at,
});

export const hydrateDuplicateKeyInvoiceItems = async (result: InboundInvoice) => {
  try {
    const { data: itemRows, error: itemError } = await supabase
      .from('inbound_invoice_items')
      .select('*')
      .eq('inbound_invoice_id', result.id)
      .order('item_index', { ascending: true });

    if (!itemError && itemRows && itemRows.length > 0) {
      result.items = itemRows.map((r, idx) => normalizeInvoiceItem(r, idx));
      result.itemsCount = itemRows.length;
    } else if (Array.isArray(result.items)) {
      result.items = result.items.map((r: any, idx: number) => normalizeInvoiceItem(r, idx));
    }
  } catch (err) {
    console.warn('Fallback ativado para itens de inbound_invoice:', err);
  }
};

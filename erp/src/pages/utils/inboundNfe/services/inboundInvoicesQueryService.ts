import { supabase } from '../../supabaseConfig';
import { InboundInvoice, InboundInvoiceItem } from '../types/inboundNfeTypes';
import { parseInboundNfeXml } from '../utils/inboundXmlParser';
import { DateFilterConfig } from '../../../App/Stock/InboundInvoices/components/InboundInvoicesHeader';
import { isValidUuid } from '../../shared/uuidUtils';
import {
  buildPostgrestAccentInsensitiveOrFilter,
  buildAccentInsensitiveWordsRegex,
} from '../../../../../../shared-utils/core/searchText';
import { matchesSearchText } from '@/pages/utils/textUtils';
import { normalizeFiscalIdentifier } from '../../../../../../shared-utils/fiscalIdentifiers';
import {
  getSupplierStockOriginsFromRelation,
  isSalvadosOnlySupplier,
} from '../../../../../../shared-utils/productSupplierStockOrigin';
import { markInboundInvoiceItemsNotApplicable } from '../../../../../../shared-utils/inboundInvoiceSupplierRules';
import {
  getCurrentInboundInvoiceMappingItems,
  getInboundInvoiceSupplierCodes,
  getInboundSupplierMappingKey,
  normalizeInboundSupplierProductCode,
  type GlobalInboundSupplierItemMapping,
} from '../../../../../../shared-utils/inboundInvoiceMappingState';
import {
  getMonthDateBounds,
  getCurrentYearMonthStr,
  getPreviousYearMonthStr,
  getYearDateBounds,
  getCurrentYearStr,
  getPreviousYearStr,
} from './inboundInvoicesFilters';
import { getLocalInvoices, isSampleInvoice } from './inboundInvoicesCache';
import {
  normalizeInvoiceItem,
  normalizeAdditionalCost,
  normalizeAdditionalCosts,
  toInboundInvoiceStatus,
} from './inboundInvoicesMapper';
import { resolveMissingSupplierOrigins } from './inboundInvoicesSupplierOrigins';
import { findLocalOnlyInboundInvoices } from './inboundInvoicesLocalCacheReconciliation';

export interface FetchInboundInvoicesOptions {
  page?: number;
  pageSize?: number;
  searchTerm?: string;
  dateFilter?: DateFilterConfig;
}

export interface FetchInboundInvoicesResult {
  invoices: InboundInvoice[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const fetchInboundInvoicesPage = async (
  options?: FetchInboundInvoicesOptions
): Promise<FetchInboundInvoicesResult> => {
  const page = options?.page ?? 1;
  const pageSize = options?.pageSize ?? 15;
  const searchTerm = (options?.searchTerm || '').trim();
  const dateFilter = options?.dateFilter;

  let startDate: string | null = null;
  let endDate: string | null = null;

  if (dateFilter) {
    if (dateFilter.mode === 'current_month') {
      const bounds = getMonthDateBounds(getCurrentYearMonthStr());
      if (bounds) {
        startDate = bounds.start;
        endDate = bounds.end;
      }
    } else if (dateFilter.mode === 'previous_month') {
      const bounds = getMonthDateBounds(getPreviousYearMonthStr());
      if (bounds) {
        startDate = bounds.start;
        endDate = bounds.end;
      }
    } else if (dateFilter.mode === 'current_year') {
      const bounds = getYearDateBounds(getCurrentYearStr());
      if (bounds) {
        startDate = bounds.start;
        endDate = bounds.end;
      }
    } else if (dateFilter.mode === 'previous_year') {
      const bounds = getYearDateBounds(getPreviousYearStr());
      if (bounds) {
        startDate = bounds.start;
        endDate = bounds.end;
      }
    } else if (dateFilter.mode === 'custom_month') {
      const bounds = getMonthDateBounds(dateFilter.customMonth || getCurrentYearMonthStr());
      if (bounds) {
        startDate = bounds.start;
        endDate = bounds.end;
      }
    } else if (dateFilter.mode === 'custom_range') {
      const startBounds = getMonthDateBounds(dateFilter.startMonth || getPreviousYearMonthStr());
      const endBounds = getMonthDateBounds(dateFilter.endMonth || getCurrentYearMonthStr());
      if (startBounds) startDate = startBounds.start;
      if (endBounds) endDate = endBounds.end;
    }
  }

  const local = getLocalInvoices().filter((inv) => !isSampleInvoice(inv));

  try {
    const cleanNum = searchTerm.replace(/\D/g, '');
    // Chave de acesso NF-e tem exatamente 44 dígitos.
    // Quando detectada, ignora filtro de data — a chave é identificador único global.
    const isAccessKeySearch = cleanNum.length === 44;

    let query = supabase
      .from('inbound_invoices')
      .select('*, inbound_invoice_items(*), supplier:people(stock_origins)', { count: 'exact' });

    if (!isAccessKeySearch) {
      if (startDate) {
        query = query.gte('data_emissao', startDate);
      }
      if (endDate) {
        query = query.lte('data_emissao', endDate);
      }
    }

    if (searchTerm) {
      if (isAccessKeySearch) {
        // Busca exata pela chave (sem wildcards laterais desnecessários, mas mantém ilike para compatibilidade)
        query = query.or(`chave_acesso.ilike.%${cleanNum}%,chave_acesso.eq.${cleanNum}`);
      } else if (cleanNum.length > 0) {
        const filters = [
          buildPostgrestAccentInsensitiveOrFilter(['emitente_nome'], searchTerm),
          buildPostgrestAccentInsensitiveOrFilter(['chave_acesso'], cleanNum),
          buildPostgrestAccentInsensitiveOrFilter(['emitente_cnpj'], searchTerm),
        ];
        const number = Number(searchTerm);
        if (/^\d+$/.test(searchTerm) && Number.isSafeInteger(number) && number <= 2147483647) {
          filters.push(`numero_nfe.eq.${number}`);
        }
        query = query.or(filters.join(','));
      } else {
        query = query.filter('emitente_nome', 'imatch', buildAccentInsensitiveWordsRegex(searchTerm));
      }
    }

    query = query.order('data_emissao', { ascending: false });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;

    if (!error && data) {
      const mappingKeys = new Map<string, { supplier_id: string; supplier_product_code: string }>();
      for (const row of data as any[]) {
        for (const key of getInboundInvoiceSupplierCodes(row)) {
          mappingKeys.set(getInboundSupplierMappingKey(key.supplier_id, key.supplier_product_code), key);
        }
      }
      let globalMappings = new Map<string, GlobalInboundSupplierItemMapping>();
      if (mappingKeys.size) {
        const { data: mappingRows, error: mappingError } = await (supabase as any).rpc(
          'find_inbound_supplier_item_mappings',
          { p_keys: [...mappingKeys.values()] }
        );
        if (mappingError) throw mappingError;
        globalMappings = new Map(
          ((mappingRows || []) as GlobalInboundSupplierItemMapping[]).map((mapping) => [
            getInboundSupplierMappingKey(mapping.supplier_id, mapping.supplier_product_code),
            mapping,
          ])
        );
      }

      const mapped: InboundInvoice[] = data
        .filter(
          (row: any) =>
            !isSampleInvoice({
              id: row.id,
              nfeKey: row.chave_acesso,
              nfeNumber: String(row.numero_nfe || ''),
              emitterCnpj: row.emitente_cnpj,
            })
        )
        .map((row: any) => {
          const supplierStockOrigins = getSupplierStockOriginsFromRelation(row.supplier);
          let factItems: any[] = [];
          if (Array.isArray(row.inbound_invoice_items) && row.inbound_invoice_items.length > 0) {
            factItems = row.inbound_invoice_items.map((item: any) => ({
              ...(item.raw_item && typeof item.raw_item === 'object' ? item.raw_item : {}),
              ...item,
            }));
          } else if (Array.isArray(row.itens) && row.itens.length > 0) {
            factItems = row.itens;
          } else if (Array.isArray(row.raw_extraction?.items) && row.raw_extraction.items.length > 0) {
            factItems = row.raw_extraction.items;
          } else if (Array.isArray(row.raw_extraction?.itens) && row.raw_extraction.itens.length > 0) {
            factItems = row.raw_extraction.itens;
          } else if (row.xml_conteudo) {
            try {
              factItems = parseInboundNfeXml(row.xml_conteudo).items || [];
            } catch {
              factItems = [];
            }
          }

          const mappingItems = getCurrentInboundInvoiceMappingItems(
            { ...row, itens: factItems, inbound_invoice_items: [] },
            isSalvadosOnlySupplier(supplierStockOrigins) ? new Map() : globalMappings
          );
          const childItems: InboundInvoiceItem[] = [];
          for (const [index, source] of factItems.entries()) {
            const normalized = normalizeInvoiceItem(source, index);
            const mappingItem = mappingItems.find(
              (item) => item.itemNumber === normalized.itemNumber
                && normalizeInboundSupplierProductCode(item.productCode) === normalizeInboundSupplierProductCode(normalized.productCode)
            );
            childItems.push({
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
            });
          }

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
            supplierStockOrigins,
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
            freightPercent:
              Number(row.valor_produtos || 0) > 0
                ? Number(
                    (
                      (Number(row.valor_frete || 0) / Number(row.valor_produtos || 0)) *
                      100
                    ).toFixed(4)
                  )
                : 0,
            entryExitAt: row.data_saida_entrada || undefined,
            operationNature: row.natureza_operacao || undefined,
            model: row.modelo || undefined,
            environment: row.ambiente === 1 || row.ambiente === 2 ? row.ambiente : undefined,
            protocol: row.protocolo || undefined,
            additionalInfo: row.informacoes_adicionais || undefined,
            originalDocumentPath: row.documento_original_path || undefined,
            originalDocumentMime: row.documento_original_mime || undefined,
            extractionWarnings: Array.isArray(row.extraction_warnings)
              ? row.extraction_warnings
              : [],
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
            items: isSalvadosOnlySupplier(supplierStockOrigins)
              ? markInboundInvoiceItemsNotApplicable(childItems)
              : childItems,
            createdAt: row.created_at,
          };
        });

      let matchingLocal = local;

      if (!isAccessKeySearch) {
        if (startDate) {
          matchingLocal = matchingLocal.filter((inv) => !inv.issuedAt || inv.issuedAt >= startDate!);
        }
        if (endDate) {
          matchingLocal = matchingLocal.filter((inv) => !inv.issuedAt || inv.issuedAt <= endDate!);
        }
      }
      if (searchTerm) {
        const cleanNumLocal = searchTerm.replace(/\D/g, '');
        matchingLocal = matchingLocal.filter(
          (inv) =>
            matchesSearchText(inv.emitterName, searchTerm) ||
            Boolean(cleanNumLocal && (inv.nfeKey || '').includes(cleanNumLocal)) ||
            matchesSearchText(inv.nfeNumber, searchTerm)
        );
      }

      const localOnly = await findLocalOnlyInboundInvoices(matchingLocal, mapped);
      const remoteCount = count ?? mapped.length;
      const localStart = Math.max(0, from - remoteCount);
      const localEnd = Math.max(0, from + pageSize - remoteCount);
      const combined = await resolveMissingSupplierOrigins([
        ...mapped,
        ...localOnly.slice(localStart, localEnd),
      ]);
      const totalItemsCount = remoteCount + localOnly.length;
      const calculatedTotalPages = Math.ceil(totalItemsCount / pageSize) || 1;

      return {
        invoices: combined,
        totalCount: totalItemsCount,
        page,
        pageSize,
        totalPages: calculatedTotalPages,
      };
    }
  } catch (err) {
    console.warn('Fallback para cache local de notas fiscais de entrada:', err);
  }

  // Fallback Local Cache
  let filteredLocal = local;
  if (startDate) {
    filteredLocal = filteredLocal.filter((inv) => !inv.issuedAt || inv.issuedAt >= startDate!);
  }
  if (endDate) {
    filteredLocal = filteredLocal.filter((inv) => !inv.issuedAt || inv.issuedAt <= endDate!);
  }
  if (searchTerm) {
    const cleanNumLocal = searchTerm.replace(/\D/g, '');
    filteredLocal = filteredLocal.filter(
      (inv) =>
        matchesSearchText(inv.emitterName, searchTerm) ||
        Boolean(cleanNumLocal && (inv.nfeKey || '').includes(cleanNumLocal)) ||
        matchesSearchText(inv.nfeNumber, searchTerm)
    );
  }

  const totalCount = filteredLocal.length;
  const totalPages = Math.ceil(totalCount / pageSize) || 1;
  const startIndex = (page - 1) * pageSize;
  const paginatedInvoices = await resolveMissingSupplierOrigins(
    filteredLocal.slice(startIndex, startIndex + pageSize)
  );

  return {
    invoices: paginatedInvoices,
    totalCount,
    page,
    pageSize,
    totalPages,
  };
};

export const fetchInboundInvoices = async (): Promise<InboundInvoice[]> => {
  const res = await fetchInboundInvoicesPage({ page: 1, pageSize: 1000 });
  return res.invoices;
};

export const fetchInboundReceiptHistoryItems = async (receiptId: string) => {
  if (!isValidUuid(receiptId)) return [];
  const { data, error } = await supabase
    .from('goods_receipt_items')
    .select('item_index, product_id, variation_id, description, quantity, item_snapshot')
    .eq('receipt_id', receiptId)
    .order('item_index', { ascending: true });
  if (error) throw error;
  return (data || []).map((row: any) => ({
    itemIndex: Number(row.item_index),
    productId: row.product_id || undefined,
    variationId: row.variation_id || undefined,
    description: String(row.description || 'Item sem descrição'),
    quantity: Number(row.quantity || 0),
    snapshot: row.item_snapshot && typeof row.item_snapshot === 'object' ? row.item_snapshot : {},
  }));
};

export const checkInboundInvoiceKeyExists = async (
  nfeKey: string,
  currentInvoiceId?: string
): Promise<InboundInvoice | null> => {
  const cleanKey = normalizeFiscalIdentifier(nfeKey);
  if (cleanKey.length !== 44) return null;

  const local = getLocalInvoices().filter((inv) => !isSampleInvoice(inv));
  const localMatch = local.find(
    (inv) => normalizeFiscalIdentifier(inv.nfeKey) === cleanKey && (!currentInvoiceId || inv.id !== currentInvoiceId)
  );

  try {
    let query = supabase
      .from('inbound_invoices')
      .select('*, supplier:people(stock_origins)')
      .eq('chave_acesso', cleanKey);

    if (currentInvoiceId && isValidUuid(currentInvoiceId)) {
      query = query.neq('id', currentInvoiceId);
    }

    const { data, error } = await query.maybeSingle();
    if (error) throw new Error(`Não foi possível conferir a chave da NF-e: ${error.message}`);
    if (data) {
      const result: InboundInvoice = {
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
        supplierStockOrigins: getSupplierStockOriginsFromRelation(data.supplier),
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
        freightPercent:
          Number(data.valor_produtos || 0) > 0
            ? Number(
                ((Number(data.valor_frete || 0) / Number(data.valor_produtos || 0)) * 100).toFixed(
                  4
                )
              )
            : 0,
        entryExitAt: data.data_saida_entrada || undefined,
        operationNature: data.natureza_operacao || undefined,
        model: data.modelo || undefined,
        environment: data.ambiente === 1 || data.ambiente === 2 ? data.ambiente : undefined,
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
      };

      // Leitura de itens estruturados de inbound_invoice_items com fallback no JSONB legado
      try {
        const { data: itemRows, error: itemError } = await supabase
          .from('inbound_invoice_items')
          .select('*')
          .eq('invoice_id', data.id)
          .order('item_number', { ascending: true });

        if (itemError) throw new Error(`Não foi possível conferir os itens já salvos: ${itemError.message}`);
        if (itemRows && itemRows.length > 0) {
          result.items = itemRows.map((r, idx) => normalizeInvoiceItem(r, idx));
          result.itemsCount = itemRows.length;
        } else if (Array.isArray(result.items)) {
          result.items = result.items.map((r, idx) => normalizeInvoiceItem(r, idx));
        }
      } catch (err) {
        console.warn('Erro ao conferir os itens já salvos da NF de entrada:', err);
        throw err;
      }

      return isSalvadosOnlySupplier(result.supplierStockOrigins)
        ? { ...result, items: markInboundInvoiceItemsNotApplicable(result.items) }
        : result;
    }
  } catch (err) {
    console.warn('Erro ao consultar duplicidade de chave de acesso:', err);
    throw err;
  }

  return localMatch || null;
};

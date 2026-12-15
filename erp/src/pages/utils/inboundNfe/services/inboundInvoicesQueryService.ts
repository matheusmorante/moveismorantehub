import {
  buildAccentInsensitiveWordsRegex,
  buildPostgrestAccentInsensitiveOrFilter,
} from '../../../../../../shared-utils/core/searchText';
import { normalizeFiscalIdentifier } from '../../../../../../shared-utils/fiscalIdentifiers';
import { markInboundInvoiceItemsNotApplicable } from '../../../../../../shared-utils/inboundInvoiceSupplierRules';
import { isSalvadosOnlySupplier } from '../../../../../../shared-utils/productSupplierStockOrigin';
import type { DateFilterConfig } from '../../../App/Stock/InboundInvoices/components/InboundInvoicesHeader';
import { isValidUuid } from '../../shared/uuidUtils';
import { supabase } from '../../supabaseConfig';
import type { InboundInvoice } from '../types/inboundNfeTypes';
import { getLocalInvoices, isSampleInvoice } from './inboundInvoicesCache';
import { findLocalOnlyInboundInvoices } from './inboundInvoicesLocalCacheReconciliation';
import { normalizeInvoiceItem } from './inboundInvoicesMapper';
import { resolveMissingSupplierOrigins } from './inboundInvoicesSupplierOrigins';
import {
  fetchInboundSupplierMappingsMap,
  mapInboundInvoiceListRow,
  mapSingleInboundInvoiceKeyCheckRow,
} from './queries/inboundInvoiceRowMapper';
import {
  filterLocalInboundInvoices,
  resolveInboundInvoicesDateBounds,
} from './queries/inboundInvoicesDateAndSearchHelpers';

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
  const { startDate, endDate } = resolveInboundInvoicesDateBounds(options?.dateFilter);
  const local = getLocalInvoices().filter((inv) => !isSampleInvoice(inv));

  try {
    const cleanNum = searchTerm.replace(/\D/g, '');
    // Chave de acesso NF-e tem exatamente 44 dígitos e ignora filtro de data.
    const isAccessKeySearch = cleanNum.length === 44;

    let query = supabase
      .from('inbound_invoices')
      .select('*, inbound_invoice_items(*), supplier:people(stock_origins)', { count: 'exact' });

    if (!isAccessKeySearch) {
      if (startDate) query = query.gte('data_emissao', startDate);
      if (endDate) query = query.lte('data_emissao', endDate);
    }

    if (searchTerm) {
      if (isAccessKeySearch) {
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

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const { data, error, count } = await query
      .order('data_emissao', { ascending: false })
      .range(from, to);

    if (!error && data) {
      const globalMappings = await fetchInboundSupplierMappingsMap(data as any[]);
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
        .map((row: any) => mapInboundInvoiceListRow(row, globalMappings));

      const matchingLocal = filterLocalInboundInvoices(local, {
        searchTerm,
        startDate,
        endDate,
        ignoreDateBounds: isAccessKeySearch,
      });

      const localOnly = await findLocalOnlyInboundInvoices(matchingLocal, mapped);
      const remoteCount = count ?? mapped.length;
      const localStart = Math.max(0, from - remoteCount);
      const localEnd = Math.max(0, from + pageSize - remoteCount);
      const combined = await resolveMissingSupplierOrigins([
        ...mapped,
        ...localOnly.slice(localStart, localEnd),
      ]);
      const totalCount = remoteCount + localOnly.length;

      return {
        invoices: combined,
        totalCount,
        page,
        pageSize,
        totalPages: Math.ceil(totalCount / pageSize) || 1,
      };
    }
  } catch (err) {
    console.warn('Fallback para cache local de notas fiscais de entrada:', err);
  }

  const filteredLocal = filterLocalInboundInvoices(local, {
    searchTerm,
    startDate,
    endDate,
  });
  const totalCount = filteredLocal.length;
  const startIndex = (page - 1) * pageSize;
  const paginatedInvoices = await resolveMissingSupplierOrigins(
    filteredLocal.slice(startIndex, startIndex + pageSize)
  );

  return {
    invoices: paginatedInvoices,
    totalCount,
    page,
    pageSize,
    totalPages: Math.ceil(totalCount / pageSize) || 1,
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
    (inv) =>
      normalizeFiscalIdentifier(inv.nfeKey) === cleanKey &&
      (!currentInvoiceId || inv.id !== currentInvoiceId)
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
      const result = mapSingleInboundInvoiceKeyCheckRow(data);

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

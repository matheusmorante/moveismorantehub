import { supabase } from '../../supabaseConfig';
import { InboundInvoice } from '../types/inboundNfeTypes';
import { DateFilterConfig } from '../../../App/Stock/InboundInvoices/components/InboundInvoicesHeader';
import { isValidUuid } from '../../shared/uuidUtils';
import {
  buildPostgrestAccentInsensitiveOrFilter,
  buildAccentInsensitiveWordsRegex,
} from '../../../../../../shared-utils/core/searchText';
import { getLocalInvoices } from './inboundCacheService';
import { isSampleInvoice } from './inboundNormalizationService';
import {
  filterLocalInboundInvoices,
  resolveInboundDateFilterBounds,
} from './queries/inboundDateFilterBounds';
import {
  hydrateDuplicateKeyInvoiceItems,
  mapDuplicateKeyInboundInvoiceRow,
  mapSupabaseInboundInvoicePageRow,
} from './queries/inboundQueryRowMapper';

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
  const { startDate, endDate } = resolveInboundDateFilterBounds(options?.dateFilter);
  const local = getLocalInvoices().filter((inv) => !isSampleInvoice(inv));

  try {
    const cleanNum = searchTerm.replace(/\D/g, '');
    // Chave de acesso NF-e tem exatamente 44 dígitos.
    // Quando detectada, ignora filtro de data — a chave é identificador único global.
    const isAccessKeySearch = cleanNum.length === 44;

    let query = supabase
      .from('inbound_invoices')
      .select('*, inbound_invoice_items(*)', { count: 'exact' });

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
        .map(mapSupabaseInboundInvoicePageRow);

      const remoteKeysAndIds = new Set(
        mapped.flatMap((inv) => [inv.nfeKey, inv.id].filter(Boolean))
      );
      const localOnly = filterLocalInboundInvoices(
        local.filter((inv) =>
          inv.nfeKey ? !remoteKeysAndIds.has(inv.nfeKey) : !remoteKeysAndIds.has(inv.id)
        ),
        { startDate, endDate, searchTerm, ignoreDateFilter: isAccessKeySearch }
      );

      const combined = [...mapped, ...localOnly];
      const totalItemsCount = (count ?? mapped.length) + localOnly.length;

      return {
        invoices: combined,
        totalCount: totalItemsCount,
        page,
        pageSize,
        totalPages: Math.ceil(totalItemsCount / pageSize) || 1,
      };
    }
  } catch (err) {
    console.warn('Fallback para cache local de notas fiscais de entrada:', err);
  }

  const filteredLocal = filterLocalInboundInvoices(local, { startDate, endDate, searchTerm });
  const totalCount = filteredLocal.length;
  const startIndex = (page - 1) * pageSize;

  return {
    invoices: filteredLocal.slice(startIndex, startIndex + pageSize),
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

export const checkInboundInvoiceKeyExists = async (
  nfeKey: string,
  currentInvoiceId?: string
): Promise<InboundInvoice | null> => {
  const cleanKey = (nfeKey || '').replace(/\D/g, '');
  if (cleanKey.length !== 44) return null;

  const local = getLocalInvoices().filter((inv) => !isSampleInvoice(inv));
  const localMatch = local.find(
    (inv) => inv.nfeKey === cleanKey && (!currentInvoiceId || inv.id !== currentInvoiceId)
  );
  if (localMatch) return localMatch;

  try {
    let query = supabase.from('inbound_invoices').select('*').eq('chave_acesso', cleanKey);
    if (currentInvoiceId && isValidUuid(currentInvoiceId)) {
      query = query.neq('id', currentInvoiceId);
    }

    const { data, error } = await query.maybeSingle();
    if (!error && data) {
      const result = mapDuplicateKeyInboundInvoiceRow(data);
      await hydrateDuplicateKeyInvoiceItems(result);
      return result;
    }
  } catch (err) {
    console.warn('Erro ao consultar duplicidade de chave de acesso:', err);
  }

  return null;
};

import { supabase } from '../../supabaseConfig';
import { isValidUuid } from '../../shared/uuidUtils';
import type { InboundInvoice } from '../types/inboundNfeTypes';
import { ACCESS_KEY_PATTERN, normalizeFiscalIdentifier } from '../../../../../../shared-utils/fiscalIdentifiers';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';

const LOOKUP_BATCH_SIZE = 40;
const invoiceId = (invoice: InboundInvoice) => String(invoice.id || '').trim().toLowerCase();
const invoiceKey = (invoice: InboundInvoice) => normalizeFiscalIdentifier(invoice.nfeKey);

export async function findLocalOnlyInboundInvoices(
  localInvoices: InboundInvoice[],
  currentPage: InboundInvoice[],
): Promise<InboundInvoice[]> {
  const remoteIds = new Set(currentPage.map(invoiceId).filter(Boolean));
  const remoteKeys = new Set(currentPage.map(invoiceKey).filter(Boolean));
  const candidates = localInvoices.filter((invoice) =>
    !remoteIds.has(invoiceId(invoice)) && !remoteKeys.has(invoiceKey(invoice))
  );

  const controller = new AbortController();
  try {
    const checked = await withTimeout((async () => {
      for (let index = 0; index < candidates.length; index += LOOKUP_BATCH_SIZE) {
        const batch = candidates.slice(index, index + LOOKUP_BATCH_SIZE);
        const ids = [...new Set(batch.map(invoiceId).filter(isValidUuid))];
        const keys = [...new Set(batch.map(invoiceKey).filter((key) => ACCESS_KEY_PATTERN.test(key)))];
        const filters = [
          ids.length ? `id.in.(${ids.join(',')})` : '',
          keys.length ? `chave_acesso.in.(${keys.join(',')})` : '',
        ].filter(Boolean);
        if (!filters.length) continue;

        const { data, error } = await supabase
          .from('inbound_invoices')
          .select('id,chave_acesso')
          .or(filters.join(','))
          .abortSignal(controller.signal);
        if (error) throw error;
        if (!Array.isArray(data)) throw new Error('A conferência das notas em cache não foi confirmada.');
        for (const row of data) {
          if (row.id) remoteIds.add(String(row.id).toLowerCase());
          if (row.chave_acesso) remoteKeys.add(normalizeFiscalIdentifier(row.chave_acesso));
        }
      }
      return true;
    })(), 15_000, false, 'entrada:conferir-notas-em-cache');
    if (!checked) throw new Error('A conferência das notas em cache excedeu o prazo.');
  } finally {
    controller.abort();
  }

  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  return candidates.filter((invoice) => {
    const id = invoiceId(invoice);
    const key = invoiceKey(invoice);
    if ((id && (remoteIds.has(id) || seenIds.has(id))) || (key && (remoteKeys.has(key) || seenKeys.has(key)))) {
      return false;
    }
    if (id) seenIds.add(id);
    if (key) seenKeys.add(key);
    return true;
  });
}

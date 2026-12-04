import { z } from 'zod';
import { matchesSearchText } from './core/searchText';

export const INBOUND_INVOICE_ITEM_SEARCH_MIN_LENGTH = 3;
export const INBOUND_INVOICE_ITEM_SEARCH_DEBOUNCE_MS = 300;

export const hasEnoughInboundInvoiceItemSearchCharacters = (query: string): boolean =>
  Array.from(query.trim().replace(/\s/g, '')).length >= INBOUND_INVOICE_ITEM_SEARCH_MIN_LENGTH;

export const inboundInvoiceItemSearchFormSchema = z.object({
  query: z.string().refine((query) => {
    return query.trim().length === 0 || hasEnoughInboundInvoiceItemSearchCharacters(query);
  }, 'Digite pelo menos 3 caracteres para filtrar.'),
});

export interface InboundInvoiceSearchableItem {
  description?: string | null;
  productDescription?: string | null;
  additionalDescription?: string | null;
  additional_description?: string | null;
  observation?: string | null;
  observacao?: string | null;
  infAdProd?: string | null;
}

export const matchesInboundInvoiceItemSearch = (
  item: InboundInvoiceSearchableItem,
  query: string
): boolean => {
  if (!hasEnoughInboundInvoiceItemSearchCharacters(query)) return true;

  const searchableText = [
    item.productDescription,
    item.description,
    item.additionalDescription,
    item.additional_description,
    item.observation,
    item.observacao,
    item.infAdProd,
  ].filter(Boolean).join(' ');

  return matchesSearchText(searchableText, query);
};

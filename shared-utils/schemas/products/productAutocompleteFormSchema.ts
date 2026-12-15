import { z } from 'zod';

export const PRODUCT_AUTOCOMPLETE_DEBOUNCE_MS = 300;
export const PRODUCT_AUTOCOMPLETE_MAX_SUGGESTIONS = 5;

// Separadores e caracteres removidos pelo filtro do catálogo não formam um termo útil.
export const hasProductAutocompleteTerm = (text: string) =>
  text.normalize('NFC').replace(/[\s(),%_-]/g, '').length >= 3;

export const productAutocompleteFormSchema = z.object({
  query: z.string().trim().refine(hasProductAutocompleteTerm, 'Digite pelo menos três caracteres para buscar.'),
  supplierId: z.string().trim().min(1, 'Informe um fornecedor válido.').optional(),
  parentsOnly: z.boolean(), variationsOnly: z.boolean(), includeDeactivated: z.boolean(), excludeCombos: z.boolean(), compositionsOnly: z.boolean().default(false),
  allowedProductKinds: z.array(z.enum(['normal', 'salvado', 'usado'])).optional(),
});

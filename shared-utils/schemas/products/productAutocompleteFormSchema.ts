import { z } from 'zod';

export const PRODUCT_AUTOCOMPLETE_DEBOUNCE_MS = 300;
export const PRODUCT_AUTOCOMPLETE_MAX_SUGGESTIONS = 20;

export const productAutocompleteFormSchema = z.object({
  query: z.string().trim().min(3, 'Digite pelo menos três caracteres para buscar.'),
  supplierId: z.string().trim().min(1, 'Informe um fornecedor válido.').optional(),
  parentsOnly: z.boolean(), variationsOnly: z.boolean(), includeDeactivated: z.boolean(), excludeCombos: z.boolean(), compositionsOnly: z.boolean().default(false),
  allowedProductKinds: z.array(z.enum(['normal', 'salvado', 'usado'])).optional(),
});

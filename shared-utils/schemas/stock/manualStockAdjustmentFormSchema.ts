import { z } from 'zod';

/** Controlled form contract for setting a stock variation to an absolute balance. */
export const manualStockAdjustmentFormSchema = z
  .object({
    supplierId: z.string().trim().min(1, 'Selecione o fornecedor.'),
    supplierName: z.string().trim().min(1, 'Selecione o fornecedor.'),
    productId: z.string().trim().min(1, 'Selecione um produto.'),
    variationId: z.string().trim().min(1, 'Selecione uma variação.'),
    productDescription: z.string().trim().min(1, 'Produto não identificado.'),
    currentStock: z.number().int('O saldo atual não é válido.'),
    newDesiredStock: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Informe o novo saldo em unidades inteiras.')
      .refine(
        (value) => Number.isSafeInteger(Number(value)) && Number(value) <= 2_147_483_647,
        'O novo saldo ultrapassa o limite permitido.',
      ),
  })
  .transform((values) => ({
    ...values,
    newStock: Number(values.newDesiredStock),
  }))
  .superRefine((values, context) => {
    if (values.newStock === values.currentStock) {
      context.addIssue({
        code: 'custom',
        path: ['newDesiredStock'],
        message: 'O novo saldo é igual ao saldo atual.',
      });
    }
  })
  .transform((values) => ({
    ...values,
    type: 'balance' as const,
    quantity: values.newStock - values.currentStock,
    label: 'Ajuste manual de estoque',
    observation: `Ajuste manual de estoque | Fornecedor: ${values.supplierName}`,
  }));

export type ManualStockAdjustmentFormInput = z.input<typeof manualStockAdjustmentFormSchema>;
export type ManualStockAdjustmentFormOutput = z.output<typeof manualStockAdjustmentFormSchema>;

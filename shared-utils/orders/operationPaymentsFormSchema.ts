import { z } from 'zod';

const operationPaymentSchema = z.object({
  method: z.string(),
  amount: z.number().finite().nonnegative('O valor não pode ser negativo.'),
  fee: z.number().finite().nonnegative('A taxa não pode ser negativa.'),
  feeType: z.enum(['fixed', 'percentage']),
  status: z.string(),
  installments: z.number().int().positive().optional(),
  dueDate: z.string().optional(),
  paymentDate: z.string().optional(),
  fiscalCard: z.object({
    integrationType: z.enum(['1', '2']),
    acquirerCnpj: z.string().optional(),
    brand: z.string().optional(),
    authorization: z.string().optional(),
  }).optional(),
}).passthrough();

/** Rascunhos podem manter uma linha de pagamento incompleta; valores numéricos continuam validados. */
export const operationPaymentsFormSchema = z.object({
  payments: z.array(operationPaymentSchema),
});

export type OperationPaymentsFormValues = z.infer<typeof operationPaymentsFormSchema>;

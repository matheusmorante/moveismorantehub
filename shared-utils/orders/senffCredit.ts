/** Percentuais informados para o cartão Senff, por número de parcelas. */
const SENFF_RATES = [2.3, 4, 5.1, 6.3, 7.5, 8.7, 9.5, 10.7, 11.9, 13.1] as const;

export const SENFF_CREDIT_OPTIONS = SENFF_RATES.map((rate, index) => {
  const installments = index + 1;
  return {
    label: `Senff - Cartão de Crédito ${installments}x`,
    installments,
    rate,
  };
});

export const findSenffCreditOption = (method: string) =>
  SENFF_CREDIT_OPTIONS.find((option) => option.label === method);

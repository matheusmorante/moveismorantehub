import { z } from 'zod';

export const STATES = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'] as const;
const required = (max: number) => z.string().trim().min(1, 'Campo obrigatório').max(max, `Máximo de ${max} caracteres`);
const optional = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres`);
const uf = z.string().refine((value) => STATES.some((state) => state === value), 'Selecione uma UF');

export const creditApplicationSchema = z.object({
  full_name: required(150), cpf: optional(20).refine((value) => !value || value.replace(/\D/g, '').length === 11, 'Informe um CPF com 11 dígitos'),
  rg: required(40), birth_date: required(10).refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= new Date().toLocaleDateString('en-CA'), 'Informe uma data válida'),
  birth_uf: uf, rg_uf: uf, mother_name: required(150), sex: required(40), marital_status: optional(60), education_level: optional(80),
  postcode: required(15).refine((value) => value.replace(/\D/g, '').length === 8, 'Informe um CEP com 8 dígitos'),
  street: required(200), address_number: required(30), neighborhood: required(100), city: required(100), address_uf: uf,
  complement: required(150), residence_status: optional(80),
  phone_1: optional(30), phone_1_owner: optional(150), phone_2: optional(30), phone_2_owner: optional(150),
  employment_status: optional(80), occupation: required(120), company_name: optional(150),
  income: z.number().min(0).max(999999999999.99).nullable(),
  has_bank_account: z.enum(['', 'sim', 'nao']), bank_name: optional(100), bank_branch: optional(30),
});

export type CreditApplicationValues = z.infer<typeof creditApplicationSchema>;
export type CreditApplicationRecord = Omit<CreditApplicationValues, 'has_bank_account'> & {
  id: string; created_at: string; has_bank_account: boolean | null;
};
export type CreditApplicationSummary = Pick<CreditApplicationRecord, 'id' | 'full_name' | 'phone_1' | 'phone_2' | 'created_at'>;

export const emptyCreditApplication: CreditApplicationValues = {
  full_name: '', cpf: '', rg: '', birth_date: '', birth_uf: '', rg_uf: '', mother_name: '', sex: '',
  marital_status: '', education_level: '', postcode: '', street: '', address_number: '', neighborhood: '',
  city: '', address_uf: '', complement: '', residence_status: '', phone_1: '', phone_1_owner: '',
  phone_2: '', phone_2_owner: '', employment_status: '', occupation: '', company_name: '', income: null,
  has_bank_account: '', bank_name: '', bank_branch: '',
};

export function creditApplicationValues(record?: CreditApplicationRecord): CreditApplicationValues {
  if (!record) return { ...emptyCreditApplication };
  const values = { ...emptyCreditApplication };
  for (const key of Object.keys(values) as Array<keyof CreditApplicationValues>) {
    if (key === 'has_bank_account' || key === 'income') continue;
    (values[key] as string) = record[key] ?? '';
  }
  values.income = record.income == null ? null : Number(record.income);
  values.has_bank_account = record.has_bank_account == null ? '' : record.has_bank_account ? 'sim' : 'nao';
  return values;
}

export function creditApplicationPayload(values: CreditApplicationValues) {
  const result: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(values)) {
    result[key] = key === 'has_bank_account' ? (value === '' ? null : value === 'sim')
      : typeof value === 'string' ? value.trim() || null : value;
  }
  return result;
}

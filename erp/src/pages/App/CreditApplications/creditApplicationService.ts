import { supabase } from '@/pages/utils/supabaseConfig';
import { creditApplicationPayload, type CreditApplicationRecord, type CreditApplicationSummary, type CreditApplicationValues } from './creditApplicationModel';

export const CREDIT_PAGE_SIZE = 15;

export async function listCreditApplications(search: string, page: number, signal: AbortSignal) {
  const { data, count, error } = await supabase.rpc('search_credit_applications', { search_term: search }, { count: 'exact' })
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .range((page - 1) * CREDIT_PAGE_SIZE, page * CREDIT_PAGE_SIZE - 1).abortSignal(signal);
  if (error) throw error;
  return { rows: (data ?? []) as CreditApplicationSummary[], total: count ?? 0 };
}

export async function readCreditApplication(id: string) {
  const { data, error } = await supabase.from('credit_applications').select(
    'id,created_at,full_name,cpf,document_type,rg,birth_date,birth_uf,rg_uf,mother_name,sex,marital_status,education_level,postcode,street,address_number,neighborhood,city,address_uf,complement,residence_status,phone_1,phone_1_owner,phone_2,phone_2_owner,employment_status,occupation,company_name,service_time,commercial_phone,income,has_bank_account,bank_name,bank_branch'
  ).eq('id', id).single();
  if (error) throw error;
  return data as CreditApplicationRecord;
}

export async function saveCreditApplication(values: CreditApplicationValues, id?: string) {
  const payload = creditApplicationPayload(values);
  if (id) {
    const { data, error } = await supabase.from('credit_applications').update(payload).eq('id', id).select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Ficha não encontrada ou sem permissão para editar.');
    return;
  }
  const { error } = await supabase.from('credit_applications').insert(payload);
  if (error) throw error;
}

export async function deleteCreditApplication(id: string) {
  const { data, error } = await supabase.from('credit_applications').delete().eq('id', id).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Ficha não encontrada ou sem permissão para excluir.');
}

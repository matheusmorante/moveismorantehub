import { supabase } from '../../supabaseClient';
import { FinancialTransaction } from './mobileFinanceTypes';
import { DEFAULT_FINANCIAL_CATEGORIES, determineResultNature } from './mobileCategoryService';
import { normalizeSearchTerm } from '../../../../../shared-utils/core/searchText';

export interface PayableAccountsSearchOptions {
  mode: 'draft' | 'lookup' | 'payment';
  query?: string | null;
  supplier?: string | null;
  amount?: number | null;
}

export const fetchPayableAccounts = async (
  options: PayableAccountsSearchOptions
): Promise<FinancialTransaction[]> => {
  const query = normalizeSearchTerm(options.query || '');
  const supplier = normalizeSearchTerm(options.supplier || '');
  const amount = typeof options.amount === 'number' && Number.isFinite(options.amount) && options.amount > 0
    ? options.amount
    : null;
  const words = options.mode === 'lookup'
    ? query.split(' ').filter((word) => word.length > 3)
    : options.mode === 'payment' ? query.split(/\s+/).filter(Boolean) : [];
  const args = {
    p_mode: options.mode,
    p_query: query,
    p_supplier: supplier,
    p_words: words,
    p_amount: amount,
  };

  let { data, error } = await supabase.rpc('find_mobile_pending_payables', args);
  if (!error && data?.needs_legacy_categories === true) {
    ({ data, error } = await supabase.rpc('find_mobile_pending_payables', {
      ...args,
      p_legacy_category_names: Object.fromEntries(
        DEFAULT_FINANCIAL_CATEGORIES.map(({ id, name }) => [id, name])
      ),
    }));
  }

  if (error) {
    console.warn('Erro ao buscar contas a pagar:', error.message);
    return [];
  }

  return (Array.isArray(data?.rows) ? data.rows : []).map((row: any) => ({
    id: row.id,
    type: row.type,
    amount: Number(row.amount) || 0,
    date: row.date,
    transaction_time: row.transaction_time,
    description: row.description,
    payment_method: row.payment_method || 'Boleto',
    category_id: row.category_id,
    category_name: row.category_name || 'Despesa não classificada',
    result_nature: row.result_nature || determineResultNature(row.stored_category_name, row.type),
    account_id: 'Caixa Geral',
    counterparty: row.counterparty || null,
    collaborator_id: row.collaborator_id || null,
    collaborator_name: row.collaborator_name || null,
    purpose: row.purpose,
    vehicle_id: row.vehicle_id,
    due_date: row.due_date || row.date,
    due_day: row.due_day,
    is_recurring: row.is_recurring,
    installments_total: row.installments_total,
    installment_number: row.installment_number,
    notes: row.notes,
    origin: row.origin,
    created_by: row.created_by,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
};

export interface PendingPayablesPageOptions {
  supplier?: string | null;
  dueDateStart?: string | null;
  dueDateEnd?: string | null;
  limit?: number;
  offset?: number;
  includeSummary?: boolean;
}

export interface PendingPayablesPage {
  rows: FinancialTransaction[];
  totalCount?: number;
  totalAmount?: number;
}

export const fetchPendingPayablesPage = async (
  options: PendingPayablesPageOptions = {}
): Promise<PendingPayablesPage> => {
  const { data, error } = await supabase.rpc('get_mobile_pending_payables_page', {
    p_supplier: options.supplier?.trim() || null,
    p_due_date_start: options.dueDateStart || null,
    p_due_date_end: options.dueDateEnd || null,
    p_limit: Math.min(Math.max(options.limit || 15, 1), 30),
    p_offset: Math.max(0, options.offset || 0),
    p_include_summary: options.includeSummary !== false,
  });

  if (error) {
    console.warn('Erro ao buscar contas a pagar pendentes:', error.message);
    if (options.includeSummary === false) throw new Error(error.message);
    return { rows: [], totalCount: 0, totalAmount: 0 };
  }

  const result: any = data || {};
  const rows: FinancialTransaction[] = (Array.isArray(result.rows) ? result.rows : []).map(
    (row: any) => ({
      id: row.id,
      type: row.type,
      amount: Number(row.amount) || 0,
      date: row.date,
      transaction_time: row.transaction_time || null,
      description: row.description,
      payment_method: row.payment_method || 'Boleto',
      category_id: row.category_id || null,
      category_name: row.category_name || 'Despesa não classificada',
      result_nature: row.result_nature || determineResultNature(row.category_name, row.type),
      account_id: 'Caixa Geral',
      counterparty: row.counterparty || null,
      due_date: row.due_date || row.date,
      origin: row.origin || 'MANUAL',
      created_by: row.created_by || null,
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    })
  );

  return {
    rows,
    totalCount: result.total_count == null ? undefined : Number(result.total_count) || 0,
    totalAmount: result.total_amount == null ? undefined : Number(result.total_amount) || 0,
  };
};

export const calculateInstallments = (
  totalAmount: number,
  count: number,
  startDateStr: string,
  daysIntervals: number[] = [30, 60, 90]
): { number: number; total: number; amount: number; dueDate: string }[] => {
  const baseAmount = Math.floor((totalAmount / count) * 100) / 100;
  const remainder = Math.round((totalAmount - baseAmount * count) * 100) / 100;

  const baseDate = new Date(startDateStr + 'T12:00:00Z');
  const installments = [];

  for (let i = 0; i < count; i++) {
    const isLast = i === count - 1;
    const installmentAmount = isLast
      ? Math.round((baseAmount + remainder) * 100) / 100
      : baseAmount;

    let dueDateStr: string;
    if (daysIntervals && daysIntervals.length >= count) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + daysIntervals[i]);
      dueDateStr = d.toISOString().split('T')[0];
    } else {
      const d = new Date(baseDate);
      d.setMonth(d.getMonth() + (i + 1));
      dueDateStr = d.toISOString().split('T')[0];
    }

    installments.push({
      number: i + 1,
      total: count,
      amount: installmentAmount,
      dueDate: dueDateStr,
    });
  }

  return installments;
};

export const payPayableAccount = async (
  id: string,
  paymentMethod: string = 'PIX',
  paidAtDate?: string
): Promise<{ success: boolean; data?: { id: string }; error?: string }> => {
  try {
    const { data: existing } = await supabase
      .from('financial_transactions')
      .select('id,status')
      .eq('id', id)
      .single();

    if (!existing) {
      return { success: false, error: 'Conta a pagar não encontrada.' };
    }

    if (existing.status === 'ACTIVE' || existing.status === 'PAID') {
      return { success: true, data: { id: existing.id } };
    }

    const payDate = paidAtDate || new Date().toISOString().split('T')[0];

    const { data: updated, error } = await supabase
      .from('financial_transactions')
      .update({
        status: 'ACTIVE',
        payment_method: paymentMethod,
        date: payDate,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('id')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: updated as { id: string } };
  } catch (err: any) {
    return { success: false, error: err.message || 'Erro ao efetuar pagamento da conta.' };
  }
};

export const findMatchingPayableAccount = async (
  amount?: number | null,
  queryText?: string | null
): Promise<FinancialTransaction | null> => {
  try {
    const [match] = await fetchPayableAccounts({ mode: 'payment', amount, query: queryText?.toLowerCase() });
    return match ?? null;
  } catch {
    return null;
  }
};

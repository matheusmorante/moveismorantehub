import { supabase } from '@/pages/utils/supabaseConfig';
import { buildNormalizedWordsRegex } from '../../../../../shared-utils/core/searchText';
import { withAbortTimeout } from '../../../../../shared-utils/core/withAbortTimeout';

export interface ManualAdjustmentSupplierOption {
  id: string;
  name: string;
}

export const fetchManualAdjustmentCurrentStock = async (
  productId: string,
  variationId: string,
): Promise<number> => {
  const { data, error } = await withAbortTimeout(
    supabase
      .from('product_variations')
      .select('id, stock')
      .eq('id', variationId)
      .eq('product_id', productId)
      .maybeSingle(),
    'estoque:saldo-ajuste-manual',
    10_000,
  );
  if (error) throw error;
  if (!data) throw new Error('Não foi possível confirmar o saldo atual.');
  return Number(data.stock ?? 0);
};

export const searchManualAdjustmentSuppliers = async (
  query: string,
  signal?: AbortSignal,
): Promise<ManualAdjustmentSupplierOption[]> => {
  const term = query.trim();
  if (term.length < 3) return [];

  const request = supabase
    .from('people')
    .select('id, full_name, social_name, nickname')
    .or('person_type.ilike.suppliers,person_type.ilike.supplier')
    .or('deleted.eq.false,deleted.is.null')
    .filter('search_people_supplier_text', 'imatch', buildNormalizedWordsRegex(term))
    .order('full_name', { ascending: true })
    .limit(5);

  const response = await withAbortTimeout(request, 'estoque:buscar-fornecedor-ajuste', 10_000, signal);
  const { data, error } = response;
  if (error) throw error;

  return (data || [])
    .map((row) => ({
      id: String(row.id || ''),
      name: String(row.full_name || row.social_name || row.nickname || '').trim(),
    }))
    .filter((supplier) => supplier.id && supplier.name);
};

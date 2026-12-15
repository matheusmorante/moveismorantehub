import { applyInventoryMoveToStockProjection } from '../../../../shared-utils/stock/inventoryStockProjection';
import { toInventoryMoveDatabaseRow } from '../../../../shared-utils/stock/inventoryMoveToDb';
import { manualStockAdjustmentFormSchema, type ManualStockAdjustmentFormInput } from '../../../../shared-utils/inventoryMoveSchemas';
import { buildNormalizedWordsRegex, matchesSearchText } from '../../../../shared-utils/core/searchText';
import { withAbortTimeout } from '../../../../shared-utils/core/withAbortTimeout';
import { isProductComposition } from '../../../../shared-utils/productCompositionRequirements';
import { isTestProduct } from '../../../../shared-utils/isTestProduct';
import { hasProductAutocompleteTerm, PRODUCT_AUTOCOMPLETE_MAX_SUGGESTIONS } from '../../../../shared-utils/productAutocompleteFormSchema';
import { fetchMobileProductsPage } from '../../features/products/services/products/mobileProductFetchService';
import { supabase } from '../supabaseClient';

export interface ManualAdjustmentSupplierOption {
  id: string;
  name: string;
}

export interface ManualAdjustmentProductOption {
  id: string;
  variationId: string;
  name: string;
  sku?: string;
  stock: number;
}

export class ManualStockAdjustmentUnconfirmedError extends Error {
  readonly uncertain = true;

  constructor(readonly persistedMoveId?: string) {
    super(persistedMoveId
      ? 'O ajuste foi registrado, mas o saldo não foi confirmado. Consulte o histórico antes de repetir.'
      : 'Não foi possível confirmar o ajuste. Consulte o histórico antes de repetir.');
  }
}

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
  const response = await withAbortTimeout(request, 'mobile:estoque:buscar-fornecedor-ajuste', 10_000, signal);
  const { data, error } = response;
  if (error) throw error;

  return (data || [])
    .map((row) => ({
      id: String(row.id || ''),
      name: String(row.full_name || row.social_name || row.nickname || '').trim(),
    }))
    .filter((supplier) => supplier.id && supplier.name);
};

export const searchManualAdjustmentProducts = async (
  query: string,
  supplierId: string,
  signal?: AbortSignal,
): Promise<ManualAdjustmentProductOption[]> => {
  const term = query.trim();
  if (!hasProductAutocompleteTerm(term) || !supplierId) return [];

  // Variações vêm embutidas na linha do produto; a busca remota limita os pais
  // primeiro, e este overfetch permite filtrar os nomes/SKUs das variações antes
  // de devolver no máximo cinco sugestões.
  const { data } = await fetchMobileProductsPage(1, 25, {
    search: term,
    signal,
    supplierId,
    statusFilter: 'active',
    itemType: 'standard',
    generalType: 'product',
    manualStockAdjustmentSearch: true,
    includeTotal: false,
    includeTrashEligibility: false,
    throwOnError: true,
  });
  const words = term.split(/\s+/).filter(Boolean);

  return data
    .flatMap((product: any) => {
      if (
        !product?.id ||
        product.active === false ||
        product.deleted ||
        product.isDraft ||
        product.is_draft ||
        String(product.status || '').toLowerCase() === 'draft' ||
        isTestProduct(product) ||
        isProductComposition(product) ||
        product.is_salvado === true ||
        ['salvado', 'salvados', 'usado', 'usados'].includes(String(product.product_kind || '').toLowerCase())
      ) return [];

      const parentCode = `${product.code || ''} ${product.sku || ''}`;
      const variations = Array.isArray(product.variations) ? product.variations : [];
      return variations
        .filter((variation: any) =>
          variation?.id &&
          !String(variation.id).startsWith('virtual-') &&
          variation.active !== false &&
          !variation.deleted &&
          !variation.merged_to_variation_id &&
          !variation.mergedToVariationId &&
          !isTestProduct(variation)
        )
        .filter((variation: any) => {
          const name = variation.name || product.name || '';
          const sku = variation.sku || '';
          return words.every((word) =>
            matchesSearchText(name, word) ||
            matchesSearchText(sku, word) ||
            matchesSearchText(parentCode, word)
          );
        })
        .map((variation: any) => ({
          id: String(product.id),
          variationId: String(variation.id),
          name: String(variation.name || product.name || 'Produto'),
          sku: String(variation.sku || product.code || ''),
          stock: Number(variation.stock ?? 0),
        }));
    })
    .slice(0, PRODUCT_AUTOCOMPLETE_MAX_SUGGESTIONS);
};

export const fetchManualAdjustmentCurrentStock = async (
  productId: string,
  variationId: string,
): Promise<number> => {
  const response = await withAbortTimeout(supabase
    .from('product_variations')
    .select('id, stock')
    .eq('id', variationId)
    .eq('product_id', productId)
    .maybeSingle(), 'mobile:estoque:saldo-ajuste', 10_000);
  const { data, error } = response;
  if (error) throw error;
  if (!data) throw new Error('Não foi possível confirmar o saldo atual.');
  return Number(data.stock ?? 0);
};

export const createManualStockAdjustment = async (
  input: ManualStockAdjustmentFormInput,
): Promise<{ id: string }> => {
  const command = manualStockAdjustmentFormSchema.parse(input);
  const productResponse = await withAbortTimeout(
    supabase
      .from('products')
      .select('id, name, stock, cost_price, supplier_id, main_supplier_id, supplier_ids, item_type, is_combo, product_kind, is_salvado, technical_specs, observations, active, deleted, is_draft, status, product_variations(id, name, stock, cost_price, active, status, merged_to_variation_id, attributes)')
      .eq('id', command.productId)
      .single(),
    'mobile:estoque:ajuste-revalidar-produto',
    15_000,
  );
  const { data: product, error: productError } = productResponse;
  if (productError) throw productError;
  if (!product) throw new Error('O produto não foi encontrado. Faça uma nova busca.');

  const supplierIds = [
    product.supplier_id,
    product.main_supplier_id,
    ...(Array.isArray(product.supplier_ids) ? product.supplier_ids : []),
  ].filter(Boolean).map(String);
  if (!supplierIds.includes(command.supplierId)) {
    throw new Error('O fornecedor deste produto mudou. Selecione o fornecedor e o produto novamente.');
  }
  if (
    product.active === false ||
    product.deleted ||
    product.is_draft ||
    String(product.status || '').toLowerCase() === 'draft' ||
    isProductComposition(product) ||
    product.is_salvado === true ||
    ['salvado', 'salvados', 'usado', 'usados'].includes(String(product.product_kind || '').toLowerCase()) ||
    isTestProduct(product)
  ) throw new Error('Este produto não está disponível para ajuste manual de estoque.');

  const variation = (product.product_variations || []).find(
    (row: any) => String(row.id) === command.variationId,
  );
  if (
    !variation ||
    variation.active === false ||
    String(variation.status || '').toLowerCase() === 'draft' ||
    variation.merged_to_variation_id ||
    isTestProduct(variation)
  ) throw new Error('A variação não está disponível. Faça uma nova busca.');

  const storedStock = Number(variation.stock ?? 0);
  if (storedStock !== command.currentStock) {
    throw new Error('O saldo mudou. Feche o formulário, selecione o produto novamente e confira o novo saldo.');
  }

  const move = {
    productId: command.productId,
    variationId: command.variationId,
    productDescription: command.productDescription,
    type: 'balance' as const,
    quantity: command.quantity,
    date: new Date().toISOString(),
    label: command.label,
    observation: command.observation,
  };
  const databaseMove = toInventoryMoveDatabaseRow(move);
  let persistedMoveId: string | undefined;
  try {
    const insertResponse = await withAbortTimeout(
      supabase
        .from('inventory_moves')
        .insert(databaseMove)
        .select('id')
        .single(),
      'mobile:estoque:ajuste-gravar-movimento',
      15_000,
    ).catch(() => {
      throw new ManualStockAdjustmentUnconfirmedError();
    });
    const { data: persisted, error: insertError } = insertResponse;
    if (insertError) throw insertError;
    if (!persisted?.id) throw new ManualStockAdjustmentUnconfirmedError();
    persistedMoveId = String(persisted.id);

    const projection = applyInventoryMoveToStockProjection(
      {
        stock: Number(product.stock || 0),
        costPrice: Number(product.cost_price || 0),
        variations: (product.product_variations || []).map((row: any) => ({
          id: String(row.id),
          stock: Number(row.stock || 0),
          costPrice: Number(row.cost_price || 0),
        })),
      },
      { variationId: command.variationId, type: 'balance', quantity: command.quantity },
    );
    const projectedVariation = projection.variations.find(
      (row) => String(row.id) === command.variationId,
    );
    if (!projectedVariation) throw new ManualStockAdjustmentUnconfirmedError(persistedMoveId);

    let variationUpdateQuery = supabase
      .from('product_variations')
      .update({ stock: projectedVariation.stock })
      .eq('id', command.variationId)
      .eq('product_id', command.productId);
    variationUpdateQuery = storedStock === 0
      ? variationUpdateQuery.or('stock.eq.0,stock.is.null')
      : variationUpdateQuery.eq('stock', storedStock);
    const variationUpdate = await withAbortTimeout(
      variationUpdateQuery.select('id').maybeSingle(),
      'mobile:estoque:ajuste-atualizar-variacao',
      15_000,
    );
    if (variationUpdate.error) throw variationUpdate.error;
    if (!variationUpdate.data?.id) throw new ManualStockAdjustmentUnconfirmedError(persistedMoveId);

    const parentUpdateResponse = await withAbortTimeout(
      supabase
        .from('products')
        .update({ stock: projection.stock, cost_price: projection.costPrice })
        .eq('id', command.productId),
      'mobile:estoque:ajuste-atualizar-produto',
      15_000,
    );
    const { error: parentUpdateError } = parentUpdateResponse;
    if (parentUpdateError) throw parentUpdateError;
    return { id: persistedMoveId };
  } catch (cause) {
    if (persistedMoveId) {
      if (cause instanceof ManualStockAdjustmentUnconfirmedError) throw cause;
      throw new ManualStockAdjustmentUnconfirmedError(persistedMoveId);
    }
    if (cause instanceof ManualStockAdjustmentUnconfirmedError) throw cause;
    throw cause;
  }
};

import { supabase } from '../../supabaseClient';
import { buildNormalizedWordsRegex, buildPostgrestAccentInsensitiveOrFilter } from '../../../../../shared-utils/core/searchText';
import { buildProductSearchTerms } from '../../../../../shared-utils/productListSearch';
import { withAbortTimeout } from '../../../../../shared-utils/core/withAbortTimeout';
import {
  inboundInvoiceCatalogSearchFormSchema,
  inboundInvoiceProductParentSearchFormSchema,
  inboundInvoiceProductSearchFormSchema,
  inboundInvoiceSupplierIdSchema,
  INBOUND_INVOICE_PRODUCT_SEARCH_RESULT_LIMIT,
  INBOUND_INVOICE_SEARCH_RESULT_LIMIT,
} from '../../../../../shared-utils/inboundProductLinkFormSchemas';
import { fetchMobileProductsPage } from '../../../features/products/services/products/mobileProductFetchService';

export const searchInboundInvoiceSuppliers = async (searchTerm: string, signal: AbortSignal) => {
  const { query: term } = inboundInvoiceCatalogSearchFormSchema.parse({ query: searchTerm });
  const { data, error } = await supabase
    .from('people')
    .select('id, full_name, social_name, nickname, cpf_cnpj')
    .or('deleted.eq.false,deleted.is.null')
    .or('person_type.ilike.suppliers,person_type.ilike.supplier')
    .filter('search_people_inbound_text', 'imatch', buildNormalizedWordsRegex(term))
    .order('full_name', { ascending: true })
    .limit(INBOUND_INVOICE_SEARCH_RESULT_LIMIT)
    .abortSignal(signal);
  if (error) throw error;
  return (data || []).slice(0, INBOUND_INVOICE_SEARCH_RESULT_LIMIT);
};

export const searchInboundInvoiceProducts = async (
  searchTerm: string,
  supplierId: string,
  excludedLinks: Array<{ productId: string; variationId?: string }> = [],
  itemType?: 'composition',
  signal?: AbortSignal,
) => {
  const values = inboundInvoiceProductSearchFormSchema.parse({
    query: searchTerm,
    supplierId,
    excludedLinks,
    itemType,
  });
  const excluded = new Set(
    values.excludedLinks.map((link) => `${link.productId}:${link.variationId || ''}`)
  );
  // A janela de pais preserva a ordenação anterior após descartar variações
  // inativas, mescladas e vínculos já usados na nota. Exibir só cinco sugestões.
  const result = await fetchMobileProductsPage(
    1,
    20 + excluded.size,
    {
      search: values.query,
      autocomplete: true,
      signal,
      supplierId: values.supplierId,
      statusFilter: 'active',
      itemType: values.itemType,
      includeMerged: false,
      includeTotal: false,
      includeTrashEligibility: false,
      throwOnError: true,
    }
  );
  const searchWords = buildProductSearchTerms(values.query).wordTerms;
  const normalize = (value: string) => value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('pt-BR');

  return result.data.flatMap((parent: any) => {
    const variations = Array.isArray(parent.allVariations)
      ? parent.allVariations
      : Array.isArray(parent.variations)
        ? parent.variations
        : [];
    return variations.flatMap((variation: any) => {
      const productId = String(parent.id || '');
      const rawVariationId = String(variation.id || '');
      const isVirtualVariation =
        variation.isVirtual === true || rawVariationId.startsWith('virtual-');
      const variationId = isVirtualVariation ? undefined : rawVariationId;
      if (
        !productId ||
        (!isVirtualVariation && !variationId) ||
        variation.active === false ||
        variation.isMerged ||
        variation.mergedToVariationId ||
        excluded.has(`${productId}:${variationId || ''}`)
      ) return [];

      const name = String(variation.name || parent.name || '');
      const sku = String(isVirtualVariation ? parent.code || '' : variation.sku || parent.code || '');
      const normalizedName = normalize(name);
      const normalizedSku = normalize(sku);
      const matches = searchWords.every(({ value, alternative }) => {
        const terms = [value, alternative].filter(Boolean) as string[];
        return terms.some((word) =>
          normalizedName.includes(normalize(word)) || normalizedSku.includes(normalize(word))
        );
      });
      if (!matches) return [];

      return [{
        id: variationId || productId,
        productId,
        variationId,
        name,
        sku,
        sellingPrice: Number(variation.unitPrice ?? variation.price ?? parent.unitPrice ?? 0),
      }];
    });
  })
    .sort((left: any, right: any) =>
      left.name.localeCompare(right.name, 'pt-BR', { sensitivity: 'base' }) ||
      left.sku.localeCompare(right.sku, 'pt-BR', { sensitivity: 'base' })
    )
    .slice(0, INBOUND_INVOICE_PRODUCT_SEARCH_RESULT_LIMIT);
};

export const getInboundInvoiceProductById = async (
  productId: string,
  preferredVariationName?: string
) => {
  const { data: product, error: productError } = await supabase
    .from('products')
    .select(
      'id, name, code, unit_price, product_variations(id, product_id, name, sku, price, use_parent_price)'
    )
    .eq('id', productId)
    .single();
  if (productError) throw productError;
  const variations = Array.isArray(product.product_variations) ? product.product_variations : [];
  const variation = preferredVariationName
    ? variations.find(
        (candidate: any) => String(candidate.name || '').trim() === preferredVariationName.trim()
      ) || variations[variations.length - 1]
    : variations[0];
  return {
    id: String(variation?.id || product.id),
    productId: String(product.id),
    variationId: variation?.id ? String(variation.id) : undefined,
    name: variation?.name || product.name,
    sku: variation?.sku || product.code || '',
    sellingPrice:
      Number(
        variation?.use_parent_price ? product.unit_price : (variation?.price ?? product.unit_price)
      ) || 0,
  };
};

export const fetchInboundInvoiceProductDetails = async (
  links: Array<{ productId?: string; variationId?: string }>,
  supplierId?: string
) => {
  const ownerId = supplierId === undefined
    ? undefined
    : inboundInvoiceSupplierIdSchema.parse(supplierId);
  const normalizedLinks = links.filter((link) => link.productId || link.variationId);
  const storedVariationIds = [
    ...new Set(
      normalizedLinks
        .map((link) => link.variationId)
        .filter(Boolean)
        .map(String)
    ),
  ];
  const canonicalEntries = await Promise.all(
    storedVariationIds.map(async (variationId) => {
      const { data, error } = await supabase.rpc('resolve_canonical_variation_id', {
        p_variation_id: variationId,
      });
      if (error) throw error;
      return [variationId, String(data || variationId)] as const;
    })
  );
  const canonicalByStoredId = new Map(canonicalEntries);
  const canonicalVariationIds = [...new Set(canonicalEntries.map(([, id]) => id))];
  let variationQuery = supabase
    .from('product_variations')
    .select(
      ownerId
        ? 'id, product_id, name, sku, price, use_parent_price, active, merged_to_variation_id'
        : 'id, product_id, name, sku, price, use_parent_price'
    )
    .in('id', canonicalVariationIds);
  if (ownerId) {
    variationQuery = variationQuery
      .or('active.eq.true,active.is.null')
      .is('merged_to_variation_id', null);
  }
  const { data: variations, error: variationsError } = canonicalVariationIds.length
    ? await variationQuery
    : { data: [], error: null };
  if (variationsError) throw variationsError;
  const variationById = new Map<string, any>(
    (variations || []).map((variation: any) => [String(variation.id), variation])
  );
  const parentIds = [
    ...new Set([
      ...normalizedLinks
        .map((link) => link.productId)
        .filter(Boolean)
        .map(String),
      ...(variations || []).map((variation: any) => String(variation.product_id)),
    ]),
  ];
  let parentQuery = supabase
    .from('products')
    .select(
      ownerId
        ? 'id, name, code, unit_price, supplier_id, main_supplier_id, supplier_ids, active, deleted, is_draft, status'
        : 'id, name, code, unit_price'
    )
    .in('id', parentIds);
  if (ownerId) {
    parentQuery = parentQuery
      .eq('deleted', false)
      .eq('active', true)
      .not('is_draft', 'is', true)
      .filter('status', 'isdistinct', 'draft')
      .or(`supplier_id.eq.${ownerId},main_supplier_id.eq.${ownerId},supplier_ids.cs.{"${ownerId}"}`);
  }
  const { data: parents, error: parentsError } = parentIds.length
    ? await parentQuery
    : { data: [], error: null };
  if (parentsError) throw parentsError;
  const parentById = new Map<string, any>(
    (parents || []).map((parent: any) => [String(parent.id), parent])
  );
  const result = new Map<string, any>();
  normalizedLinks.forEach((link) => {
    const variationId = link.variationId
      ? canonicalByStoredId.get(String(link.variationId)) || String(link.variationId)
      : undefined;
    const variation = variationById.get(variationId || '');
    if (ownerId && link.variationId && !variation) return;
    if (
      ownerId &&
      variation &&
      (String(link.productId || '') !== String(variation.product_id || '') ||
        variation.active === false ||
        variation.merged_to_variation_id)
    ) return;
    const productId = String(variation?.product_id || link.productId || '');
    const parent = parentById.get(productId);
    if (!productId || !parent) return;
    if (ownerId && (parent.active !== true || parent.deleted !== false || parent.is_draft === true)) return;
    const details = {
      productId,
      variationId: variation?.id ? String(variation.id) : undefined,
      name: variation?.name || parent.name || 'Produto vinculado',
      sku: variation?.sku || parent.code || '',
      sellingPrice:
        Number(
          variation?.use_parent_price ? parent.unit_price : (variation?.price ?? parent.unit_price)
        ) || 0,
    };
    result.set(`${productId}:${details.variationId || ''}`, details);
    result.set(`${String(link.productId || productId)}:${String(link.variationId || '')}`, details);
  });
  return result;
};

export const searchInboundInvoiceProductParents = async (searchTerm: string, supplierId: string, signal?: AbortSignal) => {
  const { query: term, supplierId: ownerId } = inboundInvoiceProductParentSearchFormSchema.parse({
    query: searchTerm,
    supplierId,
  });
  const request = supabase
    .from('products')
    .select('id, name, code, product_variations(id)')
    .eq('deleted', false)
    .eq('active', true)
    .not('is_draft', 'is', true)
    .filter('status', 'isdistinct', 'draft')
    .or(`supplier_id.eq.${ownerId},main_supplier_id.eq.${ownerId},supplier_ids.cs.{"${ownerId}"}`)
    .or(buildPostgrestAccentInsensitiveOrFilter(['name', 'code'], term))
    .order('name')
    .limit(INBOUND_INVOICE_PRODUCT_SEARCH_RESULT_LIMIT);
  const { data, error } = await withAbortTimeout(request, 'mobile:buscar-produto-pai', undefined, signal);
  if (error) throw error;
  return data || [];
};

export const fetchInboundInvoiceProductForEdit = async (productId: string, supplierId?: string) => {
  const normalizedId = String(productId || '').trim();
  if (!normalizedId) throw new Error('Selecione um produto válido para editar.');
  const ownerId = supplierId === undefined
    ? undefined
    : inboundInvoiceSupplierIdSchema.parse(supplierId);
  let query = supabase
    .from('products')
    .select('*, product_variations(*), product_categories(*, categories(*)), product_images(*)')
    .eq('id', normalizedId);
  if (ownerId) {
    query = query
      .eq('deleted', false)
      .eq('active', true)
      .not('is_draft', 'is', true)
      .filter('status', 'isdistinct', 'draft')
      .or(`supplier_id.eq.${ownerId},main_supplier_id.eq.${ownerId},supplier_ids.cs.{"${ownerId}"}`);
  }
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const variations = Array.isArray(data.product_variations) ? data.product_variations : [];
  const relationalImages = Array.isArray(data.product_images)
    ? [...data.product_images]
        .sort((left: any, right: any) => Number(Boolean(right.is_main)) - Number(Boolean(left.is_main)))
        .map((image: any) => image.image_url)
        .filter(Boolean)
    : [];
  return {
    ...data,
    allVariations: variations,
    variations,
    images: Array.isArray(data.images) && data.images.length ? data.images : relationalImages,
  };
};

export const fetchInboundInvoiceSupplierCatalog = async (supplierId: string) => {
  if (!supplierId) return [];
  const pageSize = 100;
  const rows: any[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('products')
      .select(
        'id, name, description, code, unit_price, product_variations(id, product_id, name, sku, price, use_parent_price, active)'
      )
      .eq('deleted', false)
      .eq('active', true)
      .not('is_draft', 'is', true)
      .or(
        `supplier_id.eq.${supplierId},main_supplier_id.eq.${supplierId},supplier_ids.cs.{"${supplierId}"}`
      )
      .order('id')
      .range(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return rows.flatMap((parent: any) => {
    const variations = parent.product_variations || [];
    if (variations.length)
      return variations.map((variation: any) => ({
        id: String(variation.id),
        productId: String(parent.id),
        variationId: String(variation.id),
        name: String(variation.name || parent.name),
        comparisonName:
          `${String(parent.name || parent.description || '')} ${String(variation.name || '')}`.trim(),
        sku: variation.sku || parent.code || '',
        sellingPrice:
          Number(
            variation.use_parent_price ? parent.unit_price : (variation.price ?? parent.unit_price)
          ) || 0,
      }));
    return [
      {
        id: String(parent.id),
        productId: String(parent.id),
        name: String(parent.name || parent.description || ''),
        comparisonName: String(parent.name || parent.description || ''),
        sku: parent.code || '',
        sellingPrice: Number(parent.unit_price) || 0,
      },
    ];
  });
};

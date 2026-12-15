import { fetchMobileProductsPage } from '../../features/products/services/products/mobileProductFetchService';
import { supabase } from '../supabaseClient';
import { isTestProduct } from '../../../../shared-utils/isTestProduct';
import {
  canAgentViewProductCost,
  type AgentPermissionContext,
} from '../../../../shared-utils/agentPermissionGuard';
import { classifyAgentProductMatch } from '../../../../shared-utils/agentProductSearch';
import { withAbortTimeout } from '../../../../shared-utils/core/withAbortTimeout';

export interface MobileProductSummaryForAgent {
  codigo: string;
  sku: string;
  nome: string;
  categoria: string;
  marca: string;
  linha?: string;
  condicao: string;
  preco: number;
  precoPromocional?: number;
  precoCusto?: number;
  estoque: number;
  unidade: string;
  ativo: boolean;
  quantidadeVariacoes: number;
  skusVariacoes: string[];
}

export interface MobileProductVariationDetailForAgent {
  sku: string;
  nome: string;
  preco: number;
  precoPromocional?: number;
  precoCusto?: number;
  estoque: number;
  ativo: boolean;
  atributos: Record<string, string>;
  fotos: string[];
  dimensoes?: {
    alturaCm?: number;
    larguraCm?: number;
    profundidadeCm?: number;
    pesoKg?: number;
  };
}

export interface MobileProductDetailForAgent {
  codigo: string;
  sku: string;
  nome: string;
  titulo?: string;
  descricao?: string;
  categoria: string;
  marca?: string;
  linha?: string;
  condicao?: string;
  ativo: boolean;
  precos: {
    precoVenda: number;
    precoPromocional?: number;
    precoCusto?: number;
    custoFrete?: number;
  };
  estoque: {
    atual: number;
    minimo?: number;
    unidade: string;
  };
  dimensoes: {
    alturaCm?: number;
    larguraCm?: number;
    profundidadeCm?: number;
    pesoKg?: number;
    embalagem?: {
      alturaCm?: number;
      larguraCm?: number;
      profundidadeCm?: number;
    };
    adicionais?: Array<{ rotulo: string; valor: string }>;
  };
  caracteristicas?: {
    material?: string;
    cores?: string;
    diferencialPrincipal?: string;
    naoIncluso?: string;
    valoresTecnicos?: Record<string, any>;
  };
  fotos: string[];
  possuiVariacoes: boolean;
  quantidadeVariacoes: number;
  variacoes: MobileProductVariationDetailForAgent[];
  fiscal?: {
    ncm?: string;
  };
}

const normalizeLimit = (value?: number): number => Math.min(Math.max(value ?? 10, 1), 30);

export async function searchMobileProducts(input: {
  termo?: string;
  categoria?: string;
  apenasAtivos?: boolean;
  naLixeira?: boolean;
  limite?: number;
}, permissionContext?: AgentPermissionContext | null): Promise<MobileProductSummaryForAgent[]> {
  const limit = normalizeLimit(input.limite);
  const statusFilter = input.naLixeira || input.apenasAtivos === false ? 'all' : 'active';
  const searchTerm = input.termo?.trim().replace(/[,%()]/g, '');
  const allowCost = permissionContext === undefined
    ? canAgentViewProductCost()
    : permissionContext === null
      ? false
      : canAgentViewProductCost(permissionContext);

  const { data } = await fetchMobileProductsPage(1, limit, {
    search: searchTerm,
    category: input.categoria,
    statusFilter,
    showTrash: Boolean(input.naLixeira),
    includeDeactivated: input.apenasAtivos === false || Boolean(input.naLixeira),
    summaryOnly: true,
    agentSearchMode: true,
    includeAgentCosts: allowCost,
    includeTotal: false,
    includeTrashEligibility: false,
    throwOnError: true,
  });

  return (data || [])
    .filter((p: any) => {
      if (!searchTerm) return true;
      const match = classifyAgentProductMatch(
        {
          ...p,
          description: [
            p.description,
            ...(Array.isArray(p.allVariations) ? p.allVariations.flatMap((variation: any) => [variation.name, variation.sku]) : []),
          ].filter(Boolean).join(' '),
        },
        searchTerm
      );
      return match === 'corresponding';
    })
    .map((p: any) => {
    const parentCode = p.code || p.sku || '';
    const variations = p.allVariations || p.product_variations || [];
    const skus = variations.map((v: any) => v.sku).filter(Boolean);

    return {
      codigo: parentCode,
      sku: p.sku || parentCode,
      nome: p.name || p.title || p.description || '',
      categoria: p.category || 'Sem Categoria',
      marca: p.brand || '',
      linha: p.line || '',
      condicao: p.condition || 'novo',
      preco: Number(p.unitPrice ?? p.price ?? 0),
      precoPromocional: p.promoPrice ? Number(p.promoPrice) : undefined,
      precoCusto: allowCost && p.costPrice ? Number(p.costPrice) : undefined,
      estoque: Number(p.stock ?? 0),
      unidade: p.unit || 'UN',
      ativo: p.active !== false,
      quantidadeVariacoes: skus.length,
      skusVariacoes: skus,
    };
  });
}

// A projeção muda conforme a permissão de custo e não é um literal para o PostgREST.
type AgentDetailRow = Partial<Record<
  'code' | 'sku' | 'name' | 'title' | 'description' | 'category' | 'brand' | 'line' | 'condition' |
  'unit' | 'material' | 'colors' | 'main_differential' | 'not_included', string
>> & Partial<Record<
  'unit_price' | 'price' | 'promo_price' | 'cost_price' | 'freight_cost' | 'stock' | 'min_stock' |
  'height' | 'width' | 'depth' | 'weight' | 'pkg_height' | 'pkg_width' | 'pkg_depth', number
>> & {
  id: string;
  active?: boolean;
  has_variations?: boolean;
  images?: string | string[];
  product_variations?: Record<string, unknown>[];
  extra_dimensions?: { label?: string; name?: string; value?: string }[];
  technical_specs?: { technicalValues?: Record<string, unknown> };
  fiscal?: { ncm?: string };
};

export async function getMobileProductDetails(
  codigoOuSku: string,
  permissionContext?: AgentPermissionContext | null
): Promise<MobileProductDetailForAgent | null> {
  const target = codigoOuSku.trim();
  if (!target) return null;
  if (!/^[a-z\d_-]+$/i.test(target))
    throw new Error('O código ou SKU do produto contém caracteres inválidos.');
  const exactCode = /^\d{1,6}$/.test(target) ? target.padStart(6, '0') : target;
  const allowCost = permissionContext === undefined
    ? canAgentViewProductCost()
    : permissionContext === null
      ? false
      : canAgentViewProductCost(permissionContext);
  const productDetailFields = [
    'id',
    'code',
    'name',
    'title:marketplace_title',
    'description',
    'category',
    'brand',
    'line',
    'condition',
    'unit_price',
    'price',
    'promo_price',
    ...(allowCost ? ['cost_price'] : []),
    'freight_cost',
    'stock',
    'min_stock',
    'unit',
    'active',
    'deleted',
    'width',
    'height',
    'depth',
    'pkg_width',
    'pkg_height',
    'pkg_depth',
    'extra_dimensions',
    'images',
    'has_variations',
    'technical_specs',
    'fiscal',
    'material',
    'colors',
    'main_differential',
    'not_included',
  ];
  const variationDetailFields = [
    'id',
    'sku',
    'name',
    'price',
    'promo_price',
    ...(allowCost ? ['cost_price'] : []),
    'stock',
    'active',
    'attributes',
    'image_url',
    'height',
    'width',
    'depth',
  ];
  const detailsColumns = `${productDetailFields.join(',')},product_variations(${variationDetailFields.join(',')})`;

  const lookup = (column: 'code' | 'id', value: string) => withAbortTimeout(supabase
    .from('products')
    .select(detailsColumns)
    .eq('deleted', false)
    .eq(column, value)
    .maybeSingle<AgentDetailRow>(), 'mobile:agent-ficha-produto');
  let { data, error } = await lookup('code', exactCode);
  if (error) throw error;

  // 2. Se não encontrou no pai, verifica se é SKU de variação
  if (!data && !error) {
    const { data: varData, error: variationError } = await withAbortTimeout(supabase
      .from('product_variations')
      .select('product_id')
      .eq('sku', target)
      .maybeSingle(), 'mobile:agent-buscar-sku');
    if (variationError) throw variationError;

    if (varData?.product_id) {
      const { data: parentData, error: parentError } = await lookup('id', varData.product_id);

      if (parentError) throw parentError;
      data = parentData;
    }
  }

  if (!data || isTestProduct(data)) return null;

  const rawVars = data.product_variations || [];
  const parentCode = data.code || data.sku || '';

  const mappedVars: MobileProductVariationDetailForAgent[] = rawVars.map((v: any) => {
    let attrs: Record<string, string> = {};
    if (v.attributes && typeof v.attributes === 'object') {
      if (Array.isArray(v.attributes)) {
        for (const item of v.attributes) {
          if (item?.name && item?.value) attrs[item.name] = item.value;
        }
      } else {
        attrs = { ...v.attributes };
      }
    }

    const varImages =
      Array.isArray(v.images) && v.images.length > 0
        ? v.images
        : v.image_url
          ? String(v.image_url)
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean)
          : Array.isArray(data.images)
            ? data.images
            : [];

    const hasDims =
      v.height !== undefined ||
      v.width !== undefined ||
      v.depth !== undefined ||
      v.weight !== undefined;

    return {
      sku: v.sku || '',
      nome: v.name || data.name || '',
      preco: Number(v.price ?? data.unit_price ?? data.price ?? 0),
      precoPromocional: v.promo_price ? Number(v.promo_price) : undefined,
      precoCusto: allowCost && v.cost_price ? Number(v.cost_price) : undefined,
      estoque: Number(v.stock ?? 0),
      ativo: v.active !== false,
      atributos: attrs,
      fotos: varImages,
      dimensoes: hasDims
        ? {
            alturaCm: v.height,
            larguraCm: v.width,
            profundidadeCm: v.depth,
            pesoKg: v.weight,
          }
        : undefined,
    };
  });

  const parentImages = Array.isArray(data.images)
    ? data.images
    : typeof data.images === 'string' && data.images
      ? [data.images]
      : [];

  return {
    codigo: parentCode,
    sku: data.sku || parentCode,
    nome: data.name || data.title || data.description || '',
    titulo: data.title || data.name || '',
    descricao: data.description || '',
    categoria: data.category || 'Sem Categoria',
    marca: data.brand || '',
    linha: data.line || '',
    condicao: data.condition || 'novo',
    ativo: data.active !== false,
    precos: {
      precoVenda: Number(data.price ?? data.unit_price ?? 0),
      precoPromocional: data.promo_price ? Number(data.promo_price) : undefined,
      precoCusto: allowCost && data.cost_price ? Number(data.cost_price) : undefined,
      custoFrete: data.freight_cost ? Number(data.freight_cost) : undefined,
    },
    estoque: {
      atual: Number(data.stock ?? 0),
      minimo: data.min_stock ? Number(data.min_stock) : undefined,
      unidade: data.unit || 'UN',
    },
    dimensoes: {
      alturaCm: data.height,
      larguraCm: data.width,
      profundidadeCm: data.depth,
      pesoKg: data.weight,
      embalagem:
        data.pkg_height || data.pkg_width || data.pkg_depth
          ? {
              alturaCm: data.pkg_height,
              larguraCm: data.pkg_width,
              profundidadeCm: data.pkg_depth,
            }
          : undefined,
      adicionais: Array.isArray(data.extra_dimensions)
        ? data.extra_dimensions.map((e: any) => ({ rotulo: e.label || e.name, valor: e.value }))
        : undefined,
    },
    caracteristicas: {
      material: data.material || undefined,
      cores: data.colors || undefined,
      diferencialPrincipal: data.main_differential || undefined,
      naoIncluso: data.not_included || undefined,
      valoresTecnicos:
        data.technical_specs?.technicalValues &&
        Object.keys(data.technical_specs.technicalValues).length > 0
          ? data.technical_specs.technicalValues
          : undefined,
    },
    fotos: parentImages,
    possuiVariacoes: Boolean(data.has_variations || mappedVars.length > 1),
    quantidadeVariacoes: mappedVars.length,
    variacoes: mappedVars,
    fiscal: data.fiscal?.ncm ? { ncm: data.fiscal.ncm } : undefined,
  };
}

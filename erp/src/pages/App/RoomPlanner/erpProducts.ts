import { supabase } from '@/pages/utils/supabaseConfig';
import { inferFlorencaProduct, isFlorencaCompositionModel } from './florencaCatalog';
import { clamp, furniture, round, type ItemPreset, type Kind } from './plan';

export const ROOM_PLANNER_PRODUCT_COLUMNS =
  'id,name,marketplace_title,code,category,width,height,depth,active,deleted,is_draft,item_type,category_details:categories!products_category_id_fkey(name)';

export type ErpProductRow = {
  id: string | number;
  name?: string | null;
  marketplace_title?: string | null;
  code?: string | null;
  category?: string | null;
  width?: number | string | null;
  height?: number | string | null;
  depth?: number | string | null;
  category_details?: { name?: string | null } | { name?: string | null }[] | null;
};

export type ErpFurnitureProduct = ItemPreset & {
  id: string;
  name: string;
  code?: string;
  category?: string;
  hasRealMeasures: boolean;
};

export function toMeters(raw: unknown): number | undefined {
  if (raw === null || raw === undefined) return undefined;
  const text = String(raw).trim().replace(',', '.');
  if (!text) return undefined;
  const parsed = Number(text);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  const meters = parsed > 12 ? parsed / 100 : parsed;
  return round(clamp(meters, 0.15, 10));
}

function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function inferFurnitureKind(name: string, category = ''): Kind {
  const text = normalize(`${name} ${category}`);
  if (/sofa.*(canto|l\b|chaise)|canto.*sofa/.test(text)) return 'sofaL';
  if (/sofa|estofado|retratil/.test(text)) return 'sofa';
  if (/poltrona|namoradeira/.test(text)) return 'armchair';
  if (/\bpuff\b|\bpufe\b|recamier/.test(text)) return 'puff';
  if (/guarda.?roupa|roupeiro/.test(text)) return 'wardrobe';
  if (/comoda|sapateira/.test(text)) return 'dresser';
  if (/criado.?mudo|mesa.*cabeceira|cabeceira.*mesa/.test(text)) return 'nightstand';
  if (/beliche|treliche/.test(text)) return 'bunkBed';
  if (/berco/.test(text)) return 'crib';
  if (/cama.*solteiro|solteiro.*cama|colchao.*solteiro/.test(text)) return 'singleBed';
  if (/cama|box\b|colchao|cabeceira/.test(text)) return 'bed';
  if (/mesa.*redonda|redonda.*mesa/.test(text)) return 'roundTable';
  if (/mesa.*centro|centro.*mesa/.test(text)) return 'coffee';
  if (/mesa.*lateral|lateral.*mesa|mesa.*apoio/.test(text)) return 'sideTable';
  if (/escrivaninha|mesa.*escritorio|home.?office/.test(text)) return 'workDesk';
  if (/penteadeira|camarim/.test(text)) return 'vanity';
  if (/mesa|jantar|copa/.test(text)) return 'table';
  if (/cadeira.*(escritorio|gamer|giratoria|presidente|diretor)/.test(text)) return 'officeChair';
  if (/banqueta|banco\b/.test(text)) return 'stool';
  if (/cadeira/.test(text)) return 'chair';
  if (/\brack\b|painel.*tv|home.*theater|estante.*tv/.test(text)) return 'desk';
  if (/aparador|buffet|cristaleira|cantinho.*cafe/.test(text)) return 'sideboard';
  if (/estante|livreiro|prateleira/.test(text)) return 'bookshelf';
  if (/ilha|bancada/.test(text)) return 'island';
  if (/geladeira|refrigerador|freezer/.test(text)) return 'fridge';
  if (/cooktop/.test(text)) return 'cooktop';
  if (/depurador|suggar|sugar|coifa|exaustor/.test(text)) return 'rangeHood';
  if (/micro.?ondas/.test(text)) return 'microwave';
  if (/forno.*eletric|forno.*embut|\bforno\b/.test(text) && !/fogao|torre/.test(text)) return 'electricOven';
  if (/fogao|forno/.test(text)) return 'stove';
  if (/lava.?roupa|lavadora|maquina.*lavar/.test(text)) return 'washer';
  if (/tanque/.test(text)) return 'laundryTub';
  if (/banheira/.test(text)) return 'bathtub';
  if (/chuveiro|box.*banheiro/.test(text)) return 'shower';
  if (/vaso.*sanitario|bacia.*sanitaria/.test(text)) return 'toilet';
  if (/gabinete.*banheiro|pia.*banheiro|lavatorio/.test(text)) return 'bathSink';
  if (/(pia|tampo|cuba).*inox/.test(text)) return 'inoxSink';
  if (/pia|cuba/.test(text)) return 'sink';
  if (/tapete/.test(text)) return 'rug';
  if (/planta|vaso\b/.test(text)) return 'plant';
  return 'cabinet';
}

export function mapErpProductRow(row: ErpProductRow): ErpFurnitureProduct {
  const categoryObj = Array.isArray(row.category_details) ? row.category_details[0] : row.category_details;
  const category = (categoryObj?.name || row.category || '').trim() || undefined;
  const name = (row.name || row.marketplace_title || 'Móvel ERP').trim().slice(0, 80);
  const code = row.code ? String(row.code).trim() : undefined;
  const florenca = inferFlorencaProduct(name, code);
  const kind = florenca?.module.kind ?? inferFurnitureKind(name, category ?? '');
  const [, defaultW, defaultD] = furniture[kind];
  const realW = toMeters(row.width);
  let realD = toMeters(row.depth);
  let realH = toMeters(row.height);

  // Corrige eventual inversão de altura/profundidade em aéreos Florença cadastrados no ERP.
  if (florenca?.module.aerial && realD && realH && realD > 0.45 && realH < 0.42) {
    [realD, realH] = [realH, realD];
  }

  const isComposition = Boolean(florenca && isFlorencaCompositionModel(florenca.modelId));
  return {
    id: String(row.id),
    productId: String(row.id),
    name,
    label: name,
    code,
    category,
    kind,
    w: isComposition ? florenca!.module.w : (realW ?? florenca?.module.w ?? defaultW),
    d: isComposition ? florenca!.module.d : (realD ?? florenca?.module.d ?? defaultD),
    h: isComposition ? florenca!.module.h : (realH ?? florenca?.module.h),
    ...(florenca ? { modelId: florenca.modelId } : {}),
    hasRealMeasures: Boolean((realW && realD) || florenca),
  };
}

function sanitizeSearch(term: string) {
  return term.trim().replace(/[(),*%]/g, ' ').replace(/\s+/g, ' ').slice(0, 80);
}

async function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Tempo esgotado ao consultar produtos do ERP.')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchErpFurnitureProducts(params: {
  search?: string;
  page?: number;
  pageSize?: number;
} = {}): Promise<{ items: ErpFurnitureProduct[]; hasMore: boolean }> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(30, Math.max(1, params.pageSize ?? 20));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('products')
    .select(ROOM_PLANNER_PRODUCT_COLUMNS)
    .not('deleted', 'is', true)
    .neq('active', false)
    .neq('is_draft', true)
    .order('name', { ascending: true })
    .range(from, to);

  const safeSearch = sanitizeSearch(params.search ?? '');
  if (safeSearch) {
    const pattern = `%${safeSearch}%`;
    query = query.or(`name.ilike.${pattern},marketplace_title.ilike.${pattern},code.ilike.${pattern}`);
  }

  const { data, error } = await withTimeout(query, 10_000);
  if (error) throw new Error(error.message || 'Não foi possível carregar os móveis do ERP.');

  const rows = Array.isArray(data) ? (data as ErpProductRow[]) : [];
  return {
    items: rows.map(mapErpProductRow),
    hasMore: rows.length === pageSize,
  };
}

import type { ItemPreset, Kind } from './plan';

export type ExternalModelCategory =
  | 'Sofás'
  | 'Poltronas'
  | 'Cadeiras'
  | 'Mesas'
  | 'Armários'
  | 'Camas'
  | 'Estantes'
  | 'Plantas e Decor';

export const EXTERNAL_MODEL_CATEGORIES: readonly ExternalModelCategory[] = [
  'Sofás',
  'Poltronas',
  'Cadeiras',
  'Mesas',
  'Armários',
  'Camas',
  'Estantes',
  'Plantas e Decor',
];

export type ExternalFurnitureModel = ItemPreset & {
  assetId: string;
  modelId: string;
  name: string;
  category: ExternalModelCategory;
  thumbUrl: string;
  source: 'Poly Haven (CC0)';
};

type RawEntry = readonly [
  assetId: string,
  name: string,
  category: ExternalModelCategory,
  kind: Kind,
  w: number,
  d: number,
  h: number,
];

const RAW_MODELS: readonly RawEntry[] = [
  // Sofás
  ['sofa_02', 'Sofá Moderno 2 Lugares', 'Sofás', 'sofa', 1.81, 0.82, 0.71],
  ['sofa_03', 'Sofá Amplo 3 Lugares', 'Sofás', 'sofa', 2.73, 0.93, 1.12],
  ['Sofa_01', 'Sofá Compacto Clássico', 'Sofás', 'sofa', 1.57, 0.66, 0.8],
  ['painted_wooden_sofa', 'Sofá de Madeira Clássico', 'Sofás', 'sofa', 2.45, 0.79, 1.28],
  ['chinese_sofa', 'Sofá Oriental Madeira', 'Sofás', 'sofa', 2.29, 0.97, 0.86],
  ['vintage_day_bed', 'Divã / Daybed Vintage', 'Sofás', 'sofa', 1.97, 0.85, 1.13],
  ['painted_wooden_bench', 'Banco Estofado Madeira', 'Sofás', 'sofa', 1.16, 0.5, 0.89],

  // Poltronas e Puffs
  ['modern_arm_chair_01', 'Poltrona Moderna', 'Poltronas', 'armchair', 0.82, 0.99, 1.02],
  ['mid_century_lounge_chair', 'Poltrona Mid-Century', 'Poltronas', 'armchair', 1.01, 1.19, 1.17],
  ['ArmChair_01', 'Poltrona Clássica Estofada', 'Poltronas', 'armchair', 0.85, 0.77, 1.07],
  ['GreenChair_01', 'Poltrona Verde Clássica', 'Poltronas', 'armchair', 0.67, 0.66, 1.06],
  ['Rockingchair_01', 'Cadeira de Balanço', 'Poltronas', 'armchair', 0.71, 0.83, 0.99],
  ['chinese_armchair', 'Poltrona Oriental', 'Poltronas', 'armchair', 0.85, 0.79, 1.59],
  ['Ottoman_01', 'Puff / Otomana Estofada', 'Poltronas', 'puff', 0.88, 0.62, 0.62],

  // Cadeiras e Banquetas
  ['dining_chair_02', 'Cadeira de Jantar Estofada', 'Cadeiras', 'chair', 0.43, 0.58, 0.97],
  ['painted_wooden_chair_01', 'Cadeira Madeira Pintada', 'Cadeiras', 'chair', 0.43, 0.54, 0.96],
  ['painted_wooden_chair_02', 'Cadeira Madeira Braço', 'Cadeiras', 'chair', 0.64, 0.66, 1.26],
  ['WoodenChair_01', 'Cadeira de Madeira Alta', 'Cadeiras', 'chair', 0.69, 0.66, 1.15],
  ['gallinera_chair', 'Cadeira Rústica Gallinera', 'Cadeiras', 'chair', 0.58, 0.6, 1.03],
  ['SchoolChair_01', 'Cadeira Escritório/Estudo', 'Cadeiras', 'officeChair', 0.57, 0.68, 1.01],
  ['plastic_monobloc_chair_01', 'Cadeira Área Externa', 'Cadeiras', 'chair', 0.64, 0.63, 0.88],
  ['bar_chair_round_01', 'Banqueta Alta Redonda', 'Cadeiras', 'stool', 0.48, 0.49, 0.75],
  ['metal_stool_01', 'Banqueta Industrial Alta', 'Cadeiras', 'stool', 0.35, 0.35, 0.88],
  ['metal_stool_02', 'Banqueta Metálica Baixa', 'Cadeiras', 'stool', 0.45, 0.47, 0.46],
  ['metal_stool_03', 'Banqueta Metálica Encosto', 'Cadeiras', 'stool', 0.46, 0.47, 1.02],
  ['wooden_stool_01', 'Banquinho Madeira', 'Cadeiras', 'stool', 0.43, 0.44, 0.44],
  ['wooden_stool_02', 'Apoio de Pé Madeira', 'Cadeiras', 'stool', 0.27, 0.18, 0.18],
  ['painted_wooden_stool', 'Banqueta Madeira Pintada', 'Cadeiras', 'stool', 0.38, 0.41, 0.58],
  ['folding_wooden_stool', 'Banqueta Dobrável Madeira', 'Cadeiras', 'stool', 0.53, 0.55, 0.44],
  ['chinese_stool', 'Banqueta Oriental', 'Cadeiras', 'stool', 0.6, 0.51, 0.63],

  // Mesas e Escrivaninhas
  ['dining_table', 'Mesa de Jantar 8 Lugares', 'Mesas', 'table', 2.26, 1.39, 0.88],
  ['painted_wooden_table', 'Mesa de Jantar Madeira', 'Mesas', 'table', 2.41, 1.14, 0.96],
  ['round_wooden_table_01', 'Mesa Redonda Grande', 'Mesas', 'roundTable', 1.4, 1.4, 0.78],
  ['round_wooden_table_02', 'Mesa Redonda Bistrô', 'Mesas', 'roundTable', 0.8, 0.8, 0.75],
  ['wooden_table_02', 'Mesa Retangular Madeira', 'Mesas', 'table', 1.13, 0.71, 0.8],
  ['WoodenTable_01', 'Mesa Longa Rústica', 'Mesas', 'table', 1.8, 0.66, 0.75],
  ['WoodenTable_03', 'Mesa Bancada Madeira', 'Mesas', 'table', 1.33, 0.56, 0.83],
  ['wooden_picnic_table', 'Mesa Piquenique Externa', 'Mesas', 'table', 2.24, 3.02, 0.75],
  ['outdoor_table_chair_set_01', 'Conjunto Mesa Externa', 'Mesas', 'table', 0.78, 1.83, 0.86],
  ['metal_office_desk', 'Escrivaninha Industrial', 'Mesas', 'workDesk', 2.0, 0.95, 0.79],
  ['SchoolDesk_01', 'Mesa de Estudo Compacta', 'Mesas', 'workDesk', 0.71, 0.55, 0.88],
  ['modern_coffee_table_01', 'Mesa de Centro Moderna', 'Mesas', 'coffee', 1.2, 0.6, 0.39],
  ['modern_coffee_table_02', 'Mesa de Centro Quadrada', 'Mesas', 'coffee', 1.2, 1.2, 0.37],
  ['coffee_table_round_01', 'Mesa de Centro Redonda', 'Mesas', 'coffee', 1.3, 1.3, 0.49],
  ['CoffeeTable_01', 'Mesa de Centro Madeira', 'Mesas', 'coffee', 1.54, 0.97, 0.52],
  ['industrial_coffee_table', 'Mesa de Centro Industrial', 'Mesas', 'coffee', 0.78, 0.76, 0.64],
  ['gothic_coffee_table', 'Mesa de Centro Clássica', 'Mesas', 'coffee', 1.44, 1.44, 0.56],
  ['chinese_tea_table', 'Mesa de Chá Baixa', 'Mesas', 'coffee', 0.84, 0.84, 0.5],
  ['side_table_01', 'Mesa Lateral Compacta', 'Mesas', 'sideTable', 0.55, 0.45, 0.55],
  ['side_table_tall_01', 'Mesa Lateral Alta', 'Mesas', 'sideTable', 0.38, 0.38, 0.76],
  ['small_wooden_table_01', 'Mesa de Apoio Madeira', 'Mesas', 'sideTable', 0.92, 0.44, 0.53],
  ['WoodenTable_02', 'Mesinha Quadrada Apoio', 'Mesas', 'sideTable', 0.3, 0.3, 0.42],
  ['gallinera_table', 'Mesa Baixa Rústica', 'Mesas', 'sideTable', 0.83, 0.52, 0.49],
  ['ClassicConsole_01', 'Aparador Clássico', 'Mesas', 'sideboard', 1.54, 0.59, 0.95],
  ['chinese_console_table', 'Aparador Oriental', 'Mesas', 'sideboard', 1.72, 0.34, 0.66],

  // Armários, Cômodas e Criados-mudos
  ['modern_wooden_cabinet', 'Rack / Buffet Moderno', 'Armários', 'desk', 2.44, 0.52, 0.68],
  ['ClassicNightstand_01', 'Criado-mudo Clássico', 'Armários', 'nightstand', 0.57, 0.42, 0.7],
  ['painted_wooden_nightstand', 'Criado-mudo Madeira', 'Armários', 'nightstand', 0.5, 0.51, 0.62],
  ['GothicCommode_01', 'Cômoda Clássica Madeira', 'Armários', 'dresser', 1.2, 0.58, 1.21],
  ['vintage_wooden_drawer_01', 'Cômoda Gaveteiro Vintage', 'Armários', 'dresser', 1.72, 1.01, 1.09],
  ['drawer_cabinet', 'Gaveteiro Vertical', 'Armários', 'dresser', 1.14, 0.49, 1.88],
  ['painted_wooden_cabinet', 'Balcão Madeira Pintada', 'Armários', 'cabinet', 1.19, 0.62, 1.18],
  ['painted_wooden_cabinet_02', 'Armário Alto Madeira', 'Armários', 'wardrobe', 1.0, 0.73, 2.3],
  ['vintage_cabinet_01', 'Guarda-roupa / Cristaleira Vintage', 'Armários', 'wardrobe', 2.02, 0.67, 2.24],
  ['GothicCabinet_01', 'Armário Clássico 2 Portas', 'Armários', 'wardrobe', 1.72, 1.13, 2.3],
  ['chinese_cabinet', 'Armário Oriental Alto', 'Armários', 'wardrobe', 1.26, 0.55, 2.3],
  ['chinese_commode', 'Buffet Oriental Amplo', 'Armários', 'sideboard', 2.6, 0.75, 1.25],

  // Camas
  ['GothicBed_01', 'Cama Casal Clássica', 'Camas', 'bed', 1.49, 2.04, 1.53],
  ['old_bed_frame', 'Cama Solteiro Ferro', 'Camas', 'singleBed', 0.9, 2.0, 1.2],

  // Estantes e Prateleiras
  ['Shelf_01', 'Estante Alta Minimalista', 'Estantes', 'bookshelf', 1.0, 0.26, 2.08],
  ['wooden_display_shelves_01', 'Estante Expositora Madeira', 'Estantes', 'bookshelf', 1.08, 0.37, 1.56],
  ['wooden_bookshelf_worn', 'Estante Livreiro Rústica', 'Estantes', 'bookshelf', 1.37, 0.58, 2.06],
  ['painted_wooden_shelves', 'Prateleira Baixa Madeira', 'Estantes', 'bookshelf', 0.51, 0.37, 1.13],
  ['steel_frame_shelves_01', 'Estante Industrial Aço', 'Estantes', 'bookshelf', 1.1, 0.5, 2.14],
  ['steel_frame_shelves_02', 'Estante Industrial Estreita', 'Estantes', 'bookshelf', 0.59, 0.5, 2.14],
  ['steel_frame_shelves_03', 'Estante Industrial Larga', 'Estantes', 'bookshelf', 2.35, 0.72, 2.3],
  ['worn_metal_rack', 'Rack Metálico Industrial', 'Estantes', 'bookshelf', 0.92, 0.6, 1.9],

  // Plantas e Decoração
  ['potted_plant_01', 'Planta em Vaso Grande', 'Plantas e Decor', 'plant', 0.59, 0.64, 1.35],
  ['potted_plant_02', 'Planta em Vaso Média', 'Plantas e Decor', 'plant', 0.7, 0.66, 0.84],
  ['potted_plant_04', 'Suculenta em Vaso', 'Plantas e Decor', 'plant', 0.22, 0.22, 0.27],
  ['planter_box_01', 'Jardineira Madeira Pequena', 'Plantas e Decor', 'plant', 0.91, 0.41, 0.42],
  ['planter_box_02', 'Jardineira Madeira Média', 'Plantas e Decor', 'plant', 1.25, 0.47, 0.45],
  ['planter_box_03', 'Jardineira Alta Madeira', 'Plantas e Decor', 'plant', 0.91, 0.66, 0.86],
  ['chinese_screen_panels', 'Biombo Decorativo', 'Plantas e Decor', 'sideboard', 1.29, 0.38, 1.6],
];

export const EXTERNAL_FURNITURE_MODELS: readonly ExternalFurnitureModel[] = RAW_MODELS.map(
  ([assetId, name, category, kind, w, d, h]) => ({
    assetId,
    modelId: `polyhaven:${assetId}`,
    name,
    label: name,
    category,
    kind,
    w: Math.max(0.15, w),
    d: Math.max(0.15, d),
    h: Math.max(0.15, h),
    thumbUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${assetId}.png?width=256`,
    source: 'Poly Haven (CC0)',
  }),
);

const byModelId = new Map(EXTERNAL_FURNITURE_MODELS.map(m => [m.modelId, m]));

export function getExternalModel(modelId?: string): ExternalFurnitureModel | undefined {
  return modelId ? byModelId.get(modelId) : undefined;
}

export function parsePolyHavenAssetId(modelId: string): string | null {
  if (!modelId.startsWith('polyhaven:')) return null;
  const assetId = modelId.slice('polyhaven:'.length).trim();
  return /^[a-zA-Z0-9_-]+$/.test(assetId) ? assetId : null;
}

export function resolvePolyHavenUrl(
  requestedUrl: string,
  gltfUrl: string,
  include: Record<string, { url?: string }>,
): string {
  if (requestedUrl === gltfUrl) return requestedUrl;
  for (const [relPath, meta] of Object.entries(include)) {
    const cleanRel = relPath.replace(/^\/+/, '');
    if (meta?.url && (requestedUrl.endsWith('/' + cleanRel) || requestedUrl === cleanRel)) {
      return meta.url;
    }
  }
  const match = requestedUrl.match(/\/Models\/gltf\/1k\/([^/]+)\/textures\/(.+)$/);
  if (match) return `https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/${match[1]}/${match[2]}`;
  return requestedUrl;
}

export function computeExternalModelFit(
  boxMin: { x: number; y: number; z: number },
  boxMax: { x: number; y: number; z: number },
  target: { w: number; d: number; h?: number },
): { scale: [number, number, number]; position: [number, number, number] } | null {
  const sizeX = boxMax.x - boxMin.x;
  const sizeY = boxMax.y - boxMin.y;
  const sizeZ = boxMax.z - boxMin.z;
  if (sizeX <= 1e-4 || sizeY <= 1e-4 || sizeZ <= 1e-4) return null;
  const centerX = (boxMin.x + boxMax.x) / 2;
  const centerZ = (boxMin.z + boxMax.z) / 2;
  const sx = target.w / sizeX;
  const sz = target.d / sizeZ;
  const sy = target.h ? target.h / sizeY : (sx + sz) / 2;
  return {
    scale: [sx, sy, sz],
    position: [-centerX * sx, -boxMin.y * sy, -centerZ * sz],
  };
}

import type { ItemPreset, Kind } from './plan';

export type LocalFurniturePack = 'kenney' | 'quaternius';

export type LocalFurnitureCategory =
  | 'Sofás'
  | 'Poltronas'
  | 'Cadeiras'
  | 'Mesas'
  | 'Camas'
  | 'Armários'
  | 'Estantes'
  | 'Cozinha'
  | 'Banheiro'
  | 'Tapetes';

export const LOCAL_FURNITURE_CATEGORIES: readonly LocalFurnitureCategory[] = [
  'Sofás',
  'Poltronas',
  'Cadeiras',
  'Mesas',
  'Camas',
  'Armários',
  'Estantes',
  'Cozinha',
  'Banheiro',
  'Tapetes',
];

export type LocalFurnitureModel = ItemPreset & {
  file: string;
  pack: LocalFurniturePack;
  modelId: string;
  name: string;
  category: LocalFurnitureCategory;
  source: string;
};

type RawLocalEntry = readonly [
  pack: LocalFurniturePack,
  file: string,
  name: string,
  category: LocalFurnitureCategory,
  kind: Kind,
  w: number,
  d: number,
  h: number,
];

const RAW_LOCAL_MODELS: readonly RawLocalEntry[] = [
  // Kenney — Sofás e Bancos
  ['kenney', 'loungeSofa', 'Sofá Lounge 3 Lugares', 'Sofás', 'sofa', 2.2, 0.9, 0.82],
  ['kenney', 'loungeSofaLong', 'Sofá Retrátil Longo', 'Sofás', 'sofa', 2.6, 0.92, 0.82],
  ['kenney', 'loungeSofaCorner', 'Sofá de Canto Lounge', 'Sofás', 'sofaL', 2.4, 1.8, 0.82],
  ['kenney', 'loungeDesignSofa', 'Sofá Design 2 Lugares', 'Sofás', 'sofa', 1.85, 0.86, 0.78],
  ['kenney', 'loungeDesignSofaCorner', 'Sofá Design de Canto', 'Sofás', 'sofaL', 2.45, 1.85, 0.78],
  ['kenney', 'loungeSofaOttoman', 'Otomana / Puff Lounge', 'Poltronas', 'puff', 0.85, 0.65, 0.45],
  ['kenney', 'loungeChair', 'Poltrona Lounge', 'Poltronas', 'armchair', 0.86, 0.84, 0.8],
  ['kenney', 'loungeChairRelax', 'Poltrona Relax', 'Poltronas', 'armchair', 0.88, 0.95, 0.85],
  ['kenney', 'loungeDesignChair', 'Poltrona Design', 'Poltronas', 'armchair', 0.82, 0.8, 0.78],
  ['kenney', 'bench', 'Banco Madeira', 'Sofás', 'sofa', 1.35, 0.45, 0.48],
  ['kenney', 'benchCushion', 'Banco Estofado', 'Sofás', 'sofa', 1.35, 0.48, 0.5],
  ['kenney', 'benchCushionLow', 'Banco Baixo Estofado', 'Poltronas', 'puff', 1.2, 0.46, 0.42],

  // Kenney — Camas e Quarto
  ['kenney', 'bedDouble', 'Cama Casal', 'Camas', 'bed', 1.6, 2.08, 0.95],
  ['kenney', 'bedSingle', 'Cama Solteiro', 'Camas', 'singleBed', 0.98, 2.0, 0.9],
  ['kenney', 'bedBunk', 'Beliche', 'Camas', 'bunkBed', 1.0, 2.02, 1.75],
  ['kenney', 'cabinetBed', 'Criado-mudo Simples', 'Armários', 'nightstand', 0.5, 0.44, 0.55],
  ['kenney', 'cabinetBedDrawer', 'Criado-mudo Gaveta', 'Armários', 'nightstand', 0.52, 0.44, 0.56],
  ['kenney', 'cabinetBedDrawerTable', 'Criado-mudo c/ Bandeja', 'Armários', 'nightstand', 0.52, 0.46, 0.58],

  // Kenney — Cadeiras e Banquetas
  ['kenney', 'chair', 'Cadeira Clássica', 'Cadeiras', 'chair', 0.48, 0.5, 0.88],
  ['kenney', 'chairCushion', 'Cadeira Estofada', 'Cadeiras', 'chair', 0.49, 0.52, 0.88],
  ['kenney', 'chairDesk', 'Cadeira de Escritório', 'Cadeiras', 'officeChair', 0.62, 0.62, 1.05],
  ['kenney', 'chairModernCushion', 'Cadeira Moderna Estofada', 'Cadeiras', 'chair', 0.5, 0.52, 0.86],
  ['kenney', 'chairModernFrameCushion', 'Cadeira Moderna Armação', 'Cadeiras', 'chair', 0.52, 0.52, 0.84],
  ['kenney', 'chairRounded', 'Cadeira Arredondada', 'Cadeiras', 'chair', 0.54, 0.54, 0.82],
  ['kenney', 'stoolBar', 'Banqueta Alta Redonda', 'Cadeiras', 'stool', 0.4, 0.4, 0.75],
  ['kenney', 'stoolBarSquare', 'Banqueta Alta Quadrada', 'Cadeiras', 'stool', 0.4, 0.4, 0.75],

  // Kenney — Mesas e Escrivaninhas
  ['kenney', 'table', 'Mesa de Jantar', 'Mesas', 'table', 1.6, 0.9, 0.76],
  ['kenney', 'tableCloth', 'Mesa com Toalha', 'Mesas', 'table', 1.6, 0.9, 0.76],
  ['kenney', 'tableCross', 'Mesa Pé em X', 'Mesas', 'table', 1.7, 0.95, 0.76],
  ['kenney', 'tableCrossCloth', 'Mesa Pé em X c/ Toalha', 'Mesas', 'table', 1.7, 0.95, 0.76],
  ['kenney', 'tableGlass', 'Mesa Tampo de Vidro', 'Mesas', 'table', 1.6, 0.9, 0.76],
  ['kenney', 'tableRound', 'Mesa Redonda', 'Mesas', 'roundTable', 1.2, 1.2, 0.76],
  ['kenney', 'tableCoffee', 'Mesa de Centro', 'Mesas', 'coffee', 1.15, 0.62, 0.42],
  ['kenney', 'tableCoffeeSquare', 'Mesa de Centro Quadrada', 'Mesas', 'coffee', 0.85, 0.85, 0.42],
  ['kenney', 'tableCoffeeGlass', 'Mesa de Centro Vidro', 'Mesas', 'coffee', 1.15, 0.62, 0.42],
  ['kenney', 'tableCoffeeGlassSquare', 'Mesa de Centro Vidro Quad.', 'Mesas', 'coffee', 0.85, 0.85, 0.42],
  ['kenney', 'sideTable', 'Mesa Lateral', 'Mesas', 'sideTable', 0.5, 0.5, 0.56],
  ['kenney', 'sideTableDrawers', 'Mesa Lateral c/ Gavetas', 'Mesas', 'sideTable', 0.52, 0.48, 0.58],
  ['kenney', 'desk', 'Escrivaninha', 'Mesas', 'workDesk', 1.4, 0.65, 0.76],
  ['kenney', 'deskCorner', 'Escrivaninha de Canto', 'Mesas', 'workDesk', 1.55, 1.2, 0.76],

  // Kenney — Estantes, Racks e Armários
  ['kenney', 'bookcaseClosed', 'Estante Fechada', 'Estantes', 'bookshelf', 0.95, 0.4, 1.85],
  ['kenney', 'bookcaseClosedDoors', 'Armário Estante c/ Portas', 'Armários', 'wardrobe', 1.0, 0.45, 1.85],
  ['kenney', 'bookcaseClosedWide', 'Estante Fechada Larga', 'Estantes', 'bookshelf', 1.45, 0.42, 1.85],
  ['kenney', 'bookcaseOpen', 'Estante Aberta Alta', 'Estantes', 'bookshelf', 0.95, 0.4, 1.85],
  ['kenney', 'bookcaseOpenLow', 'Estante Baixa Aberta', 'Estantes', 'bookshelf', 1.1, 0.38, 0.95],
  ['kenney', 'cabinetTelevision', 'Rack de TV', 'Armários', 'desk', 1.8, 0.45, 0.55],
  ['kenney', 'cabinetTelevisionDoors', 'Rack de TV c/ Portas', 'Armários', 'desk', 1.9, 0.46, 0.58],
  ['kenney', 'coatRack', 'Cabideiro de Parede', 'Armários', 'sideboard', 0.8, 0.2, 0.35],
  ['kenney', 'coatRackStanding', 'Cabideiro de Pé', 'Armários', 'sideTable', 0.45, 0.45, 1.75],

  // Kenney — Cozinha e Lavanderia
  ['kenney', 'kitchenBar', 'Balcão Bar Cozinha', 'Cozinha', 'island', 1.2, 0.55, 0.92],
  ['kenney', 'kitchenBarEnd', 'Balcão Bar Terminal', 'Cozinha', 'island', 0.7, 0.55, 0.92],
  ['kenney', 'kitchenCabinet', 'Armário Balcão Cozinha', 'Cozinha', 'cabinet', 0.8, 0.6, 0.9],
  ['kenney', 'kitchenCabinetCornerInner', 'Balcão Canto Cozinha', 'Cozinha', 'cabinet', 0.9, 0.9, 0.9],
  ['kenney', 'kitchenCabinetCornerRound', 'Balcão Canto Arredondado', 'Cozinha', 'cabinet', 0.7, 0.7, 0.9],
  ['kenney', 'kitchenCabinetDrawer', 'Gaveteiro Cozinha', 'Cozinha', 'cabinet', 0.8, 0.6, 0.9],
  ['kenney', 'kitchenCabinetUpper', 'Armário Aéreo Cozinha', 'Cozinha', 'cabinet', 0.8, 0.36, 0.7],
  ['kenney', 'kitchenCabinetUpperCorner', 'Aéreo Canto Cozinha', 'Cozinha', 'cabinet', 0.65, 0.65, 0.7],
  ['kenney', 'kitchenCabinetUpperDouble', 'Aéreo Duplo Cozinha', 'Cozinha', 'cabinet', 1.2, 0.36, 0.7],
  ['kenney', 'kitchenCabinetUpperLow', 'Aéreo Baixo Cozinha', 'Cozinha', 'cabinet', 0.8, 0.36, 0.42],
  ['kenney', 'kitchenFridge', 'Geladeira Padrão', 'Cozinha', 'fridge', 0.72, 0.7, 1.8],
  ['kenney', 'kitchenFridgeBuiltIn', 'Geladeira Embutida', 'Cozinha', 'fridge', 0.76, 0.72, 1.9],
  ['kenney', 'kitchenFridgeLarge', 'Geladeira Side-by-Side', 'Cozinha', 'fridge', 0.95, 0.74, 1.85],
  ['kenney', 'kitchenFridgeSmall', 'Frigobar', 'Cozinha', 'fridge', 0.52, 0.52, 0.88],
  ['kenney', 'kitchenSink', 'Balcão c/ Pia Cozinha', 'Cozinha', 'sink', 1.2, 0.62, 0.92],
  ['kenney', 'kitchenStove', 'Fogão a Gás', 'Cozinha', 'stove', 0.65, 0.65, 0.9],
  ['kenney', 'kitchenStoveElectric', 'Fogão Elétrico', 'Cozinha', 'stove', 0.65, 0.65, 0.9],
  ['kenney', 'washer', 'Máquina de Lavar', 'Cozinha', 'washer', 0.62, 0.64, 0.88],
  ['kenney', 'dryer', 'Secadora de Roupas', 'Cozinha', 'washer', 0.62, 0.64, 0.88],
  ['kenney', 'washerDryerStacked', 'Lava e Seca Torre', 'Cozinha', 'washer', 0.64, 0.66, 1.75],

  // Kenney — Banheiro
  ['kenney', 'bathroomCabinet', 'Gabinete Banheiro', 'Banheiro', 'bathSink', 0.75, 0.48, 0.85],
  ['kenney', 'bathroomCabinetDrawer', 'Gabinete Banheiro Gavetas', 'Banheiro', 'bathSink', 0.85, 0.5, 0.85],
  ['kenney', 'bathroomSink', 'Pia de Coluna', 'Banheiro', 'bathSink', 0.55, 0.45, 0.85],
  ['kenney', 'bathroomSinkSquare', 'Lavatório Quadrado', 'Banheiro', 'bathSink', 0.6, 0.48, 0.85],
  ['kenney', 'bathtub', 'Banheira Retangular', 'Banheiro', 'bathtub', 1.7, 0.8, 0.58],
  ['kenney', 'shower', 'Box Chuveiro Reto', 'Banheiro', 'shower', 0.95, 0.95, 2.0],
  ['kenney', 'showerRound', 'Box Chuveiro Redondo', 'Banheiro', 'shower', 0.95, 0.95, 2.0],
  ['kenney', 'toilet', 'Vaso Sanitário', 'Banheiro', 'toilet', 0.42, 0.7, 0.74],
  ['kenney', 'toiletSquare', 'Vaso Sanitário Quadrado', 'Banheiro', 'toilet', 0.42, 0.7, 0.74],

  // Kenney — Tapetes
  ['kenney', 'rugRectangle', 'Tapete Retangular', 'Tapetes', 'rug', 2.4, 1.6, 0.02],
  ['kenney', 'rugRound', 'Tapete Redondo', 'Tapetes', 'rug', 1.8, 1.8, 0.02],
  ['kenney', 'rugRounded', 'Tapete Bordas Arredond.', 'Tapetes', 'rug', 2.2, 1.5, 0.02],
  ['kenney', 'rugSquare', 'Tapete Quadrado', 'Tapetes', 'rug', 1.8, 1.8, 0.02],

  // Quaternius — Sofás
  ['quaternius', 'Couch_Large1', 'Sofá Amplo 1', 'Sofás', 'sofa', 2.4, 0.95, 0.85],
  ['quaternius', 'Couch_Large2', 'Sofá Amplo 2', 'Sofás', 'sofa', 2.5, 0.98, 0.88],
  ['quaternius', 'Couch_Large3', 'Sofá Amplo 3', 'Sofás', 'sofa', 2.45, 0.95, 0.86],
  ['quaternius', 'Couch_Medium1', 'Sofá 2 Lugares 1', 'Sofás', 'sofa', 1.8, 0.9, 0.85],
  ['quaternius', 'Couch_Medium2', 'Sofá 2 Lugares 2', 'Sofás', 'sofa', 1.85, 0.92, 0.84],
  ['quaternius', 'Couch_Small1', 'Poltrona Sofá 1', 'Poltronas', 'armchair', 0.95, 0.88, 0.84],
  ['quaternius', 'Couch_Small2', 'Poltrona Sofá 2', 'Poltronas', 'armchair', 0.92, 0.86, 0.82],
  ['quaternius', 'Couch_L', 'Sofá em L Amplo', 'Sofás', 'sofaL', 2.7, 1.9, 0.86],

  // Quaternius — Camas
  ['quaternius', 'Bed_King', 'Cama King', 'Camas', 'bed', 1.95, 2.1, 1.0],
  ['quaternius', 'Bed_Single', 'Cama Solteiro Q', 'Camas', 'singleBed', 1.0, 2.0, 0.92],
  ['quaternius', 'Bed_Bunk', 'Beliche Q', 'Camas', 'bunkBed', 1.02, 2.02, 1.8],

  // Quaternius — Cadeiras e Mesas
  ['quaternius', 'Chair_1', 'Cadeira Estilizada 1', 'Cadeiras', 'chair', 0.5, 0.52, 0.9],
  ['quaternius', 'Chair_2', 'Cadeira Estilizada 2', 'Cadeiras', 'chair', 0.52, 0.54, 0.92],
  ['quaternius', 'Chair_3', 'Cadeira Estilizada 3', 'Cadeiras', 'chair', 0.5, 0.52, 0.88],
  ['quaternius', 'Chair_4', 'Cadeira Estilizada 4', 'Cadeiras', 'chair', 0.52, 0.54, 0.9],
  ['quaternius', 'Stool', 'Banqueta Q', 'Cadeiras', 'stool', 0.42, 0.42, 0.72],
  ['quaternius', 'Table_RoundLarge', 'Mesa Redonda Grande Q', 'Mesas', 'roundTable', 1.4, 1.4, 0.76],
  ['quaternius', 'Table_RoundSmall', 'Mesa Lateral Redonda 1', 'Mesas', 'sideTable', 0.55, 0.55, 0.55],
  ['quaternius', 'Table_RoundSmall2', 'Mesa Lateral Redonda 2', 'Mesas', 'sideTable', 0.52, 0.52, 0.54],

  // Quaternius — Cômodas, Criados-mudos e Estantes
  ['quaternius', 'Drawer_1', 'Cômoda 1', 'Armários', 'dresser', 1.1, 0.48, 0.9],
  ['quaternius', 'Drawer_2', 'Cômoda 2', 'Armários', 'dresser', 1.25, 0.5, 0.92],
  ['quaternius', 'Drawer_3', 'Cômoda Alta 3', 'Armários', 'dresser', 0.9, 0.48, 1.25],
  ['quaternius', 'Drawer_4', 'Cômoda 4', 'Armários', 'dresser', 1.15, 0.48, 0.9],
  ['quaternius', 'Drawer_5', 'Cômoda Ampla 5', 'Armários', 'dresser', 1.4, 0.52, 0.92],
  ['quaternius', 'NightStand_1', 'Criado-mudo Q1', 'Armários', 'nightstand', 0.5, 0.42, 0.55],
  ['quaternius', 'NightStand_2', 'Criado-mudo Q2', 'Armários', 'nightstand', 0.52, 0.42, 0.56],
  ['quaternius', 'NightStand_3', 'Criado-mudo Q3', 'Armários', 'nightstand', 0.48, 0.42, 0.54],
  ['quaternius', 'Bookshelf', 'Estante Livreiro Q', 'Estantes', 'bookshelf', 1.1, 0.38, 1.95],
  ['quaternius', 'Shelf_1', 'Prateleira 1', 'Estantes', 'bookshelf', 1.0, 0.32, 0.35],
  ['quaternius', 'Shelf_2', 'Prateleira 2', 'Estantes', 'bookshelf', 1.2, 0.32, 0.4],
  ['quaternius', 'Shelf_Large', 'Estante Grande Q', 'Estantes', 'bookshelf', 1.4, 0.4, 1.9],
  ['quaternius', 'Shelf_Small1', 'Prateleira Pequena 1', 'Estantes', 'bookshelf', 0.7, 0.28, 0.25],
  ['quaternius', 'Shelf_Small2', 'Prateleira Pequena 2', 'Estantes', 'bookshelf', 0.75, 0.28, 0.28],
  ['quaternius', 'Shelf_Small3', 'Prateleira Pequena 3', 'Estantes', 'bookshelf', 0.65, 0.26, 0.22],

  // Quaternius — Cozinha
  ['quaternius', 'Kitchen_Cabinet1', 'Balcão Cozinha Q1', 'Cozinha', 'cabinet', 0.85, 0.6, 0.9],
  ['quaternius', 'Kitchen_Cabinet2', 'Balcão Cozinha Q2', 'Cozinha', 'cabinet', 0.85, 0.6, 0.9],
  ['quaternius', 'Kitchen_CabinetSmall', 'Balcão Pequeno Q', 'Cozinha', 'cabinet', 0.55, 0.58, 0.9],
  ['quaternius', 'Kitchen_1Drawers', 'Balcão 1 Gavetão Q', 'Cozinha', 'cabinet', 0.8, 0.6, 0.9],
  ['quaternius', 'Kitchen_2Drawers', 'Balcão 2 Gavetas Q', 'Cozinha', 'cabinet', 0.8, 0.6, 0.9],
  ['quaternius', 'Kitchen_3Drawers', 'Balcão 3 Gavetas Q', 'Cozinha', 'cabinet', 0.8, 0.6, 0.9],
  ['quaternius', 'Kitchen_Fridge', 'Geladeira Q', 'Cozinha', 'fridge', 0.76, 0.72, 1.85],
  ['quaternius', 'Kitchen_Oven', 'Fogão Q', 'Cozinha', 'stove', 0.65, 0.65, 0.9],
  ['quaternius', 'Kitchen_Oven_Large', 'Fogão Industrial Q', 'Cozinha', 'stove', 0.95, 0.7, 0.92],
  ['quaternius', 'Kitchen_Sink', 'Balcão Pia Q', 'Cozinha', 'sink', 1.2, 0.62, 0.92],

  // Quaternius — Banheiro
  ['quaternius', 'Bathroom_Bathtub', 'Banheira Q', 'Banheiro', 'bathtub', 1.7, 0.8, 0.58],
  ['quaternius', 'Bathroom_Shower1', 'Box Chuveiro Q', 'Banheiro', 'shower', 0.95, 0.95, 2.0],
  ['quaternius', 'Bathroom_Sink', 'Gabinete Pia Banheiro Q', 'Banheiro', 'bathSink', 0.75, 0.5, 0.85],
  ['quaternius', 'Bathroom_Toilet', 'Vaso Sanitário Q1', 'Banheiro', 'toilet', 0.42, 0.72, 0.74],
  ['quaternius', 'Bathroom_Toilet2', 'Vaso Sanitário Q2', 'Banheiro', 'toilet', 0.44, 0.72, 0.76],
  ['quaternius', 'Bathroom_WashingMachine', 'Máquina de Lavar Q', 'Cozinha', 'washer', 0.62, 0.64, 0.88],

  // Quaternius — Tapetes
  ['quaternius', 'Carpet_1', 'Tapete Q1', 'Tapetes', 'rug', 2.4, 1.6, 0.02],
  ['quaternius', 'Carpet_2', 'Tapete Q2', 'Tapetes', 'rug', 2.2, 1.5, 0.02],
  ['quaternius', 'Carpet_Round', 'Tapete Redondo Q', 'Tapetes', 'rug', 1.8, 1.8, 0.02],
];

export const LOCAL_FURNITURE_MODELS: readonly LocalFurnitureModel[] = RAW_LOCAL_MODELS.map(
  ([pack, file, name, category, kind, w, d, h]) => ({
    pack,
    file,
    modelId: `local:${pack}/${file}`,
    name,
    label: name,
    category,
    kind,
    w,
    d,
    h,
    source: pack === 'kenney' ? 'Kenney (CC0)' : 'Quaternius (CC0)',
  }),
);

const localById = new Map(LOCAL_FURNITURE_MODELS.map(m => [m.modelId, m]));

export function getLocalFurnitureModel(modelId?: string): LocalFurnitureModel | undefined {
  return modelId ? localById.get(modelId) : undefined;
}

export function parseLocalFurniturePath(modelId: string): string | null {
  if (!modelId.startsWith('local:')) return null;
  const rel = modelId.slice('local:'.length);
  const match = rel.match(/^(kenney|quaternius)\/([a-zA-Z0-9_-]+)$/);
  return match ? `${match[1]}/${match[2]}.glb` : null;
}

export function resolveLocalFurnitureUrl(modelId: string, baseUrl = '/'): string | null {
  const rel = parseLocalFurniturePath(modelId);
  if (!rel) return null;
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}models/furniture/${rel}`;
}

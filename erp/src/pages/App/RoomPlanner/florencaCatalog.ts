import type { Item, Kind, Point } from './plan';

export type FlorencaFinish = 'canary' | 'angelin';

export type FlorencaCategory = 'Aéreos' | 'Balcões' | 'Torres e Paneleiros' | 'Composição';

export type FlorencaModuleId =
  | 'aereo-40'
  | 'aereo-80'
  | 'aereo-basculante-80'
  | 'aereo-120'
  | 'aereo-canto'
  | 'balcao-40'
  | 'balcao-cooktop-80'
  | 'balcao-pia-120'
  | 'balcao-canto'
  | 'paneleiro-vidro-50'
  | 'cristaleira-65'
  | 'torre-quente-70'
  | 'cozinha-6p-320'
  | 'cozinha-12p-l';

export type FlorencaFinishSpec = {
  id: FlorencaFinish;
  name: string;
  shortName: string;
  finishNote: string;
  wood: number;
  woodDark: number;
  woodLight: number;
  door: number;
  doorRoughness: number;
  doorClearcoat: number;
  doorClearcoatRoughness: number;
  foot: number;
  glass: number;
  woodHex: string;
  woodDarkHex: string;
  woodLightHex: string;
  doorHex: string;
  footHex: string;
  glassHex: string;
};

export const FLORENCA_AERIAL_TOP = 2.2;

export const FLORENCA_FINISHES: Record<FlorencaFinish, FlorencaFinishSpec> = {
  canary: {
    id: 'canary',
    name: 'Canary / Off-White',
    shortName: 'Canary',
    finishNote: 'Madeira dourada Canary + Off-White alto brilho',
    wood: 0x816d47,
    woodDark: 0x675637,
    woodLight: 0xa68f64,
    door: 0xffd2bc,
    doorRoughness: 0.095,
    doorClearcoat: 1,
    doorClearcoatRoughness: 0.05,
    foot: 0xaca173,
    glass: 0x53544b,
    woodHex: '#967f55',
    woodDarkHex: '#766340',
    woodLightHex: '#b29b71',
    doorHex: '#eddfd7',
    footHex: '#aca173',
    glassHex: '#53544b',
  },
  angelin: {
    id: 'angelin',
    name: 'Angelin / Cinza',
    shortName: 'Angelin',
    finishNote: 'Marrom amadeirado Angelin + Cinza fosco',
    wood: 0xd48a54,
    woodDark: 0x9e5f34,
    woodLight: 0xe3a474,
    door: 0xc4beb9,
    doorRoughness: 0.95,
    doorClearcoat: 0,
    doorClearcoatRoughness: 1,
    foot: 0xa19668,
    glass: 0x5c5752,
    woodHex: '#d48a54',
    woodDarkHex: '#9e5f34',
    woodLightHex: '#e3a474',
    doorHex: '#c4beb9',
    footHex: '#a19668',
    glassHex: '#5c5752',
  },
};

export const FLORENCA_FINISH_LIST: readonly FlorencaFinishSpec[] = [
  FLORENCA_FINISHES.canary,
  FLORENCA_FINISHES.angelin,
];

/** Retorna o rótulo correto do acabamento: aéreos usam apenas Canary/Angelin; os demais usam Canary / Off-White e Angelin / Cinza. */
export function getFlorencaFinishLabel(
  mod: Pick<FlorencaModuleSpec, 'aerial'>,
  finish: FlorencaFinish,
): string {
  const spec = FLORENCA_FINISHES[finish];
  return mod.aerial ? spec.shortName : spec.name;
}

/** Retorna a descrição curta do acabamento coerente com o tipo de módulo (aéreo monocolor vs. módulo bicolor). */
export function getFlorencaFinishNote(
  mod: Pick<FlorencaModuleSpec, 'aerial'>,
  finish: FlorencaFinish,
): string {
  if (mod.aerial) {
    return finish === 'angelin' ? 'Marrom amadeirado Angelin' : 'Madeira dourada Canary';
  }
  return FLORENCA_FINISHES[finish].finishNote;
}

/** Retorna o background da bolinha de cor (sólida nos aéreos; dividida madeira/porta nos demais módulos). */
export function getFlorencaFinishSwatch(
  mod: Pick<FlorencaModuleSpec, 'aerial'>,
  finish: FlorencaFinish,
): string {
  const spec = FLORENCA_FINISHES[finish];
  return mod.aerial ? spec.woodHex : `linear-gradient(135deg, ${spec.woodHex} 50%, ${spec.doorHex} 50%)`;
}

export const FLORENCA_CATEGORIES: readonly FlorencaCategory[] = [
  'Aéreos',
  'Balcões',
  'Torres e Paneleiros',
  'Composição',
];

export type FlorencaModuleSpec = {
  moduleId: FlorencaModuleId;
  name: string;
  shortName: string;
  badge: string;
  category: FlorencaCategory;
  kind: Kind;
  w: number;
  d: number;
  h: number;
  elevation: number;
  aerial?: boolean;
  corner?: boolean;
  wingDepth?: number;
  erpCodes: readonly string[];
};

export const FLORENCA_MODULES: readonly FlorencaModuleSpec[] = [
  {
    moduleId: 'aereo-40',
    name: 'Aéreo 1 Porta 40cm Florença',
    shortName: 'Aéreo 40cm',
    badge: 'Aéreo',
    category: 'Aéreos',
    kind: 'cabinet',
    w: 0.4,
    d: 0.325,
    h: 0.61,
    elevation: 1.59,
    aerial: true,
    erpCodes: ['004087'],
  },
  {
    moduleId: 'aereo-80',
    name: 'Aéreo 2 Portas 80cm Florença',
    shortName: 'Aéreo 80cm',
    badge: 'Aéreo',
    category: 'Aéreos',
    kind: 'cabinet',
    w: 0.8,
    d: 0.32,
    h: 0.61,
    elevation: 1.59,
    aerial: true,
    erpCodes: ['000305'],
  },
  {
    moduleId: 'aereo-basculante-80',
    name: 'Aéreo Suggar / Geladeira 80cm Florença',
    shortName: 'Suggar/Gelad. 80',
    badge: 'Aéreo',
    category: 'Aéreos',
    kind: 'cabinet',
    w: 0.8,
    d: 0.32,
    h: 0.34,
    elevation: 1.86,
    aerial: true,
    erpCodes: [],
  },
  {
    moduleId: 'aereo-120',
    name: 'Aéreo 3 Portas 1,20m Florença',
    shortName: 'Aéreo 1,20m',
    badge: 'Aéreo',
    category: 'Aéreos',
    kind: 'cabinet',
    w: 1.2,
    d: 0.32,
    h: 0.61,
    elevation: 1.59,
    aerial: true,
    erpCodes: ['000213'],
  },
  {
    moduleId: 'aereo-canto',
    name: 'Aéreo Canto Oblíquo 80cm Florença',
    shortName: 'Aéreo Canto',
    badge: 'Canto',
    category: 'Aéreos',
    kind: 'cabinet',
    w: 0.8,
    d: 0.8,
    h: 0.61,
    elevation: 1.59,
    aerial: true,
    corner: true,
    wingDepth: 0.32,
    erpCodes: ['004084'],
  },
  {
    moduleId: 'balcao-40',
    name: 'Balcão 1 Porta 40cm Florença',
    shortName: 'Balcão 40cm',
    badge: 'Balcão',
    category: 'Balcões',
    kind: 'cabinet',
    w: 0.4,
    d: 0.53,
    h: 0.9,
    elevation: 0,
    erpCodes: ['004085'],
  },
  {
    moduleId: 'balcao-cooktop-80',
    name: 'Balcão 2 Portas 80cm Florença',
    shortName: 'Balcão 80cm',
    badge: 'Balcão',
    category: 'Balcões',
    kind: 'cabinet',
    w: 0.8,
    d: 0.53,
    h: 0.9,
    elevation: 0,
    erpCodes: ['000216'],
  },
  {
    moduleId: 'balcao-pia-120',
    name: 'Balcão Pia 1,20m 2P 3G Florença',
    shortName: 'Balcão Pia 1,20m',
    badge: 'Balcão',
    category: 'Balcões',
    kind: 'cabinet',
    w: 1.2,
    d: 0.53,
    h: 0.874,
    elevation: 0,
    erpCodes: ['000217'],
  },
  {
    moduleId: 'balcao-canto',
    name: 'Balcão Canto Oblíquo 80cm Florença',
    shortName: 'Balcão Canto',
    badge: 'Canto',
    category: 'Balcões',
    kind: 'cabinet',
    w: 0.8,
    d: 0.8,
    h: 0.9,
    elevation: 0,
    corner: true,
    wingDepth: 0.53,
    erpCodes: ['004055'],
  },
  {
    moduleId: 'paneleiro-vidro-50',
    name: 'Paneleiro c/ Vidro 50cm Florença',
    shortName: 'Paneleiro 50cm',
    badge: 'Torre',
    category: 'Torres e Paneleiros',
    kind: 'cabinet',
    w: 0.5,
    d: 0.52,
    h: 2.2,
    elevation: 0,
    erpCodes: ['000214'],
  },
  {
    moduleId: 'cristaleira-65',
    name: 'Cristaleira Dupla 65cm c/ LED Florença',
    shortName: 'Cristaleira 65cm',
    badge: 'LED',
    category: 'Torres e Paneleiros',
    kind: 'sideboard',
    w: 0.65,
    d: 0.53,
    h: 2.2,
    elevation: 0,
    erpCodes: ['004086'],
  },
  {
    moduleId: 'torre-quente-70',
    name: 'Torre Quente 70cm Forno/Micro Florença',
    shortName: 'Torre Quente 70cm',
    badge: 'Torre',
    category: 'Torres e Paneleiros',
    kind: 'cabinet',
    w: 0.7,
    d: 0.53,
    h: 2.2,
    elevation: 0,
    erpCodes: ['000215'],
  },
  {
    moduleId: 'cozinha-6p-320',
    name: 'Composição Florença 3,20m',
    shortName: 'Composição 3,20m',
    badge: 'Composição',
    category: 'Composição',
    kind: 'cabinet',
    w: 3.2,
    d: 0.53,
    h: 2.2,
    elevation: 0,
    erpCodes: ['000253', '000001-COMP'],
  },
  {
    moduleId: 'cozinha-12p-l',
    name: 'Composição Florença L 3,55×3,10m',
    shortName: 'Composição L',
    badge: 'Composição',
    category: 'Composição',
    kind: 'cabinet',
    w: 3.55,
    d: 3.1,
    h: 2.2,
    elevation: 0,
    erpCodes: [],
  },
];

const modulesById = new Map<FlorencaModuleId, FlorencaModuleSpec>(
  FLORENCA_MODULES.map(m => [m.moduleId, m]),
);

const modulesByErpCode = new Map<string, FlorencaModuleSpec>();
for (const mod of FLORENCA_MODULES) {
  for (const code of mod.erpCodes) {
    modulesByErpCode.set(code.toUpperCase(), mod);
  }
}

export function buildFlorencaModelId(moduleId: FlorencaModuleId, finish: FlorencaFinish = 'canary') {
  return `florenca:${moduleId}:${finish}`;
}

/** Indica se o módulo/composição Florença inclui a Cristaleira 65 cm com iluminação LED interna. */
export function hasFlorencaLed(modelId?: string): boolean {
  const parsed = parseFlorencaModelId(modelId);
  return Boolean(parsed && (parsed.moduleId === 'cristaleira-65' || parsed.moduleId === 'cozinha-12p-l'));
}

export type ParsedFlorencaModel = {
  moduleId: FlorencaModuleId;
  finish: FlorencaFinish;
  module: FlorencaModuleSpec;
  palette: FlorencaFinishSpec;
};

export function parseFlorencaModelId(modelId?: string): ParsedFlorencaModel | null {
  if (!modelId || !modelId.startsWith('florenca:')) return null;
  const [, rawModule, rawFinish] = modelId.split(':');
  const mod = modulesById.get(rawModule as FlorencaModuleId);
  if (!mod) return null;
  const finish: FlorencaFinish = rawFinish === 'angelin' ? 'angelin' : 'canary';
  return {
    moduleId: mod.moduleId,
    finish,
    module: mod,
    palette: FLORENCA_FINISHES[finish],
  };
}

export function isAerialFlorencaModel(modelId?: string): boolean {
  return Boolean(parseFlorencaModelId(modelId)?.module.aerial);
}

export function isFlorencaCompositionModel(modelId?: string): boolean {
  const id = parseFlorencaModelId(modelId)?.moduleId;
  return id === 'cozinha-6p-320' || id === 'cozinha-12p-l';
}

type CompositionEntry =
  | { moduleId: FlorencaModuleId; x: number; z: number; rot?: number }
  | { kind: Kind; label: string; x: number; z: number; rot?: number; w: number; d: number; h: number; elevation: number };

const COMPOSITION_LAYOUTS: Record<'cozinha-6p-320' | 'cozinha-12p-l', readonly CompositionEntry[]> = {
  // Composição linear 3,20 m (costas em z = -0,265 m; frente em +Z).
  'cozinha-6p-320': [
    { moduleId: 'paneleiro-vidro-50', x: -1.35, z: -0.265 + 0.52 / 2 },
    { moduleId: 'balcao-pia-120', x: -0.5, z: 0 },
    { kind: 'inoxSink', label: 'Pia inox 1,20m', x: -0.5, z: 0, w: 1.2, d: 0.53, h: 0.026, elevation: 0.874 },
    { moduleId: 'aereo-120', x: -0.5, z: -0.265 + 0.32 / 2 },
    { moduleId: 'balcao-cooktop-80', x: 0.5, z: 0 },
    { kind: 'cooktop', label: 'Cooktop 5 bocas', x: 0.5, z: 0.008, w: 0.68, d: 0.45, h: 0.05, elevation: 0.9 },
    { moduleId: 'aereo-basculante-80', x: 0.5, z: -0.265 + 0.32 / 2 },
    { kind: 'rangeHood', label: 'Depurador / Suggar 80cm', x: 0.5, z: -0.265 + 0.44 / 2, w: 0.79, d: 0.44, h: 0.074, elevation: 1.786 },
    { moduleId: 'torre-quente-70', x: 1.25, z: 0 },
    { kind: 'electricOven', label: 'Forno elétrico', x: 1.25, z: 0.015, w: 0.604, d: 0.45, h: 0.285, elevation: 0.912 },
    { kind: 'microwave', label: 'Micro-ondas', x: 1.25, z: 0.028, w: 0.58, d: 0.415, h: 0.265, elevation: 1.318 },
  ],
  // Composição em L 3,55 × 3,10 m (canto traseiro-direito em +1,775 / -1,55).
  'cozinha-12p-l': [
    // Parede de fundo (frentes voltadas para +Z)
    { moduleId: 'cristaleira-65', x: -1.775 + 0.325, z: -1.55 + 0.53 / 2 },
    { moduleId: 'paneleiro-vidro-50', x: -1.775 + 0.65 + 0.25, z: -1.55 + 0.52 / 2 },
    { moduleId: 'balcao-pia-120', x: -1.775 + 0.65 + 0.5 + 0.6, z: -1.55 + 0.53 / 2 },
    { kind: 'inoxSink', label: 'Pia inox 1,20m', x: -1.775 + 0.65 + 0.5 + 0.6, z: -1.55 + 0.53 / 2, w: 1.2, d: 0.53, h: 0.026, elevation: 0.874 },
    { moduleId: 'aereo-120', x: -1.775 + 0.65 + 0.5 + 0.6, z: -1.55 + 0.32 / 2 },
    { moduleId: 'balcao-40', x: -1.775 + 0.65 + 0.5 + 1.2 + 0.2, z: -1.55 + 0.53 / 2 },
    { moduleId: 'aereo-40', x: -1.775 + 0.65 + 0.5 + 1.2 + 0.2, z: -1.55 + 0.325 / 2 },
    // Cantos oblíquos 80×80 (rotação 90° -> rotation.y = -PI/2)
    { moduleId: 'balcao-canto', x: 1.775 - 0.4, z: -1.55 + 0.4, rot: 90 },
    { moduleId: 'aereo-canto', x: 1.775 - 0.4, z: -1.55 + 0.4, rot: 90 },
    // Parede direita (rotação 90° -> frentes voltadas para -X)
    { moduleId: 'balcao-cooktop-80', x: 1.775 - 0.53 / 2, z: -1.55 + 0.8 + 0.4, rot: 90 },
    { moduleId: 'aereo-80', x: 1.775 - 0.32 / 2, z: -1.55 + 0.8 + 0.4, rot: 90 },
    { moduleId: 'balcao-cooktop-80', x: 1.775 - 0.53 / 2, z: -1.55 + 0.8 + 0.8 + 0.4, rot: 90 },
    { kind: 'cooktop', label: 'Cooktop 5 bocas', x: 1.775 - 0.53 / 2 - 0.008, z: -1.55 + 0.8 + 0.8 + 0.4, rot: 90, w: 0.68, d: 0.45, h: 0.05, elevation: 0.9 },
    { moduleId: 'aereo-basculante-80', x: 1.775 - 0.32 / 2, z: -1.55 + 0.8 + 0.8 + 0.4, rot: 90 },
    { kind: 'rangeHood', label: 'Depurador / Suggar 80cm', x: 1.775 - 0.44 / 2, z: -1.55 + 0.8 + 0.8 + 0.4, rot: 90, w: 0.79, d: 0.44, h: 0.074, elevation: 1.786 },
    { moduleId: 'torre-quente-70', x: 1.775 - 0.53 / 2, z: -1.55 + 0.8 + 0.8 + 0.8 + 0.35, rot: 90 },
    { kind: 'electricOven', label: 'Forno elétrico', x: 1.775 - 0.53 / 2 - 0.015, z: -1.55 + 0.8 + 0.8 + 0.8 + 0.35, rot: 90, w: 0.604, d: 0.45, h: 0.285, elevation: 0.912 },
    { kind: 'microwave', label: 'Micro-ondas', x: 1.775 - 0.53 / 2 - 0.028, z: -1.55 + 0.8 + 0.8 + 0.8 + 0.35, rot: 90, w: 0.58, d: 0.415, h: 0.265, elevation: 1.318 },
  ],
};

/** Expande uma Composição Florença em objetos independentes (módulos + pia inox + eletrodomésticos). */
export function expandFlorencaComposition(
  modelId: string,
  anchor: Point,
  makeId: () => string,
  rotation = 0,
): Item[] | null {
  const parsed = parseFlorencaModelId(modelId);
  if (!parsed || (parsed.moduleId !== 'cozinha-6p-320' && parsed.moduleId !== 'cozinha-12p-l')) return null;
  const entries = COMPOSITION_LAYOUTS[parsed.moduleId];
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const r = (v: number) => Math.round(v * 1000) / 1000;

  return entries.map((entry): Item => {
    const x = r(anchor.x + entry.x * cos - entry.z * sin);
    const y = r(anchor.y + entry.x * sin + entry.z * cos);
    const itemRot = (((rotation + (entry.rot ?? 0)) % 360) + 360) % 360;
    if ('moduleId' in entry) {
      const mod = modulesById.get(entry.moduleId)!;
      const finishLabel = getFlorencaFinishLabel(mod, parsed.finish);
      return {
        id: makeId(),
        type: 'item',
        kind: mod.kind,
        x,
        y,
        w: mod.w,
        d: mod.d,
        h: mod.h,
        rotation: itemRot,
        label: `${mod.name} (${finishLabel})`,
        modelId: buildFlorencaModelId(mod.moduleId, parsed.finish),
      };
    }
    return {
      id: makeId(),
      type: 'item',
      kind: entry.kind,
      x,
      y,
      w: entry.w,
      d: entry.d,
      h: entry.h,
      elevation: entry.elevation,
      rotation: itemRot,
      label: entry.label,
    };
  });
}

// Restaura dimensões moduladas reais em plantas antigas ou importadas com medidas desatualizadas
// (ex.: cozinha em L salva antes de passar de 2,30 m para 3,10 m), preservando o canto encostado nas paredes.
export function normalizeFlorencaCompositionShape<
  T extends { type: string; modelId?: string; x?: number; y?: number; w?: number; d?: number; h?: number; rotation?: number },
>(shape: T): T {
  if (shape.type !== 'item' || !isFlorencaCompositionModel(shape.modelId)) return shape;
  const parsed = parseFlorencaModelId(shape.modelId)!;
  const { w: targetW, d: targetD, h: targetH, moduleId } = parsed.module;
  const curW = shape.w ?? targetW;
  const curD = shape.d ?? targetD;
  const curH = shape.h ?? targetH;
  if (Math.abs(curW - targetW) < 0.001 && Math.abs(curD - targetD) < 0.001 && Math.abs(curH - targetH) < 0.001) {
    return shape;
  }
  const rad = ((shape.rotation ?? 0) * Math.PI) / 180;
  // Na composição em L, mantém o canto traseiro-direito (+w/2, -d/2) fixo; na linear, mantém o fundo (-d/2).
  const localDx = moduleId === 'cozinha-12p-l' ? -(targetW - curW) / 2 : 0;
  const localDz = (targetD - curD) / 2;
  const wx = localDx * Math.cos(rad) - localDz * Math.sin(rad);
  const wy = localDx * Math.sin(rad) + localDz * Math.cos(rad);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return {
    ...shape,
    x: r((shape.x ?? 0) + wx),
    y: r((shape.y ?? 0) + wy),
    w: targetW,
    d: targetD,
    h: targetH,
  };
}

function normalizeText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function inferFlorencaFinish(name: string): FlorencaFinish {
  const text = normalizeText(name);
  if (/\bangelin\b|\bcinza\b/.test(text)) return 'angelin';
  return 'canary';
}

export function inferFlorencaProduct(name: string, code?: string): {
  module: FlorencaModuleSpec;
  finish: FlorencaFinish;
  modelId: string;
} | null {
  const finish = inferFlorencaFinish(name);
  const cleanCode = code?.trim().toUpperCase();
  if (cleanCode) {
    const byCode = modulesByErpCode.get(cleanCode);
    if (byCode) {
      return { module: byCode, finish, modelId: buildFlorencaModelId(byCode.moduleId, finish) };
    }
  }

  const text = normalizeText(name);
  if (!text.includes('florenca')) return null;

  let matched: FlorencaModuleId | null = null;
  if (/14\s*pecas|12\s*pecas|9\s*pecas|10\s*pecas|composicao.*\bl\b|completa.*\bl\b|3[,.]?55/.test(text)) {
    matched = 'cozinha-12p-l';
  } else if (/6\s*pecas|composicao|completa|3[,.]?20\s*m|320\s*cm/.test(text)) {
    matched = 'cozinha-6p-320';
  } else if (/torre\s*quente|forno.*micro|micro.*forno/.test(text)) {
    matched = 'torre-quente-70';
  } else if (/cristaleira/.test(text)) {
    matched = 'cristaleira-65';
  } else if (/paneleiro/.test(text)) {
    matched = 'paneleiro-vidro-50';
  } else if (/aereo/.test(text)) {
    if (/canto|obliquo/.test(text)) matched = 'aereo-canto';
    else if (/basculante|geladeira|suggar|sugar|depurador/.test(text)) matched = 'aereo-basculante-80';
    else if (/1[,.]?20|120\s*cm|3\s*portas/.test(text)) matched = 'aereo-120';
    else if (/80\s*cm|2\s*portas/.test(text)) matched = 'aereo-80';
    else if (/40\s*cm|1\s*porta/.test(text)) matched = 'aereo-40';
  } else if (/balcao/.test(text)) {
    if (/canto|obliquo/.test(text)) matched = 'balcao-canto';
    else if (/cooktop|fogao|80\s*cm|2\s*portas/.test(text)) matched = 'balcao-cooktop-80';
    else if (/pia|1[,.]?20|120\s*cm|3\s*gavetas/.test(text)) matched = 'balcao-pia-120';
    else if (/40\s*cm|1\s*porta/.test(text)) matched = 'balcao-40';
  }

  if (!matched) return null;
  const mod = modulesById.get(matched)!;
  return { module: mod, finish, modelId: buildFlorencaModelId(mod.moduleId, finish) };
}

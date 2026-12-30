import type { Kind } from './plan';

export type FlorencaFinish = 'canary' | 'angelin';

export type FlorencaCategory = 'Aéreos' | 'Balcões' | 'Torres e Paneleiros' | 'Completa';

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
    finishNote: 'Madeira clara Canary + Off-White alto brilho',
    wood: 0xaf967f,
    woodDark: 0x866650,
    woodLight: 0xd5bba3,
    door: 0xeeece6,
    doorRoughness: 0.095,
    doorClearcoat: 1,
    doorClearcoatRoughness: 0.055,
    foot: 0xaca173,
    glass: 0x53544b,
    woodHex: '#af967f',
    woodDarkHex: '#866650',
    woodLightHex: '#d5bba3',
    doorHex: '#eeece6',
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

export const FLORENCA_CATEGORIES: readonly FlorencaCategory[] = [
  'Aéreos',
  'Balcões',
  'Torres e Paneleiros',
  'Completa',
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
    badge: 'Pia',
    category: 'Balcões',
    kind: 'sink',
    w: 1.2,
    d: 0.53,
    h: 0.9,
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
    name: 'Cozinha Florença 6 Peças 3,20m',
    shortName: 'Completa 3,20m',
    badge: '6 Peças',
    category: 'Completa',
    kind: 'cabinet',
    w: 3.2,
    d: 0.53,
    h: 2.2,
    elevation: 0,
    erpCodes: ['000253', '000001-COMP'],
  },
  {
    moduleId: 'cozinha-12p-l',
    name: 'Cozinha Florença Completa L 14 Peças (3,55×3,10m)',
    shortName: 'Completa L 14P',
    badge: '14 Peças',
    category: 'Completa',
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
  if (/14\s*pecas|12\s*pecas|9\s*pecas|10\s*pecas|completa.*\bl\b|3[,.]?55/.test(text)) {
    matched = 'cozinha-12p-l';
  } else if (/6\s*pecas|completa|3[,.]?20\s*m|320\s*cm/.test(text)) {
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

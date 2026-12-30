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
  | 'cozinha-6p-320';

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
    wood: 0xcaa880,
    woodDark: 0xa78158,
    woodLight: 0xdcc09c,
    door: 0xeeece6,
    doorRoughness: 0.08,
    doorClearcoat: 1,
    doorClearcoatRoughness: 0.03,
    foot: 0xaca173,
    glass: 0x6b6054,
    woodHex: '#caa880',
    woodDarkHex: '#a78158',
    woodLightHex: '#dcc09c',
    doorHex: '#eeece6',
    footHex: '#aca173',
    glassHex: '#6b6054',
  },
  angelin: {
    id: 'angelin',
    name: 'Angelin / Cinza',
    shortName: 'Angelin',
    finishNote: 'Madeira avelã Angelin + Cinza acetinado',
    wood: 0xa98362,
    woodDark: 0x805c3f,
    woodLight: 0xbd9776,
    door: 0xadb2b5,
    doorRoughness: 0.44,
    doorClearcoat: 0.06,
    doorClearcoatRoughness: 0.45,
    foot: 0xa19668,
    glass: 0x5c5752,
    woodHex: '#a98362',
    woodDarkHex: '#805c3f',
    woodLightHex: '#bd9776',
    doorHex: '#adb2b5',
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
    h: 0.615,
    elevation: 1.585,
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
    h: 0.615,
    elevation: 1.585,
    aerial: true,
    erpCodes: ['000305'],
  },
  {
    moduleId: 'aereo-basculante-80',
    name: 'Aéreo Basculante 80cm Florença',
    shortName: 'Basculante 80cm',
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
    h: 0.615,
    elevation: 1.585,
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
    name: 'Balcão Cooktop 80cm 2P Florença',
    shortName: 'Cooktop 80cm',
    badge: 'Cooktop',
    category: 'Balcões',
    kind: 'stove',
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
  if (/6\s*pecas|completa|3[,.]?20\s*m|320\s*cm/.test(text)) {
    matched = 'cozinha-6p-320';
  } else if (/torre\s*quente|forno.*micro|micro.*forno/.test(text)) {
    matched = 'torre-quente-70';
  } else if (/cristaleira/.test(text)) {
    matched = 'cristaleira-65';
  } else if (/paneleiro/.test(text)) {
    matched = 'paneleiro-vidro-50';
  } else if (/aereo/.test(text)) {
    if (/canto|obliquo/.test(text)) matched = 'aereo-canto';
    else if (/basculante|geladeira/.test(text)) matched = 'aereo-basculante-80';
    else if (/1[,.]?20|120\s*cm|3\s*portas/.test(text)) matched = 'aereo-120';
    else if (/80\s*cm|2\s*portas/.test(text)) matched = 'aereo-80';
    else if (/40\s*cm|1\s*porta/.test(text)) matched = 'aereo-40';
  } else if (/balcao/.test(text)) {
    if (/canto|obliquo/.test(text)) matched = 'balcao-canto';
    else if (/cooktop|fogao/.test(text)) matched = 'balcao-cooktop-80';
    else if (/pia|1[,.]?20|120\s*cm|3\s*gavetas/.test(text)) matched = 'balcao-pia-120';
    else if (/40\s*cm|1\s*porta/.test(text)) matched = 'balcao-40';
  }

  if (!matched) return null;
  const mod = modulesById.get(matched)!;
  return { module: mod, finish, modelId: buildFlorencaModelId(mod.moduleId, finish) };
}

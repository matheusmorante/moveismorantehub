export type SurfaceKind = 'floor' | 'wall';

export type MaterialPattern =
  | 'paint'
  | 'wood'
  | 'herringbone'
  | 'tile'
  | 'ceramic'
  | 'marble'
  | 'concrete'
  | 'plaster'
  | 'terrazzo'
  | 'checker'
  | 'fabric'
  | 'deck'
  | 'grass'
  | 'slat'
  | 'brick'
  | 'stone'
  | 'subway'
  | 'boiserie';

export type MaterialOption = {
  id: string;
  name: string;
  topic: string;
  surface: SurfaceKind;
  color: string;
  accent: string;
  pattern: MaterialPattern;
  roughness: number;
  tileSize?: [number, number];
};

export type MaterialTopic = {
  topic: string;
  items: MaterialOption[];
};

type Spec = readonly [id: string, name: string, color: string, accent?: string, pattern?: MaterialPattern];

function group(
  surface: SurfaceKind,
  topic: string,
  pattern: MaterialPattern,
  roughness: number,
  tileSize: [number, number],
  specs: readonly Spec[],
  defaultAccent: string,
): MaterialOption[] {
  return specs.map(([id, name, color, accent, customPattern]) => ({
    id,
    name,
    topic,
    surface,
    color,
    accent: accent ?? defaultAccent,
    pattern: customPattern ?? pattern,
    roughness,
    tileSize,
  }));
}

export const FLOOR_MATERIALS: readonly MaterialOption[] = [
  ...group('floor', 'Madeira e Laminado', 'wood', 0.72, [1.8, 1.32], [
    ['piso-carvalho-natural', 'Carvalho Natural', '#d9b793', '#8c5e35'],
    ['piso-carvalho-claro', 'Carvalho Claro', '#e8d5bc', '#a88a68'],
    ['piso-carvalho-mel', 'Carvalho Mel', '#c8945e', '#7e5229'],
    ['piso-carvalho-fume', 'Carvalho Fumé', '#7d6352', '#4c3a2f'],
    ['piso-freijo-natural', 'Freijó Natural', '#c2986b', '#7b5837'],
    ['piso-cumaru', 'Cumaru', '#a66e46', '#673f23'],
    ['piso-nogueira-americana', 'Nogueira Americana', '#6e4d37', '#422c1e'],
    ['piso-imbuia-escura', 'Imbuia Escura', '#4f382a', '#2e2017'],
    ['piso-ipe-tabaco', 'Ipê Tabaco', '#5c3e2c', '#372318'],
    ['piso-pinus-lavado', 'Pinus Lavado', '#e7dcc8', '#b7a68a'],
    ['piso-tauari-bege', 'Tauari Bege', '#d5ba98', '#987c5a'],
    ['piso-madeira-demolicao', 'Madeira Demolição', '#8c6b54', '#563e2d'],
  ], '#8c5e35'),
  ...group('floor', 'Taco e Espinha de Peixe', 'herringbone', 0.7, [1.2, 1.2], [
    ['piso-taco-carvalho', 'Taco Carvalho Clássico', '#d2ab80', '#875c36'],
    ['piso-taco-cumaru', 'Taco Cumaru Quente', '#ab7349', '#6d4326'],
    ['piso-taco-peroba', 'Taco Peroba Dourada', '#c59359', '#7d5529'],
    ['piso-taco-sucupira', 'Taco Sucupira', '#664531', '#3b261a'],
    ['piso-taco-nordico', 'Taco Cinza Nórdico', '#b4afa6', '#7b766e'],
    ['piso-taco-mel', 'Taco Mel Envelhecido', '#b98552', '#754c27'],
  ], '#875c36'),
  ...group('floor', 'Porcelanato', 'tile', 0.45, [1.2, 1.2], [
    ['piso-porcelanato-branco', 'Branco Polar', '#f1f3f4', '#cbd2d7'],
    ['piso-porcelanato-offwhite', 'Off-White', '#edeae3', '#ccc6ba'],
    ['piso-porcelanato-areia', 'Bege Areia', '#dfd4c3', '#b8ab96'],
    ['piso-porcelanato-marfim', 'Creme Marfim', '#e7decb', '#c2b69e'],
    ['piso-porcelanato-platina', 'Cinza Platina', '#cfd4d8', '#9ea6ad'],
    ['piso-porcelanato-urbano', 'Cinza Urbano', '#9ea6ad', '#747d85'],
    ['piso-porcelanato-grafite', 'Grafite', '#5b626a', '#3f454c'],
    ['piso-porcelanato-basalto', 'Preto Basalto', '#35393f', '#202327'],
    ['piso-porcelanato-fendi', 'Fendi', '#b8ada0', '#8f8477'],
    ['piso-porcelanato-greige', 'Greige', '#c5bfb5', '#999288'],
    ['piso-porcelanato-nevoa', 'Azul Névoa', '#cfd9e0', '#9fafba'],
    ['piso-porcelanato-salvia', 'Verde Sálvia', '#cfd8cf', '#9eab9e'],
  ], '#a5afb7'),
  ...group('floor', 'Mármore e Pedras', 'marble', 0.38, [1.5, 1.5], [
    ['piso-marmore-carrara', 'Mármore Carrara', '#f0f1f0', '#b1b7bd'],
    ['piso-marmore-calacatta', 'Mármore Calacatta Ouro', '#f4f1ea', '#bfa378'],
    ['piso-marmore-travertino', 'Travertino Romano', '#ddd0bb', '#b49e7e'],
    ['piso-marmore-crema', 'Crema Marfil', '#e7dac4', '#c2ac89'],
    ['piso-marmore-nero', 'Nero Marquina', '#2c2e33', '#cfd3d8'],
    ['piso-marmore-armani', 'Cinza Armani', '#7c7e80', '#b9bcc0'],
    ['piso-marmore-guatemala', 'Verde Guatemala', '#3d5a4c', '#7fa38f'],
    ['piso-granito-itaunas', 'Granito Branco Itaúnas', '#e4e2dc', '#a9a398'],
    ['piso-granito-andorinha', 'Granito Cinza Andorinha', '#9a9d9f', '#666a6e'],
    ['piso-pedra-ardosia', 'Pedra Ardósia', '#555c63', '#393f45'],
  ], '#b1b7bd'),
  ...group('floor', 'Cimento e Concreto', 'concrete', 0.78, [1.6, 1.6], [
    ['piso-cimento-claro', 'Cimento Queimado Claro', '#d4d5d2', '#adb0ab'],
    ['piso-cimento-medio', 'Cimento Queimado Médio', '#a9aba8', '#7f8380'],
    ['piso-cimento-grafite', 'Cimento Queimado Grafite', '#6f7275', '#4c5054'],
    ['piso-cimento-areia', 'Cimento Queimado Areia', '#c8bfb0', '#9f9585'],
    ['piso-microcimento-fendi', 'Microcimento Fendi', '#b5aba0', '#8d8378'],
    ['piso-concreto-polido', 'Concreto Polido', '#8f9396', '#676b6e'],
  ], '#8a8e91'),
  ...group('floor', 'Cerâmica e Ladrilho', 'ceramic', 0.62, [0.9, 0.9], [
    ['piso-ceramica-terracota', 'Cerâmica Terracota', '#b8684b', '#86442d'],
    ['piso-ceramica-barro', 'Cerâmica Barro Claro', '#cf8b6a', '#9c6044'],
    ['piso-ceramica-branca', 'Cerâmica Branca Clássica', '#eceff1', '#bcc5cb'],
    ['piso-ceramica-rustico', 'Cerâmica Bege Rústico', '#d8c7b0', '#aa967d'],
    ['piso-granilite-branco', 'Granilite Branco', '#e8e6e1', '#7d7a74', 'terrazzo'],
    ['piso-granilite-cinza', 'Granilite Cinza', '#c7c9ca', '#585c61', 'terrazzo'],
    ['piso-granilite-terracota', 'Granilite Terracota', '#dccbc0', '#9c5a44', 'terrazzo'],
    ['piso-xadrez-classico', 'Xadrez Clássico P&B', '#ececec', '#35393f', 'checker'],
  ], '#8e969d'),
  ...group('floor', 'Carpete e Área Externa', 'fabric', 0.94, [1.0, 1.0], [
    ['piso-carpete-bege', 'Carpete Bege Suave', '#d8cfc2', '#b7ac9c'],
    ['piso-carpete-cinza', 'Carpete Cinza Mescla', '#9fa4aa', '#7a8087'],
    ['piso-carpete-grafite', 'Carpete Grafite', '#5b6068', '#3e4249'],
    ['piso-carpete-marinho', 'Carpete Azul Marinho', '#3a4d66', '#263447'],
    ['piso-deck-madeira', 'Deck Madeira Externa', '#9c6b43', '#5c3c22', 'deck'],
    ['piso-grama-sintetica', 'Grama Sintética', '#5c8a47', '#3f652e', 'grass'],
  ], '#858a91'),
];

export const WALL_MATERIALS: readonly MaterialOption[] = [
  ...group('wall', 'Pintura Neutra e Brancos', 'paint', 0.92, [1.5, 1.5], [
    ['parede-branco-neve', 'Branco Neve', '#f4f2ec', '#e3e0d7'],
    ['parede-branco-gelo', 'Branco Gelo', '#eef2f5', '#dce3e8'],
    ['parede-algodao-egipcio', 'Algodão Egípcio', '#f3ede2', '#e0d6c6'],
    ['parede-cromio-suave', 'Crômio Suave', '#dcdad4', '#c5c2ba'],
    ['parede-areia-clara', 'Areia Clara', '#e4d8c5', '#cec0a8'],
    ['parede-palha-natural', 'Palha Natural', '#e5d9be', '#cfbfa0'],
    ['parede-bege-linho', 'Bege Linho', '#d7c8b4', '#bfae97'],
    ['parede-fendi-classico', 'Fendi Clássico', '#b6aa9c', '#9c8f81'],
    ['parede-cinza-elefante', 'Cinza Elefante', '#9b9da0', '#818488'],
    ['parede-cinza-chumbo', 'Cinza Chumbo', '#63686f', '#4b5057'],
    ['parede-grafite-profundo', 'Grafite Profundo', '#41464e', '#2d3138'],
    ['parede-preto-fosco', 'Preto Fosco', '#282b30', '#181a1e'],
  ], '#dcdad4'),
  ...group('wall', 'Pintura Colorida', 'paint', 0.9, [1.5, 1.5], [
    ['parede-azul-sereno', 'Azul Sereno', '#c4d4e0', '#a9bece'],
    ['parede-azul-petroleo', 'Azul Petróleo', '#365a6d', '#264352'],
    ['parede-azul-marinho', 'Azul Marinho', '#263b59', '#1a2a42'],
    ['parede-verde-salvia', 'Verde Sálvia', '#b9c7b6', '#9eb09b'],
    ['parede-verde-eucalipto', 'Verde Eucalipto', '#7d9685', '#647d6c'],
    ['parede-verde-musgo', 'Verde Musgo', '#4b5f4c', '#374738'],
    ['parede-terracota-suave', 'Terracota Suave', '#c9836a', '#b06b52'],
    ['parede-terracota-queimado', 'Terracota Queimado', '#a85d44', '#8b4933'],
    ['parede-rosa-quartzo', 'Rosa Quartzo', '#e2c6c3', '#cca9a5'],
    ['parede-rosa-antigo', 'Rosa Antigo', '#c79a98', '#ae7f7d'],
    ['parede-amarelo-manteiga', 'Amarelo Manteiga', '#ebd8a7', '#d5be87'],
    ['parede-ocre-dourado', 'Ocre Dourado', '#c99c52', '#ad813b'],
    ['parede-lavanda-suave', 'Lavanda Suave', '#cfc6dc', '#b6aac7'],
    ['parede-vinho-marsala', 'Vinho Marsala', '#6e3b42', '#52292f'],
  ], '#9ba3ad'),
  ...group('wall', 'Cimento e Texturas', 'concrete', 0.88, [1.6, 1.6], [
    ['parede-cimento-claro', 'Cimento Queimado Claro', '#d2d3cf', '#aeb0ab'],
    ['parede-cimento-urbano', 'Cimento Queimado Urbano', '#a5a8a6', '#7e8280'],
    ['parede-cimento-escuro', 'Cimento Queimado Escuro', '#696d70', '#484c50'],
    ['parede-cimento-areia', 'Cimento Queimado Areia', '#c7beb0', '#9f9687'],
    ['parede-cimento-terracota', 'Cimento Queimado Terracota', '#ba8571', '#91604d'],
    ['parede-cimento-verde', 'Cimento Queimado Verde', '#9aa89b', '#748375'],
    ['parede-cal-offwhite', 'Efeito Cal Off-White', '#ece6da', '#d4cbb9', 'plaster'],
    ['parede-cal-argila', 'Efeito Cal Argila', '#d3beb0', '#b59c8c', 'plaster'],
  ], '#8a8e91'),
  ...group('wall', 'Madeira e Painel Ripado', 'slat', 0.74, [0.9, 1.4], [
    ['parede-ripado-freijo', 'Ripado Freijó', '#c49566', '#5e3e22'],
    ['parede-ripado-carvalho', 'Ripado Carvalho Claro', '#dcc09c', '#7c6042'],
    ['parede-ripado-nogueira', 'Ripado Nogueira', '#765239', '#382417'],
    ['parede-ripado-imbuia', 'Ripado Imbuia', '#523828', '#261810'],
    ['parede-ripado-preto', 'Ripado Preto Carbono', '#34383d', '#16181b'],
    ['parede-ripado-branco', 'Ripado Branco', '#eceae4', '#bdb9b0'],
    ['parede-painel-carvalho', 'Painel Carvalho Liso', '#d6b38b', '#966d43', 'wood'],
    ['parede-painel-nogueira', 'Painel Nogueira Lisa', '#7c583e', '#4d3320', 'wood'],
  ], '#5e3e22'),
  ...group('wall', 'Tijolos e Pedras', 'brick', 0.9, [1.1, 0.9], [
    ['parede-tijolinho-ingles', 'Tijolinho Inglês', '#a85842', '#d7cfc4'],
    ['parede-tijolinho-demolicao', 'Tijolinho Demolição', '#b67658', '#ddd5c9'],
    ['parede-tijolinho-branco', 'Tijolinho Branco', '#ebe9e3', '#cbc8c0'],
    ['parede-tijolinho-cinza', 'Tijolinho Cinza', '#9fa3a6', '#d1d4d6'],
    ['parede-tijolinho-grafite', 'Tijolinho Grafite', '#4c5056', '#2e3136'],
    ['parede-pedra-ferro', 'Pedra Ferro', '#4a4440', '#2b2623', 'stone'],
    ['parede-pedra-saotome', 'Pedra São Tomé', '#dfd5c2', '#b3a690', 'stone'],
    ['parede-pedra-moledo', 'Pedra Moledo Cinza', '#9b9e9c', '#6e7270', 'stone'],
  ], '#d4cdc3'),
  ...group('wall', 'Azulejos e Metrô', 'subway', 0.42, [0.9, 0.6], [
    ['parede-metro-branco', 'Azulejo Metrô Branco', '#f2f4f5', '#c3ccd2'],
    ['parede-metro-offwhite', 'Azulejo Metrô Off-White', '#eae5da', '#c1b9aa'],
    ['parede-metro-menta', 'Azulejo Metrô Menta', '#b7cfc6', '#8ea89f'],
    ['parede-metro-marinho', 'Azulejo Metrô Marinho', '#314c6b', '#d0d8e0'],
    ['parede-metro-rosa', 'Azulejo Metrô Rosa', '#e2c7c8', '#bea2a3'],
    ['parede-metro-preto', 'Azulejo Metrô Preto', '#2f3339', '#6b727c'],
  ], '#c3ccd2'),
  ...group('wall', 'Mármore e Boiserie', 'marble', 0.45, [1.5, 1.5], [
    ['parede-marmore-carrara', 'Mármore Carrara', '#eff0ef', '#b1b7bd'],
    ['parede-marmore-calacatta', 'Mármore Calacatta Ouro', '#f3efe7', '#bfa378'],
    ['parede-boiserie-branco', 'Boiserie Branco Clássico', '#f1efe9', '#c8c4ba', 'boiserie'],
    ['parede-boiserie-cinza', 'Boiserie Cinza Elegante', '#c5c9cd', '#9ca2a8', 'boiserie'],
  ], '#b1b7bd'),
];

const floorById = new Map(FLOOR_MATERIALS.map(m => [m.id, m]));
const wallById = new Map(WALL_MATERIALS.map(m => [m.id, m]));

export const DEFAULT_WOOD_FLOOR_ID = 'piso-carvalho-natural';
export const DEFAULT_TILE_FLOOR_ID = 'piso-porcelanato-platina';
export const DEFAULT_WALL_MATERIAL_ID = 'parede-branco-neve';

export function defaultFloorIdForRoom(roomName: string) {
  return /cozinha|banheiro|lavanderia/i.test(roomName) ? DEFAULT_TILE_FLOOR_ID : DEFAULT_WOOD_FLOOR_ID;
}

export function getFloorMaterial(id?: string, roomName = ''): MaterialOption {
  return (id && floorById.get(id)) || floorById.get(defaultFloorIdForRoom(roomName))!;
}

export function getWallMaterial(id?: string): MaterialOption {
  return (id && wallById.get(id)) || wallById.get(DEFAULT_WALL_MATERIAL_ID)!;
}

function groupByTopic(items: readonly MaterialOption[]): MaterialTopic[] {
  const map = new Map<string, MaterialOption[]>();
  for (const item of items) {
    const list = map.get(item.topic) ?? [];
    list.push(item);
    map.set(item.topic, list);
  }
  return Array.from(map, ([topic, list]) => ({ topic, items: list }));
}

export const FLOOR_TOPICS = groupByTopic(FLOOR_MATERIALS);
export const WALL_TOPICS = groupByTopic(WALL_MATERIALS);

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255] as const;
}

function rgba(hex: string, alpha: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function shift(hex: string, delta: number) {
  const [r, g, b] = hexToRgb(hex);
  const c = (n: number) => Math.max(0, Math.min(255, n + delta));
  return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
}

export function materialSwatchStyle(material: MaterialOption): { backgroundColor: string; backgroundImage?: string; backgroundSize?: string } {
  const a = material.accent;
  switch (material.pattern) {
    case 'wood':
    case 'deck':
      return {
        backgroundColor: material.color,
        backgroundImage: `repeating-linear-gradient(0deg, transparent 0 7px, ${rgba(a, 0.35)} 7px 8.5px)`,
      };
    case 'herringbone':
      return {
        backgroundColor: material.color,
        backgroundImage: `repeating-linear-gradient(45deg, transparent 0 6px, ${rgba(a, 0.28)} 6px 7.5px), repeating-linear-gradient(-45deg, transparent 0 6px, ${rgba(a, 0.2)} 6px 7.5px)`,
      };
    case 'tile':
    case 'ceramic':
      return {
        backgroundColor: material.color,
        backgroundImage: `linear-gradient(to right, ${rgba(a, 0.45)} 1px, transparent 1px), linear-gradient(to bottom, ${rgba(a, 0.45)} 1px, transparent 1px)`,
        backgroundSize: material.pattern === 'ceramic' ? '10px 10px' : '16px 16px',
      };
    case 'marble':
      return {
        backgroundColor: material.color,
        backgroundImage: `linear-gradient(125deg, transparent 22%, ${rgba(a, 0.45)} 25%, transparent 29%, transparent 62%, ${rgba(a, 0.35)} 65%, transparent 68%)`,
      };
    case 'concrete':
    case 'plaster':
      return {
        backgroundColor: material.color,
        backgroundImage: `radial-gradient(circle at 25% 35%, ${rgba(a, 0.25)}, transparent 55%), radial-gradient(circle at 75% 70%, rgba(255,255,255,0.22), transparent 55%)`,
      };
    case 'terrazzo':
      return {
        backgroundColor: material.color,
        backgroundImage: `radial-gradient(${a} 1.4px, transparent 1.4px), radial-gradient(${shift(material.color, -45)} 1.2px, transparent 1.2px)`,
        backgroundSize: '10px 10px',
      };
    case 'checker':
      return {
        backgroundColor: material.color,
        backgroundImage: `conic-gradient(${a} 90deg, ${material.color} 90deg 180deg, ${a} 180deg 270deg, ${material.color} 270deg)`,
        backgroundSize: '14px 14px',
      };
    case 'slat':
      return {
        backgroundColor: material.color,
        backgroundImage: `repeating-linear-gradient(90deg, transparent 0 4px, ${a} 4px 6px)`,
      };
    case 'brick':
    case 'subway':
      return {
        backgroundColor: material.color,
        backgroundImage: `repeating-linear-gradient(0deg, transparent 0 7px, ${rgba(a, 0.65)} 7px 8.5px), repeating-linear-gradient(90deg, transparent 0 13px, ${rgba(a, 0.55)} 13px 14.5px)`,
      };
    case 'stone':
      return {
        backgroundColor: material.color,
        backgroundImage: `repeating-linear-gradient(0deg, transparent 0 5px, ${rgba(a, 0.65)} 5px 6.5px), linear-gradient(90deg, transparent 48%, ${rgba(a, 0.5)} 48% 52%, transparent 52%)`,
      };
    case 'boiserie':
      return {
        backgroundColor: material.color,
        backgroundImage: `linear-gradient(${a}, ${a}), linear-gradient(${a}, ${a}), linear-gradient(${a}, ${a}), linear-gradient(${a}, ${a})`,
        backgroundSize: 'calc(100% - 10px) 1.5px, calc(100% - 10px) 1.5px, 1.5px calc(100% - 10px), 1.5px calc(100% - 10px)',
      };
    case 'fabric':
    case 'grass':
      return {
        backgroundColor: material.color,
        backgroundImage: `radial-gradient(${rgba(a, 0.35)} 1px, transparent 1px)`,
        backgroundSize: '4px 4px',
      };
    default:
      return { backgroundColor: material.color };
  }
}

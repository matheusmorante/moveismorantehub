import { z } from 'zod';
import { personSize, RODRIGO } from './personModel';
import { openingDefaults, openingModel, openingVariantSchema, type OpeningKind, type OpeningVariant } from './openingCatalog';
export { DOOR_HEIGHT, WINDOW_HEIGHT, WINDOW_SILL } from './openingCatalog';

export const furniture = {
  sofa: ['Sofá', 2.4, 0.95, 'Sala'],
  sofaL: ['Sofá de canto', 2.6, 1.8, 'Sala'],
  armchair: ['Poltrona', 0.9, 0.86, 'Sala'],
  puff: ['Puff', 0.6, 0.6, 'Sala'],
  coffee: ['Mesa de centro', 1.1, 0.6, 'Sala'],
  sideTable: ['Mesa lateral', 0.5, 0.5, 'Sala'],
  desk: ['Rack', 1.8, 0.45, 'Sala'],
  sideboard: ['Aparador', 1.6, 0.45, 'Sala'],
  bookshelf: ['Estante', 1.2, 0.4, 'Sala'],
  table: ['Mesa', 1.6, 0.9, 'Jantar'],
  roundTable: ['Mesa redonda', 1.2, 1.2, 'Jantar'],
  chair: ['Cadeira', 0.5, 0.54, 'Jantar'],
  stool: ['Banqueta', 0.42, 0.42, 'Jantar'],
  bed: ['Cama casal', 1.65, 2.1, 'Quarto'],
  singleBed: ['Cama solteiro', 0.98, 2.0, 'Quarto'],
  bunkBed: ['Beliche', 0.98, 2.0, 'Quarto'],
  crib: ['Berço', 0.78, 1.38, 'Quarto'],
  wardrobe: ['Guarda-roupa', 2.2, 0.62, 'Quarto'],
  dresser: ['Cômoda', 1.2, 0.5, 'Quarto'],
  nightstand: ['Criado-mudo', 0.5, 0.42, 'Quarto'],
  workDesk: ['Escrivaninha', 1.4, 0.65, 'Escritório'],
  officeChair: ['Cadeira escritório', 0.62, 0.62, 'Escritório'],
  vanity: ['Penteadeira', 1.1, 0.48, 'Escritório'],
  cabinet: ['Armário', 1.8, 0.6, 'Cozinha'],
  island: ['Ilha / Bancada', 1.8, 0.85, 'Cozinha'],
  fridge: ['Geladeira', 0.75, 0.72, 'Cozinha'],
  stove: ['Fogão', 0.65, 0.65, 'Cozinha'],
  cooktop: ['Cooktop 5 bocas', 0.68, 0.46, 'Cozinha'],
  rangeHood: ['Depurador / Suggar', 0.8, 0.48, 'Cozinha'],
  electricOven: ['Forno elétrico', 0.6, 0.45, 'Cozinha'],
  microwave: ['Micro-ondas', 0.58, 0.42, 'Cozinha'],
  inoxSink: ['Pia inox', 1.2, 0.53, 'Cozinha'],
  sink: ['Pia', 1.2, 0.64, 'Cozinha'],
  washer: ['Máq. de lavar', 0.62, 0.64, 'Cozinha'],
  laundryTub: ['Tanque', 0.6, 0.55, 'Cozinha'],
  toilet: ['Vaso sanitário', 0.42, 0.72, 'Banheiro'],
  bathSink: ['Pia banheiro', 0.7, 0.48, 'Banheiro'],
  shower: ['Box / Chuveiro', 0.95, 0.95, 'Banheiro'],
  bathtub: ['Banheira', 1.7, 0.8, 'Banheiro'],
  rug: ['Tapete', 2.4, 1.7, 'Sala'],
  plant: ['Planta', 0.62, 0.62, 'Sala'],
  person: [RODRIGO.name, RODRIGO.width, RODRIGO.depth, 'Pessoas'],
  pillar: ['Pilar', 0.3, 0.3, 'Estrutura'],
  stairs: ['Escada', 1.0, 2.8, 'Estrutura'],
} as const;
export type Kind = keyof typeof furniture;
export type FurnitureCategory = (typeof furniture)[Kind][3];
export const furnitureCategories: readonly FurnitureCategory[] = [
  'Sala', 'Jantar', 'Quarto', 'Escritório', 'Cozinha', 'Banheiro', 'Pessoas',
];
export const kinds = Object.keys(furniture) as [Kind, ...Kind[]];
export const structuralKinds: readonly Kind[] = ['pillar', 'stairs'];
export const furnitureKinds = kinds.filter(k => !structuralKinds.includes(k));
export const isStructuralKind = (kind: Kind) => kind === 'pillar' || kind === 'stairs';
export type Tool =
  | 'select' | 'pan' | 'measure' | 'room' | 'wall' | 'window' | 'door'
  | 'note' | 'guide' | 'floor' | 'wall-paint' | 'product' | Kind;
export type ItemPreset = {
  kind: Kind; w: number; d: number; h?: number; elevation?: number; label?: string; productId?: string; modelId?: string;
};
export type WallView = 'none' | 'facing' | 'all';
export type ItemSnap = 'off' | 'walls' | 'all';
export const DEFAULT_ITEM_SNAP: ItemSnap = 'all';
export const isItemSnapEnabled = (snap?: ItemSnap) => snap !== 'off';
export type Point = { x: number; y: number };
export const names = z.string().trim().min(1, 'Informe um nome.').max(48, 'Use até 48 caracteres.');
const id = z.string().min(1).max(80);
const materialId = z.string().min(1).max(48);
const wallMaterialsSchema = z.object({
  '0': materialId.optional(),
  '1': materialId.optional(),
  '2': materialId.optional(),
  '3': materialId.optional(),
});
const coord = z.number().min(-500).max(500);
const position = { id, x: coord, y: coord };
const size = z.number().min(0.1).max(100);
const colorHex = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional();
const shapeSchema = z.discriminatedUnion('type', [
  z.object({
    ...position, type: z.literal('room'), name: names, w: size.min(0.5), d: size.min(0.5),
    ceilingHeight: z.number().min(1.5).max(8).optional(),
    floorMaterial: materialId.optional(),
    wallMaterials: wallMaterialsSchema.optional(),
    locked: z.boolean().optional(),
  }),
  z.object({
    ...position, type: z.literal('wall'), x2: coord, y2: coord,
    thickness: z.number().min(0.05).max(1).optional(),
    height: z.number().min(0.3).max(8).optional(),
    wallMaterial: materialId.optional(),
    locked: z.boolean().optional(),
  }),
  z.object({
    ...position, type: z.literal('item'), kind: z.enum(kinds), w: size, d: size,
    rotation: z.number().min(0).max(360),
    h: z.number().min(0.01).max(100).optional(),
    elevation: z.number().min(0).max(5).optional(),
    label: z.string().trim().min(1).max(80).optional(),
    productId: z.string().min(1).max(80).optional(),
    modelId: z.string().min(1).max(80).optional(),
    snap: z.enum(['off', 'walls', 'all']).optional(),
    ledOn: z.boolean().optional(),
    locked: z.boolean().optional(),
  }),
  z.object({
    id, type: z.literal('opening'), kind: z.enum(['door', 'window']), host: id,
    variant: openingVariantSchema.optional(),
    side: z.number().int().min(0).max(3), offset: z.number().nonnegative(),
    w: size.min(0.3).max(8), flip: z.boolean(),
    h: z.number().min(0.3).max(5).optional(),
    sill: z.number().min(0).max(4).optional(),
    locked: z.boolean().optional(),
  }),
  z.object({
    ...position, type: z.literal('note'),
    text: z.string().trim().min(1, 'Informe o texto da anotação.').max(120, 'Use até 120 caracteres.'),
    color: colorHex,
    locked: z.boolean().optional(),
  }),
  z.object({
    ...position, type: z.literal('guide'), x2: coord, y2: coord,
    label: z.string().trim().max(48).optional(),
    color: colorHex,
    locked: z.boolean().optional(),
  }),
]);
export type Shape = z.infer<typeof shapeSchema>;
export type Room = Extract<Shape, { type: 'room' }>;
export type Item = Extract<Shape, { type: 'item' }>;
export type Opening = Extract<Shape, { type: 'opening' }>;
export type Wall = Extract<Shape, { type: 'wall' }>;
export type Note = Extract<Shape, { type: 'note' }>;
export type Guide = Extract<Shape, { type: 'guide' }>;
export const WALL = 0.15;
export const HEIGHT = 2.4;
export const DEFAULT_EYE_HEIGHT = 1.65;
export const MIN_EYE_HEIGHT = 0.8;
export const MAX_EYE_HEIGHT = 2.2;
export const newId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');
export const round = (n: number) => Math.round(n * 1000) / 1000;
export const snap = (n: number) => Math.round(n * 10) / 10;
export const meters = (n: number) => n.toFixed(2).replace('.', ',');
export const area = (rooms: Room[]) => meters(rooms.reduce((sum, room) => sum + room.w * room.d, 0));
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export function defaultItemElevation(kind: Kind): number {
  if (kind === 'inoxSink') return 0.874;
  if (kind === 'cooktop') return 0.9;
  if (kind === 'electricOven') return 0.912;
  if (kind === 'microwave') return 1.318;
  if (kind === 'rangeHood') return 1.786;
  return 0;
}

export function createItem(
  kind: Kind,
  { x, y }: Point,
  id: string,
  rotation = 0,
  extra?: Partial<Pick<Item, 'w' | 'd' | 'h' | 'elevation' | 'label' | 'productId' | 'modelId' | 'ledOn'>>,
): Item {
  const [, w, d] = furniture[kind];
  const defaultElev = extra?.modelId ? 0 : defaultItemElevation(kind);
  const elevation = extra?.elevation !== undefined ? extra.elevation : (defaultElev > 0 ? defaultElev : undefined);
  return {
    id, type: 'item', x, y,
    w: extra?.w ?? w,
    d: extra?.d ?? d,
    kind, rotation,
    ...(extra?.h ? { h: extra.h } : {}),
    ...(elevation !== undefined ? { elevation } : {}),
    ...(extra?.label ? { label: extra.label } : {}),
    ...(extra?.productId ? { productId: extra.productId } : {}),
    ...(extra?.modelId ? { modelId: extra.modelId } : {}),
    ...(kind === 'person' ? { ...personSize(extra?.h), modelId: RODRIGO.id } : {}),
    ...(extra?.ledOn !== undefined ? { ledOn: extra.ledOn } : {}),
  };
}

function edge(host: string, side: number, x: number, y: number, dx: number, dy: number) {
  return { host, side, x, y, angle: Math.atan2(dy, dx), length: Math.hypot(dx, dy) };
}
export type Edge = ReturnType<typeof edge>;
export function edges(shapes: Shape[]) {
  return shapes.flatMap((s): Edge[] => {
    if (s.type === 'wall') return [edge(s.id, 0, s.x, s.y, s.x2 - s.x, s.y2 - s.y)];
    if (s.type !== 'room') return [];
    return [
      edge(s.id, 0, s.x, s.y, s.w, 0), edge(s.id, 1, s.x + s.w, s.y, 0, s.d),
      edge(s.id, 2, s.x, s.y + s.d, s.w, 0), edge(s.id, 3, s.x, s.y, 0, s.d),
    ];
  });
}
export function along(line: Edge, offset: number) {
  return { x: line.x + offset * Math.cos(line.angle), y: line.y + offset * Math.sin(line.angle) };
}
function project(line: Edge, p: Point) {
  return (p.x - line.x) * Math.cos(line.angle) + (p.y - line.y) * Math.sin(line.angle);
}
export function createOpening(kind: OpeningKind, id: string, variant?: OpeningVariant): Opening {
  return {
    type: 'opening', id, kind, host: '', side: 0, offset: 0, flip: false, ...openingDefaults(kind, variant),
  };
}

export function attach(lines: Edge[], p: Point, opening: Opening, tolerance: number) {
  let result: Opening | null = null;
  for (const line of lines) {
    const margin = opening.w / 2 + WALL / 2;
    if (line.length < margin * 2) continue;
    const offset = round(clamp(snap(project(line, p)), margin, line.length - margin));
    const center = along(line, offset);
    const distance = Math.hypot(p.x - center.x, p.y - center.y);
    if (distance < tolerance) {
      tolerance = distance;
      result = { ...opening, host: line.host, side: line.side, offset };
    }
  }
  return result;
}

export function locateOpenings(shapes: Shape[], lines: Edge[]) {
  return shapes.flatMap((s) => {
    if (s.type !== 'opening') return [];
    const parent = lines.find((e) => e.host === s.host && e.side === s.side);
    return parent ? [{ ...s, ...along(parent, s.offset), angle: parent.angle }] : [];
  });
}
export type Cut = ReturnType<typeof locateOpenings>[number];

export function wallInwardNormal(
  line: { x: number; y: number; angle: number; length: number },
  rooms: Room[],
): Point | null {
  if (!rooms.length) return null;
  const nx = -Math.sin(line.angle);
  const ny = Math.cos(line.angle);
  const contains = (x: number, y: number) => rooms.some(r =>
    x > r.x + 1e-4 && x < r.x + r.w - 1e-4 && y > r.y + 1e-4 && y < r.y + r.d - 1e-4);
  let pos = false;
  let neg = false;
  for (const t of [0.2, 0.5, 0.8]) {
    const px = line.x + line.length * t * Math.cos(line.angle);
    const py = line.y + line.length * t * Math.sin(line.angle);
    if (contains(px + nx * WALL, py + ny * WALL)) pos = true;
    if (contains(px - nx * WALL, py - ny * WALL)) neg = true;
  }
  if (pos === neg) return null;
  return pos ? { x: nx, y: ny } : { x: -nx, y: -ny };
}

export function isWallVisible(view: WallView, inward: Point | null, toCamera: Point) {
  if (view === 'none') return false;
  if (view === 'all' || !inward) return true;
  return inward.x * toCamera.x + inward.y * toCamera.y >= -0.01 * Math.hypot(toCamera.x, toCamera.y);
}

// Uma parede comum a dois cômodos deve receber o mesmo vão nos dois lados.
function onLine(line: Edge, cut: Point & { angle: number }) {
  if (Math.abs(Math.sin(line.angle - cut.angle)) > 1e-6) return false;
  const p = along(line, project(line, cut));
  return Math.hypot(p.x - cut.x, p.y - cut.y) < 0.001;
}

export type WallSide = 0 | 1 | 2 | 3;
export type WallTarget = { shapeId: string; side: WallSide };
export type SurfaceSelection =
  | { kind: 'floor'; roomId: string }
  | { kind: 'wall'; shapeId: string; side: WallSide }
  | { kind: 'room-walls'; roomId: string };
export type WallSegment = Edge & { posTarget: WallTarget | null; negTarget: WallTarget | null };

const SIDE_LABELS = ['Norte', 'Leste', 'Sul', 'Oeste'] as const;
const SIDE_INWARDS: readonly Point[] = [
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
  { x: 1, y: 0 },
];

export function wallSideLabel(side: WallSide) {
  return SIDE_LABELS[side];
}

export function wallTargetMaterialId(shapes: Shape[], target: WallTarget | null): string | undefined {
  if (!target) return undefined;
  const shape = shapes.find(s => s.id === target.shapeId);
  if (!shape) return undefined;
  if (shape.type === 'wall') return shape.wallMaterial;
  if (shape.type === 'room') return shape.wallMaterials?.[String(target.side) as '0' | '1' | '2' | '3'];
  return undefined;
}

export function applySurfaceMaterial(
  shapes: Shape[],
  selection: SurfaceSelection,
  nextMaterialId: string,
  scope: 'single' | 'room' | 'all' = 'single',
): Shape[] {
  if (selection.kind === 'floor') {
    return shapes.map(s => {
      if (s.type !== 'room') return s;
      if (scope === 'all' || s.id === selection.roomId) return { ...s, floorMaterial: nextMaterialId };
      return s;
    });
  }
  const allSides = { '0': nextMaterialId, '1': nextMaterialId, '2': nextMaterialId, '3': nextMaterialId };
  if (scope === 'all') {
    return shapes.map(s => {
      if (s.type === 'room') return { ...s, wallMaterials: allSides };
      if (s.type === 'wall') return { ...s, wallMaterial: nextMaterialId };
      return s;
    });
  }
  if (selection.kind === 'room-walls' || scope === 'room') {
    const targetRoomId = selection.kind === 'room-walls' ? selection.roomId : selection.shapeId;
    return shapes.map(s => {
      if (s.type === 'room' && s.id === targetRoomId) return { ...s, wallMaterials: allSides };
      if (s.type === 'wall' && s.id === targetRoomId) return { ...s, wallMaterial: nextMaterialId };
      return s;
    });
  }
  return shapes.map(s => {
    if (s.id !== selection.shapeId) return s;
    if (s.type === 'wall') return { ...s, wallMaterial: nextMaterialId };
    if (s.type === 'room') {
      const key = String(selection.side) as '0' | '1' | '2' | '3';
      return { ...s, wallMaterials: { ...s.wallMaterials, [key]: nextMaterialId } };
    }
    return s;
  });
}

function sameTarget(a: WallTarget | null, b: WallTarget | null) {
  return a?.shapeId === b?.shapeId && a?.side === b?.side;
}

function resolveTargetsAt(
  piece: Edge,
  at: number,
  overlapping: { line: Edge; minP: number; maxP: number; shape?: Shape }[],
): { posTarget: WallTarget | null; negTarget: WallTarget | null } {
  const nx = -Math.sin(piece.angle);
  const ny = Math.cos(piece.angle);
  let posTarget: WallTarget | null = null;
  let negTarget: WallTarget | null = null;
  let fallback: WallTarget | null = null;

  const exact = overlapping.filter(o => at >= o.minP - 0.001 && at <= o.maxP + 0.001);
  const candidates = exact.length
    ? exact
    : overlapping.filter(o => at >= o.minP - WALL / 2 - 0.002 && at <= o.maxP + WALL / 2 + 0.002);

  for (const { line, shape } of candidates) {
    const target: WallTarget = { shapeId: line.host, side: line.side as WallSide };
    if (!fallback) fallback = target;
    if (shape?.type === 'room') {
      const inward = SIDE_INWARDS[line.side as WallSide];
      const dot = inward.x * nx + inward.y * ny;
      if (dot > 0.1) posTarget = target;
      else if (dot < -0.1) negTarget = target;
    } else if (shape?.type === 'wall') {
      posTarget ??= target;
      negTarget ??= target;
    }
  }
  if (!posTarget && !negTarget && fallback) {
    posTarget = fallback;
    negTarget = fallback;
  }
  return { posTarget, negTarget };
}

export function wallSegments(shapes: Shape[], lines: Edge[], cuts: Cut[]): WallSegment[] {
  const byId = new Map(shapes.map(s => [s.id, s]));
  const result: WallSegment[] = [];
  for (const piece of wallPieces(lines, cuts)) {
    const overlapping = lines
      .filter(line => onLine(piece, line))
      .map(line => {
        const a = project(piece, line);
        const b = project(piece, along(line, line.length));
        return { line, minP: Math.min(a, b), maxP: Math.max(a, b), shape: byId.get(line.host) };
      })
      .filter(o => o.maxP > -WALL / 2 - 0.002 && o.minP < piece.length + WALL / 2 + 0.002);

    const rawBreaks = [0, piece.length];
    for (const o of overlapping) {
      if (o.minP > 0.001 && o.minP < piece.length - 0.001) rawBreaks.push(o.minP);
      if (o.maxP > 0.001 && o.maxP < piece.length - 0.001) rawBreaks.push(o.maxP);
    }
    rawBreaks.sort((a, b) => a - b);
    const breaks: number[] = [];
    for (const b of rawBreaks) {
      if (!breaks.length || b - breaks[breaks.length - 1] > 0.001) breaks.push(b);
    }

    const merged: { start: number; end: number; posTarget: WallTarget | null; negTarget: WallTarget | null }[] = [];
    for (let i = 0; i < breaks.length - 1; i++) {
      const start = breaks[i];
      const end = breaks[i + 1];
      const targets = resolveTargetsAt(piece, (start + end) / 2, overlapping);
      const prev = merged[merged.length - 1];
      if (prev && sameTarget(prev.posTarget, targets.posTarget) && sameTarget(prev.negTarget, targets.negTarget)) {
        prev.end = end;
      } else {
        merged.push({ start, end, ...targets });
      }
    }
    for (const seg of merged) {
      result.push({
        ...piece,
        ...along(piece, seg.start),
        length: seg.end - seg.start,
        posTarget: seg.posTarget,
        negTarget: seg.negTarget,
      });
    }
  }
  return result;
}

export function cutWallTargets(shapes: Shape[], lines: Edge[], cut: Cut) {
  const byId = new Map(shapes.map(s => [s.id, s]));
  const start = {
    host: cut.host,
    side: cut.side,
    x: cut.x - Math.cos(cut.angle) * cut.w / 2,
    y: cut.y - Math.sin(cut.angle) * cut.w / 2,
    angle: cut.angle,
    length: cut.w,
  };
  const overlapping = lines
    .filter(line => onLine(start, line))
    .map(line => {
      const a = project(start, line);
      const b = project(start, along(line, line.length));
      return { line, minP: Math.min(a, b), maxP: Math.max(a, b), shape: byId.get(line.host) };
    })
    .filter(o => o.maxP > -0.002 && o.minP < cut.w + 0.002);
  return resolveTargetsAt(start, cut.w / 2, overlapping);
}

export function wallPieces(lines: Edge[], cuts: Cut[]) {
  // Unir as arestas colineares evita faces duplicadas na maquete.
  const runs: Edge[] = [];
  for (const line of lines) {
    let start = 0;
    let end = line.length;
    for (let i = runs.length - 1; i >= 0; i--) {
      const other = runs[i];
      if (!onLine(line, other)) continue;
      const a = project(line, other);
      const b = project(line, along(other, other.length));
      if (Math.max(a, b) < start - 0.001 || Math.min(a, b) > end + 0.001) continue;
      start = Math.min(start, a, b);
      end = Math.max(end, a, b);
      runs.splice(i, 1);
    }
    runs.push({ ...line, ...along(line, start), length: end - start });
  }
  return runs.flatMap((line) => {
    const gaps = cuts.filter((cut) => onLine(line, cut))
      .map((cut) => ({ mid: project(line, cut), half: cut.w / 2 }))
      .filter(({ mid }) => mid >= 0 && mid <= line.length)
      .sort((a, b) => a.mid - b.mid);
    const pieces: Edge[] = [];
    let start = -WALL / 2;
    function add(end: number) {
      if (end > start) pieces.push({ ...line, ...along(line, start), length: end - start });
    }
    for (const { mid, half } of gaps) {
      add(mid - half);
      start = mid + half;
    }
    add(line.length + WALL / 2);
    return pieces;
  });
}

function geometryIssue(shapes: Shape[]) {
  if (new Set(shapes.map(s => s.id)).size !== shapes.length) return 'Há itens repetidos no projeto.';
  const rooms = shapes.filter(s => s.type === 'room');
  if (rooms.some((r, i) => rooms.slice(i + 1).some(b =>
    r.x < b.x + b.w - 0.001 && b.x < r.x + r.w - 0.001 &&
    r.y < b.y + b.d - 0.001 && b.y < r.y + r.d - 0.001))) {
    return 'Os ambientes não podem se sobrepor. Encoste as bordas ou escolha outra posição.';
  }
  const lines = edges(shapes);
  if (lines.some(l => l.length < 0.099)) return 'Desenhe uma parede de pelo menos 10 cm.';
  const cuts = locateOpenings(shapes, lines);
  if (cuts.length !== shapes.filter(s => s.type === 'opening').length) return 'A abertura precisa de uma parede.';
  for (const cut of cuts) {
    if (cut.variant && openingModel(cut.kind, cut.variant).id !== cut.variant) {
      return 'O modelo escolhido não corresponde ao tipo de abertura.';
    }
    const line = lines.find(e => e.host === cut.host && e.side === cut.side)!;
    const clearance = Math.min(cut.offset, line.length - cut.offset) - cut.w / 2;
    if (clearance < WALL / 2 - 0.001) return 'A abertura não cabe na parede. Mova ou reduza a abertura.';
    if (cuts.some(b => b.id !== cut.id && onLine(line, b) &&
      Math.abs(project(line, b) - cut.offset) < (b.w + cut.w) / 2 + 0.04)) {
      return 'Deixe espaço entre as portas e janelas.';
    }
  }
}

export const defaultLayers = { items: true, labels: true, dimensions: true, grid: true, annotations: true };
export const defaultLocks = { structure: false, items: false, annotations: false };
export const planSettingsSchema = z.object({
  wallView: z.enum(['none', 'facing', 'all']).default('none'),
  fullHeight: z.boolean().default(true),
  shadows: z.boolean().default(false),
  eyeHeight: z.number().min(MIN_EYE_HEIGHT).max(MAX_EYE_HEIGHT).default(DEFAULT_EYE_HEIGHT),
  openDoors: z.record(z.string(), z.boolean()).default({}),
  layers: z.object({
    items: z.boolean().default(true),
    labels: z.boolean().default(true),
    dimensions: z.boolean().default(true),
    grid: z.boolean().default(true),
    annotations: z.boolean().default(true),
  }).default(defaultLayers),
  locks: z.object({
    structure: z.boolean().default(false),
    items: z.boolean().default(false),
    annotations: z.boolean().default(false),
  }).default(defaultLocks),
});
export type PlanSettings = z.infer<typeof planSettingsSchema>;
export const defaultPlanSettings: PlanSettings = {
  wallView: 'none',
  fullHeight: true,
  shadows: false,
  eyeHeight: DEFAULT_EYE_HEIGHT,
  openDoors: {},
  layers: defaultLayers,
  locks: defaultLocks,
};
export function resolvePlanSettings(settings?: Partial<PlanSettings>): PlanSettings {
  return {
    wallView: settings?.wallView ?? defaultPlanSettings.wallView,
    fullHeight: settings?.fullHeight ?? defaultPlanSettings.fullHeight,
    shadows: settings?.shadows ?? defaultPlanSettings.shadows,
    eyeHeight: clamp(settings?.eyeHeight ?? defaultPlanSettings.eyeHeight, MIN_EYE_HEIGHT, MAX_EYE_HEIGHT),
    openDoors: settings?.openDoors ? { ...settings.openDoors } : {},
    layers: { ...defaultLayers, ...settings?.layers },
    locks: { ...defaultLocks, ...settings?.locks },
  };
}

export function isShapeLocked(shape: Shape, locks: PlanSettings['locks'] = defaultLocks): boolean {
  if (shape.locked) return true;
  if (shape.type === 'note' || shape.type === 'guide') return locks.annotations;
  if (shape.type === 'item' && !isStructuralKind(shape.kind)) return locks.items;
  return locks.structure;
}

export const planSchema = z.object({
  version: z.literal(1),
  name: names,
  shapes: z.array(shapeSchema).max(500, 'Limite de 500 elementos por projeto.'),
  settings: planSettingsSchema.optional(),
}).superRefine(({ shapes }, ctx) => {
  const message = geometryIssue(shapes);
  if (message) ctx.addIssue({ code: 'custom', message, path: ['shapes'] });
});
export type Plan = z.infer<typeof planSchema>;

export function replaceShape(shapes: Shape[], next: Shape) {
  const previous = shapes.find(s => s.id === next.id);
  if (!previous) return [...shapes, next];
  return shapes.map((s) => {
    if (s.id === next.id) return next;
    if (previous.type === 'room' && next.type === 'room' && s.type === 'item' &&
      s.x >= previous.x && s.x < previous.x + previous.w && s.y >= previous.y && s.y < previous.y + previous.d) {
      return { ...s, x: round(s.x + next.x - previous.x), y: round(s.y + next.y - previous.y) };
    }
    return s;
  });
}

export function removeShape(shapes: Shape[], id: string) {
  return shapes.filter(s => s.id !== id && !(s.type === 'opening' && s.host === id));
}

function roomsOverlap(a: Room, b: Room) {
  return (
    a.x < b.x + b.w - 0.001 && b.x < a.x + a.w - 0.001 &&
    a.y < b.y + b.d - 0.001 && b.y < a.y + a.d - 0.001
  );
}

export function duplicateShape(shapes: Shape[], id: string, nextId = newId()): Shape | null {
  const target = shapes.find(s => s.id === id);
  if (!target || target.type === 'opening') return null;
  if (target.type === 'item') {
    return { ...target, id: nextId, x: round(target.x + 0.4), y: round(target.y + 0.4), locked: undefined };
  }
  if (target.type === 'note') {
    return { ...target, id: nextId, x: round(target.x + 0.4), y: round(target.y + 0.4), locked: undefined };
  }
  if (target.type === 'wall' || target.type === 'guide') {
    return {
      ...target,
      id: nextId,
      x: round(target.x + 0.4),
      y: round(target.y + 0.4),
      x2: round(target.x2 + 0.4),
      y2: round(target.y2 + 0.4),
      locked: undefined,
    };
  }
  const rooms = shapes.filter((s): s is Room => s.type === 'room');
  const candidates: Point[] = [
    { x: round(target.x + target.w), y: target.y },
    { x: target.x, y: round(target.y + target.d) },
    { x: round(target.x - target.w), y: target.y },
    { x: target.x, y: round(target.y - target.d) },
    { x: round(target.x + target.w + 0.5), y: target.y },
  ];
  const baseName = target.name.replace(/ \(cópia\)$/, '').slice(0, 40);
  const copyName = `${baseName} (cópia)`.slice(0, 48);
  for (const pos of candidates) {
    const candidate: Room = { ...target, id: nextId, name: copyName, x: pos.x, y: pos.y, locked: undefined };
    if (!rooms.some(r => roomsOverlap(candidate, r))) return candidate;
  }
  return null;
}

export type SnapGuides = { x?: number; y?: number };

function itemHalfExtents(item: Pick<Item, 'w' | 'd' | 'rotation'>) {
  const a = item.rotation * Math.PI / 180;
  return {
    halfW: (item.w * Math.abs(Math.cos(a)) + item.d * Math.abs(Math.sin(a))) / 2,
    halfD: (item.d * Math.abs(Math.cos(a)) + item.w * Math.abs(Math.sin(a))) / 2,
  };
}

export function snapItemPosition(
  shapes: Shape[],
  item: Item,
  mode: ItemSnap = item.snap ?? DEFAULT_ITEM_SNAP,
): { x: number; y: number; guides: SnapGuides } {
  if (!isItemSnapEnabled(mode)) {
    return { x: round(Math.round(item.x * 100) / 100), y: round(Math.round(item.y * 100) / 100), guides: {} };
  }

  const { halfW, halfD } = itemHalfExtents(item);
  const wallThreshold = 0.24;
  const objThreshold = 0.2;
  type Candidate = { value: number; score: number; guide: number };
  const best: { x?: Candidate; y?: Candidate } = {};

  function considerX(value: number, guide: number, limit: number, bias = 0) {
    const dist = Math.abs(value - item.x);
    if (dist > limit) return;
    const score = dist + bias;
    if (!best.x || score < best.x.score) best.x = { value, score, guide };
  }
  function considerY(value: number, guide: number, limit: number, bias = 0) {
    const dist = Math.abs(value - item.y);
    if (dist > limit) return;
    const score = dist + bias;
    if (!best.y || score < best.y.score) best.y = { value, score, guide };
  }

  const lines = edges(shapes);
  const diagonals: Edge[] = [];
  for (const line of lines) {
    const dx = Math.cos(line.angle) * line.length;
    const dy = Math.sin(line.angle) * line.length;
    if (Math.abs(Math.cos(line.angle)) < 1e-4) {
      const yMin = Math.min(line.y, line.y + dy);
      const yMax = Math.max(line.y, line.y + dy);
      if (item.y + halfD >= yMin - wallThreshold && item.y - halfD <= yMax + wallThreshold) {
        considerX(line.x + WALL / 2 + halfW, line.x + WALL / 2, wallThreshold);
        considerX(line.x - WALL / 2 - halfW, line.x - WALL / 2, wallThreshold);
      }
    } else if (Math.abs(Math.sin(line.angle)) < 1e-4) {
      const xMin = Math.min(line.x, line.x + dx);
      const xMax = Math.max(line.x, line.x + dx);
      if (item.x + halfW >= xMin - wallThreshold && item.x - halfW <= xMax + wallThreshold) {
        considerY(line.y + WALL / 2 + halfD, line.y + WALL / 2, wallThreshold);
        considerY(line.y - WALL / 2 - halfD, line.y - WALL / 2, wallThreshold);
      }
    } else {
      diagonals.push(line);
    }
  }

  const preferCenter = item.kind === 'cooktop'
    || item.kind === 'rangeHood'
    || item.kind === 'electricOven'
    || item.kind === 'microwave'
    || item.kind === 'inoxSink';
  for (const s of shapes) {
    if (s.type !== 'item' || s.id === item.id) continue;
    const other = itemHalfExtents(s);
    const nearY = item.y + halfD >= s.y - other.halfD - objThreshold && item.y - halfD <= s.y + other.halfD + objThreshold;
    const nearX = item.x + halfW >= s.x - other.halfW - objThreshold && item.x - halfW <= s.x + other.halfW + objThreshold;
    if (nearY) {
      if (!preferCenter) {
        considerX(s.x + other.halfW + halfW, s.x + other.halfW, objThreshold, 0.01);
        considerX(s.x - other.halfW - halfW, s.x - other.halfW, objThreshold, 0.01);
        considerX(s.x - other.halfW + halfW, s.x - other.halfW, objThreshold * 0.75, 0.025);
        considerX(s.x + other.halfW - halfW, s.x + other.halfW, objThreshold * 0.75, 0.025);
      }
      considerX(s.x, s.x, preferCenter ? objThreshold * 1.2 : objThreshold * 0.6, preferCenter ? 0 : 0.03);
    }
    if (nearX) {
      if (!preferCenter) {
        considerY(s.y + other.halfD + halfD, s.y + other.halfD, objThreshold, 0.01);
        considerY(s.y - other.halfD - halfD, s.y - other.halfD, objThreshold, 0.01);
        considerY(s.y - other.halfD + halfD, s.y - other.halfD, objThreshold * 0.75, 0.025);
        considerY(s.y + other.halfD - halfD, s.y + other.halfD, objThreshold * 0.75, 0.025);
      }
      considerY(s.y, s.y, preferCenter ? objThreshold * 1.2 : objThreshold * 0.6, preferCenter ? 0 : 0.03);
    }
  }

  const { x: bestX, y: bestY } = best;
  let nextX = bestX ? bestX.value : snap(item.x);
  let nextY = bestY ? bestY.value : snap(item.y);
  const guides: SnapGuides = {
    ...(bestX ? { x: round(bestX.guide) } : {}),
    ...(bestY ? { y: round(bestY.guide) } : {}),
  };

  if (!bestX && !bestY && diagonals.length) {
    const a = item.rotation * Math.PI / 180;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const vx = -uy;
    const vy = ux;
    let bestDiag: { x: number; y: number; dist: number } | null = null;
    for (const line of diagonals) {
      const alongDist = project(line, item);
      if (alongDist < -wallThreshold || alongDist > line.length + wallThreshold) continue;
      const nx = -Math.sin(line.angle);
      const ny = Math.cos(line.angle);
      const signed = (item.x - line.x) * nx + (item.y - line.y) * ny;
      const projHalf = (item.w / 2) * Math.abs(ux * nx + uy * ny) + (item.d / 2) * Math.abs(vx * nx + vy * ny);
      const targetOffset = WALL / 2 + projHalf;
      const delta = Math.abs(signed) - targetOffset;
      if (Math.abs(delta) <= wallThreshold) {
        const sign = signed >= 0 ? 1 : -1;
        const shiftDist = (targetOffset - Math.abs(signed)) * sign;
        const dist = Math.abs(delta);
        if (!bestDiag || dist < bestDiag.dist) {
          bestDiag = { x: item.x + nx * shiftDist, y: item.y + ny * shiftDist, dist };
        }
      }
    }
    if (bestDiag) {
      nextX = bestDiag.x;
      nextY = bestDiag.y;
    }
  }

  return { x: round(nextX), y: round(nextY), guides };
}

export function bounds(shapes: Shape[]) {
  const points: Point[] = [];
  for (const s of shapes) {
    if (s.type === 'opening') continue;
    if (s.type === 'room') points.push(s, { x: s.x + s.w, y: s.y + s.d });
    if (s.type === 'wall' || s.type === 'guide') points.push(s, { x: s.x2, y: s.y2 });
    if (s.type === 'note') points.push(s);
    if (s.type === 'item') {
      const a = s.rotation * Math.PI / 180;
      const dx = (s.w * Math.abs(Math.cos(a)) + s.d * Math.abs(Math.sin(a))) / 2;
      const dy = (s.d * Math.abs(Math.cos(a)) + s.w * Math.abs(Math.sin(a))) / 2;
      points.push({ x: s.x - dx, y: s.y - dy }, { x: s.x + dx, y: s.y + dy });
    }
  }
  if (!points.length) points.push({ x: 0, y: 0 }, { x: 12, y: 8 });
  const x = Math.min(...points.map(p => p.x));
  const y = Math.min(...points.map(p => p.y));
  const w = Math.max(...points.map(p => p.x)) - x;
  const d = Math.max(...points.map(p => p.y)) - y;
  return { x, y, w, d, cx: x + w / 2, cy: y + d / 2 };
}

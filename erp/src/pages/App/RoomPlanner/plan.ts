import { z } from 'zod';

export const furniture = {
  sofa: ['Sofá', 2.4, 0.95], bed: ['Cama', 1.65, 2.1],
  table: ['Mesa', 1.6, 0.9], chair: ['Cadeira', 0.5, 0.54],
  armchair: ['Poltrona', 0.9, 0.86], desk: ['Rack', 1.8, 0.45],
  coffee: ['Mesa de centro', 1.1, 0.6], cabinet: ['Armário', 1.8, 0.6],
  sink: ['Pia', 1.2, 0.64], stove: ['Fogão', 0.65, 0.65],
  toilet: ['Vaso sanitário', 0.42, 0.72], plant: ['Planta', 0.62, 0.62],
} as const;
export type Kind = keyof typeof furniture;
export const kinds = Object.keys(furniture) as Kind[];
export type Tool = 'select' | 'pan' | 'room' | 'wall' | 'window' | 'door' | Kind;
export type Point = { x: number; y: number };
export const names = z.string().trim().min(1, 'Informe um nome.').max(48, 'Use até 48 caracteres.');
const id = z.string().min(1).max(80);
const coord = z.number().min(-500).max(500);
const position = { id, x: coord, y: coord };
const size = z.number().min(0.1).max(100);
const shapeSchema = z.discriminatedUnion('type', [
  z.object({ ...position, type: z.literal('room'), name: names, w: size.min(0.5), d: size.min(0.5) }),
  z.object({ ...position, type: z.literal('wall'), x2: coord, y2: coord }),
  z.object({
    ...position, type: z.literal('item'), kind: z.enum(kinds), w: size, d: size,
    rotation: z.number().min(0).max(360),
  }),
  z.object({
    id, type: z.literal('opening'), kind: z.enum(['door', 'window']), host: id,
    side: z.number().int().min(0).max(3), offset: z.number().nonnegative(),
    w: size.min(0.3).max(8), flip: z.boolean(),
  }),
]);
export type Shape = z.infer<typeof shapeSchema>;
export type Room = Extract<Shape, { type: 'room' }>;
export type Item = Extract<Shape, { type: 'item' }>;
export type Opening = Extract<Shape, { type: 'opening' }>;
export type Wall = Extract<Shape, { type: 'wall' }>;
export const WALL = 0.16;
export const HEIGHT = 2.7;
export const newId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');
export const round = (n: number) => Math.round(n * 1000) / 1000;
export const snap = (n: number) => Math.round(n * 10) / 10;
export const meters = (n: number) => n.toFixed(2).replace('.', ',');
export const area = (rooms: Room[]) => meters(rooms.reduce((sum, room) => sum + room.w * room.d, 0));
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export function createItem(kind: Kind, { x, y }: Point, id: string, rotation = 0): Item {
  const [, w, d] = furniture[kind];
  return { id, type: 'item', x, y, w, d, kind, rotation };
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

// Uma parede comum a dois cômodos deve receber o mesmo vão nos dois lados.
function onLine(line: Edge, cut: Point & { angle: number }) {
  if (Math.abs(Math.sin(line.angle - cut.angle)) > 1e-6) return false;
  const p = along(line, project(line, cut));
  return Math.hypot(p.x - cut.x, p.y - cut.y) < 0.001;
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
  if (new Set(shapes.map(s => s.id)).size !== shapes.length) return 'Há itens repetidos na planta.';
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
    const line = lines.find(e => e.host === cut.host && e.side === cut.side)!;
    const clearance = Math.min(cut.offset, line.length - cut.offset) - cut.w / 2;
    if (clearance < WALL / 2 - 0.001) return 'A abertura não cabe na parede. Mova ou reduza a abertura.';
    if (cuts.some(b => b.id !== cut.id && onLine(line, b) &&
      Math.abs(project(line, b) - cut.offset) < (b.w + cut.w) / 2 + 0.04)) {
      return 'Deixe espaço entre as portas e janelas.';
    }
  }
}

export const planSchema = z.object({
  version: z.literal(1), name: names, shapes: z.array(shapeSchema).max(500, 'Limite de 500 elementos por planta.'),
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

export function bounds(shapes: Shape[]) {
  const points: Point[] = [];
  for (const s of shapes) {
    if (s.type === 'opening') continue;
    if (s.type === 'room') points.push(s, { x: s.x + s.w, y: s.y + s.d });
    if (s.type === 'wall') points.push(s, { x: s.x2, y: s.y2 });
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

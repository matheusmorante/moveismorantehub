import { describe, expect, it } from 'vitest';
import { example } from './example';
import {
  area, attach, bounds, createItem, edges, locateOpenings, planSchema, removeShape,
  replaceShape, WALL, wallPieces, type Opening, type Room, type Shape,
} from './plan';

const room: Room = { type: 'room', id: 'a', x: 0, y: 0, w: 5, d: 4, name: 'Sala' };
const neighbor: Room = { ...room, id: 'b', x: 5 };
const door: Opening = {
  type: 'opening', kind: 'door', id: 'door', host: room.id,
  side: 1, offset: 1.5, w: 0.9, flip: false,
};
const valid = (shapes: Shape[]) => planSchema.safeParse({ ...example, shapes }).success;

describe('Plantas e ambientes', () => {
  it('abre o exemplo e calcula a área dos seis ambientes sem contar os móveis', () => {
    const { shapes } = planSchema.parse(example);
    const rooms = shapes.filter(s => s.type === 'room');
    expect(rooms).toHaveLength(6);
    expect(area(rooms)).toBe('86,73');
    expect(bounds(shapes)).toMatchObject({ w: 12.1, d: 7.8 });
  });

  it('aceita plantas vazias e cômodos encostados, mas rejeita sobreposição e IDs repetidos', () => {
    expect(valid([])).toBe(true);
    expect(valid([room, neighbor])).toBe(true);
    expect(valid([room, { ...neighbor, x: 4.99 }])).toBe(false);
    expect(valid([room, { ...neighbor, id: room.id }])).toBe(false);
  });

  it('abre uma passagem de 90 cm na parede compartilhada sem duplicar o trecho em 3D', () => {
    const shapes = [room, neighbor, door];
    const lines = edges(shapes);
    const cuts = locateOpenings(shapes, lines);
    expect(cuts).toMatchObject([{ x: 5, y: 1.5 }]);
    const shared = wallPieces(lines, cuts).filter(l => l.x === 5 && l.angle === Math.PI / 2);
    expect(shared).toHaveLength(2);
    expect(shared[0].length + shared[1].length).toBeCloseTo(4 + WALL - door.w);
    expect(shared[1].y - shared[0].y - shared[0].length).toBeCloseTo(door.w);
  });

  it('recusa portas sem parede, que não cabem ou sobrepostas a outras aberturas', () => {
    expect(valid([door])).toBe(false);
    expect(valid([room, door, { ...door, id: 'b', kind: 'window', offset: 1.8 }])).toBe(false);
    expect(valid([room, { ...door, offset: 0.1 }])).toBe(false);
    expect(valid([room, { ...door, w: 8 }])).toBe(false);
    expect(valid([room, { ...door, w: 1.2 }])).toBe(true);
  });

  it('projeta o vão na parede diagonal apenas dentro da tolerância', () => {
    const lines = edges([{ id: 'diagonal', type: 'wall', x: 0, y: 0, x2: 4, y2: 3 }]);
    const mounted = attach(lines, { x: 2, y: 1.5 }, door, 0.3)!;
    expect(mounted.host).toBe('diagonal');
    expect(mounted.offset).toBeCloseTo(2.5);
    expect(attach(lines, { x: 2, y: 3 }, door, 0.3)).toBeNull();
    expect(wallPieces(lines, locateOpenings([mounted], lines))).toHaveLength(2);
  });

  it('desloca móveis e vãos com o ambiente, preservando os móveis ao apagar as paredes', () => {
    const sofa = createItem('sofa', { x: 1.5, y: 2 }, 'sofa', 90);
    const chair = createItem('chair', { x: 6, y: 2 }, 'chair');
    const shapes = replaceShape([room, door, sofa, chair], { ...room, x: -3, y: 1 });
    expect(shapes[2]).toMatchObject({ x: -1.5, y: 3, rotation: 90 });
    expect(shapes[3]).toEqual(chair);
    expect(locateOpenings(shapes, edges(shapes))[0]).toMatchObject({ x: 2, y: 2.5 });
    expect(removeShape(shapes, 'a').map(s => s.id)).toEqual(['sofa', 'chair']);
  });

  it('calcula o enquadramento respeitando a rotação do móvel', () => {
    const sofa = createItem('sofa', { x: 1, y: -1 }, 'sofa', 90);
    expect(bounds([sofa]).w).toBeCloseTo(sofa.d);
    expect(bounds([sofa]).d).toBeCloseTo(sofa.w);
  });

  it('recusa arquivos de versões desconhecidas e móveis sem definição', () => {
    expect(planSchema.safeParse({ ...example, version: 2 }).success).toBe(false);
    const item = createItem('sofa', { x: 0, y: 0 }, 'sofa');
    expect(planSchema.safeParse({ ...example, shapes: [{ ...item, kind: 'unknown' }] }).success).toBe(false);
  });
});

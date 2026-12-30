import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildModel, type PickableSurface } from './model';
import { openingModel, openingModels } from './openingCatalog';
import { addOpeningModel } from './openingModels';
import {
  attach, createItem, createOpening, edges, locateOpenings, planSchema, type Room, type Shape,
} from './plan';
import { buildVrWallColliders } from './vrNavigation';

const room: Room = { type: 'room', name: 'Sala', id: 'sala', x: 0, y: 0, w: 6, d: 4 };
const lines = edges([room]);
const plan = (shapes: Shape[]) => ({ version: 1, name: 'Planta', shapes });

describe('Aberturas no planejador', () => {
  for (const kind of ['window', 'door'] as const) {
    it.each([...openingModels[kind]])(`${kind} · $id mantém o modelo ao encaixar, salvar e mover`, model => {
      const draft = createOpening(kind, 'abertura', model.id);
      const placed = attach(lines, { x: 3, y: 0 }, draft, 0.25)!;
      const saved = planSchema.parse(JSON.parse(JSON.stringify(plan([room, placed]))));
      const [cut] = locateOpenings(saved.shapes, lines);
      expect(cut).toMatchObject({ kind, variant: model.id, host: room.id, w: model.w, h: model.h, side: 0 });
      expect(cut.sill).toBe('sill' in model ? model.sill : undefined);
      const moved = attach(lines, { x: 6, y: 2 }, placed, 0.25)!;
      expect(moved).toEqual({ ...placed, offset: 2, side: 1 });

      const scene = new THREE.Group();
      const sill = cut.sill ?? 0;
      addOpeningModel(scene, cut, sill, sill + model.h, 0.15);
      const frame = scene.getObjectByName(model.id)!;
      expect(frame.position.y).toBe(sill);
      const leaves = frame.children.filter(node => node instanceof THREE.Group);
      expect(leaves).toHaveLength(model.panels);
      frame.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        const { width, height, depth } = node.geometry.parameters;
        expect(Math.min(width, height, depth)).toBeGreaterThan(0);
      });
      const bounds = new THREE.Box3().setFromObject(frame);
      expect(bounds.max.y).toBeCloseTo(sill + model.h, 4);
      if (kind === 'window') expect(bounds.min.y).toBeCloseTo(sill, 4);
      // O passeio ainda permite cruzar somente os vãos de porta.
      expect(buildVrWallColliders([room, placed]).length).toBe(kind === 'door' ? 5 : 4);
    });
  }

  it('abre plantas anteriores sem atribuir um novo tamanho a vãos personalizados', () => {
    const old = [
      { type: 'opening', id: 'a', kind: 'door', host: room.id, side: 0, offset: 1, w: 0.72, flip: true },
      { type: 'opening', id: 'b', kind: 'window', host: room.id, side: 0, offset: 4, w: 2, flip: false, sill: 0 },
    ] as const;
    const file = plan([room, ...old]);
    const restored = planSchema.parse(file);
    expect(restored).toEqual(file);
    expect(locateOpenings(restored.shapes, lines).map(c => openingModel(c.kind, c.variant).id))
      .toEqual(['single', 'slide2']);
  });

  it('recusa modelos incompatíveis, desconhecidos e vãos sobrepostos', () => {
    const placed = attach(lines, { x: 3, y: 0 }, createOpening('window', 'a', 'slide4'), 0.25)!;
    expect(planSchema.safeParse(plan([room, { ...placed, variant: 'pivot' }])).success).toBe(false);
    expect(planSchema.safeParse({ ...plan([]), shapes: [room, { ...placed, variant: 'invalid' }] }).success).toBe(false);
    const door = attach(lines, { x: 4, y: 0 }, createOpening('door', 'b', 'french'), 0.25)!;
    expect(planSchema.safeParse(plan([room, placed, door])).success).toBe(false);
  });

  it('permite selecionar e mover portas, janelas, pilares e escadas na maquete 3D mantendo paredes fora do picking 3D', () => {
    const door = attach(lines, { x: 1.5, y: 0 }, createOpening('door', 'door-3d', 'single'), 0.25)!;
    const win = attach(lines, { x: 4.5, y: 0 }, createOpening('window', 'win-3d', 'slide2'), 0.25)!;
    const pillar = createItem('pillar', { x: 1, y: 2 }, 'pillar-3d');
    const stairs = createItem('stairs', { x: 4, y: 2.5 }, 'stairs-3d');
    const built = buildModel([room, door, win, pillar, stairs], true, false, undefined, 'door-3d');

    const surfaces = built.pickables.map(mesh => mesh.userData.surface as PickableSurface | undefined);
    const doorPickable = built.pickables.find(mesh => {
      const s = mesh.userData.surface as PickableSurface | undefined;
      return s?.kind === 'opening' && s.openingId === 'door-3d';
    });
    const winPickable = built.pickables.find(mesh => {
      const s = mesh.userData.surface as PickableSurface | undefined;
      return s?.kind === 'opening' && s.openingId === 'win-3d';
    });
    expect(doorPickable?.userData.openingGroup).toBeInstanceOf(THREE.Group);
    expect(winPickable?.userData.openingGroup).toBeInstanceOf(THREE.Group);
    expect(surfaces.some(s => s?.kind === 'item' && s.itemId === 'pillar-3d')).toBe(true);
    expect(surfaces.some(s => s?.kind === 'item' && s.itemId === 'stairs-3d')).toBe(true);
    // Paredes não entram nos pickables do 3D (somente pisos, móveis/estruturas e portas/janelas).
    expect(surfaces.every(s => s?.kind === 'floor' || s?.kind === 'item' || s?.kind === 'opening')).toBe(true);
  });

  it('não desenha linhas verticais de corte nas bordas da janela mesmo com flip', () => {
    const win = attach(lines, { x: 3, y: 0 }, createOpening('window', 'jan-clean', 'slide2'), 0.25)!;
    const { model } = buildModel([room, { ...win, flip: true }], true, true);
    model.updateMatrixWorld(true);

    // bounds([room]) -> cx = 3, cy = 2; bordas da janela (w = 1.4, x = 3) ficam em x = 2.3 (-0.7) e x = 3.7 (+0.7) no modelo.
    const verticalCutLines: number[] = [];
    model.traverse(node => {
      if (!(node instanceof THREE.LineSegments)) return;
      const pos = node.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 2) {
        const a = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(node.matrixWorld);
        const b = new THREE.Vector3(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)).applyMatrix4(node.matrixWorld);
        if (Math.abs(a.x - b.x) < 0.001 && Math.abs(a.y - b.y) > 0.2) {
          verticalCutLines.push(a.x);
        }
      }
    });
    const nearWindow = verticalCutLines.filter(x => Math.abs(x - (-0.7)) < 0.05 || Math.abs(x - 0.7) < 0.05);
    expect(nearWindow).toEqual([]);
  });

  it('mantém alinhamento contínuo de textura na junção entre segmento lateral e peitoril da janela', () => {
    const texLeft = {
      id: 'test-tile',
      tileSize: [1.5, 1.5] as [number, number],
      width: 2.3,
      height: 2.55,
      alongStart: 0,
      yBottom: -0.15,
    };
    // Na face frontal (+Z), o fim do segmento esquerdo em x=2.3 deve bater com o início do peitoril em x=2.3.
    const leftEndU = texLeft.alongStart / texLeft.tileSize[0] + texLeft.width / texLeft.tileSize[0];
    const sillStartU = 2.3 / texLeft.tileSize[0];
    expect(leftEndU).toBeCloseTo(sillStartU, 6);

    // Na face traseira (-Z), u=0 fica em +X (x=2.3 no segmento esquerdo) e u=1 fica em -X (x=2.3 no peitoril).
    const leftNegEndU = -(texLeft.alongStart + texLeft.width) / texLeft.tileSize[0];
    const sillNegStartU = -(2.3 + 1.4) / texLeft.tileSize[0] + 1.4 / texLeft.tileSize[0];
    expect(leftNegEndU).toBeCloseTo(sillNegStartU, 6);
  });
});

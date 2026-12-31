import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { measureMinObbGap, resolveSceneDoorLimits, stepSpringDoor } from './doorCollision';
import { buildFlorencaModelId, FLORENCA_MODULES } from './florencaCatalog';
import { disposeFlorencaFinishes } from './florencaFinishes';
import { setFlorencaOpenFactor, type FlorencaArticulation } from './florencaModels';
import { buildModel } from './model';
import { openingModels } from './openingCatalog';
import { setOpeningOpenFactor, type OpeningArticulation } from './openingModels';
import { attach, createItem, createOpening, edges, planSchema, type Room, type Shape } from './plan';

const room: Room = { type: 'room', name: 'Cozinha', id: 'coz', x: 0, y: 0, w: 5, d: 4 };

describe('Animação suave, estado persistente e anti-colisão 3D de portas', () => {
  afterAll(disposeFlorencaFinishes);

  it('move a mola criticamente amortecida sem overshoot e inverte suavemente no meio do trajeto', () => {
    let state = { value: 0, velocity: 0 };
    let settled = false;
    for (let i = 0; i < 120; i++) {
      const res = stepSpringDoor(state, 1, 1 / 60);
      state = res.state;
      settled = res.settled;
      expect(state.value).toBeGreaterThanOrEqual(0);
      expect(state.value).toBeLessThanOrEqual(1);
    }
    expect(settled).toBe(true);
    expect(state.value).toBe(1);

    // Abre até metade e inverte imediatamente para fechar: não dá salto e chega suavemente a 0.
    let mid = { value: 0, velocity: 0 };
    for (let i = 0; i < 15; i++) mid = stepSpringDoor(mid, 1, 1 / 60).state;
    const beforeReverse = mid.value;
    expect(beforeReverse).toBeGreaterThan(0.2);
    expect(beforeReverse).toBeLessThan(0.85);
    const firstBack = stepSpringDoor(mid, 0, 1 / 60).state;
    expect(Math.abs(firstBack.value - beforeReverse)).toBeLessThan(0.08);
    let back = firstBack;
    for (let i = 0; i < 120; i++) back = stepSpringDoor(back, 0, 1 / 60).state;
    expect(back.value).toBe(0);
  });

  it('impede que porta e gaveta da Cozinha Florença encostem em móveis colocados na frente', () => {
    const piaMod = FLORENCA_MODULES.find(m => m.moduleId === 'balcao-pia-120')!;
    const piaId = buildFlorencaModelId(piaMod.moduleId, 'canary');
    const pia = createItem(piaMod.kind, { x: 2.5, y: 0.34 }, 'pia-1', 0, {
      w: piaMod.w, d: piaMod.d, h: piaMod.h, modelId: piaId,
    });
    // Ilha posicionada 18 cm à frente da frente do Balcão Pia (frente em y = 0.34 + 0.265 = 0.605; ilha inicia em 0.785).
    const island = createItem('island', { x: 2.5, y: 0.605 + 0.18 + 0.425 }, 'ilha-1', 0, {
      w: 1.8, d: 0.85, h: 0.9,
    });

    const built = buildModel([room, pia, island], true, true);
    expect(built.constrainedDoors['pia-1']).toBe(true);

    const piaRoot = built.florencaRoots.get('pia-1')!;
    const arts = piaRoot.userData.florencaArticulations as FlorencaArticulation[];
    // Tanto as portas (~38 cm) quanto as gavetas (32 cm) devem ter sido limitadas para não encostar na ilha (18 cm).
    expect(arts.every(a => a.safeOpen !== undefined && Math.abs(a.safeOpen) < Math.abs(a.open))).toBe(true);

    setFlorencaOpenFactor(piaRoot, 1);
    built.model.updateMatrixWorld(true);
    const islandMeshes = built.pickables.filter(m => m.userData.surface?.kind === 'item' && m.userData.surface.itemId === 'ilha-1');
    expect(islandMeshes.length).toBeGreaterThan(0);
    for (const art of arts) {
      const doorBox = new THREE.Box3().setFromObject(art.target);
      for (const obsMesh of islandMeshes) {
        const obsBox = new THREE.Box3().setFromObject(obsMesh);
        // Garante que nenhuma porta ou gaveta encosta ou penetra em nenhuma parte 3D real da ilha (tampo ou base recuada).
        expect(doorBox.intersectsBox(obsBox)).toBe(false);
      }
    }
  });

  it('mantém abertura livre (88°) para armário encostado corretamente na parede de fundo e lateral', () => {
    const mod = FLORENCA_MODULES.find(m => m.moduleId === 'balcao-cooktop-80')!;
    const modelId = buildFlorencaModelId(mod.moduleId, 'angelin');
    // Encostado rente à parede Norte (y = 0.075 + 0.265) e parede Oeste (x = 0.075 + 0.4).
    const balcao = createItem(mod.kind, { x: 0.075 + mod.w / 2, y: 0.075 + mod.d / 2 }, 'b80-1', 0, {
      w: mod.w, d: mod.d, h: mod.h, modelId,
    });
    const built = buildModel([room, balcao], true, true);
    expect(built.constrainedDoors['b80-1']).toBeUndefined();
  });

  it.each(openingModels.door)('abre $name sem raspar nos batentes, no piso ou na outra folha', ({ id }) => {
    const door = attach(edges([room]), { x: 2.5, y: 0 }, createOpening('door', 'porta', id), 0.3)!;
    const built = buildModel([room, door], true, true);
    expect(built.constrainedDoors[door.id]).toBeUndefined();
    const root = built.openingRoots.get(door.id)!;
    const frame = root.getObjectByName(id)!;
    const jambs = frame.children.filter((node): node is THREE.Mesh => node instanceof THREE.Mesh);
    const leaves = frame.children.filter(node => node instanceof THREE.Group)
      .map(node => node.children.filter((mesh): mesh is THREE.Mesh => mesh instanceof THREE.Mesh));
    let frameGap = Infinity;
    let leafGap = Infinity;
    for (let i = 0; i <= 90; i++) {
      setOpeningOpenFactor(root, i / 90);
      root.updateMatrixWorld(true);
      for (const leaf of leaves) frameGap = Math.min(frameGap, measureMinObbGap(leaf, jambs));
      if (leaves.length > 1) leafGap = Math.min(leafGap, measureMinObbGap(leaves[0], leaves[1]));
    }
    expect(frameGap).toBeGreaterThan(0.0005);
    // Na camarão, o eixo da dobradiça é comum às duas quinas das folhas.
    expect(leafGap).toBeGreaterThan(id === 'fold' ? -1e-6 : 0.0005);
  });

  it('limita a abertura de uma porta do ambiente para não encostar no sofá', () => {
    const lines = edges([room]);
    const door = attach(lines, { x: 2.5, y: 0 }, createOpening('door', 'porta-sala', 'single'), 0.3)!;
    // Sofá colocado 45 cm atrás da parede Norte (porta tem 80 cm de largura -> pararia antes de bater no sofá!).
    const sofa = createItem('sofa', { x: 2.5, y: 0.075 + 0.45 + 0.475 }, 'sofa-1', 0, { w: 2.2, d: 0.95 });

    const built = buildModel([room, door, sofa], true, true);
    expect(built.constrainedDoors['porta-sala']).toBe(true);

    const openingRoot = built.openingRoots.get('porta-sala')!;
    const arts = openingRoot.userData.openingArticulations as OpeningArticulation[];
    expect(arts).toHaveLength(1);
    expect(arts[0].safeFactor).toBeDefined();
    expect(arts[0].safeFactor!).toBeGreaterThan(0.15);
    expect(arts[0].safeFactor!).toBeLessThan(0.75);

    setOpeningOpenFactor(openingRoot, 1);
    built.model.updateMatrixWorld(true);
    const doorMeshes: THREE.Mesh[] = [];
    arts[0].target.traverse(node => {
      if (node instanceof THREE.Mesh) doorMeshes.push(node);
    });
    const sofaMeshes = built.pickables.filter(m => m.userData.surface?.kind === 'item' && m.userData.surface.itemId === 'sofa-1');
    expect(sofaMeshes.length).toBeGreaterThan(0);
    // Verifica por OBB 3D exato (SAT) que nenhuma parte da porta (incluindo maçaneta) encosta no sofá (folga >= 6 mm).
    expect(measureMinObbGap(doorMeshes, sofaMeshes)).toBeGreaterThan(0.006);
  });

  it('impede que portas de dois módulos individuais em L encostem uma na outra', () => {
    const b80 = FLORENCA_MODULES.find(m => m.moduleId === 'balcao-cooktop-80')!;
    const modelId = buildFlorencaModelId(b80.moduleId, 'canary');
    // Dois balcões de 80 cm formando um canto em L direto (sem canto oblíquo) na quina Nordeste.
    const north = createItem(b80.kind, { x: 4.1, y: 0.075 + b80.d / 2 }, 'b-norte', 0, {
      w: b80.w, d: b80.d, h: b80.h, modelId,
    });
    const east = createItem(b80.kind, { x: 5 - 0.075 - b80.d / 2, y: 0.075 + b80.d + b80.w / 2 }, 'b-leste', 90, {
      w: b80.w, d: b80.d, h: b80.h, modelId,
    });

    const built = buildModel([room, north, east], true, true);
    const northRoot = built.florencaRoots.get('b-norte')!;
    const eastRoot = built.florencaRoots.get('b-leste')!;
    setFlorencaOpenFactor(northRoot, 1);
    setFlorencaOpenFactor(eastRoot, 1);
    built.model.updateMatrixWorld(true);

    const northArts = northRoot.userData.florencaArticulations as FlorencaArticulation[];
    const eastArts = eastRoot.userData.florencaArticulations as FlorencaArticulation[];
    // Pelo menos uma das portas da quina deve ter sido limitada para evitar colisão mútua.
    expect(Boolean(built.constrainedDoors['b-norte'] || built.constrainedDoors['b-leste'])).toBe(true);
    for (const na of northArts) {
      const nb = new THREE.Box3().setFromObject(na.target);
      for (const ea of eastArts) {
        const eb = new THREE.Box3().setFromObject(ea.target);
        const inter = nb.clone().intersect(eb);
        const size = inter.isEmpty() ? new THREE.Vector3() : inter.getSize(new THREE.Vector3());
        expect(Math.min(size.x, size.y, size.z)).toBeLessThan(0.002);
      }
    }
  });

  it('mantém as folhas da camarão unidas quando só uma delas encontra um obstáculo', () => {
    const door = attach(edges([room]), { x: 2.5, y: 0 }, createOpening('door', 'camarao', 'fold'), 0.3)!;
    const pillar = createItem('pillar', { x: 2.29, y: 0.28 }, 'pilar', 0, { w: 0.11, d: 0.11 });
    const scene = buildModel([room, door, pillar], true, true);
    const root = scene.openingRoots.get(door.id)!;
    const [left, right] = root.userData.openingArticulations as OpeningArticulation[];
    expect(left.safeFactor).toBeGreaterThan(0);
    expect(left.safeFactor).toBeLessThan(1);
    expect(right.safeFactor).toBe(left.safeFactor);
    const pin = (art: OpeningArticulation, side: number) => {
      const panel = art.target.children[0] as THREE.Mesh<THREE.BoxGeometry>;
      return panel.localToWorld(new THREE.Vector3(side * panel.geometry.parameters.width / 2, 0, -0.02));
    };
    for (let i = 0; i <= 30; i++) {
      setOpeningOpenFactor(root, i / 30);
      expect(pin(left, 1).distanceTo(pin(right, -1))).toBeLessThan(1e-5);
    }
  });

  it('reserva as posições intermediárias para duas folhas que se cruzam em tempos diferentes', () => {
    const model = new THREE.Group();
    const roots = new Map<string, THREE.Group>();
    function track(id: string, x: number, z: number, dx: number, dz: number) {
      const root = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.9, 0.035));
      root.add(panel);
      model.add(root);
      roots.set(id, root);
      const art: OpeningArticulation = {
        target: panel, apply: t => { panel.position.set(x + dx * t, 1, z + dz * t); },
      };
      root.userData.openingArticulations = [art];
      return { panel, art };
    }
    const a = track('a', -0.35, 0, 1, 0);
    const b = track('b', 0, -0.55, 0, 1);
    const params = { model, openingRoots: roots, florencaRoots: new Map(), wallGroups: [] };
    expect(resolveSceneDoorLimits(params)).toEqual({ b: true });
    expect(b.art.safeFactor).toBeGreaterThan(0.48);
    expect(b.art.safeFactor).toBeLessThan(0.55);
    for (let i = 0; i <= 40; i++) {
      setOpeningOpenFactor(roots.get('a')!, i / 40);
      setOpeningOpenFactor(roots.get('b')!, 1);
      model.updateMatrixWorld(true);
      expect(measureMinObbGap([a.panel], [b.panel])).toBeGreaterThan(0.006);
    }
    model.remove(roots.get('a')!);
    roots.delete('a');
    expect(resolveSceneDoorLimits(params)).toEqual({});
    expect(b.art.safeFactor).toBeUndefined();
  });

  it('mantém folga se o obstáculo está quase no fim do curso, mesmo após a volta', () => {
    const root = new THREE.Group();
    const model = new THREE.Group();
    const moving = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05));
    const stop = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05));
    stop.position.set(0, 1, 1.054);
    const art: OpeningArticulation = {
      target: moving, apply: t => { moving.position.set(0, 1, t); },
    };
    root.userData.openingArticulations = [art];
    root.add(moving);
    model.add(root, stop);
    const openingRoots = new Map([['fim', root]]);
    expect(resolveSceneDoorLimits({ model, openingRoots, florencaRoots: new Map(), wallGroups: [] })).toEqual({ fim: true });
    expect(art.safeFactor).toBeCloseTo(0.996, 3);
    for (const t of [0, 0.5, 1, 0.75, 0, 1]) {
      setOpeningOpenFactor(root, t);
      model.updateMatrixWorld(true);
      expect(measureMinObbGap([moving], [stop])).toBeGreaterThanOrEqual(0.00799);
    }
  });

  it('persiste o estado de portas abertas isoladamente em settings.openDoors do projeto', () => {
    const lines = edges([room]);
    const door = attach(lines, { x: 2.5, y: 0 }, createOpening('door', 'porta-1', 'double'), 0.3)!;
    const shapes: Shape[] = [room, door];
    const parsed = planSchema.parse({
      version: 1,
      name: 'Projeto Portas',
      shapes,
      settings: { openDoors: { 'porta-1': true } },
    });
    expect(parsed.settings?.openDoors).toEqual({ 'porta-1': true });
  });
});

import { describe, expect, it } from 'vitest';
import { example } from './example';
import { inferFurnitureKind, mapErpProductRow, toMeters } from './erpProducts';
import {
  buildFlorencaModelId, FLORENCA_CATEGORIES, FLORENCA_MODULES, inferFlorencaProduct,
  isAerialFlorencaModel, parseFlorencaModelId,
} from './florencaCatalog';
import {
  applyVrLook, buildVrWallColliders, clampEyeHeight, computeVrSpawn, findVrDoorTarget, stepVrPosition,
  VR_MAX_PITCH, VR_SPRINT_SPEED, VR_WALK_SPEED,
} from './vrNavigation';
import { FLOOR_MATERIALS, FLOOR_TOPICS, WALL_MATERIALS, WALL_TOPICS } from './materials';
import {
  getLocalFurnitureModel, LOCAL_FURNITURE_CATEGORIES, LOCAL_FURNITURE_MODELS,
  parseLocalFurniturePath, resolveLocalFurnitureUrl,
} from './localFurnitureCatalog';
import {
  computeExternalModelFit, EXTERNAL_FURNITURE_MODELS, EXTERNAL_MODEL_CATEGORIES,
  getExternalModel, parsePolyHavenAssetId, resolvePolyHavenUrl,
} from './polyHavenCatalog';
import {
  applySurfaceMaterial, area, attach, bounds, createItem, DEFAULT_ITEM_SNAP, duplicateShape, edges,
  furniture, furnitureCategories, furnitureKinds, HEIGHT, isShapeLocked, isStructuralKind,
  isWallVisible, kinds, locateOpenings, planSchema, removeShape, replaceShape, snapItemPosition,
  WALL, wallInwardNormal, wallPieces, wallSegments, wallTargetMaterialId,
  type Opening, type Room, type Shape,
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
    expect(WALL).toBe(0.15);
    expect(HEIGHT).toBe(2.4);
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

  it('controla a visibilidade das paredes conforme o modo escolhido e a posição da câmera', () => {
    const rooms = [room, neighbor];
    const north = wallInwardNormal({ x: -WALL / 2, y: 0, angle: 0, length: 10 + WALL }, rooms);
    const south = wallInwardNormal({ x: -WALL / 2, y: 4, angle: 0, length: 10 + WALL }, rooms);
    const west = wallInwardNormal({ x: 0, y: -WALL / 2, angle: Math.PI / 2, length: 4 + WALL }, rooms);
    const east = wallInwardNormal({ x: 10, y: -WALL / 2, angle: Math.PI / 2, length: 4 + WALL }, rooms);
    const shared = wallInwardNormal({ x: 5, y: 0, angle: Math.PI / 2, length: 4 }, rooms);
    const cornerStub = wallInwardNormal({ x: 5 - 0.075, y: 0, angle: 0, length: 0.15 }, [room]);
    expect(north!.x).toBeCloseTo(0);
    expect(north!.y).toBeCloseTo(1);
    expect(south!.x).toBeCloseTo(0);
    expect(south!.y).toBeCloseTo(-1);
    expect(west!.x).toBeCloseTo(1);
    expect(west!.y).toBeCloseTo(0);
    expect(east!.x).toBeCloseTo(-1);
    expect(east!.y).toBeCloseTo(0);
    expect(shared).toBeNull();
    expect(cornerStub!.x).toBeCloseTo(0);
    expect(cornerStub!.y).toBeCloseTo(1);

    const southeast = { x: 0.35, y: 0.94 };
    expect(isWallVisible('none', north, southeast)).toBe(false);
    expect(isWallVisible('none', shared, southeast)).toBe(false);
    expect(isWallVisible('all', south, southeast)).toBe(true);
    expect(isWallVisible('facing', north, southeast)).toBe(true);
    expect(isWallVisible('facing', west, southeast)).toBe(true);
    expect(isWallVisible('facing', south, southeast)).toBe(false);
    expect(isWallVisible('facing', east, southeast)).toBe(false);
    expect(isWallVisible('facing', shared, southeast)).toBe(true);

    const straightSouth = { x: 0, y: 10 };
    expect(isWallVisible('facing', north, straightSouth)).toBe(true);
    expect(isWallVisible('facing', west, straightSouth)).toBe(true);
    expect(isWallVisible('facing', east, straightSouth)).toBe(true);
    expect(isWallVisible('facing', south, straightSouth)).toBe(false);
  });

  it('oferece mais de 50 materiais para piso e parede agrupados por tópicos e aplica por superfície/escopo', () => {
    expect(FLOOR_MATERIALS.length).toBeGreaterThan(50);
    expect(WALL_MATERIALS.length).toBeGreaterThan(50);
    expect(new Set(FLOOR_MATERIALS.map(m => m.id)).size).toBe(FLOOR_MATERIALS.length);
    expect(new Set(WALL_MATERIALS.map(m => m.id)).size).toBe(WALL_MATERIALS.length);
    expect(FLOOR_TOPICS.length).toBeGreaterThanOrEqual(5);
    expect(WALL_TOPICS.length).toBeGreaterThanOrEqual(5);

    const freeWall: Shape = { id: 'w1', type: 'wall', x: 0, y: 6, x2: 4, y2: 6 };
    const base: Shape[] = [room, neighbor, freeWall];

    const floorSingle = applySurfaceMaterial(base, { kind: 'floor', roomId: room.id }, 'piso-marmore-carrara', 'single');
    expect((floorSingle[0] as Room).floorMaterial).toBe('piso-marmore-carrara');
    expect((floorSingle[1] as Room).floorMaterial).toBeUndefined();

    const floorAll = applySurfaceMaterial(base, { kind: 'floor', roomId: room.id }, 'piso-cimento-claro', 'all');
    expect((floorAll[0] as Room).floorMaterial).toBe('piso-cimento-claro');
    expect((floorAll[1] as Room).floorMaterial).toBe('piso-cimento-claro');

    const wallSingle = applySurfaceMaterial(base, { kind: 'wall', shapeId: room.id, side: 1 }, 'parede-tijolinho-ingles', 'single');
    expect(wallTargetMaterialId(wallSingle, { shapeId: room.id, side: 1 })).toBe('parede-tijolinho-ingles');
    expect(wallTargetMaterialId(wallSingle, { shapeId: room.id, side: 0 })).toBeUndefined();
    expect(wallTargetMaterialId(wallSingle, { shapeId: neighbor.id, side: 3 })).toBeUndefined();

    const wallAll = applySurfaceMaterial(wallSingle, { kind: 'wall', shapeId: room.id, side: 1 }, 'parede-azul-petroleo', 'all');
    expect(wallTargetMaterialId(wallAll, { shapeId: neighbor.id, side: 2 })).toBe('parede-azul-petroleo');
    expect(wallTargetMaterialId(wallAll, { shapeId: 'w1', side: 0 })).toBe('parede-azul-petroleo');
    expect(valid(wallAll)).toBe(true);

    const segs = wallSegments([room, neighbor], edges([room, neighbor]), []);
    const northSegs = segs.filter(s => Math.abs(s.y) < 0.01 && Math.abs(s.angle) < 0.01);
    expect(northSegs).toHaveLength(2);
    expect(northSegs.map(s => s.posTarget?.shapeId).sort()).toEqual(['a', 'b']);

    const sharedSeg = segs.find(s => Math.abs(s.x - 5) < 0.01 && Math.abs(s.angle - Math.PI / 2) < 0.01)!;
    expect(sharedSeg.posTarget).toEqual({ shapeId: 'a', side: 1 });
    expect(sharedSeg.negTarget).toEqual({ shapeId: 'b', side: 3 });
  });

  it('preserva Rodrigo na planta com a estatura sem chapéu, escala uniforme e rotação', () => {
    const figure = createItem('person', { x: 1, y: 2 }, 'pessoa', 90);
    expect(figure).toMatchObject({ modelId: 'person:rodrigo-morante', h: 1.8, rotation: 90 });
    expect(furniture[figure.kind]).toEqual(['Rodrigo Morante', figure.w, figure.d, 'Pessoas']);
    const half = createItem('person', { x: 3, y: 3 }, 'escala', 0, { h: 0.9 });
    expect(half.w).toBeCloseTo(figure.w / 2);
    expect(half.d).toBeCloseTo(figure.d / 2);
    const saved = planSchema.parse({ version: 1, name: 'Pessoas', shapes: [figure] });
    expect(saved.shapes[0]).toEqual(figure);
  });

  it('cobre biblioteca expandida de móveis e converte produtos do ERP com medidas reais', () => {
    expect(furnitureKinds.length).toBe(42);
    expect(kinds.length).toBe(44);
    for (const kind of kinds) {
      if (isStructuralKind(kind)) expect(furniture[kind][3]).toBe('Estrutura');
      else expect(furnitureCategories).toContain(furniture[kind][3]);
      const item = createItem(kind, { x: 1, y: 1 }, 'id-' + kind);
      expect(valid([item])).toBe(true);
    }

    const standaloneCooktop = createItem('cooktop', { x: 2, y: 2 }, 'ck-1');
    const standaloneHood = createItem('rangeHood', { x: 2, y: 2 }, 'hd-1');
    const standaloneOven = createItem('electricOven', { x: 2, y: 2 }, 'ov-1');
    const standaloneMicro = createItem('microwave', { x: 2, y: 2 }, 'mw-1');
    const standaloneInoxSink = createItem('inoxSink', { x: 2, y: 2 }, 'sk-1');
    expect(standaloneCooktop.elevation).toBeCloseTo(0.9);
    expect(standaloneHood.elevation).toBeCloseTo(1.786);
    expect(standaloneOven.elevation).toBeCloseTo(0.912);
    expect(standaloneMicro.elevation).toBeCloseTo(1.318);
    expect(standaloneInoxSink.elevation).toBeCloseTo(0.874);
    expect(standaloneCooktop.modelId).toBeUndefined();
    expect(standaloneHood.modelId).toBeUndefined();
    expect(standaloneOven.modelId).toBeUndefined();
    expect(standaloneMicro.modelId).toBeUndefined();
    expect(standaloneInoxSink.modelId).toBeUndefined();

    expect(toMeters(240)).toBe(2.4);
    expect(toMeters('95,5')).toBe(0.955);
    expect(toMeters(undefined)).toBeUndefined();
    expect(inferFurnitureKind('Guarda-Roupa 6 Portas Casal')).toBe('wardrobe');
    expect(inferFurnitureKind('Sofá de Canto Retrátil 5 Lugares')).toBe('sofaL');
    expect(inferFurnitureKind('Cômoda Sapateira 5 Gavetas')).toBe('dresser');
    expect(inferFurnitureKind('Mesa de Jantar Redonda 4 Lugares')).toBe('roundTable');
    expect(inferFurnitureKind('Cooktop 5 Bocas Vidro Temperado')).toBe('cooktop');
    expect(inferFurnitureKind('Depurador Suggar Slim 80cm')).toBe('rangeHood');
    expect(inferFurnitureKind('Forno Elétrico Inox 50L')).toBe('electricOven');
    expect(inferFurnitureKind('Micro-ondas Preto Espelhado 30L')).toBe('microwave');
    expect(inferFurnitureKind('Pia Inox 1,20m Cuba Central')).toBe('inoxSink');

    const mapped = mapErpProductRow({
      id: 'prod-1',
      name: 'Guarda-Roupa Verona 6 Portas',
      code: 'GR-001',
      width: 240,
      depth: 58,
      height: 230,
      category_details: { name: 'Guarda-Roupas' },
    });
    expect(mapped).toMatchObject({
      kind: 'wardrobe',
      w: 2.4,
      d: 0.58,
      h: 2.3,
      hasRealMeasures: true,
      code: 'GR-001',
    });

    const erpItem = createItem(mapped.kind, { x: 2, y: 2 }, 'erp-1', 0, mapped);
    expect(valid([erpItem])).toBe(true);
  });

  it('aplica encaixe magnético ligado (padrão: paredes e objetos) e desligado (movimento livre)', () => {
    expect(DEFAULT_ITEM_SNAP).toBe('all');
    const bed = createItem('bed', { x: 2.5, y: 1.5 }, 'bed-1'); // w=1.65, d=2.1
    const nightstand = createItem('nightstand', { x: 0.42, y: 0.38 }, 'ns-1'); // w=0.5, d=0.42 -> halfW=0.25, halfD=0.21
    const shapes: Shape[] = [room, bed];

    // Padrão (Ligado): encosta rente à face interna das paredes Norte (y=0+WALL/2) e Oeste (x=0+WALL/2)
    const wallSnap = snapItemPosition(shapes, nightstand);
    expect(wallSnap.x).toBeCloseTo(WALL / 2 + 0.25);
    expect(wallSnap.y).toBeCloseTo(WALL / 2 + 0.21);
    expect(wallSnap.guides).toEqual({ x: WALL / 2, y: WALL / 2 });

    // Ligado também gruda lateralmente rente a outros móveis/objetos sem sobrepor (inclusive projetos legados com 'walls')
    const nearBed = { ...nightstand, x: 2.5 + 1.65 / 2 + 0.25 + 0.12, y: 1.5 };
    const defaultSnap = snapItemPosition(shapes, nearBed);
    expect(defaultSnap.x).toBeCloseTo(2.5 + 1.65 / 2 + 0.25);
    expect(defaultSnap.y).toBeCloseTo(1.5);
    expect(defaultSnap.guides.x).toBeCloseTo(2.5 + 1.65 / 2);

    const legacyWallsSnap = snapItemPosition(shapes, nearBed, 'walls');
    expect(legacyWallsSnap.x).toBeCloseTo(2.5 + 1.65 / 2 + 0.25);

    // Em 'off' (Desligado), mantém movimento livre (sem puxar para parede ou móvel)
    const free = snapItemPosition(shapes, { ...nightstand, x: 0.423, y: 0.384 }, 'off');
    expect(free).toEqual({ x: 0.42, y: 0.38, guides: {} });
    expect(valid([room, { ...nightstand, snap: 'all' }])).toBe(true);
    expect(valid([room, { ...nightstand, snap: 'off' }])).toBe(true);
  });

  it('duplica móveis, paredes e ambientes sem gerar sobreposição inválida', () => {
    const sofa = createItem('sofa', { x: 2, y: 2 }, 'sofa-1', 90, { label: 'Sofá Retrátil' });
    const sofaCopy = duplicateShape([room, sofa], 'sofa-1', 'sofa-2');
    expect(sofaCopy).toMatchObject({ id: 'sofa-2', x: 2.4, y: 2.4, rotation: 90, label: 'Sofá Retrátil' });

    const roomCopy = duplicateShape([room, neighbor], room.id, 'room-copy');
    expect(roomCopy?.type).toBe('room');
    expect(valid([room, neighbor, roomCopy!])).toBe(true);

    expect(duplicateShape([room, door], door.id, 'door-copy')).toBeNull();
  });

  it('valida os 84 modelos 3D CC0 do Poly Haven, mapeamento de texturas e normalização de escala', () => {
    expect(EXTERNAL_FURNITURE_MODELS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(EXTERNAL_FURNITURE_MODELS.map(m => m.modelId)).size).toBe(EXTERNAL_FURNITURE_MODELS.length);
    for (const model of EXTERNAL_FURNITURE_MODELS) {
      expect(EXTERNAL_MODEL_CATEGORIES).toContain(model.category);
      expect(parsePolyHavenAssetId(model.modelId)).toBe(model.assetId);
      const item = createItem(model.kind, { x: 2, y: 2 }, 'ext-' + model.assetId, 0, model);
      expect(valid([item])).toBe(true);
    }

    const sofa = getExternalModel('polyhaven:sofa_02')!;
    expect(sofa.name).toBe('Sofá Moderno 2 Lugares');
    expect(parsePolyHavenAssetId('polyhaven:../invalido')).toBeNull();

    const gltfUrl = 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/sofa_02/sofa_02_1k.gltf';
    const resolvedTex = resolvePolyHavenUrl(
      'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/sofa_02/textures/sofa_02_diff_1k.jpg',
      gltfUrl,
      { 'textures/sofa_02_diff_1k.jpg': { url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/sofa_02/sofa_02_diff_1k.jpg' } },
    );
    expect(resolvedTex).toBe('https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/sofa_02/sofa_02_diff_1k.jpg');

    const fit = computeExternalModelFit({ x: 0, y: -0.3, z: -1 }, { x: 2, y: 0.7, z: 0 }, { w: 1.8, d: 0.9, h: 0.8 })!;
    expect(fit.scale[0]).toBeCloseTo(0.9);
    expect(fit.scale[1]).toBeCloseTo(0.8);
    expect(fit.scale[2]).toBeCloseTo(0.9);
    // Base apoiada em y=0 e centro alinhado em x=0, z=0
    expect(-0.3 * fit.scale[1] + fit.position[1]).toBeCloseTo(0);
    expect(1 * fit.scale[0] + fit.position[0]).toBeCloseTo(0);
    expect(-0.5 * fit.scale[2] + fit.position[2]).toBeCloseTo(0);
  });

  it('suporta Pilar, Escada, Anotações, propriedades avançadas e bloqueios por elemento ou camada', () => {
    const pillar = createItem('pillar', { x: 1, y: 1 }, 'pil-1', 0, { h: 2.8 });
    const stairs = createItem('stairs', { x: 3, y: 2 }, 'esc-1', 0, { h: 2.8 });
    const customRoom: Room = { ...room, ceilingHeight: 2.8 };
    const customWall: Shape = { id: 'w-esp', type: 'wall', x: 0, y: 6, x2: 3, y2: 6, thickness: 0.2, height: 2.8 };
    const customWindow: Opening = {
      type: 'opening', kind: 'window', id: 'win-1', host: customRoom.id,
      side: 0, offset: 2.5, w: 1.5, flip: false, h: 1.1, sill: 1.0,
    };
    const note: Shape = { id: 'n-1', type: 'note', x: 2, y: 2, text: 'Ponto elétrico 220V', color: '#2563eb' };
    const guide: Shape = { id: 'g-1', type: 'guide', x: 0, y: 0, x2: 2.5, y2: 0, label: 'Circulação', color: '#059669' };

    expect(valid([customRoom, customWall, customWindow, pillar, stairs, note, guide])).toBe(true);
    expect(duplicateShape([note], 'n-1', 'n-2')).toMatchObject({ id: 'n-2', text: 'Ponto elétrico 220V', x: 2.4, y: 2.4 });
    expect(duplicateShape([guide], 'g-1', 'g-2')).toMatchObject({ id: 'g-2', x: 0.4, x2: 2.9 });

    expect(isShapeLocked(customRoom, { structure: true, items: false, annotations: false })).toBe(true);
    expect(isShapeLocked(pillar, { structure: true, items: false, annotations: false })).toBe(true);
    expect(isShapeLocked(note, { structure: false, items: false, annotations: true })).toBe(true);
    expect(isShapeLocked({ ...note, locked: true }, { structure: false, items: false, annotations: false })).toBe(true);
  });

  it('valida o catálogo local de 135 móveis GLB CC0 (Kenney + Quaternius) e URLs dev/prod', () => {
    expect(LOCAL_FURNITURE_MODELS).toHaveLength(135);
    expect(new Set(LOCAL_FURNITURE_MODELS.map(m => m.modelId)).size).toBe(135);
    for (const model of LOCAL_FURNITURE_MODELS) {
      expect(LOCAL_FURNITURE_CATEGORIES).toContain(model.category);
      expect(parseLocalFurniturePath(model.modelId)).toBe(`${model.pack}/${model.file}.glb`);
      const item = createItem(model.kind, { x: 2, y: 2 }, 'loc-' + model.pack + '-' + model.file, 0, model);
      expect(valid([item])).toBe(true);
    }

    expect(getLocalFurnitureModel('local:kenney/loungeSofa')?.name).toBe('Sofá Lounge 3 Lugares');
    expect(resolveLocalFurnitureUrl('local:kenney/loungeSofa', '/')).toBe('/models/furniture/kenney/loungeSofa.glb');
    expect(resolveLocalFurnitureUrl('local:quaternius/Couch_L', '/erp/')).toBe('/erp/models/furniture/quaternius/Couch_L.glb');
    expect(resolveLocalFurnitureUrl('local:kenney/../hack', '/')).toBeNull();
  });

  it('valida os 14 módulos procedurais da Cozinha Florença (Móveis Sul), acabamentos e vínculo automático com ERP', () => {
    expect(FLORENCA_MODULES).toHaveLength(14);
    expect(new Set(FLORENCA_MODULES.map(m => m.moduleId)).size).toBe(14);

    for (const mod of FLORENCA_MODULES) {
      expect(FLORENCA_CATEGORIES).toContain(mod.category);
      for (const finish of ['canary', 'angelin'] as const) {
        const modelId = buildFlorencaModelId(mod.moduleId, finish);
        const parsed = parseFlorencaModelId(modelId);
        expect(parsed).not.toBeNull();
        expect(parsed?.finish).toBe(finish);
        expect(parsed?.moduleId).toBe(mod.moduleId);
        expect(isAerialFlorencaModel(modelId)).toBe(Boolean(mod.aerial));
        const item = createItem(mod.kind, { x: 2, y: 2 }, `fl-${mod.moduleId}-${finish}`, 0, {
          w: mod.w, d: mod.d, h: mod.h, label: mod.name, modelId,
        });
        expect(valid([item])).toBe(true);
      }
    }

    expect(parseFlorencaModelId('florenca:inexistente:canary')).toBeNull();
    expect(parseFlorencaModelId('local:kenney/loungeSofa')).toBeNull();

    // Reconhecimento automático de produtos reais cadastrados no ERP
    expect(inferFlorencaProduct('Torre Quente Florença 70cm Angelin', '000215')).toMatchObject({
      finish: 'angelin',
      modelId: 'florenca:torre-quente-70:angelin',
    });

    // Corrige inversão de altura/profundidade no cadastro do Aéreo 80cm (000305)
    const aereo80 = mapErpProductRow({
      id: '305',
      name: 'Armário Aéreo 80cm 2 Portas Florença Móveis Sul',
      code: '000305',
      width: 80,
      height: 32,
      depth: 61,
    });
    expect(aereo80).toMatchObject({
      modelId: 'florenca:aereo-80:canary',
      w: 0.8,
      d: 0.32,
      h: 0.61,
      hasRealMeasures: true,
    });

    // Aplica medidas oficiais nos módulos de canto oblíquo cadastrados sem medidas no ERP
    const balcaoCanto = mapErpProductRow({
      id: '4055',
      name: 'Balcão Florença Canto Oblíquo',
      code: '004055',
      width: 0,
      height: 0,
      depth: 0,
    });
    expect(balcaoCanto).toMatchObject({
      modelId: 'florenca:balcao-canto:canary',
      w: 0.8,
      d: 0.8,
      h: 0.9,
      hasRealMeasures: true,
    });

    // Composição em L (3,55 × 3,10 m)
    expect(FLORENCA_CATEGORIES).toContain('Composição');
    expect(inferFlorencaProduct('Composição Florença L 3,55×3,10m')).toMatchObject({
      modelId: 'florenca:cozinha-12p-l:canary',
      module: expect.objectContaining({ w: 3.55, d: 3.1, h: 2.2, category: 'Composição' }),
    });
    expect(inferFlorencaProduct('Aéreo Suggar 80cm Florença Angelin')).toMatchObject({
      modelId: 'florenca:aereo-basculante-80:angelin',
    });
    expect(inferFlorencaProduct('Balcão 2 Portas 80cm Florença', '000216')).toMatchObject({
      modelId: 'florenca:balcao-cooktop-80:canary',
      module: expect.objectContaining({ kind: 'cabinet', w: 0.8, d: 0.53, h: 0.9 }),
    });
  });

  it('calcula movimentação FPS (WASD/mouse), altura dos olhos, colisão em paredes e passagem livre em portas', () => {
    expect(clampEyeHeight(0.3)).toBe(0.8);
    expect(clampEyeHeight(3.1)).toBe(2.2);
    expect(clampEyeHeight(1.72)).toBe(1.72);

    // Giro de câmera FPS com limite de pitch (não vira de ponta-cabeça)
    const look = applyVrLook(0, 0, 100, -5000);
    expect(look.yaw).toBeLessThan(0);
    expect(look.pitch).toBeCloseTo(VR_MAX_PITCH);

    // Caminhada normal e diagonal normalizada (não excede velocidade máxima)
    const idle = { forward: false, backward: false, left: false, right: false, sprint: false };
    const fwd = stepVrPosition({ x: 2, y: 2 }, 0, { ...idle, forward: true }, 0.1, [], false);
    expect(fwd.x).toBeCloseTo(2);
    expect(fwd.y).toBeCloseTo(2 - VR_WALK_SPEED * 0.1);

    const diag = stepVrPosition({ x: 2, y: 2 }, 0, { ...idle, forward: true, right: true }, 0.1, [], false);
    expect(Math.hypot(diag.x - 2, diag.y - 2)).toBeCloseTo(VR_WALK_SPEED * 0.1);

    const sprint = stepVrPosition({ x: 2, y: 2 }, 0, { ...idle, forward: true, sprint: true }, 0.1, [], false);
    expect(Math.abs(sprint.y - 2)).toBeCloseTo(VR_SPRINT_SPEED * 0.1);

    // Colisão: parede sólida barra, mas vão de porta (x=5, y=1.5, w=0.9) permite passagem!
    const colliders = buildVrWallColliders([room, neighbor, door]);
    // Tentando atravessar parede fechada em y=3.2 (longe da porta em y=1.5)
    const blocked = stepVrPosition({ x: 4.65, y: 3.2 }, 0, { ...idle, right: true }, 0.1, colliders, true);
    expect(blocked.x).toBeCloseTo(4.65);

    // Passando pelo vão da porta em y=1.5
    const throughDoor = stepVrPosition({ x: 4.65, y: 1.5 }, 0, { ...idle, right: true }, 0.1, colliders, true);
    expect(throughDoor.x).toBeGreaterThan(4.8);

    // Com colisão desligada, atravessa mesmo a parede fechada
    const ghost = stepVrPosition({ x: 4.65, y: 3.2 }, 0, { ...idle, right: true }, 0.1, colliders, false);
    expect(ghost.x).toBeGreaterThan(4.8);

    // Spawn nasce dentro do ambiente escolhido e evita o móvel no centro
    const centerSofa = createItem('sofa', { x: 2.5, y: 2 }, 'sofa-center');
    const spawn = computeVrSpawn([room, centerSofa], room.id);
    expect(spawn.x).toBeGreaterThan(room.x);
    expect(spawn.x).toBeLessThan(room.x + room.w);
    expect(spawn.y).toBeGreaterThan(room.y);
    expect(spawn.y).toBeLessThan(room.y + room.d);
  });

  it('detecta móvel Florença ou porta próxima e mirada no RV para o tooltip da tecla F', () => {
    const balcao: Shape = {
      ...createItem('cabinet', { x: 2, y: 0.45 }, 'balcao-1'),
      w: 1.2,
      d: 0.53,
      h: 0.9,
      elevation: 0,
      modelId: buildFlorencaModelId('balcao-pia-120', 'canary'),
      label: 'Balcão Pia 1,20m',
    };
    const aereo: Shape = {
      ...createItem('cabinet', { x: 2, y: 0.34 }, 'aereo-1'),
      w: 1.2,
      d: 0.32,
      h: 0.61,
      elevation: 1.59,
      modelId: buildFlorencaModelId('aereo-120', 'canary'),
      label: 'Aéreo 1,20m',
    };
    const sofa = createItem('sofa', { x: 3.5, y: 0.8 }, 'sofa-1');
    const scene: Shape[] = [room, neighbor, door, balcao, aereo, sofa];

    // Próximo (1,4 m na frente) olhando reto/levemente para baixo -> seleciona o balcão
    expect(findVrDoorTarget({ x: 2, y: 1.85 }, 0, -0.5, 1.65, scene)).toMatchObject({
      id: 'balcao-1',
      kind: 'furniture',
      label: 'Balcão Pia 1,20m',
    });

    // Olhando para cima no mesmo ponto -> seleciona o aéreo acima do balcão
    expect(findVrDoorTarget({ x: 2, y: 1.85 }, 0, 0.22, 1.65, scene)).toMatchObject({
      id: 'aereo-1',
      kind: 'furniture',
      label: 'Aéreo 1,20m',
    });

    // Perto do móvel, mas olhando para o chão / vão entre móveis (mira fora do alvo) -> sem tooltip
    expect(findVrDoorTarget({ x: 2, y: 1.85 }, 0, -0.05, 1.65, scene)).toBeNull();
    expect(findVrDoorTarget({ x: 2, y: 1.85 }, 0.55, -0.5, 1.65, scene)).toBeNull();

    // Olhando para o lado oposto (costas para o móvel) -> sem tooltip
    expect(findVrDoorTarget({ x: 2, y: 1.85 }, Math.PI, 0, 1.65, scene)).toBeNull();

    // Longe demais (> 2,0 m) -> sem tooltip
    expect(findVrDoorTarget({ x: 2, y: 3.6 }, 0, -0.2, 1.65, scene)).toBeNull();

    // Móvel comum sem portas articuláveis -> sem tooltip
    expect(findVrDoorTarget({ x: 3.5, y: 1.9 }, 0, -0.4, 1.65, [room, sofa])).toBeNull();

    // Porta arquitetônica próxima (x=5, y=1.5), jogador em x=3.9 olhando para +X (yaw = -PI/2)
    expect(findVrDoorTarget({ x: 3.9, y: 1.5 }, -Math.PI / 2, 0, 1.65, scene)).toMatchObject({
      id: door.id,
      kind: 'door',
      label: expect.stringMatching(/^Porta · /),
    });

    // Camada de móveis oculta ignora móveis Florença, mas mantém portas arquitetônicas
    expect(findVrDoorTarget({ x: 2, y: 1.85 }, 0, -0.5, 1.65, scene, { includeFurniture: false })).toBeNull();
    expect(findVrDoorTarget({ x: 3.9, y: 1.5 }, -Math.PI / 2, 0, 1.65, scene, { includeFurniture: false })).toMatchObject({
      id: door.id,
      kind: 'door',
    });

    // Móvel atrás da parede fechada entre os ambientes (x=5, y=3.2) -> bloqueado pela parede
    const behindWall: Shape = {
      ...balcao,
      id: 'balcao-vizinho',
      x: 5.55,
      y: 3.2,
      rotation: 90,
    };
    expect(findVrDoorTarget({ x: 4.3, y: 3.2 }, -Math.PI / 2, -0.35, 1.65, [room, neighbor, door, behindWall])).toBeNull();
  });
});

import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import {
  buildFlorencaModelId, expandFlorencaComposition, FLORENCA_FINISHES, FLORENCA_MODULES, parseFlorencaModelId,
} from './florencaCatalog';
import { disposeFlorencaFinishes, florencaReflections, florencaWood } from './florencaFinishes';
import {
  buildFlorenca3D, FURNITURE_BACK_BOARD_COLOR, setFlorencaLedEnabled, setFlorencaOpenFactor,
} from './florencaModels';
import { buildModel as buildSceneModel } from './model';
import { createItem } from './plan';

function buildModel(mod: typeof FLORENCA_MODULES[number], finish: 'canary' | 'angelin') {
  const modelId = buildFlorencaModelId(mod.moduleId, finish);
  const item = createItem(mod.kind, { x: 0, y: 0 }, modelId, 0, { ...mod, modelId });
  return buildFlorenca3D(new THREE.Group(), item, parseFlorencaModelId(modelId)!);
}

function inspectFinish(mod: typeof FLORENCA_MODULES[number], finish: 'canary' | 'angelin') {
  const root = buildModel(mod, finish);
  const fronts: THREE.MeshPhysicalMaterial[] = [];
  const boardTextures = new Set<THREE.Texture>();
  const bounds = new THREE.Box3().setFromObject(root);
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const { geometry, material } = node;
    if (geometry instanceof THREE.ExtrudeGeometry && material instanceof THREE.MeshPhysicalMaterial) {
      fronts.push(material);
      expect(geometry.boundingBox!.getSize(new THREE.Vector3()).z).toBeCloseTo(0.016, 5);
    }
    if (material.map instanceof THREE.DataTexture) {
      expect(material.vertexColors).toBe(true);
      expect(geometry.getAttribute('color').count).toBe(geometry.getAttribute('position').count);
      boardTextures.add(material.map);
    }
  });
  expect(boardTextures.has(florencaWood(FLORENCA_FINISHES[finish]))).toBe(true);
  return { bounds, fronts };
}

describe('Acabamentos da cozinha Florença', () => {
  afterAll(disposeFlorencaFinishes);

  it.each(FLORENCA_MODULES)('preserva as dimensões e o tipo das frentes em $moduleId', (mod) => {
    const white = inspectFinish(mod, 'canary');
    const gray = inspectFinish(mod, 'angelin');
    expect(white.bounds.equals(gray.bounds)).toBe(true);
    expect(white.fronts.length).toBe(gray.fronts.length);
    if (mod.aerial) {
      expect(white.fronts).toHaveLength(0);
      return;
    }
    expect(white.fronts.length).toBeGreaterThan(0);
    if (mod.moduleId === 'balcao-pia-120') expect(white.fronts).toHaveLength(5);
    for (const [index, lacquer] of white.fronts.entries()) {
      const satin = gray.fronts[index];
      expect(lacquer.envMap).toBe(florencaReflections());
      expect(satin.envMap).toBe(lacquer.envMap);
      expect(lacquer.metalness).toBe(0);
      expect(satin.metalness).toBe(0);
      expect(satin.clearcoat).toBe(0);
      expect(satin.reflectivity).toBe(0);
      expect(satin.specularIntensity).toBe(0);
      expect(satin.envMapIntensity).toBe(0);
      expect(satin.roughness).toBeGreaterThanOrEqual(0.9);
      expect(FLORENCA_FINISHES.angelin.doorHex).toBe('#c4beb9');
      expect(satin.color.getHex()).toBe(0xc4beb9);
      expect(FLORENCA_FINISHES.canary.doorHex).toBe('#e4d6cb');
      expect(lacquer.color.getHex()).toBe(FLORENCA_FINISHES.canary.door);
      expect(lacquer.color.r).toBeLessThanOrEqual(1);
      expect(lacquer.color.r).toBeGreaterThan(lacquer.color.g);
      expect(lacquer.color.g).toBeGreaterThan(lacquer.color.b);
      expect(lacquer.clearcoat).toBe(1);
      expect(lacquer.clearcoatRoughness).toBeLessThanOrEqual(0.02);
      expect(lacquer.roughness).toBeLessThanOrEqual(0.06);
      expect(lacquer.reflectivity).toBe(1);
      expect(lacquer.specularIntensity).toBe(1);
      expect(lacquer.ior).toBeGreaterThan(1.5);
      expect(lacquer.envMapIntensity).toBeGreaterThanOrEqual(0.8);
      expect(lacquer.clearcoat).toBeGreaterThan(satin.clearcoat);
      expect(lacquer.clearcoatRoughness).toBeLessThan(satin.clearcoatRoughness);
      expect(lacquer.roughness).toBeLessThan(satin.roughness);
      expect(lacquer.envMapIntensity).toBeGreaterThan(satin.envMapIntensity);
    }
  });

  it('reaproveita a chapa de madeira e muda a direção do veio na basculante', () => {
    for (const finish of Object.values(FLORENCA_FINISHES)) {
      const vertical = florencaWood(finish);
      const horizontal = florencaWood(finish, true);
      expect(horizontal.source).toBe(vertical.source);
      expect(horizontal.rotation - vertical.rotation).toBeCloseTo(Math.PI / 2);
      expect(vertical.colorSpace).toBe(THREE.SRGBColorSpace);
      const leaf = buildModel(FLORENCA_MODULES.find(mod => mod.moduleId === 'aereo-basculante-80')!, finish.id);
      const face = leaf.getObjectsByProperty('type', 'Mesh').find(node =>
        node instanceof THREE.Mesh && node.geometry.parameters.height > 0.25 && node.geometry.parameters.depth === 0.016);
      expect(face instanceof THREE.Mesh && face.material.map === horizontal).toBe(true);
    }
    expect(florencaWood(FLORENCA_FINISHES.canary).source).not.toBe(florencaWood(FLORENCA_FINISHES.angelin).source);
  });

  it.each(['canary', 'angelin'] as const)('mantém um recorte por folha do aéreo %s ao abrir', finish => {
    const mod = FLORENCA_MODULES.find(entry => entry.moduleId === 'aereo-120')!;
    const root = buildModel(mod, finish);
    const leaves: THREE.Mesh<THREE.BoxGeometry>[] = [];
    root.traverse(node => {
      if (node instanceof THREE.Mesh && node.geometry instanceof THREE.BoxGeometry
        && node.geometry.parameters.depth === 0.016 && node.material.map === florencaWood(FLORENCA_FINISHES[finish])) {
        leaves.push(node);
      }
    });
    expect(leaves).toHaveLength(3);
    const cuts = () => leaves.map(({ geometry }) => {
      const uv = geometry.getAttribute('uv');
      const front = geometry.groups[4];
      return uv.getX(geometry.getIndex()?.getX(front.start) ?? front.start);
    });
    const closed = cuts();
    expect(new Set(closed).size).toBe(3);
    expect(closed[1] - closed[0]).toBeCloseTo(closed[2] - closed[1], 5);
    setFlorencaOpenFactor(root, 1);
    expect(cuts()).toEqual(closed);
  });

  it.each(['canary', 'angelin'] as const)('mantém tampos, molduras e internos sem sombras pintadas na textura (%s)', finish => {
    for (const moduleId of ['balcao-40', 'balcao-canto', 'paneleiro-vidro-50', 'torre-quente-70'] as const) {
      const mod = FLORENCA_MODULES.find(entry => entry.moduleId === moduleId)!;
      const root = buildModel(mod, finish);
      let checkedWoodMeshes = 0;
      root.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        const woodMat = materials.find(
          (mat): mat is THREE.MeshStandardMaterial =>
            mat instanceof THREE.MeshStandardMaterial && mat.map?.name === 'florenca-wood',
        );
        if (!woodMat) return;
        checkedWoodMeshes++;
        expect(woodMat.color.getHex()).toBe(0xffffff);
        const colors = node.geometry.getAttribute('color');
        expect(colors).toBeDefined();
        for (let i = 0; i < colors.count; i++) {
          expect(colors.getX(i)).toBe(1);
          expect(colors.getY(i)).toBe(1);
          expect(colors.getZ(i)).toBe(1);
        }
      });
      expect(checkedWoodMeshes).toBeGreaterThan(0);
    }
  });

  it.each(['canary', 'angelin'] as const)('orienta os veios e preserva a escala nas bordas do paneleiro %s', finish => {
    const mod = FLORENCA_MODULES.find(entry => entry.moduleId === 'paneleiro-vidro-50')!;
    const horizontal = florencaWood(FLORENCA_FINISHES[finish], true);
    const vertical = florencaWood(FLORENCA_FINISHES[finish]);
    let railCount = 0;
    let shelfCount = 0;
    let revealCount = 0;
    buildModel(mod, finish).traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const { geometry, material } = node;
      if (material.map !== horizontal && material.map !== vertical) return;
      geometry.computeBoundingBox();
      const size = geometry.boundingBox.getSize(new THREE.Vector3());
      if (geometry instanceof THREE.ExtrudeGeometry) {
        railCount++;
        expect(material.map.uuid).toBe((size.x > size.y ? horizontal : vertical).uuid);
        expect(size.z).toBeCloseTo(0.018, 5);
        const shape = geometry.parameters.shapes as THREE.Shape;
        const points = shape.getPoints();
        const cuts = points.filter((point, index) => {
          const end = points[(index + 1) % points.length];
          return Math.abs(point.x - end.x) > 0.001 && Math.abs(point.y - end.y) > 0.001;
        });
        expect(cuts).toHaveLength(2);
      }
      if (!(geometry instanceof THREE.BoxGeometry)) return;
      if (geometry.parameters.height === 0.016) {
        shelfCount++;
        expect(material.map.uuid).toBe(horizontal.uuid);
        const uv = geometry.getAttribute('uv');
        const front = geometry.groups[4];
        const index = geometry.getIndex()!;
        const v = Array.from({ length: front.count }, (_, i) => uv.getY(index.getX(front.start + i)));
        expect(Math.max(...v) - Math.min(...v)).toBeCloseTo(0.016, 5);
      }
      if (geometry.parameters.depth === 0.014 && node.position.z > 0) {
        revealCount++;
        expect(material.map.uuid).toBe(horizontal.uuid);
        expect(material.color.getHex()).toBe(0xffffff);
        expect(material.roughness).toBe(0.51);
        const face = node.position.z + size.z / 2;
        expect(face).toBeGreaterThan(mod.d / 2 - 0.020);
        expect(face).toBeLessThan(mod.d / 2 - 0.017);
      }
    });
    expect(railCount).toBe(4);
    expect(shelfCount).toBe(2);
    expect(revealCount).toBe(1);
  });

  it.each(['canary', 'angelin'] as const)('mantém os vãos das gavetas e portas no tom normal da madeira no balcão pia %s', finish => {
    const mod = FLORENCA_MODULES.find(entry => entry.moduleId === 'balcao-pia-120')!;
    const horizontal = florencaWood(FLORENCA_FINISHES[finish], true);
    const reveals: THREE.MeshStandardMaterial[] = [];
    buildModel(mod, finish).traverse(node => {
      if (!(node instanceof THREE.Mesh) || !(node.geometry instanceof THREE.BoxGeometry)) return;
      const mat = node.material;
      if (mat instanceof THREE.MeshStandardMaterial && node.geometry.parameters.depth === 0.014 && node.position.z > 0.2) {
        expect(mat.map?.uuid).toBe(horizontal.uuid);
        reveals.push(mat);
      }
    });
    expect(reveals).toHaveLength(3);
    for (const mat of reveals) {
      expect(mat.color.getHex()).toBe(0xffffff);
      expect(mat.roughness).toBe(0.51);
    }
  });

  it('reaproveita e libera a iluminação HDR e os mapas de madeira ao fechar o 3D', () => {
    const panorama = florencaReflections();
    expect(panorama.mapping).toBe(THREE.EquirectangularReflectionMapping);
    expect(panorama.type).toBe(THREE.HalfFloatType);
    expect(panorama.image.data.some(channel => channel > THREE.DataUtils.toHalfFloat(1))).toBe(true);
    const textures = [panorama, florencaWood(FLORENCA_FINISHES.canary), florencaWood(FLORENCA_FINISHES.angelin, true)];
    const released = new Set<THREE.Texture>();
    for (const texture of textures) texture.addEventListener('dispose', () => released.add(texture));
    disposeFlorencaFinishes();
    expect(released.size).toBe(textures.length);
    expect(florencaReflections()).not.toBe(panorama);
  });

  it('registra portas e gavetas articuladas e anima abrir e fechar suavemente', () => {
    const pia = buildModel(FLORENCA_MODULES.find(m => m.moduleId === 'balcao-pia-120')!, 'canary');
    const piaArts = pia.userData.florencaArticulations as Array<{ target: THREE.Object3D; kind: string }>;
    expect(piaArts.filter(a => a.kind === 'hinge-y')).toHaveLength(2);
    expect(piaArts.filter(a => a.kind === 'slide-z')).toHaveLength(3);

    setFlorencaOpenFactor(pia, 1);
    expect(piaArts.filter(a => a.kind === 'hinge-y').every(a => Math.abs(a.target.rotation.y) > 1.5)).toBe(true);
    expect(piaArts.filter(a => a.kind === 'slide-z').every(a => a.target.position.z > 0.3)).toBe(true);

    setFlorencaOpenFactor(pia, 0);
    expect(piaArts.filter(a => a.kind === 'hinge-y').every(a => a.target.rotation.y === 0)).toBe(true);
    expect(piaArts.filter(a => a.kind === 'slide-z').every(a => a.target.position.z === 0)).toBe(true);

    const basculante = buildModel(FLORENCA_MODULES.find(m => m.moduleId === 'aereo-basculante-80')!, 'angelin');
    const bascArts = basculante.userData.florencaArticulations as Array<{ target: THREE.Object3D; kind: string }>;
    expect(bascArts).toHaveLength(1);
    expect(bascArts[0].kind).toBe('hinge-x');
    setFlorencaOpenFactor(basculante, 1);
    expect(bascArts[0].target.rotation.x).toBeLessThan(-1.2);

    const cantoAereo = buildModel(FLORENCA_MODULES.find(m => m.moduleId === 'aereo-canto')!, 'canary');
    const cantoArts = cantoAereo.userData.florencaArticulations as Array<{ target: THREE.Object3D; kind: string }>;
    expect(cantoArts).toHaveLength(2);

    const fullL = buildModel(FLORENCA_MODULES.find(m => m.moduleId === 'cozinha-12p-l')!, 'angelin');
    const fullLArts = fullL.userData.florencaArticulations as Array<{ target: THREE.Object3D; kind: string }>;
    expect(fullLArts.filter(a => a.kind === 'slide-z')).toHaveLength(3);
    expect(fullLArts.filter(a => a.kind === 'hinge-x')).toHaveLength(1);
    expect(fullLArts.filter(a => a.kind === 'hinge-y').length).toBeGreaterThanOrEqual(20);
  });

  it('separa Pia Inox, Forno, Micro-ondas, Cooktop e Suggar no catálogo geral e expande Composições em objetos independentes', () => {
    const balcao80 = buildModel(FLORENCA_MODULES.find(m => m.moduleId === 'balcao-cooktop-80')!, 'canary');
    let balcaoCooktopSurfaces = 0;
    balcao80.traverse(node => {
      if (node instanceof THREE.Mesh && node.userData.cooktopSurface) balcaoCooktopSurfaces++;
    });
    expect(balcaoCooktopSurfaces).toBe(0);

    // Balcão Pia 1,20 m individual NÃO embute Pia Inox; Torre Quente 70 cm individual NÃO embute forno nem micro-ondas.
    const balcaoPia = buildModel(FLORENCA_MODULES.find(m => m.moduleId === 'balcao-pia-120')!, 'canary');
    let hasEmbeddedSink = false;
    balcaoPia.traverse(node => {
      if (node.userData.inoxSinkTop) hasEmbeddedSink = true;
    });
    expect(hasEmbeddedSink).toBe(false);
    expect(new THREE.Box3().setFromObject(balcaoPia).max.y).toBeCloseTo(0.874, 2);

    const torre = buildModel(FLORENCA_MODULES.find(m => m.moduleId === 'torre-quente-70')!, 'canary');
    let hasEmbeddedOven = false;
    let hasEmbeddedMicro = false;
    torre.traverse(node => {
      if (node.userData.electricOvenUnit) hasEmbeddedOven = true;
      if (node.userData.microwaveUnit) hasEmbeddedMicro = true;
    });
    expect(hasEmbeddedOven).toBe(false);
    expect(hasEmbeddedMicro).toBe(false);

    // Os 5 itens separados (pia inox, cooktop, depurador, forno elétrico, micro-ondas) existem no catálogo geral e renderizam nas alturas corretas.
    const sinkItem = createItem('inoxSink', { x: 2, y: 2 }, 'sink-standalone');
    const cooktopItem = createItem('cooktop', { x: 2, y: 2 }, 'ck-standalone');
    const hoodItem = createItem('rangeHood', { x: 2, y: 2 }, 'hd-standalone');
    const ovenItem = createItem('electricOven', { x: 2, y: 2 }, 'ov-standalone');
    const microItem = createItem('microwave', { x: 2, y: 2 }, 'mw-standalone');
    const built = buildSceneModel([sinkItem, cooktopItem, hoodItem, ovenItem, microItem], true, true);
    const findBoundsByFlag = (flag: string) => {
      for (const child of built.model.children) {
        let matched = false;
        child.traverse(node => {
          if (node.userData[flag]) matched = true;
        });
        if (matched) return new THREE.Box3().setFromObject(child);
      }
      return null;
    };
    expect(findBoundsByFlag('inoxSinkTop')!.max.y).toBeGreaterThan(0.9);
    expect(findBoundsByFlag('cooktopSurface')!.min.y).toBeCloseTo(0.9, 2);
    expect(findBoundsByFlag('rangeHoodBody')!.min.y).toBeCloseTo(1.78, 1);
    expect(findBoundsByFlag('electricOvenUnit')!.min.y).toBeCloseTo(0.91, 2);
    expect(findBoundsByFlag('microwaveUnit')!.min.y).toBeCloseTo(1.32, 2);

    // Composições expandem em itens separados reais (módulos Florença + pia inox + eletrodomésticos independentes).
    let seq = 1;
    const comp320 = expandFlorencaComposition('florenca:cozinha-6p-320:canary', { x: 3, y: 2 }, () => `c320-${seq++}`);
    expect(comp320).toHaveLength(11);
    expect(comp320!.filter(i => !i.modelId).map(i => i.kind).sort()).toEqual([
      'cooktop', 'electricOven', 'inoxSink', 'microwave', 'rangeHood',
    ]);
    expect(comp320!.find(i => i.modelId === 'florenca:aereo-120:canary')?.label).toContain('(Canary)');
    expect(comp320!.find(i => i.modelId === 'florenca:balcao-pia-120:canary')?.label).toContain('(Canary / Off-White)');

    seq = 1;
    const compL = expandFlorencaComposition('florenca:cozinha-12p-l:angelin', { x: 4, y: 3 }, () => `cl-${seq++}`);
    expect(compL).toHaveLength(18);
    expect(compL!.filter(i => !i.modelId).map(i => i.kind).sort()).toEqual([
      'cooktop', 'electricOven', 'inoxSink', 'microwave', 'rangeHood',
    ]);
    expect(compL!.find(i => i.modelId === 'florenca:cristaleira-65:angelin')?.label).toContain('(Angelin / Cinza)');
    expect(compL!.find(i => i.modelId === 'florenca:aereo-80:angelin')?.label).toContain('(Angelin)');
  });

  it('modela a nova Cristaleira 65cm 4 portas com perfil metálico champagne, 3 prateleiras superiores, 4 fitas LED próximas às costas e controle liga/desliga', () => {
    const mod = FLORENCA_MODULES.find(m => m.moduleId === 'cristaleira-65')!;
    const cristaleira = buildModel(mod, 'angelin');
    const arts = cristaleira.userData.florencaArticulations as Array<{ target: THREE.Object3D; kind: string }>;
    expect(arts.filter(a => a.kind === 'hinge-y')).toHaveLength(4);

    let ledStrips = 0;
    let upperShelves = 0;
    let reflectaPanes = 0;
    let pointLights = 0;
    let glowPlanes = 0;
    const ledZPositions: number[] = [];
    const ledMaterials: THREE.MeshStandardMaterial[] = [];
    const glassMaterials: THREE.MeshPhysicalMaterial[] = [];

    cristaleira.updateMatrixWorld(true);
    cristaleira.traverse(node => {
      if (node instanceof THREE.PointLight && node.userData.florencaLedLight) {
        pointLights++;
        expect(node.visible).toBe(true);
        expect(node.intensity).toBeGreaterThan(0.5);
        return;
      }
      if (!(node instanceof THREE.Mesh)) return;
      if (node.userData.florencaLed) {
        ledStrips++;
        ledZPositions.push(node.getWorldPosition(new THREE.Vector3()).z);
        if (node.material instanceof THREE.MeshStandardMaterial) ledMaterials.push(node.material);
      }
      if (node.userData.florencaLedGlow) {
        glowPlanes++;
        expect(node.visible).toBe(true);
        expect(node.userData.collisionIgnore).toBe(true);
      }
      if (node.geometry instanceof THREE.BoxGeometry && node.geometry.parameters.height === 0.016) upperShelves++;
      if (node.material instanceof THREE.MeshPhysicalMaterial && node.material.transparent && node.material.opacity < 0.6) {
        reflectaPanes++;
        glassMaterials.push(node.material);
      }
    });

    expect(ledStrips).toBe(4);
    expect(upperShelves).toBe(3);
    expect(reflectaPanes).toBe(2);
    expect(pointLights).toBe(2);
    expect(glowPlanes).toBeGreaterThanOrEqual(20);
    // Todas as 4 fitas LED ficam próximas às costas (z negativo próximo ao fundo da cristaleira).
    for (const z of ledZPositions) {
      expect(z).toBeLessThan(-0.18);
    }
    expect(ledMaterials[0].emissiveIntensity).toBeGreaterThan(2);

    // Desligar os LEDs apaga fitas, luzes reais e halos, e escurece/espelha o vidro Reflecta.
    setFlorencaLedEnabled(cristaleira, false);
    expect(ledMaterials[0].emissiveIntensity).toBe(0);
    expect(glassMaterials[0].opacity).toBeGreaterThan(0.65);
    cristaleira.traverse(node => {
      if (node instanceof THREE.PointLight && node.userData.florencaLedLight) {
        expect(node.visible).toBe(false);
        expect(node.intensity).toBe(0);
      }
      if (node.userData.florencaLedGlow) expect(node.visible).toBe(false);
    });

    // Construção já respeita item.ledOn = false salvo no projeto.
    const modelId = buildFlorencaModelId(mod.moduleId, 'canary');
    const itemOff = createItem(mod.kind, { x: 0, y: 0 }, 'crist-off', 0, { ...mod, modelId, ledOn: false });
    const builtOff = buildFlorenca3D(new THREE.Group(), itemOff, parseFlorencaModelId(modelId)!);
    builtOff.traverse(node => {
      if (node instanceof THREE.PointLight && node.userData.florencaLedLight) {
        expect(node.visible).toBe(false);
        expect(node.intensity).toBe(0);
      }
      if (node.userData.florencaLedGlow) expect(node.visible).toBe(false);
    });
  });

  it('mantém a porta inferior do Paneleiro 1 porta com a mesma altura dos demais módulos Florença (0,142..0,856 m)', () => {
    const getLowerDoorSpan = (moduleId: typeof FLORENCA_MODULES[number]['moduleId']) => {
      const mod = FLORENCA_MODULES.find(m => m.moduleId === moduleId)!;
      const root = buildModel(mod, 'canary');
      root.updateMatrixWorld(true);
      const arts = root.userData.florencaArticulations as Array<{ target: THREE.Object3D; kind: string }>;
      const lowerBoxes = arts
        .filter(a => a.kind === 'hinge-y')
        .map(a => new THREE.Box3().setFromObject(a.target))
        .filter(box => box.min.y < 0.25);
      expect(lowerBoxes.length).toBeGreaterThan(0);
      const box = lowerBoxes[0];
      return { minY: box.min.y, maxY: box.max.y, height: box.max.y - box.min.y };
    };

    const paneleiro = getLowerDoorSpan('paneleiro-vidro-50');
    const cristaleira = getLowerDoorSpan('cristaleira-65');
    const balcao40 = getLowerDoorSpan('balcao-40');
    const balcaoPia = getLowerDoorSpan('balcao-pia-120');
    const torre = getLowerDoorSpan('torre-quente-70');

    for (const ref of [cristaleira, balcao40, balcaoPia, torre]) {
      expect(paneleiro.minY).toBeCloseTo(ref.minY, 3);
      expect(paneleiro.maxY).toBeCloseTo(ref.maxY, 3);
      expect(paneleiro.height).toBeCloseTo(ref.height, 3);
    }
  });

  it('aplica forro marrom claro sólido externo de 3 mm por módulo conforme os 12 manuais da Móveis Sul e nos móveis básicos', () => {
    const expectedSheetsByModule: Record<typeof FLORENCA_MODULES[number]['moduleId'], { sheets: number; profileH: number }> = {
      'aereo-40': { sheets: 1, profileH: 0 },
      'aereo-80': { sheets: 2, profileH: 0 },
      'aereo-basculante-80': { sheets: 1, profileH: 0 },
      'aereo-120': { sheets: 3, profileH: 0 },
      'aereo-canto': { sheets: 2, profileH: 0 },
      'balcao-40': { sheets: 1, profileH: 0 },
      'balcao-cooktop-80': { sheets: 2, profileH: 1 },
      'balcao-pia-120': { sheets: 2, profileH: 1 },
      'balcao-canto': { sheets: 2, profileH: 0 },
      'paneleiro-vidro-50': { sheets: 1, profileH: 0 },
      'cristaleira-65': { sheets: 6, profileH: 1 },
      'torre-quente-70': { sheets: 5, profileH: 1 },
      // Composições preservam o forro separado de cada módulo (soma exata das chapas e Perfis H individuais).
      'cozinha-6p-320': { sheets: 1 + 2 + 3 + 2 + 1 + 5, profileH: 1 + 1 + 1 },
      'cozinha-12p-l': { sheets: 6 + 1 + 2 + 3 + 1 + 1 + 2 + 2 + 2 + 2 + 2 + 1 + 5, profileH: 1 + 1 + 1 + 1 + 1 },
    };

    for (const mod of FLORENCA_MODULES) {
      const root = buildModel(mod, 'angelin');
      root.updateMatrixWorld(true);
      const backPanels: THREE.Mesh[] = [];
      let profileHCount = 0;
      root.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        if (node.userData.furnitureBackBoard) backPanels.push(node);
        if (node.userData.furnitureProfileH) profileHCount++;
      });

      const expected = expectedSheetsByModule[mod.moduleId];
      expect(backPanels).toHaveLength(expected.sheets);
      expect(profileHCount).toBe(expected.profileH);

      for (const panel of backPanels) {
        expect(Array.isArray(panel.material)).toBe(true);
        const mats = panel.material as THREE.MeshStandardMaterial[];
        const backMat = mats[5]; // Face traseira (-Z) ou bordas (-X nos cantos)
        const hasWoodInner = mats.some(m => m.map instanceof THREE.DataTexture);
        expect(backMat).toBeInstanceOf(THREE.MeshStandardMaterial);
        expect(backMat.name).toBe('furniture-back-board');
        expect(backMat.color.getHex()).toBe(FURNITURE_BACK_BOARD_COLOR);
        expect(backMat.map).toBeNull();
        expect(backMat.roughness).toBeGreaterThanOrEqual(0.9);
        expect(backMat.metalness).toBe(0);
        // Face interna permanece com acabamento amadeirado
        expect(hasWoodInner).toBe(true);
      }

      // Nos módulos individuais retos, o forro de 3 mm fica pregado por fora em z = -d/2 cobrindo quase toda a largura.
      if (!mod.corner && mod.moduleId !== 'cozinha-6p-320' && mod.moduleId !== 'cozinha-12p-l') {
        const union = new THREE.Box3();
        for (const panel of backPanels) {
          union.union(new THREE.Box3().setFromObject(panel));
        }
        expect(union.min.z).toBeCloseTo(-mod.d / 2, 3);
        expect(union.max.z - union.min.z).toBeCloseTo(0.003, 3);
        expect(union.max.x - union.min.x).toBeGreaterThanOrEqual(mod.w - 0.01);
      }
    }

    // Móveis básicos de marcenaria/armários também recebem o forro marrom claro sólido atrás
    const basicCabinetKinds = ['wardrobe', 'bookshelf', 'cabinet', 'dresser', 'nightstand', 'sideboard', 'sink', 'desk'] as const;
    for (const kind of basicCabinetKinds) {
      const item = createItem(kind, { x: 2, y: 2 }, `basic-${kind}`);
      const built = buildSceneModel([item], true, true);
      const backMeshes: THREE.Mesh[] = [];
      built.model.traverse(node => {
        if (node instanceof THREE.Mesh && node.userData.furnitureBackBoard) backMeshes.push(node);
      });
      expect(backMeshes.length).toBeGreaterThan(0);
      const mats = Array.isArray(backMeshes[0].material) ? backMeshes[0].material : [backMeshes[0].material];
      const backMat = mats.find(
        (m): m is THREE.MeshStandardMaterial =>
          m instanceof THREE.MeshStandardMaterial && m.color.getHex() === FURNITURE_BACK_BOARD_COLOR,
      );
      expect(backMat).toBeDefined();
      expect(backMat!.map).toBeNull();
    }
  });
});

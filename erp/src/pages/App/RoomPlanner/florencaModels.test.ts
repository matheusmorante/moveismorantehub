import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { buildFlorencaModelId, FLORENCA_FINISHES, FLORENCA_MODULES, parseFlorencaModelId } from './florencaCatalog';
import { disposeFlorencaFinishes, florencaReflections, florencaWood } from './florencaFinishes';
import { buildFlorenca3D, setFlorencaLedEnabled, setFlorencaOpenFactor } from './florencaModels';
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
      expect(satin.envMapIntensity).toBe(0);
      expect(satin.roughness).toBeGreaterThanOrEqual(0.9);
      expect(FLORENCA_FINISHES.angelin.doorHex).toBe('#c4beb9');
      expect(satin.color.getHex()).toBe(0xc4beb9);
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

  it('preserva a cor da fita e compensa a luz incidente apenas no topo do tampo Angelin', () => {
    const mod = FLORENCA_MODULES.find(entry => entry.moduleId === 'balcao-40')!;
    const root = buildModel(mod, 'angelin');
    const top = root.getObjectsByProperty('type', 'Mesh').find(node =>
      node instanceof THREE.Mesh && node.geometry instanceof THREE.BoxGeometry
        && node.geometry.parameters.height === 0.026 && node.material.map === florencaWood(FLORENCA_FINISHES.angelin, true));
    expect(top).toBeInstanceOf(THREE.Mesh);
    const geometry = (top as THREE.Mesh).geometry;
    const normal = geometry.getAttribute('normal');
    const colors = geometry.getAttribute('color');
    const values = Array.from({ length: normal.count }, (_, i) => i);
    const edge = values.filter(i => normal.getZ(i) > 0.999);
    const surface = values.filter(i => normal.getY(i) > 0.999);
    expect(edge.length).toBeGreaterThan(0);
    expect(surface.length).toBeGreaterThan(0);
    expect(edge.every(i => colors.getY(i) === 1)).toBe(true);
    expect(surface.every(i => colors.getY(i) < 1 && colors.getZ(i) > 0)).toBe(true);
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
        const face = node.position.z + size.z / 2;
        expect(face).toBeGreaterThan(mod.d / 2 - 0.020);
        expect(face).toBeLessThan(mod.d / 2 - 0.017);
      }
    });
    expect(railCount).toBe(4);
    expect(shelfCount).toBe(2);
    expect(revealCount).toBe(1);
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

  it('mantém Balcão 2P 80cm Florença sem cooktop, inclui os dois pares 80cm no jogo em L e separa Cooktop/Suggar na biblioteca geral', () => {
    const balcao80 = buildModel(FLORENCA_MODULES.find(m => m.moduleId === 'balcao-cooktop-80')!, 'canary');
    let balcaoCooktopSurfaces = 0;
    balcao80.traverse(node => {
      if (node instanceof THREE.Mesh && node.userData.cooktopSurface) balcaoCooktopSurfaces++;
    });
    expect(balcaoCooktopSurfaces).toBe(0);

    const fullL = buildModel(FLORENCA_MODULES.find(m => m.moduleId === 'cozinha-12p-l')!, 'canary');
    let fullLCooktopSurfaces = 0;
    let fullLHoods = 0;
    fullL.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      if (node.userData.cooktopSurface) fullLCooktopSurfaces++;
      if (node.userData.rangeHoodBody) fullLHoods++;
    });
    expect(fullLCooktopSurfaces).toBe(1);
    expect(fullLHoods).toBe(1);

    const cooktopItem = createItem('cooktop', { x: 2, y: 2 }, 'ck-standalone');
    const hoodItem = createItem('rangeHood', { x: 2, y: 2 }, 'hd-standalone');
    const built = buildSceneModel([cooktopItem, hoodItem], true, true);
    const boxes: { yMin: number; hasCooktop: boolean; hasHood: boolean }[] = [];
    for (const child of built.model.children) {
      let hasCooktop = false;
      let hasHood = false;
      child.traverse(node => {
        if (node instanceof THREE.Mesh && node.userData.cooktopSurface) hasCooktop = true;
        if (node instanceof THREE.Mesh && node.userData.rangeHoodBody) hasHood = true;
      });
      if (hasCooktop || hasHood) {
        const box = new THREE.Box3().setFromObject(child);
        boxes.push({ yMin: box.min.y, hasCooktop, hasHood });
      }
    }
    const ckBox = boxes.find(b => b.hasCooktop);
    const hdBox = boxes.find(b => b.hasHood);
    expect(ckBox).toBeDefined();
    expect(hdBox).toBeDefined();
    expect(ckBox!.yMin).toBeCloseTo(0.9, 2);
    expect(hdBox!.yMin).toBeCloseTo(1.78, 1);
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
});

import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import {
  buildFlorencaModelId, FLORENCA_MODULES, normalizeFlorencaCompositionShape, parseFlorencaModelId,
} from './florencaCatalog';
import { disposeFlorencaFinishes } from './florencaFinishes';
import { buildFlorenca3D, setFlorencaOpenFactor, type FlorencaArticulation } from './florencaModels';
import { createItem } from './plan';

type ConvexPoly = {
  verts: THREE.Vector3[];
  axes: THREE.Vector3[];
  minY: number;
  maxY: number;
  polyXZ: THREE.Vector2[];
};

type PartInfo = {
  mesh: THREE.Mesh;
  groupIdx: number;
  label: string;
  localBox: THREE.Box3;
  isPentagon: boolean;
  localPolyXZ: THREE.Vector2[] | null;
  poly: ConvexPoly;
};

function extractUniqueXZ(geometry: THREE.ExtrudeGeometry, localBox: THREE.Box3): THREE.Vector2[] | null {
  const size = localBox.getSize(new THREE.Vector3());
  // Apenas as chapas pentagonais horizontais (base, topo, prateleira, tampo) têm X e Z grandes e altura pequena.
  // Exclui frentes chanfradas (ExtrudeGeometry rotacionada em Y) e molduras de vidro.
  if (size.y > 0.05 || size.x < 0.4 || size.z < 0.4) return null;
  const shape = geometry.parameters?.shapes;
  if (!(shape instanceof THREE.Shape)) return null;
  const pts = shape.getPoints();
  if (pts.length < 5) return null;
  // As peças pentagonais passam por rotateX(-PI/2), mapeando (sx, sy) -> (x=sx, z=-sy).
  const out: THREE.Vector2[] = [];
  for (const p of pts) {
    const v = new THREE.Vector2(p.x, -p.y);
    if (!out.some(e => e.distanceToSquared(v) < 1e-8)) out.push(v);
  }
  return out.length === 5 ? out : null;
}

function buildConvexFromBox(mesh: THREE.Mesh, localBox: THREE.Box3): ConvexPoly {
  const min = localBox.min;
  const max = localBox.max;
  const corners = [
    new THREE.Vector3(min.x, min.y, min.z),
    new THREE.Vector3(max.x, min.y, min.z),
    new THREE.Vector3(min.x, max.y, min.z),
    new THREE.Vector3(max.x, max.y, min.z),
    new THREE.Vector3(min.x, min.y, max.z),
    new THREE.Vector3(max.x, min.y, max.z),
    new THREE.Vector3(min.x, max.y, max.z),
    new THREE.Vector3(max.x, max.y, max.z),
  ].map(c => c.applyMatrix4(mesh.matrixWorld));
  const quat = new THREE.Quaternion();
  mesh.matrixWorld.decompose(new THREE.Vector3(), quat, new THREE.Vector3());
  const axes = [
    new THREE.Vector3(1, 0, 0).applyQuaternion(quat).normalize(),
    new THREE.Vector3(0, 1, 0).applyQuaternion(quat).normalize(),
    new THREE.Vector3(0, 0, 1).applyQuaternion(quat).normalize(),
  ];
  return {
    verts: corners,
    axes,
    minY: Math.min(...corners.map(c => c.y)),
    maxY: Math.max(...corners.map(c => c.y)),
    polyXZ: [],
  };
}

function buildConvexFromPentagon(mesh: THREE.Mesh, localBox: THREE.Box3, localPolyXZ: THREE.Vector2[]): ConvexPoly {
  const verts: THREE.Vector3[] = [];
  const polyXZ: THREE.Vector2[] = [];
  for (const p of localPolyXZ) {
    const low = new THREE.Vector3(p.x, localBox.min.y, p.y).applyMatrix4(mesh.matrixWorld);
    const high = new THREE.Vector3(p.x, localBox.max.y, p.y).applyMatrix4(mesh.matrixWorld);
    verts.push(low, high);
    polyXZ.push(new THREE.Vector2(low.x, low.z));
  }
  const axes: THREE.Vector3[] = [new THREE.Vector3(0, 1, 0)];
  for (let i = 0; i < polyXZ.length; i++) {
    const a = polyXZ[i];
    const b = polyXZ[(i + 1) % polyXZ.length];
    const edge = new THREE.Vector3(b.x - a.x, 0, b.y - a.y);
    if (edge.lengthSq() > 1e-8) {
      axes.push(new THREE.Vector3(-edge.z, 0, edge.x).normalize());
    }
  }
  return {
    verts,
    axes,
    minY: Math.min(...verts.map(v => v.y)),
    maxY: Math.max(...verts.map(v => v.y)),
    polyXZ,
  };
}

function projectRange(verts: THREE.Vector3[], axis: THREE.Vector3): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of verts) {
    const d = v.dot(axis);
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return [lo, hi];
}

function convexMinPenetration(a: ConvexPoly, b: ConvexPoly): number {
  const overlapY = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  if (overlapY <= 0) return 0;
  let minOverlap = overlapY;
  const tests: THREE.Vector3[] = [...a.axes, ...b.axes];
  for (const aa of a.axes) {
    for (const bb of b.axes) {
      const c = aa.clone().cross(bb);
      if (c.lengthSq() > 1e-6) tests.push(c.normalize());
    }
  }
  for (const axis of tests) {
    const [a0, a1] = projectRange(a.verts, axis);
    const [b0, b1] = projectRange(b.verts, axis);
    const overlap = Math.min(a1, b1) - Math.max(a0, b0);
    if (overlap <= 0) return 0;
    if (overlap < minOverlap) minOverlap = overlap;
  }
  return minOverlap;
}

function describeMesh(mesh: THREE.Mesh): string {
  const geo = mesh.geometry;
  geo.computeBoundingBox();
  const sz = geo.boundingBox!.getSize(new THREE.Vector3());
  const c = mesh.getWorldPosition(new THREE.Vector3());
  return `${geo.type}(${sz.x.toFixed(3)}x${sz.y.toFixed(3)}x${sz.z.toFixed(3)} @ [${c.x.toFixed(3)},${c.y.toFixed(3)},${c.z.toFixed(3)}])`;
}

describe('Colisões e limites geométricos da Cozinha Florença', () => {
  afterAll(disposeFlorencaFinishes);

  it('garante zero colisões e zero extrapolações em todos os 14 módulos ao longo de toda a abertura', () => {
    const factors = Array.from({ length: 21 }, (_, i) => i / 20);
    const allIssues: string[] = [];

    for (const mod of FLORENCA_MODULES) {
      const modelId = buildFlorencaModelId(mod.moduleId, 'canary');
      const item = createItem(mod.kind, { x: 0, y: 0 }, modelId, 0, { ...mod, modelId });
      const root = buildFlorenca3D(new THREE.Group(), item, parseFlorencaModelId(modelId)!);
      const arts = (root.userData.florencaArticulations as FlorencaArticulation[]) ?? [];
      const artMap = new Map<THREE.Object3D, number>();
      arts.forEach((art, idx) => artMap.set(art.target, idx));

      const parts: PartInfo[] = [];
      root.traverse(node => {
        if (!(node instanceof THREE.Mesh) || node.userData.collisionIgnore) return;
        node.geometry.computeBoundingBox();
        let cur: THREE.Object3D | null = node;
        let groupIdx = -1;
        while (cur && cur !== root) {
          const hit = artMap.get(cur);
          if (hit !== undefined) { groupIdx = hit; break; }
          cur = cur.parent;
        }
        const localPolyXZ = node.geometry instanceof THREE.ExtrudeGeometry && node.geometry.parameters?.shapes instanceof THREE.Shape
          ? extractUniqueXZ(node.geometry, node.geometry.boundingBox!)
          : null;
        parts.push({
          mesh: node,
          groupIdx,
          label: describeMesh(node),
          localBox: node.geometry.boundingBox!.clone(),
          isPentagon: Boolean(localPolyXZ),
          localPolyXZ,
          poly: { verts: [], axes: [], minY: 0, maxY: 0, polyXZ: [] },
        });
      });

      const foundKeys = new Set<string>();
      for (const f of factors) {
        setFlorencaOpenFactor(root, f);
        root.updateMatrixWorld(true);
        for (const p of parts) {
          p.poly = p.isPentagon && p.localPolyXZ
            ? buildConvexFromPentagon(p.mesh, p.localBox, p.localPolyXZ)
            : buildConvexFromBox(p.mesh, p.localBox);
        }

        // Em módulos retos (incluindo cozinha linear 3,20 m), nenhuma porta de giro ultrapassa [-w/2, +w/2].
        if (!mod.corner && mod.moduleId !== 'cozinha-12p-l') {
          for (const p of parts) {
            if (p.groupIdx < 0 || arts[p.groupIdx].kind !== 'hinge-y') continue;
            const minX = Math.min(...p.poly.verts.map(v => v.x));
            const maxX = Math.max(...p.poly.verts.map(v => v.x));
            const overLeft = -mod.w / 2 - minX;
            const overRight = maxX - mod.w / 2;
            if (overLeft > 0.001 || overRight > 0.001) {
              const key = `OOB:${mod.moduleId}:art${p.groupIdx}`;
              if (!foundKeys.has(key)) {
                foundKeys.add(key);
                allIssues.push(`${mod.moduleId} [t=${f.toFixed(2)}] OOB art#${p.groupIdx}: left=${(overLeft * 1000).toFixed(1)}mm right=${(overRight * 1000).toFixed(1)}mm`);
              }
            }
          }
        }

        // Em basculantes, a folha nunca pode ultrapassar o topo do módulo/chapéu.
        for (const p of parts) {
          if (p.groupIdx < 0 || arts[p.groupIdx].kind !== 'hinge-x') continue;
          const expectedTop = mod.aerial ? 2.2 : mod.h;
          const overTop = p.poly.maxY - expectedTop;
          if (overTop > 0.001) {
            const key = `OOBTOP:${mod.moduleId}:art${p.groupIdx}`;
            if (!foundKeys.has(key)) {
              foundKeys.add(key);
              allIssues.push(`${mod.moduleId} [t=${f.toFixed(2)}] OOB_TOP art#${p.groupIdx}: +${(overTop * 1000).toFixed(1)}mm`);
            }
          }
        }

        for (let i = 0; i < parts.length; i++) {
          const a = parts[i];
          if (a.groupIdx < 0) continue;
          for (let j = 0; j < parts.length; j++) {
            if (i === j) continue;
            const b = parts[j];
            if (a.groupIdx === b.groupIdx) continue;
            if (b.groupIdx >= 0 && j < i) continue;
            const pen = convexMinPenetration(a.poly, b.poly);
            if (pen > 0.0015) {
              const pairKey = b.groupIdx >= 0
                ? `${mod.moduleId}:art${a.groupIdx}<->art${b.groupIdx}`
                : `${mod.moduleId}:art${a.groupIdx}<->static:${b.label}`;
              if (!foundKeys.has(pairKey)) {
                foundKeys.add(pairKey);
                allIssues.push(
                  `${mod.moduleId} [t=${f.toFixed(2)}] HIT ${(pen * 1000).toFixed(1)}mm | art#${a.groupIdx}(${arts[a.groupIdx].kind}) ${a.label} <-> ${b.groupIdx >= 0 ? `art#${b.groupIdx}(${arts[b.groupIdx].kind})` : 'STATIC'} ${b.label}`,
                );
              }
            }
          }
        }
      }
    }

    expect(allIssues).toEqual([]);
  });

  it('articula os dois pistões a gás do aéreo basculante acompanhando a porta sem vazar nem desconectar', () => {
    const mod = FLORENCA_MODULES.find(m => m.moduleId === 'aereo-basculante-80')!;
    const modelId = buildFlorencaModelId(mod.moduleId, 'angelin');
    const item = createItem(mod.kind, { x: 0, y: 0 }, modelId, 0, { ...mod, modelId });
    const root = buildFlorenca3D(new THREE.Group(), item, parseFlorencaModelId(modelId)!);
    const struts = root.userData.florencaStruts as Array<{
      barrel: THREE.Object3D;
      rod: THREE.Object3D;
      hinge: THREE.Object3D;
      doorOffsetY: number;
      doorOffsetZ: number;
      barrelLen: number;
      rodLen: number;
    }>;
    expect(struts).toHaveLength(2);

    const samples = Array.from({ length: 11 }, (_, i) => i / 10);
    let closedAngle = 0;
    let openAngle = 0;
    let closedRodY = 0;
    let openRodY = 0;
    for (const factor of samples) {
      setFlorencaOpenFactor(root, factor);
      root.updateMatrixWorld(true);
      for (const s of struts) {
        const rodTip = new THREE.Vector3(0, s.rodLen / 2, 0).applyMatrix4(s.rod.matrixWorld);
        const doorAnchor = new THREE.Vector3(s.barrel.position.x - s.hinge.position.x, s.doorOffsetY, s.doorOffsetZ)
          .applyMatrix4(s.hinge.matrixWorld);
        expect(rodTip.distanceTo(doorAnchor)).toBeLessThan(0.002);

        const rodBottomLocal = s.rod.position.y - s.rodLen / 2;
        // Haste nunca sai pelo fundo do cilindro (fechado) nem desconecta do cilindro (aberto).
        expect(rodBottomLocal).toBeGreaterThanOrEqual(0.004);
        expect(rodBottomLocal).toBeLessThanOrEqual(s.barrelLen - 0.015);
      }
      if (factor === 0) {
        closedAngle = struts[0].barrel.rotation.x;
        closedRodY = struts[0].rod.position.y;
      } else if (factor === 1) {
        openAngle = struts[0].barrel.rotation.x;
        openRodY = struts[0].rod.position.y;
      }
    }

    expect(openAngle).not.toBeCloseTo(closedAngle, 2);
    expect(openRodY).toBeGreaterThan(closedRodY + 0.08);
  });

  it('preserva larguras reais das composições mesmo para plantas salvas com medidas antigas', () => {
    const modelId = buildFlorencaModelId('cozinha-12p-l', 'canary');
    const legacyItem = createItem('cabinet', { x: 4, y: 2 }, modelId, 0, {
      w: 3.55,
      d: 2.3,
      h: 2.2,
      modelId,
    });
    const normalized = normalizeFlorencaCompositionShape(legacyItem);
    expect(normalized).toMatchObject({ w: 3.55, d: 3.1, h: 2.2 });
    // Mantém a parede de fundo (y - d/2 = 0.85) e a parede direita (x + w/2 = 5.775) fixas.
    expect(normalized.y - normalized.d / 2).toBeCloseTo(legacyItem.y - legacyItem.d / 2, 5);
    expect(normalized.x + normalized.w / 2).toBeCloseTo(legacyItem.x + legacyItem.w / 2, 5);

    const root = buildFlorenca3D(new THREE.Group(), legacyItem, parseFlorencaModelId(modelId)!);
    root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThanOrEqual(3.54);
    expect(size.z).toBeGreaterThanOrEqual(3.09);
    expect(size.y).toBeCloseTo(2.2, 2);

    // Na composição em L, a Torre Quente (último módulo da ala direita) mede exatamente 70 cm no eixo Z.
    const torreTop = root.getObjectsByProperty('type', 'Mesh').find(node =>
      node instanceof THREE.Mesh && node.geometry instanceof THREE.BoxGeometry
      && Math.abs(node.geometry.parameters.width - 0.7) < 0.001
      && node.geometry.parameters.height === 0.018);
    expect(torreTop).toBeInstanceOf(THREE.Mesh);
    const torreSize = new THREE.Box3().setFromObject(torreTop!).getSize(new THREE.Vector3());
    expect(torreSize.z).toBeCloseTo(0.7, 3);
  });
});

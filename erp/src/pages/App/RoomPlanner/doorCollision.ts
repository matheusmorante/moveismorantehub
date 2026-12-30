import * as THREE from 'three';
import { setFlorencaOpenFactor, type FlorencaArticulation } from './florencaModels';
import { setOpeningOpenFactor, type OpeningArticulation } from './openingModels';

export type DoorSpringState = {
  value: number;
  velocity: number;
};

/**
 * Integrador de mola criticamente amortecida (soft-close):
 * - Zero overshoot (nunca ultrapassa [0, 1] nem bate no batente)
 * - Inversão contínua e fluida se o operador clicar no meio da animação
 * - Desaceleração natural perto de aberto e fechado (~0,75 s)
 */
export function stepSpringDoor(
  state: DoorSpringState,
  target: number,
  dt: number,
  stiffness = 78,
): { state: DoorSpringState; settled: boolean } {
  const clampedTarget = Math.max(0, Math.min(1, target));
  const stepDt = Math.min(0.04, Math.max(0.001, dt));
  const omega = Math.sqrt(stiffness);
  const x0 = state.value - clampedTarget;
  const v0 = state.velocity;
  const exp = Math.exp(-omega * stepDt);
  const nextX = (x0 + (v0 + omega * x0) * stepDt) * exp;
  const nextV = (v0 - (v0 + omega * x0) * omega * stepDt) * exp;
  let value = clampedTarget + nextX;
  let velocity = nextV;

  if (value <= 0) {
    value = 0;
    if (velocity < 0) velocity = 0;
  } else if (value >= 1) {
    value = 1;
    if (velocity > 0) velocity = 0;
  }

  const settled = Math.abs(value - clampedTarget) < 0.0012 && Math.abs(velocity) < 0.004;
  if (settled) {
    return { state: { value: clampedTarget, velocity: 0 }, settled: true };
  }
  return { state: { value, velocity }, settled: false };
}

type Obb = {
  center: THREE.Vector3;
  axes: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  half: [number, number, number];
  minY: number;
  maxY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ownerId: string;
};

const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _diff = new THREE.Vector3();
const _cross = new THREE.Vector3();

function isIgnoredObstacleMesh(mesh: THREE.Mesh): boolean {
  if (mesh.userData.collisionIgnore) return true;
  if (!mesh.visible) return true;
  const surface = mesh.userData.surface as { kind?: string } | undefined;
  if (surface?.kind === 'floor') return true;
  const mat = mesh.material;
  if (!Array.isArray(mat) && mat.colorWrite === false) return true;
  return false;
}

function buildMeshObb(mesh: THREE.Mesh, ownerId: string): Obb | null {
  const geo = mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb || bb.isEmpty()) return null;

  bb.getSize(_size);
  bb.getCenter(_center);
  mesh.matrixWorld.decompose(_pos, _quat, _scale);

  const hx = Math.abs(_size.x * _scale.x) * 0.5;
  const hy = Math.abs(_size.y * _scale.y) * 0.5;
  const hz = Math.abs(_size.z * _scale.z) * 0.5;
  if (hx < 1e-4 && hy < 1e-4 && hz < 1e-4) return null;

  const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(_quat).normalize();
  const ay = new THREE.Vector3(0, 1, 0).applyQuaternion(_quat).normalize();
  const az = new THREE.Vector3(0, 0, 1).applyQuaternion(_quat).normalize();
  const center = _center.clone().applyMatrix4(mesh.matrixWorld);

  const ex = Math.abs(ax.x) * hx + Math.abs(ay.x) * hy + Math.abs(az.x) * hz;
  const ey = Math.abs(ax.y) * hx + Math.abs(ay.y) * hy + Math.abs(az.y) * hz;
  const ez = Math.abs(ax.z) * hx + Math.abs(ay.z) * hy + Math.abs(az.z) * hz;

  return {
    center,
    axes: [ax, ay, az],
    half: [hx, hy, hz],
    minX: center.x - ex,
    maxX: center.x + ex,
    minY: center.y - ey,
    maxY: center.y + ey,
    minZ: center.z - ez,
    maxZ: center.z + ez,
    ownerId,
  };
}

/**
 * Distância separadora com sinal entre duas OBBs 3D (via Teorema dos Eixos Separadores — SAT).
 * - Valor > 0: distância livre mínima aproximada entre as superfícies (sem colisão).
 * - Valor <= 0: penetração (valor absoluto = profundidade de invasão).
 */
function obbSignedGap(a: Obb, b: Obb, pad: number): number {
  const gapX = Math.max(a.minX - b.maxX, b.minX - a.maxX);
  if (gapX > pad) return gapX;
  const gapY = Math.max(a.minY - b.maxY, b.minY - a.maxY);
  if (gapY > pad) return gapY;
  const gapZ = Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ);
  if (gapZ > pad) return gapZ;

  _diff.subVectors(b.center, a.center);
  let maxGap = -Infinity;

  const testAxis = (axis: THREE.Vector3) => {
    const lenSq = axis.lengthSq();
    if (lenSq < 1e-8) return;
    const invLen = 1 / Math.sqrt(lenSq);
    const nx = axis.x * invLen;
    const ny = axis.y * invLen;
    const nz = axis.z * invLen;

    const proj = Math.abs(_diff.x * nx + _diff.y * ny + _diff.z * nz);
    const ra =
      Math.abs(a.axes[0].x * nx + a.axes[0].y * ny + a.axes[0].z * nz) * a.half[0] +
      Math.abs(a.axes[1].x * nx + a.axes[1].y * ny + a.axes[1].z * nz) * a.half[1] +
      Math.abs(a.axes[2].x * nx + a.axes[2].y * ny + a.axes[2].z * nz) * a.half[2];
    const rb =
      Math.abs(b.axes[0].x * nx + b.axes[0].y * ny + b.axes[0].z * nz) * b.half[0] +
      Math.abs(b.axes[1].x * nx + b.axes[1].y * ny + b.axes[1].z * nz) * b.half[1] +
      Math.abs(b.axes[2].x * nx + b.axes[2].y * ny + b.axes[2].z * nz) * b.half[2];

    const gap = proj - (ra + rb);
    if (gap > maxGap) maxGap = gap;
  };

  for (let i = 0; i < 3; i++) testAxis(a.axes[i]);
  for (let j = 0; j < 3; j++) testAxis(b.axes[j]);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      _cross.crossVectors(a.axes[i], b.axes[j]);
      testAxis(_cross);
    }
  }
  return maxGap;
}

const TARGET_CLEARANCE = 0.008; // 8 mm de folga contra qualquer obstáculo livre
const MIN_ADJACENT_GAP = 0.0012; // 1,2 mm mínimo para paredes/módulos já encostados na dobradiça em t=0

function collectDoorMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse(node => {
    if (node instanceof THREE.Mesh && !isIgnoredObstacleMesh(node)) {
      out.push(node);
    }
  });
  return out;
}

type ArticulatedCandidate = {
  ownerId: string;
  target: THREE.Object3D;
  meshes: THREE.Mesh[];
  applyFactor: (factor: number) => void;
  commitSafeFactor: (safeFactor: number) => void;
};

/**
 * Calcula a menor distância real (OBB 3D via SAT) entre duas coleções de meshes na cena.
 * Valor > 0 indica folga real sem encosto; valor <= 0 indica penetração.
 */
export function measureMinObbGap(meshesA: THREE.Mesh[], meshesB: THREE.Mesh[]): number {
  let minGap = Infinity;
  for (const a of meshesA) {
    const obbA = buildMeshObb(a, 'a');
    if (!obbA) continue;
    for (const b of meshesB) {
      const obbB = buildMeshObb(b, 'b');
      if (!obbB) continue;
      const g = obbSignedGap(obbA, obbB, 1);
      if (g < minGap) minGap = g;
    }
  }
  return minGap;
}

/**
 * Calcula automaticamente o limite máximo seguro de abertura para cada porta e gaveta da cena 3D,
 * impedindo qualquer encosto ou atravessamento em paredes, outros móveis, pilares, escadas,
 * eletrodomésticos ou outras portas abertas.
 */
export function resolveSceneDoorLimits(params: {
  model: THREE.Group;
  florencaRoots: Map<string, THREE.Group>;
  openingRoots: Map<string, THREE.Group>;
  wallGroups: THREE.Group[];
}): Record<string, boolean> {
  const { model, florencaRoots, openingRoots, wallGroups } = params;
  const constrained: Record<string, boolean> = {};
  if (!florencaRoots.size && !openingRoots.size) return constrained;

  // Marca todos os meshes pertencentes a alguma folha/gaveta articulada para não entrarem como estáticos.
  const movingMeshes = new Set<THREE.Mesh>();
  const candidates: ArticulatedCandidate[] = [];

  for (const [itemId, root] of florencaRoots) {
    const arts = (root.userData.florencaArticulations as FlorencaArticulation[] | undefined) ?? [];
    for (const art of arts) {
      // Restaura o limite original antes de recalcular contra o layout atual da cena.
      art.safeOpen = undefined;
      const meshes = collectDoorMeshes(art.target);
      for (const m of meshes) movingMeshes.add(m);
      candidates.push({
        ownerId: itemId,
        target: art.target,
        meshes,
        applyFactor: factor => {
          const val = art.closed + (art.open - art.closed) * factor;
          if (art.kind === 'hinge-y') art.target.rotation.y = val;
          else if (art.kind === 'hinge-x') art.target.rotation.x = val;
          else art.target.position.z = val;
        },
        commitSafeFactor: safeFactor => {
          const safeVal = art.closed + (art.open - art.closed) * safeFactor;
          art.safeOpen = safeFactor < 0.995 ? safeVal : undefined;
          if (safeFactor < 0.985) constrained[itemId] = true;
        },
      });
    }
    setFlorencaOpenFactor(root, 0);
  }

  for (const [openingId, root] of openingRoots) {
    const arts = (root.userData.openingArticulations as OpeningArticulation[] | undefined) ?? [];
    if (!arts.length) continue;
    for (const art of arts) {
      art.safeFactor = undefined;
      const meshes = collectDoorMeshes(art.target);
      for (const m of meshes) movingMeshes.add(m);
      candidates.push({
        ownerId: openingId,
        target: art.target,
        meshes,
        applyFactor: factor => {
          art.apply(factor);
        },
        commitSafeFactor: safeFactor => {
          art.safeFactor = safeFactor < 0.995 ? safeFactor : undefined;
          if (safeFactor < 0.985) constrained[openingId] = true;
        },
      });
    }
    setOpeningOpenFactor(root, 0);
  }

  if (!candidates.length) return constrained;

  // Força visibilidade temporária das paredes durante a checagem para que portas nunca atravessem
  // paredes mesmo quando o usuário estiver com "Sem paredes" ou "Frente à câmera".
  const prevWallVisibility = wallGroups.map(w => w.visible);
  for (const w of wallGroups) w.visible = true;
  model.updateMatrixWorld(true);

  const staticObstacles: Obb[] = [];
  const wallSet = new Set<THREE.Object3D>(wallGroups);
  const rootOwnerByObject = new Map<THREE.Object3D, string>();
  for (const [id, r] of florencaRoots) rootOwnerByObject.set(r, id);
  for (const [id, r] of openingRoots) rootOwnerByObject.set(r, id);

  function resolveOwnerId(node: THREE.Object3D): string {
    let cur: THREE.Object3D | null = node;
    while (cur && cur !== model) {
      const hit = rootOwnerByObject.get(cur);
      if (hit) return hit;
      if (wallSet.has(cur)) return '__wall__';
      cur = cur.parent;
    }
    return '__static__';
  }

  model.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    if (movingMeshes.has(node) || isIgnoredObstacleMesh(node)) return;
    const ownerId = resolveOwnerId(node);
    const obb = buildMeshObb(node, ownerId);
    if (!obb) return;
    // Ignora tapetes/planos finíssimos no nível do piso (< 2,5 cm de altura máxima) que nunca travam portas.
    if (obb.maxY <= 0.025 && obb.minY >= -0.02) return;
    staticObstacles.push(obb);
  });

  // Volumes de portas já resolvidas na posição aberta para evitar colisões porta-contra-porta entre módulos vizinhos.
  const resolvedDoorObstacles: Obb[] = [];

  for (const candidate of candidates) {
    if (!candidate.meshes.length) continue;

    // Obstáculos relevantes: tudo de OUTROS módulos/paredes/móveis + portas já resolvidas de outros donos.
    const relevant: { obb: Obb; minAllowedGap: number }[] = [];

    // Mede distância inicial em t = 0 para distinguir obstáculos distantes (8 mm de folga)
    // de paredes/módulos já encostados lateralmente na dobradiça (respeita sem invadir).
    candidate.applyFactor(0);
    candidate.target.updateMatrixWorld(true);
    const closedObbs: Obb[] = [];
    for (const m of candidate.meshes) {
      const obb = buildMeshObb(m, candidate.ownerId);
      if (obb) closedObbs.push(obb);
    }
    if (!closedObbs.length) continue;

    // Encontra a faixa máxima de alcance XZ e Y desta porta para pré-filtrar obstáculos distantes.
    let reachMinY = Infinity;
    let reachMaxY = -Infinity;
    let reachMinX = Infinity;
    let reachMaxX = -Infinity;
    let reachMinZ = Infinity;
    let reachMaxZ = -Infinity;
    for (const co of closedObbs) {
      const span = Math.max(co.half[0], co.half[1], co.half[2]) * 2.4 + 0.45;
      reachMinX = Math.min(reachMinX, co.center.x - span);
      reachMaxX = Math.max(reachMaxX, co.center.x + span);
      reachMinY = Math.min(reachMinY, co.minY - span);
      reachMaxY = Math.max(reachMaxY, co.maxY + span);
      reachMinZ = Math.min(reachMinZ, co.center.z - span);
      reachMaxZ = Math.max(reachMaxZ, co.center.z + span);
    }

    const pool = [...staticObstacles, ...resolvedDoorObstacles];
    for (const obs of pool) {
      if (obs.ownerId === candidate.ownerId) continue;
      if (
        obs.maxX < reachMinX || obs.minX > reachMaxX ||
        obs.maxY < reachMinY || obs.minY > reachMaxY ||
        obs.maxZ < reachMinZ || obs.minZ > reachMaxZ
      ) {
        continue;
      }
      // Para portas de ambiente (opening), ignora o segmento de parede da própria folha/batente já encostado (gap <= 0 em t=0).
      let initGap = Infinity;
      for (const co of closedObbs) {
        const g = obbSignedGap(co, obs, 0.25);
        if (g < initGap) initGap = g;
      }
      if (openingRoots.has(candidate.ownerId) && obs.ownerId === '__wall__' && initGap < 0.025) {
        // Batente/parede hospedeira da própria porta: só checa paredes distantes/perpendiculares e móveis.
        continue;
      }
      // Distingue obstáculos distantes (8 mm de folga) de peças já encostadas rente em t = 0
      // (ex.: depurador sob aéreo basculante ou módulo encostado na lateral da dobradiça),
      // permitindo abrir quando a folha se afasta e barrando qualquer nova penetração.
      const minAllowedGap = initGap >= TARGET_CLEARANCE
        ? TARGET_CLEARANCE
        : initGap > MIN_ADJACENT_GAP
          ? Math.max(MIN_ADJACENT_GAP, initGap - 0.0006)
          : initGap - 0.0006;
      relevant.push({ obb: obs, minAllowedGap });
    }

    const isPoseClear = (factor: number): boolean => {
      candidate.applyFactor(factor);
      candidate.target.updateMatrixWorld(true);
      for (const m of candidate.meshes) {
        const obb = buildMeshObb(m, candidate.ownerId);
        if (!obb) continue;
        for (const { obb: obs, minAllowedGap } of relevant) {
          if (obbSignedGap(obb, obs, minAllowedGap + 0.002) < minAllowedGap) {
            return false;
          }
        }
      }
      return true;
    };

    let safeFactor = 1;
    if (relevant.length) {
      // Varre o arco de abertura em 16 passos para detectar o primeiro ponto onde um obstáculo intercepta a trajetória.
      const steps = 16;
      let lastClear = 0;
      let firstBlocked = -1;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        if (isPoseClear(t)) {
          lastClear = t;
        } else {
          firstBlocked = t;
          break;
        }
      }

      if (firstBlocked > 0) {
        // Busca binária fina entre lastClear e firstBlocked (precisão ~0,0002).
        let lo = lastClear;
        let hi = firstBlocked;
        for (let iter = 0; iter < 9; iter++) {
          const mid = (lo + hi) * 0.5;
          if (isPoseClear(mid)) lo = mid;
          else hi = mid;
        }
        safeFactor = lo < 0.03 ? 0 : lo;
      }
    }

    candidate.commitSafeFactor(safeFactor);

    // Registra a folha na posição aberta segura (se abrir) para impedir colisões com portas de outros módulos.
    if (safeFactor > 0.04) {
      candidate.applyFactor(safeFactor);
      candidate.target.updateMatrixWorld(true);
      for (const m of candidate.meshes) {
        const obb = buildMeshObb(m, candidate.ownerId);
        if (obb) resolvedDoorObstacles.push(obb);
      }
    }

    // Restaura a folha para fechada (0) após a análise; o estado real será aplicado em seguida.
    candidate.applyFactor(0);
    candidate.target.updateMatrixWorld(true);
  }

  for (let i = 0; i < wallGroups.length; i++) {
    wallGroups[i].visible = prevWallVisibility[i];
  }
  for (const [, root] of florencaRoots) setFlorencaOpenFactor(root, 0);
  for (const [, root] of openingRoots) setOpeningOpenFactor(root, 0);

  return constrained;
}

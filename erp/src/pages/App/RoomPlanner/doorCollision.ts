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
  const stepDt = Math.min(0.1, Math.max(0, dt));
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

function readBoxes(candidate: ArticulatedCandidate): Obb[] {
  const boxes: Obb[] = [];
  for (const mesh of candidate.meshes) {
    const box = buildMeshObb(mesh, candidate.ownerId);
    if (box) boxes.push(box);
  }
  return boxes;
}

function doorMotion(candidate: ArticulatedCandidate) {
  const pose = (t: number) => {
    candidate.applyFactor(t);
    candidate.target.updateMatrixWorld(true);
    return readBoxes(candidate);
  };
  const closed = readBoxes(candidate);
  const open = pose(1);
  // O arco de até 90° mede no máximo 1,111 vezes a corda. A margem maior
  // cobre a trajetória elíptica da segunda folha da porta camarão.
  let travel = 0;
  open.forEach((end, i) => {
    const start = closed[i];
    const rotation = start.axes.reduce((sum, axis, j) =>
      sum + axis.distanceTo(end.axes[j]) * start.half[j], 0);
    travel = Math.max(travel, (start.center.distanceTo(end.center) + rotation) * 1.4);
  });
  const reach = new THREE.Box3();
  const include = (boxes: Obb[]) => {
    for (const box of boxes) {
      reach.expandByPoint(_pos.set(box.minX, box.minY, box.minZ));
      reach.expandByPoint(_pos.set(box.maxX, box.maxY, box.maxZ));
    }
  };
  include(closed);
  include(open);
  // Um arco de 90° repartido em 8 trechos desvia menos de 1% do
  // percurso entre duas amostras. Incluir a folga no descarte espacial.
  for (let i = 1; i < 8; i++) include(pose(i / 8));
  reach.expandByScalar(travel * 0.01 + TARGET_CLEARANCE);
  candidate.applyFactor(0);
  candidate.target.updateMatrixWorld(true);
  const steps = Math.max(16, Math.ceil(travel / (TARGET_CLEARANCE * 0.75)));
  return { candidate, pose, closed, open, steps, reach };
}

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
          art.safeOpen = safeFactor < 1 ? safeVal : undefined;
          if (safeFactor < 1) constrained[itemId] = true;
        },
      });
    }
    setFlorencaOpenFactor(root, 0);
  }

  for (const [openingId, root] of openingRoots) {
    const arts = (root.userData.openingArticulations as OpeningArticulation[] | undefined) ?? [];
    if (!arts.length) continue;
    // A camarão tem uma única dobradiça central. Se uma metade parar, a
    // outra deve respeitar o mesmo curso para não soltar a articulação.
    const groups = root.userData.coupledLeaves ? [arts] : arts.map(art => [art]);
    for (const group of groups) {
      const meshes = group.flatMap(art => collectDoorMeshes(art.target));
      for (const art of group) art.safeFactor = undefined;
      for (const mesh of meshes) movingMeshes.add(mesh);
      candidates.push({
        ownerId: openingId,
        target: group.length > 1 ? root : group[0].target,
        meshes,
        applyFactor: factor => group.forEach(art => art.apply(factor)),
        commitSafeFactor: safeFactor => {
          for (const art of group) art.safeFactor = safeFactor < 1 ? safeFactor : undefined;
          if (safeFactor < 1) constrained[openingId] = true;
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

  // Mesmo sem comando de abertura uma folha fechada ocupa espaço. As demais
  // podem ser acionadas em outra ordem ou inverter a direção durante o curso.
  const motions = candidates.map(doorMotion);
  for (const { closed } of motions) staticObstacles.push(...closed);

  // Agrupar por dono evita comparar portas do mesmo módulo com seu próprio
  // percurso. As folgas internas da Florença são definidas pela marcenaria.
  const paths: { ownerId: string; reach: THREE.Box3; boxes: Obb[] }[] = [];
  for (const [index, motion] of motions.entries()) {
    const { candidate, closed, open, reach, pose, steps } = motion;
    if (!closed.length) continue;
    const { ownerId } = candidate;
    const relevant: { obb: Obb; minAllowedGap: number }[] = [];
    const consider = (obs: Obb) => {
      if (obs.ownerId === ownerId ||
        obs.maxX < reach.min.x || obs.minX > reach.max.x ||
        obs.maxY < reach.min.y || obs.minY > reach.max.y ||
        obs.maxZ < reach.min.z || obs.minZ > reach.max.z) return;
      let gap = Infinity;
      for (const box of closed) gap = Math.min(gap, obbSignedGap(box, obs, TARGET_CLEARANCE));
      // Preserva folgas de fábrica menores que 8 mm sem admitir invasão nova.
      const minAllowedGap = gap >= TARGET_CLEARANCE ? TARGET_CLEARANCE
        : gap > MIN_ADJACENT_GAP ? Math.max(MIN_ADJACENT_GAP, gap - 0.0006) : gap - 0.0001;
      relevant.push({ obb: obs, minAllowedGap });
    };
    staticObstacles.forEach(consider);
    for (const path of paths) {
      if (path.ownerId !== ownerId && reach.intersectsBox(path.reach)) path.boxes.forEach(consider);
    }

    const clear = (boxes: Obb[]) => {
      for (const box of boxes) {
        for (const { obb, minAllowedGap } of relevant) {
          if (obbSignedGap(box, obb, minAllowedGap + 0.002) < minAllowedGap) return false;
        }
      }
      return true;
    };

    // Reservar também os trechos intermediários para as portas de OUTROS
    // objetos. Apenas os objetos ainda não analisados precisam dessa reserva.
    const savePath = motions.some((other, j) =>
      j > index && ownerId !== other.candidate.ownerId && reach.intersectsBox(other.reach));
    const path: Obb[] = [];
    let limit = 1;
    if (relevant.length || savePath) {
      for (let s = 1; s <= steps; s++) {
        const boxes = s === steps ? open : pose(s / steps);
        if (clear(boxes)) {
          if (savePath) path.push(...boxes);
          continue;
        }
        let lo = (s - 1) / steps;
        let hi = s / steps;
        for (let iter = 0; iter < 8; iter++) {
          const mid = (lo + hi) / 2;
          if (clear(pose(mid))) lo = mid;
          else hi = mid;
        }
        limit = lo < 0.03 ? 0 : lo;
        if (savePath && limit > 0) path.push(...pose(limit));
        break;
      }
    }
    if (savePath) paths.push({ ownerId, reach, boxes: path });
    candidate.commitSafeFactor(limit);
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

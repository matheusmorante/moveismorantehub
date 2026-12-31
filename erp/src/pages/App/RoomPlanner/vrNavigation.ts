import {
  along, bounds, clamp, edges, locateOpenings, MAX_EYE_HEIGHT, MIN_EYE_HEIGHT, round, WALL,
  wallPieces, type Item, type Room, type Shape,
} from './plan';
import { parseFlorencaModelId } from './florencaCatalog';
import { openingDefaults, openingModel } from './openingCatalog';

export const VR_WALK_SPEED = 2.4;
export const VR_SPRINT_SPEED = 4.2;
export const VR_MOUSE_SENSITIVITY = 0.0022;
export const VR_MAX_PITCH = Math.PI * 0.44;
export const VR_PLAYER_RADIUS = 0.22;
export const VR_INTERACT_DISTANCE = 2.0;

export type VrDoorTarget = {
  id: string;
  kind: 'furniture' | 'door';
  label: string;
  distance: number;
};

export type VrEyeHeightPreset = {
  label: string;
  desc: string;
  value: number;
};

export const VR_EYE_HEIGHT_PRESETS: readonly VrEyeHeightPreset[] = [
  { label: '1,15 m', desc: 'Sentado / Criança', value: 1.15 },
  { label: '1,50 m', desc: 'Pessoa baixa', value: 1.5 },
  { label: '1,65 m', desc: 'Altura média', value: 1.65 },
  { label: '1,80 m', desc: 'Pessoa alta', value: 1.8 },
];

export type VrInputState = {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
};

export type VrWallCollider = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export function clampEyeHeight(value: number) {
  return round(clamp(value, MIN_EYE_HEIGHT, MAX_EYE_HEIGHT));
}

export function applyVrLook(
  yaw: number,
  pitch: number,
  deltaX: number,
  deltaY: number,
  sensitivity = VR_MOUSE_SENSITIVITY,
) {
  return {
    yaw: yaw - deltaX * sensitivity,
    pitch: clamp(pitch - deltaY * sensitivity, -VR_MAX_PITCH, VR_MAX_PITCH),
  };
}

// Gera os segmentos sólidos de parede para colisão, deixando os vãos de porta livres para passagem.
export function buildVrWallColliders(shapes: Shape[]): VrWallCollider[] {
  const lines = edges(shapes);
  const doorCuts = locateOpenings(shapes, lines).filter(c => c.kind === 'door');
  return wallPieces(lines, doorCuts).map(seg => {
    const end = along(seg, seg.length);
    return { x1: seg.x, y1: seg.y, x2: end.x, y2: end.y };
  });
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function collidesWithWalls(
  x: number,
  y: number,
  colliders: readonly VrWallCollider[],
  radius = VR_PLAYER_RADIUS,
) {
  const limit = WALL / 2 + radius;
  for (const seg of colliders) {
    if (pointToSegmentDistance(x, y, seg.x1, seg.y1, seg.x2, seg.y2) < limit) {
      return true;
    }
  }
  return false;
}

export function stepVrPosition(
  pos: { x: number; y: number },
  yaw: number,
  input: VrInputState,
  dt: number,
  colliders: readonly VrWallCollider[] = [],
  collisionEnabled = true,
): { x: number; y: number; moved: boolean } {
  const safeDt = clamp(dt, 0, 0.1);
  const moveForward = Number(input.forward) - Number(input.backward);
  const moveRight = Number(input.right) - Number(input.left);
  if (moveForward === 0 && moveRight === 0) {
    return { x: pos.x, y: pos.y, moved: false };
  }

  // Convenção Three.js (rotation.order = 'YXZ'):
  // frente horizontal = (-sin(yaw), -cos(yaw)); direita horizontal = (+cos(yaw), -sin(yaw)).
  const fwdX = -Math.sin(yaw);
  const fwdY = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightY = -Math.sin(yaw);

  let vx = fwdX * moveForward + rightX * moveRight;
  let vy = fwdY * moveForward + rightY * moveRight;
  const len = Math.hypot(vx, vy);
  if (len < 1e-6) return { x: pos.x, y: pos.y, moved: false };

  const speed = input.sprint ? VR_SPRINT_SPEED : VR_WALK_SPEED;
  vx = (vx / len) * speed * safeDt;
  vy = (vy / len) * speed * safeDt;

  const targetX = pos.x + vx;
  const targetY = pos.y + vy;

  if (!collisionEnabled || !colliders.length) {
    return { x: targetX, y: targetY, moved: true };
  }

  // Deslizamento suave: tenta mover completo; se colidir, tenta deslizar em X ou em Y.
  if (!collidesWithWalls(targetX, targetY, colliders)) {
    return { x: targetX, y: targetY, moved: true };
  }
  if (Math.abs(vx) > 1e-5 && !collidesWithWalls(targetX, pos.y, colliders)) {
    return { x: targetX, y: pos.y, moved: true };
  }
  if (Math.abs(vy) > 1e-5 && !collidesWithWalls(pos.x, targetY, colliders)) {
    return { x: pos.x, y: targetY, moved: true };
  }
  return { x: pos.x, y: pos.y, moved: false };
}

function overlapsBlockingItem(x: number, y: number, items: readonly Item[]) {
  for (const item of items) {
    if (item.kind === 'rug') continue;
    const a = (item.rotation * Math.PI) / 180;
    const halfW = (item.w * Math.abs(Math.cos(a)) + item.d * Math.abs(Math.sin(a))) / 2 + 0.15;
    const halfD = (item.d * Math.abs(Math.cos(a)) + item.w * Math.abs(Math.sin(a))) / 2 + 0.15;
    if (Math.abs(x - item.x) < halfW && Math.abs(y - item.y) < halfD) return true;
  }
  return false;
}

export function computeVrSpawn(
  shapes: Shape[],
  preferredRoomId?: string,
): { x: number; y: number; yaw: number } {
  const rooms = shapes.filter((s): s is Room => s.type === 'room');
  const items = shapes.filter((s): s is Item => s.type === 'item');
  const colliders = buildVrWallColliders(shapes);

  const chosenRoom = (preferredRoomId ? rooms.find(r => r.id === preferredRoomId) : undefined)
    ?? rooms.slice().sort((a, b) => (b.w * b.d) - (a.w * a.d))[0];

  if (!chosenRoom) {
    const b = bounds(shapes);
    return { x: b.cx, y: b.cy, yaw: 0 };
  }

  const cx = chosenRoom.x + chosenRoom.w / 2;
  const cy = chosenRoom.y + chosenRoom.d / 2;
  const margin = WALL / 2 + VR_PLAYER_RADIUS + 0.12;
  const minX = chosenRoom.x + margin;
  const maxX = chosenRoom.x + chosenRoom.w - margin;
  const minY = chosenRoom.y + margin;
  const maxY = chosenRoom.y + chosenRoom.d - margin;

  const candidates: { x: number; y: number }[] = [{ x: cx, y: cy }];
  if (maxX > minX && maxY > minY) {
    for (const fracX of [0.5, 0.3, 0.7, 0.25, 0.75]) {
      for (const fracY of [0.5, 0.3, 0.7, 0.25, 0.75]) {
        candidates.push({
          x: chosenRoom.x + chosenRoom.w * fracX,
          y: chosenRoom.y + chosenRoom.d * fracY,
        });
      }
    }
  }

  const freeSpot = candidates.find(pt =>
    pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY &&
    !collidesWithWalls(pt.x, pt.y, colliders) &&
    !overlapsBlockingItem(pt.x, pt.y, items),
  ) ?? { x: cx, y: cy };

  // Aponta inicialmente para o centro geral da planta (ou -Z se já estiver no centro).
  const b = bounds(shapes);
  const dx = b.cx - freeSpot.x;
  const dy = b.cy - freeSpot.y;
  const yaw = Math.hypot(dx, dy) > 0.3 ? Math.atan2(-dx, -dy) : 0;

  return { x: round(freeSpot.x), y: round(freeSpot.y), yaw };
}

function segmentsCross(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
) {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-8) return false;
  const qpx = cx - ax;
  const qpy = cy - ay;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  return t > 0.02 && t < 0.98 && u > 0.001 && u < 0.999;
}

function isBlockedByWall(
  ax: number, ay: number, bx: number, by: number,
  colliders: readonly VrWallCollider[],
) {
  for (const seg of colliders) {
    if (segmentsCross(ax, ay, bx, by, seg.x1, seg.y1, seg.x2, seg.y2)) return true;
  }
  return false;
}

function rayIntersectLocalBox(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  halfW: number, minY: number, maxY: number, halfD: number,
): number | null {
  let tMin = 0;
  let tMax = Infinity;
  const axes: readonly [number, number, number, number][] = [
    [ox, dx, -halfW, halfW],
    [oy, dy, minY, maxY],
    [oz, dz, -halfD, halfD],
  ];
  for (const [origin, dir, lo, hi] of axes) {
    if (Math.abs(dir) < 1e-7) {
      if (origin < lo || origin > hi) return null;
      continue;
    }
    let t1 = (lo - origin) / dir;
    let t2 = (hi - origin) / dir;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }
  return tMin >= 0 ? tMin : null;
}

type DoorCandidate = {
  id: string;
  kind: 'furniture' | 'door';
  label: string;
  cx: number;
  cz: number;
  angleRad: number;
  halfW: number;
  halfD: number;
  minY: number;
  maxY: number;
  checkWalls: boolean;
};

/**
 * Encontra o móvel articulável (Cozinha Florença) ou porta arquitetônica mais
 * próxima na direção do olhar do jogador no modo RV para exibir o prompt `[F]`.
 */
export function findVrDoorTarget(
  pos: { x: number; y: number },
  yaw: number,
  pitch: number,
  eyeHeight: number,
  shapes: Shape[],
  options: {
    maxDistance?: number;
    colliders?: readonly VrWallCollider[];
    includeFurniture?: boolean;
  } = {},
): VrDoorTarget | null {
  const maxDistance = options.maxDistance ?? VR_INTERACT_DISTANCE;
  const includeFurniture = options.includeFurniture ?? true;
  const lines = edges(shapes);
  const candidates: DoorCandidate[] = [];

  if (includeFurniture) {
    for (const s of shapes) {
      if (s.type !== 'item') continue;
      const parsed = parseFlorencaModelId(s.modelId);
      if (!parsed) continue;
      const h = s.h ?? parsed.module.h;
      const minY = s.elevation ?? parsed.module.elevation;
      candidates.push({
        id: s.id,
        kind: 'furniture',
        label: s.label || parsed.module.shortName,
        cx: s.x,
        cz: s.y,
        angleRad: (s.rotation * Math.PI) / 180,
        halfW: Math.max(0.1, s.w / 2),
        halfD: Math.max(0.1, s.d / 2),
        minY,
        maxY: minY + h,
        checkWalls: true,
      });
    }
  }

  for (const cut of locateOpenings(shapes, lines)) {
    if (cut.kind !== 'door') continue;
    const defaults = openingDefaults('door', cut.variant);
    const meta = openingModel('door', cut.variant);
    candidates.push({
      id: cut.id,
      kind: 'door',
      label: `Porta · ${meta.name}`,
      cx: cut.x,
      cz: cut.y,
      angleRad: cut.angle,
      halfW: Math.max(0.25, cut.w / 2),
      halfD: WALL / 2 + 0.08,
      minY: 0,
      maxY: cut.h ?? defaults.h,
      checkWalls: false,
    });
  }

  if (!candidates.length) return null;

  const colliders = options.colliders ?? buildVrWallColliders(shapes);
  // Direção 3D unitária do olhar (YXZ): yaw=0 olha para -Z (eixo -Y no plano 2D).
  const cosPitch = Math.cos(pitch);
  const dirX = -Math.sin(yaw) * cosPitch;
  const dirY = Math.sin(pitch);
  const dirZ = -Math.cos(yaw) * cosPitch;

  let best: { target: VrDoorTarget; distance: number } | null = null;

  for (const c of candidates) {
    const cosA = Math.cos(c.angleRad);
    const sinA = Math.sin(c.angleRad);
    const dx = pos.x - c.cx;
    const dz = pos.y - c.cz;
    // Transforma posição e direção para o espaço local do móvel/porta (rotation.y = -angleRad).
    const lx = dx * cosA + dz * sinA;
    const lz = -dx * sinA + dz * cosA;
    const clx = clamp(lx, -c.halfW, c.halfW);
    const clz = clamp(lz, -c.halfD, c.halfD);
    const edgeDist = Math.hypot(lx - clx, lz - clz);
    if (edgeDist > maxDistance) continue;

    const dlx = dirX * cosA + dirZ * sinA;
    const dly = dirY;
    const dlz = -dirX * sinA + dirZ * cosA;
    const tHit = rayIntersectLocalBox(lx, eyeHeight, lz, dlx, dly, dlz, c.halfW, c.minY, c.maxY, c.halfD);
    if (tHit === null || tHit > maxDistance + 0.35) continue;

    if (c.checkWalls) {
      const hitLx = lx + dlx * tHit;
      const hitLz = lz + dlz * tHit;
      const hitWorldX = c.cx + hitLx * cosA - hitLz * sinA;
      const hitWorldZ = c.cz + hitLx * sinA + hitLz * cosA;
      if (isBlockedByWall(pos.x, pos.y, hitWorldX, hitWorldZ, colliders)) continue;
    }

    if (!best || tHit < best.distance) {
      best = {
        target: { id: c.id, kind: c.kind, label: c.label, distance: round(tHit) },
        distance: tHit,
      };
    }
  }

  return best?.target ?? null;
}

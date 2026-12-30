import {
  along, bounds, clamp, edges, locateOpenings, MAX_EYE_HEIGHT, MIN_EYE_HEIGHT, round, WALL,
  wallPieces, type Item, type Room, type Shape,
} from './plan';

export const VR_WALK_SPEED = 2.4;
export const VR_SPRINT_SPEED = 4.2;
export const VR_MOUSE_SENSITIVITY = 0.0022;
export const VR_MAX_PITCH = Math.PI * 0.44;
export const VR_PLAYER_RADIUS = 0.22;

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

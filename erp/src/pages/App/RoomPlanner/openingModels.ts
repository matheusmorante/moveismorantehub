import * as THREE from 'three';
import { FOLD_ANGLE, openingModel, PIVOT_OFFSET } from './openingCatalog';
import type { Cut } from './plan';

type Finish = 'frame' | 'wood' | 'trim' | 'metal' | 'glass';

export type OpeningArticulation = {
  target: THREE.Object3D;
  apply: (factor: number) => void;
  safeFactor?: number;
};

export function setOpeningOpenFactor(root: THREE.Object3D, factor: number) {
  const list = root.userData.openingArticulations as OpeningArticulation[] | undefined;
  if (!list?.length) return;
  const clamped = Math.max(0, Math.min(1, factor));
  for (const art of list) {
    const maxF = art.safeFactor ?? 1;
    art.apply(clamped * maxF);
  }
}

// Coordenadas locais do vão. O grupo da parede já aplica a direção e a inversão.
export function addOpeningModel(
  parent: THREE.Group,
  cut: Cut,
  sill: number,
  top: number,
  depth: number,
  initialOpenFactor = 1,
) {
  const { id, panels } = openingModel(cut.kind, cut.variant);
  const door = cut.kind === 'door';
  const steel = id === 'french' || id === 'patio' || (!door && id !== 'shutter');
  const height = top - sill;
  const jamb = Math.min(0.042, cut.w * 0.065, height * 0.11);
  const width = cut.w - jamb * 2;
  // A folha fica 7 mm acima da soleira e 3 mm abaixo da travessa.
  const clearH = height - (door ? jamb + 0.01 : 2 * jamb);
  const outer = new THREE.Group();
  outer.name = id;
  outer.position.y = sill;
  parent.add(outer);
  const finishes: Partial<Record<Finish, THREE.MeshStandardMaterial>> = {};
  const colors = {
    frame: steel ? 0x354453 : 0x775238,
    wood: 0xc38a58, trim: 0x966444, metal: 0x283543, glass: 0x83c4dd,
  };
  function box(group: THREE.Group, finish: Finish, w: number, h: number, d: number, x: number, y: number, z: number) {
    const glass = finish === 'glass';
    const metal = finish === 'metal' || (finish === 'frame' && steel);
    const material = finishes[finish] ??= new THREE.MeshStandardMaterial({
      color: colors[finish], roughness: glass ? 0.12 : metal ? 0.35 : 0.58,
      metalness: metal ? 0.45 : 0, transparent: glass, opacity: glass ? 0.44 : 1, depthWrite: !glass,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = !glass;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  for (const side of [-1, 1]) {
    box(outer, 'frame', jamb, height, depth + 0.012, side * (cut.w - jamb) / 2, height / 2, 0);
  }
  box(outer, 'frame', width, jamb, depth + 0.012, 0, height - jamb / 2, 0);
  if (!door) box(outer, 'frame', width, jamb, depth + 0.036, 0, jamb / 2, 0);

  // O centro da folha é a origem para as rotações das básculas e dobradiças.
  function leaf(x: number, y: number, z: number) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    outer.add(group);
    return group;
  }
  function framed(group: THREE.Group, w: number, h: number, louvers = false) {
    const rim = Math.min(0.029, w * 0.12, h * 0.13);
    const innerW = w - 2 * rim;
    const innerH = h - 2 * rim;
    const trim = louvers ? 'trim' : 'frame';
    for (const side of [-1, 1]) {
      box(group, trim, rim, h, 0.034, side * (w - rim) / 2, 0, 0);
      box(group, trim, innerW, rim, 0.034, 0, side * (h - rim) / 2, 0);
    }
    if (louvers) {
      const count = Math.min(22, Math.max(2, Math.round(innerH / 0.082)));
      const pitch = innerH / count;
      for (let i = 0; i < count; i++) {
        const slat = box(group, 'wood', innerW, pitch * 0.96, Math.min(0.014, pitch / 3),
          0, -innerH / 2 + pitch * (i + 0.5), 0);
        slat.rotation.x = -0.38;
      }
    } else {
      box(group, 'glass', innerW, innerH, 0.009, 0, 0, 0);
      if (id === 'french') {
        box(group, 'frame', 0.018, innerH, 0.02, 0, 0, 0);
        for (const y of [-innerH / 6, innerH / 6]) box(group, 'frame', innerW, 0.018, 0.019, 0, y, 0);
      }
    }
  }

  if (!door) {
    if (id === 'awning' || id === 'tilt') {
      const h = clearH / panels;
      const angle = id === 'awning' ? 0.35 : 0.55;
      const pivot = id === 'awning' ? h / 2 : 0;
      for (let i = 0; i < panels; i++) {
        const y = jamb + h * (i + 0.5) + pivot * (1 - Math.cos(angle));
        const panel = leaf(0, y, -pivot * Math.sin(angle));
        panel.rotation.x = angle;
        framed(panel, width, h);
      }
      return;
    }
    const w = width / panels;
    for (let i = 0; i < panels; i++) {
      const side = i === 0 ? -1 : 1;
      const hinged = id === 'casement';
      const x = hinged ? side * (width / 2 - 0.018) : -width / 2 + w * (i + 0.5);
      const z = hinged ? -w / 2 : panels === 1 ? 0 : i % 2 ? 0.018 : -0.018;
      const panel = leaf(x, height / 2, z);
      if (hinged) panel.rotation.y = -side * Math.PI / 2;
      framed(panel, w, clearH, id === 'shutter' && (i === 0 || i === panels - 1));
    }
    return;
  }

  // Soleira e ferragens. O trilho de correr fica por fora da parede.
  box(outer, 'trim', cut.w, 0.14, depth, 0, -0.07, 0);
  // Rodapé de 15 mm, folga de 11 mm e meia espessura da folha de 40 mm.
  const slidingZ = depth / 2 + 0.015 + 0.011 + 0.02;
  if (id === 'barn') {
    box(outer, 'metal', cut.w * 2, 0.037, 0.026, -cut.w / 2, height - 0.02, slidingZ + 0.012);
  }
  // A quina da chapa avança alguns milímetros antes de afastar-se do batente.
  // Na camarão o deslocamento é a soma dos dois avanços na dobra central.
  const cornerAdvance = (arm: number, offset: number) => Math.hypot(arm, offset) - arm;
  const sideClearance = id === 'fold' ? 0.003 + 2 * cornerAdvance(width / 2, 0.04)
    : id === 'pivot' ? 0.003 + cornerAdvance(width * PIVOT_OFFSET, 0.02) : 0.004;
  const centerGap = id === 'double' || id === 'french' ? 0.006 : 0;
  const span = width - 2 * sideClearance;
  const w = (span - centerGap) / panels;
  const centerY = clearH / 2 + 0.007;
  const articulations: OpeningArticulation[] = [];
  for (let i = 0; i < panels; i++) {
    const side = i === 0 ? -1 : 1;
    const panel = leaf(0, centerY, 0);

    // Posicionamento contínuo em torno da dobradiça / eixo / trilho (0 = fechada no batente, 1 = aberta).
    const applyPose = (f: number) => {
      const t = Math.max(0, Math.min(1, f));
      if (id === 'pivot') {
        const pivotX = -span / 2 + w * PIVOT_OFFSET;
        const arm = w * (0.5 - PIVOT_OFFSET);
        const angle = -t * (Math.PI / 2);
        panel.position.set(pivotX + arm * Math.cos(angle), centerY, -arm * Math.sin(angle));
        panel.rotation.y = angle;
      } else if (id === 'fold') {
        const angle = side * t * FOLD_ANGLE;
        const halfCos = Math.cos(t * FOLD_ANGLE);
        const halfSin = Math.sin(t * FOLD_ANGLE);
        // Pinos externos na frente e pino central no verso da chapa de 40 mm.
        const pitch = w * halfCos + 0.04 * halfSin;
        panel.position.set(
          -span / 2 + (i + 0.5) * pitch,
          centerY,
          w * halfSin / 2 + 0.02 * (1 - halfCos),
        );
        panel.rotation.y = angle;
      } else if (id === 'barn') {
        panel.position.set(-cut.w * t, centerY, slidingZ);
        panel.rotation.y = 0;
      } else if (id === 'patio') {
        const closedX = side * w / 2;
        const openX = -w / 2;
        panel.position.set(i === 0 ? openX : closedX + (openX - closedX) * t, centerY, side * 0.021);
        panel.rotation.y = 0;
      } else {
        // Portas de abrir (single, double, french, vented): dobradiça na quina externa do batente (sem sobreposição ao fechar).
        const hingeX = side * (span / 2);
        const hingeZ = 0.02;
        const theta = side * t * (Math.PI / 2);
        const lx = -side * (w / 2);
        const lz = -0.02;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        panel.position.set(
          hingeX + lx * cos + lz * sin,
          centerY,
          hingeZ - lx * sin + lz * cos,
        );
        panel.rotation.y = theta;
      }
    };

    applyPose(initialOpenFactor);
    if (id !== 'patio' || i === 1) {
      articulations.push({ target: panel, apply: applyPose });
    }

    if (id === 'french' || id === 'patio' || id === 'vented') {
      framed(panel, w, clearH, id === 'vented');
    } else {
      box(panel, 'wood', w, clearH, 0.04, 0, 0, 0);
      if (id === 'pivot') {
        for (let n = 1; n <= 8; n++) {
          box(panel, 'trim', 0.009, clearH, 0.044, w * (n / 15 - 0.5), 0, 0);
        }
      }
      if (id === 'double' || id === 'fold') {
        box(panel, 'trim', w * 0.79, clearH * 0.88, 0.047, 0, 0, 0);
        box(panel, 'wood', w * 0.73, clearH * 0.85, 0.05, 0, 0, 0);
      }
      if (id === 'barn') {
        for (const edge of [-1, 1]) {
          const x = edge * w * 0.38;
          box(panel, 'metal', 0.035, 0.125, 0.015, x, clearH / 2 - 0.022, 0.034);
          box(panel, 'metal', 0.024, 0.04, 0.007, x, clearH / 2 - 0.05, 0.0235);
        }
      }
    }
    if ((id === 'fold' && !i) || (id === 'patio' && !i)) continue;
    const pull = id === 'pivot' || id === 'barn' || id === 'patio';
    const gripX = (id === 'fold' || id === 'patio' ? 1 : -side) * (w / 2 - Math.min(0.065, w * 0.23));
    const gripY = Math.min(0.98, centerY) - centerY;
    const gripH = pull ? Math.min(id === 'pivot' ? 0.84 : 0.28, clearH / 2) : 0.03;
    // Na face que corre rente à parede ou ao vidro fixo o puxador é embutido.
    const sliding = id === 'barn' || id === 'patio';
    box(panel, 'metal', 0.032, 0.04, sliding ? 0.054 : 0.085, gripX, gripY, sliding ? 0.015 : 0);
    for (const face of [-1, 1]) {
      if (sliding && face === -1) {
        box(panel, 'metal', 0.028, gripH, 0.002, gripX, gripY, id === 'barn' ? -0.02 : -0.005);
        continue;
      }
      box(panel, 'metal', pull ? 0.024 : Math.min(w * 0.33, 0.115), gripH, 0.024, gripX, gripY, face * 0.044);
    }
  }
  parent.userData.openingArticulations = articulations;
  parent.userData.coupledLeaves = id === 'fold';
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  along, bounds, cutWallTargets, defaultItemElevation, edges, HEIGHT, isStructuralKind, locateOpenings,
  wallInwardNormal, wallSegments, wallTargetMaterialId, WALL,
  type Item, type Point, type Shape, type SurfaceSelection, type WallTarget,
} from './plan';
import { getFloorMaterial, getWallMaterial, type MaterialOption } from './materials';
import { FLORENCA_AERIAL_TOP, parseFlorencaModelId } from './florencaCatalog';
import {
  buildFlorenca3D, buildStandaloneCooktop3D, buildStandaloneDepurador3D,
  buildStandaloneElectricOven3D, buildStandaloneInoxSink3D, buildStandaloneMicrowave3D,
  FURNITURE_BACK_BOARD_COLOR,
} from './florencaModels';
import { resolveSceneDoorLimits } from './doorCollision';
import { RODRIGO } from './personModel';
import { addOpeningModel } from './openingModels';
import { openingDefaults } from './openingCatalog';
import { createMaterialTexture } from './textures';

const oak = 0xc99563;
const ivory = 0xf3efe6;
const slate = 0x364153;
const walnut = 0x855f45;
const fabric = 0x829cb0;

function box(parent: THREE.Object3D, color: number, w: number, h: number, d: number,
  x: number, y: number, z: number, radius = 0, roughness = 0.8) {
  const geo = radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness }));
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addEdges(parent: THREE.Object3D, mesh: THREE.Mesh, opacity = 0.14, color = 0x364559) {
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
  );
  edges.position.copy(mesh.position);
  parent.add(edges);
}

function createSurfaceMaterial(
  option: MaterialOption,
  width: number,
  height: number,
  uv?: { alongStart: number; yBottom: number; flipX?: boolean },
) {
  const texture = createMaterialTexture(option, width, height, uv);
  return new THREE.MeshStandardMaterial({
    color: texture ? 0xffffff : option.color,
    map: texture ?? null,
    roughness: option.roughness,
  });
}

function addWallEdges(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  yBottom: number,
  drawLeft: boolean,
  drawRight: boolean,
  opacity = 0.14,
  color = 0x364559,
) {
  const verts: number[] = [];
  const y0 = yBottom;
  const y1 = yBottom + h;
  const x0 = -w / 2;
  const x1 = w / 2;
  const z0 = -d / 2;
  const z1 = d / 2;
  // Desenha apenas arestas verticais nas extremidades reais da parede, nunca nos cortes de janelas/portas.
  for (const z of [z0, z1]) {
    if (drawLeft) verts.push(x0, y0, z, x0, y1, z);
    if (drawRight) verts.push(x1, y0, z, x1, y1, z);
  }
  if (!verts.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  parent.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity })));
}

function wallBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  posOption: MaterialOption,
  negOption: MaterialOption,
  alongStart?: number,
) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const posUv = alongStart !== undefined ? { alongStart, yBottom: y, flipX: false } : undefined;
  const negUv = alongStart !== undefined ? { alongStart, yBottom: y, flipX: true } : undefined;
  const posMat = createSurfaceMaterial(posOption, w, h, posUv);
  let material: THREE.Material | THREE.Material[] = posMat;
  if (posOption.id !== negOption.id || alongStart !== undefined) {
    const negMat = createSurfaceMaterial(negOption, w, h, negUv);
    const edgeMat = new THREE.MeshStandardMaterial({ color: posOption.color, roughness: posOption.roughness });
    material = [edgeMat, edgeMat, edgeMat, edgeMat, posMat, negMat];
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function markItemPickable(
  root: THREE.Object3D,
  itemId: string,
  itemGroup: THREE.Group,
  pickables: THREE.Mesh[],
) {
  const surface: PickableSurface = { kind: 'item', itemId };
  root.traverse(node => {
    if (node instanceof THREE.Mesh && !node.userData.collisionIgnore) {
      node.userData.surface = surface;
      node.userData.itemGroup = itemGroup;
      pickables.push(node);
    }
  });
}

function markOpeningPickable(
  root: THREE.Object3D,
  openingId: string,
  openingGroup: THREE.Group,
  pickables: THREE.Mesh[],
) {
  const surface: PickableSurface = { kind: 'opening', openingId };
  root.traverse(node => {
    if (node instanceof THREE.Mesh) {
      node.userData.surface = surface;
      node.userData.openingGroup = openingGroup;
      pickables.push(node);
    }
  });
}

function addSelectionOutline(parent: THREE.Object3D, w: number, d: number, y = 0.012) {
  const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.06, 0.02, d + 0.06));
  const outline = new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({ color: 0x2469e6 }),
  );
  outline.position.set(0, y, 0);
  parent.add(outline);
  return outline;
}

export function furnishing(parent: THREE.Object3D, item: Item, fullHeight = true) {
  const { w, d, kind } = item;
  const root = new THREE.Group();
  root.position.set(item.x, 0, item.y);
  root.rotation.y = -item.rotation * Math.PI / 180;
  parent.add(root);
  const elevation = item.elevation ?? defaultItemElevation(kind);
  const group = new THREE.Group();
  group.position.y = elevation;
  root.add(group);
  const part = box.bind(null, group);
  function legs(height: number, color: number) {
    for (const x of [-w * 0.41, w * 0.41]) {
      for (const z of [-d * 0.39, d * 0.39]) part(color, 0.055, height, 0.055, x, 0, z);
    }
  }
  switch (kind) {
    case 'sofa':
    case 'armchair': {
      const n = kind === 'sofa' ? 3 : 1;
      const color = n > 1 ? fabric : 0xc49365;
      const arm = w * (n > 1 ? 0.065 : 0.155);
      const cushion = (w - arm * 2) / n;
      legs(0.16, walnut);
      part(color, w, 0.22, d, 0, 0.12, 0, 0.05);
      for (const side of [-1, 1]) part(color, arm, 0.54, d, side * (w - arm) / 2, 0.15, 0, 0.06);
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 - n / 2) * cushion;
        part(color, cushion * 0.99, 0.2, d * 0.76, x, 0.32, 0.12 * d, 0.07);
        part(color, cushion * 0.99, 0.61, d * 0.26, x, 0.29, -0.36 * d, 0.07).rotation.x = -0.08;
      }
      if (n > 1) for (const side of [-1, 1]) {
        part(side === 1 ? ivory : 0xeab884, w * 0.155, 0.39, 0.16, side * w * 0.32, 0.51, -d * 0.09, 0.07)
          .rotation.set(-0.32, side * -0.35, side * 0.12);
      }
      break;
    }
    case 'sofaL': {
      const seatD = Math.min(0.95, d * 0.52);
      const chaiseW = Math.min(1.0, w * 0.38);
      part(fabric, w, 0.38, seatD, 0, 0.08, -d / 2 + seatD / 2, 0.05);
      part(fabric, w, 0.74, 0.22, 0, 0.1, -d / 2 + 0.11, 0.05);
      part(fabric, chaiseW, 0.38, d - seatD, w / 2 - chaiseW / 2, 0.08, seatD / 2, 0.05);
      part(fabric, 0.16, 0.56, d, w / 2 - 0.08, 0.08, 0, 0.05);
      part(fabric, 0.16, 0.56, seatD, -w / 2 + 0.08, 0.08, -d / 2 + seatD / 2, 0.05);
      break;
    }
    case 'puff':
      part(0xc49365, w, item.h ?? 0.44, d, 0, 0, 0, 0.08);
      break;
    case 'bed':
    case 'singleBed':
    case 'bunkBed': {
      const single = kind !== 'bed';
      part(walnut, w, 0.24, d, 0, 0, 0, 0.035);
      part(walnut, w, kind === 'bunkBed' ? (item.h ?? 1.72) : 0.91, d * 0.06, 0, 0, -d * 0.47, 0.035);
      part(ivory, w * 0.99, 0.25, d * 0.93, 0, 0.24, d * 0.03, 0.07);
      for (const x of (single ? [0] : [-0.24, 0.24])) {
        part(0xfffdf6, w * (single ? 0.62 : 0.43), 0.17, d * 0.2, x * w, 0.49, -d * 0.32, 0.08);
      }
      part(0x9baea4, w, 0.19, d * 0.69, 0, 0.4, d * 0.155, 0.068);
      part(0x597774, w, 0.055, d * 0.19, 0, 0.585, d * 0.34, 0.03);
      if (kind === 'bunkBed') {
        const topH = item.h ?? 1.72;
        part(walnut, w, topH, d * 0.06, 0, 0, d * 0.47, 0.03);
        part(walnut, w, 0.16, d, 0, topH * 0.62, 0, 0.03);
        part(ivory, w * 0.94, 0.2, d * 0.9, 0, topH * 0.62 + 0.16, 0, 0.05);
      }
      break;
    }
    case 'crib': {
      const h = item.h ?? 0.95;
      part(oak, w, 0.12, d, 0, 0.22, 0);
      part(ivory, w * 0.9, 0.14, d * 0.9, 0, 0.34, 0, 0.04);
      for (const sx of [-1, 1]) {
        part(oak, 0.04, h, d, sx * (w / 2 - 0.02), 0, 0);
      }
      for (const sz of [-1, 1]) {
        part(oak, w, 0.05, 0.04, 0, h - 0.05, sz * (d / 2 - 0.02));
      }
      break;
    }
    case 'table':
    case 'coffee':
    case 'sideTable': {
      const height = item.h ?? (kind === 'table' ? 0.75 : kind === 'sideTable' ? 0.55 : 0.4);
      legs(height, kind === 'table' ? walnut : slate);
      part(oak, w, 0.07, d, 0, height - 0.05, 0, 0.03);
      if (kind === 'coffee') {
        part(slate, w * 0.26, 0.033, d * 0.54, -w * 0.18, height + 0.02, 0).rotation.y = -0.12;
        part(ivory, w * 0.23, 0.025, d * 0.47, -w * 0.18, height + 0.054, 0);
      }
      break;
    }
    case 'roundTable': {
      const height = item.h ?? 0.76;
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(w / 2, w / 2, 0.06, 28),
        new THREE.MeshStandardMaterial({ color: oak, roughness: 0.72 }),
      );
      top.scale.set(1, 1, d / w);
      top.position.set(0, height - 0.03, 0);
      top.castShadow = true;
      top.receiveShadow = true;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.22, height - 0.06, 20),
        new THREE.MeshStandardMaterial({ color: walnut, roughness: 0.8 }),
      );
      base.position.set(0, (height - 0.06) / 2, 0);
      base.castShadow = true;
      group.add(top, base);
      break;
    }
    case 'chair':
      legs(0.43, walnut);
      part(fabric, w, 0.11, d, 0, 0.39, 0, 0.045);
      part(fabric, w, 0.48, d * 0.15, 0, 0.45, -d * 0.43, 0.04);
      break;
    case 'stool': {
      const h = item.h ?? 0.72;
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(w / 2, w / 2, 0.07, 20),
        new THREE.MeshStandardMaterial({ color: oak, roughness: 0.75 }),
      );
      seat.position.set(0, h - 0.035, 0);
      seat.castShadow = true;
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.05, h - 0.07, 14),
        new THREE.MeshStandardMaterial({ color: slate, roughness: 0.6 }),
      );
      leg.position.set(0, (h - 0.07) / 2, 0);
      leg.castShadow = true;
      group.add(seat, leg);
      break;
    }
    case 'officeChair':
      part(slate, w * 0.75, 0.06, 0.08, 0, 0.04, 0);
      part(slate, 0.08, 0.06, d * 0.75, 0, 0.04, 0);
      part(slate, 0.08, 0.36, 0.08, 0, 0.08, 0);
      part(0x3a4759, w * 0.85, 0.1, d * 0.8, 0, 0.43, 0, 0.04);
      part(0x3a4759, w * 0.82, 0.56, d * 0.16, 0, 0.48, -d * 0.36, 0.04);
      break;
    case 'desk': {
      const bodyH = item.h ? Math.min(0.7, item.h * 0.55) : 0.45;
      part(oak, w, bodyH, d, 0, 0.02, 0, 0.022);
      part(FURNITURE_BACK_BOARD_COLOR, Math.max(0.06, w - 0.024), Math.max(0.06, bodyH - 0.02), 0.004, 0, 0.03, -d / 2 - 0.002, 0, 0.92).userData.furnitureBackBoard = true;
      part(slate, w * 0.22, 0.1, d * 0.45, 0, 0.47, 0);
      part(0x222d3f, w * 0.78, w * 0.44, 0.06, 0, 0.55, 0, 0.02);
      break;
    }
    case 'workDesk': {
      const h = item.h ?? 0.75;
      legs(h, slate);
      part(oak, w, 0.05, d, 0, h - 0.05, 0, 0.015);
      part(0x263142, Math.min(0.65, w * 0.45), 0.36, 0.03, 0, h + 0.08, -d * 0.25, 0.01);
      part(slate, 0.06, 0.12, 0.06, 0, h, -d * 0.25);
      break;
    }
    case 'vanity': {
      const h = item.h ?? 0.78;
      legs(h, walnut);
      part(ivory, w, 0.16, d, 0, h - 0.16, 0, 0.015);
      part(0xb7d4e6, w * 0.56, 0.58, 0.03, 0, h, -d * 0.44, 0.01);
      break;
    }
    case 'sideboard': {
      const h = item.h ?? 0.82;
      legs(0.18, walnut);
      part(oak, w, h - 0.18, d, 0, 0.18, 0, 0.015);
      part(FURNITURE_BACK_BOARD_COLOR, Math.max(0.06, w - 0.024), Math.max(0.06, h - 0.2), 0.004, 0, 0.19, -d / 2 - 0.002, 0, 0.92).userData.furnitureBackBoard = true;
      for (const x of [-0.32, 0, 0.32]) part(ivory, w * 0.3, (h - 0.24) * 0.86, 0.02, w * x, 0.22, d / 2);
      break;
    }
    case 'bookshelf': {
      const h = item.h ?? 1.95;
      part(walnut, 0.04, h, d, -w / 2 + 0.02, 0, 0);
      part(walnut, 0.04, h, d, w / 2 - 0.02, 0, 0);
      const innerBackMat = new THREE.MeshStandardMaterial({ color: walnut, roughness: 0.78 });
      const backBoardMat = new THREE.MeshStandardMaterial({
        name: 'furniture-back-board',
        color: FURNITURE_BACK_BOARD_COLOR,
        roughness: 0.92,
        metalness: 0,
      });
      const backPanel = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, 0.02),
        [innerBackMat, innerBackMat, innerBackMat, innerBackMat, innerBackMat, backBoardMat],
      );
      backPanel.position.set(0, h / 2, -d / 2 + 0.01);
      backPanel.castShadow = true;
      backPanel.receiveShadow = true;
      backPanel.userData.furnitureBackBoard = true;
      group.add(backPanel);
      for (let i = 0; i < 6; i++) {
        part(oak, w, 0.035, d, 0, i * ((h - 0.04) / 5), 0);
      }
      break;
    }
    case 'wardrobe': {
      const h = item.h ?? 2.2;
      part(0xd4c7b8, w, h, d, 0, 0, 0, 0.01);
      part(FURNITURE_BACK_BOARD_COLOR, Math.max(0.06, w - 0.024), Math.max(0.06, h - 0.02), 0.004, 0, 0.01, -d / 2 - 0.002, 0, 0.92).userData.furnitureBackBoard = true;
      for (const x of [-0.33, 0, 0.33]) {
        part(ivory, w * 0.31, h * 0.94, 0.02, w * x, 0.04, d / 2);
      }
      break;
    }
    case 'dresser':
    case 'nightstand': {
      const h = item.h ?? (kind === 'nightstand' ? 0.54 : 0.92);
      const rows = kind === 'nightstand' ? 2 : 4;
      part(oak, w, h, d, 0, 0, 0, 0.015);
      part(FURNITURE_BACK_BOARD_COLOR, Math.max(0.06, w - 0.024), Math.max(0.06, h - 0.02), 0.004, 0, 0.01, -d / 2 - 0.002, 0, 0.92).userData.furnitureBackBoard = true;
      const dh = (h - 0.08) / rows;
      for (let i = 0; i < rows; i++) {
        part(ivory, w * 0.92, dh * 0.84, 0.02, 0, 0.04 + i * dh, d / 2);
      }
      break;
    }
    case 'cabinet': {
      const h = item.h ?? (w < 0.76 ? 0.55 : 0.86);
      part(0xc7b7a4, w, h - 0.05, d, 0, 0, 0);
      part(FURNITURE_BACK_BOARD_COLOR, Math.max(0.06, w - 0.024), Math.max(0.06, h - 0.07), 0.004, 0, 0.01, -d / 2 - 0.002, 0, 0.92).userData.furnitureBackBoard = true;
      part(oak, w, 0.05, d, 0, h - 0.05, 0);
      for (const x of [-0.25, 0.25]) part(ivory, w * 0.48, h * 0.82, 0.02, w * x, 0.07, d / 2);
      break;
    }
    case 'island': {
      const h = item.h ?? 0.9;
      part(0xcfd4d8, w * 0.92, h - 0.06, d * 0.82, 0, 0, -d * 0.06);
      part(ivory, w, 0.06, d, 0, h - 0.06, 0, 0.015);
      break;
    }
    case 'fridge': {
      const h = item.h ?? 1.82;
      part(0xd4dce2, w, h, d, 0, 0, 0, 0.02);
      part(0xbfc8d0, w * 0.98, 0.02, d + 0.01, 0, h * 0.65, 0);
      part(slate, 0.025, 0.34, 0.03, w * 0.38, h * 0.72, d / 2 + 0.015);
      part(slate, 0.025, 0.45, 0.03, w * 0.38, h * 0.34, d / 2 + 0.015);
      break;
    }
    case 'sink':
      part(ivory, w, 0.83, d, 0, 0, 0);
      part(FURNITURE_BACK_BOARD_COLOR, Math.max(0.06, w - 0.024), 0.81, 0.004, 0, 0.01, -d / 2 - 0.002, 0, 0.92).userData.furnitureBackBoard = true;
      part(0xccd3d6, w, 0.055, d, 0, 0.83, 0);
      part(0x8a9da9, w * 0.57, 0.026, d * 0.72, -w * 0.09, 0.88, 0, 0.01);
      part(slate, 0.04, 0.23, 0.04, -w * 0.09, 0.88, d * 0.41);
      part(slate, 0.04, 0.04, d * 0.36, -w * 0.09, 1.09, d * 0.26);
      break;
    case 'stove':
      part(0xb9c4cb, w, 0.85, d, 0, 0, 0);
      part(slate, w, 0.045, d, 0, 0.85, 0);
      for (const a of [-0.24, 0.24]) for (const b of [-0.24, 0.24]) {
        part(0x75808d, w * 0.33, 0.027, d * 0.33, w * a, 0.895, d * b, 0.01);
      }
      break;
    case 'cooktop':
      buildStandaloneCooktop3D(group, w, d, item.h);
      break;
    case 'rangeHood':
      buildStandaloneDepurador3D(group, w, d, item.h);
      break;
    case 'electricOven':
      buildStandaloneElectricOven3D(group, w, d, item.h);
      break;
    case 'microwave':
      buildStandaloneMicrowave3D(group, w, d, item.h);
      break;
    case 'inoxSink':
      buildStandaloneInoxSink3D(group, w, d, item.h);
      break;
    case 'washer': {
      const h = item.h ?? 0.86;
      part(0xf2f4f7, w, h, d, 0, 0, 0, 0.02);
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(w * 0.29, w * 0.29, 0.03, 20),
        new THREE.MeshStandardMaterial({ color: 0x627385, roughness: 0.35 }),
      );
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, h * 0.48, d / 2 + 0.01);
      group.add(drum);
      break;
    }
    case 'laundryTub':
      part(0xdce2e7, w, 0.84, d, 0, 0, 0, 0.02);
      part(0x9fb0bd, w * 0.78, 0.04, d * 0.74, 0, 0.82, 0);
      break;
    case 'toilet':
      part(0xfdfdfd, w, 0.45, d, 0, 0, 0, 0.18);
      part(ivory, w, 0.73, d * 0.28, 0, 0, -d * 0.36, 0.045);
      break;
    case 'bathSink':
      part(oak, w, 0.76, d, 0, 0, 0, 0.015);
      part(0xf6f8fa, w, 0.07, d, 0, 0.76, 0, 0.015);
      part(0xb0bfc9, w * 0.58, 0.03, d * 0.56, 0, 0.82, 0, 0.01);
      part(slate, 0.035, 0.16, 0.035, 0, 0.83, -d * 0.34);
      break;
    case 'shower': {
      part(0xe4eaee, w, 0.06, d, 0, 0, 0);
      const glassMat = new THREE.MeshStandardMaterial({ color: 0xaed7e8, transparent: true, opacity: 0.32, roughness: 0.15 });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 2.0, 0.02), glassMat);
      panel.position.set(0, 1.0, d / 2 - 0.01);
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.0, d), glassMat);
      sidePanel.position.set(w / 2 - 0.01, 1.0, 0);
      group.add(panel, sidePanel);
      break;
    }
    case 'bathtub':
      part(0xf7f9fa, w, 0.56, d, 0, 0, 0, 0.08);
      part(0xcfe4f0, w * 0.86, 0.04, d * 0.76, 0, 0.53, 0, 0.04);
      break;
    case 'rug':
      part(0xd9cfc1, w, 0.014, d, 0, 0, 0, 0.004, 0.96).castShadow = false;
      break;
    case 'person': {
      // Silhueta provisória. Mantém seleção e obstáculos até o GLB estar pronto.
      const scale = (item.h ?? RODRIGO.height) / RODRIGO.height;
      const figure = new THREE.Group();
      figure.scale.setScalar(scale);
      group.add(figure);
      const block = box.bind(null, figure);
      for (const side of [-1, 1]) {
        block(0x232d40, 0.16, 0.99, 0.23, side * 0.1, 0, 0, 0.06);
        block(0xc28a70, 0.105, 0.61, 0.13, side * 0.246, 0.8, 0.04, 0.048);
      }
      block(0x191c25, 0.43, 0.57, 0.25, 0, 0.95, 0, 0.09);
      block(0xc28a70, 0.17, 0.26, 0.19, 0, 1.5, 0, 0.075);
      block(0x56382a, 0.36, 0.025, 0.34, 0, 1.73, 0, 0.01);
      block(0x56382a, 0.18, RODRIGO.heightWithHat - 1.74, 0.22, 0, 1.74, 0, 0.038);
      break;
    }
    case 'plant': {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.33, w * 0.23, 0.4, 20),
        new THREE.MeshStandardMaterial({ color: ivory }));
      pot.position.y = 0.2;
      pot.castShadow = true;
      group.add(pot);
      for (let i = 0; i < 12; i++) {
        const angle = i * 2.4;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8),
          new THREE.MeshStandardMaterial({ color: [0x416f50, 0x739155, 0x527a67][i % 3] }));
        leaf.scale.set(w * 0.115, 0.32, d * 0.065);
        leaf.position.set(Math.sin(angle) * w * 0.17, 0.58 + i * 0.024, Math.cos(angle) * d * 0.17);
        leaf.rotation.order = 'YXZ';
        leaf.rotation.set(0.94 - i * 0.062, angle, 0);
        leaf.castShadow = true;
        group.add(leaf);
      }
      break;
    }
    case 'pillar': {
      const rawH = item.h ?? HEIGHT;
      const colH = fullHeight ? rawH : Math.min(rawH, 1.05);
      const col = part(0xe9e7e0, w, colH + 0.15, d, 0, -0.15, 0, 0, 0.9);
      addEdges(group, col, 0.18);
      part(0x3c4b60, w, 0.025, d, 0, colH, 0, 0, 0.85);
      break;
    }
    case 'stairs': {
      const rawH = item.h ?? HEIGHT;
      const totalH = fullHeight ? rawH : Math.min(rawH, 1.05);
      const steps = Math.max(6, Math.round(d / 0.27));
      const treadD = d / steps;
      const riserH = totalH / steps;
      for (let i = 0; i < steps; i++) {
        const stepH = (i + 1) * riserH;
        const z = d / 2 - (i + 0.5) * treadD;
        part(0xe5e2da, w, Math.max(0.04, stepH - 0.035), treadD, 0, 0, z, 0, 0.88);
        part(oak, w + 0.01, 0.04, treadD + 0.015, 0, Math.max(0, stepH - 0.04), z, 0.005, 0.72);
      }
      const railH = 0.85;
      for (const side of [-1, 1]) {
        const sx = side * (w / 2 - 0.03);
        part(walnut, 0.04, railH, 0.04, sx, 0, d / 2 - 0.04);
        part(walnut, 0.04, railH, 0.04, sx, totalH, -d / 2 + 0.04);
        const slope = Math.hypot(d, totalH);
        const rail = part(walnut, 0.04, 0.045, slope, sx, totalH / 2 + railH - 0.02, 0);
        rail.rotation.x = Math.atan2(totalH, d);
      }
      break;
    }
  }
  return root;
}

function addBaseboard(group: THREE.Group, inward: Point | null, length: number, thickness: number, height = 0.09) {
  const projection = 0.015;
  if (!inward) {
    box(group, 0xc7b9a9, length, height, thickness + projection * 2, 0, 0, 0, 0, 0.72);
    return;
  }
  const angle = group.rotation.y;
  const side = inward.x * Math.sin(angle) + inward.y * Math.cos(angle) >= 0 ? 1 : -1;
  box(group, 0xc7b9a9, length, height, projection, 0, 0, side * (thickness + projection) / 2, 0, 0.72);
}

function resolveWallDimensions(
  shapesById: Map<string, Shape>,
  posTarget: WallTarget | null,
  negTarget: WallTarget | null,
  fullHeight: boolean,
) {
  let rawHeight = 0;
  let thickness = WALL;
  for (const target of [posTarget, negTarget]) {
    if (!target) continue;
    const shape = shapesById.get(target.shapeId);
    if (shape?.type === 'wall') {
      rawHeight = Math.max(rawHeight, shape.height ?? HEIGHT);
      thickness = shape.thickness ?? WALL;
    } else if (shape?.type === 'room') {
      rawHeight = Math.max(rawHeight, shape.ceilingHeight ?? HEIGHT);
    }
  }
  const baseH = rawHeight || HEIGHT;
  return { h: fullHeight ? baseH : Math.min(baseH, 1.05), thickness };
}

export type WallEntry = { object: THREE.Group; inward: Point | null };
export type ExternalModelBinding = {
  holder: THREE.Group;
  fallback: THREE.Group;
  item: Item;
  modelId: string;
};
export type PickableSurface =
  | { kind: 'floor'; roomId: string }
  | { kind: 'wall'; posTarget: WallTarget | null; negTarget: WallTarget | null }
  | { kind: 'item'; itemId: string }
  | { kind: 'opening'; openingId: string };

function matchesWallHighlight(
  posTarget: WallTarget | null,
  negTarget: WallTarget | null,
  selectedId?: string,
  selectedSurface?: SurfaceSelection,
  selectedWallTarget?: WallTarget,
  shapesById?: Map<string, Shape>,
) {
  const targets = [posTarget, negTarget].filter((t): t is WallTarget => Boolean(t));
  if (!targets.length) return false;
  if (selectedWallTarget && targets.some(t => t.shapeId === selectedWallTarget.shapeId && t.side === selectedWallTarget.side)) {
    return true;
  }
  if (selectedId && targets.some(t => t.shapeId === selectedId && shapesById?.get(t.shapeId)?.type === 'wall')) {
    return true;
  }
  if (selectedSurface?.kind === 'wall') {
    return targets.some(t => t.shapeId === selectedSurface.shapeId && t.side === selectedSurface.side);
  }
  if (selectedSurface?.kind === 'room-walls') {
    return targets.some(t => t.shapeId === selectedSurface.roomId);
  }
  return false;
}

function markWallPickable(
  mesh: THREE.Mesh,
  posTarget: WallTarget | null,
  negTarget: WallTarget | null,
  pickables: THREE.Mesh[],
) {
  if (!posTarget && !negTarget) return;
  mesh.userData.surface = { kind: 'wall', posTarget, negTarget } satisfies PickableSurface;
  pickables.push(mesh);
}

export function buildModel(
  shapes: Shape[],
  fullHeight: boolean,
  showItems: boolean,
  selectedSurface?: SurfaceSelection,
  selectedId?: string,
  selectedWallTarget?: WallTarget,
) {
  const model = new THREE.Group();
  const walls: WallEntry[] = [];
  const pickables: THREE.Mesh[] = [];
  const externalBindings: ExternalModelBinding[] = [];
  const florencaRoots = new Map<string, THREE.Group>();
  const openingRoots = new Map<string, THREE.Group>();
  const { cx, cy } = bounds(shapes);
  model.position.set(-cx, 0, -cy);
  const shapesById = new Map(shapes.map(s => [s.id, s]));
  const rooms = shapes.filter(s => s.type === 'room');
  const lines = edges(shapes);
  const cuts = locateOpenings(shapes, lines);
  for (const s of shapes) {
    if (s.type === 'item' && (showItems || isStructuralKind(s.kind))) {
      const florenca = parseFlorencaModelId(s.modelId);
      if (florenca) {
        const itemGroup = buildFlorenca3D(model, s, florenca);
        florencaRoots.set(s.id, itemGroup);
        if (selectedId === s.id) {
          addSelectionOutline(itemGroup, s.w, s.d, 0.015);
          if (florenca.module.aerial) {
            const targetH = s.h ?? florenca.module.h;
            addSelectionOutline(itemGroup, s.w, s.d, Math.max(0.8, FLORENCA_AERIAL_TOP - targetH));
          }
        }
        markItemPickable(itemGroup, s.id, itemGroup, pickables);
      } else if (s.modelId) {
        const holder = new THREE.Group();
        holder.position.set(s.x, 0, s.y);
        holder.rotation.y = -s.rotation * Math.PI / 180;
        const fallback = furnishing(new THREE.Group(), { ...s, x: 0, y: 0, rotation: 0 }, fullHeight);
        holder.add(fallback);
        if (selectedId === s.id) addSelectionOutline(holder, s.w, s.d, 0.015);
        model.add(holder);
        markItemPickable(fallback, s.id, holder, pickables);
        externalBindings.push({ holder, fallback, item: s, modelId: s.modelId });
      } else {
        const itemGroup = furnishing(model, s, fullHeight);
        if (selectedId === s.id) {
          const elev = s.elevation ?? defaultItemElevation(s.kind);
          addSelectionOutline(itemGroup, s.w, s.d, elev > 0 ? elev + 0.008 : 0.015);
        }
        markItemPickable(itemGroup, s.id, itemGroup, pickables);
      }
    }
    if (s.type !== 'room') continue;
    const slab = box(model, 0x526071, s.w, 0.13, s.d, s.x + s.w / 2, -0.15, s.y + s.d / 2, 0, 0.9);
    const floorOption = getFloorMaterial(s.floorMaterial, s.name);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(s.w, 0.02, s.d),
      createSurfaceMaterial(floorOption, s.w, s.d),
    );
    floor.position.set(s.x + s.w / 2, -0.01, s.y + s.d / 2);
    floor.castShadow = false;
    floor.receiveShadow = true;
    floor.userData.surface = { kind: 'floor', roomId: s.id } satisfies PickableSurface;
    floor.userData.slab = slab;
    model.add(floor);
    pickables.push(floor);
    const floorSelected =
      (selectedId === s.id && selectedWallTarget?.shapeId !== s.id)
      || (selectedSurface?.kind === 'floor' && selectedSurface.roomId === s.id);
    if (floorSelected) {
      const floorOutline = addSelectionOutline(model, s.w, s.d, 0.008);
      floorOutline.position.set(s.x + s.w / 2, 0.008, s.y + s.d / 2);
      floor.userData.outline = floorOutline;
    }
  }
  const segments = wallSegments(shapes, lines, cuts);
  const pointAlong = (px: number, py: number, angle: number) => px * Math.cos(angle) + py * Math.sin(angle);
  const sameLine = (a: number, b: number) => Math.abs(Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b)) < 0.02;

  for (const seg of segments) {
    const p = along(seg, seg.length / 2);
    const end = along(seg, seg.length);
    const inward = wallInwardNormal(seg, rooms);
    const { h, thickness } = resolveWallDimensions(shapesById, seg.posTarget, seg.negTarget, fullHeight);
    const group = new THREE.Group();
    group.position.set(p.x, 0, p.y);
    group.rotation.y = -seg.angle;
    const posOpt = getWallMaterial(wallTargetMaterialId(shapes, seg.posTarget ?? seg.negTarget));
    const negOpt = getWallMaterial(wallTargetMaterialId(shapes, seg.negTarget ?? seg.posTarget));
    const alongStart = pointAlong(seg.x, seg.y, seg.angle);
    const wallMesh = wallBox(group, seg.length, h + 0.15, thickness, 0, -0.15, 0, posOpt, negOpt, alongStart);
    markWallPickable(wallMesh, seg.posTarget, seg.negTarget, pickables);
    // Só desenha arestas verticais nas quinas externas reais da parede (nunca nos cortes de janelas/portas).
    const joinsLeft = segments.some(o => o !== seg && Math.hypot(along(o, o.length).x - seg.x, along(o, o.length).y - seg.y) < 0.02 && sameLine(o.angle, seg.angle))
      || cuts.some(c => Math.hypot(c.x + Math.cos(c.angle) * c.w / 2 - seg.x, c.y + Math.sin(c.angle) * c.w / 2 - seg.y) < 0.02 && sameLine(c.angle, seg.angle));
    const joinsRight = segments.some(o => o !== seg && Math.hypot(o.x - end.x, o.y - end.y) < 0.02 && sameLine(o.angle, seg.angle))
      || cuts.some(c => Math.hypot(c.x - Math.cos(c.angle) * c.w / 2 - end.x, c.y - Math.sin(c.angle) * c.w / 2 - end.y) < 0.02 && sameLine(c.angle, seg.angle));
    addWallEdges(group, seg.length, h + 0.15, thickness, -0.15, !joinsLeft, !joinsRight, 0.14, 0x364559);
    const capOffset = Math.abs(Math.sin(seg.angle)) > 0.7 ? 0.0004 : 0;
    const isSelectedWall = matchesWallHighlight(
      seg.posTarget, seg.negTarget, selectedId, selectedSurface, selectedWallTarget, shapesById,
    );
    box(group, isSelectedWall ? 0x2469e6 : 0x3c4b60, seg.length, 0.025, thickness, 0, h + capOffset, 0, 0, 0.84);
    if (isSelectedWall) {
      const wallOutline = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(seg.length + 0.014, h + 0.03, thickness + 0.02)),
        new THREE.LineBasicMaterial({ color: 0x2469e6 }),
      );
      wallOutline.position.set(0, h / 2 + 0.005, 0);
      group.add(wallOutline);
    }
    addBaseboard(group, inward, seg.length, thickness);
    model.add(group);
    walls.push({ object: group, inward });
  }
  for (const cut of cuts) {
    // Mantém a parede e o rodapé no referencial original da parede (sem +PI em flip) para alinhar textura e lado.
    const group = new THREE.Group();
    group.position.set(cut.x, 0, cut.y);
    group.rotation.y = -cut.angle;
    model.add(group);
    const startX = cut.x - Math.cos(cut.angle) * cut.w / 2;
    const startY = cut.y - Math.sin(cut.angle) * cut.w / 2;
    const alongStart = pointAlong(startX, startY, cut.angle);
    const inward = wallInwardNormal({ x: startX, y: startY, angle: cut.angle, length: cut.w }, rooms);
    walls.push({ object: group, inward });
    const rawTargets = cutWallTargets(shapes, lines, cut);
    const { h, thickness } = resolveWallDimensions(shapesById, rawTargets.posTarget, rawTargets.negTarget, fullHeight);
    const effectivePos = rawTargets.posTarget ?? rawTargets.negTarget;
    const effectiveNeg = rawTargets.negTarget ?? rawTargets.posTarget;
    const posOpt = getWallMaterial(wallTargetMaterialId(shapes, effectivePos));
    const negOpt = getWallMaterial(wallTargetMaterialId(shapes, effectiveNeg));
    const w = cut.w;
    const defaults = openingDefaults(cut.kind, cut.variant);
    // O corte não deve rebaixar a janela nem criar um vão abaixo do peitoril.
    const sill = cut.kind === 'door' ? 0 : Math.min(cut.sill ?? defaults.sill ?? 0, h);
    const top = Math.min(sill + (cut.h ?? defaults.h), h);
    const isSelectedCutWall = matchesWallHighlight(
      rawTargets.posTarget, rawTargets.negTarget, selectedId, selectedSurface, selectedWallTarget, shapesById,
    );
    if (sill > 0) {
      const sillMesh = wallBox(group, w, sill + 0.15, thickness, 0, -0.15, 0, posOpt, negOpt, alongStart);
      markWallPickable(sillMesh, rawTargets.posTarget, rawTargets.negTarget, pickables);
      addBaseboard(group, inward, w, thickness, Math.min(sill, 0.09));
    }
    if (sill >= h) {
      box(group, isSelectedCutWall ? 0x2469e6 : 0x3c4b60, w, 0.025, thickness, 0, h, 0);
      continue;
    }
    const openingRoot = new THREE.Group();
    openingRoot.rotation.y = cut.flip ? Math.PI : 0;
    group.add(openingRoot);
    addOpeningModel(openingRoot, cut, sill, top, thickness, cut.kind === 'door' ? 0 : 1);
    if (cut.kind === 'door') openingRoots.set(cut.id, openingRoot);
    const hitH = Math.max(0.1, top - sill);
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, hitH, thickness + 0.05),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    );
    hitMesh.userData.collisionIgnore = true;
    hitMesh.position.set(0, sill + hitH / 2, 0);
    openingRoot.add(hitMesh);
    markOpeningPickable(openingRoot, cut.id, group, pickables);
    if (selectedId === cut.id) {
      const outline = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.04, hitH + 0.04, thickness + 0.07)),
        new THREE.LineBasicMaterial({ color: 0x2469e6 }),
      );
      outline.position.set(0, sill + hitH / 2, 0);
      group.add(outline);
    }
    if (h > top + 0.005) {
      const headerMesh = wallBox(group, w, h - top, thickness, 0, top, 0, posOpt, negOpt, alongStart);
      markWallPickable(headerMesh, rawTargets.posTarget, rawTargets.negTarget, pickables);
      box(group, isSelectedCutWall ? 0x2469e6 : 0x3c4b60, w, 0.025, thickness, 0, h, 0);
    }
  }
  const constrainedDoors = resolveSceneDoorLimits({
    model,
    florencaRoots,
    openingRoots,
    wallGroups: walls.map(w => w.object),
  });
  return { model, walls, pickables, externalBindings, florencaRoots, openingRoots, constrainedDoors, offset: { cx, cy } };
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { along, bounds, edges, HEIGHT, locateOpenings, wallPieces, WALL, type Item, type Shape } from './plan';

const oak = 0xc99563;
const ivory = 0xf3efe6;
const slate = 0x364153;
const walnut = 0x855f45;
const fabric = 0x829cb0;

function box(parent: THREE.Object3D, color: number, w: number, h: number, d: number,
  x: number, y: number, z: number, radius = 0) {
  const geo = radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function furnishing(parent: THREE.Object3D, item: Item) {
  const { w, d, kind } = item;
  const group = new THREE.Group();
  group.position.set(item.x, 0, item.y);
  group.rotation.y = -item.rotation * Math.PI / 180;
  parent.add(group);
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
    case 'bed':
      part(walnut, w, 0.24, d, 0, 0, 0, 0.035);
      part(walnut, w, 0.91, d * 0.06, 0, 0, -d * 0.47, 0.035);
      part(ivory, w * 0.99, 0.25, d * 0.93, 0, 0.24, d * 0.03, 0.07);
      for (const x of [-0.24, 0.24]) part(0xfffdf6, w * 0.43, 0.17, d * 0.2, x * w, 0.49, -d * 0.32, 0.08);
      part(0x9baea4, w, 0.19, d * 0.69, 0, 0.4, d * 0.155, 0.068);
      part(0x597774, w, 0.055, d * 0.19, 0, 0.585, d * 0.34, 0.03);
      break;
    case 'table':
    case 'coffee': {
      const height = kind === 'table' ? 0.75 : 0.4;
      legs(height, kind === 'table' ? walnut : slate);
      part(oak, w, 0.07, d, 0, height - 0.05, 0, 0.03);
      if (kind === 'coffee') {
        part(slate, w * 0.26, 0.033, d * 0.54, -w * 0.18, height + 0.02, 0).rotation.y = -0.12;
        part(ivory, w * 0.23, 0.025, d * 0.47, -w * 0.18, height + 0.054, 0);
      }
      break;
    }
    case 'chair':
      legs(0.43, walnut);
      part(fabric, w, 0.11, d, 0, 0.39, 0, 0.045);
      part(fabric, w, 0.48, d * 0.15, 0, 0.45, -d * 0.43, 0.04);
      break;
    case 'desk':
      part(oak, w, 0.45, d, 0, 0.02, 0, 0.022);
      part(slate, w * 0.22, 0.1, d * 0.45, 0, 0.47, 0);
      part(0x222d3f, w * 0.78, w * 0.44, 0.06, 0, 0.55, 0, 0.02);
      break;
    case 'cabinet': {
      const h = w < 0.76 ? 0.55 : 0.86;
      part(0xc7b7a4, w, h - 0.05, d, 0, 0, 0);
      part(oak, w, 0.05, d, 0, h - 0.05, 0);
      for (const x of [-0.25, 0.25]) part(ivory, w * 0.48, h * 0.82, 0.02, w * x, 0.07, d / 2);
      break;
    }
    case 'sink':
      part(ivory, w, 0.83, d, 0, 0, 0);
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
    case 'toilet':
      part(0xfdfdfd, w, 0.45, d, 0, 0, 0, 0.18);
      part(ivory, w, 0.73, d * 0.28, 0, 0, -d * 0.36, 0.045);
      break;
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
    }
  }
}

export function buildModel(shapes: Shape[], fullHeight: boolean, showItems: boolean) {
  const model = new THREE.Group();
  const { cx, cy } = bounds(shapes);
  model.position.set(-cx, 0, -cy);
  const h = fullHeight ? HEIGHT : 1.05;
  const lines = edges(shapes);
  const cuts = locateOpenings(shapes, lines);
  for (const s of shapes) {
    if (s.type === 'item' && showItems) furnishing(model, s);
    if (s.type !== 'room') continue;
    const tile = /cozinha|banheiro|lavanderia/i.test(s.name);
    box(model, 0x657486, s.w, 0.14, s.d, s.x + s.w / 2, -0.15, s.y + s.d / 2);
    const floor = box(model, tile ? 0xe2e7e9 : 0xe4c5a4, s.w, 0.02, s.d, s.x + s.w / 2, -0.02, s.y + s.d / 2);
    floor.castShadow = false;
    const joints: number[] = [];
    const count = Math.min(72, Math.round(s.d / (tile ? 0.6 : 0.22)));
    for (let i = 1; i < count; i++) {
      const z = s.y + i * s.d / count;
      joints.push(s.x, 0.002, z, s.x + s.w, 0.002, z);
    }
    if (tile) for (let i = 0.6; i < s.w; i += 0.6) {
      joints.push(s.x + i, 0.002, s.y, s.x + i, 0.002, s.y + s.d);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(joints, 3));
    model.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
      color: tile ? 0x929da6 : 0x885735, transparent: true, opacity: 0.22,
    })));
  }
  for (const line of wallPieces(lines, cuts)) {
    const p = along(line, line.length / 2);
    box(model, 0xf2f1eb, line.length, h + 0.15, WALL, p.x, -0.15, p.y).rotation.y = -line.angle;
    box(model, 0x3c4b60, line.length, 0.025, WALL, p.x, h, p.y).rotation.y = -line.angle;
    box(model, 0xc7b9a9, line.length, 0.09, WALL + 0.03, p.x, 0, p.y).rotation.y = -line.angle;
  }
  for (const cut of cuts) {
    const group = new THREE.Group();
    group.position.set(cut.x, 0, cut.y);
    group.rotation.y = -cut.angle + (cut.flip ? Math.PI : 0);
    model.add(group);
    const w = cut.w;
    const isDoor = cut.kind === 'door';
    const sill = isDoor ? 0 : Math.min(0.9, h * 0.52);
    const top = Math.min(2.12, h);
    if (sill) {
      box(group, 0xf2f1eb, w, sill + 0.15, WALL, 0, -0.15, 0);
      box(group, slate, w, 0.045, 0.18, 0, sill, 0);
      const glass = box(group, 0x93cce3, w, top - sill, 0.03, 0, sill, 0);
      glass.material.transparent = true;
      glass.material.opacity = 0.5;
      glass.castShadow = false;
      box(group, slate, 0.04, top - sill, 0.065, 0, sill, 0);
      box(group, slate, w, 0.045, 0.08, 0, top - 0.045, 0);
    } else {
      box(group, oak, w, 0.14, WALL, 0, -0.14, 0);
      box(group, oak, 0.048, top, w - 0.04, -w / 2 + 0.035, 0, w / 2, 0.01);
      box(group, slate, 0.12, 0.04, 0.04, -w / 2 + 0.035, 0.86, w - 0.12);
    }
    for (const side of [-1, 1]) {
      box(group, isDoor ? walnut : slate, 0.04, top - sill, 0.17, (w / 2 - 0.02) * side, sill, 0);
    }
    if (h > top) {
      box(group, ivory, w, h - top, WALL, 0, top, 0);
      box(group, 0x3c4b60, w, 0.025, WALL, 0, h, 0);
    }
  }
  return model;
}

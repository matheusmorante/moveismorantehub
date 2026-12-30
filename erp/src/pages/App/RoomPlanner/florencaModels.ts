import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Item } from './plan';
import {
  type FlorencaFinish, type FlorencaFinishSpec, type FlorencaModuleId,
  type ParsedFlorencaModel,
} from './florencaCatalog';

const woodTextureCache = new Map<FlorencaFinish, THREE.CanvasTexture | null>();

function getWoodTexture(palette: FlorencaFinishSpec): THREE.CanvasTexture | null {
  if (woodTextureCache.has(palette.id)) return woodTextureCache.get(palette.id)!;
  if (typeof document === 'undefined') {
    woodTextureCache.set(palette.id, null);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    woodTextureCache.set(palette.id, null);
    return null;
  }
  ctx.fillStyle = palette.woodHex;
  ctx.fillRect(0, 0, 256, 256);

  // Veios suaves verticais inspirados na madeira Canary e Angelin da linha Florença.
  for (let i = 0; i < 68; i++) {
    const x = (i * 19.7) % 256;
    const width = 1 + (i % 3) * 0.9;
    ctx.fillStyle = i % 2 === 0 ? `${palette.woodDarkHex}26` : '#ffffff14';
    ctx.fillRect(x, 0, width, 256);
  }
  ctx.strokeStyle = `${palette.woodDarkHex}22`;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 16; i++) {
    const bx = i * 16 + 4;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.bezierCurveTo(bx + 3, 85, bx - 3, 170, bx + 1, 256);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  woodTextureCache.set(palette.id, texture);
  return texture;
}

type MaterialSet = {
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  door: THREE.MeshStandardMaterial;
  foot: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  inox: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  blackGlass: THREE.MeshStandardMaterial;
  applianceBody: THREE.MeshStandardMaterial;
  ovenGlow: THREE.MeshStandardMaterial;
  led: THREE.MeshStandardMaterial;
  seam: THREE.MeshStandardMaterial;
};

function createMaterials(palette: FlorencaFinishSpec): MaterialSet {
  const woodTex = getWoodTexture(palette);
  return {
    wood: new THREE.MeshStandardMaterial({
      color: woodTex ? 0xffffff : palette.wood,
      map: woodTex ?? undefined,
      roughness: 0.62,
      metalness: 0.04,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: palette.woodDark,
      roughness: 0.72,
      metalness: 0.04,
    }),
    door: new THREE.MeshStandardMaterial({
      color: palette.door,
      roughness: palette.doorRoughness,
      metalness: 0.05,
    }),
    foot: new THREE.MeshStandardMaterial({
      color: palette.foot,
      roughness: 0.42,
      metalness: 0.42,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: palette.glass,
      transparent: true,
      opacity: 0.36,
      roughness: 0.14,
      metalness: 0.25,
    }),
    inox: new THREE.MeshStandardMaterial({
      color: 0xd0d6dc,
      roughness: 0.32,
      metalness: 0.62,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xe6ecf2,
      roughness: 0.18,
      metalness: 0.82,
    }),
    blackGlass: new THREE.MeshStandardMaterial({
      color: 0x161a20,
      roughness: 0.16,
      metalness: 0.35,
    }),
    applianceBody: new THREE.MeshStandardMaterial({
      color: 0x262c34,
      roughness: 0.48,
      metalness: 0.32,
    }),
    ovenGlow: new THREE.MeshStandardMaterial({
      color: 0x3b2615,
      emissive: 0xc26a1f,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    }),
    led: new THREE.MeshStandardMaterial({
      color: 0xfff5db,
      emissive: 0xffd996,
      emissiveIntensity: 1.65,
      roughness: 0.2,
    }),
    seam: new THREE.MeshStandardMaterial({
      color: 0x3b2e22,
      roughness: 0.9,
    }),
  };
}

function addPart(
  parent: THREE.Object3D,
  material: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  radius = 0,
) {
  const geo = radius > 0
    ? new RoundedBoxGeometry(w, h, d, 2, radius)
    : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addFoot(parent: THREE.Object3D, mat: MaterialSet, x: number, z: number, height = 0.14) {
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.019, height - 0.012, 14),
    mat.foot,
  );
  shaft.position.set(x, 0.012 + (height - 0.012) / 2, z);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.012, 14),
    mat.applianceBody,
  );
  pad.position.set(x, 0.006, z);
  pad.castShadow = true;
  parent.add(shaft, pad);
}

function addFourFeet(parent: THREE.Object3D, mat: MaterialSet, w: number, d: number, extraCenter = false) {
  const ix = Math.max(0.05, w / 2 - 0.055);
  const iz = Math.max(0.05, d / 2 - 0.065);
  addFoot(parent, mat, -ix, -iz);
  addFoot(parent, mat, ix, -iz);
  addFoot(parent, mat, -ix, iz);
  addFoot(parent, mat, ix, iz);
  if (extraCenter) addFoot(parent, mat, 0, iz - 0.02);
}

// Porta com puxador cava superior característico dos módulos inferiores Florença.
function addCavaDoors(
  parent: THREE.Object3D,
  mat: MaterialSet,
  count: number,
  areaW: number,
  areaH: number,
  xCenter: number,
  yBottom: number,
  zFront: number,
  doorMat: THREE.Material = mat.door,
  cavaAtBottom = false,
) {
  const gap = 0.004;
  const cavaH = 0.032;
  const doorW = (areaW - gap * (count + 1)) / count;
  const doorH = Math.max(0.08, areaH - cavaH - gap);
  const doorY = cavaAtBottom ? yBottom + cavaH : yBottom + gap * 0.5;
  const cavaY = cavaAtBottom ? yBottom : yBottom + doorH + gap * 0.5;

  // Fundo amadeirado recuado visível na cava do puxador.
  addPart(parent, mat.woodDark, areaW - 0.01, cavaH, 0.012, xCenter, cavaY, zFront - 0.012);

  for (let i = 0; i < count; i++) {
    const cx = xCenter - areaW / 2 + gap + doorW / 2 + i * (doorW + gap);
    addPart(parent, doorMat, doorW, doorH, 0.018, cx, doorY, zFront - 0.002, 0.002);
  }
}

function addAerialUnit(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  doors: number,
  xOffset = 0,
  yBase = 0,
  zCenter = 0,
  basculante = false,
) {
  const g = new THREE.Group();
  g.position.set(xOffset, yBase, zCenter);
  parent.add(g);

  const bodyD = d - 0.02;
  const board = 0.016;
  // Caixaria madeira + chapéu superior levemente saliente (detalhe da linha Florença).
  addPart(g, mat.wood, w, h - board, bodyD, 0, 0, -0.01);
  addPart(g, mat.wood, w + 0.006, board, d + 0.01, 0, h - board, 0.002, 0.002);

  const zFront = d / 2 - 0.006;
  const frontH = h - board - 0.008;
  if (basculante) {
    // Porta basculante horizontal com pequeno friso inferior.
    addPart(g, mat.woodDark, w - 0.014, 0.02, 0.012, 0, 0.004, zFront - 0.01);
    addPart(g, mat.wood, w - 0.008, frontH - 0.02, 0.018, 0, 0.024, zFront, 0.002);
  } else {
    addCavaDoors(g, mat, doors, w - 0.004, frontH, 0, 0.004, zFront + 0.002, mat.wood, true);
  }
}

function addGlassDoorFrame(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  x: number,
  yBottom: number,
  zFront: number,
) {
  const rail = 0.042;
  const depth = 0.018;
  // Travessas da moldura amadeirada em volta do vidro reflecta.
  addPart(parent, mat.wood, w, rail, depth, x, yBottom, zFront, 0.002);
  addPart(parent, mat.wood, w, rail, depth, x, yBottom + h - rail, zFront, 0.002);
  addPart(parent, mat.wood, rail, h - rail * 2, depth, x - w / 2 + rail / 2, yBottom + rail, zFront, 0.002);
  addPart(parent, mat.wood, rail, h - rail * 2, depth, x + w / 2 - rail / 2, yBottom + rail, zFront, 0.002);

  const glassMesh = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.05, w - rail * 2 + 0.004), Math.max(0.05, h - rail * 2 + 0.004), 0.006),
    mat.glass,
  );
  glassMesh.position.set(x, yBottom + h / 2, zFront - 0.002);
  glassMesh.castShadow = false;
  glassMesh.receiveShadow = true;
  parent.add(glassMesh);
}

function addBalcaoBase(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  options: { doors: number; top: 'wood' | 'cooktop' | 'sink'; xOffset?: number; zCenter?: number },
) {
  const g = new THREE.Group();
  g.position.set(options.xOffset ?? 0, 0, options.zCenter ?? 0);
  parent.add(g);

  const footH = 0.14;
  const topH = options.top === 'sink' ? 0.04 : 0.028;
  const bodyH = h - footH - topH;
  const bodyD = d - 0.02;

  addFourFeet(g, mat, w, d, w >= 1.15);
  // Caixaria madeira
  addPart(g, mat.wood, w, bodyH, bodyD, 0, footH, -0.01);

  const zFront = d / 2 - 0.008;
  if (options.top === 'sink') {
    // 2 portas à esquerda (~66%) + 3 gavetas empilhadas à direita (~34%)
    const leftW = w * 0.655;
    const rightW = w - leftW - 0.006;
    const leftX = -w / 2 + leftW / 2;
    const rightX = w / 2 - rightW / 2;
    addCavaDoors(g, mat, 2, leftW, bodyH - 0.006, leftX, footH + 0.003, zFront, mat.door);

    const drawerSlot = (bodyH - 0.008) / 3;
    for (let i = 0; i < 3; i++) {
      const ySlot = footH + 0.004 + i * drawerSlot;
      const cavaH = 0.026;
      const faceH = Math.max(0.06, drawerSlot - cavaH - 0.004);
      addPart(g, mat.woodDark, rightW - 0.008, cavaH, 0.012, rightX, ySlot + faceH, zFront - 0.012);
      addPart(g, mat.door, rightW - 0.006, faceH, 0.018, rightX, ySlot, zFront - 0.002, 0.002);
    }

    // Tampo inox com frontão traseiro, cuba e torneira curva cromada
    const topY = footH + bodyH;
    addPart(g, mat.inox, w + 0.004, topH, d + 0.004, 0, topY, 0.002, 0.003);
    addPart(g, mat.inox, w + 0.004, 0.055, 0.02, 0, topY + topH, -d / 2 + 0.01);
    // Cuba centralizada à esquerda/centro
    const bowlW = Math.min(0.46, w * 0.38);
    const bowlD = Math.min(0.35, d * 0.64);
    const bowlX = -w * 0.14;
    addPart(g, mat.applianceBody, bowlW, 0.012, bowlD, bowlX, topY + topH - 0.004, 0.01, 0.004);
    addPart(g, mat.chrome, 0.036, 0.006, 0.036, bowlX, topY + topH + 0.006, 0.01);
    // Torneira cromada curva
    const tapZ = -d / 2 + 0.065;
    const tapBaseY = topY + topH;
    const tapStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.21, 12), mat.chrome);
    tapStem.position.set(bowlX, tapBaseY + 0.105, tapZ);
    tapStem.castShadow = true;
    const tapNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 10), mat.chrome);
    tapNeck.rotation.x = Math.PI / 2;
    tapNeck.position.set(bowlX, tapBaseY + 0.21, tapZ + 0.07);
    tapNeck.castShadow = true;
    const tapTip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.045, 10), mat.chrome);
    tapTip.position.set(bowlX, tapBaseY + 0.19, tapZ + 0.135);
    g.add(tapStem, tapNeck, tapTip);
  } else {
    addCavaDoors(g, mat, options.doors, w - 0.004, bodyH - 0.006, 0, footH + 0.003, zFront, mat.door);
    const topY = footH + bodyH;
    addPart(g, mat.wood, w + 0.006, topH, d + 0.006, 0, topY, 0.002, 0.003);

    if (options.top === 'cooktop') {
      const glassW = Math.min(0.68, w * 0.85);
      const glassD = Math.min(0.45, d * 0.84);
      const baseCookY = topY + topH;
      addPart(g, mat.blackGlass, glassW, 0.016, glassD, 0, baseCookY, 0.008, 0.003);
      // 5 bocas (4 cantos + tripla chama central)
      const burners: [number, number, number][] = [
        [-glassW * 0.3, -glassD * 0.24, 0.052],
        [glassW * 0.3, -glassD * 0.24, 0.045],
        [-glassW * 0.3, glassD * 0.22, 0.045],
        [glassW * 0.3, glassD * 0.22, 0.04],
        [0, 0, 0.062],
      ];
      for (const [bx, bz, br] of burners) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(br, br * 1.08, 0.012, 16), mat.applianceBody);
        ring.position.set(bx, baseCookY + 0.022, bz + 0.008);
        ring.castShadow = true;
        g.add(ring);
      }
      // Manípulos frontais
      for (let i = 0; i < 5; i++) {
        const kx = -glassW * 0.28 + i * (glassW * 0.14);
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.014, 10), mat.inox);
        knob.position.set(kx, baseCookY + 0.022, glassD / 2 - 0.028);
        g.add(knob);
      }
    }
  }
}

function addObliquePentagon(
  parent: THREE.Object3D,
  material: THREE.Material,
  w: number,
  d: number,
  wing: number,
  yBottom: number,
  height: number,
) {
  const hw = w / 2;
  const hd = d / 2;
  const xCut = -hw + wing;
  const zCut = -hd + wing;

  // Shape no plano (sx = x, sy = -z); após rotateX(-PI/2), sz (0..height) vira +Y e -sy vira +Z.
  const shape = new THREE.Shape();
  shape.moveTo(-hw, hd);     // (-hw, -hd)
  shape.lineTo(hw, hd);      // (+hw, -hd)
  shape.lineTo(hw, -zCut);   // (+hw, zCut)
  shape.lineTo(xCut, -hd);   // (xCut, +hd)
  shape.lineTo(-hw, -hd);    // (-hw, +hd)
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(0, yBottom, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return { mesh, xCut, zCut };
}

function addCornerUnit(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  wing: number,
  isAerial: boolean,
) {
  const hw = w / 2;
  const hd = d / 2;
  const footH = isAerial ? 0 : 0.14;
  const topH = isAerial ? 0.016 : 0.028;
  const bodyH = h - footH - topH;

  if (!isAerial) {
    // 5 pés reguláveis champagne distribuídos sob o pentágono do canto
    addFoot(parent, mat, -hw + 0.06, -hd + 0.06);
    addFoot(parent, mat, hw - 0.06, -hd + 0.06);
    addFoot(parent, mat, hw - 0.06, -hd + wing - 0.06);
    addFoot(parent, mat, -hw + wing - 0.06, hd - 0.06);
    addFoot(parent, mat, -hw + 0.06, hd - 0.06);
  }

  const { xCut, zCut } = addObliquePentagon(parent, mat.wood, w, d, wing, footH, bodyH);
  // Tampo / chapéu superior em pentágono chanfrado
  addObliquePentagon(parent, mat.wood, w + 0.008, d + 0.008, wing + 0.006, footH + bodyH, topH);

  // Face oblíqua de 45°: de P1=(xCut, +hd) até P2=(+hw, zCut)
  const dx = hw - xCut;
  const dz = zCut - hd;
  const diagLen = Math.hypot(dx, dz);
  const midX = (xCut + hw) / 2;
  const midZ = (hd + zCut) / 2;
  const angleY = Math.atan2(-dz, dx);

  const doorGroup = new THREE.Group();
  doorGroup.position.set(midX, footH, midZ);
  doorGroup.rotation.y = angleY;
  parent.add(doorGroup);

  const doorMat = isAerial ? mat.wood : mat.door;
  addCavaDoors(doorGroup, mat, 1, diagLen - 0.012, bodyH - 0.008, 0, 0.004, 0.01, doorMat, isAerial);
}

function addPaneleiroOrCristaleira(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  options: { doubleDoor: boolean; led: boolean; xOffset?: number; zCenter?: number },
) {
  const g = new THREE.Group();
  g.position.set(options.xOffset ?? 0, 0, options.zCenter ?? 0);
  parent.add(g);

  const footH = 0.14;
  const baseTopY = 0.89;
  const board = 0.018;
  const bodyD = d - 0.022;
  const zFront = d / 2 - 0.006;

  addFourFeet(g, mat, w, d);

  // Parte inferior fechada
  const lowerH = baseTopY - footH;
  addPart(g, mat.wood, w, lowerH, bodyD, 0, footH, -0.01);
  addCavaDoors(
    g,
    mat,
    options.doubleDoor ? 2 : 1,
    w - 0.006,
    lowerH - 0.01,
    0,
    footH + 0.004,
    zFront,
    mat.door,
  );

  // Parte superior aberta com fundo, laterais, chapéu e prateleiras visíveis pelo vidro reflecta
  const upperH = h - baseTopY - board;
  addPart(g, mat.wood, board, upperH, bodyD, -w / 2 + board / 2, baseTopY, -0.01);
  addPart(g, mat.wood, board, upperH, bodyD, w / 2 - board / 2, baseTopY, -0.01);
  addPart(g, mat.woodDark, w - board * 2, upperH, 0.014, 0, baseTopY, -d / 2 + 0.01);
  addPart(g, mat.wood, w, board, bodyD, 0, baseTopY, -0.01);
  addPart(g, mat.wood, w + 0.008, board, d + 0.01, 0, h - board, 0.002, 0.002);

  // 2 prateleiras internas visíveis atrás do vidro
  const innerW = w - board * 2;
  const shelfD = bodyD - 0.04;
  for (const frac of [0.34, 0.67]) {
    addPart(g, mat.wood, innerW, 0.016, shelfD, 0, baseTopY + upperH * frac, -0.02);
  }

  if (options.led) {
    // Barra LED quente embutida sob o topo interno da Cristaleira 65cm
    addPart(g, mat.led, innerW - 0.06, 0.014, 0.024, 0, h - board - 0.018, 0.02);
    addPart(g, mat.led, innerW - 0.08, 0.008, 0.018, 0, baseTopY + upperH * 0.67 - 0.01, 0.02);
  }

  // Porta(s) superiores de vidro reflecta com moldura de madeira
  const glassAreaH = upperH - 0.016;
  const glassY = baseTopY + 0.008;
  if (options.doubleDoor) {
    const gap = 0.004;
    const dw = (w - gap * 3) / 2;
    addGlassDoorFrame(g, mat, dw, glassAreaH, -dw / 2 - gap / 2, glassY, zFront);
    addGlassDoorFrame(g, mat, dw, glassAreaH, dw / 2 + gap / 2, glassY, zFront);
  } else {
    addGlassDoorFrame(g, mat, w - 0.008, glassAreaH, 0, glassY, zFront);
  }
}

function addTorreQuente(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  xOffset = 0,
  zCenter = 0,
) {
  const g = new THREE.Group();
  g.position.set(xOffset, 0, zCenter);
  parent.add(g);

  const footH = 0.14;
  const board = 0.018;
  const bodyD = d - 0.022;
  const zFront = d / 2 - 0.006;

  const baseTopY = 0.89;
  const midShelfY = 1.25;
  const topBoxY = 1.59;

  addFourFeet(g, mat, w, d);

  // Laterais estruturais contínuas e fundo traseiro
  addPart(g, mat.wood, board, h - footH - board, bodyD, -w / 2 + board / 2, footH, -0.01);
  addPart(g, mat.wood, board, h - footH - board, bodyD, w / 2 - board / 2, footH, -0.01);
  addPart(g, mat.woodDark, w - board * 2, h - footH - board, 0.014, 0, footH, -d / 2 + 0.01);
  // Base inferior, tampos dos nichos e chapéu superior saliente
  addPart(g, mat.wood, w, board, bodyD, 0, footH, -0.01);
  addPart(g, mat.wood, w, board, d, 0, baseTopY - board, 0);
  addPart(g, mat.wood, w - board * 2, board, bodyD, 0, midShelfY, -0.01);
  addPart(g, mat.wood, w - board * 2, board, bodyD, 0, topBoxY, -0.01);
  addPart(g, mat.wood, w + 0.008, board, d + 0.01, 0, h - board, 0.002, 0.002);

  // 2 portas inferiores cegas Off-White/Cinza com cava
  addCavaDoors(g, mat, 2, w - 0.006, baseTopY - board - footH - 0.008, 0, footH + 0.004, zFront, mat.door);

  // Nicho inferior: Forno Elétrico de Embutir
  const nicheW = w - board * 2 - 0.02;
  const ovenH = midShelfY - baseTopY - 0.02;
  addPart(g, mat.applianceBody, nicheW, ovenH, bodyD - 0.08, 0, baseTopY + 0.006, -0.02);
  addPart(g, mat.blackGlass, nicheW, ovenH, 0.016, 0, baseTopY + 0.006, zFront - 0.014, 0.003);
  // Visor aquecido e puxador inox do forno
  addPart(g, mat.ovenGlow, nicheW * 0.72, ovenH * 0.56, 0.008, 0, baseTopY + ovenH * 0.16, zFront - 0.004);
  addPart(g, mat.chrome, nicheW * 0.68, 0.014, 0.02, 0, baseTopY + ovenH * 0.78, zFront + 0.004);
  for (const side of [-1, 1]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), mat.inox);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(side * nicheW * 0.34, baseTopY + ovenH * 0.9, zFront);
    g.add(knob);
  }

  // Nicho superior: Micro-ondas
  const microH = topBoxY - (midShelfY + board) - 0.025;
  const microY = midShelfY + board + 0.006;
  const microW = nicheW * 0.92;
  addPart(g, mat.applianceBody, microW, microH, bodyD - 0.14, 0, microY, -0.04);
  addPart(g, mat.blackGlass, microW * 0.72, microH * 0.84, 0.012, -microW * 0.11, microY + microH * 0.08, zFront - 0.045, 0.003);
  addPart(g, mat.inox, microW * 0.2, microH * 0.84, 0.012, microW * 0.36, microY + microH * 0.08, zFront - 0.045);
  addPart(g, mat.chrome, 0.012, microH * 0.58, 0.016, microW * 0.22, microY + microH * 0.2, zFront - 0.036);

  // Topo (1.59..2.20m): 2 portas superiores na cor da madeira
  const topDoorsH = h - board - (topBoxY + board) - 0.006;
  addCavaDoors(g, mat, 2, w - 0.006, topDoorsH, 0, topBoxY + board + 0.003, zFront, mat.wood, true);
}

function addDepurador(parent: THREE.Object3D, mat: MaterialSet, w: number, xOffset: number, yBase: number, zCenter: number) {
  addPart(parent, mat.inox, w - 0.02, 0.085, 0.44, xOffset, yBase, zCenter + 0.06, 0.004);
  addPart(parent, mat.blackGlass, w - 0.04, 0.012, 0.14, xOffset, yBase + 0.004, zCenter + 0.21);
}

function buildModuleGeometry(
  group: THREE.Group,
  moduleId: FlorencaModuleId,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
) {
  switch (moduleId) {
    case 'aereo-40':
      addAerialUnit(group, mat, w, h, d, 1);
      break;
    case 'aereo-80':
      addAerialUnit(group, mat, w, h, d, 2);
      break;
    case 'aereo-basculante-80':
      addAerialUnit(group, mat, w, h, d, 1, 0, 0, 0, true);
      break;
    case 'aereo-120':
      addAerialUnit(group, mat, w, h, d, 3);
      break;
    case 'aereo-canto':
      addCornerUnit(group, mat, w, h, d, Math.min(w * 0.5, 0.32), true);
      break;
    case 'balcao-40':
      addBalcaoBase(group, mat, w, h, d, { doors: 1, top: 'wood' });
      break;
    case 'balcao-cooktop-80':
      addBalcaoBase(group, mat, w, h, d, { doors: 2, top: 'cooktop' });
      break;
    case 'balcao-pia-120':
      addBalcaoBase(group, mat, w, h, d, { doors: 2, top: 'sink' });
      break;
    case 'balcao-canto':
      addCornerUnit(group, mat, w, h, d, Math.min(w * 0.72, 0.53), false);
      break;
    case 'paneleiro-vidro-50':
      addPaneleiroOrCristaleira(group, mat, w, h, d, { doubleDoor: false, led: false });
      break;
    case 'cristaleira-65':
      addPaneleiroOrCristaleira(group, mat, w, h, d, { doubleDoor: true, led: true });
      break;
    case 'torre-quente-70':
      addTorreQuente(group, mat, w, h, d);
      break;
    case 'cozinha-6p-320': {
      // Composição real de 3,20m: Paneleiro 50 + Pia/Aéreo 120 + Cooktop/Basculante 80 + Torre Quente 70.
      const backZ = -d / 2;
      const aerialD = 0.32;
      const aerialZ = backZ + aerialD / 2;
      addPaneleiroOrCristaleira(group, mat, 0.5, h, d, { doubleDoor: false, led: false, xOffset: -1.35, zCenter: 0 });
      addBalcaoBase(group, mat, 1.2, 0.9, d, { doors: 2, top: 'sink', xOffset: -0.5, zCenter: 0 });
      addAerialUnit(group, mat, 1.2, 0.61, aerialD, 3, -0.5, h - 0.61, aerialZ);
      addBalcaoBase(group, mat, 0.8, 0.9, d, { doors: 2, top: 'cooktop', xOffset: 0.5, zCenter: 0 });
      addAerialUnit(group, mat, 0.8, 0.34, aerialD, 1, 0.5, h - 0.34, aerialZ, true);
      addDepurador(group, mat, 0.8, 0.5, h - 0.34 - 0.085, aerialZ);
      addTorreQuente(group, mat, 0.7, h, d, 1.25, 0);
      break;
    }
  }
}

export function buildFlorenca3D(parent: THREE.Object3D, item: Item, parsed: ParsedFlorencaModel): THREE.Group {
  const { module: spec, palette } = parsed;
  const root = new THREE.Group();
  root.position.set(item.x, 0, item.y);
  root.rotation.y = (-item.rotation * Math.PI) / 180;
  parent.add(root);

  const inner = new THREE.Group();
  const mat = createMaterials(palette);
  buildModuleGeometry(inner, spec.moduleId, mat, spec.w, spec.h, spec.d);

  const targetH = item.h ?? spec.h;
  const sx = item.w / spec.w;
  const sy = targetH / spec.h;
  const sz = item.d / spec.d;
  inner.scale.set(sx, sy, sz);

  if (spec.aerial) {
    // Alinha o topo dos aéreos em 2,20 m (mesma linha de topo das torres/paneleiros).
    const topTarget = 2.2;
    inner.position.y = Math.max(0.8, topTarget - targetH);
  }
  root.add(inner);
  return root;
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Item } from './plan';
import {
  FLORENCA_AERIAL_TOP, type FlorencaFinishSpec, type FlorencaModuleId, type ParsedFlorencaModel,
} from './florencaCatalog';

const woodTextureCache = new Map<string, THREE.CanvasTexture | null>();
let inoxTextureCache: THREE.CanvasTexture | null | undefined;
let ovenGlowTextureCache: THREE.CanvasTexture | null | undefined;

function getWoodTexture(palette: FlorencaFinishSpec, horizontal = false): THREE.CanvasTexture | null {
  const key = `${palette.id}:${horizontal ? 'h' : 'v'}`;
  if (woodTextureCache.has(key)) return woodTextureCache.get(key)!;
  if (typeof document === 'undefined') {
    woodTextureCache.set(key, null);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    woodTextureCache.set(key, null);
    return null;
  }
  ctx.fillStyle = palette.woodHex;
  ctx.fillRect(0, 0, 256, 256);

  if (horizontal) {
    ctx.translate(128, 128);
    ctx.rotate(Math.PI / 2);
    ctx.translate(-128, -128);
  }

  // Textura amadeirada distinta entre Canary (clara/suave) e Angelin (mel quente com veios mais ricos).
  const isAngelin = palette.id === 'angelin';
  const streakCount = isAngelin ? 110 : 84;
  for (let i = 0; i < streakCount; i++) {
    const x = (i * (isAngelin ? 13.3 : 19.7)) % 256;
    const width = isAngelin ? (1.0 + (i % 4) * 0.95) : (0.75 + (i % 3) * 0.65);
    if (i % 3 === 0) {
      ctx.fillStyle = `${palette.woodDarkHex}${isAngelin ? '36' : '1c'}`;
    } else if (i % 3 === 1) {
      ctx.fillStyle = `${palette.woodLightHex}${isAngelin ? '2e' : '22'}`;
    } else {
      ctx.fillStyle = isAngelin ? '#7a4b2218' : '#ffffff14';
    }
    ctx.fillRect(x, 0, width, 256);
  }
  ctx.strokeStyle = `${palette.woodDarkHex}${isAngelin ? '38' : '1c'}`;
  ctx.lineWidth = isAngelin ? 1.35 : 0.9;
  const waveCount = isAngelin ? 26 : 18;
  for (let i = 0; i < waveCount; i++) {
    const bx = i * (256 / waveCount) + 2;
    const amp = isAngelin ? 4.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.bezierCurveTo(bx + amp, 78, bx - amp, 172, bx + (i % 2 ? 1.5 : -1.5), 256);
    ctx.stroke();
  }
  if (isAngelin) {
    // Micro-poros longitudinais característicos do MDF Angelim visto no showroom
    ctx.fillStyle = '#5c361626';
    for (let i = 0; i < 140; i++) {
      const px = (i * 47.3) % 256;
      const py = (i * 73.1) % 256;
      ctx.fillRect(px, py, 0.9, 5 + (i % 7));
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  woodTextureCache.set(key, texture);
  return texture;
}

function getInoxTexture(): THREE.CanvasTexture | null {
  if (inoxTextureCache !== undefined) return inoxTextureCache;
  if (typeof document === 'undefined') {
    inoxTextureCache = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    inoxTextureCache = null;
    return null;
  }
  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, '#d7dde3');
  grad.addColorStop(0.42, '#eef2f6');
  grad.addColorStop(0.72, '#cfd6de');
  grad.addColorStop(1, '#e6ebf0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  for (let y = 0; y < 128; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? '#ffffff24' : '#47556912';
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  inoxTextureCache = tex;
  return tex;
}

function getOvenGlowTexture(): THREE.CanvasTexture | null {
  if (ovenGlowTextureCache !== undefined) return ovenGlowTextureCache;
  if (typeof document === 'undefined') {
    ovenGlowTextureCache = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    ovenGlowTextureCache = null;
    return null;
  }
  ctx.fillStyle = '#181410';
  ctx.fillRect(0, 0, 256, 160);

  // Luz amarela quente centralizada no topo do forno (igual a torre_quente.jpg).
  const glow = ctx.createRadialGradient(118, 22, 8, 122, 70, 142);
  glow.addColorStop(0, '#fff7d6');
  glow.addColorStop(0.28, '#ecc072');
  glow.addColorStop(0.62, '#856238');
  glow.addColorStop(1, '#221d18');
  ctx.fillStyle = glow;
  ctx.fillRect(8, 8, 240, 144);

  // Grade metálica interna do forno
  ctx.strokeStyle = '#201c18cc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(14, 118);
  ctx.lineTo(242, 118);
  ctx.stroke();

  // Reflexo diagonal suave no vidro
  ctx.fillStyle = '#ffffff20';
  ctx.beginPath();
  ctx.moveTo(16, 8);
  ctx.lineTo(72, 8);
  ctx.lineTo(34, 152);
  ctx.lineTo(8, 152);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  ovenGlowTextureCache = tex;
  return tex;
}

type MaterialSet = {
  wood: THREE.MeshStandardMaterial;
  woodHoriz: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  door: THREE.MeshPhysicalMaterial;
  foot: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  inox: THREE.MeshStandardMaterial;
  inoxDark: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  whiteGloss: THREE.MeshStandardMaterial;
  blackGlass: THREE.MeshStandardMaterial;
  castIron: THREE.MeshStandardMaterial;
  applianceBody: THREE.MeshStandardMaterial;
  applianceSilver: THREE.MeshStandardMaterial;
  ovenWindow: THREE.MeshStandardMaterial;
  digitalLed: THREE.MeshStandardMaterial;
  led: THREE.MeshStandardMaterial;
  seam: THREE.MeshStandardMaterial;
};

function createMaterials(palette: FlorencaFinishSpec): MaterialSet {
  const woodTex = getWoodTexture(palette, false);
  const woodHorizTex = getWoodTexture(palette, true);
  const inoxTex = getInoxTexture();
  const ovenTex = getOvenGlowTexture();

  return {
    wood: new THREE.MeshStandardMaterial({
      color: woodTex ? 0xffffff : palette.wood,
      map: woodTex ?? undefined,
      roughness: 0.6,
      metalness: 0.02,
    }),
    woodHoriz: new THREE.MeshStandardMaterial({
      color: woodHorizTex ? 0xffffff : palette.wood,
      map: woodHorizTex ?? undefined,
      roughness: 0.6,
      metalness: 0.02,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: palette.woodDark,
      roughness: 0.72,
      metalness: 0.02,
    }),
    door: new THREE.MeshPhysicalMaterial({
      color: palette.door,
      roughness: palette.doorRoughness,
      metalness: 0.02,
      clearcoat: palette.doorClearcoat,
      clearcoatRoughness: palette.doorClearcoatRoughness,
      reflectivity: palette.id === 'canary' ? 1 : 0.3,
    }),
    foot: new THREE.MeshStandardMaterial({
      color: palette.foot,
      roughness: 0.34,
      metalness: 0.45,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: palette.glass,
      transparent: true,
      opacity: 0.34,
      roughness: 0.1,
      metalness: 0.35,
    }),
    inox: new THREE.MeshStandardMaterial({
      color: inoxTex ? 0xffffff : 0xdce2e8,
      map: inoxTex ?? undefined,
      roughness: 0.24,
      metalness: 0.76,
    }),
    inoxDark: new THREE.MeshStandardMaterial({
      color: 0xa4aeb8,
      roughness: 0.32,
      metalness: 0.7,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xf4f7fa,
      roughness: 0.12,
      metalness: 0.92,
    }),
    whiteGloss: new THREE.MeshStandardMaterial({
      color: 0xf5f7f9,
      roughness: 0.26,
      metalness: 0.05,
    }),
    blackGlass: new THREE.MeshStandardMaterial({
      color: 0x151920,
      roughness: 0.1,
      metalness: 0.45,
    }),
    castIron: new THREE.MeshStandardMaterial({
      color: 0x1d2128,
      roughness: 0.65,
      metalness: 0.28,
    }),
    applianceBody: new THREE.MeshStandardMaterial({
      color: 0x222730,
      roughness: 0.42,
      metalness: 0.3,
    }),
    applianceSilver: new THREE.MeshStandardMaterial({
      color: 0xcbd2d9,
      roughness: 0.26,
      metalness: 0.68,
    }),
    ovenWindow: new THREE.MeshStandardMaterial({
      color: ovenTex ? 0xffffff : 0x6b4c24,
      map: ovenTex ?? undefined,
      emissive: 0x8a571c,
      emissiveMap: ovenTex ?? undefined,
      emissiveIntensity: 0.5,
      roughness: 0.14,
      metalness: 0.2,
    }),
    digitalLed: new THREE.MeshStandardMaterial({
      color: 0x86efac,
      emissive: 0x34d399,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    }),
    led: new THREE.MeshStandardMaterial({
      color: 0xfff5db,
      emissive: 0xffd996,
      emissiveIntensity: 1.65,
      roughness: 0.2,
    }),
    seam: new THREE.MeshStandardMaterial({
      color: 0x32271d,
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
    new THREE.CylinderGeometry(0.015, 0.017, height - 0.01, 14),
    mat.foot,
  );
  shaft.position.set(x, 0.01 + (height - 0.01) / 2, z);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.02, 0.01, 14),
    mat.applianceBody,
  );
  pad.position.set(x, 0.005, z);
  pad.castShadow = true;
  parent.add(shaft, pad);
}

function addFourFeet(parent: THREE.Object3D, mat: MaterialSet, w: number, d: number, extraCenter = false) {
  const ix = Math.max(0.045, w / 2 - 0.048);
  const iz = Math.max(0.045, d / 2 - 0.055);
  addFoot(parent, mat, -ix, -iz);
  addFoot(parent, mat, ix, -iz);
  addFoot(parent, mat, -ix, iz);
  addFoot(parent, mat, ix, iz);
  if (extraCenter) addFoot(parent, mat, 0, iz - 0.015);
}

// Folha de porta/gaveta inferior com puxador cava chanfrado a 45° na borda superior
// (frente 100% reta até a quina superior e chanfro descendo para dentro/trás, igual ao vídeo 0:08–0:15).
function addChamferedFront(
  parent: THREE.Object3D,
  material: THREE.Material,
  w: number,
  h: number,
  thickness: number,
  x: number,
  yBottom: number,
  zBack: number,
  chamferH = 0.014,
) {
  const safeChamferH = Math.min(chamferH, h * 0.22);
  const frontLipThickness = Math.min(thickness, 0.0035);

  // Perfil CCW no plano (sx = -zLocal, sy = yLocal); rotateY(+PI/2) mapeia sz -> +X e -sx -> +Z.
  // Face frontal (-thickness) sobe reta até o topo h; topo desce em 45° para a face traseira (0, h - safeChamferH).
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0, h - safeChamferH);
  shape.lineTo(-(thickness - frontLipThickness), h);
  shape.lineTo(-thickness, h);
  shape.lineTo(-thickness, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  geo.translate(0, 0, -w / 2);
  geo.rotateY(Math.PI / 2);

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, yBottom, zBack);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Portas inferiores Off-White (alto brilho) / Cinza (acetinado) com cava/chanfro 45° interno no topo.
function addLowerDoors(
  parent: THREE.Object3D,
  mat: MaterialSet,
  count: number,
  areaW: number,
  doorH: number,
  xCenter: number,
  yBottom: number,
  zFront: number,
  topRevealH = 0.02,
  topRevealMat: THREE.Material = mat.wood,
) {
  const gap = 0.0038;
  const thickness = 0.016;
  const zBack = zFront - thickness / 2;
  const doorW = (areaW - gap * (count + 1)) / count;

  // Canal/cava amadeirado recuado atrás da borda chanfrada no topo (visível no vídeo 0:08–0:21)
  if (topRevealH > 0.002) {
    addPart(parent, topRevealMat, areaW - 0.006, topRevealH + 0.014, 0.014, xCenter, yBottom + doorH - 0.01, zBack - 0.01);
  }
  // Fresta de sombra atrás das junções entre folhas
  addPart(parent, mat.seam, areaW - 0.008, doorH - 0.01, 0.006, xCenter, yBottom + 0.003, zBack - 0.004);

  for (let i = 0; i < count; i++) {
    const cx = xCenter - areaW / 2 + gap + doorW / 2 + i * (doorW + gap);
    addChamferedFront(parent, mat.door, doorW, doorH, thickness, cx, yBottom, zBack, 0.014);
  }
}

// Portas superiores de madeira com puxador passante de 20 mm na parte inferior (vídeo 0:37–0:43).
function addUpperWoodDoors(
  parent: THREE.Object3D,
  mat: MaterialSet,
  count: number,
  areaW: number,
  areaH: number,
  xCenter: number,
  yBottom: number,
  zFront: number,
  horizontalGrain = false,
  passOverhang = 0.02,
) {
  const gap = 0.0035;
  const doorW = (areaW - gap * (count + 1)) / count;
  const woodMat = horizontalGrain ? mat.woodHoriz : mat.wood;

  // Fresta de sombra apenas atrás do trecho apoiado na caixa (deixa os 20 mm passantes livres por baixo!)
  const backedH = Math.max(0.04, areaH - passOverhang - 0.006);
  addPart(parent, mat.seam, areaW - 0.006, backedH, 0.006, xCenter, yBottom + passOverhang + 0.003, zFront - 0.01);

  for (let i = 0; i < count; i++) {
    const cx = xCenter - areaW / 2 + gap + doorW / 2 + i * (doorW + gap);
    addPart(parent, woodMat, doorW, areaH, 0.016, cx, yBottom, zFront, 0.0016);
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

  const capH = 0.018;
  const passOverhang = 0.02; // 20 mm exatos de porta passante abaixo da caixa (vídeo 0:41)
  const bodyD = d - 0.02;
  const bodyH = h - capH - passOverhang;

  addPart(g, mat.wood, w - 0.002, bodyH, bodyD, 0, passOverhang, -0.01);
  addPart(g, mat.woodHoriz, w + 0.004, capH, d + 0.006, 0, h - capH, 0.002, 0.0015);
  addPart(g, mat.seam, w - 0.006, 0.005, 0.012, 0, h - capH - 0.004, d / 2 - 0.006);

  const zFront = d / 2 - 0.005;
  const doorH = h - capH - 0.003;
  addUpperWoodDoors(g, mat, basculante ? 1 : doors, w, doorH, 0, 0, zFront, basculante, passOverhang);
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
  const rail = 0.048;
  const depth = 0.018;
  addPart(parent, mat.wood, w, rail, depth, x, yBottom, zFront, 0.0018);
  addPart(parent, mat.wood, w, rail, depth, x, yBottom + h - rail, zFront, 0.0018);
  addPart(parent, mat.wood, rail, h - rail * 2, depth, x - w / 2 + rail / 2, yBottom + rail, zFront, 0.0018);
  addPart(parent, mat.wood, rail, h - rail * 2, depth, x + w / 2 - rail / 2, yBottom + rail, zFront, 0.0018);

  const glassMesh = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.05, w - rail * 2 + 0.004), Math.max(0.05, h - rail * 2 + 0.004), 0.006),
    mat.glass,
  );
  glassMesh.position.set(x, yBottom + h / 2, zFront - 0.002);
  glassMesh.castShadow = false;
  glassMesh.receiveShadow = true;
  parent.add(glassMesh);
}

// Pia inox 3D realista com cuba afundada, ralo, escorredor com frisos, frontão e torneira monocomando (balcao_pia.jpg).
function addInoxSinkTop(parent: THREE.Object3D, mat: MaterialSet, w: number, d: number, topY: number, topH: number) {
  const rimY = topY;
  const rimTopY = topY + topH;
  const sinkD = d + 0.012;
  const sinkW = w + 0.008;
  const zBack = -sinkD / 2;
  const zFront = sinkD / 2;
  const xLeft = -sinkW / 2;
  const xRight = sinkW / 2;

  // Cuba ampla centralizada no eixo da pia inox (com escorredores simétricos à esquerda e à direita)
  const bowlW = Math.min(0.44, w * 0.38);
  const bowlD = Math.min(0.34, d * 0.63);
  const bowlDepth = 0.135;
  const bowlX = 0;
  const bowlZ = 0.02;
  const bx0 = bowlX - bowlW / 2;
  const bx1 = bowlX + bowlW / 2;
  const bz0 = bowlZ - bowlD / 2;
  const bz1 = bowlZ + bowlD / 2;

  // 4 faixas da bancada inox ao redor do recorte real da cuba
  const leftW = Math.max(0.03, bx0 - xLeft);
  const rightW = Math.max(0.03, xRight - bx1);
  const backD = Math.max(0.03, bz0 - zBack);
  const frontD = Math.max(0.03, zFront - bz1);

  addPart(parent, mat.inox, leftW, topH, sinkD, xLeft + leftW / 2, rimY, 0, 0.002);
  addPart(parent, mat.inox, rightW, topH, sinkD, bx1 + rightW / 2, rimY, 0, 0.002);
  addPart(parent, mat.inox, bowlW, topH, backD, bowlX, rimY, zBack + backD / 2, 0.002);
  addPart(parent, mat.inox, bowlW, topH, frontD, bowlX, rimY, bz1 + frontD / 2, 0.002);

  // Friso metálico polido contornando a boca da cuba
  const lipT = 0.011;
  const lipH = 0.0035;
  addPart(parent, mat.chrome, bowlW + lipT * 2, lipH, lipT, bowlX, rimTopY, bz0 - lipT / 2);
  addPart(parent, mat.chrome, bowlW + lipT * 2, lipH, lipT, bowlX, rimTopY, bz1 + lipT / 2);
  addPart(parent, mat.chrome, lipT, lipH, bowlD, bx0 - lipT / 2, rimTopY, bowlZ);
  addPart(parent, mat.chrome, lipT, lipH, bowlD, bx1 + lipT / 2, rimTopY, bowlZ);

  // 4 paredes internas e fundo real da cuba afundada
  const wallT = 0.008;
  const bowlFloorY = rimTopY - bowlDepth;
  addPart(parent, mat.inoxDark, bowlW, bowlDepth, wallT, bowlX, bowlFloorY, bz0 + wallT / 2);
  addPart(parent, mat.inoxDark, bowlW, bowlDepth, wallT, bowlX, bowlFloorY, bz1 - wallT / 2);
  addPart(parent, mat.inoxDark, wallT, bowlDepth, bowlD, bx0 + wallT / 2, bowlFloorY, bowlZ);
  addPart(parent, mat.inoxDark, wallT, bowlDepth, bowlD, bx1 - wallT / 2, bowlFloorY, bowlZ);
  addPart(parent, mat.inox, bowlW, 0.008, bowlD, bowlX, bowlFloorY, bowlZ);

  // Válvula / ralo circular inox no fundo da cuba
  const drainRing = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.006, 20), mat.chrome);
  drainRing.position.set(bowlX, bowlFloorY + 0.01, bowlZ - 0.01);
  const drainCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.007, 18), mat.applianceBody);
  drainCenter.position.set(bowlX, bowlFloorY + 0.011, bowlZ - 0.01);
  parent.add(drainRing, drainCenter);

  // Escorredores laterais simétricos (esquerda e direita da cuba central) com 6 frisos paralelos em inox
  const sideZones: [number, number][] = [
    [xLeft + leftW / 2, Math.max(0.16, leftW - 0.085)],
    [bx1 + rightW / 2, Math.max(0.16, rightW - 0.085)],
  ];
  const ribs = 6;
  const ribSpacing = (bowlD * 0.76) / (ribs - 1);
  for (const [zoneX, zoneW] of sideZones) {
    addPart(parent, mat.inoxDark, zoneW, 0.0025, bowlD * 0.9, zoneX, rimTopY, bowlZ);
    for (let i = 0; i < ribs; i++) {
      const rz = bowlZ - bowlD * 0.38 + i * ribSpacing;
      addPart(parent, mat.chrome, zoneW - 0.026, 0.0045, 0.0085, zoneX, rimTopY + 0.001, rz, 0.002);
    }
  }

  // Frontão traseiro anti-respingo brilhante (7,5 cm) + abas laterais discretas
  const splashH = 0.075;
  addPart(parent, mat.inox, sinkW, splashH, 0.016, 0, rimTopY, zBack + 0.008, 0.002);
  addPart(parent, mat.chrome, sinkW, 0.004, 0.018, 0, rimTopY + splashH, zBack + 0.008);
  addPart(parent, mat.inox, 0.012, 0.012, sinkD, xLeft + 0.006, rimTopY, 0);
  addPart(parent, mat.inox, 0.012, 0.012, sinkD, xRight - 0.006, rimTopY, 0);

  // Torneira monocomando cromada em L curvo (idêntica a balcao_pia.jpg e completa.jpg)
  const tapX = bowlX;
  const tapZ = zBack + 0.056;
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.01, 18), mat.chrome);
  basePlate.position.set(tapX, rimTopY + 0.005, tapZ);
  const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.068, 16), mat.chrome);
  lowerBody.position.set(tapX, rimTopY + 0.042, tapZ);
  lowerBody.castShadow = true;

  // Misturador horizontal cilíndrico + alavanca vertical fina à esquerda
  const mixerBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.066, 16), mat.chrome);
  mixerBarrel.rotation.z = Math.PI / 2;
  mixerBarrel.position.set(tapX - 0.016, rimTopY + 0.064, tapZ);
  mixerBarrel.castShadow = true;
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.07, 12), mat.chrome);
  lever.position.set(tapX - 0.046, rimTopY + 0.102, tapZ);
  lever.castShadow = true;

  // Bica em L curvo com TubeGeometry projetando sobre a cuba
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(tapX, rimTopY + 0.068, tapZ),
    new THREE.Vector3(tapX, rimTopY + 0.22, tapZ),
    new THREE.Vector3(tapX, rimTopY + 0.26, tapZ + 0.018),
    new THREE.Vector3(tapX, rimTopY + 0.266, tapZ + 0.07),
    new THREE.Vector3(tapX, rimTopY + 0.264, tapZ + 0.15),
  ]);
  const spoutMesh = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 22, 0.011, 12, false), mat.chrome);
  spoutMesh.castShadow = true;

  const aerator = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 14), mat.applianceBody);
  aerator.rotation.x = Math.PI / 2;
  aerator.position.set(tapX, rimTopY + 0.264, tapZ + 0.155);

  parent.add(basePlate, lowerBody, mixerBarrel, lever, spoutMesh, aerator);
}

// Trempes pretas elevadas e queimadores de cooktop 5 bocas (fiel a balcao_cooktop.jpg e completa.jpg).
function addCooktopUnit(parent: THREE.Object3D, mat: MaterialSet, w: number, d: number, yBase: number) {
  const glassW = Math.min(0.68, w * 0.85);
  const glassD = Math.min(0.45, d * 0.84);
  const zOffset = 0.008;

  // Mesa de vidro temperado preto
  addPart(parent, mat.blackGlass, glassW, 0.015, glassD, 0, yBase, zOffset, 0.003);

  const burners: [number, number, number][] = [
    [-glassW * 0.3, -glassD * 0.23, 0.048],
    [glassW * 0.3, -glassD * 0.23, 0.042],
    [-glassW * 0.3, glassD * 0.2, 0.042],
    [glassW * 0.3, glassD * 0.2, 0.036],
    [0, -0.01, 0.056],
  ];
  for (const [bx, bz, br] of burners) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(br, br * 1.06, 0.012, 16), mat.castIron);
    cap.position.set(bx, yBase + 0.021, bz + zOffset);
    cap.castShadow = true;
    parent.add(cap);

    // Trempe elevada (grade quadrada + hastes de apoio acima da boca)
    const trivetW = br * 2.55;
    const trivetH = 0.026;
    const ty = yBase + 0.015;
    const barT = 0.007;
    addPart(parent, mat.castIron, trivetW, barT, barT, bx, ty + trivetH - barT, bz + zOffset - trivetW / 2 + barT / 2);
    addPart(parent, mat.castIron, trivetW, barT, barT, bx, ty + trivetH - barT, bz + zOffset + trivetW / 2 - barT / 2);
    addPart(parent, mat.castIron, barT, barT, trivetW, bx - trivetW / 2 + barT / 2, ty + trivetH - barT, bz + zOffset);
    addPart(parent, mat.castIron, barT, barT, trivetW, bx + trivetW / 2 - barT / 2, ty + trivetH - barT, bz + zOffset);
    // 4 pés inclinados/verticais da trempe apoiados no vidro
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addPart(
          parent,
          mat.castIron,
          barT,
          trivetH,
          barT,
          bx + sx * (trivetW / 2 - barT / 2),
          ty,
          bz + zOffset + sz * (trivetW / 2 - barT / 2),
        );
      }
    }
  }

  // 5 botões frontais prata/preto alinhados na frente do cooktop
  for (let i = 0; i < 5; i++) {
    const kx = -glassW * 0.26 + i * (glassW * 0.13);
    const knobBase = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.016, 12), mat.applianceSilver);
    knobBase.position.set(kx, yBase + 0.023, glassD / 2 - 0.028 + zOffset);
    const knobTop = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.008, 12), mat.castIron);
    knobTop.position.set(kx, yBase + 0.032, glassD / 2 - 0.028 + zOffset);
    parent.add(knobBase, knobTop);
  }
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
  const topH = 0.026;
  const bodyH = h - footH - topH; // 0.734m -> topo do corpo em 0.874m, tampo/pia em 0.874..0.900m
  const bodyD = d - 0.02;
  const zFront = d / 2 - 0.009;
  const topRevealH = 0.018; // Travessa/sombra amadeirada contínua logo abaixo da pia/tampo
  const frontDoorH = bodyH - topRevealH - 0.002; // Alinhamento contínuo de todas as portas inferiores (0.142..0.856m)

  addFourFeet(g, mat, w, d, w >= 1.15);

  if (options.top === 'sink') {
    const board = 0.018;
    // Laterais, fundo e base ocos sob a cuba
    addPart(g, mat.wood, board, bodyH, bodyD, -w / 2 + board / 2, footH, -0.01);
    addPart(g, mat.wood, board, bodyH, bodyD, w / 2 - board / 2, footH, -0.01);
    addPart(g, mat.wood, w, board, bodyD, 0, footH, -0.01);
    addPart(g, mat.woodDark, w - board * 2, bodyH, 0.014, 0, footH, -d / 2 + 0.01);

    const leftW = w * 0.655;
    const rightW = w - leftW - 0.004;
    const leftX = -w / 2 + leftW / 2;
    const rightX = w / 2 - rightW / 2;
    // Divisória e caixa interna param abaixo do fundo da cuba central (0.145 m) para não atravessar a cuba no 3D
    const innerClearH = Math.max(0.2, bodyH - 0.145);
    addPart(g, mat.wood, board, innerClearH, bodyD - 0.02, -w / 2 + leftW, footH, -0.015);
    addPart(g, mat.wood, rightW - board, innerClearH, bodyD - 0.01, rightX, footH, -0.012);

    // 2 portas à esquerda alinhadas até y = 0.856m, com travessa amadeirada fina logo abaixo da pia
    addLowerDoors(g, mat, 2, leftW, frontDoorH, leftX, footH + 0.002, zFront, topRevealH, mat.wood);

    // 3 gavetas à direita com cava/chanfro 45° interno no topo de cada gaveta (vídeo 0:08–0:21):
    const cavaGap = 0.024;
    const drawerH = (frontDoorH - cavaGap * 2) / 3;
    const drawerZBack = zFront - 0.008;
    addPart(g, mat.wood, rightW - 0.002, topRevealH + 0.012, 0.014, rightX, footH + 0.002 + frontDoorH - 0.008, drawerZBack - 0.01);
    addPart(g, mat.wood, rightW - 0.006, cavaGap + 0.016, 0.014, rightX, footH + 0.002 + drawerH - 0.01, drawerZBack - 0.01);
    addPart(g, mat.wood, rightW - 0.006, cavaGap + 0.016, 0.014, rightX, footH + 0.002 + drawerH * 2 + cavaGap - 0.01, drawerZBack - 0.01);

    for (let i = 0; i < 3; i++) {
      const yDrawer = footH + 0.002 + i * (drawerH + cavaGap);
      addChamferedFront(g, mat.door, rightW - 0.004, drawerH, 0.016, rightX, yDrawer, drawerZBack, 0.014);
    }

    addInoxSinkTop(g, mat, w, d, footH + bodyH, topH);
  } else {
    addPart(g, mat.wood, w, bodyH, bodyD, 0, footH, -0.01);
    addLowerDoors(g, mat, options.doors, w, frontDoorH, 0, footH + 0.002, zFront, topRevealH, mat.woodDark);
    const topY = footH + bodyH;
    // Tampo de madeira saliente 1,2 cm à frente das portas (fiel a balcao_cooktop.jpg)
    addPart(g, mat.woodHoriz, w + 0.006, topH, d + 0.012, 0, topY, 0.004, 0.0025);

    if (options.top === 'cooktop') {
      addCooktopUnit(g, mat, w, d, topY + topH);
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

  const shape = new THREE.Shape();
  shape.moveTo(-hw, hd);
  shape.lineTo(hw, hd);
  shape.lineTo(hw, -zCut);
  shape.lineTo(xCut, -hd);
  shape.lineTo(-hw, -hd);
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
  const topH = isAerial ? 0.018 : 0.026;
  const passOverhang = isAerial ? 0.02 : 0;
  const bodyH = h - footH - topH - passOverhang;

  if (!isAerial) {
    addFoot(parent, mat, -hw + 0.055, -hd + 0.055);
    addFoot(parent, mat, hw - 0.055, -hd + 0.055);
    addFoot(parent, mat, hw - 0.055, -hd + wing - 0.055);
    addFoot(parent, mat, -hw + wing - 0.055, hd - 0.055);
    addFoot(parent, mat, -hw + 0.055, hd - 0.055);
  }

  const { xCut, zCut } = addObliquePentagon(parent, mat.wood, w, d, wing, footH + passOverhang, bodyH);
  addObliquePentagon(parent, mat.woodHoriz, w + 0.006, d + 0.006, wing + 0.008, h - topH, topH);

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

  if (isAerial) {
    addUpperWoodDoors(doorGroup, mat, 1, diagLen - 0.006, h - topH - 0.003, 0, 0, 0.01, false, passOverhang);
  } else {
    addLowerDoors(doorGroup, mat, 1, diagLen - 0.008, bodyH - 0.02, 0, 0.002, 0.01, 0.018, mat.woodDark);
  }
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
  const glassStartY = 0.89;
  const board = 0.018;
  const capH = 0.018;
  const bodyD = d - 0.02;
  const zFront = d / 2 - 0.009;

  addFourFeet(g, mat, w, d);

  // Base inferior fechada (porta Off-White/Cinza sobe rente à moldura de vidro, apenas 1 cm de fresta — fiel a paneleiro_vidro.jpg)
  const lowerH = glassStartY - footH;
  addPart(g, mat.wood, w, lowerH, bodyD, 0, footH, -0.01);
  addLowerDoors(
    g,
    mat,
    options.doubleDoor ? 2 : 1,
    w,
    lowerH - 0.014,
    0,
    footH + 0.002,
    zFront,
    0.01,
    mat.woodDark,
  );

  // Parte superior com fundo escuro/amadeirado, 2 prateleiras internas visíveis e moldura de vidro reflecta
  const upperH = h - glassStartY - capH;
  addPart(g, mat.wood, board, upperH, bodyD, -w / 2 + board / 2, glassStartY, -0.01);
  addPart(g, mat.wood, board, upperH, bodyD, w / 2 - board / 2, glassStartY, -0.01);
  addPart(g, mat.woodDark, w - board * 2, upperH, 0.014, 0, glassStartY, -d / 2 + 0.012);
  addPart(g, mat.wood, w, board, bodyD, 0, glassStartY, -0.01);
  addPart(g, mat.woodHoriz, w + 0.006, capH, d + 0.01, 0, h - capH, 0.003, 0.0018);

  const innerW = w - board * 2;
  const shelfD = bodyD - 0.036;
  for (const frac of [0.33, 0.66]) {
    addPart(g, mat.wood, innerW, 0.016, shelfD, 0, glassStartY + upperH * frac, -0.018);
  }

  if (options.led) {
    addPart(g, mat.led, innerW - 0.06, 0.014, 0.024, 0, h - capH - 0.018, 0.02);
    addPart(g, mat.led, innerW - 0.08, 0.008, 0.018, 0, glassStartY + upperH * 0.66 - 0.01, 0.02);
  }

  const glassAreaH = upperH - 0.008;
  const glassY = glassStartY + 0.004;
  if (options.doubleDoor) {
    const gap = 0.004;
    const dw = (w - gap * 3) / 2;
    addGlassDoorFrame(g, mat, dw, glassAreaH, -dw / 2 - gap / 2, glassY, zFront);
    addGlassDoorFrame(g, mat, dw, glassAreaH, dw / 2 + gap / 2, glassY, zFront);
  } else {
    addGlassDoorFrame(g, mat, w - 0.004, glassAreaH, 0, glassY, zFront);
  }
}

// Forno elétrico inox de bancada (nicho inferior da Torre Quente, fiel a torre_quente.jpg).
function addElectricOven(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  yShelfTop: number,
  zFrontRef: number,
) {
  const g = new THREE.Group();
  const footH = 0.012;
  const zCenter = zFrontRef - d / 2 - 0.012;
  g.position.set(0, yShelfTop + footH, zCenter);
  parent.add(g);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addPart(g, mat.applianceBody, 0.026, footH, 0.026, sx * (w / 2 - 0.045), -footH, sz * (d / 2 - 0.045));
    }
  }

  // Corpo externo escuro + frente ampla em aço inox escovado
  addPart(g, mat.applianceBody, w - 0.006, h - 0.004, d - 0.016, 0, 0, -0.008, 0.004);
  const zFace = d / 2 - 0.008;
  const panelW = w * 0.175;
  const doorW = w - panelW - 0.004;
  const doorX = -w / 2 + doorW / 2 + 0.002;
  const panelX = w / 2 - panelW / 2 - 0.002;

  // Moldura prata/inox grossa no topo, esquerda e base + vidro amplo iluminado de amarelo quente
  addPart(g, mat.applianceSilver, doorW, h, 0.016, doorX, 0, zFace, 0.003);
  addPart(g, mat.blackGlass, doorW - 0.044, h - 0.056, 0.006, doorX, 0.028, zFace + 0.007, 0.002);
  addPart(g, mat.ovenWindow, doorW - 0.06, h - 0.072, 0.004, doorX, 0.036, zFace + 0.01);

  // Puxador horizontal cromado logo acima do visor
  addPart(g, mat.chrome, doorW - 0.052, 0.012, 0.018, doorX, h - 0.026, zFace + 0.018, 0.002);

  // Painel direito preto com display LED e teclas
  addPart(g, mat.blackGlass, panelW, h - 0.004, 0.016, panelX, 0.002, zFace, 0.002);
  addPart(g, mat.digitalLed, panelW * 0.62, h * 0.14, 0.004, panelX, h * 0.72, zFace + 0.009);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      addPart(
        g,
        mat.applianceSilver,
        panelW * 0.22,
        0.012,
        0.004,
        panelX + (col === 0 ? -panelW * 0.18 : panelW * 0.18),
        h * (0.22 + row * 0.1),
        zFace + 0.009,
      );
    }
  }
}

// Micro-ondas preto espelhado com puxador vertical cromado e botão giratório (nicho superior de torre_quente.jpg).
function addMicrowave(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  yShelfTop: number,
  zFrontRef: number,
) {
  const g = new THREE.Group();
  const footH = 0.01;
  const zCenter = zFrontRef - d / 2 - 0.018;
  g.position.set(0, yShelfTop + footH, zCenter);
  parent.add(g);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addPart(g, mat.applianceBody, 0.024, footH, 0.024, sx * (w / 2 - 0.04), -footH, sz * (d / 2 - 0.04));
    }
  }

  addPart(g, mat.applianceBody, w, h, d - 0.014, 0, 0, -0.006, 0.004);
  const zFace = d / 2 - 0.006;
  const panelW = w * 0.19;
  const doorW = w - panelW - 0.006;
  const doorX = -w / 2 + doorW / 2 + 0.003;
  const panelX = w / 2 - panelW / 2 - 0.002;

  // Moldura prata fininha contornando a frente + porta de vidro preto espelhado
  addPart(g, mat.applianceSilver, w + 0.006, h + 0.006, 0.008, 0, -0.003, zFace - 0.002, 0.003);
  addPart(g, mat.blackGlass, doorW, h - 0.004, 0.014, doorX, 0.002, zFace + 0.003, 0.002);

  // Puxador vertical cromado elegante na lateral direita da porta
  const handleX = doorX + doorW / 2 - 0.02;
  addPart(g, mat.chrome, 0.015, h * 0.72, 0.018, handleX, h * 0.14, zFace + 0.016, 0.003);

  // Painel direito preto com display LED, teclas e botão giratório cromado na base
  addPart(g, mat.blackGlass, panelW, h - 0.004, 0.014, panelX, 0.002, zFace + 0.003, 0.002);
  addPart(g, mat.digitalLed, panelW * 0.64, h * 0.13, 0.004, panelX, h * 0.76, zFace + 0.011);
  for (let row = 0; row < 3; row++) {
    addPart(g, mat.applianceSilver, panelW * 0.58, 0.01, 0.004, panelX, h * (0.44 + row * 0.09), zFace + 0.011);
  }
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.02, 0.015, 16), mat.chrome);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(panelX, h * 0.21, zFace + 0.014);
  g.add(dial);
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
  const capH = 0.018;
  const bodyD = d - 0.02;
  const zFront = d / 2 - 0.009;

  // Proporções reais da Torre Quente:
  // - Base 0,14..0,90 m (tampo alinhado com os balcões)
  // - Nicho inferior 0,90..1,29 m (39 cm) + divisória 1,29..1,308 m
  // - Nicho superior 1,308..1,699 m (39,1 cm) — base do aéreo 61 cm (1,59 m) fica em ~72–75% deste nicho!
  // - Portas superiores com exatamente 50 cm de altura (1,679..2,179 m), passantes 20 mm abaixo de 1,699 m
  const counterTopY = 0.9;
  const midShelfY = 1.29;
  const topDoorH = 0.5;
  const upperPass = 0.02;
  const topDoorY = h - capH - 0.003 - topDoorH; // 1,679 m -> altura exata de 50 cm
  const upperBoxY = topDoorY + upperPass; // 1,699 m -> 20 mm de aba passante abaixo da base superior

  addFourFeet(g, mat, w, d);

  // Laterais estruturais contínuas e fundo amadeirado profundo nos nichos
  addPart(g, mat.wood, board, h - footH - capH, bodyD, -w / 2 + board / 2, footH, -0.01);
  addPart(g, mat.wood, board, h - footH - capH, bodyD, w / 2 - board / 2, footH, -0.01);
  addPart(g, mat.woodDark, w - board * 2, h - footH - capH, 0.014, 0, footH, -d / 2 + 0.012);

  // Base inferior, tampo intermediário saliente (0.90m), prateleira divisória, base superior e chapéu
  addPart(g, mat.wood, w, board, bodyD, 0, footH, -0.01);
  addPart(g, mat.woodHoriz, w + 0.008, 0.026, d + 0.012, 0, counterTopY - 0.026, 0.004, 0.002);
  addPart(g, mat.woodHoriz, w - board * 2, board, bodyD - 0.004, 0, midShelfY, -0.01);
  addPart(g, mat.wood, w - board * 2, board, bodyD - 0.004, 0, upperBoxY, -0.01);
  addPart(g, mat.woodHoriz, w + 0.006, capH, d + 0.01, 0, h - capH, 0.003, 0.0018);
  addPart(g, mat.seam, w - 0.006, 0.005, 0.012, 0, h - capH - 0.004, zFront - 0.001);

  // 2 portas inferiores Off-White/Cinza alinhadas com o Balcão Pia e Balcão Cooktop (0.142..0.856m)
  const lowerDoorH = counterTopY - 0.026 - footH - 0.02;
  addLowerDoors(g, mat, 2, w, lowerDoorH, 0, footH + 0.002, zFront, 0.018, mat.woodDark);

  // Nicho inferior (0.90..1.29 m): Forno elétrico inox com folga ampla visível dentro do nicho
  const innerW = w - board * 2;
  const ovenW = innerW - 0.06;
  const ovenH = Math.min(0.285, midShelfY - counterTopY - 0.09);
  addElectricOven(g, mat, ovenW, ovenH, bodyD - 0.06, counterTopY, zFront + 0.006);

  // Nicho superior (1.31..1.69 m): Micro-ondas preto espelhado com folga ampla visível dentro do nicho
  const microW = innerW - 0.084;
  const microH = Math.min(0.265, upperBoxY - (midShelfY + board) - 0.095);
  addMicrowave(g, mat, microW, microH, bodyD - 0.095, midShelfY + board, zFront + 0.004);

  // Armário superior da Torre: 2 portas passantes de exatamente 50 cm (1,679..2,179 m)
  addUpperWoodDoors(g, mat, 2, w, topDoorH, 0, topDoorY, zFront + 0.002, false, upperPass);
}

// Depurador slim branco/inox fiel à foto completa.jpg.
function addDepurador(parent: THREE.Object3D, mat: MaterialSet, w: number, xOffset: number, yBase: number, zCenter: number) {
  const hoodW = w - 0.01;
  addPart(parent, mat.whiteGloss, hoodW, 0.074, 0.44, xOffset, yBase, zCenter + 0.06, 0.003);
  addPart(parent, mat.applianceSilver, hoodW * 0.42, 0.034, 0.01, xOffset, yBase + 0.02, zCenter + 0.28);
  addPart(parent, mat.blackGlass, hoodW * 0.16, 0.016, 0.012, xOffset, yBase + 0.029, zCenter + 0.282);
  addPart(parent, mat.inoxDark, hoodW - 0.06, 0.008, 0.34, xOffset, yBase - 0.002, zCenter + 0.05);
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
      // Composição real de 3,20m:
      // Aéreos rentes no topo em 2,20 m com a Torre e o Paneleiro (base do aéreo 1,20 m em 1,59 m ≈ 75% do nicho superior da torre).
      const backZ = -d / 2;
      const aerialD = 0.32;
      const aerialZ = backZ + aerialD / 2;
      const aerialTop = FLORENCA_AERIAL_TOP;
      addPaneleiroOrCristaleira(group, mat, 0.5, h, d, { doubleDoor: false, led: false, xOffset: -1.35, zCenter: 0 });
      addBalcaoBase(group, mat, 1.2, 0.9, d, { doors: 2, top: 'sink', xOffset: -0.5, zCenter: 0 });
      addAerialUnit(group, mat, 1.2, 0.61, aerialD, 3, -0.5, aerialTop - 0.61, aerialZ);
      addBalcaoBase(group, mat, 0.8, 0.9, d, { doors: 2, top: 'cooktop', xOffset: 0.5, zCenter: 0 });
      addAerialUnit(group, mat, 0.8, 0.34, aerialD, 1, 0.5, aerialTop - 0.34, aerialZ, true);
      addDepurador(group, mat, 0.8, 0.5, aerialTop - 0.34 - 0.074, aerialZ);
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
    // Aéreos rentes no topo em 2,20 m com a Torre Quente (base em ~1,585–1,59 m ≈ 75% do nicho superior da torre).
    inner.position.y = Math.max(0.8, FLORENCA_AERIAL_TOP - targetH);
  }
  root.add(inner);
  return root;
}

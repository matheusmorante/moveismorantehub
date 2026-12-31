import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Item } from './plan';
import {
  FLORENCA_AERIAL_TOP, isFlorencaCompositionModel,
  type FlorencaFinishSpec, type FlorencaModuleId, type ParsedFlorencaModel,
} from './florencaCatalog';
import { florencaReflections, florencaWood, mapFlorencaWood } from './florencaFinishes';

let inoxTextureCache: THREE.CanvasTexture | null | undefined;
let ovenGlowTextureCache: THREE.CanvasTexture | null | undefined;
let ledStripTextureCache: THREE.CanvasTexture | null | undefined;
let ledStripOffTextureCache: THREE.CanvasTexture | null | undefined;
let ledBackWashTextureCache: THREE.CanvasTexture | null | undefined;
let ledSideWashRightTextureCache: THREE.CanvasTexture | null | undefined;
let ledSideWashLeftTextureCache: THREE.CanvasTexture | null | undefined;
let ledShelfBounceTextureCache: THREE.CanvasTexture | null | undefined;
let ledStripHaloTextureCache: THREE.CanvasTexture | null | undefined;

const CRISTALEIRA_LED_COUNT = 30;
const CRISTALEIRA_LIGHT_INTENSITY = 0.82;
/** Cor de forro/costas de móvel (Eucatex/HDF cru): marrom claro sólido fosco. */
export const FURNITURE_BACK_BOARD_COLOR = 0xb68f67;
const BACK_SHEET_T = 0.003; // Chapas reais de costas/forro dos manuais Móveis Sul: 3 mm
const BACK_SHEET_GAP = 0.002; // Folga sutil entre placas para evidenciar a divisão real do manual
const PROFILE_H_COLOR = 0x8f7154;

function finalizeSharedTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.sharedCache = true;
  tex.needsUpdate = true;
  return tex;
}

function getLedStripTexture(): THREE.CanvasTexture | null {
  if (ledStripTextureCache !== undefined) return ledStripTextureCache;
  if (typeof document === 'undefined') {
    ledStripTextureCache = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    ledStripTextureCache = null;
    return null;
  }
  ctx.fillStyle = '#4a3519';
  ctx.fillRect(0, 0, 512, 32);
  // 30 diodos SMD branco-quente (~2850K) contínuos de ponta a ponta (kit 60 LEDs/m da Ref. 5595 Móveis Sul).
  const step = 512 / CRISTALEIRA_LED_COUNT;
  for (let i = 0; i < CRISTALEIRA_LED_COUNT; i++) {
    const cx = (i + 0.5) * step;
    const glow = ctx.createRadialGradient(cx, 16, 1.2, cx, 16, step * 0.58);
    glow.addColorStop(0, '#fffffa');
    glow.addColorStop(0.32, '#fff1c2');
    glow.addColorStop(0.68, '#f8c563');
    glow.addColorStop(1, '#4a3519');
    ctx.fillStyle = glow;
    ctx.fillRect(i * step, 0, step + 1, 32);
    // Núcleo brilhante do chip SMD
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 2.2, 11, 4.4, 10);
  }
  const tex = finalizeSharedTexture(canvas);
  ledStripTextureCache = tex;
  return tex;
}

function getLedStripOffTexture(): THREE.CanvasTexture | null {
  if (ledStripOffTextureCache !== undefined) return ledStripOffTextureCache;
  if (typeof document === 'undefined') {
    ledStripOffTextureCache = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    ledStripOffTextureCache = null;
    return null;
  }
  ctx.fillStyle = '#53493f';
  ctx.fillRect(0, 0, 512, 32);
  const step = 512 / CRISTALEIRA_LED_COUNT;
  for (let i = 0; i < CRISTALEIRA_LED_COUNT; i++) {
    const cx = (i + 0.5) * step;
    ctx.fillStyle = '#978764';
    ctx.fillRect(cx - 2.2, 11, 4.4, 10);
  }
  const tex = finalizeSharedTexture(canvas);
  ledStripOffTextureCache = tex;
  return tex;
}

function getLedBackWashTexture(): THREE.CanvasTexture | null {
  if (ledBackWashTextureCache !== undefined) return ledBackWashTextureCache;
  if (typeof document === 'undefined') {
    ledBackWashTextureCache = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    ledBackWashTextureCache = null;
    return null;
  }
  ctx.clearRect(0, 0, 512, 256);

  // Banho vertical quente nas costas de madeira logo abaixo da fita colada junto às costas.
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
  baseGrad.addColorStop(0, 'rgba(255, 240, 198, 0.56)');
  baseGrad.addColorStop(0.18, 'rgba(255, 218, 140, 0.34)');
  baseGrad.addColorStop(0.55, 'rgba(255, 202, 114, 0.14)');
  baseGrad.addColorStop(1, 'rgba(255, 192, 98, 0.03)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 256);

  // Micro-feixes/cones (scallops) dos 30 diodos irradiando para baixo no topo de cada nicho (foto oficial Móveis Sul).
  const step = 512 / CRISTALEIRA_LED_COUNT;
  for (let i = 0; i < CRISTALEIRA_LED_COUNT; i++) {
    const cx = (i + 0.5) * step;
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(0.62, 1.9);
    const cone = ctx.createRadialGradient(0, 0, 1, 0, 0, step * 1.15);
    cone.addColorStop(0, 'rgba(255, 250, 224, 0.72)');
    cone.addColorStop(0.42, 'rgba(255, 222, 148, 0.30)');
    cone.addColorStop(1, 'rgba(255, 205, 115, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.arc(0, 0, step * 1.15, 0, Math.PI);
    ctx.fill();
    ctx.restore();
  }

  const tex = finalizeSharedTexture(canvas);
  ledBackWashTextureCache = tex;
  return tex;
}

function getLedSideWashTexture(mirrorHorizontal: boolean): THREE.CanvasTexture | null {
  const cached = mirrorHorizontal ? ledSideWashLeftTextureCache : ledSideWashRightTextureCache;
  if (cached !== undefined) return cached;
  if (typeof document === 'undefined') {
    if (mirrorHorizontal) ledSideWashLeftTextureCache = null;
    else ledSideWashRightTextureCache = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (mirrorHorizontal) ledSideWashLeftTextureCache = null;
    else ledSideWashRightTextureCache = null;
    return null;
  }
  ctx.clearRect(0, 0, 256, 256);

  const originX = mirrorHorizontal ? 248 : 8;
  // Feixe quente nascendo no canto superior traseiro (onde a fita encosta próximo às costas).
  const cornerGlow = ctx.createRadialGradient(originX, 6, 4, originX, 26, 235);
  cornerGlow.addColorStop(0, 'rgba(255, 246, 212, 0.72)');
  cornerGlow.addColorStop(0.22, 'rgba(255, 220, 142, 0.36)');
  cornerGlow.addColorStop(0.58, 'rgba(255, 202, 112, 0.12)');
  cornerGlow.addColorStop(1, 'rgba(255, 192, 98, 0)');
  ctx.fillStyle = cornerGlow;
  ctx.fillRect(0, 0, 256, 256);

  // Leve brilho acompanhando a borda superior da lateral do vão.
  const topGlow = ctx.createLinearGradient(0, 0, 0, 76);
  topGlow.addColorStop(0, 'rgba(255, 232, 174, 0.22)');
  topGlow.addColorStop(1, 'rgba(255, 210, 130, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, 256, 76);

  const tex = finalizeSharedTexture(canvas);
  if (mirrorHorizontal) ledSideWashLeftTextureCache = tex;
  else ledSideWashRightTextureCache = tex;
  return tex;
}

function getLedShelfBounceTexture(): THREE.CanvasTexture | null {
  if (ledShelfBounceTextureCache !== undefined) return ledShelfBounceTextureCache;
  if (typeof document === 'undefined') {
    ledShelfBounceTextureCache = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    ledShelfBounceTextureCache = null;
    return null;
  }
  ctx.clearRect(0, 0, 128, 128);
  // y=0 corresponde às costas (-Z após rotation.x = -PI/2); y=128 corresponde à frente (+Z).
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255, 230, 166, 0.36)');
  grad.addColorStop(0.45, 'rgba(255, 214, 134, 0.16)');
  grad.addColorStop(1, 'rgba(255, 200, 112, 0.02)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = finalizeSharedTexture(canvas);
  ledShelfBounceTextureCache = tex;
  return tex;
}

function getLedStripHaloTexture(): THREE.CanvasTexture | null {
  if (ledStripHaloTextureCache !== undefined) return ledStripHaloTextureCache;
  if (typeof document === 'undefined') {
    ledStripHaloTextureCache = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    ledStripHaloTextureCache = null;
    return null;
  }
  ctx.clearRect(0, 0, 256, 64);
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(255, 240, 195, 0)');
  grad.addColorStop(0.28, 'rgba(255, 242, 200, 0.52)');
  grad.addColorStop(0.55, 'rgba(255, 216, 136, 0.22)');
  grad.addColorStop(1, 'rgba(255, 198, 108, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 64);

  const tex = finalizeSharedTexture(canvas);
  ledStripHaloTextureCache = tex;
  return tex;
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

  const tex = finalizeSharedTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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

  const tex = finalizeSharedTexture(canvas);
  ovenGlowTextureCache = tex;
  return tex;
}

type MaterialSet = {
  wood: THREE.MeshStandardMaterial;
  woodHoriz: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  backBoard: THREE.MeshStandardMaterial;
  profileH: THREE.MeshStandardMaterial;
  woodReveal: THREE.MeshStandardMaterial;
  door: THREE.MeshPhysicalMaterial;
  foot: THREE.MeshStandardMaterial;
  champagneFrame: THREE.MeshStandardMaterial;
  reflectaBorder: THREE.MeshStandardMaterial;
  reflectaGlass: THREE.MeshPhysicalMaterial;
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
  const envMap = florencaReflections();
  const inoxTex = getInoxTexture();
  const ovenTex = getOvenGlowTexture();
  const ledTex = getLedStripTexture();

  return {
    wood: new THREE.MeshStandardMaterial({
      map: florencaWood(palette),
      vertexColors: true,
      roughness: 0.51,
    }),
    woodHoriz: new THREE.MeshStandardMaterial({
      map: florencaWood(palette, true),
      vertexColors: true,
      roughness: 0.51,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      map: florencaWood(palette),
      vertexColors: true,
      roughness: 0.51,
    }),
    backBoard: new THREE.MeshStandardMaterial({
      name: 'furniture-back-board',
      color: FURNITURE_BACK_BOARD_COLOR,
      roughness: 0.92,
      metalness: 0,
      envMapIntensity: 0,
    }),
    profileH: new THREE.MeshStandardMaterial({
      name: 'furniture-profile-h',
      color: PROFILE_H_COLOR,
      roughness: 0.85,
      metalness: 0,
      envMapIntensity: 0,
    }),
    woodReveal: new THREE.MeshStandardMaterial({
      map: florencaWood(palette, true),
      vertexColors: true,
      roughness: 0.51,
    }),
    door: new THREE.MeshPhysicalMaterial({
      // Canary/Off-White usa laca alto brilho Off-White creme-marfim (#E4D6CB/#EADFD6 na referência, sem estourar
      // para branco sob ACES) com reflexo nítido de janela e ambiente. Angelin/Cinza é sólido fosco (#c4beb9).
      color: new THREE.Color(palette.door),
      roughness: palette.doorRoughness,
      metalness: 0,
      clearcoat: palette.doorClearcoat,
      clearcoatRoughness: palette.doorClearcoatRoughness,
      ior: palette.id === 'canary' ? 1.62 : 1.5,
      reflectivity: palette.id === 'canary' ? 1 : 0,
      specularIntensity: palette.id === 'canary' ? 1 : 0,
      envMap,
      envMapIntensity: palette.id === 'canary' ? 1.35 : 0,
    }),
    foot: new THREE.MeshStandardMaterial({
      color: palette.foot,
      envMap,
      envMapIntensity: 0.47,
      roughness: 0.3,
      metalness: 0.65,
    }),
    champagneFrame: new THREE.MeshStandardMaterial({
      color: 0x8e8669,
      envMap,
      envMapIntensity: 0.48,
      roughness: 0.26,
      metalness: 0.72,
    }),
    reflectaBorder: new THREE.MeshStandardMaterial({
      color: 0x545547,
      envMap,
      envMapIntensity: 0.26,
      roughness: 0.24,
      metalness: 0.16,
    }),
    reflectaGlass: new THREE.MeshPhysicalMaterial({
      color: 0x736c5b,
      transparent: true,
      opacity: 0.46,
      envMap,
      envMapIntensity: 0.52,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: palette.glass,
      transparent: true,
      opacity: 0.72,
      envMap,
      envMapIntensity: 0.3,
      roughness: 0.075,
      clearcoat: 0.85,
      clearcoatRoughness: 0.055,
    }),
    inox: new THREE.MeshStandardMaterial({
      color: inoxTex ? 0xffffff : 0xdce2e8,
      map: inoxTex,
      envMap,
      envMapIntensity: 0.37,
      roughness: 0.24,
      metalness: 0.76,
    }),
    inoxDark: new THREE.MeshStandardMaterial({
      envMap,
      envMapIntensity: 0.32,
      color: 0xa4aeb8,
      roughness: 0.32,
      metalness: 0.7,
    }),
    chrome: new THREE.MeshStandardMaterial({
      envMap,
      envMapIntensity: 0.4,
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
      envMap,
      envMapIntensity: 0.16,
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
      map: ovenTex,
      emissive: 0x8a571c,
      emissiveMap: ovenTex,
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
      color: ledTex ? 0xffffff : 0xfff5db,
      map: ledTex,
      emissive: 0xffd27d,
      emissiveMap: ledTex,
      emissiveIntensity: 2.1,
      roughness: 0.18,
    }),
    seam: new THREE.MeshStandardMaterial({
      color: 0x32271d,
      roughness: 0.9,
    }),
  };
}

export type FlorencaArticulation = {
  target: THREE.Object3D;
  kind: 'hinge-y' | 'hinge-x' | 'slide-z';
  closed: number;
  open: number;
  safeOpen?: number;
  start?: number;
  end?: number;
};

type FlorencaGasStrut = {
  barrel: THREE.Object3D;
  rod: THREE.Object3D;
  hinge: THREE.Object3D;
  anchorY: number;
  anchorZ: number;
  doorOffsetY: number;
  doorOffsetZ: number;
  barrelLen: number;
  rodLen: number;
};

export type FlorencaLedRig = {
  ledMaterial: THREE.MeshStandardMaterial;
  glassMaterial: THREE.MeshPhysicalMaterial;
  lights: THREE.PointLight[];
  glowObjects: THREE.Object3D[];
  sensorRingMaterial?: THREE.MeshStandardMaterial;
};

const STANDARD_HINGE_OPEN = Math.PI * 0.488;
const CORNER_AERIAL_DEPURADOR_OPEN = Math.PI * 0.26;

let activeArticulations: FlorencaArticulation[] | null = null;
let activeStruts: FlorencaGasStrut[] | null = null;
let activeLeds: FlorencaLedRig[] | null = null;

function registerArticulation(entry: FlorencaArticulation) {
  if (activeArticulations) activeArticulations.push(entry);
}

function registerStrut(entry: FlorencaGasStrut) {
  if (activeStruts) activeStruts.push(entry);
}

function registerLedRig(entry: FlorencaLedRig) {
  if (activeLeds) activeLeds.push(entry);
}

function applyLedRigState(rig: FlorencaLedRig, enabled: boolean) {
  const onTex = getLedStripTexture();
  const offTex = getLedStripOffTexture();

  if (enabled) {
    rig.ledMaterial.color.setHex(onTex ? 0xffffff : 0xfff8e2);
    rig.ledMaterial.map = onTex;
    rig.ledMaterial.emissive.setHex(0xffd27a);
    rig.ledMaterial.emissiveMap = onTex;
    rig.ledMaterial.emissiveIntensity = 3.2;
    rig.ledMaterial.roughness = 0.15;
    rig.ledMaterial.toneMapped = false;

    // Com o LED aceso, o vidro Reflecta bronze-oliva torna-se translúcido destacando as 4 fileiras de diodos.
    rig.glassMaterial.color.setHex(0x6b6a55);
    rig.glassMaterial.opacity = 0.34;
    rig.glassMaterial.roughness = 0.06;
    rig.glassMaterial.metalness = 0.16;
    rig.glassMaterial.envMapIntensity = 0.44;
    rig.glassMaterial.emissive.setHex(0x3a2a10);
    rig.glassMaterial.emissiveIntensity = 0.07;

    for (const light of rig.lights) {
      light.visible = true;
      light.intensity = CRISTALEIRA_LIGHT_INTENSITY;
    }
    for (const glow of rig.glowObjects) glow.visible = true;
    if (rig.sensorRingMaterial) {
      rig.sensorRingMaterial.emissive.setHex(0xffd27a);
      rig.sensorRingMaterial.emissiveIntensity = 0.9;
    }
  } else {
    rig.ledMaterial.color.setHex(offTex ? 0xffffff : 0x53493f);
    rig.ledMaterial.map = offTex;
    rig.ledMaterial.emissive.setHex(0x000000);
    rig.ledMaterial.emissiveMap = null;
    rig.ledMaterial.emissiveIntensity = 0;
    rig.ledMaterial.roughness = 0.58;
    rig.ledMaterial.toneMapped = true;

    // Com o LED desligado, o vidro Reflecta fica mais escuro e espelhado como na peça real.
    rig.glassMaterial.color.setHex(0x4a4c3e);
    rig.glassMaterial.opacity = 0.74;
    rig.glassMaterial.roughness = 0.05;
    rig.glassMaterial.metalness = 0.48;
    rig.glassMaterial.envMapIntensity = 0.78;
    rig.glassMaterial.emissive.setHex(0x000000);
    rig.glassMaterial.emissiveIntensity = 0;

    for (const light of rig.lights) {
      light.intensity = 0;
      light.visible = false;
    }
    for (const glow of rig.glowObjects) glow.visible = false;
    if (rig.sensorRingMaterial) {
      rig.sensorRingMaterial.emissive.setHex(0x475569);
      rig.sensorRingMaterial.emissiveIntensity = 0.05;
    }
  }

  rig.ledMaterial.needsUpdate = true;
  rig.glassMaterial.needsUpdate = true;
}

export function setFlorencaLedEnabled(root: THREE.Object3D, enabled: boolean) {
  const rigs = root.userData.florencaLeds as FlorencaLedRig[] | undefined;
  if (!rigs?.length) return;
  for (const rig of rigs) applyLedRigState(rig, enabled);
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function updateGasStrut(strut: FlorencaGasStrut) {
  const angle = strut.hinge.rotation.x;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const doorY = strut.hinge.position.y + strut.doorOffsetY * c - strut.doorOffsetZ * s;
  const doorZ = strut.hinge.position.z + strut.doorOffsetY * s + strut.doorOffsetZ * c;
  const dy = doorY - strut.anchorY;
  const dz = doorZ - strut.anchorZ;
  const dist = Math.max(0.06, Math.hypot(dy, dz));
  strut.barrel.rotation.x = Math.atan2(dz, dy);
  strut.rod.position.y = dist - strut.rodLen / 2;
}

export function setFlorencaOpenFactor(root: THREE.Object3D, factor: number) {
  const list = root.userData.florencaArticulations as FlorencaArticulation[] | undefined;
  const clamped = Math.max(0, Math.min(1, factor));
  if (list?.length) {
    for (const item of list) {
      const start = item.start ?? 0;
      const end = item.end ?? 1;
      const local = clamped <= start ? 0 : clamped >= end ? 1 : (clamped - start) / Math.max(0.001, end - start);
      // O integrador já acelera e freia as folhas comuns. Uma segunda curva
      // concentrava quase todo o giro nos primeiros quadros da animação.
      const eased = start === 0 && end === 1 ? local : easeInOutCubic(local);
      const targetOpen = item.safeOpen ?? item.open;
      const val = item.closed + (targetOpen - item.closed) * eased;
      if (item.kind === 'hinge-y') item.target.rotation.y = val;
      else if (item.kind === 'hinge-x') item.target.rotation.x = val;
      else item.target.position.z = val;
    }
  }
  const struts = root.userData.florencaStruts as FlorencaGasStrut[] | undefined;
  if (struts?.length) {
    for (const strut of struts) updateGasStrut(strut);
  }
}

// Dobradiça metálica caneco discreta montada na lateral interna da caixa, recuada atrás da face traseira da folha.
function addCupHinge(parent: THREE.Object3D, mat: MaterialSet, x: number, y: number, z: number, side: -1 | 1) {
  addPart(parent, mat.inoxDark, 0.014, 0.036, 0.044, x + side * 0.008, y - 0.018, z - 0.028);
  addPart(parent, mat.chrome, 0.008, 0.02, 0.022, x + side * 0.014, y - 0.01, z - 0.016);
}

// Pistão a gás interno articulado do aéreo basculante (Ref. 5555 — pistão a gás n° 60).
function addGasStrut(
  parent: THREE.Object3D,
  mat: MaterialSet,
  wallInnerX: number,
  side: -1 | 1,
  yBottom: number,
  h: number,
  zFront: number,
  hinge: THREE.Object3D,
  doorH: number,
) {
  const strutX = wallInnerX - side * 0.016;
  const anchorY = yBottom + Math.min(0.07, h * 0.24);
  const anchorZ = zFront - 0.12;
  const doorOffsetY = -Math.min(0.092, doorH * 0.29);
  const doorOffsetZ = -0.03;
  const openAngle = -Math.PI * 0.43;

  const distAt = (angle: number) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const doorY = hinge.position.y + doorOffsetY * c - doorOffsetZ * s;
    const doorZ = hinge.position.z + doorOffsetY * s + doorOffsetZ * c;
    return Math.hypot(doorY - anchorY, doorZ - anchorZ);
  };
  const dMin = Math.min(distAt(0), distAt(openAngle));
  const dMax = Math.max(distAt(0), distAt(openAngle));
  // Dimensiona cilindro e haste para manter curso telescópico real sem vazar no fundo (fechado) nem soltar (aberto).
  const barrelLen = Math.max(0.08, Math.min(dMin - 0.014, dMax * 0.55));
  const rodLen = Math.max(0.08, Math.min(dMin - 0.008, Math.max(barrelLen, dMax - barrelLen + 0.022)));

  // Suporte metálico fixo parafusado na lateral interna da caixa com pino horizontal até a rótula do cilindro.
  addPart(parent, mat.inoxDark, 0.004, 0.028, 0.028, wallInnerX - side * 0.002, anchorY - 0.014, anchorZ);
  const boxPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.01, 10), mat.chrome);
  boxPin.rotation.z = Math.PI / 2;
  boxPin.position.set(wallInnerX - side * 0.007, anchorY, anchorZ);
  parent.add(boxPin);

  // Braço em L fixado na face interna da porta com pino paralelo ao eixo de giro (X) até a rótula da haste.
  const localWallDoorX = wallInnerX - hinge.position.x;
  const bracketX = localWallDoorX - side * 0.004;
  addPart(hinge, mat.inoxDark, 0.004, 0.022, 0.018, bracketX, doorOffsetY - 0.011, -0.025);
  const doorPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.006, 10), mat.chrome);
  doorPin.rotation.z = Math.PI / 2;
  doorPin.position.set(bracketX - side * 0.005, doorOffsetY, doorOffsetZ);
  hinge.add(doorPin);

  const strut = new THREE.Group();
  strut.position.set(strutX, anchorY, anchorZ);
  const baseJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 10), mat.inoxDark);
  baseJoint.rotation.z = Math.PI / 2;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, barrelLen, 12), mat.applianceBody);
  barrel.position.y = barrelLen / 2;
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.008, 12), mat.inoxDark);
  seal.position.y = barrelLen - 0.002;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, rodLen, 10), mat.chrome);
  const tipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 10, 8), mat.inoxDark);
  tipJoint.position.y = rodLen / 2;
  rod.add(tipJoint);
  strut.add(baseJoint, barrel, seal, rod);
  parent.add(strut);

  const entry: FlorencaGasStrut = {
    barrel: strut,
    rod,
    hinge,
    anchorY,
    anchorZ,
    doorOffsetY,
    doorOffsetZ,
    barrelLen,
    rodLen,
  };
  updateGasStrut(entry);
  registerStrut(entry);
}

type BackLayout = 'none' | 'single' | 'split-h' | 'split-h-profile' | 'aereo-120';

// Caixaria interna oca em MDF 15 mm (laterais, base, topo/travessas, prateleira e costas externas 3 mm).
function addHollowBox(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  yBottom: number,
  zCenter: number,
  options: { shelf?: boolean; topClosed?: boolean; board?: number; backMode?: BackLayout; backMarginX?: number } = {},
) {
  const board = options.board ?? 0.015;
  const innerW = Math.max(0.04, w - board * 2);
  const backMode = options.backMode ?? 'single';
  const reserveBack = backMode !== 'none';
  // Reserva 3 mm atrás da caixaria para pregar o forro por fora sem alterar a profundidade total nem a frente.
  const boxD = reserveBack ? Math.max(0.06, d - BACK_SHEET_T) : d;
  const boxZ = reserveBack ? zCenter + BACK_SHEET_T / 2 : zCenter;

  addPart(parent, mat.wood, board, h, boxD, -w / 2 + board / 2, yBottom, boxZ);
  addPart(parent, mat.wood, board, h, boxD, w / 2 - board / 2, yBottom, boxZ);
  addPart(parent, mat.woodHoriz, innerW, board, boxD, 0, yBottom, boxZ);

  if (options.topClosed) {
    addPart(parent, mat.woodHoriz, innerW, board, boxD, 0, yBottom + h - board, boxZ);
  } else {
    // Balcões usam travessas superiores de MDF (frente e trás) mantendo vão superior aberto sob o tampo.
    addPart(parent, mat.woodHoriz, innerW, board, 0.065, 0, yBottom + h - board, boxZ - boxD / 2 + 0.0325);
    addPart(parent, mat.woodHoriz, innerW, board, 0.055, 0, yBottom + h - board, boxZ + boxD / 2 - 0.0275);
  }

  if (options.shelf) {
    const shelfD = Math.max(0.08, boxD - 0.03);
    addPart(parent, mat.woodHoriz, innerW - 0.002, 0.015, shelfD, 0, yBottom + h * 0.48, boxZ - 0.008);
  }

  if (reserveBack) {
    addModuleBackCover(parent, mat, w, yBottom, h, zCenter - d / 2, backMode, options.backMarginX ?? 0.0025);
  }
}

function addProfileH(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  y: number,
  zOuterBack: number,
  x = 0,
) {
  const bar = addPart(parent, mat.profileH, w, 0.008, BACK_SHEET_T + 0.0012, x, y - 0.004, zOuterBack + BACK_SHEET_T / 2 - 0.0004);
  bar.castShadow = false;
  bar.userData.furnitureProfileH = true;
  return bar;
}

function addModuleBackCover(
  parent: THREE.Object3D,
  mat: MaterialSet,
  moduleW: number,
  yBottom: number,
  totalH: number,
  zOuterBack: number,
  layout: Exclude<BackLayout, 'none'>,
  sideMargin = 0.0025,
) {
  const coverW = Math.max(0.05, moduleW - sideMargin * 2);
  const zCenter = zOuterBack + BACK_SHEET_T / 2;

  if (layout === 'single') {
    addBackPanel(parent, mat, coverW, totalH - 0.002, BACK_SHEET_T, 0, yBottom + 0.001, zCenter);
    return;
  }

  if (layout === 'split-h' || layout === 'split-h-profile') {
    const halfH = (totalH - 0.002 - BACK_SHEET_GAP) / 2;
    addBackPanel(parent, mat, coverW, halfH, BACK_SHEET_T, 0, yBottom + 0.001, zCenter);
    addBackPanel(parent, mat, coverW, halfH, BACK_SHEET_T, 0, yBottom + 0.001 + halfH + BACK_SHEET_GAP, zCenter);
    if (layout === 'split-h-profile') {
      addProfileH(parent, mat, coverW, yBottom + 0.001 + halfH + BACK_SHEET_GAP / 2, zOuterBack);
    }
    return;
  }

  // Aéreo 120 cm (Ref. 5551): 2 chapas horizontais no vão esquerdo (80 cm) + 1 inteiriça no vão direito (40 cm).
  const rightW = Math.min(0.4, coverW * 0.34);
  const leftW = coverW - rightW - BACK_SHEET_GAP;
  const leftX = -coverW / 2 + leftW / 2;
  const rightX = coverW / 2 - rightW / 2;
  const halfH = (totalH - 0.002 - BACK_SHEET_GAP) / 2;
  addBackPanel(parent, mat, leftW, halfH, BACK_SHEET_T, leftX, yBottom + 0.001, zCenter);
  addBackPanel(parent, mat, leftW, halfH, BACK_SHEET_T, leftX, yBottom + 0.001 + halfH + BACK_SHEET_GAP, zCenter);
  addBackPanel(parent, mat, rightW, totalH - 0.002, BACK_SHEET_T, rightX, yBottom + 0.001, zCenter);
}

function addBackPanel(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  backSide: '-z' | '-x' = '-z',
  innerMat: THREE.Material = mat.woodDark,
) {
  // Costas externas em forro marrom claro sólido (verso e bordas); apenas a face voltada para dentro fica amadeirada.
  const materials: THREE.Material[] = [
    mat.backBoard,
    mat.backBoard,
    mat.backBoard,
    mat.backBoard,
    mat.backBoard,
    mat.backBoard,
  ];
  materials[backSide === '-x' ? 0 : 4] = innerMat;
  const mesh = addPart(parent, materials, w, h, d, x, y, z);
  mesh.userData.furnitureBackBoard = true;
  return mesh;
}

function addPart(
  parent: THREE.Object3D,
  material: THREE.Material | THREE.Material[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  radius = 0,
  pivot?: THREE.Vector3,
) {
  const geo = radius > 0
    ? new RoundedBoxGeometry(w, h, d, 2, radius)
    : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y + h / 2, z);
  mapFlorencaWood(mesh, pivot);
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

  // Arredondamento milimétrico da fita de borda. Recuar o perfil da tampa
  // preserva a largura, a espessura da frente e a folga entre as folhas.
  const edge = 0.0009;
  const depth = w - edge * 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSegments: 2, bevelSize: edge, bevelThickness: edge, bevelOffset: -edge,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2);

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, yBottom, zBack);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// A travessa de 14 mm fica 1,5 mm atrás da frente e 1,5 mm à frente
// da caixa. Superfícies coincidentes misturariam os veios ao mover a câmera.
function addWoodReveal(
  parent: THREE.Object3D, mat: MaterialSet, width: number, height: number, x: number, y: number, zBack: number,
) {
  addPart(parent, mat.woodReveal, width - 0.006, height + 0.014, 0.014, x, y - 0.01, zBack - 0.0085);
}

// Portas inferiores Off-White (alto brilho) / Cinza (fosco sólido) com cava/chanfro 45° interno no topo e dobradiças animáveis.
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
  options?: { openAngle?: number; start?: number; end?: number },
) {
  const gap = 0.0038;
  const thickness = 0.016;
  const zBack = zFront - thickness / 2;
  const zFrontPlane = zFront + thickness / 2;
  const doorW = (areaW - gap * (count + 1)) / count;
  const maxAngle = options?.openAngle ?? STANDARD_HINGE_OPEN;

  // Canal/cava amadeirado recuado atrás da borda chanfrada no topo (visível no vídeo 0:08–0:21)
  if (topRevealH > 0.002) {
    addWoodReveal(parent, mat, areaW, topRevealH, xCenter, yBottom + doorH, zBack);
  }

  for (let i = 0; i < count; i++) {
    const cx = xCenter - areaW / 2 + gap + doorW / 2 + i * (doorW + gap);
    // Dobradiça na borda frontal externa (full overlay): evita invasão lateral em módulos vizinhos e gavetas.
    const hingeSide: -1 | 1 = (count > 1 && i === count - 1) ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(cx + hingeSide * (doorW / 2), yBottom, zFrontPlane);
    parent.add(pivot);
    addChamferedFront(pivot, mat.door, doorW, doorH, thickness, -hingeSide * (doorW / 2), 0, -thickness, 0.014);

    if (doorH > 0.35 && (i === 0 || i === count - 1)) {
      const hingeX = xCenter + hingeSide * (areaW / 2 - 0.015);
      addCupHinge(parent, mat, hingeX, yBottom + Math.min(0.11, doorH * 0.2), zBack, -hingeSide as -1 | 1);
      addCupHinge(parent, mat, hingeX, yBottom + doorH - Math.min(0.11, doorH * 0.2), zBack, -hingeSide as -1 | 1);
    }

    const openAngle = hingeSide === -1 ? -maxAngle : maxAngle;
    registerArticulation({
      target: pivot,
      kind: 'hinge-y',
      closed: 0,
      open: openAngle,
      start: options?.start,
      end: options?.end,
    });
  }
}

// Portas superiores de madeira com puxador passante de 20 mm na parte inferior (vídeo 0:37–0:43) e articulação.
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
  tiltUp = false,
  openAngleOverride?: number,
): THREE.Group[] {
  const gap = 0.0035;
  const doorW = (areaW - gap * (count + 1)) / count;
  const woodMat = horizontalGrain ? mat.woodHoriz : mat.wood;
  const zBack = zFront - 0.008;
  const zFrontPlane = zFront + 0.008;
  const maxAngle = openAngleOverride ?? STANDARD_HINGE_OPEN;
  const pivots: THREE.Group[] = [];

  for (let i = 0; i < count; i++) {
    const cx = xCenter - areaW / 2 + gap + doorW / 2 + i * (doorW + gap);
    if (tiltUp) {
      // Basculante (Ref. 5555): pivô na quina frontal superior abrindo ~77° para cima sem tocar o chapéu.
      const pivot = new THREE.Group();
      pivot.position.set(cx, yBottom + areaH, zFrontPlane);
      parent.add(pivot);
      addPart(pivot, woodMat, doorW, areaH, 0.016, 0, -areaH, -0.008, 0.0016, pivot.position);
      registerArticulation({ target: pivot, kind: 'hinge-x', closed: 0, open: -Math.PI * 0.43 });
      pivots.push(pivot);
      continue;
    }

    const hingeSide: -1 | 1 = (count > 1 && i === count - 1) ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(cx + hingeSide * (doorW / 2), yBottom, zFrontPlane);
    parent.add(pivot);
    addPart(pivot, woodMat, doorW, areaH, 0.016, -hingeSide * (doorW / 2), 0, -0.008, 0.0016, pivot.position);

    if (i === 0 || i === count - 1) {
      const hingeX = xCenter + hingeSide * (areaW / 2 - 0.015);
      addCupHinge(parent, mat, hingeX, yBottom + passOverhang + 0.08, zBack, -hingeSide as -1 | 1);
      addCupHinge(parent, mat, hingeX, yBottom + areaH - 0.08, zBack, -hingeSide as -1 | 1);
    }

    const openAngle = hingeSide === -1 ? -maxAngle : maxAngle;
    registerArticulation({ target: pivot, kind: 'hinge-y', closed: 0, open: openAngle });
    pivots.push(pivot);
  }
  return pivots;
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
  g.userData.florencaOverlay = true;
  parent.add(g);

  const capH = 0.018;
  const passOverhang = 0.02; // 20 mm exatos de porta passante abaixo da caixa (vídeo 0:41)
  const bodyD = d - 0.02;
  const bodyH = h - capH - passOverhang;

  // Costas externas 3 mm conforme manuais: Aéreo 40 (Ref. 5606) e Basculante 80 (Ref. 5555) = 1 peça;
  // Aéreo 80 (Ref. 5568) = 2 horizontais; Aéreo 120 (Ref. 5551) = 2 esq. + 1 inteiriça dir.
  const backMode: BackLayout = basculante || doors <= 1
    ? 'single'
    : doors === 2
      ? 'split-h'
      : 'aereo-120';
  addHollowBox(g, mat, w - 0.002, bodyH, bodyD, passOverhang, -0.01, {
    shelf: !basculante,
    topClosed: true,
    board: 0.015,
    backMode,
  });
  addPart(g, mat.woodHoriz, w, capH, d + 0.006, 0, h - capH, 0.002, 0.0015);

  const zFront = d / 2 - 0.005;
  const doorH = h - capH - 0.003;
  const pivots = addUpperWoodDoors(g, mat, basculante ? 1 : doors, w, doorH, 0, 0, zFront, basculante, passOverhang, basculante);
  if (basculante && pivots[0]) {
    const innerHalfW = (w - 0.002) / 2 - 0.015;
    addGasStrut(g, mat, -innerHalfW, -1, passOverhang, bodyH, d / 2 - 0.01, pivots[0], doorH);
    addGasStrut(g, mat, innerHalfW, 1, passOverhang, bodyH, d / 2 - 0.01, pivots[0], doorH);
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
  hingeSide: -1 | 1 = -1,
) {
  const depth = 0.018;
  const zBack = zFront - depth / 2;
  const zFrontPlane = zFront + depth / 2;
  const pivot = new THREE.Group();
  pivot.position.set(x + hingeSide * (w / 2), yBottom, zFrontPlane);
  parent.add(pivot);
  const localX = -hingeSide * (w / 2);

  const rail = 0.048;
  // Meia-esquadria real. Os veios mudam de direção exatamente na junta a 45°.
  const corners = [
    new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0),
    new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h),
  ];
  const inner = corners.map(point => new THREE.Vector2(
    point.x - Math.sign(point.x) * rail,
    point.y === 0 ? rail : h - rail,
  ));
  const bevel = 0.0006;
  corners.forEach((start, i) => {
    const next = (i + 1) % corners.length;
    const shape = new THREE.Shape([start, corners[next], inner[next], inner[i]]);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: depth - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2,
    });
    geometry.translate(0, 0, bevel - depth / 2);
    const piece = new THREE.Mesh(geometry, i % 2 === 0 ? mat.woodHoriz : mat.wood);
    piece.position.set(localX, 0, -depth / 2);
    mapFlorencaWood(piece, pivot.position, i % 2 === 0 ? 'rail' : 'stile');
    piece.castShadow = piece.receiveShadow = true;
    pivot.add(piece);
  });

  const glassMesh = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.05, w - rail * 2 + 0.004), Math.max(0.05, h - rail * 2 + 0.004), 0.006),
    mat.glass,
  );
  glassMesh.position.set(localX, h / 2, -0.011);
  glassMesh.castShadow = false;
  glassMesh.receiveShadow = true;
  pivot.add(glassMesh);

  addCupHinge(parent, mat, x + hingeSide * (w / 2 - 0.015), yBottom + 0.14, zBack, -hingeSide as -1 | 1);
  addCupHinge(parent, mat, x + hingeSide * (w / 2 - 0.015), yBottom + h - 0.14, zBack, -hingeSide as -1 | 1);

  const openAngle = hingeSide === -1 ? -STANDARD_HINGE_OPEN : STANDARD_HINGE_OPEN;
  registerArticulation({ target: pivot, kind: 'hinge-y', closed: 0, open: openAngle });
}

// Porta superior da nova Cristaleira Florença: perfil fino metálico champagne + serigrafia + vidro reflecta inteiriço.
function addMetalGlassDoor(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  x: number,
  yBottom: number,
  zFront: number,
  hingeSide: -1 | 1 = -1,
  glassMaterial: THREE.MeshPhysicalMaterial = mat.reflectaGlass,
) {
  const depth = 0.018;
  const zBack = zFront - depth / 2;
  const zFrontPlane = zFront + depth / 2;
  const pivot = new THREE.Group();
  pivot.position.set(x + hingeSide * (w / 2), yBottom, zFrontPlane);
  parent.add(pivot);
  const localX = -hingeSide * (w / 2);

  const profileW = 0.009; // Perfil fino de alumínio champagne na borda externa
  // 4 perfis externos de alumínio champagne/bronze
  addPart(pivot, mat.champagneFrame, w, profileW, depth, localX, 0, -depth / 2);
  addPart(pivot, mat.champagneFrame, w, profileW, depth, localX, h - profileW, -depth / 2);
  addPart(pivot, mat.champagneFrame, profileW, h - profileW * 2, depth, localX - w / 2 + profileW / 2, profileW, -depth / 2);
  addPart(pivot, mat.champagneFrame, profileW, h - profileW * 2, depth, localX + w / 2 - profileW / 2, profileW, -depth / 2);

  // Faixa serigrafada bronze-oliva atrás do vidro no perímetro interno da porta (como nas fotos da Multiloja)
  const borderW = 0.022;
  const innerW = w - profileW * 2;
  const innerH = h - profileW * 2;
  addPart(pivot, mat.reflectaBorder, innerW, borderW, 0.004, localX, profileW, -0.006);
  addPart(pivot, mat.reflectaBorder, innerW, borderW, 0.004, localX, h - profileW - borderW, -0.006);
  addPart(pivot, mat.reflectaBorder, borderW, innerH - borderW * 2, 0.004, localX - innerW / 2 + borderW / 2, profileW + borderW, -0.006);
  addPart(pivot, mat.reflectaBorder, borderW, innerH - borderW * 2, 0.004, localX + innerW / 2 - borderW / 2, profileW + borderW, -0.006);

  // Folha inteiriça de vidro reflecta cobrindo toda a frente dentro do perfil fino
  const glassMesh = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.05, innerW), Math.max(0.05, innerH), 0.005),
    glassMaterial,
  );
  glassMesh.position.set(localX, h / 2, -0.0025);
  glassMesh.castShadow = false;
  glassMesh.receiveShadow = true;
  pivot.add(glassMesh);

  addCupHinge(parent, mat, x + hingeSide * (w / 2 - 0.015), yBottom + 0.14, zBack, -hingeSide as -1 | 1);
  addCupHinge(parent, mat, x + hingeSide * (w / 2 - 0.015), yBottom + h - 0.14, zBack, -hingeSide as -1 | 1);

  const openAngle = hingeSide === -1 ? -STANDARD_HINGE_OPEN : STANDARD_HINGE_OPEN;
  registerArticulation({ target: pivot, kind: 'hinge-y', closed: 0, open: openAngle });
}

// Pia inox 3D realista com cuba afundada, ralo, escorredor com frisos, frontão e torneira monocomando (balcao_pia.jpg).
function addInoxSinkTop(parent: THREE.Object3D, mat: InoxSinkMaterials, w: number, d: number, topY: number, topH: number) {
  const rimY = topY;
  const rimTopY = topY + topH;
  const sinkD = d + 0.012;
  const sinkW = w;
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

type CooktopMaterials = Pick<MaterialSet, 'blackGlass' | 'castIron' | 'applianceSilver'>;
type DepuradorMaterials = Pick<
  MaterialSet,
  'whiteGloss' | 'applianceSilver' | 'blackGlass' | 'inoxDark' | 'reflectaGlass' | 'led'
>;
type InoxSinkMaterials = Pick<MaterialSet, 'inox' | 'inoxDark' | 'chrome' | 'applianceBody'>;
type OvenMaterials = Pick<
  MaterialSet,
  'applianceBody' | 'applianceSilver' | 'blackGlass' | 'chrome' | 'ovenWindow' | 'digitalLed'
>;

function createStandaloneApplianceMaterials(): CooktopMaterials & DepuradorMaterials & InoxSinkMaterials & OvenMaterials {
  const envMap = florencaReflections();
  const inoxTex = getInoxTexture();
  const ovenTex = getOvenGlowTexture();
  const ledTex = getLedStripTexture();
  return {
    inox: new THREE.MeshStandardMaterial({
      color: inoxTex ? 0xffffff : 0xdce2e8,
      map: inoxTex,
      envMap,
      envMapIntensity: 0.37,
      roughness: 0.24,
      metalness: 0.76,
    }),
    chrome: new THREE.MeshStandardMaterial({
      envMap,
      envMapIntensity: 0.4,
      color: 0xf4f7fa,
      roughness: 0.12,
      metalness: 0.92,
    }),
    applianceBody: new THREE.MeshStandardMaterial({
      color: 0x222730,
      roughness: 0.42,
      metalness: 0.3,
    }),
    ovenWindow: new THREE.MeshStandardMaterial({
      color: ovenTex ? 0xffffff : 0x6b4c24,
      map: ovenTex,
      emissive: 0x8a571c,
      emissiveMap: ovenTex,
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
    whiteGloss: new THREE.MeshStandardMaterial({
      color: 0xf5f7f9,
      roughness: 0.24,
      metalness: 0.08,
    }),
    blackGlass: new THREE.MeshStandardMaterial({
      envMap,
      envMapIntensity: 0.18,
      color: 0x151920,
      roughness: 0.1,
      metalness: 0.45,
    }),
    castIron: new THREE.MeshStandardMaterial({
      color: 0x1d2128,
      roughness: 0.65,
      metalness: 0.28,
    }),
    applianceSilver: new THREE.MeshStandardMaterial({
      envMap,
      envMapIntensity: 0.36,
      color: 0xbec7d0,
      roughness: 0.28,
      metalness: 0.72,
    }),
    inoxDark: new THREE.MeshStandardMaterial({
      envMap,
      envMapIntensity: 0.32,
      color: 0x9aa4ae,
      roughness: 0.34,
      metalness: 0.68,
    }),
    reflectaGlass: new THREE.MeshPhysicalMaterial({
      color: 0x8ea3b0,
      transparent: true,
      opacity: 0.42,
      envMap,
      envMapIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    }),
    led: new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      map: ledTex,
      emissive: 0xffd27a,
      emissiveMap: ledTex,
      emissiveIntensity: 1.15,
      roughness: 0.18,
    }),
  };
}

// Trempes pretas elevadas e queimadores de cooktop 5 bocas (compartilhado entre objeto separado e kits completos).
function addCooktopUnit(
  parent: THREE.Object3D,
  mat: CooktopMaterials,
  w: number,
  d: number,
  yBase: number,
  fitFull = false,
) {
  const glassW = fitFull ? w : Math.min(0.68, w * 0.85);
  const glassD = fitFull ? d : Math.min(0.45, d * 0.84);
  const zOffset = fitFull ? 0 : 0.008;

  // Mesa de vidro temperado preto
  const glassMesh = addPart(parent, mat.blackGlass, glassW, 0.015, glassD, 0, yBase, zOffset, 0.003);
  glassMesh.userData.cooktopSurface = true;

  const burners: [number, number, number][] = [
    [-glassW * 0.3, -glassD * 0.23, Math.min(0.048, glassW * 0.072)],
    [glassW * 0.3, -glassD * 0.23, Math.min(0.042, glassW * 0.064)],
    [-glassW * 0.3, glassD * 0.2, Math.min(0.042, glassW * 0.064)],
    [glassW * 0.3, glassD * 0.2, Math.min(0.036, glassW * 0.056)],
    [0, -0.01, Math.min(0.056, glassW * 0.084)],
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

export function buildStandaloneCooktop3D(parent: THREE.Object3D, w: number, d: number, h?: number) {
  const mat = createStandaloneApplianceMaterials();
  const inner = new THREE.Group();
  addCooktopUnit(inner, mat, w, d, 0, true);
  if (h && Math.abs(h - 0.05) > 0.005) {
    inner.scale.y = h / 0.05;
  }
  parent.add(inner);
  return inner;
}

export function buildStandaloneInoxSink3D(parent: THREE.Object3D, w: number, d: number, h?: number) {
  const mat = createStandaloneApplianceMaterials();
  const inner = new THREE.Group();
  addInoxSinkTop(inner, mat, w, d, 0, h ?? 0.026);
  inner.userData.inoxSinkTop = true;
  parent.add(inner);
  return inner;
}

export function buildStandaloneElectricOven3D(parent: THREE.Object3D, w: number, d: number, h?: number) {
  const mat = createStandaloneApplianceMaterials();
  const inner = new THREE.Group();
  const ovenH = h ?? 0.285;
  addElectricOven(inner, mat, w, ovenH, d, 0, d / 2 + 0.012);
  inner.userData.electricOvenUnit = true;
  parent.add(inner);
  return inner;
}

export function buildStandaloneMicrowave3D(parent: THREE.Object3D, w: number, d: number, h?: number) {
  const mat = createStandaloneApplianceMaterials();
  const inner = new THREE.Group();
  const microH = h ?? 0.265;
  addMicrowave(inner, mat, w, microH, d, 0, d / 2 + 0.018);
  inner.userData.microwaveUnit = true;
  parent.add(inner);
  return inner;
}

function addBalcaoBase(
  parent: THREE.Object3D,
  mat: MaterialSet,
  w: number,
  h: number,
  d: number,
  options: { doors: number; top: 'wood' | 'cooktop' | 'sink' | 'sink-open'; xOffset?: number; zCenter?: number },
) {
  const g = new THREE.Group();
  g.position.set(options.xOffset ?? 0, 0, options.zCenter ?? 0);
  parent.add(g);

  const footH = 0.14;
  const topH = 0.026;
  const isOpenSink = options.top === 'sink-open';
  const bodyH = isOpenSink ? (h - footH) : (h - footH - topH); // 0.734m -> corpo de madeira 0.14..0.874m
  const bodyD = d - 0.02;
  const zFront = d / 2 - 0.009;
  const topRevealH = 0.018; // Travessa amadeirada contínua logo abaixo da pia/tampo
  const frontDoorH = bodyH - topRevealH - 0.002; // Alinhamento contínuo de todas as portas inferiores (0.142..0.856m)

  addFourFeet(g, mat, w, d, w >= 1.15);

  if (options.top === 'sink' || isOpenSink) {
    const board = 0.018;
    const boxD = bodyD - BACK_SHEET_T;
    const boxZ = -0.01 + BACK_SHEET_T / 2;
    const zOuterBack = -d / 2;
    // Laterais e base ocos sob a cuba, reservando 3 mm atrás para as costas externas do manual Ref. 5550.
    addPart(g, mat.wood, board, bodyH, boxD, -w / 2 + board / 2, footH, boxZ);
    addPart(g, mat.wood, board, bodyH, boxD, w / 2 - board / 2, footH, boxZ);
    addPart(g, mat.woodHoriz, w, board, boxD, 0, footH, boxZ);
    addModuleBackCover(g, mat, w, footH, bodyH, zOuterBack, 'split-h-profile', 0.0025);

    // Mantém a cuba centralizada (x = 0, 44 cm) inteiramente livre da divisória e das gavetas à direita.
    const bowlHalfW = Math.min(0.44, w * 0.38) / 2;
    const leftW = Math.max(w * 0.655, w / 2 + bowlHalfW + 0.018);
    const rightW = w - leftW - 0.004;
    const leftX = -w / 2 + leftW / 2;
    const rightX = w / 2 - rightW / 2;
    addPart(g, mat.wood, board, bodyH - board, boxD - 0.02, -w / 2 + leftW, footH, boxZ - 0.005);
    // Prateleira interna do lado esquerdo (abaixo da cuba e com recuo traseiro para encanamento).
    addPart(
      g, mat.woodHoriz, leftW - board * 1.5, 0.015, bodyD - 0.12,
      -w / 2 + board + (leftW - board * 1.5) / 2, footH + bodyH * 0.42, -0.045,
    );

    // 2 portas à esquerda alinhadas até y = 0.856m, abrindo antes das gavetas em cascata
    addLowerDoors(g, mat, 2, leftW, frontDoorH, leftX, footH + 0.002, zFront, 0, { start: 0, end: 0.78 });

    // 3 gavetas completas à direita com corrediças telescópicas metálicas e cava/chanfro 45° no topo:
    const cavaGap = 0.024;
    const drawerH = (frontDoorH - cavaGap * 2) / 3;
    const drawerZBack = zFront - 0.008;
    const drawerBoxD = bodyD - 0.1;
    const drawerBoxW = rightW - board - 0.026;
    const drawerBoxH = Math.max(0.08, drawerH - 0.046);
    addWoodReveal(g, mat, w, topRevealH, 0, footH + 0.002 + frontDoorH, drawerZBack);

    const drawerWindows: [number, number][] = [
      [0.28, 1],
      [0.2, 0.94],
      [0.12, 0.88],
    ];
    for (let i = 0; i < 3; i++) {
      const yDrawer = footH + 0.002 + i * (drawerH + cavaGap);
      const drawerBoxY = yDrawer + 0.022;
      if (i < 2) addWoodReveal(g, mat, rightW, cavaGap, rightX, yDrawer + drawerH, drawerZBack);

      // Corrediças telescópicas metálicas fixas nas laterais internas do vão do gaveteiro.
      const railY = drawerBoxY + drawerBoxH * 0.42;
      addPart(g, mat.inoxDark, 0.008, 0.022, drawerBoxD, rightX - drawerBoxW / 2 - 0.004, railY, -0.012);
      addPart(g, mat.inoxDark, 0.008, 0.022, drawerBoxD, rightX + drawerBoxW / 2 + 0.004, railY, -0.012);

      // Conjunto móvel da gaveta (frente chanfrada + laterais + traseira + fundo fino) deslizando para +Z.
      const drawerGroup = new THREE.Group();
      g.add(drawerGroup);
      addChamferedFront(drawerGroup, mat.door, rightW - 0.004, drawerH, 0.016, rightX, yDrawer, drawerZBack, 0.014);
      const boxCenterZ = drawerZBack - 0.016 - drawerBoxD / 2;
      addPart(drawerGroup, mat.wood, 0.014, drawerBoxH, drawerBoxD, rightX - drawerBoxW / 2 + 0.007, drawerBoxY, boxCenterZ);
      addPart(drawerGroup, mat.wood, 0.014, drawerBoxH, drawerBoxD, rightX + drawerBoxW / 2 - 0.007, drawerBoxY, boxCenterZ);
      addPart(drawerGroup, mat.wood, drawerBoxW - 0.028, drawerBoxH, 0.014, rightX, drawerBoxY, boxCenterZ - drawerBoxD / 2 + 0.007);
      addPart(drawerGroup, mat.woodDark, drawerBoxW - 0.02, 0.006, drawerBoxD - 0.01, rightX, drawerBoxY, boxCenterZ);

      const [start, end] = drawerWindows[i];
      registerArticulation({ target: drawerGroup, kind: 'slide-z', closed: 0, open: 0.32, start, end });
    }

    if (!isOpenSink) {
      addInoxSinkTop(g, mat, w, d, footH + bodyH, topH);
    }
  } else {
    // Balcão 40 (Ref. 5605) = 1 peça inteiriça; Balcão 80 (Ref. 5554) = 2 chapas horizontais + Perfil H.
    addHollowBox(g, mat, w, bodyH, bodyD, footH, -0.01, {
      shelf: true,
      topClosed: false,
      board: 0.015,
      backMode: options.doors >= 2 ? 'split-h-profile' : 'single',
    });
    addLowerDoors(g, mat, options.doors, w, frontDoorH, 0, footH + 0.002, zFront, topRevealH);
    const topY = footH + bodyH;
    // Tampo de madeira rente às laterais (não invade módulos vizinhos) e saliente 1,2 cm à frente
    addPart(g, mat.woodHoriz, w, topH, d + 0.012, 0, topY, 0.004, 0.001);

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
  mapFlorencaWood(mesh);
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
  openAngleOverride?: number,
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

  const bodyY = footH + passOverhang;
  const board = 0.015;
  const xCut = -hw + wing;
  const zCut = -hd + wing;

  // Caixaria pentagonal oca + 1 prateleira (Ref. 5569 e Ref. 5570) com 2 chapas externas de forro 3 mm em L.
  addObliquePentagon(parent, mat.woodHoriz, w, d, wing, bodyY, board);
  addObliquePentagon(parent, mat.woodHoriz, w, d, wing, bodyY + bodyH - board, board);
  const sideInnerT = board - BACK_SHEET_T;
  addPart(parent, mat.wood, w - BACK_SHEET_T, bodyH, sideInnerT, BACK_SHEET_T / 2, bodyY, -hd + BACK_SHEET_T + sideInnerT / 2);
  addPart(parent, mat.wood, sideInnerT, bodyH, d - BACK_SHEET_T, -hw + BACK_SHEET_T + sideInnerT / 2, bodyY, BACK_SHEET_T / 2);
  addPart(parent, mat.wood, board, bodyH, wing, hw - board / 2, bodyY, -hd + wing / 2);
  addPart(parent, mat.wood, wing, bodyH, board, -hw + wing / 2, bodyY, hd - board / 2);
  // 2 chapas externas de 3 mm pregadas por fora nas duas faces traseiras do canto em 90° (-Z e -X), sem sobrepor a quina.
  addBackPanel(parent, mat, w - 0.002, bodyH - 0.002, BACK_SHEET_T, -0.001, bodyY + 0.001, -hd + BACK_SHEET_T / 2, '-z', mat.wood);
  addBackPanel(parent, mat, BACK_SHEET_T, bodyH - 0.002, d - BACK_SHEET_T - 0.002, -hw + BACK_SHEET_T / 2, bodyY + 0.001, (BACK_SHEET_T - 0.002) / 2, '-x', mat.wood);
  addObliquePentagon(parent, mat.woodHoriz, w - board * 2, d - board * 2, Math.max(0.12, wing - board * 1.4), bodyY + bodyH * 0.48, 0.015);
  // Tampo pentagonal rente ao envelope w × d para não invadir os módulos vizinhos em L.
  addObliquePentagon(parent, mat.woodHoriz, w, d, wing, h - topH, topH);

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

  // Recuo diagonal proporcional à espessura da porta (16 mm) para que nenhuma quina a 45° ultrapasse o módulo.
  const zDoorFront = 0.018;
  const doorAreaW = Math.max(0.16, diagLen - 2 * zDoorFront - 0.012);
  const fillerW = Math.max(0.012, (diagLen - doorAreaW) / 2 - 0.008);
  const fillerH = isAerial ? bodyH : bodyH - 0.02;
  const fillerY = isAerial ? passOverhang : 0.002;
  for (const side of [-1, 1]) {
    addPart(doorGroup, mat.wood, fillerW, fillerH, 0.012, side * (doorAreaW / 2 + fillerW / 2), fillerY, -0.004);
  }

  if (isAerial) {
    addUpperWoodDoors(
      doorGroup, mat, 2, doorAreaW, h - topH - 0.003, 0, 0, 0.01, false, passOverhang, false, openAngleOverride,
    );
  } else {
    addLowerDoors(doorGroup, mat, 1, doorAreaW, bodyH - 0.02, 0, 0.002, 0.01, 0.018, { openAngle: openAngleOverride });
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
  const counterTopY = 0.9; // Alinhado com balcões, cristaleira e torre quente (0,90 m)
  const counterH = 0.026;
  const glassStartY = counterTopY;
  const board = 0.018;
  const capH = 0.018;
  const bodyD = d - 0.02;
  const boxD = bodyD - BACK_SHEET_T;
  const boxZ = -0.01 + BACK_SHEET_T / 2;
  const zOuterBack = -d / 2;
  const zFront = d / 2 - 0.009;

  addFourFeet(g, mat, w, d);

  // Base inferior fechada e oca com 1 prateleira interna + divisória intermediária alinhada em 0,90 m (Ref. 5557).
  const lowerH = counterTopY - counterH - footH; // 0,734 m
  addHollowBox(g, mat, w, lowerH, boxD, footH, boxZ, { shelf: true, topClosed: false, board: 0.015, backMode: 'none' });
  addPart(g, mat.woodHoriz, w, counterH, d + 0.012, 0, counterTopY - counterH, 0.004, 0.002);

  // Porta inferior com a mesma altura dos demais módulos Florença (0,714 m -> 0,142..0,856 m) e cava superior.
  const lowerDoorH = lowerH - 0.02;
  addLowerDoors(
    g,
    mat,
    options.doubleDoor ? 2 : 1,
    w,
    lowerDoorH,
    0,
    footH + 0.002,
    zFront,
    0.018,
  );

  // Parte superior com laterais recuadas 3 mm para costas externas inteiriças (Ref. 5557: 1 chapa 496 × 2070 × 3 mm).
  const upperH = h - glassStartY - capH;
  addPart(g, mat.wood, board, upperH, boxD, -w / 2 + board / 2, glassStartY, boxZ);
  addPart(g, mat.wood, board, upperH, boxD, w / 2 - board / 2, glassStartY, boxZ);
  addPart(g, mat.woodHoriz, w, capH, d + 0.01, 0, h - capH, 0.003, 0.0018);
  addModuleBackCover(g, mat, w, footH, h - footH - 0.002, zOuterBack, 'single', 0.002);

  const innerW = w - board * 2;
  const shelfD = bodyD - 0.036;
  for (const frac of [0.33, 0.66]) {
    addPart(g, mat.woodHoriz, innerW, 0.016, shelfD, 0, glassStartY + upperH * frac, -0.018);
  }

  if (options.led) {
    addPart(g, mat.led, innerW - 0.06, 0.014, 0.024, 0, h - capH - 0.018, 0.02);
    addPart(g, mat.led, innerW - 0.08, 0.008, 0.018, 0, glassStartY + upperH * 0.66 - 0.01, 0.02);
  }

  const glassAreaH = upperH - 0.006;
  const glassY = glassStartY + 0.003;
  if (options.doubleDoor) {
    const gap = 0.004;
    const dw = (w - gap * 3) / 2;
    addGlassDoorFrame(g, mat, dw, glassAreaH, -dw / 2 - gap / 2, glassY, zFront, -1);
    addGlassDoorFrame(g, mat, dw, glassAreaH, dw / 2 + gap / 2, glassY, zFront, 1);
  } else {
    addGlassDoorFrame(g, mat, w - 0.004, glassAreaH, 0, glassY, zFront, -1);
  }
}

// Nova Cristaleira Dupla 4 Portas 65 cm c/ LED Florença (perfil fino champagne, vidro reflecta,
// tampo intermediário saliente 0,90 m, 3 prateleiras superiores / 4 vãos com 4 fitas LED + base oca 1 prateleira).
function addCristaleira65(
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
  const counterTopY = 0.9; // Tampo intermediário saliente alinhado com balcões e torre quente
  const counterH = 0.026;
  const bodyD = d - 0.02;
  const boxD = bodyD - BACK_SHEET_T;
  const boxZ = -0.01 + BACK_SHEET_T / 2;
  const zOuterBack = -d / 2;
  const zFront = d / 2 - 0.009;

  addFourFeet(g, mat, w, d);

  // Base inferior oca em MDF 15 mm com 1 prateleira central (2 vãos iguais como na foto interna)
  const lowerH = counterTopY - counterH - footH;
  addHollowBox(g, mat, w, lowerH, boxD, footH, boxZ, { shelf: true, topClosed: false, board: 0.015, backMode: 'none' });
  // Tampo intermediário de madeira saliente apenas para frente, rente às laterais dos módulos vizinhos
  addPart(g, mat.woodHoriz, w, counterH, d + 0.012, 0, counterTopY - counterH, 0.004, 0.002);

  // 2 portas inferiores Off-White/Cinza com cava/chanfro 45° no topo + travessa amadeirada sob o tampo
  const lowerDoorH = lowerH - 0.02;
  addLowerDoors(g, mat, 2, w, lowerDoorH, 0, footH + 0.002, zFront, 0.018);

  // Corpo superior (vitrine 0,90..2,182 m) com laterais, chapéu superior e 3 prateleiras (4 vãos)
  const upperH = h - counterTopY - capH;
  addPart(g, mat.wood, board, upperH, boxD, -w / 2 + board / 2, counterTopY, boxZ);
  addPart(g, mat.wood, board, upperH, boxD, w / 2 - board / 2, counterTopY, boxZ);
  addPart(g, mat.woodHoriz, w, capH, d + 0.01, 0, h - capH, 0.003, 0.0018);

  const innerW = w - board * 2;
  const shelfD = boxD - 0.028;
  const shelfH = 0.016;
  const shelfYList = [0.25, 0.5, 0.75].map(frac => counterTopY + upperH * frac);
  for (const sy of shelfYList) {
    addPart(g, mat.woodHoriz, innerW, shelfH, shelfD, 0, sy, boxZ - 0.004);
  }

  // Costas externas 3 mm da Cristaleira 65 (Ref. 5595): 6 chapas (646 mm em 650 mm) —
  // 2 inferiores com Perfil H + 4 superiores (uma por vão da vitrine até o chapéu).
  addModuleBackCover(g, mat, w, footH, lowerH + counterH, zOuterBack, 'split-h-profile', 0.002);
  const backCoverW = w - 0.004;
  const upperBackBounds = [counterTopY, ...shelfYList.map(sy => sy + shelfH / 2), h - 0.002];
  for (let i = 0; i < upperBackBounds.length - 1; i++) {
    const y0 = upperBackBounds[i] + (i > 0 ? BACK_SHEET_GAP / 2 : 0);
    const y1 = upperBackBounds[i + 1] - (i < upperBackBounds.length - 2 ? BACK_SHEET_GAP / 2 : 0);
    addBackPanel(g, mat, backCoverW, Math.max(0.05, y1 - y0), BACK_SHEET_T, 0, y0, zOuterBack + BACK_SHEET_T / 2);
  }

  // Sistema de iluminação LED fiel à Ref. 5595 do site e manual oficial da Móveis Sul:
  // 4 fitas de LED branco-quente (~2850K) coladas sob o chapéu e sob cada uma das 3 prateleiras,
  // próximas às costas, com iluminação real (PointLights) + banho de luz com micro-feixes dos diodos.
  const cristaleiraLedMat = mat.led.clone();
  const cristaleiraGlassMat = mat.reflectaGlass.clone();
  const zBackInner = zOuterBack + BACK_SHEET_T;
  const zLed = zBackInner + 0.024;
  const slotFloors = [counterTopY, shelfYList[0] + shelfH, shelfYList[1] + shelfH, shelfYList[2] + shelfH];
  const slotCeilings = [...shelfYList, h - capH];
  const glowObjects: THREE.Object3D[] = [];

  const backWashTex = getLedBackWashTexture();
  const backWashMat = new THREE.MeshBasicMaterial({
    color: 0xffdea0,
    ...(backWashTex ? { map: backWashTex } : {}),
    transparent: true,
    opacity: backWashTex ? 0.88 : 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sideWashRightTex = getLedSideWashTexture(false);
  const sideWashRightMat = new THREE.MeshBasicMaterial({
    color: 0xffdca0,
    ...(sideWashRightTex ? { map: sideWashRightTex } : {}),
    transparent: true,
    opacity: sideWashRightTex ? 0.82 : 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sideWashLeftTex = getLedSideWashTexture(true);
  const sideWashLeftMat = new THREE.MeshBasicMaterial({
    color: 0xffdca0,
    ...(sideWashLeftTex ? { map: sideWashLeftTex } : {}),
    transparent: true,
    opacity: sideWashLeftTex ? 0.82 : 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const shelfBounceTex = getLedShelfBounceTexture();
  const shelfBounceMat = new THREE.MeshBasicMaterial({
    color: 0xffdda0,
    ...(shelfBounceTex ? { map: shelfBounceTex } : {}),
    transparent: true,
    opacity: shelfBounceTex ? 0.72 : 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const stripHaloTex = getLedStripHaloTexture();
  const stripHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffe6b0,
    ...(stripHaloTex ? { map: stripHaloTex } : {}),
    transparent: true,
    opacity: stripHaloTex ? 0.78 : 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const addGlowPlane = (
    material: THREE.MeshBasicMaterial,
    pw: number,
    ph: number,
    px: number,
    py: number,
    pz: number,
    rx = 0,
    ry = 0,
  ) => {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), material);
    plane.position.set(px, py, pz);
    plane.rotation.set(rx, ry, 0);
    plane.castShadow = false;
    plane.receiveShadow = false;
    plane.userData.collisionIgnore = true;
    plane.userData.florencaLedGlow = true;
    g.add(plane);
    glowObjects.push(plane);
  };

  for (let i = 0; i < slotCeilings.length; i++) {
    const ceilingY = slotCeilings[i];
    const floorY = slotFloors[i];
    const slotH = Math.max(0.1, ceilingY - floorY);
    const midY = (floorY + ceilingY) / 2;

    // Fita LED colada sob a peça, próxima às costas (como no manual da Ref. 5595 Móveis Sul).
    addPart(g, mat.applianceBody, innerW - 0.012, 0.0025, 0.013, 0, ceilingY - 0.0025, zLed);
    const strip = addPart(g, cristaleiraLedMat, innerW - 0.012, 0.008, 0.014, 0, ceilingY - 0.0105, zLed);
    strip.castShadow = false;
    strip.userData.florencaLed = true;

    // Halo contínuo suave na linha dos diodos + wall-wash nas costas, laterais e prateleira do vão.
    addGlowPlane(stripHaloMat, innerW - 0.008, 0.044, 0, ceilingY - 0.019, zLed + 0.008);
    addGlowPlane(backWashMat, innerW - 0.006, slotH - 0.004, 0, midY, zBackInner + 0.003);
    addGlowPlane(sideWashLeftMat, shelfD - 0.014, slotH - 0.004, -innerW / 2 + 0.003, midY, -0.014, 0, Math.PI / 2);
    addGlowPlane(sideWashRightMat, shelfD - 0.014, slotH - 0.004, innerW / 2 - 0.003, midY, -0.014, 0, -Math.PI / 2);
    addGlowPlane(shelfBounceMat, innerW - 0.01, shelfD - 0.014, 0, floorY + 0.003, -0.014, -Math.PI / 2, 0);
  }

  // 2 fontes de luz quente reais (~2850K) iluminando a madeira interna, prateleiras e portas abertas.
  const lights: THREE.PointLight[] = [];
  for (const frac of [0.24, 0.73]) {
    const light = new THREE.PointLight(0xffd27a, CRISTALEIRA_LIGHT_INTENSITY, 1.55, 2);
    light.position.set(0, counterTopY + upperH * frac, zBackInner + 0.14);
    light.castShadow = false;
    light.userData.florencaLedLight = true;
    g.add(light);
    lights.push(light);
  }

  // Botão sensor touch interno (manual oficial pág. 5–6: lateral interna, vão inferior, próximo às costas).
  const sensorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.005, 16), mat.applianceSilver);
  sensorBody.rotation.z = Math.PI / 2;
  sensorBody.position.set(innerW / 2 - 0.003, shelfYList[0] - 0.055, zBackInner + 0.055);
  sensorBody.userData.collisionIgnore = true;
  g.add(sensorBody);

  const sensorRingMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffd27a,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const sensorRing = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 14), sensorRingMaterial);
  sensorRing.rotation.z = Math.PI / 2;
  sensorRing.position.set(innerW / 2 - 0.0035, shelfYList[0] - 0.055, zBackInner + 0.055);
  sensorRing.userData.collisionIgnore = true;
  g.add(sensorRing);

  const ledRig: FlorencaLedRig = {
    ledMaterial: cristaleiraLedMat,
    glassMaterial: cristaleiraGlassMat,
    lights,
    glowObjects,
    sensorRingMaterial,
  };
  applyLedRigState(ledRig, true);
  registerLedRig(ledRig);

  // 2 portas superiores de vidro reflecta com perfil fino metálico champagne
  const gap = 0.004;
  const glassAreaH = upperH - 0.006;
  const glassY = counterTopY + 0.003;
  const dw = (w - gap * 3) / 2;
  addMetalGlassDoor(g, mat, dw, glassAreaH, -dw / 2 - gap / 2, glassY, zFront, -1, cristaleiraGlassMat);
  addMetalGlassDoor(g, mat, dw, glassAreaH, dw / 2 + gap / 2, glassY, zFront, 1, cristaleiraGlassMat);
}

// Forno elétrico inox de bancada (nicho inferior da Torre Quente, também disponível separadamente no catálogo).
function addElectricOven(
  parent: THREE.Object3D,
  mat: OvenMaterials,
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
  g.userData.electricOvenUnit = true;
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

// Micro-ondas preto espelhado com puxador vertical cromado e botão giratório (nicho superior da Torre Quente / objeto separado).
function addMicrowave(
  parent: THREE.Object3D,
  mat: OvenMaterials,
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
  g.userData.microwaveUnit = true;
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
  withAppliances = false,
) {
  const g = new THREE.Group();
  g.position.set(xOffset, 0, zCenter);
  parent.add(g);

  const footH = 0.14;
  const board = 0.018;
  const capH = 0.018;
  const bodyD = d - 0.02;
  const boxD = bodyD - BACK_SHEET_T;
  const boxZ = -0.01 + BACK_SHEET_T / 2;
  const zOuterBack = -d / 2;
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

  // Laterais estruturais contínuas recuadas 3 mm para as 5 chapas externas de costas do manual Ref. 5553.
  addPart(g, mat.wood, board, h - footH - capH, boxD, -w / 2 + board / 2, footH, boxZ);
  addPart(g, mat.wood, board, h - footH - capH, boxD, w / 2 - board / 2, footH, boxZ);

  // Base inferior, tampo intermediário saliente apenas para frente (0.90m), prateleira divisória, base superior e chapéu
  addPart(g, mat.woodHoriz, w, board, boxD, 0, footH, boxZ);
  addPart(g, mat.woodHoriz, w, 0.026, d + 0.012, 0, counterTopY - 0.026, 0.004, 0.001);
  addPart(g, mat.woodHoriz, w - board * 2, board, boxD - 0.004, 0, midShelfY, boxZ);
  addPart(g, mat.woodHoriz, w - board * 2, board, boxD - 0.004, 0, upperBoxY, boxZ);
  addPart(g, mat.woodHoriz, w, capH, d + 0.01, 0, h - capH, 0.003, 0.0018);

  // Costas externas 3 mm da Torre Quente (Ref. 5553: 695 mm em 700 mm) —
  // 2 chapas inferiores com Perfil H + nicho forno + nicho micro-ondas + armário superior.
  addModuleBackCover(g, mat, w, footH, counterTopY - footH - 0.026, zOuterBack, 'split-h-profile', 0.0025);
  const torreBackW = w - 0.005;
  const torreBounds = [counterTopY - 0.026, midShelfY + board / 2, upperBoxY + board / 2, h - 0.002];
  for (let i = 0; i < torreBounds.length - 1; i++) {
    const y0 = torreBounds[i] + BACK_SHEET_GAP / 2;
    const y1 = torreBounds[i + 1] - (i < torreBounds.length - 2 ? BACK_SHEET_GAP / 2 : 0);
    addBackPanel(g, mat, torreBackW, Math.max(0.05, y1 - y0), BACK_SHEET_T, 0, y0, zOuterBack + BACK_SHEET_T / 2);
  }

  // Prateleira interna inferior e prateleira interna do armário superior (Ref. 5553 Torre Quente 70 cm).
  const shelfInnerW = w - board * 2 - 0.002;
  addPart(g, mat.woodHoriz, shelfInnerW, 0.015, boxD - 0.04, 0, footH + (counterTopY - footH) * 0.48, boxZ - 0.006);
  addPart(g, mat.woodHoriz, shelfInnerW, 0.015, boxD - 0.04, 0, upperBoxY + (h - capH - upperBoxY) * 0.48, boxZ - 0.006);

  // 2 portas inferiores Off-White/Cinza alinhadas com o Balcão Pia e Balcão Cooktop (0.142..0.856m)
  const lowerDoorH = counterTopY - 0.026 - footH - 0.02;
  addLowerDoors(g, mat, 2, w, lowerDoorH, 0, footH + 0.002, zFront, 0.018);

  if (withAppliances) {
    // Nichos preenchidos apenas na renderização legada das composições antigas monolíticas.
    const innerW = w - board * 2;
    const ovenW = innerW - 0.06;
    const ovenH = Math.min(0.285, midShelfY - counterTopY - 0.09);
    addElectricOven(g, mat, ovenW, ovenH, bodyD - 0.06, counterTopY, zFront + 0.006);

    const microW = innerW - 0.084;
    const microH = Math.min(0.265, upperBoxY - (midShelfY + board) - 0.095);
    addMicrowave(g, mat, microW, microH, bodyD - 0.095, midShelfY + board, zFront + 0.004);
  }

  // Armário superior da Torre: 2 portas passantes de exatamente 50 cm (1,679..2,179 m)
  addUpperWoodDoors(g, mat, 2, w, topDoorH, 0, topDoorY, zFront + 0.002, false, upperPass);
}

// Depurador / Suggar slim branco e inox com aba defletora de vidro, dupla grade inferior e luz LED.
function addDepurador(
  parent: THREE.Object3D,
  mat: DepuradorMaterials,
  w: number,
  xOffset: number,
  yBase: number,
  zCenter: number,
  depth = 0.44,
  height = 0.074,
  fitFull = false,
) {
  const hoodGroup = new THREE.Group();
  hoodGroup.userData.florencaOverlay = true;
  parent.add(hoodGroup);

  const hoodW = fitFull ? w : w - 0.01;
  const bodyD = fitFull ? Math.max(0.32, depth - 0.06) : depth;
  const centerZ = fitFull ? -0.03 : zCenter + 0.06;
  const frontZ = centerZ + bodyD / 2;

  const body = addPart(hoodGroup, mat.whiteGloss, hoodW, height, bodyD, xOffset, yBase, centerZ, 0.003);
  body.userData.rangeHoodBody = true;

  // Painel frontal prata/preto com botões de velocidade e iluminação
  addPart(hoodGroup, mat.applianceSilver, hoodW * 0.44, height * 0.46, 0.01, xOffset, yBase + height * 0.27, frontZ);
  addPart(hoodGroup, mat.blackGlass, hoodW * 0.16, height * 0.22, 0.012, xOffset - hoodW * 0.1, yBase + height * 0.39, frontZ + 0.002);
  for (let i = 0; i < 4; i++) {
    addPart(
      hoodGroup,
      mat.blackGlass,
      0.018,
      0.012,
      0.012,
      xOffset + hoodW * 0.03 + i * 0.026,
      yBase + height * 0.42,
      frontZ + 0.002,
    );
  }

  // Aba defletora de vidro/acrílico fumê na frente (característica clássica do Suggar Slim)
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(hoodW - 0.016, 0.006, 0.068),
    mat.reflectaGlass,
  );
  visor.position.set(xOffset, yBase + 0.014, frontZ + 0.032);
  visor.rotation.x = 0.16;
  hoodGroup.add(visor);

  // Duas grades metálicas de filtragem e barra de iluminação LED sob o depurador
  const grilleW = (hoodW - 0.09) / 2;
  addPart(hoodGroup, mat.inoxDark, grilleW, 0.008, bodyD * 0.72, xOffset - grilleW / 2 - 0.012, yBase - 0.002, centerZ + 0.01);
  addPart(hoodGroup, mat.inoxDark, grilleW, 0.008, bodyD * 0.72, xOffset + grilleW / 2 + 0.012, yBase - 0.002, centerZ + 0.01);
  addPart(hoodGroup, mat.led, hoodW * 0.36, 0.006, 0.028, xOffset, yBase - 0.001, centerZ - bodyD * 0.38);
}

export function buildStandaloneDepurador3D(parent: THREE.Object3D, w: number, d: number, h?: number) {
  const mat = createStandaloneApplianceMaterials();
  const inner = new THREE.Group();
  addDepurador(inner, mat, w, 0, 0, 0, d, h ?? 0.074, true);
  parent.add(inner);
  return inner;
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
      // Módulo Florença individual sem cooktop embutido (o cooktop é um objeto separado na biblioteca Cozinha).
      addBalcaoBase(group, mat, w, h, d, { doors: 2, top: 'wood' });
      break;
    case 'balcao-pia-120':
      // Módulo Florença individual somente em madeira (a Pia inox é objeto separado no catálogo Cozinha).
      addBalcaoBase(group, mat, w, h, d, { doors: 2, top: 'sink-open' });
      break;
    case 'balcao-canto':
      addCornerUnit(group, mat, w, h, d, Math.min(w * 0.72, 0.53), false);
      break;
    case 'paneleiro-vidro-50':
      addPaneleiroOrCristaleira(group, mat, w, h, d, { doubleDoor: false, led: false });
      break;
    case 'cristaleira-65':
      addCristaleira65(group, mat, w, h, d);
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
      addTorreQuente(group, mat, 0.7, h, d, 1.25, 0, true);
      break;
    }
    case 'cozinha-12p-l': {
      // Jogo completo em L (3,55 × 3,10 m) — TODOS os módulos Florença + Pia Inox:
      // Parede de fundo (3,55 m): Cristaleira 65 c/ LED + Paneleiro 50 + Balcão Pia/Aéreo 120 + Balcão/Aéreo 40 + Canto Oblíquo 80×80.
      // Parede direita (3,10 m): (Canto 80) + Balcão 2P 80 sem cooktop c/ Aéreo 2P 80 em cima
      //   + Balcão 2P 80 c/ cooktop e Aéreo Suggar/Geladeira 80 c/ Depurador embaixo + Torre Quente 70.
      const xLeft = -w / 2; // -1.775
      const xRight = w / 2; // +1.775
      const zBack = -d / 2; // -1.55
      const aerialTop = FLORENCA_AERIAL_TOP;

      // Parede de fundo (frentes voltadas para +Z)
      addCristaleira65(group, mat, 0.65, h, 0.53, xLeft + 0.325, zBack + 0.53 / 2);
      addPaneleiroOrCristaleira(group, mat, 0.5, h, 0.52, {
        doubleDoor: false, led: false, xOffset: xLeft + 0.65 + 0.25, zCenter: zBack + 0.52 / 2,
      });
      const piaX = xLeft + 0.65 + 0.5 + 0.6;
      addBalcaoBase(group, mat, 1.2, 0.9, 0.53, {
        doors: 2, top: 'sink', xOffset: piaX, zCenter: zBack + 0.53 / 2,
      });
      addAerialUnit(group, mat, 1.2, 0.61, 0.32, 3, piaX, aerialTop - 0.61, zBack + 0.32 / 2);

      const mod40X = xLeft + 0.65 + 0.5 + 1.2 + 0.2;
      addBalcaoBase(group, mat, 0.4, 0.9, 0.53, {
        doors: 1, top: 'wood', xOffset: mod40X, zCenter: zBack + 0.53 / 2,
      });
      addAerialUnit(group, mat, 0.4, 0.61, 0.325, 1, mod40X, aerialTop - 0.61, zBack + 0.325 / 2);

      // Canto Oblíquo 80×80 no fundo-direito (rotation.y = -PI/2 encosta costas em zBack e xRight)
      const cornerBase = new THREE.Group();
      cornerBase.position.set(xRight - 0.4, 0, zBack + 0.4);
      cornerBase.rotation.y = -Math.PI / 2;
      addCornerUnit(cornerBase, mat, 0.8, 0.9, 0.8, 0.53, false);
      group.add(cornerBase);

      const cornerAerial = new THREE.Group();
      cornerAerial.position.set(xRight - 0.4, aerialTop - 0.61, zBack + 0.4);
      cornerAerial.rotation.y = -Math.PI / 2;
      cornerAerial.userData.florencaOverlay = true;
      addCornerUnit(cornerAerial, mat, 0.8, 0.61, 0.8, 0.32, true, CORNER_AERIAL_DEPURADOR_OPEN);
      group.add(cornerAerial);

      // Parede direita (frentes voltadas para -X via rotation.y = -PI/2)
      // 1) Balcão 2 portas 80 cm SEM cooktop + Aéreo 2 portas 80 cm em cima
      const balcao2pZ = zBack + 0.8 + 0.4;
      const balcao2pGroup = new THREE.Group();
      balcao2pGroup.position.set(xRight - 0.53 / 2, 0, balcao2pZ);
      balcao2pGroup.rotation.y = -Math.PI / 2;
      addBalcaoBase(balcao2pGroup, mat, 0.8, 0.9, 0.53, { doors: 2, top: 'wood' });
      group.add(balcao2pGroup);

      const aereo2pGroup = new THREE.Group();
      aereo2pGroup.position.set(xRight - 0.32 / 2, 0, balcao2pZ);
      aereo2pGroup.rotation.y = -Math.PI / 2;
      addAerialUnit(aereo2pGroup, mat, 0.8, 0.61, 0.32, 2, 0, aerialTop - 0.61, 0);
      group.add(aereo2pGroup);

      // 2) Balcão 2 portas 80 cm COM cooktop em cima + Suggar/Depurador embaixo do Aéreo Suggar/Geladeira 80 cm
      const cooktopZ = zBack + 0.8 + 0.8 + 0.4;
      const cooktopGroup = new THREE.Group();
      cooktopGroup.position.set(xRight - 0.53 / 2, 0, cooktopZ);
      cooktopGroup.rotation.y = -Math.PI / 2;
      addBalcaoBase(cooktopGroup, mat, 0.8, 0.9, 0.53, { doors: 2, top: 'cooktop' });
      group.add(cooktopGroup);

      const basculanteGroup = new THREE.Group();
      basculanteGroup.position.set(xRight - 0.32 / 2, 0, cooktopZ);
      basculanteGroup.rotation.y = -Math.PI / 2;
      addAerialUnit(basculanteGroup, mat, 0.8, 0.34, 0.32, 1, 0, aerialTop - 0.34, 0, true);
      addDepurador(basculanteGroup, mat, 0.8, 0, aerialTop - 0.34 - 0.074, 0);
      group.add(basculanteGroup);

      // 3) Torre Quente 70 cm
      const torreGroup = new THREE.Group();
      torreGroup.position.set(xRight - 0.53 / 2, 0, zBack + 0.8 + 0.8 + 0.8 + 0.35);
      torreGroup.rotation.y = -Math.PI / 2;
      addTorreQuente(torreGroup, mat, 0.7, h, 0.53, 0, 0, true);
      group.add(torreGroup);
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
  const articulations: FlorencaArticulation[] = [];
  const struts: FlorencaGasStrut[] = [];
  const leds: FlorencaLedRig[] = [];
  activeArticulations = articulations;
  activeStruts = struts;
  activeLeds = leds;
  try {
    buildModuleGeometry(inner, spec.moduleId, mat, spec.w, spec.h, spec.d);
  } finally {
    activeArticulations = null;
    activeStruts = null;
    activeLeds = null;
  }
  root.userData.florencaArticulations = articulations;
  root.userData.florencaStruts = struts;
  root.userData.florencaLeds = leds;
  if (leds.length) setFlorencaLedEnabled(root, item.ledOn ?? true);

  const isComposition = isFlorencaCompositionModel(item.modelId);
  const targetH = isComposition ? spec.h : (item.h ?? spec.h);
  // Composições moduladas mantêm escala 1:1 para não deformar larguras reais (ex.: Torre Quente 70 cm).
  if (!isComposition) {
    const sx = item.w / spec.w;
    const sy = targetH / spec.h;
    const sz = item.d / spec.d;
    inner.scale.set(sx, sy, sz);
  }

  if (spec.aerial) {
    // Aéreos rentes no topo em 2,20 m com a Torre Quente (base em ~1,585–1,59 m ≈ 75% do nicho superior da torre).
    inner.position.y = Math.max(0.8, FLORENCA_AERIAL_TOP - targetH);
  }
  root.add(inner);
  return root;
}

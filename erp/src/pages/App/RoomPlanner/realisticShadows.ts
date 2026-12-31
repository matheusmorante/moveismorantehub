import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';

export type LightingProfile = {
  hemi: number;
  sun: number;
  fill: number;
  envIntensity: number;
  groundOpacity: number;
  shadowNormalBias: number;
  shadowBias: number;
  shadowRadius: number;
};

export const SHADOW_MAP_MAX_RESOLUTION = 2048;
export const MAX_SHADOW_COMPOSER_PIXEL_RATIO = 1.5;
export const AO_RESOLUTION_SCALE = 0.5;
export const DOOR_SHADOW_UPDATE_INTERVAL_MS = 55;

export const LIGHTING_PROFILES: Record<'flat' | 'realistic', LightingProfile> = {
  flat: {
    hemi: 1.35,
    sun: 1.9,
    fill: 0.45,
    envIntensity: 0.52,
    groundOpacity: 0,
    shadowNormalBias: 0.005,
    shadowBias: -0.0002,
    shadowRadius: 2.5,
  },
  realistic: {
    hemi: 0.85,
    sun: 2.3,
    fill: 0.38,
    envIntensity: 0.44,
    groundOpacity: 0.22,
    shadowNormalBias: 0.004,
    shadowBias: -0.00025,
    shadowRadius: 2.4,
  },
};

export function getShadowMapResolution(renderer: Pick<THREE.WebGLRenderer, 'capabilities'>): number {
  const maxSize = renderer.capabilities?.maxTextureSize || SHADOW_MAP_MAX_RESOLUTION;
  return Math.max(1024, Math.min(SHADOW_MAP_MAX_RESOLUTION, maxSize));
}

export function computeAoResolution(width: number, height: number, pixelRatio: number) {
  const effectiveRatio = Math.max(0.5, Math.min(MAX_SHADOW_COMPOSER_PIXEL_RATIO, pixelRatio || 1));
  return {
    width: Math.max(128, Math.round(Math.max(1, width) * effectiveRatio * AO_RESOLUTION_SCALE)),
    height: Math.max(128, Math.round(Math.max(1, height) * effectiveRatio * AO_RESOLUTION_SCALE)),
  };
}

export type SunShadowFrustum = {
  position: [number, number, number];
  extent: number;
  near: number;
  far: number;
};

/**
 * Calcula posição do sol e frustum ortográfico justo ao volume da planta,
 * aumentando a nitidez por metro e a precisão do depth buffer com 2048×2048.
 */
export function computeSunShadowFrustum(w: number, d: number, height: number): SunShadowFrustum {
  const spanW = Math.max(2, w);
  const spanD = Math.max(2, d);
  const spanH = Math.max(1, height);
  const boundRadius = Math.max(1.8, Math.hypot(spanW, spanD, spanH) * 0.56);
  const dirLen = Math.hypot(-0.65, 1.45, 0.88);
  const sunDist = Math.max(5, boundRadius * 2.15);
  const position: [number, number, number] = [
    (-0.65 / dirLen) * sunDist,
    (1.45 / dirLen) * sunDist,
    (0.88 / dirLen) * sunDist,
  ];
  const extent = Math.max(2, boundRadius * 1.08);
  const near = Math.max(0.5, sunDist - boundRadius * 1.45);
  const far = sunDist + boundRadius * 1.45;
  return { position, extent, near, far };
}

export function applyLightingProfile(
  scene: THREE.Scene,
  hemi: THREE.HemisphereLight,
  sun: THREE.DirectionalLight,
  fill: THREE.DirectionalLight,
  ground: THREE.Mesh,
  shadows: boolean,
) {
  const profile = shadows ? LIGHTING_PROFILES.realistic : LIGHTING_PROFILES.flat;
  hemi.intensity = profile.hemi;
  sun.intensity = profile.sun;
  fill.intensity = profile.fill;
  scene.environmentIntensity = profile.envIntensity;
  sun.castShadow = shadows;
  sun.shadow.normalBias = profile.shadowNormalBias;
  sun.shadow.bias = profile.shadowBias;
  sun.shadow.radius = profile.shadowRadius;
  ground.visible = shadows;
  if (ground.material instanceof THREE.ShadowMaterial) {
    ground.material.opacity = profile.groundOpacity;
  }
}

export type RealisticShadowPipeline = {
  render: () => void;
  setSize: (width: number, height: number) => void;
  invalidateScene: () => void;
  dispose: () => void;
};

type GtaoInternal = GTAOPass & {
  _renderGBuffer: boolean;
  normalRenderTarget: THREE.WebGLRenderTarget;
  normalMaterial: THREE.MeshNormalMaterial;
};

function isAoExcludedObject(object: THREE.Object3D): boolean {
  if (object.userData?.aoIgnore || object.userData?.florencaLedGlow) return true;
  const typed = object as { isPoints?: boolean; isLine?: boolean; isLine2?: boolean };
  if (typed.isPoints || typed.isLine || typed.isLine2) return true;
  if (object instanceof THREE.Mesh) {
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    return materials.length > 0 && materials.every(mat => mat.transparent);
  }
  return false;
}

export function createRealisticShadowPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
): RealisticShadowPipeline {
  const pixelRatio = Math.min(MAX_SHADOW_COMPOSER_PIXEL_RATIO, renderer.getPixelRatio() || 1);
  const safeW = Math.max(1, Math.floor(width));
  const safeH = Math.max(1, Math.floor(height));
  const maxSamples = (renderer.capabilities as { maxSamples?: number }).maxSamples ?? 0;
  const samples = maxSamples > 0 ? Math.min(2, maxSamples) : 0;

  const target = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(safeW * pixelRatio)),
    Math.max(1, Math.floor(safeH * pixelRatio)),
    {
      type: THREE.HalfFloatType,
      samples,
    },
  );
  target.texture.name = 'RoomPlannerShadows.rt';

  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(safeW, safeH);

  const renderPass = new RenderPass(scene, camera, null, new THREE.Color(0x000000), 0);
  const initialAo = computeAoResolution(safeW, safeH, pixelRatio);
  const gtaoPass = new GTAOPass(scene, camera, initialAo.width, initialAo.height) as GtaoInternal;

  // Renderizamos o GBuffer de normais/profundidade em meia resolução (4x menos pixels)
  // ignorando o plano receptor de sombra, halos de LED e vidros transparentes,
  // mantendo a cena principal (RenderPass) 100% nítida em resolução cheia.
  gtaoPass._renderGBuffer = false;
  gtaoPass.output = GTAOPass.OUTPUT.Default;
  gtaoPass.blendIntensity = 0.9;
  gtaoPass.updateGtaoMaterial({
    radius: 0.28,
    distanceExponent: 1.4,
    thickness: 0.52,
    scale: 1.05,
    samples: 8,
    distanceFallOff: 0.85,
    screenSpaceRadius: false,
  });
  gtaoPass.updatePdMaterial({
    lumaPhi: 10,
    depthPhi: 2.2,
    normalPhi: 3.2,
    radius: 3,
    radiusExponent: 2,
    rings: 2,
    samples: 8,
  });

  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(gtaoPass);
  composer.addPass(outputPass);
  gtaoPass.setSize(initialAo.width, initialAo.height);

  const originalClearColor = new THREE.Color();
  let excludedCache: THREE.Object3D[] | null = null;

  function getExcludedObjects() {
    if (excludedCache) return excludedCache;
    const list: THREE.Object3D[] = [];
    scene.traverse(obj => {
      if (isAoExcludedObject(obj)) list.push(obj);
    });
    excludedCache = list;
    return list;
  }

  function renderGBuffer() {
    const excluded = getExcludedObjects();
    const hidden: THREE.Object3D[] = [];
    for (let i = 0; i < excluded.length; i++) {
      const obj = excluded[i];
      if (obj.visible) {
        obj.visible = false;
        hidden.push(obj);
      }
    }

    renderer.getClearColor(originalClearColor);
    const originalClearAlpha = renderer.getClearAlpha();
    const originalAutoClear = renderer.autoClear;
    const originalOverride = scene.overrideMaterial;
    const originalShadowEnabled = renderer.shadowMap.enabled;
    const originalShadowNeedsUpdate = renderer.shadowMap.needsUpdate;

    // Impede que o passe de normais consuma ou recalcule o mapa de sombras.
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.needsUpdate = false;
    renderer.autoClear = false;
    renderer.setRenderTarget(gtaoPass.normalRenderTarget);
    renderer.setClearColor(0x7777ff, 1.0);
    renderer.clear();
    scene.overrideMaterial = gtaoPass.normalMaterial;
    try {
      renderer.render(scene, camera);
    } finally {
      scene.overrideMaterial = originalOverride;
      renderer.setRenderTarget(null);
      renderer.setClearColor(originalClearColor, originalClearAlpha);
      renderer.autoClear = originalAutoClear;
      renderer.shadowMap.enabled = originalShadowEnabled;
      renderer.shadowMap.needsUpdate = originalShadowNeedsUpdate;
      for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
    }
  }

  return {
    render() {
      renderGBuffer();
      composer.render();
    },
    setSize(nextW: number, nextH: number) {
      const w = Math.max(1, Math.floor(nextW));
      const h = Math.max(1, Math.floor(nextH));
      const ratio = Math.min(MAX_SHADOW_COMPOSER_PIXEL_RATIO, renderer.getPixelRatio() || 1);
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
      const ao = computeAoResolution(w, h, ratio);
      gtaoPass.setSize(ao.width, ao.height);
    },
    invalidateScene() {
      excludedCache = null;
    },
    dispose() {
      excludedCache = null;
      renderPass.dispose();
      gtaoPass.dispose();
      outputPass.dispose();
      composer.renderTarget1.dispose();
      composer.renderTarget2.dispose();
      composer.dispose();
    },
  };
}

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  AO_RESOLUTION_SCALE,
  applyLightingProfile,
  computeAoResolution,
  computeSunShadowFrustum,
  getShadowMapResolution,
  LIGHTING_PROFILES,
  MAX_SHADOW_COMPOSER_PIXEL_RATIO,
  SHADOW_MAP_MAX_RESOLUTION,
} from './realisticShadows';

describe('Sombras realistas e otimização do pipeline GTAO', () => {
  it('limita o mapa de sombras em 2048×2048 para manter fluidez sem perder nitidez', () => {
    expect(SHADOW_MAP_MAX_RESOLUTION).toBe(2048);
    expect(getShadowMapResolution({ capabilities: { maxTextureSize: 16384 } as THREE.WebGLCapabilities })).toBe(2048);
    expect(getShadowMapResolution({ capabilities: { maxTextureSize: 1024 } as THREE.WebGLCapabilities })).toBe(1024);
    expect(getShadowMapResolution({ capabilities: { maxTextureSize: 512 } as THREE.WebGLCapabilities })).toBe(1024);
  });

  it('calcula a resolução do passe GTAO em meia-escala com teto de pixelRatio 1.5', () => {
    expect(AO_RESOLUTION_SCALE).toBe(0.5);
    expect(MAX_SHADOW_COMPOSER_PIXEL_RATIO).toBe(1.5);
    // Tela 1920×1080 a DPR 2 -> composer limitado a 1.5 (2880×1620), AO em 0.5x (1440×810)
    expect(computeAoResolution(1920, 1080, 2)).toEqual({ width: 1440, height: 810 });
    // Tela 1280×720 a DPR 1 -> AO em 640×360
    expect(computeAoResolution(1280, 720, 1)).toEqual({ width: 640, height: 360 });
    // Garante piso seguro para viewports muito pequenos
    expect(computeAoResolution(80, 80, 1)).toEqual({ width: 128, height: 128 });
  });

  it('ajusta o frustum ortográfico do sol ao tamanho real da planta com depth range preciso', () => {
    const small = computeSunShadowFrustum(4, 3, 2.4);
    const large = computeSunShadowFrustum(14, 10, 2.4);
    expect(small.near).toBeGreaterThanOrEqual(0.5);
    expect(small.far).toBeGreaterThan(small.near);
    expect(small.extent).toBeLessThan(4);
    expect(large.extent).toBeGreaterThan(small.extent);
    expect(small.position[1]).toBeGreaterThan(0);
  });

  it('alterna corretamente os perfis de iluminação flat e realistic', () => {
    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight();
    const sun = new THREE.DirectionalLight();
    const fill = new THREE.DirectionalLight();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial());

    applyLightingProfile(scene, hemi, sun, fill, ground, false);
    expect(sun.castShadow).toBe(false);
    expect(ground.visible).toBe(false);
    expect(hemi.intensity).toBe(LIGHTING_PROFILES.flat.hemi);

    applyLightingProfile(scene, hemi, sun, fill, ground, true);
    expect(sun.castShadow).toBe(true);
    expect(ground.visible).toBe(true);
    expect(hemi.intensity).toBe(LIGHTING_PROFILES.realistic.hemi);
    expect(sun.shadow.radius).toBe(LIGHTING_PROFILES.realistic.shadowRadius);
  });
});

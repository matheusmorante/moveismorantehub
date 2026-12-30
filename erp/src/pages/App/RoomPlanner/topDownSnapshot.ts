import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { isAerialFlorencaModel, isFlorencaCompositionModel, parseFlorencaModelId } from './florencaCatalog';
import { buildFlorenca3D } from './florencaModels';
import { instantiateExternalModel, loadExternalModelTemplate } from './gltfLibrary';
import { furnishing } from './model';
import { defaultItemElevation, type Item } from './plan';

export type TopDownSnapshot = {
  baseUrl: string | null;
  overlayUrl: string | null;
  minX: number;
  minZ: number;
  width: number;
  depth: number;
  isOverlayItem: boolean;
};

type RenderEnv = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
};

const MAX_PX = 512;
const MIN_PX = 96;
const PX_PER_METER = 180;

const snapshotCache = new Map<string, TopDownSnapshot>();
const externalFailed = new Set<string>();
const pendingExternal = new Map<string, Promise<void>>();
let renderEnv: RenderEnv | null | undefined;

export function isItemOverlay2D(item: Item): boolean {
  if (isAerialFlorencaModel(item.modelId) || item.kind === 'rangeHood') return true;
  const elev = item.elevation ?? defaultItemElevation(item.kind);
  return elev >= 1.3;
}

export function getTopDownCacheKey(item: Item): string {
  const h = item.h ?? '';
  const elev = item.elevation ?? defaultItemElevation(item.kind);
  return `${item.modelId ?? 'basic'}|${item.kind}|${item.w.toFixed(3)}|${item.d.toFixed(3)}|${h}|${elev.toFixed(2)}`;
}

function getRenderEnv(): RenderEnv | null {
  if (renderEnv !== undefined) return renderEnv;
  if (typeof document === 'undefined' || typeof WebGLRenderingContext === 'undefined') {
    renderEnv = null;
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcad6e4, 1.35);
    const key = new THREE.DirectionalLight(0xfffaf0, 1.45);
    key.position.set(-4, 10, 5);
    const fill = new THREE.DirectionalLight(0xe4eefc, 0.72);
    fill.position.set(5, 7, -4);
    scene.add(hemi, key, fill);

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    camera.position.set(0, 12, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);

    renderEnv = { renderer, scene, camera };
    return renderEnv;
  } catch {
    renderEnv = null;
    return null;
  }
}

function disposeLocalObject(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse(node => {
    if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.LineSegments) {
      geometries.add(node.geometry);
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) materials.add(m);
    }
  });
  // Não descarta texturas/envMap, pois podem vir dos caches compartilhados de florencaFinishes.ts.
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
}

function setSubtreeVisible(node: THREE.Object3D, visible: boolean) {
  node.visible = visible;
  for (const child of node.children) setSubtreeVisible(child, visible);
}

function hasOverlayNodes(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse(node => {
    if (node.userData.florencaOverlay) found = true;
  });
  return found;
}

function renderPass(
  env: RenderEnv,
  obj: THREE.Object3D,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  mode: 'all' | 'base' | 'overlay',
): string | null {
  const width = Math.max(0.05, maxX - minX);
  const depth = Math.max(0.05, maxZ - minZ);
  const scale = Math.max(
    MIN_PX / Math.max(width, depth),
    Math.min(PX_PER_METER, MAX_PX / Math.max(width, depth)),
  );
  const pxW = Math.max(16, Math.min(MAX_PX, Math.round(width * scale)));
  const pxH = Math.max(16, Math.min(MAX_PX, Math.round(depth * scale)));

  const saved = new Map<THREE.Object3D, boolean>();
  obj.traverse(node => saved.set(node, node.visible));

  try {
    if (mode === 'base') {
      obj.traverse(node => {
        if (node.userData.florencaOverlay) setSubtreeVisible(node, false);
      });
    } else if (mode === 'overlay') {
      obj.traverse(node => {
        if (node instanceof THREE.Mesh) node.visible = false;
      });
      const showRoots: THREE.Object3D[] = [];
      obj.traverse(node => {
        if (node.userData.florencaOverlay) showRoots.push(node);
      });
      for (const root of showRoots) {
        setSubtreeVisible(root, true);
        let cur: THREE.Object3D | null = root.parent;
        while (cur) {
          cur.visible = true;
          cur = cur.parent;
        }
      }
    }

    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    env.camera.position.set(cx, 12, cz);
    env.camera.up.set(0, 0, -1);
    env.camera.lookAt(cx, 0, cz);
    env.camera.left = -width / 2;
    env.camera.right = width / 2;
    env.camera.top = depth / 2;
    env.camera.bottom = -depth / 2;
    env.camera.updateProjectionMatrix();

    env.renderer.setSize(pxW, pxH, false);
    env.renderer.clear();
    env.renderer.render(env.scene, env.camera);
    return env.renderer.domElement.toDataURL('image/png');
  } catch {
    return null;
  } finally {
    for (const [node, vis] of saved) node.visible = vis;
  }
}

function captureObject(
  env: RenderEnv,
  holder: THREE.Group,
  item: Item,
  splitOverlay: boolean,
  isOverlayItem: boolean,
): TopDownSnapshot {
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const pad = 0.015;
  const minX = (Number.isFinite(box.min.x) ? Math.min(-item.w / 2, box.min.x) : -item.w / 2) - pad;
  const maxX = (Number.isFinite(box.max.x) ? Math.max(item.w / 2, box.max.x) : item.w / 2) + pad;
  const minZ = (Number.isFinite(box.min.z) ? Math.min(-item.d / 2, box.min.z) : -item.d / 2) - pad;
  const maxZ = (Number.isFinite(box.max.z) ? Math.max(item.d / 2, box.max.z) : item.d / 2) + pad;

  env.scene.add(holder);
  try {
    if (splitOverlay && hasOverlayNodes(holder)) {
      return {
        baseUrl: renderPass(env, holder, minX, maxX, minZ, maxZ, 'base'),
        overlayUrl: renderPass(env, holder, minX, maxX, minZ, maxZ, 'overlay'),
        minX,
        minZ,
        width: maxX - minX,
        depth: maxZ - minZ,
        isOverlayItem: false,
      };
    }
    const url = renderPass(env, holder, minX, maxX, minZ, maxZ, 'all');
    return {
      baseUrl: isOverlayItem ? null : url,
      overlayUrl: isOverlayItem ? url : null,
      minX,
      minZ,
      width: maxX - minX,
      depth: maxZ - minZ,
      isOverlayItem,
    };
  } finally {
    env.scene.remove(holder);
  }
}

function buildItemSnapshot(item: Item): TopDownSnapshot | null {
  const env = getRenderEnv();
  if (!env) return null;
  const centeredItem: Item = { ...item, x: 0, y: 0, rotation: 0 };
  const holder = new THREE.Group();
  const florenca = parseFlorencaModelId(item.modelId);
  const isOverlayItem = isItemOverlay2D(item);

  if (florenca) {
    buildFlorenca3D(holder, centeredItem, florenca);
    const snap = captureObject(env, holder, item, isFlorencaCompositionModel(item.modelId), isOverlayItem);
    disposeLocalObject(holder);
    return snap;
  }

  furnishing(holder, centeredItem, true);
  const snap = captureObject(env, holder, item, false, isOverlayItem);
  disposeLocalObject(holder);
  return snap;
}

export function useTopDownSnapshots(items: Item[]): Map<string, TopDownSnapshot> {
  const [, setVersion] = useState(0);

  const missingKeys: string[] = [];
  const externalItems: Array<{ key: string; item: Item }> = [];
  const seen = new Set<string>();
  for (const item of items) {
    const key = getTopDownCacheKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    const florenca = parseFlorencaModelId(item.modelId);
    if (item.modelId && !florenca) {
      if (!snapshotCache.has(key) && !externalFailed.has(key)) {
        externalItems.push({ key, item });
      }
      continue;
    }
    if (!snapshotCache.has(key)) missingKeys.push(key);
  }

  const missingSignature = missingKeys.join(',');
  const externalSignature = externalItems.map(e => e.key).join(',');

  useEffect(() => {
    if (!missingSignature && !externalSignature) return;
    if (!getRenderEnv()) return;
    let cancelled = false;
    let rafId = 0;

    if (missingKeys.length) {
      const queue = missingKeys.slice();
      const byKey = new Map<string, Item>();
      for (const item of items) {
        const key = getTopDownCacheKey(item);
        if (!byKey.has(key)) byKey.set(key, item);
      }

      const processChunk = () => {
        if (cancelled) return;
        let built = 0;
        while (queue.length && built < 4) {
          const key = queue.shift()!;
          if (snapshotCache.has(key)) continue;
          const item = byKey.get(key);
          if (!item) continue;
          const snap = buildItemSnapshot(item);
          if (snap) {
            snapshotCache.set(key, snap);
            built++;
          }
        }
        if (built > 0 && !cancelled) setVersion(v => v + 1);
        if (queue.length && !cancelled) rafId = requestAnimationFrame(processChunk);
      };
      rafId = requestAnimationFrame(processChunk);
    }

    for (const { key, item } of externalItems) {
      if (pendingExternal.has(key) || !item.modelId) continue;
      const promise = loadExternalModelTemplate(item.modelId)
        .then(template => {
          if (!template) {
            externalFailed.add(key);
            return;
          }
          const env = getRenderEnv();
          if (!env) return;
          const centeredItem: Item = { ...item, x: 0, y: 0, rotation: 0 };
          const holder = new THREE.Group();
          holder.add(instantiateExternalModel(template, centeredItem));
          const snap = captureObject(env, holder, item, false, isItemOverlay2D(item));
          snapshotCache.set(key, snap);
          if (!cancelled) setVersion(v => v + 1);
        })
        .catch(() => {
          externalFailed.add(key);
        })
        .finally(() => {
          pendingExternal.delete(key);
        });
      pendingExternal.set(key, promise);
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingSignature, externalSignature]);

  return snapshotCache;
}

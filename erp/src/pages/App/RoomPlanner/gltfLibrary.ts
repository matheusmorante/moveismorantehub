import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { resolveLocalFurnitureUrl } from './localFurnitureCatalog';
import { RODRIGO } from './personModel';
import { computeExternalModelFit, parsePolyHavenAssetId, resolvePolyHavenUrl } from './polyHavenCatalog';

type PolyHavenFilesPayload = {
  gltf?: Record<string, {
    gltf?: {
      url?: string;
      include?: Record<string, { url?: string }>;
    };
  }>;
};

const templateCache = new Map<string, Promise<THREE.Group | null>>();

function prepareRoot(scene: THREE.Object3D): THREE.Group {
  const root = new THREE.Group();
  root.add(scene);
  root.traverse(node => {
    node.userData.sharedAsset = true;
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  return root;
}

async function fetchLocalGlbScene(url: string): Promise<THREE.Group | null> {
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    return prepareRoot(gltf.scene);
  } catch {
    return null;
  }
}

async function fetchPolyHavenScene(assetId: string): Promise<THREE.Group | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`https://api.polyhaven.com/files/${assetId}`, {
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as PolyHavenFilesPayload;
    const gltfEntry =
      payload.gltf?.['1k']?.gltf ??
      payload.gltf?.['2k']?.gltf ??
      Object.values(payload.gltf ?? {})[0]?.gltf;
    const gltfUrl = gltfEntry?.url;
    if (!gltfUrl) return null;

    const include = gltfEntry?.include ?? {};
    const manager = new THREE.LoadingManager();
    manager.setURLModifier(url => resolvePolyHavenUrl(url, gltfUrl, include));

    const loader = new GLTFLoader(manager);
    loader.setCrossOrigin('anonymous');
    const gltf = await loader.loadAsync(gltfUrl);
    return prepareRoot(gltf.scene);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function loadExternalModelTemplate(modelId: string): Promise<THREE.Group | null> {
  const existing = templateCache.get(modelId);
  if (existing) return existing;

  const baseUrl = import.meta.env?.BASE_URL || '/';
  const localUrl = modelId === RODRIGO.id ? baseUrl + RODRIGO.asset : resolveLocalFurnitureUrl(modelId, baseUrl);
  let promise: Promise<THREE.Group | null>;

  if (localUrl) {
    promise = fetchLocalGlbScene(localUrl);
  } else {
    const assetId = parsePolyHavenAssetId(modelId);
    if (!assetId) return Promise.resolve(null);
    promise = fetchPolyHavenScene(assetId);
  }

  const cached = promise.then(scene => {
    if (!scene) templateCache.delete(modelId);
    return scene;
  });
  templateCache.set(modelId, cached);
  return cached;
}

export function instantiateExternalModel(
  template: THREE.Group,
  target: { w: number; d: number; h?: number; modelId?: string; elevation?: number },
): THREE.Group {
  const instance = template.clone(true);
  instance.traverse(node => {
    node.userData.sharedAsset = true;
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  const box = new THREE.Box3().setFromObject(instance);
  // O chapéu acrescenta altura. Escalar a caixa até 1,80 m encurtaria o corpo.
  if (target.modelId === RODRIGO.id) {
    const scale = (target.h ?? RODRIGO.height) / RODRIGO.height;
    const center = box.getCenter(new THREE.Vector3());
    instance.scale.setScalar(scale);
    instance.position.set(-center.x * scale, (target.elevation ?? 0) - box.min.y * scale, -center.z * scale);
  } else {
    const fit = computeExternalModelFit(box.min, box.max, target);
    if (fit) {
      instance.scale.set(...fit.scale);
      instance.position.set(...fit.position);
    }
  }

  const wrapper = new THREE.Group();
  wrapper.userData.sharedAsset = true;
  wrapper.add(instance);
  return wrapper;
}

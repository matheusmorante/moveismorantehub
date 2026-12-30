import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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
    const root = new THREE.Group();
    root.add(gltf.scene);
    root.traverse(node => {
      node.userData.sharedAsset = true;
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    return root;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function loadExternalModelTemplate(modelId: string): Promise<THREE.Group | null> {
  const existing = templateCache.get(modelId);
  if (existing) return existing;
  const assetId = parsePolyHavenAssetId(modelId);
  if (!assetId) return Promise.resolve(null);
  const promise = fetchPolyHavenScene(assetId).then(scene => {
    if (!scene) templateCache.delete(modelId);
    return scene;
  });
  templateCache.set(modelId, promise);
  return promise;
}

export function instantiateExternalModel(
  template: THREE.Group,
  target: { w: number; d: number; h?: number },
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
  const fit = computeExternalModelFit(box.min, box.max, target);
  if (fit) {
    instance.scale.set(...fit.scale);
    instance.position.set(...fit.position);
  }

  const wrapper = new THREE.Group();
  wrapper.userData.sharedAsset = true;
  wrapper.add(instance);
  return wrapper;
}

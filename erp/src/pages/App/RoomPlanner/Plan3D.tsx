import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { instantiateExternalModel, loadExternalModelTemplate } from './gltfLibrary';
import { buildModel, type PickableSurface, type WallEntry } from './model';
import { bounds, clamp, HEIGHT, isWallVisible, type Shape, type SurfaceSelection, type WallView } from './plan';
import ZoomBar from './ZoomBar';

function disposeObject(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  root.traverse(node => {
    if (node.userData?.sharedAsset) return;
    if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) {
      node.geometry.dispose();
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) materials.add(m);
    }
  });
  for (const m of materials) {
    const withMap = m as THREE.Material & { map?: THREE.Texture };
    withMap.map?.dispose();
    m.dispose();
  }
}

function isHierarchyVisible(object: THREE.Object3D) {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  return true;
}

type SceneHandle = {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  ground: THREE.Mesh;
  model: THREE.Group | null;
  walls: WallEntry[];
  pickables: THREE.Mesh[];
  fit: (shapes: Shape[], fullHeight: boolean) => void;
  draw: () => void;
  zoom: (by: number) => void;
};

export default function Plan3D({ shapes, fullHeight, showItems, wallView, selectedSurface, onSelectSurface }: {
  shapes: Shape[];
  fullHeight: boolean;
  showItems: boolean;
  wallView: WallView;
  selectedSurface?: SurfaceSelection;
  onSelectSurface: (surface?: SurfaceSelection) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const wallViewRef = useRef<WallView>(wallView);
  const selectRef = useRef(onSelectSurface);
  const shapesRef = useRef(shapes);
  const fullHeightRef = useRef(fullHeight);
  const handleRef = useRef<SceneHandle | null>(null);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState(false);

  wallViewRef.current = wallView;
  selectRef.current = onSelectSurface;
  shapesRef.current = shapes;
  fullHeightRef.current = fullHeight;

  useEffect(() => {
    const root = container.current!;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!context) {
      setError(true);
      return;
    }
    const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    root.appendChild(canvas);

    const scene = new THREE.Scene();
    const fov = 35;
    const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
    const controls = new OrbitControls(camera, canvas);
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.screenSpacePanning = true;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShadowMaterial({ opacity: 0.14 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.152;
    ground.receiveShadow = true;

    const hemi = new THREE.HemisphereLight(0xf6f8ff, 0xeadbcc, 1.35);
    const sun = new THREE.DirectionalLight(0xfff5e4, 1.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.005;
    sun.shadow.bias = -0.0002;
    sun.shadow.radius = 2.5;
    const fill = new THREE.DirectionalLight(0xdce8f8, 0.45);
    scene.add(ground, hemi, sun, fill);

    let baseDistance = 12;
    const handle: SceneHandle = {
      scene,
      renderer,
      camera,
      controls,
      sun,
      fill,
      ground,
      model: null,
      walls: [],
      pickables: [],
      fit(nextShapes, nextFullHeight) {
        const { w, d } = bounds(nextShapes);
        const height = nextFullHeight ? HEIGHT : 1.05;
        const radius = Math.max(3, Math.hypot(w, d, height));
        const aspect = root.clientWidth / Math.max(1, root.clientHeight);
        camera.aspect = aspect;
        camera.far = radius * 16;
        const boundRadius = Math.max(1.8, Math.hypot(w, d, height) / 2);
        const vFov = THREE.MathUtils.degToRad(fov);
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
        baseDistance = (boundRadius / Math.sin(Math.min(vFov, hFov) / 2)) * 0.92;
        controls.minDistance = Math.max(1.2, boundRadius * 0.45);
        controls.maxDistance = boundRadius * 8;
        const viewDir = new THREE.Vector3(0.55, 0.85, 1.0).normalize();
        controls.target.set(0, height * 0.42, 0);
        camera.position.copy(controls.target).addScaledVector(viewDir, baseDistance);
        camera.updateProjectionMatrix();
        controls.update();
        handle.draw();
      },
      draw() {
        const view = wallViewRef.current;
        const toCamera = { x: camera.position.x - controls.target.x, y: camera.position.z - controls.target.z };
        let changed = false;
        for (const wall of handle.walls) {
          const next = isWallVisible(view, wall.inward, toCamera);
          if (wall.object.visible !== next) {
            wall.object.visible = next;
            changed = true;
          }
        }
        if (changed) renderer.shadowMap.needsUpdate = true;
        renderer.render(scene, camera);
        const distance = Math.max(0.01, camera.position.distanceTo(controls.target));
        setZoom(clamp(baseDistance / distance, 0.2, 8));
      },
      zoom(by) {
        const offset = camera.position.clone().sub(controls.target);
        const nextDistance = clamp(offset.length() / by, controls.minDistance, controls.maxDistance);
        offset.setLength(nextDistance);
        camera.position.copy(controls.target).add(offset);
        controls.update();
        handle.draw();
      },
    };
    handleRef.current = handle;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let down: { x: number; y: number; button: number } | null = null;

    function onPointerDown(e: PointerEvent) {
      down = { x: e.clientX, y: e.clientY, button: e.button };
    }
    function onPointerUp(e: PointerEvent) {
      if (!down || down.button !== 0 || e.button !== 0) {
        down = null;
        return;
      }
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved >= 5) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const visiblePickables = handle.pickables.filter(isHierarchyVisible);
      const hit = raycaster.intersectObjects(visiblePickables, false)[0];
      if (!hit) {
        selectRef.current(undefined);
        return;
      }
      const surface = hit.object.userData.surface as PickableSurface | undefined;
      if (!surface) return;
      if (surface.kind === 'floor') {
        selectRef.current({ kind: 'floor', roomId: surface.roomId });
        return;
      }
      const nz = hit.face?.normal.z ?? 0;
      const target = nz < -0.5
        ? (surface.negTarget ?? surface.posTarget)
        : nz > 0.5
          ? (surface.posTarget ?? surface.negTarget)
          : (surface.posTarget ?? surface.negTarget);
      if (target) selectRef.current({ kind: 'wall', shapeId: target.shapeId, side: target.side });
    }

    let initialized = false;
    function resize() {
      if (!root.clientWidth || !root.clientHeight) return;
      renderer.setSize(root.clientWidth, root.clientHeight);
      if (!initialized) {
        initialized = true;
        handle.fit(shapesRef.current, fullHeightRef.current);
      } else {
        camera.aspect = root.clientWidth / Math.max(1, root.clientHeight);
        camera.updateProjectionMatrix();
        handle.draw();
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    controls.addEventListener('change', handle.draw);
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();

    return () => {
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      controls.removeEventListener('change', handle.draw);
      controls.dispose();
      handleRef.current = null;
      disposeObject(scene);
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, []);

  useEffect(() => {
    const handle = handleRef.current;
    if (!handle) return;
    if (handle.model) {
      handle.scene.remove(handle.model);
      disposeObject(handle.model);
    }
    const { w, d } = bounds(shapes);
    const height = fullHeight ? HEIGHT : 1.05;
    const radius = Math.max(3, Math.hypot(w, d, height));
    handle.ground.scale.set(radius * 5, radius * 5, 1);
    handle.sun.position.set(-radius * 0.65, radius * 1.45, radius * 0.88);
    const extent = radius * 0.72;
    Object.assign(handle.sun.shadow.camera, {
      left: -extent, right: extent, top: extent, bottom: -extent, near: 0.1, far: radius * 4,
    });
    handle.sun.shadow.camera.updateProjectionMatrix();
    handle.fill.position.set(radius * 0.8, radius * 0.9, -radius * 0.6);

    const built = buildModel(shapes, fullHeight, showItems, selectedSurface);
    handle.model = built.model;
    handle.walls = built.walls;
    handle.pickables = built.pickables;
    handle.scene.add(built.model);
    handle.renderer.shadowMap.needsUpdate = true;
    handle.draw();

    let cancelled = false;
    for (const binding of built.externalBindings) {
      void loadExternalModelTemplate(binding.modelId).then(template => {
        if (cancelled || !template || handleRef.current !== handle || handle.model !== built.model) return;
        binding.holder.remove(binding.fallback);
        disposeObject(binding.fallback);
        binding.holder.add(instantiateExternalModel(template, binding.item));
        handle.renderer.shadowMap.needsUpdate = true;
        handle.draw();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [shapes, fullHeight, showItems, selectedSurface]);

  useEffect(() => {
    handleRef.current?.draw();
  }, [wallView]);

  return <>
    <div className="rp-scene" ref={container} role="img" aria-label="Maquete 3D interativa" />
    {error ? <div className="rp-empty" role="alert">
      <strong>O navegador não conseguiu iniciar o 3D.</strong>
      Ative a aceleração gráfica em um navegador com WebGL 2. A planta continua disponível em 2D.
    </div> : <ZoomBar zoom={zoom} onZoom={by => handleRef.current?.zoom(by)}
      onFit={() => handleRef.current?.fit(shapes, fullHeight)} />}
  </>;
}

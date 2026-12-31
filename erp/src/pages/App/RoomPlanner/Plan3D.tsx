import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { instantiateExternalModel, loadExternalModelTemplate } from './gltfLibrary';
import { setFlorencaOpenFactor } from './florencaModels';
import { resolveSceneDoorLimits, stepSpringDoor, type DoorSpringState } from './doorCollision';
import { buildModel, type PickableSurface, type WallEntry } from './model';
import { disposeFlorencaFinishes, isFlorencaWood } from './florencaFinishes';
import { setOpeningOpenFactor } from './openingModels';
import {
  along, attach, bounds, clamp, DEFAULT_ITEM_SNAP, edges, HEIGHT, isShapeLocked, isWallVisible, snapItemPosition,
  type Item, type Opening, type PlanSettings, type Shape, type SurfaceSelection, type WallTarget, type WallView,
} from './plan';
import { parseFlorencaModelId } from './florencaCatalog';
import { openingDefaults, openingModel } from './openingCatalog';
import {
  applyVrLook, buildVrWallColliders, clampEyeHeight, computeVrSpawn, stepVrPosition, VR_INTERACT_DISTANCE,
  type VrDoorTarget, type VrInputState, type VrWallCollider,
} from './vrNavigation';
import {
  applyLightingProfile,
  computeSunShadowFrustum,
  createRealisticShadowPipeline,
  DOOR_SHADOW_UPDATE_INTERVAL_MS,
  getShadowMapResolution,
  type RealisticShadowPipeline,
} from './realisticShadows';
import VrControlsHud from './VrControlsHud';
import ZoomBar from './ZoomBar';

const ORBIT_FOV = 35;
const VR_FOV = 68;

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
    const withMap = m as THREE.Material & { map?: THREE.Texture | null; emissiveMap?: THREE.Texture | null };
    if (withMap.map && !isFlorencaWood(withMap.map) && !withMap.map.userData?.sharedCache) {
      withMap.map.dispose();
    }
    if (
      withMap.emissiveMap &&
      withMap.emissiveMap !== withMap.map &&
      !isFlorencaWood(withMap.emissiveMap) &&
      !withMap.emissiveMap.userData?.sharedCache
    ) {
      withMap.emissiveMap.dispose();
    }
    m.dispose();
  }
}

function createStudioEnvironment(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xdce6f2);
  const addPanel = (
    color: number,
    w: number,
    h: number,
    pos: [number, number, number],
    rot: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    );
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    envScene.add(mesh);
  };
  addPanel(0xffffff, 18, 18, [0, 9, 0], [Math.PI / 2, 0, 0]);
  addPanel(0xfff6e8, 14, 10, [-9, 5, 8], [0, Math.PI / 4, 0]);
  addPanel(0xffffff, 6, 8, [3, 3.2, 10], [0, 0, 0]); // faixa de janela para reflexo alto brilho do Off-White e vidro
  addPanel(0xe2eefc, 14, 10, [9, 5, -6], [0, -Math.PI * 0.65, 0]);
  addPanel(0xc8bfb2, 22, 22, [0, -4, 0], [-Math.PI / 2, 0, 0]);
  const target = pmrem.fromScene(envScene, 0.03);
  disposeObject(envScene);
  pmrem.dispose();
  return target;
}

function isHierarchyVisible(object: THREE.Object3D) {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  return true;
}

function isTextInput(target: EventTarget | null) {
  return Boolean((target as Element | null)?.matches?.('input, textarea, select, [contenteditable]'));
}

function isVrRayOccluder(mesh: THREE.Mesh) {
  if (mesh.userData?.collisionIgnore || mesh.userData?.florencaLedGlow) return false;
  if (!Array.isArray(mesh.material) && (mesh.material as THREE.MeshBasicMaterial).colorWrite === false) {
    return false;
  }
  return true;
}

function indexVrDoorMeshes(
  shapes: Shape[],
  florencaRoots: Map<string, THREE.Group>,
  openingRoots: Map<string, THREE.Group>,
): Map<THREE.Object3D, VrDoorTarget> {
  const map = new Map<THREE.Object3D, VrDoorTarget>();
  const shapesById = new Map(shapes.map(s => [s.id, s]));

  for (const [itemId, root] of florencaRoots) {
    const shape = shapesById.get(itemId);
    const parsed = shape?.type === 'item' ? parseFlorencaModelId(shape.modelId) : null;
    const label = (shape?.type === 'item' && shape.label) || parsed?.module.shortName || 'Móvel';
    const arts = root.userData.florencaArticulations as { target?: THREE.Object3D }[] | undefined;
    if (!arts?.length) continue;
    const info: VrDoorTarget = { id: itemId, kind: 'furniture', label, distance: 0 };
    for (const art of arts) {
      art.target?.traverse(node => {
        if (node instanceof THREE.Mesh) map.set(node, info);
      });
    }
  }

  for (const [openingId, root] of openingRoots) {
    const shape = shapesById.get(openingId);
    const meta = shape?.type === 'opening' ? openingModel('door', shape.variant) : openingModel('door');
    const info: VrDoorTarget = { id: openingId, kind: 'door', label: `Porta · ${meta.name}`, distance: 0 };
    const arts = root.userData.openingArticulations as { target?: THREE.Object3D }[] | undefined;
    if (!arts?.length) continue;
    for (const art of arts) {
      art.target?.traverse(node => {
        if (node instanceof THREE.Mesh) map.set(node, info);
      });
    }
  }

  return map;
}

type DragState =
  | {
      kind: 'item';
      pointerId: number;
      startClient: { x: number; y: number };
      moved: boolean;
      offset: { x: number; y: number };
      initialPos: THREE.Vector3;
      initialRotY: number;
      item: Item;
      group: THREE.Group;
      lastShape: Item;
    }
  | {
      kind: 'opening';
      pointerId: number;
      startClient: { x: number; y: number };
      moved: boolean;
      planeY: number;
      initialPos: THREE.Vector3;
      initialRotY: number;
      opening: Opening;
      group: THREE.Group;
      lastShape: Opening;
    };

type VrDragLook = {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
};

type VrRuntime = {
  x: number;
  y: number;
  yaw: number;
  pitch: number;
  keys: VrInputState;
  savedOrbit: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
};

type SceneHandle = {
  scene: THREE.Scene;
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  ground: THREE.Mesh;
  shadowPipeline: RealisticShadowPipeline | null;
  shadowPipelineFailed: boolean;
  shadowMapSizeApplied: number;
  model: THREE.Group | null;
  walls: WallEntry[];
  pickables: THREE.Mesh[];
  vrOccluders: THREE.Mesh[];
  florencaRoots: Map<string, THREE.Group>;
  openingRoots: Map<string, THREE.Group>;
  vrDoorMeshes: Map<THREE.Object3D, VrDoorTarget>;
  modelMatrixDirty: boolean;
  modelOffset: { cx: number; cy: number };
  ensureShadowPipeline: () => void;
  fit: (shapes: Shape[], fullHeight: boolean) => void;
  draw: () => void;
  scheduleDraw: () => void;
  zoom: (by: number) => void;
  syncVrCamera: () => void;
  updateVrDoorTarget: () => void;
  teleportVr: (roomId?: string) => void;
  requestPointerLock: () => void;
};

export default function Plan3D({
  shapes, fullHeight, showItems, wallView, locks, selectedId, selectedSurface, selectedWallTarget,
  shadows = false,
  vrMode = false, eyeHeight = 1.65, vrTeleport,
  openDoorIds, allDoorsOpen = false, openDoorsCount = 0, florencaCount = 0,
  onToggleDoors, onToggleAllDoors, onConstrainedDoorsChange,
  onSelectShape, onSelectWall, onMoveShape, onChangeEyeHeight, onExitVr,
}: {
  shapes: Shape[];
  fullHeight: boolean;
  showItems: boolean;
  wallView: WallView;
  locks: PlanSettings['locks'];
  selectedId?: string;
  selectedSurface?: SurfaceSelection;
  selectedWallTarget?: WallTarget;
  shadows?: boolean;
  vrMode?: boolean;
  eyeHeight?: number;
  vrTeleport?: { roomId: string; seq: number };
  openDoorIds?: Record<string, boolean>;
  allDoorsOpen?: boolean;
  openDoorsCount?: number;
  florencaCount?: number;
  onToggleDoors?: (itemId: string) => void;
  onToggleAllDoors?: () => void;
  onConstrainedDoorsChange?: (constrained: Record<string, boolean>) => void;
  onSelectShape: (id?: string) => void;
  onSelectWall?: (target: WallTarget) => void;
  onMoveShape: (shape: Shape) => boolean | void;
  onChangeEyeHeight?: (height: number) => void;
  onExitVr?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const wallViewRef = useRef<WallView>(wallView);
  const locksRef = useRef(locks);
  const selectedIdRef = useRef(selectedId);
  const selectRef = useRef(onSelectShape);
  const selectWallRef = useRef(onSelectWall);
  const moveRef = useRef(onMoveShape);
  const changeEyeHeightRef = useRef(onChangeEyeHeight);
  const shapesRef = useRef(shapes);
  const fullHeightRef = useRef(fullHeight);
  const shadowsRef = useRef(shadows);
  const vrModeRef = useRef(vrMode);
  const eyeHeightRef = useRef(eyeHeight);
  const wallCollisionRef = useRef(true);
  const collidersRef = useRef<VrWallCollider[]>([]);
  const vrDoorTargetRef = useRef<VrDoorTarget | null>(null);
  const vrStateRef = useRef<VrRuntime>({
    x: 0,
    y: 0,
    yaw: 0,
    pitch: 0,
    keys: { forward: false, backward: false, left: false, right: false, sprint: false },
    savedOrbit: null,
  });
  const handleRef = useRef<SceneHandle | null>(null);
  const openDoorIdsRef = useRef<Record<string, boolean>>(openDoorIds ?? {});
  const allDoorsOpenRef = useRef(allDoorsOpen);
  const onToggleDoorsRef = useRef(onToggleDoors);
  const onToggleAllDoorsRef = useRef(onToggleAllDoors);
  const onConstrainedDoorsChangeRef = useRef(onConstrainedDoorsChange);
  const doorMotionRef = useRef(new Map<string, DoorSpringState>());
  const doorRafRef = useRef<number>(0);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [wallCollision, setWallCollision] = useState(true);
  const [vrDoorTarget, setVrDoorTarget] = useState<VrDoorTarget | null>(null);

  openDoorIdsRef.current = openDoorIds ?? {};
  allDoorsOpenRef.current = allDoorsOpen;
  onToggleDoorsRef.current = onToggleDoors;
  onToggleAllDoorsRef.current = onToggleAllDoors;
  onConstrainedDoorsChangeRef.current = onConstrainedDoorsChange;

  const effectiveFullHeight = vrMode ? true : fullHeight;
  wallViewRef.current = vrMode ? 'all' : wallView;
  locksRef.current = locks;
  selectedIdRef.current = selectedId;
  selectRef.current = onSelectShape;
  selectWallRef.current = onSelectWall;
  moveRef.current = onMoveShape;
  changeEyeHeightRef.current = onChangeEyeHeight;
  shapesRef.current = shapes;
  fullHeightRef.current = effectiveFullHeight;
  shadowsRef.current = shadows;
  vrModeRef.current = vrMode;
  eyeHeightRef.current = eyeHeight;
  wallCollisionRef.current = wallCollision;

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
    renderer.shadowMap.enabled = shadowsRef.current;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = shadowsRef.current;
    root.appendChild(canvas);

    const scene = new THREE.Scene();
    const studioEnv = createStudioEnvironment(renderer);
    scene.environment = studioEnv.texture;
    const camera = new THREE.PerspectiveCamera(ORBIT_FOV, 1, 0.1, 200);
    const controls = new OrbitControls(camera, canvas);
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.screenSpacePanning = true;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShadowMaterial({ opacity: 0.24 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.152;
    ground.receiveShadow = true;
    ground.userData.aoIgnore = true;

    const hemi = new THREE.HemisphereLight(0xf6f8ff, 0xeadbcc, 1.35);
    const sun = new THREE.DirectionalLight(0xfff5e4, 1.9);
    sun.shadow.mapSize.set(2048, 2048);
    const fill = new THREE.DirectionalLight(0xdce8f8, 0.45);
    applyLightingProfile(scene, hemi, sun, fill, ground, shadowsRef.current);
    scene.add(ground, hemi, sun, fill);

    let baseDistance = 12;
    let drawRafId = 0;
    const vrRaycaster = new THREE.Raycaster();
    const vrCenterNdc = new THREE.Vector2(0, 0);
    const handle: SceneHandle = {
      scene,
      canvas,
      renderer,
      camera,
      controls,
      hemi,
      sun,
      fill,
      ground,
      shadowPipeline: null,
      shadowPipelineFailed: false,
      shadowMapSizeApplied: 2048,
      model: null,
      walls: [],
      pickables: [],
      vrOccluders: [],
      florencaRoots: new Map(),
      openingRoots: new Map(),
      vrDoorMeshes: new Map(),
      modelMatrixDirty: true,
      modelOffset: { cx: 0, cy: 0 },
      ensureShadowPipeline() {
        const enabled = shadowsRef.current;
        renderer.shadowMap.enabled = enabled;
        applyLightingProfile(scene, hemi, sun, fill, ground, enabled);
        if (!enabled) {
          if (handle.shadowPipeline) {
            handle.shadowPipeline.dispose();
            handle.shadowPipeline = null;
          }
          return;
        }
        const targetSize = getShadowMapResolution(renderer);
        if (handle.shadowMapSizeApplied !== targetSize) {
          sun.shadow.mapSize.set(targetSize, targetSize);
          sun.shadow.map?.dispose();
          sun.shadow.map = null;
          handle.shadowMapSizeApplied = targetSize;
        }
        renderer.shadowMap.needsUpdate = true;
        if (!handle.shadowPipeline && !handle.shadowPipelineFailed && root.clientWidth > 0 && root.clientHeight > 0) {
          try {
            handle.shadowPipeline = createRealisticShadowPipeline(
              renderer, scene, camera, root.clientWidth, root.clientHeight,
            );
          } catch (err) {
            handle.shadowPipelineFailed = true;
            console.warn('Falha ao iniciar oclusão de ambiente GTAO; mantendo shadow map direto.', err);
          }
        }
      },
      updateVrDoorTarget() {
        let next: VrDoorTarget | null = null;
        if (vrModeRef.current && handle.vrDoorMeshes.size > 0) {
          camera.updateMatrixWorld();
          if (handle.modelMatrixDirty) {
            handle.model?.updateMatrixWorld(true);
            handle.modelMatrixDirty = false;
          }
          vrRaycaster.setFromCamera(vrCenterNdc, camera);
          const visibleOccluders = handle.vrOccluders.filter(isHierarchyVisible);
          const hit = vrRaycaster.intersectObjects(visibleOccluders, false)[0];
          if (hit && hit.distance <= VR_INTERACT_DISTANCE) {
            const matched = handle.vrDoorMeshes.get(hit.object);
            if (matched) next = { ...matched, distance: hit.distance };
          }
        }
        const prev = vrDoorTargetRef.current;
        if (prev?.id !== next?.id || prev?.label !== next?.label || prev?.kind !== next?.kind) {
          vrDoorTargetRef.current = next;
          setVrDoorTarget(next);
        }
      },
      syncVrCamera() {
        const st = vrStateRef.current;
        camera.rotation.order = 'YXZ';
        camera.position.set(
          st.x - handle.modelOffset.cx,
          eyeHeightRef.current,
          st.y - handle.modelOffset.cy,
        );
        camera.rotation.set(st.pitch, st.yaw, 0);
        handle.updateVrDoorTarget();
      },
      teleportVr(roomId) {
        const spawn = computeVrSpawn(shapesRef.current, roomId);
        vrStateRef.current.x = spawn.x;
        vrStateRef.current.y = spawn.y;
        vrStateRef.current.yaw = spawn.yaw;
        vrStateRef.current.pitch = 0;
        handle.syncVrCamera();
        handle.draw();
      },
      requestPointerLock() {
        try {
          const maybePromise = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Alguns navegadores/iframes bloqueiam Pointer Lock; o arraste com o mouse segue funcionando.
        }
      },
      fit(nextShapes, nextFullHeight) {
        const { w, d } = bounds(nextShapes);
        const height = nextFullHeight ? HEIGHT : 1.05;
        const radius = Math.max(3, Math.hypot(w, d, height));
        const aspect = root.clientWidth / Math.max(1, root.clientHeight);
        camera.aspect = aspect;
        camera.far = radius * 16;
        const boundRadius = Math.max(1.8, Math.hypot(w, d, height) / 2);
        const vFov = THREE.MathUtils.degToRad(ORBIT_FOV);
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
        baseDistance = (boundRadius / Math.sin(Math.min(vFov, hFov) / 2)) * 0.92;
        controls.minDistance = Math.max(1.2, boundRadius * 0.45);
        controls.maxDistance = boundRadius * 8;
        if (vrModeRef.current) {
          camera.fov = VR_FOV;
          camera.near = 0.05;
          camera.updateProjectionMatrix();
          handle.syncVrCamera();
          handle.draw();
          return;
        }
        camera.fov = ORBIT_FOV;
        camera.near = 0.1;
        camera.rotation.order = 'XYZ';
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
          const next = vrModeRef.current ? true : isWallVisible(view, wall.inward, toCamera);
          if (wall.object.visible !== next) {
            wall.object.visible = next;
            changed = true;
          }
        }
        if (changed && shadowsRef.current) renderer.shadowMap.needsUpdate = true;
        if (shadowsRef.current && handle.shadowPipeline) {
          handle.shadowPipeline.render();
        } else {
          renderer.render(scene, camera);
        }
        if (!vrModeRef.current) {
          const distance = Math.max(0.01, camera.position.distanceTo(controls.target));
          setZoom(clamp(baseDistance / distance, 0.2, 8));
        }
      },
      scheduleDraw() {
        if (drawRafId) return;
        drawRafId = requestAnimationFrame(() => {
          drawRafId = 0;
          if (vrModeRef.current) handle.syncVrCamera();
          handle.draw();
        });
      },
      zoom(by) {
        if (vrModeRef.current) return;
        const offset = camera.position.clone().sub(controls.target);
        const nextDistance = clamp(offset.length() / by, controls.minDistance, controls.maxDistance);
        offset.setLength(nextDistance);
        camera.position.copy(controls.target).add(offset);
        controls.update();
        handle.scheduleDraw();
      },
    };
    handleRef.current = handle;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();
    let down: { x: number; y: number; button: number } | null = null;
    let dragging: DragState | null = null;
    let vrDragLook: VrDragLook | null = null;

    function setPointerFromEvent(e: PointerEvent) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      return true;
    }

    function projectToModelXZ(e: PointerEvent, yPlane = 0) {
      if (!setPointerFromEvent(e)) return null;
      dragPlane.constant = -yPlane;
      if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return null;
      return {
        x: hitPoint.x + handle.modelOffset.cx,
        y: hitPoint.z + handle.modelOffset.cy,
      };
    }

    function onPointerDown(e: PointerEvent) {
      if (vrModeRef.current) {
        if (document.pointerLockElement === canvas || e.button !== 0) return;
        vrDragLook = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          moved: false,
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }

      down = { x: e.clientX, y: e.clientY, button: e.button };
      if (e.button !== 0 || !setPointerFromEvent(e)) return;
      const visiblePickables = handle.pickables.filter(isHierarchyVisible);
      const hit = raycaster.intersectObjects(visiblePickables, false)[0];
      if (!hit) return;
      const surface = hit.object.userData.surface as PickableSurface | undefined;
      if (!surface) return;

      if (surface.kind === 'item') {
        dragPlane.constant = 0;
        const planPt = raycaster.ray.intersectPlane(dragPlane, hitPoint)
          ? { x: hitPoint.x + handle.modelOffset.cx, y: hitPoint.z + handle.modelOffset.cy }
          : null;
        if (!planPt) return;
        const item = shapesRef.current.find((s): s is Item => s.type === 'item' && s.id === surface.itemId);
        const group = hit.object.userData.itemGroup as THREE.Group | undefined;
        if (item && group && !isShapeLocked(item, locksRef.current)) {
          dragging = {
            kind: 'item',
            pointerId: e.pointerId,
            startClient: { x: e.clientX, y: e.clientY },
            moved: false,
            offset: { x: item.x - planPt.x, y: item.y - planPt.y },
            initialPos: group.position.clone(),
            initialRotY: group.rotation.y,
            item,
            group,
            lastShape: item,
          };
          controls.enabled = false;
          canvas.setPointerCapture(e.pointerId);
        }
        return;
      }

      if (surface.kind === 'opening') {
        const opening = shapesRef.current.find((s): s is Opening => s.type === 'opening' && s.id === surface.openingId);
        const group = hit.object.userData.openingGroup as THREE.Group | undefined;
        if (opening && group && !isShapeLocked(opening, locksRef.current)) {
          const defaults = openingDefaults(opening.kind, opening.variant);
          const sill = opening.kind === 'door' ? 0 : (opening.sill ?? defaults.sill ?? 0);
          const openingH = opening.h ?? defaults.h;
          dragging = {
            kind: 'opening',
            pointerId: e.pointerId,
            startClient: { x: e.clientX, y: e.clientY },
            moved: false,
            planeY: sill + openingH / 2,
            initialPos: group.position.clone(),
            initialRotY: group.rotation.y,
            opening,
            group,
            lastShape: opening,
          };
          controls.enabled = false;
          canvas.setPointerCapture(e.pointerId);
        }
        return;
      }

      // Pisos/ambientes são fixos no 3D: clique apenas seleciona (para trocar nome/material), preservando a câmera ao arrastar.
    }

    function onPointerMove(e: PointerEvent) {
      if (vrModeRef.current) {
        if (!vrDragLook || e.pointerId !== vrDragLook.pointerId) return;
        const dx = e.clientX - vrDragLook.lastX;
        const dy = e.clientY - vrDragLook.lastY;
        vrDragLook.lastX = e.clientX;
        vrDragLook.lastY = e.clientY;
        if (Math.hypot(e.clientX - vrDragLook.startX, e.clientY - vrDragLook.startY) >= 4) {
          vrDragLook.moved = true;
        }
        if (vrDragLook.moved) {
          const next = applyVrLook(vrStateRef.current.yaw, vrStateRef.current.pitch, dx, dy);
          vrStateRef.current.yaw = next.yaw;
          vrStateRef.current.pitch = next.pitch;
          handle.scheduleDraw();
        }
        return;
      }

      if (!dragging || e.pointerId !== dragging.pointerId) return;
      if (Math.hypot(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y) >= 5) {
        dragging.moved = true;
      }
      if (!dragging.moved) return;

      if (dragging.kind === 'opening') {
        const planPt = projectToModelXZ(e, dragging.planeY);
        if (!planPt) return;
        const lines = edges(shapesRef.current);
        const attached = attach(lines, planPt, dragging.opening, 0.9);
        if (!attached) return;
        const line = lines.find(l => l.host === attached.host && l.side === attached.side);
        if (!line) return;
        const pos = along(line, attached.offset);
        dragging.lastShape = attached;
        dragging.group.position.set(pos.x, 0, pos.y);
        dragging.group.rotation.y = -line.angle;
        handle.modelMatrixDirty = true;
        handle.scheduleDraw();
        return;
      }

      const planPt = projectToModelXZ(e, 0);
      if (!planPt) return;

      const raw: Item = {
        ...dragging.item,
        x: planPt.x + dragging.offset.x,
        y: planPt.y + dragging.offset.y,
      };
      const snapped = snapItemPosition(shapesRef.current, raw, dragging.item.snap ?? DEFAULT_ITEM_SNAP);
      dragging.lastShape = { ...dragging.item, x: snapped.x, y: snapped.y };
      dragging.group.position.set(snapped.x, 0, snapped.y);
      handle.modelMatrixDirty = true;
      handle.scheduleDraw();
    }

    function cancelDrag() {
      if (vrDragLook) {
        if (canvas.hasPointerCapture(vrDragLook.pointerId)) canvas.releasePointerCapture(vrDragLook.pointerId);
        vrDragLook = null;
      }
      if (!dragging) return;
      if (canvas.hasPointerCapture(dragging.pointerId)) canvas.releasePointerCapture(dragging.pointerId);
      dragging = null;
      controls.enabled = !vrModeRef.current;
    }

    function onPointerUp(e: PointerEvent) {
      if (vrModeRef.current) {
        if (vrDragLook && e.pointerId === vrDragLook.pointerId) {
          const wasClick = !vrDragLook.moved;
          if (canvas.hasPointerCapture(vrDragLook.pointerId)) canvas.releasePointerCapture(vrDragLook.pointerId);
          vrDragLook = null;
          if (wasClick) handle.requestPointerLock();
        }
        return;
      }

      if (dragging && e.pointerId === dragging.pointerId) {
        const finished = dragging;
        cancelDrag();
        down = null;
        if (finished.moved) {
          const accepted = moveRef.current(finished.lastShape);
          if (accepted === false) {
            finished.group.position.copy(finished.initialPos);
            finished.group.rotation.y = finished.initialRotY;
            handle.draw();
          }
          return;
        }
        selectRef.current(finished.kind === 'item' ? finished.item.id : finished.opening.id);
        return;
      }

      if (!down || down.button !== 0 || e.button !== 0) {
        down = null;
        return;
      }
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved >= 5 || !setPointerFromEvent(e)) return;
      const visiblePickables = handle.pickables.filter(isHierarchyVisible);
      const hit = raycaster.intersectObjects(visiblePickables, false)[0];
      if (!hit) {
        selectRef.current(undefined);
        return;
      }
      const surface = hit.object.userData.surface as PickableSurface | undefined;
      if (!surface) {
        selectRef.current(undefined);
        return;
      }
      if (surface.kind === 'wall') {
        const nz = hit.face?.normal.z ?? 1;
        const target = nz < -0.5
          ? (surface.negTarget ?? surface.posTarget)
          : (surface.posTarget ?? surface.negTarget);
        if (target) {
          if (selectWallRef.current) selectWallRef.current(target);
          else selectRef.current(target.shapeId);
        }
        return;
      }
      selectRef.current(
        surface.kind === 'item'
          ? surface.itemId
          : surface.kind === 'opening'
            ? surface.openingId
            : surface.roomId,
      );
    }

    function onMouseMoveLocked(e: MouseEvent) {
      if (!vrModeRef.current || document.pointerLockElement !== canvas) return;
      const next = applyVrLook(vrStateRef.current.yaw, vrStateRef.current.pitch, e.movementX, e.movementY);
      vrStateRef.current.yaw = next.yaw;
      vrStateRef.current.pitch = next.pitch;
      handle.scheduleDraw();
    }

    function onPointerLockChange() {
      const locked = document.pointerLockElement === canvas;
      setPointerLocked(locked);
      if (!locked) {
        vrStateRef.current.keys = {
          forward: false, backward: false, left: false, right: false, sprint: false,
        };
      }
    }

    let initialized = false;
    function resize() {
      if (!root.clientWidth || !root.clientHeight) return;
      renderer.setSize(root.clientWidth, root.clientHeight);
      if (handle.shadowPipeline) {
        handle.shadowPipeline.setSize(root.clientWidth, root.clientHeight);
      } else if (shadowsRef.current) {
        handle.ensureShadowPipeline();
      }
      if (!initialized) {
        initialized = true;
        handle.fit(shapesRef.current, fullHeightRef.current);
      } else {
        camera.aspect = root.clientWidth / Math.max(1, root.clientHeight);
        camera.updateProjectionMatrix();
        handle.draw();
      }
    }

    function onDoubleClick(e: MouseEvent) {
      if (vrModeRef.current) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(handle.pickables.filter(isHierarchyVisible), false)[0];
      const surface = hit?.object.userData.surface as PickableSurface | undefined;
      if (surface?.kind === 'item' && handle.florencaRoots.has(surface.itemId)) {
        onToggleDoorsRef.current?.(surface.itemId);
      } else if (surface?.kind === 'opening' && handle.openingRoots.has(surface.openingId)) {
        onToggleDoorsRef.current?.(surface.openingId);
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', cancelDrag);
    canvas.addEventListener('dblclick', onDoubleClick);
    document.addEventListener('mousemove', onMouseMoveLocked);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    controls.addEventListener('change', handle.scheduleDraw);
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();

    return () => {
      if (drawRafId) cancelAnimationFrame(drawRafId);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', cancelDrag);
      canvas.removeEventListener('dblclick', onDoubleClick);
      document.removeEventListener('mousemove', onMouseMoveLocked);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      controls.removeEventListener('change', handle.scheduleDraw);
      controls.dispose();
      handle.shadowPipeline?.dispose();
      handle.shadowPipeline = null;
      handleRef.current = null;
      scene.environment = null;
      studioEnv.dispose();
      disposeObject(scene);
      disposeFlorencaFinishes();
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
    const height = effectiveFullHeight ? HEIGHT : 1.05;
    const radius = Math.max(3, Math.hypot(w, d, height));
    const sunFrustum = computeSunShadowFrustum(w, d, height);
    handle.ground.scale.set(radius * 5, radius * 5, 1);
    handle.sun.position.set(...sunFrustum.position);
    Object.assign(handle.sun.shadow.camera, {
      left: -sunFrustum.extent,
      right: sunFrustum.extent,
      top: sunFrustum.extent,
      bottom: -sunFrustum.extent,
      near: sunFrustum.near,
      far: sunFrustum.far,
    });
    handle.sun.shadow.camera.updateProjectionMatrix();
    handle.fill.position.set(radius * 0.8, radius * 0.9, -radius * 0.6);

    const built = buildModel(
      shapes,
      effectiveFullHeight,
      showItems,
      vrMode ? undefined : selectedSurface,
      vrMode ? undefined : selectedId,
      vrMode ? undefined : selectedWallTarget,
    );
    handle.model = built.model;
    handle.walls = built.walls;
    handle.pickables = built.pickables;
    handle.vrOccluders = built.pickables.filter(isVrRayOccluder);
    handle.florencaRoots = built.florencaRoots;
    handle.openingRoots = built.openingRoots;
    handle.vrDoorMeshes = indexVrDoorMeshes(shapes, built.florencaRoots, built.openingRoots);
    handle.modelMatrixDirty = true;
    handle.modelOffset = built.offset;
    handle.shadowPipeline?.invalidateScene();
    onConstrainedDoorsChangeRef.current?.(built.constrainedDoors);
    for (const id of Array.from(doorMotionRef.current.keys())) {
      if (!built.florencaRoots.has(id) && !built.openingRoots.has(id)) {
        doorMotionRef.current.delete(id);
      }
    }
    for (const [itemId, root] of built.florencaRoots) {
      const target = (allDoorsOpenRef.current || openDoorIdsRef.current[itemId]) ? 1 : 0;
      const current = doorMotionRef.current.get(itemId) ?? { value: target, velocity: 0 };
      doorMotionRef.current.set(itemId, current);
      setFlorencaOpenFactor(root, current.value);
    }
    for (const [openingId, root] of built.openingRoots) {
      const target = (allDoorsOpenRef.current || openDoorIdsRef.current[openingId]) ? 1 : 0;
      const current = doorMotionRef.current.get(openingId) ?? { value: target, velocity: 0 };
      doorMotionRef.current.set(openingId, current);
      setOpeningOpenFactor(root, current.value);
    }
    collidersRef.current = buildVrWallColliders(shapes);
    handle.scene.add(built.model);
    if (vrModeRef.current) handle.syncVrCamera();
    if (shadowsRef.current) handle.renderer.shadowMap.needsUpdate = true;
    handle.draw();

    let cancelled = false;
    for (const binding of built.externalBindings) {
      void loadExternalModelTemplate(binding.modelId).then(template => {
        if (cancelled || !template || handleRef.current !== handle || handle.model !== built.model) return;
        binding.holder.remove(binding.fallback);
        handle.pickables = handle.pickables.filter(mesh => mesh.userData.itemGroup !== binding.holder);
        disposeObject(binding.fallback);
        const instance = instantiateExternalModel(template, binding.item);
        instance.traverse(node => {
          if (node instanceof THREE.Mesh) {
            node.userData.surface = { kind: 'item', itemId: binding.item.id } satisfies PickableSurface;
            node.userData.itemGroup = binding.holder;
            handle.pickables.push(node);
          }
        });
        binding.holder.add(instance);
        handle.vrOccluders = handle.pickables.filter(isVrRayOccluder);
        handle.modelMatrixDirty = true;
        handle.shadowPipeline?.invalidateScene();
        // Recalcula limites anti-colisão usando a geometria GLB real carregada.
        const updatedConstrained = resolveSceneDoorLimits({
          model: built.model,
          florencaRoots: built.florencaRoots,
          openingRoots: built.openingRoots,
          wallGroups: built.walls.map(w => w.object),
        });
        onConstrainedDoorsChangeRef.current?.(updatedConstrained);
        for (const [itemId, root] of built.florencaRoots) {
          setFlorencaOpenFactor(root, doorMotionRef.current.get(itemId)?.value ?? 0);
        }
        for (const [openingId, root] of built.openingRoots) {
          setOpeningOpenFactor(root, doorMotionRef.current.get(openingId)?.value ?? 0);
        }
        if (shadowsRef.current) handle.renderer.shadowMap.needsUpdate = true;
        handle.draw();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [shapes, effectiveFullHeight, showItems, selectedSurface, selectedId, selectedWallTarget, vrMode]);

  // Transição entre modo orbital e modo Realidade Virtual (FPS) + loop de caminhada WASD.
  useEffect(() => {
    const handle = handleRef.current;
    if (!handle) return;

    if (!vrMode) {
      if (document.pointerLockElement === handle.canvas) document.exitPointerLock?.();
      setPointerLocked(false);
      vrDoorTargetRef.current = null;
      setVrDoorTarget(null);
      vrStateRef.current.keys = {
        forward: false, backward: false, left: false, right: false, sprint: false,
      };
      handle.camera.fov = ORBIT_FOV;
      handle.camera.near = 0.1;
      handle.camera.rotation.order = 'XYZ';
      if (vrStateRef.current.savedOrbit) {
        handle.camera.position.copy(vrStateRef.current.savedOrbit.pos);
        handle.controls.target.copy(vrStateRef.current.savedOrbit.target);
        vrStateRef.current.savedOrbit = null;
      }
      handle.camera.updateProjectionMatrix();
      handle.controls.enabled = true;
      handle.controls.update();
      handle.draw();
      return;
    }

    vrStateRef.current.savedOrbit = {
      pos: handle.camera.position.clone(),
      target: handle.controls.target.clone(),
    };
    handle.controls.enabled = false;
    handle.camera.fov = VR_FOV;
    handle.camera.near = 0.05;
    handle.camera.updateProjectionMatrix();
    handle.teleportVr();

    function updateKey(code: string, key: string, pressed: boolean) {
      const k = key.toLowerCase();
      const keys = vrStateRef.current.keys;
      if (code === 'KeyW' || code === 'ArrowUp' || k === 'w') keys.forward = pressed;
      else if (code === 'KeyS' || code === 'ArrowDown' || k === 's') keys.backward = pressed;
      else if (code === 'KeyA' || code === 'ArrowLeft' || k === 'a') keys.left = pressed;
      else if (code === 'KeyD' || code === 'ArrowRight' || k === 'd') keys.right = pressed;
      else if (code === 'ShiftLeft' || code === 'ShiftRight' || k === 'shift') keys.sprint = pressed;
      else return false;
      return true;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (isTextInput(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyQ' || e.key.toLowerCase() === 'q') {
        e.preventDefault();
        changeEyeHeightRef.current?.(clampEyeHeight(eyeHeightRef.current - 0.05));
        return;
      }
      if (e.code === 'KeyE' || e.key.toLowerCase() === 'e') {
        e.preventDefault();
        changeEyeHeightRef.current?.(clampEyeHeight(eyeHeightRef.current + 0.05));
        return;
      }
      if (e.code === 'KeyF' || e.key.toLowerCase() === 'f') {
        const target = vrDoorTargetRef.current;
        if (target && !e.repeat) {
          e.preventDefault();
          onToggleDoorsRef.current?.(target.id);
        }
        return;
      }
      if (e.code === 'KeyO' || e.key.toLowerCase() === 'o') {
        e.preventDefault();
        onToggleAllDoorsRef.current?.();
        return;
      }
      if (updateKey(e.code, e.key, true)) e.preventDefault();
    }

    function onKeyUp(e: KeyboardEvent) {
      updateKey(e.code, e.key, false);
    }

    function clearKeys() {
      vrStateRef.current.keys = {
        forward: false, backward: false, left: false, right: false, sprint: false,
      };
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);

    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const st = vrStateRef.current;
      const step = stepVrPosition(
        { x: st.x, y: st.y },
        st.yaw,
        st.keys,
        dt,
        collidersRef.current,
        wallCollisionRef.current,
      );
      if (step.moved) {
        st.x = step.x;
        st.y = step.y;
        handle.syncVrCamera();
        handle.draw();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      clearKeys();
    };
  }, [vrMode]);

  useEffect(() => {
    if (!vrMode || !handleRef.current) return;
    handleRef.current.syncVrCamera();
    handleRef.current.draw();
  }, [eyeHeight, vrMode]);

  useEffect(() => {
    if (!vrMode || !vrTeleport || !handleRef.current) return;
    handleRef.current.teleportVr(vrTeleport.roomId);
  }, [vrTeleport, vrMode]);

  useEffect(() => {
    const handle = handleRef.current;
    if (!handle || (!handle.florencaRoots.size && !handle.openingRoots.size)) return;
    cancelAnimationFrame(doorRafRef.current);
    let lastTime = performance.now();
    let lastShadowRefresh = -Infinity;

    function step(now: number) {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      let animating = false;
      let changed = false;

      function advance(id: string, root: THREE.Group, apply: (group: THREE.Group, value: number) => void) {
        const target = (allDoorsOpenRef.current || openDoorIdsRef.current[id]) ? 1 : 0;
        const current = doorMotionRef.current.get(id) ?? { value: 0, velocity: 0 };
        if (current.value === target && current.velocity === 0) return;
        const { state, settled } = stepSpringDoor(current, target, dt);
        doorMotionRef.current.set(id, state);
        if (state.value !== current.value) {
          apply(root, state.value);
          changed = true;
        }
        if (!settled) animating = true;
      }
      for (const [id, root] of handle!.florencaRoots) advance(id, root, setFlorencaOpenFactor);
      for (const [id, root] of handle!.openingRoots) advance(id, root, setOpeningOpenFactor);

      if (changed) {
        handle!.modelMatrixDirty = true;
        if (shadowsRef.current && (!animating || now - lastShadowRefresh >= DOOR_SHADOW_UPDATE_INTERVAL_MS)) {
          handle!.renderer.shadowMap.needsUpdate = true;
          lastShadowRefresh = now;
        }
        handle!.draw();
        if (vrModeRef.current) handle!.updateVrDoorTarget();
      }
      if (animating) doorRafRef.current = requestAnimationFrame(step);
    }
    doorRafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(doorRafRef.current);
  }, [openDoorIds, allDoorsOpen, shapes, effectiveFullHeight, showItems, selectedId, selectedSurface, vrMode]);

  useEffect(() => {
    handleRef.current?.draw();
  }, [wallView]);

  useEffect(() => {
    const handle = handleRef.current;
    if (!handle) return;
    handle.ensureShadowPipeline();
    handle.draw();
  }, [shadows]);

  const handleRequestLock = useCallback(() => {
    handleRef.current?.requestPointerLock();
  }, []);

  const handleResetPosition = useCallback(() => {
    handleRef.current?.teleportVr();
  }, []);

  return <>
    <div
      className={'rp-scene' + (vrMode ? ' rp-scene-vr' : '')}
      ref={container}
      role="img"
      aria-label={vrMode ? 'Passeio em Realidade Virtual (primeira pessoa)' : 'Maquete 3D interativa'}
    />
    {error ? <div className="rp-empty" role="alert">
      <strong>O navegador não conseguiu iniciar o 3D.</strong>
      Ative a aceleração gráfica em um navegador com WebGL 2. O projeto continua disponível em 2D.
    </div> : vrMode ? (
      <>
        {vrDoorTarget && (
          <div className="rp-vr-interact" role="status" aria-live="polite">
            <kbd>F</kbd>
            <span>
              {(() => {
                const isOpen = Boolean(allDoorsOpen || openDoorIds?.[vrDoorTarget.id]);
                if (vrDoorTarget.kind === 'door') return isOpen ? 'Fechar porta' : 'Abrir porta';
                return isOpen ? 'Fechar portas' : 'Abrir portas';
              })()}
            </span>
            <small>{vrDoorTarget.label}</small>
          </div>
        )}
        <VrControlsHud
          eyeHeight={eyeHeight}
          onChangeEyeHeight={h => onChangeEyeHeight?.(h)}
          pointerLocked={pointerLocked}
          wallCollision={wallCollision}
          onToggleWallCollision={() => setWallCollision(v => !v)}
          allDoorsOpen={allDoorsOpen}
          openDoorsCount={openDoorsCount}
          florencaCount={florencaCount}
          onToggleAllDoors={onToggleAllDoors}
          onRequestLock={handleRequestLock}
          onResetPosition={handleResetPosition}
          onExit={() => onExitVr?.()}
        />
      </>
    ) : (
      <ZoomBar zoom={zoom} onZoom={by => handleRef.current?.zoom(by)}
        onFit={() => handleRef.current?.fit(shapes, fullHeight)} />
    )}
  </>;
}

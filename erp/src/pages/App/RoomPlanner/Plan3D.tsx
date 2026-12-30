import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { instantiateExternalModel, loadExternalModelTemplate } from './gltfLibrary';
import { buildModel, type PickableSurface, type WallEntry } from './model';
import {
  bounds, clamp, DEFAULT_ITEM_SNAP, HEIGHT, isShapeLocked, isWallVisible, round, snap,
  snapItemPosition,
  type Item, type PlanSettings, type Room, type Shape, type SurfaceSelection, type WallView,
} from './plan';
import {
  applyVrLook, buildVrWallColliders, clampEyeHeight, computeVrSpawn, stepVrPosition,
  type VrInputState, type VrWallCollider,
} from './vrNavigation';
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
    const withMap = m as THREE.Material & { map?: THREE.Texture };
    withMap.map?.dispose();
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

type DragState =
  | {
    kind: 'item';
    pointerId: number;
    startClient: { x: number; y: number };
    moved: boolean;
    offset: { x: number; y: number };
    item: Item;
    group: THREE.Group;
    lastShape: Item;
  }
  | {
    kind: 'floor';
    pointerId: number;
    startClient: { x: number; y: number };
    moved: boolean;
    offset: { x: number; y: number };
    room: Room;
    floor: THREE.Mesh;
    lastShape: Room;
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
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  ground: THREE.Mesh;
  model: THREE.Group | null;
  walls: WallEntry[];
  pickables: THREE.Mesh[];
  modelOffset: { cx: number; cy: number };
  fit: (shapes: Shape[], fullHeight: boolean) => void;
  draw: () => void;
  zoom: (by: number) => void;
  syncVrCamera: () => void;
  teleportVr: (roomId?: string) => void;
  requestPointerLock: () => void;
};

export default function Plan3D({
  shapes, fullHeight, showItems, wallView, locks, selectedId, selectedSurface,
  vrMode = false, eyeHeight = 1.65, vrTeleport,
  onSelectShape, onMoveShape, onChangeEyeHeight, onExitVr,
}: {
  shapes: Shape[];
  fullHeight: boolean;
  showItems: boolean;
  wallView: WallView;
  locks: PlanSettings['locks'];
  selectedId?: string;
  selectedSurface?: SurfaceSelection;
  vrMode?: boolean;
  eyeHeight?: number;
  vrTeleport?: { roomId: string; seq: number };
  onSelectShape: (id?: string) => void;
  onMoveShape: (shape: Shape) => void;
  onChangeEyeHeight?: (height: number) => void;
  onExitVr?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const wallViewRef = useRef<WallView>(wallView);
  const locksRef = useRef(locks);
  const selectedIdRef = useRef(selectedId);
  const selectRef = useRef(onSelectShape);
  const moveRef = useRef(onMoveShape);
  const changeEyeHeightRef = useRef(onChangeEyeHeight);
  const shapesRef = useRef(shapes);
  const fullHeightRef = useRef(fullHeight);
  const vrModeRef = useRef(vrMode);
  const eyeHeightRef = useRef(eyeHeight);
  const wallCollisionRef = useRef(true);
  const collidersRef = useRef<VrWallCollider[]>([]);
  const vrStateRef = useRef<VrRuntime>({
    x: 0,
    y: 0,
    yaw: 0,
    pitch: 0,
    keys: { forward: false, backward: false, left: false, right: false, sprint: false },
    savedOrbit: null,
  });
  const handleRef = useRef<SceneHandle | null>(null);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [wallCollision, setWallCollision] = useState(true);

  const effectiveFullHeight = vrMode ? true : fullHeight;
  wallViewRef.current = vrMode ? 'all' : wallView;
  locksRef.current = locks;
  selectedIdRef.current = selectedId;
  selectRef.current = onSelectShape;
  moveRef.current = onMoveShape;
  changeEyeHeightRef.current = onChangeEyeHeight;
  shapesRef.current = shapes;
  fullHeightRef.current = effectiveFullHeight;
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
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    root.appendChild(canvas);

    const scene = new THREE.Scene();
    const studioEnv = createStudioEnvironment(renderer);
    scene.environment = studioEnv.texture;
    scene.environmentIntensity = 0.52;
    const camera = new THREE.PerspectiveCamera(ORBIT_FOV, 1, 0.1, 200);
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
      canvas,
      renderer,
      camera,
      controls,
      sun,
      fill,
      ground,
      model: null,
      walls: [],
      pickables: [],
      modelOffset: { cx: 0, cy: 0 },
      syncVrCamera() {
        const st = vrStateRef.current;
        camera.rotation.order = 'YXZ';
        camera.position.set(
          st.x - handle.modelOffset.cx,
          eyeHeightRef.current,
          st.y - handle.modelOffset.cy,
        );
        camera.rotation.set(st.pitch, st.yaw, 0);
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
        if (changed) renderer.shadowMap.needsUpdate = true;
        renderer.render(scene, camera);
        if (!vrModeRef.current) {
          const distance = Math.max(0.01, camera.position.distanceTo(controls.target));
          setZoom(clamp(baseDistance / distance, 0.2, 8));
        }
      },
      zoom(by) {
        if (vrModeRef.current) return;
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
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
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

    function projectToModelXZ(e: PointerEvent) {
      if (!setPointerFromEvent(e)) return null;
      if (!raycaster.ray.intersectPlane(floorPlane, hitPoint)) return null;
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
      const planPt = raycaster.ray.intersectPlane(floorPlane, hitPoint)
        ? { x: hitPoint.x + handle.modelOffset.cx, y: hitPoint.z + handle.modelOffset.cy }
        : null;
      if (!planPt) return;

      if (surface.kind === 'item') {
        const item = shapesRef.current.find((s): s is Item => s.type === 'item' && s.id === surface.itemId);
        const group = hit.object.userData.itemGroup as THREE.Group | undefined;
        if (item && group && !isShapeLocked(item, locksRef.current)) {
          dragging = {
            kind: 'item',
            pointerId: e.pointerId,
            startClient: { x: e.clientX, y: e.clientY },
            moved: false,
            offset: { x: item.x - planPt.x, y: item.y - planPt.y },
            item,
            group,
            lastShape: item,
          };
          controls.enabled = false;
          canvas.setPointerCapture(e.pointerId);
        }
        return;
      }

      // Para piso/ambiente: arrasta somente se já estiver selecionado (preserva o giro normal da câmera).
      if (surface.kind === 'floor' && selectedIdRef.current === surface.roomId) {
        const room = shapesRef.current.find((s): s is Room => s.type === 'room' && s.id === surface.roomId);
        if (room && !isShapeLocked(room, locksRef.current)) {
          dragging = {
            kind: 'floor',
            pointerId: e.pointerId,
            startClient: { x: e.clientX, y: e.clientY },
            moved: false,
            offset: { x: room.x - planPt.x, y: room.y - planPt.y },
            room,
            floor: hit.object as THREE.Mesh,
            lastShape: room,
          };
          controls.enabled = false;
          canvas.setPointerCapture(e.pointerId);
        }
      }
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
          handle.syncVrCamera();
          handle.draw();
        }
        return;
      }

      if (!dragging || e.pointerId !== dragging.pointerId) return;
      if (Math.hypot(e.clientX - dragging.startClient.x, e.clientY - dragging.startClient.y) >= 5) {
        dragging.moved = true;
      }
      if (!dragging.moved) return;
      const planPt = projectToModelXZ(e);
      if (!planPt) return;

      if (dragging.kind === 'item') {
        const raw: Item = {
          ...dragging.item,
          x: planPt.x + dragging.offset.x,
          y: planPt.y + dragging.offset.y,
        };
        const snapped = snapItemPosition(shapesRef.current, raw, dragging.item.snap ?? DEFAULT_ITEM_SNAP);
        dragging.lastShape = { ...dragging.item, x: snapped.x, y: snapped.y };
        dragging.group.position.set(snapped.x, 0, snapped.y);
        handle.draw();
        return;
      }

      const nextX = round(snap(planPt.x + dragging.offset.x));
      const nextY = round(snap(planPt.y + dragging.offset.y));
      dragging.lastShape = { ...dragging.room, x: nextX, y: nextY };
      dragging.floor.position.set(nextX + dragging.room.w / 2, -0.01, nextY + dragging.room.d / 2);
      const slab = dragging.floor.userData.slab as THREE.Mesh | undefined;
      if (slab) slab.position.set(nextX + dragging.room.w / 2, -0.085, nextY + dragging.room.d / 2);
      const outline = dragging.floor.userData.outline as THREE.LineSegments | undefined;
      if (outline) outline.position.set(nextX + dragging.room.w / 2, 0.008, nextY + dragging.room.d / 2);
      handle.draw();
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
          moveRef.current(finished.lastShape);
          return;
        }
        selectRef.current(finished.kind === 'item' ? finished.item.id : finished.room.id);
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
      selectRef.current(surface.kind === 'item' ? surface.itemId : surface.roomId);
    }

    function onMouseMoveLocked(e: MouseEvent) {
      if (!vrModeRef.current || document.pointerLockElement !== canvas) return;
      const next = applyVrLook(vrStateRef.current.yaw, vrStateRef.current.pitch, e.movementX, e.movementY);
      vrStateRef.current.yaw = next.yaw;
      vrStateRef.current.pitch = next.pitch;
      handle.syncVrCamera();
      handle.draw();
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
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', cancelDrag);
    document.addEventListener('mousemove', onMouseMoveLocked);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    controls.addEventListener('change', handle.draw);
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();

    return () => {
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', cancelDrag);
      document.removeEventListener('mousemove', onMouseMoveLocked);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      controls.removeEventListener('change', handle.draw);
      controls.dispose();
      handleRef.current = null;
      scene.environment = null;
      studioEnv.dispose();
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
    const height = effectiveFullHeight ? HEIGHT : 1.05;
    const radius = Math.max(3, Math.hypot(w, d, height));
    handle.ground.scale.set(radius * 5, radius * 5, 1);
    handle.sun.position.set(-radius * 0.65, radius * 1.45, radius * 0.88);
    const extent = radius * 0.72;
    Object.assign(handle.sun.shadow.camera, {
      left: -extent, right: extent, top: extent, bottom: -extent, near: 0.1, far: radius * 4,
    });
    handle.sun.shadow.camera.updateProjectionMatrix();
    handle.fill.position.set(radius * 0.8, radius * 0.9, -radius * 0.6);

    const built = buildModel(
      shapes,
      effectiveFullHeight,
      showItems,
      vrMode ? undefined : selectedSurface,
      vrMode ? undefined : selectedId,
    );
    handle.model = built.model;
    handle.walls = built.walls;
    handle.pickables = built.pickables;
    handle.modelOffset = built.offset;
    collidersRef.current = buildVrWallColliders(shapes);
    handle.scene.add(built.model);
    if (vrModeRef.current) handle.syncVrCamera();
    handle.renderer.shadowMap.needsUpdate = true;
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
        handle.renderer.shadowMap.needsUpdate = true;
        handle.draw();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [shapes, effectiveFullHeight, showItems, selectedSurface, selectedId, vrMode]);

  // Transição entre modo orbital e modo Realidade Virtual (FPS) + loop de caminhada WASD.
  useEffect(() => {
    const handle = handleRef.current;
    if (!handle) return;

    if (!vrMode) {
      if (document.pointerLockElement === handle.canvas) document.exitPointerLock?.();
      setPointerLocked(false);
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
    function tick(now: number) {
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
    }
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
    handleRef.current?.draw();
  }, [wallView]);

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
      Ative a aceleração gráfica em um navegador com WebGL 2. A planta continua disponível em 2D.
    </div> : vrMode ? (
      <VrControlsHud
        eyeHeight={eyeHeight}
        onChangeEyeHeight={h => onChangeEyeHeight?.(h)}
        pointerLocked={pointerLocked}
        wallCollision={wallCollision}
        onToggleWallCollision={() => setWallCollision(v => !v)}
        onRequestLock={handleRequestLock}
        onResetPosition={handleResetPosition}
        onExit={() => onExitVr?.()}
      />
    ) : (
      <ZoomBar zoom={zoom} onZoom={by => handleRef.current?.zoom(by)}
        onFit={() => handleRef.current?.fit(shapes, fullHeight)} />
    )}
  </>;
}

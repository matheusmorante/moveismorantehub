import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildModel } from './model';
import { bounds, clamp, HEIGHT, type Shape } from './plan';
import ZoomBar from './ZoomBar';

export default function Plan3D({ shapes, fullHeight, showItems }: {
  shapes: Shape[]; fullHeight: boolean; showItems: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const navigation = useRef<{ fit: () => void; zoom: (by: number) => void }>();
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState(false);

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
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    root.appendChild(canvas);
    const scene = new THREE.Scene();
    const model = buildModel(shapes, fullHeight, showItems);
    scene.add(model);
    const { w, d } = bounds(shapes);
    const radius = Math.max(4, Math.hypot(w, d));
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, radius * 10);
    const controls = new OrbitControls(camera, canvas);
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minZoom = 0.25;
    controls.maxZoom = 8;
    controls.screenSpacePanning = true;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(radius * 5, radius * 5),
      new THREE.ShadowMaterial({ opacity: 0.16 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.156;
    ground.receiveShadow = true;
    scene.add(ground, new THREE.HemisphereLight(0xf5f7ff, 0xffebdb, 1.85));
    const sun = new THREE.DirectionalLight(0xfff4de, 2.35);
    sun.position.set(-radius * 0.56, radius * 1.55, radius * 0.72);
    sun.castShadow = true;
    const extent = radius * 0.67;
    Object.assign(sun.shadow.camera, {
      left: -extent, right: extent, top: extent, bottom: -extent, near: 0.1, far: radius * 4,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.012;
    sun.shadow.bias = -0.00015;
    scene.add(sun);

    function draw() {
      renderer.render(scene, camera);
      setZoom(camera.zoom);
    }
    function fit() {
      const aspect = root.clientWidth / Math.max(1, root.clientHeight);
      const height = fullHeight ? HEIGHT : 1.05;
      const wide = 0.94 * w + 0.35 * d + 0.55;
      const deep = 0.82 * (0.94 * d + 0.35 * w) + height * 0.61 + 0.6;
      const half = Math.max(3, deep, wide / Math.max(0.1, aspect)) * 0.55;
      camera.left = -half * aspect;
      camera.right = half * aspect;
      camera.top = half;
      camera.bottom = -half;
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.target.set(0, height / 2, 0);
      camera.position.set(radius * 0.7, radius * 2.65 + height / 2, radius * 1.88);
      controls.update();
      draw();
    }
    function resize() {
      if (!root.clientWidth || !root.clientHeight) return;
      renderer.setSize(root.clientWidth, root.clientHeight);
      fit();
    }
    navigation.current = { fit, zoom: by => {
      camera.zoom = clamp(camera.zoom * by, controls.minZoom, controls.maxZoom);
      camera.updateProjectionMatrix();
      draw();
    } };
    resize();
    controls.addEventListener('change', draw);
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    return () => {
      observer.disconnect();
      controls.removeEventListener('change', draw);
      controls.dispose();
      navigation.current = undefined;
      scene.traverse(node => {
        if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) {
          node.geometry.dispose();
          node.material.dispose();
        }
      });
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, [shapes, fullHeight, showItems]);

  return <>
    <div className="rp-scene" ref={container} role="img" aria-label="Maquete 3D interativa" />
    {error ? <div className="rp-empty" role="alert">
      <strong>O navegador não conseguiu iniciar o 3D.</strong>
      Ative a aceleração gráfica em um navegador com WebGL 2. A planta continua disponível em 2D.
    </div> : <ZoomBar zoom={zoom} onZoom={by => navigation.current?.zoom(by)} onFit={() => navigation.current?.fit()} />}
  </>;
}

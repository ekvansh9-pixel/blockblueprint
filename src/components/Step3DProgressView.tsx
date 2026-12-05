import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { BlueprintResult } from '../lib/imageProcessor';
import { stepToImageRow } from '../lib/buildSteps';

export interface Step3DProgressViewProps {
  blueprint: BlueprintResult;
  currentStep: number;
  thickness: number;
  activeZLayer: number;
  completedGridSet: Set<number>;
  showFutureGhost: boolean;
}

export default function Step3DProgressView({
  blueprint,
  currentStep,
  thickness,
  activeZLayer,
  completedGridSet,
  showFutureGhost,
}: Step3DProgressViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const builtMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ghostMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const rowHighlightRef = useRef<THREE.LineSegments | null>(null);
  const boxGeoRef = useRef<THREE.BoxGeometry | null>(null);
  const builtMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const ghostMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const prevDimKeyRef = useRef<string>('');
  const renderDirtyRef = useRef<boolean>(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) {
      setWebglError('WebGL is unavailable in this browser.');
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglError('Could not initialize 3D step preview.');
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 420, container.clientHeight || 320);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', 'Synchronized 3D wall construction progress');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#111412');

    const camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || 420) / (container.clientHeight || 320),
      0.1,
      2000
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = true;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    const ambient = new THREE.AmbientLight('#ffffff', 0.9);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight('#fffdf8', 1.25);
    dir.position.set(50, 90, 70);
    scene.add(dir);

    const gridSpan = Math.max(32, Math.ceil(Math.max(blueprint.width, thickness) / 16) * 16 + 16);
    const grid = new THREE.GridHelper(gridSpan, gridSpan, '#3b873e', '#262d29');
    grid.position.y = 0.002;
    scene.add(grid);

    const boxGeo = new THREE.BoxGeometry(0.96, 0.96, 0.96);
    const builtMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.04 });
    const ghostMat = new THREE.MeshBasicMaterial({
      color: '#5c6660',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });

    // Current row highlight frame
    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(blueprint.width + 0.15, 1.08, thickness + 0.15));
    const hlMat = new THREE.LineBasicMaterial({ color: '#4CAF50' });
    const hlMesh = new THREE.LineSegments(hlGeo, hlMat);
    scene.add(hlMesh);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;
    boxGeoRef.current = boxGeo;
    builtMatRef.current = builtMat;
    ghostMatRef.current = ghostMat;
    rowHighlightRef.current = hlMesh;

    const ro = new ResizeObserver(() => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 320;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
      renderDirtyRef.current = true;
    });
    ro.observe(container);

    const onControlsChange = () => {
      renderDirtyRef.current = true;
    };
    controls.addEventListener('change', onControlsChange);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const changed = controls.update();
      if (changed || renderDirtyRef.current) {
        renderDirtyRef.current = false;
        renderer.render(scene, camera);
      }
    };
    animate();

    return () => {
      controls.removeEventListener('change', onControlsChange);
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      if (builtMeshRef.current) {
        scene.remove(builtMeshRef.current);
        builtMeshRef.current.dispose();
      }
      if (ghostMeshRef.current) {
        scene.remove(ghostMeshRef.current);
        ghostMeshRef.current.dispose();
      }
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      hlGeo.dispose();
      hlMat.dispose();
      boxGeo.dispose();
      builtMat.dispose();
      ghostMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update visible built vs future ghost instances whenever currentStep or progress changes
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const boxGeo = boxGeoRef.current;
    const builtMat = builtMatRef.current;
    const ghostMat = ghostMatRef.current;
    const hlMesh = rowHighlightRef.current;
    if (!scene || !camera || !controls || !boxGeo || !builtMat || !ghostMat || !hlMesh) return;

    const { width, height, grid } = blueprint;
    const currentImageRow = stepToImageRow(currentStep, height);

    if (builtMeshRef.current) {
      scene.remove(builtMeshRef.current);
      builtMeshRef.current.dispose();
      builtMeshRef.current = null;
    }
    if (ghostMeshRef.current) {
      scene.remove(ghostMeshRef.current);
      ghostMeshRef.current.dispose();
      ghostMeshRef.current = null;
    }

    const builtItems: { x: number; y: number; z: number; hex: string }[] = [];
    const ghostItems: { x: number; y: number; z: number }[] = [];

    for (let gy = 0; gy < height; gy++) {
      const y = height - 1 - gy; // bottom-up
      const stepNum = height - gy;
      for (let x = 0; x < width; x++) {
        const idx = gy * width + x;
        const block = grid[idx];
        if (!block) continue;

        for (let z = 0; z < thickness; z++) {
          const isBuiltOrCurrent =
            stepNum < currentStep ||
            stepNum === currentStep ||
            completedGridSet.has(idx);

          if (isBuiltOrCurrent && (thickness === 1 || z + 1 <= activeZLayer)) {
            builtItems.push({ x, y, z, hex: block.hex });
          } else if (showFutureGhost) {
            ghostItems.push({ x, y, z });
          }
        }
      }
    }

    const offsetX = width / 2 - 0.5;
    const offsetZ = thickness / 2 - 0.5;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (builtItems.length > 0) {
      const mesh = new THREE.InstancedMesh(boxGeo, builtMat, builtItems.length);
      for (let i = 0; i < builtItems.length; i++) {
        const item = builtItems[i];
        dummy.position.set(item.x - offsetX, item.y + 0.5, item.z - offsetZ);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, color.set(item.hex));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh);
      builtMeshRef.current = mesh;
    }

    if (ghostItems.length > 0) {
      const gMesh = new THREE.InstancedMesh(boxGeo, ghostMat, ghostItems.length);
      for (let i = 0; i < ghostItems.length; i++) {
        const item = ghostItems[i];
        dummy.position.set(item.x - offsetX, item.y + 0.5, item.z - offsetZ);
        dummy.updateMatrix();
        gMesh.setMatrixAt(i, dummy.matrix);
      }
      gMesh.instanceMatrix.needsUpdate = true;
      scene.add(gMesh);
      ghostMeshRef.current = gMesh;
    }

    // Position row highlight frame around current row
    const currentY = height - 1 - currentImageRow;
    hlMesh.geometry.dispose();
    hlMesh.geometry = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(width + 0.16, 1.08, thickness + 0.16)
    );
    hlMesh.position.set(0, currentY + 0.5, 0);

    // Frame camera on dimension change
    const dimKey = `${width}x${height}x${thickness}`;
    if (prevDimKeyRef.current !== dimKey) {
      prevDimKeyRef.current = dimKey;
      const maxSpan = Math.max(width, height, thickness, 8);
      const dist = maxSpan * 1.45;
      controls.target.set(0, height / 2, 0);
      camera.position.set(dist * 0.68, height * 0.65, dist * 0.9);
      camera.updateProjectionMatrix();
      controls.update();
    }
    renderDirtyRef.current = true;
  }, [blueprint, currentStep, thickness, activeZLayer, completedGridSet, showFutureGhost]);

  if (webglError) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: '#9da6a0', fontSize: '0.85rem' }}>
        {webglError}
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '320px', borderRadius: '6px', overflow: 'hidden', border: '1px solid #2b322e' }}>
      <div ref={mountRef} style={{ width: '100%', height: '100%', touchAction: 'none' }} />
      <div
        style={{
          position: 'absolute',
          left: '10px',
          bottom: '8px',
          padding: '3px 8px',
          borderRadius: '4px',
          background: 'rgba(17, 20, 18, 0.8)',
          border: '1px solid #2f3632',
          fontSize: '0.73rem',
          color: '#b7c0ba',
          pointerEvents: 'none',
        }}
      >
        3D Step Sync • Green frame = Step {currentStep}
      </div>
    </div>
  );
}

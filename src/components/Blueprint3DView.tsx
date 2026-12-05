import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { trackEvent } from '../lib/analytics';
import type { BlueprintResult } from '../lib/imageProcessor';
import { formatStacks } from '../lib/materials';
import {
  buildVoxelModel,
  getMaxAllowedThickness,
  type LayerAxis,
  type LayerViewMode,
  type VoxelBlock,
} from '../lib/voxel3d';

export interface Blueprint3DViewProps {
  blueprint: BlueprintResult;
  projectName: string;
}

type CameraPreset = 'isometric' | 'front' | 'side' | 'top';

function createVoxelEdgeTexture(withOutlines: boolean): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);

    if (withOutlines) {
      // Crisp dark voxel border + subtle inner highlight for authentic block look
      ctx.strokeStyle = 'rgba(12, 16, 14, 0.42)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, size - 4, size - 4);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(5, 5, size - 10, size - 10);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export default function Blueprint3DView({
  blueprint,
  projectName,
}: Blueprint3DViewProps) {
  const maxAllowedThickness = useMemo(
    () => getMaxAllowedThickness(blueprint),
    [blueprint]
  );

  // 3D Control States
  const [thickness, setThickness] = useState<number>(1);
  const [layerAxis, setLayerAxis] = useState<LayerAxis>('y');
  const [layerViewMode, setLayerViewMode] = useState<LayerViewMode>('full');
  const [activeLayer, setActiveLayer] = useState<number>(blueprint.height);
  const [explodedView, setExplodedView] = useState<boolean>(false);

  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showOutlines, setShowOutlines] = useState<boolean>(true);
  const [enableLighting, setEnableLighting] = useState<boolean>(true);
  const [showGround, setShowGround] = useState<boolean>(true);
  const [enableShadows, setEnableShadows] = useState<boolean>(
    blueprint.materials.totalBlocks <= 12000
  );

  const [webglError, setWebglError] = useState<string | null>(null);
  const [isBuilding, setIsBuilding] = useState<boolean>(false);
  const [isExportingGlb, setIsExportingGlb] = useState<boolean>(false);
  const [selectedVoxel, setSelectedVoxel] = useState<VoxelBlock | null>(null);

  // Keep thickness & activeLayer within bounds when blueprint or axis changes
  useEffect(() => {
    setThickness((t) => Math.max(1, Math.min(maxAllowedThickness, t)));
  }, [maxAllowedThickness]);

  useEffect(() => {
    const total = layerAxis === 'y' ? blueprint.height : thickness;
    setActiveLayer((prev) => {
      if (layerViewMode === 'full') return total;
      return Math.max(1, Math.min(total, prev));
    });
  }, [blueprint.height, thickness, layerAxis, layerViewMode]);

  const modelData = useMemo(
    () =>
      buildVoxelModel(
        blueprint,
        thickness,
        layerAxis,
        activeLayer,
        layerViewMode
      ),
    [blueprint, thickness, layerAxis, activeLayer, layerViewMode]
  );

  const tooHeavyForShadows = modelData.visibleBlocks.length > 25000;
  const effectiveShadows = enableShadows && !tooHeavyForShadows && enableLighting;

  // Three.js Refs
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const instancedRef = useRef<THREE.InstancedMesh | null>(null);
  const boxGeoRef = useRef<THREE.BoxGeometry | null>(null);
  const materialRef = useRef<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const groundMeshRef = useRef<THREE.Mesh | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const selectionBoxRef = useRef<THREE.LineSegments | null>(null);
  const texturesRef = useRef<{ outlined: THREE.CanvasTexture; plain: THREE.CanvasTexture } | null>(null);
  const visibleVoxelsRef = useRef<VoxelBlock[]>([]);
  const pointerDownRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const prevBlueprintKeyRef = useRef<string>('');
  const renderDirtyRef = useRef<boolean>(true);

  // Camera framing helper
  const frameCamera = (preset: CameraPreset) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    const explodeGap = explodedView ? 0.55 : 0;
    const spanX = modelData.width;
    const spanY =
      modelData.height + (layerAxis === 'y' ? (modelData.totalLayers - 1) * explodeGap : 0);
    const spanZ =
      modelData.thickness + (layerAxis === 'z' ? (modelData.totalLayers - 1) * explodeGap : 0);

    const centerY = spanY / 2;
    const maxSpan = Math.max(spanX, spanY, spanZ, 8);
    const fovRad = (camera.fov * Math.PI) / 180;
    const dist = (maxSpan / (2 * Math.tan(fovRad / 2))) * 1.45;

    controls.target.set(0, centerY, 0);

    if (preset === 'front') {
      camera.position.set(0, centerY, dist);
    } else if (preset === 'side') {
      camera.position.set(dist, centerY, 0);
    } else if (preset === 'top') {
      camera.position.set(0, centerY + dist * 1.05, 0.01);
    } else {
      camera.position.set(dist * 0.72, centerY + dist * 0.42, dist * 0.88);
    }

    camera.near = Math.max(0.1, dist * 0.01);
    camera.far = Math.max(1000, dist * 12);
    camera.updateProjectionMatrix();
    controls.update();
    renderDirtyRef.current = true;
  };

  // Initialize Three.js WebGL scene lazily on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Test WebGL context availability gracefully
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) {
      setWebglError(
        'WebGL is unavailable or disabled in this browser. Enable hardware acceleration to inspect 3D blueprints, or continue using the 2D Blueprint tab.'
      );
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? `Could not start 3D WebGL renderer: ${err.message}`
          : 'Could not initialize WebGL 3D renderer.'
      );
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 500);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D Minecraft voxel blueprint');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#111412');

    const camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || 640) / (container.clientHeight || 500),
      0.1,
      4000
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = true;
    controls.minDistance = 3;
    controls.maxDistance = 1200;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    // Studio Lighting
    const ambient = new THREE.AmbientLight('#ffffff', 0.85);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight('#fffdf8', 1.35);
    dirLight.position.set(60, 110, 80);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.bias = -0.0008;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight('#c9ddf5', 0.45);
    fillLight.position.set(-70, 45, -60);
    scene.add(fillLight);

    // Ground plane
    const groundGeo = new THREE.PlaneGeometry(800, 800);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#171b18',
      roughness: 0.96,
      metalness: 0.0,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.02;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    // Selection wireframe box
    const selGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.04, 1.04, 1.04));
    const selMat = new THREE.LineBasicMaterial({ color: '#4CAF50' });
    const selBox = new THREE.LineSegments(selGeo, selMat);
    selBox.visible = false;
    scene.add(selBox);

    const outlinedTex = createVoxelEdgeTexture(true);
    const plainTex = createVoxelEdgeTexture(false);
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;
    groundMeshRef.current = groundMesh;
    ambientLightRef.current = ambient;
    dirLightRef.current = dirLight;
    fillLightRef.current = fillLight;
    selectionBoxRef.current = selBox;
    texturesRef.current = { outlined: outlinedTex, plain: plainTex };
    boxGeoRef.current = boxGeo;

    // Resize observer
    const ro = new ResizeObserver(() => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 500;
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

    const onDomPointerDown = (e: PointerEvent) => {
      pointerDownRef.current = { x: e.clientX, y: e.clientY };
    };
    const onDomPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownRef.current.x;
      const dy = e.clientY - pointerDownRef.current.y;
      if (Math.hypot(dx, dy) > 6) return;

      const mesh = instancedRef.current;
      const sel = selectionBoxRef.current;
      if (!mesh || !sel) return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(mesh, false);

      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const idx = hits[0].instanceId;
        const voxel = visibleVoxelsRef.current[idx];
        if (!voxel) return;
        setSelectedVoxel(voxel);

        const mat4 = new THREE.Matrix4();
        mesh.getMatrixAt(idx, mat4);
        sel.position.setFromMatrixPosition(mat4);
        sel.visible = true;
      } else {
        setSelectedVoxel(null);
        sel.visible = false;
      }
      renderDirtyRef.current = true;
    };

    renderer.domElement.addEventListener('pointerdown', onDomPointerDown);
    renderer.domElement.addEventListener('pointerup', onDomPointerUp);

    return () => {
      controls.removeEventListener('change', onControlsChange);
      renderer.domElement.removeEventListener('pointerdown', onDomPointerDown);
      renderer.domElement.removeEventListener('pointerup', onDomPointerUp);
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      if (instancedRef.current) {
        scene.remove(instancedRef.current);
        instancedRef.current.dispose();
      }
      if (gridHelperRef.current) {
        scene.remove(gridHelperRef.current);
        gridHelperRef.current.geometry.dispose();
        (gridHelperRef.current.material as THREE.Material).dispose();
      }
      materialRef.current?.dispose();
      boxGeo.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      selGeo.dispose();
      selMat.dispose();
      outlinedTex.dispose();
      plainTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild InstancedMesh & Grid when voxel data or visual toggles change
  useEffect(() => {
    const scene = sceneRef.current;
    const boxGeo = boxGeoRef.current;
    const textures = texturesRef.current;
    const dirLight = dirLightRef.current;
    const ambientLight = ambientLightRef.current;
    const fillLight = fillLightRef.current;
    const groundMesh = groundMeshRef.current;
    const renderer = rendererRef.current;
    if (!scene || !boxGeo || !textures || !dirLight || !ambientLight || !fillLight || !groundMesh || !renderer) {
      return;
    }

    setIsBuilding(modelData.visibleBlocks.length > 6000);

    // Update ground, lighting & shadow settings
    groundMesh.visible = showGround;
    ambientLight.visible = enableLighting;
    dirLight.visible = enableLighting;
    fillLight.visible = enableLighting;
    renderer.shadowMap.enabled = effectiveShadows;
    dirLight.castShadow = effectiveShadows;

    const shadowBound = Math.max(modelData.width, modelData.height, modelData.thickness) * 0.9;
    dirLight.position.set(shadowBound * 0.9, shadowBound * 1.4, shadowBound * 1.1);
    dirLight.shadow.camera.left = -shadowBound;
    dirLight.shadow.camera.right = shadowBound;
    dirLight.shadow.camera.top = shadowBound;
    dirLight.shadow.camera.bottom = -shadowBound;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = shadowBound * 5;
    dirLight.shadow.camera.updateProjectionMatrix();

    // Update GridHelper size cleanly
    if (gridHelperRef.current) {
      scene.remove(gridHelperRef.current);
      gridHelperRef.current.geometry.dispose();
      (gridHelperRef.current.material as THREE.Material).dispose();
      gridHelperRef.current = null;
    }
    if (showGrid) {
      const gridSpan = Math.max(
        32,
        Math.ceil(Math.max(modelData.width, modelData.thickness) / 16) * 16 + 16
      );
      const grid = new THREE.GridHelper(gridSpan, gridSpan, '#3b873e', '#28302b');
      grid.position.y = 0.002;
      scene.add(grid);
      gridHelperRef.current = grid;
    }

    // Dispose previous InstancedMesh & material
    if (instancedRef.current) {
      scene.remove(instancedRef.current);
      instancedRef.current.dispose();
      instancedRef.current = null;
    }
    materialRef.current?.dispose();

    const activeMap = showOutlines ? textures.outlined : textures.plain;
    const mat = enableLighting
      ? new THREE.MeshStandardMaterial({
          map: activeMap,
          roughness: 0.85,
          metalness: 0.04,
        })
      : new THREE.MeshBasicMaterial({
          map: activeMap,
        });
    materialRef.current = mat;

    const voxels = modelData.visibleBlocks;
    visibleVoxelsRef.current = voxels;

    const count = Math.max(1, voxels.length);
    const mesh = new THREE.InstancedMesh(boxGeo, mat, count);
    mesh.castShadow = effectiveShadows;
    mesh.receiveShadow = effectiveShadows;
    mesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const offsetX = modelData.width / 2 - 0.5;
    const offsetZ = modelData.thickness / 2 - 0.5;
    const explodeGap = explodedView ? 0.55 : 0;

    if (voxels.length === 0) {
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(0, dummy.matrix);
      mesh.setColorAt(0, color.set('#000000'));
    } else {
      for (let i = 0; i < voxels.length; i++) {
        const v = voxels[i];
        const explodeY = layerAxis === 'y' ? (v.layer - 1) * explodeGap : 0;
        const explodeZ = layerAxis === 'z' ? (v.layer - 1) * explodeGap : 0;

        dummy.position.set(
          v.x - offsetX,
          v.y + 0.5 + explodeY,
          v.z - offsetZ + explodeZ
        );
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, color.set(v.block.hex));
      }
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();

    scene.add(mesh);
    instancedRef.current = mesh;

    // Clear selection box if previously selected cube is no longer visible
    if (selectionBoxRef.current) {
      selectionBoxRef.current.visible = false;
    }
    setSelectedVoxel(null);

    // Auto-frame camera when blueprint dimensions/counts or exploded state changes
    const bpKey = `${blueprint.width}x${blueprint.height}:${blueprint.materials.totalBlocks}:${explodedView ? 'exp' : 'solid'}`;
    if (prevBlueprintKeyRef.current !== bpKey) {
      prevBlueprintKeyRef.current = bpKey;
      frameCamera('isometric');
    }

    setIsBuilding(false);
    renderDirtyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    modelData,
    showGrid,
    showOutlines,
    enableLighting,
    showGround,
    effectiveShadows,
    explodedView,
    layerAxis,
  ]);

  const handleExportGlb = async () => {
    setIsExportingGlb(true);
    try {
      const { exportVoxelGlb } = await import('../lib/exporters3d');
      await exportVoxelGlb(blueprint, thickness, projectName);
      trackEvent('export_3d_glb', { width: blueprint.width, height: blueprint.height, thickness });
    } finally {
      setIsExportingGlb(false);
    }
  };

  const handleExportCoordsCsv = async () => {
    const { exportVoxelCoordinatesCsv } = await import('../lib/exporters3d');
    exportVoxelCoordinatesCsv(blueprint, thickness, layerAxis, projectName);
    trackEvent('export_3d_coords_csv', { thickness });
  };

  const handleExport3dMaterials = async () => {
    const { export3dMaterialsCsv } = await import('../lib/exporters3d');
    export3dMaterialsCsv(modelData, projectName);
    trackEvent('export_3d_materials_csv', { thickness });
  };

  const handleExportLayerGuide = async () => {
    const { exportLayerGuidePdf } = await import('../lib/exporters3d');
    exportLayerGuidePdf(blueprint, thickness, layerAxis, projectName);
    trackEvent('export_3d_layer_guide', { layers: modelData.totalLayers });
  };

  if (webglError) {
    return (
      <div style={{ padding: '28px 20px', textAlign: 'center', background: '#141715', color: '#eceeeb' }}>
        <p style={{ fontWeight: 700, marginBottom: '8px' }}>3D WebGL Renderer Unavailable</p>
        <p style={{ color: '#9da6a0', fontSize: '0.9rem', maxWidth: '54ch', margin: '0 auto' }}>
          {webglError}
        </p>
      </div>
    );
  }

  return (
    <div className="voxel3d-panel">
      {/* 3D Camera & Scene Toolbar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '10px 14px',
          borderBottom: '1px solid #2b322e',
          background: '#191d1b',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <button type="button" className="btn btn-sm" onClick={() => frameCamera('isometric')}>
            Reset Camera
          </button>
          <button type="button" className="btn btn-sm" onClick={() => frameCamera('front')}>
            Front
          </button>
          <button type="button" className="btn btn-sm" onClick={() => frameCamera('side')}>
            Side
          </button>
          <button type="button" className="btn btn-sm" onClick={() => frameCamera('top')}>
            Top
          </button>
          <button type="button" className="btn btn-sm" onClick={() => frameCamera('isometric')}>
            Isometric
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <button
            type="button"
            className={`btn btn-sm ${showGrid ? 'btn-active' : ''}`}
            aria-pressed={showGrid}
            onClick={() => setShowGrid((v) => !v)}
          >
            Grid
          </button>
          <button
            type="button"
            className={`btn btn-sm ${showOutlines ? 'btn-active' : ''}`}
            aria-pressed={showOutlines}
            onClick={() => setShowOutlines((v) => !v)}
          >
            Outlines
          </button>
          <button
            type="button"
            className={`btn btn-sm ${enableLighting ? 'btn-active' : ''}`}
            aria-pressed={enableLighting}
            onClick={() => setEnableLighting((v) => !v)}
          >
            Lighting
          </button>
          <button
            type="button"
            className={`btn btn-sm ${showGround ? 'btn-active' : ''}`}
            aria-pressed={showGround}
            onClick={() => setShowGround((v) => !v)}
          >
            Ground
          </button>
          <button
            type="button"
            className={`btn btn-sm ${effectiveShadows ? 'btn-active' : ''}`}
            aria-pressed={effectiveShadows}
            disabled={tooHeavyForShadows || !enableLighting}
            title={
              tooHeavyForShadows
                ? 'Shadows auto-disabled above 25,000 cubes for smooth framerate'
                : 'Toggle directional shadows'
            }
            onClick={() => setEnableShadows((v) => !v)}
          >
            Shadows
          </button>
        </div>
      </div>

      {/* 3D WebGL Canvas Stage */}
      <div
        style={{ position: 'relative', width: '100%', height: 'clamp(340px, 56vh, 540px)' }}
      >
        <div
          ref={mountRef}
          style={{ width: '100%', height: '100%', touchAction: 'none', cursor: 'grab' }}
        />

        {isBuilding && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(17, 20, 18, 0.72)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.9rem',
              fontWeight: 600,
              pointerEvents: 'none',
            }}
          >
            Generating 3D voxel instances…
          </div>
        )}

        <div
          style={{
            position: 'absolute',
            left: '12px',
            bottom: '10px',
            padding: '4px 9px',
            borderRadius: '4px',
            background: 'rgba(17, 20, 18, 0.78)',
            border: '1px solid #2f3632',
            fontSize: '0.75rem',
            color: '#b7c0ba',
            pointerEvents: 'none',
          }}
        >
          Drag: Rotate • Right-drag: Pan • Scroll/Pinch: Zoom • Click cube: Inspect
        </div>
      </div>

      {/* 3D Cube Material Inspector Bar */}
      <div
        aria-live="polite"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          padding: '10px 14px',
          borderTop: '1px solid #2b322e',
          borderBottom: '1px solid #2b322e',
          background: '#191d1b',
          fontSize: '0.84rem',
        }}
      >
        {selectedVoxel ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
            <span
              className="swatch-box"
              style={{ backgroundColor: selectedVoxel.block.hex, borderColor: '#555' }}
            />
            <strong>{selectedVoxel.block.name}</strong>
            <span className="mono" style={{ color: '#9da6a0', fontSize: '0.8rem' }}>
              {selectedVoxel.block.hex} • X:{selectedVoxel.x + 1} Y:{selectedVoxel.y + 1} Z:{selectedVoxel.z + 1} • Layer {selectedVoxel.layer}/{modelData.totalLayers}
            </span>
          </div>
        ) : (
          <span style={{ color: '#9da6a0' }}>
            Click any 3D cube to inspect its material, color, X/Y/Z coordinates, and layer number.
          </span>
        )}
        <span className="mono" style={{ fontSize: '0.78rem', color: '#81c784' }}>
          {modelData.visibleBlocks.length.toLocaleString()} visible cubes ({modelData.width}×{modelData.height}×{modelData.thickness})
        </span>
      </div>

      {/* Advanced 3D Controls: Thickness, Layer Viewer, Exploded & Construction View */}
      <div
        style={{
          padding: '14px',
          display: 'grid',
          gap: '14px',
          background: '#161a18',
          borderBottom: '1px solid #2b322e',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '14px',
            alignItems: 'end',
          }}
        >
          {/* Block Thickness */}
          <div>
            <label
              htmlFor="v3d-thickness"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.82rem',
                fontWeight: 600,
                marginBottom: '6px',
              }}
            >
              <span>Block Thickness (Depth)</span>
              <span className="mono">
                {thickness} {thickness === 1 ? 'block' : 'blocks'} (max {maxAllowedThickness})
              </span>
            </label>
            <input
              id="v3d-thickness"
              type="range"
              min={1}
              max={maxAllowedThickness}
              value={thickness}
              onChange={(e) => setThickness(Number(e.target.value))}
              style={{ width: '100%', accentColor: '#4CAF50' }}
            />
          </div>

          {/* Layer Axis */}
          <div>
            <label
              htmlFor="v3d-axis"
              style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '6px' }}
            >
              Layer Slice Axis
            </label>
            <select
              id="v3d-axis"
              className="select-field"
              value={layerAxis}
              onChange={(e) => setLayerAxis(e.target.value as LayerAxis)}
              style={{ background: '#1f2421', color: '#eceeeb', borderColor: '#343c37', height: '34px' }}
            >
              <option value="y">Y-Axis: Build Height (Bottom → Top)</option>
              <option value="z">Z-Axis: Depth Slice (Back → Front)</option>
            </select>
          </div>

          {/* Construction View */}
          <div>
            <label
              htmlFor="v3d-view-mode"
              style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '6px' }}
            >
              Construction View
            </label>
            <select
              id="v3d-view-mode"
              className="select-field"
              value={layerViewMode}
              onChange={(e) => setLayerViewMode(e.target.value as LayerViewMode)}
              style={{ background: '#1f2421', color: '#eceeeb', borderColor: '#343c37', height: '34px' }}
            >
              <option value="full">Full 3D Model</option>
              <option value="progress">Build Progress (Layers 1 → {activeLayer})</option>
              <option value="focus">Focus Current Layer Only (Hide Others)</option>
            </select>
          </div>

          {/* Exploded View Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', border: '1px solid #2e3531', borderRadius: '6px', background: '#1c201e' }}>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>Exploded View</div>
              <div style={{ fontSize: '0.73rem', color: '#9da6a0' }}>Separate layers spatially</div>
            </div>
            <input
              id="v3d-exploded"
              type="checkbox"
              checked={explodedView}
              onChange={(e) => setExplodedView(e.target.checked)}
              aria-label="Toggle exploded layer view"
              style={{ width: '18px', height: '18px', accentColor: '#4CAF50' }}
            />
          </div>
        </div>

        {/* Layer Slider & Selected Layer Breakdown */}
        <div
          style={{
            padding: '12px',
            borderRadius: '6px',
            border: '1px solid #2b322e',
            background: '#1b1f1d',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              marginBottom: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <strong style={{ fontSize: '0.85rem' }}>
                Layer Viewer: {modelData.activeLayer} / {modelData.totalLayers}
              </strong>
              <span className="mono" style={{ fontSize: '0.78rem', color: '#9da6a0' }}>
                ({modelData.selectedLayerBlockCount.toLocaleString()} blocks in layer • {modelData.visibleBlocks.length.toLocaleString()} visible)
              </span>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={activeLayer <= 1}
                onClick={() => {
                  if (layerViewMode === 'full') setLayerViewMode('progress');
                  setActiveLayer((l) => Math.max(1, l - 1));
                }}
              >
                Prev Layer
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={activeLayer >= modelData.totalLayers}
                onClick={() => {
                  if (layerViewMode === 'full') setLayerViewMode('progress');
                  setActiveLayer((l) => Math.min(modelData.totalLayers, l + 1));
                }}
              >
                Next Layer
              </button>
            </div>
          </div>

          <input
            type="range"
            min={1}
            max={modelData.totalLayers}
            value={modelData.activeLayer}
            aria-label="Layer slider"
            onChange={(e) => {
              if (layerViewMode === 'full') setLayerViewMode('progress');
              setActiveLayer(Number(e.target.value));
            }}
            style={{ width: '100%', accentColor: '#4CAF50', marginBottom: '10px' }}
          />

          {/* Materials required for the selected layer */}
          <div style={{ fontSize: '0.78rem', color: '#9da6a0', marginBottom: '6px', fontWeight: 600 }}>
            Materials Required for Layer {modelData.activeLayer}:
          </div>
          {modelData.selectedLayerMaterials.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: '#848d87' }}>No non-air blocks in this layer.</div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '110px', overflowY: 'auto' }}>
              {modelData.selectedLayerMaterials.map((item) => (
                <span
                  key={item.block.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '3px 8px',
                    borderRadius: '4px',
                    border: '1px solid #313834',
                    background: '#141715',
                    fontSize: '0.76rem',
                  }}
                >
                  <span
                    className="swatch-box"
                    style={{ width: '12px', height: '12px', backgroundColor: item.block.hex }}
                  />
                  <span>{item.block.name}</span>
                  <span className="mono" style={{ color: '#81c784' }}>
                    ×{item.count}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3D Export Action Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '12px 14px',
          background: '#191d1b',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={isExportingGlb || modelData.totalModelBlocks === 0}
            onClick={() => void handleExportGlb()}
          >
            {isExportingGlb ? 'Exporting GLB…' : 'Export 3D Model (.GLB)'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={modelData.totalModelBlocks === 0}
            onClick={() => void handleExportCoordsCsv()}
          >
            Export Block Coords (.CSV)
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={modelData.totalModelBlocks === 0}
            onClick={() => void handleExport3dMaterials()}
          >
            Export 3D Materials ({formatStacks(modelData.totalModelBlocks)})
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={modelData.totalModelBlocks === 0}
            onClick={() => void handleExportLayerGuide()}
          >
            Export Layer Guide (.PDF)
          </button>
        </div>
      </div>
    </div>
  );
}

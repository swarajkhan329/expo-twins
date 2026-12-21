import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, Grid, Layers, Move3d, Compass, ChevronDown, ChevronUp, Play, Pause } from 'lucide-react';
import { BoothData, HALL_SPECS, HallId } from '../types/pureexpo';
import { buildCompositeEquipment, AnimatedRig, EquipmentPBRAssets } from '../three/equipmentBuilders';
import {
  PBRTextureSet,
  createAcousticSlatPBRSet,
  createAisleCarpetTexture,
  createBoothCarpetPBRSet,
  createBoothSignTexture,
  createBrushedMetalPBRSet,
  createConcreteWallPBRSet,
  createContactShadowTexture,
  createDarkMarblePBRSet,
  createHallFloorPBRSet,
  createHallWallLogoTexture,
  createHazardTapeTexture,
  createPillarWayfindingTexture,
  createPowderCoatBump,
  createScreenTexture,
  createSkylightTexture,
} from '../three/proceduralTextures';
import { validateHallSpatialRules } from '../utils/validators';
import { useLang } from '../i18n/LanguageContext';

export interface CustomGlbPreview {
  boothId: string;
  url: string;
  fileName: string;
  scale: number;
}

export interface GlbBoundsMeasurement {
  fileName: string;
  width: number;
  depth: number;
  height: number;
  triangles: number;
  fitsBooth: boolean;
  error?: string;
}

export type GizmoMode = 'select' | 'translate' | 'rotate';

export interface TeleportRequest {
  x: number;
  z: number;
  yaw?: number;
  token: number;
}

interface ExhibitionScene3DProps {
  booths: BoothData[];
  activeHall: HallId;
  onChangeHall?: (hall: HallId) => void;
  selectedBoothId: string | null;
  onSelectBooth: (boothId: string) => void;
  mode: 'visitor' | 'editor';
  showControlsDock?: boolean;
  cameraModeOverride?: 'perspective' | 'top';
  gizmoMode?: GizmoMode;
  snapEnabled?: boolean;
  onDragStart?: () => void;
  onDragTransform?: (boothId: string, patch: { posX?: number; posZ?: number; rotY?: number }) => void;
  customGlb?: CustomGlbPreview | null;
  onGlbMeasured?: (m: GlbBoundsMeasurement | null) => void;
  teleportTarget?: TeleportRequest | null;
  onCameraPoseChange?: (pose: { x: number; z: number; yaw: number }) => void;
}

const isSoftwareWebGL = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
};

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

export const ExhibitionScene3D: React.FC<ExhibitionScene3DProps> = ({
  booths,
  activeHall,
  onChangeHall,
  selectedBoothId,
  onSelectBooth,
  mode,
  showControlsDock = true,
  cameraModeOverride,
  gizmoMode = 'select',
  snapEnabled = true,
  onDragStart,
  onDragTransform,
  customGlb = null,
  onGlbMeasured,
  teleportTarget = null,
  onCameraPoseChange,
}) => {
  const { t } = useLang();
  const mountRef = useRef<HTMLDivElement>(null);
  const [showBounds, setShowBounds] = useState(mode === 'editor');
  const [showAnchors, setShowAnchors] = useState(mode === 'editor');
  const [showAisles, setShowAisles] = useState(mode === 'editor');
  const [animRunning, setAnimRunning] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<'overview' | 'walk' | 'top'>(
    cameraModeOverride === 'top' ? 'top' : mode === 'editor' ? 'top' : 'overview'
  );
  const [webglLost, setWebglLost] = useState(false);

  const onSelectBoothRef = useRef(onSelectBooth);
  onSelectBoothRef.current = onSelectBooth;

  const onDragStartRef = useRef(onDragStart);
  onDragStartRef.current = onDragStart;

  const onDragTransformRef = useRef(onDragTransform);
  onDragTransformRef.current = onDragTransform;

  const onGlbMeasuredRef = useRef(onGlbMeasured);
  onGlbMeasuredRef.current = onGlbMeasured;

  const onCameraPoseChangeRef = useRef(onCameraPoseChange);
  onCameraPoseChangeRef.current = onCameraPoseChange;

  const animRunningRef = useRef(animRunning);
  animRunningRef.current = animRunning;

  const cameraPresetRef = useRef(cameraPreset);
  cameraPresetRef.current = cameraPreset;

  const activeHallRef = useRef(activeHall);
  activeHallRef.current = activeHall;

  // First-person walkthrough state
  const walkStateRef = useRef({
    yaw: 0,
    pitch: -0.04,
    keys: new Set<string>(),
    looking: false,
    lastX: 0,
    lastY: 0,
  });

  const draggingGizmoRef = useRef(false);
  const loadedGlbCacheRef = useRef<{ url: string; root: THREE.Group; triangles: number } | null>(null);
  const [glbCacheTick, setGlbCacheTick] = useState(0);

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    transformControls: TransformControls;
    dynamicGroup: THREE.Group;
    hallEnvGroup: THREE.Group;
    ceilingGroup: THREE.Group;
    boothGroups: Map<string, THREE.Group>;
    pickables: THREE.Object3D[];
    rigs: Array<{ rig: AnimatedRig; boothAnimActive: boolean }>;
    cameraGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
    maxAniso: number;
    isSoftGl: boolean;
    shadowTex: THREE.CanvasTexture;
    pbr: {
      floor: PBRTextureSet;
      concrete: PBRTextureSet;
      slat: PBRTextureSet;
      brushedMetal: PBRTextureSet;
      carpet: PBRTextureSet;
      marble: PBRTextureSet;
      powderCoatBump: THREE.CanvasTexture;
      aisleEW: THREE.CanvasTexture;
      aisleNS: THREE.CanvasTexture;
      hazardTape: THREE.CanvasTexture;
      skylight: THREE.CanvasTexture;
    };
    equipmentPbr: EquipmentPBRAssets;
  } | null>(null);

  useEffect(() => {
    if (cameraModeOverride === 'top') setCameraPreset('top');
    else if (cameraModeOverride === 'perspective') setCameraPreset('overview');
  }, [cameraModeOverride]);

  // Load local GLB/glTF file whenever customGlb.url changes
  useEffect(() => {
    if (!customGlb?.url) {
      loadedGlbCacheRef.current = null;
      onGlbMeasuredRef.current?.(null);
      setGlbCacheTick((n) => n + 1);
      return;
    }

    let cancelled = false;
    const loader = new GLTFLoader();
    loader.load(
      customGlb.url,
      (gltf) => {
        if (cancelled) return;
        const root = gltf.scene;
        let triangles = 0;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
            const geo = m.geometry;
            if (geo) {
              triangles += geo.index
                ? geo.index.count / 3
                : (geo.attributes.position?.count ?? 0) / 3;
            }
          }
        });
        loadedGlbCacheRef.current = { url: customGlb.url, root, triangles: Math.round(triangles) };
        setGlbCacheTick((n) => n + 1);
      },
      undefined,
      (err) => {
        if (cancelled) return;
        loadedGlbCacheRef.current = null;
        onGlbMeasuredRef.current?.({
          fileName: customGlb.fileName,
          width: 0,
          depth: 0,
          height: 0,
          triangles: 0,
          fitsBooth: false,
          error: (err as Error)?.message || 'Failed to parse GLB/glTF file',
        });
        setGlbCacheTick((n) => n + 1);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [customGlb?.url, customGlb?.fileName]);

  // Mount Three.js once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftGl = isSoftwareWebGL();
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 560;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const handleRestored = () => setWebglLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef2f6);
    scene.fog = new THREE.Fog(0xeef2f6, 52, 130);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 220);
    camera.position.set(0, 26, 40);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 8;
    controls.maxDistance = 88;
    controls.target.set(0, 1.5, -2);
    controls.update();

    // Real TransformControls drag gizmo for World Editor
    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.85);
    transformControls.showY = false; // booths stay locked on ground plane Y=0
    const gizmoHelper = transformControls.getHelper();
    scene.add(gizmoHelper);

    transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean(event.value);
      draggingGizmoRef.current = dragging;
      controls.enabled = !dragging;
      if (dragging) {
        onDragStartRef.current?.();
      }
    });

    transformControls.addEventListener('objectChange', () => {
      if (!draggingGizmoRef.current) return;
      const obj = transformControls.object;
      if (!obj || !obj.userData?.boothId) return;
      const boothId = String(obj.userData.boothId);
      // Enforce grounded Y=0 and upright rotation
      obj.position.y = 0;
      const posX = Math.max(-28, Math.min(28, Number(obj.position.x.toFixed(1))));
      const posZ = Math.max(-20, Math.min(20, Number(obj.position.z.toFixed(1))));
      obj.position.x = posX;
      obj.position.z = posZ;

      if (transformControls.mode === 'translate') {
        onDragTransformRef.current?.(boothId, { posX, posZ });
      } else if (transformControls.mode === 'rotate') {
        const rawDeg = (obj.rotation.y * 180) / Math.PI;
        const normalizedDeg = ((Math.round(rawDeg) % 360) + 360) % 360;
        onDragTransformRef.current?.(boothId, { rotY: normalizedDeg });
      }
    });

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    keyLight.position.set(28, 36, 26);
    if (!isSoftGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -38;
      keyLight.shadow.camera.right = 38;
      keyLight.shadow.camera.top = 32;
      keyLight.shadow.camera.bottom = -32;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 110;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.72);
    rimLight.position.set(-28, 18, -28);
    scene.add(rimLight);

    // Subtle interior atrium fill lights for metallic specular sparkle (no shadows)
    const atriumFill1 = new THREE.PointLight(0xfff7ed, 18, 42, 1.4);
    atriumFill1.position.set(-12, 6.2, 4);
    scene.add(atriumFill1);
    const atriumFill2 = new THREE.PointLight(0xe0f2fe, 18, 42, 1.4);
    atriumFill2.position.set(12, 6.2, -4);
    scene.add(atriumFill2);

    const hallEnvGroup = new THREE.Group();
    hallEnvGroup.name = 'hall-environment';
    scene.add(hallEnvGroup);

    const ceilingGroup = new THREE.Group();
    ceilingGroup.name = 'hall-ceiling-cutaway';
    scene.add(ceilingGroup);

    const dynamicGroup = new THREE.Group();
    dynamicGroup.name = 'dynamic-booths';
    scene.add(dynamicGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const shadowTex = createContactShadowTexture();

    // Generate paired PBR texture sets once and share across hall & booths
    const floor = createHallFloorPBRSet(maxAniso);
    const concrete = createConcreteWallPBRSet(maxAniso);
    const slat = createAcousticSlatPBRSet(maxAniso, 10, 1);
    const brushedMetal = createBrushedMetalPBRSet(maxAniso);
    const carpet = createBoothCarpetPBRSet(maxAniso);
    const marble = createDarkMarblePBRSet(maxAniso);
    const powderCoatBump = createPowderCoatBump(maxAniso);
    const aisleEW = createAisleCarpetTexture(maxAniso, 10);
    const aisleNS = createAisleCarpetTexture(maxAniso, 8);
    const hazardTape = createHazardTapeTexture(maxAniso, 6);
    const skylight = createSkylightTexture(maxAniso);

    const pbr = {
      floor,
      concrete,
      slat,
      brushedMetal,
      carpet,
      marble,
      powderCoatBump,
      aisleEW,
      aisleNS,
      hazardTape,
      skylight,
    };

    const equipmentPbr: EquipmentPBRAssets = {
      brushedMetal,
      powderCoatBump,
      hazardTape,
    };

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      transformControls,
      dynamicGroup,
      hallEnvGroup,
      ceilingGroup,
      boothGroups: new Map(),
      pickables: [],
      rigs: [],
      cameraGoal: null,
      maxAniso,
      isSoftGl,
      shadowTex,
      pbr,
      equipmentPbr,
    };

    controls.addEventListener('start', () => {
      if (sceneRefs.current) sceneRefs.current.cameraGoal = null;
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      if (cameraPresetRef.current === 'walk' && !draggingGizmoRef.current) {
        walkStateRef.current.looking = true;
        walkStateRef.current.lastX = e.clientX;
        walkStateRef.current.lastY = e.clientY;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      walkStateRef.current.looking = false;
      if (draggingGizmoRef.current) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const refs = sceneRefs.current;
      if (!refs) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(refs.pickables, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.boothId) {
          obj = obj.parent;
        }
        if (obj?.userData?.boothId) {
          onSelectBoothRef.current(String(obj.userData.boothId));
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (cameraPresetRef.current === 'walk' && walkStateRef.current.looking) {
        const dx = e.clientX - walkStateRef.current.lastX;
        const dy = e.clientY - walkStateRef.current.lastY;
        walkStateRef.current.lastX = e.clientX;
        walkStateRef.current.lastY = e.clientY;
        walkStateRef.current.yaw -= dx * 0.0045;
        walkStateRef.current.pitch = Math.max(
          -0.55,
          Math.min(0.45, walkStateRef.current.pitch - dy * 0.0035)
        );
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }
      if (draggingGizmoRef.current) return;
      const refs = sceneRefs.current;
      if (!refs) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(refs.pickables, true);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    const onPointerLeave = () => {
      walkStateRef.current.looking = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        walkStateRef.current.keys.add(k);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      walkStateRef.current.keys.delete(e.key.toLowerCase());
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.floor(entry.contentRect.width));
        const h = Math.max(200, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    let lastPoseReport = 0;

    function tick() {
      if (disposed) return;
      const refs = sceneRefs.current;
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.elapsedTime;

      if (refs) {
        if (cameraPresetRef.current === 'walk') {
          controls.enabled = false;
          const ws = walkStateRef.current;
          if (ws.keys.has('q')) ws.yaw += 1.65 * delta;
          if (ws.keys.has('e')) ws.yaw -= 1.65 * delta;

          const speed = 9.5;
          let fwd = 0;
          let strafe = 0;
          if (ws.keys.has('w') || ws.keys.has('arrowup')) fwd += 1;
          if (ws.keys.has('s') || ws.keys.has('arrowdown')) fwd -= 1;
          if (ws.keys.has('d') || ws.keys.has('arrowright')) strafe += 1;
          if (ws.keys.has('a') || ws.keys.has('arrowleft')) strafe -= 1;

          if (fwd !== 0 || strafe !== 0) {
            const len = Math.hypot(fwd, strafe);
            fwd /= len;
            strafe /= len;
            const sinY = Math.sin(ws.yaw);
            const cosY = Math.cos(ws.yaw);
            const dx = (-sinY * fwd + cosY * strafe) * speed * delta;
            const dz = (-cosY * fwd - sinY * strafe) * speed * delta;
            const hall = HALL_SPECS[activeHallRef.current];
            camera.position.x = Math.max(-hall.width / 2 + 1.5, Math.min(hall.width / 2 - 1.5, camera.position.x + dx));
            camera.position.z = Math.max(-hall.depth / 2 + 1.5, Math.min(hall.depth / 2 - 1.5, camera.position.z + dz));
          }
          camera.position.y = 1.68;

          const lookDirX = -Math.sin(ws.yaw) * Math.cos(ws.pitch);
          const lookDirY = Math.sin(ws.pitch);
          const lookDirZ = -Math.cos(ws.yaw) * Math.cos(ws.pitch);
          camera.lookAt(
            camera.position.x + lookDirX * 8,
            camera.position.y + lookDirY * 8,
            camera.position.z + lookDirZ * 8
          );
          controls.target.set(
            camera.position.x + lookDirX * 10,
            camera.position.y + lookDirY * 10,
            camera.position.z + lookDirZ * 10
          );
        } else {
          if (!draggingGizmoRef.current) controls.enabled = true;
          if (refs.cameraGoal && !draggingGizmoRef.current) {
            const factor = 1 - Math.exp(-5.5 * delta);
            camera.position.lerp(_vec3A.copy(refs.cameraGoal.pos), factor);
            controls.target.lerp(_vec3B.copy(refs.cameraGoal.target), factor);
            if (
              camera.position.distanceTo(refs.cameraGoal.pos) < 0.15 &&
              controls.target.distanceTo(refs.cameraGoal.target) < 0.15
            ) {
              refs.cameraGoal = null;
            }
          }
          controls.update();
        }

        if (elapsed - lastPoseReport > 0.1 && onCameraPoseChangeRef.current) {
          lastPoseReport = elapsed;
          const yaw =
            cameraPresetRef.current === 'walk'
              ? walkStateRef.current.yaw
              : Math.atan2(-(controls.target.x - camera.position.x), -(controls.target.z - camera.position.z));
          onCameraPoseChangeRef.current({
            x: camera.position.x,
            z: camera.position.z,
            yaw,
          });
        }

        // Architectural cutaway: show full roof trusses & skylights when inside/under ceiling height
        refs.ceilingGroup.visible =
          cameraPresetRef.current === 'walk' ||
          camera.position.y < HALL_SPECS[activeHallRef.current].height + 0.4;

        const runAnim = animRunningRef.current;
        for (const item of refs.rigs) {
          item.rig.update(elapsed, runAnim && item.boothAnimActive);
        }
      }

      renderer.render(scene, camera);
      if (isSoftGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (!isSoftGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleRestored);
      transformControls.detach();
      transformControls.dispose();
      controls.dispose();
      shadowTex.dispose();
      floor.dispose();
      concrete.dispose();
      slat.dispose();
      brushedMetal.dispose();
      carpet.dispose();
      marble.dispose();
      powderCoatBump.dispose();
      aisleEW.dispose();
      aisleNS.dispose();
      hazardTape.dispose();
      skylight.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Build static architectural hall shell with paired PBR textures & overhead cutaway roof
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { hallEnvGroup, ceilingGroup, maxAniso, pbr } = refs;
    while (hallEnvGroup.children.length > 0) {
      hallEnvGroup.remove(hallEnvGroup.children[0]);
    }
    while (ceilingGroup.children.length > 0) {
      ceilingGroup.remove(ceilingGroup.children[0]);
    }

    const hall = HALL_SPECS[activeHall];
    const hw = hall.width;
    const hd = hall.depth;
    const hh = hall.height;
    const hallCode = activeHall === 'hall-a' ? 'A' : 'B';

    // Polished terrazzo / epoxy hall floor (roughnessMap drives matte grout vs glossy slab)
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(hw, 0.3, hd),
      new THREE.MeshStandardMaterial({
        map: pbr.floor.map,
        roughnessMap: pbr.floor.roughnessMap,
        bumpMap: pbr.floor.bumpMap,
        bumpScale: 0.012,
        roughness: 1.0,
        metalness: 0.1,
      })
    );
    floorMesh.position.y = -0.15;
    floorMesh.receiveShadow = true;
    hallEnvGroup.add(floorMesh);

    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 160),
      new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.94, metalness: 0.0 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.32;
    hallEnvGroup.add(apron);

    // Architectural PBR materials
    const concreteMat = new THREE.MeshStandardMaterial({
      map: pbr.concrete.map,
      roughnessMap: pbr.concrete.roughnessMap,
      bumpMap: pbr.concrete.bumpMap,
      bumpScale: 0.015,
      roughness: 1.0,
      metalness: 0.04,
    });
    const slatMat = new THREE.MeshStandardMaterial({
      map: pbr.slat.map,
      roughnessMap: pbr.slat.roughnessMap,
      bumpMap: pbr.slat.bumpMap,
      bumpScale: 0.025,
      roughness: 1.0,
      metalness: 0.05,
    });
    const brushedSteelMat = new THREE.MeshStandardMaterial({
      color: 0x3b4859,
      map: pbr.brushedMetal.map,
      roughnessMap: pbr.brushedMetal.roughnessMap,
      bumpMap: pbr.brushedMetal.bumpMap,
      bumpScale: 0.01,
      roughness: 1.0,
      metalness: 0.84,
    });
    const dadoMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.58,
      metalness: 0.25,
    });
    const clerestoryMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.1,
    });
    const marbleMat = new THREE.MeshStandardMaterial({
      map: pbr.marble.map,
      roughnessMap: pbr.marble.roughnessMap,
      bumpMap: pbr.marble.bumpMap,
      bumpScale: 0.004,
      roughness: 1.0,
      metalness: 0.18,
    });

    // Back wall (board-formed concrete + dark dado + framed backlit signage + soffit bar)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, 0.5), concreteMat);
    backWall.position.set(0, hh / 2, -hd / 2 - 0.25);
    backWall.receiveShadow = true;
    hallEnvGroup.add(backWall);

    const backDado = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.6, 0.12), dadoMat);
    backDado.position.set(0, 0.3, -hd / 2 + 0.05);
    hallEnvGroup.add(backDado);

    const logoFrame = new THREE.Mesh(new THREE.BoxGeometry(24.5, 6.45, 0.16), brushedSteelMat);
    logoFrame.position.set(0, 4.4, -hd / 2 + 0.06);
    hallEnvGroup.add(logoFrame);

    const logoTex = createHallWallLogoTexture(hall.name, hall.subtitle, maxAniso);
    const logoBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 6),
      new THREE.MeshStandardMaterial({
        map: logoTex,
        emissiveMap: logoTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.18,
        roughness: 0.42,
        metalness: 0.08,
      })
    );
    logoBoard.position.set(0, 4.4, -hd / 2 + 0.15);
    hallEnvGroup.add(logoBoard);

    // Side walls (concrete base + warm acoustic slatted oak panel + upper clerestory daylight ribbon)
    const buildSideWall = (side: -1 | 1) => {
      const wx = side * (hw / 2 + 0.25);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, hh, hd), concreteMat);
      base.position.set(wx, hh / 2, 0);
      base.receiveShadow = true;
      hallEnvGroup.add(base);

      const dado = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, hd), dadoMat);
      dado.position.set(side * (hw / 2 - 0.04), 0.3, 0);
      hallEnvGroup.add(dado);

      const slatPanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.8, hd - 2), slatMat);
      slatPanel.position.set(side * (hw / 2 - 0.04), 2.8, 0);
      slatPanel.receiveShadow = true;
      hallEnvGroup.add(slatPanel);

      const clerestory = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, hd - 2), clerestoryMat);
      clerestory.position.set(side * (hw / 2 - 0.04), 6.1, 0);
      hallEnvGroup.add(clerestory);

      // Perimeter eave beam along top of wall (always visible in overview too)
      const eave = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, hd), brushedSteelMat);
      eave.position.set(side * (hw / 2 - 0.18), hh - 0.22, 0);
      hallEnvGroup.add(eave);

      // Vertical mullions & columns with wayfinding signage
      let idx = 1;
      for (let z = -hd / 2 + 6; z <= hd / 2 - 6; z += 11) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.48, hh, 0.48), brushedSteelMat);
        col.position.set(side * (hw / 2 - 0.28), hh / 2, z);
        col.castShadow = true;
        col.receiveShadow = true;
        hallEnvGroup.add(col);

        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.65, 0.76), concreteMat);
        plinth.position.set(side * (hw / 2 - 0.28), 0.325, z);
        hallEnvGroup.add(plinth);

        const signTex = createPillarWayfindingTexture(
          `${hallCode}${idx}`,
          side < 0 ? 'WEST ZONE' : 'EAST ZONE',
          maxAniso
        );
        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(0.42, 0.64),
          new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35, metalness: 0.1 })
        );
        plaque.position.set(side * (hw / 2 - 0.53), 2.55, z);
        plaque.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        hallEnvGroup.add(plaque);
        idx++;
      }
    };
    buildSideWall(-1);
    buildSideWall(1);

    // Back wall structural steel columns with concrete plinths
    for (let x = -hw / 2; x <= hw / 2; x += 12) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.48, hh, 0.48), brushedSteelMat);
      col.position.set(x, hh / 2, -hd / 2 + 0.24);
      col.castShadow = true;
      col.receiveShadow = true;
      hallEnvGroup.add(col);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.65, 0.76), concreteMat);
      plinth.position.set(x, 0.325, -hd / 2 + 0.24);
      hallEnvGroup.add(plinth);
    }

    // Trade-show woven charcoal main aisle carpet runners (always subtly realistic)
    const runnerMatEW = new THREE.MeshStandardMaterial({
      map: pbr.aisleEW,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const runnerEW = new THREE.Mesh(new THREE.PlaneGeometry(hw - 3, 3.8), runnerMatEW);
    runnerEW.rotation.x = -Math.PI / 2;
    runnerEW.position.set(0, 0.014, 1.0);
    runnerEW.receiveShadow = true;
    hallEnvGroup.add(runnerEW);

    const runnerMatNS = new THREE.MeshStandardMaterial({
      map: pbr.aisleNS,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const runnerNS = new THREE.Mesh(new THREE.PlaneGeometry(hd - 3, 4.0), runnerMatNS);
    runnerNS.rotation.x = -Math.PI / 2;
    runnerNS.rotation.z = Math.PI / 2;
    runnerNS.position.set(0, 0.016, 0);
    runnerNS.receiveShadow = true;
    hallEnvGroup.add(runnerNS);

    // Optional green aisle safety overlay in editor mode
    if (showAisles) {
      const aisleMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.16,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const ew = new THREE.Mesh(new THREE.PlaneGeometry(hw - 2, 4.2), aisleMat);
      ew.rotation.x = -Math.PI / 2;
      ew.position.set(0, 0.028, 1.0);
      hallEnvGroup.add(ew);

      const ns = new THREE.Mesh(new THREE.PlaneGeometry(4.4, hd - 2), aisleMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(0, 0.028, 0);
      hallEnvGroup.add(ns);
    }

    // Atrium Reception Desk (veined dark marble top + ribbed oak front + glowing toe-kick)
    const deskBase = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.14, 1.7), dadoMat);
    deskBase.position.set(0, 0.07, 17.5);
    hallEnvGroup.add(deskBase);

    const toeGlow = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.05, 1.74),
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfde68a,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      })
    );
    toeGlow.position.set(0, 0.15, 17.5);
    hallEnvGroup.add(toeGlow);

    const deskBody = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.88, 1.56), slatMat);
    deskBody.position.set(0, 0.6, 17.5);
    deskBody.castShadow = true;
    deskBody.receiveShadow = true;
    hallEnvGroup.add(deskBody);

    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.12, 1.98), marbleMat);
    deskTop.position.set(0, 1.08, 17.5);
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    hallEnvGroup.add(deskTop);

    // Architectural concrete indoor planters with multi-tiered foliage
    const buildPlanter = (px: number, pz: number) => {
      const pot = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.62, 1.5), concreteMat);
      pot.position.set(px, 0.31, pz);
      pot.castShadow = true;
      pot.receiveShadow = true;
      hallEnvGroup.add(pot);

      const soil = new THREE.Mesh(
        new THREE.BoxGeometry(1.32, 0.06, 1.32),
        new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.95 })
      );
      soil.position.set(px, 0.61, pz);
      hallEnvGroup.add(soil);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.09, 0.85, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 })
      );
      trunk.position.set(px, 1.02, pz);
      hallEnvGroup.add(trunk);

      const leafSpecs: Array<[number, number, number, number, number]> = [
        [0, 1.55, 0, 0.56, 0x2f6f4e],
        [-0.3, 1.38, 0.25, 0.4, 0x3b7a57],
        [0.28, 1.42, -0.22, 0.42, 0x285e42],
        [0.12, 1.85, 0.1, 0.36, 0x438760],
      ];
      for (const [ox, oy, oz, rad, col] of leafSpecs) {
        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(rad, 1),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.78, metalness: 0.02 })
        );
        crown.position.set(px + ox, oy, pz + oz);
        crown.castShadow = true;
        hallEnvGroup.add(crown);
      }
    };
    buildPlanter(-5.2, 17.5);
    buildPlanter(5.2, 17.5);
    buildPlanter(-hw / 2 + 2.4, -hd / 2 + 2.4);
    buildPlanter(hw / 2 - 2.4, -hd / 2 + 2.4);

    // Waiting benches with warm oak slats & dark steel legs
    for (const bx of [-4.4, 4.4]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.78), slatMat);
      seat.position.set(bx, 0.45, 2.5);
      seat.castShadow = true;
      seat.receiveShadow = true;
      hallEnvGroup.add(seat);
      for (const lx of [-1.1, 1.1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.68), brushedSteelMat);
        leg.position.set(bx + lx, 0.21, 2.5);
        leg.castShadow = true;
        hallEnvGroup.add(leg);
      }
    }

    // Cutaway Overhead Roof Structure: Steel Trusses, Linear LEDs, Daylight Skylights
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf8fafc,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    const skylightMat = new THREE.MeshStandardMaterial({
      map: pbr.skylight,
      emissiveMap: pbr.skylight,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      side: THREE.FrontSide,
    });
    const roofDeckMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.35,
      side: THREE.FrontSide,
    });

    for (let z = -hd / 2 + 4; z <= hd / 2 - 4; z += 11) {
      // Bottom & top steel truss chords spanning X
      const bottomChord = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.18, 0.22), brushedSteelMat);
      bottomChord.position.set(0, hh - 0.85, z);
      ceilingGroup.add(bottomChord);

      const topChord = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.18, 0.22), brushedSteelMat);
      topChord.position.set(0, hh + 0.05, z);
      ceilingGroup.add(topChord);

      // Vertical truss web struts
      for (let x = -hw / 2 + 3; x <= hw / 2 - 3; x += 6) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.12), brushedSteelMat);
        strut.position.set(x, hh - 0.4, z);
        ceilingGroup.add(strut);
      }

      // Suspended linear LED fixture bar under every truss
      const ledHousing = new THREE.Mesh(new THREE.BoxGeometry(hw - 10, 0.09, 0.26), dadoMat);
      ledHousing.position.set(0, hh - 1.12, z);
      ceilingGroup.add(ledHousing);
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(hw - 10.2, 0.05, 0.18), ledMat);
      ledStrip.position.set(0, hh - 1.16, z);
      ceilingGroup.add(ledStrip);
    }

    // Skylight diffuser bays facing downward (-Y)
    for (let bz = -hd / 2 + 9.5; bz <= hd / 2 - 9.5; bz += 11) {
      const bay = new THREE.Mesh(new THREE.PlaneGeometry(hw - 12, 4.6), skylightMat);
      bay.rotation.x = Math.PI / 2;
      bay.position.set(0, hh + 0.18, bz);
      ceilingGroup.add(bay);
    }

    // Solid dark ceiling surround facing downward (-Y)
    const ceilingDeck = new THREE.Mesh(new THREE.PlaneGeometry(hw, hd), roofDeckMat);
    ceilingDeck.rotation.x = Math.PI / 2;
    ceilingDeck.position.set(0, hh + 0.26, 0);
    ceilingGroup.add(ceilingDeck);
  }, [activeHall, showAisles]);

  // Rebuild dynamic booths (skip rebuilding geometry while actively dragging gizmo so drag stays silky smooth)
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { dynamicGroup, pickables, rigs, boothGroups, transformControls, maxAniso, isSoftGl, shadowTex, pbr, equipmentPbr } = refs;

    if (draggingGizmoRef.current) {
      return;
    }

    transformControls.detach();
    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
    }
    pickables.length = 0;
    rigs.length = 0;
    boothGroups.clear();

    const spatialReport = validateHallSpatialRules(booths, activeHall);
    const errorCodes = new Set(spatialReport.errors.map((e) => e.path));
    const hallBooths = booths.filter((b) => b.hallId === activeHall);

    // Shared booth PBR materials
    const boothWallMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      map: pbr.concrete.map,
      roughnessMap: pbr.concrete.roughnessMap,
      bumpMap: pbr.concrete.bumpMap,
      bumpScale: 0.009,
      roughness: 1.0,
      metalness: 0.04,
    });
    const boothTrussMat = new THREE.MeshStandardMaterial({
      color: 0x263244,
      map: pbr.brushedMetal.map,
      roughnessMap: pbr.brushedMetal.roughnessMap,
      bumpMap: pbr.brushedMetal.bumpMap,
      bumpScale: 0.012,
      roughness: 1.0,
      metalness: 0.85,
    });
    const boothMarbleMat = new THREE.MeshStandardMaterial({
      map: pbr.marble.map,
      roughnessMap: pbr.marble.roughnessMap,
      bumpMap: pbr.marble.bumpMap,
      bumpScale: 0.004,
      roughness: 1.0,
      metalness: 0.16,
    });
    const guardGlassMat = isSoftGl
      ? new THREE.MeshStandardMaterial({
          color: 0xbfdbfe,
          roughness: 0.18,
          metalness: 0.1,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xe0f2fe,
          roughness: 0.08,
          metalness: 0.05,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        });

    for (const booth of hallBooths) {
      const isSelected = booth.id === selectedBoothId;
      const hasError = Array.from(errorCodes).some((p) => p.includes(booth.code));

      const boothRoot = new THREE.Group();
      boothRoot.name = `booth-${booth.code}`;
      boothRoot.userData = { boothId: booth.id };
      boothRoot.position.set(booth.posX, 0, booth.posZ);
      boothRoot.rotation.y = (booth.rotY * Math.PI) / 180;
      dynamicGroup.add(boothRoot);
      boothGroups.set(booth.id, boothRoot);
      pickables.push(boothRoot);

      // Woven loop-pile carpet booth platform
      const platformH = 0.16;
      const platformColor = booth.status === 'Available' ? 0xdbeafe : 0xf1f5f9;
      const platform = new THREE.Mesh(
        new THREE.BoxGeometry(booth.width, platformH, booth.depth),
        new THREE.MeshStandardMaterial({
          color: platformColor,
          map: pbr.carpet.map,
          roughnessMap: pbr.carpet.roughnessMap,
          bumpMap: pbr.carpet.bumpMap,
          bumpScale: 0.012,
          roughness: 1.0,
          metalness: 0.04,
        })
      );
      platform.position.y = platformH / 2;
      platform.receiveShadow = true;
      platform.castShadow = true;
      platform.userData = { boothId: booth.id };
      boothRoot.add(platform);

      // Beveled edge trim around all 4 sides
      const trimMat = new THREE.MeshStandardMaterial({
        color: hasError ? 0xdc2626 : isSelected ? 0x1d4ed8 : new THREE.Color(booth.accentColor),
        roughness: 0.32,
        metalness: 0.38,
      });
      const trimFront = new THREE.Mesh(new THREE.BoxGeometry(booth.width + 0.06, 0.06, 0.12), trimMat);
      trimFront.position.set(0, platformH + 0.01, booth.depth / 2 - 0.04);
      boothRoot.add(trimFront);
      const trimBack = trimFront.clone();
      trimBack.position.z = -booth.depth / 2 + 0.04;
      boothRoot.add(trimBack);
      const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, booth.depth + 0.06), trimMat);
      trimLeft.position.set(-booth.width / 2 + 0.04, platformH + 0.01, 0);
      boothRoot.add(trimLeft);
      const trimRight = trimLeft.clone();
      trimRight.position.x = booth.width / 2 - 0.04;
      boothRoot.add(trimRight);

      const contact = new THREE.Mesh(
        new THREE.PlaneGeometry(booth.width * 1.14, booth.depth * 1.14),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.58 })
      );
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.01;
      boothRoot.add(contact);

      const backH = Math.min(booth.height - 0.5, 4.2);
      if (booth.width >= 3) {
        const wallW = booth.width - 0.2;
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(wallW, backH, 0.22),
          boothWallMat
        );
        wall.position.set(0, platformH + backH / 2, -booth.depth / 2 + 0.25);
        wall.castShadow = true;
        wall.receiveShadow = true;
        boothRoot.add(wall);

        // Recessed brushed-metal bezel frame + backlit LED screen + warm soffit light bar
        const screenW = Math.min(wallW * 0.72, 6.2);
        const screenH = Math.min(backH * 0.6, 3.0);
        const bezel = new THREE.Mesh(
          new THREE.BoxGeometry(screenW + 0.22, screenH + 0.22, 0.08),
          boothTrussMat
        );
        bezel.position.set(0, platformH + backH * 0.52, -booth.depth / 2 + 0.36);
        boothRoot.add(bezel);

        const scrTex = createScreenTexture(booth.screenHeadline, booth.tagline, booth.accentColor, maxAniso);
        const screenMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(screenW, screenH),
          new THREE.MeshStandardMaterial({
            map: scrTex,
            emissiveMap: scrTex,
            emissive: 0xffffff,
            emissiveIntensity: 0.24,
            roughness: 0.22,
            metalness: 0.12,
          })
        );
        screenMesh.position.set(0, platformH + backH * 0.52, -booth.depth / 2 + 0.41);
        boothRoot.add(screenMesh);

        const soffitBar = new THREE.Mesh(
          new THREE.BoxGeometry(screenW * 0.9, 0.045, 0.08),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xfef3c7,
            emissiveIntensity: 0.95,
            roughness: 0.25,
          })
        );
        soffitBar.position.set(0, platformH + backH * 0.52 + screenH / 2 + 0.26, -booth.depth / 2 + 0.42);
        boothRoot.add(soffitBar);

        if (booth.width >= 6) {
          const trussH = booth.height - 0.35;
          for (const px of [-booth.width / 2 + 0.28, booth.width / 2 - 0.28]) {
            const pillar = new THREE.Mesh(
              new THREE.BoxGeometry(0.24, trussH, 0.24),
              boothTrussMat
            );
            pillar.position.set(px, platformH + trussH / 2, booth.depth / 2 - 0.28);
            pillar.castShadow = true;
            boothRoot.add(pillar);
          }

          const signTex = createBoothSignTexture(booth.code, booth.companyName, booth.accentColor, maxAniso);
          const fascia = new THREE.Mesh(
            new THREE.BoxGeometry(booth.width - 0.1, 0.72, 0.26),
            [
              boothTrussMat,
              boothTrussMat,
              boothTrussMat,
              boothTrussMat,
              new THREE.MeshStandardMaterial({
                map: signTex,
                emissiveMap: signTex,
                emissive: 0xffffff,
                emissiveIntensity: 0.26,
                roughness: 0.28,
                metalness: 0.12,
              }),
              boothTrussMat,
            ]
          );
          fascia.position.set(0, platformH + trussH - 0.22, booth.depth / 2 - 0.28);
          fascia.castShadow = true;
          boothRoot.add(fascia);

          // Upgraded booth reception counter (dark marble top + accent front panel)
          const cw = Math.min(2.4, booth.width * 0.28);
          const counterBody = new THREE.Mesh(
            new THREE.BoxGeometry(cw, 0.9, 0.62),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.32 })
          );
          counterBody.position.set(-booth.width * 0.28, platformH + 0.45, booth.depth / 2 - 0.95);
          counterBody.castShadow = true;
          boothRoot.add(counterBody);

          const counterStrip = new THREE.Mesh(
            new THREE.BoxGeometry(cw + 0.02, 0.16, 0.04),
            new THREE.MeshStandardMaterial({ color: booth.accentColor, roughness: 0.32, metalness: 0.25 })
          );
          counterStrip.position.set(-booth.width * 0.28, platformH + 0.56, booth.depth / 2 - 0.63);
          boothRoot.add(counterStrip);

          const counterTop = new THREE.Mesh(
            new THREE.BoxGeometry(cw + 0.14, 0.08, 0.74),
            boothMarbleMat
          );
          counterTop.position.set(-booth.width * 0.28, platformH + 0.94, booth.depth / 2 - 0.95);
          counterTop.castShadow = true;
          boothRoot.add(counterTop);
        }

        // Clearcoat glass corner guardrails on L / XL booths
        if (booth.width >= 9) {
          for (const side of [-1, 1] as const) {
            const glassRail = new THREE.Mesh(
              new THREE.BoxGeometry(0.05, 1.0, booth.depth * 0.45),
              guardGlassMat
            );
            glassRail.position.set(
              side * (booth.width / 2 - 0.08),
              platformH + 0.5,
              -booth.depth * 0.22
            );
            glassRail.renderOrder = 2;
            boothRoot.add(glassRail);

            const railCap = new THREE.Mesh(
              new THREE.BoxGeometry(0.09, 0.05, booth.depth * 0.46),
              boothTrussMat
            );
            railCap.position.set(
              side * (booth.width / 2 - 0.08),
              platformH + 1.01,
              -booth.depth * 0.22
            );
            boothRoot.add(railCap);
          }
        }
      }

      // Check if this booth has a local GLB/glTF preview uploaded
      const hasCustomGlb =
        customGlb && customGlb.boothId === booth.id && loadedGlbCacheRef.current?.url === customGlb.url;

      if (hasCustomGlb && loadedGlbCacheRef.current) {
        const cloned = loadedGlbCacheRef.current.root.clone(true);
        cloned.scale.setScalar(customGlb.scale);
        cloned.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(cloned);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        // Ground bottom-center flush on booth platform
        cloned.position.set(
          booth.equipmentOffsetX - center.x,
          platformH - box.min.y,
          booth.equipmentOffsetZ - center.z
        );
        boothRoot.add(cloned);

        const fitsBooth =
          size.x <= booth.width - 0.4 &&
          size.z <= booth.depth - 0.4 &&
          size.y <= booth.height - 0.2;

        // Show bounding box around uploaded GLB
        const glbBox = new THREE.BoxHelper(cloned, fitsBooth ? 0x0f766e : 0xdc2626);
        boothRoot.add(glbBox);

        onGlbMeasuredRef.current?.({
          fileName: customGlb.fileName,
          width: Number(size.x.toFixed(2)),
          depth: Number(size.z.toFixed(2)),
          height: Number(size.y.toFixed(2)),
          triangles: loadedGlbCacheRef.current.triangles,
          fitsBooth,
        });
      } else if (booth.equipmentKind !== 'empty') {
        const eqScale =
          booth.tier === 'S' ? 0.85 : booth.tier === 'M' ? 0.95 : booth.tier === 'L' ? 1.05 : 1.15;
        const built = buildCompositeEquipment(
          booth.equipmentKind,
          booth.accentColor,
          eqScale,
          isSoftGl,
          equipmentPbr
        );
        built.group.position.set(booth.equipmentOffsetX, platformH, booth.equipmentOffsetZ);
        boothRoot.add(built.group);
        if (built.rig) {
          rigs.push({ rig: built.rig, boothAnimActive: booth.animationActive });
        }
      }

      if (showBounds || isSelected || hasError) {
        const boxGeo = new THREE.BoxGeometry(booth.width, booth.height, booth.depth);
        const edges = new THREE.EdgesGeometry(boxGeo);
        const line = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({
            color: hasError ? 0xdc2626 : isSelected ? 0x1d4ed8 : 0x64748b,
            transparent: true,
            opacity: hasError ? 0.95 : isSelected ? 0.9 : 0.45,
          })
        );
        line.position.y = booth.height / 2;
        boothRoot.add(line);
      }

      if (showAnchors) {
        const entryPin = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 0.55, 8),
          new THREE.MeshBasicMaterial({ color: 0x1d4ed8 })
        );
        entryPin.rotation.x = Math.PI / 2;
        entryPin.position.set(0, 0.45, booth.depth / 2 + 0.35);
        boothRoot.add(entryPin);

        const agentRing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36, 0.36, 0.06, 20),
          new THREE.MeshBasicMaterial({ color: 0x0f766e })
        );
        agentRing.position.set(booth.width * 0.28, platformH + 0.04, booth.depth / 2 - 1.0);
        boothRoot.add(agentRing);

        const agentPost = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 1.45, 8),
          new THREE.MeshBasicMaterial({ color: 0x0f766e })
        );
        agentPost.position.set(booth.width * 0.28, platformH + 0.78, booth.depth / 2 - 1.0);
        boothRoot.add(agentPost);
      }
    }

    // Re-attach TransformControls gizmo in editor mode
    if (mode === 'editor' && gizmoMode !== 'select' && selectedBoothId) {
      const targetGroup = boothGroups.get(selectedBoothId);
      if (targetGroup) {
        transformControls.setMode(gizmoMode);
        if (gizmoMode === 'translate') {
          transformControls.showX = true;
          transformControls.showY = false;
          transformControls.showZ = true;
          transformControls.setTranslationSnap(snapEnabled ? 0.5 : null);
        } else {
          transformControls.showX = false;
          transformControls.showY = true;
          transformControls.showZ = false;
          transformControls.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(15) : null);
        }
        transformControls.attach(targetGroup);
      }
    }
  }, [booths, activeHall, selectedBoothId, showBounds, showAnchors, mode, gizmoMode, snapEnabled, customGlb, glbCacheTick]);

  // Camera presets
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (cameraPreset === 'top') {
      refs.controls.enabled = true;
      refs.cameraGoal = {
        pos: new THREE.Vector3(0, 62, 0.01),
        target: new THREE.Vector3(0, 0, 0),
      };
    } else if (cameraPreset === 'walk') {
      refs.cameraGoal = null;
      refs.controls.enabled = false;
      const hall = HALL_SPECS[activeHall];
      refs.camera.position.set(0, 1.68, hall.depth / 2 - 4);
      walkStateRef.current.yaw = 0;
      walkStateRef.current.pitch = -0.04;
    } else {
      refs.controls.enabled = true;
      refs.cameraGoal = {
        pos: new THREE.Vector3(0, 25, 38),
        target: new THREE.Vector3(0, 1.2, -2),
      };
    }
  }, [cameraPreset, activeHall]);

  // Minimap click-to-teleport handler
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || !teleportTarget) return;
    if (cameraPresetRef.current === 'walk') {
      refs.camera.position.set(teleportTarget.x, 1.68, teleportTarget.z);
      if (typeof teleportTarget.yaw === 'number') {
        walkStateRef.current.yaw = teleportTarget.yaw;
      }
      walkStateRef.current.pitch = -0.04;
    } else if (cameraPresetRef.current === 'top') {
      refs.cameraGoal = {
        pos: new THREE.Vector3(teleportTarget.x, 54, teleportTarget.z + 0.01),
        target: new THREE.Vector3(teleportTarget.x, 0, teleportTarget.z),
      };
    } else {
      const yaw = teleportTarget.yaw ?? 0;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      refs.cameraGoal = {
        pos: new THREE.Vector3(teleportTarget.x - fx * 6, 7.5, teleportTarget.z - fz * 6),
        target: new THREE.Vector3(teleportTarget.x + fx * 6, 1.6, teleportTarget.z + fz * 6),
      };
    }
  }, [teleportTarget]);

  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || !selectedBoothId || draggingGizmoRef.current || mode === 'editor') return;
    if (cameraPresetRef.current === 'walk') return;
    const b = booths.find((x) => x.id === selectedBoothId && x.hallId === activeHall);
    if (!b || cameraPreset === 'top') return;
    const dist = Math.max(b.width * 1.15, 11);
    const rad = (b.rotY * Math.PI) / 180;
    const fx = Math.sin(rad);
    const fz = Math.cos(rad);
    refs.cameraGoal = {
      pos: new THREE.Vector3(b.posX + fx * dist + 4, Math.max(6.2, b.height * 1.15), b.posZ + fz * dist),
      target: new THREE.Vector3(b.posX, 1.9, b.posZ),
    };
  }, [selectedBoothId, activeHall, mode]);

  return (
    <div className="relative w-full h-full min-h-[420px] overflow-hidden bg-[#EEF2F6]">
      <div ref={mountRef} className="w-full h-full" />

      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-800 z-20">
          <div className="text-center max-w-sm px-6">
            <p className="font-display font-semibold text-base">{t('WebGL 上下文已暂停', 'WebGL context paused')}</p>
            <p className="text-sm text-slate-500 mt-1">
              {t('正在等待 GPU 恢复渲染，展厅空间数据已安全保留。', 'Waiting for GPU recovery. Scene state is preserved.')}
            </p>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2 text-xs text-slate-600 font-mono bg-white/90 px-3 py-1.5 border border-slate-200 rounded-md">
        <span>{HALL_SPECS[activeHall].name}</span>
        <span className="text-slate-300">|</span>
        <span>
          {cameraPreset === 'walk'
            ? t('WASD / 方向键移动 · 拖拽转头 · Q/E 旋转', 'WASD / Arrows move · Drag look · Q/E turn')
            : 'RH · Y-up · +Z fwd · 1u = 1m'}
        </span>
      </div>

      {showControlsDock && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 max-w-[94vw]">
          <div className="flex flex-col items-center">
            <button
              onClick={() => setDockCollapsed((c) => !c)}
              className="mb-1.5 flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-t-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {dockCollapsed ? t('展开控制栏', 'Show Controls') : t('隐藏控制栏', 'Hide Controls')}
            </button>

            {!dockCollapsed && (
              <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg shadow-sm">
                {onChangeHall && (
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                    {(['hall-a', 'hall-b'] as HallId[]).map((hid) => (
                      <button
                        key={hid}
                        onClick={() => onChangeHall(hid)}
                        className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activeHall === hid ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {HALL_SPECS[hid].name}
                      </button>
                    ))}
                  </div>
                )}

                <div className="h-5 w-px bg-slate-200 hidden sm:block" />

                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                  <button
                    onClick={() => setCameraPreset('overview')}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraPreset === 'overview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Move3d className="w-3.5 h-3.5" />
                    {t('总览', 'Overview')}
                  </button>
                  <button
                    onClick={() => setCameraPreset('walk')}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraPreset === 'walk' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {t('第一人称漫游', 'WASD Walk')}
                  </button>
                  <button
                    onClick={() => setCameraPreset('top')}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraPreset === 'top' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Grid className="w-3.5 h-3.5" />
                    {t('平面图', 'Plan')}
                  </button>
                </div>

                <div className="h-5 w-px bg-slate-200 hidden sm:block" />

                <button
                  onClick={() => setShowBounds((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showBounds ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  {t('边界框', 'Bounds')}
                </button>
                <button
                  onClick={() => setShowAnchors((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showAnchors ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  {t('锚点', 'Anchors')}
                </button>
                <button
                  onClick={() => setShowAisles((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showAisles ? 'border-emerald-700 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {showAisles ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {t('通道', 'Aisles')}
                </button>

                <button
                  onClick={() => setAnimRunning((v) => !v)}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {animRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {animRunning ? t('暂停', 'Pause') : t('播放', 'Play')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

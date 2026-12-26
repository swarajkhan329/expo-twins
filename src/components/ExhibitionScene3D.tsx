import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, Grid, Layers, Move3d, Compass, ChevronDown, ChevronUp, Play, Pause, Scan, Sparkles, RotateCcw } from 'lucide-react';
import { BoothData, HALL_SPECS, HallId, HallSpec } from '../types/pureexpo';
import { buildCompositeEquipment, AnimatedRig, EquipmentPBRAssets } from '../three/equipmentBuilders';
import { buildOutdoorPark, OutdoorParkHandle } from '../three/outdoorPark';
import {
  AtmosphereSettings,
  AtmosphereTint,
  DEFAULT_ATMOSPHERE_SETTINGS,
  HallAtmosphereHandle,
  buildHallAtmosphere,
} from '../three/hallAtmosphere';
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
  createForLeaseStandTexture,
  createHallFloorPBRSet,
  createHallWallLogoTexture,
  createHazardTapeTexture,
  createPillarWayfindingTexture,
  createPlaceholderFloorTexture,
  createPlanLabelTexture,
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
  hallSpecs?: Record<HallId, HallSpec>;
  multiHallMode?: boolean;
  onToggleMultiHall?: () => void;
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
  onOpenAR?: () => void;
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
  hallSpecs,
  multiHallMode = false,
  onToggleMultiHall,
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
  onOpenAR,
}) => {
  const effectiveHallSpecs = hallSpecs ?? HALL_SPECS;
  const { t } = useLang();
  const mountRef = useRef<HTMLDivElement>(null);
  const [showBounds, setShowBounds] = useState(mode === 'editor');
  const [showAnchors, setShowAnchors] = useState(mode === 'editor');
  const [showAisles, setShowAisles] = useState(mode === 'editor');
  const [animRunning, setAnimRunning] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showAtmoPanel, setShowAtmoPanel] = useState(false);
  const [atmosphere, setAtmosphere] = useState<AtmosphereSettings>(() => {
    try {
      const raw = localStorage.getItem('pureexpo_atmosphere_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...DEFAULT_ATMOSPHERE_SETTINGS, ...parsed };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_ATMOSPHERE_SETTINGS;
  });
  const [cameraPreset, setCameraPreset] = useState<'overview' | 'walk' | 'top'>(
    cameraModeOverride === 'top' ? 'top' : mode === 'editor' ? 'top' : 'overview'
  );
  const [webglLost, setWebglLost] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('pureexpo_atmosphere_v1', JSON.stringify(atmosphere));
    } catch {
      // ignore storage errors
    }
  }, [atmosphere]);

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

  const atmosphereRef = useRef(atmosphere);
  atmosphereRef.current = atmosphere;

  const cameraPresetRef = useRef(cameraPreset);
  cameraPresetRef.current = cameraPreset;

  const activeHallRef = useRef(activeHall);
  activeHallRef.current = activeHall;

  const onChangeHallRef = useRef(onChangeHall);
  onChangeHallRef.current = onChangeHall;

  const hallSpecsRef = useRef(effectiveHallSpecs);
  hallSpecsRef.current = effectiveHallSpecs;

  const multiHallModeRef = useRef(multiHallMode);
  multiHallModeRef.current = multiHallMode;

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
    planOverlayGroup: THREE.Group;
    hallEnvGroup: THREE.Group;
    ceilingGroup: THREE.Group;
    atmosphereGroup: THREE.Group;
    outdoorGroup: THREE.Group;
    outdoorParks: OutdoorParkHandle[];
    atmospheres: HallAtmosphereHandle[];
    planTextures: THREE.CanvasTexture[];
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
      placeholderAvailFloor: THREE.CanvasTexture;
      placeholderResvFloor: THREE.CanvasTexture;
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
    scene.background = new THREE.Color(0xdcebf7);
    scene.fog = new THREE.Fog(0xdcebf7, 260, 760);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 1400);
    camera.position.set(0, 58, 134);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 8;
    controls.maxDistance = 500;
    controls.target.set(0, 4, 14);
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
      const boothHallId = (obj.userData.hallId as HallId) || activeHallRef.current;
      const originX = Number(obj.userData.originX ?? 0);
      const originZ = Number(obj.userData.originZ ?? 0);
      // Enforce grounded Y=0 and clamp to owning hall + south outdoor plaza footprint
      const spec = hallSpecsRef.current[boothHallId];
      const maxDragX = spec.width / 2 - 2;
      const minDragZ = -(spec.depth / 2 - 2);
      const maxDragZ = spec.depth / 2 + spec.plazaDepth - 3;
      obj.position.y = 0;
      const localX = Math.max(-maxDragX, Math.min(maxDragX, Number((obj.position.x - originX).toFixed(1))));
      const localZ = Math.max(minDragZ, Math.min(maxDragZ, Number((obj.position.z - originZ).toFixed(1))));
      obj.position.x = originX + localX;
      obj.position.z = originZ + localZ;

      if (transformControls.mode === 'translate') {
        onDragTransformRef.current?.(boothId, { posX: localX, posZ: localZ });
      } else if (transformControls.mode === 'rotate') {
        const rawDeg = (obj.rotation.y * 180) / Math.PI;
        const normalizedDeg = ((Math.round(rawDeg) % 360) + 360) % 360;
        onDragTransformRef.current?.(boothId, { rotY: normalizedDeg });
      }
    });

    const hemi = new THREE.HemisphereLight(0x90cdf4, 0x6b8e55, 1.0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.75);
    keyLight.position.set(65, 92, 85);
    if (!isSoftGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -96;
      keyLight.shadow.camera.right = 96;
      keyLight.shadow.camera.top = 96;
      keyLight.shadow.camera.bottom = -96;
      keyLight.shadow.camera.near = 10;
      keyLight.shadow.camera.far = 290;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.035;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.72);
    rimLight.position.set(-55, 34, -48);
    scene.add(rimLight);

    // Subtle interior atrium fill lights for metallic specular sparkle (no shadows)
    const atriumFill1 = new THREE.PointLight(0xfff7ed, 36, 95, 1.25);
    atriumFill1.position.set(-28, 11.5, 10);
    scene.add(atriumFill1);
    const atriumFill2 = new THREE.PointLight(0xe0f2fe, 36, 95, 1.25);
    atriumFill2.position.set(28, 11.5, -10);
    scene.add(atriumFill2);

    const outdoorGroup = new THREE.Group();
    outdoorGroup.name = 'outdoor-park-campus';
    scene.add(outdoorGroup);

    const hallEnvGroup = new THREE.Group();
    hallEnvGroup.name = 'hall-environment';
    scene.add(hallEnvGroup);

    const ceilingGroup = new THREE.Group();
    ceilingGroup.name = 'hall-ceiling-cutaway';
    scene.add(ceilingGroup);

    const atmosphereGroup = new THREE.Group();
    atmosphereGroup.name = 'hall-atmospheres';
    scene.add(atmosphereGroup);

    const dynamicGroup = new THREE.Group();
    dynamicGroup.name = 'dynamic-booths';
    scene.add(dynamicGroup);

    const planOverlayGroup = new THREE.Group();
    planOverlayGroup.name = 'plan-view-labels';
    planOverlayGroup.visible = false;
    scene.add(planOverlayGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const shadowTex = createContactShadowTexture();

    // Generate paired PBR texture sets once and share across hall & booths
    const floor = createHallFloorPBRSet(maxAniso);
    floor.map.repeat.set(22, 16);
    floor.roughnessMap.repeat.set(22, 16);
    floor.bumpMap.repeat.set(22, 16);
    const concrete = createConcreteWallPBRSet(maxAniso);
    const slat = createAcousticSlatPBRSet(maxAniso, 14, 1);
    const brushedMetal = createBrushedMetalPBRSet(maxAniso);
    const carpet = createBoothCarpetPBRSet(maxAniso);
    const marble = createDarkMarblePBRSet(maxAniso);
    const powderCoatBump = createPowderCoatBump(maxAniso);
    const aisleEW = createAisleCarpetTexture(maxAniso, 16);
    const aisleNS = createAisleCarpetTexture(maxAniso, 12);
    const hazardTape = createHazardTapeTexture(maxAniso, 6);
    const skylight = createSkylightTexture(maxAniso);
    const placeholderAvailFloor = createPlaceholderFloorTexture('Available', maxAniso);
    const placeholderResvFloor = createPlaceholderFloorTexture('Reserved', maxAniso);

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
      placeholderAvailFloor,
      placeholderResvFloor,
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
      planOverlayGroup,
      hallEnvGroup,
      ceilingGroup,
      atmosphereGroup,
      outdoorGroup,
      outdoorParks: [],
      atmospheres: [],
      planTextures: [],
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
          const hitHallId = obj.userData.hallId as HallId | undefined;
          if (hitHallId && hitHallId !== activeHallRef.current) {
            onChangeHallRef.current?.(hitHallId);
          }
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
            const specs = hallSpecsRef.current;
            if (multiHallModeRef.current) {
              let minX = Infinity;
              let maxX = -Infinity;
              let minZ = Infinity;
              let maxZ = -Infinity;
              for (const hid of ['hall-a', 'hall-b'] as HallId[]) {
                const h = specs[hid];
                if (!h.enabled) continue;
                minX = Math.min(minX, h.originX - h.width / 2);
                maxX = Math.max(maxX, h.originX + h.width / 2);
                minZ = Math.min(minZ, h.originZ - h.depth / 2);
                maxZ = Math.max(maxZ, h.originZ + h.depth / 2 + h.plazaDepth);
              }
              camera.position.x = Math.max(minX + 1.5, Math.min(maxX - 1.5, camera.position.x + dx));
              camera.position.z = Math.max(minZ + 1.5, Math.min(maxZ - 4, camera.position.z + dz));
            } else {
              const hall = specs[activeHallRef.current];
              camera.position.x = Math.max(-hall.width / 2 + 1.5, Math.min(hall.width / 2 - 1.5, camera.position.x + dx));
              camera.position.z = Math.max(
                -hall.depth / 2 + 1.5,
                Math.min(hall.depth / 2 + hall.plazaDepth - 4, camera.position.z + dz)
              );
            }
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

        // Architectural cutaway: show full barrel-vault roof trusses & skylights inside/under crown height
        const activeCrown = hallSpecsRef.current[activeHallRef.current].crownHeight;
        refs.ceilingGroup.visible =
          cameraPresetRef.current === 'walk' ||
          camera.position.y < activeCrown - 0.5;

        // Top-down Plan View: show crisp north-up exhibitor name & icon roof placards
        const isPlanView = cameraPresetRef.current === 'top' || camera.position.y > 108;
        refs.planOverlayGroup.visible = isPlanView;

        // Atmospheric floating dust motes & volumetric skylight shafts
        const atmoFade = isPlanView
          ? 0
          : cameraPresetRef.current === 'walk' || camera.position.y < activeCrown
            ? 1.0
            : Math.max(0.28, Math.min(1.0, 1.0 - (camera.position.y - activeCrown) / 95));
        const atmoSettings = atmosphereRef.current;
        for (const a of refs.atmospheres) {
          a.update(elapsed, atmoSettings, atmoFade);
        }

        for (const p of refs.outdoorParks) {
          p.update(elapsed);
        }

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
      placeholderAvailFloor.dispose();
      placeholderResvFloor.dispose();
      if (sceneRefs.current) {
        for (const p of sceneRefs.current.outdoorParks) p.dispose();
        for (const a of sceneRefs.current.atmospheres) a.dispose();
        for (const tx of sceneRefs.current.planTextures) tx.dispose();
      }
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Build static architectural hall shell(s) with paired PBR textures, glazed concourse bridge & cutaway roof
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { hallEnvGroup, ceilingGroup, atmosphereGroup, outdoorGroup, maxAniso, isSoftGl, pbr } = refs;
    while (hallEnvGroup.children.length > 0) {
      hallEnvGroup.remove(hallEnvGroup.children[0]);
    }
    while (ceilingGroup.children.length > 0) {
      ceilingGroup.remove(ceilingGroup.children[0]);
    }
    for (const oldAtmo of refs.atmospheres) {
      atmosphereGroup.remove(oldAtmo.group);
      oldAtmo.dispose();
    }
    refs.atmospheres = [];
    for (const oldPark of refs.outdoorParks) {
      outdoorGroup.remove(oldPark.group);
      oldPark.dispose();
    }
    refs.outdoorParks = [];

    const visibleHallIds: HallId[] = multiHallMode
      ? (['hall-a', 'hall-b'] as HallId[]).filter((id) => effectiveHallSpecs[id].enabled)
      : [activeHall];

    const buildSingleHallAt = (
      hid: HallId,
      ox: number,
      oz: number,
      includeLandscape: boolean,
      includeRingRoad: boolean
    ) => {
      const hall = effectiveHallSpecs[hid];
      const hw = hall.width;
      const hd = hall.depth;
      const hh = hall.height;
      const ch = hall.crownHeight;
      const rise = ch - hh;
      const archY = (x: number) => hh + rise * (1 - Math.pow(x / (hw / 2), 2));
      const hallCode = hid === 'hall-a' ? 'A' : 'B';

      const hallRoot = new THREE.Group();
      hallRoot.position.set(ox, 0, oz);
      hallEnvGroup.add(hallRoot);

      const ceilRoot = new THREE.Group();
      ceilRoot.position.set(ox, 0, oz);
      ceilingGroup.add(ceilRoot);

      // Build outdoor convention park, daylight sky dome (first enabled hall), twin reflecting pools, canopy & curtain wall
      const park = buildOutdoorPark({
        hallWidth: hw,
        hallDepth: hd,
        hallWallHeight: hh,
        hallCrownHeight: ch,
        plazaDepth: hall.plazaDepth,
        hallCode: `HALL ${hallCode}`,
        maxAnisotropy: maxAniso,
        isSoftwareGl: isSoftGl,
        includeLandscape,
        includeRingRoad,
      });
      park.group.position.set(ox, 0, oz);
      outdoorGroup.add(park.group);
      refs.outdoorParks.push(park);

      const atmo = buildHallAtmosphere({
        hallWidth: hw,
        hallDepth: hd,
        hallCrownHeight: ch,
      });
      atmo.group.position.set(ox, 0, oz);
      atmosphereGroup.add(atmo.group);
      refs.atmospheres.push(atmo);

      const hallEnvLocal = hallRoot;
      const ceilingLocal = ceilRoot;

      // Helper: build downward-facing curved vault strip along Z (FrontSide normal points -Y into hall)
      const buildVaultStripGeometry = (xStart: number, xEnd: number, zStart: number, zEnd: number, segs: number, yOffset = 0) => {
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        for (let i = 0; i <= segs; i++) {
          const tSeg = i / segs;
          const x = xStart + (xEnd - xStart) * tSeg;
          const y = archY(x) + yOffset;
          positions.push(x, y, zStart);
          uvs.push(tSeg, 0);
          positions.push(x, y, zEnd);
          uvs.push(tSeg, 1);
        }
        for (let i = 0; i < segs; i++) {
          const v0 = i * 2;
          const v1 = v0 + 2;
          const v2 = v0 + 1;
          const v3 = v0 + 3;
          indices.push(v0, v1, v2, v1, v3, v2);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      };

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
    hallEnvLocal.add(floorMesh);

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
      emissiveIntensity: 0.42,
      roughness: 0.2,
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

    // Arched back gable wall (closes cleanly to 15m barrel vault crown)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-hw / 2, 0);
    gableShape.lineTo(hw / 2, 0);
    gableShape.lineTo(hw / 2, hh);
    const gableSegs = 32;
    for (let i = gableSegs - 1; i >= 0; i--) {
      const gx = -hw / 2 + (hw * i) / gableSegs;
      gableShape.lineTo(gx, archY(gx));
    }
    gableShape.closePath();

    const gableGeo = new THREE.ShapeGeometry(gableShape);
    const gPos = gableGeo.attributes.position;
    const gUv = gableGeo.attributes.uv;
    for (let i = 0; i < gPos.count; i++) {
      gUv.setXY(i, (gPos.getX(i) + hw / 2) / 14, gPos.getY(i) / 10);
    }
    gUv.needsUpdate = true;

    const backWall = new THREE.Mesh(gableGeo, concreteMat);
    backWall.position.set(0, 0, -hd / 2);
    backWall.receiveShadow = true;
    hallEnvLocal.add(backWall);

    // Subtle exterior shell backing behind gable wall so no thin edges show
    const backWallBacking = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, 0.5), concreteMat);
    backWallBacking.position.set(0, hh / 2, -hd / 2 - 0.3);
    hallEnvLocal.add(backWallBacking);

    const backDado = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.75, 0.14), dadoMat);
    backDado.position.set(0, 0.375, -hd / 2 + 0.06);
    hallEnvLocal.add(backDado);

    const logoFrame = new THREE.Mesh(new THREE.BoxGeometry(28.6, 7.5, 0.18), brushedSteelMat);
    logoFrame.position.set(0, 5.6, -hd / 2 + 0.08);
    hallEnvLocal.add(logoFrame);

    const logoTex = createHallWallLogoTexture(hall.name, hall.subtitle, maxAniso);
    const logoBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 7),
      new THREE.MeshStandardMaterial({
        map: logoTex,
        emissiveMap: logoTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.2,
        roughness: 0.4,
        metalness: 0.08,
      })
    );
    logoBoard.position.set(0, 5.6, -hd / 2 + 0.19);
    hallEnvLocal.add(logoBoard);

    // Arched transom accent lights on back gable above logo
    for (const ax of [-22, 0, 22]) {
      const archWinH = Math.max(0.9, archY(ax) - 10.6);
      const transom = new THREE.Mesh(new THREE.PlaneGeometry(16, archWinH), clerestoryMat);
      transom.position.set(ax, 10.2 + archWinH / 2, -hd / 2 + 0.05);
      hallEnvLocal.add(transom);
    }

    // Side walls (10m tall: concrete base + acoustic slatted oak + upper clerestory daylight ribbon)
    const buildSideWall = (side: -1 | 1) => {
      const wx = side * (hw / 2 + 0.25);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, hh, hd), concreteMat);
      base.position.set(wx, hh / 2, 0);
      base.receiveShadow = true;
      hallEnvLocal.add(base);

      const dado = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.7, hd), dadoMat);
      dado.position.set(side * (hw / 2 - 0.04), 0.35, 0);
      hallEnvLocal.add(dado);

      const slatPanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 6.2, hd - 2), slatMat);
      slatPanel.position.set(side * (hw / 2 - 0.04), 3.7, 0);
      slatPanel.receiveShadow = true;
      hallEnvLocal.add(slatPanel);

      const clerestory = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.0, hd - 2), clerestoryMat);
      clerestory.position.set(side * (hw / 2 - 0.04), 8.4, 0);
      hallEnvLocal.add(clerestory);

      // Perimeter steel eave beam at top of 10m side wall (vault arch spring line)
      const eave = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, hd), brushedSteelMat);
      eave.position.set(side * (hw / 2 - 0.24), hh - 0.24, 0);
      hallEnvLocal.add(eave);

      // Structural steel columns every 14m along Z with zone wayfinding signage
      let idx = 1;
      for (let z = -hd / 2 + 8; z <= hd / 2 - 8; z += 14) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.68, hh, 0.68), brushedSteelMat);
        col.position.set(side * (hw / 2 - 0.36), hh / 2, z);
        col.castShadow = true;
        col.receiveShadow = true;
        hallEnvLocal.add(col);

        const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.8, 1.05), concreteMat);
        plinth.position.set(side * (hw / 2 - 0.36), 0.4, z);
        hallEnvLocal.add(plinth);

        const signTex = createPillarWayfindingTexture(
          `${hallCode}${idx}`,
          side < 0 ? 'WEST ZONE' : 'EAST ZONE',
          maxAniso
        );
        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(0.56, 0.82),
          new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35, metalness: 0.1 })
        );
        plaque.position.set(side * (hw / 2 - 0.72), 3.2, z);
        plaque.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        hallEnvLocal.add(plaque);
        idx++;
      }
    };
    buildSideWall(-1);
    buildSideWall(1);

    // Back wall structural steel columns rising cleanly into the vault arch
    for (let x = -hw / 2; x <= hw / 2; x += 14) {
      const colH = archY(x);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, colH, 0.62), brushedSteelMat);
      col.position.set(x, colH / 2, -hd / 2 + 0.32);
      col.castShadow = true;
      col.receiveShadow = true;
      hallEnvLocal.add(col);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.95), concreteMat);
      plinth.position.set(x, 0.375, -hd / 2 + 0.32);
      hallEnvLocal.add(plinth);
    }

    // Trade-show woven charcoal main aisle carpet runners
    const runnerMatEW = new THREE.MeshStandardMaterial({
      map: pbr.aisleEW,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const runnerEW = new THREE.Mesh(new THREE.PlaneGeometry(hw - 4, 5.2), runnerMatEW);
    runnerEW.rotation.x = -Math.PI / 2;
    runnerEW.position.set(0, 0.014, 0);
    runnerEW.receiveShadow = true;
    hallEnvLocal.add(runnerEW);

    const runnerMatNS = new THREE.MeshStandardMaterial({
      map: pbr.aisleNS,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const runnerNS = new THREE.Mesh(new THREE.PlaneGeometry(hd - 4, 5.2), runnerMatNS);
    runnerNS.rotation.x = -Math.PI / 2;
    runnerNS.rotation.z = Math.PI / 2;
    runnerNS.position.set(0, 0.016, 0);
    runnerNS.receiveShadow = true;
    hallEnvLocal.add(runnerNS);

    // Secondary west & east longitudinal aisle carpet strips separating flagship islands from side rows
    for (const sx of [-26, 26]) {
      const subRunner = new THREE.Mesh(new THREE.PlaneGeometry(hd - 14, 3.6), runnerMatNS);
      subRunner.rotation.x = -Math.PI / 2;
      subRunner.rotation.z = Math.PI / 2;
      subRunner.position.set(sx, 0.013, 0);
      subRunner.receiveShadow = true;
      hallEnvLocal.add(subRunner);
    }

    // Optional green aisle safety overlay in editor mode
    if (showAisles) {
      const aisleMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.15,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const ew = new THREE.Mesh(new THREE.PlaneGeometry(hw - 2, 5.6), aisleMat);
      ew.rotation.x = -Math.PI / 2;
      ew.position.set(0, 0.028, 0);
      hallEnvLocal.add(ew);

      const ns = new THREE.Mesh(new THREE.PlaneGeometry(5.6, hd - 2), aisleMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(0, 0.028, 0);
      hallEnvLocal.add(ns);

      for (const sx of [-26, 26]) {
        const subAisle = new THREE.Mesh(new THREE.PlaneGeometry(4.0, hd - 14), aisleMat);
        subAisle.rotation.x = -Math.PI / 2;
        subAisle.position.set(sx, 0.026, 0);
        hallEnvLocal.add(subAisle);
      }
    }

    // Atrium Reception Desk at south entrance foyer (clear of south standard rows & portal)
    const deskZ = 41.0;
    const deskBase = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.14, 1.9), dadoMat);
    deskBase.position.set(0, 0.07, deskZ);
    hallEnvLocal.add(deskBase);

    const toeGlow = new THREE.Mesh(
      new THREE.BoxGeometry(8.0, 0.05, 1.94),
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfde68a,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      })
    );
    toeGlow.position.set(0, 0.15, deskZ);
    hallEnvLocal.add(toeGlow);

    const deskBody = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.9, 1.72), slatMat);
    deskBody.position.set(0, 0.61, deskZ);
    deskBody.castShadow = true;
    deskBody.receiveShadow = true;
    hallEnvLocal.add(deskBody);

    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.12, 2.15), marbleMat);
    deskTop.position.set(0, 1.1, deskZ);
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    hallEnvLocal.add(deskTop);

    // Architectural concrete indoor planters with multi-tiered foliage
    const buildPlanter = (px: number, pz: number) => {
      const pot = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.68, 1.7), concreteMat);
      pot.position.set(px, 0.34, pz);
      pot.castShadow = true;
      pot.receiveShadow = true;
      hallEnvLocal.add(pot);

      const soil = new THREE.Mesh(
        new THREE.BoxGeometry(1.48, 0.06, 1.48),
        new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.95 })
      );
      soil.position.set(px, 0.67, pz);
      hallEnvLocal.add(soil);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.1, 1.0, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 })
      );
      trunk.position.set(px, 1.14, pz);
      hallEnvLocal.add(trunk);

      const leafSpecs: Array<[number, number, number, number, number]> = [
        [0, 1.82, 0, 0.68, 0x2f6f4e],
        [-0.36, 1.58, 0.28, 0.48, 0x3b7a57],
        [0.34, 1.64, -0.24, 0.5, 0x285e42],
        [0.14, 2.16, 0.12, 0.42, 0x438760],
      ];
      for (const [ox, oy, oz, rad, col] of leafSpecs) {
        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(rad, 1),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.78, metalness: 0.02 })
        );
        crown.position.set(px + ox, oy, pz + oz);
        crown.castShadow = true;
        hallEnvLocal.add(crown);
      }
    };
    buildPlanter(-6.5, deskZ);
    buildPlanter(6.5, deskZ);
    buildPlanter(-hw / 2 + 3.0, -hd / 2 + 3.0);
    buildPlanter(hw / 2 - 3.0, -hd / 2 + 3.0);

    // Waiting benches along south atrium apron
    for (const bx of [-11.5, 11.5]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.11, 0.85), slatMat);
      seat.position.set(bx, 0.46, deskZ);
      seat.castShadow = true;
      seat.receiveShadow = true;
      hallEnvLocal.add(seat);
      for (const lx of [-1.25, 1.25]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.72), brushedSteelMat);
        leg.position.set(bx + lx, 0.21, deskZ);
        leg.castShadow = true;
        hallEnvLocal.add(leg);
      }
    }

    // Monumental Barrel-Vault Arched Roof Structure (10m side eave -> 15m central crown)
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf8fafc,
      emissiveIntensity: 1.35,
      roughness: 0.18,
    });
    const skylightMat = new THREE.MeshStandardMaterial({
      map: pbr.skylight,
      emissiveMap: pbr.skylight,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.62,
      roughness: 0.3,
      side: THREE.FrontSide,
    });
    const roofDeckMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.84,
      metalness: 0.38,
      side: THREE.FrontSide,
    });

    // Helper: curved steel chord segment bar connecting arch points
    const addArchChord = (z: number, yOffset: number, radiusX: number, radiusY: number, segs = 22) => {
      for (let i = 0; i < segs; i++) {
        const x1 = -hw / 2 + (hw * i) / segs;
        const x2 = -hw / 2 + (hw * (i + 1)) / segs;
        const y1 = archY(x1) + yOffset;
        const y2 = archY(x2) + yOffset;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, radiusY, radiusX), brushedSteelMat);
        seg.position.set((x1 + x2) / 2, (y1 + y2) / 2, z);
        seg.rotation.z = Math.atan2(dy, dx);
        ceilingLocal.add(seg);
      }
    };

    // Main arched steel truss ribs every 14m along Z (from back wall to south entrance portal)
    const trussZPositions: number[] = [];
    for (let z = -hd / 2 + 8; z <= hd / 2 - 8; z += 14) trussZPositions.push(z);
    for (const z of trussZPositions) {
      addArchChord(z, 0.0, 0.4, 0.28, 28);
      addArchChord(z, -1.25, 0.32, 0.22, 28);

      // Vertical web struts between upper & lower arch chords
      for (let x = -hw / 2 + 6; x <= hw / 2 - 6; x += 8) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.16), brushedSteelMat);
        strut.position.set(x, archY(x) - 0.625, z);
        ceilingLocal.add(strut);
      }

      // Suspended arched linear LED chandelier bar following vault curve
      for (let i = 1; i < 23; i++) {
        const x1 = -hw / 2 + (hw * i) / 24;
        const x2 = -hw / 2 + (hw * (i + 1)) / 24;
        const y1 = archY(x1) - 1.55;
        const y2 = archY(x2) - 1.55;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        const ledBar = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.1, 0.24), ledMat);
        ledBar.position.set((x1 + x2) / 2, (y1 + y2) / 2, z);
        ledBar.rotation.z = Math.atan2(dy, dx);
        ceilingLocal.add(ledBar);
      }
    }

    // Longitudinal steel purlins running along full 100m hall depth
    for (const px of [-50, -25, 0, 25, 50]) {
      const purlin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, hd), brushedSteelMat);
      purlin.position.set(px, archY(px) - 0.14, 0);
      ceilingLocal.add(purlin);
    }

    // Curved ceiling roof deck shell facing downward (-Y) with bright central vaulted skylight bays
    const fullSideWest = new THREE.Mesh(buildVaultStripGeometry(-hw / 2, -30, -hd / 2, hd / 2, 12, 0.26), roofDeckMat);
    const fullSideEast = new THREE.Mesh(buildVaultStripGeometry(30, hw / 2, -hd / 2, hd / 2, 12, 0.26), roofDeckMat);
    ceilingLocal.add(fullSideWest, fullSideEast);

    const bayCenters = [-32, -16, 0, 16, 32];
    for (const bz of bayCenters) {
      const skyGeo = buildVaultStripGeometry(-30, 30, bz - 4.8, bz + 4.8, 18, 0.22);
      ceilingLocal.add(new THREE.Mesh(skyGeo, skylightMat));
    }
    // Solid curved ribs between skylight bays across central crown
    for (let z = -hd / 2; z < hd / 2; z += 16) {
      const capGeo = buildVaultStripGeometry(-30, 30, z, Math.min(hd / 2, z + 3.2), 14, 0.26);
      ceilingLocal.add(new THREE.Mesh(capGeo, roofDeckMat));
    }
    ceilingLocal.add(
      new THREE.Mesh(buildVaultStripGeometry(-Math.min(30, hw / 2 - 4), Math.min(30, hw / 2 - 4), hd / 2 - 3.2, hd / 2, 14, 0.26), roofDeckMat)
    );
    }; // end buildSingleHallAt

    visibleHallIds.forEach((hid, idx) => {
      const spec = effectiveHallSpecs[hid];
      const ox = multiHallMode ? spec.originX : 0;
      const oz = multiHallMode ? spec.originZ : 0;
      buildSingleHallAt(hid, ox, oz, idx === 0, !multiHallMode);
    });

    // Build glazed connecting concourse bridge when Hall A & Hall B are folded together
    if (multiHallMode && effectiveHallSpecs['hall-a'].enabled && effectiveHallSpecs['hall-b'].enabled) {
      const a = effectiveHallSpecs['hall-a'];
      const b = effectiveHallSpecs['hall-b'];
      const dx = Math.abs(b.originX - a.originX);
      const dz = Math.abs(b.originZ - a.originZ);

      const bridgeFloorMat = new THREE.MeshStandardMaterial({
        map: pbr.floor.map,
        roughnessMap: pbr.floor.roughnessMap,
        roughness: 1.0,
        metalness: 0.08,
      });
      const bridgeGlassMat = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.42,
        roughness: 0.16,
        metalness: 0.12,
        depthWrite: false,
      });
      const bridgeFrameMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.4,
        metalness: 0.78,
      });
      const bridgeRoofMat = new THREE.MeshStandardMaterial({
        map: pbr.skylight,
        emissiveMap: pbr.skylight,
        emissive: 0xe0f2fe,
        emissiveIntensity: 0.48,
        roughness: 0.32,
      });

      const bridgeH = 10.2;
      const bridgeGroup = new THREE.Group();
      bridgeGroup.name = 'multi-hall-concourse-bridge';

      if (dx >= dz) {
        const west = a.originX <= b.originX ? a : b;
        const east = west === a ? b : a;
        const westEdge = west.originX + west.width / 2;
        const eastEdge = east.originX - east.width / 2;
        const spanX = Math.max(4, eastEdge - westEdge + 0.6);
        const spanZ = 28;
        const cx = (westEdge + eastEdge) / 2;
        const cz = (a.originZ + b.originZ) / 2;

        const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(spanX, 0.32, spanZ), bridgeFloorMat);
        floorSlab.position.set(cx, -0.14, cz);
        floorSlab.receiveShadow = true;
        bridgeGroup.add(floorSlab);

        const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(spanX, 0.36, spanZ + 0.6), bridgeRoofMat);
        roofSlab.position.set(cx, bridgeH, cz);
        bridgeGroup.add(roofSlab);

        for (const side of [-1, 1] as const) {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(spanX, bridgeH, 0.18), bridgeGlassMat);
          wall.position.set(cx, bridgeH / 2, cz + side * (spanZ / 2 - 0.1));
          bridgeGroup.add(wall);
          const fascia = new THREE.Mesh(new THREE.BoxGeometry(spanX + 0.4, 0.9, 0.42), bridgeFrameMat);
          fascia.position.set(cx, bridgeH + 0.15, cz + side * (spanZ / 2 + 0.05));
          bridgeGroup.add(fascia);
        }
        const mullions = Math.max(2, Math.floor(spanX / 6));
        for (let i = 0; i <= mullions; i++) {
          const mx = cx - spanX / 2 + (spanX * i) / mullions;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, spanZ + 0.6), bridgeFrameMat);
          beam.position.set(mx, bridgeH - 0.15, cz);
          bridgeGroup.add(beam);
          for (const side of [-1, 1] as const) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, bridgeH, 0.26), bridgeFrameMat);
            post.position.set(mx, bridgeH / 2, cz + side * (spanZ / 2 - 0.1));
            bridgeGroup.add(post);
          }
        }
      } else {
        const north = a.originZ <= b.originZ ? a : b;
        const south = north === a ? b : a;
        const northEdge = north.originZ + north.depth / 2;
        const southEdge = south.originZ - south.depth / 2;
        const spanZ = Math.max(4, southEdge - northEdge + 0.6);
        const spanX = 36;
        const cx = (a.originX + b.originX) / 2;
        const cz = (northEdge + southEdge) / 2;

        const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(spanX, 0.32, spanZ), bridgeFloorMat);
        floorSlab.position.set(cx, -0.14, cz);
        floorSlab.receiveShadow = true;
        bridgeGroup.add(floorSlab);

        const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(spanX + 0.6, 0.36, spanZ), bridgeRoofMat);
        roofSlab.position.set(cx, bridgeH, cz);
        bridgeGroup.add(roofSlab);

        for (const side of [-1, 1] as const) {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(0.18, bridgeH, spanZ), bridgeGlassMat);
          wall.position.set(cx + side * (spanX / 2 - 0.1), bridgeH / 2, cz);
          bridgeGroup.add(wall);
          const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.9, spanZ + 0.4), bridgeFrameMat);
          fascia.position.set(cx + side * (spanX / 2 + 0.05), bridgeH + 0.15, cz);
          bridgeGroup.add(fascia);
        }
      }
      hallEnvGroup.add(bridgeGroup);
    }
  }, [activeHall, showAisles, effectiveHallSpecs, multiHallMode]);

  // Rebuild dynamic booths & north-up plan view exhibitor labels
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { dynamicGroup, planOverlayGroup, pickables, rigs, boothGroups, transformControls, maxAniso, isSoftGl, shadowTex, pbr, equipmentPbr } = refs;

    if (draggingGizmoRef.current) {
      return;
    }

    transformControls.detach();
    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
    }
    while (planOverlayGroup.children.length > 0) {
      planOverlayGroup.remove(planOverlayGroup.children[0]);
    }
    for (const oldTex of refs.planTextures) oldTex.dispose();
    refs.planTextures = [];

    pickables.length = 0;
    rigs.length = 0;
    boothGroups.clear();

    const visibleHallIds: HallId[] = multiHallMode
      ? (['hall-a', 'hall-b'] as HallId[]).filter((id) => effectiveHallSpecs[id].enabled)
      : [activeHall];

    const errorCodes = new Set<string>();
    for (const hid of visibleHallIds) {
      const report = validateHallSpatialRules(booths, hid, effectiveHallSpecs[hid]);
      for (const e of report.errors) errorCodes.add(e.path);
    }
    const hallBooths = booths.filter((b) => visibleHallIds.includes(b.hallId));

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
      const hSpec = effectiveHallSpecs[booth.hallId];
      const ox = multiHallMode ? hSpec.originX : 0;
      const oz = multiHallMode ? hSpec.originZ : 0;

      const boothRoot = new THREE.Group();
      boothRoot.name = `booth-${booth.code}`;
      boothRoot.userData = { boothId: booth.id, hallId: booth.hallId, originX: ox, originZ: oz };
      boothRoot.position.set(ox + booth.posX, 0, oz + booth.posZ);
      boothRoot.rotation.y = (booth.rotY * Math.PI) / 180;
      dynamicGroup.add(boothRoot);
      boothGroups.set(booth.id, boothRoot);
      pickables.push(boothRoot);

      // North-up Plan View roof placard with exhibitor name + equipment/status vector icon
      const labelTex = createPlanLabelTexture(
        booth.code,
        booth.companyName,
        booth.equipmentKind,
        booth.accentColor,
        booth.status,
        maxAniso
      );
      refs.planTextures.push(labelTex);
      const labelW = Math.max(booth.width * 0.94, 5.8);
      const labelH = Math.max(booth.depth * 0.94, labelW * 0.72);
      const placard = new THREE.Mesh(
        new THREE.PlaneGeometry(labelW, labelH),
        new THREE.MeshBasicMaterial({
          map: labelTex,
          transparent: true,
          depthWrite: false,
        })
      );
      placard.rotation.x = -Math.PI / 2;
      placard.position.set(ox + booth.posX, booth.height + 0.55, oz + booth.posZ);
      placard.renderOrder = 10;
      planOverlayGroup.add(placard);

      const isPlaceholder = booth.status === 'Available' || booth.status === 'Reserved';
      const isReserved = booth.status === 'Reserved';
      const platformH = isPlaceholder ? 0.1 : 0.16;

      if (isPlaceholder) {
        // Translucent hatched blueprint floor pad + dashed border + corner bollards + double-sided leasing standee
        const padMat = new THREE.MeshStandardMaterial({
          map: isReserved ? pbr.placeholderResvFloor : pbr.placeholderAvailFloor,
          transparent: true,
          opacity: isSelected ? 0.92 : 0.78,
          depthWrite: false,
          roughness: 0.65,
          metalness: 0.05,
        });
        const pad = new THREE.Mesh(new THREE.BoxGeometry(booth.width, platformH, booth.depth), padMat);
        pad.position.y = platformH / 2;
        pad.receiveShadow = true;
        pad.userData = { boothId: booth.id };
        boothRoot.add(pad);

        // Dashed perimeter outline (computeLineDistances required for dashed rendering)
        const hx = booth.width / 2 - 0.05;
        const hz = booth.depth / 2 - 0.05;
        const dashedPts = [
          new THREE.Vector3(-hx, platformH + 0.04, -hz),
          new THREE.Vector3(hx, platformH + 0.04, -hz),
          new THREE.Vector3(hx, platformH + 0.04, hz),
          new THREE.Vector3(-hx, platformH + 0.04, hz),
          new THREE.Vector3(-hx, platformH + 0.04, -hz),
        ];
        const dashGeo = new THREE.BufferGeometry().setFromPoints(dashedPts);
        const dashMat = new THREE.LineDashedMaterial({
          color: hasError ? 0xdc2626 : isSelected ? 0x0f172a : isReserved ? 0xd97706 : 0x1d4ed8,
          dashSize: 0.65,
          gapSize: 0.35,
          linewidth: 1,
        });
        const dashLine = new THREE.Line(dashGeo, dashMat);
        dashLine.computeLineDistances();
        boothRoot.add(dashLine);

        // Four corner stanchion bollards with subtle accent cap ring
        const bollardAccent = new THREE.MeshStandardMaterial({
          color: isReserved ? 0xd97706 : 0x1d4ed8,
          emissive: isReserved ? 0xb45309 : 0x1e40af,
          emissiveIntensity: 0.25,
          roughness: 0.3,
          metalness: 0.4,
        });
        for (const cx of [-hx + 0.14, hx - 0.14]) {
          for (const cz of [-hz + 0.14, hz - 0.14]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.62, 10), boothTrussMat);
            post.position.set(cx, platformH + 0.31, cz);
            boothRoot.add(post);
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 10), bollardAccent);
            cap.position.set(cx, platformH + 0.64, cz);
            boothRoot.add(cap);
          }
        }

        // Double-sided upright leasing kiosk sign ("招商中" / "意向锁定")
        const standTex = createForLeaseStandTexture(
          booth.code,
          booth.tier,
          booth.width,
          booth.depth,
          booth.priceAnnual,
          isReserved ? 'Reserved' : 'Available',
          maxAniso
        );
        const standMat = new THREE.MeshStandardMaterial({
          map: standTex,
          roughness: 0.34,
          metalness: 0.06,
        });
        const signW = Math.min(1.65, booth.width * 0.42);
        const signH = signW * 1.5;
        const standZ = booth.width <= 4 ? 0 : booth.depth * 0.18;

        const standBase = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.22, 0.1, 0.56), boothTrussMat);
        standBase.position.set(0, platformH + 0.05, standZ);
        standBase.castShadow = true;
        boothRoot.add(standBase);

        const standFrame = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.12, signH + 0.12, 0.12), [
          boothTrussMat,
          boothTrussMat,
          boothTrussMat,
          boothTrussMat,
          standMat,
          standMat,
        ]);
        standFrame.position.set(0, platformH + 0.1 + signH / 2 + 0.06, standZ);
        standFrame.castShadow = true;
        standFrame.userData = { boothId: booth.id };
        boothRoot.add(standFrame);
      } else {
        // Woven loop-pile carpet booth platform
        const platform = new THREE.Mesh(
          new THREE.BoxGeometry(booth.width, platformH, booth.depth),
          new THREE.MeshStandardMaterial({
            color: 0xf1f5f9,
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
      } else if (!isPlaceholder && booth.equipmentKind !== 'empty') {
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
  }, [booths, activeHall, effectiveHallSpecs, multiHallMode, selectedBoothId, showBounds, showAnchors, mode, gizmoMode, snapEnabled, customGlb, glbCacheTick]);

  // Camera presets (frame full folded campus bounds when multiHallMode is active)
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (cameraPreset === 'top') {
      refs.controls.enabled = true;
      if (multiHallMode) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (const hid of ['hall-a', 'hall-b'] as HallId[]) {
          const h = effectiveHallSpecs[hid];
          if (!h.enabled) continue;
          minX = Math.min(minX, h.originX - h.width / 2);
          maxX = Math.max(maxX, h.originX + h.width / 2);
          minZ = Math.min(minZ, h.originZ - h.depth / 2);
          maxZ = Math.max(maxZ, h.originZ + h.depth / 2 + h.plazaDepth);
        }
        const cx = (minX + maxX) / 2;
        const cz = (minZ + maxZ) / 2;
        const maxSpan = Math.max(maxX - minX, maxZ - minZ);
        refs.cameraGoal = {
          pos: new THREE.Vector3(cx, Math.max(195, maxSpan * 1.15), cz + 0.01),
          target: new THREE.Vector3(cx, 0, cz),
        };
      } else {
        refs.cameraGoal = {
          pos: new THREE.Vector3(0, 168, 16),
          target: new THREE.Vector3(0, 0, 16),
        };
      }
    } else if (cameraPreset === 'walk') {
      refs.cameraGoal = null;
      refs.controls.enabled = false;
      const hall = effectiveHallSpecs[activeHall];
      const ox = multiHallMode ? hall.originX : 0;
      const oz = multiHallMode ? hall.originZ : 0;
      refs.camera.position.set(ox, 1.68, oz + hall.depth / 2 + 12);
      walkStateRef.current.yaw = 0;
      walkStateRef.current.pitch = -0.02;
    } else {
      refs.controls.enabled = true;
      if (multiHallMode) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (const hid of ['hall-a', 'hall-b'] as HallId[]) {
          const h = effectiveHallSpecs[hid];
          if (!h.enabled) continue;
          minX = Math.min(minX, h.originX - h.width / 2);
          maxX = Math.max(maxX, h.originX + h.width / 2);
          minZ = Math.min(minZ, h.originZ - h.depth / 2);
          maxZ = Math.max(maxZ, h.originZ + h.depth / 2 + h.plazaDepth);
        }
        const cx = (minX + maxX) / 2;
        const cz = (minZ + maxZ) / 2;
        const maxSpan = Math.max(maxX - minX, maxZ - minZ);
        refs.cameraGoal = {
          pos: new THREE.Vector3(cx, maxSpan * 0.42, cz + maxSpan * 0.78),
          target: new THREE.Vector3(cx, 4, cz + 8),
        };
      } else {
        refs.cameraGoal = {
          pos: new THREE.Vector3(0, 58, 134),
          target: new THREE.Vector3(0, 4, 14),
        };
      }
    }
  }, [cameraPreset, activeHall, multiHallMode, effectiveHallSpecs]);

  // Minimap click-to-teleport handler
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || !teleportTarget) return;
    if (cameraPresetRef.current === 'walk') {
      refs.camera.position.set(teleportTarget.x, 1.68, teleportTarget.z);
      if (typeof teleportTarget.yaw === 'number') {
        walkStateRef.current.yaw = teleportTarget.yaw;
      }
      walkStateRef.current.pitch = -0.02;
    } else if (cameraPresetRef.current === 'top') {
      refs.cameraGoal = {
        pos: new THREE.Vector3(teleportTarget.x, 78, teleportTarget.z + 0.01),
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
    const b = booths.find((x) => x.id === selectedBoothId && (multiHallMode || x.hallId === activeHall));
    if (!b || cameraPreset === 'top') return;
    const hSpec = effectiveHallSpecs[b.hallId];
    const ox = multiHallMode ? hSpec.originX : 0;
    const oz = multiHallMode ? hSpec.originZ : 0;
    const wx = ox + b.posX;
    const wz = oz + b.posZ;
    const dist = Math.max(b.width * 1.15, 11);
    const rad = (b.rotY * Math.PI) / 180;
    const fx = Math.sin(rad);
    const fz = Math.cos(rad);
    refs.cameraGoal = {
      pos: new THREE.Vector3(wx + fx * dist + 4, Math.max(6.2, b.height * 1.15), wz + fz * dist),
      target: new THREE.Vector3(wx, 1.9, wz),
    };
  }, [selectedBoothId, activeHall, mode, multiHallMode, effectiveHallSpecs]);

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
        <span>
          {multiHallMode
            ? `${effectiveHallSpecs['hall-a'].name} + ${effectiveHallSpecs['hall-b'].name}`
            : effectiveHallSpecs[activeHall].name}
        </span>
        <span className="text-slate-300">|</span>
        <span>
          {cameraPreset === 'walk'
            ? t('WASD / 方向键移动 · 拖拽转头 · Q/E 旋转', 'WASD / Arrows move · Drag look · Q/E turn')
            : multiHallMode
              ? t('多场馆空间合馆园区（含玻璃连廊）', 'Folded Multi-Hall Campus with Concourse')
              : t(
                  `${effectiveHallSpecs[activeHall].width}×${effectiveHallSpecs[activeHall].depth}m · 拱高${effectiveHallSpecs[activeHall].crownHeight}m + 南广场${effectiveHallSpecs[activeHall].plazaDepth}m`,
                  `${effectiveHallSpecs[activeHall].width}×${effectiveHallSpecs[activeHall].depth}m · Vault ${effectiveHallSpecs[activeHall].crownHeight}m + Plaza ${effectiveHallSpecs[activeHall].plazaDepth}m`
                )}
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

            {!dockCollapsed && showAtmoPanel && (
              <div className="mb-2 w-[320px] sm:w-[460px] p-3.5 bg-white border border-slate-200 rounded-lg shadow-sm text-xs space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2 font-display font-semibold text-slate-900">
                    <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    {t('场馆大气与体积光', 'Hall Atmosphere & Light Shafts')}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setAtmosphere(DEFAULT_ATMOSPHERE_SETTINGS)}
                      className="flex items-center gap-1 px-2 py-0.5 text-[11px] text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                      title={t('恢复默认参数', 'Reset atmosphere')}
                    >
                      <RotateCcw className="w-3 h-3" />
                      {t('重置', 'Reset')}
                    </button>
                    <button
                      onClick={() => setAtmosphere((prev) => ({ ...prev, enabled: !prev.enabled }))}
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                        atmosphere.enabled
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {atmosphere.enabled ? t('已开启', 'On') : t('已关闭', 'Off')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                      <span>{t('体积光束强度', 'Light Shafts')}</span>
                      <span className="font-mono text-slate-900">{Math.round(atmosphere.shaftIntensity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={atmosphere.shaftIntensity}
                      onChange={(e) =>
                        setAtmosphere((prev) => ({ ...prev, shaftIntensity: Number(e.target.value), enabled: true }))
                      }
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                      <span>{t('浮尘颗粒密度', 'Dust Density')}</span>
                      <span className="font-mono text-slate-900">{Math.round(atmosphere.dustDensity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={atmosphere.dustDensity}
                      onChange={(e) =>
                        setAtmosphere((prev) => ({ ...prev, dustDensity: Number(e.target.value), enabled: true }))
                      }
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                      <span>{t('飘浮流速', 'Drift Speed')}</span>
                      <span className="font-mono text-slate-900">{atmosphere.dustSpeed.toFixed(1)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={2.5}
                      step={0.1}
                      value={atmosphere.dustSpeed}
                      onChange={(e) =>
                        setAtmosphere((prev) => ({ ...prev, dustSpeed: Number(e.target.value) }))
                      }
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-500">{t('光线色调', 'Light Tone')}</span>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                    {([
                      { id: 'daylight', label: t('晴空日光', 'Daylight'), dot: '#fef3c7' },
                      { id: 'golden', label: t('暖金夕阳', 'Golden'), dot: '#fdba74' },
                      { id: 'cool', label: t('清冽冷白', 'Cool'), dot: '#bae6fd' },
                    ] as Array<{ id: AtmosphereTint; label: string; dot: string }>).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setAtmosphere((prev) => ({ ...prev, tint: opt.id, enabled: true }))}
                        className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                          atmosphere.tint === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-slate-300 shrink-0"
                          style={{ backgroundColor: opt.dot }}
                        />
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {!dockCollapsed && (
              <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg shadow-sm">
                {(onChangeHall || onToggleMultiHall) && (
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                    {onChangeHall &&
                      (['hall-a', 'hall-b'] as HallId[]).map((hid) => (
                        <button
                          key={hid}
                          onClick={() => onChangeHall(hid)}
                          className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            !multiHallMode && activeHall === hid
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {effectiveHallSpecs[hid].name}
                        </button>
                      ))}
                    {onToggleMultiHall && (
                      <button
                        onClick={onToggleMultiHall}
                        className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          multiHallMode
                            ? 'bg-[#1D4ED8] text-white shadow-xs'
                            : 'text-slate-600 hover:text-[#1D4ED8]'
                        }`}
                      >
                        {t('合馆', 'Campus')}
                      </button>
                    )}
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
                  onClick={() => setShowAtmoPanel((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showAtmoPanel || atmosphere.enabled
                      ? 'border-amber-500/60 bg-amber-50 text-amber-900'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t('光束浮尘', 'Atmosphere')}
                </button>

                <button
                  onClick={() => setAnimRunning((v) => !v)}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {animRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {animRunning ? t('暂停', 'Pause') : t('播放', 'Play')}
                </button>

                {onOpenAR && (
                  <button
                    onClick={onOpenAR}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Scan className="w-3.5 h-3.5" />
                    {t('AR 实景投射', 'AR Place')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

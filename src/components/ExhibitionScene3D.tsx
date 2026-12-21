import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, Grid, Layers, Move3d, Compass, ChevronDown, ChevronUp, Play, Pause } from 'lucide-react';
import { BoothData, HALL_SPECS, HallId } from '../types/pureexpo';
import { buildCompositeEquipment, AnimatedRig } from '../three/equipmentBuilders';
import {
  createBoothSignTexture,
  createContactShadowTexture,
  createHallFloorTexture,
  createHallWallLogoTexture,
  createScreenTexture,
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
    boothGroups: Map<string, THREE.Group>;
    pickables: THREE.Object3D[];
    rigs: Array<{ rig: AnimatedRig; boothAnimActive: boolean }>;
    cameraGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
    maxAniso: number;
    isSoftGl: boolean;
    shadowTex: THREE.CanvasTexture;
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

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
    rimLight.position.set(-28, 18, -28);
    scene.add(rimLight);

    const hallEnvGroup = new THREE.Group();
    hallEnvGroup.name = 'hall-environment';
    scene.add(hallEnvGroup);

    const dynamicGroup = new THREE.Group();
    dynamicGroup.name = 'dynamic-booths';
    scene.add(dynamicGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const shadowTex = createContactShadowTexture();

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      transformControls,
      dynamicGroup,
      hallEnvGroup,
      boothGroups: new Map(),
      pickables: [],
      rigs: [],
      cameraGoal: null,
      maxAniso,
      isSoftGl,
      shadowTex,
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
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Build static architectural hall shell
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { hallEnvGroup, maxAniso } = refs;
    while (hallEnvGroup.children.length > 0) {
      hallEnvGroup.remove(hallEnvGroup.children[0]);
    }

    const hall = HALL_SPECS[activeHall];
    const hw = hall.width;
    const hd = hall.depth;

    const floorTex = createHallFloorTexture(maxAniso);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(hw, 0.3, hd),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.08 })
    );
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    hallEnvGroup.add(floor);

    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 160),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.92, metalness: 0.0 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.32;
    hallEnvGroup.add(apron);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, metalness: 0.05 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.78 });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hw, hall.height, 0.5), wallMat);
    backWall.position.set(0, hall.height / 2, -hd / 2 - 0.25);
    backWall.receiveShadow = true;
    hallEnvGroup.add(backWall);

    const logoTex = createHallWallLogoTexture(hall.name, hall.subtitle, maxAniso);
    const logoBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 6),
      new THREE.MeshStandardMaterial({ map: logoTex, roughness: 0.5, metalness: 0.1 })
    );
    logoBoard.position.set(0, 4.4, -hd / 2 + 0.08);
    hallEnvGroup.add(logoBoard);

    const sideWallL = new THREE.Mesh(new THREE.BoxGeometry(0.5, hall.height, hd), wallMat);
    sideWallL.position.set(-hw / 2 - 0.25, hall.height / 2, 0);
    hallEnvGroup.add(sideWallL);

    const sideWallR = sideWallL.clone();
    sideWallR.position.x = hw / 2 + 0.25;
    hallEnvGroup.add(sideWallR);

    for (let x = -hw / 2; x <= hw / 2; x += 12) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, hall.height, 0.42), steelMat);
      col.position.set(x, hall.height / 2, -hd / 2 + 0.22);
      col.castShadow = true;
      hallEnvGroup.add(col);
    }

    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 1.02, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.45 })
    );
    desk.position.set(0, 0.51, 17.5);
    desk.castShadow = true;
    hallEnvGroup.add(desk);
    const deskTop = new THREE.Mesh(
      new THREE.BoxGeometry(6.7, 0.1, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 })
    );
    deskTop.position.set(0, 1.06, 17.5);
    hallEnvGroup.add(deskTop);

    for (const bx of [-4.2, 4.2]) {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.48, 0.78),
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.05 })
      );
      bench.position.set(bx, 0.24, 2.5);
      bench.castShadow = true;
      hallEnvGroup.add(bench);
    }

    if (showAisles) {
      const aisleMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.14,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const ew = new THREE.Mesh(new THREE.PlaneGeometry(hw - 2, 4.2), aisleMat);
      ew.rotation.x = -Math.PI / 2;
      ew.position.set(0, 0.025, 1.0);
      hallEnvGroup.add(ew);

      const ns = new THREE.Mesh(new THREE.PlaneGeometry(4.4, hd - 2), aisleMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(0, 0.025, 0);
      hallEnvGroup.add(ns);
    }
  }, [activeHall, showAisles]);

  // Rebuild dynamic booths (skip rebuilding geometry while actively dragging gizmo so drag stays silky smooth)
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { dynamicGroup, pickables, rigs, boothGroups, transformControls, maxAniso, isSoftGl, shadowTex } = refs;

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

      const platformH = 0.16;
      const platformColor = booth.status === 'Available' ? 0xdbeafe : 0xffffff;
      const platform = new THREE.Mesh(
        new THREE.BoxGeometry(booth.width, platformH, booth.depth),
        new THREE.MeshStandardMaterial({ color: platformColor, roughness: 0.45, metalness: 0.1 })
      );
      platform.position.y = platformH / 2;
      platform.receiveShadow = true;
      platform.castShadow = true;
      platform.userData = { boothId: booth.id };
      boothRoot.add(platform);

      const trimMat = new THREE.MeshStandardMaterial({
        color: hasError ? 0xdc2626 : isSelected ? 0x1d4ed8 : new THREE.Color(booth.accentColor),
        roughness: 0.35,
        metalness: 0.25,
      });
      const trimFront = new THREE.Mesh(new THREE.BoxGeometry(booth.width + 0.04, 0.06, 0.14), trimMat);
      trimFront.position.set(0, platformH + 0.01, booth.depth / 2 - 0.05);
      boothRoot.add(trimFront);
      const trimBack = trimFront.clone();
      trimBack.position.z = -booth.depth / 2 + 0.05;
      boothRoot.add(trimBack);

      const contact = new THREE.Mesh(
        new THREE.PlaneGeometry(booth.width * 1.12, booth.depth * 1.12),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
      );
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.01;
      boothRoot.add(contact);

      const backH = Math.min(booth.height - 0.5, 4.2);
      if (booth.width >= 3) {
        const wallW = booth.width - 0.2;
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(wallW, backH, 0.22),
          new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65, metalness: 0.08 })
        );
        wall.position.set(0, platformH + backH / 2, -booth.depth / 2 + 0.25);
        wall.castShadow = true;
        wall.receiveShadow = true;
        boothRoot.add(wall);

        const screenW = Math.min(wallW * 0.72, 6.2);
        const screenH = Math.min(backH * 0.6, 3.0);
        const scrTex = createScreenTexture(booth.screenHeadline, booth.tagline, booth.accentColor, maxAniso);
        const screenMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(screenW, screenH),
          new THREE.MeshStandardMaterial({ map: scrTex, roughness: 0.28, metalness: 0.1 })
        );
        screenMesh.position.set(0, platformH + backH * 0.52, -booth.depth / 2 + 0.39);
        boothRoot.add(screenMesh);

        if (booth.width >= 6) {
          const trussH = booth.height - 0.35;
          for (const px of [-booth.width / 2 + 0.28, booth.width / 2 - 0.28]) {
            const pillar = new THREE.Mesh(
              new THREE.BoxGeometry(0.24, trussH, 0.24),
              new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.78 })
            );
            pillar.position.set(px, platformH + trussH / 2, booth.depth / 2 - 0.28);
            pillar.castShadow = true;
            boothRoot.add(pillar);
          }

          const signTex = createBoothSignTexture(booth.code, booth.companyName, booth.accentColor, maxAniso);
          const fascia = new THREE.Mesh(
            new THREE.BoxGeometry(booth.width - 0.1, 0.72, 0.24),
            [
              new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 }),
              new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 }),
              new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 }),
              new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 }),
              new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.32, metalness: 0.1 }),
              new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 }),
            ]
          );
          fascia.position.set(0, platformH + trussH - 0.22, booth.depth / 2 - 0.28);
          fascia.castShadow = true;
          boothRoot.add(fascia);

          const counter = new THREE.Mesh(
            new THREE.BoxGeometry(Math.min(2.4, booth.width * 0.28), 0.96, 0.65),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38, metalness: 0.35 })
          );
          counter.position.set(-booth.width * 0.28, platformH + 0.48, booth.depth / 2 - 0.95);
          counter.castShadow = true;
          boothRoot.add(counter);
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
        const built = buildCompositeEquipment(booth.equipmentKind, booth.accentColor, eqScale, isSoftGl);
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

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Download,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Scan,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { BoothData, EquipmentKind } from '../types/pureexpo';
import { AnimatedRig, buildCompositeEquipment, EquipmentPBRAssets } from '../three/equipmentBuilders';
import {
  createBrushedMetalPBRSet,
  createContactShadowTexture,
  createHazardTapeTexture,
  createPowderCoatBump,
} from '../three/proceduralTextures';
import { useLang } from '../i18n/LanguageContext';

export type ARRoomBackdrop = 'factory' | 'office' | 'camera';

interface ARPlacementModalProps {
  initialBooth: BoothData | null;
  allBooths: BoothData[];
  onClose: () => void;
}

interface EquipmentPreset {
  kind: Exclude<EquipmentKind, 'empty'>;
  labelZh: string;
  labelEn: string;
  accent: string;
  modelCode: string;
}

const EQUIPMENT_PRESETS: EquipmentPreset[] = [
  { kind: 'robot-arm', labelZh: '六轴机器人', labelEn: '6-Axis Robot', accent: '#1D4ED8', modelCode: 'NX-R50' },
  { kind: 'cnc-machine', labelZh: '五轴加工中心', labelEn: 'CNC Center', accent: '#0F766E', modelCode: 'VMC-950' },
  { kind: 'conveyor-cell', labelZh: '视觉分拣产线', labelEn: 'Vision Line', accent: '#334155', modelCode: 'VS-400' },
  { kind: 'agv-fleet', labelZh: 'AMR 移动车队', labelEn: 'AMR Fleet', accent: '#1E40AF', modelCode: 'TMR-1500' },
  { kind: 'lidar-totem', labelZh: '固态激光雷达', labelEn: 'LiDAR Totem', accent: '#B45309', modelCode: 'SL-3D' },
  { kind: 'twin-island', labelZh: '数字孪生中控', labelEn: 'Twin Console', accent: '#475569', modelCode: 'PlantOS' },
];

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

function createARRoomFloorTexture(style: 'factory' | 'office', maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  if (style === 'office') {
    // Warm architectural light oak plank floor
    ctx.fillStyle = '#c8b091';
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const shade = ((r * 37) % 19) - 9;
      ctx.fillStyle = `rgb(${198 + shade}, ${172 + shade}, ${138 + shade})`;
      ctx.fillRect(0, r * rowH + 1, size, rowH - 2);
      ctx.fillStyle = 'rgba(110,84,54,0.22)';
      ctx.fillRect(0, r * rowH, size, 2);
      // subtle wood grain streaks
      ctx.strokeStyle = 'rgba(125,94,60,0.12)';
      ctx.lineWidth = 1.5;
      for (let g = 0; g < 6; g++) {
        const gy = r * rowH + 6 + g * (rowH / 6.5);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(size * 0.3, gy + ((r + g) % 2 ? 3 : -3), size * 0.7, gy - 2, size, gy);
        ctx.stroke();
      }
      const jointX = ((r * 173 + 90) % size);
      ctx.fillStyle = 'rgba(100,76,48,0.25)';
      ctx.fillRect(jointX, r * rowH, 2, rowH);
    }
  } else {
    // Clean industrial concrete bay floor with subtle expansion grid
    ctx.fillStyle = '#cbd2da';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 4200; i++) {
      const x = (i * 97) % size;
      const y = (i * 223 + Math.floor(i / 40) * 19) % size;
      const v = 175 + ((i * 53) % 45);
      ctx.fillStyle = `rgba(${v},${v + 3},${v + 7},0.28)`;
      ctx.fillRect(x, y, 3, 3);
    }
    ctx.strokeStyle = 'rgba(71,85,105,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

const _hitPoint = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _targetScaleVec = new THREE.Vector3();

export const ARPlacementModal: React.FC<ARPlacementModalProps> = ({
  initialBooth,
  allBooths,
  onClose,
}) => {
  const { t } = useLang();

  const defaultKind: Exclude<EquipmentKind, 'empty'> =
    initialBooth && initialBooth.equipmentKind !== 'empty' ? initialBooth.equipmentKind : 'robot-arm';

  const [selectedKind, setSelectedKind] = useState<Exclude<EquipmentKind, 'empty'>>(defaultKind);
  const [backdropMode, setBackdropMode] = useState<ARRoomBackdrop>('factory');
  const [scale, setScale] = useState<number>(1.0);
  const [rotDeg, setRotDeg] = useState<number>(0);
  const [isPlaced, setIsPlaced] = useState<boolean>(false);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [animRunning, setAnimRunning] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [dims, setDims] = useState<{ w: number; d: number; h: number }>({ w: 0, d: 0, h: 0 });
  const [nativeXrSupported, setNativeXrSupported] = useState<boolean>(false);
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null);

  const mountRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Refs synced for Three.js loop
  const isPlacedRef = useRef(isPlaced);
  isPlacedRef.current = isPlaced;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const rotDegRef = useRef(rotDeg);
  rotDegRef.current = rotDeg;
  const animRunningRef = useRef(animRunning);
  animRunningRef.current = animRunning;
  const backdropModeRef = useRef(backdropMode);
  backdropModeRef.current = backdropMode;
  const showDimensionsRef = useRef(showDimensions);
  showDimensionsRef.current = showDimensions;

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    anchorGroup: THREE.Group;
    modelContainer: THREE.Group;
    dimensionGroup: THREE.Group;
    reticleGroup: THREE.Group;
    rippleRing: THREE.Mesh;
    roomEnvGroup: THREE.Group;
    shadowCatcher: THREE.Mesh;
    floorPlane: THREE.Mesh;
    factoryTex: THREE.CanvasTexture;
    officeTex: THREE.CanvasTexture;
    shadowTex: THREE.CanvasTexture;
    equipmentPbr: EquipmentPBRAssets;
    maxAniso: number;
    isSoftGl: boolean;
    rig: AnimatedRig | null;
    baseSize: THREE.Vector3;
    dropProgress: number;
    rippleAge: number;
    targetPos: THREE.Vector3;
    reticlePos: THREE.Vector3;
    reticleValid: boolean;
  } | null>(null);

  const activePreset = useMemo(
    () => EQUIPMENT_PRESETS.find((p) => p.kind === selectedKind) ?? EQUIPMENT_PRESETS[0],
    [selectedKind]
  );

  const matchingBooth = useMemo(
    () => allBooths.find((b) => b.equipmentKind === selectedKind && b.status === 'Allocated') ?? initialBooth,
    [allBooths, selectedKind, initialBooth]
  );

  // Check native WebXR availability (informational badge only)
  useEffect(() => {
    const nav = navigator as Navigator & {
      xr?: { isSessionSupported?: (mode: string) => Promise<boolean> };
    };
    if (nav.xr?.isSessionSupported) {
      nav.xr
        .isSessionSupported('immersive-ar')
        .then((ok) => setNativeXrSupported(Boolean(ok)))
        .catch(() => setNativeXrSupported(false));
    }
  }, []);

  // Manage live getUserMedia camera feed when switching to camera mode
  useEffect(() => {
    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setCameraReady(false);
    };

    if (backdropMode !== 'camera') {
      stopStream();
      setCameraError(null);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        t('当前浏览器或环境不支持摄像头调用，已回退到 3D 模拟车间环境。', 'Camera API unavailable in this environment; using simulated bay backdrop.')
      );
      setBackdropMode('factory');
      return;
    }

    let cancelled = false;
    setCameraError(null);
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
        setCameraReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setCameraError(
          t('未获得摄像头权限，已自动切换至 3D 模拟工厂环境。', 'Camera access denied; switched back to simulated factory bay.')
        );
        setBackdropMode('factory');
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [backdropMode]);

  // Mount Three.js WebXR placement stage once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftGl = isSoftwareWebGL();
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 640;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = !isSoftGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 120);
    camera.position.set(5.2, 3.6, 6.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 2.0;
    controls.maxDistance = 18;
    controls.target.set(0, 1.1, 0);
    controls.update();

    // Balanced studio + daylight lighting rig
    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x94a3b8, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.65);
    keyLight.position.set(6, 10, 7);
    if (!isSoftGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -8;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 30;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcfe8ff, 0.8);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const factoryTex = createARRoomFloorTexture('factory', maxAniso);
    const officeTex = createARRoomFloorTexture('office', maxAniso);
    const shadowTex = createContactShadowTexture();
    const brushedMetal = createBrushedMetalPBRSet(maxAniso);
    const powderCoatBump = createPowderCoatBump(maxAniso);
    const hazardTape = createHazardTapeTexture(maxAniso, 6);
    const equipmentPbr: EquipmentPBRAssets = { brushedMetal, powderCoatBump, hazardTape };

    // Simulated physical room shell (hidden during live camera passthrough)
    const roomEnvGroup = new THREE.Group();
    const floorMat = new THREE.MeshStandardMaterial({
      map: factoryTex,
      roughness: 0.72,
      metalness: 0.06,
    });
    const roomFloor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), floorMat);
    roomFloor.rotation.x = -Math.PI / 2;
    roomFloor.receiveShadow = !isSoftGl;
    roomFloor.name = 'ar-room-floor-visual';
    roomEnvGroup.add(roomFloor);

    // Subtle back & side architectural room walls for believable spatial depth
    const backWallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.88, metalness: 0.02 });
    const dadoMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.2 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(36, 12), backWallMat);
    backWall.position.set(0, 6, -11);
    roomEnvGroup.add(backWall);

    const backDado = new THREE.Mesh(new THREE.BoxGeometry(36, 1.1, 0.14), dadoMat);
    backDado.position.set(0, 0.55, -10.95);
    roomEnvGroup.add(backDado);

    // Subtle industrial ceiling beams / studio window accents
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });
    for (const bx of [-9, -3, 3, 9]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 12, 0.42), beamMat);
      col.position.set(bx, 6, -10.8);
      roomEnvGroup.add(col);
    }
    scene.add(roomEnvGroup);

    // Shadow-catcher plane for live camera passthrough AR
    const shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 32),
      new THREE.ShadowMaterial({ opacity: 0.42 })
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = 0.002;
    shadowCatcher.receiveShadow = !isSoftGl;
    shadowCatcher.visible = false;
    scene.add(shadowCatcher);

    // Invisible raycast hit plane representing physical floor
    const floorPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 32),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.y = 0;
    scene.add(floorPlane);

    // Holographic AR ground reticle ring (WebXR Hit-Test simulator)
    const reticleGroup = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.78, 48),
      new THREE.MeshBasicMaterial({ color: 0x1d4ed8, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.02;
    reticleGroup.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.23, 32),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.022;
    reticleGroup.add(innerRing);

    const crossMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.85 });
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.015, 0.045), crossMat);
    crossH.position.y = 0.021;
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.015, 1.15), crossMat);
    crossV.position.y = 0.021;
    reticleGroup.add(crossH, crossV);
    scene.add(reticleGroup);

    // Expanding placement ripple ring
    const rippleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 0.98, 48),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, side: THREE.DoubleSide, transparent: true, opacity: 0 })
    );
    rippleRing.rotation.x = -Math.PI / 2;
    rippleRing.position.y = 0.025;
    scene.add(rippleRing);

    // Anchored equipment group
    const anchorGroup = new THREE.Group();
    const modelContainer = new THREE.Group();
    const dimensionGroup = new THREE.Group();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.008;
    anchorGroup.add(contactShadow, modelContainer, dimensionGroup);
    scene.add(anchorGroup);

    const state = {
      scene,
      camera,
      renderer,
      controls,
      anchorGroup,
      modelContainer,
      dimensionGroup,
      reticleGroup,
      rippleRing,
      roomEnvGroup,
      shadowCatcher,
      floorPlane,
      factoryTex,
      officeTex,
      shadowTex,
      equipmentPbr,
      maxAniso,
      isSoftGl,
      rig: null as AnimatedRig | null,
      baseSize: new THREE.Vector3(2.4, 2.2, 2.4),
      dropProgress: 1,
      rippleAge: 99,
      targetPos: new THREE.Vector3(0, 0, 0),
      reticlePos: new THREE.Vector3(0, 0, 0),
      reticleValid: true,
    };
    sceneRef.current = state;

    // Pointer tracking for AR reticle hit-testing & tap-to-place
    let pointerDownPos = { x: 0, y: 0 };
    let lastRaycast = 0;

    const updateHit = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObject(floorPlane, false);
      if (hits.length > 0) {
        _hitPoint.copy(hits[0].point);
        _hitPoint.x = Math.max(-7.5, Math.min(7.5, _hitPoint.x));
        _hitPoint.z = Math.max(-7.5, Math.min(7.5, _hitPoint.z));
        state.reticlePos.set(_hitPoint.x, 0, _hitPoint.z);
        state.reticleValid = true;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isPlacedRef.current) return;
      const now = performance.now();
      if (now - lastRaycast < 24) return;
      lastRaycast = now;
      updateHit(e.clientX, e.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isPlacedRef.current) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 7) return; // ignore orbit drags
      updateHit(e.clientX, e.clientY);
      if (state.reticleValid) {
        state.targetPos.copy(state.reticlePos);
        state.anchorGroup.position.copy(state.reticlePos);
        state.dropProgress = 0;
        state.rippleAge = 0;
        state.rippleRing.position.set(state.reticlePos.x, 0.025, state.reticlePos.z);
        setIsPlaced(true);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.elapsedTime;

      controls.update();

      const placed = isPlacedRef.current;
      reticleGroup.visible = !placed;
      if (!placed) {
        const lerpF = 1 - Math.exp(-14 * delta);
        reticleGroup.position.lerp(state.reticlePos, lerpF);
        reticleGroup.rotation.y = elapsed * 0.65;
        // Preview ghost sits smoothly under reticle before user taps
        anchorGroup.position.lerp(state.reticlePos, lerpF);
      } else {
        anchorGroup.position.lerp(state.targetPos, 1 - Math.exp(-10 * delta));
      }

      // Smooth drop-in settle animation on placement
      if (state.dropProgress < 1) {
        state.dropProgress = Math.min(1, state.dropProgress + delta * 3.2);
      }
      const easeOutBack = 1 - Math.pow(1 - state.dropProgress, 3);
      const dropY = placed ? (1 - easeOutBack) * 0.9 : 0.06;
      modelContainer.position.y = dropY;

      // Scale & rotate anchor smoothly
      const targetS = scaleRef.current;
      _targetScaleVec.set(targetS, targetS, targetS);
      anchorGroup.scale.lerp(_targetScaleVec, 1 - Math.exp(-10 * delta));
      const targetRad = THREE.MathUtils.degToRad(rotDegRef.current);
      anchorGroup.rotation.y = THREE.MathUtils.damp(anchorGroup.rotation.y, targetRad, 10, delta);

      dimensionGroup.visible = showDimensionsRef.current;

      // Placement ripple fade
      if (state.rippleAge < 1.2) {
        state.rippleAge += delta;
        const p = state.rippleAge / 1.2;
        const rs = 0.6 + p * 3.1 * targetS;
        rippleRing.scale.set(rs, rs, 1);
        (rippleRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.65;
        rippleRing.visible = true;
      } else {
        rippleRing.visible = false;
      }

      // Animate industrial rig kinematics
      if (state.rig) {
        state.rig.update(elapsed, animRunningRef.current);
      }

      renderer.render(scene, camera);
      if (isSoftGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (!isSoftGl) renderer.compile(scene, camera);
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      factoryTex.dispose();
      officeTex.dispose();
      shadowTex.dispose();
      brushedMetal.dispose();
      powderCoatBump.dispose();
      hazardTape.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Update simulated room backdrop when switched
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;

    if (backdropMode === 'camera') {
      s.scene.background = null;
      s.scene.fog = null;
      s.roomEnvGroup.visible = false;
      s.shadowCatcher.visible = true;
    } else if (backdropMode === 'office') {
      s.scene.background = new THREE.Color(0xeef2f6);
      s.scene.fog = new THREE.Fog(0xeef2f6, 14, 34);
      s.roomEnvGroup.visible = true;
      s.shadowCatcher.visible = false;
      const floorMesh = s.roomEnvGroup.getObjectByName('ar-room-floor-visual') as THREE.Mesh | undefined;
      if (floorMesh) {
        (floorMesh.material as THREE.MeshStandardMaterial).map = s.officeTex;
        (floorMesh.material as THREE.MeshStandardMaterial).needsUpdate = true;
      }
    } else {
      s.scene.background = new THREE.Color(0xdbe3ec);
      s.scene.fog = new THREE.Fog(0xdbe3ec, 14, 34);
      s.roomEnvGroup.visible = true;
      s.shadowCatcher.visible = false;
      const floorMesh = s.roomEnvGroup.getObjectByName('ar-room-floor-visual') as THREE.Mesh | undefined;
      if (floorMesh) {
        (floorMesh.material as THREE.MeshStandardMaterial).map = s.factoryTex;
        (floorMesh.material as THREE.MeshStandardMaterial).needsUpdate = true;
      }
    }
  }, [backdropMode]);

  // Rebuild projected industrial equipment whenever selection changes
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;

    while (s.modelContainer.children.length > 0) {
      s.modelContainer.remove(s.modelContainer.children[0]);
    }
    while (s.dimensionGroup.children.length > 0) {
      s.dimensionGroup.remove(s.dimensionGroup.children[0]);
    }

    const built = buildCompositeEquipment(
      selectedKind,
      activePreset.accent,
      1.0,
      s.isSoftGl,
      s.equipmentPbr
    );
    s.modelContainer.add(built.group);
    s.rig = built.rig ?? null;

    // Measure ground footprint for real-world clearance wireframe
    built.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(built.group);
    const size = new THREE.Vector3();
    box.getSize(size);
    s.baseSize.copy(size);

    const safeW = Math.max(size.x, 0.8);
    const safeD = Math.max(size.z, 0.8);
    const safeH = Math.max(size.y, 0.8);

    const cageGeo = new THREE.BoxGeometry(safeW + 0.16, safeH + 0.08, safeD + 0.16);
    const cageEdges = new THREE.EdgesGeometry(cageGeo);
    const cageLine = new THREE.LineSegments(
      cageEdges,
      new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.72 })
    );
    cageLine.position.y = safeH / 2 + 0.04;
    s.dimensionGroup.add(cageLine);

    const footBorder = new THREE.EdgesGeometry(new THREE.PlaneGeometry(safeW + 0.4, safeD + 0.4));
    const footLine = new THREE.LineSegments(
      footBorder,
      new THREE.LineBasicMaterial({ color: 0x1d4ed8, transparent: true, opacity: 0.85 })
    );
    footLine.rotation.x = -Math.PI / 2;
    footLine.position.y = 0.015;
    s.dimensionGroup.add(footLine);

    setDims({
      w: Number((size.x * scale).toFixed(2)),
      d: Number((size.z * scale).toFixed(2)),
      h: Number((size.y * scale).toFixed(2)),
    });
  }, [selectedKind, activePreset.accent]);

  // Update displayed scaled dimensions whenever scale slider changes
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;
    setDims({
      w: Number((s.baseSize.x * scale).toFixed(2)),
      d: Number((s.baseSize.z * scale).toFixed(2)),
      h: Number((s.baseSize.y * scale).toFixed(2)),
    });
  }, [scale]);

  const handlePlaceAtCenter = () => {
    const s = sceneRef.current;
    if (!s) return;
    s.targetPos.set(0, 0, 0);
    s.reticlePos.set(0, 0, 0);
    s.anchorGroup.position.set(0, 0, 0);
    s.dropProgress = 0;
    s.rippleAge = 0;
    s.rippleRing.position.set(0, 0.025, 0);
    setIsPlaced(true);
  };

  const handleCaptureSnapshot = () => {
    const s = sceneRef.current;
    if (!s) return;
    // Render latest frame synchronously right before compositing toDataURL
    s.renderer.render(s.scene, s.camera);
    const glCanvas = s.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = glCanvas.width;
    out.height = glCanvas.height;
    const ctx = out.getContext('2d')!;

    if (backdropMode === 'camera' && videoRef.current && videoRef.current.readyState >= 2) {
      ctx.drawImage(videoRef.current, 0, 0, out.width, out.height);
    }
    ctx.drawImage(glCanvas, 0, 0, out.width, out.height);

    // Subtle measurement stamp in corner
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(20, out.height - 54, 420, 34);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText(
      `PureExpo AR · ${activePreset.modelCode} · ${dims.w}×${dims.d}×${dims.h}m (${Math.round(scale * 100)}%)`,
      34,
      out.height - 32
    );

    const a = document.createElement('a');
    a.download = `pureexpo-ar-${activePreset.modelCode.toLowerCase()}.png`;
    a.href = out.toDataURL('image/png');
    a.click();

    setSnapshotNotice(t('AR 实景截图已下载', 'AR snapshot saved'));
    window.setTimeout(() => setSnapshotNotice(null), 2400);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={t('WebXR AR 空间投射模式', 'Simulated WebXR AR Placement Mode')}
    >
      {/* Underlying live camera feed when camera passthrough is active */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
          backdropMode === 'camera' && cameraReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Dedicated Three.js WebGL Mount (isolated from React HUD overlays) */}
      <div
        ref={mountRef}
        className={`absolute inset-0 w-full h-full ${isPlaced ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
      />

      {/* Top-Left Minimal AR Spec Badge */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex flex-col gap-2 max-w-[75vw]">
        <div className="pointer-events-auto inline-flex items-center gap-2.5 px-3 py-1.5 bg-white/95 border border-slate-200 rounded-md shadow-xs text-xs text-slate-800">
          <Scan className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
          <span className="font-display font-semibold whitespace-nowrap">
            {t('WebXR AR 模拟投射', 'WebXR AR Placement')}
          </span>
          <span className="text-slate-300">|</span>
          <span className="font-mono font-semibold text-slate-900 whitespace-nowrap">
            {activePreset.modelCode}
          </span>
          <span className="hidden sm:inline text-slate-300">|</span>
          <span className="hidden sm:inline font-mono text-slate-600 tabular-nums whitespace-nowrap">
            {dims.w} × {dims.d} × {dims.h} m ({Math.round(scale * 100)}%)
          </span>
          {nativeXrSupported && (
            <>
              <span className="text-slate-300">|</span>
              <span className="text-[10px] font-mono text-emerald-700 whitespace-nowrap">XR READY</span>
            </>
          )}
        </div>

        {!isPlaced && (
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-900/85 text-white rounded-md text-[11px] font-medium self-start">
            <Crosshair className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              {t('移动指针瞄准地面，点击即可放置工业设备', 'Aim reticle at the floor and click to place model')}
            </span>
          </div>
        )}

        {cameraError && (
          <div className="pointer-events-auto px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-md text-[11px] max-w-sm">
            {cameraError}
          </div>
        )}

        {snapshotNotice && (
          <div className="px-3 py-1 bg-emerald-700 text-white rounded-md text-[11px] font-medium self-start">
            {snapshotNotice}
          </div>
        )}
      </div>

      {/* Top-Right Compact Actions (Snapshot + Close) */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
        <button
          onClick={handleCaptureSnapshot}
          title={t('保存 AR 截图', 'Capture AR Snapshot')}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white/95 hover:bg-white border border-slate-200 rounded-md shadow-xs transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t('截图', 'Snapshot')}</span>
        </button>
        <button
          onClick={onClose}
          aria-label={t('退出 AR 模式', 'Exit AR mode')}
          className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white/95 hover:bg-white border border-slate-200 rounded-md shadow-xs transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">{t('退出', 'Exit')}</span>
        </button>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 max-w-[94vw] w-fit">
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1.5 mb-1.5">
            {!isPlaced && (
              <button
                onClick={handlePlaceAtCenter}
                className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-t-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {t('置于中心', 'Drop at Center')}
              </button>
            )}
            <button
              onClick={() => setDockCollapsed((c) => !c)}
              className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-t-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {dockCollapsed ? t('展开 AR 控制栏', 'Show AR Controls') : t('收起控制栏', 'Hide Controls')}
            </button>
          </div>

          {!dockCollapsed && (
            <div className="px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg shadow-sm flex flex-col gap-2.5 max-w-[94vw]">
              {/* Row 1: Model switcher + Room backdrop switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md overflow-x-auto max-w-full">
                  {EQUIPMENT_PRESETS.map((preset) => (
                    <button
                      key={preset.kind}
                      onClick={() => setSelectedKind(preset.kind)}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedKind === preset.kind
                          ? 'bg-white text-[#1D4ED8] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t(preset.labelZh, preset.labelEn)}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md shrink-0">
                  <button
                    onClick={() => setBackdropMode('factory')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      backdropMode === 'factory' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('模拟车间', 'Factory Bay')}
                  </button>
                  <button
                    onClick={() => setBackdropMode('office')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      backdropMode === 'office' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('研发室', 'Office/Lab')}
                  </button>
                  <button
                    onClick={() => setBackdropMode('camera')}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      backdropMode === 'camera' ? 'bg-[#1D4ED8] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {backdropMode === 'camera' && cameraReady ? (
                      <Video className="w-3 h-3" />
                    ) : (
                      <Camera className="w-3 h-3" />
                    )}
                    {t('实景镜头', 'Live Camera')}
                  </button>
                </div>
              </div>

              {/* Row 2: Scale, Rotation, Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                {/* Scale slider + real-world ratio pills */}
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-medium whitespace-nowrap">{t('比例', 'Scale')}</span>
                  <input
                    type="range"
                    min={0.25}
                    max={1.5}
                    step={0.05}
                    value={scale}
                    onChange={(e) => setScale(Number(e.target.value))}
                    className="w-24 accent-[#1D4ED8]"
                  />
                  <span className="font-mono text-slate-700 w-10 text-right tabular-nums">
                    {Math.round(scale * 100)}%
                  </span>
                  <div className="hidden sm:flex items-center gap-0.5 p-0.5 bg-slate-100 rounded">
                    {[
                      { label: '1:4', val: 0.25 },
                      { label: '1:2', val: 0.5 },
                      { label: '1:1', val: 1.0 },
                    ].map((r) => (
                      <button
                        key={r.label}
                        onClick={() => setScale(r.val)}
                        className={`px-1.5 py-0.5 font-mono text-[10px] rounded cursor-pointer ${
                          Math.abs(scale - r.val) < 0.02
                            ? 'bg-white text-slate-900 font-semibold shadow-xs'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rotation slider */}
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-medium whitespace-nowrap">{t('旋转', 'Rotate')}</span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={5}
                    value={rotDeg}
                    onChange={(e) => setRotDeg(Number(e.target.value))}
                    className="w-24 accent-[#1D4ED8]"
                  />
                  <span className="font-mono text-slate-700 w-9 text-right tabular-nums">{rotDeg}°</span>
                </div>

                {/* Toggles */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setShowDimensions((v) => !v)}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md border font-medium whitespace-nowrap cursor-pointer ${
                      showDimensions
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    {t('尺寸框', 'Dims')}
                  </button>
                  <button
                    onClick={() => setAnimRunning((v) => !v)}
                    className="flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium whitespace-nowrap cursor-pointer"
                  >
                    {animRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {animRunning ? t('暂停', 'Pause') : t('演示', 'Play')}
                  </button>
                  <button
                    onClick={() => setIsPlaced(false)}
                    className="flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t('重定位', 'Reposition')}
                  </button>
                  {backdropMode === 'camera' && (
                    <button
                      onClick={() => setBackdropMode('factory')}
                      className="flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium whitespace-nowrap cursor-pointer"
                    >
                      <VideoOff className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {matchingBooth && (
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                  <span className="truncate">
                    {t('展商来源：', 'Exhibitor: ')}
                    <strong className="text-slate-800">{matchingBooth.companyName}</strong> ({matchingBooth.code})
                  </span>
                  <span className="font-mono text-slate-400 hidden sm:inline shrink-0">
                    {t('拖拽旋转视角 · 滚轮缩放', 'Drag to orbit · Scroll to zoom')}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

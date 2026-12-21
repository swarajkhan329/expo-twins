import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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

interface ExhibitionScene3DProps {
  booths: BoothData[];
  activeHall: HallId;
  onChangeHall?: (hall: HallId) => void;
  selectedBoothId: string | null;
  onSelectBooth: (boothId: string) => void;
  mode: 'visitor' | 'editor';
  showControlsDock?: boolean;
  cameraModeOverride?: 'perspective' | 'top';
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
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [showBounds, setShowBounds] = useState(mode === 'editor');
  const [showAnchors, setShowAnchors] = useState(mode === 'editor');
  const [showAisles, setShowAisles] = useState(mode === 'editor');
  const [animRunning, setAnimRunning] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<'overview' | 'atrium' | 'top'>(
    cameraModeOverride === 'top' ? 'top' : mode === 'editor' ? 'top' : 'overview'
  );
  const [webglLost, setWebglLost] = useState(false);

  // Refs synced for scene loop without tearing down WebGL context
  const onSelectBoothRef = useRef(onSelectBooth);
  onSelectBoothRef.current = onSelectBooth;

  const animRunningRef = useRef(animRunning);
  animRunningRef.current = animRunning;

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    dynamicGroup: THREE.Group;
    hallEnvGroup: THREE.Group;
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

    // Mandatory studio environment reflection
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

    // Warm/cool studio lighting rig (<=3 shadow casters)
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
      dynamicGroup,
      hallEnvGroup,
      pickables: [],
      rigs: [],
      cameraGoal: null,
      maxAniso,
      isSoftGl,
      shadowTex,
    };

    // Cancel scripted camera glide when user grabs canvas
    controls.addEventListener('start', () => {
      if (sceneRefs.current) sceneRefs.current.cameraGoal = null;
    });

    // Raycasting click selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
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
      const refs = sceneRefs.current;
      if (!refs) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(refs.pickables, true);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // ResizeObserver keeps viewport locked inside its container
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

    // Software WebGL safe loop pacing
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

    function tick() {
      if (disposed) return;
      const refs = sceneRefs.current;
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.elapsedTime;

      if (refs) {
        if (refs.cameraGoal) {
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
      renderer.domElement.removeEventListener('webglcontextlost', handleLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleRestored);
      controls.dispose();
      shadowTex.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Build static architectural hall shell when activeHall changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { hallEnvGroup, maxAniso } = refs;
    while (hallEnvGroup.children.length > 0) {
      const child = hallEnvGroup.children[0];
      hallEnvGroup.remove(child);
    }

    const hall = HALL_SPECS[activeHall];
    const hw = hall.width;
    const hd = hall.depth;

    // Ground slab with 1m / 3m architectural grid
    const floorTex = createHallFloorTexture(maxAniso);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.3, hd), floorMat);
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    hallEnvGroup.add(floor);

    // Subtle extended apron outside hall walls (prevents floating island look)
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 160),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.92, metalness: 0.0 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.32;
    hallEnvGroup.add(apron);

    // Architectural back & side perimeter walls (lower cutaway on front so camera never gets blocked)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, metalness: 0.05 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.78 });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hw, hall.height, 0.5), wallMat);
    backWall.position.set(0, hall.height / 2, -hd / 2 - 0.25);
    backWall.receiveShadow = true;
    hallEnvGroup.add(backWall);

    // Hall signage panel on back wall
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

    // Structural steel columns along walls (instanced-feel clean loop)
    for (let x = -hw / 2; x <= hw / 2; x += 12) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, hall.height, 0.42), steelMat);
      col.position.set(x, hall.height / 2, -hd / 2 + 0.22);
      col.castShadow = true;
      hallEnvGroup.add(col);
    }

    // Main atrium reception counter at south entrance center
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

    // Rest area benches in central atrium
    for (const bx of [-4.2, 4.2]) {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.48, 0.78),
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.05 })
      );
      bench.position.set(bx, 0.24, 2.5);
      bench.castShadow = true;
      hallEnvGroup.add(bench);
    }

    // Public aisle strips overlay
    if (showAisles) {
      const aisleMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.14,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      // Main East-West aisle
      const ew = new THREE.Mesh(new THREE.PlaneGeometry(hw - 2, 4.2), aisleMat);
      ew.rotation.x = -Math.PI / 2;
      ew.position.set(0, 0.025, 1.0);
      hallEnvGroup.add(ew);

      // Main North-South aisle
      const ns = new THREE.Mesh(new THREE.PlaneGeometry(4.4, hd - 2), aisleMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(0, 0.025, 0);
      hallEnvGroup.add(ns);
    }
  }, [activeHall, showAisles]);

  // Rebuild dynamic booths whenever booths, activeHall, selection, or overlay flags change
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { dynamicGroup, pickables, rigs, maxAniso, isSoftGl, shadowTex } = refs;

    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
    }
    pickables.length = 0;
    rigs.length = 0;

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
      pickables.push(boothRoot);

      // Raised booth platform (16cm tall standard exhibition floor)
      const platformH = 0.16;
      const platformColor = booth.status === 'Available' ? 0xdbeafe : 0xffffff;
      const platform = new THREE.Mesh(
        new THREE.BoxGeometry(booth.width, platformH, booth.depth),
        new THREE.MeshStandardMaterial({
          color: platformColor,
          roughness: 0.45,
          metalness: 0.1,
        })
      );
      platform.position.y = platformH / 2;
      platform.receiveShadow = true;
      platform.castShadow = true;
      platform.userData = { boothId: booth.id };
      boothRoot.add(platform);

      // Colored trim border along platform edge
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

      // Contact shadow underneath platform
      const contact = new THREE.Mesh(
        new THREE.PlaneGeometry(booth.width * 1.12, booth.depth * 1.12),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
      );
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.01;
      boothRoot.add(contact);

      // Back backdrop wall + main LED screen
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

        // Display screen graphic
        const screenW = Math.min(wallW * 0.72, 6.2);
        const screenH = Math.min(backH * 0.6, 3.0);
        const scrTex = createScreenTexture(booth.screenHeadline, booth.tagline, booth.accentColor, maxAniso);
        const screenMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(screenW, screenH),
          new THREE.MeshStandardMaterial({ map: scrTex, roughness: 0.28, metalness: 0.1 })
        );
        screenMesh.position.set(0, platformH + backH * 0.52, -booth.depth / 2 + 0.39);
        boothRoot.add(screenMesh);

        // Overhead fascia gantry & sign for M/L/XL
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
        }

        // Front reception counter (for M/L/XL)
        if (booth.width >= 6) {
          const counter = new THREE.Mesh(
            new THREE.BoxGeometry(Math.min(2.4, booth.width * 0.28), 0.96, 0.65),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38, metalness: 0.35 })
          );
          counter.position.set(-booth.width * 0.28, platformH + 0.48, booth.depth / 2 - 0.95);
          counter.castShadow = true;
          boothRoot.add(counter);
        }
      }

      // Composite industrial equipment inside authorized bounds
      if (booth.equipmentKind !== 'empty') {
        const eqScale =
          booth.tier === 'S' ? 0.85 : booth.tier === 'M' ? 0.95 : booth.tier === 'L' ? 1.05 : 1.15;
        const built = buildCompositeEquipment(booth.equipmentKind, booth.accentColor, eqScale, isSoftGl);
        built.group.position.set(booth.equipmentOffsetX, platformH, booth.equipmentOffsetZ);
        boothRoot.add(built.group);
        if (built.rig) {
          rigs.push({ rig: built.rig, boothAnimActive: booth.animationActive });
        }
      }

      // Spatial bounds wireframe overlay (highlights red on spatial collision/error, cobalt when selected)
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

      // Spatial anchor markers (Entrance + AI Agent Stand)
      if (showAnchors) {
        // Entrance marker cone pointing +Z
        const entryPin = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 0.55, 8),
          new THREE.MeshBasicMaterial({ color: 0x1d4ed8 })
        );
        entryPin.rotation.x = Math.PI / 2;
        entryPin.position.set(0, 0.45, booth.depth / 2 + 0.35);
        boothRoot.add(entryPin);

        // AI Agent standing beacon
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
  }, [booths, activeHall, selectedBoothId, showBounds, showAnchors]);

  // Smoothly focus camera on preset or selected booth
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (cameraPreset === 'top') {
      refs.cameraGoal = {
        pos: new THREE.Vector3(0, 62, 0.01),
        target: new THREE.Vector3(0, 0, 0),
      };
    } else if (cameraPreset === 'atrium') {
      refs.cameraGoal = {
        pos: new THREE.Vector3(0, 6.2, 22),
        target: new THREE.Vector3(0, 2.2, -6),
      };
    } else {
      refs.cameraGoal = {
        pos: new THREE.Vector3(0, 25, 38),
        target: new THREE.Vector3(0, 1.2, -2),
      };
    }
  }, [cameraPreset, activeHall]);

  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || !selectedBoothId) return;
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
  }, [selectedBoothId, activeHall]);

  return (
    <div className="relative w-full h-full min-h-[420px] overflow-hidden bg-[#EEF2F6]">
      <div ref={mountRef} className="w-full h-full" />

      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-800 z-20">
          <div className="text-center max-w-sm px-6">
            <p className="font-display font-semibold text-base">WebGL 上下文已暂停</p>
            <p className="text-sm text-slate-500 mt-1">正在等待 GPU 恢复渲染，展厅空间数据已安全保留。</p>
          </div>
        </div>
      )}

      {/* Subtle corner coordinate baseline label (no pill island) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2 text-xs text-slate-600 font-mono bg-white/90 px-3 py-1.5 border border-slate-200 rounded-md">
        <span>{HALL_SPECS[activeHall].name}</span>
        <span className="text-slate-300">|</span>
        <span>RH · Y-up · +Z fwd · 1u = 1m</span>
        <span className="text-slate-300">|</span>
        <span>Adapter: Three.js</span>
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      {showControlsDock && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 max-w-[94vw]">
          <div className="flex flex-col items-center">
            <button
              onClick={() => setDockCollapsed((c) => !c)}
              className="mb-1.5 flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-t-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
            </button>

            {!dockCollapsed && (
              <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg shadow-sm">
                {/* Hall switcher */}
                {onChangeHall && (
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                    {(['hall-a', 'hall-b'] as HallId[]).map((hid) => (
                      <button
                        key={hid}
                        onClick={() => onChangeHall(hid)}
                        className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activeHall === hid
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {HALL_SPECS[hid].name}
                      </button>
                    ))}
                  </div>
                )}

                <div className="h-5 w-px bg-slate-200 hidden sm:block" />

                {/* Camera Presets */}
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                  <button
                    onClick={() => setCameraPreset('overview')}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraPreset === 'overview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Move3d className="w-3.5 h-3.5" />
                    Overview
                  </button>
                  <button
                    onClick={() => setCameraPreset('atrium')}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraPreset === 'atrium' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Walkthrough
                  </button>
                  <button
                    onClick={() => setCameraPreset('top')}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraPreset === 'top' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Grid className="w-3.5 h-3.5" />
                    Plan
                  </button>
                </div>

                <div className="h-5 w-px bg-slate-200 hidden sm:block" />

                {/* Overlay Toggles */}
                <button
                  onClick={() => setShowBounds((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showBounds ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Bounds
                </button>
                <button
                  onClick={() => setShowAnchors((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showAnchors ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  Anchors
                </button>
                <button
                  onClick={() => setShowAisles((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showAisles ? 'border-emerald-700 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {showAisles ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  Aisles
                </button>

                <button
                  onClick={() => setAnimRunning((v) => !v)}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {animRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {animRunning ? 'Pause' : 'Play'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

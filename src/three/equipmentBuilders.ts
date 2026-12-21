import * as THREE from 'three';
import { EquipmentKind } from '../types/pureexpo';
import type { PBRTextureSet } from './proceduralTextures';

export interface AnimatedRig {
  update: (elapsed: number, active: boolean) => void;
}

export interface BuiltEquipment {
  group: THREE.Group;
  rig?: AnimatedRig;
}

export interface EquipmentPBRAssets {
  brushedMetal: PBRTextureSet;
  powderCoatBump: THREE.CanvasTexture;
  hazardTape: THREE.CanvasTexture;
}

function makeMat(
  color: string | number,
  metalness: number,
  roughness: number,
  emissive?: number,
  emissiveIntensity = 0,
  bumpMap?: THREE.Texture,
  bumpScale = 0.008
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive: emissive ?? 0x000000,
    emissiveIntensity,
    ...(bumpMap ? { bumpMap, bumpScale } : {}),
  });
}

export function buildCompositeEquipment(
  kind: EquipmentKind,
  accentHex: string,
  scaleFactor = 1,
  isSoftwareGl = false,
  pbr?: EquipmentPBRAssets
): BuiltEquipment {
  const group = new THREE.Group();
  group.name = `equipment-${kind}`;

  const bumpTex = pbr?.powderCoatBump;

  const darkSteel = makeMat(0x1e293b, 0.72, 0.34, undefined, 0, bumpTex, 0.009);
  const brushedAlu = pbr?.brushedMetal
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbr.brushedMetal.map,
        roughnessMap: pbr.brushedMetal.roughnessMap,
        bumpMap: pbr.brushedMetal.bumpMap,
        bumpScale: 0.014,
        metalness: 0.88,
        roughness: 1.0,
      })
    : makeMat(0xcbd5e1, 0.85, 0.24);
  const mattePolymer = makeMat(0x334155, 0.14, 0.76, undefined, 0, bumpTex, 0.008);
  const industrialWhite = makeMat(0xe2e8f0, 0.2, 0.4, undefined, 0, bumpTex, 0.006);
  const safetyYellow = makeMat(0xf59e0b, 0.12, 0.52);
  const accentMat = makeMat(accentHex, 0.36, 0.34, undefined, 0, bumpTex, 0.006);
  const hazardMat = pbr?.hazardTape
    ? new THREE.MeshStandardMaterial({
        map: pbr.hazardTape,
        roughness: 0.62,
        metalness: 0.08,
      })
    : safetyYellow;

  const glassMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        metalness: 0.1,
        roughness: 0.15,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xdbeafe,
        metalness: 0.05,
        roughness: 0.08,
        transmission: 0.72,
        ior: 1.5,
        thickness: 0.15,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });

  let rig: AnimatedRig | undefined;

  if (kind === 'robot-arm') {
    // Safety floor zone pad with perimeter hazard tape strips
    const zonePad = new THREE.Mesh(
      new THREE.BoxGeometry(4.9, 0.025, 4.1),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.05, ...(bumpTex ? { bumpMap: bumpTex, bumpScale: 0.005 } : {}) })
    );
    zonePad.position.set(0, 0.012, 0);
    zonePad.receiveShadow = true;
    group.add(zonePad);

    const tapeFront = new THREE.Mesh(new THREE.BoxGeometry(4.94, 0.028, 0.16), hazardMat);
    tapeFront.position.set(0, 0.014, 2.02);
    group.add(tapeFront);
    const tapeBack = tapeFront.clone();
    tapeBack.position.z = -2.02;
    group.add(tapeBack);
    const tapeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 4.1), hazardMat);
    tapeL.position.set(-2.42, 0.014, 0);
    group.add(tapeL);
    const tapeR = tapeL.clone();
    tapeR.position.x = 2.42;
    group.add(tapeR);

    // Grounded mounting plinth with anchor bolts
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.28, 0.32, 24), darkSteel);
    plinth.position.y = 0.16;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI * 2) / 8;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 6), brushedAlu);
      bolt.position.set(Math.cos(ang) * 1.06, 0.34, Math.sin(ang) * 1.06);
      group.add(bolt);
    }

    const anchorRing = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 24), accentMat);
    anchorRing.position.y = 0.36;
    group.add(anchorRing);

    // Waist turret (rotates)
    const waist = new THREE.Group();
    waist.position.y = 0.4;
    group.add(waist);

    const baseDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 0.72, 20), brushedAlu);
    baseDrum.position.y = 0.36;
    baseDrum.castShadow = true;
    waist.add(baseDrum);

    const waistCollar = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 24), darkSteel);
    waistCollar.rotation.x = Math.PI / 2;
    waistCollar.position.y = 0.7;
    waist.add(waistCollar);

    const yokeL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.58), accentMat);
    yokeL.position.set(-0.34, 0.92, 0);
    yokeL.castShadow = true;
    waist.add(yokeL);

    const yokeR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.58), accentMat);
    yokeR.position.set(0.34, 0.92, 0);
    yokeR.castShadow = true;
    waist.add(yokeR);

    // Shoulder pivot + Lower arm
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 1.22, 0);
    waist.add(shoulder);

    const shoulderAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.98, 16), darkSteel);
    shoulderAxle.rotation.z = Math.PI / 2;
    shoulder.add(shoulderAxle);

    const shoulderCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 16), brushedAlu);
    shoulderCap.rotation.z = Math.PI / 2;
    shoulderCap.position.x = 0.5;
    shoulder.add(shoulderCap);

    const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.85, 0.36), industrialWhite);
    lowerArm.position.set(0, 0.92, 0);
    lowerArm.castShadow = true;
    shoulder.add(lowerArm);

    const armRib = new THREE.Mesh(new THREE.BoxGeometry(0.37, 1.25, 0.1), brushedAlu);
    armRib.position.set(0, 0.95, 0);
    shoulder.add(armRib);

    const motorCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.52, 16), mattePolymer);
    motorCap.rotation.z = Math.PI / 2;
    motorCap.position.set(0, 0.15, -0.22);
    shoulder.add(motorCap);

    // Elbow pivot + Upper arm
    const elbow = new THREE.Group();
    elbow.position.set(0, 1.82, 0);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.56, 16), darkSteel);
    elbowJoint.rotation.z = Math.PI / 2;
    elbow.add(elbowJoint);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 1.65), accentMat);
    upperArm.position.set(0, 0.05, 0.78);
    upperArm.castShadow = true;
    elbow.add(upperArm);

    const servoTube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 10), brushedAlu);
    servoTube.rotation.x = Math.PI / 2;
    servoTube.position.set(0, 0.23, 0.72);
    elbow.add(servoTube);

    // Wrist & Gripper
    const wrist = new THREE.Group();
    wrist.position.set(0, 0.05, 1.65);
    elbow.add(wrist);

    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.24, 16), brushedAlu);
    flange.rotation.x = Math.PI / 2;
    wrist.add(flange);

    const jawL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.32), darkSteel);
    jawL.position.set(-0.11, 0, 0.24);
    wrist.add(jawL);

    const jawR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.32), darkSteel);
    jawR.position.set(0.11, 0, 0.24);
    wrist.add(jawR);

    // Subtle safety perimeter posts with floor base plates
    const fencePositions: Array<[number, number]> = [[-2.4, 2.0], [2.4, 2.0], [-2.4, -2.0], [2.4, -2.0]];
    for (const [fx, fz] of fencePositions) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.05, 10), safetyYellow);
      post.position.set(fx, 0.525, fz);
      post.castShadow = true;
      group.add(post);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.22), darkSteel);
      foot.position.set(fx, 0.025, fz);
      group.add(foot);
    }

    const railBack = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.06, 0.06), safetyYellow);
    railBack.position.set(0, 0.95, -2.0);
    group.add(railBack);

    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 4.0), safetyYellow);
    railL.position.set(-2.4, 0.95, 0);
    group.add(railL);

    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 4.0), safetyYellow);
    railR.position.set(2.4, 0.95, 0);
    group.add(railR);

    // Pallet base target
    const targetPallet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 1.1), mattePolymer);
    targetPallet.position.set(1.5, 0.08, 1.1);
    targetPallet.castShadow = true;
    group.add(targetPallet);
    const workCube = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), brushedAlu);
    workCube.position.set(1.5, 0.44, 1.1);
    workCube.castShadow = true;
    group.add(workCube);

    rig = {
      update: (elapsed, active) => {
        if (!active) return;
        waist.rotation.y = Math.sin(elapsed * 0.55) * 0.95;
        shoulder.rotation.x = 0.25 + Math.sin(elapsed * 0.9) * 0.22;
        elbow.rotation.x = 0.35 + Math.cos(elapsed * 0.9) * 0.28;
        wrist.rotation.z = elapsed * 0.7;
      },
    };
  } else if (kind === 'cnc-machine') {
    // Base bed + front safety kick stripe
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.75, 2.8), darkSteel);
    base.position.y = 0.375;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const kickStripe = new THREE.Mesh(new THREE.BoxGeometry(4.44, 0.11, 0.06), hazardMat);
    kickStripe.position.set(0, 0.12, 1.42);
    group.add(kickStripe);

    // Main outer enclosure
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.3, 2.6, 0.65), industrialWhite);
    backWall.position.set(0, 1.85, -1.05);
    backWall.castShadow = true;
    group.add(backWall);

    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.6, 2.65), industrialWhite);
    sideL.position.set(-1.88, 1.85, 0);
    sideL.castShadow = true;
    group.add(sideL);

    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.6, 2.65), industrialWhite);
    sideR.position.set(1.88, 1.85, 0);
    sideR.castShadow = true;
    group.add(sideR);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.38, 2.85), accentMat);
    roof.position.set(0, 3.25, 0);
    roof.castShadow = true;
    group.add(roof);

    // Brushed metal mullions framing the safety window
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.14), brushedAlu);
    mullionH.position.set(0, 2.94, 1.26);
    group.add(mullionH);
    const mullionBot = mullionH.clone();
    mullionBot.position.y = 0.9;
    group.add(mullionBot);
    const mullionMid = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.08, 0.14), brushedAlu);
    mullionMid.position.set(0, 1.92, 1.26);
    group.add(mullionMid);

    // Interior machining table & spinning spindle
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 1.1), brushedAlu);
    table.position.set(0, 0.92, -0.05);
    group.add(table);

    const spindle = new THREE.Group();
    spindle.position.set(0, 2.3, -0.15);
    group.add(spindle);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.85, 0.56), darkSteel);
    head.position.y = 0.1;
    spindle.add(head);
    const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.45, 16), brushedAlu);
    chuck.position.y = -0.5;
    spindle.add(chuck);

    // Tinted safety glass window (renderOrder higher)
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.95, 0.08), glassMat);
    glass.position.set(0, 1.92, 1.24);
    glass.renderOrder = 2;
    group.add(glass);

    // Control pendant arm on right
    const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.95, 0.22), darkSteel);
    pendant.position.set(2.38, 1.85, 1.15);
    pendant.rotation.y = -0.3;
    pendant.castShadow = true;
    group.add(pendant);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.38),
      makeMat(0x0ea5e9, 0.1, 0.25, 0x0284c7, 0.72)
    );
    screen.position.set(2.34, 1.98, 1.27);
    screen.rotation.y = -0.3;
    group.add(screen);

    // Tool tower / 3-tier industrial stack light beacon
    const beaconPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8), brushedAlu);
    beaconPole.position.set(-1.6, 3.65, 0.9);
    group.add(beaconPole);
    const beaconGreen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.12, 12),
      makeMat(0x10b981, 0.1, 0.25, 0x10b981, 0.85)
    );
    beaconGreen.position.set(-1.6, 3.9, 0.9);
    group.add(beaconGreen);
    const beaconAmber = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.1, 12),
      makeMat(0xf59e0b, 0.1, 0.35, 0xf59e0b, 0.22)
    );
    beaconAmber.position.set(-1.6, 4.02, 0.9);
    group.add(beaconAmber);
    const beaconRed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.1, 12),
      makeMat(0xef4444, 0.1, 0.35)
    );
    beaconRed.position.set(-1.6, 4.13, 0.9);
    group.add(beaconRed);

    rig = {
      update: (elapsed, active) => {
        if (!active) return;
        spindle.position.x = Math.sin(elapsed * 1.1) * 0.6;
        spindle.position.y = 2.15 + Math.cos(elapsed * 1.7) * 0.22;
        chuck.rotation.y = elapsed * 10;
      },
    };
  } else if (kind === 'conveyor-cell') {
    // Conveyor side rails
    const railL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 0.12), brushedAlu);
    railL.position.set(0, 0.95, 0.56);
    railL.castShadow = true;
    group.add(railL);
    const railR = railL.clone();
    railR.position.z = -0.56;
    group.add(railR);

    // Belt deck
    const belt = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.12, 0.98), mattePolymer);
    belt.position.set(0, 0.92, 0);
    belt.receiveShadow = true;
    group.add(belt);

    // Support legs + foot pads
    for (const lx of [-1.5, 0, 1.5]) {
      for (const lz of [-0.52, 0.52]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), darkSteel);
        leg.position.set(lx, 0.45, lz);
        leg.castShadow = true;
        group.add(leg);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.24), brushedAlu);
        pad.position.set(lx, 0.02, lz);
        group.add(pad);
      }
    }

    // Rollers
    for (let i = -3; i <= 3; i++) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 12), brushedAlu);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(i * 0.52, 0.92, 0);
      group.add(roller);
    }

    // Vision inspection gantry arch
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.45, 0.22), accentMat);
    postL.position.set(0, 1.65, -0.72);
    postL.castShadow = true;
    group.add(postL);
    const postR = postL.clone();
    postR.position.z = 0.72;
    group.add(postR);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 1.68), darkSteel);
    bridge.position.set(0, 2.35, 0);
    bridge.castShadow = true;
    group.add(bridge);
    const cameraLens = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.26, 16), brushedAlu);
    cameraLens.position.set(0, 2.1, 0);
    group.add(cameraLens);
    const ringLight = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.028, 8, 20),
      makeMat(0xe0f2fe, 0.1, 0.2, 0x38bdf8, 0.9)
    );
    ringLight.rotation.x = Math.PI / 2;
    ringLight.position.set(0, 1.98, 0);
    group.add(ringLight);

    // Moving inspection crates
    const boxes: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.34, 0.46),
        i === 1 ? accentMat : industrialWhite
      );
      crate.position.set(-1.3 + i * 1.2, 1.15, 0);
      crate.castShadow = true;
      group.add(crate);
      boxes.push(crate);
    }

    rig = {
      update: (elapsed, active) => {
        if (!active) return;
        boxes.forEach((b, idx) => {
          const t = ((elapsed * 0.65 + idx * 1.25) % 3.6) - 1.8;
          b.position.x = t;
        });
      },
    };
  } else if (kind === 'lidar-totem') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 0.26, 20), darkSteel);
    base.position.y = 0.13;
    base.castShadow = true;
    group.add(base);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.022, 8, 28),
      makeMat(0x38bdf8, 0.2, 0.2, 0x38bdf8, 0.75)
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.27;
    group.add(glowRing);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.85, 16), brushedAlu);
    mast.position.y = 1.12;
    mast.castShadow = true;
    group.add(mast);

    // Cooling fins collar
    for (let fy = 1.45; fy <= 1.75; fy += 0.1) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 18), darkSteel);
      fin.position.y = fy;
      group.add(fin);
    }

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.42, 24), darkSteel);
    head.position.y = 2.25;
    head.castShadow = true;
    group.add(head);

    const opticBand = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.16, 24), accentMat);
    opticBand.position.y = 2.25;
    group.add(opticBand);

    const scanner = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.68),
      makeMat(0xf59e0b, 0.2, 0.2, 0xf59e0b, 0.85)
    );
    scanner.position.y = 2.52;
    group.add(scanner);

    rig = {
      update: (elapsed, active) => {
        if (!active) return;
        scanner.rotation.y = elapsed * 2.5;
      },
    };
  } else if (kind === 'agv-fleet') {
    // Charging dock station
    const dock = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.55), darkSteel);
    dock.position.set(-2.4, 0.75, -1.8);
    dock.castShadow = true;
    group.add(dock);
    const dockFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.1, 0.6), brushedAlu);
    dockFrame.position.set(-2.4, 1.52, -1.8);
    group.add(dockFrame);
    const dockStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.12, 0.08),
      makeMat(0x10b981, 0.2, 0.3, 0x10b981, 0.75)
    );
    dockStrip.position.set(-2.4, 1.25, -1.5);
    group.add(dockStrip);

    // Helper for AMR unit
    const buildAmr = (hasPallet: boolean) => {
      const amr = new THREE.Group();
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.38, 1.05), industrialWhite);
      chassis.position.y = 0.3;
      chassis.castShadow = true;
      amr.add(chassis);
      const topPlate = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.05, 0.94), brushedAlu);
      topPlate.position.y = 0.5;
      amr.add(topPlate);
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.1, 1.12), hazardMat);
      bumper.position.y = 0.16;
      amr.add(bumper);
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 16), accentMat);
      dome.position.set(0.55, 0.58, 0);
      amr.add(dome);
      for (const wx of [-0.45, 0.45]) {
        for (const wz of [-0.52, 0.52]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 14), mattePolymer);
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(wx, 0.16, wz);
          amr.add(wheel);
        }
      }
      if (hasPallet) {
        const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 0.95), darkSteel);
        pallet.position.y = 0.58;
        amr.add(pallet);
        const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.68, 0.8), accentMat);
        cargo.position.y = 0.98;
        cargo.castShadow = true;
        amr.add(cargo);
      }
      return amr;
    };

    const amr1 = buildAmr(true);
    amr1.position.set(0, 0, 0.8);
    group.add(amr1);

    const amr2 = buildAmr(false);
    amr2.position.set(-2.4, 0, -0.5);
    amr2.rotation.y = Math.PI / 2;
    group.add(amr2);

    // Guidance track strip on booth floor
    const track = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.02, 0.14), accentMat);
    track.position.set(0, 0.015, 0.8);
    group.add(track);

    rig = {
      update: (elapsed, active) => {
        if (!active) return;
        amr1.position.x = Math.sin(elapsed * 0.7) * 1.9;
        amr2.position.z = -0.3 + Math.sin(elapsed * 0.45 + 1.2) * 0.9;
      },
    };
  } else if (kind === 'twin-island') {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.35, 0.95, 24), darkSteel);
    core.position.y = 0.475;
    core.castShadow = true;
    group.add(core);

    const baseGlow = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.03, 8, 32),
      makeMat(accentHex, 0.2, 0.2, 0x38bdf8, 0.65)
    );
    baseGlow.rotation.x = Math.PI / 2;
    baseGlow.position.y = 0.04;
    group.add(baseGlow);

    const capTrim = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.07, 24), brushedAlu);
    capTrim.position.y = 0.98;
    group.add(capTrim);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.05, 10, 32), accentMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.65;
    group.add(ring);

    const holoBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.95), brushedAlu);
    holoBase.position.y = 1.25;
    group.add(holoBase);

    const dome = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 1.4, 24, 1, true), glassMat);
    dome.position.y = 1.72;
    dome.renderOrder = 2;
    group.add(dome);

    const twinNodes = new THREE.Group();
    twinNodes.position.y = 1.85;
    group.add(twinNodes);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const node = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.28),
        i % 2 === 0 ? accentMat : brushedAlu
      );
      node.position.set(Math.cos(ang) * 0.78, 0, Math.sin(ang) * 0.78);
      twinNodes.add(node);
    }

    rig = {
      update: (elapsed, active) => {
        if (!active) return;
        twinNodes.rotation.y = elapsed * 0.65;
        ring.rotation.z = elapsed * 0.35;
      },
    };
  }

  group.scale.setScalar(scaleFactor);
  return { group, rig };
}

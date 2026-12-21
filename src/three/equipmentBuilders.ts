import * as THREE from 'three';
import { EquipmentKind } from '../types/pureexpo';

export interface AnimatedRig {
  update: (elapsed: number, active: boolean) => void;
}

export interface BuiltEquipment {
  group: THREE.Group;
  rig?: AnimatedRig;
}

function makeMat(color: string | number, metalness: number, roughness: number, emissive?: number, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive: emissive ?? 0x000000,
    emissiveIntensity,
  });
}

export function buildCompositeEquipment(
  kind: EquipmentKind,
  accentHex: string,
  scaleFactor = 1,
  isSoftwareGl = false
): BuiltEquipment {
  const group = new THREE.Group();
  group.name = `equipment-${kind}`;
  const accent = new THREE.Color(accentHex);

  const darkSteel = makeMat(0x1e293b, 0.72, 0.34);
  const brushedAlu = makeMat(0xcbd5e1, 0.85, 0.24);
  const mattePolymer = makeMat(0x334155, 0.15, 0.76);
  const industrialWhite = makeMat(0xe2e8f0, 0.22, 0.42);
  const safetyYellow = makeMat(0xf59e0b, 0.12, 0.58);
  const accentMat = makeMat(accentHex, 0.35, 0.36);

  const glassMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({ color: 0x93c5fd, metalness: 0.1, roughness: 0.15, transparent: true, opacity: 0.38, depthWrite: false })
    : new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, metalness: 0.05, roughness: 0.08, transmission: 0.72, ior: 1.5, thickness: 0.15, transparent: true, opacity: 0.9, depthWrite: false });

  let rig: AnimatedRig | undefined;

  if (kind === 'robot-arm') {
    // Grounded mounting plinth
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.28, 0.32, 24), darkSteel);
    plinth.position.y = 0.16;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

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

    const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.85, 0.36), industrialWhite);
    lowerArm.position.set(0, 0.92, 0);
    lowerArm.castShadow = true;
    shoulder.add(lowerArm);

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

    // Subtle safety perimeter posts
    const fencePositions: Array<[number, number]> = [[-2.4, 2.0], [2.4, 2.0], [-2.4, -2.0], [2.4, -2.0]];
    for (const [fx, fz] of fencePositions) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8), safetyYellow);
      post.position.set(fx, 0.525, fz);
      group.add(post);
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
    // Base bed
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.75, 2.8), darkSteel);
    base.position.y = 0.375;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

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
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.38), makeMat(0x0ea5e9, 0.1, 0.3, 0x0284c7, 0.6));
    screen.position.set(2.34, 1.98, 1.27);
    screen.rotation.y = -0.3;
    group.add(screen);

    // Tool tower / beacon
    const beaconPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8), brushedAlu);
    beaconPole.position.set(-1.6, 3.65, 0.9);
    group.add(beaconPole);
    const beaconLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12), makeMat(0x10b981, 0.1, 0.3, 0x10b981, 0.7));
    beaconLamp.position.set(-1.6, 3.92, 0.9);
    group.add(beaconLamp);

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

    // Support legs
    for (const lx of [-1.5, 0, 1.5]) {
      for (const lz of [-0.52, 0.52]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), darkSteel);
        leg.position.set(lx, 0.45, lz);
        leg.castShadow = true;
        group.add(leg);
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

    // Moving inspection crates
    const boxes: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.46), i === 1 ? accentMat : industrialWhite);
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

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.85, 16), brushedAlu);
    mast.position.y = 1.12;
    mast.castShadow = true;
    group.add(mast);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.42, 24), darkSteel);
    head.position.y = 2.25;
    head.castShadow = true;
    group.add(head);

    const opticBand = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.16, 24), accentMat);
    opticBand.position.y = 2.25;
    group.add(opticBand);

    const scanner = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.68), makeMat(0xf59e0b, 0.2, 0.2, 0xf59e0b, 0.8));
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
    const dockStrip = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.08), makeMat(0x10b981, 0.2, 0.3, 0x10b981, 0.6));
    dockStrip.position.set(-2.4, 1.25, -1.5);
    group.add(dockStrip);

    // Helper for AMR unit
    const buildAmr = (hasPallet: boolean) => {
      const amr = new THREE.Group();
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.38, 1.05), industrialWhite);
      chassis.position.y = 0.3;
      chassis.castShadow = true;
      amr.add(chassis);
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.1, 1.12), safetyYellow);
      bumper.position.y = 0.16;
      amr.add(bumper);
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 16), accentMat);
      dome.position.set(0.55, 0.56, 0);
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
        pallet.position.y = 0.55;
        amr.add(pallet);
        const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.68, 0.8), accentMat);
        cargo.position.y = 0.95;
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

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.05, 10, 32), accentMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.65;
    group.add(ring);

    const holoBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.95), brushedAlu);
    holoBase.position.y = 1.25;
    group.add(holoBase);

    const twinNodes = new THREE.Group();
    twinNodes.position.y = 1.85;
    group.add(twinNodes);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const node = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), i % 2 === 0 ? accentMat : brushedAlu);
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

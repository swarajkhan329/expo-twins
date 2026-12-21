import * as THREE from 'three';
import {
  createAsphaltPBRSet,
  createBannerFlagTexture,
  createDaylightSkyTexture,
  createParkLawnPBRSet,
  createPlazaStonePBRSet,
  createWaterBumpTexture,
} from './proceduralTextures';

export interface OutdoorParkOptions {
  hallWidth: number;
  hallDepth: number;
  hallWallHeight: number;
  hallCrownHeight: number;
  plazaDepth: number;
  hallCode: string;
  maxAnisotropy: number;
  isSoftwareGl: boolean;
}

export interface OutdoorParkHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

function createCanopyFasciaTexture(hallCode: string, maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle top/bottom anodized trim bars
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 0, c.width, 8);
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, c.height - 10, c.width, 10);

  // Clean brand mark left
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(48, 52, 88, 88);
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 42px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PE', 92, 97);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 58px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PUREEXPO', 166, 82);
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.fillText('INTERNATIONAL EXHIBITION CENTER · PARK CAMPUS', 168, 134);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '700 48px "JetBrains Mono", monospace';
  ctx.fillText(hallCode, 976, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildOutdoorPark(opts: OutdoorParkOptions): OutdoorParkHandle {
  const { hallWidth, hallDepth, hallWallHeight, plazaDepth, hallCode, maxAnisotropy, isSoftwareGl } = opts;
  const hw = hallWidth / 2;
  const hd = hallDepth / 2;

  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Procedural textures ---
  const lawnPBR = track(createParkLawnPBRSet(maxAnisotropy));
  const plazaPBR = track(createPlazaStonePBRSet(maxAnisotropy));
  const asphaltPBR = track(createAsphaltPBRSet(maxAnisotropy));
  const waterBump = track(createWaterBumpTexture(maxAnisotropy));
  const skyTex = track(createDaylightSkyTexture());
  const fasciaTex = track(createCanopyFasciaTexture(hallCode, maxAnisotropy));
  const flagTextures = [
    track(createBannerFlagTexture(0, hallCode, maxAnisotropy)),
    track(createBannerFlagTexture(1, hallCode, maxAnisotropy)),
    track(createBannerFlagTexture(2, hallCode, maxAnisotropy)),
  ];

  // --- 1. Sunny daylight sky dome ---
  const skyGeo = track(new THREE.SphereGeometry(380, 32, 20));
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.rotation.y = Math.PI * 0.15;
  group.add(skyMesh);

  // Subtle drifting 3D cumulus clouds high overhead for living daylight parallax
  const cloudGroup = new THREE.Group();
  const cloudMat = track(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      fog: false,
    })
  );
  const cloudPuffGeo = track(new THREE.SphereGeometry(1, 10, 8));
  const clouds: { mesh: THREE.Group; baseX: number; speed: number }[] = [];
  const cloudDefs = [
    { x: -120, y: 88, z: -135, s: 14, sp: 1.4 },
    { x: 42, y: 94, z: -165, s: 18, sp: 1.0 },
    { x: 145, y: 86, z: -90, s: 13, sp: 1.6 },
    { x: -155, y: 96, z: -15, s: 15, sp: 1.15 },
    { x: 150, y: 92, z: 30, s: 12, sp: 1.35 },
    { x: -55, y: 102, z: -185, s: 16, sp: 0.9 },
  ];
  for (const cd of cloudDefs) {
    const cg = new THREE.Group();
    cg.position.set(cd.x, cd.y, cd.z);
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set((i - 1.5) * cd.s * 0.72, (i === 1 || i === 2 ? 0.25 : 0) * cd.s, (i % 2) * 3 - 1.5);
      puff.scale.set(cd.s * (0.95 + (i % 2) * 0.22), cd.s * 0.34, cd.s * 0.62);
      cg.add(puff);
    }
    cloudGroup.add(cg);
    clouds.push({ mesh: cg, baseX: cd.x, speed: cd.sp });
  }
  group.add(cloudGroup);

  // --- 2. Vast mowed park lawn ---
  const lawnGeo = track(new THREE.PlaneGeometry(660, 660));
  const lawnMat = track(
    new THREE.MeshStandardMaterial({
      map: lawnPBR.map,
      roughnessMap: lawnPBR.roughnessMap,
      bumpMap: lawnPBR.bumpMap,
      bumpScale: 0.08,
      roughness: 0.94,
      metalness: 0.0,
    })
  );
  const lawnMesh = new THREE.Mesh(lawnGeo, lawnMat);
  lawnMesh.rotation.x = -Math.PI / 2;
  lawnMesh.position.y = -0.06;
  lawnMesh.receiveShadow = !isSoftwareGl;
  group.add(lawnMesh);

  // --- 3. Distant rolling green horizon hills ---
  const hillGeo = track(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5));
  const hillMatA = track(new THREE.MeshStandardMaterial({ color: 0x628c5c, roughness: 0.96, metalness: 0.0 }));
  const hillMatB = track(new THREE.MeshStandardMaterial({ color: 0x527a4d, roughness: 0.96, metalness: 0.0 }));
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + 0.14;
    const dist = 215 + (i % 3) * 28;
    const hill = new THREE.Mesh(hillGeo, i % 2 === 0 ? hillMatA : hillMatB);
    hill.position.set(Math.cos(angle) * dist, -2, Math.sin(angle) * dist);
    hill.scale.set(58 + (i % 4) * 18, 14 + (i % 3) * 9, 44 + (i % 2) * 16);
    hill.rotation.y = angle + Math.PI * 0.5;
    group.add(hill);
  }

  // --- 4. South outdoor granite plaza & perimeter walkways ---
  const plazaMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaPBR.map,
      roughnessMap: plazaPBR.roughnessMap,
      bumpMap: plazaPBR.bumpMap,
      bumpScale: 0.05,
      roughness: 0.72,
      metalness: 0.04,
    })
  );
  const darkGraniteMat = track(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.1 })
  );
  const curbMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.7, metalness: 0.05 })
  );

  const plazaW = hallWidth + 16;
  const southPlazaGeo = track(new THREE.BoxGeometry(plazaW, 0.14, plazaDepth + 4));
  const southPlaza = new THREE.Mesh(southPlazaGeo, plazaMat);
  southPlaza.position.set(0, -0.075, hd + (plazaDepth + 4) / 2);
  southPlaza.receiveShadow = !isSoftwareGl;
  group.add(southPlaza);

  // Side & rear perimeter walkways around the hall exterior
  const sideWalkGeo = track(new THREE.BoxGeometry(10, 0.12, hallDepth + 12));
  for (const sx of [-1, 1]) {
    const sw = new THREE.Mesh(sideWalkGeo, plazaMat);
    sw.position.set(sx * (hw + 5), -0.07, -2);
    sw.receiveShadow = !isSoftwareGl;
    group.add(sw);
  }
  const northWalkGeo = track(new THREE.BoxGeometry(hallWidth + 20, 0.12, 10));
  const northWalk = new THREE.Mesh(northWalkGeo, plazaMat);
  northWalk.position.set(0, -0.07, -hd - 5);
  northWalk.receiveShadow = !isSoftwareGl;
  group.add(northWalk);

  // Central ceremonial dark-granite approach carpet
  const carpetGeo = track(new THREE.BoxGeometry(17.5, 0.03, plazaDepth + 16));
  const carpet = new THREE.Mesh(carpetGeo, darkGraniteMat);
  carpet.position.set(0, 0.004, hd + (plazaDepth + 14) / 2);
  carpet.receiveShadow = !isSoftwareGl;
  group.add(carpet);

  // Subtle inlaid light borders on central approach
  const trimStripGeo = track(new THREE.BoxGeometry(0.45, 0.035, plazaDepth + 16));
  for (const tx of [-9.1, 9.1]) {
    const strip = new THREE.Mesh(trimStripGeo, curbMat);
    strip.position.set(tx, 0.006, hd + (plazaDepth + 14) / 2);
    group.add(strip);
  }

  // Granite plaza south edge curb
  const curbGeo = track(new THREE.BoxGeometry(plazaW + 0.6, 0.18, 0.7));
  const curbSouthL = new THREE.Mesh(track(new THREE.BoxGeometry((plazaW - 22) / 2, 0.18, 0.7)), curbMat);
  curbSouthL.position.set(-(plazaW + 22) / 4, 0.04, hd + plazaDepth + 4);
  group.add(curbSouthL);
  const curbSouthR = curbSouthL.clone();
  curbSouthR.position.x = (plazaW + 22) / 4;
  group.add(curbSouthR);
  // North lawn border curb behind hall
  const curbNorth = new THREE.Mesh(curbGeo, curbMat);
  curbNorth.position.set(0, 0.04, -hd - 10);
  group.add(curbNorth);

  // --- 5. Perimeter campus asphalt ring road ---
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: asphaltPBR.map,
      roughnessMap: asphaltPBR.roughnessMap,
      bumpMap: asphaltPBR.bumpMap,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const roadW = 13;
  const roadNorthZ = -hd - 34; // -84
  const roadSouthZ = hd + plazaDepth + 20; // +126
  const roadSpanX = hw + 36; // 106
  const hRoadGeo = track(new THREE.BoxGeometry(roadSpanX * 2 + roadW, 0.08, roadW));
  const vRoadGeo = track(new THREE.BoxGeometry(roadW, 0.08, roadSouthZ - roadNorthZ - roadW));
  for (const rz of [roadNorthZ, roadSouthZ]) {
    const rMesh = new THREE.Mesh(hRoadGeo, roadMat);
    rMesh.position.set(0, -0.045, rz);
    rMesh.receiveShadow = !isSoftwareGl;
    group.add(rMesh);
  }
  for (const rx of [-roadSpanX, roadSpanX]) {
    const rMesh = new THREE.Mesh(vRoadGeo, roadMat);
    rMesh.position.set(rx, -0.045, (roadNorthZ + roadSouthZ) / 2);
    rMesh.receiveShadow = !isSoftwareGl;
    group.add(rMesh);
  }
  // Dashed lane divider along south boulevard
  const dashMat = track(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
  const dashGeo = track(new THREE.BoxGeometry(4.5, 0.02, 0.25));
  for (let x = -roadSpanX + 8; x <= roadSpanX - 8; x += 11) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(x, 0.005, roadSouthZ);
    group.add(dash);
  }

  // --- 6. Monumental south glass curtain wall, cantilevered canopy & architectural fins ---
  const aluminumMat = track(
    new THREE.MeshStandardMaterial({ color: 0x263242, metalness: 0.72, roughness: 0.34 })
  );
  const brightSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78, roughness: 0.28 })
  );
  const glassMat = track(
    isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          color: 0x9ec5e6,
          roughness: 0.14,
          metalness: 0.28,
          transparent: true,
          opacity: 0.42,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x9ec5e6,
          roughness: 0.08,
          metalness: 0.12,
          transparent: true,
          opacity: 0.38,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
        })
  );

  // Flanking south curtain wall wings leaving central 36m grand open portal (x in [-18, +18])
  const portalHalf = 18;
  const wingW = hw - portalHalf; // 52m
  const wingCenterX = portalHalf + wingW / 2;
  const glassWingGeo = track(new THREE.BoxGeometry(wingW, hallWallHeight - 0.6, 0.22));
  const topBeamGeo = track(new THREE.BoxGeometry(wingW, 0.6, 0.55));
  const midTransomGeo = track(new THREE.BoxGeometry(wingW, 0.22, 0.42));
  const mullionGeo = track(new THREE.BoxGeometry(0.24, hallWallHeight, 0.46));

  for (const sx of [-1, 1]) {
    const wx = sx * wingCenterX;
    const glassWing = new THREE.Mesh(glassWingGeo, glassMat);
    glassWing.position.set(wx, (hallWallHeight - 0.6) / 2, hd);
    group.add(glassWing);

    const topBeam = new THREE.Mesh(topBeamGeo, aluminumMat);
    topBeam.position.set(wx, hallWallHeight - 0.3, hd);
    group.add(topBeam);

    for (const ty of [3.4, 7.0]) {
      const transom = new THREE.Mesh(midTransomGeo, aluminumMat);
      transom.position.set(wx, ty, hd);
      group.add(transom);
    }

    const startX = sx < 0 ? -hw : portalHalf;
    const endX = sx < 0 ? -portalHalf : hw;
    for (let mx = startX; mx <= endX + 0.1; mx += 4.33) {
      const mul = new THREE.Mesh(mullionGeo, aluminumMat);
      mul.position.set(mx, hallWallHeight / 2, hd);
      group.add(mul);
    }
  }

  // Grand central portal header frame
  const portalHeader = new THREE.Mesh(track(new THREE.BoxGeometry(portalHalf * 2 + 1.2, 0.9, 1.1)), aluminumMat);
  portalHeader.position.set(0, hallWallHeight - 0.45, hd);
  group.add(portalHeader);

  // Cantilevered entrance canopy projecting to z = +62
  const canopyW = 50;
  const canopyD = 12.6;
  const canopyY = 10.6;
  const canopyDeck = new THREE.Mesh(
    track(new THREE.BoxGeometry(canopyW, 0.72, canopyD)),
    brightSteelMat
  );
  canopyDeck.position.set(0, canopyY, hd + canopyD / 2 - 0.3);
  canopyDeck.castShadow = !isSoftwareGl;
  canopyDeck.receiveShadow = !isSoftwareGl;
  group.add(canopyDeck);

  // Warm recessed soffit ceiling under canopy
  const soffit = new THREE.Mesh(
    track(new THREE.BoxGeometry(canopyW - 1.6, 0.12, canopyD - 1.4)),
    track(new THREE.MeshStandardMaterial({ color: 0xf1ebe0, roughness: 0.6, metalness: 0.05 }))
  );
  soffit.position.set(0, canopyY - 0.34, hd + canopyD / 2 - 0.3);
  group.add(soffit);

  // Canopy front brand fascia sign
  const fasciaGeo = track(new THREE.PlaneGeometry(canopyW - 2, 1.8));
  const fasciaMat = track(
    new THREE.MeshStandardMaterial({
      map: fasciaTex,
      roughness: 0.35,
      metalness: 0.3,
    })
  );
  const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
  fascia.position.set(0, canopyY + 0.52, hd + canopyD - 0.25);
  group.add(fascia);

  const fasciaBack = new THREE.Mesh(
    track(new THREE.BoxGeometry(canopyW, 1.9, 0.42)),
    aluminumMat
  );
  fasciaBack.position.set(0, canopyY + 0.52, hd + canopyD - 0.5);
  group.add(fasciaBack);

  // Sculptural angled V-struts supporting the canopy
  const strutGeo = track(new THREE.CylinderGeometry(0.24, 0.32, 11.1, 12));
  const plinthGeo = track(new THREE.BoxGeometry(1.9, 0.6, 1.9));
  for (const sx of [-19.5, 19.5]) {
    const plinth = new THREE.Mesh(plinthGeo, curbMat);
    plinth.position.set(sx, 0.3, hd + 9.2);
    plinth.receiveShadow = !isSoftwareGl;
    group.add(plinth);

    for (const tilt of [-1, 1]) {
      const strut = new THREE.Mesh(strutGeo, brightSteelMat);
      strut.position.set(sx + tilt * 1.65, canopyY * 0.5, hd + 9.2);
      strut.rotation.z = -tilt * 0.28;
      strut.castShadow = !isSoftwareGl;
      group.add(strut);
    }
  }

  // Exterior structural arch fins wrapping east & west facades
  const buttressGeo = track(new THREE.BoxGeometry(1.1, hallWallHeight + 0.4, 0.9));
  for (const sx of [-1, 1]) {
    for (let z = -hd + 10; z <= hd - 10; z += 16) {
      const fin = new THREE.Mesh(buttressGeo, aluminumMat);
      fin.position.set(sx * (hw + 0.55), hallWallHeight / 2, z);
      fin.castShadow = !isSoftwareGl;
      group.add(fin);
    }
  }

  // --- 7. Twin reflecting pools with animated water ripples & stepping plinths ---
  const poolBasinMat = track(
    new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.45, metalness: 0.15 })
  );
  const waterMat = track(
    isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          color: 0x2574a9,
          bumpMap: waterBump,
          bumpScale: 0.08,
          roughness: 0.12,
          metalness: 0.45,
          transparent: true,
          opacity: 0.78,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x2574a9,
          bumpMap: waterBump,
          bumpScale: 0.06,
          roughness: 0.06,
          metalness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          transparent: true,
          opacity: 0.82,
        })
  );
  const jetMat = track(
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55 })
  );
  const jets: THREE.Mesh[] = [];
  const poolPositions = [-42, 42];
  const poolZ = hd + 18; // 68
  const innerW = 22;
  const innerD = 10;

  for (const px of poolPositions) {
    // Basin bottom
    const basin = new THREE.Mesh(track(new THREE.BoxGeometry(innerW, 0.12, innerD)), poolBasinMat);
    basin.position.set(px, 0.02, poolZ);
    group.add(basin);

    // Water plane
    const water = new THREE.Mesh(track(new THREE.PlaneGeometry(innerW - 0.1, innerD - 0.1)), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(px, 0.28, poolZ);
    group.add(water);

    // 4-sided raised granite coping rim
    const rimH = 0.42;
    const rimT = 0.75;
    const rimLongGeo = track(new THREE.BoxGeometry(innerW + rimT * 2, rimH, rimT));
    const rimShortGeo = track(new THREE.BoxGeometry(rimT, rimH, innerD));
    for (const sz of [-1, 1]) {
      const rim = new THREE.Mesh(rimLongGeo, curbMat);
      rim.position.set(px, rimH / 2 - 0.02, poolZ + sz * (innerD / 2 + rimT / 2));
      rim.receiveShadow = !isSoftwareGl;
      group.add(rim);
    }
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(rimShortGeo, curbMat);
      rim.position.set(px + sx * (innerW / 2 + rimT / 2), rimH / 2 - 0.02, poolZ);
      rim.receiveShadow = !isSoftwareGl;
      group.add(rim);
    }

    // 3 sculpted fountain jets per pool
    const jetBaseGeo = track(new THREE.CylinderGeometry(0.45, 0.58, 0.28, 12));
    const jetGeo = track(new THREE.ConeGeometry(0.28, 1.9, 10, 1, true));
    for (const jx of [-6.5, 0, 6.5]) {
      const base = new THREE.Mesh(jetBaseGeo, darkGraniteMat);
      base.position.set(px + jx, 0.24, poolZ);
      group.add(base);
      const jet = new THREE.Mesh(jetGeo, jetMat);
      jet.position.set(px + jx, 1.25, poolZ);
      jet.rotation.x = Math.PI;
      group.add(jet);
      jets.push(jet);
    }
  }

  // --- 8. Ceremonial flagpole array with gently fluttering vertical banners ---
  const poleGeo = track(new THREE.CylinderGeometry(0.06, 0.13, 11.4, 10));
  const poleBaseGeo = track(new THREE.CylinderGeometry(0.36, 0.44, 0.45, 10));
  const finialGeo = track(new THREE.SphereGeometry(0.16, 10, 8));
  const bannerArmGeo = track(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6));
  const bannerGeo = track(new THREE.PlaneGeometry(1.3, 3.6, 1, 1));
  bannerGeo.translate(0.75, 0, 0); // pivot at flagpole edge

  const flags: { mesh: THREE.Mesh; phase: number }[] = [];
  const flagMats = flagTextures.map((tex) =>
    track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.65,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    )
  );

  let flagIdx = 0;
  for (const fx of [-11.5, 11.5]) {
    for (const fz of [64, 68, 72, 76, 80]) {
      const base = new THREE.Mesh(poleBaseGeo, curbMat);
      base.position.set(fx, 0.22, fz);
      group.add(base);

      const pole = new THREE.Mesh(poleGeo, brightSteelMat);
      pole.position.set(fx, 5.9, fz);
      pole.castShadow = !isSoftwareGl;
      group.add(pole);

      const finial = new THREE.Mesh(finialGeo, brightSteelMat);
      finial.position.set(fx, 11.72, fz);
      group.add(finial);

      const arm = new THREE.Mesh(bannerArmGeo, brightSteelMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(fx + (fx < 0 ? -0.78 : 0.78), 10.75, fz);
      group.add(arm);

      const banner = new THREE.Mesh(bannerGeo, flagMats[flagIdx % flagMats.length]);
      banner.position.set(fx, 8.95, fz);
      banner.rotation.y = fx < 0 ? Math.PI : 0;
      group.add(banner);
      flags.push({ mesh: banner, phase: flagIdx * 0.75 });
      flagIdx++;
    }
  }

  // --- 9. Instanced multi-tiered park trees ---
  const treeCoords: [number, number, number][] = []; // [x, z, scale]
  // North boulevard avenue
  for (let x = -92; x <= 92; x += 18) {
    treeCoords.push([x, -68, 0.92 + ((Math.abs(x) * 7) % 5) * 0.08]);
  }
  // West & East park edges flanking the hall & plaza
  for (const sx of [-1, 1]) {
    for (let z = -54; z <= 106; z += 18) {
      treeCoords.push([sx * 88, z, 0.95 + ((Math.abs(z) * 5) % 4) * 0.1]);
    }
    // Second outer woodland grove
    for (let z = -46; z <= 98; z += 22) {
      treeCoords.push([sx * 124, z, 1.05 + ((Math.abs(z) * 3) % 4) * 0.12]);
    }
    // Street trees along south plaza flank near pools (keeping central sightline open!)
    treeCoords.push([sx * 66, 62, 1.02]);
    treeCoords.push([sx * 66, 76, 0.96]);
    treeCoords.push([sx * 66, 94, 1.05]);
    treeCoords.push([sx * 58, 114, 0.94]);
    treeCoords.push([sx * 36, 114, 0.9]);
    treeCoords.push([sx * 78, 114, 1.04]);
  }
  // North woodland backdrop behind ring road
  for (let x = -112; x <= 112; x += 24) {
    treeCoords.push([x, -104, 1.15 + ((Math.abs(x) * 11) % 5) * 0.08]);
  }

  const trunkGeo = track(new THREE.CylinderGeometry(0.24, 0.42, 4.2, 7));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.92, metalness: 0.0 }));
  const crownLowGeo = track(new THREE.DodecahedronGeometry(2.7, 1));
  const crownHighGeo = track(new THREE.DodecahedronGeometry(2.05, 1));
  const crownLowMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0 }));
  const crownHighMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.0 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crownsLow = new THREE.InstancedMesh(crownLowGeo, crownLowMat, treeCoords.length);
  const crownsHigh = new THREE.InstancedMesh(crownHighGeo, crownHighMat, treeCoords.length);
  trunks.castShadow = !isSoftwareGl;
  crownsLow.castShadow = !isSoftwareGl;
  crownsHigh.castShadow = !isSoftwareGl;
  crownsLow.receiveShadow = !isSoftwareGl;

  const dummy = new THREE.Object3D();
  const tintLow = new THREE.Color();
  const tintHigh = new THREE.Color();
  const leafPaletteLow = [0x3d7337, 0x457f3d, 0x386934, 0x4f8440];
  const leafPaletteHigh = [0x5d9d4a, 0x69ab52, 0x528f44, 0x74b257];

  treeCoords.forEach(([x, z, s], idx) => {
    const jitterRot = (idx * 2.39996) % (Math.PI * 2);
    dummy.position.set(x, 2.0 * s, z);
    dummy.rotation.set(0, jitterRot, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, 5.1 * s, z);
    dummy.scale.set(s * 1.12, s * 0.86, s * 1.06);
    dummy.updateMatrix();
    crownsLow.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x + Math.sin(jitterRot) * 0.45 * s, 6.95 * s, z + Math.cos(jitterRot) * 0.45 * s);
    dummy.scale.set(s * 0.96, s * 0.84, s * 0.96);
    dummy.updateMatrix();
    crownsHigh.setMatrixAt(idx, dummy.matrix);

    tintLow.setHex(leafPaletteLow[idx % leafPaletteLow.length]);
    tintHigh.setHex(leafPaletteHigh[idx % leafPaletteHigh.length]);
    crownsLow.setColorAt(idx, tintLow);
    crownsHigh.setColorAt(idx, tintHigh);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crownsLow.instanceMatrix.needsUpdate = true;
  crownsHigh.instanceMatrix.needsUpdate = true;
  if (crownsLow.instanceColor) crownsLow.instanceColor.needsUpdate = true;
  if (crownsHigh.instanceColor) crownsHigh.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crownsLow.computeBoundingSphere();
  crownsHigh.computeBoundingSphere();
  group.add(trunks, crownsLow, crownsHigh);

  // --- 10. Instanced shrub hedges, timber benches & bollard lights ---
  const hedgeCoords: [number, number, number, number][] = []; // [x, z, sx, sz]
  for (const px of [-42, 42]) {
    hedgeCoords.push([px, poolZ - 6.6, 18.0, 1.3]);
    hedgeCoords.push([px, poolZ + 6.6, 18.0, 1.3]);
  }
  for (const sx of [-1, 1]) {
    hedgeCoords.push([sx * 76.5, 62, 1.2, 12.0]);
    hedgeCoords.push([sx * 76.5, 82, 1.2, 12.0]);
    hedgeCoords.push([sx * 76.5, 100, 1.2, 10.0]);
  }
  const hedgeGeo = track(new THREE.BoxGeometry(1, 0.88, 1));
  const hedgeMat = track(new THREE.MeshStandardMaterial({ color: 0x3b6e34, roughness: 0.9, metalness: 0.0 }));
  const hedges = new THREE.InstancedMesh(hedgeGeo, hedgeMat, hedgeCoords.length);
  hedgeCoords.forEach(([x, z, sx, sz], idx) => {
    dummy.position.set(x, 0.42, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sx, 1, sz);
    dummy.updateMatrix();
    hedges.setMatrixAt(idx, dummy.matrix);
  });
  hedges.instanceMatrix.needsUpdate = true;
  hedges.computeBoundingSphere();
  group.add(hedges);

  // Timber & steel plaza benches near pools
  const benchWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x9a6b42, roughness: 0.72, metalness: 0.05 }));
  const benchSeatGeo = track(new THREE.BoxGeometry(2.6, 0.14, 0.62));
  const benchLegGeo = track(new THREE.BoxGeometry(0.14, 0.42, 0.56));
  const benchPositions: [number, number][] = [
    [-25, 64], [-25, 72], [25, 64], [25, 72],
    [-16, 101], [16, 101],
  ];
  for (const [bx, bz] of benchPositions) {
    const seat = new THREE.Mesh(benchSeatGeo, benchWoodMat);
    seat.position.set(bx, 0.46, bz);
    group.add(seat);
    for (const lx of [-1.05, 1.05]) {
      const leg = new THREE.Mesh(benchLegGeo, aluminumMat);
      leg.position.set(bx + lx, 0.21, bz);
      group.add(leg);
    }
  }

  // Architectural bollard lamps along central promenade
  const bollardBodyGeo = track(new THREE.CylinderGeometry(0.12, 0.13, 0.95, 8));
  const bollardCapGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 8));
  const bollardGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
  for (const bx of [-9.4, 9.4]) {
    for (let bz = 62; bz <= 104; bz += 10.5) {
      const post = new THREE.Mesh(bollardBodyGeo, aluminumMat);
      post.position.set(bx, 0.475, bz);
      group.add(post);
      const glow = new THREE.Mesh(bollardCapGeo, bollardGlowMat);
      glow.position.set(bx, 0.88, bz);
      group.add(glow);
    }
  }

  // Track standalone geometries/materials created inline for clean disposal
  const update = (elapsed: number) => {
    // Scroll water ripple texture smoothly
    waterBump.offset.x = (elapsed * 0.032) % 1;
    waterBump.offset.y = (elapsed * 0.021) % 1;

    // Gentle breeze flutter on ceremonial vertical banners
    for (let i = 0; i < flags.length; i++) {
      const f = flags[i];
      const baseRot = i < 5 ? Math.PI : 0;
      f.mesh.rotation.y = baseRot + Math.sin(elapsed * 1.45 + f.phase) * 0.14;
    }

    // Subtle fountain jet shimmer pulse
    for (let i = 0; i < jets.length; i++) {
      const j = jets[i];
      const s = 0.9 + Math.sin(elapsed * 4.2 + i * 1.1) * 0.12;
      j.scale.set(1, s, 1);
      j.position.y = 1.25 * s - 0.05;
    }

    // Slow peaceful cloud drift across daylight sky
    for (const c of clouds) {
      c.mesh.position.x = ((c.baseX + elapsed * c.speed + 240) % 480) - 240;
    }
  };

  const dispose = () => {
    const seen = new Set<object>();
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !seen.has(mesh.geometry)) {
        seen.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!seen.has(m)) {
            seen.add(m);
            m.dispose();
          }
        }
      }
    });
    for (const d of disposables) {
      d.dispose();
    }
  };

  return { group, update, dispose };
}

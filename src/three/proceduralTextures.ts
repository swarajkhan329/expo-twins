import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function configureMap(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic pseudo-random helper so textures stay visually identical across reloads */
function createRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Polished terrazzo / epoxy exhibition hall floor with paired color, roughness, and bump maps */
export function createHallFloorPBRSet(maxAnisotropy: number): PBRTextureSet {
  const size = 1024;
  const rng = createRng(4021);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  // Base polished architectural concrete terrazzo
  ctxCol.fillStyle = '#E4E8EE';
  ctxCol.fillRect(0, 0, size, size);

  ctxRough.fillStyle = '#4A4A4A'; // ~0.29 glossy sealed epoxy base
  ctxRough.fillRect(0, 0, size, size);

  ctxBump.fillStyle = '#909090';
  ctxBump.fillRect(0, 0, size, size);

  // Subtle slab-by-slab poured tone variation (2x2 slabs per tile)
  const half = size / 2;
  const slabTints = ['#E2E6EC', '#E7EBF0', '#DFE4EB', '#E5E9EF'];
  const roughTints = ['#424242', '#525252', '#474747', '#4E4E4E'];
  for (let sy = 0; sy < 2; sy++) {
    for (let sx = 0; sx < 2; sx++) {
      const idx = sy * 2 + sx;
      ctxCol.fillStyle = slabTints[idx];
      ctxCol.fillRect(sx * half, sy * half, half, half);
      ctxRough.fillStyle = roughTints[idx];
      ctxRough.fillRect(sx * half, sy * half, half, half);
    }
  }

  // Soft cloudy trowel / sealer polish variation
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 28 + rng() * 88;
    const gCol = ctxCol.createRadialGradient(x, y, 2, x, y, rad);
    const light = rng() > 0.5;
    gCol.addColorStop(0, light ? 'rgba(255,255,255,0.08)' : 'rgba(51,65,85,0.045)');
    gCol.addColorStop(1, 'rgba(0,0,0,0)');
    ctxCol.fillStyle = gCol;
    ctxCol.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const gR = ctxRough.createRadialGradient(x, y, 2, x, y, rad);
    gR.addColorStop(0, light ? 'rgba(25,25,25,0.22)' : 'rgba(130,130,130,0.2)');
    gR.addColorStop(1, 'rgba(0,0,0,0)');
    ctxRough.fillStyle = gR;
    ctxRough.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Fine terrazzo aggregate mineral flecks
  const fleckColors = [
    'rgba(255,255,255,0.65)',
    'rgba(100,116,139,0.22)',
    'rgba(51,65,85,0.16)',
    'rgba(148,163,184,0.3)',
    'rgba(180,192,208,0.4)',
  ];
  for (let i = 0; i < 14000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 1 + rng() * 2.4;
    const h = 1 + rng() * 2.2;
    ctxCol.fillStyle = fleckColors[Math.floor(rng() * fleckColors.length)];
    ctxCol.fillRect(x, y, w, h);

    if (i % 3 === 0) {
      ctxBump.fillStyle = rng() > 0.5 ? 'rgba(175,175,175,0.35)' : 'rgba(110,110,110,0.35)';
      ctxBump.fillRect(x, y, w, h);
    }
    if (i % 4 === 0) {
      ctxRough.fillStyle = rng() > 0.5 ? 'rgba(160,160,160,0.22)' : 'rgba(30,30,30,0.2)';
      ctxRough.fillRect(x, y, w, h);
    }
  }

  // Minor 1-meter tile seams (6x6 per tile)
  const stepMinor = size / 6;
  ctxCol.strokeStyle = 'rgba(30,41,59,0.09)';
  ctxCol.lineWidth = 1.6;
  ctxRough.strokeStyle = '#C8C8C8'; // matte grout line
  ctxRough.lineWidth = 2.6;
  ctxBump.strokeStyle = '#282828'; // recessed groove
  ctxBump.lineWidth = 2.8;
  for (let i = 0; i <= 6; i++) {
    const p = i * stepMinor;
    for (const [ctx] of [[ctxCol], [ctxRough], [ctxBump]]) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  // Major 3-meter expansion joints
  ctxCol.strokeStyle = 'rgba(15,23,42,0.22)';
  ctxCol.lineWidth = 3.2;
  ctxRough.strokeStyle = '#E0E0E0';
  ctxRough.lineWidth = 4.2;
  ctxBump.strokeStyle = '#141414';
  ctxBump.lineWidth = 4.8;
  for (const idx of [0, 3, 6]) {
    const p = idx * stepMinor;
    for (const [ctx] of [[ctxCol], [ctxRough], [ctxBump]]) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  const map = configureMap(cCol, true, 10, 8, maxAnisotropy);
  const roughnessMap = configureMap(cRough, false, 10, 8, maxAnisotropy);
  const bumpMap = configureMap(cBump, false, 10, 8, maxAnisotropy);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Backwards-compatible helper */
export function createHallFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return createHallFloorPBRSet(maxAnisotropy).map;
}

/** Architectural board-formed concrete wall panels with tie-holes & matte seams */
export function createConcreteWallPBRSet(maxAnisotropy: number): PBRTextureSet {
  const size = 512;
  const rng = createRng(912);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  ctxCol.fillStyle = '#E6E9EE';
  ctxCol.fillRect(0, 0, size, size);
  ctxRough.fillStyle = '#CFCFCF'; // ~0.81 matte concrete
  ctxRough.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#888888';
  ctxBump.fillRect(0, 0, size, size);

  // Subtle horizontal concrete pour bands
  for (let y = 0; y < size; y += 64) {
    const shade = Math.floor((rng() - 0.5) * 14);
    ctxCol.fillStyle = `rgb(${228 + shade}, ${232 + shade}, ${237 + shade})`;
    ctxCol.fillRect(0, y, size, 64);
  }

  // Grain noise
  for (let i = 0; i < 6000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 1.8;
    ctxCol.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.045)';
    ctxCol.fillRect(x, y, r, r);
    ctxBump.fillStyle = rng() > 0.5 ? 'rgba(165,165,165,0.3)' : 'rgba(95,95,95,0.3)';
    ctxBump.fillRect(x, y, r, r);
    ctxRough.fillStyle = rng() > 0.5 ? 'rgba(235,235,235,0.22)' : 'rgba(165,165,165,0.22)';
    ctxRough.fillRect(x, y, r, r);
  }

  // Panel joints (2x2 architectural panels)
  ctxCol.strokeStyle = 'rgba(30,41,59,0.22)';
  ctxCol.lineWidth = 2.5;
  ctxBump.strokeStyle = '#202020';
  ctxBump.lineWidth = 3.5;
  for (const p of [0, size / 2, size]) {
    for (const ctx of [ctxCol, ctxBump]) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  // Formwork tie holes
  const holes = [
    [64, 64], [192, 64], [64, 192], [192, 192],
    [320, 64], [448, 64], [320, 192], [448, 192],
    [64, 320], [192, 320], [64, 448], [192, 448],
    [320, 320], [448, 320], [320, 448], [448, 448],
  ];
  for (const [hx, hy] of holes) {
    ctxCol.fillStyle = 'rgba(30,41,59,0.35)';
    ctxCol.beginPath();
    ctxCol.arc(hx, hy, 4, 0, Math.PI * 2);
    ctxCol.fill();
    ctxBump.fillStyle = '#141414';
    ctxBump.beginPath();
    ctxBump.arc(hx, hy, 5, 0, Math.PI * 2);
    ctxBump.fill();
  }

  const map = configureMap(cCol, true, 6, 2, maxAnisotropy);
  const roughnessMap = configureMap(cRough, false, 6, 2, maxAnisotropy);
  const bumpMap = configureMap(cBump, false, 6, 2, maxAnisotropy);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Acoustic slatted oak-ash wall paneling for architectural warmth & realism */
export function createAcousticSlatPBRSet(maxAnisotropy: number, repeatX = 8, repeatY = 1): PBRTextureSet {
  const size = 512;
  const rng = createRng(7711);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  // Dark acoustic felt backing
  ctxCol.fillStyle = '#1E2430';
  ctxCol.fillRect(0, 0, size, size);
  ctxRough.fillStyle = '#EAEAEA';
  ctxRough.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#181818';
  ctxBump.fillRect(0, 0, size, size);

  const slatCount = 16;
  const pitch = size / slatCount;
  const slatW = pitch * 0.62;

  for (let i = 0; i < slatCount; i++) {
    const x = i * pitch + (pitch - slatW) / 2;
    const toneShift = Math.floor((rng() - 0.5) * 20);
    const r = 178 + toneShift;
    const g = 148 + Math.floor(toneShift * 0.85);
    const b = 114 + Math.floor(toneShift * 0.65);

    ctxCol.fillStyle = `rgb(${r},${g},${b})`;
    ctxCol.fillRect(x, 0, slatW, size);

    // Subtle wood grain fibers
    for (let gIdx = 0; gIdx < 12; gIdx++) {
      const gx = x + rng() * slatW;
      ctxCol.fillStyle = rng() > 0.5 ? 'rgba(92,64,36,0.14)' : 'rgba(245,230,208,0.14)';
      ctxCol.fillRect(gx, 0, 1.2, size);
    }

    // Highlight edge on slat left side
    ctxCol.fillStyle = 'rgba(255,248,238,0.18)';
    ctxCol.fillRect(x, 0, 1.5, size);

    ctxRough.fillStyle = '#9E9E9E'; // satin wood varnish ~0.62
    ctxRough.fillRect(x, 0, slatW, size);

    ctxBump.fillStyle = '#E0E0E0'; // raised slat face
    ctxBump.fillRect(x, 0, slatW, size);
  }

  const map = configureMap(cCol, true, repeatX, repeatY, maxAnisotropy);
  const roughnessMap = configureMap(cRough, false, repeatX, repeatY, maxAnisotropy);
  const bumpMap = configureMap(cBump, false, repeatX, repeatY, maxAnisotropy);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Directional brushed aluminum / stainless metal PBR maps */
export function createBrushedMetalPBRSet(maxAnisotropy: number): PBRTextureSet {
  const size = 512;
  const rng = createRng(3105);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  ctxCol.fillStyle = '#CDD5E0';
  ctxCol.fillRect(0, 0, size, size);
  ctxRough.fillStyle = '#4A4A4A';
  ctxRough.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, size, size);

  for (let i = 0; i < 2200; i++) {
    const y = rng() * size;
    const len = 40 + rng() * 240;
    const x = rng() * size;
    const bright = rng() > 0.5;
    ctxCol.fillStyle = bright ? 'rgba(255,255,255,0.16)' : 'rgba(51,65,85,0.12)';
    ctxCol.fillRect(x, y, len, 1);
    if (x + len > size) ctxCol.fillRect(x - size, y, len, 1);

    ctxRough.fillStyle = bright ? 'rgba(40,40,40,0.28)' : 'rgba(115,115,115,0.24)';
    ctxRough.fillRect(x, y, len, 1);

    ctxBump.fillStyle = bright ? 'rgba(165,165,165,0.35)' : 'rgba(90,90,90,0.35)';
    ctxBump.fillRect(x, y, len, 1);
  }

  const map = configureMap(cCol, true, 2, 2, maxAnisotropy);
  const roughnessMap = configureMap(cRough, false, 2, 2, maxAnisotropy);
  const bumpMap = configureMap(cBump, false, 2, 2, maxAnisotropy);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Fine woven loop-pile commercial trade-show carpet PBR set */
export function createBoothCarpetPBRSet(maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const rng = createRng(5502);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  ctxCol.fillStyle = '#F2F4F7';
  ctxCol.fillRect(0, 0, size, size);
  ctxRough.fillStyle = '#EAEAEA'; // matte carpet ~0.92
  ctxRough.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#707070';
  ctxBump.fillRect(0, 0, size, size);

  // Subtle cross-woven ribs
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const check = ((x + y) / 4) % 2 === 0;
      const v = rng();
      ctxCol.fillStyle = check
        ? v > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(148,163,184,0.16)'
        : 'rgba(100,116,139,0.12)';
      ctxCol.fillRect(x, y, 3, 3);

      ctxBump.fillStyle = check ? '#B8B8B8' : '#585858';
      ctxBump.fillRect(x, y, 3, 3);
    }
  }

  // Carpet tile seams
  ctxCol.strokeStyle = 'rgba(71,85,105,0.12)';
  ctxCol.lineWidth = 1.5;
  ctxCol.strokeRect(1, 1, size - 2, size - 2);

  const map = configureMap(cCol, true, 4, 4, maxAnisotropy);
  const roughnessMap = configureMap(cRough, false, 4, 4, maxAnisotropy);
  const bumpMap = configureMap(cBump, false, 4, 4, maxAnisotropy);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Subtle orange-peel micro-bump map for powder-coated industrial steel enclosures */
export function createPowderCoatBump(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const rng = createRng(8842);
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.8 + rng() * 1.4;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(165,165,165,0.28)' : 'rgba(90,90,90,0.28)';
    ctx.fillRect(x, y, r, r);
  }
  return configureMap(c, false, 3, 3, maxAnisotropy);
}

/** Dark charcoal woven aisle runner carpet with crisp architectural guide lines */
export function createAisleCarpetTexture(maxAnisotropy: number, repeatX = 8): THREE.CanvasTexture {
  const size = 512;
  const rng = createRng(1987);
  const [c, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, size, size);

  // Woven fiber noise
  for (let i = 0; i < 12000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.16)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp edge safety borders
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, 18, size, 10);
  ctx.fillRect(0, size - 28, size, 10);

  // Subtle center dashed guide line
  ctx.fillStyle = '#60A5FA';
  for (let x = 20; x < size; x += 64) {
    ctx.fillRect(x, size / 2 - 4, 34, 8);
  }

  return configureMap(c, true, repeatX, 1, maxAnisotropy);
}

/** Diagonal yellow/charcoal industrial hazard stripe tape */
export function createHazardTapeTexture(maxAnisotropy: number, repeatX = 6): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#0F172A';
  for (let i = -size; i < size * 2; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i - size + 32, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }
  return configureMap(c, true, repeatX, 1, maxAnisotropy);
}

/** Architectural veined dark slate stone texture for atrium reception counter top */
export function createDarkMarblePBRSet(maxAnisotropy: number): PBRTextureSet {
  const size = 512;
  const rng = createRng(6214);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  ctxCol.fillStyle = '#18202C';
  ctxCol.fillRect(0, 0, size, size);
  ctxRough.fillStyle = '#282828'; // glossy honed marble
  ctxRough.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, size, size);

  // Subtle diagonal mineral veins
  for (let v = 0; v < 14; v++) {
    let x = rng() * size;
    let y = 0;
    ctxCol.strokeStyle = v % 3 === 0 ? 'rgba(226,232,240,0.22)' : 'rgba(148,163,184,0.12)';
    ctxCol.lineWidth = 0.8 + rng() * 1.8;
    ctxCol.beginPath();
    ctxCol.moveTo(x, y);
    while (y < size) {
      x += (rng() - 0.35) * 32;
      y += 24 + rng() * 20;
      ctxCol.lineTo(x, y);
    }
    ctxCol.stroke();
  }

  const map = configureMap(cCol, true, 2, 1, maxAnisotropy);
  const roughnessMap = configureMap(cRough, false, 2, 1, maxAnisotropy);
  const bumpMap = configureMap(cBump, false, 2, 1, maxAnisotropy);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Backlit daylight skylight diffuser panel with architectural mullions */
export function createSkylightTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#F0F7FF');
  grad.addColorStop(0.5, '#FFFFFF');
  grad.addColorStop(1, '#E2EEFA');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 10;
  for (let i = 0; i <= 4; i++) {
    const p = (i * size) / 4;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
  }
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  return configureMap(c, true, 3, 1, maxAnisotropy);
}

/** High-resolution backlit booth fascia header sign */
export function createBoothSignTexture(
  code: string,
  companyName: string,
  accentColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 192);
  grad.addColorStop(0, '#0B1220');
  grad.addColorStop(1, '#1A2438');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Fine brushed metallic horizontal sheen
  for (let y = 0; y < 192; y += 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    ctx.fillRect(0, y, 1024, 1);
  }

  // Subtle accent bar at bottom edge
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, canvas.height - 14, canvas.width, 14);

  // Booth code block
  ctx.fillStyle = accentColor;
  ctx.fillRect(36, 48, 168, 84);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 120, 91);

  // Company name
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 62px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(companyName.slice(0, 22), 238, 92);

  // Right-side hall indicator mark
  ctx.fillStyle = 'rgba(148,163,184,0.65)';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('PUREEXPO VERIFIED', 986, 92);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/** High-resolution industrial LED booth display screen with pixel scanlines */
export function createScreenTexture(
  title: string,
  subtitle: string,
  accentColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 512);
  grad.addColorStop(0, '#09111F');
  grad.addColorStop(0.65, '#132037');
  grad.addColorStop(1, '#1E293B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle geometric blueprint grid overlay
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Soft accent radial glow behind corner
  const glow = ctx.createRadialGradient(840, 140, 20, 840, 140, 320);
  glow.addColorStop(0, `${accentColor}55`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1024, 512);

  // Accent bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(64, 92, 108, 10);

  // Headline
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 54px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(title.slice(0, 20), 64, 130);

  // Subline
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 28px "DM Sans", "PingFang SC", sans-serif';
  ctx.fillText(subtitle.slice(0, 34), 64, 218);

  // Industrial telemetry bar chart
  const barX = 64;
  const barY = 326;
  const heights = [48, 82, 64, 110, 92, 128, 100];
  heights.forEach((h, i) => {
    ctx.fillStyle = i >= 5 ? accentColor : 'rgba(255,255,255,0.22)';
    ctx.fillRect(barX + i * 54, barY + (128 - h), 34, h);
  });

  // Side specification readout card
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(540, 306, 420, 148);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(540, 306, 420, 148);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText('PUREEXPO RUNTIME SPEC', 570, 340);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText('1:1 METER  |  RIGHT-HANDED', 570, 388);

  // Subtle LED cabinet pixel scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  for (let y = 0; y < 512; y += 4) {
    ctx.fillRect(0, y, 1024, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createHallWallLogoTexture(hallName: string, subtitle: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1280, 320);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(1, '#1E293B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 320);

  // Subtle diagonal architectural sheen lines
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 2;
  for (let x = -300; x < 1500; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 220, 320);
    ctx.stroke();
  }

  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 0, 22, 320);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 104px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`PUREEXPO  ·  ${hallName.toUpperCase()}`, 72, 128);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 40px "DM Sans", "PingFang SC", sans-serif';
  ctx.fillText(subtitle, 72, 228);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createPillarWayfindingTexture(label: string, sub: string, maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 384);
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 54px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 148);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 24px "DM Sans", "PingFang SC", sans-serif';
  ctx.fillText(sub, 128, 228);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.13)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

/** Translucent hatched architectural blueprint grid for Available / Reserved placeholder booth floors */
export function createPlaceholderFloorTexture(
  status: 'Available' | 'Reserved',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const isReserved = status === 'Reserved';

  ctx.fillStyle = isReserved ? 'rgba(254, 243, 199, 0.42)' : 'rgba(219, 234, 254, 0.42)';
  ctx.fillRect(0, 0, size, size);

  // Diagonal architectural hatch lines
  ctx.strokeStyle = isReserved ? 'rgba(217, 119, 6, 0.18)' : 'rgba(37, 99, 235, 0.16)';
  ctx.lineWidth = 4;
  for (let i = -size; i < size * 2; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - size, size);
    ctx.stroke();
  }

  // Fine meter grid overlay
  ctx.strokeStyle = isReserved ? 'rgba(180, 83, 9, 0.24)' : 'rgba(29, 78, 216, 0.22)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= size; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Upright double-sided leasing kiosk sign texture for Available / Reserved booths */
export function createForLeaseStandTexture(
  code: string,
  tier: string,
  width: number,
  depth: number,
  priceAnnual: number,
  status: 'Available' | 'Reserved',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 768);
  const isReserved = status === 'Reserved';
  const accent = isReserved ? '#D97706' : '#1D4ED8';
  const accentSoft = isReserved ? '#FEF3C7' : '#DBEAFE';

  // Card background
  const grad = ctx.createLinearGradient(0, 0, 0, 768);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(1, '#F1F5F9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 768);

  // Header accent band
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 168);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`PUREEXPO · ${tier} TIER`, 256, 52);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 68px "JetBrains Mono", monospace';
  ctx.fillText(code, 256, 114);

  // Status badge pill
  ctx.fillStyle = accentSoft;
  ctx.fillRect(76, 224, 360, 88);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(76, 224, 360, 88);

  ctx.fillStyle = accent;
  ctx.font = '700 48px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillText(isReserved ? '意向锁定' : '招商中', 256, 270);

  // English sub-label
  ctx.fillStyle = '#475569';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText(isReserved ? 'RESERVED SLOT' : 'FOR LEASE', 256, 366);

  // Dimensions & Area
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.fillText(`${width}m × ${depth}m`, 256, 468);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 28px "DM Sans", "PingFang SC", sans-serif';
  ctx.fillText(`${Math.round(width * depth)} ㎡ 净空展位`, 256, 522);

  // Divider
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 578);
  ctx.lineTo(448, 578);
  ctx.stroke();

  // Price
  ctx.fillStyle = accent;
  ctx.font = '700 42px "JetBrains Mono", monospace';
  ctx.fillText(`¥${priceAnnual.toLocaleString()}/年`, 256, 636);

  // Footer CTA
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 26px "DM Sans", "PingFang SC", sans-serif';
  ctx.fillText(isReserved ? '点击查看锁定信息' : '点击预约占位 / 申请扩建', 256, 706);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Mowed convention park lawn with alternating stripes and subtle organic turf grain */
export function createParkLawnPBRSet(maxAnisotropy: number): PBRTextureSet {
  const size = 512;
  const rng = createRng(7713);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  ctxCol.fillStyle = '#5c8f47';
  ctxCol.fillRect(0, 0, size, size);
  ctxRough.fillStyle = '#e0e0e0';
  ctxRough.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, size, size);

  // Alternating mowing stripes
  const stripeW = size / 4;
  for (let i = 0; i < 4; i++) {
    ctxCol.fillStyle = i % 2 === 0 ? 'rgba(130, 184, 92, 0.22)' : 'rgba(42, 74, 30, 0.16)';
    ctxCol.fillRect(i * stripeW, 0, stripeW, size);
  }

  // Organic grass patches
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 44;
    const grad = ctxCol.createRadialGradient(x, y, 2, x, y, r);
    const warm = rng() > 0.45;
    grad.addColorStop(0, warm ? 'rgba(128, 166, 76, 0.18)' : 'rgba(48, 86, 38, 0.16)');
    grad.addColorStop(1, 'rgba(92, 143, 71, 0)');
    ctxCol.fillStyle = grad;
    ctxCol.beginPath();
    ctxCol.arc(x, y, r, 0, Math.PI * 2);
    ctxCol.fill();
  }

  // Fine blade & clover stipple
  for (let i = 0; i < 9500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const shade = rng();
    if (shade > 0.65) {
      ctxCol.fillStyle = `rgba(${108 + Math.floor(rng() * 34)}, ${154 + Math.floor(rng() * 30)}, ${68 + Math.floor(rng() * 20)}, 0.45)`;
      ctxBump.fillStyle = 'rgba(205,205,205,0.45)';
    } else if (shade < 0.28) {
      ctxCol.fillStyle = `rgba(${42 + Math.floor(rng() * 24)}, ${76 + Math.floor(rng() * 24)}, ${30 + Math.floor(rng() * 14)}, 0.45)`;
      ctxBump.fillStyle = 'rgba(65,65,65,0.45)';
    } else {
      ctxCol.fillStyle = 'rgba(84,132,58,0.35)';
      ctxBump.fillStyle = 'rgba(140,140,140,0.35)';
    }
    const w = 1 + rng() * 2;
    const h = 2 + rng() * 3.5;
    ctxCol.fillRect(x, y, w, h);
    ctxBump.fillRect(x, y, w, h);
    const rv = 205 + Math.floor(rng() * 40);
    ctxRough.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    ctxRough.fillRect(x, y, 2, 2);
  }

  const map = configureMap(cCol, true, 26, 26, maxAnisotropy);
  const roughnessMap = configureMap(cRough, false, 26, 26, maxAnisotropy);
  const bumpMap = configureMap(cBump, false, 26, 26, maxAnisotropy);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Staggered architectural granite promenade pavers for the south outdoor plaza */
export function createPlazaStonePBRSet(maxAnisotropy: number): PBRTextureSet {
  const size = 512;
  const rng = createRng(9127);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  ctxCol.fillStyle = '#aeb6bf';
  ctxCol.fillRect(0, 0, size, size);
  ctxRough.fillStyle = '#b4b4b4';
  ctxRough.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#5a5a5a';
  ctxBump.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 4;
  const tileW = size / cols;
  const tileH = size / rows;
  const gap = 3;

  for (let r = 0; r < rows; r++) {
    const offsetX = r % 2 === 0 ? 0 : tileW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * tileW + offsetX + gap * 0.5;
      const y = r * tileH + gap * 0.5;
      const w = tileW - gap;
      const h = tileH - gap;
      const tone = 204 + Math.floor(rng() * 22);
      const warm = Math.floor(rng() * 8) - 2;
      ctxCol.fillStyle = `rgb(${tone + warm}, ${tone + 1}, ${tone - warm + 3})`;
      ctxCol.fillRect(x, y, w, h);

      const rv = 122 + Math.floor(rng() * 34);
      ctxRough.fillStyle = `rgb(${rv},${rv},${rv})`;
      ctxRough.fillRect(x, y, w, h);

      ctxBump.fillStyle = '#c8c8c8';
      ctxBump.fillRect(x, y, w, h);

      // Subtle mineral flecks per stone slab
      for (let k = 0; k < 55; k++) {
        const fx = x + rng() * w;
        const fy = y + rng() * h;
        const dark = rng() > 0.45;
        ctxCol.fillStyle = dark ? 'rgba(95,104,116,0.22)' : 'rgba(248,250,252,0.28)';
        ctxCol.fillRect(fx, fy, 1.5 + rng() * 2, 1.5 + rng() * 2);
      }
    }
  }

  const map = configureMap(cCol, true, 16, 8, maxAnisotropy);
  const roughnessMap = configureMap(cRough, false, 16, 8, maxAnisotropy);
  const bumpMap = configureMap(cBump, false, 16, 8, maxAnisotropy);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Fine slate asphalt surface for the perimeter campus ring road */
export function createAsphaltPBRSet(maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const rng = createRng(3109);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  ctxCol.fillStyle = '#474f59';
  ctxCol.fillRect(0, 0, size, size);
  ctxRough.fillStyle = '#d4d4d4';
  ctxRough.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, size, size);

  for (let i = 0; i < 6500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const v = 56 + Math.floor(rng() * 44);
    ctxCol.fillStyle = `rgba(${v},${v + 3},${v + 8},0.55)`;
    ctxCol.fillRect(x, y, 2, 2);
    const bv = 80 + Math.floor(rng() * 110);
    ctxBump.fillStyle = `rgba(${bv},${bv},${bv},0.5)`;
    ctxBump.fillRect(x, y, 2, 2);
    const rv = 190 + Math.floor(rng() * 52);
    ctxRough.fillStyle = `rgba(${rv},${rv},${rv},0.4)`;
    ctxRough.fillRect(x, y, 2, 2);
  }

  const map = configureMap(cCol, true, 18, 2, maxAnisotropy);
  const roughnessMap = configureMap(cRough, false, 18, 2, maxAnisotropy);
  const bumpMap = configureMap(cBump, false, 18, 2, maxAnisotropy);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Seamless cross-wave bump map animated via UV offset for reflecting pools */
export function createWaterBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * twoPi;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * twoPi;
      const w1 = Math.sin(nx * 3 + Math.cos(ny * 2));
      const w2 = Math.cos(ny * 4 - Math.sin(nx * 3) * 0.7);
      const w3 = Math.sin((nx + ny) * 6) * 0.4;
      const v = Math.floor(((w1 + w2 + w3) / 2.4 * 0.5 + 0.5) * 255);
      const idx = (y * size + x) * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureMap(c, false, 3.5, 1.8, maxAnisotropy);
}

/** Equirectangular sunny cerulean daylight sky with soft cumulus clouds and sun glow */
export function createDaylightSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const rng = createRng(2026);
  const [c, ctx] = makeCanvas(w, h);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1f64b8');
  grad.addColorStop(0.24, '#4c96de');
  grad.addColorStop(0.42, '#99c9f2');
  grad.addColorStop(0.50, '#d8eaf9');
  grad.addColorStop(0.54, '#c8e0f0');
  grad.addColorStop(1.0, '#b9d4c0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft solar halo aligned roughly toward southeast sky
  const sunX = w * 0.62;
  const sunY = h * 0.30;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 165);
  halo.addColorStop(0, 'rgba(255, 253, 240, 0.95)');
  halo.addColorStop(0.14, 'rgba(255, 246, 214, 0.55)');
  halo.addColorStop(0.45, 'rgba(255, 244, 218, 0.16)');
  halo.addColorStop(1, 'rgba(255, 244, 218, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Painted wispy cumulus bands near mid-upper sky
  for (let i = 0; i < 42; i++) {
    const cx = rng() * w;
    const cy = h * (0.20 + rng() * 0.24);
    const rx = 28 + rng() * 76;
    const ry = 8 + rng() * 18;
    const puffs = 3 + Math.floor(rng() * 4);
    for (let p = 0; p < puffs; p++) {
      const px = cx + (p - puffs * 0.5) * (rx * 0.42) + (rng() - 0.5) * 14;
      const py = cy + (rng() - 0.5) * ry * 0.6;
      const pr = ry * (0.85 + rng() * 0.7);
      const cg = ctx.createRadialGradient(px, py - pr * 0.25, pr * 0.1, px, py, pr * 1.45);
      cg.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      cg.addColorStop(0.65, 'rgba(232, 242, 252, 0.28)');
      cg.addColorStop(1, 'rgba(220, 234, 248, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.65, pr, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp vertical expo banner texture for the ceremonial flagpole promenade */
export function createBannerFlagTexture(variant: 0 | 1 | 2, hallCode: string, maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 768);
  const palettes = [
    { bg: '#1d4ed8', stripe: '#38bdf8', text: '#f8fafc', sub: 'INDUSTRIAL EXPO' },
    { bg: '#0f766e', stripe: '#5eead4', text: '#f0fdfa', sub: 'SMART FACTORY' },
    { bg: '#f8fafc', stripe: '#1d4ed8', text: '#0f172a', sub: 'OPEN STANDARD' },
  ];
  const p = palettes[variant];

  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, 256, 768);

  // Geometric architectural accent stripes
  ctx.fillStyle = p.stripe;
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillRect(0, 628, 256, 18);
  ctx.fillRect(0, 728, 256, 40);

  // Emblem diamond
  ctx.strokeStyle = p.stripe;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 110);
  ctx.lineTo(188, 170);
  ctx.lineTo(128, 230);
  ctx.lineTo(68, 170);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = p.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PURE', 128, 336);
  ctx.fillText('EXPO', 128, 388);

  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = p.stripe === '#1d4ed8' ? '#1d4ed8' : 'rgba(255,255,255,0.88)';
  ctx.fillText(p.sub, 128, 468);

  ctx.font = '700 40px "JetBrains Mono", monospace';
  ctx.fillStyle = p.text;
  ctx.fillText(hallCode, 128, 548);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Crisp top-down floor plan roof card showing exhibitor company name, booth code, and vector icon */
export function createPlanLabelTexture(
  code: string,
  companyName: string,
  equipmentKind: string,
  accentColor: string,
  status: 'Allocated' | 'Reserved' | 'Available',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const [c, ctx] = makeCanvas(w, h);

  const isAvail = status === 'Available';
  const isResv = status === 'Reserved';
  const primary = isResv ? '#d97706' : isAvail ? '#1d4ed8' : accentColor;

  // Card background
  ctx.fillStyle = isAvail ? '#eff6ff' : isResv ? '#fffbeb' : '#ffffff';
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 28);
  ctx.fill();

  // Crisp perimeter border
  ctx.strokeStyle = primary;
  ctx.lineWidth = isAvail || isResv ? 8 : 10;
  if (isAvail || isResv) ctx.setLineDash([20, 12]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Solid header band
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, 82, [28, 28, 0, 0]);
  ctx.fill();

  // Booth code in header
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 34, 52);

  // Status tag right in header
  ctx.textAlign = 'right';
  ctx.font = '700 28px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillText(isAvail ? '招商中' : isResv ? '意向锁定' : '已入驻', w - 34, 52);

  // Centered circular icon badge
  const ix = w / 2;
  const iy = 184;
  ctx.fillStyle = primary + '1c';
  ctx.beginPath();
  ctx.arc(ix, iy, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = primary;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Crisp procedural vector icon inside circle
  ctx.save();
  ctx.translate(ix, iy);
  ctx.strokeStyle = primary;
  ctx.fillStyle = primary;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (isAvail || isResv) {
    // Plus / bookmark icon for placeholder booths
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(22, 0);
    ctx.moveTo(0, -22);
    ctx.lineTo(0, 22);
    ctx.stroke();
  } else if (equipmentKind === 'robot-arm') {
    // 6-axis industrial robot arm silhouette
    ctx.beginPath();
    ctx.moveTo(-22, 26);
    ctx.lineTo(22, 26);
    ctx.moveTo(0, 26);
    ctx.lineTo(-14, -4);
    ctx.lineTo(14, -22);
    ctx.lineTo(28, -8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-14, -4, 6, 0, Math.PI * 2);
    ctx.arc(14, -22, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (equipmentKind === 'cnc-machine') {
    // CNC machining center frame + spindle
    ctx.strokeRect(-26, -24, 52, 48);
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(0, 4);
    ctx.moveTo(-14, 14);
    ctx.lineTo(14, 14);
    ctx.stroke();
  } else if (equipmentKind === 'conveyor-cell') {
    // Conveyor belt with rollers
    ctx.beginPath();
    ctx.roundRect(-30, -8, 60, 20, 10);
    ctx.stroke();
    ctx.fillRect(-10, -26, 20, 14);
  } else if (equipmentKind === 'agv-fleet') {
    // AMR mobile robot chassis
    ctx.strokeRect(-28, -14, 56, 28);
    ctx.beginPath();
    ctx.arc(-16, 20, 7, 0, Math.PI * 2);
    ctx.arc(16, 20, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (equipmentKind === 'lidar-totem') {
    // Sensor totem & radar waves
    ctx.beginPath();
    ctx.arc(0, 8, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 8, 21, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 8, 32, -Math.PI * 0.8, -Math.PI * 0.2);
    ctx.stroke();
  } else {
    // Digital twin screen / dashboard
    ctx.strokeRect(-26, -22, 52, 34);
    ctx.beginPath();
    ctx.moveTo(-14, 22);
    ctx.lineTo(14, 22);
    ctx.moveTo(0, 12);
    ctx.lineTo(0, 22);
    ctx.stroke();
  }
  ctx.restore();

  // Company / Exhibitor Name (crisp wrap or ellipsis)
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = isAvail ? '虚位以待 · 点击预约' : companyName;
  const fontSize = label.length > 18 ? 30 : label.length > 12 ? 36 : 42;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
  const clipped = label.length > 22 ? label.slice(0, 21) + '…' : label;
  ctx.fillText(clipped, w / 2, 304);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

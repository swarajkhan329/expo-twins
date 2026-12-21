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

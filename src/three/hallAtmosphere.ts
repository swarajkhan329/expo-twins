import * as THREE from 'three';

export type AtmosphereTint = 'daylight' | 'golden' | 'cool';

export interface AtmosphereSettings {
  enabled: boolean;
  shaftIntensity: number; // 0..1.5
  dustDensity: number; // 0..1
  dustSpeed: number; // 0.2..2.5
  tint: AtmosphereTint;
}

export const DEFAULT_ATMOSPHERE_SETTINGS: AtmosphereSettings = {
  enabled: true,
  shaftIntensity: 0.72,
  dustDensity: 0.65,
  dustSpeed: 1.0,
  tint: 'daylight',
};

const TINT_PALETTE: Record<AtmosphereTint, { shaft: number; dust: number; pool: number }> = {
  daylight: { shaft: 0xfff7e2, dust: 0xfff9ea, pool: 0xfef3d6 },
  golden: { shaft: 0xffd79a, dust: 0xffe4b3, pool: 0xffcfa0 },
  cool: { shaft: 0xdbeeff, dust: 0xe6f4ff, pool: 0xd0e9ff },
};

export interface HallAtmosphereOptions {
  hallWidth: number;
  hallDepth: number;
  hallCrownHeight: number;
}

export interface HallAtmosphereHandle {
  group: THREE.Group;
  update: (elapsed: number, settings: AtmosphereSettings, fadeFactor: number) => void;
  dispose: () => void;
}

// Deterministic seeded PRNG so dust positions never flicker on rebuild
function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildHallAtmosphere(opts: HallAtmosphereOptions): HallAtmosphereHandle {
  const { hallWidth: hw, hallDepth: hd, hallCrownHeight: ch } = opts;
  const group = new THREE.Group();
  group.name = 'hall-atmosphere';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- 1. Volumetric Skylight Light Shafts (God Rays) ---
  const shaftMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.72 },
        uColor: { value: new THREE.Color(TINT_PALETTE.daylight.shaft) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;

        void main() {
          vUv = uv;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPosition.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;

        void main() {
          // Soft view-angle Fresnel edge fade so beams never show hard geometric cone silhouettes
          vec3 V = normalize(vViewPos);
          vec3 N = normalize(vNormalView);
          float edgeFade = pow(abs(dot(N, V)), 1.55);

          // Vertical falloff: brightest beneath skylight glazing (vUv.y ~ 1), feathering to zero near floor
          float topFeather = smoothstep(1.0, 0.86, vUv.y);
          float bottomFade = smoothstep(0.0, 0.42, vUv.y);
          float verticalFade = mix(0.28, 1.0, pow(vUv.y, 1.2)) * topFeather * bottomFade;

          // Subtle animated ray striations scrolling gently through the sunbeam
          float rayA = 0.78 + 0.22 * sin(vUv.x * 25.1327 + uTime * 0.22);
          float rayB = 0.85 + 0.15 * sin(vUv.x * 50.2654 - uTime * 0.17 + 1.4);
          float streaks = rayA * rayB;

          float alpha = edgeFade * verticalFade * streaks * uIntensity * 0.145;
          if (alpha < 0.002) discard;

          gl_FragColor = vec4(uColor * (0.9 + 0.35 * vUv.y), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );

  // Soft elliptical skylight sun-pool decals projected onto the terrazzo floor
  const poolMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uIntensity: { value: 0.72 },
        uColor: { value: new THREE.Color(TINT_PALETTE.daylight.pool) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uIntensity;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 d = (vUv - 0.5) * 2.0;
          float r = length(d);
          float glow = smoothstep(1.0, 0.15, r);
          float alpha = glow * glow * uIntensity * 0.16;
          if (alpha < 0.002) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  // Match the 5 vaulted skylight bays along Z inside the hall
  const bayCount = 5;
  const zSpan = Math.max(24, hd - 36);
  const shaftH = Math.max(8, ch - 0.8);
  const tiltX = -0.22; // matches directional keyLight coming from +X/+Z
  const tiltZ = -0.24;

  // Create tapered open frustum beams positioned beneath each skylight bay
  const shaftTopR = Math.min(9.5, hw * 0.085);
  const shaftBotR = shaftTopR * 1.95;
  const shaftGeo = track(new THREE.CylinderGeometry(shaftTopR, shaftBotR, shaftH, 24, 1, true));
  const poolGeo = track(new THREE.PlaneGeometry(shaftBotR * 2.35, shaftBotR * 1.85));

  const shaftOffsetsX = [-Math.min(18, hw * 0.14), 0, Math.min(18, hw * 0.14)];
  const bayZs: number[] = [];
  for (let i = 0; i < bayCount; i++) {
    const bz = -zSpan / 2 + (zSpan * i) / (bayCount - 1);
    bayZs.push(bz);
    for (const bx of shaftOffsetsX) {
      const beam = new THREE.Mesh(shaftGeo, shaftMat);
      // Offset midpoint by sun tilt so top anchors squarely under skylight bay
      const shiftX = Math.sin(tiltX) * (shaftH * 0.5);
      const shiftZ = Math.sin(tiltZ) * (shaftH * 0.5);
      beam.position.set(bx + shiftX, shaftH * 0.5 + 0.08, bz + shiftZ);
      beam.rotation.set(tiltZ, 0, -tiltX);
      beam.renderOrder = 6;
      group.add(beam);

      // Subtle floor sun-pool matching where beam meets floor
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(bx + shiftX * 2.0, 0.032, bz + shiftZ * 2.0);
      pool.renderOrder = 3;
      group.add(pool);
    }
  }

  // --- 2. Floating Sunlit Dust Motes ---
  const maxDustCount = 920;
  const rng = createSeededRandom(Math.round(hw * 37 + hd * 91 + 42));
  const positions = new Float32Array(maxDustCount * 3);
  const seeds = new Float32Array(maxDustCount * 3);
  const sizes = new Float32Array(maxDustCount);

  const usableW = hw * 0.88;
  const usableD = hd * 0.88;
  const usableH = Math.max(6, ch - 2.0);

  for (let i = 0; i < maxDustCount; i++) {
    // Bias 65% of dust motes inside the central skylight corridor so sunbeams pop vividly
    const inBeamCluster = i < maxDustCount * 0.65;
    if (inBeamCluster) {
      const bz = bayZs[i % bayZs.length];
      const bx = shaftOffsetsX[(i >> 2) % shaftOffsetsX.length];
      positions[i * 3] = bx + (rng() - 0.5) * (shaftBotR * 2.4);
      positions[i * 3 + 1] = 0.7 + rng() * (usableH - 0.8);
      positions[i * 3 + 2] = bz + (rng() - 0.5) * (shaftBotR * 2.1);
    } else {
      positions[i * 3] = (rng() - 0.5) * usableW;
      positions[i * 3 + 1] = 0.8 + rng() * (usableH - 1.0);
      positions[i * 3 + 2] = (rng() - 0.5) * usableD;
    }

    seeds[i * 3] = rng() * Math.PI * 2;
    seeds[i * 3 + 1] = 0.4 + rng() * 0.9; // speed variance
    seeds[i * 3 + 2] = rng() * Math.PI * 2;
    sizes[i] = inBeamCluster ? 1.8 + rng() * 3.0 : 1.4 + rng() * 2.2;
  }

  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  dustGeo.setDrawRange(0, Math.round(maxDustCount * DEFAULT_ATMOSPHERE_SETTINGS.dustDensity));

  const dustMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: 1.0 },
        uOpacity: { value: 0.72 },
        uMaxHeight: { value: usableH },
        uColor: { value: new THREE.Color(TINT_PALETTE.daylight.dust) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        attribute float aSize;
        uniform float uTime;
        uniform float uSpeed;
        uniform float uMaxHeight;
        uniform float uPixelRatio;
        varying float vTwinkle;
        varying float vHeightFade;

        void main() {
          float t = uTime * uSpeed * aSeed.y;
          vec3 p = position;

          // Gentle organic buoyant drift with looping vertical wrap
          p.x += sin(t * 0.45 + aSeed.x) * 1.15 + cos(t * 0.23 + aSeed.z) * 0.45;
          p.z += cos(t * 0.38 + aSeed.z) * 1.05 + sin(t * 0.19 + aSeed.x) * 0.40;
          float baseH = p.y - 0.6;
          p.y = 0.6 + mod(baseH + t * 0.28 + sin(t * 0.6 + aSeed.x) * 0.35, uMaxHeight);

          // Soft sunlight twinkle as motes rotate/drift through light shafts
          vTwinkle = 0.48 + 0.52 * sin(t * 1.65 + aSeed.x * 3.1 + aSeed.z);
          vHeightFade = smoothstep(0.6, 2.0, p.y) * smoothstep(uMaxHeight + 0.6, uMaxHeight - 1.8, p.y);

          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          float dist = max(1.5, -mvPos.z);
          gl_PointSize = clamp((aSize * 28.0 * uPixelRatio) / dist, 1.5, 16.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vTwinkle;
        varying float vHeightFade;

        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          // Soft bokeh circular falloff with luminous core
          float core = smoothstep(0.5, 0.04, d);
          float alpha = core * core * vTwinkle * vHeightFade * uOpacity * 0.68;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.renderOrder = 7;
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  const targetShaftColor = new THREE.Color();
  const targetDustColor = new THREE.Color();
  const targetPoolColor = new THREE.Color();

  const update = (elapsed: number, settings: AtmosphereSettings, fadeFactor: number) => {
    const active = settings.enabled && fadeFactor > 0.01;
    group.visible = active;
    if (!active) return;

    const pal = TINT_PALETTE[settings.tint];
    targetShaftColor.setHex(pal.shaft);
    targetDustColor.setHex(pal.dust);
    targetPoolColor.setHex(pal.pool);

    shaftMat.uniforms.uTime.value = elapsed;
    shaftMat.uniforms.uIntensity.value = settings.shaftIntensity * fadeFactor;
    shaftMat.uniforms.uColor.value.copy(targetShaftColor);

    poolMat.uniforms.uIntensity.value = settings.shaftIntensity * fadeFactor;
    poolMat.uniforms.uColor.value.copy(targetPoolColor);

    const drawCount = Math.round(maxDustCount * Math.max(0, Math.min(1, settings.dustDensity)));
    dustGeo.setDrawRange(0, drawCount);
    dustMat.uniforms.uTime.value = elapsed;
    dustMat.uniforms.uSpeed.value = settings.dustSpeed;
    dustMat.uniforms.uOpacity.value = Math.min(1, 0.35 + settings.shaftIntensity * 0.55) * fadeFactor;
    dustMat.uniforms.uColor.value.copy(targetDustColor);
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return { group, update, dispose };
}

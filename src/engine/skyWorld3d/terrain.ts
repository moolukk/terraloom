import * as THREE from 'three';
import type { PainterlyTexturePack } from './textures';

export type WorldStyleId = 'autumn' | 'ghibli' | 'pixel' | 'cyber';

export interface SkyWorldTheme {
  id: WorldStyleId;
  nameEn: string;
  nameZh: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  grassBase: string;
  grassTip: string;
  grassPatch: string;
  pathColor: string;
  rockColor: string;
  waterDeep: string;
  waterShallow: string;
  roofColors: string[];
  wallColors: string[];
  timberColor: string;
  foliagePrimary: string[];
  foliageSecondary: string[];
  windowGlow: string;
  windowGlowIntensity: number;
  lanternGlow: string;
  cloudColor: string;
  particleColors: string[];
  isNight: boolean;
}

export const SKY_WORLD_THEMES: Record<WorldStyleId, SkyWorldTheme> = {
  autumn: {
    id: 'autumn',
    nameEn: 'Amberhill Valley',
    nameZh: '暖秋风车谷',
    skyTop: '#4A7EB8',
    skyMid: '#9CC1DE',
    skyHorizon: '#F9E1BC',
    fogColor: '#F3D8B2',
    fogNear: 78,
    fogFar: 255,
    sunColor: '#FFF0CE',
    sunIntensity: 2.3,
    sunPos: [85, 76, -110],
    hemiSky: '#FFEBD0',
    hemiGround: '#6C593B',
    hemiIntensity: 1.05,
    grassBase: '#7D9545',
    grassTip: '#C9B458',
    grassPatch: '#A89B46',
    pathColor: '#D6B88C',
    rockColor: '#9A836B',
    waterDeep: '#32829A',
    waterShallow: '#6DC3CE',
    roofColors: ['#C55B3D', '#B64C34', '#D47B46', '#9B4A3C'],
    wallColors: ['#F6EBD8', '#EFE0C6', '#F4E5CE', '#EAD7BC'],
    timberColor: '#5B3E2B',
    foliagePrimary: ['#D95333', '#E8743B', '#C63F2B'],
    foliageSecondary: ['#F0B442', '#E59D38', '#F6CA63'],
    windowGlow: '#FFD98E',
    windowGlowIntensity: 1.35,
    lanternGlow: '#FFCC6E',
    cloudColor: '#FFF7EA',
    particleColors: ['#F27435', '#F4B942', '#FFE8A3'],
    isNight: false,
  },
  ghibli: {
    id: 'ghibli',
    nameEn: 'Sakura Sky Highlands',
    nameZh: '樱风春日城',
    skyTop: '#2E7DD1',
    skyMid: '#7AC0F4',
    skyHorizon: '#E4F4FF',
    fogColor: '#D4ECFE',
    fogNear: 82,
    fogFar: 265,
    sunColor: '#FFF8E3',
    sunIntensity: 2.35,
    sunPos: [95, 92, -100],
    hemiSky: '#DFF2FF',
    hemiGround: '#4C7A47',
    hemiIntensity: 1.12,
    grassBase: '#5A9E48',
    grassTip: '#95C95D',
    grassPatch: '#78B452',
    pathColor: '#E3CFAF',
    rockColor: '#8E8F8A',
    waterDeep: '#2A90B8',
    waterShallow: '#7AD9EE',
    roofColors: ['#D46248', '#5287A8', '#C87158', '#4F7B6C'],
    wallColors: ['#FAF4E8', '#F3EFE4', '#FFF7EC', '#EBF1EC'],
    timberColor: '#694D3A',
    foliagePrimary: ['#FFABC8', '#F792B7', '#FFC9DC'],
    foliageSecondary: ['#58A852', '#70B85A', '#478E4A'],
    windowGlow: '#FFE6A8',
    windowGlowIntensity: 1.0,
    lanternGlow: '#FFE099',
    cloudColor: '#FFFFFF',
    particleColors: ['#FFB6D1', '#FFD8E8', '#FFFFFF'],
    isNight: false,
  },
  pixel: {
    id: 'pixel',
    nameEn: 'Starlight Dusk Town',
    nameZh: '暮光星尘镇',
    skyTop: '#1A1C42',
    skyMid: '#4A3D72',
    skyHorizon: '#D48A9E',
    fogColor: '#69517F',
    fogNear: 68,
    fogFar: 230,
    sunColor: '#FFC39E',
    sunIntensity: 1.65,
    sunPos: [-95, 42, -120],
    hemiSky: '#A396E0',
    hemiGround: '#2C2845',
    hemiIntensity: 0.92,
    grassBase: '#3A6658',
    grassTip: '#5C9878',
    grassPatch: '#487A6A',
    pathColor: '#9B8999',
    rockColor: '#5B566E',
    waterDeep: '#234A70',
    waterShallow: '#589EB8',
    roofColors: ['#63578E', '#8E587C', '#4B6B8C', '#A66A73'],
    wallColors: ['#E6DFEA', '#D8CEE2', '#ECE4E6', '#CFC8DF'],
    timberColor: '#3A2E46',
    foliagePrimary: ['#4AA382', '#64B896', '#3A8272'],
    foliageSecondary: ['#8B78C4', '#B98AD8', '#7CE0BA'],
    windowGlow: '#FFE28A',
    windowGlowIntensity: 2.35,
    lanternGlow: '#FFD670',
    cloudColor: '#F4CFE0',
    particleColors: ['#FFF29C', '#8CF5CE', '#E2C6FF'],
    isNight: true,
  },
  cyber: {
    id: 'cyber',
    nameEn: 'Neon Harbor City',
    nameZh: '雨夜浮空港',
    skyTop: '#0B1024',
    skyMid: '#1C264C',
    skyHorizon: '#42326B',
    fogColor: '#25264A',
    fogNear: 62,
    fogFar: 220,
    sunColor: '#7AD4FF',
    sunIntensity: 1.35,
    sunPos: [-70, 58, -110],
    hemiSky: '#76A6FF',
    hemiGround: '#191C33',
    hemiIntensity: 0.85,
    grassBase: '#273552',
    grassTip: '#3B577B',
    grassPatch: '#324066',
    pathColor: '#484E6B',
    rockColor: '#383C54',
    waterDeep: '#12294A',
    waterShallow: '#2A7FA8',
    roofColors: ['#293A5E', '#4F3068', '#1F4F66', '#612D58'],
    wallColors: ['#46506E', '#3A4360', '#515978', '#3F4766'],
    timberColor: '#1E2336',
    foliagePrimary: ['#38BDF8', '#22D3EE', '#60A5FA'],
    foliageSecondary: ['#F472B6', '#C084FC', '#818CF8'],
    windowGlow: '#5CE1FF',
    windowGlowIntensity: 2.6,
    lanternGlow: '#FF70C8',
    cloudColor: '#7B88B8',
    particleColors: ['#67E8F9', '#F472B6', '#A78BFA'],
    isNight: true,
  },
};

export const WATER_LEVEL = -1.15;

export interface BridgeSpan {
  x: number;
  z: number;
  length: number;
  width: number;
  angle: number; // rotation around Y (radians)
  archHeight: number;
  deckBaseY: number;
}

export interface FloatingPlatform {
  x: number;
  y: number;
  z: number;
  radius: number;
}

// ---------- Deterministic Smooth Noise ----------

function hash2(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2(x: number, z: number, seed: number, octaves = 4): number {
  let v = 0;
  let a = 0.5;
  let f = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    v += valueNoise(x * f, z * f, seed + i * 73) * a;
    norm += a;
    f *= 2.02;
    a *= 0.48;
  }
  return v / norm;
}

// Winding sparkling valley river curve: zRiver(x)
export function getRiverCenterZ(x: number, seed: number): number {
  const shift = ((seed % 19) - 9) * 0.25;
  return -20.0 + Math.sin(x * 0.036 + shift) * 9.5 + Math.cos(x * 0.017) * 5.0;
}

// Western lake center for Harbor Town
export function getLakeMask(x: number, z: number): number {
  const d = Math.hypot((x + 114) * 0.85, z + 30);
  return 1 - smoothstep(26, 46, d);
}

export function getRiverMask(x: number, z: number, seed: number): number {
  const rz = getRiverCenterZ(x, seed);
  const d = Math.abs(z - rz);
  return 1 - smoothstep(4.2, 8.2, d);
}

// Cobblestone road network connecting Spawn -> Main Town -> Sakura Town -> Harbor Town
export function getRoadMask(x: number, z: number): number {
  // 1) Main North-South Town Avenue (x ≈ 0, z from +18 to -82)
  const nsCurve = Math.sin(z * 0.045) * 3.2;
  const nsDist = Math.abs(x - nsCurve);
  const nsRoad = (1 - smoothstep(2.4, 4.3, nsDist)) * smoothstep(24, 14, z) * smoothstep(-95, -78, z);

  // 2) East-West Cross-Valley Road connecting Harbor (-95) <-> Main Town Plaza (0, -48) <-> Sakura Town (+96, -54)
  const ewZ = -48 - x * 0.06 + Math.sin(x * 0.05) * 3.5;
  const ewDist = Math.abs(z - ewZ);
  const ewRoad = (1 - smoothstep(2.2, 4.0, ewDist)) * smoothstep(-112, -96, x) * smoothstep(120, 102, x);

  // 3) Main Town Central Fountain Plaza circle at (0, -48)
  const plazaDist = Math.hypot(x, z + 48);
  const plaza = 1 - smoothstep(10.5, 13.5, plazaDist);

  // 4) Sakura Town Plaza at (96, -54)
  const sakuraPlaza = 1 - smoothstep(9.0, 12.0, Math.hypot(x - 96, z + 54));

  return Math.min(1, Math.max(nsRoad, ewRoad, plaza, sakuraPlaza));
}

// Continuous 500m x 500m Terrain Height Function
export function sampleTerrainHeight(x: number, z: number, seed: number): number {
  const macro = fbm2(x * 0.0075, z * 0.0075, seed + 11, 4);
  const detail = fbm2(x * 0.024, z * 0.024, seed + 59, 3);
  const ridge = 1 - Math.abs(fbm2(x * 0.0055 + 3.1, z * 0.0055 - 2.4, seed + 97, 3) * 2 - 1);

  let h = (macro - 0.42) * 22.0 + (detail - 0.5) * 3.4 + Math.pow(ridge, 2.3) * 11.0;

  // Smooth continuous town-and-bridge valley corridor (z from +14 to -84) — ZERO riverbank wall!
  const townCorridor = 1 - smoothstep(26, 54, Math.hypot(x * 0.82, z + 42));
  const townTerrace = 1.05 + smoothstep(-20, -78, z) * 4.2;
  h = h * (1 - townCorridor * 0.94) + townTerrace * (townCorridor * 0.94);

  // Sakura Highland Town plateau around (96, -54)
  const sakuraW = 1 - smoothstep(16, 38, Math.hypot(x - 96, z + 54));
  h = h * (1 - sakuraW * 0.85) + 8.6 * (sakuraW * 0.85);

  // Harbor Waterfront Town around (-80, -34) right beside the shimmering western lake
  const harborW = 1 - smoothstep(14, 34, Math.hypot(x + 78, z + 34));
  h = h * (1 - harborW * 0.85) + 0.55 * (harborW * 0.85);

  // Gentle winding river channel
  const river = getRiverMask(x, z, seed);
  if (river > 0.01) {
    const bed = WATER_LEVEL - 1.15;
    h = h * (1 - river * 0.88) + bed * (river * 0.88);
  }

  // Carve western shimmering lake
  const lake = getLakeMask(x, z);
  if (lake > 0.01) {
    const bed = WATER_LEVEL - 2.4;
    h = h * (1 - lake * 0.95) + bed * (lake * 0.95);
  }

  return h;
}

// Walkable ground height INCLUDING 3D arched stone bridges AND floating sky-islands!
export function sampleWalkableHeight(
  x: number,
  z: number,
  currentY: number,
  seed: number,
  bridges: BridgeSpan[],
  platforms: FloatingPlatform[]
): { y: number; onBridge: boolean; onPlatform: boolean } {
  let y = sampleTerrainHeight(x, z, seed);
  let onBridge = false;
  let onPlatform = false;

  // Check walkable 3D stone bridges
  for (const b of bridges) {
    const dx = x - b.x;
    const dz = z - b.z;
    const c = Math.cos(-b.angle);
    const s = Math.sin(-b.angle);
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;
    if (Math.abs(localX) <= b.width * 0.56 && Math.abs(localZ) <= b.length * 0.54) {
      const t = localZ / (b.length * 0.5); // -1 .. +1
      const arch = Math.max(0, 1 - t * t) * b.archHeight;
      const deckY = b.deckBaseY + arch;
      if (deckY > y) {
        y = deckY;
        onBridge = true;
      }
    }
  }

  // Check elevated floating 3D sky-islands (landable when flying above them!)
  for (const p of platforms) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d <= p.radius * 0.96 && currentY >= p.y - 2.2) {
      const topY = p.y + (1 - (d / p.radius) * (d / p.radius)) * 0.65;
      if (topY > y) {
        y = topY;
        onPlatform = true;
      }
    }
  }

  return { y, onBridge, onPlatform };
}

// ---------- Stylized Painterly Toon Gradient Ramp ----------

export function createToonGradientMap(): THREE.DataTexture {
  // Smooth 4-band Studio Ghibli / Sky cel-soft ramp (never harsh binary comic shadows!)
  const data = new Uint8Array([
    132, 132, 132, 255,
    178, 178, 178, 255,
    224, 224, 224, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

// ---------- Build 420m x 420m Painterly Textured Stylized Terrain + Cobblestone Town Plazas ----------

export function buildTerrainMesh(
  theme: SkyWorldTheme,
  seed: number,
  textures: PainterlyTexturePack
): { terrain: THREE.Mesh; cobbleOverlay: THREE.Mesh } {
  const SIZE = 420;
  const SEG = 176;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cGrassBase = new THREE.Color(theme.grassBase);
  const cGrassTip = new THREE.Color(theme.grassTip);
  const cGrassPatch = new THREE.Color(theme.grassPatch);
  const cPath = new THREE.Color(theme.pathColor);
  const cRock = new THREE.Color(theme.rockColor);
  const cSand = new THREE.Color(theme.pathColor).lerp(new THREE.Color('#E8D7B4'), 0.35);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleTerrainHeight(x, z, seed);
    pos.setY(i, y);
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = norm.getY(i);

    const n1 = fbm2(x * 0.032, z * 0.032, seed + 211, 3);
    const n2 = fbm2(x * 0.09, z * 0.09, seed + 307, 2);

    tmp.copy(cGrassBase).lerp(cGrassTip, smoothstep(0.32, 0.72, n1));
    tmp.lerp(cGrassPatch, smoothstep(0.45, 0.85, n2) * 0.35);

    if (y > 8) {
      tmp.lerp(cGrassTip, Math.min(0.28, (y - 8) * 0.025));
    }

    if (y < WATER_LEVEL + 0.85) {
      const bank = 1 - smoothstep(WATER_LEVEL - 0.3, WATER_LEVEL + 0.85, y);
      tmp.lerp(cSand, bank * 0.85);
    }

    const road = getRoadMask(x, z);
    if (road > 0.02 && y > WATER_LEVEL + 0.2) {
      tmp.lerp(cPath, road * 0.92);
    }

    const slope = 1 - Math.max(0, Math.min(1, ny));
    if (slope > 0.16) {
      tmp.lerp(cRock, smoothstep(0.16, 0.38, slope));
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.meadowGrass,
    roughness: 0.94,
    metalness: 0.0,
  });

  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  terrain.castShadow = false;

  // Hand-painted Cobblestone Overlay smoothly feathered into meadow grass along roads & town plazas!
  const cobGeo = new THREE.PlaneGeometry(140, 120, 128, 112);
  cobGeo.rotateX(-Math.PI / 2);
  cobGeo.translate(0, 0, -44);
  const cPos = cobGeo.attributes.position as THREE.BufferAttribute;
  const cAlpha = new Float32Array(cPos.count);
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const z = cPos.getZ(i);
    const y = sampleTerrainHeight(x, z, seed);
    const road = getRoadMask(x, z);
    cPos.setY(i, y + 0.04);
    cAlpha[i] = y > WATER_LEVEL + 0.25 ? smoothstep(0.14, 0.72, road) : 0;
  }
  cobGeo.setAttribute('aRoadAlpha', new THREE.BufferAttribute(cAlpha, 1));
  cobGeo.computeVertexNormals();

  const cobMat = new THREE.MeshStandardMaterial({
    map: textures.cobbleStone,
    color: new THREE.Color(theme.isNight ? '#8E8BA8' : '#F4E8D4'),
    roughness: 0.88,
    metalness: 0.02,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  cobMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float aRoadAlpha;\nvarying float vRoadAlpha;\nvoid main() {\n  vRoadAlpha = aRoadAlpha;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying float vRoadAlpha;\nvoid main() {')
      .replace('#include <dithering_fragment>', 'gl_FragColor.a *= vRoadAlpha;\n#include <dithering_fragment>');
  };
  const cobbleOverlay = new THREE.Mesh(cobGeo, cobMat);
  cobbleOverlay.receiveShadow = true;

  return { terrain, cobbleOverlay };
}

// ---------- Stylized Sky Dome Shader ----------

export function buildSkyDome(theme: SkyWorldTheme): {
  mesh: THREE.Mesh;
  uniforms: Record<string, THREE.IUniform>;
} {
  const uniforms: Record<string, THREE.IUniform> = {
    uTopColor: { value: new THREE.Color(theme.skyTop) },
    uMidColor: { value: new THREE.Color(theme.skyMid) },
    uHorizonColor: { value: new THREE.Color(theme.skyHorizon) },
    uSunColor: { value: new THREE.Color(theme.sunColor) },
    uSunDir: { value: new THREE.Vector3(...theme.sunPos).normalize() },
    uTime: { value: 0 },
    uIsNight: { value: theme.isNight ? 1 : 0 },
  };

  const geo = new THREE.SphereGeometry(320, 32, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDir;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uIsNight;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, -0.25, 1.0);

        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(-0.04, 0.24, h));
        col = mix(col, uTopColor, smoothstep(0.20, 0.78, h));

        // Glowing sun / moon disc & Sky-style golden bloom
        float sDot = max(dot(d, normalize(uSunDir)), 0.0);
        float halo = pow(sDot, 8.0) * 0.36 + pow(sDot, 64.0) * 0.65;
        float disc = smoothstep(0.9965, 0.9990, sDot);
        col += uSunColor * (halo + disc * 1.15);

        // Twinkling stars in Starlight / Neon skies
        if (uIsNight > 0.5 && h > 0.08) {
          vec2 starUv = floor(d.xz / (d.y + 0.3) * 85.0);
          float st = hash21(starUv);
          if (st > 0.988) {
            float tw = 0.5 + 0.5 * sin(uTime * 3.0 + st * 90.0);
            col += vec3(0.95, 0.96, 1.0) * tw * smoothstep(0.08, 0.35, h) * 0.85;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// ---------- Animated Sparkling River & Harbor Lake Water ----------

export function buildWaterSurface(theme: SkyWorldTheme): {
  mesh: THREE.Mesh;
  uniforms: Record<string, THREE.IUniform>;
} {
  const uniforms: Record<string, THREE.IUniform> = {
    uDeepColor: { value: new THREE.Color(theme.waterDeep) },
    uShallowColor: { value: new THREE.Color(theme.waterShallow) },
    uSunDir: { value: new THREE.Vector3(...theme.sunPos).normalize() },
    uFogColor: { value: new THREE.Color(theme.fogColor) },
    uFogNear: { value: theme.fogNear },
    uFogFar: { value: theme.fogFar },
    uTime: { value: 0 },
  };

  const geo = new THREE.PlaneGeometry(420, 420, 96, 96);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec3 p = position;
        p.y += sin(p.x * 0.32 + uTime * 1.8) * 0.06 + cos(p.z * 0.28 - uTime * 1.4) * 0.05;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float w1 = noise(wp * 0.28 + vec2(uTime * 0.35, -uTime * 0.22));
        float w2 = noise(wp * 0.62 - vec2(uTime * 0.24, uTime * 0.31));
        float crest = smoothstep(0.60, 0.84, w1 * 0.55 + w2 * 0.45);

        vec3 col = mix(uDeepColor, uShallowColor, w1 * 0.72 + 0.14);
        col += vec3(0.92, 0.97, 1.0) * crest * 0.38;

        // Subtle sun specular sparkle on water
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfV = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(halfV.y, 0.0), 42.0) * (0.4 + 0.6 * w2);
        col += vec3(1.0, 0.96, 0.84) * spec * 0.65;

        float dist = length(cameraPosition - vWorldPos);
        float fogAmt = smoothstep(uFogNear, uFogFar, dist);
        col = mix(col, uFogColor, fogAmt);

        gl_FragColor = vec4(col, 0.88);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_LEVEL;
  return { mesh, uniforms };
}

// ---------- 5,500+ Instanced Swaying 3D Ghibli Grass Blades ----------

export function buildSwayingGrassField(
  theme: SkyWorldTheme,
  seed: number
): {
  mesh: THREE.InstancedMesh;
  uniforms: Record<string, THREE.IUniform>;
} {
  const COUNT = 11500;
  // Lush slender curved Ghibli grass cluster (3 delicate blades fanning softly)
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -0.06, 0, 0,  0.06, 0, 0,  0.02, 0.56, 0.04,
    -0.03, 0, -0.055,  0.03, 0, 0.055,  -0.04, 0.48, 0.03,
    -0.045, 0, 0.03,  0.045, 0, -0.03,  0.03, 0.42, -0.04,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 0.5, 1,
    0, 0, 1, 0, 0.5, 1,
    0, 0, 1, 0, 0.5, 1,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uBaseColor: { value: new THREE.Color(theme.grassBase).multiplyScalar(0.86) },
    uTipColor: { value: new THREE.Color(theme.grassTip).multiplyScalar(1.08) },
    uFogColor: { value: new THREE.Color(theme.fogColor) },
    uFogNear: { value: theme.fogNear * 0.72 },
    uFogFar: { value: theme.fogFar * 0.62 },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: `
      uniform float uTime;
      varying float vTip;
      varying vec3 vWorldPos;
      varying float vTintSeed;
      void main() {
        vTip = uv.y;
        vec4 instWorld = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vTintSeed = fract(sin(dot(instWorld.xz, vec2(12.9898, 78.233))) * 43758.5453);

        vec3 localPos = position;
        float wind = sin(uTime * 2.1 + instWorld.x * 0.19 + instWorld.z * 0.14) * 0.24
                   + cos(uTime * 3.4 + instWorld.x * 0.45) * 0.08;
        localPos.x += wind * vTip * vTip;
        localPos.z += wind * 0.45 * vTip * vTip;

        vec4 wp = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uTipColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying float vTip;
      varying vec3 vWorldPos;
      varying float vTintSeed;

      void main() {
        vec3 col = mix(uBaseColor, uTipColor, pow(vTip, 0.8));
        // Subtle sunlit wildflower tips on ~6% of tufts
        if (vTintSeed > 0.935 && vTip > 0.68) {
          col = mix(col, vec3(1.0, 0.93, 0.74), 0.75);
        }
        float dist = length(cameraPosition - vWorldPos);
        float fogAmt = smoothstep(uFogNear, uFogFar, dist);
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  let placed = 0;
  let attempt = 0;
  while (placed < COUNT && attempt < COUNT * 4) {
    attempt++;
    const r1 = hash2(attempt, 13, seed + 501);
    const r2 = hash2(attempt, 29, seed + 617);
    const r3 = hash2(attempt, 47, seed + 733);
    // Concentrate lush grass around the main valleys, towns & sakura hills (~240m span)
    const x = (r1 - 0.5) * 235;
    const z = -42 + (r2 - 0.5) * 190;
    const y = sampleTerrainHeight(x, z, seed);
    if (y < WATER_LEVEL + 0.65) continue;
    if (getRoadMask(x, z) > 0.25) continue;

    dummy.position.set(x, y - 0.04, z);
    dummy.rotation.set(0, r3 * Math.PI * 2, 0);
    const s = 0.72 + hash2(attempt, 71, seed + 821) * 0.92;
    dummy.scale.set(s, s * (0.85 + r3 * 0.45), s);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;

  return { mesh, uniforms };
}

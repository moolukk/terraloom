import type { PlacedInstance, SpriteDefinition, StylePack } from '../types/world';

// Infinite Open-World Streaming Terrain Grid centered around camera
const GRID_N = 128; // 128x128 vertices (~32,258 tris) — silky 60fps
const CELL_SIZE = 1.5; // 1.5m per grid step -> 192m x 192m live 3D terrain visible around player!
export const CHUNK_SIZE = 28; // 28m x 28m streaming world chunks
export const VIEW_RADIUS = 108; // 108m landmark & forest draw distance

export type BiomeId = 'autumn' | 'ghibli' | 'pixel' | 'cyber';

export interface BiomeWeights {
  autumn: number;
  ghibli: number;
  pixel: number;
  cyber: number;
  dominant: BiomeId;
}

export interface OpenWorldCamera {
  eye: [number, number, number];
  yaw: number;
  pitch: number;
  fovDeg: number;
}

export interface OpenWorldPulse {
  wx: number;
  wz: number;
  radius: number;
  alpha: number;
}

export interface SkyPalette {
  zenith: [number, number, number];
  horizon: [number, number, number];
  fog: [number, number, number];
  sunColor: [number, number, number];
  ambient: [number, number, number];
  sunElev: number;
}

export interface WorldLandmark {
  id: string;
  wx: number;
  wz: number;
  wy: number;
  biome: BiomeId;
  nameEn: string;
  nameZh: string;
  color: string;
}

export interface StreamedProp {
  id: string;
  wx: number;
  wy: number;
  wz: number;
  w: number;
  h: number;
  url: string;
  pixelated: boolean;
  flipX: boolean;
  windWeight: number;
  isWarm: boolean;
  isBeacon?: boolean;
  beaconColor?: [number, number, number];
  shadowW: number;
}

// ---------- Deterministic Fast Noise & Math ----------

function hash2(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, z: number, seed: number): number {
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

function fbm2D(x: number, z: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, z * freq, seed + i * 97) * amp;
    norm += amp;
    freq *= 2.03;
    amp *= 0.48;
  }
  return val / norm;
}

// Smooth biome field: anchor origin cleanly to player's starting biome, then smoothly unfold into neighboring worlds!
export function sampleBiomeWeights(
  wx: number,
  wz: number,
  originBiome: BiomeId,
  worldSeed: number
): BiomeWeights {
  // Within 45m of origin, smoothly favor the chosen starting biome; further out, seamless multi-biome expanse!
  const distFromOrigin = Math.hypot(wx, wz);
  const originBias = 1 - smoothstep(32, 96, distFromOrigin);

  const temp = fbm2D(wx * 0.0068 + 11.3, wz * 0.0068 - 4.7, worldSeed + 311, 3);
  const humid = fbm2D(wx * 0.0068 - 7.1, wz * 0.0068 + 15.2, worldSeed + 719, 3);

  let wAutumn = Math.max(0.01, (1 - Math.abs(temp - 0.62) * 2.2) * (1 - Math.abs(humid - 0.42) * 1.9));
  let wGhibli = Math.max(0.01, (1 - Math.abs(temp - 0.52) * 2.1) * (1 - Math.abs(humid - 0.72) * 2.0));
  let wPixel = Math.max(0.01, (1 - Math.abs(temp - 0.28) * 2.2) * (1 - Math.abs(humid - 0.56) * 2.0));
  let wCyber = Math.max(0.01, (1 - Math.abs(temp - 0.22) * 2.3) * (1 - Math.abs(humid - 0.24) * 2.2));

  // Boost starting biome strongly near spawn so landing feels immediately iconic
  if (originBiome === 'autumn') wAutumn += originBias * 2.6;
  else if (originBiome === 'ghibli') wGhibli += originBias * 2.6;
  else if (originBiome === 'pixel') wPixel += originBias * 2.6;
  else wCyber += originBias * 2.6;

  // Sharpen softly for crisp biome character with ~28m poetic transition meadows
  wAutumn = Math.pow(wAutumn, 2.2);
  wGhibli = Math.pow(wGhibli, 2.2);
  wPixel = Math.pow(wPixel, 2.2);
  wCyber = Math.pow(wCyber, 2.2);

  const sum = wAutumn + wGhibli + wPixel + wCyber || 1;
  wAutumn /= sum;
  wGhibli /= sum;
  wPixel /= sum;
  wCyber /= sum;

  let dominant: BiomeId = 'autumn';
  let maxW = wAutumn;
  if (wGhibli > maxW) {
    maxW = wGhibli;
    dominant = 'ghibli';
  }
  if (wPixel > maxW) {
    maxW = wPixel;
    dominant = 'pixel';
  }
  if (wCyber > maxW) {
    dominant = 'cyber';
  }

  return { autumn: wAutumn, ghibli: wGhibli, pixel: wPixel, cyber: wCyber, dominant };
}

export function sampleRiverMask(wx: number, wz: number, worldSeed: number): number {
  // Gently meandering river ribbon running across the valley (including a scenic stream slightly ahead of spawn!)
  const warp = (fbm2D(wx * 0.016, wz * 0.016, worldSeed + 401, 3) - 0.5) * 28.0;
  const wave = Math.sin((wx + warp) * 0.035 + 0.55) * 18.0 + (wz - 14.0) * 0.65;
  const distToChannel = Math.abs((wave % 78 + 78) % 78 - 39);
  const channel2 = Math.abs(wx * 0.55 - wz * 0.32 + warp * 0.75 + 14.0);
  const d = Math.min(distToChannel, channel2);
  return 1 - smoothstep(2.4, 5.2, d);
}

export function samplePathMask(wx: number, wz: number, worldSeed: number): number {
  const warp = (fbm2D(wx * 0.022 + 3.1, wz * 0.022 - 1.9, worldSeed + 881, 2) - 0.5) * 14.0;
  const d = Math.abs(wx + warp + Math.sin(wz * 0.045) * 7.5);
  return 1 - smoothstep(1.25, 2.65, d);
}

export function sampleOpenWorldHeight(wx: number, wz: number, worldSeed: number): number {
  // Sweeping Ghibli/Sky rolling hills + higher distant ridges + carved valley floor around rivers
  const macro = fbm2D(wx * 0.0105, wz * 0.0105, worldSeed + 17, 4);
  const medium = fbm2D(wx * 0.029, wz * 0.029, worldSeed + 113, 3);
  const ridge = 1 - Math.abs(fbm2D(wx * 0.0075 + 4.2, wz * 0.0075 - 2.3, worldSeed + 229, 3) * 2 - 1);

  let h = (macro - 0.42) * 15.5 + (medium - 0.5) * 3.8 + Math.pow(ridge, 2.4) * 6.5;

  // Keep a gentle scenic overlook meadow right around spawn (0, 0) sloping down into a lush valley ahead (-Z)
  const spawnDist = Math.hypot(wx, wz);
  const spawnBowl = 1 - smoothstep(8, 36, spawnDist);
  const valleyVista = 1 - smoothstep(4, 30, Math.hypot(wx, wz + 22));
  h = h * (1 - spawnBowl * 0.65) + 1.4 * spawnBowl - valleyVista * 1.4;

  // Carve smooth riverbeds
  const river = sampleRiverMask(wx, wz, worldSeed);
  if (river > 0.01) {
    const bedTarget = Math.min(h, -0.35);
    h = h * (1 - river * 0.82) + bedTarget * (river * 0.82);
  }
  return h;
}

const BIOME_PALETTES: Record<BiomeId, SkyPalette> = {
  autumn: {
    zenith: [0.34, 0.54, 0.78],
    horizon: [0.97, 0.86, 0.69],
    fog: [0.94, 0.83, 0.67],
    sunColor: [1.0, 0.91, 0.7],
    ambient: [1.0, 0.95, 0.87],
    sunElev: 0.34,
  },
  ghibli: {
    zenith: [0.18, 0.53, 0.88],
    horizon: [0.78, 0.91, 1.0],
    fog: [0.76, 0.89, 0.98],
    sunColor: [1.0, 0.97, 0.86],
    ambient: [0.96, 0.98, 1.0],
    sunElev: 0.42,
  },
  pixel: {
    zenith: [0.15, 0.13, 0.3],
    horizon: [0.54, 0.4, 0.58],
    fog: [0.42, 0.32, 0.49],
    sunColor: [1.0, 0.82, 0.64],
    ambient: [0.88, 0.84, 0.96],
    sunElev: 0.24,
  },
  cyber: {
    zenith: [0.06, 0.09, 0.22],
    horizon: [0.19, 0.24, 0.44],
    fog: [0.15, 0.2, 0.37],
    sunColor: [0.52, 0.84, 1.0],
    ambient: [0.74, 0.8, 0.96],
    sunElev: 0.22,
  },
};

export function blendSkyPalette(w: BiomeWeights, timePreset: string): SkyPalette {
  const mix3 = (getter: (p: SkyPalette) => [number, number, number]): [number, number, number] => {
    const a = getter(BIOME_PALETTES.autumn);
    const g = getter(BIOME_PALETTES.ghibli);
    const p = getter(BIOME_PALETTES.pixel);
    const c = getter(BIOME_PALETTES.cyber);
    return [
      a[0] * w.autumn + g[0] * w.ghibli + p[0] * w.pixel + c[0] * w.cyber,
      a[1] * w.autumn + g[1] * w.ghibli + p[1] * w.pixel + c[1] * w.cyber,
      a[2] * w.autumn + g[2] * w.ghibli + p[2] * w.pixel + c[2] * w.cyber,
    ];
  };

  const zenith = mix3((p) => p.zenith);
  const horizon = mix3((p) => p.horizon);
  const fog = mix3((p) => p.fog);
  const sunColor = mix3((p) => p.sunColor);
  const ambient = mix3((p) => p.ambient);
  let sunElev =
    BIOME_PALETTES.autumn.sunElev * w.autumn +
    BIOME_PALETTES.ghibli.sunElev * w.ghibli +
    BIOME_PALETTES.pixel.sunElev * w.pixel +
    BIOME_PALETTES.cyber.sunElev * w.cyber;

  if (timePreset === 'sunset') {
    horizon[0] = Math.min(1, horizon[0] * 1.06 + 0.06);
    horizon[1] *= 0.82;
    horizon[2] *= 0.72;
    fog[0] = horizon[0];
    fog[1] = horizon[1];
    fog[2] = horizon[2];
    sunElev = 0.22;
  } else if (timePreset === 'night') {
    for (let i = 0; i < 3; i++) {
      zenith[i] *= 0.35;
      horizon[i] *= 0.42;
      fog[i] *= 0.42;
      ambient[i] *= 0.72;
    }
    sunElev = 0.38;
  }

  return { zenith, horizon, fog, sunColor, ambient, sunElev };
}

// ---------- Chunk Prop & Landmark Generator (Infinite Streaming!) ----------

interface BiomeSpriteSet {
  cottage: string;
  windmill: string;
  bridge: string;
  tree1: string;
  tree2: string;
  rock: string;
  lantern: string;
  pixelated: boolean;
}

const BIOME_SPRITE_SETS: Record<BiomeId, BiomeSpriteSet> = {
  autumn: {
    cottage: '/assets/autumn/cottage.png',
    windmill: '/assets/autumn/windmill.png',
    bridge: '/assets/autumn/bridge.png',
    tree1: '/assets/autumn/tree_primary.png',
    tree2: '/assets/autumn/tree_secondary.png',
    rock: '/assets/autumn/rock_flower.png',
    lantern: '/assets/autumn/lantern.png',
    pixelated: false,
  },
  ghibli: {
    cottage: '/assets/ghibli/cottage.png',
    windmill: '/assets/ghibli/windmill.png',
    bridge: '/assets/ghibli/bridge.png',
    tree1: '/assets/ghibli/tree_primary.png',
    tree2: '/assets/ghibli/tree_secondary.png',
    rock: '/assets/ghibli/rock_flower.png',
    lantern: '/assets/ghibli/lantern.png',
    pixelated: false,
  },
  pixel: {
    cottage: '/assets/pixel/cottage.png',
    windmill: '/assets/pixel/windmill.png',
    bridge: '/assets/pixel/bridge.png',
    tree1: '/assets/pixel/tree_primary.png',
    tree2: '/assets/pixel/tree_secondary.png',
    rock: '/assets/pixel/rock_flower.png',
    lantern: '/assets/pixel/lantern.png',
    pixelated: true,
  },
  cyber: {
    cottage: '/assets/cyber/ramen.png',
    windmill: '/assets/cyber/tower.png',
    bridge: '/assets/cyber/car.png',
    tree1: '/assets/cyber/billboard.png',
    tree2: '/assets/cyber/vending.png',
    rock: '/assets/cyber/vending.png',
    lantern: '/assets/cyber/lamp.png',
    pixelated: false,
  },
};

export function getAllOpenWorldSpriteUrls(): string[] {
  const urls = new Set<string>();
  Object.values(BIOME_SPRITE_SETS).forEach((s) => {
    urls.add(s.cottage);
    urls.add(s.windmill);
    urls.add(s.bridge);
    urls.add(s.tree1);
    urls.add(s.tree2);
    urls.add(s.rock);
    urls.add(s.lantern);
  });
  return Array.from(urls);
}

const LANDMARK_TITLES: Record<BiomeId, Array<{ en: string; zh: string; color: string }>> = {
  autumn: [
    { en: 'Amberhill Windmill Town', zh: '琥珀山风车镇', color: '#FFB85C' },
    { en: 'Sunbridge Market Town', zh: '晴桥溪谷镇', color: '#FF9248' },
    { en: 'Golden Roof Citadel', zh: '金瓦山城', color: '#FFD27D' },
  ],
  ghibli: [
    { en: 'Sakura Terrace Town', zh: '樱风山丘镇', color: '#FFB7D5' },
    { en: 'Blossom Canal Town', zh: '花溪水岸镇', color: '#FFA4CB' },
    { en: 'Cloudspire Old Town', zh: '云塔旧城', color: '#9BE4FF' },
  ],
  pixel: [
    { en: 'Starlight Bell Town', zh: '星尘钟楼镇', color: '#7CF5C0' },
    { en: 'Firefly Harbor Town', zh: '萤火港湾镇', color: '#A7F3D0' },
  ],
  cyber: [
    { en: 'Neon Cloud District', zh: '霓虹云端城', color: '#38BDF8' },
    { en: 'Rainlight Sky City', zh: '雨光浮空城', color: '#F472B6' },
  ],
};

// Helper: stamp a bustling hillside Town (16-22 clustered houses, avenues, lanterns, central windmill spire & courtyard trees!)
function buildHillsideTown(params: {
  idPrefix: string;
  centerX: number;
  centerZ: number;
  biome: BiomeId;
  worldSeed: number;
  aspectMap: Map<string, number>;
  outProps: StreamedProp[];
}): WorldLandmark {
  const { idPrefix, centerX, centerZ, biome, worldSeed, aspectMap, outProps } = params;
  const set = BIOME_SPRITE_SETS[biome];
  // Complementary sister cottage gives rich European/Ghibli architectural variety inside towns!
  const altSet =
    biome === 'autumn'
      ? BIOME_SPRITE_SETS.ghibli
      : biome === 'ghibli'
      ? BIOME_SPRITE_SETS.autumn
      : set;
  const getAspect = (url: string, fallback = 1.0) => aspectMap.get(url) ?? fallback;

  const titles = LANDMARK_TITLES[biome];
  const seedN = Math.abs(Math.floor(centerX * 7 + centerZ * 13 + worldSeed));
  const tInfo = titles[seedN % titles.length];

  const pushProp = (
    suffix: string,
    dx: number,
    dz: number,
    url: string,
    w: number,
    opts?: { flip?: boolean; wind?: number; warm?: boolean; yBias?: number }
  ) => {
    const wx = centerX + dx;
    const wz = centerZ + dz;
    const wy = sampleOpenWorldHeight(wx, wz, worldSeed) + (opts?.yBias ?? 0);
    outProps.push({
      id: `${idPrefix}_${suffix}`,
      wx,
      wy,
      wz,
      w,
      h: w * getAspect(url, 1.05),
      url,
      pixelated: set.pixelated,
      flipX: Boolean(opts?.flip),
      windWeight: opts?.wind ?? 0,
      isWarm: opts?.warm ?? true,
      shadowW: w * 0.72,
    });
  };

  // 1) Towering Central Town Landmark: Great Windmill Keep + Twin Watch Windmill + Sky-Beacon Pillar!
  pushProp('spire_main', 0, -5, set.windmill, 12.2, { warm: true });
  pushProp('spire_side', 14.5, -10.5, altSet.windmill, 9.8, { flip: true, warm: true });

  const hex = tInfo.color.replace('#', '');
  const bc: [number, number, number] = [
    parseInt(hex.slice(0, 2), 16) / 255 || 1,
    parseInt(hex.slice(2, 4), 16) / 255 || 0.85,
    parseInt(hex.slice(4, 6), 16) / 255 || 0.55,
  ];
  const by = sampleOpenWorldHeight(centerX + 3.5, centerZ - 6.5, worldSeed);
  outProps.push({
    id: `${idPrefix}_beacon`,
    wx: centerX + 3.5,
    wy: by,
    wz: centerZ - 6.5,
    w: 3.6,
    h: 28.0,
    url: set.windmill,
    pixelated: false,
    flipX: false,
    windWeight: 0,
    isWarm: true,
    isBeacon: true,
    beaconColor: bc,
    shadowW: 0,
  });

  // 2) Bustling Main Avenue & Terraced Townhouse Rows (14 clustered cottages of varied height/width!)
  const houses: Array<[number, number, number, boolean, boolean]> = [
    // [dx, dz, width, useAltStyle, flipX]
    // West Avenue Front & Back Tier
    [-9.5, 11.5, 7.2, false, false],
    [-16.2, 8.2, 6.8, true, true],
    [-8.5, 3.2, 7.8, true, false],
    [-16.5, -1.5, 7.4, false, true],
    [-11.2, -9.2, 8.2, false, false],
    [-19.5, -8.5, 6.6, true, false],
    // East Avenue Front & Back Tier
    [9.2, 11.8, 7.0, true, true],
    [16.4, 7.5, 7.5, false, false],
    [8.8, 2.8, 7.6, false, true],
    [16.8, -2.2, 7.0, true, false],
    [10.2, -11.8, 7.8, false, true],
    [20.2, -7.8, 6.8, true, true],
    // Upper Hillside Rooftops behind the Plaza
    [-4.8, -14.8, 7.5, true, false],
    [5.8, -15.5, 7.2, false, true],
  ];
  houses.forEach(([dx, dz, w, useAlt, flip], i) => {
    const u = useAlt ? altSet.cottage : set.cottage;
    pushProp(`h_${i}`, dx, dz, u, w, { flip, warm: true });
  });

  // 3) Town Plaza Stone Bridge & Avenue Street Lanterns (10 warm lamps lining the main road!)
  pushProp('town_bridge', 0.2, 15.5, set.bridge, 8.6, { warm: false, yBias: 0.25 });
  const lanterns: Array<[number, number]> = [
    [-4.2, 12.2],
    [4.4, 12.0],
    [-4.6, 5.8],
    [4.6, 5.5],
    [-5.2, -0.8],
    [5.2, -0.6],
    [-6.0, -6.4],
    [6.4, -6.2],
    [-12.5, 4.5],
    [12.8, 4.2],
  ];
  lanterns.forEach(([dx, dz], i) => {
    pushProp(`lnt_${i}`, dx, dz, set.lantern, 2.4, { warm: true });
  });

  // 4) Pocket Courtyard Trees & Flowerbeds framing the Town Skyline
  const courtyardNature: Array<[number, number, string, number, boolean]> = [
    [-13.2, 14.5, set.tree1, 6.4, false],
    [13.4, 14.2, set.tree2, 6.2, true],
    [-21.2, 3.5, set.tree2, 6.6, false],
    [21.6, 2.8, set.tree1, 6.5, true],
    [-3.2, -9.8, set.tree1, 5.8, true],
    [7.2, -8.5, set.tree2, 5.9, false],
    [-14.8, -14.2, set.tree2, 6.8, false],
    [15.4, -14.6, set.tree1, 6.4, true],
    [-5.5, 14.8, set.rock, 2.8, false],
    [5.8, 14.6, set.rock, 2.7, true],
  ];
  courtyardNature.forEach(([dx, dz, url, w, flip], i) => {
    pushProp(`nat_${i}`, dx, dz, url, w, { flip, wind: 0.72, warm: false });
  });

  return {
    id: `${idPrefix}_lm`,
    wx: centerX + 3.5,
    wz: centerZ - 6.5,
    wy: by + 13.5,
    biome,
    nameEn: tInfo.en,
    nameZh: tInfo.zh,
    color: tInfo.color,
  };
}

export function generateChunkData(
  cx: number,
  cz: number,
  originBiome: BiomeId,
  worldSeed: number,
  aspectMap: Map<string, number>
): { props: StreamedProp[]; landmark: WorldLandmark | null } {
  const props: StreamedProp[] = [];
  let landmark: WorldLandmark | null = null;

  const baseWx = cx * CHUNK_SIZE;
  const baseWz = cz * CHUNK_SIZE;
  const centerWx = baseWx + CHUNK_SIZE * 0.5;
  const centerWz = baseWz + CHUNK_SIZE * 0.5;
  const bw = sampleBiomeWeights(centerWx, centerWz, originBiome, worldSeed);
  const set = BIOME_SPRITE_SETS[bw.dominant];

  const getAspect = (url: string, fallback = 1.0) => aspectMap.get(url) ?? fallback;

  // 1) HERO OPENING TOWN right down the sunlit avenue ahead of spawn (center at x=0, z=-34)!
  // Player stands at (0, 0) on the scenic town approach road looking straight across the stone bridge into a bustling 16-building hillside town!
  if (cx === 0 && cz === -2) {
    landmark = buildHillsideTown({
      idPrefix: `hero_town_${worldSeed}`,
      centerX: 0,
      centerZ: -34,
      biome: originBiome,
      worldSeed,
      aspectMap,
      outProps: props,
    });
    return { props, landmark };
  }

  // Keep the approach avenue in (0, -1) and (-1, -1) framed cleanly with road lanterns, welcoming gatehouses & trees!
  if ((cx === 0 || cx === -1) && cz === -1) {
    const side = cx === 0 ? 1 : -1;
    const gateItems = [
      { wx: side * 6.5, wz: -9.5, url: set.lantern, w: 2.35, wind: 0, warm: true, flip: false },
      { wx: side * 11.2, wz: -14.5, url: set.cottage, w: 6.8, wind: 0, warm: true, flip: side > 0 },
      { wx: side * 16.5, wz: -8.5, url: set.tree1, w: 6.2, wind: 0.78, warm: false, flip: side < 0 },
      { wx: side * 13.0, wz: -4.0, url: set.tree2, w: 5.8, wind: 0.8, warm: false, flip: false },
      { wx: side * 7.8, wz: -18.0, url: set.rock, w: 2.6, wind: 0.15, warm: false, flip: side > 0 },
    ];
    gateItems.forEach((gi, i) => {
      const wy = sampleOpenWorldHeight(gi.wx, gi.wz, worldSeed);
      props.push({
        id: `gate_${cx}_${cz}_${i}`,
        wx: gi.wx,
        wy,
        wz: gi.wz,
        w: gi.w,
        h: gi.w * getAspect(gi.url, 1.05),
        url: gi.url,
        pixelated: set.pixelated,
        flipX: gi.flip,
        windWeight: gi.wind,
        isWarm: gi.warm,
        shadowW: gi.w * 0.7,
      });
    });
    return { props, landmark: null };
  }

  // 2) INFINITE SISTER TOWNS every ~3 chunks (~85m apart) across ALL directions!
  // Walk or glide from Amberhill Windmill Town -> Sakura Terrace Town -> Starlight Bell Town -> Neon Cloud District!
  const chunkRoll = hash2(cx * 3 + 7, cz * 3 - 11, worldSeed + 55);
  const distFromHeroTown = Math.hypot(centerWx, centerWz + 34);
  const isTownSlot =
    distFromHeroTown > 56 &&
    Math.hypot(centerWx, centerWz) > 52 &&
    ((Math.abs(cx) % 3 === 1 && Math.abs(cz) % 3 === 1) ||
      (cx === 3 && cz === -3) ||
      (cx === -3 && cz === -3) ||
      (cx === 0 && cz === -5));

  if (isTownSlot) {
    // Give each distant sister town a distinct neighboring biome feel for exciting horizon variety!
    let townBiome: BiomeId = bw.dominant;
    if (cx === 3 && cz === -3) townBiome = originBiome === 'ghibli' ? 'autumn' : 'ghibli';
    if (cx === -3 && cz === -3) townBiome = originBiome === 'pixel' ? 'ghibli' : 'pixel';
    if (cx === 0 && cz === -5) townBiome = originBiome === 'cyber' ? 'ghibli' : 'cyber';

    landmark = buildHillsideTown({
      idPrefix: `town_${cx}_${cz}_${worldSeed}`,
      centerX: centerWx,
      centerZ: centerWz,
      biome: townBiome,
      worldSeed,
      aspectMap,
      outProps: props,
    });
    return { props, landmark };
  }

  // 3) Countryside Between Towns: Rolling Forests, Hamlet Clusters, Bridges & Roadside Lanterns
  const count = 9 + Math.floor(chunkRoll * 4);
  for (let i = 0; i < count; i++) {
    const rx = hash2(cx * 31 + i, cz * 17 - i * 3, worldSeed + 701);
    const rz = hash2(cx * 19 - i * 5, cz * 29 + i, worldSeed + 919);
    const wx = baseWx + rx * CHUNK_SIZE;
    const wz = baseWz + rz * CHUNK_SIZE;

    // Keep immediate spawn overlook & hero town footprint uncluttered by random wild trees
    if (Math.hypot(wx, wz) < 8.5) continue;
    if (Math.hypot(wx, wz + 34) < 25) continue;

    const river = sampleRiverMask(wx, wz, worldSeed);
    const path = samplePathMask(wx, wz, worldSeed);

    if (river > 0.62) {
      if (i === 0 && hash2(cx, cz, worldSeed + 613) > 0.45) {
        const wy = sampleOpenWorldHeight(wx, wz, worldSeed) + 0.35;
        props.push({
          id: `br_${cx}_${cz}_${i}`,
          wx,
          wy,
          wz,
          w: 7.8,
          h: 7.8 * getAspect(set.bridge, 0.68),
          url: set.bridge,
          pixelated: set.pixelated,
          flipX: rx > 0.5,
          windWeight: 0,
          isWarm: false,
          shadowW: 5.4,
        });
      }
      continue;
    }

    if (path > 0.62) {
      if (i % 3 === 0) {
        const off = (rx > 0.5 ? 1 : -1) * 2.4;
        const lx = wx + off;
        const ly = sampleOpenWorldHeight(lx, wz, worldSeed);
        props.push({
          id: `plnt_${cx}_${cz}_${i}`,
          wx: lx,
          wy: ly,
          wz,
          w: 2.2,
          h: 2.2 * getAspect(set.lantern, 1.5),
          url: set.lantern,
          pixelated: set.pixelated,
          flipX: false,
          windWeight: 0,
          isWarm: true,
          shadowW: 1.3,
        });
      }
      continue;
    }

    const wy = sampleOpenWorldHeight(wx, wz, worldSeed);
    const kindRoll = hash2(cx * 13 + i * 7, cz * 23 + i * 11, worldSeed + 1231);
    const sizeJitter = 0.85 + hash2(cx + i, cz - i, worldSeed + 1451) * 0.48;

    let url = set.tree1;
    let w = 5.8 * sizeJitter;
    let windWeight = 0.78;
    let isWarm = false;

    if (kindRoll < 0.37) {
      url = set.tree1;
      w = 6.0 * sizeJitter;
      windWeight = 0.8;
    } else if (kindRoll < 0.70) {
      url = set.tree2;
      w = 6.2 * sizeJitter;
      windWeight = 0.85;
    } else if (kindRoll < 0.82) {
      url = set.rock;
      w = 2.7 * sizeJitter;
      windWeight = 0.15;
    } else if (kindRoll < 0.90) {
      url = set.lantern;
      w = 2.2 * sizeJitter;
      windWeight = 0;
      isWarm = true;
    } else {
      url = set.cottage;
      w = 6.6 * (0.9 + sizeJitter * 0.15);
      windWeight = 0;
      isWarm = true;
    }

    props.push({
      id: `p_${cx}_${cz}_${i}`,
      wx,
      wy,
      wz,
      w,
      h: w * getAspect(url, 1.05),
      url,
      pixelated: set.pixelated,
      flipX: kindRoll > 0.5,
      windWeight,
      isWarm,
      shadowW: w * 0.68,
    });
  }

  return { props, landmark };
}

// ---------- Minimal 4x4 Matrix Math ----------

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(
  eye: [number, number, number],
  center: [number, number, number],
  up: [number, number, number]
): Float32Array {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  const zlen = Math.hypot(zx, zy, zz) || 1;
  zx /= zlen;
  zy /= zlen;
  zz /= zlen;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  const xlen = Math.hypot(xx, xy, xz) || 1;
  xx /= xlen;
  xy /= xlen;
  xz /= xlen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function mat4Mul(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

export function projectPoint3D(
  vp: Float32Array,
  wx: number,
  wy: number,
  wz: number,
  width: number,
  height: number
): { sx: number; sy: number; visible: boolean } {
  const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12];
  const cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13];
  const cz = vp[2] * wx + vp[6] * wy + vp[10] * wz + vp[14];
  const cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
  if (cw <= 0.1) return { sx: -9999, sy: -9999, visible: false };
  const nx = cx / cw;
  const ny = cy / cw;
  const nz = cz / cw;
  return {
    sx: (nx * 0.5 + 0.5) * width,
    sy: (0.5 - ny * 0.5) * height,
    visible: nx >= -1.18 && nx <= 1.18 && ny >= -1.18 && ny <= 1.18 && nz >= -1 && nz <= 1,
  };
}

// ---------- Infinite Painterly Shaders ----------

const OPEN_SKY_VERT = `
attribute vec2 aPos;
varying vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}
`;

const OPEN_SKY_FRAG = `
precision mediump float;
varying vec2 vNdc;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform float uSunElev;
uniform float uYaw;
uniform float uPitch;
uniform float uTime;
uniform float uAspect;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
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
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  float elev = clamp(vNdc.y * 0.60 + uPitch * 1.15, -0.65, 1.0);
  float skyGrad = smoothstep(-0.12, 0.72, elev);
  vec3 col = mix(uHorizon, uZenith, pow(skyGrad, 0.85));

  float az = vNdc.x * uAspect * 0.62 + uYaw;

  // Radiant Sun + Sky-style golden bloom
  vec2 sDelta = vec2(sin(az - 0.45), elev - uSunElev);
  float sunD = length(sDelta);
  float halo = exp(-sunD * 3.4) * 0.44 + exp(-sunD * 13.0) * 0.62;
  float disc = smoothstep(0.052, 0.022, sunD);
  col += uSunColor * (halo + disc * 0.92);

  // Drifting painterly Ghibli cumulus cloud bands
  float cUpper = fbm(vec2(az * 1.9 + uTime * 0.016, elev * 3.4));
  float cloudMask = smoothstep(0.49, 0.76, cUpper) * smoothstep(0.01, 0.24, elev) * smoothstep(0.84, 0.38, elev);
  col = mix(col, mix(uHorizon, vec3(1.0, 0.98, 0.95), 0.78), cloudMask * 0.62);

  // Distant silhouettes of floating Sky-Islands hovering above the horizon!
  float isleWave = sin(az * 2.5 + 0.8) * 0.5 + 0.5;
  float isleShape = smoothstep(0.62, 0.78, isleWave) * smoothstep(0.02, 0.14, elev) * smoothstep(0.24, 0.13, elev);
  float isleNoise = fbm(vec2(az * 7.5, elev * 14.0));
  float floatingIsle = isleShape * smoothstep(0.46, 0.62, isleNoise);
  col = mix(col, mix(uHorizon, uZenith, 0.36), floatingIsle * 0.32);

  // Sunlit cloud sea right at and below the horizon
  float seaBand = smoothstep(0.09, -0.26, elev);
  float seaTex = fbm(vec2(az * 2.8 - uTime * 0.025, elev * 5.0 + 3.1));
  col = mix(col, mix(uHorizon * 0.95, vec3(1.0, 0.98, 0.93), seaTex * 0.58), seaBand * 0.85);

  gl_FragColor = vec4(col, 1.0);
}
`;

// Infinite-resolution hand-painted terrain shader (zero blurry textures!)
const OPEN_TERRAIN_VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec4 aBiome; // r: autumn, g: ghibli, b: pixel, a: cyber
attribute vec2 aFeatures; // x: riverMask, y: pathMask

uniform mat4 uVP;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec4 vBiome;
varying vec2 vFeatures;

void main() {
  vWorldPos = aPos;
  vNormal = normalize(aNormal);
  vBiome = aBiome;
  vFeatures = aFeatures;
  gl_Position = uVP * vec4(aPos, 1.0);
}
`;

const OPEN_TERRAIN_FRAG = `
precision mediump float;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec4 vBiome;
varying vec2 vFeatures;

uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform float uTime;
uniform vec2 uPulsePos;
uniform float uPulseRadius;
uniform float uPulseAlpha;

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

float fbmGrass(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p *= 2.13;
    a *= 0.48;
  }
  return v;
}

void main() {
  vec2 wp = vWorldPos.xz;
  vec3 N = normalize(vNormal);

  // Multi-scale painterly Studio Ghibli watercolor meadow texture (organic brushstrokes, zero square tiles!)
  float nMacro = fbmGrass(wp * 0.075);
  float nMid = fbmGrass(wp * 0.34);
  float nTuft = noise(vec2(wp.x * 2.1 + nMid * 1.4, wp.y * 2.1 - nMid * 1.2));
  float nFine = noise(wp * 6.8);
  float windWave = sin(wp.x * 0.28 + wp.y * 0.22 + nMacro * 3.0 - uTime * 1.35) * 0.5 + 0.5;

  // Natural hand-painted watercolor meadow palettes (rich warm autumn sage/gold & Ghibli soft olive-emerald)
  vec3 grassAutumn = mix(vec3(0.42, 0.50, 0.24), vec3(0.73, 0.62, 0.31), clamp(nMacro * 0.78 + windWave * 0.16, 0.0, 1.0));
  vec3 grassGhibli = mix(vec3(0.31, 0.53, 0.26), vec3(0.55, 0.69, 0.32), clamp(nMacro * 0.76 + windWave * 0.18, 0.0, 1.0));
  vec3 grassPixel  = mix(vec3(0.22, 0.36, 0.31), vec3(0.35, 0.50, 0.38), nMacro);
  vec3 grassCyber  = mix(vec3(0.14, 0.17, 0.27), vec3(0.22, 0.25, 0.39), nMacro);

  vec3 grassCol =
    grassAutumn * vBiome.r +
    grassGhibli * vBiome.g +
    grassPixel  * vBiome.b +
    grassCyber  * vBiome.a;

  // Layered grass blade shading & soft watercolor dapple
  grassCol *= (0.86 + nTuft * 0.19 + (nFine - 0.5) * 0.08);

  // Tiny organic circular wildflower blossoms inside jittered cells (NEVER square blocks!)
  vec2 fGrid = wp * 2.1;
  vec2 fCell = floor(fGrid);
  vec2 fUv = fract(fGrid);
  float fRand = hash21(fCell);
  vec2 fCenter = vec2(0.25 + 0.5 * hash21(fCell + 13.7), 0.25 + 0.5 * hash21(fCell + 29.3));
  float fCircle = smoothstep(0.11, 0.035, length(fUv - fCenter)) * step(0.76, fRand) * smoothstep(0.3, 0.7, N.y);
  vec3 flowerTint =
    vec3(1.0, 0.91, 0.62) * vBiome.r +
    vec3(1.0, 0.80, 0.88) * vBiome.g +
    vec3(0.72, 1.0, 0.90) * vBiome.b +
    vec3(0.55, 0.88, 1.0) * vBiome.a;
  grassCol = mix(grassCol, flowerTint, fCircle * 0.68);

  // Steep slopes turn into painted warm ochre / slate cliff rock!
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);
  float rockMask = smoothstep(0.15, 0.34, slope);
  vec3 rockCol = mix(vec3(0.52, 0.42, 0.32), vec3(0.37, 0.32, 0.28), nMid);
  vec3 surface = mix(grassCol, rockCol, rockMask);

  // Winding sunlit dirt / warm stone town avenue with soft mossy edges
  float pathM = clamp(vFeatures.y, 0.0, 1.0) * (1.0 - rockMask * 0.7);
  vec3 pathCol = mix(vec3(0.74, 0.64, 0.48), vec3(0.61, 0.52, 0.39), nTuft * 0.7 + nFine * 0.3);
  surface = mix(surface, pathCol, pathM * 0.84);

  // Organic painted Ghibli river with gentle FBM caustics & frothy bank edge (zero zebra stripes!)
  float riverM = clamp(vFeatures.x, 0.0, 1.0);
  if (riverM > 0.02) {
    float c1 = fbmGrass(wp * 0.42 + vec2(uTime * 0.28, -uTime * 0.19));
    float c2 = fbmGrass(wp * 0.85 - vec2(uTime * 0.18, uTime * 0.32));
    float sparkle = smoothstep(0.62, 0.82, c1 * 0.6 + c2 * 0.4);
    float foam = smoothstep(0.08, 0.38, riverM) * (1.0 - smoothstep(0.38, 0.68, riverM));
    vec3 waterDeep = mix(vec3(0.24, 0.56, 0.68), vec3(0.40, 0.72, 0.82), c1);
    vec3 waterCol = waterDeep + vec3(0.38, 0.44, 0.46) * sparkle * 0.55 + vec3(0.86, 0.94, 0.96) * foam * 0.42;
    surface = mix(surface, waterCol, smoothstep(0.04, 0.45, riverM));
  }

  // Soft painterly directional sunlight (cel-soft Ghibli wrap diffuse!)
  vec3 L = normalize(vec3(0.45, 0.62, -0.64));
  float ndl = dot(N, L) * 0.5 + 0.5;
  float lightWrap = smoothstep(0.12, 0.92, ndl);
  vec3 lit = surface * (uAmbient * 0.52 + uSunColor * (0.48 + lightWrap * 0.46));

  // 3D expanding Sky Light-Call golden shockwave sweeping 45m across the hills!
  if (uPulseAlpha > 0.01) {
    float pd = length(wp - uPulsePos);
    float ring = exp(-pow((pd - uPulseRadius) / 1.85, 2.0));
    float wash = smoothstep(uPulseRadius + 1.5, 0.0, pd) * 0.16;
    lit += vec3(1.0, 0.89, 0.56) * (ring * 0.95 + wash) * uPulseAlpha;
  }

  // Smooth horizon aerial fog blending hills seamlessly into sunlit sky
  float dist = length(vWorldPos - uCamPos);
  float fogAmt = smoothstep(26.0, 92.0, dist);
  vec3 finalCol = mix(lit, uFogColor, clamp(fogAmt * 0.95, 0.0, 0.96));

  gl_FragColor = vec4(finalCol, 1.0);
}
`;

const OPEN_SPRITE_VERT = `
attribute vec2 aCorner;
uniform mat4 uVP;
uniform vec3 uWorldBase;
uniform vec2 uSize;
uniform vec3 uCamRight;
uniform float uFlipX;
uniform float uSway;
uniform float uFlatGround;

varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vec3 pos;
  if (uFlatGround > 0.5) {
    pos = uWorldBase + vec3(aCorner.x * uSize.x, 0.08, (aCorner.y - 0.5) * uSize.y);
    vUv = vec2(aCorner.x + 0.5, aCorner.y);
  } else {
    float swayOffset = uSway * aCorner.y * aCorner.y;
    pos = uWorldBase + uCamRight * (aCorner.x * uSize.x + swayOffset) + vec3(0.0, aCorner.y * uSize.y, 0.0);
    float uvX = uFlipX > 0.5 ? (0.5 - aCorner.x) : (aCorner.x + 0.5);
    vUv = vec2(uvX, 1.0 - aCorner.y);
  }
  vWorldPos = pos;
  gl_Position = uVP * vec4(pos, 1.0);
}
`;

const OPEN_SPRITE_FRAG = `
precision mediump float;
varying vec2 vUv;
varying vec3 vWorldPos;

uniform sampler2D uTex;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform float uIsShadow;
uniform float uIsBeacon;
uniform vec3 uBeaconColor;
uniform float uWarmBoost;
uniform float uOpacity;
uniform float uTime;

void main() {
  if (uIsShadow > 0.5) {
    vec2 c = (vUv - vec2(0.5)) * 2.0;
    float d = dot(c, c);
    if (d > 1.0) discard;
    gl_FragColor = vec4(0.09, 0.08, 0.06, (1.0 - d) * (1.0 - d) * 0.30 * uOpacity);
    return;
  }

  if (uIsBeacon > 0.5) {
    // Sky: Children of the Light towering starlight sanctuary pillar rising into the sky!
    float dx = abs(vUv.x - 0.5) * 2.0;
    float beam = pow(max(0.0, 1.0 - dx), 2.6);
    float vFade = smoothstep(0.0, 0.14, 1.0 - vUv.y) * smoothstep(0.0, 0.65, vUv.y);
    float shimmer = 0.82 + 0.18 * sin(uTime * 3.2 - vUv.y * 12.0);
    vec3 col = mix(uBeaconColor, vec3(1.0, 0.99, 0.94), beam * 0.72);
    float a = beam * vFade * shimmer * 0.76 * uOpacity;
    if (a < 0.015) discard;
    gl_FragColor = vec4(col, a);
    return;
  }

  vec4 tex = texture2D(uTex, vUv);
  if (tex.a < 0.06) discard;

  vec3 col = tex.rgb + vec3(1.0, 0.88, 0.62) * uWarmBoost * 0.34;
  float dist = length(vWorldPos - uCamPos);
  float fogAmt = smoothstep(28.0, 96.0, dist);
  col = mix(col, uFogColor, clamp(fogAmt * 0.88, 0.0, 0.92));

  // Smooth distance fade-in at outer horizon so trees & villages never pop harshly
  float distAlpha = smoothstep(106.0, 82.0, dist);
  gl_FragColor = vec4(col, tex.a * uOpacity * distAlpha);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) || 'OpenWorld shader compile error');
  }
  return s;
}

function linkProgram(gl: WebGLRenderingContext, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram()!;
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p) || 'OpenWorld program link error');
  }
  return p;
}

export class InfiniteSkyWorldRenderer {
  private gl: WebGLRenderingContext | null = null;
  private skyProg: WebGLProgram | null = null;
  private terrainProg: WebGLProgram | null = null;
  private spriteProg: WebGLProgram | null = null;

  private skyVbo: WebGLBuffer | null = null;
  private terrainVbo: WebGLBuffer | null = null;
  private terrainIbo: WebGLBuffer | null = null;
  private terrainIdxCount = 0;
  private spriteVbo: WebGLBuffer | null = null;
  private dummyTex: WebGLTexture | null = null;

  private spriteTexCache = new Map<string, { tex: WebGLTexture; aspect: number }>();
  private lastGridKey = '';
  private vertScratch = new Float32Array(GRID_N * GRID_N * 12); // pos3 + norm3 + biome4 + feat2

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      depth: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) return;
    this.gl = gl;

    this.skyProg = linkProgram(gl, OPEN_SKY_VERT, OPEN_SKY_FRAG);
    this.terrainProg = linkProgram(gl, OPEN_TERRAIN_VERT, OPEN_TERRAIN_FRAG);
    this.spriteProg = linkProgram(gl, OPEN_SPRITE_VERT, OPEN_SPRITE_FRAG);

    this.skyVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    this.spriteVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteVbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-0.5, 0, 0.5, 0, -0.5, 1, -0.5, 1, 0.5, 0, 0.5, 1]),
      gl.STATIC_DRAW
    );

    this.dummyTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.dummyTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 255, 255])
    );

    // Build static index buffer for GRID_N x GRID_N terrain grid
    const indices: number[] = [];
    for (let z = 0; z < GRID_N - 1; z++) {
      for (let x = 0; x < GRID_N - 1; x++) {
        const a = z * GRID_N + x;
        const b = a + 1;
        const c = a + GRID_N;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    this.terrainVbo = gl.createBuffer();
    this.terrainIbo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.terrainIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    this.terrainIdxCount = indices.length;
  }

  public ensureSpriteTexture(url: string, img: HTMLImageElement, pixelated: boolean) {
    const gl = this.gl;
    if (!gl || !img.complete || img.naturalWidth === 0) return null;
    const existing = this.spriteTexCache.get(url);
    if (existing) return existing;

    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = pixelated ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const entry = { tex, aspect: img.naturalHeight / img.naturalWidth };
    this.spriteTexCache.set(url, entry);
    return entry;
  }

  private updateTerrainWindow(
    centerX: number,
    centerZ: number,
    originBiome: BiomeId,
    worldSeed: number
  ) {
    const gl = this.gl;
    if (!gl || !this.terrainVbo) return;

    const snapX = Math.floor(centerX / CELL_SIZE) * CELL_SIZE;
    const snapZ = Math.floor(centerZ / CELL_SIZE) * CELL_SIZE;
    const key = `${snapX}_${snapZ}_${originBiome}_${worldSeed}`;
    if (key === this.lastGridKey) return;
    this.lastGridKey = key;

    const half = ((GRID_N - 1) * CELL_SIZE) * 0.5;
    const startX = snapX - half;
    const startZ = snapZ - half;

    // Sample height grid once for fast central-difference normals
    const heights = new Float32Array(GRID_N * GRID_N);
    for (let gz = 0; gz < GRID_N; gz++) {
      const wz = startZ + gz * CELL_SIZE;
      for (let gx = 0; gx < GRID_N; gx++) {
        const wx = startX + gx * CELL_SIZE;
        heights[gz * GRID_N + gx] = sampleOpenWorldHeight(wx, wz, worldSeed);
      }
    }

    const verts = this.vertScratch;
    let ptr = 0;
    for (let gz = 0; gz < GRID_N; gz++) {
      const wz = startZ + gz * CELL_SIZE;
      const zm = Math.max(0, gz - 1);
      const zp = Math.min(GRID_N - 1, gz + 1);
      for (let gx = 0; gx < GRID_N; gx++) {
        const wx = startX + gx * CELL_SIZE;
        const xm = Math.max(0, gx - 1);
        const xp = Math.min(GRID_N - 1, gx + 1);
        const h = heights[gz * GRID_N + gx];
        const hL = heights[gz * GRID_N + xm];
        const hR = heights[gz * GRID_N + xp];
        const hD = heights[zm * GRID_N + gx];
        const hU = heights[zp * GRID_N + gx];

        const nx = (hL - hR) / (2 * CELL_SIZE);
        const nz = (hD - hU) / (2 * CELL_SIZE);
        const ny = 1.0;
        const nLen = Math.hypot(nx, ny, nz) || 1;

        const bw = sampleBiomeWeights(wx, wz, originBiome, worldSeed);
        const river = sampleRiverMask(wx, wz, worldSeed);
        const path = samplePathMask(wx, wz, worldSeed);

        verts[ptr++] = wx;
        verts[ptr++] = h;
        verts[ptr++] = wz;
        verts[ptr++] = nx / nLen;
        verts[ptr++] = ny / nLen;
        verts[ptr++] = nz / nLen;
        verts[ptr++] = bw.autumn;
        verts[ptr++] = bw.ghibli;
        verts[ptr++] = bw.pixel;
        verts[ptr++] = bw.cyber;
        verts[ptr++] = river;
        verts[ptr++] = path;
      }
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainVbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
  }

  public render(params: {
    camera: OpenWorldCamera;
    sky: SkyPalette;
    originBiome: BiomeId;
    worldSeed: number;
    timeSec: number;
    windEnabled: boolean;
    windStrength: number;
    props: StreamedProp[];
    customInstances?: {
      instances: PlacedInstance[];
      spriteDefs: SpriteDefinition[];
      stylePack: StylePack;
    };
    imgCache: Map<string, HTMLImageElement>;
    pulse: OpenWorldPulse | null;
    thirdPersonTraveler?: {
      wx: number;
      wy: number;
      wz: number;
      gliding: boolean;
      img: HTMLImageElement | null;
    } | null;
  }): Float32Array | null {
    const gl = this.gl;
    if (!gl || !this.skyProg || !this.terrainProg || !this.spriteProg) return null;

    const w = gl.canvas.width;
    const h = gl.canvas.height;
    const aspect = w / Math.max(1, h);
    gl.viewport(0, 0, w, h);
    gl.clearColor(params.sky.fog[0], params.sky.fog[1], params.sky.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const { eye, yaw, pitch, fovDeg } = params.camera;
    this.updateTerrainWindow(eye[0], eye[2], params.originBiome, params.worldSeed);

    const lookDir: [number, number, number] = [
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    ];
    const center: [number, number, number] = [
      eye[0] + lookDir[0],
      eye[1] + lookDir[1],
      eye[2] + lookDir[2],
    ];
    const proj = mat4Perspective((fovDeg * Math.PI) / 180, aspect, 0.15, 220.0);
    const view = mat4LookAt(eye, center, [0, 1, 0]);
    const vp = mat4Mul(proj, view);

    // 1) Sky Dome + Sun + Floating Horizon Cloud-Isles
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    const aSkyPos = gl.getAttribLocation(this.skyProg, 'aPos');
    gl.enableVertexAttribArray(aSkyPos);
    gl.vertexAttribPointer(aSkyPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, 'uZenith'), params.sky.zenith);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, 'uHorizon'), params.sky.horizon);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, 'uSunColor'), params.sky.sunColor);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uSunElev'), params.sky.sunElev);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uYaw'), yaw);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uPitch'), pitch);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uTime'), params.timeSec);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uAspect'), aspect);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2) Infinite Painterly Rolling 3D Terrain
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(this.terrainProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainVbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.terrainIbo);

    const stride = 12 * 4;
    const aPos = gl.getAttribLocation(this.terrainProg, 'aPos');
    const aNormal = gl.getAttribLocation(this.terrainProg, 'aNormal');
    const aBiome = gl.getAttribLocation(this.terrainProg, 'aBiome');
    const aFeatures = gl.getAttribLocation(this.terrainProg, 'aFeatures');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(aNormal);
    gl.vertexAttribPointer(aNormal, 3, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(aBiome);
    gl.vertexAttribPointer(aBiome, 4, gl.FLOAT, false, stride, 6 * 4);
    gl.enableVertexAttribArray(aFeatures);
    gl.vertexAttribPointer(aFeatures, 2, gl.FLOAT, false, stride, 10 * 4);

    gl.uniformMatrix4fv(gl.getUniformLocation(this.terrainProg, 'uVP'), false, vp);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, 'uCamPos'), eye);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, 'uFogColor'), params.sky.fog);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, 'uSunColor'), params.sky.sunColor);
    gl.uniform3fv(gl.getUniformLocation(this.terrainProg, 'uAmbient'), params.sky.ambient);
    gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uTime'), params.timeSec);

    if (params.pulse) {
      gl.uniform2f(gl.getUniformLocation(this.terrainProg, 'uPulsePos'), params.pulse.wx, params.pulse.wz);
      gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uPulseRadius'), params.pulse.radius);
      gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uPulseAlpha'), params.pulse.alpha);
    } else {
      gl.uniform2f(gl.getUniformLocation(this.terrainProg, 'uPulsePos'), 0, 0);
      gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uPulseRadius'), 0);
      gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uPulseAlpha'), 0);
    }
    gl.drawElements(gl.TRIANGLES, this.terrainIdxCount, gl.UNSIGNED_SHORT, 0);

    // 3) Frustum-culled & Back-to-Front Sorted HD-2D Sprites + Sky-Beacons + Over-Shoulder Traveler
    const camRight: [number, number, number] = [Math.cos(yaw), 0, Math.sin(yaw)];
    const fwdX = Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);

    interface DrawItem {
      wx: number;
      wy: number;
      wz: number;
      w: number;
      h: number;
      distSq: number;
      tex: WebGLTexture;
      flipX: boolean;
      sway: number;
      isBeacon: boolean;
      beaconColor: [number, number, number];
      warmBoost: number;
      shadowW: number;
      opacity: number;
    }

    const drawList: DrawItem[] = [];

    for (const p of params.props) {
      const dx = p.wx - eye[0];
      const dz = p.wz - eye[2];
      const distSq = dx * dx + dz * dz;
      if (distSq > VIEW_RADIUS * VIEW_RADIUS) continue;
      // Gentle behind-camera cull (keep small margin for wide FOV & large windmills)
      const dotFwd = dx * fwdX + dz * fwdZ;
      if (dotFwd < -12) continue;

      let tex: WebGLTexture | null = this.dummyTex;
      if (!p.isBeacon) {
        const img = params.imgCache.get(p.url);
        if (!img) continue;
        const entry = this.ensureSpriteTexture(p.url, img, p.pixelated);
        if (!entry) continue;
        tex = entry.tex;
      }
      if (!tex) continue;

      const dist = Math.sqrt(distSq);
      const nearFade = p.isBeacon ? 1 : Math.min(1, Math.max(0.12, (dist - 1.1) / 1.4));
      let warmBoost = 0;
      if (p.isWarm) {
        warmBoost += Math.max(0, 1 - dist / 16) * 0.55;
        if (params.pulse) {
          const pd = Math.hypot(p.wx - params.pulse.wx, p.wz - params.pulse.wz);
          warmBoost += Math.exp(-Math.pow((pd - params.pulse.radius) / 3.8, 2)) * params.pulse.alpha * 1.4;
        }
      }

      const sway =
        params.windEnabled && p.windWeight > 0
          ? Math.sin(params.timeSec * 2.0 + p.wx * 0.35 + p.wz * 0.41) * 0.24 * p.windWeight * params.windStrength
          : 0;

      drawList.push({
        wx: p.wx,
        wy: p.wy - 0.14,
        wz: p.wz,
        w: p.w,
        h: p.h,
        distSq,
        tex,
        flipX: p.flipX,
        sway,
        isBeacon: Boolean(p.isBeacon),
        beaconColor: p.beaconColor || [1, 0.9, 0.65],
        warmBoost,
        shadowW: p.shadowW,
        opacity: nearFade,
      });
    }

    // Over-Shoulder Sky-Child Traveler
    if (params.thirdPersonTraveler && params.thirdPersonTraveler.img) {
      const tr = params.thirdPersonTraveler;
      const trImg = tr.img;
      const entry = trImg ? this.ensureSpriteTexture('/assets/shared/sky_traveler.png', trImg, false) : null;
      if (entry) {
        const h3d = 1.95;
        const w3d = h3d / entry.aspect;
        const dx = tr.wx - eye[0];
        const dz = tr.wz - eye[2];
        drawList.push({
          wx: tr.wx,
          wy: tr.wy,
          wz: tr.wz,
          w: w3d,
          h: h3d,
          distSq: dx * dx + dz * dz,
          tex: entry.tex,
          flipX: false,
          sway: tr.gliding ? Math.sin(params.timeSec * 8) * 0.14 : 0,
          isBeacon: false,
          beaconColor: [1, 1, 1],
          warmBoost: tr.gliding ? 1.15 : 0.42,
          shadowW: tr.gliding ? 0 : 1.15,
          opacity: 1,
        });
      }
    }

    drawList.sort((a, b) => b.distSq - a.distSq);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.spriteProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteVbo);
    const aCorner = gl.getAttribLocation(this.spriteProg, 'aCorner');
    gl.enableVertexAttribArray(aCorner);
    gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, 0, 0);

    const uVP = gl.getUniformLocation(this.spriteProg, 'uVP');
    const uWorldBase = gl.getUniformLocation(this.spriteProg, 'uWorldBase');
    const uSize = gl.getUniformLocation(this.spriteProg, 'uSize');
    const uCamRight = gl.getUniformLocation(this.spriteProg, 'uCamRight');
    const uFlipX = gl.getUniformLocation(this.spriteProg, 'uFlipX');
    const uSway = gl.getUniformLocation(this.spriteProg, 'uSway');
    const uFlatGround = gl.getUniformLocation(this.spriteProg, 'uFlatGround');
    const uTex = gl.getUniformLocation(this.spriteProg, 'uTex');
    const uCamPos = gl.getUniformLocation(this.spriteProg, 'uCamPos');
    const uFogColor = gl.getUniformLocation(this.spriteProg, 'uFogColor');
    const uIsShadow = gl.getUniformLocation(this.spriteProg, 'uIsShadow');
    const uIsBeacon = gl.getUniformLocation(this.spriteProg, 'uIsBeacon');
    const uBeaconColor = gl.getUniformLocation(this.spriteProg, 'uBeaconColor');
    const uWarmBoost = gl.getUniformLocation(this.spriteProg, 'uWarmBoost');
    const uOpacity = gl.getUniformLocation(this.spriteProg, 'uOpacity');
    const uTime = gl.getUniformLocation(this.spriteProg, 'uTime');

    gl.uniformMatrix4fv(uVP, false, vp);
    gl.uniform3fv(uCamRight, camRight);
    gl.uniform3fv(uCamPos, eye);
    gl.uniform3fv(uFogColor, params.sky.fog);
    gl.uniform1f(uTime, params.timeSec);
    gl.uniform1i(uTex, 0);

    // 3a) Soft ground shadows
    gl.uniform1f(uFlatGround, 1);
    gl.uniform1f(uIsShadow, 1);
    gl.uniform1f(uIsBeacon, 0);
    for (const d of drawList) {
      if (d.shadowW <= 0) continue;
      gl.uniform3f(uWorldBase, d.wx, d.wy + 0.14, d.wz);
      gl.uniform2f(uSize, d.shadowW, d.shadowW * 0.58);
      gl.uniform1f(uOpacity, d.opacity);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 3b) Upright HD-2D Sprites & Glowing Sky-Beacons
    gl.uniform1f(uFlatGround, 0);
    gl.uniform1f(uIsShadow, 0);
    for (const d of drawList) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, d.tex);
      gl.uniform3f(uWorldBase, d.wx, d.wy, d.wz);
      gl.uniform2f(uSize, d.w, d.h);
      gl.uniform1f(uFlipX, d.flipX ? 1 : 0);
      gl.uniform1f(uSway, d.sway);
      gl.uniform1f(uIsBeacon, d.isBeacon ? 1 : 0);
      gl.uniform3fv(uBeaconColor, d.beaconColor);
      gl.uniform1f(uWarmBoost, d.warmBoost);
      gl.uniform1f(uOpacity, d.opacity);
      if (d.isBeacon) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      } else {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(true);
    return vp;
  }

  public dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (this.dummyTex) gl.deleteTexture(this.dummyTex);
    this.spriteTexCache.forEach((v) => gl.deleteTexture(v.tex));
    this.spriteTexCache.clear();
  }
}

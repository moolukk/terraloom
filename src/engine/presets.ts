import type {
  LightingState,
  PlacedInstance,
  SpriteDefinition,
  StylePack,
  TimePreset,
} from '../types/world';

export const CORE_SPRITE_DEFS: SpriteDefinition[] = [
  {
    kind: 'cottage',
    label: '山谷木屋',
    labelEn: 'Valley Cottage',
    category: 'architecture',
    defaultWidthRatio: 0.145,
    footPivot: { x: 0.5, y: 0.87 },
    windWeight: 0,
    smokeOffset: { x: 0.58, y: 0.16 },
    glowOffset: { x: 0.42, y: 0.62, color: '#FFB85C', radius: 52 },
  },
  {
    kind: 'windmill',
    label: '田园风车',
    labelEn: 'Windmill Tower',
    category: 'architecture',
    defaultWidthRatio: 0.135,
    footPivot: { x: 0.5, y: 0.91 },
    windWeight: 0.08,
    glowOffset: { x: 0.46, y: 0.68, color: '#FFC36B', radius: 46 },
  },
  {
    kind: 'bridge',
    label: '溪流拱桥',
    labelEn: 'Creek Bridge',
    category: 'props',
    defaultWidthRatio: 0.125,
    footPivot: { x: 0.5, y: 0.72 },
    windWeight: 0,
    zBias: -0.025,
  },
  {
    kind: 'tree_primary',
    label: '主景大树',
    labelEn: 'Hero Tree',
    category: 'foliage',
    defaultWidthRatio: 0.115,
    footPivot: { x: 0.5, y: 0.92 },
    windWeight: 0.95,
  },
  {
    kind: 'tree_secondary',
    label: '高挑林木',
    labelEn: 'Tall Tree',
    category: 'foliage',
    defaultWidthRatio: 0.095,
    footPivot: { x: 0.5, y: 0.93 },
    windWeight: 1.0,
  },
  {
    kind: 'rock_flower',
    label: '苔石花丛',
    labelEn: 'Mossy Rocks',
    category: 'props',
    defaultWidthRatio: 0.082,
    footPivot: { x: 0.5, y: 0.84 },
    windWeight: 0.18,
  },
  {
    kind: 'lantern',
    label: '路灯路标',
    labelEn: 'Lantern Post',
    category: 'props',
    defaultWidthRatio: 0.064,
    footPivot: { x: 0.5, y: 0.91 },
    windWeight: 0.22,
    glowOffset: {
      x: 0.46,
      y: 0.34,
      color: '#FFD07A',
      radius: 68,
      emitPointLight: { intensity: 0.95, radius: 0.24, z: 0.14 },
    },
  },
];

export const BUILTIN_STYLE_PACKS: StylePack[] = [
  {
    id: 'autumn',
    name: '暖秋微缩岛',
    nameEn: 'Autumn Valley',
    tagline: '暖阳手绘 · 枫叶溪谷',
    accent: '#D96B27',
    accentSoft: '#FFF1E6',
    particleType: 'leaves',
    cutoutSky: true,
    terrainUrl: '/assets/autumn/terrain.jpg',
    normalUrl: '/assets/shared/terrain_normal.png',
    depthUrl: '/assets/shared/terrain_depth.png',
    sprites: {
      cottage: '/assets/autumn/cottage.png',
      windmill: '/assets/autumn/windmill.png',
      bridge: '/assets/autumn/bridge.png',
      lantern: '/assets/autumn/lantern.png',
      tree_primary: '/assets/autumn/tree_primary.png',
      tree_secondary: '/assets/autumn/tree_secondary.png',
      rock_flower: '/assets/autumn/rock_flower.png',
    },
  },
  {
    id: 'cyber',
    name: '赛博雨夜巷',
    nameEn: 'Neon Rain Alley',
    tagline: '次世代霓虹 · 雨夜街区',
    accent: '#22D3EE',
    accentSoft: '#ECFEFF',
    particleType: 'rain',
    cutoutSky: true,
    terrainUrl: '/assets/cyber/terrain.jpg',
    normalUrl: '/assets/cyber/terrain_normal.png',
    depthUrl: '/assets/cyber/terrain_depth.png',
    sprites: {
      ramen: '/assets/cyber/ramen.png',
      tower: '/assets/cyber/tower.png',
      car: '/assets/cyber/car.png',
      vending: '/assets/cyber/vending.png',
      billboard: '/assets/cyber/billboard.png',
      lamp: '/assets/cyber/lamp.png',
    },
  },
  {
    id: 'loft',
    name: '实景原木客厅',
    nameEn: 'Real Interior Studio',
    tagline: '真实家装 · 家具分层摆拍',
    accent: '#EAB308',
    accentSoft: '#FEFCE8',
    particleType: 'dust',
    cutoutSky: false,
    terrainUrl: '/assets/loft/terrain.jpg',
    normalUrl: '/assets/loft/terrain_normal.png',
    depthUrl: '/assets/loft/terrain_depth.png',
    sprites: {
      sofa: '/assets/loft/sofa.png',
      table: '/assets/loft/table.png',
      chair: '/assets/loft/chair.png',
      lamp: '/assets/loft/lamp.png',
      plant: '/assets/loft/plant.png',
    },
  },
  {
    id: 'pixel',
    name: '16-bit 像素镇',
    nameEn: '16-bit Pixel',
    tagline: '复古像素 · 清晰色块',
    accent: '#2B8A6E',
    accentSoft: '#E6F7F1',
    particleType: 'fireflies',
    pixelated: true,
    terrainUrl: '/assets/pixel/terrain.jpg',
    normalUrl: '/assets/shared/terrain_normal.png',
    depthUrl: '/assets/shared/terrain_depth.png',
    sprites: {
      cottage: '/assets/pixel/cottage.png',
      windmill: '/assets/pixel/windmill.png',
      bridge: '/assets/pixel/bridge.png',
      lantern: '/assets/pixel/lantern.png',
      tree_primary: '/assets/pixel/tree_primary.png',
      tree_secondary: '/assets/pixel/tree_secondary.png',
      rock_flower: '/assets/pixel/rock_flower.png',
    },
  },
  {
    id: 'ghibli',
    name: '吉卜力春日',
    nameEn: 'Ghibli Spring',
    tagline: '水彩春风 · 樱花翠谷',
    accent: '#D96889',
    accentSoft: '#FFF0F5',
    particleType: 'sakura',
    terrainUrl: '/assets/ghibli/terrain.jpg',
    normalUrl: '/assets/shared/terrain_normal.png',
    depthUrl: '/assets/shared/terrain_depth.png',
    sprites: {
      cottage: '/assets/ghibli/cottage.png',
      windmill: '/assets/ghibli/windmill.png',
      bridge: '/assets/ghibli/bridge.png',
      lantern: '/assets/ghibli/lantern.png',
      tree_primary: '/assets/ghibli/tree_primary.png',
      tree_secondary: '/assets/ghibli/tree_secondary.png',
      rock_flower: '/assets/ghibli/rock_flower.png',
    },
  },
];

export const DEFAULT_INSTANCES: PlacedInstance[] = [
  // Back hill foliage framing the waterfall
  { id: 'inst_t_hl1', kind: 'tree_primary', x: 0.365, y: 0.255, scale: 0.84, bornAt: 0 },
  { id: 'inst_t_hl2', kind: 'tree_secondary', x: 0.425, y: 0.285, scale: 0.88, bornAt: 0 },
  { id: 'inst_t_hr1', kind: 'tree_secondary', x: 0.655, y: 0.295, scale: 0.9, bornAt: 0 },
  { id: 'inst_t_hr2', kind: 'tree_primary', x: 0.725, y: 0.27, scale: 0.86, flipX: true, bornAt: 0 },
  { id: 'inst_t_hr3', kind: 'tree_secondary', x: 0.79, y: 0.355, scale: 0.82, bornAt: 0 },

  // Left meadow village cluster
  { id: 'inst_t_l1', kind: 'tree_primary', x: 0.19, y: 0.425, scale: 0.96, bornAt: 0 },
  { id: 'inst_r_l1', kind: 'rock_flower', x: 0.34, y: 0.405, scale: 0.82, bornAt: 0 },
  { id: 'inst_c_main', kind: 'cottage', x: 0.285, y: 0.495, scale: 1.02, bornAt: 0 },
  { id: 'inst_t_l2', kind: 'tree_secondary', x: 0.175, y: 0.515, scale: 0.92, flipX: true, bornAt: 0 },
  { id: 'inst_l_1', kind: 'lantern', x: 0.385, y: 0.53, scale: 0.88, bornAt: 0 },

  // Center creek bridge
  { id: 'inst_bridge_1', kind: 'bridge', x: 0.515, y: 0.515, scale: 0.95, bornAt: 0 },

  // Right hillside windmill & second cottage
  { id: 'inst_wind_1', kind: 'windmill', x: 0.735, y: 0.485, scale: 1.04, bornAt: 0 },
  { id: 'inst_t_r1', kind: 'tree_primary', x: 0.835, y: 0.515, scale: 0.92, flipX: true, bornAt: 0 },
  { id: 'inst_l_2', kind: 'lantern', x: 0.675, y: 0.565, scale: 0.86, bornAt: 0 },
  { id: 'inst_c_2', kind: 'cottage', x: 0.605, y: 0.635, scale: 0.94, flipX: true, bornAt: 0 },

  // Foreground pond shore & terrace details
  { id: 'inst_r_p1', kind: 'rock_flower', x: 0.455, y: 0.66, scale: 0.88, bornAt: 0 },
  { id: 'inst_r_p2', kind: 'rock_flower', x: 0.745, y: 0.61, scale: 0.85, flipX: true, bornAt: 0 },
  { id: 'inst_t_f1', kind: 'tree_primary', x: 0.525, y: 0.73, scale: 0.98, bornAt: 0 },
  { id: 'inst_t_f2', kind: 'tree_secondary', x: 0.68, y: 0.705, scale: 0.9, bornAt: 0 },
];

export const TIME_PRESET_CONFIG: Record<
  TimePreset,
  {
    label: string;
    sunAngle: number;
    sunElevation: number;
    sunStrength: number;
    relightStrength: number;
    ambientHex: string;
    sunHex: string;
    skyOverlay: string;
    lightBoost: number;
  }
> = {
  golden: {
    label: '暖金午后',
    sunAngle: 318,
    sunElevation: 36,
    sunStrength: 1.05,
    relightStrength: 0.42,
    ambientHex: '#FCE8D5',
    sunHex: '#FFD59E',
    skyOverlay: 'rgba(255, 200, 120, 0.08)',
    lightBoost: 0.7,
  },
  noon: {
    label: '晴朗正午',
    sunAngle: 245,
    sunElevation: 68,
    sunStrength: 1.15,
    relightStrength: 0.28,
    ambientHex: '#FFFFFF',
    sunHex: '#FFFDF4',
    skyOverlay: 'rgba(255, 255, 255, 0.0)',
    lightBoost: 0.35,
  },
  sunset: {
    label: '橘红黄昏',
    sunAngle: 20,
    sunElevation: 18,
    sunStrength: 1.25,
    relightStrength: 0.68,
    ambientHex: '#8E6288',
    sunHex: '#FF7F4D',
    skyOverlay: 'rgba(235, 95, 65, 0.16)',
    lightBoost: 1.15,
  },
  night: {
    label: '星月夜灯',
    sunAngle: 145,
    sunElevation: 42,
    sunStrength: 0.42,
    relightStrength: 0.88,
    ambientHex: '#28365A',
    sunHex: '#7DA8FF',
    skyOverlay: 'rgba(18, 28, 62, 0.44)',
    lightBoost: 1.65,
  },
};

export const DEFAULT_LIGHTING: LightingState = {
  relightStrength: 0.42,
  sunStrength: 1.05,
  sunAngle: 318,
  sunElevation: 36,
  depthParallax: 0.35,
  timePreset: 'golden',
  lights: [
    {
      id: 'light_hearth',
      name: '木屋暖灯',
      x: 0.33,
      y: 0.51,
      z: 0.16,
      color: '#FFAA4C',
      intensity: 1.1,
      radius: 0.28,
      enabled: true,
    },
    {
      id: 'light_pond',
      name: '溪谷萤光',
      x: 0.54,
      y: 0.58,
      z: 0.18,
      color: '#63D8FF',
      intensity: 0.75,
      radius: 0.26,
      enabled: true,
    },
  ],
};

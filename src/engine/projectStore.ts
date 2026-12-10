import type {
  LightingState,
  PlacedInstance,
  SpriteDefinition,
  StylePack,
  WaterStroke,
} from '../types/world';
import { BUILTIN_STYLE_PACKS, CORE_SPRITE_DEFS, DEFAULT_INSTANCES, DEFAULT_LIGHTING } from './presets';

export interface WorldProject {
  id: string;
  name: string;
  subtitle: string;
  builtin?: boolean;
  updatedAt: number;
  stylePack: StylePack;
  spriteDefs: SpriteDefinition[];
  instances: PlacedInstance[];
  waterStrokes: WaterStroke[];
  lighting: LightingState;
  stageBg: {
    day: string;
    night: string;
  };
}

// Distinct village composition for Ghibli Spring (airy sakura avenue + bridge + sunlit terraced cottages)
const GHIBLI_INSTANCES: PlacedInstance[] = [
  { id: 'gh_t1', kind: 'tree_primary', x: 0.34, y: 0.25, scale: 1.05, bornAt: 0 },
  { id: 'gh_t2', kind: 'tree_primary', x: 0.43, y: 0.29, scale: 0.92, flipX: true, bornAt: 0 },
  { id: 'gh_t3', kind: 'tree_secondary', x: 0.67, y: 0.27, scale: 1.02, bornAt: 0 },
  { id: 'gh_t4', kind: 'tree_primary', x: 0.76, y: 0.33, scale: 0.96, bornAt: 0 },
  { id: 'gh_t5', kind: 'tree_primary', x: 0.16, y: 0.44, scale: 1.08, flipX: true, bornAt: 0 },
  { id: 'gh_c1', kind: 'cottage', x: 0.28, y: 0.48, scale: 1.04, bornAt: 0 },
  { id: 'gh_l1', kind: 'lantern', x: 0.39, y: 0.52, scale: 0.92, bornAt: 0 },
  { id: 'gh_b1', kind: 'bridge', x: 0.515, y: 0.515, scale: 0.98, bornAt: 0 },
  { id: 'gh_w1', kind: 'windmill', x: 0.74, y: 0.47, scale: 1.08, bornAt: 0 },
  { id: 'gh_t6', kind: 'tree_primary', x: 0.84, y: 0.52, scale: 0.96, bornAt: 0 },
  { id: 'gh_r1', kind: 'rock_flower', x: 0.45, y: 0.65, scale: 0.94, bornAt: 0 },
  { id: 'gh_c2', kind: 'cottage', x: 0.62, y: 0.63, scale: 0.94, flipX: true, bornAt: 0 },
  { id: 'gh_t7', kind: 'tree_secondary', x: 0.72, y: 0.69, scale: 0.92, bornAt: 0 },
  { id: 'gh_t8', kind: 'tree_primary', x: 0.52, y: 0.74, scale: 0.96, flipX: true, bornAt: 0 },
  { id: 'gh_l2', kind: 'lantern', x: 0.56, y: 0.58, scale: 0.85, bornAt: 0 },
];

// Distinct village composition for 16-bit Pixel (cozy twilight RPG hamlet with warm lights & dense pines)
const PIXEL_INSTANCES: PlacedInstance[] = [
  { id: 'px_t1', kind: 'tree_secondary', x: 0.35, y: 0.24, scale: 0.98, bornAt: 0 },
  { id: 'px_t2', kind: 'tree_secondary', x: 0.41, y: 0.27, scale: 0.88, bornAt: 0 },
  { id: 'px_t3', kind: 'tree_secondary', x: 0.64, y: 0.28, scale: 1.02, bornAt: 0 },
  { id: 'px_t4', kind: 'tree_primary', x: 0.73, y: 0.29, scale: 0.92, bornAt: 0 },
  { id: 'px_t5', kind: 'tree_secondary', x: 0.17, y: 0.45, scale: 1.04, bornAt: 0 },
  { id: 'px_c1', kind: 'cottage', x: 0.29, y: 0.47, scale: 1.0, bornAt: 0 },
  { id: 'px_c2', kind: 'cottage', x: 0.36, y: 0.55, scale: 0.88, flipX: true, bornAt: 0 },
  { id: 'px_l1', kind: 'lantern', x: 0.43, y: 0.54, scale: 0.95, bornAt: 0 },
  { id: 'px_b1', kind: 'bridge', x: 0.515, y: 0.515, scale: 0.95, bornAt: 0 },
  { id: 'px_w1', kind: 'windmill', x: 0.72, y: 0.49, scale: 1.06, bornAt: 0 },
  { id: 'px_l2', kind: 'lantern', x: 0.64, y: 0.56, scale: 0.92, bornAt: 0 },
  { id: 'px_r1', kind: 'rock_flower', x: 0.79, y: 0.57, scale: 0.92, bornAt: 0 },
  { id: 'px_t6', kind: 'tree_primary', x: 0.58, y: 0.67, scale: 0.98, bornAt: 0 },
  { id: 'px_t7', kind: 'tree_secondary', x: 0.67, y: 0.71, scale: 0.96, bornAt: 0 },
  { id: 'px_r2', kind: 'rock_flower', x: 0.46, y: 0.67, scale: 0.9, bornAt: 0 },
];

// Cyberpunk Rainy Neon Street Sprite Definitions & Curated Scene Layout
const CYBER_SPRITE_DEFS: SpriteDefinition[] = [
  {
    kind: 'tower',
    label: '赛博公寓塔',
    labelEn: 'Neon Tower',
    category: 'architecture',
    defaultWidthRatio: 0.165,
    footPivot: { x: 0.5, y: 0.92 },
    windWeight: 0,
    glowOffset: { x: 0.45, y: 0.62, color: '#F472B6', radius: 64 },
  },
  {
    kind: 'ramen',
    label: '深夜拉面屋',
    labelEn: 'Ramen Stall',
    category: 'architecture',
    defaultWidthRatio: 0.155,
    footPivot: { x: 0.5, y: 0.88 },
    windWeight: 0,
    smokeOffset: { x: 0.44, y: 0.18 },
    glowOffset: { x: 0.52, y: 0.58, color: '#FFB347', radius: 68 },
  },
  {
    kind: 'car',
    label: '悬浮霓虹车',
    labelEn: 'Hover Coupe',
    category: 'props',
    defaultWidthRatio: 0.135,
    footPivot: { x: 0.5, y: 0.82 },
    windWeight: 0,
    glowOffset: { x: 0.42, y: 0.65, color: '#38BDF8', radius: 58 },
  },
  {
    kind: 'billboard',
    label: '全息灯牌',
    labelEn: 'Holo Pylon',
    category: 'props',
    defaultWidthRatio: 0.105,
    footPivot: { x: 0.5, y: 0.92 },
    windWeight: 0.08,
    glowOffset: { x: 0.5, y: 0.32, color: '#22D3EE', radius: 74 },
  },
  {
    kind: 'vending',
    label: '自动贩卖机',
    labelEn: 'Vending Unit',
    category: 'props',
    defaultWidthRatio: 0.095,
    footPivot: { x: 0.5, y: 0.89 },
    windWeight: 0,
    glowOffset: { x: 0.5, y: 0.5, color: '#60A5FA', radius: 54 },
  },
  {
    kind: 'lamp',
    label: '霓虹街灯',
    labelEn: 'Cyber Lamp',
    category: 'props',
    defaultWidthRatio: 0.072,
    footPivot: { x: 0.5, y: 0.92 },
    windWeight: 0.06,
    glowOffset: {
      x: 0.5,
      y: 0.25,
      color: '#FBBF24',
      radius: 66,
      emitPointLight: { intensity: 1.05, radius: 0.24, z: 0.14 },
    },
  },
];

const CYBER_INSTANCES: PlacedInstance[] = [
  { id: 'cy_tower_1', kind: 'tower', x: 0.535, y: 0.315, scale: 0.92, bornAt: 0 },
  { id: 'cy_bill_1', kind: 'billboard', x: 0.395, y: 0.34, scale: 0.84, bornAt: 0 },
  { id: 'cy_ramen_1', kind: 'ramen', x: 0.205, y: 0.455, scale: 1.04, bornAt: 0 },
  { id: 'cy_lamp_1', kind: 'lamp', x: 0.305, y: 0.475, scale: 0.94, bornAt: 0 },
  { id: 'cy_vend_1', kind: 'vending', x: 0.785, y: 0.435, scale: 0.94, bornAt: 0 },
  { id: 'cy_bill_2', kind: 'billboard', x: 0.855, y: 0.465, scale: 0.94, flipX: true, bornAt: 0 },
  { id: 'cy_car_1', kind: 'car', x: 0.475, y: 0.555, scale: 0.98, bornAt: 0 },
  { id: 'cy_lamp_2', kind: 'lamp', x: 0.675, y: 0.52, scale: 0.92, flipX: true, bornAt: 0 },
  { id: 'cy_vend_2', kind: 'vending', x: 0.485, y: 0.695, scale: 0.88, flipX: true, bornAt: 0 },
  { id: 'cy_lamp_3', kind: 'lamp', x: 0.565, y: 0.685, scale: 0.9, bornAt: 0 },
];

// Real Eye-Level Architectural Living Room — Exact 1:1 Pixel-Registered RGBA Furniture Layers
const LOFT_SPRITE_DEFS: SpriteDefinition[] = [
  {
    kind: 'sofa',
    label: '羊羔绒沙发',
    labelEn: 'Boucle Sofa',
    category: 'architecture',
    defaultWidthRatio: 0.407,
    footPivot: { x: 0.5, y: 0.96 },
    windWeight: 0,
    noGenericShadow: true,
  },
  {
    kind: 'sofa_olive',
    label: '橄榄绿沙发',
    labelEn: 'Olive Linen Sofa',
    category: 'architecture',
    defaultWidthRatio: 0.415,
    footPivot: { x: 0.5, y: 0.96 },
    windWeight: 0,
    noGenericShadow: true,
  },
  {
    kind: 'table',
    label: '洞石茶几',
    labelEn: 'Travertine Table',
    category: 'props',
    defaultWidthRatio: 0.2708,
    footPivot: { x: 0.5, y: 0.96 },
    windWeight: 0,
    noGenericShadow: true,
  },
  {
    kind: 'chair',
    label: '中古皮单椅',
    labelEn: 'Leather Chair',
    category: 'props',
    defaultWidthRatio: 0.2232,
    footPivot: { x: 0.5, y: 0.96 },
    windWeight: 0,
    noGenericShadow: true,
  },
  {
    kind: 'lamp',
    label: '黄铜钓鱼灯',
    labelEn: 'Arc Floor Lamp',
    category: 'props',
    defaultWidthRatio: 0.1019,
    footPivot: { x: 0.5, y: 0.96 },
    windWeight: 0,
    noGenericShadow: true,
    glowOffset: {
      x: 0.21,
      y: 0.22,
      color: '#FFB84D',
      radius: 148,
      emitPointLight: { intensity: 1.65, radius: 0.36, z: 0.14 },
    },
  },
  {
    kind: 'lamp_noguchi',
    label: '野口勇纸灯',
    labelEn: 'Akari Paper Lamp',
    category: 'props',
    defaultWidthRatio: 0.068,
    footPivot: { x: 0.5, y: 0.96 },
    windWeight: 0,
    noGenericShadow: true,
    glowOffset: {
      x: 0.5,
      y: 0.36,
      color: '#FFBF66',
      radius: 156,
      emitPointLight: { intensity: 1.55, radius: 0.36, z: 0.14 },
    },
  },
  {
    kind: 'plant',
    label: '橄榄树绿植',
    labelEn: 'Olive Tree',
    category: 'foliage',
    defaultWidthRatio: 0.183,
    footPivot: { x: 0.5, y: 0.96 },
    windWeight: 0.12,
    noGenericShadow: true,
  },
  {
    kind: 'plant_fig',
    label: '琴叶榕盆栽',
    labelEn: 'Fiddle-Leaf Fig',
    category: 'foliage',
    defaultWidthRatio: 0.175,
    footPivot: { x: 0.5, y: 0.96 },
    windWeight: 0.1,
    noGenericShadow: true,
  },
];

// Exact 1:1 sub-pixel reconstruction of the master Architectural Digest living room photograph!
const LOFT_INSTANCES: PlacedInstance[] = [
  { id: 'lf_lamp_1', kind: 'lamp', x: 0.6968, y: 0.7083, scale: 1.0, bornAt: 0 },
  { id: 'lf_plant_1', kind: 'plant', x: 0.2463, y: 0.7121, scale: 1.0, bornAt: 0 },
  { id: 'lf_sofa_1', kind: 'sofa', x: 0.4996, y: 0.7461, scale: 1.0, bornAt: 0 },
  { id: 'lf_table_1', kind: 'table', x: 0.5, y: 0.8537, scale: 1.0, bornAt: 0 },
  { id: 'lf_chair_1', kind: 'chair', x: 0.8445, y: 0.8795, scale: 1.0, bornAt: 0 },
];

export function createBuiltinProjects(packs: StylePack[] = BUILTIN_STYLE_PACKS): WorldProject[] {
  return packs.map((pack) => {
    if (pack.id === 'loft') {
      return {
        id: 'proj_loft',
        name: '实景原木客厅',
        subtitle: '真实家装 · 家具分层摆拍',
        builtin: true,
        updatedAt: Date.now(),
        stylePack: { ...pack, cutoutSky: false },
        spriteDefs: LOFT_SPRITE_DEFS,
        instances: LOFT_INSTANCES,
        waterStrokes: [],
        lighting: {
          ...DEFAULT_LIGHTING,
          timePreset: 'golden',
          relightStrength: 0.22,
          sunStrength: 1.05,
          sunAngle: 325,
          sunElevation: 36,
          depthParallax: 0.25,
          lights: [],
        },
        stageBg: {
          day: 'radial-gradient(ellipse at 50% 42%, #1B1917 0%, #0C0B0A 100%)',
          night: 'radial-gradient(ellipse at 50% 42%, #11131A 0%, #050608 100%)',
        },
      };
    }

    if (pack.id === 'cyber') {
      return {
        id: 'proj_cyber',
        name: '赛博雨夜巷',
        subtitle: '次世代霓虹 · 雨夜街区',
        builtin: true,
        updatedAt: Date.now(),
        stylePack: { ...pack, cutoutSky: true },
        spriteDefs: CYBER_SPRITE_DEFS,
        instances: CYBER_INSTANCES,
        waterStrokes: [],
        lighting: {
          ...DEFAULT_LIGHTING,
          timePreset: 'night',
          relightStrength: 0.58,
          sunStrength: 0.45,
          sunAngle: 215,
          sunElevation: 48,
          depthParallax: 0.42,
          lights: [
            {
              id: 'cy_l_cyan',
              name: '霓虹青',
              x: 0.27,
              y: 0.46,
              z: 0.16,
              color: '#22D3EE',
              intensity: 1.55,
              radius: 0.32,
              enabled: true,
            },
            {
              id: 'cy_l_pink',
              name: '赛博红',
              x: 0.74,
              y: 0.45,
              z: 0.18,
              color: '#F472B6',
              intensity: 1.55,
              radius: 0.32,
              enabled: true,
            },
            {
              id: 'cy_l_amber',
              name: '拉面暖灯',
              x: 0.48,
              y: 0.56,
              z: 0.15,
              color: '#FBBF24',
              intensity: 1.15,
              radius: 0.28,
              enabled: true,
            },
          ],
        },
        stageBg: {
          day: 'radial-gradient(ellipse at 50% 45%, #171829 0%, #0B0C14 58%, #05060A 100%)',
          night: 'radial-gradient(ellipse at 50% 45%, #141526 0%, #06070B 100%)',
        },
      };
    }

    if (pack.id === 'ghibli') {
      return {
        id: 'proj_ghibli',
        name: '樱风春日谷',
        subtitle: '吉卜力水彩 · 晴空樱花',
        builtin: true,
        updatedAt: Date.now(),
        stylePack: pack,
        spriteDefs: CORE_SPRITE_DEFS,
        instances: GHIBLI_INSTANCES,
        waterStrokes: [],
        lighting: {
          ...DEFAULT_LIGHTING,
          timePreset: 'noon',
          relightStrength: 0.24,
          sunStrength: 1.15,
          sunAngle: 255,
          sunElevation: 62,
          lights: [
            {
              id: 'gh_l_sun',
              name: '林间柔光',
              x: 0.46,
              y: 0.48,
              z: 0.22,
              color: '#FFF2B2',
              intensity: 0.65,
              radius: 0.34,
              enabled: true,
            },
          ],
        },
        stageBg: {
          day: 'radial-gradient(ellipse at 50% 35%, #8ECBF5 0%, #589FD9 52%, #2F669E 100%)',
          night: 'radial-gradient(ellipse at 50% 42%, #1B2748 0%, #0D1324 100%)',
        },
      };
    }

    if (pack.id === 'pixel') {
      return {
        id: 'proj_pixel',
        name: '像素暮光村',
        subtitle: '16-bit 像素 · 萤火黄昏',
        builtin: true,
        updatedAt: Date.now(),
        stylePack: pack,
        spriteDefs: CORE_SPRITE_DEFS,
        instances: PIXEL_INSTANCES,
        waterStrokes: [],
        lighting: {
          ...DEFAULT_LIGHTING,
          timePreset: 'sunset',
          relightStrength: 0.52,
          sunStrength: 1.15,
          sunAngle: 28,
          sunElevation: 24,
          lights: [
            {
              id: 'px_l_1',
              name: '村口暖灯',
              x: 0.41,
              y: 0.53,
              z: 0.15,
              color: '#FFB347',
              intensity: 1.35,
              radius: 0.3,
              enabled: true,
            },
            {
              id: 'px_l_2',
              name: '溪水萤光',
              x: 0.62,
              y: 0.56,
              z: 0.16,
              color: '#5EF2C2',
              intensity: 0.9,
              radius: 0.26,
              enabled: true,
            },
          ],
        },
        stageBg: {
          day: 'radial-gradient(ellipse at 50% 40%, #3E3347 0%, #241D2D 55%, #120F18 100%)',
          night: 'radial-gradient(ellipse at 50% 42%, #1C1A33 0%, #0B0B14 100%)',
        },
      };
    }

    // Autumn Valley or any Agent-registered custom pack from packs.json
    return {
      id: `proj_${pack.id}`,
      name: pack.name,
      subtitle: pack.tagline || '暖秋手绘 · 溪谷微缩',
      builtin: true,
      updatedAt: Date.now(),
      stylePack: pack,
      spriteDefs: CORE_SPRITE_DEFS,
      instances: DEFAULT_INSTANCES,
      waterStrokes: [],
      lighting: DEFAULT_LIGHTING,
      stageBg: {
        day: 'radial-gradient(ellipse at 50% 40%, #382E28 0%, #211B18 55%, #110E0D 100%)',
        night: 'radial-gradient(ellipse at 50% 42%, #192238 0%, #0A0D16 100%)',
      },
    };
  });
}

// Lightweight IndexedDB store for user-created projects
const DB_NAME = 'terraloom_projects_db_v1';
const STORE_NAME = 'projects';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadUserProjects(): Promise<WorldProject[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as WorldProject[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveUserProject(project: WorldProject): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ ...project, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB save skipped:', err);
  }
}

export async function deleteUserProject(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

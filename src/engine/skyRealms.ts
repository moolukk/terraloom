import type { LightingState, PlacedInstance, TimePreset, WaterStroke } from '../types/world';
import { TIME_PRESET_CONFIG } from './presets';

export interface WorldPortal {
  id: string;
  x: number;
  y: number;
  targetProjectId: string;
  labelZh: string;
  labelEn: string;
  color: string;
}

// Connected Sky-Island World Graph — walk into any glowing edge portal to step straight into another world!
export const WORLD_PORTALS: Record<string, WorldPortal[]> = {
  proj_autumn: [
    {
      id: 'pt_aut_to_ghibli',
      x: 0.84,
      y: 0.55,
      targetProjectId: 'proj_ghibli',
      labelZh: '樱风春日谷',
      labelEn: 'Sakura Valley',
      color: '#FFB7D5',
    },
    {
      id: 'pt_aut_to_pixel',
      x: 0.17,
      y: 0.48,
      targetProjectId: 'proj_pixel',
      labelZh: '像素星尘村',
      labelEn: 'Pixel Dusk',
      color: '#6EF3B8',
    },
  ],
  proj_ghibli: [
    {
      id: 'pt_ghi_to_autumn',
      x: 0.17,
      y: 0.50,
      targetProjectId: 'proj_autumn',
      labelZh: '暖秋浮空谷',
      labelEn: 'Autumn Sky',
      color: '#FFB85C',
    },
    {
      id: 'pt_ghi_to_cyber',
      x: 0.84,
      y: 0.54,
      targetProjectId: 'proj_cyber',
      labelZh: '雨夜霓虹岛',
      labelEn: 'Neon Rain',
      color: '#38BDF8',
    },
  ],
  proj_pixel: [
    {
      id: 'pt_pix_to_autumn',
      x: 0.83,
      y: 0.52,
      targetProjectId: 'proj_autumn',
      labelZh: '暖秋浮空谷',
      labelEn: 'Autumn Sky',
      color: '#FFB85C',
    },
    {
      id: 'pt_pix_to_ghibli',
      x: 0.18,
      y: 0.48,
      targetProjectId: 'proj_ghibli',
      labelZh: '樱风春日谷',
      labelEn: 'Sakura Valley',
      color: '#FFB7D5',
    },
  ],
  proj_cyber: [
    {
      id: 'pt_cyb_to_ghibli',
      x: 0.17,
      y: 0.52,
      targetProjectId: 'proj_ghibli',
      labelZh: '樱风春日谷',
      labelEn: 'Sakura Valley',
      color: '#FFB7D5',
    },
    {
      id: 'pt_cyb_to_pixel',
      x: 0.83,
      y: 0.52,
      targetProjectId: 'proj_pixel',
      labelZh: '像素星尘村',
      labelEn: 'Pixel Dusk',
      color: '#6EF3B8',
    },
  ],
};

export interface RealmMood {
  id: string;
  nameZh: string;
  nameEn: string;
  timePreset: TimePreset;
  sunAngle: number;
  relightStrength: number;
  skyBg: string;
}

export const SKY_MOODS: RealmMood[] = [
  {
    id: 'sunlit_cloud',
    nameZh: '晴空云海',
    nameEn: 'Sunlit Clouds',
    timePreset: 'golden',
    sunAngle: 315,
    relightStrength: 0.22,
    skyBg: 'radial-gradient(ellipse at 50% 34%, #FFE8C4 0%, #DFB78D 52%, #8A6D5B 100%)',
  },
  {
    id: 'azure_breeze',
    nameZh: '澄空春风',
    nameEn: 'Azure Breeze',
    timePreset: 'noon',
    sunAngle: 255,
    relightStrength: 0.2,
    skyBg: 'radial-gradient(ellipse at 50% 28%, #BEE6FF 0%, #72B6EB 52%, #3B79B8 100%)',
  },
  {
    id: 'peach_dawn',
    nameZh: '桃霞晨光',
    nameEn: 'Peach Dawn',
    timePreset: 'sunset',
    sunAngle: 28,
    relightStrength: 0.42,
    skyBg: 'radial-gradient(ellipse at 50% 36%, #FFD1B8 0%, #DF8D9E 50%, #5C4B78 100%)',
  },
  {
    id: 'mint_glade',
    nameZh: '翡翠云谷',
    nameEn: 'Emerald Glade',
    timePreset: 'noon',
    sunAngle: 290,
    relightStrength: 0.24,
    skyBg: 'radial-gradient(ellipse at 50% 34%, #D9F7EA 0%, #7AC6B8 52%, #396B78 100%)',
  },
  {
    id: 'starlight_dusk',
    nameZh: '星海微光',
    nameEn: 'Starlight Dusk',
    timePreset: 'night',
    sunAngle: 210,
    relightStrength: 0.56,
    skyBg: 'radial-gradient(ellipse at 50% 34%, #2B3A67 0%, #17203F 56%, #0B1022 100%)',
  },
];

// 0.3s Instant Procedural Space Generator — conjures a brand-new walkable layout, river, and sky mood on the fly!
export function conjureFreshSpace(
  styleId: string,
  availableKinds: string[],
  baseLighting: LightingState
): {
  instances: PlacedInstance[];
  waterStrokes: WaterStroke[];
  lighting: LightingState;
  mood: RealmMood;
} {
  const isCyber = styleId === 'cyber';
  const mood = isCyber
    ? SKY_MOODS[4]
    : SKY_MOODS[Math.floor(Math.random() * 4)]; // Prefer luminous Sky moods for floating islands!

  const now = performance.now();
  const rnd = (min: number, max: number) => min + Math.random() * (max - min);
  const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
  const has = (k: string) => availableKinds.includes(k);

  const instances: PlacedInstance[] = [];
  let seq = 1;
  const push = (kind: string, x: number, y: number, scale: number, flipX?: boolean) => {
    if (!has(kind)) return;
    instances.push({
      id: `cj_${Date.now()}_${seq++}`,
      kind,
      x: Math.min(0.84, Math.max(0.16, x)),
      y: Math.min(0.75, Math.max(0.25, y)),
      scale,
      flipX: flipX ?? Math.random() > 0.5,
      bornAt: now + seq * 32,
    });
  };

  if (isCyber) {
    // Fresh cyberpunk street block layout
    const bld = availableKinds.filter((k) => ['tower', 'ramen', 'billboard'].includes(k));
    const props = availableKinds.filter((k) => ['vending', 'car', 'lamp'].includes(k));
    push('tower', rnd(0.42, 0.58), rnd(0.30, 0.35), rnd(0.88, 1.02));
    push('ramen', rnd(0.22, 0.34), rnd(0.42, 0.52), rnd(0.95, 1.08));
    push('ramen', rnd(0.66, 0.78), rnd(0.44, 0.54), rnd(0.92, 1.04));
    for (let i = 0; i < 3; i++) {
      push(pick(bld.length ? bld : availableKinds), rnd(0.22, 0.8), rnd(0.32, 0.64), rnd(0.82, 0.98));
    }
    for (let i = 0; i < 6; i++) {
      push(pick(props.length ? props : availableKinds), rnd(0.24, 0.76), rnd(0.44, 0.70), rnd(0.86, 1.0));
    }
  } else {
    // 4 poetic island layout archetypes: Hilltop Village, Blossom Shrine, Twin-Bridge Sanctuary, Windmill Meadow
    const archetype = Math.floor(Math.random() * 4);
    if (archetype === 0) {
      // Hilltop Windmill & Twin Cottages
      push('windmill', rnd(0.64, 0.75), rnd(0.36, 0.44), rnd(0.96, 1.08));
      push('cottage', rnd(0.26, 0.35), rnd(0.46, 0.54), rnd(0.96, 1.06));
      push('cottage', rnd(0.55, 0.64), rnd(0.60, 0.66), rnd(0.88, 0.98));
      push('bridge', rnd(0.47, 0.54), rnd(0.51, 0.55), 0.96, false);
    } else if (archetype === 1) {
      // Sanctuary Ring of Lanterns & Grand Trees
      push('cottage', rnd(0.45, 0.55), rnd(0.38, 0.45), rnd(1.04, 1.12));
      push('windmill', rnd(0.24, 0.32), rnd(0.42, 0.50), rnd(0.92, 1.02));
      push('bridge', rnd(0.50, 0.58), rnd(0.57, 0.63), 0.98, false);
      push('lantern', 0.36, 0.56, 0.92);
      push('lantern', 0.64, 0.54, 0.92);
    } else if (archetype === 2) {
      // Twin-Bridge Creek Hamlet
      push('bridge', 0.44, 0.46, 0.92, false);
      push('bridge', 0.56, 0.60, 0.95, false);
      push('cottage', 0.28, 0.42, 0.98);
      push('cottage', 0.70, 0.54, 0.98);
      push('windmill', 0.60, 0.33, 0.94);
    } else {
      // Peaceful Meadow Overlook
      push('windmill', 0.48, 0.32, 1.02);
      push('cottage', 0.31, 0.55, 1.0);
      push('cottage', 0.68, 0.47, 0.96);
      push('lantern', 0.46, 0.58, 0.94);
      push('lantern', 0.60, 0.63, 0.9);
    }

    // Lush framing foliage & blooming flowers around the island perimeter
    const trees = ['tree_primary', 'tree_secondary'].filter(has);
    const treeSlots: Array<[number, number]> = [
      [rnd(0.32, 0.40), rnd(0.25, 0.31)],
      [rnd(0.60, 0.72), rnd(0.26, 0.32)],
      [rnd(0.18, 0.25), rnd(0.40, 0.48)],
      [rnd(0.76, 0.84), rnd(0.42, 0.50)],
      [rnd(0.22, 0.32), rnd(0.62, 0.68)],
      [rnd(0.66, 0.78), rnd(0.64, 0.71)],
      [rnd(0.45, 0.56), rnd(0.70, 0.75)],
    ];
    treeSlots.forEach(([tx, ty]) => {
      if (trees.length) push(pick(trees), tx, ty, rnd(0.84, 1.04));
    });
    for (let i = 0; i < 4; i++) {
      push('rock_flower', rnd(0.26, 0.74), rnd(0.36, 0.70), rnd(0.8, 0.95));
    }
    push('lantern', rnd(0.34, 0.44), rnd(0.48, 0.58), 0.9);
    push('lantern', rnd(0.58, 0.68), rnd(0.50, 0.60), 0.9);
  }

  // Optional fresh carved spring stream on non-cyber islands
  const waterStrokes: WaterStroke[] = [];
  if (!isCyber && Math.random() > 0.35) {
    const dir = Math.random() > 0.5 ? 1 : -1;
    const pts = [];
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      pts.push({
        x: 0.32 + t * 0.36 * (dir > 0 ? 1 : -1) + (dir < 0 ? 0.36 : 0) + Math.sin(t * Math.PI * 1.4) * 0.04,
        y: 0.42 + t * 0.24 + Math.cos(t * Math.PI) * 0.03,
      });
    }
    waterStrokes.push({
      id: `cj_water_${Date.now()}`,
      points: pts,
      radius: 26,
    });
  }

  const presetCfg = TIME_PRESET_CONFIG[mood.timePreset];
  const lighting: LightingState = {
    ...baseLighting,
    timePreset: mood.timePreset,
    sunAngle: mood.sunAngle,
    sunElevation: presetCfg.sunElevation,
    sunStrength: presetCfg.sunStrength,
    relightStrength: mood.relightStrength,
  };

  return { instances, waterStrokes, lighting, mood };
}

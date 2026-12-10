export type BuiltinStyleId = 'autumn' | 'pixel' | 'ghibli';
export type StyleId = BuiltinStyleId | string;

export type BuiltinAssetKind =
  | 'cottage'
  | 'windmill'
  | 'bridge'
  | 'lantern'
  | 'tree_primary'
  | 'tree_secondary'
  | 'rock_flower';

export type AssetKind = BuiltinAssetKind | string;

export type LayerCategory = 'architecture' | 'foliage' | 'props';

export type ViewMode = 'color' | 'mesh3d' | 'exploded' | 'depth' | 'normals';

export type ToolMode = 'select' | 'place' | 'play' | 'balls' | 'water' | 'torch' | 'light';

export type TimePreset = 'golden' | 'noon' | 'sunset' | 'night';

export type CanvasBackdrop = 'paper' | 'checker' | 'dark' | 'green';

export interface SpriteDefinition {
  kind: AssetKind;
  label: string;
  labelEn: string;
  category: LayerCategory;
  /** Default rendered width as fraction of stage width (e.g. 0.14 = 14%) */
  defaultWidthRatio: number;
  /** Normalized anchor inside the trimmed PNG (0..1). Foot pivot sits near bottom center. */
  footPivot: { x: number; y: number };
  /** 0 = rigid stone/building, 1 = full breezy canopy sway */
  windWeight: number;
  /** Subtle ambient chimney smoke emitter point (normalized inside sprite) */
  smokeOffset?: { x: number; y: number };
  /** Soft warm glow emitter & optional real-time WebGL point light bound to this sprite */
  glowOffset?: {
    x: number;
    y: number;
    color: string;
    radius: number;
    emitPointLight?: {
      intensity: number;
      radius: number;
      z?: number;
    };
  };
  /** Extra Y-sort bias (e.g. bridge slightly underneath walkers) */
  zBias?: number;
  /** Skip generic oval drop-shadow for photorealistic extracted furniture layers */
  noGenericShadow?: boolean;
  /** Custom user-generated sprite data URL */
  customUrl?: string;
}

export interface PlacedInstance {
  id: string;
  kind: AssetKind;
  /** Normalized stage coordinates (0..1) of the sprite's footPivot */
  x: number;
  y: number;
  scale: number;
  flipX?: boolean;
  /** Timestamp for spring pop-in animation */
  bornAt: number;
  /** Optional override for custom AI-generated standalone sprites */
  customUrl?: string;
  customLabel?: string;
}

export interface WaterPoint {
  x: number;
  y: number;
}

export interface WaterStroke {
  id: string;
  points: WaterPoint[];
  radius: number;
}

export interface PointLight {
  id: string;
  name: string;
  /** Normalized 0..1 position over canvas */
  x: number;
  y: number;
  /** Height above terrain (0.05..0.5) */
  z: number;
  color: string;
  intensity: number;
  radius: number;
  enabled: boolean;
}

export interface LightingState {
  relightStrength: number; // 0..1
  sunStrength: number; // 0..1.5
  sunAngle: number; // degrees 0..360
  sunElevation: number; // degrees 10..85
  depthParallax: number; // 0..1
  timePreset: TimePreset;
  lights: PointLight[];
}

export interface LayerVisibility {
  terrain: boolean;
  water: boolean;
  architecture: boolean;
  foliage: boolean;
  props: boolean;
  atmosphere: boolean;
}

export interface DebugOverlays {
  showBBox: boolean;
  showPivots: boolean;
  showGrid: boolean;
  showLightGizmos: boolean;
}

export interface SpriteMeta {
  w: number;
  h: number;
  alphaZeroPct: number;
}

export interface StylePack {
  id: StyleId;
  name: string;
  nameEn: string;
  tagline: string;
  accent: string;
  accentSoft: string;
  particleType: 'leaves' | 'fireflies' | 'sakura' | 'rain' | 'dust';
  pixelated?: boolean;
  cutoutSky?: boolean;
  terrainUrl: string;
  normalUrl: string;
  depthUrl: string;
  sprites: Record<string, string>;
  spriteMeta?: Record<string, SpriteMeta>;
}

export interface ApiSettings {
  provider: 'google' | 'relay';
  apiKey: string;
  baseUrl: string;
  imageModel: string;
}

export interface CustomLayerOverlay {
  id: string;
  name: string;
  category: LayerCategory | 'terrain';
  imageUrl: string;
  visible: boolean;
  zIndex: number;
}

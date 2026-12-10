import React, { useEffect, useRef, useState } from 'react';
import type {
  AssetKind,
  CanvasBackdrop,
  CustomLayerOverlay,
  DebugOverlays,
  LayerVisibility,
  LightingState,
  PlacedInstance,
  SpriteDefinition,
  StylePack,
  ToolMode,
  ViewMode,
  WaterStroke,
} from '../types/world';
import { TIME_PRESET_CONFIG } from '../engine/presets';
import { COPY, type Lang } from '../i18n';
import { TerrainRelightRenderer } from '../engine/webglRelight';

const STAGE_W = 1344;
const STAGE_H = 756;

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  rot: number;
  vrot: number;
  color: string;
}

interface SmokePuff {
  x: number;
  y: number;
  vy: number;
  vx: number;
  radius: number;
  life: number;
  maxLife: number;
}

interface GlowBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  floorY: number;
  radius: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

const BALL_COLORS = ['#FFB84D', '#38BDF8', '#F472B6', '#34D399', '#A78BFA'];

interface IslandStageProps {
  stylePack: StylePack;
  spriteDefs: SpriteDefinition[];
  instances: PlacedInstance[];
  selectedInstanceId: string | null;
  selectedLightId: string | null;
  activeTool: ToolMode;
  activePlaceKind: AssetKind;
  viewMode: ViewMode;
  backdrop: CanvasBackdrop;
  lighting: LightingState;
  layers: LayerVisibility;
  overlays: DebugOverlays;
  waterStrokes: WaterStroke[];
  windEnabled: boolean;
  windStrength: number;
  customOverlays: CustomLayerOverlay[];
  onPlaceInstance: (kind: AssetKind, x: number, y: number) => void;
  onSelectInstance: (id: string | null) => void;
  onMoveInstance: (id: string, x: number, y: number) => void;
  onSelectLight: (id: string | null) => void;
  onMoveLight: (id: string, x: number, y: number) => void;
  onAddWaterStroke: (stroke: WaterStroke) => void;
  onUpdateWaterStroke: (id: string, points: Array<{ x: number; y: number }>) => void;
  stageExportRef?: React.MutableRefObject<(() => string | null) | null>;
  clearBallsSignal?: number;
  onBallCountChange?: (n: number) => void;
  lang: Lang;
}

function springOut(t: number): number {
  if (t >= 1) return 1;
  if (t <= 0) return 0;
  const c4 = (2 * Math.PI) / 3.2;
  return Math.pow(2, -9 * t) * Math.sin((t * 9 - 0.75) * c4) + 1;
}

function seedRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const IslandStage: React.FC<IslandStageProps> = ({
  stylePack,
  spriteDefs,
  instances,
  selectedInstanceId,
  selectedLightId,
  activeTool,
  activePlaceKind,
  viewMode,
  backdrop,
  lighting,
  layers,
  overlays,
  waterStrokes,
  windEnabled,
  windStrength,
  customOverlays,
  onPlaceInstance,
  onSelectInstance,
  onMoveInstance,
  onSelectLight,
  onMoveLight,
  onAddWaterStroke,
  onUpdateWaterStroke,
  stageExportRef,
  clearBallsSignal = 0,
  onBallCountChange,
  lang,
}) => {
  const t = COPY[lang];
  const wrapperRef = useRef<HTMLDivElement>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement>(null);
  const waterCanvasRef = useRef<HTMLCanvasElement>(null);
  const spriteCanvasRef = useRef<HTMLCanvasElement>(null);
  const atmoCanvasRef = useRef<HTMLCanvasElement>(null);

  const rendererRef = useRef<TerrainRelightRenderer | null>(null);
  const spriteImgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const prevTerrainImgRef = useRef<HTMLImageElement | null>(null);
  const currTerrainImgRef = useRef<HTMLImageElement | null>(null);
  const blendStartRef = useRef<number>(0);

  const pointerNormRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const parallaxRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const torchBlendRef = useRef<number>(0);
  const torchPosRef = useRef<{ x: number; y: number }>({ x: 0.45, y: 0.5 });
  const torchColorIdxRef = useRef<number>(0);
  const TORCH_PALETTE = ['#FFD599', '#9BE0FF', '#FF8AC6', '#B2FF9E'];
  const burstsRef = useRef<BurstParticle[]>([]);
  const ambientParticlesRef = useRef<AmbientParticle[]>([]);
  const smokePuffsRef = useRef<SmokePuff[]>([]);
  const glowBallsRef = useRef<GlowBall[]>([]);
  const ballIdSeqRef = useRef<number>(1);
  const keysDownRef = useRef<Set<string>>(new Set());
  const explorerRef = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    walkPhase: number;
    targetX: number | null;
    targetY: number | null;
    rippleAge: number;
  }>({
    x: 0.33,
    y: 0.88,
    vx: 0,
    vy: 0,
    facing: 1,
    walkPhase: 0,
    targetX: null,
    targetY: null,
    rippleAge: 1,
  });

  // Clear glow balls on external signal or project switch
  useEffect(() => {
    if (clearBallsSignal > 0) {
      glowBallsRef.current = [];
      onBallCountChange?.(0);
    }
  }, [clearBallsSignal]);

  useEffect(() => {
    glowBallsRef.current = [];
    onBallCountChange?.(0);
    explorerRef.current = {
      x: stylePack.id === 'loft' ? 0.33 : 0.48,
      y: stylePack.id === 'loft' ? 0.88 : 0.56,
      vx: 0,
      vy: 0,
      facing: 1,
      walkPhase: 0,
      targetX: null,
      targetY: null,
      rippleAge: 1,
    };
  }, [stylePack.id]);

  // WASD / Arrow keys for Play Mode
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (stateRef.current.activeTool !== 'play') return;
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysDownRef.current.add(k);
        explorerRef.current.targetX = null;
        explorerRef.current.targetY = null;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // Interactive drag state
  const dragRef = useRef<{
    type: 'instance' | 'light' | 'water' | 'orbit' | 'ball' | null;
    id?: string;
    offsetX?: number;
    offsetY?: number;
    points?: Array<{ x: number; y: number }>;
    startClientX?: number;
    startClientY?: number;
    startNormX?: number;
    startNormY?: number;
    startRotX?: number;
    startRotZ?: number;
  }>({ type: null });

  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [explodeTilt, setExplodeTilt] = useState<{ rx: number; rz: number }>({ rx: 52, rz: -18 });
  const [explodeGap, setExplodeGap] = useState<number>(66);
  const [meshOrbit, setMeshOrbit] = useState<{ yaw: number; pitch: number; zoom: number }>({
    yaw: 0.26,
    pitch: 0.16,
    zoom: 1.24,
  });
  const [meshDepthStrength, setMeshDepthStrength] = useState<number>(0.42);
  const [meshPointCloud, setMeshPointCloud] = useState<boolean>(false);
  const [meshAutoSpin, setMeshAutoSpin] = useState<boolean>(true);
  const meshOrbitRef = useRef(meshOrbit);
  meshOrbitRef.current = meshOrbit;
  const meshCfgRef = useRef({ meshDepthStrength, meshPointCloud, meshAutoSpin });
  meshCfgRef.current = { meshDepthStrength, meshPointCloud, meshAutoSpin };
  const meshCompositeUploadedRef = useRef<boolean>(false);

  // Keep latest props in a ref for smooth 60fps animation loop
  const stateRef = useRef({
    stylePack,
    spriteDefs,
    instances,
    selectedInstanceId,
    activeTool,
    activePlaceKind,
    viewMode,
    lighting,
    layers,
    overlays,
    waterStrokes,
    windEnabled,
    windStrength,
    hoverPos,
  });
  stateRef.current = {
    stylePack,
    spriteDefs,
    instances,
    selectedInstanceId,
    activeTool,
    activePlaceKind,
    viewMode,
    lighting,
    layers,
    overlays,
    waterStrokes,
    windEnabled,
    windStrength,
    hoverPos,
  };

  // Expose composite PNG capture for exporter
  useEffect(() => {
    if (!stageExportRef) return;
    stageExportRef.current = () => {
      const out = document.createElement('canvas');
      out.width = STAGE_W;
      out.height = STAGE_H;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      if (layers.terrain && webglCanvasRef.current) ctx.drawImage(webglCanvasRef.current, 0, 0);
      if (layers.water && waterCanvasRef.current) ctx.drawImage(waterCanvasRef.current, 0, 0);
      if (spriteCanvasRef.current) ctx.drawImage(spriteCanvasRef.current, 0, 0);
      if (layers.atmosphere && atmoCanvasRef.current) ctx.drawImage(atmoCanvasRef.current, 0, 0);
      return out.toDataURL('image/png');
    };
  }, [stageExportRef, layers]);

  // Initialize WebGL relighting renderer
  useEffect(() => {
    if (!webglCanvasRef.current) return;
    rendererRef.current = new TerrainRelightRenderer(webglCanvasRef.current);
  }, []);

  // Load Terrain, Normal, Depth textures whenever stylePack changes
  useEffect(() => {
    const loadImg = (url: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });

    let cancelled = false;

    loadImg(stylePack.terrainUrl)
      .then((img) => {
        if (cancelled) return;
        const renderer = rendererRef.current;
        if (renderer) {
          if (currTerrainImgRef.current) {
            prevTerrainImgRef.current = currTerrainImgRef.current;
            renderer.uploadImage('prevColor', currTerrainImgRef.current, Boolean(stylePack.pixelated));
            blendStartRef.current = performance.now();
          } else {
            renderer.uploadImage('prevColor', img, Boolean(stylePack.pixelated));
            blendStartRef.current = 0;
          }
          currTerrainImgRef.current = img;
          renderer.uploadImage('color', img, Boolean(stylePack.pixelated));
        }
        // Trigger festive style-transition particle burst
        const colors =
          stylePack.particleType === 'sakura'
            ? ['#FFB7C5', '#FFD9E2', '#FFF5F8', '#8FE09F']
            : stylePack.particleType === 'fireflies'
            ? ['#6EF3B8', '#FFF07C', '#7BE0FF', '#FFFFFF']
            : ['#F28B30', '#E04F26', '#FFD166', '#FCE6A8'];
        for (let i = 0; i < 36; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.4 + Math.random() * 4.2;
          burstsRef.current.push({
            x: (0.2 + Math.random() * 0.6) * STAGE_W,
            y: (0.25 + Math.random() * 0.5) * STAGE_H,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1.5,
            life: 0,
            maxLife: 45 + Math.random() * 30,
            size: 3 + Math.random() * 4.5,
            color: colors[i % colors.length],
          });
        }
      })
      .catch(() => {});

    loadImg(stylePack.normalUrl)
      .then((img) => {
        if (!cancelled) rendererRef.current?.uploadImage('normal', img, false);
      })
      .catch(() => {});

    loadImg(stylePack.depthUrl)
      .then((img) => {
        if (!cancelled) rendererRef.current?.uploadImage('depth', img, false);
      })
      .catch(() => {});

    // Preload all sprites for current style + custom defs
    const urlsToLoad: string[] = [
      ...Object.values(stylePack.sprites),
      ...spriteDefs.map((d) => d.customUrl).filter((u): u is string => Boolean(u)),
    ];
    urlsToLoad.forEach((url) => {
      if (spriteImgCacheRef.current.has(url)) return;
      loadImg(url)
        .then((img) => {
          spriteImgCacheRef.current.set(url, img);
        })
        .catch(() => {});
    });

    // Re-seed ambient particles for style
    const isRain = stylePack.particleType === 'rain';
    const isDust = stylePack.particleType === 'dust';
    const palette =
      isRain
        ? ['#7DD3FC', '#C4B5FD', '#E0F2FE', '#F472B6']
        : isDust
        ? ['#FFF6DE', '#FFE7B3', '#FFFFFF', '#FDE68A']
        : stylePack.particleType === 'sakura'
        ? ['#FFB3C6', '#FFC8D6', '#FFE5EC', '#F994B4']
        : stylePack.particleType === 'fireflies'
        ? ['#7CF7C4', '#FFF275', '#8AE8FF', '#A7F3D0']
        : ['#E86A28', '#F2A93B', '#D94826', '#F8D46A'];

    ambientParticlesRef.current = Array.from({ length: isRain ? 72 : isDust ? 28 : 34 }, (_, i) => ({
      x: Math.random() * STAGE_W,
      y: Math.random() * STAGE_H,
      vx: isRain
        ? -2.2 - Math.random() * 1.1
        : isDust
        ? (Math.random() - 0.5) * 0.18
        : stylePack.particleType === 'fireflies'
        ? (Math.random() - 0.5) * 0.45
        : 0.45 + Math.random() * 0.75,
      vy: isRain
        ? 11.5 + Math.random() * 6.5
        : isDust
        ? -0.08 - Math.random() * 0.14
        : stylePack.particleType === 'fireflies'
        ? (Math.random() - 0.5) * 0.35
        : 0.32 + Math.random() * 0.55,
      size: isRain
        ? 14 + Math.random() * 14
        : isDust
        ? 1.4 + (i % 3) * 0.7
        : stylePack.particleType === 'fireflies'
        ? 3 + (i % 3) * 1.4
        : 4.5 + Math.random() * 4.5,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.05,
      color: palette[i % palette.length],
    }));

    return () => {
      cancelled = true;
    };
  }, [stylePack, spriteDefs]);

  // Spawn burst helper
  const spawnBurst = (normX: number, normY: number, colorList?: string[]) => {
    const colors = colorList || ['#FFD166', '#FF9F43', '#FFFFFF', '#7BE0FF'];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 1.2 + Math.random() * 3.4;
      burstsRef.current.push({
        x: normX * STAGE_W,
        y: normY * STAGE_H,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.4,
        life: 0,
        maxLife: 28 + Math.random() * 18,
        size: 2.5 + Math.random() * 3.5,
        color: colors[i % colors.length],
      });
    }
  };

  // Refresh composite texture for True 3D Depth-Mesh mode (synchronously draws terrain + sprites directly so mesh3d always shows the furnished room!)
  useEffect(() => {
    if (viewMode !== 'mesh3d') {
      meshCompositeUploadedRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const renderer = rendererRef.current;
      const baseImg = currTerrainImgRef.current;
      if (!renderer || !baseImg) return;
      const comp = document.createElement('canvas');
      comp.width = STAGE_W;
      comp.height = STAGE_H;
      const ctx = comp.getContext('2d')!;
      ctx.drawImage(baseImg, 0, 0, STAGE_W, STAGE_H);
      if (layers.water && waterCanvasRef.current) {
        ctx.drawImage(waterCanvasRef.current, 0, 0);
      }
      // Bake all visible sprites cleanly onto the 3D mesh texture for full-frame interiors
      if (stylePack.cutoutSky === false) {
        const defMap = new Map(spriteDefs.map((d) => [d.kind, d]));
        const sorted = [...instances].sort((a, b) => a.y - b.y);
        for (const inst of sorted) {
          const def = defMap.get(inst.kind);
          if (!def) continue;
          const url = inst.customUrl || def.customUrl || stylePack.sprites[inst.kind];
          const img = url ? spriteImgCacheRef.current.get(url) : null;
          if (!img || !img.complete || img.naturalWidth === 0) continue;
          const drawW = STAGE_W * def.defaultWidthRatio * inst.scale;
          const drawH = drawW * (img.naturalHeight / img.naturalWidth);
          const px = inst.x * STAGE_W;
          const py = inst.y * STAGE_H;
          ctx.save();
          ctx.translate(px, py);
          if (inst.flipX) ctx.scale(-1, 1);
          ctx.drawImage(img, -drawW * def.footPivot.x, -drawH * def.footPivot.y, drawW, drawH);
          ctx.restore();
        }
      }
      renderer.uploadImage('meshColor', comp, Boolean(stylePack.pixelated));
      meshCompositeUploadedRef.current = true;
    }, 50);
    return () => clearTimeout(timer);
  }, [viewMode, stylePack, instances, spriteDefs, waterStrokes, layers]);

  // Main 60 FPS Render Loop
  useEffect(() => {
    let rafId = 0;
    let frame = 0;

    const tick = (now: number) => {
      frame++;
      const s = stateRef.current;
      const timeSec = now * 0.001;

      // Smooth parallax & cinema spotlight interpolation
      const targetPx = (pointerNormRef.current.x - 0.5) * 2;
      const targetPy = (pointerNormRef.current.y - 0.5) * 2;
      parallaxRef.current.x += (targetPx - parallaxRef.current.x) * 0.08;
      parallaxRef.current.y += (targetPy - parallaxRef.current.y) * 0.08;

      const wantTorch = s.activeTool === 'torch' && (s.viewMode === 'color' || s.viewMode === 'mesh3d') ? 1 : 0;
      torchBlendRef.current += (wantTorch - torchBlendRef.current) * 0.1;
      torchPosRef.current.x += (pointerNormRef.current.x - torchPosRef.current.x) * 0.16;
      torchPosRef.current.y += (pointerNormRef.current.y - torchPosRef.current.y) * 0.16;
      const torchColor = TORCH_PALETTE[torchColorIdxRef.current % TORCH_PALETTE.length];

      // Update Play Mode Explorer position (WASD / Arrows / tap-to-walk)
      const isPlaying = s.activeTool === 'play' && s.viewMode === 'color';
      if (isPlaying) {
        const ex = explorerRef.current;
        const keys = keysDownRef.current;
        let ix = 0;
        let iy = 0;
        if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
        if (keys.has('d') || keys.has('arrowright')) ix += 1;
        if (keys.has('w') || keys.has('arrowup')) iy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) iy += 1;

        const speed = 0.0046;
        if (ix !== 0 || iy !== 0) {
          const len = Math.hypot(ix, iy);
          ex.vx = (ix / len) * speed;
          ex.vy = (iy / len) * speed * 1.25;
        } else if (ex.targetX !== null && ex.targetY !== null) {
          const dx = ex.targetX - ex.x;
          const dy = ex.targetY - ex.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.008) {
            ex.vx = 0;
            ex.vy = 0;
            ex.targetX = null;
            ex.targetY = null;
          } else {
            ex.vx = (dx / dist) * speed * 1.1;
            ex.vy = (dy / dist) * speed * 1.25;
          }
        } else {
          ex.vx *= 0.72;
          ex.vy *= 0.72;
        }

        const minY = s.stylePack.id === 'loft' ? 0.68 : 0.28;
        const maxY = s.stylePack.id === 'loft' ? 0.94 : 0.78;
        const minX = s.stylePack.id === 'loft' ? 0.09 : 0.14;
        const maxX = s.stylePack.id === 'loft' ? 0.92 : 0.86;
        ex.x = Math.min(maxX, Math.max(minX, ex.x + ex.vx));
        ex.y = Math.min(maxY, Math.max(minY, ex.y + ex.vy));
        if (Math.abs(ex.vx) > 0.0004) ex.facing = ex.vx >= 0 ? 1 : -1;
        const movingSpd = Math.hypot(ex.vx, ex.vy);
        if (movingSpd > 0.0005) {
          ex.walkPhase += 0.24;
        }
        ex.rippleAge = Math.min(1, ex.rippleAge + 0.032);
      }

      // Update Physics Glow Balls (gravity, floor/wall bounce, furniture top bounce)
      if (glowBallsRef.current.length > 0 && s.viewMode === 'color') {
        const minX = s.stylePack.id === 'loft' ? 0.06 : 0.08;
        const maxX = s.stylePack.id === 'loft' ? 0.94 : 0.92;
        for (const ball of glowBallsRef.current) {
          ball.trail.push({ x: ball.x, y: ball.y });
          if (ball.trail.length > 10) ball.trail.shift();

          ball.vy += 0.00068; // gravity
          ball.vx *= 0.996;
          ball.x += ball.vx;
          ball.y += ball.vy;

          // Left/right wall bounce
          if (ball.x < minX) {
            ball.x = minX;
            ball.vx = Math.abs(ball.vx) * 0.82;
          } else if (ball.x > maxX) {
            ball.x = maxX;
            ball.vx = -Math.abs(ball.vx) * 0.82;
          }
          if (ball.y < 0.08) {
            ball.y = 0.08;
            ball.vy = Math.abs(ball.vy) * 0.72;
          }

          // Floor / rug bounce
          if (ball.y >= ball.floorY) {
            ball.y = ball.floorY;
            if (Math.abs(ball.vy) > 0.0035) {
              ball.vy = -Math.abs(ball.vy) * 0.74;
              ball.vx *= 0.93;
              // Impact spark burst on crisp bounce
              for (let k = 0; k < 5; k++) {
                const ang = -Math.PI * (0.15 + Math.random() * 0.7);
                const sp = 1.2 + Math.random() * 2.2;
                burstsRef.current.push({
                  x: ball.x * STAGE_W,
                  y: ball.y * STAGE_H,
                  vx: Math.cos(ang) * sp,
                  vy: Math.sin(ang) * sp,
                  life: 0,
                  maxLife: 18 + Math.random() * 10,
                  size: 2.2 + Math.random() * 2,
                  color: ball.color,
                });
              }
            } else {
              ball.vy = 0;
              ball.vx *= 0.96;
            }
          }
        }
      }

      // Collect real-time WebGL point lights physically bound to light-emitting sprites + Explorer lantern + Glow Balls!
      const defMapForLights = new Map(s.spriteDefs.map((d) => [d.kind, d]));
      const boundLights: LightingState['lights'] = [];
      if (isPlaying) {
        const ex = explorerRef.current;
        boundLights.push({
          id: 'bound_explorer_lantern',
          name: 'Explorer Lantern',
          x: Math.min(0.98, Math.max(0.02, ex.x + ex.facing * 0.024)),
          y: Math.min(0.98, Math.max(0.02, ex.y - 0.068)),
          z: 0.14,
          color: '#FFB84D',
          intensity: 1.55,
          radius: 0.30,
          enabled: true,
        });
      }
      // Up to 4 newest physics glow balls emit live normal-mapped WebGL light!
      const activeBalls = glowBallsRef.current.slice(-4);
      for (const b of activeBalls) {
        boundLights.push({
          id: `bound_ball_${b.id}`,
          name: 'Glow Ball',
          x: Math.min(0.98, Math.max(0.02, b.x)),
          y: Math.min(0.98, Math.max(0.02, b.y)),
          z: 0.12,
          color: b.color,
          intensity: 1.45,
          radius: 0.27,
          enabled: true,
        });
      }
      for (const inst of s.instances) {
        const def = defMapForLights.get(inst.kind);
        if (!def?.glowOffset?.emitPointLight) continue;
        if (def.category === 'architecture' && !s.layers.architecture) continue;
        if (def.category === 'foliage' && !s.layers.foliage) continue;
        if (def.category === 'props' && !s.layers.props) continue;

        const imgUrl = inst.customUrl || def.customUrl || s.stylePack.sprites[inst.kind];
        const img = imgUrl ? spriteImgCacheRef.current.get(imgUrl) : null;
        const aspect = img && img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 2.2;
        const wNorm = def.defaultWidthRatio * inst.scale;
        const hNorm = wNorm * aspect * (STAGE_W / STAGE_H);
        const relX = (def.glowOffset.x - def.footPivot.x) * (inst.flipX ? -1 : 1);
        const relY = def.glowOffset.y - def.footPivot.y;
        const bulbX = Math.min(0.98, Math.max(0.02, inst.x + relX * wNorm));
        const bulbY = Math.min(0.98, Math.max(0.02, inst.y + relY * hNorm));

        boundLights.push({
          id: `bound_${inst.id}`,
          name: def.label,
          x: bulbX,
          y: bulbY,
          z: def.glowOffset.emitPointLight.z ?? 0.15,
          color: def.glowOffset.color,
          intensity: def.glowOffset.emitPointLight.intensity * Math.min(1.3, inst.scale),
          radius: def.glowOffset.emitPointLight.radius * Math.min(1.35, Math.max(0.75, inst.scale)),
          enabled: true,
        });
      }

      const effectiveLighting: LightingState =
        boundLights.length > 0
          ? {
              ...s.lighting,
              lights: [...boundLights, ...s.lighting.lights].slice(0, 6),
            }
          : s.lighting;

      // 1) WebGL Terrain / True 3D Depth Mesh Render
      if (rendererRef.current?.isReady()) {
        const blend =
          blendStartRef.current > 0 ? Math.min(1, (now - blendStartRef.current) / 480) : 1;
        const cutoutSky = s.stylePack.cutoutSky !== false;
        const autoYawOffset =
          s.viewMode === 'mesh3d' && meshCfgRef.current.meshAutoSpin && dragRef.current.type !== 'orbit'
            ? Math.sin(timeSec * 0.55) * 0.28
            : 0;
        const autoPitchOffset =
          s.viewMode === 'mesh3d' && meshCfgRef.current.meshAutoSpin && dragRef.current.type !== 'orbit'
            ? Math.cos(timeSec * 0.42) * 0.06
            : 0;

        rendererRef.current.render({
          lighting: effectiveLighting,
          viewMode: s.viewMode === 'exploded' ? 'color' : s.viewMode,
          blend,
          parallax: parallaxRef.current,
          timeSec,
          cutoutSky,
          torch: {
            active: torchBlendRef.current,
            x: torchPosRef.current.x,
            y: torchPosRef.current.y,
            color: torchColor,
            radius: 0.34,
          },
          mesh3d:
            s.viewMode === 'mesh3d'
              ? {
                  yaw: meshOrbitRef.current.yaw + autoYawOffset,
                  pitch: meshOrbitRef.current.pitch + autoPitchOffset,
                  zoom: meshOrbitRef.current.zoom,
                  depthStrength: meshCfgRef.current.meshDepthStrength,
                  pointCloud: meshCfgRef.current.meshPointCloud,
                  useCompositeColor: meshCompositeUploadedRef.current,
                }
              : undefined,
        });
      }

      const hideSpritesForPbrChannel =
        s.viewMode === 'depth' || s.viewMode === 'normals' || s.viewMode === 'mesh3d';

      // 2) Interactive Water-Carving Layer
      const wCanvas = waterCanvasRef.current;
      if (wCanvas) {
        const ctx = wCanvas.getContext('2d')!;
        ctx.clearRect(0, 0, STAGE_W, STAGE_H);

        if (s.layers.water && !hideSpritesForPbrChannel) {
          const isPixel = Boolean(s.stylePack.pixelated);
          const bankColor =
            s.stylePack.id === 'ghibli'
              ? 'rgba(72, 168, 92, 0.55)'
              : s.stylePack.id === 'pixel'
              ? 'rgba(54, 148, 108, 0.72)'
              : 'rgba(132, 152, 74, 0.56)';
          const waterOuter =
            s.stylePack.id === 'ghibli'
              ? 'rgba(66, 178, 224, 0.88)'
              : s.stylePack.id === 'pixel'
              ? 'rgba(46, 164, 214, 0.94)'
              : 'rgba(52, 152, 182, 0.88)';
          const waterInner =
            s.stylePack.id === 'ghibli'
              ? 'rgba(154, 226, 250, 0.78)'
              : s.stylePack.id === 'pixel'
              ? 'rgba(116, 212, 245, 0.85)'
              : 'rgba(116, 206, 222, 0.76)';

          for (const stroke of s.waterStrokes) {
            if (stroke.points.length < 2) continue;
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            const drawPath = () => {
              ctx.beginPath();
              const p0 = stroke.points[0];
              ctx.moveTo(p0.x * STAGE_W, p0.y * STAGE_H);
              for (let i = 1; i < stroke.points.length; i++) {
                const pt = stroke.points[i];
                ctx.lineTo(pt.x * STAGE_W, pt.y * STAGE_H);
              }
            };

            // Lush mossy shoreline rim
            drawPath();
            ctx.strokeStyle = bankColor;
            ctx.lineWidth = stroke.radius * 1.65;
            ctx.stroke();

            // Deep river channel
            drawPath();
            ctx.strokeStyle = waterOuter;
            ctx.lineWidth = stroke.radius;
            ctx.stroke();

            // Sunlit inner current
            drawPath();
            ctx.strokeStyle = waterInner;
            ctx.lineWidth = stroke.radius * 0.54;
            ctx.stroke();

            // Animated shimmering ripples along the carved creek
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
            ctx.lineWidth = isPixel ? 3 : 2;
            ctx.setLineDash([10, 16]);
            ctx.lineDashOffset = -timeSec * 28;
            drawPath();
            ctx.stroke();
            ctx.setLineDash([]);

            // Organic shoreline blooming wildflowers ("life follows the water"!)
            const flowerPalette =
              s.stylePack.id === 'ghibli'
                ? ['#FFB7C5', '#FFF7D6', '#FFFFFF', '#A5E887']
                : s.stylePack.id === 'pixel'
                ? ['#FFE066', '#FF7AA2', '#80ED99', '#FFFFFF']
                : ['#C792EA', '#FFD166', '#89CFF0', '#F4845F'];

            stroke.points.forEach((pt, idx) => {
              if (idx % 2 !== 0) return;
              for (let side = -1; side <= 1; side += 2) {
                const r1 = seedRand(idx * 31 + side * 7);
                const r2 = seedRand(idx * 17 + side * 19);
                const dist = stroke.radius * (0.68 + r1 * 0.42);
                const ang = r2 * Math.PI * 2;
                const fx = pt.x * STAGE_W + Math.cos(ang) * dist;
                const fy = pt.y * STAGE_H + Math.sin(ang) * dist * 0.65;
                const fSize = isPixel ? 4 : 2.6 + r1 * 2.4;
                ctx.fillStyle = flowerPalette[(idx + (side > 0 ? 1 : 0)) % flowerPalette.length];
                if (isPixel) {
                  ctx.fillRect(Math.round(fx), Math.round(fy), fSize, fSize);
                } else {
                  ctx.beginPath();
                  ctx.arc(fx, fy, fSize, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            });

            ctx.restore();
          }

          // Where Water Goes golden glowing brush ring when in water mode
          if (s.activeTool === 'water' && s.hoverPos) {
            const hx = s.hoverPos.x * STAGE_W;
            const hy = s.hoverPos.y * STAGE_H;
            const pulse = 1 + Math.sin(timeSec * 5) * 0.06;
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 226, 130, 0.95)';
            ctx.lineWidth = 3;
            ctx.shadowColor = '#FFD166';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.ellipse(hx, hy, 26 * pulse, 16 * pulse, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 3) Y-Sorted RGBA Sprites & Debug Overlays Canvas
      const sCanvas = spriteCanvasRef.current;
      if (sCanvas) {
        const ctx = sCanvas.getContext('2d')!;
        ctx.clearRect(0, 0, STAGE_W, STAGE_H);
        ctx.imageSmoothingEnabled = !s.stylePack.pixelated;

        if (!hideSpritesForPbrChannel) {
          // Optional Isometric Grid Overlay
          if (s.overlays.showGrid) {
            ctx.save();
            ctx.strokeStyle = 'rgba(35, 39, 47, 0.16)';
            ctx.lineWidth = 1;
            const stepX = 64;
            const stepY = 32;
            for (let i = -24; i <= 24; i++) {
              ctx.beginPath();
              ctx.moveTo(STAGE_W / 2 + i * stepX, 0);
              ctx.lineTo(STAGE_W / 2 + i * stepX + STAGE_H * 2, STAGE_H);
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(STAGE_W / 2 + i * stepX, 0);
              ctx.lineTo(STAGE_W / 2 + i * stepX - STAGE_H * 2, STAGE_H);
              ctx.stroke();
            }
            ctx.restore();
          }

          const defMap = new Map(s.spriteDefs.map((d) => [d.kind, d]));
          const preset = TIME_PRESET_CONFIG[s.lighting.timePreset] || TIME_PRESET_CONFIG.golden;
          const sunRad = (s.lighting.sunAngle * Math.PI) / 180;
          const shadowDx = -Math.cos(sunRad) * 18 * (1.15 - s.lighting.sunElevation / 90);
          const shadowDy = -Math.sin(sunRad) * 9 * (1.15 - s.lighting.sunElevation / 90);

          const sorted = [...s.instances].sort((a, b) => {
            const da = defMap.get(a.kind)?.zBias ?? 0;
            const db = defMap.get(b.kind)?.zBias ?? 0;
            return a.y + da - (b.y + db);
          });

          const isNightOrSunset =
            s.lighting.timePreset === 'night' || s.lighting.timePreset === 'sunset';

          // Helper to draw Y-sorted playable Explorer character (with warm lantern)
          let explorerDrawn = !isPlaying;
          const drawExplorer = () => {
            if (explorerDrawn) return;
            explorerDrawn = true;
            const ex = explorerRef.current;
            const pShiftX = parallaxRef.current.x * s.lighting.depthParallax * (ex.y - 0.35) * 14;
            const pShiftY = parallaxRef.current.y * s.lighting.depthParallax * (ex.y - 0.35) * 8;
            const px = ex.x * STAGE_W + pShiftX;
            const py = ex.y * STAGE_H + pShiftY;
            const scale = s.stylePack.id === 'loft' ? 1.18 : 0.86;
            const bob = Math.abs(Math.sin(ex.walkPhase)) * 5 * scale;
            const stride = Math.sin(ex.walkPhase) * 6 * scale;

            // Tap-to-walk target ripple ring
            if (ex.targetX !== null && ex.targetY !== null && ex.rippleAge < 1) {
              const tx = ex.targetX * STAGE_W;
              const ty = ex.targetY * STAGE_H;
              ctx.save();
              ctx.strokeStyle = `rgba(255, 200, 102, ${(1 - ex.rippleAge) * 0.85})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(tx, ty, 10 + ex.rippleAge * 24, 4 + ex.rippleAge * 10, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            ctx.save();
            ctx.translate(px, py);

            // Soft contact shadow
            ctx.fillStyle = 'rgba(20, 16, 12, 0.32)';
            ctx.beginPath();
            ctx.ellipse(0, 2 * scale, 18 * scale, 6.5 * scale, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.scale(ex.facing * scale, scale);
            ctx.translate(0, -bob);

            // Legs
            ctx.strokeStyle = '#2B2D42';
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-5, -16);
            ctx.lineTo(-5 - stride * 0.65, -2);
            ctx.moveTo(5, -16);
            ctx.lineTo(5 + stride * 0.65, -2);
            ctx.stroke();

            // Cozy Explorer Coat (terracotta-amber)
            ctx.fillStyle = '#D97736';
            ctx.beginPath();
            ctx.roundRect(-12, -46, 24, 32, 10);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.28)';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            // Cream Scarf
            ctx.fillStyle = '#FEF3C7';
            ctx.beginPath();
            ctx.roundRect(-13, -49, 26, 8, 4);
            ctx.fill();

            // Head
            ctx.fillStyle = '#FFE4C4';
            ctx.beginPath();
            ctx.arc(0, -60, 12.5, 0, Math.PI * 2);
            ctx.fill();

            // Cozy Explorer Cap / Hair
            ctx.fillStyle = '#3B2F2F';
            ctx.beginPath();
            ctx.arc(0, -63, 12.8, Math.PI, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.roundRect(-2, -65, 16, 4.5, 2);
            ctx.fill();

            // Expressive Eye
            ctx.fillStyle = '#1E1B18';
            ctx.beginPath();
            ctx.arc(5, -60, 2, 0, Math.PI * 2);
            ctx.fill();

            // Outstretched arm + glowing hand lantern
            ctx.strokeStyle = '#C26227';
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.moveTo(6, -38);
            ctx.lineTo(22, -36);
            ctx.stroke();

            // Lantern pole & warm glass bulb
            ctx.strokeStyle = '#6B5344';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(22, -46);
            ctx.lineTo(22, -26);
            ctx.stroke();

            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            const lGrad = ctx.createRadialGradient(22, -38, 2, 22, -38, 56);
            lGrad.addColorStop(0, 'rgba(255, 245, 200, 0.95)');
            lGrad.addColorStop(0.3, 'rgba(255, 190, 88, 0.45)');
            lGrad.addColorStop(1, 'rgba(255, 170, 60, 0)');
            ctx.fillStyle = lGrad;
            ctx.beginPath();
            ctx.arc(22, -38, 56, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            ctx.fillStyle = '#FFF5CC';
            ctx.beginPath();
            ctx.arc(22, -38, 5.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
          };

          sorted.forEach((inst, zOrder) => {
            if (!explorerDrawn && inst.y > explorerRef.current.y) {
              drawExplorer();
            }
            const def = defMap.get(inst.kind);
            if (!def) return;
            if (def.category === 'architecture' && !s.layers.architecture) return;
            if (def.category === 'foliage' && !s.layers.foliage) return;
            if (def.category === 'props' && !s.layers.props) return;

            const imgUrl = inst.customUrl || def.customUrl || s.stylePack.sprites[inst.kind];
            if (!imgUrl) return;
            const img = spriteImgCacheRef.current.get(imgUrl);
            if (!img || !img.complete || img.naturalWidth === 0) return;

            // Spring pop-in scale
            const age = inst.bornAt > 0 ? Math.min(1, (now - inst.bornAt) / 520) : 1;
            const popScale = inst.bornAt > 0 ? springOut(age) : 1;

            // Subtle depth parallax for sprites based on Y position
            const pShiftX = parallaxRef.current.x * s.lighting.depthParallax * (inst.y - 0.35) * 14;
            const pShiftY = parallaxRef.current.y * s.lighting.depthParallax * (inst.y - 0.35) * 8;

            const baseW = STAGE_W * def.defaultWidthRatio * inst.scale * popScale;
            const aspect = img.naturalHeight / img.naturalWidth;
            const drawW = baseW;
            const drawH = baseW * aspect;

            const px = inst.x * STAGE_W + pShiftX;
            const py = inst.y * STAGE_H + pShiftY;

            // Grounded directional contact shadow (skipped for photorealistic extracted furniture)
            if (!def.noGenericShadow) {
              ctx.save();
              ctx.translate(px + shadowDx * 0.45, py + shadowDy * 0.35 + 2);
              ctx.fillStyle =
                s.lighting.timePreset === 'night'
                  ? 'rgba(8, 12, 28, 0.44)'
                  : 'rgba(34, 28, 18, 0.24)';
              ctx.beginPath();
              ctx.ellipse(0, 0, drawW * 0.36, drawW * 0.13, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }

            // Wind sway anchored at Foot Pivot
            const sway =
              s.windEnabled && def.windWeight > 0
                ? Math.sin(timeSec * 2.1 + inst.x * 11 + inst.y * 7) *
                  0.042 *
                  def.windWeight *
                  s.windStrength
                : 0;

            ctx.save();
            ctx.translate(px, py);
            if (sway !== 0) {
              ctx.transform(1, 0, sway, 1, 0, 0);
            }
            if (inst.flipX) {
              ctx.scale(-1, 1);
            }

            // Sprite lighting filter for time of day + Angaisb Spotlight chiaroscuro!
            if (torchBlendRef.current > 0.02) {
              const dist = Math.hypot(
                (inst.x - torchPosRef.current.x) * 1.77,
                inst.y - torchPosRef.current.y
              );
              const lit = Math.pow(Math.max(0, Math.min(1, 1 - dist / 0.54)), 1.6);
              const br = 0.08 + lit * 1.18;
              const sat = 0.55 + lit * 0.55;
              const mixBr = 1 + (br - 1) * torchBlendRef.current;
              const mixSat = 1 + (sat - 1) * torchBlendRef.current;
              ctx.filter = `brightness(${mixBr.toFixed(2)}) saturate(${mixSat.toFixed(2)})`;
            } else if (s.lighting.relightStrength > 0.05) {
              const str = s.lighting.relightStrength;
              if (s.lighting.timePreset === 'night') {
                ctx.filter = `brightness(${(1 - 0.38 * str).toFixed(2)}) saturate(${(
                  1 - 0.15 * str
                ).toFixed(2)}) hue-rotate(${Math.round(12 * str)}deg)`;
              } else if (s.lighting.timePreset === 'sunset') {
                ctx.filter = `brightness(${(1 - 0.08 * str).toFixed(2)}) saturate(${(
                  1 + 0.18 * str
                ).toFixed(2)}) sepia(${(0.24 * str).toFixed(2)})`;
              }
            }

            const ox = -drawW * def.footPivot.x;
            const oy = -drawH * def.footPivot.y;
            ctx.drawImage(img, ox, oy, drawW, drawH);
            ctx.filter = 'none';

            // Spawn chimney smoke puffs on cottages
            if (def.smokeOffset && s.layers.atmosphere && frame % 18 === 0) {
              const sx = px + (inst.flipX ? -1 : 1) * (ox + drawW * def.smokeOffset.x);
              const sy = py + oy + drawH * def.smokeOffset.y;
              smokePuffsRef.current.push({
                x: sx,
                y: sy,
                vx: (s.windEnabled ? 0.38 * s.windStrength : 0.1) + (Math.random() - 0.5) * 0.15,
                vy: -(0.45 + Math.random() * 0.25),
                radius: 3.5 + Math.random() * 2.5,
                life: 0,
                maxLife: 85 + Math.random() * 35,
              });
            }

            // Warm glowing lamp/window halo (always active in daylight for physically bound lamps!)
            if (
              def.glowOffset &&
              (def.glowOffset.emitPointLight || isNightOrSunset || s.lighting.relightStrength > 0.55)
            ) {
              const gx = ox + drawW * def.glowOffset.x;
              const gy = oy + drawH * def.glowOffset.y;
              const r =
                def.glowOffset.radius *
                inst.scale *
                (s.lighting.timePreset === 'night' ? 1.35 : def.glowOffset.emitPointLight ? 1.15 : 0.78);
              ctx.save();
              ctx.globalCompositeOperation = 'screen';
              const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, r);
              grad.addColorStop(0, `${def.glowOffset.color}CC`);
              grad.addColorStop(0.35, 'rgba(255, 196, 102, 0.38)');
              grad.addColorStop(0.7, 'rgba(255, 180, 76, 0.12)');
              grad.addColorStop(1, 'rgba(255, 174, 72, 0)');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(gx, gy, r, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }

            // Selection ring or Debug BBox / Pivot
            const isSelected = inst.id === s.selectedInstanceId;
            if (isSelected || s.overlays.showBBox) {
              ctx.strokeStyle = isSelected ? '#2563EB' : 'rgba(16, 185, 129, 0.78)';
              ctx.lineWidth = isSelected ? 2.2 : 1.2;
              ctx.setLineDash(isSelected ? [] : [5, 4]);
              ctx.strokeRect(ox, oy, drawW, drawH);
              ctx.setLineDash([]);

              if (s.overlays.showBBox) {
                ctx.save();
                if (inst.flipX) ctx.scale(-1, 1);
                const labelX = inst.flipX ? -(ox + drawW) : ox;
                ctx.fillStyle = isSelected ? '#2563EB' : '#059669';
                ctx.fillRect(labelX, oy - 16, 86, 15);
                ctx.fillStyle = '#FFFFFF';
                ctx.font = '600 10px JetBrains Mono, monospace';
                ctx.fillText(`Y#${String(zOrder + 1).padStart(2, '0')} ${inst.kind.slice(0, 7)}`, labelX + 4, oy - 5);
                ctx.restore();
              }
            }

            ctx.restore();

            // Foot Pivot crosshair (in world space, un-flipped)
            if (s.overlays.showPivots || isSelected) {
              ctx.save();
              ctx.strokeStyle = isSelected ? '#2563EB' : '#F59E0B';
              ctx.fillStyle = '#FFFFFF';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(px, py, 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(px - 8, py);
              ctx.lineTo(px + 8, py);
              ctx.moveTo(px, py - 8);
              ctx.lineTo(px, py + 8);
              ctx.stroke();
              ctx.restore();
            }
          });

          // Draw explorer if in front of all sprites
          if (!explorerDrawn) {
            drawExplorer();
          }

          // Render Physics Glow Balls (motion comet trail + glossy glowing 3D orb + floor contact shadow)
          if (glowBallsRef.current.length > 0) {
            for (const b of glowBallsRef.current) {
              const bx = b.x * STAGE_W;
              const by = b.y * STAGE_H;
              const fy = b.floorY * STAGE_H;
              const heightAboveFloor = Math.max(0, fy - by);
              const shadowScale = Math.max(0.32, 1 - heightAboveFloor / 260);

              // Contact shadow on floor/rug
              ctx.save();
              ctx.fillStyle = `rgba(18, 14, 12, ${(0.28 * shadowScale).toFixed(2)})`;
              ctx.beginPath();
              ctx.ellipse(bx, fy + 4, b.radius * 1.15 * shadowScale, b.radius * 0.4 * shadowScale, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();

              // Luminous motion trail
              for (let ti = 0; ti < b.trail.length; ti++) {
                const tp = b.trail[ti];
                const ratio = (ti + 1) / b.trail.length;
                ctx.save();
                ctx.globalAlpha = ratio * 0.34;
                ctx.fillStyle = b.color;
                ctx.beginPath();
                ctx.arc(tp.x * STAGE_W, tp.y * STAGE_H, b.radius * ratio * 0.72, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
              }

              // Outer optical glow halo
              ctx.save();
              ctx.globalCompositeOperation = 'screen';
              const halo = ctx.createRadialGradient(bx, by, 2, bx, by, b.radius * 4.2);
              halo.addColorStop(0, `${b.color}CC`);
              halo.addColorStop(0.35, `${b.color}44`);
              halo.addColorStop(1, `${b.color}00`);
              ctx.fillStyle = halo;
              ctx.beginPath();
              ctx.arc(bx, by, b.radius * 4.2, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();

              // Glossy 3D sphere body
              ctx.save();
              const sph = ctx.createRadialGradient(
                bx - b.radius * 0.32,
                by - b.radius * 0.32,
                b.radius * 0.12,
                bx,
                by,
                b.radius
              );
              sph.addColorStop(0, '#FFFFFF');
              sph.addColorStop(0.38, b.color);
              sph.addColorStop(1, '#1E1B2E');
              ctx.fillStyle = sph;
              ctx.beginPath();
              ctx.arc(bx, by, b.radius, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          // Ghost placement preview when in Place mode
          if (s.activeTool === 'place' && s.hoverPos) {
            const def = defMap.get(s.activePlaceKind);
            const imgUrl = def?.customUrl || s.stylePack.sprites[s.activePlaceKind];
            const img = imgUrl ? spriteImgCacheRef.current.get(imgUrl) : null;
            if (def && img && img.complete) {
              const drawW = STAGE_W * def.defaultWidthRatio;
              const drawH = drawW * (img.naturalHeight / img.naturalWidth);
              const px = s.hoverPos.x * STAGE_W;
              const py = s.hoverPos.y * STAGE_H;
              ctx.save();
              ctx.globalAlpha = 0.62;
              ctx.drawImage(img, px - drawW * def.footPivot.x, py - drawH * def.footPivot.y, drawW, drawH);
              ctx.globalAlpha = 1;
              ctx.strokeStyle = '#F59E0B';
              ctx.lineWidth = 2;
              ctx.setLineDash([4, 4]);
              ctx.beginPath();
              ctx.ellipse(px, py, drawW * 0.32, drawW * 0.12, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }

          // Dynamic point light (including lamp-bound lights!) soft warm wash across adjacent furniture sprites
          if (effectiveLighting.lights.some((l) => l.enabled)) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            for (const light of effectiveLighting.lights) {
              if (!light.enabled) continue;
              const lx = light.x * STAGE_W;
              const ly = light.y * STAGE_H;
              const lr = light.radius * STAGE_W * 0.68;
              const isBound = light.id.startsWith('bound_');
              const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, lr);
              grad.addColorStop(0, isBound ? `${light.color}42` : `${light.color}55`);
              grad.addColorStop(0.45, isBound ? `${light.color}1C` : `${light.color}1E`);
              grad.addColorStop(1, `${light.color}00`);
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(lx, ly, lr, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Angaisb-inspired chiaroscuro spotlight cone overlay over sprites
          if (torchBlendRef.current > 0.02) {
            const tx = torchPosRef.current.x * STAGE_W;
            const ty = torchPosRef.current.y * STAGE_H;
            ctx.save();
            // Deep dramatic vignette outside beam
            const darkGrad = ctx.createRadialGradient(tx, ty, 60, tx, ty, 490);
            darkGrad.addColorStop(0, 'rgba(6, 8, 14, 0)');
            darkGrad.addColorStop(0.55, `rgba(6, 8, 14, ${(0.52 * torchBlendRef.current).toFixed(3)})`);
            darkGrad.addColorStop(1, `rgba(4, 6, 11, ${(0.88 * torchBlendRef.current).toFixed(3)})`);
            ctx.fillStyle = darkGrad;
            ctx.fillRect(0, 0, STAGE_W, STAGE_H);

            // Warm volumetric glow inside beam
            ctx.globalCompositeOperation = 'screen';
            const glowGrad = ctx.createRadialGradient(tx, ty, 8, tx, ty, 320);
            glowGrad.addColorStop(0, `${torchColor}48`);
            glowGrad.addColorStop(0.45, `${torchColor}1A`);
            glowGrad.addColorStop(1, `${torchColor}00`);
            ctx.fillStyle = glowGrad;
            ctx.beginPath();
            ctx.arc(tx, ty, 320, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Subtle time-of-day atmospheric color tint
          if (preset.skyOverlay && s.lighting.relightStrength > 0.15) {
            ctx.save();
            ctx.fillStyle = preset.skyOverlay;
            ctx.globalAlpha = s.lighting.relightStrength * 0.45;
            ctx.fillRect(0, 0, STAGE_W, STAGE_H);
            ctx.restore();
          }
        }
      }

      // 4) Atmosphere, Volumetric Sunbeams, Smoke & Seasonal Particles Canvas
      const aCanvas = atmoCanvasRef.current;
      if (aCanvas) {
        const ctx = aCanvas.getContext('2d')!;
        ctx.clearRect(0, 0, STAGE_W, STAGE_H);

        if (s.layers.atmosphere && !hideSpritesForPbrChannel) {
          // Volumetric diagonal sunbeams (outdoor daytime scenes only; hidden at night, indoor loft, and spotlight mode)
          if (
            s.lighting.timePreset !== 'night' &&
            s.lighting.sunStrength > 0.3 &&
            s.stylePack.particleType !== 'dust' &&
            torchBlendRef.current < 0.15
          ) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            const beamAlpha =
              s.lighting.timePreset === 'sunset'
                ? 0.085
                : s.stylePack.id === 'ghibli'
                ? 0.075
                : 0.09;
            const beamColor =
              s.lighting.timePreset === 'sunset'
                ? `rgba(255, 170, 110, ${beamAlpha})`
                : `rgba(255, 236, 178, ${beamAlpha})`;
            const tiltOffset = Math.cos((s.lighting.sunAngle * Math.PI) / 180) * 280;

            for (let b = 0; b < 4; b++) {
              const bx = 240 + b * 270 + Math.sin(timeSec * 0.4 + b * 1.7) * 24;
              const bw = 95 + (b % 2) * 55;
              const grad = ctx.createLinearGradient(bx, 0, bx - tiltOffset, STAGE_H);
              grad.addColorStop(0, beamColor);
              grad.addColorStop(0.65, 'rgba(255, 240, 200, 0.02)');
              grad.addColorStop(1, 'rgba(255, 240, 200, 0)');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.moveTo(bx, 0);
              ctx.lineTo(bx + bw, 0);
              ctx.lineTo(bx + bw - tiltOffset, STAGE_H);
              ctx.lineTo(bx - tiltOffset, STAGE_H);
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
          }

          // Chimney smoke puffs
          for (let i = smokePuffsRef.current.length - 1; i >= 0; i--) {
            const p = smokePuffsRef.current[i];
            p.life++;
            p.x += p.vx + Math.sin(timeSec * 2 + p.life * 0.08) * 0.22;
            p.y += p.vy;
            p.radius += 0.12;
            const progress = p.life / p.maxLife;
            if (progress >= 1) {
              smokePuffsRef.current.splice(i, 1);
              continue;
            }
            ctx.save();
            ctx.fillStyle = `rgba(255, 252, 246, ${(1 - progress) * 0.42})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Seasonal drifting particles (leaves / sakura / fireflies / cyberpunk rain / sunlit indoor dust)
          const isRain = s.stylePack.particleType === 'rain';
          const isDust = s.stylePack.particleType === 'dust';
          const isFireflies = s.stylePack.particleType === 'fireflies';
          const isSakura = s.stylePack.particleType === 'sakura';

          for (const p of ambientParticlesRef.current) {
            const windMul = s.windEnabled ? s.windStrength : 0.25;
            if (isDust) {
              p.x += p.vx + Math.sin(timeSec * 0.7 + p.phase) * 0.14;
              p.y += p.vy;
              if (p.y < -10) { p.y = STAGE_H + 10; p.x = Math.random() * STAGE_W; }
              ctx.save();
              ctx.globalAlpha = 0.16 + 0.28 * (0.5 + 0.5 * Math.sin(timeSec * 2.0 + p.phase));
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
              continue;
            }
            if (isRain) {
              p.x += p.vx * (0.6 + windMul * 0.4);
              p.y += p.vy;
              if (p.y > STAGE_H + 30 || p.x < -30) {
                p.y = -20 - Math.random() * 80;
                p.x = Math.random() * (STAGE_W + 220);
              }
              ctx.save();
              ctx.strokeStyle = p.color;
              ctx.globalAlpha = 0.28;
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x + p.vx * 1.4, p.y + p.size);
              ctx.stroke();
              ctx.restore();
              continue;
            }

            p.x += p.vx * (isFireflies ? 1 : windMul) + Math.sin(timeSec * 1.4 + p.phase) * 0.42;
            p.y += p.vy + Math.cos(timeSec * 1.1 + p.phase) * 0.18;
            p.rot += p.vrot;

            if (p.x > STAGE_W + 20) p.x = -20;
            if (p.x < -20) p.x = STAGE_W + 20;
            if (p.y > STAGE_H + 20) {
              p.y = -20;
              p.x = Math.random() * STAGE_W;
            }
            if (p.y < -20) p.y = STAGE_H + 20;

            ctx.save();
            ctx.translate(p.x, p.y);
            if (isFireflies) {
              const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * 3.5 + p.phase));
              ctx.globalAlpha = twinkle;
              ctx.fillStyle = p.color;
              ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
            } else {
              ctx.rotate(p.rot);
              ctx.fillStyle = p.color;
              ctx.globalAlpha = 0.85;
              ctx.beginPath();
              ctx.ellipse(0, 0, p.size, isSakura ? p.size * 0.56 : p.size * 0.45, 0, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Pop-in / style-switch burst particles
          for (let i = burstsRef.current.length - 1; i >= 0; i--) {
            const b = burstsRef.current[i];
            b.life++;
            b.x += b.vx;
            b.y += b.vy;
            b.vy += 0.08;
            const prog = b.life / b.maxLife;
            if (prog >= 1) {
              burstsRef.current.splice(i, 1);
              continue;
            }
            ctx.save();
            ctx.globalAlpha = 1 - prog;
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.size * (1 - prog * 0.4), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Convert pointer event to normalized 0..1 coordinates on the stage
  const getNormCoords = (e: React.PointerEvent): { x: number; y: number } => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0.5, y: 0.5 };
    return {
      x: Math.min(0.99, Math.max(0.01, (e.clientX - rect.left) / rect.width)),
      y: Math.min(0.99, Math.max(0.01, (e.clientY - rect.top) / rect.height)),
    };
  };

  // Scratch 11x11 canvas for alpha-accurate sprite picking (passes through transparent corners, still grabs thin stems)
  const hitCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Hit-test placed instances (front-to-back in reverse Y-sort order, exact aspect ratio + alpha check)
  const hitTestInstance = (nx: number, ny: number): PlacedInstance | null => {
    const defMap = new Map(spriteDefs.map((d) => [d.kind, d]));
    const sorted = [...instances].sort((a, b) => b.y - a.y);

    for (const inst of sorted) {
      const def = defMap.get(inst.kind);
      if (!def) continue;
      if (def.category === 'architecture' && !layers.architecture) continue;
      if (def.category === 'foliage' && !layers.foliage) continue;
      if (def.category === 'props' && !layers.props) continue;

      const imgUrl = inst.customUrl || def.customUrl || stylePack.sprites[inst.kind];
      const img = imgUrl ? spriteImgCacheRef.current.get(imgUrl) : null;
      const w = def.defaultWidthRatio * inst.scale;
      const h =
        img && img.naturalWidth > 0
          ? w * (img.naturalHeight / img.naturalWidth) * (STAGE_W / STAGE_H)
          : w * 1.45;
      const left = inst.x - w * def.footPivot.x;
      const right = left + w;
      const top = inst.y - h * def.footPivot.y;
      const bottom = top + h;
      if (nx < left || nx > right || ny < top || ny > bottom) continue;

      if (!img || !img.complete || img.naturalWidth === 0) {
        return inst;
      }

      // Check local 11x11 alpha neighborhood around pointer inside sprite texture
      try {
        if (!hitCanvasRef.current) {
          const c = document.createElement('canvas');
          c.width = 11;
          c.height = 11;
          hitCanvasRef.current = c;
        }
        const hctx = hitCanvasRef.current.getContext('2d', { willReadFrequently: true });
        if (hctx) {
          let u = (nx - left) / w;
          if (inst.flipX) u = 1 - u;
          const v = (ny - top) / h;
          const sx = Math.max(0, Math.min(img.naturalWidth - 1, Math.floor(u * img.naturalWidth) - 5));
          const sy = Math.max(0, Math.min(img.naturalHeight - 1, Math.floor(v * img.naturalHeight) - 5));
          const sw = Math.min(11, img.naturalWidth - sx);
          const sh = Math.min(11, img.naturalHeight - sy);
          hctx.clearRect(0, 0, 11, 11);
          hctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
          const data = hctx.getImageData(0, 0, sw, sh).data;
          let maxA = 0;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > maxA) maxA = data[i];
          }
          if (maxA >= 24) {
            return inst;
          }
          continue;
        }
      } catch {
        return inst;
      }
      return inst;
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (viewMode === 'exploded' || viewMode === 'mesh3d') {
      dragRef.current = {
        type: 'orbit',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startRotX: viewMode === 'mesh3d' ? meshOrbit.pitch : explodeTilt.rx,
        startRotZ: viewMode === 'mesh3d' ? meshOrbit.yaw : explodeTilt.rz,
      };
      if (viewMode === 'mesh3d') setMeshAutoSpin(false);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    const { x, y } = getNormCoords(e);

    if (activeTool === 'play') {
      const minY = stylePack.id === 'loft' ? 0.68 : 0.28;
      const maxY = stylePack.id === 'loft' ? 0.94 : 0.78;
      explorerRef.current.targetX = Math.min(0.92, Math.max(0.08, x));
      explorerRef.current.targetY = Math.min(maxY, Math.max(minY, y));
      explorerRef.current.rippleAge = 0;
      return;
    }

    if (activeTool === 'balls') {
      dragRef.current = {
        type: 'ball',
        startNormX: x,
        startNormY: y,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'torch') {
      torchColorIdxRef.current = (torchColorIdxRef.current + 1) % TORCH_PALETTE.length;
      return;
    }

    if (activeTool === 'water') {
      const id = `water_${Date.now()}`;
      const pts = [{ x, y }];
      onAddWaterStroke({ id, points: pts, radius: 28 });
      dragRef.current = { type: 'water', id, points: pts };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'place') {
      onPlaceInstance(activePlaceKind, x, y);
      spawnBurst(x, y);
      return;
    }

    // Select / Drag mode (also check light gizmos first if visible)
    if (overlays.showLightGizmos || activeTool === 'light') {
      for (const light of lighting.lights) {
        if (!light.enabled) continue;
        const dist = Math.hypot((x - light.x) * 1.77, y - light.y);
        if (dist < 0.045) {
          onSelectLight(light.id);
          onSelectInstance(null);
          dragRef.current = { type: 'light', id: light.id };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          return;
        }
      }
    }

    const hit = hitTestInstance(x, y);
    if (hit) {
      onSelectInstance(hit.id);
      onSelectLight(null);
      dragRef.current = {
        type: 'instance',
        id: hit.id,
        offsetX: x - hit.x,
        offsetY: y - hit.y,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } else {
      onSelectInstance(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const coords = getNormCoords(e);
    pointerNormRef.current = coords;
    setHoverPos(coords);

    const drag = dragRef.current;
    if (!drag.type) return;

    if (drag.type === 'orbit' && drag.startClientX !== undefined && drag.startClientY !== undefined) {
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      if (viewMode === 'mesh3d') {
        setMeshOrbit((prev) => ({
          ...prev,
          yaw: Math.max(-0.95, Math.min(0.95, (drag.startRotZ ?? 0) + dx * 0.0055)),
          pitch: Math.max(-0.65, Math.min(0.65, (drag.startRotX ?? 0) + dy * 0.0045)),
        }));
      } else {
        setExplodeTilt({
          rx: Math.max(18, Math.min(68, (drag.startRotX ?? 48) - dy * 0.25)),
          rz: Math.max(-45, Math.min(45, (drag.startRotZ ?? -14) + dx * 0.25)),
        });
      }
      return;
    }

    if (drag.type === 'instance' && drag.id) {
      onMoveInstance(
        drag.id,
        Math.min(0.96, Math.max(0.04, coords.x - (drag.offsetX ?? 0))),
        Math.min(0.95, Math.max(0.08, coords.y - (drag.offsetY ?? 0)))
      );
      return;
    }

    if (drag.type === 'light' && drag.id) {
      onMoveLight(drag.id, coords.x, coords.y);
      return;
    }

    if (drag.type === 'water' && drag.id && drag.points) {
      const last = drag.points[drag.points.length - 1];
      if (Math.hypot(coords.x - last.x, coords.y - last.y) > 0.012) {
        const next = [...drag.points, coords];
        drag.points = next;
        onUpdateWaterStroke(drag.id, next);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (drag.type === 'ball' && drag.startNormX !== undefined && drag.startNormY !== undefined) {
      const end = getNormCoords(e);
      const dx = end.x - drag.startNormX;
      const dy = end.y - drag.startNormY;
      const hasFlick = Math.hypot(dx, dy) > 0.015;
      const vx = hasFlick
        ? Math.max(-0.022, Math.min(0.022, dx * 0.14))
        : (Math.random() - 0.5) * 0.016;
      const vy = hasFlick
        ? Math.max(-0.026, Math.min(0.014, dy * 0.14 - 0.008))
        : -0.011 - Math.random() * 0.008;
      const floorY =
        stylePack.id === 'loft'
          ? 0.76 + Math.random() * 0.14
          : 0.58 + Math.random() * 0.18;
      const color = BALL_COLORS[ballIdSeqRef.current % BALL_COLORS.length];
      glowBallsRef.current.push({
        id: ballIdSeqRef.current++,
        x: drag.startNormX,
        y: Math.min(floorY - 0.04, drag.startNormY),
        vx,
        vy,
        floorY,
        radius: stylePack.id === 'loft' ? 14 + Math.random() * 4 : 11 + Math.random() * 3,
        color,
        trail: [],
      });
      if (glowBallsRef.current.length > 14) {
        glowBallsRef.current.shift();
      }
      onBallCountChange?.(glowBallsRef.current.length);
      spawnBurst(drag.startNormX, drag.startNormY, [color, '#FFFFFF']);
    }
    dragRef.current = { type: null };
  };

  const isExploded = viewMode === 'exploded';
  const isMesh3d = viewMode === 'mesh3d';
  const isFrameless = stylePack.cutoutSky !== false && !isExploded;

  const backdropClass =
    backdrop === 'checker'
      ? 'bg-checkerboard-dark'
      : backdrop === 'green'
      ? 'bg-[#18B058]'
      : '';

  const stageBgStyle: React.CSSProperties =
    backdrop === 'checker' || backdrop === 'green'
      ? {}
      : activeTool === 'torch' && (viewMode === 'color' || viewMode === 'mesh3d')
      ? { background: 'radial-gradient(ellipse at 50% 45%, #11131B 0%, #050609 100%)' }
      : viewMode === 'depth' || viewMode === 'normals' || viewMode === 'exploded' || viewMode === 'mesh3d'
      ? { background: 'radial-gradient(ellipse at 50% 42%, #1C202B 0%, #090B10 100%)' }
      : lighting.timePreset === 'night'
      ? { background: 'radial-gradient(ellipse at 50% 42%, #19223A 0%, #0A0D16 100%)' }
      : stylePack.id === 'loft'
      ? { background: 'radial-gradient(ellipse at 50% 38%, #26221E 0%, #151311 58%, #090807 100%)' }
      : stylePack.id === 'cyber'
      ? { background: 'radial-gradient(ellipse at 50% 45%, #171829 0%, #0B0C14 58%, #05060A 100%)' }
      : stylePack.id === 'ghibli'
      ? { background: 'radial-gradient(ellipse at 50% 32%, #9DD6FA 0%, #63ACE4 55%, #3779B8 100%)' }
      : stylePack.id === 'pixel'
      ? { background: 'radial-gradient(ellipse at 50% 38%, #47394F 0%, #261E2F 58%, #130F1A 100%)' }
      : { background: 'radial-gradient(ellipse at 50% 38%, #F2DFC5 0%, #D9B790 55%, #8D6A4E 100%)' };

  const cursorClass = isExploded || isMesh3d
    ? 'cursor-grab active:cursor-grabbing'
    : activeTool === 'place'
    ? 'cursor-crosshair'
    : activeTool === 'water'
    ? 'cursor-none'
    : 'cursor-default';

  return (
    <div
      style={stageBgStyle}
      onWheel={(e) => {
        if (!isMesh3d) return;
        setMeshOrbit((prev) => ({
          ...prev,
          zoom: Math.max(0.65, Math.min(1.65, prev.zoom - e.deltaY * 0.0008)),
        }));
      }}
      className={`relative w-full h-full flex flex-col items-center justify-center overflow-hidden select-none transition-[background] duration-700 ${backdropClass}`}
    >
      {/* Minimal Contextual Hint */}
      {(isExploded ||
        isMesh3d ||
        activeTool === 'water' ||
        activeTool === 'torch' ||
        activeTool === 'play' ||
        activeTool === 'balls') && (
        <div className="absolute top-[64px] left-1/2 -translate-x-1/2 z-20 glass-pill px-3.5 py-1 rounded-full text-[11px] font-medium text-white/85 pointer-events-none">
          {isMesh3d
            ? t.hintMesh3d
            : isExploded
            ? t.hintExploded
            : activeTool === 'play'
            ? t.hintPlay
            : activeTool === 'balls'
            ? t.hintBalls
            : activeTool === 'torch'
            ? t.hintTorch
            : t.hintWater}
        </div>
      )}

      {/* True 3D Mesh Controls Pill (xikhar-inspired!) */}
      {isMesh3d && (
        <div className="absolute bottom-[96px] left-1/2 -translate-x-1/2 z-30 glass-pill flex items-center gap-3 px-4 py-2 rounded-full text-xs text-white/90">
          <div className="flex items-center bg-white/10 p-0.5 rounded-full">
            <button
              onClick={() => setMeshPointCloud(false)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] transition cursor-pointer ${
                !meshPointCloud ? 'bg-white text-zinc-950 font-semibold' : 'text-white/70'
              }`}
            >
              {t.meshSurface}
            </button>
            <button
              onClick={() => setMeshPointCloud(true)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] transition cursor-pointer ${
                meshPointCloud ? 'bg-white text-zinc-950 font-semibold' : 'text-white/70'
              }`}
            >
              {t.meshPoints}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-white/65">{t.meshDepth}</span>
            <input
              type="range"
              min={0.12}
              max={0.85}
              step={0.02}
              value={meshDepthStrength}
              onChange={(e) => setMeshDepthStrength(Number(e.target.value))}
              className="studio-slider w-24"
            />
          </div>
          <button
            onClick={() => setMeshAutoSpin((v) => !v)}
            className={`px-2.5 py-0.5 rounded-full text-[11px] transition cursor-pointer ${
              meshAutoSpin ? 'bg-amber-400/25 text-amber-200' : 'bg-white/10 text-white/65'
            }`}
          >
            {meshAutoSpin ? t.autoSpinOn : t.autoSpinOff}
          </button>
          <button
            onClick={() => setMeshOrbit({ yaw: 0.24, pitch: 0.14, zoom: 1.04 })}
            className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] text-white/85 cursor-pointer"
          >
            {t.resetBtn}
          </button>
        </div>
      )}

      {/* Exploded Layer Spacing Control */}
      {isExploded && (
        <div className="absolute bottom-[96px] left-1/2 -translate-x-1/2 z-30 glass-pill flex items-center gap-3 px-4 py-2 rounded-full text-xs text-white/90">
          <span className="text-[11px] text-white/70">{t.layerGap}</span>
          <input
            type="range"
            min={24}
            max={96}
            value={explodeGap}
            onChange={(e) => setExplodeGap(Number(e.target.value))}
            className="studio-slider w-28"
          />
          <button
            onClick={() => setExplodeTilt({ rx: 52, rz: -18 })}
            className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] text-white/90 transition cursor-pointer"
          >
            {t.resetBtn}
          </button>
        </div>
      )}

      {/* Full-Bleed Frameless Hero 16:9 Isometric Stage Container */}
      <div className="exploded-stage-container w-full h-full flex items-center justify-center px-4 pt-14 pb-20">
        <div
          ref={wrapperRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            setHoverPos(null);
            dragRef.current = { type: null };
          }}
          style={{
            aspectRatio: '16 / 9',
            maxWidth: isExploded ? '72vw' : '96vw',
            maxHeight: isExploded ? '68vh' : '88vh',
            transform: isExploded
              ? `rotateX(${explodeTilt.rx}deg) rotateZ(${explodeTilt.rz}deg) scale(0.86)`
              : 'rotateX(0deg) rotateZ(0deg) scale(1)',
          }}
          className={`exploded-stack relative w-full ${cursorClass} ${
            isFrameless
              ? 'drop-shadow-[0_38px_64px_rgba(0,0,0,0.42)]'
              : isExploded
              ? ''
              : 'rounded-[22px] shadow-[0_32px_90px_rgba(0,0,0,0.48)] ring-1 ring-white/15'
          }`}
        >
          {/* LAYER 0: WebGL Relit Terrain Base */}
          <div
            style={{
              transform: isExploded ? `translateZ(${-explodeGap * 1.4}px)` : 'translateZ(0px)',
              opacity: layers.terrain ? 1 : 0,
            }}
            className={`exploded-layer absolute inset-0 rounded-2xl overflow-hidden ${
              isExploded ? 'ring-2 ring-amber-500/70 shadow-2xl' : ''
            }`}
          >
            <canvas
              ref={webglCanvasRef}
              width={STAGE_W}
              height={STAGE_H}
              className="w-full h-full block"
              style={{ imageRendering: stylePack.pixelated ? 'pixelated' : 'auto' }}
            />
            {isExploded && (
              <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-stone-900/85 text-amber-300 text-[11px] font-mono font-semibold backdrop-blur-xs">
                L0 · TERRAIN BASE (INPAINTED)
              </div>
            )}
          </div>

          {/* LAYER 1 (Exploded Only): PBR Normal Map Proof Slab */}
          {isExploded && (
            <div
              style={{
                transform: `translateZ(${-explodeGap * 0.45}px)`,
              }}
              className="exploded-layer absolute inset-0 rounded-2xl overflow-hidden ring-2 ring-indigo-400/75 shadow-xl opacity-50 pointer-events-none"
            >
              <img
                src={stylePack.normalUrl}
                alt="Normal Map"
                className="w-full h-full object-cover mix-blend-normal"
              />
              <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-indigo-950/88 text-indigo-200 text-[11px] font-mono font-semibold">
                L1 · TANGENT NORMAL + DEPTH PBR
              </div>
            </div>
          )}

          {/* LAYER 2: Interactive Water-Carving Layer */}
          <div
            style={{
              transform: isExploded ? `translateZ(${explodeGap * 0.45}px)` : 'translateZ(0px)',
              opacity: layers.water ? 1 : 0,
            }}
            className={`exploded-layer absolute inset-0 rounded-2xl overflow-hidden pointer-events-none ${
              isExploded ? 'ring-2 ring-sky-400/75 bg-sky-500/5' : ''
            }`}
          >
            <canvas
              ref={waterCanvasRef}
              width={STAGE_W}
              height={STAGE_H}
              className="w-full h-full block"
            />
            {isExploded && (
              <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-sky-950/85 text-sky-200 text-[11px] font-mono font-semibold">
                L2 · INTERACTIVE WATER + SHORE FLORA
              </div>
            )}
          </div>

          {/* LAYER 3: Y-Sorted RGBA Sprites + Custom AI Decomposed Layers */}
          <div
            style={{
              transform: isExploded ? `translateZ(${explodeGap * 1.4}px)` : 'translateZ(0px)',
            }}
            className={`exploded-layer absolute inset-0 rounded-2xl overflow-hidden pointer-events-none ${
              isExploded ? 'ring-2 ring-emerald-400/80 bg-emerald-500/5' : ''
            }`}
          >
            {customOverlays
              .filter((o) => o.visible)
              .map((ov) => (
                <img
                  key={ov.id}
                  src={ov.imageUrl}
                  alt={ov.name}
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                />
              ))}
            <canvas
              ref={spriteCanvasRef}
              width={STAGE_W}
              height={STAGE_H}
              className="w-full h-full block"
            />
            {isExploded && (
              <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-emerald-950/88 text-emerald-200 text-[11px] font-mono font-semibold">
                L3 · NATIVE RGBA SPRITES ({instances.length} Y-SORTED)
              </div>
            )}
          </div>

          {/* LAYER 4: Volumetric Sunbeams & Seasonal Particles */}
          <div
            style={{
              transform: isExploded ? `translateZ(${explodeGap * 2.35}px)` : 'translateZ(0px)',
              opacity: layers.atmosphere ? 1 : 0,
            }}
            className={`exploded-layer absolute inset-0 rounded-2xl overflow-hidden pointer-events-none ${
              isExploded ? 'ring-2 ring-rose-400/70 bg-amber-300/5' : ''
            }`}
          >
            <canvas
              ref={atmoCanvasRef}
              width={STAGE_W}
              height={STAGE_H}
              className="w-full h-full block"
            />
            {isExploded && (
              <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-rose-950/85 text-rose-200 text-[11px] font-mono font-semibold">
                L4 · SUNBEAMS, SMOKE & PARTICLES
              </div>
            )}
          </div>

          {/* Interactive Draggable 3D Point Light Gizmos (xikhar-inspired!) */}
          {!isExploded &&
            viewMode === 'color' &&
            (overlays.showLightGizmos || activeTool === 'light') &&
            lighting.lights
              .filter((l) => l.enabled)
              .map((light) => {
                const isSel = light.id === selectedLightId;
                return (
                  <div
                    key={light.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectLight(light.id);
                      onSelectInstance(null);
                      dragRef.current = { type: 'light', id: light.id };
                      wrapperRef.current?.setPointerCapture(e.pointerId);
                    }}
                    style={{
                      left: `${light.x * 100}%`,
                      top: `${light.y * 100}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-30 cursor-move group"
                    title={`拖拽光源：${light.name}`}
                  >
                    <div
                      className={`relative w-7 h-7 rounded-full flex items-center justify-center transition-transform ${
                        isSel ? 'scale-125' : 'group-hover:scale-115'
                      }`}
                    >
                      <span
                        className="absolute inset-0 rounded-full animate-ping opacity-30"
                        style={{ backgroundColor: light.color }}
                      />
                      <span
                        className="w-5 h-5 rounded-full border-2 border-white shadow-[0_0_16px_rgba(0,0,0,0.45)]"
                        style={{
                          backgroundColor: light.color,
                          boxShadow: `0 0 18px ${light.color}`,
                        }}
                      />
                    </div>
                    <div className="absolute top-8 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded bg-stone-900/80 text-white text-[10px] font-medium opacity-0 group-hover:opacity-100 transition pointer-events-none">
                      {light.name}
                    </div>
                  </div>
                );
              })}
        </div>
      </div>
    </div>
  );
};

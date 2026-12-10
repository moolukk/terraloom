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
import type { WorldPortal } from '../engine/skyRealms';
import { skySound } from '../engine/soundscape';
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

interface LightPulseWave {
  x: number;
  y: number;
  age: number; // 0..1
  color: string;
}

interface WaterSplashRing {
  x: number;
  y: number;
  age: number; // 0..1
}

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
  portals?: WorldPortal[];
  onEnterPortal?: (targetProjectId: string, portal: WorldPortal) => void;
  callSignal?: number;
  skyBgOverride?: string | null;
  studioOpen?: boolean;
  hideHint?: boolean;
  cameraZoom?: number;
  onChangeCameraZoom?: (zoom: number) => void;
  explorerPosRef?: React.MutableRefObject<{ x: number; y: number }>;
  paused?: boolean;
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
  portals = [],
  onEnterPortal,
  callSignal = 0,
  skyBgOverride = null,
  studioOpen = false,
  hideHint = false,
  cameraZoom = 1,
  onChangeCameraZoom,
  explorerPosRef,
  paused = false,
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
  const travelerImgRef = useRef<HTMLImageElement | null>(null);
  const lightPulsesRef = useRef<LightPulseWave[]>([]);
  const splashRingsRef = useRef<WaterSplashRing[]>([]);
  const portalCooldownRef = useRef<number>(0);
  const lastWaterDropMsRef = useRef<number>(0);
  const portalsRef = useRef<WorldPortal[]>(portals);
  portalsRef.current = portals;
  const onEnterPortalRef = useRef(onEnterPortal);
  onEnterPortalRef.current = onEnterPortal;
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;
  const targetZoomRef = useRef<number>(cameraZoom);
  targetZoomRef.current = cameraZoom;
  const followCamRef = useRef<{ zoom: number; cx: number; cy: number }>({
    zoom: cameraZoom,
    cx: 0.5,
    cy: 0.5,
  });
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
    x: 0.48,
    y: 0.56,
    vx: 0,
    vy: 0,
    facing: 1,
    walkPhase: 0,
    targetX: null,
    targetY: null,
    rippleAge: 1,
  });

  // Preload Sky-Child Traveler sprite once
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      travelerImgRef.current = img;
    };
    img.src = '/assets/shared/sky_traveler.png';
  }, []);

  // Trigger Sky-inspired golden Light Call pulse wave
  const triggerLightCall = () => {
    const ex = explorerRef.current;
    lightPulsesRef.current.push({
      x: ex.x,
      y: ex.y - 0.045,
      age: 0,
      color: '#FFE49E',
    });
    skySound.playLightCall();
    // Release gentle golden stardust motes around traveler & nearby trees
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 1.4 + Math.random() * 2.8;
      burstsRef.current.push({
        x: ex.x * STAGE_W,
        y: (ex.y - 0.04) * STAGE_H,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 0.9,
        life: 0,
        maxLife: 38 + Math.random() * 24,
        size: 2.5 + Math.random() * 2.8,
        color: i % 2 === 0 ? '#FFF4C2' : '#FFD166',
      });
    }
  };

  useEffect(() => {
    if (callSignal > 0) {
      triggerLightCall();
    }
  }, [callSignal]);

  // Reset traveler gracefully to center of island when entering a new world
  useEffect(() => {
    portalCooldownRef.current = performance.now() + 1800;
    explorerRef.current = {
      x: 0.48,
      y: 0.57,
      vx: 0,
      vy: 0,
      facing: 1,
      walkPhase: 0,
      targetX: null,
      targetY: null,
      rippleAge: 1,
    };
  }, [stylePack.id]);

  // Sync traveler coordinates back when exiting HD-2D First-Person mode
  useEffect(() => {
    if (!paused && explorerPosRef?.current) {
      explorerRef.current.x = explorerPosRef.current.x;
      explorerRef.current.y = explorerPosRef.current.y;
      explorerRef.current.targetX = null;
      explorerRef.current.targetY = null;
    }
    if (paused) {
      keysDownRef.current.clear();
    }
  }, [paused, explorerPosRef]);

  // WASD / Arrow keys + Space Light Call (always active in color mode when not paused!)
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (stateRef.current.viewMode !== 'color') return;
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        triggerLightCall();
        return;
      }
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
    type: 'instance' | 'light' | 'water' | 'orbit' | null;
    id?: string;
    offsetX?: number;
    offsetY?: number;
    points?: Array<{ x: number; y: number }>;
    startClientX?: number;
    startClientY?: number;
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
      if (pausedRef.current) {
        rafId = requestAnimationFrame(tick);
        return;
      }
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

      // Update Sky-Child Traveler movement (always present in color mode!)
      const isTravelerVisible = s.viewMode === 'color';
      if (isTravelerVisible) {
        const ex = explorerRef.current;
        const keys = keysDownRef.current;
        let ix = 0;
        let iy = 0;
        if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
        if (keys.has('d') || keys.has('arrowright')) ix += 1;
        if (keys.has('w') || keys.has('arrowup')) iy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) iy += 1;

        const speed = 0.0044;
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
            ex.vx = (dx / dist) * speed * 1.15;
            ex.vy = (dy / dist) * speed * 1.28;
          }
        } else {
          ex.vx *= 0.74;
          ex.vy *= 0.74;
        }

        // Keep traveler gracefully within floating island diamond bounds
        const nx = Math.min(0.84, Math.max(0.16, ex.x + ex.vx));
        const ny = Math.min(0.78, Math.max(0.25, ex.y + ex.vy));
        ex.x = nx;
        ex.y = ny;

        if (Math.abs(ex.vx) > 0.0004) ex.facing = ex.vx >= 0 ? 1 : -1;
        const movingSpd = Math.hypot(ex.vx, ex.vy);
        if (movingSpd > 0.0005) {
          ex.walkPhase += 0.22;
          // Soft stardust cape trail motes while gliding
          if (frame % 4 === 0) {
            burstsRef.current.push({
              x: (ex.x - ex.facing * 0.012) * STAGE_W + (Math.random() - 0.5) * 8,
              y: (ex.y - 0.035) * STAGE_H + (Math.random() - 0.5) * 6,
              vx: -ex.vx * 18 + (Math.random() - 0.5) * 0.4,
              vy: -0.35 - Math.random() * 0.45,
              life: 0,
              maxLife: 24 + Math.random() * 14,
              size: 1.8 + Math.random() * 2.2,
              color: Math.random() > 0.4 ? '#FFF2B8' : '#FFD166',
            });
          }

          // Check if stepping across any carved river -> water splash ripples + soft drop chime!
          let inWater = false;
          for (const stroke of s.waterStrokes) {
            for (const wp of stroke.points) {
              if (Math.hypot((ex.x - wp.x) * 1.77, ex.y - wp.y) < 0.042) {
                inWater = true;
                break;
              }
            }
            if (inWater) break;
          }
          if (inWater && frame % 9 === 0) {
            splashRingsRef.current.push({ x: ex.x, y: ex.y, age: 0 });
            if (now - lastWaterDropMsRef.current > 240) {
              lastWaterDropMsRef.current = now;
              skySound.playWaterDrop();
            }
          }
        }
        ex.rippleAge = Math.min(1, ex.rippleAge + 0.032);
        if (explorerPosRef) {
          explorerPosRef.current = { x: ex.x, y: ex.y };
        }

        // Smooth Zoom-In Follow Camera (1.0x full island <-> 2.8x close-up follow on Sky-Child!)
        if (wrapperRef.current && s.viewMode === 'color') {
          const fc = followCamRef.current;
          const tz = Math.max(1, Math.min(2.8, targetZoomRef.current));
          fc.zoom += (tz - fc.zoom) * 0.12;
          const followWeight = Math.min(1, Math.max(0, (fc.zoom - 1.02) / 0.55));
          const clampedX = Math.max(0.16, Math.min(0.84, ex.x));
          const clampedY = Math.max(0.22, Math.min(0.76, ex.y - 0.03));
          const goalCx = 0.5 + (clampedX - 0.5) * followWeight;
          const goalCy = 0.5 + (clampedY - 0.5) * followWeight;
          fc.cx += (goalCx - fc.cx) * 0.1;
          fc.cy += (goalCy - fc.cy) * 0.1;
          if (fc.zoom > 1.005) {
            const dxPct = (0.5 - fc.cx) * 100 * followWeight;
            const dyPct = (0.5 - fc.cy) * 100 * followWeight;
            wrapperRef.current.style.transform = `scale(${fc.zoom.toFixed(4)}) translate3d(${dxPct.toFixed(3)}%, ${dyPct.toFixed(3)}%, 0px)`;
          } else {
            wrapperRef.current.style.transform = 'rotateX(0deg) rotateZ(0deg) scale(1)';
          }
        }

        // Check if traveler walked into an active edge Sky-Portal!
        if (now > portalCooldownRef.current && portalsRef.current.length > 0 && onEnterPortalRef.current) {
          for (const portal of portalsRef.current) {
            const pDist = Math.hypot((ex.x - portal.x) * 1.5, ex.y - portal.y);
            if (pDist < 0.048) {
              portalCooldownRef.current = now + 2200;
              ex.targetX = null;
              ex.targetY = null;
              skySound.playPortalShift();
              onEnterPortalRef.current(portal.targetProjectId, portal);
              break;
            }
          }
        }
      }

      // Advance Light Call pulse waves & water splash rings
      for (let i = lightPulsesRef.current.length - 1; i >= 0; i--) {
        lightPulsesRef.current[i].age += 0.014;
        if (lightPulsesRef.current[i].age >= 1) lightPulsesRef.current.splice(i, 1);
      }
      for (let i = splashRingsRef.current.length - 1; i >= 0; i--) {
        splashRingsRef.current[i].age += 0.028;
        if (splashRingsRef.current[i].age >= 1) splashRingsRef.current.splice(i, 1);
      }

      // Collect real-time WebGL point lights bound to Sky-Child starlight + Portals + glowing sprites!
      const defMapForLights = new Map(s.spriteDefs.map((d) => [d.kind, d]));
      const boundLights: LightingState['lights'] = [];
      if (isTravelerVisible) {
        const ex = explorerRef.current;
        const activePulse = lightPulsesRef.current[lightPulsesRef.current.length - 1];
        const callBoost = activePulse ? Math.sin(activePulse.age * Math.PI) * 1.25 : 0;
        boundLights.push({
          id: 'bound_sky_traveler',
          name: 'Sky Traveler',
          x: Math.min(0.98, Math.max(0.02, ex.x)),
          y: Math.min(0.98, Math.max(0.02, ex.y - 0.045)),
          z: 0.14,
          color: '#FFE099',
          intensity: 1.15 + callBoost,
          radius: 0.25 + callBoost * 0.16,
          enabled: true,
        });
      }
      for (const p of portalsRef.current.slice(0, 2)) {
        boundLights.push({
          id: `bound_portal_${p.id}`,
          name: p.labelEn,
          x: p.x,
          y: p.y - 0.03,
          z: 0.14,
          color: p.color,
          intensity: 0.85 + Math.sin(timeSec * 2.4) * 0.18,
          radius: 0.20,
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

          // Helper to draw Y-sorted Sky-Child Traveler sprite (Sky: Children of the Light inspired!)
          let explorerDrawn = !isTravelerVisible;
          const drawExplorer = () => {
            if (explorerDrawn) return;
            explorerDrawn = true;
            const ex = explorerRef.current;
            const pShiftX = parallaxRef.current.x * s.lighting.depthParallax * (ex.y - 0.35) * 14;
            const pShiftY = parallaxRef.current.y * s.lighting.depthParallax * (ex.y - 0.35) * 8;
            const px = ex.x * STAGE_W + pShiftX;
            const py = ex.y * STAGE_H + pShiftY;
            const isMoving = Math.hypot(ex.vx, ex.vy) > 0.0005;
            const hoverBob = isMoving
              ? Math.abs(Math.sin(ex.walkPhase)) * 7 + 3
              : Math.sin(timeSec * 2.4) * 2.2;
            const lean = isMoving ? ex.facing * 0.06 : Math.sin(timeSec * 1.6) * 0.015;

            // Tap-to-walk target golden ripple ring on ground
            if (ex.targetX !== null && ex.targetY !== null && ex.rippleAge < 1) {
              const tx = ex.targetX * STAGE_W;
              const ty = ex.targetY * STAGE_H;
              ctx.save();
              ctx.strokeStyle = `rgba(255, 224, 140, ${(1 - ex.rippleAge) * 0.9})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(tx, ty, 8 + ex.rippleAge * 26, 3.5 + ex.rippleAge * 11, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            // Water splash ripple rings underfoot
            for (const sp of splashRingsRef.current) {
              ctx.save();
              ctx.strokeStyle = `rgba(210, 245, 255, ${(1 - sp.age) * 0.85})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(
                sp.x * STAGE_W,
                sp.y * STAGE_H,
                8 + sp.age * 30,
                3.5 + sp.age * 13,
                0,
                0,
                Math.PI * 2
              );
              ctx.stroke();
              ctx.restore();
            }

            ctx.save();
            ctx.translate(px, py);

            // Soft grounded shadow
            ctx.fillStyle = 'rgba(26, 20, 14, 0.26)';
            ctx.beginPath();
            ctx.ellipse(0, 2, 16, 6, 0, 0, Math.PI * 2);
            ctx.fill();

            // Warm starlight halo around the Sky-Child's cape
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            const aura = ctx.createRadialGradient(0, -34 - hoverBob, 4, 0, -34 - hoverBob, 62);
            aura.addColorStop(0, 'rgba(255, 236, 175, 0.52)');
            aura.addColorStop(0.45, 'rgba(255, 205, 118, 0.2)');
            aura.addColorStop(1, 'rgba(255, 190, 90, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(0, -34 - hoverBob, 62, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            ctx.translate(0, -hoverBob);
            ctx.rotate(lean);
            // Sky-Child sprite naturally faces slightly right; flip when heading left
            if (ex.facing < 0) ctx.scale(-1, 1);

            const tImg = travelerImgRef.current;
            if (tImg && tImg.complete && tImg.naturalWidth > 0) {
              const drawH = 74;
              const drawW = drawH * (tImg.naturalWidth / tImg.naturalHeight);
              ctx.drawImage(tImg, -drawW * 0.5, -drawH * 0.96, drawW, drawH);
            } else {
              // Graceful fallback silhouette before image finishes decoding
              ctx.fillStyle = '#F6D38B';
              ctx.beginPath();
              ctx.arc(0, -30, 14, 0, Math.PI * 2);
              ctx.fill();
            }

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

            // Warm glowing lamp/window halo — wakes up brightly when Sky-Child approaches or emits Light Call!
            const distToTraveler = Math.hypot((inst.x - explorerRef.current.x) * 1.6, inst.y - explorerRef.current.y);
            const nearTraveler = isTravelerVisible && distToTraveler < 0.22;
            const pulseHit = lightPulsesRef.current.some((lp) => {
              const d = Math.hypot((inst.x - lp.x) * 1.5, inst.y - lp.y);
              return Math.abs(d - lp.age * 0.65) < 0.14;
            });
            if (
              def.glowOffset &&
              (def.glowOffset.emitPointLight || nearTraveler || pulseHit || isNightOrSunset || s.lighting.relightStrength > 0.55)
            ) {
              const gx = ox + drawW * def.glowOffset.x;
              const gy = oy + drawH * def.glowOffset.y;
              const boost = pulseHit ? 1.55 : nearTraveler ? 1.25 : 1.0;
              const r =
                def.glowOffset.radius *
                inst.scale *
                boost *
                (s.lighting.timePreset === 'night' ? 1.35 : def.glowOffset.emitPointLight ? 1.1 : 0.85);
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

          // Draw Ethereal Sky-Portals on top of foreground sprites so destination gates & labels are always clear!
          if (isTravelerVisible && portalsRef.current.length > 0) {
            for (const portal of portalsRef.current) {
              const pShiftX = parallaxRef.current.x * s.lighting.depthParallax * (portal.y - 0.35) * 14;
              const pShiftY = parallaxRef.current.y * s.lighting.depthParallax * (portal.y - 0.35) * 8;
              const px = portal.x * STAGE_W + pShiftX;
              const py = portal.y * STAGE_H + pShiftY;
              const pulse = 0.88 + Math.sin(timeSec * 3.1 + portal.x * 10) * 0.12;
              const exDist = Math.hypot((explorerRef.current.x - portal.x) * 1.5, explorerRef.current.y - portal.y);
              const nearBoost = Math.max(0, 1 - exDist / 0.22);

              ctx.save();
              ctx.translate(px, py);

              // Ground luminous ring
              ctx.globalCompositeOperation = 'screen';
              const gRing = ctx.createRadialGradient(0, 0, 2, 0, 0, 34 * pulse);
              gRing.addColorStop(0, `${portal.color}CC`);
              gRing.addColorStop(0.5, `${portal.color}44`);
              gRing.addColorStop(1, `${portal.color}00`);
              ctx.fillStyle = gRing;
              ctx.beginPath();
              ctx.ellipse(0, 0, 34 * pulse, 14 * pulse, 0, 0, Math.PI * 2);
              ctx.fill();

              // Vertical shimmering Sky-Gate arch beam
              const archGrad = ctx.createLinearGradient(0, 0, 0, -68);
              archGrad.addColorStop(0, `${portal.color}CC`);
              archGrad.addColorStop(0.45, '#FFFFFFAA');
              archGrad.addColorStop(1, `${portal.color}00`);
              ctx.fillStyle = archGrad;
              ctx.beginPath();
              ctx.ellipse(0, -24, 15 + nearBoost * 5, 32 + nearBoost * 6, 0, 0, Math.PI * 2);
              ctx.fill();

              // Crisp inner glowing star diamond
              ctx.fillStyle = '#FFFFFF';
              ctx.beginPath();
              const sy = -28 + Math.sin(timeSec * 3.6 + portal.y * 8) * 4;
              const sr = 6 + nearBoost * 3;
              ctx.moveTo(0, sy - sr * 1.4);
              ctx.lineTo(sr, sy);
              ctx.lineTo(0, sy + sr * 1.4);
              ctx.lineTo(-sr, sy);
              ctx.closePath();
              ctx.fill();

              // Subtle floating destination label
              ctx.globalCompositeOperation = 'source-over';
              const label = `→ ${langRef.current === 'en' ? portal.labelEn : portal.labelZh}`;
              ctx.font = '600 11px Inter, Noto Sans SC, sans-serif';
              const tw = ctx.measureText(label).width;
              const pillW = tw + 18;
              ctx.fillStyle = `rgba(15, 18, 28, ${(0.64 + nearBoost * 0.24).toFixed(2)})`;
              ctx.beginPath();
              ctx.roundRect(-pillW / 2, -76, pillW, 22, 11);
              ctx.fill();
              ctx.strokeStyle = `${portal.color}BB`;
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.fillStyle = '#FFFFFF';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(label, 0, -65);
              ctx.restore();
            }
          }

          // Render expanding Sky: Children of the Light golden Light-Call shockwave rings!
          if (lightPulsesRef.current.length > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            for (const lp of lightPulsesRef.current) {
              const lx = lp.x * STAGE_W;
              const ly = lp.y * STAGE_H;
              const maxR = 460;
              const r = 18 + Math.pow(lp.age, 0.72) * maxR;
              const alpha = Math.pow(1 - lp.age, 1.4);

              // Translucent luminous sphere fill
              const fillGrad = ctx.createRadialGradient(lx, ly, r * 0.62, lx, ly, r);
              fillGrad.addColorStop(0, 'rgba(255, 236, 170, 0)');
              fillGrad.addColorStop(0.84, `rgba(255, 236, 175, ${(alpha * 0.32).toFixed(3)})`);
              fillGrad.addColorStop(0.96, `rgba(255, 250, 224, ${(alpha * 0.75).toFixed(3)})`);
              fillGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
              ctx.fillStyle = fillGrad;
              ctx.beginPath();
              ctx.arc(lx, ly, r, 0, Math.PI * 2);
              ctx.fill();

              // Crisp outer ring
              ctx.strokeStyle = `rgba(255, 248, 214, ${(alpha * 0.85).toFixed(3)})`;
              ctx.lineWidth = 2.4 * (1 - lp.age * 0.5);
              ctx.beginPath();
              ctx.arc(lx, ly, r * 0.96, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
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

    if (activeTool === 'walk') {
      // Check if clicking directly on a Sky-Portal
      for (const portal of portals) {
        if (Math.hypot((x - portal.x) * 1.5, y - (portal.y - 0.03)) < 0.065) {
          explorerRef.current.targetX = portal.x;
          explorerRef.current.targetY = portal.y;
          explorerRef.current.rippleAge = 0;
          return;
        }
      }
      explorerRef.current.targetX = Math.min(0.84, Math.max(0.16, x));
      explorerRef.current.targetY = Math.min(0.78, Math.max(0.25, y));
      explorerRef.current.rippleAge = 0;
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
      skySound.playSprout();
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

  const handlePointerUp = () => {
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
      : skyBgOverride
      ? { background: skyBgOverride }
      : lighting.timePreset === 'night'
      ? { background: 'radial-gradient(ellipse at 50% 42%, #1E2949 0%, #0D1224 100%)' }
      : stylePack.id === 'cyber'
      ? { background: 'radial-gradient(ellipse at 50% 45%, #171829 0%, #0B0C14 58%, #05060A 100%)' }
      : stylePack.id === 'ghibli'
      ? { background: 'radial-gradient(ellipse at 50% 30%, #BCE3FF 0%, #73B6EA 52%, #3D7EC0 100%)' }
      : stylePack.id === 'pixel'
      ? { background: 'radial-gradient(ellipse at 50% 38%, #47394F 0%, #261E2F 58%, #130F1A 100%)' }
      : { background: 'radial-gradient(ellipse at 50% 34%, #FBE7C8 0%, #DFB98E 54%, #947259 100%)' };

  const cursorClass = isExploded || isMesh3d
    ? 'cursor-grab active:cursor-grabbing'
    : activeTool === 'place'
    ? 'cursor-crosshair'
    : activeTool === 'water'
    ? 'cursor-none'
    : 'cursor-pointer';

  return (
    <div
      style={stageBgStyle}
      onWheel={(e) => {
        if (isMesh3d) {
          setMeshOrbit((prev) => ({
            ...prev,
            zoom: Math.max(0.65, Math.min(1.65, prev.zoom - e.deltaY * 0.0008)),
          }));
          return;
        }
        if (viewMode === 'color' && onChangeCameraZoom) {
          const next = Math.max(1, Math.min(2.8, Number((cameraZoom - e.deltaY * 0.0014).toFixed(2))));
          if (next !== cameraZoom) onChangeCameraZoom(next);
        }
      }}
      className={`relative w-full h-full flex flex-col items-center justify-center overflow-hidden select-none transition-[background] duration-1000 ${backdropClass}`}
    >
      {/* Dreamy Sky: Children of the Light drifting cloud wisps behind the floating island */}
      {backdrop === 'paper' && viewMode === 'color' && stylePack.id !== 'cyber' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-0 opacity-65">
          <div className="sky-cloud sky-cloud-1" />
          <div className="sky-cloud sky-cloud-2" />
          <div className="sky-cloud sky-cloud-3" />
        </div>
      )}

      {/* Soft storybook edge vignette when zoomed in close */}
      {viewMode === 'color' && cameraZoom > 1.2 && (
        <div
          className="pointer-events-none absolute inset-0 z-15 transition-opacity duration-500"
          style={{
            opacity: Math.min(0.85, (cameraZoom - 1.2) / 1.1),
            background:
              'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 52%, rgba(16,12,10,0.42) 100%)',
          }}
        />
      )}

      {/* Subtle Poetic Contextual Hint — smoothly yields to active toast and shifts down only when Studio bar is open */}
      {!hideHint && (
        <div
          className={`absolute ${
            studioOpen ? 'top-[62px]' : 'top-4'
          } left-1/2 -translate-x-1/2 z-20 glass-pill px-3.5 py-1.5 rounded-full text-[11px] font-medium text-white/85 pointer-events-none transition-all duration-200`}
        >
          {isMesh3d
            ? t.hintMesh3d
            : isExploded
            ? t.hintExploded
            : activeTool === 'walk'
            ? t.hintWalk
            : activeTool === 'select'
            ? t.hintArrange
            : activeTool === 'torch'
            ? t.hintTorch
            : activeTool === 'water'
            ? t.hintWater
            : t.hintWalk}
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

import React, { useEffect, useRef, useState } from 'react';
import { Compass, Eye, Feather, Minimize2, Sparkles, User, Wand2 } from 'lucide-react';
import type {
  LightingState,
  PlacedInstance,
  SpriteDefinition,
  StylePack,
  WaterStroke,
} from '../types/world';
import type { WorldPortal } from '../engine/skyRealms';
import {
  blendSkyPalette,
  CHUNK_SIZE,
  generateChunkData,
  getAllOpenWorldSpriteUrls,
  InfiniteSkyWorldRenderer,
  projectPoint3D,
  sampleBiomeWeights,
  sampleOpenWorldHeight,
  sampleRiverMask,
  type BiomeId,
  type OpenWorldPulse,
  type StreamedProp,
  type WorldLandmark,
} from '../engine/infiniteSkyWorld';
import { skySound } from '../engine/soundscape';
import { COPY, type Lang } from '../i18n';

interface FirstPersonStageProps {
  stylePack: StylePack;
  spriteDefs: SpriteDefinition[];
  instances: PlacedInstance[];
  lighting: LightingState;
  waterStrokes: WaterStroke[];
  windEnabled: boolean;
  windStrength: number;
  portals: WorldPortal[];
  explorerPosRef: React.MutableRefObject<{ x: number; y: number }>;
  callSignal: number;
  onEnterPortal: (targetProjectId: string, portal: WorldPortal) => void;
  onConjureNewSpace: () => void;
  onTriggerLightCall: () => void;
  onExit: () => void;
  hideHint?: boolean;
  lang: Lang;
}

interface AirParticle {
  wx: number;
  wy: number;
  wz: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  phase: number;
  color: string;
}

function toOriginBiome(styleId: string): BiomeId {
  if (styleId === 'ghibli' || styleId === 'pixel' || styleId === 'cyber') return styleId;
  return 'autumn';
}

const BIOME_BADGE: Record<BiomeId, { en: string; zh: string }> = {
  autumn: { en: 'Autumn Windmill Valley', zh: '暖秋风车谷' },
  ghibli: { en: 'Sakura Highlands', zh: '樱风花海高台' },
  pixel: { en: 'Starlight Meadows', zh: '星尘萤火原野' },
  cyber: { en: 'Neon Cloud District', zh: '霓虹云端城区' },
};

export const FirstPersonStage: React.FC<FirstPersonStageProps> = ({
  stylePack,
  lighting,
  windEnabled,
  windStrength,
  callSignal,
  onConjureNewSpace,
  onTriggerLightCall,
  onExit,
  hideHint = false,
  lang,
}) => {
  const t = COPY[lang];
  const webglRef = useRef<HTMLCanvasElement>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<InfiniteSkyWorldRenderer | null>(null);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const aspectMapRef = useRef<Map<string, number>>(new Map());
  const travelerImgRef = useRef<HTMLImageElement | null>(null);
  const chunkCacheRef = useRef<Map<string, { props: StreamedProp[]; landmark: WorldLandmark | null }>>(
    new Map()
  );

  const [perspective, setPerspective] = useState<'first' | 'third'>('first');
  const perspectiveRef = useRef<'first' | 'third'>('first');
  perspectiveRef.current = perspective;

  const [worldSeed, setWorldSeed] = useState<number>(1042);
  const worldSeedRef = useRef<number>(1042);
  worldSeedRef.current = worldSeed;

  const [isGlidingUi, setIsGlidingUi] = useState<boolean>(false);
  const [hudStatus, setHudStatus] = useState<{ biome: BiomeId; alt: number }>({
    biome: toOriginBiome(stylePack.id),
    alt: 0,
  });

  // Infinite world player state in meters (starts at (0, 2) looking straight down the avenue into the Hero Town!)
  const playerRef = useRef<{
    wx: number;
    wy: number;
    wz: number;
    vy: number;
    yaw: number;
    pitch: number;
    gliding: boolean;
    glideBoost: boolean;
    walkPhase: number;
    diveStart: number;
    camBlendThird: number;
  }>({
    wx: 0,
    wy: 2.0,
    wz: 1.5,
    vy: 0,
    yaw: 0.0, // Looking straight north (-Z) into the bustling Hillside Town & Windmill Spire!
    pitch: -0.02,
    gliding: false,
    glideBoost: false,
    walkPhase: 0,
    diveStart: performance.now(),
    camBlendThird: 0,
  });

  const keysRef = useRef<Set<string>>(new Set());
  const dragLookRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const activePulseRef = useRef<{ wx: number; wz: number; age: number } | null>(null);
  const particlesRef = useRef<AirParticle[]>([]);
  const landmarkBoxesRef = useRef<
    Array<{ lm: WorldLandmark; x: number; y: number; w: number; h: number }>
  >([]);
  const lastWaterDropRef = useRef<number>(0);

  const stateRef = useRef({
    originBiome: toOriginBiome(stylePack.id),
    lighting,
    windEnabled,
    windStrength,
    lang,
  });
  stateRef.current = {
    originBiome: toOriginBiome(stylePack.id),
    lighting,
    windEnabled,
    windStrength,
    lang,
  };

  // Preload Sky-Child + ALL 4 biome sprite libraries so seamless biome travel & sister towns render immediately!
  useEffect(() => {
    const tr = new Image();
    tr.crossOrigin = 'anonymous';
    tr.onload = () => {
      travelerImgRef.current = tr;
    };
    tr.src = '/assets/shared/sky_traveler.png';

    const allUrls = getAllOpenWorldSpriteUrls();
    allUrls.forEach((url) => {
      if (imgCacheRef.current.has(url)) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        imgCacheRef.current.set(url, img);
        if (img.naturalWidth > 0) {
          aspectMapRef.current.set(url, img.naturalHeight / img.naturalWidth);
          // Clear chunk cache once aspects arrive so heights match exact sprite proportions
          chunkCacheRef.current.clear();
        }
      };
      img.src = url;
    });
  }, []);

  // Reset chunks & spawn overlooking the hero town whenever starting world or seed changes
  useEffect(() => {
    chunkCacheRef.current.clear();
    const seed = worldSeedRef.current;
    const h0 = sampleOpenWorldHeight(0, 1.5, seed);
    playerRef.current.wx = 0;
    playerRef.current.wz = 1.5;
    playerRef.current.wy = h0;
    playerRef.current.vy = 0;
    playerRef.current.yaw = 0.0;
    playerRef.current.pitch = -0.02;
    playerRef.current.gliding = false;
    playerRef.current.glideBoost = false;
    setIsGlidingUi(false);
  }, [stylePack.id, worldSeed]);

  // Seed atmospheric 3D petals / autumn leaves / stardust
  useEffect(() => {
    const palette =
      stylePack.id === 'ghibli'
        ? ['#FFD4E5', '#FFB0CF', '#FFFFFF']
        : stylePack.id === 'pixel'
        ? ['#FFF3A6', '#A7F3D0', '#E9D5FF']
        : stylePack.id === 'cyber'
        ? ['#7DD3FC', '#F472B6', '#C4B5FD']
        : ['#FFF1B8', '#FF9F43', '#EE5253', '#FDCB6E'];

    const list: AirParticle[] = [];
    for (let i = 0; i < 95; i++) {
      list.push({
        wx: (Math.random() - 0.5) * 65,
        wy: 1.5 + Math.random() * 18,
        wz: (Math.random() - 0.5) * 65,
        vx: (Math.random() - 0.35) * 0.9,
        vy: -0.55 - Math.random() * 0.65,
        vz: (Math.random() - 0.5) * 0.7,
        size: 3.2 + Math.random() * 4.5,
        phase: Math.random() * Math.PI * 2,
        color: palette[i % palette.length],
      });
    }
    particlesRef.current = list;
  }, [stylePack.id]);

  // Launch 3D Light Call shockwave across 45 meters of hills & towns
  const launchLightCall = () => {
    const pl = playerRef.current;
    activePulseRef.current = { wx: pl.wx, wz: pl.wz, age: 0 };
    skySound.playLightCall();
  };

  useEffect(() => {
    if (callSignal > 0) {
      launchLightCall();
    }
  }, [callSignal]);

  // Launch / toggle Sky-style Golden Wing Gliding Flight!
  const toggleGlideFlight = () => {
    const pl = playerRef.current;
    if (!pl.gliding) {
      pl.gliding = true;
      pl.glideBoost = true;
      pl.vy = Math.max(pl.vy, 9.2);
      setIsGlidingUi(true);
      launchLightCall();
    } else {
      pl.glideBoost = !pl.glideBoost;
      if (pl.glideBoost) {
        pl.vy = Math.max(pl.vy, 7.5);
        skySound.playLightCall();
      }
    }
  };

  // Init WebGL Infinite World Renderer
  useEffect(() => {
    const canvas = webglRef.current;
    if (!canvas) return;
    const renderer = new InfiniteSkyWorldRenderer(canvas);
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Keyboard controls: WASD walk, Shift sprint, Space jump/glide + Light Call, C Light Call, F toggle flight
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }
      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        const pl = playerRef.current;
        const ground = sampleOpenWorldHeight(pl.wx, pl.wz, worldSeedRef.current);
        if (pl.wy - ground < 0.6) {
          // Graceful Sky leap + golden Light Call ripple!
          pl.vy = 8.4;
          launchLightCall();
        } else {
          // Mid-air Space unfolds Golden Wings & flaps upward!
          pl.gliding = true;
          pl.vy = Math.max(pl.vy + 4.8, 7.2);
          setIsGlidingUi(true);
          skySound.playLightCall();
        }
        keysRef.current.add('space');
        return;
      }
      if (k === 'c') {
        e.preventDefault();
        launchLightCall();
        return;
      }
      if (k === 'f') {
        e.preventDefault();
        toggleGlideFlight();
        return;
      }
      if (['w', 'a', 's', 'd', 'q', 'e', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysRef.current.add(k);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        keysRef.current.delete('space');
        return;
      }
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // Main 60 FPS Infinite Open-World Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const resize = () => {
      const wCanvas = webglRef.current;
      const hCanvas = hudCanvasRef.current;
      if (!wCanvas || !hCanvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(1, Math.floor(window.innerWidth * dpr));
      const ch = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (wCanvas.width !== cw || wCanvas.height !== ch) {
        wCanvas.width = cw;
        wCanvas.height = ch;
      }
      if (hCanvas.width !== cw || hCanvas.height !== ch) {
        hCanvas.width = cw;
        hCanvas.height = ch;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;
      const timeSec = now * 0.001;
      resize();

      const s = stateRef.current;
      const seed = worldSeedRef.current;
      const pl = playerRef.current;
      const keys = keysRef.current;

      if (keys.has('q')) pl.yaw -= 1.6 * dt;
      if (keys.has('e')) pl.yaw += 1.6 * dt;

      let fwd = 0;
      let strafe = 0;
      if (keys.has('w') || keys.has('arrowup')) fwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
      if (keys.has('d') || keys.has('arrowright')) strafe += 1;
      if (keys.has('a') || keys.has('arrowleft')) strafe -= 1;

      const sprinting = keys.has('shift');
      const holdingSpace = keys.has('space');

      // Forward auto-cruise gently when gliding even if only steering!
      if (pl.gliding && fwd === 0) {
        fwd = 0.72;
      }

      const moving = Math.hypot(fwd, strafe) > 0.01;
      if (moving) {
        const len = Math.hypot(fwd, strafe);
        fwd /= len;
        strafe /= len;
        const speed = pl.gliding ? (sprinting ? 26.0 : 19.5) : sprinting ? 14.5 : 8.8;
        pl.wx += (Math.sin(pl.yaw) * fwd + Math.cos(pl.yaw) * strafe) * speed * dt;
        pl.wz += (-Math.cos(pl.yaw) * fwd + Math.sin(pl.yaw) * strafe) * speed * dt;
        if (!pl.gliding) {
          pl.walkPhase += dt * (sprinting ? 11.5 : 8.2);
          // Water splash chime when crossing shallow valley streams!
          if (sampleRiverMask(pl.wx, pl.wz, seed) > 0.55 && now - lastWaterDropRef.current > 320) {
            lastWaterDropRef.current = now;
            skySound.playWaterDrop();
          }
        }
      }

      // Vertical physics: grounded walk OR Sky-style soaring & gentle wing glide!
      const groundH = sampleOpenWorldHeight(pl.wx, pl.wz, seed);
      if (pl.gliding || pl.wy > groundH + 0.05 || pl.vy > 0) {
        if (pl.gliding && (holdingSpace || pl.glideBoost)) {
          // Gentle thermal updraft keeping altitude aloft (~12m-26m above hills)
          const targetAlt = groundH + 15.0 + pl.pitch * 18.0;
          const lift = Math.max(-2.5, Math.min(8.5, (targetAlt - pl.wy) * 1.6));
          pl.vy += (lift - pl.vy) * Math.min(1, dt * 3.5);
          if (pl.wy > groundH + 28) pl.vy = Math.min(pl.vy, 0);
        } else if (pl.gliding) {
          // Graceful gliding descent
          pl.vy = Math.max(-2.4, pl.vy - 4.2 * dt);
        } else {
          // Normal gravity
          pl.vy -= 18.5 * dt;
        }
        pl.wy += pl.vy * dt;
        if (pl.wy <= groundH) {
          pl.wy = groundH;
          pl.vy = 0;
          if (pl.gliding) {
            pl.gliding = false;
            pl.glideBoost = false;
            setIsGlidingUi(false);
          }
        }
      } else {
        pl.wy = groundH;
      }

      // Stream visible 9x9 chunks (252m x 252m around player!)
      const pCx = Math.floor(pl.wx / CHUNK_SIZE);
      const pCz = Math.floor(pl.wz / CHUNK_SIZE);
      const activeProps: StreamedProp[] = [];
      const activeLandmarks: WorldLandmark[] = [];
      const cache = chunkCacheRef.current;

      for (let dz = -4; dz <= 4; dz++) {
        for (let dx = -4; dx <= 4; dx++) {
          const cx = pCx + dx;
          const cz = pCz + dz;
          const key = `${cx}_${cz}`;
          let entry = cache.get(key);
          if (!entry) {
            entry = generateChunkData(cx, cz, s.originBiome, seed, aspectMapRef.current);
            cache.set(key, entry);
          }
          for (let i = 0; i < entry.props.length; i++) {
            activeProps.push(entry.props[i]);
          }
          if (entry.landmark) activeLandmarks.push(entry.landmark);
        }
      }

      // Keep cache bounded cleanly even if player flies 10km away
      if (cache.size > 220) {
        for (const k of cache.keys()) {
          const [kx, kz] = k.split('_').map(Number);
          if (Math.abs(kx - pCx) > 6 || Math.abs(kz - pCz) > 6) {
            cache.delete(k);
          }
        }
      }

      // Advance Light-Call shockwave (sweeps 48m across the hills!)
      let pulseParam: OpenWorldPulse | null = null;
      if (activePulseRef.current) {
        activePulseRef.current.age += dt * 0.65;
        if (activePulseRef.current.age >= 1) {
          activePulseRef.current = null;
        } else {
          const age = activePulseRef.current.age;
          pulseParam = {
            wx: activePulseRef.current.wx,
            wz: activePulseRef.current.wz,
            radius: 1.0 + Math.pow(age, 0.78) * 48.0,
            alpha: Math.pow(1 - age, 1.3),
          };
        }
      }

      // Live biome weights at player's exact position -> seamlessly morphs sky & fog as you travel!
      const bw = sampleBiomeWeights(pl.wx, pl.wz, s.originBiome, seed);
      const sky = blendSkyPalette(bw, s.lighting.timePreset);

      hudTick++;
      if (hudTick % 12 === 0) {
        const alt = Math.max(0, Math.round(pl.wy - groundH));
        setHudStatus((prev) =>
          prev.biome === bw.dominant && prev.alt === alt ? prev : { biome: bw.dominant, alt }
        );
      }

      // Smooth Dive-In swoop (0 -> 1 over 0.9s) + 1st <-> Over-Shoulder blend
      const rawDive = Math.min(1, (now - pl.diveStart) / 900);
      const diveEase = 1 - Math.pow(1 - rawDive, 3);
      const targetThird = perspectiveRef.current === 'third' ? 1 : 0;
      pl.camBlendThird += (targetThird - pl.camBlendThird) * 0.12;

      const walkBob =
        moving && !pl.gliding ? Math.sin(pl.walkPhase) * 0.08 : Math.sin(timeSec * 1.8) * 0.02;
      const backDist = pl.camBlendThird * (pl.gliding ? 5.6 : 4.2);
      const targetEyeX = pl.wx - Math.sin(pl.yaw) * backDist;
      const targetEyeY =
        pl.wy + 1.85 + pl.camBlendThird * (pl.gliding ? 1.8 : 1.15) + walkBob * (1 - pl.camBlendThird * 0.6);
      const targetEyeZ = pl.wz + Math.cos(pl.yaw) * backDist;

      const startEyeX = pl.wx;
      const startEyeY = pl.wy + 24.0;
      const startEyeZ = pl.wz + 22.0;

      const eye: [number, number, number] = [
        startEyeX + (targetEyeX - startEyeX) * diveEase,
        startEyeY + (targetEyeY - startEyeY) * diveEase,
        startEyeZ + (targetEyeZ - startEyeZ) * diveEase,
      ];
      const activePitch = -0.58 * (1 - diveEase) + pl.pitch * diveEase;

      const vp = rendererRef.current?.render({
        camera: {
          eye,
          yaw: pl.yaw,
          pitch: activePitch,
          fovDeg: pl.gliding ? 76 : 68,
        },
        sky,
        originBiome: s.originBiome,
        worldSeed: seed,
        timeSec,
        windEnabled: s.windEnabled,
        windStrength: s.windStrength,
        props: activeProps,
        imgCache: imgCacheRef.current,
        pulse: pulseParam,
        thirdPersonTraveler:
          pl.camBlendThird > 0.15
            ? {
                wx: pl.wx,
                wy: pl.wy + (pl.gliding ? 0.45 : Math.abs(Math.sin(pl.walkPhase * 0.5)) * 0.12),
                wz: pl.wz,
                gliding: pl.gliding,
                img: travelerImgRef.current,
              }
            : null,
      });

      // 2D Overlay: Floating 3D Petals/Leaves, Wing Wind Streaks, Light-Call Dome, & Distant Town Markers!
      const hCanvas = hudCanvasRef.current;
      if (hCanvas && vp) {
        const ctx = hCanvas.getContext('2d');
        if (ctx) {
          const cw = hCanvas.width;
          const ch = hCanvas.height;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          ctx.clearRect(0, 0, cw, ch);

          // 3D floating seasonal petals / leaves / stardust wrapping cleanly around the player!
          for (const p of particlesRef.current) {
            p.wx += p.vx * dt + Math.sin(timeSec * 1.3 + p.phase) * 0.5 * dt;
            p.wy += p.vy * dt;
            p.wz += p.vz * dt;
            // Wrap inside 65m cube centered on player
            if (p.wx - pl.wx > 34) p.wx -= 68;
            if (p.wx - pl.wx < -34) p.wx += 68;
            if (p.wz - pl.wz > 34) p.wz -= 68;
            if (p.wz - pl.wz < -34) p.wz += 68;
            if (p.wy < pl.wy - 4) p.wy = pl.wy + 18 + Math.random() * 6;
            if (p.wy > pl.wy + 26) p.wy = pl.wy + 2;

            const proj = projectPoint3D(vp, p.wx, p.wy, p.wz, cw, ch);
            if (!proj.visible) continue;
            const dist = Math.hypot(p.wx - eye[0], p.wy - eye[1], p.wz - eye[2]);
            if (dist < 1.2 || dist > 48) continue;
            const screenR = Math.max(1.4, (p.size * dpr * 5.2) / dist);
            ctx.save();
            ctx.globalAlpha = Math.min(0.88, Math.max(0.15, 1 - dist / 46));
            ctx.translate(proj.sx, proj.sy);
            ctx.rotate(timeSec * 1.6 + p.phase);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.ellipse(0, 0, screenR * 1.35, screenR * 0.68, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Subtle golden speed-wind lines at screen edges while soaring on wings!
          if (pl.gliding) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 248, 224, 0.28)';
            ctx.lineWidth = 1.6 * dpr;
            for (let i = 0; i < 12; i++) {
              const ang = (i / 12) * Math.PI * 2 + Math.sin(timeSec * 2 + i) * 0.08;
              const r0 = Math.min(cw, ch) * (0.34 + ((timeSec * 1.4 + i * 0.37) % 0.25));
              const r1 = r0 + 55 * dpr;
              ctx.beginPath();
              ctx.moveTo(cw * 0.5 + Math.cos(ang) * r0, ch * 0.5 + Math.sin(ang) * r0);
              ctx.lineTo(cw * 0.5 + Math.cos(ang) * r1, ch * 0.5 + Math.sin(ang) * r1);
              ctx.stroke();
            }
            ctx.restore();
          }

          // Expanding luminous golden Light-Call shockwave dome
          if (pulseParam && pulseParam.alpha > 0.03) {
            const age = activePulseRef.current?.age ?? 0.5;
            const ringR = (0.08 + Math.pow(age, 0.72) * 0.7) * Math.max(cw, ch);
            const cx = cw * 0.5;
            const cy = ch * 0.6;
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            const fillG = ctx.createRadialGradient(cx, cy, ringR * 0.7, cx, cy, ringR);
            fillG.addColorStop(0, 'rgba(255, 238, 175, 0)');
            fillG.addColorStop(0.85, `rgba(255, 234, 165, ${(pulseParam.alpha * 0.26).toFixed(3)})`);
            fillG.addColorStop(0.96, `rgba(255, 250, 224, ${(pulseParam.alpha * 0.65).toFixed(3)})`);
            fillG.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = fillG;
            ctx.beginPath();
            ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = `rgba(255, 248, 214, ${(pulseParam.alpha * 0.82).toFixed(3)})`;
            ctx.lineWidth = Math.max(2, 3.0 * dpr * (1 - age * 0.5));
            ctx.beginPath();
            ctx.arc(cx, cy, ringR * 0.96, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Distant Town & Sky-Beacon Waypoint Labels (clickable to soar straight toward them!)
          const boxes: Array<{ lm: WorldLandmark; x: number; y: number; w: number; h: number }> = [];
          const sortedLm = activeLandmarks
            .map((lm) => ({ lm, dist: Math.hypot(lm.wx - pl.wx, lm.wz - pl.wz) }))
            .filter((item) => item.dist > 14 && item.dist < 135)
            .sort((a, b) => a.dist - b.dist)
            .slice(0, 4);

          for (const { lm, dist } of sortedLm) {
            const proj = projectPoint3D(vp, lm.wx, lm.wy, lm.wz, cw, ch);
            if (!proj.visible) continue;
            const label = `✦ ${s.lang === 'en' ? lm.nameEn : lm.nameZh} · ${Math.round(dist)}m`;
            ctx.save();
            ctx.font = `600 ${Math.round(11.5 * dpr)}px Inter, Noto Sans SC, sans-serif`;
            const tw = ctx.measureText(label).width;
            const pillW = tw + 20 * dpr;
            const pillH = 24 * dpr;
            const rx = proj.sx - pillW / 2;
            const ry = proj.sy - pillH / 2;

            ctx.fillStyle = 'rgba(15, 18, 28, 0.68)';
            ctx.beginPath();
            ctx.roundRect(rx, ry, pillW, pillH, pillH / 2);
            ctx.fill();
            ctx.strokeStyle = `${lm.color}CC`;
            ctx.lineWidth = 1.2 * dpr;
            ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, proj.sx, proj.sy);
            ctx.restore();

            boxes.push({ lm, x: rx / dpr, y: ry / dpr, w: pillW / dpr, h: pillH / dpr });
          }
          landmarkBoxesRef.current = boxes;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    // Click any distant Town Beacon pill -> face it & launch into a joyous glide toward that Town!
    for (const box of landmarkBoxesRef.current) {
      if (
        e.clientX >= box.x &&
        e.clientX <= box.x + box.w &&
        e.clientY >= box.y &&
        e.clientY <= box.y + box.h
      ) {
        const pl = playerRef.current;
        pl.yaw = Math.atan2(box.lm.wx - pl.wx, -(box.lm.wz - pl.wz));
        pl.gliding = true;
        pl.glideBoost = true;
        pl.vy = Math.max(pl.vy, 9.5);
        setIsGlidingUi(true);
        launchLightCall();
        return;
      }
    }
    dragLookRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragLookRef.current.active) return;
    const dx = e.clientX - dragLookRef.current.lastX;
    const dy = e.clientY - dragLookRef.current.lastY;
    dragLookRef.current.lastX = e.clientX;
    dragLookRef.current.lastY = e.clientY;
    playerRef.current.yaw += dx * 0.0046;
    playerRef.current.pitch = Math.max(
      -0.46,
      Math.min(0.65, playerRef.current.pitch - dy * 0.0036)
    );
  };

  const handlePointerUp = () => {
    dragLookRef.current.active = false;
  };

  const handleConjureOpenValley = () => {
    setWorldSeed((prev) => prev + 137 + Math.floor(Math.random() * 500));
    onConjureNewSpace();
  };

  const regionLabel = lang === 'en' ? BIOME_BADGE[hudStatus.biome].en : BIOME_BADGE[hudStatus.biome].zh;

  return (
    <div
      className="fixed inset-0 z-25 select-none overflow-hidden cursor-grab active:cursor-grabbing"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <canvas ref={webglRef} className="w-full h-full block" />
      <canvas
        ref={hudCanvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full block"
      />

      {/* Soft cinematic edge vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 60%, rgba(12,10,16,0.32) 100%)',
        }}
      />

      {/* Top-center First-Person control hint */}
      {!hideHint && (
        <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-30 glass-pill px-4 py-1.5 rounded-full text-[11px] font-medium text-white/90">
          {t.hintFirstPerson}
        </div>
      )}

      {/* Top-right Live Biome & Altitude Compass Badge */}
      <div className="pointer-events-none fixed top-4 right-4 z-30 glass-pill h-9 px-3.5 rounded-full flex items-center gap-2 text-xs font-medium text-white/90">
        <Compass className="w-3.5 h-3.5 text-amber-200" />
        <span>{regionLabel}</span>
        {hudStatus.alt > 1 && (
          <>
            <span className="text-white/30">·</span>
            <span className="font-mono text-amber-200 text-[11px]">{hudStatus.alt}m</span>
          </>
        )}
      </div>

      {/* Minimal First-Person & Gliding Bottom Bar */}
      <div
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 glass-pill flex items-center gap-1.5 px-2.5 py-1.5 rounded-full"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => setPerspective((p) => (p === 'first' ? 'third' : 'first'))}
          className="h-9 px-3 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
          title={t.togglePerspectiveTip}
        >
          {perspective === 'first' ? (
            <Eye className="w-3.5 h-3.5 text-amber-200" />
          ) : (
            <User className="w-3.5 h-3.5 text-amber-200" />
          )}
          <span>{perspective === 'first' ? t.viewFirstPerson : t.viewOverShoulder}</span>
        </button>

        <button
          onClick={toggleGlideFlight}
          title={t.glideFlightTip}
          className={`h-9 px-3 rounded-full text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
            isGlidingUi
              ? 'bg-sky-300 text-zinc-950 font-semibold shadow-sm'
              : 'bg-sky-300/20 hover:bg-sky-300/35 text-sky-100 border border-sky-300/35'
          }`}
        >
          <Feather className="w-3.5 h-3.5" />
          <span>{isGlidingUi ? t.btnGlidingActive : t.btnGlideFlight}</span>
        </button>

        <button
          onClick={() => {
            launchLightCall();
            onTriggerLightCall();
          }}
          title={t.toolCall}
          className="h-9 px-3 rounded-full bg-amber-300/20 hover:bg-amber-300/35 text-amber-100 border border-amber-300/35 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{t.btnLightCallShort}</span>
        </button>

        <button
          onClick={handleConjureOpenValley}
          title={t.conjureSpaceTip}
          className="h-9 px-3.5 rounded-full bg-gradient-to-r from-amber-300/95 via-amber-200/95 to-rose-200/95 hover:brightness-105 text-zinc-950 font-semibold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>{t.conjureSpace}</span>
        </button>

        <div className="w-px h-5 bg-white/15 mx-0.5" />

        <button
          onClick={onExit}
          title={t.exitFirstPersonTip}
          className="h-9 px-3.5 rounded-full bg-white text-zinc-950 hover:bg-amber-100 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>{t.btnExitFirstPerson}</span>
        </button>
      </div>
    </div>
  );
};

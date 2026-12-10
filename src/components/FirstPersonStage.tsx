import React, { useEffect, useRef, useState } from 'react';
import { Eye, Minimize2, Sparkles, User, Wand2 } from 'lucide-react';
import type {
  LightingState,
  PlacedInstance,
  SpriteDefinition,
  StylePack,
  WaterStroke,
} from '../types/world';
import type { WorldPortal } from '../engine/skyRealms';
import {
  getHd2dSkyTheme,
  Hd2dWorldRenderer,
  projectWorldPoint,
  WORLD_D,
  WORLD_W,
  type Hd2dPulse,
} from '../engine/hd2dWorld';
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

interface Particle3D {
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

export const FirstPersonStage: React.FC<FirstPersonStageProps> = ({
  stylePack,
  spriteDefs,
  instances,
  lighting,
  waterStrokes,
  windEnabled,
  windStrength,
  portals,
  explorerPosRef,
  callSignal,
  onEnterPortal,
  onConjureNewSpace,
  onTriggerLightCall,
  onExit,
  hideHint = false,
  lang,
}) => {
  const t = COPY[lang];
  const webglRef = useRef<HTMLCanvasElement>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Hd2dWorldRenderer | null>(null);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const travelerImgRef = useRef<HTMLImageElement | null>(null);

  const [perspective, setPerspective] = useState<'first' | 'third'>('first');
  const perspectiveRef = useRef<'first' | 'third'>('first');
  perspectiveRef.current = perspective;

  // Player normalized coordinates (u, v) + look angles
  const playerRef = useRef<{
    u: number;
    v: number;
    yaw: number;
    pitch: number;
    walkPhase: number;
    diveStart: number;
    camBlendThird: number;
  }>({
    u: Math.max(0.22, Math.min(0.78, explorerPosRef.current.x || 0.49)),
    v: Math.max(0.36, Math.min(0.72, Math.max(explorerPosRef.current.y || 0.65, 0.64))),
    yaw: 0.08, // Sweeping panorama framing cottages, bridge, valley hills & windmill
    pitch: 0.02,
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
  const portalCooldownRef = useRef<number>(performance.now() + 1400);
  const activePulseRef = useRef<{ wx: number; wz: number; age: number } | null>(null);
  const particlesRef = useRef<Particle3D[]>([]);
  const portalScreenBoxesRef = useRef<
    Array<{ portal: WorldPortal; x: number; y: number; w: number; h: number }>
  >([]);

  const stateRef = useRef({
    stylePack,
    spriteDefs,
    instances,
    lighting,
    waterStrokes,
    windEnabled,
    windStrength,
    portals,
    onEnterPortal,
    lang,
  });
  stateRef.current = {
    stylePack,
    spriteDefs,
    instances,
    lighting,
    waterStrokes,
    windEnabled,
    windStrength,
    portals,
    onEnterPortal,
    lang,
  };

  // Preload Sky-Child sprite for Over-Shoulder mode
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      travelerImgRef.current = img;
    };
    img.src = '/assets/shared/sky_traveler.png';
  }, []);

  // Trigger 3D Light Call wave
  const launchPulse = () => {
    const pl = playerRef.current;
    activePulseRef.current = {
      wx: (pl.u - 0.5) * WORLD_W,
      wz: (pl.v - 0.5) * WORLD_D,
      age: 0,
    };
    skySound.playLightCall();
  };

  useEffect(() => {
    if (callSignal > 0) {
      launchPulse();
    }
  }, [callSignal]);

  // Reset spawn nicely when crossing a portal to another world
  useEffect(() => {
    portalCooldownRef.current = performance.now() + 1800;
    playerRef.current.u = 0.49;
    playerRef.current.v = 0.66;
    playerRef.current.yaw = 0.08;
    playerRef.current.pitch = 0.02;
    explorerPosRef.current = { x: 0.49, y: 0.66 };
  }, [stylePack.id, explorerPosRef]);

  // Seed floating 3D seasonal particles
  useEffect(() => {
    const palette =
      stylePack.particleType === 'sakura'
        ? ['#FFD4E5', '#FFB0CF', '#FFF4F8']
        : stylePack.particleType === 'fireflies'
        ? ['#FFF3A6', '#FFE169', '#C8F7C5']
        : stylePack.particleType === 'rain'
        ? ['#A5E8FF', '#F472B6', '#67E8F9']
        : ['#FFF1B8', '#FF9F43', '#EE5253', '#FDCB6E'];

    const list: Particle3D[] = [];
    for (let i = 0; i < 88; i++) {
      list.push({
        wx: (Math.random() - 0.5) * 13.0,
        wy: 0.3 + Math.random() * 3.8,
        wz: (Math.random() - 0.5) * 7.6,
        vx: (Math.random() - 0.35) * 0.22,
        vy: stylePack.particleType === 'fireflies' ? (Math.random() - 0.5) * 0.12 : -0.22 - Math.random() * 0.25,
        vz: (Math.random() - 0.5) * 0.16,
        size: 3 + Math.random() * 4.5,
        phase: Math.random() * Math.PI * 2,
        color: palette[i % palette.length],
      });
    }
    particlesRef.current = list;
  }, [stylePack.id, stylePack.particleType]);

  // Preload all sprite textures referenced in this world
  useEffect(() => {
    const urls = new Set<string>();
    Object.values(stylePack.sprites).forEach((u) => u && urls.add(u));
    spriteDefs.forEach((d) => d.customUrl && urls.add(d.customUrl));
    instances.forEach((i) => i.customUrl && urls.add(i.customUrl));

    urls.forEach((url) => {
      if (imgCacheRef.current.has(url)) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        imgCacheRef.current.set(url, img);
      };
      img.src = url;
    });
  }, [stylePack, spriteDefs, instances]);

  // Init WebGL HD-2D renderer
  useEffect(() => {
    const canvas = webglRef.current;
    if (!canvas) return;
    const renderer = new Hd2dWorldRenderer(canvas);
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Upload terrain + depth + water strokes whenever world or rivers change
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    let cancelled = false;

    const terrainImg = new Image();
    terrainImg.crossOrigin = 'anonymous';
    const depthImg = new Image();
    depthImg.crossOrigin = 'anonymous';

    let terrainReady = false;
    let depthReady = !stylePack.depthUrl;

    const tryUpload = () => {
      if (cancelled || !terrainReady || !depthReady) return;
      renderer.uploadTerrainAndDepth(
        terrainImg,
        stylePack.depthUrl ? depthImg : null,
        waterStrokes,
        stylePack
      );
    };

    terrainImg.onload = () => {
      terrainReady = true;
      tryUpload();
    };
    terrainImg.src = stylePack.terrainUrl;

    if (stylePack.depthUrl) {
      depthImg.onload = () => {
        depthReady = true;
        tryUpload();
      };
      depthImg.onerror = () => {
        depthReady = true;
        tryUpload();
      };
      depthImg.src = stylePack.depthUrl;
    }

    return () => {
      cancelled = true;
    };
  }, [stylePack, waterStrokes]);

  // Keyboard controls inside HD-2D First-Person mode
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        launchPulse();
        return;
      }
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysRef.current.add(k);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // Main 60 FPS HD-2D Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const resizeCanvases = () => {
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
      resizeCanvases();

      const s = stateRef.current;
      const renderer = rendererRef.current;
      const pl = playerRef.current;
      const keys = keysRef.current;

      // Turning with Q/E
      if (keys.has('q')) pl.yaw -= 1.45 * dt;
      if (keys.has('e')) pl.yaw += 1.45 * dt;

      // Walking along camera heading
      let fwd = 0;
      let strafe = 0;
      if (keys.has('w') || keys.has('arrowup')) fwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
      if (keys.has('d') || keys.has('arrowright')) strafe += 1;
      if (keys.has('a') || keys.has('arrowleft')) strafe -= 1;

      const moving = Math.hypot(fwd, strafe) > 0.01;
      if (moving) {
        const len = Math.hypot(fwd, strafe);
        fwd /= len;
        strafe /= len;
        const speed = 2.55; // world units / sec
        const dx = (Math.sin(pl.yaw) * fwd + Math.cos(pl.yaw) * strafe) * speed * dt;
        const dz = (-Math.cos(pl.yaw) * fwd + Math.sin(pl.yaw) * strafe) * speed * dt;
        const nextU = Math.max(0.14, Math.min(0.86, pl.u + dx / WORLD_W));
        const nextV = Math.max(0.26, Math.min(0.75, pl.v + dz / WORLD_D));

        // Keep player safely inside floating island terrain rim
        const rawD = renderer ? renderer.sampleRawDepth(nextU, nextV) : 0.5;
        if (s.stylePack.cutoutSky === false || rawD > 0.11) {
          pl.u = nextU;
          pl.v = nextV;
        }
        pl.walkPhase += dt * 7.8;
        explorerPosRef.current = { x: pl.u, y: pl.v };
      }

      // Check walking into any 3D Sky-Portal
      if (now > portalCooldownRef.current && s.portals.length > 0) {
        for (const portal of s.portals) {
          const dist = Math.hypot((pl.u - portal.x) * WORLD_W, (pl.v - portal.y) * WORLD_D);
          if (dist < 0.85) {
            portalCooldownRef.current = now + 2200;
            skySound.playPortalShift();
            s.onEnterPortal(portal.targetProjectId, portal);
            break;
          }
        }
      }

      // Advance 3D Light-Call shockwave
      let pulseParam: Hd2dPulse | null = null;
      if (activePulseRef.current) {
        activePulseRef.current.age += dt * 0.72;
        if (activePulseRef.current.age >= 1) {
          activePulseRef.current = null;
        } else {
          const age = activePulseRef.current.age;
          pulseParam = {
            wx: activePulseRef.current.wx,
            wz: activePulseRef.current.wz,
            radius: 0.3 + Math.pow(age, 0.76) * 9.5,
            alpha: Math.pow(1 - age, 1.35),
          };
        }
      }

      // Smooth Dive-In animation (0 -> 1 over 0.85s) + Smooth 1st <-> 3rd perspective blend
      const rawDive = Math.min(1, (now - pl.diveStart) / 850);
      const diveEase = 1 - Math.pow(1 - rawDive, 3);
      const targetThird = perspectiveRef.current === 'third' ? 1 : 0;
      pl.camBlendThird += (targetThird - pl.camBlendThird) * 0.12;

      const groundY = renderer ? renderer.sampleHeight(pl.u, pl.v) : 0;
      const wx = (pl.u - 0.5) * WORLD_W;
      const wz = (pl.v - 0.5) * WORLD_D;
      const walkBob = moving ? Math.sin(pl.walkPhase) * 0.032 : Math.sin(timeSec * 1.8) * 0.008;

      // Target eye position (interpolated cleanly between 1st-person eye and 3rd-person over-shoulder)
      const backDist = pl.camBlendThird * 1.55;
      const targetEyeX = wx - Math.sin(pl.yaw) * backDist;
      const targetEyeY = groundY + 0.54 + pl.camBlendThird * 0.42 + walkBob * (1 - pl.camBlendThird * 0.5);
      const targetEyeZ = wz + Math.cos(pl.yaw) * backDist;

      // Aerial dive-in start point
      const startEyeX = wx;
      const startEyeY = groundY + 5.8;
      const startEyeZ = wz + 6.4;

      const eye: [number, number, number] = [
        startEyeX + (targetEyeX - startEyeX) * diveEase,
        startEyeY + (targetEyeY - startEyeY) * diveEase,
        startEyeZ + (targetEyeZ - startEyeZ) * diveEase,
      ];
      const activePitch = -0.68 * (1 - diveEase) + pl.pitch * diveEase;

      const sky = getHd2dSkyTheme(s.stylePack.id, s.lighting.timePreset);
      const vp = renderer?.render({
        camera: {
          eye,
          yaw: pl.yaw,
          pitch: activePitch,
          fovDeg: 68,
        },
        sky,
        timeSec,
        cutoutSky: s.stylePack.cutoutSky !== false,
        windEnabled: s.windEnabled,
        windStrength: s.windStrength,
        instances: s.instances,
        spriteDefs: s.spriteDefs,
        stylePack: s.stylePack,
        imgCache: imgCacheRef.current,
        portals: s.portals,
        pulse: pulseParam,
        thirdPersonTraveler:
          pl.camBlendThird > 0.15
            ? {
                u: pl.u,
                v: pl.v,
                bob: Math.abs(Math.sin(pl.walkPhase * 0.5)) * 0.06,
                img: travelerImgRef.current,
              }
            : null,
      });

      // 2D Overlay: 3D Projected Floating Petals / Stardust + Glowing Portal Destination Waypoints
      const hCanvas = hudCanvasRef.current;
      if (hCanvas && vp) {
        const ctx = hCanvas.getContext('2d');
        if (ctx) {
          const cw = hCanvas.width;
          const ch = hCanvas.height;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          ctx.clearRect(0, 0, cw, ch);

          // Floating 3D seasonal petals / leaves / fireflies right past your eyes
          const isFirefly = s.stylePack.particleType === 'fireflies';
          const isRain = s.stylePack.particleType === 'rain';
          for (const p of particlesRef.current) {
            p.wx += p.vx * dt + Math.sin(timeSec * 1.4 + p.phase) * 0.14 * dt;
            p.wy += p.vy * dt;
            p.wz += p.vz * dt;
            if (p.wy < -0.2) {
              p.wy = 3.6 + Math.random() * 1.2;
              p.wx = wx + (Math.random() - 0.5) * 11;
              p.wz = wz + (Math.random() - 0.5) * 7;
            }
            if (p.wy > 4.6) p.wy = 0.4;

            const proj = projectWorldPoint(vp, p.wx, p.wy, p.wz, cw, ch);
            if (!proj.visible) continue;
            const dist = Math.hypot(p.wx - eye[0], p.wy - eye[1], p.wz - eye[2]);
            if (dist < 0.35 || dist > 14) continue;
            const screenR = Math.max(1.2, (p.size * dpr * 2.1) / dist);
            const alpha = Math.min(0.92, Math.max(0.12, 1 - dist / 13.5));

            ctx.save();
            ctx.globalAlpha = isFirefly
              ? alpha * (0.45 + 0.55 * Math.sin(timeSec * 3.5 + p.phase))
              : alpha;
            if (isRain) {
              ctx.strokeStyle = p.color;
              ctx.lineWidth = Math.max(1, 1.3 * dpr);
              ctx.beginPath();
              ctx.moveTo(proj.sx, proj.sy);
              ctx.lineTo(proj.sx - 2 * dpr, proj.sy + screenR * 3.4);
              ctx.stroke();
            } else if (isFirefly) {
              const g = ctx.createRadialGradient(proj.sx, proj.sy, 0, proj.sx, proj.sy, screenR * 2.4);
              g.addColorStop(0, p.color);
              g.addColorStop(1, 'rgba(255,240,180,0)');
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(proj.sx, proj.sy, screenR * 2.4, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.translate(proj.sx, proj.sy);
              ctx.rotate(timeSec * 1.6 + p.phase);
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.ellipse(0, 0, screenR * 1.4, screenR * 0.72, 0, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Translucent expanding golden Sky Light-Call shockwave ring across the horizon!
          if (pulseParam && pulseParam.alpha > 0.03) {
            const age = activePulseRef.current?.age ?? 0.5;
            const ringR = (0.08 + Math.pow(age, 0.72) * 0.68) * Math.max(cw, ch);
            const cx = cw * 0.5;
            const cy = ch * 0.62;
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            const fillG = ctx.createRadialGradient(cx, cy, ringR * 0.68, cx, cy, ringR);
            fillG.addColorStop(0, 'rgba(255, 238, 175, 0)');
            fillG.addColorStop(0.84, `rgba(255, 234, 165, ${(pulseParam.alpha * 0.28).toFixed(3)})`);
            fillG.addColorStop(0.96, `rgba(255, 250, 224, ${(pulseParam.alpha * 0.68).toFixed(3)})`);
            fillG.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = fillG;
            ctx.beginPath();
            ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = `rgba(255, 248, 214, ${(pulseParam.alpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = Math.max(2, 3.2 * dpr * (1 - age * 0.5));
            ctx.beginPath();
            ctx.arc(cx, cy, ringR * 0.96, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Projected crisp Sky-Portal Waypoint Pills in 3D space (clickable too!)
          const hitBoxes: Array<{ portal: WorldPortal; x: number; y: number; w: number; h: number }> = [];
          for (const portal of s.portals) {
            const pwx = (portal.x - 0.5) * WORLD_W;
            const pwz = (portal.y - 0.5) * WORLD_D;
            const pwy = (renderer ? renderer.sampleHeight(portal.x, portal.y) : 0) + 1.95;
            const proj = projectWorldPoint(vp, pwx, pwy, pwz, cw, ch);
            if (!proj.visible) continue;

            const distM = Math.max(1, Math.round(Math.hypot(pwx - wx, pwz - wz) * 3.5));
            const label = `→ ${s.lang === 'en' ? portal.labelEn : portal.labelZh} · ${distM}m`;
            ctx.save();
            ctx.font = `600 ${Math.round(12 * dpr)}px Inter, Noto Sans SC, sans-serif`;
            const tw = ctx.measureText(label).width;
            const pillW = tw + 22 * dpr;
            const pillH = 26 * dpr;
            const rx = proj.sx - pillW / 2;
            const ry = proj.sy - pillH / 2;

            ctx.fillStyle = 'rgba(15, 18, 28, 0.70)';
            ctx.beginPath();
            ctx.roundRect(rx, ry, pillW, pillH, pillH / 2);
            ctx.fill();
            ctx.strokeStyle = `${portal.color}CC`;
            ctx.lineWidth = 1.2 * dpr;
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, proj.sx, proj.sy);
            ctx.restore();

            hitBoxes.push({
              portal,
              x: rx / dpr,
              y: ry / dpr,
              w: pillW / dpr,
              h: pillH / dpr,
            });
          }
          portalScreenBoxesRef.current = hitBoxes;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [explorerPosRef]);

  const handlePointerDown = (e: React.PointerEvent) => {
    // Check if user clicked a projected 3D portal waypoint pill
    for (const box of portalScreenBoxesRef.current) {
      if (
        e.clientX >= box.x &&
        e.clientX <= box.x + box.w &&
        e.clientY >= box.y &&
        e.clientY <= box.y + box.h
      ) {
        skySound.playPortalShift();
        onEnterPortal(box.portal.targetProjectId, box.portal);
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
      -0.24,
      Math.min(0.56, playerRef.current.pitch - dy * 0.0036)
    );
  };

  const handlePointerUp = () => {
    dragLookRef.current.active = false;
  };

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

      {/* Soft cinematic atmospheric vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 58%, rgba(12,10,16,0.34) 100%)',
        }}
      />

      {/* Top-center subtle First-Person control hint */}
      {!hideHint && (
        <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-30 glass-pill px-4 py-1.5 rounded-full text-[11px] font-medium text-white/90">
          {t.hintFirstPerson}
        </div>
      )}

      {/* Minimal First-Person Bottom Controls Pill */}
      <div
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 glass-pill flex items-center gap-1.5 px-2.5 py-1.5 rounded-full"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => setPerspective((p) => (p === 'first' ? 'third' : 'first'))}
          className="h-9 px-3 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
          title={t.togglePerspectiveTip}
        >
          {perspective === 'first' ? <Eye className="w-3.5 h-3.5 text-amber-200" /> : <User className="w-3.5 h-3.5 text-amber-200" />}
          <span>{perspective === 'first' ? t.viewFirstPerson : t.viewOverShoulder}</span>
        </button>

        <button
          onClick={() => {
            launchPulse();
            onTriggerLightCall();
          }}
          title={t.toolCall}
          className="h-9 px-3 rounded-full bg-amber-300/20 hover:bg-amber-300/35 text-amber-100 border border-amber-300/35 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{t.btnLightCallShort}</span>
        </button>

        <button
          onClick={onConjureNewSpace}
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

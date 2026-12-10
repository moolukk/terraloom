import React from 'react';
import {
  Box,
  Crosshair,
  Eye,
  EyeOff,
  Grid3x3,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Wind,
} from 'lucide-react';
import type {
  CanvasBackdrop,
  DebugOverlays,
  LayerVisibility,
  LightingState,
  PointLight,
  TimePreset,
} from '../types/world';
import type { WorldProject } from '../engine/projectStore';
import { COPY, getProjectName, getProjectSubtitle, type Lang } from '../i18n';

interface ProjectDrawerProps {
  open: boolean;
  projects: WorldProject[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onOpenCreateProject: () => void;
  onClose: () => void;
  lang: Lang;
}

export const ProjectDrawer: React.FC<ProjectDrawerProps> = ({
  open,
  projects,
  activeProjectId,
  onSelectProject,
  onDeleteProject,
  onOpenCreateProject,
  onClose,
  lang,
}) => {
  if (!open) return null;
  const t = COPY[lang];

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div className="fixed top-16 left-4 z-40 w-[320px] glass-panel rounded-2xl p-3 space-y-2.5 text-white">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-white/75">{t.myWorlds}</span>
          <button
            onClick={() => {
              onClose();
              onOpenCreateProject();
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-zinc-950 text-[11px] font-semibold hover:bg-amber-200 transition cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            {t.newProject}
          </button>
        </div>

        <div className="space-y-1.5 max-h-[60vh] overflow-y-auto pr-0.5">
          {projects.map((proj) => {
            const active = proj.id === activeProjectId;
            return (
              <div
                key={proj.id}
                onClick={() => {
                  onSelectProject(proj.id);
                  onClose();
                }}
                className={`group flex items-center gap-2.5 p-2 rounded-xl border transition cursor-pointer ${
                  active
                    ? 'bg-white/14 border-white/30'
                    : 'bg-white/[0.03] border-white/6 hover:bg-white/[0.08]'
                }`}
              >
                <div className="w-16 h-10 rounded-lg overflow-hidden shrink-0 bg-zinc-900 border border-white/10">
                  <img
                    src={proj.stylePack.terrainUrl}
                    alt={proj.name}
                    className="w-full h-full object-cover"
                    style={{ imageRendering: proj.stylePack.pixelated ? 'pixelated' : 'auto' }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: proj.stylePack.accent }}
                    />
                      <span className="text-xs font-semibold text-white truncate">{getProjectName(proj, lang)}</span>
                    </div>
                    <div className="text-[10px] text-white/45 truncate mt-0.5">
                      {getProjectSubtitle(proj, lang)} · {t.objectsCount(proj.instances.length)}
                    </div>
                  </div>
                  {!proj.builtin && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProject(proj.id);
                      }}
                      title={t.deleteProject}
                    className="p-1.5 rounded-lg text-white/35 hover:text-rose-400 hover:bg-rose-500/15 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};

interface LightingPopoverProps {
  open: boolean;
  lighting: LightingState;
  selectedLightId: string | null;
  windEnabled: boolean;
  windStrength: number;
  onChangeLighting: (next: LightingState) => void;
  onSelectTimePreset: (preset: TimePreset) => void;
  onSelectLight: (id: string) => void;
  onAddLight: () => void;
  onUpdateLight: (id: string, patch: Partial<PointLight>) => void;
  onDeleteLight: (id: string) => void;
  onToggleWind: () => void;
  onChangeWindStrength: (v: number) => void;
  lang: Lang;
}

export const LightingPopover: React.FC<LightingPopoverProps> = ({
  open,
  lighting,
  selectedLightId,
  windEnabled,
  windStrength,
  onChangeLighting,
  onSelectTimePreset,
  onSelectLight,
  onAddLight,
  onUpdateLight,
  onDeleteLight,
  onToggleWind,
  onChangeWindStrength,
  lang,
}) => {
  if (!open) return null;
  const t = COPY[lang];

  const times: Array<{ id: TimePreset; label: string; icon: React.ReactNode }> = [
    { id: 'golden', label: t.timeGolden, icon: <Sunrise className="w-3.5 h-3.5" /> },
    { id: 'noon', label: t.timeNoon, icon: <Sun className="w-3.5 h-3.5" /> },
    { id: 'sunset', label: t.timeSunset, icon: <Sunset className="w-3.5 h-3.5" /> },
    { id: 'night', label: t.timeNight, icon: <Moon className="w-3.5 h-3.5" /> },
  ];

  const activeLight =
    lighting.lights.find((l) => l.id === selectedLightId) || lighting.lights[0] || null;

  return (
    <div className="fixed top-16 right-4 z-40 w-[256px] glass-panel rounded-2xl p-3.5 space-y-3.5 text-white">
      {/* Time of Day */}
      <div className="grid grid-cols-4 gap-1">
        {times.map((t) => (
          <button
            key={t.id}
            onClick={() => onSelectTimePreset(t.id)}
            className={`flex flex-col items-center gap-1 py-2 rounded-xl text-[11px] font-medium transition cursor-pointer ${
              lighting.timePreset === t.id
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'bg-white/[0.06] text-white/70 hover:bg-white/12 hover:text-white'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Relighting Sliders */}
      <div className="space-y-2.5 pt-1">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-white/70">
            <span>{t.normalRelight}</span>
            <span className="font-mono text-white/45">{Math.round(lighting.relightStrength * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={lighting.relightStrength}
            onChange={(e) =>
              onChangeLighting({ ...lighting, relightStrength: Number(e.target.value) })
            }
            className="studio-slider w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-white/70">
            <span>{t.sunAngle}</span>
            <span className="font-mono text-white/45">{Math.round(lighting.sunAngle)}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            value={lighting.sunAngle}
            onChange={(e) => onChangeLighting({ ...lighting, sunAngle: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-white/70">
            <span>{t.depthParallax}</span>
            <span className="font-mono text-white/45">{Math.round(lighting.depthParallax * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={lighting.depthParallax}
            onChange={(e) =>
              onChangeLighting({ ...lighting, depthParallax: Number(e.target.value) })
            }
            className="studio-slider w-full"
          />
        </div>
      </div>

      {/* Point Lights */}
      <div className="pt-2.5 border-t border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/70">{t.dynamicLights}</span>
          <button
            onClick={onAddLight}
            disabled={lighting.lights.length >= 6}
            className="flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 text-[10px] font-semibold disabled:opacity-30 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            {t.addLight}
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {lighting.lights.length === 0 && (
            <div className="w-full text-[11px] text-amber-200/80 bg-amber-400/10 border border-amber-300/15 rounded-lg px-2.5 py-1.5 leading-snug">
              {t.lightBoundHint}
            </div>
          )}
          {lighting.lights.map((l) => (
            <button
              key={l.id}
              onClick={() => onSelectLight(l.id)}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] transition cursor-pointer ${
                activeLight?.id === l.id
                  ? 'bg-white/18 text-white ring-1 ring-white/30'
                  : 'bg-white/[0.05] text-white/60 hover:bg-white/10'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: l.color }} />
              {l.name}
            </button>
          ))}
        </div>

        {activeLight && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {['#FFAA4C', '#63D8FF', '#FF5EA8', '#7C5CFF', '#52F29C'].map((hex) => (
                  <button
                    key={hex}
                    onClick={() => onUpdateLight(activeLight.id, { color: hex, enabled: true })}
                    style={{ backgroundColor: hex }}
                    className="w-5 h-5 rounded-full border border-white/40 hover:scale-115 transition cursor-pointer"
                  />
                ))}
                <input
                  type="color"
                  value={activeLight.color}
                  onChange={(e) => onUpdateLight(activeLight.id, { color: e.target.value })}
                  className="w-5 h-5 rounded-full cursor-pointer border-0 bg-transparent"
                />
              </div>
              {lighting.lights.length > 1 && (
                <button
                  onClick={() => onDeleteLight(activeLight.id)}
                  className="p-1 text-white/40 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <input
              type="range"
              min={0.1}
              max={2.4}
              step={0.05}
              value={activeLight.intensity}
              onChange={(e) =>
                onUpdateLight(activeLight.id, { intensity: Number(e.target.value) })
              }
              className="studio-slider w-full"
              title={t.lightBrightness}
            />
          </div>
        )}
      </div>

      {/* Wind */}
      <div className="pt-2.5 border-t border-white/10 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] text-white/70">
            <Wind className="w-3.5 h-3.5 text-emerald-400" />
            {t.windPhysics}
          </span>
          <button
            onClick={onToggleWind}
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
              windEnabled ? 'bg-emerald-500/25 text-emerald-300' : 'bg-white/10 text-white/50'
            }`}
          >
            {windEnabled ? t.on : t.off}
          </button>
        </div>
        {windEnabled && (
          <input
            type="range"
            min={0.2}
            max={2.4}
            step={0.1}
            value={windStrength}
            onChange={(e) => onChangeWindStrength(Number(e.target.value))}
            className="studio-slider w-full"
          />
        )}
      </div>
    </div>
  );
};

interface LayersPopoverProps {
  open: boolean;
  layers: LayerVisibility;
  overlays: DebugOverlays;
  backdrop: CanvasBackdrop;
  onToggleLayer: (key: keyof LayerVisibility) => void;
  onToggleOverlay: (key: keyof DebugOverlays) => void;
  onSelectBackdrop: (b: CanvasBackdrop) => void;
  onResetScene: () => void;
  onClearScene: () => void;
  lang: Lang;
}

export const LayersPopover: React.FC<LayersPopoverProps> = ({
  open,
  layers,
  overlays,
  backdrop,
  onToggleLayer,
  onToggleOverlay,
  onSelectBackdrop,
  onResetScene,
  onClearScene,
  lang,
}) => {
  if (!open) return null;
  const t = COPY[lang];

  const rows: Array<{ key: keyof LayerVisibility; name: string; dot: string }> = [
    { key: 'atmosphere', name: t.layerAtmo, dot: '#FB7185' },
    { key: 'foliage', name: t.layerFoliage, dot: '#34D399' },
    { key: 'architecture', name: t.layerArch, dot: '#FBBF24' },
    { key: 'props', name: t.layerProps, dot: '#A78BFA' },
    { key: 'water', name: t.layerWater, dot: '#38BDF8' },
    { key: 'terrain', name: t.layerTerrain, dot: '#F59E0B' },
  ];

  return (
    <div className="fixed top-16 right-4 z-40 w-[232px] glass-panel rounded-2xl p-3 space-y-3 text-white">
      <div className="space-y-1">
        {rows.map((r) => {
          const vis = layers[r.key];
          return (
            <button
              key={r.key}
              onClick={() => onToggleLayer(r.key)}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition cursor-pointer ${
                vis ? 'bg-white/[0.06] text-white/90 hover:bg-white/10' : 'text-white/35 hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.dot, opacity: vis ? 1 : 0.3 }} />
                {r.name}
              </span>
              {vis ? <Eye className="w-3.5 h-3.5 text-white/50" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          );
        })}
      </div>

      {/* Debug Overlays */}
      <div className="pt-2 border-t border-white/10 grid grid-cols-4 gap-1">
        {(
          [
            ['showBBox', t.ovBBox, <Box className="w-3.5 h-3.5" />],
            ['showPivots', t.ovPivots, <Crosshair className="w-3.5 h-3.5" />],
            ['showGrid', t.ovGrid, <Grid3x3 className="w-3.5 h-3.5" />],
            ['showLightGizmos', t.ovLights, <Sun className="w-3.5 h-3.5" />],
          ] as const
        ).map(([key, label, icon]) => (
          <button
            key={key}
            onClick={() => onToggleOverlay(key)}
            className={`flex flex-col items-center gap-0.5 py-1.5 rounded-xl text-[10px] transition cursor-pointer ${
              overlays[key]
                ? 'bg-white text-zinc-950 font-semibold'
                : 'bg-white/[0.06] text-white/60 hover:bg-white/12'
            }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>

      {/* Backdrop Swatches */}
      <div className="pt-2 border-t border-white/10 flex items-center justify-between px-1">
        <span className="text-[11px] text-white/55">{t.backdrop}</span>
        <div className="flex items-center gap-1.5">
          {(
            [
              ['paper', t.bgAmbient, 'linear-gradient(135deg,#382e28,#1a1715)'],
              ['checker', t.bgChecker, 'repeating-conic-gradient(#343846 0% 25%, #1d2029 0% 50%) 50% / 8px 8px'],
              ['green', t.bgGreen, '#18B058'],
            ] as const
          ).map(([id, title, bg]) => (
            <button
              key={id}
              onClick={() => onSelectBackdrop(id)}
              title={title}
              style={{ background: bg }}
              className={`w-5 h-5 rounded-full border cursor-pointer ${
                backdrop === id ? 'border-white scale-115' : 'border-white/25'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Reset / Clear */}
      <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-1.5">
        <button
          onClick={onResetScene}
          className="flex items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] bg-white/[0.07] hover:bg-white/14 text-white/85 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          {t.resetPreset}
        </button>
        <button
          onClick={onClearScene}
          className="flex items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] bg-white/[0.07] hover:bg-rose-500/25 text-white/85 hover:text-rose-200 cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
          {t.clearCanvas}
        </button>
      </div>
    </div>
  );
};

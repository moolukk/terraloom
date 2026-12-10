import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  Eye,
  FolderUp,
  Layers,
  Loader2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ApiSettings,
  AssetKind,
  CanvasBackdrop,
  DebugOverlays,
  LayerVisibility,
  LightingState,
  PlacedInstance,
  PointLight,
  SpriteDefinition,
  StylePack,
  TimePreset,
  ToolMode,
  ViewMode,
  WaterStroke,
} from './types/world';
import { TIME_PRESET_CONFIG } from './engine/presets';
import {
  createBuiltinProjects,
  deleteUserProject,
  loadUserProjects,
  saveUserProject,
  type WorldProject,
} from './engine/projectStore';
import { conjureFreshSpace, WORLD_PORTALS, type WorldPortal } from './engine/skyRealms';
import { skySound } from './engine/soundscape';
import { DEFAULT_API_SETTINGS, trimTransparentPng } from './services/nanoBanana';
import { exportGameAssetPackZip } from './engine/exporter';
import { IslandStage } from './components/IslandStage';
import { SkyWorld3DStage } from './components/SkyWorld3DStage';
import type { WorldStyleId } from './engine/skyWorld3d/terrain';
import { FloatingDock } from './components/FloatingDock';
import { LayersPopover, LightingPopover, ProjectDrawer } from './components/FloatingPanels';
import { ProjectModal, type ProjectModalTab } from './components/ProjectModal';
import {
  COPY,
  detectInitialLang,
  getProjectName,
  getSpriteLabel,
  persistLang,
  type Lang,
} from './i18n';

const API_STORAGE_KEY = 'terraloom_nb3_api_v1';

function detectInitialProjectId(): string {
  if (typeof window !== 'undefined') {
    const w = new URLSearchParams(window.location.search).get('world');
    if (w && ['autumn', 'ghibli', 'pixel', 'cyber'].includes(w)) {
      return `proj_${w}`;
    }
  }
  return 'proj_autumn';
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => detectInitialLang());
  const t = COPY[lang];
  const toggleLang = () => {
    setLang((prev) => {
      const next: Lang = prev === 'en' ? 'zh' : 'en';
      persistLang(next);
      return next;
    });
  };

  const [projects, setProjects] = useState<WorldProject[]>(() => createBuiltinProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => detectInitialProjectId());
  const [history, setHistory] = useState<PlacedInstance[][]>([]);

  // Opens IMMEDIATELY in walkable Sky-Game Explore mode!
  const [activeTool, setActiveTool] = useState<ToolMode>('walk');
  const [activePlaceKind, setActivePlaceKind] = useState<AssetKind>('cottage');
  const [viewMode, setViewMode] = useState<ViewMode>('color');
  const [backdrop, setBackdrop] = useState<CanvasBackdrop>('paper');

  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [selectedLightId, setSelectedLightId] = useState<string | null>(null);
  const [windEnabled, setWindEnabled] = useState<boolean>(true);
  const [windStrength, setWindStrength] = useState<number>(1.0);
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const [studioOpen, setStudioOpen] = useState<boolean>(false);
  const [callSignal, setCallSignal] = useState<number>(0);
  const [skyBgOverride, setSkyBgOverride] = useState<string | null>(null);
  const [portalFlash, setPortalFlash] = useState<boolean>(false);
  const [cameraZoom, setCameraZoom] = useState<number>(1);
  const [firstPersonOpen, setFirstPersonOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const m = new URLSearchParams(window.location.search).get('mode');
      if (m === 'studio' || m === 'diorama') return false;
    }
    return true;
  });
  const [world3dSeed, setWorld3dSeed] = useState<number>(1042);
  const explorerPosRef = useRef<{ x: number; y: number }>({ x: 0.48, y: 0.57 });

  const [layers, setLayers] = useState<LayerVisibility>({
    terrain: true,
    water: true,
    architecture: true,
    foliage: true,
    props: true,
    atmosphere: true,
  });

  const [overlays, setOverlays] = useState<DebugOverlays>({
    showBBox: false,
    showPivots: false,
    showGrid: false,
    showLightGizmos: false,
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activePopover, setActivePopover] = useState<'lighting' | 'layers' | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<ProjectModalTab>('ai');
  const [dragOverFile, setDragOverFile] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [apiSettings, setApiSettings] = useState<ApiSettings>(() => {
    try {
      const saved = localStorage.getItem(API_STORAGE_KEY);
      if (saved) return { ...DEFAULT_API_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_API_SETTINGS;
  });

  const stageExportRef = useRef<(() => string | null) | null>(null);

  // Load dynamic Agent-registered packs + user projects from IndexedDB
  useEffect(() => {
    Promise.all([
      fetch('/assets/packs.json')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      loadUserProjects(),
    ]).then(([packsData, userProjects]) => {
      const builtin =
        Array.isArray(packsData?.packs) && packsData.packs.length > 0
          ? createBuiltinProjects(packsData.packs as StylePack[])
          : createBuiltinProjects();
      setProjects([...builtin, ...userProjects]);
    });
  }, []);

  const currentProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0],
    [projects, activeProjectId]
  );

  const updateCurrentProject = (updater: (p: WorldProject) => WorldProject) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== currentProject.id) return p;
        const next = updater(p);
        if (!next.builtin) {
          saveUserProject(next);
        }
        return next;
      })
    );
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 2200);
  };

  const triggerCloudFlash = () => {
    setPortalFlash(true);
    setTimeout(() => setPortalFlash(false), 540);
  };

  // Switch world cleanly (used by world pill or walking through a Sky-Portal)
  const handleSelectProject = (id: string, withFlash = false) => {
    if (withFlash) triggerCloudFlash();
    setActiveProjectId(id);
    setSkyBgOverride(null);
    setSelectedInstanceId(null);
    setSelectedLightId(null);
    setHistory([]);
    const target = projects.find((p) => p.id === id);
    if (target?.spriteDefs[0]) {
      setActivePlaceKind(target.spriteDefs[0].kind);
    }
  };

  // Walk through an edge Sky-Portal right into another world!
  const handleEnterPortal = (targetProjectId: string, portal: WorldPortal) => {
    handleSelectProject(targetProjectId, true);
    showToast(t.toastPortalEntered(lang === 'en' ? portal.labelEn : portal.labelZh));
  };

  // 0.3s Instant Spontaneous New Space Conjurer ("随手变新空间")
  const handleConjureNewSpace = () => {
    triggerCloudFlash();
    skySound.playPortalShift();
    setHistory((h) => [...h.slice(-20), currentProject.instances]);
    const kinds = currentProject.spriteDefs.map((d) => d.kind);
    const next = conjureFreshSpace(currentProject.stylePack.id, kinds, currentProject.lighting);
    updateCurrentProject((p) => ({
      ...p,
      instances: next.instances,
      waterStrokes: next.waterStrokes,
      lighting: next.lighting,
    }));
    setSkyBgOverride(next.mood.skyBg);
    setSelectedInstanceId(null);
    if (viewMode !== 'color') setViewMode('color');
    showToast(t.toastConjured(lang === 'en' ? next.mood.nameEn : next.mood.nameZh));
  };

  // Global drag-and-drop transparent PNG directly onto canvas
  const handleDropFiles = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverFile(false);
    const files = Array.from(e.dataTransfer.files || []);
    const pngs = files.filter((f) => f.type === 'image/png' || f.name.toLowerCase().endsWith('.png'));
    if (!pngs.length) {
      if (files.some((f) => f.name.toLowerCase().endsWith('.zip'))) {
        setModalTab('create');
        setModalOpen(true);
        showToast(t.toastZipHint);
      }
      return;
    }

    const newDefs: SpriteDefinition[] = [];
    for (let i = 0; i < pngs.length; i++) {
      const f = pngs[i];
      const rawUrl = await new Promise<string>((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.readAsDataURL(f);
      });
      const trimmed = await trimTransparentPng(rawUrl);
      const base = f.name.replace(/\.[^.]+$/, '');
      newDefs.push({
        kind: `drop_${Date.now()}_${i}`,
        label: base.slice(0, 8),
        labelEn: base,
        category: 'props',
        defaultWidthRatio: 0.12,
        footPivot: { x: 0.5, y: 0.9 },
        windWeight: 0.15,
        customUrl: trimmed.trimmedUrl,
      });
    }

    updateCurrentProject((p) => ({
      ...p,
      spriteDefs: [...p.spriteDefs, ...newDefs],
    }));
    setActivePlaceKind(newDefs[newDefs.length - 1].kind);
    setActiveTool('place');
    showToast(t.toastImportedSprites(newDefs.length));
  };

  // Keyboard shortcuts (`R` to conjure new space, `⌘Z` undo, `Del` delete selected, `Esc` return to Explore)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (firstPersonOpen) {
          setWorld3dSeed((s) => s + 137 + Math.floor(Math.random() * 400));
          triggerCloudFlash();
          skySound.playPortalShift();
          showToast(lang === 'en' ? 'Conjured fresh 3D valley & towns' : '已变幻全新 3D 城镇山谷');
        } else {
          handleConjureNewSpace();
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedInstanceId) {
        e.preventDefault();
        setHistory((h) => [...h.slice(-20), currentProject.instances]);
        updateCurrentProject((p) => ({
          ...p,
          instances: p.instances.filter((i) => i.id !== selectedInstanceId),
        }));
        setSelectedInstanceId(null);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && history.length > 0) {
        e.preventDefault();
        const prev = history[history.length - 1];
        setHistory((h) => h.slice(0, -1));
        updateCurrentProject((p) => ({ ...p, instances: prev }));
      }
      if (e.key === 'Escape') {
        if (firstPersonOpen) {
          setFirstPersonOpen(false);
          return;
        }
        setActivePopover(null);
        setDrawerOpen(false);
        setSelectedInstanceId(null);
        setActiveTool('walk');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedInstanceId, currentProject, history, lang, viewMode, firstPersonOpen, modalOpen]);

  const handlePlaceInstance = (kind: AssetKind, x: number, y: number) => {
    setHistory((h) => [...h.slice(-20), currentProject.instances]);
    const id = `inst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    updateCurrentProject((p) => ({
      ...p,
      instances: [
        ...p.instances,
        {
          id,
          kind,
          x,
          y,
          scale: 0.92 + Math.random() * 0.16,
          flipX: Math.random() > 0.5 && kind !== 'bridge',
          bornAt: performance.now(),
        },
      ],
    }));
  };

  const handleMoveInstance = (id: string, x: number, y: number) => {
    updateCurrentProject((p) => ({
      ...p,
      instances: p.instances.map((i) => (i.id === id ? { ...i, x, y } : i)),
    }));
  };

  const handleUpdateInstance = (id: string, patch: Partial<PlacedInstance>) => {
    updateCurrentProject((p) => ({
      ...p,
      instances: p.instances.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }));
  };

  const handleDuplicateInstance = (id: string) => {
    const orig = currentProject.instances.find((i) => i.id === id);
    if (!orig) return;
    setHistory((h) => [...h.slice(-20), currentProject.instances]);
    const copy: PlacedInstance = {
      ...orig,
      id: `inst_${Date.now()}`,
      x: Math.min(0.92, orig.x + 0.05),
      y: Math.min(0.9, orig.y + 0.03),
      bornAt: performance.now(),
    };
    updateCurrentProject((p) => ({ ...p, instances: [...p.instances, copy] }));
    setSelectedInstanceId(copy.id);
  };

  const handleDeleteInstance = (id: string) => {
    setHistory((h) => [...h.slice(-20), currentProject.instances]);
    updateCurrentProject((p) => ({
      ...p,
      instances: p.instances.filter((i) => i.id !== id),
    }));
    if (selectedInstanceId === id) setSelectedInstanceId(null);
  };

  const handleUndo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    updateCurrentProject((p) => ({ ...p, instances: prev }));
  };

  const handleChangeLighting = (next: LightingState) => {
    setSkyBgOverride(null);
    updateCurrentProject((p) => ({ ...p, lighting: next }));
  };

  const handleSelectTimePreset = (preset: TimePreset) => {
    const cfg = TIME_PRESET_CONFIG[preset];
    setSkyBgOverride(null);
    updateCurrentProject((p) => ({
      ...p,
      lighting: {
        ...p.lighting,
        timePreset: preset,
        sunAngle: cfg.sunAngle,
        sunElevation: cfg.sunElevation,
        sunStrength: cfg.sunStrength,
        relightStrength: cfg.relightStrength,
      },
    }));
  };

  const handleAddLight = () => {
    if (currentProject.lighting.lights.length >= 6) return;
    const palette = ['#FF5EA8', '#52F29C', '#FFE66D', '#7C5CFF', '#63D8FF'];
    const id = `light_${Date.now()}`;
    const newLight: PointLight = {
      id,
      name: `${t.lightPrefix}${currentProject.lighting.lights.length + 1}`,
      x: 0.35 + Math.random() * 0.3,
      y: 0.38 + Math.random() * 0.28,
      z: 0.16,
      color: palette[currentProject.lighting.lights.length % palette.length],
      intensity: 1.25,
      radius: 0.3,
      enabled: true,
    };
    updateCurrentProject((p) => ({
      ...p,
      lighting: { ...p.lighting, lights: [...p.lighting.lights, newLight] },
    }));
    setSelectedLightId(id);
    setOverlays((o) => ({ ...o, showLightGizmos: true }));
    setActiveTool('light');
  };

  const handleUpdateLight = (id: string, patch: Partial<PointLight>) => {
    updateCurrentProject((p) => ({
      ...p,
      lighting: {
        ...p.lighting,
        lights: p.lighting.lights.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      },
    }));
  };

  const handleDeleteLight = (id: string) => {
    updateCurrentProject((p) => ({
      ...p,
      lighting: {
        ...p.lighting,
        lights: p.lighting.lights.filter((l) => l.id !== id),
      },
    }));
  };

  const handleExportZip = async () => {
    setExporting(true);
    try {
      const composite = stageExportRef.current?.() ?? null;
      await exportGameAssetPackZip({
        style: currentProject.stylePack,
        instances: currentProject.instances,
        spriteDefs: currentProject.spriteDefs,
        waterStrokes: currentProject.waterStrokes,
        lighting: currentProject.lighting,
        compositeDataUrl: composite,
      });
      showToast(t.toastExported);
    } catch (err) {
      showToast(t.toastExportFailed(err instanceof Error ? err.message : String(err)));
    } finally {
      setExporting(false);
    }
  };

  const selectedInstance = useMemo(
    () => currentProject.instances.find((i) => i.id === selectedInstanceId) || null,
    [currentProject.instances, selectedInstanceId]
  );
  const selectedInstanceDef = useMemo(
    () =>
      selectedInstance
        ? currentProject.spriteDefs.find((d) => d.kind === selectedInstance.kind) || null
        : null,
    [selectedInstance, currentProject.spriteDefs]
  );

  const viewModes: Array<{ id: ViewMode; label: string }> = [
    { id: 'color', label: t.viewScene },
    { id: 'mesh3d', label: t.viewMesh3d },
    { id: 'exploded', label: t.viewExploded },
    { id: 'depth', label: t.viewDepth },
    { id: 'normals', label: t.viewNormals },
  ];

  const activePortals = useMemo(
    () =>
      (WORLD_PORTALS[currentProject.id] || []).filter((pt) =>
        projects.some((p) => p.id === pt.targetProjectId)
      ),
    [currentProject.id, projects]
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOverFile(true);
      }}
      onDragLeave={() => setDragOverFile(false)}
      onDrop={handleDropFiles}
      className="h-screen w-screen overflow-hidden relative bg-[#0E1015] text-white"
    >
      {/* Dreamy Golden-White Cloud Flash on Portal Crossing / New Space Conjure */}
      <div
        className={`pointer-events-none fixed inset-0 z-50 transition-opacity duration-500 ${
          portalFlash ? 'opacity-80' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(255,252,238,0.95) 0%, rgba(255,232,184,0.65) 55%, rgba(255,255,255,0) 100%)',
        }}
      />

      {/* Drag-and-Drop Overlay */}
      {dragOverFile && (
        <div className="fixed inset-0 z-50 bg-amber-400/15 backdrop-blur-xs border-4 border-dashed border-amber-300/70 flex items-center justify-center pointer-events-none">
          <div className="glass-panel px-6 py-4 rounded-2xl text-sm font-semibold text-white flex items-center gap-2.5">
            <FolderUp className="w-5 h-5 text-amber-300" />
            {t.dropPngHint}
          </div>
        </div>
      )}

      {/* Full-Bleed Walkable 2.5D Diorama Studio Stage (only mounted when in Studio mode for crisp 60fps 3D) */}
      {!firstPersonOpen && (
        <IslandStage
          stylePack={currentProject.stylePack}
          spriteDefs={currentProject.spriteDefs}
          instances={currentProject.instances}
          selectedInstanceId={selectedInstanceId}
          selectedLightId={selectedLightId}
          activeTool={activeTool}
          activePlaceKind={activePlaceKind}
          viewMode={viewMode}
          backdrop={backdrop}
          lighting={currentProject.lighting}
          layers={layers}
          overlays={overlays}
          waterStrokes={currentProject.waterStrokes}
          windEnabled={windEnabled}
          windStrength={windStrength}
          customOverlays={[]}
          onPlaceInstance={handlePlaceInstance}
          onSelectInstance={(id) => {
            setSelectedInstanceId(id);
            if (id) setActivePopover(null);
          }}
          onMoveInstance={handleMoveInstance}
          onSelectLight={setSelectedLightId}
          onMoveLight={(id, x, y) => handleUpdateLight(id, { x, y })}
          onAddWaterStroke={(stroke: WaterStroke) =>
            updateCurrentProject((p) => ({ ...p, waterStrokes: [...p.waterStrokes, stroke] }))
          }
          onUpdateWaterStroke={(id, points) =>
            updateCurrentProject((p) => ({
              ...p,
              waterStrokes: p.waterStrokes.map((s) => (s.id === id ? { ...s, points } : s)),
            }))
          }
          stageExportRef={stageExportRef}
          portals={activePortals}
          onEnterPortal={handleEnterPortal}
          callSignal={callSignal}
          skyBgOverride={skyBgOverride}
          studioOpen={studioOpen}
          hideHint={Boolean(toast)}
          cameraZoom={cameraZoom}
          onChangeCameraZoom={setCameraZoom}
          explorerPosRef={explorerPosRef}
          paused={false}
          lang={lang}
        />
      )}

      {/* PRIMARY EXPERIENCE: True Stylized 3D Open Town World (Three.js + Ghibli/Sky Shaders!) */}
      {firstPersonOpen && (
        <SkyWorld3DStage
          styleId={
            (['autumn', 'ghibli', 'pixel', 'cyber'].includes(currentProject.stylePack.id)
              ? currentProject.stylePack.id
              : 'autumn') as WorldStyleId
          }
          worldSeed={world3dSeed}
          callSignal={callSignal}
          onConjureNewSpace={() => {
            setWorld3dSeed((s) => s + 137 + Math.floor(Math.random() * 400));
            triggerCloudFlash();
            skySound.playPortalShift();
            showToast(lang === 'en' ? 'Conjured fresh 3D valley & towns' : '已变幻全新 3D 城镇山谷');
          }}
          onTriggerLightCall={() => setCallSignal((c) => c + 1)}
          hideHint={Boolean(toast)}
          lang={lang}
        />
      )}

      {/* TOP-LEFT: Minimal Game World Pill + Audio + Language */}
      <div className="fixed top-4 left-4 z-30 flex items-center gap-2">
        <button
          onClick={() => {
            setDrawerOpen((v) => !v);
            setActivePopover(null);
          }}
          className="glass-pill flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-full hover:bg-zinc-900/80 transition cursor-pointer"
        >
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-amber-300 via-orange-400 to-rose-400 flex items-center justify-center text-zinc-950 shadow-sm">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div className="text-left leading-none">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <span>{getProjectName(currentProject, lang)}</span>
              <ChevronDown className="w-3.5 h-3.5 text-white/55" />
            </div>
          </div>
        </button>

        <button
          onClick={() => {
            const next = !soundMuted;
            setSoundMuted(next);
            skySound.setMuted(next);
          }}
          title={soundMuted ? t.soundOff : t.soundOn}
          className="glass-pill w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
        >
          {soundMuted ? <VolumeX className="w-4 h-4 text-white/45" /> : <Volume2 className="w-4 h-4 text-amber-200" />}
        </button>

        <button
          onClick={toggleLang}
          title={lang === 'en' ? '切换中文' : 'Switch to English'}
          className="glass-pill h-9 px-3 rounded-full flex items-center justify-center text-[11px] font-semibold tracking-wide text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
        >
          {lang === 'en' ? '中' : 'EN'}
        </button>

        {!firstPersonOpen && viewMode === 'color' && (
          <button
            onClick={() => setCameraZoom((z) => (z > 1.3 ? 1 : 2.2))}
            title={t.zoomTip}
            className={`glass-pill h-9 px-3 rounded-full flex items-center gap-1.5 text-[11px] font-semibold transition cursor-pointer ${
              cameraZoom > 1.15
                ? 'bg-amber-300/25 text-amber-100 border-amber-300/40'
                : 'text-white/80 hover:text-white hover:bg-white/15'
            }`}
          >
            {cameraZoom > 1.3 ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
            <span className="font-mono">{cameraZoom.toFixed(1)}×</span>
          </button>
        )}
      </div>

      {/* TOP-CENTER: Only visible when user expands Studio mode — keeps sky 100% pure by default! */}
      {studioOpen && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-30 glass-pill p-1 rounded-full flex items-center gap-0.5">
          {viewModes.map((vm) => {
            const active = viewMode === vm.id;
            return (
              <button
                key={vm.id}
                onClick={() => setViewMode(vm.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  active
                    ? 'bg-white text-zinc-950 font-semibold shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {vm.id === 'exploded' && <Layers className="w-3.5 h-3.5" />}
                {vm.label}
              </button>
            );
          })}
        </div>
      )}

      {/* TOP-RIGHT: Clean toggle between True 3D Open World and Nano Banana 3 Layered Island Studio */}
      {firstPersonOpen && (
        <div className="fixed top-4 right-4 z-30 flex items-center gap-1.5">
          <button
            onClick={() => {
              setFirstPersonOpen(false);
              setDrawerOpen(false);
            }}
            className="glass-pill h-9 px-3.5 rounded-full flex items-center gap-1.5 text-xs font-medium text-white/85 hover:text-white hover:bg-white/15 transition cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-amber-200" />
            <span>{lang === 'en' ? 'Island Studio' : '浮空工坊'}</span>
          </button>
        </div>
      )}

      {!firstPersonOpen && (
        <div className="fixed top-4 right-4 z-30 flex items-center gap-1.5">
          {!studioOpen && (
            <button
              onClick={() => {
                setStudioOpen(false);
                setActivePopover(null);
                setDrawerOpen(false);
                setViewMode('color');
                setFirstPersonOpen(true);
              }}
              title={t.enterWorldTip}
              className="h-9 px-3.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-200 to-sky-200 hover:brightness-105 text-zinc-950 font-semibold flex items-center gap-1.5 text-xs shadow-lg border border-white/50 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? '3D Open World' : '3D 开放城镇'}</span>
            </button>
          )}
          {studioOpen && (
          <div className="glass-pill p-1 rounded-full flex items-center gap-0.5">
            <button
              onClick={() => {
                setActivePopover((p) => (p === 'lighting' ? null : 'lighting'));
                setDrawerOpen(false);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                activePopover === 'lighting'
                  ? 'bg-white text-zinc-950 font-semibold'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {t.btnLighting}
            </button>

            <button
              onClick={() => {
                setActivePopover((p) => (p === 'layers' ? null : 'layers'));
                setDrawerOpen(false);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                activePopover === 'layers'
                  ? 'bg-white text-zinc-950 font-semibold'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {t.btnLayers}
            </button>

            <button
              onClick={() => {
                setModalTab('ai');
                setModalOpen(true);
                setActivePopover(null);
              }}
              title={t.tooltipAiStudio}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-amber-200 hover:bg-amber-400/18 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t.btnAI}
            </button>

            <button
              onClick={handleExportZip}
              disabled={exporting}
              title={t.tooltipExport}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-zinc-950 hover:bg-amber-200 text-xs font-semibold transition cursor-pointer"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {t.btnExport}
            </button>
          </div>
        )}

        <button
          onClick={() => {
            setStudioOpen((v) => {
              const next = !v;
              if (!next) {
                setActivePopover(null);
                if (viewMode !== 'color') setViewMode('color');
              }
              return next;
            });
          }}
          className={`glass-pill h-9 px-3.5 rounded-full flex items-center gap-1.5 text-xs font-medium transition cursor-pointer ${
            studioOpen ? 'bg-white text-zinc-950 font-semibold' : 'text-white/80 hover:text-white hover:bg-white/15'
          }`}
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>{t.btnStudio}</span>
        </button>

        <button
          onClick={() => {
            setModalTab('ai');
            setModalOpen(true);
            setDrawerOpen(false);
            setActivePopover(null);
          }}
          title={t.tooltipNewProject}
          className="glass-pill w-9 h-9 rounded-full flex items-center justify-center text-amber-200 hover:bg-amber-400/20 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
      )}

      {/* BOTTOM-CENTER: Clean Sky-Game Hotbar */}
      {!firstPersonOpen && (
        <FloatingDock
        stylePack={currentProject.stylePack}
        spriteDefs={currentProject.spriteDefs}
        activeTool={activeTool}
        activePlaceKind={activePlaceKind}
        waterStrokeCount={currentProject.waterStrokes.length}
        canUndo={history.length > 0}
        selectedInstance={selectedInstance}
        selectedInstanceDef={selectedInstanceDef}
        onSelectTool={(tool) => {
          setActiveTool(tool);
          if (tool !== 'select') setSelectedInstanceId(null);
          if (tool === 'light') {
            setOverlays((o) => ({ ...o, showLightGizmos: true }));
          }
          if (viewMode !== 'color') setViewMode('color');
        }}
        onSelectPlaceKind={(kind) => {
          setActivePlaceKind(kind);
          setActiveTool('place');
          setSelectedInstanceId(null);
          if (viewMode !== 'color') setViewMode('color');
        }}
        onTriggerLightCall={() => setCallSignal((c) => c + 1)}
        onConjureNewSpace={handleConjureNewSpace}
        onClearWater={() => updateCurrentProject((p) => ({ ...p, waterStrokes: [] }))}
        onUndo={handleUndo}
        onOpenAddSprite={() => {
          setModalTab('ai');
          setModalOpen(true);
        }}
        onUpdateInstance={handleUpdateInstance}
        onDuplicateInstance={handleDuplicateInstance}
        onDeleteInstance={handleDeleteInstance}
        lang={lang}
      />
      )}

      {/* Collapsible Drawers */}
      <ProjectDrawer
        open={drawerOpen}
        projects={projects}
        activeProjectId={currentProject.id}
        onSelectProject={(id) => handleSelectProject(id, true)}
        onDeleteProject={(id) => {
          deleteUserProject(id);
          setProjects((prev) => prev.filter((p) => p.id !== id));
          if (activeProjectId === id) setActiveProjectId('proj_autumn');
          showToast(t.toastDeletedProject);
        }}
        onOpenCreateProject={() => {
          setModalTab('create');
          setModalOpen(true);
        }}
        onClose={() => setDrawerOpen(false)}
        lang={lang}
      />

      <LightingPopover
        open={activePopover === 'lighting'}
        lighting={currentProject.lighting}
        selectedLightId={selectedLightId}
        windEnabled={windEnabled}
        windStrength={windStrength}
        onChangeLighting={handleChangeLighting}
        onSelectTimePreset={handleSelectTimePreset}
        onSelectLight={(id) => {
          setSelectedLightId(id);
          setOverlays((o) => ({ ...o, showLightGizmos: true }));
        }}
        onAddLight={handleAddLight}
        onUpdateLight={handleUpdateLight}
        onDeleteLight={handleDeleteLight}
        onToggleWind={() => setWindEnabled((w) => !w)}
        onChangeWindStrength={setWindStrength}
        lang={lang}
      />

      <LayersPopover
        open={activePopover === 'layers'}
        layers={layers}
        overlays={overlays}
        backdrop={backdrop}
        onToggleLayer={(k) => setLayers((prev) => ({ ...prev, [k]: !prev[k] }))}
        onToggleOverlay={(k) => setOverlays((prev) => ({ ...prev, [k]: !prev[k] }))}
        onSelectBackdrop={setBackdrop}
        onResetScene={() => {
          const fresh = createBuiltinProjects().find((b) => b.id === currentProject.id);
          if (fresh) {
            updateCurrentProject(() => fresh);
            setSkyBgOverride(null);
            showToast(t.toastReset);
          }
        }}
        onClearScene={() => {
          setHistory((h) => [...h.slice(-20), currentProject.instances]);
          updateCurrentProject((p) => ({ ...p, instances: [], waterStrokes: [] }));
          setSelectedInstanceId(null);
          showToast(t.toastCleared);
        }}
        lang={lang}
      />

      {/* Create / Import / Nano Banana 3 Conjure Modal */}
      <ProjectModal
        open={modalOpen}
        initialTab={modalTab}
        currentStyleId={currentProject.stylePack.id}
        apiSettings={apiSettings}
        onSaveApiSettings={(cfg) => {
          setApiSettings(cfg);
          localStorage.setItem(API_STORAGE_KEY, JSON.stringify(cfg));
        }}
        onClose={() => setModalOpen(false)}
        onCreateProject={(proj) => {
          saveUserProject(proj);
          setProjects((prev) => [...prev, proj]);
          setActiveProjectId(proj.id);
          setSkyBgOverride(null);
          setViewMode('color');
          setActiveTool('walk');
          triggerCloudFlash();
          showToast(t.toastCreatedProject(proj.name));
        }}
        onAddSpriteToCurrent={(def) => {
          updateCurrentProject((p) => ({ ...p, spriteDefs: [...p.spriteDefs, def] }));
          setActivePlaceKind(def.kind);
          setActiveTool('place');
          showToast(t.toastAddedSprite(getSpriteLabel(def, lang)));
        }}
        onReplaceMapsOnCurrent={(patch) => {
          updateCurrentProject((p) => ({
            ...p,
            stylePack: { ...p.stylePack, ...patch },
          }));
        }}
        lang={lang}
      />

      {/* Minimal Toast — cleanly occupies the hint slot so pills never collide */}
      {toast && (
        <div
          className={`fixed ${
            studioOpen ? 'top-[62px]' : 'top-4'
          } left-1/2 -translate-x-1/2 z-50 glass-pill px-4 py-1.5 rounded-full text-xs text-amber-100 border-amber-300/35 pointer-events-none shadow-lg`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

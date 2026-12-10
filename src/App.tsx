import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  Download,
  FolderUp,
  Layers,
  Loader2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Sun,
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
import { DEFAULT_API_SETTINGS, trimTransparentPng } from './services/nanoBanana';
import { exportGameAssetPackZip } from './engine/exporter';
import { IslandStage } from './components/IslandStage';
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
    if (w && ['loft', 'autumn', 'ghibli', 'pixel', 'cyber'].includes(w)) {
      return `proj_${w}`;
    }
  }
  return 'proj_loft';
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

  const [activeTool, setActiveTool] = useState<ToolMode>('select');
  const [activePlaceKind, setActivePlaceKind] = useState<AssetKind>('cottage');
  const [viewMode, setViewMode] = useState<ViewMode>('color');
  const [backdrop, setBackdrop] = useState<CanvasBackdrop>('paper');

  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [selectedLightId, setSelectedLightId] = useState<string | null>(null);
  const [windEnabled, setWindEnabled] = useState<boolean>(true);
  const [windStrength, setWindStrength] = useState<number>(1.0);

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
  const [modalTab, setModalTab] = useState<ProjectModalTab>('create');
  const [dragOverFile, setDragOverFile] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [ballCount, setBallCount] = useState<number>(0);
  const [clearBallsSignal, setClearBallsSignal] = useState<number>(0);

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

  // Load dynamic Agent-registered packs from public/assets/packs.json + user projects from IndexedDB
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

  // Switch project cleanly
  const handleSelectProject = (id: string) => {
    setActiveProjectId(id);
    setSelectedInstanceId(null);
    setSelectedLightId(null);
    setHistory([]);
    const target = projects.find((p) => p.id === id);
    if (target?.spriteDefs[0]) {
      setActivePlaceKind(target.spriteDefs[0].kind);
    }
  };

  // Global drag-and-drop PNG directly onto viewport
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

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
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
        setActivePopover(null);
        setDrawerOpen(false);
        setSelectedInstanceId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedInstanceId, currentProject, history]);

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
    setSelectedInstanceId(id);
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
    updateCurrentProject((p) => ({ ...p, lighting: next }));
  };

  const handleSelectTimePreset = (preset: TimePreset) => {
    const cfg = TIME_PRESET_CONFIG[preset];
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
      {/* Drag-and-Drop Overlay */}
      {dragOverFile && (
        <div className="fixed inset-0 z-50 bg-indigo-500/20 backdrop-blur-xs border-4 border-dashed border-indigo-400 flex items-center justify-center pointer-events-none">
          <div className="glass-panel px-6 py-4 rounded-2xl text-sm font-semibold text-white flex items-center gap-2.5">
            <FolderUp className="w-5 h-5 text-amber-300" />
            {t.dropPngHint}
          </div>
        </div>
      )}

      {/* Full-Bleed Edge-to-Edge Interactive 2.5D/3D Stage */}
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
        clearBallsSignal={clearBallsSignal}
        onBallCountChange={setBallCount}
        lang={lang}
      />

      {/* TOP-LEFT: Floating Project Switcher Pill + New + EN/中 Toggle */}
      <div className="fixed top-4 left-4 z-30 flex items-center gap-2">
        <button
          onClick={() => {
            setDrawerOpen((v) => !v);
            setActivePopover(null);
          }}
          className="glass-pill flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-full hover:bg-zinc-900/85 transition cursor-pointer"
        >
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 flex items-center justify-center text-white shadow-sm">
            <Box className="w-3.5 h-3.5" />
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
            setModalTab('create');
            setModalOpen(true);
            setDrawerOpen(false);
            setActivePopover(null);
          }}
          title={t.tooltipNewProject}
          className="glass-pill w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>

        <button
          onClick={toggleLang}
          title={lang === 'en' ? '切换中文' : 'Switch to English'}
          className="glass-pill h-9 px-3 rounded-full flex items-center justify-center text-[11px] font-semibold tracking-wide text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
        >
          {lang === 'en' ? '中' : 'EN'}
        </button>
      </div>

      {/* TOP-CENTER: Floating View Mode Segmented Pill */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-30 glass-pill p-1 rounded-full flex items-center gap-0.5">
        {viewModes.map((vm) => {
          const active = viewMode === vm.id;
          return (
            <button
              key={vm.id}
              onClick={() => setViewMode(vm.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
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

      {/* TOP-RIGHT: Floating Minimal Controls */}
      <div className="fixed top-4 right-4 z-30 glass-pill p-1 rounded-full flex items-center gap-0.5">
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

        <div className="w-px h-4 bg-white/15 mx-0.5" />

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

      {/* BOTTOM-CENTER: macOS-Style Floating Asset & Tool Dock */}
      <FloatingDock
        stylePack={currentProject.stylePack}
        spriteDefs={currentProject.spriteDefs}
        activeTool={activeTool}
        activePlaceKind={activePlaceKind}
        waterStrokeCount={currentProject.waterStrokes.length}
        ballCount={ballCount}
        canUndo={history.length > 0}
        selectedInstance={selectedInstance}
        selectedInstanceDef={selectedInstanceDef}
        onSelectTool={(t) => {
          setActiveTool(t);
          if (t === 'light') {
            setOverlays((o) => ({ ...o, showLightGizmos: true }));
          }
          if ((t === 'light' || t === 'torch' || t === 'play' || t === 'balls') && viewMode !== 'color' && viewMode !== 'mesh3d') {
            setViewMode('color');
          }
          if ((t === 'play' || t === 'balls') && viewMode !== 'color') {
            setViewMode('color');
          }
        }}
        onSelectPlaceKind={(kind) => {
          setActivePlaceKind(kind);
          setActiveTool('place');
          if (viewMode !== 'color') setViewMode('color');
        }}
        onClearWater={() => updateCurrentProject((p) => ({ ...p, waterStrokes: [] }))}
        onClearBalls={() => setClearBallsSignal((c) => c + 1)}
        onUndo={handleUndo}
        onOpenAddSprite={() => {
          setModalTab('import');
          setModalOpen(true);
        }}
        onUpdateInstance={handleUpdateInstance}
        onDuplicateInstance={handleDuplicateInstance}
        onDeleteInstance={handleDeleteInstance}
        lang={lang}
      />

      {/* BOTTOM-RIGHT: Sleek Daylight Sun-Arc Slider (for sunlit Real Interior & daylight scenes) */}
      {viewMode === 'color' && currentProject.stylePack.id === 'loft' && (
        <div className="fixed bottom-4 right-4 z-30 glass-pill hidden md:flex items-center gap-2.5 px-3.5 py-2 rounded-full text-xs text-white/85">
          <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="text-[11px] font-medium text-white/75 whitespace-nowrap">
            {t.sunArcLabel}
          </span>
          <input
            type="range"
            min={240}
            max={355}
            step={1}
            value={Math.max(240, Math.min(355, Math.round(currentProject.lighting.sunAngle)))}
            onChange={(e) => {
              const angle = Number(e.target.value);
              const tNorm = (angle - 240) / (355 - 240);
              const elev = 58 - Math.abs(tNorm - 0.5) * 44;
              handleChangeLighting({
                ...currentProject.lighting,
                timePreset: tNorm < 0.35 ? 'noon' : 'golden',
                sunAngle: angle,
                sunElevation: elev,
                relightStrength: Math.max(0.22, currentProject.lighting.relightStrength),
              });
            }}
            className="studio-slider w-24"
            title={t.sunAngle}
          />
          <span className="font-mono text-[10px] text-white/55 w-7 text-right">
            {Math.round(currentProject.lighting.sunAngle)}°
          </span>
        </div>
      )}

      {/* Collapsible Floating Drawers */}
      <ProjectDrawer
        open={drawerOpen}
        projects={projects}
        activeProjectId={currentProject.id}
        onSelectProject={handleSelectProject}
        onDeleteProject={(id) => {
          deleteUserProject(id);
          setProjects((prev) => prev.filter((p) => p.id !== id));
          if (activeProjectId === id) setActiveProjectId('proj_loft');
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

      {/* Create Project / Import / Nano Banana 3 Modal */}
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
          setViewMode('color');
          if (proj.spriteDefs[0]) {
            setActivePlaceKind(proj.spriteDefs[0].kind);
            setActiveTool('place');
          }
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

      {/* Minimal Toast */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 glass-pill px-4 py-1.5 rounded-full text-xs text-white/95 pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}

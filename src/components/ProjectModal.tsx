import React, { useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  Copy,
  FolderPlus,
  ImagePlus,
  KeyRound,
  Layers,
  Loader2,
  PackageOpen,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  ApiSettings,
  LayerCategory,
  PlacedInstance,
  SpriteDefinition,
  StylePack,
} from '../types/world';
import type { WorldProject } from '../engine/projectStore';
import { DEFAULT_LIGHTING } from '../engine/presets';
import {
  decomposeIsometricSceneWithNB3,
  generateGameSpriteWithNB3,
  trimTransparentPng,
} from '../services/nanoBanana';
import { COPY, type Lang } from '../i18n';

export type ProjectModalTab = 'create' | 'import' | 'ai' | 'api';

interface ProjectModalProps {
  open: boolean;
  initialTab: ProjectModalTab;
  currentStyleId: string;
  apiSettings: ApiSettings;
  onSaveApiSettings: (cfg: ApiSettings) => void;
  onClose: () => void;
  onCreateProject: (project: WorldProject) => void;
  onAddSpriteToCurrent: (def: SpriteDefinition) => void;
  onReplaceMapsOnCurrent: (patch: { terrainUrl?: string; normalUrl?: string; depthUrl?: string }) => void;
  lang: Lang;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  initialTab,
  currentStyleId,
  apiSettings,
  onSaveApiSettings,
  onClose,
  onCreateProject,
  onAddSpriteToCurrent,
  onReplaceMapsOnCurrent,
  lang,
}) => {
  const t = COPY[lang];
  const [tab, setTab] = useState<ProjectModalTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  // Create New Project form state
  const [newProjName, setNewProjName] = useState<string>(t.defaultNewName);
  const [newTerrainUrl, setNewTerrainUrl] = useState<string>('');
  const [newNormalUrl, setNewNormalUrl] = useState<string>('');
  const [newDepthUrl, setNewDepthUrl] = useState<string>('');
  const [newPixelated, setNewPixelated] = useState(false);
  const [newParticles, setNewParticles] = useState<'leaves' | 'fireflies' | 'sakura'>('fireflies');
  const [newSprites, setNewSprites] = useState<Array<{ name: string; url: string; category: LayerCategory }>>([]);

  // AI tab state
  const [aiMode, setAiMode] = useState<'sprite' | 'decompose'>('sprite');
  const [aiLabel, setAiLabel] = useState('温泉汤屋');
  const [aiPrompt, setAiPrompt] = useState('cozy wooden hot spring bathhouse with rising steam');
  const [aiCategory, setAiCategory] = useState<LayerCategory>('architecture');
  const [aiSceneImg, setAiSceneImg] = useState<string | null>(null);

  const [draftApi, setDraftApi] = useState<ApiSettings>(apiSettings);

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setDraftApi(apiSettings);
      setErrorMsg('');
      setStatusMsg('');
    }
  }, [open, initialTab, apiSettings]);

  if (!open) return null;

  // Create a brand-new standalone project from user's uploaded files
  const handleCreateCustomProject = () => {
    if (!newTerrainUrl) {
      setErrorMsg(t.errNeedTerrain);
      return;
    }
    const id = `user_${Date.now()}`;
    const spritesRecord: Record<string, string> = {};
    const defs: SpriteDefinition[] = [];
    newSprites.forEach((sp, idx) => {
      const kind = `sp_${idx}_${sp.name.replace(/[^a-z0-9]/gi, '').toLowerCase() || idx}`;
      spritesRecord[kind] = sp.url;
      defs.push({
        kind,
        label: sp.name.slice(0, 8),
        labelEn: sp.name,
        category: sp.category,
        defaultWidthRatio: sp.category === 'architecture' ? 0.14 : 0.11,
        footPivot: { x: 0.5, y: 0.9 },
        windWeight: sp.category === 'foliage' ? 0.9 : 0,
        customUrl: sp.url,
      });
    });

    const project: WorldProject = {
      id,
      name: newProjName.trim() || '未命名世界',
      subtitle: '自定义项目',
      builtin: false,
      updatedAt: Date.now(),
      stylePack: {
        id,
        name: newProjName.trim() || '未命名世界',
        nameEn: id,
        tagline: '自定义项目',
        accent: '#6366F1',
        accentSoft: '#EEF2FF',
        particleType: newParticles,
        pixelated: newPixelated,
        terrainUrl: newTerrainUrl,
        normalUrl: newNormalUrl || '/assets/shared/terrain_normal.png',
        depthUrl: newDepthUrl || '/assets/shared/terrain_depth.png',
        sprites: spritesRecord,
      },
      spriteDefs: defs,
      instances: [],
      waterStrokes: [],
      lighting: DEFAULT_LIGHTING,
      stageBg: {
        day: 'radial-gradient(ellipse at 50% 40%, #262A36 0%, #14171F 60%, #0A0C10 100%)',
        night: 'radial-gradient(ellipse at 50% 40%, #141B2E 0%, #080A10 100%)',
      },
    };

    onCreateProject(project);
    onClose();
  };

  // Add PNGs while creating new project
  const handlePickNewProjectSprites = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setBusy(true);
    try {
      const added: Array<{ name: string; url: string; category: LayerCategory }> = [];
      for (const f of files) {
        const raw = await fileToDataUrl(f);
        const trimmed = await trimTransparentPng(raw);
        const name = f.name.replace(/\.[^.]+$/, '');
        const cat: LayerCategory = /tree|leaf|bush|sakura|pine|树|草|花/i.test(name)
          ? 'foliage'
          : /house|cottage|tower|mill|shop|屋|房|塔|城/i.test(name)
          ? 'architecture'
          : 'props';
        added.push({ name, url: trimmed.trimmedUrl, category: cat });
      }
      setNewSprites((prev) => [...prev, ...added]);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  // Import ZIP as a new project
  const handleImportZipAsProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const zip = await JSZip.loadAsync(file);
      const manifestFile = zip.file('manifest.json');
      const manifest = manifestFile ? JSON.parse(await manifestFile.async('text')) : null;

      let terrainUrl = '';
      let normalUrl = '/assets/shared/terrain_normal.png';
      let depthUrl = '/assets/shared/terrain_depth.png';
      const sprites: Record<string, string> = {};
      const defs: SpriteDefinition[] = [];

      for (const entry of Object.values(zip.files).filter((f) => !f.dir)) {
        const lower = entry.name.toLowerCase();
        if (!/\.(png|jpg|jpeg|webp)$/.test(lower)) continue;
        const blob = await entry.async('blob');
        const mime = lower.endsWith('.png') ? 'image/png' : 'image/jpeg';
        const dataUrl = await blobToDataUrl(new Blob([blob], { type: mime }));
        if (lower.includes('normal')) normalUrl = dataUrl;
        else if (lower.includes('depth')) depthUrl = dataUrl;
        else if (lower.includes('terrain')) terrainUrl = dataUrl;
        else if (lower.startsWith('sprites/') || !lower.includes('preview_composite')) {
          const base = entry.name.split('/').pop()!.replace(/\.[^.]+$/, '').toLowerCase();
          sprites[base] = dataUrl;
          const m = manifest?.sprites?.find((s: any) => s.kind === base);
          defs.push({
            kind: base,
            label: m?.label || base.slice(0, 8),
            labelEn: base,
            category: m?.category || 'props',
            defaultWidthRatio: m?.defaultWidthRatio || 0.12,
            footPivot: m?.footPivot || { x: 0.5, y: 0.9 },
            windWeight: m?.windWeight ?? 0,
            customUrl: dataUrl,
          });
        }
      }

      const id = `zip_${Date.now()}`;
      const name = manifest?.style?.name || file.name.replace(/\.zip$/i, '').slice(0, 12);
      const restoredInstances: PlacedInstance[] = Array.isArray(manifest?.instances)
        ? manifest.instances.map((i: any, idx: number) => ({
            id: i.id || `zi_${idx}`,
            kind: i.kind,
            x: i.positionNorm?.x ?? 0.5,
            y: i.positionNorm?.y ?? 0.5,
            scale: i.scale ?? 1,
            flipX: Boolean(i.flipX),
            bornAt: 0,
          }))
        : [];

      const stylePack: StylePack = {
        id,
        name,
        nameEn: name,
        tagline: 'ZIP 导入项目',
        accent: '#6366F1',
        accentSoft: '#EEF2FF',
        particleType: 'fireflies',
        pixelated: Boolean(manifest?.style?.pixelated),
        terrainUrl: terrainUrl || '/assets/autumn/terrain.jpg',
        normalUrl,
        depthUrl,
        sprites,
      };

      onCreateProject({
        id,
        name,
        subtitle: 'ZIP 导入项目',
        builtin: false,
        updatedAt: Date.now(),
        stylePack,
        spriteDefs: defs,
        instances: restoredInstances,
        waterStrokes: manifest?.waterStrokes || [],
        lighting: manifest?.lighting || DEFAULT_LIGHTING,
        stageBg: {
          day: 'radial-gradient(ellipse at 50% 40%, #262A36 0%, #14171F 60%, #0A0C10 100%)',
          night: 'radial-gradient(ellipse at 50% 40%, #141B2E 0%, #080A10 100%)',
        },
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  // Add PNGs directly to current active project
  const handleAddPngsToCurrent = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setBusy(true);
    try {
      for (let i = 0; i < files.length; i++) {
        const raw = await fileToDataUrl(files[i]);
        const trimmed = await trimTransparentPng(raw);
        const name = files[i].name.replace(/\.[^.]+$/, '');
        onAddSpriteToCurrent({
          kind: `loc_${Date.now()}_${i}`,
          label: name.slice(0, 8),
          labelEn: name,
          category: 'props',
          defaultWidthRatio: 0.12,
          footPivot: { x: 0.5, y: 0.9 },
          windWeight: 0.12,
          customUrl: trimmed.trimmedUrl,
        });
      }
      setStatusMsg(`已添加 ${files.length} 个透明物件到底部素材栏`);
      setTimeout(() => onClose(), 700);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleAiRun = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      if (aiMode === 'sprite') {
        setStatusMsg(t.aiGenerating);
        const res = await generateGameSpriteWithNB3(apiSettings, aiPrompt, currentStyleId);
        onAddSpriteToCurrent({
          kind: `ai_${Date.now()}`,
          label: aiLabel.trim() || 'AI Sprite',
          labelEn: aiLabel.trim() || aiPrompt.slice(0, 20),
          category: aiCategory,
          defaultWidthRatio: aiCategory === 'architecture' ? 0.14 : 0.11,
          footPivot: { x: 0.5, y: 0.9 },
          windWeight: aiCategory === 'foliage' ? 0.9 : 0,
          customUrl: res.imageUrl,
        });
        setStatusMsg(t.aiAdded);
        setTimeout(() => onClose(), 700);
      } else {
        if (!aiSceneImg) throw new Error(t.aiNeedScene);
        const res = await decomposeIsometricSceneWithNB3(apiSettings, aiSceneImg, setStatusMsg);
        const id = `ai_world_${Date.now()}`;
        const archDef: SpriteDefinition = {
          kind: 'ai_arch_layer',
          label: '建筑层',
          labelEn: 'Architecture',
          category: 'architecture',
          defaultWidthRatio: 1,
          footPivot: { x: 0.5, y: 0.5 },
          windWeight: 0,
          customUrl: res.architectureUrl,
        };
        const folDef: SpriteDefinition = {
          kind: 'ai_fol_layer',
          label: '植被层',
          labelEn: 'Foliage',
          category: 'foliage',
          defaultWidthRatio: 1,
          footPivot: { x: 0.5, y: 0.5 },
          windWeight: 0.25,
          customUrl: res.foliageUrl,
        };
        onCreateProject({
          id,
          name: 'AI 拆层世界',
          subtitle: 'Nano Banana 3 自动拆解',
          builtin: false,
          updatedAt: Date.now(),
          stylePack: {
            id,
            name: 'AI 拆层世界',
            nameEn: 'AI World',
            tagline: '自动拆解',
            accent: '#818CF8',
            accentSoft: '#EEF2FF',
            particleType: 'fireflies',
            terrainUrl: res.terrainUrl,
            normalUrl: res.normalUrl,
            depthUrl: res.depthUrl,
            sprites: {
              ai_arch_layer: res.architectureUrl,
              ai_fol_layer: res.foliageUrl,
            },
          },
          spriteDefs: [archDef, folDef],
          instances: [
            { id: 'dec_1', kind: 'ai_arch_layer', x: 0.5, y: 0.5, scale: 1, bornAt: 0 },
            { id: 'dec_2', kind: 'ai_fol_layer', x: 0.5, y: 0.501, scale: 1, bornAt: 0 },
          ],
          waterStrokes: [],
          lighting: DEFAULT_LIGHTING,
          stageBg: {
            day: 'radial-gradient(ellipse at 50% 40%, #242736 0%, #10121A 100%)',
            night: 'radial-gradient(ellipse at 50% 40%, #141929 0%, #07090F 100%)',
          },
        });
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: ProjectModalTab; label: string; icon: React.ReactNode }> = [
    { id: 'create', label: t.tabCreate, icon: <FolderPlus className="w-3.5 h-3.5" /> },
    { id: 'import', label: t.tabImport, icon: <ImagePlus className="w-3.5 h-3.5" /> },
    { id: 'ai', label: t.tabAI, icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'api', label: t.tabAPI, icon: <KeyRound className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg glass-panel rounded-2xl overflow-hidden text-white">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  tab === t.id
                    ? 'bg-white text-zinc-950 font-semibold'
                    : 'text-white/60 hover:text-white hover:bg-white/8'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-white/45 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {tab === 'create' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  placeholder={t.projectNamePlaceholder}
                  className="col-span-2 px-3 py-2 rounded-xl bg-white/[0.07] border border-white/12 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/35"
                />
                <select
                  value={newParticles}
                  onChange={(e) => setNewParticles(e.target.value as any)}
                  className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/12 text-xs text-white"
                >
                  <option value="fireflies">{t.particlesFireflies}</option>
                  <option value="leaves">{t.particlesLeaves}</option>
                  <option value="sakura">{t.particlesSakura}</option>
                </select>
              </div>

              {/* Terrain + Optional PBR */}
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col items-center justify-center h-20 rounded-xl border border-dashed border-white/20 hover:border-white/45 bg-white/[0.04] cursor-pointer overflow-hidden relative">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setNewTerrainUrl(await fileToDataUrl(f));
                    }}
                    className="hidden"
                  />
                  {newTerrainUrl ? (
                    <img src={newTerrainUrl} alt="terrain" className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <Upload className="w-4 h-4 text-amber-300 mb-1" />
                      <span className="text-[11px] text-white/75">{t.terrainRequired}</span>
                    </>
                  )}
                </label>

                <label className="flex flex-col items-center justify-center h-20 rounded-xl border border-dashed border-white/15 hover:border-white/35 bg-white/[0.03] cursor-pointer overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setNewNormalUrl(await fileToDataUrl(f));
                    }}
                    className="hidden"
                  />
                  {newNormalUrl ? (
                    <img src={newNormalUrl} alt="normal" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[11px] text-white/45">{t.normalOptional}</span>
                  )}
                </label>

                <label className="flex flex-col items-center justify-center h-20 rounded-xl border border-dashed border-white/15 hover:border-white/35 bg-white/[0.03] cursor-pointer overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setNewDepthUrl(await fileToDataUrl(f));
                    }}
                    className="hidden"
                  />
                  {newDepthUrl ? (
                    <img src={newDepthUrl} alt="depth" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[11px] text-white/45">{t.depthOptional}</span>
                  )}
                </label>
              </div>

              {/* Sprites upload */}
              <div className="space-y-2">
                <label className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-white/20 hover:border-white/40 bg-white/[0.04] cursor-pointer text-xs text-white/80">
                  <input
                    type="file"
                    accept="image/png"
                    multiple
                    onChange={handlePickNewProjectSprites}
                    className="hidden"
                  />
                  <ImagePlus className="w-4 h-4 text-emerald-300" />
                  {t.addRgbaSprites(newSprites.length)}
                </label>
                {newSprites.length > 0 && (
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-1">
                    {newSprites.map((sp, i) => (
                      <div
                        key={i}
                        className="w-11 h-11 rounded-lg bg-white/10 p-1 shrink-0 flex items-center justify-center"
                      >
                        <img src={sp.url} alt={sp.name} className="max-w-full max-h-full object-contain" />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs text-white/65 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPixelated}
                    onChange={(e) => setNewPixelated(e.target.checked)}
                    className="rounded"
                  />
                  {t.pixelCrisp}
                </label>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/16 text-xs text-white/85 cursor-pointer">
                    <input type="file" accept=".zip" onChange={handleImportZipAsProject} className="hidden" />
                    <PackageOpen className="w-3.5 h-3.5" />
                    {t.importZip}
                  </label>
                  <button
                    onClick={handleCreateCustomProject}
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-white text-zinc-950 hover:bg-amber-200 text-xs font-semibold transition cursor-pointer"
                  >
                    {t.createAndEnter}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'import' && (
            <div className="space-y-3.5">
              <label className="flex flex-col items-center justify-center py-6 rounded-2xl border border-dashed border-white/20 hover:border-white/45 bg-white/[0.04] cursor-pointer gap-1.5">
                <input type="file" accept="image/png" multiple onChange={handleAddPngsToCurrent} className="hidden" />
                <ImagePlus className="w-5 h-5 text-amber-300" />
                <span className="text-xs font-medium text-white/85">{t.batchAddPng}</span>
                <span className="text-[11px] text-white/45">{t.batchAddSub}</span>
              </label>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['terrainUrl', t.replaceTerrain],
                    ['normalUrl', t.replaceNormal],
                    ['depthUrl', t.replaceDepth],
                  ] as const
                ).map(([slot, label]) => (
                  <label
                    key={slot}
                    className="py-2.5 text-center rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs text-white/80 cursor-pointer"
                  >
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        onReplaceMapsOnCurrent({ [slot]: await fileToDataUrl(f) });
                        setStatusMsg(`${t.replacedPrefix}${label}`);
                      }}
                      className="hidden"
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-indigo-500/12 border border-indigo-400/25 flex items-center justify-between gap-3">
                <div className="text-[11px] text-indigo-100/85 leading-relaxed">
                  {t.agentHintPrefix} <code className="px-1 bg-white/10 rounded">SKILL.md</code> {t.agentHintMid}{' '}
                  <code className="px-1 bg-white/10 rounded">npm run add-pack</code> {t.agentHintSuffix}
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(t.agentPrompt);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1600);
                  }}
                  className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-500 text-white text-[11px] font-medium cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copied ? t.copied : t.copyPrompt}
                </button>
              </div>
            </div>
          )}

          {tab === 'ai' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1.5 bg-white/[0.06] p-1 rounded-xl">
                <button
                  onClick={() => setAiMode('sprite')}
                  className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    aiMode === 'sprite' ? 'bg-white text-zinc-950 font-semibold' : 'text-white/65'
                  }`}
                >
                  {t.aiModeSprite}
                </button>
                <button
                  onClick={() => setAiMode('decompose')}
                  className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    aiMode === 'decompose' ? 'bg-white text-zinc-950 font-semibold' : 'text-white/65'
                  }`}
                >
                  {t.aiModeDecompose}
                </button>
              </div>

              {aiMode === 'sprite' ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={aiLabel}
                      onChange={(e) => setAiLabel(e.target.value)}
                      placeholder={t.spriteNamePlaceholder}
                      className="px-3 py-2 rounded-xl bg-white/[0.07] border border-white/12 text-xs text-white"
                    />
                    <select
                      value={aiCategory}
                      onChange={(e) => setAiCategory(e.target.value as LayerCategory)}
                      className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/12 text-xs text-white"
                    >
                      <option value="architecture">{t.catArch}</option>
                      <option value="foliage">{t.catFoliage}</option>
                      <option value="props">{t.catProps}</option>
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.07] border border-white/12 text-xs text-white"
                  />
                </>
              ) : (
                <label className="flex flex-col items-center justify-center py-6 rounded-2xl border border-dashed border-white/20 hover:border-white/40 bg-white/[0.04] cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setAiSceneImg(await fileToDataUrl(f));
                    }}
                    className="hidden"
                  />
                  {aiSceneImg ? (
                    <img src={aiSceneImg} alt="scene" className="max-h-36 rounded-xl object-contain" />
                  ) : (
                    <div className="text-center space-y-1">
                      <Layers className="w-5 h-5 text-indigo-300 mx-auto" />
                      <div className="text-xs text-white/80">{t.uploadSceneHint}</div>
                    </div>
                  )}
                </label>
              )}

              <button
                disabled={busy}
                onClick={handleAiRun}
                className="w-full py-2.5 rounded-xl bg-white text-zinc-950 hover:bg-amber-200 disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {aiMode === 'sprite' ? t.aiRunSprite : t.aiRunDecompose}
              </button>
            </div>
          )}

          {tab === 'api' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() =>
                    setDraftApi({
                      ...draftApi,
                      provider: 'relay',
                      baseUrl: 'https://openrouter.ai/api/v1',
                      imageModel: 'google/gemini-nano-banana-3',
                    })
                  }
                  className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                    draftApi.provider === 'relay'
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-white/[0.05] text-white/75 border-white/10'
                  }`}
                >
                  <div className="text-xs font-semibold">{t.relayLabel}</div>
                  <div className="text-[10px] opacity-65 font-mono">google/gemini-nano-banana-3</div>
                </button>
                <button
                  onClick={() =>
                    setDraftApi({
                      ...draftApi,
                      provider: 'google',
                      baseUrl: 'https://generativelanguage.googleapis.com',
                      imageModel: 'gemini-nano-banana-3',
                    })
                  }
                  className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                    draftApi.provider === 'google'
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-white/[0.05] text-white/75 border-white/10'
                  }`}
                >
                  <div className="text-xs font-semibold">Google Gemini API</div>
                  <div className="text-[10px] opacity-65 font-mono">gemini-nano-banana-3</div>
                </button>
              </div>
              <input
                type="password"
                value={draftApi.apiKey}
                onChange={(e) => setDraftApi({ ...draftApi, apiKey: e.target.value })}
                placeholder={draftApi.provider === 'google' ? 'AIza...' : 'sk-or-v1-...'}
                className="w-full px-3 py-2 rounded-xl bg-white/[0.07] border border-white/12 text-xs font-mono text-white"
              />
              {draftApi.provider === 'relay' && (
                <input
                  type="text"
                  value={draftApi.baseUrl}
                  onChange={(e) => setDraftApi({ ...draftApi, baseUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.07] border border-white/12 text-xs font-mono text-white"
                />
              )}
              <button
                onClick={() => {
                  onSaveApiSettings(draftApi);
                  setStatusMsg(t.savedMsg);
                }}
                className="w-full py-2 rounded-xl bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                {t.saveBtn}
              </button>
            </div>
          )}

          {statusMsg && (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/18 border border-emerald-400/30 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/18 border border-rose-400/30 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

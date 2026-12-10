import React from 'react';
import {
  Copy,
  Droplets,
  Flashlight,
  FlipHorizontal2,
  Gamepad2,
  MousePointer2,
  Orbit,
  Plus,
  Sun,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  AssetKind,
  PlacedInstance,
  SpriteDefinition,
  StylePack,
  ToolMode,
} from '../types/world';
import { COPY, getSpriteLabel, type Lang } from '../i18n';

interface FloatingDockProps {
  stylePack: StylePack;
  spriteDefs: SpriteDefinition[];
  activeTool: ToolMode;
  activePlaceKind: AssetKind;
  waterStrokeCount: number;
  ballCount?: number;
  canUndo: boolean;
  selectedInstance: PlacedInstance | null;
  selectedInstanceDef: SpriteDefinition | null;
  onSelectTool: (tool: ToolMode) => void;
  onSelectPlaceKind: (kind: AssetKind) => void;
  onClearWater: () => void;
  onClearBalls?: () => void;
  onUndo: () => void;
  onOpenAddSprite: () => void;
  onUpdateInstance: (id: string, patch: Partial<PlacedInstance>) => void;
  onDuplicateInstance: (id: string) => void;
  onDeleteInstance: (id: string) => void;
  lang: Lang;
}

export const FloatingDock: React.FC<FloatingDockProps> = ({
  stylePack,
  spriteDefs,
  activeTool,
  activePlaceKind,
  waterStrokeCount,
  ballCount = 0,
  canUndo,
  selectedInstance,
  selectedInstanceDef,
  onSelectTool,
  onSelectPlaceKind,
  onClearWater,
  onClearBalls,
  onUndo,
  onOpenAddSprite,
  onUpdateInstance,
  onDuplicateInstance,
  onDeleteInstance,
  lang,
}) => {
  const t = COPY[lang];
  const tools: Array<{ id: ToolMode; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: t.toolMove, icon: <MousePointer2 className="w-4 h-4" /> },
    { id: 'play', label: t.toolPlay, icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'balls', label: t.toolBalls, icon: <Orbit className="w-4 h-4" /> },
    { id: 'water', label: t.toolWater, icon: <Droplets className="w-4 h-4" /> },
    { id: 'torch', label: t.toolSpotlight, icon: <Flashlight className="w-4 h-4" /> },
    { id: 'light', label: t.toolLight, icon: <Sun className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 pointer-events-none">
      {/* Contextual micro-bar when a sprite is selected */}
      {selectedInstance && selectedInstanceDef && (
        <div className="glass-pill pointer-events-auto flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-xs text-white/90">
          <span className="font-medium text-white/80 max-w-[110px] truncate">
            {selectedInstance.customLabel || getSpriteLabel(selectedInstanceDef, lang)}
          </span>
          <div className="w-px h-3.5 bg-white/15" />
          <input
            type="range"
            min={0.5}
            max={1.75}
            step={0.02}
            value={selectedInstance.scale}
            onChange={(e) =>
              onUpdateInstance(selectedInstance.id, { scale: Number(e.target.value) })
            }
            className="studio-slider w-20"
            title={t.scaleTip}
          />
          <span className="font-mono text-[10px] text-white/55 w-7">
            {selectedInstance.scale.toFixed(1)}x
          </span>
          <button
            onClick={() =>
              onUpdateInstance(selectedInstance.id, { flipX: !selectedInstance.flipX })
            }
            title={t.flipTip}
            className="p-1 rounded-full hover:bg-white/15 text-white/80 transition cursor-pointer"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDuplicateInstance(selectedInstance.id)}
            title={t.copyTip}
            className="p-1 rounded-full hover:bg-white/15 text-white/80 transition cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDeleteInstance(selectedInstance.id)}
            title={t.deleteTip}
            className="p-1 rounded-full hover:bg-rose-500/30 text-rose-300 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main macOS-style Frosted Glass Dock */}
      <div className="glass-pill pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl max-w-[92vw]">
        {/* Mode Icons */}
        <div className="flex items-center gap-1">
          {tools.map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                onClick={() => onSelectTool(tool.id)}
                title={tool.label}
                className={`group relative w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
                  active
                    ? 'bg-white text-zinc-950 shadow-md'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                {tool.icon}
                <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-zinc-950/90 text-[10px] text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition border border-white/10">
                  {tool.label}
                </span>
              </button>
            );
          })}
          {waterStrokeCount > 0 && (
            <button
              onClick={onClearWater}
              title={t.clearWater}
              className="w-9 h-10 rounded-xl flex items-center justify-center text-sky-300 hover:bg-sky-500/20 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          {ballCount > 0 && onClearBalls && (
            <button
              onClick={onClearBalls}
              title={t.clearBalls}
              className="w-9 h-10 rounded-xl flex items-center justify-center text-fuchsia-300 hover:bg-fuchsia-500/20 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="w-px h-7 bg-white/12 mx-0.5 shrink-0" />

        {/* Transparent RGBA Sprites Row */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 px-0.5">
          {spriteDefs.map((def) => {
            const imgUrl = def.customUrl || stylePack.sprites[def.kind];
            if (!imgUrl) return null;
            const isSelected = activeTool === 'place' && activePlaceKind === def.kind;
            return (
              <button
                key={def.kind}
                onClick={() => onSelectPlaceKind(def.kind)}
                title={`${t.placePrefix}${getSpriteLabel(def, lang)}`}
                className={`group relative w-12 h-11 rounded-xl flex items-center justify-center p-1 transition-all duration-200 cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-amber-400/22 ring-1.5 ring-amber-400/90 -translate-y-1'
                    : 'hover:bg-white/10 hover:-translate-y-1'
                }`}
              >
                <img
                  src={imgUrl}
                  alt={getSpriteLabel(def, lang)}
                  className="max-w-full max-h-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover:scale-120"
                  style={{ imageRendering: stylePack.pixelated ? 'pixelated' : 'auto' }}
                />
                <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-zinc-950/92 text-[10px] text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition border border-white/10">
                  {getSpriteLabel(def, lang)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="w-px h-7 bg-white/12 mx-0.5 shrink-0" />

        {/* Add Asset & Undo */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onOpenAddSprite}
            title={t.addSpriteTip}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-amber-300 bg-amber-400/12 hover:bg-amber-400/22 border border-amber-400/25 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          {canUndo && (
            <button
              onClick={onUndo}
              title={t.undoTip}
              className="w-9 h-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

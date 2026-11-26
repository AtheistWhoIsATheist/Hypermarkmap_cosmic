import React, { useState, useEffect } from 'react';
import {
  Search,
  X,
  Sliders,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Compass,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Map as MapIcon,
  ChevronLeft,
  ChevronRight,
  PlusCircle,
  Download,
  Crosshair,
  Eye,
  FileCode2,
  ChevronsDownUp,
  ChevronsUpDown,
} from 'lucide-react';
import { CosmicMinimap } from './CosmicMinimap';
import type { PositionedVisualNode, ViewportCamera, LayoutPhysicsOptions } from '../utils/graphSpatialEngine';

interface CosmicFloatingHUDProps {
  nodes: PositionedVisualNode[];
  viewport: ViewportCamera;
  canvasWidth: number;
  canvasHeight: number;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  searchMatchCount: number;
  matchingNodes: PositionedVisualNode[];
  searchInputRef?: React.RefObject<HTMLInputElement>;
  temporarilyRevealedCount?: number;
  onSelectNode: (node: PositionedVisualNode) => void;
  onPanToWorld: (worldX: number, worldY: number) => void;
  layoutOptions: LayoutPhysicsOptions;
  onLayoutOptionsChange: (options: LayoutPhysicsOptions) => void;
  onOpenResetLayoutModal: () => void;
  onResetView: () => void;
  onFitSelection?: () => void;
  hasSelection?: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenCreateNode?: () => void;
  onOpenExport?: () => void;
  reducedMotion?: boolean;
  onToggleReducedMotion?: () => void;
  activeCollapseDepth?: number | null;
  onCollapseToDepth?: (depth: number) => void;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
  isLiveMarkdownOpen?: boolean;
  onToggleLiveMarkdown?: () => void;
}

export const CosmicFloatingHUD: React.FC<CosmicFloatingHUDProps> = ({
  nodes,
  viewport,
  canvasWidth,
  canvasHeight,
  searchQuery,
  onSearchChange,
  searchMatchCount,
  matchingNodes,
  searchInputRef,
  temporarilyRevealedCount = 0,
  onSelectNode,
  onPanToWorld,
  layoutOptions,
  onLayoutOptionsChange,
  onOpenResetLayoutModal,
  onResetView,
  onFitSelection,
  hasSelection = false,
  onZoomIn,
  onZoomOut,
  isFullscreen,
  onToggleFullscreen,
  onOpenCreateNode,
  onOpenExport,
  reducedMotion = false,
  onToggleReducedMotion,
  activeCollapseDepth = null,
  onCollapseToDepth,
  onExpandAll,
  onCollapseAll,
  isLiveMarkdownOpen = false,
  onToggleLiveMarkdown,
}) => {
  const [isHudExpanded, setIsHudExpanded] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);
  const [showLayoutSliders, setShowLayoutSliders] = useState(false);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  useEffect(() => {
    setCurrentMatchIndex((prev) => {
      if (matchingNodes.length === 0) return 0;
      return prev >= matchingNodes.length ? 0 : prev;
    });
  }, [matchingNodes.length]);

  const handleNextMatch = () => {
    if (matchingNodes.length === 0) return;
    const nextIdx = (currentMatchIndex + 1) % matchingNodes.length;
    setCurrentMatchIndex(nextIdx);
    const target = matchingNodes[nextIdx];
    if (target) {
      onSelectNode(target);
      onPanToWorld(target.x, target.y);
    }
  };

  const handlePrevMatch = () => {
    if (matchingNodes.length === 0) return;
    const prevIdx = (currentMatchIndex - 1 + matchingNodes.length) % matchingNodes.length;
    setCurrentMatchIndex(prevIdx);
    const target = matchingNodes[prevIdx];
    if (target) {
      onSelectNode(target);
      onPanToWorld(target.x, target.y);
    }
  };

  return (
    <div className="absolute top-4 right-4 z-30 flex flex-col items-end gap-2.5 max-w-[calc(100vw-32px)] sm:max-w-md pointer-events-auto">
      {/* Main Translucent Dark Gunmetal Glassmorphic HUD Card */}
      <div className="w-full bg-[#0a1019]/88 backdrop-blur-md border border-cyan-400/35 rounded-2xl shadow-[0_14px_40px_rgba(0,0,0,0.72),0_0_20px_rgba(0,240,255,0.08)] overflow-hidden transition-all duration-300">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#0f1724]/90 border-b border-cyan-500/20">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#00f0ff]" />
            <span className="font-sans font-semibold text-xs tracking-wide text-slate-100 flex items-center gap-1.5">
              Navigation HUD
              <span className="text-[10px] font-mono text-cyan-300/90 px-1.5 py-0.5 rounded bg-slate-900/90 border border-cyan-400/30">
                {Math.round((Number.isFinite(viewport.scale) && viewport.scale > 0 ? viewport.scale : 0.85) * 100)}%
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {onToggleLiveMarkdown && (
              <button
                type="button"
                onClick={onToggleLiveMarkdown}
                className={`px-2 py-1 rounded-lg border text-xs font-medium transition cursor-pointer flex items-center gap-1 active:scale-95 ${
                  isLiveMarkdownOpen
                    ? 'bg-cyan-950/80 border-cyan-400/70 text-cyan-100 shadow-[0_0_12px_rgba(0,240,255,0.22)]'
                    : 'bg-[#0b121e] border-slate-700/70 text-slate-300 hover:border-cyan-400/45 hover:text-cyan-200'
                }`}
                title="Toggle Live Markdown Source Sync"
                aria-label="Toggle Live Markdown Source Sync"
              >
                <FileCode2 className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden sm:inline text-[11px]">Markdown</span>
              </button>
            )}

            {onOpenCreateNode && (
              <button
                type="button"
                onClick={onOpenCreateNode}
                className="px-2 py-1 rounded-lg border border-cyan-500/35 bg-[#0b121e] hover:bg-slate-800/90 text-slate-200 hover:text-cyan-200 text-xs font-medium transition cursor-pointer flex items-center gap-1 active:scale-95"
                title="Add Concept Node"
                aria-label="Add Concept Node"
              >
                <PlusCircle className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden sm:inline text-[11px]">Add</span>
              </button>
            )}

            {onOpenExport && (
              <button
                type="button"
                onClick={onOpenExport}
                className="px-2 py-1 rounded-lg border border-cyan-400/45 bg-cyan-950/60 hover:bg-cyan-900/70 text-cyan-100 text-xs font-medium transition cursor-pointer flex items-center gap-1 active:scale-95"
                title="Export SVG / PNG / Markdown / JSON"
                aria-label="Export Hypermap"
              >
                <Download className="w-3.5 h-3.5 text-cyan-300" />
                <span className="hidden sm:inline text-[11px]">Export</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowMinimap((prev) => !prev)}
              className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
                showMinimap
                  ? 'bg-cyan-950/75 border-cyan-400/50 text-cyan-300'
                  : 'bg-[#0b121e] border-slate-700/70 text-slate-400 hover:text-white'
              }`}
              title={showMinimap ? 'Hide Territory Minimap' : 'Show Territory Minimap'}
              aria-label="Toggle Territory Minimap"
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowLayoutSliders((prev) => !prev)}
              className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
                showLayoutSliders
                  ? 'bg-cyan-950/75 border-cyan-400/50 text-cyan-300'
                  : 'bg-[#0b121e] border-slate-700/70 text-slate-400 hover:text-white'
              }`}
              title="Layout Physics & Distance Sliders"
              aria-label="Toggle Layout Controls"
            >
              <Sliders className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsHudExpanded((prev) => !prev)}
              className="p-1.5 rounded-lg bg-[#0b121e] border border-slate-700/70 text-slate-400 hover:text-white transition cursor-pointer"
              title={isHudExpanded ? 'Collapse HUD' : 'Expand HUD'}
              aria-label={isHudExpanded ? 'Collapse HUD' : 'Expand HUD'}
            >
              {isHudExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Collapsible Content */}
        {isHudExpanded && (
          <div className="p-3 space-y-2.5">
            {/* Search & Match Stepper */}
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 text-cyan-400 absolute left-3 top-2.5" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matchingNodes.length > 0) {
                    e.preventDefault();
                    if (e.shiftKey) handlePrevMatch();
                    else handleNextMatch();
                  }
                }}
                placeholder="Search headings, quotes, thinkers… ( / )"
                className="w-full rounded-xl pl-8 pr-20 py-1.5 text-xs text-slate-100 placeholder-slate-500 bg-[#0d1522] border border-cyan-500/25 focus:outline-none focus:ring-1 focus:ring-cyan-400 focus:border-cyan-400/70 transition-all"
              />

              {searchQuery && (
                <div className="absolute right-2 top-1.5 flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={handlePrevMatch}
                    disabled={matchingNodes.length === 0}
                    className="p-1 rounded text-slate-400 hover:text-cyan-200 disabled:opacity-30 cursor-pointer"
                    title="Previous match (Shift+Enter)"
                    aria-label="Previous search match"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMatch}
                    disabled={matchingNodes.length === 0}
                    className="p-1 rounded text-slate-400 hover:text-cyan-200 disabled:opacity-30 cursor-pointer"
                    title="Next match (Enter)"
                    aria-label="Next search match"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="p-1 rounded text-slate-400 hover:text-rose-400 cursor-pointer"
                    title="Clear search (Esc)"
                    aria-label="Clear search input"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {searchQuery && (
              <div className="flex items-center justify-between px-1 text-[11px] font-mono">
                <span className="text-cyan-300 font-medium">
                  {matchingNodes.length > 0
                    ? `${currentMatchIndex + 1} of ${searchMatchCount} matches`
                    : '0 matches'}
                  {temporarilyRevealedCount > 0 && (
                    <span className="text-slate-400 ml-1.5">
                      (+{temporarilyRevealedCount} collapsed revealed)
                    </span>
                  )}
                </span>
                {matchingNodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = matchingNodes[currentMatchIndex] || matchingNodes[0];
                      if (target) {
                        onSelectNode(target);
                        onPanToWorld(target.x, target.y);
                      }
                    }}
                    className="text-cyan-300 hover:text-cyan-100 underline underline-offset-2 cursor-pointer"
                  >
                    Center
                  </button>
                )}
              </div>
            )}

            {/* Collapse / Expand Depth Bar */}
            {onCollapseToDepth && (
              <div className="flex items-center justify-between gap-1.5 px-1.5 py-1.5 rounded-xl bg-[#0d1522]/90 border border-slate-700/60 text-[10px] font-mono">
                <span className="text-slate-400 uppercase tracking-wider px-1">Depth</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onCollapseToDepth(d)}
                      className={`px-1.5 py-0.5 rounded border transition cursor-pointer ${
                        activeCollapseDepth === d
                          ? 'bg-cyan-950/80 border-cyan-400/70 text-cyan-200 font-semibold'
                          : 'bg-slate-900/70 border-slate-700/60 text-slate-400 hover:text-slate-100'
                      }`}
                      title={`Collapse branches beyond depth ${d}`}
                    >
                      D{d}
                    </button>
                  ))}
                  {onCollapseAll && (
                    <button
                      type="button"
                      onClick={onCollapseAll}
                      className="p-1 rounded border border-slate-700/60 bg-slate-900/70 text-slate-400 hover:text-cyan-200 cursor-pointer"
                      title="Collapse all branches"
                      aria-label="Collapse all branches"
                    >
                      <ChevronsDownUp className="w-3 h-3" />
                    </button>
                  )}
                  {onExpandAll && (
                    <button
                      type="button"
                      onClick={onExpandAll}
                      className={`p-1 rounded border transition cursor-pointer ${
                        activeCollapseDepth === null
                          ? 'bg-cyan-950/70 border-cyan-400/60 text-cyan-200'
                          : 'bg-slate-900/70 border-slate-700/60 text-slate-400 hover:text-cyan-200'
                      }`}
                      title="Expand all branches"
                      aria-label="Expand all branches"
                    >
                      <ChevronsUpDown className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Layout Physics Sliders */}
            {showLayoutSliders && (
              <div className="p-2.5 rounded-xl bg-[#0d1522]/95 border border-cyan-500/20 space-y-2.5 font-mono text-[11px] text-slate-300">
                <div className="flex items-center justify-between pb-1 border-b border-slate-700/50">
                  <span className="text-cyan-300 font-semibold flex items-center gap-1.5">
                    <Sliders className="w-3 h-3" />
                    Layout Physics
                  </span>
                  <button
                    type="button"
                    onClick={onOpenResetLayoutModal}
                    className="text-[10px] text-slate-400 hover:text-cyan-300 flex items-center gap-1 transition cursor-pointer"
                    title="Reset layout physics to default"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    Reset
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-slate-400">Force Strength</span>
                    <span className="text-cyan-300 font-bold">
                      {(layoutOptions.forceStrength ?? 1.0).toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.1"
                    value={layoutOptions.forceStrength ?? 1.0}
                    onChange={(e) =>
                      onLayoutOptionsChange({
                        ...layoutOptions,
                        forceStrength: parseFloat(e.target.value),
                      })
                    }
                    className="w-full h-1.5 rounded-lg bg-slate-800 accent-cyan-400 cursor-pointer"
                    aria-label="Force Strength slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-slate-400">Link Distance</span>
                    <span className="text-sky-300 font-bold">
                      {Math.round((layoutOptions.linkDistance ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.05"
                    value={layoutOptions.linkDistance ?? 1.0}
                    onChange={(e) =>
                      onLayoutOptionsChange({
                        ...layoutOptions,
                        linkDistance: parseFloat(e.target.value),
                      })
                    }
                    className="w-full h-1.5 rounded-lg bg-slate-800 accent-sky-400 cursor-pointer"
                    aria-label="Link Distance slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-slate-400">Collision Radius</span>
                    <span className="text-teal-300 font-bold">
                      {Math.round(layoutOptions.collisionRadius ?? 28)}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="60"
                    step="2"
                    value={layoutOptions.collisionRadius ?? 28}
                    onChange={(e) =>
                      onLayoutOptionsChange({
                        ...layoutOptions,
                        collisionRadius: parseFloat(e.target.value),
                      })
                    }
                    className="w-full h-1.5 rounded-lg bg-slate-800 accent-teal-400 cursor-pointer"
                    aria-label="Collision Radius slider"
                  />
                </div>
              </div>
            )}

            {/* Quick Navigation Toolbar */}
            <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-700/50 text-slate-300">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onZoomIn}
                  className="p-1.5 rounded-lg bg-[#0d1522] hover:bg-slate-800 border border-slate-700/70 text-cyan-300 hover:text-white transition active:scale-95 cursor-pointer"
                  title="Zoom In (+)"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onZoomOut}
                  className="p-1.5 rounded-lg bg-[#0d1522] hover:bg-slate-800 border border-slate-700/70 text-cyan-300 hover:text-white transition active:scale-95 cursor-pointer"
                  title="Zoom Out (-)"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onResetView}
                  className="px-2 py-1.5 rounded-lg bg-[#0d1522] hover:bg-slate-800 border border-slate-700/70 text-cyan-300 hover:text-white transition active:scale-95 text-[11px] font-mono flex items-center gap-1 cursor-pointer"
                  title="Fit Entire Map (Home)"
                  aria-label="Fit entire map"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Fit</span>
                </button>
                {onFitSelection && hasSelection && (
                  <button
                    type="button"
                    onClick={onFitSelection}
                    className="px-2 py-1.5 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-400/45 text-cyan-200 transition active:scale-95 text-[11px] font-mono flex items-center gap-1 cursor-pointer"
                    title="Fit Selected Node & Branch"
                    aria-label="Fit selection"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Sel</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                {onToggleReducedMotion && (
                  <button
                    type="button"
                    onClick={onToggleReducedMotion}
                    className={`px-2 py-1.5 rounded-lg border text-[10px] font-mono flex items-center gap-1 transition cursor-pointer ${
                      reducedMotion
                        ? 'bg-cyan-950/75 border-cyan-400/60 text-cyan-200'
                        : 'bg-[#0d1522] border-slate-700/70 text-slate-400 hover:text-slate-200'
                    }`}
                    title="Toggle Reduced Motion & Simplified Backdrop"
                    aria-label="Toggle Reduced Motion"
                  >
                    <Eye className="w-3 h-3" />
                    <span className="hidden sm:inline">{reducedMotion ? 'Calm' : 'Motion'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="p-1.5 rounded-lg bg-[#0d1522] hover:bg-slate-800 border border-slate-700/70 text-cyan-300 hover:text-white transition active:scale-95 cursor-pointer"
                  title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                  aria-label="Toggle Fullscreen"
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Territory Minimap */}
      {showMinimap && (
        <CosmicMinimap
          nodes={nodes}
          viewport={viewport}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          onPanToWorld={onPanToWorld}
        />
      )}
    </div>
  );
};

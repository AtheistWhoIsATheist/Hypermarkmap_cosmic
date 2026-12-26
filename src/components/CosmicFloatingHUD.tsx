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
import { SCHOLARLY_TOOLTIPS } from '../utils/scholarlyLabels';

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
  const [isHudExpanded, setIsHudExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [showMinimap, setShowMinimap] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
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
      {/* Smoky Gunmetal Glassmorphic Map Controls */}
      <div className="w-full bg-[#181c24]/88 backdrop-blur-md border border-[#b4c0d0]/20 rounded-2xl shadow-[0_14px_38px_rgba(0,0,0,0.58)] overflow-hidden transition-all duration-300">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#1b2029]/95 border-b border-[#b4c0d0]/14">
          <div className="flex items-center gap-2" title={SCHOLARLY_TOOLTIPS.mapControls}>
            <span className="w-2 h-2 rounded-full bg-[#cbd5e1]" />
            <span className="font-sans font-semibold text-xs tracking-wide text-[#e6ecf5] flex items-center gap-1.5">
              Map Controls
              <span
                className="text-[10px] font-mono text-[#9aa6b8] px-1.5 py-0.5 rounded bg-[#12151a] border border-[#b4c0d0]/18"
                title="Current map zoom level"
              >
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
                    ? 'bg-[#2c3442] border-[#cbd5e1]/45 text-[#e6ecf5]'
                    : 'bg-[#242b37] border-[#b4c0d0]/16 text-[#9aa6b8] hover:border-[#b4c0d0]/35 hover:text-[#e6ecf5]'
                }`}
                title="Open or close the live Markdown outline editor."
                aria-label="Toggle Markdown View"
              >
                <FileCode2 className="w-3.5 h-3.5 text-[#cbd5e1]" />
                <span className="hidden sm:inline text-[11px]">Markdown View</span>
              </button>
            )}

            {onOpenCreateNode && (
              <button
                type="button"
                onClick={onOpenCreateNode}
                className="px-2 py-1 rounded-lg border border-[#b4c0d0]/18 bg-[#242b37] hover:bg-[#2c3442] text-[#e6ecf5] text-xs font-medium transition cursor-pointer flex items-center gap-1 active:scale-95"
                title={SCHOLARLY_TOOLTIPS.newNote}
                aria-label="New Note"
              >
                <PlusCircle className="w-3.5 h-3.5 text-[#cbd5e1]" />
                <span className="hidden sm:inline text-[11px]">New Note</span>
              </button>
            )}

            {onOpenExport && (
              <button
                type="button"
                onClick={onOpenExport}
                className="px-2 py-1 rounded-lg border border-[#b4c0d0]/22 bg-[#242b37] hover:bg-[#2c3442] text-[#e6ecf5] text-xs font-medium transition cursor-pointer flex items-center gap-1 active:scale-95"
                title="Export the visible map as SVG, PNG, Markdown, or JSON."
                aria-label="Export Map"
              >
                <Download className="w-3.5 h-3.5 text-[#cbd5e1]" />
                <span className="hidden sm:inline text-[11px]">Export</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowMinimap((prev) => !prev)}
              className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
                showMinimap
                  ? 'bg-[#2c3442] border-[#cbd5e1]/40 text-[#e6ecf5]'
                  : 'bg-[#242b37] border-[#b4c0d0]/16 text-[#9aa6b8] hover:text-[#e6ecf5]'
              }`}
              title={showMinimap ? 'Hide Overview Map' : 'Show Overview Map'}
              aria-label="Toggle Overview Map"
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowLayoutSliders((prev) => !prev)}
              className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
                showLayoutSliders
                  ? 'bg-[#2c3442] border-[#cbd5e1]/40 text-[#e6ecf5]'
                  : 'bg-[#242b37] border-[#b4c0d0]/16 text-[#9aa6b8] hover:text-[#e6ecf5]'
              }`}
              title="Adjust note spacing and layout balance sliders."
              aria-label="Toggle Layout Spacing Controls"
            >
              <Sliders className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsHudExpanded((prev) => !prev)}
              className="p-1.5 rounded-lg bg-[#242b37] border border-[#b4c0d0]/16 text-[#9aa6b8] hover:text-[#e6ecf5] transition cursor-pointer"
              title={isHudExpanded ? 'Collapse Map Controls' : 'Expand Map Controls'}
              aria-label={isHudExpanded ? 'Collapse Map Controls' : 'Expand Map Controls'}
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
              <Search className="w-3.5 h-3.5 text-[#9aa6b8] absolute left-3 top-2.5" />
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
                placeholder="Find notes, quotations, or thinkers… ( / )"
                className="w-full rounded-xl pl-8 pr-20 py-1.5 text-xs text-[#e6ecf5] placeholder-[#6b778a] bg-[#12151a] border border-[#b4c0d0]/20 focus:outline-none focus:ring-1 focus:ring-[#cbd5e1]/60 focus:border-[#cbd5e1]/50 transition-all"
              />

              {searchQuery && (
                <div className="absolute right-2 top-1.5 flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={handlePrevMatch}
                    disabled={matchingNodes.length === 0}
                    className="p-1 rounded text-[#9aa6b8] hover:text-[#e6ecf5] disabled:opacity-30 cursor-pointer"
                    title="Previous match (Shift+Enter)"
                    aria-label="Previous search match"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMatch}
                    disabled={matchingNodes.length === 0}
                    className="p-1 rounded text-[#9aa6b8] hover:text-[#e6ecf5] disabled:opacity-30 cursor-pointer"
                    title="Next match (Enter)"
                    aria-label="Next search match"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="p-1 rounded text-[#9aa6b8] hover:text-[#b85c5c] cursor-pointer"
                    title="Clear search (Esc)"
                    aria-label="Clear search input"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {searchQuery && (
              <div className="flex items-center justify-between px-1 text-[11px] font-sans">
                <span className="text-[#e6ecf5] font-medium">
                  {matchingNodes.length > 0
                    ? `${currentMatchIndex + 1} of ${searchMatchCount} matches`
                    : '0 matches'}
                  {temporarilyRevealedCount > 0 && (
                    <span className="text-[#9aa6b8] ml-1.5">
                      (+{temporarilyRevealedCount} collapsed shown)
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
                    className="text-[#cbd5e1] hover:text-white underline underline-offset-2 cursor-pointer"
                  >
                    Locate
                  </button>
                )}
              </div>
            )}

            {/* Branch Depth Stepper */}
            {onCollapseToDepth && (
              <div
                className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl bg-[#1b2029]/90 border border-[#b4c0d0]/14 text-[11px]"
                title={SCHOLARLY_TOOLTIPS.stepsOut}
              >
                <span className="text-[#9aa6b8] font-medium px-0.5">Steps Out</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onCollapseToDepth(d)}
                      className={`px-2 py-0.5 rounded border text-[11px] font-medium transition cursor-pointer ${
                        activeCollapseDepth === d
                          ? 'bg-[#2c3442] border-[#cbd5e1]/50 text-[#e6ecf5]'
                          : 'bg-[#242b37] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                      title={`Show up to ${d} ${d === 1 ? 'level' : 'levels'} out from the center`}
                    >
                      {d}
                    </button>
                  ))}
                  {onCollapseAll && (
                    <button
                      type="button"
                      onClick={onCollapseAll}
                      className="p-1 rounded border border-[#b4c0d0]/14 bg-[#242b37] text-[#9aa6b8] hover:text-[#e6ecf5] cursor-pointer"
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
                          ? 'bg-[#2c3442] border-[#cbd5e1]/45 text-[#e6ecf5]'
                          : 'bg-[#242b37] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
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

            {/* Spacing & Balance Sliders */}
            {showLayoutSliders && (
              <div className="p-2.5 rounded-xl bg-[#1b2029]/95 border border-[#b4c0d0]/18 space-y-2.5 text-[11px] text-[#9aa6b8]">
                <div className="flex items-center justify-between pb-1 border-b border-[#b4c0d0]/12">
                  <span className="text-[#e6ecf5] font-semibold flex items-center gap-1.5">
                    <Sliders className="w-3 h-3 text-[#cbd5e1]" />
                    Map Spacing & Balance
                  </span>
                  <button
                    type="button"
                    onClick={onOpenResetLayoutModal}
                    className="text-[10px] text-[#9aa6b8] hover:text-[#e6ecf5] flex items-center gap-1 transition cursor-pointer"
                    title="Reset spacing settings to default"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    Reset
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#9aa6b8]">Spread Strength</span>
                    <span className="text-[#e6ecf5] font-mono">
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
                    className="w-full h-1.5 rounded-lg bg-[#12151a] accent-[#cbd5e1] cursor-pointer"
                    aria-label="Spread Strength slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#9aa6b8]">Connection Length</span>
                    <span className="text-[#e6ecf5] font-mono">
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
                    className="w-full h-1.5 rounded-lg bg-[#12151a] accent-[#7e97b0] cursor-pointer"
                    aria-label="Connection Length slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#9aa6b8]">Note Clearance</span>
                    <span className="text-[#e6ecf5] font-mono">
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
                    className="w-full h-1.5 rounded-lg bg-[#12151a] accent-[#6d9b85] cursor-pointer"
                    aria-label="Note Clearance slider"
                  />
                </div>
              </div>
            )}

            {/* Quick Navigation Toolbar */}
            <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-[#b4c0d0]/14 text-[#9aa6b8]">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onZoomIn}
                  className="p-1.5 rounded-lg bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/16 text-[#cbd5e1] hover:text-white transition active:scale-95 cursor-pointer"
                  title="Zoom In (+)"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onZoomOut}
                  className="p-1.5 rounded-lg bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/16 text-[#cbd5e1] hover:text-white transition active:scale-95 cursor-pointer"
                  title="Zoom Out (-)"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onResetView}
                  className="px-2 py-1.5 rounded-lg bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/16 text-[#e6ecf5] transition active:scale-95 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  title={SCHOLARLY_TOOLTIPS.fitAll}
                  aria-label="Fit All"
                >
                  <Compass className="w-3.5 h-3.5 text-[#cbd5e1]" />
                  <span>Fit All</span>
                </button>
                {onFitSelection && hasSelection && (
                  <button
                    type="button"
                    onClick={onFitSelection}
                    className="px-2 py-1.5 rounded-lg bg-[#2c3442] hover:bg-[#353f50] border border-[#cbd5e1]/35 text-[#e6ecf5] transition active:scale-95 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                    title={SCHOLARLY_TOOLTIPS.fitSelected}
                    aria-label="Center on Selected"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-[#cbd5e1]" />
                    <span>Selected</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                {onToggleReducedMotion && (
                  <button
                    type="button"
                    onClick={onToggleReducedMotion}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${
                      reducedMotion
                        ? 'bg-[#2c3442] border-[#cbd5e1]/45 text-[#e6ecf5]'
                        : 'bg-[#242b37] border-[#b4c0d0]/16 text-[#9aa6b8] hover:text-[#e6ecf5]'
                    }`}
                    title={SCHOLARLY_TOOLTIPS.reducedMotion}
                    aria-label="Toggle Reduced Motion"
                  >
                    <Eye className="w-3 h-3" />
                    <span className="hidden sm:inline">Reduced Motion</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="p-1.5 rounded-lg bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/16 text-[#cbd5e1] hover:text-white transition active:scale-95 cursor-pointer"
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

      {/* Overview Map */}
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

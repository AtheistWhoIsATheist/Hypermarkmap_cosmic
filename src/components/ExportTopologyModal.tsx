/**
 * Publication-Grade Cosmic Glassmorphic Export Modal (Pass 4)
 *
 * Exports clean, unclipped, zero-UI-chrome artifacts:
 *  - High-Resolution SVG (cosmic dark or transparent background)
 *  - High-Resolution 2x Retina PNG (cosmic dark or transparent background)
 *  - Clean Hierarchical Markdown Outline
 *  - Portable JSON v2.0 (preserving GraphExportService relational integrity)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Download,
  X,
  FileJson,
  Layers,
  CheckCircle2,
  AlertCircle,
  Database,
  Sliders,
  ShieldCheck,
  FileText,
  Image as ImageIcon,
  FileCode2,
} from 'lucide-react';
import { GraphExportService } from '../services/export/GraphExportService';
import { formatByteSize } from '../services/export/downloadHelper';
import {
  exportGraphToMarkdownString,
  exportGraphToPngBlob,
  exportGraphToSvgString,
  triggerBrowserDownload,
  type VisualExportBackground,
} from '../services/export/visualExportService';
import type { BundledVisualEdge, PositionedVisualNode } from '../utils/graphSpatialEngine';
import type { NormalizedTreeDocument } from '../utils/hypermarkmapEngine';
import type {
  TopologyExportOptions,
  TopologyExportScope,
  TopologyExportFormat,
  TopologyExportManifest,
  TopologyExportResult,
} from '../types/export';

export type ExportArtifactKind = 'svg' | 'png' | 'markdown' | 'json';

export interface ExportTopologyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportSuccess?: (result: TopologyExportResult) => void;
  activeNodes?: PositionedVisualNode[];
  activeEdges?: BundledVisualEdge[];
  activeTreeDoc?: NormalizedTreeDocument | null;
  activeTitle?: string;
}

export const ExportTopologyModal: React.FC<ExportTopologyModalProps> = ({
  isOpen,
  onClose,
  onExportSuccess,
  activeNodes = [],
  activeEdges = [],
  activeTreeDoc = null,
  activeTitle = 'JOURNAL314 Ω — Nihiltheistic Hypermap',
}) => {
  const [artifactKind, setArtifactKind] = useState<ExportArtifactKind>('svg');
  const [visualBackground, setVisualBackground] = useState<VisualExportBackground>('cosmic');
  const [includeLabels, setIncludeLabels] = useState(true);
  const [pngScale, setPngScale] = useState<2 | 3>(2);

  // JSON v2.0 options (preserved verbatim)
  const [scope, setScope] = useState<TopologyExportScope>('unified');
  const [format, setFormat] = useState<TopologyExportFormat>('beautified');
  const [includeMetadata, setIncludeMetadata] = useState(true);
  const [includeSourceSpans, setIncludeSourceSpans] = useState(true);

  const [previewManifest, setPreviewManifest] = useState<TopologyExportManifest | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccessInfo, setExportSuccessInfo] = useState<{
    filename: string;
    byteSize: number;
  } | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const downloadButtonRef = useRef<HTMLButtonElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshPreview = useCallback(async () => {
    if (artifactKind !== 'json') return;
    setIsLoadingPreview(true);
    setExportError(null);
    try {
      const options: TopologyExportOptions = {
        scope,
        format,
        includeMetadata,
        includeSourceSpans,
      };
      const manifest = await GraphExportService.getExportPreview(options);
      if (mountedRef.current) {
        setPreviewManifest(manifest);
      }
    } catch (err) {
      console.error('[ExportModal] Preview calculation error:', err);
      if (mountedRef.current) {
        setExportError('Unable to calculate JSON export preview metrics.');
      }
    } finally {
      if (mountedRef.current) {
        setIsLoadingPreview(false);
      }
    }
  }, [artifactKind, scope, format, includeMetadata, includeSourceSpans]);

  useEffect(() => {
    if (isOpen) {
      setExportSuccessInfo(null);
      setExportError(null);
      void refreshPreview();
      const focusTimer = setTimeout(() => downloadButtonRef.current?.focus(), 50);
      return () => clearTimeout(focusTimer);
    }
  }, [isOpen, refreshPreview]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape' && !isExporting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  const handleExecuteExport = async () => {
    setIsExporting(true);
    setExportError(null);
    setExportSuccessInfo(null);
    const stamp = new Date().toISOString().slice(0, 10);

    try {
      if (artifactKind === 'svg') {
        const svgText = exportGraphToSvgString(activeNodes, activeEdges, {
          background: visualBackground,
          title: activeTitle,
          includeLabels,
        });
        const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
        const filename = `journal314-hypermap-${visualBackground}-${stamp}.svg`;
        triggerBrowserDownload(blob, filename);
        if (mountedRef.current) {
          setExportSuccessInfo({ filename, byteSize: blob.size });
        }
        return;
      }

      if (artifactKind === 'png') {
        const blob = await exportGraphToPngBlob(activeNodes, activeEdges, {
          background: visualBackground,
          title: activeTitle,
          scale: pngScale,
          includeLabels,
        });
        const filename = `journal314-hypermap-${visualBackground}-${pngScale}x-${stamp}.png`;
        triggerBrowserDownload(blob, filename);
        if (mountedRef.current) {
          setExportSuccessInfo({ filename, byteSize: blob.size });
        }
        return;
      }

      if (artifactKind === 'markdown') {
        const mdText = exportGraphToMarkdownString(activeNodes, activeTreeDoc, activeTitle);
        const blob = new Blob([mdText], { type: 'text/markdown;charset=utf-8' });
        const filename = `journal314-hypermap-outline-${stamp}.md`;
        triggerBrowserDownload(blob, filename);
        if (mountedRef.current) {
          setExportSuccessInfo({ filename, byteSize: blob.size });
        }
        return;
      }

      // JSON v2.0 export via GraphExportService
      const options: TopologyExportOptions = {
        scope,
        format,
        includeMetadata,
        includeSourceSpans,
      };
      const result = await GraphExportService.exportTopology(options);
      if (!mountedRef.current) return;
      setExportSuccessInfo({
        filename: result.filename,
        byteSize: result.byteSize,
      });
      if (onExportSuccess) {
        onExportSuccess(result);
      }
    } catch (err) {
      if (mountedRef.current) {
        const msg = err instanceof Error ? err.message : 'Export failed.';
        setExportError(msg);
      }
    } finally {
      if (mountedRef.current) {
        setIsExporting(false);
      }
    }
  };

  if (!isOpen) return null;

  const actionLabel =
    artifactKind === 'svg'
      ? 'Download Clean SVG'
      : artifactKind === 'png'
      ? `Download ${pngScale}x PNG`
      : artifactKind === 'markdown'
      ? 'Download Markdown'
      : 'Download Topology JSON';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={() => {
        if (!isExporting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#02050c]/85 backdrop-blur-md"
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl overflow-hidden rounded-2xl bg-[#0a1019]/95 border border-cyan-400/45 shadow-[0_20px_60px_rgba(0,0,0,0.85),0_0_24px_rgba(0,240,255,0.12)] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#0f1724]/95 border-b border-cyan-500/20">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-slate-900/90 border border-cyan-400/40 text-cyan-300 shadow-[0_0_12px_rgba(0,240,255,0.2)]">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 id="export-modal-title" className="text-sm font-semibold text-slate-100 tracking-wide">
                Publication-Grade Hypermap Export
              </h3>
              <p className="text-[11px] font-mono text-slate-400">
                Unclipped vector/raster renders & structured outlines stripped of transient UI chrome
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition cursor-pointer disabled:opacity-50"
            title="Dismiss export modal"
            aria-label="Dismiss export modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[calc(85vh-140px)] overflow-y-auto">
          {/* Artifact Format Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
            {(
              [
                { id: 'svg', label: 'Vector SVG', sub: 'Infinite crisp zoom', icon: FileCode2 },
                { id: 'png', label: 'Retina PNG', sub: '2x / 3x raster', icon: ImageIcon },
                { id: 'markdown', label: 'Markdown', sub: 'Clean hierarchy', icon: FileText },
                { id: 'json', label: 'JSON v2.0', sub: 'Full schema data', icon: FileJson },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = artifactKind === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setArtifactKind(tab.id);
                    setExportSuccessInfo(null);
                    setExportError(null);
                  }}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                    active
                      ? 'bg-cyan-950/55 border-cyan-400/75 text-cyan-100 shadow-[0_0_16px_rgba(0,240,255,0.18)]'
                      : 'bg-[#101826]/75 border-slate-700/60 text-slate-400 hover:text-slate-200 hover:border-cyan-500/35'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Icon className={`w-3.5 h-3.5 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                    {tab.label}
                  </span>
                  <span className="text-[10px] text-slate-400">{tab.sub}</span>
                </button>
              );
            })}
          </div>

          {/* Visual Export Options (SVG / PNG) */}
          {(artifactKind === 'svg' || artifactKind === 'png') && (
            <div className="space-y-3 rounded-xl p-4 bg-[#101826]/80 border border-cyan-500/20">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
                    Canvas Backdrop
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#0a1019] p-1 rounded-xl border border-slate-700/60 text-xs font-mono">
                    <button
                      type="button"
                      onClick={() => setVisualBackground('cosmic')}
                      className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                        visualBackground === 'cosmic'
                          ? 'bg-cyan-950/75 text-cyan-200 border border-cyan-400/50 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Cosmic Dark
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisualBackground('transparent')}
                      className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                        visualBackground === 'transparent'
                          ? 'bg-cyan-950/75 text-cyan-200 border border-cyan-400/50 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Transparent
                    </button>
                  </div>
                </div>

                {artifactKind === 'png' ? (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
                      Resolution Scale
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 bg-[#0a1019] p-1 rounded-xl border border-slate-700/60 text-xs font-mono">
                      <button
                        type="button"
                        onClick={() => setPngScale(2)}
                        className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                          pngScale === 2
                            ? 'bg-cyan-950/75 text-cyan-200 border border-cyan-400/50 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        2x Retina
                      </button>
                      <button
                        type="button"
                        onClick={() => setPngScale(3)}
                        className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                          pngScale === 3
                            ? 'bg-cyan-950/75 text-cyan-200 border border-cyan-400/50 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        3x Print
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
                      Typography
                    </label>
                    <label className="flex items-center gap-2 p-2 rounded-xl bg-[#0a1019] border border-slate-700/60 text-xs font-mono text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeLabels}
                        onChange={(e) => setIncludeLabels(e.target.checked)}
                        className="rounded border-slate-600 bg-slate-900 accent-cyan-400 cursor-pointer"
                      />
                      <span>Embed Crisp Node Labels</span>
                    </label>
                  </div>
                )}
              </div>

              {artifactKind === 'png' && (
                <label className="flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={includeLabels}
                    onChange={(e) => setIncludeLabels(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 accent-cyan-400 cursor-pointer"
                  />
                  <span>Render Node Labels on Raster Export</span>
                </label>
              )}

              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-2 border-t border-slate-700/50">
                <span>
                  Active Geometry: <strong className="text-cyan-300">{activeNodes.length}</strong> orbs ·{' '}
                  <strong className="text-cyan-300">{activeEdges.length}</strong> filaments
                </span>
                <span className="text-emerald-300 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Unclipped Bounds · Zero HUD Chrome
                </span>
              </div>
            </div>
          )}

          {/* Markdown Export Preview Summary */}
          {artifactKind === 'markdown' && (
            <div className="rounded-xl p-4 bg-[#101826]/80 border border-cyan-500/20 space-y-2 text-xs font-mono text-slate-300">
              <div className="flex items-center justify-between">
                <span className="text-cyan-300 font-semibold">Hierarchical Markdown Outline</span>
                <span className="text-slate-400">{activeNodes.length} nodes serialized</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Preserves heading levels, nested lists, verbatim blockquotes with thinker attributions, fenced code blocks, and isolated orphan aporias cleanly.
              </p>
            </div>
          )}

          {/* JSON v2.0 Options */}
          {artifactKind === 'json' && (
            <>
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-cyan-400" /> Topology Export Scope
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setScope('unified')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                      scope === 'unified'
                        ? 'bg-cyan-950/60 border-cyan-400 text-white'
                        : 'bg-[#101826]/70 border-slate-700/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="font-semibold text-cyan-300">Unified Graph</span>
                    <span className="text-[10px] text-slate-400 leading-tight">
                      Baseline + Ingested + Custom
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScope('ingested_only')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                      scope === 'ingested_only'
                        ? 'bg-emerald-950/60 border-emerald-400 text-white'
                        : 'bg-[#101826]/70 border-slate-700/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="font-semibold text-emerald-300">User Corpus</span>
                    <span className="text-[10px] text-slate-400 leading-tight">
                      Ingested Docs & Custom Nodes
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScope('custom_only')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                      scope === 'custom_only'
                        ? 'bg-sky-950/60 border-sky-400 text-white'
                        : 'bg-[#101826]/70 border-slate-700/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="font-semibold text-sky-300">Custom Only</span>
                    <span className="text-[10px] text-slate-400 leading-tight">
                      User-created concepts & links
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <FileJson className="w-3.5 h-3.5 text-cyan-400" /> JSON Formatting
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#101826] p-1 rounded-xl border border-slate-700/60 text-xs font-mono">
                    <button
                      type="button"
                      onClick={() => setFormat('beautified')}
                      className={`py-1.5 px-2 rounded-lg text-center transition cursor-pointer ${
                        format === 'beautified'
                          ? 'bg-cyan-950/75 text-cyan-200 border border-cyan-400/50 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Formatted (2 sp)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormat('minified')}
                      className={`py-1.5 px-2 rounded-lg text-center transition cursor-pointer ${
                        format === 'minified'
                          ? 'bg-cyan-950/75 text-cyan-200 border border-cyan-400/50 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Minified
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-cyan-400" /> Export Inclusions
                  </label>
                  <div className="space-y-1.5 bg-[#101826]/70 p-2 rounded-xl border border-slate-700/60 text-xs font-mono">
                    <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
                      <input
                        type="checkbox"
                        checked={includeMetadata}
                        onChange={(e) => setIncludeMetadata(e.target.checked)}
                        className="rounded border-slate-600 bg-slate-900 accent-cyan-400 cursor-pointer"
                      />
                      <span>Include Citations & Metadata</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
                      <input
                        type="checkbox"
                        checked={includeSourceSpans}
                        onChange={(e) => setIncludeSourceSpans(e.target.checked)}
                        className="rounded border-slate-600 bg-slate-900 accent-cyan-400 cursor-pointer"
                      />
                      <span>Include Verbatim SourceSpans</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="rounded-xl p-3.5 bg-[#101826]/90 border border-cyan-500/20 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono border-b border-slate-700/50 pb-2">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-cyan-400" />
                    IndexedDB Payload Metrics
                  </span>
                  {isLoadingPreview ? (
                    <span className="text-cyan-400 text-[11px] animate-pulse">Calculating…</span>
                  ) : (
                    <span className="text-cyan-300 text-[11px]">Ready for Serialization</span>
                  )}
                </div>

                {previewManifest && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-center">
                    <div className="p-2 rounded-lg bg-[#0a1019] border border-slate-800">
                      <div className="text-lg font-bold text-cyan-300">{previewManifest.nodeCount}</div>
                      <div className="text-[10px] text-slate-400 uppercase">Nodes</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#0a1019] border border-slate-800">
                      <div className="text-lg font-bold text-emerald-300">{previewManifest.edgeCount}</div>
                      <div className="text-[10px] text-slate-400 uppercase">Edges</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#0a1019] border border-slate-800">
                      <div className="text-lg font-bold text-sky-300">{previewManifest.documentCount}</div>
                      <div className="text-[10px] text-slate-400 uppercase">Documents</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#0a1019] border border-slate-800">
                      <div className="text-lg font-bold text-amber-300">{previewManifest.sourceSpanCount}</div>
                      <div className="text-[10px] text-slate-400 uppercase">Spans</div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {exportError && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs font-mono flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
              <span>{exportError}</span>
            </div>
          )}

          {exportSuccessInfo && (
            <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-mono flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400" />
                <span>Downloaded: {exportSuccessInfo.filename}</span>
              </div>
              <span className="text-[11px] text-emerald-400 font-semibold">
                {formatByteSize(exportSuccessInfo.byteSize)}
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#0f1724]/95 border-t border-cyan-500/20">
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="px-4 py-2 rounded-xl text-xs font-mono text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
          >
            Close
          </button>

          <button
            ref={downloadButtonRef}
            type="button"
            onClick={handleExecuteExport}
            disabled={isExporting}
            className="px-4 py-2 rounded-xl text-xs font-mono font-semibold text-slate-950 bg-gradient-to-r from-cyan-400 to-sky-400 hover:from-cyan-300 hover:to-sky-300 shadow-[0_0_16px_rgba(0,240,255,0.35)] transition-all duration-200 active:scale-95 flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isExporting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                <span>Rendering Artifact…</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>{actionLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

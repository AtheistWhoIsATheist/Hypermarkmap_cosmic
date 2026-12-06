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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0d1015]/80 backdrop-blur-md"
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl overflow-hidden rounded-2xl bg-[#181c24]/95 border border-[#b4c0d0]/22 shadow-[0_20px_60px_rgba(0,0,0,0.62)] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#1b2029]/95 border-b border-[#b4c0d0]/14">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#242b37] border border-[#b4c0d0]/26 text-[#cbd5e1]">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 id="export-modal-title" className="text-sm font-semibold text-[#e6ecf5] tracking-wide">
                Export Graph & Outlines
              </h3>
              <p className="text-xs font-sans text-[#9aa6b8]">
                Clean vector/raster map exports, hierarchical Markdown outlines, and portable JSON
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] transition cursor-pointer disabled:opacity-50"
            title="Dismiss export modal"
            aria-label="Dismiss export modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[calc(85vh-140px)] overflow-y-auto">
          {/* Artifact Format Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-sans">
            {(
              [
                { id: 'svg', label: 'Vector SVG', sub: 'Infinite crisp zoom', icon: FileCode2 },
                { id: 'png', label: 'Retina PNG', sub: '2x / 3x raster', icon: ImageIcon },
                { id: 'markdown', label: 'Markdown', sub: 'Clean hierarchy', icon: FileText },
                { id: 'json', label: 'JSON Data', sub: 'Full schema data', icon: FileJson },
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
                      ? 'bg-[#2c3442] border-[#b4c0d0]/38 text-[#e6ecf5]'
                      : 'bg-[#1b2029] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5] hover:border-[#b4c0d0]/26'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#e6ecf5]' : 'text-[#9aa6b8]'}`} />
                    {tab.label}
                  </span>
                  <span className="text-[11px] text-[#9aa6b8]">{tab.sub}</span>
                </button>
              );
            })}
          </div>

          {/* Visual Export Options (SVG / PNG) */}
          {(artifactKind === 'svg' || artifactKind === 'png') && (
            <div className="space-y-3 rounded-xl p-4 bg-[#1b2029] border border-[#b4c0d0]/16">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#cbd5e1]">
                    Canvas Backdrop
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#12151a] p-1 rounded-xl border border-[#b4c0d0]/16 text-xs font-sans">
                    <button
                      type="button"
                      onClick={() => setVisualBackground('cosmic')}
                      className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                        visualBackground === 'cosmic'
                          ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/30 font-semibold'
                          : 'text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                    >
                      Gunmetal Dark
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisualBackground('transparent')}
                      className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                        visualBackground === 'transparent'
                          ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/30 font-semibold'
                          : 'text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                    >
                      Transparent
                    </button>
                  </div>
                </div>

                {artifactKind === 'png' ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#cbd5e1]">
                      Resolution Scale
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 bg-[#12151a] p-1 rounded-xl border border-[#b4c0d0]/16 text-xs font-sans">
                      <button
                        type="button"
                        onClick={() => setPngScale(2)}
                        className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                          pngScale === 2
                            ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/30 font-semibold'
                            : 'text-[#9aa6b8] hover:text-[#e6ecf5]'
                        }`}
                      >
                        2x Retina
                      </button>
                      <button
                        type="button"
                        onClick={() => setPngScale(3)}
                        className={`py-1.5 px-2 rounded-lg transition cursor-pointer ${
                          pngScale === 3
                            ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/30 font-semibold'
                            : 'text-[#9aa6b8] hover:text-[#e6ecf5]'
                        }`}
                      >
                        3x Print
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#cbd5e1]">
                      Typography
                    </label>
                    <label className="flex items-center gap-2 p-2 rounded-xl bg-[#12151a] border border-[#b4c0d0]/16 text-xs font-sans text-[#cbd5e1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeLabels}
                        onChange={(e) => setIncludeLabels(e.target.checked)}
                        className="rounded border-[#b4c0d0]/30 bg-[#1b2029] accent-[#7e97b0] cursor-pointer"
                      />
                      <span>Embed Crisp Note Labels</span>
                    </label>
                  </div>
                )}
              </div>

              {artifactKind === 'png' && (
                <label className="flex items-center gap-2 text-xs font-sans text-[#cbd5e1] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={includeLabels}
                    onChange={(e) => setIncludeLabels(e.target.checked)}
                    className="rounded border-[#b4c0d0]/30 bg-[#1b2029] accent-[#7e97b0] cursor-pointer"
                  />
                  <span>Render Note Labels on Raster Export</span>
                </label>
              )}

              <div className="flex items-center justify-between text-[11px] font-sans text-[#9aa6b8] pt-2 border-t border-[#b4c0d0]/14">
                <span className="tabular-nums">
                  Active Map: <strong className="text-[#e6ecf5]">{activeNodes.length}</strong> notes ·{' '}
                  <strong className="text-[#e6ecf5]">{activeEdges.length}</strong> connections
                </span>
                <span className="text-[#6d9b85] flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Clean Bounds · No Overlays
                </span>
              </div>
            </div>
          )}

          {/* Markdown Export Preview Summary */}
          {artifactKind === 'markdown' && (
            <div className="rounded-xl p-4 bg-[#1b2029] border border-[#b4c0d0]/16 space-y-2 text-xs font-sans text-[#cbd5e1]">
              <div className="flex items-center justify-between">
                <span className="text-[#e6ecf5] font-semibold">Hierarchical Markdown Outline</span>
                <span className="text-[#9aa6b8] tabular-nums">{activeNodes.length} notes serialized</span>
              </div>
              <p className="text-xs text-[#9aa6b8] leading-relaxed">
                Preserves heading levels, nested lists, verbatim blockquotes with thinker attributions, fenced code blocks, and unlinked notes cleanly.
              </p>
            </div>
          )}

          {/* JSON Options */}
          {artifactKind === 'json' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#cbd5e1] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#9aa6b8]" /> Export Scope
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs font-sans">
                  <button
                    type="button"
                    onClick={() => setScope('unified')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                      scope === 'unified'
                        ? 'bg-[#2c3442] border-[#b4c0d0]/38 text-[#e6ecf5]'
                        : 'bg-[#1b2029] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                    }`}
                  >
                    <span className="font-semibold text-[#e6ecf5]">Unified Graph</span>
                    <span className="text-[11px] text-[#9aa6b8] leading-tight">
                      All notes & imported works
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScope('ingested_only')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                      scope === 'ingested_only'
                        ? 'bg-[#1e2c26] border-[#6d9b85]/50 text-[#e6ecf5]'
                        : 'bg-[#1b2029] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                    }`}
                  >
                    <span className="font-semibold text-[#cfe4d9]">Imported Library</span>
                    <span className="text-[11px] text-[#9aa6b8] leading-tight">
                      Uploaded documents & notes
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScope('custom_only')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                      scope === 'custom_only'
                        ? 'bg-[#222b36] border-[#7e97b0]/50 text-[#e6ecf5]'
                        : 'bg-[#1b2029] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                    }`}
                  >
                    <span className="font-semibold text-[#d5e1ee]">Custom Only</span>
                    <span className="text-[11px] text-[#9aa6b8] leading-tight">
                      Hand-authored notes & links
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#cbd5e1] flex items-center gap-1.5">
                    <FileJson className="w-3.5 h-3.5 text-[#9aa6b8]" /> JSON Formatting
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#1b2029] p-1 rounded-xl border border-[#b4c0d0]/16 text-xs font-sans">
                    <button
                      type="button"
                      onClick={() => setFormat('beautified')}
                      className={`py-1.5 px-2 rounded-lg text-center transition cursor-pointer ${
                        format === 'beautified'
                          ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/30 font-semibold'
                          : 'text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                    >
                      Formatted
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormat('minified')}
                      className={`py-1.5 px-2 rounded-lg text-center transition cursor-pointer ${
                        format === 'minified'
                          ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#b4c0d0]/30 font-semibold'
                          : 'text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                    >
                      Compact
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#cbd5e1] flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-[#9aa6b8]" /> Export Inclusions
                  </label>
                  <div className="space-y-1.5 bg-[#1b2029] p-2.5 rounded-xl border border-[#b4c0d0]/16 text-xs font-sans">
                    <label className="flex items-center gap-2 cursor-pointer text-[#cbd5e1] hover:text-[#e6ecf5]">
                      <input
                        type="checkbox"
                        checked={includeMetadata}
                        onChange={(e) => setIncludeMetadata(e.target.checked)}
                        className="rounded border-[#b4c0d0]/30 bg-[#12151a] accent-[#7e97b0] cursor-pointer"
                      />
                      <span>Include Citations & Notes</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-[#cbd5e1] hover:text-[#e6ecf5]">
                      <input
                        type="checkbox"
                        checked={includeSourceSpans}
                        onChange={(e) => setIncludeSourceSpans(e.target.checked)}
                        className="rounded border-[#b4c0d0]/30 bg-[#12151a] accent-[#7e97b0] cursor-pointer"
                      />
                      <span>Include Verbatim Passages</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="rounded-xl p-3.5 bg-[#1b2029] border border-[#b4c0d0]/16 space-y-2">
                <div className="flex items-center justify-between text-xs font-sans border-b border-[#b4c0d0]/14 pb-2">
                  <span className="text-[#9aa6b8] flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-[#cbd5e1]" />
                    Export Summary
                  </span>
                  {isLoadingPreview ? (
                    <span className="text-[#9aa6b8] text-[11px] animate-pulse">Calculating…</span>
                  ) : (
                    <span className="text-[#cbd5e1] text-[11px]">Ready to download</span>
                  )}
                </div>

                {previewManifest && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-sans text-center">
                    <div className="p-2 rounded-lg bg-[#12151a] border border-[#b4c0d0]/14">
                      <div className="text-lg font-semibold text-[#e6ecf5] tabular-nums">{previewManifest.nodeCount}</div>
                      <div className="text-[11px] text-[#9aa6b8]">Notes</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#12151a] border border-[#b4c0d0]/14">
                      <div className="text-lg font-semibold text-[#6d9b85] tabular-nums">{previewManifest.edgeCount}</div>
                      <div className="text-[11px] text-[#9aa6b8]">Links</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#12151a] border border-[#b4c0d0]/14">
                      <div className="text-lg font-semibold text-[#7e97b0] tabular-nums">{previewManifest.documentCount}</div>
                      <div className="text-[11px] text-[#9aa6b8]">Documents</div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#12151a] border border-[#b4c0d0]/14">
                      <div className="text-lg font-semibold text-[#c89b54] tabular-nums">{previewManifest.sourceSpanCount}</div>
                      <div className="text-[11px] text-[#9aa6b8]">Passages</div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {exportError && (
            <div className="p-3 rounded-xl bg-[#2a1c1e] border border-[#b85c5c]/40 text-[#e6b3b3] text-xs font-sans flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-[#b85c5c]" />
              <span>{exportError}</span>
            </div>
          )}

          {exportSuccessInfo && (
            <div className="p-3 rounded-xl bg-[#1e2c26] border border-[#6d9b85]/45 text-[#cfe4d9] text-xs font-sans flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-[#6d9b85]" />
                <span>Downloaded: {exportSuccessInfo.filename}</span>
              </div>
              <span className="text-[11px] text-[#6d9b85] font-semibold tabular-nums">
                {formatByteSize(exportSuccessInfo.byteSize)}
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#1b2029]/95 border-t border-[#b4c0d0]/14">
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="px-4 py-2 rounded-xl text-xs font-medium text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] transition cursor-pointer disabled:opacity-50"
          >
            Close
          </button>

          <button
            ref={downloadButtonRef}
            type="button"
            onClick={handleExecuteExport}
            disabled={isExporting}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#e6ecf5] bg-[#2c3442] hover:bg-[#364052] border border-[#b4c0d0]/35 transition-all duration-200 active:scale-95 flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isExporting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-[#e6ecf5] border-t-transparent rounded-full animate-spin" />
                <span>Exporting…</span>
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

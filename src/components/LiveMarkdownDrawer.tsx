/**
 * Live Markdown Source Sync Drawer (Pass 4)
 *
 * Collapsible translucent dark gunmetal glassmorphic Markdown editor with 1px glowing cyan
 * border. Edits debounce cleanly (~180ms) into the deterministic NormalizedTreeDocument
 * while preserving current zoom/pan viewport, focus branch, and valid node selection.
 */

import React from 'react';
import { FileCode2, X, RotateCcw, Sparkles, Upload } from 'lucide-react';
import { DEFAULT_LIVE_MARKDOWN_CORPUS } from '../utils/hypermarkmapEngine';

export interface LiveMarkdownDrawerProps {
  isOpen: boolean;
  value: string;
  onChange: (nextMarkdown: string) => void;
  onClose: () => void;
  nodeCount: number;
  orphanCount: number;
  maxDepth: number;
  isSyncing: boolean;
}

export const LiveMarkdownDrawer: React.FC<LiveMarkdownDrawerProps> = ({
  isOpen,
  value,
  onChange,
  onClose,
  nodeCount,
  orphanCount,
  maxDepth,
  isSyncing,
}) => {
  if (!isOpen) return null;

  const handleLoadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onChange(text);
    } catch {
      // Ignore unreadable selection
    } finally {
      e.target.value = '';
    }
  };

  return (
    <aside
      aria-label="Live Markdown Source Sync Editor"
      className="fixed left-4 top-20 bottom-14 z-30 w-[min(430px,calc(100vw-32px))] rounded-2xl bg-[#0a1019]/92 backdrop-blur-md border border-cyan-400/40 shadow-[0_18px_52px_rgba(0,0,0,0.82),0_0_24px_rgba(0,240,255,0.1)] flex flex-col overflow-hidden pointer-events-auto"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#0f1724]/95 border-b border-cyan-500/20">
        <div className="flex items-center gap-2">
          <FileCode2 className="w-4 h-4 text-cyan-300" />
          <div>
            <h2 className="text-xs font-semibold text-slate-100 tracking-wide">
              Live Markdown Source Sync
            </h2>
            <p className="text-[10px] font-mono text-slate-400">
              {nodeCount} nodes · depth {maxDepth} · {orphanCount} orphan{orphanCount === 1 ? '' : 's'}
              {isSyncing && <span className="text-cyan-300 ml-1.5">· syncing…</span>}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <label
            className="p-1.5 rounded-lg bg-[#0b121e] hover:bg-slate-800 border border-slate-700/70 text-cyan-300 hover:text-white transition cursor-pointer"
            title="Load local .md file into live editor"
          >
            <Upload className="w-3.5 h-3.5" />
            <input
              type="file"
              accept=".md,.markdown,.txt"
              onChange={handleLoadFile}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => onChange(DEFAULT_LIVE_MARKDOWN_CORPUS)}
            className="p-1.5 rounded-lg bg-[#0b121e] hover:bg-slate-800 border border-slate-700/70 text-slate-300 hover:text-cyan-200 transition cursor-pointer"
            title="Reset to Journal314 Showcase Outline"
            aria-label="Reset Markdown showcase"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            title="Close Live Markdown Editor (Esc)"
            aria-label="Close Live Markdown Editor"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Textarea */}
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        aria-label="Markdown source editor"
        placeholder="# Root Title&#10;## Branch&#10;- Item&#10;> Quote&#10;> — Thinker"
        className="flex-1 w-full resize-none bg-[#060b13] text-slate-200 font-mono text-xs leading-relaxed p-4 focus:outline-none selection:bg-cyan-500/30"
      />

      {/* Footer Hint */}
      <div className="px-4 py-2 bg-[#0f1724]/95 border-t border-cyan-500/20 flex items-center justify-between text-[10px] font-mono text-slate-400">
        <span className="flex items-center gap-1.5 text-cyan-300/90">
          <Sparkles className="w-3 h-3" />
          Viewport, selection &amp; focus preserved across edits
        </span>
        <span>180ms sync</span>
      </div>
    </aside>
  );
};

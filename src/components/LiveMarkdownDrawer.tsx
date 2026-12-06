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
      aria-label="Live Markdown Editor"
      className="fixed left-4 top-20 bottom-14 z-30 w-[min(430px,calc(100vw-32px))] rounded-2xl bg-[#181c24]/92 backdrop-blur-md border border-[#b4c0d0]/22 shadow-[0_18px_52px_rgba(0,0,0,0.58)] flex flex-col overflow-hidden pointer-events-auto"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#1b2029]/95 border-b border-[#b4c0d0]/16">
        <div className="flex items-center gap-2">
          <FileCode2 className="w-4 h-4 text-[#cbd5e1]" />
          <div>
            <h2 className="text-xs font-semibold text-[#e6ecf5] tracking-wide">
              Live Markdown Editor
            </h2>
            <p className="text-[11px] font-sans text-[#9aa6b8] tabular-nums">
              {nodeCount} notes · {maxDepth} levels · {orphanCount} unlinked
              {isSyncing && <span className="text-[#cbd5e1] ml-1.5">· syncing…</span>}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <label
            className="p-1.5 rounded-lg bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/18 text-[#cbd5e1] hover:text-[#e6ecf5] transition cursor-pointer"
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
            className="p-1.5 rounded-lg bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/18 text-[#9aa6b8] hover:text-[#e6ecf5] transition cursor-pointer"
            title="Reset to Journal314 Showcase Outline"
            aria-label="Reset Markdown showcase"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37] transition cursor-pointer"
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
        className="flex-1 w-full resize-none bg-[#12151a] text-[#e6ecf5] font-mono text-xs leading-relaxed p-4 focus:outline-none selection:bg-[#7e97b0]/30"
      />

      {/* Footer Hint */}
      <div className="px-4 py-2 bg-[#1b2029]/95 border-t border-[#b4c0d0]/16 flex items-center justify-between text-[11px] font-sans text-[#9aa6b8]">
        <span className="flex items-center gap-1.5 text-[#cbd5e1]">
          <Sparkles className="w-3 h-3" />
          Map view and selection preserved across edits
        </span>
        <span className="tabular-nums">Live sync</span>
      </div>
    </aside>
  );
};

/**
 * Unified Evidence Inspector, Structural Insights & Audit Ledger Panel
 * (src/components/EvidenceInsightsPanel.tsx)
 *
 * Implements:
 * 1. <= 2-click Edge & Quote Evidence Inspector with exact .md offsets, heading_path,
 *    live-fetched 400-char verbatim surrounding context, excerpted_fragment badge,
 *    mandatory scope_note / warrant display, and 1-click verified quote copy.
 * 2. Structural Reading Insights (Brokers, Communities, Gaps / Structural Holes with
 *    permanent non-evidence banner, Coverage & Computational Over-Attention Bias).
 * 3. Audit Ledger (verifiable source denominators, claim status breakdown, duplicate
 *    subtrees merged, zero unverified quotes, and Deterministic Rebuild trigger).
 */

import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Search,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  GitBranch,
  Layers,
  BookOpen,
  Compass
} from 'lucide-react';
import type {
  KgAuditReport,
  KgDiscourseEdgeRecord,
  KgEdgeRecord,
  KgNodeRecord,
  KgQuoteRecord,
  KgSearchSpanHit,
  KgSpanContextResponse,
  KgStructuralInsights
} from '../../shared/kgTypes';
import {
  fetchKgAudit,
  fetchKgSpanContext,
  KG_NODE_TYPE_PALETTE,
  rebuildKgDerivedGraph,
  searchKgSpansApi
} from '../services/kgApi';

export type RightPanelTab = 'inspect' | 'insights' | 'audit';
export type InsightsSubTab = 'brokers' | 'communities' | 'gaps' | 'bias';

export interface EvidenceInsightsPanelProps {
  isOpen: boolean;
  activeTab: RightPanelTab;
  onTabChange: (tab: RightPanelTab) => void;
  onClose: () => void;
  selectedKgNode: KgNodeRecord | null;
  selectedKgEdge: KgEdgeRecord | null;
  selectedDiscourseEdge: KgDiscourseEdgeRecord | null;
  allKgNodes: Map<string, KgNodeRecord>;
  allKgEdges: KgEdgeRecord[];
  allKgQuotes: KgQuoteRecord[];
  insights: KgStructuralInsights | null;
  onFocusNode: (nodeId: string) => void;
  onFocusCommunity: (communityId: number) => void;
  onSelectEdge: (edge: KgEdgeRecord) => void;
  onAfterRebuild: () => void;
}

const STATUS_BADGE_MAP: Record<string, { glyph: string; label: string; cls: string }> = {
  textual: { glyph: '■', label: 'Textual (span-verified)', cls: 'text-emerald-300' },
  inferential: { glyph: '▲', label: 'Inferential (rule-derived)', cls: 'text-sky-300' },
  editorial: { glyph: '◆', label: 'Editorial (interpretive)', cls: 'text-amber-300' },
  disputed: { glyph: '✖', label: 'Disputed (contested)', cls: 'text-rose-300' }
};

export const EvidenceInsightsPanel: React.FC<EvidenceInsightsPanelProps> = ({
  isOpen,
  activeTab,
  onTabChange,
  onClose,
  selectedKgNode,
  selectedKgEdge,
  selectedDiscourseEdge,
  allKgNodes,
  allKgEdges,
  allKgQuotes,
  insights,
  onFocusNode,
  onFocusCommunity,
  onSelectEdge,
  onAfterRebuild
}) => {
  const [insightsSubTab, setInsightsSubTab] = useState<InsightsSubTab>('brokers');
  const [spanContext, setSpanContext] = useState<KgSpanContextResponse | null>(null);
  const [spanLoading, setSpanLoading] = useState(false);
  const [spanError, setSpanError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Span search state inside Gaps / Inspect
  const [spanSearchQuery, setSpanSearchQuery] = useState('');
  const [spanSearchHits, setSpanSearchHits] = useState<KgSearchSpanHit[]>([]);
  const [spanSearchLoading, setSpanSearchLoading] = useState(false);

  // Audit ledger state
  const [auditReport, setAuditReport] = useState<KgAuditReport | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [rebuildNotice, setRebuildNotice] = useState<string | null>(null);

  // Fetch 400-char verbatim span context whenever selected node or edge changes
  useEffect(() => {
    if (!isOpen || activeTab !== 'inspect') return;

    let sourceId: string | null = null;
    let start = 0;
    let end = 0;

    if (selectedKgEdge && selectedKgEdge.evidence.length > 0) {
      const ev = selectedKgEdge.evidence[0];
      sourceId = ev.source_id;
      start = ev.start;
      end = ev.end;
    } else if (selectedDiscourseEdge && selectedDiscourseEdge.sample_spans.length > 0) {
      sourceId = selectedDiscourseEdge.source_id;
      start = selectedDiscourseEdge.sample_spans[0].start;
      end = selectedDiscourseEdge.sample_spans[0].end;
    } else if (selectedKgNode && selectedKgNode.char_end > selectedKgNode.char_start) {
      sourceId = selectedKgNode.source_id;
      start = selectedKgNode.char_start;
      end = selectedKgNode.char_end;
    }

    if (!sourceId || end <= start) {
      setSpanContext(null);
      setSpanError(null);
      return;
    }

    const controller = new AbortController();
    setSpanLoading(true);
    setSpanError(null);
    fetchKgSpanContext(sourceId, start, end, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setSpanContext(res);
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.name !== 'AbortError') {
          setSpanError(err?.message || 'Unable to fetch source span');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSpanLoading(false);
      });

    return () => controller.abort();
  }, [isOpen, activeTab, selectedKgNode, selectedKgEdge, selectedDiscourseEdge]);

  // Fetch Audit Ledger when Audit tab opens
  useEffect(() => {
    if (!isOpen || activeTab !== 'audit') return;
    const controller = new AbortController();
    setAuditLoading(true);
    fetchKgAudit(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setAuditReport(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setAuditLoading(false);
      });
    return () => controller.abort();
  }, [isOpen, activeTab]);

  if (!isOpen) return null;

  const handleCopyVerified = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard permission errors in sandboxed iframes
    }
  };

  const handleRunSpanSearch = async (queryText: string) => {
    const trimmed = queryText.trim();
    setSpanSearchQuery(trimmed);
    if (!trimmed) {
      setSpanSearchHits([]);
      return;
    }
    setSpanSearchLoading(true);
    try {
      const res = await searchKgSpansApi(trimmed, 20);
      setSpanSearchHits(res.hits);
    } catch {
      setSpanSearchHits([]);
    } finally {
      setSpanSearchLoading(false);
    }
  };

  const handleRebuild = async () => {
    setRebuilding(true);
    setRebuildNotice(null);
    try {
      const res = await rebuildKgDerivedGraph();
      setRebuildNotice(
        `Rebuilt ${res.rebuilt_sources} source(s): ${res.total_nodes} nodes, ${res.total_edges} Layer A edges, ${res.total_quotes} verified quotes.`
      );
      const refreshed = await fetchKgAudit();
      setAuditReport(refreshed);
      onAfterRebuild();
    } catch (err: any) {
      setRebuildNotice(`Rebuild failed: ${err?.message || 'unknown error'}`);
    } finally {
      setRebuilding(false);
    }
  };

  // Incident edges & quotes for selected node
  const incidentEdges = selectedKgNode
    ? allKgEdges.filter((e) => e.from === selectedKgNode.id || e.to === selectedKgNode.id).slice(0, 24)
    : [];

  const attachedQuotes = selectedKgNode
    ? allKgQuotes
        .filter((q) => {
          if (q.node_id === selectedKgNode.id) return true;
          const metaAuthor = (allKgNodes.get(q.id)?.metadata as Record<string, unknown> | undefined)?.author_id;
          return metaAuthor === selectedKgNode.id;
        })
        .slice(0, 12)
    : [];

  return (
    <aside
      aria-label="Evidence Inspector, Structural Insights, and Audit Ledger"
      className="fixed top-0 right-0 z-40 h-full w-full max-w-[440px] bg-[#0B0E14] border-l border-slate-800 text-slate-100 flex flex-col"
    >
      {/* Top Tab Bar (Flat, Single Elevation) */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-[#0F141F]">
        <div role="tablist" aria-label="Evidence panel views" className="flex items-center gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inspect'}
            onClick={() => onTabChange('inspect')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'inspect'
                ? 'bg-slate-800 text-cyan-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Evidence
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'insights'}
            onClick={() => onTabChange('insights')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'insights'
                ? 'bg-slate-800 text-cyan-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Insights
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'audit'}
            onClick={() => onTabChange('audit')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-slate-800 text-cyan-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Audit Ledger
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close evidence panel"
          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Panel Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* ================================================================ */}
        {/* TAB 1: EDGE & QUOTE EVIDENCE INSPECTOR                           */}
        {/* ================================================================ */}
        {activeTab === 'inspect' && (
          <>
            {!selectedKgEdge && !selectedDiscourseEdge && !selectedKgNode && (
              <div className="py-10 text-center space-y-2 border border-slate-800 rounded-lg p-6 bg-[#0F141F]/60">
                <BookOpen className="w-6 h-6 text-slate-500 mx-auto" />
                <p className="text-sm font-medium text-slate-200">Select any node or edge on Canvas</p>
                <p className="text-xs text-slate-400">
                  Every Layer A edge resolves to its exact byte offset, heading path, and 400-character verbatim source context.
                </p>
              </div>
            )}

            {/* Selected Layer B Discourse Edge */}
            {selectedDiscourseEdge && (
              <section className="space-y-3 border border-slate-800 rounded-lg p-4 bg-[#0F141F]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-amber-300">
                    Layer B · Co-occurrence (not assertion)
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    window={selectedDiscourseEdge.window_size} · weight={selectedDiscourseEdge.weight}
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-100">
                  {allKgNodes.get(selectedDiscourseEdge.from)?.label || selectedDiscourseEdge.from}
                  <span className="text-slate-500 mx-2">↔</span>
                  {allKgNodes.get(selectedDiscourseEdge.to)?.label || selectedDiscourseEdge.to}
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Moving-window discourse proximity within {selectedDiscourseEdge.window_size} sequential elements. Co-occurrence does not assert philosophical agreement, influence, or causal dependence.
                </p>
              </section>
            )}

            {/* Selected Layer A Evidenced Assertion Edge */}
            {selectedKgEdge && (
              <section className="space-y-3 border border-slate-800 rounded-lg p-4 bg-[#0F141F]">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-cyan-300">{selectedKgEdge.type}</span>
                  <span className={`font-mono ${STATUS_BADGE_MAP[selectedKgEdge.status]?.cls || 'text-slate-300'}`}>
                    {STATUS_BADGE_MAP[selectedKgEdge.status]?.glyph} {STATUS_BADGE_MAP[selectedKgEdge.status]?.label || selectedKgEdge.status}
                  </span>
                </div>

                <div className="text-sm text-slate-100 space-y-1">
                  <button
                    type="button"
                    onClick={() => onFocusNode(selectedKgEdge.from)}
                    className="text-left text-cyan-200 hover:underline cursor-pointer block"
                  >
                    {allKgNodes.get(selectedKgEdge.from)?.label || selectedKgEdge.from}
                  </button>
                  <div className="text-[11px] font-mono text-slate-500 pl-2">↓ {selectedKgEdge.type}</div>
                  <button
                    type="button"
                    onClick={() => onFocusNode(selectedKgEdge.to)}
                    className="text-left text-cyan-200 hover:underline cursor-pointer block"
                  >
                    {allKgNodes.get(selectedKgEdge.to)?.label || selectedKgEdge.to}
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
                  <span>Schema {selectedKgEdge.schema}</span>
                  <span aria-hidden="true">·</span>
                  <span>Confidence {Math.round(selectedKgEdge.confidence * 100)}%</span>
                  <span aria-hidden="true">·</span>
                  <span>Layer {selectedKgEdge.layer === 'wiki_vault' ? 'Wiki Vault' : 'Core Journal314'}</span>
                </div>

                {selectedKgEdge.warrant && (
                  <div className="pt-2 border-t border-slate-800 space-y-1">
                    <div className="text-[11px] font-medium text-slate-400">Warrant</div>
                    <p className="text-xs text-slate-200 leading-relaxed">{selectedKgEdge.warrant}</p>
                  </div>
                )}

                {selectedKgEdge.scope_note && (
                  <div className="pt-2 border-t border-slate-800 space-y-1">
                    <div className="text-[11px] font-medium text-amber-300">
                      Reification Guard · Comparative Scope Note
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{selectedKgEdge.scope_note}</p>
                  </div>
                )}
              </section>
            )}

            {/* Selected Node Overview */}
            {selectedKgNode && !selectedKgEdge && !selectedDiscourseEdge && (
              <section className="space-y-3 border border-slate-800 rounded-lg p-4 bg-[#0F141F]">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="font-mono text-slate-200">
                    {KG_NODE_TYPE_PALETTE[selectedKgNode.type]?.shape}{' '}
                    {KG_NODE_TYPE_PALETTE[selectedKgNode.type]?.label || selectedKgNode.type}
                  </span>
                  <span className="font-mono text-slate-500">{selectedKgNode.id}</span>
                </div>

                <h2 className="text-base font-semibold text-white leading-snug">{selectedKgNode.label}</h2>
                {selectedKgNode.subtitle && (
                  <p className="text-xs text-slate-300 leading-relaxed">{selectedKgNode.subtitle}</p>
                )}

                {/* Unboxed metadata separated by middle dots */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 pt-1">
                  {selectedKgNode.part_label && <span>{selectedKgNode.part_label}</span>}
                  {selectedKgNode.tradition_label && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{selectedKgNode.tradition_label}</span>
                    </>
                  )}
                  {selectedKgNode.chamber_label && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{selectedKgNode.chamber_label}</span>
                    </>
                  )}
                  {selectedKgNode.thematic_cross_cut && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{selectedKgNode.thematic_cross_cut}</span>
                    </>
                  )}
                </div>

                {/* Tabular Structural Metrics */}
                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800 font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500">Degree</div>
                    <div className="text-sm font-semibold text-slate-100">{selectedKgNode.degree}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Betweenness</div>
                    <div className="text-sm font-semibold text-cyan-300">
                      {selectedKgNode.betweenness.toFixed(4)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Clustering</div>
                    <div className="text-sm font-semibold text-slate-100">
                      {selectedKgNode.clustering.toFixed(3)}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Verified Verbatim Source Span + 400-Char Context Window */}
            {(spanLoading || spanContext || spanError) && (
              <section className="space-y-2.5 border border-slate-800 rounded-lg p-4 bg-[#0F141F]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Verified Source Span</span>
                  </div>
                  {spanContext && (
                    <button
                      type="button"
                      onClick={() => handleCopyVerified(spanContext.exact_text, 'primary-span')}
                      className="px-2.5 py-1 text-[11px] font-mono rounded border border-slate-700 text-slate-200 hover:bg-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === 'primary-span' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Verified</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {spanLoading && (
                  <p className="text-xs font-mono text-slate-400">Slicing registered source bytes…</p>
                )}
                {spanError && <p className="text-xs text-rose-400">{spanError}</p>}

                {spanContext && !spanLoading && (
                  <>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400">
                      <span>{spanContext.filename}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Offsets {spanContext.start.toLocaleString()}–{spanContext.end.toLocaleString()}
                      </span>
                      {spanContext.excerpted_fragment && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300">Excerpted in export (trailing ellipsis verbatim)</span>
                        </>
                      )}
                    </div>

                    {spanContext.heading_path.length > 0 && (
                      <div className="text-[11px] text-slate-400 leading-snug">
                        {spanContext.heading_path.join(' › ')}
                      </div>
                    )}

                    {/* 400-Char Verbatim Surrounding Context */}
                    <div className="p-3 rounded-md bg-[#07090E] border border-slate-800 text-xs font-mono leading-relaxed whitespace-pre-wrap break-words text-slate-400">
                      <span>{spanContext.context_before}</span>
                      <mark className="bg-cyan-500/20 text-cyan-100 px-0.5 rounded-sm">
                        {spanContext.exact_text}
                      </mark>
                      <span>{spanContext.context_after}</span>
                    </div>
                  </>
                )}
              </section>
            )}

            {/* Incident Layer A Edges (Click any edge to inspect its exact span!) */}
            {selectedKgNode && incidentEdges.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-medium text-slate-200">Evidenced Layer A Assertions</span>
                  <span className="font-mono tabular-nums">{incidentEdges.length} shown</span>
                </div>
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0F141F]">
                  {incidentEdges.map((edge) => {
                    const otherId = edge.from === selectedKgNode.id ? edge.to : edge.from;
                    const otherLabel = allKgNodes.get(otherId)?.label || otherId;
                    const dir = edge.from === selectedKgNode.id ? '→' : '←';
                    const st = STATUS_BADGE_MAP[edge.status];
                    return (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => onSelectEdge(edge)}
                        className="w-full text-left px-3 py-2.5 hover:bg-slate-800/60 transition-colors cursor-pointer space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="text-cyan-300">
                            {dir} {edge.type}
                          </span>
                          <span className={st?.cls || 'text-slate-400'}>
                            {st?.glyph} {edge.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-200 truncate">{otherLabel}</div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Attached Verified Quotes */}
            {selectedKgNode && attachedQuotes.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-medium text-slate-200">Attached Verified Quotes</span>
                  <span className="font-mono tabular-nums">{attachedQuotes.length}</span>
                </div>
                <div className="space-y-2">
                  {attachedQuotes.map((q) => (
                    <div
                      key={q.id}
                      className="p-3 rounded-lg border border-slate-800 bg-[#0F141F] space-y-1.5"
                    >
                      <p className="text-xs text-slate-200 leading-relaxed">{q.text}</p>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                        <span>
                          Offsets {q.start.toLocaleString()}–{q.end.toLocaleString()}
                          {q.excerpted_fragment ? ' · Excerpted' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyVerified(q.text, q.id)}
                          className="text-cyan-300 hover:text-cyan-200 cursor-pointer"
                        >
                          {copiedKey === q.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Full-Text Span Search (FTS5) */}
            <section className="space-y-2 pt-3 border-t border-slate-800">
              <label className="text-xs font-medium text-slate-300 block">
                Search Verified Source Spans (FTS5)
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRunSpanSearch(spanSearchQuery);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={spanSearchQuery}
                  onChange={(e) => setSpanSearchQuery(e.target.value)}
                  placeholder="Search verbatim passages..."
                  className="flex-1 px-3 py-1.5 rounded-md bg-[#07090E] border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </form>

              {spanSearchLoading && (
                <p className="text-xs font-mono text-slate-400">Searching SQLite FTS5 index…</p>
              )}

              {spanSearchHits.length > 0 && (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {spanSearchHits.map((hit, idx) => (
                    <div
                      key={`${hit.quote_id || idx}`}
                      className="p-2.5 rounded-md border border-slate-800 bg-[#0F141F] space-y-1"
                    >
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 flex items-center justify-between">
                        <span className="truncate">{hit.heading_path.slice(-2).join(' › ')}</span>
                        <span>
                          {hit.start}–{hit.end}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">{hit.text}</p>
                      {hit.node_id && (
                        <button
                          type="button"
                          onClick={() => onFocusNode(hit.node_id!)}
                          className="text-[11px] font-mono text-cyan-300 hover:underline cursor-pointer"
                        >
                          Focus in Canvas →
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* ================================================================ */}
        {/* TAB 2: STRUCTURAL INSIGHTS (BROKERS, COMMUNITIES, GAPS, BIAS)    */}
        {/* ================================================================ */}
        {activeTab === 'insights' && (
          <>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0F141F] border border-slate-800 text-[11px] font-medium">
              {(['brokers', 'communities', 'gaps', 'bias'] as const).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setInsightsSubTab(sub)}
                  className={`py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    insightsSubTab === sub
                      ? 'bg-slate-800 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sub === 'brokers'
                    ? 'Brokers'
                    : sub === 'communities'
                    ? 'Communities'
                    : sub === 'gaps'
                    ? 'Gaps'
                    : 'Bias'}
                </button>
              ))}
            </div>

            {!insights && (
              <p className="text-xs text-slate-400">Structural analytics load automatically with the live SQLite corpus.</p>
            )}

            {/* 2A. Brokers */}
            {insights && insightsSubTab === 'brokers' && (
              <div className="space-y-3">
                <div className="text-xs text-slate-400 flex items-center justify-between font-mono tabular-nums">
                  <span>Normalized Brandes Betweenness</span>
                  <span>Top {insights.brokers.length}</span>
                </div>
                {insights.brokers.map((b) => (
                  <div
                    key={b.node_id}
                    className="p-3 rounded-lg border border-slate-800 bg-[#0F141F] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onFocusNode(b.node_id)}
                        className="text-left text-sm font-medium text-cyan-200 hover:underline cursor-pointer"
                      >
                        {b.label}
                      </button>
                      <span className="text-xs font-mono tabular-nums text-cyan-300 shrink-0">
                        B={b.betweenness.toFixed(4)}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400">
                      Degree {b.degree} · Bridges {b.bridged_communities.length} communities
                    </div>
                    {b.bridge_paths.length > 0 && (
                      <div className="pt-1.5 border-t border-slate-800 space-y-1">
                        {b.bridge_paths.map((bp, idx) => (
                          <div key={idx} className="text-[11px] text-slate-300 flex items-center gap-1 flex-wrap">
                            <GitBranch className="w-3 h-3 text-slate-500 shrink-0" />
                            <span>{bp.from_label}</span>
                            <span className="text-slate-500">→</span>
                            <span className="text-cyan-300">{bp.via_label}</span>
                            <span className="text-slate-500">→</span>
                            <span>{bp.to_label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 2B. Modularity Communities */}
            {insights && insightsSubTab === 'communities' && (
              <div className="space-y-3">
                <div className="text-xs text-slate-400 flex items-center justify-between font-mono tabular-nums">
                  <span>Modularity Q={insights.modularity_score.toFixed(4)}</span>
                  <span>Resolution {insights.resolution.toFixed(1)}</span>
                </div>
                {insights.communities.map((comm) => (
                  <button
                    key={comm.community_id}
                    type="button"
                    onClick={() => onFocusCommunity(comm.community_id)}
                    className="w-full text-left p-3 rounded-lg border border-slate-800 bg-[#0F141F] hover:border-cyan-500/50 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-100">{comm.label}</span>
                      <span className="text-xs font-mono tabular-nums text-cyan-300">
                        {comm.size} nodes
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {comm.dominant_part || 'Cross-Part'}
                      {comm.dominant_tradition ? ` · ${comm.dominant_tradition}` : ''}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Top hubs: {comm.top_nodes.map((t) => t.label).join(', ')}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* 2C. Gaps / Structural Holes (Permanent Non-Evidence Banner) */}
            {insights && insightsSubTab === 'gaps' && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-950/20 text-xs text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Structural absence — open research question, not an asserted claim</div>
                    <p className="text-amber-200/80 mt-0.5">
                      Each gap marks two dense communities with sparse or zero Layer A bridges. Run the test query to inspect whether the corpus addresses this junction.
                    </p>
                  </div>
                </div>

                {insights.structural_holes.map((hole) => (
                  <div
                    key={hole.id}
                    className="p-3 rounded-lg border border-slate-800 bg-[#0F141F] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                      <span>
                        {hole.community_a_label} ↔ {hole.community_b_label}
                      </span>
                      <span className="text-amber-300">Bridges: {hole.existing_bridges}</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{hole.question}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onFocusNode(hole.anchor_a_id)}
                        className="text-[11px] font-mono text-cyan-300 hover:underline cursor-pointer"
                      >
                        Focus {hole.anchor_a_label.slice(0, 22)}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onTabChange('inspect');
                          void handleRunSpanSearch(hole.test_query);
                        }}
                        className="px-2.5 py-1 rounded border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-[11px] font-mono text-slate-200 cursor-pointer"
                      >
                        Test in FTS5
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 2D. Coverage & Computational Over-Attention Bias */}
            {insights && insightsSubTab === 'bias' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0F141F] space-y-2 font-mono tabular-nums">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Sources Compiled</span>
                    <span className="text-slate-100">
                      {insights.coverage_bias.sources_compiled} / {insights.coverage_bias.sources_total}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Top-3 Concept Concentration</span>
                    <span
                      className={
                        insights.coverage_bias.over_attention_warning
                          ? 'text-amber-300 font-semibold'
                          : 'text-emerald-300 font-semibold'
                      }
                    >
                      {insights.coverage_bias.top3_concentration_pct}%
                    </span>
                  </div>
                  {insights.coverage_bias.over_attention_warning && (
                    <p className="text-[11px] font-sans text-amber-300 pt-1 border-t border-slate-800">
                      Over-attention signal: top 3 hubs hold ≥18% of total conceptual degree mass. Check lower-degree voices and Gaps for under-explored regions.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-300">Highest-Degree Hubs (Attention Share)</div>
                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0F141F] text-xs">
                    {insights.coverage_bias.top_concepts.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onFocusNode(c.id)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-800/60 cursor-pointer"
                      >
                        <span className="text-slate-200 truncate">{c.label}</span>
                        <span className="font-mono tabular-nums text-slate-400 shrink-0">
                          deg {c.degree} · {c.share_pct}%
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* ================================================================ */}
        {/* TAB 3: AUDIT LEDGER & DETERMINISTIC REBUILD                      */}
        {/* ================================================================ */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            {auditLoading && (
              <p className="text-xs font-mono text-slate-400">Loading SQLite Audit Ledger…</p>
            )}

            {auditReport && (
              <>
                <section className="p-3.5 rounded-lg border border-slate-800 bg-[#0F141F] space-y-2 font-mono tabular-nums text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Schema Version</span>
                    <span className="text-cyan-300">v{auditReport.schema_version} (Closed)</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Sources Compiled</span>
                    <span className="text-slate-100">
                      {auditReport.sources_compiled} / {auditReport.sources_total}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Numbered Voices Indexed</span>
                    <span className="text-slate-100">{auditReport.voices_indexed}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Total Nodes (Core / Vault)</span>
                    <span className="text-slate-100">
                      {auditReport.nodes_total.toLocaleString()} ({auditReport.nodes_core.toLocaleString()} / {auditReport.nodes_wiki_vault.toLocaleString()})
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                    <span className="text-slate-400">Verified Quotes</span>
                    <span className="text-emerald-300">
                      {auditReport.quotes_verified.toLocaleString()} / {auditReport.quotes_total.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Unverified Quotes</span>
                    <span className={auditReport.quotes_unverified === 0 ? 'text-emerald-300' : 'text-rose-400'}>
                      {auditReport.quotes_unverified}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Excerpted Fragments (...)</span>
                    <span className="text-amber-300">{auditReport.quotes_excerpted.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                    <span className="text-slate-400">Layer A Evidenced Edges</span>
                    <span className="text-slate-100">{auditReport.layer_a_edges_total.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Layer B Co-occurrences</span>
                    <span className="text-slate-300">{auditReport.layer_b_edges_total.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Duplicate Occurrences Merged</span>
                    <span className="text-cyan-300">{auditReport.duplicate_occurrences_merged.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Rejected Invalid Edges</span>
                    <span className="text-slate-300">{auditReport.rejected_edges_count}</span>
                  </div>
                </section>

                {/* Layer A Claim Breakdown by Epistemic Status */}
                <section className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Layer A Assertions by Epistemic Status</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-xs">
                    {(['textual', 'inferential', 'editorial', 'disputed'] as const).map((st) => (
                      <div
                        key={st}
                        className="px-3 py-2 rounded-lg border border-slate-800 bg-[#0F141F] flex items-center justify-between"
                      >
                        <span className={STATUS_BADGE_MAP[st].cls}>
                          {STATUS_BADGE_MAP[st].glyph} {st}
                        </span>
                        <span className="text-slate-100">
                          {(auditReport.layer_a_edges_by_status[st] || 0).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Subtree Deduplication Ledger */}
                {auditReport.duplicate_subtrees.length > 0 && (
                  <section className="space-y-1.5">
                    <div className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Deduplicated Subtrees Merged</span>
                    </div>
                    <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0F141F] text-xs max-h-48 overflow-y-auto">
                      {auditReport.duplicate_subtrees.map((dup, idx) => (
                        <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-slate-200 truncate">{dup.section_title}</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              → {dup.canonical_section}
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-cyan-300 shrink-0">
                            {dup.merged_occurrences.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Deterministic Rebuild From Registered Sources */}
                <section className="pt-2 border-t border-slate-800 space-y-2">
                  <button
                    type="button"
                    disabled={rebuilding}
                    onClick={() => void handleRebuild()}
                    className="w-full py-2 px-3 rounded-lg border border-cyan-500/40 bg-cyan-950/50 hover:bg-cyan-900/60 text-cyan-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${rebuilding ? 'animate-spin' : ''}`} />
                    <span>{rebuilding ? 'Rebuilding Derived Store…' : 'Rebuild Derived Graph from Immutable Sources'}</span>
                  </button>
                  {rebuildNotice && (
                    <p className="text-[11px] font-mono text-emerald-300 leading-relaxed">{rebuildNotice}</p>
                  )}
                </section>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

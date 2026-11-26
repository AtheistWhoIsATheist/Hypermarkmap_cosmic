/**
 * JOURNAL314 Ω³ — Cosmic Force Atlas
 * Collapsible Slide-Over Epistemic Inspector Drawer (<aside>)
 *
 * Implements the reference inspector hierarchy:
 *  - Full serif node title + Focus Camera & Close (Esc) controls
 *  - Clickable multi-level hierarchical breadcrumb trail
 *  - Positional telemetry (depth X of Y · N connections · rank R of T · P% of hub degree)
 *  - Dark recessed CORPUS TEXT well with strict 20,000-character truncation marker
 *  - Concept view linked-documents list calling openDoc()
 *  - INCOMING RELATIONS (N) & OUTGOING RELATIONS (N) with empty leaf indicator
 */

import React from 'react';
import { ArrowLeft, ArrowRight, Crosshair, FileText, Sparkles, X } from 'lucide-react';
import { PALETTE, resolveNodeChromaticSpec } from '../config/palette';
import type {
  EnrichedTopologyStats,
  GraphNode,
  InspectorDetail,
  RelationPreview,
} from '../types/atlas';

const CORPUS_TEXT_CHAR_LIMIT = 20_000;

interface InspectorDrawerProps {
  open: boolean;
  loading: boolean;
  selectedNode: GraphNode | null;
  detail: InspectorDetail | null;
  stats: EnrichedTopologyStats;
  isSoftwareGl: boolean;
  onClose: () => void;
  onFocusNode: (nodeId: string) => void;
  onSelectNodeById: (nodeId: string, preferredKind?: 'document' | 'concept') => void;
  onSelectBreadcrumbLabel: (label: string, index: number) => void;
}

function formatCorpusText(raw: string): { display: string; truncated: boolean; originalLength: number } {
  if (raw.length <= CORPUS_TEXT_CHAR_LIMIT) {
    return { display: raw, truncated: false, originalLength: raw.length };
  }
  return {
    display: `${raw.slice(0, CORPUS_TEXT_CHAR_LIMIT)}\n\n… [truncated at 20,000 characters]`,
    truncated: true,
    originalLength: raw.length,
  };
}

function summarizeRelationHeader(relations: RelationPreview[]): string {
  if (relations.length === 0) return 'CONTAINS';
  const counts = new Map<string, number>();
  for (const r of relations) {
    const label = (r.relation || 'CONTAINS').toUpperCase();
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  let topRel = 'CONTAINS';
  let topCount = 0;
  for (const [rel, count] of counts.entries()) {
    if (count > topCount) {
      topRel = rel;
      topCount = count;
    }
  }
  return counts.size > 1 ? `${topRel} & MIXED` : topRel;
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  open,
  loading,
  selectedNode,
  detail,
  stats,
  isSoftwareGl,
  onClose,
  onFocusNode,
  onSelectNodeById,
  onSelectBreadcrumbLabel,
}) => {
  if (!open) return null;

  const activeId = selectedNode?.id ?? detail?.id ?? null;
  const rank = activeId ? (stats.rankById.get(activeId) ?? stats.totalNodes) : 0;
  const degree = selectedNode?.degree ?? 0;
  const hubPct = stats.maxDegree > 0 ? Math.round((degree / stats.maxDegree) * 100) : 0;
  const depth = detail?.depth ?? selectedNode?.depth ?? 0;
  const maxDepth = Math.max(depth, stats.maxDepth, 1);

  const incoming: RelationPreview[] =
    detail?.incoming && detail.incoming.length > 0
      ? detail.incoming
      : activeId
        ? stats.incomingById.get(activeId) ?? []
        : [];
  const outgoing: RelationPreview[] =
    detail?.outgoing && detail.outgoing.length > 0
      ? detail.outgoing
      : activeId
        ? stats.outgoingById.get(activeId) ?? []
        : [];

  const breadcrumb =
    detail?.breadcrumb && detail.breadcrumb.length > 0
      ? detail.breadcrumb
      : selectedNode?.breadcrumb && selectedNode.breadcrumb.length > 0
        ? selectedNode.breadcrumb
        : selectedNode
          ? [selectedNode.label]
          : [];

  const rawText =
    detail?.kind === 'document'
      ? detail.content
      : detail?.kind === 'concept'
        ? detail.content || detail.summary || detail.label
        : selectedNode?.content || selectedNode?.summary || selectedNode?.label || '';

  const formattedText = formatCorpusText(rawText);
  const chromatic = selectedNode ? resolveNodeChromaticSpec(selectedNode) : null;

  return (
    <aside
      aria-label="Node Epistemic Inspector"
      className={`atlas-inspector-drawer ${isSoftwareGl ? 'atlas-glass-solid' : 'atlas-glass'}`}
    >
      {!selectedNode && !detail ? (
        <div className="flex flex-col h-full justify-between p-6 text-slate-300">
          <div>
            <div className="flex items-center justify-between mb-6">
              <span className="text-[11px] font-mono uppercase tracking-[0.22em] text-slate-400">
                Epistemic Inspector
              </span>
              <button
                type="button"
                onClick={onClose}
                title="Close Inspector (Esc)"
                className="atlas-icon-btn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h2 className="atlas-serif text-2xl text-slate-100 leading-snug mb-3">
              Select a celestial node
            </h2>
            <p className="text-xs leading-relaxed text-slate-400 mb-6">
              Click any star or octahedral concept in the atlas to inspect its corpus text,
              hierarchical lineage, positional centrality, and typed incoming/outgoing relations.
            </p>
            <div className="rounded-lg border border-slate-400/15 bg-[#060a10]/85 p-4 space-y-2.5 text-xs text-slate-400">
              <div className="flex items-center justify-between">
                <span className="font-mono uppercase tracking-wider text-[10px] text-slate-500">Total Nodes</span>
                <span className="font-mono text-slate-200">{stats.totalNodes.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono uppercase tracking-wider text-[10px] text-slate-500">Documents / Concepts</span>
                <span className="font-mono text-slate-200">
                  {stats.documentCount.toLocaleString()} / {stats.conceptCount.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono uppercase tracking-wider text-[10px] text-slate-500">Links</span>
                <span className="font-mono text-slate-200">{stats.totalLinks.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono uppercase tracking-wider text-[10px] text-slate-500">Orbital Orphans (deg 0)</span>
                <span className="font-mono text-amber-300/90">{stats.orphanCount.toLocaleString()}</span>
              </div>
            </div>
          </div>
          <p className="text-[11px] font-mono text-slate-500">
            Press <span className="text-slate-300">/</span> to search · <span className="text-slate-300">Esc</span> to close
          </p>
        </div>
      ) : (
        <div className="flex flex-col h-full overflow-hidden">
          {/* Header: Full Title + Focus + Close */}
          <div className="px-6 pt-5 pb-4 border-b border-slate-400/12 flex-shrink-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  {chromatic && (
                    <span
                      className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em]"
                      style={{ color: chromatic.base }}
                    >
                      <span
                        className="inline-block w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: chromatic.base }}
                      />
                      {selectedNode?.kind === 'concept' ? 'CONCEPT' : chromatic.stratumLabel}
                    </span>
                  )}
                  {selectedNode?.category && (
                    <span className="text-[10px] font-mono text-slate-500 truncate max-w-[180px]">
                      · {selectedNode.category}
                    </span>
                  )}
                </div>
                <h2 className="atlas-serif text-[22px] font-medium text-[#f1f5f9] leading-[1.24] break-words">
                  {detail?.kind === 'document' ? detail.title : (detail?.label ?? selectedNode?.label)}
                </h2>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0 pt-0.5">
                {activeId && (
                  <button
                    type="button"
                    onClick={() => onFocusNode(activeId)}
                    title="Focus camera on node"
                    className="atlas-icon-btn"
                  >
                    <Crosshair className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  title="Close Inspector (Esc)"
                  className="atlas-icon-btn"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Clickable Multi-Level Hierarchical Breadcrumb Trail */}
            {breadcrumb.length > 0 && (
              <nav aria-label="Corpus Lineage" className="mt-3.5 flex flex-wrap items-center gap-y-1 text-[11.5px] leading-snug">
                {breadcrumb.map((segment, idx) => {
                  const isLast = idx === breadcrumb.length - 1;
                  return (
                    <React.Fragment key={`${segment}-${idx}`}>
                      {idx > 0 && <span className="mx-1.5 text-slate-600 select-none">›</span>}
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => onSelectBreadcrumbLabel(segment, idx)}
                        className={`text-left transition-colors max-w-[205px] truncate ${
                          isLast
                            ? 'text-slate-300 cursor-default'
                            : 'text-[#8ea9c4] hover:text-[#eef8ff] cursor-pointer underline-offset-2 hover:underline'
                        }`}
                        title={segment}
                      >
                        {segment}
                      </button>
                    </React.Fragment>
                  );
                })}
              </nav>
            )}

            {/* Positional Telemetry Line */}
            <div className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono text-slate-400">
              <span className="text-slate-500">position</span>
              <span className="text-slate-200">
                depth {depth} of {maxDepth}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-200">
                {degree} {degree === 1 ? 'connection' : 'connections'}
              </span>
              <span className="text-slate-600">·</span>
              <span>
                rank {rank.toLocaleString()} of {stats.totalNodes.toLocaleString()}
              </span>
              <span className="text-slate-600">·</span>
              <span style={{ color: hubPct >= 40 ? PALETTE.strata.concept.base : '#94a3b8' }}>
                {hubPct}% of hub degree
              </span>
            </div>
          </div>

          {/* Scrollable Inspector Body */}
          <div className="flex-1 overflow-y-auto atlas-scroll px-6 py-5 space-y-6">
            {/* Dark Recessed CORPUS TEXT Well */}
            <section aria-label="Corpus Text">
              <div className="rounded-xl border border-slate-400/15 bg-[#060a10]/90 p-4 shadow-inner">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-500">
                    CORPUS TEXT
                  </span>
                  {formattedText.truncated && (
                    <span className="text-[10px] font-mono text-amber-300/90">
                      {formattedText.originalLength.toLocaleString()} chars total
                    </span>
                  )}
                </div>

                {loading ? (
                  <div className="py-4 text-xs font-mono text-slate-400">
                    Retrieving corpus passage…
                  </div>
                ) : (
                  <div className="atlas-serif text-[14.5px] leading-[1.65] text-slate-200 whitespace-pre-wrap break-words max-h-[300px] overflow-y-auto atlas-scroll pr-1">
                    {formattedText.display}
                  </div>
                )}
              </div>
            </section>

            {/* Concept View: Linked Documents calling openDoc() */}
            {detail?.kind === 'concept' && (
              <section aria-label="Linked Documents">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-slate-400 flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-[#d8a657]" />
                    <span>LINKED DOCUMENTS ({detail.docs.length})</span>
                  </h3>
                </div>
                {detail.docs.length === 0 ? (
                  <p className="atlas-serif italic text-[13.5px] text-slate-500">
                    No linked documents attested for this concept.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.docs.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => onSelectNodeById(doc.id, 'document')}
                        className="w-full text-left rounded-lg border border-slate-400/14 bg-[#0a1019]/80 hover:bg-[#101927]/95 hover:border-sky-400/35 px-3.5 py-2.5 transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-sky-300/80 flex-shrink-0" />
                          <span className="text-[13px] text-slate-200 group-hover:text-white truncate flex-1">
                            {doc.label}
                          </span>
                          {typeof doc.depth === 'number' && (
                            <span className="text-[10px] font-mono text-slate-500">d{doc.depth}</span>
                          )}
                        </div>
                        {doc.excerpt && (
                          <p className="mt-1 text-[11.5px] text-slate-400 line-clamp-2 pl-5.5">
                            {doc.excerpt}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* INCOMING RELATIONS */}
            <section aria-label="Incoming Relations">
              <h3 className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-slate-400 mb-2.5">
                INCOMING RELATIONS ({incoming.length}) — {summarizeRelationHeader(incoming)}
              </h3>
              {incoming.length === 0 ? (
                <p className="atlas-serif italic text-[13.5px] text-slate-500">
                  {degree === 0
                    ? 'None — an unbound orphan on the outer orbital halo.'
                    : 'None — root origin of this branch.'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {incoming.map((rel) => (
                    <button
                      key={`in-${rel.id}-${rel.relation}`}
                      type="button"
                      onClick={() => onSelectNodeById(rel.id, rel.kind)}
                      className="w-full text-left rounded-lg border border-slate-400/14 bg-[#0a1019]/75 hover:bg-[#111b2a]/90 hover:border-sky-400/35 px-3.5 py-2.5 transition-colors flex items-center gap-2.5 cursor-pointer group"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-300 flex-shrink-0" />
                      <span className="text-[13px] text-slate-200 group-hover:text-white truncate flex-1">
                        {rel.label}
                      </span>
                      <span className="text-[9.5px] font-mono uppercase tracking-wider text-slate-500 flex-shrink-0">
                        {rel.relation}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* OUTGOING RELATIONS */}
            <section aria-label="Outgoing Relations">
              <h3 className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-slate-400 mb-2.5">
                OUTGOING RELATIONS ({outgoing.length}) — {summarizeRelationHeader(outgoing)}
              </h3>
              {outgoing.length === 0 ? (
                <p className="atlas-serif italic text-[13.5px] text-slate-500">
                  None — a leaf of the corpus tree.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {outgoing.map((rel) => (
                    <button
                      key={`out-${rel.id}-${rel.relation}`}
                      type="button"
                      onClick={() => onSelectNodeById(rel.id, rel.kind)}
                      className="w-full text-left rounded-lg border border-slate-400/14 bg-[#0a1019]/75 hover:bg-[#111b2a]/90 hover:border-amber-400/35 px-3.5 py-2.5 transition-colors flex items-center gap-2.5 cursor-pointer group"
                    >
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#d8a657] flex-shrink-0" />
                      <span className="text-[13px] text-slate-200 group-hover:text-white truncate flex-1">
                        {rel.label}
                      </span>
                      <span className="text-[9.5px] font-mono uppercase tracking-wider text-slate-500 flex-shrink-0">
                        {rel.relation}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </aside>
  );
};

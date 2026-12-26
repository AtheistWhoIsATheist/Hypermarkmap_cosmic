/**
 * Reading-First Scholarly Node Inspector Drawer
 * (src/components/NodeInspectorDrawer.tsx)
 *
 * Hierarchy:
 * 1. Subtle single role badge + Note Title (with inline edit) + clean attribution/link subtitle
 * 2. Primary Passage & Notes (Markdown-cleaned, echo-filtered, with calm empty fallback)
 * 3. Warrants, Tensions & Defeaters (shown when present)
 * 4. Related Notes & Passages (3-tier LoD-safe hydrated titles; zero raw hm_* IDs)
 * 5. Collapsed-by-default "Source & Technical Details" accordion (source, line offsets, raw ID, Copy ID)
 * 6. Brushed gunmetal steel action footer: Locate on Graph · Show Neighbors · Isolate Branch
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  BookOpen,
  Link2,
  LocateFixed,
  Filter,
  GitBranch,
  Copy,
  Check,
  Edit3,
  Trash2,
  ChevronRight,
  Scale,
  Quote,
} from 'lucide-react';
import type { EpistemicTopologyNode } from '../types';
import type { GraphEdge, SourceDocument } from '../types/graph';
import type { BundledVisualEdge } from '../utils/graphSpatialEngine';
import {
  CANONICAL_NIHILTHEISM_LEXICON,
  cleanFragmentHeading,
  detectNihiltheismModalityTags,
  formatAuthorityLayer,
  formatNodeRole,
  formatRelationLabel,
  sanitizePhilosophicalProse,
  useResolvedNodeTitles,
} from '../utils/scholarlyLabels';
import { useDrawerSlideGesture } from '../utils/gestureController';

type InspectorNode = EpistemicTopologyNode & {
  isClusterHub?: boolean;
  quoteAuthor?: string;
};

export interface NodeInspectorDrawerProps {
  node: InspectorNode | null;
  isOpen: boolean;
  onClose: () => void;
  onCenterNode: (node: EpistemicTopologyNode) => void;
  onFilterConnected: (node: EpistemicTopologyNode) => void;
  onSelectNode: (nodeId: string) => void;
  allNodesMap: Map<string, EpistemicTopologyNode>;
  edges?: GraphEdge[];
  bundledEdges?: BundledVisualEdge[];
  ingestedDocuments?: SourceDocument[];
  isClusterExpanded?: boolean;
  onToggleClusterExpansion?: (nodeId: string) => void;
  onIsolateBranch?: (nodeId: string) => void;
  onDeleteNode?: (nodeId: string) => void;
  onRenameNode?: (nodeId: string, newTitle: string) => void;
  dataMode?: 'sqlite' | 'markdown' | 'demo';
}

function renderInlineSafe(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[\[[^\]]+\]\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={keyIdx++} className="font-semibold text-[#e6ecf5]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={keyIdx++} className="italic text-[#cbd5e1]">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={keyIdx++}
          className="px-1 py-0.5 rounded bg-[#151922] text-[#cbd5e1] border border-[rgba(180,192,208,0.16)] font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[[') && token.endsWith(']]')) {
      const inner = token.slice(2, -2).split('|').pop() || token.slice(2, -2);
      tokens.push(
        <span
          key={keyIdx++}
          className="text-[#c8d4e3] underline decoration-[rgba(180,192,208,0.35)] underline-offset-2"
        >
          {inner}
        </span>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens.length > 0 ? tokens : [text];
}

function renderReadingBlocks(text: string): React.ReactNode {
  const blocks = text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-3">
      {blocks.map((block, idx) => {
        if (block.startsWith('>')) {
          const quoteBody = block
            .split('\n')
            .map((l) => l.replace(/^>\s?/, ''))
            .join(' ')
            .trim();
          return (
            <blockquote
              key={idx}
              className="pl-3.5 py-2 border-l-2 border-[#7e97b0] bg-[#161b23] rounded-r-md text-[13px] font-serif italic leading-relaxed text-[#dce4ee]"
            >
              {renderInlineSafe(quoteBody)}
            </blockquote>
          );
        }

        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length > 0 && lines.every((l) => /^[-*•]\s+/.test(l))) {
          return (
            <ul
              key={idx}
              className="space-y-1.5 pl-4 list-disc list-outside text-[13px] leading-relaxed text-[#cfd8e4] marker:text-[#6b778a]"
            >
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineSafe(line.replace(/^[-*•]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} className="text-[13.5px] leading-[1.68] text-[#d5dee9]">
            {renderInlineSafe(block.replace(/^#{1,6}\s+/, ''))}
          </p>
        );
      })}
    </div>
  );
}

function readMetadataField(
  metadata: EpistemicTopologyNode['metadata'],
  names: string[]
): string | null {
  if (!metadata) return null;
  const lowered = new Set(names.map((n) => n.toLowerCase()));
  if (Array.isArray(metadata)) {
    for (const item of metadata) {
      if (item && lowered.has(String(item.label || '').trim().toLowerCase())) {
        const val = String(item.value ?? '').trim();
        if (val) return val;
      }
    }
    return null;
  }
  for (const [k, v] of Object.entries(metadata)) {
    if (lowered.has(k.trim().toLowerCase())) {
      const val = String(v ?? '').trim();
      if (val) return val;
    }
  }
  return null;
}

export const NodeInspectorDrawer: React.FC<NodeInspectorDrawerProps> = ({
  node,
  isOpen,
  onClose,
  onCenterNode,
  onFilterConnected,
  onSelectNode,
  allNodesMap,
  edges = [],
  bundledEdges = [],
  isClusterExpanded = false,
  onToggleClusterExpansion,
  onIsolateBranch,
  onDeleteNode,
  onRenameNode,
  dataMode = 'sqlite',
}) => {
  const [copiedId, setCopiedId] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [technicalOpen, setTechnicalOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setIsEditingTitle(false);
    setDraftTitle(node?.title || '');
    setTechnicalOpen(false);
  }, [node?.id, node?.title]);

  useEffect(() => {
    if (isEditingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [isEditingTitle]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (isEditingTitle) {
          setIsEditingTitle(false);
          setDraftTitle(node?.title || '');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isEditingTitle, node?.title, onClose]);

  // Deduplicated related node IDs + plain-English edge relation labels
  const relatedConnections = useMemo(() => {
    if (!node) return [] as Array<{ targetId: string; relationLabel: string }>;
    const relationByTarget = new Map<string, string>();
    const orderedIds: string[] = [];

    const addTarget = (targetId: string, rel?: string | null) => {
      if (!targetId || targetId === node.id) return;
      if (!relationByTarget.has(targetId)) {
        orderedIds.push(targetId);
        relationByTarget.set(targetId, formatRelationLabel(rel || 'Related Note'));
      } else if (rel && relationByTarget.get(targetId) === 'Related Note') {
        relationByTarget.set(targetId, formatRelationLabel(rel));
      }
    };

    for (const edge of bundledEdges) {
      if (edge.source === node.id) {
        addTarget(edge.target, edge.relationType || edge.edgeCategory);
      } else if (edge.target === node.id) {
        addTarget(edge.source, edge.relationType || edge.edgeCategory);
      }
    }

    for (const edge of edges) {
      if (edge.source === node.id && edge.target) {
        addTarget(edge.target, edge.label || edge.relationType);
      } else if (edge.target === node.id && edge.source) {
        addTarget(edge.source, edge.label || edge.relationType);
      }
    }

    if (Array.isArray(node.connectedNodeIds)) {
      for (const cid of node.connectedNodeIds) {
        addTarget(cid, null);
      }
    }

    return orderedIds.map((targetId) => ({
      targetId,
      relationLabel: relationByTarget.get(targetId) || 'Related Note',
    }));
  }, [node, bundledEdges, edges]);

  const relatedIds = useMemo(
    () => relatedConnections.map((c) => c.targetId),
    [relatedConnections]
  );

  // Three-Tier LoD-Safe Title Hydration (in-memory -> edge -> bounded /api/kg/node/:id)
  const resolvedTitles = useResolvedNodeTitles(relatedIds, allNodesMap, dataMode);

  // Clean primary passage & detect heading echo
  const cleanedPassage = useMemo(() => {
    if (!node) return { text: '', isRedundantEcho: true };
    return cleanFragmentHeading(node.title, node.description);
  }, [node]);

  // Extract attribution, line range, warrant/tension, and technical metadata
  const noteContext = useMemo(() => {
    if (!node) {
      return {
        roleLabel: 'Note',
        attribution: null as string | null,
        sourceLines: null as string | null,
        sourceFile: null as string | null,
        warrant: null as string | null,
        statusLabel: null as string | null,
        tensions: [] as string[],
        metadataRows: [] as Array<{ label: string; value: string }>,
        citationCount: 0,
      };
    }

    const kgNodeType = readMetadataField(node.metadata, ['kgNodeType', 'Node Type']);
    const roleLabel = formatNodeRole(kgNodeType || node.nodeKind || node.type || node.thematicGroup);

    const attribution =
      node.quoteAuthor ||
      node.author ||
      readMetadataField(node.metadata, ['Attribution', 'Author', 'Thinker', 'Tradition', 'tradition']) ||
      node.citations?.[0]?.sourceTitle ||
      null;

    const sourceLines =
      readMetadataField(node.metadata, ['Source Lines', 'Lines', 'Line']) ||
      (node.sourceSpans?.[0]?.lineStart
        ? `L${node.sourceSpans[0].lineStart}${
            node.sourceSpans[0].lineEnd && node.sourceSpans[0].lineEnd !== node.sourceSpans[0].lineStart
              ? `–L${node.sourceSpans[0].lineEnd}`
              : ''
          }`
        : null);

    const sourceFile =
      node.sourceFile ||
      readMetadataField(node.metadata, ['Source File', 'Source', 'Filename']) ||
      node.sourceSpans?.[0]?.fileName ||
      null;

    const warrant = node.warrant || readMetadataField(node.metadata, ['Warrant', 'warrant']);
    const rawStatus =
      node.epistemicStatus ||
      node.confidenceStatus ||
      readMetadataField(node.metadata, ['Epistemic Status', 'Status']);
    const statusLabel = rawStatus ? formatAuthorityLayer(rawStatus) : null;

    const tensions: string[] = [];
    const tensionField = readMetadataField(node.metadata, ['Tension', 'Defeater', 'Paradox', 'Counterargument', 'Scope Note']);
    if (tensionField) tensions.push(tensionField);

    const metadataRows: Array<{ label: string; value: string }> = [];
    if (Array.isArray(node.metadata)) {
      for (const m of node.metadata) {
        if (m && m.label && m.value !== undefined && m.value !== null && String(m.value).trim()) {
          metadataRows.push({ label: String(m.label), value: String(m.value) });
        }
      }
    } else if (node.metadata && typeof node.metadata === 'object') {
      for (const [k, v] of Object.entries(node.metadata)) {
        if (v !== undefined && v !== null && String(v).trim()) {
          metadataRows.push({ label: k, value: String(v) });
        }
      }
    }

    const citationCount =
      (node.citations?.length || 0) + (node.sourceSpans?.length || 0);

    return {
      roleLabel,
      attribution,
      sourceLines,
      sourceFile,
      warrant,
      statusLabel,
      tensions,
      metadataRows,
      citationCount,
    };
  }, [node]);

  const { dragOffsetPx, isDragging, touchHandlers } = useDrawerSlideGesture({
    direction: 'right',
    enabled: Boolean(isOpen && node),
    onDismiss: onClose,
  });

  if (!isOpen || !node) return null;

  const isClusterHub =
    node.isClusterHub || node.nodeKind === 'document-hub' || node.nodeKind === 'section';
  const canDelete = Boolean(onDeleteNode && (node.isIngested || node.id.startsWith('node_custom_')));

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(node.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard failure in restricted iframes
    }
  };

  const handleSaveRename = () => {
    const clean = draftTitle.trim();
    if (clean && clean !== node.title && onRenameNode) {
      onRenameNode(node.id, clean);
    }
    setIsEditingTitle(false);
  };

  const handleIsolateClick = () => {
    if (onIsolateBranch) {
      onIsolateBranch(node.id);
    } else if (isClusterHub && onToggleClusterExpansion) {
      onToggleClusterExpansion(node.id);
    } else {
      onFilterConnected(node);
    }
  };

  const subtitleParts: string[] = [];
  if (noteContext.attribution) subtitleParts.push(noteContext.attribution);
  subtitleParts.push(
    `${relatedConnections.length} related ${relatedConnections.length === 1 ? 'note' : 'notes'}`
  );

  const techSummaryParts: string[] = [];
  const sourceCount = (node.sourceSpans?.length || 0) || (noteContext.sourceFile ? 1 : 0);
  if (sourceCount > 0) {
    techSummaryParts.push(`${sourceCount} ${sourceCount === 1 ? 'source' : 'sources'}`);
  }
  if (noteContext.sourceLines) {
    techSummaryParts.push(noteContext.sourceLines);
  }
  const technicalInlineSummary =
    techSummaryParts.length > 0 ? techSummaryParts.join(' · ') : 'ID & provenance';

  const primaryQuoteText = sanitizePhilosophicalProse(
    node.quoteText ||
      node.citations?.find((c) => c.quoteSnippet?.trim())?.quoteSnippet ||
      ''
  );

  const modalityTags = detectNihiltheismModalityTags({
    title: node.title,
    stage: node.thematicGroup,
    tradition: noteContext.attribution,
    text: primaryQuoteText || cleanedPassage.text,
  });

  return (
    <div
      ref={drawerRef}
      role="dialog"
      aria-modal="false"
      aria-label={`Node Inspector: ${node.title}`}
      {...touchHandlers}
      className="fixed top-0 right-0 h-full w-full sm:w-[424px] z-40 flex flex-col border-l border-white/[0.08] text-[#E6E8EC] shadow-[-16px_0_42px_rgba(8,10,14,0.62)]"
      style={{
        backgroundColor: 'rgba(24, 27, 32, 0.94)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        transform: dragOffsetPx > 0 ? `translate3d(${dragOffsetPx}px, 0, 0)` : undefined,
        transition: isDragging ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* 1. Clean Reading-First Header */}
      <header className="px-5 pt-4 pb-3.5 border-b border-white/[0.08] bg-[#181B20] shrink-0">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#22262E] border border-white/[0.08] text-[11px] font-medium text-[#E6E8EC]">
            {noteContext.roleLabel}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            {onRenameNode && !isEditingTitle && (
              <button
                type="button"
                onClick={() => {
                  setDraftTitle(node.title);
                  setIsEditingTitle(true);
                }}
                title="Edit node title"
                aria-label="Edit node title"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-[#949BA8] hover:text-[#E6E8EC] hover:bg-[#22262E] transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => onDeleteNode?.(node.id)}
                title="Remove node"
                aria-label="Remove node"
                className="p-2 rounded-lg text-[#949BA8] hover:text-[#d99494] hover:bg-[#2c1f22] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close node inspector"
              title="Close (Esc)"
              className="w-10 h-10 -mr-1.5 rounded-xl flex items-center justify-center text-[#949BA8] hover:text-[#E6E8EC] hover:bg-[#22262E] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isEditingTitle ? (
          <div className="space-y-2">
            <input
              ref={titleInputRef}
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveRename();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsEditingTitle(false);
                  setDraftTitle(node.title);
                }
              }}
              aria-label="Node title"
              className="w-full px-2.5 py-1.5 rounded-md bg-[#111317] border border-white/[0.18] text-[15px] font-serif font-semibold text-[#E6E8EC] focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveRename}
                className="px-2.5 py-1 rounded-md bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.16] text-xs font-medium text-[#E6E8EC] cursor-pointer"
              >
                Save Title
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditingTitle(false);
                  setDraftTitle(node.title);
                }}
                className="px-2.5 py-1 rounded-md text-xs text-[#949BA8] hover:text-[#E6E8EC] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <h2 className="text-[19px] font-serif font-semibold text-[#E6E8EC] leading-snug break-words">
            {node.title}
          </h2>
        )}

        <p className="mt-1.5 text-xs text-[#949BA8] truncate">
          {subtitleParts.join(' · ')}
        </p>

        {modalityTags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {modalityTags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded bg-[#22262E] border border-white/[0.08] text-[10.5px] font-medium text-[#949BA8]"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </header>

      {/* Scrollable Reading Surface (iOS Momentum Safe) */}
      <div className="ios-scroll flex-1 overflow-y-auto px-5 py-5 space-y-5 bg-[#111317]/60">
        {/* 2. Primary Testimony */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#949BA8]">
            <BookOpen className="w-3.5 h-3.5 text-[#7e97b0]" />
            <span>{CANONICAL_NIHILTHEISM_LEXICON.primaryTestimony}</span>
          </div>

          <div className="rounded-xl bg-[#22262E] border border-white/[0.08] p-4 space-y-3">
            {!cleanedPassage.isRedundantEcho && cleanedPassage.text ? (
              renderReadingBlocks(cleanedPassage.text)
            ) : primaryQuoteText ? (
              <blockquote className="pl-3.5 py-1.5 border-l-2 border-[#7e97b0] font-serif italic text-[14px] leading-relaxed text-[#E6E8EC]">
                “{primaryQuoteText}”
              </blockquote>
            ) : (
              <p className="text-xs italic text-[#949BA8] leading-relaxed">
                No primary testimony recorded yet — select Edit to enter an excerpt or note.
              </p>
            )}

            {primaryQuoteText && !cleanedPassage.isRedundantEcho && cleanedPassage.text && (
              <div className="pt-2.5 border-t border-white/[0.08] space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#949BA8]">
                  <Quote className="w-3 h-3 text-[#b59a72]" />
                  <span>Attested Excerpt</span>
                </div>
                <blockquote className="pl-3 border-l-2 border-[#b59a72]/60 font-serif italic text-[13px] leading-relaxed text-[#E6E8EC]">
                  “{primaryQuoteText}”
                </blockquote>
              </div>
            )}

            {node.citations && node.citations.length > 1 && (
              <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                <div className="text-[11px] font-medium text-[#949BA8]">
                  Additional Testimonies ({node.citations.length - 1})
                </div>
                {node.citations.slice(1, 5).map((cit, idx) => (
                  <div
                    key={cit.id || idx}
                    className="p-2.5 rounded-lg bg-[#181B20] border border-white/[0.08] space-y-1"
                  >
                    <div className="text-[11px] font-medium text-[#E6E8EC]">
                      {cit.sourceTitle || 'Primary Source'}
                    </div>
                    {cit.quoteSnippet && (
                      <p className="text-xs font-serif italic text-[#949BA8] leading-relaxed">
                        “{sanitizePhilosophicalProse(cit.quoteSnippet)}”
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 3. Apophatic Anchors & Active Tensions */}
        {(noteContext.warrant || noteContext.statusLabel || noteContext.tensions.length > 0) && (
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#949BA8]">
              <Scale className="w-3.5 h-3.5 text-[#c89b54]" />
              <span>Warrants, Tensions &amp; Defeaters</span>
            </div>

            <div className="rounded-lg bg-[#1b2029] border border-[rgba(180,192,208,0.14)] p-3.5 space-y-2.5">
              {noteContext.statusLabel && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#9aa6b8]">Epistemic Grounding</span>
                  <span className="px-2 py-0.5 rounded bg-[#242b37] border border-[rgba(180,192,208,0.2)] text-[11px] font-medium text-[#e6ecf5]">
                    {noteContext.statusLabel}
                  </span>
                </div>
              )}

              {noteContext.warrant && (
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-[#b59a72]">Supporting Warrant</div>
                  <p className="text-xs text-[#d5dee9] leading-relaxed">{noteContext.warrant}</p>
                </div>
              )}

              {noteContext.tensions.map((t, idx) => (
                <div
                  key={idx}
                  className="pt-2 border-t border-[rgba(180,192,208,0.12)] space-y-1"
                >
                  <div className="text-[11px] font-medium text-[#c89b54]">
                    Active Tension / Counterargument
                  </div>
                  <p className="text-xs text-[#d5dee9] leading-relaxed">{t}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. Related Notes & Passages (3-Tier LoD-Safe Hydrated Titles) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9aa6b8]">
              <Link2 className="w-3.5 h-3.5 text-[#7e97b0]" />
              <span>Related Notes &amp; Passages</span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#6b778a]">
              {relatedConnections.length}
            </span>
          </div>

          {relatedConnections.length === 0 ? (
            <div className="rounded-lg bg-[#1b2029] border border-[rgba(180,192,208,0.12)] px-3.5 py-3 text-xs text-[#8a97aa]">
              No linked notes yet.
            </div>
          ) : (
            <div className="space-y-1.5">
              {relatedConnections.slice(0, 36).map(({ targetId, relationLabel }) => {
                const resolved = resolvedTitles.get(targetId);
                const displayTitle = resolved?.title || 'External Reference';
                const displayRole = resolved?.role || 'Note';
                return (
                  <button
                    key={targetId}
                    type="button"
                    onClick={() => onSelectNode(targetId)}
                    className="w-full text-left px-3 py-2.5 rounded-lg bg-[#1b2029] hover:bg-[#242b37] border border-[rgba(180,192,208,0.14)] hover:border-[rgba(184,198,216,0.34)] transition-colors cursor-pointer group"
                  >
                    <div className="text-[13px] font-medium text-[#e6ecf5] group-hover:text-white leading-snug line-clamp-2">
                      {displayTitle}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#9aa6b8] flex items-center gap-1.5">
                      <span>{relationLabel}</span>
                      <span aria-hidden="true" className="text-[#6b778a]">
                        ·
                      </span>
                      <span className="text-[#7e97b0]">{displayRole}</span>
                    </div>
                  </button>
                );
              })}
              {relatedConnections.length > 36 && (
                <p className="text-[11px] text-[#6b778a] px-1 pt-0.5">
                  Showing first 36 of {relatedConnections.length} related notes.
                </p>
              )}
            </div>
          )}
        </section>

        {/* 5. Collapsed-by-Default Corpus Coordinates Accordion */}
        <section className="pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => setTechnicalOpen((prev) => !prev)}
            aria-expanded={technicalOpen}
            className="w-full flex items-center justify-between gap-2 py-2 px-1 text-left text-xs text-[#949BA8] hover:text-[#E6E8EC] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5 font-medium">
              <ChevronRight
                className={`w-3.5 h-3.5 text-[#949BA8] transition-transform duration-150 ${
                  technicalOpen ? 'rotate-90' : ''
                }`}
              />
              <span>{CANONICAL_NIHILTHEISM_LEXICON.corpusCoordinates}</span>
            </span>
          </button>

          {technicalOpen && (
            <div className="mt-1.5 rounded-lg bg-[#181B20] border border-white/[0.08] p-3 space-y-2.5 text-[11px] font-mono text-[#949BA8]">
              {noteContext.sourceFile && (
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0">Source File</span>
                  <span className="text-[#E6E8EC] text-right break-all">{noteContext.sourceFile}</span>
                </div>
              )}
              {noteContext.sourceLines && (
                <div className="flex items-center justify-between gap-3">
                  <span>Line Range</span>
                  <span className="text-[#E6E8EC]">{noteContext.sourceLines}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <span>Attached Testimonies</span>
                <span className="text-[#E6E8EC] tabular-nums">{noteContext.citationCount}</span>
              </div>

              {node.sourceSpans && node.sourceSpans.length > 0 && (
                <div className="pt-2 border-t border-white/[0.08] space-y-1">
                  <div>Attested Byte Spans</div>
                  {node.sourceSpans.slice(0, 4).map((span, sIdx) => (
                    <div key={span.spanId || sIdx} className="text-[10.5px] text-[#E6E8EC]/80 truncate">
                      {span.fileName || 'Registered Source'}
                      {span.charStart !== undefined && span.charEnd !== undefined
                        ? ` · ${span.charStart}–${span.charEnd}`
                        : span.lineStart !== undefined
                        ? ` · L${span.lineStart}${span.lineEnd ? `–L${span.lineEnd}` : ''}`
                        : ''}
                    </div>
                  ))}
                </div>
              )}

              {noteContext.metadataRows.length > 0 && (
                <div className="pt-2 border-t border-white/[0.08] space-y-1 max-h-36 overflow-y-auto">
                  {noteContext.metadataRows.slice(0, 14).map((row, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-3">
                      <span className="shrink-0">{row.label}</span>
                      <span className="text-[#E6E8EC] text-right break-words">{row.value}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
                <span className="truncate" title={node.id}>
                  ID: {node.id}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[10.5px] text-[#E6E8EC] transition-colors cursor-pointer shrink-0"
                >
                  {copiedId ? (
                    <>
                      <Check className="w-3 h-3 text-[#6d9b85]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 6. Matte Gunmetal Footer Actions */}
      <footer className="px-4 py-3 border-t border-white/[0.08] bg-[#181B20] shrink-0">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onCenterNode(node)}
            className="flex items-center justify-center gap-1.5 min-h-[38px] py-2 px-2 rounded-lg bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[11.5px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap"
            title="Center the map camera on this node"
          >
            <LocateFixed className="w-3.5 h-3.5 text-[#949BA8] shrink-0" />
            <span>{CANONICAL_NIHILTHEISM_LEXICON.centerNode}</span>
          </button>

          <button
            type="button"
            onClick={() => onFilterConnected(node)}
            className="flex items-center justify-center gap-1.5 min-h-[38px] py-2 px-2 rounded-lg bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[11.5px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap"
            title="Filter the map to highlight direct neighbors"
          >
            <Filter className="w-3.5 h-3.5 text-[#949BA8] shrink-0" />
            <span>Show Neighbors</span>
          </button>

          <button
            type="button"
            onClick={handleIsolateClick}
            className="flex items-center justify-center gap-1.5 min-h-[38px] py-2 px-2 rounded-lg bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.16] text-[11.5px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap"
            title={
              isClusterHub && onToggleClusterExpansion && !onIsolateBranch
                ? isClusterExpanded
                  ? 'Collapse this thematic branch'
                  : 'Expand this thematic branch'
                : 'Isolate this branch on the map'
            }
          >
            <GitBranch className="w-3.5 h-3.5 text-[#E6E8EC] shrink-0" />
            <span>
              {isClusterHub && onToggleClusterExpansion && !onIsolateBranch
                ? isClusterExpanded
                  ? 'Collapse Branch'
                  : 'Isolate Branch'
                : 'Isolate Branch'}
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
};

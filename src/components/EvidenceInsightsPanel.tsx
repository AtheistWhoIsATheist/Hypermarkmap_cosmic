/**
 * Unified Sources, Synthesis, Warrants & Proposed Revisions Panel
 * (src/components/EvidenceInsightsPanel.tsx)
 *
 * Preserves all verified Evidence panel capabilities:
 * 1. Non-destructive Empty Markdown Heading Stub filter (`isEmptyHeadingStub`) with live
 *    hidden counter and 1-click toggle (`Hide Empty Headings`, enabled by default).
 * 2. Clean separation between substantive Philosophical Relations (`Relations (N)`) and
 *    Markdown Outline Structure (`Outline (M)`) with plain-English Title Case badges.
 * 3. Actionable Source cards (Edge, Quote, and Full-Text Span Hit cards) with click-to-inspect
 *    Verified Source Passage plus dedicated `Focus` and `Ask Companion` footer actions.
 * 4. Plain-English philosophical tabs & LoD-safe hydrated endpoint titles across all 4 tabs:
 *    - Sources & Passages (`inspect`)
 *    - Synthesis & Connections (`insights`)
 *    - Warrants & Defeaters (`audit`)
 *    - Proposed Revisions (`governance`)
 */

import React, { useEffect, useMemo, useState } from 'react';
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
  Compass,
  Crosshair,
  MessageSquare,
  Eye,
  EyeOff,
  ChevronRight,
} from 'lucide-react';
import type {
  KgAuditReport,
  KgDiscourseEdgeRecord,
  KgEdgeRecord,
  KgNodeRecord,
  KgQuoteRecord,
  KgSearchSpanHit,
  KgSpanContextResponse,
  KgStructuralInsights,
} from '../../shared/kgTypes';
import {
  fetchKgAudit,
  fetchKgSpanContext,
  KG_NODE_TYPE_PALETTE,
  rebuildKgDerivedGraph,
  searchKgSpansApi,
} from '../services/kgApi';
import {
  auditTextWithFirewall,
  createArchRecordApi,
  createResearchSessionApi,
  expandSessionScopeApi,
  fetchPhilovoidOverview,
  proposeDoctrineMutationApi,
  recordArchCounterexampleApi,
  reviewDoctrineMutationApi,
  stepResearchSessionApi,
} from '../services/philovoidApi';
import type {
  InferenceFirewallAuditResult,
  PhilovoidIntelligenceOverview,
} from '../../shared/philovoidTypes';
import {
  CANONICAL_NIHILTHEISM_LEXICON,
  detectNihiltheismModalityTags,
  formatAuthorityLayer,
  formatNodeRole,
  formatRelationLabel as formatScholarlyRelation,
  sanitizePhilosophicalProse,
  SCHOLARLY_TOOLTIPS,
  useResolvedNodeTitles,
} from '../utils/scholarlyLabels';
import { useDrawerSlideGesture } from '../utils/gestureController';

export type RightPanelTab = 'inspect' | 'insights' | 'audit' | 'governance';
export type InsightsSubTab = 'brokers' | 'communities' | 'gaps' | 'bias';
export type GovernanceSubTab = 'aporias' | 'witnesses' | 'mutations' | 'sessions';
export type EvidenceLinkCategory = 'relations' | 'outline';

export interface AskCompanionPayload {
  targetNodeId?: string | null;
  targetTitle: string;
  parentNodeTitle?: string | null;
  relationshipLabel: string;
  spanText?: string | null;
  sourceFilename?: string | null;
  charStart?: number | null;
  charEnd?: number | null;
  prompt: string;
}

export interface EvidenceStubCandidate {
  label?: string | null;
  text?: string | null;
  spanText?: string | null;
  subtitle?: string | null;
}

const GENERIC_STRUCTURAL_HEADERS = new Set<string>([
  'overview',
  'summary',
  'notes',
  'note',
  'introduction',
  'intro',
  'conclusion',
  'conclusions',
  'references',
  'reference',
  'key points',
  'key point',
  'questions',
  'open questions',
  'background',
  'context',
  'details',
  'outline',
  'contents',
  'table of contents',
  'further reading',
  'see also',
  'sources',
  'metadata',
  'appendix',
  'next steps',
  'discussion',
  'implications',
  'themes',
  'sections',
  'points',
  'quotes',
  'quotations',
  'citations',
  'links',
  'related',
  'related notes',
  'structure',
  'claims',
  'arguments',
  'objections',
  'synthesis',
  'analysis',
  'critique',
  'tensions',
  'convergences',
  'divergences',
  'definitions',
  'terminology',
  'glossary',
]);

const OUTLINE_RELATION_TYPES = new Set<string>([
  'DEVELOPS',
  'CONTAINS',
  'CHILD_OF',
  'PART_OF',
  'HAS_CHILD',
  'PARENT_OF',
  'SUBHEADING_OF',
  'SECTION_OF',
  'NESTED_IN',
  'OUTLINE_BRANCH',
]);

const CONTRADICT_DEFEATER_TYPES = new Set<string>([
  'CONTRADICTS',
  'CRITIQUES',
  'UNDERMINES',
  'INVERTS',
  'NEGATES',
  'DEFEATS',
  'REFUTES',
]);

const TENSION_REFINES_TYPES = new Set<string>([
  'INCOMMENSURABLE_WITH',
  'RECASTS',
  'RESONATES_WITH',
  'ANTICIPATES',
  'INFLUENCED_BY',
  'TENSION',
  'REFINES',
  'PARALLELS',
  'STRUCTURAL_ANALOGY',
  'APOPHATIC_PRESSURE',
]);

function stripMarkdownSyntax(raw: string): string {
  return raw
    .replace(/^[\s#>*\-•]+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeForComparison(raw: string): string {
  return stripMarkdownSyntax(raw)
    .toLowerCase()
    .replace(/^(?:part|chapter|section|stage|topic)?\s*(?:[ivxlcdm]+|\d+(?:\.\d+)*)[.):\-\s]+/i, '')
    .replace(/[:;.,!?'"()[\]{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pure non-destructive predicate identifying empty Markdown heading stubs.
 * Never mutates or deletes any underlying SQLite/graph records.
 */
export function isEmptyHeadingStub(item: EvidenceStubCandidate): boolean {
  const rawLabel = (item.label || '').trim();
  const rawSpan = (item.spanText ?? item.text ?? '').trim();
  const rawSubtitle = (item.subtitle || '').trim();

  const cleanLabel = stripMarkdownSyntax(rawLabel);
  const cleanSpan = stripMarkdownSyntax(rawSpan);
  const cleanSubtitle = stripMarkdownSyntax(rawSubtitle);

  if (cleanLabel.length > 0 && cleanLabel.length < 60 && cleanLabel.endsWith(':')) {
    if (
      !cleanSpan ||
      (cleanSpan.length < 60 && cleanSpan.endsWith(':')) ||
      normalizeForComparison(cleanSpan) === normalizeForComparison(cleanLabel)
    ) {
      return true;
    }
  }
  if (cleanSpan.length > 0 && cleanSpan.length < 60 && cleanSpan.endsWith(':')) {
    return true;
  }

  const primaryText = cleanSpan || cleanLabel;
  const normalizedHeader = normalizeForComparison(primaryText);
  const normalizedLabel = normalizeForComparison(cleanLabel);

  if (primaryText.length > 0 && primaryText.length < 35 && GENERIC_STRUCTURAL_HEADERS.has(normalizedHeader)) {
    return true;
  }
  if (
    cleanLabel.length > 0 &&
    cleanLabel.length < 35 &&
    GENERIC_STRUCTURAL_HEADERS.has(normalizedLabel) &&
    (!cleanSpan || cleanSpan.length < 35)
  ) {
    return true;
  }

  if (cleanLabel.length > 0 && cleanLabel.length < 60 && cleanSpan.length > 0) {
    const normSpan = normalizeForComparison(cleanSpan);
    if (normSpan.length === 0) return true;
    if (normSpan === normalizedLabel) return true;
    if (
      normalizedLabel.length > 0 &&
      normSpan.startsWith(normalizedLabel) &&
      normSpan.length - normalizedLabel.length < 12
    ) {
      return true;
    }
  }

  if (
    !cleanSpan &&
    cleanLabel.length > 0 &&
    cleanLabel.length < 35 &&
    (!cleanSubtitle || normalizeForComparison(cleanSubtitle) === normalizedLabel) &&
    GENERIC_STRUCTURAL_HEADERS.has(normalizedLabel)
  ) {
    return true;
  }

  return false;
}

/**
 * Classifies an edge type into substantive Philosophical Relations vs. Markdown Outline Structure.
 */
export function classifyEvidenceRelation(edgeType: string): EvidenceLinkCategory {
  const upper = String(edgeType || '').trim().toUpperCase();
  if (OUTLINE_RELATION_TYPES.has(upper)) {
    return 'outline';
  }
  return 'relations';
}

/**
 * Converts raw enum edge types into readable plain-English Title Case labels.
 */
export function formatRelationLabel(edgeType: string): string {
  return formatScholarlyRelation(edgeType);
}

export type RelationTone = 'outline' | 'tension' | 'contradict' | 'support';

export function getRelationTone(edgeType: string): RelationTone {
  const upper = String(edgeType || '').trim().toUpperCase();
  if (OUTLINE_RELATION_TYPES.has(upper)) return 'outline';
  if (CONTRADICT_DEFEATER_TYPES.has(upper)) return 'contradict';
  if (TENSION_REFINES_TYPES.has(upper)) return 'tension';
  return 'support';
}

const RELATION_TONE_CLASSES: Record<RelationTone, string> = {
  outline: 'bg-[#22262E] text-[#949BA8] border border-white/[0.08]',
  tension: 'bg-[#2a241b] text-[#c89b54] border border-[rgba(200,155,84,0.32)]',
  contradict: 'bg-[#2c1f22] text-[#b85c5c] border border-[rgba(184,92,92,0.34)]',
  support: 'bg-[#1f2933] text-[#7e97b0] border border-[rgba(126,151,176,0.32)]',
};

/**
 * Builds a structured, source-anchored starter prompt for the Ω Philosophical Companion.
 */
export function buildCompanionPromptFromEvidence(input: {
  targetTitle: string;
  parentNodeTitle?: string | null;
  relationshipLabel: string;
  spanText?: string | null;
  sourceFilename?: string | null;
  charStart?: number | null;
  charEnd?: number | null;
}): string {
  const lines: string[] = [];
  lines.push(`Target Note: ${input.targetTitle}`);
  if (input.parentNodeTitle) {
    lines.push(`Relation to "${input.parentNodeTitle}": ${input.relationshipLabel}`);
  } else {
    lines.push(`Relationship: ${input.relationshipLabel}`);
  }

  const metaParts: string[] = [];
  if (input.sourceFilename) metaParts.push(`Source: ${input.sourceFilename}`);
  if (
    typeof input.charStart === 'number' &&
    typeof input.charEnd === 'number' &&
    input.charEnd > input.charStart
  ) {
    metaParts.push(`Offsets: ${input.charStart}–${input.charEnd}`);
  }
  if (metaParts.length > 0) {
    lines.push(metaParts.join(' · '));
  }

  const cleanSpan = sanitizePhilosophicalProse(input.spanText || '');
  if (cleanSpan) {
    lines.push('');
    lines.push(`Primary Testimony:\n"${cleanSpan.slice(0, 900)}"`);
  }

  lines.push('');
  lines.push(
    'Examine this testimony, clarify key distinctions, and identify apophatic anchors, resonances, or counter-witnesses relative to the current node.'
  );
  return lines.join('\n');
}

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
  onAskCompanion?: (payload: AskCompanionPayload) => void;
  onAfterRebuild: () => void;
  /** Embedded Philosophical Companion rendered cleanly inside the right sidebar */
  companionSlot?: React.ReactNode;
}

const STATUS_STYLE_MAP: Record<string, { label: string; cls: string }> = {
  textual: { label: CANONICAL_NIHILTHEISM_LEXICON.attested, cls: 'text-[#6d9b85]' },
  inferential: { label: 'Philosophical Inference', cls: 'text-[#7e97b0]' },
  editorial: { label: 'Editorial Note', cls: 'text-[#b59a72]' },
  disputed: { label: 'Active Tension', cls: 'text-[#c89b54]' },
};

const TAB_SUBTITLES: Record<RightPanelTab, string> = {
  inspect: CANONICAL_NIHILTHEISM_LEXICON.testimoniesSubtitle,
  insights: SCHOLARLY_TOOLTIPS.tabSynthesis,
  audit: SCHOLARLY_TOOLTIPS.tabWarrants,
  governance: SCHOLARLY_TOOLTIPS.tabRevisions,
};

interface ActiveSpanOverride {
  sourceId: string;
  start: number;
  end: number;
  key: string;
}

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
  onAskCompanion,
  onAfterRebuild,
  companionSlot,
}) => {
  const [insightsSubTab, setInsightsSubTab] = useState<InsightsSubTab>('brokers');
  const [spanContext, setSpanContext] = useState<KgSpanContextResponse | null>(null);
  const [spanLoading, setSpanLoading] = useState(false);
  const [spanError, setSpanError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [edgeTechOpen, setEdgeTechOpen] = useState(false);
  const [nodeTechOpen, setNodeTechOpen] = useState(false);
  const [spanCoordsOpen, setSpanCoordsOpen] = useState(false);

  const { dragOffsetPx, isDragging, touchHandlers } = useDrawerSlideGesture({
    direction: 'right',
    enabled: isOpen,
    onDismiss: onClose,
  });

  // Non-destructive presentation-layer filtering & tab state
  const [hideEmptyHeadings, setHideEmptyHeadings] = useState<boolean>(true);
  const [manualEvidenceTab, setManualEvidenceTab] = useState<EvidenceLinkCategory | null>(null);
  const [selectedSpanOverride, setSelectedSpanOverride] = useState<ActiveSpanOverride | null>(null);
  const [askingCardKey, setAskingCardKey] = useState<string | null>(null);

  // Full-text span search state inside Sources & Passages
  const [spanSearchQuery, setSpanSearchQuery] = useState('');
  const [spanSearchHits, setSpanSearchHits] = useState<KgSearchSpanHit[]>([]);
  const [spanSearchLoading, setSpanSearchLoading] = useState(false);

  // Warrants & Defeaters report state
  const [auditReport, setAuditReport] = useState<KgAuditReport | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [rebuildNotice, setRebuildNotice] = useState<string | null>(null);

  // Proposed Revisions state
  const [govSubTab, setGovSubTab] = useState<GovernanceSubTab>('mutations');
  const [govOverview, setGovOverview] = useState<PhilovoidIntelligenceOverview | null>(null);
  const [govLoading, setGovLoading] = useState(false);
  const [govNotice, setGovNotice] = useState<string | null>(null);
  const [firewallDraft, setFirewallDraft] = useState('');
  const [firewallResult, setFirewallResult] = useState<InferenceFirewallAuditResult | null>(null);
  const [mutationScope, setMutationScope] = useState('');
  const [mutationChange, setMutationChange] = useState('');
  const [mutationRationale, setMutationRationale] = useState('');
  const [authorizerName, setAuthorizerName] = useState('Primary Author');
  const [newSessionTopic, setNewSessionTopic] = useState('');
  const [newArchClaim, setNewArchClaim] = useState('');
  const [newArchFalsifier, setNewArchFalsifier] = useState('');

  useEffect(() => {
    setManualEvidenceTab(null);
    setSelectedSpanOverride(null);
    setEdgeTechOpen(false);
    setNodeTechOpen(false);
  }, [selectedKgNode?.id, selectedKgEdge?.id]);

  // Index quotes by node_id and quote_id for O(1) stub checking and instant card snippets
  const quoteIndex = useMemo(() => {
    const byId = new Map<string, KgQuoteRecord>();
    const byNodeId = new Map<string, KgQuoteRecord[]>();
    for (const q of allKgQuotes) {
      byId.set(q.id, q);
      if (q.node_id) {
        const list = byNodeId.get(q.node_id) || [];
        list.push(q);
        byNodeId.set(q.node_id, list);
      }
    }
    return { byId, byNodeId };
  }, [allKgQuotes]);

  // Collect all endpoint IDs needed for 3-tier LoD-safe title hydration
  const endpointIdsToResolve = useMemo(() => {
    const ids: string[] = [];
    if (selectedKgEdge) {
      ids.push(selectedKgEdge.from, selectedKgEdge.to);
    }
    if (selectedDiscourseEdge) {
      ids.push(selectedDiscourseEdge.from, selectedDiscourseEdge.to);
    }
    if (selectedKgNode) {
      for (const edge of allKgEdges) {
        if (edge.from === selectedKgNode.id) ids.push(edge.to);
        else if (edge.to === selectedKgNode.id) ids.push(edge.from);
      }
    }
    return ids;
  }, [selectedKgEdge, selectedDiscourseEdge, selectedKgNode, allKgEdges]);

  const resolvedEndpointTitles = useResolvedNodeTitles(
    endpointIdsToResolve,
    allKgNodes,
    'sqlite'
  );

  // Fetch 400-char verbatim span context whenever selected item changes
  useEffect(() => {
    if (!isOpen || activeTab !== 'inspect') return;

    let sourceId: string | null = null;
    let start = 0;
    let end = 0;

    if (selectedSpanOverride) {
      sourceId = selectedSpanOverride.sourceId;
      start = selectedSpanOverride.start;
      end = selectedSpanOverride.end;
    } else if (selectedKgEdge && selectedKgEdge.evidence.length > 0) {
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
          setSpanError(err?.message || 'Unable to load source passage');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSpanLoading(false);
      });

    return () => controller.abort();
  }, [isOpen, activeTab, selectedKgNode, selectedKgEdge, selectedDiscourseEdge, selectedSpanOverride]);

  // Fetch Warrants & Defeaters overview when Warrants tab opens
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

  // Fetch Proposed Revisions state when Revisions tab opens
  const refreshGovernance = async (signal?: AbortSignal) => {
    setGovLoading(true);
    try {
      const data = await fetchPhilovoidOverview(signal);
      if (!signal?.aborted) setGovOverview(data);
    } catch (err: any) {
      if (!signal?.aborted && err?.name !== 'AbortError') {
        setGovNotice(err?.message || 'Unable to load proposed revisions.');
      }
    } finally {
      if (!signal?.aborted) setGovLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || activeTab !== 'governance') return;
    const controller = new AbortController();
    void refreshGovernance(controller.signal);
    return () => controller.abort();
  }, [isOpen, activeTab]);

  // Enrich, classify, and non-destructively filter incident philosophical edges for the selected node
  const evidencePartition = useMemo(() => {
    if (!selectedKgNode) {
      return {
        visibleRelations: [] as Array<{
          edge: KgEdgeRecord;
          otherId: string;
          otherNode: KgNodeRecord | undefined;
          otherLabel: string;
          otherRole: string;
          direction: 'outgoing' | 'incoming';
          category: EvidenceLinkCategory;
          relationLabel: string;
          tone: RelationTone;
          previewQuote: KgQuoteRecord | null;
          isStub: boolean;
        }>,
        visibleOutline: [] as Array<{
          edge: KgEdgeRecord;
          otherId: string;
          otherNode: KgNodeRecord | undefined;
          otherLabel: string;
          otherRole: string;
          direction: 'outgoing' | 'incoming';
          category: EvidenceLinkCategory;
          relationLabel: string;
          tone: RelationTone;
          previewQuote: KgQuoteRecord | null;
          isStub: boolean;
        }>,
        hiddenEdgeCount: 0,
        totalEdgeCount: 0,
      };
    }

    const rawIncident = allKgEdges.filter(
      (e) => e.from === selectedKgNode.id || e.to === selectedKgNode.id
    );

    const enriched = rawIncident.map((edge) => {
      const direction: 'outgoing' | 'incoming' = edge.from === selectedKgNode.id ? 'outgoing' : 'incoming';
      const otherId = direction === 'outgoing' ? edge.to : edge.from;
      const otherNode = allKgNodes.get(otherId);
      const resolved = resolvedEndpointTitles.get(otherId);
      const otherLabel = resolved?.title || otherNode?.label || 'External Reference';
      const otherRole = resolved?.role || formatNodeRole(otherNode?.type);
      const category = classifyEvidenceRelation(edge.type);
      const relationLabel = formatRelationLabel(edge.type);
      const tone = getRelationTone(edge.type);

      const evQuoteId = edge.evidence[0]?.quote_id || null;
      const previewQuote =
        (evQuoteId ? quoteIndex.byId.get(evQuoteId) : undefined) ||
        quoteIndex.byNodeId.get(otherId)?.[0] ||
        null;

      const isStub = isEmptyHeadingStub({
        label: otherLabel,
        spanText: previewQuote?.text || null,
        subtitle: otherNode?.subtitle || null,
      });

      return {
        edge,
        otherId,
        otherNode,
        otherLabel,
        otherRole,
        direction,
        category,
        relationLabel,
        tone,
        previewQuote,
        isStub,
      };
    });

    let hiddenEdgeCount = 0;
    const visibleRelations: typeof enriched = [];
    const visibleOutline: typeof enriched = [];

    for (const item of enriched) {
      if (item.isStub) {
        hiddenEdgeCount += 1;
        if (hideEmptyHeadings) continue;
      }
      if (item.category === 'relations') {
        visibleRelations.push(item);
      } else {
        visibleOutline.push(item);
      }
    }

    return {
      visibleRelations: visibleRelations.slice(0, 48),
      visibleOutline: visibleOutline.slice(0, 48),
      hiddenEdgeCount,
      totalEdgeCount: enriched.length,
    };
  }, [selectedKgNode, allKgEdges, allKgNodes, resolvedEndpointTitles, quoteIndex, hideEmptyHeadings]);

  // Attached verified quotes for selected node (with non-destructive stub filter)
  const quotePartition = useMemo(() => {
    if (!selectedKgNode) {
      return { visibleQuotes: [] as KgQuoteRecord[], hiddenQuoteCount: 0 };
    }
    const rawQuotes = allKgQuotes.filter((q) => {
      if (q.node_id === selectedKgNode.id) return true;
      const metaAuthor = (allKgNodes.get(q.id)?.metadata as Record<string, unknown> | undefined)?.author_id;
      return metaAuthor === selectedKgNode.id;
    });

    let hiddenQuoteCount = 0;
    const visibleQuotes: KgQuoteRecord[] = [];
    for (const q of rawQuotes) {
      const headingLeaf = q.heading_path[q.heading_path.length - 1] || selectedKgNode.label;
      const stub = isEmptyHeadingStub({ label: headingLeaf, spanText: q.text });
      if (stub) {
        hiddenQuoteCount += 1;
        if (hideEmptyHeadings) continue;
      }
      visibleQuotes.push(q);
    }

    return { visibleQuotes: visibleQuotes.slice(0, 16), hiddenQuoteCount };
  }, [selectedKgNode, allKgQuotes, allKgNodes, hideEmptyHeadings]);

  // Full-text search hits honoring active hideEmptyHeadings filter
  const searchPartition = useMemo(() => {
    let hiddenSearchCount = 0;
    const visibleHits: KgSearchSpanHit[] = [];
    for (const hit of spanSearchHits) {
      const leaf = hit.heading_path[hit.heading_path.length - 1] || '';
      const stub = isEmptyHeadingStub({ label: leaf, spanText: hit.text });
      if (stub) {
        hiddenSearchCount += 1;
        if (hideEmptyHeadings) continue;
      }
      visibleHits.push(hit);
    }
    return { visibleHits, hiddenSearchCount };
  }, [spanSearchHits, hideEmptyHeadings]);

  const totalStubCount =
    evidencePartition.hiddenEdgeCount +
    quotePartition.hiddenQuoteCount +
    searchPartition.hiddenSearchCount;

  const activeEvidenceTab: EvidenceLinkCategory =
    manualEvidenceTab ?? (evidencePartition.visibleRelations.length > 0 ? 'relations' : 'outline');

  const activeEdgeItems =
    activeEvidenceTab === 'relations'
      ? evidencePartition.visibleRelations
      : evidencePartition.visibleOutline;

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
      const res = await searchKgSpansApi(trimmed, 24);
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
        `Rebuilt ${res.rebuilt_sources} source(s): ${res.total_nodes.toLocaleString()} notes, ${res.total_edges.toLocaleString()} philosophical claims, ${res.total_quotes.toLocaleString()} verified quotes.`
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

  const triggerAskCompanionForEdge = async (
    cardKey: string,
    edge: KgEdgeRecord,
    targetId: string,
    targetLabel: string,
    relationLabel: string,
    previewQuote: KgQuoteRecord | null
  ) => {
    if (!onAskCompanion) return;
    setAskingCardKey(cardKey);
    try {
      const ev = edge.evidence[0];
      let spanText = previewQuote?.text || allKgNodes.get(targetId)?.subtitle || '';
      let filename: string | null = null;
      let start: number | null = ev?.start ?? previewQuote?.start ?? null;
      let end: number | null = ev?.end ?? previewQuote?.end ?? null;

      if (ev && ev.source_id && ev.end > ev.start) {
        try {
          const ctx = await fetchKgSpanContext(ev.source_id, ev.start, ev.end);
          spanText = ctx.exact_text || spanText;
          filename = ctx.filename || null;
          start = ctx.start;
          end = ctx.end;
        } catch {
          // Proceed gracefully with available quote/node text
        }
      }

      const prompt = buildCompanionPromptFromEvidence({
        targetTitle: targetLabel,
        parentNodeTitle: selectedKgNode?.label || null,
        relationshipLabel: relationLabel,
        spanText,
        sourceFilename: filename,
        charStart: start,
        charEnd: end,
      });

      onAskCompanion({
        targetNodeId: targetId,
        targetTitle: targetLabel,
        parentNodeTitle: selectedKgNode?.label || null,
        relationshipLabel: relationLabel,
        spanText,
        sourceFilename: filename,
        charStart: start,
        charEnd: end,
        prompt,
      });
    } finally {
      setAskingCardKey(null);
    }
  };

  const triggerAskCompanionForSpan = (input: {
    targetNodeId?: string | null;
    targetTitle: string;
    relationshipLabel: string;
    spanText: string;
    sourceFilename?: string | null;
    charStart?: number | null;
    charEnd?: number | null;
  }) => {
    if (!onAskCompanion) return;
    const prompt = buildCompanionPromptFromEvidence({
      targetTitle: input.targetTitle,
      parentNodeTitle: selectedKgNode?.label || null,
      relationshipLabel: input.relationshipLabel,
      spanText: input.spanText,
      sourceFilename: input.sourceFilename,
      charStart: input.charStart,
      charEnd: input.charEnd,
    });

    onAskCompanion({
      targetNodeId: input.targetNodeId,
      targetTitle: input.targetTitle,
      parentNodeTitle: selectedKgNode?.label || null,
      relationshipLabel: input.relationshipLabel,
      spanText: input.spanText,
      sourceFilename: input.sourceFilename,
      charStart: input.charStart,
      charEnd: input.charEnd,
      prompt,
    });
  };

  const selectedEdgeFromTitle = selectedKgEdge
    ? resolvedEndpointTitles.get(selectedKgEdge.from)?.title || 'External Reference'
    : '';
  const selectedEdgeToTitle = selectedKgEdge
    ? resolvedEndpointTitles.get(selectedKgEdge.to)?.title || 'External Reference'
    : '';
  const selectedDiscourseFromTitle = selectedDiscourseEdge
    ? resolvedEndpointTitles.get(selectedDiscourseEdge.from)?.title || 'External Reference'
    : '';
  const selectedDiscourseToTitle = selectedDiscourseEdge
    ? resolvedEndpointTitles.get(selectedDiscourseEdge.to)?.title || 'External Reference'
    : '';

  const activeModalityTags = detectNihiltheismModalityTags({
    title: selectedKgNode?.label || selectedEdgeToTitle || selectedEdgeFromTitle,
    part: selectedKgNode?.part_label,
    stage: selectedKgNode?.thematic_cross_cut,
    tradition: selectedKgNode?.tradition_label,
    text: spanContext?.exact_text || selectedKgNode?.subtitle || selectedKgEdge?.warrant,
  });

  return (
    <aside
      aria-label="Testimonies, Emergent Logos, Apophatic Anchors, and Densification"
      {...touchHandlers}
      className="fixed top-0 right-0 z-50 h-full w-full max-w-[464px] border-l border-white/[0.08] text-[#E6E8EC] flex flex-col shadow-[-16px_0_42px_rgba(8,10,14,0.62)]"
      style={{
        backgroundColor: 'rgba(24, 27, 32, 0.94)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        transform: dragOffsetPx > 0 ? `translate3d(${dragOffsetPx}px, 0, 0)` : undefined,
        transition: isDragging ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Two-Row Mobile-Safe Header (Row 1: Title + Close, Row 2: Horizontally Scrollable Tabs) */}
      <div className="border-b border-white/[0.08] bg-[#181B20] shrink-0">
        {/* Row 1: Compact Drawer Title + Accessible 44x44 Close Button */}
        <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-2">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="w-1.5 h-5 rounded-full bg-[#c89b54]/70 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-serif text-[15px] font-semibold tracking-wide text-[#E6E8EC] leading-tight truncate">
                Nihiltheism Inquiry
              </h2>
              <p className="text-[11px] text-[#949BA8] leading-snug truncate">
                {TAB_SUBTITLES[activeTab]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close inquiry sidebar"
            className="w-10 h-10 -mr-1.5 rounded-xl flex items-center justify-center text-[#949BA8] hover:text-[#E6E8EC] hover:bg-[#22262E] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#949BA8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Row 2: Clean, Evenly Spaced, Horizontally Scrollable Non-Clipping Tab Strip */}
        <div
          role="tablist"
          aria-label="Inquiry sections"
          data-horizontal-scroll="true"
          className="ios-tab-strip flex items-center gap-1 overflow-x-auto px-3.5 pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inspect'}
            title={CANONICAL_NIHILTHEISM_LEXICON.testimoniesSubtitle}
            onClick={() => onTabChange('inspect')}
            className={`min-h-[36px] px-2.5 py-1.5 text-[11.5px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#949BA8] ${
              activeTab === 'inspect'
                ? 'bg-[#22262E] text-[#E6E8EC] border border-white/[0.16]'
                : 'text-[#949BA8] hover:text-[#E6E8EC] hover:bg-[#22262E]/50 border border-transparent'
            }`}
          >
            {CANONICAL_NIHILTHEISM_LEXICON.tabTestimonies}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'insights'}
            title={SCHOLARLY_TOOLTIPS.tabSynthesis}
            onClick={() => onTabChange('insights')}
            className={`min-h-[36px] px-2.5 py-1.5 text-[11.5px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#949BA8] ${
              activeTab === 'insights'
                ? 'bg-[#22262E] text-[#E6E8EC] border border-white/[0.16]'
                : 'text-[#949BA8] hover:text-[#E6E8EC] hover:bg-[#22262E]/50 border border-transparent'
            }`}
          >
            {CANONICAL_NIHILTHEISM_LEXICON.tabEmergentLogos}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'audit'}
            title={SCHOLARLY_TOOLTIPS.tabWarrants}
            onClick={() => onTabChange('audit')}
            className={`min-h-[36px] px-2.5 py-1.5 text-[11.5px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#949BA8] ${
              activeTab === 'audit'
                ? 'bg-[#22262E] text-[#E6E8EC] border border-white/[0.16]'
                : 'text-[#949BA8] hover:text-[#E6E8EC] hover:bg-[#22262E]/50 border border-transparent'
            }`}
          >
            {CANONICAL_NIHILTHEISM_LEXICON.tabApophaticAnchors}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'governance'}
            title={SCHOLARLY_TOOLTIPS.tabRevisions}
            onClick={() => onTabChange('governance')}
            className={`min-h-[36px] px-2.5 py-1.5 text-[11.5px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c89b54] ${
              activeTab === 'governance'
                ? 'bg-[#22262E] text-[#E6E8EC] border border-[rgba(200,155,84,0.42)]'
                : 'text-[#949BA8] hover:text-[#E6E8EC] hover:bg-[#22262E]/50 border border-transparent'
            }`}
          >
            {CANONICAL_NIHILTHEISM_LEXICON.tabDensification}
          </button>
        </div>
      </div>

      {/* Testimonies Filter Strip: Conceal Unresolved Nodes Toggle */}
      {activeTab === 'inspect' && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.08] bg-[#111317]/80 text-xs shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={hideEmptyHeadings}
            onClick={() => setHideEmptyHeadings((prev) => !prev)}
            className="inline-flex items-center gap-2.5 min-h-[34px] text-[#E6E8EC] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#949BA8] rounded px-1 py-0.5"
          >
            <span
              className={`inline-flex items-center justify-center w-7 h-4 rounded-full transition-colors border ${
                hideEmptyHeadings
                  ? 'bg-[#22262E] border-white/[0.24]'
                  : 'bg-[#181B20] border-white/[0.10]'
              }`}
            >
              <span
                className={`block w-2.5 h-2.5 rounded-full transition-transform ${
                  hideEmptyHeadings
                    ? 'translate-x-1.5 bg-[#E6E8EC]'
                    : '-translate-x-1.5 bg-[#949BA8]'
                }`}
              />
            </span>
            <span className="font-medium tracking-wide">
              {CANONICAL_NIHILTHEISM_LEXICON.concealUnresolved}
            </span>
          </button>

          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[11px] text-[#949BA8] whitespace-nowrap shrink-0">
            {hideEmptyHeadings ? (
              <EyeOff className="w-3 h-3 text-[#949BA8]" />
            ) : (
              <Eye className="w-3 h-3 text-[#E6E8EC]" />
            )}
            <span>
              {totalStubCount > 0
                ? hideEmptyHeadings
                  ? `${totalStubCount} Unattested concealed`
                  : `${totalStubCount} Unattested shown`
                : '0 Unattested'}
            </span>
          </span>
        </div>
      )}

      {/* Scrollable Panel Body (iOS Momentum Scroll Safe, Generous 20px Card Separation) */}
      <div className="ios-scroll flex-1 overflow-y-auto px-4 py-5 space-y-5 bg-[#111317]/60">
        {/* ================================================================ */}
        {/* TAB 1: SOURCES & PASSAGES                                        */}
        {/* ================================================================ */}
        {activeTab === 'inspect' && (
          <>
            {!selectedKgEdge && !selectedDiscourseEdge && !selectedKgNode && (
              <div className="py-10 text-center space-y-2 border border-[rgba(180,192,208,0.14)] rounded-lg p-6 bg-[#1b2029]">
                <BookOpen className="w-6 h-6 text-[#7e97b0] mx-auto" />
                <p className="text-sm font-medium text-[#e6ecf5]">Select any note or link on the map</p>
                <p className="text-xs text-[#9aa6b8] leading-relaxed">
                  Every philosophical link opens directly to its verified source passage, surrounding context, and supporting rationale.
                </p>
              </div>
            )}

            {/* Selected Exploratory Co-Occurrence Link */}
            {selectedDiscourseEdge && (
              <section className="space-y-3 border border-[rgba(180,192,208,0.14)] rounded-lg p-4 bg-[#1b2029]">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#242b37] border border-[rgba(180,192,208,0.2)] text-[11px] font-medium text-[#b59a72]">
                    Exploratory Co-Occurrence
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[#9aa6b8]">
                    {selectedDiscourseEdge.weight} shared passages
                  </span>
                </div>
                <div className="text-[14px] font-serif font-semibold text-[#e6ecf5] leading-snug">
                  <button
                    type="button"
                    onClick={() => onFocusNode(selectedDiscourseEdge.from)}
                    className="hover:underline cursor-pointer text-left"
                  >
                    {selectedDiscourseFromTitle}
                  </button>
                  <span className="text-[#6b778a] mx-2">↔</span>
                  <button
                    type="button"
                    onClick={() => onFocusNode(selectedDiscourseEdge.to)}
                    className="hover:underline cursor-pointer text-left"
                  >
                    {selectedDiscourseToTitle}
                  </button>
                </div>
                <p className="text-xs text-[#9aa6b8] leading-relaxed">
                  These notes appear near one another within {selectedDiscourseEdge.window_size} sequential passages. Proximity suggests a topic worth examining, not an asserted philosophical claim.
                </p>
              </section>
            )}

            {/* Selected Substantive Philosophical Link (Edge Inspector) */}
            {selectedKgEdge && (
              <section className="space-y-4 border border-white/[0.08] rounded-xl p-4 sm:p-5 bg-[#181B20]">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap ${
                      RELATION_TONE_CLASSES[getRelationTone(selectedKgEdge.type)]
                    }`}
                  >
                    {formatRelationLabel(selectedKgEdge.type)}
                  </span>
                  <span className={`text-[11px] font-medium ${STATUS_STYLE_MAP[selectedKgEdge.status]?.cls || 'text-[#949BA8]'}`}>
                    {STATUS_STYLE_MAP[selectedKgEdge.status]?.label || formatAuthorityLayer(selectedKgEdge.status)}
                  </span>
                </div>

                {/* Resolved Source Title -> Target Title */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onFocusNode(selectedKgEdge.from)}
                    className="text-left text-[16px] font-serif font-semibold text-[#E6E8EC] hover:underline cursor-pointer block leading-snug"
                  >
                    {selectedEdgeFromTitle}
                  </button>
                  <div className="text-[11px] text-[#949BA8] pl-2">
                    → {formatRelationLabel(selectedKgEdge.type)}
                  </div>
                  <button
                    type="button"
                    onClick={() => onFocusNode(selectedKgEdge.to)}
                    className="text-left text-[16px] font-serif font-semibold text-[#E6E8EC] hover:underline cursor-pointer block leading-snug"
                  >
                    {selectedEdgeToTitle}
                  </button>
                </div>

                {activeModalityTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeModalityTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded bg-[#22262E] border border-white/[0.08] text-[10.5px] font-medium text-[#949BA8]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {selectedKgEdge.warrant && (
                  <div className="pt-3 border-t border-white/[0.08] space-y-1.5">
                    <div className="text-[11px] font-medium text-[#b59a72]">Apophatic Anchor</div>
                    <p className="text-xs text-[#E6E8EC]/90 leading-relaxed">
                      {sanitizePhilosophicalProse(selectedKgEdge.warrant)}
                    </p>
                  </div>
                )}

                {selectedKgEdge.scope_note && (
                  <div className="pt-3 border-t border-white/[0.08] space-y-1.5">
                    <div className="text-[11px] font-medium text-[#c89b54]">
                      Comparative Scope Note
                    </div>
                    <p className="text-xs text-[#E6E8EC]/90 leading-relaxed">
                      {sanitizePhilosophicalProse(selectedKgEdge.scope_note)}
                    </p>
                  </div>
                )}

                {/* Direct Center Node & Engage Inquiry Actions */}
                <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onFocusNode(selectedKgEdge.to)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[11.5px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-[#949BA8]" />
                    <span>{CANONICAL_NIHILTHEISM_LEXICON.centerNode}</span>
                  </button>
                  {onAskCompanion && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerAskCompanionForSpan({
                          targetNodeId: selectedKgEdge.to,
                          targetTitle: selectedEdgeToTitle,
                          relationshipLabel: formatRelationLabel(selectedKgEdge.type),
                          spanText: spanContext?.exact_text || selectedKgEdge.warrant || '',
                          sourceFilename: spanContext?.filename || null,
                          charStart: spanContext?.start ?? selectedKgEdge.evidence[0]?.start ?? null,
                          charEnd: spanContext?.end ?? selectedKgEdge.evidence[0]?.end ?? null,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#22262E] hover:bg-[#2A2F3A] border border-[rgba(200,155,84,0.34)] text-[11.5px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#c89b54]" />
                      <span>{CANONICAL_NIHILTHEISM_LEXICON.engageInquiry}</span>
                    </button>
                  )}
                </div>

                {/* Collapsed Corpus Coordinates Accordion */}
                <div className="pt-2 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setEdgeTechOpen((v) => !v)}
                    aria-expanded={edgeTechOpen}
                    className="w-full flex items-center justify-between py-1 text-[11px] text-[#949BA8] hover:text-[#E6E8EC] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ChevronRight className={`w-3.5 h-3.5 transition-transform ${edgeTechOpen ? 'rotate-90' : ''}`} />
                      <span>{CANONICAL_NIHILTHEISM_LEXICON.corpusCoordinates}</span>
                    </span>
                    <span className="text-[10.5px] text-[#949BA8]">
                      {selectedKgEdge.layer === 'wiki_vault' ? 'Wiki Vault' : 'Journal314'}
                    </span>
                  </button>
                  {edgeTechOpen && (
                    <div className="mt-2 p-3 rounded-lg bg-[#111317] border border-white/[0.08] font-mono text-[10.5px] text-[#949BA8] space-y-1.5">
                      <div className="flex justify-between gap-2">
                        <span>Attestation Confidence</span>
                        <span className="text-[#E6E8EC] tabular-nums">{Math.round(selectedKgEdge.confidence * 100)}%</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>Schema</span>
                        <span className="text-[#E6E8EC]">v{selectedKgEdge.schema}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>Link ID</span>
                        <span className="truncate text-[#E6E8EC]">{selectedKgEdge.id}</span>
                      </div>
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => void handleCopyVerified(selectedKgEdge.id, 'edge-id')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[#E6E8EC] cursor-pointer"
                        >
                          {copiedKey === 'edge-id' ? <Check className="w-3 h-3 text-[#6d9b85]" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === 'edge-id' ? 'Copied' : 'Copy ID'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Selected Node Overview (De-Congested Header Card) */}
            {selectedKgNode && !selectedKgEdge && !selectedDiscourseEdge && (
              <section className="space-y-4 border border-white/[0.08] rounded-xl p-4 sm:p-5 bg-[#181B20]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#22262E] border border-white/[0.08] text-[11px] font-medium text-[#E6E8EC]">
                    <span>{KG_NODE_TYPE_PALETTE[selectedKgNode.type]?.shape}</span>
                    <span>{formatNodeRole(selectedKgNode.type)}</span>
                  </span>
                  <span className="text-[11px] text-[#949BA8] tabular-nums">
                    {selectedKgNode.degree} direct {selectedKgNode.degree === 1 ? 'link' : 'links'}
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="text-[19px] font-serif font-semibold text-[#E6E8EC] leading-snug">
                    {selectedKgNode.label}
                  </h2>
                  {selectedKgNode.subtitle && (
                    <p className="text-[13px] text-[#949BA8] leading-relaxed">
                      {sanitizePhilosophicalProse(selectedKgNode.subtitle)}
                    </p>
                  )}
                </div>

                {activeModalityTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeModalityTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded bg-[#22262E] border border-white/[0.08] text-[10.5px] font-medium text-[#949BA8]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {(selectedKgNode.part_label ||
                  selectedKgNode.tradition_label ||
                  selectedKgNode.chamber_label ||
                  selectedKgNode.thematic_cross_cut) && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#949BA8]">
                    {[
                      selectedKgNode.part_label,
                      selectedKgNode.tradition_label,
                      selectedKgNode.chamber_label,
                      selectedKgNode.thematic_cross_cut,
                    ]
                      .filter(Boolean)
                      .map((item, idx) => (
                        <React.Fragment key={idx}>
                          {idx > 0 && <span aria-hidden="true" className="text-[#949BA8]/50">·</span>}
                          <span>{item}</span>
                        </React.Fragment>
                      ))}
                  </div>
                )}

                {/* Direct Node Actions */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onFocusNode(selectedKgNode.id)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[11.5px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-[#949BA8]" />
                    <span>{CANONICAL_NIHILTHEISM_LEXICON.centerNode}</span>
                  </button>
                  {onAskCompanion && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerAskCompanionForSpan({
                          targetNodeId: selectedKgNode.id,
                          targetTitle: selectedKgNode.label,
                          relationshipLabel: formatNodeRole(selectedKgNode.type),
                          spanText: spanContext?.exact_text || selectedKgNode.subtitle || '',
                          sourceFilename: spanContext?.filename || null,
                          charStart: spanContext?.start ?? null,
                          charEnd: spanContext?.end ?? null,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#22262E] hover:bg-[#2A2F3A] border border-[rgba(200,155,84,0.34)] text-[11.5px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#c89b54]" />
                      <span>{CANONICAL_NIHILTHEISM_LEXICON.engageInquiry}</span>
                    </button>
                  )}
                </div>

                {/* Collapsed Corpus Coordinates Accordion for Selected Node */}
                <div className="pt-2.5 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setNodeTechOpen((v) => !v)}
                    aria-expanded={nodeTechOpen}
                    className="w-full flex items-center justify-between text-[11px] text-[#949BA8] hover:text-[#E6E8EC] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ChevronRight className={`w-3.5 h-3.5 transition-transform ${nodeTechOpen ? 'rotate-90' : ''}`} />
                      <span>{CANONICAL_NIHILTHEISM_LEXICON.corpusCoordinates}</span>
                    </span>
                  </button>

                  {nodeTechOpen && (
                    <div className="mt-2.5 p-3 rounded-lg bg-[#111317] border border-white/[0.08] font-mono text-[10.5px] text-[#949BA8] space-y-1.5">
                      <div className="flex justify-between gap-2">
                        <span>Direct Links</span>
                        <span className="text-[#E6E8EC] tabular-nums">{selectedKgNode.degree}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>Bridge Centrality</span>
                        <span className="text-[#E6E8EC] tabular-nums">{selectedKgNode.betweenness.toFixed(4)}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>Neighborhood Density</span>
                        <span className="text-[#E6E8EC] tabular-nums">{selectedKgNode.clustering.toFixed(3)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.08]">
                        <span className="truncate" title={selectedKgNode.id}>
                          ID: {selectedKgNode.id}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyVerified(selectedKgNode.id, 'node-id')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[#E6E8EC] cursor-pointer shrink-0"
                        >
                          {copiedKey === 'node-id' ? <Check className="w-3 h-3 text-[#6d9b85]" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === 'node-id' ? 'Copied' : 'Copy ID'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Primary Testimony Reading Card (Clean Sanitized Prose, Corpus Coordinates Collapsed by Default) */}
            {(spanLoading || spanContext || spanError) && (
              <section className="space-y-3.5 border border-white/[0.08] rounded-xl p-4 sm:p-5 bg-[#22262E]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#6d9b85]">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>{CANONICAL_NIHILTHEISM_LEXICON.primaryTestimony}</span>
                  </div>
                  {spanContext && (
                    <button
                      type="button"
                      onClick={() => handleCopyVerified(spanContext.exact_text, 'primary-span')}
                      className="px-2.5 py-1 text-[11px] rounded-md bg-[#181B20] hover:bg-[#111317] border border-white/[0.08] text-[#E6E8EC] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === 'primary-span' ? (
                        <>
                          <Check className="w-3 h-3 text-[#6d9b85]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Excerpt</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {spanLoading && (
                  <p className="text-xs text-[#949BA8]">Retrieving attested testimony from corpus…</p>
                )}
                {spanError && <p className="text-xs text-[#b85c5c]">{spanError}</p>}

                {spanContext && !spanLoading && (
                  <>
                    {spanContext.heading_path.length > 0 && (
                      <div className="text-[11.5px] text-[#949BA8] leading-snug">
                        {spanContext.heading_path.map((seg) => sanitizePhilosophicalProse(seg)).join(' › ')}
                      </div>
                    )}

                    <blockquote className="p-3.5 rounded-lg bg-[#111317] border border-white/[0.08] text-[13.5px] font-serif leading-relaxed whitespace-pre-wrap break-words text-[#949BA8]">
                      {spanContext.context_before && (
                        <span>{sanitizePhilosophicalProse(spanContext.context_before, { preserveParagraphs: true })} </span>
                      )}
                      <mark className="bg-[#22262E] text-[#E6E8EC] px-1 py-0.5 rounded-sm">
                        {sanitizePhilosophicalProse(spanContext.exact_text, { preserveParagraphs: true })}
                      </mark>
                      {spanContext.context_after && (
                        <span> {sanitizePhilosophicalProse(spanContext.context_after, { preserveParagraphs: true })}</span>
                      )}
                    </blockquote>

                    {/* Collapsed-by-default Corpus Coordinates (file path, offsets, match provenance) */}
                    <div className="pt-1 border-t border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => setSpanCoordsOpen((v) => !v)}
                        aria-expanded={spanCoordsOpen}
                        className="w-full flex items-center justify-between py-1 text-[11px] text-[#949BA8] hover:text-[#E6E8EC] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${spanCoordsOpen ? 'rotate-90' : ''}`} />
                          <span>{CANONICAL_NIHILTHEISM_LEXICON.corpusCoordinates}</span>
                        </span>
                      </button>

                      {spanCoordsOpen && (
                        <div className="mt-2 p-2.5 rounded-lg bg-[#111317] border border-white/[0.08] font-mono text-[10.5px] text-[#949BA8] space-y-1">
                          <div className="flex justify-between gap-2">
                            <span>Source File</span>
                            <span className="text-[#E6E8EC] truncate max-w-[230px]" title={spanContext.filename}>
                              {spanContext.filename}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>Character Range</span>
                            <span className="text-[#E6E8EC] tabular-nums">
                              {spanContext.start.toLocaleString()}–{spanContext.end.toLocaleString()}
                            </span>
                          </div>
                          {spanContext.excerpted_fragment && (
                            <div className="flex justify-between gap-2">
                              <span>Provenance</span>
                              <span className="text-[#c89b54]">Verbatim corpus slice</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </section>
            )}

            {/* ============================================================ */}
            {/* LINKED EVIDENCE: RELATIONS (N) vs OUTLINE (M) SEGMENTED TABS */}
            {/* ============================================================ */}
            {selectedKgNode && evidencePartition.totalEdgeCount > 0 && (
              <section className="space-y-3">
                <div
                  role="tablist"
                  aria-label="Evidence relationship category"
                  className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#161a22] border border-[rgba(180,192,208,0.14)]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeEvidenceTab === 'relations'}
                    onClick={() => setManualEvidenceTab('relations')}
                    className={`py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9aa6b8] ${
                      activeEvidenceTab === 'relations'
                        ? 'bg-[#2c3442] text-[#e6ecf5] border border-[rgba(184,198,216,0.44)]'
                        : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                    }`}
                  >
                    Relations ({evidencePartition.visibleRelations.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeEvidenceTab === 'outline'}
                    onClick={() => setManualEvidenceTab('outline')}
                    className={`py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9aa6b8] ${
                      activeEvidenceTab === 'outline'
                        ? 'bg-[#2c3442] text-[#e6ecf5] border border-[rgba(184,198,216,0.44)]'
                        : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                    }`}
                  >
                    Outline ({evidencePartition.visibleOutline.length})
                  </button>
                </div>

                {activeEdgeItems.length === 0 ? (
                  <div className="p-4 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] text-xs text-[#9aa6b8] space-y-2">
                    <p>
                      {activeEvidenceTab === 'relations'
                        ? 'No substantive philosophical relations are visible for this note under the current filter.'
                        : 'No outline hierarchy links remain visible under the current filter.'}
                    </p>
                    {hideEmptyHeadings && evidencePartition.hiddenEdgeCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setHideEmptyHeadings(false)}
                        className="text-xs font-medium text-[#c89b54] hover:underline cursor-pointer"
                      >
                        Reveal {evidencePartition.hiddenEdgeCount} Unattested node
                        {evidencePartition.hiddenEdgeCount === 1 ? '' : 's'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeEdgeItems.map((item) => {
                      const isSelectedCard = selectedKgEdge?.id === item.edge.id;
                      const cardKey = `edge_${item.edge.id}`;
                      const isAsking = askingCardKey === cardKey;
                      const snippet = sanitizePhilosophicalProse(
                        item.previewQuote?.text || item.otherNode?.subtitle || ''
                      );
                      const statusMeta = STATUS_STYLE_MAP[item.edge.status];

                      return (
                        <article
                          key={item.edge.id}
                          className={`rounded-xl bg-[#181B20] border transition-colors ${
                            isSelectedCard
                              ? 'border-[rgba(200,155,84,0.48)]'
                              : 'border-white/[0.08] hover:border-white/[0.16]'
                          }`}
                        >
                          {/* Dedicated Clickable Card Body Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSpanOverride(null);
                              onSelectEdge(item.edge);
                            }}
                            className="w-full text-left p-3.5 space-y-2 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#949BA8] rounded-t-xl"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                                  RELATION_TONE_CLASSES[item.tone]
                                }`}
                              >
                                {item.relationLabel}
                              </span>
                              <div className="flex items-center gap-1.5 text-[11px] text-[#949BA8] whitespace-nowrap shrink-0">
                                {item.isStub && !hideEmptyHeadings && (
                                  <span className="text-[#c89b54]">Unattested</span>
                                )}
                                <span>{item.otherRole}</span>
                                <span aria-hidden="true" className="text-[#949BA8]/50">·</span>
                                <span className={statusMeta?.cls || 'text-[#949BA8]'}>
                                  {statusMeta?.label || formatAuthorityLayer(item.edge.status)}
                                </span>
                              </div>
                            </div>

                            <h3 className="text-[14px] font-medium text-[#E6E8EC] leading-snug break-words">
                              {item.otherLabel}
                            </h3>

                            {snippet && (
                              <p className="text-xs text-[#949BA8] leading-relaxed line-clamp-2">
                                {snippet}
                              </p>
                            )}
                          </button>

                          {/* Clean Footer Action Bar */}
                          <div className="px-3.5 py-2.5 border-t border-white/[0.08] bg-[#111317]/75 rounded-b-xl flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onFocusNode(item.otherId)}
                              className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-md bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[11px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#949BA8]"
                            >
                              <Crosshair className="w-3 h-3 text-[#949BA8]" />
                              <span>{CANONICAL_NIHILTHEISM_LEXICON.centerNode}</span>
                            </button>
                            <button
                              type="button"
                              disabled={!onAskCompanion || isAsking}
                              onClick={() => {
                                void triggerAskCompanionForEdge(
                                  cardKey,
                                  item.edge,
                                  item.otherId,
                                  item.otherLabel,
                                  item.relationLabel,
                                  item.previewQuote
                                );
                              }}
                              className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-md bg-[#22262E] hover:bg-[#2A2F3A] border border-[rgba(200,155,84,0.3)] hover:border-[rgba(200,155,84,0.52)] text-[11px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c89b54]"
                            >
                              <MessageSquare className="w-3 h-3 text-[#c89b54]" />
                              <span>{isAsking ? 'Loading…' : CANONICAL_NIHILTHEISM_LEXICON.engageInquiry}</span>
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Attached Attested Testimonies */}
            {selectedKgNode && quotePartition.visibleQuotes.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[#949BA8]">
                  <span className="font-medium text-[#E6E8EC]">Attested Testimonies</span>
                  <span className="font-mono tabular-nums">{quotePartition.visibleQuotes.length}</span>
                </div>
                <div className="space-y-3">
                  {quotePartition.visibleQuotes.map((q) => {
                    const isActiveSpan = selectedSpanOverride?.key === `quote_${q.id}`;
                    const targetNodeId = q.node_id || selectedKgNode.id;
                    const headingLeaf = sanitizePhilosophicalProse(
                      q.heading_path[q.heading_path.length - 1] || selectedKgNode.label
                    );
                    const cleanQuoteText = sanitizePhilosophicalProse(q.text);

                    return (
                      <article
                        key={q.id}
                        className={`rounded-xl bg-[#181B20] border transition-colors ${
                          isActiveSpan
                            ? 'border-[rgba(200,155,84,0.48)]'
                            : 'border-white/[0.08] hover:border-white/[0.16]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSpanOverride({
                              sourceId: q.source_id,
                              start: q.start,
                              end: q.end,
                              key: `quote_${q.id}`,
                            });
                          }}
                          className="w-full text-left p-3.5 space-y-2 cursor-pointer rounded-t-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#949BA8]"
                        >
                          <div className="text-[11px] font-medium text-[#949BA8] truncate">
                            {headingLeaf}
                          </div>
                          <p className="text-[13px] font-serif text-[#E6E8EC] leading-relaxed">
                            {cleanQuoteText}
                          </p>
                        </button>

                        <div className="px-3.5 py-2.5 border-t border-white/[0.08] bg-[#111317]/75 rounded-b-xl flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyVerified(q.text, q.id)}
                            className="text-[11px] font-mono text-[#949BA8] hover:text-[#E6E8EC] cursor-pointer"
                          >
                            {copiedKey === q.id ? 'Copied' : 'Copy'}
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onFocusNode(targetNodeId)}
                              className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-md bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[11px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Crosshair className="w-3 h-3 text-[#949BA8]" />
                              <span>{CANONICAL_NIHILTHEISM_LEXICON.centerNode}</span>
                            </button>
                            <button
                              type="button"
                              disabled={!onAskCompanion}
                              onClick={() => {
                                triggerAskCompanionForSpan({
                                  targetNodeId,
                                  targetTitle: headingLeaf,
                                  relationshipLabel: CANONICAL_NIHILTHEISM_LEXICON.primaryTestimony,
                                  spanText: q.text,
                                  sourceFilename: spanContext?.filename || null,
                                  charStart: q.start,
                                  charEnd: q.end,
                                });
                              }}
                              className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-md bg-[#22262E] hover:bg-[#2A2F3A] border border-[rgba(200,155,84,0.3)] text-[11px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45"
                            >
                              <MessageSquare className="w-3 h-3 text-[#c89b54]" />
                              <span>{CANONICAL_NIHILTHEISM_LEXICON.engageInquiry}</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Full-Text Testimony Search */}
            <section className="space-y-3 pt-4 border-t border-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="fts5-span-search-input"
                  className="text-xs font-medium text-[#E6E8EC] block"
                >
                  Search Corpus Testimonies
                </label>
                {spanSearchHits.length > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-[#949BA8]">
                    {searchPartition.visibleHits.length} shown
                    {hideEmptyHeadings && searchPartition.hiddenSearchCount > 0
                      ? ` · ${searchPartition.hiddenSearchCount} Unattested concealed`
                      : ''}
                  </span>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRunSpanSearch(spanSearchQuery);
                }}
                className="flex gap-2"
              >
                <input
                  id="fts5-span-search-input"
                  type="text"
                  value={spanSearchQuery}
                  onChange={(e) => setSpanSearchQuery(e.target.value)}
                  placeholder="Search exact words or phrases across texts..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[#181B20] border border-white/[0.08] text-xs text-[#E6E8EC] placeholder-[#949BA8]/70 focus:outline-none focus:border-white/[0.22]"
                />
                <button
                  type="submit"
                  aria-label="Search testimonies"
                  className="px-3.5 py-2 rounded-lg bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-xs text-[#E6E8EC] cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </form>

              {spanSearchLoading && (
                <p className="text-xs text-[#949BA8]">Searching indexed testimonies…</p>
              )}

              {searchPartition.visibleHits.length > 0 && (
                <div className="ios-scroll space-y-3 max-h-80 overflow-y-auto pr-0.5">
                  {searchPartition.visibleHits.map((hit, idx) => {
                    const hitKey = `hit_${hit.quote_id || idx}`;
                    const isActiveHit = selectedSpanOverride?.key === hitKey;
                    const hitHeading = sanitizePhilosophicalProse(
                      hit.heading_path.slice(-2).join(' › ') || 'Attested Testimony'
                    );
                    const hitTitle = sanitizePhilosophicalProse(
                      hit.heading_path[hit.heading_path.length - 1] || 'Attested Testimony'
                    );

                    return (
                      <article
                        key={hitKey}
                        className={`rounded-xl bg-[#181B20] border transition-colors ${
                          isActiveHit
                            ? 'border-[rgba(200,155,84,0.48)]'
                            : 'border-white/[0.08] hover:border-white/[0.16]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSpanOverride({
                              sourceId: hit.source_id,
                              start: hit.start,
                              end: hit.end,
                              key: hitKey,
                            });
                          }}
                          className="w-full text-left p-3 space-y-1.5 cursor-pointer rounded-t-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#949BA8]"
                        >
                          <div className="text-[11px] font-medium text-[#949BA8] truncate">
                            {hitHeading}
                          </div>
                          <p className="text-[13px] font-serif text-[#E6E8EC] leading-relaxed">
                            {sanitizePhilosophicalProse(hit.text)}
                          </p>
                        </button>

                        <div className="px-3 py-2 border-t border-white/[0.08] bg-[#111317]/75 rounded-b-xl flex items-center justify-end gap-2">
                          {hit.node_id && (
                            <button
                              type="button"
                              onClick={() => onFocusNode(hit.node_id!)}
                              className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-md bg-[#22262E] hover:bg-[#2A2F3A] border border-white/[0.08] text-[11px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Crosshair className="w-3 h-3 text-[#949BA8]" />
                              <span>{CANONICAL_NIHILTHEISM_LEXICON.centerNode}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!onAskCompanion}
                            onClick={() => {
                              triggerAskCompanionForSpan({
                                targetNodeId: hit.node_id,
                                targetTitle: hitTitle,
                                relationshipLabel: 'Corpus Match',
                                spanText: hit.text,
                                sourceFilename: hit.filename,
                                charStart: hit.start,
                                charEnd: hit.end,
                              });
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-md bg-[#22262E] hover:bg-[#2A2F3A] border border-[rgba(200,155,84,0.3)] text-[11px] font-medium text-[#E6E8EC] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45"
                          >
                            <MessageSquare className="w-3 h-3 text-[#c89b54]" />
                            <span>{CANONICAL_NIHILTHEISM_LEXICON.engageInquiry}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {/* ================================================================ */}
        {/* TAB 2: SYNTHESIS & CONNECTIONS                                   */}
        {/* ================================================================ */}
        {activeTab === 'insights' && (
          <>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#161a22] border border-[rgba(180,192,208,0.14)] text-[11px] font-medium">
              {(
                [
                  { id: 'brokers', label: 'Bridge Concepts' },
                  { id: 'gaps', label: 'Underexplored Connections' },
                  { id: 'bias', label: 'Central Thinkers & Themes' },
                  { id: 'communities', label: 'Cluster Patterns' },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setInsightsSubTab(sub.id)}
                  className={`py-1.5 px-2 rounded-md transition-colors cursor-pointer truncate ${
                    insightsSubTab === sub.id
                      ? 'bg-[#2c3442] text-[#e6ecf5] border border-[rgba(184,198,216,0.44)]'
                      : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            {!insights && (
              <p className="text-xs text-[#9aa6b8]">
                Synthesis metrics load automatically with your saved philosophical library.
              </p>
            )}

            {/* 2A. Bridge Concepts */}
            {insights && insightsSubTab === 'brokers' && (
              <div className="space-y-3">
                <div className="text-xs text-[#9aa6b8] flex items-center justify-between">
                  <span className="font-medium text-[#cbd5e1]">Bridge Concepts</span>
                  <span className="font-mono tabular-nums text-[#6b778a]">Top {insights.brokers.length}</span>
                </div>
                {insights.brokers.map((b) => (
                  <div
                    key={b.node_id}
                    className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] hover:border-[rgba(184,198,216,0.36)] bg-[#1b2029] space-y-2 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onFocusNode(b.node_id)}
                        className="text-left text-sm font-medium text-[#e6ecf5] hover:underline cursor-pointer"
                      >
                        {b.label}
                      </button>
                      <span className="text-[11px] font-mono tabular-nums text-[#7e97b0] shrink-0">
                        Bridge {b.betweenness.toFixed(3)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9aa6b8] tabular-nums">
                      {b.degree} connections · Bridges {b.bridged_communities.length} theme clusters
                    </div>
                    {b.bridge_paths.length > 0 && (
                      <div className="pt-1.5 border-t border-[rgba(180,192,208,0.12)] space-y-1">
                        {b.bridge_paths.map((bp, idx) => (
                          <div key={idx} className="text-[11px] text-[#cbd5e1] flex items-center gap-1 flex-wrap">
                            <GitBranch className="w-3 h-3 text-[#6b778a] shrink-0" />
                            <span>{bp.from_label}</span>
                            <span className="text-[#6b778a]">→</span>
                            <span className="text-[#7e97b0]">{bp.via_label}</span>
                            <span className="text-[#6b778a]">→</span>
                            <span>{bp.to_label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 2B. Cluster Patterns */}
            {insights && insightsSubTab === 'communities' && (
              <div className="space-y-3">
                <div className="text-xs text-[#9aa6b8] flex items-center justify-between">
                  <span className="font-medium text-[#cbd5e1]">Cluster Patterns</span>
                  <span className="font-mono tabular-nums text-[#6b778a]">
                    Cohesion {insights.modularity_score.toFixed(2)}
                  </span>
                </div>
                {insights.communities.map((comm) => (
                  <button
                    key={comm.community_id}
                    type="button"
                    onClick={() => onFocusCommunity(comm.community_id)}
                    className="w-full text-left p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] hover:border-[rgba(184,198,216,0.36)] transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#e6ecf5]">{comm.label}</span>
                      <span className="text-xs font-mono tabular-nums text-[#7e97b0]">
                        {comm.size} notes
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9aa6b8]">
                      {comm.dominant_part || 'Cross-Part'}
                      {comm.dominant_tradition ? ` · ${comm.dominant_tradition}` : ''}
                    </div>
                    <div className="text-[11px] text-[#b5c0cf]">
                      Key hubs: {comm.top_nodes.map((t) => t.label).join(', ')}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* 2C. Underexplored Connections */}
            {insights && insightsSubTab === 'gaps' && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg border border-[rgba(200,155,84,0.34)] bg-[#252019] text-xs text-[#e6ecf5] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#c89b54] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#e4c896]">
                      Underexplored Connections — Open questions, not asserted claims
                    </div>
                    <p className="text-[#c5b699] mt-0.5 leading-relaxed">
                      Each pair marks two rich clusters with few or no direct textual links between them. Search passages to check whether your library already addresses the bridge.
                    </p>
                  </div>
                </div>

                {insights.structural_holes.map((hole) => (
                  <div
                    key={hole.id}
                    className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#9aa6b8]">
                      <span>
                        {hole.community_a_label} ↔ {hole.community_b_label}
                      </span>
                      <span className="font-mono text-[#c89b54] tabular-nums">
                        {hole.existing_bridges} bridges
                      </span>
                    </div>
                    <p className="text-xs text-[#e6ecf5] leading-relaxed">{hole.question}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onFocusNode(hole.anchor_a_id)}
                        className="text-[11px] font-medium text-[#7e97b0] hover:underline cursor-pointer"
                      >
                        Focus {hole.anchor_a_label.slice(0, 24)}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onTabChange('inspect');
                          void handleRunSpanSearch(hole.test_query);
                        }}
                        className="px-2.5 py-1 rounded border border-[rgba(180,192,208,0.18)] bg-[#242b37] hover:bg-[#2c3442] text-[11px] font-medium text-[#e6ecf5] cursor-pointer"
                      >
                        Search Passages
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 2D. Central Thinkers & Themes */}
            {insights && insightsSubTab === 'bias' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-2 tabular-nums">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9aa6b8]">Sources Indexed</span>
                    <span className="font-mono text-[#e6ecf5]">
                      {insights.coverage_bias.sources_compiled} / {insights.coverage_bias.sources_total}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9aa6b8]">Top-3 Theme Concentration</span>
                    <span
                      className={
                        insights.coverage_bias.over_attention_warning
                          ? 'font-mono text-[#c89b54] font-semibold'
                          : 'font-mono text-[#6d9b85] font-semibold'
                      }
                    >
                      {insights.coverage_bias.top3_concentration_pct}%
                    </span>
                  </div>
                  {insights.coverage_bias.over_attention_warning && (
                    <p className="text-[11px] text-[#c89b54] pt-1.5 border-t border-[rgba(180,192,208,0.12)] leading-relaxed">
                      Attention concentration notice: your top 3 hubs hold ≥18% of total link weight. Review quieter thinkers and Underexplored Connections for balance.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#cbd5e1]">Central Thinkers &amp; Themes</div>
                  <div className="divide-y divide-[rgba(180,192,208,0.1)] border border-[rgba(180,192,208,0.14)] rounded-lg bg-[#1b2029] text-xs">
                    {insights.coverage_bias.top_concepts.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onFocusNode(c.id)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#242b37] cursor-pointer text-left"
                      >
                        <span className="text-[#e6ecf5] truncate">{c.label}</span>
                        <span className="font-mono tabular-nums text-[#9aa6b8] shrink-0">
                          {c.degree} links · {c.share_pct}%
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
        {/* TAB 3: WARRANTS & DEFEATERS                                      */}
        {/* ================================================================ */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            {auditLoading && (
              <p className="text-xs font-mono text-[#9aa6b8]">Reviewing library citations and warrants…</p>
            )}

            {auditReport && (
              <>
                {/* Plain-English Status Pills */}
                <section className="space-y-2">
                  <div className="text-xs font-medium text-[#cbd5e1] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#7e97b0]" />
                    <span>Epistemic Grounding Overview</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="px-3 py-2.5 rounded-lg border border-[rgba(109,155,133,0.3)] bg-[#181B20] flex items-center justify-between">
                      <span className="text-[#6d9b85] font-medium">{CANONICAL_NIHILTHEISM_LEXICON.attested}</span>
                      <span className="font-mono tabular-nums text-[#e6ecf5]">
                        {(auditReport.layer_a_edges_by_status.textual || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="px-3 py-2.5 rounded-lg border border-[rgba(126,151,176,0.3)] bg-[#1b2029] flex items-center justify-between">
                      <span className="text-[#7e97b0] font-medium">Needs Citation</span>
                      <span className="font-mono tabular-nums text-[#e6ecf5]">
                        {(
                          (auditReport.layer_a_edges_by_status.inferential || 0) +
                          (auditReport.layer_a_edges_by_status.editorial || 0)
                        ).toLocaleString()}
                      </span>
                    </div>
                    <div className="px-3 py-2.5 rounded-lg border border-[rgba(200,155,84,0.32)] bg-[#1b2029] flex items-center justify-between">
                      <span className="text-[#c89b54] font-medium">Active Tension</span>
                      <span className="font-mono tabular-nums text-[#e6ecf5]">
                        {(auditReport.layer_a_edges_by_status.disputed || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="px-3 py-2.5 rounded-lg border border-[rgba(184,92,92,0.32)] bg-[#1b2029] flex items-center justify-between">
                      <span className="text-[#b85c5c] font-medium">Counterargument Present</span>
                      <span className="font-mono tabular-nums text-[#e6ecf5]">
                        {auditReport.rejected_edges_count.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </section>

                {/* Corpus Citation Integrity Summary */}
                <section className="p-3.5 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-2 tabular-nums text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#9aa6b8]">Sources Indexed</span>
                    <span className="font-mono text-[#e6ecf5]">
                      {auditReport.sources_compiled} / {auditReport.sources_total}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#9aa6b8]">Thinkers Indexed</span>
                    <span className="font-mono text-[#e6ecf5]">{auditReport.voices_indexed}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#9aa6b8]">Total Notes (Core / Vault)</span>
                    <span className="font-mono text-[#e6ecf5]">
                      {auditReport.nodes_total.toLocaleString()} ({auditReport.nodes_core.toLocaleString()} / {auditReport.nodes_wiki_vault.toLocaleString()})
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[rgba(180,192,208,0.12)]">
                    <span className="text-[#9aa6b8]">Verified Quotations</span>
                    <span className="font-mono text-[#6d9b85]">
                      {auditReport.quotes_verified.toLocaleString()} / {auditReport.quotes_total.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#9aa6b8]">Unverified Quotations</span>
                    <span className={`font-mono ${auditReport.quotes_unverified === 0 ? 'text-[#6d9b85]' : 'text-[#b85c5c]'}`}>
                      {auditReport.quotes_unverified}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#9aa6b8]">Excerpted Fragments</span>
                    <span className="font-mono text-[#c89b54]">{auditReport.quotes_excerpted.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[rgba(180,192,208,0.12)]">
                    <span className="text-[#9aa6b8]">Evidenced Claims</span>
                    <span className="font-mono text-[#e6ecf5]">{auditReport.layer_a_edges_total.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#9aa6b8]">Exploratory Co-Occurrences</span>
                    <span className="font-mono text-[#cbd5e1]">{auditReport.layer_b_edges_total.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#9aa6b8]">Duplicates Merged</span>
                    <span className="font-mono text-[#6d9b85]">{auditReport.duplicate_occurrences_merged.toLocaleString()}</span>
                  </div>
                </section>

                {auditReport.duplicate_subtrees.length > 0 && (
                  <section className="space-y-1.5">
                    <div className="text-xs font-medium text-[#cbd5e1] flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-[#7e97b0]" />
                      <span>Merged Duplicate Sections</span>
                    </div>
                    <div className="divide-y divide-[rgba(180,192,208,0.1)] border border-[rgba(180,192,208,0.14)] rounded-lg bg-[#1b2029] text-xs max-h-48 overflow-y-auto">
                      {auditReport.duplicate_subtrees.map((dup, idx) => (
                        <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[#e6ecf5] truncate">{dup.section_title}</div>
                            <div className="text-[11px] text-[#6b778a] truncate">
                              → {dup.canonical_section}
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-[#7e97b0] shrink-0">
                            {dup.merged_occurrences.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="pt-2 border-t border-[rgba(180,192,208,0.14)] space-y-2">
                  <button
                    type="button"
                    disabled={rebuilding}
                    onClick={() => void handleRebuild()}
                    className="w-full py-2 px-3 rounded-lg border border-[rgba(184,198,216,0.3)] bg-[#242b37] hover:bg-[#2c3442] text-[#e6ecf5] text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${rebuilding ? 'animate-spin' : ''}`} />
                    <span>{rebuilding ? 'Rebuilding Library Index…' : 'Rebuild Library Index from Sources'}</span>
                  </button>
                  {rebuildNotice && (
                    <p className="text-[11px] font-mono text-[#7e97b0] leading-relaxed">{rebuildNotice}</p>
                  )}
                </section>
              </>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: PROPOSED REVISIONS                                        */}
        {/* ================================================================ */}
        {activeTab === 'governance' && (
          <div className="space-y-4">
            {govOverview && (
              <section className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] text-xs space-y-1.5 tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-[#9aa6b8]">Draft Proposals Pending</span>
                  <span className="font-mono text-[#c89b54] font-medium">
                    {govOverview.counts.pendingMutations}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9aa6b8]">Open Aporias &amp; Tensions</span>
                  <span className="font-mono text-[#e6ecf5]">{govOverview.counts.aporias}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9aa6b8]">Counter-Witnesses Tracked</span>
                  <span className="font-mono text-[#e6ecf5]">{govOverview.counts.counterWitnesses}</span>
                </div>
              </section>
            )}

            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#161a22] border border-[rgba(180,192,208,0.14)] text-[11px] font-medium">
              {(
                [
                  { id: 'mutations', label: 'Drafts' },
                  { id: 'aporias', label: 'Aporias' },
                  { id: 'witnesses', label: 'Witnesses' },
                  { id: 'sessions', label: 'Reviews' },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setGovSubTab(sub.id)}
                  className={`py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    govSubTab === sub.id
                      ? 'bg-[#2c3442] text-[#e6ecf5] border border-[rgba(184,198,216,0.44)]'
                      : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            {govNotice && (
              <div className="p-2.5 rounded-md border border-[rgba(126,151,176,0.34)] bg-[#1f2630] text-xs text-[#cbd5e1]">
                {govNotice}
              </div>
            )}

            {govLoading && !govOverview && (
              <p className="text-xs text-[#9aa6b8]">Loading proposed revisions…</p>
            )}

            {/* 4A. Open Aporias */}
            {govOverview && govSubTab === 'aporias' && (
              <div className="space-y-2.5">
                {govOverview.aporias.map((ap) => (
                  <div key={ap.id} className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#e6ecf5] font-semibold">
                        {ap.code} · {ap.title}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-[#242b37] text-[10.5px] text-[#c89b54]">
                        {formatAuthorityLayer(ap.status)}
                      </span>
                    </div>
                    <p className="text-xs text-[#cbd5e1] leading-relaxed">{ap.tension}</p>
                    {ap.counter_witnesses.length > 0 && (
                      <div className="text-[11px] text-[#9aa6b8]">
                        Counter-Witnesses: {ap.counter_witnesses.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 4B. Counter-Witnesses */}
            {govOverview && govSubTab === 'witnesses' && (
              <div className="space-y-2.5">
                {govOverview.counterWitnesses.map((cw) => (
                  <div key={cw.id} className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#e6ecf5]">{cw.thinker}</span>
                      <span className="text-[11px] text-[#c89b54] font-medium">{cw.strength_rating}</span>
                    </div>
                    <div className="text-[11px] text-[#9aa6b8]">
                      {cw.tradition} · Addresses: {cw.target_stage_or_claim}
                    </div>
                    <p className="text-xs text-[#d5dee9] leading-relaxed">{cw.core_objection}</p>
                    {cw.source_reference && (
                      <div className="text-[11px] text-[#6b778a]">{cw.source_reference}</div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 4C. Draft Proposals & Approval */}
            {govOverview && govSubTab === 'mutations' && (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!mutationScope.trim() || !mutationChange.trim() || !mutationRationale.trim()) return;
                    try {
                      await proposeDoctrineMutationApi({
                        target_scope: mutationScope,
                        proposed_change: mutationChange,
                        rationale: mutationRationale,
                      });
                      setMutationScope('');
                      setMutationChange('');
                      setMutationRationale('');
                      setGovNotice('Saved as Draft Proposal awaiting your review.');
                      await refreshGovernance();
                    } catch (err: any) {
                      setGovNotice(err?.message || 'Unable to save draft proposal.');
                    }
                  }}
                  className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-2"
                >
                  <div className="text-xs font-medium text-[#e6ecf5]">
                    Suggest a Revision or New Synthesis
                  </div>
                  <input
                    type="text"
                    value={mutationScope}
                    onChange={(e) => setMutationScope(e.target.value)}
                    placeholder="Topic or section (e.g., Stage 5 / Aporia 3)"
                    className="w-full px-2.5 py-1.5 rounded bg-[#141820] border border-[rgba(180,192,208,0.18)] text-xs text-[#e6ecf5] placeholder-[#6b778a]"
                  />
                  <textarea
                    rows={2}
                    value={mutationChange}
                    onChange={(e) => setMutationChange(e.target.value)}
                    placeholder="Proposed revision or distinction..."
                    className="w-full px-2.5 py-1.5 rounded bg-[#141820] border border-[rgba(180,192,208,0.18)] text-xs text-[#e6ecf5] placeholder-[#6b778a]"
                  />
                  <input
                    type="text"
                    value={mutationRationale}
                    onChange={(e) => setMutationRationale(e.target.value)}
                    placeholder="Supporting grounds and potential counterarguments..."
                    className="w-full px-2.5 py-1.5 rounded bg-[#141820] border border-[rgba(180,192,208,0.18)] text-xs text-[#e6ecf5] placeholder-[#6b778a]"
                  />
                  <button
                    type="submit"
                    className="w-full py-1.5 rounded border border-[rgba(184,198,216,0.34)] bg-[#242b37] hover:bg-[#2c3442] text-[#e6ecf5] text-xs font-medium cursor-pointer"
                  >
                    Save as Draft Proposal
                  </button>
                </form>

                <div className="space-y-1.5">
                  <label className="text-[11px] text-[#9aa6b8] block">
                    Reviewer Name
                  </label>
                  <input
                    type="text"
                    value={authorizerName}
                    onChange={(e) => setAuthorizerName(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-[#141820] border border-[rgba(180,192,208,0.18)] text-xs text-[#e6ecf5]"
                  />
                </div>

                {govOverview.mutations.length === 0 ? (
                  <p className="text-xs text-[#9aa6b8]">No proposed revisions awaiting review.</p>
                ) : (
                  <div className="space-y-2.5">
                    {govOverview.mutations.map((m) => {
                      const humanStatus = formatAuthorityLayer(m.status);
                      const isPending = m.status === 'PROPOSED_NONCANONICAL';
                      return (
                        <div
                          key={m.id}
                          className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-[#e6ecf5] truncate">{m.target_scope}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10.5px] font-medium shrink-0 ${
                                m.status === 'APPROVED_CANONICAL'
                                  ? 'bg-[#1d2b26] text-[#6d9b85] border border-[rgba(109,155,133,0.34)]'
                                  : m.status === 'REJECTED'
                                  ? 'bg-[#2c1f22] text-[#b85c5c] border border-[rgba(184,92,92,0.34)]'
                                  : 'bg-[#2a241b] text-[#c89b54] border border-[rgba(200,155,84,0.34)]'
                              }`}
                            >
                              {humanStatus}
                            </span>
                          </div>
                          <p className="text-xs text-[#d5dee9] leading-relaxed">{m.proposed_change}</p>
                          <p className="text-[11px] text-[#9aa6b8]">{m.rationale}</p>
                          {isPending && (
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await reviewDoctrineMutationApi(m.id, {
                                      decision: 'approved',
                                      authorized: true,
                                      authorized_by: authorizerName.trim() || 'Primary Author',
                                      decision_notes: 'Approved via Proposed Revisions panel.',
                                    });
                                    setGovNotice('Revision approved and promoted to Approved Canon.');
                                    await refreshGovernance();
                                  } catch (err: any) {
                                    setGovNotice(err?.message || 'Approval failed.');
                                  }
                                }}
                                className="flex-1 py-1.5 px-2 rounded border border-[rgba(109,155,133,0.4)] bg-[#1d2b26] hover:bg-[#243630] text-[#dcebe4] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                              >
                                Approve &amp; Keep
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setGovNotice(`Kept "${m.target_scope}" as a Draft Proposal for further review.`);
                                }}
                                className="py-1.5 px-2 rounded border border-[rgba(180,192,208,0.2)] bg-[#242b37] hover:bg-[#2c3442] text-[#cbd5e1] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                              >
                                Keep as Draft
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await reviewDoctrineMutationApi(m.id, {
                                      decision: 'rejected',
                                      authorized: true,
                                      authorized_by: authorizerName.trim() || 'Primary Author',
                                      decision_notes: 'Dismissed via Proposed Revisions panel.',
                                    });
                                    setGovNotice('Draft proposal dismissed.');
                                    await refreshGovernance();
                                  } catch (err: any) {
                                    setGovNotice(err?.message || 'Dismissal failed.');
                                  }
                                }}
                                className="py-1.5 px-2 rounded border border-[rgba(184,92,92,0.36)] bg-[#2c1f22] hover:bg-[#38272b] text-[#e0a2a2] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                              >
                                Dismiss
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 4D. Critical Review & Falsification Checks */}
            {govOverview && govSubTab === 'sessions' && (
              <div className="space-y-4">
                <section className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-2">
                  <div className="text-xs font-medium text-[#e6ecf5]">Check Prose for Unwarranted Leaps</div>
                  <textarea
                    rows={2}
                    value={firewallDraft}
                    onChange={(e) => setFirewallDraft(e.target.value)}
                    placeholder="Paste a philosophical claim to check register discipline..."
                    className="w-full px-2.5 py-1.5 rounded bg-[#141820] border border-[rgba(180,192,208,0.18)] text-xs text-[#e6ecf5] placeholder-[#6b778a]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!firewallDraft.trim()) return;
                      try {
                        const res = await auditTextWithFirewall(firewallDraft);
                        setFirewallResult(res);
                      } catch (err: any) {
                        setGovNotice(err?.message || 'Check failed.');
                      }
                    }}
                    className="w-full py-1.5 rounded border border-[rgba(184,198,216,0.3)] bg-[#242b37] hover:bg-[#2c3442] text-[#e6ecf5] text-xs font-medium cursor-pointer"
                  >
                    Run Register Check
                  </button>
                  {firewallResult && (
                    <div className="p-2 rounded bg-[#141820] border border-[rgba(180,192,208,0.12)] text-[11px] space-y-1">
                      <div className={firewallResult.passed ? 'text-[#6d9b85] font-medium' : 'text-[#c89b54] font-medium'}>
                        {firewallResult.summary}
                      </div>
                      {firewallResult.violations.map((v, i) => (
                        <div key={i} className="text-[#cbd5e1]">
                          {v.remediation}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newSessionTopic.trim()) return;
                    try {
                      await createResearchSessionApi({ topic: newSessionTopic, max_cycles: 4 });
                      setNewSessionTopic('');
                      setGovNotice('Started bounded inquiry session.');
                      await refreshGovernance();
                    } catch (err: any) {
                      setGovNotice(err?.message || 'Could not start session.');
                    }
                  }}
                  className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-2"
                >
                  <div className="text-xs font-medium text-[#e6ecf5]">Start Bounded Inquiry Session</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSessionTopic}
                      onChange={(e) => setNewSessionTopic(e.target.value)}
                      placeholder="Inquiry topic (e.g., Stage 5 Non-Fit Analysis)"
                      className="flex-1 px-2.5 py-1.5 rounded bg-[#141820] border border-[rgba(180,192,208,0.18)] text-xs text-[#e6ecf5] placeholder-[#6b778a]"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded border border-[rgba(184,198,216,0.3)] bg-[#242b37] hover:bg-[#2c3442] text-[#e6ecf5] text-xs font-medium cursor-pointer"
                    >
                      Start
                    </button>
                  </div>
                </form>

                {govOverview.sessions.map((sess) => (
                  <div key={sess.id} className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#e6ecf5] truncate">{sess.topic}</span>
                      <span className="text-[11px] text-[#c89b54] shrink-0">
                        {formatAuthorityLayer(sess.saturation_status)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9aa6b8] tabular-nums">
                      Cycle {sess.current_cycle}/{sess.max_cycles} · Scope v{sess.scope_version} ({sess.frozen_scope.length} items)
                    </div>
                    {sess.invalidation_reason && (
                      <div className="text-[11px] text-[#c89b54]">{sess.invalidation_reason}</div>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={sess.current_cycle >= sess.max_cycles}
                        onClick={async () => {
                          try {
                            await stepResearchSessionApi(sess.id);
                            await refreshGovernance();
                          } catch (err: any) {
                            setGovNotice(err?.message || 'Step failed.');
                          }
                        }}
                        className="flex-1 py-1 rounded border border-[rgba(180,192,208,0.2)] bg-[#242b37] hover:bg-[#2c3442] text-[#e6ecf5] text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                      >
                        Advance Cycle
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await expandSessionScopeApi(
                              sess.id,
                              [`Expanded Scope v${sess.scope_version + 1}`],
                              'Manual scope expansion.'
                            );
                            setGovNotice('Scope expanded; prior review cycle reset.');
                            await refreshGovernance();
                          } catch (err: any) {
                            setGovNotice(err?.message || 'Scope expansion failed.');
                          }
                        }}
                        className="flex-1 py-1 rounded border border-[rgba(200,155,84,0.34)] bg-[#2a241b] hover:bg-[#352d21] text-[#e4c896] text-[11px] font-medium cursor-pointer"
                      >
                        Expand Scope
                      </button>
                    </div>
                  </div>
                ))}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newArchClaim.trim() || !newArchFalsifier.trim()) return;
                    try {
                      await createArchRecordApi({
                        session_id: govOverview.sessions[0]?.id || null,
                        adequacy_claim: newArchClaim,
                        advance_falsification_condition: newArchFalsifier,
                      });
                      setNewArchClaim('');
                      setNewArchFalsifier('');
                      setGovNotice('Recorded adequacy claim with falsification condition.');
                      await refreshGovernance();
                    } catch (err: any) {
                      setGovNotice(err?.message || 'Could not save claim.');
                    }
                  }}
                  className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-2"
                >
                  <div className="text-xs font-medium text-[#e6ecf5]">Record Testable Adequacy Claim</div>
                  <input
                    type="text"
                    value={newArchClaim}
                    onChange={(e) => setNewArchClaim(e.target.value)}
                    placeholder="Adequacy or coverage claim..."
                    className="w-full px-2.5 py-1.5 rounded bg-[#141820] border border-[rgba(180,192,208,0.18)] text-xs text-[#e6ecf5] placeholder-[#6b778a]"
                  />
                  <input
                    type="text"
                    value={newArchFalsifier}
                    onChange={(e) => setNewArchFalsifier(e.target.value)}
                    placeholder="What counterexample would overturn this claim?"
                    className="w-full px-2.5 py-1.5 rounded bg-[#141820] border border-[rgba(180,192,208,0.18)] text-xs text-[#e6ecf5] placeholder-[#6b778a]"
                  />
                  <button
                    type="submit"
                    className="w-full py-1.5 rounded border border-[rgba(184,198,216,0.3)] bg-[#242b37] hover:bg-[#2c3442] text-[#e6ecf5] text-xs font-medium cursor-pointer"
                  >
                    Save Adequacy Claim
                  </button>
                </form>

                {govOverview.archRecords.map((rec) => (
                  <div key={rec.id} className="p-3 rounded-lg border border-[rgba(180,192,208,0.14)] bg-[#1b2029] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-[#6b778a] truncate">{rec.id}</span>
                      <span
                        className={
                          rec.status === 'FALSIFIED_BY_COUNTEREXAMPLE'
                            ? 'text-[#b85c5c] font-medium'
                            : 'text-[#6d9b85] font-medium'
                        }
                      >
                        {formatAuthorityLayer(rec.status)}
                      </span>
                    </div>
                    <p className="text-xs text-[#e6ecf5]">{rec.adequacy_claim}</p>
                    <p className="text-[11px] text-[#9aa6b8]">Falsifier: {rec.advance_falsification_condition}</p>
                    {rec.counterexample && (
                      <p className="text-[11px] text-[#b85c5c]">Counterexample: {rec.counterexample}</p>
                    )}
                    {rec.status === 'UNFALSIFIED' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await recordArchCounterexampleApi(
                              rec.id,
                              'Non-fit tragic witness (Zapffe/Ligotti) directly satisfies the advance falsification condition.'
                            );
                            setGovNotice('Recorded counterexample and flagged claim for revision.');
                            await refreshGovernance();
                          } catch (err: any) {
                            setGovNotice(err?.message || 'Counterexample recording failed.');
                          }
                        }}
                        className="w-full py-1 rounded border border-[rgba(184,92,92,0.36)] bg-[#2c1f22] hover:bg-[#38272b] text-[#e0a2a2] text-[11px] font-medium cursor-pointer"
                      >
                        Record Counterexample
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Embedded Right-Sidebar Philosophical Companion Dock */}
      {companionSlot}
    </aside>
  );
};

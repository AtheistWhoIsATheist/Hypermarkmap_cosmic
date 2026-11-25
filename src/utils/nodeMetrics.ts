/**
 * Node-Scoped Quantitative Metrics & Pluggable Metric Adapter Registry
 * (src/utils/nodeMetrics.ts)
 *
 * Pure, read-only extraction and sanitization layer for D3.js node analytics.
 * Never mutates GraphStore / Topology nodes, edges, or viewport state.
 */

import type { EpistemicTopologyNode, NodeCitation, NodeMetadataRecord } from '../types';
import type { GraphEdge, SourceDocument } from '../types/graph';

// ============================================================================
// 1. Read-Only Graph Context & Shared Types
// ============================================================================

export interface BundledEdgeLike {
  source: string;
  target: string;
  isCrossLink?: boolean;
}

export interface GraphAnalyticsContext {
  allNodesMap: Map<string, EpistemicTopologyNode>;
  edges: ReadonlyArray<GraphEdge>;
  documents: ReadonlyArray<SourceDocument>;
  bundledEdges?: ReadonlyArray<BundledEdgeLike>;
}

export type MetricChartKind = 'bar_donut' | 'comparative_bar' | 'trend_area_line';

export interface MetricAdapter<TSeries = unknown> {
  id: string;
  label: string;
  shortLabel: string;
  chartKind: MetricChartKind;
  description: string;
  extract: (node: EpistemicTopologyNode, ctx: GraphAnalyticsContext) => TSeries;
  sanitize: (raw: TSeries) => TSeries;
  isEmpty: (clean: TSeries) => boolean;
}

// ============================================================================
// 2. Metric Data Shapes
// ============================================================================

export interface ProvenanceCategoryDatum {
  key: 'citations' | 'ingestedDocs' | 'sourceSpans';
  label: string;
  shortLabel: string;
  value: number;
  color: string;
  sources: string[];
}

export interface CitationProvenanceSeries {
  items: ProvenanceCategoryDatum[];
  total: number;
}

export type WeightScoreOrigin = 'explicit' | 'derived' | 'unscored';

export interface EpistemicWeightDatum {
  key: 'voidWeight' | 'resonanceWeight' | 'evidenceDensity';
  label: string;
  shortLabel: string;
  value: number;
  corpusMean: number;
  corpusScoredCount: number;
  unscored: boolean;
  origin: WeightScoreOrigin;
  color: string;
  detail: string;
}

export interface EpistemicWeightSeries {
  items: EpistemicWeightDatum[];
  scoredDimensions: number;
  corpusSize: number;
}

export interface CitationYearPoint {
  year: number;
  count: number;
  cumulative: number;
  sources: string[];
}

export interface RelationDegreeDatum {
  relationType: string;
  label: string;
  inCount: number;
  outCount: number;
  total: number;
  inSources: string[];
  outTargets: string[];
}

export interface CitationRelationTrendSeries {
  citationYears: CitationYearPoint[];
  relationDegrees: RelationDegreeDatum[];
  totalDatedCitations: number;
  totalInEdges: number;
  totalOutEdges: number;
  defaultMode: 'years' | 'relations';
}

// ============================================================================
// 3. Deterministic Sanitization & Extraction Utilities
// ============================================================================

/**
 * Clamps a numeric candidate to [min, max]; returns null if missing or non-finite.
 */
export function sanitizeBoundedNumber(
  value: unknown,
  min: number,
  max: number
): number | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return Math.min(max, Math.max(min, value));
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim());
    if (!Number.isFinite(parsed)) return null;
    return Math.min(max, Math.max(min, parsed));
  }
  return null;
}

/**
 * Sanitizes non-negative integer counts.
 */
export function sanitizeCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

/**
 * Generic series sanitizer: filters invalid/NaN values and enforces numeric bounds.
 */
export function sanitizeSeries<T extends object>(
  rawSeries: ReadonlyArray<T>,
  numericKeys: Array<{ key: keyof T; min?: number; max?: number; fallback?: number }>
): T[] {
  if (!Array.isArray(rawSeries)) return [];
  const cleaned: T[] = [];

  for (const item of rawSeries) {
    if (!item || typeof item !== 'object') continue;
    const copy = { ...item };
    let valid = true;

    for (const spec of numericKeys) {
      const rawVal = copy[spec.key];
      const min = spec.min ?? -Number.MAX_SAFE_INTEGER;
      const max = spec.max ?? Number.MAX_SAFE_INTEGER;
      const bounded = sanitizeBoundedNumber(rawVal, min, max);
      if (bounded === null) {
        if (spec.fallback !== undefined) {
          copy[spec.key] = spec.fallback as T[keyof T];
        } else {
          valid = false;
          break;
        }
      } else {
        copy[spec.key] = bounded as T[keyof T];
      }
    }

    if (valid) {
      cleaned.push(copy);
    }
  }

  return cleaned;
}

/**
 * Extracts a publication year (1000..2100) from explicit citation.year or
 * parenthesized/standalone 4-digit years in sourceTitle / authorOrOrigin.
 */
export function extractPublicationYear(citation: NodeCitation): number | null {
  if (typeof citation.year === 'number' && Number.isFinite(citation.year)) {
    const y = Math.trunc(citation.year);
    if (y >= 1000 && y <= 2100) return y;
  }

  const candidates = [citation.sourceTitle, citation.authorOrOrigin, citation.quoteSnippet];
  for (const text of candidates) {
    if (typeof text !== 'string' || text.length === 0) continue;
    // Prefer parenthesized publication years like (1882), (1942), (1670)
    const parenMatch = text.match(/\((1\d{3}|20\d{2}|2100)(?:[–-]\d{2,4})?\)/);
    if (parenMatch) {
      const parsed = Number(parenMatch[1]);
      if (Number.isInteger(parsed) && parsed >= 1000 && parsed <= 2100) {
        return parsed;
      }
    }
    // Fallback to standalone 4-digit year token
    const tokenMatch = text.match(/\b(1[4-9]\d{2}|20\d{2})\b/);
    if (tokenMatch) {
      const parsed = Number(tokenMatch[1]);
      if (Number.isInteger(parsed) && parsed >= 1000 && parsed <= 2100) {
        return parsed;
      }
    }
  }

  return null;
}

/**
 * Reads a numeric metadata value by matching normalized label aliases.
 */
function readMetadataNumeric(
  metadata: EpistemicTopologyNode['metadata'],
  aliases: string[]
): number | null {
  if (!metadata) return null;
  const normalizedAliases = new Set(aliases.map((a) => a.toLowerCase().replace(/[^a-z0-9]/g, '')));

  if (Array.isArray(metadata)) {
    for (const rec of metadata as NodeMetadataRecord[]) {
      if (!rec || typeof rec.label !== 'string') continue;
      const normKey = rec.label.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normalizedAliases.has(normKey)) {
        return sanitizeBoundedNumber(rec.value, 0, 1);
      }
    }
    return null;
  }

  for (const [key, val] of Object.entries(metadata)) {
    const normKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalizedAliases.has(normKey)) {
      return sanitizeBoundedNumber(val, 0, 1);
    }
  }

  return null;
}

const WARRANT_WEIGHT_MAP: Record<string, number> = {
  W0: 0.1,
  W1: 0.25,
  W2: 0.45,
  W3: 0.65,
  W4: 0.85,
  W5: 1.0
};

/**
 * Resolves an epistemic weight (0.0-1.0) with strict NaN/missing guards.
 * For `evidenceDensity`, falls back to a deterministic evidence-backed score ONLY
 * when grounded evidence (`citations`, `sourceSpans`, or `warrant`) is present and
 * no explicit property was given (explicit `NaN` stays strictly `unscored`).
 */
function resolveNodeWeight(
  node: EpistemicTopologyNode,
  key: 'voidWeight' | 'resonanceWeight' | 'evidenceDensity'
): { value: number; unscored: boolean; origin: WeightScoreOrigin; detail: string } {
  const hasExplicitOwn = Object.prototype.hasOwnProperty.call(node, key) && node[key] !== undefined;
  const direct = sanitizeBoundedNumber(node[key], 0, 1);

  if (direct !== null) {
    return {
      value: direct,
      unscored: false,
      origin: 'explicit',
      detail: 'Explicit node weight'
    };
  }

  // If the caller explicitly passed NaN or invalid value on the node, mark unscored immediately
  if (hasExplicitOwn) {
    return {
      value: 0,
      unscored: true,
      origin: 'unscored',
      detail: 'Invalid or non-finite weight (defaulted to 0)'
    };
  }

  const aliases =
    key === 'voidWeight'
      ? ['voidWeight', 'void_weight', 'Void Weight']
      : key === 'resonanceWeight'
      ? ['resonanceWeight', 'resonance_weight', 'Resonance Weight']
      : ['evidenceDensity', 'evidence_density', 'Evidence Density'];

  const metaVal = readMetadataNumeric(node.metadata, aliases);
  if (metaVal !== null) {
    return {
      value: metaVal,
      unscored: false,
      origin: 'explicit',
      detail: 'Explicit metadata weight'
    };
  }

  // Transparent grounded derivation for evidenceDensity when actual evidence exists
  if (key === 'evidenceDensity') {
    const citCount = Array.isArray(node.citations) ? node.citations.length : 0;
    const spanCount = Array.isArray(node.sourceSpans) ? node.sourceSpans.length : 0;
    const warrantKey = typeof node.warrant === 'string' ? node.warrant.trim().toUpperCase() : '';
    const warrantScore = WARRANT_WEIGHT_MAP[warrantKey];

    if (citCount > 0 || spanCount > 0 || warrantScore !== undefined) {
      // Weighted composite bounded strictly to [0, 1]:
      // citations saturate at 5 (45%), source spans saturate at 4 (35%), warrant contributes 20%
      const citPart = Math.min(1, citCount / 5) * 0.45;
      const spanPart = Math.min(1, spanCount / 4) * 0.35;
      const warrantPart = (warrantScore ?? 0) * 0.2;
      const raw = Math.min(1, Math.max(0, Number((citPart + spanPart + warrantPart).toFixed(3))));
      const parts: string[] = [];
      if (citCount > 0) parts.push(`${citCount} citation${citCount === 1 ? '' : 's'}`);
      if (spanCount > 0) parts.push(`${spanCount} span${spanCount === 1 ? '' : 's'}`);
      if (warrantScore !== undefined) parts.push(`warrant ${warrantKey}`);

      return {
        value: raw,
        unscored: false,
        origin: 'derived',
        detail: `Derived from ${parts.join(', ')}`
      };
    }
  }

  return {
    value: 0,
    unscored: true,
    origin: 'unscored',
    detail: 'Unscored (no weight recorded)'
  };
}

function formatRelationLabel(rel: string): string {
  const cleaned = rel.trim().replace(/[_-]+/g, ' ');
  if (!cleaned) return 'Related';
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

// ============================================================================
// 4. Built-In Metric Adapters
// ============================================================================

export const citationProvenanceAdapter: MetricAdapter<CitationProvenanceSeries> = {
  id: 'citation_provenance',
  label: 'Citation & Provenance',
  shortLabel: 'Provenance',
  chartKind: 'bar_donut',
  description: 'Counts of primary citations, ingested document references, and grounded verbatim source spans.',

  extract(node, ctx) {
    const citations = Array.isArray(node.citations) ? node.citations : [];
    const spans = Array.isArray(node.sourceSpans) ? node.sourceSpans : [];

    // 1. Primary citations
    const citationSources = citations.map((c) => {
      const title = c.sourceTitle?.trim() || 'Untitled citation';
      return c.authorOrOrigin ? `${c.authorOrOrigin} — ${title}` : title;
    });

    // 2. Grounded source spans (direct spans + unique citation.sourceSpanId references)
    const spanIdSet = new Set<string>();
    const spanSources: string[] = [];
    for (const span of spans) {
      const id = span.spanId || `${span.fileName}:${span.lineStart ?? 0}`;
      if (!spanIdSet.has(id)) {
        spanIdSet.add(id);
        const loc =
          span.pageNumber !== undefined
            ? `p.${span.pageNumber}`
            : span.lineStart !== undefined
            ? `L${span.lineStart}`
            : span.locationStatus;
        spanSources.push(`${span.fileName || 'Source'} (${loc})`);
      }
    }
    for (const cit of citations) {
      if (cit.sourceSpanId && !spanIdSet.has(cit.sourceSpanId)) {
        spanIdSet.add(cit.sourceSpanId);
        spanSources.push(`${cit.sourceTitle || cit.sourceSpanId}`);
      }
    }

    // 3. Linked ingested document references
    const docNameById = new Map<string, string>();
    const knownDocNames = new Set<string>();
    for (const doc of ctx.documents) {
      if (doc.id) docNameById.set(doc.id, doc.fileName || doc.id);
      if (doc.fileName) knownDocNames.add(doc.fileName);
    }

    const linkedDocRefs = new Map<string, string>();
    const registerDocRef = (docId?: string, fileName?: string) => {
      const key = docId || fileName;
      if (!key) return;
      const label = (docId && docNameById.get(docId)) || fileName || docId || '';
      if (label && !linkedDocRefs.has(key)) {
        linkedDocRefs.set(key, label);
      }
    };

    if (node.documentId) {
      registerDocRef(node.documentId, node.sourceFile);
    } else if (node.sourceFile && (node.isIngested || knownDocNames.has(node.sourceFile) || node.nodeKind !== undefined)) {
      registerDocRef(undefined, node.sourceFile);
    }

    for (const span of spans) {
      registerDocRef(span.documentId, span.fileName);
    }

    // Also count adjacent ingested document hubs connected via GraphEdge
    for (const edge of ctx.edges) {
      if (edge.source !== node.id && edge.target !== node.id) continue;
      const neighborId = edge.source === node.id ? edge.target : edge.source;
      const neighbor = ctx.allNodesMap.get(neighborId);
      if (neighbor && (neighbor.nodeKind === 'document-hub' || neighbor.documentId)) {
        registerDocRef(neighbor.documentId || neighbor.id, neighbor.sourceFile || neighbor.title);
      }
    }

    const items: ProvenanceCategoryDatum[] = [
      {
        key: 'citations',
        label: 'Primary Citations',
        shortLabel: 'Citations',
        value: citations.length,
        color: '#22d3ee',
        sources: citationSources
      },
      {
        key: 'ingestedDocs',
        label: 'Ingested Docs',
        shortLabel: 'Docs',
        value: linkedDocRefs.size,
        color: '#34d399',
        sources: Array.from(linkedDocRefs.values())
      },
      {
        key: 'sourceSpans',
        label: 'Grounded Spans',
        shortLabel: 'Spans',
        value: spanIdSet.size,
        color: '#a78bfa',
        sources: spanSources
      }
    ];

    const total = items.reduce((acc, item) => acc + item.value, 0);
    return { items, total };
  },

  sanitize(raw) {
    const items = sanitizeSeries(raw.items, [
      { key: 'value', min: 0, max: 100000, fallback: 0 }
    ]).map((d) => ({
      ...d,
      value: sanitizeCount(d.value),
      sources: Array.isArray(d.sources) ? d.sources.filter((s) => typeof s === 'string') : []
    }));

    const total = items.reduce((acc, d) => acc + d.value, 0);
    return { items, total };
  },

  isEmpty(clean) {
    return !clean || clean.total <= 0;
  }
};

export const epistemicWeightsAdapter: MetricAdapter<EpistemicWeightSeries> = {
  id: 'epistemic_weights',
  label: 'Epistemic Weight Profile',
  shortLabel: 'Weights',
  chartKind: 'comparative_bar',
  description: 'Normalized (0.0–1.0) void, resonance, and evidence density weights compared against the corpus mean.',

  extract(node, ctx) {
    const specs: Array<{
      key: 'voidWeight' | 'resonanceWeight' | 'evidenceDensity';
      label: string;
      shortLabel: string;
      color: string;
    }> = [
      { key: 'voidWeight', label: 'Void Weight', shortLabel: 'Void', color: '#818cf8' },
      { key: 'resonanceWeight', label: 'Resonance Weight', shortLabel: 'Resonance', color: '#22d3ee' },
      { key: 'evidenceDensity', label: 'Evidence Density', shortLabel: 'Evidence', color: '#34d399' }
    ];

    const corpusNodes = Array.from(ctx.allNodesMap.values());
    const effectiveCorpus = corpusNodes.length > 0 ? corpusNodes : [node];

    const items: EpistemicWeightDatum[] = specs.map((spec) => {
      const resolved = resolveNodeWeight(node, spec.key);

      let sum = 0;
      let scoredCount = 0;
      for (const candidate of effectiveCorpus) {
        const res = resolveNodeWeight(candidate, spec.key);
        if (!res.unscored) {
          sum += res.value;
          scoredCount += 1;
        }
      }

      const corpusMean = scoredCount > 0 ? Number((sum / scoredCount).toFixed(3)) : 0;

      return {
        key: spec.key,
        label: spec.label,
        shortLabel: spec.shortLabel,
        value: resolved.value,
        corpusMean,
        corpusScoredCount: scoredCount,
        unscored: resolved.unscored,
        origin: resolved.origin,
        color: spec.color,
        detail: resolved.detail
      };
    });

    const scoredDimensions = items.filter((d) => !d.unscored).length;
    return {
      items,
      scoredDimensions,
      corpusSize: effectiveCorpus.length
    };
  },

  sanitize(raw) {
    const items = sanitizeSeries(raw.items, [
      { key: 'value', min: 0, max: 1, fallback: 0 },
      { key: 'corpusMean', min: 0, max: 1, fallback: 0 },
      { key: 'corpusScoredCount', min: 0, max: 1000000, fallback: 0 }
    ]);

    return {
      items,
      scoredDimensions: items.filter((d) => !d.unscored).length,
      corpusSize: sanitizeCount(raw.corpusSize)
    };
  },

  isEmpty(clean) {
    // Always render the 3-axis comparative chart with explicit "unscored" tags when weights are absent,
    // only returning empty if items array itself is malformed/empty.
    return !clean || !Array.isArray(clean.items) || clean.items.length === 0;
  }
};

export const citationRelationTrendAdapter: MetricAdapter<CitationRelationTrendSeries> = {
  id: 'citation_relation_trend',
  label: 'Citation & Relation Trend',
  shortLabel: 'Trends',
  chartKind: 'trend_area_line',
  description: 'Temporal distribution of dated citations by publication year and directional edge degree by relation type.',

  extract(node, ctx) {
    // 1. Publication year distribution from node citations
    const citations = Array.isArray(node.citations) ? node.citations : [];
    const yearMap = new Map<number, string[]>();

    for (const cit of citations) {
      const year = extractPublicationYear(cit);
      if (year === null) continue;
      const list = yearMap.get(year) ?? [];
      const title = cit.sourceTitle?.trim() || 'Citation';
      list.push(cit.authorOrOrigin ? `${cit.authorOrOrigin}: ${title}` : title);
      yearMap.set(year, list);
    }

    const sortedYears = Array.from(yearMap.keys()).sort((a, b) => a - b);
    let runningTotal = 0;
    const citationYears: CitationYearPoint[] = sortedYears.map((year) => {
      const sources = yearMap.get(year) ?? [];
      runningTotal += sources.length;
      return {
        year,
        count: sources.length,
        cumulative: runningTotal,
        sources
      };
    });

    // 2. Relational degree grouped by relationType (inEdges vs outEdges)
    // Deduplicate across GraphEdges, tree hierarchy, and connectedNodeIds
    const seenDirected = new Set<string>();
    const relBuckets = new Map<
      string,
      { inSources: string[]; outTargets: string[] }
    >();

    const getNodeLabel = (id: string) => ctx.allNodesMap.get(id)?.title || id;

    const recordEdge = (sourceId: string, targetId: string, relationType: string) => {
      if (sourceId !== node.id && targetId !== node.id) return;
      if (sourceId === targetId) return;
      const normType = (relationType || 'references').trim().toLowerCase();
      const dedupeKey = `${sourceId}->${targetId}::${normType}`;
      if (seenDirected.has(dedupeKey)) return;
      seenDirected.add(dedupeKey);

      let bucket = relBuckets.get(normType);
      if (!bucket) {
        bucket = { inSources: [], outTargets: [] };
        relBuckets.set(normType, bucket);
      }

      if (targetId === node.id) {
        bucket.inSources.push(getNodeLabel(sourceId));
      } else if (sourceId === node.id) {
        bucket.outTargets.push(getNodeLabel(targetId));
      }
    };

    // 2a. Explicit directed GraphEdges (ingested + custom)
    for (const edge of ctx.edges) {
      if (!edge || !edge.source || !edge.target) continue;
      recordEdge(edge.source, edge.target, edge.relationType || 'references');
    }

    // 2b. Hierarchical parent -> child relations from allNodesMap
    for (const candidate of ctx.allNodesMap.values()) {
      if (!Array.isArray(candidate.children)) continue;
      for (const child of candidate.children) {
        if (!child?.id) continue;
        if (candidate.id === node.id || child.id === node.id) {
          recordEdge(candidate.id, child.id, 'contains');
        }
      }
    }

    // 2c. Lateral connectedNodeIds (only add if no explicit edge already links the pair)
    const pairAlreadyLinked = (a: string, b: string): boolean => {
      for (const k of seenDirected) {
        if (k.startsWith(`${a}->${b}::`) || k.startsWith(`${b}->${a}::`)) {
          return true;
        }
      }
      return false;
    };

    if (Array.isArray(node.connectedNodeIds)) {
      for (const targetId of node.connectedNodeIds) {
        if (!targetId || targetId === node.id) continue;
        if (!pairAlreadyLinked(node.id, targetId)) {
          recordEdge(node.id, targetId, 'references');
        }
      }
    }

    // Also detect inbound connectedNodeIds pointing to this node
    for (const candidate of ctx.allNodesMap.values()) {
      if (candidate.id === node.id || !Array.isArray(candidate.connectedNodeIds)) continue;
      if (candidate.connectedNodeIds.includes(node.id) && !pairAlreadyLinked(candidate.id, node.id)) {
        recordEdge(candidate.id, node.id, 'references');
      }
    }

    const relationDegrees: RelationDegreeDatum[] = Array.from(relBuckets.entries())
      .map(([relationType, bucket]) => ({
        relationType,
        label: formatRelationLabel(relationType),
        inCount: bucket.inSources.length,
        outCount: bucket.outTargets.length,
        total: bucket.inSources.length + bucket.outTargets.length,
        inSources: bucket.inSources,
        outTargets: bucket.outTargets
      }))
      .sort((a, b) => b.total - a.total || a.relationType.localeCompare(b.relationType));

    const totalInEdges = relationDegrees.reduce((acc, d) => acc + d.inCount, 0);
    const totalOutEdges = relationDegrees.reduce((acc, d) => acc + d.outCount, 0);

    return {
      citationYears,
      relationDegrees,
      totalDatedCitations: runningTotal,
      totalInEdges,
      totalOutEdges,
      defaultMode: citationYears.length > 0 ? 'years' : 'relations'
    };
  },

  sanitize(raw) {
    const citationYears = sanitizeSeries(raw.citationYears, [
      { key: 'year', min: 1000, max: 2100 },
      { key: 'count', min: 0, max: 100000, fallback: 0 },
      { key: 'cumulative', min: 0, max: 100000, fallback: 0 }
    ]);

    const relationDegrees = sanitizeSeries(raw.relationDegrees, [
      { key: 'inCount', min: 0, max: 100000, fallback: 0 },
      { key: 'outCount', min: 0, max: 100000, fallback: 0 },
      { key: 'total', min: 0, max: 200000, fallback: 0 }
    ]);

    const totalDatedCitations = citationYears.reduce((acc, p) => acc + p.count, 0);
    const totalInEdges = relationDegrees.reduce((acc, d) => acc + d.inCount, 0);
    const totalOutEdges = relationDegrees.reduce((acc, d) => acc + d.outCount, 0);

    return {
      citationYears,
      relationDegrees,
      totalDatedCitations,
      totalInEdges,
      totalOutEdges,
      defaultMode: citationYears.length > 0 ? 'years' : 'relations'
    };
  },

  isEmpty(clean) {
    if (!clean) return true;
    return clean.citationYears.length === 0 && clean.relationDegrees.length === 0;
  }
};

// ============================================================================
// 5. Extensible METRIC_ADAPTERS Registry
// ============================================================================

export type BuiltInMetricId =
  | 'citation_provenance'
  | 'epistemic_weights'
  | 'citation_relation_trend';

export const METRIC_ADAPTERS: Record<string, MetricAdapter<any>> = {
  citation_provenance: citationProvenanceAdapter,
  epistemic_weights: epistemicWeightsAdapter,
  citation_relation_trend: citationRelationTrendAdapter
};

export const BUILT_IN_METRIC_ORDER: BuiltInMetricId[] = [
  'citation_provenance',
  'epistemic_weights',
  'citation_relation_trend'
];

/**
 * Registers an additional pluggable epistemic metric adapter at runtime without
 * refactoring the chart container.
 */
export function registerMetricAdapter<TSeries>(adapter: MetricAdapter<TSeries>): void {
  if (!adapter || !adapter.id) {
    throw new Error('MetricAdapter must define a non-empty id.');
  }
  METRIC_ADAPTERS[adapter.id] = adapter;
}

/**
 * Returns all currently registered metric adapters in stable display order.
 */
export function getMetricAdapters(): MetricAdapter<any>[] {
  const ordered: MetricAdapter<any>[] = [];
  const seen = new Set<string>();

  for (const id of BUILT_IN_METRIC_ORDER) {
    if (METRIC_ADAPTERS[id]) {
      ordered.push(METRIC_ADAPTERS[id]);
      seen.add(id);
    }
  }

  for (const [id, adapter] of Object.entries(METRIC_ADAPTERS)) {
    if (!seen.has(id)) {
      ordered.push(adapter);
    }
  }

  return ordered;
}

/**
 * Executes the full extract -> sanitize -> empty-check pipeline for a focused node.
 */
export function evaluateNodeMetric<TSeries>(
  adapterId: string,
  node: EpistemicTopologyNode | null,
  ctx: GraphAnalyticsContext
): { adapter: MetricAdapter<TSeries> | null; data: TSeries | null; isEmpty: boolean } {
  const adapter = (METRIC_ADAPTERS[adapterId] as MetricAdapter<TSeries> | undefined) ?? null;
  if (!adapter || !node) {
    return { adapter, data: null, isEmpty: true };
  }

  const raw = adapter.extract(node, ctx);
  const clean = adapter.sanitize(raw);
  const empty = adapter.isEmpty(clean);
  return { adapter, data: clean, isEmpty: empty };
}

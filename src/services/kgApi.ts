/**
 * Typed Client for Closed v1.0.0 SQLite Knowledge Graph REST API (/api/kg/*)
 * Plus non-destructive Canvas graph adapter & >1,500-node community super-node aggregator.
 */

import type {
  KgAuditReport,
  KgDiscourseEdgeRecord,
  KgEdgeRecord,
  KgGraphPayload,
  KgNodeRecord,
  KgNodeType,
  KgQuoteRecord,
  KgSearchSpanHit,
  KgSpanContextResponse
} from '../../shared/kgTypes';
import type { GraphEdge, GraphNode, CanonicalSystemStage, CanonicalThematicGroup } from '../types/graph';

// Okabe-Ito-inspired colorblind-safe high-contrast palette tuned for #0B0E14 obsidian
export const KG_NODE_TYPE_PALETTE: Record<KgNodeType, { hex: string; label: string; shape: string }> = {
  thinker: { hex: '#56B4E9', label: 'Thinker (53 Voices)', shape: '●' },
  text: { hex: '#009E73', label: 'Primary Work', shape: '■' },
  concept: { hex: '#CC79A7', label: 'Concept / Chamber', shape: '◆' },
  position: { hex: '#0072B2', label: 'Position / Axiom', shape: '▲' },
  aporia: { hex: '#E69F00', label: 'Aporia / Confrontation', shape: '✦' },
  tradition: { hex: '#D55E00', label: 'Tradition Hub', shape: '⬢' },
  distinction: { hex: '#F0E442', label: 'vΩ Distinction', shape: '◇' },
  term: { hex: '#2DD4BF', label: 'Technical Term', shape: '○' },
  quote: { hex: '#94A3B8', label: 'Verified Quote', shape: '❝' },
  argument: { hex: '#818CF8', label: 'Argument', shape: '▸' },
  edition: { hex: '#64748B', label: 'Edition', shape: '▪' },
  source: { hex: '#F8FAFC', label: 'Registered Source', shape: '◉' }
};

export interface FetchKgGraphOptions {
  includeWikiVault?: boolean;
  includeLayerB?: boolean;
  includeQuotes?: boolean;
  signal?: AbortSignal;
}

export async function fetchKgGraph(options: FetchKgGraphOptions = {}): Promise<KgGraphPayload> {
  const qs = new URLSearchParams();
  if (options.includeWikiVault) qs.set('includeWikiVault', '1');
  if (options.includeLayerB) qs.set('includeLayerB', '1');
  if (options.includeQuotes) qs.set('includeQuotes', '1');
  const res = await fetch(`/api/kg/graph?${qs.toString()}`, { signal: options.signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch knowledge graph (${res.status})`);
  }
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('Knowledge graph endpoint returned non-JSON payload. Check server startup status.');
  }
  return (await res.json()) as KgGraphPayload;
}

export async function fetchKgSpanContext(
  sourceId: string,
  start: number,
  end: number,
  signal?: AbortSignal
): Promise<KgSpanContextResponse> {
  const qs = new URLSearchParams({
    sourceId,
    start: String(start),
    end: String(end)
  });
  const res = await fetch(`/api/kg/span?${qs.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(`Failed to load verified source span (${res.status})`);
  }
  return (await res.json()) as KgSpanContextResponse;
}

export async function searchKgSpansApi(
  query: string,
  limit = 30,
  signal?: AbortSignal
): Promise<{ query: string; count: number; hits: KgSearchSpanHit[] }> {
  const qs = new URLSearchParams({ q: query, limit: String(limit) });
  const res = await fetch(`/api/kg/search?${qs.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(`Span search failed (${res.status})`);
  }
  return (await res.json()) as { query: string; count: number; hits: KgSearchSpanHit[] };
}

export async function fetchKgAudit(signal?: AbortSignal): Promise<KgAuditReport> {
  const res = await fetch('/api/kg/audit', { signal });
  if (!res.ok) {
    throw new Error(`Audit ledger fetch failed (${res.status})`);
  }
  return (await res.json()) as KgAuditReport;
}

export interface KgNodeDetailResponse {
  node: KgNodeRecord;
  edges: KgEdgeRecord[];
  quotes: KgQuoteRecord[];
  neighbor_nodes: KgNodeRecord[];
}

export async function fetchKgNodeDetail(
  nodeId: string,
  signal?: AbortSignal
): Promise<KgNodeDetailResponse> {
  const res = await fetch(`/api/kg/node/${encodeURIComponent(nodeId)}`, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch knowledge graph node (${res.status})`);
  }
  return (await res.json()) as KgNodeDetailResponse;
}

export async function ingestKgMarkdownFile(params: {
  filename: string;
  contentText: string;
  mediaType?: string;
}): Promise<{
  source: { id: string; filename: string; sha256: string };
  already_ingested: boolean;
  nodes_count: number;
  edges_count: number;
  quotes_count: number;
  duplicate_occurrences_merged: number;
}> {
  const res = await fetch('/api/kg/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: params.filename,
      mediaType: params.mediaType || 'text/markdown+markmap',
      contentText: params.contentText
    })
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: 'Ingestion failed' }));
    throw new Error(errBody.error || `Ingestion failed (${res.status})`);
  }
  return res.json();
}

export async function rebuildKgDerivedGraph(): Promise<{
  status: string;
  rebuilt_sources: number;
  total_nodes: number;
  total_edges: number;
  total_discourse_edges: number;
  total_quotes: number;
}> {
  const res = await fetch('/api/kg/rebuild', { method: 'POST' });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: 'Rebuild failed' }));
    throw new Error(errBody.error || `Rebuild failed (${res.status})`);
  }
  return res.json();
}

function mapChamberToStage(chamber: string | null): CanonicalSystemStage {
  if (!chamber) return 'Stage I: Ontological Groundlessness';
  if (chamber.startsWith('1.')) return 'Stage I: Ontological Groundlessness';
  if (chamber.startsWith('2.')) return 'Stage II: Deconstructive Dissolution';
  if (chamber.startsWith('3.')) return 'Stage III: Apophatic Liminality';
  if (chamber.startsWith('4.')) return 'Stage IV: Transcendent Presence';
  if (chamber.startsWith('5.')) return 'Stage V: Praxis & Epistemic Synthesis';
  return 'Unclassified / Pending Review';
}

function mapCrossCutToTheme(crossCut: string | null, type: KgNodeType): CanonicalThematicGroup {
  if (crossCut?.startsWith('T1')) return 'Nihilistic Pivot';
  if (crossCut?.startsWith('T2')) return 'Phenomenological Void';
  if (crossCut?.startsWith('T6')) return 'Apophatic Dynamics';
  if (crossCut?.startsWith('T13')) return 'Epistemic Architecture';
  if (type === 'thinker' || type === 'tradition') return 'Historical Lineage';
  if (type === 'aporia') return 'Nihilistic Pivot';
  return 'Epistemic Architecture';
}

function mapKgTypeToNodeKind(type: KgNodeType): GraphNode['nodeKind'] {
  switch (type) {
    case 'source':
      return 'document-hub';
    case 'tradition':
      return 'section';
    case 'quote':
      return 'passage';
    case 'position':
    case 'argument':
    case 'aporia':
      return 'proposition';
    default:
      return 'concept';
  }
}

export interface AdaptedCanvasGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  kgNodeById: Map<string, KgNodeRecord>;
  kgEdgeById: Map<string, KgEdgeRecord>;
  kgDiscourseById: Map<string, KgDiscourseEdgeRecord>;
  isAggregatedOverBudget: boolean;
  totalBeforeCap: number;
}

/**
 * Converts a SQLite KgGraphPayload into Canvas GraphNode/GraphEdge structures
 * while enforcing the 1,500-node Canvas budget via clickable community super-nodes.
 */
export function adaptKgPayloadToCanvasGraph(
  payload: KgGraphPayload,
  options: {
    showIsolatedNodes: boolean;
    includeLayerB: boolean;
    expandedCommunityIds: Set<number>;
    nodeBudget?: number;
  }
): AdaptedCanvasGraph {
  const budget = options.nodeBudget ?? 1500;
  const kgNodeById = new Map<string, KgNodeRecord>();
  const kgEdgeById = new Map<string, KgEdgeRecord>();
  const kgDiscourseById = new Map<string, KgDiscourseEdgeRecord>();

  for (const n of payload.nodes) kgNodeById.set(n.id, n);
  for (const e of payload.edges) kgEdgeById.set(e.id, e);
  for (const d of payload.discourse_edges) kgDiscourseById.set(d.id, d);

  // Filter isolated (degree 0) nodes if user toggled them off
  const filteredKgNodes = options.showIsolatedNodes
    ? payload.nodes
    : payload.nodes.filter((n) => n.degree > 0 || n.type === 'source');

  const totalBeforeCap = filteredKgNodes.length;
  const isAggregatedOverBudget = totalBeforeCap > budget;

  // Build adjacency for connectedNodeIds
  const connectedMap = new Map<string, Set<string>>();
  for (const e of payload.edges) {
    if (!connectedMap.has(e.from)) connectedMap.set(e.from, new Set());
    if (!connectedMap.has(e.to)) connectedMap.set(e.to, new Set());
    connectedMap.get(e.from)!.add(e.to);
    connectedMap.get(e.to)!.add(e.from);
  }

  let activeNodes: KgNodeRecord[] = filteredKgNodes;
  const superNodes: GraphNode[] = [];
  const collapsedToSuper = new Map<string, string>();

  const communityById = new Map(
    payload.insights.communities.map((c) => [c.community_id, c])
  );

  if (isAggregatedOverBudget) {
    // Keep top hub nodes + expanded communities; fold remaining communities into super-nodes
    const byComm = new Map<number, KgNodeRecord[]>();
    for (const n of filteredKgNodes) {
      const c = n.community_id ?? 0;
      if (!byComm.has(c)) byComm.set(c, []);
      byComm.get(c)!.push(n);
    }

    const kept: KgNodeRecord[] = [];
    for (const [commId, members] of byComm.entries()) {
      if (options.expandedCommunityIds.has(commId) || members.length <= 12) {
        kept.push(...members);
      } else {
        const superId = `super_comm_${commId}`;
        const commInfo = communityById.get(commId);
        const lead = members[0];
        for (const m of members) collapsedToSuper.set(m.id, superId);

        superNodes.push({
          id: superId,
          hash: superId,
          label: `${commInfo?.label || `Community ${commId + 1}`} (+${members.length})`,
          title: `${commInfo?.label || `Community ${commId + 1}`} (${members.length} nodes)`,
          nodeKind: 'document-hub',
          sourceFile: payload.sources[0]?.filename || 'Journal314 SQLite',
          mimeType: 'text/markdown',
          content: `Aggregated community super-node (${members.length} members). Click to expand this community on Canvas.`,
          description: `Community C${commId + 1} · ${members.length} nodes (click to expand)`,
          systemStage: mapChamberToStage(lead?.chamber_label || null),
          thematicGroup: mapCrossCutToTheme(lead?.thematic_cross_cut || null, 'concept'),
          processingMode: 'SEMANTICALLY_ENRICHED',
          confidenceStatus: 'source-explicit',
          citations: [],
          metadata: {
            isCommunitySuperNode: true,
            communityId: commId,
            community_id: commId,
            memberCount: members.length,
            part: commInfo?.dominant_part || 'Cross-Part',
            tradition: commInfo?.dominant_tradition || 'Mixed',
            degree: members.reduce((a, b) => a + b.degree, 0),
            betweenness: Math.max(...members.map((m) => m.betweenness))
          },
          connectedNodeIds: [],
          createdAt: Date.now(),
          level: 1,
          type: 'major_hub',
          color: '#009E73',
          glowColor: '#009E73',
          radius: Math.min(28, 14 + Math.log2(members.length + 1) * 2.5),
          isIngested: true,
          documentId: payload.sources[0]?.id
        });
      }
    }
    activeNodes = kept.slice(0, Math.max(200, budget - superNodes.length));
  }

  const activeIdSet = new Set(activeNodes.map((n) => n.id));
  const sourceNameById = new Map(payload.sources.map((s) => [s.id, s.filename]));

  const adaptedNodes: GraphNode[] = activeNodes.map((n) => {
    const palette = KG_NODE_TYPE_PALETTE[n.type] || KG_NODE_TYPE_PALETTE.concept;
    const sourceFilename = sourceNameById.get(n.source_id) || 'Journal314 Corpus';
    const baseRadius =
      n.type === 'source'
        ? 20
        : n.type === 'tradition'
        ? 16
        : n.type === 'thinker'
        ? 13
        : n.type === 'concept' || n.type === 'aporia'
        ? 11
        : n.type === 'quote'
        ? 6
        : 9;

    const metaRecord: Record<string, string | number | boolean> = {
      kgNodeType: n.type,
      kgLayer: n.layer,
      part: n.part_label || 'Cross-Part',
      tradition: n.tradition_label || 'Unassigned',
      thematicCrossCut: n.thematic_cross_cut || 'General',
      chamber: n.chamber_label || 'Unassigned',
      communityId: n.community_id ?? 0,
      communityLabel:
        communityById.get(n.community_id ?? 0)?.label ||
        `C${(n.community_id ?? 0) + 1}`,
      degree: n.degree,
      betweenness: n.betweenness,
      clustering: n.clustering,
      sourceId: n.source_id,
      charStart: n.char_start,
      charEnd: n.char_end,
      headingPath: n.heading_path.join(' › ')
    };
    if (n.metadata.excerpted_fragment === true) {
      metaRecord.excerptedFragment = true;
    }
    if (n.metadata.truncated_in_export === true) {
      metaRecord.truncatedInExport = true;
    }

    return {
      id: n.id,
      hash: n.id,
      label: n.label,
      title: n.label,
      nodeKind: mapKgTypeToNodeKind(n.type),
      sourceFile: sourceFilename,
      mimeType: 'text/markdown',
      content: n.subtitle || n.label,
      description: n.subtitle || `${palette.label} · ${n.part_label || n.layer}`,
      systemStage: mapChamberToStage(n.chamber_label),
      thematicGroup: mapCrossCutToTheme(n.thematic_cross_cut, n.type),
      processingMode: 'SEMANTICALLY_ENRICHED',
      confidenceStatus: 'source-explicit',
      sourceSpans: [
        {
          spanId: `span:${n.id}`,
          documentId: n.source_id,
          versionId: n.schema_version,
          fileName: sourceFilename,
          headingPath: n.heading_path,
          charStart: n.char_start,
          charEnd: n.char_end,
          locationStatus: n.char_end > n.char_start ? 'exact' : 'unavailable',
          verbatimText: n.label
        }
      ],
      citations: [],
      metadata: metaRecord,
      connectedNodeIds: Array.from(connectedMap.get(n.id) || []),
      createdAt: Date.now(),
      level: n.type === 'source' ? 0 : n.type === 'tradition' || n.type === 'thinker' ? 1 : 2,
      type: n.type === 'aporia' ? 'paradox' : n.type === 'quote' ? 'quote' : n.type,
      color: palette.hex,
      glowColor: palette.hex,
      radius: baseRadius,
      warrant: n.type === 'quote' || n.type === 'thinker' ? 'W4' : 'W3',
      epistemicStatus: n.type === 'aporia' ? 'disputed' : 'supported',
      isIngested: true,
      documentId: n.source_id
    };
  });

  const allNodes = [...superNodes, ...adaptedNodes];
  const validIds = new Set(allNodes.map((n) => n.id));
  const adaptedEdges: GraphEdge[] = [];
  const seenEdgeKeys = new Set<string>();

  for (const e of payload.edges) {
    const src = activeIdSet.has(e.from) ? e.from : collapsedToSuper.get(e.from);
    const tgt = activeIdSet.has(e.to) ? e.to : collapsedToSuper.get(e.to);
    if (!src || !tgt || src === tgt || !validIds.has(src) || !validIds.has(tgt)) continue;
    const dedup = `A|${e.id}|${src}|${tgt}`;
    if (seenEdgeKeys.has(dedup)) continue;
    seenEdgeKeys.add(dedup);
    adaptedEdges.push({
      id: e.id,
      source: src,
      target: tgt,
      relationType: e.type,
      edgeCategory:
        e.status === 'editorial'
          ? 'proposed'
          : e.status === 'textual'
          ? 'philosophical'
          : 'structural',
      confidenceStatus:
        e.status === 'textual'
          ? 'source-explicit'
          : e.status === 'inferential'
          ? 'strongly-supported-inference'
          : 'tentative-interpretation',
      label: `${e.type} (${e.status})`,
      weight: e.confidence
    });
  }

  if (options.includeLayerB) {
    for (const d of payload.discourse_edges) {
      const src = activeIdSet.has(d.from) ? d.from : collapsedToSuper.get(d.from);
      const tgt = activeIdSet.has(d.to) ? d.to : collapsedToSuper.get(d.to);
      if (!src || !tgt || src === tgt || !validIds.has(src) || !validIds.has(tgt)) continue;
      const dedup = `B|${d.id}|${src}|${tgt}`;
      if (seenEdgeKeys.has(dedup)) continue;
      seenEdgeKeys.add(dedup);
      adaptedEdges.push({
        id: d.id,
        source: src,
        target: tgt,
        relationType: 'CO_OCCURRENCE',
        edgeCategory: 'structural',
        label: 'Co-occurrence (not assertion)',
        weight: d.weight
      });
    }
  }

  return {
    nodes: allNodes,
    edges: adaptedEdges,
    kgNodeById,
    kgEdgeById,
    kgDiscourseById,
    isAggregatedOverBudget,
    totalBeforeCap
  };
}

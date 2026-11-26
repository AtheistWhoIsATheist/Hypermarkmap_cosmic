/**
 * JOURNAL314 Ω³ — Cosmic Force Atlas
 * Dual-Mode API Service:
 *  - Live API (`GET /api/philovoid/graph`, `?doc=`, `?concept=`) with 3500ms abort timeout
 *  - Automatic seamless fallback to offline Journal314 seed corpus
 *  - Client-side Export Topology JSON & Load Local Graph JSON / Markdown Seed
 */

import { computeNodeRadius } from '../config/palette';
import {
  getFallbackAtlasGraph,
  resolveFallbackConcept,
  resolveFallbackDoc,
} from '../data/fallbackAtlasCorpus';
import type {
  AtlasGraphResponse,
  GraphData,
  GraphLink,
  GraphNode,
  InspectorConceptDetail,
  InspectorDocDetail,
  SemanticOperatorSymbol,
} from '../types/atlas';

const API_BASE = '/api/philovoid/graph';
const FETCH_TIMEOUT_MS = 3500;

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`);
    }
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      throw new Error(`Unexpected content-type "${contentType}" from ${url}`);
    }
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

function sanitizeIncomingGraph(raw: unknown): GraphData | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { nodes?: unknown; links?: unknown };
  if (!Array.isArray(candidate.nodes) || candidate.nodes.length === 0) return null;

  const rawLinks = Array.isArray(candidate.links) ? candidate.links : [];
  const validNodeIds = new Set<string>();
  const degreeCounts = new Map<string, number>();

  const preliminaryNodes: GraphNode[] = [];
  for (const item of candidate.nodes) {
    if (!item || typeof item !== 'object') continue;
    const n = item as Record<string, unknown>;
    const id = typeof n.id === 'string' && n.id.trim() ? n.id.trim() : '';
    if (!id || validNodeIds.has(id)) continue;
    validNodeIds.add(id);
    degreeCounts.set(id, 0);

    const kind: 'document' | 'concept' = n.kind === 'concept' ? 'concept' : 'document';
    const label = typeof n.label === 'string' && n.label.trim() ? n.label.trim() : id;
    const source = typeof n.source === 'string' && n.source.trim() ? n.source.trim() : (kind === 'concept' ? 'concept' : 'vault');
    const category = typeof n.category === 'string' && n.category.trim() ? n.category.trim() : 'Corpus';
    const depth = typeof n.depth === 'number' && Number.isFinite(n.depth) ? Math.max(0, Math.round(n.depth)) : undefined;
    const operator = isOperatorSymbol(n.operator) ? n.operator : detectOperatorFromText(label);

    preliminaryNodes.push({
      id,
      label,
      kind,
      source,
      category,
      size: typeof n.size === 'number' && Number.isFinite(n.size) ? n.size : 4,
      degree: typeof n.degree === 'number' && Number.isFinite(n.degree) ? Math.max(0, n.degree) : 0,
      depth,
      parentId: typeof n.parentId === 'string' ? n.parentId : undefined,
      breadcrumb: Array.isArray(n.breadcrumb) ? n.breadcrumb.map(String) : undefined,
      operator,
      summary: typeof n.summary === 'string' ? n.summary : undefined,
      content: typeof n.content === 'string' ? n.content : undefined,
    });
  }

  const normalizedLinks: GraphLink[] = [];
  const seenEdge = new Set<string>();
  for (const item of rawLinks) {
    if (!item || typeof item !== 'object') continue;
    const l = item as Record<string, unknown>;
    const s = typeof l.source === 'string' ? l.source : (l.source && typeof (l.source as any).id === 'string' ? (l.source as any).id : '');
    const t = typeof l.target === 'string' ? l.target : (l.target && typeof (l.target as any).id === 'string' ? (l.target as any).id : '');
    if (!s || !t || s === t || !validNodeIds.has(s) || !validNodeIds.has(t)) continue;
    const key = `${s}->${t}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);

    degreeCounts.set(s, (degreeCounts.get(s) ?? 0) + 1);
    degreeCounts.set(t, (degreeCounts.get(t) ?? 0) + 1);

    normalizedLinks.push({
      source: s,
      target: t,
      weight: typeof l.weight === 'number' && Number.isFinite(l.weight) ? l.weight : 1,
      relation: typeof l.relation === 'string' && l.relation.trim() ? l.relation.trim() : 'CONTAINS',
    });
  }

  // Reconcile degree and exact radius sizing without dropping degree === 0 orphans
  const nodes: GraphNode[] = preliminaryNodes.map((node) => {
    const computedDegree = degreeCounts.get(node.id) ?? 0;
    const degree = computedDegree;
    return {
      ...node,
      degree,
      size: computeNodeRadius({ kind: node.kind, degree }),
    };
  });

  return { nodes, links: normalizedLinks };
}

export function isOperatorSymbol(value: unknown): value is SemanticOperatorSymbol {
  return value === 'Ø' || value === '⛨' || value === '☍' || value === '△' || value === '◦';
}

export function detectOperatorFromText(text: string): SemanticOperatorSymbol | undefined {
  if (text.includes('Ø')) return 'Ø';
  if (text.includes('⛨')) return '⛨';
  if (text.includes('☍')) return '☍';
  if (text.includes('△')) return '△';
  if (text.includes('◦')) return '◦';
  const lower = text.toLowerCase();
  if (/\b(void|abgrund|ungrund|nichts|nothingness|tzimtzum|kh[oô]ra|kyomu)\b/.test(lower)) return 'Ø';
  if (/\b(firewall|incommensurab|not\s+śūnyatā|contra|objection|critique|pessimis)\b/.test(lower)) return '⛨';
  if (/\b(hyperedge|resonat|comparative|basho|zettai|bridge|kyoto|dialogue)\b/.test(lower)) return '☍';
  if (/\b(residue|decreation|kenosis|lucid|threshold|metanoetic|dread|anxiety)\b/.test(lower)) return '△';
  if (/\b(apopha|unsaying|śūnyatā|sunyata|via negativa|gottheit|gelassenheit|silence|dark night)\b/.test(lower)) return '◦';
  return undefined;
}

/**
 * Loads the primary topology graph from `/api/philovoid/graph` with a 3500ms timeout,
 * automatically falling back to the bundled philosophical seed corpus when unreachable.
 */
export async function loadGraph(): Promise<AtlasGraphResponse> {
  try {
    const payload = await fetchJsonWithTimeout<{
      nodes: GraphNode[];
      links: GraphLink[];
      sourceLabel?: string;
      totalCorpusNodes?: number;
      truncated?: boolean;
      truncatedFrom?: number;
    }>(API_BASE);

    const sanitized = sanitizeIncomingGraph(payload);
    if (sanitized && sanitized.nodes.length > 0) {
      return {
        nodes: sanitized.nodes,
        links: sanitized.links,
        mode: 'live',
        sourceLabel: payload.sourceLabel || 'Journal314 Live Corpus',
        totalCorpusNodes: payload.totalCorpusNodes ?? sanitized.nodes.length,
        truncated: Boolean(payload.truncated),
        truncatedFrom: payload.truncatedFrom,
      };
    }
    throw new Error('Live endpoint returned an empty graph payload.');
  } catch (err) {
    const fallback = getFallbackAtlasGraph();
    return {
      nodes: fallback.nodes,
      links: fallback.links,
      mode: 'seed',
      sourceLabel: 'Journal314 Offline Seed Corpus',
      totalCorpusNodes: fallback.nodes.length,
      truncated: false,
      warning: err instanceof Error ? err.message : 'Live API unreachable; operating in Seed mode.',
    };
  }
}

/**
 * Fetches full document payload from `/api/philovoid/graph?doc=<id>` in live mode,
 * or resolves directly from the active local/seed graph.
 */
export async function openDoc(
  id: string,
  mode: 'live' | 'seed' | 'local',
  activeGraph: GraphData
): Promise<InspectorDocDetail | null> {
  if (mode === 'live') {
    try {
      const payload = await fetchJsonWithTimeout<{
        doc?: Partial<InspectorDocDetail>;
        incoming?: InspectorDocDetail['incoming'];
        outgoing?: InspectorDocDetail['outgoing'];
      }>(`${API_BASE}?doc=${encodeURIComponent(id)}`);

      if (payload?.doc && payload.doc.id) {
        return {
          id: payload.doc.id,
          title: payload.doc.title || payload.doc.label || payload.doc.id,
          label: payload.doc.label || payload.doc.title || payload.doc.id,
          kind: 'document',
          source: payload.doc.source || 'vault',
          category: payload.doc.category || 'Corpus',
          depth: typeof payload.doc.depth === 'number' ? payload.doc.depth : 0,
          breadcrumb: Array.isArray(payload.doc.breadcrumb) && payload.doc.breadcrumb.length > 0
            ? payload.doc.breadcrumb
            : [payload.doc.label || payload.doc.id],
          operator: payload.doc.operator,
          content: typeof payload.doc.content === 'string' && payload.doc.content.length > 0
            ? payload.doc.content
            : (payload.doc.summary || payload.doc.label || payload.doc.id),
          summary: payload.doc.summary,
          incoming: Array.isArray(payload.incoming) ? payload.incoming : [],
          outgoing: Array.isArray(payload.outgoing) ? payload.outgoing : [],
        };
      }
    } catch {
      // Fall through cleanly to local resolution from loaded graph
    }
  }
  return resolveFallbackDoc(id, activeGraph);
}

/**
 * Fetches concept metadata & linked documents from `/api/philovoid/graph?concept=<id>` in live mode,
 * or resolves directly from the active local/seed graph.
 */
export async function openConcept(
  id: string,
  mode: 'live' | 'seed' | 'local',
  activeGraph: GraphData
): Promise<InspectorConceptDetail | null> {
  if (mode === 'live') {
    try {
      const payload = await fetchJsonWithTimeout<{
        concept?: Partial<InspectorConceptDetail>;
        docs?: InspectorConceptDetail['docs'];
        incoming?: InspectorConceptDetail['incoming'];
        outgoing?: InspectorConceptDetail['outgoing'];
      }>(`${API_BASE}?concept=${encodeURIComponent(id)}`);

      if (payload?.concept && payload.concept.id) {
        return {
          id: payload.concept.id,
          label: payload.concept.label || payload.concept.id,
          kind: 'concept',
          source: payload.concept.source || 'concept',
          category: payload.concept.category || 'Concept',
          depth: typeof payload.concept.depth === 'number' ? payload.concept.depth : 0,
          breadcrumb: Array.isArray(payload.concept.breadcrumb) && payload.concept.breadcrumb.length > 0
            ? payload.concept.breadcrumb
            : [payload.concept.label || payload.concept.id],
          operator: payload.concept.operator,
          summary: payload.concept.summary,
          content: payload.concept.content,
          docs: Array.isArray(payload.docs) ? payload.docs : [],
          incoming: Array.isArray(payload.incoming) ? payload.incoming : [],
          outgoing: Array.isArray(payload.outgoing) ? payload.outgoing : [],
        };
      }
    } catch {
      // Fall through cleanly to local resolution
    }
  }
  return resolveFallbackConcept(id, activeGraph);
}

/**
 * Downloads the currently loaded topology as clean, portable JSON.
 */
export function exportTopologyJson(graph: GraphData, filename = 'journal314-cosmic-force-atlas.json'): void {
  const cleanPayload: GraphData = {
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      label: n.label,
      kind: n.kind,
      source: n.source,
      category: n.category,
      size: n.size,
      degree: n.degree,
      depth: n.depth,
      parentId: n.parentId,
      breadcrumb: n.breadcrumb,
      operator: n.operator,
      summary: n.summary,
      content: n.content,
    })),
    links: graph.links.map((l) => ({
      source: typeof l.source === 'string' ? l.source : l.source.id,
      target: typeof l.target === 'string' ? l.target : l.target.id,
      weight: l.weight,
      relation: l.relation,
    })),
  };

  const blob = new Blob([JSON.stringify(cleanPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Parses a user-uploaded JSON topology or Markdown outline seed file into a valid GraphData object.
 */
export async function parseLocalSeedFile(file: File): Promise<AtlasGraphResponse> {
  const rawText = await file.text();
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('The selected file is empty.');
  }

  // Try JSON topology first
  if (file.name.toLowerCase().endsWith('.json') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const sanitized = sanitizeIncomingGraph(parsed);
    if (!sanitized) {
      throw new Error('JSON file must contain a non-empty "nodes" array and optional "links" array.');
    }
    return {
      nodes: sanitized.nodes,
      links: sanitized.links,
      mode: 'local',
      sourceLabel: file.name,
      totalCorpusNodes: sanitized.nodes.length,
      truncated: false,
    };
  }

  // Otherwise parse Markdown headings & nested bullets into a clean hierarchical graph
  const lines = rawText.split(/\r?\n/);
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const stack: Array<{ level: number; id: string; label: string }> = [];

  const rootId = `local:root:${Date.now()}`;
  const rootLabel = file.name.replace(/\.(md|markdown|txt)$/i, '');
  nodes.push({
    id: rootId,
    label: rootLabel,
    kind: 'document',
    source: 'vault',
    category: 'Local Markdown Seed',
    size: 6,
    degree: 0,
    depth: 0,
    breadcrumb: [rootLabel],
    content: trimmed.slice(0, 4000),
  });
  stack.push({ level: 0, id: rootId, label: rootLabel });

  let seq = 0;
  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    const bulletMatch = !headingMatch ? line.match(/^(\s*)[-*+]\s+(.+)$/) : null;
    if (!headingMatch && !bulletMatch) continue;

    let level = 1;
    let text = '';
    if (headingMatch) {
      level = headingMatch[1].length;
      text = headingMatch[2].trim();
    } else if (bulletMatch) {
      level = 7 + Math.floor(bulletMatch[1].length / 2);
      text = bulletMatch[2].trim();
    }
    if (!text) continue;

    while (stack.length > 1 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }
    const parent = stack[stack.length - 1];
    const id = `local:n:${++seq}`;
    const depth = Math.min(6, stack.length);
    const breadcrumb = [...stack.map((s) => s.label), text];
    const isConcept = /\b(concept|term|aporia|operator|Ø|⛨|☍|△|◦)\b/i.test(text);
    const operator = detectOperatorFromText(text);

    nodes.push({
      id,
      label: text,
      kind: isConcept ? 'concept' : 'document',
      source: isConcept ? 'concept' : 'vault',
      category: parent.label,
      size: 4,
      degree: 0,
      depth,
      parentId: parent.id,
      breadcrumb,
      operator,
      content: text,
    });

    links.push({
      source: parent.id,
      target: id,
      weight: 1.2,
      relation: 'CONTAINS',
    });

    stack.push({ level, id, label: text });
    if (nodes.length >= 2000) break;
  }

  const sanitized = sanitizeIncomingGraph({ nodes, links });
  if (!sanitized) {
    throw new Error('Could not extract headings or bullet structure from the Markdown file.');
  }

  return {
    nodes: sanitized.nodes,
    links: sanitized.links,
    mode: 'local',
    sourceLabel: file.name,
    totalCorpusNodes: sanitized.nodes.length,
    truncated: nodes.length >= 2000,
  };
}

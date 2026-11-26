/**
 * JOURNAL314 Ω³ — Dual-Mode Philovoid / Atlas API Service
 *  - Live API (`GET /api/philovoid/graph`, `?doc=`, `?concept=`) with 3500ms abort timeout
 *  - Self-contained offline philosophical seed fallback (preserving degree === 0 orphans)
 *  - Client-side Export Topology JSON & Load Local Graph JSON / Markdown Seed
 */

import { computeNodeRadius } from '../config/palette';
import type {
  AtlasGraphResponse,
  GraphData,
  GraphLink,
  GraphNode,
  InspectorConceptDetail,
  InspectorDocDetail,
  RelationPreview,
  SemanticOperatorSymbol,
} from '../types/atlas';

const API_BASE = '/api/philovoid/graph';
const FETCH_TIMEOUT_MS = 3500;

interface SeedSpec {
  id: string;
  label: string;
  kind: 'document' | 'concept';
  source: string;
  category: string;
  depth: number;
  parentId?: string;
  operator?: SemanticOperatorSymbol;
  summary: string;
  content: string;
}

const OFFLINE_SEED_SPECS: SeedSpec[] = [
  {
    id: 'seed:root',
    label: 'JOURNAL314 Ω — Nihiltheistic Hypermap',
    kind: 'document',
    source: 'vault',
    category: 'Foundational Topology',
    depth: 0,
    operator: 'Ø',
    summary: 'Root epistemological coordinate system for comparative nihilism, apophatic mysticism, and existential phenomenology.',
    content: 'The map is a knowledge-distribution instrument: it routes conceptual pressure across traditions without collapsing incommensurable vocabularies into false identity.',
  },
  {
    id: 'seed:nietzsche',
    label: 'Friedrich Nietzsche — Active Nihilism',
    kind: 'document',
    source: 'vault',
    category: 'Western Nihilism',
    depth: 1,
    parentId: 'seed:root',
    operator: '△',
    summary: 'The highest values devalue themselves; active nihilism clears the horizon for transvaluation.',
    content: '“What does nihilism mean? That the highest values devaluate themselves. The aim is lacking; ‘why?’ finds no answer.” — Friedrich Nietzsche',
  },
  {
    id: 'seed:heidegger',
    label: 'Martin Heidegger — Das Nichts & Angst',
    kind: 'document',
    source: 'vault',
    category: 'Existential Phenomenology',
    depth: 1,
    parentId: 'seed:root',
    operator: 'Ø',
    summary: 'Anxiety reveals the Nothing (das Nichts), not as logical negation but as the clearing through which beings appear.',
    content: '“Anxiety makes manifest the nothing.” — Martin Heidegger, What Is Metaphysics?',
  },
  {
    id: 'seed:eckhart',
    label: 'Meister Eckhart — Gottheit & Abgeschiedenheit',
    kind: 'document',
    source: 'vault',
    category: 'Apophatic Mysticism',
    depth: 1,
    parentId: 'seed:root',
    operator: '◦',
    summary: 'Detachment releases the created image of God to enter the silent desert of the Godhead (Gottheit).',
    content: '“I pray God to rid me of God.” — Meister Eckhart',
  },
  {
    id: 'seed:nishitani',
    label: 'Nishitani Keiji — Śūnyatā & The Field of Emptiness',
    kind: 'document',
    source: 'second-brain',
    category: 'Kyoto School',
    depth: 1,
    parentId: 'seed:root',
    operator: '☍',
    summary: 'Absolute nothingness (zettai mu) overcomes relative nihilism from within rather than fleeing back to substance.',
    content: '“Emptiness is not something outside of being; it is the field on which beings are truly themselves.” — Nishitani Keiji',
  },
  {
    id: 'seed:weil',
    label: 'Simone Weil — Decreation & Gravity',
    kind: 'document',
    source: 'second-brain',
    category: 'Apophatic Ethics',
    depth: 1,
    parentId: 'seed:root',
    operator: '△',
    summary: 'Decreation withdraws the imperial ego so affliction can be beheld without imaginary consolation.',
    content: '“Decreation: to make something created pass into the uncreated.” — Simone Weil',
  },
  {
    id: 'seed:firewall-nichts-sunyata',
    label: 'Heidegger’s Nichts is NOT Śūnyatā',
    kind: 'concept',
    source: 'concept',
    category: 'Comparative Firewall',
    depth: 2,
    parentId: 'seed:heidegger',
    operator: '⛨',
    summary: 'Methodological firewall preventing hasty syncretism between German ontological difference and Mahāyāna pratītyasamutpāda.',
    content: 'Comparative boundary: Heideggerian Nichts remains anchored in Seinsfrage and Western ontotheological history, whereas śūnyatā dissolves svabhāva through dependent co-arising.',
  },
  {
    id: 'seed:concept-abgrund',
    label: 'Abgrund — The Groundless Ground',
    kind: 'concept',
    source: 'concept',
    category: 'Void Operators',
    depth: 2,
    parentId: 'seed:heidegger',
    operator: 'Ø',
    summary: 'Ground that stays away (Ausbleiben des Grundes), refusing foundational metaphysics.',
    content: 'Not an empty pit, but the refusal of any final ontic floor beneath questioning.',
  },
  {
    id: 'seed:concept-gelassenheit',
    label: 'Gelassenheit — Releasement',
    kind: 'concept',
    source: 'concept',
    category: 'Apophatic Praxis',
    depth: 2,
    parentId: 'seed:eckhart',
    operator: '◦',
    summary: 'Non-willing openness that endures mystery without forcing calculative mastery.',
    content: 'Bridge motif from Eckhart’s detachment to late Heideggerian meditative thinking.',
  },
  {
    id: 'seed:concept-basho',
    label: 'Basho — Topos of Absolute Nothingness',
    kind: 'concept',
    source: 'concept',
    category: 'Kyoto School',
    depth: 2,
    parentId: 'seed:nishitani',
    operator: '☍',
    summary: 'Nishida Kitarō’s logic of place enveloping both subject and object without reification.',
    content: 'A spatial-epistemic field that hosts contradiction without collapsing into a higher substance.',
  },
  {
    id: 'seed:concept-transvaluation',
    label: 'Umwertung — Transvaluation of Values',
    kind: 'concept',
    source: 'concept',
    category: 'Western Nihilism',
    depth: 2,
    parentId: 'seed:nietzsche',
    operator: '△',
    summary: 'Creative passage beyond passive exhaustion after the collapse of transcendent guarantees.',
    content: 'Tests whether affirmation can survive the total withdrawal of metaphysical insurance.',
  },
  {
    id: 'seed:concept-kenosis',
    label: 'Kenōsis — Self-Emptying Threshold',
    kind: 'concept',
    source: 'concept',
    category: 'Apophatic Ethics',
    depth: 2,
    parentId: 'seed:weil',
    operator: '◦',
    summary: 'Ontological self-withdrawal that transforms absence from deprivation into clarity.',
    content: 'Explores how self-emptying operates as an epistemic discipline rather than mere asceticism.',
  },
  // Explicitly preserved isolated orphan aporias (degree === 0)
  {
    id: 'seed:orphan-aporia-1',
    label: 'Unresolved Aporia: Can Silence Be Indexed?',
    kind: 'concept',
    source: 'concept',
    category: 'Isolated Aporias',
    depth: 1,
    operator: '◦',
    summary: 'Isolated structural aporia intentionally retained with degree 0.',
    content: 'Every formal taxonomy inscribes a trace over the very apophatic silence it attempts to preserve.',
  },
  {
    id: 'seed:orphan-aporia-2',
    label: 'Unresolved Aporia: Horizon Without Witness',
    kind: 'concept',
    source: 'concept',
    category: 'Isolated Aporias',
    depth: 1,
    operator: 'Ø',
    summary: 'Isolated speculative limit-question retained without forced parent linkage.',
    content: 'What remains of phenomenology when the witnessing subject undergoes total decreation?',
  },
];

const OFFLINE_SEED_CROSS_LINKS: Array<{ source: string; target: string; weight: number; relation: string }> = [
  { source: 'seed:concept-gelassenheit', target: 'seed:heidegger', weight: 0.9, relation: 'RESONATES_WITH' },
  { source: 'seed:firewall-nichts-sunyata', target: 'seed:nishitani', weight: 1.1, relation: 'INCOMMENSURABLE_WITH' },
  { source: 'seed:concept-basho', target: 'seed:concept-abgrund', weight: 0.85, relation: 'RESONATES_WITH' },
  { source: 'seed:concept-kenosis', target: 'seed:eckhart', weight: 0.9, relation: 'RESONATES_WITH' },
  { source: 'seed:nietzsche', target: 'seed:nishitani', weight: 1.0, relation: 'CRITIQUES' },
];

function buildOfflineSeedGraph(): GraphData {
  const degreeMap = new Map<string, number>();
  const links: GraphLink[] = [];
  const labelById = new Map(OFFLINE_SEED_SPECS.map((s) => [s.id, s.label]));

  for (const spec of OFFLINE_SEED_SPECS) {
    degreeMap.set(spec.id, 0);
  }

  for (const spec of OFFLINE_SEED_SPECS) {
    if (spec.parentId) {
      links.push({
        source: spec.parentId,
        target: spec.id,
        weight: 1.2,
        relation: 'CONTAINS',
      });
      degreeMap.set(spec.parentId, (degreeMap.get(spec.parentId) ?? 0) + 1);
      degreeMap.set(spec.id, (degreeMap.get(spec.id) ?? 0) + 1);
    }
  }

  for (const cross of OFFLINE_SEED_CROSS_LINKS) {
    links.push(cross);
    degreeMap.set(cross.source, (degreeMap.get(cross.source) ?? 0) + 1);
    degreeMap.set(cross.target, (degreeMap.get(cross.target) ?? 0) + 1);
  }

  const nodes: GraphNode[] = OFFLINE_SEED_SPECS.map((spec) => {
    const degree = degreeMap.get(spec.id) ?? 0;
    const breadcrumb: string[] = [];
    if (spec.parentId && labelById.has(spec.parentId)) {
      if (spec.parentId !== 'seed:root') {
        breadcrumb.push(labelById.get('seed:root')!);
      }
      breadcrumb.push(labelById.get(spec.parentId)!);
    }
    breadcrumb.push(spec.label);

    return {
      id: spec.id,
      label: spec.label,
      kind: spec.kind,
      source: spec.source,
      category: spec.category,
      degree,
      size: computeNodeRadius({ kind: spec.kind, degree }),
      depth: spec.depth,
      parentId: spec.parentId,
      breadcrumb,
      operator: spec.operator,
      summary: spec.summary,
      content: spec.content,
    };
  });

  return { nodes, links };
}

function getEndpointId(endpoint: string | GraphNode): string {
  return typeof endpoint === 'string' ? endpoint : endpoint.id;
}

function resolveLocalRelations(
  nodeId: string,
  activeGraph: GraphData
): { incoming: RelationPreview[]; outgoing: RelationPreview[] } {
  const byId = new Map(activeGraph.nodes.map((n) => [n.id, n]));
  const incoming: RelationPreview[] = [];
  const outgoing: RelationPreview[] = [];

  for (const link of activeGraph.links) {
    const s = getEndpointId(link.source);
    const t = getEndpointId(link.target);
    if (s === nodeId) {
      const target = byId.get(t);
      if (target) {
        outgoing.push({
          id: target.id,
          label: target.label,
          kind: target.kind,
          relation: link.relation || 'CONTAINS',
          depth: target.depth,
          operator: target.operator,
          source: target.source,
        });
      }
    } else if (t === nodeId) {
      const source = byId.get(s);
      if (source) {
        incoming.push({
          id: source.id,
          label: source.label,
          kind: source.kind,
          relation: link.relation || 'CONTAINS',
          depth: source.depth,
          operator: source.operator,
          source: source.source,
        });
      }
    }
  }

  return { incoming, outgoing };
}

function resolveFallbackDoc(id: string, activeGraph: GraphData): InspectorDocDetail | null {
  const node = activeGraph.nodes.find((n) => n.id === id);
  if (!node) return null;
  const { incoming, outgoing } = resolveLocalRelations(id, activeGraph);
  return {
    id: node.id,
    title: node.label,
    label: node.label,
    kind: 'document',
    source: node.source,
    category: node.category,
    depth: node.depth ?? 0,
    breadcrumb: node.breadcrumb && node.breadcrumb.length > 0 ? node.breadcrumb : [node.label],
    operator: node.operator,
    content: node.content || node.summary || node.label,
    summary: node.summary,
    incoming,
    outgoing,
  };
}

function resolveFallbackConcept(id: string, activeGraph: GraphData): InspectorConceptDetail | null {
  const node = activeGraph.nodes.find((n) => n.id === id);
  if (!node) return null;
  const { incoming, outgoing } = resolveLocalRelations(id, activeGraph);
  const byId = new Map(activeGraph.nodes.map((n) => [n.id, n]));
  const linkedDocIds = new Set<string>();
  for (const rel of [...incoming, ...outgoing]) {
    const candidate = byId.get(rel.id);
    if (candidate && candidate.kind === 'document') {
      linkedDocIds.add(candidate.id);
    }
  }
  const docs = Array.from(linkedDocIds).map((docId) => {
    const d = byId.get(docId)!;
    return {
      id: d.id,
      label: d.label,
      source: d.source,
      category: d.category,
      depth: d.depth,
      excerpt: d.summary || d.content?.slice(0, 180),
    };
  });

  return {
    id: node.id,
    label: node.label,
    kind: 'concept',
    source: node.source,
    category: node.category,
    depth: node.depth ?? 0,
    breadcrumb: node.breadcrumb && node.breadcrumb.length > 0 ? node.breadcrumb : [node.label],
    operator: node.operator,
    summary: node.summary,
    content: node.content,
    docs,
    incoming,
    outgoing,
  };
}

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
    const s = typeof l.source === 'string' ? l.source : (l.source && typeof (l.source as { id?: unknown }).id === 'string' ? String((l.source as { id: string }).id) : '');
    const t = typeof l.target === 'string' ? l.target : (l.target && typeof (l.target as { id?: unknown }).id === 'string' ? String((l.target as { id: string }).id) : '');
    if (!s || !t || s === t || !validNodeIds.has(s) || !validNodeIds.has(t)) continue;
    const key = `${s}->${t}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);

    degreeCounts.set(s, (degreeCounts.get(s) ?? 0) + 1);
    degreeCounts.set(t, (degreeMapGet(degreeCounts, t)) + 1);

    normalizedLinks.push({
      source: s,
      target: t,
      weight: typeof l.weight === 'number' && Number.isFinite(l.weight) ? l.weight : 1,
      relation: typeof l.relation === 'string' && l.relation.trim() ? l.relation.trim() : 'CONTAINS',
    });
  }

  const nodes: GraphNode[] = preliminaryNodes.map((node) => {
    const degree = degreeCounts.get(node.id) ?? 0;
    return {
      ...node,
      degree,
      size: computeNodeRadius({ kind: node.kind, degree }),
    };
  });

  return { nodes, links: normalizedLinks };
}

function degreeMapGet(map: Map<string, number>, key: string): number {
  return map.get(key) ?? 0;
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
 * automatically falling back to the self-contained offline philosophical seed corpus.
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
    const fallback = buildOfflineSeedGraph();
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

export function exportTopologyJson(graph: GraphData, filename = 'journal314-hypermap-topology.json'): void {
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

export async function parseLocalSeedFile(file: File): Promise<AtlasGraphResponse> {
  const rawText = await file.text();
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('The selected file is empty.');
  }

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

  const lines = rawText.split(/\r?\n/);
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const stack: Array<{ level: number; id: string; label: string }> = [];

  const rootId = `local:root:${file.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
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
  let inFence = false;
  for (const line of lines) {
    const stripped = line.trim();
    if (stripped.startsWith('```') || stripped.startsWith('~~~')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    const bulletMatch = !headingMatch ? line.match(/^(\s*)(?:[-*+]|\d+\.)\s+(.+)$/) : null;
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
    const depth = Math.min(20, stack.length);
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
    if (nodes.length >= 2500) break;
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
    truncated: nodes.length >= 2500,
  };
}

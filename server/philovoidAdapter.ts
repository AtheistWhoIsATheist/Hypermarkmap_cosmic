/**
 * JOURNAL314 Ω³ — Cosmic Force Atlas Server Adapter
 * Serves the live SQLite Knowledge Graph (kg_nodes, kg_edges, kg_quotes, kg_sources)
 * through `/api/philovoid/graph`, `?doc=<id>`, and `?concept=<id>` in the exact
 * Cosmic Force Atlas contract while preserving degree-0 orphans and verbatim corpus spans.
 */

import { getDb } from './db.ts';

export type PhilovoidOperator = 'Ø' | '⛨' | '☍' | '△' | '◦';

export interface PhilovoidNode {
  id: string;
  label: string;
  kind: 'document' | 'concept';
  source: string;
  category: string;
  size: number;
  degree: number;
  depth: number;
  parentId?: string;
  breadcrumb: string[];
  operator?: PhilovoidOperator;
  summary?: string;
}

export interface PhilovoidLink {
  source: string;
  target: string;
  weight: number;
  relation: string;
}

export interface PhilovoidRelationPreview {
  id: string;
  label: string;
  kind: 'document' | 'concept';
  relation: string;
  depth: number;
  operator?: PhilovoidOperator;
  source: string;
}

const DEFAULT_MAX_NODES = 1200;

function safeJsonArray(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapNodeKind(kgType: string): 'document' | 'concept' {
  if (
    kgType === 'concept' ||
    kgType === 'term' ||
    kgType === 'aporia' ||
    kgType === 'distinction' ||
    kgType === 'tradition'
  ) {
    return 'concept';
  }
  return 'document';
}

function mapNodeSource(kgType: string, layer: string): string {
  if (mapNodeKind(kgType) === 'concept') return 'concept';
  if (layer === 'wiki_vault') return 'second-brain';
  if (kgType === 'position' || kgType === 'argument') return 'second-brain';
  return 'vault';
}

function detectOperator(label: string, headingPath: string[], kgType: string): PhilovoidOperator | undefined {
  const combined = `${label} ${headingPath.join(' ')}`;
  if (combined.includes('Ø')) return 'Ø';
  if (combined.includes('⛨')) return '⛨';
  if (combined.includes('☍')) return '☍';
  if (combined.includes('△')) return '△';
  if (combined.includes('◦')) return '◦';
  const lower = combined.toLowerCase();
  if (/\b(void|abgrund|ungrund|nichts|nothingness|tzimtzum|kh[oô]ra|kyomu|groundless)\b/.test(lower)) return 'Ø';
  if (/\b(firewall|incommensurab|critique|objection|contradict|pessimis|anti-syncret|not\s+śūnyatā)\b/.test(lower)) return '⛨';
  if (/\b(hyperedge|resonat|comparative|basho|zettai|kyoto|bridge|dialogue)\b/.test(lower)) return '☍';
  if (/\b(residue|decreation|kenosis|threshold|lucid|metanoetic|angst|dread)\b/.test(lower)) return '△';
  if (kgType === 'aporia' || /\b(apopha|unsaying|śūnyatā|sunyata|via negativa|gottheit|gelassenheit|silence)\b/.test(lower)) return '◦';
  return undefined;
}

function computeSize(kind: 'document' | 'concept', degree: number): number {
  const deg = Math.max(0, degree);
  return kind === 'concept' ? 1.5 + Math.min(6, deg) * 0.9 : 2 + Math.sqrt(deg) * 2;
}

function deriveDepth(headingPath: string[], degree: number, kgType: string): number {
  if (kgType === 'source') return 0;
  if (headingPath.length > 0) {
    return Math.min(5, Math.max(0, headingPath.length - 1));
  }
  return degree >= 12 ? 1 : degree >= 4 ? 2 : 3;
}

export function buildPhilovoidGraphPayload(options?: { maxNodes?: number; includeWikiVault?: boolean }) {
  const db = getDb();
  const maxNodes = Math.max(100, Math.min(2500, options?.maxNodes ?? DEFAULT_MAX_NODES));
  const includeWikiVault = Boolean(options?.includeWikiVault);

  const layerClause = includeWikiVault
    ? "layer IN ('core_journal314', 'wiki_vault')"
    : "layer = 'core_journal314'";

  const totalRow = db
    .prepare(`SELECT COUNT(*) as c FROM kg_nodes WHERE ${layerClause} AND type != 'quote'`)
    .get() as { c: number };
  const totalCorpusNodes = totalRow?.c ?? 0;

  if (totalCorpusNodes === 0) {
    return {
      nodes: [] as PhilovoidNode[],
      links: [] as PhilovoidLink[],
      sourceLabel: 'Journal314 SQLite Store (Empty)',
      totalCorpusNodes: 0,
      truncated: false,
    };
  }

  // Select top connected nodes + explicitly preserve up to 18 degree === 0 orphans for the outer orbital halo
  const orphanBudget = Math.min(18, Math.floor(maxNodes * 0.04));
  const connectedBudget = maxNodes - orphanBudget;

  const connectedRows = db
    .prepare(
      `SELECT id, source_id, type, label, subtitle, layer, part_label, tradition_label,
              thematic_cross_cut, chamber_label, degree, heading_path_json
       FROM kg_nodes
       WHERE ${layerClause} AND type != 'quote' AND degree > 0
       ORDER BY
         CASE WHEN type = 'source' THEN 0 WHEN type = 'tradition' THEN 1 ELSE 2 END ASC,
         degree DESC,
         id ASC
       LIMIT ?`
    )
    .all(connectedBudget) as any[];

  const orphanRows = db
    .prepare(
      `SELECT id, source_id, type, label, subtitle, layer, part_label, tradition_label,
              thematic_cross_cut, chamber_label, degree, heading_path_json
       FROM kg_nodes
       WHERE ${layerClause} AND type != 'quote' AND degree = 0
       ORDER BY id ASC
       LIMIT ?`
    )
    .all(orphanBudget) as any[];

  const selectedRows = [...connectedRows, ...orphanRows];
  const nodeIdSet = new Set<string>(selectedRows.map((r) => r.id));

  // Fetch all Layer A edges whose endpoints are both within the selected node set
  const edgeRows = db
    .prepare(
      `SELECT from_id, to_id, type, confidence
       FROM kg_edges
       WHERE ${layerClause}`
    )
    .all() as any[];

  const links: PhilovoidLink[] = [];
  const seenEdge = new Set<string>();
  const localDegree = new Map<string, number>();
  const parentOf = new Map<string, string>();

  for (const r of selectedRows) localDegree.set(r.id, 0);

  for (const e of edgeRows) {
    if (!nodeIdSet.has(e.from_id) || !nodeIdSet.has(e.to_id) || e.from_id === e.to_id) continue;
    const key = `${e.from_id}->${e.to_id}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);

    localDegree.set(e.from_id, (localDegree.get(e.from_id) ?? 0) + 1);
    localDegree.set(e.to_id, (localDegree.get(e.to_id) ?? 0) + 1);
    if (!parentOf.has(e.to_id)) parentOf.set(e.to_id, e.from_id);

    links.push({
      source: e.from_id,
      target: e.to_id,
      weight: typeof e.confidence === 'number' && Number.isFinite(e.confidence) ? 0.6 + e.confidence : 1.0,
      relation: e.type || 'CONTAINS',
    });
  }

  const nodes: PhilovoidNode[] = selectedRows.map((r) => {
    const kind = mapNodeKind(r.type);
    const source = mapNodeSource(r.type, r.layer);
    const headingPath = safeJsonArray(r.heading_path_json);
    const breadcrumb = headingPath.length > 0 ? headingPath : [r.label];
    const deg = localDegree.get(r.id) ?? 0;
    const depth = deriveDepth(headingPath, deg, r.type);
    const category = r.tradition_label || r.part_label || r.chamber_label || r.type;
    const operator = detectOperator(r.label, headingPath, r.type);

    return {
      id: r.id,
      label: r.label,
      kind,
      source,
      category,
      size: computeSize(kind, deg),
      degree: deg,
      depth,
      parentId: parentOf.get(r.id),
      breadcrumb,
      operator,
      summary: r.subtitle || undefined,
    };
  });

  return {
    nodes,
    links,
    sourceLabel: 'Journal314 SQLite Corpus',
    totalCorpusNodes,
    truncated: totalCorpusNodes > nodes.length,
    truncatedFrom: totalCorpusNodes > nodes.length ? totalCorpusNodes : undefined,
  };
}

function buildNodeRelations(nodeId: string): {
  incoming: PhilovoidRelationPreview[];
  outgoing: PhilovoidRelationPreview[];
} {
  const db = getDb();
  const inRows = db
    .prepare(
      `SELECT e.type as relation, n.id, n.label, n.type as kg_type, n.layer, n.heading_path_json, n.degree
       FROM kg_edges e
       JOIN kg_nodes n ON n.id = e.from_id
       WHERE e.to_id = ? AND n.type != 'quote'
       ORDER BY n.degree DESC
       LIMIT 60`
    )
    .all(nodeId) as any[];

  const outRows = db
    .prepare(
      `SELECT e.type as relation, n.id, n.label, n.type as kg_type, n.layer, n.heading_path_json, n.degree
       FROM kg_edges e
       JOIN kg_nodes n ON n.id = e.to_id
       WHERE e.from_id = ? AND n.type != 'quote'
       ORDER BY n.degree DESC
       LIMIT 60`
    )
    .all(nodeId) as any[];

  const mapPreview = (r: any): PhilovoidRelationPreview => {
    const hp = safeJsonArray(r.heading_path_json);
    return {
      id: r.id,
      label: r.label,
      kind: mapNodeKind(r.kg_type),
      relation: r.relation || 'CONTAINS',
      depth: deriveDepth(hp, r.degree ?? 0, r.kg_type),
      operator: detectOperator(r.label, hp, r.kg_type),
      source: mapNodeSource(r.kg_type, r.layer),
    };
  };

  return {
    incoming: inRows.map(mapPreview),
    outgoing: outRows.map(mapPreview),
  };
}

function extractVerbatimContentForNode(row: any): string {
  const db = getDb();
  const segments: string[] = [];

  // 1. Primary verbatim slice from immutable kg_sources.raw_text
  if (
    row.source_id &&
    typeof row.char_start === 'number' &&
    typeof row.char_end === 'number' &&
    row.char_end > row.char_start
  ) {
    const src = db
      .prepare('SELECT raw_text FROM kg_sources WHERE id = ?')
      .get(row.source_id) as { raw_text?: string } | undefined;
    if (src?.raw_text) {
      const start = Math.max(0, row.char_start);
      const end = Math.min(src.raw_text.length, Math.max(row.char_end, start + 2400));
      const slice = src.raw_text.slice(start, end).trim();
      if (slice) segments.push(slice);
    }
  }

  // 2. Verified verbatim quotes linked to this node
  const quotes = db
    .prepare('SELECT text FROM kg_quotes WHERE node_id = ? AND verified = 1 ORDER BY start_offset ASC LIMIT 12')
    .all(row.id) as Array<{ text: string }>;
  for (const q of quotes) {
    if (q.text && !segments.some((s) => s.includes(q.text))) {
      segments.push(q.text.trim());
    }
  }

  if (segments.length > 0) {
    return segments.join('\n\n---\n\n');
  }
  return row.subtitle ? `${row.label}\n\n${row.subtitle}` : row.label;
}

export function getPhilovoidDocDetail(docId: string) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM kg_nodes WHERE id = ?')
    .get(docId) as any;
  if (!row) return null;

  const headingPath = safeJsonArray(row.heading_path_json);
  const { incoming, outgoing } = buildNodeRelations(docId);
  const content = extractVerbatimContentForNode(row);

  return {
    doc: {
      id: row.id,
      title: row.label,
      label: row.label,
      kind: 'document' as const,
      source: mapNodeSource(row.type, row.layer),
      category: row.tradition_label || row.part_label || row.chamber_label || row.type,
      depth: deriveDepth(headingPath, row.degree ?? 0, row.type),
      breadcrumb: headingPath.length > 0 ? headingPath : [row.label],
      operator: detectOperator(row.label, headingPath, row.type),
      summary: row.subtitle || undefined,
      content,
    },
    incoming,
    outgoing,
  };
}

export function getPhilovoidConceptDetail(conceptId: string) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM kg_nodes WHERE id = ?')
    .get(conceptId) as any;
  if (!row) return null;

  const headingPath = safeJsonArray(row.heading_path_json);
  const { incoming, outgoing } = buildNodeRelations(conceptId);
  const content = extractVerbatimContentForNode(row);

  const docsMap = new Map<string, { id: string; label: string; source: string; category: string; depth: number; excerpt?: string }>();
  for (const rel of [...incoming, ...outgoing]) {
    if (rel.kind === 'document' && !docsMap.has(rel.id)) {
      docsMap.set(rel.id, {
        id: rel.id,
        label: rel.label,
        source: rel.source,
        category: rel.relation,
        depth: rel.depth,
      });
    }
  }

  return {
    concept: {
      id: row.id,
      label: row.label,
      kind: 'concept' as const,
      source: 'concept',
      category: row.tradition_label || row.part_label || row.type,
      depth: deriveDepth(headingPath, row.degree ?? 0, row.type),
      breadcrumb: headingPath.length > 0 ? headingPath : [row.label],
      operator: detectOperator(row.label, headingPath, row.type),
      summary: row.subtitle || undefined,
      content,
    },
    docs: Array.from(docsMap.values()),
    incoming,
    outgoing,
  };
}

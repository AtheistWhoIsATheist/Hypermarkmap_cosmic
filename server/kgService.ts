/**
 * Single Transactional SQLite Write & Query Path for Closed v1.0.0 Knowledge Graph
 * Owns idempotent Markmap corpus ingestion, span-verified context slicing,
 * FTS5 span search, audit ledger aggregation, and deterministic graph rebuilds.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from './db.ts';
import { InputError, requireText } from './errors.ts';
import {
  computeStructuralAnalytics,
  parseMarkmapCorpus,
  type MarkmapParseOutput
} from './markmapIngest.ts';
import {
  KG_SCHEMA_VERSION,
  type KgAuditReport,
  type KgDiscourseEdgeRecord,
  type KgDuplicateSubtreeEntry,
  type KgEdgeRecord,
  type KgEdgeStatus,
  type KgGraphPayload,
  type KgLayerTag,
  type KgNodeRecord,
  type KgQuoteRecord,
  type KgSearchSpanHit,
  type KgSourceRecord,
  type KgSpanContextResponse
} from '../shared/kgTypes.ts';

const DEFAULT_ASSETS_DIRS = [
  path.resolve(process.cwd(), 'public', 'assets', 'aistudio'),
  path.resolve(process.cwd(), 'dist', 'assets', 'aistudio')
];
const DEFAULT_EXPORT_FILENAME = 'export-nihiltheism-knowledge-graph-2026-11-15_11012381.md';

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function atomicSavepoint<T>(fn: () => T): T {
  const db = getDb();
  const name = 'kg_sp_' + crypto.randomBytes(6).toString('hex');
  db.exec(`SAVEPOINT ${name}`);
  try {
    const result = fn();
    db.exec(`RELEASE ${name}`);
    return result;
  } catch (err) {
    db.exec(`ROLLBACK TO ${name}; RELEASE ${name}`);
    throw err;
  }
}

export interface IngestMarkmapInput {
  filename: string;
  mediaType?: string;
  rawText: string;
  storagePath?: string;
  forceRebuild?: boolean;
}

export interface IngestMarkmapResult {
  source: KgSourceRecord;
  already_ingested: boolean;
  nodes_count: number;
  edges_count: number;
  discourse_edges_count: number;
  quotes_count: number;
  duplicate_occurrences_merged: number;
  rejected_edges_count: number;
  unverified_quotes_count: number;
}

export function ingestMarkmapSource(input: IngestMarkmapInput): IngestMarkmapResult {
  requireText(input.filename, 'filename', 255);
  if (/[\\/]/.test(input.filename)) {
    throw new InputError('filename must not contain path separators.');
  }
  if (typeof input.rawText !== 'string' || input.rawText.trim().length === 0) {
    throw new InputError('Uploaded source contains no readable text.');
  }

  const db = getDb();
  const sha256 = sha256Hex(input.rawText);
  const byteLength = Buffer.byteLength(input.rawText, 'utf8');
  const mediaType = input.mediaType?.trim() || 'text/markdown+markmap';
  const sourceId = `src:${sha256.slice(0, 16)}`;
  const nowIso = new Date().toISOString();
  const safeStoragePath = input.storagePath || `vault/${input.filename}`;

  const existing = db
    .prepare('SELECT id, filename, media_type, sha256, byte_length, storage_path, ingested_at, status, schema_version FROM kg_sources WHERE sha256 = ?')
    .get(sha256) as KgSourceRecord | undefined;

  if (existing && !input.forceRebuild) {
    const nodesCount = (db.prepare('SELECT COUNT(*) as c FROM kg_nodes WHERE source_id = ?').get(existing.id) as { c: number }).c;
    const edgesCount = (db.prepare('SELECT COUNT(*) as c FROM kg_edges WHERE source_id = ?').get(existing.id) as { c: number }).c;
    const discCount = (db.prepare('SELECT COUNT(*) as c FROM kg_discourse_edges WHERE source_id = ?').get(existing.id) as { c: number }).c;
    const quotesCount = (db.prepare('SELECT COUNT(*) as c FROM kg_quotes WHERE source_id = ?').get(existing.id) as { c: number }).c;
    const run = db
      .prepare('SELECT duplicate_occurrences_merged, rejected_edges_count, unverified_quotes_count FROM kg_audit_runs WHERE source_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(existing.id) as
      | { duplicate_occurrences_merged: number; rejected_edges_count: number; unverified_quotes_count: number }
      | undefined;

    return {
      source: existing,
      already_ingested: true,
      nodes_count: nodesCount,
      edges_count: edgesCount,
      discourse_edges_count: discCount,
      quotes_count: quotesCount,
      duplicate_occurrences_merged: run?.duplicate_occurrences_merged || 0,
      rejected_edges_count: run?.rejected_edges_count || 0,
      unverified_quotes_count: run?.unverified_quotes_count || 0
    };
  }

  const parsed: MarkmapParseOutput = parseMarkmapCorpus({
    sourceId,
    filename: input.filename,
    rawText: input.rawText,
    nowIso
  });

  atomicSavepoint(() => {
    // Register immutable source if not already present
    db.prepare(`
      INSERT INTO kg_sources (id, filename, media_type, sha256, byte_length, storage_path, raw_text, ingested_at, status, schema_version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'compiled', ?)
      ON CONFLICT(id) DO UPDATE SET
        filename = excluded.filename,
        media_type = excluded.media_type,
        status = 'compiled',
        schema_version = excluded.schema_version
    `).run(
      sourceId,
      input.filename,
      mediaType,
      sha256,
      byteLength,
      safeStoragePath,
      input.rawText,
      existing?.ingested_at || nowIso,
      KG_SCHEMA_VERSION
    );

    // Clear prior derived rows for this source_id cleanly (idempotent overwrite)
    db.prepare('DELETE FROM kg_quotes_fts WHERE source_id = ?').run(sourceId);
    db.prepare('DELETE FROM kg_quotes WHERE source_id = ?').run(sourceId);
    db.prepare('DELETE FROM kg_edges WHERE source_id = ?').run(sourceId);
    db.prepare('DELETE FROM kg_discourse_edges WHERE source_id = ?').run(sourceId);
    db.prepare('DELETE FROM kg_nodes WHERE source_id = ?').run(sourceId);
    db.prepare('DELETE FROM kg_audit_runs WHERE source_id = ?').run(sourceId);

    const insertNode = db.prepare(`
      INSERT OR REPLACE INTO kg_nodes (
        id, source_id, type, label, subtitle, layer, part_label, tradition_label,
        thematic_cross_cut, chamber_label, community_id, degree, betweenness, clustering,
        char_start, char_end, heading_path_json, metadata_json, schema_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const n of parsed.nodes) {
      insertNode.run(
        n.id,
        sourceId,
        n.type,
        n.label,
        n.subtitle,
        n.layer,
        n.part_label,
        n.tradition_label,
        n.thematic_cross_cut,
        n.chamber_label,
        n.community_id,
        n.degree,
        n.betweenness,
        n.clustering,
        n.char_start,
        n.char_end,
        JSON.stringify(n.heading_path),
        JSON.stringify(n.metadata),
        n.schema_version
      );
    }

    const insertQuote = db.prepare(`
      INSERT OR REPLACE INTO kg_quotes (
        id, source_id, node_id, start_offset, end_offset, text, heading_path_json,
        verified, excerpted_fragment, truncated_in_export, layer, schema_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertQuoteFts = db.prepare(`
      INSERT INTO kg_quotes_fts (quote_id, node_id, source_id, text, heading_path)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const q of parsed.quotes) {
      insertQuote.run(
        q.id,
        sourceId,
        q.node_id,
        q.start,
        q.end,
        q.text,
        JSON.stringify(q.heading_path),
        q.verified ? 1 : 0,
        q.excerpted_fragment ? 1 : 0,
        q.truncated_in_export ? 1 : 0,
        q.layer,
        q.schema_version
      );
      insertQuoteFts.run(q.id, q.node_id || '', sourceId, q.text, q.heading_path.join(' › '));
    }

    const insertEdge = db.prepare(`
      INSERT OR REPLACE INTO kg_edges (
        id, source_id, type, from_id, to_id, status, evidence_json, warrant, scope_note,
        confidence, layer, extractor_json, schema_version, created_at, supersedes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const e of parsed.edges) {
      insertEdge.run(
        e.id,
        sourceId,
        e.type,
        e.from,
        e.to,
        e.status,
        JSON.stringify(e.evidence),
        e.warrant,
        e.scope_note,
        e.confidence,
        e.layer,
        JSON.stringify(e.extractor),
        e.schema,
        e.created_at,
        e.supersedes
      );
    }

    const insertDiscourse = db.prepare(`
      INSERT OR REPLACE INTO kg_discourse_edges (
        id, source_id, from_id, to_id, window_size, weight, label, layer, sample_spans_json, schema_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const d of parsed.discourse_edges) {
      insertDiscourse.run(
        d.id,
        sourceId,
        d.from,
        d.to,
        d.window_size,
        d.weight,
        d.label,
        d.layer,
        JSON.stringify(d.sample_spans),
        d.schema
      );
    }

    const auditRunId = `run:${sha256.slice(0, 12)}-${Date.now().toString(36)}`;
    db.prepare(`
      INSERT INTO kg_audit_runs (
        id, source_id, duplicate_occurrences_merged, duplicate_subtrees_json,
        rejected_edges_count, unverified_quotes_count, metrics_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      auditRunId,
      sourceId,
      parsed.duplicate_occurrences_merged,
      JSON.stringify(parsed.duplicate_subtrees),
      parsed.rejected_edges_count,
      parsed.unverified_quotes_count,
      JSON.stringify({
        modularity_score: parsed.insights.modularity_score,
        top3_concentration_pct: parsed.insights.coverage_bias.top3_concentration_pct
      }),
      nowIso
    );
  });

  const savedSource: KgSourceRecord = {
    id: sourceId,
    filename: input.filename,
    media_type: mediaType,
    sha256,
    byte_length: byteLength,
    storage_path: safeStoragePath,
    ingested_at: existing?.ingested_at || nowIso,
    status: 'compiled',
    schema_version: KG_SCHEMA_VERSION
  };

  return {
    source: savedSource,
    already_ingested: false,
    nodes_count: parsed.nodes.length,
    edges_count: parsed.edges.length,
    discourse_edges_count: parsed.discourse_edges.length,
    quotes_count: parsed.quotes.length,
    duplicate_occurrences_merged: parsed.duplicate_occurrences_merged,
    rejected_edges_count: parsed.rejected_edges_count,
    unverified_quotes_count: parsed.unverified_quotes_count
  };
}

/**
 * Boot-time idempotent auto-ingestion of the attached 1.5 MB Journal314 export.
 * Strictly confined inside public/assets/aistudio with trailing path.sep boundary guard.
 */
export function ensureDefaultCorpusIngested(): IngestMarkmapResult | null {
  let resolved: string | null = null;
  for (const dir of DEFAULT_ASSETS_DIRS) {
    const candidate = path.resolve(dir, DEFAULT_EXPORT_FILENAME);
    if (!candidate.startsWith(dir + path.sep)) {
      throw new InputError('Default export path failed directory confinement check.', 400);
    }
    if (fs.existsSync(candidate)) {
      resolved = candidate;
      break;
    }
  }
  if (!resolved) {
    return null;
  }
  const rawText = fs.readFileSync(resolved, 'utf8');
  return ingestMarkmapSource({
    filename: 'export-nihiltheism-knowledge-graph-2026-11-15.md',
    mediaType: 'text/markdown+markmap',
    rawText,
    storagePath: `public/assets/aistudio/${DEFAULT_EXPORT_FILENAME}`,
    forceRebuild: false
  });
}

/**
 * Deterministically wipes ALL derived KG tables while preserving immutable kg_sources,
 * then replays parseMarkmapCorpus over every registered source inside a single transaction.
 */
export function rebuildKgFromSources(): {
  rebuilt_sources: number;
  total_nodes: number;
  total_edges: number;
  total_discourse_edges: number;
  total_quotes: number;
} {
  const db = getDb();
  const sources = db
    .prepare('SELECT id, filename, media_type, storage_path, raw_text FROM kg_sources ORDER BY ingested_at ASC')
    .all() as Array<{ id: string; filename: string; media_type: string; storage_path: string; raw_text: string }>;

  let totalNodes = 0;
  let totalEdges = 0;
  let totalDiscourse = 0;
  let totalQuotes = 0;

  atomicSavepoint(() => {
    db.exec('DELETE FROM kg_quotes_fts; DELETE FROM kg_quotes; DELETE FROM kg_edges; DELETE FROM kg_discourse_edges; DELETE FROM kg_nodes; DELETE FROM kg_audit_runs;');
    for (const s of sources) {
      const res = ingestMarkmapSource({
        filename: s.filename,
        mediaType: s.media_type,
        rawText: s.raw_text,
        storagePath: s.storage_path,
        forceRebuild: true
      });
      totalNodes += res.nodes_count;
      totalEdges += res.edges_count;
      totalDiscourse += res.discourse_edges_count;
      totalQuotes += res.quotes_count;
    }
  });

  return {
    rebuilt_sources: sources.length,
    total_nodes: totalNodes,
    total_edges: totalEdges,
    total_discourse_edges: totalDiscourse,
    total_quotes: totalQuotes
  };
}

// ============================================================================
// Graph Retrieval, Exact Span Slicing, FTS5 Search & Audit Ledger
// ============================================================================

export function getKgGraph(options: {
  includeWikiVault?: boolean;
  includeLayerB?: boolean;
  includeQuotes?: boolean;
}): KgGraphPayload {
  const db = getDb();
  const includeWikiVault = Boolean(options.includeWikiVault);
  const includeLayerB = Boolean(options.includeLayerB);
  const includeQuotes = Boolean(options.includeQuotes);

  const sources = db
    .prepare('SELECT id, filename, media_type, sha256, byte_length, storage_path, ingested_at, status, schema_version FROM kg_sources ORDER BY ingested_at ASC')
    .all() as unknown as KgSourceRecord[];

  const totalNodesInStore = (db.prepare('SELECT COUNT(*) as c FROM kg_nodes').get() as { c: number }).c;
  const coreNodesInStore = (db.prepare("SELECT COUNT(*) as c FROM kg_nodes WHERE layer = 'core_journal314'").get() as { c: number }).c;
  const wikiNodesInStore = (db.prepare("SELECT COUNT(*) as c FROM kg_nodes WHERE layer = 'wiki_vault'").get() as { c: number }).c;
  const verifiedQuotesCount = (db.prepare('SELECT COUNT(*) as c FROM kg_quotes WHERE verified = 1').get() as { c: number }).c;
  const voicesCount = (db.prepare("SELECT COUNT(*) as c FROM kg_nodes WHERE type = 'thinker' AND layer = 'core_journal314'").get() as { c: number }).c;
  const dupMergedSum = (db.prepare('SELECT COALESCE(SUM(duplicate_occurrences_merged), 0) as s FROM kg_audit_runs').get() as { s: number }).s;

  const layerClause = includeWikiVault ? "layer IN ('core_journal314', 'wiki_vault')" : "layer = 'core_journal314'";
  const typeClause = includeQuotes ? '' : " AND type != 'quote'";

  const nodeRows = db
    .prepare(`SELECT * FROM kg_nodes WHERE ${layerClause}${typeClause} ORDER BY degree DESC, id ASC`)
    .all() as any[];

  const nodes: KgNodeRecord[] = nodeRows.map((r) => ({
    id: r.id,
    source_id: r.source_id,
    type: r.type,
    label: r.label,
    subtitle: r.subtitle,
    layer: r.layer as KgLayerTag,
    part_label: r.part_label,
    tradition_label: r.tradition_label,
    thematic_cross_cut: r.thematic_cross_cut,
    chamber_label: r.chamber_label,
    community_id: r.community_id,
    degree: r.degree,
    betweenness: r.betweenness,
    clustering: r.clustering,
    char_start: r.char_start,
    char_end: r.char_end,
    heading_path: safeJson<string[]>(r.heading_path_json, []),
    metadata: safeJson<Record<string, unknown>>(r.metadata_json, {}),
    schema_version: r.schema_version
  }));

  const returnedNodeIds = new Set(nodes.map((n) => n.id));

  const edgeRows = db
    .prepare(`SELECT * FROM kg_edges WHERE ${layerClause}`)
    .all() as any[];

  const edges: KgEdgeRecord[] = [];
  for (const r of edgeRows) {
    if (!returnedNodeIds.has(r.from_id) || !returnedNodeIds.has(r.to_id)) continue;
    edges.push({
      id: r.id,
      source_id: r.source_id,
      type: r.type,
      from: r.from_id,
      to: r.to_id,
      status: r.status,
      evidence: safeJson(r.evidence_json, []),
      warrant: r.warrant,
      scope_note: r.scope_note,
      confidence: r.confidence,
      layer: r.layer as KgLayerTag,
      extractor: safeJson(r.extractor_json, { model: 'deterministic-markmap-ast', version: '1.0.0', prompt_sha: 'deterministic' }),
      schema: r.schema_version,
      created_at: r.created_at,
      supersedes: r.supersedes
    });
  }

  let discourseEdges: KgDiscourseEdgeRecord[] = [];
  if (includeLayerB) {
    const discRows = db
      .prepare(`SELECT * FROM kg_discourse_edges WHERE ${layerClause} ORDER BY weight DESC LIMIT 600`)
      .all() as any[];
    discourseEdges = discRows
      .filter((r) => returnedNodeIds.has(r.from_id) && returnedNodeIds.has(r.to_id))
      .map((r) => ({
        id: r.id,
        source_id: r.source_id,
        from: r.from_id,
        to: r.to_id,
        window_size: r.window_size,
        weight: r.weight,
        label: 'Co-occurrence (not assertion)',
        layer: r.layer as KgLayerTag,
        sample_spans: safeJson(r.sample_spans_json, []),
        schema: r.schema_version
      }));
  }

  // Return top representative verified quotes attached to returned nodes (so Inspector has immediate quote previews)
  const quoteRows = db
    .prepare(`SELECT * FROM kg_quotes WHERE ${layerClause} LIMIT 500`)
    .all() as any[];
  const quotes: KgQuoteRecord[] = quoteRows.map((r) => ({
    id: r.id,
    source_id: r.source_id,
    node_id: r.node_id,
    start: r.start_offset,
    end: r.end_offset,
    text: r.text,
    heading_path: safeJson<string[]>(r.heading_path_json, []),
    verified: r.verified === 1,
    excerpted_fragment: r.excerpted_fragment === 1,
    truncated_in_export: r.truncated_in_export === 1,
    layer: r.layer as KgLayerTag,
    schema_version: r.schema_version
  }));

  const insights = computeStructuralAnalytics(nodes, edges, sources.length, sources.length);

  return {
    schema_version: KG_SCHEMA_VERSION,
    sources,
    nodes,
    edges,
    discourse_edges: discourseEdges,
    quotes,
    insights,
    counts: {
      total_nodes_in_store: totalNodesInStore,
      core_nodes_in_store: coreNodesInStore,
      wiki_vault_nodes_in_store: wikiNodesInStore,
      returned_nodes: nodes.length,
      returned_layer_a_edges: edges.length,
      returned_layer_b_edges: discourseEdges.length,
      verified_quotes: verifiedQuotesCount,
      voices_count: voicesCount,
      duplicate_occurrences_merged: dupMergedSum
    }
  };
}

export function getKgSpanContext(sourceId: string, start: number, end: number): KgSpanContextResponse {
  if (!sourceId || typeof sourceId !== 'string') {
    throw new InputError('sourceId is required.');
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) {
    throw new InputError('Valid non-negative integer start/end offsets are required.');
  }

  const db = getDb();
  const sourceRow = db
    .prepare('SELECT id, filename, raw_text FROM kg_sources WHERE id = ?')
    .get(sourceId) as { id: string; filename: string; raw_text: string } | undefined;

  if (!sourceRow) {
    throw new InputError('Registered source not found.', 404);
  }

  const raw = sourceRow.raw_text;
  const clampedStart = Math.min(raw.length, Math.max(0, start));
  const clampedEnd = Math.min(raw.length, Math.max(clampedStart, end));
  const exactText = raw.slice(clampedStart, clampedEnd);

  // 400-char surrounding context window (~200 before + ~200 after)
  const ctxStart = Math.max(0, clampedStart - 200);
  const ctxEnd = Math.min(raw.length, clampedEnd + 200);
  const contextBefore = raw.slice(ctxStart, clampedStart);
  const contextAfter = raw.slice(clampedEnd, ctxEnd);

  const quoteMeta = db
    .prepare('SELECT heading_path_json, excerpted_fragment, truncated_in_export FROM kg_quotes WHERE source_id = ? AND start_offset = ? AND end_offset = ? LIMIT 1')
    .get(sourceId, start, end) as
    | { heading_path_json: string; excerpted_fragment: number; truncated_in_export: number }
    | undefined;

  const trimmed = exactText.trim();
  const inferredExcerpt = /(\.\.\.|…)[”"'’)]*$/.test(trimmed) || /^[“"'‘]*(\.\.\.|…)/.test(trimmed);

  return {
    source_id: sourceRow.id,
    filename: sourceRow.filename,
    start: clampedStart,
    end: clampedEnd,
    verified: clampedEnd > clampedStart && exactText.length > 0,
    exact_text: exactText,
    context_before: contextBefore,
    context_after: contextAfter,
    context_start: ctxStart,
    context_end: ctxEnd,
    excerpted_fragment: quoteMeta ? quoteMeta.excerpted_fragment === 1 : inferredExcerpt,
    truncated_in_export: quoteMeta ? quoteMeta.truncated_in_export === 1 : inferredExcerpt,
    heading_path: quoteMeta ? safeJson<string[]>(quoteMeta.heading_path_json, []) : []
  };
}

export function searchKgSpans(query: string, limit = 30): KgSearchSpanHit[] {
  const db = getDb();
  const safeLimit = Math.min(100, Math.max(1, Number.isInteger(limit) ? limit : 30));
  const cleanTokens = query
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 8);

  if (cleanTokens.length === 0) return [];

  const ftsQuery = cleanTokens.map((t) => `"${t.replace(/"/g, '')}"*`).join(' OR ');
  const rows = db
    .prepare(`
      SELECT q.id as quote_id, q.node_id, q.source_id, q.start_offset, q.end_offset, q.text,
             q.heading_path_json, q.verified, q.excerpted_fragment, q.layer,
             s.filename, s.raw_text
      FROM kg_quotes_fts f
      JOIN kg_quotes q ON q.id = f.quote_id
      JOIN kg_sources s ON s.id = q.source_id
      WHERE kg_quotes_fts MATCH ?
      ORDER BY bm25(kg_quotes_fts)
      LIMIT ?
    `)
    .all(ftsQuery, safeLimit) as any[];

  return rows.map((r) => {
    const raw: string = r.raw_text || '';
    const s = Math.max(0, Number(r.start_offset) || 0);
    const e = Math.min(raw.length, Math.max(s, Number(r.end_offset) || 0));
    const ctxStart = Math.max(0, s - 120);
    const ctxEnd = Math.min(raw.length, e + 120);
    return {
      quote_id: r.quote_id,
      node_id: r.node_id,
      source_id: r.source_id,
      filename: r.filename,
      start: s,
      end: e,
      text: r.text,
      heading_path: safeJson<string[]>(r.heading_path_json, []),
      context_before: raw.slice(ctxStart, s),
      context_after: raw.slice(e, ctxEnd),
      verified: r.verified === 1,
      excerpted_fragment: r.excerpted_fragment === 1,
      layer: r.layer as KgLayerTag
    };
  });
}

export function getKgAuditReport(): KgAuditReport {
  const db = getDb();
  const sources = db
    .prepare('SELECT id, filename, media_type, sha256, byte_length, storage_path, ingested_at, status, schema_version FROM kg_sources ORDER BY ingested_at ASC')
    .all() as unknown as KgSourceRecord[];

  const sourcesCompiled = sources.filter((s) => s.status === 'compiled').length;
  const nodesTotal = (db.prepare('SELECT COUNT(*) as c FROM kg_nodes').get() as { c: number }).c;
  const nodesCore = (db.prepare("SELECT COUNT(*) as c FROM kg_nodes WHERE layer = 'core_journal314'").get() as { c: number }).c;
  const nodesWiki = (db.prepare("SELECT COUNT(*) as c FROM kg_nodes WHERE layer = 'wiki_vault'").get() as { c: number }).c;
  const voicesIndexed = (db.prepare("SELECT COUNT(*) as c FROM kg_nodes WHERE type = 'thinker' AND layer = 'core_journal314'").get() as { c: number }).c;

  const nodesByTypeRows = db.prepare('SELECT type, COUNT(*) as c FROM kg_nodes GROUP BY type').all() as Array<{ type: string; c: number }>;
  const nodesByType: Record<string, number> = {};
  for (const r of nodesByTypeRows) nodesByType[r.type] = r.c;

  const quotesTotal = (db.prepare('SELECT COUNT(*) as c FROM kg_quotes').get() as { c: number }).c;
  const quotesVerified = (db.prepare('SELECT COUNT(*) as c FROM kg_quotes WHERE verified = 1').get() as { c: number }).c;
  const quotesUnverifiedDb = (db.prepare('SELECT COUNT(*) as c FROM kg_quotes WHERE verified = 0').get() as { c: number }).c;
  const quotesExcerpted = (db.prepare('SELECT COUNT(*) as c FROM kg_quotes WHERE excerpted_fragment = 1').get() as { c: number }).c;

  const layerATotal = (db.prepare('SELECT COUNT(*) as c FROM kg_edges').get() as { c: number }).c;
  const layerBTotal = (db.prepare('SELECT COUNT(*) as c FROM kg_discourse_edges').get() as { c: number }).c;

  const statusRows = db.prepare('SELECT status, COUNT(*) as c FROM kg_edges GROUP BY status').all() as Array<{ status: KgEdgeStatus; c: number }>;
  const byStatus: Record<KgEdgeStatus, number> = {
    textual: 0,
    inferential: 0,
    editorial: 0,
    disputed: 0
  };
  for (const r of statusRows) {
    if (r.status in byStatus) byStatus[r.status] = r.c;
  }

  const typeRows = db.prepare('SELECT type, COUNT(*) as c FROM kg_edges GROUP BY type').all() as Array<{ type: string; c: number }>;
  const byType: Record<string, number> = {};
  for (const r of typeRows) byType[r.type] = r.c;

  const runRows = db
    .prepare('SELECT duplicate_occurrences_merged, duplicate_subtrees_json, rejected_edges_count, unverified_quotes_count, created_at FROM kg_audit_runs ORDER BY created_at DESC')
    .all() as Array<{
      duplicate_occurrences_merged: number;
      duplicate_subtrees_json: string;
      rejected_edges_count: number;
      unverified_quotes_count: number;
      created_at: string;
    }>;

  let duplicateOccurrencesMerged = 0;
  let rejectedEdgesCount = 0;
  let unverifiedQuotesCount = quotesUnverifiedDb;
  const duplicateSubtrees: KgDuplicateSubtreeEntry[] = [];
  for (const r of runRows) {
    duplicateOccurrencesMerged += r.duplicate_occurrences_merged || 0;
    rejectedEdgesCount += r.rejected_edges_count || 0;
    unverifiedQuotesCount += r.unverified_quotes_count || 0;
    const entries = safeJson<KgDuplicateSubtreeEntry[]>(r.duplicate_subtrees_json, []);
    duplicateSubtrees.push(...entries);
  }

  const graphSnapshot = getKgGraph({ includeWikiVault: false, includeLayerB: false, includeQuotes: false });

  return {
    schema_version: KG_SCHEMA_VERSION,
    sources,
    sources_compiled: sourcesCompiled,
    sources_total: sources.length,
    nodes_total: nodesTotal,
    nodes_core: nodesCore,
    nodes_wiki_vault: nodesWiki,
    nodes_by_type: nodesByType,
    voices_indexed: voicesIndexed,
    quotes_total: quotesTotal,
    quotes_verified: quotesVerified,
    quotes_unverified: unverifiedQuotesCount,
    quotes_excerpted: quotesExcerpted,
    layer_a_edges_total: layerATotal,
    layer_a_edges_by_status: byStatus,
    layer_a_edges_by_type: byType,
    layer_b_edges_total: layerBTotal,
    rejected_edges_count: rejectedEdgesCount,
    duplicate_occurrences_merged: duplicateOccurrencesMerged,
    duplicate_subtrees: duplicateSubtrees,
    coverage_bias: graphSnapshot.insights.coverage_bias,
    last_run_at: runRows[0]?.created_at || null
  };
}

export interface KgNodeDetailResponse {
  node: KgNodeRecord;
  edges: KgEdgeRecord[];
  quotes: KgQuoteRecord[];
  neighbor_nodes: KgNodeRecord[];
}

function mapNodeRow(r: any): KgNodeRecord {
  return {
    id: r.id,
    source_id: r.source_id,
    type: r.type,
    label: r.label,
    subtitle: r.subtitle,
    layer: r.layer as KgLayerTag,
    part_label: r.part_label,
    tradition_label: r.tradition_label,
    thematic_cross_cut: r.thematic_cross_cut,
    chamber_label: r.chamber_label,
    community_id: r.community_id,
    degree: r.degree,
    betweenness: r.betweenness,
    clustering: r.clustering,
    char_start: r.char_start,
    char_end: r.char_end,
    heading_path: safeJson<string[]>(r.heading_path_json, []),
    metadata: safeJson<Record<string, unknown>>(r.metadata_json, {}),
    schema_version: r.schema_version
  };
}

/**
 * Fetches any single KG node by ID across all layers (including Wiki Vault and
 * collapsed communities) along with its incident Layer A edges, neighbor nodes,
 * and verified quotes for zero-dead-click citation inspection.
 */
export function getKgNodeDetailById(nodeId: string): KgNodeDetailResponse {
  const cleanId = typeof nodeId === 'string' ? nodeId.trim() : '';
  if (!cleanId) {
    throw new InputError('Node ID is required.', 400);
  }
  const db = getDb();
  const nodeRow = db.prepare('SELECT * FROM kg_nodes WHERE id = ? LIMIT 1').get(cleanId) as any;
  if (!nodeRow) {
    throw new InputError(`Knowledge graph node not found: ${cleanId}`, 404);
  }

  const node = mapNodeRow(nodeRow);

  const edgeRows = db
    .prepare('SELECT * FROM kg_edges WHERE from_id = ? OR to_id = ? LIMIT 120')
    .all(cleanId, cleanId) as any[];

  const edges: KgEdgeRecord[] = edgeRows.map((r) => ({
    id: r.id,
    source_id: r.source_id,
    type: r.type,
    from: r.from_id,
    to: r.to_id,
    status: r.status,
    evidence: safeJson(r.evidence_json, []),
    warrant: r.warrant,
    scope_note: r.scope_note,
    confidence: r.confidence,
    layer: r.layer as KgLayerTag,
    extractor: safeJson(r.extractor_json, {
      model: 'deterministic-markmap-ast',
      version: '1.0.0',
      prompt_sha: 'deterministic'
    }),
    schema: r.schema_version,
    created_at: r.created_at,
    supersedes: r.supersedes
  }));

  const neighborIds = new Set<string>();
  for (const e of edges) {
    if (e.from !== cleanId) neighborIds.add(e.from);
    if (e.to !== cleanId) neighborIds.add(e.to);
  }

  const neighbor_nodes: KgNodeRecord[] = [];
  if (neighborIds.size > 0) {
    const ids = Array.from(neighborIds).slice(0, 120);
    const placeholders = ids.map(() => '?').join(', ');
    const nbRows = db
      .prepare(`SELECT * FROM kg_nodes WHERE id IN (${placeholders})`)
      .all(...ids) as any[];
    for (const r of nbRows) {
      neighbor_nodes.push(mapNodeRow(r));
    }
  }

  const quoteRows = db
    .prepare('SELECT * FROM kg_quotes WHERE node_id = ? ORDER BY verified DESC, start_offset ASC LIMIT 40')
    .all(cleanId) as any[];

  const quotes: KgQuoteRecord[] = quoteRows.map((r) => ({
    id: r.id,
    source_id: r.source_id,
    node_id: r.node_id,
    start: r.start_offset,
    end: r.end_offset,
    text: r.text,
    heading_path: safeJson<string[]>(r.heading_path_json, []),
    verified: r.verified === 1,
    excerpted_fragment: r.excerpted_fragment === 1,
    truncated_in_export: r.truncated_in_export === 1,
    layer: r.layer as KgLayerTag,
    schema_version: r.schema_version
  }));

  return { node, edges, quotes, neighbor_nodes };
}


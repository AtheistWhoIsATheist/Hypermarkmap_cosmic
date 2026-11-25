/**
 * Deterministic Verification Suite for Nihiltheism Knowledge Graph v1.0.0
 * Covers:
 *  1. Real 1.5 MB REN Markmap export parsing (53 voices, 4 cross-cuts, 5 chambers, 6 confrontations, Wiki Vault isolation)
 *  2. 100% programmatic substring offset verification & verbatim fragment preservation
 *  3. Subtree deduplication audit accounting
 *  4. Closed v1.0.0 node/edge schema + write-time edge validator (reification & unverified span guards)
 *  5. Layer A vs Layer B strict separation & Infranodus-lineage structural analytics
 *  6. Transactional SQLite persistence, FTS5 span search, 400-char context inspection, and deterministic Rebuild
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  KG_EDGE_TYPES,
  KG_NODE_TYPES,
  KG_SCHEMA_VERSION,
  type KgEdgeRecord
} from '../shared/kgTypes';
import {
  DISCOURSE_WINDOW_SIZE,
  parseMarkmapCorpus,
  validateKgEdge
} from '../server/markmapIngest';

const EXPORT_FILENAME = 'export-nihiltheism-knowledge-graph-2026-11-15_11012381.md';
const EXPORT_PATH = path.resolve(process.cwd(), 'public/assets/aistudio', EXPORT_FILENAME);

interface TestCase {
  name: string;
  fn: () => Promise<void> | void;
}

const tests: TestCase[] = [];
function test(name: string, fn: () => Promise<void> | void) {
  tests.push({ name, fn });
}

const rawExportText = fs.readFileSync(EXPORT_PATH, 'utf8');
const rawSha = crypto.createHash('sha256').update(rawExportText).digest('hex');
const parsedExport = parseMarkmapCorpus({
  sourceId: `src:${rawSha.slice(0, 16)}`,
  filename: EXPORT_FILENAME,
  rawText: rawExportText
});

test('1. Real 1.5 MB export exists and parses with valid SHA-256 source record', () => {
  assert.ok(rawExportText.length > 1_000_000, 'Expected >1MB export text');
  assert.equal(parsedExport.sha256, rawSha);
  assert.match(parsedExport.source_id, /^src:[0-9a-f]{16}$/);
  assert.ok(parsedExport.nodes.length > 100, `Expected >100 nodes, got ${parsedExport.nodes.length}`);
  assert.ok(parsedExport.edges.length > 100, `Expected >100 Layer A edges, got ${parsedExport.edges.length}`);
});

test('2. Extracts all 53 canonical Journal314 voices across Parts I–VII', () => {
  const coreThinkers = parsedExport.nodes.filter(
    (n) => n.type === 'thinker' && n.layer === 'core_journal314'
  );
  const voiceNumbers = new Set<number>();
  for (const n of coreThinkers) {
    const vn = Number(n.metadata?.voiceNumber ?? n.metadata?.voice_number);
    if (Number.isInteger(vn) && vn >= 1 && vn <= 53) {
      voiceNumbers.add(vn);
    }
  }
  const missingVoices: number[] = [];
  for (let i = 1; i <= 53; i++) {
    if (!voiceNumbers.has(i)) missingVoices.push(i);
  }
  assert.equal(
    voiceNumbers.size,
    53,
    `Expected all 53 voices indexed, found ${voiceNumbers.size} (coreThinkers=${coreThinkers.length}); missing: ${missingVoices.join(', ')}`
  );

  const v1 = coreThinkers.find((n) => Number(n.metadata?.voiceNumber ?? n.metadata?.voice_number) === 1);
  const v53 = coreThinkers.find((n) => Number(n.metadata?.voiceNumber ?? n.metadata?.voice_number) === 53);
  assert.ok(v1 && /Jesus Christ/i.test(v1.label), `Expected voice 1 Jesus Christ, got ${v1?.label}`);
  assert.ok(v53 && /Heidegger/i.test(v53.label), `Expected voice 53 Martin Heidegger, got ${v53?.label}`);
});

test('3. Captures Thematic Cross-Cuts (T1, T2, T6, T13), 5 Chambers, 6 Confrontations, Axioms & Urgent Questions', () => {
  const crossCuts = new Set(
    parsedExport.nodes
      .map((n) => n.thematic_cross_cut)
      .filter((v): v is string => Boolean(v))
  );
  for (const code of ['T1', 'T2', 'T6', 'T13']) {
    assert.ok(
      [...crossCuts].some((c) => c.startsWith(code)),
      `Expected Thematic Cross-Cut ${code} in [${[...crossCuts].join(', ')}]`
    );
  }

  const chambers = new Set(
    parsedExport.nodes
      .map((n) => n.chamber_label)
      .filter((v): v is string => Boolean(v))
  );
  assert.ok(
    chambers.size >= 5,
    `Expected at least 5 chambers, got ${chambers.size}: [${[...chambers].join(', ')}]`
  );

  const comparativeEdges = parsedExport.edges.filter(
    (e) =>
      e.type === 'RESONATES_WITH' ||
      e.type === 'INCOMMENSURABLE_WITH' ||
      e.type === 'RECASTS'
  );
  assert.ok(
    comparativeEdges.length >= 6,
    `Expected >=6 comparative edges from Six Confrontations, got ${comparativeEdges.length}`
  );
  for (const edge of comparativeEdges) {
    assert.equal(edge.status, 'editorial', `Comparative edge ${edge.id} must have status editorial`);
    assert.ok(
      edge.scope_note && edge.scope_note.trim().length > 10,
      `Comparative edge ${edge.id} must have non-empty scope_note`
    );
  }

  const aporias = parsedExport.nodes.filter(
    (n) => n.type === 'aporia' && n.layer === 'core_journal314'
  );
  assert.ok(aporias.length >= 5, `Expected >=5 urgent aporia nodes, got ${aporias.length}`);
});

test('4. Isolates Wiki Vault Export into layer = "wiki_vault"', () => {
  const wikiNodes = parsedExport.nodes.filter((n) => n.layer === 'wiki_vault');
  const coreNodes = parsedExport.nodes.filter((n) => n.layer === 'core_journal314');
  assert.ok(wikiNodes.length > 50, `Expected >50 wiki_vault nodes, got ${wikiNodes.length}`);
  assert.ok(coreNodes.length > 100, `Expected >100 core_journal314 nodes, got ${coreNodes.length}`);
});

test('5. 100% programmatic verbatim quote offset verification & fragment preservation', () => {
  assert.ok(parsedExport.quotes.length > 50, `Expected >50 extracted quotes, got ${parsedExport.quotes.length}`);
  assert.equal(
    parsedExport.unverified_quotes_count,
    0,
    `Expected 0 unverified quotes, got ${parsedExport.unverified_quotes_count}`
  );

  let fragmentCount = 0;
  for (const q of parsedExport.quotes) {
    assert.equal(q.verified, true, `Quote ${q.id} must be verified`);
    const sliced = rawExportText.slice(q.start, q.end);
    assert.equal(
      sliced,
      q.text,
      `Verbatim offset mismatch for quote ${q.id} (${q.start}..${q.end})`
    );
    if (q.excerpted_fragment) {
      fragmentCount++;
      assert.equal(q.truncated_in_export, true);
      assert.ok(
        /(\.\.\.|…)[”"'’)]*$|^[“"'‘]*(\.\.\.|…)/.test(q.text.trim()),
        `Excerpted fragment quote ${q.id} must preserve ellipsis verbatim: ${q.text.slice(-30)}`
      );
    }
  }
  assert.ok(fragmentCount > 0, 'Expected trailing-ellipsis excerpted fragments to be flagged');
});

test('6. Deterministic subtree deduplication merges repeated standalone sections', () => {
  assert.ok(
    parsedExport.duplicate_occurrences_merged > 0,
    `Expected duplicate_occurrences_merged > 0, got ${parsedExport.duplicate_occurrences_merged}`
  );
  assert.ok(
    parsedExport.duplicate_subtrees.length > 0,
    'Expected duplicate_subtrees audit records'
  );
});

test('7. Closed v1.0.0 taxonomy & strict Layer A / Layer B separation', () => {
  const nodeTypeSet = new Set<string>(KG_NODE_TYPES);
  const edgeTypeSet = new Set<string>(KG_EDGE_TYPES);

  for (const n of parsedExport.nodes) {
    assert.ok(nodeTypeSet.has(n.type), `Invalid node type: ${n.type}`);
    assert.equal(n.schema_version, KG_SCHEMA_VERSION);
  }

  for (const e of parsedExport.edges) {
    assert.ok(edgeTypeSet.has(e.type), `Invalid Layer A edge type: ${e.type}`);
    const validation = validateKgEdge(e);
    assert.equal(validation.valid, true, `Layer A edge ${e.id} failed validation: ${validation.reason}`);
  }

  assert.ok(
    parsedExport.discourse_edges.length > 10,
    `Expected >10 Layer B discourse co-occurrence edges, got ${parsedExport.discourse_edges.length}`
  );
  for (const d of parsedExport.discourse_edges) {
    assert.equal(d.window_size, DISCOURSE_WINDOW_SIZE);
    assert.equal(d.label, 'Co-occurrence (not assertion)');
    assert.ok(d.weight >= 1);
  }
});

test('8. Write-time edge validator rejects banned types, unverified textual spans, and reified comparisons', () => {
  const baseEdge: KgEdgeRecord = {
    id: 'e:0123456789abcdef',
    source_id: 'src:1234567890abcdef',
    type: 'CRITIQUES',
    from: 'thn:a',
    to: 'pos:b',
    status: 'textual',
    evidence: [
      {
        source_id: 'src:1234567890abcdef',
        start: 10,
        end: 40,
        quote_id: 'qte:1234567890abcdef',
        verified: true
      }
    ],
    warrant: null,
    scope_note: null,
    confidence: 0.9,
    layer: 'core_journal314',
    extractor: { model: 'deterministic-test', version: '1.0.0', prompt_sha: 'test' },
    schema: KG_SCHEMA_VERSION,
    created_at: new Date().toISOString(),
    supersedes: null
  };

  assert.equal(validateKgEdge(baseEdge).valid, true, 'Valid textual edge should pass');

  // Banned untyped relation
  assert.equal(
    validateKgEdge({ ...baseEdge, type: 'related_to' as unknown as KgEdgeRecord['type'] }).valid,
    false,
    'Must reject untyped related_to'
  );

  // Textual without verified span
  assert.equal(
    validateKgEdge({
      ...baseEdge,
      evidence: [{ ...baseEdge.evidence[0], verified: false }]
    }).valid,
    false,
    'Must reject textual edge with unverified span'
  );

  // Comparative edge with textual status (reification violation)
  assert.equal(
    validateKgEdge({
      ...baseEdge,
      type: 'RESONATES_WITH',
      status: 'textual',
      warrant: 'test warrant',
      scope_note: 'test scope note'
    }).valid,
    false,
    'Must reject comparative edge with status !== editorial'
  );

  // Comparative edge with empty scope_note (reification guard)
  assert.equal(
    validateKgEdge({
      ...baseEdge,
      type: 'RESONATES_WITH',
      status: 'editorial',
      warrant: 'test warrant',
      scope_note: '   '
    }).valid,
    false,
    'Must reject comparative edge with empty scope_note'
  );

  // Valid comparative editorial edge passes
  assert.equal(
    validateKgEdge({
      ...baseEdge,
      type: 'RESONATES_WITH',
      status: 'editorial',
      warrant: 'Six Confrontations synthesis',
      scope_note: 'Structural resonance only; not shared historical ancestry.'
    }).valid,
    true,
    'Valid comparative editorial edge with non-empty scope_note should pass'
  );

  // Inferential edge without warrant rejected
  assert.equal(
    validateKgEdge({
      ...baseEdge,
      type: 'INFLUENCED_BY',
      status: 'inferential',
      warrant: null
    }).valid,
    false,
    'Must reject inferential edge without warrant'
  );
});

test('9. Infranodus-lineage structural analytics compute communities, brokers, structural holes & bias', () => {
  const analytics = parsedExport.insights;

  assert.ok(analytics.communities.length >= 2, `Expected >=2 communities, got ${analytics.communities.length}`);
  assert.ok(analytics.brokers.length >= 3, `Expected >=3 brokers, got ${analytics.brokers.length}`);
  assert.ok(analytics.structural_holes.length >= 1, `Expected >=1 structural hole, got ${analytics.structural_holes.length}`);
  for (const hole of analytics.structural_holes) {
    assert.equal(hole.is_question_not_claim, true);
    assert.ok(hole.question.length > 10);
    assert.ok(hole.test_query.length > 3);
  }
  assert.ok(Number.isFinite(analytics.coverage_bias.top3_concentration_pct));
  assert.ok(analytics.coverage_bias.top3_concentration_pct >= 0 && analytics.coverage_bias.top3_concentration_pct <= 100);
});

test('10. Transactional SQLite ingest, FTS5 span search, 400-char context & deterministic Rebuild', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-test-'));
  process.env.DATA_DIR = tmpDir;

  try {
    const kgService = await import('../server/kgService');
    const dbMod = await import('../server/db');

    const ingestResult = kgService.ingestMarkmapSource({
      filename: EXPORT_FILENAME,
      rawText: rawExportText
    });
    assert.equal(ingestResult.already_ingested, false);
    assert.equal(ingestResult.unverified_quotes_count, 0);
    assert.ok(ingestResult.nodes_count > 100);

    // Idempotent second ingest returns already_ingested = true without duplicating rows
    const secondIngest = kgService.ingestMarkmapSource({
      filename: EXPORT_FILENAME,
      rawText: rawExportText
    });
    assert.equal(secondIngest.already_ingested, true);

    const beforeGraph = kgService.getKgGraph({ includeWikiVault: true, includeLayerB: true, includeQuotes: true });
    const beforeEdgeIds = beforeGraph.edges.map((e) => e.id).sort();
    const auditBefore = kgService.getKgAuditReport();
    assert.equal(auditBefore.voices_indexed, 53, `Expected 53 voices in SQLite audit, got ${auditBefore.voices_indexed}`);
    assert.equal(auditBefore.quotes_unverified, 0);

    // Test 400-char span context endpoint logic
    const sampleQuote = beforeGraph.quotes[0];
    assert.ok(sampleQuote, 'Expected at least one persisted quote');
    const spanCtx = kgService.getKgSpanContext(
      sampleQuote.source_id,
      sampleQuote.start,
      sampleQuote.end
    );
    assert.ok(spanCtx, 'Expected span context response');
    assert.equal(spanCtx.verified, true);
    assert.equal(spanCtx.exact_text, sampleQuote.text);
    assert.ok(spanCtx.context_before.length <= 200);
    assert.ok(spanCtx.context_after.length <= 200);

    // Test FTS5 verbatim span search
    const hits = kgService.searchKgSpans('groundless', 10);
    assert.ok(hits.length > 0, 'Expected FTS5 span hits for "groundless"');
    for (const hit of hits) {
      assert.equal(hit.verified, true);
      assert.ok(hit.end > hit.start);
    }

    // Test deterministic Rebuild from persisted raw source
    const rebuildSummary = kgService.rebuildKgFromSources();
    const afterGraph = kgService.getKgGraph({ includeWikiVault: true, includeLayerB: true, includeQuotes: true });
    const afterEdgeIds = afterGraph.edges.map((e) => e.id).sort();
    const auditAfter = kgService.getKgAuditReport();

    assert.equal(rebuildSummary.rebuilt_sources, 1);
    assert.equal(afterGraph.nodes.length, beforeGraph.nodes.length, 'Rebuild must preserve exact node count');
    assert.equal(afterGraph.edges.length, beforeGraph.edges.length, 'Rebuild must preserve exact edge count');
    assert.equal(afterGraph.quotes.length, beforeGraph.quotes.length, 'Rebuild must preserve exact quote count');
    assert.deepEqual(afterEdgeIds, beforeEdgeIds, 'Rebuild must produce identical deterministic edge IDs');
    assert.equal(auditAfter.quotes_unverified, 0);

    dbMod.closeDb();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

async function run() {
  let passed = 0;
  let failed = 0;
  console.log(`\nRunning Nihiltheism Knowledge Graph v1.0.0 Verification Suite (${tests.length} tests)...\n`);
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`  PASS  ${t.name}`);
      passed++;
    } catch (err) {
      console.error(`  FAIL  ${t.name}`);
      console.error(`        ${err instanceof Error ? err.message : String(err)}`);
      failed++;
    }
  }
  console.log(`\nEmpirical Parse Summary (1.5 MB Export):`);
  console.log(`  Nodes: ${parsedExport.nodes.length} (Core Journal314: ${parsedExport.nodes.filter((n) => n.layer === 'core_journal314').length}, Wiki Vault: ${parsedExport.nodes.filter((n) => n.layer === 'wiki_vault').length})`);
  console.log(`  Layer A Edges: ${parsedExport.edges.length} | Layer B Discourse Edges: ${parsedExport.discourse_edges.length}`);
  console.log(`  Verified Quotes: ${parsedExport.quotes.length} | Unverified Quotes: ${parsedExport.unverified_quotes_count}`);
  console.log(`  Duplicate Occurrences Merged: ${parsedExport.duplicate_occurrences_merged}`);
  console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run();

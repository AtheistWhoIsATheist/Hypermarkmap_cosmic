/**
 * Automated Verification Suite for JOURNAL314 Ω — Nihiltheistic Philosophical Companion
 * (tests/philosopherChat.test.ts)
 *
 * Covers all 9 architectural upgrades using standalone node:assert/strict assertions:
 * 1. Client context serialization (6k cap, <=16 neighbors, degree===0 orphan preservation, clientNodeIndex)
 * 2. Dual history trim (<=12 turns & <=24,000 chars) + per-turn node focus anchors
 * 3. Mode-aware 3-tier retrieval (SQLite Core > Wiki Vault, includeWikiVault guard, markdown/demo client index, Tier 3 fallback)
 * 4. Off-canvas SQLite zero-dead-click node detail lookup (getKgNodeDetailById)
 * 5. Ranked citation verification & label auto-healing tie-breaker + [unindexed] degradation
 * 6. Mechanical verbatim quote-span audit (exact match pass vs [paraphrase/unverified span] tagging)
 * 7. Capability-gated ThinkingLevel + 400/403/404/429 model fallback ladder + fallbackNotice
 * 8. SSE event framing + retrieval -> delta -> verified callback sequencing
 * 9. XSS-inert zero-HTML AST tokenizer + scholarly Markdown export + validation/503 error guards
 */

import assert from 'node:assert/strict';
import type { PositionedVisualNode, BundledVisualEdge } from '../src/utils/graphSpatialEngine';
import type { ModelCandidateSpec, PersistedChatMessage } from '../shared/chatTypes';
import {
  CLIENT_MAX_CORPUS_CHARS,
  CLIENT_MAX_NEIGHBORS,
  formatThreadAsMarkdown,
  generateQuickInquiryChips,
  parseMessageSegments,
  prepareHistoryForRequest,
  serializeGraphContext,
} from '../src/services/chatContextService';
import {
  auditVerbatimQuotes,
  collectGroundedContext,
  executePhilosopherChat,
  extractSearchKeywords,
  formatSseFrame,
  getModelTierRegistry,
  trimConversationHistory,
  verifyAndFilterCitations,
  type NodeResolutionEntry,
} from '../server/geminiChatService';
import { ensureDefaultCorpusIngested, getKgGraph, getKgNodeDetailById } from '../server/kgService';
import { InputError } from '../server/errors';

interface TestCase {
  name: string;
  fn: () => Promise<void> | void;
}

const tests: TestCase[] = [];
function test(name: string, fn: () => Promise<void> | void) {
  tests.push({ name, fn });
}

function makeVisualNode(id: string, title: string, extra: Partial<PositionedVisualNode> = {}): PositionedVisualNode {
  return {
    id,
    title,
    canvasLabel: title,
    description: `${title} description`,
    level: 1,
    x: 0,
    y: 0,
    radius: 10,
    color: '#38bdf8',
    glowColor: '#00e5ff',
    type: 'concept',
    nodeKind: 'concept',
    degree: 0,
    ...extra,
  } as PositionedVisualNode;
}

// ---------------------------------------------------------------------------
// 1. Client Context Serialization (6k cap, 16-neighbor cap, orphan preservation)
// ---------------------------------------------------------------------------
test('serializeGraphContext enforces 6,000-char cap, 16-neighbor cap, and preserves degree===0 orphans', () => {
  const longText = 'Groundlessness unfolds through apophatic phenomenology. '.repeat(220); // > 11k chars
  const focusNode = makeVisualNode('node_focus', 'Absolute Groundlessness', {
    description: longText,
    degree: 24,
  });

  const graphNodes: PositionedVisualNode[] = [focusNode];
  const graphEdges: BundledVisualEdge[] = [];
  for (let i = 1; i <= 25; i += 1) {
    const nb = makeVisualNode(`nb_${i}`, `Neighbor Concept ${i}`, { degree: i });
    graphNodes.push(nb);
    graphEdges.push({
      id: `e_${i}`,
      source: focusNode.id,
      target: nb.id,
      relationType: 'ELABORATES',
      weight: 1,
    } as unknown as BundledVisualEdge);
  }

  const res = serializeGraphContext({
    selectedNode: focusNode,
    graphNodes,
    graphEdges,
    activeMode: 'markdown',
    includeWikiVault: false,
    includeLayerB: false,
    showIsolatedNodes: true,
    activeCollapseDepth: null,
    searchQuery: '',
    totalNodeCount: graphNodes.length,
  });

  assert.ok(res.selectedNodeContext);
  assert.ok(res.selectedNodeContext.corpusText.length <= CLIENT_MAX_CORPUS_CHARS);
  assert.ok(res.selectedNodeContext.corpusText.endsWith('[truncated]'));
  assert.equal(res.selectedNodeContext.neighbors.length, CLIENT_MAX_NEIGHBORS);
  assert.equal(res.clientNodeIndex.length, graphNodes.length);

  // Orphan node (degree === 0) preservation
  const orphanNode = makeVisualNode('node_orphan', 'Isolated Aporia', { degree: 0 });
  const orphanRes = serializeGraphContext({
    selectedNode: orphanNode,
    graphNodes: [orphanNode],
    graphEdges: [],
    activeMode: 'demo',
    includeWikiVault: false,
    includeLayerB: false,
    showIsolatedNodes: true,
    activeCollapseDepth: null,
    searchQuery: '',
    totalNodeCount: 1,
  });
  assert.ok(orphanRes.selectedNodeContext);
  assert.equal(orphanRes.selectedNodeContext.id, 'node_orphan');
  assert.equal(orphanRes.selectedNodeContext.degree, 0);
  assert.equal(orphanRes.selectedNodeContext.neighbors.length, 0);

  // Quick inquiry chips adapt between selected node and macro mode
  const focusedChips = generateQuickInquiryChips(orphanRes.selectedNodeContext);
  const macroChips = generateQuickInquiryChips(null);
  assert.equal(focusedChips.length, 4);
  assert.equal(macroChips.length, 4);
  assert.ok(focusedChips[0].label.includes('Isolated Aporia'));
  assert.notEqual(focusedChips[0].id, macroChips[0].id);
});

// ---------------------------------------------------------------------------
// 2. Dual History Cap (<= 12 turns AND <= 24,000 chars) + Per-Turn Node Anchors
// ---------------------------------------------------------------------------
test('dual history cap enforces <=12 turns and <=24,000 chars while preserving focusedNode anchors', () => {
  const messages: PersistedChatMessage[] = [];
  for (let i = 1; i <= 18; i += 1) {
    messages.push({
      id: `m_${i}`,
      role: i % 2 === 1 ? 'user' : 'assistant',
      content: `Turn ${i}: ${'x'.repeat(2500)}`,
      timestamp: new Date().toISOString(),
      focusedNodeId: i % 2 === 1 ? `node_${i}` : undefined,
      focusedNodeLabel: i % 2 === 1 ? `Concept ${i}` : undefined,
    });
  }

  const clientTrimmed = prepareHistoryForRequest(messages);
  assert.ok(clientTrimmed.length <= 12);
  const clientChars = clientTrimmed.reduce((acc, m) => acc + m.content.length, 0);
  assert.ok(clientChars <= 24_000, `Expected <= 24000 chars, got ${clientChars}`);
  assert.equal(clientTrimmed[clientTrimmed.length - 1].content.startsWith('Turn 18:'), true);

  const anchoredUser = clientTrimmed.find((m) => m.role === 'user');
  assert.ok(anchoredUser?.focusedNodeId?.startsWith('node_'));
  assert.ok(anchoredUser?.focusedNodeLabel?.startsWith('Concept '));

  const serverTrimmed = trimConversationHistory(messages, 12, 24_000);
  assert.ok(serverTrimmed.length <= 12);
  const serverChars = serverTrimmed.reduce((acc, m) => acc + m.content.length, 0);
  assert.ok(serverChars <= 24_000);
});

// ---------------------------------------------------------------------------
// 3. Stopword-Cleaned Unicode Keyword Extraction & Mode-Aware 3-Tier Retrieval
// ---------------------------------------------------------------------------
test('extractSearchKeywords strips stopwords/diacritics and collectGroundedContext scopes retrieval by mode', async () => {
  const kws = extractSearchKeywords('How does Nāgārjuna śūnyatā relate to Nietzsche and Heidegger?');
  assert.ok(kws.includes('nagarjuna'));
  assert.ok(kws.includes('sunyata'));
  assert.ok(kws.includes('nietzsche'));
  assert.ok(kws.includes('heidegger'));
  assert.ok(!kws.includes('how'));
  assert.ok(!kws.includes('does'));

  ensureDefaultCorpusIngested();

  // SQLite mode with includeWikiVault: false excludes wiki_vault nodes
  const sqlBundle = await collectGroundedContext({
    messages: [{ role: 'user', content: 'Compare Nietzsche and Eckhart on groundlessness' }],
    activeMode: 'sqlite',
    includeWikiVault: false,
  });
  assert.ok(sqlBundle.retrievedCount > 0, 'Expected SQLite retrieval hits');
  for (const entry of sqlBundle.knownNodesById.values()) {
    assert.notEqual(entry.layer, 'wiki_vault');
  }

  // Markdown mode uses clientNodeIndex and falls back to Tier 3 backbone when query has zero hits
  const mdZeroHit = await collectGroundedContext({
    messages: [{ role: 'user', content: 'zzzzUnmatchedToken12345' }],
    activeMode: 'markdown',
    clientNodeIndex: [
      { id: 'md_root', label: 'Nihiltheistic Architecture', degree: 12, snippet: 'Core root' },
      { id: 'md_leaf', label: 'Void Operator', degree: 2, snippet: 'Apophatic cut' },
    ],
  });
  assert.equal(mdZeroHit.groundingMode, 'backbone_fallback');
  assert.ok(mdZeroHit.knownNodesById.has('md_root'));
});

// ---------------------------------------------------------------------------
// 4. Off-Canvas SQLite Node Detail Resolution (Zero Dead Clicks)
// ---------------------------------------------------------------------------
test('getKgNodeDetailById resolves any SQLite node with edges and quotes for off-canvas inspection', () => {
  ensureDefaultCorpusIngested();
  const fullGraph = getKgGraph({ includeWikiVault: true, includeLayerB: false, includeQuotes: false });
  assert.ok(fullGraph.nodes.length > 0);
  const sampleNode = fullGraph.nodes[0];
  const detail = getKgNodeDetailById(sampleNode.id);
  assert.equal(detail.node.id, sampleNode.id);
  assert.equal(detail.node.label, sampleNode.label);
  assert.ok(Array.isArray(detail.edges));
  assert.ok(Array.isArray(detail.quotes));
  assert.ok(Array.isArray(detail.neighbor_nodes));

  assert.throws(() => getKgNodeDetailById('nonexistent_node_99999'), (err: unknown) => {
    return err instanceof InputError && err.status === 404;
  });
});

// ---------------------------------------------------------------------------
// 5. Ranked Label Auto-Healing Tie-Breaker & [unindexed] Degradation
// ---------------------------------------------------------------------------
test('verifyAndFilterCitations heals stale IDs by rank (Selected > Core > Wiki) and degrades unmatched IDs', () => {
  const knownById = new Map<string, NodeResolutionEntry>([
    ['n_sel', { id: 'n_sel', label: 'Void', kind: 'concept', layer: 'core_journal314', degree: 1, priorityRank: 1 }],
    ['n_core', { id: 'n_core', label: 'Nietzsche', kind: 'thinker', layer: 'core_journal314', degree: 42, priorityRank: 2 }],
    ['n_wiki', { id: 'n_wiki', label: 'Nietzsche', kind: 'thinker', layer: 'wiki_vault', degree: 99, priorityRank: 3 }],
  ]);

  const byLabel = new Map<string, NodeResolutionEntry[]>([
    ['void', [knownById.get('n_sel')!]],
    ['nietzsche', [knownById.get('n_wiki')!, knownById.get('n_core')!]],
  ]);

  const labelLookup = (raw: string): NodeResolutionEntry | null => {
    const list = byLabel.get(raw.trim().toLowerCase());
    if (!list || list.length === 0) return null;
    return [...list].sort((a, b) => a.priorityRank - b.priorityRank || (b.degree ?? 0) - (a.degree ?? 0))[0];
  };

  const reply =
    'Inspect [[node:n_sel|Void]], [[node:hallucinated_id|Nietzsche]], and [[node:fake_999|Imaginary Thinker]].';

  const { sanitizedReply, citedNodes } = verifyAndFilterCitations(reply, knownById, labelLookup);

  assert.ok(sanitizedReply.includes('[[node:n_sel|Void]]'));
  // Auto-healed to Core Journal314 (priorityRank 2) over higher-degree Wiki Vault (priorityRank 3)
  assert.ok(sanitizedReply.includes('[[node:n_core|Nietzsche]]'));
  // Unmatched ID degraded cleanly without a broken node link
  assert.ok(sanitizedReply.includes('Imaginary Thinker [unindexed]'));
  assert.ok(!sanitizedReply.includes('fake_999'));
  assert.equal(citedNodes.length, 2);
  assert.deepEqual(
    citedNodes.map((c) => c.id),
    ['n_sel', 'n_core']
  );
});

// ---------------------------------------------------------------------------
// 6. Mechanical Verbatim Quote-Span Audit
// ---------------------------------------------------------------------------
test('auditVerbatimQuotes validates verbatim corpus quotes and tags unmatched >=25-char quotes', () => {
  const verifiedPassage =
    'Nihilism stands at the door: whence comes this uncanniest of all guests into the clearing of being?';
  const reply = [
    `As attested verbatim: "${verifiedPassage}"`,
    'By contrast, a fabricated line: "This invented quotation does not exist anywhere in the corpus passages."',
  ].join('\n');

  const { auditedReply, quoteAudit } = auditVerbatimQuotes(reply, [verifiedPassage]);

  assert.equal(quoteAudit.totalQuotedSpans, 2);
  assert.equal(quoteAudit.verifiedQuotedSpans, 1);
  assert.equal(quoteAudit.unverifiedCount, 1);
  assert.ok(auditedReply.includes(`"${verifiedPassage}"`));
  assert.ok(!auditedReply.includes(`"${verifiedPassage}" [paraphrase/unverified span]`));
  assert.ok(
    auditedReply.includes(
      '"This invented quotation does not exist anywhere in the corpus passages." [paraphrase/unverified span]'
    )
  );
});

// ---------------------------------------------------------------------------
// 7. Capability-Gated ThinkingLevel + 400/403/404/429 Model Fallback Ladder
// ---------------------------------------------------------------------------
test('executePhilosopherChat gates thinkingLevel per model and steps down on 400/403/404/429 with fallbackNotice', async () => {
  const registry = getModelTierRegistry({});
  assert.equal(registry.fast.candidates[0].model, 'gemini-3.1-flash-lite');
  assert.equal(registry.fast.candidates[0].supportsThinkingLevel, false);
  assert.equal(registry.general.candidates[0].model, 'gemini-4-hydrogen');
  assert.equal(registry.general.candidates[0].supportsThinkingLevel, true);
  assert.equal(registry.general.candidates[0].thinkingLevel, 'MEDIUM');
  assert.equal(registry.deep.candidates[0].model, 'gemini-4-carbon');
  assert.equal(registry.deep.candidates[0].thinkingLevel, 'HIGH');

  const attempted: ModelCandidateSpec[] = [];
  const sseEvents: Array<{ type: string; payload: unknown }> = [];

  const result = await executePhilosopherChat(
    {
      messages: [{ role: 'user', content: 'Test deep tier step-down' }],
      activeMode: 'markdown',
      modelTier: 'deep',
      roleMode: 'critic',
      clientNodeIndex: [{ id: 'c_1', label: 'Aporia of Ground', degree: 5, snippet: 'Core tension' }],
    },
    {
      callbacks: {
        onRetrieval: (ev) => sseEvents.push({ type: 'retrieval', payload: ev }),
        onDelta: (ev) => sseEvents.push({ type: 'delta', payload: ev }),
      },
      streamExecutor: async function* ({ candidate }) {
        attempted.push(candidate);
        if (candidate.model === 'gemini-4-carbon') {
          const e = new Error('Model not found (404)') as Error & { status?: number };
          e.status = 404;
          throw e;
        }
        if (candidate.model === 'gemini-4-neon') {
          const e = new Error('Permission denied (403)') as Error & { status?: number };
          e.status = 403;
          throw e;
        }
        if (candidate.model === 'gemini-4-hydrogen') {
          const e = new Error('Quota exhausted (429)') as Error & { status?: number };
          e.status = 429;
          throw e;
        }
        yield 'Grounded critique referencing ';
        yield '[[node:c_1|Aporia of Ground]].';
      },
    }
  );

  assert.deepEqual(
    attempted.map((c) => c.model),
    ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite']
  );
  assert.equal(attempted[0].supportsThinkingLevel, true);
  assert.equal(attempted[3].supportsThinkingLevel, false);
  assert.equal(result.modelUsed, 'gemini-3.1-flash-lite');
  assert.ok(result.fallbackNotice && result.fallbackNotice.includes('gemini-4-carbon'));
  assert.ok(result.fallbackNotice && result.fallbackNotice.includes('gemini-3.1-flash-lite'));
  assert.equal(result.citedNodes.length, 1);
  assert.equal(result.citedNodes[0].id, 'c_1');

  // Verify SSE callback ordering: retrieval first, then delta chunks
  assert.equal(sseEvents[0].type, 'retrieval');
  assert.equal(sseEvents[1].type, 'delta');
  assert.equal(sseEvents[2].type, 'delta');

  const frame = formatSseFrame('retrieval', sseEvents[0].payload);
  assert.ok(frame.startsWith('event: retrieval\ndata: {'));
  assert.ok(frame.endsWith('\n\n'));
});

// ---------------------------------------------------------------------------
// 8. Zero-HTML XSS-Inert AST Tokenizer & Markdown Export
// ---------------------------------------------------------------------------
test('parseMessageSegments keeps raw HTML strictly inert and formatThreadAsMarkdown renders scholarly links', () => {
  const xssPayload =
    'Check <script>alert(1)</script> and <img src=x onerror=alert(2)> alongside [[node:n1|Eckhart]] and **bold**.';
  const blocks = parseMessageSegments(xssPayload, [{ id: 'n1', label: 'Eckhart', verified: true }]);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'paragraph');

  const textTokens = blocks[0].tokens.filter((t) => t.type === 'text').map((t) => t.value).join('');
  assert.ok(textTokens.includes('<script>alert(1)</script>'));
  assert.ok(textTokens.includes('<img src=x onerror=alert(2)>'));

  const citTok = blocks[0].tokens.find((t) => t.type === 'citation');
  assert.ok(citTok && citTok.type === 'citation');
  assert.equal(citTok.nodeId, 'n1');
  assert.equal(citTok.label, 'Eckhart');

  const md = formatThreadAsMarkdown(
    [
      {
        id: 'u1',
        role: 'user',
        content: 'Analyze Eckhart',
        timestamp: '2026-11-27T00:00:00Z',
        focusedNodeId: 'n1',
        focusedNodeLabel: 'Eckhart',
      },
      {
        id: 'a1',
        role: 'assistant',
        content: 'See [[node:n1|Eckhart]] on detachment.',
        timestamp: '2026-11-27T00:00:01Z',
        modelUsed: 'gemini-4-hydrogen',
        roleMode: 'synthesis',
        retrievedCount: 4,
        quoteCount: 2,
        citedNodes: [{ id: 'n1', label: 'Eckhart', verified: true }],
      },
    ],
    { exportedAt: '2026-11-27T00:00:02Z' }
  );

  assert.ok(md.includes('**Eckhart** (node:n1)'));
  assert.ok(md.includes('Focused: Eckhart (node:n1)'));
  assert.ok(md.includes('Model: gemini-4-hydrogen'));
});

// ---------------------------------------------------------------------------
// 9. Input Validation (400) & Missing API Key (503)
// ---------------------------------------------------------------------------
test('executePhilosopherChat rejects empty messages with 400 and missing GEMINI_API_KEY with 503', async () => {
  await assert.rejects(
    () => executePhilosopherChat({ messages: [] }, { apiKey: 'test-key' }),
    (err: unknown) => err instanceof InputError && err.status === 400
  );

  await assert.rejects(
    () =>
      executePhilosopherChat(
        { messages: [{ role: 'user', content: 'Hello' }] },
        { apiKey: '', env: {} }
      ),
    (err: unknown) =>
      err instanceof InputError &&
      err.status === 503 &&
      err.message.includes('Settings > Secrets')
  );
});

async function runAll() {
  let passed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`  PASS  ${t.name}`);
      passed += 1;
    } catch (err) {
      console.error(`  FAIL  ${t.name}`);
      console.error(err);
      process.exit(1);
    }
  }
  console.log(`\n${passed}/${tests.length} PhilosopherChat tests passed.`);
}

void runAll();

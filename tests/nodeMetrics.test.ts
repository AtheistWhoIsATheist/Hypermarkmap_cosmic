import assert from 'node:assert';
import {
  MARKMAP_EPITEMIC_TOPOLOGY,
  normalizeEpistemicNode
} from '../src/components/GroundedEpistemicTopologyData';
import type { EpistemicTopologyNode } from '../src/types';
import type { GraphEdge, SourceDocument } from '../src/types/graph';
import {
  evaluateNodeMetric,
  extractPublicationYear,
  getMetricAdapters,
  METRIC_ADAPTERS,
  registerMetricAdapter,
  sanitizeBoundedNumber,
  sanitizeSeries,
  type CitationProvenanceSeries,
  type CitationRelationTrendSeries,
  type EpistemicWeightSeries,
  type GraphAnalyticsContext
} from '../src/utils/nodeMetrics';

function buildBaselineMap(): Map<string, EpistemicTopologyNode> {
  const map = new Map<string, EpistemicTopologyNode>();
  const walk = (n: EpistemicTopologyNode) => {
    map.set(n.id, n);
    if (n.children) n.children.forEach(walk);
  };
  walk(MARKMAP_EPITEMIC_TOPOLOGY);
  return map;
}

function runNodeMetricTests() {
  let passed = 0;

  const test = (name: string, fn: () => void) => {
    fn();
    console.log(`✓ PASS: ${name}`);
    passed += 1;
  };

  test('Registers all 3 built-in adapters and supports runtime extension via registerMetricAdapter', () => {
    const ids = getMetricAdapters().map((a) => a.id);
    assert(ids.includes('citation_provenance'), 'Missing citation_provenance');
    assert(ids.includes('epistemic_weights'), 'Missing epistemic_weights');
    assert(ids.includes('citation_relation_trend'), 'Missing citation_relation_trend');

    const customId = 'test_custom_density';
    registerMetricAdapter({
      id: customId,
      label: 'Custom Metric',
      shortLabel: 'Custom',
      chartKind: 'bar_donut',
      description: 'Test extension adapter',
      extract: () => ({ items: [], total: 0 }),
      sanitize: (raw) => raw,
      isEmpty: (clean) => clean.total === 0
    });

    assert(METRIC_ADAPTERS[customId] !== undefined, 'Custom adapter should be registered');
    delete METRIC_ADAPTERS[customId];
  });

  test('Extracts publication years from explicit year fields and parenthesized citation titles', () => {
    assert.strictEqual(
      extractPublicationYear({
        id: 'c1',
        sourceTitle: 'The Gay Science (1882)',
        authorOrOrigin: 'Friedrich Nietzsche'
      }),
      1882
    );

    assert.strictEqual(
      extractPublicationYear({
        id: 'c2',
        sourceTitle: 'Being and Time',
        year: 1927
      }),
      1927
    );

    assert.strictEqual(
      extractPublicationYear({
        id: 'c3',
        sourceTitle: 'Undated Manuscript Note'
      }),
      null
    );
  });

  test('Sanitizes NaN, Infinity, and out-of-range numeric series safely', () => {
    assert.strictEqual(sanitizeBoundedNumber(Number.NaN, 0, 1), null);
    assert.strictEqual(sanitizeBoundedNumber(Number.POSITIVE_INFINITY, 0, 1), null);
    assert.strictEqual(sanitizeBoundedNumber(1.75, 0, 1), 1);
    assert.strictEqual(sanitizeBoundedNumber(-0.4, 0, 1), 0);

    const cleaned = sanitizeSeries(
      [
        { key: 'a', value: Number.NaN },
        { key: 'b', value: 2.5 },
        { key: 'c', value: -3 }
      ],
      [{ key: 'value', min: 0, max: 1, fallback: 0 }]
    );

    assert.deepStrictEqual(
      cleaned.map((d) => d.value),
      [0, 1, 0]
    );
  });

  test('Handles canonical nodes (dated + undated) and zero-citation leaf nodes without mutating graph state', () => {
    const allNodesMap = buildBaselineMap();
    const ctx: GraphAnalyticsContext = {
      allNodesMap,
      edges: [],
      documents: []
    };

    const rawRoot = allNodesMap.get('markmap_root');
    assert(rawRoot, 'Expected markmap_root in baseline topology');
    const rootNode = normalizeEpistemicNode(rawRoot);
    assert(rootNode, 'Expected normalized markmap_root');
    const rootCitCountBefore = rootNode.citations?.length ?? 0;

    const rootProv = evaluateNodeMetric<CitationProvenanceSeries>(
      'citation_provenance',
      rootNode,
      ctx
    );
    assert.strictEqual(rootProv.isEmpty, false);
    assert((rootProv.data?.total ?? 0) > 0);
    assert.strictEqual(rootNode.citations?.length ?? 0, rootCitCountBefore);

    const rootTrend = evaluateNodeMetric<CitationRelationTrendSeries>(
      'citation_relation_trend',
      rootNode,
      ctx
    );
    assert.strictEqual(rootTrend.isEmpty, false);
    assert((rootTrend.data?.relationDegrees.length ?? 0) > 0);

    // Canonical node with dated philosophical quote citation (mm_tk_9 -> The Gay Science §125 (1882))
    const rawNietzsche = allNodesMap.get('mm_tk_9');
    assert(rawNietzsche, 'Expected mm_tk_9 in baseline topology');
    const nietzscheNode = normalizeEpistemicNode(rawNietzsche);
    assert(nietzscheNode, 'Expected normalized mm_tk_9');

    const nietzscheTrend = evaluateNodeMetric<CitationRelationTrendSeries>(
      'citation_relation_trend',
      nietzscheNode,
      ctx
    );
    assert.strictEqual(nietzscheTrend.isEmpty, false);
    assert.strictEqual(nietzscheTrend.data?.citationYears[0]?.year, 1882);
    assert.strictEqual(nietzscheTrend.data?.defaultMode, 'years');

    // Zero-citation isolated node
    const emptyNode: EpistemicTopologyNode = {
      id: 'isolated_zero_node',
      title: 'Isolated Uncited Concept',
      citations: [],
      sourceSpans: [],
      connectedNodeIds: []
    };
    const emptyProv = evaluateNodeMetric<CitationProvenanceSeries>(
      'citation_provenance',
      emptyNode,
      ctx
    );
    assert.strictEqual(emptyProv.isEmpty, true);
    assert.strictEqual(emptyProv.data?.total, 0);

    const emptyTrend = evaluateNodeMetric<CitationRelationTrendSeries>(
      'citation_relation_trend',
      emptyNode,
      ctx
    );
    assert.strictEqual(emptyTrend.isEmpty, true);
  });

  test('Guards missing/NaN epistemic weights with explicit unscored flags and computes corpus mean accurately', () => {
    const scoredA: EpistemicTopologyNode = {
      id: 'n_a',
      title: 'Scored A',
      voidWeight: 0.8,
      resonanceWeight: 0.4,
      evidenceDensity: 0.9
    };
    const scoredB: EpistemicTopologyNode = {
      id: 'n_b',
      title: 'Scored B',
      voidWeight: 0.2,
      resonanceWeight: 0.6,
      evidenceDensity: 0.5
    };
    const corruptNode: EpistemicTopologyNode = {
      id: 'n_corrupt',
      title: 'Corrupt Weights',
      voidWeight: Number.NaN,
      resonanceWeight: undefined,
      evidenceDensity: Number.POSITIVE_INFINITY
    };

    const map = new Map<string, EpistemicTopologyNode>([
      [scoredA.id, scoredA],
      [scoredB.id, scoredB],
      [corruptNode.id, corruptNode]
    ]);
    const ctx: GraphAnalyticsContext = { allNodesMap: map, edges: [], documents: [] };

    const res = evaluateNodeMetric<EpistemicWeightSeries>('epistemic_weights', corruptNode, ctx);
    assert.strictEqual(res.isEmpty, false);
    assert.strictEqual(res.data?.scoredDimensions, 0);

    const byKey = new Map((res.data?.items ?? []).map((d) => [d.key, d]));
    const voidItem = byKey.get('voidWeight')!;
    const resItem = byKey.get('resonanceWeight')!;
    const evidItem = byKey.get('evidenceDensity')!;

    assert.strictEqual(voidItem.value, 0);
    assert.strictEqual(voidItem.unscored, true);
    assert(Math.abs(voidItem.corpusMean - 0.5) < 0.01);

    assert.strictEqual(resItem.value, 0);
    assert.strictEqual(resItem.unscored, true);
    assert(Math.abs(resItem.corpusMean - 0.5) < 0.01);

    assert.strictEqual(evidItem.value, 0);
    assert.strictEqual(evidItem.unscored, true);
    assert(Math.abs(evidItem.corpusMean - 0.7) < 0.01);
  });

  test('Counts ingested documents, source spans, and directional GraphEdges accurately in < 50ms', () => {
    const doc: SourceDocument = {
      id: 'doc_1',
      hash: 'abc',
      fileName: 'apophatic_notes.md',
      fileSize: 2048,
      mimeType: 'text/markdown',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      versionCount: 1,
      sectionsCount: 2,
      spansCount: 2,
      processingMode: 'STRUCTURALLY_INGESTED'
    };

    const ingestedNode: EpistemicTopologyNode = {
      id: 'ing_1',
      title: 'Apophatic Limit',
      isIngested: true,
      documentId: 'doc_1',
      sourceFile: 'apophatic_notes.md',
      nodeKind: 'concept',
      citations: [
        { id: 'c1', sourceTitle: 'Mystical Theology (1946)', authorOrOrigin: 'Pseudo-Dionysius' }
      ],
      sourceSpans: [
        {
          spanId: 'sp_1',
          documentId: 'doc_1',
          versionId: 'v1',
          fileName: 'apophatic_notes.md',
          headingPath: ['I', 'Negation'],
          lineStart: 12,
          lineEnd: 14,
          locationStatus: 'exact',
          verbatimText: 'Beyond being lies the luminous darkness.'
        }
      ]
    };

    const peerNode: EpistemicTopologyNode = { id: 'ing_2', title: 'Kenotic Praxis' };
    const edges: GraphEdge[] = [
      { id: 'e1', source: 'ing_2', target: 'ing_1', relationType: 'supports' },
      { id: 'e2', source: 'ing_1', target: 'ing_2', relationType: 'contradicts' },
      { id: 'e3', source: 'ing_1', target: 'markmap_root', relationType: 'develops' }
    ];

    const allNodesMap = buildBaselineMap();
    allNodesMap.set(ingestedNode.id, ingestedNode);
    allNodesMap.set(peerNode.id, peerNode);

    const ctx: GraphAnalyticsContext = {
      allNodesMap,
      edges,
      documents: [doc]
    };

    const t0 = performance.now();
    const prov = evaluateNodeMetric<CitationProvenanceSeries>('citation_provenance', ingestedNode, ctx);
    const weights = evaluateNodeMetric<EpistemicWeightSeries>('epistemic_weights', ingestedNode, ctx);
    const trend = evaluateNodeMetric<CitationRelationTrendSeries>('citation_relation_trend', ingestedNode, ctx);
    const elapsedMs = performance.now() - t0;

    assert(elapsedMs < 50, `Expected < 50ms evaluation, got ${elapsedMs.toFixed(2)}ms`);

    const provMap = new Map((prov.data?.items ?? []).map((i) => [i.key, i.value]));
    assert.strictEqual(provMap.get('citations'), 1);
    assert.strictEqual(provMap.get('ingestedDocs'), 1);
    assert.strictEqual(provMap.get('sourceSpans'), 1);

    const evid = weights.data?.items.find((d) => d.key === 'evidenceDensity');
    assert((evid?.value ?? 0) > 0, 'Expected derived evidenceDensity > 0');

    assert.strictEqual(trend.data?.totalDatedCitations, 1);
    assert.strictEqual(trend.data?.totalInEdges, 1);
    assert.strictEqual(trend.data?.totalOutEdges, 2);
  });

  console.log(`\nALL ${passed} NODE ANALYTICS TESTS PASSED.`);
}

runNodeMetricTests();

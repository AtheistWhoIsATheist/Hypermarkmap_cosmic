/**
 * Pass 5 Verification Suite & Large-Map Benchmarks (tests/hypermarkmapEngine.test.ts)
 *
 * Verifies:
 *  1. Adversarial Markdown parsing (# H1..###### H6, nested mixed lists, blockquotes w/ author,
 *     fenced code immunity against `#` comments, Unicode/emoji/math, duplicate headings, empty headings,
 *     depth 20+ deep nesting, headingless documents)
 *  2. Deterministic hash-based IDs & seeded layout bit-identity (d3.randomLcg)
 *  3. Pure non-mutating collapse-to-depth N + search revealing matches inside collapsed branches
 *     WITHOUT mutating the user's underlying collapse state
 *  4. Isolated orphan node preservation (degree === 0 never silently dropped)
 *  5. XSS, raw HTML, inline event handler, javascript:/data: URL & SVG XML escaping sanitization
 *  6. Round-trip Markdown/JSON serialization & unclipped publication-grade SVG export validity
 *  7. Large-map performance benchmarks across 100, 500, 1,000, and 2,500 nodes
 */

import assert from 'node:assert/strict';
import {
  DEFAULT_LIVE_MARKDOWN_CORPUS,
  cleanScholarlyLabel,
  computeCollapseToDepth,
  computeVisibleTreeState,
  layoutNormalizedTreeToCanvas,
  parseMarkdownToNormalizedTree,
  sanitizeHref,
  sanitizeMarkdownText,
  serializeTreeToJson,
  serializeTreeToMarkdown,
} from '../src/utils/hypermarkmapEngine';
import {
  escapeXml,
  exportGraphToMarkdownString,
  exportGraphToSvgString,
} from '../src/services/export/visualExportService';

function runHypermarkmapTests() {
  let passed = 0;
  const runTest = (name: string, fn: () => void) => {
    fn();
    console.log(`✓ PASS: ${name}`);
    passed += 1;
  };

  runTest('1. Fenced code blocks NEVER spawn false headings or list items', () => {
    const md = `# Code Immunity
## Analysis
\`\`\`python
# This is a Python comment, NOT an H1 heading
## Neither is this
- Not a bullet
> Not a blockquote
\`\`\`
~~~bash
# Another comment inside tilde fence
~~~
## After Fence
- Real List Item
`;
    const doc = parseMarkdownToNormalizedTree(md);
    const labels = Array.from(doc.nodeById.values()).map((n) => n.label);
    assert.equal(labels.includes('This is a Python comment, NOT an H1 heading'), false);
    assert.equal(labels.includes('Neither is this'), false);
    assert.equal(labels.includes('Not a bullet'), false);
    assert.equal(labels.includes('Another comment inside tilde fence'), false);
    assert.equal(labels.includes('Analysis'), true);
    assert.equal(labels.includes('After Fence'), true);
    assert.equal(labels.includes('Real List Item'), true);
    const codeNodes = Array.from(doc.nodeById.values()).filter((n) => n.type === 'code');
    assert.equal(codeNodes.length, 2);
  });

  runTest('2. Nested headings (#..######), mixed lists, attributed blockquotes, duplicate & empty headings', () => {
    const md = `# Root Treatise
## Branch Alpha
###
#### Deep Heading
##### Deeper Heading
###### Deepest Heading
1. Ordered First
   - Nested Unordered Child
     1. Third Level Ordered
> Anxiety makes manifest the nothing.
> — Martin Heidegger
## Branch Alpha
- Duplicate Heading Sibling
`;
    const doc = parseMarkdownToNormalizedTree(md);
    const allNodes = Array.from(doc.nodeById.values());

    // Empty heading safely titled
    assert.equal(allNodes.some((n) => n.label === 'Untitled Section'), true);

    // Duplicate headings get distinct deterministic IDs
    const alphas = allNodes.filter((n) => n.label === 'Branch Alpha');
    assert.equal(alphas.length, 2);
    assert.notEqual(alphas[0].id, alphas[1].id);

    // Blockquote attribution preserved
    const bq = allNodes.find((n) => n.type === 'blockquote');
    assert.ok(bq, 'Expected blockquote node');
    assert.ok(bq.metadata.rawText?.includes('Anxiety makes manifest the nothing.'));
    assert.equal(bq.metadata.author, 'Martin Heidegger');

    // Deep nesting preserved
    const deepest = allNodes.find((n) => n.label === 'Third Level Ordered');
    assert.ok(deepest, 'Expected deeply nested list item');
    assert.ok(deepest.depth >= 8, `Expected depth >= 8, got ${deepest.depth}`);
  });

  runTest('3. Handles depth 20+ nesting, Unicode/math/emoji, and headingless documents cleanly', () => {
    const deepLines = ['# Deep Constellation Ω³'];
    for (let d = 0; d < 22; d++) {
      deepLines.push(`${'  '.repeat(d)}- Level ${d + 1} · śūnyatā Ø ⛨ ∑(x < y) 🌌`);
    }
    const deepDoc = parseMarkdownToNormalizedTree(deepLines.join('\n'));
    assert.ok(deepDoc.maxDepth >= 22, `Expected maxDepth >= 22, got ${deepDoc.maxDepth}`);
    assert.equal(
      Array.from(deepDoc.nodeById.values()).some((n) => n.label.includes('śūnyatā Ø ⛨')),
      true
    );
    assert.equal(
      Array.from(deepDoc.nodeById.values()).some((n) => n.label.includes('∑(x < y)')),
      true
    );

    // Headingless document
    const headingless = `First contemplative paragraph without any headings.\n\nSecond paragraph standing alone.`;
    const docNoHead = parseMarkdownToNormalizedTree(headingless, { defaultRootTitle: 'Fragment' });
    assert.equal(docNoHead.root.label, 'Fragment');
    assert.equal(docNoHead.root.children.length, 2);
  });

  runTest('4. Deterministic IDs and bit-identical seeded layout across repeated runs', () => {
    const docA = parseMarkdownToNormalizedTree(DEFAULT_LIVE_MARKDOWN_CORPUS);
    const docB = parseMarkdownToNormalizedTree(DEFAULT_LIVE_MARKDOWN_CORPUS);
    assert.equal(docA.sourceHash, docB.sourceHash);
    assert.deepEqual(Array.from(docA.nodeById.keys()), Array.from(docB.nodeById.keys()));

    const visA = computeVisibleTreeState(docA, new Set());
    const visB = computeVisibleTreeState(docB, new Set());
    const layoutA = layoutNormalizedTreeToCanvas(docA, visA);
    const layoutB = layoutNormalizedTreeToCanvas(docB, visB);

    assert.equal(layoutA.positionedNodes.length, layoutB.positionedNodes.length);
    for (let i = 0; i < layoutA.positionedNodes.length; i++) {
      assert.equal(layoutA.positionedNodes[i].id, layoutB.positionedNodes[i].id);
      assert.equal(layoutA.positionedNodes[i].x, layoutB.positionedNodes[i].x);
      assert.equal(layoutA.positionedNodes[i].y, layoutB.positionedNodes[i].y);
    }
  });

  runTest('5. Collapse to depth N and search temporarily revealing collapsed matches WITHOUT mutating collapse state', () => {
    const doc = parseMarkdownToNormalizedTree(DEFAULT_LIVE_MARKDOWN_CORPUS);
    const collapsedAtDepth1 = computeCollapseToDepth(doc, 1);
    const snapshotBefore = new Set(collapsedAtDepth1);

    // Without search, deep nodes like "Gelassenheit" are hidden
    const collapsedView = computeVisibleTreeState(doc, collapsedAtDepth1, { searchQuery: '' });
    assert.equal(collapsedView.visibleNodes.some((n) => n.label.includes('Gelassenheit')), false);
    assert.equal(collapsedView.temporarilyRevealedIds.size, 0);

    // Searching for "Gelassenheit" temporarily reveals its collapsed ancestor chain
    const searchedView = computeVisibleTreeState(doc, collapsedAtDepth1, { searchQuery: 'gelassenheit' });
    assert.ok(searchedView.matchedNodeIds.size >= 1);
    assert.ok(searchedView.temporarilyRevealedIds.size >= 1);
    assert.equal(searchedView.visibleNodes.some((n) => n.label.includes('Gelassenheit')), true);

    // User's underlying collapse Set was NEVER mutated!
    assert.deepEqual(Array.from(collapsedAtDepth1), Array.from(snapshotBefore));

    // Clearing search returns cleanly to collapsed state
    const restoredView = computeVisibleTreeState(doc, collapsedAtDepth1, { searchQuery: '' });
    assert.equal(restoredView.visibleNodes.some((n) => n.label.includes('Gelassenheit')), false);
  });

  runTest('6. Preserves isolated orphan nodes (degree === 0) on parse and canvas projection', () => {
    const doc = parseMarkdownToNormalizedTree(DEFAULT_LIVE_MARKDOWN_CORPUS);
    assert.equal(doc.orphans.length, 1);
    assert.equal(doc.orphans[0].parentId, null);
    assert.equal(doc.orphans[0].metadata.isOrphan, true);

    const vis = computeVisibleTreeState(doc, new Set());
    const { positionedNodes } = layoutNormalizedTreeToCanvas(doc, vis);
    const orphanVisual = positionedNodes.find((n) => n.id === doc.orphans[0].id);
    assert.ok(orphanVisual, 'Expected isolated orphan visual node');
    assert.equal(orphanVisual.degree, 0);
    assert.equal(Number.isFinite(orphanVisual.x), true);
    assert.equal(Number.isFinite(orphanVisual.y), true);
  });

  runTest('7. Strict XSS, raw HTML, inline event handler, URL, and cryptic label sanitization', () => {
    assert.equal(sanitizeMarkdownText('<script>alert(1)</script>Safe Heading'), 'Safe Heading');
    assert.equal(sanitizeMarkdownText('<img src=x onerror="alert(2)">Nietzsche'), 'Nietzsche');
    assert.equal(sanitizeMarkdownText('Title onclick=steal() clean').includes('onclick='), false);
    assert.equal(cleanScholarlyLabel('L-54 Existential Ground'), 'Existential Ground');
    assert.equal(cleanScholarlyLabel('l2Phenom: Dread & Clearing'), 'Dread & Clearing');
    assert.equal(cleanScholarlyLabel('L1Report - Summary'), 'Summary');

    assert.equal(sanitizeHref('javascript:alert(1)'), null);
    assert.equal(sanitizeHref('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeHref('vbscript:msgbox(1)'), null);
    assert.equal(
      sanitizeHref('https://plato.stanford.edu/entries/nietzsche/'),
      'https://plato.stanford.edu/entries/nietzsche/'
    );

    const maliciousMd = `# <script>alert(1)</script>Root
## [Bad Link](javascript:alert(2)) & [Good Link](https://example.org/text)
- <img src=x onerror=alert(3)>Clean Bullet
`;
    const doc = parseMarkdownToNormalizedTree(maliciousMd);
    const serialized = serializeTreeToJson(doc);
    assert.equal(serialized.includes('<script>'), false);
    assert.equal(serialized.includes('onerror='), false);
    assert.equal(serialized.includes('javascript:'), false);
    const branch = doc.root.children[0];
    assert.equal(branch.metadata.links.length, 1);
    assert.equal(branch.metadata.links[0].url, 'https://example.org/text');
  });

  runTest('8. Round-trip Markdown serialization and unclipped publication-grade SVG export', () => {
    const doc = parseMarkdownToNormalizedTree(DEFAULT_LIVE_MARKDOWN_CORPUS);
    const mdOut = serializeTreeToMarkdown(doc);
    const reparsed = parseMarkdownToNormalizedTree(mdOut);
    assert.equal(reparsed.root.label, doc.root.label);
    assert.equal(reparsed.orphans.length, doc.orphans.length);
    assert.equal(reparsed.root.children.length, doc.root.children.length);

    const vis = computeVisibleTreeState(doc, new Set());
    const { positionedNodes, bundledEdges } = layoutNormalizedTreeToCanvas(doc, vis);

    const svgCosmic = exportGraphToSvgString(positionedNodes, bundledEdges, {
      background: 'cosmic',
      title: 'Test <Map> & "Quotes"',
    });
    assert.equal(svgCosmic.startsWith('<svg '), true);
    assert.equal(svgCosmic.endsWith('</svg>'), true);
    assert.equal(svgCosmic.includes('viewBox='), true);
    assert.equal(svgCosmic.includes('<title>Test &lt;Map&gt; &amp; &quot;Quotes&quot;</title>'), true);
    assert.equal(svgCosmic.includes('url(#hm-bg)'), true);
    assert.equal(svgCosmic.includes('url(#hm-filament)'), true);

    const svgTransparent = exportGraphToSvgString(positionedNodes, bundledEdges, {
      background: 'transparent',
    });
    assert.equal(svgTransparent.includes('fill="url(#hm-bg)"'), false);
    assert.equal(escapeXml(`a < b & "c" 'd'`), 'a &lt; b &amp; &quot;c&quot; &apos;d&apos;');

    const mdExport = exportGraphToMarkdownString(positionedNodes, doc);
    assert.equal(mdExport.includes('# JOURNAL314 Ω — Nihiltheistic Hypermap'), true);
  });

  runTest('9. Large-map performance benchmarks across 100, 500, 1,000, and 2,500 nodes', () => {
    const sizes = [100, 500, 1000, 2500];
    const results: Array<{ target: number; actual: number; parseMs: number; layoutMs: number }> = [];

    for (const target of sizes) {
      const lines = [`# Benchmark Constellation (${target})`];
      const branches = Math.max(5, Math.floor(Math.sqrt(target)));
      let count = 1;
      for (let b = 0; b < branches && count < target; b++) {
        lines.push(`## Tradition Branch ${b + 1}`);
        count++;
        const perBranch = Math.ceil((target - count) / Math.max(1, branches - b));
        for (let i = 0; i < perBranch && count < target; i++) {
          const indent = i % 3 === 0 ? '' : i % 3 === 1 ? '  ' : '    ';
          lines.push(`${indent}- Conceptual Node ${b + 1}.${i + 1}`);
          count++;
        }
      }
      const md = lines.join('\n');

      const t0 = performance.now();
      const doc = parseMarkdownToNormalizedTree(md, { maxNodes: 5000 });
      const parseMs = performance.now() - t0;

      const t1 = performance.now();
      const vis = computeVisibleTreeState(doc, new Set());
      const { positionedNodes } = layoutNormalizedTreeToCanvas(doc, vis);
      const layoutMs = performance.now() - t1;

      results.push({ target, actual: positionedNodes.length, parseMs, layoutMs });

      assert.ok(positionedNodes.length >= target, `Expected >= ${target} nodes, got ${positionedNodes.length}`);
      assert.ok(parseMs < 400, `Expected parseMs < 400ms, got ${parseMs.toFixed(2)}ms`);
      assert.ok(layoutMs < 400, `Expected layoutMs < 400ms, got ${layoutMs.toFixed(2)}ms`);
    }

    console.log(
      '[Hypermarkmap Benchmarks]',
      results
        .map(
          (r) =>
            `N=${r.actual}: parse=${r.parseMs.toFixed(2)}ms, layout=${r.layoutMs.toFixed(2)}ms`
        )
        .join(' | ')
    );
  });

  console.log(`\nALL ${passed} HYPERMARKMAP ENGINE TESTS PASSED.`);
}

runHypermarkmapTests();

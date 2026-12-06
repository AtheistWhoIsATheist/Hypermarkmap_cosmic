import assert from 'node:assert/strict';
import {
  BANNED_UI_STRINGS,
  MINERAL_CANVAS_PALETTE,
  SCHOLARLY_TOOLTIPS,
  cleanFragmentHeading,
  clearHydratedNodeTitleCache,
  formatAuthorityLayer,
  formatNodeRole,
  formatReasoningTier,
  formatRelationLabel,
  formatScaleTier,
  isRawInternalId,
  resolveNodeTitleSync,
} from '../src/utils/scholarlyLabels';

let passed = 0;

function runTest(name: string, fn: () => void): void {
  clearHydratedNodeTitleCache();
  fn();
  passed += 1;
  console.log(`✓ PASS: ${name}`);
}

runTest('formatNodeRole translates internal ontology and AST types to plain English', () => {
  assert.equal(formatNodeRole('thinker'), 'Thinker');
  assert.equal(formatNodeRole('text'), 'Primary Text');
  assert.equal(formatNodeRole('quote'), 'Source Quotation');
  assert.equal(formatNodeRole('aporia'), 'Aporia / Paradox');
  assert.equal(formatNodeRole('distinction'), 'Synthesis');
  assert.equal(formatNodeRole('list_item'), 'Note');
  assert.equal(formatNodeRole('orphan'), 'Unlinked Note');
  assert.equal(formatNodeRole(null), 'Note');
});

runTest('formatRelationLabel maps raw SCREAMING_SNAKE_CASE edge types to readable labels', () => {
  assert.equal(formatRelationLabel('RESONATES_WITH'), 'Parallels');
  assert.equal(formatRelationLabel('INCOMMENSURABLE_WITH'), 'In Tension With');
  assert.equal(formatRelationLabel('CRITIQUES'), 'Critiques');
  assert.equal(formatRelationLabel('DEVELOPS'), 'Outline Branch');
  assert.equal(formatRelationLabel('CO_OCCURS'), 'Co-Occurrence');
  assert.equal(formatRelationLabel('UNDERMINES'), 'Undermines');
  assert.equal(formatRelationLabel(''), 'Related Note');
});

runTest('formatAuthorityLayer replaces backend governance flags with human-friendly statuses', () => {
  assert.equal(formatAuthorityLayer('PROPOSED_NONCANONICAL'), 'Draft Proposal');
  assert.equal(formatAuthorityLayer('VERIFIED_RESEARCH'), 'Verified Research');
  assert.equal(formatAuthorityLayer('APPROVED_CANONICAL'), 'Approved Canon');
  assert.equal(formatAuthorityLayer('textual'), 'Grounded');
  assert.equal(formatAuthorityLayer('inferential'), 'Philosophical Inference');
  assert.equal(formatAuthorityLayer('editorial'), 'Editorial Note');
  assert.equal(formatAuthorityLayer('disputed'), 'Active Tension');
});

runTest('formatReasoningTier and formatScaleTier return concise plain-English metadata', () => {
  assert.equal(formatReasoningTier('fast').label, 'Quick');
  assert.equal(formatReasoningTier('general').label, 'Balanced');
  assert.equal(formatReasoningTier('pro').label, 'Thorough');
  assert.equal(formatReasoningTier('deep').label, 'Deep Inquiry');

  assert.equal(formatScaleTier(0).name, 'Overview Scale');
  assert.equal(formatScaleTier(1).name, 'Branch Scale');
  assert.equal(formatScaleTier(2).name, 'Passage Scale');
  assert.equal(formatScaleTier(3).name, 'Passage Scale');
});

runTest('isRawInternalId detects opaque hash and prefixed node identifiers', () => {
  assert.equal(isRawInternalId('hm_rt_377e97987b86'), true);
  assert.equal(isRawInternalId('hm_bq_2330801e84a9'), true);
  assert.equal(isRawInternalId('hm_li_76e204cdbb9c'), true);
  assert.equal(isRawInternalId('thn:heidegger-martin'), true);
  assert.equal(isRawInternalId('qte:71ab4490cc11'), true);
  assert.equal(isRawInternalId('comm_12'), true);
  assert.equal(isRawInternalId('The Abyssal Ground of Nihiltheism'), false);
  assert.equal(isRawInternalId('Friedrich Nietzsche'), false);
});

runTest('cleanFragmentHeading strips repeated headings and flags redundant echoes', () => {
  assert.equal(cleanFragmentHeading('The Abyssal Ground', '### The Abyssal Ground').isRedundantEcho, true);
  assert.equal(cleanFragmentHeading('Overview', '').isRedundantEcho, true);

  const stripped = cleanFragmentHeading(
    'Apophatic Silence',
    '## Apophatic Silence\nSilence marks the collapse of onto-theological predicates.'
  );
  assert.equal(stripped.isRedundantEcho, false);
  assert.equal(stripped.text, 'Silence marks the collapse of onto-theological predicates.');
});

runTest('resolveNodeTitleSync never leaks raw hm_* internal IDs across Tier 1, Tier 2, and fallback', () => {
  const nodesById = new Map([
    [
      'hm_rt_377e97987b86',
      { id: 'hm_rt_377e97987b86', title: 'Part I: Nihiltheism Foundations', type: 'concept' },
    ],
    [
      'hm_bq_2330801e84a9',
      { id: 'hm_bq_2330801e84a9', title: 'hm_bq_2330801e84a9', description: 'The nothing itself nothings.' },
    ],
  ]);

  const edgeTitles = new Map([
    ['hm_li_76e204cdbb9c', 'Kierkegaard on Despair and Selfhood'],
  ]);

  const t1 = resolveNodeTitleSync('hm_rt_377e97987b86', nodesById, edgeTitles);
  assert.equal(t1.source, 'memory');
  assert.equal(t1.title, 'Part I: Nihiltheism Foundations');
  assert.equal(t1.role, 'Concept');

  const t1Passage = resolveNodeTitleSync('hm_bq_2330801e84a9', nodesById, edgeTitles);
  assert.equal(t1Passage.source, 'memory');
  assert.equal(t1Passage.title, 'The nothing itself nothings.');
  assert.equal(isRawInternalId(t1Passage.title), false);

  const t2 = resolveNodeTitleSync('hm_li_76e204cdbb9c', nodesById, edgeTitles);
  assert.equal(t2.source, 'edge');
  assert.equal(t2.title, 'Kierkegaard on Despair and Selfhood');

  const fallback = resolveNodeTitleSync('hm_li_999999999999', nodesById, edgeTitles);
  assert.equal(fallback.source, 'fallback');
  assert.equal(fallback.title, 'External Reference');
  assert.equal(fallback.title.includes('hm_'), false);
});

runTest('MINERAL_CANVAS_PALETTE enforces smoky gunmetal & mineral colors with zero banned hues', () => {
  const values = Object.values(MINERAL_CANVAS_PALETTE).map((v) => v.toLowerCase());
  const forbiddenHexes = [
    '#000000',
    '#00f0ff',
    '#00e5ff',
    '#8b5cf6',
    '#a855f7',
    '#a78bfa',
    '#818cf8',
    '#c084fc',
    '#e879f9',
  ];
  for (const bad of forbiddenHexes) {
    assert.equal(values.includes(bad), false, `Forbidden color found: ${bad}`);
  }
  assert.equal(MINERAL_CANVAS_PALETTE.backdrop, '#12151a');
  assert.ok(SCHOLARLY_TOOLTIPS.companionLauncher.length > 10);
  assert.ok(BANNED_UI_STRINGS.length > 20);
});

console.log(`ALL ${passed} SCHOLARLY LABELS TESTS PASSED.`);

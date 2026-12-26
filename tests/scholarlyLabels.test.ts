import assert from 'node:assert/strict';
import {
  BANNED_UI_STRINGS,
  CANONICAL_NIHILTHEISM_LEXICON,
  MINERAL_CANVAS_PALETTE,
  SCHOLARLY_TOOLTIPS,
  cleanFragmentHeading,
  detectNihiltheismModalityTags,
  formatAuthorityLayer,
  formatNodeRole,
  formatReasoningTier,
  formatRelationLabel,
  formatScaleTier,
  isRawInternalId,
  resolveNodeTitleSync,
  sanitizePhilosophicalProse,
} from '../src/utils/scholarlyLabels.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('Running scholarly presentation & canonical lexicon tests...');

test('formatNodeRole maps raw database kinds to clean scholarly labels', () => {
  assert.equal(formatNodeRole('thinker'), 'Thinker');
  assert.equal(formatNodeRole('text'), 'Primary Text');
  assert.equal(formatNodeRole('quote'), 'Source Quotation');
  assert.equal(formatNodeRole('aporia'), 'Aporia / Paradox');
  assert.equal(formatNodeRole('distinction'), 'Synthesis');
  assert.equal(formatNodeRole('list_item'), 'Note');
  assert.equal(formatNodeRole('orphan'), 'Unlinked Note');
});

test('formatRelationLabel uses Canonical Nihiltheism Lexicon (Trajectory Thread for structural links)', () => {
  assert.equal(formatRelationLabel('RESONATES_WITH'), 'Parallels');
  assert.equal(formatRelationLabel('INCOMMENSURABLE_WITH'), 'In Tension With');
  assert.equal(formatRelationLabel('CRITIQUES'), 'Critiques');
  assert.equal(formatRelationLabel('DEVELOPS'), 'Trajectory Thread');
  assert.equal(formatRelationLabel('HAS_CHILD'), 'Trajectory Thread');
  assert.equal(formatRelationLabel('STRUCTURAL'), 'Trajectory Thread');
  assert.equal(formatRelationLabel('CO_OCCURS'), 'Co-Occurrence');
});

test('formatAuthorityLayer translates raw verification & attestation statuses to Attested', () => {
  assert.equal(formatAuthorityLayer('PROPOSED_NONCANONICAL'), 'Draft Proposal');
  assert.equal(formatAuthorityLayer('VERIFIED_RESEARCH'), 'Verified Research');
  assert.equal(formatAuthorityLayer('APPROVED_CANONICAL'), 'Approved Canon');
  assert.equal(formatAuthorityLayer('TEXTUAL'), 'Attested');
  assert.equal(formatAuthorityLayer('DIRECTLY_ATTESTED'), 'Attested');
  assert.equal(formatAuthorityLayer('SOURCE_EXPLICIT'), 'Attested');
  assert.equal(formatAuthorityLayer('INFERENTIAL'), 'Philosophical Inference');
  assert.equal(formatAuthorityLayer('DISPUTED'), 'Active Tension');
});

test('CANONICAL_NIHILTHEISM_LEXICON exposes exact mandatory labels', () => {
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.tabTestimonies, 'Testimonies');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.tabEmergentLogos, 'Emergent Logos');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.tabApophaticAnchors, 'Apophatic Anchors');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.tabDensification, 'Densification');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.trajectoryThread, 'Trajectory Thread');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.attested, 'Attested');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.concealUnresolved, 'Conceal Unresolved Nodes');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.centerNode, 'Center Node');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.engageInquiry, 'Engage Inquiry');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.primaryTestimony, 'Primary Testimony');
  assert.equal(CANONICAL_NIHILTHEISM_LEXICON.corpusCoordinates, 'Corpus Coordinates');
  assert.equal(
    SCHOLARLY_TOOLTIPS.tabSources,
    'Direct phenomenological testimonies and cross-corpus resonances.'
  );
});

test('sanitizePhilosophicalProse strips raw markdown characters into clean scholarly prose', () => {
  const dirty = '- **Simone Weil** writes: *"Attention is the rarest and purest form of generosity."* #notes > **Affliction**';
  const clean = sanitizePhilosophicalProse(dirty);
  assert.ok(!clean.includes('**'), `Found raw bold markers in: ${clean}`);
  assert.ok(!clean.includes('*"'), `Found raw italic-quote markers in: ${clean}`);
  assert.ok(!clean.includes('"*'), `Found raw quote-italic markers in: ${clean}`);
  assert.ok(!clean.startsWith('- '), `Found leading bullet in: ${clean}`);
  assert.ok(clean.includes('Simone Weil writes:'), `Lost thinker name: ${clean}`);
  assert.ok(clean.includes('"Attention is the rarest and purest form of generosity."'), `Lost quote text: ${clean}`);
});

test('detectNihiltheismModalityTags identifies canonical Nihiltheism stage tags cleanly', () => {
  const tags1 = detectNihiltheismModalityTags({
    title: 'Meister Eckhart and the Apophatic Ground',
    text: 'Via negativa opens transcendent nihilism beyond worldly disenchantment.',
  });
  assert.ok(tags1.includes('Apophatic Imperative'));
  assert.ok(tags1.includes('Transcendent Nihilism'));
  assert.ok(tags1.length <= 2);

  const tags2 = detectNihiltheismModalityTags({
    title: 'The Dark Night of Affliction',
    text: 'Purgatorial fire strips illusory attachments toward emergent logos.',
  });
  assert.ok(tags2.includes('Purgatorial Fire'));
  assert.ok(tags2.includes('Emergent Logos'));
});

test('formatReasoningTier and formatScaleTier avoid engineering jargon', () => {
  assert.equal(formatReasoningTier('fast').label, 'Quick');
  assert.equal(formatReasoningTier('general').label, 'Balanced');
  assert.equal(formatReasoningTier('pro').label, 'Thorough');
  assert.equal(formatReasoningTier('deep').label, 'Deep Inquiry');
  assert.equal(formatScaleTier(0).name, 'Overview Scale');
  assert.equal(formatScaleTier(1).name, 'Branch Scale');
  assert.equal(formatScaleTier(2).name, 'Passage Scale');
});

test('isRawInternalId detects opaque hash and database IDs without flagging real titles', () => {
  assert.equal(isRawInternalId('hm_cpt_88b263844028'), true);
  assert.equal(isRawInternalId('hm_txt_abc12345'), true);
  assert.equal(isRawInternalId('thn:simone-weil'), true);
  assert.equal(isRawInternalId('comm_4'), true);
  assert.equal(isRawInternalId('Simone Weil'), false);
  assert.equal(isRawInternalId('Apophatic Nihiltheism'), false);
});

test('cleanFragmentHeading suppresses redundant title echoes and strips stub colons', () => {
  const echo = cleanFragmentHeading('Convergence points', '## Convergence points:');
  assert.equal(echo.isRedundantEcho, true);
  assert.equal(echo.text, '');

  const substantive = cleanFragmentHeading(
    'Simone Weil',
    'Simone Weil\n**Affliction** strips the ego of compensatory illusions.'
  );
  assert.equal(substantive.isRedundantEcho, false);
  assert.ok(substantive.text.includes('Affliction strips the ego'));
  assert.ok(!substantive.text.includes('**'));
});

test('resolveNodeTitleSync follows 3-tier lookup and never leaks raw hm_* IDs', () => {
  const mem = new Map([
    ['hm_thn_weil01', { id: 'hm_thn_weil01', label: 'Simone Weil', type: 'thinker' }],
  ]);
  const fromMem = resolveNodeTitleSync('hm_thn_weil01', mem);
  assert.equal(fromMem.title, 'Simone Weil');
  assert.equal(fromMem.role, 'Thinker');
  assert.equal(fromMem.source, 'memory');

  const fromEdge = resolveNodeTitleSync('hm_cpt_991122', mem, {
    hm_cpt_991122: 'Kenotic Emptiness',
  });
  assert.equal(fromEdge.title, 'Kenotic Emptiness');
  assert.equal(fromEdge.source, 'edge');

  const fallback = resolveNodeTitleSync('hm_cpt_unloaded99', mem);
  assert.equal(fallback.title, 'External Reference');
  assert.equal(fallback.source, 'fallback');
  assert.ok(!fallback.title.includes('hm_'));
});

test('MINERAL_CANVAS_PALETTE enforces obsidian-gunmetal #111317 / #181B20 / #22262E with zero purple/indigo', () => {
  assert.equal(MINERAL_CANVAS_PALETTE.backdrop, '#111317');
  assert.equal(MINERAL_CANVAS_PALETTE.panelSolid, '#181B20');
  assert.equal(MINERAL_CANVAS_PALETTE.surfaceElevated, '#22262E');
  assert.equal(MINERAL_CANVAS_PALETTE.textPrimary, '#E6E8EC');
  assert.equal(MINERAL_CANVAS_PALETTE.textSecondary, '#949BA8');
  for (const [key, val] of Object.entries(MINERAL_CANVAS_PALETTE)) {
    assert.ok(
      !/purple|violet|indigo|fuchsia|magenta|#a855f7|#8b5cf6|#6366f1|#000000|#ffffff/i.test(val),
      `Disallowed hue detected on ${key}: ${val}`
    );
  }
  assert.ok(BANNED_UI_STRINGS.length >= 25);
});

console.log(`All ${passed} scholarly presentation tests passed.`);

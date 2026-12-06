/**
 * JOURNAL314 Ω³ — Cosmic Force Atlas
 * Single Source of Truth Chromatic Palette & Epistemic Geometry Scale.
 *
 * STRICT CHROMATIC INVARIANT:
 * All colors belong strictly to the obsidian, smoky gunmetal, slate-silver,
 * luminous ice-cyan, antique celestial gold, burnished amber-copper,
 * electric ice-teal, and incandescent ivory-white spectrum.
 */

import type { GraphNode, SemanticOperatorSymbol } from '../types/atlas';

export const PALETTE = {
  // Smoky gunmetal & atmospheric HUD surfaces
  voidBg: '#12151a',
  voidDeep: '#0e1116',
  voidRadialInner: '#1b2029',
  voidRadialMid: '#161a21',
  surfaceGlass: 'rgba(24, 28, 36, 0.84)',
  surfaceGlassHover: 'rgba(36, 43, 55, 0.90)',
  surfaceGlassSolid: 'rgba(24, 28, 36, 0.94)',
  surfaceWell: 'rgba(18, 21, 26, 0.88)',
  borderHairline: 'rgba(180, 192, 208, 0.16)',
  borderElevated: 'rgba(180, 192, 208, 0.24)',
  borderActive: 'rgba(180, 192, 208, 0.42)',
  borderGold: 'rgba(200, 155, 84, 0.42)',

  // Typography
  textPrimary: '#e6ecf5',
  textBright: '#f4f7fb',
  textSecondary: '#9aa6b8',
  textMuted: '#6b778a',

  // Epistemic Strata
  strata: {
    vault: {
      base: '#7e97b0',
      core: '#e6ecf5',
      halo: '#9fb4ca',
      label: 'VAULT',
    },
    secondBrain: {
      base: '#a3adb8',
      core: '#e6ecf5',
      halo: '#7e8a99',
      label: 'SECOND BRAIN',
    },
    concept: {
      base: '#c89b54',
      core: '#f5ebd6',
      halo: '#d8b477',
      label: 'CONCEPTS',
    },
    root: {
      base: '#dde4ee',
      core: '#f8fafc',
      halo: '#cbd5e1',
      label: 'ROOT',
    },
  },

  // Depth gradient (depths 0..5+)
  depthColors: [
    '#dde4ee', // depth 0 — warm brushed platinum
    '#cbd5e1', // depth 1 — brushed slate
    '#7e97b0', // depth 2 — muted steel blue
    '#6d9b85', // depth 3 — muted mineral sage
    '#a3adb8', // depth 4 — cool mineral silver
    '#b59a72', // depth 5+ — parchment bronze
  ] as const,

  // Semantic Operators (strictly mineral gunmetal-steel-ochre-sage-silver spectrum)
  operators: {
    'Ø': {
      symbol: 'Ø' as SemanticOperatorSymbol,
      name: 'void',
      title: 'Void-operator',
      description: 'Marker of structural absence, abyssal groundlessness, and ungrounded pressure.',
      color: '#7e97b0',
      core: '#e6ecf5',
      halo: '#9fb4ca',
    },
    '⛨': {
      symbol: '⛨' as SemanticOperatorSymbol,
      name: 'firewall',
      title: 'Epistemic Firewall',
      description: 'Anti-syncretism boundary preventing false identity across distinct traditions.',
      color: '#b85c5c',
      core: '#f7e4e4',
      halo: '#cc7a7a',
    },
    '☍': {
      symbol: '☍' as SemanticOperatorSymbol,
      name: 'hyperedge',
      title: 'Comparative Hyperedge',
      description: 'Cross-tradition resonance or dialectical bridge carrying explicit scope limits.',
      color: '#6d9b85',
      core: '#e5f0eb',
      halo: '#88b39e',
    },
    '△': {
      symbol: '△' as SemanticOperatorSymbol,
      name: 'residue',
      title: 'Phenomenological Residue',
      description: 'What endures after deconstructive negation and metaphysical subtraction.',
      color: '#c89b54',
      core: '#f5ebd6',
      halo: '#d8b477',
    },
    '◦': {
      symbol: '◦' as SemanticOperatorSymbol,
      name: 'apophatic',
      title: 'Apophatic Horizon',
      description: 'Unsaying, via negativa, and disciplined refusal of premature predication.',
      color: '#cbd5e1',
      core: '#f8fafc',
      halo: '#9aa6b8',
    },
  },

  // Links & directional signal particles
  link: {
    rest: 'rgba(180, 192, 208, 0.16)',
    hoverHighlight: 'rgba(226, 234, 244, 0.54)',
    selectedIncoming: 'rgba(203, 213, 225, 0.85)',
    selectedOutgoing: 'rgba(200, 155, 84, 0.72)',
    dimmed: 'rgba(107, 119, 138, 0.06)',
    particleCool: '#9fb4ca',
    particleWarm: '#d8b477',
  },

  // Atmospheric starfield & dust
  stars: {
    coolSilver: '#a3adb8',
    iceCyan: '#7e97b0',
    softGold: '#c89b54',
    dustSlate: '#6b778a',
    dustCyan: '#708096',
  },

  // Selection & status accents
  selectionRing: '#e6ecf5',
  errorAccent: '#b85c5c',
} as const;

export const OPERATOR_LIST: ReadonlyArray<{
  symbol: SemanticOperatorSymbol;
  name: string;
  title: string;
  description: string;
  color: string;
}> = [
  PALETTE.operators['Ø'],
  PALETTE.operators['⛨'],
  PALETTE.operators['☍'],
  PALETTE.operators['△'],
  PALETTE.operators['◦'],
];

/**
 * Exact node visual radius equations:
 * - concept:  1.5 + Math.min(6, node.degree) * 0.9
 * - document: 2 + Math.sqrt(node.degree) * 2
 */
export function computeNodeRadius(node: Pick<GraphNode, 'kind' | 'degree'>): number {
  const deg = Number.isFinite(node.degree) && node.degree > 0 ? node.degree : 0;
  if (node.kind === 'concept') {
    return 1.5 + Math.min(6, deg) * 0.9;
  }
  return 2 + Math.sqrt(deg) * 2;
}

export function normalizeStratumKey(source?: string, kind?: string): 'vault' | 'secondBrain' | 'concept' {
  if (kind === 'concept') return 'concept';
  const normalized = (source || '').toLowerCase();
  if (normalized.includes('second') || normalized.includes('wiki') || normalized.includes('brain')) {
    return 'secondBrain';
  }
  if (normalized.includes('concept')) return 'concept';
  return 'vault';
}

export function resolveNodeChromaticSpec(node: GraphNode): {
  base: string;
  core: string;
  halo: string;
  stratumLabel: string;
} {
  // Root architectural anchor gets celestial warm gold-ivory
  if (node.depth === 0) {
    return {
      base: PALETTE.strata.root.base,
      core: PALETTE.strata.root.core,
      halo: PALETTE.strata.root.halo,
      stratumLabel: 'ROOT',
    };
  }

  // Operator-tagged nodes carry their operator chromatic signature
  if (node.operator && PALETTE.operators[node.operator]) {
    const op = PALETTE.operators[node.operator];
    return {
      base: op.color,
      core: op.core,
      halo: op.halo,
      stratumLabel: `${op.symbol} ${op.name.toUpperCase()}`,
    };
  }

  const stratumKey = normalizeStratumKey(node.source, node.kind);
  if (stratumKey === 'concept') {
    return {
      base: PALETTE.strata.concept.base,
      core: PALETTE.strata.concept.core,
      halo: PALETTE.strata.concept.halo,
      stratumLabel: PALETTE.strata.concept.label,
    };
  }
  if (stratumKey === 'secondBrain') {
    return {
      base: PALETTE.strata.secondBrain.base,
      core: PALETTE.strata.secondBrain.core,
      halo: PALETTE.strata.secondBrain.halo,
      stratumLabel: PALETTE.strata.secondBrain.label,
    };
  }

  // Vault / primary document nodes follow the refined depth gradient
  const depthIdx = Math.min(
    PALETTE.depthColors.length - 1,
    Math.max(1, typeof node.depth === 'number' ? node.depth : 1)
  );
  const depthColor = PALETTE.depthColors[depthIdx] ?? PALETTE.strata.vault.base;
  return {
    base: depthColor,
    core: PALETTE.strata.vault.core,
    halo: depthColor,
    stratumLabel: PALETTE.strata.vault.label,
  };
}

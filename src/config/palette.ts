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
  // Deep void & atmospheric HUD surfaces
  voidBg: '#040609',
  voidDeep: '#020408',
  voidRadialInner: '#0d1522',
  voidRadialMid: '#070b12',
  surfaceGlass: 'rgba(11, 15, 22, 0.78)',
  surfaceGlassHover: 'rgba(17, 23, 34, 0.88)',
  surfaceGlassSolid: 'rgba(11, 15, 22, 0.94)',
  surfaceWell: 'rgba(6, 10, 16, 0.88)',
  borderHairline: 'rgba(148, 163, 184, 0.14)',
  borderElevated: 'rgba(148, 163, 184, 0.24)',
  borderActive: 'rgba(56, 189, 248, 0.45)',
  borderGold: 'rgba(216, 166, 87, 0.42)',

  // Typography
  textPrimary: '#f1f5f9',
  textBright: '#fff7e6',
  textSecondary: '#94a3b8',
  textMuted: '#64748b',

  // Epistemic Strata
  strata: {
    vault: {
      base: '#00e5ff',
      core: '#eef8ff',
      halo: '#38bdf8',
      label: 'VAULT',
    },
    secondBrain: {
      base: '#b8c7d9',
      core: '#f1f5f9',
      halo: '#94a3b8',
      label: 'SECOND BRAIN',
    },
    concept: {
      base: '#d8a657',
      core: '#fff7e6',
      halo: '#e2b66d',
      label: 'CONCEPTS',
    },
    root: {
      base: '#f5d08a',
      core: '#fffaf0',
      halo: '#d8a657',
      label: 'ROOT',
    },
  },

  // Depth gradient (depths 0..5+)
  depthColors: [
    '#f5d08a', // depth 0 — incandescent celestial gold
    '#00e5ff', // depth 1 — luminous ice-cyan
    '#38bdf8', // depth 2 — crisp glacial cyan
    '#2dd4bf', // depth 3 — electric ice-teal
    '#b8c7d9', // depth 4 — cool slate-silver
    '#d98a4a', // depth 5+ — burnished amber-copper
  ] as const,

  // Semantic Operators (strictly non-warm-pink/cool-cyan-gold-amber-silver spectrum)
  operators: {
    'Ø': {
      symbol: 'Ø' as SemanticOperatorSymbol,
      name: 'void',
      title: 'Void-operator',
      description: 'Marker of structural absence, abyssal groundlessness, and ungrounded pressure.',
      color: '#38bdf8',
      core: '#eef8ff',
      halo: '#00e5ff',
    },
    '⛨': {
      symbol: '⛨' as SemanticOperatorSymbol,
      name: 'firewall',
      title: 'Epistemic Firewall',
      description: 'Anti-syncretism boundary preventing false identity across distinct traditions.',
      color: '#d98a4a',
      core: '#fff7e6',
      halo: '#c2783e',
    },
    '☍': {
      symbol: '☍' as SemanticOperatorSymbol,
      name: 'hyperedge',
      title: 'Comparative Hyperedge',
      description: 'Cross-tradition resonance or dialectical bridge carrying explicit scope limits.',
      color: '#2dd4bf',
      core: '#ecfeff',
      halo: '#14b8a6',
    },
    '△': {
      symbol: '△' as SemanticOperatorSymbol,
      name: 'residue',
      title: 'Phenomenological Residue',
      description: 'What endures after deconstructive negation and metaphysical subtraction.',
      color: '#d8a657',
      core: '#fff7e6',
      halo: '#e2b66d',
    },
    '◦': {
      symbol: '◦' as SemanticOperatorSymbol,
      name: 'apophatic',
      title: 'Apophatic Horizon',
      description: 'Unsaying, via negativa, and disciplined refusal of premature predication.',
      color: '#cbd5e1',
      core: '#ffffff',
      halo: '#94a3b8',
    },
  },

  // Links & directional signal particles
  link: {
    rest: 'rgba(148, 163, 184, 0.16)',
    hoverHighlight: 'rgba(226, 240, 255, 0.58)',
    selectedIncoming: 'rgba(224, 242, 254, 0.90)',
    selectedOutgoing: 'rgba(226, 182, 109, 0.72)',
    dimmed: 'rgba(100, 116, 139, 0.045)',
    particleCool: '#7dd3fc',
    particleWarm: '#e2b66d',
  },

  // Atmospheric starfield & dust
  stars: {
    coolSilver: '#c8d6e5',
    iceCyan: '#7dd3fc',
    softGold: '#e6c999',
    dustSlate: '#64748b',
    dustCyan: '#38bdf8',
  },

  // Selection & status accents
  selectionRing: '#eef8ff',
  errorAccent: '#d98a4a',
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

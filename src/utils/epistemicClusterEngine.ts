/**
 * Force-Directed Epistemic Metadata Clustering & Smooth Transition Engine
 * (src/utils/epistemicClusterEngine.ts)
 *
 * Non-destructive post-projection D3 force-directed clustering layer featuring:
 * 1. Declarative CLUSTER_DIMENSION_REGISTRY (including Origin / Type with
 *    Ingested -> Citation -> Primary -> Unclassified priority)
 * 2. Explicit custom d3-force factories (createClusterAttractionForce, createCanonicalReturnForce)
 * 3. Ref-friendly stateful ClusterTransitionController for smooth 60fps rAF stepping,
 *    seamless mid-flight handoff, throttled convex hulls, and adaptive >1,500-node budgets
 * 4. Pure synchronous computeMetadataForceClusters(...) for instant reduced-motion & tests
 */

import * as d3 from 'd3';
import type { EpistemicTopologyNode, NodeMetadataRecord } from '../types';
import type {
  BundledVisualEdge,
  LayoutPhysicsOptions,
  PositionedVisualNode
} from './graphSpatialEngine';

// ============================================================================
// 1. Types & Declarative Dimension Registry
// ============================================================================

export type ActiveClusterDimension =
  | 'originType'
  | 'thematicGroup'
  | 'systemStage'
  | 'epistemicType'
  | 'warrant'
  | 'epistemicStatus'
  | 'part'
  | 'tradition'
  | 'thematicCrossCut'
  | 'chamber'
  | 'community';

export type MetadataClusterDimension = 'none' | ActiveClusterDimension;

export type LayoutMode = 'standard' | 'clustered';

export interface ClusterCategory {
  key: string;
  label: string;
}

export interface ClusterPaletteSwatch {
  hex: string;
  fill: string;
  stroke: string;
}

export interface ClusterDimensionSpec {
  id: ActiveClusterDimension;
  label: string;
  shortLabel: string;
  description: string;
  classify: (node: EpistemicTopologyNode) => ClusterCategory;
  palette?: Record<string, ClusterPaletteSwatch>;
  order?: string[];
}

export interface ClusterDimensionOption {
  id: MetadataClusterDimension;
  label: string;
  shortLabel: string;
  description: string;
}

export interface EpistemicClusterEnvelope {
  id: string;
  key: string;
  label: string;
  color: string;
  fillColor: string;
  strokeColor: string;
  count: number;
  nodeIds: string[];
  centroid: { x: number; y: number };
  targetCentroid: { x: number; y: number };
  radius: number;
  hull: Array<[number, number]>;
}

export interface ClusteredViewResult {
  positionedNodes: PositionedVisualNode[];
  bundledEdges: BundledVisualEdge[];
  clusters: EpistemicClusterEnvelope[];
  nodeClusterMap: Map<string, string>;
}

export interface MetadataClusterConfig {
  dimension: MetadataClusterDimension;
  clusterStrength?: number; // 0.15 .. 0.95 (default 0.55)
  nodeSpacing?: number; // 4 .. 24 px collision padding (default 10)
  layoutOptions?: LayoutPhysicsOptions;
}

export interface ClusterSimNode extends d3.SimulationNodeDatum {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  canonicalX: number;
  canonicalY: number;
  radius: number;
  clusterKey: string;
}

export interface AnimationFrameDriver {
  requestFrame: (callback: FrameRequestCallback) => number;
  cancelFrame: (id: number) => void;
}

export interface ClusterTransitionLoopCallbacks {
  onFrame?: (snapshot: ClusterTransitionSnapshot, timestamp: number) => void;
  onSettled?: (snapshot: ClusterTransitionSnapshot) => void;
  ticksPerFrame?: number;
}

export interface ClusterTransitionStateRef {
  current: ClusterTransitionSnapshot;
}

export interface ClusterForceCompositionParams {
  mode: LayoutMode;
  simNodes: ClusterSimNode[];
  targetCentroidByKey: Map<string, { x: number; y: number }>;
  clusterGravity: number;
  nodeSpacing: number;
  forceMult: number;
  alpha?: number;
  alphaDecay?: number;
  alphaMin?: number;
  velocityDecay?: number;
  tetherStrength?: number;
  seed?: number;
}

export interface ClusterForceParameters {
  clusterGravity: number;
  nodeSpacing: number;
  forceMult: number;
  maxDurationMs: number;
}

export interface ClusterForceParameterPatch {
  clusterGravity?: number;
  nodeSpacing?: number;
  forceMult?: number;
  maxDurationMs?: number;
  reheatAlpha?: number;
}

export interface ClusterTransitionParams {
  mode: LayoutMode;
  dimension: ActiveClusterDimension;
  sourceNodes: ReadonlyArray<PositionedVisualNode>;
  sourceEdges: ReadonlyArray<BundledVisualEdge>;
  clusterGravity?: number; // 0.15 .. 0.95 (default 0.55)
  nodeSpacing?: number; // 4 .. 24 px (default 10)
  layoutOptions?: LayoutPhysicsOptions;
  maxDurationMs?: number; // animation budget in ms (default 200)
  instant?: boolean;
  autoLoop?: boolean;
  onFrame?: (snapshot: ClusterTransitionSnapshot, timestamp: number) => void;
  onSettled?: (snapshot: ClusterTransitionSnapshot) => void;
  ticksPerFrame?: number;
}

export interface ClusterTransitionSnapshot {
  mode: LayoutMode;
  dimension: ActiveClusterDimension;
  positionedNodes: PositionedVisualNode[];
  bundledEdges: BundledVisualEdge[];
  clusters: EpistemicClusterEnvelope[];
  nodeClusterMap: Map<string, string>;
  forceParams: ClusterForceParameters;
  hullAlpha: number;
  alpha: number;
  elapsedMs: number;
  durationBudgetMs: number;
  running: boolean;
  tickCount: number;
}

// Restrained, high-contrast semantic palette tuned for #0B0E14 gunmetal/void surfaces
const DEFAULT_CLUSTER_PALETTE: ReadonlyArray<ClusterPaletteSwatch> = [
  { hex: '#22d3ee', fill: 'rgba(34, 211, 238, 0.07)', stroke: 'rgba(34, 211, 238, 0.40)' },
  { hex: '#818cf8', fill: 'rgba(129, 140, 248, 0.075)', stroke: 'rgba(129, 140, 248, 0.42)' },
  { hex: '#34d399', fill: 'rgba(52, 211, 153, 0.07)', stroke: 'rgba(52, 211, 153, 0.40)' },
  { hex: '#f59e0b', fill: 'rgba(245, 158, 11, 0.07)', stroke: 'rgba(245, 158, 11, 0.40)' },
  { hex: '#f472b6', fill: 'rgba(244, 114, 182, 0.07)', stroke: 'rgba(244, 114, 182, 0.40)' },
  { hex: '#a78bfa', fill: 'rgba(167, 139, 250, 0.075)', stroke: 'rgba(167, 139, 250, 0.42)' },
  { hex: '#fb7185', fill: 'rgba(251, 113, 133, 0.07)', stroke: 'rgba(251, 113, 133, 0.40)' },
  { hex: '#38bdf8', fill: 'rgba(56, 189, 248, 0.07)', stroke: 'rgba(56, 189, 248, 0.40)' },
  { hex: '#2dd4bf', fill: 'rgba(45, 212, 191, 0.07)', stroke: 'rgba(45, 212, 191, 0.40)' },
  { hex: '#94a3b8', fill: 'rgba(148, 163, 184, 0.07)', stroke: 'rgba(148, 163, 184, 0.38)' }
];

const ORIGIN_TYPE_PALETTE: Record<string, ClusterPaletteSwatch> = {
  primary: {
    hex: '#22d3ee',
    fill: 'rgba(34, 211, 238, 0.075)',
    stroke: 'rgba(34, 211, 238, 0.44)'
  },
  citation: {
    hex: '#f59e0b',
    fill: 'rgba(245, 158, 11, 0.075)',
    stroke: 'rgba(245, 158, 11, 0.44)'
  },
  ingested: {
    hex: '#34d399',
    fill: 'rgba(52, 211, 153, 0.075)',
    stroke: 'rgba(52, 211, 153, 0.44)'
  },
  unclassified: {
    hex: '#94a3b8',
    fill: 'rgba(148, 163, 184, 0.07)',
    stroke: 'rgba(148, 163, 184, 0.38)'
  }
};

export const CLUSTER_NODE_BUDGET = 1500;
export const DEFAULT_TRANSITION_DURATION_MS = 200;

const DEFAULT_SIMULATION_SEED = 0.31415926535;

function createDeterministicRandomSource(seed = DEFAULT_SIMULATION_SEED): () => number {
  return d3.randomLcg(seed);
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function readMetadataValue(
  metadata: EpistemicTopologyNode['metadata'],
  targetLabels: string[]
): string | null {
  if (!metadata) return null;
  const targets = new Set(targetLabels.map((t) => t.toLowerCase()));

  if (Array.isArray(metadata)) {
    for (const rec of metadata as NodeMetadataRecord[]) {
      if (!rec || typeof rec.label !== 'string') continue;
      if (targets.has(rec.label.trim().toLowerCase())) {
        const str = String(rec.value ?? '').trim();
        if (str) return str;
      }
    }
    return null;
  }

  for (const [k, v] of Object.entries(metadata)) {
    if (targets.has(k.trim().toLowerCase())) {
      const str = String(v ?? '').trim();
      if (str) return str;
    }
  }
  return null;
}

function humanizeToken(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!cleaned) return 'Unclassified';
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const INGESTED_NODE_KINDS = new Set([
  'document-hub',
  'section',
  'proposition',
  'passage',
  'unresolved-reference'
]);

const PRIMARY_NODE_TYPES = new Set([
  'root',
  'major_hub',
  'category',
  'concept',
  'leaf',
  'paradox'
]);

/**
 * Deterministic Origin / Type classifier adhering strictly to confirmed priority:
 * 1. Ingested -> 2. Citation -> 3. Primary -> 4. Unclassified
 */
export function classifyNodeOriginType(node: EpistemicTopologyNode): ClusterCategory {
  // 1. Ingested (highest priority): uploaded/bulk-ingested document, section, chunk, or custom workspace nodes
  const isIngestedMarker =
    node.isIngested === true ||
    Boolean(node.documentId && node.documentId.trim().length > 0) ||
    Boolean(node.sourceFile && node.sourceFile.trim().length > 0) ||
    node.processingMode !== undefined ||
    (node.nodeKind !== undefined && INGESTED_NODE_KINDS.has(node.nodeKind)) ||
    node.type === 'document-hub' ||
    node.type === 'section';

  if (isIngestedMarker) {
    return { key: 'ingested', label: 'Ingested' };
  }

  // 2. Citation (second priority): quote nodes, inline quotes, attached citations, or source spans
  const isCitationMarker =
    node.type === 'quote' ||
    Boolean(node.quoteText && node.quoteText.trim().length > 0) ||
    (Array.isArray(node.citations) && node.citations.length > 0) ||
    (Array.isArray(node.sourceSpans) && node.sourceSpans.length > 0);

  if (isCitationMarker) {
    return { key: 'citation', label: 'Citation' };
  }

  // 3. Primary (third priority): canonical baseline ontology and core conceptual nodes
  const isPrimaryMarker =
    (typeof node.id === 'string' &&
      (node.id.startsWith('markmap_') || node.id.startsWith('mm_'))) ||
    (typeof node.type === 'string' && PRIMARY_NODE_TYPES.has(node.type)) ||
    node.nodeKind === 'concept' ||
    Boolean(node.thematicGroup && node.thematicGroup.trim().length > 0) ||
    Boolean(node.systemStage && node.systemStage.trim().length > 0);

  if (isPrimaryMarker) {
    return { key: 'primary', label: 'Primary' };
  }

  // 4. Safe deterministic fallback
  return { key: 'unclassified', label: 'Unclassified' };
}

export const CLUSTER_DIMENSION_REGISTRY: Record<ActiveClusterDimension, ClusterDimensionSpec> = {
  originType: {
    id: 'originType',
    label: 'Node Origin / Type',
    shortLabel: 'Origin / Type',
    description: 'Group nodes by provenance origin (Ingested → Citation → Primary)',
    classify: classifyNodeOriginType,
    palette: ORIGIN_TYPE_PALETTE,
    order: ['primary', 'citation', 'ingested', 'unclassified']
  },
  thematicGroup: {
    id: 'thematicGroup',
    label: 'Thematic Group',
    shortLabel: 'Theme',
    description: 'Cluster nodes by thematic epistemic group',
    classify: (node) => {
      const raw =
        node.thematicGroup?.trim() ||
        readMetadataValue(node.metadata, ['thematic group', 'epistemic taxonomy']) ||
        (node.type === 'root'
          ? 'Archival Metaphysics'
          : node.type === 'major_hub'
          ? 'Knowledge Engine'
          : node.type === 'quote'
          ? 'Philosophical Fragment'
          : node.type === 'paradox'
          ? 'Apophatic Tension'
          : node.nodeKind === 'document-hub'
          ? 'Ingested Corpus'
          : 'Phenomenology & Void');
      return { key: raw.toLowerCase(), label: raw };
    }
  },
  systemStage: {
    id: 'systemStage',
    label: 'System Stage',
    shortLabel: 'Stage',
    description: 'Cluster nodes by ontological progression stage',
    classify: (node) => {
      const raw =
        node.systemStage?.trim() ||
        readMetadataValue(node.metadata, ['system stage']) ||
        ((node.level ?? 0) === 0
          ? 'Stage 0: Transcendental Genesis'
          : (node.level ?? 0) === 1
          ? 'Stage I: Architectural Matrix'
          : (node.level ?? 0) <= 3
          ? 'Stage II: Dialectical Invariants'
          : 'Stage III: Hermeneutic Synthesis');
      return { key: raw.toLowerCase(), label: raw };
    }
  },
  epistemicType: {
    id: 'epistemicType',
    label: 'Node Kind / Type',
    shortLabel: 'Type',
    description: 'Cluster nodes by structural kind (concept, quote, paradox, hub)',
    classify: (node) => {
      const raw =
        node.nodeKind?.trim() ||
        node.type?.trim() ||
        readMetadataValue(node.metadata, ['coordinate type', 'entity type']) ||
        'unclassified';
      const label = humanizeToken(raw);
      return { key: label.toLowerCase(), label };
    }
  },
  warrant: {
    id: 'warrant',
    label: 'Warrant Level',
    shortLabel: 'Warrant',
    description: 'Cluster nodes by epistemic warrant tier (W0–W5)',
    classify: (node) => {
      const raw =
        node.warrant?.trim() ||
        readMetadataValue(node.metadata, ['warrant classification', 'warrant']);
      if (raw) {
        const tierMatch = raw.toUpperCase().match(/\b(W[0-5])\b/);
        if (tierMatch) {
          const tier = tierMatch[1];
          const names: Record<string, string> = {
            W0: 'W0 · Unverified',
            W1: 'W1 · Speculative',
            W2: 'W2 · Inferred',
            W3: 'W3 · Supported',
            W4: 'W4 · Attested',
            W5: 'W5 · Axiomatic'
          };
          return { key: tier.toLowerCase(), label: names[tier] || tier };
        }
        return { key: raw.toLowerCase(), label: raw };
      }
      return { key: 'w2', label: 'W2 · Inferred' };
    }
  },
  epistemicStatus: {
    id: 'epistemicStatus',
    label: 'Epistemic Status',
    shortLabel: 'Status',
    description: 'Cluster nodes by attestation and confidence status',
    classify: (node) => {
      const raw =
        node.confidenceStatus?.trim() ||
        node.epistemicStatus?.trim() ||
        readMetadataValue(node.metadata, ['epistemic status', 'confidence status']) ||
        'attested';
      const label = humanizeToken(raw);
      return { key: label.toLowerCase(), label };
    }
  },
  part: {
    id: 'part',
    label: 'Part (I–VII)',
    shortLabel: 'Part I–VII',
    description: 'Cluster nodes by Journal314 Part (Orientation, Parts I–VII, Cross-Part, Wiki Vault)',
    order: [
      'orientation',
      'part i',
      'part ii',
      'part iii',
      'part iv',
      'part v',
      'part vi',
      'part vii',
      'cross-part',
      'wiki vault'
    ],
    classify: (node) => {
      const raw =
        readMetadataValue(node.metadata, ['part', 'part_label']) ||
        'Cross-Part';
      return { key: raw.toLowerCase(), label: raw };
    }
  },
  tradition: {
    id: 'tradition',
    label: 'Tradition',
    shortLabel: 'Tradition',
    description: 'Cluster thinkers and works by historical & philosophical tradition',
    classify: (node) => {
      const raw =
        readMetadataValue(node.metadata, ['tradition', 'tradition_label']) ||
        'Unassigned';
      return { key: raw.toLowerCase(), label: raw };
    }
  },
  thematicCrossCut: {
    id: 'thematicCrossCut',
    label: 'Thematic Cross-Cut (T1/T2/T6/T13)',
    shortLabel: 'Cross-Cut',
    description: 'Cluster by T1 Groundlessness, T2 Death/Mortality, T6 Darkness/Unknowing, T13 Language/Silence',
    order: [
      't1 groundlessness',
      't2 death / mortality',
      't6 darkness / unknowing',
      't13 language / silence',
      'general'
    ],
    classify: (node) => {
      const raw =
        readMetadataValue(node.metadata, ['thematiccrosscut', 'thematic_cross_cut', 'crosscut']) ||
        'General';
      return { key: raw.toLowerCase(), label: raw };
    }
  },
  chamber: {
    id: 'chamber',
    label: 'Philosophical Chamber (1–5)',
    shortLabel: 'Chamber 1–5',
    description: 'Cluster by the 5 Philosophical Chambers (Onto-collapse through Recursive resonance)',
    order: [
      '1. onto-collapse',
      '2. axiological deflation',
      '3. subjective fracture',
      '4. mystical exposure',
      '5. recursive resonance',
      'unassigned'
    ],
    classify: (node) => {
      const raw =
        readMetadataValue(node.metadata, ['chamber', 'chamber_label']) ||
        'Unassigned';
      return { key: raw.toLowerCase(), label: raw };
    }
  },
  community: {
    id: 'community',
    label: 'Modularity Community (Q=1.0)',
    shortLabel: 'Community',
    description: 'Cluster by deterministic modularity community partition (RESOLUTION=1.0)',
    classify: (node) => {
      const label =
        readMetadataValue(node.metadata, ['communitylabel', 'community_label']) ||
        (() => {
          const cid = readMetadataValue(node.metadata, ['communityid', 'community_id']);
          return cid !== null ? `C${Number(cid) + 1}` : 'C1';
        })();
      return { key: label.toLowerCase(), label };
    }
  }
};

export const ACTIVE_CLUSTER_DIMENSIONS: ReadonlyArray<ClusterDimensionSpec> = [
  CLUSTER_DIMENSION_REGISTRY.originType,
  CLUSTER_DIMENSION_REGISTRY.thematicGroup,
  CLUSTER_DIMENSION_REGISTRY.systemStage,
  CLUSTER_DIMENSION_REGISTRY.epistemicType,
  CLUSTER_DIMENSION_REGISTRY.warrant,
  CLUSTER_DIMENSION_REGISTRY.epistemicStatus
];

export const CORPUS_CLUSTER_DIMENSIONS: ReadonlyArray<ClusterDimensionSpec> = [
  CLUSTER_DIMENSION_REGISTRY.part,
  CLUSTER_DIMENSION_REGISTRY.tradition,
  CLUSTER_DIMENSION_REGISTRY.thematicCrossCut,
  CLUSTER_DIMENSION_REGISTRY.chamber,
  CLUSTER_DIMENSION_REGISTRY.community
];

export const ALL_CLUSTER_DIMENSIONS: ReadonlyArray<ClusterDimensionSpec> = [
  ...CORPUS_CLUSTER_DIMENSIONS,
  ...ACTIVE_CLUSTER_DIMENSIONS
];

// Preserved backward-compatible flat list including 'none'
export const METADATA_CLUSTER_DIMENSIONS: ReadonlyArray<ClusterDimensionOption> = [
  {
    id: 'none',
    label: 'Canonical Layout (Off)',
    shortLabel: 'Off',
    description: 'Preserve unmodified radial & phyllotaxis spatial layout'
  },
  ...ACTIVE_CLUSTER_DIMENSIONS.map((spec) => ({
    id: spec.id,
    label: spec.label,
    shortLabel: spec.shortLabel,
    description: spec.description
  }))
];

/**
 * Extracts a canonical, human-readable metadata category for any node along the
 * chosen epistemic dimension via CLUSTER_DIMENSION_REGISTRY.
 */
export function resolveNodeMetadataCategory(
  node: EpistemicTopologyNode,
  dimension: MetadataClusterDimension
): ClusterCategory {
  if (dimension === 'none') {
    return { key: 'canonical', label: 'Canonical' };
  }
  const spec = CLUSTER_DIMENSION_REGISTRY[dimension];
  if (!spec) {
    return { key: 'unclassified', label: 'Unclassified' };
  }
  return spec.classify(node);
}

// ============================================================================
// 2. Custom D3 Force Factories
// ============================================================================

/**
 * Custom d3-force factory pulling each simulation node smoothly toward its
 * assigned metadata cluster centroid while guarding against non-finite values.
 */
export function createClusterAttractionForce(
  centroids: Map<string, { x: number; y: number }>,
  strength: number
): d3.Force<ClusterSimNode, undefined> {
  let nodes: ClusterSimNode[] = [];
  const safeStrength = Number.isFinite(strength) ? Math.max(0, strength) : 0.25;

  const force = ((alpha: number) => {
    if (!Number.isFinite(alpha) || alpha <= 0 || safeStrength <= 0) return;
    const k = safeStrength * alpha;
    for (let i = 0; i < nodes.length; i++) {
      const d = nodes[i];
      const centroid = centroids.get(d.clusterKey);
      if (!centroid) continue;
      if (
        !Number.isFinite(centroid.x) ||
        !Number.isFinite(centroid.y) ||
        !Number.isFinite(d.x) ||
        !Number.isFinite(d.y)
      ) {
        continue;
      }
      const nextVx = (Number.isFinite(d.vx) ? d.vx : 0) + (centroid.x - d.x) * k;
      const nextVy = (Number.isFinite(d.vy) ? d.vy : 0) + (centroid.y - d.y) * k;
      if (Number.isFinite(nextVx)) d.vx = nextVx;
      if (Number.isFinite(nextVy)) d.vy = nextVy;
    }
  }) as d3.Force<ClusterSimNode, undefined>;

  force.initialize = (initNodes: ClusterSimNode[]) => {
    nodes = initNodes;
  };

  return force;
}

/**
 * Custom d3-force factory smoothly guiding each node back toward its exact
 * canonical (canonicalX, canonicalY) coordinate (or serving as a soft tether).
 */
export function createCanonicalReturnForce(
  strength: number
): d3.Force<ClusterSimNode, undefined> {
  let nodes: ClusterSimNode[] = [];
  const safeStrength = Number.isFinite(strength) ? Math.max(0, strength) : 0.25;

  const force = ((alpha: number) => {
    if (!Number.isFinite(alpha) || alpha <= 0 || safeStrength <= 0) return;
    const k = safeStrength * alpha;
    for (let i = 0; i < nodes.length; i++) {
      const d = nodes[i];
      if (
        !Number.isFinite(d.canonicalX) ||
        !Number.isFinite(d.canonicalY) ||
        !Number.isFinite(d.x) ||
        !Number.isFinite(d.y)
      ) {
        continue;
      }
      const nextVx = (Number.isFinite(d.vx) ? d.vx : 0) + (d.canonicalX - d.x) * k;
      const nextVy = (Number.isFinite(d.vy) ? d.vy : 0) + (d.canonicalY - d.y) * k;
      if (Number.isFinite(nextVx)) d.vx = nextVx;
      if (Number.isFinite(nextVy)) d.vy = nextVy;
    }
  }) as d3.Force<ClusterSimNode, undefined>;

  force.initialize = (initNodes: ClusterSimNode[]) => {
    nodes = initNodes;
  };

  return force;
}

/**
 * Composes a deterministically seeded, stopped d3.forceSimulation for either
 * Metadata Clustering or Standard Canonical Return transitions.
 */
export function composeTransitionForces(
  params: ClusterForceCompositionParams
): d3.Simulation<ClusterSimNode, undefined> {
  const {
    mode,
    simNodes,
    targetCentroidByKey,
    clusterGravity,
    nodeSpacing,
    forceMult,
    alpha = 0.85,
    alphaDecay = 0.045,
    alphaMin = 0.015,
    velocityDecay = 0.38,
    tetherStrength = 0.06,
    seed = DEFAULT_SIMULATION_SEED
  } = params;

  const safeGravity = Number.isFinite(clusterGravity)
    ? Math.min(0.95, Math.max(0.15, clusterGravity))
    : 0.55;
  const safeSpacing = Number.isFinite(nodeSpacing)
    ? Math.min(24, Math.max(4, nodeSpacing))
    : 10;
  const safeForceMult = Number.isFinite(forceMult)
    ? Math.min(1.8, Math.max(0.4, forceMult))
    : 1.0;

  const simulation = d3
    .forceSimulation<ClusterSimNode>(simNodes)
    .randomSource(createDeterministicRandomSource(seed))
    .alpha(alpha)
    .alphaDecay(alphaDecay)
    .alphaMin(alphaMin)
    .velocityDecay(velocityDecay)
    .stop();

  if (mode === 'clustered') {
    const attractionStrength = 0.08 + safeGravity * 0.42;
    simulation
      .force(
        'clusterAttraction',
        createClusterAttractionForce(targetCentroidByKey, attractionStrength)
      )
      .force('canonicalTether', createCanonicalReturnForce(tetherStrength))
      .force(
        'charge',
        d3
          .forceManyBody<ClusterSimNode>()
          .strength(-35 * safeForceMult)
          .theta(0.9)
          .distanceMax(260)
      )
      .force(
        'collide',
        d3
          .forceCollide<ClusterSimNode>()
          .radius((d) => d.radius + safeSpacing)
          .strength(0.85)
          .iterations(1)
      );
  } else {
    simulation
      .force('canonicalReturn', createCanonicalReturnForce(0.42))
      .force(
        'collide',
        d3
          .forceCollide<ClusterSimNode>()
          .radius((d) => d.radius + 2)
          .strength(0.4)
          .iterations(1)
      );
  }

  return simulation;
}

// ============================================================================
// 3. Geometry, Centroid Orbit & Convex Hull Helpers
// ============================================================================

interface GroupBucket {
  key: string;
  label: string;
  nodes: PositionedVisualNode[];
}

function buildClusterPlan(
  sourceNodes: ReadonlyArray<PositionedVisualNode>,
  dimension: ActiveClusterDimension,
  layoutOptions?: LayoutPhysicsOptions
): {
  sortedBuckets: GroupBucket[];
  targetCentroidByKey: Map<string, { x: number; y: number }>;
  paletteByKey: Map<string, ClusterPaletteSwatch>;
  nodeKeyById: Map<string, string>;
} {
  const spec = CLUSTER_DIMENSION_REGISTRY[dimension];
  const groupBuckets = new Map<string, GroupBucket>();
  const nodeKeyById = new Map<string, string>();

  for (const node of sourceNodes) {
    const { key, label } = resolveNodeMetadataCategory(node, dimension);
    nodeKeyById.set(node.id, key);
    let bucket = groupBuckets.get(key);
    if (!bucket) {
      bucket = { key, label, nodes: [] };
      groupBuckets.set(key, bucket);
    }
    bucket.nodes.push(node);
  }

  const orderList = spec?.order;
  const sortedBuckets = Array.from(groupBuckets.values()).sort((a, b) => {
    if (orderList) {
      const ai = orderList.indexOf(a.key);
      const bi = orderList.indexOf(b.key);
      if (ai !== -1 && bi !== -1 && ai !== bi) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
    }
    return b.nodes.length - a.nodes.length || a.label.localeCompare(b.label);
  });

  const linkDistMult = layoutOptions?.linkDistance ?? 1.0;
  const clusterCount = sortedBuckets.length;
  const targetCentroidByKey = new Map<string, { x: number; y: number }>();
  const paletteByKey = new Map<string, ClusterPaletteSwatch>();

  const baseOrbitRadius =
    clusterCount <= 1
      ? 0
      : Math.max(300, 200 + clusterCount * 48 + Math.sqrt(sourceNodes.length) * 26) *
        Math.min(1.45, Math.max(0.7, linkDistMult));

  sortedBuckets.forEach((bucket, idx) => {
    const explicitSwatch = spec?.palette?.[bucket.key];
    if (explicitSwatch) {
      paletteByKey.set(bucket.key, explicitSwatch);
    } else {
      const paletteIdx =
        idx < DEFAULT_CLUSTER_PALETTE.length
          ? idx
          : hashString(bucket.key) % DEFAULT_CLUSTER_PALETTE.length;
      paletteByKey.set(bucket.key, DEFAULT_CLUSTER_PALETTE[paletteIdx]);
    }

    // Safe single-category centering (zero divide-by-zero orbital math)
    if (clusterCount <= 1) {
      targetCentroidByKey.set(bucket.key, { x: 0, y: 0 });
      return;
    }

    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / clusterCount;
    const radialOffset = clusterCount > 6 && idx % 2 === 1 ? 110 : 0;
    const sizeBoost = Math.min(130, Math.sqrt(bucket.nodes.length) * 18);
    const orbitR = baseOrbitRadius + radialOffset + sizeBoost;

    targetCentroidByKey.set(bucket.key, {
      x: Math.cos(angle) * orbitR,
      y: Math.sin(angle) * orbitR
    });
  });

  return { sortedBuckets, targetCentroidByKey, paletteByKey, nodeKeyById };
}

function buildPaddedHull(
  points: Array<[number, number]>,
  centroid: { x: number; y: number },
  padding: number
): Array<[number, number]> {
  if (points.length < 3) return [];
  const rawHull = d3.polygonHull(points);
  if (!rawHull || rawHull.length < 3) return [];

  return rawHull.map(([px, py]) => {
    const dx = px - centroid.x;
    const dy = py - centroid.y;
    const dist = Math.hypot(dx, dy) || 1;
    return [px + (dx / dist) * padding, py + (dy / dist) * padding];
  });
}

function computeEnvelopesFromPositions(
  sortedBuckets: ReadonlyArray<GroupBucket>,
  dimension: ActiveClusterDimension,
  nodeById: Map<string, PositionedVisualNode>,
  paletteByKey: Map<string, ClusterPaletteSwatch>,
  targetCentroidByKey: Map<string, { x: number; y: number }>
): EpistemicClusterEnvelope[] {
  const envelopes: EpistemicClusterEnvelope[] = [];

  for (const bucket of sortedBuckets) {
    const members = bucket.nodes
      .map((n) => nodeById.get(n.id))
      .filter((n): n is PositionedVisualNode => Boolean(n));

    if (members.length === 0) continue;

    const clusterId = `meta_cluster_${dimension}_${bucket.key}`;

    let sumX = 0;
    let sumY = 0;
    for (const m of members) {
      sumX += Number.isFinite(m.x) ? m.x : 0;
      sumY += Number.isFinite(m.y) ? m.y : 0;
    }
    const cx = sumX / members.length;
    const cy = sumY / members.length;

    let maxDist = 44;
    const points: Array<[number, number]> = [];
    for (const m of members) {
      const mx = Number.isFinite(m.x) ? m.x : cx;
      const my = Number.isFinite(m.y) ? m.y : cy;
      const dist = Math.hypot(mx - cx, my - cy) + (m.radius || 12) + 34;
      if (dist > maxDist) maxDist = dist;
      points.push([mx, my]);
    }

    const palette = paletteByKey.get(bucket.key) ?? DEFAULT_CLUSTER_PALETTE[0];
    const targetCentroid = targetCentroidByKey.get(bucket.key) ?? { x: cx, y: cy };
    const hull = buildPaddedHull(points, { x: cx, y: cy }, 38);

    envelopes.push({
      id: clusterId,
      key: bucket.key,
      label: bucket.label,
      color: palette.hex,
      fillColor: palette.fill,
      strokeColor: palette.stroke,
      count: members.length,
      nodeIds: members.map((m) => m.id),
      centroid: { x: cx, y: cy },
      targetCentroid,
      radius: maxDist,
      hull
    });
  }

  return envelopes;
}

function buildClonedNodesAndEdges(
  sourceNodes: ReadonlyArray<PositionedVisualNode>,
  sourceEdges: ReadonlyArray<BundledVisualEdge>,
  simById: Map<string, ClusterSimNode>,
  dimension: MetadataClusterDimension,
  useCanonicalClusterId = false,
  existingById?: Map<string, PositionedVisualNode>
): {
  clonedNodes: PositionedVisualNode[];
  clonedEdges: BundledVisualEdge[];
  clonedById: Map<string, PositionedVisualNode>;
  nodeClusterMap: Map<string, string>;
} {
  const nodeClusterMap = new Map<string, string>();
  const clonedById = new Map<string, PositionedVisualNode>();

  const clonedNodes: PositionedVisualNode[] = sourceNodes.map((orig) => {
    const sim = simById.get(orig.id);
    const safeOrigX = Number.isFinite(orig.x) ? orig.x : 0;
    const safeOrigY = Number.isFinite(orig.y) ? orig.y : 0;
    const nextX = sim && Number.isFinite(sim.x) ? sim.x : safeOrigX;
    const nextY = sim && Number.isFinite(sim.y) ? sim.y : safeOrigY;
    const clusterKey = sim?.clusterKey ?? 'canonical';
    const clusterId = useCanonicalClusterId
      ? orig.clusterId
      : `meta_cluster_${dimension}_${clusterKey}`;

    if (!useCanonicalClusterId && clusterId) {
      nodeClusterMap.set(orig.id, clusterId);
    }

    const reusable = existingById?.get(orig.id);
    let cloned: PositionedVisualNode;
    if (reusable && reusable !== orig) {
      Object.assign(reusable, orig);
      reusable.x = nextX;
      reusable.y = nextY;
      reusable.clusterId = clusterId;
      cloned = reusable;
    } else {
      cloned = {
        ...orig,
        x: nextX,
        y: nextY,
        clusterId
      };
    }

    clonedById.set(cloned.id, cloned);
    return cloned;
  });

  for (let i = 0; i < clonedNodes.length; i++) {
    const origParent = sourceNodes[i].parent;
    if (origParent) {
      clonedNodes[i].parent = clonedById.get(origParent.id) ?? origParent;
    } else {
      clonedNodes[i].parent = undefined;
    }
  }

  const clonedEdges: BundledVisualEdge[] = sourceEdges.map((edge) => {
    const s = clonedById.get(edge.source);
    const t = clonedById.get(edge.target);
    if (!s || !t) return { ...edge };
    return {
      ...edge,
      sourceX: s.x,
      sourceY: s.y,
      targetX: t.x,
      targetY: t.y
    };
  });

  return { clonedNodes, clonedEdges, clonedById, nodeClusterMap };
}

// ============================================================================
// 4. Synchronous Pure Entry Point (Backward-Compatible & Reduced-Motion)
// ============================================================================

/**
 * Pure, synchronous, non-destructive force-directed metadata clustering.
 * Used directly by unit tests and reduced-motion / instant-snap mode.
 */
export function computeMetadataForceClusters(
  sourceNodes: ReadonlyArray<PositionedVisualNode>,
  sourceEdges: ReadonlyArray<BundledVisualEdge>,
  config: MetadataClusterConfig
): ClusteredViewResult {
  const { dimension, layoutOptions } = config;
  const clusterStrength = Math.min(0.95, Math.max(0.15, config.clusterStrength ?? 0.55));
  const nodeSpacing = Math.min(
    24,
    Math.max(4, config.nodeSpacing ?? Math.round((layoutOptions?.collisionRadius ?? 28) * 0.4))
  );

  // Pass-through when clustering is off: preserve exact canonical viewGraph references
  if (dimension === 'none' || sourceNodes.length === 0) {
    return {
      positionedNodes: sourceNodes as PositionedVisualNode[],
      bundledEdges: sourceEdges as BundledVisualEdge[],
      clusters: [],
      nodeClusterMap: new Map()
    };
  }

  const { sortedBuckets, targetCentroidByKey, paletteByKey, nodeKeyById } = buildClusterPlan(
    sourceNodes,
    dimension,
    layoutOptions
  );

  const forceMult = Math.min(1.8, Math.max(0.4, layoutOptions?.forceStrength ?? 1.0));
  const simNodes: ClusterSimNode[] = sourceNodes.map((node) => {
    const origX = Number.isFinite(node.x) ? node.x : 0;
    const origY = Number.isFinite(node.y) ? node.y : 0;
    return {
      id: node.id,
      x: origX,
      y: origY,
      vx: 0,
      vy: 0,
      canonicalX: origX,
      canonicalY: origY,
      radius: Math.max(6, node.radius || 12),
      clusterKey: nodeKeyById.get(node.id) ?? 'unclassified'
    };
  });

  const isHighScale = sourceNodes.length > CLUSTER_NODE_BUDGET;
  const tetherStrength = (1 - clusterStrength) * 0.16;

  const simulation = composeTransitionForces({
    mode: 'clustered',
    simNodes,
    targetCentroidByKey,
    clusterGravity: clusterStrength,
    nodeSpacing,
    forceMult,
    alpha: 0.9,
    alphaDecay: isHighScale ? 0.08 : 0.055,
    alphaMin: 0.015,
    velocityDecay: 0.42,
    tetherStrength
  });

  const ticks = isHighScale ? 45 : 68;
  for (let i = 0; i < ticks; i++) {
    simulation.tick();
    if (simulation.alpha() <= 0.015) break;
  }

  const simById = new Map<string, ClusterSimNode>();
  for (const sn of simNodes) {
    simById.set(sn.id, sn);
  }

  const { clonedNodes, clonedEdges, clonedById, nodeClusterMap } = buildClonedNodesAndEdges(
    sourceNodes,
    sourceEdges,
    simById,
    dimension,
    false
  );

  const clusters = computeEnvelopesFromPositions(
    sortedBuckets,
    dimension,
    clonedById,
    paletteByKey,
    targetCentroidByKey
  );

  return {
    positionedNodes: clonedNodes,
    bundledEdges: clonedEdges,
    clusters,
    nodeClusterMap
  };
}

// ============================================================================
// 5. Stateful Smooth Transition Controller (Ref-Driven 60fps rAF Stepping)
// ============================================================================

function resolveDefaultAnimationDriver(): AnimationFrameDriver | null {
  if (
    typeof globalThis.requestAnimationFrame === 'function' &&
    typeof globalThis.cancelAnimationFrame === 'function'
  ) {
    return {
      requestFrame: (cb) => globalThis.requestAnimationFrame(cb),
      cancelFrame: (id) => globalThis.cancelAnimationFrame(id)
    };
  }
  return null;
}

export class ClusterTransitionController {
  private simulation: d3.Simulation<ClusterSimNode, undefined> | null = null;
  private simNodes: ClusterSimNode[] = [];
  private simById = new Map<string, ClusterSimNode>();

  private sourceNodes: ReadonlyArray<PositionedVisualNode> = [];
  private sourceEdges: ReadonlyArray<BundledVisualEdge> = [];
  private layoutOptions?: LayoutPhysicsOptions;

  private mode: LayoutMode = 'standard';
  private dimension: ActiveClusterDimension = 'originType';
  private sortedBuckets: GroupBucket[] = [];
  private targetCentroidByKey = new Map<string, { x: number; y: number }>();
  private paletteByKey = new Map<string, ClusterPaletteSwatch>();

  // Synchronized force & timing parameters
  private clusterGravity = 0.55;
  private nodeSpacing = 10;
  private forceMult = 1.0;
  private maxDurationMs = DEFAULT_TRANSITION_DURATION_MS;
  private elapsedMs = 0;

  // Mutable live render clones updated in-place on every stepTick (zero canonical mutation)
  private liveNodes: PositionedVisualNode[] = [];
  private liveEdges: BundledVisualEdge[] = [];
  private liveById = new Map<string, PositionedVisualNode>();
  private nodeClusterMap = new Map<string, string>();
  private clusters: EpistemicClusterEnvelope[] = [];

  private hullAlpha = 0;
  private startHullAlpha = 0;
  private targetHullAlpha = 0;
  private running = false;
  private tickCount = 0;
  private hullCadence = 3;
  private alphaMin = 0.015;

  // Ref-based mutable state container updated in-place for zero-reconciliation Canvas reads
  public readonly stateRef: ClusterTransitionStateRef;
  private externalStateRefs = new Set<ClusterTransitionStateRef>();

  // Optional self-managed requestAnimationFrame loop state
  private readonly rafDriver: AnimationFrameDriver | null;
  private rafId: number | null = null;
  private loopGeneration = 0;
  private loopCallbacks: ClusterTransitionLoopCallbacks | null = null;

  constructor(driver?: AnimationFrameDriver) {
    this.rafDriver = driver ?? resolveDefaultAnimationDriver();
    this.stateRef = {
      current: {
        mode: this.mode,
        dimension: this.dimension,
        positionedNodes: this.liveNodes,
        bundledEdges: this.liveEdges,
        clusters: this.clusters,
        nodeClusterMap: this.nodeClusterMap,
        forceParams: {
          clusterGravity: this.clusterGravity,
          nodeSpacing: this.nodeSpacing,
          forceMult: this.forceMult,
          maxDurationMs: this.maxDurationMs
        },
        hullAlpha: this.hullAlpha,
        alpha: 0,
        elapsedMs: this.elapsedMs,
        durationBudgetMs: this.maxDurationMs,
        running: this.running,
        tickCount: this.tickCount
      }
    };
  }

  /**
   * Binds an external React-compatible mutable ref (`{ current }`) so it stays
   * synchronized in-place with every simulation tick without React reconciliation.
   */
  public bindStateRef(targetRef: ClusterTransitionStateRef): () => void {
    targetRef.current = this.stateRef.current;
    this.externalStateRefs.add(targetRef);
    return () => {
      this.externalStateRefs.delete(targetRef);
    };
  }

  private syncStateRef(): ClusterTransitionSnapshot {
    const refSnap = this.stateRef.current;
    refSnap.mode = this.mode;
    refSnap.dimension = this.dimension;
    refSnap.positionedNodes = this.liveNodes;
    refSnap.bundledEdges = this.liveEdges;
    refSnap.clusters = this.clusters;
    refSnap.nodeClusterMap = this.nodeClusterMap;
    refSnap.forceParams.clusterGravity = this.clusterGravity;
    refSnap.forceParams.nodeSpacing = this.nodeSpacing;
    refSnap.forceParams.forceMult = this.forceMult;
    refSnap.forceParams.maxDurationMs = this.maxDurationMs;
    refSnap.hullAlpha = this.hullAlpha;
    refSnap.alpha = this.simulation ? this.simulation.alpha() : 0;
    refSnap.elapsedMs = this.elapsedMs;
    refSnap.durationBudgetMs = this.maxDurationMs;
    refSnap.running = this.running;
    refSnap.tickCount = this.tickCount;

    if (this.externalStateRefs.size > 0) {
      for (const extRef of this.externalStateRefs) {
        extRef.current = refSnap;
      }
    }
    return refSnap;
  }

  /**
   * Synchronizes force parameters (gravity, spacing, repulsion multiplier, animation budget)
   * in-place on the active or settled simulation without replacing live node identities.
   */
  public syncForceParameters(patch: ClusterForceParameterPatch): ClusterTransitionSnapshot {
    if (patch.clusterGravity !== undefined && Number.isFinite(patch.clusterGravity)) {
      this.clusterGravity = Math.min(0.95, Math.max(0.15, patch.clusterGravity));
    }
    if (patch.nodeSpacing !== undefined && Number.isFinite(patch.nodeSpacing)) {
      this.nodeSpacing = Math.min(24, Math.max(4, patch.nodeSpacing));
    }
    if (patch.forceMult !== undefined && Number.isFinite(patch.forceMult)) {
      this.forceMult = Math.min(1.8, Math.max(0.4, patch.forceMult));
    }
    if (patch.maxDurationMs !== undefined && Number.isFinite(patch.maxDurationMs)) {
      this.maxDurationMs = Math.max(0, Math.min(2000, patch.maxDurationMs));
    }

    const reheatAlpha =
      patch.reheatAlpha !== undefined && Number.isFinite(patch.reheatAlpha)
        ? Math.min(0.85, Math.max(0.05, patch.reheatAlpha))
        : 0.45;

    if (this.mode === 'clustered' && this.simNodes.length > 0) {
      const attractionStrength = 0.08 + this.clusterGravity * 0.42;
      if (this.simulation) {
        this.simulation
          .force(
            'clusterAttraction',
            createClusterAttractionForce(this.targetCentroidByKey, attractionStrength)
          )
          .force(
            'charge',
            d3
              .forceManyBody<ClusterSimNode>()
              .strength(-35 * this.forceMult)
              .theta(0.9)
              .distanceMax(260)
          )
          .force(
            'collide',
            d3
              .forceCollide<ClusterSimNode>()
              .radius((d) => d.radius + this.nodeSpacing)
              .strength(0.85)
              .iterations(1)
          )
          .alpha(Math.max(this.simulation.alpha(), reheatAlpha));
        this.elapsedMs = 0;
      } else {
        const isHighScale = this.simNodes.length > CLUSTER_NODE_BUDGET;
        this.simulation = composeTransitionForces({
          mode: 'clustered',
          simNodes: this.simNodes,
          targetCentroidByKey: this.targetCentroidByKey,
          clusterGravity: this.clusterGravity,
          nodeSpacing: this.nodeSpacing,
          forceMult: this.forceMult,
          alpha: reheatAlpha,
          alphaDecay: isHighScale ? 0.08 : 0.045,
          alphaMin: this.alphaMin,
          velocityDecay: 0.38,
          tetherStrength: 0.06
        });
        this.running = true;
        this.elapsedMs = 0;
        this.startHullAlpha = this.hullAlpha;
        this.targetHullAlpha = 1;
      }
    }

    this.syncStateRef();
    return this.getSnapshot();
  }

  /**
   * Synchronizes cluster memberships, category buckets, centroids, and envelopes in-place
   * while strictly preserving PositionedVisualNode object identity for all retained node IDs.
   */
  public syncClusterMemberships(
    nextSourceNodes?: ReadonlyArray<PositionedVisualNode>,
    nextSourceEdges?: ReadonlyArray<BundledVisualEdge>
  ): ClusterTransitionSnapshot {
    if (nextSourceNodes !== undefined) {
      this.sourceNodes = nextSourceNodes;
    }
    if (nextSourceEdges !== undefined) {
      this.sourceEdges = nextSourceEdges;
    }

    if (this.sourceNodes.length === 0) {
      this.simNodes = [];
      this.simById.clear();
      this.liveNodes = [];
      this.liveEdges = [];
      this.liveById.clear();
      this.nodeClusterMap = new Map();
      this.sortedBuckets = [];
      this.clusters = [];
      this.hullAlpha = 0;
      this.running = false;
      this.syncStateRef();
      return this.getSnapshot();
    }

    let nodeKeyById = new Map<string, string>();
    if (this.mode === 'clustered') {
      const plan = buildClusterPlan(this.sourceNodes, this.dimension, this.layoutOptions);
      this.sortedBuckets = plan.sortedBuckets;
      this.targetCentroidByKey = plan.targetCentroidByKey;
      this.paletteByKey = plan.paletteByKey;
      nodeKeyById = plan.nodeKeyById;
    }

    const prevSimById = this.simById;
    this.simNodes = this.sourceNodes.map((orig) => {
      const canonX = Number.isFinite(orig.x) ? orig.x : 0;
      const canonY = Number.isFinite(orig.y) ? orig.y : 0;
      const prev = prevSimById.get(orig.id);
      const nextKey =
        this.mode === 'clustered'
          ? nodeKeyById.get(orig.id) ?? 'unclassified'
          : prev?.clusterKey ?? 'canonical';

      if (prev) {
        prev.canonicalX = canonX;
        prev.canonicalY = canonY;
        prev.radius = Math.max(6, orig.radius || 12);
        prev.clusterKey = nextKey;
        return prev;
      }

      return {
        id: orig.id,
        x: canonX,
        y: canonY,
        vx: 0,
        vy: 0,
        canonicalX: canonX,
        canonicalY: canonY,
        radius: Math.max(6, orig.radius || 12),
        clusterKey: nextKey
      };
    });
    this.simById = new Map(this.simNodes.map((sn) => [sn.id, sn]));

    const built = buildClonedNodesAndEdges(
      this.sourceNodes,
      this.sourceEdges,
      this.simById,
      this.mode === 'clustered' ? this.dimension : 'none',
      this.mode === 'standard',
      this.liveById
    );
    this.liveNodes = built.clonedNodes;
    this.liveEdges = built.clonedEdges;
    this.liveById = built.clonedById;
    this.nodeClusterMap = built.nodeClusterMap;

    if (this.mode === 'clustered') {
      this.clusters = computeEnvelopesFromPositions(
        this.sortedBuckets,
        this.dimension,
        this.liveById,
        this.paletteByKey,
        this.targetCentroidByKey
      );
      if (this.simulation) {
        const attractionStrength = 0.08 + this.clusterGravity * 0.42;
        this.simulation
          .nodes(this.simNodes)
          .force(
            'clusterAttraction',
            createClusterAttractionForce(this.targetCentroidByKey, attractionStrength)
          );
      }
    } else if (this.hullAlpha > 0.01 && this.sortedBuckets.length > 0) {
      this.sortedBuckets = this.sortedBuckets
        .map((bucket) => ({
          ...bucket,
          nodes: bucket.nodes.filter((n) => this.liveById.has(n.id))
        }))
        .filter((bucket) => bucket.nodes.length > 0);
      this.clusters = computeEnvelopesFromPositions(
        this.sortedBuckets,
        this.dimension,
        this.liveById,
        this.paletteByKey,
        this.targetCentroidByKey
      );
      if (this.simulation) {
        this.simulation.nodes(this.simNodes);
      }
    } else {
      this.sortedBuckets = [];
      this.clusters = [];
    }

    this.syncStateRef();
    return this.getSnapshot();
  }

  public startTransition(params: ClusterTransitionParams): ClusterTransitionSnapshot {
    // Cancel any prior in-flight simulation and rAF loop cleanly before re-seeding
    this.cancel();

    const {
      mode,
      dimension,
      sourceNodes,
      sourceEdges,
      layoutOptions,
      instant = false,
      autoLoop = false,
      onFrame,
      onSettled,
      ticksPerFrame
    } = params;

    const clusterGravity = Math.min(0.95, Math.max(0.15, params.clusterGravity ?? 0.55));
    const nodeSpacing = Math.min(24, Math.max(4, params.nodeSpacing ?? 10));
    const forceMult = Math.min(1.8, Math.max(0.4, layoutOptions?.forceStrength ?? 1.0));
    const maxDurationMs =
      params.maxDurationMs !== undefined && Number.isFinite(params.maxDurationMs)
        ? Math.max(0, Math.min(2000, params.maxDurationMs))
        : DEFAULT_TRANSITION_DURATION_MS;

    this.mode = mode;
    this.dimension = dimension;
    this.sourceNodes = sourceNodes;
    this.sourceEdges = sourceEdges;
    this.layoutOptions = layoutOptions;
    this.clusterGravity = clusterGravity;
    this.nodeSpacing = nodeSpacing;
    this.forceMult = forceMult;
    this.maxDurationMs = maxDurationMs;
    this.elapsedMs = 0;
    this.tickCount = 0;

    if (sourceNodes.length === 0) {
      this.simNodes = [];
      this.simById.clear();
      this.liveNodes = [];
      this.liveEdges = [];
      this.liveById.clear();
      this.nodeClusterMap = new Map();
      this.clusters = [];
      this.hullAlpha = 0;
      this.running = false;
      this.syncStateRef();
      const snap = this.getSnapshot();
      if (autoLoop) onSettled?.(snap);
      return snap;
    }

    // Instant / reduced-motion path: resolve synchronously in a single pass while preserving node identity
    if (instant || maxDurationMs === 0) {
      if (mode === 'standard') {
        this.simNodes = sourceNodes.map((n) => {
          const cx = Number.isFinite(n.x) ? n.x : 0;
          const cy = Number.isFinite(n.y) ? n.y : 0;
          return {
            id: n.id,
            x: cx,
            y: cy,
            vx: 0,
            vy: 0,
            canonicalX: cx,
            canonicalY: cy,
            radius: Math.max(6, n.radius || 12),
            clusterKey: 'canonical'
          };
        });
        this.simById = new Map(this.simNodes.map((sn) => [sn.id, sn]));
        const built = buildClonedNodesAndEdges(
          sourceNodes,
          sourceEdges,
          this.simById,
          'none',
          true,
          this.liveById
        );
        this.liveNodes = built.clonedNodes;
        this.liveEdges = built.clonedEdges;
        this.liveById = built.clonedById;
        this.nodeClusterMap = new Map();
        this.sortedBuckets = [];
        this.clusters = [];
        this.hullAlpha = 0;
        this.startHullAlpha = 0;
        this.targetHullAlpha = 0;
        this.running = false;
        this.syncStateRef();
        const snap = this.getSnapshot();
        if (autoLoop) onSettled?.(snap);
        return snap;
      }

      const syncResult = computeMetadataForceClusters(sourceNodes, sourceEdges, {
        dimension,
        clusterStrength: clusterGravity,
        nodeSpacing,
        layoutOptions
      });

      const syncPlan = buildClusterPlan(sourceNodes, dimension, layoutOptions);
      this.sortedBuckets = syncPlan.sortedBuckets;
      this.targetCentroidByKey = syncPlan.targetCentroidByKey;
      this.paletteByKey = syncPlan.paletteByKey;

      const syncById = new Map(syncResult.positionedNodes.map((n) => [n.id, n]));
      this.simNodes = sourceNodes.map((orig) => {
        const res = syncById.get(orig.id);
        const cx = Number.isFinite(orig.x) ? orig.x : 0;
        const cy = Number.isFinite(orig.y) ? orig.y : 0;
        return {
          id: orig.id,
          x: res && Number.isFinite(res.x) ? res.x : cx,
          y: res && Number.isFinite(res.y) ? res.y : cy,
          vx: 0,
          vy: 0,
          canonicalX: cx,
          canonicalY: cy,
          radius: Math.max(6, orig.radius || 12),
          clusterKey: syncPlan.nodeKeyById.get(orig.id) ?? 'unclassified'
        };
      });
      this.simById = new Map(this.simNodes.map((sn) => [sn.id, sn]));
      const built = buildClonedNodesAndEdges(
        sourceNodes,
        sourceEdges,
        this.simById,
        dimension,
        false,
        this.liveById
      );
      this.liveNodes = built.clonedNodes;
      this.liveEdges = built.clonedEdges;
      this.liveById = built.clonedById;
      this.nodeClusterMap = built.nodeClusterMap;
      this.clusters = computeEnvelopesFromPositions(
        this.sortedBuckets,
        dimension,
        this.liveById,
        this.paletteByKey,
        this.targetCentroidByKey
      );
      this.hullAlpha = 1;
      this.startHullAlpha = 1;
      this.targetHullAlpha = 1;
      this.running = false;
      this.syncStateRef();
      const snap = this.getSnapshot();
      if (autoLoop) onSettled?.(snap);
      return snap;
    }

    // Smooth animated transition path: capture previous live positions + 0.25x damped velocity
    const prevSimById = this.simById;
    const isHighScale = sourceNodes.length > CLUSTER_NODE_BUDGET;
    this.hullCadence = isHighScale ? 5 : 3;
    const alphaDecay = isHighScale ? 0.08 : 0.045;
    this.alphaMin = 0.015;

    let nodeKeyById = new Map<string, string>();
    if (mode === 'clustered') {
      const plan = buildClusterPlan(sourceNodes, dimension, layoutOptions);
      this.sortedBuckets = plan.sortedBuckets;
      this.targetCentroidByKey = plan.targetCentroidByKey;
      this.paletteByKey = plan.paletteByKey;
      nodeKeyById = plan.nodeKeyById;
    }

    // Seed each sim node seamlessly from current on-screen coordinates (or canonical if newly visible)
    this.simNodes = sourceNodes.map((orig) => {
      const canonX = Number.isFinite(orig.x) ? orig.x : 0;
      const canonY = Number.isFinite(orig.y) ? orig.y : 0;
      const prev = prevSimById.get(orig.id);
      const startX = prev && Number.isFinite(prev.x) ? prev.x : canonX;
      const startY = prev && Number.isFinite(prev.y) ? prev.y : canonY;
      const dampedVx = prev && Number.isFinite(prev.vx) ? prev.vx * 0.25 : 0;
      const dampedVy = prev && Number.isFinite(prev.vy) ? prev.vy * 0.25 : 0;

      return {
        id: orig.id,
        x: startX,
        y: startY,
        vx: dampedVx,
        vy: dampedVy,
        canonicalX: canonX,
        canonicalY: canonY,
        radius: Math.max(6, orig.radius || 12),
        clusterKey:
          mode === 'clustered'
            ? nodeKeyById.get(orig.id) ?? 'unclassified'
            : prev?.clusterKey ?? 'canonical'
      };
    });
    this.simById = new Map(this.simNodes.map((sn) => [sn.id, sn]));

    // Reuse surviving live clone objects by node.id to preserve strict object identity across layouts
    const built = buildClonedNodesAndEdges(
      sourceNodes,
      sourceEdges,
      this.simById,
      mode === 'clustered' ? dimension : 'none',
      mode === 'standard',
      this.liveById
    );
    this.liveNodes = built.clonedNodes;
    this.liveEdges = built.clonedEdges;
    this.liveById = built.clonedById;
    this.nodeClusterMap = built.nodeClusterMap;

    // Hull alpha transition endpoints (fade in 0->1 on cluster entry, 1->0 on standard exit)
    this.startHullAlpha = this.hullAlpha;
    this.targetHullAlpha = mode === 'clustered' ? 1 : 0;

    if (mode === 'clustered') {
      this.clusters = computeEnvelopesFromPositions(
        this.sortedBuckets,
        dimension,
        this.liveById,
        this.paletteByKey,
        this.targetCentroidByKey
      );
    } else if (this.hullAlpha <= 0.01) {
      // Already standard with invisible hulls: no outgoing hulls to fade
      this.sortedBuckets = [];
      this.clusters = [];
    } else {
      // Prune stale bucket references if sourceNodes shrank while exiting clustered mode
      this.sortedBuckets = this.sortedBuckets
        .map((bucket) => ({
          ...bucket,
          nodes: bucket.nodes.filter((n) => this.liveById.has(n.id))
        }))
        .filter((bucket) => bucket.nodes.length > 0);
      this.clusters = computeEnvelopesFromPositions(
        this.sortedBuckets,
        this.dimension,
        this.liveById,
        this.paletteByKey,
        this.targetCentroidByKey
      );
    }

    // Check if returning to standard when every node is already at canonical coords
    if (mode === 'standard') {
      let maxDelta = 0;
      for (let i = 0; i < this.simNodes.length; i++) {
        const sn = this.simNodes[i];
        const d = Math.hypot(sn.x - sn.canonicalX, sn.y - sn.canonicalY);
        if (d > maxDelta) maxDelta = d;
      }
      if (maxDelta < 0.5 && this.hullAlpha <= 0.01) {
        this.snapToExactCanonical();
        this.running = false;
        this.syncStateRef();
        const snap = this.getSnapshot();
        if (autoLoop) onSettled?.(snap);
        return snap;
      }
    }

    // Compose stopped, deterministically seeded d3.forceSimulation
    this.simulation = composeTransitionForces({
      mode,
      simNodes: this.simNodes,
      targetCentroidByKey: this.targetCentroidByKey,
      clusterGravity,
      nodeSpacing,
      forceMult,
      alpha: 0.85,
      alphaDecay,
      alphaMin: this.alphaMin,
      velocityDecay: 0.38,
      tetherStrength: 0.06
    });
    this.running = true;
    this.syncStateRef();

    if (autoLoop) {
      this.startAnimationLoop({ onFrame, onSettled, ticksPerFrame });
    }

    return this.getSnapshot();
  }

  /**
   * Starts a self-managed requestAnimationFrame loop stepping the active transition
   * into `stateRef.current` (zero React reconciliation) bounded strictly by `maxDurationMs` (default 200ms).
   */
  public startAnimationLoop(callbacks: ClusterTransitionLoopCallbacks = {}): boolean {
    this.stopAnimationLoop();

    if (!this.running || !this.simulation) {
      this.syncStateRef();
      callbacks.onSettled?.(this.stateRef.current);
      return false;
    }

    if (!this.rafDriver) {
      return false;
    }

    const generation = ++this.loopGeneration;
    const baseTicksPerFrame = Math.max(1, Math.floor(callbacks.ticksPerFrame ?? 1));
    this.loopCallbacks = callbacks;

    let loopStartTs: number | null = null;
    let lastFrameTs: number | null = null;

    const tickFrame: FrameRequestCallback = (timestamp) => {
      if (generation !== this.loopGeneration) return;
      this.rafId = null;

      if (!this.running || !this.simulation) {
        const settledCb = this.loopCallbacks?.onSettled;
        this.loopCallbacks = null;
        settledCb?.(this.stateRef.current);
        return;
      }

      const safeTs = Number.isFinite(timestamp) ? timestamp : 0;
      if (loopStartTs === null) {
        loopStartTs = safeTs;
      }
      const dtMs = lastFrameTs === null ? 16.67 : Math.max(1, safeTs - lastFrameTs);
      lastFrameTs = safeTs;
      const elapsedMs = Math.max(0, safeTs - loopStartTs);

      // Scale micro-ticks per frame so 60fps transitions converge smoothly inside the 200ms budget
      const maxSubSteps = this.simNodes.length > CLUSTER_NODE_BUDGET ? 3 : 6;
      const budgetTicks =
        this.maxDurationMs > 0
          ? Math.min(
              maxSubSteps,
              Math.max(baseTicksPerFrame, Math.ceil((dtMs / this.maxDurationMs) * 48))
            )
          : baseTicksPerFrame;

      this.stepTick(budgetTicks, elapsedMs);
      this.loopCallbacks?.onFrame?.(this.stateRef.current, safeTs);

      if (generation !== this.loopGeneration) return;

      if (this.running && this.simulation && this.rafDriver) {
        this.rafId = this.rafDriver.requestFrame(tickFrame);
      } else {
        const settledCb = this.loopCallbacks?.onSettled;
        this.loopCallbacks = null;
        settledCb?.(this.stateRef.current);
      }
    };

    this.rafId = this.rafDriver.requestFrame(tickFrame);
    return true;
  }

  /**
   * Stops any active internal requestAnimationFrame loop without discarding
   * current simulation node coordinates.
   */
  public stopAnimationLoop(): void {
    this.loopGeneration += 1;
    if (this.rafId !== null && this.rafDriver) {
      this.rafDriver.cancelFrame(this.rafId);
    }
    this.rafId = null;
    this.loopCallbacks = null;
  }

  public isAnimating(): boolean {
    return this.rafId !== null;
  }

  /**
   * Advances the active simulation by `count` ticks (1 per rAF frame in UI, or
   * arbitrary deterministic steps in unit tests), enforcing `maxDurationMs` when
   * `elapsedMsOverride` is supplied and syncing live nodes, edges, hulls, and stateRef.
   */
  public stepTick(count = 1, elapsedMsOverride?: number): ClusterTransitionSnapshot {
    if (!this.running || !this.simulation) {
      return this.getSnapshot();
    }

    const hasWallClock =
      elapsedMsOverride !== undefined && Number.isFinite(elapsedMsOverride);
    if (hasWallClock) {
      this.elapsedMs = Math.max(this.elapsedMs, Math.max(0, elapsedMsOverride));
    }

    const budgetExhausted =
      hasWallClock && this.maxDurationMs > 0 && this.elapsedMs >= this.maxDurationMs;

    const steps = Math.max(1, Math.floor(count));
    for (let s = 0; s < steps; s++) {
      this.simulation.tick(1);
      this.tickCount += 1;

      const curAlpha = this.simulation.alpha();
      // Gently pull toward exact canonical coordinates near settlement in Standard mode
      if (this.mode === 'standard' && (curAlpha < 0.25 || (hasWallClock && this.elapsedMs >= this.maxDurationMs * 0.65))) {
        const alphaBlend = curAlpha < 0.25 ? Math.min(1, (0.25 - curAlpha) / 0.235) * 0.35 : 0;
        const timeBlend =
          hasWallClock && this.maxDurationMs > 0
            ? Math.min(1, Math.max(0, (this.elapsedMs / this.maxDurationMs - 0.65) / 0.35)) * 0.45
            : 0;
        const blend = Math.max(alphaBlend, timeBlend);
        for (let i = 0; i < this.simNodes.length; i++) {
          const sn = this.simNodes[i];
          sn.x += (sn.canonicalX - sn.x) * blend;
          sn.y += (sn.canonicalY - sn.y) * blend;
        }
      }

      if (curAlpha <= this.alphaMin) {
        this.running = false;
        if (this.mode === 'standard') {
          this.snapToExactCanonical();
        }
        break;
      }
    }

    // Enforce animation duration budget deterministically on deadline frame
    if (this.running && budgetExhausted && this.simulation) {
      if (this.mode === 'standard') {
        this.snapToExactCanonical();
      } else {
        const remainingCatchup = this.simNodes.length > CLUSTER_NODE_BUDGET ? 4 : 12;
        for (let r = 0; r < remainingCatchup && this.simulation.alpha() > this.alphaMin; r++) {
          this.simulation.tick(1);
          this.tickCount += 1;
        }
      }
      this.running = false;
    }

    // Update hull alpha smoothly proportional to transition progress (alpha or 200ms budget)
    const curAlpha = this.simulation ? this.simulation.alpha() : 0;
    const alphaProgress = Math.min(
      1,
      Math.max(0, (0.85 - curAlpha) / Math.max(0.001, 0.85 - this.alphaMin))
    );
    const timeProgress =
      hasWallClock && this.maxDurationMs > 0
        ? Math.min(1, Math.max(0, this.elapsedMs / this.maxDurationMs))
        : 0;
    const progress = this.running ? Math.max(alphaProgress, timeProgress) : 1;

    // Ease-out cubic for silky hull appearance/dissolution
    const eased = 1 - Math.pow(1 - progress, 3);
    this.hullAlpha =
      this.startHullAlpha + (this.targetHullAlpha - this.startHullAlpha) * eased;

    if (!this.running) {
      this.simulation = null;
      if (this.mode === 'standard') {
        this.hullAlpha = 0;
        this.sortedBuckets = [];
        this.clusters = [];
      } else {
        this.hullAlpha = 1;
      }
    }

    this.syncLiveRenderGeometry(!this.running && this.mode === 'clustered');
    this.syncStateRef();

    return this.getSnapshot();
  }

  private snapToExactCanonical(): void {
    for (let i = 0; i < this.simNodes.length; i++) {
      const sn = this.simNodes[i];
      sn.x = sn.canonicalX;
      sn.y = sn.canonicalY;
      sn.vx = 0;
      sn.vy = 0;
    }
  }

  private syncLiveRenderGeometry(forceHullUpdate: boolean): void {
    // 1. Copy finite coordinates from simNodes into cloned liveNodes in-place
    for (let i = 0; i < this.liveNodes.length; i++) {
      const ln = this.liveNodes[i];
      const sn = this.simById.get(ln.id);
      if (!sn) continue;
      if (Number.isFinite(sn.x)) ln.x = sn.x;
      if (Number.isFinite(sn.y)) ln.y = sn.y;
    }

    // 2. Rebind bundled edge endpoints every single frame so links stay glued to nodes
    for (let i = 0; i < this.liveEdges.length; i++) {
      const edge = this.liveEdges[i];
      const s = this.liveById.get(edge.source);
      const t = this.liveById.get(edge.target);
      if (s && t) {
        edge.sourceX = s.x;
        edge.sourceY = s.y;
        edge.targetX = t.x;
        edge.targetY = t.y;
      }
    }

    // 3. Recompute convex hulls on throttled cadence (every 3rd or 5th frame + final frame)
    if (
      this.sortedBuckets.length > 0 &&
      (forceHullUpdate || this.tickCount % this.hullCadence === 0) &&
      (this.mode === 'clustered' || this.hullAlpha > 0.01)
    ) {
      this.clusters = computeEnvelopesFromPositions(
        this.sortedBuckets,
        this.dimension,
        this.liveById,
        this.paletteByKey,
        this.targetCentroidByKey
      );
    }
  }

  public cancel(): void {
    this.stopAnimationLoop();
    if (this.simulation) {
      this.simulation.stop();
      this.simulation = null;
    }
    this.running = false;
    this.syncStateRef();
  }

  public reset(): void {
    this.cancel();
    this.simNodes = [];
    this.simById.clear();
    this.sourceNodes = [];
    this.sourceEdges = [];
    this.layoutOptions = undefined;
    this.sortedBuckets = [];
    this.targetCentroidByKey.clear();
    this.paletteByKey.clear();
    this.liveNodes = [];
    this.liveEdges = [];
    this.liveById.clear();
    this.nodeClusterMap = new Map();
    this.clusters = [];
    this.hullAlpha = 0;
    this.startHullAlpha = 0;
    this.targetHullAlpha = 0;
    this.elapsedMs = 0;
    this.tickCount = 0;
    this.mode = 'standard';
    this.syncStateRef();
  }

  public isRunning(): boolean {
    return this.running;
  }

  public getSnapshot(): ClusterTransitionSnapshot {
    return {
      mode: this.mode,
      dimension: this.dimension,
      positionedNodes: this.liveNodes,
      bundledEdges: this.liveEdges,
      clusters: this.clusters,
      nodeClusterMap: this.nodeClusterMap,
      forceParams: {
        clusterGravity: this.clusterGravity,
        nodeSpacing: this.nodeSpacing,
        forceMult: this.forceMult,
        maxDurationMs: this.maxDurationMs
      },
      hullAlpha: this.hullAlpha,
      alpha: this.simulation ? this.simulation.alpha() : 0,
      elapsedMs: this.elapsedMs,
      durationBudgetMs: this.maxDurationMs,
      running: this.running,
      tickCount: this.tickCount
    };
  }
}

export function createClusterTransitionController(
  driver?: AnimationFrameDriver
): ClusterTransitionController {
  return new ClusterTransitionController(driver);
}

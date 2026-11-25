/**
 * Deterministic Spatial Projection for Closed v1.0.0 SQLite Knowledge Graph
 * Produces PositionedVisualNode[] & BundledVisualEdge[] compatible with
 * ClusterTransitionController, 60fps Canvas rendering, and Edge Hit-Testing.
 */

import type { KgStructuralInsights } from '../../shared/kgTypes';
import type { AdaptedCanvasGraph } from '../services/kgApi';
import type {
  BundledVisualEdge,
  DensityMode,
  LayoutPhysicsOptions,
  LoDTier,
  PositionedVisualNode
} from './graphSpatialEngine';

export type NodeSizeMetric = 'degree' | 'betweenness';

export interface GhostGapArc {
  id: string;
  anchorAId: string;
  anchorBId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  question: string;
  communityA: string;
  communityB: string;
}

export interface ProjectedKgCanvas {
  positionedNodes: PositionedVisualNode[];
  bundledEdges: BundledVisualEdge[];
  ghostGaps: GhostGapArc[];
}

const PART_ANGLE_INDEX: Record<string, number> = {
  Orientation: 0,
  'Part I': 1,
  'Part II': 2,
  'Part III': 3,
  'Part IV': 4,
  'Part V': 5,
  'Part VI': 6,
  'Part VII': 7,
  'Cross-Part': 8,
  'Wiki Vault': 9
};

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function computeNodeRadius(
  baseRadius: number,
  degree: number,
  betweenness: number,
  metric: NodeSizeMetric
): number {
  if (metric === 'betweenness') {
    const boost = Math.min(20, Math.sqrt(Math.max(0, betweenness) * 180) * 3.8);
    return Math.max(5, Math.min(30, baseRadius * 0.8 + boost));
  }
  const boost = Math.min(16, Math.sqrt(Math.max(0, degree)) * 1.9);
  return Math.max(5, Math.min(28, baseRadius * 0.78 + boost));
}

export function projectKgCanvasGraph(params: {
  adapted: AdaptedCanvasGraph;
  densityMode: DensityMode;
  lodTier: LoDTier;
  searchQuery: string;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  nodeSizeMetric: NodeSizeMetric;
  showGhostGaps: boolean;
  insights: KgStructuralInsights | null;
  layoutOptions: LayoutPhysicsOptions;
}): ProjectedKgCanvas {
  const {
    adapted,
    densityMode,
    lodTier,
    searchQuery,
    nodeSizeMetric,
    showGhostGaps,
    insights,
    layoutOptions
  } = params;

  const qLower = searchQuery.trim().toLowerCase();
  const forceMult = Math.max(0.5, Math.min(2.2, layoutOptions.forceStrength || 1));
  const linkMult = Math.max(0.5, Math.min(2.2, layoutOptions.linkDistance || 1));

  // Filter visible subset cleanly by Density Mode while always keeping search matches
  const visibleNodes = adapted.nodes.filter((n) => {
    const kgType = String(n.metadata?.kgNodeType || n.type || 'concept');
    const isSuper = Boolean(n.metadata?.isCommunitySuperNode);
    const matchesSearch =
      qLower.length > 0 &&
      (n.title.toLowerCase().includes(qLower) ||
        n.description.toLowerCase().includes(qLower) ||
        String(n.metadata?.part || '').toLowerCase().includes(qLower) ||
        String(n.metadata?.tradition || '').toLowerCase().includes(qLower));

    if (matchesSearch || isSuper) return true;

    if (densityMode === 'architecture') {
      return (
        kgType === 'source' ||
        kgType === 'tradition' ||
        kgType === 'thinker' ||
        kgType === 'concept' ||
        kgType === 'aporia' ||
        kgType === 'distinction'
      );
    }

    if (densityMode === 'smart') {
      if (
        kgType === 'source' ||
        kgType === 'tradition' ||
        kgType === 'thinker' ||
        kgType === 'concept' ||
        kgType === 'aporia' ||
        kgType === 'distinction' ||
        kgType === 'text'
      ) {
        return true;
      }
      const deg = Number(n.metadata?.degree || 0);
      if (lodTier >= 2) return true;
      return deg >= 2;
    }

    // 'full' shows all adapted nodes (already bounded to <= 1,500 via super-node aggregation)
    return true;
  });

  // Deterministic radial sector + Vogel spiral placement
  const partCounters = new Map<string, number>();
  const positionedNodes: PositionedVisualNode[] = [];
  const posById = new Map<string, PositionedVisualNode>();

  visibleNodes.forEach((n, globalIdx) => {
    const kgType = String(n.metadata?.kgNodeType || n.type || 'concept');
    const part = String(n.metadata?.part || 'Cross-Part');
    const sectorIdx = PART_ANGLE_INDEX[part] ?? 8;
    const localIdx = partCounters.get(part) || 0;
    partCounters.set(part, localIdx + 1);

    let x = 0;
    let y = 0;

    if (kgType === 'source' && n.metadata?.kgLayer !== 'wiki_vault') {
      x = 0;
      y = 0;
    } else if (kgType === 'tradition' || kgType === 'aporia' || kgType === 'distinction') {
      const angle = (globalIdx * GOLDEN_ANGLE) % (Math.PI * 2);
      const r = (155 + Math.sqrt(localIdx + 1) * 52) * linkMult * forceMult;
      x = Math.cos(angle) * r;
      y = Math.sin(angle) * r;
    } else if (kgType === 'thinker') {
      const sectorAngle = ((sectorIdx / 9) * Math.PI * 2) - Math.PI / 2;
      const spread = ((localIdx % 9) - 4) * 0.085;
      const tierRing = Math.floor(localIdx / 9);
      const r = (340 + tierRing * 95 + (localIdx % 3) * 28) * linkMult * forceMult;
      x = Math.cos(sectorAngle + spread) * r;
      y = Math.sin(sectorAngle + spread) * r;
    } else if (n.metadata?.kgLayer === 'wiki_vault') {
      // Place Wiki Vault cleanly on an outer halo so core Journal314 remains uncluttered
      const angle = (localIdx * GOLDEN_ANGLE) % (Math.PI * 2);
      const r = (760 + Math.sqrt(localIdx + 1) * 44) * linkMult * forceMult;
      x = Math.cos(angle) * r;
      y = Math.sin(angle) * r;
    } else {
      const sectorAngle = ((sectorIdx / 10) * Math.PI * 2) - Math.PI / 2;
      const spiralAngle = sectorAngle + ((localIdx % 15) - 7) * 0.07 + (localIdx * 0.013);
      const r = (480 + Math.sqrt(localIdx + 1) * 58) * linkMult * forceMult;
      x = Math.cos(spiralAngle) * r;
      y = Math.sin(spiralAngle) * r;
    }

    const degree = Number(n.metadata?.degree || n.connectedNodeIds.length || 0);
    const betweenness = Number(n.metadata?.betweenness || 0);
    const radius = computeNodeRadius(n.radius || 10, degree, betweenness, nodeSizeMetric);

    const isMatch =
      qLower.length > 0 &&
      (n.title.toLowerCase().includes(qLower) ||
        n.description.toLowerCase().includes(qLower) ||
        part.toLowerCase().includes(qLower) ||
        String(n.metadata?.tradition || '').toLowerCase().includes(qLower));

    const priorityScore =
      (isMatch ? 9500 : 0) +
      (kgType === 'source'
        ? 5000
        : kgType === 'thinker'
        ? 3600
        : kgType === 'tradition' || kgType === 'aporia'
        ? 3200
        : kgType === 'concept'
        ? 2400
        : 1000) +
      degree * 25 +
      betweenness * 2000;

    const pNode: PositionedVisualNode = {
      id: n.id,
      title: n.title,
      description: n.description,
      systemStage: n.systemStage,
      thematicGroup: n.thematicGroup,
      citations: n.citations,
      metadata: Object.entries(n.metadata || {}).map(([label, value]) => ({
        label,
        value,
        category: 'epistemic' as const
      })),
      connectedNodeIds: n.connectedNodeIds,
      level: n.level ?? 2,
      type: n.type,
      radius,
      color: n.color,
      glowColor: n.glowColor,
      x,
      y,
      isMatch,
      nodeKind: n.nodeKind,
      processingMode: n.processingMode,
      confidenceStatus: n.confidenceStatus,
      sourceSpans: n.sourceSpans,
      sourceFile: n.sourceFile,
      warrant: n.warrant,
      epistemicStatus: n.epistemicStatus,
      isIngested: true,
      documentId: n.documentId,
      isClusterHub: Boolean(n.metadata?.isCommunitySuperNode),
      childCount: Number(n.metadata?.memberCount || 0),
      isFolded: Boolean(n.metadata?.isCommunitySuperNode),
      hiddenCount: Number(n.metadata?.memberCount || 0),
      degree,
      priorityScore
    };

    positionedNodes.push(pNode);
    posById.set(pNode.id, pNode);
  });

  // Preserve exact edge IDs for 1-click Edge Evidence Inspection
  const bundledEdges: BundledVisualEdge[] = [];
  for (const e of adapted.edges) {
    const src = posById.get(e.source);
    const tgt = posById.get(e.target);
    if (!src || !tgt) continue;
    bundledEdges.push({
      id: e.id,
      source: src.id,
      target: tgt.id,
      sourceX: src.x,
      sourceY: src.y,
      targetX: tgt.x,
      targetY: tgt.y,
      relationType: e.relationType,
      edgeCategory: e.edgeCategory,
      bundleCount: Math.max(1, Math.round(e.weight || 1)),
      isMetaEdge: false,
      isHighlighted: Boolean(
        params.selectedNodeId &&
          (src.id === params.selectedNodeId || tgt.id === params.selectedNodeId)
      )
    });
  }

  // Optional Ghost Structural Holes arcs (only when toggled on)
  const ghostGaps: GhostGapArc[] = [];
  if (showGhostGaps && insights) {
    for (const hole of insights.structural_holes) {
      const a = posById.get(hole.anchor_a_id);
      const b = posById.get(hole.anchor_b_id);
      if (a && b) {
        ghostGaps.push({
          id: hole.id,
          anchorAId: hole.anchor_a_id,
          anchorBId: hole.anchor_b_id,
          fromX: a.x,
          fromY: a.y,
          toX: b.x,
          toY: b.y,
          question: hole.question,
          communityA: hole.community_a_label,
          communityB: hole.community_b_label
        });
      }
    }
  }

  return {
    positionedNodes,
    bundledEdges,
    ghostGaps
  };
}

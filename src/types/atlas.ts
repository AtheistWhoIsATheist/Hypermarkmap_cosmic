/**
 * JOURNAL314 Ω³ — Cosmic Force Atlas
 * Immutable Core Data Contract & Telemetry Types.
 */

export type SemanticOperatorSymbol = 'Ø' | '⛨' | '☍' | '△' | '◦';

export type EpistemicStratum = 'vault' | 'second-brain' | 'concept';

export type AtlasLoDMode = 'smart' | 'architecture' | 'full';

export type AtlasDataMode = 'live' | 'seed' | 'local';

export type Engine3DStatus = 'idle' | 'loading' | 'ready' | 'failed';

/**
 * Load-bearing graph node contract preserved verbatim for API compatibility
 * with `/api/philovoid/graph` and standalone offline seed corpora.
 */
export interface GraphNode {
  id: string;
  label: string;
  kind: 'document' | 'concept';
  source: string;
  category: string;
  size: number;
  degree: number;
  depth?: number;
  parentId?: string;
  breadcrumb?: string[];
  operator?: SemanticOperatorSymbol;
  content?: string;
  summary?: string;
  /** Live 3D force-simulation coordinates populated by d3-force-3d / 3d-force-graph */
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  fx?: number;
  fy?: number;
  fz?: number;
}

export interface GraphLink {
  source: string | GraphNode;
  target: string | GraphNode;
  weight: number;
  relation?: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface NormalizedLink {
  sourceId: string;
  targetId: string;
  weight: number;
  relation: string;
}

export interface RelationPreview {
  id: string;
  label: string;
  kind: 'document' | 'concept';
  relation: string;
  depth?: number;
  operator?: SemanticOperatorSymbol;
  source?: string;
}

export interface InspectorDocDetail {
  id: string;
  title: string;
  label: string;
  kind: 'document';
  source: string;
  category: string;
  depth: number;
  breadcrumb: string[];
  operator?: SemanticOperatorSymbol;
  content: string;
  summary?: string;
  incoming: RelationPreview[];
  outgoing: RelationPreview[];
}

export interface InspectorConceptDetail {
  id: string;
  label: string;
  kind: 'concept';
  source: string;
  category: string;
  depth: number;
  breadcrumb: string[];
  operator?: SemanticOperatorSymbol;
  summary?: string;
  content?: string;
  docs: Array<{
    id: string;
    label: string;
    source: string;
    category: string;
    depth?: number;
    excerpt?: string;
  }>;
  incoming: RelationPreview[];
  outgoing: RelationPreview[];
}

export type InspectorDetail = InspectorDocDetail | InspectorConceptDetail;

export interface AtlasGraphResponse {
  nodes: GraphNode[];
  links: GraphLink[];
  mode: AtlasDataMode;
  sourceLabel: string;
  totalCorpusNodes?: number;
  truncated?: boolean;
  truncatedFrom?: number;
  warning?: string;
}

export interface EnrichedTopologyStats {
  totalNodes: number;
  totalLinks: number;
  documentCount: number;
  conceptCount: number;
  orphanCount: number;
  maxDepth: number;
  maxDegree: number;
  rankById: Map<string, number>;
  incomingById: Map<string, RelationPreview[]>;
  outgoingById: Map<string, RelationPreview[]>;
  neighborsById: Map<string, Set<string>>;
  nodeById: Map<string, GraphNode>;
}

/**
 * Closed Epistemic Knowledge Graph Schema Contracts (v1.0.0)
 * Enforces the 12-node / 16-edge closed taxonomy, span-anchored evidence,
 * comparative reification guard, and strict Layer A / Layer B separation.
 */

export const KG_SCHEMA_VERSION = '1.0.0' as const;

export const KG_NODE_TYPES = [
  'thinker',
  'text',
  'edition',
  'source',
  'quote',
  'concept',
  'term',
  'position',
  'argument',
  'aporia',
  'tradition',
  'distinction'
] as const;

export type KgNodeType = (typeof KG_NODE_TYPES)[number];

export const KG_NODE_PREFIX: Record<KgNodeType, string> = {
  thinker: 'thn',
  text: 'txt',
  edition: 'edn',
  source: 'src',
  quote: 'qte',
  concept: 'cpt',
  term: 'trm',
  position: 'pos',
  argument: 'arg',
  aporia: 'apo',
  tradition: 'trd',
  distinction: 'dst'
};

export const KG_EDGE_TYPES = [
  // Attribution and location
  'APPEARS_IN',
  'ATTRIBUTED_TO',
  'EXPRESSES',
  'DEFINES',
  // Historical
  'INFLUENCED_BY',
  'ANTICIPATES',
  'TRANSLATED_BY',
  'DEVELOPS',
  // Argumentative
  'CRITIQUES',
  'INVERTS',
  'SUPPORTS',
  'CONTRADICTS',
  'UNDERMINES',
  // Comparative (interpretive by construction; editorial + scope_note required)
  'RESONATES_WITH',
  'INCOMMENSURABLE_WITH',
  'RECASTS'
] as const;

export type KgEdgeType = (typeof KG_EDGE_TYPES)[number];

export const KG_EDGE_STATUSES = ['textual', 'inferential', 'editorial', 'disputed'] as const;
export type KgEdgeStatus = (typeof KG_EDGE_STATUSES)[number];

export const COMPARATIVE_EDGE_TYPES: ReadonlySet<KgEdgeType> = new Set<KgEdgeType>([
  'RESONATES_WITH',
  'INCOMMENSURABLE_WITH',
  'RECASTS',
  'ANTICIPATES'
]);

export type KgLayerTag = 'core_journal314' | 'wiki_vault';

export interface KgSpanEvidence {
  source_id: string;
  start: number;
  end: number;
  quote_id: string | null;
  verified: boolean;
  excerpted_fragment?: boolean;
  truncated_in_export?: boolean;
  heading_path?: string[];
}

export interface KgExtractorProvenance {
  model: string;
  version: string;
  prompt_sha: string;
}

export interface KgSourceRecord {
  id: string;
  filename: string;
  media_type: string;
  sha256: string;
  byte_length: number;
  storage_path: string;
  ingested_at: string;
  status: 'compiled' | 'excerpted' | 'duplicate' | 'refused';
  schema_version: string;
}

export interface KgNodeRecord {
  id: string;
  source_id: string;
  type: KgNodeType;
  label: string;
  subtitle: string | null;
  layer: KgLayerTag;
  part_label: string | null;
  tradition_label: string | null;
  thematic_cross_cut: string | null;
  chamber_label: string | null;
  community_id: number | null;
  degree: number;
  betweenness: number;
  clustering: number;
  char_start: number;
  char_end: number;
  heading_path: string[];
  metadata: Record<string, unknown>;
  schema_version: string;
}

export interface KgQuoteRecord {
  id: string;
  source_id: string;
  node_id: string | null;
  start: number;
  end: number;
  text: string;
  heading_path: string[];
  verified: boolean;
  excerpted_fragment: boolean;
  truncated_in_export: boolean;
  layer: KgLayerTag;
  schema_version: string;
}

export interface KgEdgeRecord {
  id: string;
  source_id: string;
  type: KgEdgeType;
  from: string;
  to: string;
  status: KgEdgeStatus;
  evidence: KgSpanEvidence[];
  warrant: string | null;
  scope_note: string | null;
  confidence: number;
  layer: KgLayerTag;
  extractor: KgExtractorProvenance;
  schema: string;
  created_at: string;
  supersedes: string | null;
}

export interface KgDiscourseEdgeRecord {
  id: string;
  source_id: string;
  from: string;
  to: string;
  window_size: number;
  weight: number;
  label: 'Co-occurrence (not assertion)';
  layer: KgLayerTag;
  sample_spans: Array<{ start: number; end: number }>;
  schema: string;
}

export interface KgBrokerRecord {
  node_id: string;
  label: string;
  type: KgNodeType;
  community_id: number;
  betweenness: number;
  degree: number;
  bridged_communities: number[];
  bridge_paths: Array<{
    from_id: string;
    from_label: string;
    via_id: string;
    via_label: string;
    to_id: string;
    to_label: string;
  }>;
}

export interface KgCommunityRecord {
  community_id: number;
  label: string;
  size: number;
  top_nodes: Array<{ id: string; label: string; type: KgNodeType; degree: number }>;
  dominant_part: string | null;
  dominant_tradition: string | null;
}

export interface KgStructuralHoleRecord {
  id: string;
  community_a: number;
  community_a_label: string;
  community_b: number;
  community_b_label: string;
  anchor_a_id: string;
  anchor_a_label: string;
  anchor_b_id: string;
  anchor_b_label: string;
  existing_bridges: number;
  gap_score: number;
  question: string;
  test_query: string;
  is_question_not_claim: true;
}

export interface KgCoverageBiasReport {
  sources_compiled: number;
  sources_total: number;
  top_concepts: Array<{ id: string; label: string; degree: number; share_pct: number }>;
  top3_concentration_pct: number;
  over_attention_warning: boolean;
  tradition_distribution: Array<{ tradition: string; count: number }>;
  part_distribution: Array<{ part: string; count: number }>;
}

export interface KgStructuralInsights {
  resolution: number;
  modularity_score: number;
  brokers: KgBrokerRecord[];
  communities: KgCommunityRecord[];
  structural_holes: KgStructuralHoleRecord[];
  coverage_bias: KgCoverageBiasReport;
}

export interface KgDuplicateSubtreeEntry {
  section_title: string;
  canonical_section: string;
  merged_occurrences: number;
  first_char_start: number;
}

export interface KgAuditReport {
  schema_version: string;
  sources: KgSourceRecord[];
  sources_compiled: number;
  sources_total: number;
  nodes_total: number;
  nodes_core: number;
  nodes_wiki_vault: number;
  nodes_by_type: Record<string, number>;
  voices_indexed: number;
  quotes_total: number;
  quotes_verified: number;
  quotes_unverified: number;
  quotes_excerpted: number;
  layer_a_edges_total: number;
  layer_a_edges_by_status: Record<KgEdgeStatus, number>;
  layer_a_edges_by_type: Record<string, number>;
  layer_b_edges_total: number;
  rejected_edges_count: number;
  duplicate_occurrences_merged: number;
  duplicate_subtrees: KgDuplicateSubtreeEntry[];
  coverage_bias: KgCoverageBiasReport;
  last_run_at: string | null;
}

export interface KgSpanContextResponse {
  source_id: string;
  filename: string;
  start: number;
  end: number;
  verified: boolean;
  exact_text: string;
  context_before: string;
  context_after: string;
  context_start: number;
  context_end: number;
  excerpted_fragment: boolean;
  truncated_in_export: boolean;
  heading_path: string[];
}

export interface KgSearchSpanHit {
  quote_id: string | null;
  node_id: string | null;
  source_id: string;
  filename: string;
  start: number;
  end: number;
  text: string;
  heading_path: string[];
  context_before: string;
  context_after: string;
  verified: boolean;
  excerpted_fragment: boolean;
  layer: KgLayerTag;
}

export interface KgGraphPayload {
  schema_version: string;
  sources: KgSourceRecord[];
  nodes: KgNodeRecord[];
  edges: KgEdgeRecord[];
  discourse_edges: KgDiscourseEdgeRecord[];
  quotes: KgQuoteRecord[];
  insights: KgStructuralInsights;
  counts: {
    total_nodes_in_store: number;
    core_nodes_in_store: number;
    wiki_vault_nodes_in_store: number;
    returned_nodes: number;
    returned_layer_a_edges: number;
    returned_layer_b_edges: number;
    verified_quotes: number;
    voices_count: number;
    duplicate_occurrences_merged: number;
  };
}

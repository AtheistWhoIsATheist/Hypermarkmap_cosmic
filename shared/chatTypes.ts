/**
 * Shared Type Contracts for JOURNAL314 Ω — Nihiltheistic Philosophical Companion
 * Strictly erasable TypeScript (Node 22 native TS & Vite/Bun compatible).
 */

import type {
  ChatGovernanceReport,
  ProcessingIntensity,
  SteeringCommand,
} from './philovoidTypes.ts';

export type ScholarlyRoleId = 'synthesis' | 'critic' | 'cartographer';

export type ModelTierId = 'fast' | 'general' | 'pro' | 'deep';

export type WorkspaceGraphMode = 'sqlite' | 'markdown' | 'demo';

export type ChatThinkingLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ContextChunk {
  sourceType:
    | 'selected_node'
    | 'one_hop_neighbor'
    | 'sqlite_search'
    | 'client_index_search'
    | 'verified_quote'
    | 'counter_witness'
    | 'workspace_telemetry'
    | string;
  nodeId?: string;
  label: string;
  relation?: string;
  excerpt: string;
  verifiedQuote?: boolean;
  isCounterEvidence?: boolean;
  isAiDerived?: boolean;
  tokenWeight: number;
}

export interface ChatNeighborSummary {
  id: string;
  label: string;
  relation: string;
  direction: 'incoming' | 'outgoing';
  kind?: string;
}

export interface SelectedNodeContextPayload {
  id: string;
  label: string;
  kind?: string;
  source?: string;
  depth?: number;
  degree?: number;
  stratum?: string;
  operator?: string;
  breadcrumb: string[];
  corpusText: string;
  verifiedQuotes?: string[];
  neighbors: ChatNeighborSummary[];
}

export interface ClientNodeIndexEntry {
  id: string;
  label: string;
  kind?: string;
  depth?: number;
  degree?: number;
  snippet?: string;
}

export interface ActiveWorkspaceFilters {
  mode: WorkspaceGraphMode;
  includeWikiVault: boolean;
  includeLayerB?: boolean;
  showIsolatedNodes?: boolean;
  depthFilter?: number | null;
  searchQuery?: string;
  visibleNodeCount: number;
  totalNodeCount: number;
  coreBackboneCount?: number;
  verifiedQuoteCount?: number;
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
  focusedNodeId?: string;
  focusedNodeLabel?: string;
}

export interface ChatRequestEnvelope {
  messages: ChatTurnInput[];
  selectedNodeContext?: SelectedNodeContextPayload | null;
  includeSelectedNode?: boolean;
  activeMode?: WorkspaceGraphMode;
  includeWikiVault?: boolean;
  activeFilters?: ActiveWorkspaceFilters;
  clientNodeIndex?: ClientNodeIndexEntry[];
  roleMode?: ScholarlyRoleId;
  modelTier?: ModelTierId | 'balanced';
  processingIntensity?: ProcessingIntensity;
  steeringCommand?: SteeringCommand | null;
  stream?: boolean;
}

export interface ContextProviderAdapter {
  readonly id: string;
  readonly priority: number;
  collect(input: ChatRequestEnvelope): Promise<ContextChunk[]> | ContextChunk[];
}

export interface ScholarlyRoleSpec {
  id: ScholarlyRoleId;
  label: string;
  shortBadge: string;
  epistemicMandate: string;
  systemDirective: string;
}

export interface ModelCandidateSpec {
  model: string;
  supportsThinkingLevel: boolean;
  thinkingLevel?: ChatThinkingLevel;
}

export interface ModelTierSpec {
  id: ModelTierId;
  label: string;
  shortDescription: string;
  envOverrideKey: string;
  candidates: readonly ModelCandidateSpec[];
}

export interface VerifiedCitation {
  id: string;
  label: string;
  kind?: string;
  verified: boolean;
}

export interface QuoteAuditSummary {
  totalQuotedSpans: number;
  verifiedQuotedSpans: number;
  unverifiedCount: number;
}

export type GroundingMode =
  | 'selected_node_and_corpus'
  | 'selected_node_only'
  | 'corpus_search'
  | 'client_index'
  | 'backbone_fallback';

export interface ChatRetrievalEvent {
  retrievedCount: number;
  quoteCount: number;
  counterEvidenceCount?: number;
  groundingMode: GroundingMode;
  activeNodeLabel: string | null;
  masterPromptHash?: string;
  processingIntensity?: ProcessingIntensity;
  primaryMethod?: string;
}

export interface ChatDeltaEvent {
  text: string;
}

export interface ChatVerifiedPayload {
  ok: true;
  reply: string;
  citedNodes: VerifiedCitation[];
  quoteAudit: QuoteAuditSummary;
  retrievedCount: number;
  quoteCount: number;
  modelUsed: string;
  roleMode: ScholarlyRoleId;
  modelTier: ModelTierId;
  groundingMode: GroundingMode;
  fallbackNotice: string | null;
  governanceReport?: ChatGovernanceReport;
}

export interface ChatErrorPayload {
  ok: false;
  error: string;
  code?: string;
  setupHint?: string;
}

export interface PersistedChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  focusedNodeId?: string;
  focusedNodeLabel?: string;
  citedNodes?: VerifiedCitation[];
  quoteAudit?: QuoteAuditSummary;
  retrievedCount?: number;
  quoteCount?: number;
  modelUsed?: string;
  roleMode?: ScholarlyRoleId;
  modelTier?: ModelTierId;
  groundingMode?: GroundingMode;
  fallbackNotice?: string | null;
  governanceReport?: ChatGovernanceReport;
  stopped?: boolean;
}

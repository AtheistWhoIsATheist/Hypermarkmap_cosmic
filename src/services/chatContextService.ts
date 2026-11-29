/**
 * Client Graph-Context Serializer, Adaptive Inquiry Engine, Safe AST Message Renderer,
 * Local Persistence, and Scholarly Markdown Exporter (src/services/chatContextService.ts)
 *
 * Security Invariant: Zero raw HTML injection. All message parsing produces typed
 * React-renderable AST nodes so `<script>` / `<img onerror=...>` stay strictly inert text.
 */

import type { BundledVisualEdge, PositionedVisualNode } from '../utils/graphSpatialEngine';
import type { EpistemicTopologyNode } from '../components/GroundedEpistemicTopologyData';
import type { KgNodeRecord, KgQuoteRecord } from '../../shared/kgTypes';
import type {
  ActiveWorkspaceFilters,
  ChatNeighborSummary,
  ChatTurnInput,
  ClientNodeIndexEntry,
  ModelTierId,
  PersistedChatMessage,
  ScholarlyRoleId,
  SelectedNodeContextPayload,
  VerifiedCitation,
  WorkspaceGraphMode,
} from '../../shared/chatTypes';

export const CLIENT_MAX_CORPUS_CHARS = 6_000;
export const CLIENT_MAX_NEIGHBORS = 16;
export const CLIENT_MAX_HISTORY_TURNS = 12;
export const CLIENT_MAX_HISTORY_CHARS = 24_000;
export const CHAT_STORAGE_KEY = 'hypermarkmap.philosopherChat.v1';
export const MAX_PERSISTED_MESSAGES = 40;

const CITATION_TOKEN_RE = /\[\[node:([^|\]]+)\|([^\]]+)\]\]/g;

export interface QuickInquiryChip {
  id: string;
  label: string;
  prompt: string;
}

export interface SerializeGraphContextInput {
  selectedNode: EpistemicTopologyNode | PositionedVisualNode | null;
  selectedKgNode?: KgNodeRecord | null;
  graphNodes: PositionedVisualNode[];
  graphEdges: BundledVisualEdge[];
  allKgQuotes?: KgQuoteRecord[];
  activeMode: WorkspaceGraphMode;
  includeWikiVault: boolean;
  includeLayerB: boolean;
  showIsolatedNodes: boolean;
  activeCollapseDepth: number | null;
  searchQuery: string;
  totalNodeCount: number;
  coreBackboneCount?: number;
  verifiedQuoteCount?: number;
}

export interface SerializedWorkspaceContext {
  selectedNodeContext: SelectedNodeContextPayload | null;
  activeFilters: ActiveWorkspaceFilters;
  clientNodeIndex: ClientNodeIndexEntry[];
}

function truncateCorpusText(raw: string, limit = CLIENT_MAX_CORPUS_CHARS): string {
  const cleaned = raw.trim();
  if (cleaned.length <= limit) return cleaned;
  const marker = '\n[truncated]';
  return `${cleaned.slice(0, Math.max(0, limit - marker.length)).trimEnd()}${marker}`;
}

function buildBreadcrumb(
  node: PositionedVisualNode | undefined,
  kgNode: KgNodeRecord | null | undefined
): string[] {
  if (kgNode?.heading_path && kgNode.heading_path.length > 0) {
    return kgNode.heading_path.slice(0, 8);
  }
  const trail: string[] = [];
  let cur: PositionedVisualNode | undefined = node;
  const guard = new Set<string>();
  while (cur && !guard.has(cur.id) && trail.length < 10) {
    guard.add(cur.id);
    trail.unshift(cur.title || cur.id);
    cur = cur.parent;
  }
  return trail;
}

/**
 * Serializes live workspace state into a compact, grounded request envelope.
 * Preserves degree === 0 orphan nodes as first-class addressable entities.
 */
export function serializeGraphContext(input: SerializeGraphContextInput): SerializedWorkspaceContext {
  const nodeById = new Map<string, PositionedVisualNode>();
  for (const n of input.graphNodes) {
    nodeById.set(n.id, n);
  }

  let selectedNodeContext: SelectedNodeContextPayload | null = null;

  if (input.selectedNode) {
    const sel = input.selectedNode;
    const positioned = nodeById.get(sel.id);
    const kgNode = input.selectedKgNode && input.selectedKgNode.id === sel.id ? input.selectedKgNode : null;

    // Collect up to 16 1-hop incoming & outgoing neighbors with relation labels
    const neighborList: ChatNeighborSummary[] = [];
    const seenNeighborKey = new Set<string>();

    const pushNeighbor = (nb: ChatNeighborSummary) => {
      if (neighborList.length >= CLIENT_MAX_NEIGHBORS) return;
      const key = `${nb.direction}|${nb.id}|${nb.relation}`;
      if (seenNeighborKey.has(key) || nb.id === sel.id) return;
      seenNeighborKey.add(key);
      neighborList.push(nb);
    };

    for (const edge of input.graphEdges) {
      if (edge.source === sel.id) {
        const tgt = nodeById.get(edge.target);
        if (tgt) {
          pushNeighbor({
            id: tgt.id,
            label: tgt.title || tgt.id,
            relation: edge.relationType || 'RELATES_TO',
            direction: 'outgoing',
            kind: tgt.nodeKind || tgt.type,
          });
        }
      } else if (edge.target === sel.id) {
        const src = nodeById.get(edge.source);
        if (src) {
          pushNeighbor({
            id: src.id,
            label: src.title || src.id,
            relation: edge.relationType || 'RELATES_TO',
            direction: 'incoming',
            kind: src.nodeKind || src.type,
          });
        }
      }
    }

    // Also include parent/child hierarchy links if not already covered by graphEdges
    if (positioned?.parent) {
      pushNeighbor({
        id: positioned.parent.id,
        label: positioned.parent.title || positioned.parent.id,
        relation: 'CONTAINS',
        direction: 'incoming',
        kind: positioned.parent.nodeKind || positioned.parent.type,
      });
    }
    for (const candidate of input.graphNodes) {
      if (candidate.parent?.id === sel.id) {
        pushNeighbor({
          id: candidate.id,
          label: candidate.title || candidate.id,
          relation: 'CONTAINS',
          direction: 'outgoing',
          kind: candidate.nodeKind || candidate.type,
        });
      }
    }

    const verifiedQuotes: string[] = [];
    if (sel.quoteText) {
      verifiedQuotes.push(sel.quoteText.trim());
    }
    if (sel.citations) {
      for (const c of sel.citations) {
        if (c.quoteSnippet && !verifiedQuotes.includes(c.quoteSnippet.trim())) {
          verifiedQuotes.push(c.quoteSnippet.trim());
        }
      }
    }
    if (input.allKgQuotes && input.allKgQuotes.length > 0) {
      for (const q of input.allKgQuotes) {
        if (q.node_id === sel.id && q.verified && q.text && !verifiedQuotes.includes(q.text.trim())) {
          verifiedQuotes.push(q.text.trim());
          if (verifiedQuotes.length >= 6) break;
        }
      }
    }

    const corpusParts: string[] = [];
    if (kgNode?.subtitle) corpusParts.push(kgNode.subtitle);
    if (sel.description && sel.description !== sel.title) corpusParts.push(sel.description);
    if (sel.quoteText) corpusParts.push(`Verified passage: ${sel.quoteText}`);
    if (sel.citations?.length) {
      for (const cit of sel.citations.slice(0, 4)) {
        if (cit.quoteSnippet) corpusParts.push(`Citation (${cit.sourceTitle}): ${cit.quoteSnippet}`);
      }
    }

    const degree =
      kgNode?.degree ??
      positioned?.degree ??
      neighborList.length;

    selectedNodeContext = {
      id: sel.id,
      label: sel.title || kgNode?.label || sel.id,
      kind: kgNode?.type || sel.nodeKind || sel.type,
      source: sel.sourceFile || (input.activeMode === 'sqlite' ? 'Journal314 SQLite' : input.activeMode),
      depth: positioned?.level ?? sel.level,
      degree,
      stratum: kgNode?.chamber_label || sel.systemStage,
      operator: kgNode?.thematic_cross_cut || sel.thematicGroup,
      breadcrumb: buildBreadcrumb(positioned, kgNode),
      corpusText: truncateCorpusText(corpusParts.join('\n\n') || sel.title || ''),
      verifiedQuotes: verifiedQuotes.slice(0, 6),
      neighbors: neighborList,
    };
  }

  // Build compact client node index for markdown/demo mode (so retrieval & citations resolve 100% locally)
  const clientNodeIndex: ClientNodeIndexEntry[] =
    input.activeMode === 'sqlite'
      ? []
      : input.graphNodes.slice(0, 1200).map((n) => ({
          id: n.id,
          label: n.title || n.id,
          kind: n.nodeKind || n.type,
          depth: n.level,
          degree: n.degree ?? 0,
          snippet: (n.quoteText || n.description || '').slice(0, 220),
        }));

  const activeFilters: ActiveWorkspaceFilters = {
    mode: input.activeMode,
    includeWikiVault: input.includeWikiVault,
    includeLayerB: input.includeLayerB,
    showIsolatedNodes: input.showIsolatedNodes,
    depthFilter: input.activeCollapseDepth,
    searchQuery: input.searchQuery || undefined,
    visibleNodeCount: input.graphNodes.length,
    totalNodeCount: input.totalNodeCount,
    coreBackboneCount: input.coreBackboneCount,
    verifiedQuoteCount: input.verifiedQuoteCount,
  };

  return {
    selectedNodeContext,
    activeFilters,
    clientNodeIndex,
  };
}

/**
 * Enforces client-side dual history cap (<= 12 turns AND <= 24,000 chars) while preserving
 * per-turn focusedNodeId / focusedNodeLabel anchors.
 */
export function prepareHistoryForRequest(messages: PersistedChatMessage[]): ChatTurnInput[] {
  const recent = messages.slice(-CLIENT_MAX_HISTORY_TURNS);
  const out: ChatTurnInput[] = [];
  let remaining = CLIENT_MAX_HISTORY_CHARS;

  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const m = recent[i];
    const clean = (m.content || '').trim();
    if (!clean) continue;
    if (clean.length <= remaining) {
      out.unshift({
        role: m.role,
        content: clean,
        focusedNodeId: m.focusedNodeId,
        focusedNodeLabel: m.focusedNodeLabel,
      });
      remaining -= clean.length;
    } else if (out.length === 0) {
      out.unshift({
        role: m.role,
        content: clean.slice(0, remaining),
        focusedNodeId: m.focusedNodeId,
        focusedNodeLabel: m.focusedNodeLabel,
      });
      break;
    } else {
      break;
    }
  }

  return out;
}

/**
 * Generates 4 context-sensitive Quick Inquiry Chips adapting between Node-Focused Mode
 * and Macro Constellation Mode.
 */
export function generateQuickInquiryChips(
  selectedNode: SelectedNodeContextPayload | null
): QuickInquiryChip[] {
  if (selectedNode) {
    const shortLabel =
      selectedNode.label.length > 34
        ? `${selectedNode.label.slice(0, 33).trimEnd()}…`
        : selectedNode.label;
    return [
      {
        id: 'node-synthesis',
        label: `Synthesize tensions around ${shortLabel}`,
        prompt: `Synthesize the core dialectical tensions around "${selectedNode.label}" and explain how confronting groundlessness here advances Nihiltheism beyond passive undecidability.`,
      },
      {
        id: 'node-defeaters',
        label: 'Test epistemic defeaters in Journal314',
        prompt: `Identify the strongest epistemic defeaters and rival models challenging "${selectedNode.label}" across the 53-thinker Journal314 canon, and specify what conceptual revision withstands them.`,
      },
      {
        id: 'node-bridges',
        label: 'Map bridges & isolated aporias',
        prompt: `Map structural bridges from "${selectedNode.label}" to under-connected thinkers or isolated concepts in the corpus, and recommend specific next nodes to inspect.`,
      },
      {
        id: 'node-quotes',
        label: 'Ground in verified corpus quotes',
        prompt: `Ground "${selectedNode.label}" strictly in verified corpus passages from the injected context, distinguishing textual evidence from inferential synthesis.`,
      },
    ];
  }

  return [
    {
      id: 'macro-pivot',
      label: 'Synthesize the Nihiltheistic pivot',
      prompt: 'Synthesize how Nihiltheism transforms absolute groundlessness from despair into constructive phenomenological presence across the Journal314 backbone.',
    },
    {
      id: 'macro-apophatic',
      label: 'Compare apophatic & existential voices',
      prompt: 'Compare how apophatic mysticism (Eckhart, Nishitani, Nagarjuna) and existential nihilism (Nietzsche, Heidegger, Cioran, Kierkegaard) converge and collide in the corpus.',
    },
    {
      id: 'macro-defeaters',
      label: 'Surface sharpest epistemic defeaters',
      prompt: 'Identify the sharpest philosophical defeaters against Nihiltheism inside Journal314 and propose a rigorous reply that preserves intellectual honesty.',
    },
    {
      id: 'macro-gaps',
      label: 'Locate structural holes & isolated nodes',
      prompt: 'Survey the corpus topology for under-connected traditions, unresolved aporias, or isolated concepts that warrant deeper exploration on the Canvas.',
    },
  ];
}

// ============================================================================
// SAFE ZERO-HTML REACT AST PARSER
// ============================================================================

export type InlineAstToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string }
  | { type: 'citation'; nodeId: string; label: string; verified: boolean }
  | { type: 'unverified_tag'; value: string }
  | { type: 'unindexed_tag'; value: string };

export type MessageBlockAst =
  | { type: 'paragraph'; tokens: InlineAstToken[] }
  | { type: 'blockquote'; tokens: InlineAstToken[] }
  | { type: 'heading'; level: number; tokens: InlineAstToken[] }
  | { type: 'list_item'; ordered: boolean; marker: string; tokens: InlineAstToken[] };

function tokenizeInline(line: string, verifiedIdSet: Set<string>): InlineAstToken[] {
  const tokens: InlineAstToken[] = [];
  // Split first by citations, unverified quote tags, inline code, bold, italic
  const combinedRe =
    /(\[\[node:[^|\]]+\|[^\]]+\]\]|\[paraphrase\/unverified span\]|\[unindexed\]|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = combinedRe.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: line.slice(lastIndex, match.index) });
    }
    const raw = match[0];

    if (raw.startsWith('[[node:')) {
      CITATION_TOKEN_RE.lastIndex = 0;
      const cm = CITATION_TOKEN_RE.exec(raw);
      if (cm) {
        const nodeId = cm[1].trim();
        const label = cm[2].trim();
        tokens.push({
          type: 'citation',
          nodeId,
          label,
          verified: verifiedIdSet.size === 0 ? true : verifiedIdSet.has(nodeId),
        });
      } else {
        tokens.push({ type: 'text', value: raw });
      }
    } else if (raw === '[paraphrase/unverified span]') {
      tokens.push({ type: 'unverified_tag', value: 'paraphrase / unverified span' });
    } else if (raw === '[unindexed]') {
      tokens.push({ type: 'unindexed_tag', value: 'unindexed' });
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ type: 'italic', value: raw.slice(1, -1) });
    } else {
      tokens.push({ type: 'text', value: raw });
    }

    lastIndex = combinedRe.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'text', value: line.slice(lastIndex) });
  }

  return tokens;
}

/**
 * Pure, zero-HTML tokenizer converting Markdown & `[[node:id|label]]` citations into
 * typed React AST blocks. Raw HTML tags (`<script>`, `<img onerror=...>`) remain inert text.
 */
export function parseMessageSegments(
  text: string,
  verifiedCitations: VerifiedCitation[] = []
): MessageBlockAst[] {
  const verifiedIdSet = new Set(
    verifiedCitations.filter((c) => c.verified).map((c) => c.id)
  );
  const blocks: MessageBlockAst[] = [];
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        tokens: tokenizeInline(headingMatch[2], verifiedIdSet),
      });
      continue;
    }

    const bqMatch = trimmed.match(/^>\s*(.+)$/);
    if (bqMatch) {
      blocks.push({
        type: 'blockquote',
        tokens: tokenizeInline(bqMatch[1], verifiedIdSet),
      });
      continue;
    }

    const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      blocks.push({
        type: 'list_item',
        ordered: false,
        marker: '·',
        tokens: tokenizeInline(ulMatch[1], verifiedIdSet),
      });
      continue;
    }

    const olMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
    if (olMatch) {
      blocks.push({
        type: 'list_item',
        ordered: true,
        marker: olMatch[1],
        tokens: tokenizeInline(olMatch[2], verifiedIdSet),
      });
      continue;
    }

    blocks.push({
      type: 'paragraph',
      tokens: tokenizeInline(trimmed, verifiedIdSet),
    });
  }

  return blocks;
}

// ============================================================================
// SCHOLARLY MARKDOWN EXPORT & SAFE LOCALSTORAGE PERSISTENCE
// ============================================================================

export function formatThreadAsMarkdown(
  messages: PersistedChatMessage[],
  meta: { workspaceTitle?: string; exportedAt?: string } = {}
): string {
  const exportedAt = meta.exportedAt || new Date().toISOString();
  const lines: string[] = [
    `# ${meta.workspaceTitle || 'JOURNAL314 Ω — Philosophical Companion Dialogue'}`,
    '',
    `- Exported: ${exportedAt}`,
    `- Turns: ${messages.length}`,
    '',
    '---',
    '',
  ];

  for (const msg of messages) {
    const humanReadableContent = msg.content.replace(
      CITATION_TOKEN_RE,
      (_full, id: string, label: string) => `**${label.trim()}** (node:${id.trim()})`
    );

    if (msg.role === 'user') {
      const focusMeta = msg.focusedNodeLabel
        ? ` · Focused: ${msg.focusedNodeLabel}${msg.focusedNodeId ? ` (node:${msg.focusedNodeId})` : ''}`
        : '';
      lines.push(`## Researcher${focusMeta}`);
      lines.push('');
      lines.push(humanReadableContent);
      lines.push('');
    } else {
      const metaTags = [
        msg.roleMode ? `Role: ${msg.roleMode}` : null,
        msg.modelUsed ? `Model: ${msg.modelUsed}` : null,
        typeof msg.retrievedCount === 'number' ? `Nodes: ${msg.retrievedCount}` : null,
        typeof msg.quoteCount === 'number' ? `Verified Quotes: ${msg.quoteCount}` : null,
        msg.stopped ? 'Stopped' : null,
      ]
        .filter(Boolean)
        .join(' · ');
      lines.push(`### Companion${metaTags ? ` (${metaTags})` : ''}`);
      lines.push('');
      lines.push(humanReadableContent);
      lines.push('');
      if (msg.citedNodes && msg.citedNodes.length > 0) {
        lines.push(
          `> Referenced Corpus Nodes: ${msg.citedNodes
            .map((c) => `**${c.label}** (node:${c.id})`)
            .join(', ')}`
        );
        lines.push('');
      }
    }
  }

  return lines.join('\n').trim() + '\n';
}

export interface PersistedChatState {
  messages: PersistedChatMessage[];
  roleMode: ScholarlyRoleId;
  modelTier: ModelTierId;
}

export function loadPersistedChatState(): PersistedChatState {
  const defaults: PersistedChatState = {
    messages: [],
    roleMode: 'synthesis',
    modelTier: 'general',
  };
  if (typeof window === 'undefined' || !window.localStorage) return defaults;
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedChatState>;
    const messages = Array.isArray(parsed.messages)
      ? parsed.messages
          .filter(
            (m): m is PersistedChatMessage =>
              Boolean(m) &&
              typeof m.id === 'string' &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string'
          )
          .slice(-MAX_PERSISTED_MESSAGES)
      : [];
    const roleMode: ScholarlyRoleId =
      parsed.roleMode === 'critic' || parsed.roleMode === 'cartographer' ? parsed.roleMode : 'synthesis';
    const modelTier: ModelTierId =
      parsed.modelTier === 'fast' || parsed.modelTier === 'pro' || parsed.modelTier === 'deep'
        ? parsed.modelTier
        : 'general';
    return { messages, roleMode, modelTier };
  } catch {
    return defaults;
  }
}

export function savePersistedChatState(state: PersistedChatState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const payload: PersistedChatState = {
      messages: state.messages.slice(-MAX_PERSISTED_MESSAGES),
      roleMode: state.roleMode,
      modelTier: state.modelTier,
    };
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or restricted iframe errors silently
  }
}

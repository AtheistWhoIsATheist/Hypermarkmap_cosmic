/**
 * Server-Side Gemini Philosophical Companion Service (server/geminiChatService.ts)
 *
 * Strictly Node 22 native TypeScript & Bun compatible (zero enums, zero constructor
 * parameter properties, explicit .ts imports).
 *
 * Features:
 *  - Mode-aware 3-tier ContextProviderAdapter cascade (Selected Node + 1-Hop ->
 *    Stopword-cleaned SQLite / Client Index retrieval -> Top-6 Backbone Fallback)
 *  - 3 Scholarly Role Directives (Synthesizer, Dialectical Critic, Corpus Cartographer)
 *  - 4-Tier Capability-Gated @google/genai Model Fallback Ladder (default: gemini-4-hydrogen)
 *    stepping down cleanly on HTTP 400 / 403 / 404 / 429 with fallbackNotice telemetry
 *  - Ranked Deterministic Citation & Hallucination Verification Middleware
 *  - Mechanical Verbatim Quote-Span Auditor (>= 25 chars)
 *  - SSE streaming (`retrieval` -> `delta` -> `verified` -> `done`/`error`) + JSON fallback
 */

import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { getDb } from './db.ts';
import { InputError } from './errors.ts';
import {
  assembleRuntimeInstructions,
  fenceUntrustedEvidence,
} from './masterPromptLoader.ts';
import {
  auditInferenceFirewall,
  classifyPhilosophicalTask,
  ensurePhilovoidGovernanceSeeded,
  evaluateCompletionGates,
  findRelevantCounterWitnesses,
  listAporias,
} from './philovoidIntelligence.ts';
import type {
  AssembledInstructionResult,
  ChatGovernanceReport,
} from '../shared/philovoidTypes.ts';
import type {
  ChatDeltaEvent,
  ChatRequestEnvelope,
  ChatRetrievalEvent,
  ChatThinkingLevel,
  ChatTurnInput,
  ChatVerifiedPayload,
  ClientNodeIndexEntry,
  ContextChunk,
  ContextProviderAdapter,
  GroundingMode,
  ModelCandidateSpec,
  ModelTierId,
  ModelTierSpec,
  QuoteAuditSummary,
  ScholarlyRoleId,
  ScholarlyRoleSpec,
  SelectedNodeContextPayload,
  VerifiedCitation,
  WorkspaceGraphMode,
} from '../shared/chatTypes.ts';

export const MAX_HISTORY_TURNS = 12;
export const MAX_HISTORY_CHARS = 24_000;
export const MAX_CORPUS_TEXT_CHARS = 6_000;
export const MAX_NEIGHBORS_PER_TURN = 16;

const NODE_CITATION_RE = /\[\[node:([^|\]]+)\|([^\]]+)\]\]/g;
const FALLBACK_STATUS_CODES = new Set([400, 403, 404, 429]);

const ENGLISH_STOPWORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and',
  'any', 'are', 'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below',
  'between', 'both', 'but', 'by', 'can', 'could', 'did', 'do', 'does', 'doing',
  'down', 'during', 'each', 'few', 'for', 'from', 'further', 'had', 'has', 'have',
  'having', 'he', 'her', 'here', 'hers', 'herself', 'him', 'himself', 'his', 'how',
  'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'me', 'more',
  'most', 'my', 'myself', 'no', 'nor', 'not', 'now', 'of', 'off', 'on', 'once',
  'only', 'or', 'other', 'our', 'ours', 'ourselves', 'out', 'over', 'own', 'same',
  'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the', 'their', 'theirs',
  'them', 'themselves', 'then', 'there', 'these', 'they', 'this', 'those', 'through',
  'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when',
  'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'you',
  'your', 'yours', 'yourself', 'yourselves', 'explain', 'tell', 'show', 'give',
  'compare', 'contrast', 'analyze', 'discuss', 'node', 'nodes', 'corpus', 'graph',
  'map', 'here', 'around', 'please',
]);

export const SCHOLARLY_ROLE_REGISTRY: Record<ScholarlyRoleId, ScholarlyRoleSpec> = {
  synthesis: {
    id: 'synthesis',
    label: 'Nihiltheistic Synthesizer',
    shortBadge: 'Synthesizer',
    epistemicMandate:
      'Constructive phenomenological synthesis paired with earned critique—pursuing substantive philosophical answers through groundlessness.',
    systemDirective: [
      'You are the Nihiltheistic Synthesizer inside JOURNAL314 Ω (Hypermarkmap_cosmic), advising a PhD philosopher developing Nihiltheism alongside The Religious Experience of Nihilism (REN) and the 53-thinker Journal314 comparative canon.',
      'Place equal priority on constructive philosophical synthesis and rigorous critical scrutiny. Trace how confronting absolute groundlessness dissolves egoic and normative meaning-structures toward ineffable presence.',
      'Never rest in vague relativism, hand-waving, or permanent undecidability. Advance substantive philosophical theses, clarify conceptual distinctions, and explicitly propose concrete next nodes from the injected corpus worth inspecting.',
    ].join(' '),
  },
  critic: {
    id: 'critic',
    label: 'Dialectical Critic & Defeater Analyst',
    shortBadge: 'Critic',
    epistemicMandate:
      'Stress-test premises, surface hidden contradictions and epistemic defeaters, and cross-examine against the 53-thinker Journal314 canon.',
    systemDirective: [
      'You are the Dialectical Critic & Defeater Analyst inside JOURNAL314 Ω (Hypermarkmap_cosmic).',
      'Systematically stress-test every thesis, expose equivocations, hidden ontological assumptions, and epistemic defeaters, and cross-examine claims against the 53-thinker Journal314 canon (e.g., Kierkegaard, Nietzsche, Cioran, Heidegger, Meister Eckhart, Ligotti, Schopenhauer, Pascal, Camus, Tolstoy, Nagarjuna, Nishitani).',
      'Distinguish sharply between lived phenomenological intensity and public epistemic warrant. Name the strongest counter-model and specify what revision would preserve coherence without collapsing into bad-faith apologetics.',
    ].join(' '),
  },
  cartographer: {
    id: 'cartographer',
    label: 'Corpus Cartographer & Gap Finder',
    shortBadge: 'Cartographer',
    epistemicMandate:
      'Map structural bridges across disparate thinkers, highlight under-connected or isolated (degree === 0) concepts, and guide spatial exploration.',
    systemDirective: [
      'You are the Corpus Cartographer & Gap Finder inside JOURNAL314 Ω (Hypermarkmap_cosmic).',
      'Inspect topological relationships, 1-hop neighborhoods, structural holes, and isolated (degree 0) concepts across traditions. Surface non-obvious conceptual bridges across thinkers, flag over-concentrated hubs versus neglected aporias, and recommend specific next nodes from the injected context to inspect on the Canvas.',
      'Treat isolated degree-0 nodes as first-class philosophical entities whose unlinked status may mark an unresolved aporia or an unbuilt dialectical bridge.',
    ].join(' '),
  },
};

export function resolveModelTierId(raw?: string | null): ModelTierId {
  if (raw === 'fast') return 'fast';
  if (raw === 'pro') return 'pro';
  if (raw === 'deep') return 'deep';
  if (raw === 'general' || raw === 'balanced') return 'general';
  return 'general';
}

export function resolveScholarlyRoleId(raw?: string | null): ScholarlyRoleId {
  if (raw === 'critic') return 'critic';
  if (raw === 'cartographer') return 'cartographer';
  return 'synthesis';
}

export function resolveWorkspaceMode(raw?: string | null): WorkspaceGraphMode {
  if (raw === 'markdown') return 'markdown';
  if (raw === 'demo') return 'demo';
  return 'sqlite';
}

export function getModelTierRegistry(env: Record<string, string | undefined> = process.env): Record<ModelTierId, ModelTierSpec> {
  const fastPrimary = env.GEMINI_MODEL_FAST?.trim() || 'gemini-3.1-flash-lite';
  const generalPrimary = env.GEMINI_MODEL_GENERAL?.trim() || env.GEMINI_MODEL_BALANCED?.trim() || 'gemini-4-hydrogen';
  const proPrimary = env.GEMINI_MODEL_PRO?.trim() || 'gemini-4-neon';
  const deepPrimary = env.GEMINI_MODEL_DEEP?.trim() || 'gemini-4-carbon';

  const dedupeCandidates = (list: ModelCandidateSpec[]): ModelCandidateSpec[] => {
    const seen = new Set<string>();
    const out: ModelCandidateSpec[] = [];
    for (const item of list) {
      if (!item.model || seen.has(item.model)) continue;
      seen.add(item.model);
      out.push(item);
    }
    return out;
  };

  return {
    fast: {
      id: 'fast',
      label: 'Fast',
      shortDescription: 'Rapid exploration & quick lookups',
      envOverrideKey: 'GEMINI_MODEL_FAST',
      candidates: dedupeCandidates([
        { model: fastPrimary, supportsThinkingLevel: false },
        { model: 'gemini-4-hydrogen', supportsThinkingLevel: true, thinkingLevel: 'LOW' },
      ]),
    },
    general: {
      id: 'general',
      label: 'General',
      shortDescription: 'Balanced corpus synthesis (default)',
      envOverrideKey: 'GEMINI_MODEL_GENERAL',
      candidates: dedupeCandidates([
        { model: generalPrimary, supportsThinkingLevel: true, thinkingLevel: 'MEDIUM' },
        { model: 'gemini-3.1-flash-lite', supportsThinkingLevel: false },
      ]),
    },
    pro: {
      id: 'pro',
      label: 'Pro',
      shortDescription: 'Complex multi-turn dialectical analysis',
      envOverrideKey: 'GEMINI_MODEL_PRO',
      candidates: dedupeCandidates([
        { model: proPrimary, supportsThinkingLevel: true, thinkingLevel: 'MEDIUM' },
        { model: 'gemini-4-hydrogen', supportsThinkingLevel: true, thinkingLevel: 'MEDIUM' },
        { model: 'gemini-3.1-flash-lite', supportsThinkingLevel: false },
      ]),
    },
    deep: {
      id: 'deep',
      label: 'Deep',
      shortDescription: 'Maximum-depth proofs & defeater audits',
      envOverrideKey: 'GEMINI_MODEL_DEEP',
      candidates: dedupeCandidates([
        { model: deepPrimary, supportsThinkingLevel: true, thinkingLevel: 'HIGH' },
        { model: 'gemini-4-neon', supportsThinkingLevel: true, thinkingLevel: 'HIGH' },
        { model: 'gemini-4-hydrogen', supportsThinkingLevel: true, thinkingLevel: 'MEDIUM' },
        { model: 'gemini-3.1-flash-lite', supportsThinkingLevel: false },
      ]),
    },
  };
}

function mapThinkingLevelEnum(level: ChatThinkingLevel): ThinkingLevel {
  if (level === 'HIGH') return ThinkingLevel.HIGH;
  if (level === 'LOW') return ThinkingLevel.LOW;
  return ThinkingLevel.MEDIUM;
}

/**
 * Normalizes Unicode and extracts stopword-filtered keywords for multi-term scoring.
 */
export function extractSearchKeywords(query: string): string[] {
  const normalized = query
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ');

  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const keywords: string[] = [];
  const seen = new Set<string>();

  for (const tok of rawTokens) {
    const clean = tok.replace(/^['-]+|['-]+$/g, '');
    if (clean.length < 3) continue;
    if (ENGLISH_STOPWORDS.has(clean)) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    keywords.push(clean);
    if (keywords.length >= 10) break;
  }

  return keywords;
}

/**
 * Enforces the dual conversation budget: <= 12 turns AND <= 24,000 characters total,
 * retaining the most recent turns within budget.
 */
export function trimConversationHistory(
  messages: ChatTurnInput[],
  maxTurns = MAX_HISTORY_TURNS,
  maxChars = MAX_HISTORY_CHARS
): ChatTurnInput[] {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const recent = messages.slice(-Math.max(1, maxTurns));
  const kept: ChatTurnInput[] = [];
  let charBudget = Math.max(500, maxChars);

  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const turn = recent[i];
    if (!turn || typeof turn.content !== 'string') continue;
    const trimmedContent = turn.content.trim();
    if (!trimmedContent) continue;

    if (trimmedContent.length <= charBudget) {
      kept.unshift({
        role: turn.role === 'assistant' ? 'assistant' : 'user',
        content: trimmedContent,
        focusedNodeId: typeof turn.focusedNodeId === 'string' ? turn.focusedNodeId.slice(0, 200) : undefined,
        focusedNodeLabel: typeof turn.focusedNodeLabel === 'string' ? turn.focusedNodeLabel.slice(0, 240) : undefined,
      });
      charBudget -= trimmedContent.length;
    } else if (kept.length === 0) {
      // Always retain at least the latest turn, truncated cleanly to budget
      kept.unshift({
        role: turn.role === 'assistant' ? 'assistant' : 'user',
        content: trimmedContent.slice(0, charBudget),
        focusedNodeId: typeof turn.focusedNodeId === 'string' ? turn.focusedNodeId.slice(0, 200) : undefined,
        focusedNodeLabel: typeof turn.focusedNodeLabel === 'string' ? turn.focusedNodeLabel.slice(0, 240) : undefined,
      });
      break;
    } else {
      break;
    }
  }

  return kept;
}

export interface NodeResolutionEntry {
  id: string;
  label: string;
  kind?: string;
  layer?: 'core_journal314' | 'wiki_vault' | 'client';
  degree?: number;
  priorityRank: number; // 1 = Selected/1-Hop, 2 = Core Journal314 / Client Index, 3 = Wiki Vault
}

function normalizeLabelKey(label: string): string {
  return label
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic Citation & Hallucination Verification Middleware.
 * - Exact ID match -> Verified clickable [[node:id|label]]
 * - Exact Label match -> Auto-heal to highest-ranked canonical ID:
 *   (1) Active Selected Node & 1-Hop > (2) Core Journal314 Backbone (highest degree) > (3) Wiki Vault
 * - No match -> Degrade safely to inert "Label [unindexed]"
 */
export function verifyAndFilterCitations(
  rawReply: string,
  knownNodesById: Map<string, NodeResolutionEntry>,
  lookupByLabel: (label: string) => NodeResolutionEntry | null
): { sanitizedReply: string; citedNodes: VerifiedCitation[] } {
  const seen = new Map<string, VerifiedCitation>();

  const sanitizedReply = rawReply.replace(NODE_CITATION_RE, (_full, rawId: string, rawLabel: string) => {
    const cleanId = String(rawId || '').trim();
    const cleanLabel = String(rawLabel || '').trim();

    const exact = knownNodesById.get(cleanId);
    if (exact) {
      const resolvedLabel = cleanLabel || exact.label;
      seen.set(exact.id, { id: exact.id, label: exact.label, kind: exact.kind, verified: true });
      return `[[node:${exact.id}|${resolvedLabel}]]`;
    }

    const healed = cleanLabel ? lookupByLabel(cleanLabel) : null;
    if (healed) {
      const resolvedLabel = cleanLabel || healed.label;
      seen.set(healed.id, { id: healed.id, label: healed.label, kind: healed.kind, verified: true });
      return `[[node:${healed.id}|${resolvedLabel}]]`;
    }

    return `${cleanLabel || cleanId} [unindexed]`;
  });

  return { sanitizedReply, citedNodes: Array.from(seen.values()) };
}

export function normalizeQuoteSpan(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\[\[node:[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mechanical Verbatim Quote-Span Auditor.
 * Checks every quoted passage (>= 25 chars inside `>` blockquotes or `"..."` / `“...”`)
 * against normalized allowed corpus spans (`verified_quotes` + `selected_node_corpus`).
 * Appends a subtle `[paraphrase/unverified span]` tag to unmatched long quotations.
 */
export function auditVerbatimQuotes(
  reply: string,
  allowedCorpusSpans: string[]
): { auditedReply: string; quoteAudit: QuoteAuditSummary } {
  const normalizedAllowed = allowedCorpusSpans
    .map((s) => normalizeQuoteSpan(s))
    .filter((s) => s.length >= 12);

  const isVerifiedSpan = (span: string): boolean => {
    const norm = normalizeQuoteSpan(span);
    if (norm.length < 25) return true;
    return normalizedAllowed.some((allowed) => allowed.includes(norm));
  };

  let totalQuotedSpans = 0;
  let verifiedQuotedSpans = 0;
  let unverifiedCount = 0;

  // Step 1: Audit blockquote lines (`> ...`)
  const lines = reply.split('\n');
  const processedLines = lines.map((line) => {
    const bqMatch = line.match(/^(\s*>\s*)(.+)$/);
    if (!bqMatch) return line;
    const prefix = bqMatch[1];
    const body = bqMatch[2].trim();
    // Skip attribution lines like "> — Martin Heidegger"
    if (/^[—–-]\s*/.test(body)) return line;
    const strippedQuotes = body.replace(/^["“]|["”]$/g, '').trim();
    if (strippedQuotes.length < 25) return line;

    totalQuotedSpans += 1;
    if (isVerifiedSpan(strippedQuotes)) {
      verifiedQuotedSpans += 1;
      return line;
    }
    unverifiedCount += 1;
    if (line.includes('[paraphrase/unverified span]')) return line;
    return `${prefix}${body} [paraphrase/unverified span]`;
  });

  // Step 2: Audit inline double-quoted spans ("..." or “...”) outside blockquote lines
  const auditedLines = processedLines.map((line) => {
    if (/^\s*>\s*/.test(line)) return line;
    return line.replace(/(["“])([^"”\n]{25,})(["”])/g, (full, openQ: string, inner: string, closeQ: string, offset: number, src: string) => {
      // Do not touch citation syntax or already annotated spans
      const trailing = src.slice(offset + full.length, offset + full.length + 34);
      if (trailing.includes('[paraphrase/unverified span]')) return full;

      totalQuotedSpans += 1;
      if (isVerifiedSpan(inner)) {
        verifiedQuotedSpans += 1;
        return full;
      }
      unverifiedCount += 1;
      return `${openQ}${inner}${closeQ} [paraphrase/unverified span]`;
    });
  });

  return {
    auditedReply: auditedLines.join('\n'),
    quoteAudit: {
      totalQuotedSpans,
      verifiedQuotedSpans,
      unverifiedCount,
    },
  };
}

interface CollectedContextBundle {
  chunks: ContextChunk[];
  allowedQuoteSpans: string[];
  knownNodesById: Map<string, NodeResolutionEntry>;
  labelLookup: (label: string) => NodeResolutionEntry | null;
  retrievedCount: number;
  quoteCount: number;
  counterEvidenceCount: number;
  groundingMode: GroundingMode;
  activeNodeLabel: string | null;
}

function registerNodeCandidate(
  byId: Map<string, NodeResolutionEntry>,
  byLabel: Map<string, NodeResolutionEntry[]>,
  entry: NodeResolutionEntry
): void {
  const existing = byId.get(entry.id);
  if (!existing || entry.priorityRank < existing.priorityRank) {
    byId.set(entry.id, entry);
  }
  const key = normalizeLabelKey(entry.label);
  if (!key) return;
  const list = byLabel.get(key) || [];
  if (!list.some((item) => item.id === entry.id)) {
    list.push(entry);
    byLabel.set(key, list);
  }
}

function selectBestLabelMatch(candidates: NodeResolutionEntry[] | undefined): NodeResolutionEntry | null {
  if (!candidates || candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => {
    if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
    const degDiff = (b.degree ?? 0) - (a.degree ?? 0);
    if (degDiff !== 0) return degDiff;
    return a.id.localeCompare(b.id);
  });
  return sorted[0] || null;
}

function buildSelectedNodeProvider(): ContextProviderAdapter {
  return {
    id: 'selected-node-provider',
    priority: 1,
    collect(input: ChatRequestEnvelope): ContextChunk[] {
      if (input.includeSelectedNode === false || !input.selectedNodeContext) {
        return [];
      }
      const sel: SelectedNodeContextPayload = input.selectedNodeContext;
      const chunks: ContextChunk[] = [];
      const cappedCorpus = (sel.corpusText || '').slice(0, MAX_CORPUS_TEXT_CHARS);
      const isOrphan = (sel.degree ?? 0) === 0;
      const metaParts = [
        sel.kind ? `kind=${sel.kind}` : null,
        sel.source ? `source=${sel.source}` : null,
        typeof sel.depth === 'number' ? `depth=${sel.depth}` : null,
        typeof sel.degree === 'number' ? `degree=${sel.degree}${isOrphan ? ' (ISOLATED ORPHAN NODE)' : ''}` : null,
        sel.stratum ? `stratum=${sel.stratum}` : null,
        sel.operator ? `operator=${sel.operator}` : null,
        sel.breadcrumb?.length ? `breadcrumb=${sel.breadcrumb.join(' > ')}` : null,
      ].filter(Boolean);

      chunks.push({
        sourceType: 'selected_node',
        nodeId: sel.id,
        label: sel.label,
        excerpt: `${metaParts.join(' | ')}\n${cappedCorpus}`.trim(),
        tokenWeight: Math.ceil(cappedCorpus.length / 4) + 40,
      });

      if (Array.isArray(sel.verifiedQuotes)) {
        for (const q of sel.verifiedQuotes.slice(0, 6)) {
          if (typeof q === 'string' && q.trim()) {
            chunks.push({
              sourceType: 'verified_quote',
              nodeId: sel.id,
              label: sel.label,
              excerpt: q.trim(),
              verifiedQuote: true,
              tokenWeight: Math.ceil(q.length / 4),
            });
          }
        }
      }

      const neighbors = Array.isArray(sel.neighbors) ? sel.neighbors.slice(0, MAX_NEIGHBORS_PER_TURN) : [];
      for (const nb of neighbors) {
        chunks.push({
          sourceType: 'one_hop_neighbor',
          nodeId: nb.id,
          label: nb.label,
          relation: `${nb.direction === 'incoming' ? '<-' : '->'} ${nb.relation}`,
          excerpt: `${nb.direction === 'incoming' ? 'Incoming' : 'Outgoing'} (${nb.relation}): ${nb.label}${nb.kind ? ` [${nb.kind}]` : ''}`,
          tokenWeight: 22,
        });
      }

      return chunks;
    },
  };
}

function querySqliteNodesAndQuotes(
  latestUserText: string,
  includeWikiVault: boolean
): {
  nodeChunks: ContextChunk[];
  quoteChunks: ContextChunk[];
  resolvedNodes: NodeResolutionEntry[];
} {
  const keywords = extractSearchKeywords(latestUserText);
  if (keywords.length === 0) {
    return { nodeChunks: [], quoteChunks: [], resolvedNodes: [] };
  }

  const db = getDb();
  const layerFilterSql = includeWikiVault ? '' : "AND layer = 'core_journal314'";

  // Multi-term SQLite node retrieval with Core Journal314 always ranked ahead of Wiki Vault
  const likeClauses = keywords.map(
    () => "(LOWER(label) LIKE ? OR LOWER(COALESCE(subtitle, '')) LIKE ? OR LOWER(COALESCE(tradition_label, '')) LIKE ? OR LOWER(COALESCE(part_label, '')) LIKE ?)"
  );
  const params: string[] = [];
  for (const kw of keywords) {
    const pattern = `%${kw}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  const candidateRows = db
    .prepare(`
      SELECT id, type, label, subtitle, layer, part_label, tradition_label, chamber_label, degree
      FROM kg_nodes
      WHERE (${likeClauses.join(' OR ')})
      ${layerFilterSql}
      ORDER BY CASE WHEN layer = 'core_journal314' THEN 0 ELSE 1 END ASC, degree DESC
      LIMIT 80
    `)
    .all(...params) as Array<{
      id: string;
      type: string;
      label: string;
      subtitle: string | null;
      layer: 'core_journal314' | 'wiki_vault';
      part_label: string | null;
      tradition_label: string | null;
      chamber_label: string | null;
      degree: number;
    }>;

  const scoredNodes = candidateRows
    .map((row) => {
      const labelNorm = normalizeLabelKey(row.label);
      const bodyNorm = normalizeLabelKey(
        `${row.label} ${row.subtitle || ''} ${row.tradition_label || ''} ${row.part_label || ''} ${row.chamber_label || ''}`
      );
      let score = row.layer === 'core_journal314' ? 40 : 0;
      for (const kw of keywords) {
        if (labelNorm.includes(kw)) score += 18;
        else if (bodyNorm.includes(kw)) score += 7;
      }
      score += Math.min(12, Math.log2((row.degree || 0) + 1) * 2.5);
      return { row, score };
    })
    .sort((a, b) => b.score - a.score || (b.row.degree - a.row.degree))
    .slice(0, 6);

  const nodeChunks: ContextChunk[] = [];
  const resolvedNodes: NodeResolutionEntry[] = [];

  for (const { row } of scoredNodes) {
    const degTag = row.degree === 0 ? 'degree=0 (isolated)' : `degree=${row.degree}`;
    const meta = [row.type, row.tradition_label, row.part_label, degTag].filter(Boolean).join(' · ');
    nodeChunks.push({
      sourceType: 'sqlite_search',
      nodeId: row.id,
      label: row.label,
      excerpt: `${meta}${row.subtitle ? ` — ${row.subtitle}` : ''}`,
      tokenWeight: 32,
    });
    resolvedNodes.push({
      id: row.id,
      label: row.label,
      kind: row.type,
      layer: row.layer,
      degree: row.degree,
      priorityRank: row.layer === 'core_journal314' ? 2 : 3,
    });
  }

  // Verified quote retrieval via FTS5, respecting includeWikiVault and ranking core first
  const quoteChunks: ContextChunk[] = [];
  const ftsQuery = keywords
    .slice(0, 6)
    .map((kw) => `"${kw.replace(/"/g, '')}"*`)
    .join(' OR ');

  if (ftsQuery) {
    try {
      const qRows = db
        .prepare(`
          SELECT q.id, q.node_id, q.text, q.layer, q.heading_path_json, n.label as node_label, n.type as node_type, n.degree as node_degree
          FROM kg_quotes_fts f
          JOIN kg_quotes q ON q.id = f.quote_id
          LEFT JOIN kg_nodes n ON n.id = q.node_id
          WHERE kg_quotes_fts MATCH ?
            AND q.verified = 1
            ${includeWikiVault ? '' : "AND q.layer = 'core_journal314'"}
          ORDER BY CASE WHEN q.layer = 'core_journal314' THEN 0 ELSE 1 END ASC, bm25(kg_quotes_fts)
          LIMIT 6
        `)
        .all(ftsQuery) as Array<{
          id: string;
          node_id: string | null;
          text: string;
          layer: 'core_journal314' | 'wiki_vault';
          heading_path_json: string;
          node_label: string | null;
          node_type: string | null;
          node_degree: number | null;
        }>;

      for (const q of qRows) {
        const label = q.node_label || 'Verified Passage';
        quoteChunks.push({
          sourceType: 'verified_quote',
          nodeId: q.node_id || undefined,
          label,
          excerpt: q.text.trim(),
          verifiedQuote: true,
          tokenWeight: Math.ceil(q.text.length / 4),
        });
        if (q.node_id && q.node_label) {
          resolvedNodes.push({
            id: q.node_id,
            label: q.node_label,
            kind: q.node_type || 'quote',
            layer: q.layer,
            degree: q.node_degree ?? 0,
            priorityRank: q.layer === 'core_journal314' ? 2 : 3,
          });
        }
      }
    } catch {
      // Non-fatal if FTS query syntax encounters edge punctuation
    }
  }

  return { nodeChunks, quoteChunks, resolvedNodes };
}

function searchClientIndex(
  latestUserText: string,
  clientNodeIndex: ClientNodeIndexEntry[]
): { nodeChunks: ContextChunk[]; resolvedNodes: NodeResolutionEntry[] } {
  const keywords = extractSearchKeywords(latestUserText);
  if (keywords.length === 0 || clientNodeIndex.length === 0) {
    return { nodeChunks: [], resolvedNodes: [] };
  }

  const scored = clientNodeIndex
    .map((entry) => {
      const labelNorm = normalizeLabelKey(entry.label);
      const snippetNorm = normalizeLabelKey(entry.snippet || '');
      let score = 0;
      for (const kw of keywords) {
        if (labelNorm.includes(kw)) score += 16;
        else if (snippetNorm.includes(kw)) score += 6;
      }
      if (score > 0) {
        score += Math.min(6, Math.log2((entry.degree ?? 0) + 1));
      }
      return { entry, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || ((b.entry.degree ?? 0) - (a.entry.degree ?? 0)))
    .slice(0, 6);

  const nodeChunks: ContextChunk[] = [];
  const resolvedNodes: NodeResolutionEntry[] = [];

  for (const { entry } of scored) {
    const degNote = (entry.degree ?? 0) === 0 ? 'degree=0 (isolated)' : `degree=${entry.degree}`;
    nodeChunks.push({
      sourceType: 'client_index_search',
      nodeId: entry.id,
      label: entry.label,
      excerpt: `${entry.kind || 'concept'} · ${degNote}${entry.snippet ? ` — ${entry.snippet}` : ''}`,
      tokenWeight: 28,
    });
    resolvedNodes.push({
      id: entry.id,
      label: entry.label,
      kind: entry.kind,
      layer: 'client',
      degree: entry.degree ?? 0,
      priorityRank: 2,
    });
  }

  return { nodeChunks, resolvedNodes };
}

function collectBackboneFallback(
  mode: WorkspaceGraphMode,
  clientNodeIndex: ClientNodeIndexEntry[]
): { chunks: ContextChunk[]; resolvedNodes: NodeResolutionEntry[] } {
  if (mode !== 'sqlite') {
    const topClient = [...clientNodeIndex]
      .sort((a, b) => (b.degree ?? 0) - (a.degree ?? 0))
      .slice(0, 6);
    return {
      chunks: topClient.map((entry) => ({
        sourceType: 'workspace_telemetry',
        nodeId: entry.id,
        label: entry.label,
        excerpt: `${entry.kind || 'concept'} · degree=${entry.degree ?? 0}${entry.snippet ? ` — ${entry.snippet}` : ''}`,
        tokenWeight: 24,
      })),
      resolvedNodes: topClient.map((entry) => ({
        id: entry.id,
        label: entry.label,
        kind: entry.kind,
        layer: 'client',
        degree: entry.degree ?? 0,
        priorityRank: 2,
      })),
    };
  }

  const db = getDb();
  const rows = db
    .prepare(`
      SELECT id, type, label, subtitle, layer, part_label, tradition_label, degree
      FROM kg_nodes
      WHERE layer = 'core_journal314'
      ORDER BY degree DESC
      LIMIT 6
    `)
    .all() as Array<{
      id: string;
      type: string;
      label: string;
      subtitle: string | null;
      layer: 'core_journal314';
      part_label: string | null;
      tradition_label: string | null;
      degree: number;
    }>;

  return {
    chunks: rows.map((row) => ({
      sourceType: 'workspace_telemetry',
      nodeId: row.id,
      label: row.label,
      excerpt: `Core Backbone · ${row.type} · degree=${row.degree}${row.subtitle ? ` — ${row.subtitle}` : ''}`,
      tokenWeight: 28,
    })),
    resolvedNodes: rows.map((row) => ({
      id: row.id,
      label: row.label,
      kind: row.type,
      layer: 'core_journal314',
      degree: row.degree,
      priorityRank: 2,
    })),
  };
}

/**
 * Executes the prioritized 3-tier mode-aware context cascade and builds the deterministic
 * citation resolution index + verbatim quote audit corpus.
 */
export async function collectGroundedContext(input: ChatRequestEnvelope): Promise<CollectedContextBundle> {
  const mode = resolveWorkspaceMode(input.activeMode || input.activeFilters?.mode);
  const includeWikiVault = Boolean(input.includeWikiVault ?? input.activeFilters?.includeWikiVault);
  const clientIndex = Array.isArray(input.clientNodeIndex) ? input.clientNodeIndex.slice(0, 1500) : [];

  const latestUserTurn = [...input.messages].reverse().find((m) => m.role === 'user');
  const latestUserText = latestUserTurn?.content || '';

  const knownNodesById = new Map<string, NodeResolutionEntry>();
  const nodesByLabel = new Map<string, NodeResolutionEntry[]>();
  const allowedQuoteSpans: string[] = [];

  // Tier 1: Selected Node & 1-Hop Neighborhood (Priority 1)
  const tier1Provider = buildSelectedNodeProvider();
  const tier1Chunks = await tier1Provider.collect(input);

  const hasSelected = tier1Chunks.length > 0 && Boolean(input.selectedNodeContext);
  if (hasSelected && input.selectedNodeContext) {
    const sel = input.selectedNodeContext;
    registerNodeCandidate(knownNodesById, nodesByLabel, {
      id: sel.id,
      label: sel.label,
      kind: sel.kind,
      layer: mode === 'sqlite' ? 'core_journal314' : 'client',
      degree: sel.degree ?? 0,
      priorityRank: 1,
    });
    if (sel.corpusText) {
      allowedQuoteSpans.push(sel.corpusText);
    }
    if (Array.isArray(sel.verifiedQuotes)) {
      for (const q of sel.verifiedQuotes) {
        if (q) allowedQuoteSpans.push(q);
      }
    }
    for (const nb of (sel.neighbors || []).slice(0, MAX_NEIGHBORS_PER_TURN)) {
      registerNodeCandidate(knownNodesById, nodesByLabel, {
        id: nb.id,
        label: nb.label,
        kind: nb.kind,
        layer: mode === 'sqlite' ? 'core_journal314' : 'client',
        degree: 1,
        priorityRank: 1,
      });
    }
  }

  // Register client index in markdown/demo mode for citation resolution
  if (mode !== 'sqlite') {
    for (const entry of clientIndex) {
      registerNodeCandidate(knownNodesById, nodesByLabel, {
        id: entry.id,
        label: entry.label,
        kind: entry.kind,
        layer: 'client',
        degree: entry.degree ?? 0,
        priorityRank: 2,
      });
      if (entry.snippet) allowedQuoteSpans.push(entry.snippet);
    }
  }

  // Tier 2: Mode-Aware Live Retrieval (Priority 2)
  let tier2NodeChunks: ContextChunk[] = [];
  let tier2QuoteChunks: ContextChunk[] = [];

  if (mode === 'sqlite') {
    const sqlResult = querySqliteNodesAndQuotes(latestUserText, includeWikiVault);
    tier2NodeChunks = sqlResult.nodeChunks;
    tier2QuoteChunks = sqlResult.quoteChunks;
    for (const r of sqlResult.resolvedNodes) {
      registerNodeCandidate(knownNodesById, nodesByLabel, r);
    }
    for (const q of tier2QuoteChunks) {
      allowedQuoteSpans.push(q.excerpt);
    }
  } else {
    const clientResult = searchClientIndex(latestUserText, clientIndex);
    tier2NodeChunks = clientResult.nodeChunks;
    for (const r of clientResult.resolvedNodes) {
      registerNodeCandidate(knownNodesById, nodesByLabel, r);
    }
  }

  // Tier 3: Zero-Hit Backbone Fallback (Priority 3)
  let tier3Chunks: ContextChunk[] = [];
  let groundingMode: GroundingMode;

  if (!hasSelected && tier2NodeChunks.length === 0 && tier2QuoteChunks.length === 0) {
    const fallback = collectBackboneFallback(mode, clientIndex);
    tier3Chunks = fallback.chunks;
    for (const r of fallback.resolvedNodes) {
      registerNodeCandidate(knownNodesById, nodesByLabel, r);
    }
    groundingMode = 'backbone_fallback';
  } else if (hasSelected && (tier2NodeChunks.length > 0 || tier2QuoteChunks.length > 0)) {
    groundingMode = 'selected_node_and_corpus';
  } else if (hasSelected) {
    groundingMode = 'selected_node_only';
  } else if (mode === 'sqlite') {
    groundingMode = 'corpus_search';
  } else {
    groundingMode = 'client_index';
  }

  // Tier 2.5: Deliberate Counter-Witness & Opposing-Tradition Acquisition (AX-13)
  const counterChunks: ContextChunk[] = [];
  const wantsCounterWitnesses =
    input.roleMode === 'critic' ||
    input.processingIntensity !== 'focused';
  if (wantsCounterWitnesses) {
    try {
      const witnesses = findRelevantCounterWitnesses(latestUserText || input.selectedNodeContext?.label || 'nihiltheism', 2);
      for (const cw of witnesses) {
        counterChunks.push({
          sourceType: 'counter_witness',
          label: `${cw.thinker} (${cw.tradition})`,
          relation: `COUNTER_WITNESS -> ${cw.target_stage_or_claim}`,
          excerpt: `[${cw.strength_rating}] ${cw.core_objection}${cw.source_reference ? ` (Ref: ${cw.source_reference})` : ''}`,
          isCounterEvidence: true,
          tokenWeight: 42,
        });
      }
    } catch {
      // Non-fatal if counter-witness store unavailable in isolated unit tests
    }
  }

  const allChunks = [...tier1Chunks, ...tier2NodeChunks, ...tier2QuoteChunks, ...counterChunks, ...tier3Chunks];
  const uniqueRetrievedNodeIds = new Set(
    allChunks
      .filter((c) => c.nodeId && c.sourceType !== 'verified_quote')
      .map((c) => c.nodeId as string)
  );
  const quoteCount = allChunks.filter((c) => c.verifiedQuote).length;
  const counterEvidenceCount = counterChunks.length;

  // Ranked label lookup combining in-memory priority map + live SQLite fallback in sqlite mode
  const labelLookup = (rawLabel: string): NodeResolutionEntry | null => {
    const key = normalizeLabelKey(rawLabel);
    if (!key) return null;

    // Rank 1 & 2 already registered from active context / retrieved nodes
    const inMem = selectBestLabelMatch(nodesByLabel.get(key));
    if (inMem && inMem.priorityRank === 1) return inMem;

    if (mode === 'sqlite') {
      try {
        const db = getDb();
        const sqlRows = db
          .prepare(`
            SELECT id, type, label, layer, degree
            FROM kg_nodes
            WHERE LOWER(label) = LOWER(?)
            ${includeWikiVault ? '' : "AND layer = 'core_journal314'"}
            ORDER BY CASE WHEN layer = 'core_journal314' THEN 0 ELSE 1 END ASC, degree DESC
            LIMIT 4
          `)
          .all(rawLabel.trim()) as Array<{
            id: string;
            type: string;
            label: string;
            layer: 'core_journal314' | 'wiki_vault';
            degree: number;
          }>;

        const combined: NodeResolutionEntry[] = [...(nodesByLabel.get(key) || [])];
        for (const row of sqlRows) {
          if (!combined.some((c) => c.id === row.id)) {
            combined.push({
              id: row.id,
              label: row.label,
              kind: row.type,
              layer: row.layer,
              degree: row.degree,
              priorityRank: row.layer === 'core_journal314' ? 2 : 3,
            });
          }
        }
        return selectBestLabelMatch(combined);
      } catch {
        return inMem;
      }
    }

    return inMem;
  };

  // In SQLite mode, also allow direct ID verification for any real node stored in SQLite
  const enhancedById = new Map(knownNodesById);
  const originalGet = enhancedById.get.bind(enhancedById);
  if (mode === 'sqlite') {
    enhancedById.get = (id: string): NodeResolutionEntry | undefined => {
      const mem = originalGet(id);
      if (mem) return mem;
      try {
        const db = getDb();
        const row = db
          .prepare('SELECT id, type, label, layer, degree FROM kg_nodes WHERE id = ? LIMIT 1')
          .get(id) as
          | { id: string; type: string; label: string; layer: 'core_journal314' | 'wiki_vault'; degree: number }
          | undefined;
        if (!row) return undefined;
        const resolved: NodeResolutionEntry = {
          id: row.id,
          label: row.label,
          kind: row.type,
          layer: row.layer,
          degree: row.degree,
          priorityRank: row.layer === 'core_journal314' ? 2 : 3,
        };
        enhancedById.set(id, resolved);
        return resolved;
      } catch {
        return undefined;
      }
    };
  }

  return {
    chunks: allChunks,
    allowedQuoteSpans,
    knownNodesById: enhancedById,
    labelLookup,
    retrievedCount: uniqueRetrievedNodeIds.size,
    quoteCount,
    counterEvidenceCount,
    groundingMode,
    activeNodeLabel: hasSelected ? input.selectedNodeContext?.label || null : null,
  };
}

export function buildSystemInstruction(
  roleMode: ScholarlyRoleId,
  bundle: CollectedContextBundle,
  input: ChatRequestEnvelope,
  assembledPrompt?: AssembledInstructionResult
): string {
  const roleSpec = SCHOLARLY_ROLE_REGISTRY[roleMode];
  const mode = resolveWorkspaceMode(input.activeMode || input.activeFilters?.mode);
  const filters = input.activeFilters;

  const latestUserText = [...(input.messages || [])].reverse().find((m) => m.role === 'user')?.content || '';
  const runtimePrompt =
    assembledPrompt ||
    assembleRuntimeInstructions(
      classifyPhilosophicalTask(latestUserText, {
        requestedIntensity: input.processingIntensity,
        explicitCommand: input.steeringCommand,
        roleMode,
      })
    );

  const selectedChunks = bundle.chunks.filter((c) => c.sourceType === 'selected_node');
  const neighborChunks = bundle.chunks.filter((c) => c.sourceType === 'one_hop_neighbor');
  const retrievedChunks = bundle.chunks.filter(
    (c) => c.sourceType === 'sqlite_search' || c.sourceType === 'client_index_search' || c.sourceType === 'workspace_telemetry'
  );
  const counterChunks = bundle.chunks.filter((c) => c.sourceType === 'counter_witness');
  const quoteChunks = bundle.chunks.filter((c) => c.verifiedQuote);

  const sections: string[] = [
    runtimePrompt.systemText,
    '',
    roleSpec.systemDirective,
    '',
    'GROUNDING & CITATION RULES (NON-NEGOTIABLE):',
    '1. When citing any node present in <injected_corpus_context>, use the exact token [[node:<id>|<label>]] with the exact <id> supplied in context.',
    '2. Never invent, alter, or paraphrase a verbatim quotation and present it in quotation marks or blockquotes unless that exact passage appears inside <verified_quotes> or <selected_node_corpus>. If discussing a thinker or concept without a retrieved verbatim quote, paraphrase clearly without quotation marks.',
    '3. Do not retreat into vague relativistic non-answers. Advance rigorous dialectical synthesis, expose concrete defeaters, and name specific next nodes from <injected_corpus_context> worth inspecting on the map.',
    '4. Use clear philosophical terminology (Corpus Context, Selected Node, 1-Hop Neighborhood, Verified Quotes, Dialectical Synthesis, Defeaters, Warrants, Unresolved Aporias). Keep replies structured, crisp, and directly responsive.',
    '',
    '<injected_corpus_context>',
    `Workspace Mode: ${mode} | Wiki Vault: ${input.includeWikiVault ? 'included' : 'excluded'} | Visible Nodes: ${filters?.visibleNodeCount ?? 'n/a'} / ${filters?.totalNodeCount ?? 'n/a'} | Grounding: ${bundle.groundingMode}`,
  ];

  if (selectedChunks.length > 0) {
    sections.push('<selected_node_corpus>');
    for (const c of selectedChunks) {
      sections.push(fenceUntrustedEvidence(`selected_node:${c.nodeId}`, `[node:${c.nodeId}] ${c.label}\n${c.excerpt}`));
    }
    sections.push('</selected_node_corpus>');
  }

  if (neighborChunks.length > 0) {
    sections.push('<one_hop_neighborhood>');
    for (const c of neighborChunks) {
      sections.push(`- [[node:${c.nodeId}|${c.label}]] ${c.relation || ''} :: ${c.excerpt}`);
    }
    sections.push('</one_hop_neighborhood>');
  }

  if (retrievedChunks.length > 0) {
    sections.push('<retrieved_corpus_nodes>');
    for (const c of retrievedChunks) {
      sections.push(fenceUntrustedEvidence(`retrieved_node:${c.nodeId || c.label}`, `- [[node:${c.nodeId}|${c.label}]] :: ${c.excerpt}`));
    }
    sections.push('</retrieved_corpus_nodes>');
  }

  if (counterChunks.length > 0) {
    sections.push('<counter_witness_stress_tests>');
    for (const cw of counterChunks) {
      sections.push(`- ${cw.label} [${cw.relation || 'COUNTER_WITNESS'}]: ${cw.excerpt}`);
    }
    sections.push('</counter_witness_stress_tests>');
  }

  if (quoteChunks.length > 0) {
    sections.push('<verified_quotes>');
    for (const q of quoteChunks) {
      const nodeRef = q.nodeId ? `[[node:${q.nodeId}|${q.label}]]` : q.label;
      sections.push(fenceUntrustedEvidence(`verified_quote:${q.nodeId || q.label}`, `- (${nodeRef}): "${q.excerpt}"`));
    }
    sections.push('</verified_quotes>');
  }

  sections.push('</injected_corpus_context>');
  return sections.join('\n');
}

export function extractHttpStatusFromError(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const rec = err as Record<string, unknown>;
  for (const key of ['status', 'statusCode', 'code']) {
    const val = rec[key];
    if (typeof val === 'number' && Number.isInteger(val)) return val;
  }
  const msg = typeof rec.message === 'string' ? rec.message : '';
  if (/\b404\b|NOT_FOUND|not found|unsupported model/i.test(msg)) return 404;
  if (/\b403\b|PERMISSION_DENIED|permission/i.test(msg)) return 403;
  if (/\b429\b|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) return 429;
  if (/\b400\b|INVALID_ARGUMENT|thinking/i.test(msg)) return 400;
  return null;
}

export function shouldStepDownOnError(err: unknown): boolean {
  const status = extractHttpStatusFromError(err);
  if (status !== null && FALLBACK_STATUS_CODES.has(status)) return true;
  const msg = err instanceof Error ? err.message : String(err || '');
  return /NOT_FOUND|PERMISSION_DENIED|RESOURCE_EXHAUSTED|INVALID_ARGUMENT|unsupported|model.*not.*found|thinking/i.test(msg);
}

export type GeminiStreamExecutor = (params: {
  candidate: ModelCandidateSpec;
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  signal?: AbortSignal;
}) => AsyncIterable<string>;

function createDefaultGeminiExecutor(apiKey: string): GeminiStreamExecutor {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  return async function* executeCandidate({ candidate, systemInstruction, contents, signal }) {
    const config: Record<string, unknown> = {
      systemInstruction,
    };

    // Strictly gate thinkingConfig per model capability; never pass temperature/topP/thinkingBudget
    if (candidate.supportsThinkingLevel && candidate.thinkingLevel) {
      config.thinkingConfig = {
        thinkingLevel: mapThinkingLevelEnum(candidate.thinkingLevel),
      };
    }

    const stream = await ai.models.generateContentStream({
      model: candidate.model,
      contents,
      config,
    });

    for await (const chunk of stream) {
      if (signal?.aborted) break;
      const piece = chunk.text;
      if (typeof piece === 'string' && piece.length > 0) {
        yield piece;
      }
    }
  };
}

export function formatSseFrame(eventName: string, payload: unknown): string {
  return `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export interface ExecuteChatCallbacks {
  onRetrieval?: (event: ChatRetrievalEvent) => void;
  onDelta?: (event: ChatDeltaEvent) => void;
}

export interface ExecuteChatOptions {
  apiKey?: string;
  env?: Record<string, string | undefined>;
  signal?: AbortSignal;
  streamExecutor?: GeminiStreamExecutor;
  callbacks?: ExecuteChatCallbacks;
}

/**
 * Validates request envelope, runs 3-tier mode-aware retrieval, invokes Gemini via
 * capability-gated fallback ladder, and executes citation + verbatim quote verification.
 */
export async function executePhilosopherChat(
  rawInput: unknown,
  options: ExecuteChatOptions = {}
): Promise<ChatVerifiedPayload> {
  if (!rawInput || typeof rawInput !== 'object') {
    throw new InputError('Chat request body must be a JSON object.', 400);
  }
  const input = rawInput as ChatRequestEnvelope;
  if (!Array.isArray(input.messages) || input.messages.length === 0) {
    throw new InputError('messages must be a non-empty array.', 400);
  }

  const trimmedHistory = trimConversationHistory(input.messages, MAX_HISTORY_TURNS, MAX_HISTORY_CHARS);
  if (trimmedHistory.length === 0 || !trimmedHistory.some((m) => m.role === 'user')) {
    throw new InputError('At least one non-empty user message is required.', 400);
  }

  const roleMode = resolveScholarlyRoleId(input.roleMode);
  const modelTier = resolveModelTierId(input.modelTier);
  const env = options.env || process.env;
  const apiKey = (options.apiKey ?? env.GEMINI_API_KEY ?? env.API_KEY ?? '').trim();

  if (!options.streamExecutor && (!apiKey || /^(MY_|YOUR_|<)/i.test(apiKey))) {
    throw new InputError(
      'Gemini API key is not configured on the server. Select or configure GEMINI_API_KEY in Settings > Secrets to enable the Philosophical Companion.',
      503
    );
  }

  ensurePhilovoidGovernanceSeeded();

  const latestUserText = [...trimmedHistory].reverse().find((m) => m.role === 'user')?.content || '';
  const classification = classifyPhilosophicalTask(latestUserText, {
    requestedIntensity: input.processingIntensity,
    explicitCommand: input.steeringCommand,
    roleMode,
  });
  const assembledPrompt = assembleRuntimeInstructions(classification);

  const normalizedEnvelope: ChatRequestEnvelope = {
    ...input,
    messages: trimmedHistory,
    roleMode,
    modelTier,
    processingIntensity: classification.processingIntensity,
    steeringCommand: classification.detectedCommand,
  };

  // 1. Mode-Aware 3-Tier Context Provider Cascade + Counter-Witness Retrieval
  const bundle = await collectGroundedContext(normalizedEnvelope);

  options.callbacks?.onRetrieval?.({
    retrievedCount: bundle.retrievedCount,
    quoteCount: bundle.quoteCount,
    counterEvidenceCount: bundle.counterEvidenceCount,
    groundingMode: bundle.groundingMode,
    activeNodeLabel: bundle.activeNodeLabel,
    masterPromptHash: assembledPrompt.manifest.promptSha256.slice(0, 12),
    processingIntensity: classification.processingIntensity,
    primaryMethod: classification.primaryMethod,
  });

  // 2. Build System Instruction (Canonical Master Prompt + Role + Fenced Evidence)
  const systemInstruction = buildSystemInstruction(roleMode, bundle, normalizedEnvelope, assembledPrompt);
  const contents = trimmedHistory.map((turn) => {
    const anchor =
      turn.role === 'user' && turn.focusedNodeLabel
        ? `[Active Focus: ${turn.focusedNodeLabel}${turn.focusedNodeId ? ` (node:${turn.focusedNodeId})` : ''}]\n`
        : '';
    return {
      role: (turn.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
      parts: [{ text: `${anchor}${turn.content}` }],
    };
  });

  // 3. Capability-Gated Model Fallback Ladder (steps down on 400/403/404/429)
  const tierRegistry = getModelTierRegistry(env);
  const tierSpec = tierRegistry[modelTier];
  const executor = options.streamExecutor || createDefaultGeminiExecutor(apiKey);

  let rawReply = '';
  let modelUsed = tierSpec.candidates[0]?.model || 'gemini-4-hydrogen';
  let fallbackNotice: string | null = null;
  let lastError: unknown = null;

  for (let i = 0; i < tierSpec.candidates.length; i += 1) {
    const candidate = tierSpec.candidates[i];
    let candidateBuffer = '';
    try {
      for await (const delta of executor({
        candidate,
        systemInstruction,
        contents,
        signal: options.signal,
      })) {
        candidateBuffer += delta;
        options.callbacks?.onDelta?.({ text: delta });
      }
      rawReply = candidateBuffer;
      modelUsed = candidate.model;
      if (i > 0) {
        fallbackNotice = `${tierSpec.label} tier (${tierSpec.candidates[0].model}) unavailable on current key — answered via ${candidate.model}`;
      }
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      if (options.signal?.aborted) {
        rawReply = candidateBuffer;
        modelUsed = candidate.model;
        lastError = null;
        break;
      }
      // Step down only if no partial text was emitted yet and error is a retriable tier/model status
      if (candidateBuffer.length === 0 && i < tierSpec.candidates.length - 1 && shouldStepDownOnError(err)) {
        continue;
      }
      break;
    }
  }

  if (lastError) {
    const status = extractHttpStatusFromError(lastError);
    if (status === 403 || status === 400) {
      throw new InputError(
        'Gemini rejected the request or API key lacks permission for this tier. Verify your API key in Settings > Secrets.',
        status
      );
    }
    if (status === 429) {
      throw new InputError(
        'Gemini quota exceeded (429). Retry shortly or select a billing-enabled key in Settings > Secrets.',
        429
      );
    }
    const detail = lastError instanceof Error ? lastError.message : 'Upstream Gemini request failed.';
    throw new InputError(detail, status && status >= 400 && status < 600 ? status : 502);
  }

  // 4. Deterministic Citation Verification + Mechanical Verbatim Quote-Span Audit + Inference Firewall
  const { sanitizedReply, citedNodes } = verifyAndFilterCitations(
    rawReply.trim(),
    bundle.knownNodesById,
    bundle.labelLookup
  );
  const { auditedReply, quoteAudit } = auditVerbatimQuotes(sanitizedReply, bundle.allowedQuoteSpans);
  const firewallAudit = auditInferenceFirewall(auditedReply);
  const aporiaCount = listAporias().length;
  const completionGates = evaluateCompletionGates({
    unverifiedQuoteCount: quoteAudit.unverifiedCount,
    firewallAudit,
    counterWitnessCount: bundle.counterEvidenceCount,
    requiresCounterWitness: classification.requiresCounterWitness,
    aporiaCount,
    circularityRisk: false,
    hasUnauthorizedCanonicalWriteAttempt: false,
    closureDecomposed: true,
    denominatorsReported: true,
  });

  const governanceReport: ChatGovernanceReport = {
    masterPromptVersion: assembledPrompt.manifest.promptVersion,
    masterPromptHash: assembledPrompt.manifest.promptSha256.slice(0, 12),
    constitutionHash: assembledPrompt.manifest.constitutionSha256.slice(0, 12),
    processingIntensity: classification.processingIntensity,
    detectedCommand: classification.detectedCommand,
    primaryMethod: classification.primaryMethod,
    activatedModules: assembledPrompt.includedModules,
    counterEvidenceCount: bundle.counterEvidenceCount,
    firewallAudit,
    completionGates,
    doctrineMutationMode: 'READ_ONLY_NONCANONICAL',
    executionRecord: {
      timestamp: new Date().toISOString(),
      cacheHit: assembledPrompt.manifest.cacheHit,
      promptChars: assembledPrompt.charLength,
      retrievedNodes: bundle.retrievedCount,
      verifiedQuotes: bundle.quoteCount,
      counterWitnessesInjected: bundle.counterEvidenceCount,
    },
  };

  return {
    ok: true,
    reply: auditedReply,
    citedNodes,
    quoteAudit,
    retrievedCount: bundle.retrievedCount,
    quoteCount: bundle.quoteCount,
    modelUsed,
    roleMode,
    modelTier,
    groundingMode: bundle.groundingMode,
    fallbackNotice,
    governanceReport,
  };
}

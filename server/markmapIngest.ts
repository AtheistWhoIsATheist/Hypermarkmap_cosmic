/**
 * Deterministic Markmap AST Ingestion, Subtree Deduplication, Evidence Verification,
 * Layer B Discourse Co-occurrence, and Structural Analytics Engine (v1.0.0)
 */

import crypto from 'node:crypto';
import {
  COMPARATIVE_EDGE_TYPES,
  KG_EDGE_STATUSES,
  KG_EDGE_TYPES,
  KG_NODE_PREFIX,
  KG_NODE_TYPES,
  KG_SCHEMA_VERSION,
  type KgBrokerRecord,
  type KgCommunityRecord,
  type KgCoverageBiasReport,
  type KgDiscourseEdgeRecord,
  type KgDuplicateSubtreeEntry,
  type KgEdgeRecord,
  type KgEdgeStatus,
  type KgEdgeType,
  type KgLayerTag,
  type KgNodeRecord,
  type KgNodeType,
  type KgQuoteRecord,
  type KgSpanEvidence,
  type KgStructuralHoleRecord,
  type KgStructuralInsights
} from '../shared/kgTypes.ts';

const VALID_NODE_TYPES = new Set<string>(KG_NODE_TYPES);
const VALID_EDGE_TYPES = new Set<string>(KG_EDGE_TYPES);
const VALID_EDGE_STATUSES = new Set<string>(KG_EDGE_STATUSES);

const EXTRACTOR_INFO = {
  model: 'deterministic-markmap-ast',
  version: '1.0.0',
  prompt_sha: 'deterministic-no-llm'
};

export const DISCOURSE_WINDOW_SIZE = 6;
export const MODULARITY_RESOLUTION = 1.0;

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || sha256(input).slice(0, 12);
}

export function makeNodeId(type: KgNodeType, identityKey: string): string {
  const prefix = KG_NODE_PREFIX[type];
  const slug = slugify(identityKey);
  const hashTail = sha256(`${type}|${identityKey.toLowerCase().trim()}`).slice(0, 6);
  return `${prefix}:${slug}-${hashTail}`;
}

export function makeEdgeId(type: KgEdgeType, from: string, to: string, spanKey: string): string {
  return `e:${sha256(`${type}|${from}|${to}|${spanKey}`).slice(0, 16)}`;
}

// ============================================================================
// Write-Time Epistemic Contract Enforcement
// ============================================================================

export interface EdgeValidationResult {
  valid: boolean;
  reason?: string;
}

export function validateKgEdge(edge: Partial<KgEdgeRecord>): EdgeValidationResult {
  if (!edge.type || !VALID_EDGE_TYPES.has(edge.type)) {
    return { valid: false, reason: `Untyped or disallowed edge type: ${String(edge.type)}` };
  }
  if (!edge.status || !VALID_EDGE_STATUSES.has(edge.status)) {
    return { valid: false, reason: `Invalid edge status: ${String(edge.status)}` };
  }
  if (!edge.from || !edge.to || edge.from === edge.to) {
    return { valid: false, reason: 'Edge must connect two distinct node IDs.' };
  }
  const evidence = Array.isArray(edge.evidence) ? edge.evidence : [];
  const hasVerifiedSpan = evidence.some(
    (ev) => ev && ev.verified === true && Number.isInteger(ev.start) && Number.isInteger(ev.end) && ev.end > ev.start
  );

  if (edge.status === 'textual' && !hasVerifiedSpan) {
    return { valid: false, reason: `Textual edge ${edge.type} rejected: missing verified source span.` };
  }

  if (evidence.length === 0) {
    return { valid: false, reason: `Edge ${edge.type} rejected: evidence array cannot be empty.` };
  }

  const edgeType = edge.type as KgEdgeType;
  if (COMPARATIVE_EDGE_TYPES.has(edgeType)) {
    if (edge.status !== 'editorial') {
      return {
        valid: false,
        reason: `Comparative edge ${edgeType} must carry status="editorial" (received "${edge.status}").`
      };
    }
    if (!edge.scope_note || edge.scope_note.trim().length === 0) {
      return {
        valid: false,
        reason: `Reification guard: comparative edge ${edgeType} requires a non-empty scope_note.`
      };
    }
  }

  if ((edge.status === 'inferential' || edge.status === 'editorial') && (!edge.warrant || !edge.warrant.trim())) {
    return {
      valid: false,
      reason: `Edge with status="${edge.status}" requires a non-empty warrant.`
    };
  }

  return { valid: true };
}

// ============================================================================
// Canonical Voice Part, Tradition, and Philosophical Chamber Maps (Voices 1..53)
// ============================================================================

export function resolvePartForVoiceNumber(num: number): string {
  if (num >= 1 && num <= 7) return 'Part I';
  if (num >= 8 && num <= 11) return 'Part II';
  if (num >= 12 && num <= 20) return 'Part III';
  if (num >= 21 && num <= 34) return 'Part IV';
  if (num >= 35 && num <= 43) return 'Part V';
  if (num >= 44 && num <= 47) return 'Part VI';
  if (num >= 48 && num <= 53) return 'Part VII';
  return 'Cross-Part';
}

const VOICE_TRADITION_MAP: Record<number, string> = {
  1: 'Christian Mysticism & Scripture',
  2: 'Patristic & Scholastic',
  3: 'Christian Mysticism & Scripture',
  4: 'Existential & Literary Ethics',
  5: 'Christian Apologetics & Realism',
  6: 'Apophatic Mysticism',
  7: 'Orthodox & Anti-Nihilist Critique',
  8: 'Apophatic Mysticism',
  9: 'Christian Apologetics & Realism',
  10: 'Existentialism & Nihilism',
  11: 'Existentialism & Nihilism',
  12: 'Reformation Theology',
  13: 'Contemplative Monasticism',
  14: 'Apophatic Mysticism',
  15: 'Classical Philosophy',
  16: 'Analytic Philosophy of Religion',
  17: 'Analytic & Secular Humanism',
  18: 'Existentialism & Nihilism',
  19: 'Pessimism & Lucidity',
  20: 'Existential & Literary Ethics',
  21: 'Pessimism & Lucidity',
  22: 'Pessimism & Lucidity',
  23: 'Pragmatism & Religious Psychology',
  24: 'Eastern Traditions',
  25: 'Eastern Traditions',
  26: 'Eastern Traditions',
  27: 'Renaissance Skepticism',
  28: 'Wisdom Literature & Scripture',
  29: 'Historical Philosophy',
  30: 'Apophatic Mysticism',
  31: 'Patristic & Scholastic',
  32: 'Analytic & Secular Humanism',
  33: 'Comparative Mysticism',
  34: 'Reformation Theology',
  35: 'Pessimism & Lucidity',
  36: 'Psychedelic & Consciousness Studies',
  37: 'Pessimism & Lucidity',
  38: 'Existentialism & Nihilism',
  39: 'Modern Liberal Theology',
  40: 'Pessimism & Lucidity',
  41: 'Comparative Mysticism',
  42: 'Existentialism & Nihilism',
  43: 'Contemplative Monasticism',
  44: 'Existential & Literary Ethics',
  45: 'Apophatic Mysticism',
  46: 'Contemplative Monasticism',
  47: 'Comparative Mysticism',
  48: 'Christian Mysticism & Scripture',
  49: 'Christian Mysticism & Scripture',
  50: 'Depth Psychology & Existential Anthropology',
  51: 'Existential Theology',
  52: 'Eastern Traditions',
  53: 'Phenomenology & Fundamental Ontology'
};

const VOICE_CHAMBER_MAP: Record<number, string> = {
  1: '2. Axiological deflation',
  2: '3. Subjective fracture',
  3: '4. Mystical exposure',
  4: '2. Axiological deflation',
  5: '1. Onto-collapse',
  6: '4. Mystical exposure',
  7: '1. Onto-collapse',
  8: '4. Mystical exposure',
  9: '3. Subjective fracture',
  10: '3. Subjective fracture',
  11: '2. Axiological deflation',
  12: '3. Subjective fracture',
  13: '5. Recursive resonance',
  14: '4. Mystical exposure',
  15: '1. Onto-collapse',
  16: '1. Onto-collapse',
  17: '2. Axiological deflation',
  18: '2. Axiological deflation',
  19: '3. Subjective fracture',
  20: '3. Subjective fracture',
  21: '1. Onto-collapse',
  22: '2. Axiological deflation',
  23: '5. Recursive resonance',
  24: '4. Mystical exposure',
  25: '4. Mystical exposure',
  26: '4. Mystical exposure',
  27: '3. Subjective fracture',
  28: '2. Axiological deflation',
  29: '2. Axiological deflation',
  30: '4. Mystical exposure',
  31: '4. Mystical exposure',
  32: '1. Onto-collapse',
  33: '5. Recursive resonance',
  34: '3. Subjective fracture',
  35: '2. Axiological deflation',
  36: '5. Recursive resonance',
  37: '3. Subjective fracture',
  38: '1. Onto-collapse',
  39: '5. Recursive resonance',
  40: '1. Onto-collapse',
  41: '5. Recursive resonance',
  42: '1. Onto-collapse',
  43: '4. Mystical exposure',
  44: '3. Subjective fracture',
  45: '4. Mystical exposure',
  46: '4. Mystical exposure',
  47: '5. Recursive resonance',
  48: '2. Axiological deflation',
  49: '4. Mystical exposure',
  50: '3. Subjective fracture',
  51: '5. Recursive resonance',
  52: '5. Recursive resonance',
  53: '1. Onto-collapse'
};

const CROSS_CUT_DEFINITIONS: Array<{ key: string; label: string; keywords: RegExp }> = [
  { key: 't1', label: 'T1 Groundlessness', keywords: /groundless|abyss|nothing|void|onto-collapse|nihil|missing ultimate ground/i },
  { key: 't2', label: 'T2 Death / Mortality', keywords: /death|mortal|dying|suicide|perish|grave|corpse|finitude/i },
  { key: 't6', label: 'T6 Darkness / Unknowing', keywords: /dark|unknowing|apophatic|cloud|night|hidden|mystic|negation|void/i },
  { key: 't13', label: 'T13 Language / Silence', keywords: /silence|language|unsayable|ineffable|naming|word|parable|speech|utterance/i }
];

const CHAMBERS_LIST = [
  '1. Onto-collapse',
  '2. Axiological deflation',
  '3. Subjective fracture',
  '4. Mystical exposure',
  '5. Recursive resonance'
];

// ============================================================================
// AST Line Scanner with Exact Character Offsets
// ============================================================================

interface AstBullet {
  lineNumber: number;
  depth: number;
  rawLineStart: number;
  rawLineEnd: number;
  textStart: number;
  textEnd: number;
  verbatimText: string;
  cleanLabel: string;
  isQuote: boolean;
  isDocLeaf: boolean;
  headingPath: string[];
  parent: AstBullet | null;
  children: AstBullet[];
}

function cleanDisplayLabel(raw: string): string {
  return raw
    .replace(/^\*+|\*+$/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias || target)
    .replace(/\*\*/g, '')
    .replace(/\\#/g, '#')
    .replace(/\\\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMarkmapAst(rawText: string): { roots: AstBullet[]; allBullets: AstBullet[] } {
  const roots: AstBullet[] = [];
  const allBullets: AstBullet[] = [];
  const stack: AstBullet[] = [];

  let offset = 0;
  let lineNumber = 1;
  const len = rawText.length;

  while (offset < len) {
    let lineEnd = rawText.indexOf('\n', offset);
    if (lineEnd === -1) lineEnd = len;
    const contentLineEnd = lineEnd > offset && rawText[lineEnd - 1] === '\r' ? lineEnd - 1 : lineEnd;
    const line = rawText.slice(offset, contentLineEnd);

    const bulletMatch = line.match(/^(\s*)-\s+(.*)$/);
    if (bulletMatch) {
      const leading = bulletMatch[1];
      const depth = Math.floor(leading.replace(/\t/g, '  ').length / 2);
      const afterDashIdx = line.indexOf('- ') + 2;
      let startInLine = afterDashIdx;
      let endInLine = line.length;

      // Trim trailing whitespace in line
      while (endInLine > startInLine && /\s/.test(line[endInLine - 1])) {
        endInLine--;
      }

      // Detect trailing marker emojis (💬 or 📄) without mutating characters
      const tailSlice = line.slice(startInLine, endInLine);
      let isQuote = false;
      let isDocLeaf = false;
      if (tailSlice.endsWith('💬')) {
        isQuote = true;
        endInLine -= '💬'.length;
        while (endInLine > startInLine && /\s/.test(line[endInLine - 1])) endInLine--;
      } else if (tailSlice.endsWith('📄')) {
        isDocLeaf = true;
        endInLine -= '📄'.length;
        while (endInLine > startInLine && /\s/.test(line[endInLine - 1])) endInLine--;
      }

      // Unwrap outer **...** pair strictly by moving indices so rawText.slice(textStart, textEnd) stays 100% verbatim
      if (endInLine - startInLine >= 4 && line.slice(startInLine, startInLine + 2) === '**' && line.slice(endInLine - 2, endInLine) === '**') {
        startInLine += 2;
        endInLine -= 2;
      }

      const textStart = offset + startInLine;
      const textEnd = offset + endInLine;
      const verbatimText = rawText.slice(textStart, textEnd);
      const cleanLabel = cleanDisplayLabel(verbatimText);

      while (stack.length > 0 && stack[stack.length - 1].depth >= depth) {
        stack.pop();
      }
      const parent = stack.length > 0 ? stack[stack.length - 1] : null;
      const headingPath = parent ? [...parent.headingPath, cleanLabel].slice(-8) : [cleanLabel];

      const node: AstBullet = {
        lineNumber,
        depth,
        rawLineStart: offset,
        rawLineEnd: contentLineEnd,
        textStart,
        textEnd,
        verbatimText,
        cleanLabel,
        isQuote,
        isDocLeaf,
        headingPath,
        parent,
        children: []
      };

      if (parent) {
        parent.children.push(node);
      } else {
        roots.push(node);
      }
      stack.push(node);
      allBullets.push(node);
    }

    offset = lineEnd + 1;
    lineNumber++;
  }

  return { roots, allBullets };
}

function isExcerptedFragment(text: string): boolean {
  const trimmed = text.trim();
  return /(\.\.\.|…)[”"'’)]*$/.test(trimmed) || /^[“"'‘]*(\.\.\.|…)/.test(trimmed);
}

// ============================================================================
// Main Deterministic Corpus Extraction Result
// ============================================================================

export interface MarkmapParseOutput {
  source_id: string;
  sha256: string;
  nodes: KgNodeRecord[];
  quotes: KgQuoteRecord[];
  edges: KgEdgeRecord[];
  discourse_edges: KgDiscourseEdgeRecord[];
  insights: KgStructuralInsights;
  duplicate_occurrences_merged: number;
  duplicate_subtrees: KgDuplicateSubtreeEntry[];
  rejected_edges_count: number;
  unverified_quotes_count: number;
}

export function parseMarkmapCorpus(params: {
  sourceId: string;
  filename: string;
  rawText: string;
  nowIso?: string;
}): MarkmapParseOutput {
  const { sourceId, rawText } = params;
  const nowIso = params.nowIso || new Date().toISOString();
  const contentHash = sha256(rawText);

  const { roots, allBullets } = parseMarkmapAst(rawText);

  const nodesMap = new Map<string, KgNodeRecord>();
  const quotesMap = new Map<string, KgQuoteRecord>();
  const edgesMap = new Map<string, KgEdgeRecord>();
  const duplicateSubtreeCounter = new Map<string, KgDuplicateSubtreeEntry>();
  let duplicateOccurrencesMerged = 0;
  let rejectedEdgesCount = 0;
  let unverifiedQuotesCount = 0;

  // Lookup indices for canonical linking
  const voiceByNumber = new Map<number, string>();
  const voiceByAlias = new Map<string, string>();
  const conceptByNorm = new Map<string, string>();
  const crossCutIds = new Map<string, string>();
  const chamberIds = new Map<string, string>();
  const traditionIds = new Map<string, string>();

  // Track seen canonical quote texts per voice/layer for subtree deduplication
  const seenVoiceQuoteHashes = new Set<string>();
  // Sequence of mentions per layer for Layer B co-occurrence (window = 6)
  const discourseSequenceCore: Array<{ nodeId: string; start: number; end: number }> = [];
  const discourseSequenceWiki: Array<{ nodeId: string; start: number; end: number }> = [];

  const registerDuplicate = (sectionTitle: string, canonicalSection: string, count: number, firstCharStart: number) => {
    duplicateOccurrencesMerged += count;
    const key = `${sectionTitle}::${canonicalSection}`;
    const existing = duplicateSubtreeCounter.get(key);
    if (existing) {
      existing.merged_occurrences += count;
    } else {
      duplicateSubtreeCounter.set(key, {
        section_title: sectionTitle,
        canonical_section: canonicalSection,
        merged_occurrences: count,
        first_char_start: firstCharStart
      });
    }
  };

  const upsertNode = (input: {
    id: string;
    type: KgNodeType;
    label: string;
    subtitle?: string | null;
    layer: KgLayerTag;
    part_label?: string | null;
    tradition_label?: string | null;
    thematic_cross_cut?: string | null;
    chamber_label?: string | null;
    char_start: number;
    char_end: number;
    heading_path: string[];
    metadata?: Record<string, unknown>;
  }): KgNodeRecord => {
    if (!VALID_NODE_TYPES.has(input.type)) {
      throw new Error(`Disallowed node type outside closed v1.0.0 enumeration: ${input.type}`);
    }
    const existing = nodesMap.get(input.id);
    if (existing) {
      if (!existing.subtitle && input.subtitle) existing.subtitle = input.subtitle;
      if (!existing.part_label && input.part_label) existing.part_label = input.part_label;
      if (!existing.tradition_label && input.tradition_label) existing.tradition_label = input.tradition_label;
      if (!existing.thematic_cross_cut && input.thematic_cross_cut) existing.thematic_cross_cut = input.thematic_cross_cut;
      if (!existing.chamber_label && input.chamber_label) existing.chamber_label = input.chamber_label;
      if (input.metadata) {
        existing.metadata = { ...existing.metadata, ...input.metadata };
      }
      return existing;
    }

    const record: KgNodeRecord = {
      id: input.id,
      source_id: sourceId,
      type: input.type,
      label: input.label,
      subtitle: input.subtitle ?? null,
      layer: input.layer,
      part_label: input.part_label ?? null,
      tradition_label: input.tradition_label ?? null,
      thematic_cross_cut: input.thematic_cross_cut ?? null,
      chamber_label: input.chamber_label ?? null,
      community_id: null,
      degree: 0,
      betweenness: 0,
      clustering: 0,
      char_start: input.char_start,
      char_end: input.char_end,
      heading_path: input.heading_path,
      metadata: input.metadata || {},
      schema_version: KG_SCHEMA_VERSION
    };
    nodesMap.set(input.id, record);
    if (input.type === 'concept' || input.type === 'term' || input.type === 'position') {
      const norm = input.label.toLowerCase().trim();
      if (!conceptByNorm.has(norm)) conceptByNorm.set(norm, input.id);
    }
    return record;
  };

  const addVerifiedQuote = (bullet: AstBullet, layer: KgLayerTag, attachNodeId: string | null): KgQuoteRecord | null => {
    const start = bullet.textStart;
    const end = bullet.textEnd;
    if (end <= start) {
      unverifiedQuotesCount++;
      return null;
    }
    const sliced = rawText.slice(start, end);
    // Programmatic Rank 1 verification: must literally equal slice from registered source
    if (sliced !== bullet.verbatimText || sliced.trim().length === 0) {
      unverifiedQuotesCount++;
      return null;
    }
    const quoteId = `qte:${sha256(`${sourceId}|${start}|${end}`).slice(0, 14)}`;
    const excerpted = isExcerptedFragment(sliced);
    const quoteRec: KgQuoteRecord = {
      id: quoteId,
      source_id: sourceId,
      node_id: attachNodeId,
      start,
      end,
      text: sliced,
      heading_path: bullet.headingPath,
      verified: true,
      excerpted_fragment: excerpted,
      truncated_in_export: excerpted,
      layer,
      schema_version: KG_SCHEMA_VERSION
    };
    quotesMap.set(quoteId, quoteRec);
    return quoteRec;
  };

  const addEdge = (input: {
    type: KgEdgeType;
    from: string;
    to: string;
    status: KgEdgeStatus;
    evidence: KgSpanEvidence[];
    warrant?: string | null;
    scope_note?: string | null;
    confidence?: number;
    layer: KgLayerTag;
  }): KgEdgeRecord | null => {
    if (input.from === input.to) return null;
    if (!nodesMap.has(input.from) || !nodesMap.has(input.to)) return null;

    const spanKey = input.evidence.length > 0 ? `${input.evidence[0].start}:${input.evidence[0].end}` : 'none';
    const edge: KgEdgeRecord = {
      id: makeEdgeId(input.type, input.from, input.to, spanKey),
      source_id: sourceId,
      type: input.type,
      from: input.from,
      to: input.to,
      status: input.status,
      evidence: input.evidence,
      warrant: input.warrant ?? null,
      scope_note: input.scope_note ?? null,
      confidence: input.confidence ?? (input.status === 'textual' ? 0.96 : 0.82),
      layer: input.layer,
      extractor: EXTRACTOR_INFO,
      schema: KG_SCHEMA_VERSION,
      created_at: nowIso,
      supersedes: null
    };

    const validation = validateKgEdge(edge);
    if (!validation.valid) {
      rejectedEdgesCount++;
      return null;
    }

    if (!edgesMap.has(edge.id)) {
      edgesMap.set(edge.id, edge);
    }
    return edge;
  };

  const ensureTraditionNode = (traditionName: string, anchor: AstBullet): string => {
    const norm = traditionName.toLowerCase().trim();
    const existing = traditionIds.get(norm);
    if (existing) return existing;
    const id = makeNodeId('tradition', traditionName);
    upsertNode({
      id,
      type: 'tradition',
      label: traditionName,
      subtitle: 'Historical & philosophical tradition grouping',
      layer: 'core_journal314',
      part_label: 'Cross-Part',
      tradition_label: traditionName,
      char_start: anchor.textStart,
      char_end: anchor.textEnd,
      heading_path: ['Traditions', traditionName],
      metadata: { role: 'tradition_hub' }
    });
    traditionIds.set(norm, id);
    return id;
  };

  const makeSpanEvidence = (bullet: AstBullet, quoteId: string | null = null): KgSpanEvidence => {
    const sliced = rawText.slice(bullet.textStart, bullet.textEnd);
    const verified = bullet.textEnd > bullet.textStart && sliced === bullet.verbatimText;
    const excerpted = isExcerptedFragment(sliced);
    return {
      source_id: sourceId,
      start: bullet.textStart,
      end: bullet.textEnd,
      quote_id: quoteId,
      verified,
      excerpted_fragment: excerpted,
      truncated_in_export: excerpted,
      heading_path: bullet.headingPath
    };
  };

  const registerVoiceAlias = (name: string, id: string) => {
    const clean = name.toLowerCase().replace(/^st\.\s+|^fr\.\s+/i, '').trim();
    voiceByAlias.set(name.toLowerCase().trim(), id);
    voiceByAlias.set(clean, id);
    const tokens = clean.split(/[\s/]+/).filter((t) => t.length >= 4);
    const lastToken = tokens[tokens.length - 1];
    if (lastToken && !voiceByAlias.has(lastToken)) {
      voiceByAlias.set(lastToken, id);
    }
    // Special well-known short references in confrontations
    if (/teresa of/i.test(name)) voiceByAlias.set('teresa', id);
    if (/thérèse|therese/i.test(name)) {
      voiceByAlias.set('thérèse', id);
      voiceByAlias.set('therese', id);
    }
    if (/molinos/i.test(name)) voiceByAlias.set('molinos', id);
    if (/john of the cross/i.test(name)) voiceByAlias.set('john of the cross', id);
    if (/c\.\s*s\.\s*lewis/i.test(name)) voiceByAlias.set('lewis', id);
    if (/w\.\s*k\.\s*clifford/i.test(name)) voiceByAlias.set('clifford', id);
    if (/a\.\s*w\.\s*tozer/i.test(name)) voiceByAlias.set('tozer', id);
    if (/heisman/i.test(name)) voiceByAlias.set('heisman', id);
  };

  const findMentionedVoiceIds = (text: string): string[] => {
    const lower = text.toLowerCase();
    const matched = new Set<string>();
    for (const [alias, id] of voiceByAlias.entries()) {
      if (alias.length < 4) continue;
      // Word-boundary check so short fragments don't misfire
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, 'i').test(lower)) {
        matched.add(id);
      }
    }
    return Array.from(matched);
  };

  // Root source node
  const firstBullet = allBullets[0];
  const rootAnchorStart = firstBullet ? firstBullet.textStart : 0;
  const rootAnchorEnd = firstBullet ? firstBullet.textEnd : Math.min(rawText.length, 64);
  const rootSourceNodeId = makeNodeId('source', params.filename);
  upsertNode({
    id: rootSourceNodeId,
    type: 'source',
    label: params.filename,
    subtitle: `Registered Markmap Corpus (${rawText.length.toLocaleString()} chars)`,
    layer: 'core_journal314',
    part_label: 'Orientation',
    char_start: rootAnchorStart,
    char_end: rootAnchorEnd,
    heading_path: [params.filename],
    metadata: { sha256: contentHash, byte_length: Buffer.byteLength(rawText, 'utf8') }
  });

  // --------------------------------------------------------------------------
  // Pass A: Pre-index the 53 voices from "The fifty-three voices" & "All Seven Parts"
  // --------------------------------------------------------------------------
  const fiftyThreeRoot = roots.find((r) => /fifty-three voices/i.test(r.cleanLabel));
  const voiceSubtitles = new Map<string, { subtitle: string; bullet: AstBullet }>();
  if (fiftyThreeRoot) {
    fiftyThreeRoot.children.forEach((child, idx) => {
      const parts = child.cleanLabel.split(/\s+—\s+/);
      const voiceName = parts[0]?.trim() || child.cleanLabel;
      const thesis = parts.slice(1).join(' — ').trim();
      voiceSubtitles.set(voiceName.toLowerCase(), { subtitle: thesis, bullet: child });
      // Also pre-register by 1-based index (1..53)
      const num = idx + 1;
      const voiceId = makeNodeId('thinker', `${num}-${voiceName}`);
      const partLabel = resolvePartForVoiceNumber(num);
      const traditionLabel = VOICE_TRADITION_MAP[num] || 'Comparative Philosophy';
      const chamberLabel = VOICE_CHAMBER_MAP[num] || '1. Onto-collapse';
      upsertNode({
        id: voiceId,
        type: 'thinker',
        label: `${num}. ${voiceName}`,
        subtitle: thesis || null,
        layer: 'core_journal314',
        part_label: partLabel,
        tradition_label: traditionLabel,
        chamber_label: chamberLabel,
        char_start: child.textStart,
        char_end: child.textEnd,
        heading_path: child.headingPath,
        metadata: { voice_number: num, canonical_name: voiceName, reading_thesis: thesis }
      });
      voiceByNumber.set(num, voiceId);
      registerVoiceAlias(voiceName, voiceId);

      // Link voice to Tradition hub
      const tradId = ensureTraditionNode(traditionLabel, child);
      addEdge({
        type: 'DEVELOPS',
        from: voiceId,
        to: tradId,
        status: 'textual',
        evidence: [makeSpanEvidence(child)],
        layer: 'core_journal314'
      });

      // Reading & resistance position node for each voice
      if (thesis) {
        const posId = makeNodeId('position', `voice-${num}-${thesis.slice(0, 48)}`);
        upsertNode({
          id: posId,
          type: 'position',
          label: `${voiceName}: ${thesis}`,
          subtitle: `${partLabel} · Reading & Resistance`,
          layer: 'core_journal314',
          part_label: partLabel,
          tradition_label: traditionLabel,
          chamber_label: chamberLabel,
          char_start: child.textStart,
          char_end: child.textEnd,
          heading_path: child.headingPath,
          metadata: { voice_number: num, holder_id: voiceId }
        });
        addEdge({
          type: 'DEVELOPS',
          from: voiceId,
          to: posId,
          status: 'textual',
          evidence: [makeSpanEvidence(child)],
          layer: 'core_journal314'
        });
      }
    });
  }

  // --------------------------------------------------------------------------
  // Pass B: Parse Top-Level Sections Deterministically
  // --------------------------------------------------------------------------
  const seenConfrontationCanonical = new Set<string>();
  const seenSynthesisCanonical = new Set<string>();

  const processConfrontationsAndFrameworks = (container: AstBullet, isCanonicalContainer: boolean, containerTitle: string) => {
    for (const child of container.children) {
      const label = child.cleanLabel;
      const lower = label.toLowerCase();

      if (lower.includes('six confrontations across the parts')) {
        if (!isCanonicalContainer && seenConfrontationCanonical.has('six-confrontations')) {
          registerDuplicate(containerTitle, 'Journal314 — All Seven Parts', 1 + child.children.length, child.textStart);
          continue;
        }
        seenConfrontationCanonical.add('six-confrontations');
        const confHubId = makeNodeId('concept', 'six-confrontations-across-parts');
        upsertNode({
          id: confHubId,
          type: 'concept',
          label: 'Six confrontations across the parts',
          subtitle: 'Cross-tradition dialectical tensions (editorial comparative synthesis)',
          layer: 'core_journal314',
          part_label: 'Cross-Part',
          chamber_label: '5. Recursive resonance',
          char_start: child.textStart,
          char_end: child.textEnd,
          heading_path: child.headingPath,
          metadata: { framework: 'confrontations' }
        });

        // Confrontation items may be siblings or children depending on flat/nested indentation
        const confItems = child.children.length > 0
          ? child.children
          : container.children.filter((sib) => {
              const sibIdx = container.children.indexOf(sib);
              const myIdx = container.children.indexOf(child);
              return sibIdx > myIdx && sibIdx <= myIdx + 6 && /:/.test(sib.cleanLabel);
            });

        confItems.forEach((item, idx) => {
          const aporiaId = makeNodeId('aporia', `confrontation-${idx + 1}-${item.cleanLabel}`);
          upsertNode({
            id: aporiaId,
            type: 'aporia',
            label: item.cleanLabel,
            subtitle: `Confrontation ${idx + 1} of 6 · Open comparative tension`,
            layer: 'core_journal314',
            part_label: 'Cross-Part',
            chamber_label: CHAMBERS_LIST[idx % CHAMBERS_LIST.length],
            char_start: item.textStart,
            char_end: item.textEnd,
            heading_path: item.headingPath,
            metadata: { confrontation_index: idx + 1, status: 'open' }
          });

          const ev = makeSpanEvidence(item);
          addEdge({
            type: 'DEVELOPS',
            from: confHubId,
            to: aporiaId,
            status: 'textual',
            evidence: [ev],
            layer: 'core_journal314'
          });

          // Pair named voices in this confrontation via editorial comparative edges WITH mandatory scope_note
          const mentioned = findMentionedVoiceIds(item.cleanLabel);
          for (let i = 0; i < mentioned.length; i++) {
            const voiceId = mentioned[i];
            addEdge({
              type: 'RECASTS',
              from: voiceId,
              to: aporiaId,
              status: 'editorial',
              evidence: [ev],
              warrant: `Editorial confrontation entry in "${item.cleanLabel}" (${params.filename} offsets ${ev.start}-${ev.end}).`,
              scope_note: `Comparative juxtaposition only: requires independent primary-text citation from both traditions to establish direct historical lineage beyond structural tension in "${item.cleanLabel}".`,
              layer: 'core_journal314'
            });
            for (let j = i + 1; j < mentioned.length; j++) {
              const edgeType: KgEdgeType = idx % 2 === 0 ? 'INCOMMENSURABLE_WITH' : 'RESONATES_WITH';
              addEdge({
                type: edgeType,
                from: mentioned[i],
                to: mentioned[j],
                status: 'editorial',
                evidence: [ev],
                warrant: `Paired in editorial confrontation "${item.cleanLabel}" (offsets ${ev.start}-${ev.end}).`,
                scope_note: `Editorial resemblance/tension across distinct traditions: to exceed resemblance, primary documentary evidence of direct reception or shared terminological lineage would need to be verified.`,
                layer: 'core_journal314'
              });
              discourseSequenceCore.push({ nodeId: mentioned[i], start: item.textStart, end: item.textEnd });
              discourseSequenceCore.push({ nodeId: mentioned[j], start: item.textStart, end: item.textEnd });
            }
          }
        });
      } else if (lower.includes('the five axioms')) {
        if (!isCanonicalContainer && seenSynthesisCanonical.has('five-axioms')) {
          registerDuplicate(containerTitle, 'Journal314 — All Seven Parts', 1 + child.children.length, child.textStart);
          continue;
        }
        seenSynthesisCanonical.add('five-axioms');
        const axiomsId = makeNodeId('position', 'the-five-axioms');
        upsertNode({
          id: axiomsId,
          type: 'position',
          label: child.cleanLabel,
          subtitle: 'Disciplined Nihiltheistic Commitments',
          layer: 'core_journal314',
          part_label: 'Cross-Part',
          chamber_label: '5. Recursive resonance',
          char_start: child.textStart,
          char_end: child.textEnd,
          heading_path: child.headingPath,
          metadata: { framework: 'five_axioms' }
        });
        addEdge({
          type: 'DEVELOPS',
          from: rootSourceNodeId,
          to: axiomsId,
          status: 'textual',
          evidence: [makeSpanEvidence(child)],
          layer: 'core_journal314'
        });
      } else if (lower.includes('the five-axis vω circuit') || lower.includes('five-axis')) {
        if (!isCanonicalContainer && seenSynthesisCanonical.has('five-axis-circuit')) {
          registerDuplicate(containerTitle, 'Journal314 — All Seven Parts', 6, child.textStart);
          continue;
        }
        seenSynthesisCanonical.add('five-axis-circuit');
        const circuitId = makeNodeId('concept', 'five-axis-vomega-circuit');
        upsertNode({
          id: circuitId,
          type: 'concept',
          label: child.cleanLabel,
          subtitle: 'Epistemic · Axiological · Ontological · Existential · Transcendent',
          layer: 'core_journal314',
          part_label: 'Cross-Part',
          chamber_label: '5. Recursive resonance',
          char_start: child.textStart,
          char_end: child.textEnd,
          heading_path: child.headingPath,
          metadata: { framework: 'vomega_circuit' }
        });
        const myIdx = container.children.indexOf(child);
        const axisNodes = child.children.length > 0
          ? child.children
          : container.children.slice(myIdx + 1, myIdx + 6).filter((sib) =>
              /^(Epistemic|Axiological|Ontological|Existential|Transcendent):/i.test(sib.cleanLabel)
            );
        axisNodes.forEach((ax) => {
          const axId = makeNodeId('distinction', ax.cleanLabel);
          upsertNode({
            id: axId,
            type: 'distinction',
            label: ax.cleanLabel,
            subtitle: 'vΩ Circuit Axis',
            layer: 'core_journal314',
            part_label: 'Cross-Part',
            chamber_label: '5. Recursive resonance',
            char_start: ax.textStart,
            char_end: ax.textEnd,
            heading_path: ax.headingPath,
            metadata: { framework: 'vomega_circuit' }
          });
          addEdge({
            type: 'DEFINES',
            from: circuitId,
            to: axId,
            status: 'textual',
            evidence: [makeSpanEvidence(ax)],
            layer: 'core_journal314'
          });
        });
      } else if (lower.includes('five urgent questions')) {
        if (!isCanonicalContainer && seenSynthesisCanonical.has('five-urgent-questions')) {
          registerDuplicate(containerTitle, 'Journal314 — All Seven Parts', 1 + child.children.length, child.textStart);
          continue;
        }
        seenSynthesisCanonical.add('five-urgent-questions');
        const uqId = makeNodeId('aporia', 'five-urgent-questions');
        upsertNode({
          id: uqId,
          type: 'aporia',
          label: child.cleanLabel,
          subtitle: 'Open editorial inquiry questions',
          layer: 'core_journal314',
          part_label: 'Cross-Part',
          chamber_label: '1. Onto-collapse',
          char_start: child.textStart,
          char_end: child.textEnd,
          heading_path: child.headingPath,
          metadata: { framework: 'urgent_questions', status: 'open' }
        });
        addEdge({
          type: 'DEVELOPS',
          from: rootSourceNodeId,
          to: uqId,
          status: 'textual',
          evidence: [makeSpanEvidence(child)],
          layer: 'core_journal314'
        });
      } else if (lower.includes('the five philosophical chambers')) {
        if (!isCanonicalContainer && seenSynthesisCanonical.has('five-chambers')) {
          registerDuplicate(containerTitle, 'Journal314 — All Seven Parts', 6, child.textStart);
          continue;
        }
        seenSynthesisCanonical.add('five-chambers');
        const chambersHubId = makeNodeId('concept', 'five-philosophical-chambers');
        upsertNode({
          id: chambersHubId,
          type: 'concept',
          label: child.cleanLabel,
          subtitle: 'Five phenomenological chambers of the Nihiltheistic inquiry',
          layer: 'core_journal314',
          part_label: 'Cross-Part',
          char_start: child.textStart,
          char_end: child.textEnd,
          heading_path: child.headingPath,
          metadata: { framework: 'chambers' }
        });
        const myIdx = container.children.indexOf(child);
        const chamberBullets = child.children.length > 0
          ? child.children
          : container.children.slice(myIdx + 1, myIdx + 6).filter((sib) => /^[1-5]\.\s+/.test(sib.cleanLabel));

        chamberBullets.forEach((chBullet) => {
          const chId = makeNodeId('concept', `chamber-${chBullet.cleanLabel}`);
          chamberIds.set(chBullet.cleanLabel, chId);
          upsertNode({
            id: chId,
            type: 'concept',
            label: chBullet.cleanLabel,
            subtitle: 'Philosophical Chamber',
            layer: 'core_journal314',
            part_label: 'Cross-Part',
            chamber_label: chBullet.cleanLabel,
            char_start: chBullet.textStart,
            char_end: chBullet.textEnd,
            heading_path: chBullet.headingPath,
            metadata: { framework: 'philosophical_chamber' }
          });
          addEdge({
            type: 'DEFINES',
            from: chambersHubId,
            to: chId,
            status: 'textual',
            evidence: [makeSpanEvidence(chBullet)],
            layer: 'core_journal314'
          });
        });
      }
    }
  };

  for (const root of roots) {
    const rLabel = root.cleanLabel;
    const rLower = rLabel.toLowerCase();

    // 1. 0. Orientation spine
    if (rLower.includes('nihiltheistic hypermarkmap')) {
      const orientBullet = root.children.find((c) => /0\.\s*orientation/i.test(c.cleanLabel)) || root;
      const orientId = makeNodeId('concept', '0-orientation');
      upsertNode({
        id: orientId,
        type: 'concept',
        label: orientBullet.cleanLabel,
        subtitle: 'Architectural orientation & structural grammar',
        layer: 'core_journal314',
        part_label: 'Orientation',
        chamber_label: '5. Recursive resonance',
        char_start: orientBullet.textStart,
        char_end: orientBullet.textEnd,
        heading_path: orientBullet.headingPath,
        metadata: { section: 'orientation' }
      });
      addEdge({
        type: 'DEFINES',
        from: rootSourceNodeId,
        to: orientId,
        status: 'textual',
        evidence: [makeSpanEvidence(orientBullet)],
        layer: 'core_journal314'
      });

      // Capture top-2 levels of Orientation architecture (keeps spine rich without leaf noise)
      for (const l1 of orientBullet.children) {
        const l1Id = makeNodeId('concept', `orient-${l1.cleanLabel}`);
        upsertNode({
          id: l1Id,
          type: 'concept',
          label: l1.cleanLabel,
          subtitle: 'Orientation Subsystem',
          layer: 'core_journal314',
          part_label: 'Orientation',
          chamber_label: '5. Recursive resonance',
          char_start: l1.textStart,
          char_end: l1.textEnd,
          heading_path: l1.headingPath,
          metadata: { section: 'orientation' }
        });
        addEdge({
          type: 'DEVELOPS',
          from: orientId,
          to: l1Id,
          status: 'textual',
          evidence: [makeSpanEvidence(l1)],
          layer: 'core_journal314'
        });

        for (const l2 of l1.children.slice(0, 12)) {
          const l2Id = makeNodeId('concept', `orient-${l1.cleanLabel}-${l2.cleanLabel}`);
          upsertNode({
            id: l2Id,
            type: 'concept',
            label: l2.cleanLabel,
            subtitle: l1.cleanLabel,
            layer: 'core_journal314',
            part_label: 'Orientation',
            chamber_label: '5. Recursive resonance',
            char_start: l2.textStart,
            char_end: l2.textEnd,
            heading_path: l2.headingPath,
            metadata: { section: 'orientation' }
          });
          addEdge({
            type: 'DEVELOPS',
            from: l1Id,
            to: l2Id,
            status: 'textual',
            evidence: [makeSpanEvidence(l2)],
            layer: 'core_journal314'
          });
        }
      }
      continue;
    }

    // 2. Thematic Cross-Cuts (T1, T2, T6, T13)
    if (rLower.includes('thematic cross-cuts')) {
      for (const themeBullet of root.children) {
        const tLabel = themeBullet.cleanLabel;
        const themeId = makeNodeId('concept', `crosscut-${tLabel}`);
        crossCutIds.set(tLabel, themeId);
        upsertNode({
          id: themeId,
          type: 'concept',
          label: tLabel,
          subtitle: 'Thematic Cross-Cut Axis',
          layer: 'core_journal314',
          part_label: 'Cross-Part',
          thematic_cross_cut: tLabel,
          chamber_label: tLabel.startsWith('T1')
            ? '1. Onto-collapse'
            : tLabel.startsWith('T2')
            ? '3. Subjective fracture'
            : tLabel.startsWith('T6')
            ? '4. Mystical exposure'
            : '5. Recursive resonance',
          char_start: themeBullet.textStart,
          char_end: themeBullet.textEnd,
          heading_path: themeBullet.headingPath,
          metadata: { section: 'thematic_cross_cuts', cross_cut: tLabel }
        });
        addEdge({
          type: 'DEFINES',
          from: rootSourceNodeId,
          to: themeId,
          status: 'textual',
          evidence: [makeSpanEvidence(themeBullet)],
          layer: 'core_journal314'
        });

        // Walk descendants of each cross-cut to connect cited voices and quotes
        const walkCrossCut = (node: AstBullet) => {
          for (const ch of node.children) {
            const mentionedVoices = findMentionedVoiceIds(ch.cleanLabel);
            for (const vId of mentionedVoices) {
              const vNode = nodesMap.get(vId);
              if (vNode && !vNode.thematic_cross_cut) {
                vNode.thematic_cross_cut = tLabel;
              }
              addEdge({
                type: 'EXPRESSES',
                from: vId,
                to: themeId,
                status: 'textual',
                evidence: [makeSpanEvidence(ch)],
                layer: 'core_journal314'
              });
              discourseSequenceCore.push({ nodeId: vId, start: ch.textStart, end: ch.textEnd });
              discourseSequenceCore.push({ nodeId: themeId, start: ch.textStart, end: ch.textEnd });
            }
            if (ch.isQuote) {
              const q = addVerifiedQuote(ch, 'core_journal314', themeId);
              if (q) {
                const qNodeId = q.id;
                upsertNode({
                  id: qNodeId,
                  type: 'quote',
                  label: ch.cleanLabel.slice(0, 96),
                  subtitle: `${tLabel} · Verified Quote`,
                  layer: 'core_journal314',
                  part_label: 'Cross-Part',
                  thematic_cross_cut: tLabel,
                  char_start: q.start,
                  char_end: q.end,
                  heading_path: q.heading_path,
                  metadata: {
                    quote_id: q.id,
                    excerpted_fragment: q.excerpted_fragment,
                    truncated_in_export: q.truncated_in_export
                  }
                });
                addEdge({
                  type: 'EXPRESSES',
                  from: qNodeId,
                  to: themeId,
                  status: 'textual',
                  evidence: [makeSpanEvidence(ch, q.id)],
                  layer: 'core_journal314'
                });
              }
            }
            walkCrossCut(ch);
          }
        };
        walkCrossCut(themeBullet);
      }
      continue;
    }

    // 3. Closing Reflections: Before and After
    if (rLower.includes('closing reflections: before and after')) {
      const crHubId = makeNodeId('position', 'closing-reflections-before-after');
      upsertNode({
        id: crHubId,
        type: 'position',
        label: rLabel,
        subtitle: 'Dialectical arc across Parts I–VII',
        layer: 'core_journal314',
        part_label: 'Cross-Part',
        chamber_label: '5. Recursive resonance',
        char_start: root.textStart,
        char_end: root.textEnd,
        heading_path: root.headingPath,
        metadata: { section: 'closing_reflections' }
      });
      for (const partItem of root.children) {
        const partMatch = partItem.cleanLabel.match(/^Part\s+(I|II|III|IV|V|VI|VII)\b/i);
        if (partMatch) {
          const partName = `Part ${partMatch[1].toUpperCase()}`;
          const posId = makeNodeId('position', `closing-reflection-${partName}`);
          upsertNode({
            id: posId,
            type: 'position',
            label: `Closing Reflection — ${partName}`,
            subtitle: 'Earlier vs. Revised reflection',
            layer: 'core_journal314',
            part_label: partName,
            chamber_label: '5. Recursive resonance',
            char_start: partItem.textStart,
            char_end: partItem.textEnd,
            heading_path: partItem.headingPath,
            metadata: { section: 'closing_reflections', part: partName }
          });
          addEdge({
            type: 'DEVELOPS',
            from: crHubId,
            to: posId,
            status: 'textual',
            evidence: [makeSpanEvidence(partItem)],
            layer: 'core_journal314'
          });
        }
      }
      continue;
    }

    // 4. Canonical "Journal314 — All Seven Parts"
    if (rLower.includes('all seven parts')) {
      let currentVoiceId: string | null = null;
      let currentVoiceNum: number | null = null;
      let currentPartLabel: string = 'Part I';
      let currentTradition: string | null = null;
      let currentChamber: string | null = null;
      let currentWorkId: string | null = null;

      for (const child of root.children) {
        const cLabel = child.cleanLabel;
        const voiceMatch = cLabel.match(/^(\d{1,2})\.\s+(.+)$/);
        if (voiceMatch && Number(voiceMatch[1]) >= 1 && Number(voiceMatch[1]) <= 53 && !/Onto-collapse|Axiological|Subjective fracture|Mystical exposure|Recursive resonance/i.test(cLabel)) {
          const vNum = Number(voiceMatch[1]);
          const vName = voiceMatch[2].trim();
          currentVoiceNum = vNum;
          currentPartLabel = resolvePartForVoiceNumber(vNum);
          currentTradition = VOICE_TRADITION_MAP[vNum] || 'Comparative Philosophy';
          currentChamber = VOICE_CHAMBER_MAP[vNum] || '1. Onto-collapse';

          let vId = voiceByNumber.get(vNum);
          if (!vId) {
            vId = makeNodeId('thinker', `${vNum}-${vName}`);
            voiceByNumber.set(vNum, vId);
            registerVoiceAlias(vName, vId);
          }
          const subEntry = voiceSubtitles.get(vName.toLowerCase());
          upsertNode({
            id: vId,
            type: 'thinker',
            label: `${vNum}. ${vName}`,
            subtitle: subEntry?.subtitle || `${currentPartLabel} · ${currentTradition}`,
            layer: 'core_journal314',
            part_label: currentPartLabel,
            tradition_label: currentTradition,
            chamber_label: currentChamber,
            char_start: child.textStart,
            char_end: child.textEnd,
            heading_path: child.headingPath,
            metadata: { voice_number: vNum, canonical_name: vName, part: currentPartLabel }
          });
          currentVoiceId = vId;
          currentWorkId = null;
          discourseSequenceCore.push({ nodeId: vId, start: child.textStart, end: child.textEnd });
          continue;
        }

        // Skip module/contents boilerplate headers
        if (/^(Contents|Module\s+[IVX]+|Introduction|Thematic routes|The method that|Six confrontations|The five axioms|The five-axis|Epistemic:|Axiological:|Ontological:|Existential:|Transcendent:|Five urgent|The five philosophical|1\.\s+Onto-collapse|2\.\s+Axiological|3\.\s+Subjective|4\.\s+Mystical|5\.\s+Recursive|The final apophatic|Source routes)/i.test(cLabel)) {
          continue;
        }

        // Otherwise, within a voice, a bullet with quote children (or text label) is a primary work (`txt:`)
        if (currentVoiceId && currentVoiceNum !== null) {
          const workId = makeNodeId('text', `${currentVoiceNum}-${cLabel}`);
          upsertNode({
            id: workId,
            type: 'text',
            label: cLabel,
            subtitle: `${currentPartLabel} · Primary Work`,
            layer: 'core_journal314',
            part_label: currentPartLabel,
            tradition_label: currentTradition,
            chamber_label: currentChamber,
            char_start: child.textStart,
            char_end: child.textEnd,
            heading_path: child.headingPath,
            metadata: { author_id: currentVoiceId, voice_number: currentVoiceNum }
          });
          currentWorkId = workId;

          addEdge({
            type: 'DEVELOPS',
            from: currentVoiceId,
            to: workId,
            status: 'textual',
            evidence: [makeSpanEvidence(child)],
            layer: 'core_journal314'
          });
          discourseSequenceCore.push({ nodeId: workId, start: child.textStart, end: child.textEnd });

          // Process all quote children under this work
          const processQuotes = (bullets: AstBullet[]) => {
            for (const qb of bullets) {
              if (qb.isQuote) {
                const dedupSig = `core|${currentVoiceId}|${qb.verbatimText.trim()}`;
                if (seenVoiceQuoteHashes.has(dedupSig)) {
                  registerDuplicate('Journal314 — All Seven Parts (inline repeat)', 'Canonical Voice Quote', 1, qb.textStart);
                  continue;
                }
                seenVoiceQuoteHashes.add(dedupSig);

                const quoteRec = addVerifiedQuote(qb, 'core_journal314', currentWorkId);
                if (quoteRec) {
                  const qNodeId = quoteRec.id;
                  // Detect cross-cut alignment from quote text
                  let matchedCrossCut: string | null = null;
                  for (const cc of CROSS_CUT_DEFINITIONS) {
                    if (cc.keywords.test(quoteRec.text)) {
                      matchedCrossCut = cc.label;
                      break;
                    }
                  }
                  upsertNode({
                    id: qNodeId,
                    type: 'quote',
                    label: qb.cleanLabel.slice(0, 96),
                    subtitle: `${cLabel} · Verified Quote`,
                    layer: 'core_journal314',
                    part_label: currentPartLabel,
                    tradition_label: currentTradition,
                    thematic_cross_cut: matchedCrossCut,
                    chamber_label: currentChamber,
                    char_start: quoteRec.start,
                    char_end: quoteRec.end,
                    heading_path: quoteRec.heading_path,
                    metadata: {
                      quote_id: quoteRec.id,
                      author_id: currentVoiceId,
                      work_id: currentWorkId,
                      excerpted_fragment: quoteRec.excerpted_fragment,
                      truncated_in_export: quoteRec.truncated_in_export
                    }
                  });
                  const ev = makeSpanEvidence(qb, quoteRec.id);
                  addEdge({
                    type: 'APPEARS_IN',
                    from: qNodeId,
                    to: workId,
                    status: 'textual',
                    evidence: [ev],
                    layer: 'core_journal314'
                  });
                  addEdge({
                    type: 'ATTRIBUTED_TO',
                    from: qNodeId,
                    to: currentVoiceId!,
                    status: 'textual',
                    evidence: [ev],
                    layer: 'core_journal314'
                  });
                  if (matchedCrossCut) {
                    const ccId = crossCutIds.get(matchedCrossCut);
                    if (ccId) {
                      addEdge({
                        type: 'EXPRESSES',
                        from: qNodeId,
                        to: ccId,
                        status: 'textual',
                        evidence: [ev],
                        layer: 'core_journal314'
                      });
                    }
                  }
                }
              }
              if (qb.children.length > 0) {
                processQuotes(qb.children);
              }
            }
          };
          processQuotes(child.children);
        }
      }

      // Extract canonical Six Confrontations, Five Axioms, vΩ Circuit, Urgent Questions, Five Chambers
      processConfrontationsAndFrameworks(root, true, rLabel);
      continue;
    }

    // 5. Duplicated standalone REN synthesis & Part I..VII sections -> deterministic subtree deduplication!
    if (
      rLower.includes('seven-part ren synthesis') ||
      /^journal314\s+—\s+part\s+(i|ii|iii|iv|v|vi|vii)\b/i.test(rLabel) ||
      rLower.includes('revised closing reflections') ||
      rLower.includes('passage and theme index') ||
      rLower.includes('part-framing') ||
      rLower.includes('revision-verification')
    ) {
      // Count descendants merged into canonical All Seven Parts / Closing Reflections
      const countDescendants = (b: AstBullet): number => {
        let total = 1;
        for (const ch of b.children) total += countDescendants(ch);
        return total;
      };
      const mergedCount = countDescendants(root);
      registerDuplicate(rLabel, 'Journal314 — All Seven Parts', mergedCount, root.textStart);
      continue;
    }

    // 6. Toggleable Wiki Vault Export layer (lines 8710..23566)
    if (rLower.includes('wiki vault export')) {
      const vaultHubId = makeNodeId('source', 'wiki-vault-export-layer');
      upsertNode({
        id: vaultHubId,
        type: 'source',
        label: 'Wiki Vault Export',
        subtitle: 'Obsidian Research Vault Layer (Toggleable)',
        layer: 'wiki_vault',
        part_label: 'Wiki Vault',
        char_start: root.textStart,
        char_end: root.textEnd,
        heading_path: root.headingPath,
        metadata: { layer_root: true }
      });

      const seenWikiLabels = new Set<string>();
      const wikiNodesByNorm = new Map<string, string>();
      let currentPageId: string = vaultHubId;
      let currentPageTitle = 'Wiki Vault Export';

      // Walk the Wiki Vault subtree deterministically
      const walkWiki = (bullets: AstBullet[], depthFromVault: number) => {
        for (const b of bullets) {
          const label = b.cleanLabel;
          if (!label || label.length < 2) continue;

          // Skip structural filler labels while still recursing into their children
          if (/^(Summary|Key Points|Insights|Connections|References|Overview|Introduction)$/i.test(label)) {
            walkWiki(b.children, depthFromVault + 1);
            continue;
          }

          // Extract [[wikilinks]] cleanly
          const wikilinks: string[] = [];
          const wlRegex = /\[\[([^|\]]+)(?:\|[^\]]+)?\]\]/g;
          let m: RegExpExecArray | null;
          while ((m = wlRegex.exec(b.verbatimText)) !== null) {
            const target = m[1].trim();
            if (target.length >= 2) wikilinks.push(target);
          }

          if (b.isQuote) {
            const dedupSig = `wiki|${b.verbatimText.trim()}`;
            if (seenWikiLabels.has(dedupSig)) {
              registerDuplicate('Wiki Vault Export', 'Wiki Vault Quote', 1, b.textStart);
              continue;
            }
            seenWikiLabels.add(dedupSig);
            const q = addVerifiedQuote(b, 'wiki_vault', currentPageId);
            if (q) {
              upsertNode({
                id: q.id,
                type: 'quote',
                label: label.slice(0, 96),
                subtitle: `${currentPageTitle} · Vault Quote`,
                layer: 'wiki_vault',
                part_label: 'Wiki Vault',
                char_start: q.start,
                char_end: q.end,
                heading_path: q.heading_path,
                metadata: {
                  quote_id: q.id,
                  excerpted_fragment: q.excerpted_fragment,
                  truncated_in_export: q.truncated_in_export
                }
              });
              addEdge({
                type: 'APPEARS_IN',
                from: q.id,
                to: currentPageId,
                status: 'textual',
                evidence: [makeSpanEvidence(b, q.id)],
                layer: 'wiki_vault'
              });
            }
            continue;
          }

          // Top-level vault page or concept heading
          if (depthFromVault <= 1 && !/^(Interestingness|Feasibility|Novelty):/i.test(label)) {
            const norm = label.toLowerCase();
            if (seenWikiLabels.has(`page|${norm}`)) {
              registerDuplicate('Wiki Vault Export', `Vault Page: ${label}`, 1, b.textStart);
              currentPageId = wikiNodesByNorm.get(norm) || currentPageId;
              currentPageTitle = label;
            } else {
              seenWikiLabels.add(`page|${norm}`);
              const nodeType: KgNodeType = /\?$/.test(label)
                ? 'aporia'
                : label.length > 72
                ? 'position'
                : 'concept';
              const pageId = makeNodeId(nodeType, `wiki-${label}`);
              wikiNodesByNorm.set(norm, pageId);
              upsertNode({
                id: pageId,
                type: nodeType,
                label: label.slice(0, 110),
                subtitle: 'Wiki Vault Note',
                layer: 'wiki_vault',
                part_label: 'Wiki Vault',
                char_start: b.textStart,
                char_end: b.textEnd,
                heading_path: b.headingPath,
                metadata: { wiki_page: true }
              });
              currentPageId = pageId;
              currentPageTitle = label;
              addEdge({
                type: 'DEVELOPS',
                from: vaultHubId,
                to: pageId,
                status: 'textual',
                evidence: [makeSpanEvidence(b)],
                layer: 'wiki_vault'
              });
              discourseSequenceWiki.push({ nodeId: pageId, start: b.textStart, end: b.textEnd });
            }
          }

          // Link [[wikilinks]] to canonical thinkers/concepts or vault terms
          for (const wl of wikilinks) {
            const wlNorm = wl.toLowerCase().trim();
            let targetId =
              voiceByAlias.get(wlNorm) ||
              conceptByNorm.get(wlNorm) ||
              wikiNodesByNorm.get(wlNorm);

            if (!targetId) {
              targetId = makeNodeId('term', `wiki-term-${wl}`);
              wikiNodesByNorm.set(wlNorm, targetId);
              upsertNode({
                id: targetId,
                type: 'term',
                label: wl,
                subtitle: 'Wiki Vault Wikilink Term',
                layer: 'wiki_vault',
                part_label: 'Wiki Vault',
                char_start: b.textStart,
                char_end: b.textEnd,
                heading_path: b.headingPath,
                metadata: { wikilink: true }
              });
            }

            if (targetId !== currentPageId) {
              const ev = makeSpanEvidence(b);
              addEdge({
                type: 'RESONATES_WITH',
                from: currentPageId,
                to: targetId,
                status: 'editorial',
                evidence: [ev],
                warrant: `Vault [[${wl}]] connection recorded under "${currentPageTitle}" (offsets ${ev.start}-${ev.end}).`,
                scope_note: `Wikilink cross-reference in Obsidian vault note: requires primary-text verification to distinguish thematic resonance from direct textual dependence.`,
                layer: 'wiki_vault'
              });
              discourseSequenceWiki.push({ nodeId: targetId, start: b.textStart, end: b.textEnd });
            }
          }

          // Recurse bounded to keep vault parsing crisp and focused on conceptual structure
          if (b.children.length > 0 && depthFromVault < 3) {
            walkWiki(b.children, depthFromVault + 1);
          }
        }
      };
      walkWiki(root.children, 0);
      continue;
    }

    // Fallback for any general uploaded Markmap / Markdown document outside Journal314 headings
    const genericId = makeNodeId('concept', `section-${rLabel}`);
    upsertNode({
      id: genericId,
      type: 'concept',
      label: rLabel.slice(0, 110),
      subtitle: 'Ingested Markmap Section',
      layer: 'core_journal314',
      part_label: 'Uploaded Corpus',
      char_start: root.textStart,
      char_end: root.textEnd,
      heading_path: root.headingPath,
      metadata: { uploaded_section: true }
    });
    addEdge({
      type: 'DEVELOPS',
      from: rootSourceNodeId,
      to: genericId,
      status: 'textual',
      evidence: [makeSpanEvidence(root)],
      layer: 'core_journal314'
    });

    const walkGeneric = (parentId: string, bullets: AstBullet[], depth: number) => {
      for (const b of bullets) {
        if (b.isQuote) {
          const q = addVerifiedQuote(b, 'core_journal314', parentId);
          if (q) {
            upsertNode({
              id: q.id,
              type: 'quote',
              label: b.cleanLabel.slice(0, 96),
              subtitle: 'Verified Quote',
              layer: 'core_journal314',
              part_label: 'Uploaded Corpus',
              char_start: q.start,
              char_end: q.end,
              heading_path: q.heading_path,
              metadata: { quote_id: q.id, excerpted_fragment: q.excerpted_fragment }
            });
            addEdge({
              type: 'APPEARS_IN',
              from: q.id,
              to: parentId,
              status: 'textual',
              evidence: [makeSpanEvidence(b, q.id)],
              layer: 'core_journal314'
            });
          }
        } else if (depth < 3 && b.cleanLabel.length >= 2) {
          const childId = makeNodeId(b.cleanLabel.endsWith('?') ? 'aporia' : 'concept', `sec-${b.cleanLabel}`);
          upsertNode({
            id: childId,
            type: b.cleanLabel.endsWith('?') ? 'aporia' : 'concept',
            label: b.cleanLabel.slice(0, 110),
            subtitle: 'Markmap Branch',
            layer: 'core_journal314',
            part_label: 'Uploaded Corpus',
            char_start: b.textStart,
            char_end: b.textEnd,
            heading_path: b.headingPath,
            metadata: { uploaded_section: true }
          });
          addEdge({
            type: 'DEVELOPS',
            from: parentId,
            to: childId,
            status: 'textual',
            evidence: [makeSpanEvidence(b)],
            layer: 'core_journal314'
          });
          discourseSequenceCore.push({ nodeId: childId, start: b.textStart, end: b.textEnd });
          walkGeneric(childId, b.children, depth + 1);
        }
      }
    };
    walkGeneric(genericId, root.children, 1);
  }

  // Link each voice to its assigned Philosophical Chamber (editorial classification)
  for (const [vNum, vId] of voiceByNumber.entries()) {
    const chLabel = VOICE_CHAMBER_MAP[vNum];
    const chId = chLabel ? chamberIds.get(chLabel) : undefined;
    const vNode = nodesMap.get(vId);
    if (chId && vNode) {
      addEdge({
        type: 'RESONATES_WITH',
        from: vId,
        to: chId,
        status: 'editorial',
        evidence: [
          {
            source_id: sourceId,
            start: vNode.char_start,
            end: vNode.char_end,
            quote_id: null,
            verified: vNode.char_end > vNode.char_start,
            heading_path: vNode.heading_path
          }
        ],
        warrant: `Chamber alignment assigned via Journal314 five-chamber taxonomy (${chLabel}).`,
        scope_note: `Interpretive chamber placement for comparative reading; does not assert the thinker adopted Nihiltheism's chamber vocabulary.`,
        layer: 'core_journal314'
      });
    }
  }

  // --------------------------------------------------------------------------
  // Pass C: Build Layer B Moving-Window Discourse Co-occurrence (window = 6)
  // --------------------------------------------------------------------------
  const buildLayerB = (
    seq: Array<{ nodeId: string; start: number; end: number }>,
    layer: KgLayerTag
  ): KgDiscourseEdgeRecord[] => {
    const pairCounts = new Map<string, { a: string; b: string; weight: number; spans: Array<{ start: number; end: number }> }>();
    for (let i = 0; i < seq.length; i++) {
      const cur = seq[i];
      const maxJ = Math.min(seq.length, i + DISCOURSE_WINDOW_SIZE);
      for (let j = i + 1; j < maxJ; j++) {
        const nxt = seq[j];
        if (cur.nodeId === nxt.nodeId) continue;
        const [a, b] = cur.nodeId < nxt.nodeId ? [cur.nodeId, nxt.nodeId] : [nxt.nodeId, cur.nodeId];
        const key = `${a}|${b}`;
        let entry = pairCounts.get(key);
        if (!entry) {
          entry = { a, b, weight: 0, spans: [] };
          pairCounts.set(key, entry);
        }
        entry.weight += 1;
        if (entry.spans.length < 3) {
          entry.spans.push({ start: cur.start, end: nxt.end > cur.start ? nxt.end : cur.end });
        }
      }
    }

    const edges: KgDiscourseEdgeRecord[] = [];
    for (const entry of pairCounts.values()) {
      edges.push({
        id: `b:${sha256(`${entry.a}|${entry.b}|${layer}`).slice(0, 16)}`,
        source_id: sourceId,
        from: entry.a,
        to: entry.b,
        window_size: DISCOURSE_WINDOW_SIZE,
        weight: entry.weight,
        label: 'Co-occurrence (not assertion)',
        layer,
        sample_spans: entry.spans,
        schema: KG_SCHEMA_VERSION
      });
    }
    edges.sort((x, y) => y.weight - x.weight || x.id.localeCompare(y.id));
    return edges.slice(0, 800);
  };

  const discourseEdges: KgDiscourseEdgeRecord[] = [
    ...buildLayerB(discourseSequenceCore, 'core_journal314'),
    ...buildLayerB(discourseSequenceWiki, 'wiki_vault')
  ];

  // --------------------------------------------------------------------------
  // Pass D: Structural Analytics (Degree, Brandes Betweenness, Clustering,
  //         Modularity Communities @ RESOLUTION=1.0, Brokers, Gaps, Bias)
  // --------------------------------------------------------------------------
  const nodesArray = Array.from(nodesMap.values());
  const edgesArray = Array.from(edgesMap.values());
  const quotesArray = Array.from(quotesMap.values());

  const insights = computeStructuralAnalytics(nodesArray, edgesArray, 1, 1);

  return {
    source_id: sourceId,
    sha256: contentHash,
    nodes: nodesArray,
    quotes: quotesArray,
    edges: edgesArray,
    discourse_edges: discourseEdges,
    insights,
    duplicate_occurrences_merged: duplicateOccurrencesMerged,
    duplicate_subtrees: Array.from(duplicateSubtreeCounter.values()).sort(
      (a, b) => b.merged_occurrences - a.merged_occurrences
    ),
    rejected_edges_count: rejectedEdgesCount,
    unverified_quotes_count: unverifiedQuotesCount
  };
}

// ============================================================================
// Deterministic Structural Reading Engine (Infranodus Lineage)
// ============================================================================

export function computeStructuralAnalytics(
  nodes: KgNodeRecord[],
  edges: KgEdgeRecord[],
  sourcesCompiled: number,
  sourcesTotal: number
): KgStructuralInsights {
  // Compute metrics over structural backbone (non-quote nodes + edges, plus full degree counts)
  const fullDegree = new Map<string, number>();
  for (const n of nodes) fullDegree.set(n.id, 0);
  for (const e of edges) {
    fullDegree.set(e.from, (fullDegree.get(e.from) || 0) + 1);
    fullDegree.set(e.to, (fullDegree.get(e.to) || 0) + 1);
  }

  // Structural graph excludes quote leaves for tractable Brandes O(VE) & clean community detection
  const backboneNodes = nodes.filter((n) => n.type !== 'quote');
  const backboneIds = new Set(backboneNodes.map((n) => n.id));
  const adj = new Map<string, Set<string>>();
  for (const n of backboneNodes) adj.set(n.id, new Set());
  for (const e of edges) {
    if (backboneIds.has(e.from) && backboneIds.has(e.to) && e.from !== e.to) {
      adj.get(e.from)!.add(e.to);
      adj.get(e.to)!.add(e.from);
    }
  }

  // Deterministic node ordering for Brandes & Louvain
  const sortedIds = backboneNodes.map((n) => n.id).sort();
  const N = sortedIds.length;
  const idToIdx = new Map<string, number>();
  for (let i = 0; i < N; i++) idToIdx.set(sortedIds[i], i);

  const adjIdx: number[][] = new Array(N);
  for (let i = 0; i < N; i++) {
    const nbrs = adj.get(sortedIds[i]);
    const list: number[] = [];
    if (nbrs) {
      for (const nid of nbrs) {
        const idx = idToIdx.get(nid);
        if (idx !== undefined) list.push(idx);
      }
    }
    adjIdx[i] = list;
  }

  const betweennessArr = new Float64Array(N);
  const pivotLimit = N > 1500 ? 180 : 450;
  const brandesIndices: number[] =
    N <= pivotLimit
      ? Array.from({ length: N }, (_, i) => i)
      : Array.from({ length: N }, (_, i) => i)
          .sort((a, b) => (adjIdx[b].length - adjIdx[a].length) || (a - b))
          .slice(0, pivotLimit);

  const dist = new Int32Array(N);
  const sigma = new Float64Array(N);
  const delta = new Float64Array(N);
  const queue = new Int32Array(N);
  const stack = new Int32Array(N);
  const pred: number[][] = new Array(N);
  for (let i = 0; i < N; i++) pred[i] = [];

  for (const s of brandesIndices) {
    dist.fill(-1);
    sigma.fill(0);
    delta.fill(0);
    let stackTop = 0;
    let qHead = 0;
    let qTail = 0;

    dist[s] = 0;
    sigma[s] = 1;
    queue[qTail++] = s;

    while (qHead < qTail) {
      const v = queue[qHead++];
      stack[stackTop++] = v;
      const dV = dist[v];
      const nextDist = dV + 1;
      const nbrs = adjIdx[v];
      for (let i = 0; i < nbrs.length; i++) {
        const w = nbrs[i];
        const dW = dist[w];
        if (dW < 0) {
          dist[w] = nextDist;
          queue[qTail++] = w;
          pred[w].length = 0;
          pred[w].push(v);
          sigma[w] = sigma[v];
        } else if (dW === nextDist) {
          sigma[w] += sigma[v];
          pred[w].push(v);
        }
      }
    }

    while (stackTop > 0) {
      const w = stack[--stackTop];
      const sigmaW = sigma[w] || 1;
      const coeffBase = (1 + delta[w]) / sigmaW;
      const preds = pred[w];
      for (let i = 0; i < preds.length; i++) {
        const v = preds[i];
        delta[v] += sigma[v] * coeffBase;
      }
      if (w !== s) {
        betweennessArr[w] += delta[w];
      }
      preds.length = 0;
    }
  }

  const betweenness = new Map<string, number>();
  for (let i = 0; i < N; i++) {
    betweenness.set(sortedIds[i], betweennessArr[i]);
  }

  // Normalize undirected Brandes betweenness to [0, 1]
  const normFactor = N > 2 ? (N - 1) * (N - 2) : 1;
  const sampleScale = brandesIndices.length > 0 ? N / brandesIndices.length : 1;

  // Local clustering coefficient (fast capped neighbor scan for ultra-high-degree hubs)
  const clustering = new Map<string, number>();
  for (const v of sortedIds) {
    const nbrs = Array.from(adj.get(v) || []);
    const k = nbrs.length;
    if (k < 2) {
      clustering.set(v, 0);
      continue;
    }
    if (k > 250) {
      // Exact triangle count on top-250 highest-degree neighbors to keep O(1) bound on hub nodes
      const sub = nbrs.slice(0, 250);
      let triangles = 0;
      for (let i = 0; i < sub.length; i++) {
        const setI = adj.get(sub[i])!;
        for (let j = i + 1; j < sub.length; j++) {
          if (setI.has(sub[j])) triangles++;
        }
      }
      clustering.set(v, (2 * triangles) / (sub.length * (sub.length - 1)));
      continue;
    }
    let triangles = 0;
    for (let i = 0; i < k; i++) {
      const setI = adj.get(nbrs[i])!;
      for (let j = i + 1; j < k; j++) {
        if (setI.has(nbrs[j])) triangles++;
      }
    }
    clustering.set(v, (2 * triangles) / (k * (k - 1)));
  }

  // Deterministic Greedy Modularity Optimization (Louvain Phase 1 @ RESOLUTION = 1.0)
  let totalEdgeWeight2m = 0;
  const kNode = new Map<string, number>();
  for (const v of sortedIds) {
    const deg = adj.get(v)!.size;
    kNode.set(v, deg);
    totalEdgeWeight2m += deg;
  }

  const commOf = new Map<string, number>();
  const commSumTot = new Map<number, number>();
  sortedIds.forEach((v, idx) => {
    commOf.set(v, idx);
    commSumTot.set(idx, kNode.get(v) || 0);
  });

  if (totalEdgeWeight2m > 0) {
    const m2 = totalEdgeWeight2m;
    for (let pass = 0; pass < 12; pass++) {
      let moved = false;
      for (const v of sortedIds) {
        const ki = kNode.get(v) || 0;
        if (ki === 0) continue;
        const origComm = commOf.get(v)!;
        const nbrComms = new Map<number, number>();
        for (const u of adj.get(v)!) {
          const c = commOf.get(u)!;
          nbrComms.set(c, (nbrComms.get(c) || 0) + 1);
        }

        // Temporarily remove v from origComm
        commSumTot.set(origComm, (commSumTot.get(origComm) || 0) - ki);

        let bestComm = origComm;
        let bestGain = 0;
        const candidateComms = Array.from(nbrComms.keys()).sort((a, b) => a - b);
        for (const c of candidateComms) {
          const kIn = nbrComms.get(c) || 0;
          const sumTot = commSumTot.get(c) || 0;
          const gain = kIn - (MODULARITY_RESOLUTION * sumTot * ki) / m2;
          if (gain > bestGain + 1e-9) {
            bestGain = gain;
            bestComm = c;
          }
        }

        commOf.set(v, bestComm);
        commSumTot.set(bestComm, (commSumTot.get(bestComm) || 0) + ki);
        if (bestComm !== origComm) moved = true;
      }
      if (!moved) break;
    }
  }

  // Renumber communities cleanly 0..K-1 sorted by descending size
  const rawGroups = new Map<number, string[]>();
  for (const v of sortedIds) {
    const c = commOf.get(v)!;
    if (!rawGroups.has(c)) rawGroups.set(c, []);
    rawGroups.get(c)!.push(v);
  }
  const sortedGroups = Array.from(rawGroups.values()).sort(
    (a, b) => b.length - a.length || a[0].localeCompare(b[0])
  );
  const finalCommByNode = new Map<string, number>();
  sortedGroups.forEach((members, idx) => {
    for (const id of members) finalCommByNode.set(id, idx);
  });

  // Compute modularity Q
  let modularityQ = 0;
  if (totalEdgeWeight2m > 0) {
    const commInternal = new Map<number, number>();
    const commTot = new Map<number, number>();
    for (const v of sortedIds) {
      const c = finalCommByNode.get(v)!;
      commTot.set(c, (commTot.get(c) || 0) + (kNode.get(v) || 0));
      for (const u of adj.get(v)!) {
        if (finalCommByNode.get(u) === c) {
          commInternal.set(c, (commInternal.get(c) || 0) + 1);
        }
      }
    }
    for (const [c, tot] of commTot.entries()) {
      const internal = commInternal.get(c) || 0;
      modularityQ += internal / totalEdgeWeight2m - Math.pow(tot / totalEdgeWeight2m, 2);
    }
  }

  // Write metrics back onto KgNodeRecord objects (including quotes inheriting parent community)
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const quoteParentMap = new Map<string, string>();
  for (const e of edges) {
    if (e.type === 'APPEARS_IN' || e.type === 'ATTRIBUTED_TO') {
      if (!quoteParentMap.has(e.from)) quoteParentMap.set(e.from, e.to);
    }
  }

  for (const n of nodes) {
    n.degree = fullDegree.get(n.id) || 0;
    if (backboneIds.has(n.id)) {
      const rawB = (betweenness.get(n.id) || 0) * sampleScale;
      n.betweenness = Number(Math.min(1, rawB / normFactor).toFixed(6));
      n.clustering = Number((clustering.get(n.id) || 0).toFixed(4));
      n.community_id = finalCommByNode.get(n.id) ?? 0;
    } else {
      n.betweenness = 0;
      n.clustering = 0;
      const parentId = quoteParentMap.get(n.id);
      n.community_id = parentId && finalCommByNode.has(parentId) ? finalCommByNode.get(parentId)! : 0;
    }
  }

  // Build Community Summaries (top 18 non-trivial communities)
  const communities: KgCommunityRecord[] = sortedGroups.slice(0, 18).map((members, cIdx) => {
    const memberNodes = members.map((id) => nodeById.get(id)!).filter(Boolean);
    const ranked = [...memberNodes].sort((a, b) => b.degree - a.degree || a.label.localeCompare(b.label));
    const topNodes = ranked.slice(0, 3).map((n) => ({
      id: n.id,
      label: n.label,
      type: n.type,
      degree: n.degree
    }));

    const partCounts = new Map<string, number>();
    const tradCounts = new Map<string, number>();
    for (const m of memberNodes) {
      if (m.part_label) partCounts.set(m.part_label, (partCounts.get(m.part_label) || 0) + 1);
      if (m.tradition_label) tradCounts.set(m.tradition_label, (tradCounts.get(m.tradition_label) || 0) + 1);
    }
    const dominantPart = Array.from(partCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const dominantTrad = Array.from(tradCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const labelLead = topNodes[0]?.label || `Community ${cIdx + 1}`;

    return {
      community_id: cIdx,
      label: `C${cIdx + 1} · ${labelLead.slice(0, 32)}`,
      size: memberNodes.length,
      top_nodes: topNodes,
      dominant_part: dominantPart,
      dominant_tradition: dominantTrad
    };
  });

  // Top-12 Brokerage Bridge Nodes (high betweenness linking >= 2 communities)
  const brokers: KgBrokerRecord[] = backboneNodes
    .filter((n) => n.betweenness > 0)
    .sort((a, b) => b.betweenness - a.betweenness || b.degree - a.degree)
    .slice(0, 12)
    .map((bNode) => {
      const nbrs = Array.from(adj.get(bNode.id) || []);
      const bridgedSet = new Set<number>();
      const byComm = new Map<number, KgNodeRecord[]>();
      for (const nid of nbrs) {
        const c = finalCommByNode.get(nid);
        const target = nodeById.get(nid);
        if (c !== undefined && target) {
          bridgedSet.add(c);
          if (!byComm.has(c)) byComm.set(c, []);
          byComm.get(c)!.push(target);
        }
      }
      const commList = Array.from(bridgedSet).sort((a, b) => a - b);
      const bridgePaths: KgBrokerRecord['bridge_paths'] = [];
      for (let i = 0; i < commList.length && bridgePaths.length < 3; i++) {
        for (let j = i + 1; j < commList.length && bridgePaths.length < 3; j++) {
          const left = byComm.get(commList[i])![0];
          const right = byComm.get(commList[j])![0];
          if (left && right) {
            bridgePaths.push({
              from_id: left.id,
              from_label: left.label,
              via_id: bNode.id,
              via_label: bNode.label,
              to_id: right.id,
              to_label: right.label
            });
          }
        }
      }
      return {
        node_id: bNode.id,
        label: bNode.label,
        type: bNode.type,
        community_id: bNode.community_id ?? 0,
        betweenness: bNode.betweenness,
        degree: bNode.degree,
        bridged_communities: commList,
        bridge_paths: bridgePaths
      };
    });

  // Structural Holes ("Gaps": pairs of large communities with 0 or 1 direct Layer A bridge)
  const commBridgeCounts = new Map<string, number>();
  for (const e of edges) {
    if (!backboneIds.has(e.from) || !backboneIds.has(e.to)) continue;
    const ca = finalCommByNode.get(e.from);
    const cb = finalCommByNode.get(e.to);
    if (ca === undefined || cb === undefined || ca === cb) continue;
    const key = ca < cb ? `${ca}|${cb}` : `${cb}|${ca}`;
    commBridgeCounts.set(key, (commBridgeCounts.get(key) || 0) + 1);
  }

  const candidateComms = communities.filter((c) => c.size >= 4 && c.top_nodes.length > 0).slice(0, 10);
  const structuralHoles: KgStructuralHoleRecord[] = [];
  for (let i = 0; i < candidateComms.length; i++) {
    for (let j = i + 1; j < candidateComms.length; j++) {
      const ca = candidateComms[i];
      const cb = candidateComms[j];
      const key = `${ca.community_id}|${cb.community_id}`;
      const bridges = commBridgeCounts.get(key) || 0;
      if (bridges <= 1) {
        const anchorA = ca.top_nodes[0];
        const anchorB = cb.top_nodes[0];
        const gapScore = Number(((ca.size * cb.size) / Math.max(1, (bridges + 1) * 20)).toFixed(2));
        const kwA = anchorA.label.replace(/^\d+\.\s+/, '').split(/[\s—:]+/).slice(0, 2).join(' ');
        const kwB = anchorB.label.replace(/^\d+\.\s+/, '').split(/[\s—:]+/).slice(0, 2).join(' ');
        structuralHoles.push({
          id: `gap:${ca.community_id}-${cb.community_id}`,
          community_a: ca.community_id,
          community_a_label: ca.label,
          community_b: cb.community_id,
          community_b_label: cb.label,
          anchor_a_id: anchorA.id,
          anchor_a_label: anchorA.label,
          anchor_b_id: anchorB.id,
          anchor_b_label: anchorB.label,
          existing_bridges: bridges,
          gap_score: gapScore,
          question: `What textual passage, if any, tests a bridge between "${anchorA.label}" (${ca.label}) and "${anchorB.label}" (${cb.label})?`,
          test_query: `${kwA} ${kwB}`.trim(),
          is_question_not_claim: true
        });
      }
    }
  }
  structuralHoles.sort((a, b) => b.gap_score - a.gap_score);

  // Coverage & Computational Over-Attention Bias Report
  const conceptualNodes = backboneNodes.filter((n) => n.type !== 'source');
  const totalDegSum = conceptualNodes.reduce((acc, n) => acc + n.degree, 0) || 1;
  const topConcepts = [...conceptualNodes]
    .sort((a, b) => b.degree - a.degree || a.label.localeCompare(b.label))
    .slice(0, 10)
    .map((n) => ({
      id: n.id,
      label: n.label,
      degree: n.degree,
      share_pct: Number(((n.degree / totalDegSum) * 100).toFixed(2))
    }));
  const top3ConcentrationPct = Number(
    topConcepts.slice(0, 3).reduce((acc, c) => acc + c.share_pct, 0).toFixed(2)
  );

  const tradMap = new Map<string, number>();
  const partMap = new Map<string, number>();
  for (const n of backboneNodes) {
    if (n.tradition_label) tradMap.set(n.tradition_label, (tradMap.get(n.tradition_label) || 0) + 1);
    if (n.part_label) partMap.set(n.part_label, (partMap.get(n.part_label) || 0) + 1);
  }

  const coverageBias: KgCoverageBiasReport = {
    sources_compiled: sourcesCompiled,
    sources_total: sourcesTotal,
    top_concepts: topConcepts,
    top3_concentration_pct: top3ConcentrationPct,
    over_attention_warning: top3ConcentrationPct >= 18,
    tradition_distribution: Array.from(tradMap.entries())
      .map(([tradition, count]) => ({ tradition, count }))
      .sort((a, b) => b.count - a.count),
    part_distribution: Array.from(partMap.entries())
      .map(([part, count]) => ({ part, count }))
      .sort((a, b) => b.count - a.count)
  };

  return {
    resolution: MODULARITY_RESOLUTION,
    modularity_score: Number(modularityQ.toFixed(4)),
    brokers,
    communities,
    structural_holes: structuralHoles.slice(0, 10),
    coverage_bias: coverageBias
  };
}

/**
 * Centralized Scholarly Presentation Dictionary & LoD-Safe Title Hydrator
 * (src/utils/scholarlyLabels.ts)
 *
 * Keeps all human-facing philosophical labels, relationship formatters,
 * authority statuses, reasoning tiers, tooltips, fragment cleaners, mineral
 * palette tokens, and 3-tier LoD-safe title hydration strictly in the frontend
 * presentation layer without altering backend SQLite or /api/kg/* contracts.
 */

import { useEffect, useMemo, useState } from 'react';

// ============================================================================
// 1. Unified Smoky Gunmetal & Mineral Palette (React UI + Canvas 2D / WebGL)
// ============================================================================

export const MINERAL_CANVAS_PALETTE = {
  backdrop: '#111317',
  panelGlass: 'rgba(24, 27, 32, 0.88)',
  panelSolid: '#181B20',
  surfaceElevated: '#22262E',
  surfaceInteractive: '#262B35',
  surfaceActive: '#2E3440',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderActive: 'rgba(255, 255, 255, 0.18)',

  textPrimary: '#E6E8EC',
  textSecondary: '#949BA8',
  textMuted: '#6E7583',

  // Mineral node accents (zero purple/violet/magenta/indigo/neon-cyan)
  thinker: '#cbd5e1',
  primaryText: '#7e97b0',
  concept: '#a3adb8',
  position: '#b59a72',
  aporia: '#c89b54',
  defeater: '#b85c5c',
  tradition: '#6d9b85',
  synthesis: '#dde4ee',
  outerLeaf: '#708096',

  // Canvas edges
  edgeRest: 'rgba(148, 155, 168, 0.22)',
  edgeResting: 'rgba(148, 155, 168, 0.22)',
  edgeHover: 'rgba(230, 232, 236, 0.72)',
  edgeDimmed: 'rgba(148, 155, 168, 0.07)',
  edgeInferential: 'rgba(126, 151, 176, 0.48)',
  edgeEditorial: 'rgba(181, 154, 114, 0.52)',
  edgeDisputed: '#c89b54',
  edgeDefeater: '#b85c5c',
  edgeCooccurrence: 'rgba(148, 155, 168, 0.28)',

  // Leaf states
  leafHover: '#E6E8EC',
  leafResting: '#708096',

  // Canvas readable label pills
  labelBackdrop: 'rgba(17, 19, 23, 0.88)',
  labelStroke: 'rgba(255, 255, 255, 0.10)',
  labelPillBg: 'rgba(17, 19, 23, 0.88)',
  labelPillBorder: 'rgba(255, 255, 255, 0.10)',
} as const;

export const CANONICAL_NIHILTHEISM_LEXICON = {
  tabTestimonies: 'Testimonies',
  tabEmergentLogos: 'Emergent Logos',
  tabApophaticAnchors: 'Apophatic Anchors',
  tabDensification: 'Densification',
  testimoniesSubtitle: 'Direct phenomenological testimonies and cross-corpus resonances.',
  trajectoryThread: 'Trajectory Thread',
  attested: 'Attested',
  concealUnresolved: 'Conceal Unresolved Nodes',
  centerNode: 'Center Node',
  engageInquiry: 'Engage Inquiry',
  primaryTestimony: 'Primary Testimony',
  corpusCoordinates: 'Corpus Coordinates',
} as const;

export type NihiltheismModalityTag =
  | 'Worldly Nihilism'
  | 'Transcendent Nihilism'
  | 'Apophatic Imperative'
  | 'Purgatorial Fire'
  | 'Emergent Logos';

// ============================================================================
// 2. Plain-English Philosophical Vocabulary Formatters
// ============================================================================

const NODE_ROLE_MAP: Record<string, string> = {
  thinker: 'Thinker',
  author: 'Thinker',
  text: 'Primary Text',
  primary_text: 'Primary Text',
  edition: 'Edition',
  source: 'Source Document',
  document: 'Source Document',
  quote: 'Source Quotation',
  blockquote: 'Source Quotation',
  concept: 'Concept',
  term: 'Technical Term',
  position: 'Position',
  argument: 'Argument',
  claim: 'Claim',
  objection: 'Counterargument',
  aporia: 'Aporia / Paradox',
  paradox: 'Aporia / Paradox',
  tradition: 'Tradition',
  distinction: 'Synthesis',
  synthesis: 'Synthesis',
  revision: 'Revision',
  insight: 'Synthesis',
  root: 'Core Framework',
  cosmos: 'Core Framework',
  domain: 'Major Theme',
  category: 'Theme',
  section: 'Section',
  heading: 'Section',
  list_item: 'Note',
  leaf: 'Note',
  orphan: 'Unlinked Note',
  code: 'Formal Note',
  structural: 'Section',
  conceptual: 'Concept',
  evidence: 'Source Passage',
  tension: 'Tension',
  unverified_placeholder: 'Open Question',
  community: 'Theme Cluster',
};

export function formatNodeRole(rawType?: string | null): string {
  if (!rawType) return 'Note';
  const normalized = String(rawType).trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (NODE_ROLE_MAP[normalized]) return NODE_ROLE_MAP[normalized];

  // Check partial semantic cues for compound stage/group names
  if (normalized.includes('thinker') || normalized.includes('voice')) return 'Thinker';
  if (normalized.includes('aporia') || normalized.includes('paradox')) return 'Aporia / Paradox';
  if (normalized.includes('quote') || normalized.includes('citation')) return 'Source Quotation';
  if (normalized.includes('tradition')) return 'Tradition';
  if (normalized.includes('distinction') || normalized.includes('synthesis')) return 'Synthesis';
  if (normalized.includes('text') || normalized.includes('document')) return 'Primary Text';
  if (normalized.includes('position') || normalized.includes('thesis')) return 'Position';
  if (normalized.includes('concept') || normalized.includes('branch')) return 'Concept';

  return normalized
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ') || 'Note';
}

const RELATION_LABELS: Record<string, string> = {
  RESONATES_WITH: 'Parallels',
  INCOMMENSURABLE_WITH: 'In Tension With',
  RECASTS: 'Recasts',
  CRITIQUES: 'Critiques',
  INVERTS: 'Inverts',
  SUPPORTS: 'Supports',
  CONTRADICTS: 'Contradicts',
  UNDERMINES: 'Undermines',
  INFLUENCED_BY: 'Influenced By',
  ANTICIPATES: 'Anticipates',
  DEFINES: 'Defines',
  EXPRESSES: 'Expresses',
  APPEARS_IN: 'Appears In',
  ATTRIBUTED_TO: 'Attributed To',
  TRANSLATED_BY: 'Translated By',
  DEVELOPS: 'Trajectory Thread',
  CONTAINS: 'Contains',
  CHILD_OF: 'Trajectory Thread',
  PART_OF: 'Part Of',
  HAS_CHILD: 'Trajectory Thread',
  PARENT_OF: 'Trajectory Thread',
  SUBHEADING_OF: 'Trajectory Thread',
  SECTION_OF: 'Trajectory Thread',
  NESTED_IN: 'Trajectory Thread',
  OUTLINE_BRANCH: 'Trajectory Thread',
  CO_OCCURS: 'Co-Occurrence',
  CO_OCCURRENCE: 'Co-Occurrence',
  STRUCTURAL: 'Trajectory Thread',
  SEMANTIC: 'Related Theme',
  HIERARCHICAL: 'Trajectory Thread',
  CITATION: 'Cites',
  TENSION: 'In Tension With',
  DEFEATS: 'Counterargument',
  REFUTES: 'Refutes',
  REFINES: 'Refines',
  PARALLELS: 'Parallels',
};

export function formatRelationLabel(rawEdgeType?: string | null): string {
  if (!rawEdgeType) return 'Related Note';
  const key = String(rawEdgeType).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (RELATION_LABELS[key]) return RELATION_LABELS[key];
  return (
    key
      .toLowerCase()
      .split('_')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ') || 'Related Note'
  );
}

const AUTHORITY_LAYER_MAP: Record<string, string> = {
  PROPOSED_NONCANONICAL: 'Draft Proposal',
  PROPOSED: 'Draft Proposal',
  RAW_DISCOVERY: 'Raw Discovery',
  RAW: 'Raw Discovery',
  VERIFIED_RESEARCH: 'Verified Research',
  VERIFIED: 'Verified Research',
  APPROVED_CANONICAL: 'Approved Canon',
  APPROVED: 'Approved Canon',
  CANONICAL: 'Approved Canon',
  REJECTED: 'Dismissed',
  DISMISSED: 'Dismissed',
  TEXTUAL: 'Attested',
  INFERENTIAL: 'Philosophical Inference',
  EDITORIAL: 'Editorial Note',
  DISPUTED: 'Active Tension',
  UNFALSIFIED: 'Attested',
  FALSIFIED_BY_COUNTEREXAMPLE: 'Counterargument Present',
  OPEN: 'Active Tension',
  DISSOLVED: 'Resolved',
  REFORMULATED: 'Refined',
  DIRECTLY_ATTESTED: 'Attested',
  STRONGLY_SUPPORTED: 'Attested',
  SUPPORTED: 'Attested',
  SOURCE_EXPLICIT: 'Attested',
  PLAUSIBLE: 'Needs Citation',
  UNDERDETERMINED: 'Needs Citation',
  NEEDS_CITATION: 'Needs Citation',
};

export function formatAuthorityLayer(rawStatus?: string | null): string {
  if (!rawStatus) return 'Needs Citation';
  const key = String(rawStatus).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (AUTHORITY_LAYER_MAP[key]) return AUTHORITY_LAYER_MAP[key];
  return (
    key
      .toLowerCase()
      .split('_')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ') || 'Draft Proposal'
  );
}

export function formatReasoningTier(tier: string): { label: string; description: string } {
  switch (tier.toLowerCase()) {
    case 'fast':
      return {
        label: 'Quick',
        description: 'Fast lookups, navigation help, and concise clarifications.',
      };
    case 'general':
      return {
        label: 'Balanced',
        description: 'Balanced philosophical inquiry grounded in your active library.',
      };
    case 'pro':
      return {
        label: 'Thorough',
        description: 'Detailed dialectical analysis comparing thinkers and passages.',
      };
    case 'deep':
      return {
        label: 'Deep Inquiry',
        description: 'Extended philosophical synthesis, warrant testing, and counterarguments.',
      };
    default:
      return {
        label: 'Balanced',
        description: 'Balanced philosophical inquiry grounded in your active library.',
      };
  }
}

export function formatScaleTier(tier: number): { name: string; description: string } {
  if (tier <= 0) {
    return {
      name: 'Overview Scale',
      description: 'Broad map showing core traditions, thinkers, and major hubs.',
    };
  }
  if (tier === 1) {
    return {
      name: 'Branch Scale',
      description: 'Mid-range view displaying thematic branches, concepts, and sections.',
    };
  }
  return {
    name: 'Passage Scale',
    description: 'Close reading view revealing individual claims, distinctions, and quotes.',
  };
}

// ============================================================================
// 3. Fragment Heading Cleaner & Raw ID Detector
// ============================================================================

const INTERNAL_ID_PATTERN =
  /^(?:hm_[a-z]{1,4}_[a-z0-9_-]+|kg_[a-z0-9_-]+|comm_\d+|(?:thn|txt|edn|src|qte|cpt|trm|pos|arg|apo|trd|dst|e):[a-z0-9:_-]+|[a-f0-9]{16,})$/i;

export function isRawInternalId(value?: string | null): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (INTERNAL_ID_PATTERN.test(trimmed)) return true;
  if (/^hm_[a-z0-9_]+$/i.test(trimmed)) return true;
  return false;
}

function stripMarkdownDecorators(raw: string): string {
  return raw
    .replace(/^[\s#>*\-•]+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeEchoKey(raw: string): string {
  return stripMarkdownDecorators(raw)
    .toLowerCase()
    .replace(/^(?:part|chapter|section|stage|topic)?\s*(?:[ivxlcdm]+|\d+(?:\.\d+)*)[.):\-\s]+/i, '')
    .replace(/[:;.,!?'"()[\]{}—–-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CleanedFragmentResult {
  text: string;
  isRedundantEcho: boolean;
}

/**
 * Cleans Markdown fragment prose for reading-first display and flags cases where
 * the body text merely repeats the node's own heading title.
 */
export function cleanFragmentHeading(
  title: string,
  body?: string | null
): CleanedFragmentResult {
  const rawBody = (body || '').trim();
  if (!rawBody) {
    return { text: '', isRedundantEcho: true };
  }

  // Strip a repeated leading heading line if the first line echoes the title
  const lines = rawBody.split(/\r?\n/).map((l) => l.trim());
  const normTitle = normalizeEchoKey(title);
  if (lines.length > 1 && normTitle.length > 0) {
    const firstNorm = normalizeEchoKey(lines[0]);
    if (firstNorm === normTitle) {
      lines.shift();
    }
  }

  const rejoined = lines.join('\n').trim();
  const stripped = stripMarkdownDecorators(rejoined);
  const normBody = normalizeEchoKey(stripped);

  if (!stripped || !normBody) {
    return { text: '', isRedundantEcho: true };
  }

  if (normTitle.length > 0) {
    if (normBody === normTitle) {
      return { text: '', isRedundantEcho: true };
    }
    if (normBody.startsWith(normTitle) && normBody.length - normTitle.length < 10) {
      return { text: '', isRedundantEcho: true };
    }
  }

  // Strip trailing orphan colon on short stubs
  const polished =
    stripped.length < 64 && stripped.endsWith(':')
      ? stripped.slice(0, -1).trim()
      : sanitizePhilosophicalProse(rejoined, { preserveParagraphs: true });

  return {
    text: polished,
    isRedundantEcho: false,
  };
}

/**
 * Presentation-layer prose sanitizer for Primary Testimonies and passage excerpts.
 * Removes raw Markdown artifacts (**, *", "*, stray *, leading - / # / > bullets,
 * wiki-link syntax, inline code ticks) without modifying any underlying SQLite records.
 */
export function sanitizePhilosophicalProse(
  raw?: string | null,
  options?: { preserveParagraphs?: boolean }
): string {
  if (!raw) return '';
  const preserveParagraphs = options?.preserveParagraphs ?? false;

  const lines = String(raw)
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      let cleaned = line
        // Strip leading markdown headings, blockquotes, and bullet markers
        .replace(/^\s{0,6}(?:#{1,6}\s+|>\s*|[-*•+]\s+)/g, '')
        // Strip markdown wiki-links [[Target|Display]] or [[Target]]
        .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2')
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        // Strip markdown links [Display](url)
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        // Strip bold/italic emphasis wrappers
        .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        // Strip italic emphasis markers around words or quoted phrases (*"text"*, *text*)
        .replace(/(^|[\s([{"'“‘])\*+(?=[^\s*])/g, '$1')
        .replace(/(?<=[^\s*])\*+(?=$|[\s.,;:!?)\]}"'”’—–-])/g, '')
        // Clean any lingering standalone ** or * tokens
        .replace(/\*{2,}/g, '')
        .replace(/(^|\s)\*(\s|$)/g, '$1$2')
        // Collapse repeated inline whitespace
        .replace(/[ \t]{2,}/g, ' ')
        .trim();

      // Remove stray leading/trailing emphasis underscores
      cleaned = cleaned
        .replace(/(^|[\s([{"'“‘])_+(?=[^\s_])/g, '$1')
        .replace(/(?<=[^\s_])_+(?=$|[\s.,;:!?)\]}"'”’—–-])/g, '');

      return cleaned;
    });

  if (preserveParagraphs) {
    return lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  return lines.filter(Boolean).join(' ').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Detects applicable canonical Nihiltheism modality / stage badges from a node's
 * title, part, stage, tradition, or excerpt text. Returns at most 2 concise tags.
 */
export function detectNihiltheismModalityTags(input: {
  title?: string | null;
  part?: string | null;
  stage?: string | null;
  tradition?: string | null;
  text?: string | null;
}): NihiltheismModalityTag[] {
  const primaryText = [input.title, input.stage, input.part, input.tradition]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const bodyText = (input.text || '').toLowerCase();

  if (!primaryText && !bodyText) return [];

  const rules: Array<{ tag: NihiltheismModalityTag; pattern: RegExp }> = [
    {
      tag: 'Apophatic Imperative',
      pattern: /\bapophatic\b|\bvia negativa\b|\bkenosis\b|\bkenotic\b|\bunsayable\b|\bgelassenheit\b/,
    },
    {
      tag: 'Transcendent Nihilism',
      pattern: /\btranscendent nihilism\b|\bgroundless ground\b|\bdivine nothingness\b|\bsunyata\b|\bśūnyatā\b|\bungrund\b/,
    },
    {
      tag: 'Purgatorial Fire',
      pattern: /\bpurgatorial\b|\bdark night\b|\bdesolation\b|\baffliction\b|\bdescent\b|\bfire\b/,
    },
    {
      tag: 'Emergent Logos',
      pattern: /\bemergent logos\b|\brebirth\b|\bsynthesis\b|\bconvergence\b|\btransfiguration\b/,
    },
    {
      tag: 'Worldly Nihilism',
      pattern: /\bworldly nihilism\b|\bexistential collapse\b|\bdisenchantment\b|\bmeaninglessness\b/,
    },
  ];

  const tags: NihiltheismModalityTag[] = [];
  const push = (tag: NihiltheismModalityTag) => {
    if (!tags.includes(tag) && tags.length < 2) {
      tags.push(tag);
    }
  };

  // Pass 1: Prioritize explicit matches in the node's title, stage, part, or tradition
  for (const rule of rules) {
    if (primaryText && rule.pattern.test(primaryText)) {
      push(rule.tag);
    }
  }
  // Pass 2: Fill remaining slot(s) from testimony/body prose
  for (const rule of rules) {
    if (bodyText && rule.pattern.test(bodyText)) {
      push(rule.tag);
    }
  }

  return tags;
}

// ============================================================================
// 4. Three-Tier LoD-Safe Title Hydration (313-visible vs 13,706-stored SQLite)
// ============================================================================

export interface NodeLookupEntry {
  id?: string;
  title?: string | null;
  label?: string | null;
  type?: string | null;
  nodeKind?: string | null;
  description?: string | null;
  subtitle?: string | null;
}

export interface ResolvedNodeTitle {
  id: string;
  title: string;
  role: string;
  loading: boolean;
  source: 'memory' | 'edge' | 'hydrated' | 'pending' | 'fallback';
}

const hydratedNodeCache = new Map<string, ResolvedNodeTitle>();
const inFlightHydrations = new Map<string, Promise<ResolvedNodeTitle>>();

const MAX_CONCURRENT_HYDRATIONS = 6;
let activeHydrationCount = 0;
const hydrationQueue: Array<() => void> = [];

function runBounded<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const execute = () => {
      activeHydrationCount += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeHydrationCount = Math.max(0, activeHydrationCount - 1);
          const next = hydrationQueue.shift();
          if (next) next();
        });
    };

    if (activeHydrationCount < MAX_CONCURRENT_HYDRATIONS) {
      execute();
    } else {
      hydrationQueue.push(execute);
    }
  });
}

function pickCleanTitle(entry: NodeLookupEntry | null | undefined): string | null {
  if (!entry) return null;
  const candidates = [entry.title, entry.label];
  for (const cand of candidates) {
    if (cand && cand.trim() && !isRawInternalId(cand)) {
      return stripMarkdownDecorators(cand).slice(0, 140);
    }
  }
  const passage = entry.description || entry.subtitle;
  if (passage && passage.trim() && !isRawInternalId(passage)) {
    const clean = stripMarkdownDecorators(passage);
    if (clean) {
      return clean.length > 80 ? `${clean.slice(0, 77).trimEnd()}…` : clean;
    }
  }
  return null;
}

/**
 * Pure synchronous resolver (Tiers 1, 2, and cache lookup).
 * Guaranteed NEVER to return raw `hm_rt_*`, `hm_bq_*`, `hm_li_*`, or opaque hash IDs.
 */
export function resolveNodeTitleSync(
  id: string,
  nodesById?: Map<string, NodeLookupEntry> | Record<string, NodeLookupEntry> | null,
  edgeTitlesById?: Map<string, string> | Record<string, string> | null
): ResolvedNodeTitle {
  // Tier 1: In-memory lookup
  let memEntry: NodeLookupEntry | undefined;
  if (nodesById instanceof Map) {
    memEntry = nodesById.get(id);
  } else if (nodesById && typeof nodesById === 'object') {
    memEntry = nodesById[id];
  }

  const memTitle = pickCleanTitle(memEntry);
  if (memTitle) {
    return {
      id,
      title: memTitle,
      role: formatNodeRole(memEntry?.type || memEntry?.nodeKind),
      loading: false,
      source: 'memory',
    };
  }

  // Tier 2: Edge-embedded title
  let edgeTitle: string | undefined;
  if (edgeTitlesById instanceof Map) {
    edgeTitle = edgeTitlesById.get(id);
  } else if (edgeTitlesById && typeof edgeTitlesById === 'object') {
    edgeTitle = edgeTitlesById[id];
  }
  if (edgeTitle && edgeTitle.trim() && !isRawInternalId(edgeTitle)) {
    return {
      id,
      title: stripMarkdownDecorators(edgeTitle).slice(0, 140),
      role: 'Note',
      loading: false,
      source: 'edge',
    };
  }

  // Tier 3 cache hit
  const cached = hydratedNodeCache.get(id);
  if (cached) {
    return cached;
  }

  // Non-opaque human-readable fallback (if ID itself is already plain text, not an internal hash)
  if (!isRawInternalId(id)) {
    return {
      id,
      title: stripMarkdownDecorators(id).slice(0, 120),
      role: 'Note',
      loading: false,
      source: 'fallback',
    };
  }

  return {
    id,
    title: 'External Reference',
    role: 'Note',
    loading: false,
    source: 'fallback',
  };
}

async function hydrateSingleNodeFromApi(id: string): Promise<ResolvedNodeTitle> {
  const existingCache = hydratedNodeCache.get(id);
  if (existingCache) return existingCache;

  const existingPromise = inFlightHydrations.get(id);
  if (existingPromise) return existingPromise;

  const promise = runBounded<ResolvedNodeTitle>(async () => {
    try {
      const res = await fetch(`/api/kg/node/${encodeURIComponent(id)}`);
      if (!res.ok) {
        const fallback: ResolvedNodeTitle = {
          id,
          title: 'External Reference',
          role: 'Note',
          loading: false,
          source: 'fallback',
        };
        hydratedNodeCache.set(id, fallback);
        return fallback;
      }
      const data = (await res.json()) as {
        node?: {
          label?: string;
          title?: string;
          type?: string;
          subtitle?: string;
          description?: string;
        };
        quotes?: Array<{ text?: string }>;
      };
      const node = data?.node;
      let resolvedTitle = pickCleanTitle(node);
      if (!resolvedTitle && Array.isArray(data?.quotes) && data.quotes.length > 0) {
        const qText = stripMarkdownDecorators(data.quotes[0]?.text || '');
        if (qText) {
          resolvedTitle = qText.length > 80 ? `${qText.slice(0, 77).trimEnd()}…` : qText;
        }
      }
      const result: ResolvedNodeTitle = {
        id,
        title: resolvedTitle || 'External Reference',
        role: formatNodeRole(node?.type),
        loading: false,
        source: resolvedTitle ? 'hydrated' : 'fallback',
      };
      hydratedNodeCache.set(id, result);
      return result;
    } catch {
      return {
        id,
        title: 'External Reference',
        role: 'Note',
        loading: false,
        source: 'fallback',
      };
    } finally {
      inFlightHydrations.delete(id);
    }
  });

  inFlightHydrations.set(id, promise);
  return promise;
}

/**
 * React hook for Three-Tier LoD-Safe Title Hydration across the visible-canvas vs.
 * full-SQLite boundary. Deduplicates IDs, bounds concurrency to 6 parallel requests,
 * caches resolved records in memory, and cleans up safely on unmount/change.
 */
export function useResolvedNodeTitles(
  ids: ReadonlyArray<string>,
  nodesById?: Map<string, NodeLookupEntry> | Record<string, NodeLookupEntry> | null,
  dataMode: 'sqlite' | 'markdown' | 'demo' = 'sqlite',
  edgeTitlesById?: Map<string, string> | Record<string, string> | null
): Map<string, ResolvedNodeTitle> {
  const uniqueIds = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of ids) {
      if (raw && !seen.has(raw)) {
        seen.add(raw);
        out.push(raw);
      }
    }
    return out;
  }, [ids]);

  const idsSignature = useMemo(() => uniqueIds.join('|'), [uniqueIds]);
  const [hydratedMap, setHydratedMap] = useState<Map<string, ResolvedNodeTitle>>(() => new Map());

  useEffect(() => {
    if (dataMode !== 'sqlite' || uniqueIds.length === 0) return;

    const missingIds: string[] = [];
    for (const id of uniqueIds) {
      const syncResolved = resolveNodeTitleSync(id, nodesById, edgeTitlesById);
      if (syncResolved.source === 'fallback' && !hydratedNodeCache.has(id)) {
        missingIds.push(id);
      }
    }

    if (missingIds.length === 0) return;

    const controller = new AbortController();
    let cancelled = false;

    // Show non-jarring "Loading note..." only while actively awaiting API hydration
    setHydratedMap((prev) => {
      const next = new Map(prev);
      for (const id of missingIds) {
        if (!next.has(id)) {
          next.set(id, {
            id,
            title: 'Loading note...',
            role: 'Note',
            loading: true,
            source: 'pending',
          });
        }
      }
      return next;
    });

    for (const id of missingIds) {
      void hydrateSingleNodeFromApi(id).then((resolved) => {
        if (cancelled || controller.signal.aborted) return;
        setHydratedMap((prev) => {
          const existing = prev.get(id);
          if (existing && !existing.loading && existing.title === resolved.title) {
            return prev;
          }
          const next = new Map(prev);
          next.set(id, resolved);
          return next;
        });
      });
    }

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [idsSignature, dataMode, nodesById, edgeTitlesById, uniqueIds]);

  return useMemo(() => {
    const result = new Map<string, ResolvedNodeTitle>();
    for (const id of uniqueIds) {
      const syncResolved = resolveNodeTitleSync(id, nodesById, edgeTitlesById);
      if (syncResolved.source !== 'fallback') {
        result.set(id, syncResolved);
      } else {
        const asyncEntry = hydratedMap.get(id);
        result.set(id, asyncEntry || syncResolved);
      }
    }
    return result;
  }, [uniqueIds, nodesById, edgeTitlesById, hydratedMap]);
}

export function clearHydratedNodeTitleCache(): void {
  hydratedNodeCache.clear();
}

// ============================================================================
// 5. Concise One-Line Scholarly Tooltips
// ============================================================================

export const SCHOLARLY_TOOLTIPS = {
  // Left Sidebar: Source modes
  graphView: 'Switch between your saved library, live Markdown outline, or 50-note sample.',
  modeLibrary: 'Browse your full saved philosophical library stored in the local database.',
  libraryMode: 'Browse your full saved philosophical library stored in the local database.',
  modeMarkdown: 'Edit and visualize a live Markdown outline directly on the map.',
  markdownMode: 'Edit and visualize a live Markdown outline directly on the map.',
  modeSample: 'Explore a 50-note demonstration map without altering your saved library.',
  sampleMode: 'Explore a 50-note demonstration map without altering your saved library.',

  // Left Sidebar: Toggles
  wikiVault: 'Show or hide supplemental vault notes alongside core Journal314 texts.',
  exploratoryLinks: 'Show or hide proximity-based co-occurrence links (exploratory, not claims).',
  structuralGaps: 'Highlight pairs of themes with few or no direct philosophical bridges.',
  unlinkedNotes: 'Show or hide standalone notes that have no links yet.',

  // Left Sidebar: Detail Level
  detailHubs: 'Automatically adapt visible notes to your current zoom level.',
  detailKeyHubs: 'Automatically adapt visible notes to your current zoom level.',
  detailStructure: 'Focus on major thinkers, traditions, concepts, and open questions.',
  detailAll: 'Display all active notes within the current canvas budget.',
  detailAllNotes: 'Display all active notes within the current canvas budget.',

  // Left Sidebar: Graph Arrangement
  layoutBalanced: 'Arrange notes in a balanced spatial map organized by theme and structure.',
  balancedMap: 'Arrange notes in a balanced spatial map organized by theme and structure.',
  layoutGrouped: 'Pull notes into visible thematic clusters based on shared attributes.',
  groupByTheme: 'Pull notes into visible thematic clusters based on shared attributes.',
  smoothMotion: 'Animate layout shifts smoothly when rearranging the map.',

  // Left Sidebar: Library & Import
  newNote: 'Create a new philosophical note or concept directly on the map.',
  importMarkdown: 'Import one or more Markdown or Markmap files into your library.',
  importNotes: 'Import one or more Markdown or Markmap files into your library.',
  importLegacy: 'Import PDF, CSV, or structured text files into your notes.',
  importPdfCsv: 'Import PDF, CSV, or structured text files into your notes.',
  googleDrive: 'Connect Google Drive and Docs to import or export research notes.',
  exportGraph: 'Export your current philosophical map as SVG, PNG, Markdown, or JSON.',
  systemTools: 'Advanced data export and full research console utilities.',
  systemConsole: 'Open the full Nihiltheism System Console for dialectical tables and deep audit.',

  // Floating Overlays
  sizeConnections: 'Scale note circles by how many direct links they hold.',
  connectionsMetric: 'Scale note circles by how many direct links they hold.',
  sizeBridgeRole: 'Scale note circles by how strongly they bridge separate themes.',
  bridgeRoleMetric: 'Scale note circles by how strongly they bridge separate themes.',
  sourceQuotations: 'Show or hide individual verbatim quotation nodes on the map.',
  mapControls: 'Quick tools for zooming, branching depth, and layout framing.',
  stepsOut: 'Limit how many branch levels expand outward from the core map.',
  fitAll: 'Frame all visible notes cleanly within the viewport.',
  fitSelected: 'Center and frame the currently selected note and its neighbors.',
  reducedMotion: 'Minimize camera and cluster animations for calmer reading.',
  overviewMap: 'Click or drag on the miniature map to pan across the full canvas.',

  // Right Panel Tabs (Canonical Nihiltheism Lexicon)
  tabSources: 'Direct phenomenological testimonies and cross-corpus resonances.',
  tabSynthesis: 'Emergent Logos: structural patterns, cross-thinker resonances, and synthesis bridges.',
  tabWarrants: 'Apophatic Anchors: supporting grounds, active tensions, and corpus attestation.',
  tabRevisions: 'Densification: proposed notes, refinements, and links awaiting your confirmation.',

  // Companion
  companionLauncher: 'Open your philosophical dialogue partner embedded in the right sidebar.',
  companionTrigger: 'Open your philosophical dialogue partner embedded in the right sidebar.',
  companionBadge: 'Number of messages in your current inquiry session.',
} as const;

// ============================================================================
// 6. Banned Engineering Jargon & Retired Lexicon Audit List
// ============================================================================

export const BANNED_UI_STRINGS: ReadonlyArray<string> = [
  'TELEMETRY & LOD',
  'Telemetry & LoD',
  'TIER 0: MACRO CONSTELLATION',
  'Tier 0: Macro Constellation',
  'TIER 1: STRUCTURAL MESO',
  'Tier 1: Structural Meso',
  'ACTION TRIGGERS',
  'Action Triggers',
  'DENSITY MODE',
  'Density Mode',
  'Smart LoD',
  'CONNECTED COORDINATES',
  'Connected Coordinates',
  'METADATA MATRIX',
  'Metadata Matrix',
  'Audit Ledger',
  'Governance Ledger',
  'PROPOSED_NONCANONICAL',
  'Document Supernodes',
  'Baseline Ontology',
  'Okabe-Ito',
  'vΩ',
  'Layer A',
  'Layer B',
  'Ghost Gaps',
  'Canonical Space',
  'Legacy Import Modal',
  'Navigation HUD',
  'Sources & Passages',
  'Hide Empty Headings',
  '0 stubs',
  'Focus Target',
  'Ask Companion',
  'Verified Source Passage',
  'Source & Technical Details',
  'Outline Branch',
];

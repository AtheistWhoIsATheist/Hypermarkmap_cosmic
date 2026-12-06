/**
 * Hypermarkmap Deterministic Markdown Engine & Normalized Tree Model
 *
 * Clean four-layer separation of concerns:
 *   1. Deterministic Markdown Parsing & XSS/URL Sanitization -> NormalizedTreeDocument
 *   2. Pure Non-Mutating Hierarchy View Projection (Collapse, Focus, Non-Mutating Search Reveal, Breadcrumbs)
 *   3. Seeded Deterministic Cosmic Layout Projection (d3.randomLcg) -> PositionedVisualNode[] + BundledVisualEdge[]
 *   4. Round-Trip Markdown & JSON Serialization
 */

import * as d3 from 'd3';
import { fnv1a32 } from './crypto';
import { sanitizeExternalUrl } from './url';
import type { BundledVisualEdge, PositionedVisualNode } from './graphSpatialEngine';

export type SemanticOperator = 'Ø' | '⛨' | '☍' | '△' | '◦';

export interface SourceRange {
  startLine: number;
  endLine: number;
  startChar: number;
  endChar: number;
}

export type NormalizedNodeType =
  | 'root'
  | 'heading'
  | 'list-item'
  | 'blockquote'
  | 'code'
  | 'orphan';

export interface NormalizedNodeLink {
  label: string;
  url: string;
}

export interface NormalizedNodeMetadata {
  headingLevel?: number;
  listOrdered?: boolean;
  author?: string;
  links: NormalizedNodeLink[];
  inlineCode: string[];
  rawText: string;
  codeLanguage?: string;
  operator?: SemanticOperator;
  descendantCount: number;
  isOrphan?: boolean;
  occurrenceIndex?: number;
}

export interface NormalizedTreeNode {
  id: string;
  label: string;
  depth: number;
  parentId: string | null;
  children: NormalizedTreeNode[];
  sourceRange: SourceRange;
  type: NormalizedNodeType;
  metadata: NormalizedNodeMetadata;
  collapsed: boolean;
}

export interface NormalizedTreeDocument {
  root: NormalizedTreeNode;
  orphans: NormalizedTreeNode[];
  nodeById: Map<string, NormalizedTreeNode>;
  totalNodes: number;
  maxDepth: number;
  sourceHash: string;
}

export interface VisibleTreeState {
  visibleNodes: NormalizedTreeNode[];
  visibleOrphans: NormalizedTreeNode[];
  matchedNodeIds: Set<string>;
  orderedMatchIds: string[];
  temporarilyRevealedIds: Set<string>;
  focusBranchIds: Set<string> | null;
  breadcrumbPath: NormalizedTreeNode[];
  descendantCounts: Map<string, number>;
  hiddenDescendantCounts: Map<string, number>;
  effectiveCollapsedIds: Set<string>;
}

export interface ParseMarkdownOptions {
  defaultRootTitle?: string;
  includeCodeBlocks?: boolean;
  maxNodes?: number;
}

export const HYPERMARKMAP_LAYOUT_SEED = 0.31415926535;

/**
 * Strips raw executable HTML blocks, tags, inline event handlers, and control chars
 * while preserving Unicode, math inequalities (`a < b`), philosophical symbols, and emoji.
 */
export function sanitizeMarkdownText(raw: string): string {
  if (!raw) return '';
  let text = raw
    // Remove invisible/control characters (preserve \t and \n)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g, '');

  // Strip full dangerous blocks first
  text = text
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[\s\S]*?>/gi, '');

  // Strip HTML comments (except handled separately during parsing)
  text = text.replace(/<!--[\s\S]*?-->/g, '');

  // Strip remaining HTML tags like <img src=x onerror=alert(1)> or <a onclick=...> or <div>
  // Carefully avoids stripping math like "x < 5 and y > 2" by requiring tag name letter or slash after '<'
  text = text.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[^<>]*)?\/?>/g, '');

  // Neutralize any stray javascript:/vbscript:/data: URIs or inline event handlers left in plain text
  text = text
    .replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(?:javascript|vbscript|data)\s*:/gi, '');

  return text.trim();
}

/**
 * Validates clickable URLs strictly to http: / https:.
 */
export function sanitizeHref(rawUrl: string): string | null {
  return sanitizeExternalUrl(rawUrl);
}

/**
 * Strips cryptic internal shorthand codes (e.g., "L-54 ", "L1Report:", "l2Phenom ", "l5Onto ")
 * into clean human-readable labels for Canvas display.
 */
export function cleanScholarlyLabel(raw: string): string {
  const sanitized = sanitizeMarkdownText(raw);
  return sanitized
    .replace(/^\s*(?:L-\d+|L\d+Report|l\d+(?:Phenom|Onto|Epist|Meta|Axiom))\s*[:\-–—]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectOperator(text: string): SemanticOperator | undefined {
  if (text.includes('Ø')) return 'Ø';
  if (text.includes('⛨')) return '⛨';
  if (text.includes('☍')) return '☍';
  if (text.includes('△')) return '△';
  if (text.includes('◦')) return '◦';
  const lower = text.toLowerCase();
  if (/\b(void|abgrund|ungrund|nichts|nothingness|tzimtzum|kh[oô]ra)\b/.test(lower)) return 'Ø';
  if (/\b(firewall|incommensurab|not\s+śūnyatā|contra|critique|objection)\b/.test(lower)) return '⛨';
  if (/\b(hyperedge|resonat|comparative|basho|zettai|kyoto|bridge)\b/.test(lower)) return '☍';
  if (/\b(decreation|kenosis|threshold|dread|anxiety|transvaluation|nihilism)\b/.test(lower)) return '△';
  if (/\b(apopha|śūnyatā|sunyata|via negativa|gottheit|gelassenheit|silence|aporia)\b/.test(lower)) return '◦';
  return undefined;
}

function extractInlineSemantics(rawLine: string): {
  displayLabel: string;
  links: NormalizedNodeLink[];
  inlineCode: string[];
} {
  const links: NormalizedNodeLink[] = [];
  const inlineCode: string[] = [];

  // Extract inline code segments before stripping backticks
  const codeRegex = /`([^`\n]+)`/g;
  let codeMatch: RegExpExecArray | null;
  while ((codeMatch = codeRegex.exec(rawLine)) !== null) {
    const snippet = sanitizeMarkdownText(codeMatch[1]);
    if (snippet) inlineCode.push(snippet);
  }

  // Replace Markdown links [label](url) with clean label and store safe links only
  const withCleanLinks = rawLine.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_full, labelRaw: string, urlRaw: string) => {
    const cleanLabel = sanitizeMarkdownText(labelRaw);
    const safeUrl = sanitizeHref(urlRaw.trim());
    if (safeUrl) {
      links.push({ label: cleanLabel || safeUrl, url: safeUrl });
    }
    return cleanLabel;
  });

  // Replace wikilinks [[target|alias]] -> alias || target
  const withCleanWiki = withCleanLinks.replace(
    /\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g,
    (_full, target: string, alias?: string) => sanitizeMarkdownText(alias || target)
  );

  // Strip emphasis markers (**, __, *, _, ~~) and backticks cleanly without eating intra-word underscores
  const stripped = withCleanWiki
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/(^|[\s([{"'])\*([^*\n]+)\*(?=[\s)\]}"'.,;:!?]|$)/g, '$1$2')
    .replace(/(^|[\s([{"'])_([^_\n]+)_(?=[\s)\]}"'.,;:!?]|$)/g, '$1$2');

  return {
    displayLabel: cleanScholarlyLabel(stripped),
    links,
    inlineCode,
  };
}

function computeDescendantCountsRecursive(node: NormalizedTreeNode): number {
  let count = 0;
  for (const child of node.children) {
    count += 1 + computeDescendantCountsRecursive(child);
  }
  node.metadata.descendantCount = count;
  return count;
}

/**
 * Deterministic single-pass Markdown & structured text parser producing a
 * NormalizedTreeDocument with hash-derived IDs, exact line/char sourceRanges,
 * XSS sanitization, fenced-code immunity, and isolated orphan preservation.
 */
export function parseMarkdownToNormalizedTree(
  markdown: string,
  options: ParseMarkdownOptions = {}
): NormalizedTreeDocument {
  const defaultRootTitle = cleanScholarlyLabel(options.defaultRootTitle || 'Untitled Knowledge Map') || 'Untitled Knowledge Map';
  const includeCodeBlocks = options.includeCodeBlocks ?? true;
  const maxNodes = options.maxNodes ?? 10000;

  const normalizedInput = (markdown || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalizedInput.split('\n');
  const sourceHash = fnv1a32(normalizedInput);

  const nodeById = new Map<string, NormalizedTreeNode>();
  const pathOccurrenceCounter = new Map<string, number>();
  const orphans: NormalizedTreeNode[] = [];
  let totalNodes = 0;
  let maxDepth = 0;

  const makeDeterministicId = (parentPath: string, type: NormalizedNodeType, label: string): { id: string; occurrence: number } => {
    const baseKey = `${parentPath}|${type}|${label.toLowerCase()}`;
    const occurrence = pathOccurrenceCounter.get(baseKey) ?? 0;
    pathOccurrenceCounter.set(baseKey, occurrence + 1);
    const hash = fnv1a32(`${baseKey}#${occurrence}`);
    const prefix = type === 'root' ? 'rt' : type === 'heading' ? 'hd' : type === 'list-item' ? 'li' : type === 'blockquote' ? 'bq' : type === 'code' ? 'cd' : 'or';
    return { id: `hm_${prefix}_${hash}`, occurrence };
  };

  // Skip leading YAML frontmatter if properly closed
  let startLineIdx = 0;
  let charOffset = 0;
  let frontmatterTitle: string | null = null;
  if (lines.length > 0 && lines[0].trim() === '---') {
    let closingIdx = -1;
    for (let i = 1; i < Math.min(lines.length, 80); i++) {
      if (lines[i].trim() === '---') {
        closingIdx = i;
        break;
      }
    }
    if (closingIdx > 0) {
      for (let i = 1; i < closingIdx; i++) {
        const m = lines[i].match(/^title\s*:\s*(.+)$/i);
        if (m) {
          frontmatterTitle = cleanScholarlyLabel(m[1].replace(/^['"]|['"]$/g, ''));
        }
      }
      for (let i = 0; i <= closingIdx; i++) {
        charOffset += lines[i].length + 1;
      }
      startLineIdx = closingIdx + 1;
    }
  }

  // Synthesize root node (will adopt first H1 if present as document root title when appropriate)
  const rootInitLabel = frontmatterTitle || defaultRootTitle;
  const rootId = `hm_rt_${fnv1a32(`root|${rootInitLabel.toLowerCase()}`)}`;
  const rootNode: NormalizedTreeNode = {
    id: rootId,
    label: rootInitLabel,
    depth: 0,
    parentId: null,
    children: [],
    sourceRange: {
      startLine: 1,
      endLine: Math.max(1, lines.length),
      startChar: 0,
      endChar: normalizedInput.length,
    },
    type: 'root',
    metadata: {
      headingLevel: 0,
      links: [],
      inlineCode: [],
      rawText: '',
      operator: detectOperator(rootInitLabel),
      descendantCount: 0,
    },
    collapsed: false,
  };
  nodeById.set(rootNode.id, rootNode);
  totalNodes = 1;
  let rootAdoptedH1 = false;

  // Stack for headings: level 0 = root, levels 1..6 = H1..H6
  const headingStack: Array<{ level: number; node: NormalizedTreeNode; path: string }> = [
    { level: 0, node: rootNode, path: rootNode.id },
  ];

  // Stack for nested list items under current active heading
  const listStack: Array<{ indent: number; node: NormalizedTreeNode; path: string }> = [];

  // Blockquote accumulation state
  let quoteLines: string[] = [];
  let quoteStartLine = 1;
  let quoteStartChar = 0;
  let quoteEndChar = 0;

  // Fenced code state
  let inCodeFence = false;
  let fenceChar = '`';
  let fenceLength = 3;
  let codeLanguage = '';
  let codeLines: string[] = [];
  let codeStartLine = 1;
  let codeStartChar = 0;

  const getCurrentParentEntry = (): { node: NormalizedTreeNode; path: string } => {
    if (listStack.length > 0) {
      return listStack[listStack.length - 1];
    }
    return headingStack[headingStack.length - 1];
  };

  const attachChildNode = (
    parentEntry: { node: NormalizedTreeNode; path: string },
    type: NormalizedNodeType,
    label: string,
    sourceRange: SourceRange,
    metadata: Omit<NormalizedNodeMetadata, 'descendantCount' | 'occurrenceIndex'>
  ): NormalizedTreeNode | null => {
    if (totalNodes >= maxNodes) return null;
    const safeLabel = label || (type === 'heading' ? 'Untitled Section' : type === 'blockquote' ? 'Untitled Quote' : 'Untitled Item');
    const { id, occurrence } = makeDeterministicId(parentEntry.path, type, safeLabel);
    const depth = parentEntry.node.depth + 1;
    if (depth > maxDepth) maxDepth = depth;

    const node: NormalizedTreeNode = {
      id,
      label: safeLabel,
      depth,
      parentId: parentEntry.node.id,
      children: [],
      sourceRange,
      type,
      metadata: {
        ...metadata,
        descendantCount: 0,
        occurrenceIndex: occurrence,
      },
      collapsed: false,
    };
    parentEntry.node.children.push(node);
    nodeById.set(node.id, node);
    totalNodes += 1;
    return node;
  };

  const flushBlockquote = (endLine: number) => {
    if (quoteLines.length === 0) return;
    const parentEntry = getCurrentParentEntry();
    let author: string | undefined;
    const bodyLines: string[] = [];

    for (const qLine of quoteLines) {
      const stripped = qLine.replace(/^\s*>\s?/, '');
      const attrMatch = stripped.match(/^\s*[—–-]{1,2}\s*(.+)$/);
      if (attrMatch && bodyLines.length > 0) {
        author = cleanScholarlyLabel(attrMatch[1]);
      } else {
        bodyLines.push(stripped);
      }
    }

    const rawBody = bodyLines.join('\n').trim();
    const { displayLabel, links, inlineCode } = extractInlineSemantics(rawBody);
    const cleanQuote = sanitizeMarkdownText(rawBody);
    const shortLabel = displayLabel.length > 72 ? `${displayLabel.slice(0, 69)}…` : displayLabel;

    if (cleanQuote) {
      // Also attach verbatim quote & author to parent node if parent lacks rawText
      if (!parentEntry.node.metadata.rawText) {
        parentEntry.node.metadata.rawText = cleanQuote;
      }
      if (author && !parentEntry.node.metadata.author) {
        parentEntry.node.metadata.author = author;
      }

      attachChildNode(
        parentEntry,
        'blockquote',
        shortLabel || 'Quotation',
        {
          startLine: quoteStartLine,
          endLine,
          startChar: quoteStartChar,
          endChar: quoteEndChar,
        },
        {
          author,
          links,
          inlineCode,
          rawText: cleanQuote,
          operator: detectOperator(cleanQuote),
        }
      );
    }

    quoteLines = [];
  };

  for (let i = startLineIdx; i < lines.length; i++) {
    const lineNum = i + 1;
    const rawLine = lines[i];
    const lineStartChar = charOffset;
    const lineEndChar = lineStartChar + rawLine.length;
    charOffset += rawLine.length + 1;

    const trimmed = rawLine.trim();

    // 1. Handle Fenced Code Blocks (``` or ~~~) — strict immunity against `#` inside code
    const fenceOpenMatch = rawLine.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (inCodeFence) {
      const closingRegex = new RegExp(`^\\s*${fenceChar}{${fenceLength},}\\s*$`);
      if (closingRegex.test(rawLine)) {
        inCodeFence = false;
        if (includeCodeBlocks && codeLines.length > 0 && totalNodes < maxNodes) {
          const codeBody = codeLines.join('\n');
          const parentEntry = getCurrentParentEntry();
          const label = codeLanguage ? `Code (${codeLanguage})` : 'Code Block';
          attachChildNode(
            parentEntry,
            'code',
            label,
            {
              startLine: codeStartLine,
              endLine: lineNum,
              startChar: codeStartChar,
              endChar: lineEndChar,
            },
            {
              links: [],
              inlineCode: [],
              rawText: codeBody.slice(0, 2000),
              codeLanguage: codeLanguage || undefined,
            }
          );
        }
        codeLines = [];
        codeLanguage = '';
      } else {
        codeLines.push(rawLine);
      }
      continue;
    }

    if (fenceOpenMatch) {
      flushBlockquote(lineNum - 1);
      inCodeFence = true;
      fenceChar = fenceOpenMatch[1][0];
      fenceLength = fenceOpenMatch[1].length;
      codeLanguage = sanitizeMarkdownText(fenceOpenMatch[2] || '').split(/\s+/)[0] || '';
      codeLines = [];
      codeStartLine = lineNum;
      codeStartChar = lineStartChar;
      continue;
    }

    // 2. Explicit isolated orphan directive: `::orphan:: Label` or `<!-- orphan: Label -->`
    const orphanMatch =
      rawLine.match(/^\s*::orphan::\s*(.+)$/i) ||
      rawLine.match(/^\s*<!--\s*orphan\s*:\s*(.+?)\s*-->\s*$/i);
    if (orphanMatch) {
      flushBlockquote(lineNum - 1);
      if (totalNodes < maxNodes) {
        const { displayLabel, links, inlineCode } = extractInlineSemantics(orphanMatch[1]);
        const safeLabel = displayLabel || 'Isolated Aporia';
        const { id, occurrence } = makeDeterministicId('__orphans__', 'orphan', safeLabel);
        const orphanNode: NormalizedTreeNode = {
          id,
          label: safeLabel,
          depth: 1,
          parentId: null,
          children: [],
          sourceRange: {
            startLine: lineNum,
            endLine: lineNum,
            startChar: lineStartChar,
            endChar: lineEndChar,
          },
          type: 'orphan',
          metadata: {
            links,
            inlineCode,
            rawText: sanitizeMarkdownText(orphanMatch[1]),
            operator: detectOperator(safeLabel),
            descendantCount: 0,
            isOrphan: true,
            occurrenceIndex: occurrence,
          },
          collapsed: false,
        };
        orphans.push(orphanNode);
        nodeById.set(orphanNode.id, orphanNode);
        totalNodes += 1;
      }
      continue;
    }

    // 3. Blockquotes (`> ...`)
    if (/^\s*>/.test(rawLine)) {
      if (quoteLines.length === 0) {
        quoteStartLine = lineNum;
        quoteStartChar = lineStartChar;
      }
      quoteLines.push(rawLine);
      quoteEndChar = lineEndChar;
      continue;
    } else if (quoteLines.length > 0) {
      flushBlockquote(lineNum - 1);
    }

    // 4. Empty line resets list continuity only if followed by non-list (keep listStack for multi-paragraph lists until heading)
    if (trimmed === '') {
      continue;
    }

    // 5. ATX Headings (`#` through `######`, including empty headings like `##` or `###   `)
    const headingMatch = rawLine.match(/^\s*(#{1,6})(?:\s+(.*))?$/);
    if (headingMatch) {
      listStack.length = 0;
      const level = headingMatch[1].length;
      const rawHeadingText = (headingMatch[2] || '').replace(/\s+#+\s*$/, '').trim();
      const { displayLabel, links, inlineCode } = extractInlineSemantics(rawHeadingText);
      const safeLabel = displayLabel || 'Untitled Section';

      // If this is the very first H1 and root has no children yet and no frontmatter title, adopt it as the document root title
      if (level === 1 && !rootAdoptedH1 && !frontmatterTitle && rootNode.children.length === 0) {
        rootAdoptedH1 = true;
        rootNode.label = safeLabel;
        rootNode.sourceRange.startLine = lineNum;
        rootNode.sourceRange.startChar = lineStartChar;
        rootNode.metadata.headingLevel = 1;
        rootNode.metadata.links = links;
        rootNode.metadata.inlineCode = inlineCode;
        rootNode.metadata.operator = detectOperator(safeLabel);
        headingStack[0] = { level: 1, node: rootNode, path: rootNode.id };
        continue;
      }

      while (headingStack.length > 1 && headingStack[headingStack.length - 1].level >= level) {
        headingStack.pop();
      }

      const parentEntry = headingStack[headingStack.length - 1];
      const headingNode = attachChildNode(
        parentEntry,
        'heading',
        safeLabel,
        {
          startLine: lineNum,
          endLine: lineNum,
          startChar: lineStartChar,
          endChar: lineEndChar,
        },
        {
          headingLevel: level,
          links,
          inlineCode,
          rawText: sanitizeMarkdownText(rawHeadingText),
          operator: detectOperator(safeLabel),
        }
      );

      if (headingNode) {
        headingStack.push({
          level,
          node: headingNode,
          path: `${parentEntry.path}/${headingNode.id}`,
        });
      }
      continue;
    }

    // 6. Nested Unordered (`-`, `*`, `+`) and Ordered (`1.`, `1)`) List Items
    const listMatch = rawLine.match(/^([ \t]*)(?:([-*+])|(\d+[.)]))\s+(.*)$/);
    if (listMatch) {
      const indentStr = listMatch[1].replace(/\t/g, '  ');
      const indent = indentStr.length;
      const isOrdered = Boolean(listMatch[3]);
      const rawItem = listMatch[4].trim();
      const { displayLabel, links, inlineCode } = extractInlineSemantics(rawItem);
      const safeLabel = displayLabel || 'Untitled Item';

      while (listStack.length > 0 && listStack[listStack.length - 1].indent >= indent) {
        listStack.pop();
      }

      const parentEntry =
        listStack.length > 0 ? listStack[listStack.length - 1] : headingStack[headingStack.length - 1];

      const listNode = attachChildNode(
        parentEntry,
        'list-item',
        safeLabel,
        {
          startLine: lineNum,
          endLine: lineNum,
          startChar: lineStartChar,
          endChar: lineEndChar,
        },
        {
          listOrdered: isOrdered,
          links,
          inlineCode,
          rawText: sanitizeMarkdownText(rawItem),
          operator: detectOperator(safeLabel),
        }
      );

      if (listNode) {
        listStack.push({
          indent,
          node: listNode,
          path: `${parentEntry.path}/${listNode.id}`,
        });
      }
      continue;
    }

    // 7. Plain paragraph text — attach cleanly as body metadata on current active node (or create child in headingless doc)
    const { displayLabel, links, inlineCode } = extractInlineSemantics(trimmed);
    const sanitizedParagraph = sanitizeMarkdownText(trimmed);
    if (!sanitizedParagraph) continue;

    const currentEntry = getCurrentParentEntry();
    // In a headingless document (only root exists so far and no headings/lists yet), promote paragraphs into child nodes so the map isn't empty
    if (currentEntry.node.id === rootNode.id && !rootAdoptedH1 && headingStack.length === 1 && listStack.length === 0) {
      const shortLabel = displayLabel.length > 68 ? `${displayLabel.slice(0, 65)}…` : displayLabel;
      attachChildNode(
        currentEntry,
        'list-item',
        shortLabel || 'Passage',
        {
          startLine: lineNum,
          endLine: lineNum,
          startChar: lineStartChar,
          endChar: lineEndChar,
        },
        {
          links,
          inlineCode,
          rawText: sanitizedParagraph,
          operator: detectOperator(sanitizedParagraph),
        }
      );
    } else {
      currentEntry.node.metadata.rawText = currentEntry.node.metadata.rawText
        ? `${currentEntry.node.metadata.rawText}\n${sanitizedParagraph}`
        : sanitizedParagraph;
      if (links.length > 0) {
        currentEntry.node.metadata.links.push(...links);
      }
      if (inlineCode.length > 0) {
        currentEntry.node.metadata.inlineCode.push(...inlineCode);
      }
      currentEntry.node.sourceRange.endLine = lineNum;
      currentEntry.node.sourceRange.endChar = lineEndChar;
    }
  }

  // Flush trailing blockquote if EOF reached inside quote
  if (quoteLines.length > 0) {
    flushBlockquote(lines.length);
  }

  computeDescendantCountsRecursive(rootNode);

  return {
    root: rootNode,
    orphans,
    nodeById,
    totalNodes,
    maxDepth,
    sourceHash,
  };
}

/**
 * Computes a deterministic Set of node IDs to collapse so that nodes at
 * depth >= maxDepth hide their children. Passing Infinity expands everything.
 */
export function computeCollapseToDepth(
  doc: NormalizedTreeDocument,
  maxDepth: number
): Set<string> {
  const collapsed = new Set<string>();
  if (!Number.isFinite(maxDepth)) return collapsed;

  const walk = (node: NormalizedTreeNode) => {
    if (node.children.length > 0 && node.depth >= maxDepth) {
      collapsed.add(node.id);
    }
    for (const child of node.children) {
      walk(child);
    }
  };
  walk(doc.root);
  return collapsed;
}

/**
 * Returns the ordered ancestry path from Root down to targetId.
 */
export function getBreadcrumbPath(
  doc: NormalizedTreeDocument,
  targetId: string | null | undefined
): NormalizedTreeNode[] {
  if (!targetId) return [doc.root];
  const node = doc.nodeById.get(targetId);
  if (!node) return [doc.root];

  const path: NormalizedTreeNode[] = [];
  let cursor: NormalizedTreeNode | undefined = node;
  const guard = new Set<string>();
  while (cursor && !guard.has(cursor.id)) {
    guard.add(cursor.id);
    path.push(cursor);
    cursor = cursor.parentId ? doc.nodeById.get(cursor.parentId) : undefined;
  }
  path.reverse();
  return path;
}

/**
 * Pure, non-mutating projection of visible nodes, temporary search-revealed
 * collapsed branches, focus branch isolation, and descendant badge counts.
 */
export function computeVisibleTreeState(
  doc: NormalizedTreeDocument,
  userCollapsedIds: ReadonlySet<string>,
  options: {
    focusNodeId?: string | null;
    selectedNodeId?: string | null;
    searchQuery?: string;
  } = {}
): VisibleTreeState {
  const query = (options.searchQuery || '').trim().toLocaleLowerCase();
  const matchedNodeIds = new Set<string>();
  const orderedMatchIds: string[] = [];
  const temporarilyRevealedIds = new Set<string>();
  const descendantCounts = new Map<string, number>();
  const hiddenDescendantCounts = new Map<string, number>();

  const matchesNode = (node: NormalizedTreeNode): boolean => {
    if (!query) return false;
    if (node.label.toLocaleLowerCase().includes(query)) return true;
    if (node.metadata.rawText && node.metadata.rawText.toLocaleLowerCase().includes(query)) return true;
    if (node.metadata.author && node.metadata.author.toLocaleLowerCase().includes(query)) return true;
    if (node.metadata.inlineCode.some((c) => c.toLocaleLowerCase().includes(query))) return true;
    return false;
  };

  // Pass 1: Collect matches in deterministic pre-order and mark collapsed ancestors for temporary reveal
  const collectMatches = (node: NormalizedTreeNode, ancestors: NormalizedTreeNode[]) => {
    descendantCounts.set(node.id, node.metadata.descendantCount);
    if (matchesNode(node)) {
      matchedNodeIds.add(node.id);
      orderedMatchIds.push(node.id);
      for (const anc of ancestors) {
        if (userCollapsedIds.has(anc.id)) {
          temporarilyRevealedIds.add(anc.id);
        }
      }
    }
    const nextAncestors = [...ancestors, node];
    for (const child of node.children) {
      collectMatches(child, nextAncestors);
    }
  };
  collectMatches(doc.root, []);

  for (const orphan of doc.orphans) {
    descendantCounts.set(orphan.id, 0);
    if (matchesNode(orphan)) {
      matchedNodeIds.add(orphan.id);
      orderedMatchIds.push(orphan.id);
    }
  }

  // Effective collapsed set = userCollapsedIds minus temporarily revealed ancestors
  const effectiveCollapsedIds = new Set<string>();
  userCollapsedIds.forEach((id) => {
    if (!temporarilyRevealedIds.has(id)) {
      effectiveCollapsedIds.add(id);
    }
  });

  // Pass 2: Compute visible nodes respecting effectiveCollapsedIds
  const visibleNodes: NormalizedTreeNode[] = [];
  const collectVisible = (node: NormalizedTreeNode) => {
    visibleNodes.push(node);
    if (node.children.length > 0 && effectiveCollapsedIds.has(node.id)) {
      hiddenDescendantCounts.set(node.id, node.metadata.descendantCount);
      return;
    }
    hiddenDescendantCounts.set(node.id, 0);
    for (const child of node.children) {
      collectVisible(child);
    }
  };
  collectVisible(doc.root);

  // Pass 3: Focus branch isolation set (ancestors + focus node + all its descendants)
  let focusBranchIds: Set<string> | null = null;
  if (options.focusNodeId && doc.nodeById.has(options.focusNodeId)) {
    focusBranchIds = new Set<string>();
    const crumb = getBreadcrumbPath(doc, options.focusNodeId);
    crumb.forEach((n) => focusBranchIds!.add(n.id));
    const focusRoot = doc.nodeById.get(options.focusNodeId)!;
    const collectSubtree = (n: NormalizedTreeNode) => {
      focusBranchIds!.add(n.id);
      for (const child of n.children) {
        collectSubtree(child);
      }
    };
    collectSubtree(focusRoot);
  }

  const breadcrumbTarget = options.focusNodeId || options.selectedNodeId || doc.root.id;
  const breadcrumbPath = getBreadcrumbPath(doc, breadcrumbTarget);

  return {
    visibleNodes,
    visibleOrphans: [...doc.orphans],
    matchedNodeIds,
    orderedMatchIds,
    temporarilyRevealedIds,
    focusBranchIds,
    breadcrumbPath,
    descendantCounts,
    hiddenDescendantCounts,
    effectiveCollapsedIds,
  };
}

/**
 * Deterministic seeded cosmic radial-organic layout for NormalizedTreeDocument.
 * Produces PositionedVisualNode[] & BundledVisualEdge[] ready for Canvas 2D rendering
 * and ClusterTransitionController force transitions.
 */
export function layoutNormalizedTreeToCanvas(
  doc: NormalizedTreeDocument,
  visibleState: VisibleTreeState,
  options: {
    selectedNodeId?: string | null;
    hoveredNodeId?: string | null;
    linkDistanceMult?: number;
    seed?: number;
  } = {}
): {
  positionedNodes: PositionedVisualNode[];
  bundledEdges: BundledVisualEdge[];
} {
  const rng = d3.randomLcg(options.seed ?? HYPERMARKMAP_LAYOUT_SEED);
  const linkMult = options.linkDistanceMult ?? 1.0;

  const visibleIdSet = new Set(visibleState.visibleNodes.map((n) => n.id));
  const leafWeightCache = new Map<string, number>();

  const computeVisibleLeafWeight = (node: NormalizedTreeNode): number => {
    const cached = leafWeightCache.get(node.id);
    if (cached !== undefined) return cached;
    if (node.children.length === 0 || visibleState.effectiveCollapsedIds.has(node.id)) {
      leafWeightCache.set(node.id, 1);
      return 1;
    }
    let sum = 0;
    for (const child of node.children) {
      if (visibleIdSet.has(child.id)) {
        sum += computeVisibleLeafWeight(child);
      }
    }
    const weight = Math.max(1, sum);
    leafWeightCache.set(node.id, weight);
    return weight;
  };

  computeVisibleLeafWeight(doc.root);

  const positionedNodes: PositionedVisualNode[] = [];
  const posById = new Map<string, PositionedVisualNode>();
  const bundledEdges: BundledVisualEdge[] = [];

  const getVisualStyle = (node: NormalizedTreeNode) => {
    if (node.type === 'root') {
      return { radius: 22, color: '#dde4ee', glowColor: 'rgba(221, 228, 238, 0.45)', thematicGroup: 'Root Architecture' };
    }
    if (node.type === 'orphan') {
      return { radius: 11, color: '#c89b54', glowColor: 'rgba(200, 155, 84, 0.42)', thematicGroup: 'Unlinked Questions' };
    }
    if (node.type === 'blockquote') {
      return { radius: 10, color: '#7e97b0', glowColor: 'rgba(126, 151, 176, 0.42)', thematicGroup: 'Source Quotations' };
    }
    if (node.type === 'code') {
      return { radius: 9, color: '#9aa6b8', glowColor: 'rgba(154, 166, 184, 0.38)', thematicGroup: 'Formal Notation' };
    }
    if (node.depth === 1) {
      return { radius: 16, color: '#cbd5e1', glowColor: 'rgba(203, 213, 225, 0.45)', thematicGroup: 'Primary Branches' };
    }
    if (node.depth === 2) {
      return { radius: 12, color: '#a3adb8', glowColor: 'rgba(163, 173, 184, 0.38)', thematicGroup: 'Secondary Inquiry' };
    }
    return { radius: 8.5, color: '#708096', glowColor: 'rgba(112, 128, 150, 0.34)', thematicGroup: 'Conceptual Notes' };
  };

  const toPositionedNode = (
    node: NormalizedTreeNode,
    x: number,
    y: number,
    parentPos?: PositionedVisualNode
  ): PositionedVisualNode => {
    const style = getVisualStyle(node);
    const isCollapsed = visibleState.effectiveCollapsedIds.has(node.id);
    const hiddenCount = visibleState.hiddenDescendantCounts.get(node.id) ?? 0;
    const isMatch = visibleState.matchedNodeIds.has(node.id);
    const isSelected = options.selectedNodeId === node.id;
    const isHovered = options.hoveredNodeId === node.id;
    const totalDesc = node.metadata.descendantCount;
    const degree = (node.parentId ? 1 : 0) + node.children.length;

    const citations =
      node.type === 'blockquote'
        ? [
            {
              id: `cit_${node.id}`,
              sourceTitle: node.metadata.author || 'Primary Source',
              quoteSnippet: node.metadata.rawText,
            },
          ]
        : [];

    const metadataEntries: Array<{ label: string; value: string; category?: 'system' | 'epistemic' | 'relational' }> = [
      { label: 'Node Type', value: node.type, category: 'system' },
      { label: 'Depth', value: String(node.depth), category: 'system' },
      { label: 'Source Lines', value: `L${node.sourceRange.startLine}–L${node.sourceRange.endLine}`, category: 'epistemic' },
    ];
    if (node.metadata.author) {
      metadataEntries.push({ label: 'Attribution', value: node.metadata.author, category: 'epistemic' });
    }
    if (node.metadata.operator) {
      metadataEntries.push({ label: 'Operator', value: node.metadata.operator, category: 'relational' });
    }
    if (totalDesc > 0) {
      metadataEntries.push({ label: 'Descendants', value: String(totalDesc), category: 'system' });
    }

    const pNode: PositionedVisualNode = {
      id: node.id,
      title: node.label,
      description: node.metadata.rawText || node.label,
      quoteText: node.type === 'blockquote' ? node.metadata.rawText : (node.metadata.author ? node.metadata.rawText : undefined),
      quoteAuthor: node.metadata.author,
      systemStage:
        node.type === 'root'
          ? 'Stage I: Existential Ground'
          : node.type === 'orphan'
          ? 'Unresolved Aporia'
          : node.depth === 1
          ? 'Stage II: Conceptual Branches'
          : node.depth === 2
          ? 'Stage III: Dialectical Tension'
          : 'Stage IV: Granular Synthesis',
      thematicGroup: style.thematicGroup,
      citations,
      metadata: metadataEntries,
      connectedNodeIds: [
        ...(node.parentId ? [node.parentId] : []),
        ...node.children.map((c) => c.id),
      ],
      level: node.depth,
      type: node.type,
      radius: style.radius,
      particleCount: node.depth <= 1 ? 16 : 8,
      color: style.color,
      glowColor: style.glowColor,
      x,
      y,
      parent: parentPos,
      isMatch,
      isFolded: isCollapsed,
      childCount: totalDesc,
      hiddenCount,
      degree,
      isClusterHub: node.depth <= 1 || totalDesc >= 4,
      clusterId: node.depth <= 1 ? node.id : (parentPos?.clusterId || doc.root.id),
      nodeKind: node.type === 'root' ? 'document-hub' : node.type === 'heading' ? 'section' : 'concept',
      confidenceStatus: 'source-explicit',
      processingMode: 'STRUCTURALLY_INGESTED',
      priorityScore: isSelected
        ? 10000
        : isHovered
        ? 9000
        : isMatch
        ? 7500
        : node.depth === 0
        ? 6000
        : Math.max(400, 4200 - node.depth * 550 + totalDesc * 40),
    };

    return pNode;
  };

  let maxOrbitalRadius = 260;

  const placeSubtree = (
    node: NormalizedTreeNode,
    parentPos: PositionedVisualNode | undefined,
    angleStart: number,
    angleSpan: number
  ) => {
    let x = 0;
    let y = 0;
    if (parentPos) {
      const midAngle = angleStart + angleSpan * 0.5;
      // Gentle deterministic organic radial jitter so deep constellations breathe naturally
      const organicJitter = (rng() - 0.5) * Math.min(0.14, angleSpan * 0.18);
      const theta = midAngle + organicJitter;
      const baseStep = node.depth === 1 ? 265 : node.depth === 2 ? 205 : Math.max(135, 185 - node.depth * 6);
      const radius = (node.depth === 1 ? baseStep : Math.hypot(parentPos.x, parentPos.y) + baseStep) * linkMult;
      if (radius > maxOrbitalRadius) maxOrbitalRadius = radius;
      x = Math.cos(theta) * radius;
      y = Math.sin(theta) * radius;
    }

    const posNode = toPositionedNode(node, x, y, parentPos);
    positionedNodes.push(posNode);
    posById.set(node.id, posNode);

    if (parentPos) {
      const isHighlighted =
        options.selectedNodeId === node.id ||
        options.selectedNodeId === parentPos.id ||
        options.hoveredNodeId === node.id ||
        options.hoveredNodeId === parentPos.id ||
        Boolean(posNode.isMatch);
      bundledEdges.push({
        id: `hm_e_${parentPos.id}-->${node.id}`,
        source: parentPos.id,
        target: node.id,
        sourceX: parentPos.x,
        sourceY: parentPos.y,
        targetX: posNode.x,
        targetY: posNode.y,
        relationType: node.type === 'blockquote' ? 'ARTICULATES' : 'CONTAINS',
        edgeCategory: 'structural',
        bundleCount: 1,
        isMetaEdge: false,
        isHighlighted,
      });
    }

    if (node.children.length === 0 || visibleState.effectiveCollapsedIds.has(node.id)) {
      return;
    }

    const visibleChildren = node.children.filter((c) => visibleIdSet.has(c.id));
    if (visibleChildren.length === 0) return;

    const totalWeight = visibleChildren.reduce((sum, c) => sum + computeVisibleLeafWeight(c), 0);
    let cursor = angleStart;
    for (const child of visibleChildren) {
      const childWeight = computeVisibleLeafWeight(child);
      const childSpan = (angleSpan * childWeight) / Math.max(1, totalWeight);
      placeSubtree(child, posNode, cursor, childSpan);
      cursor += childSpan;
    }
  };

  placeSubtree(doc.root, undefined, -Math.PI, Math.PI * 2);

  // Place degree === 0 orphans on a serene outer aporia orbit so they are never lost or falsely linked
  const orphanRingRadius = (maxOrbitalRadius + 220) * linkMult;
  visibleState.visibleOrphans.forEach((orphan, idx) => {
    const theta = -Math.PI / 3 + (idx * Math.PI * 2) / Math.max(1, visibleState.visibleOrphans.length);
    const ox = Math.cos(theta) * orphanRingRadius;
    const oy = Math.sin(theta) * orphanRingRadius;
    const posOrphan = toPositionedNode(orphan, ox, oy, undefined);
    posOrphan.degree = 0;
    positionedNodes.push(posOrphan);
    posById.set(orphan.id, posOrphan);
  });

  return { positionedNodes, bundledEdges };
}

/**
 * Clean round-trip Markdown serialization of a NormalizedTreeDocument.
 */
export function serializeTreeToMarkdown(doc: NormalizedTreeDocument): string {
  const out: string[] = [];

  const emitNode = (node: NormalizedTreeNode, listIndentLevel: number) => {
    if (node.type === 'root') {
      out.push(`# ${node.label}`);
      if (node.metadata.rawText) {
        out.push('', node.metadata.rawText);
      }
      for (const child of node.children) {
        emitNode(child, 0);
      }
      return;
    }

    if (node.type === 'heading') {
      const lvl = Math.min(6, Math.max(2, node.metadata.headingLevel ?? node.depth + 1));
      out.push('', `${'#'.repeat(lvl)} ${node.label}`);
      if (node.metadata.rawText && node.metadata.rawText !== node.label) {
        out.push(node.metadata.rawText);
      }
      for (const child of node.children) {
        emitNode(child, 0);
      }
      return;
    }

    if (node.type === 'blockquote') {
      const quoteBody = node.metadata.rawText || node.label;
      out.push('');
      for (const line of quoteBody.split('\n')) {
        out.push(`> ${line}`);
      }
      if (node.metadata.author) {
        out.push(`> — ${node.metadata.author}`);
      }
      return;
    }

    if (node.type === 'code') {
      out.push('', `\`\`\`${node.metadata.codeLanguage || ''}`, node.metadata.rawText || '', '```');
      return;
    }

    // List item
    const indent = '  '.repeat(listIndentLevel);
    const marker = node.metadata.listOrdered ? '1.' : '-';
    out.push(`${indent}${marker} ${node.label}`);
    for (const child of node.children) {
      emitNode(child, listIndentLevel + 1);
    }
  };

  emitNode(doc.root, 0);

  if (doc.orphans.length > 0) {
    out.push('');
    for (const orphan of doc.orphans) {
      out.push(`::orphan:: ${orphan.label}`);
    }
  }

  return out.join('\n').trim() + '\n';
}

/**
 * Clean portable JSON serialization of a NormalizedTreeDocument.
 */
export function serializeTreeToJson(doc: NormalizedTreeDocument): string {
  return JSON.stringify(
    {
      schema: 'hypermarkmap-tree-v1',
      sourceHash: doc.sourceHash,
      totalNodes: doc.totalNodes,
      maxDepth: doc.maxDepth,
      root: doc.root,
      orphans: doc.orphans,
    },
    null,
    2
  );
}

/**
 * Rich default Live Markdown corpus demonstrating headings, deep nested lists,
 * verbatim blockquotes with thinker attribution, fenced code immunity,
 * philosophical Unicode symbols, and an isolated orphan aporia.
 */
export const DEFAULT_LIVE_MARKDOWN_CORPUS = `# JOURNAL314 Ω — Nihiltheistic Hypermap

## Friedrich Nietzsche — Active Nihilism
> What does nihilism mean? That the highest values devaluate themselves. The aim is lacking; "why?" finds no answer.
> — Friedrich Nietzsche
- Collapse of Transcendent Guarantees
  - Passive Exhaustion vs. Active Clearing
  - Shadow of the Dead God
- Umwertung — Transvaluation of Values
  - Amor Fati as Affirmative Threshold
  - Eternal Recurrence as Existential Weight

## Martin Heidegger — Das Nichts & Angst
> Anxiety makes manifest the nothing.
> — Martin Heidegger
- Ontological Difference
  - Being (Sein) vs. Beings (Seiendes)
  - Abgrund — The Groundless Ground (Ø)
- Critique of Onto-Theology
  - Clearing (Lichtung) and Concealment
  - Gelassenheit — Meditative Releasement

## Meister Eckhart — Apophatic Mysticism
> I pray God to rid me of God.
> — Meister Eckhart
- Gottheit Beyond Creator-Image (◦)
  - Abgeschiedenheit (Detachment)
  - Durchbruch (Breakthrough into Silence)
- Via Negativa as Epistemic Discipline
  - Unsaying Conceptual Idols

## Nishitani Keiji — Field of Śūnyatā
> Emptiness is not something outside of being; it is the field on which beings are truly themselves.
> — Nishitani Keiji
- Overcoming Relative Nihilism From Within
  - Absolute Nothingness (zettai mu)
  - Basho — Topos of Place (☍)
- Comparative Firewall (⛨)
  - Heidegger's Nichts is NOT Śūnyatā
  - Dependent Co-Arising (pratītyasamutpāda) vs. Seinsfrage

## Simone Weil — Decreation & Attention
> Decreation: to make something created pass into the uncreated.
> — Simone Weil
- Gravity and Grace (△)
  - Affliction Without Imaginary Consolation
  - Kenōsis as Radical Self-Emptying

## Formal Verification Protocol
\`\`\`text
# Lines starting with # inside fenced code blocks NEVER spawn false headings
- Bullet lines inside code fences stay strictly inside the code block
check(quote_span) === source.slice(start, end)
\`\`\`

::orphan:: Unresolved Aporia: Can Apophatic Silence Be Indexed Without Betraying Itself?
`;

/**
 * Publication-Grade Visual & Outline Export Service (Pass 4)
 *
 * Exports clean, unclipped, zero-UI-chrome artifacts directly from the active
 * graph geometry:
 *  - High-resolution SVG with mineral orb glows, subtle hub flares, slate-to-steel
 *    cubic-bezier filaments, and XML-escaped typography (cosmic dark or transparent)
 *  - High-resolution 2x Retina PNG (cosmic dark or transparent)
 *  - Clean hierarchical Markdown outline
 */

import type { BundledVisualEdge, PositionedVisualNode } from '../../utils/graphSpatialEngine';
import { formatCanvasDisplayLabel } from '../../utils/graphSpatialEngine';
import {
  CosmicOrbCache,
  computeCosmicBezierControls,
  drawCosmicBezierFilament,
} from '../../utils/cosmicOrbCache';
import {
  cleanScholarlyLabel,
  serializeTreeToMarkdown,
  type NormalizedTreeDocument,
} from '../../utils/hypermarkmapEngine';

export type VisualExportBackground = 'cosmic' | 'transparent';

export interface VisualExportOptions {
  background: VisualExportBackground;
  title?: string;
  padding?: number;
  scale?: number;
  maxDimension?: number;
  includeLabels?: boolean;
}

export function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function computeGraphBounds(nodes: PositionedVisualNode[], padding: number) {
  if (nodes.length === 0) {
    return { minX: -300, minY: -200, maxX: 300, maxY: 200, width: 600, height: 400 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
    const r = (n.radius || 10) * 3.5 + 80;
    if (n.x - r < minX) minX = n.x - r;
    if (n.y - r < minY) minY = n.y - r;
    if (n.x + r > maxX) maxX = n.x + r;
    if (n.y + r > maxY) maxY = n.y + r;
  }

  if (!Number.isFinite(minX)) {
    return { minX: -300, minY: -200, maxX: 300, maxY: 200, width: 600, height: 400 };
  }

  minX -= padding;
  minY -= padding;
  maxX += padding;
  maxY += padding;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(400, maxX - minX),
    height: Math.max(300, maxY - minY),
  };
}

/**
 * Generates a standalone, unclipped, publication-grade SVG string stripped of all UI chrome.
 */
export function exportGraphToSvgString(
  nodes: PositionedVisualNode[],
  edges: BundledVisualEdge[],
  options: VisualExportOptions = { background: 'cosmic' }
): string {
  const padding = options.padding ?? 96;
  const includeLabels = options.includeLabels ?? true;
  const bounds = computeGraphBounds(nodes, padding);
  const titleText = escapeXml(options.title || 'JOURNAL314 Ω — Nihiltheistic Hypermap');

  const nodeById = new Map<string, PositionedVisualNode>();
  for (const n of nodes) {
    nodeById.set(n.id, n);
  }

  // Build structural parent-child edges + cross edges without duplicates
  const renderedEdges: Array<{
    sx: number;
    sy: number;
    tx: number;
    ty: number;
    highlighted: boolean;
  }> = [];
  const edgePairSeen = new Set<string>();

  for (const n of nodes) {
    if (n.parent && nodeById.has(n.parent.id)) {
      const key = `${n.parent.id}-->${n.id}`;
      if (!edgePairSeen.has(key)) {
        edgePairSeen.add(key);
        renderedEdges.push({
          sx: n.parent.x,
          sy: n.parent.y,
          tx: n.x,
          ty: n.y,
          highlighted: (n.level ?? 0) <= 1,
        });
      }
    }
  }

  for (const e of edges) {
    const key = `${e.source}-->${e.target}`;
    if (edgePairSeen.has(key)) continue;
    const s = nodeById.get(e.source);
    const t = nodeById.get(e.target);
    if (!s || !t) continue;
    edgePairSeen.add(key);
    renderedEdges.push({
      sx: s.x,
      sy: s.y,
      tx: t.x,
      ty: t.y,
      highlighted: Boolean(e.isHighlighted),
    });
  }

  const lines: string[] = [];
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.minX.toFixed(1)} ${bounds.minY.toFixed(1)} ${bounds.width.toFixed(1)} ${bounds.height.toFixed(1)}" width="${Math.round(bounds.width)}" height="${Math.round(bounds.height)}" role="img" aria-label="${titleText}">`
  );
  lines.push(`  <title>${titleText}</title>`);
  lines.push('  <defs>');
  lines.push('    <radialGradient id="hm-bg" cx="50%" cy="48%" r="72%">');
  lines.push('      <stop offset="0%" stop-color="#1b2029"/>');
  lines.push('      <stop offset="55%" stop-color="#151920"/>');
  lines.push('      <stop offset="100%" stop-color="#12151a"/>');
  lines.push('    </radialGradient>');
  lines.push('    <radialGradient id="hm-orb-primary" cx="42%" cy="42%" r="58%">');
  lines.push('      <stop offset="0%" stop-color="#f4f7fb" stop-opacity="0.98"/>');
  lines.push('      <stop offset="35%" stop-color="#cbd5e1" stop-opacity="0.90"/>');
  lines.push('      <stop offset="68%" stop-color="#7e97b0" stop-opacity="0.32"/>');
  lines.push('      <stop offset="100%" stop-color="#7e97b0" stop-opacity="0"/>');
  lines.push('    </radialGradient>');
  lines.push('    <radialGradient id="hm-orb-secondary" cx="42%" cy="42%" r="58%">');
  lines.push('      <stop offset="0%" stop-color="#f4f7fb" stop-opacity="0.94"/>');
  lines.push('      <stop offset="38%" stop-color="#7e97b0" stop-opacity="0.88"/>');
  lines.push('      <stop offset="70%" stop-color="#4e6175" stop-opacity="0.28"/>');
  lines.push('      <stop offset="100%" stop-color="#4e6175" stop-opacity="0"/>');
  lines.push('    </radialGradient>');
  lines.push('    <linearGradient id="hm-filament" x1="0%" y1="0%" x2="100%" y2="100%">');
  lines.push('      <stop offset="0%" stop-color="#cbd5e1" stop-opacity="0.58"/>');
  lines.push('      <stop offset="55%" stop-color="#7e97b0" stop-opacity="0.46"/>');
  lines.push('      <stop offset="100%" stop-color="#9aa6b8" stop-opacity="0.54"/>');
  lines.push('    </linearGradient>');
  lines.push('  </defs>');

  if (options.background === 'cosmic') {
    lines.push(
      `  <rect x="${bounds.minX.toFixed(1)}" y="${bounds.minY.toFixed(1)}" width="${bounds.width.toFixed(1)}" height="${bounds.height.toFixed(1)}" fill="url(#hm-bg)"/>`
    );
    // Subtle concentric guide rings centered on origin
    lines.push('  <g fill="none" opacity="0.14">');
    for (const ring of [265, 470, 690, 940]) {
      lines.push(`    <circle cx="0" cy="0" r="${ring}" stroke="#7e97b0" stroke-width="0.9"/>`);
    }
    lines.push('  </g>');
  }

  // Layer 1: Sweeping cubic-bezier mineral filaments
  lines.push('  <g fill="none" stroke-linecap="round">');
  for (const edge of renderedEdges) {
    const { cp1x, cp1y, cp2x, cp2y } = computeCosmicBezierControls(edge.sx, edge.sy, edge.tx, edge.ty);
    const strokeWidth = edge.highlighted ? '1.8' : '1.15';
    const opacity = edge.highlighted ? '0.78' : '0.42';
    lines.push(
      `    <path d="M ${edge.sx.toFixed(1)} ${edge.sy.toFixed(1)} C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${edge.tx.toFixed(1)} ${edge.ty.toFixed(1)}" stroke="url(#hm-filament)" stroke-width="${strokeWidth}" opacity="${opacity}"/>`
    );
  }
  lines.push('  </g>');

  // Layer 2: Luminous multi-layer orbs & hub diffraction flares
  lines.push('  <g>');
  for (const node of nodes) {
    const r = Math.max(4, node.radius || 9);
    const level = node.level ?? 0;
    const isHub = Boolean(node.isClusterHub || level <= 1);
    const usePrimary = isHub || level <= 1 || node.type === 'blockquote';
    const gradId = usePrimary ? 'hm-orb-primary' : 'hm-orb-secondary';
    const haloR = r * (isHub ? 3.2 : 2.4);

    lines.push(`    <circle cx="${node.x.toFixed(1)}" cy="${node.y.toFixed(1)}" r="${haloR.toFixed(1)}" fill="url(#${gradId})"/>`);
    if (isHub) {
      const flare = r * 2.4;
      lines.push(
        `    <line x1="${(node.x - flare).toFixed(1)}" y1="${node.y.toFixed(1)}" x2="${(node.x + flare).toFixed(1)}" y2="${node.y.toFixed(1)}" stroke="#e6ecf5" stroke-width="1.1" opacity="0.38"/>`
      );
      lines.push(
        `    <line x1="${node.x.toFixed(1)}" y1="${(node.y - flare).toFixed(1)}" x2="${node.x.toFixed(1)}" y2="${(node.y + flare).toFixed(1)}" stroke="#e6ecf5" stroke-width="1.1" opacity="0.38"/>`
      );
    }
    lines.push(`    <circle cx="${node.x.toFixed(1)}" cy="${node.y.toFixed(1)}" r="${(r * 0.58).toFixed(1)}" fill="#f4f7fb" opacity="0.92"/>`);
  }
  lines.push('  </g>');

  // Layer 3: Crisp sans-serif node labels (XML-escaped)
  if (includeLabels) {
    lines.push('  <g font-family="Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" text-anchor="middle">');
    const maxLabels = Math.min(nodes.length, 450);
    const sorted = [...nodes].sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0));
    for (let i = 0; i < maxLabels; i++) {
      const node = sorted[i];
      const baseLabel = cleanScholarlyLabel(formatCanvasDisplayLabel(node.title, node.nodeKind, 34));
      if (!baseLabel) continue;
      const badge = node.isFolded && node.hiddenCount && node.hiddenCount > 0 ? ` (${node.hiddenCount})` : '';
      const fullLabel = escapeXml(`${baseLabel}${badge}`);
      const r = Math.max(4, node.radius || 9);
      const level = node.level ?? 0;
      const fontSize = level === 0 ? 15 : level === 1 ? 12.5 : 10.5;
      const fill = level <= 1 ? '#f0f9ff' : '#cbd5e1';
      lines.push(
        `    <text x="${node.x.toFixed(1)}" y="${(node.y + r + fontSize + 6).toFixed(1)}" font-size="${fontSize}" font-weight="${level <= 1 ? 600 : 400}" fill="${fill}">${fullLabel}</text>`
      );
    }
    lines.push('  </g>');
  }

  lines.push('</svg>');
  return lines.join('\n');
}

/**
 * Renders the active topology onto a clean, unclipped 2x Retina offscreen PNG Canvas
 * stripped of all transient UI chrome.
 */
export async function exportGraphToPngBlob(
  nodes: PositionedVisualNode[],
  edges: BundledVisualEdge[],
  options: VisualExportOptions = { background: 'cosmic', scale: 2, maxDimension: 4096 }
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('PNG export requires a browser canvas environment.');
  }

  const padding = options.padding ?? 96;
  const bounds = computeGraphBounds(nodes, padding);
  const maxDim = options.maxDimension ?? 4096;
  const desiredScale = options.scale ?? 2;
  const fitScale = Math.min(desiredScale, maxDim / Math.max(bounds.width, bounds.height));

  const pixelWidth = Math.max(320, Math.round(bounds.width * fitScale));
  const pixelHeight = Math.max(240, Math.round(bounds.height * fitScale));

  const canvas = document.createElement('canvas');
  canvas.width = pixelWidth;
  canvas.height = pixelHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D context for PNG export.');
  }

  if (options.background === 'cosmic') {
    const grad = ctx.createRadialGradient(
      pixelWidth * 0.5,
      pixelHeight * 0.48,
      20,
      pixelWidth * 0.5,
      pixelHeight * 0.5,
      Math.max(pixelWidth, pixelHeight) * 0.85
    );
    grad.addColorStop(0, '#1b2029');
    grad.addColorStop(0.55, '#151920');
    grad.addColorStop(1, '#12151a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, pixelWidth, pixelHeight);
  }

  ctx.save();
  ctx.scale(fitScale, fitScale);
  ctx.translate(-bounds.minX, -bounds.minY);

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const seenEdge = new Set<string>();

  for (const n of nodes) {
    if (n.parent && nodeById.has(n.parent.id)) {
      const key = `${n.parent.id}-->${n.id}`;
      seenEdge.add(key);
      drawCosmicBezierFilament(ctx, {
        sx: n.parent.x,
        sy: n.parent.y,
        tx: n.x,
        ty: n.y,
        isHighlighted: (n.level ?? 0) <= 1,
        scale: 1,
      });
    }
  }

  for (const e of edges) {
    const key = `${e.source}-->${e.target}`;
    if (seenEdge.has(key)) continue;
    const s = nodeById.get(e.source);
    const t = nodeById.get(e.target);
    if (!s || !t) continue;
    seenEdge.add(key);
    drawCosmicBezierFilament(ctx, {
      sx: s.x,
      sy: s.y,
      tx: t.x,
      ty: t.y,
      isHighlighted: Boolean(e.isHighlighted),
      bundleCount: e.bundleCount,
      scale: 1,
    });
  }

  const orbCache = new CosmicOrbCache();
  for (const n of nodes) {
    const isHub = Boolean(n.isClusterHub || (n.level ?? 0) <= 1);
    orbCache.drawOrb(ctx, n.x, n.y, {
      radius: Math.max(4, n.radius || 9),
      coreColor: n.color || (isHub ? '#cbd5e1' : '#7e97b0'),
      haloColor: isHub ? '#cbd5e1' : '#7e97b0',
      isHub,
      state: n.isFolded ? 'collapsed' : 'normal',
    });
  }

  if (options.includeLabels ?? true) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const sorted = [...nodes].sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0));
    const maxLabels = Math.min(sorted.length, 400);
    for (let i = 0; i < maxLabels; i++) {
      const n = sorted[i];
      const baseLabel = cleanScholarlyLabel(formatCanvasDisplayLabel(n.title, n.nodeKind, 34));
      if (!baseLabel) continue;
      const badge = n.isFolded && n.hiddenCount && n.hiddenCount > 0 ? ` (${n.hiddenCount})` : '';
      const level = n.level ?? 0;
      const fontSize = level === 0 ? 15 : level === 1 ? 12.5 : 10.5;
      ctx.font = `${level <= 1 ? '600' : '400'} ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = level <= 1 ? '#f0f9ff' : '#cbd5e1';
      ctx.fillText(`${baseLabel}${badge}`, n.x, n.y + (n.radius || 9) + 8);
    }
  }

  ctx.restore();
  orbCache.clear();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG blob.'));
    }, 'image/png');
  });
}

/**
 * Serializes either a NormalizedTreeDocument or any active positioned graph into clean Markdown.
 */
export function exportGraphToMarkdownString(
  nodes: PositionedVisualNode[],
  activeTreeDoc?: NormalizedTreeDocument | null,
  title = 'JOURNAL314 Ω — Nihiltheistic Hypermap'
): string {
  if (activeTreeDoc) {
    return serializeTreeToMarkdown(activeTreeDoc);
  }

  const childrenByParent = new Map<string, PositionedVisualNode[]>();
  const roots: PositionedVisualNode[] = [];

  for (const n of nodes) {
    if (n.parent?.id) {
      const list = childrenByParent.get(n.parent.id) || [];
      list.push(n);
      childrenByParent.set(n.parent.id, list);
    } else {
      roots.push(n);
    }
  }

  const out: string[] = [`# ${cleanScholarlyLabel(title)}`];
  const visited = new Set<string>();

  const walk = (node: PositionedVisualNode, depth: number) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    const label = cleanScholarlyLabel(node.title || node.id);
    if (depth === 0) {
      if (label !== cleanScholarlyLabel(title)) {
        out.push('', `## ${label}`);
      }
    } else if (depth <= 4) {
      out.push('', `${'#'.repeat(Math.min(6, depth + 1))} ${label}`);
    } else {
      out.push(`${'  '.repeat(depth - 5)}- ${label}`);
    }

    if (node.quoteText) {
      out.push(`> ${cleanScholarlyLabel(node.quoteText)}`);
      if (node.quoteAuthor) {
        out.push(`> — ${cleanScholarlyLabel(node.quoteAuthor)}`);
      }
    } else if (node.description && node.description !== node.title && node.description.length < 400) {
      out.push(cleanScholarlyLabel(node.description));
    }

    const kids = childrenByParent.get(node.id) || [];
    for (const kid of kids) {
      walk(kid, depth + 1);
    }
  };

  for (const r of roots) {
    walk(r, 0);
  }

  // Emit any remaining unvisited nodes as explicit orphans
  for (const n of nodes) {
    if (!visited.has(n.id)) {
      out.push('', `::orphan:: ${cleanScholarlyLabel(n.title || n.id)}`);
    }
  }

  return out.join('\n').trim() + '\n';
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

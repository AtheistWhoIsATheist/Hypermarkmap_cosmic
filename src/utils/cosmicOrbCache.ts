/**
 * Mineral Orb Sprite Cache & Organic Filament Renderer
 *
 * Implements the smoky gunmetal scholarly graph visual language:
 *  - Memoized offscreen <canvas> radial-gradient orb + subtle mineral halo sprites
 *    eliminating per-frame createRadialGradient thrash at 1,500–2,500+ nodes.
 *  - Subtle concentric slate guide rings on a smoky gunmetal backdrop (#12151a).
 *  - Calm cubic-bezier mineral slate filaments.
 */

export type OrbVisualState = 'normal' | 'hover' | 'selected' | 'focused' | 'match' | 'collapsed' | 'dimmed';

export interface OrbDrawOptions {
  radius: number;
  coreColor: string;
  haloColor: string;
  isHub?: boolean;
  state: OrbVisualState;
  reducedMotion?: boolean;
}

export interface FilamentDrawOptions {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  isHighlighted?: boolean;
  isFocused?: boolean;
  isDimmed?: boolean;
  bundleCount?: number;
  startColor?: string;
  endColor?: string;
  scale?: number;
}

const MAX_CACHE_ENTRIES = 256;

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [Number.isFinite(r) ? r : 163, Number.isFinite(g) ? g : 173, Number.isFinite(b) ? b : 184];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [Number.isFinite(r) ? r : 163, Number.isFinite(g) ? g : 173, Number.isFinite(b) ? b : 184];
  }
  return [163, 173, 184];
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/**
 * LRU-bounded offscreen canvas sprite cache for restrained mineral orbs.
 */
export class CosmicOrbCache {
  private sprites = new Map<string, { canvas: HTMLCanvasElement; halfSize: number }>();

  public clear(): void {
    this.sprites.clear();
  }

  public getCacheSize(): number {
    return this.sprites.size;
  }

  public drawOrb(ctx: CanvasRenderingContext2D, x: number, y: number, opts: OrbDrawOptions): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(opts.radius) || opts.radius <= 0) {
      return;
    }

    const qRadius = Math.max(3, Math.round(opts.radius / 1.5) * 1.5);
    const haloHex = opts.haloColor.startsWith('#') ? opts.haloColor : opts.coreColor;
    const key = `${qRadius}|${opts.coreColor}|${haloHex}|${opts.isHub ? 1 : 0}|${opts.state}`;

    let entry = this.sprites.get(key);
    if (!entry && typeof document !== 'undefined') {
      entry = this.bakeSprite(qRadius, opts.coreColor, haloHex, Boolean(opts.isHub), opts.state);
      if (this.sprites.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = this.sprites.keys().next().value;
        if (oldestKey) this.sprites.delete(oldestKey);
      }
      this.sprites.set(key, entry);
    }

    if (entry) {
      ctx.drawImage(entry.canvas, x - entry.halfSize, y - entry.halfSize, entry.halfSize * 2, entry.halfSize * 2);
      return;
    }

    ctx.beginPath();
    ctx.arc(x, y, qRadius, 0, Math.PI * 2);
    ctx.fillStyle = opts.coreColor;
    ctx.fill();
  }

  private bakeSprite(
    radius: number,
    coreColor: string,
    haloColor: string,
    isHub: boolean,
    state: OrbVisualState
  ): { canvas: HTMLCanvasElement; halfSize: number } {
    const haloMultiplier =
      state === 'selected' || state === 'focused'
        ? 3.6
        : state === 'hover' || state === 'match'
        ? 3.2
        : isHub
        ? 2.9
        : 2.3;

    const halfSize = Math.ceil(radius * haloMultiplier) + 6;
    const size = halfSize * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    if (!g) return { canvas, halfSize };

    const cx = halfSize;
    const cy = halfSize;
    const coreRgb = parseHexToRgb(coreColor);
    const haloRgb = parseHexToRgb(haloColor);
    const isDimmed = state === 'dimmed';
    const alphaScale = isDimmed ? 0.2 : 1.0;

    // 1. Subtle soft radial outer aura
    const outerRadius = radius * haloMultiplier;
    const outerGrad = g.createRadialGradient(cx, cy, radius * 0.25, cx, cy, outerRadius);
    outerGrad.addColorStop(0, rgba(coreRgb, (isHub ? 0.42 : 0.28) * alphaScale));
    outerGrad.addColorStop(0.35, rgba(haloRgb, (isHub ? 0.18 : 0.12) * alphaScale));
    outerGrad.addColorStop(0.7, rgba(haloRgb, 0.04 * alphaScale));
    outerGrad.addColorStop(1, rgba(haloRgb, 0));

    g.fillStyle = outerGrad;
    g.beginPath();
    g.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    g.fill();

    // 2. Refined mineral core orb (cool silver-slate highlight fading into mineral body)
    const coreGrad = g.createRadialGradient(
      cx - radius * 0.22,
      cy - radius * 0.22,
      radius * 0.08,
      cx,
      cy,
      radius * 1.04
    );
    coreGrad.addColorStop(0, `rgba(238, 242, 247, ${(0.95 * alphaScale).toFixed(3)})`);
    coreGrad.addColorStop(0.45, rgba(coreRgb, 0.92 * alphaScale));
    coreGrad.addColorStop(1, rgba(haloRgb, 0.72 * alphaScale));

    g.fillStyle = coreGrad;
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.fill();

    // Hairline rim for crispness against #12151a
    g.strokeStyle = rgba([226, 232, 240], (isHub ? 0.36 : 0.2) * alphaScale);
    g.lineWidth = 0.9;
    g.stroke();

    // 3. Crisp state indicator rings (selected / focused / hover / match / collapsed)
    if (state === 'selected' || state === 'focused') {
      g.strokeStyle = 'rgba(226, 232, 240, 0.92)';
      g.lineWidth = 1.9;
      g.beginPath();
      g.arc(cx, cy, radius + 4.5, 0, Math.PI * 2);
      g.stroke();

      g.strokeStyle = 'rgba(200, 155, 84, 0.55)';
      g.lineWidth = 1.1;
      g.beginPath();
      g.arc(cx, cy, radius + 8.5, 0, Math.PI * 2);
      g.stroke();
    } else if (state === 'hover') {
      g.strokeStyle = 'rgba(203, 213, 225, 0.85)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(cx, cy, radius + 3.5, 0, Math.PI * 2);
      g.stroke();
    } else if (state === 'match') {
      g.strokeStyle = 'rgba(200, 155, 84, 0.95)';
      g.lineWidth = 2.0;
      g.beginPath();
      g.arc(cx, cy, radius + 5, 0, Math.PI * 2);
      g.stroke();
    } else if (state === 'collapsed') {
      g.strokeStyle = 'rgba(154, 166, 184, 0.72)';
      g.lineWidth = 1.4;
      g.setLineDash([3, 3]);
      g.beginPath();
      g.arc(cx, cy, radius + 4, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }

    return { canvas, halfSize };
  }
}

/**
 * Computes calm organic cubic-bezier control points between two endpoints.
 */
export function computeCosmicBezierControls(
  sx: number,
  sy: number,
  tx: number,
  ty: number
): { cp1x: number; cp1y: number; cp2x: number; cp2y: number } {
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const curvature = Math.min(64, dist * 0.14);
  const nx = -dy / dist;
  const ny = dx / dist;

  const sign = (sx + sy) % 2 >= 0 ? 1 : -1;

  const cp1x = sx + dx * 0.34 + nx * curvature * 0.7 * sign;
  const cp1y = sy + dy * 0.34 + ny * curvature * 0.7 * sign;
  const cp2x = sx + dx * 0.68 - nx * curvature * 0.32 * sign;
  const cp2y = sy + dy * 0.68 - ny * curvature * 0.32 * sign;

  return { cp1x, cp1y, cp2x, cp2y };
}

const rgbCache = new Map<string, [number, number, number]>();
function getCachedRgb(hex: string): [number, number, number] {
  let cached = rgbCache.get(hex);
  if (!cached) {
    cached = parseHexToRgb(hex);
    if (rgbCache.size < 128) rgbCache.set(hex, cached);
  }
  return cached;
}

const backdropGradientCache = new WeakMap<
  CanvasRenderingContext2D,
  { width: number; height: number; grad: CanvasGradient }
>();

/**
 * Draws a calm cubic-bezier mineral filament connecting hierarchy nodes.
 */
export function drawCosmicBezierFilament(
  ctx: CanvasRenderingContext2D,
  opts: FilamentDrawOptions
): void {
  const {
    sx,
    sy,
    tx,
    ty,
    isHighlighted = false,
    isFocused = false,
    isDimmed = false,
    bundleCount = 1,
    startColor = '#9aa6b8',
    scale = 1,
  } = opts;

  const { cp1x, cp1y, cp2x, cp2y } = computeCosmicBezierControls(sx, sy, tx, ty);

  const baseAlpha = isDimmed ? 0.07 : isFocused || isHighlighted ? 0.72 : 0.22;
  const strokeRgb = getCachedRgb(isHighlighted || isFocused ? '#e2e8f0' : startColor);

  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, tx, ty);

  const invScale = 1 / Math.max(0.35, Math.min(2.2, scale));
  const thickness =
    (isFocused || isHighlighted ? 1.85 : 1.0 + Math.min(1.4, Math.log2(Math.max(1, bundleCount)) * 0.4)) *
    invScale;

  if ((isFocused || isHighlighted) && !isDimmed) {
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.16)';
    ctx.lineWidth = thickness * 2.8;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.strokeStyle = rgba(strokeRgb, baseAlpha);
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/**
 * Draws the smoky gunmetal canvas backdrop (#12151a) with quiet concentric slate guide rings.
 */
export function drawCosmicMandalaBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  transform: { x: number; y: number; k: number },
  reducedMotion: boolean,
  timeSec: number
): void {
  let cached = backdropGradientCache.get(ctx);
  if (!cached || cached.width !== width || cached.height !== height) {
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      24,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.88
    );
    bgGrad.addColorStop(0, '#171b22');
    bgGrad.addColorStop(0.55, '#12151a');
    bgGrad.addColorStop(1, '#0e1116');
    cached = { width, height, grad: bgGrad };
    backdropGradientCache.set(ctx, cached);
  }
  ctx.fillStyle = cached.grad;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(transform.k, transform.k);

  const pulse = reducedMotion ? 1 : 0.94 + Math.sin(timeSec * 0.35) * 0.06;
  const ringRadii = [265, 470, 690, 940, 1250];
  const invScale = 1 / Math.max(0.25, transform.k);

  ctx.lineWidth = 0.85 * invScale;
  for (let i = 0; i < ringRadii.length; i++) {
    const r = ringRadii[i];
    const alpha = Math.max(0.018, (0.048 - i * 0.007) * pulse);
    ctx.strokeStyle =
      i % 2 === 0
        ? `rgba(180, 192, 208, ${alpha.toFixed(3)})`
        : `rgba(126, 151, 176, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (!reducedMotion) {
    ctx.strokeStyle = 'rgba(180, 192, 208, 0.026)';
    ctx.lineWidth = 0.7 * invScale;
    const maxR = ringRadii[ringRadii.length - 1];
    for (let s = 0; s < 12; s++) {
      const a = (s * Math.PI * 2) / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 140, Math.sin(a) * 140);
      ctx.lineTo(Math.cos(a) * maxR, Math.sin(a) * maxR);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Cosmic Orb Sprite Cache & Organic Filament Renderer (Pass 3 & Pass 5)
 *
 * Implements the luminous abyssal star-map visual language:
 *  - Memoized offscreen <canvas> radial-gradient orb + expansive halo + 4-point diffraction flare sprites
 *    eliminating per-frame createRadialGradient thrash at 1,500–2,500+ nodes.
 *  - Subtle concentric radial mandala & geometric depth rings on an abyssal cosmic navy canvas (#03060d).
 *  - Sweeping organic cubic-bezier cyan-to-violet gradient light filaments.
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
    return [Number.isFinite(r) ? r : 0, Number.isFinite(g) ? g : 240, Number.isFinite(b) ? b : 255];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [Number.isFinite(r) ? r : 0, Number.isFinite(g) ? g : 240, Number.isFinite(b) ? b : 255];
  }
  return [0, 240, 255];
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/**
 * LRU-bounded offscreen canvas sprite cache for luminous multi-layer orbs.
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

    // Quantize radius to 1.5px buckets for high cache hit rate without visible stepping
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

    // Fallback for non-DOM environments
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
        ? 4.6
        : state === 'hover' || state === 'match'
        ? 4.2
        : isHub
        ? 4.0
        : 3.1;

    const halfSize = Math.ceil(radius * haloMultiplier) + 4;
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
    const alphaScale = isDimmed ? 0.24 : 1.0;

    // 1. Expansive soft radial outer halo
    const outerRadius = radius * haloMultiplier;
    const outerGrad = g.createRadialGradient(cx, cy, radius * 0.2, cx, cy, outerRadius);
    outerGrad.addColorStop(0, rgba(coreRgb, (isHub ? 0.72 : 0.56) * alphaScale));
    outerGrad.addColorStop(0.28, rgba(haloRgb, (isHub ? 0.34 : 0.24) * alphaScale));
    outerGrad.addColorStop(0.62, rgba(haloRgb, 0.08 * alphaScale));
    outerGrad.addColorStop(1, rgba(haloRgb, 0));

    g.fillStyle = outerGrad;
    g.beginPath();
    g.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    g.fill();

    // 2. Subtle 4-point celestial diffraction flare for root/central hubs & selected/matched nodes
    if ((isHub || state === 'selected' || state === 'focused' || state === 'match') && !isDimmed) {
      const flareLen = radius * (state === 'selected' ? 3.8 : 3.0);
      const flareThick = Math.max(1.2, radius * 0.22);

      const drawFlareAxis = (angleRad: number, length: number, opacity: number) => {
        g.save();
        g.translate(cx, cy);
        g.rotate(angleRad);
        const fGrad = g.createLinearGradient(-length, 0, length, 0);
        fGrad.addColorStop(0, 'rgba(255,255,255,0)');
        fGrad.addColorStop(0.42, rgba(coreRgb, opacity * 0.65));
        fGrad.addColorStop(0.5, `rgba(255,255,255,${opacity.toFixed(3)})`);
        fGrad.addColorStop(0.58, rgba(coreRgb, opacity * 0.65));
        fGrad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = fGrad;
        g.beginPath();
        g.ellipse(0, 0, length, flareThick, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      };

      drawFlareAxis(0, flareLen, state === 'selected' ? 0.62 : 0.44);
      drawFlareAxis(Math.PI / 2, flareLen, state === 'selected' ? 0.62 : 0.44);
    }

    // 3. Luminous core orb (incandescent blue-white center fading to chromatic rim)
    const coreGrad = g.createRadialGradient(
      cx - radius * 0.22,
      cy - radius * 0.22,
      radius * 0.06,
      cx,
      cy,
      radius * 1.05
    );
    coreGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.98 * alphaScale).toFixed(3)})`);
    coreGrad.addColorStop(0.45, rgba(coreRgb, 0.92 * alphaScale));
    coreGrad.addColorStop(1, rgba(haloRgb, 0.65 * alphaScale));

    g.fillStyle = coreGrad;
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.fill();

    // 4. Crisp state indicator rings (selected / focused / hover / search match / collapsed)
    if (state === 'selected' || state === 'focused') {
      g.strokeStyle = 'rgba(0, 240, 255, 0.92)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx, cy, radius + 4.5, 0, Math.PI * 2);
      g.stroke();

      g.strokeStyle = 'rgba(167, 139, 250, 0.55)';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(cx, cy, radius + 8.5, 0, Math.PI * 2);
      g.stroke();
    } else if (state === 'hover') {
      g.strokeStyle = 'rgba(186, 230, 253, 0.85)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(cx, cy, radius + 3.5, 0, Math.PI * 2);
      g.stroke();
    } else if (state === 'match') {
      g.strokeStyle = 'rgba(56, 248, 255, 0.96)';
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(cx, cy, radius + 5, 0, Math.PI * 2);
      g.stroke();
    } else if (state === 'collapsed') {
      g.strokeStyle = 'rgba(56, 189, 248, 0.78)';
      g.lineWidth = 1.5;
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
 * Computes sweeping organic cubic-bezier control points between two endpoints
 * so filaments curve like cosmic energy streams instead of rigid right-angle trees.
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
  // Gentle perpendicular bow proportional to distance, capped for elegance
  const curvature = Math.min(72, dist * 0.16);
  const nx = -dy / dist;
  const ny = dx / dist;

  // Deterministic curve sign based on endpoint geometry so siblings fan gracefully
  const sign = (sx + sy) % 2 >= 0 ? 1 : -1;

  const cp1x = sx + dx * 0.34 + nx * curvature * 0.75 * sign;
  const cp1y = sy + dy * 0.34 + ny * curvature * 0.75 * sign;
  const cp2x = sx + dx * 0.68 - nx * curvature * 0.35 * sign;
  const cp2y = sy + dy * 0.68 - ny * curvature * 0.35 * sign;

  return { cp1x, cp1y, cp2x, cp2y };
}

/**
 * Draws a sweeping cubic-bezier light filament transitioning smoothly from
 * luminous cyan (#00f0ff) to cosmic violet (#8b5cf6 / #a78bfa).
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
    startColor = '#00f0ff',
    endColor = '#8b5cf6',
    scale = 1,
  } = opts;

  const { cp1x, cp1y, cp2x, cp2y } = computeCosmicBezierControls(sx, sy, tx, ty);

  const grad = ctx.createLinearGradient(sx, sy, tx, ty);
  const baseAlpha = isDimmed ? 0.06 : isFocused || isHighlighted ? 0.88 : 0.34;
  const startRgb = parseHexToRgb(startColor);
  const endRgb = parseHexToRgb(endColor);

  grad.addColorStop(0, rgba(startRgb, baseAlpha));
  grad.addColorStop(0.55, rgba([92, 168, 250], baseAlpha * 0.92));
  grad.addColorStop(1, rgba(endRgb, baseAlpha * 0.95));

  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, tx, ty);

  const invScale = 1 / Math.max(0.35, Math.min(2.2, scale));
  const thickness =
    (isFocused || isHighlighted ? 2.1 : 1.05 + Math.min(1.5, Math.log2(Math.max(1, bundleCount)) * 0.45)) *
    invScale;

  // Soft outer luminous conduit aura on active/focused branches
  if ((isFocused || isHighlighted) && !isDimmed) {
    ctx.save();
    ctx.strokeStyle = rgba(startRgb, 0.22);
    ctx.lineWidth = thickness * 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = grad;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/**
 * Draws the abyssal cosmic backdrop with subtle radial mandala / geometric
 * wireframe depth rings behind the starfield. Respects reducedMotion.
 */
export function drawCosmicMandalaBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  transform: { x: number; y: number; k: number },
  reducedMotion: boolean,
  timeSec: number
): void {
  // Deep abyssal cosmic navy gradient
  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    20,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.88
  );
  bgGrad.addColorStop(0, '#071122');
  bgGrad.addColorStop(0.52, '#040812');
  bgGrad.addColorStop(1, '#02040a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle concentric radial mandala rings anchored softly in world origin
  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(transform.k, transform.k);

  const pulse = reducedMotion ? 1 : 0.9 + Math.sin(timeSec * 0.45) * 0.1;
  const ringRadii = [265, 470, 690, 940, 1250];
  const invScale = 1 / Math.max(0.25, transform.k);

  ctx.lineWidth = 0.9 * invScale;
  for (let i = 0; i < ringRadii.length; i++) {
    const r = ringRadii[i];
    const alpha = Math.max(0.025, (0.075 - i * 0.01) * pulse);
    ctx.strokeStyle = i % 2 === 0 ? `rgba(0, 240, 255, ${alpha.toFixed(3)})` : `rgba(139, 92, 246, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Faint 12-spoke celestial compass wireframe (omitted under reducedMotion for minimal visual load)
  if (!reducedMotion) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.035)';
    ctx.lineWidth = 0.75 * invScale;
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

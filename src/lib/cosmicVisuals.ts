/**
 * JOURNAL314 Ω³ — Cosmic Force Atlas
 * Procedural Celestial Shading, Shared Geometry/Texture Caches,
 * Starfield/Dust Layers, Smart-LoD Micro-Labels & Strict GPU Disposal.
 */

import * as THREE from 'three';
import { PALETTE, computeNodeRadius, resolveNodeChromaticSpec } from '../config/palette';
import type { AtlasLoDMode, GraphNode } from '../types/atlas';

export interface AnimatedCoronaEntry {
  sprite: THREE.Sprite;
  baseScale: number;
  baseOpacity: number;
  phase: number;
  flare?: THREE.Sprite;
  flareBaseScale?: number;
}

export interface NodeVisualHandle {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMaterial: THREE.MeshBasicMaterial;
  haloSprite: THREE.Sprite;
  haloMaterial: THREE.SpriteMaterial;
  flareSprite?: THREE.Sprite;
  flareMaterial?: THREE.SpriteMaterial;
  labelSprite?: THREE.Sprite;
  baseHaloScale: number;
  baseFlareScale: number;
  radius: number;
  nodeId: string;
}

export interface StarfieldRig {
  group: THREE.Group;
  outerStars: THREE.Points;
  innerDust: THREE.Points;
  dispose: () => void;
}

export interface CosmicResourcePool {
  conceptGeometry: THREE.OctahedronGeometry;
  documentGeometry: THREE.SphereGeometry;
  haloTextureCache: Map<string, THREE.CanvasTexture>;
  flareTextureCache: Map<string, THREE.CanvasTexture>;
  labelTextureCache: Map<string, { texture: THREE.CanvasTexture; aspect: number }>;
  coronaRegistry: Map<string, AnimatedCoronaEntry>;
  nodeHandles: Map<string, NodeVisualHandle>;
  dispose: () => void;
}

/**
 * Detect software WebGL renderers (SwiftShader, llvmpipe, Mesa) so we can
 * gracefully cap DPR and disable heavy CSS backdrop blur without altering scene layout.
 */
export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    return /SwiftShader|llvmpipe|Software|Mesa|Microsoft Basic/i.test(renderer);
  } catch {
    return false;
  }
}

/** Deterministic string hash for reproducible per-node phase offsets and starfield placement */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 226, g: 240, b: 255 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

/**
 * Generates a memoized soft radial-gradient atmospheric halo CanvasTexture.
 * Uses sRGB color space for accurate luminous falloff under additive blending.
 */
function getOrCreateHaloTexture(
  cache: Map<string, THREE.CanvasTexture>,
  haloHex: string,
  coreHex: string
): THREE.CanvasTexture {
  const key = `${haloHex}|${coreHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const halo = hexToRgb(haloHex);
    const core = hexToRgb(coreHex);
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, `rgba(${core.r}, ${core.g}, ${core.b}, 0.96)`);
    grad.addColorStop(0.18, `rgba(${core.r}, ${core.g}, ${core.b}, 0.62)`);
    grad.addColorStop(0.42, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.28)`);
    grad.addColorStop(0.72, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.08)`);
    grad.addColorStop(1.0, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  cache.set(key, texture);
  return texture;
}

/**
 * Generates a memoized 4-point anisotropic starlight diffraction cross-flare CanvasTexture
 * reserved exclusively for high-degree hubs and architectural anchors.
 */
function getOrCreateFlareTexture(
  cache: Map<string, THREE.CanvasTexture>,
  haloHex: string,
  coreHex: string
): THREE.CanvasTexture {
  const key = `flare|${haloHex}|${coreHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const halo = hexToRgb(haloHex);
    const core = hexToRgb(coreHex);

    // Horizontal diffraction spike
    const hGrad = ctx.createLinearGradient(0, half, size, half);
    hGrad.addColorStop(0.0, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.0)`);
    hGrad.addColorStop(0.38, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.24)`);
    hGrad.addColorStop(0.5, `rgba(${core.r}, ${core.g}, ${core.b}, 0.92)`);
    hGrad.addColorStop(0.62, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.24)`);
    hGrad.addColorStop(1.0, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.0)`);
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, half - 1.5, size, 3);

    // Vertical diffraction spike
    const vGrad = ctx.createLinearGradient(half, 0, half, size);
    vGrad.addColorStop(0.0, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.0)`);
    vGrad.addColorStop(0.38, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.24)`);
    vGrad.addColorStop(0.5, `rgba(${core.r}, ${core.g}, ${core.b}, 0.92)`);
    vGrad.addColorStop(0.62, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.24)`);
    vGrad.addColorStop(1.0, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.0)`);
    ctx.fillStyle = vGrad;
    ctx.fillRect(half - 1.5, 0, 3, size);

    // Subtle central incandescent pinch
    const cGrad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.28);
    cGrad.addColorStop(0.0, `rgba(${core.r}, ${core.g}, ${core.b}, 0.95)`);
    cGrad.addColorStop(0.5, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.22)`);
    cGrad.addColorStop(1.0, `rgba(${halo.r}, ${halo.g}, ${halo.b}, 0.0)`);
    ctx.fillStyle = cGrad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  cache.set(key, texture);
  return texture;
}

/**
 * Creates a crisp, translucent floating micro-label sprite for high-importance
 * nodes or hovered/selected nodes without cluttering the constellation.
 */
function getOrCreateLabelTexture(
  cache: Map<string, { texture: THREE.CanvasTexture; aspect: number }>,
  text: string,
  accentHex: string
): { texture: THREE.CanvasTexture; aspect: number } {
  const truncated = text.length > 36 ? `${text.slice(0, 35).trimEnd()}…` : text;
  const key = `${truncated}|${accentHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const fontSize = 24;
  const padX = 16;
  const padY = 10;
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  const font = `500 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
  let textWidth = 180;
  if (mCtx) {
    mCtx.font = font;
    textWidth = Math.ceil(mCtx.measureText(truncated).width);
  }

  const width = Math.min(560, Math.max(96, textWidth + padX * 2));
  const height = fontSize + padY * 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(2, 4, 8, 0.96)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = accentHex;
    ctx.fillText(truncated, width / 2, height / 2 + 1, width - padX);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const entry = { texture, aspect: width / height };
  cache.set(key, entry);
  return entry;
}

export function createCosmicResourcePool(): CosmicResourcePool {
  const conceptGeometry = new THREE.OctahedronGeometry(1, 0);
  const documentGeometry = new THREE.SphereGeometry(1, 14, 14);
  const haloTextureCache = new Map<string, THREE.CanvasTexture>();
  const flareTextureCache = new Map<string, THREE.CanvasTexture>();
  const labelTextureCache = new Map<string, { texture: THREE.CanvasTexture; aspect: number }>();
  const coronaRegistry = new Map<string, AnimatedCoronaEntry>();
  const nodeHandles = new Map<string, NodeVisualHandle>();

  const dispose = () => {
    for (const handle of nodeHandles.values()) {
      handle.coreMaterial.dispose();
      handle.haloMaterial.dispose();
      handle.flareMaterial?.dispose();
      if (handle.labelSprite) {
        handle.labelSprite.material.dispose();
      }
    }
    nodeHandles.clear();
    coronaRegistry.clear();

    for (const tex of haloTextureCache.values()) tex.dispose();
    haloTextureCache.clear();

    for (const tex of flareTextureCache.values()) tex.dispose();
    flareTextureCache.clear();

    for (const entry of labelTextureCache.values()) entry.texture.dispose();
    labelTextureCache.clear();

    conceptGeometry.dispose();
    documentGeometry.dispose();
  };

  return {
    conceptGeometry,
    documentGeometry,
    haloTextureCache,
    flareTextureCache,
    labelTextureCache,
    coronaRegistry,
    nodeHandles,
    dispose,
  };
}

/**
 * Decides whether a node should display a floating micro-label under the active LoD mode.
 */
export function shouldShowNodeLabel(
  node: GraphNode,
  lodMode: AtlasLoDMode,
  isSelected: boolean,
  isHovered: boolean,
  isNeighborOfActive: boolean,
  totalNodes: number
): boolean {
  if (isSelected || isHovered) return true;
  if (lodMode === 'architecture') {
    return (node.depth ?? 9) <= 1 || node.degree >= 9;
  }
  if (lodMode === 'full') {
    if (totalNodes <= 220) return true;
    return isNeighborOfActive || (node.depth ?? 9) <= 2 || node.degree >= 4;
  }
  // 'smart' LoD
  return isNeighborOfActive || (node.depth ?? 9) <= 1 || node.degree >= 6;
}

/**
 * Constructs a multi-layer celestial THREE.Group for a single GraphNode:
 * 1. Unlit emissive geometric core (Octahedron for concept, Sphere for document)
 * 2. Memoized additive radial halo sprite (registered for staggered corona breathing)
 * 3. Optional 4-point anisotropic starlight cross-flare for high-degree hubs & roots
 * 4. Optional Smart-LoD floating micro-label sprite
 */
export function createNodeThreeObject(
  node: GraphNode,
  pool: CosmicResourcePool,
  lodMode: AtlasLoDMode,
  totalNodes: number
): THREE.Group {
  const chromatic = resolveNodeChromaticSpec(node);
  const radius = computeNodeRadius(node);
  const isConcept = node.kind === 'concept';
  const isHighHub = node.degree >= 6 || (node.depth !== undefined && node.depth <= 1);

  const group = new THREE.Group();

  // 1. Core geometry (reuses shared unit geometry scaled to exact radius)
  const coreGeom = isConcept ? pool.conceptGeometry : pool.documentGeometry;
  const coreMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color(chromatic.base),
    transparent: true,
    opacity: 0.96,
  });
  const coreMesh = new THREE.Mesh(coreGeom, coreMaterial);
  const coreScale = Math.max(1.2, radius * 0.56);
  coreMesh.scale.setScalar(coreScale);
  if (isConcept) {
    // Tilt octahedron slightly for crisp diamond silhouette from any angle
    coreMesh.rotation.set(Math.PI * 0.12, Math.PI * 0.25, 0);
  }
  group.add(coreMesh);

  // 2. Atmospheric corona halo sprite
  const haloTexture = getOrCreateHaloTexture(pool.haloTextureCache, chromatic.halo, chromatic.core);
  const haloMaterial = new THREE.SpriteMaterial({
    map: haloTexture,
    transparent: true,
    opacity: isHighHub ? 0.88 : 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloSprite = new THREE.Sprite(haloMaterial);
  const baseHaloScale = radius * (isHighHub ? 5.6 : 4.2);
  haloSprite.scale.set(baseHaloScale, baseHaloScale, 1);
  group.add(haloSprite);

  // 3. 4-point anisotropic starlight diffraction cross-flare for major hubs
  let flareSprite: THREE.Sprite | undefined;
  let flareMaterial: THREE.SpriteMaterial | undefined;
  let baseFlareScale = 0;
  if (isHighHub) {
    const flareTexture = getOrCreateFlareTexture(pool.flareTextureCache, chromatic.halo, chromatic.core);
    flareMaterial = new THREE.SpriteMaterial({
      map: flareTexture,
      transparent: true,
      opacity: node.depth === 0 ? 0.92 : 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    flareSprite = new THREE.Sprite(flareMaterial);
    baseFlareScale = radius * (node.depth === 0 ? 9.5 : 6.4);
    flareSprite.scale.set(baseFlareScale, baseFlareScale, 1);
    group.add(flareSprite);
  }

  // 4. Smart-LoD floating micro-label (created lazily for eligible nodes or toggled dynamically)
  const labelEligible = (node.depth ?? 9) <= 2 || node.degree >= 4 || totalNodes <= 220;
  let labelSprite: THREE.Sprite | undefined;
  if (labelEligible) {
    const labelColor = node.depth === 0 ? PALETTE.textBright : '#dce7f5';
    const { texture, aspect } = getOrCreateLabelTexture(pool.labelTextureCache, node.label, labelColor);
    const labelMaterial = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    labelSprite = new THREE.Sprite(labelMaterial);
    const labelH = Math.max(5.5, Math.min(11, radius * 1.45));
    labelSprite.scale.set(labelH * aspect, labelH, 1);
    labelSprite.position.set(0, radius * 1.35 + 4.5, 0);
    labelSprite.visible = shouldShowNodeLabel(node, lodMode, false, false, false, totalNodes);
    group.add(labelSprite);
  }

  // Register corona entry for subtle harmonic breathing (never mutating x/y/z)
  const phase = (hashString(node.id) % 6283) / 1000;
  pool.coronaRegistry.set(node.id, {
    sprite: haloSprite,
    baseScale: baseHaloScale,
    baseOpacity: haloMaterial.opacity,
    phase,
    flare: flareSprite,
    flareBaseScale: baseFlareScale || undefined,
  });

  pool.nodeHandles.set(node.id, {
    group,
    coreMesh,
    coreMaterial,
    haloSprite,
    haloMaterial,
    flareSprite,
    flareMaterial,
    labelSprite,
    baseHaloScale,
    baseFlareScale,
    radius,
    nodeId: node.id,
  });

  return group;
}

/**
 * Updates visual highlight / dim / Smart-LoD label visibility in place
 * without rebuilding Three.js meshes or restarting the force layout.
 */
export function syncNodeVisualHighlights(
  pool: CosmicResourcePool,
  nodes: GraphNode[],
  options: {
    selectedId: string | null;
    hoveredId: string | null;
    activeNeighbors: Set<string>;
    matchedIds: Set<string> | null;
    lodMode: AtlasLoDMode;
  }
): void {
  const { selectedId, hoveredId, activeNeighbors, matchedIds, lodMode } = options;
  const focusId = hoveredId ?? selectedId;
  const hasFocus = Boolean(focusId);
  const hasFilterMatch = matchedIds !== null;
  const totalNodes = nodes.length;

  for (const node of nodes) {
    const handle = pool.nodeHandles.get(node.id);
    if (!handle) continue;

    const isSelected = node.id === selectedId;
    const isHovered = node.id === hoveredId;
    const isNeighbor = hasFocus && (node.id === focusId || activeNeighbors.has(node.id));
    const isMatched = !hasFilterMatch || matchedIds.has(node.id);

    let coreOpacity = 0.96;
    let haloOpacity = handle.flareSprite ? 0.86 : 0.72;
    let flareOpacity = node.depth === 0 ? 0.9 : 0.66;
    let scaleBoost = 1;

    if (!isMatched) {
      coreOpacity = 0.14;
      haloOpacity = 0.08;
      flareOpacity = 0.06;
    } else if (hasFocus) {
      if (isSelected || isHovered) {
        coreOpacity = 1.0;
        haloOpacity = 1.0;
        flareOpacity = 1.0;
        scaleBoost = 1.32;
      } else if (isNeighbor) {
        coreOpacity = 0.96;
        haloOpacity = 0.84;
        flareOpacity = 0.72;
        scaleBoost = 1.08;
      } else {
        coreOpacity = 0.22;
        haloOpacity = 0.14;
        flareOpacity = 0.08;
        scaleBoost = 0.92;
      }
    }

    handle.coreMaterial.opacity = coreOpacity;
    const coreScale = Math.max(1.2, handle.radius * 0.56) * scaleBoost;
    handle.coreMesh.scale.setScalar(coreScale);

    const corona = pool.coronaRegistry.get(node.id);
    if (corona) {
      corona.baseOpacity = haloOpacity;
      corona.baseScale = handle.baseHaloScale * (isSelected || isHovered ? 1.45 : scaleBoost);
      if (corona.flare && handle.baseFlareScale > 0) {
        corona.flareBaseScale = handle.baseFlareScale * (isSelected || isHovered ? 1.4 : scaleBoost);
      }
    }
    handle.haloMaterial.opacity = haloOpacity;
    if (handle.flareMaterial) {
      handle.flareMaterial.opacity = flareOpacity;
    }

    if (handle.labelSprite) {
      const visible =
        isMatched &&
        shouldShowNodeLabel(node, lodMode, isSelected, isHovered, isNeighbor, totalNodes);
      handle.labelSprite.visible = visible;
      if (visible) {
        handle.labelSprite.material.opacity = isSelected || isHovered ? 1.0 : hasFocus ? 0.86 : 0.74;
      }
    }
  }
}

/**
 * Generates dual atmospheric depth layers:
 * - Outer deep starfield (~1,400 stars, cool silver/cyan/soft gold)
 * - Inner counter-drifting atmospheric dust (~450 soft dust points)
 */
export function createStarfieldAndDust(isSoftwareGl: boolean): StarfieldRig {
  const group = new THREE.Group();
  group.name = 'cosmic-atmosphere-rig';

  const outerCount = isSoftwareGl ? 650 : 1400;
  const dustCount = isSoftwareGl ? 220 : 450;

  const starColors = [
    new THREE.Color(PALETTE.stars.coolSilver),
    new THREE.Color(PALETTE.stars.iceCyan),
    new THREE.Color(PALETTE.stars.softGold),
  ];

  // Outer starfield spherical shell (radius 950..2350)
  const randOuter = seededRandom(314159);
  const outerPositions = new Float32Array(outerCount * 3);
  const outerColorArr = new Float32Array(outerCount * 3);
  for (let i = 0; i < outerCount; i++) {
    const u = randOuter();
    const v = randOuter();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 950 + randOuter() * 1400;
    outerPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    outerPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    outerPositions[i * 3 + 2] = r * Math.cos(phi);

    const pick = randOuter();
    const c = pick < 0.64 ? starColors[0] : pick < 0.86 ? starColors[1] : starColors[2];
    const intensity = 0.48 + randOuter() * 0.52;
    outerColorArr[i * 3] = c.r * intensity;
    outerColorArr[i * 3 + 1] = c.g * intensity;
    outerColorArr[i * 3 + 2] = c.b * intensity;
  }

  const outerGeom = new THREE.BufferGeometry();
  outerGeom.setAttribute('position', new THREE.BufferAttribute(outerPositions, 3));
  outerGeom.setAttribute('color', new THREE.BufferAttribute(outerColorArr, 3));
  const outerMat = new THREE.PointsMaterial({
    size: 2.4,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const outerStars = new THREE.Points(outerGeom, outerMat);
  outerStars.frustumCulled = false;
  group.add(outerStars);

  // Inner counter-drifting atmospheric dust shell (radius 220..760)
  const randDust = seededRandom(271828);
  const dustPositions = new Float32Array(dustCount * 3);
  const dustColorArr = new Float32Array(dustCount * 3);
  const dustA = new THREE.Color(PALETTE.stars.dustSlate);
  const dustB = new THREE.Color(PALETTE.stars.dustCyan);
  for (let i = 0; i < dustCount; i++) {
    const u = randDust();
    const v = randDust();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 220 + randDust() * 540;
    dustPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    dustPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    dustPositions[i * 3 + 2] = r * Math.cos(phi);

    const c = randDust() < 0.7 ? dustA : dustB;
    const intensity = 0.35 + randDust() * 0.45;
    dustColorArr[i * 3] = c.r * intensity;
    dustColorArr[i * 3 + 1] = c.g * intensity;
    dustColorArr[i * 3 + 2] = c.b * intensity;
  }

  const dustGeom = new THREE.BufferGeometry();
  dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeom.setAttribute('color', new THREE.BufferAttribute(dustColorArr, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 1.7,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const innerDust = new THREE.Points(dustGeom, dustMat);
  innerDust.frustumCulled = false;
  group.add(innerDust);

  const dispose = () => {
    outerGeom.dispose();
    outerMat.dispose();
    dustGeom.dispose();
    dustMat.dispose();
  };

  return { group, outerStars, innerDust, dispose };
}

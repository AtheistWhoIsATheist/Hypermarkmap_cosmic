/**
 * JOURNAL314 Ω³ — Cosmic Force Atlas
 * Standalone Full-Viewport 3D WebGL / Three.js Epistemic Knowledge Graph
 *
 * Features:
 *  - StrictMode-safe 3d-force-graph lifecycle (`engine3d` state machine + `engine3dStartedRef`)
 *  - Immutable `applyData()` deep-clone + orphan radial orbital halo (`degree === 0` preserved)
 *  - Procedural multi-layer celestial shading (shared geometries + memoized additive halos + 4-pt flares)
 *  - Curved luminous filaments, incoming focus conduit, and density-capped directional particles
 *  - Interruptible subtle-motion choreography (starfield + dust + harmonic corona + 6000ms idle orbit)
 *  - Smoky gunmetal glassmorphic HUD + slide-over Epistemic InspectorDrawer
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Compass,
  Download,
  Layers,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  OPERATOR_LIST,
  PALETTE,
  computeNodeRadius,
  resolveNodeChromaticSpec,
} from '../config/palette';
import {
  createCosmicResourcePool,
  createNodeThreeObject,
  createStarfieldAndDust,
  detectSoftwareWebGL,
  hashString,
  syncNodeVisualHighlights,
  type CosmicResourcePool,
  type StarfieldRig,
} from '../lib/cosmicVisuals';
import { loadForceGraph3D } from '../lib/loadForceGraph';
import {
  exportTopologyJson,
  loadGraph,
  openConcept,
  openDoc,
  parseLocalSeedFile,
} from '../services/atlasApi';
import type {
  AtlasDataMode,
  AtlasLoDMode,
  Engine3DStatus,
  EnrichedTopologyStats,
  GraphData,
  GraphLink,
  GraphNode,
  InspectorDetail,
  RelationPreview,
  SemanticOperatorSymbol,
} from '../types/atlas';
import { InspectorDrawer } from './InspectorDrawer';

const IDLE_DRIFT_DELAY_MS = 6000;
const ORBIT_DRIFT_RAD_PER_FRAME = 0.00038;
const STARFIELD_ROT_Y = 0.00014;
const STARFIELD_ROT_X = 0.00005;
const DUST_ROT_Y = -0.00009;
const PARTICLE_DENSITY_CAP_LINKS = 2000;

function getEndpointId(endpoint: string | GraphNode): string {
  return typeof endpoint === 'string' ? endpoint : endpoint.id;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function computeEnrichedStats(graph: GraphData): EnrichedTopologyStats {
  const nodeById = new Map<string, GraphNode>();
  const incomingById = new Map<string, RelationPreview[]>();
  const outgoingById = new Map<string, RelationPreview[]>();
  const neighborsById = new Map<string, Set<string>>();

  let documentCount = 0;
  let conceptCount = 0;
  let orphanCount = 0;
  let maxDepth = 0;
  let maxDegree = 0;

  for (const n of graph.nodes) {
    nodeById.set(n.id, n);
    incomingById.set(n.id, []);
    outgoingById.set(n.id, []);
    neighborsById.set(n.id, new Set<string>());
    if (n.kind === 'concept') conceptCount += 1;
    else documentCount += 1;
    if ((n.degree ?? 0) === 0) orphanCount += 1;
    if (typeof n.depth === 'number' && n.depth > maxDepth) maxDepth = n.depth;
    if ((n.degree ?? 0) > maxDegree) maxDegree = n.degree;
  }

  for (const link of graph.links) {
    const sId = getEndpointId(link.source);
    const tId = getEndpointId(link.target);
    const sNode = nodeById.get(sId);
    const tNode = nodeById.get(tId);
    if (!sNode || !tNode) continue;

    neighborsById.get(sId)?.add(tId);
    neighborsById.get(tId)?.add(sId);

    const relLabel = link.relation || 'CONTAINS';
    outgoingById.get(sId)?.push({
      id: tNode.id,
      label: tNode.label,
      kind: tNode.kind,
      relation: relLabel,
      depth: tNode.depth,
      operator: tNode.operator,
      source: tNode.source,
    });
    incomingById.get(tId)?.push({
      id: sNode.id,
      label: sNode.label,
      kind: sNode.kind,
      relation: relLabel,
      depth: sNode.depth,
      operator: sNode.operator,
      source: sNode.source,
    });
  }

  // Degree rank (1 = highest degree hub)
  const sortedByDegree = [...graph.nodes].sort((a, b) => {
    if (b.degree !== a.degree) return b.degree - a.degree;
    return a.label.localeCompare(b.label);
  });
  const rankById = new Map<string, number>();
  sortedByDegree.forEach((n, idx) => rankById.set(n.id, idx + 1));

  return {
    totalNodes: graph.nodes.length,
    totalLinks: graph.links.length,
    documentCount,
    conceptCount,
    orphanCount,
    maxDepth,
    maxDegree,
    rankById,
    incomingById,
    outgoingById,
    neighborsById,
    nodeById,
  };
}

/**
 * Custom d3-force-3d force that anchors degree === 0 orphan nodes on a serene
 * outer spherical halo so they remain discoverable and never drift to infinity.
 */
function createOrphanHaloForce(haloRadius: number) {
  let simNodes: GraphNode[] = [];
  const force = (alpha: number) => {
    const strength = 0.14 * alpha;
    for (const node of simNodes) {
      if ((node.degree ?? 0) > 0) continue;
      const h = hashString(node.id);
      const theta = ((h & 0xffff) / 0xffff) * Math.PI * 2;
      const phi = Math.acos(2 * (((h >>> 16) & 0xffff) / 0xffff) - 1);
      const r = haloRadius + ((h % 55) - 20);
      const tx = r * Math.sin(phi) * Math.cos(theta);
      const ty = r * Math.sin(phi) * Math.sin(theta) * 0.72;
      const tz = r * Math.cos(phi);

      const x = node.x ?? tx;
      const y = node.y ?? ty;
      const z = node.z ?? tz;
      node.vx = (node.vx ?? 0) + (tx - x) * strength;
      node.vy = (node.vy ?? 0) + (ty - y) * strength;
      node.vz = (node.vz ?? 0) + (tz - z) * strength;
    }
  };
  (force as any).initialize = (nodes: GraphNode[]) => {
    simNodes = nodes;
  };
  return force;
}

const LOD_CYCLE: AtlasLoDMode[] = ['smart', 'architecture', 'full'];
const LOD_LABEL: Record<AtlasLoDMode, string> = {
  smart: 'Smart LoD',
  architecture: 'Arch',
  full: 'Full',
};

export const CosmicForceAtlas: React.FC = () => {
  // Core 3D Engine State Machine
  const [engine3d, setEngine3d] = useState<Engine3DStatus>('idle');
  const [engineError, setEngineError] = useState<string | null>(null);
  const [engineRetryNonce, setEngineRetryNonce] = useState(0);

  // Graph & Data Mode State
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const [dataMode, setDataMode] = useState<AtlasDataMode>('live');
  const [sourceLabel, setSourceLabel] = useState<string>('Initializing…');
  const [truncationMeta, setTruncationMeta] = useState<{ truncated: boolean; from?: number }>({
    truncated: false,
  });
  const [dataLoaded, setDataLoaded] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Interactive Focus, Filters & Inspector State
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorDetail, setInspectorDetail] = useState<InspectorDetail | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [depthFilter, setDepthFilter] = useState<string>('all');
  const [operatorFilter, setOperatorFilter] = useState<SemanticOperatorSymbol | null>(null);
  const [lodMode, setLodMode] = useState<AtlasLoDMode>('smart');
  const [driftEnabled, setDriftEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  // Refs for DOM host, 3d-force-graph instance, resource pool & animation choreography
  const graphHostRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const engine3dStartedRef = useRef(false);
  const fgRef = useRef<any>(null);
  const poolRef = useRef<CosmicResourcePool | null>(null);
  const starfieldRef = useRef<StarfieldRig | null>(null);
  const liveNodesRef = useRef<GraphNode[]>([]);
  const lastInteractionRef = useRef<number>(Date.now());
  const driftEnabledRef = useRef<boolean>(driftEnabled);
  const reducedMotionRef = useRef<boolean>(false);
  const initialFitDoneRef = useRef<boolean>(false);

  // Sync interactive visual state into refs so 3d-force-graph accessors read latest values cleanly
  const selectedIdRef = useRef<string | null>(selectedNodeId);
  const hoveredIdRef = useRef<string | null>(hoveredNode?.id ?? null);
  const lodModeRef = useRef<AtlasLoDMode>(lodMode);
  const activeNeighborsRef = useRef<Set<string>>(new Set());
  const matchedIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    driftEnabledRef.current = driftEnabled;
  }, [driftEnabled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      if (e.matches) setDriftEnabled(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Derived topology stats (ranks, neighbor maps, incoming/outgoing lists)
  const stats = useMemo(() => computeEnrichedStats(graphData), [graphData]);
  const statsRef = useRef(stats);
  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? stats.nodeById.get(selectedNodeId) ?? null : null),
    [selectedNodeId, stats]
  );

  // Compute matched node set for Search + Depth + Operator filters
  const { matchedIds, searchHits } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const hasDepth = depthFilter !== 'all';
    const hasOp = operatorFilter !== null;
    const hasFilter = Boolean(q || hasDepth || hasOp);

    if (!hasFilter) {
      return { matchedIds: null as Set<string> | null, searchHits: [] as GraphNode[] };
    }

    const matched = new Set<string>();
    const hits: GraphNode[] = [];
    for (const node of graphData.nodes) {
      if (hasDepth) {
        const d = node.depth ?? 0;
        if (depthFilter === '5+') {
          if (d < 5) continue;
        } else if (d !== Number(depthFilter)) {
          continue;
        }
      }
      if (hasOp && node.operator !== operatorFilter) continue;
      if (q) {
        const hay = `${node.label} ${node.category} ${node.source} ${node.summary || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      matched.add(node.id);
      hits.push(node);
    }

    hits.sort((a, b) => b.degree - a.degree);
    return { matchedIds: matched, searchHits: hits };
  }, [graphData.nodes, searchQuery, depthFilter, operatorFilter]);

  const activeNeighbors = useMemo(() => {
    const focusId = hoveredNode?.id ?? selectedNodeId;
    if (!focusId) return new Set<string>();
    return stats.neighborsById.get(focusId) ?? new Set<string>();
  }, [hoveredNode, selectedNodeId, stats]);

  // Keep refs synchronized for 3d-force-graph accessors
  selectedIdRef.current = selectedNodeId;
  hoveredIdRef.current = hoveredNode?.id ?? null;
  lodModeRef.current = lodMode;
  activeNeighborsRef.current = activeNeighbors;
  matchedIdsRef.current = matchedIds;

  // Mark user interaction to pause glacial idle drift immediately
  const registerInteraction = useCallback(() => {
    lastInteractionRef.current = Date.now();
  }, []);

  // Smooth camera flight to any live node in 3D space
  const flyToNodeById = useCallback((nodeId: string) => {
    const fg = fgRef.current;
    if (!fg) return;
    const liveNode = liveNodesRef.current.find((n) => n.id === nodeId);
    if (!liveNode || typeof liveNode.x !== 'number' || typeof liveNode.y !== 'number' || typeof liveNode.z !== 'number') {
      return;
    }
    registerInteraction();
    const distance = Math.max(68, computeNodeRadius(liveNode) * 14 + 48);
    const len = Math.hypot(liveNode.x, liveNode.y, liveNode.z);
    const ratio = len > 1 ? 1 + distance / len : 1;
    const nextPos =
      len > 1
        ? { x: liveNode.x * ratio, y: liveNode.y * ratio + 12, z: liveNode.z * ratio }
        : { x: liveNode.x, y: liveNode.y + 18, z: liveNode.z + distance };

    fg.cameraPosition(nextPos, { x: liveNode.x, y: liveNode.y, z: liveNode.z }, 950);
  }, [registerInteraction]);

  // Select a node, fly camera smoothly, and load full Inspector payload
  const handleSelectNode = useCallback(
    async (nodeId: string, preferredKind?: 'document' | 'concept') => {
      const node = statsRef.current.nodeById.get(nodeId);
      if (!node) return;
      registerInteraction();
      setSelectedNodeId(nodeId);
      setInspectorOpen(true);
      setInspectorLoading(true);
      flyToNodeById(nodeId);

      const effectiveKind = preferredKind ?? node.kind;
      try {
        const detail =
          effectiveKind === 'concept'
            ? await openConcept(nodeId, dataMode, graphData)
            : await openDoc(nodeId, dataMode, graphData);
        setInspectorDetail(detail);
      } finally {
        setInspectorLoading(false);
      }
    },
    [dataMode, flyToNodeById, graphData, registerInteraction]
  );

  // Ref for stable click handler inside 3d-force-graph
  const handleSelectNodeRef = useRef(handleSelectNode);
  useEffect(() => {
    handleSelectNodeRef.current = handleSelectNode;
  }, [handleSelectNode]);

  // Center & frame full graph
  const handleCenterView = useCallback(() => {
    registerInteraction();
    fgRef.current?.zoomToFit(900, 75);
  }, [registerInteraction]);

  // Clear selection / close inspector / clear transient filters
  const handleClearSelection = useCallback(() => {
    setSelectedNodeId(null);
    setInspectorDetail(null);
    setInspectorOpen(false);
  }, []);

  // Load initial corpus on mount
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await loadGraph();
      if (cancelled) return;
      setGraphData({ nodes: result.nodes, links: result.links });
      setDataMode(result.mode);
      setSourceLabel(result.sourceLabel);
      setTruncationMeta({
        truncated: Boolean(result.truncated),
        from: result.truncatedFrom,
      });
      if (result.mode === 'seed' && result.warning) {
        setStatusNotice('Live API unreachable — exploring Journal314 Seed Corpus');
      } else {
        setStatusNotice(null);
      }
      setDataLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Immutable `applyData()` — Deep-clones nodes and normalizes links to raw string IDs
   * before handing them to `3d-force-graph`, preventing mutation of React state and
   * configuring adaptive physics + orphan orbital halo centering.
   */
  const applyData = useCallback((fg: any, data: GraphData) => {
    if (!fg || data.nodes.length === 0) return;

    // Clean out previous per-node material handles before rebuilding objects
    const pool = poolRef.current;
    if (pool) {
      for (const handle of pool.nodeHandles.values()) {
        handle.coreMaterial.dispose();
        handle.haloMaterial.dispose();
        handle.flareMaterial?.dispose();
        if (handle.labelSprite) handle.labelSprite.material.dispose();
      }
      pool.nodeHandles.clear();
      pool.coronaRegistry.clear();
    }

    const clonedNodes: GraphNode[] = data.nodes.map((n) => ({
      ...n,
      breadcrumb: n.breadcrumb ? [...n.breadcrumb] : undefined,
      size: computeNodeRadius(n),
    }));

    const clonedLinks: GraphLink[] = data.links.map((l) => ({
      source: getEndpointId(l.source),
      target: getEndpointId(l.target),
      weight: l.weight,
      relation: l.relation || 'CONTAINS',
    }));

    liveNodesRef.current = clonedNodes;
    initialFitDoneRef.current = false;

    // Adaptive physics for large vs compact corpora
    const isLarge = clonedNodes.length > 1500;
    const isMedium = clonedNodes.length > 400;
    fg.warmupTicks(isLarge ? 60 : isMedium ? 45 : 30);
    fg.cooldownTicks(isLarge ? 140 : isMedium ? 160 : 120);
    fg.d3AlphaDecay(isLarge ? 0.022 : 0.026);
    fg.d3VelocityDecay(isLarge ? 0.30 : 0.34);

    // Tune charge repulsion and register orphan halo radial force
    const chargeForce = fg.d3Force('charge');
    if (chargeForce && typeof chargeForce.strength === 'function') {
      chargeForce.strength(isLarge ? -105 : isMedium ? -125 : -155);
    }
    const linkForce = fg.d3Force('link');
    if (linkForce && typeof linkForce.distance === 'function') {
      linkForce.distance((l: any) => {
        const w = typeof l?.weight === 'number' ? l.weight : 1;
        return Math.max(26, 56 - w * 8);
      });
    }
    const haloRadius = isLarge ? 320 : isMedium ? 260 : 210;
    fg.d3Force('orphanHalo', createOrphanHaloForce(haloRadius));

    // Density-cap directional particles when links exceed 2,000
    const capParticles = clonedLinks.length > PARTICLE_DENSITY_CAP_LINKS;
    fg.linkDirectionalParticles((link: any) => {
      const s = getEndpointId(link.source);
      const t = getEndpointId(link.target);
      const activeId = hoveredIdRef.current ?? selectedIdRef.current;
      if (activeId && (s === activeId || t === activeId)) return 2;
      if (capParticles) return 0;
      return (hashString(`${s}->${t}`) % 4) === 0 ? 1 : 0;
    });

    fg.graphData({ nodes: clonedNodes, links: clonedLinks });

    // Auto-frame after physics settle
    window.setTimeout(() => {
      if (!initialFitDoneRef.current && fgRef.current) {
        initialFitDoneRef.current = true;
        fgRef.current.zoomToFit(900, 75);
      }
    }, isLarge ? 1100 : 750);
  }, []);

  // Mount and configure 3d-force-graph once (StrictMode-guarded)
  useEffect(() => {
    const host = graphHostRef.current;
    if (!host) return;
    if (engine3dStartedRef.current) return;
    engine3dStartedRef.current = true;

    let disposed = false;
    let rafId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let canvasEl: HTMLCanvasElement | null = null;

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setEngine3d('failed');
      setEngineError('WebGL rendering context was interrupted by the graphics driver.');
    };
    const onContextRestored = () => {
      setEngineError(null);
      setEngine3d('ready');
    };

    setEngine3d('loading');
    setEngineError(null);

    void (async () => {
      try {
        const ForceGraph3D = await loadForceGraph3D();
        if (disposed || !graphHostRef.current) return;

        const pool = createCosmicResourcePool();
        poolRef.current = pool;

        const fg = ForceGraph3D({
          controlType: 'orbit',
          rendererConfig: {
            antialias: !isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance',
          },
        })(host);

        if (disposed) {
          pool.dispose();
          fg._destructor?.();
          return;
        }

        fgRef.current = fg;

        const width = host.clientWidth || window.innerWidth;
        const height = host.clientHeight || window.innerHeight;
        fg.width(width);
        fg.height(height);
        fg.backgroundColor('rgba(0,0,0,0)');
        fg.showNavInfo(false);

        const renderer = fg.renderer?.();
        if (renderer) {
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
          renderer.setClearColor(0x000000, 0);
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = 1.08;
          canvasEl = renderer.domElement;
          canvasEl?.addEventListener('webglcontextlost', onContextLost, false);
          canvasEl?.addEventListener('webglcontextrestored', onContextRestored, false);
        }

        // Scene fog & ambient starfield + counter-drifting atmospheric dust
        const scene = fg.scene?.();
        if (scene) {
          scene.fog = new THREE.FogExp2(0x040609, 0.00048);
          const starfield = createStarfieldAndDust(isSoftwareGl);
          starfieldRef.current = starfield;
          scene.add(starfield.group);
        }

        // OrbitControls damping & smoothness
        const controls = fg.controls?.();
        if (controls) {
          controls.enableDamping = true;
          controls.dampingFactor = 0.08;
          controls.rotateSpeed = 0.72;
          controls.zoomSpeed = 0.9;
        }

        // Procedural multi-layer celestial nodes
        fg.nodeId('id');
        fg.nodeThreeObject((node: GraphNode) =>
          createNodeThreeObject(node, pool, lodModeRef.current, liveNodesRef.current.length)
        );
        fg.nodeThreeObjectExtend(false);

        // Dark smoky gunmetal tooltip on hover (concise & clean)
        fg.nodeLabel((node: GraphNode) => {
          const chromatic = resolveNodeChromaticSpec(node);
          const depthText = typeof node.depth === 'number' ? `depth ${node.depth}` : '';
          return `
            <div style="display:flex;flex-direction:column;gap:2px;">
              <div style="font-family:'Cormorant Garamond',Georgia,serif;font-size:14px;font-weight:600;color:#f1f5f9;">
                ${escapeHtml(node.label)}
              </div>
              <div style="font-family:ui-monospace,monospace;font-size:10px;color:#94a3b8;display:flex;gap:6px;align-items:center;">
                <span style="color:${chromatic.base};">${escapeHtml(chromatic.stratumLabel)}</span>
                ${depthText ? `<span>· ${escapeHtml(depthText)}</span>` : ''}
                <span>· ${node.degree} ${node.degree === 1 ? 'link' : 'links'}</span>
              </div>
            </div>
          `;
        });

        // Curved celestial filaments + luminous incoming focus conduit
        fg.linkCurvature((link: any) => {
          const key = `${getEndpointId(link.source)}->${getEndpointId(link.target)}`;
          const jitter = ((hashString(key) % 100) / 100 - 0.5) * 0.08;
          return 0.18 + jitter;
        });
        fg.linkCurveRotation((link: any) => {
          const key = `${getEndpointId(link.source)}->${getEndpointId(link.target)}`;
          return ((hashString(key) % 628) / 100);
        });
        fg.linkColor((link: any) => {
          const s = getEndpointId(link.source);
          const t = getEndpointId(link.target);
          const sel = selectedIdRef.current;
          const hov = hoveredIdRef.current;
          const activeId = hov ?? sel;
          const filterSet = matchedIdsRef.current;

          if (filterSet && !filterSet.has(s) && !filterSet.has(t)) {
            return PALETTE.link.dimmed;
          }
          if (sel && t === sel) return PALETTE.link.selectedIncoming;
          if (sel && s === sel) return PALETTE.link.selectedOutgoing;
          if (activeId && (s === activeId || t === activeId)) {
            return PALETTE.link.hoverHighlight;
          }
          if (activeId) return PALETTE.link.dimmed;
          return PALETTE.link.rest;
        });
        fg.linkWidth((link: any) => {
          const s = getEndpointId(link.source);
          const t = getEndpointId(link.target);
          const sel = selectedIdRef.current;
          const hov = hoveredIdRef.current;
          if (sel && t === sel) return 2.8;
          if (sel && s === sel) return 1.7;
          if (hov && (s === hov || t === hov)) return 1.5;
          return 0.65;
        });
        fg.linkOpacity(0.85);
        fg.linkDirectionalParticleSpeed(0.0042);
        fg.linkDirectionalParticleWidth((link: any) => {
          const s = getEndpointId(link.source);
          const t = getEndpointId(link.target);
          const activeId = hoveredIdRef.current ?? selectedIdRef.current;
          return activeId && (s === activeId || t === activeId) ? 2.2 : 1.3;
        });
        fg.linkDirectionalParticleColor((link: any) => {
          const t = getEndpointId(link.target);
          const targetNode = statsRef.current.nodeById.get(t);
          return targetNode?.kind === 'concept' ? PALETTE.link.particleWarm : PALETTE.link.particleCool;
        });

        // Pointer interactions
        fg.onNodeHover((node: GraphNode | null) => {
          if (host) host.style.cursor = node ? 'pointer' : 'grab';
          setHoveredNode(node ?? null);
        });
        fg.onNodeClick((node: GraphNode | null) => {
          if (!node) return;
          void handleSelectNodeRef.current(node.id, node.kind);
        });
        fg.onBackgroundClick(() => {
          registerInteraction();
        });
        fg.onEngineStop(() => {
          if (!initialFitDoneRef.current && fgRef.current) {
            initialFitDoneRef.current = true;
            fgRef.current.zoomToFit(900, 75);
          }
        });

        // Responsive ResizeObserver
        resizeObserver = new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          if (!rect || rect.width < 10 || rect.height < 10) return;
          fgRef.current?.width(Math.round(rect.width));
          fgRef.current?.height(Math.round(rect.height));
        });
        resizeObserver.observe(host);

        // Interruptible subtle-motion choreography loop
        const startTime = performance.now();
        const animateAtmosphere = (now: number) => {
          if (disposed) return;
          rafId = window.requestAnimationFrame(animateAtmosphere);

          const elapsedSec = (now - startTime) * 0.001;
          const reduced = reducedMotionRef.current;

          // 1. Starfield & counter-drifting atmospheric dust
          const rig = starfieldRef.current;
          if (rig && !reduced) {
            rig.outerStars.rotation.y += STARFIELD_ROT_Y;
            rig.outerStars.rotation.x += STARFIELD_ROT_X;
            rig.innerDust.rotation.y += DUST_ROT_Y;
          }

          // 2. Staggered harmonic corona breathing (strictly never mutating x/y/z)
          const activePool = poolRef.current;
          if (activePool && !reduced) {
            for (const entry of activePool.coronaRegistry.values()) {
              const wave = Math.sin(elapsedSec * 1.15 + entry.phase);
              const nextScale = entry.baseScale * (1 + wave * 0.085);
              entry.sprite.scale.set(nextScale, nextScale, 1);
              (entry.sprite.material as THREE.SpriteMaterial).opacity = Math.min(
                1,
                Math.max(0.05, entry.baseOpacity * (0.86 + wave * 0.14))
              );
              if (entry.flare && entry.flareBaseScale) {
                const flareScale = entry.flareBaseScale * (1 + wave * 0.06);
                entry.flare.scale.set(flareScale, flareScale, 1);
              }
            }
          }

          // 3. Idle-gated glacial orbital camera drift (yields immediately on any input)
          if (
            driftEnabledRef.current &&
            !reduced &&
            Date.now() - lastInteractionRef.current >= IDLE_DRIFT_DELAY_MS
          ) {
            const cam = fgRef.current?.camera?.();
            const ctrl = fgRef.current?.controls?.();
            if (cam && ctrl?.target) {
              const offsetX = cam.position.x - ctrl.target.x;
              const offsetZ = cam.position.z - ctrl.target.z;
              const cos = Math.cos(ORBIT_DRIFT_RAD_PER_FRAME);
              const sin = Math.sin(ORBIT_DRIFT_RAD_PER_FRAME);
              cam.position.x = ctrl.target.x + offsetX * cos - offsetZ * sin;
              cam.position.z = ctrl.target.z + offsetX * sin + offsetZ * cos;
              cam.lookAt(ctrl.target);
            }
          }
        };
        rafId = window.requestAnimationFrame(animateAtmosphere);

        setEngine3d('ready');
      } catch (err) {
        if (!disposed) {
          engine3dStartedRef.current = false;
          setEngine3d('failed');
          setEngineError(
            err instanceof Error ? err.message : 'Unable to initialize 3D WebGL Force Atlas.'
          );
        }
      }
    })();

    return () => {
      disposed = true;
      engine3dStartedRef.current = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      if (canvasEl) {
        canvasEl.removeEventListener('webglcontextlost', onContextLost);
        canvasEl.removeEventListener('webglcontextrestored', onContextRestored);
      }
      if (starfieldRef.current) {
        fgRef.current?.scene?.()?.remove(starfieldRef.current.group);
        starfieldRef.current.dispose();
        starfieldRef.current = null;
      }
      if (poolRef.current) {
        poolRef.current.dispose();
        poolRef.current = null;
      }
      if (fgRef.current) {
        try {
          fgRef.current._destructor?.();
        } catch {
          // Safe cleanup guard
        }
        fgRef.current = null;
      }
    };
  }, [engineRetryNonce, isSoftwareGl, registerInteraction]);

  // Apply graph data whenever both the 3D engine and corpus data are ready
  useEffect(() => {
    if (engine3d !== 'ready' || !dataLoaded || !fgRef.current) return;
    applyData(fgRef.current, graphData);
  }, [applyData, dataLoaded, engine3d, graphData]);

  // Sync visual highlights, link widths/colors & Smart-LoD labels in place
  useEffect(() => {
    const fg = fgRef.current;
    const pool = poolRef.current;
    if (!fg || !pool || liveNodesRef.current.length === 0) return;

    syncNodeVisualHighlights(pool, liveNodesRef.current, {
      selectedId: selectedNodeId,
      hoveredId: hoveredNode?.id ?? null,
      activeNeighbors,
      matchedIds,
      lodMode,
    });

    // Trigger lightweight link accessor refresh without restarting force physics
    if (typeof fg.linkColor === 'function') {
      fg.linkColor(fg.linkColor());
      fg.linkWidth(fg.linkWidth());
      fg.linkDirectionalParticles(fg.linkDirectionalParticles());
    }
  }, [activeNeighbors, hoveredNode, lodMode, matchedIds, selectedNodeId]);

  // Global user-input listeners to interrupt idle drift & handle keyboard shortcuts ('/', 'Esc')
  useEffect(() => {
    const onPointerOrWheel = () => registerInteraction();
    const onKeyDown = (e: KeyboardEvent) => {
      registerInteraction();
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'Escape') {
        if (isTyping && searchQuery) {
          setSearchQuery('');
        } else {
          handleClearSelection();
          setOperatorFilter(null);
          setDepthFilter('all');
          searchInputRef.current?.blur();
        }
      }
    };

    window.addEventListener('pointerdown', onPointerOrWheel, { passive: true });
    window.addEventListener('wheel', onPointerOrWheel, { passive: true });
    window.addEventListener('touchstart', onPointerOrWheel, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('pointerdown', onPointerOrWheel);
      window.removeEventListener('wheel', onPointerOrWheel);
      window.removeEventListener('touchstart', onPointerOrWheel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleClearSelection, registerInteraction, searchQuery]);

  // Handle Enter in Search input -> fly to & inspect top hit
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchHits.length > 0) {
      e.preventDefault();
      const topHit = searchHits[0];
      void handleSelectNode(topHit.id, topHit.kind);
    }
  };

  // Navigate to ancestor node when clicking a breadcrumb label inside InspectorDrawer
  const handleSelectBreadcrumbLabel = useCallback(
    (label: string) => {
      const normalized = label.trim().toLowerCase();
      const match = graphData.nodes.find((n) => n.label.trim().toLowerCase() === normalized);
      if (match) {
        void handleSelectNode(match.id, match.kind);
      }
    },
    [graphData.nodes, handleSelectNode]
  );

  // Cycle LoD density mode
  const handleCycleLoD = () => {
    registerInteraction();
    const nextIdx = (LOD_CYCLE.indexOf(lodMode) + 1) % LOD_CYCLE.length;
    setLodMode(LOD_CYCLE[nextIdx]);
  };

  // Toggle operator chip filter
  const handleToggleOperator = (sym: SemanticOperatorSymbol) => {
    registerInteraction();
    setOperatorFilter((prev) => (prev === sym ? null : sym));
  };

  // Export current topology JSON
  const handleExportJson = () => {
    exportTopologyJson(graphData);
  };

  // Load local JSON or Markdown seed file
  const handleLocalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const loaded = await parseLocalSeedFile(file);
      handleClearSelection();
      setGraphData({ nodes: loaded.nodes, links: loaded.links });
      setDataMode('local');
      setSourceLabel(loaded.sourceLabel);
      setTruncationMeta({ truncated: Boolean(loaded.truncated), from: loaded.truncatedFrom });
      setStatusNotice(`Loaded local topology: ${loaded.sourceLabel} (${loaded.nodes.length} nodes)`);
      setDataLoaded(true);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Failed to parse selected seed file.');
    }
  };

  const handleRetryEngine = () => {
    engine3dStartedRef.current = false;
    setEngineError(null);
    setEngine3d('idle');
    setEngineRetryNonce((n) => n + 1);
  };

  const glassClass = isSoftwareGl ? 'atlas-glass-solid' : 'atlas-glass';
  const hoveredChromatic = hoveredNode ? resolveNodeChromaticSpec(hoveredNode) : null;
  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) + (depthFilter !== 'all' ? 1 : 0) + (operatorFilter ? 1 : 0);

  return (
    <div className="atlas-root select-none">
      {/* Full-Viewport 3D WebGL Canvas Host */}
      <div
        ref={graphHostRef}
        className="w-full h-full"
        aria-label="JOURNAL314 Cosmic Force Atlas 3D Canvas"
      />

      {/* Hidden Local Graph JSON / Markdown Seed Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.md,.markdown,.txt"
        onChange={handleLocalFileChange}
        className="hidden"
      />

      {/* TOP FLOATING SMOKY GUNMETAL HEADER BAR */}
      <header className={`atlas-topbar ${glassClass}`}>
        {/* Left: Wordmark + Compact Live/Seed Telemetry */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex items-baseline gap-2 flex-shrink-0">
            <h1 className="atlas-serif text-[20px] font-bold tracking-[0.04em] text-[#f8fafc] leading-none">
              JOURNAL314{' '}
              <span style={{ color: PALETTE.strata.concept.base }}>Ω³</span>
            </h1>
            <span className="hidden sm:inline atlas-serif text-[15px] text-slate-300/90 font-normal">
              — Cosmic Force Atlas
            </span>
          </div>

          <div
            className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-md border border-slate-400/15 bg-[#070c14]/70 text-[10.5px] font-mono text-slate-400"
            title={sourceLabel}
          >
            <span
              className="inline-block w-1.5 h-1.5 rounded-full flex-shrink-0"
              style={{
                backgroundColor:
                  dataMode === 'live'
                    ? PALETTE.strata.vault.base
                    : dataMode === 'local'
                      ? PALETTE.operators['☍'].color
                      : PALETTE.strata.concept.base,
              }}
            />
            <span className="uppercase tracking-wider text-slate-300">
              {dataMode === 'live' ? 'LIVE' : dataMode === 'local' ? 'LOCAL' : 'SEED'}
            </span>
            <span className="text-slate-600">·</span>
            <span>{stats.totalNodes.toLocaleString()} nodes</span>
            <span className="text-slate-600">·</span>
            <span>{stats.totalLinks.toLocaleString()} links</span>
            {truncationMeta.truncated && truncationMeta.from && (
              <>
                <span className="text-slate-600">·</span>
                <span className="text-amber-300/90">
                  sampled from {truncationMeta.from.toLocaleString()}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right: Search, Depth Filter, LoD Density, Drift Toggle, Center View, Export/Load, Inspector Toggle */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Search Input (/) */}
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                registerInteraction();
                setSearchQuery(e.target.value);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search nodes... ( / )"
              aria-label="Search nodes"
              className="h-[30px] w-[150px] sm:w-[205px] lg:w-[230px] pl-8 pr-7 rounded-[7px] border border-slate-400/18 bg-[#080d16]/85 text-[12px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/50 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                title="Clear search"
                className="absolute right-2 text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {searchQuery.trim() && (
              <div className="absolute top-[36px] left-0 right-0 rounded-lg border border-slate-400/20 bg-[#0b1019]/95 shadow-2xl overflow-hidden z-40">
                {searchHits.length === 0 ? (
                  <div className="px-3 py-2.5 text-[11px] font-mono text-slate-400">
                    No matching nodes
                  </div>
                ) : (
                  <div className="max-h-[240px] overflow-y-auto atlas-scroll divide-y divide-slate-400/10">
                    {searchHits.slice(0, 8).map((hit) => {
                      const c = resolveNodeChromaticSpec(hit);
                      return (
                        <button
                          key={hit.id}
                          type="button"
                          onClick={() => {
                            void handleSelectNode(hit.id, hit.kind);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="text-[12px] text-slate-200 truncate">{hit.label}</span>
                          <span
                            className="text-[9.5px] font-mono flex-shrink-0"
                            style={{ color: c.base }}
                          >
                            d{hit.depth ?? 0} · {hit.degree}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Depth Filter Dropdown */}
          <label className="hidden sm:inline-flex items-center h-[30px] rounded-[7px] border border-slate-400/16 bg-[#0f1621]/75 px-2 text-[11.5px] text-slate-300">
            <span className="text-slate-500 mr-1.5 font-mono text-[10.5px]">Depth:</span>
            <select
              value={depthFilter}
              onChange={(e) => {
                registerInteraction();
                setDepthFilter(e.target.value);
              }}
              aria-label="Filter by depth"
              className="bg-transparent text-slate-100 text-[11.5px] focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#0b1019]">all</option>
              <option value="0" className="bg-[#0b1019]">0 (root)</option>
              <option value="1" className="bg-[#0b1019]">1</option>
              <option value="2" className="bg-[#0b1019]">2</option>
              <option value="3" className="bg-[#0b1019]">3</option>
              <option value="4" className="bg-[#0b1019]">4</option>
              <option value="5+" className="bg-[#0b1019]">5+</option>
            </select>
          </label>

          {/* LoD Density Toggle */}
          <button
            type="button"
            onClick={handleCycleLoD}
            title="Cycle Label & Level-of-Detail Density (Smart LoD / Arch / Full)"
            className="atlas-control-chip hidden lg:inline-flex"
          >
            <Layers className="w-3.5 h-3.5 text-sky-300/85" />
            <span className="font-mono text-[11px]">{LOD_LABEL[lodMode]}</span>
          </button>

          {/* Drift Toggle */}
          <button
            type="button"
            onClick={() => setDriftEnabled((prev) => !prev)}
            title={driftEnabled ? 'Pause idle orbital drift' : 'Resume idle orbital drift'}
            className={`atlas-control-chip hidden md:inline-flex ${driftEnabled ? 'atlas-control-chip-active' : ''}`}
          >
            {driftEnabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span className="font-mono text-[10.5px]">Drift: {driftEnabled ? 'ON' : 'PAUSE'}</span>
          </button>

          {/* Center View */}
          <button
            type="button"
            onClick={handleCenterView}
            title="Center & frame full constellation"
            className="atlas-icon-btn"
          >
            <Compass className="w-4 h-4" />
          </button>

          {/* Load Local Graph JSON / Markdown Seed */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Load Local Graph JSON or Markdown Seed"
            className="atlas-icon-btn hidden sm:inline-flex"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>

          {/* Export Topology JSON */}
          <button
            type="button"
            onClick={handleExportJson}
            title="Export Topology JSON"
            className="atlas-icon-btn hidden sm:inline-flex"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          {/* Inspector Drawer Toggle */}
          <button
            type="button"
            onClick={() => setInspectorOpen((prev) => !prev)}
            title="Toggle Epistemic Inspector Drawer"
            className={`atlas-icon-btn ${inspectorOpen ? 'atlas-icon-btn-active' : ''}`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Subtle Transient Notice Banner (Seed fallback / Local load confirmation) */}
      {statusNotice && (
        <div
          className={`fixed top-[62px] left-4 z-20 flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-[11px] font-mono text-slate-300 ${glassClass}`}
        >
          <span style={{ color: PALETTE.strata.concept.base }}>◦</span>
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-slate-500 hover:text-slate-200 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* BOTTOM-LEFT STACK: Dynamic Hover Focus Card + Minimal Legend */}
      <div className="fixed bottom-11 left-4 z-20 flex flex-col items-start gap-2.5 pointer-events-none max-w-[360px]">
        {hoveredNode && hoveredChromatic && (
          <div
            className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-2xl ${glassClass}`}
            style={{ borderColor: 'rgba(56, 189, 248, 0.36)' }}
          >
            <div className="atlas-serif text-[16px] font-semibold text-[#f8fafc] leading-snug">
              {hoveredNode.label}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-slate-400">
              <span>depth {hoveredNode.depth ?? 0}</span>
              <span className="text-slate-600">·</span>
              <span style={{ color: hoveredChromatic.base }}>{hoveredChromatic.stratumLabel}</span>
              <span className="text-slate-600">·</span>
              <span>
                {hoveredNode.degree} {hoveredNode.degree === 1 ? 'connection' : 'connections'}
              </span>
            </div>
          </div>
        )}

        {/* Minimal Epistemic Stratum Legend */}
        <div
          className={`pointer-events-auto rounded-lg border px-3 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono uppercase tracking-[0.14em] text-slate-400 ${glassClass}`}
        >
          <span className="inline-flex items-center gap-1.5 text-slate-200">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: PALETTE.strata.vault.base }}
            />
            VAULT
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: PALETTE.strata.secondBrain.base }}
            />
            SECOND BRAIN
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-200">
            <span
              className="w-2 h-2 rotate-45 inline-block"
              style={{ backgroundColor: PALETTE.strata.concept.base }}
            />
            CONCEPTS
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span
              className="inline-block w-8 h-1.5 rounded-sm"
              style={{
                background: `linear-gradient(90deg, ${PALETTE.depthColors[0]}, ${PALETTE.depthColors[1]}, ${PALETTE.depthColors[3]}, ${PALETTE.depthColors[5]})`,
              }}
            />
            DEPTH GRADIENT
          </span>
        </div>
      </div>

      {/* BOTTOM-CENTER MICRO-GUIDE BAR: Clickable Operator Chips + Navigation Hints */}
      <footer
        className="fixed bottom-0 left-0 right-0 z-20 h-9 px-4 flex items-center justify-center border-t border-slate-400/10 bg-[#040609]/85 text-[10.5px] font-mono text-slate-500 overflow-x-auto"
        style={{ paddingRight: inspectorOpen ? 'min(420px, 92vw)' : undefined }}
      >
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          {OPERATOR_LIST.map((op) => {
            const active = operatorFilter === op.symbol;
            return (
              <button
                key={op.symbol}
                type="button"
                onClick={() => handleToggleOperator(op.symbol)}
                title={`${op.title}: ${op.description}`}
                className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-950/80 text-slate-100 border border-sky-400/45'
                    : 'hover:text-slate-200 border border-transparent'
                }`}
              >
                <span style={{ color: op.color }} className="mr-1">
                  {op.symbol}
                </span>
                <span>{op.name}</span>
              </button>
            );
          })}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDepthFilter('all');
                setOperatorFilter(null);
              }}
              className="ml-1 px-1.5 py-0.5 rounded border border-amber-400/35 text-amber-300/90 hover:text-amber-200 cursor-pointer"
            >
              clear ({matchedIds?.size ?? 0})
            </button>
          )}

          <span className="hidden lg:inline text-slate-700 mx-1.5">—</span>
          <span className="hidden lg:inline text-slate-500">
            click: select &amp; focus · drag: orbit · scroll: zoom · Esc: clear · /: search
          </span>
        </div>
      </footer>

      {/* RIGHT COLLAPSIBLE SLIDE-OVER EPISTEMIC INSPECTOR DRAWER */}
      <InspectorDrawer
        open={inspectorOpen}
        loading={inspectorLoading}
        selectedNode={selectedNode}
        detail={inspectorDetail}
        stats={stats}
        isSoftwareGl={isSoftwareGl}
        onClose={handleClearSelection}
        onFocusNode={flyToNodeById}
        onSelectNodeById={(id, kind) => {
          void handleSelectNode(id, kind);
        }}
        onSelectBreadcrumbLabel={handleSelectBreadcrumbLabel}
      />

      {/* ATMOSPHERIC LOADING VEIL */}
      {(engine3d === 'idle' || engine3d === 'loading' || !dataLoaded) && engine3d !== 'failed' && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#040609]/92 pointer-events-auto">
          <div className="relative w-14 h-14 mb-5 flex items-center justify-center">
            <div className="atlas-spinner-ring absolute inset-0 rounded-full border border-slate-500/20 border-t-[#00e5ff] border-r-[#d8a657]/60" />
            <span className="atlas-serif text-lg font-semibold" style={{ color: PALETTE.strata.concept.base }}>
              Ω³
            </span>
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-slate-300">
            INITIALIZING THE ATLAS…
          </p>
          <p className="mt-2 text-xs text-slate-500 font-mono">
            Mounting celestial field &amp; indexing epistemic topology
          </p>
        </div>
      )}

      {/* FAULT-TOLERANT ERROR VEIL WITH REINITIALIZE ACTION */}
      {engine3d === 'failed' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040609]/95 px-6 text-center">
          <div className="max-w-md rounded-2xl border border-amber-500/30 bg-[#0b0f16]/95 p-7 shadow-2xl">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.24em] text-[#d98a4a] mb-2">
              WEBGL ENGINE INTERRUPTED
            </p>
            <h2 className="atlas-serif text-2xl text-slate-100 mb-3">
              Cosmic Force Atlas paused
            </h2>
            <p className="text-xs font-mono text-slate-400 leading-relaxed mb-6">
              {engineError || 'The 3D force-directed renderer encountered a graphics initialization fault.'}
            </p>
            <button
              type="button"
              onClick={handleRetryEngine}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-sky-400/45 bg-sky-950/60 hover:bg-sky-900/70 text-sky-100 font-mono text-xs uppercase tracking-[0.18em] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>REINITIALIZE ATLAS</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

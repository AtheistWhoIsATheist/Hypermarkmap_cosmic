/**
 * Journal314 Ω — Nihiltheistic Hypermap Visual (src/components/TopologyVisualizer.tsx)
 * 
 * Production Large-Scale Epistemic Topology Canvas & Workstation Dashboard.
 * Implements:
 * 1. Collapsible Glassmorphic Left Sidebar with CSS Grid & CSS Variable Transition tokens
 * 2. Viewport Responsiveness: Permanent Grid Column on Desktop, Overlay Drawer on < 1024px screens
 * 3. 4-Tier Semantic Zoom & Level-of-Detail (LoD) state machine (Tiers 0, 1, 2, 3)
 * 4. Vogel's Golden-Angle Phyllotaxis Spiral Packing (constant areal density, zero node stacking)
 * 5. Greedy 2D Screen-Space AABB Label Collision Grid (bounded 55-label frame budget)
 * 6. Compound Supernode Progressive Disclosure & Density Mode Controls (Smart LoD, Architecture, Full Horizon)
 * 7. Parallel Edge Bundling & 1-Hop Ego-Network Spotlight
 * 8. Epistemic Display Label Sanitizer & Defensive Null-Safe Event Handlers
 * 9. ResizeObserver coupled with canvas viewport buffer invalidation (zero layout thrashing)
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Search,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  ChevronRight,
  Sparkles,
  X,
  Upload,
  Trash2,
  HardDrive,
  Sliders,
  Layers,
  Compass,
  FileText,
  Activity,
  PlusCircle,
  Download,
  Network
} from 'lucide-react';
import {
  MARKMAP_EPITEMIC_TOPOLOGY,
  type EpistemicTopologyNode
} from './GroundedEpistemicTopologyData';
import { NodeInspectorDrawer } from './NodeInspectorDrawer';
import { IngestionModal } from './IngestionModal';
import { GoogleWorkspaceModal } from './GoogleWorkspaceModal';
import { ConfirmModal } from './ConfirmModal';
import { CosmicFloatingHUD } from './CosmicFloatingHUD';
import { CreateNodeModal, type CreateNodeFormData } from './CreateNodeModal';
import { ExportTopologyModal } from './ExportTopologyModal';
import { subscribeAuthState, getCurrentUser } from '../services/workspace/authService';
import { GraphStorage } from '../storage/GraphStorage';
import type { GraphNode, GraphEdge, IngestionBatchItem } from '../types/graph';
import type { User } from 'firebase/auth';
import {
  type DensityMode,
  type LoDTier,
  type LayoutPhysicsOptions,
  LOD_THRESHOLDS,
  LOD_TIER_LABELS,
  getLoDTier,
  formatCanvasDisplayLabel,
  ScreenSpaceLabelCuller,
  projectViewGraph,
  isEditableElement,
  getViewportCenterWorldCoords,
  type PositionedVisualNode,
  type BundledVisualEdge,
  type ScreenRect
} from '../utils/graphSpatialEngine';
import {
  ACTIVE_CLUSTER_DIMENSIONS,
  ALL_CLUSTER_DIMENSIONS,
  CLUSTER_NODE_BUDGET,
  createClusterTransitionController,
  DEFAULT_TRANSITION_DURATION_MS,
  type ActiveClusterDimension,
  type ClusterTransitionController,
  type ClusterTransitionSnapshot,
  type EpistemicClusterEnvelope,
  type LayoutMode
} from '../utils/epistemicClusterEngine';
import {
  adaptKgPayloadToCanvasGraph,
  fetchKgGraph,
  fetchKgNodeDetail,
  ingestKgMarkdownFile,
  KG_NODE_TYPE_PALETTE,
  type AdaptedCanvasGraph,
  type KgNodeDetailResponse
} from '../services/kgApi';
import {
  projectKgCanvasGraph,
  type GhostGapArc,
  type NodeSizeMetric
} from '../utils/kgCanvasLayout';
import {
  EvidenceInsightsPanel,
  type RightPanelTab
} from './EvidenceInsightsPanel';
import { LiveMarkdownDrawer } from './LiveMarkdownDrawer';
import { PhilosopherChatDrawer } from './PhilosopherChatDrawer';
import {
  CosmicOrbCache,
  drawCosmicBezierFilament,
  drawCosmicMandalaBackdrop,
  type OrbVisualState
} from '../utils/cosmicOrbCache';
import {
  DEFAULT_LIVE_MARKDOWN_CORPUS,
  cleanScholarlyLabel,
  computeCollapseToDepth,
  computeVisibleTreeState,
  layoutNormalizedTreeToCanvas,
  parseMarkdownToNormalizedTree,
  type NormalizedTreeDocument
} from '../utils/hypermarkmapEngine';
import type {
  KgDiscourseEdgeRecord,
  KgEdgeRecord,
  KgGraphPayload,
  KgNodeRecord
} from '../../shared/kgTypes';

/**
 * Universal cross-platform fallback for CanvasRenderingContext2D.roundRect
 * Prevents runtime crashes on environments lacking native roundRect implementation.
 */
function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const safeW = Number.isFinite(w) ? Math.max(0, w) : 0;
  const safeH = Number.isFinite(h) ? Math.max(0, h) : 0;
  const safeR = Number.isFinite(r) ? Math.max(0, r) : 0;
  if (safeW === 0 || safeH === 0) return;

  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, safeW, safeH, safeR);
  } else {
    const radius = Math.min(safeR, safeW / 2, safeH / 2);
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + safeW, y, x + safeW, y + safeH, radius);
    ctx.arcTo(x + safeW, y + safeH, x, y + safeH, radius);
    ctx.arcTo(x, y + safeH, x, y, radius);
    ctx.arcTo(x, y, x + safeW, y, radius);
    ctx.closePath();
  }
}

export interface TopologyVisualizerProps {
  initialSidebarOpen?: boolean;
  /**
   * Opens the Architect Workbench (research console) surface. When omitted the
   * sidebar renders without the cross-navigation affordance, so the visualizer
   * stays usable as a standalone embed.
   */
  onOpenArchitect?: () => void;
}

export const TopologyVisualizer: React.FC<TopologyVisualizerProps> = ({
  initialSidebarOpen = true,
  onOpenArchitect
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameIdRef = useRef<number | null>(null);

  // Sidebar Open & Viewport Responsiveness State
  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen);
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 1024;
    }
    return false;
  });

  // Observe screen width for responsive desktop grid vs mobile overlay drawer switch
  useEffect(() => {
    const handleViewportChange = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
    };
    window.addEventListener('resize', handleViewportChange);
    return () => window.removeEventListener('resize', handleViewportChange);
  }, []);

  // Fullscreen state listener & cross-browser iframe-safe toggle
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const update = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const fsEl = document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
      setIsFullscreen(fsEl === containerRef.current);
    };
    document.addEventListener('fullscreenchange', update);
    document.addEventListener('webkitfullscreenchange', update);
    return () => {
      document.removeEventListener('fullscreenchange', update);
      document.removeEventListener('webkitfullscreenchange', update);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const fsEl = document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;

    if (fsEl || isFullscreen) {
      if (fsEl) {
        try {
          if (typeof document.exitFullscreen === 'function') {
            await Promise.resolve(document.exitFullscreen());
          } else if (typeof doc.webkitExitFullscreen === 'function') {
            await Promise.resolve(doc.webkitExitFullscreen());
          }
        } catch {
          // Ignore exit errors and fall back to CSS fullscreen state reset
        }
      }
      setIsFullscreen(false);
      return;
    }

    const el = containerRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;

    if (el) {
      try {
        if (typeof el.requestFullscreen === 'function') {
          await Promise.resolve(el.requestFullscreen());
          setIsFullscreen(true);
          return;
        }
        if (typeof el.webkitRequestFullscreen === 'function') {
          await Promise.resolve(el.webkitRequestFullscreen());
          setIsFullscreen(true);
          return;
        }
      } catch {
        // Sandboxed iframe or browser blocked native fullscreen — fall back to viewport-fixed mode
      }
    }
    setIsFullscreen(true);
  }, [isFullscreen]);

  // Viewport Camera State
  const [viewport, setViewport] = useState({
    x: typeof window !== 'undefined' ? window.innerWidth / 2.8 : 420,
    y: typeof window !== 'undefined' ? window.innerHeight / 2.2 : 380,
    scale: 0.85
  });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  // Dragging and interaction refs
  const isDraggingRef = useRef(false);
  const dragDistanceRef = useRef(0);
  const lastMousePosRef = useRef({ x: 0, y: 0 });

  // Interactive UI State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNode, setSelectedNode] = useState<EpistemicTopologyNode | null>(null);
  const selectedNodeRef = useRef(selectedNode);
  selectedNodeRef.current = selectedNode;
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const hoveredNodeIdRef = useRef<string | null>(null);
  hoveredNodeIdRef.current = hoveredNodeId;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isIngestionOpen, setIsIngestionOpen] = useState(false);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [isCreateNodeOpen, setIsCreateNodeOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [customRenames, setCustomRenames] = useState<Record<string, string>>({});
  const [googleUser, setGoogleUser] = useState<User | null>(() => getCurrentUser());

  // Confirm Modal state for graph clear, layout reset, and node deletion
  const [confirmModalConfig, setConfirmModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    itemDetails?: string[];
    confirmLabel?: string;
    confirmVariant?: 'danger' | 'warning' | 'primary';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  // Layout Physics Tuning (Force Strength, Link Distance, Collision Radius)
  const [layoutOptions, setLayoutOptions] = useState<LayoutPhysicsOptions>({
    forceStrength: 1.0,
    linkDistance: 1.0,
    collisionRadius: 28
  });

  // Cached canvas viewport buffer dimensions to prevent layout thrashing
  const initialW = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const initialH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const canvasDimensionsRef = useRef<{ width: number; height: number; dpr: number }>({
    width: initialW,
    height: initialH,
    dpr: 1
  });
  const [canvasDimensions, setCanvasDimensions] = useState<{ width: number; height: number }>({
    width: initialW,
    height: initialH
  });

  // Space key pan state
  const isSpaceHeldRef = useRef(false);
  const [, setIsSpaceHeld] = useState(false);

  // Density Mode State: 'smart' (Auto LoD) | 'architecture' | 'full' (Phyllotaxis Full Horizon)
  const [densityMode, setDensityMode] = useState<DensityMode>('smart');
  // Tracks manually expanded Document and Section Hubs
  const [expandedClusterIds, setExpandedClusterIds] = useState<Set<string>>(new Set());

  // Unified Layout & Clustering Configuration State (single source of truth)
  const [layoutPanelExpanded, setLayoutPanelExpanded] = useState<boolean>(true);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('standard');
  const [clusterDimension, setClusterDimension] = useState<ActiveClusterDimension>('part');
  const [clusterGravity, setClusterGravity] = useState<number>(0.55);
  const [nodeSpacing, setNodeSpacing] = useState<number>(10);
  const [smoothTransitions, setSmoothTransitions] = useState<boolean>(true);
  const [showClusterHulls, setShowClusterHulls] = useState<boolean>(true);
  const [focusedClusterId, setFocusedClusterId] = useState<string | null>(null);
  const [clusterLegendItems, setClusterLegendItems] = useState<EpistemicClusterEnvelope[]>([]);
  const [settledNodesState, setSettledNodesState] = useState<PositionedVisualNode[] | null>(null);

  // Live SQLite v1.0.0 Knowledge Graph State (Primary) + Live Markdown Sync + Demo (50) Baseline
  const [corpusSourceMode, setCorpusSourceMode] = useState<'sqlite' | 'markdown' | 'demo'>('sqlite');
  const [kgPayload, setKgPayload] = useState<KgGraphPayload | null>(null);
  const [kgLoading, setKgLoading] = useState<boolean>(true);
  const [kgError, setKgError] = useState<string | null>(null);
  const [kgReloadTick, setKgReloadTick] = useState<number>(0);

  // Pass 2 & Pass 4: Live Markdown Source Sync, Collapse State, Focus Branch, Breadcrumbs & Reduced Motion
  const [liveMarkdownDraft, setLiveMarkdownDraft] = useState<string>(DEFAULT_LIVE_MARKDOWN_CORPUS);
  const [liveMarkdownCommitted, setLiveMarkdownCommitted] = useState<string>(DEFAULT_LIVE_MARKDOWN_CORPUS);
  const [isLiveMarkdownOpen, setIsLiveMarkdownOpen] = useState<boolean>(false);
  const [isMarkdownSyncing, setIsMarkdownSyncing] = useState<boolean>(false);
  const [userCollapsedNodeIds, setUserCollapsedNodeIds] = useState<Set<string>>(new Set());
  const [activeCollapseDepth, setActiveCollapseDepth] = useState<number | null>(null);
  const [focusBranchNodeId, setFocusBranchNodeId] = useState<string | null>(null);
  const [hoverScreenPos, setHoverScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const orbCacheRef = useRef<CosmicOrbCache>(new CosmicOrbCache());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Debounce live Markdown edits (~180ms) while preserving pan/zoom viewport, focus & valid selection
  useEffect(() => {
    if (liveMarkdownDraft === liveMarkdownCommitted) {
      setIsMarkdownSyncing(false);
      return;
    }
    setIsMarkdownSyncing(true);
    const timer = window.setTimeout(() => {
      setLiveMarkdownCommitted(liveMarkdownDraft);
      setIsMarkdownSyncing(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [liveMarkdownDraft, liveMarkdownCommitted]);

  // Toggleable Corpus & Reading Layers
  const [includeWikiVault, setIncludeWikiVault] = useState<boolean>(false);
  const [includeLayerB, setIncludeLayerB] = useState<boolean>(false);
  const [includeQuotes, setIncludeQuotes] = useState<boolean>(false);
  const [showGhostGaps, setShowGhostGaps] = useState<boolean>(false);
  const [showIsolatedNodes, setShowIsolatedNodes] = useState<boolean>(true);
  const [nodeSizeMetric, setNodeSizeMetric] = useState<NodeSizeMetric>('degree');
  const [expandedCommunityIds, setExpandedCommunityIds] = useState<Set<number>>(new Set());
  const [legendOpen, setLegendOpen] = useState<boolean>(true);
  const [quickUploadStatus, setQuickUploadStatus] = useState<string | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  // Right Evidence / Structural Insights / Audit Ledger Drawer State
  const [evidencePanelOpen, setEvidencePanelOpen] = useState<boolean>(false);
  const [evidencePanelTab, setEvidencePanelTab] = useState<RightPanelTab>('inspect');
  const [selectedKgNode, setSelectedKgNode] = useState<KgNodeRecord | null>(null);
  const [selectedKgEdge, setSelectedKgEdge] = useState<KgEdgeRecord | null>(null);
  const [selectedDiscourseEdge, setSelectedDiscourseEdge] = useState<KgDiscourseEdgeRecord | null>(null);
  const [fetchedKgNodeDetail, setFetchedKgNodeDetail] = useState<KgNodeDetailResponse | null>(null);

  const selectedKgEdgeRef = useRef<KgEdgeRecord | null>(null);
  selectedKgEdgeRef.current = selectedKgEdge;
  const selectedDiscourseEdgeRef = useRef<KgDiscourseEdgeRecord | null>(null);
  selectedDiscourseEdgeRef.current = selectedDiscourseEdge;

  // Ingested Graph State (Demo / Legacy IndexedDB)
  const [ingestedGraph, setIngestedGraph] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] }>(() =>
    GraphStorage.getIngestedGraphSync()
  );

  useEffect(() => {
    const unsub = subscribeAuthState((u) => setGoogleUser(u));
    return unsub;
  }, []);

  useEffect(() => {
    GraphStorage.hydrateCache().then(() => {
      setIngestedGraph(GraphStorage.getIngestedGraphSync());
    });
  }, []);

  const hasFittedInitialKgRef = useRef<boolean>(false);

  // Fetch live SQLite corpus graph from /api/kg/graph on boot & whenever layers toggle
  useEffect(() => {
    if (corpusSourceMode !== 'sqlite') return;
    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    setKgLoading(true);
    setKgError(null);

    const loadGraph = (attempt: number) => {
      fetchKgGraph({
        includeWikiVault,
        includeLayerB,
        includeQuotes,
        signal: controller.signal
      })
        .then((payload) => {
          if (controller.signal.aborted) return;
          setKgPayload(payload);
          setKgError(null);
          setKgLoading(false);
        })
        .catch((err) => {
          if (controller.signal.aborted || err?.name === 'AbortError') return;
          if (attempt < 1) {
            retryTimer = setTimeout(() => {
              if (!controller.signal.aborted) loadGraph(attempt + 1);
            }, 800);
            return;
          }
          setKgError(err?.message || 'Failed to load SQLite corpus');
          setKgLoading(false);
        });
    };

    loadGraph(0);

    return () => {
      controller.abort();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [corpusSourceMode, includeWikiVault, includeLayerB, includeQuotes, kgReloadTick]);

  const handleQuickMarkmapFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    e.target.value = '';

    if (files.length === 1) {
      const file = files[0];
      setQuickUploadStatus(`Ingesting ${file.name}…`);
      try {
        const contentText = await file.text();
        const res = await ingestKgMarkdownFile({
          filename: file.name,
          contentText,
          mediaType: 'text/markdown+markmap'
        });
        setQuickUploadStatus(
          `${res.already_ingested ? 'Already registered' : 'Ingested'}: ${res.nodes_count} nodes, ${res.quotes_count} quotes`
        );
        setCorpusSourceMode('sqlite');
        setKgReloadTick((t) => t + 1);
      } catch (err: any) {
        setQuickUploadStatus(`Error: ${err?.message || 'Upload failed'}`);
      }
      return;
    }

    let ingestedCount = 0;
    let alreadyRegisteredCount = 0;
    let totalNodes = 0;
    let totalQuotes = 0;
    const failedFiles: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setQuickUploadStatus(`Ingesting ${i + 1}/${files.length}: ${file.name}…`);
      try {
        const contentText = await file.text();
        const res = await ingestKgMarkdownFile({
          filename: file.name,
          contentText,
          mediaType: 'text/markdown+markmap'
        });
        if (res.already_ingested) {
          alreadyRegisteredCount += 1;
        } else {
          ingestedCount += 1;
        }
        totalNodes += res.nodes_count;
        totalQuotes += res.quotes_count;
      } catch {
        failedFiles.push(file.name);
      }
    }

    const succeededCount = ingestedCount + alreadyRegisteredCount;
    if (succeededCount > 0) {
      setCorpusSourceMode('sqlite');
      setKgReloadTick((t) => t + 1);
    }

    if (failedFiles.length === 0) {
      const regNote = alreadyRegisteredCount > 0 ? ` (${alreadyRegisteredCount} already registered)` : '';
      setQuickUploadStatus(
        `Ingested ${ingestedCount}/${files.length} files${regNote}: ${totalNodes} nodes, ${totalQuotes} quotes`
      );
    } else if (succeededCount > 0) {
      setQuickUploadStatus(
        `Processed ${succeededCount}/${files.length} files (${failedFiles.length} failed): ${totalNodes} nodes, ${totalQuotes} quotes`
      );
    } else {
      setQuickUploadStatus(
        `Error: Failed to ingest ${failedFiles.length} files (${failedFiles.slice(0, 2).join(', ')})`
      );
    }
  }, []);

  const handleIngestionComplete = useCallback(async (_items?: IngestionBatchItem[]) => {
    const updated = await GraphStorage.getIngestedGraph();
    setIngestedGraph(updated);
  }, []);

  const handleClearIngested = useCallback(() => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Reset Epistemic Topology',
      message:
        'Clear all ingested philosophical documents and reset the graph to baseline topology? This action will permanently remove all custom ingested nodes.',
      confirmLabel: 'Reset Graph',
      confirmVariant: 'danger',
      onConfirm: async () => {
        setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
        await GraphStorage.clearIngestedGraph();
        transitionControllerRef.current?.reset();
        transitionStartMsRef.current = null;
        lastTransitionFrameMsRef.current = null;
        setSettledNodesState(null);
        setClusterLegendItems([]);
        setIngestedGraph(GraphStorage.getIngestedGraphSync());
        setSelectedNode(null);
        setDrawerOpen(false);
        setExpandedClusterIds(new Set());
      }
    });
  }, []);

  const handleOpenResetLayoutModal = useCallback(() => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Reset Layout Physics?',
      message:
        'Restore force strength, link distance, and collision radius to factory baseline values?',
      confirmLabel: 'Reset Layout',
      confirmVariant: 'primary',
      onConfirm: () => {
        setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
        setLayoutOptions({
          forceStrength: 1.0,
          linkDistance: 1.0,
          collisionRadius: 28
        });
      }
    });
  }, []);

  const uiLayerStateRef = useRef({
    confirmOpen: false,
    exportOpen: false,
    createOpen: false,
    workspaceOpen: false,
    ingestionOpen: false,
    drawerOpen: false,
    isMobile: false,
    sidebarOpen: true,
    searchQuery: ''
  });
  uiLayerStateRef.current = {
    confirmOpen: confirmModalConfig.isOpen,
    exportOpen: isExportModalOpen,
    createOpen: isCreateNodeOpen,
    workspaceOpen: isWorkspaceOpen,
    ingestionOpen: isIngestionOpen,
    drawerOpen,
    isMobile,
    sidebarOpen,
    searchQuery
  };

  // Active Hierarchical Baseline Tree
  const [treeData, setTreeData] = useState<EpistemicTopologyNode>(() =>
    JSON.parse(JSON.stringify(MARKMAP_EPITEMIC_TOPOLOGY))
  );

  // Background Particles (Cosmic Void & Stars)
  const starsRef = useRef<Array<{
    x: number;
    y: number;
    size: number;
    baseAlpha: number;
    phase: number;
    speed: number;
    color: string;
  }>>([]);

  const nebulaCloudsRef = useRef<Array<{
    x: number;
    y: number;
    radius: number;
    color: string;
    opacity: number;
  }>>([]);

  const timeRef = useRef(0);
  const labelCullerRef = useRef<ScreenSpaceLabelCuller>(new ScreenSpaceLabelCuller());

  // Defensive helper for canvas bounding box
  const getCanvasRectDefensive = useCallback((): DOMRect | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    try {
      const rect = canvas.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        return rect;
      }
    } catch {
      // In detached or test environments, getBoundingClientRect may throw
    }
    const width = canvas.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1200);
    const height = canvas.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 800);
    return {
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
      x: 0,
      y: 0,
      toJSON: () => ({})
    };
  }, []);

  // Initialize Deep Starfield & Nebula Clusters
  useEffect(() => {
    const stars: typeof starsRef.current = [];
    const width = 4500;
    const height = 3500;
    const starColors = ['#ffffff', '#e0f2fe', '#38bdf8', '#00f0ff', '#c084fc', '#818cf8', '#f472b6'];

    for (let i = 0; i < 500; i++) {
      stars.push({
        x: (Math.random() - 0.5) * width,
        y: (Math.random() - 0.5) * height,
        size: Math.random() < 0.85 ? Math.random() * 1.5 + 0.5 : Math.random() * 2.6 + 1.4,
        baseAlpha: Math.random() * 0.7 + 0.3,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.02 + 0.008,
        color: starColors[Math.floor(Math.random() * starColors.length)]
      });
    }
    starsRef.current = stars;

    nebulaCloudsRef.current = [
      { x: -350, y: -200, radius: 600, color: 'rgba(0, 240, 255, 0.08)', opacity: 0.8 },
      { x: 500, y: 100, radius: 720, color: 'rgba(139, 92, 246, 0.09)', opacity: 0.9 },
      { x: 150, y: -300, radius: 450, color: 'rgba(56, 189, 248, 0.07)', opacity: 0.75 },
      { x: 750, y: -250, radius: 500, color: 'rgba(217, 70, 239, 0.07)', opacity: 0.8 },
      { x: -200, y: 400, radius: 600, color: 'rgba(30, 58, 138, 0.15)', opacity: 0.85 },
      { x: 950, y: 300, radius: 480, color: 'rgba(14, 165, 233, 0.07)', opacity: 0.7 }
    ];
  }, []);

  // 1. Current Semantic Zoom Tier (Memoized Selector preventing re-renders during smooth pan/zoom)
  const currentLoDTier: LoDTier = useMemo(() => {
    return getLoDTier(viewport.scale);
  }, [viewport.scale]);

  // 2. Active ViewGraph Projection (Live SQLite Corpus vs. Demo 50-Node Baseline)
  const adaptedKgGraph: AdaptedCanvasGraph | null = useMemo(() => {
    if (corpusSourceMode !== 'sqlite' || !kgPayload) return null;
    return adaptKgPayloadToCanvasGraph(kgPayload, {
      showIsolatedNodes,
      includeLayerB,
      expandedCommunityIds,
      nodeBudget: CLUSTER_NODE_BUDGET
    });
  }, [corpusSourceMode, kgPayload, showIsolatedNodes, includeLayerB, expandedCommunityIds]);

  const kgNodeByIdRef = useRef<Map<string, KgNodeRecord>>(new Map());
  const kgEdgeByIdRef = useRef<Map<string, KgEdgeRecord>>(new Map());
  const kgDiscourseByIdRef = useRef<Map<string, KgDiscourseEdgeRecord>>(new Map());
  kgNodeByIdRef.current = adaptedKgGraph?.kgNodeById ?? new Map();
  kgEdgeByIdRef.current = adaptedKgGraph?.kgEdgeById ?? new Map();
  kgDiscourseByIdRef.current = adaptedKgGraph?.kgDiscourseById ?? new Map();

  const projectedKg = useMemo(() => {
    if (!adaptedKgGraph) return null;
    return projectKgCanvasGraph({
      adapted: adaptedKgGraph,
      densityMode,
      lodTier: currentLoDTier,
      searchQuery,
      selectedNodeId: selectedNode?.id || null,
      hoveredNodeId,
      nodeSizeMetric,
      showGhostGaps,
      insights: kgPayload?.insights ?? null,
      layoutOptions
    });
  }, [
    adaptedKgGraph,
    densityMode,
    currentLoDTier,
    searchQuery,
    selectedNode?.id,
    hoveredNodeId,
    nodeSizeMetric,
    showGhostGaps,
    kgPayload?.insights,
    layoutOptions
  ]);

  const ghostGapsRef = useRef<GhostGapArc[]>([]);
  ghostGapsRef.current = projectedKg?.ghostGaps ?? [];

  // 2B. Deterministic Normalized Tree & Non-Mutating View State for Live Markdown Mode
  const liveTreeDoc: NormalizedTreeDocument = useMemo(() => {
    return parseMarkdownToNormalizedTree(liveMarkdownCommitted, {
      defaultRootTitle: 'JOURNAL314 Ω — Live Hypermap',
      includeCodeBlocks: true,
    });
  }, [liveMarkdownCommitted]);

  const liveVisibleState = useMemo(() => {
    return computeVisibleTreeState(liveTreeDoc, userCollapsedNodeIds, {
      focusNodeId: focusBranchNodeId,
      selectedNodeId: selectedNode?.id || null,
      searchQuery,
    });
  }, [liveTreeDoc, userCollapsedNodeIds, focusBranchNodeId, selectedNode?.id, searchQuery]);

  // Preserve valid selection & focus across live Markdown edits (clear gracefully only if deleted)
  useEffect(() => {
    if (corpusSourceMode !== 'markdown') return;
    if (focusBranchNodeId && !liveTreeDoc.nodeById.has(focusBranchNodeId)) {
      setFocusBranchNodeId(null);
    }
    if (selectedNode && !liveTreeDoc.nodeById.has(selectedNode.id)) {
      setSelectedNode(null);
      setDrawerOpen(false);
    }
  }, [corpusSourceMode, liveTreeDoc, focusBranchNodeId, selectedNode]);

  const viewGraph = useMemo(() => {
    if (corpusSourceMode === 'markdown') {
      return layoutNormalizedTreeToCanvas(liveTreeDoc, liveVisibleState, {
        selectedNodeId: selectedNode?.id || null,
        hoveredNodeId,
        linkDistanceMult: layoutOptions.linkDistance ?? 1.0,
      });
    }
    if (corpusSourceMode === 'sqlite') {
      if (projectedKg) {
        return {
          positionedNodes: projectedKg.positionedNodes,
          bundledEdges: projectedKg.bundledEdges
        };
      }
      // Never silently fall back to the 50-node Demo fixture while SQLite corpus is loading
      return {
        positionedNodes: [] as PositionedVisualNode[],
        bundledEdges: [] as BundledVisualEdge[]
      };
    }
    return projectViewGraph({
      treeData,
      ingestedGraph,
      densityMode,
      lodTier: currentLoDTier,
      expandedClusterIds,
      searchQuery,
      selectedNodeId: selectedNode?.id || null,
      hoveredNodeId,
      layoutOptions
    });
  }, [
    corpusSourceMode,
    liveTreeDoc,
    liveVisibleState,
    projectedKg,
    treeData,
    ingestedGraph,
    densityMode,
    currentLoDTier,
    expandedClusterIds,
    searchQuery,
    selectedNode?.id,
    hoveredNodeId,
    layoutOptions
  ]);

  // Universal Focus Branch Isolation Set & Interactive Breadcrumb Trail across all modes
  const focusBranchIdSet = useMemo<Set<string> | null>(() => {
    if (!focusBranchNodeId) return null;
    if (corpusSourceMode === 'markdown') {
      return liveVisibleState.focusBranchIds;
    }
    const nodes = viewGraph.positionedNodes;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const target = byId.get(focusBranchNodeId);
    if (!target) return null;
    const set = new Set<string>();
    // Ancestors
    let cursor: PositionedVisualNode | undefined = target;
    let guard = 0;
    while (cursor && guard < 40) {
      set.add(cursor.id);
      cursor = cursor.parent ? byId.get(cursor.parent.id) : undefined;
      guard++;
    }
    // Descendants via parent links + 1-hop neighbors
    const childrenMap = new Map<string, string[]>();
    nodes.forEach((n) => {
      if (n.parent?.id) {
        const list = childrenMap.get(n.parent.id) || [];
        list.push(n.id);
        childrenMap.set(n.parent.id, list);
      }
    });
    const queue = [focusBranchNodeId];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      set.add(curr);
      const kids = childrenMap.get(curr) || [];
      for (const k of kids) {
        if (!set.has(k)) {
          set.add(k);
          queue.push(k);
        }
      }
    }
    if (target.connectedNodeIds) {
      target.connectedNodeIds.forEach((cid) => set.add(cid));
    }
    return set;
  }, [focusBranchNodeId, corpusSourceMode, liveVisibleState.focusBranchIds, viewGraph.positionedNodes]);

  const focusBranchIdSetRef = useRef<Set<string> | null>(null);
  focusBranchIdSetRef.current = focusBranchIdSet;

  const breadcrumbItems = useMemo<Array<{ id: string; label: string }>>(() => {
    if (corpusSourceMode === 'markdown') {
      return liveVisibleState.breadcrumbPath.map((n) => ({
        id: n.id,
        label: cleanScholarlyLabel(n.label),
      }));
    }
    const targetId = focusBranchNodeId || selectedNode?.id;
    if (!targetId) return [];
    const byId = new Map(viewGraph.positionedNodes.map((n) => [n.id, n]));
    const chain: Array<{ id: string; label: string }> = [];
    let curr = byId.get(targetId);
    let guard = 0;
    while (curr && guard < 24) {
      chain.push({
        id: curr.id,
        label: cleanScholarlyLabel(formatCanvasDisplayLabel(curr.title, curr.nodeKind, 28)),
      });
      curr = curr.parent ? byId.get(curr.parent.id) : undefined;
      guard++;
    }
    chain.reverse();
    return chain;
  }, [corpusSourceMode, liveVisibleState.breadcrumbPath, focusBranchNodeId, selectedNode?.id, viewGraph.positionedNodes]);

  // 3. Ref-Driven Smooth D3 Force Transition Engine (Single bound stateRef, 200ms budget)
  const transitionControllerRef = useRef<ClusterTransitionController | null>(null);
  if (!transitionControllerRef.current) {
    transitionControllerRef.current = createClusterTransitionController();
  }
  const transitionStateRef = useRef<ClusterTransitionSnapshot>(
    transitionControllerRef.current.stateRef.current
  );
  const hasInitializedTransitionRef = useRef<boolean>(false);
  const transitionStartMsRef = useRef<number | null>(null);
  const lastTransitionFrameMsRef = useRef<number | null>(null);

  const clusterGravityRef = useRef<number>(clusterGravity);
  clusterGravityRef.current = clusterGravity;

  const nodeSpacingRef = useRef<number>(nodeSpacing);
  nodeSpacingRef.current = nodeSpacing;

  const layoutOptionsRef = useRef<LayoutPhysicsOptions>(layoutOptions);
  layoutOptionsRef.current = layoutOptions;

  const layoutTree = settledNodesState ?? viewGraph.positionedNodes;

  const showClusterHullsRef = useRef<boolean>(showClusterHulls);
  showClusterHullsRef.current = showClusterHulls;

  const focusedClusterIdRef = useRef<string | null>(focusedClusterId);
  focusedClusterIdRef.current = focusedClusterId;

  // Bind transitionStateRef directly to the controller's in-place stateRef; reset cleanly on unmount
  useEffect(() => {
    const controller = transitionControllerRef.current;
    if (!controller) return;
    const unbind = controller.bindStateRef(transitionStateRef);
    return () => {
      unbind();
      transitionStartMsRef.current = null;
      lastTransitionFrameMsRef.current = null;
      controller.reset();
    };
  }, []);

  // Discrete settlement callback (invoked at most once per transition when settled within 200ms)
  const onTransitionSettledRef = useRef<
    ((nodes: PositionedVisualNode[], clusters: EpistemicClusterEnvelope[]) => void) | null
  >(null);
  onTransitionSettledRef.current = (nodes, clusters) => {
    setSettledNodesState(nodes);
    setClusterLegendItems(clusters);
  };

  // Start / reconcile force-directed layout transition on structural graph or mode updates
  useEffect(() => {
    const controller = transitionControllerRef.current;
    if (!controller) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isInitialStandardMount =
      !hasInitializedTransitionRef.current && layoutMode === 'standard';
    hasInitializedTransitionRef.current = true;

    transitionStartMsRef.current = null;
    lastTransitionFrameMsRef.current = null;

    const snapshot = controller.startTransition({
      mode: layoutMode,
      dimension: clusterDimension,
      sourceNodes: viewGraph.positionedNodes,
      sourceEdges: viewGraph.bundledEdges,
      clusterGravity: clusterGravityRef.current,
      nodeSpacing: nodeSpacingRef.current,
      layoutOptions,
      maxDurationMs: DEFAULT_TRANSITION_DURATION_MS,
      instant: isInitialStandardMount || !smoothTransitions || prefersReducedMotion
    });

    setClusterLegendItems(snapshot.clusters);
    if (!snapshot.running) {
      setSettledNodesState(snapshot.positionedNodes);
    }
  }, [
    viewGraph,
    layoutMode,
    clusterDimension,
    smoothTransitions,
    layoutOptions
  ]);

  const prevForceSlidersRef = useRef<{ clusterGravity: number; nodeSpacing: number }>({
    clusterGravity,
    nodeSpacing
  });

  // Synchronize gravity & spacing sliders in-place without tearing down node identity
  useEffect(() => {
    const prev = prevForceSlidersRef.current;
    const slidersChanged =
      prev.clusterGravity !== clusterGravity || prev.nodeSpacing !== nodeSpacing;
    prevForceSlidersRef.current = { clusterGravity, nodeSpacing };
    if (!slidersChanged) return;

    const controller = transitionControllerRef.current;
    if (!controller || !hasInitializedTransitionRef.current || layoutMode !== 'clustered') return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!smoothTransitions || prefersReducedMotion) {
      const snap = controller.startTransition({
        mode: 'clustered',
        dimension: clusterDimension,
        sourceNodes: viewGraph.positionedNodes,
        sourceEdges: viewGraph.bundledEdges,
        clusterGravity,
        nodeSpacing,
        layoutOptions: layoutOptionsRef.current,
        maxDurationMs: DEFAULT_TRANSITION_DURATION_MS,
        instant: true
      });
      setClusterLegendItems(snap.clusters);
      setSettledNodesState(snap.positionedNodes);
      return;
    }

    transitionStartMsRef.current = null;
    lastTransitionFrameMsRef.current = null;
    controller.syncForceParameters({
      clusterGravity,
      nodeSpacing,
      forceMult: layoutOptionsRef.current.forceStrength,
      maxDurationMs: DEFAULT_TRANSITION_DURATION_MS
    });
  }, [clusterGravity, nodeSpacing, layoutMode, clusterDimension, smoothTransitions, viewGraph]);

  // Clear focused cluster if mode resets or focused category no longer exists
  useEffect(() => {
    if (
      layoutMode === 'standard' ||
      (focusedClusterId && !clusterLegendItems.some((c) => c.id === focusedClusterId))
    ) {
      setFocusedClusterId(null);
    }
  }, [layoutMode, clusterDimension, clusterLegendItems, focusedClusterId]);

  // Matching nodes for instant search highlight & auto-pan
  const matchingNodes = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return layoutTree.filter((n) => n.isMatch);
  }, [layoutTree, searchQuery]);

  const searchMatchCount = matchingNodes.length;
  const bundledEdges = viewGraph.bundledEdges;

  // Lookup map for fast node retrieval by ID across the entire topology
  const allNodesMap = useMemo(() => {
    const map = new Map<string, EpistemicTopologyNode>();
    const traverse = (n: EpistemicTopologyNode) => {
      const renamedTitle = customRenames[n.id] || n.title;
      map.set(n.id, renamedTitle !== n.title ? { ...n, title: renamedTitle } : n);
      if (n.children) n.children.forEach(traverse);
    };
    traverse(treeData);

    // Index all ingested and custom nodes
    ingestedGraph.nodes.forEach((n) => {
      const activeTitle = customRenames[n.id] || n.title || n.label;
      map.set(n.id, {
        id: n.id,
        title: activeTitle,
        description: n.description || n.content,
        systemStage: n.systemStage,
        thematicGroup: n.thematicGroup,
        citations: (n.citations || []).map((c, i) =>
          typeof c === 'string' ? { id: `cit_${i}`, sourceTitle: n.sourceFile, quoteSnippet: c } : c
        ),
        metadata: Object.entries(n.metadata || {}).map(([l, v]) => ({
          label: l,
          value: v,
          category: 'epistemic' as const
        })),
        connectedNodeIds: n.connectedNodeIds,
        nodeKind: n.nodeKind,
        processingMode: n.processingMode,
        confidenceStatus: n.confidenceStatus,
        sourceSpans: n.sourceSpans,
        sourceFile: n.sourceFile,
        isIngested: true,
        documentId: n.documentId,
        warrant: n.warrant,
        epistemicStatus: n.epistemicStatus,
        type: n.type,
        color: n.color,
        glowColor: n.glowColor,
        voidWeight: n.voidWeight,
        resonanceWeight: n.resonanceWeight,
        evidenceDensity: n.evidenceDensity
      });
    });

    return map;
  }, [treeData, ingestedGraph.nodes, customRenames]);

  // Read-only memoized ingested document records for node-scoped analytics
  const ingestedDocuments = useMemo(
    () => GraphStorage.getSnapshot().documents,
    [ingestedGraph.nodes.length, ingestedGraph.edges.length]
  );

  // Toggle expansion of an individual Document or Section Hub
  const handleToggleClusterExpansion = useCallback((clusterId: string) => {
    setExpandedClusterIds((prev) => {
      const next = new Set(prev);
      if (next.has(clusterId)) {
        next.delete(clusterId);
      } else {
        next.add(clusterId);
      }
      return next;
    });
  }, []);

  // Center camera smoothly on any selected topology node
  const handleCenterNode = useCallback((node: EpistemicTopologyNode) => {
    const pos = transitionStateRef.current.positionedNodes.find((n) => n.id === node.id);
    if (!pos) return;
    const dim = canvasDimensionsRef.current;
    const drawerOffset = window.innerWidth >= 640 ? 180 : 0;
    const curScale = viewportRef.current.scale;
    const targetX = (dim.width - drawerOffset) / 2 - pos.x * curScale;
    const targetY = dim.height / 2 - pos.y * curScale;
    setViewport((v) => ({ ...v, x: targetX, y: targetY }));
  }, []);

  // Pan to world coordinates (from Minimap click/drag or search auto-pan)
  const handlePanToWorld = useCallback((worldX: number, worldY: number) => {
    const dim = canvasDimensionsRef.current;
    const curScale = viewportRef.current.scale;
    const drawerOffset = window.innerWidth >= 640 ? 180 : 0;
    const targetX = (dim.width - drawerOffset) / 2 - worldX * curScale;
    const targetY = dim.height / 2 - worldY * curScale;
    setViewport((v) => ({ ...v, x: targetX, y: targetY }));
  }, []);

  // Create custom conceptual node with screen-to-world projection and optional parent edge
  const handleCreateNode = useCallback(
    async (formData: CreateNodeFormData) => {
      const trimmedTitle = formData.title.trim();
      if (!trimmedTitle) return;

      const dim = canvasDimensionsRef.current;
      const vp = viewportRef.current;
      const worldCoords = getViewportCenterWorldCoords(
        dim,
        { x: vp.x, y: vp.y, k: vp.scale },
        transitionStateRef.current.positionedNodes
      );

      const newId = `node_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const customNode: GraphNode = {
        id: newId,
        hash: newId,
        label: trimmedTitle,
        title: trimmedTitle,
        nodeKind: formData.category === 'unresolved' ? 'unresolved-reference' : 'concept',
        thematicGroup:
          formData.category === 'supernode'
            ? 'Epistemic Architecture'
            : formData.category === 'tension'
            ? 'Nihilistic Pivot'
            : formData.category === 'baseline'
            ? 'Historical Lineage'
            : formData.category === 'unresolved'
            ? 'Unclassified / Pending Review'
            : 'Epistemic Architecture',
        mimeType: 'text/plain',
        content: formData.description?.trim() || trimmedTitle,
        description:
          formData.description?.trim() || `User-created conceptual node: ${trimmedTitle}`,
        systemStage: 'Stage V: Praxis & Epistemic Synthesis',
        sourceFile: 'User Workspace',
        x: worldCoords.x,
        y: worldCoords.y,
        citations: [],
        metadata: {
          'Entity Type': 'Custom Concept',
          'Created At': new Date().toISOString(),
          'Epistemic Taxonomy': formData.category
        },
        connectedNodeIds: formData.parentId ? [formData.parentId] : [],
        createdAt: Date.now()
      };

      let customEdge: GraphEdge | undefined;
      if (formData.parentId) {
        customEdge = {
          id: `edge_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          source: formData.parentId,
          target: newId,
          relationType: 'develops',
          edgeCategory: 'philosophical',
          label: 'connects_to',
          weight: 1
        };
      }

      await GraphStorage.createCustomNode(customNode, customEdge);
      setIngestedGraph((prev) => ({
        nodes: [...prev.nodes, customNode],
        edges: customEdge ? [...prev.edges, customEdge] : prev.edges
      }));

      setIsCreateNodeOpen(false);

      // Smooth auto-pan to newly created entity
      handlePanToWorld(worldCoords.x, worldCoords.y);

      // Select and focus inspector
      setSelectedNode({
        id: customNode.id,
        title: customNode.title || customNode.label,
        description: customNode.description,
        systemStage: customNode.systemStage,
        thematicGroup: customNode.thematicGroup,
        citations: [],
        metadata: [
          { label: 'Entity Type', value: 'Custom Concept', category: 'epistemic' },
          { label: 'Created At', value: new Date().toLocaleTimeString(), category: 'epistemic' }
        ],
        connectedNodeIds: customNode.connectedNodeIds,
        nodeKind: customNode.nodeKind,
        sourceFile: customNode.sourceFile
      });
      setDrawerOpen(true);
    },
    [handlePanToWorld]
  );

  // In-line rename node handler with atomic storage commit
  const handleRenameNode = useCallback(async (nodeId: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;

    await GraphStorage.updateNodeTitle(nodeId, trimmed);

    setCustomRenames((prev) => ({ ...prev, [nodeId]: trimmed }));

    setIngestedGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === nodeId ? { ...n, title: trimmed, label: trimmed } : n
      )
    }));

    setSelectedNode((prev) => (prev && prev.id === nodeId ? { ...prev, title: trimmed } : prev));
  }, []);

  // Delete an individual node with atomic cascade edge pruning and confirmation modal
  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      if (nodeId === 'markmap_root') return;
      const target = allNodesMap.get(nodeId);
      if (!target) return;

      const incidentCount = GraphStorage.countIncidentEdges(nodeId);

      setConfirmModalConfig({
        isOpen: true,
        title: 'Delete Epistemic Node?',
        message: `Are you sure you want to delete "${target.title}"? This will atomically delete the node and ${incidentCount} connected edge${incidentCount === 1 ? '' : 's'} across the system.`,
        itemDetails: [
          `Node ID: ${target.id}`,
          `Source: ${target.sourceFile || 'Custom / Ingested Node'}`,
          `Incident Edges: ${incidentCount}`
        ],
        confirmLabel: 'Delete Node',
        confirmVariant: 'danger',
        onConfirm: async () => {
          setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
          const deletedEdgeIds = await GraphStorage.deleteNodeWithCascade(nodeId);
          const deletedEdgeSet = new Set(deletedEdgeIds);
          setIngestedGraph((prev) => ({
            nodes: prev.nodes.filter((n) => n.id !== nodeId),
            edges: prev.edges.filter(
              (e) => e.source !== nodeId && e.target !== nodeId && !deletedEdgeSet.has(e.id)
            )
          }));
          setSelectedNode(null);
          setDrawerOpen(false);
        }
      });
    },
    [allNodesMap]
  );

  // Filter or highlight connected relata
  const handleFilterConnected = useCallback((node: EpistemicTopologyNode) => {
    if (node.title) {
      const cleanKeyword = node.title.replace(/^[\d.]+\s*/, '').split(':')[0].trim();
      setSearchQuery(cleanKeyword);
    }
  }, []);

  // Select node by ID from drawer connected links
  const handleSelectNodeById = useCallback(
    (nodeId: string) => {
      const target = allNodesMap.get(nodeId);
      if (target) {
        setSelectedNode(target);
        setDrawerOpen(true);
        const pos = transitionStateRef.current.positionedNodes.find((n) => n.id === nodeId);
        if (pos) {
          handleCenterNode(pos);
        }
      }
    },
    [allNodesMap, handleCenterNode]
  );

  // Zero-dead-click node focus & inspection handler for PhilosopherChatDrawer citations
  const handleFocusNodeFromChat = useCallback(
    async (nodeId: string) => {
      const cleanId = nodeId.trim();
      if (!cleanId) return;

      const liveNode = transitionStateRef.current.positionedNodes.find((n) => n.id === cleanId);
      if (liveNode) {
        setSelectedNode(liveNode);
        handlePanToWorld(liveNode.x, liveNode.y);
        if (corpusSourceMode === 'sqlite') {
          const kgRec = kgNodeByIdRef.current.get(cleanId) || null;
          if (kgRec) {
            setSelectedKgNode(kgRec);
            setSelectedKgEdge(null);
            setSelectedDiscourseEdge(null);
            setEvidencePanelTab('inspect');
            setEvidencePanelOpen(true);
            setDrawerOpen(false);
            return;
          }
        }
        setDrawerOpen(true);
        return;
      }

      if (corpusSourceMode === 'markdown') {
        const treeRec = liveTreeDoc.nodeById.get(cleanId);
        if (treeRec) {
          const ancestorsToUnfold = new Set<string>();
          let curParentId = treeRec.parentId;
          while (curParentId) {
            ancestorsToUnfold.add(curParentId);
            curParentId = liveTreeDoc.nodeById.get(curParentId)?.parentId ?? null;
          }
          if (ancestorsToUnfold.size > 0) {
            setUserCollapsedNodeIds((prev) => {
              const next = new Set(prev);
              for (const anc of ancestorsToUnfold) next.delete(anc);
              return next;
            });
          }
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              const revealed = transitionStateRef.current.positionedNodes.find((n) => n.id === cleanId);
              if (revealed) {
                setSelectedNode(revealed);
                handlePanToWorld(revealed.x, revealed.y);
                setDrawerOpen(true);
              }
            });
          });
        }
        return;
      }

      if (corpusSourceMode === 'sqlite') {
        const kgRec = kgNodeByIdRef.current.get(cleanId) || null;
        if (kgRec) {
          if (typeof kgRec.community_id === 'number') {
            setExpandedCommunityIds((prev) => new Set(prev).add(kgRec.community_id!));
          }
          setSelectedKgNode(kgRec);
          setSelectedKgEdge(null);
          setSelectedDiscourseEdge(null);
          setEvidencePanelTab('inspect');
          setEvidencePanelOpen(true);
          setDrawerOpen(false);
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              const expandedNode = transitionStateRef.current.positionedNodes.find((n) => n.id === cleanId);
              if (expandedNode) {
                setSelectedNode(expandedNode);
                handlePanToWorld(expandedNode.x, expandedNode.y);
              }
            });
          });
          return;
        }

        // Off-canvas SQLite node (e.g., Wiki Vault or non-loaded backbone node): fetch full record directly
        try {
          const detail = await fetchKgNodeDetail(cleanId);
          setFetchedKgNodeDetail(detail);
          setSelectedKgNode(detail.node);
          setSelectedKgEdge(null);
          setSelectedDiscourseEdge(null);
          setEvidencePanelTab('inspect');
          setEvidencePanelOpen(true);
          setDrawerOpen(false);
        } catch {
          // Non-fatal if node no longer exists in database
        }
        return;
      }

      handleSelectNodeById(cleanId);
    },
    [corpusSourceMode, handlePanToWorld, handleSelectNodeById, liveTreeDoc]
  );

  // Merge any off-canvas fetched SQLite node detail into EvidenceInsightsPanel collections
  const mergedKgNodesMap = useMemo(() => {
    const base = adaptedKgGraph?.kgNodeById ?? new Map<string, KgNodeRecord>();
    if (!fetchedKgNodeDetail) return base;
    const merged = new Map(base);
    merged.set(fetchedKgNodeDetail.node.id, fetchedKgNodeDetail.node);
    for (const nb of fetchedKgNodeDetail.neighbor_nodes) {
      if (!merged.has(nb.id)) merged.set(nb.id, nb);
    }
    return merged;
  }, [adaptedKgGraph?.kgNodeById, fetchedKgNodeDetail]);

  const mergedKgEdges = useMemo(() => {
    const base = kgPayload?.edges ?? [];
    if (!fetchedKgNodeDetail || fetchedKgNodeDetail.edges.length === 0) return base;
    const seen = new Set(base.map((e) => e.id));
    const extras = fetchedKgNodeDetail.edges.filter((e) => !seen.has(e.id));
    return extras.length > 0 ? [...base, ...extras] : base;
  }, [kgPayload?.edges, fetchedKgNodeDetail]);

  const mergedKgQuotes = useMemo(() => {
    const base = kgPayload?.quotes ?? [];
    if (!fetchedKgNodeDetail || fetchedKgNodeDetail.quotes.length === 0) return base;
    const seen = new Set(base.map((q) => q.id));
    const extras = fetchedKgNodeDetail.quotes.filter((q) => !seen.has(q.id));
    return extras.length > 0 ? [...base, ...extras] : base;
  }, [kgPayload?.quotes, fetchedKgNodeDetail]);

  // Mouse & Gesture Handlers with Defensive Checks
  // Mouse & Gesture Handlers with Space-to-pan & GPU Dampening
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragDistanceRef.current = 0;
    isDraggingRef.current = true;
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    if (canvasRef.current) {
      canvasRef.current.style.cursor = 'grabbing';
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (isDraggingRef.current) {
      const dx = e.clientX - lastMousePosRef.current.x;
      const dy = e.clientY - lastMousePosRef.current.y;
      dragDistanceRef.current += Math.hypot(dx, dy);
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };

      setViewport((prev) => ({
        ...prev,
        x: Number.isFinite(prev.x + dx) ? prev.x + dx : prev.x,
        y: Number.isFinite(prev.y + dy) ? prev.y + dy : prev.y
      }));
    } else {
      if (isSpaceHeldRef.current) {
        if (canvasRef.current) canvasRef.current.style.cursor = 'grab';
        return;
      }
      // Hover detection for 1-hop Ego-Network Spotlight
      const canvasX = e.clientX - rect.left;
      const canvasY = e.clientY - rect.top;
      const vp = viewportRef.current;
      const safeScale = Number.isFinite(vp.scale) && vp.scale > 0 ? vp.scale : 0.85;
      const safeX = Number.isFinite(vp.x) ? vp.x : 0;
      const safeY = Number.isFinite(vp.y) ? vp.y : 0;
      const worldX = (canvasX - safeX) / safeScale;
      const worldY = (canvasY - safeY) / safeScale;

      let hitId: string | null = null;
      const currentNodes = transitionStateRef.current.positionedNodes;
      for (let i = currentNodes.length - 1; i >= 0; i--) {
        const node = currentNodes[i];
        const hitRadius = Math.max(node.radius || 12, 16);
        const dist = Math.hypot(node.x - worldX, node.y - worldY);
        if (dist <= hitRadius) {
          hitId = node.id;
          break;
        }
      }

      if (hitId) {
        setHoverScreenPos({ x: canvasX, y: canvasY });
      } else if (hoveredNodeIdRef.current !== null) {
        setHoverScreenPos(null);
      }

      if (hitId !== hoveredNodeIdRef.current) {
        setHoveredNodeId(hitId);
        if (canvasRef.current) {
          canvasRef.current.style.cursor = hitId ? 'pointer' : 'grab';
        }
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (canvasRef.current) {
      canvasRef.current.style.cursor = isSpaceHeldRef.current
        ? 'grab'
        : hoveredNodeIdRef.current
        ? 'pointer'
        : 'grab';
    }
  };

  // GPU-accelerated smooth wheel dampening with clamped scale range: 0.1x to 4.0x
  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    // Exponential dampening based on deltaY
    const zoomFactor = Math.pow(0.998, e.deltaY);
    const safeZoom = Math.max(0.85, Math.min(1.18, zoomFactor));
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    setViewport((prev) => {
      const currentScale = Number.isFinite(prev.scale) && prev.scale > 0 ? prev.scale : 0.85;
      const newScale = Math.min(4.0, Math.max(0.1, currentScale * safeZoom));
      const ratio = newScale / currentScale;
      const newX = mouseX - (mouseX - prev.x) * ratio;
      const newY = mouseY - (mouseY - prev.y) * ratio;
      return {
        x: Number.isFinite(newX) ? newX : prev.x,
        y: Number.isFinite(newY) ? newY : prev.y,
        scale: newScale
      };
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  const handleResetView = useCallback(() => {
    const canvas = canvasRef.current;
    const nodes = transitionStateRef.current.positionedNodes;
    if (!canvas || !nodes || nodes.length === 0) return;
    const dim = canvasDimensionsRef.current;
    const clientWidth = dim.width || (typeof window !== 'undefined' ? window.innerWidth : 1200);
    const clientHeight = dim.height || (typeof window !== 'undefined' ? window.innerHeight : 800);
    if (!Number.isFinite(clientWidth) || !Number.isFinite(clientHeight) || clientWidth <= 0 || clientHeight <= 0) return;

    const validNodes = nodes.filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y));
    if (validNodes.length === 0) return;

    const xs = validNodes.map((n) => n.x);
    const ys = validNodes.map((n) => n.y);
    const minX = Math.min(...xs) - 80;
    const maxX = Math.max(...xs) + 180;
    const minY = Math.min(...ys) - 80;
    const maxY = Math.max(...ys) + 80;

    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(120, maxY - minY);
    const height = Math.max(160, clientHeight - 80);
    const scaleX = (clientWidth - 48) / spanX;
    const scaleY = height / spanY;
    const rawScale = Math.min(scaleX, scaleY);
    const safeScale = Number.isFinite(rawScale) && rawScale > 0
      ? Math.max(0.1, Math.min(1.2, rawScale))
      : 0.85;

    const targetX = clientWidth / 2 - ((minX + maxX) / 2) * safeScale;
    const targetY = clientHeight / 2 - ((minY + maxY) / 2) * safeScale;

    setViewport({
      x: Number.isFinite(targetX) ? targetX : clientWidth / 2.8,
      y: Number.isFinite(targetY) ? targetY : clientHeight / 2.2,
      scale: safeScale
    });
  }, []);

  const handleToggleNodeCollapse = useCallback(
    (nodeId: string) => {
      if (corpusSourceMode === 'markdown') {
        const target = liveTreeDoc.nodeById.get(nodeId);
        if (!target || target.children.length === 0) return;
        setActiveCollapseDepth(null);
        setUserCollapsedNodeIds((prev) => {
          const next = new Set(prev);
          if (next.has(nodeId)) next.delete(nodeId);
          else next.add(nodeId);
          return next;
        });
        return;
      }
      handleToggleClusterExpansion(nodeId);
    },
    [corpusSourceMode, liveTreeDoc, handleToggleClusterExpansion]
  );

  const handleCollapseToDepth = useCallback(
    (depth: number) => {
      setActiveCollapseDepth(depth);
      if (corpusSourceMode === 'markdown') {
        setUserCollapsedNodeIds(computeCollapseToDepth(liveTreeDoc, depth));
        return;
      }
      if (corpusSourceMode === 'demo') {
        const applyDepth = (node: EpistemicTopologyNode, currentDepth = 0): EpistemicTopologyNode => ({
          ...node,
          _collapsed: Boolean(node.children && node.children.length > 0 && currentDepth >= depth),
          children: node.children ? node.children.map((c) => applyDepth(c, currentDepth + 1)) : undefined,
        });
        setTreeData((prev) => applyDepth(prev, 0));
      } else if (corpusSourceMode === 'sqlite') {
        if (depth <= 1) {
          setExpandedCommunityIds(new Set());
        } else if (kgPayload) {
          const limit = depth === 2 ? 3 : depth === 3 ? 8 : kgPayload.insights.communities.length;
          setExpandedCommunityIds(
            new Set(kgPayload.insights.communities.slice(0, limit).map((c) => c.community_id))
          );
        }
      }
    },
    [corpusSourceMode, liveTreeDoc, kgPayload]
  );

  const handleFitSelection = useCallback(() => {
    const activeSel = selectedNodeRef.current;
    if (!activeSel) {
      handleResetView();
      return;
    }
    const nodes = transitionStateRef.current.positionedNodes;
    const target = nodes.find((n) => n.id === activeSel.id);
    if (!target) return;
    const branch = nodes.filter(
      (n) =>
        n.id === target.id ||
        n.parent?.id === target.id ||
        (target.connectedNodeIds && target.connectedNodeIds.includes(n.id))
    );
    const dim = canvasDimensionsRef.current;
    const xs = branch.map((n) => n.x);
    const ys = branch.map((n) => n.y);
    const minX = Math.min(...xs) - 110;
    const maxX = Math.max(...xs) + 150;
    const minY = Math.min(...ys) - 90;
    const maxY = Math.max(...ys) + 90;
    const spanX = Math.max(180, maxX - minX);
    const spanY = Math.max(140, maxY - minY);
    const scale = Math.max(0.4, Math.min(2.2, Math.min((dim.width - 120) / spanX, (dim.height - 120) / spanY)));
    setViewport({
      x: dim.width / 2 - ((minX + maxX) / 2) * scale,
      y: dim.height / 2 - ((minY + maxY) / 2) * scale,
      scale,
    });
  }, [handleResetView]);

  // Full Keyboard Navigation: Arrows, Enter, Space, /, Ctrl/Cmd+F, +, -, Home, Esc
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) {
        return;
      }

      // Strictly isolate keyboard shortcuts inside the Philosophical Companion drawer
      if (e.target instanceof Element && e.target.closest('[data-chat-drawer="true"]')) {
        return;
      }

      // Ctrl/Cmd + F always focuses the in-canvas search bar
      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === 'Escape') {
        const layers = uiLayerStateRef.current;
        if (layers.confirmOpen) {
          e.preventDefault();
          setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
          return;
        }
        if (layers.exportOpen) {
          e.preventDefault();
          setIsExportModalOpen(false);
          return;
        }
        if (layers.createOpen) {
          e.preventDefault();
          setIsCreateNodeOpen(false);
          return;
        }
        if (layers.workspaceOpen) {
          e.preventDefault();
          setIsWorkspaceOpen(false);
          return;
        }
        if (layers.ingestionOpen) {
          e.preventDefault();
          setIsIngestionOpen(false);
          return;
        }
        if (isLiveMarkdownOpen) {
          e.preventDefault();
          setIsLiveMarkdownOpen(false);
          canvasRef.current?.focus();
          return;
        }
        if (focusBranchNodeId) {
          e.preventDefault();
          setFocusBranchNodeId(null);
          return;
        }
        if (layers.drawerOpen) {
          e.preventDefault();
          setDrawerOpen(false);
          canvasRef.current?.focus();
          return;
        }
        if (layers.isMobile && layers.sidebarOpen) {
          e.preventDefault();
          setSidebarOpen(false);
          return;
        }
        if (layers.searchQuery) {
          e.preventDefault();
          setSearchQuery('');
          canvasRef.current?.focus();
          return;
        }
        if (selectedNodeRef.current) {
          e.preventDefault();
          setSelectedNode(null);
        }
        return;
      }

      if (isEditableElement(e.target)) {
        return;
      }

      // '/' focuses search bar immediately
      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      // '+' / '=' zoom in, '-' zoom out
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setViewport((v) => ({ ...v, scale: Math.min(4.0, (Number.isFinite(v.scale) ? v.scale : 0.85) * 1.18) }));
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setViewport((v) => ({ ...v, scale: Math.max(0.1, (Number.isFinite(v.scale) ? v.scale : 0.85) * 0.84) }));
        return;
      }

      // Hierarchy Arrow Traversal (ArrowLeft=parent, ArrowRight=first child, ArrowUp/Down=siblings)
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const nodes = transitionStateRef.current.positionedNodes;
        if (nodes.length === 0) return;
        e.preventDefault();
        const curSel = selectedNodeRef.current;
        const current = curSel ? nodes.find((n) => n.id === curSel.id) || nodes[0] : nodes[0];
        let nextNode: PositionedVisualNode | undefined;

        if (e.key === 'ArrowLeft') {
          nextNode = current.parent ? nodes.find((n) => n.id === current.parent!.id) : undefined;
        } else if (e.key === 'ArrowRight') {
          if (current.isFolded) {
            handleToggleNodeCollapse(current.id);
          }
          nextNode = nodes.find((n) => n.parent?.id === current.id);
        } else {
          const siblings = nodes.filter((n) => (n.parent?.id ?? null) === (current.parent?.id ?? null));
          const idx = siblings.findIndex((s) => s.id === current.id);
          if (siblings.length > 1 && idx >= 0) {
            const delta = e.key === 'ArrowDown' ? 1 : -1;
            nextNode = siblings[(idx + delta + siblings.length) % siblings.length];
          }
        }

        if (nextNode) {
          setSelectedNode(nextNode);
          const dim = canvasDimensionsRef.current;
          const sc = Math.max(0.65, viewportRef.current.scale);
          setViewport({
            x: dim.width / 2 - nextNode.x * sc,
            y: dim.height / 2 - nextNode.y * sc,
            scale: sc,
          });
        }
        return;
      }

      // Enter focuses/isolates selected branch (or selects root)
      if (e.key === 'Enter') {
        const nodes = transitionStateRef.current.positionedNodes;
        if (nodes.length === 0) return;
        e.preventDefault();
        const curSel = selectedNodeRef.current;
        const target = curSel ? nodes.find((n) => n.id === curSel.id) : nodes[0];
        if (target) {
          setSelectedNode(target);
          setFocusBranchNodeId((prev) => (prev === target.id ? null : target.id));
          const dim = canvasDimensionsRef.current;
          const sc = Math.max(0.95, Math.min(1.6, viewportRef.current.scale));
          setViewport({
            x: dim.width / 2 - target.x * sc,
            y: dim.height / 2 - target.y * sc,
            scale: sc,
          });
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        const curSel = selectedNodeRef.current;
        if (curSel && !isSpaceHeldRef.current && corpusSourceMode === 'markdown') {
          const treeTarget = liveTreeDoc.nodeById.get(curSel.id);
          if (treeTarget && treeTarget.children.length > 0) {
            handleToggleNodeCollapse(curSel.id);
          }
        }
        if (!isSpaceHeldRef.current) {
          isSpaceHeldRef.current = true;
          setIsSpaceHeld(true);
          if (canvasRef.current) {
            canvasRef.current.style.cursor = 'grab';
          }
        }
      } else if (e.key === 'Home') {
        e.preventDefault();
        handleResetView();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        setIsExportModalOpen(true);
      } else if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setIsCreateNodeOpen(true);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const curSelected = selectedNodeRef.current;
        if (curSelected && curSelected.id !== 'markmap_root' && corpusSourceMode === 'demo') {
          e.preventDefault();
          handleDeleteNode(curSelected.id);
        }
      } else if (e.key === 'F2') {
        const curSelected = selectedNodeRef.current;
        if (curSelected) {
          e.preventDefault();
          setDrawerOpen(true);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpaceHeldRef.current = false;
        setIsSpaceHeld(false);
        if (canvasRef.current) {
          canvasRef.current.style.cursor = hoveredNodeIdRef.current ? 'pointer' : 'grab';
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    handleDeleteNode,
    handleResetView,
    handleToggleNodeCollapse,
    focusBranchNodeId,
    isLiveMarkdownOpen,
    corpusSourceMode,
    liveTreeDoc,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragDistanceRef.current > 4 || isSpaceHeldRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const canvasX = e.clientX - rect.left;
    const canvasY = e.clientY - rect.top;
    const vp = viewportRef.current;
    const safeScale = Number.isFinite(vp.scale) && vp.scale > 0 ? vp.scale : 0.85;
    const safeX = Number.isFinite(vp.x) ? vp.x : 0;
    const safeY = Number.isFinite(vp.y) ? vp.y : 0;
    const worldX = (canvasX - safeX) / safeScale;
    const worldY = (canvasY - safeY) / safeScale;

    let found: PositionedVisualNode | null = null;
    const currentNodes = transitionStateRef.current.positionedNodes;
    for (let i = currentNodes.length - 1; i >= 0; i--) {
      const node = currentNodes[i];
      const hitRadius = Math.max(node.radius || 12, 18);
      const dist = Math.hypot(node.x - worldX, node.y - worldY);
      if (dist <= hitRadius) {
        found = node;
        break;
      }
    }

    if (found) {
      // Community super-node click expands that community cleanly in SQLite mode (>1,500 cap)
      const metaEntries = Array.isArray(found.metadata) ? found.metadata : [];
      const isSuperComm = metaEntries.some((m) => m.label === 'isCommunitySuperNode' && m.value === true);
      if (isSuperComm) {
        const commEntry = metaEntries.find((m) => m.label === 'communityId');
        const commId = Number(commEntry?.value);
        if (Number.isInteger(commId)) {
          setExpandedCommunityIds((prev) => {
            const next = new Set(prev);
            if (next.has(commId)) next.delete(commId);
            else next.add(commId);
            return next;
          });
          return;
        }
      }

      if (corpusSourceMode === 'markdown') {
        const treeRec = liveTreeDoc.nodeById.get(found.id);
        if (treeRec && treeRec.children.length > 0 && found.isFolded) {
          handleToggleNodeCollapse(found.id);
        }
      } else if (found.isClusterHub && (found.childCount || 0) > 0) {
        handleToggleClusterExpansion(found.id);
      }
      setSelectedNode(found);
      setSelectedKgEdge(null);
      setSelectedDiscourseEdge(null);

      const kgMatch = kgNodeByIdRef.current.get(found.id) || null;
      if (corpusSourceMode === 'sqlite' && kgMatch) {
        setSelectedKgNode(kgMatch);
        setEvidencePanelTab('inspect');
        setEvidencePanelOpen(true);
        setDrawerOpen(false);
      } else {
        setDrawerOpen(true);
      }
      return;
    }

    // Edge click hit-testing (<= 2 clicks from Canvas to exact verified .md span & 400-char context)
    if (corpusSourceMode === 'sqlite') {
      const currentEdges = transitionStateRef.current.bundledEdges;
      const thresholdWorld = Math.max(8, 10 / safeScale);
      let hitEdge: BundledVisualEdge | null = null;
      let bestDist = thresholdWorld;

      for (let i = currentEdges.length - 1; i >= 0; i--) {
        const edge = currentEdges[i];
        if (
          !Number.isFinite(edge.sourceX) ||
          !Number.isFinite(edge.sourceY) ||
          !Number.isFinite(edge.targetX) ||
          !Number.isFinite(edge.targetY)
        ) {
          continue;
        }
        const midX = (edge.sourceX + edge.targetX) / 2;
        const midY = (edge.sourceY + edge.targetY) / 2;
        const dist = Math.hypot(edge.targetX - edge.sourceX, edge.targetY - edge.sourceY) || 1;
        const curveAmp = edge.relationType === 'CO_OCCURRENCE' ? 62 : 32;
        const ctrlX = midX - ((edge.targetY - edge.sourceY) / dist) * curveAmp;
        const ctrlY = midY + ((edge.targetX - edge.sourceX) / dist) * curveAmp;

        for (let step = 1; step <= 9; step++) {
          const tt = step / 10;
          const omt = 1 - tt;
          const px = omt * omt * edge.sourceX + 2 * omt * tt * ctrlX + tt * tt * edge.targetX;
          const py = omt * omt * edge.sourceY + 2 * omt * tt * ctrlY + tt * tt * edge.targetY;
          const d = Math.hypot(px - worldX, py - worldY);
          if (d < bestDist) {
            bestDist = d;
            hitEdge = edge;
          }
        }
      }

      if (hitEdge) {
        const kgEdge = kgEdgeByIdRef.current.get(hitEdge.id) || null;
        const discEdge = kgDiscourseByIdRef.current.get(hitEdge.id) || null;
        if (kgEdge || discEdge) {
          setSelectedKgEdge(kgEdge);
          setSelectedDiscourseEdge(discEdge);
          setSelectedKgNode(null);
          setSelectedNode(null);
          setDrawerOpen(false);
          setEvidencePanelTab('inspect');
          setEvidencePanelOpen(true);
          return;
        }
      }
    }

    setDrawerOpen(false);
    setSelectedNode(null);
    setSelectedKgEdge(null);
    setSelectedDiscourseEdge(null);
  };

  // Double-click center-to-node focus
  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const canvasX = e.clientX - rect.left;
    const canvasY = e.clientY - rect.top;
    const vp = viewportRef.current;
    const safeScale = Number.isFinite(vp.scale) && vp.scale > 0 ? vp.scale : 0.85;
    const safeX = Number.isFinite(vp.x) ? vp.x : 0;
    const safeY = Number.isFinite(vp.y) ? vp.y : 0;
    const worldX = (canvasX - safeX) / safeScale;
    const worldY = (canvasY - safeY) / safeScale;

    let found: PositionedVisualNode | null = null;
    const currentNodes = transitionStateRef.current.positionedNodes;
    for (let i = currentNodes.length - 1; i >= 0; i--) {
      const node = currentNodes[i];
      const hitRadius = Math.max(node.radius || 12, 18);
      const dist = Math.hypot(node.x - worldX, node.y - worldY);
      if (dist <= hitRadius) {
        found = node;
        break;
      }
    }

    if (found) {
      if (corpusSourceMode === 'markdown') {
        handleToggleNodeCollapse(found.id);
      } else if (found.isClusterHub && (found.childCount || 0) > 0) {
        handleToggleClusterExpansion(found.id);
      }
      setSelectedNode(found);
      setFocusBranchNodeId((prev) => (prev === found.id ? null : found.id));
      const kgMatch = kgNodeByIdRef.current.get(found.id) || null;
      if (corpusSourceMode === 'sqlite' && kgMatch) {
        setSelectedKgNode(kgMatch);
        setSelectedKgEdge(null);
        setSelectedDiscourseEdge(null);
        setEvidencePanelTab('inspect');
        setEvidencePanelOpen(true);
        setDrawerOpen(false);
      } else {
        setDrawerOpen(true);
      }
      const targetScale = Math.min(4.0, Math.max(1.2, vp.scale));
      const dim = canvasDimensionsRef.current;
      const drawerOffset = window.innerWidth >= 640 ? 180 : 0;
      const targetX = (dim.width - drawerOffset) / 2 - found.x * targetScale;
      const targetY = dim.height / 2 - found.y * targetScale;
      setViewport({ x: targetX, y: targetY, scale: targetScale });
    } else {
      setFocusBranchNodeId(null);
      handleResetView();
    }
  };

  useEffect(() => {
    handleResetView();
  }, [handleResetView]);

  // Auto-fit viewport once when the live SQLite corpus finishes its initial load
  useEffect(() => {
    if (
      corpusSourceMode === 'sqlite' &&
      !hasFittedInitialKgRef.current &&
      projectedKg &&
      projectedKg.positionedNodes.length > 0
    ) {
      hasFittedInitialKgRef.current = true;
      const raf = requestAnimationFrame(() => handleResetView());
      return () => cancelAnimationFrame(raf);
    }
  }, [corpusSourceMode, projectedKg, handleResetView]);

  const handleExpandAll = () => {
    setActiveCollapseDepth(null);
    if (corpusSourceMode === 'markdown') {
      setUserCollapsedNodeIds(new Set());
      return;
    }
    if (corpusSourceMode === 'sqlite' && kgPayload) {
      setExpandedCommunityIds(
        new Set(kgPayload.insights.communities.map((c) => c.community_id))
      );
      return;
    }
    const toggle = (node: EpistemicTopologyNode): EpistemicTopologyNode => ({
      ...node,
      _collapsed: false,
      children: node.children ? node.children.map(toggle) : undefined
    });
    setTreeData(toggle(treeData));

    const allHubIds = new Set<string>();
    ingestedGraph.nodes.forEach((n) => {
      if (n.nodeKind === 'document-hub' || n.nodeKind === 'section') {
        allHubIds.add(n.id);
      }
    });
    setExpandedClusterIds(allHubIds);
  };

  const handleCollapseAll = () => {
    setActiveCollapseDepth(1);
    if (corpusSourceMode === 'markdown') {
      setUserCollapsedNodeIds(computeCollapseToDepth(liveTreeDoc, 1));
      return;
    }
    if (corpusSourceMode === 'sqlite') {
      setExpandedCommunityIds(new Set());
      return;
    }
    const toggle = (node: EpistemicTopologyNode, depth: number = 0): EpistemicTopologyNode => ({
      ...node,
      _collapsed: depth >= 1,
      children: node.children ? node.children.map((c) => toggle(c, depth + 1)) : undefined
    });
    setTreeData(toggle(treeData, 0));
    setExpandedClusterIds(new Set());
  };

  // Main Canvas Render Loop (60 FPS Performance Pipeline) coupled with container ResizeObserver
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let running = true;
    let lastFrame = 0;

    const handleResize = () => {
      const parent = canvasContainerRef.current || canvas.parentElement;
      if (!parent) return;
      const pWidth = parent.clientWidth || canvas.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1200);
      const pHeight = parent.clientHeight || canvas.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 800);
      if (pWidth <= 0 || pHeight <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const prevDim = canvasDimensionsRef.current;
      if (prevDim.width !== pWidth || prevDim.height !== pHeight) {
        setCanvasDimensions({ width: pWidth, height: pHeight });
      }
      canvasDimensionsRef.current = { width: pWidth, height: pHeight, dpr };
      const targetW = Math.floor(pWidth * dpr);
      const targetH = Math.floor(pHeight * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();

    const resizeObserver = new ResizeObserver(handleResize);
    if (canvasContainerRef.current) {
      resizeObserver.observe(canvasContainerRef.current);
    } else if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }
    window.addEventListener('resize', handleResize);

    const render = (now: number) => {
      if (!running) return;
      if (document.hidden || now - lastFrame < 1000 / 60) {
        animFrameIdRef.current = requestAnimationFrame(render);
        return;
      }
      timeRef.current += lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 1 / 60;
      lastFrame = now;
      const t = timeRef.current;

      // Advance live D3 force transition using per-frame elapsedMs within the 200ms budget
      const activeController = transitionControllerRef.current;
      if (activeController && activeController.isRunning()) {
        if (transitionStartMsRef.current === null) {
          transitionStartMsRef.current = now;
          lastTransitionFrameMsRef.current = now;
        }
        const dtMs = Math.max(1, now - (lastTransitionFrameMsRef.current ?? now));
        lastTransitionFrameMsRef.current = now;
        const elapsedMs = Math.max(0, now - transitionStartMsRef.current);
        const liveState = transitionStateRef.current;
        const budgetMs = liveState.durationBudgetMs || DEFAULT_TRANSITION_DURATION_MS;
        const maxSubSteps = liveState.positionedNodes.length > CLUSTER_NODE_BUDGET ? 3 : 6;
        const budgetTicks =
          budgetMs > 0
            ? Math.min(maxSubSteps, Math.max(1, Math.ceil((dtMs / budgetMs) * 48)))
            : 1;

        activeController.stepTick(budgetTicks, elapsedMs);
        if (!activeController.isRunning()) {
          transitionStartMsRef.current = null;
          lastTransitionFrameMsRef.current = null;
          onTransitionSettledRef.current?.(
            transitionStateRef.current.positionedNodes,
            transitionStateRef.current.clusters
          );
        }
      }

      const vp = viewportRef.current;
      const activeNodes = transitionStateRef.current.positionedNodes;
      const activeEdges = transitionStateRef.current.bundledEdges;
      const activeHoverId = hoveredNodeIdRef.current;

      const width = canvasDimensionsRef.current.width;
      const height = canvasDimensionsRef.current.height;
      if (width <= 0 || height <= 0) {
        animFrameIdRef.current = requestAnimationFrame(render);
        return;
      }

      const safeScale = Number.isFinite(vp.scale) && vp.scale > 0 ? vp.scale : 0.85;
      const safeX = Number.isFinite(vp.x) ? vp.x : width / 2.8;
      const safeY = Number.isFinite(vp.y) ? vp.y : height / 2.2;
      const lodTier = getLoDTier(safeScale);

      ctx.save();
      ctx.clearRect(0, 0, width, height);

      // 1. Abyssal Cosmic Backdrop + Subtle Concentric Radial Mandala Depth Rings
      const isReducedMotion = reducedMotionRef.current;
      drawCosmicMandalaBackdrop(
        ctx,
        width,
        height,
        { x: safeX, y: safeY, k: safeScale },
        isReducedMotion,
        t
      );

      // 2. Render Subtle Ambient Nebula Clouds (skipped under reducedMotion)
      if (!isReducedMotion) {
        nebulaCloudsRef.current.forEach((nebula) => {
          const screenX = safeX + nebula.x * safeScale * 0.35;
          const screenY = safeY + nebula.y * safeScale * 0.35;
          const screenR = nebula.radius * safeScale;
          if (!Number.isFinite(screenX) || !Number.isFinite(screenY) || !Number.isFinite(screenR) || screenR <= 1) {
            return;
          }
          if (
            screenX + screenR < 0 ||
            screenX - screenR > width ||
            screenY + screenR < 0 ||
            screenY - screenR > height
          )
            return;

          const g = ctx.createRadialGradient(screenX, screenY, 0, screenX, screenY, screenR);
          g.addColorStop(0, nebula.color);
          g.addColorStop(1, 'transparent');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(screenX, screenY, screenR, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // 3. Render Multi-Depth Starfield (calm static alpha under reducedMotion)
      const starLimit = isReducedMotion ? Math.min(180, starsRef.current.length) : starsRef.current.length;
      for (let sIdx = 0; sIdx < starLimit; sIdx++) {
        const star = starsRef.current[sIdx];
        const sx = safeX + star.x * safeScale * 0.55;
        const sy = safeY + star.y * safeScale * 0.55;
        const starR = star.size * Math.max(0.55, Math.min(1.6, safeScale * 0.85));
        if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(starR) || starR <= 0) continue;
        if (sx < 0 || sx > width || sy < 0 || sy > height) continue;

        const alpha = isReducedMotion
          ? Math.max(0.14, star.baseAlpha * 0.6)
          : Math.max(0.1, star.baseAlpha + Math.sin(t * star.speed * 60 + star.phase) * 0.28);

        ctx.fillStyle = star.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(sx, sy, starR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;

      // 4. World-Space Coordinate Transform
      ctx.save();
      ctx.translate(safeX, safeY);
      ctx.scale(safeScale, safeScale);

      // 5B. Render Epistemic Metadata Cluster Envelopes (Convex Hulls & Centroid Headers with Smooth Fade)
      const activeClusterEnvelopes = transitionStateRef.current.clusters;
      const activeFocusedClusterId = focusedClusterIdRef.current;
      const activeNodeClusterMap = transitionStateRef.current.nodeClusterMap;
      const activeHullFade = transitionStateRef.current.hullAlpha;
      const shouldDrawHulls =
        showClusterHullsRef.current &&
        activeClusterEnvelopes.length > 0 &&
        activeHullFade > 0.01;

      if (shouldDrawHulls) {
        activeClusterEnvelopes.forEach((cluster) => {
          const isClusterFocused =
            !activeFocusedClusterId || activeFocusedClusterId === cluster.id;
          const baseHullAlpha = activeFocusedClusterId ? (isClusterFocused ? 1.0 : 0.22) : 0.92;
          const hullAlpha = baseHullAlpha * activeHullFade;

          ctx.save();
          ctx.globalAlpha = hullAlpha;

          if (cluster.hull.length >= 3) {
            const pts = cluster.hull;
            ctx.beginPath();
            const last = pts[pts.length - 1];
            const first = pts[0];
            ctx.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
            for (let i = 0; i < pts.length; i++) {
              const curr = pts[i];
              const next = pts[(i + 1) % pts.length];
              ctx.quadraticCurveTo(curr[0], curr[1], (curr[0] + next[0]) / 2, (curr[1] + next[1]) / 2);
            }
            ctx.closePath();
          } else {
            ctx.beginPath();
            ctx.arc(cluster.centroid.x, cluster.centroid.y, Math.max(48, cluster.radius), 0, Math.PI * 2);
          }

          ctx.fillStyle = cluster.fillColor;
          ctx.fill();

          const dashLen = Math.max(2, 6 / safeScale);
          ctx.setLineDash(activeFocusedClusterId === cluster.id ? [] : [dashLen, dashLen * 0.75]);
          ctx.strokeStyle =
            activeFocusedClusterId === cluster.id ? cluster.color : cluster.strokeColor;
          ctx.lineWidth = (activeFocusedClusterId === cluster.id ? 2.0 : 1.2) / safeScale;
          ctx.stroke();
          ctx.setLineDash([]);

          // Floating cluster header above top crown of envelope
          let crownY = cluster.centroid.y - Math.max(48, cluster.radius);
          if (cluster.hull.length >= 3) {
            crownY = cluster.hull.reduce((minY, pt) => (pt[1] < minY ? pt[1] : minY), Infinity);
          }
          const headerY = crownY - 14 / Math.max(0.4, safeScale);
          const headerText = `${cluster.label.toUpperCase()} · ${cluster.count}`;
          const fontPx = Math.max(9.5, Math.min(13, 11 / Math.sqrt(Math.max(0.35, safeScale))));

          ctx.font = `600 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
          const textW = ctx.measureText(headerText).width;
          const padX = 8 / Math.max(0.5, safeScale);
          const padY = 4 / Math.max(0.5, safeScale);
          const boxH = fontPx + padY * 2;

          ctx.fillStyle = 'rgba(11, 14, 20, 0.88)';
          ctx.strokeStyle = cluster.strokeColor;
          ctx.lineWidth = 1 / safeScale;
          ctx.beginPath();
          drawRoundRect(
            ctx,
            cluster.centroid.x - textW / 2 - padX,
            headerY - boxH / 2,
            textW + padX * 2,
            boxH,
            5 / Math.max(0.5, safeScale)
          );
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = cluster.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(headerText, cluster.centroid.x, headerY);

          ctx.restore();
        });
      }

      // 6. 1-Hop Ego-Network Spotlight Calculation
      const activeSelectedNode = selectedNodeRef.current;
      const spotlightActive = Boolean(activeSelectedNode || activeHoverId);
      const activeSpotlightId = activeSelectedNode?.id || activeHoverId;
      const activeSpotlightNode = activeSpotlightId
        ? activeNodes.find((n) => n.id === activeSpotlightId)
        : null;

      const spotlightNeighborIds = new Set<string>();
      if (activeSpotlightId) {
        spotlightNeighborIds.add(activeSpotlightId);
        if (activeSpotlightNode?.connectedNodeIds) {
          activeSpotlightNode.connectedNodeIds.forEach((id) => spotlightNeighborIds.add(id));
        }
      }

      // 7. Render Sweeping Organic Cyan-to-Violet Cubic-Bezier Filaments
      const activeFocusBranchSet = focusBranchIdSetRef.current;
      activeNodes.forEach((node) => {
        if (!node.parent) return;
        const p = node.parent;
        if (!Number.isFinite(node.x) || !Number.isFinite(node.y) || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;

        const isHighlighted = Boolean(
          node.isMatch ||
          (activeSpotlightId &&
            (node.id === activeSpotlightId ||
              p.id === activeSpotlightId ||
              spotlightNeighborIds.has(node.id)))
        );

        const inFocusedBranch =
          !activeFocusBranchSet ||
          (activeFocusBranchSet.has(node.id) && activeFocusBranchSet.has(p.id));

        const inFocusedCluster =
          !activeFocusedClusterId ||
          activeNodeClusterMap.get(node.id) === activeFocusedClusterId ||
          activeNodeClusterMap.get(p.id) === activeFocusedClusterId;

        const isDimmed = !inFocusedBranch || !inFocusedCluster || (spotlightActive && !isHighlighted);

        drawCosmicBezierFilament(ctx, {
          sx: p.x,
          sy: p.y,
          tx: node.x,
          ty: node.y,
          isHighlighted,
          isFocused: Boolean(activeFocusBranchSet && inFocusedBranch),
          isDimmed,
          startColor: '#00f0ff',
          endColor: '#8b5cf6',
          scale: safeScale,
        });
      });
      ctx.globalAlpha = 1.0;

      // 8. Render Bundled Inter-Cluster Meta-Edges & Collect Candidate Edge Badges
      const culler = labelCullerRef.current;
      culler.reset(width, height, 55);
      const pendingEdgeBadges: Array<{
        ctrlX: number;
        ctrlY: number;
        screenCtrlX: number;
        screenCtrlY: number;
        badgeText: string;
        textW: number;
        isHighlighted: boolean;
        relationType: string;
      }> = [];

      // 7B. Render Optional Ghost Structural Holes (Faint Dashed Amber Arcs — Open Questions, Not Claims)
      const activeGhostGaps = ghostGapsRef.current;
      if (activeGhostGaps.length > 0) {
        const livePosMap = new Map(activeNodes.map((n) => [n.id, n]));
        ctx.save();
        const dashGap = Math.max(3, 6 / safeScale);
        ctx.setLineDash([dashGap, dashGap * 1.4]);
        ctx.strokeStyle = 'rgba(230, 159, 0, 0.52)';
        ctx.lineWidth = 1.6 / safeScale;
        activeGhostGaps.forEach((gap) => {
          const fromNode = livePosMap.get(gap.anchorAId);
          const toNode = livePosMap.get(gap.anchorBId);
          const fx = fromNode && Number.isFinite(fromNode.x) ? fromNode.x : gap.fromX;
          const fy = fromNode && Number.isFinite(fromNode.y) ? fromNode.y : gap.fromY;
          const tx = toNode && Number.isFinite(toNode.x) ? toNode.x : gap.toX;
          const ty = toNode && Number.isFinite(toNode.y) ? toNode.y : gap.toY;
          const midX = (fx + tx) / 2;
          const midY = (fy + ty) / 2;
          const dist = Math.hypot(tx - fx, ty - fy) || 1;
          const ctrlX = midX + ((ty - fy) / dist) * 70;
          const ctrlY = midY - ((tx - fx) / dist) * 70;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.quadraticCurveTo(ctrlX, ctrlY, tx, ty);
          ctx.stroke();
        });
        ctx.setLineDash([]);
        ctx.restore();
      }

      activeEdges.forEach((edge) => {
        if (
          !Number.isFinite(edge.sourceX) ||
          !Number.isFinite(edge.sourceY) ||
          !Number.isFinite(edge.targetX) ||
          !Number.isFinite(edge.targetY)
        )
          return;

        const kgEdgeMeta = kgEdgeByIdRef.current.get(edge.id);
        const isLayerB = edge.relationType === 'CO_OCCURRENCE' || kgDiscourseByIdRef.current.has(edge.id);
        const isEdgeSelected =
          selectedKgEdgeRef.current?.id === edge.id ||
          selectedDiscourseEdgeRef.current?.id === edge.id;

        const isHighlighted = Boolean(
          isEdgeSelected ||
            edge.isHighlighted ||
            (activeSpotlightId &&
              (edge.source === activeSpotlightId ||
                edge.target === activeSpotlightId ||
                (spotlightNeighborIds.has(edge.source) && spotlightNeighborIds.has(edge.target))))
        );

        const edgeAlpha = isEdgeSelected
          ? 1.0
          : spotlightActive
          ? isHighlighted
            ? 0.96
            : 0.1
          : isLayerB
          ? 0.24
          : 0.44;
        ctx.globalAlpha = edgeAlpha;

        // Quadratic Bézier curve with wider orthogonal arc for Layer B so it never overlaps Layer A
        const midX = (edge.sourceX + edge.targetX) / 2;
        const midY = (edge.sourceY + edge.targetY) / 2;
        const dist = Math.hypot(edge.targetX - edge.sourceX, edge.targetY - edge.sourceY) || 1;
        const curveAmp = isLayerB ? 62 : 32;
        const nx = -((edge.targetY - edge.sourceY) / dist) * curveAmp;
        const ny = ((edge.targetX - edge.sourceX) / dist) * curveAmp;
        const ctrlX = midX + nx;
        const ctrlY = midY + ny;

        const baseWidth = edge.isMetaEdge
          ? Math.min(6, 1.4 + Math.log2(edge.bundleCount + 1))
          : isLayerB
          ? 1.15
          : 1.45;
        const strokeW = (isEdgeSelected ? baseWidth * 2.4 : isHighlighted ? baseWidth * 1.6 : baseWidth) / safeScale;

        const status = kgEdgeMeta?.status;

        if (isLayerB) {
          // Layer B Co-occurrence: translucent curved violet arc (never mistaken for Layer A assertion)
          ctx.setLineDash([]);
          ctx.strokeStyle = isEdgeSelected ? '#e879f9' : 'rgba(192, 132, 252, 0.55)';
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(edge.sourceX, edge.sourceY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, edge.targetX, edge.targetY);
          ctx.stroke();
        } else if (status === 'disputed' || edge.relationType === 'CONTRADICTS' || edge.relationType === 'contradicts') {
          // Disputed / Contradicts: double parallel stroke (non-hue-only visual distinction)
          const pxOff = (-(edge.targetY - edge.sourceY) / dist) * (2.2 / safeScale);
          const pyOff = ((edge.targetX - edge.sourceX) / dist) * (2.2 / safeScale);
          ctx.setLineDash([]);
          ctx.strokeStyle = isHighlighted ? 'rgba(244, 63, 94, 0.98)' : 'rgba(244, 63, 94, 0.72)';
          ctx.lineWidth = Math.max(0.8, strokeW * 0.75);
          ctx.beginPath();
          ctx.moveTo(edge.sourceX + pxOff, edge.sourceY + pyOff);
          ctx.quadraticCurveTo(ctrlX + pxOff, ctrlY + pyOff, edge.targetX + pxOff, edge.targetY + pyOff);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(edge.sourceX - pxOff, edge.sourceY - pyOff);
          ctx.quadraticCurveTo(ctrlX - pxOff, ctrlY - pyOff, edge.targetX - pxOff, edge.targetY - pyOff);
          ctx.stroke();
        } else if (status === 'editorial') {
          // Editorial comparative edge: dotted stroke + warm amber Okabe-Ito hue
          const dot = Math.max(1.5, 2.2 / safeScale);
          ctx.setLineDash([dot, dot * 2.2]);
          ctx.strokeStyle = isHighlighted ? 'rgba(230, 159, 0, 0.98)' : 'rgba(230, 159, 0, 0.68)';
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(edge.sourceX, edge.sourceY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, edge.targetX, edge.targetY);
          ctx.stroke();
        } else if (status === 'inferential') {
          // Inferential edge: medium dashed stroke + sky blue hue
          const dash = Math.max(3, 7 / safeScale);
          ctx.setLineDash([dash, dash * 0.6]);
          ctx.strokeStyle = isHighlighted ? 'rgba(86, 180, 233, 0.98)' : 'rgba(86, 180, 233, 0.65)';
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(edge.sourceX, edge.sourceY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, edge.targetX, edge.targetY);
          ctx.stroke();
        } else {
          // Textual (span-verified) edge: solid stroke + emerald/teal
          ctx.setLineDash([]);
          ctx.strokeStyle =
            edge.edgeCategory === 'philosophical' || status === 'textual'
              ? isHighlighted
                ? 'rgba(0, 158, 115, 0.98)'
                : 'rgba(0, 158, 115, 0.52)'
              : isHighlighted
              ? 'rgba(0, 240, 255, 0.9)'
              : 'rgba(56, 189, 248, 0.4)';
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(edge.sourceX, edge.sourceY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, edge.targetX, edge.targetY);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Collect edge badge for post-node-label collision culling so node titles keep label budget priority
        const shouldShowEdgeLabel =
          isEdgeSelected || (lodTier >= 3 && !isLayerB) || (isHighlighted && !isLayerB) || (edge.isMetaEdge && lodTier >= 1);

        if (shouldShowEdgeLabel && lodTier >= 1) {
          const badgeText = isLayerB
            ? 'Co-occurrence'
            : edge.isMetaEdge && lodTier < 3
            ? `${edge.bundleCount} links`
            : edge.relationType || `${edge.bundleCount} links`;

          const screenCtrlX = safeX + ctrlX * safeScale;
          const screenCtrlY = safeY + ctrlY * safeScale;

          if (culler.isInFrustum(screenCtrlX, screenCtrlY)) {
            pendingEdgeBadges.push({
              ctrlX,
              ctrlY,
              screenCtrlX,
              screenCtrlY,
              badgeText,
              textW: badgeText.length * 6.2 + 10,
              isHighlighted,
              relationType: edge.relationType
            });
          }
        }
      });
      ctx.globalAlpha = 1.0;

      // 9. Semantic Zoom Label Allocation & Collision Avoidance Grid
      const candidates: Array<{
        node: PositionedVisualNode;
        screenX: number;
        screenY: number;
        screenR: number;
        displayLabel: string;
      }> = [];

      activeNodes.forEach((node) => {
        if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) return;
        const sx = safeX + node.x * safeScale;
        const sy = safeY + node.y * safeScale;
        const sr = (node.radius || 12) * safeScale;

        // Frustum Culling
        if (!culler.isInFrustum(sx, sy)) {
          node.canRenderLabel = false;
          return;
        }

        // Tier-Based Progressive Label Disclosure
        let shouldRenderLabel = false;
        let maxChars = 26;

        if (lodTier === 0) {
          shouldRenderLabel = Boolean(
            node.isMatch ||
            node.id === activeSpotlightId ||
            (node.level !== undefined && node.level <= 1) ||
            node.isClusterHub ||
            node.isFolded ||
            node.nodeKind === 'document-hub'
          );
          maxChars = 20;
        } else if (lodTier === 1) {
          shouldRenderLabel = Boolean(
            node.isMatch ||
            node.id === activeSpotlightId ||
            (node.level !== undefined && node.level <= 2) ||
            node.isClusterHub ||
            (node.degree || 0) >= 3
          );
          maxChars = 28;
        } else if (lodTier === 2) {
          shouldRenderLabel = true;
          maxChars = 34;
        } else {
          shouldRenderLabel = true;
          maxChars = 54;
        }

        const displayLabel = formatCanvasDisplayLabel(node.title, node.nodeKind, maxChars);
        node.canvasLabel = displayLabel;

        if (shouldRenderLabel) {
          candidates.push({
            node,
            screenX: sx,
            screenY: sy,
            screenR: sr,
            displayLabel
          });
        } else {
          node.canRenderLabel = false;
        }
      });

      // Sort candidate labels descending by priority score
      candidates.sort((a, b) => (b.node.priorityScore || 0) - (a.node.priorityScore || 0));

      // Register orbs of high-priority nodes to prevent labels from writing over neighbor circles
      candidates.slice(0, 20).forEach((c) => {
        culler.registerNodeOrb(c.screenX, c.screenY, c.screenR);
      });

      // AABB Collision Insertion Test (enforcing max 55 labels per frame)
      candidates.forEach((c) => {
        const fontSizePx = Math.max(
          10,
          Math.min(
            14,
            (c.node.level !== undefined && c.node.level <= 1 ? 13 : 11) *
              Math.min(1.2, Math.max(0.85, safeScale))
          )
        );
        const labelWidthPx = c.displayLabel.length * fontSizePx * 0.58 + 14;
        const labelHeightPx = fontSizePx + 8;

        const accepted = culler.testAndInsert({
          x1: c.screenX + c.screenR + 6,
          y1: c.screenY - labelHeightPx / 2,
          x2: c.screenX + c.screenR + 6 + labelWidthPx,
          y2: c.screenY + labelHeightPx / 2,
          priority: c.node.priorityScore || 0
        });

        c.node.canRenderLabel = accepted;
      });

      // Render non-colliding edge badges after priority node labels claim screen space
      pendingEdgeBadges.sort((a, b) => Number(b.isHighlighted) - Number(a.isHighlighted));
      pendingEdgeBadges.forEach((badge) => {
        const padX = 6;
        const padY = 3;
        const halfScreenW = ((badge.textW + padX * 2) * safeScale) / 2;
        const halfScreenH = ((14 + padY * 2) * safeScale) / 2;
        const edgeRect: ScreenRect = {
          x1: badge.screenCtrlX - halfScreenW,
          y1: badge.screenCtrlY - halfScreenH,
          x2: badge.screenCtrlX + halfScreenW,
          y2: badge.screenCtrlY + halfScreenH,
          priority: badge.isHighlighted ? 9000 : 400
        };
        if (!culler.testAndInsert(edgeRect)) return;

        ctx.save();
        ctx.font = '10px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

        ctx.fillStyle = badge.isHighlighted ? 'rgba(15, 23, 42, 0.95)' : 'rgba(2, 6, 23, 0.85)';
        ctx.strokeStyle = badge.isHighlighted
          ? 'rgba(56, 189, 248, 0.85)'
          : badge.relationType === 'contradicts'
          ? 'rgba(244, 63, 94, 0.6)'
          : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1 / safeScale;

        ctx.beginPath();
        drawRoundRect(
          ctx,
          badge.ctrlX - badge.textW / 2 - padX,
          badge.ctrlY - 7 - padY,
          badge.textW + padX * 2,
          14 + padY * 2,
          4
        );
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = badge.isHighlighted
          ? '#38bdf8'
          : badge.relationType === 'contradicts'
          ? '#fda4af'
          : '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge.badgeText, badge.ctrlX, badge.ctrlY);
        ctx.restore();
      });

      // 10. Render Luminous Glowing Orbs via Memoized Offscreen Sprite Cache (60 FPS @ 1,500–2,500+ nodes)
      const orbCache = orbCacheRef.current;
      activeNodes.forEach((node) => {
        if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) return;
        const sx = safeX + node.x * safeScale;
        const sy = safeY + node.y * safeScale;
        const radius = Math.max(3, node.radius || 10);
        const haloMargin = radius * 4.8 * safeScale + 32;
        if (sx + haloMargin < 0 || sx - haloMargin > width || sy + haloMargin < 0 || sy - haloMargin > height) {
          return;
        }

        const isSelected = Boolean(activeSelectedNode && activeSelectedNode.id === node.id);
        const isHovered = activeHoverId === node.id;
        const isMatch = Boolean(node.isMatch);
        const isHub = Boolean(node.isClusterHub || (node.level !== undefined && node.level <= 1));

        const inFocusedBranch = !activeFocusBranchSet || activeFocusBranchSet.has(node.id);
        const isInFocusedCluster =
          !activeFocusedClusterId || activeNodeClusterMap.get(node.id) === activeFocusedClusterId;
        const isSpotlightNode =
          (!spotlightActive || node.id === activeSpotlightId || spotlightNeighborIds.has(node.id)) &&
          isInFocusedCluster &&
          inFocusedBranch;

        let orbState: OrbVisualState = 'normal';
        if (!isSpotlightNode) orbState = 'dimmed';
        else if (isSelected) orbState = 'selected';
        else if (activeFocusBranchSet && activeFocusBranchSet.has(node.id) && node.id === activeSpotlightId) orbState = 'focused';
        else if (isHovered) orbState = 'hover';
        else if (isMatch) orbState = 'match';
        else if (node.isFolded) orbState = 'collapsed';

        const coreColor = node.color || (isHub ? '#00f0ff' : '#a78bfa');
        const haloColor = isHub ? '#00f0ff' : (node.level !== undefined && node.level >= 2 ? '#8b5cf6' : '#00f0ff');

        ctx.globalAlpha = isSpotlightNode ? 1.0 : 0.16;

        orbCache.drawOrb(ctx, node.x, node.y, {
          radius,
          coreColor,
          haloColor,
          isHub,
          state: orbState,
          reducedMotion: isReducedMotion,
        });

        // Collapsed Descendant Count Badge (e.g., "(14)")
        const collapsedHidden = node.isFolded ? (node.hiddenCount || node.childCount || 0) : 0;
        if (collapsedHidden > 0) {
          ctx.save();
          const badgeText = `+${collapsedHidden}`;
          ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          const bw = ctx.measureText(badgeText).width;
          const bx = node.x;
          const by = node.y + radius + 11;

          ctx.fillStyle = 'rgba(10, 16, 25, 0.92)';
          ctx.strokeStyle = 'rgba(0, 240, 255, 0.72)';
          ctx.lineWidth = 1 / safeScale;

          ctx.beginPath();
          drawRoundRect(ctx, bx - bw / 2 - 5, by - 7, bw + 10, 14, 4);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#67e8f9';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeText, bx, by);
          ctx.restore();
        }

        // Collision-Culled Node Typography (with inline "(N)" count when collapsed)
        if (node.canRenderLabel && node.canvasLabel) {
          const displayText =
            collapsedHidden > 0 ? `${node.canvasLabel} (${collapsedHidden})` : node.canvasLabel;
          const fontSize = Math.max(10, node.level !== undefined && node.level <= 1 ? 13 : 11);
          ctx.font = `${node.level !== undefined && node.level <= 1 ? '600' : '400'} ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
          ctx.fillStyle = isSelected
            ? '#ffffff'
            : isHovered
            ? '#67e8f9'
            : isMatch
            ? '#38f8ff'
            : '#e2f1ff';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.shadowColor = 'rgba(2, 6, 15, 0.96)';
          ctx.shadowBlur = 7;
          ctx.fillText(displayText, node.x + radius + 9, node.y);
          ctx.shadowBlur = 0;

          if (lodTier >= 3 && node.confidenceStatus) {
            ctx.font = '8px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle =
              node.confidenceStatus === 'source-explicit'
                ? '#34d399'
                : node.confidenceStatus === 'strongly-supported-inference'
                ? '#38bdf8'
                : '#fbbf24';
            ctx.fillText(node.confidenceStatus, node.x + radius + 9, node.y + 13);
          }
        }
      });

      ctx.restore();
      ctx.restore();

      animFrameIdRef.current = requestAnimationFrame(render);
    };

    animFrameIdRef.current = requestAnimationFrame(render);

    return () => {
      running = false;
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      if (animFrameIdRef.current !== null) cancelAnimationFrame(animFrameIdRef.current);
    };
  }, []);


  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full min-h-screen overflow-hidden select-none font-sans bg-black ${
        isFullscreen ? 'fixed inset-0 z-50' : 'w-full h-full'
      }`}
      style={{
        display: isMobile ? 'block' : 'grid',
        gridTemplateColumns: isMobile ? undefined : 'var(--sidebar-width, 320px) 1fr',
        transition: 'grid-template-columns 250ms cubic-bezier(0.4, 0, 0.2, 1)',
        ['--sidebar-width' as any]: sidebarOpen ? '320px' : '0px'
      }}
    >
      {/* Mobile Backdrop Overlay */}
      {isMobile && sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-sm transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* 1. Collapsible Glassmorphic Left Sidebar */}
      <aside
        className={`
          ${
            isMobile
              ? `fixed inset-y-0 left-0 z-40 w-[320px] max-w-[85vw] shadow-2xl transition-transform duration-250 ease-in-out ${
                  sidebarOpen ? 'translate-x-0' : '-translate-x-full'
                }`
              : `relative z-20 h-full overflow-hidden transition-all duration-250 ease-in-out ${
                  sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                }`
          }
          flex flex-col bg-[#0B0E14]/90 backdrop-blur-md border-r border-white/10 text-slate-100
        `}
        style={!isMobile ? { width: 'var(--sidebar-width, 320px)' } : undefined}
      >
        <div className="w-[320px] min-w-[320px] h-full flex flex-col overflow-hidden">
          {/* Sidebar Header & Brand Telemetry */}
          <div className="p-4 border-b border-white/10 bg-[#121824]/90 flex flex-col gap-1.5 flex-shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-cyan-950/80 border border-cyan-500/50 flex items-center justify-center shadow-[0_0_12px_rgba(0,240,255,0.3)]">
                  <Sparkles className="w-4 h-4 text-cyan-400 animate-pulse" />
                </div>
                <div>
                  <h1 className="text-sm font-bold tracking-wide text-white drop-shadow-[0_0_8px_rgba(0,240,255,0.5)]">
                    JOURNAL314 Ω
                  </h1>
                  <p className="text-[10px] text-cyan-400/80 font-mono tracking-wider">
                    Nihiltheistic Hypermap
                  </p>
                </div>
              </div>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-medium bg-cyan-950/60 border border-cyan-800/60 text-cyan-300">
                v2.6 Ω
              </span>
            </div>
          </div>

          {/* Sticky Search & Filtering Section */}
          <div className="p-3 border-b border-white/10 bg-[#0B0E14]/80 backdrop-blur-sm flex-shrink-0">
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 text-cyan-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search concepts, authors..."
                className="w-full rounded-xl pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 border border-white/10 transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-cyan-400 bg-[#121824]/90 hover:border-white/20"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {searchQuery && (
              <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono px-1">
                <span className="text-rose-400">{searchMatchCount} matching entities</span>
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-slate-400 hover:text-slate-200 underline"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Scrollable Workspace Controls */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-5 custom-scrollbar">
            {/* Section 1: Navigation & Telemetry */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  Telemetry & LoD
                </span>
                <span
                  className="px-1.5 py-0.5 rounded text-[9px] font-mono font-medium bg-[#121824] border border-white/10 text-cyan-300"
                  title={LOD_TIER_LABELS[currentLoDTier].description}
                >
                  {LOD_TIER_LABELS[currentLoDTier].name}
                </span>
              </div>

              {/* Corpus Mode Switch: Live SQLite Corpus · Live Markdown · Demo (50) */}
              <div
                role="tablist"
                aria-label="Corpus source mode"
                className="grid grid-cols-3 gap-1 bg-[#0d1522]/90 p-1 rounded-xl border border-cyan-500/20 text-[11px] font-mono"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={corpusSourceMode === 'sqlite'}
                  onClick={() => {
                    setCorpusSourceMode('sqlite');
                    setFocusBranchNodeId(null);
                    if (clusterDimension === 'originType') setClusterDimension('part');
                  }}
                  className={`py-1.5 px-1.5 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                    corpusSourceMode === 'sqlite'
                      ? 'bg-cyan-950/80 text-cyan-200 border border-cyan-400/60 font-semibold'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  SQLite
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={corpusSourceMode === 'markdown'}
                  onClick={() => {
                    setCorpusSourceMode('markdown');
                    setEvidencePanelOpen(false);
                    setIsLiveMarkdownOpen(true);
                    setFocusBranchNodeId(null);
                    setClusterDimension('thematicGroup');
                  }}
                  className={`py-1.5 px-1.5 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                    corpusSourceMode === 'markdown'
                      ? 'bg-cyan-950/80 text-cyan-200 border border-cyan-400/60 font-semibold'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  Markdown
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={corpusSourceMode === 'demo'}
                  onClick={() => {
                    setCorpusSourceMode('demo');
                    setEvidencePanelOpen(false);
                    setFocusBranchNodeId(null);
                    setClusterDimension('originType');
                  }}
                  className={`py-1.5 px-1.5 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                    corpusSourceMode === 'demo'
                      ? 'bg-slate-800/90 text-cyan-200 border border-cyan-500/45 font-semibold'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  Demo (50)
                </button>
              </div>

              {/* Node Counters Card (Tabular Live Denominators) */}
              <div className="bg-[#0d1522]/85 rounded-xl p-2.5 border border-cyan-500/20 space-y-1.5 font-mono tabular-nums text-xs">
                {corpusSourceMode === 'sqlite' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Visible on Canvas:</span>
                      <span className="text-cyan-300 font-semibold">
                        {kgLoading && !kgPayload
                          ? 'Loading…'
                          : `${layoutTree.length.toLocaleString()} / ${(kgPayload?.counts.total_nodes_in_store ?? layoutTree.length).toLocaleString()}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Layer A / Quotes:</span>
                      <span className="text-slate-200">
                        {(kgPayload?.counts.returned_layer_a_edges ?? 0).toLocaleString()} ·{' '}
                        {(kgPayload?.counts.verified_quotes ?? 0).toLocaleString()} qte
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-700/50 text-emerald-300">
                      <span>53 Voices · Merged:</span>
                      <span>
                        {kgPayload?.counts.voices_count ?? 0} ·{' '}
                        {(kgPayload?.counts.duplicate_occurrences_merged ?? 0).toLocaleString()} dup
                      </span>
                    </div>
                    {kgError && (
                      <div className="text-[11px] text-rose-400 pt-1.5 border-t border-slate-700/50 flex items-center justify-between gap-2">
                        <span className="truncate" title={kgError}>{kgError}</span>
                        <button
                          type="button"
                          onClick={() => setKgReloadTick((t) => t + 1)}
                          className="px-2 py-0.5 rounded bg-rose-950/80 border border-rose-500/50 text-rose-200 hover:bg-rose-900 cursor-pointer shrink-0"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </>
                ) : corpusSourceMode === 'markdown' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Live Tree Visible:</span>
                      <span className="text-cyan-300 font-semibold">
                        {layoutTree.length} / {liveTreeDoc.totalNodes}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Max Depth / Orphans:</span>
                      <span className="text-slate-200">
                        D{liveTreeDoc.maxDepth} · {liveTreeDoc.orphans.length} isolated
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Visible on Canvas:</span>
                      <span className="text-cyan-300 font-semibold">{layoutTree.length} nodes</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Demo Fixture:</span>
                      <span className="text-sky-300">
                        {ingestedGraph.nodes.length > 0
                          ? `${50 + ingestedGraph.nodes.length} nodes`
                          : '50 baseline (Demo)'}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Layer & Structural Reading Toggles (SQLite Mode) */}
              {corpusSourceMode === 'sqlite' && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1 text-[10px] font-mono">
                    <button
                      type="button"
                      aria-pressed={includeWikiVault}
                      onClick={() => setIncludeWikiVault((v) => !v)}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer text-left truncate ${
                        includeWikiVault
                          ? 'bg-cyan-950/70 border-cyan-600/60 text-cyan-200 font-semibold'
                          : 'bg-[#121824]/80 border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                      title="Toggle Wiki Vault Export layer (lines 8710–23566)"
                    >
                      Wiki Vault: {includeWikiVault ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      aria-pressed={includeLayerB}
                      onClick={() => setIncludeLayerB((v) => !v)}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer text-left truncate ${
                        includeLayerB
                          ? 'bg-cyan-950/70 border-cyan-400/60 text-cyan-200 font-semibold'
                          : 'bg-[#0d1522]/80 border-slate-700/60 text-slate-400 hover:text-slate-200'
                      }`}
                      title="Toggle Layer B moving-window co-occurrence (not assertion)"
                    >
                      Layer B: {includeLayerB ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      aria-pressed={showGhostGaps}
                      onClick={() => setShowGhostGaps((v) => !v)}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer text-left truncate ${
                        showGhostGaps
                          ? 'bg-amber-950/70 border-amber-500/60 text-amber-200 font-semibold'
                          : 'bg-[#121824]/80 border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                      title="Show dashed ghost arcs for candidate Structural Holes (questions, not claims)"
                    >
                      Ghost Gaps: {showGhostGaps ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      aria-pressed={showIsolatedNodes}
                      onClick={() => setShowIsolatedNodes((v) => !v)}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer text-left truncate ${
                        !showIsolatedNodes
                          ? 'bg-slate-800 border-slate-500 text-white font-semibold'
                          : 'bg-[#121824]/80 border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                      title="Show or hide isolated degree-0 nodes"
                    >
                      Isolated: {showIsolatedNodes ? 'Show' : 'Hide'}
                    </button>
                  </div>

                  {/* Quick Open Evidence / Insights / Audit Panel */}
                  <div className="grid grid-cols-3 gap-1 text-[10px] font-mono">
                    <button
                      type="button"
                      onClick={() => {
                        setEvidencePanelTab('inspect');
                        setEvidencePanelOpen(true);
                      }}
                      className="py-1.5 px-1.5 rounded-lg border border-white/10 bg-[#121824]/90 hover:border-cyan-500/50 text-slate-200 transition cursor-pointer whitespace-nowrap"
                    >
                      Evidence
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEvidencePanelTab('insights');
                        setEvidencePanelOpen(true);
                      }}
                      className="py-1.5 px-1.5 rounded-lg border border-white/10 bg-[#121824]/90 hover:border-cyan-500/50 text-cyan-200 transition cursor-pointer whitespace-nowrap"
                    >
                      Insights
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEvidencePanelTab('audit');
                        setEvidencePanelOpen(true);
                      }}
                      className="py-1.5 px-1.5 rounded-lg border border-white/10 bg-[#121824]/90 hover:border-emerald-500/50 text-emerald-200 transition cursor-pointer whitespace-nowrap"
                    >
                      Audit
                    </button>
                  </div>
                </div>
              )}

              {/* Density Mode Segmented Selector */}
              <div className="space-y-1">
                <label className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Sliders className="w-3 h-3 text-cyan-400" /> Density Mode
                </label>
                <div className="grid grid-cols-3 gap-1 bg-[#121824]/90 p-1 rounded-xl border border-white/10 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setDensityMode('smart')}
                    className={`py-1.5 px-1 rounded transition text-center ${
                      densityMode === 'smart'
                        ? 'bg-cyan-950 text-cyan-300 border border-cyan-700/60 font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Auto Progressive Disclosure with Semantic Zoom"
                  >
                    Smart LoD
                  </button>
                  <button
                    type="button"
                    onClick={() => setDensityMode('architecture')}
                    className={`py-1.5 px-1 rounded transition text-center ${
                      densityMode === 'architecture'
                        ? 'bg-cyan-950/80 text-cyan-200 border border-cyan-400/55 font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Baseline + Document Hubs + Sections + Concepts"
                  >
                    Arch
                  </button>
                  <button
                    type="button"
                    onClick={() => setDensityMode('full')}
                    className={`py-1.5 px-1 rounded transition text-center ${
                      densityMode === 'full'
                        ? 'bg-indigo-950 text-indigo-300 border border-indigo-700/60 font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Phyllotaxis Spiral Packing (Full Horizon)"
                  >
                    Full
                  </button>
                </div>
              </div>

              {/* Unified Collapsible Layout & Clustering Configuration Panel */}
              <div
                className="space-y-2.5 pt-2.5 border-t border-white/10"
                data-testid="layout-configuration-panel"
              >
                {/* Collapsible Section Header */}
                <button
                  type="button"
                  onClick={() => setLayoutPanelExpanded((prev) => !prev)}
                  aria-expanded={layoutPanelExpanded}
                  className="w-full flex items-center justify-between text-left group cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded"
                >
                  <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-300 group-hover:text-white flex items-center gap-1.5 transition">
                    <Network className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>Layout Configuration</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400 tabular-nums">
                    {layoutMode === 'clustered' && clusterLegendItems.length > 0 && (
                      <span className="text-cyan-300">{clusterLegendItems.length} groups</span>
                    )}
                    <ChevronRight
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                        layoutPanelExpanded ? 'rotate-90' : ''
                      }`}
                    />
                  </span>
                </button>

                {layoutPanelExpanded && (
                  <div className="space-y-3">
                    {/* 1. Single-Source-of-Truth Layout Mode Segmented Switch */}
                    <div
                      role="tablist"
                      aria-label="Graph layout mode"
                      className="grid grid-cols-2 gap-1 bg-[#121824]/90 p-1 rounded-xl border border-white/10 text-[10px] font-mono"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={layoutMode === 'standard'}
                        onClick={() => setLayoutMode('standard')}
                        className={`py-1.5 px-2 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                          layoutMode === 'standard'
                            ? 'bg-slate-800 text-white border border-slate-600/80 font-semibold shadow-sm'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                        title="Standard canonical force-directed topology layout"
                      >
                        Standard Layout
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={layoutMode === 'clustered'}
                        onClick={() => setLayoutMode('clustered')}
                        className={`py-1.5 px-2 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                          layoutMode === 'clustered'
                            ? 'bg-cyan-950/90 text-cyan-200 border border-cyan-600/70 font-semibold shadow-sm'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                        title="Group nodes by epistemic metadata using smooth force-directed clustering"
                      >
                        Metadata Clustering
                      </button>
                    </div>

                    {/* 2. Grouping Dimension Selector (Visible in Clustered Mode) */}
                    {layoutMode === 'clustered' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                          <span>Grouping Dimension</span>
                          <span className="text-slate-500">
                            {ALL_CLUSTER_DIMENSIONS.find((d) => d.id === clusterDimension)?.shortLabel}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 bg-[#121824]/90 p-1 rounded-xl border border-white/10 text-[10px] font-mono">
                          {(corpusSourceMode === 'sqlite'
                            ? ALL_CLUSTER_DIMENSIONS
                            : ACTIVE_CLUSTER_DIMENSIONS
                          ).map((opt) => {
                            const isActive = clusterDimension === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setClusterDimension(opt.id);
                                  setFocusedClusterId(null);
                                }}
                                className={`py-1 px-1 rounded-md transition text-center whitespace-nowrap truncate cursor-pointer ${
                                  isActive
                                    ? 'bg-cyan-950 text-cyan-300 border border-cyan-700/70 font-semibold'
                                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                                }`}
                                title={opt.description}
                              >
                                {opt.shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 3. Physics & Display Controls */}
                    <div className="bg-[#121824]/70 rounded-xl p-2.5 border border-white/10 space-y-2.5">
                      {layoutMode === 'clustered' && (
                        <>
                          {/* Cluster Gravity Slider (15% - 95%, default 55%) */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-mono">
                              <span className="text-slate-400">Cluster Gravity</span>
                              <span className="text-cyan-300 tabular-nums">
                                {Math.round(clusterGravity * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={15}
                              max={95}
                              step={5}
                              value={Math.round(clusterGravity * 100)}
                              onChange={(e) => setClusterGravity(Number(e.target.value) / 100)}
                              aria-label="Cluster gravity strength"
                              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                            />
                          </div>

                          {/* Node Spacing Slider (4px - 24px, default 10px) */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-mono">
                              <span className="text-slate-400">Node Spacing</span>
                              <span className="text-cyan-300 tabular-nums">{nodeSpacing}px</span>
                            </div>
                            <input
                              type="range"
                              min={4}
                              max={24}
                              step={1}
                              value={nodeSpacing}
                              onChange={(e) => setNodeSpacing(Number(e.target.value))}
                              aria-label="Cluster node collision spacing"
                              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                            />
                          </div>
                        </>
                      )}

                      {/* Motion & Hull Visibility Toggles */}
                      <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                        <button
                          type="button"
                          onClick={() => setSmoothTransitions((prev) => !prev)}
                          aria-pressed={smoothTransitions}
                          className={`py-1 px-2 rounded-lg border transition cursor-pointer whitespace-nowrap text-center ${
                            smoothTransitions
                              ? 'bg-cyan-950/60 border-cyan-700/60 text-cyan-300'
                              : 'bg-slate-900 border-slate-700/70 text-slate-400 hover:text-slate-200'
                          }`}
                          title="Animate layout changes smoothly via D3 force transitions (honors prefers-reduced-motion)"
                        >
                          Smooth: {smoothTransitions ? 'On' : 'Off'}
                        </button>

                        {layoutMode === 'clustered' ? (
                          <button
                            type="button"
                            onClick={() => setShowClusterHulls((prev) => !prev)}
                            aria-pressed={showClusterHulls}
                            className={`py-1 px-2 rounded-lg border transition cursor-pointer whitespace-nowrap text-center ${
                              showClusterHulls
                                ? 'bg-cyan-950/60 border-cyan-700/60 text-cyan-300'
                                : 'bg-slate-900 border-slate-700/70 text-slate-400 hover:text-slate-200'
                            }`}
                            title="Show or hide translucent convex cluster hulls"
                          >
                            Hulls: {showClusterHulls ? 'On' : 'Off'}
                          </button>
                        ) : (
                          <div className="py-1 px-2 text-right text-slate-500 whitespace-nowrap truncate">
                            Canonical Space
                          </div>
                        )}
                      </div>

                      {/* 4. Clickable Category Legend (Focus & Pan to Centroid) */}
                      {layoutMode === 'clustered' && clusterLegendItems.length > 0 && (
                        <div className="pt-2 border-t border-white/10 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                            <span>Detected Categories</span>
                            {focusedClusterId ? (
                              <button
                                type="button"
                                onClick={() => setFocusedClusterId(null)}
                                className="text-cyan-300 hover:text-cyan-200 underline cursor-pointer whitespace-nowrap"
                              >
                                Show all
                              </button>
                            ) : (
                              <span className="text-slate-500">Click to focus</span>
                            )}
                          </div>

                          <div className="max-h-36 overflow-y-auto pr-0.5 space-y-1">
                            {clusterLegendItems.map((cluster) => {
                              const isFocused = focusedClusterId === cluster.id;
                              return (
                                <button
                                  key={cluster.id}
                                  type="button"
                                  onClick={() => {
                                    if (isFocused) {
                                      setFocusedClusterId(null);
                                    } else {
                                      setFocusedClusterId(cluster.id);
                                      const liveMatch = transitionStateRef.current.clusters.find(
                                        (c) => c.id === cluster.id
                                      );
                                      const target = liveMatch?.centroid ?? cluster.centroid;
                                      handlePanToWorld(target.x, target.y);
                                    }
                                  }}
                                  className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg border text-left text-[11px] font-mono transition cursor-pointer ${
                                    isFocused
                                      ? 'bg-slate-800/90 border-cyan-500/60 text-white'
                                      : 'bg-[#0B0E14]/70 border-white/5 hover:border-white/15 text-slate-300 hover:text-white'
                                  }`}
                                  title={`Focus and center on ${cluster.label} (${cluster.count} nodes)`}
                                >
                                  <span className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className="w-2 h-2 rounded-xs shrink-0"
                                      style={{ backgroundColor: cluster.color }}
                                    />
                                    <span className="truncate">{cluster.label}</span>
                                  </span>
                                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                                    {cluster.count}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Action Triggers */}
            <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
              <h2 className="text-[11px] font-semibold tracking-wider uppercase text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                Action Triggers
              </h2>

              <div className="space-y-2">
                {/* Add Concept Entity Button */}
                <button
                  type="button"
                  onClick={() => setIsCreateNodeOpen(true)}
                  className="w-full py-2 px-3 rounded-lg text-xs font-semibold text-indigo-200 border transition-all duration-200 hover:text-white flex items-center justify-between active:scale-[0.98] cursor-pointer group"
                  style={{
                    backgroundColor: 'rgba(49, 46, 129, 0.75)',
                    borderColor: 'rgba(129, 140, 248, 0.8)',
                    boxShadow: '0 0 12px rgba(99, 102, 241, 0.25)'
                  }}
                  title="Add conceptual entity node to topology (N / Alt+N)"
                >
                  <span className="flex items-center gap-2">
                    <PlusCircle className="w-4 h-4 text-indigo-400 group-hover:scale-110 transition-transform" />
                    <span>Add Concept Node</span>
                  </span>
                  <span className="text-[10px] font-mono text-indigo-300/80 uppercase">N</span>
                </button>

                {/* Direct SQLite Markmap File Upload (Zero-JSON Bulk Upload) */}
                <input
                  ref={quickFileInputRef}
                  type="file"
                  accept=".md,.markdown,.txt"
                  multiple
                  onChange={handleQuickMarkmapFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => quickFileInputRef.current?.click()}
                  className="w-full py-2 px-3 rounded-lg text-xs font-semibold text-emerald-200 border border-emerald-500/60 bg-emerald-950/60 hover:bg-emerald-900/70 transition-colors flex items-center justify-between cursor-pointer"
                  title="Upload one or more Markdown or Markmap files directly into SQLite with span verification"
                >
                  <span className="flex items-center gap-2">
                    <Upload className="w-4 h-4 text-emerald-400" />
                    <span>Ingest Markmap (.md)</span>
                  </span>
                  <span className="text-[10px] font-mono text-emerald-300/90">SQLite</span>
                </button>
                {quickUploadStatus && (
                  <p className="text-[10px] font-mono text-emerald-300 px-1">{quickUploadStatus}</p>
                )}

                {/* Legacy Multi-Format Document Ingestion Modal */}
                <button
                  type="button"
                  onClick={() => setIsIngestionOpen(true)}
                  className="w-full py-1.5 px-3 rounded-lg text-xs font-medium text-slate-200 border border-white/10 bg-[#121824]/90 hover:border-emerald-500/50 transition-colors flex items-center justify-between cursor-pointer"
                  title="Open legacy PDF / CSV / JSON document ingestion workbench"
                >
                  <span className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span>Legacy Import Modal</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">PDF/CSV</span>
                </button>

                {/* Google Workspace & Drive Button */}
                <button
                  type="button"
                  onClick={() => setIsWorkspaceOpen(true)}
                  className="w-full py-2 px-3 rounded-lg text-xs font-semibold text-blue-200 border transition-all duration-200 hover:text-white flex items-center justify-between active:scale-[0.98] cursor-pointer group"
                  style={{
                    backgroundColor: 'rgba(30, 58, 138, 0.75)',
                    borderColor: 'rgba(96, 165, 250, 0.8)',
                    boxShadow: '0 0 12px rgba(59, 130, 246, 0.25)'
                  }}
                  title="Google Drive & Google Docs Hub"
                >
                  <span className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-blue-400 group-hover:scale-110 transition-transform" />
                    <span>Drive & Docs Hub</span>
                  </span>
                  {googleUser ? (
                    <span className="flex items-center gap-1 text-[10px] font-mono text-emerald-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                      Synced
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-blue-300/80">Connect</span>
                  )}
                </button>

                {/* Export Topology JSON Trigger */}
                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(true)}
                  className="w-full py-2 px-3 rounded-lg text-xs font-semibold text-cyan-200 border transition-all duration-200 hover:text-white flex items-center justify-between active:scale-[0.98] cursor-pointer group"
                  style={{
                    backgroundColor: 'rgba(8, 51, 68, 0.75)',
                    borderColor: 'rgba(34, 211, 238, 0.8)',
                    boxShadow: '0 0 12px rgba(6, 182, 212, 0.25)'
                  }}
                  title="Export serialized topology from IndexedDB into a JSON file (Ctrl+E)"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform" />
                    <span>Export Topology JSON</span>
                  </span>
                  <span className="text-[10px] font-mono text-cyan-300/80 uppercase">JSON</span>
                </button>
                {/* Architect Workbench Cross-Navigation */}
                {onOpenArchitect && (
                  <button
                    type="button"
                    onClick={onOpenArchitect}
                    className="w-full py-2 px-3 rounded-lg text-xs font-semibold text-amber-200 border transition-all duration-200 hover:text-white flex items-center justify-between active:scale-[0.98] cursor-pointer group"
                    style={{
                      backgroundColor: 'rgba(120, 53, 15, 0.75)',
                      borderColor: 'rgba(251, 191, 36, 0.8)',
                      boxShadow: '0 0 12px rgba(245, 158, 11, 0.25)'
                    }}
                    title="Open the Architect Workbench: corpus, claims, objections, revisions, audit and research console"
                  >
                    <span className="flex items-center gap-2">
                      <Compass className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform" />
                      <span>Architect Workbench</span>
                    </span>
                    <span className="text-[10px] font-mono text-amber-300/80 uppercase">Console</span>
                  </button>
                )}

                {/* Cluster Expansion & Collapse */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleExpandAll}
                    className="py-1.5 px-2.5 rounded-lg text-xs font-medium text-cyan-200 border transition active:scale-95 bg-slate-900/80 border-cyan-800/60 hover:bg-slate-800 flex items-center justify-center gap-1 cursor-pointer"
                    title="Expand all baseline nodes and document clusters"
                  >
                    <ChevronRight className="w-3.5 h-3.5 text-cyan-400 rotate-90" />
                    <span>Expand All</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCollapseAll}
                    className="py-1.5 px-2.5 rounded-lg text-xs font-medium text-purple-200 border transition active:scale-95 bg-slate-900/80 border-purple-800/60 hover:bg-slate-800 flex items-center justify-center gap-1 cursor-pointer"
                    title="Fold document clusters into supernodes"
                  >
                    <ChevronRight className="w-3.5 h-3.5 text-purple-400" />
                    <span>Collapse All</span>
                  </button>
                </div>

                {/* Reset Ingested Graph */}
                {ingestedGraph.nodes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearIngested}
                    className="w-full py-1.5 px-3 rounded-lg text-xs font-medium text-rose-300 border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/60 transition active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer mt-1"
                    title="Clear Ingested Graph"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    <span>Reset Ingested Corpus</span>
                  </button>
                )}
              </div>
            </div>

            {/* Section 3: Epistemic Taxonomy Legend */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <h2 className="text-[11px] font-semibold tracking-wider uppercase text-slate-400 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-purple-400" />
                Epistemic Legend
              </h2>
              <div className="bg-[#121824]/70 rounded-xl p-2.5 border border-white/10 space-y-1.5 text-[11px] font-mono">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
                  <span className="text-slate-300">Baseline Ontology</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                  <span className="text-slate-300">Document Supernodes</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 shadow-[0_0_6px_#818cf8]" />
                  <span className="text-slate-300">Section & Concept Hubs</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400 shadow-[0_0_6px_#f43f5e]" />
                  <span className="text-slate-300">Dialectical Tensions</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
                  <span className="text-slate-300">Unresolved References</span>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar Footer Controls */}
          <div className="p-3 border-t border-white/10 bg-[#121824]/90 flex items-center justify-between text-xs font-mono text-slate-400 flex-shrink-0">
            <span className="text-cyan-400/90">Zoom: {Math.round(viewport.scale * 100)}%</span>
            <button
              type="button"
              onClick={handleResetView}
              className="px-2 py-1 rounded-lg bg-[#0B0E14] hover:bg-slate-800 border border-white/10 text-cyan-300 hover:text-white transition flex items-center gap-1 active:scale-95 cursor-pointer"
              title="Reset Viewport Center"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Center</span>
            </button>
          </div>
        </div>
      </aside>

      {/* 2. Sleek Boundary Toggle Button */}
      <button
        type="button"
        onClick={() => setSidebarOpen((prev) => !prev)}
        className="absolute top-4 z-40 w-8 h-8 rounded-full bg-[#0B0E14]/95 hover:bg-[#121824] border border-cyan-500/50 text-cyan-300 hover:text-white flex items-center justify-center shadow-[0_0_12px_rgba(0,240,255,0.3)] backdrop-blur-md transition-all duration-200 active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
        style={{
          left: isMobile
            ? (sidebarOpen ? 'calc(320px - 14px)' : '14px')
            : (sidebarOpen ? 'calc(var(--sidebar-width, 320px) - 16px)' : '16px'),
          transition: 'left 250ms cubic-bezier(0.4, 0, 0.2, 1)'
        }}
        title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
      >
        <ChevronRight
          className={`w-4 h-4 transition-transform duration-250 ${sidebarOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {/* 3. Main Graph Canvas Viewport Wrapper (CSS Containment strictly enforced for 60fps) */}
      <main
        ref={canvasContainerRef}
        style={{ contain: 'strict' }}
        className="relative w-full h-full overflow-hidden bg-[#0B0E14]"
      >
        {/* Full-Viewport Cosmic Canvas */}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={handleCanvasClick}
          onDoubleClick={handleCanvasDoubleClick}
          data-node-count={layoutTree.length}
          tabIndex={0}
          aria-label="Interactive topology graph. Enter inspects the root, arrow keys pan, plus and minus zoom, Home resets, Escape closes the inspector, Space pans canvas."
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              if (selectedNode) {
                setDrawerOpen(true);
              } else if (layoutTree.length > 0) {
                setSelectedNode(layoutTree[0]);
                setDrawerOpen(true);
              }
            } else if (event.key === 'Escape') {
              if (drawerOpen && !confirmModalConfig.isOpen && !isCreateNodeOpen && !isExportModalOpen && !isWorkspaceOpen && !isIngestionOpen) {
                event.preventDefault();
                event.stopPropagation();
                setDrawerOpen(false);
              }
            } else if (event.key === 'Home') {
              event.preventDefault();
              handleResetView();
            } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
              event.preventDefault();
              setViewport((v) => ({
                ...v,
                x: Number.isFinite(v.x) ? v.x + (event.key === 'ArrowLeft' ? 35 : event.key === 'ArrowRight' ? -35 : 0) : v.x,
                y: Number.isFinite(v.y) ? v.y + (event.key === 'ArrowUp' ? 35 : event.key === 'ArrowDown' ? -35 : 0) : v.y
              }));
            } else if (['+', '=', '-'].includes(event.key)) {
              event.preventDefault();
              setViewport((v) => {
                const curScale = Number.isFinite(v.scale) && v.scale > 0 ? v.scale : 0.85;
                return {
                  ...v,
                  scale: Math.min(4.0, Math.max(0.1, curScale * (event.key === '-' ? 0.88 : 1.14)))
                };
              });
            }
          }}
          style={{ willChange: 'transform', touchAction: 'none' }}
          className="w-full h-full cursor-grab active:cursor-grabbing block focus-visible:outline focus-visible:outline-cyan-400"
        />

        {/* Declared Cap & Active Mode Banner (Top-Center, Never Hidden Truncation) */}
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-auto max-w-[90%]">
          {corpusSourceMode === 'sqlite' && kgLoading && !kgPayload && (
            <div className="px-3 py-1 rounded-md bg-[#0F141F]/95 border border-cyan-500/50 text-[11px] font-mono text-cyan-200 whitespace-nowrap">
              Loading live SQLite knowledge graph corpus…
            </div>
          )}
          {corpusSourceMode === 'demo' && (
            <div className="px-3 py-1 rounded-md bg-amber-950/90 border border-amber-500/50 text-[11px] font-mono text-amber-200 whitespace-nowrap">
              Demo Baseline Mode (50-node sample fixture) · Switch to SQLite Corpus in sidebar
            </div>
          )}
          {corpusSourceMode === 'sqlite' && adaptedKgGraph?.isAggregatedOverBudget && (
            <div className="px-3 py-1.5 rounded-md bg-[#0F141F]/95 border border-cyan-500/50 text-[11px] font-mono text-cyan-200 flex items-center gap-2">
              <span>
                Canvas budget cap ({CLUSTER_NODE_BUDGET.toLocaleString()} nodes): {adaptedKgGraph.totalBeforeCap.toLocaleString()} active nodes aggregated into clickable community super-nodes.
              </span>
              {expandedCommunityIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedCommunityIds(new Set())}
                  className="text-amber-300 underline cursor-pointer whitespace-nowrap"
                >
                  Fold all
                </button>
              )}
            </div>
          )}
        </div>

        {/* Open-by-Default Colorblind-Safe Epistemic Legend & Node Size Selector (Bottom-Left, Clear of Top-Right HUD) */}
        {corpusSourceMode === 'sqlite' && (
          <div className="absolute bottom-14 left-4 z-20 w-[244px] bg-[#0B0E14]/95 border border-slate-800 rounded-lg text-[11px] text-slate-200">
            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
              <span className="font-medium text-slate-100">Legend & Sizing</span>
              <button
                type="button"
                onClick={() => setLegendOpen((o) => !o)}
                className="text-[10px] font-mono text-slate-400 hover:text-white cursor-pointer"
              >
                {legendOpen ? 'Hide' : 'Show'}
              </button>
            </div>
            {legendOpen && (
              <div className="p-3 space-y-3">
                {/* Node Size Metric Switch */}
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-slate-400">Node Radius Metric</div>
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#0F141F] border border-slate-800 font-mono text-[10px]">
                    <button
                      type="button"
                      onClick={() => setNodeSizeMetric('degree')}
                      className={`py-1 rounded cursor-pointer transition-colors ${
                        nodeSizeMetric === 'degree'
                          ? 'bg-slate-800 text-cyan-300 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Degree
                    </button>
                    <button
                      type="button"
                      onClick={() => setNodeSizeMetric('betweenness')}
                      className={`py-1 rounded cursor-pointer transition-colors ${
                        nodeSizeMetric === 'betweenness'
                          ? 'bg-slate-800 text-cyan-300 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Betweenness
                    </button>
                  </div>
                </div>

                {/* Non-Hue-Only Edge Status Key */}
                <div className="space-y-1 pt-2 border-t border-slate-800 font-mono text-[10px]">
                  <div className="text-slate-400 mb-1">Edge Styles (click edge to inspect)</div>
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-300">━━━━ Solid</span>
                    <span className="text-slate-400">Textual (span)</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sky-300">╌╌╌ Dashed</span>
                    <span className="text-slate-400">Inferential</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-amber-300">•••• Dotted</span>
                    <span className="text-slate-400">Editorial</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-rose-300">════ Double</span>
                    <span className="text-slate-400">Disputed</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-purple-300">⌒⌒ Curve</span>
                    <span className="text-slate-400">Layer B Co-occur</span>
                  </div>
                </div>

                {/* Colorblind-Safe Okabe-Ito Node Swatches */}
                <div className="space-y-1 pt-2 border-t border-slate-800 text-[10px]">
                  <div className="font-mono text-slate-400 mb-1">Node Types (Okabe-Ito)</div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                    {(['thinker', 'text', 'concept', 'position', 'aporia', 'tradition', 'distinction', 'quote'] as const).map(
                      (k) => {
                        const sw = KG_NODE_TYPE_PALETTE[k];
                        return (
                          <div key={k} className="flex items-center gap-1.5 min-w-0">
                            <span style={{ color: sw.hex }} className="shrink-0">
                              {sw.shape}
                            </span>
                            <span className="text-slate-300 truncate">{sw.label.split(' ')[0]}</span>
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* Quote Leaf Toggle */}
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[10px] font-mono">
                  <span className="text-slate-400">Quote Leaves</span>
                  <button
                    type="button"
                    onClick={() => setIncludeQuotes((v) => !v)}
                    className={`px-2 py-0.5 rounded border cursor-pointer ${
                      includeQuotes
                        ? 'border-cyan-500/60 bg-cyan-950/60 text-cyan-200'
                        : 'border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {includeQuotes ? 'Shown' : 'Hidden'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Top-Center Interactive Ancestry Breadcrumb & Focus Mode Bar */}
        {(breadcrumbItems.length > 0 || focusBranchNodeId) && (
          <nav
            aria-label="Hierarchy Breadcrumb Trail"
            className="absolute top-4 left-1/2 -translate-x-1/2 z-30 max-w-[min(560px,calc(100vw-380px))] px-3 py-1.5 rounded-xl bg-[#0a1019]/88 backdrop-blur-md border border-cyan-400/40 shadow-[0_10px_30px_rgba(0,0,0,0.65),0_0_16px_rgba(0,240,255,0.1)] flex items-center gap-1.5 text-xs font-sans overflow-x-auto pointer-events-auto"
          >
            {breadcrumbItems.map((crumb, idx) => {
              const isLast = idx === breadcrumbItems.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-cyan-500/60 shrink-0" />}
                  <button
                    type="button"
                    onClick={() => {
                      const target = transitionStateRef.current.positionedNodes.find((n) => n.id === crumb.id);
                      if (target) {
                        setSelectedNode(target);
                        handlePanToWorld(target.x, target.y);
                      }
                    }}
                    className={`truncate max-w-[140px] px-1.5 py-0.5 rounded transition cursor-pointer ${
                      isLast
                        ? 'text-cyan-200 font-semibold bg-cyan-950/55 border border-cyan-400/35'
                        : 'text-slate-300 hover:text-cyan-200 hover:bg-slate-800/70'
                    }`}
                    title={crumb.label}
                  >
                    {crumb.label}
                  </button>
                </React.Fragment>
              );
            })}

            {selectedNode && focusBranchNodeId !== selectedNode.id && (
              <button
                type="button"
                onClick={() => setFocusBranchNodeId(selectedNode.id)}
                className="ml-1 px-2 py-0.5 rounded-lg bg-cyan-950/75 hover:bg-cyan-900/80 border border-cyan-400/50 text-[10px] font-mono text-cyan-200 shrink-0 cursor-pointer transition"
                title="Isolate and focus this branch (Enter)"
              >
                Focus Branch
              </button>
            )}

            {focusBranchNodeId && (
              <button
                type="button"
                onClick={() => setFocusBranchNodeId(null)}
                className="ml-1 px-2 py-0.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-cyan-400/60 text-[10px] font-mono text-cyan-100 shrink-0 flex items-center gap-1 cursor-pointer transition"
                title="Exit Focus Mode (Esc)"
              >
                <X className="w-3 h-3 text-cyan-300" />
                Exit Focus
              </button>
            )}
          </nav>
        )}

        {/* Translucent Dark Gunmetal Glassmorphic Hover Quote Card (1px Glowing Cyan Border) */}
        {(() => {
          if (!hoveredNodeId || !hoverScreenPos) return null;
          const hovered = layoutTree.find((n) => n.id === hoveredNodeId);
          if (!hovered) return null;
          const cardW = 300;
          const cardH = 148;
          const left = Math.min(
            Math.max(16, hoverScreenPos.x + 22),
            Math.max(16, canvasDimensions.width - cardW - 20)
          );
          const top = Math.min(
            Math.max(64, hoverScreenPos.y - 24),
            Math.max(64, canvasDimensions.height - cardH - 24)
          );
          const cleanTitle = cleanScholarlyLabel(formatCanvasDisplayLabel(hovered.title, hovered.nodeKind, 48));
          const quoteExcerpt =
            hovered.quoteText ||
            hovered.citations?.[0]?.quoteSnippet ||
            (hovered.description && hovered.description !== hovered.title ? cleanScholarlyLabel(hovered.description) : '');
          const attribution = hovered.quoteAuthor || hovered.citations?.[0]?.sourceTitle;
          const isOrphan = (hovered.degree ?? 1) === 0;

          return (
            <div
              role="tooltip"
              style={{ left, top, width: cardW }}
              className="absolute z-30 pointer-events-none rounded-xl bg-[#0a1019]/92 backdrop-blur-md border border-cyan-400/55 shadow-[0_14px_38px_rgba(0,0,0,0.82),0_0_22px_rgba(0,240,255,0.16)] p-3.5 transition-opacity duration-150"
            >
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <h4 className="text-xs font-semibold text-slate-100 leading-snug">
                  {cleanTitle}
                </h4>
                {hovered.isFolded && (hovered.hiddenCount || 0) > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-400/50 text-cyan-200 shrink-0">
                    +{hovered.hiddenCount}
                  </span>
                )}
                {isOrphan && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/90 border border-cyan-500/40 text-cyan-300 shrink-0">
                    Isolated
                  </span>
                )}
              </div>

              {quoteExcerpt && (
                <blockquote className="text-[11px] leading-relaxed text-slate-200/95 italic border-l-2 border-cyan-400/60 pl-2.5 my-1.5 line-clamp-3">
                  “{quoteExcerpt.slice(0, 190)}{quoteExcerpt.length > 190 ? '…' : ''}”
                </blockquote>
              )}

              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-700/50">
                <span className="text-cyan-300 truncate max-w-[180px]">
                  {attribution ? `— ${cleanScholarlyLabel(attribution)}` : hovered.thematicGroup || 'Concept'}
                </span>
                <span>
                  {hovered.childCount ? `${hovered.childCount} children` : `deg ${hovered.degree ?? 0}`}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Live Markdown Source Sync Drawer */}
        <LiveMarkdownDrawer
          isOpen={isLiveMarkdownOpen}
          value={liveMarkdownDraft}
          onChange={(nextMd) => {
            setLiveMarkdownDraft(nextMd);
            if (corpusSourceMode !== 'markdown') {
              setCorpusSourceMode('markdown');
            }
          }}
          onClose={() => setIsLiveMarkdownOpen(false)}
          nodeCount={liveTreeDoc.totalNodes}
          orphanCount={liveTreeDoc.orphans.length}
          maxDepth={liveTreeDoc.maxDepth}
          isSyncing={isMarkdownSyncing}
        />

        {/* Cosmic Glassmorphic Floating HUD */}
        <CosmicFloatingHUD
          nodes={layoutTree}
          viewport={viewport}
          canvasWidth={canvasDimensions.width}
          canvasHeight={canvasDimensions.height}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchMatchCount={searchMatchCount}
          matchingNodes={matchingNodes}
          searchInputRef={searchInputRef}
          temporarilyRevealedCount={
            corpusSourceMode === 'markdown' ? liveVisibleState.temporarilyRevealedIds.size : 0
          }
          onSelectNode={(node) => {
            setSelectedNode(node);
            const kgMatch = kgNodeByIdRef.current.get(node.id) || null;
            if (corpusSourceMode === 'sqlite' && kgMatch) {
              setSelectedKgNode(kgMatch);
              setSelectedKgEdge(null);
              setSelectedDiscourseEdge(null);
              setEvidencePanelTab('inspect');
              setEvidencePanelOpen(true);
              setDrawerOpen(false);
            } else {
              setDrawerOpen(true);
            }
          }}
          onPanToWorld={handlePanToWorld}
          layoutOptions={layoutOptions}
          onLayoutOptionsChange={setLayoutOptions}
          onOpenResetLayoutModal={handleOpenResetLayoutModal}
          onResetView={handleResetView}
          onFitSelection={handleFitSelection}
          hasSelection={Boolean(selectedNode)}
          onZoomIn={() =>
            setViewport((v) => ({ ...v, scale: Math.min(4.0, (Number.isFinite(v.scale) ? v.scale : 0.85) * 1.2) }))
          }
          onZoomOut={() =>
            setViewport((v) => ({ ...v, scale: Math.max(0.1, (Number.isFinite(v.scale) ? v.scale : 0.85) * 0.8) }))
          }
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onOpenCreateNode={() => setIsCreateNodeOpen(true)}
          onOpenExport={() => setIsExportModalOpen(true)}
          reducedMotion={reducedMotion}
          onToggleReducedMotion={() => setReducedMotion((v) => !v)}
          activeCollapseDepth={activeCollapseDepth}
          onCollapseToDepth={handleCollapseToDepth}
          onExpandAll={handleExpandAll}
          onCollapseAll={handleCollapseAll}
          isLiveMarkdownOpen={isLiveMarkdownOpen}
          onToggleLiveMarkdown={() => {
            setIsLiveMarkdownOpen((prev) => {
              const next = !prev;
              if (next) setCorpusSourceMode('markdown');
              return next;
            });
          }}
        />

        {/* Floating Quick Viewport Dock (Bottom-Right) */}
        <div className="absolute bottom-5 right-5 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setViewport((v) => ({ ...v, scale: Math.min(4.0, (Number.isFinite(v.scale) ? v.scale : 0.85) * 1.2) }))
            }
            className="p-2.5 rounded-xl bg-[#0a1019]/88 text-cyan-300 border border-cyan-400/30 hover:border-cyan-400/70 backdrop-blur-md transition active:scale-95 cursor-pointer shadow-lg"
            title="Zoom In (+)"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setViewport((v) => ({ ...v, scale: Math.max(0.1, (Number.isFinite(v.scale) ? v.scale : 0.85) * 0.8) }))
            }
            className="p-2.5 rounded-xl bg-[#0a1019]/88 text-cyan-300 border border-cyan-400/30 hover:border-cyan-400/70 backdrop-blur-md transition active:scale-95 cursor-pointer shadow-lg"
            title="Zoom Out (-)"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleResetView}
            className="p-2.5 rounded-xl bg-[#0a1019]/88 text-cyan-300 border border-cyan-400/30 hover:border-cyan-400/70 backdrop-blur-md transition active:scale-95 cursor-pointer shadow-lg"
            title="Fit Map (Home)"
            aria-label="Fit Map"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="p-2.5 rounded-xl bg-[#0a1019]/88 text-cyan-300 border border-cyan-400/30 hover:border-cyan-400/70 backdrop-blur-md transition active:scale-95 cursor-pointer shadow-lg"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Canvas Navigation Hints & Zoom Scale (Bottom-Left) */}
        <footer className="absolute bottom-4 left-4 z-20 flex flex-wrap items-center gap-2 text-[9px] sm:text-[11px] font-mono text-cyan-300/80 pointer-events-none">
          <span className="hidden sm:inline px-2.5 py-1 rounded-lg bg-[#0a1019]/88 backdrop-blur-md border border-cyan-500/25 shadow-sm">
            Arrows: Navigate · Enter: Focus · Space: Collapse/Pan
          </span>
          <span className="hidden md:inline px-2.5 py-1 rounded-lg bg-[#0a1019]/88 backdrop-blur-md border border-cyan-500/25 shadow-sm">
            /: Search · +/-: Zoom ({Math.round(viewport.scale * 100)}%) · Home: Fit
          </span>
        </footer>

        {/* Accessible High-Performance Side-Panel Drawer */}
        <NodeInspectorDrawer
          node={selectedNode}
          isOpen={drawerOpen}
          onClose={() => {
            setDrawerOpen(false);
            setSelectedNode(null);
            canvasRef.current?.focus();
          }}
          onCenterNode={handleCenterNode}
          onFilterConnected={handleFilterConnected}
          onSelectNode={handleSelectNodeById}
          allNodesMap={allNodesMap}
          edges={ingestedGraph.edges}
          bundledEdges={bundledEdges}
          ingestedDocuments={ingestedDocuments}
          isClusterExpanded={selectedNode ? expandedClusterIds.has(selectedNode.id) : false}
          onToggleClusterExpansion={handleToggleClusterExpansion}
          onDeleteNode={handleDeleteNode}
          onRenameNode={handleRenameNode}
        />

        {/* Create Concept Node Modal */}
        <CreateNodeModal
          isOpen={isCreateNodeOpen}
          onClose={() => setIsCreateNodeOpen(false)}
          onSubmit={handleCreateNode}
          availableNodes={layoutTree.map((n) => ({ id: n.id, title: n.title }))}
          defaultParentId={selectedNode?.id}
        />

        {/* Document Ingestion Subsystem Modal */}
        <IngestionModal
          isOpen={isIngestionOpen}
          onClose={() => setIsIngestionOpen(false)}
          onIngestionComplete={handleIngestionComplete}
          onOpenGoogleWorkspace={() => setIsWorkspaceOpen(true)}
        />

        {/* Google Workspace Integration Modal (Drive & Docs) */}
        <GoogleWorkspaceModal
          isOpen={isWorkspaceOpen}
          onClose={() => setIsWorkspaceOpen(false)}
          onIngestionComplete={handleIngestionComplete}
          selectedNode={selectedNode}
          baselineTree={treeData}
          ingestedGraph={ingestedGraph}
        />

        {/* Universal Safe Confirm Modal for Node Deletion, Graph Clear, and Layout Reset */}
        <ConfirmModal
          isOpen={confirmModalConfig.isOpen}
          title={confirmModalConfig.title}
          message={confirmModalConfig.message}
          itemDetails={confirmModalConfig.itemDetails}
          confirmLabel={confirmModalConfig.confirmLabel}
          confirmVariant={confirmModalConfig.confirmVariant}
          onConfirm={confirmModalConfig.onConfirm}
          onCancel={() => setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }))}
        />

        {/* Publication-Grade Export Modal (SVG / 2x PNG / Markdown / JSON v2.0) */}
        <ExportTopologyModal
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          activeNodes={layoutTree}
          activeEdges={bundledEdges}
          activeTreeDoc={corpusSourceMode === 'markdown' ? liveTreeDoc : null}
          activeTitle={
            corpusSourceMode === 'markdown'
              ? liveTreeDoc.root.label
              : 'JOURNAL314 Ω — Nihiltheistic Hypermap'
          }
        />

        {/* Evidence Inspector, Structural Insights & Audit Ledger Panel */}
        <EvidenceInsightsPanel
          isOpen={evidencePanelOpen}
          activeTab={evidencePanelTab}
          onTabChange={setEvidencePanelTab}
          onClose={() => {
            setEvidencePanelOpen(false);
            setSelectedKgEdge(null);
            setSelectedDiscourseEdge(null);
          }}
          selectedKgNode={selectedKgNode}
          selectedKgEdge={selectedKgEdge}
          selectedDiscourseEdge={selectedDiscourseEdge}
          allKgNodes={mergedKgNodesMap}
          allKgEdges={mergedKgEdges}
          allKgQuotes={mergedKgQuotes}
          insights={kgPayload?.insights ?? null}
          onFocusNode={(nodeId) => {
            void handleFocusNodeFromChat(nodeId);
          }}
          onFocusCommunity={(communityId) => {
            setLayoutMode('clustered');
            setClusterDimension('community');
            setExpandedCommunityIds((prev) => new Set(prev).add(communityId));
          }}
          onSelectEdge={(edge) => {
            setSelectedKgEdge(edge);
            setSelectedDiscourseEdge(null);
            setEvidencePanelTab('inspect');
            setEvidencePanelOpen(true);
          }}
          onAfterRebuild={() => {
            setKgReloadTick((t) => t + 1);
          }}
        />

        {/* Floating JOURNAL314 Ω — Nihiltheistic Philosophical Companion Drawer */}
        <PhilosopherChatDrawer
          selectedNode={selectedNode}
          selectedKgNode={selectedKgNode}
          graphNodes={layoutTree}
          graphEdges={bundledEdges}
          allKgQuotes={mergedKgQuotes}
          activeMode={corpusSourceMode}
          includeWikiVault={includeWikiVault}
          includeLayerB={includeLayerB}
          showIsolatedNodes={showIsolatedNodes}
          activeCollapseDepth={activeCollapseDepth}
          searchQuery={searchQuery}
          totalNodeCount={
            corpusSourceMode === 'sqlite'
              ? kgPayload?.counts.total_nodes_in_store ?? layoutTree.length
              : corpusSourceMode === 'markdown'
              ? liveTreeDoc.totalNodes
              : layoutTree.length
          }
          coreBackboneCount={kgPayload?.counts.core_nodes_in_store}
          verifiedQuoteCount={kgPayload?.counts.verified_quotes}
          rightPanelOpen={drawerOpen || evidencePanelOpen}
          reducedMotion={reducedMotion}
          onFocusNode={(nodeId) => {
            void handleFocusNodeFromChat(nodeId);
          }}
        />
      </main>
    </div>
  );
};

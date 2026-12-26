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
  Network,
  MessageSquare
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
  type AskCompanionPayload,
  type RightPanelTab
} from './EvidenceInsightsPanel';
import { LiveMarkdownDrawer } from './LiveMarkdownDrawer';
import {
  PhilosopherChatDrawer,
  type IncomingCompanionPrompt
} from './PhilosopherChatDrawer';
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
import {
  CANONICAL_NIHILTHEISM_LEXICON,
  cleanFragmentHeading,
  formatAuthorityLayer,
  formatNodeRole,
  formatRelationLabel,
  formatScaleTier,
  MINERAL_CANVAS_PALETTE,
  SCHOLARLY_TOOLTIPS
} from '../utils/scholarlyLabels';
import {
  computePinchTransform,
  isTapGesture,
  stepPanInertia,
  useDrawerSlideGesture,
  type Point2D
} from '../utils/gestureController';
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
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 768;
    }
    return false;
  });
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return false;
    }
    return initialSidebarOpen;
  });

  // Observe screen width for responsive desktop grid vs mobile overlay drawer switch
  useEffect(() => {
    const handleViewportChange = () => {
      const mobile = window.innerWidth < 768;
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

  // Dragging, multi-touch pinch/pan, and inertial glide refs
  const isDraggingRef = useRef(false);
  const dragDistanceRef = useRef(0);
  const lastMousePosRef = useRef({ x: 0, y: 0 });
  const activePointersRef = useRef<Map<number, Point2D>>(new Map());
  const wasMultiTouchRef = useRef(false);
  const velocityRef = useRef<{ vx: number; vy: number; lastTs: number }>({
    vx: 0,
    vy: 0,
    lastTs: 0
  });
  const inertiaRafRef = useRef<number | null>(null);

  const cancelPanInertia = useCallback(() => {
    if (inertiaRafRef.current !== null) {
      cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
    velocityRef.current = { vx: 0, vy: 0, lastTs: 0 };
  }, []);

  useEffect(() => () => cancelPanInertia(), [cancelPanInertia]);

  const leftDrawerSlide = useDrawerSlideGesture({
    direction: 'left',
    enabled: isMobile && sidebarOpen,
    onDismiss: () => setSidebarOpen(false),
    dismissThresholdPx: 72
  });

  // Interactive UI State
  const [searchQuery, setSearchQuery] = useState('');
  const [systemToolsOpen, setSystemToolsOpen] = useState(false);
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
  const [pendingCompanionPrompt, setPendingCompanionPrompt] =
    useState<IncomingCompanionPrompt | null>(null);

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
  const [legendOpen, setLegendOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [quickUploadStatus, setQuickUploadStatus] = useState<string | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  // Right Evidence / Emergent Logos / Apophatic Anchors / Densification Drawer State
  const [evidencePanelOpen, setEvidencePanelOpen] = useState<boolean>(false);
  const [evidencePanelTab, setEvidencePanelTab] = useState<RightPanelTab>('inspect');
  const [companionExpanded, setCompanionExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('journal314_companion_expanded_v1') === 'true';
    } catch {
      return false;
    }
  });
  const handleToggleCompanionExpanded = useCallback((next: boolean) => {
    setCompanionExpanded(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('journal314_companion_expanded_v1', next ? 'true' : 'false');
      } catch {
        // Ignore storage errors in restricted browsing contexts
      }
    }
  }, []);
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

  // Initialize Quiet Mineral Backdrop Field & Subtle Atmospheric Depth
  useEffect(() => {
    const stars: typeof starsRef.current = [];
    const width = 4500;
    const height = 3500;
    const starColors = ['#cbd5e1', '#9aa6b8', '#7e97b0', '#b59a72', '#6b778a'];

    for (let i = 0; i < 360; i++) {
      stars.push({
        x: (Math.random() - 0.5) * width,
        y: (Math.random() - 0.5) * height,
        size: Math.random() < 0.88 ? Math.random() * 1.2 + 0.4 : Math.random() * 2.0 + 1.0,
        baseAlpha: Math.random() * 0.28 + 0.1,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.012 + 0.005,
        color: starColors[Math.floor(Math.random() * starColors.length)]
      });
    }
    starsRef.current = stars;

    nebulaCloudsRef.current = [
      { x: -350, y: -200, radius: 600, color: 'rgba(126, 151, 176, 0.045)', opacity: 0.7 },
      { x: 500, y: 100, radius: 720, color: 'rgba(154, 166, 184, 0.04)', opacity: 0.7 },
      { x: 150, y: -300, radius: 450, color: 'rgba(181, 154, 114, 0.032)', opacity: 0.65 },
      { x: 750, y: -250, radius: 500, color: 'rgba(109, 155, 133, 0.032)', opacity: 0.65 },
      { x: -200, y: 400, radius: 600, color: 'rgba(36, 43, 55, 0.16)', opacity: 0.8 },
      { x: 950, y: 300, radius: 480, color: 'rgba(126, 151, 176, 0.035)', opacity: 0.65 }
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

  // Pan to world coordinates (from Minimap click/drag, search auto-pan, or Evidence Focus)
  const handlePanToWorld = useCallback(
    (worldX: number, worldY: number, minScale?: number) => {
      const dim = canvasDimensionsRef.current;
      const curScale = viewportRef.current.scale;
      const nextScale =
        typeof minScale === 'number' ? Math.max(curScale, minScale) : curScale;
      const drawerOffset = window.innerWidth >= 640 ? 180 : 0;
      const targetX = (dim.width - drawerOffset) / 2 - worldX * nextScale;
      const targetY = dim.height / 2 - worldY * nextScale;
      setViewport((v) => ({ ...v, x: targetX, y: targetY, scale: nextScale }));
    },
    []
  );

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
        handlePanToWorld(liveNode.x, liveNode.y, 0.95);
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
                handlePanToWorld(revealed.x, revealed.y, 0.95);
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
                handlePanToWorld(expandedNode.x, expandedNode.y, 0.95);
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

  // Cross-Platform Mouse, Touch Pan, Inertial Glide & Two-Finger Pinch Gesture Handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    cancelPanInertia();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture error if pointer was already released
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    const localPoint: Point2D = rect
      ? { x: e.clientX - rect.left, y: e.clientY - rect.top }
      : { x: e.clientX, y: e.clientY };

    activePointersRef.current.set(e.pointerId, localPoint);

    if (activePointersRef.current.size === 1) {
      dragDistanceRef.current = 0;
      wasMultiTouchRef.current = false;
      isDraggingRef.current = true;
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
      velocityRef.current = { vx: 0, vy: 0, lastTs: performance.now() };
    } else if (activePointersRef.current.size >= 2) {
      // Two-finger pinch/pan begins; suppress tap/click on release
      wasMultiTouchRef.current = true;
      isDraggingRef.current = true;
      dragDistanceRef.current = 999;
      velocityRef.current = { vx: 0, vy: 0, lastTs: 0 };
      setHoveredNodeId(null);
      setHoverScreenPos(null);
    }

    if (canvasRef.current) {
      canvasRef.current.style.cursor = 'grabbing';
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const localPoint: Point2D = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };

    if (activePointersRef.current.has(e.pointerId)) {
      const prevMap = activePointersRef.current;

      // Two-finger midpoint-anchored Euclidean pinch zoom + simultaneous pan
      if (prevMap.size >= 2) {
        const entries = Array.from(prevMap.entries());
        const [idA, prevA] = entries[0];
        const [idB, prevB] = entries[1];

        const nextA = idA === e.pointerId ? localPoint : prevA;
        const nextB = idB === e.pointerId ? localPoint : prevB;

        prevMap.set(e.pointerId, localPoint);
        wasMultiTouchRef.current = true;
        dragDistanceRef.current = 999;

        setViewport((prev) =>
          computePinchTransform(prev, prevA, prevB, nextA, nextB)
        );
        return;
      }

      // Single-pointer 1:1 pan tracking (Desktop drag or 1-finger touch pan)
      prevMap.set(e.pointerId, localPoint);
      if (isDraggingRef.current) {
        const dx = e.clientX - lastMousePosRef.current.x;
        const dy = e.clientY - lastMousePosRef.current.y;
        dragDistanceRef.current += Math.hypot(dx, dy);
        lastMousePosRef.current = { x: e.clientX, y: e.clientY };

        const now = performance.now();
        const dt = Math.max(4, now - (velocityRef.current.lastTs || now - 16));
        const frameScale = 16 / dt;
        velocityRef.current = {
          vx: velocityRef.current.vx * 0.4 + dx * frameScale * 0.6,
          vy: velocityRef.current.vy * 0.4 + dy * frameScale * 0.6,
          lastTs: now
        };

        setViewport((prev) => ({
          ...prev,
          x: Number.isFinite(prev.x + dx) ? prev.x + dx : prev.x,
          y: Number.isFinite(prev.y + dy) ? prev.y + dy : prev.y
        }));
        return;
      }
    }

    // Hover detection (mouse/pen only) for 1-hop Ego-Network Spotlight
    if (e.pointerType === 'touch') return;
    if (isSpaceHeldRef.current) {
      if (canvasRef.current) canvasRef.current.style.cursor = 'grab';
      return;
    }

    const canvasX = localPoint.x;
    const canvasY = localPoint.y;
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
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }

    // If one finger remains after a pinch, smoothly transition back to 1-finger pan
    if (activePointersRef.current.size === 1) {
      const remaining = Array.from(activePointersRef.current.values())[0];
      const rect = canvasRef.current?.getBoundingClientRect();
      if (remaining && rect) {
        lastMousePosRef.current = {
          x: remaining.x + rect.left,
          y: remaining.y + rect.top
        };
      }
      isDraggingRef.current = true;
      return;
    }

    isDraggingRef.current = false;

    // Apply subtle inertial glide on touch/mouse release if user dragged past tap threshold
    if (
      !reducedMotionRef.current &&
      !wasMultiTouchRef.current &&
      !isTapGesture(dragDistanceRef.current)
    ) {
      const ageMs = performance.now() - velocityRef.current.lastTs;
      let vx = ageMs < 90 ? Math.max(-42, Math.min(42, velocityRef.current.vx)) : 0;
      let vy = ageMs < 90 ? Math.max(-42, Math.min(42, velocityRef.current.vy)) : 0;

      if (Math.hypot(vx, vy) > 1.2) {
        const glideStep = () => {
          const next = stepPanInertia(vx, vy, 0.9, 0.35);
          if (!next.active) {
            inertiaRafRef.current = null;
            return;
          }
          vx = next.nextVx;
          vy = next.nextVy;
          setViewport((prev) => ({
            ...prev,
            x: Number.isFinite(prev.x + next.dx) ? prev.x + next.dx : prev.x,
            y: Number.isFinite(prev.y + next.dy) ? prev.y + next.dy : prev.y
          }));
          inertiaRafRef.current = requestAnimationFrame(glideStep);
        };
        inertiaRafRef.current = requestAnimationFrame(glideStep);
      }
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
    cancelPanInertia();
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
  }, [cancelPanInertia]);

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
    if (
      !isTapGesture(dragDistanceRef.current) ||
      wasMultiTouchRef.current ||
      isSpaceHeldRef.current
    ) {
      return;
    }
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
    let lastIdlePaint = 0;
    let lastSceneSig = '';
    let lastActiveNodesRef: PositionedVisualNode[] | null = null;
    let lastActiveEdgesRef: BundledVisualEdge[] | null = null;
    let lastFocusBranchRef: Set<string> | null = null;
    let lastGhostGapsRef: GhostGapArc[] | null = null;
    let lastClustersRef: EpistemicClusterEnvelope[] | null = null;
    let bakedNebulaCanvas: HTMLCanvasElement | null = null;

    const getBakedNebula = (): HTMLCanvasElement | null => {
      if (bakedNebulaCanvas || typeof document === 'undefined') return bakedNebulaCanvas;
      const clouds = nebulaCloudsRef.current;
      if (!clouds || clouds.length === 0) return null;
      const off = document.createElement('canvas');
      off.width = 512;
      off.height = 384;
      const gCtx = off.getContext('2d');
      if (!gCtx) return null;
      const scaleX = 512 / 2400;
      const scaleY = 384 / 1800;
      clouds.forEach((nebula) => {
        const cx = 256 + nebula.x * scaleX;
        const cy = 192 + nebula.y * scaleY;
        const cr = nebula.radius * scaleX;
        const grad = gCtx.createRadialGradient(cx, cy, 0, cx, cy, cr);
        grad.addColorStop(0, nebula.color);
        grad.addColorStop(1, 'transparent');
        gCtx.fillStyle = grad;
        gCtx.beginPath();
        gCtx.arc(cx, cy, cr, 0, Math.PI * 2);
        gCtx.fill();
      });
      bakedNebulaCanvas = off;
      return bakedNebulaCanvas;
    };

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
      lastSceneSig = '';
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

      const activeController = transitionControllerRef.current;
      const controllerRunning = Boolean(activeController && activeController.isRunning());
      const vp = viewportRef.current;
      const activeNodes = transitionStateRef.current.positionedNodes;
      const activeEdges = transitionStateRef.current.bundledEdges;
      const activeHoverId = hoveredNodeIdRef.current;
      const activeSelectedNode = selectedNodeRef.current;
      const activeFocusedClusterId = focusedClusterIdRef.current;
      const activeFocusBranchSet = focusBranchIdSetRef.current;
      const activeGhostGaps = ghostGapsRef.current;
      const activeClusterEnvelopes = transitionStateRef.current.clusters;
      const activeHullFade = transitionStateRef.current.hullAlpha;
      const isReducedMotion = reducedMotionRef.current;
      const width = canvasDimensionsRef.current.width;
      const height = canvasDimensionsRef.current.height;

      if (width <= 0 || height <= 0) {
        animFrameIdRef.current = requestAnimationFrame(render);
        return;
      }

      const sceneSig = [
        Math.round(vp.x * 2),
        Math.round(vp.y * 2),
        Math.round(vp.scale * 1000),
        width,
        height,
        activeHoverId || '',
        activeSelectedNode?.id || '',
        selectedKgEdgeRef.current?.id || '',
        selectedDiscourseEdgeRef.current?.id || '',
        activeFocusedClusterId || '',
        showClusterHullsRef.current ? 1 : 0,
        Math.round(activeHullFade * 100),
        isReducedMotion ? 1 : 0,
        activeNodes.length,
        activeEdges.length,
      ].join('|');

      const refsChanged =
        activeNodes !== lastActiveNodesRef ||
        activeEdges !== lastActiveEdgesRef ||
        activeFocusBranchSet !== lastFocusBranchRef ||
        activeGhostGaps !== lastGhostGapsRef ||
        activeClusterEnvelopes !== lastClustersRef;

      const isDirty = controllerRunning || refsChanged || sceneSig !== lastSceneSig;

      // When the graph is completely stationary, avoid pegging the main thread at 60 FPS:
      // skip redraws under reducedMotion and gently refresh ambient motion at ~4 FPS otherwise.
      if (!isDirty) {
        if (isReducedMotion || now - lastIdlePaint < 260) {
          animFrameIdRef.current = requestAnimationFrame(render);
          return;
        }
      }

      timeRef.current += lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 1 / 60;
      lastFrame = now;
      lastIdlePaint = now;
      lastSceneSig = sceneSig;
      lastActiveNodesRef = activeNodes;
      lastActiveEdgesRef = activeEdges;
      lastFocusBranchRef = activeFocusBranchSet;
      lastGhostGapsRef = activeGhostGaps;
      lastClustersRef = activeClusterEnvelopes;
      const t = timeRef.current;

      // Advance live D3 force transition using per-frame elapsedMs within the 200ms budget
      if (activeController && controllerRunning) {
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
          lastSceneSig = '';
          onTransitionSettledRef.current?.(
            transitionStateRef.current.positionedNodes,
            transitionStateRef.current.clusters
          );
        }
      }

      const safeScale = Number.isFinite(vp.scale) && vp.scale > 0 ? vp.scale : 0.85;
      const safeX = Number.isFinite(vp.x) ? vp.x : width / 2.8;
      const safeY = Number.isFinite(vp.y) ? vp.y : height / 2.2;
      const lodTier = getLoDTier(safeScale);

      ctx.save();
      ctx.clearRect(0, 0, width, height);

      // 1. Abyssal Cosmic Backdrop + Subtle Concentric Radial Mandala Depth Rings
      drawCosmicMandalaBackdrop(
        ctx,
        width,
        height,
        { x: safeX, y: safeY, k: safeScale },
        isReducedMotion,
        t
      );

      // 2. Render Pre-Baked Ambient Nebula Wash (single blit, zero per-frame gradients)
      if (!isReducedMotion) {
        const nebulaSprite = getBakedNebula();
        if (nebulaSprite) {
          const parallaxX = ((safeX - width * 0.5) * 0.08) % 120;
          const parallaxY = ((safeY - height * 0.5) * 0.08) % 90;
          ctx.drawImage(nebulaSprite, parallaxX - 60, parallaxY - 45, width + 120, height + 90);
        }
      }

      // 3. Render Multi-Depth Starfield via lightweight fillRect (avoids 360 arc paths/frame)
      const starLimit = isReducedMotion ? Math.min(120, starsRef.current.length) : Math.min(220, starsRef.current.length);
      for (let sIdx = 0; sIdx < starLimit; sIdx++) {
        const star = starsRef.current[sIdx];
        const sx = safeX + star.x * safeScale * 0.55;
        const sy = safeY + star.y * safeScale * 0.55;
        if (sx < 0 || sx > width || sy < 0 || sy > height) continue;
        const starD = Math.max(1, star.size * Math.max(0.65, Math.min(1.5, safeScale * 0.85)) * 1.6);

        const alpha = isReducedMotion
          ? Math.max(0.14, star.baseAlpha * 0.6)
          : Math.max(0.1, star.baseAlpha + Math.sin(t * star.speed * 60 + star.phase) * 0.22);

        ctx.fillStyle = star.color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(sx - starD * 0.5, sy - starD * 0.5, starD, starD);
      }
      ctx.globalAlpha = 1.0;

      // 4. World-Space Coordinate Transform
      ctx.save();
      ctx.translate(safeX, safeY);
      ctx.scale(safeScale, safeScale);

      // 5B. Render Epistemic Metadata Cluster Envelopes (Convex Hulls & Centroid Headers with Smooth Fade)
      const activeNodeClusterMap = transitionStateRef.current.nodeClusterMap;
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

      // 7. Render Sweeping Organic Mineral Cubic-Bezier Filaments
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
          startColor: '#9aa6b8',
          endColor: '#708096',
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
          ? 0.95
          : spotlightActive
          ? isHighlighted
            ? 0.78
            : 0.07
          : isLayerB
          ? 0.22
          : 0.36;
        ctx.globalAlpha = edgeAlpha;

        // Quadratic Bézier curve with wider orthogonal arc for co-occurrence links
        const midX = (edge.sourceX + edge.targetX) / 2;
        const midY = (edge.sourceY + edge.targetY) / 2;
        const dist = Math.hypot(edge.targetX - edge.sourceX, edge.targetY - edge.sourceY) || 1;
        const curveAmp = isLayerB ? 62 : 32;
        const nx = -((edge.targetY - edge.sourceY) / dist) * curveAmp;
        const ny = ((edge.targetX - edge.sourceX) / dist) * curveAmp;
        const ctrlX = midX + nx;
        const ctrlY = midY + ny;

        const baseWidth = edge.isMetaEdge
          ? Math.min(5, 1.3 + Math.log2(edge.bundleCount + 1))
          : isLayerB
          ? 1.1
          : 1.35;
        const strokeW = (isEdgeSelected ? baseWidth * 2.2 : isHighlighted ? baseWidth * 1.55 : baseWidth) / safeScale;

        const status = kgEdgeMeta?.status;

        if (isLayerB) {
          // Co-occurrence link: curved slate arc (distinct from textual claims)
          ctx.setLineDash([]);
          ctx.strokeStyle = isEdgeSelected ? '#cbd5e1' : 'rgba(148, 163, 184, 0.55)';
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(edge.sourceX, edge.sourceY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, edge.targetX, edge.targetY);
          ctx.stroke();
        } else if (status === 'disputed' || edge.relationType === 'CONTRADICTS' || edge.relationType === 'contradicts') {
          // Contested Tension / Contradicts: double parallel stroke in burnished ochre / terracotta
          const pxOff = (-(edge.targetY - edge.sourceY) / dist) * (2.2 / safeScale);
          const pyOff = ((edge.targetX - edge.sourceX) / dist) * (2.2 / safeScale);
          ctx.setLineDash([]);
          ctx.strokeStyle =
            edge.relationType === 'CONTRADICTS' || edge.relationType === 'contradicts'
              ? isHighlighted
                ? '#b85c5c'
                : 'rgba(184, 92, 92, 0.72)'
              : isHighlighted
              ? '#c89b54'
              : 'rgba(200, 155, 84, 0.72)';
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
          // Editorial note link: dotted stroke in muted ochre
          const dot = Math.max(1.5, 2.2 / safeScale);
          ctx.setLineDash([dot, dot * 2.2]);
          ctx.strokeStyle = isHighlighted ? '#c89b54' : 'rgba(200, 155, 84, 0.65)';
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(edge.sourceX, edge.sourceY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, edge.targetX, edge.targetY);
          ctx.stroke();
        } else if (status === 'inferential') {
          // Philosophical inference: dashed stroke in weathered steel blue
          const dash = Math.max(3, 7 / safeScale);
          ctx.setLineDash([dash, dash * 0.6]);
          ctx.strokeStyle = isHighlighted ? '#cbd5e1' : 'rgba(126, 151, 176, 0.68)';
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(edge.sourceX, edge.sourceY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, edge.targetX, edge.targetY);
          ctx.stroke();
        } else {
          // Textual link: calm mineral slate/sage solid stroke
          ctx.setLineDash([]);
          ctx.strokeStyle =
            edge.edgeCategory === 'philosophical' || status === 'textual'
              ? isHighlighted
                ? MINERAL_CANVAS_PALETTE.edgeHover
                : 'rgba(109, 155, 133, 0.56)'
              : isHighlighted
              ? MINERAL_CANVAS_PALETTE.edgeHover
              : MINERAL_CANVAS_PALETTE.edgeResting;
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
            ? 'Co-Occurs With'
            : edge.isMetaEdge && lodTier < 3
            ? `${edge.bundleCount} links`
            : edge.relationType
            ? formatRelationLabel(edge.relationType)
            : `${edge.bundleCount} links`;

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

        ctx.fillStyle = badge.isHighlighted ? 'rgba(24, 28, 36, 0.94)' : 'rgba(18, 21, 26, 0.88)';
        ctx.strokeStyle = badge.isHighlighted
          ? 'rgba(203, 213, 225, 0.55)'
          : badge.relationType === 'contradicts' || badge.relationType === 'CONTRADICTS'
          ? 'rgba(184, 92, 92, 0.55)'
          : 'rgba(180, 192, 208, 0.24)';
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
          ? '#e6ecf5'
          : badge.relationType === 'contradicts' || badge.relationType === 'CONTRADICTS'
          ? '#e8b4b4'
          : '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge.badgeText, badge.ctrlX, badge.ctrlY);
        ctx.restore();
      });

      // 10. Render Mineral Orbs via Memoized Offscreen Sprite Cache
      const orbCache = orbCacheRef.current;
      activeNodes.forEach((node) => {
        if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) return;
        const sx = safeX + node.x * safeScale;
        const sy = safeY + node.y * safeScale;
        const radius = Math.max(3, node.radius || 10);
        const haloMargin = radius * 4.2 * safeScale + 32;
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

        const coreColor =
          isSelected || isHovered
            ? MINERAL_CANVAS_PALETTE.leafHover
            : node.color || (isHub ? MINERAL_CANVAS_PALETTE.thinker : MINERAL_CANVAS_PALETTE.leafResting);
        const haloColor = isHub ? '#cbd5e1' : '#708096';

        ctx.globalAlpha = isSpotlightNode ? (isHub || isSelected || isHovered || isMatch ? 1.0 : 0.82) : 0.16;

        orbCache.drawOrb(ctx, node.x, node.y, {
          radius,
          coreColor,
          haloColor,
          isHub,
          state: orbState,
          reducedMotion: isReducedMotion,
        });

        // Collapsed Descendant Count Badge
        const collapsedHidden = node.isFolded ? (node.hiddenCount || node.childCount || 0) : 0;
        if (collapsedHidden > 0) {
          ctx.save();
          const badgeText = `+${collapsedHidden}`;
          ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          const bw = ctx.measureText(badgeText).width;
          const bx = node.x;
          const by = node.y + radius + 11;

          ctx.fillStyle = MINERAL_CANVAS_PALETTE.labelPillBg;
          ctx.strokeStyle = MINERAL_CANVAS_PALETTE.labelPillBorder;
          ctx.lineWidth = 1 / safeScale;

          ctx.beginPath();
          drawRoundRect(ctx, bx - bw / 2 - 5, by - 7, bw + 10, 14, 4);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#e6ecf5';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeText, bx, by);
          ctx.restore();
        }

        // Collision-Culled Node Typography with Translucent Dark Pill Backdrop
        if (node.canRenderLabel && node.canvasLabel) {
          const displayText =
            collapsedHidden > 0 ? `${node.canvasLabel} (${collapsedHidden})` : node.canvasLabel;
          const fontSize = Math.max(10, node.level !== undefined && node.level <= 1 ? 13 : 11);
          ctx.font = `${node.level !== undefined && node.level <= 1 ? '600' : '400'} ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

          const labelX = node.x + radius + 9;
          const labelY = node.y;

          // Subtle translucent pill backdrop so text never bleeds into crossing edges
          if (isSelected || isHovered || isHub || isMatch) {
            const textW = ctx.measureText(displayText).width;
            const padX = 5;
            const padY = 3;
            const pillH = fontSize + padY * 2;
            ctx.save();
            ctx.fillStyle = MINERAL_CANVAS_PALETTE.labelPillBg;
            ctx.strokeStyle =
              isSelected || isHovered
                ? 'rgba(203, 213, 225, 0.36)'
                : MINERAL_CANVAS_PALETTE.labelPillBorder;
            ctx.lineWidth = 0.85 / safeScale;
            ctx.beginPath();
            drawRoundRect(ctx, labelX - padX, labelY - pillH / 2, textW + padX * 2, pillH, 4);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(12, 15, 20, 0.88)';
          ctx.fillText(displayText, labelX, labelY + 1);
          ctx.fillStyle = isSelected
            ? '#ffffff'
            : isHovered
            ? '#e6ecf5'
            : isMatch
            ? '#e6c88f'
            : '#d6e0ec';
          ctx.fillText(displayText, labelX, labelY);

          if (lodTier >= 3 && node.confidenceStatus) {
            ctx.font = '8.5px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.fillStyle =
              node.confidenceStatus === 'source-explicit'
                ? '#6d9b85'
                : node.confidenceStatus === 'strongly-supported-inference'
                ? '#7e97b0'
                : '#c89b54';
            ctx.fillText(formatAuthorityLayer(node.confidenceStatus), labelX, labelY + 13);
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
      className={`relative w-full h-full min-h-screen overflow-hidden select-none font-sans bg-[#111317] text-[#E6E8EC] ${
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
          className="fixed inset-0 z-30 bg-[#111317]/80 backdrop-blur-sm transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* 1. Collapsible Smoky Gunmetal Left Sidebar */}
      <aside
        {...(isMobile ? leftDrawerSlide.touchHandlers : {})}
        className={`
          ${
            isMobile
              ? `fixed inset-y-0 left-0 z-40 w-[320px] max-w-[85vw] shadow-2xl ${
                  leftDrawerSlide.isDragging ? '' : 'transition-transform duration-250 ease-in-out'
                } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`
              : `relative z-20 h-full overflow-hidden transition-all duration-250 ease-in-out ${
                  sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                }`
          }
          flex flex-col bg-[#181B20]/94 backdrop-blur-[14px] border-r border-white/[0.08] text-[#E6E8EC]
        `}
        style={
          !isMobile
            ? { width: 'var(--sidebar-width, 320px)' }
            : leftDrawerSlide.dragOffsetPx !== 0
            ? { transform: `translate3d(${leftDrawerSlide.dragOffsetPx}px, 0, 0)` }
            : undefined
        }
      >
        <div className="w-[320px] min-w-[320px] h-full flex flex-col overflow-hidden">
          {/* Sidebar Header */}
          <div className="p-4 border-b border-white/[0.08] bg-[#22262E]/90 flex flex-col gap-1.5 flex-shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#181B20] border border-[#c89b54]/40 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-[#c89b54]" />
                </div>
                <div>
                  <h1 className="text-sm font-serif font-semibold tracking-wide text-[#E6E8EC]">
                    JOURNAL314 Ω
                  </h1>
                  <p className="text-[10.5px] text-[#949BA8] tracking-wide">
                    Nihiltheistic Hypermap
                  </p>
                </div>
              </div>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#181B20] border border-white/[0.08] text-[#949BA8]">
                v2.6 Ω
              </span>
            </div>
          </div>

          {/* Sticky Search */}
          <div className="p-3 border-b border-white/[0.08] bg-[#181B20]/90 backdrop-blur-sm flex-shrink-0">
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 text-[#949BA8] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search concepts, thinkers, or testimonies..."
                className="w-full rounded-xl pl-8 pr-7 py-1.5 text-xs text-[#E6E8EC] placeholder-[#949BA8]/70 border border-white/[0.08] transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-[#cbd5e1]/60 bg-[#111317] hover:border-white/[0.16]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-[#949BA8] hover:text-[#E6E8EC]"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {searchQuery && (
              <div className="mt-1.5 flex items-center justify-between text-[11px] px-1">
                <span className="text-[#c89b54]">{searchMatchCount} matching notes</span>
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-[#949BA8] hover:text-[#E6E8EC] underline cursor-pointer"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Scrollable Workspace Controls */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-5 custom-scrollbar ios-scroll">
            {/* Section 1: Graph View */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase text-[#9aa6b8]">
                <span className="flex items-center gap-1.5" title={SCHOLARLY_TOOLTIPS.graphView}>
                  <Activity className="w-3.5 h-3.5 text-[#cbd5e1]" />
                  Graph View
                </span>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-medium normal-case tracking-normal bg-[#242b37] border border-[#b4c0d0]/18 text-[#e6ecf5]"
                  title={formatScaleTier(currentLoDTier).description}
                >
                  {formatScaleTier(currentLoDTier).name}
                </span>
              </div>

              {/* Corpus Mode Switch: Library · Markdown · Sample (50) */}
              <div
                role="tablist"
                aria-label="Workspace data source"
                className="grid grid-cols-3 gap-1 bg-[#12151a] p-1 rounded-xl border border-[#b4c0d0]/16 text-[11px]"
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
                  title={SCHOLARLY_TOOLTIPS.libraryMode}
                  className={`py-1.5 px-1.5 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                    corpusSourceMode === 'sqlite'
                      ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/35 font-semibold'
                      : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                  }`}
                >
                  Library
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
                  title={SCHOLARLY_TOOLTIPS.markdownMode}
                  className={`py-1.5 px-1.5 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                    corpusSourceMode === 'markdown'
                      ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/35 font-semibold'
                      : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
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
                  title={SCHOLARLY_TOOLTIPS.sampleMode}
                  className={`py-1.5 px-1.5 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                    corpusSourceMode === 'demo'
                      ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/35 font-semibold'
                      : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                  }`}
                >
                  Sample (50)
                </button>
              </div>

              {/* Clean Live Summary Card */}
              <div className="bg-[#1b2029]/90 rounded-xl p-2.5 border border-[#b4c0d0]/16 space-y-1.5 tabular-nums text-[11.5px]">
                {corpusSourceMode === 'sqlite' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9aa6b8]">Showing</span>
                      <span className="text-[#e6ecf5] font-semibold">
                        {kgLoading && !kgPayload
                          ? 'Loading library…'
                          : `${layoutTree.length.toLocaleString()} of ${(kgPayload?.counts.total_nodes_in_store ?? layoutTree.length).toLocaleString()} notes`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9aa6b8]">Claims & Quotes</span>
                      <span className="text-[#cbd5e1]">
                        {(kgPayload?.counts.returned_layer_a_edges ?? 0).toLocaleString()} claims ·{' '}
                        {(kgPayload?.counts.verified_quotes ?? 0).toLocaleString()} quotes
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#b4c0d0]/12 text-[#6d9b85]">
                      <span>{kgPayload?.counts.voices_count ?? 0} thinkers</span>
                      <span>
                        {(kgPayload?.counts.duplicate_occurrences_merged ?? 0).toLocaleString()} duplicates merged
                      </span>
                    </div>
                    {kgError && (
                      <div className="text-[11px] text-[#e8b4b4] pt-1.5 border-t border-[#b4c0d0]/12 flex items-center justify-between gap-2">
                        <span className="truncate" title={kgError}>{kgError}</span>
                        <button
                          type="button"
                          onClick={() => setKgReloadTick((t) => t + 1)}
                          className="px-2 py-0.5 rounded bg-[#242b37] border border-[#b85c5c]/50 text-[#e6ecf5] hover:bg-[#2c3442] cursor-pointer shrink-0"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </>
                ) : corpusSourceMode === 'markdown' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9aa6b8]">Showing</span>
                      <span className="text-[#e6ecf5] font-semibold">
                        {layoutTree.length.toLocaleString()} of {liveTreeDoc.totalNodes.toLocaleString()} notes
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9aa6b8]">Structure</span>
                      <span className="text-[#cbd5e1]">
                        {liveTreeDoc.maxDepth} levels deep · {liveTreeDoc.orphans.length} unlinked notes
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9aa6b8]">Showing</span>
                      <span className="text-[#e6ecf5] font-semibold">{layoutTree.length} notes</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9aa6b8]">Sample Workspace</span>
                      <span className="text-[#cbd5e1]">
                        {ingestedGraph.nodes.length > 0
                          ? `${50 + ingestedGraph.nodes.length} notes`
                          : '50 sample notes'}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Layer & Structural Reading Toggles (Library Mode) */}
              {corpusSourceMode === 'sqlite' && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1 text-[10.5px]">
                    <button
                      type="button"
                      aria-pressed={includeWikiVault}
                      onClick={() => setIncludeWikiVault((v) => !v)}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer text-left truncate ${
                        includeWikiVault
                          ? 'bg-[#2c3442] border-[#cbd5e1]/40 text-[#e6ecf5] font-medium'
                          : 'bg-[#1b2029] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                      title={SCHOLARLY_TOOLTIPS.wikiVault}
                    >
                      Wiki Vault: {includeWikiVault ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      aria-pressed={includeLayerB}
                      onClick={() => setIncludeLayerB((v) => !v)}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer text-left truncate ${
                        includeLayerB
                          ? 'bg-[#2c3442] border-[#cbd5e1]/40 text-[#e6ecf5] font-medium'
                          : 'bg-[#1b2029] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                      title={SCHOLARLY_TOOLTIPS.exploratoryLinks}
                    >
                      Exploratory Links: {includeLayerB ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      aria-pressed={showGhostGaps}
                      onClick={() => setShowGhostGaps((v) => !v)}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer text-left truncate ${
                        showGhostGaps
                          ? 'bg-[#2c3442] border-[#c89b54]/50 text-[#e6c88f] font-medium'
                          : 'bg-[#1b2029] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                      title={SCHOLARLY_TOOLTIPS.structuralGaps}
                    >
                      Structural Gaps: {showGhostGaps ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      aria-pressed={showIsolatedNodes}
                      onClick={() => setShowIsolatedNodes((v) => !v)}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer text-left truncate ${
                        !showIsolatedNodes
                          ? 'bg-[#2c3442] border-[#cbd5e1]/40 text-[#e6ecf5] font-medium'
                          : 'bg-[#1b2029] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                      title={SCHOLARLY_TOOLTIPS.unlinkedNotes}
                    >
                      Unlinked Notes: {showIsolatedNodes ? 'Show' : 'Hide'}
                    </button>
                  </div>

                  {/* Quick Open Canonical Nihiltheism Inquiry Tabs & Right-Sidebar Companion */}
                  <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => {
                        setEvidencePanelTab('inspect');
                        setEvidencePanelOpen(true);
                        if (isMobile) setSidebarOpen(false);
                      }}
                      title={SCHOLARLY_TOOLTIPS.tabSources}
                      className="py-1.5 px-2 rounded-lg border border-white/[0.08] bg-[#22262E] hover:bg-[#2a303a] text-[#E6E8EC] transition cursor-pointer whitespace-nowrap text-center"
                    >
                      {CANONICAL_NIHILTHEISM_LEXICON.tabTestimonies}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEvidencePanelTab('insights');
                        setEvidencePanelOpen(true);
                        if (isMobile) setSidebarOpen(false);
                      }}
                      title={SCHOLARLY_TOOLTIPS.tabSynthesis}
                      className="py-1.5 px-2 rounded-lg border border-white/[0.08] bg-[#22262E] hover:bg-[#2a303a] text-[#E6E8EC] transition cursor-pointer whitespace-nowrap text-center"
                    >
                      {CANONICAL_NIHILTHEISM_LEXICON.tabEmergentLogos}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEvidencePanelTab('audit');
                        setEvidencePanelOpen(true);
                        if (isMobile) setSidebarOpen(false);
                      }}
                      title={SCHOLARLY_TOOLTIPS.tabWarrants}
                      className="py-1.5 px-2 rounded-lg border border-white/[0.08] bg-[#22262E] hover:bg-[#2a303a] text-[#6d9b85] transition cursor-pointer whitespace-nowrap text-center"
                    >
                      {CANONICAL_NIHILTHEISM_LEXICON.tabApophaticAnchors}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEvidencePanelTab('governance');
                        setEvidencePanelOpen(true);
                        if (isMobile) setSidebarOpen(false);
                      }}
                      title={SCHOLARLY_TOOLTIPS.tabRevisions}
                      className="py-1.5 px-2 rounded-lg border border-white/[0.08] bg-[#22262E] hover:bg-[#2a303a] text-[#c89b54] transition cursor-pointer whitespace-nowrap text-center"
                    >
                      {CANONICAL_NIHILTHEISM_LEXICON.tabDensification}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEvidencePanelOpen(true);
                      handleToggleCompanionExpanded(true);
                      if (isMobile) setSidebarOpen(false);
                    }}
                    className="w-full py-2 px-3 rounded-lg border border-[#c89b54]/30 bg-[#22262E] hover:bg-[#2a303a] text-[#E6E8EC] text-[11px] font-medium flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#c89b54]" />
                    Open Inquiry &amp; Philosophical Companion
                  </button>
                </div>
              )}

              {/* Detail Level Segmented Selector */}
              <div className="space-y-1">
                <label className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9aa6b8] flex items-center gap-1">
                  <Sliders className="w-3 h-3 text-[#cbd5e1]" /> Detail Level
                </label>
                <div className="grid grid-cols-3 gap-1 bg-[#12151a] p-1 rounded-xl border border-[#b4c0d0]/16 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDensityMode('smart')}
                    className={`py-1.5 px-1 rounded-lg transition text-center cursor-pointer ${
                      densityMode === 'smart'
                        ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/35 font-medium'
                        : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                    }`}
                    title={SCHOLARLY_TOOLTIPS.detailKeyHubs}
                  >
                    Key Hubs
                  </button>
                  <button
                    type="button"
                    onClick={() => setDensityMode('architecture')}
                    className={`py-1.5 px-1 rounded-lg transition text-center cursor-pointer ${
                      densityMode === 'architecture'
                        ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/35 font-medium'
                        : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                    }`}
                    title={SCHOLARLY_TOOLTIPS.detailStructure}
                  >
                    Structure
                  </button>
                  <button
                    type="button"
                    onClick={() => setDensityMode('full')}
                    className={`py-1.5 px-1 rounded-lg transition text-center cursor-pointer ${
                      densityMode === 'full'
                        ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/35 font-medium'
                        : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                    }`}
                    title={SCHOLARLY_TOOLTIPS.detailAllNotes}
                  >
                    All Notes
                  </button>
                </div>
              </div>

              {/* Graph Arrangement Panel */}
              <div
                className="space-y-2.5 pt-2.5 border-t border-[#b4c0d0]/14"
                data-testid="layout-configuration-panel"
              >
                <button
                  type="button"
                  onClick={() => setLayoutPanelExpanded((prev) => !prev)}
                  aria-expanded={layoutPanelExpanded}
                  className="w-full flex items-center justify-between text-left group cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#cbd5e1] rounded"
                >
                  <span className="text-[11px] font-semibold tracking-wider uppercase text-[#9aa6b8] group-hover:text-[#e6ecf5] flex items-center gap-1.5 transition">
                    <Network className="w-3.5 h-3.5 text-[#cbd5e1] shrink-0" />
                    <span>Graph Arrangement</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[10.5px] text-[#9aa6b8] tabular-nums">
                    {layoutMode === 'clustered' && clusterLegendItems.length > 0 && (
                      <span className="text-[#e6ecf5]">{clusterLegendItems.length} groups</span>
                    )}
                    <ChevronRight
                      className={`w-3.5 h-3.5 text-[#9aa6b8] transition-transform duration-200 ${
                        layoutPanelExpanded ? 'rotate-90' : ''
                      }`}
                    />
                  </span>
                </button>

                {layoutPanelExpanded && (
                  <div className="space-y-3">
                    <div
                      role="tablist"
                      aria-label="Graph arrangement mode"
                      className="grid grid-cols-2 gap-1 bg-[#12151a] p-1 rounded-xl border border-[#b4c0d0]/16 text-[10.5px]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={layoutMode === 'standard'}
                        onClick={() => setLayoutMode('standard')}
                        className={`py-1.5 px-2 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                          layoutMode === 'standard'
                            ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/35 font-medium'
                            : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                        }`}
                        title={SCHOLARLY_TOOLTIPS.balancedMap}
                      >
                        Balanced Map
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={layoutMode === 'clustered'}
                        onClick={() => setLayoutMode('clustered')}
                        className={`py-1.5 px-2 rounded-lg transition text-center whitespace-nowrap cursor-pointer ${
                          layoutMode === 'clustered'
                            ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/35 font-medium'
                            : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
                        }`}
                        title={SCHOLARLY_TOOLTIPS.groupByTheme}
                      >
                        Group by Theme
                      </button>
                    </div>

                    {layoutMode === 'clustered' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10.5px] text-[#9aa6b8]">
                          <span>Group Notes By</span>
                          <span className="text-[#e6ecf5]">
                            {ALL_CLUSTER_DIMENSIONS.find((d) => d.id === clusterDimension)?.shortLabel}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 bg-[#12151a] p-1 rounded-xl border border-[#b4c0d0]/16 text-[10px]">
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
                                    ? 'bg-[#2c3442] text-[#e6ecf5] border border-[#cbd5e1]/35 font-medium'
                                    : 'text-[#9aa6b8] hover:text-[#e6ecf5] border border-transparent'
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

                    <div className="bg-[#1b2029]/85 rounded-xl p-2.5 border border-[#b4c0d0]/14 space-y-2.5">
                      {layoutMode === 'clustered' && (
                        <>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10.5px]">
                              <span className="text-[#9aa6b8]">Group Pull</span>
                              <span className="text-[#e6ecf5] font-mono tabular-nums">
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
                              aria-label="Group pull strength"
                              className="w-full h-1.5 bg-[#12151a] rounded-lg appearance-none cursor-pointer accent-[#cbd5e1]"
                            />
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10.5px]">
                              <span className="text-[#9aa6b8]">Note Spacing</span>
                              <span className="text-[#e6ecf5] font-mono tabular-nums">{nodeSpacing}px</span>
                            </div>
                            <input
                              type="range"
                              min={4}
                              max={24}
                              step={1}
                              value={nodeSpacing}
                              onChange={(e) => setNodeSpacing(Number(e.target.value))}
                              aria-label="Note spacing"
                              className="w-full h-1.5 bg-[#12151a] rounded-lg appearance-none cursor-pointer accent-[#cbd5e1]"
                            />
                          </div>
                        </>
                      )}

                      <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                        <button
                          type="button"
                          onClick={() => setSmoothTransitions((prev) => !prev)}
                          aria-pressed={smoothTransitions}
                          className={`py-1 px-2 rounded-lg border transition cursor-pointer whitespace-nowrap text-center ${
                            smoothTransitions
                              ? 'bg-[#2c3442] border-[#cbd5e1]/35 text-[#e6ecf5]'
                              : 'bg-[#242b37] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                          }`}
                          title={SCHOLARLY_TOOLTIPS.smoothMotion}
                        >
                          Smooth Motion: {smoothTransitions ? 'On' : 'Off'}
                        </button>

                        {layoutMode === 'clustered' ? (
                          <button
                            type="button"
                            onClick={() => setShowClusterHulls((prev) => !prev)}
                            aria-pressed={showClusterHulls}
                            className={`py-1 px-2 rounded-lg border transition cursor-pointer whitespace-nowrap text-center ${
                              showClusterHulls
                                ? 'bg-[#2c3442] border-[#cbd5e1]/35 text-[#e6ecf5]'
                                : 'bg-[#242b37] border-[#b4c0d0]/14 text-[#9aa6b8] hover:text-[#e6ecf5]'
                            }`}
                            title="Show or hide soft boundary outlines around each theme group."
                          >
                            Boundaries: {showClusterHulls ? 'On' : 'Off'}
                          </button>
                        ) : (
                          <div className="py-1 px-2 text-right text-[#6b778a] whitespace-nowrap truncate">
                            Core Map
                          </div>
                        )}
                      </div>

                      {layoutMode === 'clustered' && clusterLegendItems.length > 0 && (
                        <div className="pt-2 border-t border-[#b4c0d0]/12 space-y-1.5">
                          <div className="flex items-center justify-between text-[10.5px] text-[#9aa6b8]">
                            <span>Detected Groups</span>
                            {focusedClusterId ? (
                              <button
                                type="button"
                                onClick={() => setFocusedClusterId(null)}
                                className="text-[#e6ecf5] underline cursor-pointer whitespace-nowrap"
                              >
                                Show all
                              </button>
                            ) : (
                              <span className="text-[#6b778a]">Click to focus</span>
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
                                  className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg border text-left text-[11px] transition cursor-pointer ${
                                    isFocused
                                      ? 'bg-[#2c3442] border-[#cbd5e1]/45 text-[#e6ecf5]'
                                      : 'bg-[#12151a]/70 border-[#b4c0d0]/10 hover:border-[#b4c0d0]/25 text-[#cbd5e1] hover:text-[#e6ecf5]'
                                  }`}
                                  title={`Focus and center on ${cluster.label} (${cluster.count} notes)`}
                                >
                                  <span className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className="w-2 h-2 rounded-xs shrink-0"
                                      style={{ backgroundColor: cluster.color }}
                                    />
                                    <span className="truncate">{cluster.label}</span>
                                  </span>
                                  <span className="text-[10px] font-mono text-[#9aa6b8] tabular-nums shrink-0">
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

            {/* Section 2: Library & Import */}
            <div className="space-y-2.5 pt-2 border-t border-[#b4c0d0]/14">
              <h2 className="text-[11px] font-semibold tracking-wider uppercase text-[#9aa6b8] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#cbd5e1]" />
                Library & Import
              </h2>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setIsCreateNodeOpen(true)}
                  className="w-full py-2 px-3 rounded-lg text-xs font-medium text-[#e6ecf5] bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/20 hover:border-[#cbd5e1]/40 transition-colors flex items-center justify-between active:scale-[0.98] cursor-pointer"
                  title={SCHOLARLY_TOOLTIPS.newNote}
                >
                  <span className="flex items-center gap-2">
                    <PlusCircle className="w-4 h-4 text-[#cbd5e1]" />
                    <span>New Note</span>
                  </span>
                  <span className="text-[10px] font-mono text-[#9aa6b8]">N</span>
                </button>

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
                  className="w-full py-2 px-3 rounded-lg text-xs font-medium text-[#e6ecf5] border border-[#6d9b85]/45 bg-[#242b37] hover:bg-[#2c3442] transition-colors flex items-center justify-between cursor-pointer"
                  title={SCHOLARLY_TOOLTIPS.importNotes}
                >
                  <span className="flex items-center gap-2">
                    <Upload className="w-4 h-4 text-[#6d9b85]" />
                    <span>Import Notes (.md)</span>
                  </span>
                </button>
                {quickUploadStatus && (
                  <p className="text-[10.5px] text-[#6d9b85] px-1">{quickUploadStatus}</p>
                )}

                <button
                  type="button"
                  onClick={() => setIsIngestionOpen(true)}
                  className="w-full py-2 px-3 rounded-lg text-xs font-medium text-[#cbd5e1] hover:text-[#e6ecf5] border border-[#b4c0d0]/16 bg-[#1b2029] hover:bg-[#242b37] transition-colors flex items-center justify-between cursor-pointer"
                  title={SCHOLARLY_TOOLTIPS.importPdfCsv}
                >
                  <span className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[#9aa6b8]" />
                    <span>Import PDF / CSV</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsWorkspaceOpen(true)}
                  className="w-full py-2 px-3 rounded-lg text-xs font-medium text-[#e6ecf5] bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/20 hover:border-[#7e97b0]/55 transition-colors flex items-center justify-between active:scale-[0.98] cursor-pointer"
                  title={SCHOLARLY_TOOLTIPS.googleDrive}
                >
                  <span className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-[#7e97b0]" />
                    <span>Google Drive & Docs</span>
                  </span>
                  {googleUser ? (
                    <span className="flex items-center gap-1 text-[10px] text-[#6d9b85]">
                      <span className="w-2 h-2 rounded-full bg-[#6d9b85]" />
                      Synced
                    </span>
                  ) : (
                    <span className="text-[10px] text-[#9aa6b8]">Connect</span>
                  )}
                </button>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleExpandAll}
                    className="py-1.5 px-2.5 rounded-lg text-xs font-medium text-[#e6ecf5] border transition active:scale-95 bg-[#242b37] border-[#b4c0d0]/18 hover:bg-[#2c3442] flex items-center justify-center gap-1 cursor-pointer"
                    title="Expand all collapsed branches and groups"
                  >
                    <ChevronRight className="w-3.5 h-3.5 text-[#cbd5e1] rotate-90" />
                    <span>Expand All</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCollapseAll}
                    className="py-1.5 px-2.5 rounded-lg text-xs font-medium text-[#e6ecf5] border transition active:scale-95 bg-[#242b37] border-[#b4c0d0]/18 hover:bg-[#2c3442] flex items-center justify-center gap-1 cursor-pointer"
                    title="Collapse outer branches to simplify the map"
                  >
                    <ChevronRight className="w-3.5 h-3.5 text-[#9aa6b8]" />
                    <span>Collapse All</span>
                  </button>
                </div>

                {ingestedGraph.nodes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearIngested}
                    className="w-full py-1.5 px-3 rounded-lg text-xs font-medium text-[#e8b4b4] border border-[#b85c5c]/40 bg-[#b85c5c]/12 hover:bg-[#b85c5c]/22 transition active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer mt-1"
                    title="Clear custom imported notes from Sample workspace"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#b85c5c]" />
                    <span>Clear Imported Sample</span>
                  </button>
                )}

                {/* Collapsed System Tools Accordion */}
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => setSystemToolsOpen((prev) => !prev)}
                    aria-expanded={systemToolsOpen}
                    title={SCHOLARLY_TOOLTIPS.systemTools}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#1b2029] hover:bg-[#242b37] border border-[#b4c0d0]/14 text-[11px] font-medium text-[#9aa6b8] hover:text-[#e6ecf5] transition cursor-pointer"
                  >
                    <span>System Tools</span>
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        systemToolsOpen ? 'rotate-90' : ''
                      }`}
                    />
                  </button>
                  {systemToolsOpen && (
                    <div className="mt-1.5 space-y-1.5 pl-1">
                      <button
                        type="button"
                        onClick={() => setIsExportModalOpen(true)}
                        className="w-full py-1.5 px-2.5 rounded-lg text-xs font-medium text-[#e6ecf5] bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/18 transition flex items-center justify-between cursor-pointer"
                        title={SCHOLARLY_TOOLTIPS.exportGraph}
                      >
                        <span className="flex items-center gap-2">
                          <Download className="w-3.5 h-3.5 text-[#cbd5e1]" />
                          <span>Export Graph Data</span>
                        </span>
                      </button>
                      {onOpenArchitect && (
                        <button
                          type="button"
                          onClick={onOpenArchitect}
                          className="w-full py-1.5 px-2.5 rounded-lg text-xs font-medium text-[#e6c88f] bg-[#242b37] hover:bg-[#2c3442] border border-[#c89b54]/35 transition flex items-center justify-between cursor-pointer"
                          title={SCHOLARLY_TOOLTIPS.systemConsole}
                        >
                          <span className="flex items-center gap-2">
                            <Compass className="w-3.5 h-3.5 text-[#c89b54]" />
                            <span>System Console</span>
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Section 3: Map Key */}
            <div className="space-y-2 pt-2 border-t border-[#b4c0d0]/14">
              <h2 className="text-[11px] font-semibold tracking-wider uppercase text-[#9aa6b8] flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#cbd5e1]" />
                Map Key
              </h2>
              <div className="bg-[#1b2029]/85 rounded-xl p-2.5 border border-[#b4c0d0]/14 space-y-1.5 text-[11.5px]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#a3adb8]" />
                  <span className="text-[#cbd5e1]">Core Concepts</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#7e97b0]" />
                  <span className="text-[#cbd5e1]">Source Texts</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#cbd5e1]" />
                  <span className="text-[#cbd5e1]">Thinkers & Themes</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#b85c5c]" />
                  <span className="text-[#cbd5e1]">Tensions</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#c89b54]" />
                  <span className="text-[#cbd5e1]">Open Questions</span>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar Footer Controls */}
          <div className="p-3 border-t border-[#b4c0d0]/14 bg-[#1b2029]/95 flex items-center justify-between text-xs text-[#9aa6b8] flex-shrink-0">
            <span className="font-mono text-[#cbd5e1]">Zoom: {Math.round(viewport.scale * 100)}%</span>
            <button
              type="button"
              onClick={handleResetView}
              className="px-2 py-1 rounded-lg bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/18 text-[#e6ecf5] transition flex items-center gap-1 active:scale-95 cursor-pointer"
              title={SCHOLARLY_TOOLTIPS.fitAll}
            >
              <Maximize2 className="w-3 h-3" />
              <span>Fit All</span>
            </button>
          </div>
        </div>
      </aside>

      {/* 2. Sleek Boundary Toggle Button (hidden on mobile while a right drawer covers the viewport) */}
      {!(isMobile && (evidencePanelOpen || drawerOpen)) && (
        <button
          type="button"
          onClick={() => setSidebarOpen((prev) => !prev)}
          className="absolute top-4 z-40 w-8 h-8 rounded-full bg-[#181B20]/95 hover:bg-[#22262E] border border-white/[0.14] text-[#E6E8EC] flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] backdrop-blur-[14px] transition-all duration-200 active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#cbd5e1]/40"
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
      )}

      {/* 3. Main Graph Canvas Viewport Wrapper (CSS Containment strictly enforced for 60fps) */}
      <main
        ref={canvasContainerRef}
        style={{ contain: 'strict' }}
        className="relative w-full h-full overflow-hidden bg-[#111317]"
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
          aria-label="Interactive philosophical knowledge map. Enter inspects the root, arrow keys pan, plus and minus zoom, Home resets, Escape closes the inspector, Space pans canvas."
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
          className="w-full h-full cursor-grab active:cursor-grabbing block focus-visible:outline focus-visible:outline-[#cbd5e1]/60"
        />

        {/* Declared Cap & Active Mode Banner (Top-Center, Never Hidden Truncation) */}
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-auto max-w-[90%]">
          {corpusSourceMode === 'sqlite' && kgLoading && !kgPayload && (
            <div className="px-3 py-1.5 rounded-lg bg-[#181c24]/92 backdrop-blur-md border border-[#b4c0d0]/24 text-[11px] font-sans text-[#e6ecf5] whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
              Loading philosophical library…
            </div>
          )}
          {corpusSourceMode === 'demo' && (
            <div className="px-3 py-1.5 rounded-lg bg-[#242019]/92 backdrop-blur-md border border-[#c89b54]/40 text-[11px] font-sans text-[#e8cf9d] whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
              Sample Mode (50-note fixture) · Switch to Library in sidebar
            </div>
          )}
          {corpusSourceMode === 'sqlite' && adaptedKgGraph?.isAggregatedOverBudget && (
            <div className="px-3 py-1.5 rounded-lg bg-[#181c24]/92 backdrop-blur-md border border-[#b4c0d0]/24 text-[11px] font-sans text-[#e6ecf5] flex items-center gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
              <span>
                Showing up to {CLUSTER_NODE_BUDGET.toLocaleString()} notes: {adaptedKgGraph.totalBeforeCap.toLocaleString()} active notes grouped into expandable theme clusters.
              </span>
              {expandedCommunityIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedCommunityIds(new Set())}
                  className="text-[#c89b54] hover:text-[#e8cf9d] underline cursor-pointer whitespace-nowrap"
                >
                  Fold all
                </button>
              )}
            </div>
          )}
        </div>

        {/* Open-by-Default Map Key & Sizing Overlay (Bottom-Left) */}
        {corpusSourceMode === 'sqlite' && (
          <div className="absolute bottom-14 left-4 z-20 w-[252px] bg-[#181c24]/90 backdrop-blur-md border border-[#b4c0d0]/20 rounded-xl text-[11px] text-[#e6ecf5] shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
            <div className="flex items-center justify-between px-3 py-2 border-b border-[#b4c0d0]/14">
              <span className="font-semibold text-[#e6ecf5]">Map Key & Sizing</span>
              <button
                type="button"
                onClick={() => setLegendOpen((o) => !o)}
                className="text-[11px] text-[#9aa6b8] hover:text-[#e6ecf5] cursor-pointer transition-colors"
              >
                {legendOpen ? 'Hide' : 'Show'}
              </button>
            </div>
            {legendOpen && (
              <div className="p-3 space-y-3">
                {/* Node Size Metric Switch */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-[#9aa6b8]">Size Notes By</div>
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#1b2029] border border-[#b4c0d0]/16 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setNodeSizeMetric('degree')}
                      title={SCHOLARLY_TOOLTIPS.connectionsMetric}
                      className={`py-1 rounded-md cursor-pointer transition-colors ${
                        nodeSizeMetric === 'degree'
                          ? 'bg-[#2c3442] text-[#e6ecf5] font-semibold'
                          : 'text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                    >
                      Connections
                    </button>
                    <button
                      type="button"
                      onClick={() => setNodeSizeMetric('betweenness')}
                      title={SCHOLARLY_TOOLTIPS.bridgeRoleMetric}
                      className={`py-1 rounded-md cursor-pointer transition-colors ${
                        nodeSizeMetric === 'betweenness'
                          ? 'bg-[#2c3442] text-[#e6ecf5] font-semibold'
                          : 'text-[#9aa6b8] hover:text-[#e6ecf5]'
                      }`}
                    >
                      Bridge Role
                    </button>
                  </div>
                </div>

                {/* Non-Hue-Only Edge Status Key */}
                <div className="space-y-1 pt-2 border-t border-[#b4c0d0]/14 text-[11px]">
                  <div className="text-[#9aa6b8] font-medium mb-1">Line Styles (click line to inspect)</div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[#6d9b85]">━━━━ Solid</span>
                    <span className="text-[#9aa6b8]">Textual Link</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[#7e97b0]">╌╌╌ Dashed</span>
                    <span className="text-[#9aa6b8]">Philosophical Inference</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[#c89b54]">•••• Dotted</span>
                    <span className="text-[#9aa6b8]">Editorial Note</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[#b85c5c]">════ Double</span>
                    <span className="text-[#9aa6b8]">Contested Tension</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[#a3adb8]">⌒⌒ Curved</span>
                    <span className="text-[#9aa6b8]">Co-Occurrence</span>
                  </div>
                </div>

                {/* Mineral Palette Note Types */}
                <div className="space-y-1 pt-2 border-t border-[#b4c0d0]/14 text-[11px]">
                  <div className="text-[#9aa6b8] font-medium mb-1">Note Types</div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                    {(['thinker', 'text', 'concept', 'position', 'aporia', 'tradition', 'distinction', 'quote'] as const).map(
                      (k) => {
                        const sw = KG_NODE_TYPE_PALETTE[k];
                        return (
                          <div key={k} className="flex items-center gap-1.5 min-w-0">
                            <span style={{ color: sw.hex }} className="shrink-0">
                              {sw.shape}
                            </span>
                            <span className="text-[#c5d0df] truncate">{sw.label}</span>
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* Source Quotations Toggle */}
                <div className="pt-2 border-t border-[#b4c0d0]/14 flex items-center justify-between text-[11px]">
                  <span className="text-[#9aa6b8]">Source Quotations</span>
                  <button
                    type="button"
                    onClick={() => setIncludeQuotes((v) => !v)}
                    className={`px-2 py-0.5 rounded-md border cursor-pointer transition-colors ${
                      includeQuotes
                        ? 'border-[#b4c0d0]/35 bg-[#2c3442] text-[#e6ecf5]'
                        : 'border-[#b4c0d0]/16 bg-[#1b2029] text-[#9aa6b8] hover:text-[#e6ecf5]'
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
            aria-label="Note Path Trail"
            className="absolute top-4 left-1/2 -translate-x-1/2 z-30 max-w-[min(560px,calc(100vw-380px))] px-3 py-1.5 rounded-xl bg-[#181c24]/92 backdrop-blur-md border border-[#b4c0d0]/24 shadow-[0_10px_28px_rgba(0,0,0,0.5)] flex items-center gap-1.5 text-xs font-sans overflow-x-auto pointer-events-auto"
          >
            {breadcrumbItems.map((crumb, idx) => {
              const isLast = idx === breadcrumbItems.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-[#6b778a] shrink-0" />}
                  <button
                    type="button"
                    onClick={() => {
                      const target = transitionStateRef.current.positionedNodes.find((n) => n.id === crumb.id);
                      if (target) {
                        setSelectedNode(target);
                        handlePanToWorld(target.x, target.y);
                      }
                    }}
                    className={`truncate max-w-[150px] px-2 py-0.5 rounded-md transition cursor-pointer ${
                      isLast
                        ? 'text-[#e6ecf5] font-semibold bg-[#2c3442] border border-[#b4c0d0]/28'
                        : 'text-[#9aa6b8] hover:text-[#e6ecf5] hover:bg-[#242b37]'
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
                className="ml-1 px-2.5 py-0.5 rounded-md bg-[#242b37] hover:bg-[#2c3442] border border-[#b4c0d0]/28 text-[11px] font-medium text-[#e6ecf5] shrink-0 cursor-pointer transition"
                title="Isolate and focus this branch (Enter)"
              >
                Isolate Branch
              </button>
            )}

            {focusBranchNodeId && (
              <button
                type="button"
                onClick={() => setFocusBranchNodeId(null)}
                className="ml-1 px-2.5 py-0.5 rounded-md bg-[#2c3442] hover:bg-[#364052] border border-[#b4c0d0]/32 text-[11px] font-medium text-[#e6ecf5] shrink-0 flex items-center gap-1 cursor-pointer transition"
                title="Exit Branch Isolation (Esc)"
              >
                <X className="w-3 h-3 text-[#cbd5e1]" />
                Show Full Map
              </button>
            )}
          </nav>
        )}

        {/* Smoky Gunmetal Glass Hover Preview Card */}
        {(() => {
          if (!hoveredNodeId || !hoverScreenPos) return null;
          const hovered = layoutTree.find((n) => n.id === hoveredNodeId);
          if (!hovered) return null;
          const cardW = 304;
          const cardH = 152;
          const left = Math.min(
            Math.max(16, hoverScreenPos.x + 22),
            Math.max(16, canvasDimensions.width - cardW - 20)
          );
          const top = Math.min(
            Math.max(64, hoverScreenPos.y - 24),
            Math.max(64, canvasDimensions.height - cardH - 24)
          );
          const cleanTitle = formatCanvasDisplayLabel(hovered.title, hovered.nodeKind, 48);
          const cleanedDesc = cleanFragmentHeading(cleanTitle, hovered.description);
          const quoteExcerpt =
            hovered.quoteText ||
            hovered.citations?.[0]?.quoteSnippet ||
            (!cleanedDesc.isRedundantEcho ? cleanScholarlyLabel(cleanedDesc.text) : '');
          const attribution = hovered.quoteAuthor || hovered.citations?.[0]?.sourceTitle;
          const isOrphan = (hovered.degree ?? 1) === 0;

          return (
            <div
              role="tooltip"
              style={{ left, top, width: cardW }}
              className="absolute z-30 pointer-events-none rounded-xl bg-[#181c24]/92 backdrop-blur-md border border-[#b4c0d0]/24 shadow-[0_14px_38px_rgba(0,0,0,0.58)] p-3.5 transition-opacity duration-150"
            >
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <h4 className="text-xs font-semibold text-[#e6ecf5] leading-snug">
                  {cleanTitle}
                </h4>
                {hovered.isFolded && (hovered.hiddenCount || 0) > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#242b37] border border-[#b4c0d0]/24 text-[#cbd5e1] shrink-0">
                    +{hovered.hiddenCount}
                  </span>
                )}
                {isOrphan && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#242b37] border border-[#b4c0d0]/24 text-[#cbd5e1] shrink-0">
                    Unlinked
                  </span>
                )}
              </div>

              {quoteExcerpt && (
                <blockquote className="text-[11px] leading-relaxed text-[#c5d0df] italic border-l-2 border-[#7e97b0]/60 pl-2.5 my-1.5 line-clamp-3">
                  “{quoteExcerpt.slice(0, 190)}{quoteExcerpt.length > 190 ? '…' : ''}”
                </blockquote>
              )}

              <div className="flex items-center justify-between text-[11px] text-[#9aa6b8] pt-1.5 border-t border-[#b4c0d0]/14">
                <span className="text-[#cbd5e1] truncate max-w-[180px]">
                  {attribution ? `— ${cleanScholarlyLabel(attribution)}` : formatNodeRole(hovered.nodeKind || hovered.thematicGroup)}
                </span>
                <span className="tabular-nums">
                  {hovered.childCount ? `${hovered.childCount} notes` : `${hovered.degree ?? 0} links`}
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

        {/* Map Controls Floating HUD */}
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
          {!evidencePanelOpen && (
            <button
              type="button"
              onClick={() => {
                setEvidencePanelOpen(true);
              }}
              className="px-3 py-2.5 rounded-xl bg-[#181B20]/92 text-[#E6E8EC] border border-white/[0.08] hover:border-[#c89b54]/40 hover:bg-[#22262E] backdrop-blur-[14px] transition active:scale-95 cursor-pointer shadow-lg flex items-center gap-1.5 text-xs font-medium"
              title="Open Inquiry Sidebar & Philosophical Companion"
              aria-label="Open Inquiry Sidebar"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#c89b54]" />
              <span>Inquiry</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setViewport((v) => ({ ...v, scale: Math.min(4.0, (Number.isFinite(v.scale) ? v.scale : 0.85) * 1.2) }))
            }
            className="p-2.5 rounded-xl bg-[#181B20]/92 text-[#E6E8EC] border border-white/[0.08] hover:border-white/[0.2] hover:bg-[#22262E] backdrop-blur-[14px] transition active:scale-95 cursor-pointer shadow-lg"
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
            className="p-2.5 rounded-xl bg-[#181B20]/92 text-[#E6E8EC] border border-white/[0.08] hover:border-white/[0.2] hover:bg-[#22262E] backdrop-blur-[14px] transition active:scale-95 cursor-pointer shadow-lg"
            title="Zoom Out (-)"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleResetView}
            className="p-2.5 rounded-xl bg-[#181B20]/92 text-[#E6E8EC] border border-white/[0.08] hover:border-white/[0.2] hover:bg-[#22262E] backdrop-blur-[14px] transition active:scale-95 cursor-pointer shadow-lg"
            title="Fit All (Home)"
            aria-label="Fit All"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="p-2.5 rounded-xl bg-[#181B20]/92 text-[#E6E8EC] border border-white/[0.08] hover:border-white/[0.2] hover:bg-[#22262E] backdrop-blur-[14px] transition active:scale-95 cursor-pointer shadow-lg"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Canvas Navigation Hints & Zoom Scale (Bottom-Left) */}
        <footer className="absolute bottom-4 left-4 z-20 flex flex-wrap items-center gap-2 text-[10px] sm:text-[11px] font-sans text-[#9aa6b8] pointer-events-none">
          <span className="hidden sm:inline px-2.5 py-1 rounded-lg bg-[#181c24]/88 backdrop-blur-md border border-[#b4c0d0]/18 shadow-sm">
            Arrows: Move · Enter: Focus · Space: Collapse / Pan
          </span>
          <span className="hidden md:inline px-2.5 py-1 rounded-lg bg-[#181c24]/88 backdrop-blur-md border border-[#b4c0d0]/18 shadow-sm tabular-nums">
            /: Search · +/-: Zoom ({Math.round(viewport.scale * 100)}%) · Home: Fit All
          </span>
        </footer>

        {/* Accessible Reading-First Note Inspector Drawer */}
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
          dataMode={corpusSourceMode}
          onIsolateBranch={(id) => setFocusBranchNodeId(id)}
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

        {/* Right-Sidebar Nihiltheism Inquiry Drawer with Embedded Philosophical Companion */}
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
          onAskCompanion={(payload: AskCompanionPayload) => {
            setEvidencePanelOpen(true);
            handleToggleCompanionExpanded(true);
            setPendingCompanionPrompt({
              id: `evidence_ask_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              prompt: payload.prompt,
              targetTitle: payload.targetTitle,
            });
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
          companionSlot={
            <PhilosopherChatDrawer
              embedded
              isExpanded={companionExpanded}
              onToggleExpanded={handleToggleCompanionExpanded}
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
              incomingCompanionPrompt={pendingCompanionPrompt}
              onConsumeCompanionPrompt={() => setPendingCompanionPrompt(null)}
            />
          }
        />
      </main>
    </div>
  );
};

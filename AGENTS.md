# AGENTS.md — Repository Orientation & Engineering Pointers

## Runtime & Entrypoints
- **Stack**: Bun 1.2+, React 18, TypeScript 5.5, Vite 8, Tailwind CSS 4, `d3@^7.9.0`, Express 4, SQLite (WAL + FTS5).
- **Server entrypoint**: `server.ts` (default `PORT=3000`, `HOST=127.0.0.1`; mounts Vite middleware in dev and serves `dist/` in production).
- **Client entrypoints**:
  - `/` — `src/components/TopologyVisualizer.tsx` (Canvas 2D epistemic hypermap backed by live server SQLite `/api/kg/*` as primary store, with explicit `Demo (50)` toggle over browser-local IndexedDB `src/storage/GraphStorage.ts`).
  - `/architect` — SQLite-backed Nihiltheism Architect research console (`server/db.ts`, `server/services.ts`).

## Storage & Single Write Paths
- **Server relational store**: `server/db.ts` initializes `data/nihiltheism.db` (WAL, FTS5, foreign keys enabled). Architect mutations route through `server/services.ts`; closed v1.0.0 Knowledge Graph mutations route through `server/kgService.ts` (`kg_sources`, `kg_nodes`, `kg_quotes`, `kg_quotes_fts`, `kg_edges`, `kg_discourse_edges`, `kg_audit_runs`) using transactional `SAVEPOINT` rollbacks.
- **Deterministic Markmap Ingestion (`server/markmapIngest.ts`, `shared/kgTypes.ts`)**: Enforces the closed v1.0.0 ontology (12 node types, 16 Layer A edge types, comparative `editorial` + mandatory `scope_note` reification guard, strict Layer B co-occurrence separation at `window_size = 6`), 100% verbatim UTF-16 offset quote verification, subtree deduplication, `wiki_vault` layer isolation, and Infranodus-lineage structural analytics (degree, normalized Brandes betweenness, clustering, greedy modularity @ `RESOLUTION = 1.0`, top-K brokers, structural holes, over-attention bias). Auto-ingests the 1.5 MB attached corpus idempotently by SHA-256 on server startup and exposes `/api/kg/{graph,span,search,audit,ingest,rebuild}`.
- **Client graph store & Evidence UI**: `src/services/kgApi.ts` and `src/utils/kgCanvasLayout.ts` adapt `/api/kg/graph` into `TopologyVisualizer.tsx` with `CLUSTER_NODE_BUDGET = 1500` community super-node aggregation, 1-click Edge Evidence Inspection, and `src/components/EvidenceInsightsPanel.tsx` (`Evidence | Insights | Audit Ledger` + deterministic Rebuild). Legacy Demo mode remains isolated in `src/storage/GraphStorage.ts`.
- **Immutability boundary**: `projectViewGraph` (`src/utils/graphSpatialEngine.ts`) and `projectKgCanvasGraph` (`src/utils/kgCanvasLayout.ts`) produce canonical positioned nodes. Post-projection layers (`src/utils/epistemicClusterEngine.ts`, `src/utils/nodeMetrics.ts`) operate strictly on cloned render structures and never mutate canonical nodes, edges, or `GraphStorage`.

## Force-Directed Transition Engine (`src/utils/epistemicClusterEngine.ts`)
- **Registry**: `CLUSTER_DIMENSION_REGISTRY` exposes the 6 baseline dimensions (`ACTIVE_CLUSTER_DIMENSIONS`: `originType` default + `thematicGroup`, `systemStage`, `epistemicType`, `warrant`, `epistemicStatus`) plus 5 corpus dimensions (`CORPUS_CLUSTER_DIMENSIONS`: `part`, `tradition`, `thematicCrossCut`, `chamber`, `community`; combined as `ALL_CLUSTER_DIMENSIONS`). `classifyNodeOriginType` enforces strict priority: `ingested -> citation -> primary -> unclassified`.
- **Custom Forces & Composer**: `createClusterAttractionForce(centroids, strength)`, `createCanonicalReturnForce(strength)` (with `Number.isFinite` guards), and `composeTransitionForces(...)` composing deterministically seeded (`d3.randomLcg(0.31415926535)`) stopped `d3.forceSimulation` instances for `'clustered'` vs `'standard'` modes.
- **Ref-Driven Controller**: `ClusterTransitionController` (`createClusterTransitionController(driver?)`) maintains an in-place mutable `stateRef` (and `bindStateRef(ref)` for React-compatible refs) plus both manual `stepTick(count, elapsedMsOverride?)` and a cancellation-safe self-managed `requestAnimationFrame` loop (`startAnimationLoop`, `stopAnimationLoop`, `isAnimating`, `autoLoop` with generation guarding, injectable `AnimationFrameDriver`, and `DEFAULT_TRANSITION_DURATION_MS = 200` budget enforcement).
  - Supports strict `PositionedVisualNode` object-identity preservation across layout transitions (`standard <-> clustered`), in-place `syncForceParameters(patch)` and `syncClusterMemberships(nodes, edges)`, seamless mid-flight handoff (`0.25x` damped velocity), exact zero-drift canonical return on `standard` settlement, throttled `d3.polygonHull` cadence (every 3rd tick, or 5th tick above `CLUSTER_NODE_BUDGET = 1500`), smooth `hullAlpha` interpolation, stale-bucket pruning on topology shrinkage, `cancel()`, and `reset()`.
- **Canvas UI Binding (`src/components/TopologyVisualizer.tsx`)**: Binds a single `transitionStateRef` via `controller.bindStateRef(...)` (eliminating 5 mirrored refs), routes gravity/spacing sliders through a slider-change-guarded `syncForceParameters` effect, drives `stepTick(budgetTicks, elapsedMs)` per frame in the 60fps Canvas loop within `DEFAULT_TRANSITION_DURATION_MS = 200`, and invokes `controller.reset()` on workspace clear and unmount.

## Verification Commands
```bash
bun run typecheck                        # tsc --noEmit
bun run build                            # tsc && vite build
bun tests/markmapKg.test.ts              # v1.0.0 KG Markmap ingestion, span verification & SQLite rebuild (10 tests)
bun tests/epistemicClusterEngine.test.ts # ClusterTransitionController & dimension tests (17 tests)
bun tests/nodeMetrics.test.ts            # Node analytics D3 metric adapters (6 tests)
bun tests/spatial.test.ts                # Spatial projection & GraphStorage tests (9 tests)
bun run test                             # Server SQLite/FTS5 acceptance suite (15 tests)
bun run test:regression                  # Server regression suite (18 tests)
```

## Recent Changelog Pointers
- **2026-11-23**: Shipped closed v1.0.0 SQLite Knowledge Graph ingestion (`shared/kgTypes.ts`, `server/markmapIngest.ts`, `server/kgService.ts`), `/api/kg/*` routes with boot-time SHA-256 auto-ingest of the 1.5 MB Nihiltheism export, `Wiki Vault` + `Layer B` toggles, `EvidenceInsightsPanel`, 11-dimension Canvas clustering, 1-click Edge Evidence Inspection, and 10 new verification tests (`tests/markmapKg.test.ts`).
- **2026-11-20**: Integrated `ClusterTransitionController` into `src/components/TopologyVisualizer.tsx` via single bound `transitionStateRef` (`bindStateRef`), slider-guarded `syncForceParameters`, per-frame `elapsedMs` 200ms-budget stepping, and `reset()` on workspace clear/unmount.
- **2026-11-20**: Extended `ClusterTransitionController` in `src/utils/epistemicClusterEngine.ts` with in-place `syncForceParameters` & `syncClusterMemberships`, strict live `PositionedVisualNode` object-identity preservation across layout transitions, and `DEFAULT_TRANSITION_DURATION_MS = 200` animation budget enforcement; expanded `tests/epistemicClusterEngine.test.ts` to 17 tests.
- **2026-11-20**: Completed `ClusterTransitionController` with extracted `composeTransitionForces`, in-place `stateRef` / `bindStateRef`, and generation-guarded `requestAnimationFrame` loop (`startAnimationLoop`, `stopAnimationLoop`, `isAnimating`, `autoLoop`, injectable `AnimationFrameDriver`).
- **2026-10-07**: Replaced legacy provider SDK with server-only OpenRouter client, transactional savepoints, and 15 acceptance + 18 regression tests (`REVIEW.md`).

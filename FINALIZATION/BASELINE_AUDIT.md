# HYPERMARKMAP_COSMIC — PASS 1 BASELINE AUDIT

**Repository**: `Hypermarkmap_cosmic` (`JOURNAL314 Ω · Nihiltheistic Hypermap`)
**Workspace**: `/app/applet`
**Audit Timestamp**: 2026-11-26
**Stack**: Bun 1.2+, React 18, TypeScript 5.5, Vite 8, Tailwind CSS 4, `d3@^7.9.0`, HTML5 Canvas 2D, Express 4, SQLite (WAL + FTS5)

---

## 1. Baseline Verification Measurements

| Command / Suite | Baseline Status | Measured Output |
| --- | --- | --- |
| `bun run typecheck` (`tsc --noEmit`) | **FAIL (1 error)** | `src/services/atlasApi.ts(14,8): error TS2307: Cannot find module '../data/fallbackAtlasCorpus'` |
| `bun tests/epistemicClusterEngine.test.ts` | **PASS** | `17 pass, 0 fail` (N=1600 settled in 49 ticks, 1027.9 ms total, 20.98 ms/tick) |
| `bun tests/nodeMetrics.test.ts` | **PASS** | `6 pass, 0 fail` |
| `bun tests/spatial.test.ts` | **PASS** | `9 pass, 0 fail` |
| `bun tests/markmapKg.test.ts` | **PASS** | `10 pass, 0 fail` (13,706 KG nodes, 18,932 Layer A edges, 3,251 verified quotes) |

---

## 2. Capability Matrix (Pre-Upgrade State)

| Capability Area | Current Status | Notes |
| --- | --- | --- |
| Primary `/` Entrypoint (`TopologyVisualizer.tsx`) | **Broken / Displaced** | `src/App.tsx` mounted `<CosmicForceAtlas />` instead of `<TopologyVisualizer />`. |
| SQLite KG Corpus (`/api/kg/*`) & Demo (50) Mode | **Working** | Live `/api/kg/graph` + `EvidenceInsightsPanel` + `ClusterTransitionController` intact. |
| Offline Fallback API (`/api/philovoid/graph`) | **Broken Build** | `src/services/atlasApi.ts` imported deleted `../data/fallbackAtlasCorpus`. |
| Deterministic Markdown → Normalized Tree Contract | **Partial** | `MarkdownParser.ts` parses headings/paragraphs/blockquotes/wikilinks, but lacks nested list hierarchy, explicit normalized tree model (`{ id, label, depth, parentId, children, sourceRange, type, metadata, collapsed }`), and Live Source Sync. |
| Live Markdown Editor Sync (Debounced, Viewport-Preserving) | **Missing** | No live editable Markdown drawer synced to Canvas with preserved pan/zoom/selection. |
| Collapse / Expand (Node, Subtree, Depth N, All) + Count Badges | **Partial** | Only basic baseline `_collapsed` toggle; no collapse-to-depth `N`, no descendant count badges (`Title (14)`). |
| Focus Mode + Clickable Breadcrumb Trail | **Missing** | No branch isolation dimming unrelated subtrees; no interactive `Root → Branch → Sub-branch` breadcrumb bar. |
| Search Across Collapsed Subtrees (Non-Mutating Reveal) | **Missing** | Search highlights matches on visible nodes only; does not temporarily reveal matches inside collapsed branches without mutating collapse state; no `Prev/Next` match cycling with `X of Y` counter. |
| Full Keyboard Navigation (`Arrows`, `Enter`, `Space`, `/`, `Ctrl+F`, `+/-`, `Home`, `Esc`) | **Partial** | Only `Space` pan + basic `Escape` clear; missing hierarchy arrow traversal, `Enter` focus, `/` / `Ctrl+F` search focus, `+/-` zoom, `Home` fit. |
| Publication-Grade Visual Exports (`SVG`, `PNG`, `Markdown`, `JSON`) | **Partial** | `ExportTopologyModal.tsx` exports JSON only; no unclipped SVG, retina PNG (dark/transparent), or Markdown outline export. |
| Luminous Cosmic Visual Fidelity (`image_2e60a0.jpg`) | **Partial** | Canvas creates per-frame unmemoized `createRadialGradient`, lacks 4-point diffraction flares on hubs, uses single-color cyan edges instead of smooth cyan-to-violet gradient cubic-bezier filaments, lacks glassmorphic hover quote card, and contains purple-washed UI panels (`bg-purple-950` etc.). |
| Security Hardening (XSS / Raw HTML / URL / SVG Escaping) | **Partial** | `sanitizeExternalUrl` exists in `src/utils/url.ts`, but `MarkdownParser.ts` and `NodeInspectorDrawer.tsx` do not strip raw HTML tags or inline `on*=` handlers; no SVG XML escaping module yet. |
| Large-Map Performance (100–2,500+ Nodes) & Reduced Motion | **Partial** | `CLUSTER_NODE_BUDGET = 1500` exists, but per-frame gradient creation slows 1,500–2,500 orb rendering; no `prefers-reduced-motion` hook or UI Reduced Motion toggle. |

---

## 3. Defect Ledger

| ID | Severity | Location | Description | Planned Pass |
| --- | --- | --- | --- | --- |
| D-01 | **BLOCKER** | `src/services/atlasApi.ts:14` | Broken import of deleted `../data/fallbackAtlasCorpus` breaks `tsc --noEmit` and Vite build. | Pass 1 |
| D-02 | **BLOCKER** | `src/App.tsx:97` | `/` route mounts `<CosmicForceAtlas />` instead of `<TopologyVisualizer />` (`Hypermarkmap_cosmic` Canvas 2D workstation). | Pass 1 |
| D-03 | **MAJOR** | `src/utils/hypermarkmapEngine.ts` (missing) & `src/services/parsers/MarkdownParser.ts` | Missing deterministic normalized tree model supporting `# H1`–`###### H6`, nested ordered/unordered lists, mixed headings & lists, attributed blockquotes, fenced code blocks (`#` inside fences ignored), Unicode/math/emoji, duplicate/empty headings, depth 20+, headingless docs, and preserved orphans. | Pass 2 |
| D-04 | **MAJOR** | `src/services/parsers/MarkdownParser.ts` & `src/components/NodeInspectorDrawer.tsx` | Raw HTML tags (`<script>`, `<img onerror=...>`, inline `on*=` attributes) not stripped at Markdown parse/render boundaries. | Pass 2 |
| D-05 | **MAJOR** | `src/components/TopologyVisualizer.tsx` | Missing memoized radial orb sprite cache, 4-point diffraction flares on central hubs, cyan-to-violet gradient sweeping cubic-bezier filaments, radial mandala depth rings, and floating translucent dark gunmetal glassmorphic hover quote card (1px glowing cyan border). | Pass 3 |
| D-06 | **MAJOR** | `src/components/TopologyVisualizer.tsx`, `CosmicFloatingHUD.tsx`, `ExportTopologyModal.tsx`, `NodeInspectorDrawer.tsx` | Purple-washed UI panels (`bg-purple-950`, `border-purple-700`, `accent-purple-400`) violate the dark gunmetal + 1px glowing cyan glassmorphic HUD contract; cryptic shorthand labels need clean formatting. | Pass 3 |
| D-07 | **MAJOR** | `src/components/TopologyVisualizer.tsx` | Missing Collapse/Expand to Depth `N`, descendant count badges (`Title (N)`), Focus Mode + clickable ancestry breadcrumb bar, non-mutating search reveal inside collapsed branches (`X of Y`, `Prev/Next`), full keyboard traversal, and debounced Live Markdown Source Drawer preserving pan/zoom/selection. | Pass 4 |
| D-08 | **MAJOR** | `src/components/ExportTopologyModal.tsx` | Missing unclipped high-res **SVG**, **PNG** (dark/transparent toggle), and **Markdown** exports stripped of UI chrome. | Pass 4 |
| D-09 | **MINOR** | `src/components/TopologyVisualizer.tsx` | No `prefers-reduced-motion: reduce` media query listener or explicit Reduced Motion / Complexity UI toggle. | Pass 3 & 5 |
| D-10 | **MINOR** | `tests/` | Missing adversarial Markdown contract, XSS sanitization, non-mutating collapsed search reveal, export validation, and 100/500/1,000/2,500-node performance benchmark tests. | Pass 5 |

---

## 4. Visual Gap Analysis vs. Target Aesthetic (`image_2e60a0.jpg`)

1. **Atmosphere**: Existing canvas renders basic circular dots on `#030712`; needs deeper `#03060d` abyssal cosmos, multi-depth starfield parallax, and subtle concentric radial mandala / geometric wireframe depth rings (toggleable via Reduced Motion).
2. **Nodes (Orbs)**: Existing canvas allocates `ctx.createRadialGradient` per node per frame without diffraction flares or offscreen halo caching. Target requires luminous multi-layer orbs (bright white-cyan core + expansive soft radial halo + subtle 4-point diffraction flare on central hubs, medium cyan/violet branches, crisp luminous leaf stars) with explicit visual states (`normal`, `hover`, `selected`, `focused`, `search match`, `collapsed` with descendant count badge).
3. **Edges (Filaments)**: Existing hierarchical edges use uniform cyan strokes. Target requires sweeping organic cubic-bezier light filaments transitioning smoothly from luminous cyan (`#00f0ff`) to cosmic violet (`#8b5cf6` / `#a78bfa`), intensifying along active focus conduits and dimming cleanly outside focus.
4. **Hover Card & HUD**: Target demands a translucent dark gunmetal glassmorphic hover card with a crisp 1px glowing cyan border, crisp sans-serif title, verbatim philosophical blockquote, and distinct thinker attribution, plus clean gunmetal/cyan floating controls with zero purple-washed panels.

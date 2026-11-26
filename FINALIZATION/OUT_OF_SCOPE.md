# HYPERMARKMAP_COSMIC — OUT OF SCOPE & ANTI-DRIFT LOG

Items explicitly deferred to preserve focus, architectural cohesion, and non-destructive stability during the 5-pass production finalization:

1. **Multi-user CRDT / WebSocket Collaborative Editing**: Single-user scholarly workstation with server SQLite persistence and local Live Markdown sync; real-time multiplayer presence is out of scope.
2. **Server-Side Headless Browser PDF/PNG Rendering**: High-resolution SVG and 2x Retina PNG exports are generated deterministically client-side directly from the normalized graph geometry without requiring Puppeteer/Playwright on the server.
3. **External LLM Auto-Rewriting of Primary Source Quotes**: Prohibited by scholarly evidence integrity; quotations remain strictly verbatim and span-verified.
4. **Rewriting SQLite KG Schema v1.0.0**: The closed 12-node / 16-edge SQLite Knowledge Graph schema (`server/kgService.ts`, `server/markmapIngest.ts`) is verified (10/10 tests) and preserved intact.
5. **Removing `/architect` or `/atlas3d` Secondary Routes**: Secondary routes remain mounted and compilable while `/` serves the upgraded `Hypermarkmap_cosmic` Canvas 2D workstation (`TopologyVisualizer`).

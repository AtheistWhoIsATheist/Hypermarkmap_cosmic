# PHILOVOID System Architecture

## 1. Environment Reconciliation & Architectural Ground Truth

This repository (`/app/applet`, package `nihiltheism-architect` v1.1.0) is a full-stack **React 18 + Vite 8 + Express 4 + Node 22 native TypeScript + SQLite (WAL + FTS5)** scholarly knowledge-graph application hosting three integrated workspaces:

- **`/` (`TopologyVisualizer.tsx`)** — Canvas 2D Hypermarkmap & Knowledge Graph workstation with `EvidenceInsightsPanel.tsx` and `PhilosopherChatDrawer.tsx`.
- **`/architect` (`ArchitectShell.tsx`)** — SQLite-backed Nihiltheism Architect console (sources, passages, claims, objections, contradictions, manuscript, research jobs).
- **`/atlas3d` (`CosmicForceAtlas.tsx`)** — 3D WebGL force-directed graph served by `server/philovoidAdapter.ts`.

Rather than creating a disconnected Obsidian plugin or competing database, the PHILOVOID Complete Agent Intelligence architecture is integrated **nondestructively** into the existing runtime, SQLite store (`data/nihiltheism.db`), Gemini companion pipeline (`server/geminiChatService.ts`), Express API (`server.ts`), and React UI (`PhilosopherChatDrawer.tsx` & `EvidenceInsightsPanel.tsx`). Obsidian-specific runtime APIs (`Plugin`, `Vault`, `WorkspaceLeaf`) are not present in this web environment and are explicitly reported as untested in `/PHILOVOID Verification Report.md`.

---

## 2. Canonical Instruction Architecture & Trust Boundary

```
/PHILOVOID Master Prompt.md  ──┐
                               ├──► server/masterPromptLoader.ts
/Nihiltheism Constitution.md ──┘       • SHA-256 hashing & mtime/size cache invalidation
                                       • Explicit failure if missing/corrupted (no silent stub)
                                       • Adaptive modular assembly + deduplication
                                       • Prompt-injection fencing (<untrusted_documentary_evidence>)
                                                      │
                                                      ▼
                                         server/geminiChatService.ts
                                           1. classifyPhilosophicalTask()
                                           2. assembleRuntimeInstructions()
                                           3. 3-Tier Context Cascade + Counter-Witness Retrieval
                                           4. @google/genai 4-Tier Capability-Gated Streaming
                                           5. Deterministic Citation + Verbatim Quote Audit
                                           6. auditInferenceFirewall() + evaluateCompletionGates()
                                           7. Emit ChatVerifiedPayload + ChatGovernanceReport
```

### Key Invariants
1. **Single Canonical Runtime Entry Point**: `PHILOVOID Master Prompt.md` is loaded dynamically at runtime; edits on disk automatically invalidate the loader cache via `mtimeMs` and byte-size checks.
2. **Trust-Boundary Separation**: Trusted runtime instructions are enclosed in `<trusted_runtime_master_prompt ...>` and always precede retrieved documentary text, which is stripped of spoofing tags and fenced inside `<untrusted_documentary_evidence label="..." treat_as="data_only">`.
3. **Zero Client Secret Exposure**: All AI calls execute server-side (`server/geminiChatService.ts` / `server/openrouter.ts`); no API key UI exists in the browser.

---

## 3. Epistemic Governance & Persistence Layer (`server/db.ts`, `server/philovoidIntelligence.ts`)

Six additive SQLite tables extend `data/nihiltheism.db` without altering existing Architect or closed v1.0.0 KG tables:

| Table | Purpose | Enforced Constitutional Law |
| --- | --- | --- |
| `philovoid_claims` | Atomic Claim–Evidence Ledger (`claim_family_id`, `revision_id`, `supersedes_id`, 6-axis `ConfidenceVector`, closure flags, `source_ancestry_json`) | `AX-16`, `AX-19`, `AX-20`, `AX-21` (Quarantine gates `T1–T3`) |
| `philovoid_aporias` | Persistent Aporia Registry idempotently seeded with `AP-01..AP-13` | `AX-12` (Mandatory Aporia Preservation) |
| `philovoid_counter_witnesses` | Seeded with Camus, Zapffe, Ligotti, Tønnessen, Cioran + extensible | `AX-13`, `AX-15` (Counter-Witness & Stage-5 Non-Fit) |
| `philovoid_doctrine_mutations` | Noncanonical doctrine proposals + explicit authorial authorization ledger | `AX-22` (Always `PROPOSED_NONCANONICAL`; explicit `authorized: true` + `authorized_by`) |
| `philovoid_research_sessions` | Bounded IIDP (Alpha–Theta) cycles, frozen scope, null-cycle streaks, checkpoints | `AX-23` (Scope-Expansion Reset Law), `AX-25` (`G1–G10`) |
| `philovoid_arch_records` | ARCH adequacy claims, advance falsifiers, and counterexample invalidations | `AX-24` (ARCH Counterexample Reset Law) |

All multi-row state transitions execute inside transactional SQLite `SAVEPOINT` blocks using strictly parameterized SQL queries.

---

## 4. API & UI Integration Map

### REST API Endpoints (`/api/philovoid/intelligence/*`)
- **Read-Only**: `GET /manifest`, `/overview`, `/claims`, `/aporias`, `/counter-witnesses`, `/mutations`, `/sessions`, `/arch`.
- **Stateless Analysis**: `POST /classify`, `POST /audit-text`.
- **Governed Writes** (protected by existing same-origin guard, optional `WRITE_API_KEY` Bearer middleware, rate limiter, and constitutional domain guards):
  - `POST /claims`, `POST /claims/:id/revise`
  - `POST /aporias`, `POST /counter-witnesses`
  - `POST /mutations` (forced `PROPOSED_NONCANONICAL`), `POST /mutations/:id/review` (requires `authorized: true` + `authorized_by`)
  - `POST /sessions`, `POST /sessions/:id/step`, `POST /sessions/:id/expand-scope`
  - `POST /arch`, `POST /arch/:id/counterexample`

### Progressive-Disclosure UI Surfaces
- **`src/components/PhilosopherChatDrawer.tsx`**: Processing Intensity toggle (`Focused | Comp | Max`), live SSE retrieval telemetry, inline amber Inference Firewall warnings, and collapsible `Audit Gates` disclosure (`G1–G10`, Master Prompt SHA-256 hash, activated modules, counter-witness count).
- **`src/components/EvidenceInsightsPanel.tsx` (`Governance` Tab)**: Master Prompt manifest readout, Aporia Registry (`AP-01..AP-13`), Counter-Witness Registry, Doctrine Mutation Control with explicit authorial approval buttons, live Inference Firewall prose auditor, bounded IIDP sessions with `Expand Scope (Reset)`, and ARCH counterexample logging.

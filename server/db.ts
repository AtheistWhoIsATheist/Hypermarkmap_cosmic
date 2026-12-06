/**
 * SQLite Database Connection & Schema using Node 22 native node:sqlite
 * Includes FTS5 full text search virtual tables
 */

import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

function resolveWritableDataDir(): string {
  const preferred = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'nihiltheism-data');
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true });
    }
    return fallback;
  }
}

const DATA_DIR = resolveWritableDataDir();

export const DB_PATH = path.join(DATA_DIR, 'nihiltheism.db');

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!_db) {
    _db = new DatabaseSync(DB_PATH);
    _db.exec('PRAGMA foreign_keys = ON;');
    _db.exec('PRAGMA busy_timeout = 5000;');
    _db.exec('PRAGMA journal_mode = WAL;');
    initSchema(_db);
  }
  return _db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      media_type TEXT NOT NULL,
      sha256_hash TEXT NOT NULL,
      import_timestamp TEXT NOT NULL,
      extraction_method TEXT NOT NULL,
      content_completeness TEXT NOT NULL, -- 'complete', 'partial', 'summary_only'
      extraction_warnings TEXT NOT NULL, -- JSON array
      storage_path TEXT NOT NULL,
      passage_count INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS passages (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      passage_index INTEGER NOT NULL,
      text TEXT NOT NULL,
      page_number INTEGER, -- NULL for summary or when unavailable
      section_heading TEXT,
      char_offset_start INTEGER NOT NULL,
      char_offset_end INTEGER NOT NULL,
      warnings TEXT NOT NULL DEFAULT '[]', -- JSON array
      FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE
    );

    -- Full Text Search virtual table for passages
    CREATE VIRTUAL TABLE IF NOT EXISTS passages_fts USING fts5(
      id UNINDEXED,
      source_id UNINDEXED,
      text,
      section_heading
    );

    CREATE TABLE IF NOT EXISTS concepts (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      canonical_term TEXT NOT NULL,
      definition TEXT NOT NULL,
      senses TEXT NOT NULL, -- JSON array of distinguished senses
      thesis TEXT,
      limit_condition TEXT,
      status TEXT NOT NULL, -- STATED, INFERRED, UNCERTAIN, PROPOSED
      tags TEXT NOT NULL DEFAULT '[]', -- JSON array
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS claims (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      text TEXT NOT NULL,
      claim_type TEXT NOT NULL,
      fidelity_label TEXT NOT NULL,
      source_attributions TEXT NOT NULL DEFAULT '[]', -- JSON array of attributions
      premise_claim_ids TEXT NOT NULL DEFAULT '[]', -- JSON array
      concise_inference_summary TEXT,
      warrant_category TEXT NOT NULL, -- W0 .. W5
      support_status TEXT NOT NULL, -- unreviewed, supported, partial, disputed, unsupported
      objection_ids TEXT NOT NULL DEFAULT '[]', -- JSON array
      revision_status TEXT NOT NULL DEFAULT 'current',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS objections (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      claim_id TEXT NOT NULL,
      title TEXT NOT NULL,
      counter_argument TEXT NOT NULL,
      rival_model TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL,
      reply TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS relations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      source_entity_id TEXT NOT NULL,
      source_entity_type TEXT NOT NULL,
      relation_type TEXT NOT NULL,
      target_entity_id TEXT NOT NULL,
      target_entity_type TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS contradictions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      claim_a_id TEXT NOT NULL,
      claim_b_id TEXT NOT NULL,
      relevant_senses TEXT NOT NULL,
      conflict_type TEXT NOT NULL,
      proposed_resolution TEXT,
      remaining_disagreement TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS corrections (
      code TEXT PRIMARY KEY, -- CR-01 .. CR-12
      title TEXT NOT NULL,
      source_assertion TEXT NOT NULL,
      critical_revision TEXT NOT NULL,
      constitutional_rationale TEXT NOT NULL,
      enforced_in_system INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS revisions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      original_content TEXT NOT NULL,
      proposed_content TEXT NOT NULL,
      role TEXT NOT NULL, -- analyst, critic, editor
      rationale TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS review_decisions (
      id TEXT PRIMARY KEY,
      revision_id TEXT NOT NULL,
      decision TEXT NOT NULL, -- accepted, rejected
      reviewer_notes TEXT NOT NULL,
      decided_at TEXT NOT NULL,
      FOREIGN KEY (revision_id) REFERENCES revisions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS research_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      target_nodes TEXT NOT NULL, -- JSON array
      max_cycles INTEGER NOT NULL DEFAULT 3,
      max_requests INTEGER NOT NULL DEFAULT 36,
      current_cycle INTEGER NOT NULL DEFAULT 0,
      requests_executed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'queued',
      candidate_additions INTEGER NOT NULL DEFAULT 0,
      accepted_additions INTEGER NOT NULL DEFAULT 0,
      rejected_additions INTEGER NOT NULL DEFAULT 0,
      duplicate_proposals INTEGER NOT NULL DEFAULT 0,
      checkpoint_data TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS job_events (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      payload TEXT,
      timestamp TEXT NOT NULL,
      FOREIGN KEY (job_id) REFERENCES research_jobs(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS manuscript_sections (
      id TEXT PRIMARY KEY,
      chapter_number INTEGER NOT NULL UNIQUE,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      word_count INTEGER NOT NULL,
      definitions_scope TEXT NOT NULL,
      developed_argument TEXT NOT NULL,
      counterargument TEXT NOT NULL,
      reply_or_revision TEXT NOT NULL,
      epistemic_status TEXT NOT NULL,
      cross_references TEXT NOT NULL DEFAULT '[]',
      open_questions TEXT NOT NULL DEFAULT '[]',
      full_text TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hypermap_nodes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      parent_id TEXT,
      root_tree_id TEXT NOT NULL,
      title TEXT NOT NULL,
      node_type TEXT NOT NULL,
      warrant_category TEXT,
      payload_text TEXT NOT NULL,
      epistemic_status TEXT NOT NULL DEFAULT 'supported',
      paradox_relation TEXT,
      fidelity_label TEXT DEFAULT 'STATED',
      claim_id TEXT,
      passage_id TEXT,
      order_index INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_hypermap_parent ON hypermap_nodes(parent_id);
    CREATE INDEX IF NOT EXISTS idx_hypermap_root ON hypermap_nodes(root_tree_id);

    -- Closed Epistemic Knowledge Graph v1.0.0 tables (Layer A / Layer B strictly separated)
    CREATE TABLE IF NOT EXISTS kg_sources (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      media_type TEXT NOT NULL,
      sha256 TEXT NOT NULL UNIQUE,
      byte_length INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      ingested_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'compiled',
      schema_version TEXT NOT NULL DEFAULT '1.0.0'
    );

    CREATE TABLE IF NOT EXISTS kg_nodes (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      type TEXT NOT NULL,
      label TEXT NOT NULL,
      subtitle TEXT,
      layer TEXT NOT NULL DEFAULT 'core_journal314',
      part_label TEXT,
      tradition_label TEXT,
      thematic_cross_cut TEXT,
      chamber_label TEXT,
      community_id INTEGER,
      degree INTEGER NOT NULL DEFAULT 0,
      betweenness REAL NOT NULL DEFAULT 0,
      clustering REAL NOT NULL DEFAULT 0,
      char_start INTEGER NOT NULL DEFAULT 0,
      char_end INTEGER NOT NULL DEFAULT 0,
      heading_path_json TEXT NOT NULL DEFAULT '[]',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      schema_version TEXT NOT NULL DEFAULT '1.0.0',
      FOREIGN KEY (source_id) REFERENCES kg_sources(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS kg_quotes (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      node_id TEXT,
      start_offset INTEGER NOT NULL,
      end_offset INTEGER NOT NULL,
      text TEXT NOT NULL,
      heading_path_json TEXT NOT NULL DEFAULT '[]',
      verified INTEGER NOT NULL DEFAULT 1,
      excerpted_fragment INTEGER NOT NULL DEFAULT 0,
      truncated_in_export INTEGER NOT NULL DEFAULT 0,
      layer TEXT NOT NULL DEFAULT 'core_journal314',
      schema_version TEXT NOT NULL DEFAULT '1.0.0',
      FOREIGN KEY (source_id) REFERENCES kg_sources(id) ON DELETE CASCADE
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS kg_quotes_fts USING fts5(
      quote_id UNINDEXED,
      node_id UNINDEXED,
      source_id UNINDEXED,
      text,
      heading_path
    );

    -- Layer A: Evidenced Assertions (closed 16-type taxonomy, span-anchored)
    CREATE TABLE IF NOT EXISTS kg_edges (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      type TEXT NOT NULL,
      from_id TEXT NOT NULL,
      to_id TEXT NOT NULL,
      status TEXT NOT NULL,
      evidence_json TEXT NOT NULL DEFAULT '[]',
      warrant TEXT,
      scope_note TEXT,
      confidence REAL NOT NULL DEFAULT 0.9,
      layer TEXT NOT NULL DEFAULT 'core_journal314',
      extractor_json TEXT NOT NULL DEFAULT '{}',
      schema_version TEXT NOT NULL DEFAULT '1.0.0',
      created_at TEXT NOT NULL,
      supersedes TEXT,
      FOREIGN KEY (source_id) REFERENCES kg_sources(id) ON DELETE CASCADE
    );

    -- Layer B: Moving-window Discourse Co-occurrence (never mixed with Layer A)
    CREATE TABLE IF NOT EXISTS kg_discourse_edges (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      from_id TEXT NOT NULL,
      to_id TEXT NOT NULL,
      window_size INTEGER NOT NULL DEFAULT 6,
      weight INTEGER NOT NULL DEFAULT 1,
      label TEXT NOT NULL DEFAULT 'Co-occurrence (not assertion)',
      layer TEXT NOT NULL DEFAULT 'core_journal314',
      sample_spans_json TEXT NOT NULL DEFAULT '[]',
      schema_version TEXT NOT NULL DEFAULT '1.0.0',
      FOREIGN KEY (source_id) REFERENCES kg_sources(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS kg_audit_runs (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      duplicate_occurrences_merged INTEGER NOT NULL DEFAULT 0,
      duplicate_subtrees_json TEXT NOT NULL DEFAULT '[]',
      rejected_edges_count INTEGER NOT NULL DEFAULT 0,
      unverified_quotes_count INTEGER NOT NULL DEFAULT 0,
      metrics_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (source_id) REFERENCES kg_sources(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_kg_nodes_layer_type ON kg_nodes(layer, type);
    CREATE INDEX IF NOT EXISTS idx_kg_nodes_source ON kg_nodes(source_id);
    CREATE INDEX IF NOT EXISTS idx_kg_quotes_source ON kg_quotes(source_id);
    CREATE INDEX IF NOT EXISTS idx_kg_quotes_node ON kg_quotes(node_id);
    CREATE INDEX IF NOT EXISTS idx_kg_edges_layer_status ON kg_edges(layer, status);
    CREATE INDEX IF NOT EXISTS idx_kg_edges_endpoints ON kg_edges(from_id, to_id);
    CREATE INDEX IF NOT EXISTS idx_kg_discourse_layer ON kg_discourse_edges(layer);

    -- =========================================================================
    -- PHILOVOID EPISTEMIC GOVERNANCE & RUNTIME INTELLIGENCE TABLES (ADDITIVE)
    -- =========================================================================

    CREATE TABLE IF NOT EXISTS philovoid_claims (
      id TEXT PRIMARY KEY,
      claim_family_id TEXT NOT NULL,
      revision_id INTEGER NOT NULL DEFAULT 1,
      supersedes_id TEXT,
      is_current INTEGER NOT NULL DEFAULT 1,
      proposition TEXT NOT NULL,
      register TEXT NOT NULL,
      nothingness_sense TEXT,
      universality_axis TEXT NOT NULL DEFAULT 'U1',
      distributional_scope TEXT NOT NULL DEFAULT 'single_source',
      epistemic_status TEXT NOT NULL DEFAULT 'editorial',
      quarantine_gate TEXT,
      evidence_polarity TEXT NOT NULL DEFAULT 'supporting',
      disconfirmation_search TEXT NOT NULL DEFAULT '',
      defeat_contour TEXT NOT NULL,
      bridge_argument TEXT,
      closure_conceptual INTEGER NOT NULL DEFAULT 0,
      closure_explanatory INTEGER NOT NULL DEFAULT 0,
      closure_ontological INTEGER NOT NULL DEFAULT 0,
      confidence_vector_json TEXT NOT NULL,
      source_ancestry_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS philovoid_aporias (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      tension TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      related_registers_json TEXT NOT NULL DEFAULT '[]',
      counter_witnesses_json TEXT NOT NULL DEFAULT '[]',
      resolution_conditions TEXT NOT NULL DEFAULT '',
      is_canonical INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS philovoid_counter_witnesses (
      id TEXT PRIMARY KEY,
      thinker TEXT NOT NULL,
      tradition TEXT NOT NULL,
      core_objection TEXT NOT NULL,
      target_stage_or_claim TEXT NOT NULL,
      non_fit_category TEXT NOT NULL DEFAULT 'tragic_immanence',
      source_reference TEXT NOT NULL DEFAULT '',
      strength_rating TEXT NOT NULL DEFAULT 'serious',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS philovoid_doctrine_mutations (
      id TEXT PRIMARY KEY,
      target_scope TEXT NOT NULL,
      proposed_change TEXT NOT NULL,
      rationale TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PROPOSED_NONCANONICAL',
      proposed_by TEXT NOT NULL DEFAULT 'philovoid_runtime',
      authorized_by TEXT,
      decision_notes TEXT,
      created_at TEXT NOT NULL,
      decided_at TEXT
    );

    CREATE TABLE IF NOT EXISTS philovoid_research_sessions (
      id TEXT PRIMARY KEY,
      topic TEXT NOT NULL,
      intensity TEXT NOT NULL DEFAULT 'comprehensive',
      frozen_scope_json TEXT NOT NULL DEFAULT '[]',
      scope_version INTEGER NOT NULL DEFAULT 1,
      current_cycle INTEGER NOT NULL DEFAULT 0,
      max_cycles INTEGER NOT NULL DEFAULT 4,
      null_cycle_streak INTEGER NOT NULL DEFAULT 0,
      max_null_cycles INTEGER NOT NULL DEFAULT 2,
      saturation_level TEXT NOT NULL DEFAULT 'SAT-1',
      saturation_status TEXT NOT NULL DEFAULT 'UNASSESSED',
      invalidation_reason TEXT,
      checkpoint_phase TEXT NOT NULL DEFAULT 'Alpha_Target_Scoping',
      deltas_json TEXT NOT NULL DEFAULT '[]',
      completion_gates_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS philovoid_arch_records (
      id TEXT PRIMARY KEY,
      session_id TEXT,
      adequacy_claim TEXT NOT NULL,
      advance_falsification_condition TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'UNFALSIFIED',
      counterexample TEXT,
      invalidated_session_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pv_claims_family ON philovoid_claims(claim_family_id, revision_id);
    CREATE INDEX IF NOT EXISTS idx_pv_aporias_code ON philovoid_aporias(code);
    CREATE INDEX IF NOT EXISTS idx_pv_mutations_status ON philovoid_doctrine_mutations(status);
    CREATE INDEX IF NOT EXISTS idx_pv_sessions_status ON philovoid_research_sessions(saturation_status);
    CREATE INDEX IF NOT EXISTS idx_pv_arch_session ON philovoid_arch_records(session_id);
  `);

  // Auto-clean any abandoned running jobs on startup (Contract Acceptance Criterion A18)
  try {
    const updateAbandoned = db.prepare(`
      UPDATE research_jobs 
      SET status = 'interrupted', updated_at = ? 
      WHERE status = 'running'
    `);
    updateAbandoned.run(new Date().toISOString());
  } catch (err) {
    console.error('Error checking interrupted jobs:', err);
  }
}

export function closeDb(): void {
  _db?.close();
  _db = null;
}

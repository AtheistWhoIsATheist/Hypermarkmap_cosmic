/**
 * Shared Type Contracts for PHILOVOID Complete Agent Intelligence & Governance Runtime
 * Strictly erasable TypeScript (Node 22 native TS, Bun, and Vite compatible).
 */

export type ProcessingIntensity = 'focused' | 'comprehensive' | 'max_depth';

export type SteeringCommand =
  | 'EXECUTE'
  | 'CONTINUE'
  | 'DENSIFY'
  | 'EXEGESIS'
  | 'DIALECTIC'
  | 'FORMALIZE'
  | 'COMPARE'
  | 'SYNTHESIZE'
  | 'AUDIT'
  | 'JOURNAL314'
  | 'REN'
  | 'PARADOX'
  | 'META';

export type PromptModuleId =
  | 'epistemic_integrity'
  | 'source_governance'
  | 'authorization_constraints'
  | 'philosophical_identity'
  | 'nihiltheism'
  | 'journal314'
  | 'ren'
  | 'phenomenological_method'
  | 'formal_argumentation'
  | 'recursive_densification'
  | 'meta_epistemology'
  | 'arch'
  | 'manuscript_development';

export type PhilosophicalRegister =
  | 'R1_PHENOMENOLOGICAL'
  | 'R2_CONCEPTUAL'
  | 'R3_FORMAL_DIALECTICAL'
  | 'R4_EXISTENTIAL_PRACTICAL'
  | 'R5_ONTOLOGICAL'
  | 'R6_APOPHATIC_THEOLOGICAL'
  | 'R7_COMPARATIVE_HISTORICAL'
  | 'R8_NORMATIVE_ETHICAL'
  | 'R9_META_EPISTEMIC';

export type NothingnessSense =
  | 'N01_LOGICAL_NEGATION'
  | 'N02_ONTIC_PRIVATION'
  | 'N03_AXIOLOGICAL_COLLAPSE'
  | 'N04_EPISTEMIC_GROUNDLESSNESS'
  | 'N05_PHENOMENOLOGICAL_NULLITY'
  | 'N06_MEONTIC_POTENTIALITY'
  | 'N07_APOPHATIC_DARKNESS'
  | 'N08_SUNYATA'
  | 'N09_ZETTAI_MU'
  | 'N10_EXISTENTIAL_ANGST'
  | 'N11_TRAGIC_IMMANENT_VOID'
  | 'N12_RHETORICAL_METAPHOR';

export type LicensedInferenceRule =
  | 'IR-01'
  | 'IR-02'
  | 'IR-03'
  | 'IR-04'
  | 'IR-05'
  | 'IR-06'
  | 'IR-07'
  | 'IR-08'
  | 'IR-09'
  | 'IR-10';

export type QuotationGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type ProvenanceGrade = 'P0' | 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6';
export type ArtifactProximityGrade = 'A0' | 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7';
export type UniversalityAxis = 'U0' | 'U1' | 'U2' | 'U3';
export type QuarantineGate = 'T1' | 'T2' | 'T3' | 'T4';
export type SaturationLevel = 'SAT-1' | 'SAT-2' | 'SAT-3' | 'SAT-4';
export type SaturationStatus = 'UNASSESSED' | 'IN_PROGRESS' | 'OPERATIONAL_SATURATION_REACHED' | 'INVALIDATED_SCOPE_EXPANDED' | 'INVALIDATED_ARCH_COUNTEREXAMPLE';

export type FirewallViolationCode =
  | 'PHENOMENOLOGY_TO_ONTOLOGY_INFLATION'
  | 'RECURRENCE_TO_UNIVERSALITY_INFLATION'
  | 'INEFFABILITY_TO_TRANSCENDENCE_LEAP'
  | 'CENTRALITY_TO_ONTOLOGY_REIFICATION'
  | 'SYMBOL_TO_SUBSTANCE_LITERALIZATION'
  | 'BREAKDOWN_EPISTEMIC_PRIVILEGE'
  | 'ETHICAL_SMUGGLING'
  | 'EXPLANATORY_GAP_TO_TRANSCENDENCE'
  | 'UNQUALIFIED_MODAL_INFLATION'
  | 'SYNCRETIC_IDENTITY_COLLAPSE';

export type CompletionGateId =
  | 'G1_EVIDENCE_INTEGRITY'
  | 'G2_REGISTER_FIREWALL'
  | 'G3_COUNTER_WITNESS_ENGAGEMENT'
  | 'G4_APORIA_PRESERVATION'
  | 'G5_ANTI_CIRCULARITY'
  | 'G6_AUTHORIZATION_BOUNDARY'
  | 'G7_SCOPE_FREEZE_DISCIPLINE'
  | 'G8_ARCH_FALSIFICATION_CHECK'
  | 'G9_CLOSURE_DECOMPOSITION'
  | 'G10_DENOMINATOR_HONESTY';

export type CompletionGateStatus =
  | 'SATISFIED'
  | 'PARTIALLY_SATISFIED'
  | 'UNSATISFIED'
  | 'NOT_ASSESSABLE'
  | 'NOT_APPLICABLE';

export interface InstructionManifest {
  promptFilePath: string;
  constitutionFilePath: string;
  promptVersion: string;
  schemaVersion: string;
  promptSha256: string;
  constitutionSha256: string;
  loadedAt: string;
  cacheHit: boolean;
  availableModules: PromptModuleId[];
  axiomCount: number;
  aporiaBaselineCount: number;
}

export interface TaskClassification {
  detectedCommand: SteeringCommand | null;
  processingIntensity: ProcessingIntensity;
  primaryMethod: string;
  complementaryMethods: string[];
  activeModules: PromptModuleId[];
  targetRegisters: PhilosophicalRegister[];
  requiresCounterWitness: boolean;
  requiresBridgeCheck: boolean;
  rationale: string;
}

export interface AssembledInstructionResult {
  manifest: InstructionManifest;
  classification: TaskClassification;
  systemText: string;
  includedModules: PromptModuleId[];
  deduplicatedSections: number;
  charLength: number;
}

export interface InferenceFirewallViolation {
  code: FirewallViolationCode;
  axiomRef: string;
  severity: 'warning' | 'critical';
  sourceRegister: PhilosophicalRegister;
  targetRegister: PhilosophicalRegister;
  matchedExcerpt: string;
  remediation: string;
}

export interface InferenceFirewallAuditResult {
  passed: boolean;
  bridgeArgumentDetected: boolean;
  violations: InferenceFirewallViolation[];
  checkedRuleCount: number;
  summary: string;
}

export interface CompletionGateEntry {
  id: CompletionGateId;
  label: string;
  status: CompletionGateStatus;
  detail: string;
}

export interface CompletionGateReport {
  gates: CompletionGateEntry[];
  allApplicableSatisfied: boolean;
  canDeclareOperationalSaturation: boolean;
  unsatisfiedGates: CompletionGateId[];
}

export interface ConfidenceVector {
  c1_textual_grounding: number;
  c2_inferential_validity: number;
  c3_comparative_fidelity: number;
  c4_counter_witness_resilience: number;
  c5_register_discipline: number;
  c6_aporia_honesty: number;
}

export interface SourceAncestryEntry {
  sourceId: string;
  label: string;
  artifactProximity: ArtifactProximityGrade;
  quotationGrade: QuotationGrade;
  provenanceGrade: ProvenanceGrade;
  isAiGenerated: boolean;
  derivedFromIds?: string[];
}

export interface CircularityAuditResult {
  hasCircularityRisk: boolean;
  independentPrimaryCount: number;
  derivativeCount: number;
  circularSourceIds: string[];
  summary: string;
}

export interface ClaimLedgerRecord {
  id: string;
  claim_family_id: string;
  revision_id: number;
  supersedes_id: string | null;
  is_current: boolean;
  proposition: string;
  register: PhilosophicalRegister;
  nothingness_sense: NothingnessSense | null;
  universality_axis: UniversalityAxis;
  distributional_scope: string;
  epistemic_status: 'textual' | 'inferential' | 'editorial' | 'disputed' | 'quarantined';
  quarantine_gate: QuarantineGate | null;
  evidence_polarity: 'supporting' | 'mixed' | 'contested' | 'refuted';
  disconfirmation_search: string;
  defeat_contour: string;
  bridge_argument: string | null;
  closure_conceptual: boolean;
  closure_explanatory: boolean;
  closure_ontological: boolean;
  confidence_vector: ConfidenceVector;
  source_ancestry: SourceAncestryEntry[];
  created_at: string;
}

export interface AporiaLedgerRecord {
  id: string;
  code: string;
  title: string;
  tension: string;
  status: 'open' | 'dissolved' | 'reformulated';
  related_registers: PhilosophicalRegister[];
  counter_witnesses: string[];
  resolution_conditions: string;
  is_canonical: boolean;
  created_at: string;
  updated_at: string;
}

export interface CounterWitnessRecord {
  id: string;
  thinker: string;
  tradition: string;
  core_objection: string;
  target_stage_or_claim: string;
  non_fit_category: 'tragic_immanence' | 'absurdist_refusal' | 'antinatalist_void' | 'analytic_deflation' | 'theistic_critique' | 'other';
  source_reference: string;
  strength_rating: 'serious' | 'severe' | 'framework_undercutting';
  created_at: string;
}

export type DoctrineMutationStatus = 'PROPOSED_NONCANONICAL' | 'APPROVED_CANONICAL' | 'REJECTED';

export interface DoctrineMutationProposal {
  id: string;
  target_scope: string;
  proposed_change: string;
  rationale: string;
  status: DoctrineMutationStatus;
  proposed_by: string;
  authorized_by: string | null;
  decision_notes: string | null;
  created_at: string;
  decided_at: string | null;
}

export type IidpPhase =
  | 'Alpha_Target_Scoping'
  | 'Beta_Textual_Anchoring'
  | 'Gamma_Conceptual_Disambiguation'
  | 'Delta_Cross_Tradition_Contrast'
  | 'Epsilon_Adversarial_Counter_Witnessing'
  | 'Zeta_Bridge_Argument_Audit'
  | 'Eta_Aporia_Extraction'
  | 'Theta_Delta_Verification';

export interface DensificationDelta {
  cycle: number;
  phase: IidpPhase;
  timestamp: string;
  novelDistinctionsAdded: number;
  counterWitnessesEngaged: number;
  aporiasPreserved: number;
  firewallViolations: number;
  isNullCycle: boolean;
  summary: string;
}

export interface ResearchSessionState {
  id: string;
  topic: string;
  intensity: ProcessingIntensity;
  frozen_scope: string[];
  scope_version: number;
  current_cycle: number;
  max_cycles: number;
  null_cycle_streak: number;
  max_null_cycles: number;
  saturation_level: SaturationLevel;
  saturation_status: SaturationStatus;
  invalidation_reason: string | null;
  checkpoint_phase: IidpPhase;
  deltas: DensificationDelta[];
  completion_gates: CompletionGateReport;
  created_at: string;
  updated_at: string;
}

export interface ArchEvaluationRecord {
  id: string;
  session_id: string | null;
  adequacy_claim: string;
  advance_falsification_condition: string;
  status: 'UNFALSIFIED' | 'FALSIFIED_BY_COUNTEREXAMPLE' | 'NARROWED';
  counterexample: string | null;
  invalidated_session_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface ChatGovernanceReport {
  masterPromptVersion: string;
  masterPromptHash: string;
  constitutionHash: string;
  processingIntensity: ProcessingIntensity;
  detectedCommand: SteeringCommand | null;
  primaryMethod: string;
  activatedModules: PromptModuleId[];
  counterEvidenceCount: number;
  firewallAudit: InferenceFirewallAuditResult;
  completionGates: CompletionGateReport;
  doctrineMutationMode: 'READ_ONLY_NONCANONICAL';
  executionRecord: {
    timestamp: string;
    cacheHit: boolean;
    promptChars: number;
    retrievedNodes: number;
    verifiedQuotes: number;
    counterWitnessesInjected: number;
  };
}

export interface PhilovoidIntelligenceOverview {
  manifest: InstructionManifest;
  counts: {
    claims: number;
    aporias: number;
    counterWitnesses: number;
    pendingMutations: number;
    approvedMutations: number;
    researchSessions: number;
    archRecords: number;
    falsifiedArchRecords: number;
  };
  aporias: AporiaLedgerRecord[];
  counterWitnesses: CounterWitnessRecord[];
  mutations: DoctrineMutationProposal[];
  sessions: ResearchSessionState[];
  archRecords: ArchEvaluationRecord[];
}

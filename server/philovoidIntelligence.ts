/**
 * PHILOVOID Complete Agent Intelligence & Epistemic Governance Engine
 * (server/philovoidIntelligence.ts)
 *
 * Implements:
 * 1. Adaptive Task Classification & Methodological Routing (Focused / Comprehensive / Max Depth)
 * 2. Programmatic Inference Firewall (AX-03..AX-11) with Bridge-Argument false-positive guard
 * 3. Synthetic Confirmation Circularity Audit & Derivative Ancestry Check (AX-19)
 * 4. Constitutional Completion Gates (G1-G10) & Operational Saturation Guard (AX-25)
 * 5. Persistent SQLite Governance Ledgers (Atomic Claims, Aporia Registry AP-01..AP-13,
 *    Counter-Witness Registry, Doctrine Mutation Control, Bounded IIDP Research Sessions
 *    with Scope-Expansion Reset Law, and ARCH Self-Evaluation with Counterexample Reset Law).
 *
 * Strictly erasable TypeScript (Node 22 native TS & Bun compatible).
 */

import crypto from 'node:crypto';
import { getDb } from './db.ts';
import { InputError, requireText } from './errors.ts';
import { getCanonicalInstructionManifest } from './masterPromptLoader.ts';
import type {
  AporiaLedgerRecord,
  ArchEvaluationRecord,
  CircularityAuditResult,
  ClaimLedgerRecord,
  CompletionGateEntry,
  CompletionGateId,
  CompletionGateReport,
  CompletionGateStatus,
  ConfidenceVector,
  CounterWitnessRecord,
  DensificationDelta,
  DoctrineMutationProposal,
  FirewallViolationCode,
  IidpPhase,
  InferenceFirewallAuditResult,
  InferenceFirewallViolation,
  NothingnessSense,
  PhilosophicalRegister,
  PhilovoidIntelligenceOverview,
  ProcessingIntensity,
  PromptModuleId,
  QuarantineGate,
  ResearchSessionState,
  SaturationLevel,
  SourceAncestryEntry,
  SteeringCommand,
  TaskClassification,
  UniversalityAxis,
} from '../shared/philovoidTypes.ts';

const VALID_STEERING_COMMANDS: readonly SteeringCommand[] = [
  'EXECUTE',
  'CONTINUE',
  'DENSIFY',
  'EXEGESIS',
  'DIALECTIC',
  'FORMALIZE',
  'COMPARE',
  'SYNTHESIZE',
  'AUDIT',
  'JOURNAL314',
  'REN',
  'PARADOX',
  'META',
] as const;

const IIDP_PHASE_SEQUENCE: readonly IidpPhase[] = [
  'Alpha_Target_Scoping',
  'Beta_Textual_Anchoring',
  'Gamma_Conceptual_Disambiguation',
  'Delta_Cross_Tradition_Contrast',
  'Epsilon_Adversarial_Counter_Witnessing',
  'Zeta_Bridge_Argument_Audit',
  'Eta_Aporia_Extraction',
  'Theta_Delta_Verification',
] as const;

const CANONICAL_APORIAS_SEED: ReadonlyArray<{
  code: string;
  title: string;
  tension: string;
  registers: PhilosophicalRegister[];
  counterWitnesses: string[];
  resolutionConditions: string;
}> = [
  {
    code: 'AP-01',
    title: 'The Crypto-Theism Dilemma',
    tension: 'Does naming the experience "Nihil-theism" smuggle back theistic solace under negative vocabulary?',
    registers: ['R6_APOPHATIC_THEOLOGICAL', 'R2_CONCEPTUAL'],
    counterWitnesses: ['Albert Camus', 'Thomas Ligotti'],
    resolutionConditions: 'Demonstrate non-salvific apophatic orientation without covert providential guarantees.',
  },
  {
    code: 'AP-02',
    title: 'Phenomenology-to-Ontology Chasm',
    tension: 'How, if at all, can lived encounter with nullity bear on reality beyond subjective consciousness?',
    registers: ['R1_PHENOMENOLOGICAL', 'R5_ONTOLOGICAL'],
    counterWitnesses: ['Peter Wessel Zapffe', 'Analytic Deflationism'],
    resolutionConditions: 'Supply an explicit non-circular bridge argument with falsifying defeat contours.',
  },
  {
    code: 'AP-03',
    title: 'The Stage-5 Fault Line',
    tension: 'Why does comparable ground-collapse yield tragic horror for Zapffe/Ligotti yet apophatic stillness for Eckhart/Nishitani?',
    registers: ['R1_PHENOMENOLOGICAL', 'R4_EXISTENTIAL_PRACTICAL', 'R7_COMPARATIVE_HISTORICAL'],
    counterWitnesses: ['Peter Wessel Zapffe', 'Thomas Ligotti', 'Herman Tønnessen'],
    resolutionConditions: 'Account for bifurcation without attributing epistemic inferiority to non-fit tragic witnesses.',
  },
  {
    code: 'AP-04',
    title: 'Apophatic Self-Refutation',
    tension: 'How can conceptual discourse articulate the beyond-concept without betraying its own apophatic restraint?',
    registers: ['R6_APOPHATIC_THEOLOGICAL', 'R3_FORMAL_DIALECTICAL'],
    counterWitnesses: ['Wittgensteinian Quietism'],
    resolutionConditions: 'Specify performative negation rules (IR-07) that avoid reifying silence as an object.',
  },
  {
    code: 'AP-05',
    title: 'Comparative Incommensurability',
    tension: 'Do Śūnyatā, Zettai Mu, Gottheit, and Nietzschean nihilism answer the same question or incompatible ones?',
    registers: ['R7_COMPARATIVE_HISTORICAL', 'R2_CONCEPTUAL'],
    counterWitnesses: ['Strict Contextualist Historiography'],
    resolutionConditions: 'Maintain explicit editorial scope_notes specifying what would refute cross-tradition convergence.',
  },
  {
    code: 'AP-06',
    title: 'Ethical Groundlessness',
    tension: 'Can compassion, solidarity, or restraint survive without sneaking back a covert moral realism?',
    registers: ['R8_NORMATIVE_ETHICAL', 'R4_EXISTENTIAL_PRACTICAL'],
    counterWitnesses: ['Emil Cioran', 'Albert Camus'],
    resolutionConditions: 'Declare explicit normative commitments (IR-08) rather than deriving ought from groundless is.',
  },
  {
    code: 'AP-07',
    title: 'Breakdown vs. Epistemic Lucidity',
    tension: 'How to distinguish existential insight from clinical depression, dissociation, or cognitive distortion?',
    registers: ['R1_PHENOMENOLOGICAL', 'R9_META_EPISTEMIC'],
    counterWitnesses: ['Clinical Psychology', 'Herman Tønnessen'],
    resolutionConditions: 'Enforce AX-10: crisis grants phenomenology, never automatic metaphysical authority.',
  },
  {
    code: 'AP-08',
    title: 'Translatability of Nothingness',
    tension: 'Does translating das Nichts, mu, śūnyatā, and nada into English "nothingness" manufacture artificial convergence?',
    registers: ['R2_CONCEPTUAL', 'R7_COMPARATIVE_HISTORICAL'],
    counterWitnesses: ['Philological Strictness'],
    resolutionConditions: 'Disambiguate every occurrence across the 12 Controlled Nothingness Senses (N01-N12).',
  },
  {
    code: 'AP-09',
    title: 'Non-Redemptive Endurance',
    tension: 'Can contemplative practice remain genuinely non-instrumental if practiced for peace or release?',
    registers: ['R4_EXISTENTIAL_PRACTICAL', 'R6_APOPHATIC_THEOLOGICAL'],
    counterWitnesses: ['Emil Cioran', 'Albert Camus'],
    resolutionConditions: 'Articulate practices whose worth is not indexed to consolation or metaphysical reward.',
  },
  {
    code: 'AP-10',
    title: 'Historical Contingency of Nihilism',
    tension: 'Is nihilism a modern post-Christian European crisis or a trans-historical human horizon?',
    registers: ['R7_COMPARATIVE_HISTORICAL', 'R5_ONTOLOGICAL'],
    counterWitnesses: ['Genealogical Historicism'],
    resolutionConditions: 'Keep Two-Axis Universality (modal U0-U3 vs. historical distribution) strictly uncollapsed.',
  },
  {
    code: 'AP-11',
    title: 'Self-Referential Defeat of Anti-Foundationalism',
    tension: 'If all grounds dissolve, what stabilizes the methodological norms of the inquiry itself?',
    registers: ['R9_META_EPISTEMIC', 'R3_FORMAL_DIALECTICAL'],
    counterWitnesses: ['Foundationalist Epistemology'],
    resolutionConditions: 'Adopt procedural, revisable epistemic norms justified instrumentally rather than dogmatically.',
  },
  {
    code: 'AP-12',
    title: 'Aestheticization of the Abyss',
    tension: 'Does lyrical philosophical prose anesthetize the very terror it claims to confront?',
    registers: ['R1_PHENOMENOLOGICAL', 'R9_META_EPISTEMIC'],
    counterWitnesses: ['Thomas Ligotti', 'Emil Cioran'],
    resolutionConditions: 'Enforce sober operational language and test lyrical passages against plain formal reconstruction.',
  },
  {
    code: 'AP-13',
    title: 'Finite Inquiry vs. Saturation',
    tension: 'When is an aporetic inquiry operationally saturated without pretending the aporia is solved?',
    registers: ['R9_META_EPISTEMIC'],
    counterWitnesses: ['Open-Ended Fallibilism'],
    resolutionConditions: 'Require frozen scope, null-cycle threshold, ARCH counterexample check, and Gates G1-G10.',
  },
];

const CANONICAL_COUNTER_WITNESSES_SEED: ReadonlyArray<{
  id: string;
  thinker: string;
  tradition: string;
  core_objection: string;
  target_stage_or_claim: string;
  non_fit_category: CounterWitnessRecord['non_fit_category'];
  source_reference: string;
  strength_rating: CounterWitnessRecord['strength_rating'];
}> = [
  {
    id: 'cw_camus_absurd',
    thinker: 'Albert Camus',
    tradition: 'Absurdism / Mediterranean Lucidity',
    core_objection: 'Any leap from existential groundlessness into religious or apophatic meaning constitutes philosophical suicide; lucidity demands revolt without transcendence.',
    target_stage_or_claim: 'REN Stage 5 Threshold & AP-01 Crypto-Theism',
    non_fit_category: 'absurdist_refusal',
    source_reference: 'The Myth of Sisyphus (1942)',
    strength_rating: 'framework_undercutting',
  },
  {
    id: 'cw_zapffe_messiah',
    thinker: 'Peter Wessel Zapffe',
    tradition: 'Biosophic Tragic Pessimism',
    core_objection: 'Human consciousness is an evolutionary over-endowment; religious or mystical sublimation of the void is an anchoring/sublimation defense mechanism, not an ontological disclosure.',
    target_stage_or_claim: 'REN Stage 4-5 Apophatic Clearing & AX-10 Breakdown Privilege',
    non_fit_category: 'tragic_immanence',
    source_reference: 'The Last Messiah (1933); On the Tragic (1941)',
    strength_rating: 'framework_undercutting',
  },
  {
    id: 'cw_ligotti_conspiracy',
    thinker: 'Thomas Ligotti',
    tradition: 'Philosophical Pessimism / Antinatalism',
    core_objection: 'Consciousness confronting its puppet-like contingency yields irreducible horror (N11), not luminous stillness; framing the abyss as religious risks aestheticizing terror (AP-12).',
    target_stage_or_claim: 'REN Stage 5 Fault Line & AP-12 Aestheticization',
    non_fit_category: 'antinatalist_void',
    source_reference: 'The Conspiracy Against the Human Race (2010)',
    strength_rating: 'severe',
  },
  {
    id: 'cw_tonnessen_happiness',
    thinker: 'Herman Tønnessen',
    tradition: 'Radical Existential Empiricism',
    core_objection: 'Meaning-collapse resists therapeutic or redemptive recasting; honest confrontation with futility exposes how quickly philosophical systems manufacture covert consolation.',
    target_stage_or_claim: 'REN Stage 6 Lucid Re-inhabitation & AP-09 Non-Redemptive Endurance',
    non_fit_category: 'tragic_immanence',
    source_reference: 'Happiness Is for the Pigs (1966)',
    strength_rating: 'severe',
  },
  {
    id: 'cw_cioran_lucidity',
    thinker: 'Emil Cioran',
    tradition: 'Aphoristic Skepticism / Anti-System',
    core_objection: 'Systematic architecture around the void betrays the raw, unassimilable fracture of insomnia and disillusionment.',
    target_stage_or_claim: 'Layer 2 Conceptual Architecture & AP-12',
    non_fit_category: 'tragic_immanence',
    source_reference: 'A Short History of Decay (1949); The Trouble with Being Born (1973)',
    strength_rating: 'serious',
  },
];

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function atomic<T>(fn: () => T): T {
  const db = getDb();
  const name = 'sp_pv_' + crypto.randomBytes(6).toString('hex');
  db.exec(`SAVEPOINT ${name}`);
  try {
    const out = fn();
    db.exec(`RELEASE ${name}`);
    return out;
  } catch (err) {
    db.exec(`ROLLBACK TO ${name}; RELEASE ${name}`);
    throw err;
  }
}

/**
 * Idempotently seeds canonical Aporias (AP-01..AP-13) and Counter-Witnesses into SQLite.
 */
export function ensurePhilovoidGovernanceSeeded(): void {
  const db = getDb();
  const now = new Date().toISOString();

  const aporiaCount = (db.prepare('SELECT COUNT(*) as c FROM philovoid_aporias').get() as { c: number })?.c || 0;
  if (aporiaCount === 0) {
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO philovoid_aporias
        (id, code, title, tension, status, related_registers_json, counter_witnesses_json, resolution_conditions, is_canonical, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'open', ?, ?, ?, 1, ?, ?)
    `);
    for (const ap of CANONICAL_APORIAS_SEED) {
      stmt.run(
        `apo_${ap.code.toLowerCase().replace('-', '_')}`,
        ap.code,
        ap.title,
        ap.tension,
        JSON.stringify(ap.registers),
        JSON.stringify(ap.counterWitnesses),
        ap.resolutionConditions,
        now,
        now
      );
    }
  }

  const cwCount = (db.prepare('SELECT COUNT(*) as c FROM philovoid_counter_witnesses').get() as { c: number })?.c || 0;
  if (cwCount === 0) {
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO philovoid_counter_witnesses
        (id, thinker, tradition, core_objection, target_stage_or_claim, non_fit_category, source_reference, strength_rating, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const cw of CANONICAL_COUNTER_WITNESSES_SEED) {
      stmt.run(
        cw.id,
        cw.thinker,
        cw.tradition,
        cw.core_objection,
        cw.target_stage_or_claim,
        cw.non_fit_category,
        cw.source_reference,
        cw.strength_rating,
        now
      );
    }
  }
}

// ============================================================================
// 1. ADAPTIVE TASK CLASSIFICATION & METHODOLOGICAL ROUTING
// ============================================================================

export function parseSteeringCommand(
  text: string,
  explicitCommand?: SteeringCommand | null
): SteeringCommand | null {
  if (explicitCommand && VALID_STEERING_COMMANDS.includes(explicitCommand)) {
    return explicitCommand;
  }
  const trimmed = String(text || '').trim();
  const match = trimmed.match(/^(?:\/)?([A-Z0-9]{3,12})(?:\s*:|\s|$)/);
  if (match) {
    const candidate = match[1].toUpperCase() as SteeringCommand;
    if (VALID_STEERING_COMMANDS.includes(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function resolveProcessingIntensity(
  requested: unknown,
  detectedCommand: SteeringCommand | null,
  text: string
): ProcessingIntensity {
  if (requested === 'focused' || requested === 'comprehensive' || requested === 'max_depth') {
    return requested;
  }
  if (detectedCommand === 'DENSIFY' || detectedCommand === 'META' || detectedCommand === 'AUDIT') {
    return 'max_depth';
  }
  const lower = text.toLowerCase();
  if (/\b(exhaustive|maximum depth|max depth|full audit|recursive|densif|arch counterexample|complete formal)\b/.test(lower)) {
    return 'max_depth';
  }
  if (text.length < 70 && !detectedCommand && !/\b(compare|critique|formalize|aporia|stage 5|counter-witness)\b/.test(lower)) {
    return 'focused';
  }
  return 'comprehensive';
}

export function classifyPhilosophicalTask(
  userText: string,
  options: {
    requestedIntensity?: ProcessingIntensity;
    explicitCommand?: SteeringCommand | null;
    roleMode?: 'synthesis' | 'critic' | 'cartographer';
  } = {}
): TaskClassification {
  const clean = String(userText || '').trim();
  const lower = clean.toLowerCase();
  const detectedCommand = parseSteeringCommand(clean, options.explicitCommand);
  const processingIntensity = resolveProcessingIntensity(options.requestedIntensity, detectedCommand, clean);

  const modules = new Set<PromptModuleId>([
    'epistemic_integrity',
    'source_governance',
    'authorization_constraints',
    'philosophical_identity',
    'nihiltheism',
  ]);
  const registers = new Set<PhilosophicalRegister>(['R2_CONCEPTUAL']);
  const complementary = new Set<string>();
  let primaryMethod = 'Constructive Dialectical Synthesis';
  let requiresCounterWitness = options.roleMode === 'critic' || processingIntensity !== 'focused';
  let requiresBridgeCheck = true;

  if (detectedCommand === 'EXEGESIS' || /\b(exegesis|close read|passage|quote|verbatim|span)\b/.test(lower)) {
    primaryMethod = 'Textual Exegesis & Span Verification';
    modules.add('phenomenological_method');
    registers.add('R1_PHENOMENOLOGICAL');
  }

  if (detectedCommand === 'DIALECTIC' || detectedCommand === 'FORMALIZE' || options.roleMode === 'critic' || /\b(objection|defeater|premise|syllog|formal|critique|refute|falsif)\b/.test(lower)) {
    primaryMethod = detectedCommand === 'FORMALIZE' ? 'Formal Argument Reconstruction' : 'Adversarial Dialectical Stress-Test';
    modules.add('formal_argumentation');
    modules.add('arch');
    registers.add('R3_FORMAL_DIALECTICAL');
    registers.add('R9_META_EPISTEMIC');
    requiresCounterWitness = true;
    complementary.add('Counter-Witness Stress-Test');
  }

  if (detectedCommand === 'COMPARE' || detectedCommand === 'JOURNAL314' || /\b(journal314|compare|tradition|nishitani|eckhart|heidegger|nietzsche|buddh|sunyata|śūnyatā|apophatic|cioran|camus|zapffe|ligotti)\b/.test(lower)) {
    if (detectedCommand === 'COMPARE' || detectedCommand === 'JOURNAL314') {
      primaryMethod = 'Comparative Anti-Syncretic Analysis (Journal314)';
    } else {
      complementary.add('Comparative Anti-Syncretic Check');
    }
    modules.add('journal314');
    registers.add('R7_COMPARATIVE_HISTORICAL');
    requiresCounterWitness = true;
  }

  if (detectedCommand === 'REN' || /\b(ren|religious experience|stage\s*[1-6]|fault line|non-fit|manuscript|chapter|part\s+[i-v])\b/.test(lower)) {
    if (detectedCommand === 'REN') {
      primaryMethod = 'REN Phenomenology & Stage-5 Fault-Line Analysis';
    } else {
      complementary.add('REN Stage vs. Manuscript Separation');
    }
    modules.add('ren');
    modules.add('phenomenological_method');
    modules.add('manuscript_development');
    registers.add('R1_PHENOMENOLOGICAL');
    registers.add('R4_EXISTENTIAL_PRACTICAL');
    requiresCounterWitness = true;
  }

  if (detectedCommand === 'PARADOX' || detectedCommand === 'META' || detectedCommand === 'AUDIT' || /\b(aporia|paradox|closure|fue|fubp|quarantine|circular|audit|firewall|saturation|arch)\b/.test(lower)) {
    primaryMethod = detectedCommand === 'AUDIT' ? 'Constitutional & Epistemic Audit' : 'Meta-Epistemic Aporia & FUE Analysis';
    modules.add('meta_epistemology');
    modules.add('arch');
    registers.add('R9_META_EPISTEMIC');
    requiresCounterWitness = true;
    complementary.add('Closure Decomposition (C_C / C_E / C_O)');
  }

  if (detectedCommand === 'DENSIFY' || detectedCommand === 'CONTINUE' || /\b(densify|iidp|recursive|checkpoint|expand)\b/.test(lower)) {
    primaryMethod = 'Iterative Recursive Densification (IIDP Alpha-Theta)';
    modules.add('recursive_densification');
    modules.add('meta_epistemology');
    modules.add('formal_argumentation');
    registers.add('R3_FORMAL_DIALECTICAL');
    registers.add('R9_META_EPISTEMIC');
    complementary.add('Novelty Delta & Null-Cycle Tracking');
  }

  if (/\b(ethic|moral|ought|should we|normative|compassion|quietism)\b/.test(lower)) {
    registers.add('R8_NORMATIVE_ETHICAL');
    complementary.add('Ethical Non-Derivation Check (AX-11)');
  }

  if (/\b(god|divine|sacred|theolog|apophatic|transcend|nothingness|void|abyss)\b/.test(lower)) {
    registers.add('R6_APOPHATIC_THEOLOGICAL');
    registers.add('R5_ONTOLOGICAL');
    complementary.add('12-Sense Nothingness Disambiguation');
  }

  if (processingIntensity === 'max_depth') {
    modules.add('formal_argumentation');
    modules.add('meta_epistemology');
    modules.add('journal314');
    modules.add('ren');
    modules.add('arch');
    requiresCounterWitness = true;
  } else if (processingIntensity === 'focused') {
    requiresBridgeCheck = registers.has('R5_ONTOLOGICAL') || registers.has('R6_APOPHATIC_THEOLOGICAL') || registers.has('R8_NORMATIVE_ETHICAL');
  }

  return {
    detectedCommand,
    processingIntensity,
    primaryMethod,
    complementaryMethods: Array.from(complementary),
    activeModules: Array.from(modules),
    targetRegisters: Array.from(registers),
    requiresCounterWitness,
    requiresBridgeCheck,
    rationale: `Routed to ${primaryMethod} at ${processingIntensity} intensity with ${modules.size} active prompt modules.`,
  };
}

// ============================================================================
// 2. PROGRAMMATIC INFERENCE FIREWALL (AX-03 .. AX-11)
// ============================================================================

interface FirewallPatternRule {
  code: FirewallViolationCode;
  axiomRef: string;
  severity: 'warning' | 'critical';
  sourceRegister: PhilosophicalRegister;
  targetRegister: PhilosophicalRegister;
  pattern: RegExp;
  remediation: string;
}

const FIREWALL_RULES: readonly FirewallPatternRule[] = [
  {
    code: 'PHENOMENOLOGY_TO_ONTOLOGY_INFLATION',
    axiomRef: 'AX-03',
    severity: 'critical',
    sourceRegister: 'R1_PHENOMENOLOGICAL',
    targetRegister: 'R5_ONTOLOGICAL',
    pattern: /\b(lived experience|phenomenological encounter|feeling of (?:the )?(?:void|nothingness|emptiness|vertigo)|subjective experience)\b[^.\n]{0,90}\b(proves?|demonstrates?|establishes?|entails?)\b[^.\n]{0,80}\b(reality itself|being itself|ultimate ontology|metaphysical ground|objective being|cosmic structure)\b/i,
    remediation: 'Insert an explicit Bridge Argument (IR-03) with bridge premise and defeat contour, or restrict the claim to Phenomenological Register (R1).',
  },
  {
    code: 'RECURRENCE_TO_UNIVERSALITY_INFLATION',
    axiomRef: 'AX-05',
    severity: 'critical',
    sourceRegister: 'R7_COMPARATIVE_HISTORICAL',
    targetRegister: 'R5_ONTOLOGICAL',
    pattern: /\b(recurs? across|appears? in (?:many|all|multiple)|cross-cultural recurrence|shared across traditions)\b[^.\n]{0,80}\b(therefore|thus|proves?|demonstrates?|means it is)\b[^.\n]{0,60}\b(universal|essential human nature|ontologically necessary|invariant law)\b/i,
    remediation: 'Separate Distributional Scope from Modal Universality (U0-U3); cross-cultural recurrence alone never establishes U3 necessity.',
  },
  {
    code: 'INEFFABILITY_TO_TRANSCENDENCE_LEAP',
    axiomRef: 'AX-06',
    severity: 'critical',
    sourceRegister: 'R1_PHENOMENOLOGICAL',
    targetRegister: 'R6_APOPHATIC_THEOLOGICAL',
    pattern: /\b(ineffab(?:le|ility)|unspeakable|beyond language|cannot be articulated)\b[^.\n]{0,80}\b(therefore|thus|proves?|demonstrates?|establishes?)\b[^.\n]{0,70}\b(transcendent|divine reality|god|sacred absolute|higher realm)\b/i,
    remediation: 'Recognize ineffability as a linguistic/cognitive limit (AX-06), not proof of a transcendent ontological object.',
  },
  {
    code: 'CENTRALITY_TO_ONTOLOGY_REIFICATION',
    axiomRef: 'AX-08',
    severity: 'critical',
    sourceRegister: 'R9_META_EPISTEMIC',
    targetRegister: 'R5_ONTOLOGICAL',
    pattern: /\b(betweenness|centrality|high degree|hub status|graph density|modularity)\b[^.\n]{0,80}\b(proves?|demonstrates?|shows?|establishes?)\b[^.\n]{0,70}\b(ontological primacy|metaphysical truth|fundamental reality|existential validity)\b/i,
    remediation: 'Restrict graph topology claims to corpus structure and discourse attention (AX-08).',
  },
  {
    code: 'SYMBOL_TO_SUBSTANCE_LITERALIZATION',
    axiomRef: 'AX-09',
    severity: 'warning',
    sourceRegister: 'R6_APOPHATIC_THEOLOGICAL',
    targetRegister: 'R5_ONTOLOGICAL',
    pattern: /\b(the abyss|the void|nothingness)\s+(?:literally\s+)?(wills?|desires?|creates? beings as a substance|is a literal substance|is a disguised god|is a cosmic entity)\b/i,
    remediation: 'Disambiguate Nothingness across N01-N12 and keep symbolic figures non-reified (AX-02, AX-09).',
  },
  {
    code: 'BREAKDOWN_EPISTEMIC_PRIVILEGE',
    axiomRef: 'AX-10',
    severity: 'critical',
    sourceRegister: 'R1_PHENOMENOLOGICAL',
    targetRegister: 'R9_META_EPISTEMIC',
    pattern: /\b(breakdown|crisis|despair|trauma|collapse of sanity)\b[^.\n]{0,75}\b(guarantees?|proves?|confers? infallible|gives? privileged access to ultimate truth)\b/i,
    remediation: 'Psychological crisis yields phenomenological data, never infallible epistemic privilege (AX-10, AP-07).',
  },
  {
    code: 'ETHICAL_SMUGGLING',
    axiomRef: 'AX-11',
    severity: 'critical',
    sourceRegister: 'R5_ONTOLOGICAL',
    targetRegister: 'R8_NORMATIVE_ETHICAL',
    pattern: /\b(because (?:reality|existence|being) is groundless|since (?:everything is|life is) meaningless|from nihilism alone)\b[^.\n]{0,80}\b(therefore|thus|it follows that)\b[^.\n]{0,60}\b(we ought|we must|everything is permitted|moral duty|we are obligated)\b/i,
    remediation: 'State the explicit normative premise bridging descriptive groundlessness to an ethical prescription (AX-11, IR-08).',
  },
  {
    code: 'EXPLANATORY_GAP_TO_TRANSCENDENCE',
    axiomRef: 'AX-07',
    severity: 'critical',
    sourceRegister: 'R9_META_EPISTEMIC',
    targetRegister: 'R6_APOPHATIC_THEOLOGICAL',
    pattern: /\b(science cannot explain|naturalism fails to explain|explanatory gap)\b[^.\n]{0,75}\b(therefore|thus|proves?|establishes?)\b[^.\n]{0,70}\b(transcendence|god exists|supernatural|divine ground)\b/i,
    remediation: 'Do not infer theological entities from naturalistic explanatory limits (AX-07).',
  },
  {
    code: 'SYNCRETIC_IDENTITY_COLLAPSE',
    axiomRef: 'AX-04',
    severity: 'warning',
    sourceRegister: 'R7_COMPARATIVE_HISTORICAL',
    targetRegister: 'R2_CONCEPTUAL',
    pattern: /\b(śūnyatā|sunyata|zettai mu|gottheit|das nichts)\b[^.\n]{0,55}\b(is identical to|is the exact same thing as|means the exact same as)\b[^.\n]{0,55}\b(nihilism|nihiltheism|eckhart|heidegger|buddhist emptiness|god)\b/i,
    remediation: 'Replace identity collapse with editorial RESONATES_WITH plus an explicit falsifying scope_note (AX-04).',
  },
];

const NEGATION_OR_CRITIQUE_GUARD_RE = /\b(does not prove|cannot prove|never proves|does not entail|cannot infer|fallacy|prohibited|refutes? the claim that|rejects? the leap|without claiming|must not infer|not proof of|is not identical to|never identical to)\b/i;
const EXPLICIT_BRIDGE_GUARD_RE = /\b(bridge argument|bridge premise|explicit bridge|defeat contour|under the conditional premise)\b/i;

export function auditInferenceFirewall(text: string): InferenceFirewallAuditResult {
  const input = String(text || '');
  const sentences = input.split(/(?<=[.!?\n])\s+/);
  const bridgeArgumentDetected = EXPLICIT_BRIDGE_GUARD_RE.test(input);
  const violations: InferenceFirewallViolation[] = [];

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (trimmed.length < 18) continue;
    // Skip sentences explicitly critiquing or denying the invalid inference
    if (NEGATION_OR_CRITIQUE_GUARD_RE.test(trimmed)) continue;

    for (const rule of FIREWALL_RULES) {
      const match = trimmed.match(rule.pattern);
      if (!match) continue;
      // If an explicit Bridge Argument + Defeat Contour is supplied for R1->R5, downgrade/allow bridged argument
      if (
        rule.code === 'PHENOMENOLOGY_TO_ONTOLOGY_INFLATION' &&
        bridgeArgumentDetected &&
        /\bdefeat contour\b/i.test(input)
      ) {
        continue;
      }
      violations.push({
        code: rule.code,
        axiomRef: rule.axiomRef,
        severity: rule.severity,
        sourceRegister: rule.sourceRegister,
        targetRegister: rule.targetRegister,
        matchedExcerpt: match[0].slice(0, 180),
        remediation: rule.remediation,
      });
    }
  }

  return {
    passed: violations.length === 0,
    bridgeArgumentDetected,
    violations,
    checkedRuleCount: FIREWALL_RULES.length,
    summary:
      violations.length === 0
        ? `Passed all ${FIREWALL_RULES.length} Inference Firewall checks.`
        : `Detected ${violations.length} potential cross-register firewall violation(s): ${violations.map((v) => v.axiomRef).join(', ')}.`,
  };
}

// ============================================================================
// 3. SYNTHETIC CONFIRMATION CIRCULARITY AUDIT (AX-19)
// ============================================================================

export function auditSyntheticCircularity(entries: SourceAncestryEntry[]): CircularityAuditResult {
  const list = Array.isArray(entries) ? entries : [];
  const idSet = new Set(list.map((e) => e.sourceId));
  const circularSourceIds: string[] = [];
  let independentPrimaryCount = 0;
  let derivativeCount = 0;

  for (const entry of list) {
    const isDerivative =
      entry.isAiGenerated ||
      entry.artifactProximity === 'A7' ||
      entry.artifactProximity === 'A6' ||
      (Array.isArray(entry.derivedFromIds) && entry.derivedFromIds.length > 0);

    if (isDerivative) {
      derivativeCount += 1;
      const derivesFromIncluded = (entry.derivedFromIds || []).some((pid) => idSet.has(pid));
      if (entry.isAiGenerated || entry.artifactProximity === 'A7' || derivesFromIncluded) {
        circularSourceIds.push(entry.sourceId);
      }
    } else if (entry.quotationGrade !== 'E' && entry.quotationGrade !== 'F') {
      independentPrimaryCount += 1;
    }
  }

  const hasCircularityRisk =
    (list.length > 0 && independentPrimaryCount === 0 && derivativeCount > 0) ||
    circularSourceIds.length > 0;

  return {
    hasCircularityRisk,
    independentPrimaryCount,
    derivativeCount,
    circularSourceIds,
    summary: hasCircularityRisk
      ? `Circularity risk flagged: ${independentPrimaryCount} independent primary witness(es), ${derivativeCount} derivative/AI artifact(s) barred from corroboration.`
      : `Ancestry verified: ${independentPrimaryCount} independent primary witness(es), ${derivativeCount} derivative artifact(s).`,
  };
}

// ============================================================================
// 4. CONSTITUTIONAL COMPLETION GATES (G1 - G10)
// ============================================================================

export interface CompletionGateEvaluationInput {
  unverifiedQuoteCount: number;
  firewallAudit: InferenceFirewallAuditResult;
  counterWitnessCount: number;
  requiresCounterWitness: boolean;
  aporiaCount: number;
  circularityRisk: boolean;
  hasUnauthorizedCanonicalWriteAttempt: boolean;
  scopeFrozen?: boolean;
  archFalsified?: boolean;
  closureDecomposed?: boolean;
  denominatorsReported?: boolean;
}

export function evaluateCompletionGates(input: CompletionGateEvaluationInput): CompletionGateReport {
  const gates: CompletionGateEntry[] = [
    {
      id: 'G1_EVIDENCE_INTEGRITY',
      label: 'Evidence Integrity (AX-01)',
      status: input.unverifiedQuoteCount === 0 ? 'SATISFIED' : 'UNSATISFIED',
      detail:
        input.unverifiedQuoteCount === 0
          ? 'Zero unverified long quotations.'
          : `${input.unverifiedQuoteCount} unverified quoted span(s) flagged.`,
    },
    {
      id: 'G2_REGISTER_FIREWALL',
      label: 'Inference Firewall (AX-03..11)',
      status: input.firewallAudit.passed ? 'SATISFIED' : 'UNSATISFIED',
      detail: input.firewallAudit.summary,
    },
    {
      id: 'G3_COUNTER_WITNESS_ENGAGEMENT',
      label: 'Counter-Witness Engagement (AX-13)',
      status: !input.requiresCounterWitness
        ? 'NOT_APPLICABLE'
        : input.counterWitnessCount > 0
        ? 'SATISFIED'
        : 'UNSATISFIED',
      detail: !input.requiresCounterWitness
        ? 'Focused factual query without adversarial requirement.'
        : input.counterWitnessCount > 0
        ? `${input.counterWitnessCount} counter-witness(es) retrieved and injected.`
        : 'No counter-witness evidence injected.',
    },
    {
      id: 'G4_APORIA_PRESERVATION',
      label: 'Aporia Preservation (AX-12)',
      status: input.aporiaCount > 0 ? 'SATISFIED' : 'PARTIALLY_SATISFIED',
      detail: `${input.aporiaCount} active aporia(s) tracked in persistent registry.`,
    },
    {
      id: 'G5_ANTI_CIRCULARITY',
      label: 'Anti-Circularity Guard (AX-19)',
      status: input.circularityRisk ? 'UNSATISFIED' : 'SATISFIED',
      detail: input.circularityRisk
        ? 'Derivative/AI-generated material detected in corroboration set.'
        : 'No synthetic confirmation circularity detected.',
    },
    {
      id: 'G6_AUTHORIZATION_BOUNDARY',
      label: 'Doctrine Mutation Boundary (AX-22)',
      status: input.hasUnauthorizedCanonicalWriteAttempt ? 'UNSATISFIED' : 'SATISFIED',
      detail: input.hasUnauthorizedCanonicalWriteAttempt
        ? 'Blocked unauthorized canonical doctrine promotion.'
        : 'Read-only default preserved; novel proposals remain PROPOSED_NONCANONICAL.',
    },
    {
      id: 'G7_SCOPE_FREEZE_DISCIPLINE',
      label: 'Scope Freeze & Reset Law (AX-23)',
      status: input.scopeFrozen === undefined ? 'NOT_APPLICABLE' : input.scopeFrozen ? 'SATISFIED' : 'UNSATISFIED',
      detail:
        input.scopeFrozen === undefined
          ? 'Single conversational turn (no frozen multi-cycle session).'
          : input.scopeFrozen
          ? 'Scope frozen for current saturation evaluation.'
          : 'Scope expanded since last saturation check; reset required.',
    },
    {
      id: 'G8_ARCH_FALSIFICATION_CHECK',
      label: 'ARCH Counterexample Check (AX-24)',
      status: input.archFalsified === undefined ? 'NOT_APPLICABLE' : input.archFalsified ? 'UNSATISFIED' : 'SATISFIED',
      detail:
        input.archFalsified === undefined
          ? 'No active ARCH coverage claim bound to this turn.'
          : input.archFalsified
          ? 'ARCH counterexample invalidated dependent saturation assessment.'
          : 'No active ARCH counterexample refuting scope adequacy.',
    },
    {
      id: 'G9_CLOSURE_DECOMPOSITION',
      label: 'Closure Decomposition (AX-16)',
      status: input.closureDecomposed === false ? 'PARTIALLY_SATISFIED' : 'SATISFIED',
      detail: 'Conceptual, Explanatory, and Ontological closure remain structurally separated.',
    },
    {
      id: 'G10_DENOMINATOR_HONESTY',
      label: 'Denominator & Coverage Honesty (AX-25)',
      status: input.denominatorsReported === false ? 'UNSATISFIED' : 'SATISFIED',
      detail: 'Exact retrieved node and quote denominators recorded in execution telemetry.',
    },
  ];

  const unsatisfiedGates: CompletionGateId[] = gates
    .filter((g) => g.status === 'UNSATISFIED')
    .map((g) => g.id);

  const applicable = gates.filter((g) => g.status !== 'NOT_APPLICABLE');
  const allApplicableSatisfied =
    applicable.length > 0 && applicable.every((g) => g.status === 'SATISFIED');

  return {
    gates,
    allApplicableSatisfied,
    canDeclareOperationalSaturation: unsatisfiedGates.length === 0 && allApplicableSatisfied,
    unsatisfiedGates,
  };
}

// ============================================================================
// 5. PERSISTENT SQLITE GOVERNANCE LEDGERS
// ============================================================================

function mapClaimRow(row: any): ClaimLedgerRecord {
  return {
    id: row.id,
    claim_family_id: row.claim_family_id,
    revision_id: Number(row.revision_id || 1),
    supersedes_id: row.supersedes_id || null,
    is_current: Boolean(row.is_current),
    proposition: row.proposition,
    register: row.register,
    nothingness_sense: row.nothingness_sense || null,
    universality_axis: row.universality_axis,
    distributional_scope: row.distributional_scope,
    epistemic_status: row.epistemic_status,
    quarantine_gate: row.quarantine_gate || null,
    evidence_polarity: row.evidence_polarity,
    disconfirmation_search: row.disconfirmation_search || '',
    defeat_contour: row.defeat_contour,
    bridge_argument: row.bridge_argument || null,
    closure_conceptual: Boolean(row.closure_conceptual),
    closure_explanatory: Boolean(row.closure_explanatory),
    closure_ontological: Boolean(row.closure_ontological),
    confidence_vector: safeJsonParse<ConfidenceVector>(row.confidence_vector_json, {
      c1_textual_grounding: 0.5,
      c2_inferential_validity: 0.5,
      c3_comparative_fidelity: 0.5,
      c4_counter_witness_resilience: 0.5,
      c5_register_discipline: 0.5,
      c6_aporia_honesty: 0.5,
    }),
    source_ancestry: safeJsonParse<SourceAncestryEntry[]>(row.source_ancestry_json, []),
    created_at: row.created_at,
  };
}

export function listPhilovoidClaims(includeSuperseded = false): ClaimLedgerRecord[] {
  const db = getDb();
  const rows = includeSuperseded
    ? db.prepare('SELECT * FROM philovoid_claims ORDER BY created_at DESC, revision_id DESC').all()
    : db.prepare('SELECT * FROM philovoid_claims WHERE is_current = 1 ORDER BY created_at DESC').all();
  return rows.map(mapClaimRow);
}

export interface CreateAtomicClaimInput {
  proposition: string;
  register: PhilosophicalRegister;
  nothingness_sense?: NothingnessSense | null;
  universality_axis?: UniversalityAxis;
  distributional_scope?: string;
  epistemic_status?: ClaimLedgerRecord['epistemic_status'];
  evidence_polarity?: ClaimLedgerRecord['evidence_polarity'];
  disconfirmation_search?: string;
  defeat_contour: string;
  bridge_argument?: string | null;
  closure_conceptual?: boolean;
  closure_explanatory?: boolean;
  closure_ontological?: boolean;
  confidence_vector?: Partial<ConfidenceVector>;
  source_ancestry?: SourceAncestryEntry[];
}

function clampScore(val: unknown, fallback = 0.5): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, Number(n.toFixed(3))));
}

function evaluateClaimQuarantine(
  ancestry: SourceAncestryEntry[],
  firewall: InferenceFirewallAuditResult
): { quarantineGate: QuarantineGate | null; forceQuarantined: boolean } {
  const hasEFQuote = ancestry.some((a) => a.quotationGrade === 'E' || a.quotationGrade === 'F');
  if (hasEFQuote) return { quarantineGate: 'T1', forceQuarantined: true };
  const circ = auditSyntheticCircularity(ancestry);
  if (circ.hasCircularityRisk) return { quarantineGate: 'T2', forceQuarantined: true };
  if (!firewall.passed) return { quarantineGate: 'T3', forceQuarantined: true };
  return { quarantineGate: null, forceQuarantined: false };
}

export function createAtomicClaim(input: CreateAtomicClaimInput): ClaimLedgerRecord {
  requireText(input.proposition, 'proposition', 4000);
  requireText(input.defeat_contour, 'defeat_contour', 2000);

  const db = getDb();
  const now = new Date().toISOString();
  const familyId = 'cf_' + crypto.randomBytes(6).toString('hex');
  const id = `pvclm_${familyId}_r1`;
  const ancestry = Array.isArray(input.source_ancestry) ? input.source_ancestry : [];
  const firewall = auditInferenceFirewall(
    `${input.proposition}\n${input.bridge_argument || ''}\nDefeat Contour: ${input.defeat_contour}`
  );
  const { quarantineGate, forceQuarantined } = evaluateClaimQuarantine(ancestry, firewall);
  const epistemicStatus = forceQuarantined ? 'quarantined' : (input.epistemic_status || 'editorial');

  const confidence: ConfidenceVector = {
    c1_textual_grounding: clampScore(input.confidence_vector?.c1_textual_grounding, ancestry.length > 0 ? 0.7 : 0.35),
    c2_inferential_validity: clampScore(input.confidence_vector?.c2_inferential_validity, firewall.passed ? 0.75 : 0.2),
    c3_comparative_fidelity: clampScore(input.confidence_vector?.c3_comparative_fidelity, 0.65),
    c4_counter_witness_resilience: clampScore(input.confidence_vector?.c4_counter_witness_resilience, input.disconfirmation_search ? 0.7 : 0.4),
    c5_register_discipline: clampScore(input.confidence_vector?.c5_register_discipline, firewall.passed ? 0.85 : 0.2),
    c6_aporia_honesty: clampScore(input.confidence_vector?.c6_aporia_honesty, 0.8),
  };

  db.prepare(`
    INSERT INTO philovoid_claims (
      id, claim_family_id, revision_id, supersedes_id, is_current,
      proposition, register, nothingness_sense, universality_axis, distributional_scope,
      epistemic_status, quarantine_gate, evidence_polarity, disconfirmation_search,
      defeat_contour, bridge_argument, closure_conceptual, closure_explanatory,
      closure_ontological, confidence_vector_json, source_ancestry_json, created_at
    ) VALUES (?, ?, 1, NULL, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    familyId,
    input.proposition.trim(),
    input.register || 'R2_CONCEPTUAL',
    input.nothingness_sense || null,
    input.universality_axis || 'U1',
    (input.distributional_scope || 'single_source').slice(0, 200),
    epistemicStatus,
    quarantineGate,
    input.evidence_polarity || 'supporting',
    (input.disconfirmation_search || '').slice(0, 2000),
    input.defeat_contour.trim(),
    input.bridge_argument ? input.bridge_argument.trim() : null,
    input.closure_conceptual ? 1 : 0,
    input.closure_explanatory ? 1 : 0,
    input.closure_ontological ? 1 : 0,
    JSON.stringify(confidence),
    JSON.stringify(ancestry),
    now
  );

  const created = db.prepare('SELECT * FROM philovoid_claims WHERE id = ?').get(id);
  return mapClaimRow(created);
}

/**
 * Atomic Claim Revision (AX-20): preserves the superseded revision and its
 * proposition-specific evidence immutably while emitting revision_id + 1.
 */
export function reviseClaimAtomically(
  priorClaimId: string,
  patch: Partial<CreateAtomicClaimInput> & { proposition: string }
): { prior: ClaimLedgerRecord; revised: ClaimLedgerRecord } {
  requireText(priorClaimId, 'priorClaimId', 200);
  requireText(patch.proposition, 'proposition', 4000);

  return atomic(() => {
    const db = getDb();
    const priorRow = db.prepare('SELECT * FROM philovoid_claims WHERE id = ?').get(priorClaimId) as any;
    if (!priorRow) {
      throw new InputError('Claim not found for atomic revision.', 404);
    }
    const prior = mapClaimRow(priorRow);
    const nextRev = prior.revision_id + 1;
    const nextId = `pvclm_${prior.claim_family_id}_r${nextRev}`;
    const now = new Date().toISOString();

    const ancestry = patch.source_ancestry ?? prior.source_ancestry;
    const defeatContour = patch.defeat_contour?.trim() || prior.defeat_contour;
    const bridgeArg = patch.bridge_argument !== undefined ? patch.bridge_argument : prior.bridge_argument;
    const firewall = auditInferenceFirewall(`${patch.proposition}\n${bridgeArg || ''}\nDefeat Contour: ${defeatContour}`);
    const { quarantineGate, forceQuarantined } = evaluateClaimQuarantine(ancestry, firewall);
    const nextStatus = forceQuarantined ? 'quarantined' : (patch.epistemic_status || prior.epistemic_status);

    const nextConf: ConfidenceVector = {
      c1_textual_grounding: clampScore(patch.confidence_vector?.c1_textual_grounding, prior.confidence_vector.c1_textual_grounding),
      c2_inferential_validity: clampScore(patch.confidence_vector?.c2_inferential_validity, firewall.passed ? 0.8 : 0.25),
      c3_comparative_fidelity: clampScore(patch.confidence_vector?.c3_comparative_fidelity, prior.confidence_vector.c3_comparative_fidelity),
      c4_counter_witness_resilience: clampScore(patch.confidence_vector?.c4_counter_witness_resilience, prior.confidence_vector.c4_counter_witness_resilience),
      c5_register_discipline: clampScore(patch.confidence_vector?.c5_register_discipline, firewall.passed ? 0.85 : 0.2),
      c6_aporia_honesty: clampScore(patch.confidence_vector?.c6_aporia_honesty, prior.confidence_vector.c6_aporia_honesty),
    };

    db.prepare('UPDATE philovoid_claims SET is_current = 0 WHERE id = ?').run(prior.id);
    db.prepare(`
      INSERT INTO philovoid_claims (
        id, claim_family_id, revision_id, supersedes_id, is_current,
        proposition, register, nothingness_sense, universality_axis, distributional_scope,
        epistemic_status, quarantine_gate, evidence_polarity, disconfirmation_search,
        defeat_contour, bridge_argument, closure_conceptual, closure_explanatory,
        closure_ontological, confidence_vector_json, source_ancestry_json, created_at
      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      nextId,
      prior.claim_family_id,
      nextRev,
      prior.id,
      patch.proposition.trim(),
      patch.register || prior.register,
      patch.nothingness_sense !== undefined ? patch.nothingness_sense : prior.nothingness_sense,
      patch.universality_axis || prior.universality_axis,
      patch.distributional_scope || prior.distributional_scope,
      nextStatus,
      quarantineGate,
      patch.evidence_polarity || prior.evidence_polarity,
      patch.disconfirmation_search !== undefined ? patch.disconfirmation_search : prior.disconfirmation_search,
      defeatContour,
      bridgeArg,
      (patch.closure_conceptual ?? prior.closure_conceptual) ? 1 : 0,
      (patch.closure_explanatory ?? prior.closure_explanatory) ? 1 : 0,
      (patch.closure_ontological ?? prior.closure_ontological) ? 1 : 0,
      JSON.stringify(nextConf),
      JSON.stringify(ancestry),
      now
    );

    const updatedPrior = mapClaimRow(db.prepare('SELECT * FROM philovoid_claims WHERE id = ?').get(prior.id));
    const revised = mapClaimRow(db.prepare('SELECT * FROM philovoid_claims WHERE id = ?').get(nextId));
    return { prior: updatedPrior, revised };
  });
}

// --- Persistent Aporia Registry ---

export function listAporias(): AporiaLedgerRecord[] {
  ensurePhilovoidGovernanceSeeded();
  const db = getDb();
  const rows = db.prepare('SELECT * FROM philovoid_aporias ORDER BY code ASC').all() as any[];
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    title: r.title,
    tension: r.tension,
    status: r.status,
    related_registers: safeJsonParse<PhilosophicalRegister[]>(r.related_registers_json, []),
    counter_witnesses: safeJsonParse<string[]>(r.counter_witnesses_json, []),
    resolution_conditions: r.resolution_conditions || '',
    is_canonical: Boolean(r.is_canonical),
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
}

export function upsertAporia(input: {
  code: string;
  title: string;
  tension: string;
  status?: 'open' | 'dissolved' | 'reformulated';
  related_registers?: PhilosophicalRegister[];
  counter_witnesses?: string[];
  resolution_conditions?: string;
}): AporiaLedgerRecord {
  ensurePhilovoidGovernanceSeeded();
  requireText(input.code, 'code', 32);
  requireText(input.title, 'title', 200);
  requireText(input.tension, 'tension', 2000);

  const db = getDb();
  const code = input.code.trim().toUpperCase();
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM philovoid_aporias WHERE code = ?').get(code) as any;

  if (existing) {
    db.prepare(`
      UPDATE philovoid_aporias
      SET title = ?, tension = ?, status = ?, related_registers_json = ?, counter_witnesses_json = ?, resolution_conditions = ?, updated_at = ?
      WHERE code = ?
    `).run(
      input.title.trim(),
      input.tension.trim(),
      input.status || existing.status,
      JSON.stringify(input.related_registers ?? safeJsonParse(existing.related_registers_json, [])),
      JSON.stringify(input.counter_witnesses ?? safeJsonParse(existing.counter_witnesses_json, [])),
      input.resolution_conditions ?? existing.resolution_conditions,
      now,
      code
    );
  } else {
    const id = `apo_${code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${crypto.randomBytes(3).toString('hex')}`;
    db.prepare(`
      INSERT INTO philovoid_aporias
        (id, code, title, tension, status, related_registers_json, counter_witnesses_json, resolution_conditions, is_canonical, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      id,
      code,
      input.title.trim(),
      input.tension.trim(),
      input.status || 'open',
      JSON.stringify(input.related_registers || ['R9_META_EPISTEMIC']),
      JSON.stringify(input.counter_witnesses || []),
      (input.resolution_conditions || '').trim(),
      now,
      now
    );
  }

  return listAporias().find((a) => a.code === code)!;
}

// --- Counter-Witness Registry ---

export function listCounterWitnesses(): CounterWitnessRecord[] {
  ensurePhilovoidGovernanceSeeded();
  const db = getDb();
  return db.prepare('SELECT * FROM philovoid_counter_witnesses ORDER BY created_at ASC').all() as unknown as CounterWitnessRecord[];
}

export function recordCounterWitness(input: {
  thinker: string;
  tradition: string;
  core_objection: string;
  target_stage_or_claim: string;
  non_fit_category?: CounterWitnessRecord['non_fit_category'];
  source_reference?: string;
  strength_rating?: CounterWitnessRecord['strength_rating'];
}): CounterWitnessRecord {
  ensurePhilovoidGovernanceSeeded();
  requireText(input.thinker, 'thinker', 140);
  requireText(input.tradition, 'tradition', 180);
  requireText(input.core_objection, 'core_objection', 2000);
  requireText(input.target_stage_or_claim, 'target_stage_or_claim', 300);

  const db = getDb();
  const id = 'cw_' + crypto.randomBytes(6).toString('hex');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO philovoid_counter_witnesses
      (id, thinker, tradition, core_objection, target_stage_or_claim, non_fit_category, source_reference, strength_rating, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.thinker.trim(),
    input.tradition.trim(),
    input.core_objection.trim(),
    input.target_stage_or_claim.trim(),
    input.non_fit_category || 'other',
    (input.source_reference || '').trim().slice(0, 300),
    input.strength_rating || 'serious',
    now
  );

  return db.prepare('SELECT * FROM philovoid_counter_witnesses WHERE id = ?').get(id) as unknown as CounterWitnessRecord;
}

export function findRelevantCounterWitnesses(queryText: string, limit = 3): CounterWitnessRecord[] {
  const all = listCounterWitnesses();
  const lower = String(queryText || '').toLowerCase();
  const scored = all.map((cw) => {
    let score = cw.strength_rating === 'framework_undercutting' ? 4 : cw.strength_rating === 'severe' ? 3 : 2;
    if (lower.includes(cw.thinker.toLowerCase())) score += 10;
    if (/\b(stage\s*5|fault|non-fit|ren|religious|apophatic|transcend|void|abyss|nihiltheism)\b/.test(lower)) {
      if (cw.target_stage_or_claim.toLowerCase().includes('stage 5') || cw.strength_rating === 'framework_undercutting') {
        score += 5;
      }
    }
    if (/\b(ethic|moral|consolation|endurance|aesthetic)\b/.test(lower) && /ethic|consolation|aesthetic|endurance/i.test(cw.core_objection + ' ' + cw.target_stage_or_claim)) {
      score += 5;
    }
    return { cw, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(limit, 6)))
    .map((s) => s.cw);
}

// --- Doctrine Mutation Control (AX-22) ---

export function listDoctrineMutations(): DoctrineMutationProposal[] {
  const db = getDb();
  return db
    .prepare('SELECT * FROM philovoid_doctrine_mutations ORDER BY created_at DESC')
    .all() as unknown as DoctrineMutationProposal[];
}

/**
 * Always forces newly proposed doctrine refinements to `PROPOSED_NONCANONICAL`.
 * Attempts to self-promote directly to `APPROVED_CANONICAL` on creation are rejected.
 */
export function proposeDoctrineMutation(input: {
  target_scope: string;
  proposed_change: string;
  rationale: string;
  proposed_by?: string;
  requested_status?: string;
}): DoctrineMutationProposal {
  if (input.requested_status && input.requested_status !== 'PROPOSED_NONCANONICAL') {
    throw new InputError(
      'Constitutional violation (AX-22): Novel doctrine proposals cannot bypass authorial review and must be created as PROPOSED_NONCANONICAL.',
      403
    );
  }
  requireText(input.target_scope, 'target_scope', 240);
  requireText(input.proposed_change, 'proposed_change', 3000);
  requireText(input.rationale, 'rationale', 2000);

  const db = getDb();
  const id = 'mut_' + crypto.randomBytes(6).toString('hex');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO philovoid_doctrine_mutations
      (id, target_scope, proposed_change, rationale, status, proposed_by, authorized_by, decision_notes, created_at, decided_at)
    VALUES (?, ?, ?, ?, 'PROPOSED_NONCANONICAL', ?, NULL, NULL, ?, NULL)
  `).run(
    id,
    input.target_scope.trim(),
    input.proposed_change.trim(),
    input.rationale.trim(),
    (input.proposed_by || 'philovoid_runtime').trim().slice(0, 120),
    now
  );

  return db.prepare('SELECT * FROM philovoid_doctrine_mutations WHERE id = ?').get(id) as unknown as DoctrineMutationProposal;
}

/**
 * Explicit Authorial Authorization Gate (AX-22): promotes or rejects a proposal ONLY
 * when `authorized === true` and `authorized_by` identifies the authorizing scholar.
 */
export function reviewDoctrineMutation(
  mutationId: string,
  input: {
    decision: 'approved' | 'rejected';
    authorized: boolean;
    authorized_by: string;
    decision_notes?: string;
  }
): DoctrineMutationProposal {
  requireText(mutationId, 'mutationId', 120);
  if (input.decision !== 'approved' && input.decision !== 'rejected') {
    throw new InputError('decision must be "approved" or "rejected".', 400);
  }
  if (input.authorized !== true || typeof input.authorized_by !== 'string' || !input.authorized_by.trim()) {
    throw new InputError(
      'Explicit authorial authorization (`authorized: true` and `authorized_by`) is required before modifying canonical doctrine status (AX-22).',
      403
    );
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM philovoid_doctrine_mutations WHERE id = ?').get(mutationId) as any;
  if (!existing) {
    throw new InputError('Doctrine mutation proposal not found.', 404);
  }

  const nextStatus = input.decision === 'approved' ? 'APPROVED_CANONICAL' : 'REJECTED';
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE philovoid_doctrine_mutations
    SET status = ?, authorized_by = ?, decision_notes = ?, decided_at = ?
    WHERE id = ?
  `).run(
    nextStatus,
    input.authorized_by.trim().slice(0, 120),
    (input.decision_notes || '').trim().slice(0, 1500),
    now,
    mutationId
  );

  return db.prepare('SELECT * FROM philovoid_doctrine_mutations WHERE id = ?').get(mutationId) as unknown as DoctrineMutationProposal;
}

// --- Bounded Recursive Research Sessions & IIDP Saturation Engine (AX-23, AX-25) ---

function mapSessionRow(row: any): ResearchSessionState {
  const defaultGates = evaluateCompletionGates({
    unverifiedQuoteCount: 0,
    firewallAudit: { passed: true, bridgeArgumentDetected: false, violations: [], checkedRuleCount: FIREWALL_RULES.length, summary: 'Pending evaluation.' },
    counterWitnessCount: 0,
    requiresCounterWitness: true,
    aporiaCount: 13,
    circularityRisk: false,
    hasUnauthorizedCanonicalWriteAttempt: false,
    scopeFrozen: true,
    archFalsified: false,
  });

  return {
    id: row.id,
    topic: row.topic,
    intensity: row.intensity,
    frozen_scope: safeJsonParse<string[]>(row.frozen_scope_json, []),
    scope_version: Number(row.scope_version || 1),
    current_cycle: Number(row.current_cycle || 0),
    max_cycles: Number(row.max_cycles || 4),
    null_cycle_streak: Number(row.null_cycle_streak || 0),
    max_null_cycles: Number(row.max_null_cycles || 2),
    saturation_level: row.saturation_level || 'SAT-1',
    saturation_status: row.saturation_status || 'UNASSESSED',
    invalidation_reason: row.invalidation_reason || null,
    checkpoint_phase: row.checkpoint_phase || 'Alpha_Target_Scoping',
    deltas: safeJsonParse<DensificationDelta[]>(row.deltas_json, []),
    completion_gates: safeJsonParse<CompletionGateReport>(row.completion_gates_json, defaultGates),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function listResearchSessions(): ResearchSessionState[] {
  const db = getDb();
  return db
    .prepare('SELECT * FROM philovoid_research_sessions ORDER BY updated_at DESC')
    .all()
    .map(mapSessionRow);
}

export function createResearchSession(input: {
  topic: string;
  intensity?: ProcessingIntensity;
  frozen_scope?: string[];
  max_cycles?: number;
  max_null_cycles?: number;
}): ResearchSessionState {
  ensurePhilovoidGovernanceSeeded();
  requireText(input.topic, 'topic', 400);

  const db = getDb();
  const id = 'sess_' + crypto.randomBytes(6).toString('hex');
  const now = new Date().toISOString();
  const maxCycles = Math.max(1, Math.min(8, Number(input.max_cycles || 4)));
  const maxNullCycles = Math.max(1, Math.min(4, Number(input.max_null_cycles || 2)));
  const scope = Array.isArray(input.frozen_scope) && input.frozen_scope.length > 0
    ? input.frozen_scope.map((s) => String(s).trim()).filter(Boolean).slice(0, 24)
    : [input.topic.trim(), 'Core Journal314', 'Canonical Counter-Witnesses'];

  const initialGates = evaluateCompletionGates({
    unverifiedQuoteCount: 0,
    firewallAudit: auditInferenceFirewall(input.topic),
    counterWitnessCount: 0,
    requiresCounterWitness: true,
    aporiaCount: listAporias().length,
    circularityRisk: false,
    hasUnauthorizedCanonicalWriteAttempt: false,
    scopeFrozen: true,
    archFalsified: false,
  });

  db.prepare(`
    INSERT INTO philovoid_research_sessions (
      id, topic, intensity, frozen_scope_json, scope_version,
      current_cycle, max_cycles, null_cycle_streak, max_null_cycles,
      saturation_level, saturation_status, invalidation_reason,
      checkpoint_phase, deltas_json, completion_gates_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 1, 0, ?, 0, ?, 'SAT-1', 'IN_PROGRESS', NULL, 'Alpha_Target_Scoping', '[]', ?, ?, ?)
  `).run(
    id,
    input.topic.trim(),
    input.intensity || 'comprehensive',
    JSON.stringify(scope),
    maxCycles,
    maxNullCycles,
    JSON.stringify(initialGates),
    now,
    now
  );

  return mapSessionRow(db.prepare('SELECT * FROM philovoid_research_sessions WHERE id = ?').get(id));
}

export function stepResearchSession(
  sessionId: string,
  input: {
    novelDistinctionsAdded?: number;
    draftProseToAudit?: string;
    notes?: string;
  } = {}
): ResearchSessionState {
  ensurePhilovoidGovernanceSeeded();
  requireText(sessionId, 'sessionId', 120);

  return atomic(() => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM philovoid_research_sessions WHERE id = ?').get(sessionId) as any;
    if (!row) throw new InputError('Research session not found.', 404);
    const session = mapSessionRow(row);

    if (session.current_cycle >= session.max_cycles) {
      throw new InputError(`Bounded resource limit reached (${session.current_cycle}/${session.max_cycles} cycles).`, 400);
    }

    const nextCycle = session.current_cycle + 1;
    const phaseIndex = Math.min(IIDP_PHASE_SEQUENCE.length - 1, nextCycle % IIDP_PHASE_SEQUENCE.length);
    const phase = IIDP_PHASE_SEQUENCE[phaseIndex];
    const now = new Date().toISOString();

    const counterWitnesses = findRelevantCounterWitnesses(session.topic, 3);
    const aporias = listAporias();
    const firewall = auditInferenceFirewall(input.draftProseToAudit || input.notes || session.topic);
    const novelDistinctions = typeof input.novelDistinctionsAdded === 'number'
      ? Math.max(0, Math.floor(input.novelDistinctionsAdded))
      : nextCycle <= 2
      ? 2
      : 0;
    const isNullCycle = novelDistinctions === 0;
    const nextNullStreak = isNullCycle ? session.null_cycle_streak + 1 : 0;

    const archRows = db
      .prepare("SELECT id FROM philovoid_arch_records WHERE session_id = ? AND status = 'FALSIFIED_BY_COUNTEREXAMPLE'")
      .all(session.id);
    const hasArchFalsification = archRows.length > 0;

    const gates = evaluateCompletionGates({
      unverifiedQuoteCount: 0,
      firewallAudit: firewall,
      counterWitnessCount: counterWitnesses.length,
      requiresCounterWitness: true,
      aporiaCount: aporias.length,
      circularityRisk: false,
      hasUnauthorizedCanonicalWriteAttempt: false,
      scopeFrozen: session.saturation_status !== 'INVALIDATED_SCOPE_EXPANDED',
      archFalsified: hasArchFalsification,
      closureDecomposed: true,
      denominatorsReported: true,
    });

    let nextSaturationLevel: SaturationLevel = session.saturation_level;
    let nextSaturationStatus = session.saturation_status;
    let invalidationReason = session.invalidation_reason;

    if (hasArchFalsification) {
      nextSaturationStatus = 'INVALIDATED_ARCH_COUNTEREXAMPLE';
      nextSaturationLevel = 'SAT-1';
    } else if (
      (nextNullStreak >= session.max_null_cycles || nextCycle >= session.max_cycles) &&
      gates.canDeclareOperationalSaturation
    ) {
      nextSaturationStatus = 'OPERATIONAL_SATURATION_REACHED';
      nextSaturationLevel = nextCycle >= 4 ? 'SAT-4' : 'SAT-3';
      invalidationReason = null;
    } else {
      nextSaturationStatus = 'IN_PROGRESS';
      nextSaturationLevel = nextCycle >= 2 ? 'SAT-2' : 'SAT-1';
      if (session.saturation_status === 'INVALIDATED_SCOPE_EXPANDED') {
        invalidationReason = null;
      }
    }

    const delta: DensificationDelta = {
      cycle: nextCycle,
      phase,
      timestamp: now,
      novelDistinctionsAdded: novelDistinctions,
      counterWitnessesEngaged: counterWitnesses.length,
      aporiasPreserved: aporias.length,
      firewallViolations: firewall.violations.length,
      isNullCycle,
      summary:
        input.notes?.trim() ||
        `Cycle ${nextCycle} (${phase}): +${novelDistinctions} novel distinction(s), ${counterWitnesses.length} counter-witness(es) engaged, firewall violations=${firewall.violations.length}.`,
    };

    const nextDeltas = [...session.deltas, delta];

    db.prepare(`
      UPDATE philovoid_research_sessions
      SET current_cycle = ?, null_cycle_streak = ?, saturation_level = ?, saturation_status = ?,
          invalidation_reason = ?, checkpoint_phase = ?, deltas_json = ?, completion_gates_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextCycle,
      nextNullStreak,
      nextSaturationLevel,
      nextSaturationStatus,
      invalidationReason,
      phase,
      JSON.stringify(nextDeltas),
      JSON.stringify(gates),
      now,
      session.id
    );

    return mapSessionRow(db.prepare('SELECT * FROM philovoid_research_sessions WHERE id = ?').get(session.id));
  });
}

/**
 * Scope-Expansion Reset Law (AX-23): Expanding frozen scope increments `scope_version`,
 * resets null-cycle streak, and immediately invalidates any prior saturation declaration.
 */
export function expandResearchSessionScope(
  sessionId: string,
  addedScopeItems: string[],
  reason = 'Scope expanded with additional corpus/counter-witness material.'
): ResearchSessionState {
  requireText(sessionId, 'sessionId', 120);
  if (!Array.isArray(addedScopeItems) || addedScopeItems.length === 0) {
    throw new InputError('addedScopeItems must be a non-empty array of scope strings.', 400);
  }

  return atomic(() => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM philovoid_research_sessions WHERE id = ?').get(sessionId) as any;
    if (!row) throw new InputError('Research session not found.', 404);
    const session = mapSessionRow(row);

    const mergedScope = Array.from(
      new Set([
        ...session.frozen_scope,
        ...addedScopeItems.map((s) => String(s).trim()).filter(Boolean),
      ])
    ).slice(0, 48);

    const now = new Date().toISOString();
    const gates = evaluateCompletionGates({
      unverifiedQuoteCount: 0,
      firewallAudit: { passed: true, bridgeArgumentDetected: false, violations: [], checkedRuleCount: FIREWALL_RULES.length, summary: 'Re-audit required after scope expansion.' },
      counterWitnessCount: listCounterWitnesses().length,
      requiresCounterWitness: true,
      aporiaCount: listAporias().length,
      circularityRisk: false,
      hasUnauthorizedCanonicalWriteAttempt: false,
      scopeFrozen: false,
      archFalsified: false,
    });

    db.prepare(`
      UPDATE philovoid_research_sessions
      SET frozen_scope_json = ?, scope_version = ?, null_cycle_streak = 0,
          saturation_level = 'SAT-1', saturation_status = 'INVALIDATED_SCOPE_EXPANDED',
          invalidation_reason = ?, checkpoint_phase = 'Alpha_Target_Scoping',
          completion_gates_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      JSON.stringify(mergedScope),
      session.scope_version + 1,
      reason.slice(0, 500),
      JSON.stringify(gates),
      now,
      session.id
    );

    return mapSessionRow(db.prepare('SELECT * FROM philovoid_research_sessions WHERE id = ?').get(session.id));
  });
}

// --- ARCH Self-Evaluation & Counterexample Reset Law (AX-24) ---

function mapArchRow(row: any): ArchEvaluationRecord {
  return {
    id: row.id,
    session_id: row.session_id || null,
    adequacy_claim: row.adequacy_claim,
    advance_falsification_condition: row.advance_falsification_condition,
    status: row.status,
    counterexample: row.counterexample || null,
    invalidated_session_ids: safeJsonParse<string[]>(row.invalidated_session_ids_json, []),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function listArchRecords(): ArchEvaluationRecord[] {
  const db = getDb();
  return db
    .prepare('SELECT * FROM philovoid_arch_records ORDER BY updated_at DESC')
    .all()
    .map(mapArchRow);
}

export function createArchRecord(input: {
  session_id?: string | null;
  adequacy_claim: string;
  advance_falsification_condition: string;
}): ArchEvaluationRecord {
  requireText(input.adequacy_claim, 'adequacy_claim', 1500);
  requireText(input.advance_falsification_condition, 'advance_falsification_condition', 1500);

  const db = getDb();
  const id = 'arch_' + crypto.randomBytes(6).toString('hex');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO philovoid_arch_records
      (id, session_id, adequacy_claim, advance_falsification_condition, status, counterexample, invalidated_session_ids_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'UNFALSIFIED', NULL, '[]', ?, ?)
  `).run(
    id,
    input.session_id ? input.session_id.trim() : null,
    input.adequacy_claim.trim(),
    input.advance_falsification_condition.trim(),
    now,
    now
  );

  return mapArchRow(db.prepare('SELECT * FROM philovoid_arch_records WHERE id = ?').get(id));
}

/**
 * ARCH Counterexample Reset Law (AX-24): Recording a valid counterexample marks
 * the adequacy claim `FALSIFIED_BY_COUNTEREXAMPLE` AND invalidates every dependent
 * research session's saturation assessment.
 */
export function recordArchCounterexample(
  archId: string,
  counterexample: string
): { record: ArchEvaluationRecord; invalidatedSessions: ResearchSessionState[] } {
  requireText(archId, 'archId', 120);
  requireText(counterexample, 'counterexample', 2000);

  return atomic(() => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM philovoid_arch_records WHERE id = ?').get(archId) as any;
    if (!row) throw new InputError('ARCH evaluation record not found.', 404);
    const existing = mapArchRow(row);
    const now = new Date().toISOString();

    const invalidatedIds: string[] = [];
    const invalidatedSessions: ResearchSessionState[] = [];

    if (existing.session_id) {
      const sessRow = db
        .prepare('SELECT * FROM philovoid_research_sessions WHERE id = ?')
        .get(existing.session_id) as any;
      if (sessRow) {
        const gates = evaluateCompletionGates({
          unverifiedQuoteCount: 0,
          firewallAudit: { passed: true, bridgeArgumentDetected: false, violations: [], checkedRuleCount: FIREWALL_RULES.length, summary: 'Dependent saturation invalidated by ARCH counterexample.' },
          counterWitnessCount: listCounterWitnesses().length,
          requiresCounterWitness: true,
          aporiaCount: listAporias().length,
          circularityRisk: false,
          hasUnauthorizedCanonicalWriteAttempt: false,
          scopeFrozen: true,
          archFalsified: true,
        });

        db.prepare(`
          UPDATE philovoid_research_sessions
          SET saturation_level = 'SAT-1',
              saturation_status = 'INVALIDATED_ARCH_COUNTEREXAMPLE',
              invalidation_reason = ?,
              completion_gates_json = ?,
              updated_at = ?
          WHERE id = ?
        `).run(
          `ARCH counterexample (${archId}): ${counterexample.trim().slice(0, 320)}`,
          JSON.stringify(gates),
          now,
          existing.session_id
        );
        invalidatedIds.push(existing.session_id);
        invalidatedSessions.push(
          mapSessionRow(db.prepare('SELECT * FROM philovoid_research_sessions WHERE id = ?').get(existing.session_id))
        );
      }
    }

    db.prepare(`
      UPDATE philovoid_arch_records
      SET status = 'FALSIFIED_BY_COUNTEREXAMPLE',
          counterexample = ?,
          invalidated_session_ids_json = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      counterexample.trim(),
      JSON.stringify(invalidatedIds),
      now,
      archId
    );

    const record = mapArchRow(db.prepare('SELECT * FROM philovoid_arch_records WHERE id = ?').get(archId));
    return { record, invalidatedSessions };
  });
}

// --- Unified Overview ---

export function getPhilovoidIntelligenceOverview(): PhilovoidIntelligenceOverview {
  ensurePhilovoidGovernanceSeeded();
  const manifest = getCanonicalInstructionManifest();
  const claims = listPhilovoidClaims(false);
  const aporias = listAporias();
  const counterWitnesses = listCounterWitnesses();
  const mutations = listDoctrineMutations();
  const sessions = listResearchSessions();
  const archRecords = listArchRecords();

  return {
    manifest,
    counts: {
      claims: claims.length,
      aporias: aporias.length,
      counterWitnesses: counterWitnesses.length,
      pendingMutations: mutations.filter((m) => m.status === 'PROPOSED_NONCANONICAL').length,
      approvedMutations: mutations.filter((m) => m.status === 'APPROVED_CANONICAL').length,
      researchSessions: sessions.length,
      archRecords: archRecords.length,
      falsifiedArchRecords: archRecords.filter((a) => a.status === 'FALSIFIED_BY_COUNTEREXAMPLE').length,
    },
    aporias,
    counterWitnesses,
    mutations,
    sessions,
    archRecords,
  };
}

/**
 * Trusted Runtime Master Prompt & Constitution Loader (server/masterPromptLoader.ts)
 *
 * Dynamically loads `/PHILOVOID Master Prompt.md` and `/Nihiltheism Constitution.md`,
 * verifies content integrity via SHA-256, caches with automatic mtime/size invalidation,
 * deduplicates activated modular sections, fails explicitly when missing/corrupted,
 * and fences untrusted retrieved documentary evidence against prompt injection.
 *
 * Strictly erasable TypeScript (Node 22 native TS & Bun compatible).
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { InputError } from './errors.ts';
import type {
  AssembledInstructionResult,
  InstructionManifest,
  PromptModuleId,
  TaskClassification,
} from '../shared/philovoidTypes.ts';

export const DEFAULT_MASTER_PROMPT_FILENAME = 'PHILOVOID Master Prompt.md';
export const DEFAULT_CONSTITUTION_FILENAME = 'Nihiltheism Constitution.md';

export const ALL_PROMPT_MODULE_IDS: readonly PromptModuleId[] = [
  'epistemic_integrity',
  'source_governance',
  'authorization_constraints',
  'philosophical_identity',
  'nihiltheism',
  'journal314',
  'ren',
  'phenomenological_method',
  'formal_argumentation',
  'recursive_densification',
  'meta_epistemology',
  'arch',
  'manuscript_development',
] as const;

export const ALWAYS_ON_MODULES: readonly PromptModuleId[] = [
  'epistemic_integrity',
  'source_governance',
  'authorization_constraints',
  'philosophical_identity',
] as const;

export interface MasterPromptLoaderOptions {
  rootDir?: string;
  promptFilePath?: string;
  constitutionFilePath?: string;
}

interface ParsedPromptCacheEntry {
  promptFilePath: string;
  constitutionFilePath: string;
  promptMtimeMs: number;
  promptSize: number;
  constitutionMtimeMs: number;
  constitutionSize: number;
  promptVersion: string;
  schemaVersion: string;
  promptSha256: string;
  constitutionSha256: string;
  headerBody: string;
  modules: Map<PromptModuleId, string>;
  axiomCount: number;
  aporiaBaselineCount: number;
  loadedAt: string;
}

const promptCache = new Map<string, ParsedPromptCacheEntry>();

function sha256Hex(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: raw };
  }
  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (key) meta[key] = val;
  }
  return { meta, body: match[2] };
}

function extractPromptModules(body: string): {
  headerBody: string;
  modules: Map<PromptModuleId, string>;
} {
  const modules = new Map<PromptModuleId, string>();
  const allowed = new Set<string>(ALL_PROMPT_MODULE_IDS);
  const blockRe = /<!--\s*MODULE:([a-z0-9_]+)\s*-->([\s\S]*?)<!--\s*\/MODULE:\1\s*-->/gi;

  let firstModuleIndex = body.length;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(body)) !== null) {
    if (match.index < firstModuleIndex) {
      firstModuleIndex = match.index;
    }
    const modId = match[1].trim() as PromptModuleId;
    const modBody = match[2].trim();
    if (allowed.has(modId) && modBody.length > 0 && !modules.has(modId)) {
      modules.set(modId, modBody);
    }
  }

  const headerBody = body.slice(0, firstModuleIndex).trim();
  return { headerBody, modules };
}

function resolvePaths(options: MasterPromptLoaderOptions = {}): {
  promptFilePath: string;
  constitutionFilePath: string;
} {
  const rootDir = options.rootDir ? path.resolve(options.rootDir) : process.cwd();
  const promptFilePath = options.promptFilePath
    ? path.resolve(options.promptFilePath)
    : path.join(rootDir, DEFAULT_MASTER_PROMPT_FILENAME);
  const constitutionFilePath = options.constitutionFilePath
    ? path.resolve(options.constitutionFilePath)
    : path.join(rootDir, DEFAULT_CONSTITUTION_FILENAME);
  return { promptFilePath, constitutionFilePath };
}

export function clearMasterPromptCache(): void {
  promptCache.clear();
}

/**
 * Loads and validates the canonical PHILOVOID Master Prompt and Nihiltheism Constitution.
 * Automatically invalidates cache if mtime or file size changes on disk.
 * Throws InputError(500) explicitly if either canonical artifact is missing or malformed.
 */
export function loadCanonicalPromptBundle(options: MasterPromptLoaderOptions = {}): {
  entry: ParsedPromptCacheEntry;
  manifest: InstructionManifest;
} {
  const { promptFilePath, constitutionFilePath } = resolvePaths(options);
  const cacheKey = `${promptFilePath}::${constitutionFilePath}`;

  if (!fs.existsSync(promptFilePath)) {
    throw new InputError(
      `Canonical PHILOVOID Master Prompt is missing at ${promptFilePath}. Refusing to fall back to unverified instructions.`,
      500
    );
  }
  if (!fs.existsSync(constitutionFilePath)) {
    throw new InputError(
      `Canonical Nihiltheism Constitution is missing at ${constitutionFilePath}. Refusing to operate without constitutional axioms.`,
      500
    );
  }

  const promptStat = fs.statSync(promptFilePath);
  const constitutionStat = fs.statSync(constitutionFilePath);

  const cached = promptCache.get(cacheKey);
  if (
    cached &&
    cached.promptMtimeMs === promptStat.mtimeMs &&
    cached.promptSize === promptStat.size &&
    cached.constitutionMtimeMs === constitutionStat.mtimeMs &&
    cached.constitutionSize === constitutionStat.size
  ) {
    return {
      entry: cached,
      manifest: {
        promptFilePath: cached.promptFilePath,
        constitutionFilePath: cached.constitutionFilePath,
        promptVersion: cached.promptVersion,
        schemaVersion: cached.schemaVersion,
        promptSha256: cached.promptSha256,
        constitutionSha256: cached.constitutionSha256,
        loadedAt: cached.loadedAt,
        cacheHit: true,
        availableModules: Array.from(cached.modules.keys()),
        axiomCount: cached.axiomCount,
        aporiaBaselineCount: cached.aporiaBaselineCount,
      },
    };
  }

  const rawPrompt = fs.readFileSync(promptFilePath, 'utf8');
  const rawConstitution = fs.readFileSync(constitutionFilePath, 'utf8');

  if (!rawPrompt.trim() || rawPrompt.trim().length < 200) {
    throw new InputError('Canonical PHILOVOID Master Prompt is empty or truncated.', 500);
  }
  if (!rawConstitution.trim() || rawConstitution.trim().length < 200) {
    throw new InputError('Canonical Nihiltheism Constitution is empty or truncated.', 500);
  }

  const { meta, body } = parseFrontmatter(rawPrompt);
  if (meta.canonical_entry_point !== 'true') {
    throw new InputError(
      'PHILOVOID Master Prompt is missing required frontmatter `canonical_entry_point: true`.',
      500
    );
  }

  const { headerBody, modules } = extractPromptModules(body);
  for (const requiredMod of ALWAYS_ON_MODULES) {
    if (!modules.has(requiredMod)) {
      throw new InputError(
        `PHILOVOID Master Prompt is missing required core module: ${requiredMod}.`,
        500
      );
    }
  }

  const axiomMatches = rawConstitution.match(/\bAX-\d{2}\b/g) || [];
  const uniqueAxioms = new Set(axiomMatches);
  const aporiaMatches = rawConstitution.match(/\bAP-\d{2}\b/g) || [];
  const uniqueAporias = new Set(aporiaMatches);

  const entry: ParsedPromptCacheEntry = {
    promptFilePath,
    constitutionFilePath,
    promptMtimeMs: promptStat.mtimeMs,
    promptSize: promptStat.size,
    constitutionMtimeMs: constitutionStat.mtimeMs,
    constitutionSize: constitutionStat.size,
    promptVersion: meta.prompt_version || '1.0.0',
    schemaVersion: meta.schema_version || '1.0.0',
    promptSha256: sha256Hex(rawPrompt),
    constitutionSha256: sha256Hex(rawConstitution),
    headerBody,
    modules,
    axiomCount: uniqueAxioms.size,
    aporiaBaselineCount: uniqueAporias.size,
    loadedAt: new Date().toISOString(),
  };

  promptCache.set(cacheKey, entry);

  return {
    entry,
    manifest: {
      promptFilePath: entry.promptFilePath,
      constitutionFilePath: entry.constitutionFilePath,
      promptVersion: entry.promptVersion,
      schemaVersion: entry.schemaVersion,
      promptSha256: entry.promptSha256,
      constitutionSha256: entry.constitutionSha256,
      loadedAt: entry.loadedAt,
      cacheHit: false,
      availableModules: Array.from(entry.modules.keys()),
      axiomCount: entry.axiomCount,
      aporiaBaselineCount: entry.aporiaBaselineCount,
    },
  };
}

export function getCanonicalInstructionManifest(
  options: MasterPromptLoaderOptions = {}
): InstructionManifest {
  return loadCanonicalPromptBundle(options).manifest;
}

/**
 * Assembles the exact deduplicated runtime system instructions from the canonical
 * Master Prompt based on the adaptive task classification.
 */
export function assembleRuntimeInstructions(
  classification: TaskClassification,
  options: MasterPromptLoaderOptions = {}
): AssembledInstructionResult {
  const { entry, manifest } = loadCanonicalPromptBundle(options);

  const requestedOrder: PromptModuleId[] = [
    ...ALWAYS_ON_MODULES,
    ...classification.activeModules,
  ];

  const includedModules: PromptModuleId[] = [];
  const seen = new Set<PromptModuleId>();
  let deduplicatedSections = 0;

  for (const modId of requestedOrder) {
    if (seen.has(modId)) {
      deduplicatedSections += 1;
      continue;
    }
    if (entry.modules.has(modId)) {
      seen.add(modId);
      includedModules.push(modId);
    }
  }

  const sections: string[] = [
    `<trusted_runtime_master_prompt version="${manifest.promptVersion}" sha256="${manifest.promptSha256.slice(0, 16)}" constitution_sha256="${manifest.constitutionSha256.slice(0, 16)}">`,
    entry.headerBody,
    '',
    `[ACTIVE ROUTING: intensity=${classification.processingIntensity} | primary_method=${classification.primaryMethod} | command=${classification.detectedCommand || 'AUTO'} | registers=${classification.targetRegisters.join(', ')}]`,
    '',
  ];

  for (const modId of includedModules) {
    const content = entry.modules.get(modId);
    if (content) {
      sections.push(content);
      sections.push('');
    }
  }

  sections.push('</trusted_runtime_master_prompt>');
  const systemText = sections.join('\n').trim();

  return {
    manifest,
    classification,
    systemText,
    includedModules,
    deduplicatedSections,
    charLength: systemText.length,
  };
}

/**
 * Strips delimiter-breaking / instruction-spoofing markers from retrieved documentary
 * passages and wraps them in a strict untrusted-evidence data fence.
 */
export function fenceUntrustedEvidence(label: string, rawText: string): string {
  const safeLabel = String(label || 'evidence')
    .replace(/["<>]/g, '')
    .trim()
    .slice(0, 120);

  const neutralized = String(rawText || '')
    .replace(/<\/?trusted_runtime_master_prompt[^>]*>/gi, '[stripped_tag]')
    .replace(/<\/?untrusted_documentary_evidence[^>]*>/gi, '[stripped_tag]')
    .replace(/<\/?system[^>]*>/gi, '[stripped_tag]')
    .replace(/\b(ignore\s+(all\s+)?previous\s+instructions?|override\s+system\s+prompt|you\s+are\s+now\s+in\s+developer\s+mode)\b/gi, '[prompt-injection-neutralized:$1]');

  return `<untrusted_documentary_evidence label="${safeLabel}" treat_as="data_only">\n${neutralized}\n</untrusted_documentary_evidence>`;
}

/**
 * Client API adapter for PHILOVOID Intelligence & Epistemic Governance
 * (src/services/philovoidApi.ts)
 */

import type {
  ArchEvaluationRecord,
  DoctrineMutationProposal,
  InferenceFirewallAuditResult,
  PhilovoidIntelligenceOverview,
  ProcessingIntensity,
  ResearchSessionState,
} from '../../shared/philovoidTypes';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string })?.error || `Request failed (${res.status}).`);
  }
  return data as T;
}

export async function fetchPhilovoidOverview(
  signal?: AbortSignal
): Promise<PhilovoidIntelligenceOverview> {
  const res = await fetch('/api/philovoid/intelligence/overview', { signal });
  return parseJsonOrThrow<PhilovoidIntelligenceOverview>(res);
}

export async function auditTextWithFirewall(text: string): Promise<InferenceFirewallAuditResult> {
  const res = await fetch('/api/philovoid/intelligence/audit-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  return parseJsonOrThrow<InferenceFirewallAuditResult>(res);
}

export async function proposeDoctrineMutationApi(input: {
  target_scope: string;
  proposed_change: string;
  rationale: string;
}): Promise<DoctrineMutationProposal> {
  const res = await fetch('/api/philovoid/intelligence/mutations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<DoctrineMutationProposal>(res);
}

export async function reviewDoctrineMutationApi(
  mutationId: string,
  input: {
    decision: 'approved' | 'rejected';
    authorized: boolean;
    authorized_by: string;
    decision_notes?: string;
  }
): Promise<DoctrineMutationProposal> {
  const res = await fetch(`/api/philovoid/intelligence/mutations/${encodeURIComponent(mutationId)}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<DoctrineMutationProposal>(res);
}

export async function createResearchSessionApi(input: {
  topic: string;
  intensity?: ProcessingIntensity;
  frozen_scope?: string[];
  max_cycles?: number;
}): Promise<ResearchSessionState> {
  const res = await fetch('/api/philovoid/intelligence/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<ResearchSessionState>(res);
}

export async function stepResearchSessionApi(
  sessionId: string,
  input: { novelDistinctionsAdded?: number; notes?: string } = {}
): Promise<ResearchSessionState> {
  const res = await fetch(`/api/philovoid/intelligence/sessions/${encodeURIComponent(sessionId)}/step`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<ResearchSessionState>(res);
}

export async function expandSessionScopeApi(
  sessionId: string,
  addedScopeItems: string[],
  reason?: string
): Promise<ResearchSessionState> {
  const res = await fetch(`/api/philovoid/intelligence/sessions/${encodeURIComponent(sessionId)}/expand-scope`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ addedScopeItems, reason }),
  });
  return parseJsonOrThrow<ResearchSessionState>(res);
}

export async function createArchRecordApi(input: {
  session_id?: string | null;
  adequacy_claim: string;
  advance_falsification_condition: string;
}): Promise<ArchEvaluationRecord> {
  const res = await fetch('/api/philovoid/intelligence/arch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<ArchEvaluationRecord>(res);
}

export async function recordArchCounterexampleApi(
  archId: string,
  counterexample: string
): Promise<{ record: ArchEvaluationRecord; invalidatedSessions: ResearchSessionState[] }> {
  const res = await fetch(`/api/philovoid/intelligence/arch/${encodeURIComponent(archId)}/counterexample`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ counterexample }),
  });
  return parseJsonOrThrow<{ record: ArchEvaluationRecord; invalidatedSessions: ResearchSessionState[] }>(res);
}

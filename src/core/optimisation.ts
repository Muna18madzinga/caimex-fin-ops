import { getUsage, assignmentOn, type UsageRecord } from './data/generator';
import {
  WORKLOADS, EVAL_SUITES, OBSERVED_P50_LATENCY_MS, TRIAGE_ESCALATION, SMALL_DIFF_SHARE,
  getWorkload, type DepartmentId, type Workload,
} from './data/catalog';
import { getModel, priceTokens, BATCH_DISCOUNT, type ProviderId } from './data/rateCard';
import { sumTotals, lastNDays, DATA_END, cacheRate } from './analytics';
import { addDays, fullDayLabel } from './time';

export const DAYS_PER_MONTH = 30.4;
export const RUN_RATE_DAYS = 14;

/* ---------- Policies: the concrete change an optimisation makes ---------- */

export type RoutingPolicy =
  | { type: 'route'; workloadId: string; primary: string; fallback?: string; escalationShare?: number; cacheShare: number; dropReasoning: boolean }
  | { type: 'cache'; workloadId: string; cacheShare: number }
  | { type: 'batch'; workloadIds: string[] }
  | { type: 'split'; workloadId: string; model: string; tokenShare: number };

function totalInput(r: UsageRecord) {
  return r.inputTokens + r.cachedInputTokens;
}

/** Re-price one usage record as if the policy had been in force. Uses the record's real token counts. */
export function repriceRecord(r: UsageRecord, p: RoutingPolicy): number {
  switch (p.type) {
    case 'route': {
      if (r.workloadId !== p.workloadId) return r.cost;
      const all = totalInput(r);
      const cached = Math.round(all * p.cacheShare);
      const tokens = {
        inputTokens: all - cached,
        cachedInputTokens: cached,
        outputTokens: r.outputTokens,
        reasoningTokens: p.dropReasoning ? 0 : r.reasoningTokens,
      };
      let cost = priceTokens(p.primary, tokens).total;
      if (p.fallback && p.escalationShare) cost += p.escalationShare * priceTokens(p.fallback, tokens).total;
      return cost;
    }
    case 'cache': {
      if (r.workloadId !== p.workloadId) return r.cost;
      const all = totalInput(r);
      const cached = Math.round(all * p.cacheShare);
      return priceTokens(r.model, { inputTokens: all - cached, cachedInputTokens: cached, outputTokens: r.outputTokens, reasoningTokens: r.reasoningTokens }).total;
    }
    case 'batch':
      return p.workloadIds.includes(r.workloadId) ? r.cost * (1 - BATCH_DISCOUNT) : r.cost;
    case 'split': {
      if (r.workloadId !== p.workloadId) return r.cost;
      const s = p.tokenShare;
      const moved = priceTokens(p.model, {
        inputTokens: Math.round(r.inputTokens * s),
        cachedInputTokens: Math.round(r.cachedInputTokens * s),
        outputTokens: Math.round(r.outputTokens * s),
        reasoningTokens: Math.round(r.reasoningTokens * s),
      }).total;
      return r.cost * (1 - s) + moved;
    }
  }
}

export function policyWorkloads(p: RoutingPolicy): string[] {
  return p.type === 'batch' ? p.workloadIds : [p.workloadId];
}

export interface RunRate {
  current: number;
  projected: number;
  savings: number;
  windowFrom: string;
  windowTo: string;
}

/** Monthly run-rate (trailing 14 days x 30.4) before and after a policy. */
export function runRateForPolicy(p: RoutingPolicy, records: UsageRecord[] = getUsage()): RunRate {
  const w = lastNDays(RUN_RATE_DAYS);
  const ids = policyWorkloads(p);
  let current = 0;
  let projected = 0;
  for (const r of records) {
    if (r.date < w.from || r.date > w.to || !ids.includes(r.workloadId)) continue;
    current += r.cost;
    projected += repriceRecord(r, p);
  }
  const k = DAYS_PER_MONTH / RUN_RATE_DAYS;
  return { current: current * k, projected: projected * k, savings: (current - projected) * k, windowFrom: w.from, windowTo: w.to };
}

export function workloadRunRate(workloadId: string, records: UsageRecord[] = getUsage()): number {
  const w = lastNDays(RUN_RATE_DAYS);
  let c = 0;
  for (const r of records) if (r.workloadId === workloadId && r.date >= w.from && r.date <= w.to) c += r.cost;
  return (c * DAYS_PER_MONTH) / RUN_RATE_DAYS;
}

/* ---------- Alternatives ---------- */

export interface Alternative {
  model: string;
  name: string;
  provider: ProviderId;
  costPer1kRequests: number;
  monthlyCost: number;
  score: number | null;
  meetsQuality: boolean;
  latencyMs: number;
  meetsLatency: boolean;
  verdict: 'current' | 'recommended' | 'viable' | 'rejected';
  reason: string;
}

function windowRecords(workloadId: string, records = getUsage()) {
  const w = lastNDays(RUN_RATE_DAYS);
  return records.filter((r) => r.workloadId === workloadId && r.date >= w.from && r.date <= w.to);
}

/** Rank candidate models for a workload using its real token profile, eval scores and latency SLA. */
export function rankAlternatives(workloadId: string, records = getUsage()): Alternative[] {
  const wl = getWorkload(workloadId);
  const suite = EVAL_SUITES.find((s) => s.workloadId === workloadId);
  if (!suite) return [];
  const rows = windowRecords(workloadId, records);
  const t = sumTotals(rows);
  const current = assignmentOn(wl, DATA_END).model;
  const prior = wl.timeline.length > 1 ? wl.timeline[wl.timeline.length - 2] : undefined;
  const monthlyRequests = (t.requests / RUN_RATE_DAYS) * DAYS_PER_MONTH;

  const alts: Alternative[] = suite.results.map((res) => {
    const m = getModel(res.model);
    const isCurrent = res.model === current;
    // Non-current candidates run without extended reasoning; restore the prior cache share if one existed.
    const share = isCurrent ? cacheRate(t) : prior?.cacheShare ?? cacheRate(t);
    const all = t.inputTokens + t.cachedInputTokens;
    const cached = Math.round(all * share);
    const cost = priceTokens(res.model, {
      inputTokens: all - cached,
      cachedInputTokens: cached,
      outputTokens: t.outputTokens,
      reasoningTokens: isCurrent ? t.reasoningTokens : 0,
    }).total;
    const latency = OBSERVED_P50_LATENCY_MS[res.model] ?? 0;
    const meetsQuality = res.score >= suite.threshold;
    const meetsLatency = latency <= wl.latencySlaMs;
    return {
      model: res.model,
      name: m.name,
      provider: m.provider,
      costPer1kRequests: (cost / t.requests) * 1000,
      monthlyCost: (cost / t.requests) * monthlyRequests,
      score: res.score,
      meetsQuality,
      latencyMs: latency,
      meetsLatency,
      verdict: isCurrent ? 'current' : meetsQuality && meetsLatency ? 'viable' : 'rejected',
      reason: isCurrent
        ? 'In production today'
        : !meetsQuality
          ? `Below ${(suite.threshold * 100).toFixed(0)}% floor`
          : !meetsLatency
            ? `Misses ${wl.latencySlaMs / 1000}s SLA`
            : 'Meets floor and SLA',
    };
  });
  const cheapestViable = alts.filter((a) => a.verdict === 'viable').sort((a, b) => a.monthlyCost - b.monthlyCost)[0];
  if (cheapestViable) {
    cheapestViable.verdict = 'recommended';
    cheapestViable.reason = 'Cheapest viable';
  }
  return alts.sort((a, b) => a.monthlyCost - b.monthlyCost);
}

/* ---------- Opportunities ---------- */

export type OpportunityKind = 'tiered-routing' | 'cache-regression' | 'batch' | 'split-routing';
export type Risk = 'low' | 'medium' | 'high';

export interface Opportunity {
  id: string;
  kind: OpportunityKind;
  title: string;
  workloadIds: string[];
  department: DepartmentId | 'multiple';
  detectedOn: string;
  detectedBy: string;
  summary: string;
  evidence: string[];
  runRate: RunRate;
  qualityImpact: string;
  qualityDelta: number | null;
  risk: Risk;
  riskNotes: string[];
  action: string;
  policy: RoutingPolicy;
  alternatives?: Alternative[];
}

function changeDate(w: Workload): string | undefined {
  return w.timeline.length > 1 ? w.timeline[w.timeline.length - 1].from : undefined;
}

function perRequest(records: UsageRecord[]) {
  const t = sumTotals(records);
  return {
    cost: t.requests ? t.cost / t.requests : 0,
    input: t.requests ? (t.inputTokens + t.cachedInputTokens) / t.requests : 0,
    reasoning: t.requests ? t.reasoningTokens / t.requests : 0,
    cache: cacheRate(t),
    requests: t.requests,
  };
}

/** Compare a workload's usage profile in the 30 days before and the days since its last configuration change. */
export function changeImpact(workloadId: string, records = getUsage()) {
  const w = getWorkload(workloadId);
  const change = changeDate(w);
  if (!change) return null;
  const before = records.filter((r) => r.workloadId === workloadId && r.date < change && r.date >= addDays(change, -30));
  const after = records.filter((r) => r.workloadId === workloadId && r.date >= change && r.date <= DATA_END);
  const prev = w.timeline[w.timeline.length - 2];
  const next = w.timeline[w.timeline.length - 1];
  return { change, prevModel: prev.model, nextModel: next.model, note: next.changeNote, before: perRequest(before), after: perRequest(after), afterRecords: after };
}

let memo: Opportunity[] | null = null;

/** Run the Optimisation Agent's detection rules over the dataset. */
export function detectOpportunities(): Opportunity[] {
  if (memo) return memo;
  const out: Opportunity[] = [];

  // Rule 1: low-complexity workload running on a frontier model.
  for (const w of WORKLOADS) {
    const current = getModel(assignmentOn(w, DATA_END).model);
    if (w.complexity !== 'low' || current.tier !== 'frontier') continue;
    const impact = changeImpact(w.id);
    const policy: RoutingPolicy = {
      type: 'route', workloadId: w.id, primary: TRIAGE_ESCALATION.primary, fallback: TRIAGE_ESCALATION.fallback,
      escalationShare: TRIAGE_ESCALATION.escalationShare, cacheShare: impact ? 0.5 : 0, dropReasoning: true,
    };
    const suite = EVAL_SUITES.find((s) => s.workloadId === w.id)!;
    const currentScore = suite.results.find((r) => r.model === current.id)?.score ?? null;
    const rr = runRateForPolicy(policy);
    out.push({
      id: 'OPT-0012',
      kind: 'tiered-routing',
      title: `Route ${w.agentName} to Claude Haiku 5.5 with escalation`,
      workloadIds: [w.id],
      department: w.department,
      detectedOn: impact ? addDays(impact.change, 1) : DATA_END,
      detectedBy: 'Optimisation Agent',
      summary: `${w.useCase} is a low-complexity task running on ${current.name}, a frontier reasoning model. A tiered policy keeps accuracy above the ${(suite.threshold * 100).toFixed(0)}% floor at a fraction of the cost.`,
      evidence: [
        impact ? `Cost per ticket rose from $${impact.before.cost.toFixed(5)} to $${impact.after.cost.toFixed(4)} after the ${fullDayLabel(impact.change)} release.` : '',
        impact ? `${Math.round(impact.after.reasoning)} reasoning tokens per ticket for a 14-way classification.` : '',
        impact ? `Prompt cache hit rate fell from ${(impact.before.cache * 100).toFixed(0)}% to ${(impact.after.cache * 100).toFixed(0)}%.` : '',
        `${suite.name}: Haiku 5.5 scores ${((suite.results.find((r) => r.model === TRIAGE_ESCALATION.primary)?.score ?? 0) * 100).toFixed(1)}%, tiered routing ${(TRIAGE_ESCALATION.blendedAccuracy * 100).toFixed(1)}%, current model ${currentScore ? (currentScore * 100).toFixed(1) : 'n/a'}% (n=${suite.sampleSize}).`,
      ].filter(Boolean),
      runRate: rr,
      qualityImpact: `Routing accuracy ${(TRIAGE_ESCALATION.blendedAccuracy * 100).toFixed(1)}% vs ${currentScore ? (currentScore * 100).toFixed(1) : 'n/a'}% today; ${Math.round(TRIAGE_ESCALATION.escalationShare * 100)}% of tickets escalate to Sonnet 5.5 when confidence is below ${TRIAGE_ESCALATION.confidenceThreshold}.`,
      qualityDelta: currentScore ? (TRIAGE_ESCALATION.blendedAccuracy - currentScore) * 100 : null,
      risk: 'low',
      riskNotes: ['Reverts to the model that ran this workload for 11 months', 'Escalation path covers low-confidence tickets', 'Rollback is a single policy toggle'],
      action: 'Set routing policy: Claude Haiku 5.5 primary, Claude Sonnet 5.5 fallback below 0.85 confidence, prompt caching on, extended reasoning off.',
      policy,
      alternatives: rankAlternatives(w.id),
    });
  }

  // Rule 2: prompt-cache regression after a template change.
  for (const w of WORKLOADS) {
    const impact = changeImpact(w.id);
    if (!impact || impact.prevModel !== impact.nextModel) continue;
    if (impact.before.cache - impact.after.cache < 0.25) continue;
    const policy: RoutingPolicy = { type: 'cache', workloadId: w.id, cacheShare: impact.before.cache };
    const rr = runRateForPolicy(policy);
    out.push({
      id: 'OPT-0013',
      kind: 'cache-regression',
      title: `Restore prompt caching for ${w.agentName}`,
      workloadIds: [w.id],
      department: w.department,
      detectedOn: addDays(impact.change, 1),
      detectedBy: 'Cost Insight Agent',
      summary: `Prompt template v3 grew input by ${Math.round(((impact.after.input - impact.before.input) / impact.before.input) * 100)}% and dropped the cache hit rate to ${(impact.after.cache * 100).toFixed(0)}%. Moving the timestamp below the static clause library restores caching without changing the model or output.`,
      evidence: [
        `Input tokens per call: ${Math.round(impact.before.input).toLocaleString('en-US')} before, ${Math.round(impact.after.input).toLocaleString('en-US')} after ${fullDayLabel(impact.change)}.`,
        `Cache hit rate: ${(impact.before.cache * 100).toFixed(0)}% before, ${(impact.after.cache * 100).toFixed(0)}% after.`,
        `Cost per call: $${impact.before.cost.toFixed(3)} before, $${impact.after.cost.toFixed(3)} after.`,
      ],
      runRate: rr,
      qualityImpact: 'No change to model, prompt content or output. Only the order of prompt sections changes.',
      qualityDelta: 0,
      risk: 'low',
      riskNotes: ['Same model and same prompt content', 'Verify cache hits on the first 100 calls before closing'],
      action: `Move the dynamic timestamp after the static clause library and enable prompt caching on the system block (target hit rate ${(impact.before.cache * 100).toFixed(0)}%).`,
      policy,
    });
  }

  // Rule 3: latency-tolerant workloads not using batch APIs.
  const batchIds = WORKLOADS.filter((w) => w.batchEligible).map((w) => w.id);
  if (batchIds.length) {
    const policy: RoutingPolicy = { type: 'batch', workloadIds: batchIds };
    const rr = runRateForPolicy(policy);
    out.push({
      id: 'OPT-0011',
      kind: 'batch',
      title: `Move ${batchIds.length} overnight agents to batch APIs`,
      workloadIds: batchIds,
      department: 'multiple',
      detectedOn: '2026-11-01',
      detectedBy: 'Optimisation Agent',
      summary: `${batchIds.length} agents have SLAs of an hour or more but call synchronous endpoints. All three providers document a 50% discount for batch processing.`,
      evidence: batchIds.map((id) => {
        const w = getWorkload(id);
        return `${w.agentName}: SLA ${w.latencySlaMs >= 3600000 ? `${w.latencySlaMs / 3600000}h` : `${w.latencySlaMs / 1000}s`}, run-rate $${Math.round(workloadRunRate(id)).toLocaleString('en-US')}/month`;
      }),
      runRate: rr,
      qualityImpact: 'Same models and prompts. Results arrive within the provider batch window instead of seconds.',
      qualityDelta: 0,
      risk: 'medium',
      riskNotes: ['Batch jobs can take up to 24 hours to complete', 'Month-end close narratives need a same-day cut-off check', 'Needs job orchestration in each agent'],
      action: 'Switch the five agents to provider batch endpoints with a nightly submission window.',
      policy,
    });
  }

  // Rule 4: frontier model on a mixed-complexity workload where part of the traffic is simple.
  {
    const w = getWorkload('agt-code-review');
    const suite = EVAL_SUITES.find((s) => s.workloadId === w.id)!;
    const tokenShare = 0.35;
    const policy: RoutingPolicy = { type: 'split', workloadId: w.id, model: 'claude-sonnet-5-5', tokenShare };
    const rr = runRateForPolicy(policy);
    const opus = suite.results.find((r) => r.model === 'claude-opus-5-5')!.score;
    const sonnet = suite.results.find((r) => r.model === 'claude-sonnet-5-5')!.score;
    out.push({
      id: 'OPT-0010',
      kind: 'split-routing',
      title: 'Review small pull requests with Claude Sonnet 5.5',
      workloadIds: [w.id],
      department: w.department,
      detectedOn: '2026-11-01',
      detectedBy: 'Optimisation Agent',
      summary: `${Math.round(SMALL_DIFF_SHARE * 100)}% of pull requests change fewer than 200 lines. On that slice Sonnet 5.5 finds ${(sonnet * 100).toFixed(1)}% of defects against ${(opus * 100).toFixed(1)}% for Opus 5.5.`,
      evidence: [
        `${suite.name}: n=${suite.sampleSize}, quality floor ${(suite.threshold * 100).toFixed(0)}%.`,
        `Small diffs account for about ${Math.round(tokenShare * 100)}% of review tokens.`,
        'Large and security-labelled pull requests stay on Opus 5.5.',
      ],
      runRate: rr,
      qualityImpact: `Defect recall on small diffs ${(sonnet * 100).toFixed(1)}% vs ${(opus * 100).toFixed(1)}% (−${((opus - sonnet) * 100).toFixed(1)} pts), above the ${(suite.threshold * 100).toFixed(0)}% floor.`,
      qualityDelta: (sonnet - opus) * 100,
      risk: 'medium',
      riskNotes: ['Small quality reduction on small diffs', 'Security-labelled pull requests are excluded', 'Monitor escaped defects for 30 days'],
      action: 'Add a diff-size rule: pull requests under 200 changed lines without a security label go to Claude Sonnet 5.5.',
      policy,
    });
  }

  memo = out.sort((a, b) => b.runRate.savings - a.runRate.savings);
  return memo;
}

/* ---------- Completed optimisations (measured from the dataset) ---------- */

export interface CompletedOptimisation {
  id: string;
  title: string;
  workloadId: string;
  executedOn: string;
  fromModel: string;
  toModel: string;
  costPerTaskBefore: number;
  costPerTaskAfter: number;
  realisedSavings: number;
  monthlySavingsRunRate: number;
}

/** Savings realised since each historical model change, measured as (old unit cost − new unit cost) × tasks since. */
export function completedOptimisations(records = getUsage()): CompletedOptimisation[] {
  const items: { id: string; workloadId: string; title: string }[] = [
    { id: 'OPT-0004', workloadId: 'agt-invoice', title: 'Invoice Extraction moved to Gemini 3.1 Flash-Lite' },
    { id: 'OPT-0007', workloadId: 'agt-lead-enrichment', title: 'Lead Enrichment moved to GPT-6 Luna' },
  ];
  return items.map((it) => {
    const impact = changeImpact(it.workloadId, records)!;
    const before = records.filter((r) => r.workloadId === it.workloadId && r.date < impact.change && r.date >= addDays(impact.change, -30));
    const after = impact.afterRecords;
    const tb = sumTotals(before);
    const ta = sumTotals(after);
    const cptBefore = tb.cost / tb.tasks;
    const cptAfter = ta.cost / ta.tasks;
    const realised = (cptBefore - cptAfter) * ta.tasks;
    const rr = workloadRunRate(it.workloadId, records);
    return {
      id: it.id,
      title: it.title,
      workloadId: it.workloadId,
      executedOn: impact.change,
      fromModel: impact.prevModel,
      toModel: impact.nextModel,
      costPerTaskBefore: cptBefore,
      costPerTaskAfter: cptAfter,
      realisedSavings: realised,
      monthlySavingsRunRate: rr * (cptBefore / cptAfter - 1),
    };
  });
}

/* ---------- Simulated replay used to verify an executed policy ---------- */

export interface ReplayResult {
  from: string;
  to: string;
  days: number;
  requests: number;
  actualCost: number;
  replayedCost: number;
  savings: number;
  savingsPct: number;
}

export function replayPolicy(p: RoutingPolicy, from: string, to: string = DATA_END, records = getUsage()): ReplayResult {
  const ids = policyWorkloads(p);
  let actual = 0;
  let replayed = 0;
  let requests = 0;
  for (const r of records) {
    if (r.date < from || r.date > to || !ids.includes(r.workloadId)) continue;
    actual += r.cost;
    replayed += repriceRecord(r, p);
    requests += r.requests;
  }
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  return { from, to, days, requests, actualCost: actual, replayedCost: replayed, savings: actual - replayed, savingsPct: actual ? (actual - replayed) / actual : 0 };
}

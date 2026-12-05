import { WORKLOADS, ORG, OBSERVED_P50_LATENCY_MS, type DepartmentId, type Workload, type ModelAssignment } from './catalog';
import { getModel, priceTokens, type ProviderId } from './rateCard';
import { addDays, isWeekend, monthDiff, monthOf, daysInMonth } from '../time';

/**
 * One row per agent per day: the daily roll-up of every API request that agent
 * made. This is the single source of truth for every figure in the application.
 */
export interface UsageRecord {
  id: string;
  date: string;
  month: string;
  workloadId: string;
  department: DepartmentId;
  project: string;
  provider: ProviderId;
  model: string;
  requests: number;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  costInput: number;
  costCached: number;
  costOutput: number;
  costReasoning: number;
  cost: number;
  tasks: number;
  errors: number;
  p50LatencyMs: number;
}

/** Deterministic PRNG so the demo dataset is identical on every load. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function assignmentOn(w: Workload, date: string): ModelAssignment {
  let current = w.timeline[0];
  for (const a of w.timeline) if (a.from <= date) current = a;
  return current;
}

const ANCHOR_MONTH = '2026-10';

function launchFactor(w: Workload, month: string): number {
  if (!w.launchMonth) return 1;
  const d = monthDiff(w.launchMonth, month);
  if (d < 0) return 0;
  if (d === 0) return 0.35;
  if (d === 1) return 0.7;
  return 1;
}

function isMonthEndWindow(date: string): boolean {
  // last three weekdays of the month
  const month = monthOf(date);
  const last = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  let count = 0;
  let d = last;
  while (count < 3) {
    if (!isWeekend(d)) {
      if (d === date) return true;
      count++;
    }
    d = addDays(d, -1);
  }
  return false;
}

export function generateUsage(start = ORG.dataStart, end = ORG.dataEnd, workloads = WORKLOADS): UsageRecord[] {
  const records: UsageRecord[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const month = monthOf(date);
    const weekend = isWeekend(date);
    for (const w of workloads) {
      const lf = launchFactor(w, month);
      if (lf === 0) continue;
      const rng = mulberry32(hashString(`${w.id}|${date}`));
      const growth = Math.pow(1 + w.monthlyGrowth, monthDiff(ANCHOR_MONTH, month));
      const dayFactor = weekend ? w.weekendFactor : 1;
      const spike = w.monthEndSpike && isMonthEndWindow(date) ? w.monthEndSpike : 1;
      const noise = 0.93 + rng() * 0.14;
      const requests = Math.max(1, Math.round(w.weekdayRequests * growth * dayFactor * spike * lf * noise));

      const a = assignmentOn(w, date);
      const tokenNoise = () => 0.96 + rng() * 0.08;
      const totalInput = Math.round(requests * a.inputTokens * tokenNoise());
      const cachedInputTokens = Math.round(totalInput * a.cacheShare);
      const inputTokens = totalInput - cachedInputTokens;
      const outputTokens = Math.round(requests * a.outputTokens * tokenNoise());
      const reasoningTokens = a.reasoningTokens > 0 ? Math.round(requests * a.reasoningTokens * tokenNoise()) : 0;

      const c = priceTokens(a.model, { inputTokens, cachedInputTokens, outputTokens, reasoningTokens });
      const model = getModel(a.model);
      const errors = Math.round(requests * (0.002 + rng() * 0.004));
      const tasks = Math.round((requests - errors) / w.callsPerTask);
      const baseLatency = OBSERVED_P50_LATENCY_MS[a.model] ?? 2000;

      records.push({
        id: `${date}:${w.id}`,
        date,
        month,
        workloadId: w.id,
        department: w.department,
        project: w.project,
        provider: model.provider,
        model: a.model,
        requests,
        inputTokens,
        cachedInputTokens,
        outputTokens,
        reasoningTokens,
        costInput: c.input,
        costCached: c.cachedInput,
        costOutput: c.output,
        costReasoning: c.reasoning,
        cost: c.total,
        tasks,
        errors,
        p50LatencyMs: Math.round(baseLatency * (0.92 + rng() * 0.16)),
      });
    }
  }
  return records;
}

let cache: UsageRecord[] | null = null;

/** Install the database snapshot before mounting the dashboard. */
export function setUsageSnapshot(records: UsageRecord[]) {
  cache = records;
}

/** Usage loaded from the service, or generated when running the offline demo. */
export function getUsage(): UsageRecord[] {
  if (!cache) cache = generateUsage();
  return cache;
}

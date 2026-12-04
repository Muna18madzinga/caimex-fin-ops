import { getUsage, type UsageRecord } from './data/generator';
import { DEPARTMENTS, WORKLOADS, ORG, type DepartmentId } from './data/catalog';
import { MODELS, PROVIDERS, type ProviderId } from './data/rateCard';
import { addMonths, daysBetween, monthOf, monthRange, addDays, monthLabel, daysInMonth } from './time';

export interface UsageFilter {
  from: string;
  to: string;
  providers?: ProviderId[];
  models?: string[];
  workloads?: string[];
  departments?: DepartmentId[];
}

export interface Totals {
  cost: number;
  costInput: number;
  costCached: number;
  costOutput: number;
  costReasoning: number;
  requests: number;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  tasks: number;
  errors: number;
}

export const emptyTotals = (): Totals => ({
  cost: 0, costInput: 0, costCached: 0, costOutput: 0, costReasoning: 0,
  requests: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, reasoningTokens: 0, tasks: 0, errors: 0,
});

export function addInto(t: Totals, r: UsageRecord | Totals): Totals {
  t.cost += r.cost;
  t.costInput += r.costInput;
  t.costCached += r.costCached;
  t.costOutput += r.costOutput;
  t.costReasoning += r.costReasoning;
  t.requests += r.requests;
  t.inputTokens += r.inputTokens;
  t.cachedInputTokens += r.cachedInputTokens;
  t.outputTokens += r.outputTokens;
  t.reasoningTokens += r.reasoningTokens;
  t.tasks += r.tasks;
  t.errors += r.errors;
  return t;
}

export function sumTotals(records: UsageRecord[]): Totals {
  const t = emptyTotals();
  for (const r of records) addInto(t, r);
  return t;
}

export function filterUsage(f: UsageFilter, records: UsageRecord[] = getUsage()): UsageRecord[] {
  return records.filter(
    (r) =>
      r.date >= f.from &&
      r.date <= f.to &&
      (!f.providers?.length || f.providers.includes(r.provider)) &&
      (!f.models?.length || f.models.includes(r.model)) &&
      (!f.workloads?.length || f.workloads.includes(r.workloadId)) &&
      (!f.departments?.length || f.departments.includes(r.department)),
  );
}

export type Dimension = 'provider' | 'model' | 'department' | 'project' | 'workloadId';

export interface Group extends Totals {
  key: string;
  label: string;
  share: number;
}

export function labelFor(dim: Dimension, key: string): string {
  switch (dim) {
    case 'provider':
      return PROVIDERS.find((p) => p.id === key)?.name ?? key;
    case 'model':
      return MODELS.find((m) => m.id === key)?.name ?? key;
    case 'department':
      return DEPARTMENTS.find((d) => d.id === key)?.name ?? key;
    case 'workloadId':
      return WORKLOADS.find((w) => w.id === key)?.agentName ?? key;
    default:
      return key;
  }
}

export function groupBy(records: UsageRecord[], dim: Dimension): Group[] {
  const map = new Map<string, Totals>();
  let total = 0;
  for (const r of records) {
    const k = r[dim] as string;
    let t = map.get(k);
    if (!t) map.set(k, (t = emptyTotals()));
    addInto(t, r);
    total += r.cost;
  }
  return [...map.entries()]
    .map(([key, t]) => ({ key, label: labelFor(dim, key), ...t, share: total ? t.cost / total : 0 }))
    .sort((a, b) => b.cost - a.cost);
}

export interface SeriesPoint extends Totals {
  key: string; // month or date
}

export function seriesBy(records: UsageRecord[], unit: 'month' | 'date'): SeriesPoint[] {
  const map = new Map<string, Totals>();
  for (const r of records) {
    const k = r[unit];
    let t = map.get(k);
    if (!t) map.set(k, (t = emptyTotals()));
    addInto(t, r);
  }
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, t]) => ({ key, ...t }));
}

/** Pivot: one row per period with a cost column per group key. */
export function pivotCost(records: UsageRecord[], unit: 'month' | 'date', dim: Dimension): Record<string, number | string>[] {
  const rows = new Map<string, Record<string, number | string>>();
  for (const r of records) {
    const k = r[unit];
    let row = rows.get(k);
    if (!row) rows.set(k, (row = { key: k }));
    const g = r[dim] as string;
    row[g] = ((row[g] as number) ?? 0) + r.cost;
  }
  return [...rows.values()].sort((a, b) => ((a.key as string) < (b.key as string) ? -1 : 1));
}

export const costPerTask = (t: Totals) => (t.tasks ? t.cost / t.tasks : 0);
export const cacheRate = (t: Totals) => {
  const all = t.inputTokens + t.cachedInputTokens;
  return all ? t.cachedInputTokens / all : 0;
};
export const totalTokens = (t: Totals) => t.inputTokens + t.cachedInputTokens + t.outputTokens + t.reasoningTokens;

/* ---------- Periods ---------- */

export type PeriodId = 'this-month' | 'last-3-months' | 'ytd' | 'last-12-months';

export interface Period {
  id: PeriodId;
  label: string;
  from: string;
  to: string;
  compare?: { from: string; to: string; label: string };
}

export const DATA_END = ORG.dataEnd;
export const CURRENT_MONTH = monthOf(DATA_END);

export function getPeriod(id: PeriodId): Period {
  switch (id) {
    case 'this-month': {
      const prev = addMonths(CURRENT_MONTH, -1);
      return {
        id,
        label: monthLabel(CURRENT_MONTH, true),
        from: `${CURRENT_MONTH}-01`,
        to: DATA_END,
        compare: { from: `${prev}-01`, to: `${prev}-${daysInMonth(prev)}`, label: monthLabel(prev, true) },
      };
    }
    case 'last-3-months': {
      const start = addMonths(CURRENT_MONTH, -2);
      const pStart = addMonths(CURRENT_MONTH, -5);
      const pEnd = addMonths(CURRENT_MONTH, -3);
      return {
        id,
        label: `${monthLabel(start)} to ${monthLabel(CURRENT_MONTH)}`,
        from: `${start}-01`,
        to: DATA_END,
        compare: { from: `${pStart}-01`, to: `${pEnd}-${daysInMonth(pEnd)}`, label: 'prior 3 months' },
      };
    }
    case 'ytd':
      return { id, label: `Year to date ${CURRENT_MONTH.slice(0, 4)}`, from: `${CURRENT_MONTH.slice(0, 4)}-01-01`, to: DATA_END };
    case 'last-12-months':
      return { id, label: 'Last 12 months', from: ORG.dataStart, to: DATA_END };
  }
}

export const PERIOD_OPTIONS: { id: PeriodId; label: string }[] = [
  { id: 'this-month', label: 'This month' },
  { id: 'last-3-months', label: '3 months' },
  { id: 'ytd', label: 'Year to date' },
  { id: 'last-12-months', label: '12 months' },
];

export function monthsInRange(from: string, to: string): string[] {
  return monthRange(monthOf(from), monthOf(to));
}

export function pctChange(curr: number, prev: number): number | null {
  if (!prev) return null;
  return (curr - prev) / prev;
}

export function lastNDays(n: number, end = DATA_END) {
  return { from: addDays(end, -(n - 1)), to: end, days: n };
}

export function spanDays(from: string, to: string) {
  return daysBetween(from, to) + 1;
}

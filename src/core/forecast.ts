import { getUsage } from './data/generator';
import { WORKLOADS, DEPARTMENTS, type DepartmentId } from './data/catalog';
import { getBudget, getOrgBudget, type BudgetOverrides } from './data/budgets';
import { DATA_END, CURRENT_MONTH, seriesBy, filterUsage } from './analytics';
import { detectOpportunities, repriceRecord, RUN_RATE_DAYS } from './optimisation';
import { addMonths, daysInMonth, monthRange, addDays } from './time';
import { ORG } from './data/catalog';

export interface ForecastOptions {
  /** Opportunity ids whose policies are assumed to be in force from the first forecast month. */
  applied: string[];
  /** Extra compound monthly change in volume on top of the observed trend (e.g. 0.1 = +10%/month). */
  adoption: number;
  horizon?: number;
  budgetOverrides?: BudgetOverrides;
}

export interface MonthPoint {
  month: string;
  actual: number | null;
  forecast: number | null;
  low: number | null;
  high: number | null;
  budget: number;
}

export interface WorkloadForecast {
  workloadId: string;
  department: DepartmentId;
  dailyRunRate: number;
  monthlyGrowth: number;
  policyFactor: number;
  months: Record<string, number>;
}

/** Log-linear trend of monthly request volume over the last six complete months, after any launch ramp. */
export function estimateGrowth(workloadId: string): number {
  const months = monthRange(addMonths(CURRENT_MONTH, -5), CURRENT_MONTH);
  const w = WORKLOADS.find((x) => x.id === workloadId)!;
  const rows = seriesBy(filterUsage({ from: `${months[0]}-01`, to: DATA_END, workloads: [workloadId] }), 'month')
    .filter((p) => !w.launchMonth || p.key >= addMonths(w.launchMonth, 2))
    .map((p) => ({ month: p.key, perDay: p.requests / daysInMonth(p.key) }));
  if (rows.length < 3) return 0;
  const xs = rows.map((_, i) => i);
  const ys = rows.map((r) => Math.log(r.perDay));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i] - my);
    den += (x - mx) ** 2;
  });
  const g = Math.exp(num / den) - 1;
  return Math.max(-0.05, Math.min(0.12, g));
}

export function forecastWorkloads(opts: ForecastOptions): WorkloadForecast[] {
  const horizon = opts.horizon ?? 4;
  const months = monthRange(addMonths(CURRENT_MONTH, 1), addMonths(CURRENT_MONTH, horizon));
  const from = addDays(DATA_END, -(RUN_RATE_DAYS - 1));
  const recent = filterUsage({ from, to: DATA_END });
  const policies = detectOpportunities().filter((o) => opts.applied.includes(o.id)).map((o) => o.policy);

  return WORKLOADS.map((w) => {
    const rows = recent.filter((r) => r.workloadId === w.id);
    const cost = rows.reduce((s, r) => s + r.cost, 0);
    let repriced = 0;
    for (const r of rows) {
      let c = r.cost;
      for (const p of policies) {
        const factor = r.cost ? repriceRecord(r, p) / r.cost : 1;
        c *= factor;
      }
      repriced += c;
    }
    const policyFactor = cost ? repriced / cost : 1;
    const g = estimateGrowth(w.id);
    const daily = cost / RUN_RATE_DAYS;
    const out: Record<string, number> = {};
    months.forEach((m, i) => {
      const k = i + 0.5;
      out[m] = daily * daysInMonth(m) * Math.pow(1 + g, k) * Math.pow(1 + opts.adoption, i + 1) * policyFactor;
    });
    return { workloadId: w.id, department: w.department, dailyRunRate: daily, monthlyGrowth: g, policyFactor, months: out };
  });
}

/** Actuals for the data window followed by the forecast horizon, with budget for every month. */
export function forecastSeries(opts: ForecastOptions): MonthPoint[] {
  const horizon = opts.horizon ?? 4;
  const actuals = seriesBy(getUsage(), 'month');
  const wf = forecastWorkloads(opts);
  const points: MonthPoint[] = actuals.map((a) => ({
    month: a.key, actual: a.cost, forecast: null, low: null, high: null, budget: getOrgBudget(a.key, opts.budgetOverrides),
  }));
  // Join the forecast line to the last actual so the chart is continuous.
  const last = points[points.length - 1];
  last.forecast = last.actual;
  last.low = last.actual;
  last.high = last.actual;
  monthRange(addMonths(CURRENT_MONTH, 1), addMonths(CURRENT_MONTH, horizon)).forEach((m, i) => {
    const f = wf.reduce((s, w) => s + w.months[m], 0);
    const band = 0.05 + 0.025 * (i + 1);
    points.push({ month: m, actual: null, forecast: f, low: f * (1 - band), high: f * (1 + band), budget: getOrgBudget(m, opts.budgetOverrides) });
  });
  return points;
}

export interface DepartmentOutlook {
  department: DepartmentId;
  name: string;
  currentActual: number;
  currentBudget: number;
  nextForecast: number;
  nextBudget: number;
  overrun: number;
  utilisationNext: number;
}

export function departmentOutlook(opts: ForecastOptions): DepartmentOutlook[] {
  const next = addMonths(CURRENT_MONTH, 1);
  const wf = forecastWorkloads(opts);
  const current = filterUsage({ from: `${CURRENT_MONTH}-01`, to: DATA_END });
  return DEPARTMENTS.map((d) => {
    const currentActual = current.filter((r) => r.department === d.id).reduce((s, r) => s + r.cost, 0);
    const nextForecast = wf.filter((w) => w.department === d.id).reduce((s, w) => s + w.months[next], 0);
    const nextBudget = getBudget(d.id, next, opts.budgetOverrides);
    return {
      department: d.id,
      name: d.name,
      currentActual,
      currentBudget: getBudget(d.id, CURRENT_MONTH, opts.budgetOverrides),
      nextForecast,
      nextBudget,
      overrun: nextForecast - nextBudget,
      utilisationNext: nextBudget ? nextForecast / nextBudget : 0,
    };
  }).sort((a, b) => b.nextForecast - a.nextForecast);
}

/** Fiscal-year outlook: actuals to date plus forecast for the remaining months of the year. */
export function fiscalYearOutlook(opts: ForecastOptions) {
  const year = CURRENT_MONTH.slice(0, 4);
  const months = monthRange(`${year}-01`, `${year}-12`);
  const series = forecastSeries(opts);
  let actual = 0;
  let forecast = 0;
  let budget = 0;
  for (const m of months) {
    const p = series.find((x) => x.month === m);
    budget += getOrgBudget(m, opts.budgetOverrides);
    if (!p) continue;
    if (p.actual !== null) actual += p.actual;
    else if (p.forecast !== null) forecast += p.forecast;
  }
  return { fiscalYear: ORG.fiscalYear, actual, forecast, projected: actual + forecast, budget, variance: actual + forecast - budget };
}

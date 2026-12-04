import { getUsage } from './data/generator';
import { getWorkload, getDepartment, type DepartmentId } from './data/catalog';
import { getModel } from './data/rateCard';
import { filterUsage, sumTotals, seriesBy, groupBy, type Group } from './analytics';
import { changeImpact, detectOpportunities, rankAlternatives, type Opportunity, type Alternative } from './optimisation';
import { forecastSeries } from './forecast';
import { addMonths, daysInMonth, addDays, isWeekend } from './time';

export interface DailyPoint {
  date: string;
  cost: number;
  expected: number;
  upper: number;
  anomalous: boolean;
}

export interface Contribution {
  workloadId: string;
  agentName: string;
  department: DepartmentId;
  prev: number;
  curr: number;
  delta: number;
  shareOfDelta: number;
}

export interface ModelChangeFinding {
  workloadId: string;
  agentName: string;
  changeDate: string;
  prevModel: string;
  nextModel: string;
  note?: string;
  costPerRequestBefore: number;
  costPerRequestAfter: number;
  multiplier: number;
  reasoningPerRequestAfter: number;
  cacheBefore: number;
  cacheAfter: number;
  inputBefore: number;
  inputAfter: number;
  deltaInMonth: number;
}

export interface InvestigationReport {
  month: string;
  prevMonth: string;
  total: number;
  prevTotal: number;
  change: number;
  changePct: number;
  daily: DailyPoint[];
  anomalyStart: string | null;
  anomalousDays: number;
  contributions: Contribution[];
  byDepartment: { department: DepartmentId; name: string; delta: number }[];
  byModel: Group[];
  findings: ModelChangeFinding[];
  primaryWorkload: string | null;
  alternatives: Alternative[];
  opportunities: Opportunity[];
  monthlySavings: number;
  nextMonth: string;
  nextMonthForecast: number;
  nextMonthForecastOptimised: number;
}

/** Expected daily spend: mean and standard deviation of the same day type over the previous 28 days. */
function baselineFor(date: string, daily: Map<string, number>) {
  const weekend = isWeekend(date);
  const vals: number[] = [];
  for (let i = 1; i <= 28; i++) {
    const d = addDays(date, -i);
    if (isWeekend(d) === weekend && daily.has(d)) vals.push(daily.get(d)!);
  }
  const mean = vals.reduce((a, b) => a + b, 0) / (vals.length || 1);
  const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length || 1));
  return { mean, sd };
}

export function investigateMonth(month: string, records = getUsage()): InvestigationReport {
  const prevMonth = addMonths(month, -1);
  const from = `${month}-01`;
  const to = `${month}-${daysInMonth(month)}`;
  const pFrom = `${prevMonth}-01`;
  const pTo = `${prevMonth}-${daysInMonth(prevMonth)}`;
  const curr = filterUsage({ from, to }, records);
  const prev = filterUsage({ from: pFrom, to: pTo }, records);
  const total = sumTotals(curr).cost;
  const prevTotal = sumTotals(prev).cost;

  // Daily anomaly scan. Inside the month the baseline uses only earlier data, so a sustained shift stays flagged.
  const allDaily = new Map(seriesBy(records, 'date').map((p) => [p.key, p.cost]));
  const daily: DailyPoint[] = [];
  let anomalyStart: string | null = null;
  let anomalousDays = 0;
  for (let d = addDays(from, -14); d <= to; d = addDays(d, 1)) {
    if (!allDaily.has(d)) continue;
    const b = d < from ? baselineFor(d, allDaily) : baselineForDayType(d, from, allDaily);
    const upper = b.mean + 3 * Math.max(b.sd, b.mean * 0.03);
    const cost = allDaily.get(d)!;
    const anomalous = d >= from && cost > upper;
    if (anomalous) {
      anomalousDays++;
      if (!anomalyStart) anomalyStart = d;
    }
    daily.push({ date: d, cost, expected: b.mean, upper, anomalous });
  }

  const prevBy = new Map(groupBy(prev, 'workloadId').map((g) => [g.key, g.cost]));
  const currBy = new Map(groupBy(curr, 'workloadId').map((g) => [g.key, g.cost]));
  const ids = new Set([...prevBy.keys(), ...currBy.keys()]);
  const change = total - prevTotal;
  const contributions: Contribution[] = [...ids]
    .map((id) => {
      const w = getWorkload(id);
      const p = prevBy.get(id) ?? 0;
      const c = currBy.get(id) ?? 0;
      return { workloadId: id, agentName: w.agentName, department: w.department, prev: p, curr: c, delta: c - p, shareOfDelta: change ? (c - p) / change : 0 };
    })
    .sort((a, b) => b.delta - a.delta);

  const deptDelta = new Map<DepartmentId, number>();
  for (const c of contributions) deptDelta.set(c.department, (deptDelta.get(c.department) ?? 0) + c.delta);
  const byDepartment = [...deptDelta.entries()]
    .map(([department, delta]) => ({ department, name: getDepartment(department).name, delta }))
    .sort((a, b) => b.delta - a.delta);

  const findings: ModelChangeFinding[] = [];
  for (const c of contributions) {
    const impact = changeImpact(c.workloadId, records);
    if (!impact || impact.change < from || impact.change > to) continue;
    findings.push({
      workloadId: c.workloadId,
      agentName: c.agentName,
      changeDate: impact.change,
      prevModel: impact.prevModel,
      nextModel: impact.nextModel,
      note: impact.note,
      costPerRequestBefore: impact.before.cost,
      costPerRequestAfter: impact.after.cost,
      multiplier: impact.before.cost ? impact.after.cost / impact.before.cost : 0,
      reasoningPerRequestAfter: impact.after.reasoning,
      cacheBefore: impact.before.cache,
      cacheAfter: impact.after.cache,
      inputBefore: impact.before.input,
      inputAfter: impact.after.input,
      deltaInMonth: c.delta,
    });
  }
  findings.sort((a, b) => b.deltaInMonth - a.deltaInMonth);
  const primaryWorkload = findings[0]?.workloadId ?? null;
  const findingIds = new Set(findings.map((f) => f.workloadId));
  const opportunities = detectOpportunities().filter((o) => o.workloadIds.some((id) => findingIds.has(id)));
  const monthlySavings = opportunities.reduce((s, o) => s + o.runRate.savings, 0);

  const nextMonth = addMonths(month, 1);
  const base = forecastSeries({ applied: [], adoption: 0, horizon: 1 }).find((p) => p.month === nextMonth);
  const opt = forecastSeries({ applied: opportunities.map((o) => o.id), adoption: 0, horizon: 1 }).find((p) => p.month === nextMonth);

  return {
    month, prevMonth, total, prevTotal, change, changePct: prevTotal ? change / prevTotal : 0,
    daily, anomalyStart, anomalousDays, contributions, byDepartment,
    byModel: groupBy(curr, 'model'),
    findings,
    primaryWorkload,
    alternatives: primaryWorkload ? rankAlternatives(primaryWorkload, records) : [],
    opportunities,
    monthlySavings,
    nextMonth,
    nextMonthForecast: base?.forecast ?? 0,
    nextMonthForecastOptimised: opt?.forecast ?? 0,
  };
}

/** Baseline for days inside the investigated month uses only data before the month started. */
function baselineForDayType(date: string, monthStart: string, ref: Map<string, number>) {
  const weekend = isWeekend(date);
  const vals: number[] = [];
  for (let i = 1; i <= 28; i++) {
    const d = addDays(monthStart, -i);
    if (isWeekend(d) === weekend && ref.has(d)) vals.push(ref.get(d)!);
  }
  const mean = vals.reduce((a, b) => a + b, 0) / (vals.length || 1);
  const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length || 1));
  return { mean, sd };
}

export function modelName(id: string) {
  return getModel(id).name;
}

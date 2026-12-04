import { getUsage } from './data/generator';
import { DEPARTMENTS, WORKLOADS, getWorkload } from './data/catalog';
import { getBudget, getOrgBudget } from './data/budgets';
import { filterUsage, groupBy, seriesBy, sumTotals, DATA_END, CURRENT_MONTH } from './analytics';
import { detectOpportunities, completedOptimisations } from './optimisation';
import { investigateMonth } from './investigation';
import { roiBy } from './roi';
import { addDays, addMonths, daysInMonth, monthLabel, monthRange, toDate, fullDayLabel } from './time';
import { usd, pct } from './format';

export type CaimexAgentId = 'cost-insight' | 'optimisation' | 'forecast' | 'budget-governance' | 'roi-intelligence';

export interface CaimexAgent {
  id: CaimexAgentId;
  name: string;
  purpose: string;
  schedule: string;
  tools: string[];
  canAct: string;
  approval: string;
}

export const CAIMEX_AGENTS: CaimexAgent[] = [
  {
    id: 'cost-insight', name: 'Cost Insight Agent',
    purpose: 'Explains where AI spend comes from and why it changed, down to the agent, model and configuration change.',
    schedule: 'Daily anomaly scan at 06:00, monthly variance report on the 1st',
    tools: ['spend_breakdown', 'period_compare', 'anomaly_scan', 'config_change_log'],
    canAct: 'Read-only', approval: 'Not required',
  },
  {
    id: 'optimisation', name: 'Optimisation Agent',
    purpose: 'Finds cheaper ways to run each workload and tests them against quality floors and latency SLAs before proposing.',
    schedule: 'Daily rule scan, plus on request from an investigation',
    tools: ['rank_alternatives', 'eval_results', 'reprice_usage', 'replay_policy'],
    canAct: 'Proposes routing policies', approval: 'FinOps lead and workload owner',
  },
  {
    id: 'forecast', name: 'Forecast Agent',
    purpose: 'Projects month-end and quarterly spend bottom-up from each agent’s run-rate and volume trend.',
    schedule: 'Weekly on Monday, and after every approved change',
    tools: ['run_rate', 'growth_trend', 'scenario_model'],
    canAct: 'Read-only', approval: 'Not required',
  },
  {
    id: 'budget-governance', name: 'Budget Governance Agent',
    purpose: 'Watches every department budget and enforces the approval policy for consequential changes.',
    schedule: 'Hourly threshold checks at 80% and 100% of monthly budget',
    tools: ['budget_status', 'threshold_alert', 'approval_gate'],
    canAct: 'Raises alerts, blocks unapproved policy changes', approval: 'Owns the approval gate',
  },
  {
    id: 'roi-intelligence', name: 'ROI Intelligence Agent',
    purpose: 'Connects AI spend to completed work and estimated business value, and flags agents whose ROI is falling.',
    schedule: 'Monthly report on the 1st',
    tools: ['task_outcomes', 'value_model', 'roi_trend'],
    canAct: 'Read-only', approval: 'Not required',
  },
];

export type Severity = 'info' | 'warning' | 'critical' | 'success';

export interface AgentActivity {
  id: string;
  agentId: CaimexAgentId;
  at: string; // ISO datetime
  title: string;
  detail: string;
  severity: Severity;
  link?: string;
}

function at(date: string, time: string) {
  return `${date}T${time}:00Z`;
}

let memo: AgentActivity[] | null = null;

/**
 * Activity history for the five CAIMEX agents, computed by running each agent's
 * scheduled logic over the dataset (not hand-written events).
 */
export function agentActivity(): AgentActivity[] {
  if (memo) return memo;
  const out: AgentActivity[] = [];
  const records = getUsage();

  // Cost Insight: anomaly scans for the last three months + monthly variance reports.
  for (const m of monthRange(addMonths(CURRENT_MONTH, -2), CURRENT_MONTH)) {
    const rep = investigateMonth(m);
    if (rep.anomalyStart) {
      const top = rep.contributions[0];
      out.push({
        id: `ci-anom-${m}`, agentId: 'cost-insight', at: at(addDays(rep.anomalyStart, 1), '06:00'), severity: 'critical',
        title: `Spend anomaly from ${rep.anomalyStart.slice(8)} ${monthLabel(m)}`,
        detail: `Daily spend above the expected range on ${rep.anomalousDays} days. Largest mover: ${top.agentName} (+${usd(top.delta)}).`,
        link: '/investigation',
      });
    }
    for (const f of rep.findings) {
      out.push({
        id: `ci-change-${f.workloadId}`, agentId: 'cost-insight', at: at(addDays(f.changeDate, 1), '06:05'), severity: 'warning',
        title: `Configuration change on ${f.agentName}`,
        detail: f.prevModel === f.nextModel
          ? `Input per call ${Math.round(f.inputBefore).toLocaleString('en-US')} → ${Math.round(f.inputAfter).toLocaleString('en-US')} tokens; cache hits ${pct(f.cacheBefore, 0)} → ${pct(f.cacheAfter, 0)}.`
          : `Model changed; cost per request up ${f.multiplier.toFixed(0)}×.`,
        link: '/investigation',
      });
    }
    const next = addMonths(m, 1);
    if (next <= addMonths(CURRENT_MONTH, 1)) {
      const day = next > CURRENT_MONTH ? addDays(DATA_END, 1) : `${next}-01`;
      const top = rep.contributions[0];
      out.push({
        id: `ci-var-${m}`, agentId: 'cost-insight', at: at(day, '06:30'), severity: 'info',
        title: `${monthLabel(m, true)} variance report`,
        detail: `${usd(rep.total)} spent, ${rep.changePct >= 0 ? '+' : ''}${pct(rep.changePct)} vs ${monthLabel(rep.prevMonth)}. Largest mover: ${top.agentName} (${top.delta >= 0 ? '+' : ''}${usd(top.delta)}).`,
        link: '/usage',
      });
    }
  }

  // Optimisation: detections and completed changes.
  for (const o of detectOpportunities()) {
    out.push({
      id: `opt-${o.id}`, agentId: 'optimisation', at: at(o.detectedOn, '07:10'), severity: 'info',
      title: `Proposed ${o.id}: ${o.title}`,
      detail: `Estimated saving ${usd(o.runRate.savings)} a month. ${o.qualityImpact}`,
      link: `/optimisation?id=${o.id}`,
    });
  }
  for (const c of completedOptimisations()) {
    out.push({
      id: `opt-done-${c.id}`, agentId: 'optimisation', at: at(addDays(c.executedOn, 30), '07:15'), severity: 'success',
      title: `Verified ${c.id}: ${c.title}`,
      detail: `Cost per task ${usd(c.costPerTaskBefore, 4)} → ${usd(c.costPerTaskAfter, 4)}. Realised savings to date ${usd(c.realisedSavings)}.`,
      link: '/optimisation',
    });
  }

  // Forecast: Monday month-end projections in the current month (MTD actual + trailing 7-day average).
  const daily = new Map(seriesBy(records, 'date').map((p) => [p.key, p.cost]));
  const monthStart = `${CURRENT_MONTH}-01`;
  const monthEnd = `${CURRENT_MONTH}-${daysInMonth(CURRENT_MONTH)}`;
  for (let d = monthStart; d <= DATA_END; d = addDays(d, 1)) {
    if (toDate(d).getUTCDay() !== 1) continue;
    let mtd = 0;
    for (let x = monthStart; x < d; x = addDays(x, 1)) mtd += daily.get(x) ?? 0;
    let last7 = 0;
    for (let i = 1; i <= 7; i++) last7 += daily.get(addDays(d, -i)) ?? 0;
    const remaining = Math.round((toDate(monthEnd).getTime() - toDate(d).getTime()) / 86400000) + 1;
    const projection = mtd + (last7 / 7) * remaining;
    const budget = getOrgBudget(CURRENT_MONTH);
    out.push({
      id: `fc-${d}`, agentId: 'forecast', at: at(d, '05:00'), severity: projection > budget ? 'warning' : 'info',
      title: `${monthLabel(CURRENT_MONTH)} month-end projection ${usd(projection)}`,
      detail: `${projection > budget ? `${usd(projection - budget)} over` : `${usd(budget - projection)} under`} the ${usd(budget)} budget, based on ${usd(mtd)} to date and the trailing 7-day run-rate.`,
      link: '/forecast',
    });
  }

  // Budget governance: first day each department crossed 80% and 100% of its monthly budget.
  for (const m of monthRange(addMonths(CURRENT_MONTH, -1), CURRENT_MONTH)) {
    const rows = filterUsage({ from: `${m}-01`, to: `${m}-${daysInMonth(m)}` }, records);
    for (const dept of DEPARTMENTS) {
      const budget = getBudget(dept.id, m);
      let cum = 0;
      const flagged = new Set<number>();
      for (let d = `${m}-01`; d <= `${m}-${daysInMonth(m)}` && d <= DATA_END; d = addDays(d, 1)) {
        cum += rows.filter((r) => r.date === d && r.department === dept.id).reduce((s, r) => s + r.cost, 0);
        for (const th of [0.8, 1]) {
          if (cum >= budget * th && !flagged.has(th)) {
            flagged.add(th);
            out.push({
              id: `bg-${dept.id}-${m}-${th}`, agentId: 'budget-governance', at: at(d, '18:00'), severity: th === 1 ? 'critical' : 'warning',
              title: `${dept.name} reached ${th * 100}% of ${monthLabel(m)} budget`,
              detail: `${usd(cum)} of ${usd(budget)} spent by ${d.slice(8)} ${monthLabel(m)}.`,
              link: '/forecast',
            });
          }
        }
      }
    }
  }

  // ROI: monthly report.
  for (const m of monthRange(addMonths(CURRENT_MONTH, -1), CURRENT_MONTH)) {
    const rows = filterUsage({ from: `${m}-01`, to: `${m}-${daysInMonth(m)}` }, records);
    const byAgent = roiBy(rows, 'workloadId');
    const worst = [...byAgent].sort((a, b) => a.roi - b.roi)[0];
    const t = sumTotals(rows);
    const value = byAgent.reduce((s, r) => s + r.value, 0);
    const day = m === CURRENT_MONTH ? addDays(DATA_END, 1) : `${addMonths(m, 1)}-01`;
    out.push({
      id: `roi-${m}`, agentId: 'roi-intelligence', at: at(day, '07:00'), severity: worst.roi < 1 ? 'warning' : 'info',
      title: `${monthLabel(m, true)} ROI report`,
      detail: `Estimated value ${usd(value)} on ${usd(t.cost)} spend (${(value / t.cost).toFixed(1)}×). Lowest: ${worst.sublabel} at ${worst.roi.toFixed(1)}×.`,
      link: '/roi',
    });
  }

  memo = out.sort((a, b) => (a.at < b.at ? 1 : -1));
  return memo;
}

/* ---------- Business agent registry ---------- */

export interface RegisteredAgent {
  id: string;
  name: string;
  department: string;
  project: string;
  model: string;
  provider: string;
  status: 'healthy' | 'cost-anomaly' | 'watch';
  requests: number;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  costInput: number;
  costOutput: number;
  cost: number;
  tasks: number;
  costPerTask: number;
  prevCostPerTask: number;
  acceptance: number;
  errorRate: number;
  p50LatencyMs: number;
  anomalyNote?: string;
}

export function agentRegistry(from: string, to: string): RegisteredAgent[] {
  const recs = filterUsage({ from, to });
  const groups = groupBy(recs, 'workloadId');
  const opps = detectOpportunities();
  const nov = investigateMonth(CURRENT_MONTH);
  // previous equal-length window for comparison
  const span = Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86400000) + 1;
  const prev = groupBy(filterUsage({ from: addDays(from, -span), to: addDays(from, -1) }), 'workloadId');
  return groups.map((g) => {
    const w = getWorkload(g.key);
    const last = recs.filter((r) => r.workloadId === g.key).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const finding = nov.findings.find((f) => f.workloadId === g.key);
    const inOpp = opps.some((o) => o.workloadIds.includes(g.key) && o.kind !== 'batch');
    const p = prev.find((x) => x.key === g.key);
    const lat = recs.filter((r) => r.workloadId === g.key);
    return {
      id: g.key,
      name: w.agentName,
      department: DEPARTMENTS.find((d) => d.id === w.department)!.name,
      project: w.project,
      model: last.model,
      provider: last.provider,
      status: finding && finding.changeDate >= from ? 'cost-anomaly' : inOpp ? 'watch' : 'healthy',
      requests: g.requests,
      inputTokens: g.inputTokens,
      cachedInputTokens: g.cachedInputTokens,
      outputTokens: g.outputTokens,
      reasoningTokens: g.reasoningTokens,
      costInput: g.costInput + g.costCached,
      costOutput: g.costOutput + g.costReasoning,
      cost: g.cost,
      tasks: g.tasks,
      costPerTask: g.tasks ? g.cost / g.tasks : 0,
      prevCostPerTask: p && p.tasks ? p.cost / p.tasks : 0,
      acceptance: w.firstPassAcceptance,
      errorRate: g.requests ? g.errors / g.requests : 0,
      p50LatencyMs: Math.round(lat.reduce((s, r) => s + r.p50LatencyMs * r.requests, 0) / g.requests),
      anomalyNote: finding && finding.changeDate >= from
        ? finding.prevModel === finding.nextModel
          ? `Prompt cache hit rate fell to ${pct(finding.cacheAfter, 0)} on ${fullDayLabel(finding.changeDate)}`
          : `Cost per request up ${finding.multiplier.toFixed(0)}× since ${fullDayLabel(finding.changeDate)}`
        : undefined,
    };
  });
}

export const WORKLOAD_COUNT = WORKLOADS.length;

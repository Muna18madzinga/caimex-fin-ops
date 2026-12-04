import type { ToolSpec } from '../../src/core/ai/types';
import { filterUsage, groupBy, sumTotals, getPeriod, type Dimension, type PeriodId } from '../../src/core/analytics';
import { investigateMonth } from '../../src/core/investigation';
import { detectOpportunities, rankAlternatives } from '../../src/core/optimisation';
import { forecastSeries, departmentOutlook } from '../../src/core/forecast';
import { roiBy } from '../../src/core/roi';
import { getModel } from '../../src/core/data/rateCard';

/**
 * Tools the CAIMEX agents expose to an LLM. Every tool runs the same analytics
 * code as the dashboard, so the model reasons over the single source of truth
 * and cannot invent figures it did not receive.
 */

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

export const TOOL_SPECS: ToolSpec[] = [
  {
    name: 'spend_breakdown',
    description: 'AI spend for a period grouped by a dimension. Returns cost, requests, tokens and tasks per group.',
    parameters: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: ['this-month', 'last-3-months', 'ytd', 'last-12-months'] },
        dimension: { type: 'string', enum: ['provider', 'model', 'department', 'project', 'workloadId'] },
      },
      required: ['period', 'dimension'],
    },
  },
  {
    name: 'investigate_month',
    description: 'Compares a month with the previous month: anomaly detection, attribution of the change by agent, and configuration changes.',
    parameters: { type: 'object', properties: { month: { type: 'string', description: 'YYYY-MM' } }, required: ['month'] },
  },
  {
    name: 'rank_alternatives',
    description: 'Ranks candidate models for an agent using its token profile, offline eval scores and latency SLA.',
    parameters: { type: 'object', properties: { agent_id: { type: 'string' } }, required: ['agent_id'] },
  },
  {
    name: 'list_opportunities',
    description: 'Optimisation opportunities with monthly run-rate before and after, quality impact and risk.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'forecast',
    description: 'Monthly spend forecast with optional optimisation ids applied and an adoption adjustment.',
    parameters: {
      type: 'object',
      properties: {
        applied: { type: 'array', items: { type: 'string' } },
        adoption: { type: 'number', description: 'Extra monthly growth, e.g. 0.1 for +10%' },
      },
    },
  },
  {
    name: 'roi_by',
    description: 'Measured cost and tasks with estimated hours saved and business value, grouped by department or agent.',
    parameters: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: ['this-month', 'last-3-months', 'ytd', 'last-12-months'] },
        dimension: { type: 'string', enum: ['department', 'workloadId'] },
      },
      required: ['period', 'dimension'],
    },
  },
];

export function runTool(name: string, args: Record<string, unknown>): unknown {
  switch (name) {
    case 'spend_breakdown': {
      const p = getPeriod((args.period as PeriodId) ?? 'this-month');
      const rows = filterUsage({ from: p.from, to: p.to });
      return {
        period: p.label,
        total: round(sumTotals(rows).cost),
        groups: groupBy(rows, (args.dimension as Dimension) ?? 'department').map((g) => ({
          key: g.key, label: g.label, cost: round(g.cost), share: round(g.share, 4), requests: g.requests,
          inputTokens: g.inputTokens + g.cachedInputTokens, outputTokens: g.outputTokens, reasoningTokens: g.reasoningTokens, tasks: g.tasks,
        })),
      };
    }
    case 'investigate_month': {
      const r = investigateMonth(String(args.month ?? '2026-11'));
      return {
        month: r.month, total: round(r.total), previous: round(r.prevTotal), changePct: round(r.changePct, 4),
        anomalyStart: r.anomalyStart, anomalousDays: r.anomalousDays,
        topContributors: r.contributions.slice(0, 5).map((c) => ({ agent: c.agentName, id: c.workloadId, delta: round(c.delta), shareOfChange: round(c.shareOfDelta, 4) })),
        configurationChanges: r.findings.map((f) => ({
          agent: f.agentName, date: f.changeDate, from: getModel(f.prevModel).name, to: getModel(f.nextModel).name,
          costPerRequestBefore: round(f.costPerRequestBefore, 6), costPerRequestAfter: round(f.costPerRequestAfter, 6),
          cacheBefore: round(f.cacheBefore, 3), cacheAfter: round(f.cacheAfter, 3), note: f.note,
        })),
      };
    }
    case 'rank_alternatives':
      return rankAlternatives(String(args.agent_id)).map((a) => ({
        model: a.name, costPer1kRequests: round(a.costPer1kRequests, 4), monthlyCost: round(a.monthlyCost), score: a.score,
        latencyMs: a.latencyMs, verdict: a.verdict, reason: a.reason,
      }));
    case 'list_opportunities':
      return detectOpportunities().map((o) => ({
        id: o.id, title: o.title, currentMonthly: round(o.runRate.current), projectedMonthly: round(o.runRate.projected),
        monthlySavings: round(o.runRate.savings), quality: o.qualityImpact, risk: o.risk, action: o.action,
      }));
    case 'forecast': {
      const applied = Array.isArray(args.applied) ? (args.applied as string[]) : [];
      const adoption = Number(args.adoption ?? 0);
      return {
        months: forecastSeries({ applied, adoption })
          .filter((p) => p.actual === null)
          .map((p) => ({ month: p.month, forecast: round(p.forecast ?? 0), low: round(p.low ?? 0), high: round(p.high ?? 0), budget: p.budget })),
        nextMonthByDepartment: departmentOutlook({ applied, adoption }).map((d) => ({ department: d.name, forecast: round(d.nextForecast), budget: d.nextBudget })),
      };
    }
    case 'roi_by': {
      const p = getPeriod((args.period as PeriodId) ?? 'this-month');
      return roiBy(filterUsage({ from: p.from, to: p.to }), (args.dimension as 'department' | 'workloadId') ?? 'department').map((r) => ({
        label: r.sublabel ? `${r.sublabel} (${r.label})` : r.label, measuredModelSpend: round(r.modelCost), allocatedPlatformCost: round(r.platformCost), measuredTasks: r.tasks,
        estimatedHoursSaved: round(r.hoursSaved, 0), estimatedValue: round(r.value), roiMultiple: round(r.roi, 2),
      }));
    }
    default:
      throw new Error(`Unknown tool ${name}`);
  }
}

export function summarise(name: string, result: unknown): string {
  if (Array.isArray(result)) return `${name} returned ${result.length} rows`;
  if (result && typeof result === 'object' && 'total' in result) return `${name}: total ${(result as { total: number }).total}`;
  return `${name} completed`;
}

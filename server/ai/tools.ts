import type { ToolSpec } from '../../src/core/ai/types';
import { groupBy, sumTotals, type Dimension } from '../../src/core/analytics';
import type { UsageRecord } from '../../src/core/data/generator';
import { addMonths, daysInMonth } from '../../src/core/time';

/**
 * Tools receive usage explicitly from the authenticated FastAPI session. They
 * never read a process-global or synthetic fixture, which avoids leaking data
 * between concurrent organisation requests.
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
    description: 'Compares stored usage in a month with the previous month, identifies daily outliers, and attributes cost changes to workload IDs.',
    parameters: { type: 'object', properties: { month: { type: 'string', description: 'YYYY-MM' } }, required: ['month'] },
  },
];

export function runTool(name: string, args: Record<string, unknown>, records: UsageRecord[]): unknown {
  switch (name) {
    case 'spend_breakdown': {
      const period = args.period ?? 'this-month';
      if (!['this-month', 'last-3-months', 'ytd', 'last-12-months'].includes(String(period))) throw new Error('Unsupported period');
      const latestMonth = records.reduce((latest, row) => row.month > latest ? row.month : latest, '0000-00');
      const width = period === 'ytd' || period === 'last-12-months' ? 12 : period === 'last-3-months' ? 3 : 1;
      const [year, month] = latestMonth.split('-').map(Number);
      const index = year * 12 + month - 1;
      const first = index - (width - 1);
      const fromMonth = period === 'ytd'
        ? `${year}-01`
        : `${Math.floor(first / 12)}-${String(first % 12 + 1).padStart(2, '0')}`;
      const rows = records.filter((row) => row.month >= fromMonth && (period !== 'ytd' || row.month.startsWith(String(year))));
      const dimension = (args.dimension ?? 'department') as Dimension;
      if (!['provider', 'model', 'department', 'project', 'workloadId'].includes(dimension)) throw new Error('Unsupported grouping dimension');
      return {
        period,
        total: round(sumTotals(rows).cost),
        groups: groupBy(rows, dimension).map((g) => ({
          key: g.key, label: g.label, cost: round(g.cost), share: round(g.share, 4), requests: g.requests,
          inputTokens: g.inputTokens + g.cachedInputTokens, outputTokens: g.outputTokens, reasoningTokens: g.reasoningTokens, tasks: g.tasks,
        })),
      };
    }
    case 'investigate_month': {
      const month = String(args.month ?? '');
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Month must use YYYY-MM format');
      const previousMonth = addMonths(month, -1);
      const currentRows = records.filter((row) => row.month === month);
      const previousRows = records.filter((row) => row.month === previousMonth);
      const byWorkload = new Map<string, { current: number; previous: number }>();
      for (const row of [...currentRows, ...previousRows]) {
        const item = byWorkload.get(row.workloadId) ?? { current: 0, previous: 0 };
        if (row.month === month) item.current += row.cost;
        else item.previous += row.cost;
        byWorkload.set(row.workloadId, item);
      }
      const currentCost = sumTotals(currentRows).cost;
      const previousCost = sumTotals(previousRows).cost;
      const daily = new Map<string, number>();
      for (const row of currentRows) daily.set(row.date, (daily.get(row.date) ?? 0) + row.cost);
      const currentValues = [...daily.values()];
      const mean = currentValues.reduce((sum, value) => sum + value, 0) / Math.max(currentValues.length, 1);
      const deviation = Math.sqrt(currentValues.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(currentValues.length, 1));
      const anomalies = [...daily.entries()].filter(([, value]) => value > mean + 2 * deviation).map(([date, cost]) => ({ date, cost: round(cost), average: round(mean) }));
      const r = {
        month, prevMonth: previousMonth, total: currentCost, prevTotal: previousCost,
        changePct: previousCost ? (currentCost - previousCost) / previousCost : null,
        anomalyStart: anomalies[0]?.date ?? null, anomalousDays: anomalies.length,
        contributions: [...byWorkload.entries()].map(([workloadId, value]) => ({ workloadId, delta: value.current - value.previous }))
          .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)),
      };
      return {
        month: r.month, total: round(r.total), previous: round(r.prevTotal), changePct: r.changePct === null ? null : round(r.changePct, 4),
        anomalyStart: r.anomalyStart, anomalousDays: r.anomalousDays, anomalies,
        topContributors: r.contributions.slice(0, 5).map((c) => ({ id: c.workloadId, delta: round(c.delta), shareOfChange: r.total !== r.prevTotal ? round(c.delta / (r.total - r.prevTotal), 4) : 0 })),
      };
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

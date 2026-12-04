import { describe, expect, it } from 'vitest';
import { generateUsage, getUsage } from './data/generator';
import { priceTokens, MODELS } from './data/rateCard';
import { DEPARTMENTS } from './data/catalog';
import { getBudget, getOrgBudget } from './data/budgets';
import { filterUsage, groupBy, seriesBy, sumTotals, getPeriod, PERIOD_OPTIONS } from './analytics';
import { investigateMonth } from './investigation';
import { detectOpportunities, replayPolicy, completedOptimisations, rankAlternatives } from './optimisation';
import { forecastSeries, departmentOutlook, fiscalYearOutlook } from './forecast';
import { roiBy, roiTotals } from './roi';
import { agentActivity, agentRegistry } from './agents';

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('dataset', () => {
  const usage = getUsage();

  it('is deterministic', () => {
    const again = generateUsage();
    expect(again.length).toBe(usage.length);
    close(sumTotals(again).cost, sumTotals(usage).cost);
  });

  it('prices every record from the rate card', () => {
    for (const r of usage.slice(0, 2000)) {
      const c = priceTokens(r.model, r);
      close(c.total, r.cost, 1e-9);
      close(r.costInput + r.costCached + r.costOutput + r.costReasoning, r.cost, 1e-9);
    }
  });

  it('only references models on the rate card', () => {
    const ids = new Set(MODELS.map((m) => m.id));
    expect(usage.every((r) => ids.has(r.model))).toBe(true);
  });

  it('reconciles totals across every dimension', () => {
    const total = sumTotals(usage).cost;
    for (const dim of ['provider', 'model', 'department', 'project', 'workloadId'] as const) {
      close(groupBy(usage, dim).reduce((s, g) => s + g.cost, 0), total, 1e-4);
      close(groupBy(usage, dim).reduce((s, g) => s + g.share, 0), 1, 1e-9);
    }
    close(seriesBy(usage, 'month').reduce((s, p) => s + p.cost, 0), total, 1e-4);
    close(seriesBy(usage, 'date').reduce((s, p) => s + p.cost, 0), total, 1e-4);
  });

  it('applies filters consistently', () => {
    const p = getPeriod('this-month');
    const all = filterUsage({ from: p.from, to: p.to });
    const byProvider = (['openai', 'anthropic', 'google'] as const).map((id) => sumTotals(filterUsage({ from: p.from, to: p.to, providers: [id] })).cost);
    close(byProvider.reduce((a, b) => a + b, 0), sumTotals(all).cost, 1e-4);
    for (const o of PERIOD_OPTIONS) expect(filterUsage(getPeriod(o.id)).length).toBeGreaterThan(0);
  });
});

describe('budgets', () => {
  it('org budget is the sum of department budgets', () => {
    for (const m of ['2026-01', '2026-11', '2027-03']) {
      close(getOrgBudget(m), DEPARTMENTS.reduce((s, d) => s + getBudget(d.id, m), 0));
    }
  });
});

describe('investigation', () => {
  const r = investigateMonth('2026-11');

  it('detects the November increase of about 40%', () => {
    expect(r.changePct).toBeGreaterThan(0.38);
    expect(r.changePct).toBeLessThan(0.42);
    expect(r.anomalyStart).toBe('2026-11-03');
  });

  it('attributes the full change across agents', () => {
    close(r.contributions.reduce((s, c) => s + c.delta, 0), r.change, 1e-4);
    close(r.byDepartment.reduce((s, c) => s + c.delta, 0), r.change, 1e-4);
    expect(r.contributions[0].workloadId).toBe('agt-support-triage');
  });

  it('finds the model change and the cache regression', () => {
    expect(r.findings.map((f) => f.workloadId)).toEqual(['agt-support-triage', 'agt-contract-review']);
    expect(r.findings[0].multiplier).toBeGreaterThan(100);
    expect(r.findings[1].cacheAfter).toBeLessThan(0.05);
  });

  it('recommends an alternative that meets quality and latency', () => {
    const rec = r.alternatives.find((a) => a.verdict === 'recommended')!;
    expect(rec.meetsQuality && rec.meetsLatency).toBe(true);
    for (const a of rankAlternatives('agt-support-triage')) if (a.verdict === 'rejected') expect(a.meetsQuality && a.meetsLatency).toBe(false);
  });
});

describe('optimisation', () => {
  const opps = detectOpportunities();

  it('computes savings as current minus projected run-rate', () => {
    expect(opps.length).toBe(4);
    for (const o of opps) {
      close(o.runRate.savings, o.runRate.current - o.runRate.projected, 1e-6);
      expect(o.runRate.projected).toBeGreaterThan(0);
      expect(o.runRate.savings).toBeGreaterThan(0);
    }
  });

  it('replays a policy over real usage', () => {
    const triage = opps.find((o) => o.id === 'OPT-0012')!;
    const rep = replayPolicy(triage.policy, '2026-11-03');
    expect(rep.days).toBe(28);
    expect(rep.savingsPct).toBeGreaterThan(0.95);
    close(rep.actualCost - rep.replayedCost, rep.savings, 1e-6);
  });

  it('measures completed optimisations from the data', () => {
    for (const c of completedOptimisations()) {
      expect(c.costPerTaskAfter).toBeLessThan(c.costPerTaskBefore);
      expect(c.realisedSavings).toBeGreaterThan(0);
    }
  });
});

describe('forecast', () => {
  it('starts from the last actual and responds to scenarios', () => {
    const base = forecastSeries({ applied: [], adoption: 0 });
    const nov = base.find((p) => p.month === '2026-11')!;
    close(nov.actual!, sumTotals(filterUsage({ from: '2026-11-01', to: '2026-11-30' })).cost, 1e-4);
    const opt = forecastSeries({ applied: detectOpportunities().map((o) => o.id), adoption: 0 });
    const growth = forecastSeries({ applied: [], adoption: 0.1 });
    const dec = (s: typeof base) => s.find((p) => p.month === '2026-12')!.forecast!;
    expect(dec(opt)).toBeLessThan(dec(base));
    expect(dec(growth)).toBeGreaterThan(dec(base));
  });

  it('department outlook sums to the org forecast', () => {
    const opts = { applied: [], adoption: 0 };
    const dec = forecastSeries(opts).find((p) => p.month === '2026-12')!.forecast!;
    close(departmentOutlook(opts).reduce((s, d) => s + d.nextForecast, 0), dec, 1e-4);
    const fy = fiscalYearOutlook(opts);
    close(fy.projected, fy.actual + fy.forecast, 1e-6);
  });
});

describe('roi', () => {
  it('reconciles value across departments and agents', () => {
    const recs = filterUsage(getPeriod('ytd'));
    const t = roiTotals(recs);
    close(roiBy(recs, 'department').reduce((s, r) => s + r.value, 0), t.value, 1e-3);
    close(roiBy(recs, "workloadId").reduce((s, r) => s + r.operatingCost, 0), t.operatingCost, 1e-3);
  });
});

describe('agents', () => {
  it('produces activity for all five CAIMEX agents', () => {
    const a = agentActivity();
    const ids = new Set(a.map((x) => x.agentId));
    expect(ids.size).toBe(5);
    for (let i = 1; i < a.length; i++) expect(a[i - 1].at >= a[i].at).toBe(true);
  });

  it('registry costs reconcile with the dataset', () => {
    const p = getPeriod('this-month');
    close(agentRegistry(p.from, p.to).reduce((s, r) => s + r.cost, 0), sumTotals(filterUsage(p)).cost, 1e-4);
  });
});

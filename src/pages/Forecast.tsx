import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CircleAlert, TriangleAlert, CalendarRange, Target, Wallet, TrendingUp } from 'lucide-react';
import { PageHeader } from '../components/Shell';
import { Panel, PanelHeader, Kpi, Chip, DemoTag, LegendDot, Meter } from '../components/ui';
import { ChartTooltip } from '../components/charts';
import { SERIES, axisProps, yAxisProps } from '../components/chartTheme';
import { useStore } from '../state/store';
import { STATIC_DEMO } from '../state/api';
import { useServiceData } from '../state/useServiceData';
import { forecastSeries, departmentOutlook, fiscalYearOutlook } from '../core/forecast';
import { detectOpportunities } from '../core/optimisation';
import { agentActivity } from '../core/agents';
import { CURRENT_MONTH } from '../core/analytics';
import { getBudget } from '../core/data/budgets';
import type { DepartmentId } from '../core/data/catalog';
import { usd, pct, signedPct } from '../core/format';
import { addMonths, monthLabel } from '../core/time';

const NEXT = addMonths(CURRENT_MONTH, 1);

export default function Forecast() {
  const { opp, budgetOverrides, setBudget } = useStore();
  const opps = detectOpportunities();
  const defaultApplied = opps.filter((o) => ['approved', 'executed', 'verified'].includes(opp[o.id]?.status ?? '')).map((o) => o.id);
  const [applied, setApplied] = useState<string[]>(defaultApplied);
  const [adoption, setAdoption] = useState(0);
  const serviceForecast = useServiceData<{ method: string; forecasts: { month: string; forecast: number }[] }>(`/forecast?horizon=4&adoption=${adoption}`);

  const opts = useMemo(() => ({ applied, adoption, budgetOverrides, horizon: 4 }), [applied, adoption, budgetOverrides]);
  const series = useMemo(() => forecastSeries(opts), [opts]);
  const baseline = useMemo(() => forecastSeries({ applied: [], adoption: 0, budgetOverrides, horizon: 4 }), [budgetOverrides]);
  const depts = useMemo(() => departmentOutlook(opts), [opts]);
  const fy = useMemo(() => fiscalYearOutlook(opts), [opts]);

  const next = series.find((p) => p.month === NEXT)!;
  const q1 = series.filter((p) => p.month >= addMonths(CURRENT_MONTH, 2)).reduce((s, p) => s + (p.forecast ?? 0), 0);
  const q1Budget = series.filter((p) => p.month >= addMonths(CURRENT_MONTH, 2)).reduce((s, p) => s + p.budget, 0);
  const overrunDepts = depts.filter((d) => d.overrun > 0);

  const chart = series.slice(-10).map((p) => ({
    ...p,
    label: monthLabel(p.month),
    band: p.low !== null && p.high !== null ? ([p.low, p.high] as [number, number]) : null,
    baseline: baseline.find((b) => b.month === p.month)?.forecast ?? null,
  }));

  const scenarios = [
    { id: 'as-is', label: 'Current run-rate', applied: [] as string[], adoption: 0 },
    { id: 'all', label: 'Apply all four optimisations', applied: opps.map((o) => o.id), adoption: 0 },
    { id: 'growth', label: 'All optimisations, +10% adoption a month', applied: opps.map((o) => o.id), adoption: 0.1 },
  ].map((s) => {
    const f = forecastSeries({ applied: s.applied, adoption: s.adoption, budgetOverrides, horizon: 4 });
    return { ...s, next: f.find((p) => p.month === NEXT)!.forecast!, total: f.filter((p) => p.actual === null).reduce((a, p) => a + (p.forecast ?? 0), 0) };
  });

  const alerts = agentActivity().filter((a) => a.agentId === 'budget-governance' || (a.agentId === 'forecast' && a.severity !== 'info')).slice(0, 7);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Forecast and budgets"
        description="Bottom-up forecast from each agent’s run-rate and volume trend, set against departmental budgets. Change the scenario to see the effect of approvals."
        actions={<DemoTag />}
      />
      {!STATIC_DEMO && (
        <Panel>
          <PanelHeader title="Database run-rate forecast" subtitle={serviceForecast?.data?.method ?? 'Forecast calculated by the CAIMEX service'} />
          <div className="px-5 pb-5 text-sm text-muted">
            {serviceForecast?.error ? <p role="alert" className="text-rose">{serviceForecast.error}</p>
              : !serviceForecast?.data ? <p role="status">Loading service forecast…</p>
              : !serviceForecast.data.forecasts.length ? <p>No usage is available to forecast.</p>
              : <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">{serviceForecast.data.forecasts.map((point) => (
                <li key={point.month}>{monthLabel(point.month, true)} <strong className="block text-fg">{usd(point.forecast)}</strong></li>
              ))}</ul>}
            <p className="mt-3">The scenario charts below calculate projections in this browser from loaded usage and the selected optimisation policies.</p>
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label={`${monthLabel(NEXT, true)} forecast`} icon={<CalendarRange size={15} />} accent={next.forecast! > next.budget ? 'rose' : 'cyan'} value={usd(next.forecast!)} foot={<span className={next.forecast! > next.budget ? 'text-rose' : 'text-emerald'}>{next.forecast! > next.budget ? `${usd(next.forecast! - next.budget)} over` : `${usd(next.budget - next.forecast!)} under`} the {usd(next.budget)} budget</span>} />
        <Kpi label={`${fy.fiscalYear} projected spend`} icon={<Wallet size={15} />} accent={fy.variance > 0 ? 'amber' : 'emerald'} value={usd(fy.projected)} foot={`${fy.variance > 0 ? '+' : '−'}${usd(Math.abs(fy.variance))} vs ${usd(fy.budget)} budget`} />
        <Kpi label="Departments forecast over budget" icon={<Target size={15} />} accent={overrunDepts.length ? 'rose' : 'emerald'} value={String(overrunDepts.length)} foot={overrunDepts.length ? overrunDepts.map((d) => d.name).join(', ') : `None in ${monthLabel(NEXT)}`} />
        <Kpi label="Q1 2027 forecast" icon={<TrendingUp size={15} />} value={usd(q1)} foot={`${signedPct((q1 - q1Budget) / q1Budget)} vs ${usd(q1Budget)} planned`} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8">
          <PanelHeader
            title="Actual versus forecast spend"
            subtitle="Monthly model spend; the shaded range widens from ±7.5% to ±15% over the horizon"
            right={<><LegendDot color={SERIES.primary} label="Actual" /><LegendDot color={SERIES.forecast} label="Scenario" /><LegendDot color={SERIES.alert} label="Current run-rate" dashed /><LegendDot color={SERIES.budget} label="Budget" dashed /></>}
          />
          <div className="h-[350px] px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chart} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...yAxisProps} tickFormatter={(v) => usd(v)} />
                <Tooltip
                  content={(p) => (
                    <ChartTooltip
                      {...(p as object)}
                      title={(_, pl) => monthLabel(String(pl[0]?.payload?.month), true)}
                      rows={(pl) => {
                        const d = pl[0].payload as unknown as (typeof chart)[number];
                        const r = [];
                        if (d.actual !== null) r.push({ label: 'Actual', value: usd(d.actual), color: SERIES.primary });
                        if (d.forecast !== null && d.actual === null) r.push({ label: 'Scenario forecast', value: usd(d.forecast), color: SERIES.forecast });
                        if (d.low !== null && d.actual === null) r.push({ label: 'Range', value: `${usd(d.low)} to ${usd(d.high!)}` });
                        if (d.baseline !== null && d.actual === null) r.push({ label: 'Current run-rate', value: usd(d.baseline), color: SERIES.alert });
                        r.push({ label: 'Budget', value: usd(d.budget), color: SERIES.budget });
                        return r;
                      }}
                    />
                  )}
                />
                <Area dataKey="band" stroke="none" fill={SERIES.forecast} fillOpacity={0.14} isAnimationActive={false} connectNulls={false} />
                <Bar dataKey="actual" fill={SERIES.primary} radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
                <Line type="monotone" dataKey="baseline" stroke={SERIES.alert} strokeDasharray="5 4" strokeWidth={1.6} dot={false} isAnimationActive={false} connectNulls={false} />
                <Line type="monotone" dataKey="forecast" stroke={SERIES.forecast} strokeWidth={2.4} dot={{ r: 3.5, fill: SERIES.forecast, strokeWidth: 0 }} isAnimationActive={false} connectNulls={false} />
                <Line type="step" dataKey="budget" stroke={SERIES.budget} strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <PanelHeader title="Scenario analysis" subtitle="Choose which optimisations are in force" />
          <div className="space-y-2 px-5">
            {opps.map((o) => {
              const on = applied.includes(o.id);
              const st = opp[o.id]?.status ?? 'proposed';
              return (
                <label key={o.id} className={clsx('flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5', on ? 'border-electric/45 bg-electric/[0.07]' : 'border-line hover:border-line-strong')}>
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#4c7dff]" checked={on} onChange={(e) => setApplied(e.target.checked ? [...applied, o.id] : applied.filter((x) => x !== o.id))} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-medium leading-snug">{o.title}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-[11.5px] text-muted">
                      <span className="num text-emerald">−{usd(o.runRate.savings)}/mo</span>
                      <span>{st === 'proposed' ? 'not yet approved' : st}</span>
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          <div className="px-5 pt-4 pb-5">
            <label className="block">
              <span className="flex items-center justify-between text-[12.5px]">
                <span className="text-muted">Extra adoption growth</span>
                <span className="num font-medium">{adoption >= 0 ? '+' : ''}{(adoption * 100).toFixed(0)}% a month</span>
              </span>
              <input type="range" min={-0.1} max={0.25} step={0.01} value={adoption} onChange={(e) => setAdoption(Number(e.target.value))} className="mt-2 w-full accent-[#8e6bff]" aria-label="Extra adoption growth per month" />
            </label>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8">
          <PanelHeader title="Departmental budgets" subtitle={`${monthLabel(CURRENT_MONTH, true)} actuals and ${monthLabel(NEXT, true)} outlook. Edit a ${monthLabel(NEXT)} budget to re-plan.`} />
          <div className="overflow-x-auto px-2 pb-2">
            <table className="w-full min-w-[700px] text-[12.5px]">
              <thead>
                <tr className="text-left text-[11.5px] text-dim">
                  <th className="px-3 pb-2 font-medium">Department</th>
                  <th className="w-[190px] px-3 pb-2 font-medium">{monthLabel(CURRENT_MONTH)} actual and utilisation</th>
                  <th className="px-2 pb-2 text-right font-medium">{monthLabel(NEXT)} forecast</th>
                  <th className="px-2 pb-2 text-right font-medium">{monthLabel(NEXT)} budget</th>
                  <th className="px-3 pb-2 font-medium">Outlook</th>
                </tr>
              </thead>
              <tbody className="num">
                {depts.map((d) => {
                  const util = d.currentBudget ? d.currentActual / d.currentBudget : 0;
                  return (
                    <tr key={d.department} className="border-t border-line/70">
                      <td className="px-3 py-2 font-medium whitespace-nowrap">{d.name}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="w-[52px] text-muted">{usd(d.currentActual)}</span>
                          <Meter value={util} className="flex-1" />
                          <span className={clsx('w-10 text-right text-[11.5px]', util > 1 ? 'text-rose' : 'text-muted')}>{pct(util, 0)}</span>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right">
                        {usd(d.nextForecast)}
                        <div className={clsx('text-[11px]', d.overrun > 0 ? 'text-rose' : 'text-emerald')}>{d.overrun > 0 ? `+${usd(d.overrun)} over` : `${usd(-d.overrun)} under`}</div>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <BudgetInput dept={d.department} value={getBudget(d.department, NEXT, budgetOverrides)} onCommit={(v) => setBudget(d.department, NEXT, v)} />
                      </td>
                      <td className="px-3 py-2">
                        {d.utilisationNext > 1 ? <Chip tone="rose">Over budget</Chip> : d.utilisationNext > 0.9 ? <Chip tone="amber">At risk</Chip> : <Chip tone="emerald">On track</Chip>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mx-5 mb-4 overflow-hidden rounded-xl border border-line">
            <table className="w-full text-[12.5px]">
              <thead className="bg-white/[0.02] text-left text-[11.5px] text-dim">
                <tr>
                  <th className="px-3 py-2 font-medium">Scenario</th>
                  <th className="px-3 py-2 text-right font-medium">{monthLabel(NEXT)}</th>
                  <th className="px-3 py-2 text-right font-medium">Next 4 months</th>
                  <th className="px-3 py-2 text-right font-medium">vs current run-rate</th>
                </tr>
              </thead>
              <tbody className="num">
                {scenarios.map((s) => (
                  <tr key={s.id} className="border-t border-line/70">
                    <td className="px-3 py-2">{s.label}</td>
                    <td className="px-3 py-2 text-right">{usd(s.next)}</td>
                    <td className="px-3 py-2 text-right">{usd(s.total)}</td>
                    <td className={clsx('px-3 py-2 text-right', s.total < scenarios[0].total ? 'text-emerald' : s.total > scenarios[0].total ? 'text-rose' : 'text-muted')}>
                      {s.id === 'as-is' ? 'baseline' : `${s.total < scenarios[0].total ? '−' : '+'}${usd(Math.abs(s.total - scenarios[0].total))}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <PanelHeader title="Budget alerts" subtitle="Budget Governance and Forecast agents" right={<Chip tone="neutral">{alerts.length} latest</Chip>} />
          <ul className="px-5 pb-4">
            {alerts.map((a) => (
              <li key={a.id} className="flex gap-3 border-t border-line/70 py-2.5 first:border-t-0">
                {a.severity === 'critical' ? <CircleAlert size={15} className="mt-0.5 shrink-0 text-rose" aria-hidden /> : <TriangleAlert size={15} className="mt-0.5 shrink-0 text-amber" aria-hidden />}
                <div>
                  <div className="text-[12.5px] font-medium">{a.title}</div>
                  <div className="text-[12px] text-muted">{a.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function BudgetInput({ dept, value, onCommit }: { dept: DepartmentId; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(v) && v >= 0 && v !== value) onCommit(Math.round(v));
    setDraft(null);
  };
  return (
    <input
      aria-label={`${dept} budget for ${NEXT}`}
      inputMode="numeric"
      value={draft ?? value.toLocaleString('en-US')}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setDraft(null);
      }}
      className="num h-7 w-[92px] rounded-md border border-line bg-ink-900/60 px-2 text-right text-[12.5px] outline-none hover:border-line-strong focus:border-electric/60"
    />
  );
}

import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Wallet, ListChecks, Coins, Sparkles, Gauge, ChevronRight, CircleAlert, TriangleAlert, CircleCheck, Info } from 'lucide-react';
import { PageHeader } from '../components/Shell';
import { statusLabel, statusTone } from '../components/status';
import { Panel, PanelHeader, Kpi, Delta, Segmented, Chip, Meter, LegendDot, DemoTag } from '../components/ui';
import { ChartTooltip } from '../components/charts';
import { PROVIDER_COLOR, SERIES, axisProps, yAxisProps } from '../components/chartTheme';
import { useStore } from '../state/store';
import { STATIC_DEMO } from '../state/api';
import { useServiceData } from '../state/useServiceData';
import { filterUsage, getPeriod, groupBy, seriesBy, sumTotals, PERIOD_OPTIONS, monthsInRange, pctChange, costPerTask, CURRENT_MONTH, type Totals } from '../core/analytics';
import { getUsage } from '../core/data/generator';
import { getOrgBudget, getBudget } from '../core/data/budgets';
import { DEPARTMENTS } from '../core/data/catalog';
import { detectOpportunities } from '../core/optimisation';
import { agentActivity, CAIMEX_AGENTS, type Severity } from '../core/agents';
import { usd, compact, num, pct } from '../core/format';
import { monthLabel, fullDayLabel } from '../core/time';
import { getModel, type ProviderId } from '../core/data/rateCard';

const sevIcon: Record<Severity, React.ReactNode> = {
  critical: <CircleAlert size={15} className="text-rose" aria-hidden />,
  warning: <TriangleAlert size={15} className="text-amber" aria-hidden />,
  info: <Info size={15} className="text-[#8eaaff]" aria-hidden />,
  success: <CircleCheck size={15} className="text-emerald" aria-hidden />,
};

export default function Overview() {
  const { period: periodId, setPeriod, opp, budgetOverrides } = useStore();
  const period = getPeriod(periodId);
  const summary = useServiceData<{ totals: Totals; previous: Totals | null; activeWorkloads: number }>(`/summary?period=${periodId}`);

  const data = useMemo(() => {
    const rows = filterUsage(period);
    const t = sumTotals(rows);
    const prev = period.compare ? sumTotals(filterUsage(period.compare)) : null;
    const months = monthsInRange(period.from, period.to);
    const budget = months.reduce((s, m) => s + getOrgBudget(m, budgetOverrides), 0);
    const trend = seriesBy(getUsage(), 'month').map((p) => ({
      month: p.key, label: monthLabel(p.key), cost: p.cost, budget: getOrgBudget(p.key, budgetOverrides), inPeriod: months.includes(p.key),
    }));
    const providers = groupBy(rows, 'provider');
    const models = groupBy(rows, 'model');
    const departments = groupBy(rows, 'department').map((g) => ({
      ...g,
      budget: months.reduce((s, m) => s + getBudget(g.key as never, m, budgetOverrides), 0),
    }));
    return { rows, t, prev, budget, trend, providers, models, departments };
  }, [period, budgetOverrides]);

  const opps = detectOpportunities();
  const liveOpps = opps.filter((o) => (opp[o.id]?.status ?? 'proposed') !== 'rejected');
  const awaiting = opps.filter((o) => (opp[o.id]?.status ?? 'proposed') === 'proposed').length;
  const identified = liveOpps.reduce((s, o) => s + o.runRate.savings, 0);
  const totals = summary?.data?.totals ?? data.t;
  const previous = summary?.data ? summary.data.previous : data.prev;
  const activeWorkloads = summary?.data?.activeWorkloads ?? new Set(data.rows.map((row) => row.workloadId)).size;
  const utilisation = data.budget ? totals.cost / data.budget : 0;

  const currentMonthRows = filterUsage({ from: `${CURRENT_MONTH}-01`, to: `${CURRENT_MONTH}-30` });
  const warnings = DEPARTMENTS.map((d) => {
    const spent = currentMonthRows.filter((r) => r.department === d.id).reduce((s, r) => s + r.cost, 0);
    const b = getBudget(d.id, CURRENT_MONTH, budgetOverrides);
    return { id: d.id, name: d.name, spent, budget: b, util: b ? spent / b : 0 };
  }).filter((w) => w.util >= 0.9).sort((a, b) => b.util - a.util);

  const activity = agentActivity().slice(0, 6);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Executive overview"
        description={`AI expenditure, output and budget position for ${period.label.toLowerCase().startsWith('year') || period.label.startsWith('Last') ? period.label.toLowerCase() : period.label}.`}
        actions={
          <>
            <DemoTag />
            <Segmented label="Reporting period" value={periodId} options={PERIOD_OPTIONS} onChange={setPeriod} />
          </>
        }
      />
      {!STATIC_DEMO && summary?.error && <p role="alert" className="text-sm text-rose">Server summary unavailable. Showing calculations from the loaded usage records. {summary.error}</p>}
      {!STATIC_DEMO && !summary && <p role="status" className="text-sm text-muted">Loading server summary…</p>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi
          label="Total AI expenditure"
          icon={<Wallet size={15} />}
          accent="electric"
          value={usd(totals.cost)}
          foot={previous && period.compare ? <span className="flex items-center gap-1.5"><Delta value={pctChange(totals.cost, previous.cost)} /> vs {period.compare.label}</span> : `${num(totals.requests)} API requests`}
        />
        <Kpi
          label="AI tasks completed"
          icon={<ListChecks size={15} />}
          accent="cyan"
          value={compact(totals.tasks, 2)}
          foot={`Across ${activeWorkloads} active workloads`}
        />
        <Kpi
          label="Average cost per task"
          icon={<Coins size={15} />}
          value={usd(costPerTask(totals), 4)}
          foot={previous && period.compare ? <span className="flex items-center gap-1.5"><Delta value={pctChange(costPerTask(totals), costPerTask(previous))} /> vs {period.compare.label}</span> : 'Spend divided by completed tasks'}
        />
        <Kpi
          label="Savings identified"
          icon={<Sparkles size={15} />}
          accent="emerald"
          value={<span className="text-emerald">{usd(identified)}<span className="ml-1 text-[14px] font-medium text-muted">/mo</span></span>}
          foot={`${awaiting} of ${liveOpps.length} awaiting approval`}
        />
        <Kpi
          label="Budget utilisation"
          icon={<Gauge size={15} />}
          accent={utilisation > 1 ? 'rose' : utilisation > 0.9 ? 'amber' : 'cyan'}
          value={<span className={utilisation > 1 ? 'text-rose' : undefined}>{pct(utilisation)}</span>}
          foot={
            <div className="space-y-1.5">
              <Meter value={utilisation} />
              <div>{usd(totals.cost)} of {usd(data.budget)}</div>
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8">
          <PanelHeader
            title="Monthly AI expenditure"
            subtitle="Actual spend against the approved budget, last 12 months"
            right={<><LegendDot color={SERIES.primary} label="Actual" /><LegendDot color={SERIES.budget} label="Budget" dashed /></>}
          />
          <div className="h-[298px] px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.trend} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...yAxisProps} tickFormatter={(v) => `$${compact(v, 0)}`} />
                <Tooltip
                  cursor={{ fill: 'rgb(148 163 233 / 0.06)' }}
                  content={(p) => (
                    <ChartTooltip
                      {...(p as object)}
                      title={(_, pl) => monthLabel(String(pl[0]?.payload?.month), true)}
                      rows={(pl) => {
                        const d = pl[0].payload as unknown as { cost: number; budget: number };
                        return [
                          { label: 'Actual', value: usd(d.cost), color: SERIES.primary },
                          { label: 'Budget', value: usd(d.budget), color: SERIES.budget },
                          { label: 'Variance', value: `${d.cost > d.budget ? '+' : '−'}${usd(Math.abs(d.cost - d.budget))}` },
                        ];
                      }}
                    />
                  )}
                />
                <Bar dataKey="cost" radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false}>
                  {data.trend.map((d) => (
                    <Cell key={d.month} fill={d.cost > d.budget ? SERIES.alert : SERIES.primary} fillOpacity={d.inPeriod ? 1 : 0.38} />
                  ))}
                </Bar>
                <Line type="step" dataKey="budget" stroke={SERIES.budget} strokeDasharray="4 4" strokeWidth={1.6} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="flex flex-col xl:col-span-4">
          <PanelHeader title="Budget warnings" subtitle={`${monthLabel(CURRENT_MONTH, true)}, departments at 90% or more`} right={<Chip tone="rose">{warnings.filter((w) => w.util > 1).length} over</Chip>} />
          <ul className="flex-1 space-y-3.5 px-5 pb-4">
            {warnings.slice(0, 4).map((w) => (
              <li key={w.id}>
                <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                  <span className="font-medium">{w.name}</span>
                  <span className={`num font-semibold ${w.util > 1 ? 'text-rose' : 'text-amber'}`}>{pct(w.util, 0)}</span>
                </div>
                <Meter value={w.util} />
                <div className="num mt-1 text-[12px] text-muted">{usd(w.spent)} of {usd(w.budget)} budget</div>
              </li>
            ))}
          </ul>
          <Link to="/forecast" className="mx-5 mb-4 flex items-center justify-between rounded-lg border border-line px-3 py-2 text-[12.5px] text-muted hover:text-fg">
            Review budgets and forecast <ChevronRight size={14} aria-hidden />
          </Link>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-12">
        <Panel className="xl:col-span-4">
          <PanelHeader title="Expenditure by provider" subtitle={period.label} />
          <div className="px-5 pb-5">
            <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full">
              {data.providers.map((p) => (
                <div key={p.key} style={{ width: `${p.share * 100}%`, background: PROVIDER_COLOR[p.key as ProviderId] }} title={`${p.label} ${pct(p.share)}`} />
              ))}
            </div>
            <ul className="mt-4 space-y-3">
              {data.providers.map((p) => (
                <li key={p.key} className="flex items-center justify-between text-[13px]">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: PROVIDER_COLOR[p.key as ProviderId] }} aria-hidden />
                    {p.label}
                  </span>
                  <span className="num flex items-baseline gap-3">
                    <span className="text-muted">{pct(p.share)}</span>
                    <span className="w-[68px] text-right font-medium">{usd(p.cost)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <h3 className="mt-5 mb-2 text-[12px] font-medium text-muted">Top models by spend</h3>
            <ul className="space-y-2">
              {data.models.slice(0, 3).map((m) => (
                <li key={m.key} className="flex items-center gap-3 text-[12.5px]">
                  <span className="w-[118px] shrink-0 truncate">{m.label}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <span className="block h-full rounded-full" style={{ width: `${m.share * 100}%`, background: PROVIDER_COLOR[getModel(m.key).provider] }} />
                  </span>
                  <span className="num w-[52px] text-right text-muted">{usd(m.cost)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[12px] text-dim">{num(data.t.requests)} requests, {compact(data.t.inputTokens + data.t.cachedInputTokens + data.t.outputTokens + data.t.reasoningTokens)} tokens</p>
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <PanelHeader title="Expenditure by department" subtitle={period.label} />
          <div className="h-[232px] px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.departments} layout="vertical" margin={{ top: 0, right: 56, left: 8, bottom: 0 }} barCategoryGap={7}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="label" width={142} tickLine={false} axisLine={false} tick={{ fill: '#9aa5c9', fontSize: 12 }} />
                <Tooltip
                  cursor={{ fill: 'rgb(148 163 233 / 0.06)' }}
                  content={(p) => (
                    <ChartTooltip
                      {...(p as object)}
                      rows={(pl) => {
                        const d = pl[0].payload as unknown as { cost: number; budget: number; share: number };
                        return [
                          { label: 'Spend', value: usd(d.cost), color: SERIES.primary },
                          { label: 'Share', value: pct(d.share) },
                          { label: 'Budget', value: usd(d.budget) },
                        ];
                      }}
                    />
                  )}
                />
                <Bar dataKey="cost" fill={SERIES.primary} radius={[0, 4, 4, 0]} isAnimationActive={false}
                  label={{ position: 'right', fill: '#9aa5c9', fontSize: 11.5, formatter: (v: unknown) => usd(Number(v)) }}>
                  {data.departments.map((d) => (
                    <Cell key={d.key} fill={d.cost > d.budget ? SERIES.alert : SERIES.primary} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-2 xl:col-span-4">
          <PanelHeader title="Optimisation opportunities" subtitle="Ranked by monthly saving" right={<Link to="/optimisation" className="text-[12.5px] text-[#8eaaff] hover:underline">Open centre</Link>} />
          <ul className="space-y-1 px-3 pb-3">
            {opps.map((o) => {
              const st = opp[o.id]?.status ?? 'proposed';
              return (
                <li key={o.id}>
                  <Link to={`/optimisation?id=${o.id}`} className="flex items-start justify-between gap-3 rounded-xl px-2 py-2.5 hover:bg-white/[0.04]">
                    <span className="min-w-0">
                      <span className="line-clamp-2 block text-[13px] leading-snug font-medium">{o.title}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-[12px] text-muted">
                        <span className="num">{o.id}</span>
                        <Chip tone={statusTone(st)}>{statusLabel(st)}</Chip>
                      </span>
                    </span>
                    <span className="num shrink-0 text-right text-[13px] font-semibold text-emerald">{usd(o.runRate.savings)}<span className="block text-[11.5px] font-normal text-dim">per month</span></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <Panel>
        <PanelHeader title="AI agent activity" subtitle="Latest runs of the five CAIMEX agents over the dataset" right={<Link to="/agents" className="text-[12.5px] text-[#8eaaff] hover:underline">All agents</Link>} />
        <ul className="grid grid-cols-1 gap-x-6 px-5 pb-4 md:grid-cols-2">
          {activity.map((a) => (
            <li key={a.id} className="flex gap-3 border-t border-line/70 py-3">
              <span className="mt-0.5">{sevIcon[a.severity]}</span>
              <div className="min-w-0">
                <div className="text-[13px] font-medium">{a.title}</div>
                <div className="mt-0.5 text-[12.5px] text-muted">{a.detail}</div>
                <div className="mt-1 text-[11.5px] text-dim">{CAIMEX_AGENTS.find((c) => c.id === a.agentId)!.name}, {fullDayLabel(a.at.slice(0, 10))}</div>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

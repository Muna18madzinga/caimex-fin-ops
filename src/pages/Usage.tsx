import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { PageHeader } from '../components/Shell';
import { Panel, PanelHeader, Segmented, Select, Button, DemoTag, LegendDot, Drawer, Stat, Kpi } from '../components/ui';
import { ChartTooltip } from '../components/charts';
import { PROVIDER_COLOR, SERIES, axisProps, yAxisProps } from '../components/chartTheme';
import { useStore } from '../state/store';
import { filterUsage, getPeriod, groupBy, seriesBy, sumTotals, PERIOD_OPTIONS, pivotCost, cacheRate, totalTokens, pctChange, type UsageFilter } from '../core/analytics';
import { MODELS, PROVIDERS, getModel, priceTokens, type ProviderId } from '../core/data/rateCard';
import { WORKLOADS, getWorkload, getDepartment } from '../core/data/catalog';
import type { UsageRecord } from '../core/data/generator';
import { usd, compact, pct, num, ms, signedPct } from '../core/format';
import { dayLabel, monthLabel, fullDayLabel } from '../core/time';

const PAGE = 12;

export default function Usage() {
  const { period: periodId, setPeriod } = useStore();
  const period = getPeriod(periodId);
  const [providers, setProviders] = useState<ProviderId[]>([]);
  const [model, setModel] = useState('all');
  const [agent, setAgent] = useState('all');
  const [page, setPage] = useState(0);
  const [record, setRecord] = useState<UsageRecord | null>(null);

  const filter: UsageFilter = useMemo(
    () => ({
      from: period.from,
      to: period.to,
      providers: providers.length ? providers : undefined,
      models: model !== 'all' ? [model] : undefined,
      workloads: agent !== 'all' ? [agent] : undefined,
    }),
    [period.from, period.to, providers, model, agent],
  );

  const d = useMemo(() => {
    const rows = filterUsage(filter);
    const t = sumTotals(rows);
    const prev = period.compare ? sumTotals(filterUsage({ ...filter, from: period.compare.from, to: period.compare.to })) : null;
    const unit: 'date' | 'month' = periodId === 'this-month' || periodId === 'last-3-months' ? 'date' : 'month';
    const trend = pivotCost(rows, unit, 'provider').map((r): Record<string, number | string> => ({ ...r, label: unit === 'date' ? dayLabel(String(r.key)) : monthLabel(String(r.key)) }));
    const reqTrend = seriesBy(rows, unit).map((p) => ({ key: p.key, label: unit === 'date' ? dayLabel(p.key) : monthLabel(p.key), requests: p.requests }));
    const models = groupBy(rows, 'model').map((g) => {
      const recs = rows.filter((r) => r.model === g.key);
      const lat = recs.reduce((s, r) => s + r.p50LatencyMs * r.requests, 0) / (g.requests || 1);
      return { ...g, provider: getModel(g.key).provider, latency: lat, per1k: g.requests ? (g.cost / g.requests) * 1000 : 0 };
    });
    const tokenMix = [
      { key: 'Input (uncached)', tokens: t.inputTokens, cost: t.costInput, color: SERIES.input },
      { key: 'Input (cached)', tokens: t.cachedInputTokens, cost: t.costCached, color: SERIES.cached },
      { key: 'Output', tokens: t.outputTokens, cost: t.costOutput, color: SERIES.output },
      { key: 'Reasoning', tokens: t.reasoningTokens, cost: t.costReasoning, color: SERIES.reasoning },
    ];
    const departments = groupBy(rows, 'department');
    const projects = groupBy(rows, 'project');
    const records = [...rows].sort((a, b) => (a.date === b.date ? b.cost - a.cost : a.date < b.date ? 1 : -1));
    return { rows, t, prev, unit, trend, reqTrend, models, tokenMix, departments, projects, records };
  }, [filter, period.compare, periodId]);

  const pages = Math.max(1, Math.ceil(d.records.length / PAGE));
  const pageRows = d.records.slice(page * PAGE, page * PAGE + PAGE);
  const presentProviders = PROVIDERS.filter((p) => d.trend.some((r) => r[p.id] !== undefined));
  const toggleProvider = (id: ProviderId) => {
    setPage(0);
    setProviders((ps) => (ps.includes(id) ? ps.filter((x) => x !== id) : [...ps, id]));
  };
  const resetFilters = () => {
    setProviders([]);
    setModel('all');
    setAgent('all');
    setPage(0);
  };
  const filtered = providers.length > 0 || model !== 'all' || agent !== 'all';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Usage analytics"
        description="Requests, tokens and cost by provider, model, agent, department and project. Every figure is priced from the rate card."
        actions={<DemoTag />}
      />

      <div className="glass flex flex-wrap items-center gap-2.5 rounded-2xl px-4 py-3" role="group" aria-label="Filters">
        <Segmented label="Date range" value={periodId} options={PERIOD_OPTIONS} onChange={(p) => { setPeriod(p); setPage(0); }} size="sm" />
        <span className="mx-1 h-5 w-px bg-line" aria-hidden />
        {PROVIDERS.map((p) => {
          const on = providers.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggleProvider(p.id)}
              className={clsx(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium',
                on ? 'border-electric/50 bg-electric/15 text-fg' : 'border-line text-muted hover:text-fg',
              )}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: PROVIDER_COLOR[p.id] }} aria-hidden />
              {p.name}
            </button>
          );
        })}
        <Select label="Model" value={model} onChange={(v) => { setModel(v); setPage(0); }} options={[{ id: 'all', label: 'All models' }, ...MODELS.map((m) => ({ id: m.id, label: m.name }))]} />
        <Select label="Agent" value={agent} onChange={(v) => { setAgent(v); setPage(0); }} options={[{ id: 'all', label: 'All agents' }, ...WORKLOADS.map((w) => ({ id: w.id, label: w.agentName }))]} />
        <div className="ml-auto flex items-center gap-2">
          <span className="text-[12px] text-dim">{period.from === period.to ? fullDayLabel(period.from) : `${fullDayLabel(period.from)} to ${fullDayLabel(period.to)}`}</span>
          {filtered && <Button size="sm" variant="ghost" onClick={resetFilters}><RotateCcw size={13} aria-hidden /> Clear filters</Button>}
        </div>
      </div>

      {d.rows.length === 0 ? (
        <Panel className="px-6 py-14 text-center">
          <p className="text-[14px] font-medium">No usage matches these filters.</p>
          <p className="mt-1 text-[13px] text-muted">The selected model may not be used by the selected agent or provider. Clear a filter to see results.</p>
          <Button className="mt-4" onClick={resetFilters}>Clear filters</Button>
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi label="Model spend" value={usd(d.t.cost)} accent="electric" foot={d.prev ? `${signedPct(pctChange(d.t.cost, d.prev.cost))} vs ${period.compare!.label}` : `${period.label}`} />
            <Kpi label="API requests" value={compact(d.t.requests, 2)} foot={`${pct(d.t.errors / d.t.requests, 2)} errors, ${compact(d.t.tasks)} tasks`} />
            <Kpi label="Input tokens" value={compact(d.t.inputTokens + d.t.cachedInputTokens)} accent="cyan" foot={`${pct(cacheRate(d.t), 0)} served from prompt cache`} />
            <Kpi label="Output tokens" value={compact(d.t.outputTokens + d.t.reasoningTokens)} foot={d.t.reasoningTokens ? `incl. ${compact(d.t.reasoningTokens)} reasoning tokens` : 'no reasoning tokens'} />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <Panel className="xl:col-span-8">
              <PanelHeader
                title="Spend trend by provider"
                subtitle={d.unit === 'date' ? 'Daily model spend' : 'Monthly model spend'}
                right={presentProviders.map((p) => <LegendDot key={p.id} color={PROVIDER_COLOR[p.id]} label={p.name} />)}
              />
              <div className="h-[250px] px-2 pb-3">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={d.trend} margin={{ top: 6, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" {...axisProps} minTickGap={24} />
                    <YAxis {...yAxisProps} tickFormatter={(v) => usd(v)} />
                    <Tooltip
                      content={(p) => (
                        <ChartTooltip
                          {...(p as object)}
                          title={(_, pl) => (d.unit === 'date' ? fullDayLabel(String(pl[0]?.payload?.key)) : monthLabel(String(pl[0]?.payload?.key), true))}
                          rows={(pl) => {
                            const row = pl[0].payload as unknown as Record<string, number>;
                            const items = presentProviders.map((pr) => ({ label: pr.name, value: usd(row[pr.id] ?? 0), color: PROVIDER_COLOR[pr.id] }));
                            return [...items, { label: 'Total', value: usd(presentProviders.reduce((s, pr) => s + (row[pr.id] ?? 0), 0)) }];
                          }}
                        />
                      )}
                    />
                    {presentProviders.map((p) => (
                      <Area key={p.id} type="monotone" dataKey={p.id} name={p.name} stackId="1" stroke={PROVIDER_COLOR[p.id]} strokeWidth={1.6} fill={PROVIDER_COLOR[p.id]} fillOpacity={0.22} isAnimationActive={false} />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel className="xl:col-span-4">
              <PanelHeader title="Token mix and cost" subtitle="Where token spend goes" />
              <div className="px-5 pb-5">
                <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" aria-label="Cost share by token type">
                  {d.tokenMix.filter((x) => x.cost > 0).map((x) => (
                    <div key={x.key} style={{ width: `${(x.cost / d.t.cost) * 100}%`, background: x.color }} />
                  ))}
                </div>
                <table className="mt-4 w-full text-[12.5px]">
                  <thead>
                    <tr className="text-left text-[11.5px] text-dim">
                      <th className="pb-1.5 font-medium">Token type</th>
                      <th className="pb-1.5 text-right font-medium">Tokens</th>
                      <th className="pb-1.5 text-right font-medium">Cost</th>
                      <th className="pb-1.5 text-right font-medium">Share</th>
                    </tr>
                  </thead>
                  <tbody className="num">
                    {d.tokenMix.map((x) => (
                      <tr key={x.key} className="border-t border-line/70">
                        <td className="py-2"><span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: x.color }} />{x.key}</span></td>
                        <td className="py-2 text-right text-muted">{compact(x.tokens)}</td>
                        <td className="py-2 text-right">{usd(x.cost)}</td>
                        <td className="py-2 text-right text-muted">{pct(x.cost / d.t.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-[12px] text-dim">Reasoning tokens are billed at each model’s output rate. {compact(totalTokens(d.t))} tokens in total.</p>
              </div>
            </Panel>
          </div>

          <Panel>
            <PanelHeader title="Provider and model comparison" subtitle="Unit economics per model for the filtered traffic" />
            <div className="overflow-x-auto px-2 pb-2">
              <table className="w-full min-w-[900px] text-[12.5px]">
                <thead>
                  <tr className="text-left text-[11.5px] text-dim">
                    <th className="px-3 pb-2 font-medium">Model</th>
                    <th className="px-2 pb-2 text-right font-medium">Requests</th>
                    <th className="px-2 pb-2 text-right font-medium">Input tokens</th>
                    <th className="px-2 pb-2 text-right font-medium">Output tokens</th>
                    <th className="px-2 pb-2 text-right font-medium">Reasoning tokens</th>
                    <th className="px-2 pb-2 text-right font-medium">Cost</th>
                    <th className="px-2 pb-2 text-right font-medium">Per 1k requests</th>
                    <th className="px-2 pb-2 text-right font-medium">p50 latency</th>
                    <th className="w-[160px] px-3 pb-2 font-medium">Share of spend</th>
                  </tr>
                </thead>
                <tbody className="num">
                  {d.models.map((m) => (
                    <tr key={m.key} className="border-t border-line/70">
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2 w-2 rounded-full" style={{ background: PROVIDER_COLOR[m.provider] }} aria-hidden />
                          {m.label}
                        </span>
                        <span className="ml-2 text-[11.5px] text-dim">{PROVIDERS.find((p) => p.id === m.provider)!.name}</span>
                      </td>
                      <td className="px-2 py-2 text-right text-muted">{compact(m.requests)}</td>
                      <td className="px-2 py-2 text-right text-muted">{compact(m.inputTokens + m.cachedInputTokens)}</td>
                      <td className="px-2 py-2 text-right text-muted">{compact(m.outputTokens)}</td>
                      <td className="px-2 py-2 text-right text-muted">{m.reasoningTokens ? compact(m.reasoningTokens) : <span className="text-dim">none</span>}</td>
                      <td className="px-2 py-2 text-right font-medium">{usd(m.cost)}</td>
                      <td className="px-2 py-2 text-right text-muted">{usd(m.per1k, m.per1k < 10 ? 2 : 0)}</td>
                      <td className="px-2 py-2 text-right text-muted">{ms(m.latency)}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                            <div className="h-full rounded-full" style={{ width: `${m.share * 100}%`, background: PROVIDER_COLOR[m.provider] }} />
                          </div>
                          <span className="w-11 text-right text-[11.5px] text-muted">{pct(m.share)}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <RankPanel title="Cost per department" rows={d.departments.map((g) => ({ key: g.key, label: g.label, value: g.cost }))} />
            <RankPanel title="Cost per project" rows={d.projects.map((g) => ({ key: g.key, label: g.label, value: g.cost }))} />
            <Panel>
              <PanelHeader title="API requests" subtitle={d.unit === 'date' ? 'Per day' : 'Per month'} />
              <div className="h-[230px] px-2 pb-3">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={d.reqTrend} margin={{ top: 6, right: 14, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" {...axisProps} minTickGap={28} />
                    <YAxis {...yAxisProps} tickFormatter={(v) => compact(v, 0)} width={44} />
                    <Tooltip content={(p) => <ChartTooltip {...(p as object)} format={(v) => num(v)} />} />
                    <Line type="monotone" dataKey="requests" name="Requests" stroke={SERIES.positive} strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <Panel>
            <PanelHeader title="Usage records" subtitle={`${num(d.records.length)} daily agent records. Select a row for its cost breakdown.`} />
            <div className="overflow-x-auto px-2">
              <table className="w-full min-w-[900px] text-[12.5px]">
                <thead>
                  <tr className="text-left text-[11.5px] text-dim">
                    <th className="px-3 pb-2 font-medium">Date</th>
                    <th className="px-2 pb-2 font-medium">Agent</th>
                    <th className="px-2 pb-2 font-medium">Model</th>
                    <th className="px-2 pb-2 text-right font-medium">Requests</th>
                    <th className="px-2 pb-2 text-right font-medium">Input</th>
                    <th className="px-2 pb-2 text-right font-medium">Output</th>
                    <th className="px-2 pb-2 text-right font-medium">Reasoning</th>
                    <th className="px-3 pb-2 text-right font-medium">Cost</th>
                  </tr>
                </thead>
                <tbody className="num">
                  {pageRows.map((r) => (
                    <tr key={r.id} tabIndex={0} onClick={() => setRecord(r)} onKeyDown={(e) => e.key === 'Enter' && setRecord(r)} className="cursor-pointer border-t border-line/70 hover:bg-white/[0.03]">
                      <td className="px-3 py-2 text-muted">{fullDayLabel(r.date)}</td>
                      <td className="px-2 py-2">{getWorkload(r.workloadId).agentName}</td>
                      <td className="px-2 py-2 text-muted">{getModel(r.model).name}</td>
                      <td className="px-2 py-2 text-right text-muted">{num(r.requests)}</td>
                      <td className="px-2 py-2 text-right text-muted">{compact(r.inputTokens + r.cachedInputTokens)}</td>
                      <td className="px-2 py-2 text-right text-muted">{compact(r.outputTokens)}</td>
                      <td className="px-2 py-2 text-right text-muted">{r.reasoningTokens ? compact(r.reasoningTokens) : '0'}</td>
                      <td className="px-3 py-2 text-right font-medium">{usd(r.cost, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between px-5 py-3 text-[12.5px] text-muted">
              <span>Page {page + 1} of {num(pages)}</span>
              <div className="flex gap-2">
                <Button size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={14} aria-hidden /> Previous</Button>
                <Button size="sm" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>Next <ChevronRight size={14} aria-hidden /></Button>
              </div>
            </div>
          </Panel>
        </>
      )}

      <RecordDrawer record={record} onClose={() => setRecord(null)} />
    </div>
  );
}

function RankPanel({ title, rows }: { title: string; rows: { key: string; label: string; value: number }[] }) {
  return (
    <Panel>
      <PanelHeader title={title} />
      <div className="h-[230px] px-2 pb-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows.slice(0, 7)} layout="vertical" margin={{ top: 0, right: 58, left: 4, bottom: 0 }} barCategoryGap={6}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="label" width={140} tickLine={false} axisLine={false} tick={{ fill: '#9aa5c9', fontSize: 11.5 }} />
            <Tooltip cursor={{ fill: 'rgb(148 163 233 / 0.06)' }} content={(p) => <ChartTooltip {...(p as object)} format={(v) => usd(v)} />} />
            <Bar dataKey="value" name="Cost" fill={SERIES.primary} radius={[0, 4, 4, 0]} isAnimationActive={false} label={{ position: 'right', fill: '#9aa5c9', fontSize: 11.5, formatter: (v: unknown) => usd(Number(v)) }}>
              {rows.slice(0, 7).map((r) => <Cell key={r.key} fill={SERIES.primary} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function RecordDrawer({ record, onClose }: { record: UsageRecord | null; onClose: () => void }) {
  if (!record) return null;
  const m = getModel(record.model);
  const w = getWorkload(record.workloadId);
  const recomputed = priceTokens(record.model, record);
  const lines = [
    { label: 'Uncached input', tokens: record.inputTokens, rate: m.inputPerM, cost: record.costInput },
    { label: 'Cached input', tokens: record.cachedInputTokens, rate: m.cachedInputPerM ?? m.inputPerM, cost: record.costCached },
    { label: 'Output', tokens: record.outputTokens, rate: m.outputPerM, cost: record.costOutput },
    { label: 'Reasoning (output rate)', tokens: record.reasoningTokens, rate: m.outputPerM, cost: record.costReasoning },
  ];
  return (
    <Drawer open onClose={onClose} title={`${w.agentName}, ${fullDayLabel(record.date)}`} subtitle={`${getDepartment(w.department).name}, ${w.project}, ${m.name}`}>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat label="Requests" value={num(record.requests)} sub={`${num(record.errors)} errors`} />
        <Stat label="Tasks completed" value={num(record.tasks)} sub={`${w.callsPerTask} call${w.callsPerTask > 1 ? 's' : ''} per task`} />
        <Stat label="p50 latency" value={ms(record.p50LatencyMs)} />
      </div>
      <h3 className="mt-6 mb-2 text-[13px] font-semibold">Cost calculation</h3>
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="text-left text-[11.5px] text-dim">
            <th className="pb-2 font-medium">Component</th>
            <th className="pb-2 text-right font-medium">Tokens</th>
            <th className="pb-2 text-right font-medium">Rate / 1M</th>
            <th className="pb-2 text-right font-medium">Cost</th>
          </tr>
        </thead>
        <tbody className="num">
          {lines.map((l) => (
            <tr key={l.label} className="border-t border-line/70">
              <td className="py-2">{l.label}</td>
              <td className="py-2 text-right text-muted">{num(l.tokens)}</td>
              <td className="py-2 text-right text-muted">${l.rate.toFixed(l.rate < 0.1 ? 3 : 2)}</td>
              <td className="py-2 text-right">{usd(l.cost, 2)}</td>
            </tr>
          ))}
          <tr className="border-t border-line-strong font-semibold">
            <td className="py-2">Total</td>
            <td />
            <td />
            <td className="py-2 text-right">{usd(record.cost, 2)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-[12px] text-muted">
        Recomputed from the rate card: {usd(recomputed.total, 4)}. Per request: {usd(record.cost / record.requests, 5)}. Per task: {usd(record.cost / Math.max(1, record.tasks), 4)}.
      </p>
      <p className="mt-2 text-[12px] text-dim">Record id {record.id}. Demonstration data.</p>
    </Drawer>
  );
}

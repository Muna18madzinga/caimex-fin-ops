import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from 'recharts';
import { ScanSearch, Sparkles, TrendingUp, ShieldCheck, Scale, CircleAlert, TriangleAlert, CircleCheck, Info, ChevronRight } from 'lucide-react';
import { PageHeader } from '../components/Shell';
import { Panel, PanelHeader, Segmented, Chip, DemoTag, Drawer, Stat } from '../components/ui';
import { ChartTooltip } from '../components/charts';
import { PROVIDER_COLOR, SERIES, axisProps, yAxisProps } from '../components/chartTheme';
import { useStore } from '../state/store';
import { getPeriod, PERIOD_OPTIONS, filterUsage, seriesBy, sumTotals, cacheRate } from '../core/analytics';
import { agentActivity, agentRegistry, CAIMEX_AGENTS, type CaimexAgentId, type RegisteredAgent, type Severity } from '../core/agents';
import { getWorkload } from '../core/data/catalog';
import { getModel, type ProviderId } from '../core/data/rateCard';
import { addDays, dayLabel, fullDayLabel } from '../core/time';
import { usd, compact, pct, ms, num } from '../core/format';
import { DATA_END } from '../core/analytics';

const AGENT_ICON: Record<CaimexAgentId, typeof ScanSearch> = {
  'cost-insight': ScanSearch,
  optimisation: Sparkles,
  forecast: TrendingUp,
  'budget-governance': ShieldCheck,
  'roi-intelligence': Scale,
};

const sevIcon: Record<Severity, React.ReactNode> = {
  critical: <CircleAlert size={14} className="text-rose" aria-hidden />,
  warning: <TriangleAlert size={14} className="text-amber" aria-hidden />,
  info: <Info size={14} className="text-[#8eaaff]" aria-hidden />,
  success: <CircleCheck size={14} className="text-emerald" aria-hidden />,
};

export default function Agents() {
  const { period: periodId, setPeriod, events } = useStore();
  const period = getPeriod(periodId);
  const [selected, setSelected] = useState<CaimexAgentId>('cost-insight');
  const [detail, setDetail] = useState<string | null>(null);

  const registry = useMemo(() => agentRegistry(period.from, period.to), [period.from, period.to]);
  const activity = agentActivity();
  const totalCost = registry.reduce((s, r) => s + r.cost, 0);
  const anomalies = registry.filter((r) => r.status === 'cost-anomaly');

  const sessionEvents = events.filter((e) => ['Optimisation Agent', 'Budget Governance Agent'].includes(e.actor));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agent intelligence"
        description="Five CAIMEX agents analyse, forecast and govern the spend of fifteen production agents at Nexus."
        actions={<><DemoTag /><Segmented label="Reporting period" value={periodId} options={PERIOD_OPTIONS} onChange={setPeriod} /></>}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {CAIMEX_AGENTS.map((a) => {
          const Icon = AGENT_ICON[a.id];
          const runs = activity.filter((x) => x.agentId === a.id);
          const last = runs[0];
          const active = selected === a.id;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => setSelected(a.id)}
              aria-pressed={active}
              className={clsx(
                'glass rounded-2xl p-4 text-left transition-colors',
                active ? 'shadow-[inset_0_0_0_1px_rgb(76_125_255/0.6)]' : 'hover:border-line-strong',
              )}
            >
              <div className="flex items-center justify-between">
                <span className={clsx('grid h-8 w-8 place-items-center rounded-lg', active ? 'brand-gradient text-white' : 'bg-electric/12 text-[#8eaaff]')}>
                  <Icon size={16} aria-hidden />
                </span>
                <Chip tone="emerald" icon={<span className="h-1.5 w-1.5 rounded-full bg-emerald" />}>Active</Chip>
              </div>
              <div className="mt-3 text-[13.5px] font-semibold">{a.name}</div>
              <p className="mt-1 line-clamp-3 min-h-[54px] text-[12px] leading-[1.45] text-muted">{a.purpose}</p>
              <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11.5px] text-dim">
                <span>{runs.length} runs logged</span>
                <span>Last {last ? dayLabel(last.at.slice(0, 10)) : 'n/a'}</span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8">
          <PanelHeader
            title="Registered production agents"
            subtitle={`${registry.length} agents, ${usd(totalCost)} model spend, ${period.label}`}
            right={anomalies.length ? <Chip tone="rose" icon={<CircleAlert size={12} />}>{anomalies.length} cost anomalies</Chip> : undefined}
          />
          <div className="overflow-x-auto px-2 pb-2">
            <table className="w-full min-w-[720px] text-[12.5px]">
              <thead>
                <tr className="text-left text-[11.5px] text-dim">
                  <th className="px-3 pb-2 font-medium">Agent</th>
                  <th className="px-2 pb-2 font-medium">Model</th>
                  <th className="px-2 pb-2 text-right font-medium">Input / output cost</th>
                  <th className="px-2 pb-2 text-right font-medium">Total</th>
                  <th className="px-2 pb-2 text-right font-medium">Tasks</th>
                  <th className="px-2 pb-2 text-right font-medium">Cost per task</th>
                  <th className="px-3 pb-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="num">
                {registry.map((r) => (
                  <tr
                    key={r.id}
                    className="cursor-pointer border-t border-line/70 hover:bg-white/[0.03]"
                    onClick={() => setDetail(r.id)}
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && setDetail(r.id)}
                  >
                    <td className="px-3 py-[6px] whitespace-nowrap">
                      <div className="font-medium text-fg">{r.name}</div>
                      <div className="text-[11.5px] text-dim">{r.department}</div>
                    </td>
                    <td className="px-2 py-[6px] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-muted">
                        <span className="h-2 w-2 rounded-full" style={{ background: PROVIDER_COLOR[r.provider as ProviderId] }} aria-hidden />
                        {getModel(r.model).name}
                      </span>
                    </td>
                    <td className="px-2 py-[6px] text-right whitespace-nowrap text-muted">
                      {usd(r.costInput)} / {usd(r.costOutput)}
                      <div className="text-[11px] text-dim">{compact(r.inputTokens + r.cachedInputTokens + r.outputTokens + r.reasoningTokens)} tokens</div>
                    </td>
                    <td className="px-2 py-[6px] text-right font-medium text-fg">{usd(r.cost)}</td>
                    <td className="px-2 py-[6px] text-right text-muted">{compact(r.tasks)}</td>
                    <td className={clsx('px-2 py-[6px] text-right', r.prevCostPerTask && r.costPerTask > r.prevCostPerTask * 1.5 ? 'font-medium text-rose' : 'text-muted')}>
                      {usd(r.costPerTask, r.costPerTask < 0.01 ? 5 : r.costPerTask < 1 ? 3 : 2)}
                    </td>
                    <td className="px-3 py-[6px]">
                      {r.status === 'cost-anomaly' ? <Chip tone="rose">Cost anomaly</Chip> : r.status === 'watch' ? <Chip tone="amber">Optimisable</Chip> : <Chip tone="emerald">Healthy</Chip>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-4">
          <Panel>
            <PanelHeader title="Cost anomalies" subtitle="Unit cost changes the Cost Insight Agent flagged" />
            <ul className="space-y-2 px-4 pb-4">
              {anomalies.length === 0 && <li className="px-1 text-[12.5px] text-muted">No unit-cost anomalies in this period.</li>}
              {anomalies.map((a) => (
                <li key={a.id}>
                  <Link to="/investigation" className="block rounded-xl border border-rose/25 bg-rose/[0.06] px-3.5 py-3 hover:bg-rose/[0.1]">
                    <div className="flex items-center justify-between text-[13px] font-medium">
                      {a.name}
                      <ChevronRight size={14} className="text-muted" aria-hidden />
                    </div>
                    <div className="mt-0.5 text-[12px] text-muted">{a.anomalyNote}</div>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel>
            <PanelHeader title={`${CAIMEX_AGENTS.find((a) => a.id === selected)!.name} activity`} subtitle={CAIMEX_AGENTS.find((a) => a.id === selected)!.schedule} />
            <ol className="max-h-[360px] space-y-0 overflow-y-auto px-5 pb-4">
              {selected === 'optimisation' || selected === 'budget-governance'
                ? sessionEvents
                    .filter((e) => (selected === 'optimisation' ? e.actor === 'Optimisation Agent' : e.actor === 'Budget Governance Agent'))
                    .map((e) => (
                      <li key={e.id} className="relative border-l border-line pb-3.5 pl-4">
                        <span className="absolute top-1 -left-[5px] h-2.5 w-2.5 rounded-full bg-emerald" aria-hidden />
                        <div className="text-[12.5px] font-medium">{e.title}</div>
                        <div className="text-[12px] text-muted">{e.detail}</div>
                        <div className="mt-0.5 text-[11.5px] text-dim">This session</div>
                      </li>
                    ))
                : null}
              {activity
                .filter((x) => x.agentId === selected)
                .slice(0, 12)
                .map((x) => (
                  <li key={x.id} className="relative border-l border-line pb-3.5 pl-4 last:pb-0">
                    <span className="absolute top-0.5 -left-[8px] grid h-4 w-4 place-items-center rounded-full bg-ink-900">{sevIcon[x.severity]}</span>
                    <div className="text-[12.5px] font-medium">{x.title}</div>
                    <div className="text-[12px] text-muted">{x.detail}</div>
                    <div className="mt-0.5 text-[11.5px] text-dim">{fullDayLabel(x.at.slice(0, 10))}, {x.at.slice(11, 16)} UTC</div>
                  </li>
                ))}
            </ol>
          </Panel>
        </div>
      </div>

      <Panel>
        <PanelHeader title="How the CAIMEX agents work" subtitle="Tools each agent can call and what it is allowed to change" />
        <div className="overflow-x-auto px-2 pb-3">
          <table className="w-full min-w-[860px] text-[12.5px]">
            <thead>
              <tr className="text-left text-[11.5px] text-dim">
                <th className="px-3 pb-2 font-medium">Agent</th>
                <th className="px-3 pb-2 font-medium">Tools</th>
                <th className="px-3 pb-2 font-medium">Can act</th>
                <th className="px-3 pb-2 font-medium">Approval</th>
                <th className="px-3 pb-2 font-medium">Schedule</th>
              </tr>
            </thead>
            <tbody>
              {CAIMEX_AGENTS.map((a) => (
                <tr key={a.id} className="border-t border-line/70 align-top">
                  <td className="px-3 py-2.5 font-medium">{a.name}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">{a.tools.map((t) => <code key={t} className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[11.5px] text-muted">{t}</code>)}</div>
                  </td>
                  <td className="px-3 py-2.5 text-muted">{a.canAct}</td>
                  <td className="px-3 py-2.5 text-muted">{a.approval}</td>
                  <td className="px-3 py-2.5 text-muted">{a.schedule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <AgentDrawer id={detail} agent={registry.find((r) => r.id === detail)} onClose={() => setDetail(null)} />
    </div>
  );
}

function AgentDrawer({ id, agent, onClose }: { id: string | null; agent?: RegisteredAgent; onClose: () => void }) {
  const data = useMemo(() => {
    if (!id) return null;
    const from = addDays(DATA_END, -59);
    const rows = filterUsage({ from, to: DATA_END, workloads: [id] });
    const series = seriesBy(rows, 'date').map((p) => ({ date: p.key, cost: p.cost, perReq: p.requests ? p.cost / p.requests : 0 }));
    return { series, t: sumTotals(rows), w: getWorkload(id) };
  }, [id]);
  if (!id || !agent || !data) return null;
  const { w } = data;
  return (
    <Drawer open onClose={onClose} title={agent.name} subtitle={`${agent.department}, ${w.project}. ${w.purpose}`} width={600}>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat label="Model spend" value={usd(agent.cost)} sub="selected period" />
        <Stat label="Requests" value={compact(agent.requests)} sub={`${compact(agent.tasks)} tasks`} />
        <Stat label="p50 latency" value={ms(agent.p50LatencyMs)} sub={`SLA ${ms(w.latencySlaMs)}`} />
        <Stat label="Input tokens" value={compact(agent.inputTokens + agent.cachedInputTokens)} sub={`${pct(cacheRate(data.t), 0)} from cache, 60 days`} />
        <Stat label="Output tokens" value={compact(agent.outputTokens)} sub={agent.reasoningTokens ? `+${compact(agent.reasoningTokens)} reasoning` : 'no reasoning tokens'} />
        <Stat label="Error rate" value={pct(agent.errorRate, 2)} sub={`${pct(agent.acceptance, 0)} accepted first pass`} />
      </div>
      <h3 className="mt-6 mb-2 text-[13px] font-semibold">Daily model spend, last 60 days</h3>
      <div className="h-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data.series} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={SERIES.primary} stopOpacity={0.35} />
                <stop offset="1" stopColor={SERIES.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="date" {...axisProps} tickFormatter={dayLabel} minTickGap={40} />
            <YAxis {...yAxisProps} tickFormatter={(v) => usd(v)} />
            {w.timeline.slice(1).map((t) => <ReferenceLine key={t.from} x={t.from} stroke={SERIES.alert} strokeDasharray="3 3" />)}
            <Tooltip content={(p) => <ChartTooltip {...(p as object)} title={(l) => fullDayLabel(String(l))} format={(v) => usd(v, 2)} />} />
            <Area type="monotone" dataKey="cost" name="Spend" stroke={SERIES.primary} strokeWidth={2} fill="url(#ag)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <h3 className="mt-6 mb-2 text-[13px] font-semibold">Model history</h3>
      <ol className="space-y-2">
        {w.timeline.map((t) => (
          <li key={t.from} className="rounded-xl border border-line px-3.5 py-2.5 text-[12.5px]">
            <div className="flex items-center justify-between">
              <span className="font-medium">{getModel(t.model).name}</span>
              <span className="text-dim">from {fullDayLabel(t.from)}</span>
            </div>
            <div className="num mt-1 text-muted">
              {num(t.inputTokens)} input, {num(t.outputTokens)} output{t.reasoningTokens ? `, ${num(t.reasoningTokens)} reasoning` : ''} tokens per call; {pct(t.cacheShare, 0)} cached
            </div>
            {t.changeNote && <div className="mt-1 text-amber">{t.changeNote}</div>}
          </li>
        ))}
      </ol>
      {agent.anomalyNote && (
        <Link to="/investigation" onClick={onClose} className="mt-5 flex items-center justify-between rounded-xl border border-rose/30 bg-rose/[0.07] px-4 py-3 text-[13px]">
          <span>{agent.anomalyNote}. Open the investigation.</span>
          <ChevronRight size={15} aria-hidden />
        </Link>
      )}
    </Drawer>
  );
}

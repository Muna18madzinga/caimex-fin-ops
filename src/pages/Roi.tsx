import { useMemo } from 'react';
import clsx from 'clsx';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from 'recharts';
import { Ruler, Calculator, TriangleAlert } from 'lucide-react';
import { PageHeader } from '../components/Shell';
import { Panel, PanelHeader, Kpi, Chip, Segmented, DemoTag, LegendDot } from '../components/ui';
import { ChartTooltip } from '../components/charts';
import { SERIES, axisProps, yAxisProps } from '../components/chartTheme';
import { useStore } from '../state/store';
import { STATIC_DEMO } from '../state/api';
import { useServiceData } from '../state/useServiceData';
import { filterUsage, getPeriod, PERIOD_OPTIONS, pctChange, monthsInRange } from '../core/analytics';
import { getUsage } from '../core/data/generator';
import { roiBy, roiSeries, roiTotals, ROI_ASSUMPTIONS } from '../core/roi';
import { VALUE_REALISATION } from '../core/data/catalog';
import { usd, compact, pct, num, signedPct } from '../core/format';
import { monthLabel } from '../core/time';

function Measured() {
  return <Chip tone="cyan" icon={<Ruler size={11} aria-hidden />}>Measured</Chip>;
}
function Estimated() {
  return <Chip tone="violet" icon={<Calculator size={11} aria-hidden />}>Estimated</Chip>;
}

export default function Roi() {
  const { period: periodId, setPeriod } = useStore();
  const period = getPeriod(periodId);
  const serviceRoi = useServiceData<{ organisation: { netValue: number; roi: number | null; value: number } }>(`/roi?period=${periodId}`);

  const d = useMemo(() => {
    const rows = filterUsage(period);
    const t = roiTotals(rows);
    const prev = period.compare ? roiTotals(filterUsage(period.compare)) : null;
    const byDept = roiBy(rows, 'department');
    const byUse = roiBy(rows, 'workloadId').sort((a, b) => b.roi - a.roi);
    const series = roiSeries(getUsage()).map((m) => ({ ...m, label: monthLabel(m.month) }));
    return { t, prev, byDept, byUse, series };
  }, [period]);

  const roi = d.t.operatingCost ? d.t.value / d.t.operatingCost : 0;
  const prevRoi = d.prev && d.prev.operatingCost ? d.prev.value / d.prev.operatingCost : null;
  const falling = d.byUse.filter((r) => r.roi < 3);

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI return on investment"
        description="What AI spend buys. Spend, tasks and acceptance are measured; hours saved and business value are estimates from time-study benchmarks."
        actions={<><DemoTag /><Segmented label="Reporting period" value={periodId} options={PERIOD_OPTIONS} onChange={setPeriod} /></>}
      />
      {!STATIC_DEMO && (
        <Panel>
          <PanelHeader title="Database ROI estimate" subtitle="Estimated from recorded usage and workspace labour assumptions." />
          <div className="px-5 pb-5 text-sm text-muted">
            {serviceRoi?.error ? <p role="alert" className="text-rose">{serviceRoi.error}</p>
              : !serviceRoi?.data ? <p role="status">Loading service ROI…</p>
              : <dl className="grid grid-cols-3 gap-3">
                <div><dt>Gross business value</dt><dd className="text-fg">{usd(serviceRoi.data.organisation.value)}</dd></div>
                <div><dt>Net business value</dt><dd className="text-fg">{usd(serviceRoi.data.organisation.netValue)}</dd></div>
                <div><dt>Return on spend</dt><dd className="text-fg">{serviceRoi.data.organisation.roi === null ? 'Unavailable' : `${serviceRoi.data.organisation.roi.toFixed(1)}×`}</dd></div>
              </dl>}
            <p className="mt-3">The charts below calculate workload and historical breakdowns in this browser from loaded usage.</p>
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label="Operating cost" icon={<Measured />} accent="electric" value={usd(d.t.operatingCost)} foot={`${usd(d.t.modelCost)} model + ${usd(d.t.platformCost)} platform`} />
        <Kpi label="Business value" icon={<Estimated />} accent="emerald" value={<span className="text-emerald">{usd(d.t.value)}</span>} foot={d.prev ? `${signedPct(pctChange(d.t.value, d.prev.value))} vs ${period.compare!.label}` : period.label} />
        <Kpi label="Hours saved" icon={<Estimated />} accent="cyan" value={compact(d.t.hoursSaved, 1)} foot={`About ${num(d.t.hoursSaved / (monthsInRange(period.from, period.to).length * 143))} full-time equivalents`} />
        <Kpi label="Cost per task" icon={<Measured />} value={usd(d.t.operatingCost / d.t.tasks, 4)} foot={`${compact(d.t.tasks, 2)} tasks completed`} />
        <Kpi label="Return on spend" icon={<Estimated />} accent={prevRoi !== null && roi < prevRoi ? 'amber' : 'emerald'} value={`${roi.toFixed(1)}×`} foot={prevRoi !== null ? `${prevRoi.toFixed(1)}× in ${period.compare!.label}` : 'Value divided by operating cost'} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8">
          <PanelHeader
            title="Operating cost and estimated value"
            subtitle="Monthly, last 12 months"
            right={<><LegendDot color={SERIES.primary} label="Operating cost (measured)" /><LegendDot color={SERIES.savings} label="Estimated value" /></>}
          />
          <div className="h-[270px] px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={d.series} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...yAxisProps} tickFormatter={(v) => usd(v)} />
                <Tooltip
                  content={(p) => (
                    <ChartTooltip
                      {...(p as object)}
                      title={(_, pl) => monthLabel(String(pl[0]?.payload?.month), true)}
                      rows={(pl) => {
                        const m = pl[0].payload as unknown as (typeof d.series)[number];
                        return [
                          { label: 'Model spend', value: usd(m.modelCost), color: SERIES.primary },
                          { label: 'Platform cost', value: usd(m.platformCost) },
                          { label: 'Estimated value', value: usd(m.value), color: SERIES.savings },
                          { label: 'ROI', value: `${m.roi.toFixed(1)}×` },
                        ];
                      }}
                    />
                  )}
                />
                <Bar dataKey="operatingCost" fill={SERIES.primary} radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false} />
                <Line type="monotone" dataKey="value" stroke={SERIES.savings} strokeWidth={2.4} dot={{ r: 3, fill: SERIES.savings, strokeWidth: 0 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <PanelHeader title="ROI by department" subtitle={`Estimated value ÷ operating cost, ${period.label}`} />
          <div className="h-[270px] px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.byDept.slice().sort((a, b) => b.roi - a.roi)} layout="vertical" margin={{ top: 0, right: 46, left: 4, bottom: 0 }} barCategoryGap={7}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="label" width={142} tickLine={false} axisLine={false} tick={{ fill: '#9aa5c9', fontSize: 12 }} />
                <ReferenceLine x={1} stroke="rgb(148 163 233 / 0.3)" />
                <Tooltip
                  cursor={{ fill: 'rgb(148 163 233 / 0.06)' }}
                  content={(p) => (
                    <ChartTooltip
                      {...(p as object)}
                      rows={(pl) => {
                        const r = pl[0].payload as unknown as (typeof d.byDept)[number];
                        return [
                          { label: 'Operating cost', value: usd(r.operatingCost) },
                          { label: 'Estimated value', value: usd(r.value), color: SERIES.savings },
                          { label: 'Hours saved', value: num(r.hoursSaved) },
                          { label: 'ROI', value: `${r.roi.toFixed(1)}×` },
                        ];
                      }}
                    />
                  )}
                />
                <Bar dataKey="roi" radius={[0, 4, 4, 0]} isAnimationActive={false} label={{ position: 'right', fill: '#9aa5c9', fontSize: 11.5, formatter: (v: unknown) => `${Number(v).toFixed(1)}×` }}>
                  {d.byDept.slice().sort((a, b) => b.roi - a.roi).map((r) => <Cell key={r.key} fill={r.roi < 3 ? SERIES.alert : SERIES.savings} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel>
        <PanelHeader
          title="ROI by use case"
          subtitle="Sorted by return. Cost and tasks are measured; hours and value are estimated."
          right={falling.length ? <Chip tone="amber" icon={<TriangleAlert size={12} aria-hidden />}>{falling.length} below 3×</Chip> : undefined}
        />
        <div className="overflow-x-auto px-2 pb-2">
          <table className="w-full min-w-[980px] text-[12.5px]">
            <thead>
              <tr className="text-left text-[11.5px] text-dim">
                <th className="px-3 pb-2 font-medium">Use case</th>
                <th className="px-2 pb-2 text-right font-medium">Operating cost</th>
                <th className="px-2 pb-2 text-right font-medium">Tasks</th>
                <th className="px-2 pb-2 text-right font-medium">Cost / task</th>
                <th className="px-2 pb-2 text-right font-medium">First-pass accepted</th>
                <th className="px-2 pb-2 text-right font-medium">Hours saved</th>
                <th className="px-2 pb-2 text-right font-medium">Estimated value</th>
                <th className="w-[170px] px-3 pb-2 font-medium">ROI</th>
              </tr>
              <tr className="text-[10.5px] text-dim">
                <th />
                <th className="px-2 pb-1.5 text-right font-normal text-cyan/80">measured</th>
                <th className="px-2 pb-1.5 text-right font-normal text-cyan/80">measured</th>
                <th className="px-2 pb-1.5 text-right font-normal text-cyan/80">measured</th>
                <th className="px-2 pb-1.5 text-right font-normal text-cyan/80">measured</th>
                <th className="px-2 pb-1.5 text-right font-normal text-[#b9a5ff]">estimated</th>
                <th className="px-2 pb-1.5 text-right font-normal text-[#b9a5ff]">estimated</th>
                <th className="px-3 pb-1.5 font-normal text-[#b9a5ff]">estimated</th>
              </tr>
            </thead>
            <tbody className="num">
              {d.byUse.map((r) => {
                const max = Math.max(...d.byUse.map((x) => x.roi));
                return (
                  <tr key={r.key} className="border-t border-line/70">
                    <td className="px-3 py-2">
                      <div className="font-medium">{r.label}</div>
                      <div className="text-[11.5px] text-dim">{r.sublabel}</div>
                    </td>
                    <td className="px-2 py-2 text-right">{usd(r.operatingCost)}</td>
                    <td className="px-2 py-2 text-right text-muted">{compact(r.tasks)}</td>
                    <td className="px-2 py-2 text-right text-muted">{usd(r.costPerTask, r.costPerTask < 0.1 ? 4 : 2)}</td>
                    <td className="px-2 py-2 text-right text-muted">{pct(r.acceptance, 0)}</td>
                    <td className="px-2 py-2 text-right text-muted">{compact(r.hoursSaved)}</td>
                    <td className="px-2 py-2 text-right">{usd(r.value)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                          <div className={clsx('h-full rounded-full', r.roi < 3 ? 'bg-rose' : 'bg-emerald')} style={{ width: `${(r.roi / max) * 100}%` }} />
                        </div>
                        <span className={clsx('w-11 text-right font-medium', r.roi < 3 ? 'text-rose' : 'text-fg')}>{r.roi.toFixed(1)}×</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-6">
          <PanelHeader title="Productivity" subtitle="Completed tasks (measured) and hours saved (estimated) per month" />
          <div className="h-[240px] px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.series} margin={{ top: 6, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...yAxisProps} tickFormatter={(v) => compact(v, 0)} />
                <Tooltip cursor={{ fill: 'rgb(148 163 233 / 0.06)' }} content={(p) => <ChartTooltip {...(p as object)} title={(_, pl) => monthLabel(String(pl[0]?.payload?.month), true)} format={(v) => num(v)} />} />
                <Bar dataKey="hoursSaved" name="Hours saved" fill={SERIES.positive} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel className="xl:col-span-6">
          <PanelHeader title="Value model assumptions" subtitle={`Benchmarks per task. ${pct(VALUE_REALISATION, 0)} of saved time is counted as realised capacity.`} />
          <div className="max-h-[240px] overflow-y-auto px-2 pb-2">
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-panel">
                <tr className="text-left text-[11px] text-dim">
                  <th className="px-3 pb-1.5 font-medium">Agent</th>
                  <th className="px-2 pb-1.5 text-right font-medium">Minutes / task</th>
                  <th className="px-2 pb-1.5 text-right font-medium">Labour rate</th>
                  <th className="px-3 pb-1.5 text-right font-medium">Platform / month</th>
                </tr>
              </thead>
              <tbody className="num">
                {ROI_ASSUMPTIONS.map((a) => (
                  <tr key={a.workloadId} className="border-t border-line/70">
                    <td className="px-3 py-1.5">{a.agentName}</td>
                    <td className="px-2 py-1.5 text-right text-muted">{a.minutesSavedPerTask < 1 ? `${Math.round(a.minutesSavedPerTask * 60)} s` : a.minutesSavedPerTask}</td>
                    <td className="px-2 py-1.5 text-right text-muted">${a.hourlyRate}/h</td>
                    <td className="px-3 py-1.5 text-right text-muted">{usd(a.platformMonthlyCost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from 'recharts';
import {
  Play, ScanSearch, Sparkles, TrendingUp, ShieldCheck, CircleCheck, LoaderCircle, Lock, FlaskConical, Send, Bot, CircleAlert, RotateCcw, Check, X,
} from 'lucide-react';
import { PageHeader } from '../components/Shell';
import { Panel, PanelHeader, Button, Chip, Select, Stat, DemoTag, LegendDot } from '../components/ui';
import { ChartTooltip } from '../components/charts';
import { SERIES, axisProps, yAxisProps, PROVIDER_COLOR } from '../components/chartTheme';
import { useStore, CURRENT_USER, DEFAULT_PROMPT } from '../state/store';
import { api, errorMessage, requestJson, STATIC_DEMO } from '../state/api';
import { investigateMonth } from '../core/investigation';
import { getModel } from '../core/data/rateCard';
import { getDepartment, getWorkload, EVAL_SUITES, TRIAGE_ESCALATION } from '../core/data/catalog';
import { usd, pct, ms, signedPct, num } from '../core/format';
import { dayLabel, fullDayLabel, monthLabel } from '../core/time';
import type { AiStatus, AskResponse } from '../core/ai/types';
import { ANALYSIS_STAGES, type InvestigationRun } from '../state/investigation';

type StepKind = 'computed' | 'estimate' | 'proposed' | 'approval' | 'executed' | 'simulated';

const KIND_LABEL: Record<StepKind, { label: string; tone: 'neutral' | 'cyan' | 'violet' | 'amber' | 'emerald' | 'electric' }> = {
  computed: { label: 'Computed from usage', tone: 'neutral' },
  estimate: { label: 'Estimate', tone: 'violet' },
  proposed: { label: 'Proposed', tone: 'amber' },
  approval: { label: 'Human decision', tone: 'electric' },
  executed: { label: 'Executed in sandbox', tone: 'cyan' },
  simulated: { label: 'Simulated replay', tone: 'violet' },
};

const STEP_AGENT = ['Cost Insight Agent', 'Cost Insight Agent', 'Cost Insight Agent', 'Optimisation Agent', 'Forecast Agent', 'Optimisation Agent', 'Budget Governance Agent', 'Budget Governance Agent', 'Optimisation Agent'];
const STEP_ICON = [ScanSearch, ScanSearch, ScanSearch, Sparkles, TrendingUp, Sparkles, ShieldCheck, Lock, FlaskConical];

export default function Investigation() {
  return STATIC_DEMO ? <DemoInvestigation /> : <ConnectedInvestigation />;
}

function ConnectedInvestigation() {
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [month, setMonth] = useState('2026-11');
  const [result, setResult] = useState<InvestigationRun>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy || !prompt.trim()) return;
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      setResult(await api<InvestigationRun>('/investigations', { method: 'POST', body: { month, prompt } }));
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  const report = result?.report;
  return (
    <div className="space-y-5">
      <PageHeader title="Autonomous cost investigation" description="Compare monthly expenditure, inspect anomalies and review the supporting evidence." />
      <Panel className="p-5">
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void run(); }}>
          <label className="block text-sm text-muted">
            Investigation prompt
            <textarea required maxLength={2000} rows={2} value={prompt} onChange={(event) => setPrompt(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-fg" />
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-muted">
              Month to investigate
              <input type="month" required value={month} onChange={(event) => setMonth(event.target.value)}
                className="ml-2 rounded-lg border border-line bg-ink-900 px-2 py-1.5 text-fg" />
            </label>
            <Button variant="primary" type="submit" disabled={busy || !prompt.trim() || !month}>
              {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Play size={14} aria-hidden />}
              {busy ? 'Investigating…' : 'Run investigation'}
            </Button>
          </div>
        </form>
        {busy && <p role="status" className="mt-3 text-sm text-muted">The service is analysing and saving this run.</p>}
        {error && <p role="alert" className="mt-3 text-sm text-rose">{error}</p>}
      </Panel>
      {result && report && (
        <div className="grid gap-4 xl:grid-cols-12">
          <Panel className="xl:col-span-4">
            <PanelHeader title="Completed stages" subtitle={report.method} />
            <ol className="space-y-3 px-5 pb-5 text-sm">
              {report.stages.map((stage) => <li key={stage} className="flex items-center gap-2"><Check size={15} className="text-emerald" aria-hidden />{ANALYSIS_STAGES[stage] ?? stage.replaceAll('_', ' ')}</li>)}
            </ol>
          </Panel>
          <Panel className="xl:col-span-8">
            <PanelHeader title={`Investigation for ${monthLabel(result.month, true)}`} subtitle={`Run ${result.id} · ${num(report.evidence.length)} usage records analysed`} />
            <div className="space-y-4 px-5 pb-5 text-sm">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Period spend" value={usd(report.total)} />
                <Stat label="Previous spend" value={usd(report.prevTotal)} />
                <Stat label="Change" value={report.changePct === null ? usd(report.change) : signedPct(report.changePct)} />
                <Stat label="Anomalous days" value={num(report.anomalies.length)} />
              </div>
              <h3 className="font-semibold">Largest cost increases</h3>
              {report.contributions.filter((driver) => driver.delta > 0).length ? (
                <ul>{report.contributions.filter((driver) => driver.delta > 0).slice(0, 5).map((driver) => (
                  <li className="flex justify-between gap-2 border-t border-line py-2" key={driver.workloadId}>
                    <span>{driver.workloadId}</span><span>{usd(driver.delta)}</span>
                  </li>
                ))}</ul>
              ) : <p className="text-muted">No workload expenditure increased.</p>}
              {report.anomalies.length > 0 && <details>
                <summary className="cursor-pointer font-semibold">Anomaly dates and spending thresholds</summary>
                <ul>{report.anomalies.map((day) => <li key={day.date} className="border-b border-line py-2">{day.date} · {usd(day.cost)} spend · {usd(day.upper)} threshold</li>)}</ul>
              </details>}
              <details><summary className="cursor-pointer font-semibold">Evidence record IDs</summary>
                <ul className="mt-2 max-h-40 overflow-y-auto text-muted">{report.evidence.map((id) => <li key={id}>{id}</li>)}</ul>
              </details>
              {report.proposalIds.length > 0 && <ul className="space-y-2">
                {report.proposalIds.map((id) => <li key={id}><Link className="text-[#8eaaff] underline" to={`/optimisation?id=${encodeURIComponent(id)}`}>Review proposal {id}</Link></li>)}
              </ul>}
            </div>
          </Panel>
        </div>
      )}
      <AskAgent />
    </div>
  );
}

function DemoInvestigation() {
  const { investigation: inv, setInvestigation, opp, approve, reject, execute, verify, setServiceError, busy } = useStore();
  const report = useMemo(() => investigateMonth(inv.month), [inv.month]);
  const oppIds = useMemo(() => report.opportunities.map((o) => o.id), [report]);
  const [selected, setSelected] = useState(0);
  const [excluded, setExcluded] = useState<string[]>([]);
  const chosen = oppIds.filter((id) => !excluded.includes(id));
  const setChosen = (ids: string[]) => setExcluded(oppIds.filter((id) => !ids.includes(id)));
  const [comment, setComment] = useState('');

  // Staged reveal while the agents work through steps 1–6.
  useEffect(() => {
    if (inv.phase !== 'running' || (!STATIC_DEMO && !inv.runId)) return;
    const t = window.setTimeout(() => {
      if (inv.revealed < 6) {
        setInvestigation({ revealed: inv.revealed + 1 });
        setSelected(inv.revealed);
        return;
      }
      // Decisions already taken in the Optimisation Centre carry over to this run.
      const sts = oppIds.map((id) => opp[id]?.status ?? 'proposed');
      if (sts.some((x) => x === 'executed' || x === 'verified')) {
        setInvestigation({ phase: sts.every((x) => x === 'verified' || x === 'rejected') ? 'verified' : 'executed', revealed: 9 });
        setSelected(8);
      } else if (sts.some((x) => x === 'approved')) {
        setInvestigation({ phase: 'approved', revealed: 8 });
        setSelected(7);
      } else if (sts.length && sts.every((x) => x === 'rejected')) {
        setInvestigation({ phase: 'rejected', revealed: 7 });
        setSelected(6);
      } else {
        setInvestigation({ phase: 'awaiting-approval', revealed: 7 });
        setSelected(6);
      }
    }, 520);
    return () => window.clearTimeout(t);
  }, [inv.phase, inv.revealed, inv.runId, setInvestigation, oppIds, opp]);

  // Verification runs automatically after a sandbox execution.
  useEffect(() => {
    if (inv.phase !== 'executed' || !STATIC_DEMO) return;
    const t = window.setTimeout(async () => {
      for (const id of oppIds) if (opp[id]?.status === 'executed' && !await verify(id)) return;
      setInvestigation({ phase: 'verified', revealed: 9 });
      setSelected(8);
    }, 700);
    return () => window.clearTimeout(t);
  }, [inv.phase, oppIds, opp, verify, setInvestigation]);

  const run = async () => {
    setServiceError('');
    setInvestigation({ phase: 'running', revealed: 0, runAt: new Date().toISOString(), runId: undefined });
    setSelected(0);
    if (STATIC_DEMO) return;
    try {
      const result = await api<{ id: number | string; createdAt: string }>('/investigations', {
        method: 'POST', body: { month: inv.month, prompt: inv.prompt },
      });
      setInvestigation({ runId: String(result.id), runAt: result.createdAt });
    } catch (error) {
      setInvestigation({ phase: 'idle', revealed: 0 });
      setServiceError(errorMessage(error));
    }
  };
  const restart = () => setInvestigation({ phase: 'idle', revealed: 0, runId: undefined });

  const approvedIds = oppIds.filter((id) => ['approved', 'executed', 'verified'].includes(opp[id]?.status ?? ''));
  const decisionMade = approvedIds.length > 0 || oppIds.every((id) => opp[id]?.status === 'rejected');

  const onApprove = async () => {
    if (busy) return;
    for (const id of chosen) if ((opp[id]?.status ?? 'proposed') === 'proposed' && !await approve(id, comment || undefined)) return;
    for (const id of oppIds) {
      if (!chosen.includes(id) && (opp[id]?.status ?? 'proposed') === 'proposed' &&
        !await reject(id, comment || 'Not selected in investigation')) return;
    }
    setInvestigation({ phase: 'approved', revealed: 8 });
    setSelected(7);
  };
  const onReject = async () => {
    if (busy) return;
    for (const id of oppIds) {
      if ((opp[id]?.status ?? 'proposed') === 'proposed' && !await reject(id, comment || 'Rejected during investigation')) return;
    }
    setInvestigation({ phase: 'rejected', revealed: 7 });
  };
  const onExecute = async () => {
    if (busy) return;
    for (const id of oppIds) if (opp[id]?.status === 'approved' && !await execute(id)) return;
    setInvestigation({ phase: 'executed', revealed: 9 });
    setSelected(8);
  };

  const primary = report.findings[0];
  const top = report.contributions[0];
  const verifiedReplays = oppIds.map((id) => opp[id]?.replay).filter(Boolean);
  const replaySavings = verifiedReplays.reduce((s, r) => s + (r?.savings ?? 0), 0);

  const steps: { title: string; summary: string; kind: StepKind }[] = [
    {
      title: 'Expenditure anomaly detected',
      summary: report.anomalyStart
        ? `${monthLabel(report.month, true)} spend ${signedPct(report.changePct)} vs ${monthLabel(report.prevMonth)}. Daily spend left the expected range on ${fullDayLabel(report.anomalyStart)} and stayed out for ${report.anomalousDays} days.`
        : `${monthLabel(report.month, true)} spend ${signedPct(report.changePct)} vs ${monthLabel(report.prevMonth)}. No day fell outside the expected range.`,
      kind: 'computed',
    },
    {
      title: 'Change attributed to agents',
      summary: top ? `${top.agentName} accounts for ${pct(top.shareOfDelta, 0)} of the ${usd(Math.abs(report.change))} change${report.contributions[1] ? `; ${report.contributions[1].agentName} ${pct(report.contributions[1].shareOfDelta, 0)}` : ''}.` : 'No workload contributions are available.',
      kind: 'computed',
    },
    {
      title: 'Expensive model usage identified',
      summary: primary
        ? `${primary.agentName} moved from ${getModel(primary.prevModel).name} to ${getModel(primary.nextModel).name} on ${fullDayLabel(primary.changeDate)}. Cost per request rose ${primary.multiplier.toFixed(0)}×.`
        : 'No configuration change explains the movement.',
      kind: 'computed',
    },
    {
      title: 'Alternative models analysed',
      summary: `${report.alternatives.length} candidates scored on cost, accuracy, latency and task complexity. ${report.alternatives.filter((a) => a.verdict === 'rejected').length} fail the quality floor.`,
      kind: 'computed',
    },
    {
      title: 'Savings estimated',
      summary: `${usd(report.monthlySavings)} a month at current volume. ${monthLabel(report.nextMonth, true)} forecast falls from ${usd(report.nextMonthForecast)} to ${usd(report.nextMonthForecastOptimised)}.`,
      kind: 'estimate',
    },
    {
      title: 'Recommendation with evidence',
      summary: report.opportunities.map((o) => o.title).join('. ') + '.',
      kind: 'proposed',
    },
    {
      title: 'Human approval',
      summary: decisionMade
        ? approvedIds.length
          ? `Approved by ${CURRENT_USER.name} (${CURRENT_USER.role}): ${approvedIds.join(', ')}.`
          : 'Rejected. No change will be made.'
        : `Waiting for ${CURRENT_USER.role}. Policy changes are blocked until approved.`,
      kind: 'approval',
    },
    {
      title: 'Optimisation executed',
      summary: oppIds.some((id) => ['executed', 'verified'].includes(opp[id]?.status ?? ''))
        ? 'Routing policies written to the CAIMEX sandbox policy engine. No provider configuration was changed.'
        : 'Ready to write approved policies to the sandbox policy engine.',
      kind: 'executed',
    },
    {
      title: 'Outcome verified',
      summary: verifiedReplays.length
        ? `Replayed ${verifiedReplays[0]!.days} days of real traffic under the new policies: ${usd(replaySavings)} lower cost, quality floor held.`
        : 'Replays the month’s traffic under the approved policies and checks quality and latency guardrails.',
      kind: 'simulated',
    },
  ];

  const stepState = (i: number): 'pending' | 'running' | 'done' | 'awaiting' => {
    if (inv.phase === 'idle') return 'pending';
    if (i < inv.revealed) {
      if (i === 6 && inv.phase === 'awaiting-approval') return 'awaiting';
      if (i === 7 && inv.phase === 'approved') return 'awaiting';
      return 'done';
    }
    if (i === inv.revealed && inv.phase === 'running') return 'running';
    return 'pending';
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Autonomous cost investigation"
        description="Ask CAIMEX to explain a change in spend. Agents compute every step from usage records; consequential changes wait for your approval."
        actions={<DemoTag />}
      />

      <Panel className="px-5 py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
          <div className="flex flex-1 items-start gap-3">
            <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-electric/60 to-violet/60 text-[11px] font-semibold text-white">{CURRENT_USER.initials}</span>
            <label className="flex-1">
              <span className="sr-only">Instruction</span>
              <textarea
                value={inv.prompt}
                onChange={(e) => setInvestigation({ prompt: e.target.value })}
                rows={2}
                className="w-full resize-none rounded-xl border border-line bg-ink-900/60 px-3.5 py-2.5 text-[14px] leading-snug text-fg outline-none focus:border-electric/60 max-sm:min-h-[112px]"
              />
            </label>
          </div>
          <div className="flex items-center gap-2 lg:pt-1">
            <Select
              label="Month to investigate"
              value={inv.month}
                onChange={(m) => setInvestigation({ month: m, phase: 'idle', revealed: 0, runId: undefined })}
              options={['2026-11', '2026-10', '2026-09'].map((m) => ({ id: m, label: monthLabel(m, true) }))}
            />
            {inv.phase === 'idle' ? (
              <Button variant="primary" onClick={run} disabled={!inv.prompt.trim()}><Play size={14} aria-hidden /> Run investigation</Button>
            ) : (
              <Button variant="secondary" onClick={restart} disabled={inv.phase === 'running'}><RotateCcw size={14} aria-hidden /> New run</Button>
            )}
          </div>
        </div>
        {inv.runId && <p role="status" className="mt-2 text-sm text-muted">Investigation {inv.runId} saved.</p>}
        {inv.prompt !== DEFAULT_PROMPT && inv.phase === 'idle' && (
          <p className="mt-2 pl-11 text-[12px] text-dim">The agents investigate the selected month in the usage data whatever the wording. Ask free-form questions in the agent chat below.</p>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-5">
          <PanelHeader
            title="Investigation timeline"
            subtitle={inv.phase === 'idle' ? 'Run the investigation to start' : `${Math.min(inv.revealed, 9)} of 9 steps${inv.runAt ? `, started ${new Date(inv.runAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
          />
          <ol className="relative px-4 pb-4">
            {steps.map((s, i) => {
              const st = stepState(i);
              const Icon = STEP_ICON[i];
              const clickable = st !== 'pending';
              return (
                <li key={s.title} className="relative pl-10">
                  {i < steps.length - 1 && (
                    <span
                      aria-hidden
                      className={clsx('absolute top-8 bottom-0 left-[19px] w-[2px]', st === 'done' ? 'bg-gradient-to-b from-electric to-violet' : 'bg-line')}
                    />
                  )}
                  <span
                    className={clsx(
                      'absolute top-2.5 left-[8px] grid h-6 w-6 place-items-center rounded-full border',
                      st === 'done' && 'border-transparent bg-electric text-white',
                      st === 'running' && 'border-cyan bg-ink-900 text-cyan pulse-ring',
                      st === 'awaiting' && 'border-amber bg-amber/15 text-amber',
                      st === 'pending' && 'border-line-strong bg-ink-900 text-dim',
                    )}
                  >
                    {st === 'done' ? <Check size={13} strokeWidth={3} aria-hidden /> : st === 'running' ? <LoaderCircle size={13} className="animate-spin" aria-hidden /> : <span className="num text-[10.5px] font-semibold">{i + 1}</span>}
                  </span>
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => setSelected(i)}
                    className={clsx(
                      'mb-0.5 w-full rounded-xl px-3 py-1.5 text-left transition-colors',
                      selected === i && clickable ? 'bg-electric/[0.1] shadow-[inset_0_0_0_1px_rgb(76_125_255/0.4)]' : clickable ? 'hover:bg-white/[0.03]' : 'opacity-55',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold">{s.title}</span>
                      {st !== 'pending' && st !== 'running' && <Chip tone={st === 'awaiting' ? 'amber' : KIND_LABEL[s.kind].tone}>{st === 'awaiting' ? 'Awaiting you' : KIND_LABEL[s.kind].label}</Chip>}
                    </div>
                    {st !== 'pending' && (
                      <p className={clsx('step-in mt-0.5 text-[12px] leading-[1.45] text-muted', selected !== i && 'line-clamp-1')}>{st === 'running' ? 'Working…' : s.summary}</p>
                    )}
                    {st === 'pending' && <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-dim"><Icon size={11} aria-hidden /> {STEP_AGENT[i]}</p>}
                  </button>
                </li>
              );
            })}
          </ol>
        </Panel>

        <div className="xl:col-span-7">
          {inv.phase === 'idle' ? (
            <IdleState onRun={run} month={report.month} />
          ) : (
            <Panel className="min-h-full">
              <PanelHeader
                title={steps[selected].title}
                subtitle={<span className="inline-flex items-center gap-1.5">{(() => { const I = STEP_ICON[selected]; return <I size={13} aria-hidden />; })()} {STEP_AGENT[selected]}</span>}
                right={<Chip tone={KIND_LABEL[steps[selected].kind].tone}>{KIND_LABEL[steps[selected].kind].label}</Chip>}
              />
              <div className="px-5 pb-5">
                {selected === 0 && <AnomalyDetail report={report} />}
                {selected === 1 && <AttributionDetail report={report} />}
                {selected === 2 && <FindingsDetail report={report} />}
                {selected === 3 && <AlternativesDetail report={report} />}
                {selected === 4 && <SavingsDetail report={report} />}
                {selected === 5 && <RecommendationDetail report={report} />}
                {selected === 6 && (
                  <ApprovalDetail
                    report={report}
                    chosen={chosen}
                    setChosen={setChosen}
                    comment={comment}
                    setComment={setComment}
                    onApprove={onApprove}
                    onReject={onReject}
                    decided={decisionMade}
                  />
                )}
                {selected === 7 && <ExecutionDetail report={report} onExecute={onExecute} />}
                {selected === 8 && <VerificationDetail report={report} />}
              </div>
            </Panel>
          )}
        </div>
      </div>

      <AskAgent />
    </div>
  );
}

type Report = ReturnType<typeof investigateMonth>;

function IdleState({ onRun, month }: { onRun: () => void; month: string }) {
  return (
    <Panel className="grid min-h-[520px] place-items-center px-8 text-center">
      <div className="max-w-[440px]">
        <span className="brand-gradient mx-auto grid h-12 w-12 place-items-center rounded-2xl text-white"><ScanSearch size={22} aria-hidden /></span>
        <h2 className="mt-4 text-[17px] font-semibold">Investigate {monthLabel(month, true)}</h2>
        <p className="mt-2 text-[13px] text-muted">
          The Cost Insight, Optimisation and Forecast agents will scan daily spend, attribute the change, test cheaper models against quality floors and estimate savings. Nothing changes until you approve it.
        </p>
        <Button variant="primary" className="mt-5" onClick={onRun}><Play size={14} aria-hidden /> Run investigation</Button>
      </div>
    </Panel>
  );
}

function AnomalyDetail({ report }: { report: Report }) {
  const data = report.daily;
  return (
    <>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat label={monthLabel(report.prevMonth, true)} value={usd(report.prevTotal)} />
        <Stat label={monthLabel(report.month, true)} value={usd(report.total)} />
        <Stat label="Change" value={<span className="text-rose">{signedPct(report.changePct)}</span>} sub={`${usd(report.change)} more`} />
      </div>
      <div className="mt-4 h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="date" {...axisProps} tickFormatter={dayLabel} minTickGap={32} />
            <YAxis {...yAxisProps} tickFormatter={(v) => usd(v)} />
            <Tooltip
              content={(p) => (
                <ChartTooltip
                  {...(p as object)}
                  title={(l) => fullDayLabel(String(l))}
                  rows={(pl) => {
                    const d = pl[0].payload as unknown as (typeof data)[number];
                    return [
                      { label: 'Actual', value: usd(d.cost), color: d.anomalous ? SERIES.alert : SERIES.primary },
                      { label: 'Expected', value: usd(d.expected), color: SERIES.budget },
                      { label: 'Upper bound', value: usd(d.upper) },
                    ];
                  }}
                />
              )}
            />
            <ReferenceLine x={`${report.month}-01`} stroke="rgb(148 163 233 / 0.35)" />
            <Bar dataKey="cost" radius={[3, 3, 0, 0]} maxBarSize={14} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.date} fill={d.anomalous ? SERIES.alert : SERIES.primary} />)}
            </Bar>
            <Line type="step" dataKey="upper" stroke="#f5b23d" strokeDasharray="4 3" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            <Line type="step" dataKey="expected" stroke={SERIES.budget} strokeWidth={1.5} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        <LegendDot color={SERIES.primary} label="Within range" />
        <LegendDot color={SERIES.alert} label="Anomalous day" />
        <LegendDot color={SERIES.budget} label="Expected" />
        <LegendDot color="#f5b23d" label="Upper bound" dashed />
      </div>
      <p className="mt-2 text-[12px] text-muted">
        Expected spend is the mean of the same day type (weekday or weekend) over the 28 days before the month; the upper bound adds three standard deviations.
      </p>
    </>
  );
}

function AttributionDetail({ report }: { report: Report }) {
  const rows = report.contributions.filter((c) => Math.abs(c.delta) > 1).slice(0, 7);
  return (
    <>
      <div className="h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 70, left: 0, bottom: 0 }} barCategoryGap={6}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="agentName" width={170} tickLine={false} axisLine={false} tick={{ fill: '#9aa5c9', fontSize: 12 }} />
            <Tooltip cursor={{ fill: 'rgb(148 163 233 / 0.06)' }} content={(p) => <ChartTooltip {...(p as object)} rows={(pl) => { const c = pl[0].payload as unknown as (typeof rows)[number]; return [{ label: monthLabel(report.prevMonth), value: usd(c.prev) }, { label: monthLabel(report.month), value: usd(c.curr) }, { label: 'Change', value: usd(c.delta) }, { label: 'Share of increase', value: pct(c.shareOfDelta) }]; }} />} />
            <ReferenceLine x={0} stroke="rgb(148 163 233 / 0.3)" />
            <Bar dataKey="delta" radius={[0, 4, 4, 0]} isAnimationActive={false} label={{ position: 'right', fill: '#9aa5c9', fontSize: 11.5, formatter: (v: unknown) => `${Number(v) >= 0 ? '+' : ''}${usd(Number(v))}` }}>
              {rows.map((c) => <Cell key={c.workloadId} fill={c.delta > 0 ? SERIES.alert : SERIES.savings} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <h3 className="mt-3 mb-2 text-[12.5px] font-medium text-muted">By department</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {report.byDepartment.slice(0, 4).map((d) => (
          <div key={d.department} className="rounded-xl border border-line px-3 py-2">
            <div className="text-[12px] text-muted">{d.name}</div>
            <div className={clsx('num text-[14px] font-semibold', d.delta > 0 ? 'text-rose' : 'text-emerald')}>{d.delta >= 0 ? '+' : ''}{usd(d.delta)}</div>
          </div>
        ))}
      </div>
    </>
  );
}

function FindingsDetail({ report }: { report: Report }) {
  return (
    <div className="space-y-3">
      {report.findings.map((f) => (
        <div key={f.workloadId} className="rounded-xl border border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[13.5px] font-semibold">{f.agentName}</div>
              <div className="text-[12px] text-muted">{getDepartment(getWorkload(f.workloadId).department).name}, changed {fullDayLabel(f.changeDate)}</div>
            </div>
            <Chip tone="rose">+{usd(f.deltaInMonth)} this month</Chip>
          </div>
          <table className="mt-3 w-full text-[12.5px]">
            <thead>
              <tr className="text-left text-[11.5px] text-dim">
                <th className="pb-1.5 font-medium">Per request</th>
                <th className="pb-1.5 text-right font-medium">Before</th>
                <th className="pb-1.5 text-right font-medium">After</th>
              </tr>
            </thead>
            <tbody className="num">
              <tr className="border-t border-line/70"><td className="py-1.5">Model</td><td className="py-1.5 text-right">{getModel(f.prevModel).name}</td><td className="py-1.5 text-right text-amber">{getModel(f.nextModel).name}</td></tr>
              <tr className="border-t border-line/70"><td className="py-1.5">Cost</td><td className="py-1.5 text-right">{usd(f.costPerRequestBefore, 5)}</td><td className="py-1.5 text-right text-rose">{usd(f.costPerRequestAfter, f.costPerRequestAfter < 0.1 ? 5 : 3)} ({f.multiplier.toFixed(f.multiplier < 10 ? 1 : 0)}×)</td></tr>
              <tr className="border-t border-line/70"><td className="py-1.5">Input tokens</td><td className="py-1.5 text-right">{num(f.inputBefore)}</td><td className="py-1.5 text-right">{num(f.inputAfter)}</td></tr>
              <tr className="border-t border-line/70"><td className="py-1.5">Reasoning tokens</td><td className="py-1.5 text-right">0</td><td className="py-1.5 text-right">{num(f.reasoningPerRequestAfter)}</td></tr>
              <tr className="border-t border-line/70"><td className="py-1.5">Prompt cache hit rate</td><td className="py-1.5 text-right">{pct(f.cacheBefore, 0)}</td><td className="py-1.5 text-right text-rose">{pct(f.cacheAfter, 0)}</td></tr>
            </tbody>
          </table>
          {f.note && <p className="mt-3 rounded-lg bg-amber/[0.07] px-3 py-2 text-[12px] text-amber">Change log: {f.note}</p>}
        </div>
      ))}
    </div>
  );
}

function AlternativesDetail({ report }: { report: Report }) {
  const wl = report.primaryWorkload ? getWorkload(report.primaryWorkload) : null;
  const suite = EVAL_SUITES.find((s) => s.workloadId === report.primaryWorkload);
  const tiered = report.opportunities.find((o) => o.kind === 'tiered-routing' && o.workloadIds.includes(report.primaryWorkload ?? ''));
  if (!wl || !suite) return <p className="text-[13px] text-muted">No alternatives to analyse for this month.</p>;
  return (
    <>
      <div className="mb-3 grid grid-cols-3 gap-2.5">
        <Stat label="Task complexity" value={<span className="capitalize">{wl.complexity}</span>} sub={wl.useCase} />
        <Stat label="Quality floor" value={pct(suite.threshold, 0)} sub={`${suite.metric}, n=${num(suite.sampleSize)}`} />
        <Stat label="Latency SLA" value={ms(wl.latencySlaMs)} sub="p50, observed in telemetry" />
      </div>
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="text-left text-[11.5px] text-dim">
            <th className="pb-2 font-medium">Model</th>
            <th className="pb-2 text-right font-medium">Per 1k tickets</th>
            <th className="pb-2 text-right font-medium">Monthly</th>
            <th className="pb-2 text-right font-medium">Accuracy</th>
            <th className="pb-2 text-right font-medium">p50</th>
            <th className="pb-2 pl-3 font-medium">Verdict</th>
          </tr>
        </thead>
        <tbody className="num">
          {report.alternatives.map((a) => (
            <tr key={a.model} className={clsx('border-t border-line/70', a.verdict === 'recommended' && 'bg-emerald/[0.06]')}>
              <td className="py-2">
                <span className="inline-flex items-center gap-1.5 font-medium"><span className="h-2 w-2 rounded-full" style={{ background: PROVIDER_COLOR[a.provider] }} />{a.name}</span>
              </td>
              <td className="py-2 text-right">{usd(a.costPer1kRequests, 2)}</td>
              <td className="py-2 text-right">{usd(a.monthlyCost)}</td>
              <td className={clsx('py-2 text-right', a.meetsQuality ? 'text-fg' : 'text-rose')}>{a.score ? pct(a.score) : 'n/a'}</td>
              <td className={clsx('py-2 text-right', a.meetsLatency ? 'text-muted' : 'text-rose')}>{ms(a.latencyMs)}</td>
              <td className="py-2 pl-3">
                {a.verdict === 'current' && <Chip tone="neutral">In production</Chip>}
                {a.verdict === 'recommended' && <Chip tone="emerald">Cheapest viable</Chip>}
                {a.verdict === 'viable' && <Chip tone="cyan">Viable</Chip>}
                {a.verdict === 'rejected' && <Chip tone="rose">Below floor</Chip>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {tiered && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald/35 bg-emerald/[0.07] px-4 py-3 text-[12.5px]">
          <div>
            <div className="font-semibold text-emerald">Recommended policy: tiered routing</div>
            <div className="mt-0.5 text-muted">Claude Haiku 5.5 first; tickets below {TRIAGE_ESCALATION.confidenceThreshold} confidence ({pct(TRIAGE_ESCALATION.escalationShare, 0)}) re-run on Claude Sonnet 5.5.</div>
          </div>
          <div className="num flex gap-5 text-right">
            <div><div className="text-[11px] text-dim">Monthly</div><div className="font-semibold">{usd(tiered.runRate.projected)}</div></div>
            <div><div className="text-[11px] text-dim">Accuracy</div><div className="font-semibold">{pct(TRIAGE_ESCALATION.blendedAccuracy)}</div></div>
          </div>
        </div>
      )}
      <p className="mt-3 text-[12px] text-muted">
        Costs re-price this agent’s last 14 days of real token counts on each model, without extended reasoning and with prompt caching restored. Accuracy comes from the offline evaluation set (demo values).
      </p>
    </>
  );
}

function SavingsDetail({ report }: { report: Report }) {
  const data = [
    { label: `${monthLabel(report.month)} actual`, value: report.total, color: SERIES.primary },
    { label: `${monthLabel(report.nextMonth)} as is`, value: report.nextMonthForecast, color: SERIES.alert },
    { label: `${monthLabel(report.nextMonth)} optimised`, value: report.nextMonthForecastOptimised, color: SERIES.savings },
  ];
  return (
    <>
      <div className="grid grid-cols-3 gap-2.5">
        {report.opportunities.map((o) => (
          <Stat key={o.id} label={o.id} value={<span className="text-emerald">{usd(o.runRate.savings)}</span>} sub={`${usd(o.runRate.current)} → ${usd(o.runRate.projected)} a month`} />
        ))}
        <Stat label="Total" value={<span className="text-emerald">{usd(report.monthlySavings)}</span>} sub="per month at current volume" />
      </div>
      <div className="mt-4 h-[230px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 18, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis {...yAxisProps} tickFormatter={(v) => usd(v)} />
            <Tooltip cursor={{ fill: 'rgb(148 163 233 / 0.06)' }} content={(p) => <ChartTooltip {...(p as object)} format={(v) => usd(v)} />} />
            <Bar dataKey="value" name="Spend" radius={[4, 4, 0, 0]} maxBarSize={70} isAnimationActive={false} label={{ position: 'top', fill: '#e8ecf8', fontSize: 12, formatter: (v: unknown) => usd(Number(v)) }}>
              {data.map((d) => <Cell key={d.label} fill={d.color} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[12px] text-muted">Forecast Agent: each agent’s trailing 14-day run-rate projected with its six-month volume trend. Savings are estimates until verified.</p>
    </>
  );
}

function RecommendationDetail({ report }: { report: Report }) {
  return (
    <div className="space-y-3">
      {report.opportunities.map((o) => (
        <div key={o.id} className="rounded-xl border border-line p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="num text-[11.5px] text-dim">{o.id}</div>
              <div className="text-[14px] font-semibold">{o.title}</div>
            </div>
            <div className="text-right">
              <div className="num text-[16px] font-semibold text-emerald">{usd(o.runRate.savings)}</div>
              <div className="text-[11.5px] text-dim">per month</div>
            </div>
          </div>
          <p className="mt-2 text-[12.5px] text-muted">{o.summary}</p>
          <ul className="mt-2.5 space-y-1 text-[12.5px]">
            {o.evidence.map((e) => (
              <li key={e} className="flex gap-2"><CircleCheck size={13} className="mt-0.5 shrink-0 text-cyan" aria-hidden />{e}</li>
            ))}
          </ul>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-lg bg-white/[0.03] px-3 py-2 text-[12px]"><span className="text-dim">Quality</span><div className="mt-0.5 text-fg">{o.qualityImpact}</div></div>
            <div className="rounded-lg bg-white/[0.03] px-3 py-2 text-[12px]"><span className="text-dim">Risk: {o.risk}</span><div className="mt-0.5 text-fg">{o.riskNotes.join('. ')}.</div></div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ApprovalDetail({
  report, chosen, setChosen, comment, setComment, onApprove, onReject, decided,
}: {
  report: Report; chosen: string[]; setChosen: (v: string[]) => void; comment: string; setComment: (v: string) => void; onApprove: () => void; onReject: () => void; decided: boolean;
}) {
  const opp = useStore((s) => s.opp);
  return (
    <>
      <p className="text-[13px] text-muted">
        The Budget Governance Agent blocks policy changes that alter which model serves production traffic until the {CURRENT_USER.role} approves. Workload owners are notified on approval.
      </p>
      <ul className="mt-3 space-y-2">
        {report.opportunities.map((o) => {
          const st = opp[o.id];
          const pending = st?.status === 'proposed';
          return (
            <li key={o.id} className="flex items-start gap-3 rounded-xl border border-line px-3.5 py-3">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[#4c7dff]"
                checked={pending ? chosen.includes(o.id) : ['approved', 'executed', 'verified'].includes(st?.status ?? '')}
                disabled={!pending}
                onChange={(e) => setChosen(e.target.checked ? [...chosen, o.id] : chosen.filter((x) => x !== o.id))}
                aria-label={`Select ${o.id}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-medium">{o.id}: {o.title}</span>
                  <Chip tone={st?.status === 'proposed' ? 'amber' : st?.status === 'rejected' ? 'rose' : 'emerald'}>{st?.status === 'proposed' ? 'Awaiting approval' : st?.status === 'rejected' ? 'Rejected' : 'Approved'}</Chip>
                </div>
                <div className="mt-0.5 text-[12px] text-muted">{o.action}</div>
                {st?.approvedBy && <div className="mt-1 text-[11.5px] text-dim">{st.status === 'rejected' ? 'Rejected' : 'Approved'} by {st.approvedBy}{st.decidedAt ? `, ${new Date(st.decidedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}{st.comment ? `: “${st.comment}”` : ''}</div>}
              </div>
            </li>
          );
        })}
      </ul>
      {!decided && (
        <>
          <label className="mt-3 block">
            <span className="text-[12px] text-muted">Comment for the audit log (optional)</span>
            <input value={comment} onChange={(e) => setComment(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-line bg-ink-900/60 px-3 text-[13px] outline-none focus:border-electric/60" placeholder="e.g. Approved for the support release on Monday" />
          </label>
          <div className="mt-3 flex gap-2">
            <Button variant="success" onClick={onApprove} disabled={!chosen.length}><Check size={14} aria-hidden /> Approve selected ({chosen.length})</Button>
            <Button variant="danger" onClick={onReject}><X size={14} aria-hidden /> Reject all</Button>
          </div>
        </>
      )}
    </>
  );
}

function ExecutionDetail({ report, onExecute }: { report: Report; onExecute: () => void }) {
  const opp = useStore((s) => s.opp);
  const approved = report.opportunities.filter((o) => opp[o.id]?.status === 'approved');
  const executed = report.opportunities.filter((o) => ['executed', 'verified'].includes(opp[o.id]?.status ?? ''));
  return (
    <>
      <div className="rounded-xl border border-cyan/25 bg-cyan/[0.05] px-4 py-3 text-[12.5px]">
        <div className="flex items-center gap-2 font-medium text-cyan"><Lock size={14} aria-hidden /> Sandbox execution</div>
        <p className="mt-1 text-muted">
          CAIMEX writes the approved routing policies to its own policy engine. No provider account or production gateway is connected in this demo, so no live configuration changes. Connect the Nexus AI gateway to apply policies in production.
        </p>
      </div>
      <ul className="mt-3 space-y-2">
        {report.opportunities.map((o) => {
          const st = opp[o.id];
          return (
            <li key={o.id} className="rounded-xl border border-line px-3.5 py-3 text-[12.5px]">
              <div className="flex items-center justify-between">
                <span className="font-medium">{o.id}: {o.title}</span>
                <Chip tone={st?.status === 'rejected' ? 'rose' : ['executed', 'verified'].includes(st?.status ?? '') ? 'cyan' : 'electric'}>
                  {st?.status === 'rejected' ? 'Not executed' : ['executed', 'verified'].includes(st?.status ?? '') ? 'Executed in sandbox' : 'Ready'}
                </Chip>
              </div>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-ink-950/70 px-3 py-2 text-[11.5px] leading-relaxed text-muted">{JSON.stringify(o.policy, null, 0).replace(/,"/g, ', "')}</pre>
              {st?.executedAt && <div className="mt-1.5 text-[11.5px] text-dim">Written {new Date(st.executedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })} by Budget Governance Agent</div>}
            </li>
          );
        })}
      </ul>
      {approved.length > 0 && executed.length === 0 && (
        <Button variant="primary" className="mt-3" onClick={onExecute}><Play size={14} aria-hidden /> Execute {approved.length} approved {approved.length === 1 ? 'policy' : 'policies'} in sandbox</Button>
      )}
    </>
  );
}

function VerificationDetail({ report }: { report: Report }) {
  const opp = useStore((s) => s.opp);
  const verified = report.opportunities.filter((o) => opp[o.id]?.replay);
  if (!verified.length) return <p className="text-[13px] text-muted">Verification runs after an approved policy is executed.</p>;
  const total = verified.reduce((s, o) => ({ actual: s.actual + opp[o.id]!.replay!.actualCost, replay: s.replay + opp[o.id]!.replay!.replayedCost }), { actual: 0, replay: 0 });
  const chart = verified.map((o) => ({ id: o.id, actual: opp[o.id]!.replay!.actualCost, replay: opp[o.id]!.replay!.replayedCost }));
  return (
    <>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat label="Actual cost of replayed traffic" value={usd(total.actual)} sub={`${verified[0] && opp[verified[0].id]!.replay!.days} days`} />
        <Stat label="Cost under approved policies" value={usd(total.replay)} />
        <Stat label="Verified saving" value={<span className="text-emerald">{usd(total.actual - total.replay)}</span>} sub={pct((total.actual - total.replay) / total.actual) + ' lower'} />
      </div>
      <div className="mt-4 h-[180px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart} margin={{ top: 6, right: 10, left: 0, bottom: 0 }} barGap={4}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="id" {...axisProps} />
            <YAxis {...yAxisProps} tickFormatter={(v) => usd(v)} />
            <Tooltip cursor={{ fill: 'rgb(148 163 233 / 0.06)' }} content={(p) => <ChartTooltip {...(p as object)} format={(v) => usd(v)} />} />
            <Bar dataKey="actual" name="Actual" fill={SERIES.alert} radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false} />
            <Bar dataKey="replay" name="Replayed" fill={SERIES.savings} radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 space-y-1.5 text-[12.5px]">
        {verified.map((o) => {
          const r = opp[o.id]!.replay!;
          return (
            <li key={o.id} className="flex items-start gap-2">
              <CircleCheck size={14} className="mt-0.5 shrink-0 text-emerald" aria-hidden />
              <span><span className="font-medium">{o.id}</span>: {num(r.requests)} requests from {fullDayLabel(r.from)} re-priced, {pct(r.savingsPct)} lower. {o.qualityDelta !== null && o.qualityDelta !== 0 ? `Accuracy change on the eval set ${o.qualityDelta > 0 ? '+' : ''}${o.qualityDelta.toFixed(1)} pts, floor held.` : 'No change to model output.'}</span>
            </li>
          );
        })}
        <li className="flex items-start gap-2 text-muted">
          <FlaskConical size={14} className="mt-0.5 shrink-0 text-[#b9a5ff]" aria-hidden />
          Replay is a simulation on recorded token counts. Production savings are confirmed by the Cost Insight Agent’s next daily scans once the policy is live.
        </li>
      </ul>
    </>
  );
}

function AskAgent() {
  const staticDemo = import.meta.env.VITE_STATIC_DEMO === '1';
  const [status, setStatus] = useState<AiStatus | null | 'offline'>(staticDemo ? 'offline' : null);
  const [q, setQ] = useState('Which agents would breach their December budget if nothing changes?');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<AskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (staticDemo) return;
    let live = true;
    requestJson<AiStatus>('/api/ai/status')
      .then((s) => live && setStatus(s))
      .catch(() => live && setStatus('offline'));
    return () => {
      live = false;
    };
  }, [staticDemo]);

  const ask = async () => {
    setBusy(true);
    setError(null);
    setAnswer(null);
    try {
      const body = await requestJson<AskResponse>('/api/ai/ask', { method: 'POST', body: { question: q } });
      setAnswer(body);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const configured = status && status !== 'offline' && status.configured;
  return (
    <Panel>
      <PanelHeader
        title="Ask the Cost Insight Agent"
        subtitle="Optional model-assisted analysis of the synthetic fixture only. Use the investigation above for database-backed findings."
        right={
          status === null ? null : configured ? (
            <Chip tone="emerald" icon={<Bot size={12} />}>{(status as AiStatus).active!.provider}: {(status as AiStatus).active!.model}</Chip>
          ) : (
            <Chip tone="neutral" icon={<CircleAlert size={12} />}>{staticDemo ? 'Hosted demo, no API server' : status === 'offline' ? 'API server offline' : 'No model provider connected'}</Chip>
          )
        }
      />
      <div className="px-5 pb-5">
        <div className="flex gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && configured && !busy && ask()}
            className="h-10 flex-1 rounded-lg border border-line bg-ink-900/60 px-3 text-[13px] outline-none focus:border-electric/60"
            aria-label="Question for the agent"
          />
          <Button variant="primary" onClick={ask} disabled={!configured || busy || !q.trim()}>
            {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Send size={14} aria-hidden />} Ask
          </Button>
        </div>
        {!configured && status !== null && (
          <p className="mt-2 text-[12px] text-muted">
            {staticDemo ? 'This hosted copy runs entirely in the browser. Run the repository locally with npm run dev, then ' : status === 'offline' ? 'Start the API server with npm run dev:api. ' : ''}{staticDemo ? 'set' : 'Set'} ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY on the API server to enable this. The investigation above does not need a model: its agents compute every step directly.
          </p>
        )}
        {error && <p className="mt-2 text-[12.5px] text-rose">{error}</p>}
        {answer && (
          <div className="mt-3 rounded-xl border border-line p-4">
            <ol className="mb-2 flex flex-wrap gap-1.5">
              {answer.steps.map((s, i) => <li key={i}><code className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[11.5px] text-muted">{s.tool}</code></li>)}
            </ol>
            <p className="text-[13px] whitespace-pre-wrap">{answer.answer}</p>
            <p className="mt-2 text-[11.5px] text-dim">{answer.model}, {num(answer.usage.inputTokens)} input and {num(answer.usage.outputTokens)} output tokens, metered at {usd(answer.usage.estimatedCost, 4)}.</p>
          </div>
        )}
      </div>
    </Panel>
  );
}

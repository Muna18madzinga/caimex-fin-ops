import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import clsx from 'clsx';
import { Check, X, Play, FlaskConical, CircleCheck, ShieldCheck, Gauge, Sparkles, History, Lock } from 'lucide-react';
import { PageHeader } from '../components/Shell';
import { Panel, PanelHeader, Kpi, Chip, Segmented, Button, DemoTag } from '../components/ui';
import { PROVIDER_COLOR } from '../components/chartTheme';
import { statusLabel, statusTone } from '../components/status';
import { useStore, CURRENT_USER, type OppStatus } from '../state/store';
import { detectOpportunities, completedOptimisations, type Opportunity } from '../core/optimisation';
import { getWorkload, getDepartment } from '../core/data/catalog';
import { getModel } from '../core/data/rateCard';
import { usd, pct, ms } from '../core/format';
import { fullDayLabel } from '../core/time';

type FilterId = 'all' | 'open' | 'approved' | 'done' | 'rejected';
const FILTERS: { id: FilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Awaiting' },
  { id: 'approved', label: 'Approved' },
  { id: 'done', label: 'Executed' },
  { id: 'rejected', label: 'Rejected' },
];

const match = (f: FilterId, s: OppStatus) =>
  f === 'all' || (f === 'open' && s === 'proposed') || (f === 'approved' && s === 'approved') || (f === 'done' && (s === 'executed' || s === 'verified')) || (f === 'rejected' && s === 'rejected');

export default function Optimisation() {
  const [params, setParams] = useSearchParams();
  const { opp, events } = useStore();
  const opps = detectOpportunities();
  const [filter, setFilter] = useState<FilterId>('all');
  const selectedId = params.get('id') ?? opps[0].id;
  const selected = opps.find((o) => o.id === selectedId) ?? opps[0];
  const completed = useMemo(() => completedOptimisations(), []);

  const status = (id: string) => opp[id]?.status ?? 'proposed';
  const open = opps.filter((o) => status(o.id) === 'proposed');
  const approved = opps.filter((o) => ['approved', 'executed', 'verified'].includes(status(o.id)));
  const realised = completed.reduce((s, c) => s + c.realisedSavings, 0);
  const visible = opps.filter((o) => match(filter, status(o.id)));

  useEffect(() => {
    if (!params.get('id')) setParams({ id: opps[0].id }, { replace: true });
  }, [params, setParams, opps]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Optimisation centre"
        description="Inefficiencies the agents found, the cheaper alternative for each, what it risks, and the approval trail."
        actions={<DemoTag />}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Awaiting approval" icon={<Sparkles size={15} />} accent="amber" value={<span>{usd(open.reduce((s, o) => s + o.runRate.savings, 0))}<span className="ml-1 text-[14px] font-medium text-muted">/mo</span></span>} foot={`${open.length} proposals`} />
        <Kpi label="Approved or executed" icon={<ShieldCheck size={15} />} accent="emerald" value={<span className="text-emerald">{usd(approved.reduce((s, o) => s + o.runRate.savings, 0))}<span className="ml-1 text-[14px] font-medium text-muted">/mo</span></span>} foot={`${approved.length} of ${opps.length} proposals`} />
        <Kpi label="Realised savings this year" icon={<CircleCheck size={15} />} accent="cyan" value={usd(realised)} foot={`${completed.length} optimisations measured since execution`} />
        <Kpi label="Quality guardrail" icon={<Gauge size={15} />} value="0 breaches" foot="Every proposal meets its eval floor and latency SLA" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4">
          <PanelHeader title="Detected inefficiencies" subtitle="Ranked by monthly saving" />
          <div className="px-4 pb-3">
            <Segmented label="Filter by status" value={filter} options={FILTERS} onChange={setFilter} size="sm" />
          </div>
          <ul className="space-y-1.5 px-3 pb-4">
            {visible.length === 0 && <li className="px-2 py-6 text-center text-[12.5px] text-muted">No proposals with this status.</li>}
            {visible.map((o) => {
              const st = status(o.id);
              const active = o.id === selected.id;
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => setParams({ id: o.id })}
                    aria-current={active}
                    className={clsx('w-full rounded-xl border px-3.5 py-3 text-left transition-colors', active ? 'border-electric/50 bg-electric/[0.09]' : 'border-transparent hover:bg-white/[0.03]')}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[13px] leading-snug font-medium">{o.title}</span>
                      <span className="num shrink-0 text-[13px] font-semibold text-emerald">{usd(o.runRate.savings)}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                      <span className="num">{o.id}</span>
                      <Chip tone={statusTone(st)}>{statusLabel(st)}</Chip>
                      <Chip tone={o.risk === 'low' ? 'neutral' : 'amber'}>{o.risk} risk</Chip>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>

        <div className="xl:col-span-8">
          <OpportunityDetail o={selected} />
        </div>
      </div>

      <Panel>
        <PanelHeader title="Optimisation history" subtitle="Executed changes with savings measured from usage records, plus decisions made in this session" right={<History size={15} className="text-dim" aria-hidden />} />
        <div className="overflow-x-auto px-2 pb-3">
          <table className="w-full min-w-[860px] text-[12.5px]">
            <thead>
              <tr className="text-left text-[11.5px] text-dim">
                <th className="px-3 pb-2 font-medium">Date</th>
                <th className="px-2 pb-2 font-medium">Change</th>
                <th className="px-2 pb-2 font-medium">Model</th>
                <th className="px-2 pb-2 text-right font-medium">Cost per task</th>
                <th className="px-2 pb-2 text-right font-medium">Realised to date</th>
                <th className="px-3 pb-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="num">
              {events.filter((e) => e.kind !== 'budget' && e.kind !== 'investigation').map((e) => (
                <tr key={e.id} className="border-t border-line/70">
                  <td className="px-3 py-2 text-muted">{new Date(e.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="px-2 py-2">{e.title}<div className="text-[11.5px] text-dim">{e.detail}</div></td>
                  <td className="px-2 py-2 text-muted">{e.actor}</td>
                  <td className="px-2 py-2 text-right text-dim">n/a</td>
                  <td className="px-2 py-2 text-right text-dim">pending</td>
                  <td className="px-3 py-2"><Chip tone={e.kind === 'rejection' ? 'rose' : e.kind === 'verification' ? 'emerald' : e.kind === 'execution' ? 'cyan' : 'electric'}>{e.kind === 'approval' ? 'Approved' : e.kind === 'rejection' ? 'Rejected' : e.kind === 'execution' ? 'Executed in sandbox' : 'Verified by replay'}</Chip></td>
                </tr>
              ))}
              {completed.map((c) => (
                <tr key={c.id} className="border-t border-line/70">
                  <td className="px-3 py-2 text-muted">{fullDayLabel(c.executedOn)}</td>
                  <td className="px-2 py-2">{c.id}: {c.title}<div className="text-[11.5px] text-dim">{getWorkload(c.workloadId).agentName}, {getDepartment(getWorkload(c.workloadId).department).name}</div></td>
                  <td className="px-2 py-2 text-muted">{getModel(c.fromModel).name} → {getModel(c.toModel).name}</td>
                  <td className="px-2 py-2 text-right">{usd(c.costPerTaskBefore, 4)} → <span className="text-emerald">{usd(c.costPerTaskAfter, 4)}</span></td>
                  <td className="px-2 py-2 text-right font-medium text-emerald">{usd(c.realisedSavings)}</td>
                  <td className="px-3 py-2"><Chip tone="emerald">Live, measured</Chip></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function OpportunityDetail({ o }: { o: Opportunity }) {
  const { opp, approve, reject, execute, verify } = useStore();
  const st = opp[o.id] ?? { status: 'proposed' as OppStatus };
  const [comment, setComment] = useState('');
  const wl = o.workloadIds.map(getWorkload);
  const stages: { id: OppStatus; label: string }[] = [
    { id: 'proposed', label: 'Proposed' },
    { id: 'approved', label: 'Approved' },
    { id: 'executed', label: 'Executed in sandbox' },
    { id: 'verified', label: 'Verified by replay' },
  ];
  const order = ['proposed', 'approved', 'executed', 'verified'];
  const reached = st.status === 'rejected' ? 0 : order.indexOf(st.status);

  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[12px] text-muted">
            <span className="num">{o.id}</span>
            <span>Detected {fullDayLabel(o.detectedOn)} by the {o.detectedBy}</span>
          </div>
          <h2 className="mt-1 text-[18px] font-semibold tracking-[-0.01em]">{o.title}</h2>
          <p className="mt-1 max-w-[72ch] text-[13px] text-muted">{o.summary}</p>
        </div>
        <Chip tone={statusTone(st.status)}>{statusLabel(st.status)}</Chip>
      </div>

      <div className="grid grid-cols-1 gap-5 px-5 py-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-line px-3.5 py-3">
              <div className="text-[12px] text-muted">Current run-rate</div>
              <div className="num mt-1 text-[17px] font-semibold">{usd(o.runRate.current)}</div>
              <div className="text-[11.5px] text-dim">per month</div>
            </div>
            <div className="rounded-xl border border-line px-3.5 py-3">
              <div className="text-[12px] text-muted">After change</div>
              <div className="num mt-1 text-[17px] font-semibold">{usd(o.runRate.projected)}</div>
              <div className="text-[11.5px] text-dim">per month</div>
            </div>
            <div className="rounded-xl border border-emerald/30 bg-emerald/[0.06] px-3.5 py-3">
              <div className="text-[12px] text-muted">Expected saving</div>
              <div className="num mt-1 text-[17px] font-semibold text-emerald">{usd(o.runRate.savings)}</div>
              <div className="text-[11.5px] text-dim">{pct(o.runRate.savings / o.runRate.current, 0)} lower</div>
            </div>
          </div>

          {o.alternatives && o.alternatives.length > 0 && (
            <div>
              <h3 className="mb-2 text-[12.5px] font-medium text-muted">Alternative model recommendations</h3>
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-left text-[11.5px] text-dim">
                    <th className="pb-1.5 font-medium">Model</th>
                    <th className="px-2 pb-1.5 text-right font-medium">Monthly</th>
                    <th className="px-2 pb-1.5 text-right font-medium">Quality</th>
                    <th className="px-2 pb-1.5 text-right font-medium">p50</th>
                    <th className="pb-1.5 pl-3 font-medium">Assessment</th>
                  </tr>
                </thead>
                <tbody className="num">
                  {o.alternatives.map((a) => (
                    <tr key={a.model} className="border-t border-line/70">
                      <td className="py-1.5 pr-2 whitespace-nowrap"><span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: PROVIDER_COLOR[a.provider] }} />{a.name}</span></td>
                      <td className="px-2 py-1.5 text-right">{usd(a.monthlyCost)}</td>
                      <td className={clsx('px-2 py-1.5 text-right', !a.meetsQuality && 'text-rose')}>{a.score ? pct(a.score) : 'n/a'}</td>
                      <td className="px-2 py-1.5 text-right text-muted">{ms(a.latencyMs)}</td>
                      <td className={clsx('py-1.5 pl-3 text-[12px] whitespace-nowrap', a.verdict === 'recommended' ? 'text-emerald' : 'text-muted')}>{a.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div>
            <h3 className="mb-2 text-[12.5px] font-medium text-muted">Evidence</h3>
            <ul className="space-y-1.5 text-[12.5px]">
              {o.evidence.map((e) => <li key={e} className="flex gap-2"><CircleCheck size={13} className="mt-0.5 shrink-0 text-cyan" aria-hidden />{e}</li>)}
            </ul>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl bg-white/[0.03] px-3.5 py-3 text-[12.5px]">
              <div className="font-medium">Quality considerations</div>
              <p className="mt-1 text-muted">{o.qualityImpact}</p>
            </div>
            <div className="rounded-xl bg-white/[0.03] px-3.5 py-3 text-[12.5px]">
              <div className="flex items-center gap-2 font-medium">Risk assessment <Chip tone={o.risk === 'low' ? 'emerald' : 'amber'}>{o.risk}</Chip></div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">{o.riskNotes.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          </div>
          <p className="text-[12px] text-dim">Applies to {wl.map((w) => w.agentName).join(', ')}.</p>
        </div>

        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-line bg-ink-900/40 p-4">
            <h3 className="text-[13px] font-semibold">Approval workflow</h3>
            <ol className="mt-3 space-y-0">
              {stages.map((s, i) => {
                const done = st.status !== 'rejected' && i <= reached;
                return (
                  <li key={s.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < stages.length - 1 && <span className={clsx('absolute top-6 left-[11px] h-[calc(100%-18px)] w-[2px]', done && i < reached ? 'bg-electric' : 'bg-line')} aria-hidden />}
                    <span className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-full border', done ? 'border-transparent bg-electric text-white' : 'border-line-strong text-dim')}>
                      {done ? <Check size={12} strokeWidth={3} aria-hidden /> : <span className="num text-[10.5px]">{i + 1}</span>}
                    </span>
                    <div className="text-[12.5px]">
                      <div className={done ? 'font-medium' : 'text-muted'}>{s.label}</div>
                      <div className="text-[11.5px] text-dim">
                        {s.id === 'proposed' && `${o.detectedBy}, ${fullDayLabel(o.detectedOn)}`}
                        {s.id === 'approved' && (st.approvedBy && st.status !== 'rejected' ? `${st.approvedBy}` : `Requires ${CURRENT_USER.role}`)}
                        {s.id === 'executed' && (st.executedAt ? 'CAIMEX sandbox policy engine' : 'Sandbox only, no live provider change')}
                        {s.id === 'verified' && (st.replay ? `${pct(st.replay.savingsPct)} lower over ${st.replay.days} days of replayed traffic` : 'Replay on recorded traffic')}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {st.status === 'rejected' && <p className="mt-3 rounded-lg bg-rose/10 px-3 py-2 text-[12px] text-rose">Rejected by {st.approvedBy}{st.comment ? `: “${st.comment}”` : ''}</p>}

            <div className="mt-4 border-t border-line pt-4">
              {st.status === 'proposed' && (
                <>
                  <label className="block text-[12px] text-muted">
                    Comment for the audit log
                    <input value={comment} onChange={(e) => setComment(e.target.value)} className="mt-1 h-8 w-full rounded-lg border border-line bg-ink-900/60 px-2.5 text-[12.5px] text-fg outline-none focus:border-electric/60" placeholder="Optional" />
                  </label>
                  <div className="mt-3 flex gap-2">
                    <Button variant="success" size="sm" onClick={() => approve(o.id, comment || undefined)}><Check size={13} aria-hidden /> Approve</Button>
                    <Button variant="danger" size="sm" onClick={() => reject(o.id, comment || undefined)}><X size={13} aria-hidden /> Reject</Button>
                  </div>
                </>
              )}
              {st.status === 'approved' && (
                <Button variant="primary" size="sm" onClick={() => execute(o.id)}><Play size={13} aria-hidden /> Execute in sandbox</Button>
              )}
              {st.status === 'executed' && (
                <Button variant="secondary" size="sm" onClick={() => verify(o.id)}><FlaskConical size={13} aria-hidden /> Verify by replay</Button>
              )}
              {st.status === 'verified' && st.replay && (
                <div className="text-[12.5px]">
                  <div className="flex items-center gap-1.5 font-medium text-emerald"><CircleCheck size={14} aria-hidden /> {usd(st.replay.savings)} estimated savings over {st.replay.days} replay days</div>
                  <p className="mt-1 text-muted">{usd(st.replay.actualCost)} baseline vs {usd(st.replay.replayedCost)} under the policy. Simulated on synthetic token counts.</p>
                </div>
              )}
              {st.status === 'rejected' && <p className="text-[12px] text-muted">No change will be made. The agent will re-propose if the inefficiency grows by 25%.</p>}
              <p className="mt-3 flex items-start gap-1.5 text-[11.5px] text-dim"><Lock size={12} className="mt-0.5 shrink-0" aria-hidden /> Execution writes to the CAIMEX sandbox policy engine. Production changes need the Nexus AI gateway connection.</p>
            </div>
          </div>
          {o.workloadIds.includes('agt-support-triage') && (
            <Link to="/investigation" className="mt-3 block rounded-xl border border-line px-4 py-3 text-[12.5px] text-muted hover:text-fg">
              Found by the November cost investigation. Open the timeline.
            </Link>
          )}
        </div>
      </div>
    </Panel>
  );
}

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { PageHeader } from '../components/Shell';
import { Button, Panel, PanelHeader } from '../components/ui';
import { api, errorMessage, STATIC_DEMO } from '../state/api';
import { useStore } from '../state/store';
import type { InvestigationRun } from '../state/investigation';
import { usd } from '../core/format';

export default function Reports() {
  const events = useStore((state) => state.events);
  const [runs, setRuns] = useState<InvestigationRun[] | null>(STATIC_DEMO ? [] : null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (STATIC_DEMO) return;
    const controller = new AbortController();
    api<{ items: InvestigationRun[] }>('/investigations', { signal: controller.signal })
      .then((result) => setRuns(result.items))
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(failure));
      });
    return () => controller.abort();
  }, []);

  function download() {
    const blob = new Blob([JSON.stringify({ audit: events, investigations: runs }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'caimex-audit.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Reports & audit" description="Review investigation history, budget updates and optimisation decisions."
        actions={<Button onClick={download} disabled={!events.length && !runs?.length}><Download size={15} aria-hidden /> Export audit</Button>} />
      <Panel>
        <PanelHeader title="Audit history" />
        <div className="overflow-x-auto px-5 pb-5">
          {!events.length ? <p className="text-sm text-muted">No audit events yet.</p> : (
            <table className="w-full text-left text-sm">
              <thead className="text-muted"><tr><th scope="col">Time</th><th scope="col">Actor</th><th scope="col">Action</th><th scope="col">Details</th></tr></thead>
              <tbody>{events.map((event) => (
                <tr key={event.id} className="border-t border-line">
                  <td className="p-2">{new Date(event.at).toLocaleString()}</td><td>{event.actor}</td><td>{event.title}</td><td>{event.detail}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </Panel>
      <Panel>
        <PanelHeader title="Saved investigations" />
        <div className="px-5 pb-5 text-sm text-muted">
          {error ? <p role="alert" className="text-rose">{error}</p>
            : runs === null ? <p role="status">Loading investigations…</p>
            : !runs.length ? <p>{STATIC_DEMO ? 'Investigation history is available in connected mode.' : 'No investigations yet.'}</p>
            : <ul>{runs.map((run) => <li key={run.id} className="border-t border-line py-2">
              <details>
                <summary className="cursor-pointer text-fg">{run.month} · {usd(run.report.total)} · {new Date(run.createdAt).toLocaleString()}</summary>
                <div className="mt-2 space-y-1">
                  <p>Run {run.id}</p>
                  <p>{run.report.contributions.length} cost drivers · {run.report.anomalies.length} anomalous days · {run.report.evidence.length} evidence records</p>
                  {run.report.anomalies.map((day) => <p key={day.date}>{day.date} · {usd(day.cost)} spend · {usd(day.upper)} threshold</p>)}
                </div>
              </details>
            </li>)}</ul>}
        </div>
      </Panel>
    </div>
  );
}

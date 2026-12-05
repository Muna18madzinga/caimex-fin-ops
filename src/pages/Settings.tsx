import { useEffect, useState } from 'react';
import { PageHeader } from '../components/Shell';
import { Chip, Panel, PanelHeader } from '../components/ui';
import { requestJson, STATIC_DEMO } from '../state/api';
import type { AiStatus } from '../core/ai/types';

export default function Settings() {
  const [status, setStatus] = useState<AiStatus | 'unavailable' | null>(STATIC_DEMO ? 'unavailable' : null);

  useEffect(() => {
    if (STATIC_DEMO) return;
    const controller = new AbortController();
    requestJson<AiStatus>('/api/ai/status', { signal: controller.signal })
      .then(setStatus)
      .catch(() => {
        if (!controller.signal.aborted) setStatus('unavailable');
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader title="Settings & integrations" description="Check the workspace connection and configured model providers." />
      <Panel>
        <PanelHeader title="Workspace data" right={<Chip tone="cyan">{STATIC_DEMO ? 'Offline demo' : 'API connected'}</Chip>} />
        <p className="px-5 pb-5 text-sm text-muted">
          {STATIC_DEMO ? 'Synthetic records and demo decisions are loaded in this browser.' : 'Usage and governance state are loaded from the CAIMEX service. Optimisation execution is limited to the sandbox.'}
        </p>
      </Panel>
      <Panel>
        <PanelHeader title="Model providers" />
        <div className="px-5 pb-5 text-sm text-muted">
          {status === null ? <p role="status">Checking providers…</p>
            : status === 'unavailable' ? <p>{STATIC_DEMO ? 'Provider calls are available in connected mode.' : 'Provider status is unavailable. Deterministic investigation remains available.'}</p>
            : <ul>{status.providers.map((provider) => (
              <li key={provider.id} className="flex items-center justify-between border-t border-line py-2">
                <span>{provider.id}</span>
                <Chip tone={provider.configured ? 'emerald' : 'neutral'}>{provider.configured ? provider.model : 'Unconfigured'}</Chip>
              </li>
            ))}</ul>}
        </div>
      </Panel>
    </div>
  );
}

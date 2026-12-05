import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { HashRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { Logo, Shell } from './components/Shell';
import { Button, Panel } from './components/ui';
import { setUsageSnapshot, type UsageRecord } from './core/data/generator';
import { api, errorMessage, setAccessToken, STATIC_DEMO } from './state/api';
import { useStore, type GovernanceState } from './state/store';
import Overview from './pages/Overview';
import Usage from './pages/Usage';
import Agents from './pages/Agents';
import Investigation from './pages/Investigation';
import Optimisation from './pages/Optimisation';
import Forecast from './pages/Forecast';
import Roi from './pages/Roi';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

// The hosted single-file demo keeps routes in memory; the full app uses hash URLs.
const Router = STATIC_DEMO ? MemoryRouter : HashRouter;

function ServiceGate({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [readyAttempt, setReadyAttempt] = useState<number | null>(null);
  const [failure, setFailure] = useState<{ attempt: number; message: string }>();
  const [token, setToken] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      api<{ usage: UsageRecord[]; synthetic: boolean }>('/bootstrap', options),
      api<GovernanceState>('/governance/state', options),
    ]).then(([snapshot, governance]) => {
      if (controller.signal.aborted) return;
      setUsageSnapshot(snapshot.usage);
      useStore.setState(governance);
      setReadyAttempt(attempt);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setFailure({ attempt, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [attempt]);

  function retry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (token.trim()) setAccessToken(token);
    setToken('');
    setAttempt((value) => value + 1);
  }

  if (readyAttempt === attempt) return children;
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <Panel className="space-y-4 p-6">
        <Logo />
        {failure?.attempt === attempt ? (
          <>
            <h1 className="text-lg font-semibold">Could not connect to CAIMEX</h1>
            <p role="alert" className="text-sm text-rose">{failure.message}</p>
            <form onSubmit={retry} className="flex flex-wrap items-end gap-2">
              <label className="flex flex-1 flex-col gap-1 text-sm text-muted">
                Access token (if required)
                <input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)}
                  className="rounded-lg border border-line bg-ink-900 px-3 py-2 text-fg" />
              </label>
              <Button variant="primary" type="submit">Retry connection</Button>
            </form>
          </>
        ) : <p role="status" className="text-sm text-muted">Connecting to CAIMEX…</p>}
      </Panel>
    </main>
  );
}

export function App() {
  const routes = (
    <Router>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Overview />} />
          <Route path="usage" element={<Usage />} />
          <Route path="agents" element={<Agents />} />
          <Route path="investigation" element={<Investigation />} />
          <Route path="optimisation" element={<Optimisation />} />
          <Route path="forecast" element={<Forecast />} />
          <Route path="roi" element={<Roi />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Overview />} />
        </Route>
      </Routes>
    </Router>
  );
  return STATIC_DEMO ? routes : <ServiceGate>{routes}</ServiceGate>;
}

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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [bootstrapToken, setBootstrapToken] = useState('');
  const [organization, setOrganization] = useState('');
  const [mode, setMode] = useState<'login' | 'bootstrap'>('login');

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      api<{ user_id: string; organization_id: string; role: string; email: string }>('/auth/me', options),
      api<{ usage: UsageRecord[]; synthetic: boolean }>('/bootstrap', options),
      api<GovernanceState>('/governance/state', options),
    ]).then(([, snapshot, governance]) => {
      if (controller.signal.aborted) return;
      setUsageSnapshot(snapshot.usage);
      useStore.setState(governance);
      setReadyAttempt(attempt);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setFailure({ attempt, message: errorMessage(error) });
    });
    return () => controller.abort();
  }, [attempt]);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure(undefined);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/bootstrap';
      const body = mode === 'login'
        ? { email, password }
        : { bootstrap_token: bootstrapToken, organization, email, password };
      const session = await api<{ access_token: string }>(endpoint, { method: 'POST', body });
      setAccessToken(session.access_token);
      setPassword('');
      setBootstrapToken('');
      setAttempt((value) => value + 1);
    } catch (error) {
      setFailure({ attempt, message: errorMessage(error) });
    }
  }

  if (readyAttempt === attempt) return children;
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <Panel className="space-y-4 p-6">
        <Logo />
        {failure?.attempt === attempt ? (
          <>
            <h1 className="text-lg font-semibold">Sign in to CAIMEX</h1>
            <p role="alert" className="text-sm text-rose">{failure.message}</p>
            <form onSubmit={authenticate} className="space-y-3">
              {mode === 'bootstrap' && <label className="block text-sm text-muted">Organisation name<input required minLength={2} value={organization} onChange={(event) => setOrganization(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-fg" /></label>}
              <label className="block text-sm text-muted">Email<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-fg" /></label>
              <label className="block text-sm text-muted">Password<input required type="password" minLength={mode === 'bootstrap' ? 12 : 1} autoComplete={mode === 'bootstrap' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-fg" /></label>
              {mode === 'bootstrap' && <label className="block text-sm text-muted">One-time setup token<input required type="password" autoComplete="off" value={bootstrapToken} onChange={(event) => setBootstrapToken(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-fg" /></label>}
              <Button variant="primary" type="submit">{mode === 'login' ? 'Sign in' : 'Create organisation administrator'}</Button>
            </form>
            <button type="button" className="text-sm text-muted underline" onClick={() => { setFailure(undefined); setMode(mode === 'login' ? 'bootstrap' : 'login'); }}> {mode === 'login' ? 'Set up a new organisation' : 'Return to sign in'}</button>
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

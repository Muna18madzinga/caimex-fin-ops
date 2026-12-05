import { useEffect, useState, type FormEvent } from 'react';
import { PageHeader } from '../components/Shell';
import { Button, Chip, Panel, PanelHeader } from '../components/ui';
import { api, requestJson, STATIC_DEMO } from '../state/api';
import type { AiStatus } from '../core/ai/types';

type Role = 'org_admin' | 'finops_manager' | 'ai_engineer' | 'financial_analyst' | 'auditor';
type WorkspaceUser = { id: string; email: string; role: Role; active: boolean };
type Identity = { role: Role; email: string };
const ROLE_LABELS: Record<Role, string> = {
  org_admin: 'Organisation administrator',
  finops_manager: 'FinOps manager',
  ai_engineer: 'AI engineer',
  financial_analyst: 'Financial analyst',
  auditor: 'Read-only auditor',
};

export default function Settings() {
  const [status, setStatus] = useState<AiStatus | 'unavailable' | null>(STATIC_DEMO ? 'unavailable' : null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [users, setUsers] = useState<WorkspaceUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('financial_analyst');
  const [saving, setSaving] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);
  const [userMessage, setUserMessage] = useState<string | null>(null);

  useEffect(() => {
    if (STATIC_DEMO) return;
    const controller = new AbortController();
    requestJson<AiStatus>('/api/ai/status', { signal: controller.signal })
      .then(setStatus)
      .catch(() => {
        if (!controller.signal.aborted) setStatus('unavailable');
      });
    api<Identity>('/auth/me', { signal: controller.signal })
      .then((current) => {
        if (controller.signal.aborted) return;
        setIdentity(current);
        if (current.role !== 'org_admin') return;
        setUsersLoading(true);
        api<{ items: WorkspaceUser[] }>('/auth/users', { signal: controller.signal })
          .then((result) => { if (!controller.signal.aborted) setUsers(result.items); })
          .catch((error: unknown) => { if (!controller.signal.aborted) setUserError((error as Error).message); })
          .finally(() => { if (!controller.signal.aborted) setUsersLoading(false); });
      })
      .catch(() => { if (!controller.signal.aborted) setIdentity(null); });
    return () => controller.abort();
  }, []);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setUserError(null);
    setUserMessage(null);
    try {
      const created = await api<WorkspaceUser>('/auth/users', { method: 'POST', body: { email, password, role } });
      setUsers((current) => [...current, created].sort((left, right) => left.email.localeCompare(right.email)));
      setEmail('');
      setPassword('');
      setUserMessage(`${created.email} added as ${ROLE_LABELS[created.role]}.`);
    } catch (error) {
      setUserError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Settings & integrations" description="Check the workspace connection and configured model providers." />
      <Panel>
        <PanelHeader title="Workspace data" right={<Chip tone="cyan">{STATIC_DEMO ? 'Offline demo' : 'API connected'}</Chip>} />
        <p className="px-5 pb-5 text-sm text-muted">
          {STATIC_DEMO ? 'Synthetic records and demo decisions are loaded in this browser.' : 'Usage and governance state are loaded from the CAIMEX service. Optimisation execution is limited to the sandbox.'}
        </p>
      </Panel>
      {!STATIC_DEMO && identity?.role === 'org_admin' && <Panel>
        <PanelHeader title="Team access" subtitle="Create organisation users and assign least-privilege roles." />
        <div className="space-y-4 px-5 pb-5">
          {userError && <p role="alert" className="text-sm text-rose">{userError}</p>}
          {userMessage && <p role="status" className="text-sm text-emerald-300">{userMessage}</p>}
          <form onSubmit={createUser} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-muted">Email<input required type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-fg" /></label>
            <label className="text-sm text-muted">Initial password<input required type="password" minLength={12} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-fg" /></label>
            <label className="text-sm text-muted">Role<select value={role} onChange={(event) => setRole(event.target.value as Role)} className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-3 py-2 text-fg">{Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="flex items-end"><Button type="submit" variant="primary" disabled={saving}>{saving ? 'Creating…' : 'Create user'}</Button></div>
          </form>
          <div className="overflow-x-auto">
            {usersLoading ? <p role="status" className="text-sm text-muted">Loading organisation users…</p> : <table className="w-full text-left text-sm">
              <thead><tr className="text-xs text-dim"><th className="py-2 font-medium">User</th><th className="py-2 font-medium">Role</th><th className="py-2 font-medium">Status</th></tr></thead>
              <tbody>{users.map((member) => <tr key={member.id} className="border-t border-line"><td className="py-2.5">{member.email}</td><td className="py-2.5 text-muted">{ROLE_LABELS[member.role]}</td><td className="py-2.5"><Chip tone={member.active ? 'emerald' : 'neutral'}>{member.active ? 'Active' : 'Inactive'}</Chip></td></tr>)}</tbody>
            </table>}
          </div>
        </div>
      </Panel>}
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

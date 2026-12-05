import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import type { PeriodId } from '../core/analytics';
import type { BudgetOverrides } from '../core/data/budgets';
import { budgetKey } from '../core/data/budgets';
import type { DepartmentId } from '../core/data/catalog';
import { detectOpportunities, replayPolicy, type ReplayResult } from '../core/optimisation';
import { api, errorMessage, STATIC_DEMO } from './api';

export const CURRENT_USER = STATIC_DEMO
  ? { name: 'Amara Okafor', role: 'FinOps Lead', initials: 'AO' }
  : { name: 'Demo FinOps Manager', role: 'Shared demo access', initials: 'DF' };

export type OppStatus = 'proposed' | 'approved' | 'rejected' | 'executed' | 'verified' | 'execution_failed';

export interface OppState {
  status: OppStatus;
  approvedBy?: string;
  decidedAt?: string;
  comment?: string;
  executedAt?: string;
  verifiedAt?: string;
  replay?: ReplayResult;
}

export interface AppEvent {
  id: string;
  at: string;
  kind: 'approval' | 'rejection' | 'execution' | 'verification' | 'investigation' | 'budget';
  title: string;
  detail: string;
  actor: string;
}

export type InvestigationPhase = 'idle' | 'running' | 'awaiting-approval' | 'approved' | 'executed' | 'verified' | 'rejected';

export interface GovernanceState {
  opp: Record<string, OppState>;
  events: AppEvent[];
  budgetOverrides: BudgetOverrides;
}

interface Store extends GovernanceState {
  period: PeriodId;
  setPeriod: (p: PeriodId) => void;

  busy: boolean;
  serviceError: string;
  setServiceError: (message: string) => void;
  approve: (id: string, comment?: string) => Promise<boolean>;
  reject: (id: string, comment?: string) => Promise<boolean>;
  execute: (id: string) => Promise<boolean>;
  verify: (id: string) => Promise<boolean>;

  setBudget: (dept: DepartmentId, month: string, value: number) => Promise<boolean>;

  readIds: string[];
  markRead: (ids: string[]) => void;

  investigation: { phase: InvestigationPhase; revealed: number; prompt: string; month: string; runAt?: string; runId?: string };
  setInvestigation: (p: Partial<Store['investigation']>) => void;

  reset: () => void;
}

const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      /* storage unavailable: state stays in memory */
    }
  },
  removeItem: (k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

export const DEFAULT_PROMPT =
  'Our AI expenditure increased by 40% this month. Investigate the cause, identify waste and recommend optimisations without compromising output quality.';

const initial = () => ({
  period: 'this-month' as PeriodId,
  opp: STATIC_DEMO
    ? Object.fromEntries(detectOpportunities().map((o) => [o.id, { status: 'proposed' as OppStatus }]))
    : {},
  events: [] as AppEvent[],
  budgetOverrides: {} as BudgetOverrides,
  readIds: [] as string[],
  investigation: { phase: 'idle' as InvestigationPhase, revealed: 0, prompt: DEFAULT_PROMPT, month: '2026-11' },
});

const now = () => new Date().toISOString();
const uid = () => Math.random().toString(36).slice(2, 10);

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      async function mutate<T>(path: string, method: 'POST' | 'PUT', body: object, apply: (result: T) => void): Promise<boolean> {
        if (get().busy) return false;
        set({ busy: true, serviceError: '' });
        try {
          apply(await api<T>(path, { method, body }));
          return true;
        } catch (error) {
          set({ serviceError: errorMessage(error) });
          return false;
        } finally {
          set({ busy: false });
        }
      }
      function transition(id: string, action: string, comment?: string) {
        return mutate<GovernanceState>(`/governance/proposals/${encodeURIComponent(id)}/${action}`, 'POST', { comment }, set);
      }
      return {
      ...initial(),
      busy: false,
      serviceError: '',
      setServiceError: (serviceError) => set({ serviceError }),
      setPeriod: (period) => set({ period }),

      approve: async (id, comment) => {
        if (!STATIC_DEMO) return transition(id, 'approve', comment);
        const o = detectOpportunities().find((x) => x.id === id);
        set((s) => ({
          opp: { ...s.opp, [id]: { ...s.opp[id], status: 'approved', approvedBy: `${CURRENT_USER.name} (${CURRENT_USER.role})`, decidedAt: now(), comment } },
          events: [{ id: uid(), at: now(), kind: 'approval', actor: CURRENT_USER.name, title: `Approved ${id}`, detail: o?.title ?? id }, ...s.events],
        }));
        return true;
      },
      reject: async (id, comment) => {
        if (!STATIC_DEMO) return transition(id, 'reject', comment);
        const o = detectOpportunities().find((x) => x.id === id);
        set((s) => ({
          opp: { ...s.opp, [id]: { ...s.opp[id], status: 'rejected', approvedBy: `${CURRENT_USER.name} (${CURRENT_USER.role})`, decidedAt: now(), comment } },
          events: [{ id: uid(), at: now(), kind: 'rejection', actor: CURRENT_USER.name, title: `Rejected ${id}`, detail: comment || o?.title || id }, ...s.events],
        }));
        return true;
      },
      execute: async (id) => {
        if (!STATIC_DEMO) return transition(id, 'execute');
        const st = get().opp[id];
        if (st?.status !== 'approved') return false;
        set((s) => ({
          opp: { ...s.opp, [id]: { ...s.opp[id], status: 'executed', executedAt: now() } },
          events: [{ id: uid(), at: now(), kind: 'execution', actor: 'Budget Governance Agent', title: `Executed ${id} in sandbox`, detail: 'Routing policy written to the CAIMEX sandbox policy engine. No provider configuration was changed.' }, ...s.events],
        }));
        return true;
      },
      verify: async (id) => {
        if (!STATIC_DEMO) return transition(id, 'verify');
        const o = detectOpportunities().find((x) => x.id === id);
        if (!o || get().opp[id]?.status !== 'executed') return false;
        const from = o.detectedOn > '2026-11-01' ? addDaysLocal(o.detectedOn, -1) : '2026-11-01';
        const replay = replayPolicy(o.policy, from);
        set((s) => ({
          opp: { ...s.opp, [id]: { ...s.opp[id], status: 'verified', verifiedAt: now(), replay } },
          events: [{ id: uid(), at: now(), kind: 'verification', actor: 'Optimisation Agent', title: `Verified ${id} by replay`, detail: `Replayed ${replay.days} days of traffic: ${(replay.savingsPct * 100).toFixed(1)}% lower cost.` }, ...s.events],
        }));
        return true;
      },

      setBudget: async (dept, month, value) => {
        if (!STATIC_DEMO) return mutate<GovernanceState>(`/governance/budgets/${encodeURIComponent(dept)}/${encodeURIComponent(month)}`, 'PUT', { value }, set);
        set((s) => ({
          budgetOverrides: { ...s.budgetOverrides, [budgetKey(dept, month)]: value },
          events: [{ id: uid(), at: now(), kind: 'budget', actor: CURRENT_USER.name, title: 'Budget updated', detail: `${dept} ${month} set to $${value.toLocaleString('en-US')}` }, ...s.events],
        }));
        return true;
      },

      markRead: (ids) => set((s) => ({ readIds: [...new Set([...s.readIds, ...ids])] })),

      setInvestigation: (p) => set((s) => ({ investigation: { ...s.investigation, ...p } })),

      reset: () => set(initial()),
      };
    },
    {
      name: STATIC_DEMO ? 'caimex-demo-state-v1' : 'caimex-service-preferences-v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => STATIC_DEMO ? state : { period: state.period, readIds: state.readIds },
    },
  ),
);

function addDaysLocal(d: string, n: number) {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

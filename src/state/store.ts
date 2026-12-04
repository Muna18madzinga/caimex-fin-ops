import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import type { PeriodId } from '../core/analytics';
import type { BudgetOverrides } from '../core/data/budgets';
import { budgetKey } from '../core/data/budgets';
import type { DepartmentId } from '../core/data/catalog';
import { detectOpportunities, replayPolicy, type ReplayResult } from '../core/optimisation';

export const CURRENT_USER = { name: 'Amara Okafor', role: 'FinOps Lead', initials: 'AO' };

export type OppStatus = 'proposed' | 'approved' | 'rejected' | 'executed' | 'verified';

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

interface Store {
  period: PeriodId;
  setPeriod: (p: PeriodId) => void;

  opp: Record<string, OppState>;
  events: AppEvent[];
  approve: (id: string, comment?: string) => void;
  reject: (id: string, comment?: string) => void;
  execute: (id: string) => void;
  verify: (id: string) => void;

  budgetOverrides: BudgetOverrides;
  setBudget: (dept: DepartmentId, month: string, value: number) => void;

  readIds: string[];
  markRead: (ids: string[]) => void;

  investigation: { phase: InvestigationPhase; revealed: number; prompt: string; month: string; runAt?: string };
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
  opp: Object.fromEntries(detectOpportunities().map((o) => [o.id, { status: 'proposed' as OppStatus }])),
  events: [] as AppEvent[],
  budgetOverrides: {} as BudgetOverrides,
  readIds: [] as string[],
  investigation: { phase: 'idle' as InvestigationPhase, revealed: 0, prompt: DEFAULT_PROMPT, month: '2026-11' },
});

const now = () => new Date().toISOString();
const uid = () => Math.random().toString(36).slice(2, 10);

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...initial(),
      setPeriod: (period) => set({ period }),

      approve: (id, comment) => {
        const o = detectOpportunities().find((x) => x.id === id);
        set((s) => ({
          opp: { ...s.opp, [id]: { ...s.opp[id], status: 'approved', approvedBy: `${CURRENT_USER.name} (${CURRENT_USER.role})`, decidedAt: now(), comment } },
          events: [{ id: uid(), at: now(), kind: 'approval', actor: CURRENT_USER.name, title: `Approved ${id}`, detail: o?.title ?? id }, ...s.events],
        }));
      },
      reject: (id, comment) => {
        const o = detectOpportunities().find((x) => x.id === id);
        set((s) => ({
          opp: { ...s.opp, [id]: { ...s.opp[id], status: 'rejected', approvedBy: `${CURRENT_USER.name} (${CURRENT_USER.role})`, decidedAt: now(), comment } },
          events: [{ id: uid(), at: now(), kind: 'rejection', actor: CURRENT_USER.name, title: `Rejected ${id}`, detail: comment || o?.title || id }, ...s.events],
        }));
      },
      execute: (id) => {
        const st = get().opp[id];
        if (st?.status !== 'approved') return; // approval gate
        set((s) => ({
          opp: { ...s.opp, [id]: { ...s.opp[id], status: 'executed', executedAt: now() } },
          events: [{ id: uid(), at: now(), kind: 'execution', actor: 'Budget Governance Agent', title: `Executed ${id} in sandbox`, detail: 'Routing policy written to the CAIMEX sandbox policy engine. No provider configuration was changed.' }, ...s.events],
        }));
      },
      verify: (id) => {
        const o = detectOpportunities().find((x) => x.id === id);
        if (!o || get().opp[id]?.status !== 'executed') return;
        const from = o.detectedOn > '2026-11-01' ? addDaysLocal(o.detectedOn, -1) : '2026-11-01';
        const replay = replayPolicy(o.policy, from);
        set((s) => ({
          opp: { ...s.opp, [id]: { ...s.opp[id], status: 'verified', verifiedAt: now(), replay } },
          events: [{ id: uid(), at: now(), kind: 'verification', actor: 'Optimisation Agent', title: `Verified ${id} by replay`, detail: `Replayed ${replay.days} days of traffic: ${(replay.savingsPct * 100).toFixed(1)}% lower cost.` }, ...s.events],
        }));
      },

      setBudget: (dept, month, value) => {
        set((s) => ({
          budgetOverrides: { ...s.budgetOverrides, [budgetKey(dept, month)]: value },
          events: [{ id: uid(), at: now(), kind: 'budget', actor: CURRENT_USER.name, title: 'Budget updated', detail: `${dept} ${month} set to $${value.toLocaleString('en-US')}` }, ...s.events],
        }));
      },

      markRead: (ids) => set((s) => ({ readIds: [...new Set([...s.readIds, ...ids])] })),

      setInvestigation: (p) => set((s) => ({ investigation: { ...s.investigation, ...p } })),

      reset: () => set(initial()),
    }),
    { name: 'caimex-demo-state-v1', storage: createJSONStorage(() => safeStorage) },
  ),
);

function addDaysLocal(d: string, n: number) {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

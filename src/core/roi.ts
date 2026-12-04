import type { UsageRecord } from './data/generator';
import { getDepartment, getWorkload, WORKLOADS, VALUE_REALISATION } from './data/catalog';
import { daysInMonth } from './time';

/**
 * ROI model.
 * MEASURED: model spend, requests, completed tasks, first-pass acceptance (production telemetry; demo values).
 * ALLOCATED: platform and support cost per agent (hosting, retrieval, observability, engineering time; demo values).
 * ESTIMATED: hours saved = accepted tasks x time-study minutes x value realisation factor,
 *            business value = hours saved x loaded labour rate.
 */

export interface RoiTotals {
  modelCost: number;
  platformCost: number;
  operatingCost: number;
  tasks: number;
  acceptedTasks: number;
  hoursSaved: number;
  value: number;
}

export interface RoiRow extends RoiTotals {
  key: string;
  label: string;
  sublabel?: string;
  roi: number;
  costPerTask: number;
  acceptance: number;
}

function recordValue(r: UsageRecord) {
  const w = getWorkload(r.workloadId);
  const accepted = r.tasks * w.firstPassAcceptance;
  const hours = ((accepted * w.minutesSavedPerTask) / 60) * VALUE_REALISATION;
  return {
    accepted,
    hours,
    value: hours * getDepartment(w.department).loadedHourlyRate,
    platform: w.platformMonthlyCost / daysInMonth(r.month),
  };
}

export function roiTotals(records: UsageRecord[]): RoiTotals {
  const t: RoiTotals = { modelCost: 0, platformCost: 0, operatingCost: 0, tasks: 0, acceptedTasks: 0, hoursSaved: 0, value: 0 };
  for (const r of records) {
    const v = recordValue(r);
    t.modelCost += r.cost;
    t.platformCost += v.platform;
    t.tasks += r.tasks;
    t.acceptedTasks += v.accepted;
    t.hoursSaved += v.hours;
    t.value += v.value;
  }
  t.operatingCost = t.modelCost + t.platformCost;
  return t;
}

function toRow(key: string, label: string, t: RoiTotals, sublabel?: string): RoiRow {
  return {
    key, label, sublabel, ...t,
    roi: t.operatingCost ? t.value / t.operatingCost : 0,
    costPerTask: t.tasks ? t.operatingCost / t.tasks : 0,
    acceptance: t.tasks ? t.acceptedTasks / t.tasks : 0,
  };
}

export function roiBy(records: UsageRecord[], dim: 'department' | 'workloadId'): RoiRow[] {
  const groups = new Map<string, UsageRecord[]>();
  for (const r of records) {
    const k = r[dim];
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  return [...groups.entries()]
    .map(([k, rs]) => {
      if (dim === 'department') return toRow(k, getDepartment(k as never).name, roiTotals(rs));
      const w = getWorkload(k);
      return toRow(k, w.useCase, roiTotals(rs), w.agentName);
    })
    .sort((a, b) => b.value - a.value);
}

export function roiSeries(records: UsageRecord[]) {
  const months = new Map<string, UsageRecord[]>();
  for (const r of records) {
    if (!months.has(r.month)) months.set(r.month, []);
    months.get(r.month)!.push(r);
  }
  return [...months.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, rs]) => {
      const t = roiTotals(rs);
      return { month, ...t, roi: t.operatingCost ? t.value / t.operatingCost : 0 };
    });
}

export const ROI_ASSUMPTIONS = WORKLOADS.map((w) => ({
  workloadId: w.id,
  agentName: w.agentName,
  useCase: w.useCase,
  minutesSavedPerTask: w.minutesSavedPerTask,
  firstPassAcceptance: w.firstPassAcceptance,
  hourlyRate: getDepartment(w.department).loadedHourlyRate,
  platformMonthlyCost: w.platformMonthlyCost,
  callsPerTask: w.callsPerTask,
}));

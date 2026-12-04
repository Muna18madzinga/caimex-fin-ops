import type { DepartmentId } from './catalog';
import { monthRange } from '../time';

/**
 * Monthly AI budgets by department (USD), demonstration data.
 * Covers December 2025 (prior fiscal year) through March 2027 (FY2027 plan).
 * Finance and Sales were re-baselined after the April and July optimisations.
 */
export const BUDGET_MONTHS = monthRange('2025-12', '2027-03');

const PLAN: Record<DepartmentId, number[]> = {
  support: [10000, 10000, 10000, 10500, 10500, 11000, 11000, 11500, 11500, 12000, 12500, 13000, 13000, 14000, 14000, 14500],
  engineering: [25000, 40000, 55000, 70000, 80000, 85000, 90000, 95000, 100000, 105000, 110000, 115000, 120000, 125000, 130000, 135000],
  legal: [14000, 14000, 14000, 15000, 17000, 19000, 21000, 22000, 23000, 24000, 25000, 26000, 27000, 28000, 29000, 30000],
  finance: [13500, 14000, 14000, 14000, 8000, 4500, 4500, 4500, 4500, 4500, 4500, 4500, 4500, 4800, 4800, 5000],
  sales: [23000, 23000, 23000, 24000, 25000, 25500, 26500, 25000, 22000, 22500, 23000, 24000, 24000, 25000, 25500, 26000],
  operations: [5000, 5000, 6000, 7500, 8000, 8500, 8500, 9000, 9000, 9500, 10000, 10000, 10500, 11000, 11000, 11500],
  people: [200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200],
};

export type BudgetOverrides = Partial<Record<string, number>>; // key `${dept}:${month}`

export function budgetKey(dept: DepartmentId, month: string) {
  return `${dept}:${month}`;
}

export function getBudget(dept: DepartmentId, month: string, overrides?: BudgetOverrides): number {
  const o = overrides?.[budgetKey(dept, month)];
  if (o !== undefined) return o;
  const i = BUDGET_MONTHS.indexOf(month);
  if (i < 0) return 0;
  return PLAN[dept][i];
}

export function getOrgBudget(month: string, overrides?: BudgetOverrides): number {
  return (Object.keys(PLAN) as DepartmentId[]).reduce((s, d) => s + getBudget(d, month, overrides), 0);
}

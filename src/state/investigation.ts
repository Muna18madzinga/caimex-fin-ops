export interface InvestigationRun {
  id: string;
  month: string;
  prompt: string;
  createdAt: string;
  report: {
    method: string;
    prevMonth: string;
    total: number;
    prevTotal: number;
    change: number;
    changePct: number | null;
    contributions: { workloadId: string; cost: number; priorCost: number; delta: number }[];
    anomalies: { date: string; cost: number; expected: number; upper: number }[];
    evidence: string[];
    proposalIds: string[];
    stages: string[];
  };
}

export const ANALYSIS_STAGES: Record<string, string> = {
  usage_retrieved: 'Usage retrieved',
  periods_compared: 'Periods compared',
  drivers_ranked: 'Cost drivers ranked',
  anomalies_checked: 'Anomalies checked',
  demo_proposals_matched: 'Demo proposals matched',
  forecast_calculated: 'Forecast calculated',
  report_persisted: 'Report saved',
};

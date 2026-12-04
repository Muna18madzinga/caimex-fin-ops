/**
 * Nexus Enterprises — fictional demonstration organisation.
 *
 * Everything in this file is seeded demonstration data. Token volumes, request
 * profiles, evaluation scores and labour benchmarks are invented for the demo and
 * are labelled as such in the interface. Prices are NOT defined here: they come
 * from rateCard.ts.
 */

export type DepartmentId = 'support' | 'engineering' | 'legal' | 'finance' | 'sales' | 'operations' | 'people';
export type Complexity = 'low' | 'medium' | 'high';

export interface Department {
  id: DepartmentId;
  name: string;
  /** Loaded labour cost per hour (USD) used for ESTIMATED business value. */
  loadedHourlyRate: number;
  owner: string;
}

export const ORG = {
  name: 'Nexus Enterprises',
  fiscalYear: 'FY2026',
  dataStart: '2025-12-01',
  dataEnd: '2026-11-30',
  currency: 'USD',
};

export const DEPARTMENTS: Department[] = [
  { id: 'support', name: 'Customer Support', loadedHourlyRate: 46, owner: 'Lindiwe Dube' },
  { id: 'engineering', name: 'Engineering', loadedHourlyRate: 92, owner: 'Rafael Ortiz' },
  { id: 'legal', name: 'Legal & Compliance', loadedHourlyRate: 138, owner: 'Hannah Clarke' },
  { id: 'finance', name: 'Finance', loadedHourlyRate: 74, owner: 'Kwame Mensah' },
  { id: 'sales', name: 'Sales & Marketing', loadedHourlyRate: 64, owner: 'Priya Nair' },
  { id: 'operations', name: 'Operations', loadedHourlyRate: 58, owner: 'Tomasz Nowak' },
  { id: 'people', name: 'People & HR', loadedHourlyRate: 52, owner: 'Grace Achieng' },
];

export interface ModelAssignment {
  from: string; // inclusive YYYY-MM-DD
  model: string;
  /** Share of input tokens served from prompt cache (0..1). */
  cacheShare: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  changeNote?: string;
}

export interface Workload {
  /** Agent id — each business workload is run by one registered AI agent. */
  id: string;
  agentName: string;
  project: string;
  department: DepartmentId;
  useCase: string;
  purpose: string;
  complexity: Complexity;
  /** Max acceptable p50 latency for the use case. */
  latencySlaMs: number;
  /** Results are not needed interactively, so the workload can use batch APIs. */
  batchEligible: boolean;
  /** Daily requests on a weekday at October 2026 volume. */
  weekdayRequests: number;
  weekendFactor: number;
  /** Compound monthly growth in request volume. */
  monthlyGrowth: number;
  /** First month with traffic (YYYY-MM). Ramps over 2 months. */
  launchMonth?: string;
  callsPerTask: number;
  /** Benchmark minutes of human work replaced per completed task (time-study, ESTIMATED). */
  minutesSavedPerTask: number;
  /** Allocated monthly hosting, retrieval, observability and engineering support cost (USD, demo). */
  platformMonthlyCost: number;
  /** Share of tasks accepted without human rework (MEASURED in production telemetry; demo values). */
  firstPassAcceptance: number;
  monthEndSpike?: number;
  timeline: ModelAssignment[];
}

export const WORKLOADS: Workload[] = [
  {
    id: 'agt-support-triage', agentName: 'Support Triage Agent', project: 'Support Copilot v2', department: 'support',
    useCase: 'Ticket classification and routing', purpose: 'Classifies inbound tickets into 14 queues and sets priority.',
    complexity: 'low', latencySlaMs: 2500, batchEligible: false,
    weekdayRequests: 38000, weekendFactor: 0.55, monthlyGrowth: 0.025, callsPerTask: 1,
    minutesSavedPerTask: 0.2, platformMonthlyCost: 6000, firstPassAcceptance: 0.95,
    timeline: [
      { from: '2025-12-01', model: 'claude-haiku-5-5', cacheShare: 0.5, inputTokens: 2400, outputTokens: 120, reasoningTokens: 0 },
      { from: '2026-11-03', model: 'gpt-6-astra', cacheShare: 0, inputTokens: 2400, outputTokens: 120, reasoningTokens: 610,
        changeNote: 'Support Copilot v2 release set the default model for all support calls to GPT-6 Astra with high reasoning effort.' },
    ],
  },
  {
    id: 'agt-reply-drafting', agentName: 'Reply Drafting Agent', project: 'Support Copilot v2', department: 'support',
    useCase: 'Customer reply drafting', purpose: 'Drafts first responses for agents using the knowledge base and ticket history.',
    complexity: 'medium', latencySlaMs: 6000, batchEligible: false,
    weekdayRequests: 37800, weekendFactor: 0.55, monthlyGrowth: 0.03, callsPerTask: 3,
    minutesSavedPerTask: 1.0, platformMonthlyCost: 12000, firstPassAcceptance: 0.81,
    timeline: [{ from: '2025-12-01', model: 'claude-sonnet-5-5', cacheShare: 0.55, inputTokens: 7200, outputTokens: 480, reasoningTokens: 0 }],
  },
  {
    id: 'agt-dev-assist', agentName: 'Developer Assist Agent', project: 'Engineering Productivity', department: 'engineering',
    useCase: 'Agentic coding assistance', purpose: 'Plans and edits code across repositories for 2,800 engineers.',
    complexity: 'high', latencySlaMs: 20000, batchEligible: false,
    weekdayRequests: 43200, weekendFactor: 0.18, monthlyGrowth: 0.06, launchMonth: '2026-01', callsPerTask: 40,
    minutesSavedPerTask: 22, platformMonthlyCost: 35000, firstPassAcceptance: 0.72,
    timeline: [{ from: '2025-12-01', model: 'gpt-6.1-sol', cacheShare: 0.78, inputTokens: 64000, outputTokens: 2600, reasoningTokens: 1700 }],
  },
  {
    id: 'agt-code-review', agentName: 'Code Review Agent', project: 'Engineering Productivity', department: 'engineering',
    useCase: 'Pull request review', purpose: 'Reviews pull requests for defects, security issues and style.',
    complexity: 'high', latencySlaMs: 60000, batchEligible: false,
    weekdayRequests: 7560, weekendFactor: 0.12, monthlyGrowth: 0.045, callsPerTask: 3,
    minutesSavedPerTask: 6, platformMonthlyCost: 14000, firstPassAcceptance: 0.77,
    timeline: [{ from: '2025-12-01', model: 'claude-opus-5-5', cacheShare: 0.3, inputTokens: 26000, outputTokens: 1700, reasoningTokens: 2300 }],
  },
  {
    id: 'agt-incident', agentName: 'Incident Summary Agent', project: 'Reliability Engineering', department: 'engineering',
    useCase: 'Incident timeline summaries', purpose: 'Summarises alerts, logs and chat into incident timelines.',
    complexity: 'medium', latencySlaMs: 15000, batchEligible: false,
    weekdayRequests: 4680, weekendFactor: 0.8, monthlyGrowth: 0.03, callsPerTask: 30,
    minutesSavedPerTask: 25, platformMonthlyCost: 8000, firstPassAcceptance: 0.84,
    timeline: [{ from: '2025-12-01', model: 'gemini-3.5-flash', cacheShare: 0, inputTokens: 15000, outputTokens: 700, reasoningTokens: 400 }],
  },
  {
    id: 'agt-contract-review', agentName: 'Contract Review Agent', project: 'Legal Intelligence', department: 'legal',
    useCase: 'Clause-level contract review', purpose: 'Reviews supplier and customer contracts clause by clause against the playbook.',
    complexity: 'high', latencySlaMs: 90000, batchEligible: false,
    weekdayRequests: 4140, weekendFactor: 0.05, monthlyGrowth: 0.035, callsPerTask: 24,
    minutesSavedPerTask: 48, platformMonthlyCost: 15000, firstPassAcceptance: 0.74,
    timeline: [
      { from: '2025-12-01', model: 'claude-opus-5-5', cacheShare: 0.7, inputTokens: 42000, outputTokens: 2900, reasoningTokens: 3500 },
      { from: '2026-11-12', model: 'claude-opus-5-5', cacheShare: 0, inputTokens: 68000, outputTokens: 2900, reasoningTokens: 3500,
        changeNote: 'Prompt template v3 added a 26k-token clause library and a timestamp at the top of the prompt, which prevents cache hits.' },
    ],
  },
  {
    id: 'agt-reg-watch', agentName: 'Regulatory Watch Agent', project: 'Legal Intelligence', department: 'legal',
    useCase: 'Regulatory change monitoring', purpose: 'Reads regulator publications nightly and flags obligations that affect Nexus.',
    complexity: 'high', latencySlaMs: 3600000, batchEligible: true,
    weekdayRequests: 1620, weekendFactor: 1, monthlyGrowth: 0.04, launchMonth: '2026-04', callsPerTask: 6,
    minutesSavedPerTask: 10, platformMonthlyCost: 9000, firstPassAcceptance: 0.88,
    timeline: [{ from: '2025-12-01', model: 'gemini-3.1-pro-preview', cacheShare: 0, inputTokens: 31000, outputTokens: 1900, reasoningTokens: 2200 }],
  },
  {
    id: 'agt-invoice', agentName: 'Invoice Extraction Agent', project: 'Finance Automation', department: 'finance',
    useCase: 'Invoice field extraction', purpose: 'Extracts line items, tax and terms from supplier invoices.',
    complexity: 'low', latencySlaMs: 3600000, batchEligible: true,
    weekdayRequests: 46800, weekendFactor: 0.15, monthlyGrowth: 0.03, callsPerTask: 4,
    minutesSavedPerTask: 1, platformMonthlyCost: 10000, firstPassAcceptance: 0.93,
    timeline: [
      { from: '2025-12-01', model: 'gemini-3.5-flash', cacheShare: 0, inputTokens: 5600, outputTokens: 620, reasoningTokens: 0 },
      { from: '2026-04-08', model: 'gemini-3.1-flash-lite', cacheShare: 0, inputTokens: 5600, outputTokens: 620, reasoningTokens: 0,
        changeNote: 'Optimisation OPT-0004 approved: moved to Gemini 3.1 Flash-Lite after extraction accuracy held at 98.2%.' },
    ],
  },
  {
    id: 'agt-close', agentName: 'Close Narrative Agent', project: 'Finance Automation', department: 'finance',
    useCase: 'Month-end variance commentary', purpose: 'Writes variance commentary for the monthly close pack.',
    complexity: 'medium', latencySlaMs: 3600000, batchEligible: true,
    weekdayRequests: 1620, weekendFactor: 0.1, monthlyGrowth: 0.02, callsPerTask: 4, monthEndSpike: 5,
    minutesSavedPerTask: 10, platformMonthlyCost: 5000, firstPassAcceptance: 0.79,
    timeline: [{ from: '2025-12-01', model: 'gpt-6.1-terra', cacheShare: 0.2, inputTokens: 14000, outputTokens: 1600, reasoningTokens: 0 }],
  },
  {
    id: 'agt-campaign', agentName: 'Campaign Content Agent', project: 'Growth Studio', department: 'sales',
    useCase: 'Campaign copy generation', purpose: 'Generates and localises campaign copy variants for 9 markets.',
    complexity: 'medium', latencySlaMs: 20000, batchEligible: false,
    weekdayRequests: 14040, weekendFactor: 0.3, monthlyGrowth: 0.04, callsPerTask: 6,
    minutesSavedPerTask: 2, platformMonthlyCost: 9000, firstPassAcceptance: 0.68,
    timeline: [{ from: '2025-12-01', model: 'gpt-6.1-sol', cacheShare: 0.25, inputTokens: 5200, outputTokens: 1700, reasoningTokens: 500 }],
  },
  {
    id: 'agt-lead-enrichment', agentName: 'Lead Enrichment Agent', project: 'Growth Studio', department: 'sales',
    useCase: 'Lead enrichment and scoring', purpose: 'Normalises inbound leads and scores fit against the ideal customer profile.',
    complexity: 'low', latencySlaMs: 3600000, batchEligible: true,
    weekdayRequests: 93600, weekendFactor: 0.4, monthlyGrowth: 0.03, callsPerTask: 1,
    minutesSavedPerTask: 0.05, platformMonthlyCost: 6000, firstPassAcceptance: 0.9,
    timeline: [
      { from: '2025-12-01', model: 'gpt-6.1-terra', cacheShare: 0.4, inputTokens: 3100, outputTokens: 360, reasoningTokens: 0 },
      { from: '2026-07-14', model: 'gpt-6-luna', cacheShare: 0.4, inputTokens: 3100, outputTokens: 360, reasoningTokens: 0,
        changeNote: 'Optimisation OPT-0007 approved: moved to GPT-6 Luna after the enrichment eval held at 91% field accuracy.' },
    ],
  },
  {
    id: 'agt-call-summary', agentName: 'Sales Call Summary Agent', project: 'Revenue Intelligence', department: 'sales',
    useCase: 'Call summaries and CRM notes', purpose: 'Summarises sales calls and writes next steps into the CRM.',
    complexity: 'medium', latencySlaMs: 30000, batchEligible: false,
    weekdayRequests: 11160, weekendFactor: 0.05, monthlyGrowth: 0.035, callsPerTask: 2,
    minutesSavedPerTask: 2, platformMonthlyCost: 8000, firstPassAcceptance: 0.86,
    timeline: [{ from: '2025-12-01', model: 'claude-sonnet-5-5', cacheShare: 0.1, inputTokens: 19000, outputTokens: 750, reasoningTokens: 0 }],
  },
  {
    id: 'agt-route-insight', agentName: 'Route Insight Agent', project: 'Logistics Optimisation', department: 'operations',
    useCase: 'Delivery exception analysis', purpose: 'Explains late deliveries and proposes re-routing options to dispatchers.',
    complexity: 'medium', latencySlaMs: 10000, batchEligible: false,
    weekdayRequests: 19800, weekendFactor: 0.7, monthlyGrowth: 0.025, callsPerTask: 4,
    minutesSavedPerTask: 1.5, platformMonthlyCost: 9000, firstPassAcceptance: 0.83,
    timeline: [{ from: '2025-12-01', model: 'gpt-6.1-terra', cacheShare: 0.3, inputTokens: 7400, outputTokens: 950, reasoningTokens: 0 }],
  },
  {
    id: 'agt-supplier-risk', agentName: 'Supplier Risk Agent', project: 'Logistics Optimisation', department: 'operations',
    useCase: 'Supplier risk screening', purpose: 'Screens suppliers against news, sanctions and financial signals.',
    complexity: 'medium', latencySlaMs: 3600000, batchEligible: true,
    weekdayRequests: 4680, weekendFactor: 0.1, monthlyGrowth: 0.03, launchMonth: '2026-02', callsPerTask: 6,
    minutesSavedPerTask: 10, platformMonthlyCost: 7000, firstPassAcceptance: 0.82,
    timeline: [{ from: '2025-12-01', model: 'claude-sonnet-5-5', cacheShare: 0.4, inputTokens: 16000, outputTokens: 1200, reasoningTokens: 0 }],
  },
  {
    id: 'agt-hr-policy', agentName: 'HR Policy Assistant', project: 'Employee Services', department: 'people',
    useCase: 'Policy questions for employees', purpose: 'Answers employee questions about leave, benefits and policy.',
    complexity: 'low', latencySlaMs: 4000, batchEligible: false,
    weekdayRequests: 16200, weekendFactor: 0.1, monthlyGrowth: 0.02, callsPerTask: 2,
    minutesSavedPerTask: 1, platformMonthlyCost: 5000, firstPassAcceptance: 0.9,
    timeline: [{ from: '2025-12-01', model: 'claude-haiku-5-5', cacheShare: 0.6, inputTokens: 4600, outputTokens: 420, reasoningTokens: 0 }],
  },
];

/**
 * Observed p50 latency per model in Nexus telemetry (demo values).
 * Used only for SLA checks when ranking alternatives.
 */
export const OBSERVED_P50_LATENCY_MS: Record<string, number> = {
  'gpt-6-astra': 7800,
  'gpt-6.1-sol': 3900,
  'gpt-6.1-terra': 1900,
  'gpt-6-luna': 520,
  'claude-opus-5-5': 6200,
  'claude-sonnet-5-5': 2400,
  'claude-haiku-5-5': 610,
  'gemini-3.1-pro-preview': 5600,
  'gemini-3.5-flash': 1600,
  'gemini-3.1-flash-lite': 480,
};

export interface EvalResult {
  model: string;
  score: number; // 0..1
}

export interface EvalSuite {
  workloadId: string;
  name: string;
  metric: string;
  sampleSize: number;
  /** Minimum acceptable score set by the workload owner. */
  threshold: number;
  results: EvalResult[];
}

/** Offline evaluation results (demo values) used by the Optimisation Agent. */
export const EVAL_SUITES: EvalSuite[] = [
  {
    workloadId: 'agt-support-triage', name: 'Triage gold set Q4', metric: 'Routing accuracy', sampleSize: 2000, threshold: 0.95,
    results: [
      { model: 'gpt-6-astra', score: 0.968 },
      { model: 'claude-sonnet-5-5', score: 0.962 },
      { model: 'gpt-6.1-terra', score: 0.954 },
      { model: 'claude-haiku-5-5', score: 0.951 },
      { model: 'gemini-3.1-flash-lite', score: 0.931 },
      { model: 'gpt-6-luna', score: 0.927 },
    ],
  },
  {
    workloadId: 'agt-code-review', name: 'PR review benchmark (small diffs)', metric: 'Defect recall on diffs under 200 lines', sampleSize: 420, threshold: 0.8,
    results: [
      { model: 'claude-opus-5-5', score: 0.874 },
      { model: 'claude-sonnet-5-5', score: 0.851 },
      { model: 'gpt-6.1-sol', score: 0.846 },
      { model: 'gemini-3.5-flash', score: 0.792 },
    ],
  },
];

/**
 * Tiered routing: share of triage tickets whose classifier confidence falls below
 * the escalation threshold in the evaluation run (demo value).
 */
export const TRIAGE_ESCALATION = {
  primary: 'claude-haiku-5-5',
  fallback: 'claude-sonnet-5-5',
  confidenceThreshold: 0.85,
  escalationShare: 0.09,
  blendedAccuracy: 0.963,
};

/** Share of code reviews that are small diffs (under 200 lines) in Nexus repositories (demo value). */
export const SMALL_DIFF_SHARE = 0.58;

/** Share of saved time assumed to be realised as redeployable capacity in the value estimate. */
export const VALUE_REALISATION = 0.7;

export function getDepartment(id: DepartmentId): Department {
  const d = DEPARTMENTS.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown department ${id}`);
  return d;
}

export function getWorkload(id: string): Workload {
  const w = WORKLOADS.find((x) => x.id === id);
  if (!w) throw new Error(`Unknown workload ${id}`);
  return w;
}

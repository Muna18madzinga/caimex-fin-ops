import type { ProviderId } from '../core/data/rateCard';

export const PROVIDER_COLOR: Record<ProviderId, string> = {
  openai: '#3d8bfd',
  anthropic: '#e8772e',
  google: '#d65ad1',
};

export const SERIES = {
  primary: '#4c7dff',
  forecast: '#a78bfa',
  budget: '#9aa5c9',
  savings: '#34d399',
  positive: '#22d3ee',
  alert: '#f4637a',
  input: '#4c7dff',
  cached: '#2b4aa3',
  output: '#22d3ee',
  reasoning: '#d65ad1',
};

export const axisProps = {
  tickLine: false,
  axisLine: { stroke: 'rgb(148 163 233 / 0.18)' },
  tick: { fill: '#64709a', fontSize: 11.5 },
} as const;

export const yAxisProps = {
  tickLine: false,
  axisLine: false,
  tick: { fill: '#64709a', fontSize: 11.5 },
  width: 56,
} as const;


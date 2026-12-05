import { describe, expect, it } from 'vitest';
import type { UsageRecord } from '../../src/core/data/generator';
import { runTool } from './tools';

function usage(id: string, date: string, workloadId: string, cost: number): UsageRecord {
  return {
    id, date, month: date.slice(0, 7), workloadId, department: 'engineering', project: 'api',
    provider: 'openai', model: 'gpt-6.1-sol', requests: 1, inputTokens: 10, cachedInputTokens: 0,
    outputTokens: 5, reasoningTokens: 0, costInput: cost, costCached: 0, costOutput: 0,
    costReasoning: 0, cost, tasks: 1, errors: 0, p50LatencyMs: 100,
  };
}

describe('organisation usage tools', () => {
  it('only groups the records passed for the authenticated request', () => {
    const result = runTool('spend_breakdown', { period: 'this-month', dimension: 'department' }, [
      usage('a', '2026-11-01', 'workload-a', 3.25),
      usage('b', '2026-11-02', 'workload-b', 1.75),
      usage('old', '2026-10-31', 'workload-c', 100),
    ]) as { total: number; groups: { key: string; cost: number }[] };
    expect(result.total).toBe(5);
    expect(result.groups).toHaveLength(1);
  });

  it('attributes monthly cost change to stored workload identifiers', () => {
    const result = runTool('investigate_month', { month: '2026-11' }, [
      usage('prior', '2026-10-01', 'ending-workload', 12),
      usage('now', '2026-11-01', 'new-workload', 4),
    ]) as { total: number; previous: number; topContributors: { id: string; delta: number }[] };
    expect(result.total).toBe(4);
    expect(result.previous).toBe(12);
    expect(result.topContributors).toEqual([
      { id: 'ending-workload', delta: -12, shareOfChange: 1.5 },
      { id: 'new-workload', delta: 4, shareOfChange: -0.5 },
    ]);
  });

  it('rejects unsupported analysis calls and malformed periods', () => {
    expect(() => runTool('forecast', {}, [])).toThrow();
    expect(() => runTool('investigate_month', { month: 'Nov 2026' }, [])).toThrow();
  });
});

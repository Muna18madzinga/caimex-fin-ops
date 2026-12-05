import { describe, expect, it, vi } from 'vitest';
import { AnthropicProvider, OpenAIProvider, GeminiProvider, createProviderFromEnv } from './providers';
import { askAgent } from './agent';
import { runTool, TOOL_SPECS } from './tools';
import { status } from '../index';
import { getUsage } from '../../src/core/data/generator';

function mockFetch(responses: unknown[]) {
  const calls: { url: string; body: Record<string, unknown>; headers: Record<string, string> }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
    const next = responses.shift();
    return new Response(JSON.stringify(next), { status: 200 });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe('provider selection', () => {
  it('returns null without keys and honours CAIMEX_PROVIDER', () => {
    expect(createProviderFromEnv({})).toBeNull();
    expect(createProviderFromEnv({ OPENAI_API_KEY: 'x', GEMINI_API_KEY: 'y', CAIMEX_PROVIDER: 'google' })?.id).toBe('google');
    expect(createProviderFromEnv({ ANTHROPIC_API_KEY: 'x' })?.model).toBe('claude-sonnet-5-5');
  });

  it('reports not configured when the server has no keys', () => {
    const prev = { a: process.env.ANTHROPIC_API_KEY, o: process.env.OPENAI_API_KEY, g: process.env.GEMINI_API_KEY };
    delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.GEMINI_API_KEY;
    expect(status().configured).toBe(false);
    Object.assign(process.env, Object.fromEntries(Object.entries({ ANTHROPIC_API_KEY: prev.a, OPENAI_API_KEY: prev.o, GEMINI_API_KEY: prev.g }).filter(([, v]) => v)));
  });
});

describe('Anthropic adapter', () => {
  it('runs a tool loop against CAIMEX analytics', async () => {
    const { fn, calls } = mockFetch([
      { content: [{ type: 'tool_use', id: 'tu_1', name: 'investigate_month', input: { month: '2026-11' } }], stop_reason: 'tool_use', usage: { input_tokens: 900, output_tokens: 40 } },
      { content: [{ type: 'text', text: 'Spend rose 40%, driven by the Support Triage Agent.' }], stop_reason: 'end_turn', usage: { input_tokens: 2400, output_tokens: 60 } },
    ]);
    const p = new AnthropicProvider('key', 'claude-sonnet-5-5', fn);
    const out = await askAgent(p, 'Why did spend rise?');
    expect(out.answer).toContain('40%');
    expect(out.steps[0].tool).toBe('investigate_month');
    expect(calls[0].url).toBe('https://api.anthropic.com/v1/messages');
    expect(calls[0].headers['x-api-key']).toBe('key');
    expect((calls[0].body.tools as unknown[]).length).toBe(TOOL_SPECS.length);
    const second = calls[1].body.messages as { role: string; content: { type: string; tool_use_id?: string }[] }[];
    expect(second[2].content[0].type).toBe('tool_result');
    expect(second[2].content[0].tool_use_id).toBe('tu_1');
    expect(out.usage.inputTokens).toBe(3300);
    expect(out.usage.estimatedCost).toBeGreaterThan(0);
  });
});

describe('OpenAI adapter', () => {
  it('parses function calls and returns outputs by call_id', async () => {
    const { fn, calls } = mockFetch([
      { output: [{ type: 'function_call', call_id: 'c1', name: 'list_opportunities', arguments: '{}' }], usage: { input_tokens: 500, output_tokens: 20 } },
      { output: [{ type: 'message', content: [{ type: 'output_text', text: 'Four opportunities.' }] }], status: 'completed', usage: { input_tokens: 800, output_tokens: 30 } },
    ]);
    const out = await askAgent(new OpenAIProvider('k', 'gpt-6.1-terra', fn), 'List savings');
    expect(out.answer).toBe('Four opportunities.');
    const input = calls[1].body.input as { type?: string; call_id?: string }[];
    expect(input.some((i) => i.type === 'function_call_output' && i.call_id === 'c1')).toBe(true);
  });
});

describe('Gemini adapter', () => {
  it('maps functionCall and functionResponse parts', async () => {
    const { fn, calls } = mockFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: 'spend_breakdown', args: { period: 'this-month', dimension: 'provider' } } }] } }], usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 10 } },
      { candidates: [{ content: { parts: [{ text: 'OpenAI leads.' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 700, candidatesTokenCount: 12 } },
    ]);
    const out = await askAgent(new GeminiProvider('k', 'gemini-3.5-flash', fn), 'Which provider?');
    expect(out.answer).toBe('OpenAI leads.');
    expect(calls[0].url).toContain('gemini-3.5-flash:generateContent');
    const contents = calls[1].body.contents as { parts: { functionResponse?: unknown }[] }[];
    expect(contents[2].parts[0].functionResponse).toBeTruthy();
  });
});

describe('tools', () => {
  it('return figures from the shared analytics engine', () => {
    const records = getUsage();
    const inv = runTool('investigate_month', { month: '2026-11' }, records) as { month: string; changePct: number; anomalyStart: string | null };
    expect(inv.changePct).toBeGreaterThan(0.38);
    expect(inv.month).toBe('2026-11');
    expect(inv.anomalyStart === null || /^2026-11-\d{2}$/.test(inv.anomalyStart)).toBe(true);
    expect(() => runTool('nope', {}, records)).toThrow();
  });
});

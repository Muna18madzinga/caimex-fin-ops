import type { ChatMessage, ChatRequest, ChatResponse, LLMProvider, ToolCall } from '../../src/core/ai/types';

type FetchFn = typeof fetch;

async function postJson(fetchFn: FetchFn, url: string, headers: Record<string, string>, body: unknown) {
  const res = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`Provider returned ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

/* ---------------- Anthropic Messages API ---------------- */

export class AnthropicProvider implements LLMProvider {
  id = 'anthropic' as const;
  constructor(private apiKey: string, public model: string, private fetchFn: FetchFn = fetch) {}

  toWire(messages: ChatMessage[]) {
    const out: { role: 'user' | 'assistant'; content: unknown }[] = [];
    for (const m of messages) {
      if (m.role === 'user') out.push({ role: 'user', content: m.content });
      else if (m.role === 'assistant') {
        const blocks: unknown[] = [];
        if (m.content) blocks.push({ type: 'text', text: m.content });
        for (const c of m.toolCalls ?? []) blocks.push({ type: 'tool_use', id: c.id, name: c.name, input: c.args });
        out.push({ role: 'assistant', content: blocks });
      } else {
        const block = { type: 'tool_result', tool_use_id: m.toolCallId, content: m.content };
        const last = out[out.length - 1];
        if (last && last.role === 'user' && Array.isArray(last.content)) (last.content as unknown[]).push(block);
        else out.push({ role: 'user', content: [block] });
      }
    }
    return out;
  }

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const data = await postJson(
      this.fetchFn,
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01' },
      {
        model: this.model,
        max_tokens: req.maxTokens ?? 1500,
        system: req.system,
        messages: this.toWire(req.messages),
        tools: req.tools?.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
      },
    );
    const content = (data.content ?? []) as { type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }[];
    return {
      text: content.filter((b) => b.type === 'text').map((b) => b.text).join('\n'),
      toolCalls: content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id!, name: b.name!, args: b.input ?? {} })),
      usage: { inputTokens: data.usage?.input_tokens ?? 0, outputTokens: data.usage?.output_tokens ?? 0 },
      stopReason: data.stop_reason ?? 'unknown',
    };
  }
}

/* ---------------- OpenAI Responses API ---------------- */

export class OpenAIProvider implements LLMProvider {
  id = 'openai' as const;
  constructor(private apiKey: string, public model: string, private fetchFn: FetchFn = fetch) {}

  toWire(messages: ChatMessage[]) {
    const items: unknown[] = [];
    for (const m of messages) {
      if (m.role === 'user') items.push({ role: 'user', content: m.content });
      else if (m.role === 'assistant') {
        if (m.content) items.push({ role: 'assistant', content: m.content });
        for (const c of m.toolCalls ?? []) items.push({ type: 'function_call', call_id: c.id, name: c.name, arguments: JSON.stringify(c.args) });
      } else items.push({ type: 'function_call_output', call_id: m.toolCallId, output: m.content });
    }
    return items;
  }

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const data = await postJson(
      this.fetchFn,
      'https://api.openai.com/v1/responses',
      { authorization: `Bearer ${this.apiKey}` },
      {
        model: this.model,
        instructions: req.system,
        input: this.toWire(req.messages),
        max_output_tokens: req.maxTokens ?? 1500,
        tools: req.tools?.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters })),
      },
    );
    const output = (data.output ?? []) as { type: string; content?: { type: string; text?: string }[]; call_id?: string; name?: string; arguments?: string }[];
    const text = output
      .filter((o) => o.type === 'message')
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === 'output_text')
      .map((c) => c.text)
      .join('\n');
    const toolCalls: ToolCall[] = output
      .filter((o) => o.type === 'function_call')
      .map((o) => ({ id: o.call_id!, name: o.name!, args: JSON.parse(o.arguments || '{}') }));
    return {
      text,
      toolCalls,
      usage: { inputTokens: data.usage?.input_tokens ?? 0, outputTokens: data.usage?.output_tokens ?? 0 },
      stopReason: toolCalls.length ? 'tool_use' : data.status ?? 'completed',
    };
  }
}

/* ---------------- Google Gemini generateContent ---------------- */

export class GeminiProvider implements LLMProvider {
  id = 'google' as const;
  constructor(private apiKey: string, public model: string, private fetchFn: FetchFn = fetch) {}

  toWire(messages: ChatMessage[]) {
    const contents: { role: 'user' | 'model'; parts: unknown[] }[] = [];
    for (const m of messages) {
      if (m.role === 'user') contents.push({ role: 'user', parts: [{ text: m.content }] });
      else if (m.role === 'assistant') {
        const parts: unknown[] = [];
        if (m.content) parts.push({ text: m.content });
        for (const c of m.toolCalls ?? []) parts.push({ functionCall: { name: c.name, args: c.args } });
        contents.push({ role: 'model', parts });
      } else {
        const part = { functionResponse: { name: m.name, response: { content: m.content } } };
        const last = contents[contents.length - 1];
        if (last && last.role === 'user' && last.parts.every((p) => (p as object) && 'functionResponse' in (p as object))) last.parts.push(part);
        else contents.push({ role: 'user', parts: [part] });
      }
    }
    return contents;
  }

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const data = await postJson(this.fetchFn, url, { 'x-goog-api-key': this.apiKey }, {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: this.toWire(req.messages),
      tools: req.tools?.length ? [{ functionDeclarations: req.tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })) }] : undefined,
      generationConfig: { maxOutputTokens: req.maxTokens ?? 1500 },
    });
    const parts = (data.candidates?.[0]?.content?.parts ?? []) as { text?: string; functionCall?: { name: string; args?: Record<string, unknown> } }[];
    const toolCalls = parts
      .filter((p) => p.functionCall)
      .map((p, i) => ({ id: `${p.functionCall!.name}-${i}`, name: p.functionCall!.name, args: p.functionCall!.args ?? {} }));
    return {
      text: parts.filter((p) => p.text).map((p) => p.text).join('\n'),
      toolCalls,
      usage: { inputTokens: data.usageMetadata?.promptTokenCount ?? 0, outputTokens: (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0) },
      stopReason: toolCalls.length ? 'tool_use' : data.candidates?.[0]?.finishReason ?? 'STOP',
    };
  }
}

/* ---------------- Selection from environment ---------------- */

export const DEFAULT_MODELS = {
  anthropic: 'claude-sonnet-5-5',
  openai: 'gpt-6.1-terra',
  google: 'gemini-3.5-flash',
} as const;

export function providerStatus(env: NodeJS.ProcessEnv = process.env) {
  return [
    { id: 'anthropic', configured: Boolean(env.ANTHROPIC_API_KEY), model: env.CAIMEX_ANTHROPIC_MODEL || DEFAULT_MODELS.anthropic },
    { id: 'openai', configured: Boolean(env.OPENAI_API_KEY), model: env.CAIMEX_OPENAI_MODEL || DEFAULT_MODELS.openai },
    { id: 'google', configured: Boolean(env.GEMINI_API_KEY), model: env.CAIMEX_GEMINI_MODEL || DEFAULT_MODELS.google },
  ];
}

/** Picks CAIMEX_PROVIDER if set, otherwise the first provider with a key. Returns null when none is configured. */
export function createProviderFromEnv(env: NodeJS.ProcessEnv = process.env, fetchFn: FetchFn = fetch): LLMProvider | null {
  const status = providerStatus(env);
  const preferred = env.CAIMEX_PROVIDER;
  const pick = status.find((s) => s.configured && (!preferred || s.id === preferred)) ?? status.find((s) => s.configured);
  if (!pick) return null;
  if (pick.id === 'anthropic') return new AnthropicProvider(env.ANTHROPIC_API_KEY!, pick.model, fetchFn);
  if (pick.id === 'openai') return new OpenAIProvider(env.OPENAI_API_KEY!, pick.model, fetchFn);
  return new GeminiProvider(env.GEMINI_API_KEY!, pick.model, fetchFn);
}

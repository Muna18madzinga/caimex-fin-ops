import type { AskResponse, ChatMessage, LLMProvider } from '../../src/core/ai/types';
import { priceTokens, MODELS } from '../../src/core/data/rateCard';
import { TOOL_SPECS, runTool, summarise } from './tools';
import type { UsageRecord } from '../../src/core/data/generator';

const SYSTEM = `You are the Cost Insight Agent inside CAIMEX AI FinOps, working for Nexus Enterprises.
Answer questions about AI spend using only figures returned by your tools. Call tools before stating any number.
The tools receive the authenticated organisation's stored usage records. Do not make claims about other organisations.
Distinguish measured figures (spend, tokens, tasks) from estimates (hours saved, business value, forecasts).
Never claim a configuration change was made: you can only recommend. Keep answers under 180 words.`;

export const MAX_STEPS = 6;

/** Tool-use loop: the model calls CAIMEX analytics tools until it can answer. */
export async function askAgent(provider: LLMProvider, question: string, records: UsageRecord[] = [], synthetic = false): Promise<AskResponse> {
  const messages: ChatMessage[] = [{ role: 'user', content: question }];
  const steps: AskResponse['steps'] = [];
  let inputTokens = 0;
  let outputTokens = 0;

  for (let i = 0; i < MAX_STEPS; i++) {
    const sourceStatus = synthetic ? 'This organisation’s records are marked synthetic demonstration data.' : 'These are organisation records from the persistent ledger.';
    const res = await provider.chat({ system: `${SYSTEM}\n${sourceStatus}`, messages, tools: TOOL_SPECS });
    inputTokens += res.usage.inputTokens;
    outputTokens += res.usage.outputTokens;
    if (!res.toolCalls.length) {
      return { provider: provider.id, model: provider.model, answer: res.text, steps, usage: { inputTokens, outputTokens, estimatedCost: meter(provider.model, inputTokens, outputTokens) } };
    }
    messages.push({ role: 'assistant', content: res.text, toolCalls: res.toolCalls });
    for (const call of res.toolCalls) {
      let content: string;
      try {
        const result = runTool(call.name, call.args, records);
        content = JSON.stringify(result);
        steps.push({ tool: call.name, args: call.args, summary: summarise(call.name, result) });
      } catch (e) {
        content = JSON.stringify({ error: (e as Error).message });
        steps.push({ tool: call.name, args: call.args, summary: `error: ${(e as Error).message}` });
      }
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content });
    }
  }
  return {
    provider: provider.id, model: provider.model,
    answer: 'Stopped after the maximum number of tool steps without a final answer.',
    steps, usage: { inputTokens, outputTokens, estimatedCost: meter(provider.model, inputTokens, outputTokens) },
  };
}

/** CAIMEX meters its own LLM usage with the same rate card it applies to everyone else. */
function meter(model: string, inputTokens: number, outputTokens: number): number {
  if (!MODELS.some((m) => m.id === model)) return 0;
  return priceTokens(model, { inputTokens, cachedInputTokens: 0, outputTokens, reasoningTokens: 0 }).total;
}

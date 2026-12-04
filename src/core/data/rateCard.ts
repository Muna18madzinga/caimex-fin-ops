/**
 * Rate card: published list prices per 1M tokens (standard tier, short context).
 *
 * Retrieved from the providers' official pricing pages on 2026-12-04.
 * These are list prices, not Nexus Enterprises' contracted rates. Every cost in
 * CAIMEX is computed from this table multiplied by token counts, so replacing a
 * rate here re-prices the whole application consistently.
 */

export type ProviderId = 'openai' | 'anthropic' | 'google';
export type ModelTier = 'frontier' | 'balanced' | 'efficient';

export interface Provider {
  id: ProviderId;
  name: string;
  pricingUrl: string;
}

export interface ModelRate {
  id: string;
  name: string;
  provider: ProviderId;
  tier: ModelTier;
  /** USD per 1M uncached input tokens */
  inputPerM: number;
  /** USD per 1M cached input tokens (cache hit). null = not published on the page we checked. */
  cachedInputPerM: number | null;
  /** USD per 1M output tokens. Reasoning/thinking tokens are billed at this rate. */
  outputPerM: number;
  /** Whether the model emits separately reported reasoning tokens. */
  reportsReasoningTokens: boolean;
  note?: string;
}

export const RATE_CARD_RETRIEVED = '2026-12-04';

export const PROVIDERS: Provider[] = [
  { id: 'openai', name: 'OpenAI', pricingUrl: 'https://developers.openai.com/api/docs/pricing' },
  { id: 'anthropic', name: 'Anthropic', pricingUrl: 'https://platform.claude.com/docs/en/about-claude/pricing' },
  { id: 'google', name: 'Google', pricingUrl: 'https://ai.google.dev/gemini-api/docs/pricing' },
];

export const MODELS: ModelRate[] = [
  { id: 'gpt-6-astra', name: 'GPT-6 Astra', provider: 'openai', tier: 'frontier', inputPerM: 10, cachedInputPerM: 1, outputPerM: 50, reportsReasoningTokens: true },
  { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', provider: 'openai', tier: 'balanced', inputPerM: 2, cachedInputPerM: 0.1, outputPerM: 10, reportsReasoningTokens: true },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', provider: 'openai', tier: 'balanced', inputPerM: 1, cachedInputPerM: 0.05, outputPerM: 5, reportsReasoningTokens: false },
  { id: 'gpt-6-luna', name: 'GPT-6 Luna', provider: 'openai', tier: 'efficient', inputPerM: 0.1, cachedInputPerM: 0.01, outputPerM: 0.5, reportsReasoningTokens: false },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', provider: 'anthropic', tier: 'frontier', inputPerM: 4, cachedInputPerM: 0.2, outputPerM: 20, reportsReasoningTokens: true },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', provider: 'anthropic', tier: 'balanced', inputPerM: 2, cachedInputPerM: 0.1, outputPerM: 10, reportsReasoningTokens: false },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', provider: 'anthropic', tier: 'efficient', inputPerM: 0.1, cachedInputPerM: 0.01, outputPerM: 0.5, reportsReasoningTokens: false, note: 'Rate for prompts up to 100,000 tokens' },
  { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro', provider: 'google', tier: 'frontier', inputPerM: 2, cachedInputPerM: null, outputPerM: 12, reportsReasoningTokens: true, note: 'Preview model' },
  { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', provider: 'google', tier: 'balanced', inputPerM: 1.5, cachedInputPerM: null, outputPerM: 9, reportsReasoningTokens: true },
  { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite', provider: 'google', tier: 'efficient', inputPerM: 0.25, cachedInputPerM: null, outputPerM: 1.5, reportsReasoningTokens: false },
];

/** Batch APIs from all three providers are documented at a 50% discount on token prices. */
export const BATCH_DISCOUNT = 0.5;

const MODEL_INDEX = new Map(MODELS.map((m) => [m.id, m]));

export function getModel(id: string): ModelRate {
  const m = MODEL_INDEX.get(id);
  if (!m) throw new Error(`Unknown model: ${id}`);
  return m;
}

export function getProvider(id: ProviderId): Provider {
  const p = PROVIDERS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown provider: ${id}`);
  return p;
}

export interface TokenBundle {
  inputTokens: number; // uncached input
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
}

export interface CostBreakdown {
  input: number;
  cachedInput: number;
  output: number;
  reasoning: number;
  total: number;
}

/** Price a token bundle against a model's list rates. */
export function priceTokens(modelId: string, t: TokenBundle, discount = 0): CostBreakdown {
  const m = getModel(modelId);
  const cachedRate = m.cachedInputPerM ?? m.inputPerM;
  const k = 1 - discount;
  const input = (t.inputTokens * m.inputPerM * k) / 1e6;
  const cachedInput = (t.cachedInputTokens * cachedRate * k) / 1e6;
  const output = (t.outputTokens * m.outputPerM * k) / 1e6;
  const reasoning = (t.reasoningTokens * m.outputPerM * k) / 1e6;
  return { input, cachedInput, output, reasoning, total: input + cachedInput + output + reasoning };
}

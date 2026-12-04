/**
 * Provider-neutral contract for the LLM layer. Each provider adapter on the server
 * translates this into its own wire format (Anthropic Messages, OpenAI Responses,
 * Gemini generateContent), so agents never depend on one vendor.
 */

export interface ToolSpec {
  name: string;
  description: string;
  /** JSON Schema for the tool input. */
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export type ChatMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; name: string; content: string };

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
  tools?: ToolSpec[];
  maxTokens?: number;
}

export interface ChatUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface ChatResponse {
  text: string;
  toolCalls: ToolCall[];
  usage: ChatUsage;
  stopReason: string;
}

export interface LLMProvider {
  id: 'anthropic' | 'openai' | 'google';
  model: string;
  chat(req: ChatRequest): Promise<ChatResponse>;
}

/** Shape returned by POST /api/ai/ask */
export interface AskResponse {
  provider: string;
  model: string;
  answer: string;
  steps: { tool: string; args: Record<string, unknown>; summary: string }[];
  usage: ChatUsage & { estimatedCost: number };
}

export interface AiStatus {
  configured: boolean;
  active: { provider: string; model: string } | null;
  providers: { id: string; configured: boolean; model: string }[];
}

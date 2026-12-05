import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createProviderFromEnv, providerStatus } from './ai/providers';
import { askAgent } from './ai/agent';
import type { AiStatus } from '../src/core/ai/types';
import { MODELS, PROVIDERS, RATE_CARD_RETRIEVED } from '../src/core/data/rateCard';

const PORT = Number(process.env.PORT ?? 8787);

const selfUsage = { calls: 0, inputTokens: 0, outputTokens: 0, estimatedCost: 0 };
const chatLimits = new Map<string, { since: number; calls: number }>();

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 64_000) throw new Error('Request body too large');
    chunks.push(c as Buffer);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

export function status(): AiStatus {
  const provider = createProviderFromEnv();
  return { configured: Boolean(provider), active: provider ? { provider: provider.id, model: provider.model } : null, providers: providerStatus() };
}

export const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, { ok: true, service: 'caimex-api', time: new Date().toISOString() });
    if (req.method === 'GET' && url.pathname === '/api/ai/status') return send(res, 200, status());
    if (req.method === 'GET' && url.pathname === '/api/ai/usage') return send(res, 200, selfUsage);
    if (req.method === 'GET' && url.pathname === '/api/rate-card') return send(res, 200, { retrieved: RATE_CARD_RETRIEVED, providers: PROVIDERS, models: MODELS });
    if (req.method === 'POST' && url.pathname === '/api/ai/ask') {
      const token = process.env.CAIMEX_DEMO_TOKEN;
      const supplied = req.headers['x-caimex-token'];
      if (!token) return send(res, 503, { error: 'not_configured', message: 'AI chat access is disabled until a demo token is configured.' });
      const expected = Buffer.from(token);
      const actual = Buffer.from(typeof supplied === 'string' ? supplied : '');
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
        return send(res, 401, { error: 'unauthorized', message: 'A valid demo token is required.' });
      }
      const client = req.socket.remoteAddress ?? 'unknown';
      const now = Date.now();
      const limit = chatLimits.get(client);
      const current = limit && now - limit.since < 60_000 ? limit : { since: now, calls: 0 };
      if (current.calls >= 20) return send(res, 429, { error: 'rate_limited', message: 'Try again in a minute.' });
      current.calls += 1;
      chatLimits.set(client, current);
      const provider = createProviderFromEnv();
      if (!provider) {
        return send(res, 503, {
          error: 'not_configured',
          message: 'No model provider is configured. Set ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY on the API server.',
        });
      }
      const body = await readJson(req);
      const question = String(body.question ?? '').trim().slice(0, 2000);
      if (!question) return send(res, 400, { error: 'empty_question', message: 'Enter a question for the agent.' });
      const result = await askAgent(provider, question);
      selfUsage.calls++;
      selfUsage.inputTokens += result.usage.inputTokens;
      selfUsage.outputTokens += result.usage.outputTokens;
      selfUsage.estimatedCost += result.usage.estimatedCost;
      return send(res, 200, result);
    }
    return send(res, 404, { error: 'not_found' });
  } catch (e) {
    console.error('CAIMEX provider request failed', e);
    return send(res, 502, { error: 'upstream_error', message: 'The AI provider request failed.' });
  }
});

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  server.listen(PORT, process.env.CAIMEX_BIND_HOST ?? '127.0.0.1', () => {
    const s = status();
    console.log(`CAIMEX API listening on http://localhost:${PORT}`);
    console.log(s.active ? `LLM provider: ${s.active.provider} (${s.active.model})` : 'LLM provider: none configured (deterministic agents only)');
  });
}

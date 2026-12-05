import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createProviderFromEnv, providerStatus } from './ai/providers';
import { askAgent } from './ai/agent';
import type { AiStatus } from '../src/core/ai/types';
import type { UsageRecord } from '../src/core/data/generator';
import { MODELS, PROVIDERS, RATE_CARD_RETRIEVED } from '../src/core/data/rateCard';

const PORT = Number(process.env.PORT ?? 8787);

const chatLimits = new Map<string, { since: number; calls: number }>();
const BACKEND_URL = process.env.CAIMEX_BACKEND_URL ?? 'http://127.0.0.1:8000';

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
    if (req.method === 'GET' && url.pathname === '/api/rate-card') return send(res, 200, { retrieved: RATE_CARD_RETRIEVED, providers: PROVIDERS, models: MODELS });
    if (req.method === 'POST' && url.pathname === '/api/ai/ask') {
      const authorization = req.headers.authorization;
      if (!authorization?.startsWith('Bearer ') || authorization.length > 8192) {
        return send(res, 401, { error: 'unauthorized', message: 'Sign in before asking the cost insight agent.' });
      }
      const client = req.socket.remoteAddress ?? 'unknown';
      const now = Date.now();
      const limit = chatLimits.get(client);
      const current = limit && now - limit.since < 60_000 ? limit : { since: now, calls: 0 };
      if (current.calls >= 20) return send(res, 429, { error: 'rate_limited', message: 'Try again in a minute.' });
      current.calls += 1;
      chatLimits.set(client, current);
      const body = await readJson(req);
      const question = String(body.question ?? '').trim().slice(0, 2000);
      if (!question) return send(res, 400, { error: 'empty_question', message: 'Enter a question for the agent.' });
      const contextResponse = await fetch(`${BACKEND_URL}/api/v1/ai-context`, {
        headers: { authorization },
        signal: AbortSignal.timeout(10_000),
      });
      if (!contextResponse.ok) {
        return send(res, contextResponse.status === 401 || contextResponse.status === 403 ? contextResponse.status : 503, {
          error: 'context_unavailable', message: contextResponse.status === 401 || contextResponse.status === 403
            ? 'Your session cannot access this organisation.' : 'Organisation usage data is temporarily unavailable.',
        });
      }
      const context = await contextResponse.json() as { usage?: UsageRecord[]; synthetic?: boolean; currency?: string };
      if (!Array.isArray(context.usage) || context.usage.length > 10_000) {
        return send(res, 503, { error: 'invalid_context', message: 'The organisation usage context is invalid.' });
      }
      const provider = createProviderFromEnv();
      if (!provider) {
        return send(res, 503, { error: 'not_configured', message: 'No model provider is configured on the API server.' });
      }
      const result = await askAgent(provider, question, context.usage, context.synthetic ?? false);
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

# Test and verification results

Run on 2026-12-04 07:12 UTC, Node v22.23.5.

## Type check (`npm run typecheck`)
```
tsc -b: 0 errors
```

## Lint (`npm run lint`)
```
eslint: 0 problems
```

## Unit and API tests (`npm test`)
```
 ✓ src/core/core.test.ts > dataset > is deterministic 19ms
 ✓ src/core/core.test.ts > dataset > prices every record from the rate card 30ms
 ✓ src/core/core.test.ts > dataset > only references models on the rate card 1ms
 ✓ src/core/core.test.ts > dataset > reconciles totals across every dimension 9ms
 ✓ src/core/core.test.ts > dataset > applies filters consistently 6ms
 ✓ src/core/core.test.ts > budgets > org budget is the sum of department budgets 0ms
 ✓ src/core/core.test.ts > investigation > detects the November increase of about 40% 0ms
 ✓ src/core/core.test.ts > investigation > attributes the full change across agents 0ms
 ✓ src/core/core.test.ts > investigation > finds the model change and the cache regression 1ms
 ✓ src/core/core.test.ts > investigation > recommends an alternative that meets quality and latency 0ms
 ✓ src/core/core.test.ts > optimisation > computes savings as current minus projected run-rate 0ms
 ✓ src/core/core.test.ts > optimisation > replays a policy over real usage 0ms
 ✓ src/core/core.test.ts > optimisation > measures completed optimisations from the data 1ms
 ✓ src/core/core.test.ts > forecast > starts from the last actual and responds to scenarios 10ms
 ✓ src/core/core.test.ts > forecast > department outlook sums to the org forecast 14ms
 ✓ src/core/core.test.ts > roi > reconciles value across departments and agents 29ms
 ✓ src/core/core.test.ts > agents > produces activity for all five CAIMEX agents 46ms
 ✓ src/core/core.test.ts > agents > registry costs reconcile with the dataset 10ms
 ✓ server/ai/providers.test.ts > provider selection > returns null without keys and honours CAIMEX_PROVIDER 1ms
 ✓ server/ai/providers.test.ts > provider selection > reports not configured when the server has no keys 0ms
 ✓ server/ai/providers.test.ts > Anthropic adapter > runs a tool loop against CAIMEX analytics 62ms
 ✓ server/ai/providers.test.ts > OpenAI adapter > parses function calls and returns outputs by call_id 1ms
 ✓ server/ai/providers.test.ts > Gemini adapter > maps functionCall and functionResponse parts 1ms
 ✓ server/ai/providers.test.ts > tools > return figures from the shared analytics engine 9ms
 Test Files  2 passed (2)
      Tests  24 passed (24)
```

## Production build (`npm run build`)
```
dist/index.html                                                     0.51 kB │ gzip:   0.32 kB
dist/assets/instrument-sans-latin-ext-wdth-normal-C5E2Gvlv.woff2   18.85 kB
dist/assets/instrument-sans-latin-wdth-normal-BVScPF0l.woff2       57.33 kB
dist/assets/index-BpJA-mi5.css                                     47.27 kB │ gzip:   8.60 kB
dist/assets/index-DlYoyr8m.js                                     914.35 kB │ gzip: 261.56 kB
✓ built in 524ms
```

## End-to-end tests (`npm run e2e`, Playwright, Chrome, 1440 × 960 and 390 × 844)
```
  ✓   1 [desktop] › tests/e2e/app.spec.ts:23:1 › navigates between all seven modules (2.2s)
  ✓   2 [desktop] › tests/e2e/app.spec.ts:40:1 › overview totals reconcile with usage analytics and react to the period filter (845ms)
  ✓   3 [desktop] › tests/e2e/app.spec.ts:50:1 › usage filters, pagination and the transaction drawer work (1.5s)
  ✓   4 [desktop] › tests/e2e/app.spec.ts:68:1 › investigation runs, waits for approval, executes in sandbox and verifies (6.0s)
  ✓   5 [desktop] › tests/e2e/app.spec.ts:85:1 › an optimisation can be rejected with an audit comment (747ms)
  ✓   6 [desktop] › tests/e2e/app.spec.ts:93:1 › editing a budget re-plans the department outlook (651ms)
  ✓   7 [desktop] › tests/e2e/app.spec.ts:103:1 › notifications open, link and can be marked read (719ms)
  ✓   8 [desktop] › tests/e2e/app.spec.ts:113:1 › agent drawer shows model history and anomaly link (814ms)
  ✓   9 [desktop] › tests/e2e/app.spec.ts:124:1 › ROI separates measured and estimated figures (611ms)
  ✓  10 [desktop] › tests/e2e/app.spec.ts:131:1 › mobile layout exposes navigation through the menu (1.1s)
  10 passed (16.0s)
```

## Reconciliation checks

Asserted in `src/core/core.test.ts` and in the end-to-end suite:

- Every usage record's cost equals its tokens × the rate card (input, cached input, output, reasoning).
- Totals by provider, model, department, project, agent, month and day each equal the grand total.
- November 2026 spend ($249.6k) is the same on the overview, usage analytics, agent registry, ROI model spend and investigation screens.
- The investigation's per-agent attribution sums exactly to the month-on-month change (+$71.4k, +40.1%).
- Each opportunity's saving equals current run-rate minus projected run-rate; replay savings equal actual minus replayed cost.
- Department forecasts sum to the organisation forecast; fiscal-year projection equals actuals plus forecast.
- ROI value and operating cost reconcile across departments and agents.

## Screenshot inspection

All seven Devpost images were captured by `npm run screenshots` from the production build (`vite preview`) with the API server running, at 1440 × 960. The capture script fails on any console error, page error or HTTP status of 400 or above; the final run reported none. Each image was opened and checked for overlap, empty charts, loading states and clipped text.

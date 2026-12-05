import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.')) throw error;
      return nextResolve(`${specifier}.ts`, context);
    }
  },
});
const { getUsage } = await import('../src/core/data/generator.ts');
const { getBudget, BUDGET_MONTHS } = await import('../src/core/data/budgets.ts');
const { DEPARTMENTS, EVAL_SUITES, ORG, VALUE_REALISATION, WORKLOADS } = await import('../src/core/data/catalog.ts');
const { MODELS, PROVIDERS, RATE_CARD_RETRIEVED } = await import('../src/core/data/rateCard.ts');
const { detectOpportunities, replayPolicy } = await import('../src/core/optimisation.ts');
const { addDays } = await import('../src/core/time.ts');

const proposals = detectOpportunities();
const replays = Object.fromEntries(proposals.map((proposal) => {
  const from = proposal.detectedOn > '2026-11-01' ? addDays(proposal.detectedOn, -1) : '2026-11-01';
  return [proposal.id, replayPolicy(proposal.policy, from)];
}));
process.stdout.write(JSON.stringify({
  synthetic: true, usage: getUsage(), org: ORG, departments: DEPARTMENTS, workloads: WORKLOADS,
  models: MODELS, providers: PROVIDERS, retrieved: RATE_CARD_RETRIEVED, evaluations: EVAL_SUITES,
  budgets: Object.fromEntries(DEPARTMENTS.flatMap(({ id }) =>
    BUDGET_MONTHS.map((month) => [`${id}:${month}`, getBudget(id, month)]),
  )),
  valueRealisation: VALUE_REALISATION, proposals, replays,
}));

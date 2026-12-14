// Re-exports the scripted boss bots of tests/works/bosses/bosses.test.mjs (counterweightBot, registrarBot, weighmasterBot, matronBot, abbessBot, scrivenerBot,
// passiveBot, playToWin) for the evidence tools, without running that file's tests: 'node:test' is
// resolved to an inert stub for that one importer only.
import * as mod from 'node:module';

const STUB = 'data:text/javascript,' + encodeURIComponent('const t = () => {}; export default t; export const test = t, describe = t, it = t;');
const fromBossTests = ctx => !!(ctx.parentURL && ctx.parentURL.endsWith('/tests/works/bosses/bosses.test.mjs'));
if (mod.registerHooks) {
  mod.registerHooks({ resolve: (spec, ctx, next) => (spec === 'node:test' && fromBossTests(ctx) ? { url: STUB, shortCircuit: true } : next(spec, ctx)) });
} else {
  mod.register('data:text/javascript,' + encodeURIComponent(`const STUB = ${JSON.stringify(STUB)};
export async function resolve(spec, ctx, next) {
  if (spec === 'node:test' && ctx.parentURL && ctx.parentURL.endsWith('/tests/works/bosses/bosses.test.mjs')) return { url: STUB, shortCircuit: true };
  return next(spec, ctx);
}`));
}
const B = await import('../../tests/works/bosses/bosses.test.mjs');
export const { counterweightBot, registrarBot, weighmasterBot, matronBot, abbessBot, scrivenerBot, passiveBot, playToWin } = B;

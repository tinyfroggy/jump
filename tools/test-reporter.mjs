// Node test reporter used by tools/check.mjs (DEVX-7): prints failures and the slowest test files
// with their durations, so a slowdown is visible in the one gate everyone runs. The default dot
// reporter hides per-file times. Node 22+ reporter API (default async generator).
import path from 'node:path';

export default async function* reporter(source) {
  const files = [], failures = [];
  for await (const event of source) {
    const d = event.data || {};
    if (event.type === 'test:complete' && d.nesting === 0 && d.file && d.name && d.name.endsWith('.test.mjs') && d.details && typeof d.details.duration_ms === 'number') {
      files.push({ file: path.relative(process.cwd(), d.file).split(path.sep).join('/'), ms: d.details.duration_ms });
    }
    if (event.type === 'test:fail') {
      const err = d.details && (d.details.error || d.details.cause && d.details.cause.error);
      const msg = err ? String(err.cause && err.cause.message || err.message || err).split('\n').slice(0, 6).join('\n      ') : (d.details && d.details.error ? String(d.details.error) : 'failed');
      failures.push(`${d.file ? path.relative(process.cwd(), d.file).split(path.sep).join('/') + ' › ' : ''}${d.name || 'test'}\n      ${msg}`);
    }
  }
  for (const f of failures) yield `\nFAIL ${f}\n`;
  const total = files.reduce((s, f) => s + f.ms, 0);
  files.sort((a, b) => b.ms - a.ms);
  yield `\ntest files: ${files.length}, file time ${(total / 1000).toFixed(1)} s; slowest:\n`;
  for (const f of files.slice(0, 12)) yield `      ${(f.ms / 1000).toFixed(2).padStart(6)} s  ${f.file}\n`;
  if (files.length > 12) yield `      (+${files.length - 12} faster files)\n`;
}

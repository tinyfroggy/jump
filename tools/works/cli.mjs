// One plain named line for an operator error, never a Node stack trace with absolute
// paths (the pattern tools/works/author-works.mjs already uses for the editors).
// guardCli(tool, root) is called at the top of a tool's main run only (never on import):
// it turns an uncaught throw or a rejected top-level await into `<tool>: <message>` and
// exit 1. The message is the failing command's own stderr when there is one (git/gh),
// else the error's first meaningful line, with this checkout's root path stripped.
export function plainMessage(e, root) {
  const stderr = e && e.stderr ? String(e.stderr).trim() : '';
  let msg = stderr || String((e && e.message) || e);
  const lines = msg.split('\n').filter(l => l.trim() && !/^\s+at\s/.test(l) && !/^Command failed:/.test(l) && !/^Node\.js v/.test(l));
  msg = (lines[0] || msg.split('\n')[0].replace(/^Command failed:\s*\S+(?:\s+\S+)*\s*/, '') || 'internal error').trim();
  if (root) msg = msg.split(root).join('');
  msg = msg.replace(/\s+imported from \S+$/, '').replace(/^file:\/\//, '');
  return msg || 'internal error';
}

export function guardCli(tool, root) {
  const handler = e => {
    console.error(`${tool}: ${plainMessage(e, root)}`);
    process.exit(1);
  };
  process.on('uncaughtException', handler);
  process.on('unhandledRejection', handler);
}

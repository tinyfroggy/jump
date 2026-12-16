// The environment for a child process that must find its own git repository.
// Git hooks run with GIT_DIR (and sometimes GIT_WORK_TREE, GIT_INDEX_FILE, ...)
// pointing at the repository being pushed. A child that inherits them acts on that
// repository whatever folder it works in: a test fixture's `git -C <tmp> init` then
// rewrites the real repository's config and HEAD. These variables are dropped;
// everything else (PATH, HOME, PLAYWRIGHT_CORE, GIT_TERMINAL_PROMPT, ...) is kept.
export const GIT_REPO_VARS = Object.freeze([
  'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_PREFIX',
  'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE', 'GIT_QUARANTINE_PATH',
]);

export function childEnv(env = process.env) {
  const out = { ...env };
  for (const k of GIT_REPO_VARS) delete out[k];
  return out;
}

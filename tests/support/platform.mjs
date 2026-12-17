// What the machine running the tests can do. A few tools tests are built on things only
// Linux and macOS have (POSIX signals, symlinks without Developer Mode, mkfifo, chmod,
// shell-script stand-ins for gh). On Windows they skip, by name, instead of failing every
// push from a Windows contributor; everywhere else they run in full, and the owner's merge
// check runs them all. Off Windows a missing tool still fails the test, as before.
import { spawnSync } from 'node:child_process';

export const WINDOWS = process.platform === 'win32';

// `{ skip: posixOnly('symlinks') }`: the skip reason on Windows, false elsewhere.
export const posixOnly = what => (WINDOWS ? `needs ${what}, which Windows does not have` : false);

// `{ skip: needsOnWindows('python3') }`: skip on Windows only when the command is missing.
export const needsOnWindows = (cmd, args = ['--version']) => {
  if (!WINDOWS) return false;
  const r = spawnSync(cmd, args, { stdio: 'ignore', windowsHide: true, timeout: 15000 });
  return r.status === 0 ? false : `needs ${cmd}, which is not installed here`;
};

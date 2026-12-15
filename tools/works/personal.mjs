// Personal/generated data guards shared by tools/check.mjs (the "no generated or personal
// files" step) and tools/pack-windows.mjs (scrubbing a share copy). One definition, so the
// two can never drift: a shape the packer removes is a shape the check refuses, and back.
//
//   badAddedFile(file)     a committed path the repo must never gain (rule 7): a dist/
//                          folder anywhere, a media/ZIP file, the shipped-data snapshot,
//                          or a planning note at any depth. Report media under reports/
//                          is the one exception: milestone reports there carry pictures
//                          by design, while review media stays on the pr-pictures branch.
//   isPersonalLine(line)   a text line carrying an email address or a home-folder path
//                          (/home/<name>/, /Users/<name>/, or a drive Users folder with
//                          either slash, with or without a trailing slash). The repo's
//                          one public bot address (noreply@anthropic.com, in the package
//                          verifiers' allowlists) is not personal data and passes; test
//                          fixtures are not scanned at all (personalInCommit skips
//                          tests/, where synthetic samples live).
//   scrubPersonal(text)    the same shapes rewritten for a shared copy: home paths become
//                          ~/ and emails become [email]. Web URLs are left alone; file:
//                          URLs and glued paths (a/home/…) are home paths and are scrubbed.
//   personalInCommit(root, sha)
//                          the check step itself: fails (never throws) when origin/main
//                          is missing, flags bad added paths, and greps only the files
//                          this change touches (added, modified or renamed) — personal
//                          strings already on main are history, not this branch's doing.
import { execFileSync } from 'node:child_process';

const EMAIL = '[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}';
export const EMAIL_RE = new RegExp(EMAIL);
const HOME_RE = /\/(?:home|Users)\/[A-Za-z0-9._-]+/;
const WIN_RE = /[A-Za-z]:[/\\]Users[/\\][A-Za-z0-9._-]+/;

// git grep -E patterns (one per -e), the same three shapes as the regexes above.
export const GREP_PATTERNS = [
  EMAIL,
  '/(home|Users)/[A-Za-z0-9._-]+',
  '[A-Za-z]:[/\\\\]Users[/\\\\][A-Za-z0-9._-]+',
];

const OTHER_BAD_RE = /(^|\/)dist\/|custom-data\.shipped\.json$|(^|\/)(BIT-TASKS|JUMP-CURRENT-STATE|MASTER-PLAN|M4)\.md$/;
const MEDIA_RE = /\.(png|gif|jpe?g|mp4|webm|mov)$/i;
export function badAddedFile(file) {
  const f = String(file).replaceAll('\\', '/');
  if (MEDIA_RE.test(f)) return !f.startsWith('reports/'); // report pictures, see header
  if (/\.zip$/i.test(f)) return true;
  return OTHER_BAD_RE.test(f);
}

const allowedEmail = e => e.toLowerCase() === 'noreply@anthropic.com';

export function isPersonalLine(line) {
  const emails = String(line).match(new RegExp(EMAIL, 'g')) || [];
  if (emails.some(e => !allowedEmail(e))) return true;
  const rest = emails.reduce((s, e) => s.split(e).join(''), String(line));
  return HOME_RE.test(rest) || WIN_RE.test(rest);
}

// A path tail after the user name: ordinary segments, plus spaced segments (a user name
// containing a space, then a file under it). A spaced segment only counts when a slash
// follows its words, so prose after a bare home dir is not eaten (D3-2). No literal
// example path here: this file is itself scanned by the personal-data check.
const PATH_TAIL = String.raw`(?:(?:[ \t]+[A-Za-z0-9._~%+\-]+)*[ \t]*[/\\][^\s"'\x60)\]<>]*|[/\\][^\s"'\x60)\]<>]*)*`;
export function scrubPersonal(text) {
  // Web URLs are not home folders: mask them out, scrub the rest, put them back. A file:
  // URL is a home path in disguise, so it is not masked; nor is a glued path (a/home/…),
  // which the old lookbehind (excluding word chars, ':' and '/') wrongly protected.
  const urls = [];
  const masked = String(text).replace(/\b(?:https?|ftp):\/\/[^\s"'`)\]<>]+/g, u => {
    urls.push(u);
    return `\u0001${urls.length - 1}\u0002`;
  });
  const scrubbed = masked
    .replace(new RegExp(String.raw`\bfile:(?:\/\/[^\s"'\x60)\]<>]*?)?\/(?:home|Users)\/[A-Za-z0-9._-]+` + PATH_TAIL, 'g'), '~/')
    .replace(new RegExp(String.raw`[A-Za-z]:[/\\]Users[/\\][A-Za-z0-9._-]+` + PATH_TAIL, 'g'), '~/')
    .replace(new RegExp(String.raw`\/(?:home|Users)\/[A-Za-z0-9._-]+` + PATH_TAIL, 'g'), '~/')
    .replace(new RegExp(EMAIL, 'g'), '[email]');
  return urls.reduce((s, u, i) => s.split(`\u0001${i}\u0002`).join(u), scrubbed);
}

export function personalInCommit(root, sha) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  let base;
  try { base = git('merge-base', sha, 'origin/main'); }
  catch { return { ok: false, bad: [], personal: [], error: 'origin/main not found (run git fetch origin first)' }; }
  const names = filter => git('diff', '--name-only', `--diff-filter=${filter}`, base, sha).split('\n').filter(Boolean);
  const bad = names('AR').filter(badAddedFile);
  const changed = names('AMR').filter(f => !f.startsWith('tests/'));
  let personal = [];
  if (changed.length) {
    let hit = '';
    try {
      hit = execFileSync('git', ['-C', root, 'grep', '-nIE', ...GREP_PATTERNS.flatMap(p => ['-e', p]), sha, '--', ...changed],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      if (e.status !== 1) throw e; // git grep exits 1 for "no matches", which is the pass case
      hit = String(e.stdout || '');
    }
    personal = hit.split('\n').filter(Boolean).filter(isPersonalLine);
  }
  return { ok: !bad.length && !personal.length, bad, personal, base };
}

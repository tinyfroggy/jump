// Personal/generated data guards shared by tools/check.mjs (the "no generated or personal
// files" step) and tools/pack-windows.mjs (scrubbing a share copy). One definition, so the
// two can never drift: a shape the packer removes is a shape the check refuses, and back.
//
//   badAddedFile(file)     a committed path the repo must never gain (rule 7): a dist/
//                          folder anywhere, a media/ZIP file, the shipped-data snapshot,
//                          or a planning note at any depth. Report media under reports/
//                          is one exception: milestone reports there carry pictures
//                          by design, while review media stays on the pr-pictures branch.
//                          The game's own sound files (audio/game/<sfx|spot|bed|music>/
//                          <name>.ogg) are the other: the page plays them.
//   isPersonalLine(line)   a text line carrying an email address or a home-folder path
//                          (/home/<name>/, /Users/<name>/, or a drive Users folder with
//                          either slash, with or without a trailing slash), in any case
//                          and with repeated slashes. User names may start with a
//                          non-ASCII letter or ~/%/+ (D5-17), backslash separators and
//                          a relative home-or-Users path at a word boundary count too.
//                          Web URLs are exempt (the packer
//                          keeps them verbatim); file: URLs are not. The repo's one
//                          public bot address (noreply@anthropic.com, in the package
//                          verifiers' allowlists) is not personal data and passes; test
//                          fixtures are not scanned at all (personalInCommit skips
//                          tests/, where synthetic samples live).
//   scrubPersonal(text)    the same shapes rewritten for a shared copy: home paths become
//                          ~/ and emails become [email]. Web URLs are left alone; file:
//                          URLs and glued paths (a/home/…) are home paths and are scrubbed.
//   personalInCommit(root, sha)
//                          the check step itself: fails (never throws) when origin/main
//                          is missing, flags bad added paths, and scans only the lines
//                          this change adds (the diff against the merge base) — personal
//                          strings already on main are history, not this branch's doing,
//                          even in a file the branch touches or purely renames (D5-5).
//                          A symlink's target is its added line, so a symlink to a home
//                          path flags whatever its typechange/added status (D5-6).
//                          File names come from `git diff -z` (never C-quoted), the diff
//                          treats binary files as text, so a non-ASCII or magic-looking
//                          name cannot exempt a file (D4-6). Outputs are bounded by an
//                          explicit large maxBuffer and a timeout, so >1 MB of hits
//                          fail by name instead of hanging forever (D5-4).
import { execFileSync } from 'node:child_process';

// E-mail shapes (D6-7): letters/digits in any script, combining marks (an
// accent as its own code point), an apostrophe inside the local part, a
// quoted local part (which may hold spaces), and underscores in domain
// labels all name the same personal address. An ASCII-only class matched
// only a suffix of such an address and left the rest behind when scrubbing.
//
// The final label must hold at least one letter: audio score velocity tokens
// put digits before and after the at-sign (for example 8@0.55), and a
// numeric-only TLD is not a real address. Without this, scrubPersonal and
// isPersonalLine rewrote and flagged the game's own score data (R-PLAY-4).
const EMAIL = String.raw`(?:[\p{L}\p{M}\p{N}._%+~\-]+(?:['\u2019][\p{L}\p{M}\p{N}._%+~\-]+)*|"[^"\r\n]+")@[\p{L}\p{M}\p{N}_\-]+(?:\.[\p{L}\p{M}\p{N}_\-]+)*\.(?=[\p{L}\p{M}\p{N}_\-]*\p{L})[\p{L}\p{M}\p{N}_\-]{2,}`;
export const EMAIL_RE = new RegExp(EMAIL, 'u');
// Case-insensitive with repeated slashes: an upper-case home segment or a
// doubled slash names the same home path (D4-6). No literal example path in
// these comments: this file is itself scanned by the personal-data check.
// User names: letters/digits in any script (an accented first letter counts),
// combining marks, plus ._~%+- so ~bob, %bob and +bob count as first
// characters too (D5-17), and an apostrophe between name parts (D6-7).
const WORD_CHARS = String.raw`[\p{L}\p{M}\p{N}._~%+\-]+`;
const USER = String.raw`${WORD_CHARS}(?:['\u2019]${WORD_CHARS})*`;
const HOME_RE = new RegExp(String.raw`[/\\]+(?:home|Users)[/\\]+${USER}`, 'iu');
const WIN_RE = new RegExp(String.raw`[A-Za-z]:[/\\]*Users[/\\]+${USER}`, 'iu');
// A relative home-or-Users path at a word boundary (line start, after a space, quote
// or bracket): not preceded by a word/dot/slash character, which the absolute
// separator form above already covers.
const REL_RE = new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}._~%+\-/\\])(?:home|Users)[/\\]+${USER}`, 'iu');

const OTHER_BAD_RE = /(^|\/)dist\/|custom-data\.shipped\.json$|(^|\/)\.custom-data-renames\.json$|(^|\/)(BIT-TASKS|JUMP-CURRENT-STATE|MASTER-PLAN|M4)\.md$/i;
const MEDIA_RE = /\.(png|gif|jpe?g|webp|avif|bmp|tiff?|mp3|wav|ogg|oga|opus|flac|m4a|log|mp4|webm|mov|avi|mkv)$/i;
// The game's rendered sound files (tools/audio/strudel/render.mjs): Ogg/Opus in one of
// audio/game/{sfx,spot,bed,music}/, nothing else and no deeper folders. They are game content the page loads,
// not review media; every other audio file anywhere is still refused.
const GAME_AUDIO_RE = /^audio\/game\/(?:sfx|spot|bed|music)\/[a-z0-9][a-z0-9_.-]*\.ogg$/i;
const ARCHIVE_RE = /\.(zip|7z|rar|tar|tgz|tbz2|txz|tar\.gz|tar\.bz2|tar\.xz)$/i;
export function badAddedFile(file) {
  // A trailing space must not defeat the extension anchors (D6-8).
  let f = String(file).replaceAll('\\', '/').replace(/\s+$/, '');
  // A C-quoted name (git quotes non-ASCII paths) must not defeat the anchors.
  if (f.length > 1 && f.startsWith('"') && f.endsWith('"')) f = f.slice(1, -1);
  if (GAME_AUDIO_RE.test(f)) return false; // the game's own sound files, see header
  if (MEDIA_RE.test(f)) return !f.startsWith('reports/'); // report pictures, see header
  if (ARCHIVE_RE.test(f)) return true;
  return OTHER_BAD_RE.test(f);
}

const allowedEmail = e => e.toLowerCase() === 'noreply@anthropic.com';
// The same web-URL shape scrubPersonal masks out (D4-7): a URL the packer
// keeps verbatim must not be a line the check refuses. file: URLs stay home
// paths, and a real home path next to a URL still flags.
const WEB_URL_RE = /\b(?:https?|ftp):\/\/[^\s"'`)\]<>]+/g;

export function isPersonalLine(line) {
  const s = String(line).replace(WEB_URL_RE, ' ');
  const emails = s.match(new RegExp(EMAIL, 'gu')) || [];
  if (emails.some(e => !allowedEmail(e))) return true;
  const rest = emails.reduce((t, e) => t.split(e).join(''), s);
  return HOME_RE.test(rest) || WIN_RE.test(rest) || REL_RE.test(rest);
}

// A path tail after the user name: ordinary segments, plus spaced segments (a user name
// containing a space, then a file under it). A spaced segment counts when a slash
// follows its words, so prose after a bare home dir is not eaten (D3-2); it also
// counts at the very end of the path text (end of line, a closing quote or
// punctuation), which is where a final surname word sits (D6-7) -- prose words
// followed by more words still do not count. An apostrophe between letters is
// part of a segment, a closing single quote is not. No literal example path
// here: this file is itself scanned by the personal-data check.
const PATH_SEG = String.raw`[^\s"'\x60)\]<>]*(?:['\u2019](?=[\p{L}\p{M}\p{N}])[^\s"'\x60)\]<>]*)*`;
const PATH_TAIL = String.raw`(?:(?:[ \t]+${USER})*[ \t]*[/\\]${PATH_SEG}|[/\\]${PATH_SEG}|[ \t]+${USER}(?=[ \t]*(?:$|[\r\n"'\x60)\]},:;.!?])))*`;
export function scrubPersonal(text) {
  // Web URLs are not home folders: mask them out, scrub the rest, put them back. A file:
  // URL is a home path in disguise, so it is not masked; nor is a glued path (a/home/…),
  // which the old lookbehind (excluding word chars, ':' and '/') wrongly protected.
  // The placeholder token is chosen absent from the input, so a crafted sequence
  // already in the text can never be rewritten by the restore step (D5-18).
  const source = String(text);
  let marker = '\u0001JUMP-WEB-URL-';
  while (source.includes(marker)) marker += '~';
  const urls = [];
  const masked = source.replace(/\b(?:https?|ftp):\/\/[^\s"'`)\]<>]+/g, u => {
    urls.push(u);
    return `${marker}${urls.length - 1}\u0002`;
  });
  const scrubbed = masked
    .replace(new RegExp(String.raw`\bfile:(?:\/\/[^\s"'\x60)\]<>]*?)?[/\\]+(?:home|Users)[/\\]+${USER}` + PATH_TAIL, 'giu'), '~/')
    .replace(new RegExp(String.raw`[A-Za-z]:[/\\]*Users[/\\]+${USER}` + PATH_TAIL, 'giu'), '~/')
    .replace(new RegExp(String.raw`[/\\]+(?:home|Users)[/\\]+${USER}` + PATH_TAIL, 'giu'), '~/')
    .replace(new RegExp(String.raw`(?<![\p{L}\p{N}._~%+\-/\\])(?:home|Users)[/\\]+${USER}` + PATH_TAIL, 'giu'), '~/')
    .replace(new RegExp(EMAIL, 'gu'), '[email]');
  return urls.reduce((s, u, i) => s.split(`${marker}${i}\u0002`).join(u), scrubbed);
}

// Bounded git output (D5-4): the default 1 MB maxBuffer makes spawnSync hang
// once grep/diff output passes it, with no timeout to ever fail the step.
const GIT_OPTS = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 128 << 20, timeout: 60000, windowsHide: true };

export function personalInCommit(root, sha) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], GIT_OPTS).trim();
  let base;
  try { base = git('merge-base', sha, 'origin/main'); }
  catch { return { ok: false, bad: [], personal: [], error: 'origin/main not found (run git fetch origin first)' }; }
  try {
    // -z: raw NUL-terminated names, never C-quoted — a non-ASCII name reaches
    // badAddedFile as itself instead of as a quoted string that matches
    // nothing (D4-6).
    const names = filter => git('diff', '--name-only', '-z', `--diff-filter=${filter}`, base, sha).split('\0').filter(Boolean);
    const bad = names('AR').filter(badAddedFile);
    // Only the lines this change adds (D5-5): a zero-context diff, binary files
    // as text, tests/ excluded. Heads/hunks are tracked so a content line that
    // merely looks like a diff header is still only read as content inside a
    // hunk. A symlink's target is its (only) added line, so typechanged and
    // added symlinks to home paths flag here too (D5-6).
    const diff = execFileSync('git', ['-C', root, 'diff', '--no-color', '--text', '-U0', base, sha, '--', '.', ':(exclude)tests'], GIT_OPTS);
    const personal = [];
    // The game's sound files (GAME_AUDIO_RE, real files, not symlinks) are compressed audio: as
    // text their bytes now and then look like a path, so their content is not read.
    let file = '', inHunk = false, link = false;
    for (const line of String(diff).split('\n')) {
      if (line.startsWith('diff --git ')) { inHunk = false; file = ''; link = false; continue; }
      if (!inHunk && /^(?:new file |new )?mode 120000/.test(line)) { link = true; continue; }
      if (!inHunk && line.startsWith('+++ ')) {
        const p = line.slice(4);
        file = p.startsWith('b/') ? p.slice(2) : p;
        continue;
      }
      if (line.startsWith('@@')) { inHunk = true; continue; }
      if (!inHunk || !line.startsWith('+')) continue;
      if (!link && GAME_AUDIO_RE.test(file)) continue;
      const added = line.slice(1);
      if (isPersonalLine(added)) personal.push(file && file !== '/dev/null' ? `${file}: ${added}` : added);
    }
    return { ok: !bad.length && !personal.length, bad, personal, base };
  } catch (e) {
    // Never throws (the header contract, and check.mjs's named-steps promise):
    // a bad sha or a failed/timed-out git call is a named failure instead.
    const first = String((e && e.stderr) || (e && e.message) || e).split('\n').map(s => s.trim()).find(Boolean) || 'internal error';
    return { ok: false, bad: [], personal: [], error: `could not diff the commit against origin/main (${first.slice(0, 160)})` };
  }
}

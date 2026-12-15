#!/usr/bin/env python3
"""Build the delivery archive of JUMP - The Unending Works: dist/JUMP-THE-UNENDING-WORKS.zip.

    python3 tools/works/package.py --dry-run          # list what would go in, check the docs; no zip
    python3 tools/works/package.py [--label TEXT]     # build (refuses while a delivery doc is missing)

Files come from the working tree through an explicit include list (no Git command is run, nothing
outside the list can slip in):
- the game, playable from the archive root: index.html, js/, assets/ (if present), package.json,
  tools/serve.mjs;
- tests/ and the fixtures they read (reports/jump-movement-evolution/data/), tools/works/;
- the delivery docs from reports/jump-metroidvania/delivery/ (START.md at the root, the rest in
  docs/);
- generated media and evidence (dist/works/, Git-ignored): gallery/, clips/, map/, evidence/ under
  media/ (the gallery's relative links to ../clips and ../map keep working).
Excluded everywhere: .git, node_modules, caches, dotfiles, secrets (.env, keys, credentials),
private saves, analytics exports, temporary frame folders, and the brief / planning files
(M4.md, MASTER-PLAN.md, BIT-TASKS.md, JUMP-CURRENT-STATE.md, anything from an attachments folder).
Local paths inside shipped text are replaced by <repo> / <home> / <tmp> (any user's
home folder, not only the operator's), symlinks are never followed, and a leak check
over every shipped text file refuses the build if a home path or personal e-mail
survives (tests/ fixtures, which hold synthetic samples by design, are exempt).
Generated here: MANIFEST.txt (path, bytes, sha256 of every other file) and SHA256SUMS.txt.
Deterministic: sorted entries, fixed timestamps. Run tools/works/verify-package.py afterwards.
"""
import argparse, hashlib, os, re, sys, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DELIVERY = os.path.join(ROOT, 'reports', 'jump-metroidvania', 'delivery')
MEDIA = os.path.join(ROOT, 'dist', 'works')
NAME = 'JUMP-THE-UNENDING-WORKS.zip'
TOP = 'JUMP-THE-UNENDING-WORKS'
DOCS = ['START.md', 'PLAYER-GUIDE.md', 'CONTROLS.md', 'SPOILER-MAP.md', 'ROUTES.md', 'TEST-RESULTS.md',
        'LIMITATIONS.md', 'PROVENANCE.md', 'DEVIATIONS.md']
ROOT_DOCS = {'START.md'}
FIXED_TIME = (2026, 1, 1, 0, 0, 0)
HOME = os.path.expanduser('~')

# (source relative to ROOT, destination in the archive, recursive)
CODE = [
    ('index.html', 'index.html', False),
    ('package.json', 'package.json', False),
    ('js', 'js', True),
    ('assets', 'assets', True),
    ('tools/serve.mjs', 'tools/serve.mjs', False),
    ('tests', 'tests', True),
    ('reports/jump-movement-evolution/data', 'reports/jump-movement-evolution/data', True),  # read by tests/engine/movement.test.mjs
    ('tools/works', 'tools/works', True),
]
MEDIA_DIRS = ['gallery', 'clips', 'map', 'evidence']
# Route-bot evidence (written by tools/works/reach*.mjs and routes*.mjs), carried when present.
# reach-trajectories.json (raw per-step trajectories, ~26 MB) stays out: regenerate it with the tool.
OPTIONAL_MEDIA = [('routes', 'media/routes'), ('reach.json', 'media/reach.json')]
PRIVATE_NAMES = {'M4.md', 'MASTER-PLAN.md', 'BIT-TASKS.md', 'JUMP-CURRENT-STATE.md'}
SKIP_DIRS = {'.git', 'node_modules', '__pycache__', '.cache', 'cache', '.parcel-cache', '.vite', 'attachments'}
KEYS = re.compile(r'(^\.env|\.pem$|\.key$|\.p12$|\.pfx$|id_rsa|id_ed25519)', re.I)
SECRET = re.compile(r'(credential|secret|token|password|\.sqlite$|\.db$)', re.I)
CODE_EXT = ('.js', '.mjs', '.py', '.html')
PRIVATE_DATA = re.compile(r'(analytics|localstorage|\.save$|save-dump|storage-dump)', re.I)
TEXT = ('.json', '.md', '.txt', '.log', '.csv', '.html')


def excluded(rel):
    parts = rel.split('/')
    name = parts[-1]
    if any(p in SKIP_DIRS or p.startswith('.') for p in parts):
        return 'hidden / cache / vcs / attachment'
    if name in PRIVATE_NAMES:
        return 'brief or planning file'
    if KEYS.search(name):
        return 'key / env file'
    # Name heuristics apply to data, not to source code (js/works/playdata/analytics.js is game code).
    if not name.endswith(CODE_EXT) and SECRET.search(name):
        return 'secret-like name'
    if not name.endswith(CODE_EXT) and PRIVATE_DATA.search(name):
        return 'private data / analytics'
    if name.endswith(('.pyc', '.part', '.tmp', '.swp')) or name.startswith('.frames-'):
        return 'temporary'
    return None


# User-name bytes: ASCII plus any non-ASCII byte (a UTF-8 accented first letter
# counts), plus ~/%/+ first characters (D5-17); either slash direction, a
# drive-relative C:Users form, and a relative home-or-Users path at a boundary.
_USER_B = rb"[A-Za-z0-9._~%+\-\x80-\xff]+(?:'[A-Za-z0-9._~%+\-\x80-\xff]+)*"
HOME_RE = re.compile(rb'(?:[/\\]+(?:home|Users)[/\\]+|(?<![A-Za-z0-9._~%+\-/\\])(?:home|Users)[/\\]+)' + _USER_B, re.I)
WIN_HOME_RE = re.compile(rb'[A-Za-z]:[/\\]*Users[/\\]+' + _USER_B, re.I)
# Any-script bytes (UTF-8 sequences are \x80-\xff bytes here), a quoted local
# part, and underscore domain labels -- the D6-7 shapes of personal.mjs.
EMAIL_RE = re.compile(rb'(?:[A-Za-z0-9._%+\-\x80-\xff\']+|"[^"\r\n]+")@[A-Za-z0-9._%+\-\x80-\xff]+\.[A-Za-z\x80-\xff]{2,}')
EMAIL_OK = (b'@anthropic.com', b'@example.com', b'@example.invalid', b'@users.noreply.github.com')
# Scrubbing is stricter than the leak check: only the repo's public bot
# addresses survive a scrub, every other e-mail in shipped text becomes
# [email] (as the JS scrubber in tools/works/personal.mjs does).
EMAIL_SCRUB_OK = (b'@anthropic.com', b'@users.noreply.github.com')


def _scrub_email(m):
    return m.group(0) if m.group(0).lower().endswith(EMAIL_SCRUB_OK) else b'[email]'


def scrub(b, scrub_email=True):
    b = b.replace(ROOT.encode(), b'<repo>')
    b = b.replace(HOME.encode(), b'<home>')
    b = HOME_RE.sub(b'<home>', b)
    b = WIN_HOME_RE.sub(b'<home>', b)
    b = re.sub(rb'/tmp/[A-Za-z0-9._/-]+', b'<tmp>', b)
    if scrub_email:
        b = EMAIL_RE.sub(_scrub_email, b)
    return b


def walk(src, dest, recursive, files, skipped, text_scrub=False):
    path = os.path.join(ROOT, src)
    if not os.path.exists(path):
        return False
    if os.path.isfile(path):
        items = [(path, dest)]
    else:
        items = []
        for dp, dns, fns in os.walk(path):
            dns.sort()
            dns[:] = [d for d in dns if not os.path.islink(os.path.join(dp, d))]
            rel_dir = os.path.relpath(dp, path).replace(os.sep, '/')
            if not recursive and rel_dir != '.':
                continue
            for fn in sorted(fns):
                rel = fn if rel_dir == '.' else f'{rel_dir}/{fn}'
                items.append((os.path.join(dp, fn), f'{dest}/{rel}'))
    for full, arc in items:
        why = excluded(os.path.relpath(full, ROOT).replace(os.sep, '/'))
        if why:
            skipped.append((arc, why))
            continue
        if os.path.islink(full):
            # A symlink's target is outside the include list: never follow it
            # into the archive (D4-5).
            skipped.append((arc, 'symlink (not followed)'))
            continue
        with open(full, 'rb') as f:
            b = f.read()
        # Scrub home paths in every shipped text tree, not only generated
        # evidence (the packer ships the working tree, scratch files included).
        # tests/ keeps its synthetic fixtures; code files keep their strings
        # (an e-mail there is a leak-check PROBLEM, not a silent rewrite), so
        # e-mail scrubbing applies to text/data files and all of media/.
        if arc.endswith(TEXT) and not arc.startswith('tests/'):
            scrub_email = text_scrub or not arc.endswith(CODE_EXT)
            b = scrub(b, scrub_email=scrub_email)
        files[arc] = b
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true', help='list and check only, write nothing')
    ap.add_argument('--out', default=os.path.join(ROOT, 'dist'))
    ap.add_argument('--label', default='', help='free text recorded in MANIFEST.txt (e.g. the commit)')
    ap.add_argument('--draft', metavar='ZIP', help='build a DRAFT archive at this path even with delivery docs missing '
                    '(to exercise verify-package.py); never the final dist/ archive')
    a = ap.parse_args()

    files, skipped, problems = {}, [], []
    for src, dest, rec in CODE:
        if not walk(src, dest, rec, files, skipped) and src not in ('assets',):
            problems.append(f'missing {src}')
    missing_docs = [d for d in DOCS if not os.path.isfile(os.path.join(DELIVERY, d))]
    for d in DOCS:
        p = os.path.join(DELIVERY, d)
        if os.path.isfile(p) and not os.path.islink(p):
            with open(p, 'rb') as f:
                files[d if d in ROOT_DOCS else f'docs/{d}'] = scrub(f.read())
    extra = sorted(fn for fn in os.listdir(DELIVERY) if fn.endswith('.md') and fn not in DOCS and fn not in PRIVATE_NAMES) if os.path.isdir(DELIVERY) else []
    for fn in extra:
        with open(os.path.join(DELIVERY, fn), 'rb') as f:
            files[f'docs/{fn}'] = scrub(f.read())
    for d in MEDIA_DIRS:
        if not walk(os.path.join('dist', 'works', d), f'media/{d}', True, files, skipped, text_scrub=True):
            problems.append(f'missing dist/works/{d} (generate it: see tools/works/*.mjs)')
    for src, dst in OPTIONAL_MEDIA:
        sp = os.path.join(MEDIA, src)
        if os.path.isdir(sp):
            walk(os.path.join('dist', 'works', src), dst, True, files, skipped, text_scrub=True)
        elif os.path.isfile(sp):
            with open(sp, 'rb') as f:
                files[dst] = scrub(f.read())

    # Media sanity: every clip in the clips index exists, the gallery exists.
    for need in ['media/gallery/index.html', 'media/map/spoiler-map.png', 'media/clips/index.json', 'media/evidence/smoke.json', 'media/evidence/perf.json', 'index.html', 'tools/serve.mjs', 'js/main.js']:
        if need not in files:
            problems.append(f'missing {need}')
    # Leaks: no planning file names anywhere, and no home path or personal
    # e-mail left in any shipped text (source trees included, not only media/;
    # tests/ holds synthetic fixtures by design, so only the operator's own
    # real paths are checked there) (D4-5).
    for p, b in files.items():
        if p.rsplit('/', 1)[-1] in PRIVATE_NAMES:
            problems.append(f'private file {p}')
        if not p.endswith(TEXT):
            continue
        if HOME.encode() in b or ROOT.encode() in b:
            problems.append(f'local path left in {p}')
        if p.startswith('tests/'):
            continue
        if HOME_RE.search(b) or WIN_HOME_RE.search(b):
            problems.append(f'home path left in {p}')
        for m in EMAIL_RE.findall(b):
            if not m.lower().endswith(EMAIL_OK):
                problems.append(f'e-mail left in {p}')
                break

    total = sum(len(b) for b in files.values())
    by_top = {}
    for p, b in files.items():
        k = p.split('/')[0] if '/' in p else '(root)'
        if p.startswith('media/'):
            k = '/'.join(p.split('/')[:2])
        n, s = by_top.get(k, (0, 0))
        by_top[k] = (n + 1, s + len(b))
    print(f'{len(files)} files, {total / 1048576:.1f} MB before compression')
    for k in sorted(by_top):
        print(f'  {k:28} {by_top[k][0]:5} files {by_top[k][1] / 1048576:8.2f} MB')
    print(f'excluded: {len(skipped)}' + ''.join(f'\n  {p} ({why})' for p, why in skipped[:40]) + ('\n  ...' if len(skipped) > 40 else ''))
    print('delivery docs: ' + ', '.join(f'{d} {"ok" if d not in missing_docs else "MISSING"}' for d in DOCS))
    if extra:
        print('extra delivery docs included: ' + ', '.join(extra))
    for p in problems:
        print('PROBLEM: ' + p)

    if a.dry_run:
        print('dry run: no archive written' + (f' (a real build would refuse: {len(missing_docs)} delivery doc(s) missing)' if missing_docs else ''))
        return 0 if not problems else 1
    if a.draft and os.path.abspath(a.draft) == os.path.join(os.path.abspath(a.out), NAME):
        sys.exit('--draft must not write the final archive path')
    if missing_docs and not a.draft:
        sys.exit(f'refusing to build: delivery docs missing: {", ".join(missing_docs)}')
    if problems and not a.draft:
        sys.exit('refusing to build: ' + '; '.join(problems))
    if a.draft:
        a.label = (a.label + ' ' if a.label else '') + f'DRAFT (not for delivery; missing docs: {", ".join(missing_docs) or "none"})'

    manifest = ['# JUMP - The Unending Works: file manifest (path, bytes, sha256). Generated by tools/works/package.py.']
    if a.label:
        manifest.append(f'# {a.label}')
    manifest.append('')
    sums = []
    for p in sorted(files):
        h = hashlib.sha256(files[p]).hexdigest()
        manifest.append(f'{p}\t{len(files[p])}\t{h}')
        sums.append(f'{h}  {p}')
    files['MANIFEST.txt'] = ('\n'.join(manifest) + '\n').encode()
    files['SHA256SUMS.txt'] = ('\n'.join(sums) + '\n').encode()

    out = os.path.abspath(a.draft) if a.draft else os.path.join(a.out, NAME)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    tmp = out + '.part'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in sorted(files):
            info = zipfile.ZipInfo(f'{TOP}/{p}', FIXED_TIME)
            info.external_attr = 0o644 << 16
            info.compress_type = zipfile.ZIP_STORED if p.endswith(('.webm', '.mp4', '.png')) else zipfile.ZIP_DEFLATED
            z.writestr(info, files[p])
    os.replace(tmp, out)
    with open(out, 'rb') as f:
        digest = hashlib.sha256(f.read()).hexdigest()
    with open(out + '.sha256', 'w') as f:
        f.write(f'{digest}  {os.path.basename(out)}\n')
    print(f'{out}\n{len(files)} files, {os.path.getsize(out)} bytes, sha256 {digest}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

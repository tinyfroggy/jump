#!/usr/bin/env python3
"""Build the M4.1 delivery archive: dist/JUMP-M4.1-ARTISTIC-EXCELLENCE-FINAL.zip.

    python3 tools/m41/package.py [--base ace80fb] [--out dist]

- Code (playable/, source/) comes from `git archive HEAD`: the committed state only, with no Git
  history and no untracked or user-owned files.
- Documents come from reports/m4.1-artistic-excellence/ (START-HERE.md and EXECUTIVE-SUMMARY.md go
  to the root, the rest to docs/). STATE.md is the internal restart note and is skipped.
- Generated material comes from Git-ignored places:
  - dist/m41/gallery: the offline gallery, with its stills and video;
  - dist/m41/review-out: the reviewer outputs and the scoring key;
  - dist/m41/validate-m41b and dist/m41/browser2: validation logs;
  - dist/m41/perf: performance data;
  - dist/m41/baseline-validate: the M4 baseline logs.
  Analytics exports are left out. Local paths in the logs are replaced by <repo> / <home>.
- Generated here: engineering/COMMITS.md, engineering/MANIFEST.txt, engineering/SHA256SUMS.txt.
Run tools/m41/verify-package.py afterwards.
"""
import argparse, hashlib, io, os, re, subprocess, sys, tarfile, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REPORT = os.path.join(ROOT, 'reports', 'm4.1-artistic-excellence')
D = os.path.join(ROOT, 'dist', 'm41')
TOP = 'JUMP-M4.1-ARTISTIC-EXCELLENCE'
NAME = 'JUMP-M4.1-ARTISTIC-EXCELLENCE-FINAL.zip'
ROOT_DOCS = ['START-HERE.md', 'EXECUTIVE-SUMMARY.md']
SKIP_DOCS = {'STATE.md'}
FIXTURES = ('reports/jump-movement-evolution/data/',)  # read by tests/engine/movement.test.mjs
FIXED_TIME = (2026, 1, 1, 0, 0, 0)
HOME = os.path.expanduser('~')


def git(*args):
    return subprocess.check_output(['git', '-C', ROOT, *args]).decode()


def head_files():
    data = subprocess.check_output(['git', '-C', ROOT, 'archive', '--format=tar', 'HEAD'])
    out = {}
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        for m in tar.getmembers():
            if m.isfile():
                out[m.name] = tar.extractfile(m).read()
    return out


def read(path):
    with open(path, 'rb') as f:
        return f.read()


def scrub(b):
    """Local paths out of logs: the repository root, the home folder, temp folders."""
    b = b.replace(ROOT.encode(), b'<repo>')
    b = b.replace(os.path.join(os.path.dirname(ROOT), 'jump-m4').encode(), b'<m4-repo>')
    b = b.replace(HOME.encode(), b'<home>')
    return re.sub(rb'/tmp/[A-Za-z0-9._/-]+', b'<tmp>', b)


def add_tree(files, src, dest, keep=lambda rel: True, text_scrub=False):
    if not os.path.isdir(src):
        sys.exit(f'missing {src}: generate it first (see docs/REPRODUCE.md)')
    for dp, dns, fns in os.walk(src):
        dns[:] = sorted(n for n in dns if not n.startswith('.'))
        for fn in sorted(fns):
            rel = os.path.relpath(os.path.join(dp, fn), src).replace(os.sep, '/')
            if fn.startswith('.') or not keep(rel):
                continue
            b = read(os.path.join(dp, fn))
            files[f'{dest}/{rel}'] = scrub(b) if text_scrub and fn.endswith(('.txt', '.json', '.log', '.md')) else b


def commits_md(base):
    log = git('log', '--reverse', '--format=### %h  %ad%n%n%s%n%n%b', '--date=short', f'{base}..HEAD')
    stat = git('diff', '--stat', base, 'HEAD', '--', 'js', 'tests', 'tools', 'index.html', 'package.json')
    head = git('rev-parse', 'HEAD').strip()
    branch = git('rev-parse', '--abbrev-ref', 'HEAD').strip()
    return (f'# Commit history (M4.1)\n\nBranch `{branch}`, from `{base}` (M4, branch m4-visual-identity) to `{head}`.\n'
            'Not merged and not pushed. The archive contains no Git history; this file is the record.\n\n'
            f'{log}\n## Code change summary\n\n```\n{stat}```\n')


PLAYABLE_README = """# Playable build: JUMP M4.1 "Artistic Excellence"

```sh
node tools/serve.mjs        # or: npm start  ->  http://127.0.0.1:8080/
```

Open the URL in a desktop browser. `PORT=9000 node tools/serve.mjs` picks another port.
Without Node: run `python3 -m http.server 8080` in this folder. Opening index.html from disk
(file://) does not work, because browsers block ES modules there.

There is nothing to install or build, and nothing is sent over the network. Saves, settings and
local play data stay in this browser (localStorage). Saves from M4 load unchanged.

Comparison switches (presentation only, never saved):
- `?hero=m4` shows the M4 hero;
- `?scene=monolith|vista|bays|hall` (R08) and `?scene=trunks|tank|lift` (R06) show the scene competition;
- `?home=threshold|overlook|gantry` shows the title-scene competition.
"""

PLAYABLE_PACKAGE = '{\n  "name": "jump-m41-playable",\n  "private": true,\n  "type": "module",\n  "scripts": {\n    "start": "node tools/serve.mjs"\n  }\n}\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default='ace80fb')
    ap.add_argument('--out', default=os.path.join(ROOT, 'dist'))
    a = ap.parse_args()
    if git('status', '--porcelain', '--', 'js', 'tests', 'tools', 'index.html', 'package.json').strip():
        sys.exit('uncommitted code changes: commit them first (the archive is built from HEAD)')

    files = {}
    for p, b in head_files().items():
        if p.startswith('reports/') and not p.startswith(FIXTURES):
            continue
        files[f'source/{p}'] = b
        if p == 'index.html' or p.startswith('js/') or p == 'tools/serve.mjs':
            files[f'playable/{p}'] = b
    files['playable/package.json'] = PLAYABLE_PACKAGE.encode()
    files['playable/README.md'] = PLAYABLE_README.encode()

    for fn in sorted(os.listdir(REPORT)):
        if not fn.endswith('.md') or fn in SKIP_DOCS:
            continue
        files[fn if fn in ROOT_DOCS else f'docs/{fn}'] = read(os.path.join(REPORT, fn))
    for d in ROOT_DOCS:
        if d not in files:
            sys.exit(f'missing {d}')

    add_tree(files, os.path.join(D, 'gallery'), 'gallery')
    add_tree(files, os.path.join(D, 'review-out'), 'review', text_scrub=True)
    no_analytics = lambda rel: 'analytics' not in rel
    add_tree(files, os.path.join(D, 'validate-m41b'), 'validation/node', keep=no_analytics, text_scrub=True)
    add_tree(files, os.path.join(D, 'browser2'), 'validation/browser', keep=lambda rel: not rel.endswith('.sh'), text_scrub=True)
    add_tree(files, os.path.join(D, 'perf'), 'validation/performance', text_scrub=True)
    add_tree(files, os.path.join(D, 'baseline-validate'), 'validation/baseline-m4', keep=no_analytics, text_scrub=True)

    files['engineering/COMMITS.md'] = commits_md(a.base).encode()
    manifest = ['# File manifest: path, bytes (generated by tools/m41/package.py)', '']
    sums = []
    for p in sorted(files):
        manifest.append(f'{p}\t{len(files[p])}')
        sums.append(f'{hashlib.sha256(files[p]).hexdigest()}  {p}')
    files['engineering/MANIFEST.txt'] = ('\n'.join(manifest) + '\n').encode()
    files['engineering/SHA256SUMS.txt'] = ('\n'.join(sums) + '\n').encode()

    os.makedirs(a.out, exist_ok=True)
    out = os.path.join(a.out, NAME)
    tmp = out + '.part'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in sorted(files):
            info = zipfile.ZipInfo(f'{TOP}/{p}', FIXED_TIME)
            info.external_attr = 0o644 << 16
            info.compress_type = zipfile.ZIP_STORED if p.endswith(('.mp4', '.png')) else zipfile.ZIP_DEFLATED
            z.writestr(info, files[p])
    os.replace(tmp, out)
    digest = hashlib.sha256(read(out)).hexdigest()
    print(f'{out}\n{len(files)} files, {os.path.getsize(out)} bytes, sha256 {digest}')


if __name__ == '__main__':
    main()

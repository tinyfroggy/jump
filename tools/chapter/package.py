#!/usr/bin/env python3
"""Build the M3 delivery archive: dist/JUMP-M3-THE-FIRST-TRIAL-FINAL.zip.

    python3 tools/chapter/package.py [--base d67ec75] [--out dist]

- Code (playable/ and source/) comes from `git archive HEAD`: exactly the committed state, with no
  Git history and no uncommitted or untracked files (user-owned files never enter the archive).
- The report folders come from reports/m3-first-trial/ on disk, including the media that Git
  ignores. Redundant capture byproducts (per-room frame dumps, the raw death demo already cut as
  clip-05) are skipped.
- Generated here: engineering/COMMITS.md, engineering/MANIFEST.txt, engineering/SHA256SUMS.txt.
Run tools/chapter/verify-package.py afterwards.
"""
import argparse, hashlib, io, os, subprocess, sys, tarfile, time, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REPORT = os.path.join(ROOT, 'reports', 'm3-first-trial')
TOP = 'JUMP-M3-THE-FIRST-TRIAL'
NAME = 'JUMP-M3-THE-FIRST-TRIAL-FINAL.zip'

DOC_DIRS = ['research', 'design', 'validation', 'review', 'engineering', 'media']
ROOT_DOCS = ['START-HERE.md', 'EXECUTIVE-SUMMARY.md']
PLAYABLE = ('index.html', 'js/', 'tools/serve.mjs')
SKIP_MEDIA = ('media/gameplay/death-retry-demo.mp4', 'media/gameplay/death-retry-demo.json')
SKIP_PARTS = ('-rooms/', '/.frames', '/.cam/')
FIXTURES = ('reports/jump-movement-evolution/data/',)  # read by tests/engine/movement.test.mjs
FIXED_TIME = (2026, 1, 1, 0, 0, 0)  # stable timestamps inside the archive


def git(*args):
    return subprocess.check_output(['git', '-C', ROOT, *args]).decode()


def head_files():
    """{path: bytes} for every file committed at HEAD."""
    data = subprocess.check_output(['git', '-C', ROOT, 'archive', '--format=tar', 'HEAD'])
    out = {}
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        for m in tar.getmembers():
            if m.isfile():
                out[m.name] = tar.extractfile(m).read()
    return out


def commits_md(base):
    log = git('log', '--reverse', '--format=### %h  %ad%n%n%s%n%n%b', '--date=short', f'{base}..HEAD')
    stat = git('diff', '--stat', base, 'HEAD', '--', 'js', 'tests', 'tools', 'index.html', 'package.json')
    head = git('rev-parse', 'HEAD').strip()
    branch = git('rev-parse', '--abbrev-ref', 'HEAD').strip()
    return (f'# Commit history (M3)\n\nBranch `{branch}`, from `{base}` (M2.1) to `{head}`.\n'
            'Not merged and not pushed. The archive contains no Git history; this file is the record.\n\n'
            f'{log}\n## Code change summary\n\n```\n{stat}```\n')


PLAYABLE_README = """# Playable build: The First Trial

```sh
node tools/serve.mjs        # or: npm start  ->  http://127.0.0.1:8080/
```

Open the URL in a desktop browser and choose **The First Trial: Begin**.
Use `PORT=9000 node tools/serve.mjs` to pick another port.

**No Node?** Run `python3 -m http.server 8080` in this folder. Opening index.html straight
from disk (file://) does not work: browsers block ES modules there.

There is nothing to install or build, and nothing is sent over the network. Saves and the local
play data stay in this browser (localStorage).

Controls: ../review/CONTROLS.md (press H in game).
"""

PLAYABLE_PACKAGE = '{\n  "name": "jump-first-trial-playable",\n  "private": true,\n  "type": "module",\n  "scripts": {\n    "start": "node tools/serve.mjs"\n  }\n}\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default='d67ec75')
    ap.add_argument('--out', default=os.path.join(ROOT, 'dist'))
    a = ap.parse_args()

    if git('status', '--porcelain', '--', 'js', 'tests', 'tools', 'index.html', 'package.json').strip():
        sys.exit('uncommitted code changes: commit them first (the archive is built from HEAD)')

    files = {}  # archive path (under TOP) -> bytes
    code = head_files()
    for p, b in code.items():
        if p.startswith('reports/') and not p.startswith(FIXTURES):
            continue  # milestone reports stay out (the M3 report is added below), except test fixtures
        files[f'source/{p}'] = b
        if p == 'index.html' or p.startswith('js/') or p == 'tools/serve.mjs':
            files[f'playable/{p}'] = b
    files['playable/package.json'] = PLAYABLE_PACKAGE.encode()
    files['playable/README.md'] = PLAYABLE_README.encode()

    for d in ROOT_DOCS:
        files[d] = open(os.path.join(REPORT, d), 'rb').read()
    for d in DOC_DIRS:
        for dp, dns, fns in os.walk(os.path.join(REPORT, d)):
            dns[:] = sorted(n for n in dns if not n.startswith('.'))
            for fn in sorted(fns):
                full = os.path.join(dp, fn)
                rel = os.path.relpath(full, REPORT).replace(os.sep, '/')
                if fn.startswith('.') or rel in SKIP_MEDIA or any(s in '/' + rel for s in SKIP_PARTS):
                    continue
                files[rel] = open(full, 'rb').read()

    files['engineering/COMMITS.md'] = commits_md(a.base).encode()
    manifest = ['# File manifest: path, bytes (generated by tools/chapter/package.py)', '']
    sums = []
    for p in sorted(files):
        manifest.append(f'{p}\t{len(files[p])}')
        sums.append(f'{hashlib.sha256(files[p]).hexdigest()}  {p}')
    files['engineering/MANIFEST.txt'] = ('\n'.join(manifest) + '\n').encode()
    files['engineering/SHA256SUMS.txt'] = ('\n'.join(sums) + '\n').encode()  # every file except this one

    os.makedirs(a.out, exist_ok=True)
    out = os.path.join(a.out, NAME)
    tmp = out + '.part'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in sorted(files):
            info = zipfile.ZipInfo(f'{TOP}/{p}', FIXED_TIME)
            info.external_attr = 0o644 << 16
            stored = p.endswith(('.mp4', '.png'))  # already compressed
            info.compress_type = zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED
            z.writestr(info, files[p])
    os.replace(tmp, out)
    digest = hashlib.sha256(open(out, 'rb').read()).hexdigest()
    with open(out + '.sha256', 'w') as f:
        f.write(f'{digest}  {NAME}\n')
    print(f'{out}\n{len(files)} files, {os.path.getsize(out)} bytes, sha256 {digest}')


if __name__ == '__main__':
    main()

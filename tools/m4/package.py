#!/usr/bin/env python3
"""Build the M4 delivery archive: dist/JUMP-M4-VISUAL-IDENTITY-FINAL.zip (M4.md section 26).

    python3 tools/m4/package.py [--base 7aff828] [--out dist]

- Code (playable/ and source/) comes from `git archive HEAD`: exactly the committed state, with no
  Git history and no uncommitted or untracked files, so user-owned files never enter the archive.
- Documents come from reports/m4-visual-identity/ on disk. Generated images and media are added
  from places Git ignores:
  - dist/m4-art: palettes and asset library;
  - dist/m4-evidence/concepts: concept renders;
  - dist/m4-gallery: the offline gallery;
  - reports/m4-visual-identity/media: videos;
  - dist/m4-evidence/perf.json: performance data.
- Skipped: per-room frame dumps, capture frame caches, the internal STATE.md.
- Generated here: engineering/COMMITS.md, engineering/MANIFEST.txt, engineering/SHA256SUMS.txt.
Run tools/m4/verify-package.py afterwards.
"""
import argparse, hashlib, io, os, subprocess, sys, tarfile, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REPORT = os.path.join(ROOT, 'reports', 'm4-visual-identity')
DIST = os.path.join(ROOT, 'dist')
TOP = 'JUMP-M4-VISUAL-IDENTITY'
NAME = 'JUMP-M4-VISUAL-IDENTITY-FINAL.zip'

DOC_DIRS = ['research', 'art-direction', 'validation', 'licensing', 'designer-review', 'engineering', 'media']
ROOT_DOCS = ['START-HERE.md', 'EXECUTIVE-SUMMARY.md']
SKIP_PARTS = ('-rooms/', '/.frames', '/.cam/')
FIXTURES = ('reports/jump-movement-evolution/data/',)  # read by tests/movement.test.mjs
FIXED_TIME = (2026, 1, 1, 0, 0, 0)  # stable timestamps inside the archive
# One representative final still per zone (art-direction/zone-identities/zone-<zone>.png).
ZONE_STILLS = {'gate': 'entry-r02.png', 'bellows': 'entry-r05.png', 'forge': 'entry-r07.png',
               'slag': 'entry-r11.png', 'spire': 'entry-r13.png', 'heart': 'boss-phase2.png'}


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


def read(path):
    with open(path, 'rb') as f:
        return f.read()


def add_tree(files, src, dest, keep=lambda rel: True):
    """Add every regular file under src as dest/<relative path>; dot-files and frame dumps skipped."""
    if not os.path.isdir(src):
        sys.exit(f'missing {src}: generate it first (see engineering/REPRODUCE.md)')
    for dp, dns, fns in os.walk(src):
        dns[:] = sorted(n for n in dns if not n.startswith('.'))
        for fn in sorted(fns):
            rel = os.path.relpath(os.path.join(dp, fn), src).replace(os.sep, '/')
            path = f'{dest}/{rel}' if dest else rel
            if fn.startswith('.') or any(s in '/' + path for s in SKIP_PARTS) or not keep(rel):
                continue
            files[path] = read(os.path.join(dp, fn))


def commits_md(base):
    log = git('log', '--reverse', '--format=### %h  %ad%n%n%s%n%n%b', '--date=short', f'{base}..HEAD')
    stat = git('diff', '--stat', base, 'HEAD', '--', 'js', 'tests', 'tools', 'index.html', 'package.json')
    head = git('rev-parse', 'HEAD').strip()
    branch = git('rev-parse', '--abbrev-ref', 'HEAD').strip()
    return (f'# Commit history (M4)\n\nBranch `{branch}`, from `{base}` (main, with M3 merged) to `{head}`.\n'
            'Not merged and not pushed. The archive contains no Git history; this file is the record.\n\n'
            f'{log}\n## Code change summary\n\n```\n{stat}```\n')


PLAYABLE_README = """# Playable build: JUMP with the M4 visual identity

```sh
node tools/serve.mjs        # or: npm start  ->  http://127.0.0.1:8080/
```

Open the URL in a desktop browser. The title screen offers:
- **New Run**, or **Continue** when a save exists;
- **Training Room**;
- **Tutorial**;
- **Settings**;
- **Credits**.

Use `PORT=9000 node tools/serve.mjs` to pick another port.

**No Node?** Run `python3 -m http.server 8080` in this folder. Opening index.html straight from
disk (file://) does not work, because browsers block ES modules there.

There is nothing to install or build, and nothing is sent over the network. Saves, settings and
the local play data stay in this browser (localStorage).

Controls: ../designer-review/CONTROLS.md. In the game, press H, or open Settings, then Controls.
"""

PLAYABLE_PACKAGE = '{\n  "name": "jump-m4-playable",\n  "private": true,\n  "type": "module",\n  "scripts": {\n    "start": "node tools/serve.mjs"\n  }\n}\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default='7aff828')
    ap.add_argument('--out', default=DIST)
    a = ap.parse_args()

    if git('status', '--porcelain', '--', 'js', 'tests', 'tools', 'index.html', 'package.json').strip():
        sys.exit('uncommitted code changes: commit them first (the archive is built from HEAD)')

    files = {}  # archive path (under TOP) -> bytes
    for p, b in head_files().items():
        if p.startswith('reports/') and not p.startswith(FIXTURES):
            continue  # milestone reports stay out of source/ (the M4 report is the archive itself)
        files[f'source/{p}'] = b
        if p == 'index.html' or p.startswith('js/') or p == 'tools/serve.mjs':
            files[f'playable/{p}'] = b
    files['playable/package.json'] = PLAYABLE_PACKAGE.encode()
    files['playable/README.md'] = PLAYABLE_README.encode()

    for d in ROOT_DOCS:
        files[d] = read(os.path.join(REPORT, d))
    for d in DOC_DIRS:
        add_tree(files, os.path.join(REPORT, d), d)

    # Generated art-direction images.
    art = os.path.join(DIST, 'm4-art')
    files['art-direction/palettes/palettes.png'] = read(os.path.join(art, 'palettes.png'))
    add_tree(files, art, 'art-direction/asset-library', keep=lambda rel: rel.startswith(('asset-library-', 'ui-library')) or rel == 'sprites.json')
    concepts = os.path.join(DIST, 'm4-evidence', 'concepts')
    add_tree(files, concepts, 'art-direction/concept-exploration/renders')
    for d in ('B', 'C'):
        add_tree(files, concepts, f'art-direction/rejected-directions/{d}', keep=lambda rel, d=d: rel.endswith(f'-{d}.png'))
    add_tree(files, concepts, 'art-direction/rejected-directions', keep=lambda rel: rel.startswith('cmp-'))
    for zone, still in ZONE_STILLS.items():
        files[f'art-direction/zone-identities/zone-{zone}.png'] = read(os.path.join(DIST, 'm4-evidence', 'after', still))

    # Offline gallery (index.html, before/, after/, comparisons/, concepts/).
    add_tree(files, os.path.join(DIST, 'm4-gallery'), 'gallery')
    files['validation/performance/perf.json'] = read(os.path.join(DIST, 'm4-evidence', 'perf.json'))

    files['engineering/COMMITS.md'] = commits_md(a.base).encode()
    manifest = ['# File manifest: path, bytes (generated by tools/m4/package.py)', '']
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
    digest = hashlib.sha256(read(out)).hexdigest()
    with open(out + '.sha256', 'w') as f:
        f.write(f'{digest}  {NAME}\n')
    print(f'{out}\n{len(files)} files, {os.path.getsize(out)} bytes, sha256 {digest}')


if __name__ == '__main__':
    main()

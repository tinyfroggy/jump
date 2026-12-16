#!/usr/bin/env python3
"""Verify the M3 delivery archive (MASTER-PLAN §21.4) and write a report.

    python3 tools/chapter/verify-package.py [zip] [--work DIR] [--report FILE]

Checks:
1. Integrity: zip CRCs, plus the sha256 sidecar.
2. Clean extraction into an empty directory.
3. Manifest and SHA256SUMS against the extracted files, in both directions.
4. Essential files present.
5. Launch: the documented `node tools/serve.mjs` from the extracted playable/ folder.
6. Clean-launch smoke test, if PLAYWRIGHT_CORE is set: extracted source/tools/chapter/browser-smoke.mjs
   against the extracted playable/ build. Also `npm test` in the extracted source/.
7. Every relative Markdown link resolves inside the archive.
8. Every video and image decodes (ffprobe).
9. No private data: no e-mail address (other than the commit co-author noreply), no key or
   token patterns, no local home or temp paths, no user-owned files, no Git history.
10. Archive size and sha256.
"""
import argparse, hashlib, json, os, re, shutil, socket, subprocess, sys, time, urllib.request, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TOP = 'JUMP-M3-THE-FIRST-TRIAL'
results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f'  ({detail})' if detail else ''), flush=True)
    return ok


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('zip', nargs='?', default=os.path.join(ROOT, 'dist', 'JUMP-M3-THE-FIRST-TRIAL-FINAL.zip'))
    ap.add_argument('--work', default=None, help='empty directory to extract into (default: a new temp dir)')
    ap.add_argument('--report', default=None)
    a = ap.parse_args()
    zpath = os.path.abspath(a.zip)
    size = os.path.getsize(zpath)
    digest = hashlib.sha256(open(zpath, 'rb').read()).hexdigest()

    # 1. Integrity
    with zipfile.ZipFile(zpath) as z:
        bad = z.testzip()
        names = z.namelist()
    check('zip integrity (CRC of every member)', bad is None, bad or f'{len(names)} members')
    side = zpath + '.sha256'
    if os.path.exists(side):
        check('sha256 sidecar matches', open(side).read().split()[0] == digest)
    check('single top-level folder', all(n.startswith(TOP + '/') for n in names))
    check('no absolute or parent paths', not any(n.startswith('/') or '..' in n.split('/') for n in names))

    # 2. Clean extraction
    import tempfile
    work = a.work or tempfile.mkdtemp(prefix='m3-verify-')
    if os.path.exists(work) and os.listdir(work):
        sys.exit(f'{work} is not empty')
    os.makedirs(work, exist_ok=True)
    with zipfile.ZipFile(zpath) as z:
        z.extractall(work)
    base = os.path.join(work, TOP)
    on_disk = sorted(os.path.relpath(os.path.join(dp, f), base).replace(os.sep, '/')
                     for dp, _, fs in os.walk(base) for f in fs)
    check('extracted cleanly', len(on_disk) == len(names), f'{len(on_disk)} files in {work}')

    # 3. Manifest and checksums
    man = {}
    for line in open(os.path.join(base, 'engineering/MANIFEST.txt')):
        if '\t' in line:
            p, n = line.rstrip('\n').split('\t'); man[p] = int(n)
    sums = dict(reversed(l.rstrip('\n').split('  ', 1)) for l in open(os.path.join(base, 'engineering/SHA256SUMS.txt')) if l.strip())
    expected = set(man) | {'engineering/MANIFEST.txt', 'engineering/SHA256SUMS.txt'}
    check('manifest lists exactly the extracted files', set(on_disk) == expected,
          f'missing {sorted(expected - set(on_disk))[:5]} extra {sorted(set(on_disk) - expected)[:5]}')
    size_bad = [p for p, n in man.items() if os.path.getsize(os.path.join(base, p)) != n]
    check('manifest sizes match', not size_bad, ', '.join(size_bad[:5]))
    sum_bad = [p for p, h in sums.items() if hashlib.sha256(open(os.path.join(base, p), 'rb').read()).hexdigest() != h]
    check('SHA256SUMS match', not sum_bad and set(sums) == set(man), f'{len(sums)} files' if not sum_bad else ', '.join(sum_bad[:5]))

    # 4. Essential files
    essential = ['START-HERE.md', 'EXECUTIVE-SUMMARY.md', 'playable/index.html', 'playable/js/main.js', 'playable/js/game.js',
                 'playable/js/chapter/chapter.js', 'playable/js/chapter/boss.js', 'playable/js/chapter/rooms.js',
                 'playable/js/chapter/room-maps.js', 'playable/js/sprites/chapter.js', 'playable/js/sprites/base.js',
                 'playable/tools/serve.mjs', 'playable/README.md', 'source/package.json', 'source/tests/engine/chapter.test.mjs',
                 'source/tools/chapter/run-routes.mjs', 'source/tools/chapter/validate-all.sh',
                 'research/RESEARCH.md', 'research/SOURCES.md', 'research/RESEARCH-TO-IMPLEMENTATION.md',
                 'design/OVERVIEW.md', 'design/world-map.png', 'design/ROOMS.md', 'design/BOSS.md',
                 'validation/README.md', 'validation/DEFECT-REGISTER.md', 'validation/KNOWN-LIMITATIONS.md',
                 'review/PLAYTEST-GUIDE.md', 'review/CONTROLS.md', 'review/HUMAN-VALIDATION-CHECKLIST.md',
                 'review/OPEN-QUESTIONS.md', 'review/RECOMMENDATIONS.md', 'review/SPOILERS.md',
                 'engineering/IMPLEMENTATION.md', 'engineering/COMMITS.md', 'engineering/ARCHITECTURE.md', 'engineering/REPRODUCE.md']
    rooms = [f'r{i:02d}' for i in range(1, 16)] + ['s1', 's2', 's3', 'arena']
    essential += [f'media/rooms/screens/{r}.png' for r in rooms]
    for sub in ['overview', 'rooms', 'secrets', 'weapons', 'enemies', 'boss', 'shortcuts', 'gameplay']:
        if not any(p.startswith(f'media/{sub}/') for p in on_disk):
            essential.append(f'media/{sub}/(any file)')
    missing = [p for p in essential if p not in on_disk]
    check('essential files present (code, docs, 19 room screens, 8 media folders)', not missing, ', '.join(missing[:8]))
    play_js = {p[len('playable/'):] for p in on_disk if p.startswith('playable/js/')}
    src_js = {p[len('source/'):] for p in on_disk if p.startswith('source/js/')}
    check('playable/js is identical to source/js', play_js == src_js and all(
        open(os.path.join(base, 'playable', p), 'rb').read() == open(os.path.join(base, 'source', p), 'rb').read() for p in play_js),
          f'{len(play_js)} files')

    # 5. + 6. Launch from the extracted copy, with the documented command
    port = free_port()
    env = dict(os.environ, PORT=str(port))
    srv = subprocess.Popen(['node', 'tools/serve.mjs'], cwd=os.path.join(base, 'playable'), env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        url = f'http://127.0.0.1:{port}/'
        body = None
        for _ in range(50):
            try:
                body = urllib.request.urlopen(url, timeout=2).read().decode(); break
            except Exception:
                time.sleep(0.1)
        check('documented launch serves the game (node tools/serve.mjs in playable/)', body and '<canvas' in body and 'main.js' in body, url)
        mods = re.findall(r"""from\s+['"](\.[^'"]+)['"]""", open(os.path.join(base, 'playable/js/main.js')).read())
        fetched = all(urllib.request.urlopen(url + 'js/' + m.lstrip('./'), timeout=5).status == 200 for m in mods if m.startswith('./'))
        check('entry modules load over HTTP', fetched, f'{len(mods)} imports of js/main.js')
        if os.environ.get('PLAYWRIGHT_CORE'):
            smoke = os.path.join(base, 'validation-smoke.json')
            r = subprocess.run(['node', os.path.join(base, 'source/tools/chapter/browser-smoke.mjs'), '--json', smoke],
                               cwd=os.path.join(base, 'source'), env=dict(os.environ, JUMP_URL=url), capture_output=True, text=True, timeout=600)
            tail = (r.stdout.strip().splitlines() or ['no output'])[-1]
            check('clean-launch browser smoke test on the extracted build', r.returncode == 0, tail)
            if os.path.exists(smoke):
                os.remove(smoke)  # keep the extracted tree identical to the manifest
        else:
            check('clean-launch browser smoke test on the extracted build', False, 'PLAYWRIGHT_CORE not set')
    finally:
        srv.terminate(); srv.wait()
    r = subprocess.run(['npm', 'test'], cwd=os.path.join(base, 'source'), capture_output=True, text=True, timeout=900)
    m = re.search(r'ℹ pass (\d+)\s+ℹ fail (\d+)', r.stdout)
    check('npm test in the extracted source/', r.returncode == 0, f'pass {m.group(1)} fail {m.group(2)}' if m else r.stdout[-200:])

    # 7. Links
    broken = []
    nlinks = 0
    for p in on_disk:
        if not p.endswith('.md'):
            continue
        text = open(os.path.join(base, p), encoding='utf-8').read()
        text = re.sub(r'```.*?```', '', text, flags=re.S)
        for target in re.findall(r'\]\(([^)\s]+)\)', text):
            if re.match(r'^[a-z]+:', target) or target.startswith('#'):
                continue
            nlinks += 1
            t = target.split('#')[0]
            full = os.path.normpath(os.path.join(base, os.path.dirname(p), t))
            if not full.startswith(base) or not os.path.exists(full):
                broken.append(f'{p} -> {target}')
    check('documentation links resolve inside the archive', not broken, f'{nlinks} links' if not broken else '; '.join(broken[:8]))

    # 8. Media readable
    media = [p for p in on_disk if p.endswith(('.mp4', '.png', '.svg'))]
    unreadable, vids, imgs = [], 0, 0
    for p in media:
        full = os.path.join(base, p)
        if p.endswith('.svg'):
            ok = open(full, encoding='utf-8').read().lstrip().startswith(('<?xml', '<svg'))
        else:
            r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'json', full],
                               capture_output=True, text=True)
            streams = json.loads(r.stdout or '{}').get('streams', []) if r.returncode == 0 else []
            ok = bool(streams) and streams[0].get('width', 0) > 0
            if ok and p.endswith('.mp4'):
                d = subprocess.run(['ffmpeg', '-v', 'error', '-i', full, '-f', 'null', '-'], capture_output=True, text=True)
                ok = d.returncode == 0 and not d.stderr.strip()
                vids += 1
            elif ok:
                imgs += 1
        if not ok:
            unreadable.append(p)
    check('videos and images decode', not unreadable, f'{vids} videos fully decoded, {imgs} images' if not unreadable else ', '.join(unreadable[:5]))

    # 9. Private data
    own = ''
    try:
        own = subprocess.check_output(['git', '-C', ROOT, 'config', 'user.email']).decode().strip().lower()
    except Exception:
        pass
    email = re.compile(rb'(?:[A-Za-z0-9._%+\-\x80-\xff\']+|"[^"\r\n]+")@[A-Za-z0-9._%+\-\x80-\xff]+\.[A-Za-z\x80-\xff]{2,}')
    allowed = {b'noreply@anthropic.com'}
    patterns = [rb'-----BEGIN [A-Z ]*PRIVATE KEY', rb'gh[pousr]_[A-Za-z0-9]{20,}', rb'sk-[A-Za-z0-9-]{20,}', rb'AKIA[0-9A-Z]{16}',
                rb'/home/[a-z]', rb'/Users/[A-Za-z]', rb'/tmp/' + rb'claude']  # split so this file does not match itself
    hits = []
    for p in on_disk:
        if p.endswith(('.mp4', '.png')):
            continue
        b = open(os.path.join(base, p), 'rb').read()
        if own and own.encode() in b.lower():
            hits.append(f'{p}: the committer e-mail')
        for e in set(email.findall(b)) - allowed:
            if not re.match(rb'^[^@]+@\d', e):  # skip version-like strings such as react@18.3.1
                hits.append(f'{p}: e-mail-like {e[:3].decode(errors="replace")}…')
        for pat in patterns:
            if re.search(pat, b):
                hits.append(f'{p}: {pat.decode()}')
    forbidden = [p for p in on_disk if re.search(r'(^|/)(\.git(/|$)|\.env|MASTER-PLAN\.md|BIT-TASKS\.md|JUMP-CURRENT-STATE\.md|node_modules|\.frames)', p)]
    check('no private data, secrets, user files or Git history', not hits and not forbidden, '; '.join((hits + forbidden)[:8]))

    # 10. Size and checksum
    check('archive size and sha256 recorded', True, f'{size} bytes ({size / 1048576:.1f} MiB), sha256 {digest}')

    failed = [r for r in results if not r[1]]
    lines = [f'Archive: {os.path.basename(zpath)}', f'Size: {size} bytes ({size / 1048576:.1f} MiB)', f'SHA-256: {digest}',
             f'Members: {len(names)}', f'Verified: {time.strftime("%Y-%m-%d %H:%M:%S")}', '']
    lines += [f"{'PASS' if ok else 'FAIL'}  {n}" + (f'  ({d})' if d else '') for n, ok, d in results]
    lines += ['', f'RESULT: {"PASS" if not failed else "FAIL"} ({len(results) - len(failed)}/{len(results)})']
    report = a.report or zpath + '.verify.txt'
    open(report, 'w').write('\n'.join(lines) + '\n')
    print(f'\nreport: {report}\nextracted copy: {work}')
    if not a.work:
        shutil.rmtree(work, ignore_errors=True)
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()

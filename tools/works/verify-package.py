#!/usr/bin/env python3
"""Verify the delivery archive of JUMP - The Unending Works.

    PLAYWRIGHT_CORE=/path/to/playwright-core python3 tools/works/verify-package.py [zip] [--port 8082]
        [--smoke] [--keep] [--report FILE]

Default zip: dist/JUMP-THE-UNENDING-WORKS.zip.
1. Integrity: zip CRCs; the .sha256 sidecar, if present, matches.
2. Clean extraction into a new temporary directory (no absolute or parent paths).
3. MANIFEST.txt (path, bytes, sha256) and SHA256SUMS.txt against the extracted files, both ways.
4. Essential files present; every delivery doc listed by package.py present (DRAFT archives may
   lack some: reported, not failed).
5. Launch: `node tools/serve.mjs` from the extracted root on --port (default 8082; never 8080 /
   8081) serves the game.
6. With PLAYWRIGHT_CORE: the title loads headlessly from the extract (menu labels, no page errors,
   a screenshot); the offline gallery opens from disk (file://): every visible image loads, the
   spoiler sections start closed with nothing loaded, load fully when opened, a clip plays.
   --smoke also runs the extracted tools/works/browser-smoke.mjs against the extracted server.
7. Every relative link in the Markdown docs resolves inside the archive.
8. Every clip decodes (ffprobe, when available).
9. No private data: no e-mail address, key or token pattern, no local home path, no planning file,
   no .git folder.
Prints the archive's SHA-256 at the end. Exit status 0 only when every check passes.
"""
import argparse, hashlib, json, os, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
NAME = 'JUMP-THE-UNENDING-WORKS.zip'
TOP = 'JUMP-THE-UNENDING-WORKS'
DOCS = ['START.md', 'docs/PLAYER-GUIDE.md', 'docs/CONTROLS.md', 'docs/SPOILER-MAP.md', 'docs/ROUTES.md', 'docs/TEST-RESULTS.md',
        'docs/LIMITATIONS.md', 'docs/PROVENANCE.md', 'docs/DEVIATIONS.md']
ESSENTIAL = ['index.html', 'package.json', 'tools/serve.mjs', 'js/main.js', 'js/works/run.js', 'tests/works/bosses/bosses.test.mjs',
             'tools/works/browser-smoke.mjs', 'media/gallery/index.html', 'media/map/spoiler-map.png', 'media/clips/index.json',
             'media/evidence/smoke.json', 'media/evidence/perf.json', 'MANIFEST.txt', 'SHA256SUMS.txt']
PRIVATE_NAMES = {'M4.md', 'MASTER-PLAN.md', 'BIT-TASKS.md', 'JUMP-CURRENT-STATE.md'}
HOME = os.path.expanduser('~')

TITLE_JS = r'''
const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = require(PW.startsWith('/') ? require('path').join(PW, 'index.js') : PW);
(async () => {
  const [url, shot] = process.argv.slice(1);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await p.goto(url);
  await p.waitForFunction(() => window.JUMP && window.JUMP.menu && window.JUMP.menu.open, null, { timeout: 20000 });
  await p.waitForTimeout(800);
  const r = await p.evaluate(() => ({ labels: window.JUMP.menuLabels(), root: window.JUMP.menu.root, keys: Object.keys(localStorage) }));
  await p.screenshot({ path: shot });
  r.errors = errors;
  console.log(JSON.stringify(r));
  await b.close();
})().catch(e => { console.log(JSON.stringify({ fatal: String(e) })); process.exit(1); });
'''

GALLERY_JS = r'''
const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = require(PW.startsWith('/') ? require('path').join(PW, 'index.js') : PW);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  // preload="none"/"metadata" media requests that Chromium cancels are not failures; video.error is.
  p.on('requestfailed', r => { const t = (r.failure() || {}).errorText || ''; if (!(r.resourceType() === 'media' && t === 'net::ERR_ABORTED')) errors.push('failed ' + r.url() + ' ' + t); });
  await p.goto('file://' + process.argv[1], { waitUntil: 'load' });
  const r = await p.evaluate(() => ({
    spoilers: document.querySelectorAll('details.spoiler').length,
    spoilerClosed: [...document.querySelectorAll('details.spoiler')].every(d => !d.open),
    spoilerUnloaded: [...document.querySelectorAll('details.spoiler img, details.spoiler video')].every(i => !i.getAttribute('src')),
  }));
  await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
  await p.waitForTimeout(300);
  // Shots only: the lightbox's own <img> (#lb) has no src until a shot is clicked.
  await p.evaluate(() => { window.__shots = () => [...document.images].filter(i => !i.closest('#lb')); for (const i of window.__shots()) i.loading = 'eager'; window.scrollTo(0, document.body.scrollHeight); });
  await p.waitForFunction(() => window.__shots().every(i => i.complete && i.getAttribute('src')), null, { timeout: 180000 });
  Object.assign(r, await p.evaluate(() => ({
    images: window.__shots().length,
    unloaded: window.__shots().filter(i => !i.getAttribute('src')).length,
    broken: window.__shots().filter(i => !i.naturalWidth).map(i => i.getAttribute('src')),
    videos: document.querySelectorAll('video').length,
    videosNoSrc: [...document.querySelectorAll('video')].filter(v => !v.getAttribute('src')).length,
  })));
  r.play = await p.evaluate(async () => {
    const v = document.querySelector('video'); if (!v) return 'no video';
    v.muted = true; v.preload = 'auto';
    try { await v.play(); } catch (e) { return 'play() failed: ' + e; }
    await new Promise(res => setTimeout(res, 1200));
    return v.error ? 'error ' + v.error.code : v.currentTime > 0.2 ? 'ok' : 'stalled at ' + v.currentTime;
  });
  r.errors = errors;
  console.log(JSON.stringify(r));
  await b.close();
})().catch(e => { console.log(JSON.stringify({ fatal: String(e) })); process.exit(1); });
'''

results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(f'{"PASS" if ok else "FAIL"} {name}' + (f' ({detail})' if detail else ''))
    return ok


def port_free(port):
    with socket.socket() as s:
        return s.connect_ex(('127.0.0.1', port)) != 0


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('zip', nargs='?', default=os.path.join(ROOT, 'dist', NAME))
    ap.add_argument('--port', type=int, default=8082)
    ap.add_argument('--smoke', action='store_true')
    ap.add_argument('--keep', action='store_true', help='keep the extraction directory')
    ap.add_argument('--report', help='write the results as JSON')
    a = ap.parse_args()
    if a.port in (8080, 8081):
        sys.exit('use another port: 8080 / 8081 belong to working servers')
    zpath = os.path.abspath(a.zip)
    if not os.path.isfile(zpath):
        sys.exit(f'no archive at {zpath}')
    digest = sha256(zpath)

    # 1. Integrity.
    with zipfile.ZipFile(zpath) as z:
        bad = z.testzip()
        check('zip CRCs', bad is None, bad or f'{len(z.infolist())} entries')
        names = z.namelist()
    side = zpath + '.sha256'
    if os.path.exists(side):
        check('sha256 sidecar matches', open(side).read().split()[0] == digest)
    # 2. Extraction.
    check('entries stay inside one top folder', all(n.startswith(TOP + '/') and '..' not in n.split('/') and not n.startswith('/') for n in names))
    work = tempfile.mkdtemp(prefix='works-verify-')
    with zipfile.ZipFile(zpath) as z:
        z.extractall(work)
    base = os.path.join(work, TOP)
    files = {}
    for dp, _, fns in os.walk(base):
        for fn in fns:
            full = os.path.join(dp, fn)
            files[os.path.relpath(full, base).replace(os.sep, '/')] = full
    check('clean extraction', os.path.isdir(base) and len(files) == len([n for n in names if not n.endswith('/')]), f'{len(files)} files in {work}')
    # 3. Manifest.
    draft = False
    listed = {}
    mf = files.get('MANIFEST.txt')
    if check('MANIFEST.txt present', mf):
        for line in open(mf, encoding='utf8'):
            if line.startswith('#'):
                draft = draft or 'DRAFT' in line
                continue
            if line.strip():
                p, n, h = line.rstrip('\n').split('\t')
                listed[p] = (int(n), h)
        wrong = [p for p, (n, h) in listed.items() if p not in files or os.path.getsize(files[p]) != n or sha256(files[p]) != h]
        unlisted = [p for p in files if p not in listed and p not in ('MANIFEST.txt', 'SHA256SUMS.txt')]
        check('manifest: every listed file present with its size and sha256', not wrong, ', '.join(wrong[:5]) or f'{len(listed)} files')
        check('manifest: every extracted file listed', not unlisted, ', '.join(unlisted[:5]))
    sums = files.get('SHA256SUMS.txt')
    if sums:
        bad = []
        for line in open(sums, encoding='utf8'):
            if not line.strip():
                continue
            h, p = line.rstrip('\n').split('  ', 1)
            if p not in files or sha256(files[p]) != h:
                bad.append(p)
        check('SHA256SUMS.txt matches', not bad, f'{len(bad)} mismatches' if bad else '')
    # 4. Essential files and docs.
    miss = [p for p in ESSENTIAL if p not in files]
    check('essential files present', not miss, ', '.join(miss))
    dmiss = [d for d in DOCS if d not in files]
    if draft:
        print(f'NOTE draft archive: delivery docs missing: {", ".join(dmiss) or "none"}')
    else:
        check('delivery docs present', not dmiss, ', '.join(dmiss))
    # 9. Privacy.
    leaks = []
    email = re.compile(rb'(?:[A-Za-z0-9._%+\-\x80-\xff\']+|"[^"\r\n]+")@[A-Za-z0-9._%+\-\x80-\xff]+\.[A-Za-z\x80-\xff]{2,}')
    keyish = re.compile(rb'(-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[bp]-[A-Za-z0-9-]{10,})')
    for p, full in files.items():
        if p.rsplit('/', 1)[-1] in PRIVATE_NAMES or '/.git/' in '/' + p or p.startswith('.git'):
            leaks.append(f'{p}: private file')
            continue
        if not p.endswith(('.md', '.json', '.txt', '.js', '.mjs', '.py', '.html', '.css', '.csv', '.log')):
            continue
        b = open(full, 'rb').read()
        for m in email.findall(b):
            if not m.lower().endswith((b'@anthropic.com', b'@example.com', b'@users.noreply.github.com')) and not re.match(rb'^[\w.-]+@\d', m):
                leaks.append(f'{p}: e-mail-like {m[:3].decode(errors="replace")}...')
        if keyish.search(b):
            leaks.append(f'{p}: key / token pattern')
        if HOME.encode() in b or ROOT.encode() in b:
            leaks.append(f'{p}: local path')
    check('no private data (e-mail, keys, local paths, planning files, .git)', not leaks, '; '.join(leaks[:8]))
    # 7. Markdown links.
    broken = []
    for p, full in files.items():
        if not p.endswith('.md'):
            continue
        for link in re.findall(r'\]\(([^)#\s]+)', open(full, encoding='utf8', errors='replace').read()):
            if re.match(r'^[a-z]+:', link):
                continue
            target = os.path.normpath(os.path.join(os.path.dirname(p), link)).replace(os.sep, '/')
            if target not in files and not os.path.isdir(os.path.join(base, target)):
                broken.append(f'{p} -> {link}')
    check('relative Markdown links resolve', not broken, '; '.join(broken[:8]))
    # 8. Clips decode.
    if shutil.which('ffprobe'):
        bad = []
        clips = [p for p in files if p.startswith('media/clips/') and p.endswith(('.webm', '.mp4'))]
        for p in clips:
            r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', files[p]], capture_output=True, text=True)
            if r.returncode or not r.stdout.strip():
                bad.append(p)
        check('clips decode (ffprobe)', clips and not bad, ', '.join(bad) or f'{len(clips)} clips')
        idx = files.get('media/clips/index.json')
        if idx:
            j = json.load(open(idx))
            check('every indexed clip present and replay-verified', all(f'media/clips/{c["file"]}' in files and c.get('ok') for c in j['clips']), f'{len(j["clips"])} clips')
    # 5. Launch.
    if not port_free(a.port):
        check(f'port {a.port} free', False, 'pick another with --port')
    else:
        env = dict(os.environ, PORT=str(a.port))
        srv = subprocess.Popen(['node', 'tools/serve.mjs'], cwd=base, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        url = f'http://127.0.0.1:{a.port}/'
        try:
            body = None
            for _ in range(50):
                try:
                    body = urllib.request.urlopen(url, timeout=2).read().decode('utf8', 'replace')
                    break
                except Exception:
                    time.sleep(0.2)
            check('documented launch serves the game (node tools/serve.mjs in the extracted root)', body and '<canvas' in body and 'main.js' in body, url)
            pw = os.environ.get('PLAYWRIGHT_CORE')
            if not pw:
                print('SKIP headless checks: set PLAYWRIGHT_CORE')
            else:
                shot = os.path.join(work, 'title.png')
                r = subprocess.run(['node', '-e', TITLE_JS, url, shot], capture_output=True, text=True, timeout=120)
                try:
                    t = json.loads(r.stdout.strip().splitlines()[-1])
                except Exception:
                    t = {'fatal': (r.stdout + r.stderr)[-400:]}
                check('title loads headlessly from the extract', not t.get('fatal') and 'New Game' in t.get('labels', []) and not t.get('errors'),
                      t.get('fatal') or f'labels {t.get("labels")}, errors {len(t.get("errors", []))}, screenshot {shot}')
                g = subprocess.run(['node', '-e', GALLERY_JS, os.path.join(base, 'media', 'gallery', 'index.html')], capture_output=True, text=True, timeout=400)
                try:
                    gr = json.loads(g.stdout.strip().splitlines()[-1])
                except Exception:
                    gr = {'fatal': (g.stdout + g.stderr)[-400:]}
                check('gallery opens offline: spoilers closed and unloaded at first', not gr.get('fatal') and gr.get('spoilers', 0) > 0 and gr.get('spoilerClosed') and gr.get('spoilerUnloaded'), gr.get('fatal') or f'{gr.get("spoilers")} spoiler sections')
                check('gallery: every image loads when opened, a clip plays', not gr.get('fatal') and gr.get('images', 0) > 0 and not gr.get('broken') and not gr.get('unloaded') and gr.get('play') == 'ok' and not gr.get('errors'),
                      gr.get('fatal') or f'{gr.get("images")} images, broken {gr.get("broken")}, {gr.get("videos")} videos, play {gr.get("play")}, errors {gr.get("errors")}')
                if a.smoke:
                    sm = subprocess.run(['node', 'tools/works/browser-smoke.mjs', '--json', os.path.join(work, 'smoke.json')], cwd=base,
                                        env=dict(os.environ, JUMP_URL=url), capture_output=True, text=True, timeout=600)
                    tail = [l for l in sm.stdout.splitlines() if l.startswith(('PASS', 'FAIL'))]
                    fails = [l for l in tail if l.startswith('FAIL')]
                    check('browser smoke from the extract', sm.returncode == 0 and not fails, f'{len(tail) - len(fails)}/{len(tail)} checks' + (f'; {fails[:3]}' if fails else ''))
        finally:
            srv.terminate()
            try:
                srv.wait(5)
            except Exception:
                srv.kill()
    if not a.keep:
        shutil.rmtree(work, ignore_errors=True)
    failed = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(failed)}/{len(results)} checks passed{" (DRAFT archive)" if draft else ""}')
    print(f'archive {zpath}\nsize {os.path.getsize(zpath)} bytes\nsha256 {digest}')
    if a.report:
        with open(a.report, 'w') as f:
            json.dump({'zip': os.path.basename(zpath), 'sha256': digest, 'bytes': os.path.getsize(zpath), 'draft': draft,
                       'checks': [{'name': n, 'ok': o, 'detail': d} for n, o, d in results]}, f, indent=1)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())

// Builds the offline before/after gallery (one self-contained HTML page plus image folders).
//
//   node tools/m4/gallery.mjs <evidenceDir with before/ after/ concepts/> <outDir>
//
// Pairs are stills with the same name in before/ and after/ (same game state: replay checksum
// or the same scripted scene). Each pair gets a draggable comparison slider and zoom (wheel,
// buttons, or 1:1 pixel view; drag to pan when zoomed). After-only screens (new M4 menus) and the
// concept competition renders are listed separately. No network, no scripts from elsewhere.
// comparisons/ holds labelled side-by-side PNGs (ffmpeg) of the room entries, boss, completion and
// menu pairs, for viewers that cannot run the page.
import { readdirSync, mkdirSync, copyFileSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const [src = 'dist/m4-evidence', out = 'dist/m4-gallery'] = process.argv.slice(2).map(p => resolve(p));
const list = d => (existsSync(d) ? readdirSync(d).filter(f => f.endsWith('.png')).sort() : []);
const before = list(join(src, 'before')), after = list(join(src, 'after')), concepts = list(join(src, 'concepts'));
for (const d of ['before', 'after', 'concepts']) mkdirSync(join(out, d), { recursive: true });
for (const f of before) copyFileSync(join(src, 'before', f), join(out, 'before', f));
for (const f of after) copyFileSync(join(src, 'after', f), join(out, 'after', f));
for (const f of concepts) copyFileSync(join(src, 'concepts', f), join(out, 'concepts', f));

const notes = {};
for (const side of ['before', 'after']) {
  const p = join(src, side, 'evidence.json');
  if (existsSync(p)) for (const s of JSON.parse(readFileSync(p, 'utf8')).shots || []) notes[s.name] = s.note || '';
}
const pairs = after.filter(f => before.includes(f));
const group = f => (f.startsWith('menu') || f.startsWith('hud') || f === 'death-fade.png' ? 'Menus and HUD'
  : f.startsWith('map-') ? 'Room overviews (whole room)' : f.startsWith('entry-') ? 'Room entries'
  : f.startsWith('boss') ? 'Boss' : f.startsWith('results') ? 'Completion' : 'Replay stills (100% scripted route)');
const groups = {};
for (const f of pairs) (groups[group(f)] ||= []).push(f);
const order = ['Room entries', 'Room overviews (whole room)', 'Replay stills (100% scripted route)', 'Boss', 'Completion', 'Menus and HUD'];
// Side-by-side files: BEFORE | AFTER, each labelled, 960x540 per side (nearest-neighbour).
const SIDE = ['Room entries', 'Boss', 'Completion', 'Menus and HUD'];
const sideBySide = SIDE.flatMap(g => groups[g] || []);
mkdirSync(join(out, 'comparisons'), { recursive: true });
const labelFile = (name, text) => { const f = join(tmpdir(), `m4-gal-${process.pid}-${name}.txt`); writeFileSync(f, text); return f; };
const LB = labelFile('b', 'BEFORE (M3)'), LA = labelFile('a', 'AFTER (M4)');
const lab = f => `scale=960:540:flags=neighbor,pad=960:576:0:36:color=0x0b080b,drawtext=textfile='${f}':x=12:y=8:fontsize=22:fontcolor=0xf0c060`;
for (const f of sideBySide) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(out, 'before', f), '-i', join(out, 'after', f), '-filter_complex',
    `[0:v]${lab(LB)}[l];[1:v]${lab(LA)}[r];[l][r]hstack=inputs=2`, '-frames:v', '1', join(out, 'comparisons', f)]);
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const title = f => esc(f.replace(/\.png$/, ''));

const pairHtml = f => `<figure class="pair" data-f="${f}"><figcaption><b>${title(f)}</b> <span>${esc(notes[f.replace(/\.png$/, '')] || '')}</span></figcaption>
<div class="cmp"><img class="b" src="before/${f}" alt="before ${title(f)}" loading="lazy"><div class="a"><img src="after/${f}" alt="after ${title(f)}" loading="lazy"></div><div class="bar"></div><span class="tag tb">BEFORE (M3)</span><span class="tag ta">AFTER (M4)</span></div></figure>`;
const single = (dir, f) => `<figure class="one"><figcaption><b>${title(f)}</b></figcaption><div class="cmp"><img class="b" src="${dir}/${f}" alt="${title(f)}" loading="lazy"></div></figure>`;

const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>JUMP M4: before / after</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{--bg:#0e0b10;--panel:#17121a;--ink:#e8dcc0;--dim:#9a8c7c;--gold:#f0c060;--ember:#f08a30}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 ui-monospace,monospace}
header{padding:24px 28px;border-bottom:1px solid #2a2030}h1{margin:0 0 6px;color:var(--gold);font-size:22px}
header p{margin:4px 0;color:var(--dim);max-width:980px}nav{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}
nav a{color:var(--ember);text-decoration:none;border:1px solid #3a2c30;padding:3px 9px}
h2{color:var(--gold);font-size:17px;margin:34px 28px 10px}section{padding:0 28px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(560px,1fr));gap:22px}
figure{margin:0;background:var(--panel);border:1px solid #2a2030;padding:10px}figcaption{margin-bottom:8px}figcaption span{color:var(--dim)}
.cmp{position:relative;overflow:hidden;cursor:ew-resize;user-select:none;background:#000;line-height:0}
.cmp img{width:100%;image-rendering:pixelated;display:block;pointer-events:none}
.one .cmp{cursor:zoom-in}
.cmp .a{position:absolute;inset:0;clip-path:inset(0 0 0 50%)}.cmp .a img{width:100%}
.bar{position:absolute;top:0;bottom:0;left:50%;width:2px;background:var(--gold);box-shadow:0 0 0 1px #000}
.tag{position:absolute;top:6px;font-size:11px;line-height:1;padding:4px 6px;background:rgba(0,0,0,.7)}.tb{left:6px}.ta{right:6px;color:var(--gold)}
#zoom{position:fixed;inset:0;background:rgba(5,3,8,.96);display:none;z-index:9}#zoom.on{display:block}
#zoom .stage{position:absolute;inset:44px 0 0 0;overflow:hidden;cursor:grab}
#zoom .inner{position:absolute;left:0;top:0;transform-origin:0 0}
#zoom .inner img{display:block;image-rendering:pixelated;pointer-events:none}
#zoom .inner .a{position:absolute;inset:0}
#zoom .tools{height:44px;display:flex;gap:8px;align-items:center;padding:0 14px;border-bottom:1px solid #2a2030}
#zoom button{background:#221a26;color:var(--ink);border:1px solid #3a2c30;font:inherit;padding:4px 10px;cursor:pointer}
#zoom .zbar{position:absolute;top:0;bottom:0;width:2px;background:var(--gold)}
small{color:var(--dim)}
</style></head><body>
<header><h1>JUMP M4: Art Direction, Environmental Storytelling &amp; UI: before / after</h1>
<p>Every pair shows the <b>same game state</b> in M3 (before) and M4 (after). Room stills come from the
same scripted-input replay; the page proves it ran the identical simulation by checksum. Room entries use the
developer room select with seeded randomness and no input. Menus use the same key presses. All input is
<b>scripted</b>; nothing here is human gameplay.</p>
<p>Drag across an image to move the divider (or use the arrow keys when it has focus). Click a single image, or
double-click a pair, to open the zoom view: mouse wheel or the buttons zoom, drag to pan, and "1:1 pixels" shows
true pixels.</p>
<p>Side-by-side files of the room entries, boss, completion and menus (BEFORE left, AFTER right) are in the <a href="comparisons/" style="color:var(--ember)">comparisons/</a> folder (${sideBySide.length} images).</p>
<nav>${order.filter(g => groups[g]).map(g => `<a href="#${g.replace(/\W+/g, '-')}">${g} (${groups[g].length})</a>`).join('')}<a href="#new">New M4 screens</a><a href="#concepts">Concept competition</a></nav></header>
${order.filter(g => groups[g]).map(g => `<h2 id="${g.replace(/\W+/g, '-')}">${g}</h2><section class="grid">${groups[g].map(pairHtml).join('\n')}</section>`).join('\n')}
<h2 id="new">New M4 screens (no M3 equivalent)</h2><section class="grid">${after.filter(f => !before.includes(f)).map(f => single('after', f)).join('\n')}</section>
<h2 id="concepts">Concept competition: A Ember Gothic (selected), B Ashen Restraint, C Stained Liturgy</h2>
<section><p><small>Six rooms rendered in each candidate direction, then the refined winner. See art-direction/concept-exploration/CONCEPT-COMPETITION.md for the scores and the reasons each candidate was rejected.</small></p></section>
<section class="grid">${concepts.filter(f => /sheet|cmp/.test(f)).map(f => single('concepts', f)).join('\n')}</section>
<div id="zoom"><div class="tools"><button data-z="-1">−</button><button data-z="1">+</button><button data-z="0">1:1 pixels</button><button data-z="fit">Fit</button><small id="zt"></small><span style="flex:1"></span><button data-z="x">Close (Esc)</button></div><div class="stage"><div class="inner"></div></div></div>
<script>
const setSplit=(c,p)=>{p=Math.max(0,Math.min(100,p));c.dataset.p=p;const a=c.querySelector('.a'),b=c.querySelector('.bar');if(a)a.style.clipPath='inset(0 0 0 '+p+'%)';if(b)b.style.left=p+'%'};
document.querySelectorAll('.pair .cmp').forEach(c=>{c.tabIndex=0;let drag=false;
const mv=e=>{const r=c.getBoundingClientRect();setSplit(c,(e.clientX-r.left)/r.width*100)};
c.addEventListener('pointerdown',e=>{drag=true;c.setPointerCapture(e.pointerId);mv(e)});c.addEventListener('pointermove',e=>{if(drag)mv(e)});
c.addEventListener('pointerup',()=>drag=false);c.addEventListener('keydown',e=>{const p=+(c.dataset.p||50);if(e.key==='ArrowLeft')setSplit(c,p-5);if(e.key==='ArrowRight')setSplit(c,p+5)});
c.addEventListener('dblclick',()=>openZoom(c))});
document.querySelectorAll('.one .cmp').forEach(c=>c.addEventListener('click',()=>openZoom(c)));
const Z=document.getElementById('zoom'),stage=Z.querySelector('.stage'),inner=Z.querySelector('.inner'),zt=document.getElementById('zt');
let s=1,x=0,y=0,w=0,h=0,split=50,pair=false;
function apply(){inner.style.transform='translate('+x+'px,'+y+'px) scale('+s+')';zt.textContent='zoom '+s.toFixed(2)+'x'+(pair?' · drag the gold line to compare':'');const zb=inner.querySelector('.zbar');if(zb){zb.style.left=(w*split/100)+'px';zb.style.width=(2/s)+'px'}const a=inner.querySelector('.a');if(a)a.style.clipPath='inset(0 0 0 '+split+'%)'}
function fit(){const r=stage.getBoundingClientRect();s=Math.min(r.width/w,r.height/h);x=(r.width-w*s)/2;y=(r.height-h*s)/2;apply()}
function openZoom(c){const b=c.querySelector('img.b'),a=c.querySelector('.a img');pair=!!a;split=+(c.dataset.p||50);
inner.innerHTML='<img src="'+b.getAttribute('src')+'">'+(a?'<div class="a"><img src="'+a.getAttribute('src')+'"></div><div class="zbar"></div>':'');
const im=inner.querySelector('img');const go=()=>{w=im.naturalWidth;h=im.naturalHeight;inner.style.width=w+'px';inner.style.height=h+'px';fit()};
Z.classList.add('on');im.complete?go():im.onload=go}
Z.querySelector('.tools').addEventListener('click',e=>{const z=e.target.dataset.z;if(!z)return;if(z==='x')return Z.classList.remove('on');if(z==='fit')return fit();
const r=stage.getBoundingClientRect(),cx=r.width/2,cy=r.height/2,ns=z==='0'?1:Math.max(.25,Math.min(16,s*(z==='1'?1.5:1/1.5)));x=cx-(cx-x)*ns/s;y=cy-(cy-y)*ns/s;s=ns;apply()});
stage.addEventListener('wheel',e=>{e.preventDefault();const r=stage.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,ns=Math.max(.25,Math.min(16,s*(e.deltaY<0?1.2:1/1.2)));x=mx-(mx-x)*ns/s;y=my-(my-y)*ns/s;s=ns;apply()},{passive:false});
let pan=null;stage.addEventListener('pointerdown',e=>{const r=stage.getBoundingClientRect(),lx=(e.clientX-r.left-x)/s;pan={sx:e.clientX,sy:e.clientY,x,y,split:pair&&Math.abs(lx-w*split/100)<8/s};stage.setPointerCapture(e.pointerId)});
stage.addEventListener('pointermove',e=>{if(!pan)return;if(pan.split){const r=stage.getBoundingClientRect();split=Math.max(0,Math.min(100,(e.clientX-r.left-x)/s/w*100));apply();return}x=pan.x+e.clientX-pan.sx;y=pan.y+e.clientY-pan.sy;apply()});
stage.addEventListener('pointerup',()=>pan=null);addEventListener('keydown',e=>{if(e.key==='Escape')Z.classList.remove('on')});
</script></body></html>`;
writeFileSync(join(out, 'index.html'), html);
console.log(`gallery: ${pairs.length} pairs, ${after.length - pairs.length} new screens, ${concepts.length} concept renders -> ${join(out, 'index.html')}`);

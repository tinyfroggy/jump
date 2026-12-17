// JUMP Studio, the page side: every editor page loads this first (a <script type="module"> in its
// <head>). It makes the page one part of the Studio (editor/index.html) instead of a page of its own.
//
// - Opened on its own (/editor/rooms/), the page moves into the Studio at the same place
//   (/editor/#rooms/room=A4). Add ?solo to the address to keep a page on its own.
// - Inside the Studio it tells the Studio where it is (its hash), whether it has unsaved work (its
//   footer #state) and when it saved; links to another editor open that editor in the Studio, and
//   links to the game open the game's own tab.
// - Ctrl+K (find anything) and Alt+1…7 (workspaces) work from inside any page.
// - The Studio can move the page (a new hash) and press one of its buttons (#new: New room, …).

const STUDIO_PATH = /\/editor\/(?:index\.html)?$/;
const page = (/\/editor\/([\w-]+)\/(?:index\.html)?$/.exec(location.pathname) || [])[1] || null;
const solo = new URLSearchParams(location.search).has('solo');

function studioParent() {
  try {
    if (window.parent === window) return null;
    return STUDIO_PATH.test(window.parent.location.pathname) ? window.parent : null;
  } catch { return null; }
}
const studio = studioParent();

if (!studio && page && !solo && window.parent === window) {
  // On its own: into the Studio, same place. The Studio knows the page by its first view.
  const inner = location.hash.replace(/^#/, '');
  location.replace(new URL(`../#${page === 'art' ? 'art' : page}${inner ? `/${inner}` : ''}`, location.href).href);
}

const post = msg => { if (studio) studio.postMessage({ ...msg, page }, location.origin); };

// PER-8: an editor opened on its own (?solo, or a deep link) has no Studio parent to warn
// about unsaved work, so guard it here — every editor page loads this script in its head and
// writes its unsaved state into #state the same way ("● unsaved changes" / "● not saved…").
// Inside the Studio the parent guard applies too; a clean ("saved") page never prompts.
addEventListener('beforeunload', e => {
  const el = document.getElementById('state');
  if (el && /unsaved|not saved/i.test(el.textContent || '')) { e.preventDefault(); e.returnValue = ''; }
});

if (studio) {
  document.documentElement.classList.add('in-studio');
  post({ type: 'studio:hello', hash: location.hash.replace(/^#/, ''), title: document.title });
  addEventListener('hashchange', () => post({ type: 'studio:hash', hash: location.hash.replace(/^#/, '') }));

  // Unsaved work: every editor writes its footer #state the same way.
  let lastDirty = null;
  const watchState = () => {
    const el = document.getElementById('state');
    if (!el) return false;
    const report = () => {
      const dirty = /unsaved|not saved/i.test(el.textContent || '');
      if (dirty !== lastDirty) { lastDirty = dirty; post({ type: 'studio:dirty', dirty, text: (el.textContent || '').trim() }); }
    };
    new MutationObserver(report).observe(el, { childList: true, subtree: true, characterData: true });
    report();
    return true;
  };
  if (!watchState()) addEventListener('DOMContentLoaded', watchState, { once: true });

  // Links: another editor opens in the Studio, the game in its own tab.
  addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.hasAttribute('download')) return;
    const url = new URL(a.getAttribute('href'), location.href);
    if (url.origin !== location.origin) return;
    const m = /\/editor\/(?:([\w-]+)\/(?:index\.html)?|([\w-]+)\.html)$/.exec(url.pathname);
    if (m) {
      e.preventDefault();
      post({ type: 'studio:open', target: m[1] || m[2], inner: url.hash.replace(/^#/, '') });
      return;
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      e.preventDefault();
      window.open(url.href, 'jump-playtest');
    }
  }, true);

  // Keys that belong to the Studio, wherever the focus is.
  addEventListener('keydown', e => {
    const k = String(e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 'k') { e.preventDefault(); e.stopPropagation(); post({ type: 'studio:find' }); return; }
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-7]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); post({ type: 'studio:workspace', n: +e.key }); }
  }, true);

  // The Studio's requests.
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== studio) return;
    const m = e.data || {};
    if (m.type === 'studio:go') {
      const want = String(m.inner || '');
      if (want && location.hash.replace(/^#/, '') !== want) location.hash = want;
      else if (want) dispatchEvent(new HashChangeEvent('hashchange'));
      else if (m.reset && location.hash) location.hash = '';
    }
    if (m.type === 'studio:press') press(m.selector);
  });
}

// Press a button once it is there and enabled (a page may still be starting).
function press(selector, tries = 50) {
  const el = selector && document.querySelector(selector);
  if (el && !el.disabled) { el.click(); return; }
  if (tries > 0) setTimeout(() => press(selector, tries - 1), 100);
}

export const inStudio = !!studio;

// Open a Studio view (editor/studio/workspaces.js), optionally at a place inside it and pressing one
// of its buttons (#new: New room, …). On its own (?solo), the page goes there instead.
const VIEW_PAGE = { hero: ['art', 'herokit'] };
export function openView(view, { inner = '', press = '' } = {}) {
  if (studio) { post({ type: 'studio:open', target: view, inner, press }); return; }
  const [pg, hash] = VIEW_PAGE[view] || [view, ''];
  location.href = new URL(`../${pg}/?solo${inner || hash ? `#${inner || hash}` : ''}`, location.href).href;
}

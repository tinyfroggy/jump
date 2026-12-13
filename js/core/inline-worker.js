// Workers in the one-file build (tools/pack-windows.mjs): a page opened from a file cannot start a
// worker from a file, so the packer inlines each worker's code as text (globalThis.JUMP_WORKERS) and
// it runs from a blob: URL instead. Without the inlined code (the dev server, Node) this is null.
export function inlineWorkerUrl(name) {
  const src = globalThis.JUMP_WORKERS && globalThis.JUMP_WORKERS[name];
  if (typeof src !== 'string' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return null;
  try { return URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); } catch { return null; }
}
// A worker may start: from the server (http/https), or from an inlined blob in any page.
export const workerAllowed = url => typeof Worker !== 'undefined' && (/^blob:/.test(String(url)) || (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)));
// Inlined workers are plain scripts (classic); the served ones are modules.
export const workerOptions = url => (/^blob:/.test(String(url)) ? {} : { type: 'module' });

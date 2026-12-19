// Pictures of the game's code-drawn bosses and enemies (the Vesper Regent, the Foe Lab's three, and
// any boss or enemy added later without a sprite sheet), drawn by the game's own art exactly as the
// 1v1 menu shows them (js/works/world/showme-art.js showMeThumb). Loaded on demand, so a page that
// never needs one never loads the game's art; until it is loaded, or if it fails, there is no
// picture and the caller shows its usual placeholder.
//   key: 'boss:<id>' (a registered boss) or 'foe:<kind>' (a registered enemy kind).
let thumbOf = null, loading = null;
export function loadLivePictures() {
  loading = loading || Promise.all([
    import('../../js/works/foes/roles.js'), // registers every enemy kind
    import('../../js/works/bosses/index.js'), // registers every boss
    import('../../js/works/world/showme-art.js'),
  ]).then(([, , art]) => { thumbOf = art.showMeThumb; return true; }).catch(() => false);
  return loading;
}
export const livePicturesReady = () => !!thumbOf;
// A canvas of the thing's picture, trimmed, at its own pixel size; null before it is ready.
export function livePicture(key) {
  if (!thumbOf || typeof key !== 'string') return null;
  const boss = key.startsWith('boss:') ? key.slice(5) : null, kind = key.startsWith('foe:') ? key.slice(4) : null;
  if (!boss && !kind) return null;
  try { return thumbOf(boss ? { key, boss } : { key, kind }) || null; } catch { return null; }
}
// The picture fitted into a px x px box (whole pixels when it grows), or null.
export function livePictureFit(key, px) {
  const img = livePicture(key);
  if (!img || img.width < 1) return null;
  const k = Math.min(px / img.width, px / img.height), s = k >= 1 ? Math.min(8, Math.floor(k)) : k;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

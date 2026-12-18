// The name box of an enemy or boss left empty (V2-COV-10, V5-content-4/5). Ctrl+S and
// auto-save run while the box still has the focus, so no change event has settled it: every
// save path asks here. Returns true when the box was empty and now shows `fallback`.
export function fillEmptyName(box, fallback, doc = document) {
  if (!box || box.value.trim()) return false;
  box.value = fallback;
  if (doc.activeElement === box) box.select(); // whatever is typed next replaces the stand-in name
  return true;
}

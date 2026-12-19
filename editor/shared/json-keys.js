// Duplicate keys in a JSON file (PER-12): JSON.parse silently keeps the last value, so a
// hand-edited or corrupted export with a repeated name loses a drawing with no note. This
// scans the text (after it parsed cleanly) for repeated keys in any object and names them.
//
// Pure text in, messages out. Used by the share-file parser (editor/shared/share.js), the
// dev server (tools/serve.mjs, dynamically imported there like save-merge.js) and the
// merge-editor-data CLI. Depth (V1-PER-4): the scan descends 200 levels — beyond every
// shape gate that can accept a file (the dev server's dataTooDeep limit is 100, the share
// validator's is 30), so nothing a gate lets through can hide a duplicate past the scan;
// anything deeper is refused by those gates anyway.

export function duplicateJsonKeys(text) {
  const out = [];
  if (typeof text !== 'string' || !text.trim()) return out;
  let i = 0;
  const n = text.length;
  const skipWs = () => { while (i < n && (text[i] === ' ' || text[i] === '\n' || text[i] === '\t' || text[i] === '\r')) i++; };
  // The raw string token at i (opening quote), decoded exactly as JSON.parse decodes it.
  const readString = () => {
    const start = i;
    i++;
    while (i < n) {
      const c = text[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '"') { i++; break; }
      i++;
    }
    const raw = text.slice(start, i);
    try { return JSON.parse(raw); } catch { return raw.slice(1, -1); }
  };
  const parseValue = (path, depth) => {
    if (depth > 200) return; // past every accepting gate's depth limit (see header)
    skipWs();
    const c = text[i];
    if (c === '{') {
      i++;
      const keys = new Set();
      for (;;) {
        skipWs();
        if (text[i] === '}') { i++; return; }
        if (text[i] !== '"') return; // malformed: JSON.parse already refused it upstream
        const key = readString();
        if (keys.has(key)) out.push(`"${key}" appears twice in the same object${path ? ` (in ${path})` : ''} — the first one would be silently lost. Remove the duplicate and save the file again.`);
        else keys.add(key);
        skipWs();
        if (text[i] === ':') i++;
        parseValue(path ? `${path}.${key}` : key, depth + 1);
        skipWs();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return; }
        return;
      }
    }
    if (c === '[') {
      i++;
      for (;;) {
        skipWs();
        if (text[i] === ']') { i++; return; }
        parseValue(path, depth + 1);
        skipWs();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return; }
        return;
      }
    }
    if (c === '"') { readString(); return; }
    // A literal (number, true, false, null): runs to the next delimiter.
    while (i < n && !',}] \t\n\r'.includes(text[i])) i++;
  };
  try { parseValue('', 0); } catch { return out; }
  return out;
}

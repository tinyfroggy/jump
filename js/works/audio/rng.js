// The Unending Works audio: audio-only random numbers.
//
// Audio never calls Math.random (gameplay draws from it, and a draw from presentation code would
// shift every later gameplay roll). Every stream here is a private, seeded generator; the same seed
// always gives the same sequence in the browser, in the Worker and in Node.
//
//   const r = makeRng(seedOf('salvager.step', 3));  r() in [0, 1);  r.range(a, b);  r.int(n)
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + next() * (hi - lo);
  next.int = n => Math.floor(next() * n);
  next.pick = list => list[Math.floor(next() * list.length)];
  next.sign = () => (next() < 0.5 ? -1 : 1);
  // Gaussian-ish (sum of three uniforms), mean 0, roughly unit spread, bounded to +-3.
  next.bell = () => (next() + next() + next() - 1.5) * 2;
  next.fork = salt => makeRng(hash32(`${a}:${salt}`));
  return next;
}

// FNV-1a over a string (and optional extra numbers): stable seeds from names.
export function hash32(str, ...nums) {
  let h = 0x811c9dc5;
  const s = nums.length ? `${str}#${nums.join(',')}` : String(str);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h >>> 0;
}

export const seedOf = (name, ...nums) => hash32(name, ...nums);

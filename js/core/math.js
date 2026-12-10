export function approach(v, target, amount) {
  return v < target ? Math.min(v + amount, target) : Math.max(v - amount, target);
}

export function norm(x, y) {
  const len = Math.hypot(x, y);
  const l = len || 1;
  return { x: x / l, y: y / l, len };
}

export function center(box) {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

export function rand(a, b) {
  return a + Math.random() * (b - a);
}

export function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

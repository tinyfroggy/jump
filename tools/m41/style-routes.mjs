// "Style run": the 100% route (every secret, the boss) played for show instead of speed. Media
// only; never part of validation. The bot plays the same validated room routes
// (tools/chapter/routes.mjs) and adds flourishes at safe spots: aerial sword combos, rocket
// jumps, pistol lifts, machine-gun arcs, sniper cracks and optional fights. Every flourish goes
// through the same input actions a player has (see tools/chapter/bot.mjs); the run is strict
// (any damage fails it), so a flourish can never cost a heart.
import { readFileSync } from 'node:fs';
import { ROUTES, SECRET_ROUTES, FULL_ORDER_100 } from '../chapter/routes.mjs';

// Flourishes. Each starts and ends grounded; most are vertical so the hero ends near where it began.
export const FLOURISH = {
  // Jump, sword straight up at the apex, double jump, sword up again, land.
  sky(b) {
    b.dashReady();
    b.jumpHold().apex().slash(-90).apex().jumpHold().apex().release('jump').slash(-90);
    return b.land();
  },
  // Jump, double jump, then a downward sword plunge.
  plunge(b) {
    b.dashReady();
    b.jumpHold().apex().jumpHold().apex().release('jump').slash(90);
    return b.land();
  },
  // Sword dash out and back: one way on the ground, then the other way in the air.
  swing(b, dir = 1) {
    b.dashReady().slash(dir > 0 ? 0 : 180).wait(24).dashReady();
    b.jumpHold().apex().release('jump').slash(dir > 0 ? 180 : 0);
    return b.land();
  },
  // Jump, pistol shot straight down at the apex (boost), double jump on top of it.
  pistol(b) {
    b.reload('pistol').dashReady();
    b.jumpHold().apex().release('jump').fire('pistol', 90).apex().jumpHold().apex().release('jump').slash(-90);
    return b.land();
  },
  // Rocket jump: jump, rocket into the floor, sword plunge on the way down.
  rocket(b) {
    b.reload('rpg').dashReady();
    b.leap(null, [{ at: 2, do: 'fire:rpg:90' }, { at: 'apex', do: 'jump' }, { at: bb => bb.vy > 120, do: 'slash:90' }], { release: true, pogo: false });
    return b;
  },
  // Machine gun: a held arc over the head, one side to the other.
  arc(b, dir = 1) {
    b.stop().select('machinegun');
    const a0 = dir > 0 ? -170 : -10, a1 = dir > 0 ? -10 : -170, n = 70;
    b.aim(a0).hold('fire');
    for (let i = 0; i <= n; i++) { b.aim(a0 + (a1 - a0) * i / n); b.step(1); }
    b.release('fire').wait(10);
    return b;
  },
  // Sniper: a crack straight up, then reload.
  snipe(b) { b.stop().reload('sniper').fire('sniper', -90).wait(30); return b; },
  // Machine gun held straight down in the air: the controlled fall, hovering.
  hover(b) {
    b.dashReady();
    b.leap(null, [{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'hold:machinegun:90' }], { release: true, pogo: false, spikes: false });
    return b;
  },
  // Stand still for n steps (breathing room in the video).
  pause(b, n = 30) { b.stop().wait(n); return b; },
};

// What each room adds, keyed by the room the hero is in. `start`: right after the route-level
// entry; `end`: just before the route leaves the room through a side door. Each item: { at: column
// to walk to first (optional), do: [flourish names, 'name:arg'] }. The plan is chosen by
// tools/m41/style-build.mjs (every flourish kept only if the whole rest of the run still passes
// without a hit; extra time shifts the shared random stream, so the check is end to end) and
// stored in style-plan.json.
export const STYLE = JSON.parse(readFileSync(new URL('./style-plan.json', import.meta.url), 'utf8'));

function play(b, items) {
  for (const s of items || []) {
    const room = b.room;
    if (s.at != null) b.walk(s.at, 0.2);
    for (const f of s.do) {
      const [name, arg] = f.split(':');
      FLOURISH[name](b, arg == null ? undefined : +arg);
      if (b.room !== room) b.fail(`style ${name} left ${room}`);
      b.note(`style ${name}`);
    }
  }
}

// Style routes for a plan: same ids as the routes they wrap, prefixed with "x-". The first one
// installs the end-of-room hook on the bot (once per room, before its first side-door exit).
export function styleRoutes(style = STYLE) {
  const routes = {};
  for (const id of FULL_ORDER_100) {
    const r = ROUTES[id] || SECRET_ROUTES[id];
    routes[`x-${id}`] = {
      ...r, id: `x-${id}`, from: r.from || id,
      run(b) {
        if (!b.styled) {
          const leave = b.leave, done = new Set();
          b.leave = (dir = 'right', max = 900) => {
            if (style.end[b.room] && !done.has(b.room)) { done.add(b.room); play(b, style.end[b.room]); }
            return leave(dir, max);
          };
          b.styled = true;
        }
        play(b, style.start[b.room]);
        r.run(b);
      },
    };
  }
  return routes;
}
export const STYLE_ROUTES = styleRoutes();
export const STYLE_ORDER = FULL_ORDER_100.map(id => `x-${id}`);

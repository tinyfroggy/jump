# 05 — Training dummy

## Behaviour

A training dummy is a **target**: an entity with the target capability (`js/entities/enemy.js`).

| Property | Behaviour |
|---|---|
| Movement | Anchored. Never moved by knockback, gravity, blasts, the hook or the sword. Pinned to its spawn point |
| Health | Immortal (`hp: Infinity`) and never dies |
| AI and attacks | None |
| Hit tests | Identical to enemies: pistol, sniper, RPG, MG, sword (ground and air), pogo, reflected orbs |
| Resource refresh | Hitting a dummy in the air refreshes dash and double jump, exactly like hitting an enemy |
| Pogo | Bounces like an enemy and can be repeated |
| Hook | Latches to the dummy as an **anchor** and pulls the player; the dummy is never dragged |
| RPG | A rocket that touches a dummy explodes with cause `enemy`: damage and blast, but **no self-launch** (a dummy is not terrain) |
| Feedback | Straw particles, a flash frame and a straw hit sound |
| Counters | Per dummy, `hits` and cumulative `damageTaken` are drawn above it while the overlay is open; overlay totals `targets N hits M dmg`. `Y` resets them |

Kinds:
- `training`: on a post, standing on the ground;
- `training_hang`: hanging from a rope;
- the M1 floating `dummy` (pogo target) now has the same capability and keeps its bob.

## Art

The straw dummy sprites (`enemy_training`, `enemy_training_hang`: idle + hit-flash frames) were drawn by **Codex, gpt-6.2-sol, medium reasoning**, as the designer instructed. A test checks frame sizes and palette keys.

## Station I — Training dummies

Use `?level=test&debug` and `]` to reach station I.
1. Ground dummy on a post: try every weapon and the ground slash.
2. Four suspended dummies at increasing heights: hit one in mid-air to refresh dash and double jump.
3. A pit with three dummies on rising steps: a held-right pogo chain hits all three. The spacing was found by simulation and is covered by a test.
4. A training turret behind the pit (`T` toggles turrets) for reflected-orb practice.

## Tests (11, `tests/dummy.test.mjs`)

They check that:
- training dummies have the target capability and imps do not;
- every firearm hits the ground dummy, which never moves or dies;
- repeated MG hits are all counted, damage accumulates, and the dummy stays put;
- a rocket on a dummy gives no self-launch;
- a ground slash does not move it and an air hit refreshes resources;
- pogo off a suspended dummy repeats;
- the hook treats a dummy as an anchor;
- reflected orbs damage it without moving it;
- the counters reset;
- every dummy in station I is a target and the pogo chain hits all three;
- the art is valid.

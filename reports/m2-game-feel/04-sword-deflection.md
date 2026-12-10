# 04 — Sword deflection

## Phase 2 was cancelled by the designer

The designer's override:

> Skip Phase 2 entirely. Preserve the existing Dash + Slash + Deflect behavior exactly as implemented in M1. Do not separate deflection from dashing. Do not modify existing sword mechanics, timing, momentum, resource consumption, or deflection behavior.

M2 therefore contains **no deflection redesign**:
- no stationary deflection;
- no separate deflect input;
- no change to the 100 ms deflect window (`deflectWindow: 0.1`), the shared dash charge, aware momentum (default, with its toggle), hitstop, or resource use.

## The only code change in the sword since M1

`js/abilities/sword.js`, 5 lines: `strike()` calls the shared `pushEnemy(e, …)` helper instead of setting enemy velocity inline. The helper is the same code; the only difference is that it ignores anchored entities (training dummies and turrets), so a slash never moves a dummy. For every non-anchored enemy the result is identical. The measurements below confirm this.

## Evidence that M1 behaviour is preserved

| Check | Result |
|---|---|
| `npm run measure` (183 values, including all deflect, dash, slash, pogo and momentum values) | 182/182 numeric values identical to M1 `after.json`; only the `_meta.generated` timestamp differs (`data/measure-after.json`) |
| Aware-vs-fixed momentum table | Byte-identical to M1 (`data/momentum.txt`) |
| Ground-dash shared-charge comparison | Byte-identical to M1 (`data/ground-dash.txt`) |
| Reach and vertical reach | Byte-identical to M1 (`data/reach.txt`) |
| Deflect tests (`tests/deflect.test.mjs`) | 13/13 pass, unchanged from M1 |
| Sword tests (`tests/sword.test.mjs`) | 18/18 pass, unchanged from M1 |
| Browser trajectory checksum (includes 2 sword activations) | `60ac3811` at native/30/60/144 Hz and with jitter, the M1 value |

The M1 deflect tests that still pass, unchanged:
- a slash just before contact reflects the orb, faster;
- early and late slashes do not reflect;
- a wrong-way slash does not reflect;
- invulnerability alone only evades;
- an orb is reflected at most once;
- deflection beats damage on the same step;
- fast orbs cannot tunnel;
- deflection works with no dash charge (slash only);
- a dash through an orb after the window is a dodge, not a deflection;
- hitstop keeps presses;
- hitstop never stacks;
- orbs are cleaned up.

## Related M2 additions that do not touch the sword

Reflected orbs damage training dummies without moving them (`tests/dummy.test.mjs`). The deflection station (G) and the turret in station I can be used to practise. Neither changes timing or rules.

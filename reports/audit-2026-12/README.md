# JUMP audit and fixes, December 2026

Open [`report.html`](report.html) in a browser. It works offline and holds:

- 19 before and after comparisons (pictures in `media/`): hit areas that follow the drawings, the five new room paintings, boss arrivals, the map screen, door knockback, the Knight's wind-up with Reduce Flashes, and the Art editor;
- the speed numbers before and after (room entry, start, worst stall, download and memory);
- what changed for players, in the editors and behind the scenes;
- the known limits and the options left for later.

About 250 problems were found over eight audit rounds and fixed on `fix/audit-remediation`, each with a test. The owner approved the set on 2026-12-17.

Rules the owner set during the audit, which the fixes and tests follow:

- hit areas cover the visible body and attached parts; long ceiling tethers (silk, cables, chains, tendons) are never hittable;
- the hero's hit area leaves out its 1 px outline;
- knockback while hurt does not carry the hero through a side door unless the player holds toward it;
- on the Vesper Regent the mask and both fans can be hit; halos, orbits, beams, curtains and seeds cannot;
- Reduce Flashes removes blinking, not motion: the Crucible Knight keeps its charge-up.

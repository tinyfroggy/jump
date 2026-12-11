# The First Trial: executive summary

> This summary is spoiler-light. Secret locations, the shortcut and the boss solution are only in [review/SPOILERS.md](review/SPOILERS.md).

## What was built

**The First Trial** is a complete, playable, standalone experimental chapter for JUMP:
- **15 main rooms** in 5 zones.
- **3 optional secret rooms**.
- **A mandatory three-phase boss.**

It is set in an abandoned proving foundry. You start with only the sword and find five guns on the way up: pistol, hook, machine gun, rocket launcher and sniper. Each gun is a movement tool first and a weapon second.

The chapter has its own title-screen entry. The Tutorial and Sandbox are untouched. Core movement, the sword, pogo, hook, Camera D, HUD C, the machine-gun ground effect, and Assisted switching as the default are all unchanged from M2.1.

## How to launch

```sh
cd playable
node tools/serve.mjs      # or: npm start — then open http://127.0.0.1:8080/
```

Then choose **The First Trial: Begin**. [START-HERE.md](START-HERE.md) has the details and a server option without Node.

## How to play

- **Basics.** Move, jump and double-jump. Strike with the sword (down in the air to pogo off enemies and spikes), and aim and fire guns to be pushed by their recoil.
- **Hearts.** You have **3 hearts**. A hit gives a moment of invulnerability. Hazards cost a heart and put you back on safe ground.
- **Checkpoints.** Every doorway is a checkpoint, and a retry after death takes about half a second.
- **Persistence.** Weapons you find stay through deaths and saves.

Controls are in [review/CONTROLS.md](review/CONTROLS.md); press **H** in game.

## What makes it interesting

- **Weapons are keys and engines.** Each zone hands you one new tool, teaches it safely, then combines it with everything before. By the end, a single crossing can chain a rocket blast, a double jump, a sword dash and a hook pull.
- **Enemies are terrain.**
  - Crawlers and drifters are pogo targets.
  - Chargers smash walls for you.
  - Sentries' orbs can be deflected back.
  - Striking a bulwark's shield bounces you into the air, and the hook yanks it round.
  - Harmless pods launch you away from them when struck.
- **Secrets reward mastery.** Three hidden rooms each hold a relic. One also hides an early weapon that opens a real sequence break later. A sequence break always needs the later skill, and no combination of routes can strand you.
- **The boss tests the chapter's lessons.**
  - **Phase 1:** read a telegraph, then pogo.
  - **Phase 2:** keep moving with no floor.
  - **Phase 3:** everything together.

## Weapon progression

| Zone | Rooms | New tool | Its movement lesson |
|---|---|---|---|
| The Gatehouse | r01–r03 | sword (start), **pistol** | pogo; recoil jumps that reach past the sword's 10.7-tile climb |
| The Bellows Shafts | r04–r06 | **hook** | pull and slingshot; a different tool for each step of a climb |
| The Forge Halls | r07–r09 | **machine gun** | hover and skim over shallow slag |
| The Slag Works | r10–r12 | **rocket launcher** | rocket jumps (25 tiles straight up) |
| The Crucible Spire | r13–r15 | **sniper** | long recoil crossings (25 tiles) |
| The Crucible Heart | boss | — | everything |

## Enemy roster

| Enemy | Threat | Use for movement |
|---|---|---|
| crawler | patrols | pogo target |
| drifter | slow hover | floating pogo step that comes back |
| sentry | aimed orbs | deflect its orbs; a fixed pogo anchor |
| charger | charge | lure it into cracked walls to break them |
| bulwark | shielded front | shield bounce; hook yanks it round |
| pod | harmless | launcher |

Full details: [design/ENEMIES.md](design/ENEMIES.md).

## The most interesting movement combinations (measured)

Values are in tiles. Source: [design/MOVEMENT-REFERENCE.md](design/MOVEMENT-REFERENCE.md).

| Combination | Reach |
|---|---|
| Sword only (jump, double jump, sword dash) | 13.8 across |
| Pistol shot down-back, then double jump and sword dash | 21.8 across |
| Sniper fired backwards mid-jump | 25.3 across |
| Rocket, double jump, sword dash | 34.2 across |
| Rocket jump, double jump, pistol down, sword up | 38.3 straight up |

These numbers set every gap in the chapter: each gate is either clearly reachable with the intended kit or clearly not reachable without it.

## Research lessons used

Full sources and the rule-by-rule mapping are in [research/](research/). The sources are real public talks, interviews and articles, with "snippet only" marked where a page could not be opened.
- **Retry must be nearly free.** Retry takes about 0.46 s, and there is a checkpoint at every door.
- **Teach through geometry, then develop, twist and test.** Each zone gets one new tool.
- **Secrets are optional loops.** They hold no required weapon, and they reward on safe ground.
- **Boss attacks are telegraphed data with clear openings.** There is no unavoidable damage.
- **No softlocks, real or perceived.**

## Major problems found and fixed

There were 20 defects: 7 found internally and 13 from an independent review. All critical and high ones are fixed with regression tests. Full list: [validation/DEFECT-REGISTER.md](validation/DEFECT-REGISTER.md).
- **Critical:** the pause menu crashed inside the chapter.
- **High:**
  - One crawler hit could knock you into spikes for a second heart.
  - A secret was sealed off.
  - Entering one secret crashed the game.
  - Fast hazards could never kill.
  - Invulnerability leaked into the Sandbox.
- **Medium:**
  - The boss could be beaten mostly by deflecting orbs.
  - The phase 2 floor flood had no floor warning.
  - A cleared combat room re-closed when you came back.
  - Developer room entry overwrote the player's save.

## Validation (all automated; see [validation/README.md](validation/README.md))

- **Tests:** 223 unit, regression and chapter tests pass.
- **Routes:** every room, secret and shortcut, and full runs from a fresh save (main path, all secrets, and secrets plus shortcut), complete with 0 deaths in **all 3 switching modes** (23/23 checks).
- **Browser:** replays are **bit-identical to Node at 30, 60 and 144 Hz, native and jittered frame rates**. The browser smoke test passes with no page errors.
- **Media:** every recording in `media/` is **scripted input** (a deterministic bot), labelled as such and checksum-verified. None is human play.

## Remaining limitations

- **Human playtesting is ongoing.** The designer has played up to the final boss and found it difficult but judged that it calls for practice and mastery, not a nerf; the boss balance is preserved pending further playtesting. No human times are recorded, so the §13.3 duration targets (first-time 30–60 min, experienced 15–25, mastered 5–10, optimized under 5) are **untested hypotheses**. The bot's ~3.4 min is a frame-perfect floor.
- **Physical controller validation is pending.** Gamepad input was mocked.
- **Design rules only partly met:**
  - The phase 1 orb telegraph is 0.55 s (the rule asked for 0.6).
  - One sniper gap is close to the pistol's reach.
  - There is no automated escape proof for every boss attack.

See [validation/KNOWN-LIMITATIONS.md](validation/KNOWN-LIMITATIONS.md).

## What needs human evaluation

- Whether it is fun and fair for a first-time player.
- How long it really takes.
- Whether the secrets and the shortcut are discoverable.
- Whether the boss telegraphs are readable.
- How it feels on a real gamepad.

Use [review/PLAYTEST-GUIDE.md](review/PLAYTEST-GUIDE.md) (spoiler-free) and [review/HUMAN-VALIDATION-CHECKLIST.md](review/HUMAN-VALIDATION-CHECKLIST.md). Questions and recommendations are in [review/OPEN-QUESTIONS.md](review/OPEN-QUESTIONS.md) and [review/RECOMMENDATIONS.md](review/RECOMMENDATIONS.md).

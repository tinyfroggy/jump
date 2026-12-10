# M3 "The First Trial": design research

Research date: 2026-12-10. Source status for every URL is listed in [SOURCES.md](SOURCES.md).

## How to read this

Each finding is split so evidence and opinion don't blur:

- **Verified**: taken from a page I opened and read.
- **Snippet only**: seen only in a search-result summary. Treat as unconfirmed.
- **Interpretation**: my reading of why it works, its weak points and what it means for JUMP.
- **Rule**: a testable recommendation. Every number in a rule is my proposed starting value unless a source is named for it. These numbers are **hypotheses** to be playtested.

## What I could not get

- **The "Iron Ramble" shortcut story was not found.** See finding 12.
- **The Celeste level-design GDC talk** was not watched or read. The GDC Vault page gave only the abstract. Statements about its content come from third-party write-ups and are marked that way.
- **No primary Team Cherry statement on pogo traversal, enemy placement or telegraphing** turned up. What I have from Team Cherry is about boss attack selection, enemy mobility and world design.
- **Not accessible:** GameSpot's Silksong article and Nintendo Life's Metroid Dread articles (HTTP 403), the Boss Keys Hollow Knight subtitles (403). No Studio MDHR GDC talk was found. The Gunbrella interview page returned no readable text.
- I watched no videos.

---

## 1. Teach, develop, twist, test, then rest

**Verified.**
- Nintendo's Koichi Hayashida describes the *kishōtenketsu* structure: introduce a concept, develop it, add a change-up, then conclude.
- Yacht Club describes Shovel Knight levels as: introduce an idea, complicate it, layer it with others, test with a hard version, cool down, start the next idea. Before the boss, all ideas combine. Every room, set of rooms and level ramps up and cools down.
- Mario often follows the introduction with a low-stakes playground (also Yacht Club's observation).

**Snippet only.** A summary of Thorson's talk says Celeste rooms introduce movement ideas, compose difficulty, guide attention and author recovery across hundreds of short screens ([gamedesign.gg](https://gamedesign.gg/watch/designing-celeste/)). A blog based on the talk adds that a room should be readable but allow more than one solution ([Primed Pixel](https://primedpixel.co.uk/blog/essays/lessons-ive-learnt-from-celestes-level-design/), opened; it is the author's reading of the talk).

**Interpretation.**
- *Why it works:* the player learns the verb while failure is cheap, so a later death reads as an execution error, not as confusion.
- *Weaknesses:* applied rigidly it becomes predictable. With 15 rooms and five weapons plus the sword, there is no space for a full four-beat arc per weapon in separate rooms.
- *JUMP:* fit the arc into a **pair of rooms per new weapon**, with beats inside each room. Five weapons × 2 = 10 rooms. That leaves 5 rooms for the sword opening, combinations and the pre-boss exam.

**Rule.** For each weapon: Room A = pickup, safe introduction (a miss costs under 2 s and no HP), then one developed use with a hazard. Room B = twist (the weapon plus the sword or an enemy), then a short test, then a safe landing area. Test: a first-time player performs the weapon's core movement use before the first hazard that requires it.

Sources: [Hayashida interview](https://www.gamedeveloper.com/design/the-structure-of-fun-learning-from-i-super-mario-3d-land-i-s-director), [Yacht Club deep dive 2](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-2-5)

## 2. Teach through geometry, and make intent legible

**Verified** (Yacht Club's walkthrough of introducing the enemy Grapps):
- "Level design is about building trust with the player."
- The room transition gives a moment to preview what is next. The new thing is brightly coloured, moves at once, and blocks the only way forward, so the player must interact with it.
- A low overhang stops the player trying to jump over it, which removes a wrong lesson.
- Slow or hidden versions of the enemy would teach the wrong thing or cause a cheap hit.
- Spacing is exact: if the weak point were higher, lower or further, the player would leave the screen or fall in despite playing correctly.
- Platforms are at consistent widths. Entrances and exits have buffer space. Gaps are either clearly jumpable (3–4 tiles) or clearly not (7–8), against a 5-tile maximum. "We're not here to test whether the player can successfully press the jump button 0.01 seconds before they run off the ledge."

**Interpretation.**
- *Why it works:* the geometry deletes wrong hypotheses, so the player finds the right one quickly.
- *Weaknesses:* tightly funnelled rooms can reduce expression and sequence breaking, which JUMP wants. Funnel the *first* use only.
- *JUMP:* recoil weapons are unintuitive because you aim away from where you want to go. The first pistol room should make "shoot down to go up" the obvious experiment, for example a ledge just above double-jump reach with a bright target or arrow-like geometry directly below it. A ceiling should block the tempting wrong approach.

**Rules.**
- No required jump may sit in the ambiguous band. Each required gap is either comfortably inside the intended kit (at least 1 tile of margin in the bot-measured envelope) or visibly impossible with it.
- Each new enemy or hazard first appears alone, on screen for at least 1 s before it can hurt.
- A 2-tile clear buffer inside every room door: no hazard or enemy can hit a player who has just entered.

Sources: [deep dive 2](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-2-5), [deep dive 5](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-5-of-5)

## 3. Retry must be nearly free

**Verified.**
- Team Meat's stated formula for removing frustration: "Remove lives, reduce respawn time, keep the levels short and keep the goal always in sight."
- McMillen: difficulty ≈ chance of death × penalty for dying. Without lives, the penalty is restart time plus level length. Respawn is "almost instantaneous". Small levels where you can see the goal lower the stress of the unknown and the distance to replay. The replay of all attempts rewards persistence and shows learning.
- Iron Bramble's demo patched its camera to jump straight to the player on a spike respawn instead of travelling slowly.

**Interpretation.**
- *Why it works:* a short loop keeps attention on the mistake, so very hard content reads as practice.
- *Weaknesses:* instant retry only helps if the checkpoint is close. It can also make careless trial-and-error optimal. With 3 HP, a hit that does not kill is a second punishment system, and a player at 1 HP may deliberately die to refill (see finding 5).
- *JUMP:* STATE.md already targets about 0.4 s and room-entry checkpoints. That agrees with the research. The camera, the weapon ammo, the sword's cooldown and buffered inputs must all reset within that window.

**Rules.**
- Death to full control in **≤0.5 s** (target 0.4 s). Measure it in a test, in physics steps.
- No death costs more than **30 s of replay** for a player who already knows the room. Add a mid-room flag if it would.
- Camera snaps on respawn. Moving hazards reset to the same phase.

Sources: [SMB postmortem](https://gamedeveloper.com/audio/postmortem-team-meat-s-i-super-meat-boy-i-), [McMillen, "Why So Hard?"](https://www.gamedeveloper.com/game-platforms/-i-super-meat-boy-i-s-mcmillen-explains-why-so-hard-), [Iron Bramble news](https://store.steampowered.com/news/app/4328820)

## 4. Quiet forgiveness under hard challenges

**Verified.**
- Thorson lists: coyote time, jump buffering, half gravity at the jump peak while jump is held, jump and dash corner correction, a wide wall-jump window, lift momentum storage, and a grace window that converts one wall jump type into another. All widen timing or position "in the player's favor"; Thorson calls this a big reason Celeste feels kind although hard.
- Celeste's published `Player.cs`: coyote time `0.1 s`, upward corner correction `4 px`, dash corner correction `4 px`, wall-jump check distance `3 px` (the article says "2 pixels from a wall", so the two describe it slightly differently).

**Interpretation.**
- *Why it works:* it removes failures the player cannot perceive as their own, without lowering the skill the room asks for.
- *Weaknesses:* every grace window changes reachability. A sequence-break measurement made without them is wrong. Over-wide windows make precise tech feel mushy.
- *JUMP:* `js/config.js` already has coyote `0.1 s` (equal to Celeste's) and jump buffer `0.12 s`. The gaps are on the recoil side: aim and fire timing.

**Rules.**
- Buffer a fire press made just before landing, since the pistol reloads on landing. It should fire on the first step it can.
- Buffer the sword and honour a swing that connects within a few steps of a hit window. For deflects, prefer a window of at least 0.12 s.
- Add 4–8 px of head-corner correction if the room tests show corner bonks during recoil flight.
- Gap and gate widths are measured **with** all grace windows on, by bot.

Sources: [Celeste & Forgiveness](https://maddymakesgames.com/articles/celeste_and_forgiveness/index.html), [Player.cs](https://github.com/NoelFB/Celeste/blob/master/Source/Player/Player.cs)

## 5. Optional difficulty: collectibles, secrets and banking

**Verified.**
- Thorson says strawberries, B-sides and Assist Mode all help players find the challenge level that fits them. Strawberries sit behind optional platforming.
- Yacht Club: secrets generally head in a different direction from the main path, are harder to enter than the main path, and are usually one screen wide so the dead end is obvious. Hard secret rooms are loops with the reward at the *end* of the challenge, so a player cannot grab it mid-challenge and die to keep it. Some Celeste strawberries only count once you leave or complete the challenge.
- Neon White's gifts appear only after you finish a level, giving a break from the clock and requiring the full card kit. One gift path was unclear until it was made to look like part of the stage with planks pointing to it.

**Interpretation.**
- *Why it works:* skilled players get harder content without raising the main path's floor.
- *Weaknesses:* a secret that needs a weapon not yet owned can look like a bug. Persistent pickups plus free respawn invite "grab and die".
- *JUMP:* three secrets map well to three skills: sword pogo chain, recoil conservation, and a deflect or hook-yank puzzle.

**Rules.**
- Each secret is one screen, optional, and counts **only on reaching safe ground**.
- Each has one visible tell (a gem-like glint, a broken pipe, a ledge pointing off route).
- Weapons never come from secrets; weapon pickups stay on every route that depends on them.
- Failing a secret returns the player to the secret's entrance, not further.

Sources: [Vice, Celeste Assist Mode](https://www.vice.com/en/article/celeste-difficulty-assist-mode), [deep dive 3](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-3-5), [deep dive 5](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-5-of-5), [Neon White (Game Developer)](https://www.gamedeveloper.com/road-to-igf-2023/-neon-white-and-designing-for-player-creativity), [Game Informer, making a level](https://gameinformer.com/feature/2022/11/25/how-a-neon-white-level-is-made)

## 6. Assist options without shame

**Verified.** Thorson: from the designer's view "Assist Mode breaks the game", but it empowers players. It was renamed from "Cheat Mode", and its preamble was rewritten after a player said the "intended" framing felt othering. A save-file brand for assisted play was removed.

**Interpretation.** Not needed for an experimental chapter, but cheap in a browser prototype and useful for testers. *Weakness:* assisted runs pollute difficulty analytics.

**Rule.** Optional. If added: game speed (0.7×) and invincibility, neutrally worded, flagged in analytics only.

Sources: [Vice](https://www.vice.com/en/article/celeste-difficulty-assist-mode), [Vice follow-up](https://www.vice.com/en/article/celeste-assist-mode-change-and-accessibility)

## 7. Weapons as traversal: clarity, simplicity, resources

**Verified.**
- Neon White's team made dozens of discard abilities and shipped about seven of the simplest. "The more clever the idea, the more puzzle-like the game became."
- "Every card has to have an obvious purpose in the moment that you pick it up." A bomb card used only for a shortcut confused first-time players, who thought they had missed something.
- Esposito: the obvious path is easy to follow but gives a poor time. Shortcuts were hand-designed, with room for improvisation. Encounters were blocked out alone, then assembled, and assembly revealed shortcuts.
- A designer on Neon White: if you're ever confused about what to do, the game falls apart. First run must be clear, and the optimised run must also feel intended.

**Interpretation.**
- *Why it works:* when the tool's use is obvious, mastery becomes routing and execution.
- *Weaknesses:* Neon White's levels are built for replay with timers and ghosts. A one-shot 15-room chapter gets less replay, so hidden shortcuts will be found less often. Hand-fed tools also make weapon use feel scripted.
- *JUMP:* five weapons with overlapping movement effects risk confusion. Each needs one sentence of identity: pistol = one burst in any direction; hook = go to a point; machine gun = hover and extend; RPG = launch off a surface; sniper = flat long dash.

**Rules.**
- On pickup, the room forces the weapon's core use within 5 s, in view.
- Never introduce two weapon behaviours in one room.
- After clearing the chapter, show per-room times. That gives shortcuts a reason to exist.

Sources: [Neon White (Game Developer)](https://www.gamedeveloper.com/road-to-igf-2023/-neon-white-and-designing-for-player-creativity), [Game Informer](https://gameinformer.com/feature/2022/11/25/how-a-neon-white-level-is-made)

## 8. Recoil movement: refill on landing, and give it air

**Verified.**
- Downwell (article summary of Fumoto's GDC 2016 talk): the gun boots both attack and manoeuvre. Plain limited ammo slowed the game, and a timed stamina refill broke tempo. The fix was an instant refill on touching ground. Gun boots made levels feel cramped, so Fumoto added much more space, fewer platforms and more floating enemies. Chaining stomps emerged in play and became the combo system.
- Plague Knight (Yacht Club): the bomb burst is committed (left/right barely change it) and must be planned. Double jump and slowing while throwing give back control, so a careful player can recover. Larger knockback made enemy placement matter more.
- Rusted Moss (developer post): grapple plus gun recoil, puzzles with no "intended" solution, an accidental movement ability found by QA was kept.

**Interpretation.**
- *Why it works:* a landing refill turns ammo into a spatial resource that the level designer controls by placing ground.
- *Weaknesses:* recoil overshoots. Rooms built for run-and-jump feel cramped or lethal with it. One round per airtime means one aim mistake ends the attempt.
- *JUMP:* the pistol is Downwell's rule with a magazine of one. Sword hits already refresh the dash and double jump, which makes floating enemies and orbs natural "air ground". Whether a sword hit should also reload the pistol is a major design lever; if it does, every chain-able target becomes a possible sequence break.

**Rules.**
- Recoil rooms: at least 4 tiles of clear space around each expected flight path, and no spikes on the far wall of a first-use launch.
- Every multi-step air chain has a visible refresh point (enemy, orb, anchor) at each step.
- One refresh rule, shown the same way everywhere (flash on the player when the weapon or jump returns).
- **Hypothesis to test:** keep reload strictly on landing for the first pass. Add "sword hit reloads" only if bots show the combine rooms need it.

Sources: [Thumbsticks on Fumoto's talk](https://www.thumbsticks.com/gdc-2016-ojiro-fumoto-on-polishing-downwells-gun-boots/), [Kill Screen](https://www.killscreen.com/the-tricky-brilliance-of-downwells-gunboots/), [Plague Knight mobility](https://www.gamedeveloper.com/design/shovel-knight-plague-of-shadows-mobility-design), [Rusted Moss on Xbox Wire](https://news.xbox.com/en-us/2024/06/20/rusted-moss-mixes-physics-with-creativity/)

## 9. Pogo and enemies as terrain

**Verified.** Shovel Knight keeps a small move set so interest comes from level elements. Its levels rarely ask for more than 3–4 tile jumps; challenge comes from overlapping jumps with enemies and objects. An enemy "on its own often isn't engaging for very long"; interplay with other objects is what makes it good. Enemies must behave predictably so players can learn them, and some are set not to respawn where re-entry would cause an unfair hit.

**Snippet only.** A hidden object in Lich Yard teaches that things stick to red paint without text ([Substack essay](https://pausebutton.substack.com/p/how-video-games-introduce-their-mechanics)).

**Interpretation.**
- *Why it works:* an enemy that is also a platform asks combat and movement questions at once.
- *Weaknesses:* a pogo target that wanders makes a jump random. Contact damage plus pogo means a near miss costs HP.
- *JUMP:* the six planned enemies (crawler, drifter, sentry, charger, bulwark, puffer) should each have a combat role **and** a traversal use. For example: drifter = pogo stepping stone, sentry = deflect target, bulwark = cannot be slashed head-on but is a pogo surface, hook-yankable small enemy = movable stepping stone.

**Rules.**
- Any enemy used as required footing has a deterministic path that resets on room entry.
- It comes back within about 1.5 s if the room cannot be finished without it (the current sandbox value is 2.5 s).
- The pogo hit area is wider than the contact-damage area from above.
- At most 4 enemy types in one room before the final exam.

Sources: [deep dive 2](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-2-5), [deep dive 4](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-4-5), [Siliconera interview](https://www.siliconera.com/shovel-knight-developer-on-level-design-speedrunning-and-death/)

## 10. Difficulty rhythm and checkpoint health

**Verified.**
- Yacht Club ramps and cools down in cycles. Health pickups are the lever to relieve tension, sit near checkpoints, and exist partly so players never want to die just to refill. The team almost always makes levels too hard first, because developers get better at them.
- A puzzle developer (Puzzledorf) found a steady ramp made players feel *they* were getting slower; easy levels after hard ones made players feel capable and more likely to finish. This is a puzzle game and a small sample.
- An action-boss designer: boss fights "pace the entire game"; intensity builds toward them and releases after (Mike Stout).

**Interpretation.**
- *Why it works:* relief lets the player feel the skill gained.
- *Weaknesses:* a rest room that has nothing to do is filler.
- *JUMP:* use the first room after each new weapon pair as a "show off" room: easy, fast, flashy.

**Rules.**
- Target intensity (1–5) per room, roughly: 1,2,3 | 2,3,4 | 2,3,4 | 2,4,5 | 3,4 | 1 (calm antechamber) | boss.
- Never two peak rooms in a row.
- Refill HP at every checkpoint (already decided, D2).
- Playtest flag: any room with more than 2.5× the median deaths gets reviewed.

Sources: [deep dive 3](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-3-5), [Puzzledorf pacing](https://www.gamedeveloper.com/game-platforms/reflections-on-difficulty-pacing-in-i-puzzledorf-i-), [Mike Stout on boss design](https://www.gamedeveloper.com/design/boss-battle-design-and-structure)

## 11. Boss design

### 11a. Readable, consistent attacks
**Verified.**
- A Death's Gambit designer: readability (telegraph before, expected outcome after) is what makes a fight feel fair. The same signal must always mean the same thing. Damage should match apparent danger. "Don't compromise readability as a means to increase difficulty." Add difficulty with chained patterns, changed timings after the player has learned the base, shorter punish windows, or speed once patterns are learned. Waiting time should be proportionate to the reward window.
- Double Fine (GDC 2023 write-up): Psychonauts 2 boss attacks are built as telegraph → attack → recovery chains, with light randomisation inside set limits.

**Interpretation.** *Weakness:* long telegraphs with a fixed order become a dance with no decisions. *JUMP:* THE EXAMINER's two forge hands and furnace core give clear telegraph carriers: the hand that glows or lifts is the hand that acts.

**Rules (hypotheses).**
- Every attack has startup, active and recovery stored as data.
- Startup ≥0.6 s on first appearance, never below 0.4 s. Each has a unique pose plus sound.
- Recovery ≥0.6 s, long enough for a sword approach from anywhere the dodge normally leaves the player.
- Orange/orb-colour = deflectable, a second fixed colour = must avoid. No exceptions.

### 11b. Phases that teach, then test
**Verified.**
- Stout's beats: build-up that trains the needed skill, reveal, "business as usual", escalation, midpoint breather, full intensity. Teach anything new in the early beat with "enough time, space, and safety". Give the boss ways to avoid being locked in a hit-stun loop. The boss tests skills the game taught.
- Studio MDHR (Game Informer) tries to make final phases neither the longest nor the hardest.

**Rules.**
- Phase 1: sword and deflect, 2–3 attacks. Phase 2: arena changes and demands recoil or hook movement, adds 1–2 attacks. Phase 3: recombines known attacks; **no new mechanic**, and not longer than phase 2.
- Each phase transition is a 1–2 s safe breather that clears all projectiles.
- A death restarts at the current phase, with the intro skipped. **Hypothesis:** this keeps retries fair; the cost is that nobody has to do the full fight cleanly.
- A fair first clear takes about 2–3 minutes of fighting.

### 11c. No unavoidable or luck-based damage
**Verified.** Team Cherry's Pellen: Silksong bosses choose the action first, then move into position for it, instead of choosing by player distance. They are more proactive and "move with you". A journalist reports being hit by boss bodies much more often as a result; that is the journalist's experience, not a developer statement.

**Interpretation.** Choosing first then repositioning is a good way to keep a boss dynamic and avoid exploitable distance rules. *Weakness:* repositioning movement itself becomes an untelegraphed hazard. *JUMP:* with 3 HP, one unreadable body hit is a third of the health bar.

**Rules.**
- Boss repositioning has no contact damage unless it is a telegraphed charge.
- Random choice only among attacks that are safe to follow from the current state; no immediate repeats; each phase opens with a fixed order.
- Automated test: for every attack × a grid of player positions and states (grounded, airborne with no jump, no pistol round), at least one escape exists. Include the worst-case overlap with leftover projectiles.
- Every attack is beatable with the sword and base movement. A specific firearm may make it easier, never mandatory, unless the arena supplies it.

Sources: [Death's Gambit readability](https://gamedeveloper.com/blogs/designing-for-difficulty-readability-in-arpgs), [Psychonauts 2](https://www.gamedeveloper.com/marketing/using-a-modular-system-of-maneuvers-to-design-i-psychonauts-2-i-s-boss-fights-in-a-hurry), [Mike Stout](https://www.gamedeveloper.com/design/boss-battle-design-and-structure), [Studio MDHR](https://gameinformer.com/feature/2022/12/27/how-studio-mdhr-builds-a-cuphead-boss), [Team Cherry via Yahoo/GamesRadar](https://currently.att.yahoo.com/att/compared-hollow-knight-silksong-reworked-215853412.html), [This Week in Videogames](https://thisweekinvideogames.com/news/hollow-knight-silksong-acmi-game-worlds-interview-difficulty-intent/)

## 12. The "Iron Ramble lesson"

**Result: I could not find the source.** I found no developer explanation of redesigning an early shortcut so that entry demands the same skill needed afterwards.

What I checked: several web searches, including both spellings; the Steam news feed for **Iron Bramble** (app 4328820; the demo app's feed was empty); the official site; the last 100 posts on the `ironbramble.com` and `emlise.bsky.social` Bluesky accounts, keyword-filtered. Discord, Reddit, X and videos were not checked.

**Verified, nearby only.** Iron Bramble is a momentum and grapple metroidvania from the creators of Rusted Moss; its site says platforming challenges have no intended solutions. A demo patch fixed a grapple-reach glitch ("sorry, speedrunners!"), and the final demo update says the developers plan to keep the elastic hook behaviour.

**Hypothesis.** "Iron Ramble" may be a misspelling of Iron Bramble, and the remark may come from a channel I did not check. Don't cite it as sourced until someone supplies a link. The principle is still sound on its own.

**Interpretation.**
- *Why it works:* the shortcut becomes a skill check that certifies the player is ready for what lies beyond. The discovery is kept rather than punished.
- *Weaknesses:* the "same skill" is not the same *kit*. A player may pass the movement check yet lack a weapon the later room needs. Entry also tests a skill once, while the destination may demand it repeatedly.
- *JUMP:* before gating, ask what the destination assumes, in both skill and inventory.

**Rule.** For each supported break, write down: entry technique, destination's hardest requirement, weapons the player may be missing, and how they get back or onward. Entry must be at least as hard as the technique the destination first asks for. If the destination needs a weapon, it grants it in the first room, or the break ends at a secret with a return route.

## 13. Sequence breaking and ability gates without softlocks

**Verified.**
- Metroid Dread's principal designer Jacobo Luengo: preventing softlocks with many mobility abilities and rule-breaking players was very difficult; "all you can do is try to minimize it as much as possible by covering all the cases you can think of." Some breaks were designed in (early Bombs shorten the Kraid fight), others come from players. The interviewer's note gives a case where a break can still strand the player.
- Rusted Moss gates by skill and creativity, not keys.
- Team Cherry avoids a strict "lock and key" feel and lets players leave the path, so they can get around a wall by exploring.
- Yacht Club uses invisible blockers so players cannot leave rooms in unhandled ways.
- Shovel Knight's speedrun pass: timed elements start in the ideal phase on room entry.

**Interpretation.** *Why it works:* supported breaks reward mastery and make the world feel honest. *Weaknesses:* test space grows with every combination of room, weapons owned and route. *JUMP:* edge-door rooms make this tractable: the state is (room, door, weapons owned).

**Rules.**
- Keep a table of rooms × doors × minimum kit. Test every reachable state: it can reach the chapter exit, or it can get back.
- Support 2 deliberate breaks well, not many loosely.
- Skipping a pickup must not strand the player. Later rooms either work without it, or the skipped weapon is available again on that route.
- Back every door both ways, or mark one-way drops visibly.

Sources: [Luengo interview](https://shinesparkers.net/interviews/jacobo-luengo/), [Rusted Moss](https://news.xbox.com/en-us/2024/06/20/rusted-moss-mixes-physics-with-creativity/), [This Week in Videogames](https://thisweekinvideogames.com/news/hollow-knight-silksong-acmi-game-worlds-interview-difficulty-intent/), [deep dive 4](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-4-5)

## 14. Real and perceived softlocks

**Verified.** Iron Bramble demo fixes included: a death loop from a moving block pushing the player into spikes, respawning directly onto spikes, enemies stuck under the floor that blocked an arena clear, getting stuck in solids that appear, and an endless fall when entering a room with too little upward momentum. Shovel Knight's routing rules aim to stop players feeling lost: consistent direction language, and no mimicking a main path with a secret.

**Interpretation.** A perceived softlock is a player who is alive and able to move but sees no way forward: a pit with no hazard, a closed arena with one enemy hiding, a gap that needs a weapon they don't know they lack.

**Rules.**
- Every pocket the player can reach is either escapable with the minimum kit there, or lethal.
- "Restart room" is on a key and in the pause menu, and costs the same as a death.
- Arena doors show how many enemies remain. Enemies that leave bounds die or respawn.
- Door transitions give enough upward velocity to clear the floor lip.
- Test every checkpoint: a player who presses nothing for 3 s takes no damage.

Sources: [Iron Bramble news](https://store.steampowered.com/news/app/4328820), [deep dive 5](https://www.yachtclubgames.com/blog/specter-of-torment-level-design-deep-dive-5-of-5)

## 15. Respect the player; keep discovered tech

**Verified.** Team Cherry resisted didactic tutorials but added a calmer opening area so players could get used to Hornet's moveset. Celeste's developers use "a light touch" on speedrun-affecting changes and have built some player-found techniques into the game.

**Interpretation and rule.** Keep the first room calm and textless apart from control glyphs. Before removing any movement trick that testers find, ask whether it causes softlocks or skips the boss. If neither, keep it and add it to the bot routes so a physics change cannot silently remove it.

Sources: [ACMI interview article](https://www.acmi.net.au/stories-and-ideas/from-ludum-dare-to-pharloom/), [Vice on Celeste speedrunners](https://www.vice.com/en/article/how-celeste-found-success-in-embracing-speedrunners-who-broke-the-game)

---

## Top 15 actionable rules for The First Trial

1. **Retry in ≤0.5 s** (target 0.4 s): camera snaps, hazards and enemies reset to the same phase, no intro replay.
2. **No death costs more than 30 s** of known content. Checkpoint at every door; add a flag in long rooms.
3. **Safe first use:** each weapon's movement use is performed where a miss costs under 2 s and no HP, within 5 s of pickup.
4. **Arc per weapon:** introduce → develop → twist with the sword or an enemy → test → rest. One new behaviour per room.
5. **No ambiguous distances:** every gap or ledge is clearly possible with the intended kit (≥1 tile margin) or clearly impossible.
6. **Fair entry:** 2-tile buffer inside doors; a new threat is visible ≥1 s before it can hurt; 3 s of standing still at any checkpoint is safe.
7. **Room to recoil:** ≥4 tiles of clearance around expected flight paths; no punishing wall at the end of a first launch.
8. **Visible refresh points** on every air chain, with one consistent "refreshed" signal. Reload stays on landing until tests show a need.
9. **Deterministic stepping stones:** required pogo or hook targets move on fixed paths and return quickly.
10. **Secrets are optional loops:** one screen, harder entry, reward counts on safe ground, never a required weapon.
11. **Supported breaks only after a kit check:** entry demands the destination's technique, and the destination works with the weapons the player might lack.
12. **No softlock states:** every reachable (room, door, kit) can progress or return; every dead pocket is escapable or lethal; restart-room is always available.
13. **Boss attacks are data with startup/active/recovery:** startup ≥0.6 s first time (never <0.4 s), recovery ≥0.6 s, fixed colour language.
14. **Boss phases teach then test:** safe breather between phases, phase 3 adds no new mechanic and is not the longest, death restarts the current phase.
15. **No unavoidable damage:** no contact damage while repositioning, constrained randomness, and an automated escape check for every attack, including no-jump and no-ammo states.

## Open questions only playtesting can settle (hypotheses)

- Does 3 HP with full refill at checkpoints feel meaningful, given that spikes and pits already reset instantly?
- Should a sword hit reload the pistol? It changes both flow and break potential.
- Does the planned order (pistol → hook → machine gun → RPG → sniper) leave enough rooms for the late weapons? The sniper has the least time to be taught and tested.
- Do phase checkpoints in the boss make the fight too easy for a "very challenging" chapter? An optional no-checkpoint run could answer both audiences.

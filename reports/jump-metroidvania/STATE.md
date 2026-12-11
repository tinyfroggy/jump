# JUMP — The Unending Works: restart point

Worktree `~/dev/jump-metroidvania`, branch `jump-metroidvania`, created from main
`f91d97310ab4fc5208e0861c2fd70c3a6ad7d08b` (verified: M4 menu with Settings / Training Room / Continue,
M4.1 scenes present). Nothing merged, pushed or deployed. Main and the M4/M4.1 worktrees are untouched.
Server for this build: `PORT=8081 node tools/serve.mjs` (from this worktree).
Brief: the attachment JUMP-Metroidvania.txt (user-owned, never committed).

## Standing rules
- All drawing / visual design goes to Codex `gpt-6.3-astra`, reasoningEffort `medium`, as a delegate
  (user instruction 2026-12-12). Code, gameplay and level geometry stay with the lead.
- Storage: every write uses the `jump-mv:` namespace (js/core/storage.js). Legacy keys are only read
  (one-way seed). Tests use sentinel legacy records.
- Never commit the brief, M4.md, MASTER-PLAN.md, BIT-TASKS.md, JUMP-CURRENT-STATE.md, media or the ZIP.

## Baseline (before edits)
- npm test 255/255 (26 s).

## Plan (phases)
1. Storage namespace + mode plumbing (world.mode hooks in game.js; chapter untouched in behaviour).
2. Works run core: js/works/* (rooms, doors, run state, save v1 atomic, rests, death rules).
3. Independent Hook ability (own action `hook`: Mouse2 + PadB, remappable), one latch per airborne chain.
4. 24 rooms geometry (tools/works/author-works.mjs -> js/works/room-maps.js), measured reach.
5. Enemies (6 roles), bosses B6 Counterweight and C8 Registrar.
6. Map screen, modules, NPCs, scenes, shortcuts, post-victory.
7. Title menu (Continue / New Game / Settings / Training / Credits).
8. Art (Codex): sprites (ART-CONTRACT.md), district terrain, 24 room scenes, title.
9. Tests: unit + reachability + scripted input routes; browser smoke; frame-rate.
10. Evidence: gallery, clips, spoiler map, ZIP JUMP-THE-UNENDING-WORKS.zip (outside git).

## Progress log
- (start) worktree created, baseline recorded.

# Save compatibility

**Result: 13/13 PASS.** M3 saves load in M4, and saves written by M4 still load in M3 if the
build is rolled back.

**What M4 changes in storage:**
- **Save and records formats are unchanged.** M4 does not modify `js/chapter/save.js`, the run
  save `jump.trial.v1` or the records `jump.trial.records.v1`.
- **One new key: `jump.settings.v1`.** It holds the player's settings and key bindings, is
  validated field by field, and is ignored by M3.

## Cross-build check (real browsers)

Tool: `tools/m4/save-compat.mjs`. Log: `save-compat.txt`, `save-compat.json`.

The 100% scripted route (recorded in the Node simulation, hash `c677a055`) was replayed in both
builds. Each build was stopped at the R08 entry (step 9136) and then run on to the results
screen. Every profile was a fresh, throwaway browser context, so no human save data was read or
written.

| Check | Result |
|---|---|
| Both builds replay the route identically (`c677a055`) | PASS |
| M3 writes a mid-run save and completion records | PASS |
| M4 writes a **byte-identical** mid-run save for the same input | PASS |
| M4 writes byte-identical completion records | PASS |
| M4 writes a byte-identical end-of-run save | PASS |
| M4 title offers Continue for an M3 save, as the first row | PASS |
| Continue (Enter on the real menu) resumes the saved room (R08) | PASS |
| Continue restores the arsenal, relics and deaths | PASS |
| Continue restores the run time (75.41 s against the saved 75.28 s: the run clock keeps running after the room loads) | PASS |
| M4 leaves the M3 records untouched on load | PASS |
| M3 resumes an M4-written save (rollback) | PASS |
| M3 ignores the M4 settings record without errors | PASS |
| No page errors | PASS |

## Unit tests

`tests/m4.test.mjs`:
- Settings records that are missing, corrupt or only partly invalid fall back to defaults field
  by field.
- Settings persist across a reload, and restoring defaults affects only the chosen group.
- Saved key bindings round-trip; invalid saved bindings are ignored.
- The title offers Continue only for a valid save.
- New Run asks for confirmation, defaults to No, and keeps the save on cancel.
- Training, developer tools and menus write no save, records, analytics or settings.

`tests/chapter.test.mjs` (from M3) still covers save validation and checkpoints.

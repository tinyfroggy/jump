// The headless game harness (makeSim, ScriptInput, …) lives in
// tools/works/headless.mjs so the map author's sandboxes (js/ + tools/ only) can
// run the real simulation too (share-rules.mjs). This module re-exports it: every
// existing test/tool import of '../../tests/support/harness.mjs' keeps working
// unchanged, and there is still exactly one harness module instance per run.
export * from '../../tools/works/headless.mjs';

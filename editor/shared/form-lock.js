// V5-beginner-11: a new enemy or boss waits for the newest saved work before it exists. Until
// then the form still shows the old one, so it is locked: typing cannot rename it, and a second
// press does nothing.
export async function whileLocked(parts, run) {
  if (parts.some(el => el.inert)) return undefined;
  for (const el of parts) { el.inert = true; el.style.opacity = '0.45'; }
  try { return await run(); }
  finally { for (const el of parts) { el.inert = false; el.style.opacity = ''; } }
}

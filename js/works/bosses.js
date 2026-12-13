// The Unending Works: boss registry. A boss module registers { create, update, defeated, render,
// drawBar?, onHit?, title, subtitle } under its name (rooms.js `boss:`). See js/works/run.js
// (afterStep) for the contract: st.active = the attempt is running (gates close, doors lock);
// defeated(st) true = victory (flag 'boss:<name>' saved, gates open, the room's reward appears).
export const BOSSES = {};
export function registerBoss(name, impl) { BOSSES[name] = impl; }

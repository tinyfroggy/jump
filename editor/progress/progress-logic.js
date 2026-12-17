// JUMP Studio › Can it be finished? (editor/progress/): which carried items the page offers
// as tick-boxes. Pure, so the choice list is testable without the page.
//
// Only two items can change the answer: DOOR_NEEDS and PICKUP_NEEDS in
// js/works/world/progress.js gate on the hook alone (the sword is carried from the start),
// and the module there states guns gate no doors in this model. The old page also offered
// every gun and module as a tick-box; ticking them changed nothing, which read as a broken
// page (BEG-13). They are gone from the choices — guns and modules still appear in the
// page's "Every item in the world" list, and the page says plainly why only sword + hook
// are ticked. If a future door rule ever gates on another item, add its id here and in
// DOOR_NEEDS/PICKUP_NEEDS together.

export const DOOR_ITEMS = ['sword', 'hook'];

// The tick-boxes: the sword (always carried, locked on), then the hook. `label` and the
// where-it-is-found text come from the caller (the page's itemLabel/homeOf), so this stays
// the single list every preset and checkbox is built from.
export function doorItemChoices({ label = id => id, homeOf = () => '' } = {}) {
  return DOOR_ITEMS.map(id => id === 'sword'
    ? { id, label: label(id), kind: 'You always start with it', locked: true }
    : { id, label: label(id), kind: 'Hook', where: homeOf(id) });
}

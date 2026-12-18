// JUMP developer editors: where Centre puts a room in the Room editor. The view toolbar floats
// over the top of the stage, so a room is fitted into, and centred in, what is left below it:
// otherwise the top rows and a ceiling door sit under the buttons (V5-beginner-9).
export const TOOLBAR_GAP = 8;

// How far down from the top of the stage the toolbar reaches, plus a little air (0 with no toolbar).
export const topInset = (stageTop, barBottom) => barBottom > stageTop ? barBottom - stageTop + TOOLBAR_GAP : 0;

// The zoom at which a roomW x roomH picture fits below the toolbar (20 px margin each side).
export const wholeZoom = (stageW, stageH, top, roomW, roomH) => Math.min((stageW - 40) / roomW, (stageH - top - 40) / roomH);

// The top-left corner that centres a picture of this size in the part below the toolbar.
export const centredAt = (stageW, stageH, top, w, h) => ({ x: (stageW - w) / 2, y: top + (stageH - top - h) / 2 });

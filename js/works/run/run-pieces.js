// Heart pieces (the 'o' pickups, saved as vessel:<room>:<c>,<r>): three make one new heart.
export const PIECES_PER_HEART = 3;
export const PIECE_FX_TIME = 1.2; // the HUD's flash when a piece is taken (s)
export const heartPieces = (taken) => [...taken].filter(t => t.startsWith('vessel:')).length;

// Every room's MV-04 art module (null until drawn). One file per room so artists never share a file.
import A1 from './A1.js';
import A2 from './A2.js';
import A3 from './A3.js';
import A4 from './A4.js';
import A5 from './A5.js';
import A6 from './A6.js';
import A7 from './A7.js';
import A8 from './A8.js';
import A13 from './A13.js';
import B1 from './B1.js';
import B2 from './B2.js';
import B3 from './B3.js';
import B4 from './B4.js';
import B5 from './B5.js';
import B6 from './B6.js';
import B7 from './B7.js';
import B8 from './B8.js';
import B13 from './B13.js';
import B14 from './B14.js';
import B15 from './B15.js';
import C1 from './C1.js';
import C2 from './C2.js';
import C3 from './C3.js';
import C4 from './C4.js';
import C5 from './C5.js';
import C6 from './C6.js';
import C7 from './C7.js';
import C8 from './C8.js';
import C9 from './C9.js';
import C13 from './C13.js';
import { room } from '../astra/world.js';
import { customRoomIds } from '../../custom/custom.js';
// One room per line, in district then number order: a new room goes on its own line in its place
// (A14 after A13), so branches that each add a room touch different lines and merge cleanly.
export const ROOM_ART = {
  A1,
  A2,
  A3,
  A4,
  A5,
  A6,
  A7,
  A8,
  A13,
  B1,
  B2,
  B3,
  B4,
  B5,
  B6,
  B7,
  B8,
  B13,
  B14,
  B15,
  C1,
  C2,
  C3,
  C4,
  C5,
  C6,
  C7,
  C8,
  C9,
  C13,
};
// New rooms from the room editor: the district's sky and terrain with a bare back wall (no painting yet).
for (const id of customRoomIds()) if (!ROOM_ART[id]) ROOM_ART[id] = room(() => {});

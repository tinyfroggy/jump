// One thread of the way-back sweep (tests/editor/room-templates-wayback.test.mjs): judges the
// rooms it is sent with the editor's real-physics check.
import { parentPort } from 'node:worker_threads';
import { loadWayBackGame, roomWayBack } from '../../editor/rooms/way-back.js';

const game = loadWayBackGame();
parentPort.on('message', async room => parentPort.postMessage(roomWayBack(await game, room)));

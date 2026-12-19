// Every boss and mini boss of the game, in one place. Importing this module registers them all
// (./registry.js BOSSES): the game (js/works/run.js), the 1v1 menu and the Room editor's palette
// read that registry, so a new boss added here is in all of them at once. A new boss also needs
// its card in editor/shared/game-things.js GAME_BOSS_INFO and its id in js/works/custom/custom.js
// GAME_BOSSES; tests/works/bosses/registry-cards.test.mjs fails until it has both.
import './counterweight.js'; import './registrar.js'; // B6 / C8 / C9
import './weighmaster.js'; // A13
import './matron.js'; // B13
import './abbess.js'; // C13
import './vesper.js'; // The Vesper Regent, 1v1 arena and rooms of your own
import './scrivener.js'; // B15
export { BOSSES } from './registry.js';

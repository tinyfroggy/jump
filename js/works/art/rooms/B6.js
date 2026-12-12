// Room B6, Counterweight Pit: the approved B3 boss chamber (protected; js/works/b3/). This module
// only routes the room contract to the B3 drawing so B6 stays pixel-identical to MV-03.
import * as B3 from '../../b3/b3.js';
import { b3Grid } from '../grid.js';

export default {
  protected: 'b3',
  terrain(f) { return B3.terrain(f.level, b3Grid(f.level)); },
  back(g, f) { B3.drawBack(g, f.cam, f.level, true); },
  light(g, f) { B3.drawLight(g, f.world, f.cam); },
  sceneArt: () => B3.sceneArt,
};

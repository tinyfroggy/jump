// M4 art direction: zone palettes for the indexed ("ramp") environment sprites.
//
// Environment sprites (js/sprites/env-*.js, window.SPRITES_ENV) are drawn ONCE with symbolic
// colours and recoloured per zone at bake time, so one modular kit gives five distinct zones:
//   .        transparent
//   0 .. 7   main material ramp, darkest (0) to lightest (7)
//   a b      secondary material, dark / light   (trim: banner cloth, copper, iron, ochre, gold)
//   c d      tertiary material, dark / light    (moss, steel, bronze, glass)
//   e f      emissive, dim / bright             (fire, lamps, furnace mouths, glass glow)
//   k        outline / deepest shadow
// Sprites with their own `palette` (UI, logo) are drawn with those fixed colours instead.
//
// Gameplay colour language is reserved and never used by the environment at full strength:
// player blue #5fb0ff, dash cyan #7fe8ff, enemy / hostile magenta #ff5fa0, pickup and reticle
// pale yellow #fff2a0, slag hazard orange #ff6a20. Emissives stay dimmer or away from those hues.
export const RAMP_KEYS = ['0', '1', '2', '3', '4', '5', '6', '7', 'a', 'b', 'c', 'd', 'e', 'f', 'k'];

const P = (ramp, a, b, c, d, e, f, k) => ({ ramp, a, b, c, d, e, f, k });

// Direction A ("Ember Gothic") base palettes. Directions B and C are derived in js/env/direction.js.
export const ZONE_PALETTES = {
  // Entrance: cold dawn ashlar, faded crimson banners of the Trial, torchlight.
  gate: P(['#0e0d16', '#18172a', '#23233a', '#31324d', '#444763', '#5c607d', '#7d8299', '#a8abbd'],
    '#4a2228', '#7a3438', '#34402f', '#566447', '#8a5a2a', '#e0a050', '#07060c'),
  // Engine: verdigris iron plate, copper pipes, steel, amber pressure lamps.
  bellows: P(['#0a0e13', '#121820', '#1a232d', '#25303c', '#33424f', '#465866', '#627684', '#8ea2ae'],
    '#5a3420', '#9a6034', '#3c4248', '#6a7480', '#7a4a1c', '#d08a38', '#050909'),
  // Foundry: soot-black fired brick, iron, bronze, furnace glow.
  forge: P(['#120808', '#1e0e0d', '#2c1512', '#3e1e17', '#55291c', '#703824', '#8f4c2e', '#b8704a'],
    '#2a2a30', '#4a4a54', '#5a3a1a', '#8a6a3a', '#a03a14', '#f08a30', '#080404'),
  // Reactor / waste: ash and clinker, dull sulphur ochre, smouldering vents.
  // Warm basalt clinker (not grey ash): the zone glows from below, a cooled crust over melt.
  // M4.1: desaturated toward cooled slag (charcoal-brown glassy crust); M4's ramp read as dirt.
  slag: P(['#0d0b0b', '#171414', '#221d1c', '#2f2826', '#3e3531', '#52463f', '#6b5c52', '#8c796b'],
    '#3a3020', '#6a5a34', '#2a2a2e', '#4a4a52', '#7a2a10', '#c8501c', '#070504'),
  // Core: carved violet stone, gilded inlay, stained glass, arcane light.
  spire: P(['#0c0814', '#150f22', '#201833', '#2c2246', '#3c305c', '#504276', '#6a5a92', '#9688b8'],
    '#6a5424', '#b09048', '#3a1838', '#6a2a5a', '#4a2a6a', '#9a70c8', '#060410'),
  // The Works: oxidised plate, cold bone, and patinated archive brass.
  intake: P(['#100d0d', '#1d1615', '#2e211d', '#463029', '#624134', '#855a40', '#ad8058', '#cdab80'],
    '#572b1d', '#a24e28', '#3c3833', '#756955', '#99491f', '#df9953', '#090606'),
  vertebrae: P(['#080e13', '#101920', '#19262e', '#283942', '#405259', '#617375', '#8c9992', '#c6c5aa'],
    '#534337', '#917052', '#505455', '#a3987a', '#88562d', '#d9ad71', '#05090c'),
  registry: P(['#090f0e', '#121b18', '#1d2923', '#2d3b30', '#445441', '#617356', '#909875', '#c4bd8e'],
    '#604127', '#a37c45', '#452b24', '#7d4731', '#91622e', '#d7b15d', '#050807'),
  // The Crucible Heart (boss arena): crimson stone, gold, molten light.
  heart: P(['#100608', '#1c0a0e', '#2a0f14', '#3a161a', '#4e1e20', '#682a26', '#8a3c30', '#b45a40'],
    '#6a5424', '#b09048', '#2a1838', '#4a2a5a', '#a03010', '#f07a28', '#080304'),
};

export const ZONE_IDS = Object.keys(ZONE_PALETTES);

// Ramp symbol -> colour for one zone palette.
export function rampColors(pal) {
  const out = { '.': null };
  pal.ramp.forEach((c, i) => { out[String(i)] = c; });
  for (const key of ['a', 'b', 'c', 'd', 'e', 'f', 'k']) out[key] = pal[key];
  return out;
}

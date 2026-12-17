// The tuning table of the extra Works foes (js/works/foes/<foe>.js, registered by extra.js). Kept in its own leaf module
// with no imports so the animation code (js/entities pose picks, foes/art actors, pose-clock.js)
// can read the same simulation durations without importing the simulation (ANIM-8) or creating an
// import cycle (R-ART-ACTORS-11)
// No per-kind respawn here: in the Works a killed foe stays dead for the whole run
// (run.js noteKills; only wk_carrier revives), so a respawn value would be a dead field
// promising regrowth that never happens (W5-2). damageEnemy makes these permanent itself.
export const EXTRA = {
  hanged: { w: 14, h: 16, hp: 3, band: 20, below: 150, shiver: 0.4, fall: 900, maxFall: 320, maxDrop: 112, low: 0.9, winch: 46 },
  flayer: { w: 10, h: 10, hp: 3, aggro: 185, leash: 130, speed: 34, near: 104, stare: 0.5, lunge: 0.42, lungeSpeed: 175, spent: 0.8, cool: 1.3 },
  crier: { w: 16, h: 26, hp: 5, range: 210, interval: 2.6, telegraph: 0.6, speed: 92, spread: 0.3, n: 3 },
  cantor: {
    w: 24, h: 40, hp: 5,
    range: 185,     // watch -> chant: the player this close (mouth to centre) and in line of sight...
    notice: 0.5,    // ...for this long
    chant: 0.8, release: 0.25, rest: 1.35, // telegraph, orbs just fired, harmless pause
    above: 70,      // the orbs start this far above the player's centre
    ahead: 45, aheadSpeed: 35, // second column: this far ahead of a player moving faster than this
    speed: 155, tail: 16, headroom: 14, clear: 8, // orb speed (px/s), px an orb flies below the marked feet, free px above the start, min gap to the body
  },
  veil: {
    w: 22, h: 32, hp: 5,
    sight: 205,    // watch -> stalk: the player this close (centre to centre) and in line of sight
    lose: 265,     // stalk -> watch: the player farther than this, or out of sight for `lostFor`
    lostFor: 1.2,
    leash: 190,    // the Saint never strays farther than this from its home (px, centre to centre)
    speed: 58, back: 92, rush: 56, flank: 58, ups: [60, 44, 28], // stalk speed, backstep speed, "rushed" radius, side offset, hover heights above the player's centre
    stalkMin: 0.8, atkMin: 44, atkMax: 150, cornered: 0.45,
    mark: 0.65, dive: 230, over: 26, diveMax: 170, lead: 0.9, leadX: 80, leadUp: 24, leadDown: 32,
    spent: 0.9, cool: 1.4, cancelCool: 0.8,
  },
  hound: {
    w: 30, h: 22, hp: 4,
    sight: 560,    // watch -> stalk: any player in line of sight this far (a whole screen: it never stands frozen at a post while you are visible and reachable)
    lose: 640,     // stalk -> watch: the player farther than this, or out of sight for `lostFor`
    lostFor: 2.0,  // keeps prowling a beat after sight breaks around a corner instead of snapping home
    leash: 150,    // it never strays farther than this from its home (px, centre x) until a nav route engages it
    prowl: 48,     // pace speed while the player is visible but unreachable (never a frozen statue at a ledge)
    band: 36,      // "level with me": |player centre y - own centre y| at most this
    speed: 56, back: 74,  // stalk speed, backstep speed
    atkMin: 60, atkMax: 104, // it crouches only with the player this far away (centre to centre, x); closer: it backs off
    stalkMin: 0.45, landed: 0.12, cornered: 0.4, // min time in stalk before a crouch, player grounded this long, hugged point-blank this long: crouches anyway
    feint: 0.55, feintCool: 3.5, // every other stalk (deterministic cycle): a mid-range feint retreat before it commits, so the duel varies
    bark: 1.7,     // s between snarls (particles + a short charge chirp) while pacing an edge at a visible, unreachable player
    crouch: 0.55, rush: 90, rushSpeed: 235, safe: 70, // telegraph, rush length (px), speed (px/s), free floor needed ahead to start
    recover: 0.85, cool: 0.6, cancelCool: 0.8,
    navUp: 3, navGap: 4, navDrop: 6, territory: 380, // platform-nav profile (tiles / px from home): leap steps, gaps, drops after you
  },
  mimic: {
    w: 32, h: 32, hp: 4,
    sight: 118,    // sealed -> rattle: the player this close (centre to centre) and in line of sight...
    notice: 0.25,  // ...for this long
    provoke: 190,  // ...or a hit on the sealed / rattling shell from a player this close (and in sight)
    rattle: 0.75, burst: 0.25, open: 1.6, // shielded warning, orb fired on entry (vulnerable), vulnerable
    high: 20,      // the player airborne with their feet this far above the floor: the orb flies high
    highY: 36, lowY: 7, // muzzle height above the floor, high / low
    speed: 145, life: 3, muzzle: 3, // orb speed (px/s), seconds it lives, free px probed beyond the body's edge before it may fire
  },
  censer: {
    w: 26, h: 38, hp: 5,
    sight: 220, lose: 285, lostFor: 1.6, leash: 145, band: 56,
    gapMax: 175, prowl: 38, // it also swings at a player seen across a gap it cannot cross (never frozen at the ledge)
    speed: 44, back: 56,
    atkMin: 42, atkMax: 112, stalkMin: 0.5, cornered: 0.45,
    windup: 0.65, swing: 0.30, recover: 1.0, cool: 0.7, cancelCool: 0.8,
    lowY: 14, highY: 30, speedLow: 150, speedHighX: 125, speedHighY: -55, life: 2.4, muzzle: 6,
  },
  spindle: {
    w: 24, h: 32, hp: 5,
    sight: 215, lose: 280, lostFor: 1.3, leash: 200,
    speed: 118, back: 168, rush: 74, flank: 96, up: 56,
    weaveMin: 0.42, atkMin: 52, atkMax: 185, cornered: 0.35,
    aim: 0.56, volley: 0.26, spent: 0.62, cool: 0.55, cancelCool: 0.50,
    orbSpeed: 265, crownScale: 1.22, life: 2.4, recoil: 54, lead: 0.20,
  },
  reaver: {
    w: 26, h: 38, hp: 6,
    sight: 240, lose: 305, lostFor: 1.6, leash: 165, band: 72,
    gapMax: 190, prowl: 78, // gap pressure: poise/cleave at a player seen across a pit it cannot cross
    speed: 96, back: 138,
    atkMin: 56, atkMax: 135, stalkMin: 0.36, cornered: 0.32,
    poise: 0.55, cleave: 0.26, recover: 0.68, cool: 0.52, cancelCool: 0.50,
    navUp: 2, navGap: 2, navDrop: 3, territory: 220, // a heavy duelist's nav profile: small steps/gaps only, never a long leap
    lungeSpeed: 250, speedLow: 255, speedHigh: 235, highAng: 0.30, life: 2.2, muzzle: 6,
  },
  moth: {
    w: 26, h: 26, hp: 5,
    sight: 220, lose: 290, lostFor: 1.3, leash: 195,
    speed: 112, back: 162, rush: 72, flank: 92, up: 54,
    flutterMin: 0.44, atkMin: 50, atkMax: 185, cornered: 0.35,
    seal: 0.60, burst: 0.46, spent: 0.65, cool: 0.58, cancelCool: 0.50,
    globSpeed: 215, grav: 210, life: 2.6, recoil: 26, lead: 0.22,
  },
  kiln: {
    w: 28, h: 34, hp: 6,
    sight: 240, lose: 310, lostFor: 1.6, leash: 150, band: 80,
    gapMax: 195, prowl: 74, // gap pressure: stoker/erupt at a player seen across a pit it cannot cross
    speed: 92, back: 122,
    atkMin: 58, atkMax: 165, scuttleMin: 0.42, cornered: 0.35,
    stoker: 0.58, erupt: 0.38, vent: 0.72, cool: 0.55, cancelCool: 0.50,
    grav: 320, life: 2.8,
  },
  lantern: {
    w: 26, h: 34, hp: 5,
    sight: 225, lose: 290, lostFor: 1.3, leash: 190,
    speed: 106, back: 156, rush: 70, flank: 84, up: 32,
    driftMin: 0.45, atkMin: 48, atkMax: 190, cornered: 0.35,
    toll: 0.58, flare: 0.36, dim: 0.68, cool: 0.58, cancelCool: 0.50,
    boltSpeed: 225, life: 2.6,
  },
};

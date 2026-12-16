// MV-04 actor art: each module here registers its hooks into ../actors.js (FOES, BOSSES, PROPS,
// FRAMES, HERO) and bakes its sprites in an onInit('module-key', callback) that its sheet carries
// as `init: 'module-key'` (explicit keys, never derived from paths or stacks). Import every actor
// module below.
import './salvager.js';
import './carrier.js';
import './piston.js';
import './revenant.js';
import './tracker.js';
import './choir.js';
import './registrar.js';
import './npcs.js';
import './props.js';
import './hero.js';
// The Claude cast kept as extras (the user's choice, MV-04): three new foes and the Clerk mini boss.
import './claude/hanged.js';
import './claude/flayer.js';
import './claude/crier.js';
import './claude/clerk.js';
import './veil.js';
import './hound.js';
import './cantor.js';
import './mimic.js';
import './censer.js';
import './spindle.js';
import './reaver.js';
import './moth.js';
import './kiln.js';
import './lantern.js';
// Art without a fight yet (the bestiary shows it): registered here so the art tools see its sheet.
import './pallbearer.js';
import './oculist.js';
import './crucible.js';
// The mini-boss cast (one optional arena per district).
import './weighmaster.js';
import './matron.js';
import './abbess.js';
import './scrivener.js';
// Room machinery (traps with rules of their own, js/works/world/traps.js).
import './traps.js';

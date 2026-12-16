// The Unending Works: three extra foes (MV-04, after the user chose the Astra cast as the default
// and kept the Claude cast's Carrier, Tracker and Conduit voice as new enemies). Each has its own
// small behaviour, built from the same parts as the proven chapter kinds (moveBody, fireHostile,
// the shared hit / pogo / hook / deflection rules), so every weapon works on it without special
// cases. Every attack is telegraphed.
//   hanged (h)  THE HANGED    sewn into a sack on a chain under the ceiling. Stand under it —
//                             down to the floor it hangs over, however far below — and it
//                             floor (or its chain's length), hangs there, and is winched back up.
//                             Contact hurts; 3 HP; stays dead once killed (the Works rule). A pogo target when low.
//   flayer (f)  THE FLAYER    a flying head on an opened ribcage. Drifts after you like a tracker,
//                             then holds still and stares (0.5 s), lunges in a straight line, and
//                             sags spent for 0.8 s: harmless and open while spent. 3 HP; stays dead once killed.
//   crier  (w)  THE CRIER     a face and many hands in a length of glass pipe. With a line of sight
//                             inside its range its mouth works faster (0.6 s), then it shouts a
//                             fan of three slow, deflectable shots. 4 HP; does not regrow.
//   cantor (b)  THE CANTOR    a tall ground-anchored mage (24x40, 5 HP). Sees you for 0.5 s inside its
//                             range, chants (0.8 s: marks 1-2 columns above you), then rains one
//                             deflectable orb straight down each marked column. Never hurts on touch.
//   veil   (z)  THE VEIL SAINT  a tall veiled figure hanging in the air (22x32, 5 HP). Watches near
//                             its home, stalks you from above on the open side, marks a fixed spot
//                             for 0.65 s, dives through it, and hangs spent (harmless) for 0.9 s.
//                             Contact hurts only while it dives. See the block below.
//   hound  (d)  THE BELL HOUND  a ground predator (30x22, 4 HP): watches, stalks, crouches (0.55 s
//                             telegraph), rushes a short way, recovers (harmless). See its block.
//   mimic  (y)  THE OSSUARY MIMIC  a disguised shrine (32x32, 4 HP). Sealed (blocks every hit), it
//                             wakes, rattles (0.75 s, shielded), bursts one orb, opens. See its block.
//   censer (x)  THE CENSER WARDEN  a reliquary knight (26x38, 5 HP). Paces at mid-range, winds up
//                             (0.65 s, locked facing), swings its flaming censer and looses two
//                             deflectable ember orbs (low + high), then recovers (1.0 s).
//   spindle (s) THE SPINDLE WEAVER an aerial arachnid-reliquary (24x32, 5 HP). Skirmishes at a
//                             diagonal perch, skitters back when rushed, aims a locked 3-needle silk
//                             fan (0.70 s), looses 3 deflectable needles, then hangs spent (0.95 s).
// Deterministic: no randomness (positions, timers and directions only).

// Each foe now lives in its own module (the actors layout); imported in registration order.
import './hanged.js';
import './flayer.js';
import './crier.js';
import './cantor.js';
import './veil.js';
import './hound.js';
import './mimic.js';
import './censer.js';
import './spindle.js';
import './reaver.js';
import './moth.js';
import './kiln.js';
import './lantern.js';

import { EXTRA } from './extra-tuning.js';
export { EXTRA };

// Contact: the Cantor, Ossuary Mimic, Spindle Weaver, Ink Nautilus and Spine Lantern never; the Hanged and the Crier always (alive); the Flayer except while spent; the Veil Saint only mid-dive; the Bell Hound only mid-rush; the Censer Warden only mid-swing; the Ink Reaver only mid-cleave; the Kiln Beetle only mid-erupt.
export function extraHurts(e) {
  if (e.kind === 'wk_cantor' || e.kind === 'wk_mimic' || e.kind === 'wk_spindle' || e.kind === 'wk_moth' || e.kind === 'wk_lantern') return false;
  if (e.kind === 'wk_flayer') return e.state !== 'spent';
  if (e.kind === 'wk_veil') return e.state === 'dive' && !e.grabbed && !(e.stunT > 0);
  if (e.kind === 'wk_hound') return e.state === 'rush' && !e.grabbed && !(e.stunT > 0);
  if (e.kind === 'wk_censer') return e.state === 'swing' && !e.grabbed && !(e.stunT > 0);
  if (e.kind === 'wk_reaver') return e.state === 'cleave' && !e.grabbed && !(e.stunT > 0);
  if (e.kind === 'wk_kiln') return e.state === 'erupt' && !e.grabbed && !(e.stunT > 0);
  return e.kind === 'wk_hanged' || e.kind === 'wk_crier';
}

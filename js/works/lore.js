// The Unending Works: words. Dialogue, reactions, lore plates and the two scenes live here as data,
// apart from progression (nothing in this file opens a door or grants an item).
//
// The factory classifies people as production material. A gate reads the protagonist as
// equipment; a survivor recognises their voice; the final machine asks which body they want back.

// NPC lines: `talk` cycles (first line on the first meeting, then the rest in turn). `react` is a
// one-time remark the first time the player speaks to them after the named flag is set (in order;
// only the first unseen reaction plays).
export const NPCS = {
  keeper: {
    name: 'The Keeper', sprite: 'wk_keeper',
    talk: [
      ['You came out of a cradle. Cradles are for parts.', 'Sit by the lamp when you are hurt. It remembers where you stopped.'],
      ['The lift east of here wants a key from the top of the Works. It always has.', 'Up through the Technician\'s Post is the Hook Cradle. Past its pit is the top.'],
      ['I keep the lamp. Nobody told me to stop.'],
    ],
    react: [
      { flag: 'gun:pistol', lines: ['A sidearm. The Works issued those to inspectors.', 'Inspectors were people, once. Then they were listed.'] },
      { flag: 'boss:counterweight', lines: ['The pit went quiet. I felt it in the floor.', 'Something that heavy was never meant to stop.', 'The one that counts us sits at the top: the Registrar. The way up is the Hook Cradle, over its pit.'] },
    ],
  },
  attendant: {
    name: 'Lift Attendant', sprite: 'wk_attendant',
    talk: [
      ['Up or down? I only ask. The spine decides.', 'The bones of this lift carry everything. Even you.'],
      ['The pit to the west keeps a counterweight. It keeps itself, now.'],
      ['Gear Teeth is above. Mind your feet. The teeth do not.'],
    ],
    react: [
      { flag: 'shutter:B1', lines: ['You opened the overlook shutter. I heard it from here.', 'Shortcuts are how the Works forgives you.'] },
    ],
  },
  technician: {
    name: 'Technician', sprite: 'wk_technician',
    talk: [
      ['Wait. Say something again.', '...I know that voice. You used to call the shift changes.', 'They wrote you down as a tool. I wrote you down as late.'],
      ['The rail above runs to the Ledger Stacks. Hook onto it. You remember how.'],
      ['If the Registrar asks you a question, take your time. It has plenty.'],
    ],
    react: [
      { flag: 'hook', lines: ['You found the hook. Good.', 'It was yours before it was theirs.', 'Swing it over the Cradle\'s pit. The Ledger Stacks are past it, and the Registrar past those.'] },
      { flag: 'shutter:C2', lines: ['The shutter is open. I can see the archive light from here.'] },
    ],
  },
  conduit: {
    name: 'Voice in the Conduit', sprite: 'wk_conduit',
    talk: [
      ['...still classified... still classified...', 'Are you material, or are you here?'],
      ['They poured us into the pipes when the lists ran long. It is warm. It is not kind.'],
      ['Go up. Tell it no.'],
    ],
    react: [
      { flag: 'module:haste', lines: ['You took the governor. It hummed for me, once.'] },
    ],
  },
};

// Lore plates ('i' in a map).
export const LORE = {
  gate: 'GATE 3 READS YOU.  UNIT 0417 — CLASS: EQUIPMENT (CUTTING).  CONDITION: SERVICEABLE.  ROUTE TO: SORTING.',
  intake: 'INTAKE NOTICE. All arrivals are material until assessed. Material does not require names.',
  sorting: 'SORTING. Bodies with voices to Line Two. Bodies without, to Line One. Voices are removable.',
  spine: 'The Vertebral Lift carries ore, tools and workers. These categories are interchangeable.',
  registry: 'REGISTRY. Each entry is final. Appeals may be submitted to the Registrar in person.',
  clerk: 'CLERK\'S OFFICE. Entries are copied here before they are final. The Clerk does not hear appeals. It only copies.',
};

// The two scenes. Each is short and skippable (any confirm / jump / interact).
export const SCENES = {
  awakening: [
    { text: 'A cradle opens. Cold light. A stamp on the inside of the lid.', mark: 'UNIT 0417 — FIT FOR SERVICE' },
    { text: 'Somewhere far above, a machine is still counting.' },
  ],
  registrar: [
    { text: 'The Registrar opens like a ledger. Two figures are written on its pages.' },
    { text: 'One is the body that woke in the cradle. One is the body that called the shift changes.' },
    { text: '"WHICH BODY SHALL BE RETURNED?"', choice: ['The one that woke', 'The one they wrote down'] },
    { text: 'The page turns. The Works does not stop. But it no longer counts you.' },
  ],
};

// Discovery banners (shown when a flag is first set).
export const BANNERS = {
  'shutter:B1': ['SHUTTER RAISED', 'The overlook route to the Freight Lift is open'],
  'shutter:C2': ['SHUTTER RAISED', "A way back to the Technician's Post"],
  'ladder:A2': ['CHAIN LADDER LOWERED', 'A short way down to the Sorting Floor'],
  'ladder:C1': ['RAIL LADDER DROPPED', 'The Rail Window now reaches the Hanging Rail'],
  'lift:C7': ['FREIGHT LIFT RELEASED', 'The lift between the Freight Lift and the Archive Gate now runs'],
};

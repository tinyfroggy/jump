// MV-04 palettes (see BIBLE.md §5 and §10). Ramps run from shadow to light. The last tissue value
// is for small ridges only. Accents are shared by the whole world and carry meaning:
//   gold, milk: footing and interactables   fire: active danger   ice: the player's side
import { ink, gold, milk, fire, ice } from '../../core/palette.js';
export { ink, gold, milk, fire, ice };

// The Intake · The Discard: cold iron, green-grey distance, cold daylight through a missing wall.
export const intake = {
  metal: ['#242a40', '#343e54', '#536479', '#849096'],
  far: ['#44566d', '#627b89', '#91a8a7', '#c9c4aa'],
  tissue: ['#34283e', '#67384a', '#a85d5a', '#da916d', '#efbc8b'],
  core: '#1c2035', // the nearly black core of near masonry
  lip: '#ecead2',  // the continuous bright top of walkable sheet
  fold: ['#a2abab', '#66768a', '#3e4860'],
  sky: ['#232a3d', '#2f3a50', '#44566d', '#627b89', '#91a8a7', '#c9c4aa', '#dcd6b8'],
  haze: '#7d9496',
};

// The Vertebrae · The Bellows: cast iron, heat from below, compulsory rhythm.
export const vertebrae = {
  metal: ['#2d253b', '#473043', '#754353', '#ae6b57'],
  far: ['#533247', '#844451', '#ba6150', '#ed9d64'],
  tissue: ['#321c33', '#6a253f', '#ac4145', '#e77c4e', '#f6b46c'],
  core: '#1d1626',
  lip: '#ffdcaa',
  fold: ['#d08a5c', '#8a4a4e', '#4a2c40'],
  sky: ['#1b1322', '#26182b', '#3a2135', '#533247', '#844451', '#ba6150', '#ed9d64'],
  haze: '#6e3a4a',
};

// The Registry · The Living Assembly: binding, transmitted light through membranes.
export const registry = {
  metal: ['#212839', '#303e4a', '#45615e', '#7a9282'],
  far: ['#36515b', '#52776f', '#83a58a', '#c7c792'],
  tissue: ['#302038', '#642842', '#a0475b', '#db8072', '#efb792'],
  core: '#191d2b',
  lip: '#e9e9bf',
  fold: ['#a6b694', '#5f7f71', '#34484c'],
  sky: ['#151a24', '#1c2430', '#263441', '#36515b', '#52776f', '#83a58a', '#c7c792'],
  haze: '#4f6c66',
};

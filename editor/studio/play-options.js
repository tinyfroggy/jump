// JUMP Studio: the one Play concept (BEG-16). Three surfaces used to say "Play" and mean
// three different things (the beside-editors dock, the Room editor's in-page play-test, the
// Home links), each with its own gear wording. Now they
// share one vocabulary: where (beside the editors / in a new tab), which room, and start with
// (Everything / Sword only). Pure, so the labels and URLs are tested without a browser.

export const PLAY_CHOICES = [
  { id: 'everything', label: 'Everything' },
  { id: 'sword', label: 'Sword only' },
];

export const PLAY_WHERE = [
  { id: 'beside', label: 'Beside the editors' },
  { id: 'tab', label: 'In a new tab' },
];

export const playChoiceLabel = id => (PLAY_CHOICES.find(c => c.id === id) || PLAY_CHOICES[0]).label;

// The game's grant values (js/main.js): grant=none starts with the sword only (no guns, no
// Hook); no grant param starts with every gun and the Hook.
export const playGrant = choice => (choice === 'sword' ? 'none' : null);

// The play-test URL for a new tab, in the same words everywhere.
export function playTabUrl(room, choice) {
  const q = new URLSearchParams();
  q.set('playtest', room || 'A1');
  const grant = playGrant(choice);
  if (grant) q.set('grant', grant);
  return `../?${q}`;
}

// Match the advice the player can read, never the (secret) generated army.
// The same wave can have different advice after scouting or in another army.
// These are existing ElevenLabs takes. The catapult call joins Brannoc's
// 1dnlz76 (first greeting), 12ir7x6 (first sentence) and 1oyq4a8.
const warnings = [
  ['A catapult ', 'survival/catapult', 'Your Highness. They have brought a catapult. Spread out. One stone can bring down half a wall.'],
  ['Ladder carriers ', 'edrun/brannoc-164q919', "Ladders! Push them off before they're over!"],
  ['Shields cover a ram ', 'edrun/brannoc-zlr015', 'Ram at the gate! Rocks, now!'],
  ['Sappers ', 'edrun/brannoc-1pwuu61', 'Sappers. They want the posts under your feet.'],
  ['Heavy stones ', 'edrun/brannoc-1oyq4a8', 'Spread out. One stone can bring down half a wall.'],
  ['The first trebuchet ', 'edrun/brannoc-d29own', "Trebuchet. Heads down, and don't bunch up."],
  ['Bats go ', 'edrun/hedda-yhlgrg', 'Bats! Spread out, they go for a crowd!'],
  ['A siege tower ', 'edrun/brannoc-14jxpju', "That tower's as tall as our wall. Burn it!"],
  ['A Dornak ', 'edrun/brannoc-trad9h', 'Dornak! Bolts, and stay out of its way!'],
  ['Trolls sweep ', 'edrun/brannoc-xijdd2', 'Troll! Bring it down at the knees!'],
  ['Zombie bears ', 'edrun/brannoc-dh1aj4', 'That was a bear once.'],
  ['A golem, a siege giant and a wyvern ', 'edrun/brannoc-33ne4a', "There's the wyvern. Call the birds!"],
] as const;

export function waveVoice(warning: string) {
  const call = warnings.find(([prefix]) => warning.startsWith(prefix));
  return call && { file: call[1], words: call[2] };
}

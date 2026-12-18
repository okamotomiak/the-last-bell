// Local x goes along the wall, positive z faces out. Layouts contain only
// ordinary blueprint pieces, so a breach never needs a special tower rule.
import { SPEC, type Kind } from './model.ts';

export type Part = [kind: Kind, x: number, z: number, yaw?: number, roll?: number];
/** Posts in groups of up to four under one beam, braces leaning on each group's end posts from behind, a deck on each beam if asked. Feet first. */
export function timber(posts: number, braces = true, deck = false): { parts: Part[]; feet: number } {
  const groups = Math.ceil(posts / 4), up: Part[] = [], lean: Part[] = [], top: Part[] = [];
  for (let g = 0, left = posts; g < groups; g++) {
    const k = Math.ceil(left / (groups - g)), cx = (g - (groups - 1) / 2) * 2.52; left -= k;
    for (let i = 0; i < k; i++) up.push(['post', cx + (k > 1 ? -1.05 + (2.1 * i) / (k - 1) : 0), 0]);
    if (braces) for (const x of k > 1 ? [cx - 1.05, cx + 1.05] : [cx]) lean.push(['brace', x, -1.23, 270, 45]);
    top.push(['beam', cx, 0]); if (deck) top.push(['plank', cx, 0]);
  }
  return { parts: [...up, ...lean, ...top], feet: up.length + lean.length };
}
const wall = timber(4);
const stoneCrenels: Part[] = [['stone', -0.91, 0], ['stone', 0, 0], ['stone', 0.91, 0]];
const woodCrenels: Part[] = [['plank', 0, 0]];
const watchtower: Part[] = [];
// Turn each course across the seam in the previous one.
for (let row = 0; row < 4; row++) for (const side of [-1, 1]) {
  const offset = side * 0.355;
  watchtower.push(row % 2 ? ['block', offset, 0, 90] : ['block', 0, offset]);
}
for (const side of [-1, 1]) {
  woodCrenels.push(['merlon', side * 0.85, 0.23]);
  for (let layer = 0; layer < 2; layer++) stoneCrenels.push(['stone', side * 0.91, 0]);
  for (const z of [-0.51, 0, 0.51]) watchtower.push(['stone', side * 0.455, z]);
  for (let layer = 0; layer < 2; layer++) watchtower.push(['stone', side * 0.645, 0.29, 90]);
}
export const BUILDS = {
  woodCrenels: { name: 'Wood crenels', line: 'Wooden crenellations. A deck with two timber shields and a firing gap. Turn the shields toward the attack.', parts: woodCrenels, base: 'plank', feet: 1 },
  stoneCrenels: { name: 'Stone crenels', line: 'Stone crenellations. A low wall with raised ends for cover. Set it on level ground or a wall walk.', parts: stoneCrenels, base: 'stone', feet: 3 },
  timberWall: { name: 'Timber wall', line: 'Posts with a beam across the top and braces leaning on them from behind, tied as they go up. Set the number of posts before you place it.', parts: wall.parts, base: 'post', feet: wall.feet },
  watchtower: { name: 'Tower', line: 'Four courses of great stones with a fighting platform. Place an archer behind the gap.', parts: watchtower, base: 'block', feet: 2 },
} as const;
export type Build = keyof typeof BUILDS;
export const isBuild = (id: string): id is Build => Object.hasOwn(BUILDS, id);
export const buildCost = (id: Build) => BUILDS[id].parts.reduce((sum, [kind]) => sum + SPEC[kind].cost, 0);

// Local x goes along the wall, positive z faces out. Layouts contain only
// ordinary blueprint pieces, so a breach never needs a special tower rule.
import { pieceCost, type Kind, type V3 } from './model.ts';

export type Part = [kind: Kind, x: number, z: number, yaw?: number, roll?: number, cut?: V3];
/** A part as a piece's size and kind, for prices and weights. */
export const partStock = ([kind, , , , , cut]: Part) => ({ kind, ...(cut && { cut }) });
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
// Two thin stones stood on end, an archer's gap between them. Half a stone each: they only have to stop arrows.
const SLAB: V3 = [0.5, 0.9, 0.25];
const stoneCrenels: Part[] = [['stone', -0.55, 0, 0, 0, SLAB], ['stone', 0.55, 0, 0, 0, SLAB]];
const woodCrenels: Part[] = [['plank', 0, 0]];
// A hollow square about 1.9 m across with a doorway in front. Courses turn the
// corners in turn and half stones square off the jambs. The lintel, the back of
// every other course and the floor are single long stones, since each joint costs mortar.
const LONG: V3 = [1.86, 0.5, 0.5], watchtower: Part[] = [];
for (let row = 0; row < 4; row++) {
  const turned = row % 2;
  watchtower.push(turned ? ['stone', 0, -0.7, 0, 0, LONG] : ['stone', 0, -0.7]);
  for (const s of [-1, 1]) {
    if (!turned) watchtower.push(['stone', -0.7, 0.46 * s, 90], ['stone', 0.7, 0.46 * s, 90]);
    else watchtower.push(['stone', 0.7 * s, 0, 90]);
    if (row === 1) watchtower.push(['stone', 0.68 * s, 0.7, 0, 0, [0.46, 0.5, 0.5]]);
  }
  if (row === 3) watchtower.push(['stone', 0, 0.7, 0, 0, LONG]);
}
watchtower.push(['stone', 0, 0, 0, 0, [1.86, 0.2, 1.86]]);
for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) watchtower.push(['stone', x, z, 0, 0, [0.46, 0.8, 0.46]]);
for (const side of [-1, 1]) {
  woodCrenels.push(['merlon', side * 0.85, 0.23]);
}
export const BUILDS = {
  woodCrenels: { name: 'Wood crenels', line: 'Wooden crenellations. A deck with two timber shields and a firing gap. Turn the shields toward the attack.', parts: woodCrenels, base: 'plank', feet: 1 },
  stoneCrenels: { name: 'Stone crenels', line: 'Two thin stones stood on end with a gap to shoot through. Set them on a wall top or level ground.', parts: stoneCrenels, base: 'stone', feet: 2 },
  timberWall: { name: 'Timber wall', line: 'Posts with a beam across the top and braces leaning on them from behind, tied as they go up. Set the number of posts before you place it.', parts: wall.parts, base: 'post', feet: wall.feet },
  watchtower: { name: 'Tower', line: 'Stone courses in a hollow square with a doorway, a floor on top and a raised stone at each corner. Place an archer on top.', parts: watchtower, base: 'stone', feet: 5 },
} as const;
export type Build = keyof typeof BUILDS;
export const isBuild = (id: string): id is Build => Object.hasOwn(BUILDS, id);
export const buildCost = (id: Build) => BUILDS[id].parts.reduce((sum, part) => sum + pieceCost(partStock(part)), 0);

// Local x goes along the wall, positive z faces out. Layouts contain only
// ordinary blueprint pieces, so a breach never needs a special tower rule.
import { rows, storey, STOREY } from './storeys.ts';
import { ROOF, pieceCost, roofing, sizeOf, type Kind, type Piece, type V3 } from './model.ts';

export type Part = [kind: Kind, x: number, z: number, yaw?: number, roll?: number, cut?: V3, roof?: Pick<Piece, 'span' | 'slate' | 'pegged' | 'rise'>];
/** A part as a piece's size and kind, for prices and weights. */
export const partStock = ([kind, , , , , cut, roof]: Part) => ({ kind, ...(cut && { cut }), ...roof });
/** Metres between two posts of a timber wall, and from the row in front to the one that carries the back of a walkway. */
export const PALE = 0.7, WALK = 1.2;
const r4 = (n: number) => +n.toFixed(4);
/** A row of posts under beams that meet on top of a post, braces leaning on it from behind. Feet first.
 *  A walkway gets a second row of posts behind, a beam on each row and boards lying from one to the other: on a single beam whoever stood near its edge tipped it over.
 *  The braces then lean between the posts of the back row, under the floor. Shields stand side by side along the front edge of the walkway, low enough to shoot over. */
export function timber(posts: number, braces = true, deck = false, pitch = PALE, shields = false): { parts: Part[]; feet: number } {
  const wide = (posts - 1) * pitch, x = (i: number) => r4(i * pitch - wide / 2) + 0, bays = Math.max(1, Math.ceil((posts - 1) / 3)), ends = Array.from({ length: bays + 1 }, (_, i) => Math.round((i * (posts - 1)) / bays));
  const up: Part[] = Array.from({ length: posts }, (_, i) => ['post', x(i), 0]), top: Part[] = [], lean: Part[] = [], rows = deck ? [0, -WALK] : [0];
  if (deck) for (const i of ends) up.push(['post', x(i), -WALK]);
  // with two posts there is none between the ends, so the brace goes halfway
  if (braces) for (const i of !deck ? ends : posts < 3 ? [0.5] : new Set(ends.map((e, n) => (n < bays ? e + 1 : e - 1)))) lean.push(['brace', x(i), -1.23, 270, 45]);
  for (const z of rows) for (let b = 0; b < bays; b++) {
    const lo = x(ends[b]) - (b ? -0.01 : 0.2), hi = x(ends[b + 1]) + (b < bays - 1 ? -0.01 : 0.2), long = r4(hi - lo); top.push(['beam', r4((lo + hi) / 2) + 0, z, 0, 0, long === 2.5 ? undefined : [long, 0.3, 0.3]]);
  }
  if (deck) { const long = wide + 0.4, n = Math.max(1, Math.round(long / 0.84)); for (let i = 0; i < n; i++) top.push(['plank', r4(((i + 0.5) * long) / n - long / 2) + 0, -WALK / 2, 90, 0, [WALK + 0.4, 0.14, r4(long / n - 0.02)]]); }
  if (deck && shields) for (const [kind, x, , ...of] of crenels(wide + 0.4)) top.push([kind, x, 0.03, ...of]);
  return { parts: [...up, ...lean, ...top], feet: up.length + lean.length };
}
const wall = timber(4);
/** How thick a row of crenels is, and how high it stands: over a crouching archer, and low enough to shoot over. */
export const CRENEL = { wood: 0.34, stone: 0.25, high: 1.12 } as const;
/** A row of crenels without gaps, as long as asked for: timber shields, or thin stones stood on end. Archers shoot over the top. */
export function crenels(long: number, stone = false): Part[] {
  const n = Math.max(1, Math.round(long / 0.78)), cut: V3 = [r4(long / n - (stone ? 0.01 : 0.02)), CRENEL.high, stone ? CRENEL.stone : CRENEL.wood];
  return Array.from({ length: n }, (_, i) => [stone ? 'stone' : 'merlon', r4(((i + 0.5) * long) / n - long / 2) + 0, 0, 0, 0, cut]);
}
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
/** A piece of timberwork, its middle in metres from the middle of the whole at the height it stands on. */
export type Timberwork = Pick<Piece, 'kind' | 'x' | 'y' | 'z' | 'cut' | 'span' | 'slate' | 'pegged' | 'rise'> & { yaw?: number };
/** How thick the posts under a roof are, how high the boards along the front of a hoarding, and the thickness of its floor. */
export const PROP = 0.22, GUARD = 1, FLOOR = 0.14, LEG = 0.3;
/** Four posts just inside the corners of a roof and the roof on them. `drop` is how much lower each one stands than the highest, in the order of `corners`. */
export const corners = (wide: number, deep: number, d = PROP): [number, number][] => [-1, 1].flatMap(x => [-1, 1].map(z => [x * (wide / 2 - d / 2 - 0.03), z * (deep / 2 - d / 2 - 0.03)] as [number, number]));
export function canopy(wide: number, deep: number, slate?: boolean, drop: number[] = [0, 0, 0, 0]): Timberwork[] {
  const roof = roofing(wide, deep, slate), h = ROOF.clear;
  return [...corners(wide, deep).map(([x, z], i): Timberwork => ({ kind: 'post', x, y: (h - drop[i]) / 2, z, cut: [PROP, +(h + drop[i]).toFixed(3), PROP] })), { kind: 'roof', x: 0, y: h + sizeOf({ kind: 'roof', ...roof })[1] / 2, z: 0, ...roof }];
}
/** A hoarding: a floor of planks across the top of a wall, boards along the front to stand behind, and a roof on posts. `legs` are the lengths of the
 *  posts that hold up the back, on the left and on the right, 0 where the wall itself does. The gap above the boards is for bows and for rocks. */
export function gallery(wide: number, deep: number, slate?: boolean, legs: [number, number] = [2, 2], /** how far in from its ends they stand */ inset = wide > 1 ? 0.3 : 0.2): Timberwork[] {
  const out: Timberwork[] = [], roof = roofing(wide, deep, slate), front = deep / 2, boards = Math.ceil(wide / 2), top = FLOOR + ROOF.clear;
  legs.forEach((h, i) => { if (h) out.push({ kind: 'post', x: (i ? 1 : -1) * (wide / 2 - inset), y: -h / 2, z: -front + LEG / 2 + 0.02, cut: [LEG, h, LEG] }); });
  for (let i = 0; i < wide; i++) out.push({ kind: 'plank', x: i - (wide - 1) / 2, y: FLOOR / 2, z: 0, yaw: 90, cut: [deep, FLOOR, 0.98], pegged: true });
  for (let i = 0; i < boards; i++) out.push({ kind: 'merlon', x: (i + 0.5 - boards / 2) * (wide / boards), y: FLOOR + GUARD / 2, z: front - 0.07, cut: [+(wide / boards - 0.04).toFixed(3), GUARD, 0.12] });
  for (const x of [-1, 1]) for (const z of [front - 0.15 - PROP / 2, -front + PROP / 2 + 0.03]) out.push({ kind: 'post', x: x * (wide / 2 - PROP / 2 - 0.03), y: FLOOR + ROOF.clear / 2, z, cut: [PROP, ROOF.clear, PROP] });
  out.push({ kind: 'roof', x: 0, y: top + sizeOf({ kind: 'roof', ...roof })[1] / 2, z: 0, ...roof });
  return out;
}
const hoarding = gallery(2, 2).map(({ kind, x, z, yaw, cut, span, slate }): Part => [kind, x, z, yaw, 0, cut, { ...(span && { span }), ...(slate && { slate }) }]);
const LONE = rows(-1.51, 1.51), platform = storey({ xs: LONE, zs: LONE, drop: () => 0, clear: () => true, joined: () => false, beyond: () => null, reach: () => 1 }, STOREY).parts.map(({ kind, x, z, yaw, cut, rise }): Part => [kind, x, z, yaw, 0, cut, rise ? { rise } : undefined]);
export const BUILDS = {
  platform: { name: 'Platform', line: 'A floor on posts or stone pillars, as large as you drag it, with battlements and stairs. Drag another one on top for the next level of your castle.', parts: platform, base: 'post', feet: 4 },
  crenels: { name: 'Crenels', line: 'A breastwork of timber shields or thin stones, without gaps. People keep behind it and shoot over the top. It goes to the nearest edge of a floor or a wall.', parts: crenels(2), base: 'merlon', feet: 3 },
  timberWall: { name: 'Timber wall', line: 'Posts with a beam across the top and braces leaning on them from behind, tied as they go up. Drag to make it as long as you need, with a walkway on top if you want one.', parts: wall.parts, base: 'post', feet: wall.feet },
  // No longer offered: a platform does more for less. Kept as the one ready-made building whose pieces come as a group.
  watchtower: { name: 'Tower', line: 'Stone courses in a hollow square with a doorway, a floor on top and a raised stone at each corner. Place an archer on top.', parts: watchtower, base: 'stone', feet: 5 },
  hoarding: { name: 'Hoarding', line: 'A roofed wooden gallery that hangs out over the top of a wall. People inside shoot and drop rocks from under cover.', parts: hoarding, base: 'roof', feet: 2 },
} as const;
export type Build = keyof typeof BUILDS;
export const isBuild = (id: string): id is Build => Object.hasOwn(BUILDS, id);
export const buildCost = (id: Build) => BUILDS[id].parts.reduce((sum, part) => sum + pieceCost(partStock(part)), 0);

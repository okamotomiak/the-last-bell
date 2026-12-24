// Limbs that trolls, bears and zombie bears lose while they fight on. The battle only records the wound: which
// limb, when, and the way the blow came. From that and where the creature stood follows everything that is seen
// and heard of it, so any tick can be drawn from cold. A golem breaks in its own way, see golemLimbs.ts.
import { HZ, STRIDE } from '../../sim/tune.ts';
import { inRect, type V3 } from '../../sim/model.ts';
import { hulk } from '../../sim/roster.ts';
import { isLimb, type Limb, type Wound } from '../../sim/wounds.ts';
import { alive, frameAt, indexOf, pose, POSE, terrainAt, type Recording } from '../recording.ts';
import { partHeight, tossed, type Fate } from './gore.ts';

/** A limb that is gone. What came off flies and is heard like anything torn off the dead, unless it was lost in an earlier battle. */
export interface Loss extends Fate { off: Limb; old: boolean; wound: Wound; /** where on the body it came away, as drawn */ start?: V3; /** torn off a flyer: whoever did it has hold of it first. `drop` is how it falls from there, once it does (mounts.ts) */ held?: true; drop?: Fate }
export type Creature = 'troll' | 'bear' | 'zombear' | 'warg' | 'dog';
export const creature = (b: { type?: string; animal?: string }): Creature | undefined => b.animal === 'bear' || b.animal === 'dog' ? b.animal : b.type === 'troll' || b.type === 'zombear' || b.type === 'warg' && !b.animal ? b.type as Creature : undefined;

/** Where the middle of each part is on a bear that stands: to its left, up and ahead. */
const BUILT = { bear: { head: [0, 1.17, 1.0], arm: [.29, .32, .2], leg: [.28, .3, -.78] }, zombear: { head: [0, .95, 1.05], arm: [.42, .3, .32], leg: [.47, .3, -.7] }, warg: { head: [0, .95, 1.05], arm: [.2, .3, .45], leg: [.2, .3, -.6] }, dog: { head: [0, .58, .53], arm: [.17, .2, .3], leg: [.14, .2, -.3] } };
/** What sets the flight of a part off one of these apart from that off a person. A big part lies a hand higher. */
export function launched(kind: Creature, off: Fate['off'], dims: readonly number[]): Pick<Fate, 'size' | 'up' | 'from'> {
  if (kind === 'troll') return { size: (dims[0] + dims[1]) * 2 / 1.74 };
  const b = BUILT[kind], [x, y, z] = off === 'head' ? b.head : off?.startsWith('arm') ? b.arm : b.leg, size = (off === 'head' ? 2.6 : 1.4) * (kind === 'dog' ? .6 : 1);
  return { size, up: y / size, from: [off?.endsWith('R') ? -x : x, z] };
}
const spot = new Float32Array(POSE), P = new Float32Array(POSE);
/** The highest floor at x, z that is no higher than `top`: a wall, a deck or the ground.
 * `soft`: whatever ends within that many metres counts already, and the more the nearer it is, so that who flies past an edge rises over it and does not jump. */
export function floorUnder(r: Recording, tick: number, x: number, z: number, top: number, soft = 0) {
  let y = r.scenario.moats?.some(m => inRect(m, x, z)) ? -Infinity : 0; const fi = frameAt(r, tick), near = (at: number, dx: number, dz: number) => { const far = Math.hypot(Math.max(0, dx), Math.max(0, dz)) / soft, over = (at - top) / .3, u = Math.max(0, 1 - far), v = Math.max(0, Math.min(1, 1 - over)), w = u * u * (3 - 2 * u) * v * v * (3 - 2 * v); if (w) y = Math.max(y, at * w); };
  for (const { c, h } of terrainAt(r, tick)) { const at = c[1] + h[1]; if (soft) near(at, Math.abs(x - c[0]) - h[0], Math.abs(z - c[2]) - h[2]); else if (at <= top && at > y && Math.abs(x - c[0]) < h[0] && Math.abs(z - c[2]) < h[2]) y = at; }
  for (const b of r.bodies) {
    if (!b || !(b.kind === 'board' || b.kind === 'stone' || b.kind === 'bridge') || !alive(b, tick) || !pose(r, b.slot, tick, fi, spot)) continue;
    const [cx, cy, cz, qx, qy, qz, qw] = spot, at = cy + b.dims[1] / 2; if (at > top + (soft ? .3 : 0) || at <= y || 1 - 2 * (qx * qx + qz * qz) < .98) continue;
    const dx = x - cx, dz = z - cz, cos = 1 - 2 * qy * qy, sin = 2 * qw * qy;
    if (soft) near(at, Math.abs(dx * cos - dz * sin) - b.dims[0] / 2, Math.abs(dx * sin + dz * cos) - b.dims[2] / 2); else if (Math.abs(dx * cos - dz * sin) < b.dims[0] / 2 && Math.abs(dx * sin + dz * cos) < b.dims[2] / 2) y = at;
  }
  return y;
}
/** Off a wall it comes down on whatever is under the end of its way, not on the air. */
export function dropped(r: Recording, f: Fate, tick: number) {
  const { at } = f, K = f.size ?? 1; if (!at || at[1] < .3) return;
  const up = partHeight(f) * K;
  for (let i = 0; i < 2; i++) { const end = tossed(f, tick + 9999, partHeight(f) * K, K), y = floorUnder(r, tick, end.x, end.z, at[1] + up + .3); if (y === -Infinity) { f.up = (up + at[1]) / K; at[1] = 0; return; } f.up = (up + at[1] - y) / K; if (i) at[1] = y; }
}
export const WHOLE: readonly Loss[] = [];
const known = new WeakMap<Wound, Loss>();
function read(r: Recording, w: Wound): Loss {
  const f: Loss = { tick: w.tick, yaw: w.yaw, flat: 0, broken: {}, off: w.part as Limb, old: !!w.old, wound: w, cues: [] }, slot = indexOf(r).slot.get(w.id); if (f.old || slot === undefined) return f;
  const b = r.bodies[slot], kind = creature(b), t = w.tick, foul = kind === 'zombear' ? .82 : 1; if (!pose(r, slot, t, frameAt(r, t), P)) return f;
  Object.assign(f, kind || hulk(b.type) ? launched(kind ?? 'troll', f.off, b.dims) : { size: 1.4, up: (b.dims[0] + b.dims[1]) / 1.4, held: true });
  f.at = [P[0], P[1] - b.dims[0] - b.dims[1], P[2], Math.atan2(2 * (P[3] * P[5] + P[6] * P[4]), 1 - 2 * (P[3] * P[3] + P[4] * P[4]))]; if (r.scenario.moats?.length) f.moats = r.scenario.moats;
  dropped(r, f, t);
  const K = f.size!, end = tossed(f, t + 9999, partHeight(f) * K, K), on = t + Math.ceil(end.T * HZ - .5);
  f.cues.push([t, 'rend', 1, foul], [t, 'bone', .7, .8 * foul], [t + 5, kind === 'troll' || hulk(b.type) ? 'bellow' : kind ? 'bawl' : 'shriek', .9, kind === 'zombear' ? .72 : 1], [t + 2, 'crush', .6, .85 * foul], ...[1, 2, 3, 4].map((j): Fate['cues'][number] => [t + j * 16, 'sever', .2 - .03 * j, 1.5 * foul]));
  if (f.held) f.cues.push([t, 'rip', 1, .85], [t + 9, 'tear', .7]);
  else if (end.wet) { f.wash = [[end.x, end.z, on, .7]]; f.cues.push([on, 'splash', .7, .85]); } else f.cues.push([on, 'thud', .5, 1.05]);
  return f;
}
/** What this one had lost by then, in the order it went. Nothing for anybody else. */
export function tornOff(r: Recording, id: string, tick: number): readonly Loss[] {
  const ws = indexOf(r).wounds.get(id); let out: Loss[] | undefined;
  if (ws) for (const w of ws) if (w.off && !w.last && w.tick <= tick && isLimb(w.part) && r.bodies[indexOf(r).slot.get(id)!].type !== 'golem') { let f = known.get(w); if (!f) known.set(w, f = read(r, w)); (out ??= []).push(f); }
  return out ?? WHOLE;
}
/** A troll that has lost a leg is down on its knees or its belly already when it dies. */
export const kneels = (r: Recording, id: string, tick: number) => tornOff(r, id, tick).some(l => l.off[0] === 'l');
/** Ticks until such a one lies flat. */
export const SUNK = 28;
/** One bit for each limb, and one for the head. */
export const PARTS = ['armL', 'armR', 'legL', 'legR', 'head'] as const;
export const bit = (p: string) => 1 << PARTS.indexOf(p as typeof PARTS[number]);
export const maskOf = (ls: readonly { off: string }[]) => ls.reduce((a, l) => a | bit(l.off), 0);

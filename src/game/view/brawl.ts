// A troll or a siege giant in the fight with a pack of dogs (sim/packFight.ts). He is drawn like everybody else, by people.ts, with his wounds, what he has lost and what is in his hands; only how he holds himself comes out of the clips,
// as one row of hips, heels and turns at any tick (Gait.act). One who dies as the clip means him to stays as it leaves him.
import * as T from 'three';
import { beatAt, DUEL, placeOf } from '../../sim/bearDuel.ts';
import { longOf } from '../../sim/packFight.ts';
import type { BodyMeta, Exchange } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { cues, headingOf, hulkRows, HULK, loadHerd, rowOf } from './duel.ts';

const { smoothstep: s } = T.MathUtils, up = new T.Vector3(0, 1, 0), turn = new T.Quaternion(), q = new T.Quaternion(), old = new Float32Array(HULK), came = new Float32Array(POSE), at = new T.Vector3(), U = new T.Vector3();
export interface Brawl { /** the ground, as large as he is */ feet: T.Matrix4; row: Float32Array; /** how much of it shows */ w: number; /** he has died in it */ lies: boolean; /** how much further round he is drawn than the battle has him */ turn: number }
const brawl: Brawl = { feet: new T.Matrix4(), row: new Float32Array(HULK), w: 0, lies: false, turn: 0 };

/** One row of the clips, turned and set as the cue says, seen from where another one has its middle. */
function clip(rows: Float32Array, e: Exchange, tick: number, from: { x: number; z: number }, K: number, out: Float32Array) {
  const x = rowOf(e, tick), i = Math.floor(x), f = x - i, a = i * HULK, b = Math.min(i + 1, rows.length / HULK - 1) * HULK, g = placeOf(e); for (let c = 0; c < HULK; c++) out[c] = rows[a + c] + (rows[b + c] - rows[a + c]) * f; turn.setFromAxisAngle(up, g.yaw);
  for (let c = 0; c < 9; c += 3) { at.fromArray(out, c).applyQuaternion(turn); at.x += (g.x - from.x) / K; at.z += (g.z - from.z) / K; at.toArray(out, c); } for (let c = 9; c < HULK; c += 4) q.fromArray(out, c).normalize().premultiply(turn).toArray(out, c);
}
/** Whether he died in it as the clip means him to. */
export function pulledDown(idx: Index, slot: number, down: number) { const { e } = cues(idx, slot, down); return !!e?.beat?.hulk && e.to === slot && beatAt(rowOf(e, down), longOf(e)) === longOf(e).holds[0]; }
/** Ticks from there until his chest is on the ground. */
export const FLAT = 14;
/** How such a fight has him at a tick, or nothing. tall: how much larger than a man he is. */
export function brawlAt(rec: Recording, idx: Index, b: BodyMeta, tick: number, tall: number, yaw: number, sink = 0): Brawl | undefined {
  const down = idx.down.get(b.id) ?? Infinity, lies = down <= tick && pulledDown(idx, b.slot, down), { e, was, part } = cues(idx, b.slot, tick, lies ? Infinity : down); if (!e?.beat?.hulk || e.to !== b.slot) return;
  const F = longOf(e), rows = hulkRows(F); if (!rows) { void loadHerd(F); return; }
  const end = lies ? Infinity : Math.min(part?.tick ?? Infinity, down), w = s((tick - e.start!) / DUEL.enter, 0, 1) * (tick > end ? 1 - s((tick - end) / DUEL.leave, 0, 1) : 1); if (w <= 0) return;
  const g = placeOf(e); clip(rows, e, tick, g, tall, brawl.row); const k = was ? s((tick - e.tick) / DUEL.join, 0, 1) : 1;
  if (k < 1) { clip(rows, was!, tick, g, tall, old); for (let c = 0; c < HULK;) { const n = c < 9 ? 3 : 4; let d = 1; if (n === 4) { d = 0; for (let j = 0; j < 4; j++) d += old[c + j] * brawl.row[c + j]; } for (let j = 0; j < n; j++, c++) brawl.row[c] = old[c] * (d < 0 ? -1 : 1) * (1 - k) + brawl.row[c] * k; if (n === 4) q.fromArray(brawl.row, c - 4).normalize().toArray(brawl.row, c - 4); } }
  // Coming in or going he turns as a whole, or his chest and his arms would each take their own way round.
  brawl.turn = 0; const since = tick > end ? end : e.start!; if (w < 1 && pose(rec, b.slot, since, frameAt(rec, since), came)) {
    // Followed from there on, for he may turn by more than half round until he is out of it.
    let left = 0; const on = (now: number) => { left += Math.atan2(Math.sin(now - left), Math.cos(now - left)); };
    for (let t = since; t < tick; t += 6) if (pose(rec, b.slot, t, frameAt(rec, t), came)) { clip(rows, e, Math.max(t, e.tick), g, tall, old); on(headingOf(old, 9) - headingOf(came, 3)); }
    on(headingOf(brawl.row, 9) - yaw); brawl.turn = left * w; turn.setFromAxisAngle(up, left * (w - 1));
    const x = brawl.row[0], z = brawl.row[2]; for (let c = 0; c < 9; c += 3) { at.fromArray(brawl.row, c); at.x -= x; at.z -= z; at.applyQuaternion(turn); at.x += x; at.z += z; at.toArray(brawl.row, c); } for (let c = 9; c < HULK; c += 4) q.fromArray(brawl.row, c).premultiply(turn).toArray(brawl.row, c);
  }
  brawl.feet.makeScale(tall, tall, tall).setPosition(g.x, e.pos[1] - sink, g.z); brawl.w = w; brawl.lies = lies; return brawl;
}
const seen = new Float32Array(HULK);
/** Where such a fight has a part of him at a tick, for what bleeds there: he kneels and lies while the battle has him upright. */
export function woundIn(idx: Index, slot: number, tick: number, part: string, tall: number): [number, number, number] | undefined {
  const { e, part: over } = cues(idx, slot, tick), rows = e?.beat?.hulk && e.to === slot && !over ? hulkRows(longOf(e)) : undefined; if (!e || !rows) return; const g = placeOf(e), leg = part[0] === 'l', c = part.endsWith('R') ? 3 : 6, side = c === 3 ? -1 : 1; clip(rows, e, tick, g, tall, seen);
  if (leg) at.fromArray(seen, 0).lerp(U.fromArray(seen, c), .35); else at.set(part[0] === 'a' ? side * .25 : 0, part === 'head' ? .5 : part === 'body' ? .05 : .15, 0).applyQuaternion(q.fromArray(seen, 21)).add(U.set(0, .3, 0).applyQuaternion(q.fromArray(seen, 13))).add(U.fromArray(seen, 0));
  return [g.x + at.x * tall, e.pos[1] + at.y * tall, g.z + at.z * tall];
}

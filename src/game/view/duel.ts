// Two bears against each other (sim/bearDuel.ts), drawn from the fight both animated files share. Both are placed from one middle, so paws, teeth and backs stay together as they were made.
import { MathUtils } from 'three';
import { DUEL } from '../../sim/bearDuel.ts';
import { HZ, type Exchange } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { CLINCH_A, CLINCH_B, LEAVE_A, RISE_B, ROLL_B, THROW_A, THROW_B } from './duel-data.ts';

type Rows = readonly (readonly number[])[];
export interface Bout { rows: Rows; /** how far along them, 0 to 1 */ u: number; /** how much of it shows */ w: number; x: number; z: number; /** which way the rows look */ face: number; /** thrown on its back */ under: boolean; /** what it comes out of, and how much of that is left */ was?: { rows: Rows; u: number; w: number } }
const { smoothstep: s } = MathUtils, a = new Float32Array(POSE), b = new Float32Array(POSE), FADE = 26, ROW = 15, ways = new WeakMap<Exchange, number>();
const secs = (rows: Rows) => (rows.length - 1) / ROW;
/** From the bite on it goes round, for as long as the other one lives. */
const BITES = 3.5, held = (t: number) => t < secs(THROW_A) ? t : BITES + (t - BITES) % (secs(THROW_A) - BITES);

/** What the fight has a bear do at a tick, or nothing. */
export function boutAt(r: Recording, idx: Index, slot: number, tick: number): Bout | undefined {
  let part: Exchange | undefined, thrown: Exchange | undefined;
  for (let i = idx.duels.length - 1; i >= 0; i--) {
    const e = idx.duels[i]; if (e.tick > tick || (e.from !== slot && e.to !== slot)) continue;
    if (e.bear === 'part') { if (tick - e.tick > 4 * HZ) return; part = e; continue; }
    if (e.bear === 'throw') { thrown = e; continue; }
    if (e.bear !== 'duel') continue;
    let way = ways.get(e);
    if (way === undefined) { if (!pose(r, e.from, e.tick, frameAt(r, e.tick), a) || !pose(r, e.to, e.tick, frameAt(r, e.tick), b)) return; ways.set(e, way = Math.atan2(b[0] - a[0], b[2] - a[2])); }
    const [x, , z] = e.pos, first = slot === e.from, on = s(tick, e.tick, e.tick + FADE);
    if (!thrown) { const left = part ? 1 - s(tick, part.tick, part.tick + 30) : 1; return left && on ? { rows: first ? CLINCH_A : CLINCH_B, u: (tick - e.tick) / HZ * DUEL.pace / secs(CLINCH_A), w: on * left, x, z, face: way + (first ? 0 : Math.PI), under: false } : undefined; }
    const wins = thrown.from === slot, front = thrown.from === e.from ? way : way + Math.PI, t = part ? (tick - part.tick) / HZ * 1.2 : held((tick - thrown.tick) / HZ * DUEL.over), at = { x, z, face: front + (wins ? 0 : Math.PI), under: !wins, w: 1 };
    if (!part) return { ...at, rows: wins ? THROW_A : THROW_B, u: t / secs(THROW_A), was: tick < thrown.tick + 30 ? { rows: first ? CLINCH_A : CLINCH_B, u: 1, w: 1 - s(tick, thrown.tick, thrown.tick + 30) } : undefined };
    if (wins) { const w = 1 - s(tick, part.tick + DUEL.leave - 40, part.tick + DUEL.leave); return w ? { ...at, rows: LEAVE_A, u: t / secs(LEAVE_A), w } : undefined; }
    if (t < secs(ROLL_B)) return { ...at, rows: ROLL_B, u: t / secs(ROLL_B) };
    // On its side it is told from the other end: it comes up with its back to the one that threw it.
    const w = 1 - s(tick, part.tick + DUEL.rise - 40, part.tick + DUEL.rise); return w ? { ...at, face: front, rows: RISE_B, u: (t - secs(ROLL_B)) / secs(RISE_B), w, under: false } : undefined;
  }
}

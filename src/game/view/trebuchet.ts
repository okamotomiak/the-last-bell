// How the trebuchet moves: the cast, the swing after it, and the crew winding it down again. All of it follows from the recorded winding and the recorded shots.
import { MathUtils } from 'three';
import type { Index, Recording } from '../recording.ts';
import { since } from '../recording.ts';
import { CAST, HAUL, LOAD, SWING, WINCH } from './trebuchet-data.ts';

/** How many ticks before the shot the hook is knocked off. */
export const TRIPS = 36;
/** The pivot above the ground, the long arm and the short one, in metres. */
export const PIVOT = 3.02, LONG = 3.46, SHORT = 1.02;
const PACE = 60 / 15, SWINGS = (SWING.length - 1) * PACE, LOADS = .84, STONE = .93, /** the crew has the stone in the pouch, see crewWork.ts */ LAID = .884, /** the winch for one winding: two turns, see windlass.ts */ DRUM = 4 * Math.PI;
export type Swing = {
  /** The arm from upright and the weight from plumb. */ arm: number; box: number; drum: number;
  /** From the tip of the arm, ahead and up. */ pouch: [number, number]; end: [number, number];
  loaded: boolean;
  /** The winch still holds the arm. */ held: boolean;
};
const read = (rows: number[][], at: number, out: number[]) => {
  const x = MathUtils.clamp(at, 0, 1) * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(x)); for (let c = 0; c < 6; c++) out[c] = MathUtils.lerp(rows[i][c], rows[i + 1][c], x - i) / 100; return out;
};
const now: number[] = [], then: number[] = [], out: Swing = { arm: 0, box: 0, drum: 0, pouch: [0, 0], end: [0, 0], loaded: false, held: false };
/** `left` is how long until it throws, `age` how long since it did, in ticks. The result is only good until the next call. */
export function swing(w: number, left = Infinity, age = Infinity): Swing {
  if (w < .56) read(HAUL, w / .56, now); else if (w < LOADS) read(WINCH, (w - .56) / (LOADS - .56), now); else read(LOAD, (w - LOADS) / (STONE - LOADS), now);
  // Straight from the last row of one clip to the first of the next, the arm is where it was.
  const cast = left > 0 && left < TRIPS, gone = !cast && age < SWINGS; let mix = 0;
  if (cast) { const u = 1 - left / TRIPS; read(CAST, u, then); mix = MathUtils.smoothstep(u, 0, .3); }
  // The crew catches the swinging arm and slows it before they haul.
  else if (gone) { read(SWING, age / SWINGS, then); mix = 1 - MathUtils.smoothstep(age, 140, SWINGS); }
  if (mix) for (let c = 0; c < 6; c++) now[c] = MathUtils.lerp(now[c], then[c], mix);
  out.arm = now[0]; out.box = now[1]; out.pouch[0] = now[2]; out.pouch[1] = now[3]; out.end[0] = now[4]; out.end[1] = now[5];
  out.drum = -DRUM * Math.min(1, (gone ? Math.max(w, 1 - MathUtils.smoothstep(age, 0, 40)) : w) / LOADS); out.loaded = cast || age > 1 && w > LAID; out.held = !cast && w > .14;
  return out;
}
/** The arm as the physics engine threw it, `at` ticks after the hook was knocked off and `off` ticks before the stone left. See Cast in sim/trebuchet.ts. */
function thrown(w: number, rows: number[], at: number, off: number): Swing {
  const last = rows.length / 4 - 1, x = Math.min(last, Math.max(0, at)), i = Math.min(last - 1, Math.floor(x)), c = (k: number) => MathUtils.lerp(rows[i * 4 + k], rows[i * 4 + 4 + k], x - i) / 100, s = swing(w), age = at - off;
  const mix = MathUtils.smoothstep(at, 0, 8) * (1 - MathUtils.smoothstep(at, last - 80, last)), pouch = [c(2), c(3)];
  // Once the ring slips off the hook, the loose end whips out past the pouch.
  const k = MathUtils.smoothstep(age, 0, 26), side = Math.sin(Math.PI * k) * .45, end = [pouch[0] * k * 1.8 - pouch[1] * side, pouch[1] * k * 1.8 + pouch[0] * side], wind = s.drum;
  s.arm = MathUtils.lerp(s.arm, c(0), mix); s.box = MathUtils.lerp(s.box, c(1), mix);
  for (const j of [0, 1]) { s.pouch[j] = MathUtils.lerp(s.pouch[j], pouch[j], mix); s.end[j] = MathUtils.lerp(s.end[j], end[j], mix); }
  s.loaded = age < 0; s.held = false; s.drum = age < 0 ? wind : Math.min(wind, -DRUM * (1 - MathUtils.smoothstep(age, 0, 40))); return s;
}
/** The throw an engine is in the middle of: ticks since the hook was knocked off, ticks from that to the release, and the arm. */
export function casting(idx: Index, id: string, tick: number) {
  const n = idx.aims.get(id)?.findLast(n => n.cast && n.tick <= tick); return n?.cast && tick - n.tick < n.cast.length / 4 - 1 ? { at: tick - n.tick, off: n.fireAt - n.tick, rows: n.cast } : null;
}
/** The same for a trebuchet of the recording. */
export function swingAt(r: Recording, idx: Index, id: string, tick: number, w: number): Swing {
  const c = casting(idx, id, tick); if (c) return thrown(w, c.rows, c.at, c.off); if (idx.aims.get(id)?.findLast(n => n.cast && n.tick <= tick)?.cast) return swing(w); // over: the crew has it on the winch again
  const list = idx.impacts.get(id); let left = Infinity, age = Infinity;
  if (list) for (let i = since(list, tick - SWINGS); i < list.length; i++) {
    const e = list[i]; if (e.tick - tick > TRIPS) break; if ((e.type !== 'impact' && e.type !== 'fired') || !e.other) continue;
    const b = idx.slot.get(e.other); if (b === undefined || r.bodies[b].parent !== id || r.bodies[b].born !== e.tick) continue; if (e.tick > tick) { left = e.tick - tick; break; } age = tick - e.tick;
  }
  return swing(w, left, age);
}

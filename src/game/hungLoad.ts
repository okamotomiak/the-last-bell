import { POSE, frameAt, indexOf, pose, ropeRelease, type Recording } from './recording.ts';

const P = new Float32Array(POSE), Q = new Float32Array(POSE);
/** Whether something hung on a rope has just turned back at this tick: the ropes take its weight anew, and that is when they creak. Told from the way it has come, so live play and a replay agree. */
function turns(r: Recording, slot: number, tick: number) {
  if (tick < 48) return false;
  const go = (t: number) => pose(r, slot, t, frameAt(r, t), P) && pose(r, slot, t - 4, frameAt(r, t - 4), Q) ? [P[0] - Q[0], P[2] - Q[2]] : [NaN, NaN];
  const back = (t: number) => { const a = go(t), b = go(t - 28); return a[0] * b[0] + a[1] * b[1]; };
  if (!(back(tick - 1) >= 0 && back(tick) < 0)) return false;
  return pose(r, slot, tick, frameAt(r, tick), P) && pose(r, slot, tick - 44, frameAt(r, tick - 44), Q) && Math.hypot(P[0] - Q[0], P[2] - Q[2]) > .15; // it came a good way, and does not only tremble
}
/** How many hung loads turn back in (from, to]. */
export function swingTurns(r: Recording, from: number, to: number) {
  let n = 0; const done = new Set<string>();
  for (const f of r.blueprint.fastenings) {
    if (!f.cable || f.cable.material === 'chain' || f.rig || f.b === 'ground' || done.has(f.b) || ropeRelease(r.events.filter(e => e.tie === f.id), -Infinity, to)) continue;
    done.add(f.b); const slot = indexOf(r).slot.get(f.b); if (slot === undefined || r.bodies[slot].died <= to) continue;
    for (let t = Math.floor(from) + 1; t <= to; t++) if (turns(r, slot, t)) n++;
  }
  return n;
}

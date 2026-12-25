// What someone is about that their recorded act does not tell: an orc has just won, the captain's nerve goes, a sack comes up on a
// shoulder. All of it is read from the recording at one tick, so a replay, a pause and a jump show the same. See folkPoses.ts.
import type { BodyMeta } from '../../sim/tune.ts';
import { ANIM, QP, QS, STRIDE } from '../../sim/tune.ts';
import { alive, frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';
import { act, forget, type Cue } from './folkPoses.ts';
import { FILLING, fillingSince, holesOf } from './holes.ts';

const KINDS = new Set(['orc', 'captain', 'shield', 'ladder', 'crew', 'mason', 'villager', 'powderGoblin', 'torch']);
const at = new Float32Array(POSE), other = new Float32Array(POSE);
const set = (cue: Cue, ticks: number, whole = 0) => { act.cue = cue; act.at = ticks; act.u = whole ? Math.min(1, ticks / whole) : 0; };
/** In ticks. Those the battle itself waits for are the same there, see raiders.ts and realm.ts. */
const SACK = 66, /** where in the swing of the ram it hits */ HITS = .6;
/** How far back anything is looked for. */
const BACK = 240;

/** Fills act for the next one drawn. */
export function cues(r: Recording, idx: Index, b: BodyMeta, tick: number) {
  forget(); const type = b.type ?? '', note = idx.note(b.id, tick);
  const loots = b.side === 'raid' && !!note && /^(Grabbing what|Running off with)/.test(note.reason); if (!KINDS.has(type) && !loots) return;
  const fi = frameAt(r, tick), o = b.slot * STRIDE; if (b.slot < 0 || !pose(r, b.slot, tick, fi, at)) return;
  // since when they do this, and what they did before
  const doing = Math.floor(at[8] + 1e-3), code = (i: number) => Math.floor(r.frames[i].xf[o + 8] * 2 / QS + 1e-3), there = (i: number) => i >= 0 && r.frames[i].n > b.slot && r.frames[i].tick >= b.born && tick - r.frames[i].tick < BACK;
  let i = fi; while (there(i) && (r.frames[i].tick > tick || code(i) === doing)) i--;
  if (there(i)) { act.was = code(i); act.since = tick - r.frames[i].tick; }
  // what he takes is his when the swing lands
  if (loots) { const t = tick - note.tick, high = b.slot % 2; if (note.reason[0] === 'G') { if (doing === ANIM.repair) { set(high ? 'shoulder' : 'lap', act.since); act.u = Math.min(1, (at[8] - doing) / .55); } } else if (doing === ANIM.move) set(high ? 'shouldered' : 'lapped', t); return; }

  if (type === 'orc') {
    let won = -Infinity; for (const e of idx.exchanges) if (e.tick > tick) break; else if (e.from === b.slot && e.tick > tick - 150 && idx.down.get(r.bodies[e.to].id)! <= e.tick + 3) won = e.tick;
    const wall = idx.notes.get(b.id)?.find(n => n.state === 'breach'), from = Math.max(won + 24, wall && wall.tick <= tick ? wall.tick : -Infinity), t = tick - from;
    if (t >= 0 && t < 126 && doing === ANIM.move) set('roar', t, 126);
  } else if (type === 'captain') { if (doing !== ANIM.move) return;
    const slow = (i: number) => { const a = r.frames[i - 4], c = r.frames[i]; return Math.hypot(c.xf[o] - a.xf[o], c.xf[o + 2] - a.xf[o + 2]) / QP * 60 / Math.max(1, c.tick - a.tick) < .35; };
    if (there(fi - 4)) { const still = slow(fi); let k = fi; while (there(k - 4) && slow(k) === still) k--; if (there(k - 4)) act[still ? 'still' : 'off'] = tick - r.frames[k].tick; }
    if (!note) return; const t = tick - note.tick;
    if (note.state === 'retreat') t < 100 ? set('about', t, 150) : set('lower', t - 100); else if (note.state === 'hesitate') set('lower', t);
    else {
      // While he stands, those near him keep their nerve: he calls out to them as soon as one gets a fright, and for a few seconds more.
      const calls: number[] = []; for (const x of idx.raiders) if (alive(x, tick) && pose(r, x.slot, tick, fi, other) && Math.hypot(other[0] - at[0], other[2] - at[2]) < 14) for (const n of idx.notes.get(x.id) ?? []) if ((n.state === 'regroup' || n.reason === 'Scared, but pressing on' || n.reason === 'Taking cover for a moment') && n.tick <= tick && tick - n.tick < 1200) calls.push(n.tick);
      calls.sort((a, b) => a - b); let first = Infinity, until = -1; for (const c of calls) { if (c > until) first = c; until = c + 330; } if (tick > until) first = Infinity;
      if (first < Infinity) set('rally', tick - first); else if (note.state === 'muster' && t < 150) set('turn', t, 150);
    }
  } else if (type === 'powderGoblin') {
    const h = idx.hurts.get(b.id)?.findLast(t => t <= tick); if (h !== undefined) act.hit = tick - h;
    // Whoever is in his way, just ahead or beside him, is shouldered aside.
    if (doing === ANIM.move) for (const x of idx.raiders) { if (x === b || !alive(x, tick) || !pose(r, x.slot, tick, fi, other)) continue; const d = Math.hypot(other[0] - at[0], other[2] - at[2]); if (d < 1.1 && 1.1 - d > act.u * .5) { act.cue = 'shove'; act.u = Math.min(1, (1.1 - d) / .5); } }
  } else if (type === 'torch') { if (doing === ANIM.strike && note?.state === 'breach') set('light', act.since); }
  else if (type === 'shield') { const h = idx.hurts.get(b.id)?.findLast(t => t <= tick); if (h !== undefined) act.hit = tick - h; }
  else if (type === 'ladder') {
    if (note?.state !== 'ladder' || !note.reason.startsWith('Raising')) return;
    const mate = idx.raiders.find(x => x !== b && x.type === 'ladder' && alive(x, tick) && idx.note(x.id, tick)?.reason === note.reason);
    if (mate && mate.slot < b.slot) return; // the one in front puts it up, and then holds the foot of it while it settles
    const t = tick - note.tick, k = mate ? 1 : 1.8; if (t < 92 * k) set('plant', t, 92 * k); else if (t < 150 * k) set('foot', t - 92 * k, 58 * k);
  } else if (type === 'crew') {
    if (doing === ANIM.push || note?.state === 'push') for (const e of idx.carts) {
      if (e.type !== 'ram' || !alive(e, tick) || !pose(r, e.slot, tick, fi, other) || Math.hypot(other[0] - at[0], other[2] - at[2]) > 4) continue;
      // They draw it back and drive it in with the log itself, from one blow to the next.
      const blows = idx.ramBlows.get(e.id) ?? [], k = since(blows, Math.floor(tick) + 1), last = blows[k - 1]?.tick ?? -Infinity, next = blows[k]?.tick ?? Infinity, gap = next - last < 200 ? next - last : 121;
      const u = next - last < 200 ? (HITS + (tick - last) / gap) % 1 : tick - last < (1 - HITS) * gap ? HITS + (tick - last) / gap : next - tick < HITS * gap ? HITS - (next - tick) / gap : -1;
      if (u >= 0) { set('ram', 0); act.u = u; }
    }
    else if (note?.state === 'crew') for (const e of idx.throwers) {
      if (e.type !== 'catapult' || !alive(e, tick) || !pose(r, e.slot, tick, fi, other) || Math.hypot(other[0] - at[0], other[2] - at[2]) > 3) continue;
      const u = .5 + (other[8] % 2 - .88) / .36; if (u < 0 || u > 1) continue; // the stone goes in when the arm is nearly down
      if (!idx.raiders.some(x => x.type === 'crew' && x.slot < b.slot && alive(x, tick) && idx.note(x.id, tick)?.reason === note.reason)) { set('load', 60); act.u = u; } // one of them
    }
  } else if (type === 'mason') {
    if ((doing === ANIM.repair || doing === ANIM.work) && note?.reason === 'Filling in the hole' && !holesOf(r).some(h => h.how === 'filled' && h.end <= tick && h.end >= note.tick && h.masons?.has(b.id)) /* done, and getting up from it */) {
      const k = (tick - fillingSince(r, b.id, tick)) % FILLING.beat;
      // the clip's u: under .1 his hands are empty, at .1 they are on the stone where it lies, at .4 he stands with it. Laid the way it was lifted.
      if (k < FILLING.set) { set('stone', k, FILLING.set); act.u = k < FILLING.rise + 2 ? .099 /* stooped, as he came up off his knee into it */ : k < 40 ? .1 + .34 * (k - FILLING.rise - 2) / (38 - FILLING.rise) : k < 42 ? .44 : k < 48 ? .44 - .26 * (k - 42) / 6 : k < FILLING.kneel ? Math.max(.128, .18 - .052 * (k - 48) / 6) /* bent right down with it, and a moment there before he lets go */ : .099; }
      else act.at = k; // which of the two blows it is
      return; /* and then the hammer: see reinforcePoses.ts */ }
    if (doing === ANIM.repair && note?.state === 'repair') {
      // He looks his work over every second and is told the same again.
      const told = idx.notes.get(b.id)!; let k = told.indexOf(note), from = note.tick; while (k > 0 && (told[k - 1].reason === note.reason || told[k - 1].reason.startsWith('Going to repair') && told[k - 2]?.reason === note.reason)) if (told[--k].reason === note.reason) from = told[k].tick;
      const t = tick - from, site = note.site ? idx.liveSlot(note.site, tick) : undefined, x = site === undefined ? undefined : r.bodies[site];
      if (note.reason.startsWith('Digging')) return set('dig', t);
      // A stone goes in first, then he knocks it firm.
      if (note.reason.startsWith('Shoring')) { const k = t % 660; if (k < 420) return set('stone', k, 420); act.since = Math.min(act.since, k - 420); }
      if (x && pose(r, x.slot, tick, fi, other)) { const feet = at[1] - b.dims[0] - b.dims[1], half = Math.max(...x.dims) / 2, low = other[1] - half - feet, top = other[1] + half - feet; if (low > 1.05) set('high', t); else if (top > .9 && b.slot % 2) set('tap', t); }
    } else if (doing === ANIM.move) { const e = idx.loud.findLast(e => e.tick <= tick && e.type === 'repair' && e.id === b.id); if (e && tick - e.tick < 144) set('reset', tick - e.tick, 144); }
  } else if (doing === ANIM.carry) { if (note?.reason.startsWith('Picking up')) set('sack', tick - note.tick, SACK); }
  else if (doing === ANIM.move && note?.state !== 'hide' && !idx.raiders.some(x => alive(x, tick))) { const turn = (tick / 960 + b.slot * .37) % 1; if (turn < .2) { act.cue = 'wave'; act.u = turn / .2; } }
}
/** Which walk goes with it, for gait.ts. */
export function walksAs(idx: Index, id: string, tick: number) { const n = idx.note(id, tick); return !n ? '' : n.state === 'hide' && id.startsWith('villager') ? 'duck' : n.reason.startsWith('Running off with') ? 'loot' : ''; }

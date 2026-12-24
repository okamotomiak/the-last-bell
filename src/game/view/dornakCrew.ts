// The three on a Dornak's back: how each of them rides out the walk, and how each takes hold when it strikes, bellows or dies.
// All from the beast's own deed and stride, so any moment can be drawn from cold.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import { DECK, DEED, LANDS, POSTS, type Deed } from '../../sim/dornak.ts';
import { HZ } from '../../sim/tune.ts';
import type { WorkPose } from './work.ts';
import { HIGH } from './dornakDeck.ts';

const { smoothstep: s, clamp } = T.MathUtils, TAU = Math.PI * 2;
/** The rail round the platform, measured from the recorded body: how far to the side, behind, ahead, and how high. */
export const RAIL = [.75, DECK + HIGH - .03, -1.25, .45] as const;
/** While its rules have them hold on: from and to which part of a deed. */
const HOLD: Partial<Record<Deed, [number, number]>> = { ram: [.3, .85], toss: [.3, .8], tail: [.02, .9], stomp: [.02, .85], bellow: [0, .6], kneel: [0, .97] };
/** What a beast is doing under them. */
export interface Under { id: string; deed?: Deed; u: number; /** seconds dead, or -1 */ dead: number; phase: number; going: number }
/** Their own ways: at the front rail with both hands, down on one knee with one hand on the side and the bow held in, and low at the back with the arms spread.
 *  When they start and let go in seconds, how far round the hands reach, lean, bend of the knees, turn, how the legs stand, and the head. */
const WAYS = [
  { late: .02, early: .12, left: .3, right: .3, lean: .72, knee: 1.35, twist: -.1, step: [0, .22], look: -.35 },
  { late: .2, early: .3, left: NaN, right: .95, lean: .42, knee: 1.75, twist: -.32, step: [-.5, .1], look: .3 },
  { late: .11, early: .02, left: 1.2, right: 1.2, lean: .3, knee: 1.05, twist: .16, step: [.12, -.2], look: -.05 },
] as const;
const at = new T.Vector3(), rest = new T.Vector3(), inv = new T.Matrix4(), dir = new T.Vector3();

/** Whose place on the platform this is. */
export function postAt(x: number, z: number) { let best = 0, far = 9; POSTS.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < far) { far = d; best = i; } }); return best; }
/** Where a hand meets the rail, going out from (x, z) at an angle and then further round until it is near enough. */
function rail(x: number, z: number, yaw: number, turn: number, side: number) {
  for (let k = 0; ; k++) {
    const a = yaw + side * (turn + k * .2), dx = Math.sin(a), dz = Math.cos(a), d = Math.min(((dx > 0 ? RAIL[0] : -RAIL[0]) - x) / (dx || 1e-6), ((dz > 0 ? RAIL[3] : RAIL[2]) - z) / (dz || 1e-6));
    if (d < .74 || k > 9) return at.set(x + dx * d, RAIL[1], z + dz * d);
  }
}
/** Holding on at (x, z) of the platform `board`, with his feet here. */
export function brace(c: WorkPose, b: Under, board: T.Matrix4, feet: T.Matrix4, x: number, z: number): WorkPose {
  const post = postAt(x, z), way = WAYS[post], own = hash(b.id.length * 31 + b.id.charCodeAt(b.id.length - 1), post), span = b.deed && HOLD[b.deed], late = way.late + .07 * own;
  c.slung = 0; let w = 1, q = -1, h = -1;
  if (b.dead >= 0) { w = s(b.dead, late * .7, late * .7 + .2); q = b.dead - .1; }
  else if (span && b.deed) { const T1 = DEED[b.deed] / HZ, t = (b.u - span[0]) * T1; const on = s(t, late, late + .24), left = (span[1] - b.u) * T1; h = on * s(left, way.early, way.early + .22); w = b.deed === 'ram' ? on * s(left, way.early * .2, way.early * .2 + .5) : h; q = b.deed === 'bellow' || b.deed === 'kneel' ? -1 : (b.u - LANDS) * T1; }
  else w = 0; // told to hold on a tick before it happens, see `told` in dornakMotion.ts
  if (b.deed === 'kneel') { h = Math.max(0, w); w *= .55; } // it goes down slowly: they lean into the slope with their hands on the rail, but do not crouch as before a blow
  if (h < 0) h = w; // after a ram he pushes himself up slowly, and his hands stay on the wood till he is nearly up
  // the blow goes through the boards into each of them a little later than the last
  q -= .025 * post; const back = b.deed === 'ram' && b.dead < 0 ? s(b.u, .41, .5) * (1 - s(q, -.06, .02)) : 0, thrown = b.deed === 'ram' && b.dead < 0 ? s(q, 0, .09) * (1 - s(q, .2 + .1 * post, .65 + .15 * post)) : 0, jolt = q > 0 ? Math.exp(-q * 5) * Math.sin(q * 15) : 0, shiver = .02 * Math.sin(b.u * 60 + post * 2) * w;
  inv.copy(feet).invert();
  for (const left of [1, -1]) {
    const to = left > 0 ? c.left : c.right, turn = left > 0 ? way.left : way.right; rest.set(left * .3, .95, .16);
    if (turn !== turn) { to.copy(rest).lerp(at.set(.08, .82, .34), h); continue; } // his own knee and the bow against it
    dir.setFromMatrixColumn(feet, 2).transformDirection(inv.copy(board).invert()); const yaw = Math.atan2(dir.x, dir.z); inv.copy(feet).invert();
    to.copy(rail(x, z, yaw, turn, left)).applyMatrix4(board).applyMatrix4(inv); to.lerp(rest, 1 - h); to.y += .1 * Math.sin(Math.PI * h);
  }
  c.lean = .08 + way.lean * w + .3 * jolt * w; c.twist = way.twist * w + .12 * jolt * (post - 1); c.look = way.look * w - .35 * jolt; c.knee = .32 + way.knee * w + .4 * Math.max(0, jolt) + shiver;
  // as it surges off they hang back from the rail, and when it stops dead they are flung against it
  // the wood catches them at the belly and the forearms, so it is their knees that give and not their backs: one sags on to it, one is swung round by the hand that holds, and the last is pulled off his heels on to his knees
  c.lean += ([-.14, .06, .36][post] * thrown - [1.05, .85, .75][post] * back) * w; c.look += (.3 * back - [.2, .5, .35][post] * thrown) * w; c.twist += [.15, -.7, .5][post] * thrown * w; c.knee += [.2, .15, .75][post] * thrown * w;
  if (b.dead >= 0) { const flung = s(b.dead, .14 + .04 * post, .36 + .04 * post) * (1 - s(b.dead, .62, 1.05)); c.lean += [.45, .7, .85][post] * flung; c.look -= .4 * flung; c.knee -= [.5, .5, .2][post] * flung; } // its chest drops away and throws them forward at the rail
  if (b.dead >= 0) c.knee += .55 * (1 - s(board.elements[5], .7, .95)); // the boards tip from under him
  c.step[0] = way.step[0] * w; c.step[1] = way.step[1] * w;
  return c;
}
/** Riding on while it walks: he gives at the knees at every footfall and leans against the roll, each in his own time. `shot` is how far he is with his shot. */
export function sway(b: Under, x: number, z: number, out: Float32Array, shot = 0) {
  const post = postAt(x, z), a = TAU * b.phase - [.35, 1.4, 2.45][post], k = clamp(b.going, 0, 1), big = [1, .8, 1.25][post];
  // one easy with his knees loose, one low over bent knees, one leaning back into the rail behind him with his legs well under him
  out[0] = [.02, .15, -.09][post] + .09 * k * big * Math.sin(2 * a + .6); out[1] = .17 * k * big * Math.sin(a); out[2] = [.07, .34, .24][post] + k * (.02 + .44 * (.5 + .5 * Math.sin(2 * a)) ** 3) * big; // each footfall jolts him down on to bent knees, and he comes up again slowly
  // between two shots: up on his toes over the rail to see where it went, hunkered down behind the boards, or leaning back on one leg to rest
  // and all of that is over as soon as they have to hold on
  const held = b.dead >= 0 ? s(b.dead, 0, .2) : b.deed && b.deed !== 'kneel' && HOLD[b.deed] ? s(b.u, 0, .15) * (1 - s(b.u, .9, 1)) : 0, idle = (s(shot, .6, .8) + 1 - s(shot, .02, .16)) * (1 - held); out[0] += [.24, .16, -.16][post] * idle; out[1] += [-.05, .04, .16][post] * idle; out[2] += [-.05, .16, 0][post] * idle;
  return out;
}
const ease = (k: number) => { const c = clamp(k, 0, 1); return c * c * (3 - 2 * c); };
/** The scales he climbs down by: how many footholds, and how far down them he is, one short drop after the other. */
export const RUNGS = 4;
export function rungs(u: number) { const x = clamp((u - .46) / .32, 0, 1) * RUNGS, i = Math.min(RUNGS - 1, Math.floor(x)); return i + (x - i + ease(x - i)) / 2; }
/** The way down as it is drawn, beside the one in the rules: how much further out to his side, how much higher, and how far round he has turned.
 *  He stays inside until a leg is over the rail, sits astride it looking ahead, and turns to the scales only once the other leg has followed. He lets go a little sooner, to have the time to land in a crouch. */
export function over(u: number, high: number): [out: number, up: number, round: number] {
  const hang = Math.min(.4, high), rise = .07 * (s(u, .13, .2) - s(u, .27, .32) + s(u, .32, .38) - s(u, .45, .5));
  const out = .5 * ease((u - .19) / .1) + .5 * ease((u - .35) / .12) - ease((u - .16) / .3), low = rungs(u) / RUNGS, fall = clamp((u - .77) / .11, 0, 1) ** 2;
  // standing at the rail with a leg still down he keeps back from it, or his boot goes out through the boards
  const back = .24 * ease(u / .09) * (1 - ease((u - .17) / .08));
  return [.38 * out - back, rise + high + (hang - high) * low - hang * fall, ease((u - .4) / .16)];
}
const FLAT = 1.62, axis = new T.Vector3(), over90 = new T.Quaternion();
/** Someone shot on its back tips over as the recording has him, but only until he lies in the air. What the recording turns him further, on to his head, becomes a roll about his own length.
 *  Returns how much less he stands on end for that, as a part of his height: so much lower he has to be to come as near to the ground. */
export function offItsBack(q: T.Quaternion) {
  axis.set(0, 1, 0).applyQuaternion(q); const up = axis.y, more = Math.acos(clamp(up, -1, 1)) - FLAT; if (more <= 0) return 0;
  axis.set(-axis.z, 0, axis.x).normalize(); q.premultiply(over90.setFromAxisAngle(axis, more)).multiply(over90.setFromAxisAngle(axis.set(0, 1, 0), 1.6 * more));
  return Math.max(0, Math.abs(up) - Math.abs(Math.cos(FLAT)));
}

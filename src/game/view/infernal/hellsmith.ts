// The Hellsmith. His clips are made in art/infernal/hellsmith.
import { pullPost } from '../hostStrain.ts';
import { Quaternion, Vector3 } from 'three';
import { label } from '../../../sim/model.ts';
import { ANIM, HZ, type BodyMeta, type Exchange } from '../../../sim/tune.ts';
import { frameAt, indexOf, noteAt, pose, POSE, type Recording } from '../../recording.ts';
import { usual, yaw, type ClipRig, type Gait, type Look, type Unit } from '../infernalPlay.ts';

const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const GAITS: Gait[] = [{ clip: 'Walk', stride: 1.004, upTo: 1.25 }, { clip: 'March', stride: 1.427 }];
const RUNS: Gait[] = [{ clip: 'Walk', stride: 1.004, upTo: 1.1 }, { clip: 'Run', stride: 1.6 }];
/** Run starts with the other foot: this much of a loop further on, its feet are where those of Walk are. */
const LEAD: Record<string, number> = { Run: .86 };
interface Path { x: number[]; z: number[]; steps: number[] }
const paths = new WeakMap<Recording, Map<string, Path>>();
const rate = (speed: number, run: boolean) => { const [a, b] = run ? RUNS : GAITS, w = smooth(speed / a.upTo! * 5 - 4); return (1 - w) / a.stride + w / b.stride; };
/** Loops walked so far, long and short strides counted as such, so that one gait passes into the other on the same foot. */
function steps(l: Look) {
  const { rec: r, body: b } = l; if (!r || b.slot < 0) return l.walked * rate(l.speed, l.state === 'retreat');
  let all = paths.get(r); if (!all) paths.set(r, all = new Map());
  let p = all.get(b.id); if (!p) all.set(b.id, p = { x: [], z: [], steps: [] });
  const now = frameAt(r, l.tick), { x, z } = p;
  for (let i = p.steps.length; i <= now; i++) {
    const tick = r.frames[i].tick, there = tick >= b.born && pose(r, b.slot, tick, i, at); x.push(there ? at[0] : NaN); z.push(there ? at[2] : NaN);
    let k = i; while (k > 0 && r.frames[k].tick > tick - 24 && x[k - 1] === x[k - 1]) k--;
    const d = i ? Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]) : NaN, v = k < i ? Math.hypot(x[i] - x[k], z[i] - z[k]) * HZ / (tick - r.frames[k].tick) : 0;
    p.steps.push((p.steps[i - 1] ?? 0) + (d === d ? d * rate(v, noteAt(r, b.id, tick)?.state === 'retreat') : 0));
  }
  const d = Math.hypot(l.at.x - x[now], l.at.z - z[now]); return p.steps[now] + (d === d ? d * rate(l.speed, l.state === 'retreat') : 0);
}
/** Metres climbed in one loop: two rungs. The act counts 1.25 m. */
const CLIMB = 2;

/** Where each blow lands, to his left and ahead, 1 being half his height. On a wall that is the face of the hammer, on a man its head. */
const MARK: Record<string, readonly [number, number]> = { Strike: [-.09, 1.25], Swipe: [-.16, 1.16], Wall: [-.06, .89], WallTop: [-.06, .89], WallHigh: [-.12, .97], StrikeLow: [-.09, 1.18] };
const named = new WeakMap<Recording, Map<string, BodyMeta>>(), at = new Float32Array(POSE), C = new Vector3(), Q = new Quaternion(), D = new Vector3();
/** The piece a note speaks of: "Chopping Post 03". */
function piece(r: Recording, reason: string | undefined) {
  const name = reason && /^(?:Chopping|Going for) ([^,]+)/.exec(reason)?.[1]; if (!name) return undefined;
  let all = named.get(r); if (!all) named.set(r, all = new Map());
  let b = all.get(name); if (!b) { b = r.bodies.find(x => x && x.kind !== 'unit' && label(x.id) === name); if (b) all.set(name, b); }
  return b;
}
const where = (r: Recording, b: BodyMeta | undefined, tick: number) => !!b && b.slot >= 0 && tick >= b.born && pose(r, b.slot, tick, frameAt(r, tick), at);

interface Blow { clip: string; /** what he strikes at, in the same way */ at?: readonly [number, number]; /** at a wall he stays where he stood for the last one */ wall?: boolean; chained?: boolean }
/** Which blow this is and how far off its mark stands. It depends only on what was so when the swing began, so it stays the same to its end. */
export function swing(l: Look): Blow {
  const r = l.rec; if (!r) return { clip: 'Strike' };
  // back over the recorded pictures to the one it began in. A tired arm is slower, so the act cannot tell
  const slot = l.body.slot, phase = (i: number) => { const a = i >= 0 && r.frames[i].tick >= l.body.born ? l.then(r.frames[i].tick) : undefined; return a && Math.floor(a[8] + .001) === ANIM.strike ? a[8] - ANIM.strike : -1; };
  let i = frameAt(r, l.tick), k = phase(i); for (let j = i - 1; j > i - 90; j--) { const q = phase(j); if (q < 0 || q > k) break; k = q; i = j; }
  const began = r.frames[i].tick, chained = phase(i - 1) >= 0, seen = indexOf(r).exchanges;
  let foes = 0, chops = 0, chop: Exchange | undefined, foe: Exchange | undefined;
  for (const e of seen) {
    if (e.tick > began + 5) break; if (e.from !== slot) continue;
    if (e.result === 'windup') { foes++; foe = e; } else if (e.result === 'chop') { chops++; chop = e; }
  }
  const me = l.then(began) ?? l.then(l.tick)!, mx = me[0], mz = me[2], foot = me[1] - l.size, turn = yaw(new Quaternion(me[3], me[4], me[5], me[6]));
  const off = (x: number, z: number) => { const dx = (x - mx) / l.size, dz = (z - mz) / l.size, c = Math.cos(turn), k = Math.sin(turn); return [dx * c - dz * k, dx * k + dz * c] as const; };
  if (foe && foe.tick > began - 6 || l.state === 'fight') {
    const aim = foe && foe.tick > began - 6 && where(r, r.bodies[foe.to], began) ? off(at[0], at[2]) : undefined;
    // on one who lies there the hammer goes all the way down
    if (aim && 1 - 2 * (at[3] ** 2 + at[5] ** 2) < .6) return { clip: 'StrikeLow', at: aim };
    return { clip: foes % 2 ? 'Strike' : 'Swipe', at: aim };
  }
  // at a wall: the nearest of it to the middle of him, low on rubble, up at a beam, else from the side
  const b = piece(r, noteAt(r, l.body.id, began + 2)?.reason) ?? (chop && began - chop.tick < 4 * HZ ? r.bodies[chop.to] : undefined);
  let h = 1, mark: Blow['at'];
  if (b && where(r, b, began)) {
    Q.set(at[3], at[4], at[5], at[6]).normalize(); C.set(at[0], at[1], at[2]); D.set(mx, foot + 1.15, mz).sub(C).applyQuaternion(Q.clone().invert());
    D.set(clamp(D.x, b.dims[0] / 2), clamp(D.y, b.dims[1] / 2), clamp(D.z, b.dims[2] / 2)).applyQuaternion(Q).add(C); h = (D.y - foot) / l.size; mark = off(D.x, D.z);
  }
  return { clip: h < .5 ? 'StrikeLow' : h > 1.4 ? 'WallHigh' : chops % 3 === 2 ? 'WallTop' : 'Wall', at: mark, wall: true, chained };
}
const clamp = (x: number, by: number) => Math.max(-by, Math.min(by, x));

const LEGS = (j: string) => /^(hip|knee|foot|toe)/.test(j);
/** Moves him so that the blow meets its mark, part of the way, with steps to it. */
function back(rig: ClipRig, { clip, at }: Blow, most: number, part: number) {
  const x = clamp(at![0] - MARK[clip][0], .3), z = clamp(at![1] - MARK[clip][1], most);
  rig.play('Walk', z * part * 1.3 * rig.seconds('Walk'), Math.min(1, Math.hypot(x, z) * 3) * Math.sin(Math.PI * part) ** 2, true, LEGS); rig.joints.pelvis.p.x += x * part; rig.joints.pelvis.p.z += z * part;
}
function move(rig: ClipRig, l: Look) {
  const fallen = l.dead || l.state === 'fallen';
  const blow = l.code === ANIM.strike && !fallen ? swing(l) : undefined;
  // what he struck last: a blow that killed goes on to its end, and at a wall he steps up again after it
  const was = !blow && !fallen && l.code === ANIM.move ? l.previous(60) : undefined, end = was?.code === ANIM.strike ? l.before(Math.floor(was.at) - 3) : undefined, last = end?.code === ANIM.strike ? swing(end) : undefined;
  const gone = steps(l), gaits = (l.state === 'retreat' ? RUNS : GAITS).map(g => ({ ...g, stride: l.walked / ((gone + (LEAD[g.clip] ?? 0)) || 1) || 1 }));
  usual(rig, l, { gaits, acts: blow ? { [ANIM.strike]: blow.clip } : { [ANIM.climb]: '', [ANIM.crawl]: '', [ANIM.capture]: '', [ANIM.carry]: 'Push', [ANIM.throw]: { clip: 'Push', by: 'time' }, [ANIM.strike]: last?.clip ?? 'Strike', [ANIM.cower]: l.state === 'retreat' ? 'Crouch' : { clip: 'Cover', by: 'time' } } });

  if (fallen || l.state === 'recovering') return;
  // He takes his stand so that the hammer ends at its mark. At a wall he steps back once and stays there from blow to blow.
  if (blow?.at) {
    if (!blow.wall) back(rig, blow, .32, smooth(l.phase / .35) * (1 - smooth((l.phase - .72) / .28)));
    else back(rig, blow, .5, blow.chained ? 1 : smooth(l.phase / .4));
  } else if (last?.wall && last.at && l.tick - was!.at < 24) back(rig, last, .5, 1 - smooth((l.tick - was!.at) / 24));
  if (l.code === ANIM.climb) rig.play('Climb', l.phase * CLIMB * rig.seconds('Climb'), 1, true);
  else if (l.code === ANIM.crawl) rig.play('Crawl', l.walked / .9 * rig.seconds('Crawl'), smooth(l.phase / .9), true);
  // everybody at the rope pulls together: see heaveAt
  else if (l.code === ANIM.capture) rig.play('Ring', l.tick / HZ * 5.8 / Math.PI / 2 * rig.seconds('Ring'), smooth((l.tick - (l.previous(30)?.at ?? -Infinity)) / 27), true);
  else if (l.state === 'wait' && !l.code) rig.play('Rest', l.time, smooth((l.tick - l.since) / HZ - 2) * (1 - smooth(l.speed * 5)), true);
}

export default { gaits: GAITS, move, finish: pullPost } satisfies Unit as Unit;

// Nobody in a fight is in one place in one tick and somewhere else in the next: small battles written by hand, drawn by the real painter with the real models.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { actorName } from '../src/game/view/cast.ts';
import { Painter } from '../src/game/view/painter.ts';
import type { PeopleArt } from '../src/game/view/people.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { ANIM, QP, QQ, QS, STRIDE, type BodyMeta, type Exchange } from '../src/sim/tune.ts';

// Load the shipped models the way the game does, with a blank picture for the texture.
const web = globalThis.fetch;
Object.assign(globalThis, {
  self: globalThis, ProgressEvent: globalThis.ProgressEvent ?? class {}, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }),
  window: globalThis,
  fetch: (r: Request | string, o?: RequestInit) => {
    const url = typeof r === 'string' ? r : r.url, name = /actors\/(\w+)\.glb/.exec(url)?.[1];
    return name ? Promise.resolve(new Response(readFileSync(new URL(`../public/actors/${name}.glb`, import.meta.url)))) : web(r, o);
  },
  Request: class extends Request { constructor(u: string | URL | Request, o?: RequestInit) { super(typeof u === 'string' && u[0] === '/' ? 'http://game' + u : u, o); } },
});

type Args = Parameters<PeopleArt['draw']>;
/** Somebody: what he is, and at each tick where he stands, which way he faces and what he does. */
interface Actor { type: BodyMeta['type']; side: 'home' | 'raid'; at(t: number): [x: number, z: number, yaw: number, code: number] }
const LONG = 200;
function battle(cast: Actor[], exchanges: Partial<Exchange>[] = []): Recording {
  const r = newRecording(1, { pieces: [], fastenings: [], units: [] } as never, { ...SCENARIOS.sandbox, terrain: [], moats: [], groups: [], impacts: [] }), q = new Quaternion(), up = new Vector3(0, 1, 0);
  r.bodies = cast.map((c, slot) => ({ slot, id: `${c.type}-${slot}`, parent: null, born: 0, died: Infinity, frame: false, cut: [false, false], kind: 'unit', dims: [.27, .6, .27], type: c.type, side: c.side }) as unknown as BodyMeta);
  for (let tick = 0; tick <= LONG; tick++) {
    const xf = new Int16Array(STRIDE * cast.length);
    cast.forEach((c, i) => { const [x, z, yaw, code] = c.at(tick); q.setFromAxisAngle(up, yaw); [x * QP, .87 * QP, z * QP, q.x * QQ, q.y * QQ, q.z * QQ, q.w * QQ, 0, code * QS / 2, 0].forEach((v, k) => { xf[i * STRIDE + k] = Math.round(v); }); });
    r.frames.push({ tick, n: cast.length, xf, exchanges: exchanges.filter(e => e.tick === tick) } as never);
  }
  r.ended = true; return r;
}
interface Seen { /** right hand, left hand, head */ at: Vector3[]; /** which way the chest is turned */ chest: number }
/** Plays it and hands over the first of the cast in each tick. */
async function watch(r: Recording, see: (s: Seen, t: number) => void) {
  const p = new Painter(), art = p.people, actors = art['actors'], draw = art.draw.bind(art), me = r.bodies[0].id; let now: Seen | undefined;
  for (const b of r.bodies) for (let s = 0; s < 1; s += .05) { const n = actorName(b.type as Args[0], s); if (n) await actors[n]['load'](n as string); }
  art.draw = (...a: Args) => {
    draw(...a); if (art.rehearsing || a[25] !== me) return;
    const actor = actors[actorName(a[0], a[8])!], row = (actor['n'] - 1) * actor['joints'], bone = (b: number) => new Matrix4().fromArray(actor['poses'].value.image.data as Float32Array, (row + b) * 16).multiply(actor['binds'][b].clone().invert());
    const e = bone(0).elements; now = { at: [new Vector3(0, -.255, 0).applyMatrix4(bone(3)), new Vector3(0, -.255, 0).applyMatrix4(bone(7)), new Vector3(0, .1, 0).applyMatrix4(bone(1))], chest: Math.atan2(e[8], e[10]) };
  };
  for (let tick = 0; tick < LONG; tick++) {
    now = undefined; p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never);
    if (now) see(now, tick);
  }
}
const turned = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

for (const type of ['guard', 'shield'] as const) test(`a ${type} shuffling along under arrows does not spin between the archer and the enemy before him`, async () => {
  // The archer is on his left, the enemy ahead. He is braced and on the move by turns, as the battle has it at a slow walk.
  const home = type === 'guard', r = battle([
    { type, side: home ? 'home' : 'raid', at: t => [0, t / 60 * .3, Math.PI / 2, (t / 15 | 0) % 2 ? ANIM.wall + .5 : ANIM.shield + .5] },
    { type: home ? 'orc' : 'guard', side: home ? 'raid' : 'home', at: t => [0, 1.4 + t / 60 * .3, Math.PI, ANIM.move] },
  ]);
  let old: Seen | undefined, hop = 0, spin = 0, seen = 0;
  await watch(r, (s, t) => { if (old && t > 40) { seen++; spin = Math.max(spin, turned(s.chest, old.chest)); s.at.forEach((v, i) => { hop = Math.max(hop, v.distanceTo(old!.at[i])); }); } old = s; });
  assert.ok(seen > 100); assert.ok(spin < .15, `the chest turns ${spin} rad in a tick`); assert.ok(hop < .12, `a hand jumps ${hop} m in a tick`);
});

test('a captain with the standard in his hand lets go of it bit by bit as an enemy comes up', async () => {
  const r = battle([{ type: 'captain', side: 'raid', at: t => [0, t / 60 * 1.6, 0, ANIM.move] }, { type: 'guard', side: 'home', at: t => [0, 9 - t / 60 * .8, Math.PI, ANIM.move] }]);
  let old: Seen | undefined, hop = 0, first: Vector3 | undefined, far = 0;
  await watch(r, (s, t) => { if (old && t > 30) hop = Math.max(hop, s.at[0].distanceTo(old.at[0])); if (t === 30) first = s.at[0]; if (first) far = Math.max(far, first.distanceTo(s.at[0])); old = s; });
  assert.ok(far > .3, 'he never takes his hand off the pole'); assert.ok(hop < .24, `his hand jumps ${hop} m in a tick`);
});

for (const type of ['crew', 'torch'] as const) test(`a ${type} carries the blow through that went home, though the battle ends it there`, async () => {
  const from = 60, lands = from + 38, r = battle([
    { type, side: 'raid', at: t => [0, 0, 0, t >= from && t < lands ? ANIM.strike + .55 * (t - from) / 38 : ANIM.move] }, { type: 'mason', side: 'home', at: () => [0, 1.2, Math.PI, ANIM.move] },
  ], [{ tick: from, from: 0, to: 1, bash: false, result: 'windup', pos: [0, 1, .6] }, { tick: lands, from: 0, to: 1, bash: false, result: 'hit', pos: [0, 1, .6] }]);
  let old: Seen | undefined, hop = 0, low = 9;
  await watch(r, (s, t) => { if (old && t >= lands - 1 && t < lands + 40) { hop = Math.max(hop, s.at[0].distanceTo(old.at[0]), s.at[1].distanceTo(old.at[1])); } if (t >= lands && t < lands + 12) low = Math.min(low, s.at[0].z); old = s; });
  assert.ok(low > .1, `his hand is back at ${low} m a moment after the blow`); assert.ok(hop < .24, `a hand jumps ${hop} m in a tick`);
});

// The grappler's crawl and the throw of her hook, as they are drawn. The way over the edge of a wall is in foot-acts.test.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { pen } from '../src/game/view/batch.ts';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
import { ANIM } from '../src/sim/tune.ts';

const web = globalThis.fetch;
Object.assign(globalThis, {
  self: globalThis, ProgressEvent: globalThis.ProgressEvent ?? class {}, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }), window: globalThis,
  fetch: (r: Request | string, o?: RequestInit) => { const url = typeof r === 'string' ? r : r.url, name = /actors\/(\w+)\.glb/.exec(url)?.[1]; return name ? Promise.resolve(new Response(readFileSync(new URL(`../public/actors/${name}.glb`, import.meta.url)))) : web(r, o); },
  Request: class extends Request { constructor(u: string | URL | Request, o?: RequestInit) { super(typeof u === 'string' && u[0] === '/' ? 'http://game' + u : u, o); } },
});
type Seen = Record<'head' | 'hips' | 'elbowR' | 'elbowL' | 'handR' | 'handL' | 'ankleR' | 'ankleL', Vector3> & { hook?: Vector3 };
/** Draws her tick by tick: which act, how far into it and how fast she goes. */
async function drawn(from: number, to: number, at: (t: number) => [code: number, p: number, speed: number, z: number]) {
  const art = new PeopleArt(), actor = (art['actors'] as never as Record<string, { load(n: string): Promise<void>; bone: Function; shin: Function; elbow: Function }>).stealthGrappler, seen: Seen[] = []; await actor.load('stealthGrappler');
  let now = {} as Seen; const p = (m: Matrix4, y = 0) => new Vector3(0, y, 0).applyMatrix4(m), { bone, shin, elbow } = actor, put = art['put'];
  actor.bone = function (i: number, m: Matrix4, ...x: unknown[]) { if (i === 0) now.hips = p(m); if (i === 1) now.head = p(m, .1); return bone.call(this, i, m, ...x); };
  actor.shin = function (r: boolean, m: Matrix4, ...x: unknown[]) { now[r ? 'ankleR' : 'ankleL'] = p(m, -.333); return shin.call(this, r, m, ...x); };
  actor.elbow = function (r: boolean, m: Matrix4, ...x: unknown[]) { now[r ? 'elbowR' : 'elbowL'] = p(m); now[r ? 'handR' : 'handL'] = p(m, -.255); return elbow.call(this, r, m, ...x); };
  art['put'] = function (this: PeopleArt, s: string, m: Matrix4, ...x: unknown[]) { if (s === 'hook') now.hook = p(m); return (put as Function).call(this, s, m, ...x); } as never;
  const walk = newWalk(), m = new Matrix4(); for (let t = from; t < to; t++) { const [code, u, speed, z] = at(t); now = {} as Seen; walk.d = z; for (const x of art.all) x.begin(); pen.reset(); art.draw('stealthGrappler', m.makeTranslation(0, 0, z), code, u, speed, walk, t / 60, 1 / 60, .41, 1, 0, 0, 1, [], t); seen[t] = now; } return seen;
}
const crawl = (t: number): [number, number, number, number] => [ANIM.wall, 0, 1, t / 60], cast = (t: number): [number, number, number, number] => [ANIM.roof, Math.min(.999, t / 84), 0, 0];

test('she crawls flat on the ground, on her elbows, and what bears her stays where it is put', async () => {
  const seen = (await drawn(1, 240, crawl)).slice(90); let slid = 0, rests = 0;
  for (const s of seen) { assert.ok(s.hips.y < .25 && s.head.y < .5, `hips ${s.hips.y.toFixed(2)}, head ${s.head.y.toFixed(2)} up`); assert.ok(Math.min(s.elbowR.y, s.elbowL.y) < .1 && s.elbowR.y > -.02 && s.elbowL.y > -.02, `elbows ${s.elbowR.y.toFixed(2)} and ${s.elbowL.y.toFixed(2)} up`); }
  for (const part of ['elbowR', 'elbowL', 'ankleR', 'ankleL'] as const) for (let i = 1; i < seen.length; i++) { const by = seen[i][part].z - seen[i - 1][part].z; if (Math.abs(by) < .006) { rests++; slid += Math.abs(by); } }
  assert.ok(rests / seen.length / 4 > .45, `they rest ${(100 * rests / seen.length / 4).toFixed()} % of the time`); assert.ok(slid / rests < .0025, `and slide ${(1000 * slid / rests).toFixed(1)} mm a tick`);
});
test('the hook goes round beside her, faster and faster, and leaves her stretched arm upwards at .55 while both boots stand', async () => {
  const seen = await drawn(1, 84, cast), at = Math.floor(.55 * 84), round: number[] = []; let turned = 0;
  for (let t = 20; t <= at; t++) { const s = seen[t], d = s.hook!.clone().sub(s.handR), a = Math.atan2(d.z, -d.y); if (round.length) { const by = Math.atan2(Math.sin(a - round.at(-1)!), Math.cos(a - round.at(-1)!)); assert.ok(by > -.02, `the hook goes back by ${-by.toFixed(2)} at ${t}`); turned += by; } round.push(a); }
  assert.ok(turned > 6.5, `it goes round ${turned.toFixed(1)}`); const s = seen[at], rises = s.handR.y - seen[at - 4].handR.y; assert.ok(s.hook!.y > s.handR.y + .05 && s.hook!.z > s.handR.z + .2, 'it is on its way up and ahead');
  assert.ok(rises > .3 && s.handR.y > 1.3, `the hand is ${s.handR.y.toFixed(2)} up and has come ${rises.toFixed(2)}`); assert.ok(seen[at - 14].handR.y < 1, 'from the hip'); assert.equal(seen[at + 1].hook, undefined);
  for (const boot of ['ankleR', 'ankleL'] as const) for (let t = 22; t < 62; t++) { const by = Math.hypot(seen[t][boot].x - seen[t - 1][boot].x, seen[t][boot].z - seen[t - 1][boot].z); assert.ok(by < (boot === 'ankleR' ? .02 : .004), `${boot} slides ${by.toFixed(3)} at ${t}`); }
});
test('a jump into the crawl or the throw shows what playing up to it shows', async () => {
  for (const [what, from, at] of [[crawl, 200, 1], [cast, 46, 1], [cast, 60, 1]] as const) {
    const played = (await drawn(at, from + 1, what))[from], cold = (await drawn(from, from + 1, what))[from]; for (const k of Object.keys(cold) as (keyof Seen)[]) { const off = cold[k]!.distanceTo(played[k]!); assert.ok(off < .02, `${k} is ${off.toFixed(3)} off at ${from}`); }
  }
});

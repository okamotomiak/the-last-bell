// The crossbowman behind his standing shield: how long he takes from bolt to bolt, what the shield stops, and how he is drawn winding the string back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { pen } from '../src/game/view/batch.ts';
import { actorName } from '../src/game/view/cast.ts';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
import { WINDLASS } from '../src/game/view/pavise.ts';
import { atCranks, WINDING } from '../src/game/view/shooting.ts';
import { ANIM } from '../src/sim/tune.ts';
import { board, through } from '../src/sim/shields.ts';
import { loosed, RELOAD, reload, SPAN, WINDS } from '../src/sim/spanning.ts';
import type { Person, Units } from '../src/sim/units.ts';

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
const art = new PeopleArt(), actors = art['actors'], SEED = .3;
type Kind = Parameters<PeopleArt['draw']>[0];
for (const kind of ['crossbow'] as Kind[]) { const name = actorName(kind, SEED)!; await actors[name]['load'](name as string); }

const bone = (kind: Kind, i: number) => { const a = actors[actorName(kind, SEED)!]; return new Matrix4().fromArray(a['poses'].value.image.data as Float32Array, i * 16).multiply(a['binds'][i].clone().invert()); };
const palm = (kind: Kind, right: boolean) => new Vector3(0, -.255, 0).applyMatrix4(bone(kind, right ? 3 : 7));
function item(name: string, i = 0) { const b = art['b'][name as 'bow'], m = new Matrix4(); if (b.n <= i) return; b.mesh.getMatrixAt(i, m); return m; }
const on = (m: Matrix4, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);

test('he needs twice as long as before from bolt to bolt, and goes on where he stopped', () => {
  const sim = { tick: 0, T: { fireRate: 1 } }, us = { sim, haste: () => 1, root() {} } as unknown as Units, u = { type: 'crossbow', mem: {} } as unknown as Person;
  assert.equal(reload(us, u), false, 'he comes with a bolt in the groove'); assert.ok(RELOAD > 8 && RELOAD < 9);
  const left = (rest: number) => { loosed(us, u); let n = 0; while (sim.tick++, reload(us, u)) { n++; if (n === 300) sim.tick += rest; assert.ok(n < 1000); } return n; };
  // the bolt leaves at 55% of a shot, which starts again once he is loaded
  const once = left(0); assert.ok(Math.abs(once / 60 + .55 * SPAN.aim - RELOAD) < .1, `${once} ticks`); assert.ok(Math.abs(left(600) - once) < 2, 'a pause in the winding costs him nothing');
  loosed(us, u); sim.tick += 60; reload(us, u); assert.equal(u.pose, WINDS);
});

test('the shield covers him from the front, not from the side, and not when he walks', () => {
  const shot = (deg: number, y: number, walks = false) => { const a = deg * Math.PI / 180, p: [number, number, number] = [Math.sin(a) * 5, y, Math.cos(a) * 5]; return through(p, [-p[0], 0, -p[2]], board('crossbow', WINDS, 0, 0, 0, 0, 0.5, walks)!) !== null; };
  for (const y of [.2, .6, 1, 1.2]) { assert.ok(shot(0, y)); assert.ok(shot(20, y)); assert.ok(!shot(70, y)); assert.ok(!shot(180, y)); }
  assert.ok(!shot(0, 1.5), 'he shoots over it'); assert.ok(!shot(0, .3, true) && shot(180, 1, true), 'on his back');
});

test('he winds with both hands on the cranks, the nose of the bow on the ground, and nothing jumps', () => {
  const walk = newWalk(), shot = SPAN.aim * SPAN.kick * 60, wind = SPAN.wind * 60, last: Record<string, Vector3> = {}, far: Record<string, number> = {}; let wound = 0, back = 0;
  for (let t = 0; t < shot + wind + 60; t++) {
    const p = (t - shot) / wind, winds = p >= 0 && p < 1; for (const b of art.all) b.begin(); pen.reset();
    art.draw('crossbow', new Matrix4(), t < shot ? ANIM.shoot : winds ? WINDS : ANIM.shoot, t < shot ? t / (SPAN.aim * 60) : winds ? p : (p - 1) * wind / (SPAN.aim * 60), 0, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t + 1);
    const stock = item('crossbow')!, cranks = item('cranks')!, hands = [palm('crossbow', true), palm('crossbow', false)]; assert.ok(item('pavise') && item('prop') && item('windlass'));
    for (const [n, at] of [['stock', on(stock, 0, 0, 0)], ['right hand', hands[0]], ['left hand', hands[1]], ['windlass', on(cranks, 0, 0, 0)]] as const) { if (t > 3 && last[n]) far[n] = Math.max(far[n] ?? 0, at.distanceTo(last[n])); last[n] = at; }
    if (!winds || atCranks(p) < 1 || p > WINDING[1]) continue;
    wound++; for (const s of [-1, 1]) { const d = hands[s < 0 ? 0 : 1].distanceTo(on(cranks, s * WINDLASS.handle, 0, -s * WINDLASS.crank)); assert.ok(p < .16 || d < .07, `${s < 0 ? 'right' : 'left'} hand is ${d} from its crank at ${p}`); }
    if (p > .2) { const y = on(stock, 0, 0, .62).y; assert.ok(Math.abs(y) < .06, `the nose is at ${y}`); back = Math.max(back, bone('crossbow', 0).elements[13]); }
  }
  assert.ok(wound > 150 && back < .75, `hips at ${back}`);
  if (process.env.SHOW) console.log(far, wound, back);
  for (const [what, d] of Object.entries(far)) assert.ok(d < .12, `${what} jumps ${d}`);
});

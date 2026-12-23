import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { actorName } from '../src/game/view/cast.ts';
import { Painter } from '../src/game/view/painter.ts';
import { TP } from '../src/game/view/people.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { QQ, STRIDE } from '../src/sim/tune.ts';
import { D } from './designs.ts';
import { RAPIER } from './lab.ts';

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
/** One of ours against one of theirs who walks in, as the battle records it. */
function fight(kind: 'guard' | 'knight') {
  const bp = D('sandbox', []);
  bp.seed = 2;
  bp.units = [{ id: kind + '-1', kind, x: 0, y: 0, z: -.6, yaw: 0 }];
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 }, sim = new Simulation(RAPIER, bp, sc, {});
  try {
    for (let i = 0; i < 320; i++) { if (i === 92) sim.units.recruit('footman', 0, .55); sim.step(); }
    const { bodies, events, wounds, frames } = sim.drain();
    return Object.assign(newRecording(1, bp, sc), { bodies, events, wounds, frames });
  } finally { sim.free(); }
}
async function stage(r: Recording) {
  const p = new Painter(), actors = p.people['actors'] as unknown as Record<string, { load(n: string): Promise<unknown> }>;
  for (const name of ['guard', 'knight', 'footman', 'veteran']) await actors[name]?.load(name);
  return { p, draw: (tick: number) => p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null }), of: (id: string) => p['walks'].get(r.bodies.findIndex(b => b.id === id))! };
}

test('after a blow that goes home the weight comes back over a quarter of a second or more', async () => {
  const r = fight('knight'), s = await stage(r);
  const hit = indexOf(r).exchanges.filter(e => r.bodies[e.from].id === 'knight-1' && e.result === 'hit').at(-1)!, lean: number[] = [];
  for (let t = hit.tick - 40; t <= hit.tick + 45; t++) { s.draw(t); lean[t - hit.tick] = s.of('knight-1').pose[TP]; }
  const left = (t: number) => (lean[t] - lean[45]) / (lean[0] - lean[45]);
  assert.ok(lean[0] - lean[45] > .1 && left(5) > .72 && left(28) < .25, `of the lean ${left(5)} is left after 5 ticks and ${left(28)} after 28`);
  s.p.dispose();
});

test('someone told to face the other way comes round at a pace the feet can keep', async () => {
  const r = fight('guard'), s = await stage(r), slot = r.bodies.findIndex(b => b.id === 'guard-1');
  for (const f of r.frames) if (f.tick >= 60 && f.tick < 92) [0, QQ, 0, 0].forEach((v, i) => { f.xf[slot * STRIDE + 3 + i] = v; });
  let was = NaN, fast = 0, round = 0;
  for (let t = 40; t < 90; t++) {
    s.draw(t);
    const w = s.of('guard-1'), yaw = w.yaw + w.behind, by = Math.abs(Math.atan2(Math.sin(yaw - was), Math.cos(yaw - was)));
    if (by > 0) { fast = Math.max(fast, by); round += by; }
    was = yaw;
  }
  assert.ok(round > 3 && fast < .16, `came round ${round}, at most ${fast} in a tick`);
  s.p.dispose();
});

test('in close the spear is held almost level', async () => {
  const r = fight('guard'), s = await stage(r), slot = r.bodies.findIndex(b => b.id === 'guard-1'), b = s.p.people['b'], spear = new Matrix4(), tip = new Vector3(), butt = new Vector3();
  let n = 0, steep = 0;
  for (let t = 100; t < 319; t++) {
    s.draw(t);
    const d = s.p['duels'].get(slot);
    if (t < 150 || !d || d.gap > 1.4 || d.ready < .95) continue;
    b.spear.mesh.getMatrixAt(0, spear);
    tip.set(0, 0, 1.4).applyMatrix4(spear); butt.set(0, 0, -.7).applyMatrix4(spear);
    n++; steep += Math.asin((tip.y - butt.y) / 2.1);
  }
  assert.ok(n > 100 && steep / n < .39, `the shaft slopes ${steep / n} over ${n} ticks`);
  s.p.dispose();
});

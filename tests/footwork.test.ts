import { ORCS } from '../src/game/view/cast.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { Painter } from '../src/game/view/painter.ts';
import { HY, OZ } from '../src/game/view/people.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { ANIM } from '../src/sim/tune.ts';
import { D } from './designs.ts';
import { RAPIER } from './lab.ts';
import { Matrix4, Vector3 } from 'three';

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
function fight(kind: 'guard' | 'knight', foe: 'footman' | 'zombie' | 'shield' | 'orc' | 'troll', ticks = 420, z = .55) {
  const bp = D('sandbox', []);
  bp.seed = 2;
  bp.units = [{ id: kind + '-1', kind, x: 0, y: 0, z: -.6, yaw: 0 }];
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 }, sim = new Simulation(RAPIER, bp, sc, {});
  try {
    for (let i = 0; i < ticks; i++) { if (i === 92) sim.units.recruit(foe, 0, z); sim.step(); }
    return Object.assign(newRecording(1, bp, sc), sim.drain()) as Recording;
  } finally { sim.free(); }
}

/** Paints a recording with the real models, whose boots are held to the ground. */
async function stage(r: Recording) {
  const p = new Painter(), art = p.people, folk = new Map<string, { at: number[]; code: number; t: number }>(), draw = art.draw.bind(art);
  for (const a of ['guard', 'knight', 'footman', 'shield', ...ORCS, 'zombie', 'troll'] as const) await art['actors'][a]['load'](a);
  art.draw = ((...a: Parameters<typeof draw>) => { draw(...a); if (!art.rehearsing) folk.set(a[0], { at: [...a[1].elements], code: a[2], t: a[3] }); }) as typeof draw;
  const at = (tick: number) => { folk.clear(); p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null }); };
  /** How far along the way they face the front boot, the back boot and the hips are. */
  const along = (who: string) => { const w = p['walks'].get(r.bodies.findIndex(b => b.type === who))!, e = folk.get(who)!.at, on = (x: number, z: number) => x * e[8] + z * e[10]; return [on(w.feet[1].x, w.feet[1].z), on(w.feet[0].x, w.feet[0].z), on(e[12], e[14]) + w.pose[OZ]]; };
  return { p, folk, at, along };
}

test('a blow is stepped into: the front boot goes ahead, the hips after it, and the back boot drives', async () => {
  const all = [0, 0]; let sorts = 0;
  for (const [kind, foe] of [['guard', 'footman'], ['knight', 'footman'], ['guard', 'orc'], ['guard', 'shield'], ['guard', 'zombie']] as const) for (const who of [kind, foe]) {
    const r = fight(kind, foe, 900), s = await stage(r), went = [0, 0, 0]; let n = 0;
    const blows = indexOf(r).exchanges.filter(e => e.result !== 'windup' && r.bodies[e.from].type === who).slice(0, 6);
    for (let t = 60, i = 0, low = [9, 9, 9], on = false; i < blows.length && t < 900; t++) {
      s.at(t); const g = s.folk.get(who); if (!g) continue;
      // from the furthest back while the blow is drawn to where they are just after it lands
      if (g.code === ANIM.strike && g.t > .1 && g.t < .5) { s.along(who).forEach((v, k) => { low[k] = on ? Math.min(low[k], v) : v; }); on = true; }
      if (t === blows[i].tick + 3) { if (on && s.folk.get(who)) { s.along(who).forEach((v, k) => { went[k] += v - low[k]; }); n++; } on = false; i++; }
    }
    const said = `${who} on ${who === kind ? foe : kind}: front boot ${(went[0] / n).toFixed(3)}, back ${(went[1] / n).toFixed(3)}, hips ${(went[2] / n).toFixed(3)} m over ${n} blows`;
    if (process.env.SHOW) console.log(said);
    assert.ok(n, said); sorts++; all[0] += went[0] / n; all[1] += went[2] / n;
    s.p.dispose();
  }
  const said = `front boot ${(all[0] / sorts).toFixed(3)}, hips ${(all[1] / sorts).toFixed(3)} m ahead on average`;
  assert.ok(all[0] / sorts > .2 && all[1] / sorts > .12, said);
});

test('a boot that is set somewhere else in a fight is lifted off the ground, not pushed over it', async () => {
  let slid = 0, n = 0;
  for (const [kind, foe] of [['guard', 'footman'], ['knight', 'footman'], ['guard', 'shield']] as const) {
    const r = fight(kind, foe, 700), s = await stage(r), boots = [new Matrix4(), new Matrix4()], was = [new Vector3(NaN), new Vector3(NaN)], v = new Vector3();
    for (const a of [kind, foe]) { const actor = s.p.people['actors'][a], set = actor.set.bind(actor); actor.set = (i: number, m: Matrix4, b: number) => { if (i === 14 || i === 15) boots[i - 14].copy(m); set(i, m, b); }; }
    const draw = s.p.people.draw.bind(s.p.people), who = kind;
    s.p.people.draw = ((...a: Parameters<typeof draw>) => {
      draw(...a); if (a[0] !== who || s.p.people.rehearsing) return;
      // the ball of each boot, while it is within a finger's breadth of where it stands
      boots.forEach((m, i) => { v.set(0, -.418, .125).applyMatrix4(m); const by = Math.hypot(v.x - was[i].x, v.z - was[i].z); if (a[14]! > 200 && v.y - a[1].elements[13] < .045 && by < .3) { slid += by; n++; } was[i].copy(v); });
    }) as typeof draw;
    for (let t = 150; t < 699; t++) s.at(t);
    s.p.dispose();
  }
  if (process.env.SHOW) console.log('slip', slid / n * 6000);
  assert.ok(n > 500 && slid / n * 60 < .042, `boots slide ${(slid / n * 6000).toFixed(1)} cm a second over the ground`);
});

test('a bowman riding a Dornak rides low, over his own boots and not out ahead of them', async () => {
  const bp = D('sandbox', []); bp.seed = 2; bp.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -9, yaw: 0 }];
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 }, sim = new Simulation(RAPIER, bp, sc, {}); let r: Recording;
  try { sim.units.recruit('dornak', 0, 14); for (let i = 0; i < 480; i++) sim.step(); r = Object.assign(newRecording(1, bp, sc), sim.drain()) as Recording; } finally { sim.free(); }
  const s = await stage(r); await s.p.people['actors'].bowman['load']('bowman'); s.at(150); for (let i = 0; i < 200 && !s.p.dornaks['base']; i++) await new Promise(f => setTimeout(f, 20));
  const slot = r.bodies.findLastIndex(b => b.type === 'bowman'); let sum = 0, low = 0, n = 0;
  for (let t = 200; t < 460; t += 2) { s.at(t); if (!s.folk.has('bowman')) continue; const w = s.p['walks'].get(slot)!, f = w.feet, e = s.folk.get('bowman')!.at; sum += (e[12] - (f[0].x + f[1].x) / 2) * e[8] + (e[14] - (f[0].z + f[1].z) / 2) * e[10]; low += w.stance.hips + w.pose[HY]; n++; }
  if (process.env.SHOW) console.log('hips ahead', (sum / n).toFixed(3), 'low', (low / n).toFixed(3)); assert.ok(n > 60); assert.ok(low / n < -.07, `his hips are only ${(-low / n).toFixed(3)} m down`); assert.ok(sum / n < 0, `his hips are ${(sum / n).toFixed(2)} m ahead of his boots`); s.p.dispose();
});

test('a troll sweeps from two boots that stand: neither leaves its spot from just before the club lands until it is well past', async () => {
  const r = fight('guard', 'troll', 900), s = await stage(r), id = r.bodies.findIndex(b => b.type === 'troll'), blows = indexOf(r).exchanges.filter(e => e.result !== 'windup' && e.from === id).slice(0, 4); let most = 0, n = 0;
  for (const e of blows) {
    if (s.folk.get('troll')?.code === ANIM.down) break; for (let t = e.tick - 60; t < e.tick; t++) s.at(t); if (s.folk.get('troll')?.code !== ANIM.sweep) continue;
    const at = () => s.p['walks'].get(id)!.feet.map(f => [f.x, f.z, f.step]), from = at(); n++;
    for (let t = e.tick; t <= e.tick + 14; t++) { s.at(t); at().forEach((f, i) => { most = Math.max(most, Math.hypot(f[0] - from[i][0], f[1] - from[i][1])); assert.ok(!f[2] || t < e.tick + 3, `${i ? 'left' : 'right'} boot in the air ${t - e.tick} ticks after the blow`); }); }
  }
  assert.ok(n > 1, `${n} sweeps`); assert.ok(most < .12, `a boot goes ${most.toFixed(2)} m`);
});

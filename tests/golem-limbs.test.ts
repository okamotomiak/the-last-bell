import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { RAPIER, D, yard, posts, man, Simulation } from './people.lab.ts';
import { ACT, CONTACT, CRAWL, GOLEM_POSE, HAUL, PLANT, CRUMBLES, SPARED, crawls, partAt } from '../src/sim/golem.ts';
import { armsLeft, effects, legsLeft, lost, readScars, woundText, type Limb, type Scar } from '../src/sim/wounds.ts';
import type { V3 } from '../src/sim/model.ts';
import type { Person } from '../src/sim/units.ts';
import { bodyChart } from '../src/game/condition.ts';
import { frameAt, indexOf, newRecording, pose, POSE, type Recording } from '../src/game/recording.ts';
import { loader } from '../src/game/view/gltf.ts';
import { Golems, type Told } from '../src/game/view/golem.ts';
import { golemScene } from '../src/game/view/golemScene.ts';
import { CATCH, FLUNG } from '../src/game/view/golemLimbs.ts';
import { BEND, HAND, REST, THUMB } from '../src/game/view/golemHands.ts';
import { Painter } from '../src/game/view/painter.ts';
import { Show } from '../src/game/view/show.ts';
import { tickOf } from '../src/game/view/types.ts';

const settle = (s: Simulation, n = 95) => { for (let i = 0; i < n; i++) s.step(); };
const bring = (s: Simulation, x: number, z: number) => { const g = s.units.recruit('golem', x, z); g.act = undefined; g.yaw = Math.PI; return g; };
const field = (f: (s: Simulation, g: Person) => void, bp = D('timber', [])) => { const s = new Simulation(RAPIER, bp, yard([])); try { settle(s); f(s, bring(s, 0, 8)); } finally { s.free(); } };
/** Takes a limb off with a blow of its own. */
const cut = (s: Simulation, g: Person, limb: Limb, dir: V3 = [0, 0, 1]) => {
  const arm = limb.startsWith('arm'), low = crawls(g), side = (limb.endsWith('L') ? 1 : -1) * (arm ? low ? 1.9 : 1.75 : low ? .65 : 1.05), fore = low ? arm ? .7 : -1.4 : 0, sn = Math.sin(g.yaw), cs = Math.cos(g.yaw), at: V3 = [g.x + cs * side + sn * fore, s.units.feet(g) + (low ? arm ? 1 : .45 : arm ? 2.8 : 1), g.z - sn * side + cs * fore];
  s.units.batter(g, 1, 'x', 'Hit', 'blow', at, dir, 5000, `stone-${limb}`);
};
const throwAt = (s: Simulation, g: Person, x: number, y: number, kg: number, pace: number) => { s.boulder([g.x + x, y, g.z - 4], [0, 1, pace], kg, 'home'); settle(s, 40); };

test('a heavy stone takes the limb nearest to where it lands, and the same throw takes the same limb', () => {
  for (const [x, y, limb] of [[1.3, 3, 'armR'], [1.9, 2.6, 'armR'], [-1.6, 3, 'armL'], [1.1, 1, 'legR'], [-1.1, 1, 'legL']] as const) field((s, g) => { throwAt(s, g, x, y, 140, 14); assert.deepEqual(g.wounds.filter(w => w.off).map(w => w.part), [limb]); });
  for (const x of [0, .4, .7]) field((s, g) => { throwAt(s, g, x, 3, 140, 14); assert.ok(g.hp < g.maxHp); assert.equal(g.wounds.filter(w => w.off).length, 0, `the chest only hurts, at ${x} m`); });
  field((s, g) => { throwAt(s, g, 3.2, 3, 140, 14); assert.equal(g.hp, g.maxHp, 'past the arm is a miss'); });
});
test('one bolt cracks an arm, the second breaks it off, and a bolt never counts twice', () => field((s, g) => {
  const at: V3 = [g.x + 1.75, 2.8, g.z], shot = (thing: string) => s.units.batter(g, 1, 'ballista-1', 'Hit', 'bolt', at, [0, 0, 38], 855, thing);
  shot('bolt-1'); shot('bolt-1'); assert.ok(!lost(g.wounds, 'armR')); shot('bolt-2'); assert.ok(lost(g.wounds, 'armR'));
}));
test('arrows, crossbows, blades, spikes, fire and its own rubble never take a limb', () => field((s, g) => {
  g.hp = g.maxHp = 1e6; for (const how of ['arrow', 'bolt', 'cut', 'spike', 'burn'] as const) for (let i = 0; i < 40; i++) s.units.hurt(g, 2, 'x', 'Hit', how, 'armL');
  for (let i = 0; i < 40; i++) s.units.batter(g, 1, 'x', 'Hit', 'blow', [g.x + 1.75, 2.8, g.z], [0, 0, 1], 440, `small-${i}`);
  assert.equal(g.wounds.filter(w => w.off).length, 0);
}));
test('what a trap brings is judged by its force, not its name', () => {
  // a dropped load, made of the same pieces a player builds with
  for (const [r, off] of [[.24, true], [.06, false]] as const) field((s, g) => {
    const b = s.make('load-1', '', 'log', [r, r * 6, r], [g.x + 1.6, 7, g.z + .3], [0, 0, 0, 1], false, { side: 'home' }); s.rigged = x => x === b; const kg = b.rb.mass(); b.rb.setLinvel({ x: 0, y: -7, z: 0 }, true); settle(s, 60);
    assert.equal(g.wounds.some(w => w.off), off, `${kg.toFixed(0)} kg: ${JSON.stringify(g.wounds)}`);
  });
});
test('a beam swung across at knee height takes a leg, and at chest height only hurts', () => {
  for (const [y, off] of [[.95, 'leg'], [3, '']] as const) field((s, g) => {
    const b = s.make('beam-1', '', 'board', [3, .3, .3], [g.x, y, g.z - 2], [0, 0, 0, 1], false, { side: 'home' }); s.rigged = x => x === b; (s as unknown as { hanging: Set<string> }).hanging.add(b.id); b.rb.setGravityScale(0, true); b.rb.setLinvel({ x: 0, y: 0, z: 1600 / b.rb.mass() }, true); settle(s, 90);
    const gone = g.wounds.filter(w => w.off).map(w => w.part.slice(0, 3)); assert.ok(g.hp < g.maxHp); if (off) assert.deepEqual(gone, [off]); else assert.ok(!gone.includes('leg'), gone.join());
  });
});
test('with one arm it still strikes, with less behind it, and never slams the ground', () => {
  const seen = (limbs: Limb[]) => { const acts = new Set<string>(); let hurt = 0; const bp = D('timber', []); for (const x of [-1, 0, 1]) man(bp, 'knight', x, 1); field((s, g) => { for (const l of limbs) cut(s, g, l); g.hp = g.maxHp = 1e5; for (const u of s.units.home) u.hp = u.maxHp = 1e4; for (let i = 0; i < 2400; i++) { s.step(); if (g.act) acts.add(g.act.kind); } hurt = s.units.home.reduce((n, u) => n + u.maxHp - u.hp, 0); }, bp); return { acts, hurt }; };
  const whole = seen([]), one = seen(['armL']), none = seen(['armL', 'armR']);
  assert.ok(whole.acts.has('quake')); assert.ok(one.acts.has('strike') && !one.acts.has('quake'), [...one.acts].join());
  assert.ok(none.acts.has('stamp') || none.acts.has('barge')); assert.ok(!none.acts.has('strike') && !none.acts.has('quake'));
  assert.ok(whole.hurt > one.hurt && one.hurt > none.hurt && none.hurt > 0, [whole.hurt, one.hurt, none.hurt].map(x => x.toFixed(1)).join(' > '));
});
test('without a leg it crashes down on whoever is in front, then hauls itself on in pulls', () => {
  const bp = man(D('timber', []), 'knight', 0, 6); field((s, g) => {
    const k = s.units.home[0], hp = k.hp; k.b.rb.setTranslation({ x: g.x, y: k.y, z: g.z - 1.8 }, true); s.step(); cut(s, g, 'legL'); assert.equal(g.act?.kind, 'crash'); settle(s, ACT.crash * CONTACT.crash + 4); assert.ok(k.hp < hp, 'whoever stood there is hurt');
    settle(s, ACT.crash); for (const u of s.units.home) s.units.hurt(u, 99, 'x', 'Out'); settle(s, 5); assert.ok(crawls(g));
    settle(s, 120); let still = 0, moved = 0, codes = 0; const z0 = g.z, n = 6 * HAUL; for (let i = 0; i < n; i++) { const z = g.z; s.step(); if (g.pose === CRAWL) codes++; if (Math.abs(g.z - z) < .001) still++; else moved++; }
    const pace = (z0 - g.z) / n * 60; assert.ok(pace > .2 && pace < .75, `pace ${pace.toFixed(2)}`); assert.ok(codes > n * .8); assert.ok(still > n * .2, 'it stops while a fist reaches out');
    assert.ok(g.b.col.halfHeight() * 2 + g.r * 2 < 2.4, 'shots over its back miss');
  }, bp);
});
test('losing a second limb on the way down does not stop the fall', () => {
  for (const wait of [10, 40]) for (const next of ['armL', 'legR'] as Limb[]) field((s, g) => {
    g.hp = g.maxHp = 100; cut(s, g, 'legL'); settle(s, wait); cut(s, g, next); settle(s, ACT.crash + 60); const what = `${next} after ${wait}`;
    assert.equal(s.drain().events.filter(e => e.type === 'slam' && /crashed down/.test(e.observed)).length, 1, what); assert.ok(g.b.col.halfHeight() * 2 + g.r * 2 < 2.4, `${what}: ${(g.b.col.halfHeight() * 2 + g.r * 2).toFixed(2)} m tall`);
  });
});
test('the blow that breaks a limb leaves it the strength to go on without', () => field((s, g) => {
  g.hp = SPARED + 1; cut(s, g, 'legL'); assert.ok(g.hp >= SPARED, `${g.hp}`); g.hp = 2; cut(s, g, 'armL'); assert.ok(g.hp > 0 && g.hp < 2, 'but gives none back');
}));
test('too many limbs gone and it is finished, through the ordinary collapse', () => {
  for (const limbs of [['armL', 'armR', 'legL'], ['legL', 'legR', 'armR']] as Limb[][]) field((s, g) => { for (const l of limbs.slice(0, 2)) { cut(s, g, l); g.hp = g.maxHp; settle(s, 5); assert.notEqual(g.state, 'down'); } cut(s, g, limbs[2]); settle(s, 3); assert.equal(g.state, 'down'); });
  field((s, g) => { cut(s, g, 'legL'); cut(s, g, 'legR'); settle(s, 5); assert.notEqual(g.state, 'down', 'two arms still drag it'); });
});
test('the limb is one heavy body that flies along the blow, lands and stays', () => field((s, g) => {
  cut(s, g, 'armL', [0, 0, 20]); s.step(); const b = s.body(`limb-armL-${g.id}`)!, z = s.pos(b)[2]; assert.ok(b.rb.mass() > 250); settle(s, 180);
  const p = s.pos(b); assert.ok(p[2] - z > 1, `flew ${(p[2] - z).toFixed(1)}`); assert.ok(p[1] < 1); assert.ok(!b.gone); assert.ok(!lost(g.wounds, 'legL'));
}));
test('a limb that is gone cannot be hit, and a save remembers it', () => field((s, g) => {
  cut(s, g, 'armR'); assert.notEqual(partAt(s.units, g, [g.x + 1.75, 2.8, g.z]), 'armR');
  const kept = readScars(JSON.parse(JSON.stringify(g.wounds)))!; assert.ok(lost(kept, 'armR')); assert.deepEqual(readScars([{ part: 'armL', how: 'blow' }]), [{ part: 'armL', how: 'blow' }], 'older saves read as before');
  s.units.hurt(g, 3, 'x', 'Hit', 'blow', 'armR'); assert.equal(g.wounds.filter(w => w.part === 'armR').length, kept.filter(w => w.part === 'armR').length);
}));
test('the chart and the notes say what is gone', () => {
  const w: Scar[] = [{ part: 'armL', how: 'bolt' }, { part: 'armL', how: 'bolt', off: true }, { part: 'legR', how: 'blow', off: true }];
  assert.equal(woundText(w[1], 'golem'), 'Left arm broken off'); const { rows } = bodyChart(w, false, 'golem'); assert.deepEqual(rows.map(r => `${r.name}: ${r.detail}`), ['Left arm: Broken off', 'Right leg: Broken off']);
  assert.match(effects(w, false, 'golem').join(), /arm/); assert.equal(armsLeft(w), 1); assert.equal(legsLeft(w), 1);
});

// ---- how it is drawn ----
/** The real model, with blank pictures so that it loads without a browser. */
async function model() {
  const bytes = readFileSync(new URL('../public/actors/golem.glb', import.meta.url)), end = 20 + bytes.readUInt32LE(12), j = JSON.parse(bytes.toString('utf8', 20, end)), pictured = new Set<string>();
  j.materials.forEach((m: { name: string; pbrMetallicRoughness?: Record<string, unknown> }, i: number) => { m.name ||= `m${i}`; if (m.pbrMetallicRoughness?.baseColorTexture) pictured.add(m.name); for (const o of [m, m.pbrMetallicRoughness ?? {}] as Record<string, unknown>[]) for (const k of Object.keys(o)) if (/Texture$/.test(k)) delete o[k]; }); delete j.textures; delete j.images;
  bytes.write(JSON.stringify(j).padEnd(end - 20), 20, end - 20); const g = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  g.scene.traverse(o => { const m = (o as T.Mesh).material as T.MeshStandardMaterial | undefined; if (m && pictured.has(m.name)) m.map = new T.Texture(); });
  return g;
}
async function drawn() {
  const g = await model(); loader.loadAsync = async () => g; const group = new T.Group(), gs = new Golems(group); gs.request(); await new Promise(r => setTimeout(r, 20)); return { group, gs };
}
const stage = await drawn(), bone = (n: string) => stage.group.children[0].getObjectByName(n)!.getWorldPosition(new T.Vector3());
const off = (limbs: Limb[], age: number) => limbs.map(part => ({ part, age }));
const show = (tick: number, z: number, o: Partial<Told>) => { stage.gs.begin(); assert.notEqual(stage.gs.draw(0, 0, z, 0, { speed: 0, walked: 0, seconds: tick / 60, aux: 0, ...o } as Told, 1, 0, 0, false, false, 'golem-1', tick), undefined); stage.group.updateMatrixWorld(true); };

test('a golem whose model fails to load is asked for again, and stops looking like a troll', async t => {
  const { Golems: Fresh, loadGolem } = await import('../src/game/view/golem.ts?retry' as '../src/game/view/golem.ts'), good = loader.loadAsync, warn = console.warn; let asks = 0, redrawn = 0;
  t.mock.timers.enable({ apis: ['setTimeout'] }); console.warn = () => {}; t.after(() => { loader.loadAsync = good; console.warn = warn; });
  const told = { speed: 0, walked: 0, seconds: 0, aux: 0 } as Told, gs = new Fresh(new T.Group()), draw = () => { gs.begin(); return gs.draw(0, 0, 0, 0, told, 1, 0, 0, false, false); }, settled = () => new Promise(r => setImmediate(r)); gs.redraw = () => { redrawn++; draw(); };
  loader.loadAsync = async () => { asks++; throw new Error('offline'); };
  draw(); await settled(); draw(); await settled(); assert.equal(asks, 1, 'not on every picture');
  t.mock.timers.tick(2000); await settled(); assert.equal(asks, 2); assert.equal(redrawn, 1, 'also while the battle is paused');
  t.mock.timers.tick(2000); await settled(); assert.equal(asks, 2, 'it waits longer the second time');
  loader.loadAsync = async () => { asks++; return await model(); }; t.mock.timers.tick(2000); await settled(); await loadGolem(); await settled();
  assert.equal(asks, 3); assert.notEqual(draw(), undefined);
});
test('hauling: a planted fist stays where it is while the bulk comes up to it', () => {
  for (const limbs of [['legL'], ['legR', 'armL']] as Limb[][]) {
    const path = [0]; for (let t = 1; t < 8 * HAUL; t++) { const p = t / HAUL % 1; path.push(path[t - 1] + (p < PLANT ? 0 : .5 / 60 * 2 / (1 - PLANT) * Math.sin((p - PLANT) / (1 - PLANT) * Math.PI) ** 2)); }
    let slide = 0, jump = 0, low = 9, high = 0; const was: Record<string, T.Vector3> = {};
    for (let t = 3 * HAUL; t < 7 * HAUL; t++) {
      show(t, path[t], { off: off(limbs, 20), aux: CRAWL + t / HAUL / 2 % 1 * .999, past: (ago, out) => { const i = Math.max(0, t - ago), a = Math.floor(i); out.set([0, 0, path[a] + (path[Math.min(a + 1, path.length - 1)] - path[a]) * (i - a), 0, CRAWL + i / HAUL / 2 % 1 * .999]); return true; } });
      const p = t / HAUL % 1, lead = limbs.length > 1 ? 'R' : Math.floor(t / HAUL) % 2 ? 'L' : 'R';
      for (const k of limbs.length > 1 ? ['R'] : ['L', 'R']) { const f = bone(`${k}Fist`), d = was[k] ? f.distanceTo(was[k]) : 0; if (k !== lead || p > PLANT + .03) { slide = Math.max(slide, d); high = Math.max(high, f.y); } jump = Math.max(jump, d); low = Math.min(low, f.y); was[k] = f; }
    }
    if (process.env.SHOW) console.log(limbs.join(), 'slide per tick', (slide * 1000).toFixed(1), 'mm, fastest', (jump * 60).toFixed(1), 'm/s, fist height', low.toFixed(2), high.toFixed(2));
    assert.ok(slide < .012, `slid ${(slide * 1000).toFixed(1)} mm in one tick`); assert.ok(jump * 60 < 9, `${(jump * 60).toFixed(1)} m/s`); assert.ok(low > .3 && high < .75);
  }
});
test('nothing pops when a limb goes, when it falls or when it dies on the ground', () => {
  const names = ['Pelvis', 'Ribcage', 'Brow', 'LFist', 'RFist', 'LSole'], run = (n: number, f: (t: number) => Partial<Told>, limbs: string[] = names) => { let most = 0, who = ''; const was = new Map<string, T.Vector3>(); for (let t = 0; t < n; t++) { show(t, 0, f(t)); for (const k of limbs) { const p = bone(k), d = was.has(k) ? p.distanceTo(was.get(k)!) * 60 : 0; if (d > most) { most = d; who = `${k} at ${t}`; } was.set(k, p); } } if (process.env.SHOW) console.log('fastest', most.toFixed(1), 'm/s', who); return most; };
  const act = (k: keyof typeof ACT, t: number) => t < ACT[k] ? GOLEM_POSE[k] + t / ACT[k] * .999 : 0;
  assert.ok(run(260, t => ({ off: t < 10 ? [] : off(['legR'], (t - 10) / 60), aux: t < 10 ? 0 : act('crash', t - 10) })) < 14);
  assert.ok(run(220, t => ({ off: t < 10 ? [] : off(['armR'], (t - 10) / 60), aux: t < 10 ? 0 : act('torn', t - 10) }), names.filter(n => n !== 'RFist')) < 14);
  // stopped dead in the middle of a stride, its feet do not jump under it
  for (const [k, limb] of [['crash', 'legL'], ['torn', 'armL']] as const) assert.ok(run(60, t => ({ off: t < 10 ? [] : off([limb], (t - 10) / 60), aux: t < 10 ? 0 : act(k, t - 10), walked: 4, speed: t < 10 ? 1.15 : 0, before: 0, pace: 1.15 }), ['Pelvis', 'Brow', 'RSole']) < 14, k);
  for (const k of ['stamp', 'barge'] as const) assert.ok(run(ACT[k] + 40, t => ({ off: off(['armL', 'armR'], 9), aux: act(k, t) }), ['Pelvis', 'Ribcage', 'Brow', 'LSole', 'RSole']) < 16, k);
  assert.ok(run(ACT.grab + 40, t => ({ off: off(['legL'], 9), aux: act('grab', t) }), names.slice(0, 5)) < 16);
  assert.ok(run(200, t => ({ off: off(['legL'], 9 + t / 60), ...(t > 20 && { fell: (t - 20) / 60 }) }), names.slice(0, 5)) < 8);
});
/** Two hauls and a bit, then something else: the pose at every tick, and drawing it from them alone. */
const haulThen = (cutAt: number, next: (t: number) => number, limbs: Limb[], n = 260) => {
  const at = 3 * HAUL + cutAt, code: number[] = [], path = [0]; for (let t = 0; t < at + n; t++) { const p = t / HAUL % 1; code.push(t < at ? CRAWL + t / HAUL / 2 % 1 * .999 : next(t - at)); path.push(path[t] + (t >= at || p < PLANT ? 0 : .5 / 60 * 2 / (1 - PLANT) * Math.sin((p - PLANT) / (1 - PLANT) * Math.PI) ** 2)); }
  const draw = (t: number, o: Partial<Told> = {}) => show(t, path[t], { off: off(limbs, 20 + t / 60), aux: code[t], past: (ago, out) => { const i = Math.max(0, Math.round(t - ago)); out.set([0, 0, path[i], 0, code[i]]); return true; }, ...o }); return { at, draw, end: at + n };
};
test('whatever cuts a haul short, the head and fists carry on from where they were, and a jump in the replay shows the same', () => {
  const nexts: Record<string, (t: number) => number> = { grab: t => t < ACT.grab ? GOLEM_POSE.grab + t / ACT.grab * .999 : 0, stagger: t => t < ACT.stagger ? GOLEM_POSE.stagger + t / ACT.stagger * .999 : 0, rest: () => 0, 'rest then grab': t => t < 6 ? 0 : GOLEM_POSE.grab + Math.min(.99, (t - 6) / ACT.grab) };
  for (const limbs of [['legL'], ['legR', 'armL']] as Limb[][]) for (const [name, next] of Object.entries(nexts)) for (const phase of [10, 20, 35, 60, 80, 120]) {
    const h = haulThen(phase, next, limbs, 200), names = ['Brow', 'Pelvis', 'RFist', ...limbs.length < 2 ? ['LFist'] : []], kept = new Map<number, T.Vector3[]>(), what = `${limbs} ${name} at ${phase}`; let head = 0, fist = 0, apart = 0;
    for (let t = h.at - 20; t < h.end; t++) { h.draw(t); const p = names.map(bone), was = kept.get(t - 1); kept.set(t, p); if (was) p.forEach((q, i) => { const v = q.distanceTo(was[i]) * 60; if (i < 2) head = Math.max(head, v); else fist = Math.max(fist, v); }); }
    for (const t of [40, 21, 8, 1, -3, 100].map(x => h.at + x)) { h.draw(t); names.forEach((n, i) => { apart = Math.max(apart, bone(n).distanceTo(kept.get(t)![i])); }); }
    assert.ok(head < 8, `${what}: head ${head.toFixed(1)} m/s`); assert.ok(fist < 17, `${what}: fist ${fist.toFixed(1)} m/s`); assert.ok(apart < .02, `${what}: ${(apart * 100).toFixed(0)} cm apart`);
  }
});
test('killed on the way down it finishes the one fall, and its head rests on the ground until it crumbles', () => {
  for (const wait of [10, 30, 60, 75, 85, 95, 110, 160]) {
    let last = 9, low = 9, fast = 0, was: T.Vector3 | undefined; const crash = (t: number) => t < ACT.crash ? GOLEM_POSE.crash + t / ACT.crash * .999 : 0;
    for (let t = 1; t < wait + CRUMBLES - 40; t++) {
      const dead = t >= wait; show(t, 0, { off: off(['legL'], t / 60), aux: dead ? 5 : crash(t), before: 0, ...(dead && { fell: (t - wait) / 60 }), past: (ago, out) => { const i = Math.max(0, t - ago); out.set([0, 0, 0, 0, i >= wait ? 5 : crash(i)]); return true; } });
      const b = bone('Brow'); if (was) fast = Math.max(fast, b.distanceTo(was) * 60); was = b; if (dead) { assert.ok(b.y < last + .03, `${wait}: it rises at ${t - wait}, ${last.toFixed(2)} to ${b.y.toFixed(2)} m`); last = Math.min(last, b.y); } low = Math.min(low, b.y);
    }
    assert.ok(low > .2, `${wait}: head at ${low.toFixed(2)} m`); assert.ok(fast < 14, `${wait}: ${fast.toFixed(1)} m/s`); assert.ok(bone('RElbow').y < .75, `the arms lie down too, elbow at ${bone('RElbow').y.toFixed(2)} m`);
  }
});
test('the drawn limb starts from the shoulder it left, and every limb is cut from the model', () => {
  for (const l of ['armL', 'armR', 'legL', 'legR'] as const) {
    show(5, 0, { off: off([l], 0) }); assert.ok(stage.gs.limb(l, 'golem-1', new T.Vector3(3, 1, 3), new T.Quaternion(), 0, 0, 0)); stage.group.updateMatrixWorld(true);
    const m = stage.group.children.findLast(o => o.visible && !o.matrixAutoUpdate)!.children[0] as T.Mesh, box = new T.Box3().setFromObject(m), size = box.getSize(new T.Vector3()); assert.ok(m.geometry.attributes.position.count > 300, l); assert.ok(size.y > 1.4 && size.y < 4, `${l} ${size.y.toFixed(1)} m`);
    assert.ok(box.expandByScalar(.3).containsPoint(bone(l === 'armL' ? 'LUpper' : l === 'armR' ? 'RUpper' : l === 'legL' ? 'LHip' : 'RHip')), `${l} hangs where it was`);
  }
});
test('fists are heard and leave marks, and a recording from before limbs draws as it did', () => {
  const s = new Simulation(RAPIER, D('timber', posts()), yard([])), r: Recording = newRecording(1, D('timber', []), yard([]));
  try {
    settle(s); const g = bring(s, 0, 9); cut(s, g, 'legL'); settle(s, ACT.crash + 6 * HAUL); const d = s.drain(); r.frames.push(...d.frames); r.bodies.push(...d.bodies); r.events.push(...d.events); (r.wounds ??= []).push(...d.wounds);
    const t = indexOf(r).treads.filter(x => x.stone); assert.ok(t.length >= 4 && t.length <= 8, `${t.length} plants`); assert.ok(t[0].p[0] * t[1].p[0] < 0 || Math.abs(t[0].p[0] - t[1].p[0]) > 2, 'one side, then the other');
  } finally { s.free(); }
  show(1, 0, {}); const y = bone('Brow').y; show(1, 0, { off: [] }); assert.equal(bone('Brow').y, y);
});
test('when a leg goes the hips drop to that side at once, and the hands are down before the chest', () => {
  const crash = (t: number) => show(t, 0, { off: off(['legL'], t / 60), aux: GOLEM_POSE.crash + t / ACT.crash * .999 }); show(0, 0, {}); const hip = bone('Pelvis').y, chest = bone('Ribcage').y;
  crash(24); const sunk = hip - bone('Pelvis').y, lean = bone('RHip').y - bone('LHip').y; let hands = 0; while (hands < 160 && (crash(hands), Math.max(bone('LFist').y, bone('RFist').y) > .8)) hands++; crash(160); let flat = 9; for (let t = 60; t < 110; t++) { crash(t); flat = Math.min(flat, bone('Ribcage').y); } let down = 0; // where it lies before it props itself up again
  while (crash(down), bone('Ribcage').y > flat + .2) down++;
  if (process.env.SHOW) console.log('sunk', sunk.toFixed(2), 'lean', lean.toFixed(2), 'hands', hands, 'chest', down, chest.toFixed(1), flat.toFixed(1));
  assert.ok(sunk > .5, `after .4 s its hips are ${sunk.toFixed(2)} m lower`); assert.ok(lean > .2, `they lean ${lean.toFixed(2)} m`); assert.ok(hands < down, `hands at ${hands}, chest at ${down}`);
});
test('it grabs and throws with one arm in one sweep across the front, low over the other fist, which never leaves the ground', () => {
  for (const [limbs, k, s] of [[['legL'], 'L', 1], [['legR'], 'L', 1]] as const) {
    let slide = 0, chest = 0, bend = 180, out = 0, over = 0, high = 0; show(500, 0, { off: off([...limbs], 9), aux: GOLEM_POSE.grab }); const from = bone(`${k}Fist`);
    for (let u = 0; u < 1; u += .02) { show(500, 0, { off: off([...limbs], 9), aux: GOLEM_POSE.grab + u }); const f = bone(`${k}Fist`), o = bone('RFist').x * -s; slide = Math.max(slide, f.distanceTo(from)); chest = Math.max(chest, bone('Ribcage').y); bend = Math.min(bend, bone(`${k}Upper`).sub(bone(`${k}Elbow`)).angleTo(f.sub(bone(`${k}Elbow`))) * 180 / Math.PI + (u > .3 && u < .85 ? 0 : 180)); if (u < .5) out = Math.max(out, o); else over = Math.min(over, o); high = Math.max(high, bone('RFist').y); }
    if (process.env.SHOW) console.log('planted', slide.toFixed(3), 'chest', chest.toFixed(2), 'elbow', bend.toFixed(0), 'sweep', out.toFixed(2), over.toFixed(2), high.toFixed(2));
    assert.ok(slide < .02, `the fist it leans on moves ${slide.toFixed(2)} m`); assert.ok(chest < .85, `its chest hangs ${chest.toFixed(2)} m up`); assert.ok(bend < 150, `its elbow is ${bend.toFixed(0)} degrees`); assert.ok(out > 1.8 && over < -.6, `the other goes from ${out.toFixed(2)} to ${over.toFixed(2)} m`); assert.ok(high > 2, `${high.toFixed(2)} m up`);
  }
});
test('the arm that threw comes down on its fist with a blow of its own', () => {
  const s = new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), r = golemScene(s, 'crawl').make(), t0 = tickOf(8), hits = indexOf(r).treads.filter(t => t.power > 1.5); assert.equal(hits.length, 1); assert.ok(Math.abs(hits[0].tick - t0 - .96 * ACT.grab) < 5, `${hits[0].tick - t0} ticks after it began`);
});
test('the leg it has left draws up and pushes', () => {
  const knee = (p: number) => { show(500, 0, { off: off(['legL'], 9), aux: CRAWL + p / 2 }); return bone('RSole').z - bone('Pelvis').z; }, drawn = knee(PLANT) - knee(.96); if (process.env.SHOW) console.log('foot moves', drawn.toFixed(2), 'at', [0, .2, PLANT, .7, .96].map(p => { knee(p); return bone('RSole').y.toFixed(2) + '/' + bone('RKnee').y.toFixed(2) }).join(' ')); assert.ok(drawn > .4, `the foot pushes ${drawn.toFixed(2)} m`);
});
test('losing an arm it steps back to catch itself, and then it limps', () => {
  const torn = (u: number) => { show(50, 0, { off: off(['armL'], u * ACT.torn / 60), aux: GOLEM_POSE.torn + u * .999 }); return bone('LSole').z; }, step = torn(.01) - torn(.4); if (process.env.SHOW) console.log('step', step.toFixed(2)); assert.ok(step > .95, `its foot goes back ${step.toFixed(2)} m`);
  let high = 0; for (let u = 0; u < .25; u += .02) { torn(u); high = Math.max(high, bone('LSole').y); } assert.ok(high - bone('RSole').y > .38, `it is lifted ${(high - bone('RSole').y).toFixed(2)} m`);
  const tilt = [0, 1].map(k => { show(900, 0, { off: off(['armL'], 9), speed: 1.15, walked: 7.392 + 3.696 * (k ? .75 : .25) }); return bone('RUpper').y - bone('LUpper').y; }); if (process.env.SHOW) console.log('tilt', tilt.map(t => t.toFixed(2)).join()); assert.ok(Math.abs(tilt[0] - tilt[1]) > .28, `its shoulders tilt ${tilt.map(t => t.toFixed(2)).join(' and ')} m`);
});
test('a leg missing in the picture before never moves the feet of a golem that has both', () => {
  const sole = () => { show(0, 0, { off: off(['armL'], 0), aux: GOLEM_POSE.torn }); return bone('RSole'); };
  show(400, 0, {}); const cold = sole(); show(400, 0, { off: off(['legR'], 9), aux: CRAWL + .3 }); const after = sole();
  assert.ok(after.distanceTo(cold) < 1e-4, `the foot is ${after.distanceTo(cold).toFixed(2)} m off after a jump back`);
});
test('it goes down over the leg that is gone, and drags in what it has grabbed', () => {
  for (const [limb, s] of [['legL', 1], ['legR', -1]] as const) { const x = (t: number) => { show(t, 0, { off: off([limb], t / 60), aux: GOLEM_POSE.crash + t / ACT.crash * .999 }); return bone('Brow').x * s; }; const from = x(1); assert.ok(x(26) - from > .95, `${limb}: its head goes ${(x(26) - from).toFixed(2)} m that way`); }
  const fists = (u: number) => { show(0, 0, { off: off(['legL'], 20), aux: GOLEM_POSE.grab + u }); return bone('RFist').z; }, hit = fists(CONTACT.grab);
  assert.ok(hit - fists(.68) > .25, `pulled ${(hit - fists(.68)).toFixed(2)} m`);
});
test('the step it takes as an arm goes is heard once, on the side of the arm, as the foot comes down', () => {
  const s = new Simulation(RAPIER, D('timber', posts()), yard([])), r: Recording = newRecording(1, D('timber', []), yard([]));
  try {
    settle(s); const g = bring(s, 0, 9), from = s.tick; cut(s, g, 'armL'); settle(s, 90); const d = s.drain(); r.frames.push(...d.frames); r.bodies.push(...d.bodies); r.events.push(...d.events); (r.wounds ??= []).push(...d.wounds);
    const t = indexOf(r).treads.filter(x => x.tick > from + 5 && x.tick < from + ACT.torn * .5); assert.equal(t.length, 1); assert.ok(Math.abs(t[0].tick - from - ACT.torn * CATCH) < 5, `${t[0].tick - from} ticks`); assert.ok((t[0].p[0] - g.x) * Math.cos(g.yaw) > .5);
  } finally { s.free(); }
});
test('it draws back its shoulder to grab, and never lies still before it crawls', () => {
  const at = (kind: 'grab' | 'crash', u: number) => show(500, 0, { off: off(['legL'], kind === 'crash' ? u * ACT.crash / 60 : 20), aux: GOLEM_POSE[kind] + u * .999 }), shoulder = (u: number) => { at('grab', u); return bone('RUpper'); };
  const a = shoulder(0), b = shoulder(.34); assert.ok(b.y - a.y > .25 && a.z - b.z > .25, `its shoulder goes ${(b.y - a.y).toFixed(2)} m up and ${(a.z - b.z).toFixed(2)} m back`);
  let still = 0, run = 0; const was = new T.Vector3(); for (let u = .5; u < 1; u += 6 / ACT.crash) { at('crash', u); const b = bone('RFist').add(bone('Brow')); run = b.distanceTo(was) < .02 ? run + 6 : 0; still = Math.max(still, run); was.copy(b); } if (process.env.SHOW) console.log('still', still);
  assert.ok(still <= 30, `it lies frozen for ${still} ticks`);
});
test('its knee gives as it catches itself, and it goes on hanging to the side the arm was', () => {
  const hip = (u: number) => { show(50, 0, { off: off(['armL'], u * ACT.torn / 60), aux: GOLEM_POSE.torn + u * .999 }); return bone('Pelvis').y; }, dip = hip(.02) - hip(.24); let lean = 0;
  for (const k of [.25, .75]) { show(900, 0, { off: off(['armL'], 9), speed: 1.15, walked: 7.392 + 3.696 * k }); lean += (bone('LUpper').y - bone('RUpper').y) / 2; } if (process.env.SHOW) console.log('dip', dip.toFixed(2), 'lean', lean.toFixed(2));
  assert.ok(dip > .4, `its hips drop ${dip.toFixed(2)} m`); assert.ok(Math.abs(lean) > .62, `one shoulder hangs ${lean.toFixed(2)} m off the other`);
});
test('the bolt that breaks an arm off stays in it', async () => {
  const { lodged } = await import('../src/game/view/golemLimbs.ts'), bolt = { id: 'bolt-2', kind: 'bolt', parent: 'ballista-1', born: 90 }, r = { bodies: [{ ...bolt, id: 'bolt-1', born: 10 }, bolt, { ...bolt, id: 'bolt-3', born: 300 }] } as unknown as Recording, w = [{ tick: 120, id: 'golem-1', part: 'armL', how: 'bolt', by: 'ballista-1', yaw: Math.PI, pitch: 0, off: true }] as never;
  assert.equal(lodged(r, w, 'armL', 119), undefined); assert.equal(lodged(r, w, 'armL', 120)!.bolt.id, 'bolt-2'); assert.equal(lodged(r, w, 'armR', 120), undefined);
});
test('crawling and grabbing it holds its face up off the ground and looks ahead', () => {
  const face = new T.Vector3(), look = (aux: number) => { show(900, 0, { off: off(['legL'], 20), aux }); const b = stage.group.children[0].getObjectByName('Brow')!; face.set(0, 0, 1).transformDirection(b.matrixWorld); return [bone('Brow').y, face.y]; };
  let low = 9, down = 9; for (const aux of [...[0, .1, .2, .35, .45, .7, .95].map(p => CRAWL + p / 2), ...[.1, .3, .5, .6, .7].map(u => GOLEM_POSE.grab + u)]) { const [y, l] = look(aux); low = Math.min(low, y); down = Math.min(down, l); } if (process.env.SHOW) console.log('face', low.toFixed(2), down.toFixed(2));
  assert.ok(low > .7, `its face is ${low.toFixed(2)} m up`); assert.ok(down > -.22, `it looks ${down.toFixed(2)} down`);
});
test('losing an arm it throws the other one out to the height of its shoulder with a bent elbow, over a deep knee, on a foot that does not slide', () => {
  let up = -9, bend = 180, slide = 0, elbow = 180, steep = -9; const from = new T.Vector3();
  for (let t = 0; t < ACT.torn; t += 3) { show(50, 0, { off: off(['armL'], t / 60), aux: GOLEM_POSE.torn + t / ACT.torn * .999 }); const f = bone('RSole'), k = bone('RKnee'); if (!t) from.copy(f); slide = Math.max(slide, f.distanceTo(from)); up = Math.max(up, bone('RFist').y - bone('RUpper').y); const arm = bone('RElbow').sub(bone('RUpper')), fore = bone('RFist').sub(bone('RElbow')); steep = Math.max(steep, arm.y / arm.length()); elbow = Math.min(elbow, arm.angleTo(fore) * 180 / Math.PI + (t / ACT.torn > .3 && t / ACT.torn < .6 ? 0 : 180)); bend = Math.min(bend, bone('RHip').sub(k).angleTo(f.sub(k)) * 180 / Math.PI); }
  if (process.env.SHOW) console.log('arm', up.toFixed(2), 'knee', bend.toFixed(0), 'slide', slide.toFixed(3));
  assert.ok(up > .1 && up < .6, `its fist goes ${up.toFixed(2)} m over its shoulder`); assert.ok(steep < .2, `the upper arm goes up ${steep.toFixed(2)}, and stretches the stone under it`); assert.ok(elbow > 35, `the elbow bends ${elbow.toFixed(0)} degrees`); assert.ok(bend < 105, `its knee bends to ${bend.toFixed(0)} degrees`); assert.ok(slide < .02, `its foot slides ${slide.toFixed(2)} m`);
});
test('the man in its arm is not dragged through its face', () => {
  for (let u: number = CONTACT.grab; u < .77; u += .02) { show(500, 0, { off: off(['legL'], 20), aux: GOLEM_POSE.grab + u * .999 }); const gap = bone('RFist').z - bone('Brow').z; assert.ok(gap > .7, `${gap.toFixed(2)} m between fist and face at ${u.toFixed(2)}`); }
});
test('with its one arm thrown out no stone is drawn out between the arm and the hip', () => {
  const at = (u: number) => { show(50, 0, { off: off(['armL'], u * ACT.torn / 60), aux: u > 1 ? 0 : GOLEM_POSE.torn + u * .999 }); const m = stage.group.children[0].getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh, p = m.geometry.attributes.position; return Array.from({ length: m.geometry.groups[0].count }, (_, i) => m.applyBoneTransform(i, new T.Vector3().fromBufferAttribute(p, i)).applyMatrix4(m.matrixWorld)); };
  const rest = at(99), edge = (v: T.Vector3[], i: number) => v[i].distanceTo(v[i % 3 === 2 ? i - 2 : i + 1]);
  for (const u of [.35, .5]) { const now = at(u), longer = Math.max(...now.map((_, i) => edge(now, i) - edge(rest, i))); assert.ok(longer < .45, `a side of a stone grows ${longer.toFixed(2)} m, at ${u} of the way`); }
});
test('the log that takes its leg off neither hangs in its arm afterwards nor goes through it on the way back', () => {
  const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), 'trap').make(), hit = r.events.find(e => e.type === 'part')!.tick, a = new Float32Array(12), at = (slot: number, t: number) => { pose(r, slot, t, frameAt(r, t), a); return a; };
  const log = r.bodies.find(b => b!.kind === 'log' && b!.dims[0] === .24)!, golem = r.bodies.find(b => b!.type === 'golem')!, near = new T.Vector3(), far = new T.Vector3(), q = new T.Quaternion(), line = new T.Line3(), p = new T.Vector3(); let least = 9, when = 0;
  for (let t = hit + 14; t < hit + 380; t += 3) {
    at(golem.slot, t); show(t, a[2], { off: off(['legL'], (t - hit) / 60), aux: a[8] }); at(log.slot, t); q.set(a[3], a[4], a[5], a[6]);
    near.set(0, -log.dims[1] / 2, 0).applyQuaternion(q); far.copy(near).negate(); p.set(a[0], a[1], a[2]); line.set(near.add(p), far.add(p));
    const S = bone('LUpper'), E = bone('LElbow'), F = bone('LFist'); for (let k = 0; k <= 20; k++) { const x = k < 10 ? S.clone().lerp(E, k / 10) : E.clone().lerp(F, k / 10 - 1), d = line.closestPointToPoint(x, true, new T.Vector3()).distanceTo(x); if (d < least) { least = d; when = t - hit; } }
  }
  if (process.env.SHOW) console.log('log and arm', least.toFixed(2), 'at', when); assert.ok(least > .5, `the middle of the arm comes within ${least.toFixed(2)} m of the middle of the log, ${when} ticks after the blow`);
});
test('the bolt that takes an arm throws the shoulder round at once', () => {
  const at = (t: number) => { show(500, 0, { off: off(['armL'], t / 60), aux: GOLEM_POSE.torn + t / ACT.torn * .999 }); return bone('RUpper'); }, first = at(0), far = at(20).distanceTo(first), soon = at(5).distanceTo(first);
  if (process.env.SHOW) console.log('soon', soon.toFixed(2), 'far', far.toFixed(2)); assert.ok(soon > .3 * far, `after 5 ticks it has gone ${soon.toFixed(2)} of ${far.toFixed(2)} m`);
});
test('its chest and head turn right through the throw, and it sinks once as the arm drops', () => {
  const at = (u: number) => { show(500, 0, { off: off(['legL'], 20), aux: GOLEM_POSE.grab + u * .999 }); const l = bone('LUpper'), r = bone('RUpper'), b = new T.Vector3(0, 0, 1).transformDirection(stage.group.children[0].getObjectByName('Brow')!.matrixWorld); return [Math.atan2(l.z - r.z, l.x - r.x) * 57.3, Math.atan2(b.x, b.z) * 57.3, bone('Ribcage').y]; };
  const [back, , ] = at(.34), [round, eyes] = at(.82), low = at(.98)[2], before = at(.02)[2]; if (process.env.SHOW) console.log('turn', back.toFixed(0), round.toFixed(0), 'head', eyes.toFixed(0), 'sinks', (before - low).toFixed(3));
  assert.ok(back - round > 45, `its shoulders turn ${(back - round).toFixed(0)} degrees`); assert.ok(eyes > 28, `its head follows him ${eyes.toFixed(0)} degrees`); assert.ok(before - low > .02, "it does not give as the arm lands");
});
test('the arm it has left flies up against the fall and then drops of its own weight, instead of being held out', () => {
  const up = (u: number) => { show(50, 0, { off: off(['armL'], u * ACT.torn / 60), aux: GOLEM_POSE.torn + u * .999 }); return bone('RFist').y - bone('RUpper').y; };
  let held = 0, most = -9; for (let t = 0; t < ACT.torn; t++) { const h = up(t / ACT.torn); most = Math.max(most, h); if (h > -.3) held++; }
  if (process.env.SHOW) console.log('held', held, 'ticks, highest', most.toFixed(2)); assert.ok(most > 0, 'it flies up to the shoulder'); assert.ok(held < 45, `it is held out for ${held} ticks`); assert.ok(up(.5) < -1.2, 'then it hangs');
});
/** Triangles of the stone that hangs from these bones, as it is drawn now. */
const stones = (re: RegExp) => {
  const m = stage.group.children[0].getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh, { position: p, skinIndex: ix, skinWeight: w } = m.geometry.attributes, out: T.Triangle[] = [], at = (i: number) => m.applyBoneTransform(i, new T.Vector3().fromBufferAttribute(p, i)).applyMatrix4(m.matrixWorld); m.skeleton.update();
  const mine = (i: number) => [0, 1, 2, 3].reduce((n, k) => n + (re.test(m.skeleton.bones[ix.getComponent(i, k)].name) ? w.getComponent(i, k) : 0), 0);
  for (let i = 0; i < m.geometry.groups[0].count; i += 3) if (mine(i) + mine(i + 1) + mine(i + 2) > 1.5) out.push(new T.Triangle(at(i), at(i + 1), at(i + 2))); return out;
};
test('from the touch to the throw its palm or forearm lies against the trunk of the man it has caught, and lifts him off the ground', () => {
  const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), 'crawl').make(), golem = r.bodies.find(b => b!.type === 'golem')!, man = r.bodies.find(b => b!.type === 'guard')!, a = new Float32Array(12), q = new T.Quaternion(), hit = r.frames.flatMap(f => f.exchanges ?? [])[0].tick;
  const at = (slot: number, t: number) => { pose(r, slot, t, frameAt(r, t), a); return a; }, trunk = (t: number, up: number, out: T.Vector3) => { at(man.slot, t); return out.set(0, up, 0).applyQuaternion(q.set(a[3], a[4], a[5], a[6])).add(new T.Vector3(a[0], a[1], a[2])); };
  let most = 0, when = 0, up = 0; const v = new T.Vector3(), w = new T.Vector3();
  for (let t = hit; t < hit + ACT.grab * .2; t += 2) {
    const { 2: z, 8: aux } = at(golem.slot, t); show(t, z, { off: off(['legR'], 9), aux, prey: (ago, _, out) => !!trunk(t - ago, .28, out) }); const arm = stones(/RElbow|RFist|R(Index|Middle|Ring|Thumb)/); let near = 9;
    for (const h of [.12, .22, .31, .4, .5]) { trunk(t, h, v); for (const s of arm) near = Math.min(near, s.closestPointToPoint(v, w).distanceTo(v)); }
    if (near > most) { most = near; when = t - hit; } up = Math.max(up, at(man.slot, t)[1] - .87);
  }
  if (process.env.SHOW) console.log('trunk to stone', most.toFixed(3), 'at', when, 'lifted', up.toFixed(2)); assert.ok(most < .18 + .05, `${((most - .18) * 100).toFixed(0)} cm of air between the stone and his coat, ${when} ticks after the touch`); assert.ok(up > .5, `it lifts him ${up.toFixed(2)} m`);
});
/** The lowest point of one hand. */
const under = (k: 'L' | 'R') => stones(new RegExp(`^${k}(Fist|Index|Middle|Ring|Thumb)`)).reduce((n, t) => Math.min(n, t.a.y, t.b.y, t.c.y), 9);
/** How far the joints of its fingers are bent in all, from straight. */
const shut = (k: 'L' | 'R', f = 'Middle') => [1, 2, 3].reduce((n, i) => n + REST[i - 1] + 2 * Math.asin(new T.Vector3().copy(stage.group.children[0].getObjectByName(`${k}${f}${i}`)!.quaternion as unknown as T.Vector3).dot(new T.Vector3(BEND.x, BEND.y * (k === 'R' ? 1 : -1), BEND.z * (k === 'R' ? 1 : -1)))), 0);
test('it has two hands of three fingers and a thumb, and nothing but a hand moves with them', () => {
  show(1, 0, {}); const root = stage.group.children[0]; for (const s of ['L', 'R']) for (const n of HAND) { const b = root.getObjectByName(s + n)!; assert.ok(b, s + n); assert.equal(b.parent!.name, /1$/.test(n) ? `${s}Fist` : s + n.slice(0, -1) + (+n.slice(-1) - 1)); assert.ok(stones(new RegExp(`^${s}${n}$`)).length > 60, `${s}${n} is made of stone`); }
  // a finger bends square to its own length, about the line that scripts/golem-hands.mjs built it round
  for (const [n, axis] of [['Middle2', BEND], ['Middle3', BEND], ['Thumb2', THUMB]] as const) assert.ok(Math.abs(root.getObjectByName(`R${n}`)!.position.clone().normalize().dot(axis)) < .02, n);
});
test('a hand is open before it takes hold, shut on whoever it has, open again to let go, and a fist when it strikes', () => {
  const grab = (u: number) => { show(500, 0, { off: off(['legL'], 20), aux: GOLEM_POSE.grab + u }); return shut('R'); }, strike = (u: number) => { show(500, 0, { aux: GOLEM_POSE.strike + u }); return shut('R'); };
  const out = grab(CONTACT.grab - .06), held = grab(.66), gone = grab(.77); assert.ok(out < 1 && held > 1.9 && gone < 1, [out, held, gone].map(x => x.toFixed(2)).join(', ')); assert.ok(strike(.3) < 2 && strike(CONTACT.strike) > 3.5);
});
test('no hand goes into the ground, and the ones it leans on or slams down rest on it', () => {
  for (let u = 0; u < 1; u += .04) for (const k of ['grab', 'stagger', 'crash'] as const) { show(500, 0, { off: off(['legL'], k === 'crash' ? u * ACT.crash / 60 : 20), aux: GOLEM_POSE[k] + u }); for (const s of ['L', 'R'] as const) assert.ok(under(s) > -.1, `${k} at ${u.toFixed(2)}: ${s} is ${under(s).toFixed(2)} m`); }
  for (const [o, s] of [[{ off: off(['legL'], 20), aux: CRAWL + .02 }, 'L'], [{ off: off(['legL'], 20), aux: GOLEM_POSE.grab + .5 }, 'L'], [{ aux: GOLEM_POSE.quake + .6 }, 'R']] as const) { show(500, 0, o); assert.ok(Math.abs(under(s)) < .08, `${under(s).toFixed(2)} m`); }
});
test('it falls on its hands: its fists stay where they come down, and its face stops over the ground', () => {
  const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), 'trap').make(), hit = r.events.find(e => e.type === 'part')!.tick, golem = r.bodies.find(b => b!.type === 'golem')!, a = new Float32Array(12); let low = 9, slid = 0; const down: Record<string, T.Vector3 | undefined> = {};
  for (let t = hit; t < hit + 100; t += 2) {
    pose(r, golem.slot, t, frameAt(r, t), a); show(t, a[2], { off: off(['legL'], (t - hit) / 60), aux: a[8] }); const v = new T.Vector3(); for (const s of stones(/Brow|Fist|Index|Middle|Ring|Thumb/)) for (const p of [s.a, s.b, s.c]) low = Math.min(low, p.y);
    for (const k of ['LFist', 'RFist']) { const p = bone(k); if (t - hit > (k === 'LFist' ? 42 : 56)) { down[k] ??= p.clone(); slid = Math.max(slid, v.subVectors(p, down[k]!).length()); } }
  }
  if (process.env.SHOW) console.log('lowest', low.toFixed(2), 'slid', slid.toFixed(2)); assert.ok(low > -.2, `its face or fists go ${(-low).toFixed(2)} m into the ground`); assert.ok(slid < .06, `a fist slides ${slid.toFixed(2)} m after it has come down`);
});
test('back from the blow that took its arm it steps into the stride it walks on with, and slides no foot into it', () => {
  const z = (t: number) => 4 + Math.max(0, t - ACT.torn) / 60 * 1.15, sum: Record<string, number> = { LSole: 0, RSole: 0 }, was: Record<string, T.Vector3> = {};
  for (let t = 70; t < ACT.torn + 6; t++) {
    show(500 + t, z(t), { off: off(['armL'], t / 60), aux: t < ACT.torn ? GOLEM_POSE.torn + t / ACT.torn : 0, walked: z(t) + .45, speed: 1.15 * Math.min(1, Math.max(0, (t - ACT.torn + 12) / 12)), pace: 1.15, next: 1.15 });
    for (const k of ['LSole', 'RSole']) { const p = bone(k); if (was[k] && p.y < .33) sum[k] += Math.hypot(p.x - was[k].x, p.z - was[k].z); was[k] = p; }
  }
  if (process.env.SHOW) console.log('slid', sum); assert.ok(Math.max(sum.LSole, sum.RSole) < .15, `a foot slides ${Math.max(sum.LSole, sum.RSole).toFixed(2)} m along the ground`);
});

test('both feet that step back into its stride are on the ground at the last recorded moment of the act, and each is heard as it lands', () => {
  // The recording keeps every third tick, so the last it knows of the act is a little short of its end.
  const z = (t: number) => 4 + Math.max(0, t - ACT.torn) / 60 * 1.15, was: Record<string, number> = {}; let drop = 0, at = 0;
  for (const arm of ['armL', 'armR'] as Limb[]) for (let t = 90; t < ACT.torn + 4; t++) {
    show(500 + t, z(t), { off: off([arm], t / 60), aux: t < ACT.torn ? GOLEM_POSE.torn + Math.min(t, ACT.torn - 4) / ACT.torn : 0, walked: 3.39 + z(t) - 4, speed: t < ACT.torn ? 0 : 1.15, pace: 1.15, next: 1.15 });
    for (const k of ['LSole', 'RSole']) { const y = bone(k).y; if (t > 90 && was[k] - y > drop) { drop = was[k] - y; at = t; } was[k] = y; }
  }
  assert.ok(drop < .2, `a foot drops ${drop.toFixed(2)} m in one tick, ${ACT.torn - at} ticks before the end`);
  const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), 'armshot').make(), from = r.wounds!.find(w => w.off)!.tick, t = indexOf(r).treads.filter(x => x.tick > from && x.tick <= from + ACT.torn);
  assert.equal(t.length, 3); [CATCH, .79, .95].forEach((u, i) => assert.ok(Math.abs(t[i].tick - from - u * ACT.torn) < 5, `step ${i} heard ${t[i].tick - from} ticks after the blow`)); assert.ok(t[1].p[0] * t[2].p[0] < 0, 'one foot, then the other');
});

test('watched live, before the end of the act is recorded, it is taken to walk on as it came, just as it is seen to in the replay', () => {
  const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), 'armshot').make(), b = r.bodies.find(v => v?.type === 'golem')!, tick = r.wounds!.find(w => w.off)!.tick + 110, a = new Float32Array(POSE);
  const next = (rec: Recording) => { let o: Told | undefined; const p = new Painter() as unknown as { s: unknown; idx: unknown; golems: unknown; golem(...v: unknown[]): boolean }; p.golems = { draw: (...v: unknown[]) => { o = v[4] as Told; } }; p.s = { rec, tick, time: 0 }; p.idx = indexOf(rec); pose(rec, b.slot, tick, frameAt(rec, tick), a); p.golem(b, a, 0, 0, 0); return o!.next!; };
  const replay = next(r), live = next({ ...r, frames: r.frames.filter(f => f.tick <= tick + 6) }); assert.ok(replay > .8 && Math.abs(live - replay) < .2, `${live.toFixed(2)} m/s live, ${replay.toFixed(2)} in the replay`);
});
test('it throws him the way he flies, and holds him clear of its face before that', () => {
  const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), 'crawl').make(), golem = r.bodies.find(b => b!.type === 'golem')!, man = r.bodies.find(b => b!.type === 'guard')!, a = new Float32Array(12), q = new T.Quaternion(), hit = r.frames.flatMap(f => f.exchanges ?? [])[0].tick, from = hit - ACT.grab * CONTACT.grab, let_go = Math.round(from + ACT.grab * FLUNG);
  const at = (slot: number, t: number) => { pose(r, slot, t, frameAt(r, t), a); return a; }, spot = (t: number, up: number, out = new T.Vector3()) => { at(man.slot, t); return out.set(0, up, 0).applyQuaternion(q.set(a[3], a[4], a[5], a[6])).add(new T.Vector3(a[0], a[1], a[2])); };
  const draw = (t: number) => { const { 2: z, 8: aux } = at(golem.slot, t); show(t, z, { off: off(['legR'], 9), aux, prey: (ago, _, out) => !!spot(t - ago, .28, out) }); };
  draw(let_go - 3); const f0 = bone('RFist'); draw(let_go); const hand = bone('RFist').sub(f0), flies = spot(let_go + 9, 0).sub(spot(let_go + 3, 0)), apart = hand.angleTo(flies) * 180 / Math.PI;
  let clear = 9; const c = new T.Vector3(); for (let t = Math.round(from + ACT.grab * .62); t <= let_go; t += 3) { draw(t); for (const s of stones(/Brow/)) for (const up of [-.7, -.4, 0, .3]) { const p = spot(t, up); clear = Math.min(clear, s.closestPointToPoint(p, c).distanceTo(p)); } }
  if (process.env.SHOW) console.log('hand and flight', apart.toFixed(0), 'degrees, pace', (hand.length() * 20).toFixed(1), 'clear of its face', clear.toFixed(2));
  assert.ok(apart < 30, `the hand goes ${apart.toFixed(0)} degrees off the way he flies`); assert.ok(hand.length() * 20 > 2, `it only goes at ${(hand.length() * 20).toFixed(1)} m/s`); assert.ok(clear > .2, `he hangs ${clear.toFixed(2)} m from its face`);
});
test('the two steps it takes as an arm goes are not followed by a third that no foot takes', () => {
  const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), 'armshot').make(), at = indexOf(r).treads.map(t => t.tick); if (process.env.SHOW) console.log(at);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] > 15, `steps at ${at[i - 1]} and ${at[i]}`); const torn = r.wounds!.find(w => w.off)!.tick, mine = at.filter(t => t > torn && t < torn + ACT.torn + 30); assert.equal(mine.length, 3, `${mine.map(t => t - torn)}`);
});

test('heaving the man up its chest rises and turns after him, and its head comes up with it', () => {
  const at = (u: number) => { show(500, 0, { off: off(['legL'], 20), aux: GOLEM_POSE.grab + u * .999 }); return [bone('Ribcage').y, bone('Brow').y]; }, [c0, h0] = at(CONTACT.grab), [c1, h1] = at(.69), [, h2] = at(.82);
  if (process.env.SHOW) console.log('chest', c0.toFixed(2), c1.toFixed(2), 'head', h0.toFixed(2), h1.toFixed(2), h2.toFixed(2)); assert.ok(h1 - h0 > .15, `its head rises ${(h1 - h0).toFixed(2)} m`); assert.ok(h1 - h2 > .25, `and goes down ${(h1 - h2).toFixed(2)} m as it throws`);
});

test('the bolt on film comes straight at the shoulder it breaks, its point is in the joint on the tick of the break, and the golem is on its way back at once', () => {
  const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), 'armshot').make(), w = r.wounds!.find(w => w.off)!, b = r.bodies.findLast(b => b!.kind === 'bolt' && b!.parent === w.by && b!.born <= w.tick)!, golem = r.bodies.find(b => b!.type === 'golem')!, a = new Float32Array(12), q = new T.Quaternion();
  const point = (t: number) => { pose(r, b.slot, t, frameAt(r, t), a); return new T.Vector3(0, .65, 0).applyQuaternion(q.set(a[3], a[4], a[5], a[6])).add(new T.Vector3(a[0], a[1], a[2])); };
  pose(r, golem.slot, w.tick - 1, frameAt(r, w.tick - 1), a); const z = a[2]; show(w.tick, z, { aux: 0 }); const joint = bone('LUpper'), miss = point(w.tick).distanceTo(joint);
  let aside = 9; for (let t = b.born + 3; t < w.tick; t++) aside = Math.min(aside, point(t).x); // seen from ahead, how far out from the middle of it the bolt stays
  const at = (t: number) => { show(500, 0, { off: off(['armL'], t / 60), aux: GOLEM_POSE.torn + t / ACT.torn * .999 }); return bone('LSole'); }, gone = at(0).z - at(10).z, down = at(0).y - at(Math.ceil(CATCH * ACT.torn)).y;
  if (process.env.SHOW) console.log('misses by', miss.toFixed(2), 'aside', aside.toFixed(2), 'foot', gone.toFixed(2), down.toFixed(2), joint.toArray().map(v => v.toFixed(2)).join(), z.toFixed(2));
  assert.ok(miss < .35, `its point is ${miss.toFixed(2)} m from the joint`); assert.ok(aside > 1, `it comes in over the chest, ${aside.toFixed(2)} m from the middle`); assert.ok(gone > .7, `10 ticks after the blow its foot has gone back ${gone.toFixed(2)} m`); assert.ok(Math.abs(down) < .1);
});

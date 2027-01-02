// Siege engines, measured in real runs. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, run, show } from './lab.ts';
import { D, row } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, autoFasten, restY, type Blueprint, type EngineSpec, type Kind, type Piece, type Scenario, type V3 } from '../src/sim/model.ts';
import { Simulation, isPiece, tickOf, timeOf, type SimEvent } from '../src/sim/sim.ts';
import { HOME_BALLISTA, KIT, shotSpread } from '../src/sim/engine-throw.ts';
import { rot } from '../src/sim/math.ts';
import { HZ } from '../src/sim/tune.ts';
import type { Person } from '../src/sim/units.ts';

const box: Scenario = { ...SCENARIOS.sandbox, impacts: [], groups: [], duration: 60, allowed: KINDS }, alcove: Scenario = { ...SCENARIOS.timber, impacts: [], groups: [], duration: 60, allowed: KINDS };
const spec = (type: EngineSpec['type'], x: number, z: number, o: Partial<EngineSpec> = {}): EngineSpec => ({ id: `${type}-1`, type, x, z, ...o });
const P = (id: string, x: number, y: number, z: number, yaw = 0, roll?: number): Piece => ({ id, kind: id.split('-')[0] as Kind, x, y, z, yaw, ...(roll ? { roll } : {}) });
const empty = D('sandbox', []), of = (ev: SimEvent[], type: string, id?: string) => ev.filter(e => e.type === type && (!id || e.id === id));
const armed = (type: 'mangonel' | 'ballista', z = -2): Blueprint => ({ ...empty, pieces: [P(`${type}-1`, 0, 0.45, z)], units: [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: z - 1.2, yaw: 0 }] });
const stones = (n: number, z = -2.4) => Array.from({ length: n }, (_, j) => row('stone', j % 2 ? 6 : 7, j % 2 ? -2.3 : -2.76, 0.92, z)).flat();
/** Narrower every course, so no end stone hangs over. */
const heap = (n: number, z = 0) => Array.from({ length: n }, (_, j) => row('stone', 7 - j, -2.76 + j * 0.46, 0.92, z)).flat();
const engine = (sim: Simulation, id: string) => sim.engines.find(id)!;

test('each correction narrows free aim, with persistent scatter that grows with distance', () => {
  for (const kit of [HOME_BALLISTA, KIT.ballista!, KIT.mangonel!, KIT.catapult!, KIT.trebuchet!]) {
    for (const distance of [kit.min, 10, 20, kit.max]) {
      let previous = shotSpread(kit, distance, 0);
      for (let shot = 1; shot <= 20; shot++) {
        const spread = shotSpread(kit, distance, shot);
        assert.ok(spread < previous);
        assert.ok(spread > shotSpread(kit, distance - 1, shot));
        previous = spread;
      }
    }
    // Even settled aim can send a projectile wide of an ordinary infantry body.
    const radius = kit.speed ? 0.05 : Math.cbrt(kit.mass / 200) * 0.32;
    assert.ok(shotSpread(kit, kit.min, 1000) > 0.25 + radius);
  }
});
test('crews learn only from released shots and lose their correction on a distant switch', () => {
  const sim = new Simulation(RAPIER, armed('ballista'), { ...box, engines: [
    spec('catapult', -4, 14), spec('trebuchet', 4, 14),
  ] });
  try {
    const e = engine(sim, 'ballista-1'), throwing = sim.engines.throwing;
    sim.tick = tickOf(2);
    sim.command({ type: 'target', id: 'catapult-1' });
    const work = () => { sim.tick++; throwing.work(e); };
    const aim = () => {
      for (let t = 0; t < 370 && !e.pick; t++) work();
      assert.ok(e.pick);
      return e.pick;
    };
    const release = () => {
      e.work = 1;
      work();
      sim.remove(sim.bodies.at(-1)!);
      throwing.land();
    };
    e.rate = 1;
    work();
    assert.ok(Math.abs(e.traverse! + Math.PI / 360) < 1e-6);
    assert.equal(e.work, 0);
    e.rate = 0;
    const stopped = e.traverse;
    work();
    assert.equal(e.traverse, stopped);
    e.rate = 1;
    for (let i = 0; i < 6; i++) {
      assert.equal(aim().who, 'catapult-1');
      e.pick = null; // cancel before release
      aim();
      release();
      assert.equal(e.shots, i + 1);
      assert.equal(e.ranged, i);
    }
    const point = [...aim().to], bearing = e.traverse;
    engine(sim, 'catapult-1').alive = false;
    sim.command({ type: 'target', id: 'trebuchet-1' });
    for (let t = 0; t < 300; t++) work();
    assert.equal(e.traverse, bearing);
    assert.deepEqual(e.pick?.to, point);
    release();
    assert.equal(e.last, 'catapult-1');
    assert.deepEqual(e.near, point);
    work();
    assert.equal(e.pick, null, 'must turn before drawing again');
    aim();
    release();
    assert.equal(e.last, 'trebuchet-1');
    assert.equal(e.ranged, 0);
  } finally { sim.free(); }
});

test('raider ballista only trains forward and commits to a spot even when the target moves', () => {
  for (const yaw of [0, 180]) {
    const sim = new Simulation(RAPIER, armed('mangonel'), { ...box, engines: [
      spec('ballista', 5, 14, { yaw, aim: 'engine', crew: 0 }),
    ] });
    try {
      const e = engine(sim, 'ballista-1');
      sim.tick = tickOf(2);
      e.rate = 1;
      const work = () => { sim.tick++; sim.engines.throwing.work(e); };
      for (let i = 0; i < 120 && !e.pick; i++) work();
      if (yaw === 0) {
        assert.equal(e.pick, null);
        assert.equal(e.work, 0);
        continue;
      }
      assert.equal(e.pick?.who, 'mangonel-1');
      const point = [...e.pick!.to], angle = e.traverse;
      assert.ok(angle! > 0.25 && angle! < 0.35);
      engine(sim, 'mangonel-1').b.rb.setTranslation({ x: 6, y: 0.45, z: -2 }, true);
      for (let i = 0; i < 370 && !e.shots; i++) work();
      assert.equal(e.shots, 1);
      assert.equal(e.traverse, angle);
      assert.deepEqual(e.near, point);
    } finally { sim.free(); }
  }
});

for (const [type, speed] of [['catapult', 10], ['trebuchet', 5], ['mangonel', 15], ['volley', 35]] as const) {
  test(`${type} trains at ${speed} degrees per second, then locks its shot`, () => {
    const home = type === 'mangonel';
    const bp = home ? armed('mangonel') : armed('ballista');
    const sim = new Simulation(RAPIER, bp, { ...box, engines: [
      spec(home ? 'catapult' : type, 5, type === 'trebuchet' ? 30 : 14, { yaw: 180, crew: 0, aim: 'engine' }),
    ] });
    try {
      const e = engine(sim, type + '-1');
      sim.tick = tickOf(2);
      e.rate = 1;
      const work = () => { sim.tick++; sim.engines.throwing.work(e); };
      const start = e.work;
      work();
      assert.ok(Math.abs(e.traverse! - speed * Math.PI / 180 / HZ) < 1e-6, String(e.traverse));
      assert.equal(e.work, start);
      for (let i = 0; i < 300 && !e.pick; i++) work();
      assert.ok(e.pick?.who);
      const target = sim.body(e.pick.who)!;
      const mark = [...e.pick!.to], angle = e.traverse, marks = structuredClone(e.pick!.marks);
      target.rb.setTranslation({ ...target.rb.translation(), x: -6 }, true);
      for (let i = 0; i < 1200 && !e.shots; i++) work();
      assert.equal(e.shots, 1);
      assert.equal(e.traverse, angle);
      if (type === 'volley') {
        assert.equal(marks?.length, 10);
        assert.deepEqual(e.burst?.marks, marks);
        assert.deepEqual(e.burst?.to, mark);
      } else assert.deepEqual(e.near, mark);
    } finally { sim.free(); }
  });
}

test('a short turn beats a comparable distant bearing, but Focus overrides it before winding', () => {
  const sim = new Simulation(RAPIER, armed('ballista'), { ...box, engines: [
    spec('catapult', -9, 4), spec('catapult', 2, 15, { id: 'catapult-2' }),
  ] });
  try {
    const e = engine(sim, 'ballista-1');
    sim.tick = tickOf(2);
    e.rate = 1;
    const work = () => { sim.tick++; sim.engines.throwing.work(e); };
    work();
    assert.equal(e.training?.who, 'catapult-2');
    sim.command({ type: 'target', id: 'catapult-1' });
    for (let i = 0; i < 160 && !e.pick; i++) work();
    assert.equal(e.pick?.who, 'catapult-1');
  } finally { sim.free(); }
});

test('a raider cart favors the nearer bearing and can turn across the rear seam', () => {
  const bp: Blueprint = { ...empty, units: [8, 0].map((x, i) => ({
    id: 'guard-' + (i + 1), kind: 'guard', x, y: 0, z: -2, yaw: 0,
  })) };
  const sim = new Simulation(RAPIER, bp, { ...box, engines: [spec('volley', 0, 14, { yaw: 0 })] });
  try {
    const e = engine(sim, 'volley-1');
    e.traverse = -Math.PI + 0.05;
    e.rate = 1;
    sim.tick = tickOf(2);
    for (let i = 0; i < 10 && !e.pick; i++) { sim.tick++; sim.engines.throwing.work(e); }
    assert.equal(e.pick?.who, 'guard-2');
    assert.ok(Math.abs(e.traverse + Math.PI) < 0.001);
  } finally { sim.free(); }
});

test('scripted shots arrive on the tick, on the spot, in any wind', () => {
  for (const [type, z, flight] of [['catapult', 14, 1.8], ['trebuchet', 26, 3.2], ['ballista', 14, 0.5]] as const) for (const wind of [0, 12]) {
    const shots = [{ t: 4, target: [0, 1.5, 0] as V3, mass: 150, flight }, { t: 11, target: [-3, 2, -1] as V3, mass: 150, flight }], s: Scenario = { ...box, duration: 13, weather: { rain: 0, wind: [wind, wind / 2], sky: 'day' }, engines: [spec(type, 2, z, { shots })] }, err: number[] = []; let aims = 0;
    const sim = new Simulation(RAPIER, empty, s); while (!sim.ended) {
      sim.step(); const o = sim.drain(); for (const a of o.aims) { aims++; const k = shots.find(x => x.target === a.target)!; assert.ok(a.tick <= tickOf(k.t) - 150 && a.fireAt === tickOf(k.t) - Math.round(flight * 60), 'told in good time'); }
      for (const k of shots) if (sim.tick === tickOf(k.t)) { const b = sim.bodies.filter(x => x.parent === `${type}-1`).at(-1)!; err.push(Math.hypot(...sim.pos(b).map((x, i) => x - k.target[i]))); }
    }
    assert.equal(aims, 2); assert.equal(err.length, 2); assert.ok(Math.max(...err) < 0.15, `${type} missed by ${err}`);
  }
});
test('no crew, no shots: killing them stops a scripted and a free engine', () => {
  for (const o of [{ shots: [3, 11, 19].map(t => ({ t, target: [0, 1, 0] as V3, mass: 150, flight: 1.8 })) }, {}]) {
    // A free crew now turns and winds from rest. Remove it just after its first release.
    const scene = { ...box, duration: 32, engines: [spec('catapult', 0, 14, o)] };
    const full = run(D('sandbox', row('post', 5, -1.5, 0.775, 0)), scene);
    const fired = of(full.events, 'impact');
    assert.equal(fired.length, 3);
    const one = run(D('sandbox', row('post', 5, -1.5, 0.775, 0)), scene, {}, s => { if (s.tick === fired[0].tick + 1) for (const u of s.units.raiders) s.units.hurt(u, 9, 'test', 'Test'); });
    assert.equal(of(one.events, 'impact').length, 1, show(one.events)); assert.equal(one.sim.engines.vacancy('raid', [0, 0, 14], 5)?.id, 'catapult-1'); assert.equal(one.sim.engines.threat(), false);
  }
});
test('half a crew works at half speed', () => {
  // Compare the winding time directly, excluding time spent rotating between shots.
  for (const crew of [1, 2]) {
    const sim = new Simulation(RAPIER, empty, { ...box, engines: [spec('catapult', 0, 14, { crew, aim: 'bell' })] });
    try {
      const e = engine(sim, 'catapult-1');
      let winding = 0;
      while (!e.shots && sim.tick < tickOf(30)) {
        sim.step();
        if (e.work > 0 && !winding) winding = sim.tick;
      }
      assert.equal(e.shots, 1);
      const ticks = sim.tick - winding + 1;
      assert.ok(Math.abs(ticks - (KIT.catapult!.cad * HZ * 2 / crew)) <= 1, String(ticks));
    } finally { sim.free(); }
  }
});
test('free aim opens a log wall in a few shots, and catapult and ballista need more for stone', () => {
  const first = (type: EngineSpec['type'], plan: Blueprint, z: number, more = 0) => {
    const bp = { ...plan, seed: plan.seed + more }; let at = 0, n = 0; const r = run(bp, { ...box, duration: 120, engines: [spec(type, 1, z)] }, {}, s => { n = s.bodies.filter(b => b.parent === `${type}-1`).length; if (!at && bp.pieces.filter(p => { const b = s.body(p.id); return !b || Math.hypot(...s.pos(b).map((x, i) => x - b.home[i])) > 0.6; }).length >= 2) at = n; }); return { at, ms: r.ms / r.sim.tick };
  };
  const logs = D('sandbox', row('post', 9, -3.1, 0.775, 0)), wall = D('sandbox', heap(3));
  for (const [t, z] of [['catapult', 13], ['trebuchet', 24], ['ballista', 13]] as const) { const a = first(t, logs, z), b = first(t, wall, z); console.log(`# ${t}: logs ${a.at} shots, stone ${b.at} shots, ${a.ms.toFixed(3)} ms a tick`); assert.ok(a.at >= 1 && a.at <= 5, `${t} logs ${a.at}`); assert.ok(b.at >= 1 && b.at <= 14, `${t} stone ${b.at}`); if (t === 'trebuchet') assert.ok(b.at >= a.at, `${t}: stone ${b.at}, logs ${a.at}`); else { let l = a.at, w = b.at; for (const k of [1, 2, 3, 4]) { l += first(t, logs, z, k).at; w += first(t, wall, z, k).at; } assert.ok(w > l * 1.5, `${t}, five walls of each: stone ${w}, logs ${l}`); } } // one wall is luck, five are not; // a trebuchet stone is too heavy for either
});
test('a home mangonel wrecks engines in about 2, 3 and 1 hits, and leaves burnable rubble', () => {
  // Let the durability test run until the wreck, even if losing an arm has
  // already sent the raiders away and would normally end the battle.
  for (const [type, lo, hi] of [['catapult', 2, 3], ['trebuchet', 2, 4], ['ballista', 1, 2]] as const) {
    const bp = armed('mangonel'), id = `${type}-1`;
    // Keep the loader working when the dismounted crew counterattacks.
    bp.units.push({ id: 'guard-2', kind: 'guard', x: 1, y: 0, z: 2, yaw: 0 });
    let wreckedAt = 0, bits: [string, V3][] = [];
    const r = run(bp, { ...box, repel: false, duration: 70, engines: [spec(type, 1, 14, { aim: 'bell', crew: 0 })] }, {}, s => {
      if (!wreckedAt && !engine(s, id).alive) wreckedAt = s.tick;
      if (wreckedAt && s.tick === wreckedAt + 180) bits = s.bodies.filter(b => b.parent === id && isPiece(b) && !b.gone).map(b => [b.id, s.pos(b)]);
    });
    const hits = of(r.events, 'hurt', id).length + 1, w = of(r.events, 'wrecked', id)[0];
    assert.ok(w, `${type} still stands`); assert.ok(hits >= lo && hits <= hi, `${type} took ${hits}`); assert.match(w.inferred!, /Mangonel 01/);
    assert.ok(bits.length >= 4 && bits.length <= 7, `${bits.length}`); for (const [id, p] of bits) { assert.ok(Math.hypot(p[0] - 1, p[2] - 14) < 6 && p[1] < 1.5, `${id} at ${p}`); }
    assert.ok(r.sim.units.raiders.every(u => u.engine === null && u.seat === null), 'crew let go'); assert.ok(of(r.events, 'fired').length >= hits);
  }
});
test('rams stand about 3 stones and towers 4, and a tower struck hard enough goes over', () => {
  for (const [type, lo, hi] of [['ram', 2, 4], ['tower', 3, 5]] as const) { const r = run(armed('mangonel'), { ...box, duration: 90, engines: [spec(type, 1, 14, { crew: 0 })] }), n = of(r.events, 'hurt', `${type}-1`).length + 1; assert.ok(of(r.events, 'wrecked').length, show(r.events)); assert.ok(n >= lo && n <= hi, `${type} took ${n}`); }
  const sim = new Simulation(RAPIER, empty, { ...box, engines: [spec('tower', 0, 5, { crew: 0, hp: 50 })] }); for (let i = 0; i < 300; i++) { if (i === 100) engine(sim, 'tower-1').b.rb.applyImpulseAtPoint({ x: 0, y: 0, z: 12000 }, { x: 0, y: 4.5, z: 5 }, true); sim.step(); } assert.match(of(sim.drain().events, 'wrecked')[0]?.inferred ?? '', /tipped over/);
});
test('engines trade blows: catapult and mangonel can each wreck the other', () => {
  const r = run(armed('mangonel'), { ...box, duration: 60, engines: [spec('catapult', 1, 14, { aim: 'engine', hp: 9 })] }); assert.match(of(r.events, 'wrecked', 'mangonel-1')[0]?.inferred ?? '', /Catapult 01/);
});
test('home ballista: flat, on time, in its arc, and never through its own wall', () => {
  const s: Scenario = { ...box, duration: 24, engines: [spec('catapult', 2, 14, { aim: 'bell' })] }, open = run(armed('ballista'), s); assert.ok(of(open.events, 'fired').length >= 2); assert.ok(of(open.events, 'wrecked', 'catapult-1').length + of(open.events, 'part', 'catapult-1').length, 'two bolts are enough to stop it');
  const wall = armed('ballista'), shut = run({ ...wall, pieces: [...wall.pieces, ...D('sandbox', heap(5)).pieces] }, s); assert.equal(of(shut.events, 'fired').length, 0); const said = of(shut.events, 'blocked', 'ballista-1'); assert.ok(said.length >= 1 && said.every((e, i) => !i || e.tick - said[i - 1].tick >= 1200), 'says so, at most every 20 s');
  const turned = armed('ballista'); turned.pieces[0].yaw = 180; turned.units[0] = { ...turned.units[0], x: 0, z: -.8 }; assert.equal(of(run(turned, s).events, 'fired').length, 0, 'out of its arc');
});
test('orders: home engines switch to the marked target', () => {
  const r = run(armed('ballista'), { ...box, duration: 10, engines: [spec('catapult', -3, 14, { aim: 'bell' }), spec('trebuchet', 4, 16, { aim: 'bell' })] }, { script: [{ tick: 100, cmd: { type: 'target', id: 'catapult-1' } }] }); assert.match(of(r.events, 'fired')[0].observed, /Catapult 01/);
});

/** A mangonel on a deck: one row of posts, four posts, or four posts propped fore and aft. */
function deck(kind: 'weak' | 'four' | 'propped', tied = true): Blueprint {
  const p: Piece[] = [], zs = kind === 'weak' ? [-2] : [-3, -1]; zs.forEach((z, i) => p.push(P(`post-${i * 2 + 1}`, -1.05, 1.2, z), P(`post-${i * 2 + 2}`, 1.05, 1.2, z))); zs.forEach((z, i) => p.push(P(`beam-${i + 1}`, 0, 2.55, z)));
  if (kind !== 'weak') for (let i = 0; i < 3; i++) p.push(P(`plank-${i + 1}`, -0.92 + i * 0.92, 2.77, -2, 90)); else p.push(P('plank-1', 0, 2.77, -2));
  if (kind === 'propped') [[-1.05, -1], [1.05, -1], [-1.05, 1], [1.05, 1]].forEach(([x, s], i) => { const b = P(`brace-${i + 1}`, x, 0, -2 + s * 2.19, s < 0 ? -90 : 90, 45); b.y = restY(b, p, []); p.push(b); });
  p.push(P('mangonel-1', 0, 3.29, -2)); return { ...empty, pieces: p, fastenings: autoFasten(p.map(x => x.id), p, [], []).filter(f => tied || !/mangonel/.test(f.a + f.b)), units: [] };
}
test('recoil: brings down a weak deck, a braced one holds through ten shots', () => {
  const shoot = (bp: Blueprint, fire = true) => {
    bp = { ...bp, units: [...bp.units, { id: 'mason-9', kind: 'mason', x: 5, y: 0, z: 4, yaw: 0 }] }; // sees the target for it
    let far = 0; const r = run(bp, { ...box, duration: 150, engines: fire ? [spec('trebuchet', 0, 16, { hp: 99, crew: 0 })] : [] }, {}, s => { const e = engine(s, 'mangonel-1'); e.need = 0; if (e.alive) { e.rate = 1; s.engines.throwing.work(e); const p = s.pos(e.b); if (s.tick > 90) far = Math.max(far, Math.hypot(...p.map((x, i) => x - e.b.home[i]))); } }); return { far, n: of(r.events, 'fired').length, alive: engine(r.sim, 'mangonel-1').alive };
  };
  const idle = shoot(deck('weak'), false), weak = shoot(deck('weak')), propped = shoot(deck('propped')), four = shoot(deck('four')), loose = shoot(deck('four', false)); console.log('# recoil', JSON.stringify({ idle, weak, propped, four, loose }));
  assert.ok(idle.alive && idle.far < 0.1, 'the weak deck carries the weight'); assert.ok(!weak.alive || weak.far > 0.5, 'and fails under fire'); for (const d of [propped, four]) assert.ok(d.alive && d.n >= 10 && d.far < 0.1, JSON.stringify(d)); assert.ok(propped.far < four.far, 'props take up the shaking'); assert.ok(loose.alive && loose.far < 0.3, `untied it crept ${loose.far}`);
});
test('rocks: a guard tips eight, one at a time, onto whoever is below', () => {
  const posts = row('post', 4, -1.2, 0.8, -2).map(([, x], i) => P(`post-${i + 1}`, x, 1.2, -2)), p = [...posts, P('beam-1', 0, 2.55, -2), P('plank-1', 0, 2.77, -2), P('rocks-1', 0, 3.065, -2)], bp = { ...empty, pieces: p, fastenings: autoFasten(p.map(x => x.id), p, [], []) };
  const sim = new Simulation(RAPIER, bp, box); for (let i = 0; i < 100; i++) sim.step(); const e = engine(sim, 'rocks-1'), u = sim.units.recruit('footman', 0, -0.5); for (let i = 0; i < 5; i++) sim.step(); u.hold = 999;
  const at = sim.units.at(u); assert.equal(sim.engines.tip(e, [0, 0, 3], 'guard-1'), false, 'too far'); assert.equal(sim.engines.tip(e, [0, 2.5, -1], 'guard-1'), false, 'not low enough'); assert.equal(sim.engines.tip(e, [at[0], 0.5, at[2]], 'guard-1'), true); assert.equal(sim.engines.tip(e, at, 'guard-1'), false, 'one at a time');
  for (let i = 0; i < 80; i++) sim.step(); assert.ok(u.hp < u.maxHp, 'it hurt'); let n = 1; for (let i = 0; i < 1200; i++) { if (sim.engines.tip(e, [0.5, 0, -0.4], 'guard-1')) n++; sim.step(); } assert.equal(n, 8); assert.equal(e.b.aux, 1); assert.ok(posts.every(q => sim.body(q.id)), 'own wall unharmed');
});

const gated = (): Blueprint => ({ ...D('timber', row('post', 9, -3.1, 0.775, -2.4).filter((_, i) => i < 3 || i > 5)) }); const withGate = () => { const b = gated(); b.pieces.push(P('gate-1', 0, 1.1, -2.4)); return b; };
test('ram: rolls up, breaks a gate in 7 swings or a post in 3, then lets people through', () => {
  const r = run(withGate(), { ...alcove, engines: [spec('ram', 1, 9)] }), hits = of(r.events, 'chop', 'ram-1').filter(e => e.other === 'gate-1'); assert.equal(hits.length, 7); assert.ok(of(r.events, 'breach').length, show(r.events)); assert.ok(timeOf(hits[0].tick) > 8 && timeOf(hits[0].tick) < 20); assert.equal(r.result!.won, false, 'its crew took the bell');
  const w = run(D('timber', row('post', 9, -3.1, 0.775, -2.4)), { ...alcove, duration: 30, engines: [spec('ram', 0, 8)] }); assert.equal(of(w.events, 'chop').filter(e => e.other === 'post-5').length, 3);
});
test('ram: never goes through a wall, and stone holds it up far longer', () => {
  let deep = 9; const r = run(D('timber', stones(4)), { ...alcove, duration: 60, engines: [spec('ram', 0, 8)] }, {}, s => { const b = engine(s, 'ram-1').b; if (!b.gone) deep = Math.min(deep, s.pos(b)[2] - 1.7); }); const t = of(r.events, 'breach')[0]?.tick ?? Infinity, n = of(r.events, 'chop').length; console.log(`# ram on stone: breach at ${t === Infinity ? 'never' : timeOf(t).toFixed(0)} s, ${n} swings`); assert.ok(n > 8); assert.ok(deep > -2.15, `nose at ${deep}`);
});
test('tower: docks on a stone wall and people use it to get in', () => {
  const r = run(D('timber', stones(5)), { ...alcove, engines: [spec('tower', 0.5, 8)] }), dock = of(r.events, 'docked')[0]; assert.ok(dock, show(r.events)); assert.ok(timeOf(dock.tick) < 25); assert.equal(of(r.events, 'climb').length, 4); assert.equal(of(r.events, 'fall').length, 0, 'nobody fell'); assert.equal(r.result!.won, false); assert.ok(r.sim.pos(engine(r.sim, 'tower-1').b)[1] > 2.5, 'still upright');
  const gone = new Simulation(RAPIER, D('timber', stones(5)), { ...alcove, engines: [spec('tower', 0.5, 8)] }); while (!gone.nav.links.length && gone.tick < 3000) gone.step(); assert.equal(gone.nav.links.length, 1); gone.engines.damage(engine(gone, 'tower-1'), 99, 'test-1', 'Wrecked'); for (let i = 0; i < 5; i++) gone.step(); assert.equal(gone.nav.links.length, 0);
});
test('tower: a stand in the open is no wall, and it goes on to the real one', () => {
  const stand = (x: number, z: number) => Array.from({ length: 5 }, () => row('stone', 1, x, 1, z)).flat();
  const open = run(D('timber', stand(0, 1)), { ...alcove, duration: 40, engines: [spec('tower', 0, 8)] }); assert.equal(of(open.events, 'docked').length, 0, show(open.events)); assert.ok(of(open.events, 'blocked', 'tower-1').length); assert.equal(open.result!.won, false, 'its crew walks in');
  const both = run(D('timber', [...stones(5), ...stand(1.6, 3)]), { ...alcove, duration: 60, engines: [spec('tower', -1, 9)] }), dock = of(both.events, 'docked')[0]; assert.ok(dock, show(both.events)); assert.ok(dock.pos[2] < -1, `docked at ${dock.pos}`);
});
test('tower: nobody crosses one that gave up or was shoved away from the wall', () => {
  const beams = D('timber', [...stones(5), ['beam', -1.3, 1.5], ['beam', 1.3, 1.5]]); const r = run(beams, { ...alcove, duration: 60, engines: [spec('tower', 0.5, 8)] }, {}, s => assert.equal(s.nav.links.filter(l => l.id === 'tower-1').length, 0, `a way up at ${timeOf(s.tick)}`)); assert.ok(of(r.events, 'blocked').some(e => /left standing/.test(e.observed)), show(r.events)); assert.ok(!of(r.events, 'climb').some(e => e.other === 'tower-1'));
  const sim = new Simulation(RAPIER, D('timber', stones(5)), { ...alcove, engines: [spec('tower', 0.5, 8)] }), b = engine(sim, 'tower-1').b; while (!sim.nav.links.length && sim.tick < 3000) sim.step(); assert.equal(sim.nav.links.length, 1); const p = b.rb.translation(); b.rb.setTranslation({ x: p.x, y: p.y, z: p.z + 2 }, true); for (let i = 0; i < 40; i++) sim.step(); assert.equal(sim.nav.links.length, 0);
});
test('crews whose engine is wrecked outside the yard come in and attack', () => {
  for (const [type, z] of [['trebuchet', 26], ['catapult', 14], ['tower', 13]] as const) { const r = run(D('timber', []), { ...alcove, duration: 60, engines: [spec(type, 1, z, { aim: 'bell' })] }, {}, s => { if (s.tick === 300) s.engines.damage(engine(s, `${type}-1`), 99, 'test-1', 'Wrecked'); }); assert.equal(r.result!.won, false, `${type}: ${r.sim.units.raiders.map(u => `${u.state} ${r.sim.units.at(u).map(x => x.toFixed(1))}`)}`); assert.ok(of(r.events, 'captured').length, type); }
});
test('tower: a beam, a moat and a trap each stop it, and say so', () => {
  const tries: [string, RegExp, Blueprint, Partial<Scenario>, ((s: Simulation) => void)?][] = [
    ['beam', /Beam 0\d/, D('timber', [...stones(5), ['beam', -1.3, 1.5], ['beam', 1.3, 1.5]]), {}],
    ['moat', /the moat/, D('timber', stones(5)), { moats: [{ x0: -10, x1: 10, z0: 1, z1: 3 }] }],
    ['pit', /Pit 0\d/, D('timber', stones(5)), {}, s => { if (s.tick === 1) for (const i of [0, 1, 2, 3, 4]) { const b = s.make(`pit-${i + 1}`, null, 'trap', [1.2, 0.06, 1.2], [-2.5 + i * 1.25, 0.03, 1.5], [0, 0, 0, 1], false, { type: 'pit' }); b.rb.setBodyType(s.R.RigidBodyType.Fixed, true); } }],
  ];
  for (const [name, why, bp, o, each] of tries) { const r = run(bp, { ...alcove, ...o, duration: 40, engines: [spec('tower', 0.5, 8)] }, {}, each), b = of(r.events, 'blocked', 'tower-1')[0]; assert.ok(b && why.test(b.observed), `${name}: ${show(r.events)}`); assert.equal(of(r.events, 'docked').length, 0, name); assert.ok(r.sim.pos(engine(r.sim, 'tower-1').b)[2] > 2, name); }
});
test('fire burns any engine down in the same time, big or small', () => {
  const burn = (type: EngineSpec['type']) => { const sim = new Simulation(RAPIER, empty, { ...box, duration: 90, engines: [spec(type, 0, 14, { crew: 0 })] }), e = engine(sim, `${type}-1`); let lit = 0; while (e.alive && sim.tick < tickOf(80)) { if (sim.tick === 100) { lit = sim.tick; e.b.fire = 1; } sim.step(); } return (sim.tick - lit) / 60; };
  const t = (['catapult', 'trebuchet', 'ballista', 'ram', 'tower'] as const).map(burn); console.log(`# burns down in ${t.map(x => x.toFixed(1)).join(', ')} s`); assert.ok(Math.min(...t) > 18 && Math.max(...t) < 32 && Math.max(...t) - Math.min(...t) < 2, `${t}`);
});
test('a wound catapult delays release when its own people step under the shot', () => {
  const bp = D('sandbox', row('post', 5, -1.5, 0.775, 0)), s: Scenario = { ...box, duration: 18, engines: [spec('catapult', 0, 14)] }, go = (crowd: boolean) => { const pinned: Person[] = [], r = run(bp, s, {}, sim => { if (!crowd || sim.tick < 240) return; for (let i = 0; i < 18; i++) { const x = -2.5 + (i % 6), z = 0.6 + Math.floor(i / 6) * 0.6; if (sim.tick === 240) pinned.push(sim.units.recruit('footman', x, z)); const b = pinned[i].b; if (!b.gone) b.rb.setTranslation({ x, y: b.rb.translation().y, z }, true); } }); return timeOf(of(r.events, 'impact')[0].tick); };
  const free = go(false), held = go(true); assert.ok(held - free > 3 && held - free < 6, `${free} then ${held}`);
});
test('same inputs, same siege', () => {
  const s: Scenario = { ...alcove, duration: 30, weather: { rain: 0.3, wind: [4, 2], sky: 'day' }, engines: [spec('catapult', -3, 14), spec('ram', 1, 9), spec('trebuchet', 3, 24), { ...spec('ballista', 5, 12), aim: 'high' }] }, bp = withGate(); bp.pieces.push(P('mangonel-1', 0, 0.45, -3.6)); bp.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -4.8, yaw: 0 }];
  const a = run(bp, s), b = run(bp, s), sum = (r: typeof a) => show(r.events) + r.sim.bodies.filter(x => !x.gone).map(x => r.sim.pos(x).join()).join('|'); assert.equal(sum(a), sum(b)); console.log(`# four engines and a mangonel: ${(a.ms / a.sim.tick).toFixed(2)} ms a tick in all`);
});
test('ids stay unique when both sides bring a ballista', () => { const sim = new Simulation(RAPIER, armed('ballista'), { ...box, engines: [spec('ballista', 0, 12)] }); assert.deepEqual(sim.engines.list.map(e => [e.id, e.side]), [['ballista-1', 'home'], ['ballista-2', 'raid']]); });

test('a fire arrow rarely takes hold on a siege tower, the crew beat out a small fire and keep pushing, and many archers still burn it down', () => {
  const wall = D('timber', stones(5)), go = (every: number, seed: number) => { // an arrow that hits the wood every so many ticks
    let lit = 0, sparks = 0, peak = 0, moved = 0, last = 0; const r = run({ ...wall, seed }, { ...alcove, weather: { wind: [0, 0], rain: 0, sky: 'day' }, duration: 70, engines: [spec('tower', 0.5, 12)] }, {}, s => {
      const e = s.engines.find('tower-1'); if (!e?.alive) return; const p = s.pos(e.b); if (e.b.fire) lit++; peak = Math.max(peak, e.b.fire); if (e.b.fire && e.b.fire < 0.7 && e.need) moved += Math.max(0, last - p[2]); last = p[2];
      if (s.tick > 120 && s.tick % every === 0) { sparks++; s.fire.spark([p[0] + 0.9, p[1] + 1.5, p[2] - 1], e.b, 'archer-1'); } });
    const out = { caught: of(r.events, 'ignite', 'tower-1').length, out: of(r.events, 'doused', 'tower-1').length, burnt: of(r.events, 'wrecked', 'tower-1').length, sparks, lit: +(lit / 60).toFixed(1), peak: +peak.toFixed(2), moved: +moved.toFixed(1), docked: of(r.events, 'docked', 'tower-1').length }; r.sim.free(); return out; };
  const few = [1, 2, 3, 4, 5].map(i => go(173, i)), many = [1, 2, 3, 4, 5].map(i => go(22, i)); console.log(`# one archer ${JSON.stringify(few)}`); console.log(`# eight archers ${JSON.stringify(many)}`);
  assert.equal(few.filter(x => x.burnt).length, 0, 'one archer never burns a manned tower down'); assert.ok(few.some(x => x.caught && x.out), 'small fires are beaten out'); assert.ok(few.concat(many).some(x => x.moved > 1), 'they push a burning tower'); assert.ok(many.filter(x => x.burnt).length >= 3, 'many archers still can');
});

test('stones break the part of an engine they hit: a tower without its top cannot dock, a ram without its beam cannot batter, an engine without its arm cannot shoot until it is mended', () => {
  const pelt = (type: EngineSpec['type'], up: number, ahead: number, n: number, each?: (s: Simulation) => void, hp = 1) => { // stones of 60 kg from the right, at one height
    const r = run(D('timber', stones(5)), { ...alcove, duration: 45, engines: [spec(type, 0.5, 11, { hp })] }, {}, s => { each?.(s); const e = s.engines.find(`${type}-1`); if (e?.alive && s.tick >= 150 && s.tick < 150 + 40 * n && (s.tick - 150) % 40 === 0) { const p = s.pos(e.b), q = s.rotation(e.b), f = rot(q, [0, 0, 1]); s.boulder([p[0] + 2.6 + f[0] * ahead, p[1] + up, p[2] + f[2] * ahead], [-9, 0.8, 0], 60, 'home'); } });
    const e = r.sim.engines.find(`${type}-1`), out = { parts: of(r.events, 'part').map(x => x.observed), docked: of(r.events, 'docked').length, hits: of(r.events, 'chop', `${type}-1`).length, fired: of(r.events, 'fired', `${type}-1`).length, alive: !!e?.alive, lost: e?.b.lost, wood: r.sim.bodies.filter(b => b.parent === `${type}-1` && !b.gone).length, bad: r.sim.bodies.some(b => !b.gone && r.sim.pos(b).some(x => !Number.isFinite(x) || Math.abs(x) > 80)) }; r.sim.free(); return out; };
  const top = pelt('tower', 1.9, 0, 4), low = pelt('tower', -2.1, 0, 4), roof = pelt('ram', 0.75, 0, 3), beam = pelt('ram', 0, 1.45, 3), arm = pelt('catapult', 0.4, 0, 2, undefined, 1.5); // stones hit engines hard: a sturdier one, so the arm goes before the rest console.log('# ' + JSON.stringify({ top, low, roof, beam, arm }));
  assert.match(top.parts[0], /top floor/); assert.equal(top.docked, 0); assert.ok(top.alive && top.wood >= 4); assert.match(low.parts[0], /wheels/); assert.match(roof.parts[0], /roof/); assert.match(beam.parts.join(), /beam/); assert.equal(beam.hits, 0); assert.match(arm.parts[0], /arm/); for (const x of [top, low, roof, beam, arm]) assert.ok(!x.bad);
  const sim = new Simulation(RAPIER, armed('mangonel'), box), m = engine(sim, 'mangonel-1'); m.b.lost = 1; assert.ok(sim.engines.lame(m)); m.b.wear = 0; sim.engines.mended(m.b); assert.ok(!sim.engines.lame(m)); sim.free();
});
test('engines fight engines: a bolt goes through everyone in line, a stone bursts into chips, crews stay at their engine, and an engine under fire answers', () => {
  const sim = new Simulation(RAPIER, armed('ballista'), { ...box, engines: [spec('catapult', 1, 14, { crew: 0 })] }), T = (sim.engines as unknown as { throwing: { track(b: unknown, by: string, acc: V3): void } }).throwing;
  const line = [6, 7, 8, 9].map(z => sim.units.recruit('footman', 0, z)), near = [4.9, 5.5, 7].map(x => sim.units.recruit('footman', x, 11)), guard = sim.units.find('guard-1')!; let close: Person | null = null;
  const hold = () => [...line, ...near, ...(close ? [close] : [])].forEach(u => { if (u.state === 'down') return; const z = line.includes(u) ? 6 + line.indexOf(u) : u === close ? -3.2 : 11, x = u === close ? 2.5 : line.includes(u) ? 0 : u.x; u.b.rb.setTranslation({ x, y: u.y, z }, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.x = x; u.z = z; u.stress = 0; });
  for (let i = 0; i < 90; i++) { hold(); sim.step(); }
  assert.equal(guard.engine, 'ballista-1', 'the guard works the ballista'); const crewed = guard.engine; close = sim.units.recruit('footman', 2.5, -3.2);
  const bolt = sim.make('bolt-t', 'ballista-1', 'bolt', [0.05, 1.3, 0.05], [0, 1.15, 3], [0, 0, 0, 1], false, { mass: 18, side: 'home' }); bolt.rb.setLinvel({ x: 0, y: 0.6, z: 38 }, true); T.track(bolt, 'ballista-1', [0, 0, 0]);
  const stone = sim.boulder([4, 4, 11], [0, -18, 0], 140, 'raid', 'catapult-1'); T.track(stone, 'catapult-1', [0, 0, 0]);
  for (let i = 0; i < 90; i++) { hold(); sim.step(); }
  assert.deepEqual(line.map(u => u.state === 'down'), [true, true, true, true], 'all four in line');
  assert.deepEqual(near.map(u => u.maxHp - u.hp), [2, 1, 0], 'chips: hard close by, less further out, none past reach'); assert.ok(sim.drain().events.some(e => e.type === 'shatter'));
  assert.equal(guard.engine, crewed, 'a raider a few steps off does not pull the crew away'); sim.free();
  let answered = false; const r = run(armed('mangonel'), { ...box, duration: 30, engines: [spec('catapult', 1, 14, { aim: 'bell' })] }, {}, s => { const c = s.engines.find('catapult-1'), m = s.engines.find('mangonel-1'); if (m && m.shots > 0 && c?.pick?.who === 'mangonel-1') answered = true; });
  assert.ok(answered, show(r.events));
});

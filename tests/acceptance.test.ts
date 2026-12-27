// Acceptance tests from section 8 of the plan. Run: npm test
import { solid } from '../src/sim/shards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, run } from './lab.ts';
import { D, row } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import {
  cost,
  parseBlueprint,
  placementError,
  runError,
  autoFasten,
  pruneFastenings,
  type Impact,
  type Scenario,
  type Box,
} from '../src/sim/model.ts';
import { Simulation, timeOf, HZ, SETTLE, TUNE } from '../src/sim/sim.ts';

const box = SCENARIOS.sandbox;
const bench = (o: Partial<Scenario>): Scenario => ({ ...box, impacts: [], groups: [], duration: 6, ...o });
const shot = (mass: number, y = 1.4, x = 0): Impact => ({ t: 1.5, from: [x, y + 0.6, 8], target: [x, y, 0], mass, flight: 0.6 });
const count = (r: ReturnType<typeof run>, t: string) => r.events.filter((e) => e.type === t).length;
const find = (sim: Simulation, id: string) => sim.bodies.find((b) => b.id === id)!;
const moved = (sim: Simulation, id: string) => {
  const b = find(sim, id);
  if (b.gone) return 99;
  const p = b.rb.translation();
  return Math.hypot(p.x - b.home[0], p.y - b.home[1], p.z - b.home[2]);
};

test('locality: unconnected neighbours stay intact', () => {
  const r = run(D('sandbox', row('post', 5, -4, 2, 0)), bench({ impacts: [shot(180)] }));
  assert.ok(count(r, 'split') + count(r, 'release') > 0);
  for (const id of ['post-1', 'post-2', 'post-4', 'post-5']) assert.ok(moved(r.sim, id) < 0.02, id);
});
test('impact sensitivity: mass alone decides whether the log splits, near the contact', () => {
  const go = (m: number) => run(D('sandbox', [['post', 0, 0]], 'iron'), bench({ impacts: [shot(m)] }));
  const low = go(40),
    high = go(220);
  assert.equal(count(low, 'split'), 0);
  assert.equal(count(high, 'split') > 0, true);
  assert.ok(Math.abs(high.events.find((e) => e.type === 'split')!.pos[1] - 1.4) < 0.5);
});
test('distinct failure modes: only the fastening changes which part fails first', () => {
  const go = (k: 'rope' | 'iron') =>
    run(D('sandbox', [['post', 0, 0]], k), bench({ impacts: [shot(120, 2.0)] })).events.find(
      (e) => e.type === 'split' || e.type === 'release',
    )?.type;
  assert.equal(go('rope'), 'release');
  assert.equal(go('iron'), 'split');
});
test('distinct failure modes: iron moves the failure into the wood', () => {
  const strong = run(D('sandbox', [['post', 0, 0]], 'iron'), bench({ impacts: [shot(200, 1.0)] }));
  assert.equal(strong.events.find((e) => e.type === 'split' || e.type === 'release')?.type, 'split');
});
test('stone contact: a displaced block leaves a real gap, the rest is not scripted to fall', () => {
  const bp = D('sandbox', [...row('stone', 5, -2, 1, 0), ...row('stone', 4, -1.5, 1, 0)]);
  const r = run(bp, bench({ impacts: [shot(300, 0.3)] }));
  assert.ok(moved(r.sim, 'stone-3') > 0.4);
  assert.ok(moved(r.sim, 'stone-1') < 0.1);
  assert.ok(moved(r.sim, 'stone-5') < 0.1);
});
test('stone fracture: a hard hit cracks one block into fragments that fill the original', () => {
  const r = run(D('sandbox', row('stone', 3, 0, 1, 0)), bench({ impacts: [{ ...shot(400, 0.3), flight: 0.4 }] }));
  const f = r.events.find((e) => e.type === 'fracture');
  assert.ok(f);
  const kids = r.sim.bodies.filter((b) => b.parent === f.id);
  assert.ok(kids.length >= 2 && kids.length <= 6);
  assert.ok(Math.abs(kids.reduce((sum, b) => sum + solid(b.shard!)!.volume, 0) - 0.9 * 0.5 * 0.5) < 1e-6);
});
test('stability: reference structures stand for 60 seconds', () => {
  for (const bp of [
    D('sandbox', [...row('stone', 8, -4, 0.95, 0), ...row('stone', 7, -3.5, 0.95, 0), ...row('stone', 6, -3, 0.95, 0)]),
    D('sandbox', [...row('post', 9, -4, 1, 0), ...row('beam', 3, -2.5, 2.6, 0)]),
  ]) {
    const r = run(bp, bench({ duration: 60 }));
    assert.deepEqual(
      r.events.map((e) => e.type),
      ['win'],
    );
    for (const p of bp.pieces) assert.ok(moved(r.sim, p.id) < 0.02);
  }
});
test('weight: a deck holds one raider and gives way under a crowd', () => {
  const s = bench({ duration: 8 }),
    bp = D('sandbox', [
      ['post', -1, 0],
      ['post', 1, 0],
      ['beam', 0, 0],
    ]);
  const load = (n: number) => {
    const sim = new Simulation(RAPIER, bp, s);
    const ev: string[] = [];
    for (let i = 0; i < 60; i++) sim.step();
    // weigh the beam down with n raider-sized loads
    const w = (sim as unknown as { w: import('@dimforge/rapier3d-compat').World }).w;
    const make = (
      sim as unknown as { make: (...a: unknown[]) => { rb: import('@dimforge/rapier3d-compat').RigidBody } }
    ).make.bind(sim);
    assert.ok(w);
    for (let i = 0; i < n; i++) {
      const b = make(
        `load-${i}`,
        null,
        'boulder',
        [0.25, 0, 0],
        [(i % 4) * 0.55 - 0.82, 3.0 + Math.floor(i / 4) * 0.52, 0],
        [0, 0, 0, 1],
        false,
        { mass: 95 },
      );
      b.rb.setEnabledTranslations(false, true, false, true);
    }
    for (let i = 0; i < 300; i++) {
      sim.step();
      ev.push(...sim.drain().events.map((e) => e.type));
    }
    return ev.filter((t) => t === 'split').length;
  };
  assert.equal(load(1), 0);
  assert.ok(load(16) > 0);
});
test('capture: 2.9 s then a fall resets, overlapping holds never combine, 3 s ends the run', () => {
  const s = { ...SCENARIOS.timber, impacts: [], groups: [{ t: 0, count: 6 }] },
    empty = D('timber', []);
  let cut = false,
    best = 0;
  const r = run(empty, s, {}, (sim) => {
    for (const a of sim.units.raiders) {
      best = Math.max(best, a.cap);
      if (!cut && a.cap >= 2.88) {
        cut = true;
        sim.units.knock(a.i);
        assert.equal(a.cap, 0);
      }
    }
  });
  assert.ok(cut);
  assert.ok(r.events.some((e) => e.type === 'capture-lost'));
  assert.equal(r.result!.won, false);
  const end = r.events.find((e) => e.type === 'captured')!,
    start = r.events.filter((e) => e.type === 'capture-start' && e.id === end.id).at(-1)!;
  assert.ok(Math.abs((end.tick - start.tick) / HZ - 3) < 0.05, 'one uninterrupted three second hold');
  let total = 0;
  const two = run(
    empty,
    s,
    {},
    (sim) => {
      if (!sim.result) {
        const c = sim.units.raiders.map((a) => a.cap);
        total = Math.max(
          total,
          c.reduce((x, y) => x + y, 0),
        );
        sim.units.raiders.forEach((a) => {
          if (a.cap > 2.9) sim.units.knock(a.i);
        });
      }
    },
    25,
  );
  assert.ok(total > 3, 'combined progress passed three seconds');
  assert.equal(two.result, null, 'and did not capture');
});
test('routes: sealed yard lets the timer expire; open gap is used; nobody walks through walls', () => {
  const s = { ...SCENARIOS.timber, impacts: [] },
    wall = row('post', 9, -3.1, 0.775, -2.4);
  const sealed = run(D('timber', wall), s);
  assert.equal(sealed.result!.won, true);
  assert.equal(count(sealed, 'capture-start'), 0);
  for (const a of sealed.sim.units.raiders) assert.ok(a.b.rb.translation().z > -2.4);
  const open = run(
    D(
      'timber',
      wall.filter((_, i) => i !== 4),
    ),
    s,
  );
  assert.equal(open.result!.won, false);
  const shut = run(SCENARIOS.timber.starter, SCENARIOS.timber);
  assert.ok(
    shut.events.some((e) => e.type === 'reroute' && /opening/i.test(e.inferred ?? '')),
    'raiders notice the new gap',
  );
});
test('crowding: 10, 12 and 20 raiders get through one gap without teleporting or deadlock', () => {
  for (const n of [10, 12, 20]) {
    const s = { ...SCENARIOS.timber, objective: false, impacts: [], groups: [{ t: 0, count: n }], duration: 40 };
    const last = new Map<number, [number, number]>();
    let inside = 0;
    run(
      D(
        'timber',
        row('post', 9, -3.1, 0.775, -2.4).filter((_, i) => i !== 4),
      ),
      s,
      {},
      (sim) => {
        for (const a of sim.units.raiders) {
          const p = a.b.rb.translation(),
            q = last.get(a.i);
          if (q) assert.ok(Math.hypot(p.x - q[0], p.z - q[1]) < 0.2, 'jump');
          last.set(a.i, [p.x, p.z]);
        }
        inside = sim.units.raiders.filter((a) => a.b.rb.translation().z < -2.8).length;
      },
    );
    assert.ok(inside >= n * 0.7, `${inside} of ${n} got through`);
  }
});
test('recovery: a fallen raider only stands on clear ground', () => {
  const s = { ...SCENARIOS.timber, impacts: [], groups: [{ t: 0, count: 1 }] };
  let ok = false;
  const r = run(
    D('timber', []),
    s,
    {},
    (sim) => {
      if (Math.abs(timeOf(sim.tick) - 1) < 0.001) sim.units.knock(0);
      if (sim.units.raiders[0]?.state === 'recovering') ok = true;
    },
    8,
  );
  assert.ok(ok);
  assert.equal(count(r, 'recover'), 1);
});
test('final tick: structural loss and capture beat the timer', () => {
  const s = { ...SCENARIOS.timber, impacts: [], groups: [{ t: 0, count: 1 }] };
  let at = 0;
  run(D('timber', []), s, {}, (sim) => {
    if (sim.result && !at) at = sim.result.tick;
  });
  const r = run(D('timber', []), { ...s, duration: (at - SETTLE) / HZ });
  assert.equal(r.result!.won, false);
});
test('reset: ten runs are identical and leave the blueprint untouched', () => {
  const s = SCENARIOS.bell,
    before = JSON.stringify(s.starter);
  let sig = '';
  for (let i = 0; i < 10; i++) {
    const r = run(s.starter, s),
      k = JSON.stringify(r.events.map((e) => [e.tick, e.type, e.id]));
    if (sig) assert.equal(k, sig);
    sig = k;
  }
  assert.equal(JSON.stringify(s.starter), before);
});
test('replay data: parents and fragments never overlap in time, last frame covers the result', () => {
  const s = SCENARIOS.bell,
    sim = new Simulation(RAPIER, s.starter, s),
    meta = new Map<number, { born: number; died: number; id: string; parent: string | null }>();
  let last = 0;
  const ticks = new Set<number>();
  while (!sim.ended) {
    sim.step();
    const d = sim.drain();
    d.bodies.forEach((b) => meta.set(b.slot, b));
    d.frames.forEach((f) => {
      last = f.tick;
      ticks.add(f.tick);
    });
  }
  const all = [...meta.values()],
    kids = all.filter((b) => b.parent);
  assert.ok(kids.length);
  for (const k of kids) {
    const p = all.find((b) => b.id === k.parent)!;
    assert.equal(p.died, k.born);
    assert.ok(ticks.has(k.born), 'exact break tick recorded');
  }
  assert.ok(last >= sim.result!.tick);
});
test('challenges: every starter is legal and loses, every challenge has a three star answer', () => {
  const T = (z: number, n: number, dx: number) => row('stone', n, (-(n - 1) * dx) / 2, dx, z, 90);
  const answers = {
    timber: D('timber', [...row('post', 9, -2.8, 0.7, -2.4), ...row('beam', 2, -1.3, 2.6, -2.4)]),
    steps: D('steps', [...T(-2.1, 8, 0.65), ...row('stone', 5, -2.16, 1.08, -2.1)]), // two courses: people climb over one
    bell: D('bell', [...row('post', 9, -3.1, 0.775, -3.6), ...row('post', 7, -3, 1, -3)]),
  };
  for (const id of ['timber', 'steps', 'bell'] as const) {
    const s = SCENARIOS[id];
    for (const bp of [s.starter, answers[id]]) {
      assert.equal(runError(bp, s), null);
      for (const p of bp.pieces) assert.equal(placementError(p, bp.pieces, s), null, `${id} ${p.id}`);
    }
    const a = run(s.starter, s),
      b = run(answers[id], s);
    assert.equal(a.result!.won, false, id);
    assert.equal(b.result!.stars, 3, id);
  }
});
test('portability: export round-trips, malformed files are refused', () => {
  const b = SCENARIOS.bell.starter,
    c = parseBlueprint(JSON.parse(JSON.stringify(b)), SCENARIOS);
  assert.deepEqual(c, b);
  assert.equal(cost(c), cost(b));
  const bad = (f: (x: any) => void) => {
    const x = structuredClone(b);
    f(x);
    assert.throws(() => parseBlueprint(x, SCENARIOS));
  };
  bad((x) => {
    x.version = 7;
  });
  bad((x) => {
    x.scenario = '__proto__';
  });
  bad((x) => {
    x.pieces[0].x = 'a';
  });
  bad((x) => {
    x.pieces[0].x = 50;
  });
  bad((x) => {
    x.pieces[1].id = x.pieces[0].id;
  });
  bad((x) => {
    x.pieces[1].x = x.pieces[0].x;
  });
  bad((x) => {
    x.fastenings[0].b = 'post-99';
  });
  bad((x) => {
    x.scenarioVersion = 9;
  });
  bad((x) => {
    x.pieces[0].kind = 'constructor';
  });
  for (const junk of [null, 3, [], 'x', {}]) assert.throws(() => parseBlueprint(junk, SCENARIOS));
});
test('budget: removing a piece refunds it and its fastenings', () => {
  const b = SCENARIOS.timber.starter,
    left = b.pieces.slice(1);
  assert.equal(cost({ pieces: left, fastenings: pruneFastenings(left, b.fastenings, SCENARIOS.timber.terrain) }), cost(b) - 5);
  assert.equal(
    autoFasten(
      left.map((p) => p.id),
      left,
      [],
      SCENARIOS.timber.terrain,
    ).length,
    left.length,
  );
});
void ({} as Box);
void TUNE;

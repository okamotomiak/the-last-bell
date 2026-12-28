// The dwarves on their way somewhere: by cable where that is quicker, by the same physics as in a fight, and on foot where it would not do.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { stage, D } from './reinforce.lab.ts';
import { hooks } from '../src/game/view/cables.ts';
import { battle, drawn } from './wings.lab.ts';
import { yard } from './people.lab.ts';
import { TRIP } from '../src/sim/travel.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { G, hookOf, WINCH } from '../src/sim/flight.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import type { Blueprint, UnitKind } from '../src/sim/model.ts';
import type { Put } from './designs.ts';

const BOTH = ['vanguard', 'demolitionist'] as UnitKind[], shots = (log: SimEvent[]) => log.filter(e => e.type === 'cable').length;
const wall = (z: number, deep: number, high = 4, wide = 2) => D('timber', Array.from({ length: high }, (_, k) => Array.from({ length: deep }, (_, j) => Array.from({ length: wide * 2 + 1 }, (_, i) => ['stone', (i - wide) * 1.1, z + j * .55, k] as Put)).flat()).flat()) as Blueprint;
type Stage = ReturnType<typeof stage>;
const send = (g: Stage, x: number, y: number, z: number) => g.s.command({ type: 'move', ids: g.us.home.map(u => u.id), x, y, z });
/** Ticks until the first of them stands there. */
function arrives(g: Stage, x: number, y: number, z: number, most = 25) { const u = g.us.home[0], from = g.s.tick; send(g, x, y, z); assert.ok(g.step(most * HZ, () => !u.mem.step && Math.hypot(u.x - x, u.z - z) < .9 && Math.abs(g.us.feet(u) - y) < .3), g.told()); return g.s.tick - from; }
function onFoot<T>(run: () => T): T { const t = TRIP as { most: number }, was = t.most; t.most = 0; try { return run(); } finally { t.most = was; } }

for (const kind of BOTH) {
  test(`a ${kind} sent across the yard travels by cable, unhurt and much sooner than on foot`, () => {
    const time = () => { const g = stage(null, [[kind, -3, -6]], { march: true }); try { const u = g.us.home[0], n = arrives(g, 3, 0, 10); assert.equal(u.hp, u.maxHp); return [n, shots(g.log)]; } finally { g.free(); } };
    const [walks, none] = onFoot(time), [rides, some] = time(); assert.equal(none, 0); assert.ok(some >= 2, `${some} pulls`); assert.ok(rides < walks * .75, `${rides} ticks by cable, ${walks} on foot`);
  });
  test(`nothing moves a travelling ${kind} through the air but his legs, his weight and a taut cable`, () => {
    const g = stage(wall(2, 1), [[kind, 0, -5]], { march: true }); try {
      const u = g.us.home[0]; let was = u.b.rb.linvel(), hook = hookOf(u), low = true, pulls = 0, falls = 0; send(g, 0, 0, 8);
      g.step(12 * HZ, () => {
        const v = u.b.rb.linvel(), up = g.us.feet(u) - g.s.floor(u.x, u.z, g.us.feet(u) + .3) > .06, a = [(v.x - was.x) * HZ, (v.y - was.y) * HZ + G, (v.z - was.z) * HZ], size = Math.hypot(...a);
        if (up && !low) {
          assert.equal(u.mem.step, 'glide'); if (!hook) { falls++; assert.ok(size < .4, `${size.toFixed(1)} m/s² from nowhere`); }
          else { const h = [hook[0] - u.x, hook[1] - u.y, hook[2] - u.z], L = Math.hypot(...h), along = (a[0] * h[0] + a[1] * h[1] + a[2] * h[2]) / L; pulls++; assert.ok(along > -4 && along < WINCH.most + 4, `the cable gives ${along.toFixed(1)} m/s²`); assert.ok(Math.sqrt(Math.max(0, size ** 2 - along ** 2)) < 5, 'something pushes him sideways'); }
        }
        low = !up; was = v; hook = hookOf(u); return false;
      });
      assert.ok(pulls > 8 && falls > 8, `${pulls} ticks on the cable, ${falls} in the air`); assert.ok(Math.hypot(u.x, u.z - 8) < 1, g.told());
    } finally { g.free(); }
  });
  test(`a ${kind} goes up a wall, walks to its edge and rappels down the other side`, () => {
    const g = stage(wall(2, 2), [[kind, 0, -4]], { march: true }); try { const u = g.us.home[0]; arrives(g, 0, 2, 2); g.step(4 * HZ); arrives(g, 0, 0, 8); assert.equal(u.hp, u.maxHp); assert.equal(shots(g.log.filter(e => e.observed)), 2); } finally { g.free(); }
  });
}
test('sent to a wall too far off for his cables, he first travels to where they reach', () => {
  const g = stage(wall(9, 2), [['vanguard' as UnitKind, 0, -9]], { march: true }); try { arrives(g, 0, 2, 9); assert.ok(shots(g.log) >= 2 && !g.log.some(e => e.type === 'noway'), g.told()); } finally { g.free(); }
});
test('a short way he walks', () => { const g = stage(null, [['vanguard' as UnitKind, 0, -4]], { march: true }); try { arrives(g, 0, 0, -1); assert.equal(shots(g.log), 0); } finally { g.free(); } });
test('several of them do not fly into each other', () => {
  const g = stage(null, [-3, -1.5, 0, 1.5, 3].map(x => ['vanguard', x, -6] as [UnitKind, number, number]), { march: true }); try {
    send(g, 0, 0, 9); g.step(12 * HZ); assert.ok(shots(g.log) >= 5); for (const u of g.us.home) assert.ok(u.hp === u.maxHp && u.z > 6 && !g.log.some(e => e.type === 'hurt' || e.type === 'fall'), g.told());
  } finally { g.free(); }
});
test('he does not come down among raiders', () => {
  const g = stage(null, [['vanguard' as UnitKind, 0, -8]], { march: true }); try {
    const u = g.us.home[0]; g.us.recruit('footman', 0, 0); send(g, 0, 0, 9); g.step(10 * HZ, () => { if (u.mem.step === 'scud') for (const o of g.us.raiders) if (o.hp > 0) assert.ok(Math.hypot(o.x - u.x, o.z - u.z) > 1.2, 'he lands on a raider'); return false; });
  } finally { g.free(); }
});
test('both of them can be drawn all the way up, over and across', async () => {
  for (const kind of BOTH) { const id = `${kind}-1`, r = battle({ ...wall(2, 2), units: [{ id, kind, x: 0, y: 0, z: -4, yaw: 0 }] } as Blueprint, yard([], { duration: 60, units: ['guard'], groups: [], march: true } as never), 16 * HZ, {}, sim => { if (sim.tick === 30) sim.command({ type: 'move', ids: [id], x: 0, y: 2, z: 2 }); if (sim.tick === 8 * HZ) sim.command({ type: 'move', ids: [id], x: 0, y: 0, z: 9 }); });
    assert.ok(shots(r.events) >= 2, `${shots(r.events)} pulls`); const d = await drawn(r, id); for (let t = 10; t < r.frames.at(-1)!.tick; t += 5) { d.draw(t); let low = 99; d.skin(v => { low = Math.min(low, v.y); }, 9); assert.ok(low > -.25, `${kind} is drawn ${low.toFixed(2)} m under the ground at ${t}`); } }
});
test('a new order while he is on the cables goes before the old one, and so does Stop', () => {
  for (const kind of BOTH) for (const stop of [false, true]) {
    const g = stage(null, [[kind, -3, -6]], { march: true }); try {
      const u = g.us.home[0]; send(g, 3, 0, 10); g.step(10 * HZ, () => u.mem.step === 'glide'); assert.equal(u.mem.step, 'glide', g.told()); const [x, z] = [u.x, u.z];
      if (stop) g.s.command({ type: 'stay', ids: [u.id] }); else send(g, -6, 0, 2); g.step(9 * HZ);
      if (stop) assert.ok(Math.hypot(u.x - x, u.z - z) < TRIP.most + 1 && Math.hypot(u.x - 3, u.z - 10) > 4 && Math.hypot(u.x + 3, u.z + 6) > 2, `stopped at ${u.x.toFixed(1)}, ${u.z.toFixed(1)}`); else assert.ok(Math.hypot(u.x + 6, u.z - 2) < 1, g.told());
    } finally { g.free(); }
  }
});

for (const kind of BOTH) {
  test(`a ${kind} travels by the upper rim of a gateway when the road below is clear`, () => {
    const g = stage(null, [[kind, 0, -6]], { march: true, terrain: [{ c: [0, 3.3, 3], h: [2, .3, .35] }] });
    try {
      arrives(g, 0, 0, 9);
      const p = g.log.find(e => e.type === 'cable')?.pos;
      assert.ok(p && p[1] > 3.4 && Math.abs(p[2] - 2.65) < .05, String(p));
    } finally { g.free(); }
  });
  test(`a ${kind} uses a tree off the line of travel before resorting to the ground`, () => {
    const g = stage(null, [[kind, 0, -6]], { march: true, terrain: [{ as: 'tree', c: [1.4, 1.6, 4], h: [.25, 1.6, .25] }] });
    try {
      arrives(g, 0, 0, 9);
      const p = g.log.find(e => e.type === 'cable')?.pos;
      const release = g.log.find(e => e.type === 'unhook'), landing = g.log.find(e => e.type === 'skid');
      assert.ok(release && landing && release.tick < landing.tick, 'coasts between release and landing');
      assert.ok(p && p[1] > 3 && Math.abs(p[0] - 1.4) <= .26 && Math.abs(p[2] - 4) <= .26, String(p));
    } finally { g.free(); }
  });
}

test('both flanks in the Old Yard give a travelling dwarf a high tree hook', () => {
  const { terrain, yard, build, entry } = survivalScenario(newSurvival('normal', 1));
  for (const side of [-1, 1]) {
    const x = side * 8.5, g = stage(null, [['vanguard', x, 10]], { march: true, terrain, yard, build, entry });
    try {
      arrives(g, x, 0, 24);
      const p = g.log.find(e => e.type === 'cable')?.pos;
      assert.ok(p && p[1] > 3 && p[2] > build.z1 && p[2] < entry.z0, String(p));
      assert.ok(terrain.some(t => t.as === 'tree' && Math.abs(t.c[0] - p[0]) <= .26 && Math.abs(t.c[2] - p[2]) <= .26));
    } finally { g.free(); }
  }
});

for (const kind of BOTH) test(`a ${kind} swings from the trees of the Orchard, on building ground and out on the field`, () => {
  const { terrain, yard, build, entry } = survivalScenario(newSurvival('normal', 1, 'classic', false, 'orchard')), used = new Set<number>();
  const trees = terrain.map((t, i) => ({ i, x: t.c[0], z: t.c[2] }));
  for (const { i, x, z } of trees) { // past every tree in turn, from the bell's side to the raiders'
    const g = stage(null, [[kind, x + (x > 0 ? -1.3 : 1.3), z - 8]], { march: true, terrain, yard, build, entry });
    try {
      send(g, x + (x > 0 ? -1.3 : 1.3), 0, z + 5); g.step(5 * HZ);
      for (const { pos: p } of g.log.filter(e => e.type === 'cable')) { const t = p && p[1] > 2.4 && trees.find(t => Math.abs(t.x - p[0]) <= .26 && Math.abs(t.z - p[2]) <= .26); if (t) used.add(t.i); }
      assert.equal(g.us.home[0].hp, g.us.home[0].maxHp, `unhurt past tree ${i}`);
    } finally { g.free(); }
  }
  assert.deepEqual(trees.filter(t => !used.has(t.i)), [], 'every tree holds a cable');
});

test('a lone timber post is a usable high anchor', () => {
  const g = stage(D('timber', [['post', 1.2, 4]]), [['vanguard', 0, -6]], { march: true });
  try {
    arrives(g, 0, 0, 9);
    const p = g.log.find(e => e.type === 'cable')?.pos;
    assert.ok(p && p[1] > 2.2 && Math.hypot(p[0] - 1.2, p[2] - 4) < .25, String(p));
  } finally { g.free(); }
});

test('a post that falls during windup no longer supports a shot', () => {
  const bp = D('timber', [['post', 1.2, 4]], null);
  const g = stage(bp, [['vanguard', 0, -6]], { march: true });
  try {
    const u = g.us.home[0], post = g.s.body(bp.pieces[0].id)!;
    send(g, 0, 0, 9);
    assert.ok(g.step(100, () => u.mem.step === 'hitch' && Number(u.mem.ky) > 2));
    post.rb.setTranslation({ x: 6, y: 1.2, z: 4 }, true);
    g.step(22);
    assert.equal(shots(g.log), 0);
    assert.equal(hookOf(u), null);
    assert.ok(u.goal, 'resumes the original order on foot');
  } finally { g.free(); }
});

test('the recorded travel cables retract in flight and rewind to the same anchor', () => {
  const id = 'vanguard-1';
  const bp = D('timber', []);
  bp.units = [{ id, kind: 'vanguard', x: 0, y: 0, z: -6, yaw: 0 }];
  const s = yard([], { march: true, terrain: [{ as: 'tree', c: [1.4, 1.6, 4], h: [.25, 1.6, .25] }] });
  const r = battle(bp, s, 4 * HZ, {}, sim => {
    if (sim.tick === 30) sim.command({ type: 'move', ids: [id], x: 0, y: 0, z: 9 });
  });
  const fired = r.events.find(e => e.type === 'cable'), released = r.events.find(e => e.type === 'unhook');
  assert.ok(fired && released);
  const left = new Vector3(), right = new Vector3(), at = (tick: number) => hooks(r, id, tick, left, right);
  assert.equal(at(fired.tick - 1), false);
  assert.ok(at(fired.tick + 3));
  const anchor = left.clone();
  assert.ok(anchor.y > 3 && left.distanceTo(right) < .2);
  assert.ok(at(released.tick + 3) && left.distanceTo(anchor) > .3);
  assert.equal(at(released.tick + 7), false);
  assert.ok(at(fired.tick + 3) && left.equals(anchor));
});

for (const kind of BOTH) test(`a ${kind} swings straight into a nearby tower climb`, () => {
  const g = stage(null, [[kind, 0, -4]], { march: true, terrain: [{ c: [0, 2.5, 1], h: [2, 2.5, 1] }] });
  try {
    const u = g.us.home[0];
    send(g, 0, 5, 1);
    assert.ok(g.step(8 * HZ, () => u.mem.step === 'wall'), g.told());
    assert.ok(g.us.feet(u) > 1 && hookOf(u), 'meets the wall above ground with the cable still attached');
    assert.ok(g.step(5 * HZ, () => !u.mem.step && g.us.feet(u) > 4.85), g.told());
    assert.equal(shots(g.log), 1);
    assert.ok(!g.log.some(e => e.type === 'skid'));
    assert.equal(u.hp, u.maxHp);
  } finally { g.free(); }
});

test('he catches the side of a high keep without skipping along its foot, then rappels to a distant order', () => {
  const g = stage(null, [['vanguard', 0, 0]], {
    march: true, yard: { x0: -12, x1: 12, z0: -10, z1: 36 },
    terrain: [{ c: [0, 4, 7.5], h: [2.5, 4, 2] }],
  });
  try {
    const u = g.us.home[0];
    arrives(g, 0, 8, 6.5);
    assert.ok(!g.log.some(e => e.type === 'skid'));
    assert.equal(g.log.filter(e => e.steam?.action === 'climb').length, 1);
    arrives(g, 0, 0, 29);
    const drop = g.log.find(e => e.steam?.action === 'drop');
    assert.ok(drop?.steam && drop.steam.metres < 10, 'only the rappel is charged at the edge');
    assert.ok(!g.log.some(e => e.type === 'noway' || e.type === 'fall'));
    assert.equal(u.hp, u.maxHp);
  } finally { g.free(); }
});

for (const [side, x, z] of [['outer', -14, 7], ['middle', -8, 7], ['inner', -10, -8]] as const) test(`dwarves shoulder to shoulder on a castle wall climb over its breast wall and rope down on the ${side} side, unhurt`, () => {
  const fort = FORTS.frost, from = side === 'middle' ? -9.9 : -17.4, g = stage(structuredClone(fort.starter), [0, 1, 2, 3].map(i => ['vanguard', from + i * .75, -1.9, 4.2]) as never, { ...fort, groups: [], impacts: [], engines: [], march: true } as never); try {
    const all = g.us.home; assert.ok(all.every(u => g.us.feet(u) > 4)); send(g, x, 0, z);
    assert.ok(g.step(30 * HZ, () => all.every(u => !u.mem.step && g.us.feet(u) < .3 && Math.hypot(u.x - x, u.z - z) < 3)), g.told()); for (const u of all) assert.equal(u.hp, u.maxHp);
  } finally { g.free(); }
});

for (const [what, gap, from, to] of [['one wall', 0, -7, 9], ['two walls close together', 1.6, -7, 9], ['two walls, back home', 1.6, 8, -7]] as const) test(`dwarves sent over ${what} go up on to it and down the far side`, () => {
  const zs = [2.4, ...(gap ? [1.9 - gap] : [])], bp = D('timber', zs.flatMap(z => Array.from({ length: 5 }, () => Array.from({ length: 46 }, (_, i) => ['stone', -11.7 + i * .52, z, 90] as Put)).flat()), 'mortar') as Blueprint; bp.pieces.forEach((p, i) => { p.y = bp.pieces[i % 230].y; });
  const g = stage(bp, [-1, 0, 1].map(x => ['vanguard', x, from]) as never, { ...siegeScenario({ ...SIEGE0, people: { ...SIEGE0.people, footman: 0 }, engines: [], duration: 120 }), march: true } as never); try {
    send(g, 0, 0, to); assert.ok(g.step(40 * HZ, () => g.us.home.every(u => !u.mem.step && g.us.feet(u) < .3 && Math.hypot(u.x, u.z - to) < 2.5)), g.told());
  } finally { g.free(); }
});

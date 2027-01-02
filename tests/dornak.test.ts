import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, yard, posts, stones, man, Simulation } from './people.lab.ts';
import { RaidBudget, dornaksIn, bodyCost, TROOP_COST, waveBudget } from '../src/sim/armies.ts';
import { aboard, ALONE, BUCKLES, DECK, DEED, DORNAK_POSE, FALLS, LANDS, LIES, POSTS, scaled } from '../src/sim/dornak.ts';
import { longScenario, newVillage, readLong, waveOf } from '../src/sim/village.ts';
import { applyResult, newSurvival, preview, survivalScenario } from '../src/sim/survival.ts';
import type { Person } from '../src/sim/units.ts';
import type { Blueprint, Scenario, V3 } from '../src/sim/model.ts';

const steps = (s: Simulation, n: number) => { for (let i = 0; i < n; i++) s.step(); };
/** Runs until something is so, and says how many ticks that took. */
const until = (s: Simulation, f: () => unknown, most: number) => { let n = 0; while (n < most && !f()) { s.step(); n++; } assert.ok(f(), `not within ${most} ticks: ${s.units.list.map(u => `${u.id} ${u.state} ${u.reason} ${u.x.toFixed(1)},${u.z.toFixed(1)}`).join('; ')}`); return n; };
function stage(bp: Blueprint, x: number, z: number, o: Partial<Scenario> = {}): { s: Simulation; u: Person; crew: Person[] } {
  const s = new Simulation(RAPIER, bp, yard([], { duration: 200, ...o })); steps(s, 95); s.drain(); const u = s.units.recruit('dornak', x, z); return { s, u, crew: aboard(s.units, u) };
}
/** A place on it: left, up and forward of the body it walks with. */
const on = (s: Simulation, u: Person, x: number, y: number, z: number): V3 => { const c = Math.cos(u.yaw), n = Math.sin(u.yaw); return [u.x + x * c + z * n, s.units.feet(u) + y, u.z - x * n + z * c]; };

for (const [name, bp] of [['wood', () => D('timber', posts())], ['stone', () => D('timber', stones(3), 'mortar')]] as const) test(`it breaks through ${name}, kneels inside and lets three bowmen down who fight on foot`, () => {
  const { s, u, crew } = stage(bp(), .5, 8), wall = s.bp.pieces[0].z;
  try {
    assert.equal(crew.length, 3); assert.ok(crew.every(o => o.type === 'bowman'));
    until(s, () => u.deed?.kind === 'ram', 900); const start = u.deed!.start; assert.equal(u.pose, DORNAK_POSE.ram);
    until(s, () => u.deed?.hit, 200); assert.ok(Math.abs(s.tick - start - DEED.ram * LANDS) < 3, 'a wind-up of over a second before it lands');
    until(s, () => u.deed?.kind === 'kneel', 2400); const broke = s.drain().events.filter(e => (e.type === 'split' || e.type === 'fracture') && e.other === u.id).length;
    assert.ok(broke >= 2 && broke / Number(u.mem.rams) >= .6, `${broke} pieces in ${u.mem.rams} blows`); assert.ok(Number(u.mem.rams) <= 9, `${u.mem.rams} blows`);
    assert.equal(aboard(s.units, u).length, 3); assert.ok(u.z < wall - 1.3, `it kneels at ${u.z.toFixed(1)} with the wall at ${wall}`); const down: number[] = [];
    until(s, () => { const n = 3 - aboard(s.units, u).length; while (down.length < n) down.push(s.tick); return n === 3; }, 500);
    assert.ok(down[1] - down[0] > 30 && down[2] - down[1] > 30, 'one after another'); for (const o of crew) assert.ok(s.units.feet(o) < .5 && o.hp === o.maxHp, `${o.id} stands on the ground unhurt`);
    for (const o of crew) assert.ok(o.z < wall - .3, `${o.id} came down at ${o.z.toFixed(1)}, outside the wall at ${wall}`);
    until(s, () => s.ended, 1800); assert.equal(s.result!.won, false); assert.ok(!s.units.war.reach(u) || u.state === 'retreat');
  } finally { s.free(); }
});

test('the bowmen stand still on the boards while it walks, turns and rams, and shoot from up there', () => {
  const { s, u, crew } = stage(man(D('timber', posts()), 'guard', 0, -4.5), 2.5, 9);
  try {
    let worst = 0, high = 9; const yaw = [9, -9];
    for (let i = 0; i < 1500 && u.deed?.kind !== 'kneel'; i++) {
      s.step(); yaw[0] = Math.min(yaw[0], u.yaw); yaw[1] = Math.max(yaw[1], u.yaw);
      for (const o of crew) if (o.mem.ride) { const [x, z] = POSTS[Number(o.mem.post)], p = on(s, u, x, DECK, z); const q = s.pos(o.b), w = s.pos(u.b); // where the world has carried both of them
        const at = [p[0] - u.x + w[0], p[2] - u.z + w[2]]; worst = Math.max(worst, Math.hypot(q[0] - at[0], q[2] - at[1])); high = Math.min(high, s.units.feet(o)); }
    }
    assert.ok(yaw[1] - yaw[0] > .15, 'it turned on the way'); assert.ok(worst < .008, `slid ${worst.toFixed(3)}`); assert.ok(high > DECK - .1);
    assert.ok(s.drain().events.some(e => e.type === 'hurt' && e.id.startsWith('guard')) || s.units.home[0].hp < s.units.home[0].maxHp, 'the guard was shot at from above');
  } finally { s.free(); }
});

test('with nothing in its way it breaks nothing, walks up and kneels short of the bell', () => {
  const { s, u } = stage(D('timber', []), 0, 8);
  try { until(s, () => u.deed?.kind === 'kneel', 1500); assert.ok(!u.mem.rams); const d = Math.hypot(u.x - s.s.bell[0], u.z - s.s.bell[2]); assert.ok(d > 6.5 && d < 9, `kneels ${d.toFixed(1)} m from the bell`); } finally { s.free(); }
});

test('its crew killed on the way, it calms, holds nothing up, turns and walks out the way it came', () => {
  const { s, u, crew } = stage(D('timber', posts()), 0, 9);
  try {
    steps(s, 120); for (const o of crew) s.units.hurt(o, 9, 'archer-1', 'Hit by an arrow', 'arrow'); steps(s, 8);
    assert.equal(u.state, 'retreat'); assert.equal(u.deed?.kind, 'settle'); assert.ok(s.units.done(), 'the wave no longer waits for it'); assert.ok(!u.mem.rams);
    s.units.recruit('footman', 6, 9).hold = 1e6; // the wave goes on without it
    const z = u.z; until(s, () => u.b.gone, 1600); assert.ok(u.z > z + 1.5, 'it left by the entry'); assert.equal(s.drain().events.filter(e => e.type === 'retreat' && e.id === u.id).length, 1);
  } finally { s.free(); }
});

test('struck hard while it leaves it charges the one who did it, once, and then goes on leaving', () => {
  const { s, u, crew } = stage(man(man(D('timber', []), 'knight', 1.5, 1), 'archer', -5, -2), 0, 6);
  try {
    s.units.recruit('footman', 6, 9).hold = 1e6; // the wave goes on without it
    for (const o of crew) s.units.hurt(o, 9, 'x', 'Hit'); steps(s, DEED.settle + 60); assert.equal(u.state, 'retreat'); const by = s.units.home[0];
    s.units.hurt(u, .5, 'archer-1', 'Hit by an arrow', 'arrow'); steps(s, 2); assert.ok(!u.mem.charged, 'a small sting does not stop it'); const pace = u.pace;
    s.units.hurt(u, 3, by.id, 'Hit'); steps(s, 2); assert.equal(u.mem.job, 'charge'); assert.ok(u.pace > pace * 2); 
    const hp = by.hp; until(s, () => u.deed?.kind === 'ram' && u.deed.hit, 600); assert.ok(by.hp < hp, 'the one who hit it is tossed');
    until(s, () => !u.mem.until, 600); assert.ok(Math.abs(u.pace - pace) < .01); s.units.hurt(u, 3, by.id, 'Hit'); steps(s, 3); assert.notEqual(u.mem.job, 'charge', 'only once');
    until(s, () => u.b.gone, 2000);
  } finally { s.free(); }
});

test('arrows glance off brow, shoulders, spine and boards, and get into throat, belly and legs. Stones, bolts and fire count in full', () => {
  const { s, u } = stage(D('timber', []), 0, 8);
  try {
    const dir: V3 = [0, 0, 1], shot = (x: number, y: number, z: number, how = 'Hit by an arrow') => { const hp = u.hp; s.units.arrow(u.b, dir, 'archer-1', how, on(s, u, x, y, z)); return hp - u.hp; };
    for (const p of [[0, 1.9, 1.7], [.7, 1.9, .3], [0, 2.3, -1.5], [.8, 2.6, -.4]] as V3[]) { assert.ok(scaled(s.units, u, on(s, u, ...p))); assert.equal(shot(...p), 0); }
    for (const p of [[0, 1.2, 1.6], [.6, .9, -.6], [.86, .5, .8]] as V3[]) assert.equal(shot(...p), .5); assert.equal(u.wounds.length, 3); assert.ok(u.wounds.some(w => w.part === 'armL'));
    const take = (n: number, how: 'cut' | 'burn' | 'spike') => { const hp = u.hp; s.units.hurt(u, n, 'x', 'Hit', how); return +(hp - u.hp).toFixed(3); }; assert.equal(take(1, 'cut'), .35); assert.equal(take(1, 'burn'), 1); assert.equal(take(5, 'spike'), 5);
    const hp = u.hp; s.boulder([u.x, 1.7, u.z - 5], [0, 1, 17], 120, 'home'); steps(s, 40); assert.ok(hp - u.hp > 2, `a siege stone took ${hp - u.hp}`);
  } finally { s.free(); }
});

test('an arrow meets the riders and the drawn beast, not the narrow body it walks with', () => {
  const { s, u, crew } = stage(D('timber', []), 0, 8);
  try {
    steps(s, 30); const shoot = (to: V3) => { const from: V3 = [to[0] + 7, to[1], to[2]]; s.shots.loose('archer-1', 'home', from, [-30, .2, 0]); steps(s, 30); };
    const o = crew[1]; shoot([o.x, o.y + .3, o.z]); assert.ok(o.hp < o.maxHp, 'a rider above the rail is hit');
    const hp = u.hp; shoot(on(s, u, 0, 1, -1.5)); assert.ok(u.hp < hp || Number(u.mem.glanced) > 0, 'its hindquarters stop an arrow'); const was = u.hp; shoot(on(s, u, 0, 1.45, 1.8)); assert.equal(+(was - u.hp).toFixed(2), .5, 'the throat is soft');
  } finally { s.free(); }
});

test('a rider struck by a stone is knocked off, falls clear and, if he lives, carries on on foot', () => {
  const { s, u, crew } = stage(D('timber', []), 0, 9);
  try {
    steps(s, 60); const o = crew[2]; o.hp = o.maxHp = 9; s.boulder([o.x + 4, o.y + .2, o.z - .25], [-14, .6, 0], 20, 'home'); until(s, () => !o.mem.ride, 60); assert.equal(o.state, 'fallen'); assert.ok(o.hp < 9);
    assert.equal(aboard(s.units, u).length, 2); until(s, () => o.state !== 'fallen' && s.units.feet(o) < .3, 400); const z = o.z; steps(s, 200); assert.ok(o.z < z - .5 || o.pose === 2, 'he goes on with the attack'); assert.ok(Math.abs(o.x - u.x) > .7 || Math.abs(o.z - u.z) > 2, 'not inside the beast');
    const p = crew[1]; s.units.hurt(p, 1, 'fire', 'Burnt', 'burn'); assert.ok(p.hp < p.maxHp && p.mem.ride); s.units.hurt(p, 9, 'fire', 'Burnt', 'burn'); steps(s, 90); assert.equal(p.state, 'down'); assert.ok(s.units.feet(p) < 1, 'the dead come down too');
  } finally { s.free(); }
});

test('killed with its crew aboard it goes down slowly, they are thrown clear, and its side crushes who stands there', () => {
  const { s, u, crew } = stage(man(man(D('timber', []), 'knight', 6, -5), 'knight', -6, -5), 0, 5);
  try {
    steps(s, 10); s.units.hurt(u, 99, 'x', 'End'); steps(s, 3); assert.equal(u.state, 'down'); assert.equal(aboard(s.units, u).length, 3, 'still aboard as it buckles');
    const up = s.rotation(u.b); steps(s, BUCKLES + 20); assert.equal(aboard(s.units, u).length, 0); assert.ok(crew.every(o => o.state !== 'down')); for (const o of crew) o.hold = 1e6; s.units.recruit('footman', 6, 9).hold = 1e6; s.units.home.forEach((o, i) => { o.hold = 1e6; const x = i ? 1.7 : -1.7; o.b.rb.setTranslation({ x, y: o.y, z: u.z - .4 }, true); }); steps(s, FALLS - BUCKLES);
    assert.equal(s.drain().events.filter(e => e.type === 'slam' && e.id === u.id).length, 1); assert.ok(s.units.home.some(o => o.hp < o.maxHp), 'someone under it was hurt'); assert.ok(Math.abs(up[0]) + Math.abs(up[2]) < .01);
    steps(s, 200); assert.ok(!u.b.gone); const n = LIES - (s.tick - u.since) + 3; steps(s, n); assert.ok(u.b.gone);
  } finally { s.free(); }
});

test('it shoulders aside its own side and tramples a foe it walks over', () => {
  const { s, u } = stage(man(D('timber', []), 'guard', 0, 1), 0, 8);
  try {
    const mate = s.units.recruit('footman', .3, 6), foe = s.units.home[0]; foe.hold = 1e6; foe.hp = foe.maxHp = 99; steps(s, 60); mate.hold = 1e6; u.mem.tossAt = 1e9; // no tusks this time
    until(s, () => foe.mem.trod, 900); assert.match(foe.reason, /Trampled by the Dornak/); assert.equal(mate.hp, mate.maxHp); assert.ok(u.z < 3.5, 'nobody stopped it');
  } finally { s.free(); }
});

test('someone at its face is swept aside, with a warning and a pause before the next', () => {
  const { s, u } = stage(man(D('timber', []), 'knight', 0, 4), 0, 8);
  try { until(s, () => u.deed?.kind === 'toss', 900); const k = s.units.home[0], hp = k.hp, t = u.deed!.start; until(s, () => u.deed?.hit, 100); assert.ok(s.tick - t >= 45); assert.ok(k.hp < hp || Math.hypot(k.x - u.x, k.z - u.z) > 3); assert.ok(Number(u.mem.tossAt) - t >= 300); } finally { s.free(); }
});

test('it takes whoever comes up behind it with its tail, and stamps on a crowd at its forefeet', () => {
  const { s, u } = stage(D('timber', []), 0, 8);
  try {
    steps(s, 30); const put = (x: number, f: number) => { const o = s.units.recruit('guard', u.x + Math.cos(u.yaw) * x + Math.sin(u.yaw) * f, u.z - Math.sin(u.yaw) * x + Math.cos(u.yaw) * f); o.side = 'home'; o.b.side = 'home'; o.hp = o.maxHp = 20; o.hold = 1e6; return o; };
    const back = put(.2, -3.2), mate = s.units.recruit('footman', u.x - Math.sin(u.yaw) * 3.2 + Math.cos(u.yaw) * -.9, u.z - Math.cos(u.yaw) * 3.2); mate.hold = 1e6; until(s, () => u.deed?.kind === 'tail', 60); until(s, () => u.deed?.hit, 100); assert.ok(back.hp < 20); assert.match(back.reason, /tail/); assert.doesNotMatch(mate.reason, /tail/, 'not its own');
    until(s, () => !u.deed, 100); const at = Number(u.mem.tailAt) - s.tick; assert.ok(at > 200, 'a pause before the next');
    const crowd = [put(-.9, 1.5), put(.9, 1.5), put(1.4, .8)]; until(s, () => u.deed?.kind === 'stomp', 60); until(s, () => u.deed?.hit, 100); assert.ok(crowd.filter(o => o.hp < 20 || o.state === 'fallen').length >= 2, crowd.map(o => o.reason).join()); assert.ok(Number(u.mem.stompAt) - s.tick > 400);
  } finally { s.free(); }
});

test('shut away from every wall it can break, it lets its riders down where it stands', () => {
  // a moat too wide for it to cross, from rock to rock
  const { s, u, crew } = stage(D('timber', []), 0, 9, { terrain: [...yard([]).terrain, { c: [0, 1.5, 4], h: [14, 1.5, .5] }] });
  try { until(s, () => u.deed?.kind === 'kneel', 2400); until(s, () => aboard(s.units, u).length === 0, 500); assert.ok(crew.every(o => s.units.feet(o) < .4)); until(s, () => u.state === 'retreat', 200); assert.ok(!u.mem.rams); } finally { s.free(); }
});

test('hurt badly it bellows, and that goes through whoever is near', () => {
  const { s, u } = stage(man(man(D('timber', []), 'guard', 0, 3), 'guard', 0, -6), 0, 9);
  try { steps(s, 5); const [near, far] = s.units.home, a = near.stress, b = far.stress; s.units.hurt(u, 3, 'x', 'Hit by a stone'); assert.equal(u.deed?.kind, 'bellow'); assert.ok(near.stress > a + .5, `${a} to ${near.stress}`); assert.ok(far.stress <= b + .01); } finally { s.free(); }
});

test('the bold march beside it: a scare counts half', () => {
  const { s, u } = stage(D('timber', []), 0, 9);
  try { const a = s.units.recruit('footman', 2.6, 9), b = s.units.recruit('footman', 9, 9); steps(s, 45); assert.ok(a.mem.led && !b.mem.led); a.stress = b.stress = 0; s.units.daunt(a, 2); s.units.daunt(b, 2); assert.ok(a.stress < b.stress * .7, `${a.stress} and ${b.stress}`); assert.ok(u.hp > 0); } finally { s.free(); }
});

test('the same battle twice is the same battle', () => {
  const go = () => { const { s } = stage(man(man(D('timber', posts()), 'archer', 1, -4.6), 'guard', 0, -5), .3, 9); try { steps(s, 1500); return s.units.list.map(u => [u.id, u.x, u.y, u.z, u.hp, u.yaw, u.state]); } finally { s.free(); } };
  assert.deepEqual(go(), go());
});

test('a wave pays for it, and only classic waves from the ninth carry one', () => {
  assert.deepEqual(Array.from({ length: 28 }, (_, i) => dornaksIn(i + 1)).map((n, i) => n ? [i + 1, n] : 0).filter(Boolean), [[9, 1], [12, 1], [15, 1], [18, 1], [21, 1], [24, 2], [27, 2]]);
  const budget = new RaidBudget(9, 'normal', false), room = budget.slots;
  budget.recruit('dornak');
  assert.equal(room - budget.slots, 1 + POSTS.length);
  assert.equal(waveBudget(9,'normal',false) - budget.left, bodyCost('dornak') + POSTS.length * TROOP_COST.bowman);
  const poor = new RaidBudget(1, 'easy', true);
  poor.recruit('dornak');
  assert.deepEqual(poor.people, {}, 'too poor a wave');
  budget.slots = POSTS.length;
  budget.recruit('dornak');
  assert.equal(budget.people.dornak, 1, 'no room for mount and riders');
  for (const army of ['zombies', 'fantasy'] as const) for (let n = 1; n < 31; n++) assert.ok(!waveOf(4, n, 'hard', army).people.dornak);
  const w = waveOf(1, 12, 'hard', 'classic'); assert.equal(w.people.dornak, 1);
  const s9 = { ...newSurvival('normal', 1), wave: 9 }, p = preview(s9); assert.equal(survivalScenario(s9).groups.find(g => g.type === 'dornak')?.count, 1); assert.ok(p.list.includes('1 Dornak') && p.list.includes('3 riders')); assert.match(p.warning, /Dornak/);
  assert.ok(!survivalScenario({ ...s9, wave: 8 }).groups.some(g => g.type === 'dornak'));
});

test('a saved village keeps it with the riders it had left', () => {
  const n = newVillage('normal', 3), s = new Simulation(RAPIER, n.blueprint, longScenario(n.village));
  try {
    steps(s, 60); const e = s.s.entry, u = s.units.recruit('dornak', 0, e.z0 + 1); steps(s, 30); s.units.hurt(aboard(s.units, u)[1], 9, 'x', 'Hit'); u.hp -= 4; steps(s, 30);
    const r = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } }))); assert.deepEqual(r.village.raid.map(o => [o.type, o.crew]), [['dornak', 2]]);
    const t = new Simulation(RAPIER, r.blueprint, longScenario(r.village)); try { steps(t, 60); const v = t.units.list.find(o => o.type === 'dornak')!; assert.equal(aboard(t.units, v).length, 2); assert.equal(v.hp, u.hp); assert.equal(t.units.list.filter(o => o.type === 'bowman').length, 2); } finally { t.free(); }
  } finally { s.free(); }
});

test('one hard blow while the way is open does not hold it up for long', () => {
  const go = (blow: number) => { const { s, u } = stage(D('timber', []), 0, 8); try { steps(s, 120); if (blow) s.units.hurt(u, blow, 'x', 'Hit by a stone', 'blow'); return until(s, () => u.deed?.kind === 'kneel', 1800); } finally { s.free(); } };
  const calm = go(0), hurt = go(3); assert.ok(hurt - calm < 200, `${hurt - calm} ticks later than unhurt`);
});

for (const [name, bp] of [['wood', () => D('timber', posts())], ['stone', () => D('timber', stones(5), 'mortar')]] as const) test(`it turns like a heavy animal in front of ${name}, and does not swing between two pieces of it`, () => {
  const { s, u } = stage(bp(), -4, 8);
  try {
    let was = u.yaw, most = 0; const yaws: number[] = [];
    for (let i = 0; i < 3000 && u.deed?.kind !== 'kneel'; i++) { s.step(); const d = u.yaw - was, turn = Math.atan2(Math.sin(d), Math.cos(d)); most = Math.max(most, Math.abs(turn)); yaws.push((yaws.at(-1) ?? 0) + turn); was = u.yaw; }
    assert.ok(most < .0115, `${(most * 60 * 57.3).toFixed(0)} degrees a second`);
    let swung = 0; for (let i = 60; i < yaws.length; i++) swung = Math.max(swung, Math.abs(yaws[i] - yaws[i - 60])); assert.ok(swung < .7, `${(swung * 57.3).toFixed(0)} degrees within a second`);
  } finally { s.free(); }
});

test('calmed inside a closed wall it leaves the standing wall alone at first', () => {
  const { s, u, crew } = stage(D('timber', posts()), 0, -4.6);
  s.units.recruit('footman', 6, 9).hold = 1e6; // the wave goes on without it
  try { steps(s, 5); for (const o of crew) s.units.hurt(o, 9, 'x', 'Hit'); steps(s, 25 * 60); assert.equal(u.state, 'retreat'); assert.equal(u.reason, 'Waiting for a way out'); assert.ok(!u.mem.rams, `${u.mem.rams} blows`); } finally { s.free(); }
});

test('Survival pays for a Dornak whose riders are beaten, not for one that let them down', () => {
  const pay = (why?: string) => { const q = { ...newSurvival('normal', 1), wave: 9 }, h = applyResult(q, { won: true, reason: 'x', tick: 3000, events: why ? [{ tick: 2000, type: 'retreat', id: 'dornak-1', inferred: why, contacts: [] }] : [], survey: q.blueprint, frameIntact: true } as never).history.at(-1)!; return [h.earned, h.down]; };
  const none = pay(), beaten = pay(ALONE); assert.deepEqual(pay('Its riders are down, walking home'), none); assert.equal(beaten[1], none[1] + 1); assert.ok(beaten[0] > none[0]);
  // and that is what the battle says
  for (const kill of [true, false]) { const { s, u, crew } = stage(D('timber', []), 0, 8); try { if (kill) for (const o of crew) s.units.hurt(o, 9, 'x', 'Hit'); until(s, () => u.state === 'retreat', 2400); assert.equal(s.drain().events.find(e => e.type === 'retreat' && e.id === u.id)!.inferred === ALONE, kill); } finally { s.free(); } }
});

test('a Dornak never climbs a ladder or a tower, though a man and a troll do', () => {
  const g = new Simulation(RAPIER, D('timber', []) as Blueprint, yard([], { duration: 200 })); steps(g, 95); try {
    const n = g.nav, from: [number, number] = [0, 8], to: [number, number] = [0, -8], a = n.cell(...from), b = n.cell(...to), climbs = (size: number) => { const c = n.path(...from, ...to, .5, size, 1).cells; return c.some((x, i) => x === a && c[i + 1] === b); };
    n.links.push({ id: 'ladder-9', a, b, cost: .1, via: [], rate: 1 });
    assert.deepEqual([0, 1, 2, 3].map(climbs), [true, true, true, false]);
  } finally { g.free(); }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stones } from './people.lab.ts';
import { stage, type Man } from './reinforce.lab.ts';
import type { Put } from './designs.ts';
import { BATS_STAY, FLOCK, SKIM, dazed, lonely } from '../src/sim/air.ts';
import { braced, pointed } from '../src/sim/pikes.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import type { Blueprint } from '../src/sim/model.ts';
import { HZ } from '../src/sim/tune.ts';

test('a flock spoils the aim of archers for a while, hardly hurts them, and then goes', () => {
  const g = stage(null, [['archer', 0, 0], ['archer', 1, 0]]); try {
    g.us.recruit('batSwarm', 0, 9); assert.equal(g.of('batSwarm').length, FLOCK); for (const o of g.us.home) o.hp = o.maxHp = 30; for (const b of g.of('batSwarm')) b.hp = b.maxHp = 90;
    let blind = 0; g.step(BATS_STAY, () => { blind += +g.us.home.some(o => dazed(g.us, o)); return false; }); assert.ok(blind > 300, `${blind}`); assert.ok(g.us.home.every(o => o.hp > 22), g.told());
    g.step(8 * HZ); assert.ok(g.us.home.every(o => !dazed(g.us, o))); assert.equal(g.of('batSwarm').length, 0, g.told());
  } finally { g.free(); }
});
test('killing one bat leaves the others flying', () => { const g = stage(null, [['guard', 0, -4]]); try { const u = g.us.recruit('batSwarm', 0, 9); g.step(60); g.us.hurt(u, 1, 'x', 'Test', 'arrow'); g.step(60); const up = g.of('batSwarm').filter(o => o.state !== 'down'); assert.equal(up.length, FLOCK - 1); assert.ok(up.every(o => g.us.feet(o) > .5)); } finally { g.free(); } });

test('the harpy takes somebody alone and leaves a pair together', () => {
  const g = stage(null, [['archer', 0, 0]]), h = stage(null, [['guard', 0, 0], ['guard', 1, 0]]); try {
    const u = g.us.recruit('harpy', 0, 9), a = g.us.home[0]; a.hp = a.maxHp = 9; assert.ok(g.step(700, () => a.mem.caught), g.told()); let both = 0; assert.ok(g.step(900, () => { both += +(g.us.list.filter(o => o.mem.prey === a.id).length !== 1 && !!a.mem.caught); return !a.mem.caught; }), g.told()); assert.equal(both, 0); g.step(200); assert.ok(a.hp < 9 && a.hp >= 6, `fell once: ${a.hp}`); assert.ok(!a.mem.ride && able(a.state), g.told()); assert.ok(u.hp > 0);
    h.us.recruit('harpy', 0, 9); assert.ok(!lonely(h.us, h.us.home[0])); assert.ok(!h.step(900, () => h.us.home.some(o => o.mem.caught)), h.told());
  } finally { g.free(); h.free(); }
});
const able = (s: string) => s !== 'climb';
test('a harpy that is killed lets go at once, and whoever it held can stand up again', () => {
  const g = stage(null, [['guard', 0, 0]]); try { const u = g.us.recruit('harpy', 0, 9), a = g.us.home[0]; assert.ok(g.step(700, () => a.mem.caught && g.us.feet(a) > .9), g.told()); g.us.hurt(u, 99, 'x', 'Test', 'arrow'); g.step(2); assert.ok(!a.mem.caught); g.step(400); assert.ok(a.hp > 0 && !a.mem.ride && a.state !== 'fallen', g.told()); assert.ok(g.us.feet(a) < .2); } finally { g.free(); }
});
test('the eagle takes a captive back, sets them down unhurt and stays; a pair comes, once', () => {
  const g = stage(null, [['guard', 0, 0]], { calls: { eagle: 1 } }); try {
    const a = g.us.home[0], u = g.us.recruit('harpy', 0, 9); u.hp = u.maxHp = 50; g.step(120); assert.ok(g.step(700, () => a.mem.caught === u.id), g.told()); u.mem.from = g.s.tick + 600; const hp = a.hp; g.s.command({ type: 'summon', who: 'eagle' }); g.s.command({ type: 'summon', who: 'eagle' }); assert.equal(g.of('giantEagle').length, 2, 'they come in a pair, and once');
    if (!g.step(600, () => String(a.mem.caught).startsWith('giantEagle'))) assert.fail(g.told()); const by = a.mem.caught as string; assert.equal(g.us.list.filter(o => o.mem.prey === a.id).length, 1); assert.ok(g.step(400, () => !a.mem.caught && !a.mem.ride), g.told()); g.step(5); assert.equal(a.hp, hp); assert.ok(g.us.feet(a) < .3); g.step(600); assert.ok(g.us.find(by)!.hp <= 0 || g.of('giantEagle').some(e => e.id === by && e.reason !== 'Flying home'), g.told());
  } finally { g.free(); }
});
test('eagles stay for as long as anybody is left, however often they have struck, and go home soon after the last', () => {
  const g = stage(null, [['guard', 0, -4]], { calls: { eagle: 1 } }); try {
    const foe = g.us.recruit('footman', 0, 9); foe.hp = foe.maxHp = 999; foe.nerve = Infinity; g.s.command({ type: 'summon', who: 'eagle' }); g.step(5); let least = 2; g.step(60 * HZ, () => { least = Math.min(least, g.of('giantEagle').length); return false; });
    assert.equal(least, 2, g.told()); assert.ok(g.said(/Struck by a giant eagle/) > 6 || foe.hp < 980, `${foe.hp}`); g.s.remove(foe.b); assert.ok(g.step(20 * HZ, () => !g.of('giantEagle').length), g.told());
  } finally { g.free(); }
});
test('eagles strike shield bearers and trolls only when nobody softer is in the open, and do not circle while one is left', () => {
  const g = stage(null, [['guard', 0, -4]], { calls: { eagle: 1 } }); try {
    const tough = (['shield', 'troll', 'footman', 'bowman'] as const).map((k, i) => { const u = g.us.recruit(k, i * 3 - 4, 9); u.hp = u.maxHp = 999; u.nerve = Infinity; g.us.root(u, 1e6); return u; }), [shield, troll, foot, covered] = tough;
    g.s.roofOver = ((x: number, _y: number, z: number) => Math.hypot(x - covered.x, z - covered.z) < 1 ? {} : null) as typeof g.s.roofOver;
    g.s.command({ type: 'summon', who: 'eagle' }); g.step(2); assert.deepEqual(g.of('giantEagle').map(e => e.mem.mark), [foot.id, foot.id], g.told()); g.step(10 * HZ); assert.ok(foot.hp < 999, g.told()); assert.equal(covered.hp, 999, g.told());
    g.s.remove(foot.b); g.step(20 * HZ); assert.ok(shield.hp + troll.hp < 1998, g.told()); assert.equal(covered.hp, 999, g.told());
  } finally { g.free(); }
});
test('a short pause between two groups does not send the eagles home, a long one does', () => {
  for (const [t, stay] of [[18, true], [90, false]] as const) { const g = stage(null, [['guard', 0, -4]], { calls: { eagle: 1 }, groups: [{ t: 0, count: 1, type: 'footman' }, { t, count: 1, type: 'footman' }] } as Parameters<typeof stage>[2]); try {
    g.s.command({ type: 'summon', who: 'eagle' }); g.step(30); for (const u of g.of('footman')) g.s.remove(u.b); g.step(14 * HZ); assert.equal(g.of('giantEagle').length, stay ? 2 : 0, `${t}: ${g.told()}`);
  } finally { g.free(); } }
});
test('eagles called before anybody has come wait for them', () => {
  const g = stage(null, [['guard', 0, -4]], { calls: { eagle: 1 }, groups: [{ t: 40, count: 1, type: 'footman' }] } as Parameters<typeof stage>[2]); try { g.s.command({ type: 'summon', who: 'eagle' }); g.step(38 * HZ); assert.equal(g.of('giantEagle').length, 2, g.told()); } finally { g.free(); }
});
test('an eagle shot down with someone in its claws drops them alive', () => { const g = stage(null, [['guard', 0, 0]], { calls: { eagle: 1 } }); try { const a = g.us.home[0], u = g.us.recruit('harpy', 0, 9); u.hp = 50; g.step(700, () => a.mem.caught); g.s.command({ type: 'summon', who: 'eagle' }); u.mem.from = g.s.tick + 600; assert.ok(g.step(600, () => String(a.mem.caught).startsWith('giantEagle')), g.told()); g.us.hurt(g.us.find(a.mem.caught as string)!, 99, 'x', 'Test', 'arrow'); g.step(300); assert.ok(!a.mem.caught && !a.mem.ride && a.hp > 0, g.told()); } finally { g.free(); } });
test('an eagle whose captive is gone from the field flies on', () => { const g = stage(null, [['guard', 0, 0]], { calls: { eagle: 1 } }); try { const a = g.us.home[0], u = g.us.recruit('harpy', 0, 9); u.hp = u.maxHp = 50; assert.ok(g.step(700, () => a.mem.caught === u.id), g.told()); u.mem.from = g.s.tick + 600; g.s.command({ type: 'summon', who: 'eagle' });
  assert.ok(g.step(600, () => String(a.mem.caught).startsWith('giantEagle')), g.told()); g.s.remove(a.b); g.step(120); } finally { g.free(); } });

test('the wyvern hurts nobody until it stands on the ground, and not on ground somebody holds', () => {
  const g = stage(null, [['guard', 0, 0], ['archer', 1.2, 0]]); try {
    const u = g.us.recruit('wyvern', 0, 9); u.hp = u.maxHp = 90; for (const o of g.us.home) o.hp = o.maxHp = 60; let early = 0, shot = 0; g.step(1500, () => { const hurt = g.log.filter(e => e.type === 'hurt' && e.other === u.id).length; if (hurt > shot) { shot = hurt; early += +!!u.mem.ride; } return false; }); assert.ok(shot > 0, g.told()); assert.equal(early, 0, 'hurt from the air');
    const land = g.log.find(e => e.type === 'slam' && e.id === u.id)!; assert.ok(land); assert.ok(g.us.home.every(o => Math.hypot(o.home[0] - land.pos[0], o.home[2] - land.pos[2]) > 1.4));
  } finally { g.free(); }
});
test('a wyvern that comes down out of reach walks over and bites', () => { const g = stage(null, [['guard', 0, -2]]); try { const a = g.us.home[0]; a.hp = a.maxHp = 50; const u = g.us.recruit('wyvern', 0, 9); assert.ok(g.step(1500, () => !u.mem.ride && u.mem.idle), g.told()); let walked = 0; assert.ok(g.step(900, () => { walked += +/^Stalking/.test(u.reason); return a.hp < 50; }), g.told()); assert.ok(g.step(900, () => a.hp < 48), g.told()); } finally { g.free(); } });
test('a wyvern does not land with its tail through a wall when there is open ground', () => { const g = stage(D('timber', stones(4, 3), 'mortar') as Blueprint, [['guard', 0, -.4]]); try { const u = g.us.recruit('wyvern', 0, 9); u.hp = u.maxHp = 50; assert.ok(g.step(1500, () => !u.mem.ride && g.us.feet(u) < .3), g.told()); const f = g.us.home[0], d = Math.hypot(u.x - f.x, u.z - f.z), tail = u.z + (u.z - f.z) / d * 2.4; assert.ok(tail < 2.74 || u.z > 3.4, `stands at ${u.z.toFixed(1)}, tail at ${tail.toFixed(1)}`); } finally { g.free(); } });

test('a harpy goes for the archer first, though a guard alone is nearer', () => { const g = stage(null, [['guard', 0, 3], ['archer', 0, -5]]); try { for (const o of g.us.home) o.hp = o.maxHp = 20; g.us.recruit('harpy', 0, 9); assert.ok(g.step(900, () => g.us.home.some(o => o.mem.caught)), g.told()); assert.equal(g.us.home.find(o => o.mem.caught)!.type, 'archer'); } finally { g.free(); } });
test('a wyvern lands by the engine and tears it down before it hunts anybody', () => {
  const g = stage(D('timber', [['ballista', 0, -5]]) as Blueprint, [['guard', 4, 3]]); try { const guard = g.us.home[0]; guard.hp = guard.maxHp = 90; const u = g.us.recruit('wyvern', 0, 9); u.hp = u.maxHp = 90; const e = g.s.engines.list.find(e => e.type === 'ballista')!; assert.ok(g.step(500, () => !u.mem.ride && u.mem.idle), g.told()); const p = g.s.pos(e.b); assert.ok(Math.hypot(u.x - p[0], u.z - p[2]) < 4.5, g.told()); assert.ok(g.step(2400, () => !e.alive), `${e.hp} ${g.told()}`); } finally { g.free(); }
});
/** Great stones, so many by so many, three high, with a ballista on them. */
const onTower = (w: number, d: number): Put[] => [...Array.from({ length: 3 * w * d }, (_, n): Put => ['block', (n % w - (w - 1) / 2) * 1.42, -3 + (Math.floor(n / w) % d - (d - 1) / 2) * .72]), ['ballista', 0, -3]];
test('an engine up on a tower or a wall walk is torn down before anybody is hunted', () => {
  for (const [w, d] of [[2, 3], [3, 5], [6, 2]]) {
    const g = stage(D('timber', onTower(w, d), 'mortar') as Blueprint, [['guard', 4, 3], ['archer', -4, 2], ['archer', -4.8, 2]]); try {
      for (const o of g.us.home) o.hp = o.maxHp = 60; const u = g.us.recruit('wyvern', 0, 9), e = g.s.engines.list.find(e => e.type === 'ballista')!; u.hp = u.maxHp = 500; assert.ok(g.s.pos(e.b)[1] > 2);
      assert.ok(g.step(2400, () => !e.alive), `${w} by ${d}: ${e.hp} ${g.told()}`); assert.equal(g.log.filter(k => k.type === 'hurt' && k.other === u.id && g.us.home.some(o => o.id === k.id)).length, 0, `${w} by ${d}: bit somebody first`);
    } finally { g.free(); }
  }
});
test('guards beside an engine do not draw a wyvern off it, but a crowd round it keeps it from landing there', () => {
  const round = (n: number) => Array.from({ length: n }, (_, i): Man => ['guard', +(Math.sin(i * 2 * Math.PI / n) * 2.6).toFixed(2), +(-5 + Math.cos(i * 2 * Math.PI / n) * 2.6).toFixed(2)]);
  const g = stage(D('timber', [['mangonel', 0, -5]]) as Blueprint, round(2)), h = stage(D('timber', [['mangonel', 0, -5]]) as Blueprint, round(10)); try {
    for (const k of [g, h]) for (const o of k.us.home) o.hp = o.maxHp = 60; const u = g.us.recruit('wyvern', 0, 9), v = h.us.recruit('wyvern', 0, 9), e = g.s.engines.list[0], f = h.s.engines.list[0]; u.hp = u.maxHp = v.hp = v.maxHp = 500;
    assert.ok(g.step(2400, () => !e.alive), `${e.hp} ${g.told()}`); h.step(600); assert.equal(f.hp, f.maxHp, h.told()); assert.ok(h.log.some(k => k.type === 'hurt' && k.other === v.id), h.told());
  } finally { g.free(); h.free(); }
});

test('nothing that flies takes the bell while somebody is left to fight', () => {
  for (const kind of ['wyvern', 'harpy', 'batSwarm', 'griffinKnight'] as const) { const g = stage(null, [['guard', -6, -6], ['archer', 6, 2]]); try { for (const o of g.us.home) o.hp = o.maxHp = 200; const u = g.us.recruit(kind as 'wyvern', 0, 9); u.hp = u.maxHp = 90; let held = 0; g.step(40 * HZ, () => { held = Math.max(held, ...g.us.list.filter(o => o.side === 'raid').map(o => o.cap)); return false; }); assert.equal(held, 0, `${kind} ${g.told()}`); if (kind !== 'batSwarm') assert.ok(g.log.some(e => e.type === 'hurt' && e.other?.startsWith(kind)), `${kind} hurt nobody ${g.told()}`); } finally { g.free(); } }
});

test('a raiding bat that is hit or falls frightens nobody', () => { const g = stage(null, [['guard', -8, -8]]); try { const u = g.us.recruit('batSwarm', 0, 9), man = g.us.recruit('footman', 0, 9.8); g.step(2); const b = g.of('batSwarm')[1], before = man.stress; man.x = b.x; man.y = b.y; man.z = b.z; g.us.hurt(b, 99, 'x', 'Test', 'arrow'); assert.equal(man.stress, before); } finally { g.free(); } });

test('a defender who is hurt or falls does not frighten the raiders beside them', () => { const g = stage(null, [['guard', 0, 9]]); try { const man = g.us.recruit('footman', 0, 9.8); g.step(2); const d = g.us.home[0], before = man.stress; man.x = d.x; man.y = d.y; man.z = d.z; g.us.hurt(d, 99, 'x', 'Test', 'arrow'); assert.equal(man.stress, before); } finally { g.free(); } });

test('raiders take heart from big friends and kills, and lose it when friends run or a big one dies', () => { const g = stage(null, [['guard', 0, 7], ['guard', 8, -8]]); try {
  const man = g.us.recruit('footman', 0, 9), runner = g.us.recruit('footman', 1, 9), troll = g.us.recruit('troll', 0, 11), giant = g.us.recruit('siegeGiant', 8, 9); g.step(25);
  assert.ok(giant.nerve >= 6.5); assert.equal(g.us.recruit('necromancer', -8, 9).nerve, Infinity); assert.equal(g.us.recruit('wyvern', -9, 9).nerve, Infinity); assert.ok((man.mem.big as number) > 0, 'steadied');
  man.stress = 0; g.us.retreat(runner); assert.ok(man.stress > 0, 'saw one run');
  const d = g.us.home[0]; man.stress = 2; g.us.hurt(d, 99, 'x', 'Test', 'arrow'); assert.ok(man.stress < 1.5, 'heartened');
  man.stress = 0; man.mem.big = -999; g.us.hurt(troll, 999, 'x', 'Test', 'arrow'); assert.ok(man.stress > 1.5, `big one down ${man.stress}`);
} finally { g.free(); } });

test('a raider in a big band takes less fright than one with a single friend', () => { const g = stage(null, [['guard', 8, -8]]); try {
  const lone = g.us.recruit('footman', -8, 9); g.us.recruit('footman', -7, 9); const many = Array.from({ length: 8 }, (_, i) => g.us.recruit('footman', 6 + i % 4 * .8, 9 + Math.floor(i / 4))); g.step(25);
  assert.equal(lone.mem.crowd, 1); assert.equal(many[0].mem.crowd, 7);
  lone.stress = 0; many[0].stress = 0; for (const o of [lone, many[0]]) g.us.scare([o.x, o.y, o.z], 0.5, 1); assert.ok(many[0].stress < lone.stress * 0.9, `${many[0].stress} ${lone.stress}`);
} finally { g.free(); } });

/** A wall of pikes in the open, so many side by side and so many deep, set and looking the way the raiders come from. */
const pikes = (wide: number, deep: number, z = -4, o: Parameters<typeof stage>[2] = {}) => {
  const g = stage(null, Array.from({ length: wide * deep }, (_, i): Man => ['pikeman', (i % wide - (wide - 1) / 2) * .85, z - Math.floor(i / wide) * .95]), o); assert.equal(g.us.ranks.form(g.us.home, [0, 0, z], { shape: 'wall', yaw: 0, wide }).length, wide * deep); g.step(400); return g;
};
test('a wyvern glides in low at the flank or the back of a wall of pikes and goes through it like a horse', () => {
  const g = pikes(5, 3, 8, { ...FORTS.frost, duration: 400, groups: [] }); try {
    assert.ok(g.us.home.filter(o => braced(g.us, o)).length > 12, g.told()); const u = g.us.recruit('wyvern', 0, 24); assert.ok(g.step(900, () => u.mem.run === 2 && u.mem.met), g.told());
    const went = Math.atan2(u.vx, u.vz); assert.ok(Math.cos(went) > -.5, `not at their faces: ${went.toFixed(2)}`); assert.ok(g.us.feet(u) < 1, `${g.us.feet(u)} m up`); assert.ok(Math.hypot(u.vx, u.vz) > 6); const from = [u.x, u.z];
    assert.ok(g.step(200, () => u.mem.run !== 2), g.told()); const flat = g.us.home.filter(o => g.log.some(e => e.type === 'fall' && e.id === o.id)); assert.ok(flat.length >= 5 && flat.length <= SKIM.most, `${flat.length} went down`);
    assert.ok(Math.hypot(u.x - from[0], u.z - from[1]) > 7 && g.us.feet(u) > 2, 'on through them and up again'); assert.equal(u.hp, u.maxHp); assert.ok(g.us.home.every(o => o.hp > 0), 'it kills nobody with that');
    assert.ok(g.us.home.filter(o => o.hp < o.maxHp).length <= SKIM.hurts + 2, 'most are only knocked over');
  } finally { g.free(); }
});
test('a wyvern turns away when set pikes come round to it before it is on them', () => {
  const g = pikes(5, 3, 8, { ...FORTS.frost, duration: 400, groups: [] }); try {
    const u = g.us.recruit('wyvern', 0, 24); assert.ok(g.step(900, () => u.mem.run === 2 && g.us.feet(u) < 3), g.told()); const yaw = Math.atan2(u.x - Number(u.mem.tx), u.z - Number(u.mem.tz));
    let away = false; g.step(150, () => { if (!u.mem.met) for (const o of g.us.home) { o.yaw = yaw; o.mem.aim = o.mem.lane = o.mem.form = yaw; o.mem.set = g.s.tick - 60; } away ||= u.mem.run === 3; return away; }); assert.ok(away, g.told()); assert.ok(!u.mem.met, 'before it touched anybody'); assert.ok(u.hp > u.maxHp - 3, `${u.hp}`);
  } finally { g.free(); }
});
test('two pikemen are taken from the side or from behind', () => {
  const g = pikes(2, 1); try { const u = g.us.recruit('wyvern', 0, 13); assert.ok(g.step(1200, () => !u.mem.ride && u.mem.idle), g.told()); assert.ok(u.hp === u.maxHp, g.told()); assert.ok(pointed(g.us, 'raid', u.x, u.z, 0) < 2, g.told()); assert.equal(g.us.home.filter(o => o.state === 'fallen').length, 0, 'too few to go through'); } finally { g.free(); }
});
test('a wyvern going through people does less than the lance of a relief knight, and rests before it does it again', () => { assert.ok(SKIM.harm < 3 && SKIM.throws < 1); assert.ok(SKIM.rest >= 10 * HZ); });

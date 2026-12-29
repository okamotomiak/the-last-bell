import assert from 'node:assert/strict';
import test from 'node:test';
import { D, posts, stones } from './people.lab.ts';
import { stage as open, type Man } from './reinforce.lab.ts';
import { burden, burst, LEAPS, PITCH, shard, TAKES } from '../src/sim/irregulars.ts';
import { armed as armedWith, clubImpact, CLUBS, SMASH } from '../src/sim/clubs.ts';
import { ANIM } from '../src/sim/tune.ts';
import type { Blueprint } from '../src/sim/model.ts';
import type { Put } from './designs.ts';
import type { Person } from '../src/sim/units.ts';

const stage = (bp: Blueprint | null = null, men: Man[] = []) => open(bp, men);

/** A deck on two posts, or with a second post beside each. */
const deck = (braced = false) => D('timber', [['post', -1, 0], ['post', 1, 0], ...(braced ? [['post', -.62, 0], ['post', .62, 0]] as Put[] : []), ['beam', 0, 0, 0], ['plank', -.5, 0, 90], ['plank', .5, 0, 90]] as Put[], 'iron') as Blueprint;

test('the sapper goes for the post that most hangs on, and a second one beside it takes that away', () => {
  const a = stage(deck()), b = stage(deck(true)); try {
    const w = (g: typeof a) => burden(g.us, g.s.body('post-1')!); assert.ok(w(a) > 0 && w(b) < w(a) * .5, `${w(a)} against ${w(b)}`);
    const u = a.us.recruit('sapper', 0, 6); assert.ok(a.step(3000, () => a.s.body('post-1')?.gone !== false || a.s.body('post-2')?.gone !== false), a.told()); assert.ok(a.log.some(e => e.hole?.step === 'fall' && e.id === u.id));
  } finally { a.free(); b.free(); }
});
test('a hit in mid swing stops the sapper before the blow lands', () => {
  const g = stage(deck()); try { const u = g.us.recruit('sapper', 0, 3.5); u.mem.dug = 1; assert.ok(g.step(2400, () => u.pose === 1 && u.poseT > .3), g.told()); const b = g.s.body(u.mem.piece as string)!, was = b.wear; g.us.topple(u, 'Test', null); g.step(60); assert.equal(b.wear, was); } finally { g.free(); }
});

const wall = () => D('timber', stones(4, 0), 'mortar') as Blueprint;
const top = () => stage(wall());
function climb(men: Man[], from: [number, number] = [0, 9], courses = 4) { const g = stage(D('timber', stones(courses), 'mortar') as Blueprint, men); const u = g.us.recruit('stealthGrappler', ...from); return { ...g, u }; }
test('the grappler creeps unseen, throws a hook, climbs, throws three knives and never a fourth', () => {
  const g = climb([['guard', -2.6, -2.4, 2.0], ['guard', 2.6, -2.4, 2.0]]); try {
    let hid = 0; const u = g.u; assert.ok(g.step(2600, () => { hid += +(u.mem.sly === 1); return u.mem.step === 'top'; }), g.told()); assert.ok(hid > 60, `hidden for ${hid} ticks`);
    const mine = () => [...g.shots.values()].filter(k => k.by === u.id); assert.equal(mine().filter(k => k.what === 'hook').length, 1); assert.equal(mine().filter(k => k.what === 'knife').length, 0);
    for (const o of g.us.home) { o.hp = o.maxHp = 50; } g.step(1800); const n = mine().filter(k => k.what === 'knife').length; assert.ok(n >= 1 && n <= 3, `${n} knives\n${g.told()}`);
  } finally { g.free(); }
});
test('a wall with nobody on it will do, whoever stands high up elsewhere', () => {
  const g = stage(D('timber', [...stones(4), ['post', -6.6, -4], ['post', -5, -4], ['beam', -5.8, -4, 0], ['plank', -5.8, -4, 90]] as Put[], 'mortar') as Blueprint, [['guard', -5.8, -4, 2.8]]); try { const u = g.us.recruit('stealthGrappler', 0, 9); assert.ok(g.step(2600, () => u.mem.step === 'top'), g.told()); } finally { g.free(); }
});
test('a cut rope drops her, and she does not throw while her hands are on it', () => {
  const g = climb([]); try { const u = g.u; g.step(2600, () => u.mem.step === 'rope' && u.y > 1.9); assert.equal(u.mem.step, 'rope', g.told()); assert.equal(g.s.units.list.length, 1); u.mem.sawn = 2; g.step(3); assert.equal(u.state, 'fallen'); assert.ok(!u.mem.ride); g.step(200); assert.ok([...g.shots.values()].every(k => k.what !== 'knife')); } finally { g.free(); }
});
test('a sentry at the hook keeps her off, and one that comes later cuts the rope', () => {
  const g = climb([]); try { const u = g.u; g.step(2600, () => u.mem.step === 'rope' && u.y > 1.2); const hook = [Number(u.mem.hx), Number(u.mem.hy), Number(u.mem.hz)]; g.us.enlist({ id: 'guard-9', kind: 'guard', x: hook[0], y: hook[1], z: hook[2], yaw: 0 }); assert.ok(g.step(400, () => u.state === 'fallen' || u.state === 'down'), g.told()); assert.ok(g.log.some(e => e.type === 'drop' && /cut/.test(e.observed))); } finally { g.free(); }
});

test('the powder goblin lights one fuse, blows up once and scatters a packed line', () => {
  const g = stage(null, [['guard', -.5, 0], ['guard', .5, 0], ['guard', 0, -.8]]); try {
    const u = g.us.recruit('powderGoblin', 0, 9); let warned = 0; g.step(900, () => { if (u.mem.step === 'fuse') warned++; return u.state === 'down'; }); assert.ok(warned >= TAKES.fuse - 2, `${warned}\n${g.told()}`);
    g.step(200); assert.equal(g.log.filter(e => e.type === 'blast').length, 1); assert.ok(g.us.home.filter(o => o.hp < o.maxHp).length >= 2, g.told());
  } finally { g.free(); }
});
test('it dives at them for the last half second, and a wall stops it', () => {
  const run = (wall: boolean) => { const g = stage(null, [['mason', 0, 0]]); try { const u = g.us.recruit('powderGoblin', 0, 9); assert.ok(g.step(1200, () => u.mem.step === 'fuse'), g.told()); g.step(LEAPS - 2); const x = u.x, z = u.z, yaw = u.yaw; if (wall) g.s.w.createCollider(g.s.R.ColliderDesc.cylinder(1, .2).setTranslation(x + Math.sin(yaw) * .55, 1, z + Math.cos(yaw) * .55)); g.step(TAKES.fuse - LEAPS); assert.equal(u.mem.step, 'fuse', g.told()); return Math.hypot(u.x - x, u.z - z); } finally { g.free(); } };
  const open = run(false), shut = run(true); assert.ok(open > .5 && open < 1.4, `it covers ${open.toFixed(2)} m`); assert.ok(shut < .3, `and ${shut.toFixed(2)} m into a wall`);
});
test('a goblin killed on the way does not blow up', () => {
  const g = stage(null, [['guard', 0, 0]]); try { const u = g.us.recruit('powderGoblin', 0, 9); g.step(60); g.us.hurt(u, 5, 'x', 'Test', 'arrow'); g.step(400); assert.equal(g.log.filter(e => e.type === 'blast').length, 0); } finally { g.free(); }
  const h = stage(null, [['guard', 0, 0]]); try { const u = h.us.recruit('powderGoblin', 0, 9); assert.ok(h.step(600, () => u.mem.step === 'fuse')); h.us.hurt(u, 1, 'x', 'Test', 'arrow'); assert.notEqual(u.mem.step, 'fuse'); assert.equal(u.state, 'fallen'); assert.equal(h.log.filter(e => e.type === 'blast').length, 0); } finally { h.free(); }
});

/** One that has come without a stone in his arms. */
const empty = (u: Person) => { u.mem.dealt = 1; return u; };
/** A wall with loose stones in front of it. */
const rubble = (g: ReturnType<typeof top>, at: [number, number][]) => at.map(([x, z]) => g.s.boulder([x, .4, z], [0, 0, 0], 180, 'raid'));
test('without rubble a siege giant has nothing to throw; with it, it lifts one and hurls it at the wall', () => {
  const g = top(); try {
    const u = empty(g.us.recruit('siegeGiant', 0, 9)); g.step(200); assert.ok(!u.mem.stone); const [b] = rubble(g, [[.5, 6.5]]); let high = 0; assert.ok(g.step(2400, () => { if (u.mem.holds) high = Math.max(high, g.s.pos(b)[1]); return g.log.some(e => e.type === 'fired' && e.id === u.id); }), g.told()); assert.ok(high > 2, `lifted ${high}`); assert.ok(!u.mem.holds);
    const z = g.s.pos(b)[2]; g.step(60); assert.ok(g.s.pos(b)[2] < z - 2, 'on its way to the wall');
  } finally { g.free(); }
});
test('a hit makes it drop the stone from where it is, and it can try again; two giants never want the same one', () => {
  const g = top(); try {
    const u = empty(g.us.recruit('siegeGiant', 0, 9)), [b] = rubble(g, [[.5, 6.5]]); assert.ok(g.step(1500, () => u.mem.step === 'lift' && u.poseT > .7), g.told()); const y = g.s.pos(b)[1]; assert.ok(y > .7); g.us.hurt(u, 1, 'x', 'Test', 'arrow'); assert.ok(!u.mem.holds && !u.mem.stone); g.step(60); assert.ok(g.s.pos(b)[1] < y - .2); assert.ok(g.step(1500, () => u.mem.step === 'lift'), g.told());
    const o = empty(g.us.recruit('siegeGiant', 2, 8)); let twice = 0; g.step(900, () => { if (o.mem.stone && o.mem.stone === u.mem.stone) twice++; return false; }); assert.equal(twice, 0);
  } finally { g.free(); }
});

/** So many standing close together, with a giant and a stone for him before them. */
const huddle = (n: number, kind: Man[0] = 'guard', at = 9, bp: Blueprint | null = null) => { const g = stage(bp, Array.from({ length: n }, (_, i): Man => [kind, (i % 3 - 1) * .9, -3 - Math.floor(i / 3) * .9])), u = empty(g.us.recruit('siegeGiant', 0, at)); u.hp = u.maxHp = 200; u.nerve = 999; rubble(g, [[.4, at - 2]]); return { ...g, u, threw: (what: RegExp) => g.log.filter(e => e.type === 'fired' && e.id === u.id && what.test(e.observed)).length }; };
const BITS = /broken stone/;
test('at three who stand together a siege giant crushes his stone and throws the pieces: they are knocked about and hurt, and nobody dies of it', () => {
  for (const kind of ['guard', 'archer'] as const) { const g = huddle(6, kind), men = g.us.home.map(o => o.hp); try {
    assert.ok(g.step(1500, () => g.u.mem.step === 'pitch'), g.told()); const whole = g.s.body(g.u.mem.stone as string)!, m = whole.rb.mass(); assert.ok(g.step(TAKES.pitch, () => !!g.u.mem.pieces), g.told()); assert.ok(whole.gone);
    const bits = String(g.u.mem.pieces).split(' ').map(id => g.s.body(id)!); assert.equal(bits.length, PITCH.pieces); assert.ok(bits.every(b => shard(b) && b.rb.mass() < 25) && bits.reduce((a, b) => a + b.rb.mass(), 0) < m + 1, 'no more of it than there was');
    assert.ok(g.step(TAKES.pitch, () => g.threw(BITS) > 0), g.told()); const was = g.us.home.map(o => o.hp); g.step(80); const hurt = g.us.home.filter((o, i) => o.hp < was[i]); assert.ok(hurt.length > 0, g.told()); assert.ok(g.us.home.every((o, i) => was[i] - o.hp <= 1 && (men[i] !== was[i] || o.hp > 0)), 'one wound at the most');
  } finally { g.free(); } }
});
test('he does not throw at two, nor where one of his own stands', () => {
  const two = huddle(2), own = huddle(4); try {
    two.step(900); assert.equal(two.threw(BITS), 0); const o = own.us.recruit('shield', .3, -3.4); own.step(900, () => { o.hp = o.maxHp; return !own.us.list.includes(o) || o.state === 'down' || o.state === 'retreat'; }); assert.equal(own.threw(BITS), 0, own.told());
  } finally { two.free(); own.free(); }
});
test('with a wall before him every other stone still goes at the wall, whole, and the pieces do it no harm', () => {
  const g = huddle(6, 'guard', 11, D('timber', stones(3, 0), 'mortar') as Blueprint); try {
    for (const o of g.us.home) o.b.rb.setTranslation({ x: o.x, y: o.y + 2.5, z: o.z }, true); rubble(g, [[2, 10], [-2, 10], [3, 11]]); const worn = () => g.s.bodies.filter(b => b.kind === 'stone').reduce((a, b) => a + b.wear, 0);
    let after = -1, was = 0, bits = 0; g.step(3600, () => { for (const o of g.us.home) o.hp = o.maxHp; g.u.hp = g.u.maxHp; const n = g.threw(BITS); if (n > bits) { bits = n; after = g.s.tick; was = worn(); } if (after > 0 && g.s.tick === after + 60) assert.ok(worn() - was < .05, `${worn() - was} worn by the pieces`); return bits > 0 && g.threw(/threw (?!a handful)/) > 0; });
    assert.ok(g.threw(/threw (?!a handful)/) > 0, g.told());
  } finally { g.free(); }
});
test('an arrow does not stop him throwing, harder harm does, and then the pieces fall where he is', () => {
  const g = huddle(5); try {
    assert.ok(g.step(1500, () => !!g.u.mem.pieces), g.told()); const bits = String(g.u.mem.pieces).split(' ').map(id => g.s.body(id)!); g.us.hurt(g.u, 1, 'x', 'Test', 'arrow'); assert.ok(g.u.mem.pieces); g.us.hurt(g.u, 2, 'x', 'Test', 'cut'); assert.ok(!g.u.mem.pieces && !g.u.mem.holds && g.u.mem.step !== 'pitch');
    g.step(90); for (const b of bits) { const p = g.s.pos(b); assert.ok(p[1] < 1 && Math.hypot(p[0] - g.u.x, p[2] - g.u.z) < 6, `${p}`); } assert.equal(g.threw(BITS), 0);
  } finally { g.free(); }
});
test('about one siege giant in three comes with a stone in his arms, walks with it, and drops it when he dies', () => {
  let with_ = 0, n = 0; const g = stage(null); try {
    for (let i = 0; i < 40; i++) g.us.recruit('siegeGiant', (i % 8 - 4) * 2.2, 9 + Math.floor(i / 8) * 2.2); g.step(1); const all = g.us.list.filter(o => o.type === 'siegeGiant'); n = all.length; with_ = all.filter(o => o.mem.step === 'bear' && o.mem.holds).length;
    assert.ok(n >= 20 && with_ / n > .15 && with_ / n < .55, `${with_} of ${n}`); const u = all.find(o => o.mem.step === 'bear')!, b = g.s.body(u.mem.stone as string)!, z = u.z; u.nerve = 999; for (const o of all) if (o !== u) g.us.hurt(o, 99, 'x', 'Test', 'cut'); g.us.hurt(u, 1, 'x', 'Test', 'arrow');
    g.step(120); assert.ok(u.mem.holds && Math.hypot(u.x - 0, u.z - z) > .5, 'he walks, and keeps hold of it'); const p = g.s.pos(b); assert.ok(p[1] > 1.8 && Math.hypot(p[0] - u.x, p[2] - u.z) < 1.3); g.us.hurt(u, 99, 'x', 'Test', 'cut'); g.step(120); assert.ok(!b.gone && g.s.pos(b)[1] < 1 && !u.mem.holds);
  } finally { g.free(); }
});

test('one who brings a stone is seen to walk with it before he throws', () => {
  const g = stage(null, [-1, 0, 1].map((x): Man => ['guard', x, -9])); try {
    const u = empty(g.us.recruit('siegeGiant', 0, 11)), b = g.s.boulder([0, 2.4, 11], [0, 0, 0], 180, 'raid'); Object.assign(u.mem, { stone: b.id, holds: 1, groups: b.col.collisionGroups(), step: 'bear' }); b.col.setCollisionGroups(0); b.rb.setGravityScale(0, true); u.nerve = 999;
    assert.ok(g.step(2400, () => g.log.some(e => e.type === 'fired' && e.id === u.id)), g.told()); assert.ok(Math.hypot(u.x, u.z + 9) < PITCH.walks + 1.5, `threw from ${Math.hypot(u.x, u.z + 9)}`);
  } finally { g.free(); }
});

test('the necromancer raises the fallen of both sides once each, and an interrupted ring raises nobody', () => {
  const g = stage(null, [['guard', 0, 4]]); try {
    const dead: Person[] = [g.us.home[0], g.us.recruit('footman', 1, 4.5)]; for (const o of dead) g.us.hurt(o, 9, 'x', 'Test', 'cut');
    const u = g.us.recruit('necromancer', 0, 9), v = g.us.recruit('necromancer', 1.5, 9); assert.ok(g.step(900, () => u.mem.step === 'ring' && u.poseT > .4), g.told()); g.us.hurt(u, 1, 'x', 'Test', 'arrow'); v.mem.retry = g.s.tick + 300; v.mem.step = null; g.step(170); assert.equal(g.us.list.filter(o => o.type === 'zombie').length, 0);
    g.step(1500); const z = g.us.list.filter(o => o.mem.raised && o.type === 'zombie'); assert.equal(z.length, 2, g.told()); assert.ok(z.every(o => o.side === 'raid'));
    for (const o of z) g.us.hurt(o, 9, 'x', 'Test', 'cut'); g.step(1500); assert.equal(g.us.list.filter(o => o.type === 'zombie').length, 2, 'the same bodies do not rise again');
  } finally { g.free(); }
});
test('over the wall she lands on her feet, and her knives cut', () => {
  const g = stage(D('timber', stones(4), 'mortar') as Blueprint, [['guard', 0, -5]]); try { const u = g.us.recruit('stealthGrappler', 0, 9); g.us.home[0].hp = g.us.home[0].maxHp = 20; assert.ok(g.step(2600, () => u.mem.step === 'top'), g.told()); let fell = 0; assert.ok(g.step(2400, () => { fell += +(u.state === 'fallen'); return g.us.feet(u) < .3; }), 'she comes down: ' + g.told()); g.step(60, () => { fell += +(u.state === 'fallen'); return false; }); assert.equal(fell, 0, g.told()); const hurt = g.log.filter(e => e.type === 'hurt' && e.id === g.us.home[0].id); assert.ok(hurt.length && hurt.every(e => /cut/.test(e.observed)), hurt.map(e => e.observed).join()); } finally { g.free(); }
});
test('the last blow of the pick brings the deck down, and she stops where the wall ends', () => {
  const a = stage(deck()); try { const u = a.us.recruit('sapper', 0, 6); u.hp = u.maxHp = 50; u.mem.dug = 1; assert.ok(a.step(4000, () => a.log.some(e => e.type === 'split' && e.other === u.id)), a.told()); const low = () => Math.min(...a.s.bodies.filter(b => !b.gone && b.kind === 'board').map(b => a.s.pos(b)[1])); assert.ok(a.step(2400, () => low() < 1.6), `planks at ${low()} ${a.told()}`); } finally { a.free(); }
  const g = climb([['guard', 0, -5]]); try { assert.ok(g.step(2600, () => g.u.mem.step === 'top'), g.told()); g.step(20); assert.ok(g.us.feet(g.u) > 1.5, `still up there: ${g.told()}`); } finally { g.free(); }
});
test('with nobody left to throw at she lets herself down inside, turns over backwards once at the end and lands clear of the wall', () => {
  const g = climb([['guard', 0, -5]], [0, 9], 5); try { // five courses: too deep to drop inside
    const u = g.u; assert.ok(g.step(2600, () => u.mem.step === 'top'), g.told()); g.us.hurt(g.us.home[0], 99, 'x', 'Test', 'cut');
    assert.ok(g.step(900, () => u.mem.step === 'flip'), g.told()); const from = g.us.feet(u); let last = 0, back = false, top = 0;
    assert.ok(g.step(120, () => { if (u.mem.step === 'flip') { assert.equal(u.pose, ANIM.leap); back ||= u.poseT! < last; last = u.poseT!; top = Math.max(top, g.us.feet(u)); } return u.mem.step === 'inside'; }), g.told());
    assert.ok(!back && last > .48 && top > from + .05, `${last} ${top} ${from}`); assert.ok(g.us.feet(u) < .1, g.told()); g.step(60); assert.ok(!u.mem.step && u.state !== 'fallen' && u.hp === u.maxHp, g.told());
  } finally { g.free(); }
});

test('one keg opens a fence, and a mortared wall two stones thick holds it', () => {
  const row = Array.from({ length: 4 }, (_, h) => Array.from({ length: h % 2 ? 6 : 7 }, (_, i) => ['stone', (h % 2 ? -2.4 : -2.88) + i * .96, -2.4])).flat() as Put[];
  for (const [what, puts, tie, opens] of [['two stones thick', [...row, ...row.map(([k, x]) => [k, x, -2.95] as Put)], 'mortar', false], ['fence', posts(-2.4), 'iron', true]] as const) {
    const g = stage(D('timber', puts as Put[], tie) as Blueprint, []), way = () => g.s.nav.path(0, 1, 0, -5, .5, 0, 1).ok;
    try { assert.ok(!way(), `${what} is shut`); burst(g.s, [0, .6, -1.75], 'orc-1'); g.step(300); assert.equal(way(), opens, what); } finally { g.free(); }
  }
});

test('a keg throws loose stones, only cracks a mortared wall at first, and nothing it hits vanishes', () => {
  const row = Array.from({ length: 4 }, (_, h) => Array.from({ length: h % 2 ? 6 : 7 }, (_, i) => ['stone', (h % 2 ? -2.4 : -2.88) + i * .96, -2.4])).flat() as Put[];
  const blow = (tie: null | 'mortar') => { const g = stage(D('timber', row, tie) as Blueprint, []); try { const home = g.s.bodies.filter(b => b.kind === 'stone'), was = new Map(home.map(b => [b.id, g.s.pos(b)])), ties = g.s.links.length; burst(g.s, [0, .6, -1.75], 'orc-1'); g.step(150);
    const left = g.s.bodies.filter(b => !b.gone && b.kind === 'stone'); for (const b of home) assert.ok(left.some(o => o === b || o.origin === b.id), `${b.id} vanished`);
    return { far: left.map(b => { const a = was.get(b.id) ?? was.get(b.origin!)!, c = g.s.pos(b); return Math.hypot(c[0] - a[0], c[2] - a[2]); }).filter(d => d > 1.5).length, cracked: ties - g.s.links.length }; } finally { g.free(); } };
  const loose = blow(null), mortar = blow('mortar'); assert.ok(loose.far >= 4 && loose.far > mortar.far * 1.5, `loose ${loose.far}, mortared ${mortar.far}`); assert.ok(mortar.cracked > 5, `${mortar.cracked} joints cracked`);
});
/** A post on the ground in front of it, with nothing tied to it. */
const fallen = (g: ReturnType<typeof stage>, x: number, z: number) => { const b = g.s.bodies.filter(b => b.kind === 'log' && !b.frame).at(-1)!; for (const l of [...g.s.links]) if (l.a === b || l.b === b) g.s.release(l, 'x', 0, 'Test'); b.rb.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true); b.rb.setTranslation({ x, y: .3, z }, true); b.shifted = true; g.step(90); return b; };
test('with nothing to pick up a siege giant beats on the wall with its fists until some of it gives', () => {
  const g = stage(D('timber', stones(3), 'mortar') as Blueprint); try {
    const u = empty(g.us.recruit('siegeGiant', 0, 2)); let fists = 0; assert.ok(g.step(1500, () => { if (u.pose === CLUBS.pound) fists++; return g.s.bodies.some(b => b.kind === 'stone' && b.wear > 0); }), g.told()); assert.ok(fists > 20 && !u.mem.armed); assert.ok(g.log.some(e => e.type === 'chop' && e.id === u.id));
  } finally { g.free(); }
});
test('a siege giant takes up a fallen post, breaks the wall faster with it, and lets it lie where it dies', () => {
  const worn = (armed: boolean) => {
    const g = stage(D('timber', [...stones(3), ['post', 2.5, 7]] as Put[], 'mortar') as Blueprint); try {
      const b = armed ? fallen(g, .6, 4.5) : undefined, u = empty(g.us.recruit('siegeGiant', 0, armed ? 6.5 : 2)); if (!armed) g.s.remove(g.s.bodies.filter(b => b.kind === 'log' && !b.frame).at(-1)!);
      if (b) { assert.ok(g.step(900, () => armedWith(u)), g.told()); assert.ok(b.held && g.s.pos(b)[1] < 4); }
      const blow = armed ? CLUBS.breach : CLUBS.pound; assert.ok(g.step(1500, () => u.pose === blow), g.told()); const t = g.s.tick; assert.ok(g.step(2400, () => g.log.some(e => /^stone/.test(e.id) && (e.type === 'fracture' || e.type === 'split'))), g.told()); const took = g.s.tick - t;
      if (b) { assert.ok(g.s.pos(b)[1] > 1, 'off the ground'); g.us.hurt(u, 99, 'x', 'Test', 'arrow'); g.step(120); assert.ok(!b.held && !b.gone && g.s.pos(b)[1] < 1.2, 'on the ground again'); assert.deepEqual(g.log.filter(e => e.club).map(e => e.club), ['takes', 'drops']); }
      return took;
    } finally { g.free(); }
  };
  const club = worn(true), fists = worn(false); assert.ok(club < fists * .75, `${club} ticks with it, ${fists} without`);
});
test('a club that burns is dropped, and two giants never want the same pole', () => {
  const g = stage(D('timber', [['post', 2.5, 7]] as Put[], 'mortar') as Blueprint, [['guard', 0, -4]]); try {
    const b = fallen(g, .6, 5.5), u = g.us.recruit('siegeGiant', 0, 8), o = g.us.recruit('siegeGiant', 1.6, 9); let twice = 0; assert.ok(g.step(900, () => { if (u.mem.club && u.mem.club === o.mem.club) twice++; return armedWith(u) || armedWith(o); }), g.told()); assert.equal(twice, 0); const who = armedWith(u) ? u : o; b.fire = .5; g.step(2); assert.ok(!armedWith(who) && !b.held);
  } finally { g.free(); }
});
test('with a club a siege giant sweeps through several people at once, and brings it down on one who stands alone', () => {
  for (const many of [4, 1]) {
    const g = stage(D('timber', [['post', 2.5, 7]], 'mortar') as Blueprint, Array.from({ length: many }, (_, i) => [i === 3 ? 'knight' : 'guard', (i - (many - 1) / 2) * 1.1, 1.5] as Man)); try {
      fallen(g, .6, 6); const u = g.us.recruit('siegeGiant', 0, 8), blow = many > 1 ? CLUBS.sweep : CLUBS.smash; assert.ok(g.step(900, () => armedWith(u) && u.pose === blow), g.told());
      const began = g.s.tick; assert.ok(g.step(104, () => g.us.home.some(o => o.state === 'fallen')), g.told()); assert.ok(Math.abs(g.s.tick - began - 57) < 4, `lands after ${g.s.tick - began} ticks`);
      const down = g.us.home.filter(o => o.state === 'fallen'); assert.ok(many > 1 ? down.length >= 3 && down.every(o => o.mem.flung) : down.length === 1, `${down.length} of ${many}`);
      let turned = 0; const pose = u.pose; g.step(44, () => { if (u.pose !== pose && armedWith(u) && u.mem.swung === g.s.tick) turned++; return false; }); assert.equal(turned, 0, 'sees it through');
    } finally { g.free(); }
  }
});

test('a worn club breaks on stone at contact and the loose pieces keep the swing', () => {
  const g = stage(D('timber', [...stones(3), ['post', 2.5, 7]] as Put[], 'mortar') as Blueprint);
  try {
    const b = fallen(g, .6, 4.5), u = g.us.recruit('siegeGiant', 0, 6.5);
    b.wear = .8;
    assert.ok(g.step(1500, () => u.pose === CLUBS.breach && u.poseT > .4), g.told());
    assert.ok(armedWith(u) && b.held && !b.gone);
    assert.ok(g.step(30, () => b.gone), g.told());
    const split = g.log.find(e => e.type === 'split' && e.id === b.id);
    assert.ok(split && split.other === u.id && split.how === 'bend' && split.power! > 0);
    assert.equal(split.tick, g.log.find(e => e.club === 'drops' && e.other === b.id)?.tick);
    assert.ok(!armedWith(u) && !b.held);
    const halves = g.s.bodies.filter(o => o.parent === b.id);
    assert.equal(halves.length, 2);
    assert.ok(halves.every(o => !o.held && o.col.collisionGroups() !== 0 && o.rb.gravityScale() === 1));
    assert.ok(halves.some(o => Math.abs(o.rb.angvel().y) > .1));
    assert.ok(g.s.bodies.some(o => o.kind === 'stone' && o.wear > 0), 'the blow still lands');
    assert.ok(g.step(250, () => u.pose === CLUBS.pound || u.mem.club && u.mem.club !== b.id), g.told());
  } finally { g.free(); }
});

test('a giant can break a damaged club in a sweep or an overhead blow, but sound wood takes the hit', () => {
  for (const [many, wear] of [[4, .85], [1, .85], [1, 0]]) {
    const g = stage(D('timber', [['post', 2.5, 7]], 'mortar') as Blueprint,
      Array.from({ length: many }, (_, i) => ['guard', (i - (many - 1) / 2) * 1.1, 1.5] as Man));
    try {
      const b = fallen(g, .6, 6), u = g.us.recruit('siegeGiant', 0, 8);
      b.wear = wear;
      assert.ok(g.step(900, () => armedWith(u) && u.pose === (many > 1 ? CLUBS.sweep : CLUBS.smash)), g.told());
      assert.ok(g.step(104, () => g.us.home.some(o => o.state === 'fallen')), g.told());
      assert.equal(b.gone, wear > 0, `against ${many} guards with ${wear} wear`);
      assert.equal(armedWith(u), wear === 0);
    } finally { g.free(); }
  }
});

test('club fracture depends on the actual section, resistance of the target, swing speed and wood strength', () => {
  const g = stage();
  try {
    const u = g.us.recruit('siegeGiant', 0, 8);
    let next = 0;
    const strike = (radius: number, mass: number, every = SMASH, strength = 1) => {
      const b = g.s.make('beam-' + ++next, null, 'log', [radius, 2.5, radius], [0, 3, 7], [0, 0, 0, 1], false, { type: 'beam' });
      b.held = true;
      Object.assign(u.mem, { club: b.id, armed: g.s.tick, groups: b.col.collisionGroups(), every });
      g.s.T.woodStrength = strength;
      clubImpact(g.us, u, 'wall', mass, [0, 1.15, 6]);
      return b;
    };
    assert.ok(strike(.11, 500).gone, 'a thin beam snaps on a heavy wall');
    const post = strike(.2, 500);
    assert.ok(!post.gone && post.wear > 0, 'a sound post takes a mark');
    assert.ok(!strike(.11, 12).gone, 'a loose light piece gives way');
    assert.ok(!strike(.11, 500, SMASH * 2).gone, 'a slower blow');
    assert.ok(!strike(.11, 500, SMASH, 2).gone, 'stronger wood');
  } finally { g.free(); }
});

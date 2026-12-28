import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, row, yard, posts, stones, man, Simulation } from './people.lab.ts';
import { creatures } from '../src/sim/armies.ts';
import { ACT, CONTACT, FALLS, CRUMBLES, GOLEM_POSE } from '../src/sim/golem.ts';
import { woundText } from '../src/sim/wounds.ts';

const settle = (s: Simulation, n = 95) => { for (let i = 0; i < n; i++) s.step(); };
/** A golem already awake at a place. */
function bring(s: Simulation, x: number, z: number) { const g = s.units.recruit('golem', x, z); g.act = undefined; return g; }

test('a golem wakes before it walks, then moves at the pace its stride was drawn for', () => {
  const s = new Simulation(RAPIER, D('timber', []), yard([]));
  try {
    settle(s); const g = s.units.recruit('golem', 0, 9), z0 = g.z;
    assert.equal(2 * (g.hh + g.r), 4.7);
    settle(s, ACT.awaken - 5); assert.ok(Math.abs(g.z - z0) < .1); assert.equal(g.pose, GOLEM_POSE.awaken);
    settle(s, 60); const from = g.z; settle(s, 120); const pace = (from - g.z) / 2;
    assert.ok(pace > .9 && pace < 1.5, `pace ${pace.toFixed(2)}`);
  } finally { s.free(); }
});

test('arrows and shoves hardly touch it, siege stones hurt and stagger it, and stone is what remains', () => {
  const s = new Simulation(RAPIER, D('timber', []), yard([]));
  try {
    settle(s); const g = bring(s, 0, 8);
    for (let i = 0; i < 10; i++) s.units.hurt(g, 1, 'archer-1', 'Hit', 'arrow');
    assert.ok(g.hp > g.maxHp - 2 && !g.wounds.length);
    s.units.push(g, [0, 0, 1], 4, 'guard-1'); assert.ok(Math.abs(g.b.rb.linvel().z) < .5);
    s.units.topple(g, 'Tripped', null); assert.notEqual(g.state, 'fallen'); assert.equal(g.act?.kind, 'stagger');
    settle(s, ACT.stagger + 300);
    const hp = g.hp; s.boulder([g.x, 3, g.z - 5], [0, 1, 17], 120, 'home'); settle(s, 40);
    assert.ok(hp - g.hp > 2 && hp - g.hp < 10, `stone took ${(hp - g.hp).toFixed(1)}`);
    assert.equal(g.act?.kind, 'stagger'); assert.ok(g.wounds.length);
    s.units.hurt(g, 98, 'x', 'End'); settle(s, 3); assert.equal(g.state, 'down');
    settle(s, FALLS + 5); const up = s.rotation(g.b); assert.ok(Math.abs(up[0]) + Math.abs(up[2]) < .01, 'the body stays upright for the drawn fall');
    settle(s, CRUMBLES); assert.ok(g.b.gone);
    assert.equal(s.bodies.filter(b => b.parent === g.id && b.kind === 'boulder' && !b.gone).length, 6);
  } finally { s.free(); }
});

test('its slam is telegraphed, throws everyone close and spares those who got away', () => {
  const bp = D('timber', []); for (const x of [-1, 0, 1]) man(bp, 'knight', x, 0); man(bp, 'archer', 7, 0);
  const s = new Simulation(RAPIER, bp, yard([]));
  try {
    settle(s); const g = bring(s, 0, 3), home = s.units.home; let start = 0, at = 0;
    for (let i = 0; i < 500 && !at; i++) { s.step(); if (!start && g.act?.kind === 'quake') start = s.tick; if (g.act?.kind === 'quake' && g.act.hit) at = s.tick; }
    assert.ok(start && at - start > 2 * 60, 'over two seconds of warning'); assert.ok(Math.abs(at - start - ACT.quake * CONTACT.quake) < 4);
    const near = home.filter(o => o.type === 'knight'); assert.ok(near.some(o => o.state === 'fallen' && o.b.rb.linvel().y > 1));
    assert.equal(home.find(o => o.type === 'archer')!.hp, home.find(o => o.type === 'archer')!.maxHp);
  } finally { s.free(); }
});

for (const [name, bp] of [['wood', () => D('timber', posts())], ['stone', () => D('timber', stones(3), 'mortar')]] as const) test(`it breaks through ${name}`, () => {
  const s = new Simulation(RAPIER, bp(), yard([]));
  try {
    settle(s); const g = bring(s, 0, 7); let t = 0; for (; t < 3000 && Math.hypot(g.x - s.s.bell[0], g.z - s.s.bell[2]) > 1.8; t++) s.step();
    const broke = s.drain().events.filter(e => (e.type === 'split' || e.type === 'fracture') && e.other === g.id).length;
    assert.ok(broke, 'pieces broke under its fists'); assert.ok(t < 3000, `stuck at ${g.x.toFixed(1)}, ${g.z.toFixed(1)}: ${g.reason}`);
    if (process.env.SHOW) console.log(name, 'through in', (t / 60).toFixed(1), 's, broke', broke, 'hp', g.hp);
  } finally { s.free(); }
});

test('engines standing across the whole yard do not make it give up', () => {
  const bp = D('timber', stones(4), 'mortar'); for (const x of [-2.4, 0, 2.4]) bp.pieces.push({ id: `ballista-${bp.pieces.length}`, kind: 'ballista', x, y: .45, z: -4.2, yaw: 0 });
  const s = new Simulation(RAPIER, bp, yard([]));
  try { settle(s); const g = bring(s, 0, 3); let swung = false; for (let t = 0; t < 700 && !swung; t++) { s.step(); swung = g.act?.kind === 'strike' || g.act?.kind === 'quake'; } assert.ok(swung, g.reason); } finally { s.free(); }
});

test('golems arrive late, build to a giant assault in wave 60 and show stone wounds', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) for (const village of [true, false]) {
    const wave = (n: number) => creatures('fantasy', n, level, village);
    const first = village ? 8 : 9;
    for (let n = 1; n < first; n++) assert.equal(wave(n).golem, undefined);
    assert.equal(wave(first).golem, 1);
    for (const n of [10,20,30,40,50]) {
      assert.ok(wave(n).golem! < wave(n + 10).golem!);
      assert.ok(wave(n).troll! <= wave(n + 10).troll!);
    }
    assert.equal(wave(60).golem,20);
    assert.equal(wave(60).troll,10);
    assert.ok(wave(60).orc && wave(60).warg && wave(60).footman);
  }
  assert.equal(creatures('zombies', 30, 'hard', false).golem, undefined);
  for (const part of ['head', 'body', 'armL', 'legR'] as const) for (const how of ['blow', 'arrow', 'cut', 'burn'] as const) assert.doesNotMatch(woundText({ part, how }, 'golem'), /head|chest|blood|bruis|bandag/i);
});

// The volley cart, measured in real runs. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from './lab.ts';
import { D } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, type Blueprint, type RaiderType, type Scenario } from '../src/sim/model.ts';
import type { SimEvent } from '../src/sim/sim.ts';
import { KIT, RAID_VOLLEY } from '../src/sim/engine-throw.ts';
import { Matrix4, Vector3 } from 'three';
import { FAN, HOLD, bowAt, order } from '../src/sim/volley.ts';
import { Index, newRecording } from '../src/game/recording.ts';
import { CART, tilted, volleyState, type Bow } from '../src/game/view/volley.ts';
import { fateOf } from '../src/game/view/gore.ts';
import type { Playhead } from '../src/game/view/siege.ts';

const empty = D('sandbox', []), K = KIT.volley!;
const cart = (yaw = 0, crew = true): Blueprint => ({ ...empty, pieces: [{ id: 'volley-1', kind: 'volley', x: 0, y: 0.65, z: -3, yaw }], units: crew ? [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -4.7, yaw: 0 }] : [] });
const field = (type: RaiderType, count: number, o: Partial<Scenario> = {}): Scenario => ({ ...SCENARIOS.sandbox, impacts: [], duration: 40, allowed: KINDS, yard: { ...SCENARIOS.sandbox.yard, z1: 27 }, entry: { x0: -2, x1: 2, z0: 18, z1: 20 }, groups: [{ type, count, t: 0 }], ...o });
const shots = (ev: SimEvent[]) => ev.filter(e => e.type === 'fired' && e.id === 'volley-1'), hits = (ev: SimEvent[]) => ev.filter(e => e.type === 'hurt' && e.other === 'volley-1');

test('ten bolts leave one after another and bite into a crowd', () => {
  let flown = 0, felt = 0; const left: number[] = [];
  for (let seed = 1; seed <= 3; seed++) {
    const ids = new Set<number>(), at: number[] = [], r = run({ ...cart(), seed }, field('footman', 12), {}, sim => { for (const s of (sim.shots as unknown as { live: { id: number; by: string }[] }).live) if (s.by === 'volley-1' && !ids.has(s.id)) { ids.add(s.id); at.push(sim.tick); } }, 12);
    assert.ok(shots(r.events).length, 'it shot'); flown += ids.size; felt += hits(r.events).length; left.push(at.at(-1)! - at[0]);
  }
  assert.equal(flown, 3 * FAN.bows); assert.ok(felt >= 6, `${felt} of ${flown} bolts struck`); assert.ok(left.every(n => n >= FAN.gap * (FAN.bows - 1)), 'one after another');
});

test('it takes its time to wind, and does nothing without somebody at the windlass', () => {
  const s = field('footman', 30, { entry: { x0: -2, x1: 2, z0: 18, z1: 24 } }), r = run(cart(), s, {}, undefined, 34), t = shots(r.events).map(e => e.tick);
  for (let i = 1; i < t.length; i++) assert.ok(t[i] - t[i - 1] >= K.cad * 60 * 0.6, `${(t[i] - t[i - 1]) / 60} s between volleys`);
  assert.equal(shots(run(cart(0, false), s, {}, undefined, 12).events).length, 0);
});

test('it leaves engines alone and does not shoot outside its fan', () => {
  assert.equal(shots(run(cart(), field('footman', 0, { groups: [], engines: [{ id: 'catapult-1', type: 'catapult', x: 0, z: 14, crew: 0 }] }), {}, undefined, 15).events).length, 0);
  assert.equal(shots(run(cart(180), field('footman', 8), {}, undefined, 6).events).length, 0);
});

test('bolts go through the shields of a block', () => {
  let n = 0; for (let seed = 1; seed <= 3; seed++) n += hits(run({ ...cart(), seed }, field('shield', 8), {}, undefined, 14).events).length; assert.ok(n >= 4, `${n} bolts got through`);
});

test('the crew holds its bolts until a crowd is close', () => {
  let near = Infinity; const r = run(cart(), field('footman', 12), {}, sim => { if (near < Infinity || !(sim.shots as unknown as { live: { by: string }[] }).live.some(s => s.by === 'volley-1')) return; near = Math.min(...sim.units.list.filter(u => u.side === 'raid').map(u => Math.hypot(u.x, u.z + 3))); }, 14);
  assert.ok(shots(r.events).length, 'it shot'); assert.ok(near <= HOLD.near, `the nearest was ${near.toFixed(1)} m away`);
});

test('whoever is struck goes down and those around them duck, but not a troll', () => {
  let down = 0, low = 0; const see = (type: RaiderType, n: number) => { down = low = 0; run(cart(), field(type, n), {}, sim => { const L = sim.units.list.filter(u => u.side === 'raid'); down = Math.max(down, L.filter(u => u.hp > 0 && Number(u.mem.stunned ?? 0) > sim.tick).length); low = Math.max(low, L.filter(u => u.hp > 0 && u.resolve?.reaction?.kind === 'hesitate').length); }, 14); };
  see('footman', 14); assert.ok(down >= 2, `${down} on the ground`); assert.ok(low >= 2, `${low} ducked`); see('troll', 2); assert.equal(down, 0);
});

test('the raiders bring one too: it finds people, shoots them down and leaves its own alone', () => {
  let hurt = 0, own = 0, down = 0; const line = [-1.5, -.5, .5, 1.5].map((x, i) => ({ id: `home-${i + 1}`, kind: x < 0 ? 'archer' : 'guard', x, y: 0, z: -3, yaw: 0 })) as Blueprint['units'];
  for (let seed = 1; seed <= 3; seed++) {
    const r = run({ ...empty, seed, units: line }, field('footman', 6, { entry: { x0: -4, x1: 4, z0: 3, z1: 6 }, engines: [{ id: 'cart-1', type: 'volley', x: 0, z: 14, crew: 2, aim: 'unit' }] }), {}, sim => { down = Math.max(down, sim.units.list.filter(u => u.side === 'home' && u.hp > 0 && Number(u.mem.stunned ?? 0) > sim.tick).length); }, 14);
    for (const e of r.events) if ((e.type === 'hurt' || e.type === 'down') && e.other === 'cart-1') { if (/^home/.test(e.id)) hurt++; else own++; }
  }
  assert.ok(hurt >= 3, `${hurt} bolts struck the castle's people`); assert.ok(down >= 1); assert.ok(own <= hurt, `${own} struck its own`);
});

test('its small bolts tear nobody in half, as those of a ballista do', () => {
  const halves = (type: 'ballista' | 'volley') => { let n = 0; for (let key = 0; key < 200; key++) if (fateOf({ tick: 60, part: 'body', how: 'bolt', yaw: 0 }, { kind: 'engine', type }, 'Hit by a crossbow bolt', 'axeman', key).half) n++; return n; };
  assert.equal(halves('volley'), 0); assert.ok(halves('ballista') > 60);
});

test('drawn, loaded, let off in turn, and wound again', () => {
  const at = (w: number, tick: number, fired?: number) => { const bows: Bow[] = [], ev = fired === undefined ? [] : [{ type: 'fired', id: 'volley-1', tick: fired, power: FAN.bows }]; const lever = volleyState(w, { idx: { impacts: new Map([['volley-1', ev]]) }, body: { id: 'volley-1', side: 'home' }, tick } as unknown as Playhead, bows); return { bows, lever }; };
  const all = (b: Bow[], draw: number, loaded: number) => assert.ok(b.length === FAN.bows && b.every(x => Math.abs(x.draw - draw) < .01 && Math.abs(x.loaded - loaded) < .01), JSON.stringify(b));
  all(at(1, 100).bows, 1, 1); all(at(0, 100).bows, 0, 0);
  const mid = at(0, 100 + FAN.gap * 5 + 1, 100); assert.ok(mid.lever < -.3, 'the lever is down');
  order.forEach((k, i) => assert.equal(mid.bows[k].loaded, i <= 5 && 5 * FAN.gap + 1 - i * FAN.gap > 0 ? 0 : 1, `bow ${k}`));
  assert.ok(at(.4, 900, 100).bows.every(b => b.draw > .3 && b.draw < .8 && b.hook === 1 && b.loaded === 0));
});

test('the crossbows are laid on somebody up on a wall before they go off, and lie level again for the winding', () => {
  const aim = (y: number) => { const r = newRecording(1, empty, SCENARIOS.sandbox); r.aims = [{ tick: 100, id: 'cart-1', fireAt: 170, from: [0, 1.6, 0], target: [0, y, 8], flight: .2, side: 'raid' }]; const x = new Index(r); x.update(); return (tick: number) => x.tilt('cart-1', tick); };
  const up = aim(6), down = aim(-2); assert.equal(up(99), 0); assert.ok(up(120) > 0 && up(120) < up(150)); assert.ok(Math.abs(up(170) - Math.atan2(4.6, 8)) < .1, `${up(170)}`); assert.equal(up(210), up(170), 'held for the whole volley'); assert.equal(up(290), 0);
  assert.ok(down(170) < -.3); assert.ok(Math.abs(aim(1.4)(170)) < .03, 'level on the level'); assert.equal(up(170) <= .6 && aim(60)(170) === .6, true, 'no further than the ropes reach');
});

test('a bolt leaves from the nose of its tilted crossbow, and the ropes go along with the stocks', () => {
  for (const a of [-.5, 0, .3, .6]) {
    const p = new Vector3(), q = new Vector3();
    for (const [k, line] of [[2, 'line1in'], [0, 'line1out'], [7, 'line0in'], [9, 'line0out']] as const) {
      const seat = CART.seat[k < 5 ? 0 : 1], eye = [CART.x[k % 5], seat + CART.butt[0], CART.z + CART.butt[1]] as const;
      p.set(...eye).applyMatrix4(tilted(`bow${k}`, a, new Matrix4())); q.set(...eye).applyMatrix4(tilted(line, a, new Matrix4())); assert.ok(p.distanceTo(q) < .01, `${line} at ${a}: ${p.distanceTo(q)}`);
      const foot = line.endsWith('out') ? .71 : CART.axle[0] + .035; q.set(.3, foot, -.9).applyMatrix4(tilted(line, a, new Matrix4())); assert.ok(q.distanceTo(new Vector3(.3, foot, -.9)) < 1e-6, 'made fast below');
    }
    const n = bowAt(2, 0, a), m = bowAt(2, 0); assert.ok(Math.sign(n[1] - m[1]) === Math.sign(a) && n[2] <= m[2] + 1e-9);
  }
});

test("the raiders' cart shoots from farther off than the castle's", () => {
  const line = [-1.2, -.4, .4, 1.2].map((x, i) => ({ id: `home-${i + 1}`, kind: 'guard', x, y: 0, z: 0, yaw: 0 })) as Blueprint['units'];
  const at = (z: number) => { let struck = 0; for (let seed = 1; seed <= 2; seed++) { const s = field('footman', 1, { groups: [{ type: 'footman', count: 1, t: 30 }], yard: { ...SCENARIOS.sandbox.yard, z1: 48 }, engines: [{ id: 'cart-1', type: 'volley', x: 0, z, crew: 2, aim: 'unit' }] }); struck += run({ ...empty, seed, units: line }, s, {}, undefined, 14).events.filter(e => e.type === 'hurt' && e.other === 'cart-1').length; } return struck; };
  assert.ok(RAID_VOLLEY.max > K.max); assert.ok(at(K.max + 8) >= 2, 'it hits from there'); assert.equal(at(RAID_VOLLEY.max + 5), 0, 'but not from anywhere');
});

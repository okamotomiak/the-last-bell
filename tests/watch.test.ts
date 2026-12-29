// These are live sieges. The dwarf chooses every destination himself.
import assert from 'node:assert/strict';
import test from 'node:test';
import { stage, TOWER } from './reinforce.lab.ts';
import { HZ } from '../src/sim/tune.ts';
import { BURST_COST, steamCost, steamLeft } from '../src/sim/steam.ts';
import { G, hookOf, WINCH } from '../src/sim/flight.ts';
import { strikeDistance } from '../src/sim/vanguard.ts';
import { retreatReserve } from '../src/sim/watch.ts';

function field(x = 6, z = 1, pole = true, height = 2.4) {
  const bp = TOWER();
  bp.seed = 5;
  for (const p of bp.pieces) {
    p.x += x; p.z += z - 3;
    if (p.kind === 'post') { p.postHeight = height; p.y = height / 2; }
    else p.y += height - 2.4;
  }
  if (pole) {
    bp.pieces.push({ id: 'post-6', kind: 'post', x: 5, y: 2.4, z: 4, yaw: 0, postHeight: 4.8 });
    bp.fastenings.push({ id: 'field-rope', kind: 'rope', a: 'post-6', b: 'ground' });
  }
  return bp;
}
const ground = { march: true as const, terrain: [] };
/** One who has not brought a stone of his own, which one in three does. */
const giant = (g: ReturnType<typeof stage>, x: number, z: number) => { const o = g.us.recruit('siegeGiant', x, z); o.mem.dealt = 1; return o; };

test('without orders he swings behind a moving giant, attacks, winches back to the boards and attacks again from above', () => {
  const g = stage(field(), [['vanguard', 4, -1]], ground);
  try {
    const u = g.us.home[0], post = [...u.home], o = giant(g, 0, 2);
    o.yaw = Math.PI;
    const facing = () => Math.cos(Math.atan2(u.x - o.x, u.z - o.z) - o.yaw);
    assert.ok(facing() > .3);
    const uses = () => g.log.filter(e => e.steam && e.id === u.id);
    assert.ok(g.step(6 * HZ, () => uses().length === 2), g.told());
    const [swing, strike] = uses(), cable = g.log.find(e => e.type === 'cable')!;
    assert.equal(swing.steam!.action, 'travel');
    assert.ok(swing.steam!.swing && !cable.other);
    assert.ok(Math.hypot(cable.pos[0] - 5, cable.pos[1] - 4.8, cable.pos[2] - 4) < .3);
    assert.equal(strike.steam!.action, 'attack');
    assert.ok(facing() < -.45, 'the pole should take him into the rear quarter');
    assert.ok(g.step(14 * HZ, () => uses().length >= 4), g.told());
    const [, , escape, next] = uses();
    assert.ok(g.log.some(e => e.type === 'slam' && e.other === o.id && e.tick < escape.tick), g.told());
    assert.equal(escape.steam!.action, 'climb');
    assert.ok(strike.steam!.remaining >= escape.steam!.cost, 'the return was affordable before any refill');
    assert.equal(next.steam!.action, 'attack');
    assert.ok(next.pos[1] > 3.4 && Math.hypot(next.pos[0] - 6, next.pos[2] - 1) < 1.5);
    assert.deepEqual(u.home, post, 'a lookout does not rewrite his post for the next wave');
  } finally { g.free(); }
});

test('a partner holds its face while the other swings round the field pole, then fires from behind', () => {
  const g = stage(field(), [['vanguard', 4, -1], ['vanguard', 0, -3]], ground);
  try {
    const [lead, front] = g.us.home, o = giant(g, 0, 2);
    o.yaw = Math.PI;
    const facing = () => Math.cos(Math.atan2(lead.x - o.x, lead.z - o.z) - o.yaw);
    assert.ok(facing() > .5);
    assert.ok(g.step(6 * HZ, () => g.log.some(e => e.id === lead.id && e.other === o.id && e.type === 'cable')), g.told());
    const [pole, face, back] = g.log.filter(e => e.type === 'cable');
    assert.equal(pole.id, lead.id);
    assert.ok(!pole.other && Math.hypot(pole.pos[0] - 5, pole.pos[1] - 4.8, pole.pos[2] - 4) < .3);
    assert.equal(face.id, front.id);
    assert.equal(face.snare, 'face');
    assert.equal(back.id, lead.id);
    assert.ok(facing() < -.54);
    assert.ok(g.step(5 * HZ, () => o.mem.rider === lead.id), g.told());
    const [swing, strike] = g.log.filter(e => e.id === lead.id && e.steam);
    assert.equal(swing.steam!.action, 'travel');
    assert.equal(strike.steam!.action, 'attack');
    assert.ok(strike.steam!.remaining >= retreatReserve(g.us, lead, o));
  } finally { g.free(); }
});

test('when the giant moves during the swing he keeps a clear rear position long enough to afford the trip', () => {
  const bp = field(6.25, -1.2);
  bp.seed = 23;
  bp.pieces.find(p => p.id === 'post-6')!.z = 5.0625;
  const g = stage(bp, [['vanguard', 6.25, -1.2, 2.84]], ground);
  try {
    const u = g.us.home[0], o = giant(g, 2.25, 7.75);
    o.yaw = Math.atan2(-o.x, -10 - o.z);
    assert.ok(g.step(9 * HZ, () => g.log.some(e => e.steam?.swing) && !u.mem.step && g.us.feet(u) < .1), g.told());
    const cost = steamCost(strikeDistance(g.us, u, o)) + retreatReserve(g.us, u, o);
    assert.ok(steamLeft(u, g.s.tick) < cost);
    assert.ok(g.step(2 * HZ, () => g.log.some(e => e.steam?.action === 'attack')), g.told());
    const uses = g.log.filter(e => e.steam).map(e => e.steam!);
    assert.deepEqual(uses.map(e => e.action), ['travel', 'attack']);
    assert.ok(uses[1].remaining >= retreatReserve(g.us, u, o));
    assert.ok(Math.cos(Math.atan2(u.x - o.x, u.z - o.z) - o.yaw) < -.5);
  } finally { g.free(); }
});

test('jumping from a high deck to a nearly level pole he reels in on the descent, behind the giant', () => {
  const bp = field(5, -2, true, 3.6);
  const pole = bp.pieces.find(p => p.id === 'post-6')!;
  pole.x = 6; pole.z = 3;
  const g = stage(bp, [['vanguard', 5, -2, 4.04]], ground);
  try {
    const u = g.us.home[0], hp = u.hp, o = giant(g, 0, 6);
    o.yaw = Math.PI;
    assert.ok(g.step(8 * HZ, () => u.mem.step === 'glide'), g.told());
    assert.ok(Number(u.mem.late) > 0);
    const shot = g.log.findLast(e => e.type === 'cable')!;
    assert.ok(!shot.other);
    assert.ok(Math.hypot(shot.pos[0] - pole.x, shot.pos[2] - pole.z) < .3);
    assert.ok(g.step(5 * HZ, () => g.log.some(e => e.steam?.action === 'attack')), g.told());
    assert.ok(Math.cos(Math.atan2(u.x - o.x, u.z - o.z) - o.yaw) < -.3);
    assert.equal(u.hp, hp);
  } finally { g.free(); }
});

test('a dwarf on a platform waits for the return fare even if he can already afford a shot', () => {
  const g = stage(field(4, -1, false), [['vanguard', 4, -1, 2.84]], ground);
  try {
    const u = g.us.home[0], o = giant(g, 0, 2);
    u.mem.steam = steamCost(strikeDistance(g.us, u, o)) + 3;
    u.mem.steamTick = g.s.tick;
    g.step(HZ);
    assert.ok(steamLeft(u, g.s.tick) >= steamCost(strikeDistance(g.us, u, o)));
    assert.ok(!g.log.some(e => e.type === 'cable') && g.us.feet(u) > 2.7, g.told());
    assert.ok(g.step(10 * HZ, () => g.log.some(e => e.steam?.action === 'attack')), g.told());
    const shot = g.log.find(e => e.steam)!;
    assert.ok(shot.steam!.remaining >= steamCost(4) && shot.steam!.remaining + shot.steam!.cost < 100);
  } finally { g.free(); }
});

for (const type of ['vanguard', 'demolitionist'] as const) test(type + ' gets above infantry and stays up, without attacking or lighting powder', () => {
  const g = stage(field(4, -2, false), [[type, 0, -4]], ground);
  try {
    const u = g.us.home[0];
    g.us.recruit('footman', 0, 1); g.us.recruit('footman', -1, 2);
    assert.ok(g.step(6 * HZ, () => g.us.feet(u) > 2.7 && !u.mem.step), g.told());
    g.step(4 * HZ);
    assert.ok(g.us.feet(u) > 2.7 && g.log.some(e => e.steam?.action === 'climb'), g.told());
    assert.ok(!g.log.some(e => e.type === 'plant' || e.steam?.action === 'attack'));
  } finally { g.free(); }
});

test('two vanguards and a demolitionist climb past the corner post to separate places without hitting the beam', () => {
  const g = stage(field(4, -2, false), [['vanguard', 0, -4], ['vanguard', 1, -4], ['demolitionist', 2, -4]], ground);
  try {
    g.us.recruit('footman', 0, 6);
    g.step(13 * HZ);
    assert.ok(g.us.home.every(u => g.us.feet(u) > 2.7 && !u.mem.step && u.hp === u.maxHp), g.told());
    for (const a of g.us.home) for (const b of g.us.home) {
      if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > .95);
    }
  } finally { g.free(); }
});

test('he steps out from beneath an overhanging deck before firing up at its rim', () => {
  const g = stage(field(4, -2, false), [['vanguard', 4, -2]], ground);
  try {
    const u = g.us.home[0];
    g.us.recruit('footman', 0, 6);
    assert.ok(g.step(5 * HZ, () => g.log.some(e => e.type === 'cable')), g.told());
    assert.ok(Math.hypot(u.x - 4, u.z + 2) > 1.4);
    assert.ok(g.step(4 * HZ, () => g.us.feet(u) > 2.7 && !u.mem.step), g.told());
    assert.equal(u.hp, u.maxHp);
  } finally { g.free(); }
});

test('he slows before catching an open platform and clears its lip without striking the boards', () => {
  const g = stage(field(6, 1, false), [['vanguard', 0, 1.35]], ground);
  try {
    const u = g.us.home[0], hp = u.hp;
    const deck = g.s.bodies.filter(b => b.id.startsWith('plank-'));
    assert.ok(deck.length);
    g.us.recruit('footman', 4, 8);
    assert.ok(g.step(8 * HZ, () => g.us.feet(u) > 2.7 && !u.mem.step), g.told());
    assert.equal(u.hp, hp);
    assert.ok(deck.every(b => !b.gone && !b.shifted));
    assert.equal(g.log.filter(e => e.steam?.action === 'climb').length, 1);
  } finally { g.free(); }
});

test('a dwarf with steam for a swing but not the whole raid takes shelter first', () => {
  const g = stage(field(), [['vanguard', 4, -1]], ground);
  try {
    const u = g.us.home[0], o = giant(g, 0, 2);
    o.yaw = Math.PI;
    u.mem.steam = 58;
    u.mem.steamTick = g.s.tick;
    assert.ok(g.step(6 * HZ, () => g.us.feet(u) > 2.7 && !u.mem.step), g.told());
    assert.deepEqual(g.log.filter(e => e.steam).map(e => e.steam!.action), ['climb']);
  } finally { g.free(); }
});

for (const missing of ['giant', 'pole', 'platform']) test('the ' + missing + ' disappears during a flank cast and no steam is wasted', () => {
  const g = stage(field(), [['vanguard', 4, -1]], ground);
  try {
    const u = g.us.home[0], o = giant(g, 0, 2);
    o.yaw = Math.PI;
    assert.ok(g.step(HZ, () => g.log.some(e => e.type === 'cable')), g.told());
    assert.equal(u.mem.step, 'hitch');
    if (missing === 'giant') g.s.discard(o.b);
    else for (const b of g.s.bodies.filter(b => missing === 'pole' ? b.id === 'post-6' : b.id.startsWith('plank-'))) g.s.discard(b);
    assert.ok(g.step(HZ / 2, () => u.mem.step !== 'hitch'), g.told());
    assert.equal(hookOf(u), null);
    assert.ok(g.log.some(e => e.type === 'unhook') && !g.log.some(e => e.steam), g.told());
  } finally { g.free(); }
});

test('a march while he lines up a flank takes precedence over the pole and the giant', () => {
  const g = stage(field(), [['vanguard', 4, -1]], ground);
  try {
    const u = g.us.home[0], o = giant(g, 0, 2);
    o.yaw = Math.PI;
    assert.ok(g.step(HZ, () => u.mem.step === 'hitch'), g.told());
    g.s.command({ type: 'move', ids: [u.id], x: 7, y: 0, z: -5 });
    assert.ok(g.step(5 * HZ, () => Math.hypot(u.x - 7, u.z + 5) < .7), g.told());
    assert.ok(!g.log.some(e => e.type === 'cable' && e.other === o.id || e.steam?.action === 'attack'), g.told());
  } finally { g.free(); }
});

test('taking over an automatic flank in midair can burst around a side tree to the new order', () => {
  const g = stage(field(), [['vanguard', 4, -1]], {
    ...ground, yard: { x0: -14, x1: 17, z0: -10, z1: 16 },
    terrain: [{ c: [8, 3, 1], h: [.2, 3, .2], as: 'tree' }],
  });
  try {
    const u = g.us.home[0];
    giant(g, 0, 2).yaw = Math.PI;
    assert.ok(g.step(4 * HZ, () => u.mem.step === 'glide' && g.us.feet(u) > 1.85), g.told());
    g.s.command({ type: 'move', ids: [u.id], x: 14, y: 0, z: 7 });
    let last = u.b.rb.linvel(), peak = 0;
    assert.ok(g.step(4 * HZ, () => {
      if (u.mem.step !== 'glide') return true;
      const v = u.b.rb.linvel();
      peak = Math.max(peak, Math.hypot((v.x - last.x) * HZ, (v.y - last.y) * HZ + G, (v.z - last.z) * HZ));
      last = v;
    }), g.told());
    assert.ok(Math.abs(peak - WINCH.burst) < .1);
    const pulls = g.log.filter(e => e.steam).map(e => e.steam!);
    assert.equal(pulls.length, 2);
    assert.ok(!pulls[0].swing?.burst && pulls[1].swing?.linked && pulls[1].swing.burst);
    assert.equal(pulls[1].cost, steamCost(pulls[1].metres) + BURST_COST);
    assert.equal(pulls[1].remaining, pulls[0].remaining - pulls[1].cost);
    assert.ok(g.step(5 * HZ, () => Math.hypot(u.x - 14, u.z - 7) < .75), g.told());
    assert.equal(u.hp, u.maxHp);
  } finally { g.free(); }
});

test('a powder order interrupts a demolitionist on his way up to a lookout', () => {
  const g = stage(field(4, -2, false), [['demolitionist', 0, -4]], ground);
  try {
    const u = g.us.home[0], o = g.us.recruit('footman', 0, 3);
    assert.ok(g.step(3 * HZ, () => u.mem.step === 'aim'), g.told());
    g.s.command({ type: 'blast', ids: [u.id], id: o.id });
    assert.equal(u.mem.prey, o.id);
    assert.ok(g.step(8 * HZ, () => g.log.some(e => e.type === 'plant')), g.told());
    assert.ok(!g.log.some(e => e.steam?.action === 'climb'));
  } finally { g.free(); }
});

test('he cuts the line when the deck is destroyed after takeoff', () => {
  const g = stage(field(4, -2, false), [['vanguard', 0, -4]], ground);
  try {
    const u = g.us.home[0];
    g.us.recruit('footman', 0, 6);
    assert.ok(g.step(3 * HZ, () => u.mem.step === 'bound'), g.told());
    assert.ok(hookOf(u));
    for (const b of g.s.bodies.filter(b => b.id.startsWith('plank-'))) g.s.discard(b);
    g.step(2 * HZ);
    assert.equal(hookOf(u), null);
    assert.ok(g.us.feet(u) < .2 && u.hp === u.maxHp, g.told());
    assert.equal(g.log.filter(e => e.steam).length, 1);
  } finally { g.free(); }
});

for (const why of ['hold', 'collapse', 'occupied'] as const) test('he abandons the lookout on ' + why, () => {
  const g = stage(field(4, -2, false), [['vanguard', 0, -4]], ground);
  try {
    const u = g.us.home[0];
    g.us.recruit('footman', 0, 6);
    if (why === 'occupied') {
      const raider = g.us.recruit('footman', 4, -2);
      raider.b.rb.setTranslation({ x: 4, y: 2.84 + raider.hh + raider.r, z: -2 }, true);
      g.us.root(raider, 2 * HZ);
    }
    else {
      assert.ok(g.step(120, () => u.mem.step === 'aim'), g.told());
      if (why === 'hold') g.s.command({ type: 'stay', hold: true, ids: [u.id] });
      else for (const b of g.s.bodies.filter(b => b.id.startsWith('plank-'))) g.s.discard(b);
    }
    g.step(HZ);
    assert.ok(!g.log.some(e => e.steam) && g.us.feet(u) < .2, g.told());
    assert.equal(hookOf(u), null);
  } finally { g.free(); }
});

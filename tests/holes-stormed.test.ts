// Your own soldiers go down a sapper's hole and fight him in the gallery.
import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stones } from './people.lab.ts';
import { stage, type Man } from './reinforce.lab.ts';
import type { Blueprint, Scenario, UnitKind } from '../src/sim/model.ts';
import type { Command } from '../src/sim/tune.ts';
import type { Put } from './designs.ts';
import { shoulders } from '../src/sim/layout.ts';
import { grown, SAP } from '../src/sim/sapping.ts';
import { newRecording } from '../src/game/recording.ts';
import { front, holesOf } from '../src/game/view/holes.ts';

const deck = () => D('timber', [['post', -1, 0], ['post', 1, 0], ['beam', 0, 0, 0], ['plank', -.5, 0, 90], ['plank', .5, 0, 90]] as Put[], 'iron') as Blueprint;
/** Soldiers a good way back from a deck, and sappers who dig for its posts. `frail` leaves a sapper the health he has. */
function siege(men: Man[], n = 1, o: { hp?: number; bp?: Blueprint; sc?: Partial<Scenario> } = {}) {
  const g = stage(o.bp ?? deck(), men, { id: 'sandbox', ...o.sc } as Partial<Scenario>), sappers = Array.from({ length: n }, (_, i) => g.us.recruit('sapper', i * .9, 9)); if (o.hp) for (const u of sappers) u.hp = u.maxHp = o.hp;
  const hole = () => g.us.saps.list[0], ids = g.us.home.map(u => u.id), give = (c: object) => g.s.command({ ids, ...c } as Command), into = (more = {}) => give({ type: 'move', x: hole().at[0], y: hole().at[1], z: hole().at[2], ...more });
  const steps = () => g.log.flatMap(e => e.hole && !/^(stroke|fill|clash)$/.test(e.hole.step) ? [e.hole.step] : []).join(' '), deep = () => { assert.ok(g.step(4000, () => sappers.every(u => u.mem.hidden)), g.told()); };
  return { ...g, sappers, hole, give, into, steps, deep, men: g.us.home };
}
const out = (g: ReturnType<typeof siege>) => { for (const u of g.men) if (u.state !== 'down') assert.ok(!u.mem.hidden && u.b.col.isEnabled() && g.us.feet(u) > -.1 && u.b.rb.gravityScale() === 1, g.told()); };

test('sent to the hole, every kind that fights by hand goes down it and kills the sapper: the post stands', () => {
  for (const kind of ['guard', 'knight', 'pikeman', 'vanguard'] as UnitKind[]) {
    const g = siege([[kind, -.6, -2], [kind, .6, -2]]); try {
      g.deep(); for (const u of g.men) u.hp = u.maxHp = 30; g.into(); assert.ok(g.step(1500, () => g.men.some(u => u.mem.hidden)), kind + g.told()); assert.ok(g.step(3000 /* a pike hits one time in three down there, and it may take him a while */, () => g.hole().done), kind + g.told());
      assert.match(g.steps(), /^dig under enter( enter)? cleared$/, kind); assert.equal(g.sappers[0].state, 'down'); assert.ok(g.us.feet(g.sappers[0]) < -.5, 'he lies in it'); g.step(1200); out(g); if (kind !== 'vanguard') /* his cables pull at the deck he starts under */ assert.ok(!g.s.bodies.some(b => b.gone && /^post/.test(b.id)), 'a post went'); assert.equal(g.log.filter(e => e.type === 'noway').length, 0);
    } finally { g.free(); }
  }
});
test('told to attack a sapper who has gone under, they go in after him', () => {
  const g = siege([['guard', 0, -2]]); try { g.deep(); g.give({ type: 'attack', id: g.sappers[0].id }); assert.ok(g.step(1500, () => g.men[0].mem.hidden), g.told()); assert.ok(g.step(1500, () => g.hole().done), g.told()); assert.match(g.steps(), /cleared$/); g.step(200); out(g); } finally { g.free(); }
});
test('posted beside the hole they go in unasked; farther off, or holding their spot, they do not', () => {
  const by = (dx: number, hold: boolean) => { const g = siege([['guard', 0, -2]]); try { g.deep(); g.sappers[0].hp = g.sappers[0].maxHp = 60; const [x, y, z] = g.hole().at; g.men[0].b.rb.setTranslation({ x: x + dx, y: g.men[0].y, z }, true); g.step(2); g.men[0].home = [x + dx, y, z]; g.men[0].mem.moved = 1; g.men[0].mem.held = +hold; return !!g.step(400, () => g.men[0].mem.hidden); } finally { g.free(); } };
  assert.ok(by(2, false)); assert.ok(!by(5, false)); assert.ok(!by(2, true));
});
test('archers, masons and dwarves with a barrel stay out of it', () => {
  const g = siege([['archer', -1, -2], ['crossbow', 0, -2], ['demolitionist', 1, -2]], 1, { hp: 200 }); try { g.deep(); g.into(); g.step(900); assert.ok(!/enter/.test(g.steps()), g.told()); } finally { g.free(); }
});
test('while they fight nobody digs, and the ridge on the ground stands still with it', () => {
  const g = siege([['guard', 0, -2]], 1, { hp: 400 }); try {
    g.deep(); g.men[0].hp = g.men[0].maxHp = 400; g.into(); assert.ok(g.step(1500, () => /enter/.test(g.steps())), g.told()); const h = g.hole(), was = grown(h, g.s.tick), t0 = g.s.tick; assert.ok(was < 1); g.step(700); assert.equal(grown(h, g.s.tick), was); assert.ok(h.lit < 0); assert.ok(g.sappers[0].hp < 400 && g.men[0].hp < 400, 'they do not hit each other');
    g.us.hurt(g.men[0], 999, g.sappers[0].id, 'Test', 'cut'); g.step(60); assert.match(g.steps(), /enter resume$/); assert.ok(grown(h, g.s.tick) > was); assert.ok(g.step(3000, () => h.done)); assert.match(g.steps(), /resume lit fall$/);
    const r = Object.assign(newRecording(1, deck(), g.s.s), { events: g.log }), seen = [...holesOf(r)][0]; for (const t of [t0 + 1, t0 + 300, h.lit - 200, h.lit]) assert.ok(Math.abs(front(seen, t) - grown(h, t) * h.long) < .02, `${front(seen, t)} m drawn, ${grown(h, t) * h.long} m dug`);
  } finally { g.free(); }
});
test('they stamp the fire out if they are in time, and climb out alive if the ground goes first', () => {
  for (const hp of [2, 400]) { const g = siege([['guard', 0, -2]], 1, { hp }); try {
    g.deep(); g.men[0].hp = g.men[0].maxHp = 60; const [x, y, z] = g.hole().at; g.men[0].mem.held = 1; g.men[0].b.rb.setTranslation({ x: x + 1, y: g.men[0].y, z }, true); g.men[0].home = [x + 1, y, z]; g.men[0].mem.moved = 1; assert.ok(g.step(3000, () => g.hole().lit >= 0), g.told()); g.into(); assert.ok(g.step(SAP.burn + 10, () => g.hole().done), g.told());
    assert.match(g.steps(), hp === 2 ? /lit enter cleared$/ : /lit enter fall$/); g.step(200); assert.notEqual(g.men[0].state, 'down'); out(g);
  } finally { g.free(); } }
});
test('called back, told to stop or sent elsewhere, he climbs out again', () => {
  for (const c of [{ type: 'stay' }, { type: 'move', x: 3, y: 0, z: -3 }, { type: 'stance', stance: 'back' }]) { const g = siege([['guard', 0, -2]], 1, { hp: 400 }); try {
    g.deep(); g.men[0].hp = g.men[0].maxHp = 400; g.into(); assert.ok(g.step(1500, () => g.men[0].mem.hidden), g.told()); g.step(150); g.give(c); assert.ok(g.step(400, () => !g.men[0].mem.hidden), c.type + g.told()); g.step(500); out(g); assert.match(g.steps(), /enter resume( lit)?( fall)?$/, c.type); if (c.type === 'move') assert.ok(Math.hypot(g.men[0].x - 3, g.men[0].z + 3) < 1, g.told());
  } finally { g.free(); } }
});
test('a mason leaves the hole alone while friends are in it, and a stone buries them all', () => {
  const g = siege([['guard', 0, -2], ['mason', -4, -2]], 1, { hp: 90 }); try {
    g.deep(); g.men[0].hp = g.men[0].maxHp = 90; g.s.command({ type: 'move', ids: [g.men[0].id], x: g.hole().at[0], y: 0, z: g.hole().at[2] }); assert.ok(g.step(1500, () => g.men[0].mem.hidden), g.told() + g.steps()); g.step(700); assert.ok(!g.hole().done && g.men[1].mem.job !== 'fill', g.told());
    const [x, , z] = g.hole().at; g.s.boulder([x + .4, 6, z], [0, -4, 0], 60, 'home'); assert.ok(g.step(150, () => g.hole().done)); assert.match(g.steps(), /crushed$/); assert.equal(g.men[0].state, 'down'); assert.equal(g.sappers[0].state, 'down');
  } finally { g.free(); }
});
test('no more than three go down at once, and a sapper cannot get past them', () => {
  const g = siege([-1.5, -.5, .5, 1.5, 2.5].map(x => ['guard', x, -2] as Man), 2, { hp: 400 }); try { g.deep(); g.into(); let most = 0; g.step(1500, () => { most = Math.max(most, g.men.filter(u => u.mem.hidden && u.state !== 'down' /* whoever fell there still lies there, and leaves room for the next */).length); return false; }); assert.equal(most, 3, g.told()); g.us.retreat(g.sappers[0]); g.step(200); assert.ok(g.sappers[0].mem.hidden, g.told()); } finally { g.free(); }
});
test('through a wall that is shut there is no way, and nobody goes', () => {
  const g = siege([['guard', 0, -3]], 1, { bp: D('timber', stones(4, 0), 'mortar') as Blueprint, sc: { terrain: shoulders(3.3, 1.5, -3, 1.5) } as Partial<Scenario> }); try { g.deep(); g.into(); g.step(600); assert.ok(!/enter/.test(g.steps())); assert.ok(g.log.some(e => e.type === 'noway')); } finally { g.free(); }
});
test('a recording that begins while they fight still knows how long nobody dug, and it all plays the same twice', () => {
  const run = () => { const g = siege([['guard', 0, -2], ['vanguard', 1, -2]], 2, { hp: 12 }); try { g.deep(); g.into(); assert.ok(g.step(1500, () => /enter/.test(g.steps()))); g.step(30); g.s.drain(); g.s.restart(); const kept = g.s.drain().events.find(e => e.hole)!; assert.equal(kept.hole!.was!.holds!.length, 1); g.step(1800); return JSON.stringify([g.steps(), g.log.map(e => [e.tick, e.observed]), g.us.list.map(u => [u.id, u.hp, u.x, u.y, u.z])]); } finally { g.free(); } }; assert.equal(run(), run());
});

// The Infernal Host against what else there is: moats, rubble, fire and the dwarves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { D, run, yard } from './people.lab.ts';
import { stage } from './reinforce.lab.ts';
import { HZ } from '../src/sim/tune.ts';
import { SPEC, type Blueprint, type Piece, type RaiderType } from '../src/sim/model.ts';
import { BELFRY, CALL } from '../src/sim/infernalStats.ts';
import { letGo } from '../src/sim/fuse.ts';

const across = (zs: number[]) => zs.flatMap((z, j) => [-4, -2, 0, 2, 4].map((x, i): Piece => ({ id: `moat-${j * 5 + i + 1}`, kind: 'moat', x, y: SPEC.moat.size[1] / 2, z, yaw: 0 })));
const design = (pieces: Piece[]): Blueprint => { const bp = D('timber', []); bp.pieces.push(...pieces); return bp; };
const moat = (zs: number[], type: RaiderType, count: number, seconds = 90) => run(design(across(zs)), yard([{ t: 0, count, type }], { duration: seconds, build: { x0: -3.4, x1: 3.4, z0: -4.3, z1: 5 } }));
const said = (r: ReturnType<typeof run>, what: RegExp) => r.events.filter(e => what.test(e.observed)).length;

for (const [type, count] of [['imp', 8], ['hellsmith', 5], ['chainFiend', 5], ['pitLord', 2]] as const) test(`a moat does not stop ${count} of ${type}: they fill it with brushwood`, () => {
  const r = moat([-1], type, count); assert.equal(r.result!.won, false, 'they never got across');
});
test('hellhounds leap a moat one section wide, and two rows stop them', () => {
  const one = moat([-1], 'hellhound', 4, 40); assert.ok(said(one, /^Hellhound leapt over moat/i) >= 1); assert.equal(one.events.filter(e => e.type === 'splash').length, 0); assert.equal(one.result!.won, false);
  const two = moat([-1, 1], 'hellhound', 4, 40); assert.equal(said(two, /leapt over moat/i), 0); assert.equal(two.result!.won, true);
});

test('the two giants wade back out of a moat, and everybody else of the Host drowns', () => {
  for (const [type, lives] of [['pitLord', true], ['infernalGolem', true], ['hellsmith', false]] as const) {
    const g = stage(null, [], {}), u = g.us.recruit(type, 0, 6); g.step(5); g.us.drown(u.b); assert.equal(u.hp > 0, lives, type); assert.equal(!!u.wadingBack, lives, type); g.free();
  }
});

// ---- fire ----
test('flames leave smith and Pit Lord alone, eat the belfry, and set off a Cinderborn', () => {
  const g = stage(null, [['guard', 0, 9]], { units: ['guard'] }), burn = (u: ReturnType<typeof g.us.recruit>) => g.us.hurt(u, 1, 'post-1', 'Too close to burning Post 1', 'burn');
  const smith = g.us.recruit('hellsmith', 6, -8), lord = g.us.recruit('pitLord', -6, -8), golem = g.us.recruit('infernalGolem', 0, -12), born = g.us.recruit('cinderborn', 0, 12), man = g.us.recruit('chainFiend', 10, -12); g.step(5);
  for (const u of [smith, lord, golem, born, man]) burn(u);
  assert.equal(smith.hp, smith.maxHp); assert.equal(lord.hp, lord.maxHp); assert.equal(golem.hp, golem.maxHp); assert.equal(golem.mem.carriage, BELFRY.hp - 1); assert.equal(man.hp, man.maxHp - 1);
  assert.equal(born.hp, born.maxHp); assert.equal(born.mem.step, 'fuse'); g.step(4 * HZ, () => g.log.some(e => e.type === 'blast')); assert.ok(g.log.some(e => e.type === 'blast' && e.id === born.id), 'it never went up'); g.free();
});

// ---- the dwarves ----
const duel = (type: RaiderType, seed: number, seconds = 45) => { const g = stage(null, [['vanguard', 0, -4]], { units: ['vanguard'] }), u = g.of('vanguard')[0]; g.step(seed * 7); const o = g.us.recruit(type, 0, 6); g.step(seconds * HZ, () => u.hp <= 0 || o.hp <= 0); return { g, u, o }; };
test('a vanguard leaps at the two giants: on to the neck of a Pit Lord, and into the belfry of a Golem', () => {
  let rides = 0, slams = 0, spilt = 0;
  for (let seed = 1; seed <= 4; seed++) { const a = duel('pitLord', seed); rides += a.g.log.filter(e => e.type === 'latch').length; assert.ok(!a.g.log.some(e => /^Beheaded/.test(e.inferred ?? '')), 'his head stays on'); a.g.free(); }
  for (let seed = 1; seed <= 3; seed++) { const b = duel('infernalGolem', seed, 30); slams += b.g.log.filter(e => e.type === 'slam' && e.other === b.o.id).length; assert.equal(b.g.log.filter(e => e.type === 'latch').length, 0); spilt += b.g.log.filter(e => e.infernal === 'spill').length; b.g.free(); }
  console.log('# rides', rides, 'leaps at the belfry', slams, 'spilt', spilt); assert.ok(rides > 0, 'nobody got on to his neck'); assert.ok(slams > 0, 'nobody struck the Golem'); assert.ok(spilt > 0, 'the belfry never broke');
});
test('a vanguard cuts the chain that reels him in about half the time, and a guard never does', () => {
  const hooks = (kind: 'vanguard' | 'guard') => { let cut = 0, caught = 0; for (let seed = 1; seed <= 12; seed++) { const g = stage(null, [[kind, 0, 0]], { units: [kind] }); g.step(seed * 13); g.us.recruit('chainFiend', 0, 4.5); g.step(6 * HZ, () => g.log.some(e => e.infernal === 'cut' || /Hooked by/.test(e.inferred ?? ''))); cut += +g.log.some(e => e.infernal === 'cut'); caught += +g.log.some(e => /Hooked by/.test(e.inferred ?? '')); g.free(); } return [cut, caught]; };
  const dwarf = hooks('vanguard'), guard = hooks('guard'); console.log('# cut and caught: vanguard', dwarf.join(), 'guard', guard.join()); assert.ok(dwarf[0] >= 2 && dwarf[1] >= 2); assert.equal(guard[0], 0); assert.ok(guard[1] >= 8);
});
test('the call of a Succubus holds a dwarf half as long', () => {
  const held = (kind: 'guard' | 'mountainMage') => { const g = stage(null, [[kind, 0, 0]], { units: [kind] }), u = g.of(kind)[0]; g.us.recruit('succubus', 0, 6); let at = 0; g.step(20 * HZ, () => { at = Number(u.mem.spellUntil ?? 0) - g.s.tick; return u.mem.calledBy; }); g.free(); return at; };
  const man = held('guard'), dwarf = held('mountainMage'); assert.ok(man > CALL.spell - 5, `${man}`); assert.ok(dwarf > 0 && dwarf <= CALL.spell / 2, `${dwarf}`);
});
test('both giants send a barrel back with a sweep of the arm', () => {
  for (const type of ['pitLord', 'infernalGolem'] as const) {
    let back = 0; for (let seed = 1; seed <= 8; seed++) { const g = stage(null, [['demolitionist', 0, -9]], { units: ['demolitionist'] }); g.step(seed * 7); const o = g.us.recruit(type, 0, 4); o.mem.nextThrow = 1e9; g.step(20); letGo(g.us, g.of('demolitionist')[0], [o.x, .2, o.z - 2.2]); g.step(4 * HZ, () => g.log.some(e => e.type === 'blast')); back += +g.log.some(e => e.type === 'boot' && /knocked the barrel back/.test(e.observed)); g.free(); }
    console.log('#', type, 'sent back', back, 'of 8'); assert.ok(back > 0, type);
  }
});

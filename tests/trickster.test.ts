// The commander who attacks twice: a loud attack where raids have gone before, then the real one from the other side. See "Who leads them" in DESIGN.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, first } from './lab.ts';
import { castle, seedOf } from './wary.lab.ts';
import { BOTH } from './trickster.lab.ts';
import { decoys, FEINT, feints, styleOf, type Style } from '../src/sim/commander.ts';
import { TROOP_COST, waveBudget } from '../src/sim/armies.ts';
import { survivalScenario } from '../src/sim/survival.ts';
import type { RaiderType } from '../src/sim/model.ts';

const price = (p: Partial<Record<RaiderType, number>>) => Object.entries(p).reduce((s, [k, n]) => s + n * TROOP_COST[k as RaiderType], 0);

test('the loud attack is cheap, and keeps the captain and those who open walls for the real one', () => {
  const people = { footman: 9, shield: 3, ladder: 4, captain: 1, axeman: 4, bowman: 4 }, few = decoys(people);
  assert.ok(price(few) <= FEINT.share * price(people) && price(few) > .2 * price(people));
  assert.ok(!few.captain && !few.ladder && !few.axeman && few.footman! < 9);
});

test('it goes where raids have gone before, the rest come from the other side for the same money', () => {
  const s = castle('classic', 6, 1, undefined, 'trickster'), sc = survivalScenario(s);
  assert.deepEqual(sc.feint, { t: FEINT.wait, side: 'left' });
  for (const g of sc.groups) assert.equal(g.from, g.t < FEINT.wait ? 'left' : 'right');
  assert.ok(price(Object.fromEntries(sc.groups.map(g => [g.type, sc.groups.filter(o => o.type === g.type).reduce((n, o) => n + o.count, 0)]))) <= waveBudget(6, 'normal', false));
  assert.ok(sc.groups.every(g => g.count > 0));
});

test('no other commander does it, and never the first of a siege or two in a row', () => {
  const seen = new Set<Style>();
  for (let seed = 1; seed < 200; seed++) for (let n = 1; n < 6; n++) { const k = styleOf(seed, n); seen.add(k); if (n === 1) assert.notEqual(k, 'trickster'); assert.ok(k !== 'trickster' || styleOf(seed, n + 1) !== k); assert.equal(!!feints({ army: 'classic', seed, chief: n }), k === 'trickster'); }
  assert.equal(seen.size, 6); assert.equal(feints({ army: 'zombies', seed: seedOf('trickster', 1), chief: 2 }), undefined);
});

test('with a gap on both sides, the second attack comes through the other one', () => {
  const s = castle('classic', 6, 1, undefined, 'trickster', BOTH), sc = survivalScenario(s), through = new Map<string, number>();
  const r = run(s.blueprint, { ...sc, engines: [] }, {}, sim => { for (const u of sim.units.list) if (u.side === 'raid' && u.state !== 'down' && u.state !== 'retreat' && u.type !== 'batSwarm' && u.z < 2 && !through.has(u.id)) through.set(u.id, u.x); }, 55);
  const real = new Set(r.events.filter(e => e.type === 'spawn' && e.tick > (FEINT.wait + 1) * 60).map(e => e.id)), used = [...through].filter(([id]) => real.has(id));
  assert.ok(first(r.events, 'muster', /./, /a feint/) < (FEINT.wait + 3) * 60); assert.ok(used.length >= 5, `${used.length} got there`); assert.ok(used.every(([, x]) => x > -8), JSON.stringify(used));
});

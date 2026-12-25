// The commander who learns which way in kills raiders, and raiders who refuse it. See "Who leads them" in DESIGN.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, first } from './lab.ts';
import { castle, seedOf } from './wary.lab.ts';
import { shunned, styleOf } from '../src/sim/commander.ts';
import { bury, learn, observe, readIntel, stopped, type Grave, type Intel } from '../src/sim/scouting.ts';
import { survivalScenario } from '../src/sim/survival.ts';
import { commandSays } from '../src/game/story.ts';

const GAP: Grave = { x: -9.4, z: 5, times: 2, quiet: 0 };
/** Everybody who sets foot on the spikes in the passage. */
function raid(groups: { type: 'footman' | 'axeman'; count: number; t: number }[], maxT: number, graves = [GAP]) {
  const s = castle('classic', 6, 1, graves), through = new Set<string>(), sc = { ...survivalScenario(s), groups, engines: [] };
  const r = run(s.blueprint, sc, {}, sim => { for (const u of sim.units.list) if (u.side === 'raid' && u.state !== 'retreat' && u.x < -8.6 && u.z < 6 && u.z > 1) through.add(u.id); }, maxT);
  return { ...r, through };
}

test('a place counts once half of a raid fell there, and is forgotten after three raids that stayed clear', () => {
  const here: [number, number][] = [[-9, 5], [-9.5, 4], [-10, 6], [-9, 4.5]], away: [number, number][] = [[4, 9], [8, 2], [0, -3], [-2, 12], [6, 14], [-8, 14]];
  const one = bury([], [...here, [5, 5]]); assert.equal(one[0].times, 1); assert.ok(Math.hypot(one[0].x + 9.4, one[0].z - 4.9) < .3);
  assert.equal(bury(one, [...here, [5, 5]])[0].times, 2);
  assert.deepEqual(bury([], here), [], 'too few to tell'); assert.deepEqual(bury([], away), [], 'spread over the yard');
  let g = bury(one, away); assert.equal(g[0].quiet, 1); g = bury(bury(g, []), []); assert.deepEqual(g, []);
});

test('survivors tell of the place even when the captain falls', () => {
  const o = observe(); o.entered.footman = 6; for (let i = 0; i < 6; i++) stopped(o, 'caltrops-1', false, [-9, 5]); o.fell = 1;
  const one = learn(undefined, o)!, two = readIntel(JSON.parse(JSON.stringify(learn(one, o))))!;
  assert.equal(two.fresh, true); assert.deepEqual(two.graves, [{ x: -9, z: 5, times: 2, quiet: 0 }]);
});

test('only a wary commander refuses it, never the first captain, and the scouts say so', () => {
  const intel: Intel = { returns: {}, best: 'footman', threat: 'traps', side: 'left', waves: 5, graves: [GAP] }, seed = seedOf('wary', 1);
  assert.equal(shunned({ army: 'classic', seed, chief: 2, intel }).length, 1);
  assert.equal(shunned({ army: 'classic', seed: seedOf('butcher', 1), chief: 2, intel }).length, 0);
  assert.equal(shunned({ army: 'zombies', seed, chief: 2, intel }).length, 0);
  assert.equal(shunned({ army: 'classic', seed, chief: 2, intel: { ...intel, graves: [{ ...GAP, times: 1 }] } }).length, 0);
  for (let s = 1; s < 200; s++) assert.notEqual(styleOf(s, 1), 'wary');
  assert.ok(commandSays({ seed, intel, rival: { n: 2 } as never }).some(l => /on your left.*not go that way/.test(l)));
});

test('axemen cut a way in elsewhere and leave the spiked gap alone, though it is wide open', () => {
  const groups = [{ type: 'axeman' as const, count: 5, t: 0 }, { type: 'footman' as const, count: 5, t: 1 }];
  const wary = raid(groups, 40); assert.equal(wary.through.size, 0); assert.ok(first(wary.events, 'chop') < Infinity);
  assert.ok(raid(groups, 30, []).through.size > 3, 'anybody else walks into it');
});

test('raiders who can open no other way take the gap in the end', () => {
  const r = raid([{ type: 'footman', count: 6, t: 0 }], 60), at = first(r.events, 'muster', /./, /the one they feared/);
  assert.ok(at > 15 * 60 && at < 40 * 60, `after ${at / 60} s`); assert.ok(r.through.size > 0);
});

// Raiders are met one kind at a time, and a commander chooses only among those already met. See "Who comes when" in DESIGN.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARRIVES, arrives, joining, newcomers, type Army } from '../src/sim/armies.ts';
import { newSurvival, preview, survivalScenario } from '../src/sim/survival.ts';
import { waveOf } from '../src/sim/village.ts';
import type { Castle } from '../src/sim/commander.ts';
import type { Intel } from '../src/sim/scouting.ts';

type Led = Exclude<Army, 'zombies'>;
const ENGINE = new Set(['catapult', 'ballista', 'ram', 'trebuchet', 'tower', 'bastion', 'volley']), BEAST = new Set(['warg', 'troll', 'golem', 'siegeGiant', 'wyvern', 'dornak']);
const castle: Castle = { wood: 20, stone: 10, high: 3, gates: 1, traps: 3, bows: 5, blades: 3, engines: 1, crowd: 3 };
const intel = (waves: number, threat: Intel['threat']): Intel => ({ returns: {}, best: 'footman', threat, side: 'left', waves, n: 1 + waves % 3 });
/** Everybody in one wave. */
function come(army: Led, n: number, long: boolean, level: 'easy' | 'normal' | 'hard', seed: number, how: number) {
  const seen = how ? { scouted: castle, intel: intel(n - 1, (['arrows', 'traps', 'walls'] as const)[seed % 3]) } : {}, cruel = how === 2;
  if (long) { const w = waveOf(seed, n, level, army, seen.intel, seen.scouted, cruel); return new Set<string>([...Object.keys(w.people), ...w.engines]); }
  const sc = survivalScenario({ ...newSurvival(level, seed, army, cruel), wave: n, ...seen, ...(how && { rival: { n: 1 + seed % 3, by: 'traps' as const } }) });
  return new Set<string>([...sc.groups.map(g => g.type!), ...sc.engines!.map(e => e.type)]);
}

test('footmen come alone first, and then never more than one new fighter with one new engine or beast', () => {
  for (const army of ['classic', 'fantasy'] as const) for (const long of [false, true]) {
    assert.deepEqual(newcomers(army, 1, long), ['footman']);
    for (let n = 2; n <= 14; n++) {
      const fresh = newcomers(army, n, long).filter(k => k !== 'captain' || !long);
      assert.ok(fresh.filter(k => !ENGINE.has(k) && !BEAST.has(k)).length <= 1, `${army} ${n}: ${fresh}`);
      assert.ok(fresh.filter(k => ENGINE.has(k) || BEAST.has(k)).length <= 1, `${army} ${n}: ${fresh}`);
      if (army === 'classic' && !long) assert.ok(fresh.length, `nobody new in ${army} wave ${n}`);
    }
  }
});

test('nobody comes before their wave, whoever leads, and everybody new is there on it', () => {
  for (const army of ['classic', 'fantasy', 'infernal'] as const) for (const long of [false, true]) for (const level of ['easy', 'normal', 'hard'] as const) for (let seed = 1; seed < 9; seed++) for (const how of [0, 1, 2]) for (let n = 1; n <= 15; n++) {
    const here = come(army, n, long, level, seed, how), where = `${army} ${long ? 'long' : 'survival'} ${level} wave ${n}, seed ${seed}, ${how}: ${[...here]}`;
    for (const k of here) if (k !== 'crew') assert.ok(arrives(army, k as 'footman', long) <= n, `${k} early in ${where}`);
    for (const k of newcomers(army, n, long)) assert.ok(here.has(k), `${k} missing from ${where}`);
  }
});

test('a commander in Survival can choose any rank met so far', () => {
  const seen = new Set<string>(); // the seventh wave as written has no axemen
  for (let seed = 1; seed < 30; seed++) for (const k of come('classic', 8, false, 'normal', seed, 1)) seen.add(k);
  for (const k of ['footman', 'shield', 'axeman', 'ladder', 'bowman', 'captain', 'sapper']) assert.ok(seen.has(k), k);
});

test('the player is told who is new', () => {
  assert.equal(joining('classic', 1, false), ''); assert.equal(joining('classic', 2, false), 'New among them: shield bearers and catapults');
  assert.equal(joining('zombies', 4, true), 'New among them: zombie bears'); assert.equal(joining('zombies', 5, true), '');
  assert.equal(preview({ ...newSurvival('normal', 1, 'fantasy'), wave: 6 }).joining, 'New among them: trolls');
  for (const army of ['classic', 'fantasy', 'infernal'] as const) for (const k of Object.keys(ARRIVES[army])) for (const long of [false, true]) { const n = arrives(army, k as 'footman', long); if (n > 1 && n < 99) assert.match(joining(army, n, long), /^New among them: \w/); }
});

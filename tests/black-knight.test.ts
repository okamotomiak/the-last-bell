// The black knight: a raider in plate with a long sword in both hands, a match for a knight of the castle.
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { ARRIVES, newcomers } from '../src/sim/armies.ts';
import { isKnight, isPlated } from '../src/sim/model.ts';
import { FOLK, TROOP_COST } from '../src/sim/roster.ts';
import { portrait, unitPortrait } from '../src/game/portraits.ts';
import { actorName, movesLike } from '../src/game/view/cast.ts';
import { Show } from '../src/game/view/show.ts';
import { fighterScene } from '../src/game/view/fighterScene.ts';
import { indexOf } from '../src/game/recording.ts';
import { D, yard } from './people.lab.ts';
import { battle } from './wings.lab.ts';
import type { Blueprint } from '../src/sim/model.ts';

const fight = (mine: string, n: number, them: number, seed: number) => {
  const units = Array.from({ length: n }, (_, i) => ({ id: `${mine}-${i + 1}`, kind: mine, x: (i - (n - 1) / 2) * 1.1, y: 0, z: -2, yaw: 0 }));
  return battle({ ...D('timber', []), seed, units } as unknown as Blueprint, { ...yard([], { duration: 60, units: ['guard', 'knight'], groups: [{ type: 'blackKnight', count: them, t: 0 }] as never }), seed } as never, 2400, { seed } as never);
};
const fallen = (r: ReturnType<typeof fight>, who: string) => r.events.filter(e => e.type === 'down' && e.id.startsWith(who + '-')).length;

test('he wears plate, is drawn on the knight\'s model and moves as a knight does', () => {
  assert.ok(isPlated('blackKnight') && isKnight('blackKnight')); assert.equal(actorName('blackKnight', .3), 'knight'); assert.equal(movesLike('blackKnight'), 'knight'); assert.equal(movesLike('footman'), 'footman');
  for (const p of [portrait('blackKnight'), unitPortrait('blackKnight'), '/condition/blackKnight.webp']) assert.ok(p && existsSync('public' + p), String(p));
});
test('he comes late, as the only new fighter of his wave, and costs more than a captain', () => {
  assert.ok(FOLK.blackKnight.hp > FOLK.captain.hp && TROOP_COST.blackKnight > TROOP_COST.captain); const [survival, long] = ARRIVES.classic.blackKnight!;
  for (const [n, village] of [[survival, false], [long, true]] as const) assert.deepEqual(newcomers('classic', n, village).filter(k => k in FOLK), ['blackKnight']);
});
test('knight and black knight cross swords: blows are parried on both sides, and either may win', () => {
  let ours = 0, theirs = 0, home = 0, raid = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const r = fight('knight', 1, 1, seed); ours += fallen(r, 'knight'); theirs += fallen(r, 'blackKnight');
    for (const e of indexOf(r).exchanges) if (e.result === 'parry') { if (r.bodies[e.from]?.side === 'home') home++; else raid++; }
  }
 assert.ok(home > 3 && raid > 3); assert.ok(ours >= 2 && theirs >= 2);
});
test('one guard cannot hold him, three can', () => {
  let one = 0, three = 0; for (const seed of [1, 2, 3, 4]) { one += fallen(fight('guard', 1, 1, seed), 'blackKnight'); three += fallen(fight('guard', 3, 1, seed), 'blackKnight'); }
  assert.ok(one <= 2 && three >= 2);
});
test('the gallery shows the two of them taking turns', () => {
  const r = fighterScene(new Show({}), 'knight-bout').make(11), e = indexOf(r).exchanges.filter(x => x.result !== 'windup');
  assert.deepEqual(e.map(x => r.bodies[x.from]!.type), ['knight', 'blackKnight', 'knight', 'blackKnight', 'knight', 'blackKnight', 'knight']); assert.deepEqual(e.map(x => x.result), ['parry', 'parry', 'parry', 'parry', 'parry', 'hit', 'parry']);
});

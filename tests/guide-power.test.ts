import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { entryOf, ENTRIES } from '../src/game/guide/entries.ts';
import { ANSWERS, POWER, search } from '../src/game/guide/find.ts';
import { MEASURED } from '../src/game/guide/powerMeasured.ts';
import { BLOWS, POWERS, SKILLS, powerOf, rank, worthText } from '../src/game/guide/power.ts';
import { UNIT_SPEC } from '../src/sim/model.ts';
import { isMount } from '../src/sim/roster.ts';

const fact = (id: string, name: string) => entryOf(id).facts.find(f => f[0] === name)?.[1];

test('everybody who fights has a power score, a footman 100', () => {
  assert.equal(powerOf('footman')!.power, 100);
  for (const k of Object.keys(UNIT_SPEC) as (keyof typeof UNIT_SPEC)[]) {
    if (isMount(k)) { assert.match(fact(k, 'Power score') ?? '', /^Counted with the /, k); continue; }
    const p = POWERS.find(x => x.kind === k)!; assert.ok(p, k);
    for (const v of [p.tough, p.attack, p.reach, p.move, p.skill, p.power]) assert.ok(Number.isFinite(v) && v > 0, `${k} has a stat that is ${v}`);
    assert.equal(p.power, Math.round(p.power)); assert.ok(SKILLS[k as keyof typeof SKILLS] === undefined || p.skills.length, k);
  }
});

test('the score and its price are on the page of every fighter, and on no other', () => {
  for (const p of POWERS) { assert.equal(fact(p.id, 'Power score'), p.power.toLocaleString('en-US'), p.id); assert.equal(fact(p.id, 'Power score / cost'), p.worth === null ? undefined : worthText(p.worth), p.id); }
  const units = new Set(Object.keys(UNIT_SPEC).map(k => (k === 'ladder' ? 'ladderman' : k)));
  for (const e of ENTRIES) if (!units.has(e.id)) assert.equal(fact(e.id, 'Power score'), undefined, e.id);
  const best = [...POWERS].sort((a, b) => b.power - a.power)[0]; assert.deepEqual(rank(best, 'power'), [1, POWERS.length]);
});

test('whoever can be fought has been in the test duels', () => {
  const none = POWERS.filter(p => p.duels === null).map(p => p.kind);
  assert.deepEqual(none.sort(), ['giantEagle', 'reliefCavalry', 'villager'], 'run tests/power-duels.lab.ts for whoever is new');
  for (const p of POWERS) if (p.duels !== null) assert.ok(p.duels >= 0 && p.duels <= 1, p.id);
});

test('the shots go down with the distance and cover the whole chart', () => {
  for (const [k, l] of Object.entries(MEASURED.aim)) {
    assert.deepEqual(l.map(a => a[0]), [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24], k);
    for (let i = 1; i < l.length; i++) assert.ok(l[i][1] <= l[i - 1][1] + .03, `${k} at ${l[i][0]} m`);
  }
});

test('blows written by hand still match the fight', () => {
  const B = BLOWS, says: [string, string][] = [
    ['melee.ts', `g ? (big ? ${B.longSword.every} : ${B.sword.every}) : ${B.fists.every}`], ['melee.ts', `(g ? ${B.sword.hits} : ${B.fists.hits})`], ['melee.ts', `big ? ${B.longSword.harm} : 1, u.id`],
    ['melee.ts', `'warg' ? ${B.bite.every} : u.type === 'orc' ? ${B.orc.every} : long ? ${B.blackKnight.every} : ${B.raider.every}`], ['melee.ts', `: ${B.parried}) + weary`], ['melee.ts', `vsBlade : ${B.raider.hits})`], ['melee.ts', `long ? ${B.blackKnight.harm} : 1`],
    ['pikes.ts', `THRUST = ${B.pike.every}`], ['pikes.ts', `(n ? ${B.pike.hits} :`],
    ['saddle.ts', `us.foe(u, ${B.saddle.reach},`], ['saddle.ts', `us.swing(u, ${B.saddle.every}, ANIM.strike`], ['saddle.ts', `< ${B.saddle.hits} * us.combat(u).hit) us.hurt(f, 1`], ['saddle.ts', `SPEAR.sure : ${B.thrust} *`], ['saddle.ts', `us.swing(u, 224 / S.T.fireRate, ANIM.shoot`],
    ['fantasy.ts', `reach = ${B.troll.reach}`], ['fantasy.ts', `Math.round(${B.troll.every} *`],
    ['golem.ts', `REACH = ${B.golem.reach}`], ['golem.ts', `BOTH: Swing = { reach: REACH, force: 17, harm: ${B.golem.harm},`], ['golem.ts', 'quakeAt = t + 14 * HZ'],
    ['dornak.ts', 'tossAt = t + 5 * HZ'], ['dornak.ts', 'stompAt = t + 9 * HZ'], ['dornak.ts', `f > ${B.dornak.reach} ||`], ['dornak.ts', `UNDER = ${B.dornak.under}`],
    ['air.ts', `m.ready = t + ${B.talons.every}`], ['air.ts', `shove ? ${B.wyvern.wing} : ${B.wyvern.bite}`], ['air.ts', `(shove ? 2.9 : ${B.wyvern.reach})`], ['air.ts', `% ${B.bat.every}, swoop`], ['air.ts', `< ${B.bat.hits}) us.hurt(f, 1`],
    ['defenders.ts', `'longbow' ? ${B.bow.longbow} : ${B.bow.archer}) * HZ`], ['units.ts', `?? 0) >= ${String(B.plate).replace('0.', '.')}) return`],
  ];
  const code: Record<string, string> = {}, squeeze = (t: string) => t.replace(/\b0\./g, '.');
  for (const [f, t] of says) assert.ok(squeeze(code[f] ??= readFileSync(new URL(`../src/sim/${f}`, import.meta.url), 'utf8')).includes(squeeze(t)), `${f} no longer says "${t}": put the new number in BLOWS in src/game/guide/power.ts`);
});

test('the page of charts is found by what it is about', () => {
  assert.ok(ANSWERS && !ENTRIES.some(e => e.id === POWER.id));
  for (const q of ['power', 'power score', 'cost', 'strength', 'charts']) assert.ok(search(q).some(h => h.page.id === POWER.id), q);
});

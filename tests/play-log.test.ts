// What is kept of every battle a person fights: enough to fight it again, and to see how the siege went.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { playKey, playOf } from '../src/game/playLog.ts';
import { newRecording } from '../src/game/recording.ts';
import { pack, unpack } from '../src/game/storage.ts';
import { applyResult, newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { Simulation } from '../src/sim/sim.ts';
import type { Command } from '../src/sim/tune.ts';
import { again, read, report } from '../tools/play-log.ts';
import { RAPIER } from './lab.ts';
import { plan, shop } from './purse.lab.ts';

/** A battle as the game records it, with orders given while it runs. */
function fight(orders: Record<number, Command>, until = Infinity) {
  const s = shop(newSurvival('normal', 404, 'classic', false, 'gorge'), plan('gorge', 'shut')), sc = survivalScenario(s), r = newRecording(1, structuredClone(s.blueprint), sc), sim = new Simulation(RAPIER, r.blueprint, sc);
  while (!sim.ended && sim.tick < until) { sim.step(); const c = orders[sim.tick]; if (c) sim.command(c); const d = sim.drain(); for (const b of d.bodies) r.bodies[b.slot] = b; r.frames.push(...d.frames); r.events.push(...d.events); r.commands.push(...d.commands); r.wounds!.push(...d.wounds); }
  r.result = sim.result; r.ended = sim.ended; const survey = sim.survey(); (sim as { free?: () => void }).free?.(); return { s, r, survey };
}
const told = { now: new Date('2027-01-01T10:00:00.123Z'), build: 'abc1234', mode: 'survival', yard: 61.4, battle: 130 };

test('a battle from the play log is fought again to the same end, with the orders that were given', { timeout: 120000 }, async () => {
  const { s, r, survey } = fight({ 400: { type: 'sally', on: true }, 1500: { type: 'sally', on: false } }), after = applyResult(s, { ...r.result!, events: r.events, survey });
  const p = playOf(r, { ...told, before: s, after }), back = unpack(await pack(p).arrayBuffer()) as typeof p;
  assert.deepEqual([p.map, p.level, p.army, p.seed, p.wave, p.end, p.build], ['gorge', 'normal', 'classic', 404, 1, r.result!.won ? 'held' : 'lost', 'abc1234']);
  assert.equal(p.credits!.before, Math.round(s.credits)); assert.equal(p.credits!.earned, after.history[0].earned); assert.equal(p.credits!.after, Math.round(after.credits)); assert.equal(p.people.after, survey.units.length);
  assert.deepEqual(p.orders, { sally: 2 }); assert.ok(p.tally!.raid[1] >= 8 && p.harm); assert.deepEqual(p.spent, { yard: 61, battle: 130 });
  assert.deepEqual(back.start, JSON.parse(JSON.stringify(s)));
  const now = (await again(back))!; assert.deepEqual([now.end, now.reason, now.seconds, now.left], [p.end, p.reason, p.seconds, survey.units.length]);

  const dir = mkdtempSync(join(tmpdir(), 'bell-plays-')); try { // one save each, and the same ones in an exported file
    writeFileSync(join(dir, playKey(told.now).replaceAll(':', ' ') + '.bell'), Buffer.from(await pack(p).arrayBuffer())); writeFileSync(join(dir, 'survival.bell'), '{}'); writeFileSync(join(dir, 'out.jsonl'), JSON.stringify(p) + '\nhalf a li');
    assert.equal(read([dir]).length, 1); assert.equal(read([dir, join(dir, 'out.jsonl')]).length, 1); const said = report(read([dir])); assert.match(said, /gorge normal classic/); assert.match(said, /By ground/);
  } finally { rmSync(dir, { recursive: true }); }
});
test('a battle the player walks out of is kept as that, and every key fits a file name', { timeout: 60000 }, () => {
  const { s, r } = fight({}, 300), p = playOf(r, { ...told, before: s, left: 'The player left' }); assert.equal(p.end, 'left'); assert.equal(p.credits!.earned, 0); assert.ok(p.seconds > 3 && p.seconds < 6);
  const begun = playOf(newRecording(2, r.blueprint, r.scenario), { ...told, before: s, left: 'The game was closed' }); assert.deepEqual([begun.end, begun.reason, begun.seconds, begun.tally], ['left', 'The game was closed', 0, undefined]); assert.deepEqual(begun.start, s);
  assert.match(playKey(told.now), /^[\w:-]{1,80}$/); assert.ok(playKey(told.now) < playKey(new Date('2027-01-01T10:00:01Z')));
  const size = JSON.stringify(p).length; assert.ok(size < 150_000, `${size} characters`);
});

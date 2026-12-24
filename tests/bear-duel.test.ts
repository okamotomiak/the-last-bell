// The castle's bear and the horde's: they rise, trade blows, one is thrown and pinned. Who wins hangs on what life they have left.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as T from 'three'; import R from '@dimforge/rapier3d-compat';
import { bench, blank, stock } from '../src/game/designer.ts'; import { applyTest, DesignTest } from '../src/game/designerTest.ts'; import { indexOf, newRecording } from '../src/game/recording.ts';
import { DUEL } from '../src/sim/bearDuel.ts'; import { SETTLE } from '../src/sim/tune.ts'; import { stage } from './beasts.ts';
await R.init();
type Way = { bear?: number; zombear?: number; /** after so many ticks of it something else kills one */ kill?: ['bear' | 'zombear', number] };
function duel({ bear = 9, zombear = 6, kill }: Way = {}) {
  const bp = blank(), part = stock(bp, 'bear'); part.y = .75; bp.pieces.push(part); const d = new DesignTest(R, bp), r = newRecording(1, bp, bench), go = (n: number) => applyTest(r, d.advance(n)); go(SETTLE);
  const us = d.sim.units, a = us.find(part.id)!, b = us.recruit('zombear', 0, 6); a.hp = bear; b.hp = zombear; const met = () => indexOf(r).duels.find(e => e.bear === 'duel');
  for (let i = 0; i < 400 && !met(); i++) go(1); const from = met(); assert.ok(from, 'they never rose against each other');
  if (kill) { go(from.tick + kill[1] - d.sim.tick); const p = kill[0] === 'bear' ? a : b; us.hurt(p, 98, 'ground', 'Test'); }
  const end = from.tick + 1000; while (d.sim.tick < end) go(100); const out = { r, a: { hp: a.hp, slot: a.b.slot, state: a.state }, b: { hp: b.hp, slot: b.b.slot, state: b.state }, from: from.tick, log: indexOf(r).duels.map(e => e.bear + ':' + (e.from === a.b.slot ? 'bear' : 'zombear')) }; d.free(); return out;
}
/** The most any joint of either changes its pace in a tick, until both are done. A knee may swing round while its owner is thrown, so it counts for less. */
async function smooth(x: ReturnType<typeof duel>, what: string) {
  for (const k of ['bear', 'zombear'] as const) {
    const s = await stage(k, x.r), at = new T.Vector3(), was = s.mesh.skeleton.bones.map(() => new T.Vector3()), rate = was.map(() => new T.Vector3()), v = new T.Vector3(); let worst = 0, when = 0, bone = '';
    for (let t = x.from - 20; t < x.from + 790; t++) { s.draw(t); s.mesh.skeleton.bones.forEach((b, i) => { s.joint(i, at); v.subVectors(at, was[i]); if (t > x.from - 18) { const j = v.distanceTo(rate[i]) * (b.name.startsWith('shin') ? .45 : 1); if (j > worst) { worst = j; when = t - x.from; bone = b.name || String(i); } } rate[i].copy(v); was[i].copy(at); assert.ok(Number.isFinite(at.x + at.y + at.z)); }); }
    console.log(`# ${what}, ${k}: ${(worst * 100).toFixed(1)} cm at ${when} (${bone})`); assert.ok(worst < .2, `${what}: ${k} jumps ${(worst * 100).toFixed(1)} cm at ${when}, joint ${bone}`);
    const cold = await stage(k, x.r), t = x.from + 420; s.draw(t); cold.draw(t); assert.ok(s.mesh.position.distanceTo(cold.mesh.position) < 1e-9, 'the same from cold');
  }
}
test('fresh, the bear throws the zombie bear and bites until it is dead', async () => {
  const x = duel(); assert.deepEqual(x.log, ['duel:bear', 'throw:bear', 'part:bear']); assert.ok(x.a.hp > 0 && x.b.hp <= 0, `${x.a.hp} ${x.b.hp}`); await smooth(x, 'fresh');
});
test('a worn bear is thrown by the zombie bear', async () => {
  const x = duel({ bear: 4 }); assert.deepEqual(x.log.slice(0, 3), ['duel:bear', 'throw:zombear', 'part:zombear']); assert.ok(x.b.hp > 0 && x.a.hp <= 0); await smooth(x, 'worn');
});
test('when one of them is killed by somebody else the other lets go, also on its back', async () => {
  const early = duel({ kill: ['zombear', 150] }); assert.deepEqual(early.log, ['duel:bear', 'part:bear']); assert.ok(early.a.hp > 0 && early.a.state !== 'fight'); await smooth(early, 'cut short');
  const late = duel({ kill: ['bear', DUEL.clinch + 170] }); assert.equal(late.log[1], 'throw:bear'); assert.ok(late.b.hp > 0 && late.b.state !== 'fight', late.b.state); await smooth(late, 'freed');
});

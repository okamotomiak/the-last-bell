// Whoever a relief knight rides down: seen to be thrown off his feet, not carried along standing.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts'; import { fateAt } from '../src/game/view/gore.ts'; import { grounded } from '../src/game/view/deaths.ts'; import { STRIKES, riddenOf } from '../src/game/view/ridden.ts';
import { Simulation } from '../src/sim/sim.ts'; import { studio } from './gore.lab.ts'; import { RAPIER } from './lab.ts';
/** As the game keeps them: every body under its slot. */
const slotted = (r: Recording) => { const all = r.bodies; r.bodies = []; for (const b of all) r.bodies[b.slot] = b; return r; };
const { bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8'));
function charge(type: string, seed: number, ticks: number): Recording {
  const b = { ...bp, seed, units: [{ id: 'reliefCavalry-1', kind: 'reliefCavalry', x: 0, y: 0, z: -4, yaw: 0 }] }, sc = { ...scenario, seed, groups: [{ t: 0, count: 1, type }, { t: 9, count: 1, type }] }, sim = new Simulation(RAPIER, b, sc, {});
  for (let i = 0; i < ticks && !sim.ended; i++) sim.step(); const r = slotted(Object.assign(newRecording(1, b, sc), sim.drain())); sim.free(); return r;
}
/** A ballista on open ground and orcs in front of it. */
function shoot(seed: number, ticks: number): Recording {
  const b = { ...bp, seed, pieces: [-2.4, 2.4].map((x, i) => ({ id: `ballista-${i + 1}`, kind: 'ballista', x, y: .45, z: -4.2, yaw: 0 })), units: [-2.4, 2.4].map((x, i) => ({ id: `guard-${i + 1}`, kind: 'guard', x, y: 0, z: -5.6, yaw: 0 })) }, sc = { ...scenario, seed, units: [...scenario.units, 'ballista'], groups: [{ t: 0, count: 6, type: 'orcbow' }] }, sim = new Simulation(RAPIER, b, sc, {});
  for (let i = 0; i < ticks && !sim.ended; i++) sim.step(); const r = slotted(Object.assign(newRecording(1, b, sc), sim.drain())); sim.free(); return r;
}
for (const [name, film] of [...([['footman', 900], ['zombie', 931], ['axeman', 993], ['shield', 1055]] as const).map(([type, seed]) => [`a ${type} ridden down`, () => charge(type, seed, 960)] as const), ['an orc with a bolt from a ballista through it', () => shoot(77, 900)] as const]) test(`${name} goes back off its feet, comes down on the ground and stays there`, async () => {
  const r = film(), ix = indexOf(r), rode = r.bodies.filter(b => b && riddenOf(r, b)); assert.ok(rode.length, 'somebody is sent flying');
  const st = await studio(r), at = (id: string, tick: number) => { const seen = st.at(tick), of = (n: number) => seen.get(`${id} #${n}`)!, mid = (a: Matrix4, b: Matrix4) => new Vector3().setFromMatrixPosition(a).add(new Vector3().setFromMatrixPosition(b)).multiplyScalar(.5); return { hips: mid(of(4), of(8)), neck: mid(of(2), of(6)), head: new Vector3(0, .1, 0).applyMatrix4(seen.get(`${id} #1`)!) }; };
  for (const b of rode) {
    const k = riddenOf(r, b)!, floor = k.floor; assert.equal(grounded(r, b.id), k.down + STRIKES, 'he is heard as he is seen to land'); if (/lance/.test(r.events.find(e => e.type === 'down' && e.id === b.id)!.inferred ?? '')) assert.equal(fateAt(r, b.id, k.down + 5)?.off, undefined, 'a point takes nothing off');
    let was: Vector3 | undefined; const end = Math.min(k.down + 130, r.frames.at(-1)!.tick);
    for (let t = k.down - 6; t <= end; t += .5) { const { hips, neck, head } = at(b.id, t), n = t - k.down;
      if (was) assert.ok(hips.distanceTo(was) < .32, `${b.id} jumps ${hips.distanceTo(was).toFixed(2)} at ${n}`); was = hips;
      assert.ok(Math.min(head.y, neck.y, hips.y) > floor + .03, `${b.id} is in the ground at ${n}`);
      if (n >= 26 && n <= STRIKES || n > 70) assert.ok(Math.abs(neck.y - hips.y) < .4, `${b.id} still sits up at ${n}`); if (n > 70) assert.ok(hips.y < floor + .35, `${b.id} hangs at ${n}`); }
    const now = at(b.id, k.down + 40); at(b.id, k.down + 90); const again = at(b.id, k.down + 40); assert.ok(now.head.distanceTo(again.head) < .02, 'a rewind shows the same');
    assert.ok(ix.slot.has(b.id));
  }
  st.painter.dispose();
});

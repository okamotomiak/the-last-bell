// The warg on its own clips, through the same drawWarg as in the game: where its teeth, its paws and its bones are.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { ANIM } from '../src/sim/tune.ts';
import type { ActorBatch } from '../src/game/view/actors.ts';
import { drawWarg, maw, type Bite } from '../src/game/view/warg.ts';
import { WargRig, voice, wargStride } from '../src/game/view/wargRig.ts';

const file = readFileSync(new URL('../public/actors/warg.glb', import.meta.url)), data = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))).nodes[0].extras;
const rig = new WargRig(data), id = (n: string) => data.joints.indexOf(n) as number, joints: Matrix4[] = [], actor = { beast: rig, set: (i: number, m: Matrix4) => { joints[i] = m.clone(); } } as unknown as ActorBatch;
const at = (n: string) => new Vector3().setFromMatrixPosition(joints[id(n)]), rest = (n: string) => new Vector3().fromArray(data.rest, id(n) * 3), PAWS = ['paw_R', 'paw_L', 'hindpaw_R', 'hindpaw_L'];
const draw = (o: { code?: number; p?: number; speed?: number; time?: number; seed?: number; flop?: number; tick?: number; bite?: Bite; spill?: number; phase?: number; waits?: boolean; feet?: Matrix4 } = {}) =>
  drawWarg({} as never, o.feet ?? new Matrix4(), o.code ?? ANIM.move, o.p ?? 0, 0, o.speed ?? 0, o.time ?? 0, o.seed ?? 0, o.flop ?? 0, [], o.tick ?? 0, actor, o.bite, 0, o.spill, o.phase, o.waits);
const bite = (x: number, y: number, z: number, more: Partial<Bite> = {}): Bite => ({ at: new Vector3(x, y, z), reach: 1, shake: 0, carry: 0, haul: 0, yank: 0, back: 0, thick: false, ...more });
/** Every bone of a leg is as long as the sculpt has it, whatever it does. */
const whole = (why: string) => { for (const l of [['shoulder_R', 'elbow_R', 'wrist_R', 'paw_R'], ['shoulder_L', 'elbow_L', 'wrist_L', 'paw_L'], ['hip_R', 'stifle_R', 'hock_R', 'hindpaw_R'], ['hip_L', 'stifle_L', 'hock_L', 'hindpaw_L']]) for (let i = 0; i < 3; i++) { const now = at(l[i]).distanceTo(at(l[i + 1])), was = rest(l[i]).distanceTo(rest(l[i + 1])); assert.ok(Math.abs(now - was) < .012, `${l[i + 1]} is ${(now - was).toFixed(3)} m off its joint, ${why}`); } };

test('its teeth close on what it bites, from a shin on the ground to a throat', () => {
  let worst = 0; for (const thick of [false, true]) for (const y of thick ? [.7, 1, 1.4] : [.3, .4, .6, .94]) for (const z of [.72, .82, .95, 1.04]) for (const x of [-.2, 0, .2]) for (const haul of [0, 1]) for (const shake of [-1, 0, 1]) {
    const b = bite(x, y, z, { thick, haul, shake }); draw({ bite: b, tick: 5 }); const off = new Vector3().setFromMatrixPosition(maw).distanceTo(b.at); worst = Math.max(worst, off); assert.ok(off < .08, `${off.toFixed(2)} m from ${x}, ${y}, ${z}, hauling ${haul}, shaking ${shake}`); whole(`biting at ${y}`);
  }
});
test('walking, trotting and galloping, a paw on the ground stays where it was set down', () => {
  for (const v of [.6, 1.4, 2.4, 3.5, 4.4]) {
    const dt = 1 / 60, last = PAWS.map(() => new Vector3()), low = PAWS.map(() => 9), rows: Vector3[][] = []; const steps = Math.ceil(wargStride(v) / v * 60 * 2); for (let i = 0; i <= steps; i++) { const z = v * i * dt; draw({ speed: v, phase: z / wargStride(v), feet: new Matrix4().makeTranslation(0, 0, z), tick: 1 + i }); rows.push(PAWS.map(at)); whole(`at ${v} m/s`); }
    for (const r of rows) r.forEach((p, k) => { low[k] = Math.min(low[k], p.y); }); let slid = 0, n = 0, down = 0; rows.forEach((r, i) => r.forEach((p, k) => { if (i && p.y < low[k] + .02 && last[k].y < low[k] + .02) { slid += Math.hypot(p.x - last[k].x, p.z - last[k].z) * 60; n++; } if (p.y < low[k] + .02) down++; last[k].copy(p); }));
    assert.ok(slid / n < .3 * v, `at ${v} m/s its paws slide ${(slid / n).toFixed(2)} m/s`);
  }
});
test('it falls on its side and lies flat on the ground', () => {
  for (const seed of [.2, .8]) { draw({ code: ANIM.down, p: 1.2, seed, tick: 5 }); const y = data.joints.map((n: string) => at(n).y) as number[]; assert.ok(Math.min(...y) > -.12, `${data.joints[y.indexOf(Math.min(...y))]} is ${Math.min(...y).toFixed(2)} m under the ground`); assert.ok(Math.max(...y) < .75, `${data.joints[y.indexOf(Math.max(...y))]} sticks up ${Math.max(...y).toFixed(2)} m`); whole('dead'); }
});
test('nothing jumps as it goes from a stand to a gallop, leaps, snaps and lands', () => {
  let was: Vector3[] = [], phase = 0, z = 0, worst = 0, where = ''; const see = (what: string) => { const now = data.joints.map((n: string) => at(n).sub(new Vector3(0, 0, z))) as Vector3[]; if (was.length) now.forEach((p, i) => { const d = p.distanceTo(was[i]); if (d > worst) { worst = d; where = `${data.joints[i]} ${what}`; } }); was = now; };
  for (let i = 0; i < 120; i++) { const v = 4.4 * Math.min(1, i / 70); z += v / 60; phase += v / 60 / wargStride(v); draw({ speed: v, phase, feet: new Matrix4().makeTranslation(0, 0, z), tick: 1 + i }); see(`at ${v.toFixed(1)} m/s`); } assert.ok(worst < .3, `${where} moves ${worst.toFixed(2)} m in a tick`); worst = 0; was = [];
  for (let i = 0; i <= 49; i++) { draw({ code: ANIM.leap, p: i / 49, speed: 4, phase, feet: new Matrix4().makeTranslation(0, 0, z), tick: 200 + i }); see(`through a leap ${i}`); } assert.ok(worst < .16, `${where} moves ${worst.toFixed(2)} m in a tick`); worst = 0; was = [];
  for (let i = 0; i <= 49; i++) { draw({ code: ANIM.strike, p: i / 49, feet: new Matrix4().makeTranslation(0, 0, z), tick: 300 + i }); see(`through a bite ${i}`); } assert.ok(worst < .16, `${where} moves ${worst.toFixed(2)} m in a tick`);
});
test('shut out, a pack howls and barks by turns, never all at once', () => {
  let howls = 0, all = 0; for (let t = 0; t < 120; t++) { const l = [.1, .35, .6, .85].map(s => voice(t, s)); howls += l.filter(v => v?.[0] === 'Howl').length; all = Math.max(all, l.filter(Boolean).length); } assert.ok(howls > 20 && howls < 200, `${howls}`); assert.ok(all < 4, `${all} at once`);
  const head = (waits: boolean) => { let y = 0; for (let t = 0; t < 40; t += .5) { draw({ waits, tick: 1 + t * 60, seed: .35 }); y = Math.max(y, at('muzzle').y); } return y; }; assert.ok(head(true) > head(false) + .15, 'its nose goes up only while it waits');
});

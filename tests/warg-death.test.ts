// How a warg dies: thrown over, down on its elbows, or ploughing in. Whatever it does, it goes over smoothly, stays out of the ground and lies still in the end.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { ANIM } from '../src/sim/tune.ts';
import type { ActorBatch } from '../src/game/view/actors.ts';
import { drawWarg, openAt } from '../src/game/view/warg.ts';
import { BUCKLES, KNOCKED, LANDS, PLOUGHS, type Dying } from '../src/game/view/wargDeath.ts';
import { WargRig } from '../src/game/view/wargRig.ts';
import { data, id } from './warg.lab.ts';

const rig = new WargRig(data), joints: Matrix4[] = [], actor = { beast: rig, set: (i: number, m: Matrix4) => { joints[i] = m.clone(); } } as unknown as ActorBatch;
const at = (n: string) => new Vector3().setFromMatrixPosition(joints[id(n)]), all = () => (data.joints as string[]).filter(n => n !== 'root').map(at);
const live = (k: { speed: number; bit: number }) => drawWarg({} as never, new Matrix4(), k.bit < 0 ? ANIM.move : ANIM.strike, Math.max(0, k.bit), 0, k.speed, 0, .4, 0, [], 100, actor);
/** The battle moves its body half a metre aside as it tips over. */
const dead = (k: Omit<Dying, 'aside'>) => drawWarg({} as never, new Matrix4(), ANIM.down, k.n / 60, 0, 0, 0, .4, 0, [], 100, actor, undefined, 0, 0, 0, false, { ...k, aside: -k.way * .5 * Math.min(1, k.n / 45) ** 2 });
const EVERY = [[KNOCKED, 0, -1], [KNOCKED, .2, .5], [BUCKLES, 0, -1], [BUCKLES, 0, .95], [PLOUGHS, 3.3, -1], [PLOUGHS, 1.5, -1]] as const, SIDES = [1, -1] as const, SEEDS = [.03, .4, .97];

test('a dying warg goes down without a jump, from its run or its bite to the last kick', () => {
  for (const [rows, speed, bit] of EVERY) for (const way of SIDES) for (const seed of SEEDS) {
    const k = { rows: [...rows], lands: LANDS.get(rows)!, seed, way, speed, bit }; live(k); let was = all(), worst = 0, where = '';
    for (let n = 0; n < 240; n++) { dead({ ...k, n }); const now = all(); now.forEach((p, i) => { const d = p.distanceTo(was[i]); if (d > worst) { worst = d; where = `joint ${i} at tick ${n}`; } }); was = now; }
    assert.ok(worst < .4, `${where} moves ${worst.toFixed(2)} m, speed ${speed}, bite ${bit}, seed ${seed}`);
  }
});
test('it lies on its side on the ground, not in it and not over it, and then keeps still', () => {
  for (const [rows, speed, bit] of EVERY) for (const way of SIDES) for (const seed of SEEDS) {
    const k = { rows: [...rows], lands: LANDS.get(rows)!, seed, way, speed, bit };
    for (let n = k.lands; n < 260; n += 3) { dead({ ...k, n }); const y = all().map(p => p.y); assert.ok(Math.min(...y) > -.1, `${Math.min(...y).toFixed(2)} m in the ground at ${n}`); assert.ok(Math.min(...y) < .16, `it hangs ${Math.min(...y).toFixed(2)} m up at ${n}`); }
    dead({ ...k, n: 320 }); const a = all(), chest = at('chest').y, right = at('scapula_R').y - at('scapula_L').y; assert.ok(chest > .1 && chest < .36, `its chest lies ${chest.toFixed(2)} m up`); assert.ok(Math.abs(right) > .12, 'it lies on its side'); assert.equal(Math.sign(right), -way, 'and on the side it was thrown on');
    dead({ ...k, n: 900 }); all().forEach((p, i) => assert.ok(p.distanceTo(a[i]) < .01, `joint ${i} still moves long after`));
  }
});
test('the wound is where that part of it is drawn', () => {
  dead({ rows: KNOCKED, lands: LANDS.get(KNOCKED)!, seed: .4, way: 1, speed: 0, bit: -1, n: 80 }); assert.ok(openAt(rig, 'armR', new Vector3()).distanceTo(at('shoulder_R')) < 1e-6); assert.ok(openAt(rig, 'legL', new Vector3()).distanceTo(at('hip_L')) < 1e-6);
});

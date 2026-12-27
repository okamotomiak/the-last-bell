// The demolitionist's one axe in a fight on foot, as it is drawn: it lands on whoever he strikes, or on what stops it, his free fist stays before him, no joint jumps, a jump in the replay shows the same,
// and a new barrel is only in his arms once they have let go of the fight.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as T from 'three';
import { fight, middle, staged, type Landed } from './dwarf-blows.lab.ts'; import { D, yard } from './people.lab.ts'; import { battle, model } from './wings.lab.ts';
import type { Blueprint } from '../src/sim/model.ts'; import { frameAt, indexOf, pose, POSE, type Recording } from '../src/game/recording.ts'; import { Mounts } from '../src/game/view/mounts.ts'; import { Duels } from '../src/game/view/duels.ts';

const WHO = 'demolitionist', near = (l: Landed[], of: (b: Landed) => number) => l.filter(b => of(b) <= .07).length / l.length;
/** Two of them against axemen. lasts: they stand it for that long. arms: the tick at which they are given a barrel again. */
function yardFight(seed: number, arms = Infinity): Recording {
  const bp = { ...D('timber', []), seed, units: [-1.2, 1.2].map((x, i) => ({ id: `${WHO}-${i + 1}`, kind: WHO, x, y: 0, z: -2, yaw: 0 })) } as unknown as Blueprint;
  return battle(bp, { ...yard([], { duration: 60, units: ['guard'], groups: [{ type: 'axeman', count: 6, t: 0 }] as never }), seed } as never, 800, { seed } as never, sim => { for (const u of sim.units.home) if (u.type === WHO) { if (sim.tick < 9) u.hp = u.maxHp = 30; u.mem.spent = +(sim.tick < arms); } });
}
/** The real drawing of one of them: his joints in the world, and which of his things are to be seen. */
async function drawn(r: Recording, slot: number) {
  const group = new T.Group(), m = new Mounts(group), duels = new Duels(), a = new Float32Array(POSE), body = await model(WHO as never), names = body.userData.joints as string[], blood = { select() { }, stamp: new T.Vector4() }; m.install(WHO, body);
  return (tick: number) => {
    m.begin(); const fi = frameAt(r, tick); duels.prepare(r, indexOf(r), tick, fi); assert.ok(pose(r, slot, tick, fi, a)); m.draw(r.bodies[slot], a, tick, .32, 0, 0, false, r, blood as never, true, duels.get(slot));
    const him = group.children.find(o => o instanceof T.SkinnedMesh && o.visible) as T.SkinnedMesh; him.updateMatrix(); const at = (j: string) => new T.Vector3().setFromMatrixPosition(him.skeleton.bones[names.indexOf(j)].matrixWorld), own = Object.fromEntries(names.map(j => [j, at(j)])), seen = (j: string) => new T.Vector3().setFromMatrixColumn(him.skeleton.bones[names.indexOf(j)].matrixWorld, 0).length() > .5;
    return { own, joints: names.filter(seen).map(j => [j, own[j].clone().applyMatrix4(him.matrix)] as const), barrel: seen('barrel'), axe: seen('axeR') };
  };
}
test('his axe lands on the body, on the shield or on the blade in the staged fights', async () => {
  for (const foe of ['footman', 'axeman', 'orc', 'knight', 'zombie']) { const { blows } = await staged(`${WHO}-open-${foe}`), l = blows.filter(b => b.result === 'hit'); assert.equal(l.length, 4, foe); for (const b of l) assert.ok(b.gap < .07, `${foe} at ${b.tick}: ${b.gap} m off`); }
  for (const foe of ['footman', 'axeman', 'orc']) { const { blows } = await staged(`${WHO}-duel-${foe}`), l = blows.filter(b => b.result === 'block' || b.result === 'parry'); assert.equal(l.length, 4, foe); for (const b of l) assert.ok(b.stop! < .08, `${foe} at ${b.tick}: ${b.stop} m from what stops it`); }
  // With a second one beside him, the axe goes to the one it is meant for and not between the two.
  for (const b of (await staged(`${WHO}-open-orc-two`)).blows) assert.ok(b.gap < .07, `beside another one at ${b.tick}: ${b.gap} m off`);
});
test('and in real fights, with several of them round him', async () => {
  const all: Landed[] = []; for (const [foe, seed] of [['axeman', 4], ['captain', 1], ['orc', 2], ['footman', 1]] as const) all.push(...(await fight(foe, WHO, seed)).blows.filter(b => b.dwarf === 'gives'));
  const hits = all.filter(b => b.result === 'hit'), held = all.filter(b => b.stop !== undefined); assert.ok(hits.length > 15 && held.length > 15, `${hits.length} hits, ${held.length} stopped`);
  assert.ok(middle(hits.map(b => b.gap)) < .03, `half of the hits come nearer than ${middle(hits.map(b => b.gap))} m`); assert.ok(near(hits, b => b.gap) > .8, `only ${near(hits, b => b.gap)} of the hits come near`); assert.ok(Math.max(...hits.map(b => b.gap)) < .22);
  assert.ok(middle(held.map(b => b.stop!)) < .08, `half of the stopped ones come nearer than ${middle(held.map(b => b.stop!))} m`);
});
test('his free fist stays before him, no joint jumps, and a jump in the replay shows the same', async () => {
  const r = yardFight(2), b = r.bodies.find(x => x?.type === WHO)!, at = await drawn(r, b.slot), end = Math.min(indexOf(r).down.get(b.id) ?? Infinity, r.frames.at(-1)!.tick), p = new Float32Array(POSE), worst = { limb: 0, body: 0 }, where = { limb: '', body: '' }; let was = new Map(at(b.born + 2).joints), blows = 0;
  for (let t = b.born + 3; t < end; t++) {
    const now = at(t); for (const [j, v] of now.joints) { const d = v.distanceTo(was.get(j) ?? v), k = /^(pelvis|spine|chest|neck|head)$/.test(j) ? 'body' : 'limb'; if (d > worst[k]) { worst[k] = d; where[k] = `${j} at ${t}`; } } was = new Map(now.joints);
    pose(r, b.slot, t, frameAt(r, t), p); if (p[8] > 1.4 && p[8] < 1.7) { blows++; const { handL, upperL } = now.own; assert.ok(handL.z > upperL.z + .08 && handL.y > .5, `tick ${t}: his fist is ${handL.z - upperL.z} m before his shoulder, ${handL.y} m up`); }
  }
  assert.ok(blows > 60); assert.ok(worst.limb < .34, `${where.limb}: ${worst.limb} m in a tick`); assert.ok(worst.body < .13, `${where.body}: ${worst.body} m in a tick`);
  for (const e of indexOf(r).exchanges.filter(e => e.from === b.slot && e.result !== 'windup').slice(0, 6)) { const x = at(e.tick).joints, y = (await drawn(r, b.slot))(e.tick).joints; x.forEach(([j, v], i) => assert.ok(v.distanceTo(y[i][1]) < 1e-6, `${j} at ${e.tick}`)); }
});
test('given a barrel in the middle of a fight he takes it into open arms, and does not fight on with it', async () => {
  for (const [seed, arms] of [[2, 500], [1, 430], [3, 560]]) { const r = yardFight(seed, arms);
    for (const b of r.bodies.filter(x => x?.type === WHO)) { const at = await drawn(r, b.slot); let was = new Map(at(arms - 3).joints), first = 0; for (let t = arms - 2; t < arms + 40; t++) {
      const now = at(t), { handL, handR, chest } = now.own; assert.ok(!(now.barrel && now.axe), `tick ${t}: axe and barrel in the same hand`); if (now.barrel) { first ||= t; const apart = handL.distanceTo(handR); assert.ok(apart > .44 && apart < .56, `${arms}+${t - arms}: his fists are ${apart} m apart on it`); assert.ok(handL.z > chest.z + .1 && handR.z > chest.z + .1 && Math.abs(handL.y - handR.y) < .15); }
      for (const [j, v] of now.joints) if (!/^(axe|barrel)/.test(j)) { const d = v.distanceTo(was.get(j) ?? v); assert.ok(d < .2, `${b.id} ${j} at ${arms}+${t - arms}: ${d} m in a tick`); } was = new Map(now.joints); }
      if (first) assert.ok(first - arms < 40); } }
});

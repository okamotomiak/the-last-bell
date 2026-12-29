// How a horse goes down that is killed where it stands: on to its knees and haunches, over on its side, and never on its head. One that is killed at a run has a clip for it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HorseRig, type Clipped } from '../src/game/view/clipRig.ts';
import { sinking } from '../src/game/view/horseDeath.ts';
import { still } from '../src/game/view/mountRig.ts';

const bones = (k: string) => { const f = readFileSync(`public/actors/${k}.glb`); return JSON.parse(f.toString('utf8', 20, 20 + f.readUInt32LE(12))).meshes[0].extras as Clipped; }, SEEDS = [.03, .17, .3, .44, .58, .71, .86, .99];
for (const k of ['warhorse', 'bayHorse']) {
  const b = bones(k), rig = new HorseRig(b), at = (n: number, seed: number, ran = 0) => { rig.pose({ ...still(k), dead: n / 60, ran }, 0, 0, 3 + n / 60, seed); return rig.at.map(p => p.clone()); }, id = (j: string) => b.joints.indexOf(j), solid = b.joints.map((j, i) => /^(body|hips|chest|neck|head|shoulder|elbow|knee|fetlock|hoof|hip_|stifle|hock|tail)/.test(j) ? i : -1).filter(i => i >= 0);
  test(`${k}: it sinks without a jump, its rump never above its withers by much, and nothing of it goes into the ground`, () => {
    for (const seed of SEEDS) { let was = at(0, seed); const stood = was[id('hips')].y; for (let n = 1; n < 260; n++) {
      const now = at(n, seed); for (const i of solid) { assert.ok(now[i].distanceTo(was[i]) < .4, `${b.joints[i]} jumps ${now[i].distanceTo(was[i]).toFixed(2)} m at ${n}, seed ${seed}`); assert.ok(now[i].y > -.02, `${b.joints[i]} ${now[i].y.toFixed(2)} at ${n}, seed ${seed}`); }
      assert.ok(now[id('hips')].y < stood + .1, `its rump flies up to ${now[id('hips')].y.toFixed(2)} at ${n}, seed ${seed}`); assert.ok(Math.min(...solid.map(i => now[i].y)) < .2, `it hangs in the air at ${n}, seed ${seed}`); was = now; } }
  });
  test(`${k}: it ends on its side, to either hand, and lies still`, () => {
    const sides = new Set<number>(); for (const seed of SEEDS) { const a = at(400, seed), over = a[id('hip_HL')].y - a[id('hip_HR')].y; sides.add(Math.sign(over)); assert.ok(Math.abs(over) > .2, `seed ${seed}: ${over.toFixed(2)}`); assert.equal(Math.sign(over), Math.sign(sinking(400 / 60, seed).roll)); assert.ok(a[id('body')].y < .5 && a[id('head')].y < .4, `${a[id('body')].y} ${a[id('head')].y}`); at(900, seed).forEach((p, i) => assert.ok(p.distanceTo(a[i]) < .01, b.joints[i])); } assert.equal(sides.size, 2);
  });
  test(`${k}: killed at a run it pitches over`, () => { let high = 0; for (let n = 0; n < 60; n++) high = Math.max(high, at(n, .3, 5)[id('hoof_HL')].y); assert.ok(high > .8, `${high}`); });
}

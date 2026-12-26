// The harpy on her own clips (harpyRig.ts): her claws arrive when the battle says, nothing leaps, and a jump in the replay shows what playing up to it shows.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import type { Recording } from '../src/game/recording.ts';
import { drawn, flown, killed, together } from './wings.lab.ts';

const AT = 201;
/** She seizes somebody at AT, and flies on with him. */
const grabs = () => flown('harpy', 400, t => { const u = Math.min(1, Math.max(0, (t - AT + 33) / 33)); return { y: 2.05 - .43 * u, z: t < AT - 33 ? (t - AT + 33) * .09 - 2.2 : -2.2 * (1 - u) ** 1.5 + Math.max(0, t - AT - 40) * .06, code: t < AT - 33 ? 19.8 : t < AT ? 20 + .83 * u : 11.8 }; });
/** She stoops on somebody and tears at him in passing: the blow lands at AT. */
const rakes = () => flown('harpy', 400, t => { const n = t - AT; return { y: n < 0 ? 2.3 - Math.max(0, n + 15) * .036 : 1.76 + Math.min(1.9, n * .022), z: n * (n < 0 ? .085 : .055), code: n < -45 ? 19.8 : n < -15 ? 20.5 : n < 0 ? 1.55 : 19.8 }; });
/** An eagle takes what she carries at AT. */
const robbed = () => together(flown('harpy', 500, t => ({ y: 3, z: t * .05, code: t < AT ? 11.8 : 19.5 })), flown('giantEagle', 500, t => ({ y: Math.max(3.4, 3.4 + (AT - t) * .03), z: t * .05, code: t < AT ? 20.62 : 11.9 })));
const claws = (d: Awaited<ReturnType<typeof drawn>>) => d.joint('padL').add(d.joint('padR')).multiplyScalar(.5).sub(d.joint('pelvis'));

test('she throws her feet out in front of her and has them there as she takes somebody', async () => {
  const d = await drawn(grabs(), 'harpy-1'), out = (t: number) => { d.draw(t); return claws(d); }; const before = out(AT - 40), at = out(AT); assert.ok(before.z < -.3, `legs trail before it: ${before.z}`); assert.ok(at.z > .1 && at.y < -.4, `claws at ${at.toArray()}`); assert.ok(at.length() > .55, `at full reach: ${at.length()}`);
});
test('a rake goes in on the tick it lands', async () => {
  const d = await drawn(rakes(), 'harpy-1'), low = Array.from({ length: 41 }, (_, i) => { d.draw(AT - 20 + i); const c = claws(d); return c.z - c.y; }), best = low.indexOf(Math.max(...low)) - 20; assert.ok(Math.abs(best) <= 4, `furthest out ${best} ticks from the blow`);
});
test('no joint of hers leaps, whatever she goes from and to', async () => {
  for (const [name, r, from, to] of [['grab', grabs(), 120, 300], ['rake', rakes(), 120, 300], ['robbed', robbed(), 150, 330], ['death', killed('harpy', 3), 50, 220]] as [string, Recording, number, number][]) {
    const d = await drawn(r, 'harpy-1'); let was: Vector3[] = []; for (let t = from; t < to; t++) { const m = d.draw(t), now = d.joints.map((j: string) => d.joint(j)); if (was.length) now.forEach((p: Vector3, i: number) => { const by = p.distanceTo(was[i]); assert.ok(by < (/wing/.test(d.joints[i]) ? .5 : .4), `${name}: ${d.joints[i]} leaps ${by.toFixed(2)} at ${t}`); }); was = now; assert.ok(m.visible); }
  }
});
test('a jump in the replay shows what playing up to it shows', async () => {
  for (const [r, ticks] of [[grabs(), [180, 199, 215]], [rakes(), [190, 201, 212]], [robbed(), [205, 225, 262]], [killed('harpy', 3), [70, 110, 125, 200]]] as [Recording, number[]][]) {
    const played = await drawn(r, 'harpy-1'), jumped = await drawn(r, 'harpy-1'); let t = 0; for (const to of ticks) { for (; t <= to; t++) played.draw(t); const seen = played.joints.map((j: string) => played.joint(j)); jumped.draw(to); jumped.joints.forEach((j: string, i: number) => assert.ok(jumped.joint(j).distanceTo(seen[i]) < 1e-3, `${j} at ${to}`)); }
  }
});
test('shot down, she falls with her wings streaming above her, and lies on the ground and still at the end', async () => {
  for (const id of ['harpy-1', 'harpy-2']) { const r = killed('harpy', 3); r.bodies[0].id = id; const d = await drawn(r, id); d.draw(92); for (const s of 'LR') assert.ok(d.joint('wingD' + s).y > d.joint('chest').y + .3, `${id} ${s}`);
    d.draw(240); const end = d.joints.map((j: string) => d.joint(j)); let low = 9, high = 0; d.skin(v => { low = Math.min(low, v.y); high = Math.max(high, v.y); }, 3); assert.ok(low > -.12 && low < .05 && high < .75, `${id} lies from ${low} to ${high}`); d.draw(290); d.joints.forEach((j: string, i: number) => assert.ok(d.joint(j).distanceTo(end[i]) < .01, `${id}: ${j} still moves`)); }
});

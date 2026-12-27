// Round two of the giant, the grappler, the goblin and the necromancer: what the eye measures in them, measured.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { pen } from '../src/game/view/batch.ts';
import { joint } from '../src/game/view/engines.ts';
import { GL, GP, GR, GW, GX, GY, GZ, HY, J, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, PeopleArt, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY, newWalk, OR, OL, UR, UL } from '../src/game/view/people.ts';
import { Particles } from '../src/game/view/particles.ts';
import { TOUCHES, astraddle, thrower, underStone } from '../src/game/view/footPoses.ts';
import { actSounds } from '../src/game/view/acts.ts';
import { folk } from '../src/game/view/folkPoses.ts';
import { special } from '../src/game/view/reinforcePoses.ts';
import { soundOf } from '../src/game/sound.ts';
import { ANIM } from '../src/sim/tune.ts';

const HIP = .84, act = (type: string, code: number, p: number, time = 1) => { J.fill(0); special(type, code, p, 0, 0, time, .3); };
const hips = () => J[HY] ? HIP + J[HY] : .107 + Math.max(...[[RH, RK], [LH, LK]].map(([h, k]) => .41 * Math.cos(J[h]) + .333 * Math.cos(J[h] + J[k])));
const chest = () => joint(new Matrix4(), new Matrix4(), J[OX], hips(), J[OZ], J[TP], J[TY], J[TR]);
/** Lengths of the body from between the soles, as posed. */
function hand(right: boolean) { const m = joint(new Matrix4(), chest(), right ? -.25 : .25, .48, 0, J[right ? RX : LX], J[right ? RY : LY], J[right ? RZ : LZ]); return new Vector3(0, -.255, 0).applyMatrix4(joint(m, m.clone(), 0, -.27, 0, J[right ? RE : LE])); }
const web = globalThis.fetch;
Object.assign(globalThis, {
  self: globalThis, ProgressEvent: globalThis.ProgressEvent ?? class {}, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }), window: globalThis,
  fetch: (r: Request | string, o?: RequestInit) => { const url = typeof r === 'string' ? r : r.url, name = /actors\/(\w+)\.glb/.exec(url)?.[1]; return name ? Promise.resolve(new Response(readFileSync(new URL(`../public/actors/${name}.glb`, import.meta.url)))) : web(r, o); },
  Request: class extends Request { constructor(u: string | URL | Request, o?: RequestInit) { super(typeof u === 'string' && u[0] === '/' ? 'http://game' + u : u, o); } },
});
/** Draws somebody tick by tick. `at` gives the way they face, what they do and how far through it they are. */
async function drawn(type: string, ticks: number, at: (t: number) => [number, number, number], each: (t: number, w: ReturnType<typeof newWalk>, art: PeopleArt) => void, K = 1) {
  const art = new PeopleArt(); await (art['actors'] as never as Record<string, { load(n: string): Promise<void> }>)[type].load(type); const walk = newWalk(), m = new Matrix4(); for (let t = 1; t < ticks; t++) { const [yaw, code, p] = at(t); for (const x of art.all) x.begin(); pen.reset(); art.draw(type as never, m.makeRotationY(yaw), code, p, 0, walk, t / 60, 1 / 60, .41, 1, 0, 0, K, [], t); each(t, walk, art); }
}

test('the giant strikes with one arm, wide and never over his head, and his hand is before him on the tick of the blow', async () => {
  for (let p = .1; p <= .5; p += .05) { act('siegeGiant', ANIM.strike, p); const top = new Vector3(0, .48, 0).applyMatrix4(chest()).y; for (const right of [true, false]) assert.ok(hand(right).y < top + .1, `the ${right ? 'right' : 'left'} hand is up at ${hand(right).y.toFixed(2)}, the shoulders at ${top.toFixed(2)}, at ${p.toFixed(2)}`); }
  let at = new Vector3(); await drawn('siegeGiant', 170, t => [0, t < 60 ? ANIM.move : ANIM.strike, t < 60 ? 0 : (t - 60) / 110], (t, w) => { if (Math.abs((t - 60) / 110 - .55) < .0046) { J.set(w.pose); at = hand(true); } }, 2.36);
  assert.ok(Math.abs(at.x) < .16 && at.z > .5, `drawn at ${at.toArray().map(x => x.toFixed(2))}`);
});
test('the giant turns no faster than he can step', async () => {
  let was = 0, most = 0, end = 0; await drawn('siegeGiant', 160, t => [1.5 * Math.min(1, Math.max(0, t - 30) / 20), ANIM.move, 0], (t, w) => { const y = end = 1.5 * Math.min(1, Math.max(0, t - 30) / 20) + w.behind; most = Math.max(most, Math.abs(y - was)); was = y; }, 2.36);
  assert.ok(most < .04, `${most.toFixed(3)} in a tick`); assert.ok(Math.abs(end - 1.5) < .03, 'and gets there');
});
test('the necromancer throws the staff itself from side to side, off the ground, both hands on it, and sets it down again', () => {
  const pole = () => new Vector3(0, 0, 1).transformDirection(joint(new Matrix4(), new Matrix4(), J[GX], J[GY], J[GZ], J[GP], J[GW])), tilt: number[] = []; for (let p = .24; p < .72; p += .01) { act('necromancer', ANIM.wall, p); const d = pole(), at = new Vector3(J[OX] + J[GX], J[GY], J[OZ] + J[GZ]); tilt.push(d.x); assert.ok(at.y - d.y > .2, `its foot is ${(at.y - d.y).toFixed(2)} up at ${p.toFixed(2)}`); const off = hand(false).sub(at).cross(d).length(); assert.ok(off < .13, `the left hand is ${off.toFixed(2)} off it at ${p.toFixed(2)}`); assert.ok(J[GL] > .95, `the fingers of his left hand are open at ${p.toFixed(2)}`); assert.ok(hand(false).distanceTo(hand(true)) > .22, 'his hands are apart'); const crown = new Vector3(0, .72, .04).applyMatrix4(chest()), by = crown.sub(at).cross(d).length(); assert.ok(by > .17, `the staff passes ${by.toFixed(2)} from the middle of his head at ${p.toFixed(2)}`); }
  assert.ok(Math.max(...tilt) > .3 && Math.min(...tilt) < -.5, `it leans from ${Math.min(...tilt).toFixed(2)} to ${Math.max(...tilt).toFixed(2)}`); act('necromancer', ANIM.wall, .999); assert.ok(Math.abs(J[GY] - pole().y) < .02, 'and stands on the ground at the end');
});
test('the torch comes to the end of the fuse, then the fuse on the keg burns down, and he leaves the ground with it', async () => {
  let lit = 0, first = 0, last = 0, gap = 9; await drawn('powderGoblin', 130, t => [0, t < 20 ? ANIM.move : ANIM.wall, t < 20 ? 0 : (t - 20) / 110], (t, _, art) => { const p = (t - 20) / 110; if (t > 20) assert.ok(art.brand, 'the torch burns all along'); if (art.torch) { if (!lit) gap = art.brand!.distanceTo(art.torch); lit ||= p; first ||= art.torch.y; last = art.torch.y; } else assert.ok(!lit, `out at ${p.toFixed(2)}`); });
  assert.ok(gap < .1, `the torch is ${gap.toFixed(2)} m from the fuse as that catches`); assert.ok(lit > .33 && lit < .42, `it catches at ${lit.toFixed(2)}`); assert.ok(first > last + .1, 'and is shorter at the end');
  let off = 0; for (let p = .6; p <= 1; p += .01) { act('powderGoblin', ANIM.wall, p); folk('powderGoblin', ANIM.wall, p, 0, 0, 0, .4); if (Math.min(...[[J[RH], J[RK]], [J[LH], J[LK]]].map(([h, k]) => HIP + J[HY] - .107 - .41 * Math.cos(h) - .333 * Math.cos(h + k))) > .1) off++; } assert.ok(off > 15, `both feet are off the ground for ${off} hundredths`);
});
test('powder goes off with a flash, then fire, and only then smoke', () => {
  const seen = (s: number) => { const got = new Set<string>(), art = Object.assign(Object.create(Particles.prototype), { reduced: false, density: 1, dust: () => got.add('smoke'), chips: () => {}, sparks: () => {}, put: (type: number, ..._: number[]) => got.add(type === 8 ? 'flash' : 'fire') }); art.event({ type: 'blast', id: 'powderGoblin-1', pos: [0, .6, 0] }, s, 3); return got; };
  assert.ok(seen(.03).has('flash') && !seen(.03).has('smoke')); assert.ok(seen(.12).has('fire') && !seen(.12).has('smoke')); assert.ok(seen(.6).has('smoke') && !seen(.6).has('flash') && !seen(.6).has('fire'));
});
test('the grappler springs out from the wall before she turns over, and lands with both hands on the ground', () => {
  act('stealthGrappler', ANIM.leap, .22); assert.ok(J[OZ] < -.4, `${J[OZ].toFixed(2)} out when she is on her back`); act('stealthGrappler', ANIM.leap, .4999); assert.ok(Math.abs(J[OZ]) < .01, 'and over her own feet as she comes down');
  for (const right of [true, false]) { act('stealthGrappler', ANIM.leap, .64); const y = hand(right).y; assert.ok(y < .14, `the ${right ? 'right' : 'left'} wrist is ${y.toFixed(2)} up`); }
});
test('the grappler sinks into her knees on the wall before she leaps, and stays rolled up until just above the ground', () => {
  act('stealthGrappler', ANIM.leap, .07); assert.ok(J[RK] > 1.2 && J[LK] > 1.2, `knees ${J[RK].toFixed(2)}`); assert.ok(hand(true).z < J[OZ] && hand(false).z < J[OZ], 'both arms behind her');
  act('stealthGrappler', ANIM.leap, .025); assert.ok(J[RX] < -.5 && J[RK] < 1.3, `she is thrown into it: arm ${J[RX].toFixed(2)}, knee ${J[RK].toFixed(2)}`);
  let was = hand(true); for (let p = .035; p < .16; p += .0104) { act('stealthGrappler', ANIM.leap, p); const now = hand(true); assert.ok(now.distanceTo(was) < .6, `the hand jumps ${now.distanceTo(was).toFixed(2)} at ${p.toFixed(3)}`); was = now; }
  for (const p of [.18, .24, .3, .36]) { act('stealthGrappler', ANIM.leap, p); assert.ok(J[RK] > 1.7, `the knee opens to ${J[RK].toFixed(2)} at ${p}`); }
});
test('the grappler is never still between two knives, draws the next one from her belt, and throws with both boots on a wall half a metre thick', () => {
  thrower.left = 2; let still = 0; const was = new Vector3(), top = () => new Vector3(0, .6, 0).applyMatrix4(chest());
  for (let t = 0; t < 72; t += 4) { act('stealthGrappler', ANIM.move, 0, t / 60); const at = top().add(hand(true)); if (t && at.distanceTo(was) < .003) still++; was.copy(at); } assert.ok(still < 2, `${still} of 18 moments without a movement`);
  // the last one left her hand at 0: she feels for the hilt, and only then there is a knife in her hand, which comes up before her
  Object.assign(thrower, { up: true, left: 2 }); const belt = new Vector3(-.17, .12, .2), away = (t: number) => { thrower.since = t; act('stealthGrappler', ANIM.move, 0, t / 60); return hand(true).distanceTo(belt.clone().applyMatrix4(chest())); };
  assert.ok(away(40) > .15, 'the hand is at the belt too early'); assert.ok(away(77) < .08 && !thrower.armed, `${away(77).toFixed(2)} from the hilts`); assert.ok(away(99) > .15 && thrower.armed, 'no knife is drawn');
  // a throw broken off at .36 goes on from there at the next man, and does not begin again
  Object.assign(thrower, { held: .36 }); act('stealthGrappler', ANIM.crank, .36); const cocked = hand(true); act('stealthGrappler', ANIM.crank, .02); assert.ok(hand(true).distanceTo(cocked) < .12, `the hand drops by ${hand(true).distanceTo(cocked).toFixed(2)}`); Object.assign(thrower, { up: false, since: undefined, held: undefined });
  for (const left of [3, 2, 1]) for (let p = .1; p < 1; p += .05) { thrower.left = left; act('stealthGrappler', ANIM.crank, p);
    const ankle = (s: number, h: number, k: number) => J[OZ] - s * .09 * Math.sin(J[OW]) - (.41 * Math.sin(h) + .333 * Math.sin(h + k) + off(s)) * Math.cos(J[OW]), heel = J[RA] + J[RH] + J[RK], off = (s: number) => s < 0 ? .125 * (1 - Math.cos(heel)) + .085 * Math.sin(heel) : 0 /* the ankle goes over the ball of the rear boot as its heel comes up */, ends = [ankle(-1, J[RH], J[RK]), ankle(1, J[LH], J[LK])]; for (const z of ends) assert.ok(Math.abs(z + .07) < .07, `a boot ${z.toFixed(2)} across the wall, knife ${left} at ${p.toFixed(2)}`); assert.ok(p > .37 && p < .97 ? heel > -.01 && heel < 1 : Math.abs(heel) < .02, `the rear heel at ${p}`); if (p > .5 && p < .75) assert.ok(heel > .4, 'she does not push off the rear boot'); assert.ok(Math.abs(J[LA] + J[LH] + J[LK]) < .02, 'the front sole is not flat'); }
  thrower.left = 3;
});
test('the giant brings his left arm in before him after the stone, and not down through a wall at his side', () => { for (const p of [.74, .78, .82, .86]) { act('siegeGiant', ANIM.roof, p); const x = hand(false).x; assert.ok(Math.abs(x) < .16, `the hand is ${x.toFixed(2)} out at ${p}`); } });
test('the necromancer goes down in one fall: once his knees give he never rises again', async () => {
  const { StaffFall } = await import('../src/game/view/staffFall.ts'); let low = 9, upright = -9;
  for (let t = .1; t < 1; t += .03) {
    const a = .5 * Math.max(0, t - .3), turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), a), f = new StaffFall().at(t, new Vector3(), turn, new Vector3(), 0, 1, 0); J.fill(0); f.apply(J); const top = new Vector3(0, .48, 0).applyMatrix4(chest()).y;
    assert.ok(top < low + .01, `his shoulders come up to ${top.toFixed(2)} from ${low.toFixed(2)} at ${t.toFixed(2)}`); low = Math.min(low, top); upright = J[TP]; assert.ok(t < .36 || upright > .1, `he straightens at ${t.toFixed(2)}`);
  }
});
test('the rope creaks once a pull, and each boot is heard once as it finds its stone', async () => {
  const { ropeSounds } = await import('../src/game/view/ropework.ts'), heard: string[] = []; for (let e = 3.76; e > 1.91; e -= .02) ropeSounds(e, e - .02, n => heard.push(n)); assert.equal(heard.filter(n => n === 'creak').length, 3); assert.equal(heard.filter(n => n === 'scuff').length, 6);
});
test('the boots of the running goblin swing past each other, they do not stay behind and jump', async () => {
  const art = new PeopleArt(), walk = newWalk(), m = new Matrix4(); await (art['actors'] as never as Record<string, { load(n: string): Promise<void> }>).powderGoblin.load('powderGoblin'); const was = [NaN, NaN]; let most = 0;
  for (let t = 1; t < 160; t++) { walk.d = t * .06; for (const x of art.all) x.begin(); pen.reset(); art.draw('powderGoblin', m.makeTranslation(0, 0, walk.d), ANIM.move, 0, 3.6, walk, t / 60, 1 / 60, .01, 1, 0, 0, .62, [], t); walk.feet.forEach((f, i) => { if (t > 60) most = Math.max(most, Math.abs(f.z - was[i])); was[i] = f.z; }); }
  assert.ok(most > .1 && most < .25, `a boot moves ${most.toFixed(2)} m in one tick`);
});
test('the grappler rolls up tight in the air, and is down on her hands a few ticks after her boots strike', () => {
  act('stealthGrappler', ANIM.leap, .3); assert.ok(J[RK] > 2.4 && J[LK] > 2.4, `her knee is bent ${J[RK].toFixed(2)} at the top of the ball`);
  act('stealthGrappler', ANIM.leap, .5 + 7 / 96); for (const right of [true, false]) assert.ok(hand(right).y < .16, `the ${right ? 'right' : 'left'} wrist is ${hand(right).y.toFixed(2)} up seven ticks into the landing`);
});
test('she comes round to the leap instead of facing another way at once', async () => {
  const yaws: number[] = []; await drawn('stealthGrappler', 60, t => [t < 30 ? 0 : 1, t < 30 ? ANIM.wall : ANIM.leap, t < 30 ? 0 : (t - 30) / 94], (t, w) => yaws.push(w.yaw + w.behind));
  const most = Math.max(...yaws.slice(5).map((y, i, a) => i ? Math.abs(y - a[i - 1]) : 0)); assert.ok(most < .2, `she turns ${most.toFixed(2)} in one tick`); assert.ok(Math.abs(yaws.at(-1)! - 1) < .1, 'and gets there');
});
test('running she pushes off behind her, she does not pick up a bent leg from under her hips', async () => {
  const art = new PeopleArt(), walk = newWalk(), m = new Matrix4(); await (art['actors'] as never as Record<string, { load(n: string): Promise<void> }>).stealthGrappler.load('stealthGrappler'); const back = [0, 0];
  for (let t = 1; t < 200; t++) { walk.d = t * 2.6 / 60; for (const x of art.all) x.begin(); pen.reset(); art.draw('stealthGrappler', m.makeTranslation(0, 0, walk.d), ANIM.move, 0, 2.6, walk, t / 60, 1 / 60, .41, 1, 0, 0, .94, [], t); if (t > 80) walk.feet.forEach((f, i) => { back[i] = Math.max(back[i], walk.d - f.z); }); }
  for (const b of back) assert.ok(b > .3, `a boot gets ${b.toFixed(2)} m behind her`);
});
test('an arrow in a cloth coat does not ring on metal', () => { for (const [type, name] of [['necromancer', 'thud'], ['guard', 'clash']]) assert.equal(soundOf({ type: 'hurt', id: `${type}-1`, observed: '' } as never, type)![0], name); });
test('the grappler goes up the rope by pulls, and no part of a leg goes through the wall as she gets over it', () => {
  const y: number[] = []; for (let t = 0; t < 63; t++) { act('stealthGrappler', ANIM.work, .1 + t * .0083); y.push(J[HY] + t * .0175); } const v = y.slice(1).map((a, i) => (a - y[i]) * 60), runs = v.map((_, i) => v.slice(i).findIndex(a => a > .45)), rest = Math.max(...runs); assert.ok(rest > 7, `she rests for ${rest} ticks`); assert.ok(Math.max(...v) > 1.7, `and pulls at ${Math.max(...v).toFixed(1)} m/s`);
  // each boot stays where it is on the stone but for its one step a pull, and so does each hand on the rope
  const places: number[][] = []; for (let t = 0; t < 63; t++) { act('stealthGrappler', ANIM.work, .1 + t * .0083); const by = t * .0175 / .96; places.push([...[[J[RH], J[RK]], [J[LH], J[LK]]].map(([h, k]) => hips() + by - .41 * Math.cos(h) - .333 * Math.cos(h + k)), hand(true).y + by, hand(false).y + by]); }
  for (let i = 0; i < 4; i++) { const holds = places.slice(1).filter((p, t) => Math.abs(p[i] - places[t][i]) < .003).length; assert.ok(holds > 38, `the ${['right boot', 'left boot', 'right hand', 'left hand'][i]} holds for only ${holds} of 62 ticks`); }
  // the hook holds now nearer to the edge and now farther in, and she keeps to the stone as it is
  let worst = 0, when = ''; for (const near of [.57, .4, .26]) for (let p = .8; p < .994; p += .002) {
    const up = Math.min(1, (p - .8) / .099), w = Math.min(1, Math.max(0, (p - .9) / .09)), on = w * w * (3 - 2 * w), edge = 1.51 * (1 - up), face = near - (near === .57 ? .67 : .57) * on; thrower.face = face; act('stealthGrappler', ANIM.work, p);
    for (const [side, hip, knee, foot] of [['right', J[RH], J[RK], J[RA]], ['left', J[LH], J[LK], J[LA]]] as const) { let y = hips(), z = J[OZ]; for (const [a, l] of [[hip, .41], [hip + knee, .333], [hip + knee + foot - Math.PI / 2, .13]]) for (let i = 0; i < 10; i++) { y -= l / 10 * Math.cos(a); z -= l / 10 * Math.sin(a); const deep = Math.min(z - face, edge - y); if (deep > worst) { worst = deep; when = `${side} at ${p.toFixed(3)}, up ${up.toFixed(2)}, in ${on.toFixed(2)}, y ${(y - edge).toFixed(2)}`; } } }
  } assert.ok(worst < .06, `${worst.toFixed(2)} deep: ${when}`);
  for (const near of [.57, .26]) { let far = 0; for (let c = 0; c < 1; c += .02) { thrower.face = near; act('stealthGrappler', ANIM.work, c * .26); const toe = [[J[RH], J[RK], J[RA]], [J[LH], J[LK], J[LA]]].map(([h, k, a]) => near - (J[OZ] - .41 * Math.sin(h) - .333 * Math.sin(h + k) + .13 * Math.cos(h + k + a))); far = Math.max(far, Math.min(...toe.map(Math.abs))); assert.ok(Math.min(...toe) > -.03, `a toe ${Math.min(...toe).toFixed(2)} in the stone`); } assert.ok(far < .16, `one boot is always on the wall: ${far.toFixed(2)} off`); } thrower.face = undefined;
});
test('one of the dead comes round on its hands, which stay where they took hold, stands facing its way, and drags a leg at first', async () => {
  const { Rises, TURNED } = await import('../src/game/view/rises.ts'), lay = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], at = (t: number) => { const r = new Rises(), yaw = r.at(t, lay, 0, 2.4); r.apply(J); return yaw; };
  const steady = [0, 0]; let was: Vector3[] = []; for (let t = 40; t < 60; t++) { J.fill(0); const yaw = at(t), now = [true, false].map(r => hand(r).applyAxisAngle(new Vector3(0, 1, 0), yaw)); now.forEach((h, i) => { if (was[i] && Math.hypot(h.x - was[i].x, h.z - was[i].z) < .016) steady[i]++; }); was = now; } assert.ok(Math.min(...steady) >= 7, `the hands hold still for ${steady} of 19 ticks`);
  const off = (t: number, from = 2.4) => { J.fill(0); const yaw = at(t) - from; return Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))); }; assert.ok(off(66, at(0)) < .02, 'it gets up facing as it lay'); assert.ok(off(TURNED) < .01, 'and has come round at the end');
  for (let t = 60, most = 0; t < 104; t++) { const turns = off(t + 1, at(t)); J.fill(0); at(t); most = Math.max(J[RK], J[LK]); assert.ok(turns < .02 || most > .3, `it turns ${turns.toFixed(2)} at ${t} with neither foot lifted`); } J.fill(0); J[RK] = 1; J[LK] = 1; at(130); assert.ok(J[RK] < .3 && J[LK] > .9, `knees ${J[RK].toFixed(2)} and ${J[LK].toFixed(2)}`);
  const r = new Rises(); r.at(40, lay, 0, 2.4); assert.equal(r.loose, 0); r.at(130, lay, 0, 2.4); assert.equal(r.loose, 1, 'while it limps its arms ease into what they do next');
});
test('the earth stirs as one of the dead is called up', () => {
  const r = { bodies: [], frames: [{ tick: 0 }, { tick: 500 }], events: [{ tick: 100, type: 'spawn', id: 'zombie-1', observed: 'Zombie 01 rose from the dead', pos: [0, 0, 0], contacts: [] }] } as never, all: string[] = []; for (let t = 90; t < 200; t += 2) all.push(...actSounds(r, t, t + 2).map(s => s.name)); assert.deepEqual(all, ['earthstir', 'stir', 'growl', 'stir', 'groan']);
});
test('the giant has the stone against his belly, sinks for the heave, and is at full stretch as it goes, on his own side of the wall', () => {
  const depth = () => new Vector3(J[GX], J[GY], J[GZ]).applyMatrix4(chest().invert()).z; act('siegeGiant', ANIM.wall, .95); assert.ok(depth() < .42, `the stone is ${depth().toFixed(2)} before his spine`); act('siegeGiant', ANIM.work, 0); assert.ok(depth() < .42, `and ${depth().toFixed(2)} as he takes aim`);
  let low = 9; for (let p = .05; p < .3; p += .01) { act('siegeGiant', ANIM.roof, p); low = Math.min(low, hips()); } assert.ok(low < .58, `he sinks to ${low.toFixed(2)}`); for (const p of [.53, .55]) { act('siegeGiant', ANIM.roof, p); assert.ok(J[GR] > .9 && J[GY] > 1.5 && hips() > .74, `${J[GY].toFixed(2)} up at ${p}`); }
  for (let p = .62; p < 1; p += .02) { act('siegeGiant', ANIM.roof, p); const toe = J[OZ] - .41 * Math.sin(J[RH]) - .333 * Math.sin(J[RH] + J[RK]) + .13, far = Math.max(toe, ...[true, false].map(r => J[GR] > .5 ? (J[GY] < .8 ? J[GZ] : 0) : hand(r).y < .8 ? hand(r).z : 0)); assert.ok(far < (p < .9 ? 1.2 : .52), `he is ${(far * 2.36).toFixed(2)} m ahead at ${p.toFixed(2)}`); }
});
/** Lets one of `type` run or walk straight on, and gives where the bones named are in body lengths, up and ahead of him, tick by tick. */
async function onTheMove(type: 'siegeGiant' | 'stealthGrappler' | 'powderGoblin' | 'necromancer', speed: number, k: number, bones: number[]) {
  type Doll = { load(n: string): Promise<void>; start(...x: unknown[]): Doll; bone(i: number, m: Matrix4, bind?: number): void }; const art = new PeopleArt(), all = art['actors'] as never as Record<string, Doll>, start = all[type].start, at = bones.map(() => [0, 0]), out: { up: number[]; fore: number[]; pose: Float32Array }[] = []; await all[type].load(type); let z = 0;
  all[type].start = function (...x) { const one = start.apply(this, x), own = Object.getPrototypeOf(one).bone as Doll['bone']; one.bone = function (i, m, bind) { const n = bones.indexOf(i); if (n >= 0) at[n] = [m.elements[13] / k, (m.elements[14] - z) / k]; own.call(this, i, m, bind); }; return one; };
  const walk = newWalk(), root = new Matrix4(); for (let t = 1; t < 420; t++) { walk.d = z += speed / 60; for (const x of art.all) x.begin(); pen.reset(); art.draw(type, root.makeTranslation(0, 0, z), ANIM.move, 0, speed, walk, t / 60, 1 / 60, .41, 1, 0, 0, k, [], t); if (t > 240) out.push({ up: at.map(a => a[0]), fore: at.map(a => a[1]), pose: walk.pose.slice() }); }
  return out;
}
const span = (a: number[]) => Math.max(...a) - Math.min(...a);
test('the giant walks with his arms hanging and swinging, and gives at the knees as each foot takes him', async () => {
  const seen = await onTheMove('siegeGiant', 1.24, 2.36, [2, 10]), hips = span(seen.map(s => s.up[0])) * 2.36, hand = span(seen.map(s => s.fore[1])), bent = Math.min(...seen.map(s => s.pose[RE]));
  assert.ok(hand > .45, `the hand swings ${hand.toFixed(2)}`); assert.ok(bent > -.7, `the elbow is bent ${bent.toFixed(2)}`); const elbow = span(seen.map(s => s.pose[RE])); assert.ok(elbow > .4, `the forearm swings ${elbow.toFixed(2)}`); assert.ok(hips > .26, `he sinks ${hips.toFixed(3)} m`);
});
test('the grappler drives with her arms as she runs, bent, the hand up in front of her, in short steps', async () => { const { stepOf } = await import('../src/game/view/gait.ts'); assert.ok(stepOf(0, 'stealthGrappler') < 1.05, 'she bounds'); const seen = await onTheMove('stealthGrappler', 2.6, .96, [10]), far = Math.max(...seen.map(s => s.fore[0])), high = seen.find(s => s.fore[0] === far)!.up[0]; assert.ok(high > .64, `the hand is ${high.toFixed(2)} up`); assert.ok(span(seen.map(s => s.fore[0])) > .7, `and swings ${span(seen.map(s => s.fore[0])).toFixed(2)}`); });
test('the goblin and its keg go up and down as it runs', async () => { const hips = span((await onTheMove('powderGoblin', 3.6, .52, [2])).map(s => s.up[0])); assert.ok(hips > .075, `it goes ${hips.toFixed(3)}`);
  const hand = await onTheMove('powderGoblin', 3.6, .52, [10, 2]), out = hand.map(s => s.fore[0] - s.fore[1]); assert.ok(span(out) < .3 && Math.min(...out) > .03 && Math.min(...hand.map(s => s.up[0] - s.up[1])) > -.15, `the torch is held up ahead: it swings ${span(out).toFixed(2)}, ${Math.min(...out).toFixed(2)} ahead and ${Math.min(...hand.map(s => s.up[0] - s.up[1])).toFixed(2)} up`); });
test('the goblin dives at them flat out, and the keg goes up before it lands', () => {
  const pose = (p: number) => { act('powderGoblin', ANIM.wall, p); folk('powderGoblin', ANIM.wall, p, 0, 0, 0, .4); }; pose(.42);
  let was = hips(), jump = 0; for (let p = .42; p < 1; p += 1 / 60) { pose(p); if (p > .44) jump = Math.max(jump, Math.abs(hips() - was)); was = hips(); }
  pose(.99); const lean = J[TP]; assert.ok(lean > 1.1, `it leans ${lean.toFixed(2)}`); assert.ok(hips() > .5, `the hips are ${hips().toFixed(2)} up at the bang`); assert.ok(J[GZ] > .5, `the torch is ${J[GZ].toFixed(2)} ahead`); assert.ok(jump < .12, `the hips jump ${jump.toFixed(2)} in one tick`);
});
test('the giant\'s hands go on after the stone and come down by his sides, no faster than arms that long can', async () => {
  let most = 0, was: Vector3 | undefined; type Doll = { start(...x: unknown[]): Doll; bone(i: number, m: Matrix4, bind?: number): void }; const now = new Vector3();
  await drawn('siegeGiant', 76, t => [0, ANIM.roof, t / 76], (t, _, art) => {
    const doll = (art['actors'] as never as Record<string, Doll>).siegeGiant, own = doll.start; if (t === 1) doll.start = function (...x) { const one = own.apply(this, x), bone = Object.getPrototypeOf(one).bone as Doll['bone']; one.bone = function (i, m, bind) { if (i === 10) now.setFromMatrixPosition(m); bone.call(this, i, m, bind); }; return one; };
    if (t > 44) { if (was) most = Math.max(most, was.distanceTo(now)); was = now.clone(); } if (t === 47) assert.ok(now.y > 2.4 && now.z > 1.5, `still reaching out at ${now.toArray().map(x => x.toFixed(2))}`);
  }, 2.36); assert.ok(most > .1 && most < .46, `${most.toFixed(2)} m in a tick`);
});
test('a bell broken off in the middle of ringing: the staff comes back upright, it does not snap there', async () => {
  let most = 0, was: Vector3 | undefined, end = 0; await drawn('necromancer', 90, t => t < 50 ? [0, ANIM.wall, .2 + t / 300] : [0, ANIM.move, 0], (t, w) => { const [x, y, z, p, a] = [GX, GY, GZ, GP, GW].map(i => w.pose[i]), m = joint(new Matrix4(), new Matrix4(), x, y, z, p, a), head = new Vector3(0, 0, -.75).applyMatrix4(m); if (t === 49) assert.ok(Math.abs(a) > .5, `it leans ${a.toFixed(2)}`); if (was && t >= 50) most = Math.max(most, was.distanceTo(head)); was = head; end = Math.abs(a); });
  assert.ok(most < .16, `its head goes ${most.toFixed(2)} in a tick`); assert.ok(end < .02, 'and it stands again');
});
test('the necromancer never walks up to his own hand: it stays before his shoulder and does not jump', async () => {
  const seen = await onTheMove('necromancer', 1.25, 1.05, [10, 2]), jump = Math.max(...seen.slice(1).map((s, i) => Math.hypot(s.up[0] - seen[i].up[0], s.fore[0] - seen[i].fore[0]))), near = Math.min(...seen.map(s => s.fore[0] - s.fore[1]));
  assert.ok(near > .3, `the hand is ${near.toFixed(2)} before the shoulder`); assert.ok(jump < .06, `it jumps ${jump.toFixed(2)}`);
});
test('the giant bends for a stone from where his arms are', async () => {
  let most = 0; const was: Vector3[] = []; await drawn('siegeGiant', 90, t => t < 50 ? [0, ANIM.move, 0] : [0, ANIM.wall, (t - 50) / 130], (t, w) => { J.set(w.pose); [true, false].forEach((r, i) => { const at = hand(r); if (t >= 50 && t < 60) most = Math.max(most, at.distanceTo(was[i])); was[i] = at; }); }, 2.36);
  assert.ok(most < .14, `a hand goes ${(most * 2.36).toFixed(2)} m in a tick`);
});

test('the necromancer rings on flat feet, no two swings alike, and leans on the staff with both hands when he has done', () => {
  const far: number[] = []; let was = 0, top = 0, sole = 0; for (let p = .24; p < .72; p += .004) { act('necromancer', ANIM.wall, p); const y = J[TY]; if (y * was < 0) { far.push(top); top = 0; } top = Math.max(top, Math.abs(y)); was = y; sole = Math.max(sole, Math.abs(J[RH] + J[RK] + J[RA]), Math.abs(J[LH] + J[LK] + J[LA])); }
  assert.ok(sole < .02, `a sole is ${sole.toFixed(2)} off level`); assert.ok(Math.abs(far[1] - far[2]) > .06, `the swings: ${far.map(x => x.toFixed(2))}`);
  act('necromancer', ANIM.wall, .85); const off = hand(false).distanceTo(new Vector3(J[OX] + J[GX], J[GY], J[OZ] + J[GZ])); assert.ok(off < .3, `the left hand is ${off.toFixed(2)} from the right`); assert.ok(J[TP] > .25, 'bent over it');
});
test('one of the dead takes its first steps without a spring in them, a leg after it', async () => {
  const { Rises, RISE, LIMPS } = await import('../src/game/view/rises.ts'), { own } = await import('../src/game/view/gait.ts'), { carriage } = await import('../src/game/view/carriage.ts'), lay = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], at = (t: number) => { carriage('zombie', .3, 2, 0, false); const r = new Rises(); r.at(t, lay, 0, 0); r.strides(); return { ...own }; };
  const first = at(200), later = at(LIMPS); assert.ok(RISE < 200 && first.drag > later.drag + .1 && first.drop > later.drop + .02, `drags ${first.drag.toFixed(2)} and later ${later.drag.toFixed(2)}`);
});
test('the goblin comes up out of its stoop as it stops to light the fuse, not from one tick to the next', async () => {
  type Doll = { load(n: string): Promise<void>; start(...x: unknown[]): Doll; bone(i: number, m: Matrix4, bind?: number): void }; const art = new PeopleArt(), dolls = art['actors'] as never as Record<string, Doll>, start = dolls.powderGoblin.start, head = new Vector3(), was = new Vector3(), at = new Vector3(); await dolls.powderGoblin.load('powderGoblin');
  dolls.powderGoblin.start = function (...x) { const one = start.apply(this, x), own = Object.getPrototypeOf(one).bone as Doll['bone']; one.bone = function (i, m, bind) { if (i === 1) head.setFromMatrixPosition(m).setZ(m.elements[14] - z); if (i === 10) at.setFromMatrixPosition(m).setZ(m.elements[14] - z); own.call(this, i, m, bind); }; return one; };
  const walk = newWalk(), root = new Matrix4(); let z = 0, tips = 0, darts = 0; const hand = new Vector3();
  for (let t = 1; t < 175; t++) { was.copy(head); hand.copy(at); const p = Math.max(0, (t - 148) / 60), v = t < 150 ? 3.6 : 3.6 * Math.max(0, 1 - (t - 150) / 14); walk.d = z += v / 60; for (const x of art.all) x.begin(); pen.reset(); art.draw('powderGoblin', root.makeTranslation(0, 0, z), t < 150 ? ANIM.move : ANIM.wall, t < 150 ? 0 : p, v, walk, t / 60, 1 / 60, .41, 1, 0, 0, .62, [], t);
    if (t > 149) tips = Math.max(tips, head.distanceTo(was)); if (t > 150 && p < .3) darts = Math.max(darts, at.distanceTo(hand)); }
  assert.ok(tips < .11, `its head jumps ${tips.toFixed(2)} m in one tick`); assert.ok(darts < .12, `its hand jumps ${darts.toFixed(2)} m in one tick`);
});
test('however long she has been up on the wall, the grappler stands there the same after a jump in the recording', async () => {
  const { D, stones, yard, Simulation, RAPIER } = await import('./people.lab.ts'), { newRecording } = await import('../src/game/recording.ts'), { watch } = await import('./over-wall.lab.ts');
  const plan = D('timber', stones(4), 'mortar'), sc = yard([], { duration: 400, units: ['guard'] }); plan.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -5, yaw: 0 }]; const s = new Simulation(RAPIER, plan, sc); try {
    for (let i = 0; i < 100; i++) s.step(); const u = s.units.recruit('stealthGrappler', 0, 9); s.units.home[0].hp = s.units.home[0].maxHp = 1e4; while (s.tick < 2600 && u.mem.step !== 'top') s.step(); const from = s.tick; for (let i = 0; i < 480; i++) s.step();
    const r = Object.assign(newRecording(1, plan, sc), s.drain()) as never, w = await watch(r, u.id), warm = new Map<number, Vector3[]>(); for (let t = from - 20; t < from + 470; t++) { const d = w.see(t); assert.ok(d && !Number.isNaN(d.hips.y), `she is gone ${t - from} ticks after she gets up`); if (t > from + 280 && t % 20 === 0) warm.set(t, [...d.boots, ...d.knees].map(v => v.clone())); }
    assert.ok(warm.size > 7, `${warm.size} moments`); for (const [t, was] of warm) { const d = (await watch(r, u.id)).see(t)!, off = Math.max(...[...d.boots, ...d.knees].map((v, i) => v.distanceTo(was[i]))); assert.ok(off < .02, `a leg is ${off.toFixed(3)} m off, ${t - from} ticks up there`); }
  } finally { s.free(); }
});
test('the giant throws from a wide stand, and his hands stay above a wall two metres high at his side until he has straightened', () => {
  for (let p = .64; p < .9; p += .02) { act('siegeGiant', ANIM.roof, p); for (const right of [true, false]) { const y = hand(right).y * 2.36; assert.ok(y > 2.2, `the ${right ? 'right' : 'left'} hand is ${y.toFixed(2)} m up at ${p.toFixed(2)}`); } }
  assert.ok(astraddle('siegeGiant', ANIM.roof, .4) > .1 && astraddle('siegeGiant', ANIM.roof, 1) === 0);
});
test('an arrow in the giant is no longer than one in a man, and sits in his trunk', () => {
  const long = (k: number) => { const art = new PeopleArt(), seen: Matrix4[] = []; for (const x of art.all) x.begin(); art['b'].arrow.put = (m: Matrix4) => { seen.push(m.clone()); return 0 as never; }; Object.assign(art, { ws: [{ tick: 1, id: 'x', part: 'body', how: 'arrow', by: 'y', yaw: 2.6, pitch: 0 }], tick: 9 }); art['marks']('body', -1, new Matrix4().makeScale(k, k, k), .12, .44, .17); const nock = new Vector3(0, -.8, 0).applyMatrix4(seen[0]), tip = new Vector3().applyMatrix4(seen[0]); return [nock.distanceTo(tip), Math.hypot(tip.x, tip.z)]; };
  assert.ok(Math.abs(long(2.36)[0] - long(1)[0]) < .01, `${long(2.36)[0].toFixed(2)} m`); assert.ok(long(2.36)[1] < .17 * 2.36);
});
test('the arm the giant has swung stays out across him, and comes back slowly', async () => {
  act('siegeGiant', ANIM.strike, .74); const x = hand(true).x; assert.ok(x > .68, `the fist is ${x.toFixed(2)} across at .74`); assert.ok(J[TY] > 1.2, 'and his shoulders with it');
  let most = 0, was: Vector3 | undefined; await drawn('siegeGiant', 140, t => t < 80 ? [0, ANIM.strike, t / 110] : [0, ANIM.move, 0], (t, w) => { J.set(w.pose); const at = hand(true); if (was && t >= 80) most = Math.max(most, at.distanceTo(was)); was = at; }, 2.36); assert.ok(most < .1, `it goes back ${most.toFixed(3)} in a tick`);
});
test('the giant\'s ankle hangs loose as he swings the leg through: he does not come down with his toes in the air', async () => {
  const { Gait } = await import('../src/game/view/gait.ts'), own = Gait.prototype.sole; let up = 0;
  Gait.prototype.sole = function (r, a, b) { own.call(this, r, a, b); const e = this.heel.elements; up = Math.max(up, Math.asin(e[9] / Math.hypot(e[8], e[9], e[10]))); };
  try { await onTheMove('siegeGiant', 1.24, 2.36, [2]); } finally { Gait.prototype.sole = own; } assert.ok(up < .13, `his toes are ${up.toFixed(2)} up`);
});
test('the necromancer rings from the hips: they turn over first, the staff after them, each foot is lifted in its turn, and the bell tolls at the end of every swing', () => {
  const ends = (of: () => number) => { const v: number[] = []; for (let p = .26; p < .72; p += .001) { act('necromancer', ANIM.wall, p); v.push(of()); } return v.flatMap((x, i) => i && i < v.length - 1 && (x - v[i - 1]) * (v[i + 1] - x) < 0 ? [.26 + i * .001] : []); };
  const hip = ends(() => J[OX]), staff = ends(() => J[OX] + J[GX]); assert.ok(hip.length >= 3 && staff.length >= 3);
  for (const at of staff.slice(1)) assert.ok(hip.some(h => at - h > .015 && at - h < .05), `the staff turns at ${at.toFixed(3)}, the hips at ${hip.map(x => x.toFixed(3))}`);
  let right = 0, left = 0; for (let p = .26; p < .7; p += .005) { act('necromancer', ANIM.wall, p); const off = Math.cos(J[RH]) * .41 + Math.cos(J[RH] + J[RK]) * .333 - Math.cos(J[LH]) * .41 - Math.cos(J[LH] + J[LK]) * .333; right = Math.max(right, -off); left = Math.max(left, off); } assert.ok(right > .04 && left > .04, `${right.toFixed(3)} and ${left.toFixed(3)}`);
});
test('the necromancer\'s boots lie on the ground as he goes over: they neither sink into it nor spring out of it', async () => {
  const { StaffFall } = await import('../src/game/view/staffFall.ts'), art = new PeopleArt(), walk = newWalk(), boots = [new Vector3(), new Vector3()]; type Doll = { load(n: string): Promise<void>; start(...x: unknown[]): Doll; bone(i: number, m: Matrix4, bind?: number): void };
  const doll = (art['actors'] as never as Record<string, Doll>).necromancer, start = doll.start; await doll.load('necromancer');
  doll.start = function (...x) { const one = start.apply(this, x), bone = Object.getPrototypeOf(one).bone as Doll['bone']; one.bone = function (i, m, bind) { if (i === 5 || i === 9) boots[i === 5 ? 0 : 1].set(0, -.333, 0).applyMatrix4(m); bone.call(this, i, m, bind); }; return one; };
  for (let e = 0; e < 90; e++) {
    const a = Math.min(1.57, .15 * Math.exp(e / 60 * 2.6) - .15), turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), a), place = new Vector3(0, .12 + .73 * Math.cos(a), 0).addScaledVector(new Vector3(0, 1, 0).applyQuaternion(turn), -.85), was = boots.map(b => b.clone());
    art.low = new StaffFall().at(e / 60, place, turn, new Vector3(), 0, 1, 0) as never; for (const x of art.all) x.begin(); pen.reset(); art.draw('necromancer', new Matrix4().compose(place, turn, new Vector3(1, 1, 1)), ANIM.down, e / 60, 0, walk, e / 60, 1 / 60, .41, 0, 0, 0, 1, [], e, undefined, undefined, undefined, undefined, 0);
    if (process.env.SHOW) console.log(e, a.toFixed(2), boots.map((b, i) => `${b.y.toFixed(2)} ${b.distanceTo(was[i]).toFixed(2)}`).join('  '));
    if (e > 20) boots.forEach((b, i) => { assert.ok(b.y > .03, `a boot is at ${b.y.toFixed(2)} m, ${e} ticks after the arrow`); assert.ok(b.distanceTo(was[i]) < .1, `a boot jumps ${b.distanceTo(was[i]).toFixed(2)} m at ${e}`); });
  }
});
test('over the edge the grappler brings knees and shins up outside the stone, and lets go of it only when she stands on it with both boots', () => {
  let worst = 0, when = '', slip = 0; for (const near of [.286, .35, .26]) for (let t = 0; t < 89; t++) {
    const edge = Math.max(0, .85 - t * .0182), up = Math.max(0, (t - 47) / 42), face = near - .61 * up; Object.assign(thrower, { rise: edge * .96, face }); act('stealthGrappler', ANIM.work, .9 + .09 * up); const feet: number[] = [];
    for (const [side, x, hip, turn, out, knee] of [['right', -1, J[RH], J[UR], J[OR], J[RK]], ['left', 1, J[LH], J[UL], J[OL], J[LK]]] as const) {
      const thigh = joint(new Matrix4(), new Matrix4(), J[OX] + x * .105, hips() + .01, J[OZ], hip, turn, x * .05 + out), shin = joint(new Matrix4(), thigh, 0, -.41, 0, knee), p = new Vector3();
      const thick = (m: Matrix4, down: number, r: number) => { p.set(0, -down, 0).applyMatrix4(m); const y = p.y - edge, z = p.z - face, off = z > 0 ? y : y > 0 ? Math.hypot(y, z) : -z; if (r - off > worst) { worst = r - off; when = `${side} at ${t}, ${z.toFixed(2)} in, ${y.toFixed(2)} up`; } };
      for (let i = 1; i <= 10; i++) thick(thigh, i * .041, .06); for (let i = 1; i <= 8; i++) thick(shin, i * .0333, .05); p.set(0, -.333, 0).applyMatrix4(shin); feet.push(p.y - edge - .067, p.z - face);
    }
    if (t < 58) for (const right of [true, false]) { const h = hand(right); slip = Math.max(slip, Math.abs(h.y - edge - .07) - .04, -(h.z - face - .06)); }
    if (t > 60) for (const [y, z] of [feet.slice(0, 2), feet.slice(2)]) assert.ok(Math.abs(y - .04) < .02 && z > .07 && z < .35, `a boot ${z.toFixed(2)} in and ${y.toFixed(2)} up at ${t}`);
  } Object.assign(thrower, { rise: undefined, face: undefined }); assert.ok(worst < .03, `${worst.toFixed(2)} of a leg in the stone: ${when}`); assert.ok(slip < .03, `a palm is ${slip.toFixed(2)} off the stone`);
});
test('the grappler lands in one movement though the battle has her standing in between, and begins to turn before it jerks her round', async () => {
  const { poised } = await import('../src/game/view/knifework.ts'), { newRecording, pose, frameAt, POSE } = await import('../src/game/recording.ts'), { QP, QQ, QS, STRIDE } = await import('../src/sim/tune.ts');
  const r = newRecording(1, undefined as never, undefined as never), b = { id: 'g', slot: 0, kind: 'unit', type: 'stealthGrappler', dims: [.3, .55], born: 0, died: Infinity } as never, a = new Float32Array(POSE); r.bodies[0] = b;
  for (let t = 0; t <= 120; t += 3) { const yaw = t < 60 ? 0 : 2.4, act = t < 30 ? ANIM.leap + .2 + t / 100 : t === 30 ? ANIM.move + .499 : t < 78 ? ANIM.leap + .5 + (t - 30) * .0102 : ANIM.move, xf = new Int16Array(STRIDE); xf[1] = .85 * QP; xf[4] = Math.sin(yaw / 2) * QQ; xf[6] = Math.cos(yaw / 2) * QQ; xf[8] = act * QS / 2; r.frames.push({ tick: t, n: 1, xf } as never); }
  let was = 0, most = 0, p = 0; for (let t = 24; t < 110; t++) { pose(r, 0, t, frameAt(r, t), a); poised(r, b, t, a); const yaw = 2 * Math.atan2(a[4], a[6]); most = Math.max(most, Math.abs(yaw - was)); was = yaw; if (t < 77) { assert.equal(Math.floor(a[8] + 1e-3), ANIM.leap, `she stands at ${t}`); assert.ok(a[8] >= p - 1e-3, `back at ${t}`); p = a[8]; } }
  assert.ok(most < .25, `she turns ${most.toFixed(2)} in a tick`); assert.ok(Math.abs(was - 2.4) < .01, 'and gets there');
  J.fill(0); act('stealthGrappler', ANIM.leap, .97); assert.ok(J[LK] > 1 && Math.abs(J[LA] + J[LH] + J[LK]) < .02, 'she comes out of it low, on a flat boot');
});
test('the goblin reaches over its right shoulder with the torch, and is thrown down with every limb its own way', async () => {
  act('powderGoblin', ANIM.wall, TOUCHES); const h = new Vector3(J[GX], J[GY], J[GZ]).applyMatrix4(chest().invert()); assert.ok(h.x < -.15 && h.y > .5, `its fist is at ${h.toArray().map(x => x.toFixed(2))}`);
  let out = 0; await drawn('powderGoblin', 90, t => [0, t < 20 ? ANIM.wall : ANIM.down, t < 20 ? .9 : (t - 20) / 60], (t, w, art) => { art.keg = t < 19; if (t === 89) out = Math.abs(w.pose[RZ]) + Math.abs(w.pose[LZ]); }); assert.ok(out > 2, `the arms lie ${out.toFixed(2)} out`);
});
test('running her shoulders go round with her arms and her face stays ahead', async () => {
  let turn = 0, face = 0, against = true; const s = await import('../src/game/view/people.ts'); const w = newWalk(), art = new PeopleArt(), m = new Matrix4(); await (art['actors'] as never as Record<string, { load(n: string): Promise<void> }>).stealthGrappler.load('stealthGrappler');
  for (let t = 1; t < 140; t++) { w.d = t * .06; for (const x of art.all) x.begin(); pen.reset(); art.draw('stealthGrappler', m.makeTranslation(0, 0, w.d), ANIM.move, 0, 3.6, w, t / 60, 1 / 60, .41, 1, 0, 0, .96, [], t); if (t > 60) { const y = w.pose[TY]; if (Math.abs(y) > Math.abs(turn)) turn = y; face = Math.max(face, Math.abs(y + w.pose[s.HW])); if (Math.abs(y) > .15 && y * (w.pose[LX] - w.pose[RX]) < 0) against = false; } }
  assert.ok(Math.abs(turn) > .17, `they turn ${turn.toFixed(2)}`); assert.ok(face < .16, `her face turns ${face.toFixed(2)}`); assert.ok(against, 'the shoulder goes with its arm');
});
test('the leap begins in the crouch she waited in, and not with a jerk into another one', () => {
  Object.assign(thrower, { up: true, left: 0, since: 500 }); act('stealthGrappler', ANIM.wall, 0, 1); const was = Float32Array.from(J); act('stealthGrappler', ANIM.leap, .012, 1); let most = 0;
  for (const i of [LH, LK, RH, RK, RX, LX, RE, LE, TP, OW]) most = Math.max(most, Math.abs(J[i] - was[i])); assert.ok(most < .12, `a joint jumps by ${most.toFixed(2)}`);
  const foot = (h: number, k: number) => hips() - .41 * Math.cos(h) - .333 * Math.cos(h + k) - .107; for (let p = .005; p < .07; p += .01) { act('stealthGrappler', ANIM.leap, p, 1); const low = Math.min(foot(J[RH], J[RK]), foot(J[LH], J[LK])); assert.ok(Math.abs(low) < .02, `her lower boot is ${low.toFixed(2)} off the wall at ${p.toFixed(3)}`); }
  Object.assign(thrower, { up: false, left: 3, since: undefined });
});
test('the giant turns into the blow over half a second, his weight before his shoulders and his shoulders before his fist', () => {
  const at = (p: number) => { act('siegeGiant', ANIM.strike, p); return [J[OZ], J[TY], hand(true).x]; }; let most = 0;
  for (let p = .3; p < .75; p += .01) most = Math.max(most, Math.abs(at(p + .01)[1] - at(p)[1])); assert.ok(most < .1, `his shoulders turn ${most.toFixed(3)} in a hundredth of it`);
  const halfway = (i: number) => { const a = at(.36)[i], b = at(.6)[i]; let p = .36; while (Math.abs(at(p)[i] - a) < Math.abs(b - a) / 2) p += .002; return p; };
  const [weight, shoulders, fist] = [0, 1, 2].map(halfway); assert.ok(weight < shoulders - .01 && shoulders < fist, `halfway at ${[weight, shoulders, fist].map(x => x.toFixed(2))}`);
});
test('the giant keeps his left hand on his own side of a stone that he lifts along a wall, and lets his elbows give after the throw', () => {
  for (const [code, a, b] of [[ANIM.wall, .45, 1], [ANIM.roof, 0, .1]] as const) for (let p = a; p < b; p += .05) { act('siegeGiant', code, p); const t = underStone(new Vector3(), false, J[GY]); assert.ok(t.z < -.1 && t.x < .1 && t.y < -.05 && t.length() > .16, `its palm is at ${t.toArray().map(x => x.toFixed(2))} from the middle of it at ${p.toFixed(2)}`); }
  act('siegeGiant', ANIM.roof, .45); assert.equal(underStone(new Vector3(), false, J[GY]).x, .175, 'both sides of it overhead');
  act('siegeGiant', ANIM.wall, .99); const knee = J[OZ] - .41 * Math.sin(J[LH]); assert.ok(knee < .25, `the knee at the wall is ${knee.toFixed(2)} ahead`);
  for (const p of [.76, .8, .86]) { act('siegeGiant', ANIM.roof, p); assert.ok(J[RE] < -.9 && J[LE] < -.9, `his elbows are ${J[RE].toFixed(2)} at ${p}`); }
});
test('the front of the giant\'s kilt hangs back from a knee brought forward, and his weights still add up', async () => {
  const art = new PeopleArt(), actor = (art['actors'] as never as Record<string, { load(n: string): Promise<void>; binds: Matrix4[]; mesh: { geometry: { attributes: Record<string, { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number; getComponent(i: number, k: number): number }> } } }>).siegeGiant; await actor.load('siegeGiant');
  const { position: p, _bones: ids, _blend: w } = actor.mesh.geometry.attributes, legs = [4, 5, 8, 9], swung = [4, 8].map(j => { const at = actor.binds[j].clone().invert(); return at.clone().multiply(new Matrix4().makeRotationX(-.7)).multiply(actor.binds[j]); }); let ahead = 0, n = 0;
  for (let i = 0; i < p.count; i++) { let sum = 0; for (let k = 0; k < 4; k++) sum += w.getComponent(i, k); assert.ok(Math.abs(sum - 1) < 1e-6, `corner ${i} weighs ${sum}`); if (p.getY(i) < .28 || p.getY(i) > .4 || p.getZ(i) < .08 || Math.abs(p.getX(i)) > .15) continue;
    const from = new Vector3(p.getX(i), p.getY(i), p.getZ(i)); let z = 0; for (let k = 0; k < 4; k++) { const id = ids.getComponent(i, k), v = w.getComponent(i, k); z += v * (legs.includes(id) ? from.clone().applyMatrix4(swung[id > 5 ? 1 : 0]).z : from.z); } ahead += (z - from.z) * 2.36; n++; }
  assert.ok(n > 50 && ahead / n < .17, `the cloth goes ${(ahead / n).toFixed(3)} m ahead with the knee`);
});

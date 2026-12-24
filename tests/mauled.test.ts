// A guard in front of a zombie bear, drawn by the real painter from a recording made by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Painter } from '../src/game/view/painter.ts';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { driven } from '../src/game/view/mauled.ts';
import type { Duel } from '../src/game/view/duels.ts';
import { ANIM, QP, QQ, QS, STRIDE, type BodyMeta, type Exchange } from '../src/sim/tune.ts';
import type { Wound } from '../src/sim/wounds.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

const KILL = 200, X = new Vector3(1, 0, 0);
/** He stands at the origin and faces it, 1.7 m off. It strikes, and at KILL he is dead and goes over backwards the way the battle tips him. */
function mauling(dies = true): Recording {
  const r = newRecording(1, { pieces: [], fastenings: [], units: [] } as never, { ...SCENARIOS.sandbox, terrain: [], moats: [], groups: [], impacts: [] });
  const body = (slot: number, id: string, type: string, side: string, dims: number[]) => ({ slot, id, type, side, dims, kind: 'unit', parent: null, born: 0, died: Infinity, frame: false, cut: [false, false] }) as never as BodyMeta;
  r.bodies = [body(0, 'guard-1', 'guard', 'home', [.27, .6, .27]), body(1, 'zombear-1', 'zombear', 'raid', [.34, .41, .34])];
  r.wounds = [{ tick: KILL, id: 'guard-1', by: 'zombear-1', part: 'body', how: 'cut', yaw: Math.PI, pitch: 0, last: true } as Wound];
  r.events = [{ tick: KILL, type: 'down', id: 'guard-1', other: 'zombear-1', contacts: [], observed: '', pos: [0, 1, 0] } as never];
  const blows = [{ tick: KILL - 34, from: 1, to: 0, bash: false, result: 'windup', pos: [0, .8, 1] }, { tick: KILL, from: 1, to: 0, bash: false, result: 'hit', pos: [0, .8, 1] }] as Exchange[];
  if (!dies) { r.wounds = []; r.events = []; }
  for (let tick = 0; tick <= KILL + 200; tick += 3) {
    const s = dies ? Math.max(0, tick - KILL) / 60 : 0, a = -1.5 * Math.min(1, s * s * 5 + s * .8), q = new Quaternion().setFromAxisAngle(X, a), u = (tick - KILL + 34) / 62, xf = new Int16Array(STRIDE * 2);
    [[0, .27 + .6 * Math.cos(a), -.9 * (1 - Math.exp(-3 * s)), q, s ? ANIM.down : 0], [0, .77, 1.7, new Quaternion(0, 1, 0, 0), u > 0 && u < 1 ? ANIM.strike + u * .999 : 0]].forEach((v, i) => { const [x, y, z, t, code] = v as [number, number, number, Quaternion, number]; [x * QP, y * QP, z * QP, t.x * QQ, t.y * QQ, t.z * QQ, t.w * QQ, 0, code * QS / 2, QS].forEach((n, j) => { xf[i * STRIDE + j] = Math.round(n); }); });
    r.frames.push({ tick, n: 2, xf, exchanges: blows.filter(e => e.tick > tick - 3 && e.tick <= tick) } as never);
  }
  r.ended = true; return r;
}
/** Draws it and gives where every shape of him is. */
function studio(r: Recording, gore: boolean) {
  const p = new Painter(), people = p.people as never as { gore: boolean; rehearsing: boolean; put(s: string, m: Matrix4, ...x: unknown[]): void }, seen = new Map<string, Matrix4>(), put = people.put; people.gore = gore;
  people.put = function (s, m, ...x) { if (!people.rehearsing) seen.set(seen.has(s) ? s + ' 2' : s, m.clone()); return put.call(this, s, m, ...x); };
  return (tick: number) => { seen.clear(); p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); return seen; };
}
const at = (m: Matrix4, z = 0) => new Vector3(0, 0, z).applyMatrix4(m);

test('struck dead by a zombie bear he goes back in one movement, never on his knees, and his boots leave the ground', () => {
  for (const gore of [true, false]) {
    const draw = studio(mauling(), gore); for (let t = KILL - 40; t < KILL; t++) draw(t);
    let stood = 0, back = 9, lift = 0, knees = 0, was = 0;
    for (let t = KILL; t < KILL + 60; t++) {
      const seen = draw(t); const chest = seen.get('torso')!, up = new Vector3().setFromMatrixColumn(chest, 1).normalize(), shins = [...seen].filter(([k]) => /^shin/.test(k)).map(([, m]) => new Vector3().setFromMatrixColumn(m, 1).normalize().y), boots = [...seen].filter(([k]) => /^shin/.test(k)).map(([, m]) => new Vector3(0, -.42, 0).applyMatrix4(m).y);
      const over = Math.atan2(-up.z, up.y); if (t > KILL + 4 && t < KILL + 26) back = Math.min(back, over - was); was = over;
      if (over < .9) knees = Math.max(knees, ...shins.map(y => 1 - Math.abs(y))); if (t === KILL) stood = Math.min(...boots); if (t < KILL + 24) lift = Math.max(lift, Math.min(...boots) - stood);
    }
    if (process.env.SHOW) console.log(gore, 'least turn', back.toFixed(3), 'boots', lift.toFixed(2), 'shins', knees.toFixed(2), 'lies', was.toFixed(2));
    assert.ok(back > -.02, `his chest comes up again by ${-back} in a tick`); assert.ok(knees < .75, `a shin lies along the ground while he is still upright: ${knees}`); assert.ok(lift > .06, `his boots stay on the ground: ${lift} m`); assert.ok(was > 1.2, `he does not lie on his back: ${was}`);
  }
});

test('with a bear inside its reach a guard does not hold his spear through its chest', () => {
  const draw = studio(mauling(), true); let far = 0; for (let t = KILL - 60; t < KILL; t++) { const m = draw(t).get('spear')!; if (t > KILL - 25) far = Math.max(far, at(m, 1.3).z, at(m, -.8).z); }
  if (process.env.SHOW) console.log('reaches', far.toFixed(2)); assert.ok(far < .7, `the shaft reaches ${far.toFixed(2)} m into it`);
});

test('thrown back he is drawn the same after a jump to that moment', () => {
  const r = mauling(), a = studio(r, true); let old = new Map<string, Matrix4>(); for (let t = KILL - 30; t <= KILL + 14; t++) old = new Map(a(t)); const cold = studio(r, true)(KILL + 14);
  for (const k of ['torso', 'spear']) if (old.has(k) && cold.has(k)) assert.ok(at(old.get(k)!).distanceTo(at(cold.get(k)!)) < .03, `${k} is ${at(old.get(k)!).distanceTo(at(cold.get(k)!))} m off`);
});

test('a paw he stands up to drives him back half a step, and he is on his mark again before the next one', () => {
  const r = mauling(false), draw = studio(r, true), z = (t: number) => { const s = draw(t); return [at(s.get('torso')!).z, ...[...s].filter(([k]) => /^shin/.test(k)).map(([, m]) => new Vector3(0, -.42, 0).applyMatrix4(m).z)]; };
  for (let t = KILL - 40; t < KILL - 1; t++) draw(t); const was = z(KILL - 1); let back = 0, boot = 0; for (let t = KILL; t < KILL + 24; t++) { const q = z(t); back = Math.max(back, was[0] - q[0]); boot = Math.max(boot, Math.min(was[1] - q[1], was[2] - q[2])); }
  assert.ok(back > .4, `his chest goes back ${back.toFixed(2)} m`); assert.ok(boot > .15, `one boot stays within ${boot.toFixed(2)} m of where it was`); for (let t = KILL + 24; t < KILL + 60; t++) draw(t); assert.ok(Math.abs(z(KILL + 60)[0] - was[0]) < .15, 'he does not come back');
  const m = draw(KILL + 12).get('torso')!.clone(), cold = studio(r, true)(KILL + 12).get('torso')!; assert.ok(at(m).distanceTo(at(cold)) < .04, `from cold he is ${at(m).distanceTo(at(cold)).toFixed(2)} m off`);
});

test('shoved back he keeps both boots out of the ground, and a second paw soon after the first does not snatch him forward', () => {
  const r = mauling(false), draw = studio(r, true); for (let t = KILL - 40; t < KILL; t++) draw(t); let low = 9; for (let t = KILL; t < KILL + 60; t++) for (const [k, m] of draw(t)) if (/^shin/.test(k)) low = Math.min(low, new Vector3(0, -.42, 0).applyMatrix4(m).y);
  /* .42 m down the shin is where the sole of a flat boot is */ assert.ok(low > -.02, `a sole is ${low.toFixed(2)} m above the ground`);
  const two = mauling(false); two.frames.find(f => f.tick >= KILL + 20)!.exchanges = [{ tick: KILL + 20, from: 1, to: 0, bash: false, result: 'hit', pos: [0, .8, 1] }] as Exchange[];
  let was = 0, jump = 0; for (let t = KILL; t < KILL + 84; t++) { const feet = new Vector3(); driven(two, indexOf(two), { facing: 0 } as Duel, 0, t, feet); jump = Math.max(jump, Math.abs(feet.z - was)); was = feet.z; } assert.ok(jump < .08, `he jumps ${jump.toFixed(2)} m`); assert.equal(was, 0);
});

test('a paw drives him back by steps: a boot on the ground stays where it is, his chest comes forward over his knees, and he walks up to his mark again', () => {
  const draw = studio(mauling(false), true); for (let t = KILL - 40; t < KILL; t++) draw(t); const soles: Vector3[][] = [], lean: number[] = [];
  for (let t = KILL; t < KILL + 70; t++) { const all = draw(t), at = (k: string, y: number) => new Vector3(0, y, 0).applyMatrix4(all.get(k)!); soles.push(['shin', 'shin 2'].map(k => at(k, -.42))); const [hip, neck] = [at('torso', 0), at('torso', .5)]; lean.push(Math.atan2(neck.z - hip.z, neck.y - hip.y) * 57.3); }
  const back = Math.max(...[0, 1].map(i => soles[0][i].z - Math.min(...soles.map(q => q[i].z)))), home = Math.max(...[0, 1].map(i => Math.abs(soles[69][i].z - soles[0][i].z))); let slid = 0;
  for (let t = 24; t < 34; t++) for (const i of [0, 1]) slid = Math.max(slid, Math.abs(soles[t][i].z - soles[24][i].z));
  // on the way up again too one boot stands while the other is in the air
  let drags = 0; for (let t = 24; t < 62; t++) drags = Math.max(drags, Math.min(...[0, 1].map(i => Math.abs(soles[t][i].z - soles[t - 1][i].z)))); assert.ok(drags < .013, `both boots move ${(drags * 100).toFixed(1)} cm in one tick`);
  if (process.env.SHOW) console.log('back', back.toFixed(2), 'home', home.toFixed(2), 'slid', slid.toFixed(3), 'lean', lean.map(q => q.toFixed(0)).join());
  assert.ok(back > .45, `a boot goes back only ${back.toFixed(2)} m`); assert.ok(home < .2, `it is ${home.toFixed(2)} m off its mark afterwards`); assert.ok(slid < .03, `a boot slides ${slid.toFixed(2)} m between the steps`); assert.ok(Math.min(...lean.slice(12, 34)) > 10, `he leans back ${(-Math.min(...lean.slice(12, 34))).toFixed(0)} degrees`);
});

test('the paw throws his spear back with his arm, and it stands upright beside him again before the next one', () => {
  const draw = studio(mauling(false), true), way = (t: number) => { const m = draw(t).get('spear')!; return at(m, 1).sub(at(m)).normalize(); }; for (let t = KILL - 40; t < KILL - 1; t++) draw(t);
  const held = way(KILL - 1); let most = 0; for (let t = KILL; t < KILL + 30; t++) most = Math.max(most, held.angleTo(way(t)) * 57.3); for (let t = KILL + 30; t < KILL + 50; t++) draw(t); const rest = held.angleTo(way(KILL + 50)) * 57.3;
  if (process.env.SHOW) console.log('spear', most.toFixed(0), rest.toFixed(0)); assert.ok(most > 30, `it only tips ${most.toFixed(0)} degrees`); assert.ok(rest < 12, `it is still ${rest.toFixed(0)} degrees off`);
});

test('a knight brings his sword down on to the neck of a zombie bear, not over it, and pulls it free again', () => {
  const r = mauling(false), hit = { tick: KILL, from: 0, to: 1, bash: false, result: 'hit', pos: [0, 1, 1] }; r.bodies[0] = { ...r.bodies[0], id: 'knight-1', type: 'knight' };
  for (const f of r.frames) { const u = .55 + (f.tick - KILL) / 62; f.xf[STRIDE + 2] = Math.round(.98 * QP); f.xf[STRIDE + 8] = 0; f.xf[8] = Math.round((u > 0 && u < 1 ? ANIM.strike + u * .999 : 0) * QS / 2); f.exchanges = [{ ...hit, tick: KILL - 34, result: 'windup' }, hit].filter(e => e.tick > f.tick - 3 && e.tick <= f.tick) as Exchange[]; }
  // how high the blade is over the bear's neck, a metre ahead of him
  const draw = studio(r, true), over = (t: number) => { const m = draw(t).get('longsword')!, a = at(m, .1), b = at(m, 1.17); return a.y + (b.y - a.y) * Math.min(1, Math.max(0, (1 - a.z) / (b.z - a.z))); }; for (let t = KILL - 40; t < KILL - 12; t++) draw(t);
  const high = Math.max(...[-12, -9, -6].map(t => at(draw(KILL + t).get('longsword')!, 1.17).y)), hits = over(KILL), stays = over(KILL + 6); if (process.env.SHOW) console.log('sword', high.toFixed(2), hits.toFixed(2), stays.toFixed(2));
  assert.ok(high > 1.9, `it only comes from ${high.toFixed(2)} m`); assert.ok(hits < 1.2 && hits > .8, `it is ${hits.toFixed(2)} m up as it strikes`); assert.ok(stays < hits, 'it does not bite');
});

test('a paw drives him away from the bear and nowhere else, even as he turns to the next enemy in the middle of it', () => {
  const r = mauling(false), at = (facing: number, t: number) => { const feet = new Vector3(); driven(r, indexOf(r), { facing } as Duel, 0, t, feet); return feet; };
  for (const t of [KILL + 6, KILL + 20, KILL + 36]) { const a = at(0, t); assert.ok(a.z < -.1 && Math.abs(a.x) < .01, `${a.x.toFixed(2)}, ${a.z.toFixed(2)}`); const far = a.distanceTo(at(2.6, t)); assert.ok(far < .01, `turned round he jumps ${far.toFixed(2)} m`); }
});

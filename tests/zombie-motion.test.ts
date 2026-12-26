import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { newRecording } from '../src/game/recording.ts';
import { Painter } from '../src/game/view/painter.ts';
import { HP, J, LA, LH, LK, LX, LE, RA, RE, RH, RK, RX, TP, TY } from '../src/game/view/people.ts';
import { CLAWS, SWAYS } from '../src/game/view/zombie-data.ts';
import { claws, knocked, sways } from '../src/game/view/zombiePoses.ts';
import { ANIM, QP, QQ, QS, STRIDE } from '../src/sim/tune.ts';
import { D, yard } from './people.lab.ts';

const SEEDS = [.07, .23, .41, .58, .76, .91];
/** How far ahead of the hips, and how high above them, the wrist of one arm is. */
const hand = (right: boolean) => { const a = J[TP] + J[right ? RX : LX], b = a + J[right ? RE : LE], s = J[TP]; return { ahead: .45 * Math.sin(s) - .3 * Math.sin(a) - .3 * Math.sin(b), high: .45 * Math.cos(s) - .3 * Math.cos(a) - .3 * Math.cos(b) }; };

test('the claw of the dead is up beside the head before the blow and comes down on its man at .55', () => {
  for (const seed of SEEDS) for (const right of [true, false]) {
    const at = (p: number) => { sways(seed, 1, 1); claws(p, right, false, seed, 0); return { ...hand(right), lean: J[TP] }; };
    const all = Array.from({ length: 101 }, (_, i) => at(i / 100)), top = all.slice(15, 50).reduce((a, b) => b.high > a.high ? b : a), hit = all[55];
    assert.ok(top.high > .4, `${seed}: the hand gets ${top.high.toFixed(2)} m above the hips`);
    assert.ok(hit.lean - Math.min(...all.slice(20, 50).map(x => x.lean)) > .4, `${seed}: it does not fall on its man`);
    assert.ok(hit.ahead > Math.max(...all.map(x => x.ahead)) - .12, `${seed}: ${hit.ahead.toFixed(2)} m ahead at the blow, ${Math.max(...all.map(x => x.ahead)).toFixed(2)} at the most`);
  }
});

test('standing, the dead sway with flat feet, never two alike, and without a jump where the clip begins again', () => {
  SWAYS[0].forEach((x, c) => assert.ok(Math.abs(x - SWAYS[SWAYS.length - 1][c]) < 5, `column ${c} jumps`));
  const ways = SEEDS.map(seed => Array.from({ length: 60 }, (_, i) => { sways(seed, i / 6, 1); assert.ok(Math.abs(J[RH] + J[RK] + J[RA]) + Math.abs(J[LH] + J[LK] + J[LA]) < 1e-5); assert.ok(J[TP] > .1 && J[TP] + J[HP] > .5, `it does not hang its head: ${J[TP]} ${J[HP]}`); return J[TY]; }));
  for (const w of ways) assert.ok(Math.max(...w) - Math.min(...w) > .1, 'it stands like a statue');
  for (let i = 1; i < ways.length; i++) assert.ok(ways[i].some((x, k) => Math.abs(x - ways[0][k]) > .05), `${SEEDS[i]} sways just like ${SEEDS[0]}`);
  for (let c = 0; c < CLAWS[0].length; c++) assert.ok(Math.abs(CLAWS[0][c] - SWAYS[0][c]) < 5 && Math.abs(CLAWS[CLAWS.length - 1][c] - SWAYS[0][c]) < 5, `the claw does not begin and end as it stands, column ${c}`);
});

test('a blow knocks the dead round for half a second and leaves nothing behind', () => {
  const turned = (s: number, from = 1) => { J.fill(0); knocked(s, 1, from); return J[TY]; };
  assert.ok(Math.max(...[.05, .1, .15, .2].map(s => Math.abs(turned(s)))) > .25); assert.equal(turned(.5), 0); assert.equal(turned(-.01), 0);
  assert.ok(turned(.12) * turned(.12, -1) < 0, 'from either side it goes the other way');
});

/** One of the dead stands for a second and is then cut down. sign: 1 on its face, -1 on its back. */
function fall(id: string, sign: number) {
  const r = newRecording(1, D('timber', []), yard([])), painter = new Painter();
  r.bodies = [{ slot: 0, id, type: 'zombie', kind: 'unit', side: 'raid', parent: null, dims: [.27, .6, .27], born: 0, died: Infinity, frame: false, cut: [false, false] }] as never;
  for (let tick = 0; tick <= 260; tick += 3) {
    const s = Math.max(0, tick - 60) / 60, a = 1.55 * Math.min(1, .037 * (Math.exp(2.41 * s) - 1)) * sign, q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), a), xf = new Int16Array(STRIDE);
    [0, (.27 + .6 * Math.cos(a)) * QP, 0, q.x * QQ, q.y * QQ, q.z * QQ, q.w * QQ, 0, (tick >= 60 ? ANIM.down : 0) * QS / 2, (tick >= 60 ? 0 : 1) * QS].forEach((n, k) => { xf[k] = Math.round(n); }); r.frames.push({ tick, n: 1, xf });
  }
  Object.assign(r, { wounds: [{ tick: 60, id, part: 'body', how: 'cut', by: 'k', yaw: sign > 0 ? Math.PI : 0, pitch: 0, last: true }], events: [{ tick: 60, type: 'down', id, other: 'k', contacts: [], observed: '', inferred: 'cut', pos: [0, 0, 0] }] });
  const zombie = painter.people['actors'].zombie; zombie['binds'] = Array.from({ length: 14 }, () => new Matrix4());
  const joints = () => zombie['poses'].value.image.data as Float32Array, show = (tick: number, time = tick / 60) => { painter.paint({ tick, time, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null }); return joints().slice(0, 14 * 16); };
  return { painter, show };
}

test('the dead drop at once, touch the ground all the way down, and look the same after a jump in the replay', () => {
  for (const sign of [1, -1]) for (const id of ['a', 'zz']) {
    const { painter, show } = fall(id, sign), m = new Matrix4(), seen = new Map<number, Float32Array>(), at = (d: Float32Array, j: number, x = 0, y = 0, z = 0) => new Vector3(x, y, z).applyMatrix4(m.fromArray(d, j * 16)).y;
    for (let t = 1; t < 200; t++) {
      const d = show(t); if (t % 11 === 0) seen.set(t, d); if (t < 60 || t > 60 + 90) continue;
      // a boot on its toes has the ankle .15 m up
      const low = Math.min(at(d, 5) - .065, at(d, 9) - .065, at(d, 5, 0, -.42), at(d, 9, 0, -.42), at(d, 0) - .12, at(d, 0, 0, .42) - .12, at(d, 1) - .1);
      assert.ok(low < .16 && low > -.12, `${id} ${sign}: its lowest point is ${low.toFixed(2)} m up ${t - 60} ticks after the blow`);
      if (t === 60 + 36) assert.ok(at(d, 0) < .62, `${id} ${sign}: the hips are still ${at(d, 0).toFixed(2)} m up after .6 s`);
    }
    // (everybody who dies goes over from the way they stood in a quarter of a second, and after a jump into that the game has only a guess at it)
    for (const [t, d] of [...seen].reverse()) { const again = show(t, 500 + t * 3); again.forEach((x, i) => assert.ok(Math.abs(x - d[i]) < (t > 60 && t < 75 ? .07 : 1e-3), `${id} ${sign}: tick ${t} shows something else after a jump (joint ${i >> 4})`)); }
    painter.dispose();
  }
});

// What the dead do once they are down: nobody lying gets up for a moment, and nobody thrown up again snaps from one pose into another.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Quaternion, Vector3 } from 'three';
import { frameAt, newRecording, pose, POSE, type Recording } from '../src/game/recording.ts'; import { hurtled, steady, topples } from '../src/game/view/deaths.ts'; import { DOWN, unhorsed } from '../src/game/view/unhorsed.ts'; import { QP, QQ, STRIDE } from '../src/sim/tune.ts';
/** One body: how high its middle is and how far it leans towards +x at every second tick. */
function film(at: (tick: number) => [number, number], ticks = 140): Recording {
  const r = newRecording(1, { version: 2, seed: 1, pieces: [], fastenings: [], units: [] } as never, { units: [] } as never); r.bodies[0] = { slot: 0, id: 'x', kind: 'unit', type: 'zombie', dims: [.28, .57, .28], born: 0, died: Infinity } as never;
  for (let tick = 0; tick <= ticks; tick += 2) { const [y, lean] = at(tick), xf = new Int16Array(STRIDE); xf[1] = Math.round(y * QP); xf[5] = Math.round(-Math.sin(lean / 2) * QQ); xf[6] = Math.round(Math.cos(lean / 2) * QQ); r.frames.push({ tick, n: 1, xf } as never); }
  return r;
}
test('whoever leans one way and falls the other is not swung over on his feet', () => {
  const lean = (t: number) => t < 50 ? .55 * Math.sin(t / 50 * Math.PI) : -1.55 * Math.min(1, (t - 50) / 50), r = film(t => [.85 * Math.cos(lean(t) * .8), lean(t)]), up = new Vector3(), was = new Vector3(); let biggest = 0;
  for (let t = 0; t <= 130; t++) { const l = lean(t), q = new Quaternion(0, 0, -Math.sin(l / 2), Math.cos(l / 2)); steady(r, 0, 0, t, q); topples(r, 0, 0, q, t / 60, .3, .85); up.set(0, 1, 0).applyQuaternion(q); if (t) biggest = Math.max(biggest, up.angleTo(was)); was.copy(up); }
  assert.ok(biggest < .35, `he swings ${biggest.toFixed(2)} in one tick`);
});
test('it is known when the dead are off the ground, and when they are back on it', () => {
  const r = film(t => [t < 40 ? .3 : t < 100 ? .3 + 5 * (t - 40) / 60 - 5 * ((t - 40) / 60) ** 2 : .3, 1.5]);
  assert.equal(hurtled(r, 0, 0, 30), undefined); assert.ok(hurtled(r, 0, 0, 60)); assert.equal(hurtled(r, 0, 0, 70)!.landed, undefined, 'the top of the way up is not the ground'); const down = hurtled(r, 0, 0, 130)!; assert.ok(down.landed! >= 100 && down.landed! < 108); assert.ok(Math.abs(down.high - .3) < .01);
  assert.equal(hurtled(r, 0, 0, 30), undefined, 'a rewind shows the same'); assert.equal(hurtled(film(() => [.85, 0]), 0, 0, 130), undefined);
});
test('a rider who has been thrown lies where he fell, whatever his horse does next', () => {
  // the horse goes on over him from one side to the other, once he is on the ground
  const r = newRecording(1, { version: 2, seed: 1, pieces: [], fastenings: [], units: [] } as never, { units: [] } as never), put = (slot: number, type: string, dims: number[]) => { r.bodies[slot] = { slot, id: type, kind: 'unit', type, dims, born: 0, died: Infinity } as never; }; put(0, 'mountedArcher', [.25, .6, .25]); put(1, 'bayHorse', [.35, .4, .9]);
  for (let tick = 0; tick <= 140; tick += 2) {
    const n = Math.max(0, tick - 10), lean = 1.57 * Math.min(1, n / 30), xf = new Int16Array(STRIDE * 2), at = [[.9 * Math.min(1, n / 30), Math.max(.25, 1.9 - 4.9 * (n / 60) ** 2), 0], [2.4 * Math.min(1, Math.max(0, n - 40) / 30), .75, 0]];
    at.forEach((p, i) => { p.forEach((v, k) => { xf[i * STRIDE + k] = Math.round(v * QP); }); xf[i * STRIDE + 5] = i ? 0 : Math.round(-Math.sin(lean / 2) * QQ); xf[i * STRIDE + 6] = i ? QQ : Math.round(Math.cos(lean / 2) * QQ); }); r.frames.push({ tick, n: 2, xf } as never);
  }
  const a = new Float32Array(POSE), was = new Vector3(), at = new Vector3(); let far = 0;
  for (let t = 10; t <= 130; t++) { pose(r, 0, t, frameAt(r, t), a); const q = new Quaternion(a[3], a[4], a[5], a[6]); assert.ok(unhorsed(r, r.bodies[0]!, 10, t, a, at, q, .85)); const middle = at.clone().add(new Vector3(0, .85, 0).applyQuaternion(q)); if (t > 10 + DOWN + 6) far = Math.max(far, Math.hypot(middle.x - was.x, middle.z - was.z)); was.copy(middle); }
  assert.ok(far < .03, `lying on the ground he slides ${far.toFixed(2)} m in one tick`);
});

// Things to do on the title screen besides choosing a mode: pull the bell, look around, and find what is hidden.
import * as T from 'three';
import type { Dressing } from './towerArt.ts';

export interface Swing { a: number; v: number }
/** Moves a hanging weight on by dt seconds and counts how often it swung far enough to strike. */
export function sway(p: Swing, dt: number, strike = 0.17) {
  let struck = 0; const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
  for (let i = 0; i < n; i++) { const was = p.v; p.v += (-11.6 * Math.sin(p.a) - 0.36 * p.v) * h; p.a += p.v * h; if (was * p.v < 0 && Math.abs(p.a) > strike) struck++; }
  return struck;
}
const clamp = T.MathUtils.clamp;
/** How far round and up the view may go before it runs out of scenery. */
export const TURN = 1.05, LOW = -0.05, HIGH = 0.5;
export const DOZEN = 12;

export interface Voice { toll: (loud: number) => void; say: (text: string) => void; still: () => boolean }
interface Toy { hit: T.Object3D; grab?: Swing; tap: () => void }
type Hold = { x: number; y: number; far: number; toy: Toy | null; a: number; yaw: number; tilt: number; last: number; at: number; v: number };

export function toys(scene: T.Scene, cam: T.PerspectiveCamera, canvas: HTMLCanvasElement, top: number, art: Dressing, voice: Voice) {
  const list: Toy[] = [], ray = new T.Raycaster(), bell: Swing = { a: 0, v: 0 }, load: Swing = { a: 0, v: 0 }, view = { yaw: 0, tilt: 0 }, want = { yaw: 0, tilt: 0 };
  let hold: Hold | null = null, tolls = 0, night = false, flown = -99, clock = 0;
  const box = new T.BoxGeometry(1, 1, 1), skin = new T.MeshBasicMaterial({ color: '#241f26', side: T.DoubleSide }), wing = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.13, 0, 0, -0.16, 0.5, 0, -0.06], 3));
  const spot = (x: number, y: number, z: number, w: number, h: number, d: number, tap: () => void, grab?: Swing) => { const hit = new T.Mesh(box); hit.visible = false; hit.position.set(x, y, z); hit.scale.set(w, h, d); hit.updateMatrixWorld(); scene.add(hit); list.push({ hit, tap, grab }); };

  // a flock that roosts in the roof until the bell gets loud
  const birds = Array.from({ length: 11 }, (_, i) => { const o = new T.Group(), wings = [1, -1].map(s => { const w = new T.Mesh(wing, skin); w.scale.x = s; o.add(w); return w; }); o.visible = false; scene.add(o); return { o, wings, i }; });
  const toll = (loud: number) => {
    voice.toll(loud); tolls++;
    if (loud > 0.3 && clock - flown > 9 && !voice.still()) flown = clock;
    if (tolls % DOZEN === 0) { night = !night; art.night(night); voice.say(night ? 'Twelve bells. Night falls on the tower.' : 'Twelve more. Morning is on its way.'); }
  };
  const ring = (push = 3.7) => { if (voice.still()) toll(0.45); else bell.v -= push; };
  spot(0, top + 2.5, 0, 2.3, 2.5, 2.2, ring, bell);
  spot(4.6, 2.5, 1.9, 0.9, 1.9, 0.9, () => { if (!voice.still()) load.v += 2.4; }, load);
  for (const [x, y, z, w, h, d, tap] of art.secrets(voice.say)) spot(x, y, z, w, h, d, tap);

  const find = (x: number, y: number) => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), cam); const got = ray.intersectObjects(list.map(q => q.hit), false)[0]; return got ? list.find(q => q.hit === got.object)! : null; };
  return {
    bell, load, view, ring,
    /** What the pointer is over: something to pull, something to press, or nothing. */
    over: (x: number, y: number) => { const q = find(x, y); return q ? (q.grab ? 'pull' : 'press') : null; },
    press: (x: number, y: number, sign: boolean) => { const toy = sign ? null : find(x, y); hold = { x, y, far: 0, toy, a: toy?.grab?.a ?? 0, yaw: want.yaw, tilt: want.tilt, last: 0, at: performance.now(), v: 0 }; },
    /** True once a press has turned into a drag, so the sign under it is not chosen. */
    drag: (x: number, y: number) => {
      if (!hold) return false; const dx = x - hold.x, dy = y - hold.y; hold.far = Math.max(hold.far, Math.hypot(dx, dy)); if (hold.far < 7) return false;
      const g = hold.toy?.grab;
      if (!g) { want.yaw = clamp(hold.yaw + dx * 0.0052, -TURN, TURN); want.tilt = clamp(hold.tilt + dy * 0.003, LOW, HIGH); return true; }
      if (voice.still()) return true;
      const now = performance.now(), a = clamp(hold.a + (g === load ? dx : -(dy + dx)) * 0.008, -1.15, 1.15), dt = Math.max(0.008, (now - hold.at) / 1000);
      hold.v = T.MathUtils.lerp(hold.v, (a - g.a) / dt, 0.5); hold.at = now; g.a = a; g.v = 0; return true;
    },
    release: () => {
      const q = hold; hold = null; if (!q) return false;
      if (q.far < 7) q.toy?.tap(); else if (q.toy?.grab) { if (voice.still()) q.toy.tap(); else q.toy.grab.v = performance.now() - q.at > 120 ? 0 : clamp(q.v, -4.5, 4.5); }
      return q.far >= 7;
    },
    drop: () => { hold = null; },
    turned: () => Math.abs(want.yaw) + Math.abs(want.tilt) > 0.02,
    face: () => { want.yaw = want.tilt = 0; },
    tick: (dt: number, t: number) => {
      clock = t; const ease = voice.still() ? 1 : 1 - Math.exp(-dt * 9); view.yaw += (want.yaw - view.yaw) * ease; view.tilt += (want.tilt - view.tilt) * ease;
      if (voice.still()) { bell.a = bell.v = load.a = load.v = 0; }
      else { if (hold?.toy?.grab !== bell && sway(bell, dt)) toll(clamp(0.16 + Math.abs(bell.a) * 0.5, 0.2, 0.62)); if (hold?.toy?.grab !== load) sway(load, dt); }
      const age = t - flown;
      for (const { o, wings, i } of birds) {
        const s = age - i * 0.13; o.visible = s > 0 && s < 8 && !voice.still(); if (!o.visible) continue;
        const turn = i * 2.4 + s * (0.75 + (i % 3) * 0.12), r = 1.4 + s * 1.5, flap = Math.sin(s * 15 + i) * (0.75 - 0.3 * Math.sin(s * 1.3 + i));
        o.position.set(Math.cos(turn) * r, top + 2.6 + s * 0.75 + Math.sin(i * 5 + s) * 0.5, Math.sin(turn) * r * 0.8); o.rotation.y = -turn; wings[0].rotation.z = flap; wings[1].rotation.z = -flap;
      }
    },
    dispose: () => { box.dispose(); skin.dispose(); wing.dispose(); },
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { falls, JOINTS, type Fall } from '../src/game/view/ragdoll.ts';

const at = (name: typeof JOINTS[number]) => JOINTS.indexOf(name), flat = () => 0;
interface Stand { /** hips' height */ hips?: number; lean?: number; tilt?: number; /** how far each thigh goes forward, and how far each knee is bent: right, left */ thigh?: [number, number]; knee?: [number, number]; /** each arm: forward, out, and the bend of its elbow */ armR?: [number, number, number]; armL?: [number, number, number]; yaw?: number; scale?: number; wide?: number }
/** A man looking along +z, his right hand on the side of -x. */
export function man(o: Stand = {}): Float32Array {
  const { lean = 0, tilt = 0, thigh = [0, 0], knee = [.06, .06], armR = [.15, .12, .3], armL = [.1, .12, .3], yaw = 0, scale = 1, wide = .06 } = o, p: number[][] = [];
  const trunk = (x: number, y: number, z: number) => { const a = x * Math.cos(tilt) - y * Math.sin(tilt), b = x * Math.sin(tilt) + y * Math.cos(tilt); return [a, b * Math.cos(lean) - z * Math.sin(lean), b * Math.sin(lean) + z * Math.cos(lean)]; };
  const add = (a: number[], b: number[]) => a.map((c, i) => c + b[i]);
  p[at('pelvis')] = [0, 0, 0]; p[at('chest')] = trunk(0, .3, 0); p[at('neck')] = trunk(0, .58, .01);
  for (const [side, tail, i, arm] of [[-1, 'R', 0, armR], [1, 'L', 1, armL]] as const) {
    const h = p[at(`hip${tail}`)] = trunk(side * .105, .01, 0), k = p[at(`knee${tail}`)] = add(h, [side * .41 * Math.sin(wide), -.41 * Math.cos(thigh[i]) * Math.cos(wide), .41 * Math.sin(thigh[i])]), b = thigh[i] - knee[i];
    p[at(`ankle${tail}`)] = add(k, [0, -.333 * Math.cos(b), .333 * Math.sin(b)]);
    const [ahead, out, bend] = arm, s = p[at(`shoulder${tail}`)] = trunk(side * .2, .48, 0), e = p[at(`elbow${tail}`)] = add(s, trunk(side * .27 * Math.sin(out), -.27 * Math.cos(ahead) * Math.cos(out), .27 * Math.sin(ahead) * Math.cos(out)));
    p[at(`hand${tail}`)] = add(e, trunk(side * .255 * Math.sin(out) * Math.cos(bend), -.255 * Math.cos(ahead + bend), .255 * Math.sin(ahead + bend)));
  }
  const low = Math.min(p[at('ankleR')][1], p[at('ankleL')][1]), up = o.hips ?? .107 - low;
  return Float32Array.from(p.flatMap(([x, y, z]) => [x * Math.cos(yaw) + z * Math.sin(yaw), y + up, z * Math.cos(yaw) - x * Math.sin(yaw)].map(c => c * scale)));
}
const fall = (o: Stand & { go?: number[]; turns?: number; ground?: Fall['ground']; from?: Stand } & Partial<Pick<Fall, 'push' | 'at' | 'solids'>> = {}): Fall => {
  const now = man(o), before = o.from ? man({ ...o, ...o.from }) : now.slice(), ground = o.ground ?? flat, go = o.go ?? [0, 0, 0]; for (let i = 0; i < 45; i++) before[i] -= go[i % 3] / 60;
  // on a slope he stands on whichever foot comes first
  const up = Math.max(...['ankleR', 'ankleL'].map(n => { const i = at(n as 'ankleR') * 3; return ground(now[i], now[i + 2]) + .107 * (o.scale ?? 1) - now[i + 1]; })); if (o.hips === undefined) for (let i = 1; i < 45; i += 3) { now[i] += up; before[i] += up; }
  return { now, before, scale: o.scale ?? 1, push: o.push ?? [0, 0, 0], at: o.at ?? at('neck'), ground, solids: o.solids ?? [] };
};
export const STARTS: Record<string, Fall> = {
  'stands, struck from his left': fall({ push: [-2, 0, .3] }),
  'stands, nothing pushes him': fall({}),
  'stands, struck from in front': fall({ push: [.3, 0, -2.2], scale: 1.06 }),
  'mid step forward': fall({ thigh: [.45, -.3], knee: [.25, .45], lean: .12, go: [0, 0, 1.4], push: [1.6, 0, 0] }),
  'axe up over his head': fall({ armR: [2.7, .1, .9], armL: [2.6, .1, 1], lean: -.12, thigh: [-.15, .35], knee: [.1, .4], push: [1.8, 0, -.6] }),
  'mid axe swing': fall({ armR: [1.5, .1, .4], armL: [1.35, .1, .7], from: { armR: [1.7, .1, .5], armL: [1.55, .1, .8] }, lean: .3, thigh: [-.25, .5], knee: [.2, .6], go: [0, -.1, .9], push: [-1.8, .2, .4] }),
  'leans back, arm up': fall({ lean: -.4, armL: [1.9, .3, 1.4], thigh: [.35, -.15], knee: [.5, .2], go: [0, 0, -.6], push: [2.2, 0, -.8] }),
  'leans far forward': fall({ lean: .8, thigh: [.6, .1], knee: [.6, .3], armR: [.9, .1, .3], armL: [.8, .1, .3], push: [-1.2, 0, .8] }),
  crouches: fall({ lean: .5, thigh: [1.35, 1.1], knee: [1.9, 1.9], push: [1.5, 0, 0] }),
  'on a slope': fall({ ground: (x, z) => .32 * x + .15 * z, thigh: [.1, .25], knee: [.2, .6], push: [-1.6, 0, .4] }),
  'against a wall': fall({ push: [1.8, 0, -1.2], solids: [{ c: [0, 1, -.65], h: [2, 1, .5] }] }),
  'beside a low block': fall({ push: [-2.2, 0, .5], solids: [{ c: [-.75, .15, .1], h: [.25, .15, .4] }] }),
  'runs, turned round': fall({ yaw: 2.2, thigh: [.7, -.5], knee: [.7, 1.1], lean: .25, armR: [-.6, .15, 1.2], armL: [.7, .15, 1.2], go: [2.6, 0, -1.9], push: [.8, 0, 1.5], scale: 1.1 }),
  'tilted, one leg out': fall({ tilt: .3, wide: .3, knee: [.3, .1], push: [-1, 0, -1] }),
};
const BONES = [['pelvis', 'chest'], ['chest', 'neck'], ['pelvis', 'neck'], ['shoulderR', 'shoulderL'], ['hipR', 'hipL'], ['pelvis', 'hipR'], ['neck', 'shoulderR'], ['neck', 'shoulderL'], ...['R', 'L'].flatMap(s => [['shoulder', 'elbow'], ['elbow', 'hand'], ['hip', 'knee'], ['knee', 'ankle'], ['shoulder', 'hip']].map(b => b.map(j => j + s)))].map(b => b.map(j => at(j as 'neck') * 3));
const far = (p: Float32Array, a: number, q: Float32Array, b: number) => Math.hypot(p[a] - q[b], p[a + 1] - q[b + 1], p[a + 2] - q[b + 2]);
const flex = (p: Float32Array, a: number, b: number, c: number) => { const u = far(p, a, p, b), l = far(p, b, p, c), d = far(p, a, p, c); return Math.PI - Math.acos(Math.max(-1, Math.min(1, (u * u + l * l - d * d) / 2 / u / l))); };

/** How high his hips are over what is under them: the ground, or a low block he has come down across, as far out as half his hips are wide, joint and flesh. */
const high = (f: Fall, p: Float32Array) => p[1] - Math.max(f.ground(p[0], p[2]), ...f.solids.filter(({ c, h }) => Math.abs(p[0] - c[0]) < h[0] + .195 * f.scale && Math.abs(p[2] - c[2]) < h[2] + .195 * f.scale && c[1] + h[1] < p[1]).map(({ c, h }) => c[1] + h[1]));
for (const [name, f] of Object.entries(STARTS)) test(`a body goes down as one: ${name}`, () => {
  const all = falls(f, 170); assert.equal(all.length, 171); assert.deepEqual(all[0], f.now);
  let fastest = 0, hips = 0; all.forEach((p, t) => {
    for (const [a, b] of BONES) { const l = far(f.now, a, f.now, b), d = far(p, a, p, b); assert.ok(Math.abs(d / l - 1) < .01, `${JOINTS[a / 3]} to ${JOINTS[b / 3]} at ${t}: ${l} became ${d}`); }
    for (let i = 0; i < 45; i += 3) {
      const under = p[i + 1] - f.ground(p[i], p[i + 2]); assert.ok(under > -.01, `${JOINTS[i / 3]} is ${under} in the ground at ${t}`); if (t) fastest = Math.max(fastest, far(p, i, all[t - 1], i) * 60);
      for (const { c, h } of f.solids) assert.ok(Math.max(...[0, 1, 2].map(k => Math.abs(p[i + k] - c[k]) - h[k])) > -.01, `${JOINTS[i / 3]} is in a wall at ${t}`);
    }
    // however he lies, his hips are no higher than he is wide
    if (!hips && high(f, p) < .26 * f.scale) hips = t;
  });
  assert.ok(fastest < 8, `fastest joint ${fastest}`); assert.ok(hips >= 30 && hips <= 75, `hips down at ${hips}`);
  for (const p of all.slice(hips + 12)) assert.ok(high(f, p) < .32 * f.scale, 'he gets up again');
  for (let t = 151; t <= 170; t++) for (let i = 0; i < 45; i += 3) assert.ok(far(all[t], i, all[150], i) < .0005, `${JOINTS[i / 3]} still moves at ${t}`);
  assert.deepEqual(falls(f, 170), all); assert.deepEqual(falls(f, 60), all.slice(0, 61));
});
test('he stands for a beat before his knees give', () => {
  const f = STARTS['stands, struck from his left'], all = falls(f, 60), knee = (t: number) => Math.max(...['R', 'L'].map(s => flex(all[t], at(`hip${s}` as 'hipR') * 3, at(`knee${s}` as 'kneeR') * 3, at(`ankle${s}` as 'ankleR') * 3)));
  assert.ok(all[5][1] > f.now[1] - .02 && knee(5) < .25); assert.ok(Math.max(...Array.from({ length: 30 }, (_, i) => knee(12 + i))) > 1);
});
test('no knee folds forward', () => {
  for (const [name, f] of Object.entries(STARTS)) falls(f, 150).forEach((p, t) => {
    if (t < 45) return; /* by then nothing is left of how oddly he stood */ const v = (a: string, b: string) => [0, 1, 2].map(c => p[at(b as 'neck') * 3 + c] - p[at(a as 'neck') * 3 + c]), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const up = v('pelvis', 'neck'), l = v('hipR', 'hipL'), n = [l[1] * up[2] - l[2] * up[1], l[2] * up[0] - l[0] * up[2], l[0] * up[1] - l[1] * up[0]], size = Math.hypot(...n);
    // the shin against the thigh, along the front of the thigh: his own front, carried round with it
    for (const s of ['R', 'L']) { const d = v(`hip${s}`, `knee${s}`), w = v(`knee${s}`, `ankle${s}`), long = Math.hypot(...d), u = d.map(c => c / long), F = n.map(c => c / size), D = up.map(c => -c / Math.hypot(...up)), cos = 1 + dot(D, u); if (cos < .5) continue; const k = dot(F, u) / cos, ahead = F.map((c, i) => c - k * (D[i] + u[i])); assert.ok(dot(w, ahead) / Math.hypot(...w) < .12, `${name}: knee ${s} at ${t} goes ${dot(w, ahead) / Math.hypot(...w)} forward`); }
  });
});

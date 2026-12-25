import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { faller, falls, JOINTS, type Fall } from '../src/game/view/ragdoll.ts';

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
/** How axemen stood when their heads came off in the game: x, y, z of each joint in millimetres, and how far off each was a tick before. */
const real = (now: number[], back: number[], push: [number, number, number], scale: number): Fall => ({ now: Float32Array.from(now, v => v / 1000), before: Float32Array.from(now, (v, i) => (v + back[i]) / 1000), scale, push, at: at('neck'), ground: flat, solids: [] });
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
  'in front of a low step': fall({ push: [-1, 0, -1.4], ground: (_, z) => z < -.35 ? .4 : 0 }),
  'in front of a block as high as his knees': fall({ push: [-1, 0, -1.4], solids: [{ c: [0, .2, -.95], h: [2, .2, .6] }] }),
  'beside a block as high as his knees': fall({ push: [-2, 0, 0], solids: [{ c: [-.9, .2, 0], h: [.6, .2, 2] }] }),
  'the staged clip, stepping in': real([0, 802, 0, -64, 1178, -86, -84, 1304, -139, -340, 1228, -78, -448, 967, -27, -291, 1066, 170, 186, 1312, -106, 392, 1159, 21, 307, 1234, 266, -95, 805, 58, -158, 378, 11, -279, 104, -177, 92, 820, -61, 280, 567, 238, 254, 227, 145], [7, -6, 17, 10, -2, 31, 11, 0, 38, 12, -2, 42, 19, -5, 41, 30, -20, 40, 12, -7, 33, 4, -20, 28, 12, -52, 39, 7, -6, 19, 1, -3, 3, 0, 0, 0, 6, -6, 17, 1, -15, 12, 7, -20, 32], [-1.15, 0, -0.55], 1.06),
  'a battle, bent back over one leg': real([0, 847, 0, 94, 1262, 74, 142, 1401, 115, 356, 1317, -81, 433, 1029, -187, 177, 1138, -295, -137, 1409, 227, -404, 1241, 214, -452, 1324, -68, 102, 850, -69, 25, 401, 80, 54, 115, 342, -98, 867, 72, -279, 575, -262, -176, 251, -72], [-20, -1, -3, -28, 3, -16, -33, 6, -23, -36, 3, -26, -42, 0, -22, -52, -16, -13, -30, -1, -17, -20, -17, -17, -35, -53, -23, -21, -1, -4, -9, -2, -1, 0, 0, 0, -20, -2, -2, -22, -5, 1, -36, -22, -23], [1.04, 0, -0.74], 1.1697),
  'a battle, both feet behind him': real([0, 901, 0, -67, 1316, 97, -117, 1454, 135, 31, 1370, 385, 119, 1083, 482, 277, 1191, 253, -170, 1462, -160, -103, 1294, -419, 184, 1377, -409, 96, 904, 77, 188, 465, -93, -14, 251, 162, -97, 920, -73, 37, 479, -205, -19, 115, -80], [17, 2, -12, 29, 6, -20, 37, 9, -23, 41, 6, -25, 38, 3, -33, 32, -13, -43, 31, 2, -22, 29, -13, -12, 36, -49, -24, 18, 2, -13, 33, 3, -6, 49, -22, -16, 16, 2, -11, 7, -3, -5, 0, 0, 0], [-0.25, 0, 1.25], 1.1697),
  'a battle, one leg far out in front': real([0, 794, 0, 67, 1209, 97, 83, 1347, 157, 371, 1263, 117, 494, 976, 73, 343, 1084, -161, -210, 1356, 93, -423, 1187, -69, -304, 1270, -329, 104, 797, -66, 183, 358, 111, 304, 115, 390, -101, 814, 69, -256, 640, -351, -276, 251, -359], [-3, -17, -20, -6, -13, -35, -6, -9, -42, -7, -12, -47, -14, -15, -48, -27, -31, -46, -7, -17, -38, 1, -32, -31, -7, -67, -44, -3, -16, -21, -2, -10, -7, 0, 0, 0, -2, -17, -20, 0, -23, -17, 0, -22, -35], [1.0, 0, 0.8], 1.1697),
  'a battle, down on one knee': real([0, 848, 0, 37, 1263, 114, 57, 1401, 173, 341, 1317, 111, 461, 1030, 57, 292, 1138, -164, -240, 1409, 131, -465, 1241, -13, -366, 1324, -282, 123, 851, 7, 129, 392, 148, 139, 115, 421, -122, 867, -3, -288, 590, -357, -200, 251, -186], [-18, -8, -10, -18, -4, -25, -17, 0, -33, -19, -3, -38, -27, -7, -37, -38, -22, -35, -19, -7, -27, -10, -23, -22, -19, -58, -34, -18, -8, -11, -7, -4, -4, 0, 0, 0, -18, -7, -9, -23, -2, -12, -42, -22, -50], [1.23, 0, -0.32], 1.1697),
  'a battle, twisted': real([0, 893, 0, 2, 1308, 120, 13, 1447, 181, 303, 1363, 163, 429, 1075, 129, 297, 1184, -116, -274, 1455, 94, -474, 1287, -83, -335, 1370, -334, 109, 896, 57, 79, 420, 105, 55, 115, 345, -110, 913, -53, -141, 537, -348, -214, 251, -94], [-20, 0, -7, -15, 4, -21, -14, 7, -29, -14, 4, -33, -22, 1, -35, -34, -15, -34, -16, 0, -24, -8, -16, -17, -15, -51, -30, -19, 1, -8, -8, 1, 0, 0, 0, 0, -20, 0, -5, -29, -1, -4, -35, -22, -32], [1.16, 0, -0.53], 1.1697),
};
// His hips are one piece and his ribs another; between the two his waist bends.
const BONES = [['chest', 'neck'], ['chest', 'shoulderR'], ['chest', 'shoulderL'], ['hipR', 'hipL'], ['pelvis', 'hipL'], ['shoulderR', 'shoulderL'], ['pelvis', 'hipR'], ['neck', 'shoulderR'], ['neck', 'shoulderL'], ...['R', 'L'].flatMap(s => [['shoulder', 'elbow'], ['elbow', 'hand'], ['hip', 'knee'], ['knee', 'ankle']].map(b => b.map(j => j + s)))].map(b => b.map(j => at(j as 'neck') * 3));
const far = (p: Float32Array, a: number, q: Float32Array, b: number) => Math.hypot(p[a] - q[b], p[a + 1] - q[b + 1], p[a + 2] - q[b + 2]);
const flex = (p: Float32Array, a: number, b: number, c: number) => { const u = far(p, a, p, b), l = far(p, b, p, c), d = far(p, a, p, c); return Math.PI - Math.acos(Math.max(-1, Math.min(1, (u * u + l * l - d * d) / 2 / u / l))); };

/** How far his back is bent: between hips and waist, and waist and neck. The waist is on the line of the ribs, a third of the way down from the chest. */
const bend = (f: Fall, p: Float32Array) => { const P = at('pelvis') * 3, C = at('chest') * 3, N = at('neck') * 3, k = .35 * far(f.now, C, f.now, P) / far(f.now, C, f.now, N), w = [0, 1, 2].map(c => p[C + c] - (p[N + c] - p[C + c]) * k), a = w.map((v, c) => v - p[P + c]), b = w.map((v, c) => p[N + c] - v); return Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b))); };
/** How far a joint is from the nearest thing it could rest on: the ground, a block, or another part of him. */
const rests = (f: Fall, p: Float32Array, j: number) => {
  const q = [0, 1, 2].map(c => p[j * 3 + c]), limbs = [[0, 1], [1, 2], [3, 6], [9, 12], [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14]].filter(([a, b]) => a !== j && b !== j);
  return Math.min(q[1] - f.ground(q[0], q[2]), ...f.solids.map(({ c, h }) => Math.hypot(...q.map((v, i) => Math.max(0, Math.abs(v - c[i]) - h[i])))), ...limbs.map(([a, b]) => { const u = [0, 1, 2].map(c => p[b * 3 + c] - p[a * 3 + c]), t = Math.max(0, Math.min(1, u.reduce((n, v, c) => n + v * (q[c] - p[a * 3 + c]), 0) / u.reduce((n, v) => n + v * v, 0))); return Math.hypot(...u.map((v, c) => p[a * 3 + c] + v * t - q[c])); }));
};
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
  const bent = all.map(p => bend(f, p)), most = Math.max(...bent); assert.ok(most < Math.max(1.1, bent[0] + .1), `his back is bent by ${most}`);
  // the blow does not lift him, and he comes down where he stood
  const lift = Math.max(...all.map(p => p[1])) - f.now[1], away = Math.max(...all.map(p => Math.hypot(p[0] - f.now[0], p[2] - f.now[2]))); assert.ok(lift < .04, `his hips go up by ${lift}`); assert.ok(away < .65 * f.scale, `his hips go ${away} away`);
  for (const j of ['handR', 'handL', 'ankleR', 'ankleL'] as const) assert.ok(rests(f, all[170], at(j)) < .22 * f.scale, `${j} hangs ${rests(f, all[170], at(j))} off anything`);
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
test('worked out a few ticks at a time it is the same fall', () => {
  for (const f of [STARTS['mid axe swing'], STARTS['in front of a low step'], STARTS['the staged clip, stepping in']]) {
    const all = falls(f, 150), one = faller(f), few = faller(f); one.to(150); for (let t = 0, n = 1; t < 150; n = n % 7 + 1) { t = Math.min(150, t + n); few.to(t); assert.equal(few.all.length, t + 1); few.to(t - 1); assert.equal(few.all.length, t + 1); }
    assert.deepEqual(few.all, all); assert.deepEqual(few.turns, one.turns);
  }
});
test('the turns it gives are how his hips and his ribs have turned', () => {
  const f = STARTS['mid axe swing'], way = faller(f), v = (p: Float32Array, a: string, b: string) => new Vector3(...[0, 1, 2].map(c => p[at(b as 'neck') * 3 + c] - p[at(a as 'neck') * 3 + c]) as [number, number, number]); way.to(150);
  way.turns.forEach((q, t) => { for (const [i, a, b] of [[0, 'hipR', 'hipL'], [4, 'shoulderR', 'shoulderL'], [4, 'chest', 'neck']] as const) { const off = v(f.now, a, b).applyQuaternion(new Quaternion().fromArray(q, i)).distanceTo(v(way.all[t], a, b)); assert.ok(off < .002, `${a} to ${b} at ${t} is off by ${off}`); } });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { dropper, faller, falls, JOINTS, type Drop, type Fall } from '../src/game/view/ragdoll.ts';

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
  'a battle, crouching with both legs under him': real([0, 544, 0, 74, 970, 0, 119, 1115, 7, 226, 1003, 267, 150, 739, 423, 313, 678, 180, 54, 1115, -282, 43, 899, -512, 323, 938, -416, 98, 547, 75, 180, 130, -147, -40, 189, 169, -96, 564, -75, 152, 285, -376, -30, 115, -77], [12, 1, -9, 18, 0, -19, 21, -1, -24, 26, 2, -25, 29, 2, -22, 20, 1, -28, 16, -2, -22, 27, -4, -20, 25, 7, -22, 12, 2, -10, 59, 18, -17, 54, -1, -17, 11, 1, -9, 4, -11, -3, 0, 0, 0], [-0.28, 0, 0.53], 1.17),
  'a battle, crouching, struck low': real([0, 544, 0, 70, 970, -22, 116, 1115, -28, 291, 1003, 191, 262, 739, 362, 350, 678, 83, -29, 1115, -288, -103, 899, -505, 192, 937, -492, 117, 547, 39, 136, 130, -198, 22, 189, 170, -115, 564, -40, 32, 286, -402, -44, 115, -60], [9, 1, -11, 12, 0, -23, 14, -1, -28, 19, 2, -31, 22, 2, -29, 12, 1, -32, 10, -2, -25, 20, -4, -26, 19, 7, -28, 10, 2, -12, 51, 16, -29, 47, -1, -28, 9, 1, -11, 4, -10, -4, 0, 0, 0], [-0.15, 0, 0.58], 1.17),
  'a battle, stepping round him': real([0, 795, 0, 71, 1162, 78, 101, 1285, 125, 332, 1208, 11, 425, 952, -52, 231, 1039, -210, -163, 1293, 152, -388, 1146, 78, -357, 1226, -172, 95, 797, -55, 114, 373, -44, 235, 102, 130, -91, 812, 57, -302, 520, -167, -231, 228, 3], [-14, -2, -11, -19, 2, -24, -21, 5, -31, -23, 3, -33, -26, 0, -28, -35, -14, -23, -21, 0, -26, -14, -10, -24, -20, -31, -31, -15, -1, -13, -2, 0, 2, 0, 0, 0, -14, -2, -11, -17, 8, -21, -29, -5, -40], [0.59, 0, 0.12], 1.04),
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
  assert.ok(fastest < 8, `fastest joint ${fastest}`); assert.ok(hips >= 14 && hips <= 45, `hips down at ${hips}`);
  for (const p of all.slice(hips + 12)) assert.ok(high(f, p) < .32 * f.scale, 'he gets up again');
  for (let t = 151; t <= 170; t++) for (let i = 0; i < 45; i += 3) assert.ok(far(all[t], i, all[150], i) < .0005, `${JOINTS[i / 3]} still moves at ${t}`);
  assert.deepEqual(falls(f, 170), all); assert.deepEqual(falls(f, 60), all.slice(0, 61));
});
const REAL = Object.entries(STARTS).filter(([name]) => /battle|staged/.test(name));
/** How far the line from his hips to his neck leans off upright, in degrees. */
const leans = (p: Float32Array) => { const n = at('neck') * 3; return Math.atan2(Math.hypot(p[n] - p[0], p[n + 2] - p[2]), p[n + 1] - p[1]) * 180 / Math.PI; };
/** The first tick at which one of his knees is on the ground. */
const kneels = (f: Fall, all: Float32Array[]) => all.findIndex((p, t) => t > 0 && ['kneeR', 'kneeL'].some(k => p[at(k as 'kneeR') * 3 + 1] < .085 * f.scale));
test('from standing his knees go at once, and he goes over while he drops, faster and faster', () => {
  for (const [name, f] of Object.entries(STARTS).filter(([name]) => /battle|staged|stands/.test(name) && !/crouch/.test(name))) {
    const way = faller(f); way.to(60); const { all } = way, down = kneels(f, all), hit = way.hit!, knee = (t: number, s: string) => flex(all[t], at(`hip${s}` as 'hipR') * 3, at(`knee${s}` as 'kneeR') * 3, at(`ankle${s}` as 'ankleR') * 3), sunk = (t: number) => f.now[1] - all[t][1];
    for (const s of ['R', 'L']) assert.ok(knee(11, s) > .5, `${name}: his knee ${s} still holds him at 11: ${knee(11, s)}`);
    assert.ok(sunk(10) > .08 && sunk(10) < .15, `${name}: ${sunk(10)} down at 10`); assert.ok(down >= 11 && down <= 24, `${name}: his knees strike at ${down}`); assert.ok(hit.tick - down >= 6, `${name}: knees at ${down}, shoulders at ${hit.tick}`);
    const most = Math.max(...all.slice(0, down + 1).map(leans)); assert.ok(most < 45, `${name}: he leans ${most} before his knees are down`);
    // over he goes faster and faster, and never back
    const third = Math.floor(hit.tick / 3), turn = (a: number, b: number) => leans(all[b]) - leans(all[a]); assert.ok(turn(hit.tick - third, hit.tick) > turn(0, third) + 5, `${name}: he does not go over faster and faster`); for (let t = down + 2; t <= hit.tick; t++) assert.ok(turn(t - 1, t) > -.5, `${name}: he leans back at ${t}`);
  }
});
test('from a crouch he goes over straight away', () => {
  for (const [name, f] of REAL.filter(([name]) => /crouch/.test(name))) { const way = faller(f); way.to(60); assert.ok(way.hit!.tick >= 22 && way.hit!.tick <= 28, `${name}: ${way.hit!.tick}`); assert.ok(leans(way.all[16]) > leans(f.now) + 15, `${name}: he sits there`); assert.ok(way.all[0][at('chest') * 3 + 1] - way.all[10][at('chest') * 3 + 1] > .09, `${name}: his chest hangs there`); }
});
test('after the blow he comes up a little, once, and does not turn over', () => {
  for (const [name, f] of REAL) {
    const way = faller(f), front = (t: number, i: number) => new Vector3(0, 0, 1).applyQuaternion(new Quaternion().fromArray(way.turns[t], i)); way.to(120); const { tick } = way.hit!;
    for (const i of [0, 4]) for (let t = tick; t <= 120; t++) { const off = front(t, i).angleTo(front(tick, i)); assert.ok(off < .45, `${name}: ${i ? 'ribs' : 'hips'} turn on by ${off} at ${t}`); }
    const joints = (t: number) => Math.max(...JOINTS.map((_, i) => far(way.all[t], i * 3, way.all[120], i * 3))); /* he slides, and his legs settle last */ assert.ok(joints(52) < .01, `${name}: he still moves at 52: ${joints(52)}`);
    for (const j of ['handR', 'handL', 'elbowR', 'elbowL', 'ankleR', 'ankleL'] as const) assert.ok(way.all[120][at(j) * 3 + 1] < .25 * f.scale, `${name}: his ${j} is up in the air`);
  }
});
test('no two of them fall quite alike', () => {
  const ends = REAL.map(([, f]) => { const e = falls(f, 90)[90], c = at('neck') * 3; return (Math.atan2(e[c] - e[0], e[c + 2] - e[2]) - Math.atan2(f.push[0], f.push[2])) * 180 / Math.PI; }).map(a => Math.round((a + 720) % 360)); assert.ok(new Set(ends).size > ends.length / 2, `${ends}`);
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
test('he is never still from the cut until he lies, and his knees give early', () => {
  for (const [name, f] of REAL) {
    const all = falls(f, 90), down = all.findIndex(p => p[1] < .26 * f.scale); assert.ok(all[20][1] < Math.max(f.now[1], all[4][1]) - .06, `${name}: his hips are still up at 20`);
    for (let t = 1; t < down; t++) { let sum = 0; for (let i = 0; i < 45; i += 3) sum += far(all[t], i, all[t + 3], i) / 15; assert.ok(sum > .025, `${name}: from ${t} on he moves ${sum}`); }
    // his arms go slack one after the other: the free hand is well on its way down before the one that had the axe
    const drop = (hand: 'handR' | 'handL', t: number) => f.now[at(hand) * 3 + 1] - all[t][at(hand) * 3 + 1]; assert.ok(drop('handL', 9) > .05 && drop('handL', 16) > .15, `${name}: his free arm stays out`);
  }
});
test('his shoulders strike once, hard, and it says when and where', () => {
  for (const [name, f] of REAL) {
    const way = faller(f); way.to(20); assert.equal(way.hit, undefined); way.to(120); const hit = way.hit!; assert.ok(hit, name); assert.ok(hit.tick >= 22 && hit.tick <= 38 && hit.speed > 3, `${name}: ${hit.tick}, ${hit.speed}`);
    const p = way.all[hit.tick], crown = (t: number) => ['chest', 'neck', 'shoulderR', 'shoulderL'].reduce((n, j) => n + way.all[t][at(j as 'neck') * 3 + 1] / 4, 0); assert.ok(Math.hypot(hit.x - p[at('chest') * 3], hit.z - p[at('chest') * 3 + 2]) < .001 && Math.abs(hit.y) < .001);
    assert.ok(crown(hit.tick - 8) - crown(hit.tick) > .3, `${name}: he is not falling before it`); const after = Array.from({ length: 30 }, (_, i) => crown(hit.tick + i)); assert.ok(Math.max(...after) < crown(hit.tick) + .06, `${name}: he comes up again`);
    const few = faller(f); for (let t = 1; t <= 120; t += 3) few.to(t); assert.deepEqual(few.hit, hit);
  }
});
test('from whatever way he stood or crouched he ends long, his legs out and not over him', () => {
  for (const [name, f] of REAL) {
    const e = falls(f, 150)[150], flat = (a: string, b: string) => Math.hypot(...[0, 2].map(c => e[at(a as 'neck') * 3 + c] - e[at(b as 'neck') * 3 + c])) / f.scale;
    const long = Math.max(flat('neck', 'ankleR'), flat('neck', 'ankleL')), knees = Math.max(...['kneeR', 'kneeL', 'ankleR', 'ankleL'].map(j => e[at(j as 'neck') * 3 + 1])) / f.scale;
    assert.ok(long > 1.05, `${name}: only ${long} from neck to foot`); assert.ok(Math.min(flat('hipR', 'ankleR'), flat('hipL', 'ankleL')) > .4, `${name}: a leg is folded`); assert.ok(knees < .4, `${name}: a leg stands ${knees} high`);
  }
});
// Long is not flat: a man can be long from neck to foot and still lie there as a hump, on his side with his hips up and a knee drawn in. So how high each part of him is counts too.
test('on open ground he lies flat: hips, knees and chest low, hips not over his shoulders, both legs out', () => {
  for (const [name, f] of Object.entries(STARTS)) {
    if (name === 'against a wall') continue; // no room to lie down: he is left leaning on it
    const e = falls(f, 150)[150], up = (j: string) => { const i = at(j as 'neck') * 3; return (e[i + 1] - f.ground(e[i], e[i + 2])) / f.scale; }, leg = (s: string) => far(e, at(`hip${s}` as 'hipR') * 3, e, at(`ankle${s}` as 'ankleR') * 3) / f.scale;
    for (const j of ['pelvis', 'chest', 'neck']) assert.ok(up(j) < .17, `${name}: his ${j} is ${up(j)} up`); for (const j of ['kneeR', 'kneeL']) assert.ok(up(j) < .1, `${name}: his ${j} is ${up(j)} up`);
    assert.ok(up('pelvis') < up('neck') + .02, `${name}: his hips are over his shoulders`); assert.ok(Math.min(leg('R'), leg('L')) > .65, `${name}: a leg is drawn in: ${leg('R')}, ${leg('L')}`);
  }
});
test('he comes down in a chain: one knee, the other, a shoulder, a short slide the way he goes, the far hand, the legs', () => {
  for (const [name, f] of REAL) {
    const way = faller(f); way.to(120); const { all } = way, { tick } = way.hit!, y = (t: number, j: string) => all[t][at(j as 'neck') * 3 + 1] / f.scale, first = (j: string) => all.findIndex((_, t) => t > 0 && y(t, j) < .085), knees = [first('kneeR'), first('kneeL')].sort((a, b) => a - b), n = at('neck') * 3;
    assert.ok(knees[1] - knees[0] >= 4 && knees[1] <= tick + 1 /* the leg that comes down last */, `${name}: his knees strike at ${knees}, his shoulder at ${tick}`); assert.ok(Math.abs(y(tick, 'shoulderR') - y(tick, 'shoulderL')) > .12, `${name}: both shoulders strike at once`);
    const [X, Z] = [0, 2].map(c => all[120][n + c] - all[tick][n + c]), [U, W] = [0, 2].map(c => all[tick][n + c] - all[tick][c]), slides = (X * U + Z * W) / Math.hypot(U, W); assert.ok(slides > .08 && slides < .16, `${name}: he slides ${slides}`);
    // each part of him has its own tick: his hips, his shoulder, his chest, the far hand, and a foot last. Each hand comes up off the ground once more, and by then they are all still.
    const hips = all.findIndex((p, t) => t > 9 && p[1] - all[t + 1][1] < .025), slaps = ['handR', 'handL'].map(j => all.findIndex((_, t) => t > 20 && y(t, j) < .06)), foot = Math.max(...['ankleR', 'ankleL'].map(j => all.findLastIndex((_, t) => y(t, j) > .14)));
    assert.ok(hips < tick, `${name}: his hips strike at ${hips}, his shoulder at ${tick}`); assert.ok(Math.max(...slaps) >= tick + 2 && Math.max(...slaps) <= tick + 7, `${name}: his hands come down at ${slaps}`); assert.ok(foot < 48, `${name}: his last foot comes down at ${foot}`);
    ['handR', 'handL'].forEach((j, i) => { const up = Math.max(...Array.from({ length: 12 }, (_, k) => y(slaps[i] + k, j))); assert.ok(up > .055 && up < .15, `${name}: his ${j} comes up to ${up}`); });
  }
});
test('the blow carries his shoulders along and turns them, gently at first, and from a crouch too he falls the way it sends him', () => {
  for (const [name, f] of REAL) {
    const all = falls(f, 90), size = Math.hypot(f.push[0], f.push[2]), n = at('neck') * 3, went = (t: number) => ((all[t][n] - all[t][0] - f.now[n] + f.now[0]) * f.push[0] + (all[t][n + 2] - all[t][2] - f.now[n + 2] + f.now[2]) * f.push[2]) / size;
    const heads = (t: number) => Math.atan2(all[t][at('shoulderL') * 3 + 2] - all[t][at('shoulderR') * 3 + 2], all[t][at('shoulderL') * 3] - all[t][at('shoulderR') * 3]), turned = Math.abs(Math.atan2(Math.sin(heads(6) - heads(0)), Math.cos(heads(6) - heads(0))));
    assert.ok(went(6) > .04, `${name}: his shoulders go ${went(6)} with the blade`); assert.ok(turned > .2, `${name}: they turn by ${turned}`); assert.ok(far(all[1], n, all[0], n) < .05, `${name}: he is thrown`);
    const e = all[90], lies = ((e[n] - e[0]) * f.push[0] + (e[n + 2] - e[2]) * f.push[2]) / size / Math.hypot(e[n] - e[0], e[n + 2] - e[2]); assert.ok(lies > .5, `${name}: he falls ${Math.acos(lies) * 180 / Math.PI} degrees off the way he is sent`);
  }
});
/** How far his hips and his ribs have turned about upright since he was cut, in degrees. */
const spun = (q: Float32Array) => [0, 4].map(i => { const a = 2 * Math.atan2(q[i + 1], q[i + 3]); return Math.atan2(Math.sin(a), Math.cos(a)) * 180 / Math.PI; });
test('he tips over from where he was cut: he never rises and never spins, and his knees stay where they are', () => {
  for (const [name, f] of REAL) {
    const way = faller(f); way.to(60); const { all } = way, turned = way.turns.map(spun);
    for (let t = 1; t <= way.hit!.tick; t++) for (const j of ['pelvis', 'neck'] as const) assert.ok(all[t][at(j) * 3 + 1] < f.now[at(j) * 3 + 1] + .01, `${name}: his ${j} rises at ${t}`);
    for (let t = 1; t <= 12; t++) for (const i of [0, 1]) { assert.ok(Math.abs(turned[t][i]) < 28, `${name}: he has turned by ${turned[t][i]} at ${t}`); assert.ok(Math.abs(turned[t][i] - turned[t - 1][i]) < 6, `${name}: he spins at ${t}`); }
    for (const j of ['kneeR', 'kneeL'] as const) { const i = at(j) * 3; if (f.now[i + 1] < .24 * f.scale) assert.ok(Math.hypot(all[12][i] - f.now[i], all[12][i + 2] - f.now[i + 2]) < .16, `${name}: his ${j} goes ${Math.hypot(all[12][i] - f.now[i], all[12][i + 2] - f.now[i + 2])} off`); }
  }
});
test('his chest falls the way anything falls, faster and faster but for the check as his knees strike, and no arm holds it up', () => {
  for (const [name, f] of REAL) {
    const way = faller(f); way.to(60); const { all } = way, { tick } = way.hit!, c = at('chest') * 3 + 1, speed = (t: number) => (all[t - 1][c] - all[t][c]) * 60, free = (all[0][c] - all[tick - 1][c]) / (9.81 / 2 * ((tick - 1) / 60) ** 2), crouched = /crouch/.test(name);
    assert.ok(tick >= 24 && tick <= 31 /* that check costs him three ticks */, `${name}: he strikes at ${tick}`); assert.ok(free > (crouched ? .6 : .75), `${name}: he comes down ${free} of the way a stone does`);
    for (let t = 3; t < tick; t++) if (t < way.knees || t > way.knees + 1) assert.ok(speed(t) > speed(t - 1) - .2 /* his hips strike */, `${name}: something slows him at ${t}: ${speed(t - 1)}, ${speed(t)}`);
    for (let t = 8; t < tick; t++) for (const s of ['R', 'L']) { const h = at(`hand${s}` as 'handR') * 3 + 1, up = all[t][at(`shoulder${s}` as 'neck') * 3 + 1] - all[t][h]; assert.ok(all[t][h] > .08 * f.scale || up < .3 * f.scale, `${name}: he leans on his hand ${s} at ${t}`); }
  }
});
test('his chest rolls down after his shoulder, comes up once by as much as can be seen, and lies still with his hips down', () => {
  for (const [name, f] of REAL) {
    const way = faller(f); way.to(120); const { all } = way, { tick } = way.hit!, y = (t: number, j = 'chest') => all[t][at(j as 'chest') * 3 + 1], speed = (t: number) => (y(t - 1) - y(t)) * 60;
    assert.ok(Math.max(speed(tick), speed(tick - 1)) > 2, `${name}: he comes down at ${speed(tick)}`); const low = [1, 2, 3, 4, 5].map(i => tick + i).reduce((a, b) => y(b) < y(a) ? b : a), top = Array.from({ length: 16 }, (_, i) => low + i).reduce((a, b) => y(b) > y(a) ? b : a), jump = y(top) - y(low);
    assert.ok(low >= tick + 2, `${name}: all of him strikes at once`); assert.ok(jump > .06 && jump < .09, `${name}: he jumps ${jump}`); assert.ok(top - low > 4 && top - low < 10, `${name}: he is up after ${top - low}`);
    for (let t = low + 1; t <= 60; t++) assert.ok(t <= top ? y(t) > y(t - 1) - .003 : y(t) < y(t - 1) + .003, `${name}: he comes up again at ${t}`);
    for (const j of ['pelvis', 'hipR', 'hipL', 'ankleR', 'ankleL']) assert.ok(y(48, j) < .19 * f.scale, `${name}: his ${j} is still ${y(48, j)} up at 48`);
    for (let i = 0; i < 45; i++) assert.ok(Math.abs(all[52][i] - all[120][i]) < .01, `${name}: his ${JOINTS[Math.floor(i / 3)]} still moves at 52`);
  }
});
test('his back straightens as he goes over: he falls long and not as a ball', () => {
  for (const [name, f] of REAL) { const all = falls(f, 24); for (let t = 15; t <= 24; t++) assert.ok(bend(f, all[t]) < .12, `${name}: his back is bent by ${bend(f, all[t])} at ${t}`); }
});
// Straight in the back is not enough: sat down on his heels, his thighs up against his belly, he is a ball that unrolls, and nothing of him strikes.
test('he goes over long, from his knees to his neck: he never sits down first and never folds up over his legs', () => {
  const AHEAD = real([0, 774, 0, 81, 1195, 50, 114, 1340, 84, 385, 1256, -5, 580, 1043, 122, 697, 957, -138, -181, 1329, 143, -340, 1101, 293, -363, 1063, -2, 103, 772, -68, 279, 344, 57, 510, 115, 270, -99, 798, 69, -412, 491, -125, -512, 115, -108], [-3, -4, -1, -2, -3, -9, 0, -3, -14, -6, -6, -27, -10, -3, -16, -74, 26, -43, 3, 5, -3, 2, 10, 4, 15, 57, 1, -4, -4, -3, -2, -3, 0, 0, 0, 0, -1, -4, 2, -4, 1, -1, 0, 0, 0], [0.59, 0, -0.13], 1.1697);
  for (const [name, f] of [...REAL, ['a battle, one leg straight out ahead of him', AHEAD] as const]) {
    const way = faller(f); way.to(40); const n = at('neck') * 3, sat = way.all.findIndex((p, t) => t > way.knees && p[1] < .23 * f.scale), p = way.all[sat], slant = Math.asin((p[n + 1] - p[1]) / far(p, n, p, 0)) * 180 / Math.PI; assert.ok(slant < 30, `${name}: his hips are down at ${sat} and his trunk is still ${slant} up`);
    for (let t = 18; t <= 30; t++) for (const s of ['R', 'L']) { const q = way.all[t], h = at(`hip${s}` as 'hipR') * 3, k = at(`knee${s}` as 'kneeR') * 3, long = far(q, n, q, k) / (far(q, n, q, 0) + far(q, h, q, k)); assert.ok(long > .7, `${name}: knee ${s} is drawn up to him at ${t}: ${long}`); }
  }
});
/** An axe as it is in a dead hand: level but for a little, the edge down. */
const axe = (o: Partial<Drop> & { high?: number; up?: number; yaw?: number; scale?: number } = {}): Drop => {
  const { high = 1.05, up = .1, yaw = .4, scale = 1.05 } = o, m = (y: number) => new Matrix4().compose(new Vector3(0, y, 0), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -up)), new Vector3(scale, scale, scale)).elements; return { from: m(high), before: m(high + .01), ground: () => 0, slips: [Math.cos(yaw), -Math.sin(yaw)], ...o };
};
const IRON = [[0, -.27, .55], [0, -.27, .85], [0, 0, .79]], END = [0, 0, -.23], spot = (m: Float32Array, p: number[]) => new Vector3(...p as [number, number, number]).applyMatrix4(new Matrix4().fromArray(m));
test('a dropped axe goes down iron first, jumps a little, and lies flat', () => {
  for (const o of [axe(), axe({ high: .7 }), axe({ high: 1.2, up: .3, yaw: 2 }), axe({ high: 1, up: -.3 }), axe({ ground: (x, z) => .2 * x - .1 * z }), axe({ slips: [-.7, .7] })]) {
    const way = dropper(o); way.to(90); const over = (t: number, p: number[]) => { const q = spot(way.all[t], p); return q.y - o.ground(q.x, q.z, q.y); }, iron = way.all.map((_, t) => Math.min(...IRON.map(p => over(t, p))));
    const hit = way.hit!; assert.ok(hit.tick >= 8 && hit.tick <= 17 && hit.speed > 1.5, `the iron is down after ${hit.tick}, at ${hit.speed}`); assert.ok(over(hit.tick, END) > .05, 'the haft is down as soon as the iron');
    way.all.forEach((m, t) => { for (const p of [...IRON, END]) assert.ok(over(t, p) > -.02, `${p} is ${over(t, p)} in the ground at ${t}`); if (t) assert.ok(spot(m, [0, 0, .3]).distanceTo(spot(way.all[t - 1], [0, 0, .3])) < .12, `it jerks at ${t}`); });
    assert.ok(Math.max(...iron.slice(hit.tick)) < .22, `the iron flies up ${Math.max(...iron.slice(hit.tick))}`); const last = way.all[90]; for (const p of [...IRON, END]) { assert.ok(over(90, p) < .09, `${p} ends ${over(90, p)} up`); for (let t = 34; t < 90; t++) assert.ok(spot(way.all[t], p).distanceTo(spot(last, p)) < .05, `it still moves at ${t}`); }
    assert.equal(way.all.length, 91); const few = dropper(o); for (let t = 1, n = 1; t < 90; n = n % 5 + 1) { t = Math.min(90, t + n); few.to(t); } assert.deepEqual(few.all, way.all); assert.deepEqual(few.hit, hit);
  }
});
test('a dropped axe never stays standing on its iron, however it comes down', () => {
  for (const up of [-.8, -.5, .2]) for (const high of [.6, 1.05]) for (const s of [-1, 0, 1]) { const o = axe({ up, high, slips: [s * 2, 1] }), way = dropper(o); way.to(60); for (const t of [40, 60]) for (const p of [...IRON, END]) assert.ok(spot(way.all[t], p).y < .1, `from ${up}, ${high}, ${s}: ${p} is ${spot(way.all[t], p).y} up at ${t}`); }
});
test('a dropped axe slips past a leg', () => {
  const near = (clear?: Drop['clear']) => { const way = dropper(axe({ yaw: 0, slips: [2, 0], clear })); way.to(40); return Math.min(...way.all.slice(4).flatMap(m => [[0, 0, .3], [0, 0, .5], [0, 0, .62], [0, 0, .7], [0, -.27, .7]].map(p => { const q = spot(m, p); return Math.hypot(q.x - .34, Math.max(0, q.y - .9) /* over his knee is past it too */, q.z - .65); }))); };
  assert.ok(near() < .04); assert.ok(near(() => [[.34, 0, .65, .34, .9, .65, .08]]) > .07);
});
test('a dropped axe topples to its own side: it never goes through him or the one who struck him, never crosses over, and soon lies flat', () => {
  const near = (m: Float32Array, a: number[], b: number[]) => Math.min(...[[0, 0, -.2], [0, 0, 0], [0, 0, .2], [0, 0, .4], [0, 0, .6], [0, 0, .84], [0, -.25, .6], [0, -.25, .8]].map(q => { const p = spot(m, q).toArray(), d = b.map((v, c) => v - a[c]), t = Math.max(0, Math.min(1, d.reduce((n, v, c) => n + v * (p[c] - a[c]), 0) / d.reduce((n, v) => n + v * v, 0))); return Math.hypot(...p.map((v, c) => v - a[c] - d[c] * t)); }));
  const FLESH = [['pelvis', 'neck', .13], ['shoulderR', 'elbowR', .06], ['elbowR', 'handR', .05], ['shoulderL', 'elbowL', .06], ['elbowL', 'handL', .05], ['hipR', 'kneeR', .08], ['kneeR', 'ankleR', .06], ['hipL', 'kneeL', .08], ['kneeL', 'ankleL', .06]] as const, HELD = 3;
  for (const [name, f] of REAL) for (const aside of [-.3, 0, .3]) {
    // The blade came from the one who stands at K and goes along U, and the axe points along U too: that is the side he falls to.
    const to = Math.atan2(f.push[0], f.push[2]) - Math.atan2(.45, .4), yaw = to + Math.PI / 2 + aside, K = [0, 2].map(c => f.now[c] - (c ? Math.cos(to) : Math.sin(to)) * 1.05), foot = [K[0], 0, K[1]], way = faller(f), body = (t: number) => { way.to(t + HELD); const j = way.all[t + HELD]; return FLESH.map(([a, b, r]) => ({ a, b, r, p: [...j.subarray(at(a) * 3, at(a) * 3 + 3)], q: [...j.subarray(at(b) * 3, at(b) * 3 + 3)] })); };
    const from = (up: number) => new Matrix4().compose(new Vector3(f.now[0] + Math.sin(yaw) * .75, .85 + up, f.now[2] + Math.cos(yaw) * .75), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), .2)), new Vector3().setScalar(f.scale)).elements;
    const goes = dropper({ from: from(0), before: from(.01), ground: flat, slips: [-Math.sin(yaw) * 3, -Math.cos(yaw) * 3], clear: t => [...body(t).map(({ p, q, r }) => [...p, ...q, r + .04]), [...foot, foot[0], .9, foot[2], .1]] }); goes.to(60);
    const [P, N] = [0, 2].map(i => i ? at('neck') * 3 : 0), end = (way.to(100), way.all[100]), /* which side of him it is on, or neither where it is past his neck or his hips */ side = (t: number) => { const m = spot(goes.all[t], [0, 0, .4]), [a, b, c, d] = [end[N] - end[P], end[N + 2] - end[P + 2], m.x - end[P], m.z - end[P + 2]], along = (a * c + b * d) / (a * a + b * b); return along < 0 || along > 1 ? 0 : Math.sign(a * d - b * c); }, sides = new Set<number>();
    goes.all.forEach((m, t) => { if (t < 2) return; /* it is still at his hand */ for (const { a, b, r, p, q } of body(t)) assert.ok(near(m, p, q) > r, `${name}, ${aside}: it goes through ${a} to ${b} at ${t}: ${near(m, p, q) - r}`); assert.ok(near(m, foot, [foot[0], .9, foot[2]]) > .1, `${name}: it hits whoever struck him at ${t}`); });
    for (let t = 12; t <= 60; t++) if (side(t)) sides.add(side(t)); assert.ok(sides.size < 2, `${name}, ${aside}: it changes sides`);
    for (let t = 50; t <= 60; t++) { for (const p of [...IRON, END]) assert.ok(spot(goes.all[t], p).y < .12, `${name}, ${aside}: ${p} is ${spot(goes.all[t], p).y} up at ${t}`); }
  }
});
/** How thick he is drawn around each of his bones: all but three in a hundred points of his skin are within that. And the haft and the iron, with how thick those are. */
const SKIN = [['pelvis', 'neck', .21], ['shoulderR', 'shoulderL', .207], ['shoulderR', 'elbowR', .15], ['elbowR', 'handR', .1], ['shoulderL', 'elbowL', .15], ['elbowL', 'handL', .1], ['hipR', 'hipL', .18], ['hipR', 'kneeR', .15], ['kneeR', 'ankleR', .11], ['hipL', 'kneeL', .15], ['kneeL', 'ankleL', .11]] as const, STEEL = [...Array.from({ length: 12 }, (_, i) => [0, 0, -.23 + i * .095]), [0, -.1, .72], [0, -.19, .66], [0, -.27, .55], [0, -.27, .85], [0, -.2, .75], [0, .05, .72]];
/** How he falls, and the axe out of his hand `HELD` ticks after the cut, as in real beheadings: in front of him, swinging out to his right and down. `fast` of its speed there, `aside` further to his right. */
const let_go = (f: Fall, fast: number, aside: number) => {
  const HELD = 3, way = faller(f), K = f.scale, line = (j: Float32Array, a: string, b: string, r: number) => [...j.subarray(at(a as 'neck') * 3, at(a as 'neck') * 3 + 3), ...j.subarray(at(b as 'neck') * 3, at(b as 'neck') * 3 + 3), r]; way.to(125); const j = way.all[HELD], e = way.all[120], n = at('neck') * 3, l = Math.hypot(e[n] - e[0], e[n + 2] - e[2]), D = [(e[n] - e[0]) / l, (e[n + 2] - e[2]) / l];
  /** ahead, to his right and up */
  const out = (a: number, r: number, up: number) => new Vector3(D[0] * a - D[1] * r, up, D[1] * a + D[0] * r), hand = out(.8, .17 + aside, .8).add(new Vector3(j[0], 0, j[2])), iron = out(.88, .67, -.3).normalize().multiplyScalar(.7 * K);
  const was = (t: number) => { const by = out(-1.4, 4.4, -4.6).multiplyScalar(fast * t / 60), z = iron.clone().addScaledVector(out(-5.3, 6.3, -5.4), fast * t / 60).normalize(), x = new Vector3(0, 1, 0).cross(z).normalize(); return new Matrix4().makeBasis(x, z.clone().cross(x), z).scale(new Vector3(K, K, K)).setPosition(by.add(hand)).elements; }, right = out(0, 3, 0);
  const goes = dropper({ from: was(0), before: was(-1), ground: flat, slips: [right.x, right.z], clear: t => [['pelvis', 'neck', .16], ['shoulderR', 'elbowR', .08], ['shoulderL', 'elbowL', .16], ['elbowL', 'handL', .16], ...t > 5 ? [['elbowR', 'handR', .16]] : [], ['hipR', 'kneeR', .16], ['kneeR', 'ankleR', .14], ['hipL', 'kneeL', .16], ['kneeL', 'ankleL', .14]].map(([a, b, r]) => line(way.all[t + HELD], a as string, b as string, r as number)) }); goes.to(120 - HELD);
  /** the least room between his skin and the axe, in the air or along the ground */
  const room = (t: number, along: 'air' | 'ground') => { const p = way.all[t], up = along === 'air' ? 1 : 0; let least = Infinity; for (const q of STEEL) { const s = spot(goes.all[t - HELD], q); for (const [a, b, r] of SKIN) { if (t < 9 && /elbowR|handR/.test(b)) continue; /* the arm that had it */ const l = line(p, a, b, r), d = [l[3] - l[0], (l[4] - l[1]) * up, l[5] - l[2]], o = [s.x - l[0], (s.y - l[1]) * up, s.z - l[2]], k = Math.max(0, Math.min(1, (o[0] * d[0] + o[1] * d[1] + o[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); least = Math.min(least, Math.hypot(...o.map((v, c) => v - d[c] * k)) - (r + .022) * K); } } return least; };
  return { way, goes, room, HELD, side: (t: number) => { const m = spot(goes.all[t - HELD], [0, 0, .4]); return (e[n + 2] - e[2]) * (m.x - e[0]) - (e[n] - e[0]) * (m.z - e[2]); } };
};
test('he never comes down on his axe: as thick as both are drawn there is room between them at every tick, and grass to be seen once they lie', () => {
  for (const [name, f] of REAL) for (const fast of [1, .6]) for (const aside of [0, .15]) {
    const { room, HELD, side } = let_go(f, fast, aside), what = `${name}, ${fast} of its speed, ${aside}`;
    for (let t = HELD + 1; t <= 120; t++) assert.ok(room(t, 'air') > (t < 9 ? Math.min(0, room(HELD, 'air')) /* one who crouches has it at his leg */ : 0) - .02, `${what}: the axe is ${-room(t, 'air')} in him at ${t}`);
    assert.ok(room(60, 'ground') > .3, `${what}: only ${room(60, 'ground')} of grass between them`); assert.ok(side(60) < 0, `${what}: it lies on the wrong side of him`);
  }
});
test('he lands in layers: knees, hips, shoulder, chest and far hand each on a tick of their own, and no shin kicks up a second time', () => {
  for (const [name, f] of REAL) {
    const way = faller(f); way.to(80); const y = (t: number, j: 'neck') => way.all[t][at(j) * 3 + 1], hit = way.hit!.tick, first = (from: number, ok: (t: number) => boolean) => { let t = from; while (t < 80 && !ok(t)) t++; return t; };
    const hips = /* the ground stops them */ first(way.knees + 4, t => y(t, 'pelvis' as 'neck') - y(t + 1, 'pelvis' as 'neck') < .78 * (y(t - 1, 'pelvis' as 'neck') - y(t, 'pelvis' as 'neck'))), chest = first(hit, t => y(t + 1, 'neck') > y(t, 'neck')), hand = first(hit, t => y(t, 'handL' as 'neck') < .08), all = [way.knees, hips, hit, chest, hand];
    all.forEach((t, i) => assert.ok(!i || t > all[i - 1], `${name}: knees, hips, shoulder, chest, hand at ${all}`));
    for (let t = hit + 10; t < 80; t++) for (const j of ['ankleR', 'ankleL']) assert.ok(y(t, j as 'neck') < (/one knee/.test(name) ? .25 /* one leg starts folded under him */ : .17), `${name}: ${j} is ${y(t, j as 'neck')} up again at ${t}`);
  }
});
/** Where real beheadings have the axe a tick before the dying hand lets go of it and as it does, and which way it may go. In the last but one the iron is almost down already. */
const RELEASES = [
  [[.4513, .8477, -.4488, 0, .7147, -.628, -.4674, 0, -.6397, -.1036, -.8389, 0, -3.7628, .905, 5.3737, 1], [.4496, .8544, -.4374, 0, .8385, -.5848, -.2804, 0, -.4673, -.2271, -.9239, 0, -3.7108, .8316, 5.3198, 1], [-3, -.3]],
  [[.315, .8051, -.6134, 0, .7917, -.5962, -.376, 0, -.6305, -.3464, -.7785, 0, -3.7525, .8172, 5.3685, 1], [.3383, .8034, -.603, 0, .8646, -.5569, -.2569, 0, -.5115, -.4098, -.8331, 0, -3.703, .75, 5.3255, 1], [-3, -.3]],
  [[-.3446, .5809, .785, 0, -.2821, -.8562, .5098, 0, .935, -.0442, .4432, 0, 3.9355, .8537, 2.3817, 1], [-.3862, .6291, .7264, 0, -.4706, -.8064, .4481, 0, .8378, -.1629, .5866, 0, 3.8937, .7777, 2.4539, 1], [2.7606, -1.2121]],
  [[-.4107, .2673, .9124, 0, -.5846, -.8548, -.0128, 0, .7497, -.5201, .4899, 0, 3.8973, .7281, 2.4047, 1], [-.4709, .3355, .8592, 0, -.6569, -.7992, -.0479, 0, .6476, -.5668, .5761, 0, 3.8459, .661, 2.4661, 1], [2.7606, -1.2121]],
  [[.7438, .7101, .1227, 0, -.6126, .5303, .645, 0, .3794, -.5358, .8009, 0, .3368, .7669, 1.4189, 1], [.761, .6609, .2379, 0, -.6564, .5443, .5878, 0, .2501, -.5827, .8188, 0, .2842, .7044, 1.4526, 1], [2.9391, .6722]],
  [[-.9165, .379, .6201, 0, -.6788, -.803, -.5123, 0, .2597, -.7613, .8492, 0, 3.3985, .8447, 2.736, 1], [-.9563, .4142, .531, 0, -.6628, -.7426, -.6143, 0, .1196, -.8032, .8418, 0, 3.3475, .7811, 2.7764, 1], [2.9281, .7183]],
];
test('an axe let go turns level as it drops, slaps down on the whole of its length, hops once and lies still: it never hangs in the air or stands on its iron', () => {
  for (const [n, [before, from, slips]] of RELEASES.entries()) {
    const way = dropper({ from, before, slips: slips as [number, number], ground: () => 0 }); way.to(90); const y = (t: number, p: number[]) => spot(way.all[t], p).y, iron = (t: number) => Math.min(...IRON.map(p => y(t, p))), slant = (t: number) => Math.abs(Math.asin((y(t, [0, 0, .8]) - y(t, END)) / spot(way.all[t], [0, 0, .8]).distanceTo(spot(way.all[t], END)))) * 180 / Math.PI, all = Array.from({ length: 91 }, (_, t) => t), low = n === 4;
    const flat = all.findLast(t => slant(t) > 10)! + 1, stands = all.filter(t => iron(t) < .06 && slant(t) > 20).length, end = way.all.findIndex((_, t) => t > 0 && y(t, END) < .06), hop = Math.max(...all.slice(end, 40).map(t => y(t, END))) - Math.min(...all.slice(end, end + 3).map(t => y(t, END))), still = all.findLast(t => [END, [0, -.2, .7]].some(p => spot(way.all[t], p).distanceTo(spot(way.all[90], p)) > .015))! + 1, slid = spot(way.all[end], [0, 0, .5]).distanceTo(spot(way.all[90], [0, 0, .5]));
    assert.ok(flat <= 13, `${n}: it lies level after ${flat}`); assert.ok(stands <= (low ? 5 : 2), `${n}: it stands on its iron for ${stands}`); assert.ok(way.hit!.tick <= 10 && (low || slant(way.hit!.tick) < 15), `${n}: it strikes after ${way.hit!.tick}, ${slant(way.hit!.tick)} degrees off level`);
    assert.ok(hop > .04 && hop < .12, `${n}: its haft hops ${hop}`); assert.ok(slid < .5, `${n}: it slides ${slid}`); assert.ok(still <= 31, `${n}: it still moves at ${still}`);
    for (let t = 2; t < end; t++) assert.ok(y(t, END) < y(t - 1, END) + .02 || t < 4, `${n}: its haft hangs at ${t}`);
  }
});
test('he lands unevenly: his knees check his chest, it comes down twice as fast after that and stops dead, and his legs drop one after the other', () => {
  for (const [name, f] of REAL.filter(([name]) => !/crouch/.test(name))) {
    const way = faller(f); way.to(120); const { knees, hit } = way, tick = hit!.tick, y = (t: number, j: string) => way.all[t][at(j as 'neck') * 3 + 1], speed = (t: number) => (y(t - 1, 'chest') - y(t, 'chest')) * 60, most = (a: number, b: number) => Math.max(...Array.from({ length: b - a + 1 }, (_, i) => speed(a + i)));
    const before = most(knees - 2, knees), check = Math.min(speed(knees + 1), speed(knees + 2)), fast = most(tick - 4, tick), legs = ['R', 'L'].map(s => { let t = 119; while (t > tick - 12 && y(t, `ankle${s}`) < .13 * f.scale) t--; return t; });
    assert.ok(check < before * .72, `${name}: his knees check him from ${before} to ${check}`); assert.ok(fast > check * 1.8 && fast > 3, `${name}: from ${check} to ${fast}`); assert.ok(speed(tick + 4) < .1, `${name}: he sinks on at ${speed(tick + 4)}`); assert.ok(Math.abs(legs[0] - legs[1]) >= 3, `${name}: his feet are down at ${legs}`);
    for (let i = 0; i < 45; i++) assert.ok(Math.abs(way.all[tick + 19][i] - way.all[120][i]) < .012, `${name}: his ${JOINTS[Math.floor(i / 3)]} still moves at ${tick + 19}`);
  }
});

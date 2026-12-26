// The sapper's own motion, out of sapper-animated.glb (made by art/sapper/animate.py): node scripts/pack-sapper.mjs <file.glb>. Writes src/game/view/sapper-data.ts.
// The model also has Pick_Post, which the game does not play: at a post he swings as reinforcePoses.ts has it.
import { writeFileSync } from 'node:fs';
import * as T from 'three';
import { open } from './person-clips.mjs';

const o = open(process.argv[2], 'fingers_'), rest = o.at(), q = (m, b) => m.q(b).multiply(rest.q(b).invert()), YXZ = new T.Euler(0, 0, 0, 'YXZ'), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const secsOf = clip => Math.max(...o.j.animations.find(a => a.name === clip).samplers.map(s => o.j.accessors[s.input].max[0])), b64 = a => Buffer.from(Int16Array.from(a, v => Math.max(-32767, Math.min(32767, Math.round(v)))).buffer).toString('base64');
/** Whoever falls over is read as if he had not: what turns him is told apart. */
const upright = (m, by) => { const back = by.clone().invert(); return { p: n => m.p(n).applyQuaternion(back), q: n => m.q(n).premultiply(back) }; };
/** How far his hips stand round, and how much of their turning the legs get: more, and the game would have him lift his boots to follow it. The chest gets the rest. */
const STANDS = -.35, TURNS = .4;
/** TP TY TR HP HW, right arm, left arm, legs, OX OZ, ST of people.ts, the pick beside, above the soles and ahead of the hips and how it is turned, how much of each hand is on it and where, and the ankles. */
function rows(clip, n, steps) {
  const secs = secsOf(clip), late = steps ? o.stride(clip).lead / 32 + 1 / 4 : 0; let was = [0, 0, 0], arms = new Array(19).fill(0); const falls = [];
  const out = Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1), world = o.at(clip, late ? secs * ((u - late + 2) % 1) : secs * u), by = q(world, 'root'), m = upright(world, by), r = o.row(m); o.near(r, 5, arms); o.near(r, 9, arms); arms = r.slice();
    const x = new T.Vector3(1, 0, 0).applyQuaternion(q(m, 'pelvis')), st = STANDS + (steps || clip === 'Death' ? 1 : TURNS) * (Math.atan2(-x.z, x.x) - STANDS), c = Math.cos(st), s = Math.sin(st), h = o.hips(m); if (!steps && clip !== 'Death') { const mid = m.p('foot_R').add(m.p('foot_L')).multiplyScalar(.5).sub(h), off = mid.x * c - mid.z * s; h.x += off * c; h.z -= off * s; } // the boots stay where they are and the hips go between them
    // The game bends legs only in the plane of the hips and a little apart: as far down and as far ahead as in the clip, or one boot would hang over the ground.
    const legs = ['R', 'L'].flatMap(side => { const d = m.p('foot_' + side).sub(h).multiplyScalar(o.k), ahead = d.x * s + d.z * c, down = (.01 - d.y) / Math.cos(.05), A = .41, B = .333, D = Math.min(A + B - 1e-4, Math.hypot(ahead, down)), knee = Math.acos((D * D - A * A - B * B) / (2 * A * B)); return [Math.atan2(-ahead, down) - Math.atan2(B * Math.sin(knee), A + B * Math.cos(knee)), knee]; });
    r[17] = h.x * o.k; r[18] = h.z * o.k; r[1] -= st; r.splice(13, 4, ...legs); r.push(st);
    const p = m.p('pick'), d = q(m, 'pick'), a = YXZ.setFromQuaternion(d).toArray().slice(0, 3), all = [a, [Math.PI - a[0], a[1] + Math.PI, a[2] + Math.PI]].flatMap(v => [v, [v[0], v[1], v[2] + Math.PI]]).map(v => v.map((v, i) => was[i] + wrap(v - was[i]))), off = v => v.reduce((t, x, i) => t + Math.abs(x - was[i]), 0); // it has two points, and either may be the upper one
    was = all.sort((a, b) => off(a) - off(b))[0]; const z = new T.Vector3(0, 0, 1).applyQuaternion(d), hold = ['R', 'L'].map(side => { const w = m.p('hand_' + side).sub(p).multiplyScalar(o.k), l = w.dot(z); return [Math.max(0, Math.min(1, 1.6 - 8 * Math.sqrt(Math.max(0, w.lengthSq() - l * l)))), l]; });
    r.push((p.x - h.x) * o.k, (p.y - o.floor) * o.k + .107, (p.z - h.z) * o.k, ...was, hold[0][0], hold[1][0], hold[0][1], hold[1][1]);
    // flat is 0: how far the heel is over the toes
    for (const [side, at] of [['R', 13], ['L', 15]]) { const f = new T.Vector3(0, 0, 1).applyQuaternion(q(m, 'foot_' + side)); r.push(Math.atan2(-f.y, Math.hypot(f.x, f.z)) - r[at] - r[at + 1]); }
    const W = o.hips(world).multiplyScalar(o.k), P = world.p('pick').multiplyScalar(o.k), D = q(world, 'pick'); falls.push([2 * Math.acos(Math.min(1, Math.abs(by.w))) * 100, W.x * 1000, (W.y - o.floor * o.k + .107) * 1000, W.z * 1000, P.x * 1000, (P.y - o.floor * o.k + .107) * 1000, P.z * 1000, D.x * 1e4, D.y * 1e4, D.z * 1e4, D.w * 1e4]); return r.map(v => v * 100);
  });
  return [out, falls, secs];
}
/** As in pack-folk.mjs: the game's boots are longer than these, so an ankle whose heel or toe is down first has to be higher. */
function ours(d) {
  const low = (i, s, y, z) => new T.Vector3(0, y, z).applyQuaternion(new T.Quaternion(...d.subarray(i + 73 + s * 4, i + 77 + s * 4)).normalize()).y + d[i + 4 + s * 3] / 8192;
  for (let i = 0; i < d.length; i += 89) for (let s = 0; s < 2; s++) d[i + 4 + s * 3] += Math.round(Math.max(0, .022 - low(i, s, -.085, .125), -low(i, s, -.107, -.075)) * 8192);
}
const POSES = { Stand: 31, Walk: 17, Run: 17, Strike: 37, Hit: 25, Death: 49 }, poses = [], strides = []; let fall;
for (const [clip, n] of Object.entries(POSES)) { const [r, f, secs] = rows(clip, n, clip === 'Walk' || clip === 'Run'); if (clip === 'Death') fall = f; poses.push(`${clip}: [${+secs.toFixed(4)}, ${r[0].length}, '${b64(r.flat())}']`);
  let jump = 0, w = ''; for (let i = 1; i < n; i++) r[i].forEach((v, c) => { const d = Math.abs(v - r[i - 1][c]); if (d > jump) { jump = d; w = `${i}:${c}`; } }); console.log(clip, secs.toFixed(3), 'largest step', jump.toFixed(0), 'at', w, '| hands', r[0].slice(26, 30).map(v => v.toFixed(0)).join(' '), 'least', Math.min(...r.map(x => x[26])).toFixed(0), Math.min(...r.map(x => x[27])).toFixed(0)); }
for (const [clip, name] of [['Walk', 'PICK_WALK'], ['Run', 'PICK_RUN']]) { const s = o.stride(clip), d = s.data; ours(d); const by = d.length / 4; s.data = Int16Array.from(d, (_, i) => d[(i - by + d.length) % d.length]); strides.push(`export const ${name} = { stride: ${s.stride.toFixed(4)}, speed: ${(s.stride / s.secs).toFixed(3)}, data: '${Buffer.from(s.data.buffer).toString('base64')}' };`); console.log(clip, s.stride, s.stride / s.secs, s.steps); }
writeFileSync('src/game/view/sapper-data.ts', `// Generated by scripts/pack-sapper.mjs from the animated sapper. Do not edit by hand.
/** Strides as in gait-data.ts. */
${strides.join('\n')}
/** Seconds, columns, and rows in hundredths, as sapperMoves.ts lists them. */
export const POSES = {\n  ${poses.join(',\n  ')},\n} as const;
/** With each row of Death: how far he has gone over in hundredths, where his hips and the pick are in millimetres, and how the pick is turned in ten-thousandths. */
export const FALL = '${b64(fall.flat())}';\n`);

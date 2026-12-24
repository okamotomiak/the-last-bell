// The motion of the animated character sets, for the game's own people: node scripts/pack-folk.mjs <folder of the sets> <goblin-animated.glb>. Writes src/game/view/folk-data.ts.
import { writeFileSync } from 'node:fs';
import * as T from 'three';
import { open } from './person-clips.mjs';

const F = 'Farmer and villager/', SETS = { orc: 'Orc/orc', captain: 'Raider captain/raider-captain', shield: 'Shield bearer/shield-bearer', ladder: 'Ladder bearer/ladder-bearer', crew: 'Siege crew/siege-crew', mason: 'Mason/mason', farmer: F + 'farmer', villager: F + 'villager',
  axeman: 'Axeman/axeman', troll: 'Troll/troll', footman: 'Footman/footman', archer: 'Village archer/village-archer', bowman: 'Raider bowman/raider-bowman', torch: 'Fire raider/fire-raider', knight: 'Knight with longsword/knight-longsword' };
/** The right boot is furthest ahead a quarter of the way through a stride of gait-data.ts, and setPose counts on it. */
const EARLY = 1 / 4;
const UP = new T.Vector3(0, 1, 0), AHEAD = new T.Vector3(0, 0, 1), YXZ = new T.Euler(0, 0, 0, 'YXZ'), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const basis = (X, Y) => { const y = Y.clone().normalize(), x = X.clone().addScaledVector(y, -X.dot(y)).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y))); };

/** What is in hand: where on it (up its shaft) the game takes hold, which way its shaft and its edge point, and how near a hand must be to have hold of it. */
const TOOL = {
  Axe: [.38, UP, new T.Vector3(0, 0, -1), .16], Flagstaff: [0, UP, new T.Vector3(0, 0, -1), .16], Hammer: [.12, UP, AHEAD, .16], Mattock: [.42, UP, new T.Vector3(0, 0, -1), .2],
  Torch: [0, UP, new T.Vector3(0, 0, -1), .16], Stone: [0, AHEAD, UP, .36], Siege_Stone: [0, AHEAD, UP, .36], Sack: [0, AHEAD, UP, .4], Bucket: [0, AHEAD, UP, .36], Tower_Shield: [0, AHEAD, UP, .5],
  Club: [.25, UP, new T.Vector3(0, 0, -1), .24], Sword: [0, UP, AHEAD, .16], Longsword: [0, UP, AHEAD, .18], Bow: [0, UP, new T.Vector3(0, 0, -1), .18],
};
const secsOf = (o, clip) => Math.max(...o.j.animations.find(a => a.name === clip).samplers.map(s => o.j.accessors[s.input].max[0]));
/** Hips turned, and the rest seen from them: TP TY TR HP HW, right arm, left arm, legs, OX OZ, ST as people.ts has them. Then the thing in hand: x y z beside,
    above the soles and ahead of the hips, pitch yaw roll, how much of each hand is on it, and where along it. */
function rows(o, clip, from, to, n, prop, way = '') {
  const turns = way === 'turns', secs = secsOf(o, clip), late = way === 'steps' ? o.stride(clip).lead / 32 + EARLY : 0; let was = [-1, .4, 0]; // written the way nearest to a weapon held on guard
  const flat = m => { const v = new T.Vector3(1, 0, 0).applyQuaternion(o.q(m, 'pelvis')); return Math.atan2(-v.z, v.x); };
  const out = o.take(clip, n, u => late ? secs * ((u - late + 2) % 1) : from + (to - from) * u, (r, m) => {
    const st = flat(m), h = o.hips(m), c = Math.cos(st), s = Math.sin(st), legs = ['R', 'L'].flatMap(side => { const see = p => [p.x * s + p.z * c, p.y], a = see(m.p('thigh_' + side)), b = see(m.p('shin_' + side)), d = see(m.p('foot_' + side)), p = Math.atan2(a[0] - b[0], a[1] - b[1]); return [p, Math.atan2(b[0] - d[0], b[1] - d[1]) - p]; });
    r[1] -= st; r.splice(13, 4, ...legs); r.push(turns ? 0 : st);
    if (prop) {
      const [far, shaft, edge, near] = TOOL[prop], q = m.q(prop), d = shaft.clone().applyQuaternion(q), e = edge.clone().applyQuaternion(q), p = m.p(prop).add(UP.clone().multiplyScalar(far / o.k).applyQuaternion(q)), y = e.clone().addScaledVector(d, -e.dot(d)).normalize(), x = y.clone().cross(d);
      const a = YXZ.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, d)).toArray().slice(0, 3);
      { const all = [a, [Math.PI - a[0], a[1] + Math.PI, a[2] + Math.PI]].map(v => v.map((v, i) => was[i] + wrap(v - was[i]))), off = v => v.reduce((t, x, i) => t + Math.abs(x - was[i]), 0); a.splice(0, 3, ...(off(all[0]) <= off(all[1]) ? all[0] : all[1])); }
      was = a.slice();
      if (prop === 'Tower_Shield') { const up = m.p('neck').sub(h), v = p.clone().sub(h).multiplyScalar(o.k), t = basis(new T.Vector3(1, 0, 0).applyQuaternion(o.q(m, 'chest')), up).invert(); v.applyQuaternion(t); r.push(v.x, v.y, v.z); return; }
      const hold = ['R', 'L'].map(side => { const w = m.p('hand_' + side).sub(p).multiplyScalar(o.k), l = w.dot(d); return [Math.max(0, Math.min(1, 1.5 - (shaft === UP ? Math.sqrt(Math.max(0, w.lengthSq() - l * l)) : w.length()) / near / 1.4)), l]; });
      const x0 = (p.x - h.x) * o.k, z0 = (p.z - h.z) * o.k; if (turns) a[1] -= st;
      r.push(turns ? x0 * c - z0 * s : x0, (p.y - o.floor) * o.k + .107, turns ? x0 * s + z0 * c : z0, ...a, hold[0][0], hold[1][0], hold[0][1], hold[1][1]);
    }
  });
  return out;
}
// name: clip, prop, from, to, rows. A clip that goes round ends where it began.
const POSES = {
  orc: { Stand: ['Axe'], Guard: ['Axe'], Guard_High: ['Axe'], Guard_Low: ['Axe'], Roar: ['Axe'], Retreat: ['Axe'], Diagonal_Strike: ['Axe', 0, 1.63], Overhead_Chop: ['Axe', 1.17, 2.8], Axe_Counter: ['Axe', 1.93, 3.87], Bow_Ready: [] },
  captain: { Stand: ['Flagstaff'], Carry: ['Flagstaff'], March: ['Flagstaff', 0, 0, 'steps'], Raise_Standard: ['Flagstaff'], Rally: ['Flagstaff'], Lower_Standard: ['Flagstaff'], Lowered: ['Flagstaff'], Turn_Standard: ['Flagstaff', 0, 0, 'turns'], About_Turn: ['Flagstaff', 0, 0, 'turns'], March_Start: ['Flagstaff'], March_Halt: ['Flagstaff'] },
  shield: { Guard: ['Tower_Shield'], Guard_High: ['Tower_Shield'], Brace: ['Tower_Shield'], Brace_Hold: ['Tower_Shield'], Brace_Hit: ['Tower_Shield'], Crouch: ['Tower_Shield'], Crouch_Hold: ['Tower_Shield'], Stand_Up: ['Tower_Shield'], Shield_Walk: ['Tower_Shield', 0, 0, 'steps'] },
  ladder: { Stand: [], Plant_Ladder: [], Foot_Ladder: [] },
  crew: { Idle: [], Winch_Crank: [], Winch_Strain: [], Ram_Swing: [], Ram_Push: [], Load_Stone: ['Siege_Stone'], Lap_Lift: ['Sack', 1.96], Lap_Hold: ['Sack'], Shoulder_Lift: ['Sack', .55] },
  mason: { Stand: [], Reset: [], Hammer_Strike: [], Hammer_High: [], Hammer_High_Pause: [], Mallet_Tap: [], Overhead_Swing: ['Mattock', .73], Overhead_Split: ['Mattock'], Kneel_Down: [], Kneel_Idle: [], Kneel_Hammer: [], Stand_Up: [], Pull_Cord: [], Mattock_Dig: ['Mattock'], Stone_Lift: ['Stone', .5], Stone_Hold: ['Stone'], Stone_Set: ['Stone'] },
  farmer: { Stand: [], Wave: [], Log_Step: ['Axe'], Chop_1: ['Axe'], Chop_2: ['Axe'], Chop_Loop: ['Axe'], Lift_Sack: ['Sack', .9] },
  goblin: { Stand: ['Torch'], Cower: ['Torch'], Torch_Run: ['Torch', 0, 0, 'steps'], Sneak: ['Torch', 0, 0, 'steps'], Shove_Through: ['Torch', 0, 0, 'steps'], Arrow_Stagger: ['Torch'], Torch_Swing: ['Torch'], Final_Dive: ['Torch', .2, 1.3] },
  axeman: { Stand: ['Axe'], Walk: ['Axe', 0, 0, 'steps'], Run: ['Axe', 0, 0, 'steps'], Diagonal_Strike: ['Axe', 0, 1.7], Overhead_Chop: ['Axe', 1.17, 2.8] },
  troll: { Stand: ['Club'], Walk: ['Club', 0, 0, 'steps'], Run: ['Club', 0, 0, 'steps'], Heavy_Chop: ['Club', 0, 1.7], Overhead_Split: ['Club', 2.1, 4.97] },
  footman: { Guard_Right: ['Sword'], Guard_Left: ['Sword'], Walk: ['Sword', 0, 0, 'steps'], Run: ['Sword', 0, 0, 'steps'], Cut: ['Sword', .9, 2.6] },
  archer: { Stand: ['Bow'], Walk: ['Bow', 0, 0, 'steps'], Run: ['Bow', 0, 0, 'steps'] },
  bowman: { Stand: ['Bow'], Walk: ['Bow', 0, 0, 'steps'], Stalk: ['Bow', 0, 0, 'steps'], Run: ['Bow', 0, 0, 'steps'] },
  torch: { Stand: ['Torch'], Ready: ['Torch'], Walk: ['Torch', 0, 0, 'steps'], Chase: ['Torch', 0, 0, 'steps'], Run: ['Torch', 0, 0, 'steps'], Torch_Swing: ['Torch', 0, 1.3], Set_Fire: ['Torch', 0, 4] },
  knight: { Stand: ['Longsword'], Guard: ['Longsword'], Walk: ['Longsword', 0, 0, 'steps'], Run: ['Longsword', 0, 0, 'steps'], Cut: ['Longsword', 1.6, 3.9] },
  villager: { Stand: [], Lift_Bucket: ['Bucket', .87], Set_Down_Bucket: ['Bucket', .65], Duck: [] },
};
// Walks and runs. A farmer and a villager walk and run alike to half a degree, so they share those.
const STRIDES = { goblin: 'Sneak Torch_Run', orc: 'Walk Advance Run', captain: 'March Run', shield: 'Walk Shield_Walk Run', ladder: 'Shoulder_Carry Carry_Run Pair_Carry_Front Pair_Carry_Rear', crew: 'Walk Run Shoulder_Carry Shoulder_Carry_2', mason: 'Walk Run', farmer: 'Strut Walk_Axe Carry_Sack', villager: 'Walk Strut Walk_Brisk Run Carry_Bucket Carry_Sheaf Duck_Walk',
  axeman: 'Walk Advance Run', troll: 'Walk Run', footman: 'Walk Run', archer: 'Walk Run', bowman: 'Walk Stalk Run', torch: 'Walk Chase Run', knight: 'Walk Run' };
/** The trunk through a blow that lands at .55, for blows-data.ts's way of reading them: hips, shoulders, lean ahead, lean to the right, in degrees. */
const BLOWS = { diagonal: ['orc', 'Diagonal_Strike', 0, .93, 1.63], overhead: ['orc', 'Overhead_Chop', 1.17, 1.98, 2.8], counter: ['orc', 'Axe_Counter', 1.93, 2.78, 3.6], push: ['shield', 'Shield_Push', 1.71, 2.2, 2.9], rush: ['shield', 'Shield_Rush', .1, 1.3, 2], stab: ['shield', 'Thrust', 1.6, 2.07, 2.7], advance: ['shield', 'Advance', 0, .8, 1.6],
  slash: ['footman', 'Cut', .9, 1.6, 2.5], countercut: ['footman', 'Countercut', 1.1, 1.8, 2.5], lunge: ['footman', 'Thrust', .5, 1, 1.7], longcut: ['knight', 'Cut', 1.7, 2.6, 3.7], longthrust: ['knight', 'Thrust', 0, .55, 1.3] };

/** The game's boots are longer than theirs: as a heel comes up or down first, the ankle has to be higher, or the ball of the foot or the heel would go into the ground. */
const HEEL = -.075, DRAWN = 1.2;
function ours(d) {
  const low = (i, s, y, z) => new T.Vector3(0, y, z).applyQuaternion(new T.Quaternion(...d.subarray(i + 73 + s * 4, i + 77 + s * 4)).normalize()).y + d[i + 4 + s * 3] / 8192;
  for (let i = 0; i < d.length; i += 89) for (let s = 0; s < 2; s++) d[i + 4 + s * 3] += Math.round(Math.max(0, .022 - low(i, s, -.085, .125), -low(i, s, -.107, HEEL)) * 8192);
  // Drawn out for a brisker walk the legs run out of length as a heel comes down, and the hips would drop on to it. They sink there little by little instead.
  const y = Array.from({ length: 32 }, (_, i) => d[i * 89 + 1] / 8192), most = y.map((_, i) => { const r = d.subarray(i * 89, i * 89 + 9), q = new T.Quaternion(...d.subarray(i * 89 + 9, i * 89 + 13)).normalize(); return Math.min(...[-1, 1].map(s => { const o = new T.Vector3(s * .105, .01, 0).applyQuaternion(q), a = s < 0 ? 3 : 6, x = (r[a] - r[0]) / 8192 - o.x, z = (r[a + 2] - r[2]) / 8192 * DRAWN - o.z; return r[a + 1] / 8192 + Math.sqrt(.742 ** 2 - x * x - z * z) - o.y; })); });
  for (let k = 0; k < 12; k++) { const was = y.map((v, i) => Math.min(v, most[i])); was.forEach((v, i) => y[i] = (was[(i + 31) % 32] + 2 * v + was[(i + 1) % 32]) / 4); }
  y.forEach((v, i) => d[i * 89 + 1] = Math.round(v * 8192));
}
/** The clip's troll goes along in giant's steps on longer shins than the game's has: as they are, the hips would sink to the knees at every one. */
const SHORT = { troll: .7 };
function shorter(s, by) { if (by === 1) return; s.stride *= by; s.speed *= by; for (let i = 0; i < s.data.length; i += 89) for (const z of [2, 5, 8]) s.data[i + z] = Math.round(s.data[i + z] * by); }
const sets = Object.fromEntries([...Object.entries(SETS).map(([n, f]) => [n, `${process.argv[2]}/${f}-animated.glb`]), ['goblin', process.argv[3]]].map(([n, f]) => { const o = open(f, 'index1_'), rest = o.at(); o.q = (m, b) => m.q(b).multiply(rest.q(b).invert()); return [n, o]; }));
const b64 = a => Buffer.from(Int16Array.from(a, v => Math.max(-32767, Math.min(32767, v))).buffer).toString('base64'), poses = [], strides = [], blows = [], note = [];
for (const [who, clips] of Object.entries(POSES)) for (const [clip, [prop, from = 0, to, way]] of Object.entries(clips)) {
  const o = sets[who], secs = secsOf(o, clip), end = to || secs, n = Math.min(41, Math.max(9, Math.round((end - from) * 10) + 1)), r = rows(o, clip, from, end, n, prop, way);
  poses.push(`'${who}.${clip}': [${+(end - from).toFixed(2)}, ${r[0].length}, '${b64(r.flat())}']`); note.push(`${who}.${clip} ${n}x${r[0].length} hips ${r[0].slice(17, 20)} > ${r.at(-1).slice(17, 20)} prop ${r[0].slice(20)} > ${r.at(-1).slice(20)}`);
}
for (const [who, list] of Object.entries(STRIDES)) for (const clip of list.split(' ')) { const s = sets[who].stride(clip), d = s.data; shorter(s, SHORT[who] ?? 1); ours(d); const by = d.length * EARLY; s.data = Int16Array.from(d, (_, i) => d[(i - by + d.length) % d.length]); strides.push(`'${who}.${clip}': { stride: ${s.stride.toFixed(4)}, speed: ${(s.stride / s.secs).toFixed(3)}, data: '${Buffer.from(s.data.buffer).toString('base64')}' }`); }
for (const [name, [who, clip, a, hit, z]] of Object.entries(BLOWS)) {
  const o = sets[who], out = [], ax = [];
  for (let i = 0; i <= 20; i++) { const p = i / 20, m = o.at(clip, p < .55 ? a + (hit - a) * p / .55 : hit + (z - hit) * (p - .55) / .45), side = b => { const v = new T.Vector3(1, 0, 0).applyQuaternion(o.q(m, b)); return Math.atan2(-v.z, v.x); }, up = m.p('neck').sub(o.hips(m)); out.push(side('pelvis'), side('chest'), Math.atan2(up.z, up.y), Math.atan2(-up.x, up.y)); }
  blows.push(`  ${name}: [${out.map(v => Math.round(v * 57.2958)).join(', ')}],`);
}
writeFileSync('src/game/view/folk-data.ts', `// Generated by scripts/pack-folk.mjs from the animated character sets and the animated goblin. Do not edit by hand.
/** Seconds, columns, and rows in hundredths: the joints as listed in folkPoses.ts, and after them what is in hand. */
export const POSES: Record<string, readonly [number, number, string]> = {\n  ${poses.join(',\n  ')},\n};
/** Strides as in gait-data.ts. */
export const STRIDES = {\n  ${strides.join(',\n  ')},\n};
/** The trunk through a blow, as in blows-data.ts. */
export const BLOWS = {\n${blows.join('\n')}\n} as const;\n`);
console.log(note.join('\n')); console.log(blows.join('\n'));

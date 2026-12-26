// The grappler's crawl, the throw of her hook and the way over the edge of a wall, out of grappler-animated.glb: node scripts/pack-grappler-moves.mjs <file.glb>. Writes src/game/view/grappler-moves.ts.
// Her model and the people of the game are not built alike. So what bears on the ground is kept, elbows, hands, knees and boots, and the joints between are bent anew for the game's own arms and legs.
import { writeFileSync } from 'node:fs';
import * as T from 'three';
import { open } from './person-clips.mjs';

const UA = .27, FA = .255, THIGH = .41, SHIN = .333, NECK = .48, ACROSS = .25, HIPS = .105, HIP = .84;
const { j, at, k, hips, floor } = open(process.argv[2], 'fingers_'), rest = at(), V = (x, y, z) => new T.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), SIDES = [['R', -1], ['L', 1]];
const long = clip => Math.max(...j.animations.find(a => a.name === clip).samplers.map(s => j.accessors[s.input].max[0]));
const turned = (m, n) => m.q(n).multiply(rest.q(n).invert()), euler = q => new T.Euler(0, 0, 0, 'YXZ').setFromQuaternion(q).toArray().slice(0, 3);
/** Her sculpted face looks down and to her left. */
const FACE = new T.Quaternion().setFromEuler(new T.Euler(-8 * Math.PI / 180, -17 * Math.PI / 180, 0, 'YXZ')).invert();
/** The turn that lays a limb along a and folds it at its end towards b, forwards like an elbow or backwards like a knee. */
const limb = (a, b, fold) => { a = a.clone().normalize(); b = b.clone().normalize(); const bend = a.angleTo(b), z = b.clone().addScaledVector(a, -a.dot(b)).normalize().multiplyScalar(fold), y = a.clone().negate(); return [new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z), y, z)), bend]; };
/** Of the two ways to write a turn the one nearest the row before. */
const near = (r, c, was) => { if (!was) return; const w = v => v.map((x, i) => was[c + i] + wrap(x - was[c + i])), all = [w([r[c], r[c + 1], r[c + 2]]), w([Math.PI - r[c], r[c + 1] + Math.PI, r[c + 2] + Math.PI])], far = v => v.reduce((a, x, i) => a + Math.abs(x - was[c + i]), 0); (far(all[0]) <= far(all[1]) ? all[0] : all[1]).forEach((x, i) => { r[c + i] = x; }); };
/** p moved sideways until it is l from o. */
const reach = (o, p, l, s) => { const y = p.y - o.y, z = T.MathUtils.clamp(p.z - o.z, -l * .97, l * .97), r = l * l - y * y - z * z; return V(o.x + s * Math.sqrt(Math.max(.0004, r)), p.y, o.z + z); };
/** The knee between a hip and an ankle, out to the side and as low as y. */
const beside = (o, a, y, s) => {
  const d = a.clone().sub(o), l = Math.min(d.length(), (THIGH + SHIN) * .998), h = d.normalize(), c = (THIGH ** 2 + l * l - SHIN ** 2) / 2 / l, r = Math.sqrt(Math.max(1e-6, THIGH ** 2 - c * c)), u = h.clone().cross(V(0, 1, 0)).normalize(); if (u.x * s < 0) u.negate();
  const w = h.clone().cross(u); if (w.y < 0) w.negate(); const m = o.clone().addScaledVector(h, c), f = Math.asin(T.MathUtils.clamp((y - m.y) / r / Math.max(.001, w.y), -1, 1)); return m.addScaledVector(u, r * Math.cos(f)).addScaledVector(w, r * Math.sin(f));
};
const rows = (clip, n, pose) => { let was; return Array.from({ length: n }, (_, i) => { const r = pose(at(clip, long(clip) * i / (n - 1)), i / (n - 1)); near(r, 6, was); near(r, 10, was); for (const c of [14, 18]) near(r, c, was); was = r; return r; }); };

/** Columns: hips to the left, up and ahead; trunk forward and turned; head down (3 of the trunk), head turned; then for each arm, the right one first, its turn and elbow, and for each leg its turn and knee. */
const seen = [];
function crawls(m, u) {
  const h = hips(m).multiplyScalar(k), up = m.p('upperarm_R').add(m.p('upperarm_L')).multiplyScalar(.5 * k), line = m.p('upperarm_L').sub(m.p('upperarm_R')), pel = h.y - .012, high = .205 + .03 * Math.cos(4 * Math.PI * (u - .285)); // the chest heaves over the elbow that bears, or that would slide
  const yaw = .5 * Math.atan2(-line.z, line.x), pitch = Math.acos((high - pel) / NECK); h.x = -NECK * Math.sin(pitch) * Math.sin(yaw) * .9; // the seat goes from side to side and the chest straight on, over elbows that stay where they are
  const chest = new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ')), inv = chest.clone().invert(), H = V(h.x, pel, h.z), out = [h.x, pel - HIP, h.z, pitch, yaw, 0];
  const face = V(0, 0, 1).applyQuaternion(FACE).applyQuaternion(m.q('head')), marks = []; out[5] = -Math.asin(T.MathUtils.clamp(face.y, -1, 1)) + .12 - pitch / 2; const arms = [], legs = [], shift = NECK * Math.sin(pitch) - (up.z - h.z);
  for (const [n, s] of SIDES) {
    const S = V(s * ACROSS, NECK, 0).applyQuaternion(chest).add(H), E0 = m.p('forearm_' + n).multiplyScalar(k), W0 = m.p('hand_' + n).multiplyScalar(k), E = reach(S, V(0, E0.y, E0.z + shift), UA, s), b = W0.clone().sub(E0); b.y = (W0.y - E.y); const flat = Math.sqrt(Math.max(.001, FA * FA - b.y * b.y)) / Math.hypot(b.x, b.z); b.x *= flat; b.z *= flat;
    const [q, bend] = limb(E.clone().sub(S).applyQuaternion(inv), b.clone().applyQuaternion(inv), 1); arms.push(...euler(q), -bend); marks.push(E, E.clone().add(b));
  }
  for (const [n, s] of SIDES) {
    const S = V(h.x + s * HIPS, pel + .01, h.z), A = m.p('foot_' + n).multiplyScalar(k), K = beside(S, A, m.p('shin_' + n).y * k, s), b = A.clone().sub(K);
    const [q, bend] = limb(K.clone().sub(S), b, -1), a = euler(q); a[2] -= s * .05; legs.push(...a, bend); marks.push(K, K.clone().add(b));
  }
  seen.push(marks); return [...out, ...arms, ...legs];
}
const CRAWL = rows('Crawl', 33, crawls); CRAWL[32] = CRAWL[0].map((v, i) => i > 5 && i < 22 ? v + 2 * Math.PI * Math.round((CRAWL[32][i] - v) / 2 / Math.PI) : v);
const stride = j.animations.find(a => a.name === 'Crawl').extras.groundSpeed_mps * long('Crawl') * k;
{ const slip = seen[0].map((_, c) => { let most = 0; for (let i = 0; i < 32; i++) { const a = seen[i][c], b = seen[i + 1][c]; if (Math.max(a.y, b.y) < seen.reduce((l, r) => Math.min(l, r[c].y), 9) + .003) most = Math.max(most, Math.hypot(b.x - a.x, b.z - a.z + stride / 32)); } return most.toFixed(3); }); console.log('stride', stride.toFixed(3), 'most a bearing point moves on the ground between two rows, elbow hand elbow hand knee ankle knee ankle:', slip.join(' ')); }
/** How far a sole is tipped, toes down. */
const sole = (m, n) => { const d = V(0, 0, 1).applyQuaternion(turned(m, 'foot_' + n)); return -Math.atan2(d.y, Math.hypot(d.x, d.z)); };
/** The trunk of the game is one straight piece from the hips to the shoulders. */
function trunk(m) {
  const h = hips(m).multiplyScalar(k), up = m.p('upperarm_R').add(m.p('upperarm_L')).multiplyScalar(.5 * k).sub(h).normalize(), x = m.p('upperarm_L').sub(m.p('upperarm_R')); x.addScaledVector(up, -x.dot(up)).normalize(); h.y -= .012;
  const chest = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, up, x.clone().cross(up))), [tp, ty, tr] = euler(chest), face = V(0, 0, 1).applyQuaternion(FACE).applyQuaternion(m.q('head'));
  return { h, chest, tp, ty, tr, head: [-Math.asin(T.MathUtils.clamp(face.y, -1, 1)) + .06 - tp / 2, wrap(Math.atan2(face.x, face.z) - ty) * .9] };
}
/** Where the hands and the ankles are, and to which side the elbows and the knees point. Columns, from `from` on the ground: hips to the left, up and ahead; trunk forward, turned, leaning; head down and turned; for each arm, the right one first,
 *  its wrist and the way its elbow points; for each leg its ankle, the way its knee points and how far the sole is tipped. The game bends its own limbs to it.
 *  free: the hands hold on to nothing, and the arms are as far out as hers, if not the hands just where hers are. */
const placed = (m, from, free) => {
  const { h, chest, tp, ty, tr, head } = trunk(m), out = [h.x, h.y - from, h.z, tp, ty, tr, ...head], way = (o, t, j) => { const d = t.clone().sub(o).normalize(), w = j.clone().sub(o); return w.addScaledVector(d, -w.dot(d)).normalize().toArray(); };
  for (const [n, s] of SIDES) {
    const a = m.p('upperarm_' + n), e = m.p('forearm_' + n), w = m.p('hand_' + n), to = way(a, w, e), long = w.distanceTo(a) / (a.distanceTo(e) + e.distanceTo(w)); if (free) w.sub(a).setLength(long * (UA + FA)).add(V(s * ACROSS, NECK, 0).applyQuaternion(chest).add(h)); else w.multiplyScalar(k); out.push(w.x, w.y - from, w.z, ...to);
  }
  for (const [n, s] of SIDES) { const a = m.p('foot_' + n).multiplyScalar(k); out.push(a.x, a.y - from, a.z, ...way(m.p('thigh_' + n).multiplyScalar(k), a, m.p('shin_' + n).multiplyScalar(k)), sole(m, n)); } return out;
};
const each = (clip, n, pose) => Array.from({ length: n }, (_, i) => pose(at(clip, long(clip) * i / (n - 1))));
/** The throw. Two more columns: how far round the hook is, hanging down at 0, and how long its cord. */
const THROW = each('Hook_Throw', 43, m => { const d = m.p('Hook').sub(m.p('Hook_Cord')); return [...placed(m, 0, true), Math.atan2(d.z, -d.y), d.length() * k]; }); THROW.forEach((r, i) => { if (i) r[34] = THROW[i - 1][34] + wrap(r[34] - THROW[i - 1][34]); });
/** Over the edge, seen from the face of the wall and the top of it. */
const MANTLE = each('Over_Top', 46, m => placed(m, 2.86 * k, false)); // a palm that bears is on the stone, and not only near it
for (const r of MANTLE) for (const c of [9, 15]) r[c] = Math.max(.05, r[c] - .08 * (1 - T.MathUtils.smoothstep(r[c], .13, .22)));
const TAKES = { CRAWL, THROW, MANTLE };
const listed = Object.entries(TAKES).map(([n, r]) => `export const ${n} = [\n${r.map(x => `  [${x.map(v => Math.round(v * 100) || 0).join(', ')}],`).join('\n')}\n];`).join('\n');
writeFileSync('src/game/view/grappler-moves.ts', `// Generated by scripts/pack-grappler-moves.mjs from the animated grappler: Crawl, Hook_Throw and Over_Top. Rows in hundredths, columns as said there.
/** How far one round of the crawl takes her, in lengths of her body. */
export const CRAWLS = ${stride.toFixed(4)};
${listed}\n`);
for (const [n, r] of Object.entries(TAKES)) { let jump = 0, w; for (let i = 1; i < r.length; i++) r[i].forEach((v, c) => { const d = Math.abs(v - r[i - 1][c]); if (d > jump) { jump = d; w = `${i}:${c}`; } }); console.log(n, r.length, 'rows of', r[0].length, 'largest step', jump.toFixed(2), 'at', w); }

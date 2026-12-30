// Ungar's and Kael's bodies as ordinary orcs for the battlefield: public/actors/orcUngar.glb and orcKael.glb.
// From the game root: node art/orc-kin.mjs && node scripts/pack-models.mjs public/actors/orcUngar.glb public/actors/orcKael.glb
// Made from the film models in public/campaign/detail/, with their skin weights. The film's joints are rigid;
// here each limb is stretched to the lengths every fighter's bones have, as in actors.mjs, so that hands reach the axe.
import fs from 'node:fs';
import * as T from 'three';
import { MeshoptSimplifier as simplify } from 'three/addons/libs/meshopt_simplifier.module.js';
import { pack } from './packed-mesh.mjs';
import { read } from './tripo-source.mjs';
await simplify.ready;
const V = (...p) => new T.Vector3(...p), SCALE = 1.72, TRIANGLES = 10000;
const marks = JSON.parse(fs.readFileSync(new URL('./feast/road-marks.json', import.meta.url)));
const rest = (base, end, length) => {
  const m = new T.Matrix4().makeTranslation(-base.x, -base.y, -base.z);
  if (!end) return m.premultiply(new T.Matrix4().makeScale(SCALE, SCALE, SCALE));
  const dir = end.clone().sub(base), q = new T.Quaternion().setFromUnitVectors(V(0, -1, 0), dir.clone().normalize()).invert();
  return m.premultiply(new T.Matrix4().makeRotationFromQuaternion(q)).premultiply(new T.Matrix4().makeScale(SCALE, length / dir.length(), SCALE));
};
const smooth = T.MathUtils.smoothstep;
/** In his films Ungar hardly lifts an arm. Swinging an axe, the back of his bare arm would stay with his ribs and the furs over the other one would
 * tear along a line. So the whole bare arm goes with its bones, the furs follow the other arm less and less towards his back, and all of it is evened out over the skin. */
function loosen(p, idx, bones, blend, elbow, palm, along) {
  const n = p.length / 3, own = new Uint32Array(n), first = new Map();
  for (let i = 0; i < n; i++) { const k = `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`; if (!first.has(k)) first.set(k, i); own[i] = first.get(k); }
  let w = new Float32Array(14 * n);
  for (let i = 0; i < n; i++) {
    if (own[i] !== i) continue;
    const o = 14 * i, u = p[3 * i], x = Math.abs(u), y = p[3 * i + 1], z = p[3 * i + 2];
    for (let k = 0; k < 4; k++) w[o + bones[4 * i + k]] += blend[4 * i + k] / 255;
    if (y < (u < 0 ? .25 : .5) || y > .88) continue;
    const [upper, fore, hand, tips] = u < 0 ? [2, 3, 10, 12] : [6, 7, 11, 13], was = w[o + upper] + w[o + fore] + w[o + hand] + w[o + tips], line = .152 + .04 * smooth(.741 - y, 0, .175);
    // Below the elbow there is air between the bare arm and the skirt.
    const gap = y > .54 ? .175 + (.62 - y) * .2 : y > .468 ? .191 + (.54 - y) * .25 : .209, low = smooth(x, gap - .003, gap + .003) * smooth(y, .29, .3);
    const bare = T.MathUtils.lerp(low, smooth(x, line - .019, line + .019) * (1 - smooth(y, .75, .85)), smooth(y, .6, .66)), furs = smooth(x, .1, .2) * smooth(z, -.16, .04) * (1 - smooth(y, .75, .87));
    const now = u < 0 ? bare : T.MathUtils.lerp(was, Math.max(furs, x > .2 && z > -.03 && y < .68 ? was : 0), smooth(y, .6, .66)), rest = 1 - was, f = smooth(V(x, y, z).sub(elbow).dot(along), -.033, .034);
    if (rest > .001) for (let j = 0; j < 14; j++) if (j !== upper && j !== fore && j !== hand && j !== tips) w[o + j] *= (1 - now) / rest; else w[o + j] = 0;
    else w[o] = 1 - now;
    const far = V(x, y, z).sub(palm).dot(along), fist = smooth(far, -.039, .002), curl = smooth(far, .008, .045); // as in principals.mjs
    w[o + upper] = now * (1 - f); w[o + fore] = now * f * (1 - fist); w[o + hand] = now * f * fist * (1 - curl); w[o + tips] = now * f * fist * curl;
  }
  const count = new Uint16Array(n); let next = new Float32Array(14 * n);
  for (const i of idx) count[own[i]] += 2;
  for (let turn = 0; turn < 40; turn++) {
    next.fill(0);
    for (let i = 0; i < idx.length; i += 3) for (let c = 0; c < 3; c++) { const a = 14 * own[idx[i + c]], b = 14 * own[idx[i + (c + 1) % 3]]; for (let j = 0; j < 14; j++) { next[a + j] += w[b + j]; next[b + j] += w[a + j]; } }
    for (let i = 0; i < n; i++) if (own[i] === i) { const y = p[3 * i + 1], k = y > .8 || Math.abs(p[3 * i]) > .19 && y < .55 ? .1 : .6 /* face and hands stay as they are */; for (let j = 0; j < 14; j++) next[14 * i + j] = count[i] ? w[14 * i + j] * (1 - k) + k * next[14 * i + j] / count[i] : w[14 * i + j]; }
    [w, next] = [next, w];
  }
  for (let i = 0; i < n; i++) {
    const row = w.subarray(14 * own[i], 14 * own[i] + 14), order = [...row.keys()].sort((a, b) => row[b] - row[a]).slice(0, 4), sum = order.reduce((s, j) => s + row[j], 0), q = order.map(j => Math.round(255 * row[j] / sum));
    q[0] += 255 - q.reduce((a, b) => a + b); for (let k = 0; k < 4; k++) { bones[4 * i + k] = order[k]; blend[4 * i + k] = q[k]; }
  }
}
for (const [film, name] of [['ungar', 'orcUngar'], ['kael', 'orcKael']]) {
  const [{ p, uv, idx, tex, bones, blend }] = read(`public/campaign/detail/${film}.glb`), m = marks[film];
  const shoulder = V(...m.shoulder), elbow = V(...m.elbow), palm = V(...m.palm), hip = V(.061, .497, 0), knee = V(.071, .264, .005);
  if (film === 'ungar') loosen(p, idx, bones, blend, elbow, palm, palm.clone().sub(elbow).normalize());
  // The middle of the boot over the ankle, as actors.mjs has it.
  const boot = V(); let n = 0;
  for (let i = 0; i < p.length; i += 3) if (p[i + 1] > .046 && p[i + 1] < .084) { boot.add(V(Math.abs(p[i]), 0, p[i + 2])); n++; }
  boot.divideScalar(n).setY(.004).z -= .019;
  const trunk = rest(V(0, .494, hip.z)); trunk.elements[5] = .48 / (shoulder.y - .494); trunk.elements[13] = -.494 * trunk.elements[5];
  const joints = [trunk, rest(V(0, m.neck, m.neckZ))], sides = [-1, 1], at = (v, s) => V(s * v.x, v.y, v.z);
  for (const s of sides) joints.push(rest(at(shoulder, s), at(elbow, s), .27), rest(at(elbow, s), at(palm, s), .255), rest(at(hip, s), at(knee, s), .41), rest(at(knee, s), at(boot, s), .44));
  for (const s of sides) joints.push(rest(at(elbow, s), at(palm, s), .255).premultiply(new T.Matrix4().makeTranslation(0, .255, 0)));
  for (const i of [10, 11]) joints.push(joints[i].clone().premultiply(new T.Matrix4().makeTranslation(0, .045, 0)));
  const [tris, error] = simplify.simplifyWithAttributes(Uint32Array.from(idx), p, 3, Float32Array.from(uv, v => v / 65535), 2, [.07, .07], null, 3 * TRIANGLES, .03, ['Prune']);
  const ids = new Map(), index = [], verts = [], uvs = [], b = [], w = [];
  for (const k of tris) {
    if (!ids.has(k)) {
      ids.set(k, ids.size); verts.push(p[3 * k], p[3 * k + 1], p[3 * k + 2]); uvs.push(uv[2 * k] / 65535, uv[2 * k + 1] / 65535);
      for (let i = 0; i < 4; i++) { b.push(bones[4 * k + i]); w.push(blend[4 * k + i]); }
    }
    index.push(ids.get(k));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); g.setIndex(index); g.computeVertexNormals(); g.computeBoundingBox();
  // One normal for all the corners that meet across a seam of the picture.
  const sums = new Map(), norm = g.attributes.normal, key = i => verts.slice(3 * i, 3 * i + 3).join();
  for (let i = 0; i < norm.count; i++) sums.set(key(i), (sums.get(key(i)) ?? V()).add(V().fromBufferAttribute(norm, i)));
  for (let i = 0; i < norm.count; i++) { const v = sums.get(key(i)).clone(); if (v.length() < .01) v.set(0, 1, 0); v.normalize(); norm.setXYZ(i, v.x, v.y, v.z); }
  await pack('public/actors', name, g, norm.array, uvs, b, w, index, tex, 1024, { inverseBind: joints.map(j => j.toArray()) });
  console.log(name, index.length / 3, 'triangles', ids.size, 'corners, off by', error, 'boot', boot.toArray());
}

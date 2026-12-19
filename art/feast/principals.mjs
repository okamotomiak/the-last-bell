import * as T from 'three';
import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs';
import { MeshoptSimplifier as simplify } from 'three/addons/libs/meshopt_simplifier.module.js';
import { read } from '../tripo-source.mjs';
import { pack } from '../packed-mesh.mjs';
await simplify.ready;
// Unit-height, feet at y = 0, looking towards +Z. Use the full meshes for film
// and a lower-poly live copy. The scene rig has 14 joints for each speaker.
const source = process.argv[2],
  dest = process.argv[3],
  smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b);
const V = (...v) => new T.Vector3(...v);
const bind = (p) => new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z).toArray();
function fit(marks, role) {
  const shoulder = V(...marks.shoulder),
    palm = V(...marks.palm),
    elbow = V(...marks.elbow);
  const b = palm.clone().sub(elbow).normalize();
  const knee = V(0.071, 0.263, 0.005),
    hip = V(0.061, 0.49, 0);
  const joints = [V(0, 0.493, 0), V(0, marks.neck, marks.neckZ || 0)];
  for (const side of [-1, 1]) for (const j of [shoulder, elbow, hip, knee]) joints.push(V(side * j.x, j.y, j.z));
  for (const joint of [palm, palm.clone().addScaledVector(b, 0.034)])
    for (const side of [-1, 1]) joints.push(V(side * joint.x, joint.y, joint.z));
  const inverseBind = joints.map(bind);
  const weight = ([u, y, z]) => {
    const x = Math.abs(u),
      v = V(x, y, z);
    const w = Array(14).fill(0);
    // A continuous shoulder blend, tightening to the gap between sleeve and mantle at the elbow.
    const line = marks.pit + (marks.edge - marks.pit) * smooth(0.741 - y, 0, 0.175);
    // The orcs' hands hang lower than the human bind pose. At the gap
    // below Kael's armpit include the entire forearm, even behind the cloak.
    let sleeve;
    if (role === 'kael') {
      const seam = 0.091 + 0.052 * smooth(0.68 - y, 0, 0.16);
      const edge = 0.006 + 0.019 * smooth(y, 0.63, 0.74);
      sleeve = smooth(x, seam - edge, seam + edge) * smooth(y, 0.31, 0.35) * (1 - smooth(y, 0.746, 0.821));
    } else {
      const orc = role === 'ungar';
      sleeve = smooth(x, line - 0.019, line + 0.019) * smooth(y, orc ? 0.285 : 0.365, orc ? 0.32 : 0.411)
        * (1 - smooth(y, 0.779, 0.868)) * smooth(z, orc ? -0.045 : -0.079, orc ? 0.006 : -0.026);
    }
    // Keep the orcs' ears on the skull, clear of Ungar's shoulder trophy.
    const head = marks.blindRight ? Math.abs(u + 0.018) : x;
    const radius = role === 'kael' ? 0.105 : 0.073;
    const neck = smooth(y, marks.neck - 0.032, marks.neck + 0.022) * (1 - smooth(head, radius, radius + 0.032));
    const f = smooth(v.clone().sub(elbow).dot(b), -0.033, 0.034),
      g = v.sub(palm).dot(b);
    const hand = smooth(g, -0.039, 0.002),
      curl = smooth(g, 0.008, 0.045);
    const offset = u < 0 ? 0 : 4;
    w[2 + offset] = sleeve * (1 - f);
    w[3 + offset] = sleeve * f * (1 - hand);
    w[u < 0 ? 10 : 11] = sleeve * f * hand * (1 - curl);
    w[u < 0 ? 12 : 13] = sleeve * f * hand * curl;
    const cloth = (1 - smooth(z, -0.084, -0.042)) * smooth(y, 0.23, 0.345);
    const leg = (1 - sleeve) * (1 - smooth(y, 0.419, 0.547)) * (1 - 0.8 * cloth);
    const hem = marks.skirt ? 0.118 * smooth(y, marks.skirt - 0.05, marks.skirt + 0.06) : 0;
    const right = smooth(u, -0.03 - cloth * 0.1 - hem, 0.03 + cloth * 0.1 + hem),
      k = 1 - smooth(y, 0.217, 0.304);
    w[4] = leg * (1 - right) * (1 - k);
    w[5] = leg * (1 - right) * k;
    w[8] = leg * right * (1 - k);
    w[9] = leg * right * k;
    w[0] = (1 - sleeve - leg) * (1 - neck);
    w[1] = (1 - sleeve - leg) * neck;
    return w;
  };
  return { inverseBind, weight };
}
const measurements = JSON.parse(fs.readFileSync(new URL('./landmarks.json', import.meta.url)));
fs.mkdirSync('data', { recursive: true });
fs.mkdirSync(dest, { recursive: true });
const selected = process.argv.slice(4);
const full = selected[0] === '--cinematic';
if (full) selected.shift();
const road = JSON.parse(fs.readFileSync(new URL('./road-marks.json', import.meta.url)));
for (const name of selected.length ? selected : Object.keys(measurements)) {
  const [{ p, idx, uv, tex }] = read(path.join(source, name + '.glb'));
  const marks = measurements[name] ?? road[name];
  if (!marks) throw Error('Unmeasured member of the cast');
  const box = new T.Box3().setFromBufferAttribute(new T.BufferAttribute(p, 3)),
    mid = box.getCenter(V()),
    height = box.max.y - box.min.y;
  const points = [],
    xyz = [];
  for (let i = 0; i < p.length; i += 3) {
    const x = (mid.z - p[i + 2]) / height,
      y = (p[i + 1] - box.min.y) / height,
      z = (p[i] - mid.x) / height;
    points.push([x, y, z]);
    xyz.push([x, -z, y]);
  }
  const { inverseBind, weight } = fit(marks, name);
  const pos = Float32Array.from(points.flat());
  const [tris] = full ? [idx] : simplify.simplifyWithAttributes(idx, pos, 3, uv, 2, [0.032, 0.032], null, 3 * 31000, 0.025, ['Prune']);
  const ids = new Map(),
    verts = [],
    uvs = [],
    index = [],
    bones = [],
    blend = [];
  for (const k of tris) {
    if (!ids.has(k)) {
      ids.set(k, verts.length);
      verts.push(points[k]);
      uvs.push(uv[2 * k], uv[2 * k + 1]);
      const w = weight(points[k]),
        order = w
          .map((_, j) => j)
          .sort((a, b) => w[b] - w[a])
          .slice(0, 4),
        total = order.reduce((a, k) => a + w[k], 0);
      const bytes = order.map((k) => Math.round((255 * w[k]) / total));
      bytes[0] += 255 - bytes.reduce((a, x) => a + x, 0);
      if (!bytes.every((v) => Number.isFinite(v) && v >= 0 && v <= 255)) throw Error('Invalid skin');
      bones.push(...order);
      blend.push(...bytes);
    }
    index.push(ids.get(k));
  }
  if (!full && verts.length > 65535) throw Error('Too dense');
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts.flat(), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingBox();
  const sums = new Map(),
    norm = g.attributes.normal;
  for (const [i, v] of verts.entries()) {
    const key = v.join();
    if (!sums.has(key)) sums.set(key, V());
    sums.get(key).add(V().fromBufferAttribute(norm, i));
  }
  for (const [i, v] of verts.entries()) {
    const n = sums.get(v.join());
    if (n.length() > 0.5) {
      n.normalize();
      norm.setXYZ(i, n.x, n.y, n.z);
    }
  }
  await pack(dest, name, g, norm.array, uvs, bones, blend, index, tex, full ? 'source' : 1536, {
    inverseBind,
    lip: marks.lip,
    eyes: marks.eyes,
    role: name,
    left: marks.left,
    right: marks.right,
    mouthX: marks.mouthX,
    halfMouth: marks.halfMouth,
    rightEye: marks.rightEye,
    blindRight: marks.blindRight,
    slope: marks.slope,
  });
  if (full) {
    console.log(name, index.length / 3, 'source triangles');
    continue;
  }
  fs.writeFileSync('data/' + name + '.json', JSON.stringify([xyz, Array.from(uv), Array.from(idx)]));
  await sharp(tex)
    .jpeg({ quality: 96 })
    .toFile('data/' + name + '.jpg');
  console.log(
    name,
    idx.length / 3,
    '->',
    index.length / 3,
    verts.length,
    'vertices',
    g.boundingBox.min.toArray(),
    g.boundingBox.max.toArray(),
  );
}

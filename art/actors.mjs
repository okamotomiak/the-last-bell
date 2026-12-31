import { pack } from './packed-mesh.mjs';
// Offline preparation for the Stonewatch cast. No network requests or generation.
// From the game root: node art/actors.mjs <source-folder> [archer warg ...]
// Supply <unit>.glb originals from Tripo, plus LastBell-Zombie.glb and
// LastBell-Warg-4K.glb. Omit names to rebuild every installed skin.
// For the reference batch, map farmer.glb to villager.glb and the source
// villager.glb to goodwife.glb in the input folder.
// Landmark fitting is specific to these exports (Y up, arms apart). Inspect
// poses before substituting another mesh. Raw art stays outside the game.
import path from 'node:path';
import sharp from 'sharp';
import { MeshoptSimplifier as simplify } from 'three/addons/libs/meshopt_simplifier.module.js';
import { read } from './tripo-source.mjs';
import { elf } from './elf.mjs';
import fs from 'fs';
import * as T from 'three';
const folder = process.argv[2];
if (!folder) throw Error('Expected a source directory');
const names = process.argv.slice(3);
const full = names[0] === '--cinematic';
const output = full ? 'public/campaign/detail' : 'public/actors';
if (full) {
  names.shift();
  if (!names.length) names.push('footman', 'guard', 'villager', 'goodwife');
  fs.mkdirSync(output, { recursive: true });
}
if (!names.length)
  names.push(
    ...fs
      .readdirSync(output)
      .filter((n) => n.endsWith('.glb'))
      .map((n) => n.slice(0, -4)),
  );
function raw(name) {
  // The triangular rig export already faces +Z, is grounded and retains
  // the original painted atlas. Refit the in-game palm and weapon sockets.
  if (!full && name === 'goodwife' && fs.existsSync(path.join(folder, 'villager-motion.glb'))) {
    const [{p, idx, uv, tex}] = read(path.join(folder, 'villager-motion.glb'));
    const points = Array.from({length:p.length/3}, (_,i)=>Array.from(p.slice(i*3,i*3+3)));
    if (idx.length !== 7996*3) throw Error('Unexpected villager remesh');
    return {points,idx,uv,tex};
  }
  let [{ p, idx, uv, tex }] = read(path.join(folder, name === 'zombie' ? 'LastBell-Zombie.glb' : name + '.glb'));
  let points = [];
  // The reinforcements stand on their own ground plane. The first cast was centred on the hips.
  const lift = Math.min(...p.filter((_, i) => i % 3 === 1)) > -0.1 ? 0 : 0.5;
  for (let i = 0; i < p.length; i += 3) points.push([-p[i + 2], p[i + 1] + lift, p[i]]);
  // This one faces +z already.
  if (name === 'griffinKnight') points = points.map(([x, y, z]) => [z, y, -x]);
  return { points, idx, uv, tex };
}

async function atlas() {
  let models = read(path.join(folder, 'LastBell-Warg-4K.glb'));
  let out = { p: [], idx: [], uv: [], part: [] },
    images = [],
    rects = [
      [0, 0, 1024],
      [1024, 0, 1024],
      [0, 1024, 512],
      [512, 1024, 512],
      [1024, 1024, 512],
      [1536, 1024, 512],
      [0, 1536, 256],
      [256, 1536, 256],
      [512, 1536, 256],
      [768, 1536, 256],
      [1024, 1536, 256],
      [1280, 1536, 256],
    ];
  for (const [i, { p, uv, idx, tex }] of models.entries()) {
    const [x, y, size] = rects[i];
    images.push({ input: await sharp(tex).resize(size).png().toBuffer(), top: y, left: x });
    const target = [7200, 3000, 1700, 1250, 1000, 1200, 160, 110, 100, 90, 70, 75][i];
    let [indices, err] = simplify.simplifyWithAttributes(
      idx,
      p,
      3,
      uv,
      2,
      [0.025, 0.025],
      null,
      Math.floor(target * 1.42) * 3,
      0.1,
      ['Prune'],
    );
    console.log(i, indices.length / 3, err);
    const map = new Map();
    for (let k of indices) {
      if (!map.has(k)) {
        map.set(k, out.p.length / 3);
        out.p.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
        out.uv.push((x + size * uv[k * 2]) / 2048, (y + size * uv[k * 2 + 1]) / 2048);
        out.part.push(i);
      }
      out.idx.push(map.get(k));
    }
  }
  out.tex = await sharp({ create: { width: 2048, height: 2048, channels: 3, background: '#35291d' } })
    .composite(images)
    .jpeg({ quality: 94 })
    .toBuffer();
  return out;
}

const V = (...p) => new T.Vector3(...p),
  s = T.MathUtils.smoothstep,
  lerp = T.MathUtils.lerp;
await simplify.ready;
const rest = (base, end, length, scale = 1.72) => {
  let dir = end?.clone().sub(base),
    q = new T.Quaternion();
  if (dir) q.setFromUnitVectors(V(0, -1, 0), dir.clone().normalize());
  return new T.Matrix4()
    .makeScale(scale, dir ? length / dir.length() : scale, scale)
    .multiply(new T.Matrix4().makeRotationFromQuaternion(q.invert()))
    .multiply(new T.Matrix4().makeTranslation(...base.clone().negate().toArray()))
    .toArray();
};
async function wolf() {
  let { part, p, idx, uv, tex } = await atlas();
  let points = part.map((_, i) => p.slice(3 * i, 3 * i + 3));
  const H = 2.22;
  // A continuous undercoat inside the open-backed fur tufts.
  function fill(x, y, z, rx, ry, rz, partId) {
    let a = new T.SphereGeometry(1, 18, 14).scale(rx, ry, rz).translate(x, y, z);
    let offset = points.length;
    for (let i = 0; i < a.attributes.position.count; i++) {
      points.push(V().fromBufferAttribute(a.attributes.position, i).toArray());
      part.push(partId);
      uv.push(0.13 + 0.112 * a.attributes.uv.getX(i), 0.763 + 0.098 * a.attributes.uv.getY(i));
    }
    for (let i of a.index.array) idx.push(i + offset);
  }
  fill(-0.063, 0.228, 0.123, 0.067, 0.081, 0.15, 12);
  fill(-0.062, 0.237, 0.239, 0.063, 0.08, 0.085, 12);
  fill(-0.026, 0.256, -0.135, 0.052, 0.061, 0.113, 12);
  fill(-0.119, 0.218, 0.152, 0.035, 0.079, 0.058, 2);
  fill(0.019, 0.2, 0.158, 0.031, 0.073, 0.05, 4);
  fill(-0.079, 0.19, -0.188, 0.039, 0.078, 0.044, 3);
  fill(0.049, 0.198, -0.19, 0.032, 0.075, 0.042, 5);
  const joints = [
    [-0.024, 0.291, 0],
    [-0.057, 0.307, 0.248],
    [0.034, 0.312, -0.244],
    [-0.057, 0.265, 0.274],
  ].map((a) => rest(V(...a), null, 0, H));
  // Rest shape is crouched, one front paw further forward than the other.
  let legs = [
    [
      [-0.118, 0.296, 0.15],
      [-0.126, 0.155, 0.188],
      [-0.073, 0.031, 0.39],
    ],
    [
      [0.036, 0.296, 0.15],
      [0.049, 0.143, 0.141],
      [0.04, 0.025, 0.25],
    ],
    [
      [-0.07, 0.3, -0.186],
      [-0.088, 0.147, -0.217],
      [-0.098, 0.025, -0.226],
    ],
    [
      [0.075, 0.3, -0.186],
      [0.075, 0.145, -0.228],
      [0.119, 0.025, -0.28],
    ],
  ];
  // Back the split at the haunch with a layer that travels with the femur.
  for (let i = 0; i < 4; i++) {
    const [a, b] = legs[i].map((p) => V(...p)),
      mid = a.clone().lerp(b, 0.42);
    fill(...mid.toArray(), i < 2 ? 0.024 : 0.031, 0.079, i < 2 ? 0.033 : 0.038, 13 + i);
  }
  for (let row of legs) {
    let [a, b, c] = row.map((p) => V(...p));
    joints.push(rest(a, b, 0.405, H), rest(b, c, 0.405, H), rest(c, null, 0, H));
  }
  function weight([x, y, z], i) {
    const k = part[i],
      tail = s(-z, 0.202, 0.36) * s(y, 0.032, 0.16),
      head = s(z, 0.124, 0.32) * s(y, 0.067, 0.127),
      jaw = s(z, 0.316, 0.402) * (1 - s(y, 0.158, 0.204));
    let w = Array(16).fill(0);
    if (k >= 13) {
      let j = k - 13,
        leg = 4 + 3 * j,
        b = legs[j][1];
      let flex = 1 - s(y, b[1] - 0.028, b[1] + 0.011);
      w[leg] = 1 - flex;
      w[leg + 1] = flex;
      return w;
    }
    let id = k === 2 ? 0 : k === 4 ? 1 : k === 3 ? 2 : k === 5 ? 3 : -1;
    if (id >= 0) {
      let front = id < 2,
        l = 4 + id * 3;
      let amt = (1 - s(y, front ? 0.142 : 0.17, front ? 0.264 : 0.294)) * (front ? s(z, -0.015, 0.115) : 1);
      let lower = front ? s(z + 0.165 - y, 0.123, 0.283) : 1 - s(y, 0.115, 0.181);
      let foot = (1 - s(y, 0.031, 0.098)) * (front ? s(z, legs[id][2][2] - 0.09, legs[id][2][2] + 0.016) : 1);
      w[l] = amt * (1 - lower);
      w[l + 1] = amt * lower * (1 - foot);
      w[l + 2] = amt * lower * foot;
      w[0] = (1 - amt) * (1 - head);
      w[1] = (1 - amt) * head;
    } else {
      w[0] = 1 - head - tail;
      w[1] = head * (1 - jaw);
      w[2] = tail;
      w[3] = head * jaw;
    }
    return w;
  }
  return { points, idx, uv, tex, joints, weight };
}
// Fit the shoulders, elbows, knees and grips to each body's own arm span.
// Inverse binds scale the chains to meet the existing weapon and foot sockets.
function man(name) {
  if (name === 'griffinKnight') return elf(raw(name), rest, simplify, full ? 90000 : 9000);
  let { points, idx, uv, tex } = raw(name);
  const troll = name === 'troll',
    dead = name === 'zombie',
    apron = name === 'goodwife',
    worker = apron && points.some(([x]) => Math.abs(x) > .38),
    broad = troll || name === 'orc' || name === 'siegeGiant',
    steep = name === 'stealthGrappler';
  // Set by eye over a plot of the points: arms that hang almost straight down beside a cloak, a shield on the shoulder, or long goblin arms.
  const set = { stealthGrappler: [[.105, .775, .005], [.14, .635, .005], [.158, .485, .03]], siegeGiant: [[.17, .785, 0], [.265, .63, -.01], [.335, .47, .025]], powderGoblin: [[.118, .725, -.028], [.185, .595, -.006], [.262, .468, .072]] }[name]?.map(a => V(...a));
  const sample = (f, which) => {
    let a = points.filter(f);
    if (!a.length) throw Error(name + ' missing landmark ' + which);
    return V(...[0, 1, 2].map((k) => a.reduce((t, p) => t + (k ? p[k] : Math.abs(p[k])), 0) / a.length));
  };
  // This export is in a T-pose. The rolled cuffs sit below the arm's
  // centreline, so round them over the biceps before the arms rotate down.
  if (worker) {
    for (const p of points) {
      const x = Math.abs(p[0]);
      if (x < 0.085 || p[1] < 0.7) continue;
      const cuff = s(x, 0.1, 0.16) * (1 - s(x, 0.18, 0.193));
      p[1] += (0.798 - p[1]) * cuff * 0.18 + cuff * 0.009;
    }
  }
  const tip = Math.max(...points.map((p) => Math.abs(p[0])));
  // The new cast rests in a low A-pose. The old shoulder-height cutoff
  // sampled only the outer edge of a bent sleeve when it crossed the elbow.
  const arm = (x, low = 0.46) => sample((p) => Math.abs(Math.abs(p[0]) - x) < 0.015 && p[1] > low, x);
  // The troll's arms hang nearly vertically. The farthest point on X
  // is its forearm, and its fingers extend below the knees.
  const shoulder = set ? set[0] : troll ? V(.185,.745,-.024) : apron && !worker ? V(.101,.775,.001) : worker
    ? V(0.103, 0.794, -0.021)
    : dead
      ? V(0.114, 0.779, -0.027)
      : arm(broad ? 0.152 : 0.133, .691);
  // The socket belongs in the palm. A dropped arm projects a shorter
  // finger length on X than a T-pose does.
  const reach = arm(tip - 0.038).sub(shoulder).normalize();
  const hand = set ? set[2] : troll ? V(.282,.322,.135) : worker
    ? V(0.407, 0.789, -0.004)
    : dead
      ? V(0.276, 0.531, 0.052)
      : arm(tip - reach.x * (broad ? 0.069 : 0.061));
  let elbow = set ? set[1] : troll ? V(.26,.523,.025) : apron && !worker ? V(.186,.647,.014) : worker
    ? V(0.258, 0.798, -0.025)
    : dead
      ? V(0.201, 0.647, -0.004)
      : arm(lerp(shoulder.x, hand.x, 0.49), lerp(shoulder.y, hand.y, .49) - .078);
  let hip = sample((p) => Math.abs(p[1] - 0.47) < 0.022 && Math.abs(p[0]) < 0.149, 'hip');
  hip.y = 0.497;
  hip.x = Math.max(0.058, hip.x);
  const knee = sample((p) => Math.abs(p[1] - 0.264) < 0.022 && (!troll || Math.abs(p[0]) < .19), 'knee'),
    foot = sample((p) => p[1] < 0.084 && p[1] > 0.046, 'boot');
  foot.y = 0.004;
  foot.z -= 0.019;
  let neck = troll ? 0.859 : name === 'orc' ? 0.85 : dead ? 0.835 : Math.max(0.831, shoulder.y + 0.069);
  let base = V(0, 0.494, hip.z),
    h = V(0, neck, shoulder.z);
  let trunk = rest(base);
  trunk[5] = 0.48 / (shoulder.y - base.y);
  trunk[13] = -base.y * trunk[5];
  let joints = [trunk, rest(h)];
  for (let sign of [-1, 1]) {
    const flip = (p) => V(sign * p.x, p.y, p.z);
    joints.push(
      rest(flip(shoulder), flip(elbow), 0.27),
      rest(flip(elbow), flip(hand), 0.255),
      rest(flip(hip), flip(knee), 0.41),
      rest(flip(knee), flip(foot), 0.44),
    );
  }
  for (let sign of [-1, 1]) {
    const flip = (p) => V(sign * p.x, p.y, p.z);
    const grip = new T.Matrix4()
      .makeTranslation(0, 0.255, 0)
      .multiply(new T.Matrix4().fromArray(rest(flip(elbow), flip(hand), 0.255)));
    joints.push(grip.toArray());
  }
  // The second bend sits 45 mm past the knuckles, in forearm space.
  // Both pairs fit in the existing sixteen-slot GPU palette.
  if (!dead) for (const i of [10, 11]) {
    joints.push(new T.Matrix4().makeTranslation(0, 0.045, 0)
      .multiply(new T.Matrix4().fromArray(joints[i])).toArray());
  }
  const a = elbow.clone().sub(shoulder).normalize(),
    b = hand.clone().sub(elbow).normalize();
  const foreScale = 0.255 / elbow.distanceTo(hand);
  // Keep the open fingers proportional after retargeting short forearms.
  if (!dead) {
    // On steep A-poses the boots also project past the elbow plane.
    const extent = (p) => (troll ? Math.abs(p[0]) > .204 && p[1] > .18 : Math.abs(p[0]) > elbow.x && p[1] > (steep ? .435 : 0.36))
      ? V(Math.abs(p[0]), p[1], p[2]).sub(hand).dot(b) : 0;
    const length = Math.max(...points.map(extent));
    const shrink = Math.min(1, (broad ? 0.106 : 0.091) / (length * foreScale));
    for (const p of points) {
      const trim = Math.max(0, extent(p)) * (1 - shrink);
      p[0] -= Math.sign(p[0]) * trim * b.x;
      p[1] -= trim * b.y;
      p[2] -= trim * b.z;
    }
  }
  const weight = ([u, y, z]) => {
    let x = Math.abs(u),
      o = u > 0 ? 4 : 0,
      w = Array(joints.length).fill(0);
    let d = V(x, y, z).sub(shoulder),
      t = d.dot(a),
      f = V(x, y, z).sub(elbow).dot(a.clone().add(b).normalize());
    let armLine = shoulder.y + ((x - shoulder.x) * a.y) / a.x;
    let sleeve =
      s(x, shoulder.x - (broad ? 0.046 : 0.042), shoulder.x + 0.046) *
      (1 - s(Math.abs(y - armLine), broad ? 0.094 : 0.069, broad ? 0.155 : 0.113));
    if (x > shoulder.x + 0.064 && y > 0.36) sleeve = 1;
    if (worker) {
      // Keep the collar fixed. Let the underarm crease sooner than the
      // top of the sleeve, and rotate the entire cuff with the upper arm.
      const top = s(y, 0.747, 0.837);
      sleeve = s(x, 0.075 + 0.011 * top, 0.116 + 0.028 * top) * s(y, 0.699, 0.753);
    }
    if (troll) {
      const inside = .191 - .055 * s(y,.56,.76);
      sleeve = s(x,inside-.022,inside+.022) * s(y,.175,.22) * (1-s(y,.72,.823)) * s(z,-.16,-.075);
    }
    if (steep) { // the gap between the arm and the body, measured down the sleeve; the cloth below the hand stays with the hips
      const inside = y > .7 ? .085 : y > .6 ? lerp(.118, .085, (y - .6) / .1) : lerp(.129, .118, Math.max(0, y - .5) / .1);
      sleeve = s(x, inside - .012, inside + .012) * s(y, .425, .45) * (1 - s(y, .79, .845));
    }
    if(apron && !worker) {
      // Follow the sloped sleeve rather than raising the bodice with the arm.
      const edge = .094 + .022 * s(y,.70,.80);
      sleeve = s(x,edge-.025,edge+.03) * s(y,.54,.67);
      if (x > .176 && y > .39) sleeve = 1;
    }
    if (dead)
      sleeve =
        y < 0.714 ? +(x > Math.min(0.17, 0.102 + (0.72 - y) * 0.58)) : s(x, 0.073, 0.146) * (1 - s(y, 0.78, 0.85));
    const head = s(y, neck - 0.04, neck + 0.031) * (1 - s(x, 0.073, broad ? 0.14 : 0.112));
    const e = s(f, -0.04, 0.04);
    const leg = (1 - s(y, 0.407, 0.555)) * (1 - sleeve),
      side = s(u, -0.06, 0.06),
      k = 1 - s(y, 0.216, 0.315);
    w[0] = (1 - leg - sleeve) * (1 - head);
    w[1] = (1 - leg - sleeve) * head;
    const along = V(x, y, z).sub(hand).dot(b);
    const curl = dead ? s(along, -0.017, 0.03) : s(along * foreScale, -0.044, 0.012);
    const distal = dead ? 0 : s(along * foreScale, 0.028, 0.057);
    w[2 + o] = sleeve * (1 - e);
    w[3 + o] = sleeve * e * (1 - curl);
    w[u > 0 ? 11 : 10] = sleeve * e * curl * (1 - distal);
    if (!dead) w[u > 0 ? 13 : 12] = sleeve * e * curl * distal;
    w[4] = leg * (1 - side) * (1 - k);
    w[5] = leg * (1 - side) * k;
    w[8] = leg * side * (1 - k);
    w[9] = leg * side * k;
    return w;
  };
  let p = new Float32Array(points.flat()),
    goal = troll ? 12500 : dead ? 5800 : 8300;
  let [inds] = full || idx.length <= 3 * goal ? [idx] : simplify.simplifyWithAttributes(idx, p, 3, uv, 2, [0.07, 0.07], null, 3 * goal, 0.03, ['Prune']);
  let map = new Map(),
    verts = [],
    uvs = [],
    indices = [];
  for (let k of inds) {
    if (!map.has(k)) {
      map.set(k, verts.length);
      verts.push(points[k]);
      uvs.push(uv[k * 2], uv[k * 2 + 1]);
    }
    indices.push(map.get(k));
  }
  console.log(
    name,
    Math.round(inds.length / 3),
    [shoulder, elbow, hand]
      .map((p) =>
        p
          .toArray()
          .map((n) => n.toFixed(3))
          .join(','),
      )
      .join(' '),
  );
  return { points: verts, idx: indices, uv: uvs, tex, joints, weight };
}
// Weld UV seam duplicates for weight diffusion, then normalize to four
// byte weights per vertex. Their sum must remain 255 after rounding.
// Five steps are for the plain models. scripts/soften-detail.mjs does the rest for the detailed ones, whose corners lie closer together.
function smooth(points, idx, weight, wolf) {
  const ids = new Map(),
    v = points.map((p, i) => {
      let k = p.join();
      if (!ids.has(k)) ids.set(k, { n: new Set(), w: weight(p, i), p });
      return ids.get(k);
    });
  for (let i = 0; i < idx.length; i += 3)
    for (let j = 0; j < 3; j++) {
      let a = v[idx[i + j]],
        b = v[idx[i + ((j + 1) % 3)]];
      a.n.add(b);
      b.n.add(a);
    }
  for (let i = 0; i < 5; i++) {
    for (let a of ids.values()) {
      let l = wolf ? 0.27 : i < 2 ? 0.5 : 0.29;
      a.next = a.w.map((x) => x * (1 - l));
      for (let b of a.n) for (let j = 0; j < a.w.length; j++) a.next[j] += (b.w[j] * l) / a.n.size;
    }
    for (let a of ids.values()) a.w = a.next;
  }
  let bones = [],
    blend = [];
  for (let a of v) {
    let order = a.w
      .map((w, i) => i)
      .sort((i, j) => a.w[j] - a.w[i])
      .slice(0, 4);
    let w = order.map((k) => (a.w[k] > 0.006 ? a.w[k] : 0)),
      total = w.reduce((a, b) => a + b);
    if (!total) throw Error('Weights');
    let q = w.map((x) => Math.round((255 * x) / total));
    q[0] += 255 - q.reduce((a, b) => a + b);
    bones.push(...order);
    blend.push(...q);
  }
  return { bones, blend };
}
// Store the palette lookup in custom attributes so the renderer can draw
// differently posed instances with one material and a single draw call.
async function save(name) {
  let isWolf = name === 'warg';
  let { points, idx, uv, tex, joints, weight } = isWolf ? await wolf() : man(name);
  let { bones, blend } = smooth(points, idx, weight, isWolf);
  let g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingBox();
  const norm = g.attributes.normal.array;
  for (let i = 0; i < norm.length; i += 3)
    if (Math.hypot(norm[i], norm[i + 1], norm[i + 2]) < 0.001) norm[i + 1] = 1;
  if (!full && points.length > 65535) throw Error('Mesh exceeds unsigned short index range');
  await pack(output, name, g, norm, uv, bones, blend, idx, tex, full ? 'source' : isWolf ? 1536 : 1024, {inverseBind:joints});
}

for (let name of names) {
  if (!/^[a-zA-Z]+$/.test(name)) throw Error('Unexpected unit name');
  await save(name);
}

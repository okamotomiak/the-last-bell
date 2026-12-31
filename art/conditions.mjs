// Offline, from the game root: node --experimental-strip-types art/conditions.mjs [names to do only those]
// Render the installed meshes, never the source downloads. One orthographic
// pass writes colour and region together, so a near limb hides a far one.
import { readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HostRig, poseHost, hostSkin } from '../src/game/view/infernal.ts';
import { skinned } from '../src/game/view/infernalPlay.ts';
import { isInfernalKind } from '../src/sim/roster.ts';
import { EngineArt } from '../src/game/view/engines.ts';
import { prepareKit } from '../src/game/view/field-kit.ts';
import { prepareRetinue } from '../src/game/view/retinue.ts';
import { pen } from '../src/game/view/batch.ts';
import { PARTS } from '../src/sim/wounds.ts';
import { engineChart } from '../src/game/condition.ts';
import { articulate } from '../src/game/view/siege.ts';
import { CART } from '../src/game/view/volley.ts';

globalThis.self = globalThis;
globalThis.createImageBitmap = async (blob) => {
  const { data, info } = await sharp(Buffer.from(await blob.arrayBuffer()))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
async function whole(name) {
  const bytes = await readFile('public/' + name + '.glb');
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, ''));
}
const load = async (name) => (await whole(name)).scene;

// Slots are anatomical, not screen left and right. Include jaw, fingers and paws.
const human = [2, 1, 4, 4, 6, 6, 3, 3, 5, 5, 4, 3, 4, 3];
const wolf = [2, 1, 2, 1, 4, 4, 4, 3, 3, 3, 6, 6, 6, 5, 5, 5];
// Beasts name their joints. Wings take the arm slots of anything that has no forelegs.
const slotOf = (j, fore) => /^head|neck/.test(j) ? 0 : /^(upper|fore|shank|foot)L/.test(j) || (!fore && /^wing.L/.test(j)) ? 2 : /^(upper|fore|shank|foot)R/.test(j) || (!fore && /^wing.R/.test(j)) ? 3 :
  /^(thigh|shin|hock|pad)L/.test(j) ? 4 : /^(thigh|shin|hock|pad)R/.test(j) ? 5 : 1;
function beast(mesh, joints) {
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes, fore = joints.includes('upperL'), regions = [];
  for (let i = 0; i < position.count; i++) {
    const weights = Array(6).fill(0);
    for (let k = 0; k < 4; k++) weights[slotOf(joints[skinIndex.getComponent(i, k)], fore)] += skinWeight.getComponent(i, k);
    regions.push(1 + weights.indexOf(Math.max(...weights)));
  }
  return [{ geo: mesh.geometry, mat: mesh.material, transform: new T.Matrix4(), regions }];
}
function demon(gltf, name) {
  const { mesh, rig } = skinned(gltf.scene, gltf.animations), { position, normal, _bones, _blend } = mesh.geometry.attributes;
  const own = (k) => /^(rider|basket|toll|strip|light|chapel|prop)/i.test(k) ? 0 : /^(head|ear|jaw|fuse)/i.test(k) ? 1 : /^(arm|upperarm|shoulder|scapula|wing)/i.test(k) || /^hip.*F$/.test(k) ? (/(-1F?|R)$/.test(k) ? 4 : 3) : /^(hip|thigh)/i.test(k) ? (/(-1|R)$/.test(k) ? 6 : 5) : undefined;
  const slot = (j) => { for (; j; j = j.parent) { const s = own(j.name); if (s !== undefined) return s; } return 2; }, slots = rig.order.map(slot);
  rig.reset(); rig.play('Idle', 0); rig.solve();
  const m = new T.Matrix4(), p = new T.Vector3(), v = new T.Vector3(), sum = new T.Vector3(), turn = new T.Vector3(), regions = [];
  for (let i = 0; i < position.count; i++) {
    const weights = Array(7).fill(0); sum.set(0, 0, 0); turn.set(0, 0, 0);
    for (let k = 0; k < 4; k++) { const w = _blend.getComponent(i, k), j = _bones.getComponent(i, k); if (!w) continue; weights[slots[j]] += w; m.copy(rig.order[j].matrix); sum.addScaledVector(p.fromBufferAttribute(position, i).applyMatrix4(m), w); turn.addScaledVector(v.fromBufferAttribute(normal, i).transformDirection(m), w); }
    const slot = weights.indexOf(Math.max(...weights)); regions.push(name === 'soulReaper' && slot === 2 && position.getY(i) < .69 ? (position.getX(i) > 0 ? 5 : 6) : slot); position.setXYZ(i, ...sum); normal.setXYZ(i, ...turn.normalize());
  }
  return [{ geo: mesh.geometry, mat: mesh.material, transform: new T.Matrix4(), regions }];
}
function figure(mesh, name) {
  if (mesh.userData.pivots) {
    const joints = Object.keys(JSON.parse(mesh.userData.pivots));
    const slots = joints.map(k => {
      if (/^(rider|basket|toll|strip|light|chapel)/.test(k)) return 0;
      if (/^(head|ear|jaw|fuse)/.test(k)) return 1;
      if (/^(arm|elbow|wrist|wing|tip)/.test(k) || k.endsWith('F')) return k.includes('-') ? 4 : 3;
      if (/^(hip|knee|ankle)/.test(k)) return k.includes('-') ? 6 : 5;
      return 2;
    });
    const pos = mesh.geometry.attributes.position;
    const { bones, weights } = hostSkin(mesh.geometry);
    const regions = Array.from({length: pos.count}, (_, i) => {
      const slot = slots[bones.getX(i)];
      return name === 'soulReaper' && pos.getY(i) < .69 && slot === 2 ? (pos.getX(i) > 0 ? 5 : 6) : slot;
    });
    const rig = new HostRig(JSON.parse(mesh.userData.pivots));
    poseHost(rig, name, 0, 0, .61, .26, .12, 3, 3, false);
    rig.write(new Float32Array(16 * joints.length), 0);
    const { normal } = mesh.geometry.attributes;
    const point = new T.Vector3(), face = new T.Vector3(), sample = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      point.set(0,0,0);
      face.set(0,0,0);
      for (let k = 0; k < 4; k++) {
        const weight = weights.getComponent(i,k);
        if (!weight) continue;
        const matrix = rig.order[bones.getComponent(i,k)].matrix;
        point.addScaledVector(sample.fromBufferAttribute(pos,i).applyMatrix4(matrix), weight);
        face.addScaledVector(sample.fromBufferAttribute(normal,i).transformDirection(matrix), weight);
      }
      pos.setXYZ(i,point.x,point.y,point.z);
      face.normalize();
      normal.setXYZ(i,face.x,face.y,face.z);
    }
    return [{ geo: mesh.geometry, mat: mesh.material, transform: new T.Matrix4(), regions }];
  }
  const joints = mesh.userData.joints ?? mesh.geometry.userData.joints;
  if (joints?.includes('padL') && mesh.geometry.attributes.skinIndex) return beast(mesh, joints);
  const { position, _bones, _blend } = mesh.geometry.attributes;
  const slots = name === 'warg' ? wolf : human;
  const regions = [];
  // Bring the guard's outstretched arms down to the rest of the cast's low A pose.
  const shoulders = [2, 6].map((i) =>
    new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(mesh.userData.inverseBind[i]).invert()),
  );
  const v = new T.Vector3(),
    z = new T.Vector3(0, 0, 1);
  for (let i = 0; i < position.count; i++) {
    const weights = Array(7).fill(0);
    for (let k = 0; k < 4; k++) weights[slots[_bones.getComponent(i, k)]] += _blend.getComponent(i, k);
    const slot = weights.indexOf(Math.max(...weights)); regions.push(name === 'soulReaper' && slot === 2 && position.getY(i) < .69 ? (position.getX(i) > 0 ? 5 : 6) : slot);
    if (name === 'guard') {
      v.fromBufferAttribute(position, i);
      const s = v.x < 0 ? -1 : 1,
        pivot = shoulders[(s + 1) / 2];
      v.sub(pivot)
        .applyAxisAngle(z, -s * 0.79 * (weights[3] + weights[4]))
        .add(pivot);
      position.setXYZ(i, v.x, v.y, v.z);
    }
  }
  if (name === 'guard') mesh.geometry.computeVertexNormals();
  return [{ geo: mesh.geometry, mat: mesh.material, transform: new T.Matrix4(), regions }];
}

// Group the same moving subassemblies that EngineArt hides at each lost bit.
const components = {
  ram: [['ramRoof'], ['ramLog'], ['ramWheels']],
  tower: [['towerTop', 'ramp'], ['towerFront'], ['towerWheels']],
  mangonel: [['arm']],
  catapult: [['arm']],
  trebuchet: [['tArm', 'weight', 'pouch']],
  ballista: [['limb']],
  rocks: [],
  volley: [['bow', 'prod', 'quarrel', 'cord']],
};
/** The volley cart has a model of its own. Its bows, bolts and strings are drawn over it by EngineArt. */
async function cart(art) {
  const root = await load('siege/volley'), { groups } = JSON.parse(JSON.stringify(root.children[0].userData));
  const geo = root.children[0].geometry, { position } = geo.attributes, bone = geo.attributes._bones, regions = [], v = new T.Vector3();
  const at = { wheelL: [-CART.wheel[0], ...CART.wheel.slice(1)], wheelR: [...CART.wheel], drum: [0, ...CART.axle], lever: [...CART.lever] };
  for (let i = 0; i < position.count; i++) {
    const { label, bit } = groups[bone.getX(i)], to = at[label];
    regions.push(bit ? 1 : 0);
    if (label === 'raid') position.setXYZ(i, 0, 0.6, 0); // the raiders' boards are not on the castle's cart
    if (to) { v.fromBufferAttribute(position, i); position.setXYZ(i, v.x + to[0], v.y + to[1], v.z + to[2]); }
  }
  // the last cord is the pole of the pennant, which has no place on the plate
  const over = machine(art, 'volley', 1).filter((m) => m.key !== 'volley' && m.key !== 'flag');
  over.splice(over.findLastIndex((m) => m.key === 'cord'), 1);
  return [{ geo, mat: root.children[0].material, transform: new T.Matrix4(), regions }, ...over];
}
function machine(art, name, wind) {
  for (const b of art.all) b.begin();
  pen.reset();
  art.draw(name, ['ballista', 'mangonel', 'rocks', 'volley'].includes(name), new T.Matrix4(), wind, 0, 0.35);
  const meshes = [];
  for (const [key, b] of Object.entries({ ...art.f, ...art.p, cord: art.cord })) {
    // The floating pennants have no anchor on the fitted artillery frames.
    if (['catapult', 'mangonel', 'trebuchet'].includes(name) && key === 'flag') continue;
    const slot = 1 + components[name].findIndex((group) => group.includes(key));
    for (let i = 0; i < b.n; i++) {
      if (key === 'cord' && ['catapult', 'mangonel', 'trebuchet'].includes(name) && i === b.n - 1) continue;
      const transform = new T.Matrix4(),
        m = b.mesh;
      m.getMatrixAt(i, transform);
      meshes.push({
        key,
        geo: m.geometry,
        mat: Array.isArray(m.material) ? m.material[0] : m.material,
        transform,
        slot,
        tint: new T.Color().fromBufferAttribute(m.geometry.attributes.iCol, i),
      });
    }
  }
  return meshes;
}

/** Each siege tower has a model of its own, with a number on every point for the part it moves with. */
async function tower(name, wind) {
  const mesh = (await load('siege/' + name)).children[0], { position, normal, _bones } = mesh.geometry.attributes, { groups } = mesh.userData;
  const rig = new Map(groups.map((g) => [g.label, new T.Matrix4()])), v = new T.Vector3(), regions = [];
  articulate(name, rig, new T.Matrix4(), wind);
  for (let i = 0; i < position.count; i++) {
    const { label, bit } = groups[_bones.getX(i)], at = rig.get(label);
    regions.push(bit ? 1 + Math.log2(bit) : 0);
    v.fromBufferAttribute(position, i).applyMatrix4(at);
    position.setXYZ(i, v.x, v.y, v.z);
    v.fromBufferAttribute(normal, i).transformDirection(at);
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  return [{ geo: mesh.geometry, mat: mesh.material, transform: new T.Matrix4(), regions }];
}

// An orthographic z-buffer also works on headless machines without WebGL.
// Calculate key, sky fill and rim per vertex, sample the original UVs per pixel.
function project({ geo, transform, mat, regions, slot, tint }, view, bounds) {
  const mv = view.clone().multiply(transform),
    normal = new T.Matrix3().getNormalMatrix(mv);
  const { position, uv, aCol, aS } = geo.attributes;
  const tex = mat.map?.image,
    vertices = [];
  for (let i = 0; i < position.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(mv);
    const n = new T.Vector3().fromBufferAttribute(geo.attributes.normal, i).applyMatrix3(normal).normalize();
    bounds.expandByPoint(p);
    const light = Math.max(0, -0.48 * n.x + 0.66 * n.y + 0.58 * n.z);
    const rim = (1 - Math.abs(n.z)) ** 3;
    const c = aCol ? new T.Color().fromBufferAttribute(aCol, i) : new T.Color(1, 1, 1);
    if (aS?.getZ(i) && tint) c.multiply(tint);
    c.convertLinearToSRGB();
    if (!tex) c.multiplyScalar(0.84);
    vertices.push({
      x: p.x,
      y: -p.y,
      z: p.z,
      u: uv?.getX(i),
      v: uv?.getY(i),
      slot: regions?.[i] ?? slot,
      r: c.r * (0.7 + 0.83 * light),
      g: c.g * (0.73 + 0.72 * light),
      b: c.b * (0.81 + 0.58 * light),
      rim: rim * 54,
    });
  }
  return { vertices, tex, index: geo.index?.array };
}

function paint({ vertices: v, tex, index }, width, depth, rgba, labels) {
  const length = index?.length ?? v.length;
  for (let i = 0; i < length; i += 3) {
    const a = v[index?.[i] ?? i],
      b = v[index?.[i + 1] ?? i + 1],
      c = v[index?.[i + 2] ?? i + 2];
    const bx = b.x - a.x,
      by = b.y - a.y,
      cx = c.x - a.x,
      cy = c.y - a.y,
      det = bx * cy - cx * by;
    if (Math.abs(det) < 1e-8) continue;
    const left = Math.ceil(Math.min(a.x, b.x, c.x)),
      right = Math.max(a.x, b.x, c.x);
    const top = Math.ceil(Math.min(a.y, b.y, c.y)),
      bottom = Math.max(a.y, b.y, c.y);
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const B = ((x - a.x) * cy - (y - a.y) * cx) / det,
          C = ((y - a.y) * bx - (x - a.x) * by) / det,
          A = 1 - B - C;
        if (A < 0 || B < 0 || C < 0) continue;
        const z = A * a.z + B * b.z + C * c.z,
          k = y * width + x;
        if (z <= depth[k]) continue;
        depth[k] = z;
        // Majority label at blended seams, with a crisp boundary between bones.
        labels[k] =
          a.slot === b.slot
            ? C > 0.5
              ? c.slot
              : a.slot
            : a.slot === c.slot
              ? B > 0.5
                ? b.slot
                : a.slot
              : b.slot === c.slot
                ? A > 0.5
                  ? a.slot
                  : b.slot
                : A > B && A > C
                  ? a.slot
                  : B > C
                    ? b.slot
                    : c.slot;
        let j = 0;
        if (tex) {
          const u = A * a.u + B * b.u + C * c.u,
            t = A * a.v + B * b.v + C * c.v;
          j =
            3 *
            (Math.floor((u - Math.floor(u)) * tex.width) +
              tex.width * Math.floor((t - Math.floor(t)) * tex.height));
        }
        const rim = A * a.rim + B * b.rim + C * c.rim;
        rgba[4 * k] = (tex?.data[j] ?? 255) * (A * a.r + B * b.r + C * c.r) + rim + 5;
        rgba[4 * k + 1] = (tex?.data[j + 1] ?? 255) * (A * a.g + B * b.g + C * c.g) + rim * 0.94 + 4;
        rgba[4 * k + 2] = (tex?.data[j + 2] ?? 255) * (A * a.b + B * b.b + C * c.b) + rim * 0.84 + 4;
        rgba[4 * k + 3] = 255;
      }
  }
}

async function plate(name, meshes, count, w, h, yaw = 0, pitch = 0) {
  const bounds = new T.Box3(),
    aa = 3,
    width = w * aa,
    height = h * aa;
  const view = new T.Matrix4().makeRotationX(pitch).multiply(new T.Matrix4().makeRotationY(yaw));
  const parts = meshes.map((m) => project(m, view, bounds));
  const center = bounds.getCenter(new T.Vector3()),
    size = bounds.getSize(new T.Vector3());
  const scale = 0.95 * Math.min(width / size.x, height / size.y);
  const depth = new Float32Array(width * height).fill(-Infinity),
    labels = new Uint8Array(depth.length);
  const rgba = new Uint8ClampedArray(depth.length * 4);
  for (const part of parts) {
    for (const p of part.vertices) {
      p.x = width / 2 + scale * (p.x - center.x);
      p.y = height / 2 + scale * (p.y + center.y);
    }
    paint(part, width, depth, rgba, labels);
  }
  // A fine parchment keyline separates leather, dark hair and iron from the HUD.
  for (let i = 0; i < depth.length; i++) {
    if (depth[i] !== -Infinity) continue;
    const d = aa * 2;
    if (
      depth[i - d] > -Infinity ||
      depth[i + d] > -Infinity ||
      depth[i - width * d] > -Infinity ||
      depth[i + width * d] > -Infinity
    )
      rgba.set([254, 220, 151, 199], i * 4);
  }
  const layers = [];
  for (let slot = 0; slot <= count; slot++) {
    if (slot) {
      if (!labels.includes(slot)) throw Error(name + ' missing region ' + slot);
      for (let k = 0; k < labels.length; k++) {
        rgba[4 * k] = rgba[4 * k + 1] = rgba[4 * k + 2] = 255;
        if (labels[k] !== slot) {
          rgba[4 * k + 3] = 0;
          continue;
        }
        // Separate adjacent injuries even when every limb is marked.
        const edge =
          labels[k - aa] !== slot ||
          labels[k + aa] !== slot ||
          labels[k - width * aa] !== slot ||
          labels[k + width * aa] !== slot;
        rgba[4 * k + 3] = edge ? 75 : 255;
      }
    }
    const input = await sharp(rgba, { raw: { width, height, channels: 4 } })
      .resize(w, h)
      .png()
      .toBuffer();
    layers.push({ input, left: slot * w, top: 0 });
  }
  await sharp({ create: { width: w * (count + 1), height: h, channels: 4, background: '#0000' } })
    .composite(layers)
    .webp({ quality: 90, alphaQuality: 100 })
    .toFile('public/condition/' + name + '.webp');
}
const only = process.argv.slice(2);
for (const file of (await readdir('public/actors')).filter((f) => f.endsWith('.glb') && (!only.length || only.includes(f.slice(0, -4))))) {
  const name = file.slice(0, -4),
    host = isInfernalKind(name) && await whole('actors/' + name), drawn = host && host.animations.length ? demon(host, name) : undefined,
    mesh = drawn ? { material: drawn[0].mat, userData: {} } : (await load('actors/' + name)).children[0];
  if (host) mesh.material.map = { image: await createImageBitmap(new Blob([await readFile('public/actors/infernal/'+name+'.webp')])) };
  await plate(
    name,
    drawn ?? figure(mesh, name),
    PARTS.length,
    ...(['warg', 'hellhound', 'griffin', 'warhorse', 'bayHorse'].includes(name) ? [384, 240, -0.96, 0.24] : ['batSwarm', 'giantEagle', 'harpy', 'wyvern', 'gargoyle', 'pitLord', 'succubus'].includes(name) ? [384, 240, 0, 0.12] : [name === 'troll' || name === 'siegeGiant' ? 304 : 240, 384]),
  );
}
const art = new EngineArt();
art.install(prepareRetinue(await load('retinue')));
art.installKit(prepareKit(await load('field-kit')));
for (const [name, yaw, pitch, wind] of [
  ['catapult', 1.04, 0.34, 0.56],
  ['mangonel', 1.04, 0.34, 0.55],
  ['trebuchet', 1.14, 0.24, 0.4],
  ['ram', 1.03, 0.23, 0],
  ['tower', 0.59, 0.28, 0.38],
  ['bastion', 0.59, 0.28, 0.5],
  ['ballista', 0.26, 0.94, 0.32],
  ['rocks', 0.56, 0.56, 0],
  ['volley', 0.75, 0.42, 1],
]) {
  if (only.length && !only.includes(name)) continue;
  await plate(
    name,
    name === 'bastion' || name === 'tower' ? await tower(name, wind) : name === 'volley' ? await cart(art) : machine(art, name, wind),
    engineChart(name, 0).rows.length,
    ...(['tower', 'bastion'].includes(name) ? [288, 368] : [320, 256]),
    yaw,
    pitch,
  );
}

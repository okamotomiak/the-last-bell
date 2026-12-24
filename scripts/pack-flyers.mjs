// node scripts/pack-flyers.mjs <folder of source GLBs> [warhorse bayHorse griffin eagle bat harpy wyvern]
// Fits a skeleton to each still sculpt and writes public/actors/<name>.glb: one skinned mesh in metres, facing +z, with
// its joints in the mesh's extras. No clips ship: src/game/view/mountRig.ts moves them. The sculpts stand turned, curled or
// in mid step. That does not matter: the solver turns every bone from where it lies here to where it is wanted.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as T from 'three';
import { rewing, straighten, wing as fitted } from '../art/griffin.mjs';
import { read } from '../art/tripo-source.mjs';

/** Mirrors a chain to the other side. */
const flip = a => a.map(([x, ...r]) => [-x, ...r]);
/** Per kind: source, heading of the sculpt in degrees, metres per unit, triangles, picture, the way feathers or skin hang from
 *  the wing bones, and chains of joints. A chain is [names, parent, points, thickness], one point more than names. */
const leg = ['upper', 'fore', 'shank', 'foot'], hind = ['thigh', 'shin', 'hock', 'pad'], wing = ['wingA', 'wingB', 'wingC'], claw = ['thigh', 'shin', 'pad'];
const names = (list, s) => list.map(n => n + s);
const KINDS = {
  warhorse: { source: 'warhorse', yaw: 0, scale: 3.36, tris: 11000, px: 1024, chains: [
    [['pelvis', 'spine', 'chest'], '', [[0, .42, -.15], [0, .42, 0], [0, .42, .13], [0, .42, .24]], .075],
    [['neck1', 'neck2'], 'chest', [[0, .45, .21], [.02, .53, .30], [.035, .585, .385]], .045], [['head'], 'neck2', [[.035, .585, .385], [.055, .44, .475]], .035],
    [['tail1', 'tail2'], 'pelvis', [[0, .49, -.24], [0, .41, -.36], [0, .22, -.47]], .02],
    [names(leg, 'L'), 'chest', [[.05, .38, .21], [.06, .29, .19], [.062, .175, .2], [.062, .06, .195], [.062, .01, .23]], .018], [names(leg, 'R'), 'chest', [[-.05, .38, .23], [-.06, .29, .235], [-.066, .175, .265], [-.07, .06, .262], [-.072, .01, .3]], .018],
    [names(hind, 'L'), 'pelvis', [[.05, .4, -.17], [.065, .28, -.15], [.07, .2, -.265], [.07, .065, -.275], [.07, .01, -.24]], .022], [names(hind, 'R'), 'pelvis', [[-.05, .4, -.15], [-.065, .28, -.11], [-.068, .2, -.19], [-.068, .065, -.19], [-.07, .01, -.15]], .022]] },
  bayHorse: { source: 'raider-horse', yaw: 0, scale: 2.95, tris: 11000, px: 1024, chains: [
    [['pelvis', 'spine', 'chest'], '', [[0, .46, -.18], [0, .45, -.03], [0, .45, .12], [0, .45, .23]], .08],
    [['neck1', 'neck2'], 'chest', [[0, .49, .2], [0, .575, .3], [0, .635, .385]], .05], [['head'], 'neck2', [[0, .635, .385], [0, .49, .475]], .035],
    [['tail1', 'tail2'], 'pelvis', [[0, .53, -.28], [0, .4, -.385], [0, .13, -.45]], .02],
    [names(leg, 'L'), 'chest', [[.055, .4, .21], [.062, .3, .2], [.068, .185, .205], [.075, .07, .19], [.08, .01, .225]], .018], [names(leg, 'R'), 'chest', [[-.055, .4, .23], [-.062, .3, .25], [-.068, .185, .26], [-.075, .07, .255], [-.085, .01, .29]], .018],
    [names(hind, 'L'), 'pelvis', [[.055, .42, -.21], [.07, .3, -.2], [.08, .21, -.315], [.085, .075, -.325], [.09, .01, -.28]], .022], [names(hind, 'R'), 'pelvis', [[-.055, .42, -.18], [-.07, .3, -.14], [-.075, .21, -.22], [-.08, .075, -.215], [-.085, .01, -.165]], .022]] },
  griffin: { source: 'griffin', yaw: 49, scale: 4.5, tris: 14000, px: 1024, hang: [0, -1, -.1], chains: [
    [['pelvis', 'spine', 'chest'], '', [[.03, .26, -.17], [.04, .27, -.06], [.055, .26, .04], [.075, .25, .13]], .06],
    [['neck1', 'neck2'], 'chest', [[.07, .29, .11], [.08, .36, .145], [.09, .42, .165]], .05], [['head'], 'neck2', [[.09, .42, .165], [.115, .43, .27]], .035],
    [['tail1', 'tail2', 'tail3'], 'pelvis', [[.04, .26, -.22], [.055, .17, -.29], [.075, .125, -.36], [.11, .17, -.45]], .012],
    [names(leg, 'L'), 'chest', [[.115, .24, .09], [.125, .15, .085], [.14, .05, .095], [.15, .018, .115], [.17, .01, .15]], .02], [names(leg, 'R'), 'chest', [[.03, .24, .13], [.03, .15, .15], [.035, .05, .19], [.04, .018, .215], [.045, .01, .25]], .02],
    [names(hind, 'L'), 'pelvis', [[.09, .25, -.17], [.11, .17, -.15], [.125, .1, -.24], [.135, .018, -.225], [.14, .01, -.185]], .025], [names(hind, 'R'), 'pelvis', [[-.02, .25, -.15], [-.06, .17, -.1], [-.085, .1, -.18], [-.1, .018, -.16], [-.11, .01, -.12]], .025],
].map(([n, from, pts, r]) => [n, from, pts.map(straighten), r]).concat([[names(wing, 'L'), 'chest', fitted(1), .01], [names(wing, 'R'), 'chest', fitted(-1), .01]]) },
  giantEagle: { source: 'eagle', yaw: 90, scale: 3.3, tris: 10000, px: 1024, hang: [0, -1, -.1], chains: [
    [['pelvis', 'chest'], '', [[0, .2, -.01], [0, .29, .01], [0, .38, .02]], .05], [['neck1'], 'chest', [[0, .38, .015], [0, .445, .02]], .035], [['head'], 'neck1', [[0, .455, .02], [-.07, .445, .065]], .025],
    [['tail1'], 'pelvis', [[0, .19, -.05], [0, 0, -.085]], .01],
    ...[1, -1].flatMap(s => { const m = s > 0 ? a => a : flip, k = s > 0 ? 'L' : 'R'; return [[names(claw, k), 'pelvis', m([[.05, .25, .01], [.06, .165, .02], [.063, .125, .035], [.07, .08, .075]]), .02],
      [names(wing, k), 'chest', m([[.07, .37, -.01], [.18, .39, -.025], [.29, .425, -.045], [.49, .42, -.08]]), .01]]; })] },
  batSwarm: { source: 'bat', yaw: 90, scale: 1.3, tris: 3200, px: 512, hang: [0, -1, -.15], chains: [
    [['pelvis', 'chest'], '', [[0, .08, -.045], [0, .14, -.02], [0, .21, .01]], .05], [['head'], 'chest', [[0, .225, .02], [0, .225, .09]], .035],
    ...[1, -1].flatMap(s => { const m = s > 0 ? a => a : flip, k = s > 0 ? 'L' : 'R'; return [[['pad' + k], 'pelvis', m([[.05, .1, -.01], [.07, .01, -.02]]), .008],
      [names(wing, k), 'chest', m([[.06, .215, .005], [.145, .215, .015], [.21, .305, .03], [.49, .24, -.02]]), .006]]; })] },
  harpy: { source: 'harpy', yaw: 90, scale: 2.67, tris: 13000, px: 1024, hang: [0, -1, -.05], chains: [
    [['pelvis', 'chest'], '', [[0, .33, .01], [0, .41, .015], [0, .52, .015]], .05], [['neck1'], 'chest', [[0, .52, .015], [0, .56, .03]], .025], [['head'], 'neck1', [[0, .56, .03], [0, .645, .04]], .035],
    [names(claw, 'L'), 'pelvis', [[.05, .33, .03], [.06, .2, .06], [.065, .09, .085], [.075, .03, .125]], .015], [names(claw, 'R'), 'pelvis', [[-.05, .33, .02], [-.06, .2, 0], [-.065, .09, .01], [-.075, .03, .05]], .015],
    [names(wing, 'L'), 'chest', [[.09, .5, -.02], [.19, .515, -.03], [.31, .575, -.035], [.485, .4, -.065]], .01], [names(wing, 'R'), 'chest', flip([[.09, .5, -.02], [.19, .515, -.03], [.31, .575, -.035], [.485, .4, -.065]]), .01]] },
  wyvern: { source: 'wyvern', yaw: 85, scale: 4.1, tris: 14000, px: 1024, hang: [0, -.7, -.7], chains: [
    [['pelvis', 'spine', 'chest'], '', [[-.075, .245, -.06], [-.05, .27, -.02], [-.03, .3, .025], [0, .325, .065]], .03],
    [['neck1', 'neck2'], 'chest', [[0, .325, .065], [.02, .355, .1], [.04, .39, .135]], .028], [['head'], 'neck2', [[.04, .39, .135], [.09, .38, .205]], .018],
    [['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6', 'tail7'], 'pelvis', [[-.1, .23, -.09], [-.19, .185, -.19], [-.25, .11, -.17], [-.21, .035, -.07], [-.1, .012, 0], [.03, .03, .06], [.12, .085, .12], [.225, .125, .205]], .014],
    [names(claw, 'L'), 'pelvis', [[-.03, .235, -.05], [.005, .195, .005], [-.01, .155, -.075], [.02, .08, -.045]], .014], [names(claw, 'R'), 'pelvis', [[-.11, .235, -.04], [-.12, .195, 0], [-.145, .155, -.07], [-.17, .08, -.05]], .014],
    [names(wing, 'L'), 'chest', [[.02, .315, .04], [.13, .32, .03], [.24, .4, .13], [.505, .21, .08]], .008], [names(wing, 'R'), 'chest', [[-.05, .34, .05], [-.16, .35, .04], [-.185, .45, .12], [-.495, .41, .03]], .008]] },
};

await MeshoptSimplifier.ready;
const [folder, ...only] = process.argv.slice(2);
for (const kind of only.length ? only : Object.keys(KINDS)) await pack(kind, KINDS[kind]);

async function pack(kind, K) {
  const [raw] = read(join(folder, K.source + '.glb')), V = (...a) => new T.Vector3(...a);
  new T.BufferAttribute(raw.p, 3).applyMatrix4(new T.Matrix4().makeRotationY(-K.yaw * Math.PI / 180));
  const { p, uv, idx, tex, part } = kind === 'griffin' ? await rewing(raw) : raw;
  const [ids] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), Float32Array.from(p), 3, Float32Array.from(uv), 2, [.05, .05], null, K.tris * 3, .02, ['Prune']);
  const joints = [], parents = [], rest = [], tips = [], thick = [];
  for (const [list, from, pts, r] of K.chains) list.forEach((n, i) => { parents.push(joints.indexOf(i ? list[i - 1] : from)); joints.push(n); rest.push(V(...pts[i])); tips.push(V(...pts[i + 1])); thick.push(r); });
  const hang = K.hang && V(...K.hang).normalize();

  // Weigh each place once: UV seams split corners.
  const places = new Map(), of = new Map(), at = [], piece = [];
  for (const i of ids) if (!of.has(i)) { const k = [0, 1, 2].map(j => Math.round(p[i * 3 + j] * 20000)).join() + (part?.[i] ?? ''); if (!places.has(k)) { places.set(k, at.length); at.push(V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])); piece.push(part?.[i]); } of.set(i, places.get(k)); }
  const ab = V(), av = V();
  let W = at.map((v, i) => {
    const w = joints.map((n, j) => {
      if (part && piece[i] !== (n.startsWith('wing') ? n.endsWith('L') ? 1 : 2 : 0)) return 0;
      ab.subVectors(tips[j], rest[j]); av.subVectors(v, rest[j]);
      const wide = n.startsWith('wing'), out = wide && hang.dot(av);
      // Feathers and skin hang from the arm: how far below it they are says nothing about which bone they are on.
      if (wide && out > 0) av.addScaledVector(hang, -out * .9);
      const t = T.MathUtils.clamp(av.dot(ab) / ab.lengthSq(), 0, 1), d = Math.max(0, av.addScaledVector(ab, -t).length() - thick[j]);
      return 1 / (d + .004) ** 5;
    });
    const sum = w.reduce((a, b) => a + b); return w.map(x => x / sum);
  });
  const near = at.map(() => new Set());
  for (let i = 0; i < ids.length; i += 3) for (let j = 0; j < 3; j++) { const a = of.get(ids[i + j]), b = of.get(ids[i + (j + 1) % 3]); if (a !== b) { near[a].add(b); near[b].add(a); } }
  for (let r = 0; r < 5; r++) W = W.map((w, i) => w.map((x, j) => { let s = 0; for (const n of near[i]) s += W[n][j]; return near[i].size ? x * .5 + .5 * s / near[i].size : x; }));

  const verts = [...of.keys()], index = new Map(verts.map((v, i) => [v, i])), n = verts.length;
  const position = Float32Array.from({ length: n * 3 }, (_, i) => p[verts[i / 3 | 0] * 3 + i % 3] * K.scale), skin = new Uint8Array(n * 4), weight = new Uint8Array(n * 4);
  verts.forEach((v, i) => {
    const w = W[of.get(v)], top = w.map((_, j) => j).sort((a, b) => w[b] - w[a]).slice(0, 4), sum = top.reduce((a, j) => a + w[j], 0); let left = 255;
    for (let k = 3; k >= 0; k--) { const q = k ? Math.round(w[top[k]] / sum * 255) : left; skin[i * 4 + k] = top[k]; weight[i * 4 + k] = q; left -= q; }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(position, 3)); g.setIndex(Array.from(ids, v => index.get(v)));
  // Shade across seams, so weld before taking normals.
  const sum = at.map(() => V()), a = V(), b = V(), c = V();
  for (let i = 0; i < ids.length; i += 3) { const [x, y, z] = [0, 1, 2].map(j => of.get(ids[i + j])); a.copy(at[x]); b.copy(at[y]).sub(a); c.copy(at[z]).sub(a); b.cross(c); for (const q of [x, y, z]) sum[q].add(b); }
  const normal = Float32Array.from(verts.flatMap(v => { const q = sum[of.get(v)]; if (q.lengthSq() < 1e-20) q.set(0, 1, 0); return q.clone().normalize().toArray(); }));

  const chunks = [], bufferViews = [], accessors = []; let size = 0;
  const view = a => { const buf = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc(-buf.length & 3); chunks.push(buf, pad); bufferViews.push({ buffer: 0, byteOffset: size, byteLength: buf.length }); size += buf.length + pad.length; return bufferViews.length - 1; };
  const accessor = (a, parts, more) => accessors.push({ bufferView: view(a), componentType: a instanceof Float32Array ? 5126 : a instanceof Uint16Array ? 5123 : 5121, count: a.length / parts, type: parts === 1 ? 'SCALAR' : 'VEC' + parts, ...more }) - 1;
  const box = new T.Box3().setFromArray(position), flat = l => l.flatMap(v => v.toArray().map(x => +(x * K.scale).toFixed(4)));
  const primitive = { material: 0, attributes: { POSITION: accessor(position, 3, { min: box.min.toArray(), max: box.max.toArray() }), NORMAL: accessor(normal, 3),
    TEXCOORD_0: accessor(Float32Array.from(verts.flatMap(v => [uv[v * 2], uv[v * 2 + 1]])), 2), JOINTS_0: accessor(skin, 4), WEIGHTS_0: accessor(weight, 4, { normalized: true }) }, indices: accessor(Uint16Array.from(ids, v => index.get(v)), 1) };
  const image = view(await sharp(tex).resize(K.px).jpeg({ quality: 87 }).toBuffer());
  const out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [primitive], extras: { joints, parents, rest: flat(rest), tips: flat(tips), hang: K.hang } }], buffers: [{ byteLength: size }], bufferViews, accessors,
    images: [{ bufferView: image, mimeType: 'image/jpeg' }], textures: [{ source: 0 }], materials: [{ name: kind, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: .84 }, doubleSided: !!K.hang }] };
  const json = Buffer.from(JSON.stringify(out)), pad = Buffer.alloc(-json.length & 3, 32), head = Buffer.alloc(20), bin = Buffer.alloc(8), dest = `public/actors/${kind}.glb`;
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + pad.length + size, 8); head.writeUInt32LE(json.length + pad.length, 12); head.write('JSON', 16); bin.writeUInt32LE(size); bin.write('BIN\0', 4);
  writeFileSync(dest, Buffer.concat([head, json, pad, bin, ...chunks]));
  execFileSync(process.execPath, ['scripts/pack-models.mjs', dest], { stdio: 'inherit' });
  console.log(kind, n, 'corners,', ids.length / 3, 'triangles,', joints.length, 'joints');
}

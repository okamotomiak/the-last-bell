// Offline only. Copy this script and sources.json to an empty scratch folder.
// npm i @gltf-transform/{core,extensions,functions}@4.5.1 meshoptimizer@1.3 sharp
// node pack.mjs /downloads /game/public/campaign [road court mill ford abbey flora]
// For Acts II and III copy crossing.json too, then pass crossing as the only group.
// For furnishings copy furnishings.json, put Elder.glb and Younger.glb (decoded)
// under /downloads/Blender, run foundry.py on the bronze source into
// /downloads/casting/bell.glb and put the two Poly Haven 1K JPG texture pairs
// (Diffuse and nor_gl suffixes) in /downloads. Pass furnishings as the only group.
// Input: /downloads/<code>/<Sketchfab UID>.glb, never credentials or signed URLs.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  metalRough,
  flatten,
  join,
  prune,
  simplify,
  weld,
  meshopt,
  mergeDocuments,
  unpartition,
  getBounds,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
const [input, output, ...groups] = process.argv.slice(2);
const extra = groups.find((name) => ['crossing', 'furnishings'].includes(name));
if (extra && groups.length !== 1) throw new Error('Pack each later set separately to preserve credits.');
const manifest = (extra || 'sources') + '.json';
const items = JSON.parse(fs.readFileSync(new URL(manifest, import.meta.url), 'utf8'));
const creditFile = (extra || 'props').toUpperCase() + '-CREDITS.txt';
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const logger = new Logger(Logger.Verbosity.WARN);
const io = new NodeIO()
  .setLogger(logger)
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const special = {
  bronze: 1024,
  olderChild: 768,
  youngerChild: 768,
  turret: 768,
  stallion: 1536,
  cart: 1024,
  throne: 1024,
  team: 768,
  oak: 768,
  arches: 768,
  mill: 768,
  lesson: 768,
  barrel: 384,
  grain: 384,
  order: 512,
};
const changes = {
  bronze: 'Removed the clapper and cut a tapered fracture through the casting in Blender.',
  gateSconce: 'Fitted the bracket to the gate piers and animated a separate flame.',
  firebowl: 'Added coals and a wind-driven flame.',

  forge: 'Cooled the hearth and removed the orange glow for the abandoned workshop.',
  tools: 'Dulled the metal for the unlit workbench.',

  stallion: 'Kept the skeleton, removed the original clips and facial shapes, added a custom walk, bridle and lead.',
  team: 'Removed a disconnected tail mesh, kept the walking pair and harnesses.',
  bridle: 'Refitted the metalwork and leather to the stallion and replaced loose reins with an animated lead.',
  mill: 'Separated the turning wheel from its supports and attached it to the existing mill.',
};
const credits = [
  extra ? 'The Last Bell • Acts II and III • ' + extra : 'The Last Bell • Act I • Scene models and comparison footage',
  'The following models are adapted from Sketchfab under Creative Commons Attribution 4.0.',
  'https://creativecommons.org/licenses/by/4.0/',
  'Changes include rescaling, repositioning, mesh optimization, texture compression, lighting and material adjustments. No endorsement is implied.',
];
for (const [name, m] of Object.entries(items)) {
  if (!m.author) continue;
  credits.push(
    '',
    m.title + ' by ' + m.author + (name === 'stallion' ? ' (https://animalanimator.com/)' : ''),
    m.url,
    m.scene + '.glb / ' + name + (changes[name] ? ' — ' + changes[name] : ''),
  );
}
if (extra === 'furnishings') {
  credits.push('', 'The Last Bell • Ashen Village', 'Two children from the original Edrun character studies, modeled with Tripo HD 3.5 and adapted for the doorway scene.',
    '', 'Poly Haven • CC0 • https://creativecommons.org/publicdomain/zero/1.0/',
    'Stone materials resized and compressed for the gate and bridge.');
  for (const [key, author] of [['castle_wall_slates', 'Rob Tuytel'], ['mossy_cobblestone', 'Sơn Nguyễn']]) {
    credits.push(key + ' by ' + author + ' — https://polyhaven.com/a/' + key);
    for (const type of ['Diffuse', 'nor_gl']) {
      const file = key + '_' + type + '.jpg';
      await sharp(path.join(input, file)).resize(type === 'Diffuse' ? 768 : 512)
        .webp({ quality: 82 }).toFile(path.join(output, file.replace('.jpg', '.webp')));
    }
  }
}
fs.writeFileSync(path.join(output, creditFile), credits.join('\n') + '\n');
for (const group of groups.length ? groups : ['road', 'court', 'mill', 'ford', 'abbey', 'flora']) {
  const result = new Document().setLogger(logger),
    stage = result.createScene(group + 'Set');
  result.getRoot().getAsset().copyright = (extra === 'furnishings' ? 'See ' : 'CC BY 4.0 • see ') + creditFile;
  for (const [name, m] of Object.entries(items)) {
    if (m.scene !== group) continue;
    const child = name === 'olderChild' || name === 'youngerChild';
    const file = child ? 'Blender/' + m.code + '.glb' : name === 'bronze' ? 'casting/bell.glb' : m.code + '/' + m.uid + '.glb';
    const d = await io.read(path.join(input, file));
    const root = d.getRoot(),
      scene = root.listScenes()[0],
      rig = name === 'stallion' || name === 'team';
    if (name === 'pew' || name === 'cattail') await d.transform(metalRough());
    if (name === 'stallion') {
      for (const a of root.listAnimations()) a.dispose();
      for (const mesh of root.listMeshes()) {
        mesh.setWeights([]).setExtras({});
        for (const prim of mesh.listPrimitives()) for (const target of prim.listTargets()) prim.removeTarget(target);
      }
      for (const node of root.listNodes()) node.setWeights([]);
    }
    if (name === 'team') for (const n of root.listNodes()) if (n.getName().startsWith('horse-shire-tail-print')) n.dispose();
    for (const mat of root.listMaterials()) {
      if (mat.getAlphaMode() === 'BLEND' && name !== 'chandelier' && name !== 'lantern')
        mat.setAlphaMode('MASK').setAlphaCutoff(0.38);
      if (name === 'bridle')
        mat.setBaseColorFactor(mat.getName().includes('007') ? [0.54, 0.33, 0.12, 1] : [0.09, 0.031, 0.01, 1]);
      if (!['throne', 'stallion', 'mill', 'oak', 'instrument', 'lantern', 'chandelier', 'cart'].includes(name)) {
        mat.setMetallicRoughnessTexture(null).setMetallicFactor(0.05).setRoughnessFactor(0.79);
      }
      if (name === 'bronze' && mat.getBaseColorTexture())
        mat.setBaseColorFactor([0.88, 0.56, 0.32, 1]).setMetallicFactor(0.23).setRoughnessFactor(0.55);
      if (name === 'basket') mat.setBaseColorFactor([0.49,0.41,0.36,1]);
      if (name === 'forge') mat.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
      if (name === 'tools') mat.setBaseColorFactor([0.48, 0.42, 0.37, 1]).setMetallicFactor(0.27);
      mat.setOcclusionTexture(null);
    }
    await d.transform(prune(), dedup());
    if (!rig && name !== 'mill') await d.transform(flatten(), ...(name === 'cart' ? [] : [join()]), weld());
    if (child) {
      await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.115, error: 0.002 }));
      // Tripo exports face +X. Relax the arms from the A pose and author a
      // relative head turn for each child. Keep the coat hem and feet fixed.
      const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t*t*(3-2*t); };
      for (const mesh of root.listMeshes()) {
        const prim = mesh.listPrimitives()[0], pos = prim.getAttribute('POSITION');
        const deltas = new Float32Array(pos.getCount() * 3);
        for (let i = 0; i < pos.getCount(); ++i) {
          const [x, y, z] = pos.getElement(i, []);
          const arm = smooth((Math.abs(z) - .145) / .065) * smooth((y - .3) / .09) * smooth((.76 - y) / .21);
          pos.setElement(i, [x + .026*arm, y - .011*arm, z - Math.sign(z)*.045*arm]);
          const yaw = smooth((y - .685) / .155) * .39;
          deltas[3*i] = x*(Math.cos(yaw)-1) + z*Math.sin(yaw);
          deltas[3*i+2] = z*(Math.cos(yaw)-1) - x*Math.sin(yaw);
        }
        const delta = d.createAccessor().setType('VEC3').setArray(deltas).setBuffer(pos.getBuffer());
        prim.addTarget(d.createPrimitiveTarget().setAttribute('POSITION', delta));
        mesh.setWeights([0]);
      }
    }
    if (['tent', 'team', 'bundle', 'stallion', 'arches', 'foxglove'].includes(name)) {
      await d.transform(
        simplify({
          simplifier: MeshoptSimplifier,
          ratio: name === 'stallion' ? 0.62 : name === 'tent' ? 0.24 : 0.52,
          error: name === 'stallion' ? 0.0009 : 0.003,
        }),
      );
    }
    for (const tex of root.listTextures()) {
      const color = root.listMaterials().some((mat) => mat.getBaseColorTexture() === tex);
      const max = special[name] || (group === 'flora' ? 384 : 512);
      const res = color ? max : Math.min(512, Math.floor(max / 2));
      const im = sharp(tex.getImage()).resize(res, res, { fit: 'inside', withoutEnlargement: true });
      if (name === 'forge' && color) im.modulate({ saturation: 0.1, brightness: 0.8 });
      if ((await im.metadata()).hasAlpha && color) {
        tex.setImage(await im.png({ palette: true, quality: 88 }).toBuffer()).setMimeType('image/png');
      } else
        tex
          .setImage(
            await im
              .removeAlpha()
              .jpeg({ quality: color ? 86 : 84 })
              .toBuffer(),
          )
          .setMimeType('image/jpeg');
    }
    // Detach the original long loops at the bit. Keep the cheek pieces and
    // metal rings. The lead must instead terminate at the animated palm.
    if (name === 'bridle')
      for (const mesh of root.listMeshes())
        for (const prim of mesh.listPrimitives()) {
          const pos = prim.getAttribute('POSITION'),
            idx = prim.getIndices(),
            ids = idx.getArray(),
            keep = [];
          const node = root.listNodes().find((n) => n.getMesh() === mesh),
            matrix = node.getWorldMatrix();
          for (let i = 0; i < ids.length; i += 3) {
            const tri = Array.from(ids.slice(i, i + 3));
            if (
              tri.every((k) => {
                const [x, y, z] = pos.getElement(k, []);
                return x * matrix[2] + y * matrix[6] + z * matrix[10] + matrix[14] > 1.94;
              })
            )
              keep.push(...tri);
          }
          idx.setArray(new ids.constructor(keep));
        }
    const parent = d.createNode(name).setExtras({ source: m.uid, prop: name });
    for (const n of scene.listChildren()) parent.addChild(n);
    if (!rig && name !== 'bridle' && name !== 'mill') {
      const { min, max } = getBounds(parent);
      parent.setTranslation([-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2]);
      parent.setExtras({ ...parent.getExtras(), size: max.map((v, i) => v - min[i]) });
    }
    scene.addChild(parent);
    const remap = mergeDocuments(result, d);
    stage.addChild(remap.get(parent));
    remap.get(scene).dispose();
  }
  await result.transform(
    unpartition(),
    prune({ keepLeaves: true }),
    dedup(),
    meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 15 }),
  );
  const target = path.join(output, group + '.glb');
  await io.write(target, result);
  console.log(target, fs.statSync(target).size);
}

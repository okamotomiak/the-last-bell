// What a Dornak does, out of its animated model: node scripts/pack-dornak.mjs <dornak-animated.glb>
// Writes src/game/view/dornak-data.ts: every clip as rows of the channels of beastRig.ts, 30 to a second, so that the game can plant the feet and blend a clip with everything else the
// animal does. The bones of the file have the names and places of those in public/actors/dornak.glb. Prints how far the joints of the game's rig then are from the clip's own.
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BeastRig, newPose } from '../src/game/view/beastRig.ts';
import { KEYS, LEG, put, TAIL } from '../src/game/view/dornakClips.ts';

const read = file => { const b = readFileSync(file), end = 20 + b.readUInt32LE(12); return [b, end, JSON.parse(b.toString('utf8', 20, end))]; };
const [, , model] = read('public/actors/dornak.glb'), info = model.meshes[0].extras, [bytes, end, gltf] = read(process.argv[2]);
// Node reads no pictures
gltf.materials = [{}]; delete gltf.images; delete gltf.textures; delete gltf.samplers; bytes.write(JSON.stringify(gltf).padEnd(end - 20), 20, end - 20);
const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, ''), mixer = new T.AnimationMixer(scene), bone = {}; scene.traverse(o => { if (o.isBone) bone[o.name] = o; });
const rig = new BeastRig({ userData: info, geometry: { attributes: { position: new T.BufferAttribute(new Float32Array((info.muzzle + 1) * 3), 3) } } }, 'dornak'), V = () => new T.Vector3(), Q = () => new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ');
// How every bone is turned at rest: as the hide was put on it.
let skin; scene.traverse(o => { if (o.isSkinnedMesh) skin = o; }); const rest = {}; skin.skeleton.bones.forEach((b, i) => { const m = skin.skeleton.boneInverses[i].clone().invert(); rest[b.name] = { p: V().setFromMatrixPosition(m), q: Q().setFromRotationMatrix(m) }; });
for (const n of info.joints) { const d = rest[n].p.distanceTo(rig.rest[rig.id[n]]); if (d > .002) throw Error(`${n} rests ${d.toFixed(3)} m from where the game has it`); }
const p = k => bone[k].getWorldPosition(V()), q = k => { const m = bone[k].matrixWorld, a = V(), b = Q(), c = V(); m.decompose(a, b, c); return b.multiply(rest[k].q.clone().invert()); }, near = (x, was) => x - 2 * Math.PI * Math.round((x - was) / 2 / Math.PI), mix = (a, b, k) => a + (b - a) * k;
const FEET = [['toesL', 'pawL'], ['toesR', 'pawR'], ['padL', 'hockL'], ['padR', 'hockR']], SCALE = 2000, out = [], N = KEYS.length + TAIL + 4 * LEG;
for (const clip of animations.filter(c => c.name !== 'Idle')) {
  mixer.stopAllAction(); const act = mixer.clipAction(clip); act.setLoop(T.LoopOnce, 1); act.clampWhenFinished = true; act.play();
  const n = Math.round(clip.duration * 30) + 1, off = []; let was;
  const rows = Array.from({ length: n }, (_, i) => {
    mixer.setTime(Math.min(clip.duration, i / 30)); scene.updateMatrixWorld(true);
    const D = {}, d = k => { e.setFromQuaternion(q(k)); return D[k] = [e.x, e.y, e.z].map((x, c) => near(x, was?.D[k]?.[c] ?? (k.startsWith('tail') ? D.pelvis[c] : 0))); }, turn = k => 2 * Math.atan2(k.x, k.w);
    const h = d('pelvis'), c = d('chest'), H = d('head'), N1 = d('neck1'), N2 = d('neck2'), pitch = (h[0] + c[0]) / 2, flex = c[0] - h[0], yaw = (h[1] + c[1]) / 2, bend = c[1] - h[1], roll = (h[2] + c[2]) / 2, twist = c[2] - h[2], o = p('spine2').sub(rig.rest[rig.id.spine2]), y = o.y - rig.hip * .12 * flex;
    const ear = q('head').invert().multiply(q('earL')); e.setFromQuaternion(ear); const ears = -e.x / .25, wide = V().setFromMatrixScale(bone.chest.matrixWorld);
    const bones = ['neck1', 'neck2', 'head'].reduce((s, k) => s + bone[k].position.distanceTo(bindOffset(k)), 0);
    const r = [o.x, y, o.z, pitch, yaw, roll, flex, bend, twist, N1[0] - mix(c[0], H[0], .35), N2[1] - mix(c[1], H[1], .68), H[0], H[1] - yaw, H[2] - roll, near(turn(q('head').invert().multiply(q('jaw'))), 0) / .5, ears, Math.max(wide.x, wide.y, wide.z) > 1.0005 ? wide.x - 1 : wide.x - 1, bones / .4];
    for (let k = 1; k < 5; k++) { const t = d('tail' + k); r.push(t[0] - h[0] * (1 - k * .2), t[1] - h[1] * (1 - k * .18)); }
    FEET.forEach(([ball, paw], l) => { const v = p(ball), b = rig.rest[rig.id[ball]], room = T.MathUtils.lerp(T.MathUtils.clamp(1 + y / (rig.hip * .45), .4, 1), 1, 0), at = r.length; r.push((v.x - rig.home[l].x) * rig.limbs[l].side, (v.y - b.y) / room, v.z - rig.home[l].z, near(turn(q(paw)), was?.r[at + 3] ?? 0), near(turn(q(ball)), was?.r[at + 4] ?? 0)); });
    was = { D, r }; const pose = newPose(); pose.paw.forEach((w, l) => { w[0] = rig.home[l].x; w[2] = rig.home[l].z; w[5] = .5; }); rig.whip.fill(0); put(pose, rig, r, 1, 1); rig.solve(pose);
    if (bones < .004) for (const k of ['pelvis', 'spine2', 'chest', 'head', 'jaw', 'tail4', 'pawL', 'toesR', 'hockL', 'padR', 'foreL', 'shinR']) off.push([rig.at[rig.id[k]].distanceTo(p(k)), k, i]);
    return r.map(x => Math.round(x * SCALE) || 0);
  });
  off.sort((a, b) => b[0] - a[0]); console.log(clip.name.padEnd(7), n, 'rows, off by', (off.reduce((a, x) => a + x[0], 0) / off.length).toFixed(3), 'm, at most', off.slice(0, 3).map(x => x[0].toFixed(2) + ' ' + x[1] + ' ' + x[2]).join(', '));
  // Column by column as steps from the row before; those that never change are left out.
  const cols = Array.from({ length: N }, (_, c) => c).filter(c => rows.some(r => Math.abs(r[c]) > 2)), raw = new Int16Array(cols.length * n); let o = 0; for (const c of cols) for (let i = 0, last = 0; i < n; i++) { raw[o++] = rows[i][c] - last; last = rows[i][c]; }
  out.push(`  ${clip.name}: { rows: ${n}, cols: ${JSON.stringify(cols)}, data: '${Buffer.from(raw.buffer).toString('base64')}' },`);
}
/** Where a bone hangs from its parent at rest. */
function bindOffset(k) { const up = bone[k].parent.name; return rest[k].p.clone().sub(rest[up].p).applyQuaternion(rest[up].q.clone().invert()); }
writeFileSync('src/game/view/dornak-data.ts', `// Generated by scripts/pack-dornak.mjs from the animated Dornak: its clips, 30 rows to a second, in parts of SCALE. Read by dornakClips.ts, which says what the columns are.\nexport const SCALE = ${SCALE}, CLIPS = {\n${out.join('\n')}\n};\n`);

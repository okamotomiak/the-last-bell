// Trolls, bears and zombie bears that lose a limb or the head: what is drawn, on which tick, and where it ends up.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { path, stage } from './beasts.ts';
import { LEGS, type Beast, type Body } from '../src/game/view/beastRig.ts';
import { loader } from '../src/game/view/gltf.ts';
import { Wildlife } from '../src/game/view/wildlife.ts';
import { LamePose } from '../src/game/view/trollLame.ts';
import { tornOff } from '../src/game/view/creatureLimbs.ts';
import { fateOf, goreCues, STUMPS, type Fate } from '../src/game/view/gore.ts';
import { Painter } from '../src/game/view/painter.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../src/game/recording.ts';
import type { BodyMeta } from '../src/sim/tune.ts';
import type { Limb } from '../src/sim/wounds.ts';

const KINDS = ['bear', 'zombear'] as const, HIT = 200;
/** One that walks straight on and loses these limbs at HIT and a second later. */
function lamed(k: 'bear' | 'zombear' | 'troll', limbs: Limb[], pace = .7, old = false) {
  const r = path(k === 'troll' ? 'bear' : k, 900, t => [0, t / 60 * pace - 4, 0]), b = r.bodies[0] as BodyMeta;
  if (k !== 'bear') { b.type = k; b.side = 'raid'; delete b.animal; b.id = k; }
  if (k === 'troll') { b.dims = [.34, 1.4, .34]; for (const f of r.frames) f.xf[1] = Math.round(1.74 * 500); }
  r.wounds = limbs.map((part, i) => ({ tick: old ? 0 : HIT + i * 60, id: b.id, part, how: 'blow', by: '', yaw: 1.6, pitch: 0, off: true, ...(old ? { old: true } : {}) })) as Recording['wounds'];
  r.events = old ? [] : r.wounds!.map(w => ({ tick: w.tick, type: 'hurt', id: b.id, contacts: [], observed: 'torn off', pos: [0, 1, 0] })) as unknown as Recording['events']; r.ended = true; return r;
}
const bases = new Map<Beast, Body>();
async function base(k: Beast) {
  if (bases.has(k)) return bases.get(k)!; const bytes = readFileSync(new URL(`../public/actors/${k}.glb`, import.meta.url)), end = 20 + bytes.readUInt32LE(12), gltf = JSON.parse(bytes.toString('utf8', 20, end)); gltf.materials = [{}]; bytes.write(JSON.stringify(gltf).padEnd(end - 20), 20, end - 20);
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, ''); bases.set(k, scene.children[0] as Body); return bases.get(k)!;
}
/** The real drawing of bears, without a screen. */
async function yard(k: 'bear' | 'zombear', r: Recording) {
  const wild = new Wildlife(new T.Group()), b = r.bodies[0] as BodyMeta, a = new Float32Array(POSE), idx = indexOf(r), blood = { select() { }, stamp: new T.Vector4() };
  const pack = { base: await base(k), pool: [], used: 0, parts: [], shown: 0 } as { pool: { mesh: T.SkinnedMesh; cap?: T.SkinnedMesh }[]; parts: { skin: T.Mesh; end: T.Mesh }[]; shown: number }; (wild as unknown as { packs: Map<string, unknown> }).packs.set(k, pack);
  return (tick: number, gore = true) => {
    wild.begin(); pose(r, 0, tick, frameAt(r, tick), a); wild.draw(k, b, a, 0, tick, .32, 0, 0, false, r, idx, [], blood as never, gore, new Map()); const { mesh, cap } = pack.pool[0];
    return { faces: mesh.geometry.index!.count, cap: !!cap?.visible, parts: pack.parts.slice(0, pack.shown).map(q => { q.skin.updateMatrix(); return { box: new T.Box3().setFromBufferAttribute(q.skin.geometry.attributes.position as T.BufferAttribute).applyMatrix4(q.skin.matrix), low: lowest(q.skin), at: q.skin.position.clone(), turn: q.skin.quaternion.clone() }; }) };
  };
}
const v = new T.Vector3(), lowest = (m: T.Mesh) => { const p = m.geometry.attributes.position; let y = Infinity; for (let i = 0; i < p.count; i++) y = Math.min(y, v.fromBufferAttribute(p, i).applyMatrix4(m.matrix).y); return y; };

test('the stump and the loose limb of a bear both appear on the exact tick, and the limb comes to lie on the ground and stays', async () => {
  for (const k of KINDS) for (const part of ['armL', 'legR'] as const) {
    const at = await yard(k, lamed(k, [part])), before = at(HIT - 1), now = at(HIT); STUMPS.clear(); at(HIT);
    assert.ok(!before.cap && !before.parts.length); assert.ok(now.cap && now.parts.length === 1 && now.faces < before.faces, `${k} ${part}`); assert.ok(STUMPS.has(k + part));
    const rest = at(HIT + 200).parts[0], later = at(890).parts[0]; assert.ok(Math.abs(rest.low) < .05, `${k} ${part} lies ${rest.low} m above the ground`);
    assert.ok(rest.at.distanceTo(later.at) < 1e-3 && rest.at.distanceTo(now.parts[0].at) > .5); const size = rest.box.getSize(new T.Vector3()); assert.ok(size.y < Math.hypot(size.x, size.z), `it stands on end: ${size.toArray()}`);
  }
});
test('a limb lost before this battle shows a stump and nothing flies off', async () => { const s = (await yard('bear', lamed('bear', ['legL'], .7, true)))(60); assert.ok(s.cap); assert.equal(s.parts.length, 0); });
test('with gore off the limb is missing all the same and nothing lies about', async () => { const at = await yard('zombear', lamed('zombear', ['armR'])), s = at(HIT + 5, false); assert.ok(s.cap && !s.parts.length && s.faces < at(HIT - 5, false).faces); });
test('two limbs lie there at once, and after a jump back there is none', async () => { const at = await yard('bear', lamed('bear', ['armL', 'legL'])); assert.equal(at(HIT + 100).parts.length, 2); assert.equal(at(HIT + 30).parts.length, 1); assert.equal(at(HIT - 1).parts.length, 0); });
test('a lost limb is the same from cold as when it is played', async () => {
  for (const k of KINDS) { const r = lamed(k, ['armL', 'legL']), played = await yard(k, r); let last; for (let t = 150; t <= 330; t++) last = played(t); const cold = (await yard(k, r))(330); assert.equal(last!.parts.length, 2); for (const [i, q] of last!.parts.entries()) { assert.ok(q.at.distanceTo(cold.parts[i].at) < 1e-5); assert.ok(q.turn.angleTo(cold.parts[i].turn) < 1e-3); } }
});
/** The dead bear is no animal of anybody's, and the stage looks for one. */
async function posed(k: Beast, r: Recording) { const b = r.bodies[0] as BodyMeta, was = b.animal; b.animal = k as BodyMeta['animal']; const s = await stage(k, r); if (!was) delete b.animal; return s; }
test('on three legs and on two the paws that are left stay where they were put down, and the pose is the same from cold', async () => {
  for (const k of KINDS) for (const limbs of [['armL'], ['legR'], ['armL', 'legR'], ['armR', 'legR']] as Limb[][]) {
    const r = lamed(k, limbs, limbs.length > 1 ? .4 : .75), s = await posed(k, r), was = LEGS.map(() => new T.Vector3()), at = new T.Vector3(); let slid = 0, tucked = [0, 0, 0, 0], planted = 0, stood: number[] = [], bones: T.Matrix4[] = [];
    for (let t = HIT + 130; t < HIT + 400; t++) {
      s.draw(t); const now = s.steps(t).paw.map(p => p.air < 0 ? p.stand : -1);
      LEGS.forEach((l, i) => { s.joint(s.balls[i], at); if (!limbs.includes(l as Limb)) { if (stood[i] > .1 && now[i] > stood[i] && now[i] < .6) { slid = Math.max(slid, Math.hypot(at.x - was[i].x, at.z - was[i].z)); planted++; } assert.ok(at.y > -.05, `${k} ${l} is in the ground`); } else tucked[i] += at.y / 270; was[i].copy(at); }); stood = now;
    }
    bones = s.mesh.skeleton.bones.map(b => b.matrixWorld.clone()); assert.ok(planted > 100); LEGS.forEach((l, i) => { if (limbs.includes(l as Limb)) assert.ok(tucked[i] > .14, `${k} walks on the ${l} it has lost: ${tucked[i]}`); }); assert.ok(slid < .012, `${k} without ${limbs}: a paw slides ${slid} m in a tick`);
    const cold = await posed(k, r); cold.draw(HIT + 399); cold.mesh.skeleton.bones.forEach((b, i) => assert.ok(new T.Vector3().setFromMatrixPosition(b.matrixWorld).distanceTo(new T.Vector3().setFromMatrixPosition(bones[i])) < 1e-3, b.name));
  }
});
/** The pose a troll without a leg takes, and where its hands are in the yard. */
function crawl(r: Recording, pose1: LamePose, t: number) {
  const b = r.bodies[0] as BodyMeta, a = new Float32Array(POSE), K = 2; pose(r, 0, t, frameAt(r, t), a); const place = new T.Vector3(a[0], 0, a[2]), turn = new T.Quaternion(a[3], a[4], a[5], a[6]), code = Math.floor(a[8] + 1e-3);
  const job = pose1.at(r, b, tornOff(r, b.id, t), t, place, turn, K, 0, code, a[8] - code, .3); return job && [job.right, job.left].map(h => h.clone().add(new T.Vector3(0, 0, (job as unknown as { shift: number }).shift)).multiplyScalar(K).applyQuaternion(turn).add(place));
}
test('a troll without a leg hauls itself along by hands that stay where they were put, the same from cold', () => {
  const r = lamed('troll', ['legL'], .5), p = new LamePose(); assert.equal(crawl(r, p, HIT - 1), undefined); let still = [0, 0], went = [0, 0], old: T.Vector3[] | undefined;
  for (let t = HIT + 60; t < 800; t++) { const now = crawl(r, p, t)!; if (old) now.forEach((h, i) => { const d = Math.hypot(h.x - old![i].x, h.z - old![i].z); if (h.y < .19 && old![i].y < .19) { assert.ok(d < .012, `hand ${i} slides ${d} at ${t}`); still[i]++; } else went[i]++; }); old = now; }
  assert.ok(Math.min(...still) > 250 && Math.min(...went) > 60, `${still} down, ${went} in the air`); crawl(r, new LamePose(), 799)!.forEach((h, i) => assert.ok(h.distanceTo(old![i]) < 1e-4));
});
test('a troll shows the stump and the limb on the exact tick, and the limb comes to rest on the ground', () => {
  for (const part of ['armR', 'armL', 'legL'] as const) {
    const r = lamed('troll', [part]), p = new Painter(), art = p.people as unknown as { gore: boolean; rehearsing: boolean; actors: Record<string, { binds: T.Matrix4[] }>; loosePart(f: Fate, ...x: unknown[]): void; put(k: string, m: T.Matrix4, ...x: unknown[]): void }, put = art.put.bind(art), part0 = art.loosePart.bind(art), loose: number[] = [], seen: T.Vector3[] = []; art.gore = true; art.actors.troll.binds = Array.from({ length: 14 }, () => new T.Matrix4()); let flying = false;
    art.loosePart = (f, ...x) => { if (art.rehearsing) return; flying = true; loose.push(f.tick); part0(f, ...x); flying = false; }; art.put = (k, m, ...x) => { if (flying && k === 'stump') seen.push(new T.Vector3().setFromMatrixPosition(m)); put(k, m, ...x); };
    const draw = (t: number) => { loose.length = seen.length = 0; STUMPS.clear(); p.paint({ tick: t, time: t / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); return STUMPS.has('troll' + part); };
    assert.ok(!draw(HIT - 1) && !loose.length); assert.ok(draw(HIT), `${part}: no stump`); assert.deepEqual(loose, [HIT]); draw(HIT + 200); const rest = seen[0].clone(); draw(890); assert.ok(rest.distanceTo(seen[0]) < 1e-3); assert.ok(rest.y > -.05 && rest.y < .5, `${part} lies ${rest.y} m up`);
  }
});
test('a killing blow with a big blade takes heads and limbs off all three, some of the time, and never halves them', () => {
  for (const victim of ['troll', 'bear', 'zombear']) { let head = 0, limb = 0, whole = 0; for (let t = 0; t < 400; t++) for (const part of ['head', 'legL', 'body'] as const) { const f = fateOf({ tick: t, part, how: 'cut', yaw: 1 }, { kind: 'unit', type: 'knight' }, 'Struck', victim, t * 31 + 5); assert.ok(!f.half && !f.burst); if (f.off === 'head') head++; else if (f.off) limb++; else whole++; } assert.ok(head > 40 && limb > 40 && whole > 500, `${victim}: ${head} heads, ${limb} limbs, ${whole} whole`); }
});
test('it is heard on the frame it comes off, and once more as it lands', () => { for (const k of ['troll', ...KINDS] as const) { const r = lamed(k, ['armL']); assert.ok(goreCues(r, HIT - 1, HIT).some(c => c.name === 'rend') && goreCues(r, HIT, HIT + 9).some(c => c.name === (k === 'troll' ? 'bellow' : 'bawl')), k); assert.ok(!goreCues(r, HIT - 40, HIT - 1).length); assert.ok(goreCues(r, HIT + 5, HIT + 150).some(c => c.name === 'thud'), k); } });
test('a troll on its arms and a bear on two legs are heard at every pull, close by, and not while they are whole', async () => {
  const { murmur } = await import('../src/game/murmur.ts'), cam = new T.PerspectiveCamera(50, 16 / 9, .1, 200); cam.lookAt(0, 0, 5); cam.updateMatrixWorld();
  for (const [k, limbs, gore] of [['troll', ['legL'], true], ['troll', ['legL'], false], ['zombear', ['armL', 'legL'], true]] as ['troll' | 'zombear', Limb[], boolean][]) {
    const r = lamed(k, limbs), p = new Painter(); p.people.gore = gore; if (k !== 'troll') (p as unknown as { wildlife: { packs: Map<string, unknown> } }).wildlife.packs.set(k, { base: await base(k), pool: [], used: 0, parts: [], shown: 0 });
    let whole = 0, pulls = 0; for (let t = 100; t < 700; t++) { p.people.noises.length = 0; p.paint({ tick: t, time: t / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); const n = p.people.noises.filter(q => q.what === 'haul').length; if (t < HIT) whole += n; else pulls += n; }
    assert.equal(whole, 0); assert.ok(pulls >= 4 && pulls < 20, `${k}: ${pulls} pulls in eight seconds`);
  }
  const loud = (z: number) => { let v = 0; murmur([{ what: 'haul', type: 'troll', x: 0, y: 0, z, speed: 0 }], cam, 1e6, (n, vol) => { if (n === 'haul') v = vol; }, () => { }); return v; }; assert.ok(loud(3) > .4 && loud(25) === 0);
});

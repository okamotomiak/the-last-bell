import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { graphics } from '../src/game/graphics.ts';
import { field } from '../src/game/view/field.ts';
import { cutMaterial, modelMaterial, woodMaterial, fx } from '../src/game/view/material.ts';
import { HULK_SKIN, SORT, SURFACE_FINISH, sortOf, surface, thin, thinness } from '../src/game/view/surface.ts';
import { bloodMaps, StainLayer } from '../src/game/view/blood.ts';
import { ROLES, vary } from '../src/game/view/variety.ts';
import { samples } from '../src/game/view/warm.ts';
import { ActorBatch, animate } from '../src/game/view/actors.ts';
import { loader } from '../src/game/view/gltf.ts';

const shaderOf = (m: T.Material) => { const { vertexShader, fragmentShader, uniforms } = T.ShaderLib.standard, s = { vertexShader, fragmentShader, uniforms: { ...uniforms } }; m.onBeforeCompile(s as never, null as never); return s; };

test('everybody with a face has skin of some sort, and things have none', () => {
  for (const r of ROLES) assert.ok(sortOf(r) > 0, r);
  assert.equal(sortOf('siegeGiant'), SORT.hulk); assert.equal(sortOf('sword'), SORT.thing); assert.equal(sortOf('boulder'), SORT.thing);
});

test('settings and weather are read at each picture, without a new program', () => {
  const was = graphics.now.skin, soil = field.uSoil.value, s = shaderOf(modelMaterial(new T.MeshStandardMaterial({ name: 'orc' })));
  assert.equal((s.uniforms.uSort as T.IUniform).value, SORT.orc);
  try { for (const n of [0, 1, 2, 3] as const) { graphics.now.skin = n; assert.equal((s.uniforms.uSkin as T.IUniform).value, n); }
    field.uSoil.value = 0; assert.equal(surface.uSnow.value, 1); field.uSoil.value = -1; assert.equal(surface.uSnow.value, 0); } finally { graphics.now.skin = was; field.uSoil.value = soil; }
});

test('a finger is thin and a chest is not', () => {
  const ball = (r: number) => { const t = thinness(new T.SphereGeometry(r, 24, 16)); return t.reduce((a, b) => a + b) / t.length; };
  assert.ok(ball(.01) > .95, 'a nose'); assert.ok(ball(.15) < .01, 'a chest'); assert.ok(ball(.03) > ball(.05));
  const hollow = new T.SphereGeometry(.01, 24, 16); hollow.scale(-1, 1, 1); const n = hollow.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  assert.ok(Math.max(...thinness(hollow)) < .01, 'the inside of a mouth is not');
});

test('thinness goes where it leaves painted people what they were', () => {
  const g = new T.SphereGeometry(.01, 12, 8), n = g.attributes.position.count; g.setAttribute('aS', new T.BufferAttribute(new Float32Array(n * 4).fill(-1), 4)); thin(g);
  for (let i = 0; i < n; i++) { const x = g.attributes.aS.getX(i); assert.ok(x >= 0 && x < .5); assert.equal(g.attributes.aS.getY(i), -1); }
});

test('every piece of the surface finds its place in the shader of three', () => {
  for (const m of [modelMaterial(new T.MeshStandardMaterial({ name: 'knight' })), modelMaterial(new T.MeshStandardMaterial({ name: 'farm' })), cutMaterial('stone', new T.Color()), woodMaterial('timber')]) {
    const f = shaderOf(m).fragmentShader; for (const mark of ['float lbNear', 'float steel =', 'faceDirection;\n  normal = normalize(abs(det)', 'vec3 inside =', 'float across = 1. - saturate']) assert.equal(f.split(mark).length, 2, `${m.name}: ${mark}`);
    assert.equal([...f.matchAll(/uniform[^;]*\bfieldDetail\b/g)].length, 1, m.name);
  }
  assert.ok(shaderOf(fx).fragmentShader.includes('uniform float uSkin') && shaderOf(fx).fragmentShader.includes('vS.x - 9.'));
});

test('houses, camps and farms share one program and keep their own cover', () => {
  const made = ['house', 'camp', 'farm', 'gate'].map(name => modelMaterial(new T.MeshStandardMaterial({ name })));
  assert.equal(new Set(made.map(m => m.customProgramCacheKey() + JSON.stringify(m.defines) + shaderOf(m).fragmentShader)).size, 1);
  assert.deepEqual(made.map(m => (shaderOf(m).uniforms as Record<string, T.IUniform>).uGrain.value), [4, 3, 2, 1]);
});

test('one program for all blades, boards and bows, made before the first of them is drawn', () => {
  const map = new T.Texture(), poses = { value: new T.DataTexture() }; bloodMaps.tLarge.value = map;
  try {
    const all = samples(map, poses).map(o => o.material as T.Material), keys = all.map(m => m.customProgramCacheKey());
    for (const k of ['folk', 'monster', 'guard', 'warg']) assert.ok(keys.includes(`lb-actor-var-${k}-stain-body`), k);
    for (const k of ['lb-shield-stain-kit', 'lb-stonewatch-stain-kit', 'lb-stonewatch', 'lb-grain', 'lb-shot', 'lb-wood', 'lb-cut']) assert.ok(keys.includes(k), k);
    assert.equal(new Set(keys).size, keys.length);
  } finally { bloodMaps.tLarge.value = null; }
});

test('a stand-in for a person is made as people are, and what is made otherwise has another name', () => {
  const map = new T.Texture(), poses = { value: new T.DataTexture() }; bloodMaps.tLarge.value = map;
  const made = (row: boolean) => { const m = modelMaterial(new T.MeshStandardMaterial({ map })); animate(m, poses, false, row); vary(m, 'footman', false); return m; };
  try {
    const person = made(true), engine = made(false), stand = samples(map, poses)[0].material as T.Material;
    assert.match(shaderOf(person).vertexShader, /instanceMatrix\[0\]\[0\]/); assert.doesNotMatch(shaderOf(stand).vertexShader, /return gl_InstanceID/, 'a person takes the row from the instance matrix');
    assert.notEqual(person.customProgramCacheKey(), engine.customProgramCacheKey());
  } finally { bloodMaps.tLarge.value = null; }
});

test('a program made ahead is the very one the fighter would have made', () => {
  const map = new T.Texture(), poses = { value: new T.DataTexture() }; bloodMaps.tLarge.value = map;
  try {
    const made = new Map(samples(map, poses).map(o => { const m = o.material as T.Material; return [m.customProgramCacheKey(), shaderOf(m)]; })); let met = 0;
    for (const role of ROLES) {
      const b = new ActorBatch() as unknown as { surface: T.MeshStandardMaterial; dress(name: string, map: T.Texture): void }; b.dress(role, map);
      const worn = new T.InstancedMesh(new T.BufferGeometry(), b.surface as T.Material, 1); new StainLayer('actor', new T.Vector4()).put(worn, 0);
      const mine = shaderOf(worn.material as T.Material), theirs = made.get((worn.material as T.Material).customProgramCacheKey()); if (!theirs) continue; met++;
      assert.match(mine.vertexShader, /lbRow\(\) \{ return int\(instanceMatrix/, role); assert.equal(theirs.vertexShader, mine.vertexShader, role); assert.equal(theirs.fragmentShader, mine.fragmentShader, role);
    }
    assert.ok(met > 12, `${met}`);
    // and one that finds its row another way has another name, whoever wears it
    const keys = [true, false].map(row => { const m = new T.MeshStandardMaterial(); animate(m, poses, false, row); vary(m, 'footman', false); return m.customProgramCacheKey(); }); assert.notEqual(keys[0], keys[1]);
  } finally { bloodMaps.tLarge.value = null; }
});

test("a giant's red cloth is not taken for skin, nor his skin for cloth", () => {
  const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, [a, b, c, d] = HULK_SKIN.map(Number), skin = (red: number) => step(a, b, red) * (1 - step(c, d, red));
  for (const red of [1.53, 1.69]) assert.ok(skin(red) > .95, `an arm, ${red}`);
  for (const red of [2.58, 3.48, 4.18]) assert.ok(skin(red) < .01, `the skirt, ${red}`);
  const s = shaderOf(modelMaterial(new T.MeshStandardMaterial({ name: 'siegeGiant' }))); assert.ok(s.fragmentShader.includes(`smoothstep(${HULK_SKIN[2]},${HULK_SKIN[3]},pigment.r`));
});

test('the relief is read by size alone, and red wool is never leather on a giant', () => {
  const f = shaderOf(modelMaterial(new T.MeshStandardMaterial({ name: 'siegeGiant', map: new T.Texture() }))).fragmentShader, from = f.indexOf('vec3 lbX = dFdx(P)'), near = f.slice(from, f.indexOf('float patchy =', from));
  assert.ok(near.length > 100); assert.doesNotMatch(near, /textureGrad/, 'filtered along the slant it costs a quarter of the whole picture'); assert.equal(near.match(/textureLod\(map,/g)?.length, 3);
  assert.ok(f.includes(`if (uSort == 3) leather *= 1.-smoothstep(${HULK_SKIN[2]},${HULK_SKIN[3]}`));
});

test('only colour is filtered along the slant, bumps are read by size alone', () => {
  const read = (name: string) => readFileSync(new URL(`../src/game/view/${name}.ts`, import.meta.url), 'utf8');
  assert.match(read('sheet'), /if \(full > 512 && colour\) map\.anisotropy = 4/); assert.match(read('cutStone'), /if \(colour\) \{ t\.anisotropy = 4/); assert.doesNotMatch(read('earth'), /relief\.anisotropy/);
});

test("the sky's edge is faint on a giant's cloth", () => {
  const f = shaderOf(modelMaterial(new T.MeshStandardMaterial({ name: 'siegeGiant', map: new T.Texture() }))).fragmentShader, m = f.match(/cloth\*\(uSort == 3 \? ([.\d]+) : ([.\d]+)\)/);
  assert.ok(m); assert.ok(+m[1] < +m[2] / 3);
});

test('polished plate keeps its shape: the picture hardly dents it', () => {
  const f = shaderOf(modelMaterial(new T.MeshStandardMaterial({ name: 'knight', map: new T.Texture() }))).fragmentShader, m = f.match(/mix\(([.\d]+), ([.\d]+), min\(1\., steel/);
  assert.ok(m); assert.ok(+m[2] <= +m[1] / 3);
});

test('rain runs down a gate that was modelled lying as well as one modelled upright, and not across it', () => {
  // the shader's own three choices, read out of it and worked out here for each way a piece can have been made
  const pick = (name: string) => { const m = SURFACE_FINISH.match(new RegExp(`${name} = (?:abs\\()?ups\\.y >= max\\(ups\\.x, ups\\.z\\) \\? (\\w+) : ups\\.x > ups\\.z \\? \\w+\\.(\\w{3}) : \\w+\\.(\\w{3})`)); assert.ok(m, name); return ['xyz', m[2], m[3]]; };
  for (const name of ['along', 'faces']) { const [upright, onX, onZ] = pick(name); assert.equal(upright[1], 'y'); assert.equal(onX[1], 'x'); assert.equal(onZ[1], 'z'); for (const o of [upright, onX, onZ]) assert.equal([...o].sort().join(''), 'xyz'); }
  assert.match(SURFACE_FINISH, /run = texture\(uN, vec3\(side \* \.62, along\.y \* \.035/, 'long in the way that is up'); assert.match(SURFACE_FINISH, /streak = .*smoothstep\(\.72, \.92, max\(ups/, 'none on what leans');
});

test('the helmet of everybody in plate is drawn as steel, also the relief knight\'s, and the cross on the chest is not', async t => {
  const good = loader.loadAsync; t.after(() => { loader.loadAsync = good; });
  // a spot on the helmet, one on the shin, one on the cross
  const spots = [[0, .95, .05], [.05, .28, .04], [0, .7, .1]], bones = 14, unit = new T.Matrix4().toArray();
  loader.loadAsync = (async () => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(spots.flat(), 3)); g.setAttribute('normal', new T.Float32BufferAttribute(spots.flatMap(() => [0, 0, 1]), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array(6).fill(0), 2));
    g.setAttribute('_bones', new T.Float32BufferAttribute(new Array(12).fill(0), 4)); g.setAttribute('_blend', new T.Float32BufferAttribute(spots.flatMap(() => [1, 0, 0, 0]), 4)); g.setIndex([0, 1, 2]);
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ map: new T.Texture() })); m.userData.inverseBind = Array.from({ length: bones }, () => unit); return { scene: new T.Group().add(m) };
  }) as unknown as typeof loader.loadAsync;
  const marks = async (name: string) => { const b = new ActorBatch() as unknown as { generation: number; ready(n: string, u: string, g: number): Promise<{ geometry: T.BufferGeometry }> }, w = await b.ready(name, '', b.generation), s = w.geometry.attributes.aS; return spots.map((_, i) => s.getY(i)); };
  for (const name of ['knight', 'guard', 'reliefCavalry']) assert.deepEqual(await marks(name), [-1, -1, 0], name);
  assert.equal((await marks('griffinKnight'))[0], 0, 'who rides the griffin is bare-headed');
});

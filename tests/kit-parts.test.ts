import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BufferGeometry, MeshStandardMaterial } from 'three';
import { parts } from '../scripts/pack-kit.mjs';
import { FIGURES } from '../src/game/view/retinue.ts';
import { expectedFiles, YARD } from '../src/game/view/expected.ts';
import { Column } from '../src/game/view/column.ts';
import type { Retinue } from '../src/game/view/retinue.ts';
import { CAMPAIGN } from '../src/sim/campaign.ts';
import { TIMBER } from '../src/game/view/timberSkin.ts';
import { arrivals } from '../src/game/arrivals.ts';

type Glb = { json: { nodes: { name: string; mesh?: number; children?: number[] }[]; scenes: { nodes: number[] }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[]; accessors: { bufferView: number; count: number; min?: number[]; max?: number[] }[]; bufferViews: { byteOffset?: number; byteLength: number; extensions?: { EXT_meshopt_compression: { byteOffset: number; byteLength: number } } }[]; materials: { name: string; pbrMetallicRoughness?: { baseColorTexture?: { index: number } } }[]; textures?: { source: number }[]; images?: { bufferView: number }[] }; bin: Buffer };
const open = (b: Buffer): Glb => { const n = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + n).toString()), bin: b.subarray(28 + n) }; };
const read = (name: string) => fs.readFileSync(new URL('../public/' + name, import.meta.url));
const view = ({ json, bin }: Glb, i: number) => { const v = json.bufferViews[i], m = v.extensions?.EXT_meshopt_compression ?? v, at = m.byteOffset ?? 0; return bin.subarray(at, at + m.byteLength); };

test('the packs of the kit are those that scripts/pack-kit.mjs makes', () => {
  for (const [name, b] of Object.entries(parts())) assert.ok(read(`kit/${name}.glb`).equals(b as Buffer), name);
});

test('every model in a pack is the one of the whole kit, byte for byte, and none is left behind', () => {
  const wholes = ['field-kit.glb', 'retinue.glb', 'stonewatch.glb'].map(n => open(read(n))), seen = new Set<string>(); let compared = 0;
  for (const part of ['yard', 'land', 'castle', 'people', 'figures', 'engines', 'town']) {
    const P = open(read(`kit/${part}.glb`));
    for (const i of P.json.scenes[0].nodes) {
      const n = P.json.nodes[i]; seen.add(n.name); if (!wholes.some(w => w.json.nodes.some(o => o.name === n.name))) { assert.ok(n.mesh === undefined && TIMBER[n.name], n.name); continue; }
      const from = wholes.find((w, k) => w.json.nodes.some(o => o.name === n.name) && (k !== 1 || part === 'figures'))!, o = from.json.nodes.find(o => o.name === n.name)!;
      const same = (a: number, b: number) => {
        const A = P.json.nodes[a], B = from.json.nodes[b];
        if (A.mesh !== undefined) for (const [k, p] of P.json.meshes[A.mesh].primitives.entries()) {
          const q = from.json.meshes[B.mesh!].primitives[k];
          for (const [name, x] of [...Object.entries(p.attributes), ['', p.indices] as const]) { const y = name ? q.attributes[name] : q.indices; assert.ok(view(P, P.json.accessors[x].bufferView).equals(view(from, from.json.accessors[y].bufferView)), n.name + ' ' + name); compared++; }
          const m = P.json.materials[p.material], l = from.json.materials[q.material]; assert.equal(m.name, l.name); const t = m.pbrMetallicRoughness?.baseColorTexture;
          if (t) assert.ok(view(P, P.json.images![P.json.textures![t.index].source].bufferView).equals(view(from, from.json.images![from.json.textures![l.pbrMetallicRoughness!.baseColorTexture!.index].source].bufferView)), n.name);
        }
        A.children?.forEach((c, k) => same(c, B.children![k]));
      };
      same(i, wholes[wholes.indexOf(from)].json.nodes.indexOf(o));
    }
  }
  assert.ok(compared > 500, `${compared}`);
  for (const { name } of wholes[0].json.nodes) if (!['body_pitLid', 'body_pitHole'].includes(name)) assert.ok(seen.has(name), name);
  for (const name of Object.keys(TIMBER)) assert.ok(seen.has(name), name);
  const figures = open(read('kit/figures.glb')).json; assert.deepEqual(figures.scenes[0].nodes.map(i => figures.nodes[i].name).sort(), [...FIGURES].sort());
});

test('what the world puts up by itself is in the parts of the kit it waits for, whatever else has come by then', () => {
  const have = new Set(['yard', 'land', 'castle'].flatMap(p => open(read(`kit/${p}.glb`)).json.nodes.map(n => n.name))), code = fs.readFileSync(new URL('../src/game/view/column.ts', import.meta.url), 'utf8');
  const wants = new Set([...code.matchAll(/'((?:body|land|castle|live|engine|part|town|person)_\w+)'/g)].map(m => m[1])); assert.ok(wants.size > 12 && wants.has('engine_ramWheels'));
  for (const name of wants) assert.ok(have.has(name), name);
});

test('whoever is on the way in a siege has a file that exists', () => {
  const types = ['axeman', 'orc', 'orcbow', 'knight', 'griffinKnight', 'reliefCavalry', 'warg', 'troll', 'golem', 'necromancer', 'zombie', 'batSwarm', 'horseArcher', 'mountedArcher', 'blackKnight', 'harpy', 'wyvern', 'dornak', 'zombear', 'sapper', 'powderGoblin'];
  const files = expectedFiles({ groups: types.map(type => ({ t: 0, count: 1, type })), engines: ['catapult', 'trebuchet', 'ballista', 'mangonel', 'volley', 'ram', 'tower', 'bastion', 'rocks'].map(type => ({ id: type, type, x: 0, z: 0, t: 0 })) } as unknown as Parameters<typeof expectedFiles>[0]);
  for (const f of [...files, ...YARD]) assert.ok(fs.existsSync(new URL('../public' + f, import.meta.url)), f); assert.ok(files.length > 20);
});

test('a column asks for every file its models are in, on every map that has one', () => {
  let maps = 0; const names = (p: string) => open(read(`kit/${p}.glb`)).json.nodes.map(n => n.name), wheels = new Set<string>();
  for (const c of Object.values(CAMPAIGN)) if (c.convoy || c.campaignSite) {
    const s = c.campaignSite ? { ...c, id: c.campaignSite } : c, column = new Column(s), has = new Set(['yard', 'land', ...column.parts].flatMap(names)), missing = new Set<string>(); maps++;
    column.installKit({ get: (k: string) => { if (!has.has(k)) missing.add(k); if (k === 'engine_ramWheels') wheels.add(s.id); return { geometry: new BufferGeometry(), materials: [new MeshStandardMaterial()] }; } } as unknown as Retinue); assert.deepEqual([...missing], [], c.id);
  }
  assert.ok(maps > 5 && wheels.size, `${maps} maps`);
});

test('a yard is complete once nothing is on its way and it has been drawn, and only then goes on with the rest', async () => {
  const done: string[] = [], m = { itemStart: (_: string) => {}, itemEnd: (_: string) => {} }; arrivals.watch(m); arrivals.begin();
  arrivals.later(() => { done.push('later'); }); void arrivals.until(5000).then(() => done.push('open'));
  let go = () => {}; const p = arrivals.hold(new Promise<void>(r => { go = r; })); m.itemStart('a');
  for (let i = 0; i < 9; i++) arrivals.drawn(); assert.ok(!arrivals.ready && arrivals.early); m.itemEnd('a'); go(); await p; await null;
  assert.ok(!arrivals.ready && !arrivals.early); m.itemStart('b'); arrivals.drawn(); assert.ok(!arrivals.ready && arrivals.early); m.itemEnd('b');
  arrivals.drawn(); assert.ok(arrivals.ready); await new Promise(r => { setTimeout(r, 200); }); assert.deepEqual(done, ['open', 'later']);
  arrivals.begin(); arrivals.hold(new Promise(() => {})); const t = performance.now(); await arrivals.until(50); assert.ok(performance.now() - t < 1000 && !arrivals.ready);
});

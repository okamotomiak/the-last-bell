import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDS, buildCost } from '../src/sim/fortifications.ts';
import { SPEC } from '../src/sim/model.ts';
import { listPrice } from '../src/game/editing.ts';

test('a build tile shows what placing it really costs, ties included', () => {
  for (const t of Object.keys(BUILDS) as (keyof typeof BUILDS)[]) assert.ok(listPrice(t) >= buildCost(t), t);
  assert.ok(listPrice('timberWall') > buildCost('timberWall'), 'the timber wall needs ties');
  assert.ok(listPrice('post') > SPEC.post.cost, 'a post is tied to the ground');
  assert.equal(listPrice('stone'), SPEC.stone.cost, 'a dry stone needs no tie');
});

test('every raider has a woodcut portrait', async () => {
  const { PORTRAITS } = await import('../src/game/portraits.ts'), { existsSync } = await import('node:fs');
  for (const t of PORTRAITS) assert.ok(existsSync(new URL(`../public/ui/raiders/${t}.webp`, import.meta.url)), t);
});

test('every trap part, animal, hanging load and tree has a woodcut for the panels', async () => {
  const { woodcut, CUTS } = await import('../src/game/portraits.ts'), { fittings } = await import('../src/sim/fittings.ts'), { existsSync } = await import('node:fs');
  for (const n of [...Object.keys(fittings), ...CUTS, 'grate', 'chute', 'swing', 'log', 'beam']) assert.ok(existsSync(`public${woodcut(n)}`), n);
  for (const f of ['guide/tree-mark', 'build/rope', 'build/designer']) assert.ok(existsSync(`public/ui/${f}.webp`), f);
});

test('every medal and frame is in public/ui', async () => {
  const { existsSync } = await import('node:fs');
  const files = [...['Structure', 'Access', 'Defenses', 'Units'].flatMap(g => ['', '_on', '_hover'].map(t => `medals/${g}${t}.webp`)), 'dock.webp', 'paper.webp', 'sign.webp', 'sign_red.webp', ...['tile', 'plaque', 'button'].flatMap(n => ['', '_on', '_hover'].map(t => `${n}${t}.webp`))];
  for (const f of files) assert.ok(existsSync(new URL(`../public/ui/${f}`, import.meta.url)), f);
});

test('all Sandbox fighters and reinforcements use their own toolbar woodcut', async () => {
  const { FIGHTERS } = await import('../src/sim/roster.ts');
  const { unitPortrait } = await import('../src/game/portraits.ts');
  const { existsSync } = await import('node:fs');
  const units = [...FIGHTERS, 'reliefCavalry', 'giantEagle'];
  for (const kind of units) {
    const file = unitPortrait(kind);
    assert.equal(file, `/ui/units/${kind}.webp`);
    assert.ok(existsSync(new URL('../public' + file, import.meta.url)), kind);
  }
  assert.equal(unitPortrait('post'), null);
});

test('every jump button and Long Siege tab has a category symbol', async () => {
  const { GROUPS } = await import('../src/game/siege.ts'), { categoryPicture } = await import('../src/game/portraits.ts');
  const { existsSync } = await import('node:fs');
  for (const name of ['Village', ...GROUPS.map(g => g.name), 'Units', 'Plans']) {
    assert.ok(existsSync(new URL('../public' + categoryPicture(name), import.meta.url)), name);
  }
});

test('bracing is part of Structure, and engines and traps have a group of their own', async () => {
  const { GROUPS } = await import('../src/game/siege.ts'), { KINDS, SPEC } = await import('../src/sim/model.ts');
  const groupOf = (k: string) => GROUPS.filter(g => (g.kinds as string[]).includes(k)).map(g => g.name);
  assert.deepEqual(groupOf('brace'), ['Structure']);
  // A moat keeps raiders out as a wall does, so it stays with the defenses.
  for (const k of KINDS.filter(k => ['engine', 'trap'].includes(SPEC[k].mat) && groupOf(k).length)) assert.deepEqual(groupOf(k), [k === 'moat' ? 'Defenses' : 'Engines & Traps'], k);
  for (const g of GROUPS) assert.ok(g.kinds.length > 1, g.name);
});

test('the build bar has woodcuts for every piece, building and tool', async () => {
  const { GROUPS } = await import('../src/game/siege.ts');
  const { BUILDINGS } = await import('../src/sim/model.ts');
  const { buildPicture } = await import('../src/game/portraits.ts');
  const { existsSync } = await import('node:fs');
  const tools = ['select', 'fasten', 'erase', 'designer', 'research', 'repair', 'rebuild'];
  for (const kind of [...GROUPS.flatMap(g => g.kinds), ...BUILDINGS, ...tools]) {
    assert.ok(existsSync(new URL('../public' + buildPicture(kind), import.meta.url)), kind);
  }
  assert.equal(buildPicture('archer'), '/ui/units/archer.webp');
});

test('the designer has distinct woodcuts for its stock and tools, including round and sawn timber', async () => {
  const { parts } = await import('../src/game/designer.ts');
  const { buildPicture, workshopWoodcut } = await import('../src/game/portraits.ts');
  const { existsSync } = await import('node:fs');
  const tools = ['select', 'joint', 'erase', 'rope', 'chain', 'pulley', 'wire', 'signal', 'spikes', 'snap', 'pan', 'grip-move', 'turn', 'grip-size'];
  const paths = [...parts, ...tools].map(t => buildPicture(workshopWoodcut(t)));
  assert.equal(new Set(paths).size, paths.length);
  for (const path of paths) assert.ok(existsSync(new URL('../public' + path, import.meta.url)), path);
  assert.equal(workshopWoodcut('beam'), 'log');
  assert.equal(workshopWoodcut('sawn'), 'beam');
});

test('all starter plans and lessons have artwork, including the different gate and dog plans', async () => {
  const { starterPlans } = await import('../src/game/starterPlans.ts');
  const { LESSONS } = await import('../src/game/trapLessons.ts');
  const { buildPicture } = await import('../src/game/portraits.ts');
  const { existsSync } = await import('node:fs');
  const starters = starterPlans().map(s => s.woodcut ?? s.icon);
  assert.equal(new Set(starters).size, starters.length);
  for (const id of [...starters, ...Object.values(LESSONS).map(([, icon]) => icon)]) {
    assert.ok(existsSync(new URL('../public' + buildPicture(id), import.meta.url)), id);
  }
});

test('the roster, guide and battle inspector agree on small portraits', async () => {
  const { FIGHTERS } = await import('../src/sim/roster.ts');
  const { subjectPicture, guidePicture, unitPortrait, buildPicture } = await import('../src/game/portraits.ts');
  const { IDEAS } = await import('../src/sim/village.ts');
  const { existsSync } = await import('node:fs');
  for (const kind of FIGHTERS) {
    const page = kind === 'ladder' ? 'ladderman' : kind;
    assert.equal(guidePicture(page), unitPortrait(kind), page);
    assert.equal(subjectPicture(kind), unitPortrait(kind), kind);
  }
  for (const kind of Object.keys(SPEC)) {
    assert.equal(subjectPicture(kind), buildPicture(kind), kind);
    assert.ok(existsSync('public' + subjectPicture(kind)), kind);
  }
  for (const idea of IDEAS) for (const kind of idea.gives ?? []) {
    assert.ok(existsSync('public' + buildPicture(kind)), idea.name);
  }
  assert.notEqual(guidePicture('ladder'), guidePicture('ladderman'));
  assert.equal(guidePicture('catapult'), subjectPicture('catapult'));
  for (const [one, two] of [['pit', 'moat'], ['ballista', 'volley'], ['vanguard', 'axeman']]) {
    assert.notEqual(guidePicture(one), guidePicture(two));
  }
});

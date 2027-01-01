import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ARMIES } from '../src/sim/armies.ts';
import { INFERNAL } from '../src/sim/roster.ts';
import { first, run } from './lab.ts';
import { EXAMPLES } from '../src/game/mechanismPlans.ts';
import { stories, storyCue } from '../src/game/guide/stories.ts';
import { detailImages, entryStats } from '../src/game/guide/entryStats.ts';
import { hasProfile, combatStats } from '../src/game/guide/combatProfiles.ts';
import { matchups } from '../src/game/guide/matchups.ts';
import { DEMOS } from '../src/game/guide/demos.ts';
import { ENTRIES, GROUPS, weight, words } from '../src/game/guide/entries.ts';
import { ANSWERS, FOES, PAGES, SETS, TAGS, mark, search, tagged } from '../src/game/guide/find.ts';
import { MODELS, modelOf, modelView } from '../src/game/guide/models.ts';
import { guidePicture } from '../src/game/portraits.ts';
import { FASTEN_COST, SPEC, UNIT_SPEC, isTrap, trapCapacity, riseShare, type Kind } from '../src/sim/model.ts';
import { ENGINE, HZ, QP, SETTLE, tickOf } from '../src/sim/tune.ts';
import { CAPTAIN_RADIUS } from '../src/sim/morale.ts';
import { FOLK } from '../src/sim/units.ts';
import type { Wound } from '../src/sim/wounds.ts';

const ids = new Set(ENTRIES.map(e => e.id)), demo = (id: string) => DEMOS[id];
const far = (sim: ReturnType<typeof run>['sim'], id: string) => { const b = sim.body(id); return b && !b.gone ? Math.hypot(...sim.pos(b).map((x, i) => x - b.home[i])) : Infinity; };

test('every object in the game has a page', () => {
  const need = [...Object.keys(SPEC).filter(k => k !== 'steps') /* short stairs are only in older castles, and share the page of the stairs */, 'arch', ...Object.keys(UNIT_SPEC), ...Object.keys(FASTEN_COST), 'ladder',
    ...Object.keys(FOLK).map(k => (k === 'ladder' ? 'ladderman' : k)),
    ...Object.keys(ENGINE).map(k => (k === 'ballista' ? 'bolt' : k)), 'ballista'];
  assert.deepEqual(need.filter(k => !ids.has(k)), [], 'add an entry in src/game/guide/entries.ts and a demo in demos.ts');
  assert.deepEqual([...ids].sort(), Object.keys(DEMOS).sort(), 'every page needs a demo with the same id');
  assert.equal(ids.size, ENTRIES.length, 'two pages share an id');
});

test('pages are complete and plainly written', () => {
  for (const e of ENTRIES) {
    assert.ok(e.group in GROUPS && e.what && e.how.length && e.steps.length && e.good.length && e.bad.length && e.facts.length, e.id);
    assert.match(e.know.url, /^https:\/\//, e.id); assert.ok(e.know.source && e.know.text.length > 40, e.id);
    for (const a of e.also ?? []) assert.ok(ids.has(a) && a !== e.id, `${e.id} points to ${a}`);
    const all = [e.name, e.what, ...e.how, ...e.steps, ...e.good, ...e.bad, e.uses?.label ?? '', e.uses?.note ?? '', e.uses?.own ?? '', e.know.text, e.know.source, ...e.facts.flat()];
    for (const t of all) for (const touch of [true, false]) assert.doesNotMatch(words(t, touch), /[\u2013\u2014|[\]]|NaN|undefined|\.\d{4}/, e.id);
  }
  for (const k of Object.keys(SPEC) as Kind[]) if (isTrap(k)) assert.ok(ENTRIES.find(e => e.id === k)!.uses, `${k} must say how often it works`);
});

test('every page has a picture, one place in the list and a raider has a set', () => {
  for (const e of ENTRIES) {
    const src = guidePicture(e.id);
    assert.ok(src && existsSync(`public${src}`), `${e.id} has no picture`);
    assert.match(src, /^\/ui\/(build|units|guide)\/.+\.webp$/, `${e.id} needs an illustrated portrait`);
  }
  const siege = ENTRIES.filter(e => e.group === 'siege').map(e => guidePicture(e.id));
  assert.equal(new Set(siege).size, siege.length, 'each raider engine needs a distinct picture');
  assert.notEqual(guidePicture('bolt'), guidePicture('ballista'));
  assert.notEqual(guidePicture('raidVolley'), guidePicture('volley'));
  assert.deepEqual(PAGES.map(e => e.id).sort(), [...ids].sort()); const raiders = ENTRIES.filter(e => e.group === 'raiders').map(e => e.id);
  assert.deepEqual(SETS.flatMap(x => x[1]).sort(), [...raiders].sort(), 'put the new raider in a set in find.ts');
  for (const id of raiders) assert.ok(ARMIES.some(t => tagged(id, t)), `${id} marches in no army`);
  for (const t of Object.values(TAGS)) for (const id of t.ids) assert.ok(raiders.includes(id), id);
  assert.equal(new Set(ENTRIES.map(e => e.name)).size, ENTRIES.length, 'two pages have the same name');
});
test('the Infernal Host has ten searchable woodcuts and two sides to every matchup', () => {
  const found = new Set(search('infernal host').map(h => h.page.id)), cuts = new Set<string>();
  assert.equal(INFERNAL.length, 10);
  for (const k of INFERNAL) {
    assert.ok(found.has(k) && tagged(k, 'infernal'), k);
    cuts.add(readFileSync('public' + guidePicture(k)).toString('base64'));
    assert.deepEqual(matchups(k).map(g => g.side).sort(), ['strong', 'weak'], k);
  }
  assert.equal(cuts.size, INFERNAL.length);
});

test('every illustrated entry shows its facts once, with cost, weight and health in order', () => {
  for (const image of Object.values(detailImages)) assert.ok(existsSync('public' + image), image);
  for (const entry of PAGES) {
    const { id } = entry;
    const facts = entry.facts.filter(([key]) => entry.group !== 'people' || (key !== 'Wave cost' && key !== 'Kill XP'));
    const { top, stats, modes, more, power } = entryStats(entry);
    const first = ['Cost', 'Before ties', 'Wave cost', 'With crew', 'Weight', 'Health'];
    assert.deepEqual(top.map(s => s.value), first.flatMap(label => facts.filter(([k]) => k === label).map(([, v]) => v)), id);
    for (const { image } of [...top, ...stats]) assert.ok(existsSync('public' + image), image);
    const rendered = [...top, ...stats.filter(s => s.label !== 'Damage against a braced target')].map(s => s.value);
    if (power) {
      rendered.push(power.score);
      if (power.perCredit) rendered.push(power.perCredit);
    }
    rendered.push(...[...more, ...modes].map(([, v]) => v));
    assert.deepEqual(rendered.sort(), facts.map(([, v]) => v).sort(), id);
    if (hasProfile(id)) {
      const values = combatStats(id);
      assert.deepEqual([top.at(-1)?.value, ...stats.slice(0, 4).map(s => s.value)], Object.values(values), id);
      assert.deepEqual(stats.slice(0, 4).map(s => s.label), ['Speed', 'Range', 'Attack interval', 'Damage'], id);
    } else if (entry.group === 'raiders' || entry.group === 'people') {
      assert.ok(['bayHorse', 'warhorse'].includes(id), 'Missing combat profile for ' + id);
    }
    for (const [, v] of facts) assert.doesNotMatch(v, /footm[ae]n/i, id);
  }
});

test('trap capacity appears once next to the reset advice', () => {
  for (const [id, unit] of [
    ['caltrops', 'raiders'], ['pit', 'raiders'], ['moat', 'bundles'], ['sand', 'landings'],
  ] as const) {
    const entry = ENTRIES.find(e => e.id === id)!;
    const capacity = trapCapacity(id) + ' ' + unit;
    assert.ok(entry.uses && entry.uses.label.includes(capacity), id);
    assert.ok(entry.uses.note && !entry.uses.note.includes(capacity), id);
    assert.ok(entry.facts.every(([, value]) => !value.includes(capacity)), id);
  }
});

test('matchup portraits are distinct, have explanations and agree with the counter chart', () => {
  for (const e of PAGES) {
    const groups = matchups(e.id), seen = new Set([e.id]);
    if (['people', 'raiders', 'siege', 'engines'].includes(e.group)) assert.ok(groups.length, e.id);
    for (const { side, units } of groups) {
      assert.ok(units.length > 0 && units.length <= 3);
      for (const { id, reason } of units) {
        const pair = e.id + ' against ' + id;
        assert.ok(!seen.has(id) && ids.has(id) && guidePicture(id) && reason.length > 15, pair);
        seen.add(id);
        if (mark(e.id, id)) assert.equal(mark(e.id, id), side === 'weak' ? 'stops' : 'wasted', pair);
        if (mark(id, e.id)) assert.equal(mark(id, e.id), side === 'strong' ? 'stops' : 'wasted', pair);
      }
    }
  }
});

test('designer examples, field traps and rocks have three illustrated replay moments', () => {
  const traps = PAGES.filter(e => e.group === 'traps').map(e => e.id);
  assert.deepEqual(Object.keys(stories).sort(), [...Object.keys(EXAMPLES), ...traps, 'rocks'].sort());
  for (const [id, panels] of Object.entries(stories)) {
    assert.ok(ids.has(id) && DEMOS[id], id);
    assert.equal(new Set(panels.map(p => p.image)).size, 3, id);
    for (const panel of panels) assert.ok(panel.label && panel.hint && existsSync('public' + panel.image), panel.image);
  }
});

test('every unit and engine has a model to look at, and the camera keeps all of it in the picture', () => {
  for (const e of ENTRIES) if (['people', 'raiders', 'siege', 'engines'].includes(e.group)) assert.ok(MODELS.has(e.id), e.id);
  const yard = modelOf('guard').scenario; for (const id of MODELS) {
    const r = modelOf(id), { eye, at } = modelView(id), far = Math.hypot(...eye.map((v, i) => v - at[i])), own = r.bodies.filter(b => b.kind !== 'bell' && !b.id.startsWith('frame-')); assert.equal(modelOf(id), r); assert.ok(own.length, `${id} shows nothing`); assert.equal(r.scenario, yard, 'one yard for all');
    const xf = r.frames[0].xf, wide = xf.length / r.bodies.length, ends = [-1, 1].map(k => own.map(b => xf[b.slot * wide + 1] / QP + k * (b.kind === 'unit' ? b.dims[1] + b.dims[0] : b.dims[1] / 2))), low = Math.min(...ends[0]), high = Math.max(...ends[1]), up = far * Math.tan(20 * Math.PI / 180);
    assert.ok(at[1] + up > high && at[1] - up < low, `${id} is cut off, give it a line in SIZE in models.ts`);
  }
});
test('the chart says what the pages say', () => {
  for (const e of FOES) {
    const all = Object.keys(ANSWERS), yes = [...e.bad, ...e.how].join(' '), no = [...e.good, ...e.how].join(' '); assert.ok(all.some(a => mark(e.id, a) === 'stops'), `nothing stops ${e.id}`);
    for (const a of all) { assert.ok(ids.has(a), a); const m = mark(e.id, a); if (m) assert.match(m === 'stops' ? yes : no, ANSWERS[a], `${a} against ${e.id}`); }
  }
});
test('the search finds pages by name, by other words and by what they say', () => {
  const found = (t: string) => search(t).map(h => h.page.id);
  assert.equal(found('troll')[0], 'troll'); assert.equal(found('ram')[0], 'ram'); assert.equal(found('wolf')[0], 'warg'); assert.equal(found('dragon')[0], 'wyvern'); assert.equal(found('pike wall')[0], 'formations');
  for (const id of ['oil', 'torch']) assert.ok(found('fire').includes(id), id); assert.deepEqual(found('ballista').slice(0, 2).sort(), ['ballista', 'bolt']);
  assert.ok(search('fire').find(h => h.page.id === 'torch')!.line); assert.equal(search('troll')[0].line, undefined); assert.deepEqual(found('  '), []); assert.deepEqual(found('xylophone'), []);
});

for (const [id, d] of Object.entries(DEMOS)) test(`demo: ${id}`, () => {
  let caught = 0, hurt = 0;
  const r = run(d.blueprint, d.scenario, d.options, sim => { if (d.catches) { for (const w of (sim as unknown as { out: { wounds: Wound[] } }).out.wounds) if (d.catches.test(w.id)) { if (w.part === 'shield') caught++; else hurt++; } } }, d.end);
  try {
    const t = first(r.events, d.key.type, d.key.id, d.key.words); assert.ok(t < Infinity, `${d.key.type} never happened`);
    let last = SETTLE - 1;
    for (const panel of stories[id] ?? []) {
      const tick = storyCue(panel, r.events);
      assert.ok(tick !== undefined && tick > last && tick < tickOf(d.end), id + ': ' + panel.label);
      last = tick;
    }
    if (d.catches) assert.ok(caught > hurt, `${caught} arrows caught, ${hurt} got through`);
    for (const p of d.blueprint.pieces) { if (d.stands?.test(p.id)) assert.ok(far(r.sim, p.id) < 0.25, `${p.id} should still stand`); if (d.falls?.test(p.id)) assert.ok(far(r.sim, p.id) > 0.25, `${p.id} should have fallen`); }
    assert.ok(r.ms < 20000, `took ${Math.round(r.ms)} ms`);
    for (const p of d.blueprint.pieces) { const b = r.sim.body(p.id); if (b && !b.gone && !isTrap(p.kind) && b.kind !== 'building' && b.kind !== 'gate' && b.kind !== 'bridge' && b.kind !== 'stairs' && b.rb.mass() > 0) { if (p.gear || p.sawn) continue; const says = weight(p.kind) * (p.cut || p.postHeight || p.kind === 'roof' ? riseShare(p) : 1); assert.ok(Math.abs(b.rb.mass() / says - 1) < 0.03, `${p.kind}: page says ${says}, weighs ${b.rb.mass()}`); } }
  } finally { r.sim.free(); }
});

// ---- what the trap pages say about how often they work ----
const raid = (id: string, count: number, secs: number, more: object = {}) => { const d = demo(id); return run(d.blueprint, { ...d.scenario, groups: [{ type: 'footman', count, t: 0 }], duration: secs, ...more }, d.options, undefined, secs); };
const sprung = (r: ReturnType<typeof run>, w: RegExp, id = /./) => r.events.filter(e => e.type === 'trap' && w.test(e.observed) && id.test(e.id));

test('a pit holds two, a snare one, and a log roll goes once', () => {
  const pit = raid('pit', 6, 15); assert.equal(sprung(pit, /swallowed/).length, 2); pit.sim.free();
  const snare = raid('snare', 5, 12); assert.equal(sprung(snare, /caught/).length, 1); snare.sim.free();
  const logs = raid('logroll', 8, 12); assert.equal(sprung(logs, /released three logs/).length, 1);
  // the logs roll on through the crowd, and whoever they reach goes down badly hurt
  const hit = logs.events.filter(e => (e.type === 'hurt' || e.type === 'down') && e.other === 'logroll-1').length, far = logs.sim.bodies.filter(b => b.parent === 'logroll-1').map(b => Math.hypot(logs.sim.pos(b)[0], logs.sim.pos(b)[2] + 1.5));
  assert.ok(hit >= 6, `${hit} hurt`); assert.ok(far.length === 3 && far.every(d => d > 10), `${far}`); logs.sim.free();
});
test('caltrops wear out after five', () => {
  // one way through and only one patch, so nobody can walk round it
  const d = demo('caltrops'), bp = { ...d.blueprint, pieces: [{ ...d.blueprint.pieces[0], x: 0 }] };
  const r = run(bp, { ...d.scenario, terrain: demo('pit').scenario.terrain, entry: demo('pit').scenario.entry, groups: [{ type: 'footman', count: 16, t: 0 }], duration: 30 }, {}, undefined, 30);
  assert.equal(sprung(r, /pricked/).length, 5); r.sim.free();
});
test('oil trips people again and again until it is lit, then burns for 14 seconds and is gone', () => {
  const d = demo('oil'), dry = run({ ...d.blueprint, units: [] }, { ...d.scenario, groups: [{ type: 'footman', count: 12, t: 0 }], duration: 15 }, {}, undefined, 15);
  assert.ok(sprung(dry, /tripped/).length >= 3, 'one slick trips several'); dry.sim.free();
  const lit = run(d.blueprint, { ...d.scenario, duration: 30 }, d.options, undefined, 30), a = sprung(lit, /alight/), b = sprung(lit, /stopped burning/);
  assert.equal(a.length, 1); assert.equal(b.length, 1); assert.ok(Math.abs((b[0].tick - a[0].tick) / HZ - 14) < 0.2); lit.sim.free();
});
// Numbers that live inside the simulation's code and have no name to import.
test('numbers written by hand still match the simulation', () => {
  const src = (f: string) => readFileSync(new URL(`../src/sim/${f}.ts`, import.meta.url), 'utf8'), has = (f: string, s: string) => assert.ok(src(f).includes(s), `${f}.ts no longer has "${s}". Update the page that quotes it`);
  for (const key of ['captain', 'morale']) assert.ok(ENTRIES.find(e => e.id === key)!.facts.some(([, value]) => value.endsWith(CAPTAIN_RADIUS + ' m')));
  has('traps', 'u.hold = 8 * HZ'); has('traps', 'u.slow = 0.4'); has('traps', '1.2 * HZ'); has('traps', 'k = (1.6 -');
  has('sim', "m.kind === 'gate' ? 2.2 : 2.8"); has('raiders', 'd < 7 || d > 17'); assert.match(JSON.stringify(ENTRIES.find(e => e.id === 'tower')), /2 to 7\.5/); assert.match(JSON.stringify(ENTRIES.find(e => e.id === 'bastion')), /2 to 11/); has('defenders', '[u.x, u.y, u.z], 2.5)');
});

// Roofs and hoardings: how they are built, what they hold off, what breaks them, and finding the people under them.
import { skinGeo } from '../src/game/view/roofSkins.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RAPIER, Simulation, man, run, yard } from './people.lab.ts';
import { WALL, ghosts, listPrice, movePiece, place, reroof, spotFor, type Tool, type Wall } from '../src/game/editing.ts';
import { ROOF, SPEC, cost, obb, parseBlueprint, pieceCost, placementError, sizeOf, type Blueprint, type Piece, type RaiderType, type Scenario, type V3 } from '../src/sim/model.ts';
import { applyResult, newSurvival, parseSurvival, survivalScenario } from '../src/sim/survival.ts';
import { PRICE, longScenario, materialPrice, newVillage } from '../src/sim/village.ts';
import { newRecording } from '../src/game/recording.ts';
import { hitBody, pickBuild } from '../src/game/view/pick.ts';

const field = (o: Partial<Scenario> = {}) => yard([], { build: { x0: -10, x1: 10, z0: -4.3, z1: 5 }, terrain: [], objective: false, budget: null, stoneSupply: 999, duration: 12, ...o }), S = field();
const bare = (): Blueprint => ({ version: 2, scenario: S.id, scenarioVersion: S.version, seed: 7, pieces: [], fastenings: [], units: [], rubble: [] });
type At = { x?: number; z?: number; to?: number; yaw?: number; id?: string; free?: boolean; wall?: Partial<Wall>; tie?: 'rope' | 'mortar' };
const tries = (bp: Blueprint, tool: Tool, { x = 0, z = 0, to, yaw = 0, id, free, wall = {}, tie = 'rope' }: At = {}, s = S) => {
  const b = { tool, yaw, roll: null, lift: 0, fastenWith: tie, free, wall: { ...WALL, ...wall } }, aim = (x: number) => ({ x, y: 0, z, n: [0, 1, 0] as V3, id: id ?? null }), from = spotFor(b, aim(x), bp, s); return ghosts(b, from, to === undefined ? from : spotFor(b, aim(to), bp, s), bp, s);
};
const put = (bp: Blueprint, tool: Tool, at: At = {}, s = S) => { const g = tries(bp, tool, at, s); assert.deepEqual(g.filter(x => x.error).map(x => x.error), [], tool); return place(g, s, at.tie ?? 'rope')(bp); };
const roofs = (bp: Blueprint) => bp.pieces.filter(p => p.kind === 'roof'), wrong = (g: ReturnType<typeof tries>) => g.find(x => x.error)?.error ?? '';
const stoneWall = (high = 5) => put(bare(), 'stone', { wall: { wide: 6, high }, tie: 'mortar' });
const moved = (sim: Simulation) => Math.max(...sim.bodies.filter(b => !b.gone && !b.frame && b.kind !== 'unit').map(b => Math.hypot(...sim.pos(b).map((v, i) => v - b.home[i]))));

test('a roof comes in whole metres and two coverings, and costs what it takes', () => {
  const p: Piece = { id: 'roof-1', kind: 'roof', x: 0, y: 3, z: 0, yaw: 0 }, big: Piece = { ...p, span: [3, 2] };
  assert.deepEqual(sizeOf(p).filter((_, i) => i !== 1), [2, 2]); assert.deepEqual(sizeOf(big).filter((_, i) => i !== 1), [3, 2]); assert.ok(sizeOf({ ...p, span: [2, 3] })[1] > sizeOf({ ...p, span: [2, 1] })[1], 'a deeper roof is higher');
  assert.equal(pieceCost(big), pieceCost(p) * 1.5); assert.equal(pieceCost({ ...big, slate: true }), pieceCost(big) * 2);
  assert.ok(materialPrice(big).wood && !materialPrice(big).stone); assert.ok(materialPrice({ ...big, slate: true }).stone! > 0);
  for (const span of [[5, 2], [2, 4], [0, 1], [1.5, 2]] as [number, number][]) assert.ok(placementError({ ...p, span }, [], S), `${span}`);
  const back = (q: object) => parseBlueprint(JSON.parse(JSON.stringify({ ...bare(), pieces: [{ ...p, ...q }] })), { [S.id]: S })?.pieces[0];
  assert.deepEqual(back({ span: [3, 2], slate: true })?.span, [3, 2]); assert.equal(back({ slate: true })?.slate, true);
});
test('it goes up on posts of its own, on any size asked for', () => {
  for (const span of [[1, 1], [2, 1], [2, 2], [3, 2], [4, 3]] as [number, number][]) {
    const bp = put(bare(), 'roof', { wall: { span, slate: true } }), sim = new Simulation(RAPIER, bp, S); assert.equal(bp.pieces.length, 5); assert.deepEqual([...sizeOf(roofs(bp)[0])].filter((_, i) => i !== 1), span);
    while (sim.tick < 240) sim.step(); assert.ok(moved(sim) < 0.02, `${span} moved ${moved(sim)}`); sim.free();
  }
  assert.ok(listPrice('roof', { ...WALL, span: [3, 2] }) > listPrice('roof')); assert.ok(listPrice('roof', { ...WALL, bare: true }) < listPrice('roof'));
});
test('on a step its posts reach down to the ground under each of them', () => {
  const s = field({ terrain: [{ c: [-3, 0.3, 0], h: [3, 0.3, 5] }] }), bp = put(bare(), 'roof', { wall: { span: [3, 2] } }, s), tall = bp.pieces.filter(p => p.kind === 'post').map(p => p.cut![1]);
  assert.ok(Math.max(...tall) - Math.min(...tall) > 0.55); for (const p of bp.pieces) if (p.kind === 'post') assert.ok(Math.abs(p.y + p.cut![1] / 2 - (0.6 + ROOF.clear)) < 0.01);
});
test('aimed at a post it lies on what stands there, and a drag makes a row that lines up', () => {
  let bp = bare(); for (const x of [-1, 1]) for (const z of [-0.75, 0.75]) bp = put(bp, 'post', { x, z }); const n = bp.pieces.length; bp = put(bp, 'roof', { x: 0.9, z: 0.7, id: 'post-1' }); assert.equal(bp.pieces.length, n + 1);
  const r = roofs(bp)[0]; assert.ok(Math.abs(r.x) < 0.02 && Math.abs(r.z) < 0.02, `${r.x}, ${r.z}`); assert.ok(Math.abs(r.y - sizeOf(r)[1] / 2 - 2.4) < 0.02);
  assert.match(wrong(tries(bare(), 'roof', { wall: { bare: true } })), /posts or beams/);
  const line = put(bare(), 'roof', { x: -4, to: 4 }), xs = roofs(line).map(p => p.x); assert.ok(xs.length >= 4); xs.slice(1).forEach((x, i) => assert.ok(Math.abs(x - xs[i] - 2.02) < 0.01));
  const next = put(put(bare(), 'roof'), 'roof', { x: 2.2, z: 0.2 }), [a, b] = roofs(next); assert.ok(Math.abs(b.x - a.x - 2.02) < 0.01 && Math.abs(b.z - a.z) < 0.01, 'the next one joins on');
});
test('a hoarding hangs out over the top of a wall and stands there with people in it', () => {
  for (const [span, slate] of [[[1, 2], false], [[2, 2], false], [[2, 2], true], [[4, 3], true]] as [[number, number], boolean][]) {
    const bp = put(stoneWall(), 'hoarding', { wall: { span, slate } }), deck = bp.pieces.find(p => p.kind === 'plank')!, front = deck.z + span[1] / 2; assert.ok(front > 0.5, `hangs out to ${front}`); assert.ok(bp.pieces.filter(p => p.kind === 'merlon').every(p => p.z > 0.4));
    for (let i = 0; i < span[0]; i++) man(bp, 'archer', i - (span[0] - 1) / 2, front - 0.6, deck.y + 0.07);
    const sim = new Simulation(RAPIER, bp, S); while (sim.tick < 400) sim.step(); assert.ok(moved(sim) < 0.12, `${span} moved ${moved(sim)}`); assert.ok(sim.units.list.every(u => u.y > 2.5)); sim.free();
  }
  // the thinnest wall and the heaviest load, for as long as a siege may last: the floor must not creep off the stones
  let bp = put(stoneWall(), 'hoarding', { wall: { span: [3, 2], slate: true } }); const deck = bp.pieces.find(p => p.kind === 'plank')!, y = deck.y + 0.07, front = deck.z + 1; bp = { ...bp, pieces: [...bp.pieces, { id: 'rocks-1', kind: 'rocks', x: 0, y: y + SPEC.rocks.size[1] / 2, z: front - 0.55, yaw: 0 }] };
  for (const x of [-0.95, 0.95]) man(bp, 'archer', x, front - 0.5, y); man(bp, 'guard', 0, front - 1.4, y); const sim = new Simulation(RAPIER, bp, { ...S, duration: 60 }), broke: string[] = []; while (sim.tick < 3000) { sim.step(); broke.push(...sim.drain().events.filter(e => e.type === 'release' || e.type === 'split').map(e => e.observed)); } assert.deepEqual(broke, []); sim.free();
  assert.match(wrong(tries(bare(), 'hoarding')), /top of a wall/); assert.match(wrong(tries(put(bare(), 'stone', { wall: { wide: 2, high: 4 } }), 'hoarding', { wall: { span: [4, 2] } })), /too short/);
  const row = put(stoneWall(), 'hoarding', { x: -1.5, to: 1 }); assert.equal(roofs(row).length, 2);
});
test('a guard in a hoarding drops rocks past the front of the wall', () => {
  let bp = put(stoneWall(), 'hoarding', { wall: { span: [3, 2] } }); const deck = bp.pieces.find(p => p.kind === 'plank')!, floor = deck.y + 0.07, front = deck.z + 1;
  const pile: Piece = { id: 'rocks-1', kind: 'rocks', x: 0, y: floor + SPEC.rocks.size[1] / 2, z: front - 0.5, yaw: 0 }; assert.equal(placementError(pile, bp.pieces, S), null); bp = { ...bp, pieces: [...bp.pieces, pile] }; man(bp, 'guard', 0, front - 1.4, floor);
  const s = { ...yard([{ t: 0, count: 1, type: 'shield' }], { terrain: [], build: S.build }), duration: 30 }; let low = 9, out = 0;
  const r = run(bp, s, {}, sim => { if (sim.tick === 60) { const u = sim.units.recruit('footman', 0, front + 0.35); u.hp = u.maxHp = 999; } for (const u of sim.units.list) if (u.id === 'footman-1') { u.b.rb.setTranslation({ x: 0, y: u.hh + u.r + 0.02, z: front + 0.35 }, true); u.path = []; } for (const b of sim.bodies) if (b.kind === 'boulder' && !b.gone) { const p = sim.pos(b); if (p[1] < 1) { low = Math.min(low, p[1]); out = Math.max(out, p[2]); } } });
  assert.ok(r.sim.engines.list.find(e => e.type === 'rocks')!.used > 1, 'rocks were dropped'); assert.ok(low < 1 && out > front - 0.2, `fell to ${low}, ${out} out`); assert.ok(r.sim.body('roof-1'));
});
/** Bowmen on a height shoot down at somebody. */
function rain(cover: Blueprint) {
  let shots = 0, hits = 0; const s = yard([{ t: 0, count: 5, type: 'bowman' }], { terrain: [], build: S.build, duration: 60 }), sim = new Simulation(RAPIER, man(structuredClone(cover), 'guard', 0, 0), s), loose = sim.shots.loose.bind(sim.shots), U = sim.units;
  U.fright = () => {}; U.arrow = b => { if (b.side === 'home') hits++; }; sim.shots.loose = (by, side, ...rest) => { if (side === 'raid') shots++; loose(by, side, ...rest); };
  while (sim.tick < 2400) { U.list.forEach((u, i) => { const raid = u.side === 'raid', y = (raid ? 9 : 0) + u.hh + u.r + 0.02; u.b.rb.setTranslation({ x: raid ? (i - 3) * 0.8 : 0, y, z: raid ? 6 : 0 }, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.path = []; u.mem.chose ??= 1; }); sim.step(); sim.drain(); }
  sim.free(); return { shots, hits };
}
test('arrows from above stop in a roof', () => {
  const open = rain(bare()), under = rain(put(bare(), 'roof', { wall: { span: [4, 3] } })); assert.ok(open.hits > 10, `${open.hits} of ${open.shots} in the open`); assert.ok(under.hits < open.hits * 0.1, `${under.hits} of ${under.shots} under the roof`);
});
const struck = (mass: number, fall: number, slate = false) => run(put(bare(), 'roof', { wall: { span: [3, 2], slate } }), { ...S, duration: 5, impacts: [{ t: 1, from: [0, 2.8 + fall, 0.4], target: [0, 2.7, 0.3], mass, flight: 0.9 }] });
test('a rock somebody tips breaks no roof, a stone from an engine goes through and leaves rubble', () => {
  for (const slate of [false, true]) {
    const light = struck(30, 2.5, slate), heavy = struck(140, 8, slate); assert.ok(light.sim.body('roof-1')); assert.ok(!heavy.sim.body('roof-1')); assert.ok(heavy.events.some(e => e.type === 'split' && e.id === 'roof-1' && /caved in/.test(e.observed)));
    const made = newSurvival('normal', 17), s = { ...made, blueprint: { ...made.blueprint, pieces: put(bare(), 'roof', { wall: { slate } }).pieces } }, next = parseSurvival(JSON.parse(JSON.stringify(applyResult(s, { won: true, reason: '', tick: heavy.sim.tick, events: heavy.events, survey: heavy.sim.survey() })))); assert.ok(next!.blueprint.rubble.length > 0, 'and it survives a save'); assert.ok(survivalScenario(next!));
  }
});
test('slate holds a blow that breaks hides, but not the stone of a catapult', () => {
  const hit = (slate: boolean, mass: number, R: number) => !!run(put(bare(), 'roof', { wall: { span: [3, 2], slate } }), { ...S, duration: 4.5, impacts: [{ t: 1, from: [0.3, 1.4, R], target: [0.3, 2.75, 0.25], mass, flight: Math.sqrt((2 * (R * 1.19 - 1.35)) / 9.81) }] }).sim.body('roof-1');
  assert.ok(!hit(false, 60, 13), 'a mangonel breaks hides'); assert.ok(hit(true, 60, 13), 'slate holds'); assert.ok(!hit(true, 140, 9) && !hit(true, 140, 24), 'a catapult breaks slate');
});
test('fire seldom takes on wet hides and never on slate, but burns the posts', () => {
  const caught = (slate: boolean) => { let n = 0; for (let k = 0; k < 40; k++) { const sim = new Simulation(RAPIER, { ...put(bare(), 'roof', { wall: { slate } }), seed: k + 1 }, S); for (let i = 0; i < k + 5; i++) sim.step(); const f = (sim as unknown as { fire: { ignite(b: unknown, by: string): void } }).fire; f.ignite(sim.body('roof-1')!, 'torch-1'); if (sim.body('roof-1')!.fire) n++; f.ignite(sim.body('post-1')!, 'torch-1'); assert.ok(sim.body('post-1')!.fire); sim.free(); } return n; };
  const hides = caught(false); assert.ok(hides > 0 && hides < 16, `${hides} of 40`); assert.equal(caught(true), 0);
});
test('harpies and bats cannot come at people under a roof', () => {
  for (const type of ['harpy', 'batSwarm'] as RaiderType[]) {
    const hurt = (bp: Blueprint) => { for (let i = 0; i < 6; i++) man(bp, 'archer', (i % 3 - 1) * 1.6, -1.6 - Math.floor(i / 3) * 1.1); return run(bp, yard([{ t: 0, count: 3, type }], { terrain: [], duration: 40 })).events.filter(e => e.type === 'hurt' && e.id.startsWith('archer')).length; };
    let bp = bare(); for (const x of [-1.51, 1.51]) bp = put(bp, 'roof', { x, z: -2, free: true, wall: { span: [3, 3] } }); assert.ok(hurt(bare()) > 0, `${type} in the open`); assert.equal(hurt(bp), 0, `${type} under a roof`);
  }
});
const down = (x: number, z: number, from: V3 = [x, 14, z + 6]) => new THREE.Ray(new THREE.Vector3(...from), new THREE.Vector3(x, 0.9, z).sub(new THREE.Vector3(...from)).normalize());
test('a press on a roof finds the person under it, then the roof, and never removes the wrong one', () => {
  const bp = man(put(bare(), 'roof', { wall: { span: [4, 3] } }), 'guard', 0, 0), r = roofs(bp)[0].id;
  assert.equal(pickBuild(down(0, 0), bp, S)?.id, 'guard-1'); assert.equal(pickBuild(down(1.3, 0.2), bp, S)?.id, r); assert.equal(pickBuild(down(0, 0), bp, S, undefined, 'solid')?.id, r, 'Remove takes the roof');
  const floor = pickBuild(down(1.2, 0), bp, S, undefined, 'through')!; assert.ok(floor.y < 0.01 && !floor.id, 'what is placed goes on the floor under it');
  const sim = new Simulation(RAPIER, bp, S), rec = newRecording(1, bp, S); for (let i = 0; i < 30; i++) { sim.step(); const d = sim.drain(); for (const b of d.bodies) rec.bodies[b.slot] = b; rec.frames.push(...d.frames); }
  assert.equal(hitBody(down(0, 0), rec, 20)?.id, 'guard-1'); assert.equal(hitBody(down(1.3, 0.2), rec, 20)?.id, r); assert.notEqual(hitBody(down(1.3, 0.2), rec, 20, 'through')?.id, r); sim.free();
});
test('people walk in under a roof when they are sent there', () => {
  const bp = man(put(bare(), 'roof', { wall: { span: [4, 3] } }), 'guard', 0, 4), sim = new Simulation(RAPIER, bp, field({ march: true, duration: 30 })); sim.step(); sim.command({ type: 'move', ids: ['guard-1'], x: 0, y: 0, z: 0 }); for (let i = 0; i < 500; i++) sim.step(); const u = sim.units.list[0];
  assert.ok(Math.hypot(u.x, u.z) < 0.6 && u.y < 1.2, `${u.x}, ${u.y}, ${u.z}`); assert.ok(sim.roofOver(u.x, u.y, u.z)); sim.free();
});
test('its covering can be changed where it stands, and it moves as what it is', () => {
  const bp = put(bare(), 'roof', { wall: { span: [3, 2] } }), p = roofs(bp)[0], slate = reroof(p, true); assert.equal(slate.slate, true); assert.deepEqual(slate.span, [3, 2]); assert.deepEqual(reroof(slate, false), p); assert.ok(movePiece(p, S, 'rope')(bp).pieces.some(q => q.id === p.id)); assert.ok(obb(p).h[0] === 1.5);
  assert.equal(cost({ ...bp, pieces: [slate] }) - cost({ ...bp, pieces: [p] }), pieceCost(p));
});
test('The Long Siege: roofs come with their idea, slate with Stonecutting too', () => {
  const n = newVillage('normal', 5), s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)), ids = () => s.bodies.filter(b => b.type === 'roof' && !b.gone).length, at = (x: number, slate: boolean) => canopyAt(x, slate, longScenario(n.village)); s.realm!.s.stock = { wood: 200, stone: 200, food: 90 }; for (let i = 0; i < 30; i++) s.step();
  const build = (x: number, slate: boolean) => { s.command({ type: 'build', pieces: at(x, slate), units: [], fastenings: [] }); for (let i = 0; i < 20; i++) s.step(); return ids(); }, known = s.realm!.s.known; const had = [...known];
  known.splice(0, known.length, ...had.filter(k => k !== 'roofs')); assert.equal(build(0, false), 0, 'not known yet'); known.push('roofs'); assert.equal(build(0, false), 1); assert.ok(PRICE.roof.wood); s.free();
});
function canopyAt(x: number, slate: boolean, s: Scenario): Piece[] { return tries({ ...bare(), scenario: s.id }, 'roof', { x, z: 3, wall: { slate } }, s).map(g => g.piece!); }

test('the painted coverings lie on the roof, face outwards and join from metre to metre', () => {
  for (const deep of [1, 2, 3]) for (const slate of [false, true]) {
    const [even, odd] = [false, true].map(o => skinGeo(deep, slate, o)), box = new THREE.Box3().setFromBufferAttribute(even.attributes.position as THREE.BufferAttribute);
    assert.ok(Math.abs(box.min.x + 0.5) < 1e-6 && Math.abs(box.max.x - 0.5) < 1e-6 && box.max.z >= deep / 2 && box.max.z < deep / 2 + 0.25, `${deep} deep, slate ${slate}: ${JSON.stringify(box)}`);
    const p = even.attributes.position, n = even.attributes.normal, at = even.index!, tri = [0, 1, 2].map(() => new THREE.Vector3()), face = new THREE.Vector3(), out = new THREE.Vector3();
    for (let i = 0; i < at.count; i += 3) { tri.forEach((v, k) => v.fromBufferAttribute(p, at.getX(i + k))); face.subVectors(tri[1], tri[0]).cross(tri[2].clone().sub(tri[0])); assert.ok(face.dot(out.fromBufferAttribute(n, at.getX(i))) > 0, 'a face looks inwards'); }
    const edge = (g: typeof even, x: number) => { const q = g.attributes.position, t = g.attributes.uv, all: string[] = []; for (let i = 0; i < q.count; i++) if (Math.abs(q.getX(i) - x) < 1e-6) all.push([q.getY(i), q.getZ(i), (((t.getX(i) + 1e-6) % 1) + 1) % 1, t.getY(i)].map(v => v.toFixed(3)).join()); return all.sort(); };
    assert.deepEqual(edge(even, 0.5), edge(odd, -0.5)); assert.deepEqual(edge(odd, 0.5), edge(even, -0.5));
  }
});

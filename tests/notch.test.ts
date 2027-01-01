// What is missing from a timber that is being chopped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Show } from '../src/game/view/show.ts';
import { cutsIn, notched, type Notch, type Timber } from '../src/game/view/notch.ts';
import { applyTest } from '../src/game/designerTest.ts';
import { frameAt, indexOf, newRecording, pose, POSE } from '../src/game/recording.ts';
import { D, RAPIER, Simulation, yard } from './people.lab.ts';
import { chopTime } from '../src/sim/raiders.ts';
import { blastWear, boltWear, burnSpan, ramWear } from '../src/sim/timberBreach.ts';
import type { Body } from '../src/sim/sim.ts';

/** Room that a closed shape takes up, in cubic metres. Less than nothing if it is inside out. */
function bulk(t: Timber, cuts: Notch[]) {
  const g = notched(t, cuts), p = g.getAttribute('position'), s = t.round ? [t.thick, t.long, t.thick] : [t.long, t.thick, t.wide]; let sum = 0;
  const at = (i: number) => [p.getX(i) * s[0], p.getY(i) * s[1], p.getZ(i) * s[2]];
  for (let i = 0; i < p.count; i += 3) { const [a, b, c] = [at(i), at(i + 1), at(i + 2)]; sum += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
  return sum;
}
const post: Timber = { round: true, long: 2.4, thick: .2, wide: .2, boards: 1 }, trunk: Timber = { ...post, thick: .7 }, beam: Timber = { round: false, long: 2.5, thick: .3, wide: .3, boards: 1 }, block: Timber = { round: false, long: 3, thick: 1.6, wide: 1.3, boards: 4 };
const cut = (deep: number, side = 1.5): Notch => ({ at: -.3, side, over: 0, deep, blunt: false });

test('every blow takes more wood away, on a thin post and on a great block alike, and some is left until it parts', () => {
  for (const t of [post, trunk, beam, block]) {
    const whole = bulk(t, []), full = t.round ? Math.PI * t.thick ** 2 * t.long : t.long * t.thick * t.wide; assert.ok(whole > full * .85 && whole <= full, `${whole} of ${full}`);
    let last = whole; for (const deep of [.1, .25, .5, .75, 1]) { const now = bulk(t, [cut(deep)]); assert.ok(now < last, `${deep}: ${now} after ${last}`); last = now; } assert.ok(last > whole * .4);
  }
});
test('two cuts from opposite sides do not pass through each other', () => { for (const t of [post, block]) { const two = bulk(t, [cut(.5), cut(.5, 1.5 + Math.PI)]); assert.ok(two > 0 && two < bulk(t, [cut(.5)])); } });
test('nothing of a chopped timber sticks out of the whole one', () => { for (const t of [post, trunk, beam, block]) { const p = notched(t, [cut(.6)]).getAttribute('position'); for (const x of p.array) assert.ok(Math.abs(x) < (t.round ? 1.001 : .505), `${x}`); } });
test('the cut is where the blows fell, grows with them and closes again in a rewind', () => {
  const g = new Show({}), first = g.make().bodies.length; g.body('board', 'plank', 'home', [3, 1, 1], [0, .5, 0], 0, (t, a) => { a[9] = 1 - Math.max(0, Math.min(5, Math.floor((t * 60 + 90) / 60))) / 8; });
  g.man('axeman', 'raid', .4, 1.4, 180); for (let i = 1; i <= 5; i++) g.blows.push({ tick: i * 60, from: first + 1, to: first, bash: false, result: 'chop', pos: [.4, .6, .5] });
  const r = g.make(), idx = indexOf(r), b = r.bodies[first], at = (tick: number) => cutsIn(r, idx, b, tick, Math.min(5, Math.floor(tick / 60)) / 8);
  assert.deepEqual(at(50), []); const [early] = at(70), [late] = at(310); assert.equal(at(310).length, 1); assert.ok(Math.abs(late.at - .4) < .01 && Math.abs(late.over + .1) < .02, JSON.stringify(late)); assert.ok(late.deep > early.deep * 3); assert.ok(at(70)[0].deep === early.deep);
});
test('a thick board or block takes longer to chop through, as a thick post always did, and a common one as long as ever', () => {
  const b = (timberSection?: number) => ({ kind: 'board', dims: [2.5, .14, .9], wear: 0, timberSection }) as unknown as Body; assert.equal(chopTime(b()), 4); assert.equal(chopTime(b(.5)), 4); assert.ok(Math.abs(chopTime(b(9)) - 4 * 9 ** .7) < 1e-9);
  // and the same goes for a ram, a keg and a bolt
  for (const wear of [ramWear, blastWear]) assert.ok(wear(b()) === wear(b(1)) && Math.abs(wear(b()) / wear(b(9)) - 9 ** .7) < 1e-9);
  assert.equal(boltWear(b(), 18, 38, 1, 1), 1); assert.ok(boltWear(b(9), 18, 38, 1, 1) < .2);
});

test('in a real fight the cut in a great block deepens blow by blow, on the side of the raiders', () => {
  const bp = D('timber', []); for (const [i, y] of [.5, 1.5].entries()) for (const [j, x] of [-1.72, 1.72].entries()) bp.pieces.push({ id: `plank-${i * 2 + j + 1}`, kind: 'plank', yaw: 0, x, y, z: -1, cut: [3.4, 1, 1] });
  const land = yard([], { duration: 200, yard: { x0: -3.5, x1: 3.5, z0: -9, z1: 9 }, build: { x0: -3.4, x1: 3.4, z0: -6, z1: 3 }, terrain: [] }), s = new Simulation(RAPIER, bp, land), r = newRecording(1, bp, land), take = () => applyTest(r, { data: s.drain() } as Parameters<typeof applyTest>[1], true);
  try {
    for (let i = 0; i < 95; i++) s.step(); for (const x of [-2.2, -1.1, 0, 1.1, 2.2]) s.units.recruit('orc', x, 4);
    const broken = () => bp.pieces.map(p => p.id).find(id => s.body(id)?.gone ?? true); let n = 0; while (!broken() && n++ < 1500) s.step(); const id = broken(); assert.ok(id, 'nobody got through'); for (let i = 0; i < 30; i++) s.step(); take();
    const b = r.bodies.find(b => b.id === id)!, idx = indexOf(r), deep: number[] = [], hit = idx.exchanges.filter(e => e.result === 'chop' && e.to === b.slot), P = new Float32Array(POSE);
    assert.ok(hit.length > 12, `parted after ${hit.length} blows`);
    for (const e of hit.slice(0, -1)) { assert.ok(pose(r, b.slot, e.tick + 6, frameAt(r, e.tick + 6), P)); const cuts = cutsIn(r, idx, b, e.tick + 6, 1 - P[9]); deep.push(cuts.reduce((a, c) => a + c.deep, 0)); for (const c of cuts) assert.ok(Math.sin(c.side) > .7, `cut on another side: ${c.side}`); }
    for (const f of r.frames) for (const k of Object.values(f.bends ?? {})) assert.ok(Math.hypot(k[0], k[1], k[2]) < .05, `a block a metre thick bowed like a plank: ${k}`);
    assert.ok(deep[0] > 0 && deep[0] < .3, `the first blow cut ${deep[0]}`); for (let i = 1; i < deep.length; i++) assert.ok(deep[i] >= deep[i - 1] - .02 && deep[i] - deep[i - 1] < .3, `${deep.map(x => x.toFixed(2))}`); assert.ok(deep.at(-1)! > .5, `parted at ${deep.at(-1)}`);
  } finally { s.free(); }
});

test('a half keeps the cuts that the whole had in it, and not the one where it parted', () => {
  const g = new Show({}), first = g.make().bodies.length; g.body('board', 'plank', 'home', [4, 1, 1], [0, .5, 0], 0, (t, a) => { a[9] = t < .45 ? 1 : .2; });
  g.man('axeman', 'raid', .4, 1.4, 180); for (let i = 0; i < 6; i++) g.blows.push({ tick: 120 + i * 10, from: first + 1, to: first, bash: false, result: 'chop', pos: [i % 2 ? 1.2 : -.6, .5, .5] });
  const r = g.make(), whole = r.bodies[first], [a, b] = ([['a', 1.4], ['b', 2.6]] as const).map(([tag, long]) => ({ ...whole, slot: r.bodies.length + 9, id: whole.id + tag, parent: whole.id, dims: [long, 1, 1] as [number, number, number], born: 200, died: Infinity })); whole.died = 200;
  const idx = indexOf(r), was = cutsIn(r, idx, whole, 199, .8); assert.equal(was.length, 2);
  assert.deepEqual(cutsIn(r, idx, a, 210, 0), []); const kept = cutsIn(r, idx, b, 210, 0); assert.equal(kept.length, 1); assert.ok(Math.abs(kept[0].at - .5) < .02, `${kept[0].at}`); assert.ok(Math.abs(kept[0].deep - was.find(c => c.at > 1)!.deep) < 1e-4);
});

test('fire takes longer to eat through a great block, and as long as ever for what is built every day', () => {
  const b = (...dims: [number, number, number]) => ({ kind: 'board', dims }) as unknown as Body; for (const d of [b(2.5, .14, .9), b(3.75, .3, .3), b(1, 1.12, .34)]) assert.equal(burnSpan(d), 26); assert.ok(Math.abs(burnSpan(b(3.4, 1, 1)) - 65) < 1e-9);
  const last = (thick: number) => {
    const bp = D('timber', []); bp.pieces.push({ id: 'plank-1', kind: 'plank', yaw: 0, x: 0, y: thick / 2, z: -1, cut: [3, thick, .9] }); const s = new Simulation(RAPIER, bp, yard([], { duration: 200 }));
    try { for (let i = 0; i < 95; i++) s.step(); s.fire.ignite(s.body('plank-1')!, 'torch-1', [0, thick / 2, -.5]); let n = 0; while (!(s.body('plank-1')?.gone ?? true) && n++ < 60 * 120) s.step(); return n / 60; } finally { s.free(); }
  };
  const thin = last(.14), thick = last(.9); assert.ok(thin > 20 && thin < 35, `${thin}`); assert.ok(thick > thin * 1.9 && thick < 90, `${thick} after ${thin}`);
});

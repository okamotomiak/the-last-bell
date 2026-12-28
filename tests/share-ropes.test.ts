// Grapplers and a rope that already hangs there: they climb it one after another, and save their own hook for the next wall.
import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stones } from './people.lab.ts';
import { stage } from './reinforce.lab.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import type { Blueprint } from '../src/sim/model.ts';
import type { Put } from './designs.ts';
import type { Person } from '../src/sim/units.ts';

type Stage = ReturnType<typeof stage>;
const hooks = (g: Stage) => new Set([...g.shots.values()].filter(k => k.what === 'hook').map(k => k.by)).size;
const crowd = (g: Stage, n: number, x: number, z: number) => Array.from({ length: n }, (_, i) => g.us.recruit('stealthGrappler', x + (i % 2) * .9, z + (i >> 1) * 1.1));
/** The least room between two who hang on the same rope. */
const room = (all: Person[]) => { const up = all.filter(u => u.mem.step === 'rope' && u.mem.ride); let least = 9; for (const a of up) for (const b of up) if (a !== b && a.mem.line === b.mem.line && a.y < Number(a.mem.top) - .1 && b.y < Number(b.mem.top) - .1) least = Math.min(least, Math.abs(a.y - b.y)); return least; };

test('three grapplers go up a castle wall on one hook, with room between them, and each gets over', () => {
  const fort = FORTS.frost, g = stage(structuredClone(fort.starter), [], { ...fort, groups: [], impacts: [], engines: [] });
  try {
    const all = crowd(g, 3, 8, 6), over = new Set<string>(); let least = 9, together = 0;
    g.step(3000, () => { least = Math.min(least, room(all)); together = Math.max(together, all.filter(u => u.mem.step === 'rope').length); for (const u of all) if (u.mem.step === 'top') over.add(u.id); return over.size === 3; });
    assert.equal(over.size, 3, g.told()); assert.equal(hooks(g), 1, 'one hook'); assert.equal(all.filter(u => u.mem.hookSpent).length, 1);
    assert.ok(least > 1.4, `${least.toFixed(2)} m between them`); assert.ok(together >= 2, 'they do not wait for the rope to be empty'); assert.ok(all.every(u => u.hp === u.maxHp), g.told());
    assert.equal(g.log.filter(e => e.type === 'climb' && e.line).length, 2);
  } finally { g.free(); }
});
test('a cut rope drops everybody on it', () => {
  const g = stage(D('timber', stones(4), 'mortar') as Blueprint); try {
    const all = crowd(g, 2, 0, 7), up = () => all.filter(u => u.mem.step === 'rope' && u.mem.ride); assert.ok(g.step(2400, () => up().length === 2), g.told()); assert.equal(hooks(g), 1);
    up()[0].mem.sawn = 2; g.step(4); assert.ok(all.every(u => u.state === 'fallen' && !u.mem.ride), g.told()); assert.equal(g.log.filter(e => e.type === 'drop' && /cut/.test(e.observed)).length, 1);
  } finally { g.free(); }
});
test('the rope stays when the one who threw it dies', () => {
  const g = stage(D('timber', stones(4), 'mortar') as Blueprint); try {
    const first = g.us.recruit('stealthGrappler', 0, 5); assert.ok(g.step(2400, () => first.mem.step === 'top'), g.told()); g.us.hurt(first, 99, 'test', 'Test', 'cut'); g.step(60);
    const u = g.us.recruit('stealthGrappler', 0, 7); assert.ok(g.step(2400, () => u.mem.step === 'top'), g.told()); assert.equal(hooks(g), 1); assert.ok(!u.mem.hookSpent);
  } finally { g.free(); }
});
test('with a second wall behind the first, the hook she saved goes up there', () => {
  const g = stage(D('timber', [...stones(4, 1.8), ...stones(4)], 'mortar') as Blueprint, [], { terrain: [-1, 1].map(k => ({ c: [k * 6.7, 2.2, -3] as [number, number, number], h: [3.3, 2.2, 7] as [number, number, number] })) }); try {
    const all = crowd(g, 2, 0, 7), second = () => [...g.us.lines.values()].some(l => l.hook[2] < 0);
    assert.ok(g.step(6000, second), g.told()); assert.equal(hooks(g), 2); assert.ok(all.every(u => u.mem.hookSpent), 'one hook for each wall'); assert.ok(g.step(3600, () => all.some(u => g.us.war.reach(u) && u.z < -3)), g.told());
  } finally { g.free(); }
});
test('more than three spread out along the wall', () => {
  const fort = FORTS.frost, g = stage(structuredClone(fort.starter), [], { ...fort, groups: [], impacts: [], engines: [] }); try {
    const all = crowd(g, 6, 8, 6); g.step(1200, () => { for (const l of g.us.lines.values()) assert.ok(all.filter(u => u.mem.line === l.by && (u.mem.step === 'sneak' || u.mem.step === 'rope')).length <= 3); return false; });
    const at = [...g.us.lines.values()].map(l => l.hook); assert.ok(at.length >= 2, g.told()); for (const a of at) for (const b of at) if (a !== b) assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 1.6, g.told());
  } finally { g.free(); }
});
test('in a recording she hangs by the hook whose rope she took', async () => {
  const { hookOf } = await import('../src/game/view/rope.ts'), shot = (id: number, by: string, born: number) => [id, { id, by, what: 'hook', born, end: born + 40 }] as const;
  const ix = { tossed: [1, 2], shots: new Map([shot(1, 'a', 0), shot(2, 'b', 500)]), borrowed: new Map([['b', [{ tick: 100, line: 'a' }]]]) } as never;
  assert.equal(hookOf(ix, 'b', 90), undefined); assert.equal(hookOf(ix, 'b', 200)?.by, 'a'); assert.equal(hookOf(ix, 'b', 600)?.by, 'b'); assert.equal(hookOf(ix, 'a', 200)?.by, 'a');
});
test('across a whole yard of stone the wall behind her does not hide the one ahead', () => {
  const o = siegeScenario({ ...SIEGE0, people: { ...SIEGE0.people, footman: 0 }, engines: [], duration: 120 }), at = (z: number) => Array.from({ length: 4 }, () => Array.from({ length: 46 }, (_, i) => ['stone', -11.7 + i * .52, z, 90] as Put)).flat();
  const bp = D('timber', [...at(2.4), ...at(-2.2)], 'mortar') as Blueprint; bp.pieces.forEach((p, i) => { if (i >= 184) p.y = bp.pieces[i - 184].y; }); const g = stage(bp, [], o); try {
    const all = crowd(g, 3, -3, 6); assert.ok(g.step(2400, () => all.every(u => u.z < -2.8)), g.told()); assert.equal(hooks(g), 2); assert.equal(g.us.lines.size, 2);
  } finally { g.free(); }
});
test('with a bowman on the wall they climb in under smoke, and with only a guard there they keep it', () => {
  const smoke = (kind: 'archer' | 'guard') => { const fort = FORTS.frost, g = stage(structuredClone(fort.starter), [[kind, 10, -1.4, 4.2]], { ...fort, groups: [], impacts: [], engines: [] });
    try { const all = crowd(g, 3, 8, 6); g.step(1500, () => all.some(u => u.mem.step === 'top')); return g.log.filter(e => e.smokeBomb).length; } finally { g.free(); } };
  assert.equal(smoke('archer'), 1); assert.equal(smoke('guard'), 0);
});
test('with their hooks spent they go round pikes that hold a stair, by the stairs at the sides', () => {
  const fort = FORTS.frost, g = stage(structuredClone(fort.starter), [-1.6, -.55, .55, 1.6].map(x => ['pikeman', x, -19, 2.2]), { ...fort, groups: [], impacts: [], engines: [] }); try {
    const all = crowd(g, 4, -.5, -6), up = new Map<string, number>(); for (const u of all) { u.mem.hookSpent = 1; u.mem.thrown = 3; u.mem.past = 1; }
    g.step(1500, () => { for (const u of all) if (!u.b.gone && !up.has(u.id) && g.us.feet(u) > 1.6) up.set(u.id, u.x); return up.size === 4; });
    assert.equal(up.size, 4, g.told()); assert.ok([...up.values()].every(x => Math.abs(x) > 6), [...up.values()].join());
  } finally { g.free(); }
});

test('where pikes hold the only stair to the bell, grapplers go up by rope out of their reach, those without a hook as well', () => {
  const fort = FORTS.frost, g = stage(structuredClone(fort.starter), [-1.6, -.55, .55, 1.6].map(x => ['pikeman', x, -29, 4.2]) as never, { ...fort, groups: [], impacts: [], engines: [] });
  try {
    const all = Array.from({ length: 8 }, (_, i) => g.us.recruit('stealthGrappler', -1.5 + (i % 4), -9 - (i >> 2))), round = new Set<string>(); for (const [i, u] of all.entries()) { u.mem.past = 1; if (i % 3 === 0) u.mem.hookSpent = 1; }
    g.step(60 * 45, () => { for (const u of all) if (!u.b.gone && g.us.feet(u) > 4 && Math.abs(u.x) > 4.6) round.add(u.id); return !!g.s.result; });
    assert.ok(round.size >= 5, `${round.size} went round\n${g.told()}`); assert.ok(all.some((u, i) => i % 3 === 0 && round.has(u.id)), 'one without a hook too');
    assert.ok(all.filter(u => u.state === 'down' || u.b.gone).length <= 3, g.told());
  } finally { g.free(); }
});

/** Two walls of five courses, so many metres of grass between them, and a third one behind if asked. */
const walls = (gap: number, third: boolean) => { const zs = [2.4, 1.9 - gap, ...(third ? [-2.1 - gap] : [])], bp = D('timber', zs.flatMap(z => Array.from({ length: 5 }, () => Array.from({ length: 46 }, (_, i) => ['stone', -11.7 + i * .52, z, 90] as Put)).flat()), 'mortar') as Blueprint; bp.pieces.forEach((p, i) => { p.y = bp.pieces[i % 230].y; }); return bp; };
for (const [gap, third] of [[.8, false], [1.6, false], [1.6, true]] as const) test(`two walls ${gap} m apart${third ? ' and a third behind them' : ''} do not keep grapplers out`, () => {
  const g = stage(walls(gap, third), [], siegeScenario({ ...SIEGE0, people: { ...SIEGE0.people, footman: 0 }, engines: [], duration: 120 })); try {
    const all = crowd(g, 8, -3, 6), last = third ? -2.6 - gap : 1.4 - gap; g.step(3900, () => all.every(u => u.z < last)); const past = all.filter(u => u.z < last).length; assert.ok(past >= 6, `${past} of 8\n${g.told()}`); assert.ok(all.every(u => u.hp === u.maxHp), g.told());
  } finally { g.free(); }
});

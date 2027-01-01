// Crenels, hoardings and roofs go where somebody would want them on every kind of building, and stay there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ghosts, place, spotFor, tieOf, WALL, type Aim, type Brush, type Spot, type Wall } from '../src/game/editing.ts';
import { aabbHalf, obb, sizeOf, type Blueprint, type Piece, type Scenario } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { STOREY } from '../src/sim/storeys.ts';
import { RAPIER } from './lab.ts';

const sc: Scenario = { ...SCENARIOS.sandbox, terrain: [], budget: null, stoneSupply: 999, groups: [] }, empty: Blueprint = { ...sc.starter, pieces: [], units: [], fastenings: [], rubble: [] };
const brush = (tool: Brush['tool'], wall: Partial<Wall> = {}): Brush => ({ tool, yaw: 0, roll: null, lift: 0, fastenWith: tool === 'stone' ? 'mortar' : tieOf(tool, { ...WALL, ...wall }, 'rope'), wall: { ...WALL, ...wall } });
const put = (bp: Blueprint, b: Brush, from: Spot, to = from) => { const g = ghosts(b, from, to, bp, sc); assert.deepEqual([...new Set(g.map(q => q.error))], [null], b.tool); return place(g, sc, b.fastenWith)(bp); };
const at = (x: number, z: number): Spot => ({ x, z, yaw: 0, roll: 0 });
const bare = { ...STOREY, battlements: false };
const YARDS: Record<string, Blueprint> = {
  'a timber wall': put(empty, brush('timberWall'), at(-3, 0), at(3, 0)),
  'a walkway': put(empty, brush('timberWall', { deck: true }), at(-3, 0), at(3, 0)),
  'a stone wall': put(empty, brush('stone', { wide: 7, high: 5 }), at(0, 0)),
  'a thick stone wall': put(put(empty, brush('stone', { wide: 7, high: 5 }), at(0, 0)), brush('stone', { wide: 7, high: 5 }), at(0, -0.52)),
  'a platform': put(empty, brush('platform', { storey: bare }), at(-2.5, 2), at(2.5, -2)),
  'a stone platform': put(empty, { ...brush('platform', { storey: { ...bare, stone: true } }), fastenWith: 'mortar' }, at(-2.5, 2), at(2.5, -2)),
};
/** The top of whatever is highest at a place, as a pointer straight above finds it. */
const onTop = (bp: Blueprint, x: number, z: number): Aim | null => { let best: Aim | null = null; for (const p of bp.pieces) { const h = aabbHalf(obb(p)), y = p.y + h[1]; if (p.kind !== 'brace' && p.kind !== 'stairs' && Math.abs(p.x - x) < h[0] && Math.abs(p.z - z) < h[2] && y > (best?.y ?? 0)) best = { x, y, z, n: [0, 1, 0], id: p.id }; } return best; };
const aims = (bp: Blueprint) => [-2.6, -1.3, 0.1, 1.9, 2.6].flatMap(x => [0.1, -0.4, -1].map(z => onTop(bp, x, z)).filter(a => !!a));
const holds = (bp: Blueprint, of: Piece[], about: string) => { const s = new Simulation(RAPIER, bp, sc); try { while (s.tick < 240) s.step(); for (const p of of) { const b = s.body(p.id)!; assert.ok(b && !b.shifted && Math.abs(s.pos(b)[1] - p.y) < 0.08, `${about}: ${p.id} stays`); } } finally { s.free(); } };

for (const [name, bp] of Object.entries(YARDS)) test(`${name} takes a hoarding, a roof and crenels wherever it is pointed at`, () => {
  const all = aims(bp); assert.ok(all.length >= 4, `${all.length} places`);
  for (const [tool, wall] of [['hoarding', {}], ['hoarding', { span: [4, 2] }], ['hoarding', { span: [3, 3] }], ['crenels', {}], ['crenels', { masonry: true }], ['roof', {}]] as [Brush['tool'], Partial<Wall>][]) {
    const thin = tool === 'roof' && /timber|a stone wall/.test(name), stoneOnWood = !!wall.masonry && /timber/.test(name); let last = bp, mine: Piece[] = [];
    for (const a of all) {
      const b = brush(tool, wall), s = spotFor(b, a, bp, sc), g = ghosts(b, s, s, bp, sc), says = g.find(q => q.error)?.error;
      if (thin) { if (says) assert.match(says, /Too narrow/, name); continue; } if (stoneOnWood && says) { assert.match(says, /Stone would fall off a beam/); continue; }
      assert.equal(says, undefined, `${tool} ${JSON.stringify(wall)} at ${a.x}, ${a.z}`); last = place(g, sc, b.fastenWith)(bp); mine = last.pieces.filter(p => !bp.pieces.some(q => q.id === p.id));
      if (tool !== 'hoarding') for (const p of mine) { const foot = onTop(bp, p.x, p.z); assert.ok(tool === 'roof' || (foot && Math.abs(p.y - sizeOf(p)[1] / 2 - foot.y) < 0.05), `${p.id} stands on it`); }
    }
    if (mine.length) holds(last, mine, `${tool} ${JSON.stringify(wall)} on ${name}`);
  }
});

test('crenels are drawn along an edge, close up with the next row, and never leave a gap', () => {
  const bp = YARDS['a platform'], b = brush('crenels'), from = spotFor(b, onTop(bp, -2.4, 1.9)!, bp, sc), to = { ...from, x: 0.3, z: from.z + 0.4 }, one = put(bp, b, from, to);
  const second = spotFor(b, onTop(one, 1.5, 1.9)!, one, sc), both = put(one, b, second, { ...second, x: 0.5 }), third = spotFor(b, onTop(both, 1.7, 1.9)!, both, sc), again = put(both, b, third, { ...third, x: 2.4 });
  const row = again.pieces.filter(p => p.kind === 'merlon').map(p => [p.x - sizeOf(p)[0] / 2, p.x + sizeOf(p)[0] / 2, p.z]).sort((p, q) => p[0] - q[0]);
  assert.ok(row.every(r => Math.abs(r[2] - row[0][2]) < 0.01), 'along one line'); assert.ok(row.at(-1)![1] - row[0][0] > 4.6, 'the whole edge'); for (let i = 1; i < row.length; i++) assert.ok(row[i][0] - row[i - 1][1] < 0.05, `gap of ${row[i][0] - row[i - 1][1]}`);
});

test('a hoarding says what is in the way where crenels stand already', () => {
  const bp = put(empty, brush('timberWall', { deck: true, shields: true }), at(-3, 0), at(3, 0)), b = brush('hoarding'), s = spotFor(b, onTop(bp, 0.1, -0.4)!, bp, sc);
  assert.match(ghosts(b, s, s, bp, sc)[0].error!, /stand there already/);
});

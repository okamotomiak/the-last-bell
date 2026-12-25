// Cover works by what it is: how tall and wide it stands, where, and where the arrow comes from.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER } from './lab.ts';
import { plan, row, type Put } from '../src/sim/layout.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import type { FieldKind, Scenario } from '../src/sim/model.ts';
import { ANIM } from '../src/sim/tune.ts';
import type { Person } from '../src/sim/units.ts';

const slab = (x: number, w: number, h: number): Put => ['stone', x, .42, 0, 0, [w, h, .25]], pair = (w: number, h: number) => [slab(-(.6 + w) / 2, w, h), slab((.6 + w) / 2, w, h)];
/** Somebody on a wall 1.5 m high and 1.1 m deep, and four bowmen who stand where they are put, `turn` degrees round from the front. Counts arrows, and does no harm. */
function gallery(cover: Put[], { turn = 0, kind = 'archer' as FieldKind, bowmen = 4, secs = 60, each = (_u: Person) => {} } = {}) {
  let shots = 0, hits = 0, back = 0; const a = turn * Math.PI / 180;
  for (const seed of [1, 2]) {
    const s: Scenario = structuredClone({ ...SCENARIOS.sandbox, starter: null! }); Object.assign(s, { seed, impacts: [], duration: 400, groups: [{ type: 'bowman', count: bowmen, t: 0 }] });
    const wall = [0, 1, 2].flatMap(() => row('stone', 5, -1.84, .92, 0).map(([k, x, z]): Put => [k, x, z, 0, 0, [.9, .5, 1.1]]));
    const sim = new Simulation(RAPIER, { ...plan(s, [...wall, ...cover], 'mortar', [[kind, 0, 0]], true), seed }, s), U = sim.units, shoot = sim.shots.loose.bind(sim.shots);
    U.fright = () => {}; U.arrow = b => { if (b.side === 'home') hits++; else back++; };
    sim.shots.loose = (by, side, ...rest) => { if (side === 'raid') shots++; shoot(by, side, ...rest); };
    try {
      while (sim.tick < secs * 60) {
        U.list.filter(u => u.side === 'raid').forEach((u, i) => {
          const o = (i - 1.5) * .8, x = Math.sin(a) * 9.5 + Math.cos(a) * o, z = Math.cos(a) * 9.5 - Math.sin(a) * o;
          u.b.rb.setTranslation({ x, y: u.hh + u.r + .02, z }, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.path = []; if (u.goal) { u.goal.x = x; u.goal.z = z; } u.mem.chose ??= 1;
        });
        sim.step(); sim.drain(); if (sim.tick > 200) each(U.home[0]);
      }
    } finally { sim.free(); }
  }
  return { rate: hits / Math.max(1, shots), shots, back };
}
const open = gallery([]);

test('taller cover stops more, and the archer behind it still hits', () => {
  const low = gallery(pair(.6, .7)), full = gallery(pair(.6, 1.1)); assert.ok(open.shots > 100);
  assert.ok(low.rate < open.rate * .8, `${low.rate} against ${open.rate} in the open`); assert.ok(full.rate < low.rate * .6, `${full.rate} against ${low.rate}`); assert.ok(full.back > open.back * .7, `${full.back} hits, ${open.back} in the open`);
});
test('a sliver of stone is less cover than a stone as wide as a man', () => { const thin = gallery(pair(.25, 1.1)), wide = gallery(pair(.6, 1.1)); assert.ok(wide.rate < thin.rate * .7, `${wide.rate} against ${thin.rate}`); });
test('cover in front does little against arrows from the side', () => { const front = gallery(pair(.6, 1.2)), side = gallery(pair(.6, 1.2), { turn: 90 }); assert.ok(front.rate < side.rate * .6, `${front.rate} against ${side.rate}`); });
test('timber and cut stone of one size shelter alike, in every yard', () => {
  const stone = gallery([slab(-.55, .76, 1.12), slab(.55, .76, 1.12)]), wood = gallery([['merlon', -.55, .42], ['merlon', .55, .42]]); assert.ok(stone.rate < open.rate / 2 && wood.rate < open.rate / 2, `${stone.rate}, ${wood.rate} and ${open.rate}`);
});
test('they crouch behind something low, stand up to shoot, and stay near their post', () => {
  const seen = new Set<number>(); gallery(pair(.6, 1.1), { secs: 25, each: u => { seen.add(Math.floor(u.b.aux + 1e-3)); assert.ok(Math.hypot(u.x, u.z) < 1.1, `${u.x}, ${u.z}`); } });
  assert.ok(seen.has(ANIM.cower) && seen.has(ANIM.shoot), [...seen].join());
});
test('nobody hides while there is no bow to hide from', () => { gallery(pair(.6, 1.1), { bowmen: 0, secs: 15, each: u => assert.ok(!u.mem.nook) }); });
test('crossbowmen wind behind cover, and guards wait behind it', () => {
  for (const kind of ['crossbow', 'guard'] as const) { let hid = 0, all = 0; gallery(pair(.6, 1.1), { kind, secs: 30, each: u => { all++; if (u.mem.nook) hid++; } }); assert.ok(hid > all / 2, `${kind}: ${hid} of ${all}`); }
});

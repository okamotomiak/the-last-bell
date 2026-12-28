// A dwarf on foot against a troll, a giant, a warg, a dog or a zombie bear: his axes land in the foe where he can reach it, he looks at it, what strikes him strikes him at his own height, nothing jumps, and a jump in the replay shows the same.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Vector3 } from 'three';
import { big, look, type Seen } from './dwarf-big.lab.ts'; import { D, yard } from './people.lab.ts'; import { battle } from './wings.lab.ts';
import type { Blueprint } from '../src/sim/model.ts'; import { indexOf, frameAt, pose, POSE } from '../src/game/recording.ts';

/** The nearest there is within three ticks of a blow, as the picture trails the battle by a tick or two. */
const nearest = (s: { at(t: number): Seen }, tick: number, k: 'axe' | 'blow') => { let best = s.at(tick)[k]; for (const by of [-3, -2, -1, 1, 2, 3]) { const x = s.at(tick + by)[k]; if (x.gap < best.gap) best = x; } return best; };
/** From the bone to the skin, and a little. */
const THICK: Record<string, number> = { troll: .16, siegeGiant: .2, warg: .16, dog: .1 };
for (const dwarf of ['vanguard', 'demolitionist']) for (const foe of ['troll', 'siegeGiant', 'warg', 'dog']) test(`the axes of a ${dwarf} land in a ${foe}, and he looks at it`, async () => {
  const s = await big(dwarf, 'open', foe); assert.ok(s.blows.length > 3);
  for (const e of s.blows) { const { gap, at } = nearest(s, e.tick, 'axe'), { looks } = s.at(e.tick); assert.ok(gap < THICK[foe], `tick ${e.tick}: ${gap} m from any bone of it`); assert.ok(at.y > .3 && at.y < 1.45, `it lands ${at.y} m up`); if (foe === 'warg' || foe === 'dog') assert.ok(looks < -.3, `he looks ${looks} up at a beast below him`); else assert.ok(looks > .45, `he looks ${looks} up at a giant`); } s.done();
});
for (const dwarf of ['vanguard', 'demolitionist']) for (const foe of ['troll', 'siegeGiant', 'warg', 'dog', 'zombear']) test(`what a ${foe} strikes a ${dwarf} with meets his body, neither over his head nor through him`, async () => {
  const s = await big(dwarf, 'hit', foe); assert.ok(s.blows.length > 3); for (const e of s.blows) { const { gap, at } = nearest(s, e.tick, 'blow'); assert.ok(gap < .1, `tick ${e.tick}: ${gap} m off`); assert.ok(at.y > .4 && at.y < 1.2, `on him ${at.y} m up`); } s.done();
});
test("a troll's club stops on a dwarf and springs back, it does not come out on his other side", async () => {
  const s = await big('vanguard', 'hit', 'troll'); for (const e of s.blows) { const from = Math.sign(s.at(e.tick - 6).blow.at.x); for (const by of [2, 4, 6, 8, 10]) { const { at, gap } = s.at(e.tick + by).blow; assert.ok(at.x * from > -.25, `${by} ticks after the blow at ${e.tick} it is ${at.x} m across`); if (by === 10) assert.ok(gap > .2, `and still in him, ${gap}`); } } s.done();
});
for (const foe of ['troll', 'warg', 'siegeGiant']) test(`in a real battle no joint of a dwarf jumps against a ${foe}, and from cold it is the same`, async () => {
  // the dwarfs raid: those are the ones who go for giants with their axes, and with no steam they have to do it on foot
  const bp = { ...D('timber', []), seed: 1, units: [-1.2, 1.2].map((x, i) => ({ id: `${foe}-${i + 1}`, kind: foe, x, y: 0, z: -2, yaw: 0 })) } as unknown as Blueprint, r = battle(bp, { ...yard([], { duration: 60, units: ['guard'], groups: [{ type: 'vanguard', count: 4, t: 0 }] as never }), seed: 1 } as never, 2400, { seed: 1 } as never, sim => { for (const u of sim.units.list) if (u.type === 'vanguard') { u.mem.steam = 0; u.mem.steamTick = sim.tick; } }), ix = indexOf(r);
  const cut = ix.exchanges.find(e => e.result === 'hit' && r.bodies[e.from]?.type === 'vanguard' && r.bodies[e.to]?.type === foe); assert.ok(cut, 'nobody strikes it'); const him = r.bodies[cut.from]!, a = new Float32Array(POSE);
  const s = await look(r, 'vanguard', foe, him, r.bodies[cut.to]!), from = Math.max(him.born + 2, cut.tick - 60), end = Math.min(cut.tick + 60, (ix.down.get(him.id) ?? Infinity) - 1, r.frames.at(-1)!.tick), names = Object.keys(s.at(from).joints); let was: Vector3[] | undefined, x = 0, y = 0, z = 0, seen = 0; const worst = { axe: 0, body: 0 }, where = { axe: '', body: '' };
  for (let t = from; t < end; t++) { if (!pose(r, him.slot, t, frameAt(r, t), a)) break; const now = s.at(t).world; if (was && Math.abs(a[1] - y) < .008 /* not while he drops off a deck: that is no fight on foot */ && ++seen) now.forEach((p, i) => { const d = Math.max(0, p.distanceTo(was![i]) - Math.hypot(a[0] - x, a[2] - z)), k = /^(pelvis|spine|chest|neck|head)$/.test(names[i]) ? 'body' : 'axe'; if (d > worst[k]) { worst[k] = d; where[k] = `${names[i]} at ${t}`; } }); was = now; x = a[0]; y = a[1]; z = a[2]; }
  assert.ok(seen > 60, `only ${seen} ticks on his feet`); assert.ok(worst.axe < .34, `${where.axe}: ${worst.axe} m in a tick`); assert.ok(worst.body < .14 /* he throws himself into a blow at up to .132, rising and falling over six ticks */, `${where.body}: ${worst.body} m in a tick`); s.done();
  const one = await look(r, 'vanguard', foe, him, r.bodies[cut.to]!), warm = (() => { for (let t = cut.tick - 30; t < cut.tick; t++) one.at(t); return one.at(cut.tick).world; })(); one.done(); const two = await look(r, 'vanguard', foe, him, r.bodies[cut.to]!), cold = two.at(cut.tick).world; two.done(); const off = Math.max(...warm.map((p, i) => p.distanceTo(cold[i]))); assert.ok(off < .12, `${off} m off after a jump`);
});

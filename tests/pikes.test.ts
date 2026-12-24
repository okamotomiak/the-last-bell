import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, yard, Simulation } from './people.lab.ts';
import { braced, ranked, POINT } from '../src/sim/pikes.ts';
import type { Blueprint, UnitKind } from '../src/sim/model.ts';

type Spot = [number, number, number?];
/** Pikemen on open ground looking down the lane (+z), settled and set. */
function line(spots: Spot[], more: [UnitKind, number, number][] = []) {
  const bp = D('timber', []) as Blueprint; bp.units = [...spots.map(([x, z, yaw = 0], i) => ({ id: `pikeman-${i + 1}`, kind: 'pikeman' as const, x, y: 0, z, yaw })), ...more.map(([kind, x, z], i) => ({ id: `${kind}-${i + 1}`, kind, x, y: 0, z, yaw: 0 }))];
  const s = new Simulation(RAPIER, bp, yard([], { duration: 200, units: ['pikeman', 'guard', 'archer'] })); for (let i = 0; i < 160; i++) s.step(); s.drain(); return s;
}
const TWO: Spot[] = [[-.45, 0], [.45, 0], [-.45, -.95], [.45, -.95]];
const steps = (s: Simulation, n: number, each?: () => void) => { for (let i = 0; i < n && !s.ended; i++) { s.step(); each?.(); } };

test('two ranks set themselves and know it, the rear with the pike over the front', () => {
  const s = line(TWO); try {
    const men = s.units.home; assert.ok(men.every(u => braced(s.units, u) && ranked(s.units, u)), men.map(u => `${u.reason}`).join());
    assert.deepEqual(men.map(u => u.pose), [19, 19, 20, 20]);
  } finally { s.free(); }
});

/** What a leaping warg comes to that is sent straight at the first man: how near it got, how much it lost. */
function leap(spots: Spot[], from: [number, number]) {
  const s = line(spots); try {
    const u = s.units.recruit('warg', from[0], from[1]); let near = 9, met = Infinity;
    steps(s, 420, () => { const d = Math.min(...s.units.home.filter(o => o.state !== 'down').map(o => Math.hypot(o.x - u.x, o.z - u.z))); near = Math.min(near, d); if (u.hp < u.maxHp && met === Infinity) met = d; });
    return { near, met, left: u.hp / u.maxHp, lost: s.units.home.filter(o => o.hp <= 0).length, hurt: s.units.home.reduce((n, o) => n + o.maxHp - o.hp, 0) };
  } finally { s.free(); }
}
test('a warg that comes head on is stopped by two ranks, less so by one man, and does best from the side', () => {
  const front = leap(TWO, [0, 9]), alone = leap([[0, 0]], [0, 9]), side = leap(TWO, [-8, -.4]); console.log({ front, alone, side });
  assert.ok(front.met > 1.4, `stopped at the points, not at ${front.met}`); assert.equal(front.lost, 0); assert.ok(front.hurt < alone.hurt || alone.lost > front.lost); assert.ok(side.hurt > front.hurt);
});

function ox(spots: Spot[]) {
  const s = line(spots); try {
    const u = s.units.recruit('dornak', 0, 9); let stops = 0; steps(s, 900, () => { if (/pikes/.test(u.reason)) stops++; });
    return { stops, left: u.hp, max: u.maxHp, z: u.z, lost: s.units.home.filter(o => o.hp <= 0).length };
  } finally { s.free(); }
}
test('a Dornak loses more on two ranks than on one man', () => { const two = ox(TWO), one = ox([[0, 0]]); console.log({ two, one }); assert.ok(two.left < one.left); });

test('a broken rank loses what the rank gave', () => {
  const s = line([[-.45, 0], [.45, 0]]); try { const [a, b] = s.units.home; assert.ok(ranked(s.units, a)); s.units.hurt(b, 9, 'x', 'Test', 'cut'); steps(s, 5); assert.ok(!ranked(s.units, a) && braced(s.units, a)); } finally { s.free(); }
});
test('the points of the rear rank clear the front rank', () => {
  const s = line(TWO); try { for (const r of s.units.home.slice(2)) for (const f of s.units.home.slice(0, 2)) { // the shaft runs .27 to the right of its owner at shoulder height
    const x = r.x + Math.cos(r.yaw) * -.27, z = r.z + Math.sin(r.yaw) * .27, dx = f.x - x, dz = f.z - z, off = Math.abs(dx * Math.cos(r.yaw) - dz * Math.sin(r.yaw)); assert.ok(off > .16, `${off} from the neck`); assert.ok(r.z + POINT > f.z + 1); } } finally { s.free(); }
});

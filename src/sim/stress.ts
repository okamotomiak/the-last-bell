import type RAPIER from '@dimforge/rapier3d-compat';
import { add, dist, dot, mul, rot } from './math.ts';
import type { Blueprint, Scenario } from './model.ts';
import { Simulation, type Body } from './sim.ts';
import { linesFor, retainerFor } from './suspension.ts';
import { HZ, SETTLE } from './tune.ts';

type Swing = { state: 'held' | 'strained' | 'failed'; drift: number; early?: boolean };

// A long post's centre can move 18 cm while the foot stays bolted down.
// Count that as elastic sway unless the post actually slides or tips.
function lostFooting(sim: Simulation, post: Body) {
  const up = rot(sim.rotation(post), [0, 1, 0]);
  const bottom = -post.dims[1] / 2;
  const foot = add(sim.pos(post), mul(up, bottom));
  return dot(up, post.up0) < 0.97 || dist(foot, add(post.home, mul(post.up0, bottom))) > 0.18;
}

export interface Stress {
  pieces: Map<string, number>;
  live?: Map<string, number>;
  endTies?: Map<string, number>;
  trails?: Map<string, { at: [number, number, number]; q: [number, number, number, number] }[]>;
  ties: Map<string, number>;
  slipped: Set<string>;
  /** Peak travel in metres at any support, keyed by the hanging piece. */
  swings?: Map<string, Swing>;
}
export function testBuild(R: typeof RAPIER, b: Blueprint, s: Scenario, path?: string[]): Stress {
  const loads = b.pieces.filter((p) => p.sling);
  // The trial yard has no raid or economy. Leave defenders out of the swing
  // path so they can't absorb a hit or re-tie a broken support during the test.
  const sim = new Simulation(R, loads.length ? { ...b, units: [] } : b, {
    ...s,
    village: undefined,
    convoy: undefined,
    groups: [],
    impacts: [],
    engines: [],
    repel: false,
    objective: false,
  });
  const pieces = new Map<string, number>(),
    ties = new Map<string, number>(),
    slipped = new Set<string>();
  try {
    const catches = new Set<string>();
    const lines = loads.map((load) => {
      const hold = b.fastenings.find((f) => f.a === load.id && f.b === 'ground' && f.kind === 'rope');
      if (hold) catches.add(hold.id);
      const supports = linesFor(load, b.pieces);
      const rear = hold && load.sling?.rear ? retainerFor(load, b.pieces, s.terrain) : undefined;
      const incomplete = supports.length !== 2 || !!(rear && !rear.anchor);
      if (rear?.anchor) supports.push({ ...rear, anchor: rear.anchor });
      return { load, hold, supports, incomplete, early: false };
    });
    const travel = new Map<string, number>();
    const broken = new Set<string>();
    const scanDamage = () => {
      // A counterweight and its load can trade height while the support stays
      // put. Keep checking the pulley mount and anything fastened to the build.
      const mobile = new Set<string>();
      for (const l of sim.links)
        if (l.cable) {
          mobile.add(l.cable.a.body.id);
          mobile.add(l.cable.b.body.id);
          for (const g of l.cable.guides) if (g.travelling) mobile.add(g.body.id);
        }
      if (mobile.size)
        for (const f of b.fastenings) {
          if (!f.cable) {
            mobile.delete(f.a);
            mobile.delete(f.b);
          }
        }
      for (const p of b.pieces) {
        const body = sim.body(p.id);
        const shifted = body?.shifted && !p.sling && !p.cargo && !mobile.has(p.id) && !['gate', 'bridge'].includes(body.kind);
        if (!body || body.gone || (shifted && (!travel.has(p.id) || lostFooting(sim, body)))) {
          slipped.add(p.id);
          pieces.set(p.id, 1);
        }
      }
      const live = new Set(sim.links.map((l) => l.id));
      for (const f of b.fastenings)
        if (!catches.has(f.id) && !live.has(f.id)) {
          ties.set(f.id, 1);
          pieces.set(f.a, 1);
          pieces.set(f.b, 1);
          broken.add(f.a);
          broken.add(f.b);
        }
    };
    const failed = ({ incomplete, load, supports }: (typeof lines)[number]) =>
      incomplete || slipped.has(load.id) || supports.some(({ anchor }) => slipped.has(anchor.id) || broken.has(anchor.id));
    const trails: NonNullable<Stress['trails']> = new Map();
    const ticks = SETTLE + (loads.length || path?.length ? 3 * HZ : 0);
    for (let i = 0; i < ticks; i++) {
      if (i === SETTLE) {
        // Check every armed rig before cutting any catches. A missing catch on
        // a saved free-swinging load is intentional, not an early failure.
        scanDamage();
        if(path?.length)for(const id of path)if(['slide','cart'].includes(sim.body(id)?.fitting?.gear?.kind??''))sim.machines.tryPart(id);
        if (path?.length) for (const f of b.fastenings) if (f.rig?.payout) sim.rigging.cutWire(f.id);
        for (const line of lines) {
          const { hold, load } = line;
          if (!hold) continue;
          const latch = sim.links.find((l) => l.id === hold.id && l.b.id === load.id && l.retainer);
          line.early = !latch || failed(line);
          if (latch) sim.release(latch, null, 0, 'Test swing');
        }
      }
      sim.step();
      if (path && i % 9 === 0)
        for (const id of path) {
          const body = sim.body(id);
          if (!body || body.gone) continue;
          const points = trails.get(id) ?? [];
          const at = sim.pos(body),
            q = sim.rotation(body),
            last = points.at(-1);
          if (!last || dist(last.at, at) > 0.1 || Math.hypot(...q.map((n, j) => n - last.q[j])) > 0.1) points.push({ at, q });
          trails.set(id, points);
        }
      // The hold-back line loads its post from the very first step. Ordinary
      // builds retain the original measurement window at the end of settling.
      if (i < SETTLE - 15 && !loads.length && !path?.length && !sim.bp.fastenings.some((f) => f.cable?.material)) continue;
      for (const { supports } of lines)
        for (const { anchor, pivot, local } of supports) {
          const post = sim.body(anchor.id);
          if (!post) continue;
          const tip = add(sim.pos(post), rot(sim.rotation(post), local));
          travel.set(anchor.id, Math.max(travel.get(anchor.id) ?? 0, dist(tip, pivot)));
        }
      for (const l of sim.links)
        if (!l.b.frame && l.kind !== 'hook') ties.set(l.id, Math.max(ties.get(l.id) ?? 0, sim.flex(l) / l.limit));
      for (const body of sim.bodies)
        if (!body.gone && !body.frame) pieces.set(body.id, Math.max(pieces.get(body.id) ?? 0, body.load));
    }
    scanDamage();
    const live = new Map(sim.bodies.filter((b) => !b.gone).map((b) => [b.id, b.load]));
    const endTies = new Map(sim.links.map((l) => [l.id, sim.flex(l) / l.limit]));
    if (!loads.length) return { pieces, ties, slipped, live, endTies, trails };
    const swings = new Map<string, Swing>();
    for (const line of lines) {
      const { load, supports, early } = line;
      const drift = Math.max(0, ...supports.map(({ anchor }) => travel.get(anchor.id) ?? 0));
      // A tall post can sway at the tip while its centre stays put. Use the
      // same 18 cm displacement warning as the solver and the overlay's 60% band.
      const strained = drift >= 0.18 || supports.some(({ anchor }) => (pieces.get(anchor.id) ?? 0) >= 0.6);
      // A falling grate may break on impact. The preview rates the
      // supports, not the deliberately spent deck or its loose stones.
      const lost = load.sling?.deadfall
        ? supports.some(({ anchor }) => slipped.has(anchor.id) || broken.has(anchor.id))
        : failed(line);
      const state = early || lost ? 'failed' : strained ? 'strained' : 'held';
      swings.set(load.id, { state, drift, ...(early && { early }) });
    }
    return { pieces, ties, slipped, swings, live, endTies, trails };
  } finally {
    sim.free();
  }
}

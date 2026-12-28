import { choosePassage } from './crawling.ts';
import type { V3 } from './model.ts';
import type { Simulation } from './sim.ts';

export interface RaidPath { points: V3[]; blocked: boolean; crawl?: V3 }

/** Sample ordinary infantry across the occupied front. A secret wave
 * shows the whole frontage so the preview never gives away its orders. */
function starts(sim: Simulation) {
  const groups = sim.s.secret ? [] : sim.s.groups.filter(g => g.count);
  const lanes = new Map<number, [number, number]>();
  let index = 0;
  for (const g of groups.length ? groups : [{ t: 0, count: 6 }]) {
    const { at, cols } = sim.units.formation(g);
    for (let j = 0; j < Math.min(g.count, cols); j++) {
      const p = at(index + j);
      if (!lanes.has(p[0])) lanes.set(p[0], p);
    }
    index += g.count;
  }
  const all = [...lanes.values()].sort((a, b) => a[0] - b[0]);
  return all.length <= 3 ? all : [all[0], all[Math.floor(all.length / 2)], all[all.length - 1]];
}

/** Use the same partial A* result as a blocked raider. A crawl joins two
 * standing paths at ground level, never over the top of the beam. */
export function raidPaths(sim: Simulation): RaidPath[] {
  const n = sim.nav, W = sim.units.war, [gx, gy, gz] = sim.s.bell;
  const point = (c: number): V3 => [n.x(c), n.height[c] + .09, n.z(c)];
  return starts(sim).map(([x, z], i) => {
    const seed = sim.bp.seed + i * 17;
    const toBell = (sx: number, sz: number) => n.path(sx, sz, gx, gz, 1.05, 0, seed, { shun: true, y1: gy });
    const route = toBell(x, z);
    if (!route.ok) {
      const passage = choosePassage(W, 0, x, z, W.ground(x, z));
      if (passage) {
        const { a, b } = passage;
        const approach = n.path(x, z, n.x(a), n.z(a), .12, 0, seed, { links: false, shun: true });
        const exit = toBell(n.x(b), n.z(b));
        if (approach.ok && exit.ok) return {
          points: [...approach.cells, ...exit.cells].map(point), blocked: false,
          crawl: [(n.x(a) + n.x(b)) / 2, n.base[a] + .09, (n.z(a) + n.z(b)) / 2] as V3,
        };
      }
    }
    return { points: route.cells.map(point), blocked: !route.ok };
  });
}

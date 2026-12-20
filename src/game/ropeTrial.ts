import type RAPIER from '@dimforge/rapier3d-compat';
import { ZUP, dist, qinv, qmul } from '../sim/math.ts';
import { fasteningMembers, type Blueprint, type Q4, type Scenario, type V3 } from '../sim/model.ts';
import { Simulation } from '../sim/sim.ts';
import { HZ, SAMPLE, SETTLE } from '../sim/tune.ts';

export type TrialInput = { bp: Blueprint; site: Scenario; id?: string };
export type Trial = {
  frames: { pieces: { id: string; centre: V3; q: Q4; fragment?: { source: string; size: V3 } }[]; gone: string[] }[];
  fps: number;
  /** First frame without the selected rope. -1 for an uncut trial. */
  releaseFrame: number;
  note: string;
};

const unroll = qinv(ZUP);

/** Run the same joints and catches as a battle, without defenders, raiders
 * or economy changes. Record split pieces too, so a broken load stays visible on the grid. */
export function ropeTrial(R: typeof RAPIER, { bp, site, id }: TrialInput): Trial {
  const copy = structuredClone({ ...bp, units: [] });
  const sim = new Simulation(R, copy, {
    ...site,
    starter: copy,
    village: undefined,
    convoy: undefined,
    groups: [],
    impacts: [],
    engines: [],
    objective: false,
    repel: false,
    duration: 4,
  });
  try {
    const frames: Trial['frames'] = [];
    const target = bp.fastenings.find((f) => f.id === id && f.kind === 'rope');
    const watch = target && new Set([...fasteningMembers(target), target.rig?.lift, target.rig?.weight]);
    const initial = new Map<string, V3>();
    const sources = new Map(bp.pieces.map((p) => [p.id, p.id]));
    let releaseFrame = -1,
      cut = false,
      moved = false,
      broke = false,
      drop = 0;
    for (let tick = 0; tick <= SETTLE + 2 * HZ; tick++) {
      if (tick) sim.step();
      if (tick % SAMPLE !== 0) continue;
      if (tick === SETTLE && target) {
        const link = sim.links.find((l) => l.id === target.id && l.kind === 'rope');
        if (link) {
          sim.release(link, null, sim.flex(link), 'Test cut');
          cut = true;
        }
      }
      const live = new Set(sim.links.map((l) => l.id));
      const gone = bp.fastenings.filter((f) => !live.has(f.id)).map((f) => f.id);
      if (releaseFrame < 0 && target && !live.has(target.id)) releaseFrame = frames.length;
      const pieces: Trial['frames'][number]['pieces'] = [];
      for (const p of bp.pieces) {
        const body = sim.body(p.id);
        if (!body) {
          if (initial.has(p.id)) broke = true;
          continue;
        }
        const centre = sim.pos(body),
          q = sim.rotation(body);
        pieces.push({ id: p.id, centre, q: (p.kind === 'beam' && !p.sawn) || p.kind === 'brace' ? qmul(q, unroll) : q });
        if (watch && !watch.has(p.id) && !(p.cargo && watch.has(p.cargo))) continue;
        if (tick === (target ? SETTLE : 0)) initial.set(p.id, centre);
        const start = initial.get(p.id);
        if (start) {
          drop = Math.max(drop, start[1] - centre[1]);
          moved ||= dist(start, centre) > 0.12;
        }
      }
      // The simulation keeps a parent ID for both halves. Use the actual
      // fragment axes here, including the local Y axis of a split log.
      for (const b of sim.bodies) {
        if (b.gone || !b.parent || !['board', 'stone', 'log'].includes(b.kind) || !b.cut.some(Boolean)) continue;
        const source = sources.get(b.parent);
        if (!source) continue;
        sources.set(b.id, source);
        const size: V3 = b.kind === 'log' ? [b.dims[0] * 2, b.dims[1], b.dims[0] * 2] : b.dims;
        pieces.push({ id: b.id, centre: sim.pos(b), q: sim.rotation(b), fragment: { source, size } });
      }
      frames.push({ pieces, gone });
    }
    function outcome() {
      if (id && !target) return 'That rope is unavailable.';
      if (target && !cut) return 'The rope gave way before the test cut.';
      if (!target && frames.at(-1)!.gone.length) return 'A fastening gave way under load.';
      if (broke && drop > 0.2) return 'The load dropped and a piece broke.';
      if (broke) return cut ? 'A piece broke apart after the cut.' : 'A piece broke under load.';
      if (drop > 0.2) return cut ? 'The load dropped after the cut.' : 'The load dropped without a cut.';
      if (moved) return cut ? 'The assembly shifted after the cut.' : 'The assembly shifted under load.';
      return cut ? 'The assembly stayed steady after the cut.' : 'The assembly held steady.';
    }
    return { frames, fps: HZ / SAMPLE, releaseFrame, note: outcome() };
  } finally {
    sim.free();
  }
}

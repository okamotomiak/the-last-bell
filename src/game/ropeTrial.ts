import type RAPIER from '@dimforge/rapier3d-compat';
import { ZUP, dist, qinv, qmul } from '../sim/math.ts';
import { fasteningMembers, type Blueprint, type Q4, type Scenario, type V3 } from '../sim/model.ts';
import { Simulation } from '../sim/sim.ts';
import { HZ, SAMPLE, SETTLE } from '../sim/tune.ts';

export type TrialInput = { bp: Blueprint; site: Scenario; id?: string };
export type Trial = {
  frames: { pieces: { id: string; centre: V3; q: Q4 }[]; gone: string[] }[];
  fps: number;
  /** First frame without the selected rope. -1 for an uncut trial. */
  releaseFrame: number;
  note: string;
};

const unroll = qinv(ZUP);

/** Run the same joints and catches as a battle, without defenders, raiders
 * or economy changes. Only original piece IDs are drawn by the editor. */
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
        pieces.push({ id: p.id, centre, q: p.kind === 'beam' || p.kind === 'brace' ? qmul(q, unroll) : q });
        if (watch && !watch.has(p.id) && !(p.cargo && watch.has(p.cargo))) continue;
        if (tick === (target ? SETTLE : 0)) initial.set(p.id, centre);
        const start = initial.get(p.id);
        if (start) {
          drop = Math.max(drop, start[1] - centre[1]);
          moved ||= dist(start, centre) > 0.12;
        }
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

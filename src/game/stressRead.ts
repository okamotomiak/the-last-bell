import { QS, STRIDE, type Frame, type LineGauge } from '../sim/tune.ts';
import { frameAt, isFailure, type Recording } from './recording.ts';
import type { Stress } from '../sim/stress.ts';

// A different wall may have broken first. Inspect a selected trap as a
// whole, including the support at the other end of a failed fastening.
export function stressFailure(r: Recording, selected: string | null) {
  const parts = r.blueprint.pieces;
  const rig = selected && parts.find(p => p.id === selected)?.assembly;
  const ids = new Set(parts.filter(p => !rig || p.assembly === rig).map(p => p.id));
  const event = r.events.find(e => isFailure(e) && (e.type === 'split' || e.type === 'fracture' || e.type === 'release') &&
    (ids.has(e.id) || (e.type === 'release' && e.other && ids.has(e.other))));
  return { event, rig };
}

export type StressMode = 'live' | 'peak';
type Snapshot = { frame: number; last?: Frame; best: number[]; history: Map<string, number> };
const cache = new WeakMap<Recording, Snapshot>();
function spikes(frame: Frame, best: number[], tick: number) {
  const s = frame.spikes;
  if (s) for (let i = 0; i < s.length; i += 3) if (s[i] <= tick) best[s[i + 1]] = Math.max(best[s[i + 1]] ?? 0, s[i + 2]);
}
export function readStress(r: Recording | null, tick: number, mode: StressMode, trial?: Stress | null) {
  const at = r?.frames.length ? frameAt(r, tick) : -1,
    frame = r?.frames[at];
  const gauges = new Map<string, LineGauge>(frame?.gauges?.map((q) => [q[0], q]));
  let best: number[] | undefined, lines: Map<string, number> | undefined;
  if (r && frame && mode === 'peak') {
    let c = cache.get(r);
    // A seek backwards or replacement of the last partially sampled frame
    // invalidates everything after it. Never borrow a later failure.
    if (!c || c.frame > at || c.last !== r.frames[c.frame]) {
      c = { frame: -1, best: [], history: new Map() };
      cache.set(r, c);
    }
    for (let j = c.frame + 1; j <= at; j++) {
      const f = r.frames[j];
      for (let i = 0; i < f.n; i++) c.best[i] = Math.max(c.best[i] ?? 0, f.xf[i * STRIDE + 7] / QS);
      spikes(f, c.best, tick);
      if (f.gauges) for (const [id, q, peak] of f.gauges) c.history.set(id, Math.max(c.history.get(id) ?? 0, q, peak));
    }
    c.frame = at;
    c.last = frame;
    best = c.best;
    lines = c.history;
    const next = r.frames[at + 1];
    if (next && tick > frame.tick) {
      if (next.spikes) {
        best = best.slice();
        spikes(next, best, tick);
      }
      if (next.gauges?.length) {
        lines = new Map(lines);
        for (const [id, , peak, when] of next.gauges) if (when <= tick) lines.set(id, Math.max(lines.get(id) ?? 0, peak));
      }
    }
  }
  return {
    body: (id: string, slot: number) =>
      frame
        ? (best?.[slot] ?? (frame.xf[slot * STRIDE + 7] || 0) / QS)
        : ((mode === 'live' ? trial?.live?.get(id) : undefined) ?? trial?.pieces.get(id) ?? 0),
    tie: (id: string, fallback = 0) =>
      frame
        ? (lines?.get(id) ?? gauges.get(id)?.[1] ?? fallback)
        : ((mode === 'live' ? trial?.endTies?.get(id) : undefined) ?? trial?.ties.get(id) ?? fallback),
    fatigue: (id: string) => gauges.get(id)?.[4] ?? 0,
  };
}
// The peak is measured. Interpolation between joints is a visual estimate.
// A supported end is cool unless that particular joint is overloaded.
export function spanLoad(peak: number, left: number, right: number, at: number, hottest: number) {
  return [
    Math.max(peak * (left === 0 ? 0.26 : 0.5), left, hottest * (1 - at)),
    Math.max(peak, hottest * (1 - Math.abs(2 * at - 1))),
    Math.max(peak * (right === 0 ? 0.26 : 0.5), right, hottest * at),
  ];
}
export const ramp = ['#1646e8', '#00cbee', '#39cf4e', '#f6e52d', '#fa7021', '#ed281b'];
export const heatColor = (v: number) => ramp[Math.min(5, Math.max(0, Math.round(v * 5)))];

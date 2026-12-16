import type { BodyMeta, Frame, SimEvent, AgentNote, Result, EvType } from '../sim/sim.ts';
import { STRIDE, timeOf } from '../sim/sim.ts';
import { cost, label, type Blueprint, type Scenario } from '../sim/model.ts';

/** Everything needed to show a run again. Live view and replay both read from this. */
export interface Recording {
  id: number;
  blueprint: Blueprint;
  scenario: Scenario;
  bodies: BodyMeta[];
  frames: Frame[];
  events: SimEvent[];
  notes: AgentNote[];
  result: Result | null;
  ended: boolean;
}
export const newRecording = (id: number, blueprint: Blueprint, scenario: Scenario): Recording => ({
  id,
  blueprint,
  scenario,
  bodies: [],
  frames: [],
  events: [],
  notes: [],
  result: null,
  ended: false,
});
export const headTick = (r: Recording) => (r.frames.length ? r.frames[r.frames.length - 1].tick : 0);

export function frameAt(r: Recording, tick: number): number {
  let lo = 0,
    hi = r.frames.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (r.frames[m].tick <= tick) lo = m;
    else hi = m - 1;
  }
  return lo;
}
export const alive = (b: BodyMeta, tick: number) => b.born <= tick && tick < b.died;
/** Writes position, quaternion and load for one body. */
export function pose(r: Recording, slot: number, tick: number, fi: number, out: Float32Array): boolean {
  const a = r.frames[fi],
    b = r.frames[Math.min(fi + 1, r.frames.length - 1)],
    o = slot * STRIDE;
  if (!a || !b || (slot >= a.n && slot >= b.n)) return false;
  const A = slot < a.n ? a.xf : b.xf,
    B = slot < b.n ? b.xf : a.xf,
    u = b.tick > a.tick ? Math.min(1, Math.max(0, (tick - a.tick) / (b.tick - a.tick))) : 0;
  let dot = 0;
  for (let i = 3; i < 7; i++) dot += A[o + i] * B[o + i];
  const s = dot < 0 ? -1 : 1;
  let m = 0;
  for (let i = 0; i < 8; i++) {
    const bv = i > 2 && i < 7 ? B[o + i] * s : B[o + i];
    out[i] = A[o + i] + (bv - A[o + i]) * u;
    if (i > 2 && i < 7) m += out[i] * out[i];
  }
  m = Math.sqrt(m) || 1;
  for (let i = 3; i < 7; i++) out[i] /= m;
  return true;
}
export function noteAt(r: Recording, id: string, tick: number, withRoute = false): AgentNote | null {
  for (let i = r.notes.length - 1; i >= 0; i--) {
    const n = r.notes[i];
    if (n.id === id && n.tick <= tick && (!withRoute || n.route)) return n;
  }
  return null;
}
const FAIL: EvType[] = ['split', 'fracture', 'release', 'bell-detached', 'shift'];
export const isFailure = (e: SimEvent) => FAIL.includes(e.type);
export const firstFailure = (r: Recording) =>
  r.events.find((e) => isFailure(e) && e.type !== 'shift') ?? r.events.find(isFailure) ?? null;
export const firstMove = (r: Recording) => r.events.find((e) => e.type === 'shift') ?? null;
export function capLeader(r: Recording, tick: number): { id: string; p: number } | null {
  const f = r.frames[frameAt(r, tick)];
  if (!f) return null;
  let best: { id: string; p: number } | null = null;
  for (const b of r.bodies)
    if (b.kind === 'raider' && b.slot < f.n && alive(b, tick)) {
      const p = f.xf[b.slot * STRIDE + 7];
      if (p > 0.001 && (!best || p > best.p)) best = { id: b.id, p };
    }
  return best;
}
/** The original piece an id belongs to: post-6ab came from post-6. */
export const rootId = (id: string) => /^(frame-)?[a-z]+(-[a-z]+)?-\d+/.exec(id)?.[0] ?? id;

export interface Summary {
  won: boolean;
  reason: string;
  stars: number;
  cost: number;
  firstFail: number | null;
  firstText: string;
  survived: number;
  frameIntact: boolean;
}
export function summarize(r: Recording): Summary {
  const f = firstFailure(r);
  return {
    won: !!r.result?.won,
    reason: r.result?.reason ?? 'Stopped early',
    stars: r.result?.stars ?? 0,
    cost: cost(r.blueprint),
    firstFail: f ? timeOf(f.tick) : null,
    firstText: f ? f.observed : 'Nothing broke',
    survived: r.result ? timeOf(r.result.tick) : timeOf(headTick(r)),
    frameIntact: r.result?.frameIntact ?? false,
  };
}
export const better = (a: Recording, b: Recording | null) =>
  !!a.result?.won &&
  (!b ||
    a.result.stars > (b.result?.stars ?? 0) ||
    (a.result.stars === b.result?.stars && cost(a.blueprint) < cost(b.blueprint)));
export function diff(a: Blueprint, b: Blueprint): string[] {
  const A = new Map(a.pieces.map((p) => [p.id, p])),
    out: string[] = [];
  for (const p of b.pieces) {
    const q = A.get(p.id);
    A.delete(p.id);
    if (!q) out.push(`${label(p.id)} added`);
    else if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > 0.02 || p.yaw !== q.yaw) out.push(`${label(p.id)} moved`);
  }
  for (const id of A.keys()) out.push(`${label(id)} removed`);
  const iron = (x: Blueprint) => x.fastenings.filter((f) => f.kind === 'iron').length,
    di = iron(b) - iron(a),
    dt = b.fastenings.length - a.fastenings.length;
  if (dt) out.push(`${Math.abs(dt)} ${dt > 0 ? 'more' : 'fewer'} fastenings`);
  if (di) out.push(`${Math.abs(di)} ${di > 0 ? 'more' : 'fewer'} in iron`);
  return out;
}

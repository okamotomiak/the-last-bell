// Iron spikes fitted to the faces of a part. They go with it wherever it falls,
// swings or rolls, and wound whoever is driven onto them. They are drawn standing
// out of the face but are no obstacle: a body stops at the face, with the points in it.
import { dot, qinv, rot, ZUP } from './math.ts';
import { horizontalLog, pieceQ, shapeOfPart, sizeOf, type Piece, type V3 } from './model.ts';
import type { Body } from './sim.ts';

/** How far the points stand out of the face, and how far apart they are set. */
export const SPIKE = { long: 0.24, gap: 0.26 } as const;
/** The six faces in a part's own frame. `spikes` on a part holds one bit for each. */
export const FACES: readonly V3[] = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
const SIDES = ['Left', 'Right', 'Bottom', 'Top', 'Back', 'Front'];
/** What to call each face, by where it looks as the part stands now. */
export function faceNames(p: Pick<Piece, 'yaw' | 'pitch' | 'roll' | 'kind'>): string[] {
  const q = pieceQ(p as Piece), names = FACES.map((f) => {
    const n = rot(q, f), k = [1, 0, 2].reduce((m, i) => (Math.abs(n[i]) > Math.abs(n[m]) + 0.01 ? i : m), 1);
    return SIDES[2 * k + (n[k] > 0 ? 1 : 0)];
  });
  return new Set(names).size === 6 ? names : SIDES;
}
export const faces = (mask = 0) => [0, 1, 2, 3, 4, 5].filter((i) => mask & (1 << i));
export const axisOf = (face: number) => face >> 1;
export const signOf = (face: number) => (face & 1 ? 1 : -1);

const KINDS = ['post', 'beam', 'brace', 'plank', 'merlon', 'stone', 'block'];
export const canSpike = (p: Pick<Piece, 'kind' | 'gear' | 'round' | 'tree' | 'sling' | 'cargo'>) =>
  KINDS.includes(p.kind) && !p.gear && !p.round && !p.tree && !p.sling && !p.cargo;
export const spikeError = (p: Piece) =>
  p.spikes === undefined || (canSpike(p) && Number.isInteger(p.spikes) && p.spikes > 0 && p.spikes < 64) ? null : 'Invalid spikes';
/** What the iron costs: three credits a square metre, and at least one a face. */
export const spikeCost = (p: Pick<Piece, 'spikes'> & Parameters<typeof sizeOf>[0]) => {
  const d = sizeOf(p);
  return faces(p.spikes).reduce((sum, i) => sum + Math.max(1, Math.round((3 * d[0] * d[1] * d[2]) / d[axisOf(i)])), 0);
};
/** A log lies along its own upright axis in the physics, so its faces go by other names there. */
export function bodySpikes(p: Piece) {
  if (!p.spikes || shapeOfPart(p) !== 'log' || !horizontalLog(p)) return p.spikes;
  return faces(p.spikes).reduce((mask, i) => {
    const n = rot(qinv(ZUP), FACES[i]);
    return mask | (1 << FACES.findIndex((f) => dot(f, n) > 0.9));
  }, 0);
}
/** The faces a half keeps. Nothing is left on the torn ends. */
export const halfSpikes = (mask: number | undefined, ax: 0 | 1, [low, high]: readonly [boolean, boolean]) =>
  (mask && mask & ~((low ? 1 << (2 * ax) : 0) | (high ? 2 << (2 * ax) : 0))) || undefined;

/** Half the size of a body, for a log as wide as it is round. */
export const halfOf = (b: Pick<Body, 'kind' | 'dims'>): V3 => (b.kind === 'log' ? [b.dims[0], b.dims[1] / 2, b.dims[0]] : [b.dims[0] / 2, b.dims[1] / 2, b.dims[2] / 2]);
/** Where each point stands, and which way it looks, in the body's own frame. A log has three rows, fanned out. */
export function spikeSpots(b: Pick<Body, 'kind' | 'dims'>, mask: number): { at: V3; out: V3 }[] {
  const h = halfOf(b);
  return faces(mask).flatMap((face) => {
    const k = axisOf(face), s = signOf(face), [i, j] = [0, 1, 2].filter((n) => n !== k);
    const row = (half: number) => {
      const n = Math.max(1, Math.round((2 * half) / SPIKE.gap));
      return Array.from({ length: n }, (_, m) => ((m + 0.5) / n) * 2 * half - half);
    };
    if (b.kind === 'log' && k !== 1) {
      const n = Math.max(1, Math.min(5, Math.round((Math.PI * h[0]) / 2 / SPIKE.gap))), side = k === 0 ? 2 : 0;
      return row(h[1]).flatMap((y) => Array.from({ length: n }, (_, m) => {
        const a = ((m + 0.5) / n - 0.5) * (Math.PI / 2), out: V3 = [0, 0, 0];
        out[k] = s * Math.cos(a);
        out[side] = Math.sin(a);
        return { at: [out[0] * h[0], y, out[2] * h[0]] as V3, out };
      }));
    }
    return row(h[i]).flatMap((a) => row(h[j]).flatMap((c) => {
      if (b.kind === 'log' && Math.hypot(a, c) > h[0]) return [];
      const at: V3 = [0, 0, 0];
      at[k] = s * h[k];
      at[i] = a;
      at[j] = c;
      return [{ at, out: FACES[face] }];
    }));
  });
}

/** How deep the points go by the speed someone meets them at, in metres a second.
 * Brushing against them or treading on them wounds once. Being thrown on them, or hit with them, can kill. */
export const stab = (speed: number) => (speed >= 7.5 ? 6 : speed >= 5 ? 4 : speed >= 2.4 ? 2 : speed >= 0.7 ? 1 : 0);

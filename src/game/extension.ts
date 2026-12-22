import { SPEC, aabbHalf, stoneUnits, isStone, obb, type Blueprint, type FastenKind, type Piece, type Scenario } from '../sim/model.ts';
import type { SurvivalState } from '../sim/survival.ts';
import { ghosts, type Ghost } from './editing.ts';
import { preview } from './preview.ts';

export const extendible = (p: Piece) => !p.fixed && !p.round && (p.kind === 'post' || p.kind === 'stone' || p.kind === 'block');

/** Extend one course from its existing end. The anchor is already paid for.
 * Skip the usual freehand rectangle and never silently accept a shorter run. */
export function extension(anchor: Piece, dx: number, dz: number, bp: Blueprint, s: Scenario, tie: FastenKind, sv?: SurvivalState | null) {
  if (!extendible(anchor)) return null;
  const { kind, yaw } = anchor;
  const along = Math.abs(dx) >= Math.abs(dz);
  const pitch = kind === 'post' ? SPEC.post.pitch : 2 * aabbHalf(obb(anchor))[along ? 0 : 2] + .02;
  const delta = along ? dx : dz;
  const count = Math.min(24, Math.round(Math.abs(delta) / pitch));
  if (!count) return null;
  const step = pitch * Math.sign(delta);
  const end = (n: number) => ({ x: anchor.x + (along ? step * n : 0), z: anchor.z + (along ? 0 : step * n), yaw, roll: 0 });
  const run = ghosts({ tool: kind, yaw, roll: null, lift: 0, fastenWith: tie }, end(1), end(count), bp, s);
  // Quote the proposed length even when the terrain prevents placing it.
  const all = run.map(g => ({ ...g, error: null }));
  const tag = preview(all, bp, s, tie, false, sv)!;
  const stones = bp.pieces.reduce((n,p)=>n+stoneUnits(p),0);
  const failure = (i: number, g: Ghost) => {
    if (g.error) return g.error;
    if (Math.abs(g.piece!.y - anchor.y) > .04) return 'Uneven course';
    if (isStone(kind) && stones + i + 1 > s.stoneSupply) return 'Stone limit';
    if (tag.error || (tag.left ?? 0) < 0) {
      const part = preview(all.slice(0, i + 1), bp, s, tie, false, sv)!;
      return part.error || ((part.left ?? 0) < 0 ? 'Over budget' : null);
    }
    return null;
  };
  let blocked = '';
  run.forEach((g, i) => {
    const reason = blocked || failure(i, g);
    if (reason) g.error = blocked ||= `Piece ${i + 1} · ${reason}`;
  });
  return { run, tag: { ...tag, error: blocked || tag.error } };
}

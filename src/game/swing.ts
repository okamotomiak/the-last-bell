import { wireShift } from './ropeEditor.ts';
import {
  lockedCastle,
  nextId,
  POST_HEIGHTS,
  obb,
  sizeOf,
  placementError,
  restY,
  suspensionError,
  touch,
  type Blueprint,
  type Piece,
  type Scenario,
} from '../sim/model.ts';
import { hungPiece, linesFor, slope, swingGap, type Load } from '../sim/suspension.ts';
import { seat, suspensionPreview, type Ghost } from './editing.ts';

const round = (v: number) => +v.toFixed(3);

/** Place the catch and the load as a single, undoable edit. Named posts
 * reuse their existing footing. Tree kits keep their built-in windlass. */
export function hangRig(load: Piece, bp: Blueprint, sc: Scenario, rear?: string) {
  const sling = load.sling!;
  if (rear) return suspensionPreview([{ ...load, sling: { ...sling, rear } }], bp, sc);
  if ([sling.left, sling.right].every((id) => bp.pieces.some((p) => p.id === id && p.tree)))
    return suspensionPreview([load], bp, sc);
  const angle = (load.yaw * Math.PI) / 180;
  const post: Piece = {
    id: nextId('post', bp.pieces),
    kind: 'post',
    x: round(load.x - 1.45 * Math.sin(angle)),
    z: round(load.z - 1.45 * Math.cos(angle)),
    y: 0,
    yaw: load.yaw,
  };
  const floor = restY(post, [], sc.terrain) - POST_HEIGHTS[0] / 2;
  post.postHeight = POST_HEIGHTS.find((h) => floor + h >= load.y + 1.57) ?? POST_HEIGHTS[2];
  post.y = floor + post.postHeight / 2;
  return suspensionPreview([post, { ...load, sling: { ...sling, rear: post.id } }], bp, sc);
}

/** Match the ordinary timber wall's brace angle, along the direction of swing.
 * Try the other face as a pair if the drawn-back side is obstructed. */
export function snapBraces(left: Piece, right: Piece, bp: Blueprint, sc: Scenario): Ghost[] {
  if (lockedCastle(sc) || !sc.allowed.includes('brace')) return [];
  const yaw = slope(left, right);
  const supports = [left, right].filter((p) => !p.tree && !p.fixed);
  // A stack is braced at its foot, not at the upper suspension attachment.
  const feet = supports.map(
    (p) =>
      bp.pieces
        .filter((q) => q.kind === 'post' && !q.tree && Math.hypot(q.x - p.x, q.z - p.z) < 0.05 && q.y < p.y)
        .sort((a, b) => a.y - b.y)[0] ?? p,
  );
  const trySide = (a: number) => {
    const all = [...bp.pieces],
      braces: Piece[] = [];
    let error: string | null = null;
    for (const post of feet) {
      const p: Piece = {
        kind: 'brace',
        id: nextId('brace', all),
        roll: 45,
        yaw: (270 + (a * 180) / Math.PI) % 360,
        x: round(post.x - 1.23 * Math.sin(a)),
        z: round(post.z - 1.23 * Math.cos(a)),
        y: 0,
      };
      p.y = round(restY(p, [], sc.terrain));
      if (all.some((q) => q.kind === 'brace' && Math.hypot(q.x - p.x, q.z - p.z) < 0.08 && touch(obb(q), obb(post)))) continue;
      error ??= placementError(p, all, sc, bp.rubble);
      if (!touch(obb(p), obb(post))) error ??= 'The brace must touch the post and ground.';
      braces.push(p);
      all.push(p);
    }
    return braces.map((piece) => ({ piece, error }));
  };
  const back = trySide(yaw);
  if (!back[0]?.error) return back;
  const front = trySide(yaw + Math.PI);
  return front[0]?.error ? back : front;
}

/** Rope length is encoded in the actual starting pose, as in older saves.
 * Vary the radius without changing pull, support positions or trigger location. */
export function swingSettings(p: Piece, a: Piece, b: Piece, sc: Scenario) {
  const kind = p.kind as Load;
  const gap = swingGap(kind, a, b, sc.terrain);
  const back = Math.hypot(p.x - (a.x + b.x) / 2, p.z - (a.z + b.z) / 2);
  const drop = Math.hypot(back, gap.top - p.y);
  const angle = (Math.atan2(back, gap.top - p.y) * 180) / Math.PI;
  const lengths = linesFor(p, [a, b]).map((l) => l.length.toFixed(2));
  // Avoid pushing the resting load up through the lower anchor or dragging
  // its underside along the ground at the bottom of the free arc.
  const lower = Math.min(a.y + sizeOf(a)[1] / 2, b.y + sizeOf(b)[1] / 2);
  const min = Math.ceil(Math.max(0.55, (0.3 + gap.top - lower) / Math.max(0.1, Math.cos((angle * Math.PI) / 180))) * 100) / 100;
  const max =
    Math.floor(100 * Math.min(gap.space - gap.radius - 0.1, 5 / Math.max(0.1, Math.sin((angle * Math.PI) / 180)))) / 100;
  return {
    min,
    max,
    drop,
    length: [...new Set(lengths)].join(' / '),
    clearance: gap.space - drop - gap.radius,
    at: (v: number) => hungPiece(p.id, kind, a, b, angle, gap.space - v, sc.terrain),
  };
}

export function adjustSwing(p: Piece, bp: Blueprint, sc: Scenario): Blueprint | string {
  const old = bp.pieces.find((q) => q.id === p.id);
  if (!old?.sling || !p.sling) return 'Choose a suspended load.';
  const pieces = bp.pieces.map((q) => (q === old ? { ...old, x: p.x, y: p.y, z: p.z, yaw: p.yaw } : q));
  const issue =
    placementError(
      p,
      bp.pieces.filter((q) => q !== old),
      sc,
      bp.rubble,
    ) ?? suspensionError(pieces);
  if (issue) return issue;
  const fastenings = bp.fastenings.map((f) =>
    f.a === p.id && f.rig ? { ...f, rig: wireShift(f.rig,old.x-p.x,old.z-p.z) } : f,
  );
  if (fastenings.some((f) => f.a === p.id && f.rig && !f.rig.wire && Math.max(Math.abs(f.rig.dx), Math.abs(f.rig.dz)) > 6))
    return 'Move the release closer before lengthening the ropes.';
  return seat({ ...bp, pieces, fastenings }, sc);
}

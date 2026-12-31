// A drawing of a swivel trap, seen from the front corner. It is made from the same plan as the lesson, so the two always agree.
import { knotAt, sizeOf, type Piece, type V3 } from '../../sim/model.ts';
import { joints } from '../designer.ts';
import { knots, knotWorld } from '../ropeEditor.ts';
import { SWIVELS, swivelPlan, swivelStart, type SwivelTrap } from '../swivels.ts';

const C = Math.cos(.62), S = Math.sin(.62), DOWN = .42; // how far the view is turned and tipped
const flat = ([x, y, z]: V3) => [x * C - z * S, -y * .92 + (z * C + x * S) * DOWN] as const;
const depth = ([x, y, z]: V3) => z * C + x * S + y * .4;
const at = (p: V3) => flat(p).map((n) => +(n * 40).toFixed(1)).join(',');
// corners of each side, as signs of half the size
const SIDES: V3[][] = [0, 1, 2].flatMap((axis) => [-1, 1].map((s) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((c) => { const v = [...c]; v.splice(axis, 0, s); return v as unknown as V3; })));

/** The three sides of a part that face the viewer. */
function shape(p: Piece) {
  const half = sizeOf(p).map((n) => n / 2), mid: V3 = [p.x, p.y, p.z];
  return SIDES.map((side) => side.map((c) => knotAt(p, c.map((n, i) => n * half[i]) as V3)))
    .map((q) => { const m = q[0].map((_, i) => (q[0][i] + q[2][i]) / 2 - mid[i]) as V3, n = Math.hypot(...m) || 1; return { q, front: depth(m), light: m[1] / n > .9 ? 0 : (m[0] * C - m[2] * S) / n > 0 ? 1 : 2 }; })
    .filter((f) => f.front > .001).sort((a, b) => a.front - b.front);
}
export function SwivelArt({ id, small }: { id: SwivelTrap; small?: boolean }) {
  const { pieces, fastenings } = swivelPlan(id), t = SWIVELS[id], hold = fastenings.at(-1)!;
  const ropes = fastenings.filter((f) => f.cable).map((f) => ({ mine: f === hold, path: knots(f).map((k) => at(knotWorld(pieces, k))).join(' ') }));
  const spots = joints(swivelStart(id)), pins = t.swivels.map((s) => spots.find((j) => (j.a === s.a && j.b === s.b) || (j.a === s.b && j.b === s.a))!.p);
  const all = [...pieces.flatMap((p) => shape(p).flatMap((f) => f.q)), ...t.wire, ...t.sweep].map((p) => flat(p as V3)), pad = small ? .25 : .45;
  const [x0, x1, y0, y1] = [Math.min(...all.map((p) => p[0])) - pad, Math.max(...all.map((p) => p[0])) + pad, Math.min(...all.map((p) => p[1])) - pad, Math.max(...all.map((p) => p[1])) + pad];
  return (
    <svg className="tackle-art swivel-art" viewBox={[x0, y0, x1 - x0, y1 - y0].map((n) => +(n * 40).toFixed(1)).join(' ')} data-small={small || undefined} role={small ? undefined : 'img'} aria-hidden={small || undefined} aria-label={small ? undefined : `${t.name}. ${t.what}`}>
      <defs><marker id={'sweep-' + id + (small ? '-s' : '')} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10z" /></marker></defs>
      {[...pieces].sort((a, b) => depth([a.x, a.y, a.z]) - depth([b.x, b.y, b.z])).map((p) => (
        <g key={p.id} data-mat={p.kind === 'stone' ? 'stone' : 'wood'}>{shape(p).map((f, i) => <polygon key={i} data-shade={f.light} points={f.q.map(at).join(' ')} />)}</g>
      ))}
      {ropes.map((r, i) => <polyline key={i} data-second={r.mine || undefined} points={r.path} />)}
      <polyline className="trip" points={t.wire.map((p) => at(p as V3)).join(' ')} />
      <polyline className="sweep" markerEnd={`url(#sweep-${id}${small ? '-s' : ''})`} points={t.sweep.map((p) => at(p as V3)).join(' ')} />
      {pins.map((p, i) => { const [x, y] = flat(p); return <circle key={i} className="wheel" cx={x * 40} cy={y * 40} r={small ? 10 : 7} />; })}
    </svg>
  );
}

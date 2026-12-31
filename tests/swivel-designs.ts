// Three traps that need a swivel, built with the parts and tools of the trap designer.
import { bench, blank, eyes, half, join, joints, linkWire, setPart, stock, type JointChoice, type Stock } from '../src/game/designer.ts';
import { addPulley, connect, setLine } from '../src/game/ropeEditor.ts';
import type { Blueprint, Piece, V3 } from '../src/sim/model.ts';

const ok = (b: Blueprint | string) => { if (typeof b === 'string') throw Error(b); return b; };
const E = .002;
function maker() {
  let bp = blank();
  const eye = (p: Piece, q: V3) => { const far = (k: { point: V3 }) => Math.hypot(k.point[0] - q[0], k.point[1] - q[1], k.point[2] - q[2]); return eyes(p).reduce((m, k) => (far(k) < far(m) ? k : m)); };
  const put = (kind: Stock, at: V3, extra: Partial<Piece> = {}, foot = false) => {
    const p: Piece = { ...stock(bp, kind), ...extra, x: at[0], y: at[1], z: at[2] };
    if (foot) p.y = half(p)[1];
    bp = ok(setPart(bp, p, foot)); return p;
  };
  return {
    get bp() { return bp; }, put,
    post: (x: number, z: number, tall: number) => put('post', [x, 0, z], { postHeight: undefined, cut: [.4, tall, .4] }, true),
    tie(a: Piece, b: Piece, how: JointChoice, axes?: V3) {
      const j = joints(bp).find(q => (q.a === a.id && q.b === b.id) || (q.b === a.id && q.a === b.id));
      if (!j) throw Error(`${a.id} does not touch ${b.id}`);
      bp = ok(join(bp, j, how));
      if (axes) bp = { ...bp, fastenings: bp.fastenings.map(f => (f.pivot && f.a === j.a && f.b === j.b ? { ...f, stops: { axes } } : f)) };
    },
    rope(a: Piece, pa: V3, b: Piece, pb: V3, over: [Piece, V3][] = []) {
      let f = connect(bp, eye(a, pa), eye(b, pb));
      for (const [w, q] of over) f = addPulley(f, eye(w, q));
      bp = ok(setLine(bp, bench, f)); return f.id;
    },
    trip(id: string, from: V3, to: V3, payout: number) {
      bp = ok(linkWire(bp, bp.fastenings.filter(f => f.id === id), from, to));
      bp = { ...bp, fastenings: bp.fastenings.map(f => (f.id === id ? { ...f, rig: { ...f.rig!, payout } } : f)) };
    },
  };
}
type Trap = { bp: Blueprint; /** the part that moves */ part: string; /** x and z where the raider sets off */ start: [number, number] };

/** Two logs end to end under a cross beam, held back to one corner. */
function flail(): Trap {
  const m = maker(), h = 3.4, L = m.post(-1.7, 0, h), R = m.post(1.7, 0, h), top = m.put('beam', [0, h + .2 + E, 0], { cut: [3.8, .4, .4] });
  m.tie(top, L, 'iron'); m.tie(top, R, 'iron');
  const out = (r: number): V3 => [-r * Math.SQRT1_2, h - .15, -r * Math.SQRT1_2], log = { yaw: -45, cut: [1.5, .3, .3] as V3 };
  const inner = m.put('beam', out(.65), log), outer = m.put('beam', out(2.16), log);
  m.tie(inner, top, 'pin'); m.tie(outer, inner, 'pin');
  const back = m.post(-2.75, -2.75, h + 1.3);
  m.trip(m.rope(outer, [-.7, 0, 0], back, [0, 2.5, 0]), [-1.3, 0, 1.6], [1.3, 0, 1.6], 3.2);
  return { bp: m.bp, part: outer.id, start: [.4, 5] };
}
/** A deck with two stones, balanced on one post. One of its two ropes runs to the trip line. */
function tray(): Trap {
  const m = maker(), P = m.post(0, 0, 2.8), deck = m.put('plank', [0, 2.87 + E, 0], { yaw: 90 });
  m.tie(deck, P, 'pin');
  const A = m.post(0, -1.9, 4.2), B = m.post(0, 1.9, 4.2);
  m.put('stone', [0, 3.19 + 2 * E, .65]); m.put('stone', [0, 3.19 + 2 * E, -.05]);
  m.rope(deck, [1.15, 0, 0], A, [0, 2, 0]);
  m.trip(m.rope(deck, [-1.15, 0, 0], B, [0, 2, 0]), [-1.2, 0, 2.5], [1.2, 0, 2.5], 1.6);
  return { bp: m.bp, part: deck.id, start: [.45, 5] };
}
/** A long arm on a low post. A hanging stone pulls it round, and a catch rope holds it until the trip line. */
function sweeper(): Trap {
  const m = maker(), P = m.post(-1.7, 0, .95), arm = m.put('beam', [-1.7, 1.1 + E, 0], { yaw: 90, cut: [4.4, .3, .3] });
  m.tie(arm, P, 'pin', [0, 180, 0]);
  const D = m.post(-4.4, 2.1, 4.2), C = m.post(-4.4, -2.1, 2), stone = m.put('stone', [-5.2, 3.2, 2.1], { cut: [.7, .4, .4] });
  m.rope(arm, [-2.1, 0, 0], stone, [0, 0, 0], [[D, [0, -1, 0]], [D, [0, 2, 0]]]);
  m.trip(m.rope(arm, [2.1, 0, 0], C, [0, .1, 0]), [-1.1, 0, 1], [1.3, 0, 1], 3.2);
  return { bp: m.bp, part: arm.id, start: [1.8, 5] };
}
export const swivelTraps = { flail, tray, sweeper };

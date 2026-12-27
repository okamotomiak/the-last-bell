// A taut turn around both legs is a pair of arcs and two straight spans.
// Follow the painted shins. The winding comes from the recorded flight,
// so pausing, seeking backwards and late model loads all work alike.
import * as T from 'three';
import { wrap } from '../../sim/math.ts';
import { frameAt, indexOf, pose, POSE, type Recording, type Tether } from '../recording.ts';
import type { Bites } from './barbs.ts';
import type { Drawn } from './bigFoes.ts';

const dwarf = new Float32Array(POSE), stone = new Float32Array(POSE);
const R = .41, TAU = Math.PI * 2;
export interface Coil {
  hits: Bites;
  turns: [T.Vector3[], T.Vector3[]];
}

export function winding(r: Recording, line: Tether, tick: number) {
  const idx = indexOf(r), a = idx.slot.get(line.shot.id), b = idx.slot.get(line.shot.other!);
  if (a == null || b == null) return;
  const start = Math.min(line.tight, tick);
  let first = 0, prev = 0, arc = 0;
  for (let t = start; ; t = Math.min(t + 12, tick)) {
    const frame = frameAt(r, t);
    if (!pose(r, a, t, frame, dwarf) || !pose(r, b, t, frame, stone)) return;
    const angle = Math.atan2(dwarf[0] - stone[0], dwarf[2] - stone[2]);
    if (t === start) first = angle;
    else arc += wrap(angle - prev);
    prev = angle;
    if (t === tick) return { first, arc };
  }
}

export function tripLine(r: Recording, line: Tether, tick: number, drawn?: Drawn): Coil | undefined {
  const w = winding(r, line, tick);
  if (!w) return;
  const { shot } = line, legs = drawn?.get(shot.other!), turn = new T.Quaternion().fromArray(stone, 3);
  const ankle = (left: boolean) => {
    const i = left ? 5 : 2;
    if (legs?.[i]) return legs[i].clone().lerp(legs[i - 1], .41);
    return new T.Vector3(left ? .93 : -.93, -1.61, -.21).applyQuaternion(turn).add(new T.Vector3().fromArray(stone));
  };
  const L = ankle(true), B = ankle(false), turns: Coil['turns'] = [[], []];
  const normal = (a: number) => new T.Vector3(Math.sin(a), 0, Math.cos(a));
  const loop = shot.snare === 'loop', sign = Math.sign(w.arc) || 1;
  const axis = L.clone().sub(B);
  const leg = (n: T.Vector3) => (loop ? n.dot(axis) > 0 : shot.snare === 'legL') ? L : B;
  // Find the outside tangent from the moving dwarf. Until he gets past
  // that point the wire still runs directly to the first hook.
  let sweep = 0;
  if (loop && w.arc) {
    let lo = 0, hi = Math.PI / 2;
    for (let i = 0; i < 12; i++) {
      const a = (lo + hi) / 2, n = normal(w.first + w.arc - sign * a), p = leg(n);
      if ((dwarf[0] - p.x) * n.x + (dwarf[2] - p.z) * n.z > R) lo = a;
      else hi = a;
    }
    sweep = Math.max(0, Math.abs(w.arc) - hi);
  }
  const bite = (i: 0 | 1) => {
    const side = i ? -1 : 1, start = w.first + (loop ? 0 : side * .28);
    const anchor = normal(start), count = Math.ceil(sweep * 40 / TAU);
    for (let j = 0; j <= count; j++) {
      const a = Math.min(sweep, j * TAU / 40), n = normal(start + sign * a);
      const p = leg(n).clone().addScaledVector(n, R);
      p.y += side * .069 + .21 * a / TAU;
      turns[i].push(p);
    }
    return { at: turns[i][0], normal: anchor };
  };
  return { hits: [bite(0), bite(1)], turns };
}

// The Dornak for filming, one main action at a time: /?gallery&scene=dornak&only=approach|attack|unloading|leaving|death|toss|tail|stomp|bellow|charge|graze.
// Made up from the same numbers as the rules, without running them.
import type { V3 } from '../../sim/model.ts';
import { DECK, DEED, DORNAK_POSE, descent, DOWN, FALLS, KNEELS, BUCKLES, LANDS, NEXT, POSTS, type Deed } from '../../sim/dornak.ts';
import { ANIM, HZ } from '../../sim/tune.ts';
import type { Show } from './show.ts';

const ease = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
type Step = [at: number, what: Deed | 'walk' | 'stroll' | 'charge' | 'stand' | 'down', turnTo?: number];
export function dornakScene(g: Show, only: string) {
  const T = (k: Deed) => DEED[k] / HZ, climb = DOWN / HZ, next = NEXT / HZ;
  const plan: Step[] = ({
    approach: [[-2, 'walk']],
    attack: [[-2, 'walk'], [1.6, 'stand'], [2, 'ram'], [2 + T('ram') + .3, 'ram'], [2.3 + 2 * T('ram') + .3, 'walk']],
    unloading: [[-2, 'walk'], [1, 'kneel'], [1 + T('kneel') + 3 * next + climb, 'rise'], [1 + T('kneel') + 3 * next + climb + T('rise'), 'settle']],
    leaving: [[-2, 'stand'], [.2, 'settle'], [.2 + T('settle'), 'stroll', -90]],
    death: [[-2, 'walk'], [1.5, 'down']],
    toss: [[-2, 'stand'], [1, 'toss'], [4, 'toss']], tail: [[-2, 'stand'], [1, 'tail'], [4, 'tail']], stomp: [[-2, 'stand'], [1, 'stomp'], [4.5, 'stomp']], bellow: [[-2, 'stand'], [1, 'bellow'], [4.5, 'bellow']], charge: [[-2, 'charge']], graze: [[-2, 'stand']],
  } as Record<string, Step[]>)[only] ?? [[-2, 'stand']];
  // one step at a time, the way the rules would leave it
  const path: { x: number; z: number; yaw: number; code: number; sunk: number; what: Step[1] }[] = [], start = ({ approach: -7, attack: -1.2, unloading: -3, death: -2, charge: -9 } as Record<string, number>)[only] ?? 0;
  let x = start, z = 2, yaw = Math.PI / 2, v = 0, goal = yaw;
  for (let t = -1.6; t <= 13; t += 1 / HZ) {
    const s = plan.findLast(p => t >= p[0])!, [at, what, to] = s, age = t - at; if (to !== undefined) goal = to * Math.PI / 180;
    const want = what === 'walk' ? 1 : what === 'stroll' ? .95 : what === 'charge' ? 2.9 : 0; v += (want - v) * (1 - Math.exp(-6 / HZ)); if (what !== 'walk' && what !== 'stroll' && what !== 'charge') v *= .9;
    yaw += Math.max(-.011, Math.min(.011, Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw)))); x += Math.sin(yaw) * v / HZ; z += Math.cos(yaw) * v / HZ;
    let code = 0, sunk = 0; if (what in DEED && age < T(what as Deed) + (what === 'kneel' ? 99 : 0)) { const u = Math.min(.99, age / T(what as Deed)); code = DORNAK_POSE[what as Deed] + u; sunk = what === 'kneel' ? KNEELS * ease(u) : what === 'rise' ? KNEELS * (1 - ease(u)) : 0; }
    else if (what === 'stroll' || what === 'charge') code = DORNAK_POSE[what]; else if (what === 'down') { code = ANIM.down + .75; sunk = .9 * ease(age * HZ / BUCKLES); }
    path.push({ x, z, yaw, code, sunk, what });
  }
  const now = (t: number) => path[Math.max(0, Math.min(path.length - 1, Math.round((t + 1.6) * HZ)))], fell = plan.find(p => p[1] === 'down')?.[0] ?? Infinity;
  const id = g.body('unit', 'dornak', 'raid', [.72, .33, .72], [0, 1.05, 0], 0, (t, a) => { const s = now(t); a[0] = s.x; a[2] = s.z; a[4] = Math.sin(s.yaw / 2); a[6] = Math.cos(s.yaw / 2); a[8] = s.code; if (t >= fell) a[9] = 0; });
  if (fell < 99) { const s = now(fell); g.wound(fell, id, 'body', 'blow', { last: true }); g.at(fell, 'down', id, [s.x, 1, s.z]); g.at(fell + FALLS / HZ, 'slam', id, [s.x, 0, s.z - 1], .8); }
  const kneels = plan.find(p => p[1] === 'kneel')?.[0] ?? Infinity;
  if (only !== 'leaving' && only !== 'charge') POSTS.forEach(([px, pz], i) => {
    const off = kneels + T('kneel') + i * next, side = px >= 0 || i === 1 && fell < 99 ? 1 : -1, thrown = fell + (26 + i * 12) / HZ; // the last moments of the rules' own order: by now the platform hangs well over
    g.man('bowman', 'raid', 0, 0, 0, (t, a) => {
      const s = now(Math.min(t, thrown)), sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), put = (q: V3, y: number) => { a[0] = s.x + q[0] * cos + q[2] * sin; a[1] = q[1] + .89; a[2] = s.z - q[0] * sin + q[2] * cos; a[4] = Math.sin(y / 2); a[6] = Math.cos(y / 2); };
      const u = (t - off) / climb, late = Math.max(0, t - thrown), deed = s.code % 1, what = s.what;
      put([px, DECK - s.sunk, pz], s.yaw + .5 * (i - 1) * (what === 'walk' || what === 'stand' ? 1 : .2));
      a[8] = (what === 'ram' && deed > .3 && deed < .85) || (what === 'toss' && deed > .3 && deed < .8) || (what === 'bellow' && deed < .6 && deed > 0) || t >= fell ? ANIM.cower + .5 : what === 'walk' || what === 'stand' ? ANIM.shoot + ((t / 3.2 + i * .31) % 1 + 1) % 1 * .999 : 0;
      if (u > 0) {
        const far = Math.max(0, t - off - climb);
        const [out, up, round] = descent(Math.min(1, u), px, side, DECK - s.sunk), turn = Math.min(1, far * 1.2);
        put([out + side * far * 1.1 * turn, up, pz + far * .5 * turn], s.yaw - side * Math.PI / 2 * round + side * 2.7 * ease(turn)); a[8] = u < 1 ? ANIM.climb + u * .999 : 0;
      } else if (late) { // each his own way, and none of them up into the air: one headlong over the low rail, one after him downhill over the low front corner and flat on his chest, one off his feet and out sideways into the gap the platform leaves
        const [out, along, up, turn, rest] = [[2.7, 1.5, .4, .5, 60], [2.8, 3.3, .2, .2, 60], [3.9, .3, .4, -1.5, 60]][i];
        const h = DECK - s.sunk, T1 = (up + Math.sqrt(up * up + 19.6 * (h + .63))) / 9.8, w = Math.min(late, T1), on = 1 - Math.exp(-4 * Math.max(0, late - T1)), far = w + [.5, .3, .42][i] * on, y = s.yaw + turn * ease(w / T1);
        put([px + side * out * far, Math.max(late < T1 + rest + .6 ? -.63 : 0, h + up * w - 4.9 * w * w), pz + along * far], y); a[8] = late < .24 ? ANIM.cower + .5 : 0; // he still has hold of the rail as he goes over it
        // his feet stay behind at the rail, so he goes over it head first, toward where he flies. Then he lies stunned
        const lie = 1.5 * Math.min(1, w / T1) ** .8 * (1 - ease((late - T1 - rest) / .7)), across = [-1.1, .35, 1.2][i] * ease(w / T1), way = Math.atan2(side * out * cos + along * sin, along * cos - side * out * sin) + across, dx = Math.sin(way), dz = Math.cos(way), h2 = Math.sin(lie / 2), c2 = Math.cos(lie / 2), sy = a[4], cy = a[6];
        a[3] = h2 * (dz * cy + dx * sy); a[4] = c2 * sy; a[5] = h2 * (dz * sy - dx * cy); a[6] = c2 * cy;
        // two of them come down across the way they fly and roll over once before they lie, the third ploughs on along his chest
        const over = [-1, 0, 1][i] * Math.PI * on, sr = Math.sin(over), cr = Math.cos(over), [qx, qy, qz, qw] = [a[3], a[4], a[5], a[6]]; a[3] = qx * cr - qz * sr; a[4] = qy * cr + qw * sr; a[5] = qz * cr + qx * sr; a[6] = qw * cr - qy * sr; if (lie > .01) a[1] = Math.max(a[1], .26 + .63 * Math.cos(lie)); }
    });
  });
  if (only === 'attack') { // a wall three courses high. The first blow cracks it, the second goes through
    const hits = [2, 2.3 + T('ram')].map(t => t + LANDS * T('ram')), face = now(hits[0]).x + 2.45 + .5;
    for (let j = 0; j < 4; j++) for (let i = -4; i <= 1; i++) { // open towards the camera
      const near = Math.max(0, 1 - Math.hypot(i * .9, j * .5 - .9) / 2.2), w = (i * 7 + j * 13) % 5 / 5;
      g.put('stone', face, 2 + i * .91, 90, { y: .25 + j * .502 }, (t, a) => {
        a[0] += .05 * near * +(t > hits[0]); const s = t - hits[1] - .02; if (s <= 0 || near < .2) { if (t > hits[0]) a[9] = 1 - near * .5; return; }
        const vy = 1.2 + w, y = a[1], fall = (vy + Math.sqrt(vy * vy + 19.6 * (y - .25))) / 9.8, u = Math.min(s, fall), on = u + .3 * (1 - Math.exp(-4 * Math.max(0, s - fall)));
        a[0] += (1.4 + 3.4 * near) * on; a[1] = Math.max(.25, y + vy * u - 4.9 * u * u); a[2] += (w - .4) * 2 * on; const r = (1 + w) * Math.min(1, u / fall) * 1.57, h = Math.sin(r / 2); a[5] = h; a[6] = Math.cos(r / 2) * a[6]; a[9] = .5;
      });
    }
    hits.forEach((t, i) => { g.at(t, 'slam', id, [face, 1.1, 2], .55); if (i) for (let k = 0; k < 4; k++) g.at(t + .02 * k, 'fracture', 'x', [face, .5 + k * .4, 1.4 + k * .4]); });
  }
  if (only === 'toss') { const f = g.man('footman', 'home', 2.6, 2, -90, (t, a) => { const s = t - 1 - LANDS * T('toss'); if (s > 0) { const w = Math.min(s, .8); a[0] += 3.5 * w; a[2] += 1.2 * w; a[1] = Math.max(.35, .87 + 3.6 * w - 4.9 * w * w); a[8] = ANIM.down; a[9] = .3; } }); g.at(1 + LANDS * T('toss'), 'slam', id, [2.5, 1, 2], .15); void f; }
  if (only === 'bellow') for (const t of [1, 4.5]) g.at(t, 'bellow', id, [0, 1.5, 2]);
  return g;
}

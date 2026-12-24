// A golem losing limbs to one thing at a time, for filming: /?gallery&scene=golem&only=armshot (a ballista), armless, mangonel, trap (a swinging log), crawl or death.
import { HZ, SAMPLE, tickOf } from './types.ts';
import type { V3 } from '../../sim/model.ts';
import { ANIM } from '../../sim/tune.ts';
import type { Limb } from '../../sim/wounds.ts';
import { ACT, CONTACT, CRAWL, GOLEM_POSE, HANGS, HAUL, PLANT, type Act } from '../../sim/golem.ts';
import { LENGTH, cyc, tip, type Show } from './show.ts';
import { FLUNG, grasp } from './golemLimbs.ts';
import { Quaternion, Vector3 } from 'three';

/** Its left shoulder joint, from between its feet. */
const SHOULDER = [1.3, 3.65, -.1] as const, F1 = new Vector3();

export function golemScene(g: Show, only: string) {
  const r = .62, h = 1.73, feet = r + h;
  // what it does and when it starts. It walks or hauls itself on in between.
  const plan: [number, Act | 'down'][] = ({ armshot: [[1, 'stagger'], [3, 'torn'], [6.4, 'strike'], [10, 'torn']], armless: [[1, 'stamp'], [5, 'barge']], mangonel: [[2, 'torn'], [6, 'strike'], [8.5, 'strike']], trap: [[2, 'crash'], [9, 'grab']], crawl: [[-1.4, 'crash'], [8, 'grab'], [10.6, 'stagger']], death: [[.5, 'torn'], [3.4, 'crash'], [9.5, 'down']] } as Record<string, [number, Act | 'down'][]>)[only] ?? [];
  const lose = ({ armshot: [[3, 'armL'], [10, 'armR']], armless: [[-9, 'armL'], [-9, 'armR']], mangonel: [[2, 'armR']], trap: [[2, 'legL']], crawl: [[-1.4, 'legR']], death: [[.5, 'armR'], [3.4, 'legL']] } as Record<string, [number, Limb][]>)[only] ?? [];
  const hop = (t: number, h: number, T: number) => t > 0 && t < T ? 4 * h * t / T * (1 - t / T) : 0;
  const legAt = lose.find(l => l[1].startsWith('leg'))?.[0] ?? Infinity, path = new Map<number, [number, number]>(); let z = 1, haul = 0, was = false;
  for (let k = 0; k <= (LENGTH * HZ) / SAMPLE; k++) { // one step of the recording at a time, the way the simulator would leave it
    const t = (k * SAMPLE - 90) / HZ, a = plan.findLast(p => t >= p[0] && (p[1] === 'down' || t < p[0] + ACT[p[1]] / HZ)); let code = 0;
    if (a) { code = a[1] === 'down' ? 0 : GOLEM_POSE[a[1]] + (t - a[0]) * HZ / ACT[a[1]] * .99; was = false; }
    else if (t < legAt) z += 1.15 * SAMPLE / HZ;
    else { if (!was) haul = 0; was = true; const c = haul / HAUL, p = c % 1; code = CRAWL + c / 2 % 1 * .999; if (p > PLANT) z += .5 * SAMPLE / HZ * 2 / (1 - PLANT) * Math.sin((p - PLANT) / (1 - PLANT) * Math.PI) ** 2; haul += SAMPLE; }
    path.set(k, [z, code]);
  }
  const at = (t: number) => path.get(Math.max(0, Math.min(path.size - 1, Math.round(tickOf(t) / SAMPLE))))!, end = plan.find(p => p[1] === 'down')?.[0];
  const id = g.body('unit', 'golem', 'raid', [r, h, r], [0, feet, 0], 0, (t, a) => { const [z, code] = at(t); a[2] = z; a[8] = code; a[9] = t < 1 ? 1 : .55; if (end !== undefined && t >= end) a[9] = 0; });
  // one engine out on either side of it, so that each bolt comes straight at the shoulder it breaks and never across the chest
  const BOW = 7.5, bows = only === 'armshot' ? [1, -1].map(s => g.engine('ballista', 'home', s * BOW, 13, 180 + s * 32, cyc(4, .4))) : [];
  for (const [t, part] of lose) {
    const arm = part.startsWith('arm'), s = part.endsWith('L') ? 1 : -1, [out, up, fore, tilt] = HANGS[arm ? 'arm' : 'leg'], R = arm ? .4 : .42, from: V3 = [s * out, up, at(t)[0] + fore], vel: V3 = arm ? [s * 2.4, 2.6, -3.4] : only === 'trap' ? [3, 2.6, -5] : [s * 2.2, 3.2, -4.4]; // a log from ahead knocks it out behind
    g.wound(t, id, part, only === 'armshot' ? 'bolt' : 'blow', { off: true, yaw: Math.PI + (bows.length ? s * .6 : 0), by: bows[s > 0 ? 0 : 1] ?? '' });
    g.extra.push({ b: { slot: 0, id: `limb-${part}-${id}`, parent: id, kind: 'boulder', dims: [R, 0, 0], born: tickOf(t), died: Infinity, frame: false, cut: [false, false], side: 'raid' }, a: [...from, 0, 0, Math.sin(s * tilt / 2), Math.cos(s * tilt / 2), 0, 0, 1], f: (now, a) => {
      const T = Math.max(0, now - t), T1 = (vel[1] + Math.sqrt(vel[1] ** 2 + 19.6 * (up - R))) / 9.8, u = Math.min(T, T1), slide = 1 - Math.exp(-Math.max(0, T - T1) * 3), far = u + slide * .22;
      a[0] = from[0] + vel[0] * far; a[1] = Math.max(R, from[1] + vel[1] * u - 4.9 * u * u) + hop(T - T1, .17, .37) + hop(T - T1 - .37, .04, .18); /* half a tonne of stone hardly bounces, but it does */ a[2] = from[2] + vel[2] * far; tip(a, [-1, 0, 0], (arm ? 1 : -1) * Math.PI / 2 * Math.min(1, u / T1) ** .9);
    } });
    g.at(t, 'part', id, arm ? [s * 1.4, 3.4, from[2]] : [from[0], from[1], from[2]], 1500, 'x'); if (!arm) g.at(t + ACT.crash * .4 / HZ, 'slam', id, [0, 0, at(t)[0] + 1.4], .7);
  }
  if (only === 'armshot') {
    for (const [t, part] of [[1, 'armL'], [3, 'armL'], [10, 'armR']] as const) { // its point is in the shoulder joint on the tick of the break
      const s = part === 'armL' ? 1 : -1, from = new Vector3(s * BOW, 1.2, 13), to = new Vector3(...SHOULDER).multiply(F1.set(s, 1, 1)); to.z += at(t)[0]; const way = to.clone().sub(from), T = way.length() / 30, turn = new Quaternion().setFromUnitVectors(F1.set(0, 1, 0), way.normalize()); to.addScaledVector(way, -.65);
      if (t === 1) g.wound(t, id, part, 'bolt'); g.body('bolt', undefined, 'home', [.05, 1.3, .05], [0, 0, 0], 0, (now, a) => { F1.lerpVectors(from, to, Math.min(1, (now - t + T) / T)).toArray(a); turn.toArray(a, 3); }, { born: tickOf(t - T), died: tickOf(t), parent: bows[s > 0 ? 0 : 1] });
    }
  }
  if (only === 'mangonel' || only === 'death') for (const [t, part] of lose) { const arm = part.startsWith('arm'), x = (arm ? 1.75 : 1.05) * (part.endsWith('L') ? 1 : -1), y = arm ? 2.8 : 1.2, z1 = at(t)[0] + (arm ? .15 : .5), T = 1.6, z0 = 14; g.body('boulder', undefined, 'home', [.2, 0, 0], [0, 0, 0], 0, (now, a) => { const u = Math.min(T, now - t + T), late = Math.max(0, now - t); a[0] = x * .4 + (x * .6) * (u / T); a[1] = Math.max(.2, 1.4 + (y - 1.4 + 4.9 * T * T) * (u / T) - 4.9 * u * u - 4.9 * late * late); a[2] = z0 + (z1 - z0) * (u / T) + Math.min(late, .7) * 2.2; }, { born: tickOf(t - T) }); }
  if (only === 'mangonel' || only === 'death') g.engine('mangonel', 'home', 0, 14, 180, cyc(5, .3));
  if (only === 'trap') { // a hanging log, let go from ahead and to its left. Two ropes from two arms keep it level, it hits the knee just past its lowest point, drives on through it for a hand's breadth or two, and swings back until it hangs still
    const u = [.77, .64], v = [.64, -.77], top = 5.15, L = 4.5, hit = .5, C = [1.16, at(2)[0] - .14], P = C.map((c, i) => c + (2.4 + L * Math.sin(hit)) * u[i]), w = Math.sqrt(9.81 / L), THROUGH = .1, DRIVE = .08, PARTS = 6;
    const swung = (t: number) => { const s = t - 2; return s > THROUGH ? Math.exp(-1.15 * (s - THROUGH)) * (1.05 * Math.sin(w * (s - THROUGH)) - (hit + DRIVE) * Math.cos(w * (s - THROUGH))) : s > 0 ? -hit - DRIVE * Math.sin(Math.PI / 2 * s / THROUGH) : Math.cos(Math.max(0, w * s + Math.acos(-hit))); }, lay = (a: number[], q: number[], ang: number) => tip(a, [q[1], 0, -q[0]], ang);
    const slack = (t: number, k: number) => k < 0 ? hop(t - 2.07, .4, .5) + hop(t - 2.57, .12, .28) : hop(t - 2.13, .17, .36) + hop(t - 2.49, .05, .2); // the blow kicks up the end that struck, the other follows late and little, and each rope goes slack until its end drops back into it
    g.body('log', 'post', 'home', [.24, 4.8, .24], [0, 0, 0], 0, (t, a) => { const an = swung(t); a[0] = P[0] + L * Math.sin(an) * u[0]; a[1] = top - L * Math.cos(an) + (slack(t, -1) + slack(t, 1)) / 2; a[2] = P[1] + L * Math.sin(an) * u[1]; lay(a, u, Math.PI / 2 + Math.atan2(slack(t, -1) - slack(t, 1), 3.2)); });
    for (const k of [-1.6, 1.6]) {
      const x = P[0] + k * u[0], z = P[1] + k * u[1];
      g.body('log', 'post', 'home', [.17, 5.45, .17], [x + 1.5 * v[0], 2.725, z + 1.5 * v[1]], 0); g.body('log', 'post', 'home', [.13, 1.8, .13], [x + .8 * v[0], top + .1, z + .8 * v[1]], 0, (_, a) => lay(a, v, Math.PI / 2));
      for (let i = 0; i < PARTS; i++) g.body('log', 'post', 'home', [.035, L / PARTS + .02, .035], [0, 0, 0], 0, (t, a) => { // each rope in short lengths that hang in one bow while it is slack
        const an = swung(t), y = L * Math.cos(an) - slack(t, k), far = L * Math.sin(an), d = Math.hypot(y, far), line = Math.atan2(far, y), bow = 2 * Math.sqrt(Math.max(0, 1 - d / L)), lean = (j: number) => line + bow * Math.cos(Math.PI * (j + .5) / PARTS);
        let m = 0, down = 0; for (let j = 0; j <= i; j++) { const l = L / PARTS * (j < i ? 1 : .5); m += l * Math.sin(lean(j)); down += l * Math.cos(lean(j)); }
        a[0] = x + m * u[0]; a[1] = top - down; a[2] = z + m * u[1]; lay(a, u, -lean(i));
      });
    }
  }
  if (only === 'trap' || only === 'crawl') { // caught in the bend of one arm he is dragged in and lifted off his feet, swept across the front of it and let go
    const t0 = plan.find(p => p[1] === 'grab')![0], T0 = ACT.grab / HZ, hit = t0 + T0 * CONTACT.grab, off = t0 + T0 * FLUNG, z0 = at(t0)[0], e = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, F = new Vector3();
    const held = (t: number) => { grasp((t - t0) / T0, F); return [.42 - F.x, .87 + .8 * Math.max(0, F.y - .95), z0 + F.z]; }, up = 2.4, FLY = (up + Math.sqrt(up * up + 19.6 * (held(off)[1] - .3))) / 9.8;
    const foe = g.man('guard', 'home', 0, z0 + 2.5, 180, (t, a) => {
      const s = t - hit, caught = e(s, -.04, .1), fly = Math.min(FLY, Math.max(0, t - off)), air = fly / FLY;
      if (only === 'trap') a[0] -= 2.3 * Math.min(1, Math.max(0, (5.6 - t) / 1.9)); // clear of the log until it has swung
      if (only === 'trap') { a[2] += .55 * e(t, 2.1, 2.5) * (1 - e(t, 3.8, 4.6)); if (t > 2.1 && t < 3.6) a[8] = ANIM.shield + .5; } // the crash makes him start back behind his shield
      if (s > (only === 'crawl' ? -4 : -2.3) && s < .1) a[8] = ANIM.shield + .5; if (only === 'crawl') a[2] -= .55 * (1 - e(s, -2.25, -1.75)); // the fist comes down at his toes: he gives ground and gets his shield up
      if (s > -1.25 && s < .1) a[8] = ANIM.cower + .5 * (.4 + .6 * e(s, -1.25, -.85) - 1 * e(s, -.04, .1)); a[2] += .28 * e(s, -1.3, -.95) + .3 * e(s, -.7, -.35); const h = held(Math.min(t, off)), late = Math.max(0, t - off - FLY), slide = .25 * (1 - Math.exp(-5 * late)); for (let i = 0; i < 3; i++) a[i] += (h[i] - a[i]) * caught;
      a[0] += 2.1 * (fly + slide); a[2] += 2.1 * (fly + slide); a[1] += up * fly - 4.9 * fly * fly;
      tip(a, [0, 1, 0], -1.2 * e(t, off - .16, off + .2)); tip(a, [1, 0, 0], .3 * e(s, -.9, -.4) * (1 - e(s, 0, .15)) + .36 * caught * (1 - e(t, off - .1, off + .1))); tip(a, [0, 0, 1], .3 * caught * (1 - e(t, off - .14, off)) + (caught && !air ? .1 * Math.sin(s * 19) : 0)); tip(a, [.36, 0, .93], .95 * e(t, off - .24, off + .04) + .55 * air); // he sees it come, goes down behind his shield and backs away, kicks and pushes in its grip, is tipped back by the whip of the arm, goes on over in the air and comes down on his back
      if (s >= .1) { a[8] = ANIM.move; a[7] = 1; a[9] = .45; } // held or in the air nobody is on guard: he kicks and flails with his spear in his fist, and lies where he falls
    });

    const slot = (who: string) => g.make().bodies.findIndex(b => b.id === who); g.blows.push({ tick: tickOf(hit), from: slot(id), to: slot(foe), bash: true, result: 'hit', pos: [0, 1, at(t0)[0] + 2.4] });
  }
  if (end !== undefined) { g.at(end, 'down', id, [0, 1, at(end)[0]]); g.at(end + .7, 'slam', id, [0, 0, at(end)[0] + 1], .45); }
  for (const p of plan) if (p[1] === 'strike') g.at(p[0] + ACT.strike * .57 / HZ, 'slam', id, [0, 1.2, at(p[0])[0] + 2], .4);
  return g;
}

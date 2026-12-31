// The Soul Reaper hangs in the air rather than walks. Its clips are made by art/infernal/soulReaper/.
import * as T from 'three';
import { ANIM, HZ } from '../../../sim/tune.ts';
import { usual, type ClipRig, type Look, type Unit } from '../infernalPlay.ts';

const { smoothstep, clamp } = T.MathUtils, Q = new T.Quaternion(), Z = new T.Vector3(0, 0, 1), P = new T.Vector3();
/** The lantern's arm with all that hangs from it, and the head that looks into it. */
const LAMP = /^(pad|arm|elbow|sleeve|hand)-1$|^proplink|^chapel$|^neck$|^head$/, lamp = (j: string) => LAMP.test(j);
/** Metres it glides while the robe beats once. */
const STRIDE = 3;

/** The tick at which the cut it is in the middle of began. The same from any tick of that cut. */
export function cutBegan(l: Look) {
  const wear = (t: number) => { const a = l.then(t); return a && Math.floor(a[8] + .001) === ANIM.strike ? a[8] - ANIM.strike : -1; };
  let t = l.tick, k = l.phase;
  for (let n = 0; n < 160; n++) { const q = wear(t - 1); if (q < 0 || q > k) return t; t--; k = q; }
  return t;
}
/** Most cuts are level. Two in five come down over the head. */
export const chops = (began: number) => (Math.imul(Math.round(began) + 7, 0x9e3779b1) >>> 0) % 5 < 2;
/** A cut that kills is over for the simulation as it lands. The blade still has its way to go: which clip, where it is, how much of it is left. */
function follow(l: Look) {
  const was = l.code === ANIM.move ? l.previous(75) : undefined; if (!was || was.code !== ANIM.strike && was.code !== ANIM.repair) return undefined;
  // `at` is found to half a tick, and must be the same from every picture
  const from = Math.round(was.at), end = l.before(from - 1), a = l.then(from - 13), b = l.then(from - 5); if (!end || !a || !b || end.code !== was.code || end.phase < .5) return undefined;
  const pace = clamp((b[8] - a[8]) / 8, .01, .03), at = end.phase + (l.tick - from + 1) * pace;
  return at < 1 ? { clip: was.code === ANIM.repair || chops(cutBegan(end)) ? 'Fell' : 'Strike', at, left: 1 - smoothstep(at, .78, 1) } : undefined;
}

/** Two wounds within half a second: the first flinch goes on, and the next comes on top of it, so nothing starts over. */
function flinch(rig: ClipRig, l: Look) {
  const whole = rig.seconds('Hit'); let e = l.last('hurt');
  for (let n = 0; e && n < 4 && l.tick - e.tick < whole * HZ; n++) {
    const before = l.before(e.tick - 1)?.last('hurt'), gap = before ? (e.tick - before.tick) / HZ : whole;
    rig.add('Hit', (l.tick - e.tick) / HZ, .3 + .7 * smoothstep(gap, 0, whole)); e = before;
  }
}

export default {
  move(rig: ClipRig, l: Look) {
    // the act of lying down can show a tick before the fall is told of
    if (l.code === ANIM.down && l.tick < l.body.died && l.state !== 'down' && !l.last('down')) { l.code = ANIM.move; l.phase = 0; }
    const going = !l.dead && l.state !== 'fallen' && l.state !== 'recovering';
    if (!going) return usual(rig, l);
    if (l.code === ANIM.strike || l.code === ANIM.sweep || l.code === ANIM.repair) rig.phase(l.code === ANIM.repair || l.code === ANIM.strike && chops(cutBegan(l)) ? 'Fell' : 'Strike', l.phase);
    else {
      rig.play('Idle', l.time, 1, true);
      // it leans further into it the faster it goes
      rig.play('Walk', l.walked / STRIDE * rig.seconds('Walk'), smoothstep(l.speed, .05, 1.2), true);
      const at = { [ANIM.climb]: 'Climb', [ANIM.crawl]: 'Crawl', [ANIM.push]: 'Push', [ANIM.carry]: 'Carry', [ANIM.capture]: 'Ring', [ANIM.cower]: 'Cower' }[l.code as number];
      if (at) rig.play(at, l.time, 1, true); else if (l.code === ANIM.throw) rig.phase('Throw', l.phase);
      const lean = clamp(-l.turning() * .085, -.2, .2) * smoothstep(l.speed, .3, 1.4); if (lean) rig.joints.base.q.multiply(Q.setFromAxisAngle(Z, lean));
    }
    const on = follow(l), busy = on ? on.left : 0; if (on) rig.phase(on.clip, on.at, busy);
    // A soul comes in over a second. It lifts the lantern to it, unless both its hands are busy.
    const s = l.ago('soul'), whole = rig.seconds('Soul');
    if (s < whole) {
      const w = smoothstep(s, 0, .3) * (1 - smoothstep(s, whole - .45, whole));
      if (l.code === ANIM.move) { const still = 1 - smoothstep(l.speed, .1, .7); rig.play('Soul', s, w * still * (1 - busy)); rig.play('Soul', s, w * (1 - .7 * busy), false, lamp); }
    }
    flinch(rig, l);
  },
  finish(rig: ClipRig, l: Look) {
    const s = l.ago('soul'), gone = l.dead ? (l.tick - (l.last('down')?.tick ?? (Number.isFinite(l.body.died) ? l.body.died : l.since))) / HZ : -1;
    for (let i = 0; i < 6; i++) {
      const lit = i < l.souls, light = rig.joints['light' + i], name = rig.joints['strip' + i];
      let k = lit ? 1 : .001, n = k;
      // the one that has just come catches as it arrives, flares, and then its name is there
      if (lit && i === l.souls - 1 && l.code !== ANIM.down) { k = Math.max(.001, smoothstep(s, .55, .85) * (1 + .7 * (1 - smoothstep(s, .85, 1.6)))); n = Math.max(.001, smoothstep(s, .8, 1.3)); }
      if (lit && gone >= 0) {
        // with its keeper dead they leave the lantern, one after another, and go up
        const t = (gone - 1.3 - i * .22) / 1.5; k = t >= 1 ? .001 : t <= 0 ? 1 : 1 - .999 * smoothstep(t, .35, 1);
        if (t > 0 && t < 1) { P.setFromMatrixPosition(light.world); P.y += 1.7 * t * t; P.x += .13 * Math.sin(t * 7 + i * 2); P.z += .13 * Math.cos(t * 6 + i); rig.place('light' + i, P); }
      }
      light.s.setScalar(k); name.s.setScalar(n);
    }
  },
} satisfies Unit as Unit;

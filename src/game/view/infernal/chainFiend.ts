// The Chain Fiend: hook in his left hand, winch on his right arm, and the chain between them laid link by link.
import { pullPost } from '../hostStrain.ts';
import * as T from 'three';
import { ANIM } from '../../../sim/tune.ts';
import { usual, type ClipRig, type Look, type Unit } from '../infernalPlay.ts';

/** when the hook leaves his hand, as a share of the pull. aim() in infernalEffects.ts carries it from there on */
export const HOOK_AWAY = .14;
/** metres he goes up in one lap of Climb */
const RISE = 1.498;
const LINKS = 26, PITCH = .083, SLACK = 1.62, POINTS = 32, FLOOR = .03;
/** where the chain leaves the winch, on his forearm, and where it meets the hook hand */
const FROM = new T.Vector3(-.452, 1.245, .235), TO = new T.Vector3(.63, .915, .37);
/** What the links lie on: thighs, shins, the front of the kilt, belly, chest. A joint and a point of the resting model for each end, and how thick. */
type Solid = [string, T.Vector3, string, T.Vector3, number];
const SOLID: Solid[] = [
  ['hip-1', new T.Vector3(-.19, .95, 0), 'knee-1', new T.Vector3(-.40, .60, 0), .20], ['knee-1', new T.Vector3(-.41, .56, .02), 'ankle-1', new T.Vector3(-.58, .18, -.03), .16],
  ['hip1', new T.Vector3(.21, .95, .05), 'knee1', new T.Vector3(.39, .65, .18), .20], ['knee1', new T.Vector3(.39, .61, .17), 'ankle1', new T.Vector3(.40, .22, .08), .16],
  ['hemF', new T.Vector3(.02, .88, .10), 'hemF', new T.Vector3(.05, .42, .12), .19],
  ['base', new T.Vector3(-.12, 1.02, .02), 'base', new T.Vector3(.16, 1.02, .04), .27], ['chest', new T.Vector3(-.08, 1.42, .03), 'chest', new T.Vector3(.18, 1.42, .03), .27],
];
const pts = Array.from({ length: POINTS }, () => new T.Vector3()), at = new Float32Array(POINTS), ends = SOLID.map(() => [new T.Vector3(), new T.Vector3()]);
const a = new T.Vector3(), b = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3(), d = new T.Vector3(), front = new T.Vector3(), down = new T.Vector3();
const X = new T.Vector3(1, 0, 0), turn = new T.Quaternion(), quarter = new T.Quaternion().setFromAxisAngle(X, Math.PI / 2);

/** The links rest already turned along a hanging curve (hung() in rig.py): undone here before they are laid. */
const RESTED = Array.from({ length: LINKS }, (_, i) => { const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.atan(2.2857 * ((i % 16 + .5) / 16 - .5))); return (i % 2 ? q.multiply(quarter) : q).invert(); });
/** It hangs in the curve its own weight gives it, lies on his thighs instead of passing through them, and the winch pays out more when his hands go apart. */
function layChain(rig: ClipRig, sway: T.Vector3, upright: boolean) {
  const { joints } = rig;
  a.copy(FROM).applyMatrix4(joints['elbow-1'].matrix); b.copy(TO).applyMatrix4(joints.wrist1.matrix); front.set(0, 0, 1).transformDirection(joints.chest.matrix);
  const span = a.distanceTo(b), long = Math.min(LINKS * PITCH, Math.max(SLACK, span * 1.015)), sag = Math.sqrt(Math.max(0, .375 * span * (long - span)));
  SOLID.forEach(([j, u, k, v], i) => { ends[i][0].copy(u).applyMatrix4(joints[j].matrix); ends[i][1].copy(v).applyMatrix4(joints[k].matrix); });
  for (let i = 0; i < POINTS; i++) { const t = i / (POINTS - 1), k = 4 * t * (1 - t); pts[i].lerpVectors(a, b, t).addScaledVector(down, sag * k).addScaledVector(sway, k * Math.min(1, sag * 4)); }
  for (let round = 0; round < 4; round++) {
    for (let i = 1; i < POINTS - 1; i++) {
      p.copy(pts[i]);
      SOLID.forEach(([, , , , r], s) => {
        const [u, v] = ends[s]; d.subVectors(v, u); const t = T.MathUtils.clamp(q.subVectors(p, u).dot(d) / Math.max(1e-6, d.lengthSq()), 0, 1);
        q.copy(u).addScaledVector(d, t); d.subVectors(p, q); if (d.length() >= r) return;
        // out through the front of him, never the back
        d.addScaledVector(front, Math.max(0, .35 * r - d.dot(front))); p.copy(q).addScaledVector(d.normalize(), r);
      });
      if (upright) p.y = Math.max(FLOOR, p.y);
      pts[i].copy(p);
    }
    for (let i = 1; i < POINTS - 1; i++) pts[i].lerp(p.addVectors(pts[i - 1], pts[i + 1]).multiplyScalar(.5), .35);
  }
  at[0] = 0; for (let i = 1; i < POINTS; i++) at[i] = at[i - 1] + pts[i].distanceTo(pts[i - 1]);
  const total = at[POINTS - 1], n = Math.min(LINKS, Math.max(3, Math.round(total / PITCH))), pitch = total / n;
  for (let l = 0, i = 0; l < LINKS; l++) {
    const j = joints['link' + l]; if (l >= n) { j.s.setScalar(.001); rig.place(j.name, a); continue; }
    const s = (l + .5) * pitch; while (i < POINTS - 2 && at[i + 1] < s) i++;
    p.lerpVectors(pts[i], pts[i + 1], (s - at[i]) / Math.max(1e-6, at[i + 1] - at[i])); d.subVectors(pts[Math.min(POINTS - 1, i + 2)], pts[Math.max(0, i - 1)]).normalize();
    turn.setFromUnitVectors(X, d); if (l % 2) turn.multiply(quarter); j.q.copy(turn).multiply(RESTED[l]); j.s.setScalar(Math.min(1.12, pitch / PITCH)); rig.place(j.name, p);
  }
}

/** The tick the swing seen at `now` began: back to where the act last started over. */
function began(l: Look, now = Math.floor(l.tick), code = l.code) {
  const act = (t: number) => { const s = l.then(t); return s ? s[8] : -1; }, same = (t: number, next: number) => { const v = act(t); return Math.floor(v + .001) === code && v <= next + 1e-4 ? v : -1; };
  let t = now, v = act(now); for (let k = same(t - 4, v); k >= 0 && now - t < 240; k = same(t - 4, v)) { t -= 4; v = k; }
  for (let k = same(t - 1, v); k >= 0 && now - t < 240; k = same(t - 1, v)) { t--; v = k; }
  return t;
}
/** Two blows in five come up from below instead. */
const under = (tick: number) => { const h = Math.sin(tick * 12.9898) * 43758.5453; return h - Math.floor(h) < .4; };
const above = (j: string) => !/^(base|hip|knee|ankle|spur|hem|bell)/.test(j), legs = (j: string) => !above(j);

const unit: Unit = {
  gaits: [{ clip: 'Walk', stride: 2.215, upTo: 2.6 }, { clip: 'Run', stride: 2.73 }],
  // the load is at his chest halfway through Push: that is also how brushwood is carried to a moat
  acts: { [ANIM.push]: { clip: 'Push', only: above }, [ANIM.crank]: { clip: 'Push', by: 'phase' }, [ANIM.cower]: { clip: 'Crouch', by: 'time' }, [ANIM.crawl]: { clip: 'Crawl', by: 'distance', stride: 1.03 } },
  blend: .14,
  move(rig, l) {
    // a blow that kills is over for the simulation as it lands: the one that is carried through has to be the same one
    const was = l.code === ANIM.move && l.rec ? l.previous(60) : undefined;
    const swing = l.rec && (l.code === ANIM.strike ? under(began(l)) : was?.code === ANIM.strike && under(began(l, Math.round(was.at) - 5, ANIM.strike)));
    usual(rig, l, swing ? GAFF : unit);
    if (l.dead || l.state === 'fallen' || l.state === 'recovering') return;
    // standing at a stone he has his legs in it too; behind a ram they go on walking
    if (l.code === ANIM.push) rig.phase('Push', l.phase, 1 - T.MathUtils.smoothstep(l.speed, .15, .6), legs);
    if (l.code === ANIM.climb) rig.play('Climb', l.at.y / RISE * rig.seconds('Climb'), 1, true);
  },
  finish(rig, l) {
    pullPost(rig, l);
    const upright = l.standing || l.turned.y ** 2 + l.turned.w ** 2 > .75, { joints } = rig;
    down.set(0, -1, 0); if (!l.standing) down.applyQuaternion(turn.copy(l.turned).invert());
    layChain(rig, joints.sway.p, upright);
  },
};
const GAFF: Unit = { ...unit, acts: { ...unit.acts, [ANIM.strike]: 'Gaff' } };
export default unit;

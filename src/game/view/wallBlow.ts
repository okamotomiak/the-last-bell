// Wall blows and duels have very different targets. In particular the yell
// that announces a new post can be metres above the notch in that post.
import * as THREE from 'three';
import { CLUBS, HEW, POUND, SMASH } from '../../sim/clubs.ts';
import { clamp } from '../../sim/math.ts';
import { ANIM, SAMPLE, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { cutsIn, roomInCut } from './notch.ts';
import { plantFeet } from './breachMotion.ts';
import { woodAxe, woodStance } from './woodcut.ts';
import { legAt, mix, rowAt, seg, stand } from './footPoses.ts';
import { GL, GR, GX, HP, HW, J, LE, LH, LK, LX, LZ, OX, PL, RE, RH, RK, RX, RZ, TP, TR, TY, WL, WR } from './people.ts';

type Tool = 'fist' | 'log' | 'club' | 'axe';
export const blow = {
  tool: undefined as Tool | undefined, stone: false, /** an axe in timber, see woodcut.ts */ hews: false, alternate: false, height: 0, depth: 0, brace: 0, inset: 0,
  at: new THREE.Vector3(), back: new THREE.Vector3(), side: new THREE.Vector3(),
};
const worldUp = new THREE.Vector3(0, 1, 0), center = new THREE.Vector3(), axis = new THREE.Vector3();
/** What an axe fells besides posts. */
const TIMBER = new Set(['board', 'gate', 'bridge', 'stairs']);
const sample = new Float32Array(POSE), q = new THREE.Quaternion();

/** How many ticks a swing lasts, as the recording has it: a wound or an older battle has another pace. */
function paceOf(r: Recording, actor: BodyMeta, tick: number, p: number, code: number) {
  for (const by of [-4 * SAMPLE, 4 * SAMPLE]) {
    const t = tick + by; if (t < actor.born || t > r.frames[r.frames.length - 1].tick || !pose(r, actor.slot, t, frameAt(r, t), sample)) continue;
    const u = sample[8] - code, gone = (u - p) * Math.sign(by); if (u >= 0 && u < 1 && gone > .01) return Math.abs(by) / gone;
  }
}

/** Resolve the particular chop in this swing. Only a few adjacent samples
 * are needed. In live play the exchange can still be in the future, so aim
 * at the same spot on the intact member until the actual blow arrives. */
export function wallTarget(r: Recording, idx: Index, actor: BodyMeta, tick: number, code: number, person: Float32Array, start: SimEvent) {
  if (!start.other || start.haul) return;
  const giant = actor.type === 'siegeGiant', troll = actor.type === 'troll';
  const tool = giant ? code === CLUBS.pound ? 'fist' : code === CLUBS.breach ? 'log' : null
    : code !== ANIM.strike ? null : troll ? 'club' : actor.type === 'axeman' || actor.type === 'orc' ? 'axe' : null;
  if (!tool) return;
  const slot = idx.liveSlot(start.other, start.tick);
  if (slot === undefined) return;
  const target = r.bodies[slot];
  const wood = target.kind === 'log' || tool === 'axe' && TIMBER.has(target.kind);
  if (!wood && target.kind !== 'stone') return;
  const period = giant ? tool === 'fist' ? POUND : SMASH : troll ? 92 : paceOf(r, actor, tick, person[8] - code, code) ?? (tool === 'axe' && wood ? HEW : 54);
  const contact = tick + (.55 - (person[8] - code)) * period;
  // The pace is read from a coarse recording, so a slow stroke can be some ticks out.
  const loose = tool === 'axe' ? Math.max(4, period * .08) : 4;
  let position;
  for (let i = frameAt(r, contact - loose); i < r.frames.length && r.frames[i].tick <= contact + loose + 2; i++) {
    const e = r.frames[i].exchanges?.find(x => x.from === actor.slot && x.to === slot && x.result === 'chop' && Math.abs(x.tick - contact) < loose);
    if (e) { position = e.pos; break; }
  }
  if (!position && (idx.note(actor.id, tick)?.state !== 'breach' || target.died <= tick)) return;
  // Keep the weapon aimed into the old cut throughout the stroke. Health
  // interpolates between samples, so stay clear of the next damage sample.
  const before = Math.max(target.born, Math.min(tick, contact - 2 * SAMPLE));
  if (!pose(r, slot, before, frameAt(r, before), sample)) return;
  const g = blow, foot = person[1] - actor.dims[0] - actor.dims[1];
  const scale = (actor.dims[0] + actor.dims[1]) / .87;
  g.tool = tool; g.stone = target.kind === 'stone'; g.inset = 0; g.hews = tool === 'axe' && !g.stone && period > 100;
  g.alternate = Math.round((contact - start.tick) / period - .55) % 2 === 1;
  center.fromArray(sample);
  g.at.fromArray(position ?? start.pos);
  if (!position && giant) {
    const bottom = center.y - .5 * target.dims[1];
    g.at.y = clamp(tool === 'fist' && bottom < .2 ? .5 : 1.15, bottom, bottom + target.dims[1]);
  }
  g.back.fromArray(person).sub(g.at); g.back.y = 0; g.back.normalize();
  g.brace = Math.max(0, center.y + target.dims[1] * .5 - g.at.y - .09);
  if (target.kind === 'log') {
    // The exchange for a round member lies on its axis. Stop at the bark.
    axis.copy(worldUp).applyQuaternion(q.fromArray(sample, 3));
    g.brace = Math.max(0, center.y + Math.abs(axis.y) * target.dims[1] * .5 - g.at.y - .09);
    g.back.addScaledVector(axis, -axis.dot(g.back));
    if (g.back.lengthSq() < .01) g.back.fromArray(person).sub(g.at);
    g.back.normalize();
    const worn = 1 - sample[9];
    if (worn > .01 && !target.frame) {
      const along = axis.dot(g.at) - axis.dot(center);
      axis.copy(g.back).applyQuaternion(q.invert());
      const cuts = cutsIn(r, idx, target, before, worn);
      const width = tool === 'axe' ? .04 : tool === 'fist' ? .16 : tool === 'log' ? .24 : .19;
      g.inset = Math.min(.27 * scale, roomInCut(cuts, target.dims[0], along, Math.atan2(axis.z, axis.x), width));
    }
    g.at.addScaledVector(g.back, target.dims[0]);
  }
  g.side.crossVectors(g.back, worldUp).normalize();
  g.height = (g.at.y - foot) / scale;
  g.depth = (Math.hypot(g.at.x - person[0], g.at.z - person[2]) + g.inset) / scale;
}

// A hammer fist driven by the knees, with the other palm posted high.
// The right shoulder goes back first. The head stays clear of the timber.
const FIST = [
  [0,    .80,  .00,  .11,  .00,  .00, .08, -.06, 0,   .04, 0,   -.28, -.48, -.20],
  [.17,  .71, -.09,  .22, -.32, -.02, .18, -.22, .05, .04, 0,   -.13, -.96, -.75],
  [.35,  .69, -.15,  .14, -.66,  .14, .33, -.32, 0,   .04, 0,  -1.11, -1.64,-1.20],
  [.43,  .65, -.16,  .24, -.45,  .14, .24, -.32, 0,   .04, 0,  -1.58, -1.40,-1.05],
  [.50,  .48, -.22,  .73,  .06,  .14,-.20, -.32, 0,   .04, 0,  -1.64, -.72, -.48],
  [.55,  .39, -.24, 1.04,  .39,  .15,-.49, -.32, 0,   .04, 0,  -1.36, -.38, -.26],
  [.59,  .38, -.24, 1.06,  .41,  .13,-.53, -.32, 0,   .04, 0,  -1.30, -.45, -.22],
  [.70,  .47, -.21,  .82,  .23,  .06,-.36, -.32, 0,   .04, 0,   -.85, -1.13,-.39],
  [.85,  .65, -.14,  .34,  .02, -.04, .04, -.25, .03, .04, 0,   -.27, -.95, -.34],
  [1,    .80,  .00,  .11,  .00,  .00, .08, -.06, 0,   .04, 0,   -.28, -.48, -.20],
];
function hammerFist(p: number) {
  const r = rowAt(FIST, p);
  const on = seg(p, .34, .55) * (1 - seg(p, .62, .89));
  const high = clamp((blow.height - .2) / .88, 0, 1) * on;
  const depth = clamp(blow.depth - .42, -.14, .29) * on;
  const check = recoil(p);
  J.fill(0);
  stand(r[0] + .31 * high + .054 * check, r[1] + depth + .14 * high, r[2] - .75 * high - .12 * check,
    r[3], r[4], r[5] + .29 * high, r[6], r[7], r[8], r[9]);
  J[RX] = r[10]; J[RE] = r[11]; J[RZ] = r[12]; J[WR] = -.16 * on;
  J[LX] = -.38 - .83 * on; J[LE] = -.43 - .64 * on; J[LZ] = .25;
  J[OX] = -.055 * on; J[HW] -= .15 * on;
  if (blow.alternate) {
    // Change the leading shoulder for the next blow, leaving the feet set.
    J[TR] *= -1; J[TY] *= -1; J[OX] *= -1; J[HW] *= -1;
    [J[RX], J[LX]] = [J[LX], J[RX]];
    [J[RZ], J[LZ]] = [-J[LZ], -J[RZ]];
    [J[RE], J[LE]] = [J[LE], J[RE]];
    J[WL] = J[WR]; J[WR] = 0;
  }
}
/** A dent in wood arrests the head. Stone kicks it right back. */
function recoil(p: number) {
  return seg(p, .55, blow.stone ? .617 : .648) * (1 - seg(p, .655, .82));
}
/** root: where he stands, at his soles. */
export function wallStance(p: number, root?: THREE.Matrix4) {
  if (blow.hews && root) return woodStance(p, blow.at, root);
  if (blow.tool === 'fist') hammerFist(p);
  else {
    const weight = seg(p, .28, .54) * (1 - seg(p, .67, .88)), check = recoil(p);
    const stone = blow.stone, club = blow.tool === 'club';
    if (club) {
      // Let the head clear the brow on the way up. Drop behind the
      // handle on the way down, then absorb the bounce in the elbows.
      const wind = seg(p, .04, .31) * (1 - seg(p, .34, .52));
      stand(.76 + .025 * wind - .18 * weight + .06 * check, -.055 - .08 * wind + .02 * weight - .09 * check,
        .15 - .29 * wind + .30 * weight - .22 * check, (blow.alternate ? .36 : -.42) * wind + .18 * weight, .06 * wind,
        -.20 + .32 * wind - .27 * weight, -.21, 0, .14, .076 * wind);
    } else {
      if (blow.tool === 'log') {
        const rear = -.23, front = .19, h = .64 - .105 * weight;
        const advance = .07 * weight - .075 * seg(p, 0, .32) * (1 - seg(p, .34, .53));
        [J[RH], J[RK]] = legAt(rear - advance, h);
        [J[LH], J[LK]] = legAt(front - advance, h - .052 * seg(p, .2, .34) * (1 - seg(p, .35, .49)));
        // The forward hand stays wrapped even at full wind-up.
        J[GX] += .068 * seg(p, .24, .40) * (1 - seg(p, .41, .49));
        J[PL] = mix(J[PL], .105, seg(p, .25, .44) * (1 - seg(p, .71, .85)));
      } else {
        const h = .60 - .115 * weight + .03 * check;
        [J[RH], J[RK]] = legAt(-.33, h);
        [J[LH], J[LK]] = legAt(.20, h);
      }
      J[TP] -= (stone ? .16 : .075) * check;
      J[TY] -= .13 * check;
      J[TR] += .045 * check;
      J[HP] += .1 * check;
    }
    if (club) J[GR] = J[GL] = 1;
    else { J[GL] = mix(J[GL], 1, weight); J[GR] = mix(J[GR], 1, weight); }
  }
  plantFeet();
}
/** The left hand braces higher up even as the striking hand withdraws. */
export function atWall(out: THREE.Vector3, p: number, right: boolean) {
  const { at, back, side, stone, height } = blow;
  if (right === blow.alternate) {
    out.copy(at).addScaledVector(side, right ? -.19 : .19).addScaledVector(back, .08);
    out.y += Math.min(blow.brace, clamp((.78 - height) * 2.36, .05, stone ? .4 : 1.55));
    return seg(p, .08, .31) * (1 - seg(p, .7, .90));
  }
  const check = recoil(p);
  out.copy(at).addScaledVector(back, .145 - blow.inset * (1 - check) + check * (stone ? .42 : .24));
  out.y += .07 + check * (stone ? .45 : .23);
  return seg(p, .413, .55) * (1 - seg(p, .64, .79));
}
/** The axe of a woodcutter, led into the cut. */
export function fellWith(shaft: THREE.Matrix4, square: THREE.Matrix4, p: number, k: number) { woodAxe(shaft, square, p, k, blow.at, blow.back, blow.inset); }
const socket = new THREE.Vector3(), towards = new THREE.Vector3(), scale = new THREE.Vector3(), strike = new THREE.Vector3();
const aim = new THREE.Quaternion(), midway = new THREE.Quaternion(), basis = new THREE.Matrix4(), zero = new THREE.Vector3();

/** Constrain the striking end, rather than snapping the wielder to the
 * obstacle. The same matrix is used to solve both wrists and draw the tool.
 * The length returned is how far a giant slid his grip along a long log. */
export function strikeWith(shaft: THREE.Matrix4, root: THREE.Matrix4, p: number, k: number, length: number) {
  const { tool, at, back, stone } = blow;
  const bite = tool === 'axe' && !stone;
  const by = seg(p, tool === 'log' ? .415 : .365, .548) * (1 - seg(p, bite ? .76 : .67, tool === 'log' ? .825 : .93));
  if (!by && !(tool === 'axe' && p > .29 && p < .4)) return 0;
  const log = tool === 'log', axe = tool === 'axe';
  const reset = seg(p, .64, .8);
  const rebound = bite ? seg(p, .76, .90) : recoil(p) * (stone ? 1 : .42) + .55 * reset;
  const rim = axe ? -.035 : log ? .02 : .109;
  const inset = stone ? 0 : blow.inset * seg(p, .44, .55) * (1 - seg(p, bite ? .76 : .55, bite ? .86 : .665));
  strike.copy(at).addScaledVector(back, k * (rim + .13 * rebound) - inset);
  strike.y += k * .23 * rebound;
  let head;
  if (axe) {
    // A diagonal chop. The shaft slopes down from the hands, with the
    // bit turned into the post. Only the edge should sink into the wood.
    towards.copy(blow.side).multiplyScalar(.17).addScaledVector(back, -.77);
    towards.y -= clamp(.88 - blow.height, -.07, .69);
    basis.lookAt(towards, zero, axis.copy(back).addScaledVector(blow.side, .62));
    aim.setFromRotationMatrix(basis);
    strike.addScaledVector(axis.setFromMatrixColumn(basis, 1), .18 * k);
    head = .7 * k;
  } else {
    const side = log ? .195 - .40 * reset : blow.alternate ? -.052 : .12;
    socket.set(side, (log ? .93 : .94) + .09 * rebound, log ? .275 : .37).applyMatrix4(root);
    towards.subVectors(strike, socket);
    head = log ? Math.min(length, Math.max(length * .60, towards.length())) : k * .68;
    aim.setFromRotationMatrix(basis.lookAt(strike, socket, worldUp));
  }
  strike.addScaledVector(towards.normalize(), -head);
  shaft.decompose(socket, q, scale);
  socket.lerp(strike, by);
  if (axe && p < .548) {
    // The raised handle and the angled bit can be half a turn apart.
    // Roll the wrists through a defined intermediate grip so the shortest
    // path cannot switch sides as the axe passes shoulder height.
    towards.copy(back).negate().addScaledVector(worldUp, .39).addScaledVector(blow.side, .24);
    midway.setFromRotationMatrix(basis.lookAt(towards, zero, axis.copy(worldUp).addScaledVector(blow.side, 1.15)));
    q.slerp(midway, seg(p, .365, .445)).slerp(aim, seg(p, .445, .548));
  } else q.slerp(aim, by);
  // Carry the edge outside the ear on the way down. Sweep a long
  // timber wide on recovery so the butt passes beside the shoulder.
  if (axe) {
    const down = seg(p, .29, .405) * (1 - seg(p, .43, .535));
    const out = seg(p, .775, .86) * (1 - seg(p, .87, .93));
    socket.addScaledVector(axis.setFromMatrixColumn(root, 0), -.19 * down + .10 * out);
  }
  if (log) q.premultiply(aim.setFromAxisAngle(worldUp, -.91 * seg(p, .62, .745) * (1 - seg(p, .745, .825))));
  shaft.compose(socket, q, scale);
  // A rotation interpolated between two clear positions can still put
  // the tip through a wall halfway round the arc. Keep it on the near
  // side and draw the hands back with it until the edge bites.
  const slide = log ? (length - head) * by : 0;
  towards.set(0, axe ? -.18 : 0, (log ? length - slide : head) / k).applyMatrix4(shaft);
  const space = (towards.sub(at).dot(back) + inset) / k;
  const lead = .14 * (1 - seg(p, .39, .55)) + .09 * (bite ? seg(p, .76, .83) : seg(p, .55, .70));
  const correction = clamp(rim + lead - space, 0, .44) * seg(p, .37, .42) * (1 - seg(p, .8, .92));
  if (correction) shaft.setPosition(socket.addScaledVector(back, k * correction));
  return slide;
}

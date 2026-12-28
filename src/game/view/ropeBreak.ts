import {bowAt} from '../../sim/timber.ts';
import {anchorShift} from '../recording.ts';
import { Quaternion, Vector3, type WebGLProgramParametersWithUniforms } from 'three';
import { horizontalLog, pieceQ, sizeOf } from '../../sim/model.ts';
import { hash, ZUP } from '../../sim/math.ts';
import { HZ, type SimEvent } from '../../sim/tune.ts';
import { frameAt, indexOf, POSE, pose, type Recording } from '../recording.ts';
import { drawCable, drawCut, lash, sheave, type Route, type Stroke } from './cableArt.ts';

// Rope gets three strands twisted around it, one turn every four widths.
// Worked out from the piece's own shape, so it needs no texture.
export function strands(s: WebGLProgramParametersWithUniforms) {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float twist;\nvarying vec4 vRope;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvRope = vec4(position.xz, position.y * length(instanceMatrix[1].xyz) / (4.0 * length(instanceMatrix[0].xyz)), twist);',
    );
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vRope;')
    .replace(
      '#include <color_fragment>',
      '#include <color_fragment>\nif (vRope.w > 0.5) { float s = fract(3.0 * (vRope.z + atan(vRope.x, vRope.y + 1e-7) / 6.2832)); diffuseColor.rgb *= mix(0.55, 1.08, smoothstep(0.0, 0.35, s) * (1.0 - smoothstep(0.65, 1.0, s))); }',
    );
}

// Sample the actual line at the instant it parted, never the original build
// direction or the growing distance to the falling weight. No running clock.
const xf = new Float32Array(POSE);
const undoRoll = new Quaternion(...ZUP).invert();
const a = new Vector3(),
  b = new Vector3(),
  qa = new Quaternion(),
  qb = new Quaternion();
const viaCentre = new Vector3(),
  viaTurn = new Quaternion();
function place(tip: Route['a'], centre: Vector3, turn: Quaternion, rec: Recording | null, t: number, frame: number) {
  const p = tip.piece;
  if (rec) {
    const local = tip.local.toArray(), host = indexOf(rec).holder(p.id, t, local);
    if (!host || !pose(rec, host.slot, t, frame, xf)) return false;
    centre.fromArray(xf);
    turn.fromArray(xf, 3);
    // Knots are wrapped by the size of the whole piece. On a broken one, work
    // from where its middle would be if the half in hand still had the rest.
    if (host.mid) {
      local[host.ax] -= host.mid;
      centre.addScaledVector(point.set(0, 0, 0).setComponent(host.ax, 1).applyQuaternion(turn), -host.mid);
    }
    const offset=anchorShift(rec,host.slot,t,frame,local);
    if(offset)centre.add(point.fromArray(offset).applyQuaternion(turn));
    tip.pos.copy(tip.local).applyQuaternion(turn).add(centre);
    if (horizontalLog(p)) turn.multiply(undoRoll);
  } else {
    centre.set(p.x, p.y, p.z);
    turn.fromArray(pieceQ(p));
    if(p.warp){
      const ax=p.kind==='post'||horizontalLog(p)?1:0;
      const length=sizeOf(p)[p.kind==='post'?1:0];
      const offset=point.fromArray(p.warp).multiplyScalar(bowAt(tip.local.getComponent(ax)/length));
      if(horizontalLog(p))offset.applyQuaternion(new Quaternion(...ZUP));
      centre.add(offset.applyQuaternion(turn));
    }
    tip.pos.copy(tip.local);
    if (horizontalLog(p)) tip.pos.applyQuaternion(new Quaternion(...ZUP));
    tip.pos.applyQuaternion(turn).add(centre);
  }
  tip.tied = false;
  return true;
}

const point = new Vector3(),
  next = new Vector3(),
  tangent = new Vector3(),
  fan = new Vector3();
const axis = new Vector3(),
  side = new Vector3(),
  face = new Vector3();
const up = new Vector3(0, 1, 0);
const radial = new Vector3(),
  postAxis = new Vector3();
type Obstacle = { centre: Vector3; turn: Quaternion; tip: Route['a'] };
// A recoiling tail can sweep across the post at the opposite end. Slide
// the links around that cylinder, leaving both gameplay bodies untouched.
function deflect(p: Vector3, post: Obstacle) {
  const dims = sizeOf(post.tip.piece);
  postAxis.copy(up).applyQuaternion(post.turn);
  radial.subVectors(p, post.centre);
  const height = radial.dot(postAxis);
  if (Math.abs(height) > dims[1] * 0.5) return;
  radial.addScaledVector(postAxis, -height);
  const radius = dims[0] * 0.5 + 0.03,
    gap = radial.length();
  if (gap < radius && gap > 1e-6) p.addScaledVector(radial, (radius - gap) / gap);
}
// A transverse buckle travels back from the torn end. Rotate short links
// instead of shrinking the line. A slower pendulum takes over as it uncoils.
export function recoil(
  draw: Stroke,
  anchor: Vector3,
  direction: Vector3,
  length: number,
  age: number,
  energy: number,
  seed: number,
  color: string,
  chain: boolean,
  outward?: Vector3,
  opposite?: Obstacle,
) {
  if (length < 0.01) return;
  const step = length / 12,
    yaw = seed * Math.PI * 2;
  axis.copy(direction).normalize();
  if (!axis.lengthSq()) axis.set(0, -1, 0);
  side.set(axis.x, 0, axis.z);
  if (side.lengthSq() < 0.001) side.set(Math.cos(yaw), 0, Math.sin(yaw));
  side.normalize();
  face.crossVectors(side, up);
  const initial = Math.acos(Math.max(-1, Math.min(1, -axis.y)));
  const swing = Math.sqrt(14.7 / Math.max(0.35, length));
  const kick = (chain ? 0.15 : 1) * energy;
  point.copy(anchor);
  for (let i = 0; i < 12; i++) {
    const u = (i + 0.5) / 12;
    const t = Math.max(0, age - (1 - u) * 0.105);
    const pulse = Math.sin(t * 34 - u * 6) * Math.min(1, t * 43) * Math.exp(-7 * t);
    const wave = kick * (2.1 * pulse + 0.51 * Math.sin(t * 13) * Math.exp(-3 * t));
    const angle = initial * Math.cos(swing * t) * Math.exp((-1.45 * t * t) / (0.5 + t)) + wave * Math.cos(yaw);
    tangent.copy(side).multiplyScalar(Math.sin(angle));
    tangent.y = -Math.cos(angle);
    tangent.applyAxisAngle(side, wave * Math.sin(yaw));
    next.copy(point).addScaledVector(tangent, step);
    if (next.y < 0.029) {
      // Lay excess length along the ground instead of clipping the tail flat.
      const dy = Math.min(step, Math.max(0, point.y - 0.029));
      tangent.copy(side).applyAxisAngle(up, 0.75 * Math.sin(u * 7 + yaw));
      next.copy(point).addScaledVector(tangent, Math.sqrt(Math.max(0, step * step - dy * dy)));
      next.y = 0.029;
    }
    if (outward) {
      // Keep motion on the outside of the tangent plane at a post knot.
      const depth = next.dot(outward) - anchor.dot(outward);
      if (depth < 0) next.addScaledVector(outward, -depth);
    }
    if (opposite) deflect(next, opposite);
    draw(point, next, 0.054, color);
    point.copy(next);
  }
  if (chain) return;
  // Splayed, uneven fibres stay attached to each broken end.
  for (let i = 0; i < 5; i++) {
    const turn = yaw + i * 2.4,
      l = Math.min(0.14, length * 0.12) * (0.75 + 0.3 * Math.sin(turn));
    fan.copy(face).applyAxisAngle(tangent, turn);
    next
      .copy(point)
      .addScaledVector(tangent, 0.42 * l)
      .addScaledVector(fan, l * 0.24);
    next.y = Math.max(next.y, 0.018);
    const tint = i % 2 ? '#efcd92' : '#bb8d52';
    draw(point, next, 0.018, tint);
    fan
      .multiplyScalar(l * (0.29 + 0.24 * Math.exp(-age * 5)))
      .add(next)
      .addScaledVector(tangent, l * 0.44);
    fan.y = Math.max(fan.y - 0.025, 0.012);
    draw(next, fan, 0.009, tint);
  }
}

const silent = () => {};
const postUp = new Vector3(),
  postOut = new Vector3(),
  hub = new Vector3(),
  rim = new Vector3();
function knot(tip: Route['a'], centre: Vector3, turn: Quaternion, toward: Vector3, draw: Stroke, color: string) {
  const size = sizeOf(tip.piece);
  if (tip.piece.kind !== 'post' || Math.hypot(tip.local.x, tip.local.z) > size[0] * 0.42) {
    lash(tip, centre, turn, size, toward, draw, color);
    return;
  }
  // A centre snap on the head of a round post must clear the outside rim.
  postUp.copy(up).applyQuaternion(turn);
  const max = Math.max(0, size[1] * 0.5 - 0.09);
  hub.copy(centre).addScaledVector(postUp, Math.min(max, Math.max(-max, tip.local.y)));
  postOut.subVectors(toward, hub).projectOnPlane(postUp);
  if (postOut.lengthSq() < 1e-6) postOut.set(0, 0, 1).applyQuaternion(turn);
  postOut.setLength(size[0] * 0.5 + 0.032);
  point.copy(hub).add(postOut);
  tip.tied = true;
  tip.pos.copy(point);
  for (let i = 1; i <= 12; i++) {
    rim
      .copy(postOut)
      .applyAxisAngle(postUp, (i * Math.PI) / 6)
      .add(hub);
    draw(point, rim, 0.054, color);
    point.copy(rim);
  }
  draw(point.addScaledVector(postUp, -0.056), rim.addScaledVector(postUp, 0.056), 0.115, color);
}
function geometry(line: Route, rec: Recording | null, t: number, draw: Stroke, color: string) {
  const fi = rec ? frameAt(rec, t) : 0;
  if (
    !place(line.a, a, qa, rec, t, fi) ||
    !place(line.b, b, qb, rec, t, fi) ||
    line.guides.some(w=>!place(w, viaCentre, viaTurn, rec, t, fi))
  )
    return;
  // Measure between the simulated eyes before wrapping the visible knots
  // around their posts. The wrapped section is not spare hanging rope.
  let span = 0;
  for (let i = 1; i < line.path.length; i++) span += line.path[i-1].pos.distanceTo(line.path[i].pos);
  knot(line.a, a, qa, line.via?.pos ?? b, draw, color);
  knot(line.b, b, qb, line.path.at(-2)!.pos, draw, color);
  return span;
}

const towardA = new Vector3(),
  towardB = new Vector3(),
  inverse = new Quaternion();
const normalA = new Vector3(),
  normalB = new Vector3();
// A loose end keeps its original knot, even after the other body has
// shattered or the same name has been used to rebuild a support.
function remnant(
  tip: Route['a'],
  centre: Vector3,
  turn: Quaternion,
  aim: Vector3,
  normal: Vector3,
  rec: Recording | null,
  t: number,
  cut: number,
  draw: Stroke,
  color: string,
) {
  const slot = rec && indexOf(rec).holder(tip.piece.id, cut, tip.local.toArray())?.slot;
  const death = rec && slot != null ? rec.bodies[slot].died : Infinity;
  const sample = Math.min(t, death - 0.01);
  if (!place(tip, centre, turn, rec, sample, rec ? frameAt(rec, sample) : 0)) return;
  if (death <= t) {
    tip.pos.y = Math.max(0.03, tip.pos.y - 4.905 * ((t - death) / HZ) ** 2);
    return;
  }
  aim.applyQuaternion(turn).add(centre);
  knot(tip, centre, turn, aim, draw, color);
  if (tip.tied && tip.piece.kind === 'post') {
    return normal.subVectors(tip.pos, centre).projectOnPlane(postUp.copy(up).applyQuaternion(turn)).normalize();
  }
}

const savedA = new Vector3(),
  savedB = new Vector3(),
  savedWheel = new Vector3();
const lineDir = new Vector3(),
  reverse = new Vector3();
export function drawLine(
  line: Route,
  rec: Recording | null,
  tick: number,
  release: SimEvent | undefined,
  draw: Stroke,
  color: string,
) {
  if (!release) {
    const span = geometry(line, rec, tick, draw, color);
    if (span !== undefined) drawCable(line, draw, color, span);
    return;
  }
  const failure = release.rupture;
  const cut = Math.max(0, release.tick - 0.01);
  if (geometry(line, rec, cut, silent, color) === undefined) return;
  savedA.copy(line.a.pos);
  savedB.copy(line.b.pos);
  if (line.via) savedWheel.copy(line.via.pos);
  towardA.subVectors(line.via?.pos ?? b, a).applyQuaternion(inverse.copy(qa).invert());
  towardB.subVectors(line.path.at(-2)!.pos, b).applyQuaternion(inverse.copy(qb).invert());
  // Freeze the rupture location at the release tick even during rewind.
  const cutPath=line.guides.length>1 ? line.path.map(p=>p.pos.clone()) : null;
  const outA = remnant(line.a, a, qa, towardA, normalA, rec, tick, cut, draw, color);
  const outB = remnant(line.b, b, qb, towardB, normalB, rec, tick, cut, draw, color);
  const age = Math.max(0, (tick - release.tick) / HZ);
  const fi=rec ? frameAt(rec,tick) : 0;
  if(cutPath){
    let split=0, longest=-1;
    for(let i=0;i<cutPath.length-1;i++){
      const size=cutPath[i].distanceTo(cutPath[i+1]);
      if(size>longest){split=i;longest=size;}
    }
    // Keep every surviving wheel attached. Broken strands slip off
    // the guides, leaving the two tied tails to settle on their hosts.
    for(let i=1;i<line.path.length-1;i++){
      const wheel=line.path[i];
      if(!place(wheel,viaCentre,viaTurn,rec,tick,fi))continue;
      const inlet=cutPath[i-1].clone().sub(cutPath[i]).normalize();
      const axis=inlet.clone().cross(cutPath[i+1].clone().sub(cutPath[i]));
      if(axis.lengthSq()<.0001)axis.set(0,0,1);
      sheave(draw,wheel.pos,axis.normalize(),inlet,0);
    }
    const seed=hash(release.tick,split);
    for(const end of [0,line.path.length-1]){
      const step=end===0?1:-1;
      const anchor=line.path[end].pos;
      if(rec){
        const slot=indexOf(rec).holder(line.path[end].piece.id,cut,line.path[end].local.toArray())?.slot;
        if(slot===undefined||rec.bodies[slot].died<=tick)continue;
      }
      lineDir.subVectors(cutPath[end+step],cutPath[end]);
      const reach=Math.min(3,lineDir.length()*(end===split || end===split+1 ? .5 : 1));
      recoil(draw,anchor,lineDir,reach,age,failure?1.1:.55,seed+end,color,
        failure?.material==='chain'||line.chain,end===0?outA:outB);
    }
    return;
  }
  if (line.via && !place(line.via, viaCentre, viaTurn, rec, tick, fi)) return;
  if (!failure) return drawCut(line, age, draw, color);
  const seed = hash(
    release.tick,
    [...(release.tie ?? '')].reduce((v, c) => (v * 31 + c.charCodeAt(0)) | 0, 0),
  );
  const share = 0.36 + 0.28 * seed;
  const chain = failure.material === 'chain';
  const energy = Math.min(1.45, 0.85 + 0.2 * failure.ratio);
  // Keep the return leg on the wheel. Only the longer loaded span parts.
  const flip = line.via && savedB.distanceTo(savedWheel) > savedA.distanceTo(savedWheel);
  const root = flip ? line.b.pos : line.a.pos,
    other = flip ? line.a.pos : line.b.pos;
  if (line.via && line.axle) {
    sheave(draw, line.via.pos, line.axle, line.hang, 0);
    draw(other, line.via.pos, 0.054, color);
  }
  lineDir.subVectors(line.via ? savedWheel : savedB, flip ? savedB : savedA);
  const len = lineDir.length();
  recoil(
    draw,
    root,
    lineDir,
    len * share,
    age,
    energy,
    seed,
    color,
    chain,
    flip ? outB : outA,
    !line.via && outB ? { centre: b, turn: qb, tip: line.b } : undefined,
  );
  recoil(
    draw,
    line.via?.pos ?? other,
    reverse.copy(lineDir).negate(),
    len * (1 - share),
    age,
    energy,
    seed + 0.5,
    color,
    chain,
    line.via ? undefined : outB,
    !line.via && outA ? { centre: a, turn: qa, tip: line.a } : undefined,
  );
}

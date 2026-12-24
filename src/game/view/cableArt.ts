import { Quaternion, Vector3 } from 'three';
import { wheels, horizontalLog, knotAt, type Fastening, type Piece, type V3 } from '../../sim/model.ts';
import { ZUP } from '../../sim/math.ts';

const unroll = new Quaternion(...ZUP).invert(), upright = new Quaternion(...ZUP);
/** How far a rope lies from the middle of the log, in this direction. */
interface Bark { centre: Vector3; axis: Vector3; r(way: Vector3): number }
// The model of a beam is hewn far from round: how much of its radius it reaches at the middle, every sixteenth of the way from x to z.
const HEWN = [.94, .85, .78, .85, .92, .80, .77, .88, .81, .78, .88, .97, .93, .83, .87, .91], local = new Vector3();
function barkOf(piece: Piece, frame: Quaternion, thick: number) {
  const back = frame.clone().multiply(upright).invert();
  return (way: Vector3) => { if (piece.kind !== 'beam') return thick + .005; local.copy(way).applyQuaternion(back); const a = (Math.atan2(local.z, local.x) / Math.PI * 8 + 16) % 16, i = Math.floor(a); return thick * (HEWN[i % 16] + (HEWN[(i + 1) % 16] - HEWN[i % 16]) * (a - i)) + .02; };
}
function end(piece: Piece, point: V3) {
  const local = new Vector3(...point);
  const pos = new Vector3(...knotAt(piece, point));
  // Rapier stores the long axis of a horizontal log along Y. The editor
  // uses the original piece axes, even on a rolled brace.
  if (horizontalLog(piece)) local.applyQuaternion(unroll);
  return { piece, local, pos, tied: false, /** the log it is tied round, so that a loose end lies over the bark */ bark: undefined as Bark | undefined };
}
export function cableRoute(f: Fastening, first: Piece, pieces: Map<string, Piece>) {
  const cable = f.cable,
    last = pieces.get(f.b);
  if (!cable || !last) return;
  const a = end(first, cable.a), b = end(last, cable.b);
  const guides = [];
  for(const w of wheels(cable)){
    const host = pieces.get(w.id);
    if (!host) return;
    guides.push(end(host,w.point));
  }
  const via=guides[0], path=[a,...guides,b];
  let length=0;
  const rollers=guides.map((guide,i)=>{
    const pivot=guide.pos;
    length+=pivot.distanceTo(path[i].pos);
    return {initial:length,axis:new Vector3(),enter:new Vector3(),exit:new Vector3(),pivot};
  });
  length+=path.at(-2)!.pos.distanceTo(b.pos);
  const left=a.pos.distanceTo(via?.pos??b.pos),right=length-left;
  // Which way the line hung when built: a cut end swings down from there.
  const hang = a.pos
    .clone()
    .sub(via?.pos ?? b.pos)
    .normalize();
  const axle = via && new Vector3().crossVectors(hang, b.pos.clone().sub(via.pos));
  if (axle && axle.lengthSq() < 1e-6)
    axle.crossVectors(hang, Math.abs(hang.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0));
  return { a,b,via,path,guides,rollers,left,right,hang,chain:cable.material==='chain',axle:axle?.normalize(),length:length+(cable.slack??0) };
}
export type Route = NonNullable<ReturnType<typeof cableRoute>>;
export type Stroke = (a: Vector3, b: Vector3, width: number, tint: string) => void;
const high = new Vector3(0, 1, 0),
  across = new Vector3(1, 0, 0);
const prev = new Vector3(),
  next = new Vector3();

// Sample a shallow parabola only when slack exists. A vertical span bows
// sideways rather than doubling back on itself through the lower fitting.
function span(draw: Stroke, start: Vector3, finish: Vector3, slack: number, color: string) {
  if (slack < 0.001) return draw(start, finish, 0.054, color);
  const length = start.distanceTo(finish);
  const drop = Math.sqrt(slack * (0.375 * length + 0.25 * slack));
  const bow = Math.max(0, 1 - Math.hypot(start.x - finish.x, start.z - finish.z) / Math.max(0.001, length * 0.4));
  prev.copy(start);
  for (let i = 1; i <= 8; i++) {
    const u = i / 8,
      sag = drop * 4 * u * (1 - u);
    next.lerpVectors(start, finish, u);
    const fall = Math.min(sag * (1 - bow), Math.max(0, next.y - 0.03));
    next.y -= fall;
    next.z += sag - fall;
    draw(prev, next, 0.054, color);
    prev.copy(next);
  }
}

const left = new Vector3(),
  right = new Vector3(),
  radial = new Vector3(),
  centre = new Vector3();
const hubA = new Vector3(),
  hubB = new Vector3();
const oak = '#865232',
  iron = '#443d36';
export const bronze = '#deaa60';

const down = new Vector3(0, -1, 0),
  side = new Vector3(),
  dir = new Vector3(),
  back = new Vector3();
// A loose end swings like a pendulum and settles, each piece a little
// behind the one above. It depends only on the time since the cut, so a
// rewind draws the same frame.
function dangle(draw: Stroke, from: Vector3, rest: Vector3, length: number, secs: number, color: string, bark?: Bark) {
  side.set(rest.x, 0, rest.z);
  if (side.lengthSq() < 1e-6) side.copy(across);
  side.normalize();
  const swing = Math.acos(Math.max(-1, Math.min(1, -rest.y)));
  prev.copy(from);
  const n = bark ? 8 : 4;
  for (let i = 1; i <= n; i++) {
    const s = Math.max(0, secs - 0.2 * i / n),
      angle = swing * Math.exp(-1.4 * s) * Math.cos(3.6 * s);
    dir.copy(down).multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
    next.copy(prev).addScaledVector(dir, length / n);
    if (bark) {
      // Off the crown it slides down the side it already leans to, and never through the wood.
      dir.subVectors(next, bark.centre).addScaledVector(bark.axis, -dir.dot(bark.axis)); const off = dir.length(), r = bark.r(dir) + .025; /* over the turns round the log */
      if (off < r && off > 1e-6) { next.addScaledVector(dir, r / off - 1); dir.subVectors(next, prev).setLength(length / n); next.copy(prev).add(dir); }
    }
    if (next.y < 0.03) { // what is left of it lies along the ground
      const drop = Math.max(0, prev.y - 0.03); dir.copy(side).multiplyScalar(bark && bark.centre.dot(side) > prev.dot(side) ? -1 : 1);
      next.copy(prev).addScaledVector(dir, Math.sqrt(Math.max(0, (length / n) ** 2 - drop * drop))); next.y = 0.03;
    }
    draw(prev, next, 0.054, color);
    prev.copy(next);
  }
}
/** A cut cable: the pulley stays, one end hangs from what still holds it, a short end from the load. */
export function drawCut(route: Route, secs: number, draw: Stroke, color: string) {
  if (route.via && route.axle) sheave(draw, route.via.pos, route.axle, back.copy(route.hang), 0);
  dangle(draw, route.via?.pos ?? route.b.pos, route.hang, Math.min(2.5, Math.max(0.3, route.left / 2)), secs, color, route.via ? undefined : route.b.bark);
  dangle(draw, route.a.pos, back.copy(route.hang).negate(), 0.45, secs, color, route.a.bark);
}

const axes = [new Vector3(), new Vector3(), new Vector3()],
  corner = new Vector3(),
  ring = new Vector3();
/** A line knotted round the middle of a piece rather than to a point on it:
 * one loop round a long piece, two crossed loops round a squat one like a
 * stone, and the line leaves from a knot on the side it pulls toward. The
 * end moves to that knot. */
export function lash(
  tie: Route['a'],
  centre: Vector3,
  frame: Quaternion,
  size: V3,
  toward: Vector3,
  draw: Stroke,
  color: string,
) {
  if (tie.local.length() > 0.25 * Math.min(...size)) return;
  tie.tied = true;
  dir.subVectors(toward, centre).normalize();
  for (let i = 0; i < 3; i++) axes[i].set(+(i === 0), +(i === 1), +(i === 2)).applyQuaternion(frame);
  const across = (i: number) => Math.abs(axes[i].dot(dir));
  const [pull, ...rest] = [0, 1, 2].sort((i, j) => across(j) - across(i));
  const [n1, n2] = rest.sort((i, j) => size[j] - size[i]);
  const k = axes[pull].dot(dir) < 0 ? axes[pull].negate() : axes[pull],
    hk = size[pull] / 2 + 0.025;
  // Each loop runs round the piece in the plane of the pull and one of the other sides.
  for (const other of size[n1] < 1.5 * size[n2] ? [n2, n1] : [n2]) {
    const m = axes[other],
      hm = size[other] / 2 + 0.025,
      c = 0.3 * Math.min(hk, hm);
    // Round a log it lies on the bark all the way, square corners would stand off it.
    const round = horizontalLog(tie.piece) && Math.abs(hk - hm) < .01; const r = barkOf(tie.piece, frame, size[pull] / 2), lies = (x: number, y: number): [number, number] => { const far = r(corner.set(0, 0, 0).addScaledVector(m, x).addScaledVector(k, y)); return [x * far, y * far]; }; tie.bark = round ? { centre: centre.clone(), axis: axes[n1 === other ? n2 : n1].clone(), r } : undefined;
    const pts: [number, number][] = round ? Array.from({ length: 16 }, (_, i) => lies(Math.sin(i * Math.PI / 8), Math.cos(i * Math.PI / 8))) : [
      [hm - c, hk],
      [hm, hk - c],
      [hm, c - hk],
      [hm - c, -hk],
      [c - hm, -hk],
      [-hm, c - hk],
      [-hm, hk - c],
      [c - hm, hk],
    ];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i],
        [x2, y2] = pts[(i + 1) % pts.length];
      corner.copy(centre).addScaledVector(m, x1).addScaledVector(k, y1);
      ring.copy(centre).addScaledVector(m, x2).addScaledVector(k, y2);
      draw(corner, ring, 0.054, color);
    }
  }
  tie.pos.copy(centre).addScaledVector(k, tie.bark?.r(k) ?? hk);
  draw(corner.copy(tie.pos).addScaledVector(k, -0.02), ring.copy(tie.pos).addScaledVector(k, 0.06), 0.1, color);
}

/** The axle is normal to the current rope plane. Wheel rotation comes
 * from rope travel, without any wall-clock or accumulated animation state. */
export function drawCable(route: Route, draw: Stroke, color: string, physicalSpan?: number) {
  const {path,rollers}=route;
  let length=0;
  for(let i=1;i<path.length;i++)length+=path[i].pos.distanceTo(path[i-1].pos);
  const slack=Math.max(0,route.length-(physicalSpan ?? length));
  for(const i of [0,path.length-1]){
    const {pos:tip,tied}=path[i];
    if(tied)continue;
    prev.subVectors(path[i===0?1:i-1].pos,tip).normalize();
    draw(tip,next.copy(tip).addScaledVector(prev,.115),.114,iron);
    draw(next,prev.multiplyScalar(.155).add(tip),.125,bronze);
  }
  // Each sheave joins the tangent spans on its own plane. Signed travel
  // past this wheel is the change in cumulative length up to the axle.
  let from=route.a.pos, travelled=0;
  for(let i=0;i<rollers.length;i++){
    const {pivot,enter,exit,axis,initial}=rollers[i];
    left.subVectors(path[i].pos,pivot);
    right.subVectors(path[i+2].pos,pivot);
    const d1=left.length(),d2=right.length();
    travelled+=d1;
    left.normalize();right.normalize();
    if(d1<.001)left.copy(right).negate();
    if(d2<.001)right.copy(left).negate();
    if(left.lengthSq()===0)left.copy(high);
    axis.crossVectors(left,right);
    if(axis.lengthSq()<.0001)axis.crossVectors(left,Math.abs(left.y)<.9?high:across);
    axis.normalize();
    const radius=Math.min(.179,.43*d1,.43*d2);
    enter.crossVectors(left,axis).multiplyScalar(radius).add(pivot);
    exit.crossVectors(axis,right).multiplyScalar(radius).add(pivot);
    span(draw,from,enter,slack*d1/Math.max(.001,length),color);
    radial.subVectors(enter,pivot);
    const bend=left.angleTo(right)-Math.PI;
    prev.copy(enter);
    for(let j=1;j<=6;j++){
      next.copy(radial).applyAxisAngle(axis,j*bend/6).add(pivot);
      draw(prev,next,.054,color);
      prev.copy(next);
    }
    sheave(draw,pivot,axis,left,(travelled-initial+(route.left+route.right-length)/2)/.179);
    from=exit;
  }
  const last=path.at(-2)!.pos.distanceTo(route.b.pos);
  span(draw,from,route.b.pos,slack*last/Math.max(.001,length),color);
}
// The two cheek plates sit either side of the rope groove.
export function sheave(draw: Stroke, pivot: Vector3, axis: Vector3, left: Vector3, turn: number) {
  draw(hubA.copy(pivot).addScaledVector(axis, -0.044), hubB.copy(pivot).addScaledVector(axis, 0.044), 0.357, iron);
  for (const side of [-1, 1]) {
    draw(hubA.copy(pivot).addScaledVector(axis, side * 0.038), hubB.copy(pivot).addScaledVector(axis, side * 0.07), 0.414, oak);
    centre.copy(pivot).addScaledVector(axis, side * 0.074);
    for (let i = 0; i < 2; i++) {
      radial.copy(left).applyAxisAngle(axis, turn + (i * Math.PI) / 2);
      draw(prev.copy(centre).addScaledVector(radial, -0.16), next.copy(centre).addScaledVector(radial, 0.16), 0.037, bronze);
    }
  }
  draw(hubA.copy(pivot).addScaledVector(axis, -0.104), hubB.copy(pivot).addScaledVector(axis, 0.104), 0.128, iron);
  draw(hubA.copy(pivot).addScaledVector(axis, -0.113), hubB.copy(pivot).addScaledVector(axis, 0.113), 0.078, bronze);
}

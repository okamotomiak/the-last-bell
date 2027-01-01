// A polar visibility mask per shooter. It only reads the blueprint or the
// recorded poses, so it also works while dragging a unit or scrubbing backwards.
import { aabbHalf, boxObb, isTrap, solids, type Blueprint, type OBB, type Q4, type Scenario, type V3 } from '../../sim/model.ts';
import { rot } from '../../sim/math.ts';
import { permanent } from '../../sim/masonry.ts';
import { animal, ring, triggers } from '../../sim/fittings.ts';
import { obscured, LIFE, type Cloud } from '../../sim/smoke.ts';
import { HZ } from '../../sim/tune.ts';
import { alive, frameAt, pose, POSE, type Recording } from '../recording.ts';

type Cover = OBB & { id?: string; floor?: boolean };
export interface Sight { boxes: Cover[]; clouds: Cloud[]; tick: number }
export function cover(s: Scenario, bp: Blueprint, r: Recording | null, tick: number): Sight {
  const boxes: Cover[] = [], clouds: Cloud[] = [];
  for (const t of s.terrain) {
    if (r && s.fixed && !permanent(t)) continue;
    boxes.push({ ...boxObb(t), floor: t.as === 'hill' || t.as === 'court' });
  }
  function body(id: string, kind: string, c: V3, q: Q4, d: V3) {
    const h: V3 = kind === 'log' ? [d[0], d[1]/2, d[0]] : [d[0]/2, d[1]/2, d[2]/2];
    boxes.push({id, c, h, ax: [rot(q,[1,0,0]), rot(q,[0,1,0]), rot(q,[0,0,1])]});
  }
  if (r) {
    const buf = new Float32Array(POSE), fi = frameAt(r,tick);
    for (const b of r.bodies) {
      if (!b || !alive(b,tick) || b.kind === 'unit' || b.kind === 'ladder' || b.kind === 'trap' || b.kind === 'bolt') continue;
      if (pose(r,b.slot,tick,fi,buf)) body(b.id,b.kind,[buf[0],buf[1],buf[2]],[buf[3],buf[4],buf[5],buf[6]], b.dims);
    }
    for (const e of r.events) if (e.cloud && tick >= e.cloud.start && tick < e.cloud.start + LIFE*HZ) clouds.push(e.cloud);
  } else {
    for (const p of bp.pieces) {
      const k = p.gear?.kind;
      if (p.inactive || isTrap(p.kind) || triggers(k) || animal(k) || ring(k)) continue;
      for (const o of solids(p)) boxes.push({...o, id:p.id});
    }
    for (const b of bp.rubble ?? []) body(b.id,b.kind,b.p,b.q,b.dims);
  }
  return {boxes, clouds, tick};
}

// Segment vs oriented box in the box's own frame. A low obstacle can
// hide the ground just behind it while leaving a distant target visible.
export function hitsBox(a: V3, b: V3, o: OBB) {
  let start = 0, end = 1;
  const x = o.c[0]-a[0], y = o.c[1]-a[1], z = o.c[2]-a[2];
  for (let i=0; i<3; i++) {
    const v = o.ax[i], c = x*v[0]+y*v[1]+z*v[2], h = o.h[i];
    const d = (b[0]-a[0])*v[0]+(b[1]-a[1])*v[1]+(b[2]-a[2])*v[2];
    if (Math.abs(d)<1e-7) { if (Math.abs(c)>h) return false; continue; }
    const t = c/d, span = Math.abs(h/d);
    start = Math.max(start,t-span);
    end = Math.min(end,t+span);
    if (start>end) return false;
  }
  return true;
}

const TAU = 2*Math.PI;
export function paintSight(out: Uint8Array, offset: number, angles: number, rows: number,
  f: {x:number; z:number; eye?:number; hi:number; id?:string; elevatedRange?:boolean}, scene: Sight) {
  const from: V3 = [f.x,f.eye ?? 1.47,f.z], to: V3 = [0,0,0];
  // Bin once by azimuth. Each sample then only considers objects in its lane.
  const bins: Cover[][] = Array.from({length:angles},()=>[]);
  const floors: Cover[][] = Array.from({length:angles},()=>[]);
  for (const o of scene.boxes) {
    if (f.id && o.id === f.id) continue;
    const h = aabbHalf(o), x = o.c[0]-f.x, z = o.c[2]-f.z;
    if (!o.floor && o.c[1]+h[1] < Math.min(from[1],1.1)) continue;
    const d = Math.hypot(x,z), radius = Math.hypot(h[0],h[2]);
    if (d-radius>f.hi) continue;
    const mid = Math.atan2(z,x)*angles/TAU, span = d<=radius ? angles/2 : Math.asin(radius/d)*angles/TAU;
    const first = Math.floor(mid-span), last = Math.min(first+angles-1,Math.floor(mid+span));
    for (let i=first; i<=last; i++) {
      const k=(i+angles*2)%angles;
      bins[k].push(o);
      if (o.floor) floors[k].push(o);
    }
  }
  for (let i=0; i<angles; i++) {
    const a = (i+.5)*TAU/angles, dx = Math.cos(a), dz = Math.sin(a);
    for (let j=0; j<rows; j++) {
      const d = (j+.5)*f.hi/rows;
      to[0]=f.x+d*dx; to[2]=f.z+d*dz; to[1]=1.1;
      for (const o of floors[i]) if (Math.abs(to[0]-o.c[0])<=o.h[0] && Math.abs(to[2]-o.c[2])<=o.h[2])
        to[1]=Math.max(to[1],o.c[1]+o.h[1]+1.1);
      let blocked = !!f.elevatedRange && d*d+(from[1]-to[1])**2 > f.hi*f.hi;
      for (const o of bins[i]) if (hitsBox(from,to,o)) { blocked=true; break; }
      if (!blocked && scene.clouds.length) blocked=obscured(scene.clouds,scene.tick,from,to);
      out[offset+j*angles+i] = blocked ? 255 : 0;
    }
  }
}

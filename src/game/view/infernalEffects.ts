// Replay-driven combat marks. Positions come from the same recorded poses as
// the actors, so a pause, a rewind or a skipped frame cannot leave a trail.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ANIM, HZ, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import { BELFRY, CALL, HOOK } from '../../sim/infernalStats.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../recording.ts';
import { Batch } from './batch.ts';
import { linkShape } from './chainArt.ts';
import { HOOK_AWAY } from './infernal/chainFiend.ts';
import type { HostRig } from './infernal.ts';
import { ClipRig } from './infernalPlay.ts';
import { castHook } from './hostMotion.ts';

const { sin, cos, PI, min, max } = Math;
const ease = T.MathUtils.smoothstep;
const Y = new T.Vector3(0,1,0), quarter = new T.Quaternion().setFromAxisAngle(Y,PI/2);
const M = new T.Matrix4(), Q = new T.Quaternion(), R = new T.Quaternion(), scale = new T.Vector3();
const side = new T.Vector3(), next = new T.Vector3(), DOWN = new T.Vector3(0,-1,0);
/** from the hook's shackle to its bend, in the model */
const HOOK_LONG = .6;
const start = new T.Vector3(), end = new T.Vector3(), dir = new T.Vector3(), p = new T.Vector3();
const sampled = new Float32Array(POSE);
const ttl = 5 * HZ;
function flat(color: number, opacity: number) {
  return new T.MeshBasicMaterial({ color, opacity, transparent:true, depthWrite:false, toneMapped:false });
}
function mark(tile: number) {
  const plane = new T.PlaneGeometry(1,1).rotateX(-PI/2), uv = plane.getAttribute('uv');
  for (let i=0; i<uv.count; i++) uv.setXY(i,
    .5*(tile%2) + .004 + .492*uv.getX(i), (tile<2 ? .5 : 0) + .004 + .492*uv.getY(i));
  return plane;
}
function boot() {
  const parts = [
    new T.BoxGeometry(.145,.098,.265).translate(0,.052,.043),
    new T.SphereGeometry(.078,8,4).scale(1,.78,1.36).translate(0,.084,.103),
    new T.CylinderGeometry(.072,.083,.11,8,1,true).translate(0,.128,-.016),
    new T.TorusGeometry(.07,.012,4,8).rotateX(PI/2).translate(0,.18,-.016),
  ];
  const shape = mergeGeometries(parts);
  for(const part of parts) part.dispose();
  return shape;
}
function stamp(batch:Batch, x:number,y:number,z:number, angle:number, width:number, depth=width) {
  batch.put(M.compose(p.set(x,y,z), Q.setFromAxisAngle(Y,angle), scale.set(width,width,depth)));
}
function ground(r:Recording, x:number,z:number, ceiling:number) {
  let y=0;
  for(const {c,h} of r.scenario.terrain) {
    const top=c[1]+h[1];
    if(top>y && top<=ceiling+.1 && Math.abs(c[0]-x)<h[0] && Math.abs(c[2]-z)<h[2]) y=top;
  }
  return y+.045;
}
function bodyAt(r:Recording, id:string, tick:number) {
  const slot=indexOf(r).liveSlot(id,tick);
  if(slot===undefined || !pose(r,slot,tick,frameAt(r,tick),sampled)) return;
  return r.bodies[slot];
}

/** How long a chain that was cut takes to come home, in ticks. */
const LOOSE=54;
export class InfernalEffects {
  private batches:Batch[]=[];
  private atlas?:T.Texture;
  private models:T.Group;
  private gone=false;
  private batch(geo:T.BufferGeometry, mat:T.Material, cap=8) {
    const b=new Batch(geo,{mat,cap,cast:false,receive:false});
    this.batches.push(b);
    return b;
  }
  private marks=[0,1,2,3].map(i=>this.batch(mark(i),flat(0xffffff,[.76,.73,.94,.6][i])));
  private shadow=this.batch(new T.CircleGeometry(1,32).rotateX(-PI/2),flat(0x1b0a09,.52));
  private warning=this.batch(new T.RingGeometry(.925,1,36).rotateX(-PI/2),flat(0xffac42,.95));
  private rings=this.batch(new T.TorusGeometry(.18,.014,4,20).rotateX(PI/2),flat(0xfee5be,.84));
  private sparks=this.batch(new T.IcosahedronGeometry(1),flat(0xffb342,.94),32);
  private smoke=this.batch(new T.IcosahedronGeometry(1,1),flat(0x352925,.22),24);
  private links=this.batch(linkShape.clone(), new T.MeshStandardMaterial({color:0x74675a,metalness:.44,roughness:.48}),96);
  private shoes=this.batch(boot(),new T.MeshStandardMaterial({color:0x382f2d,metalness:.3,roughness:.62}));
  private latch=this.batch(new T.TorusGeometry(.068,.02,5,8).scale(.8,1.4,1),new T.MeshStandardMaterial({color:0xb5762a,metalness:.44,roughness:.55}));
  constructor(group:T.Group, redraw:()=>void) {
    this.models=group;
    for(const b of this.batches) group.add(b.mesh);
    if(typeof window!=='undefined') {
      this.atlas=new T.TextureLoader().load('/actors/infernal/marks.webp', t=>{
        if(this.gone) return;
        t.colorSpace=T.SRGBColorSpace;
        for(const b of this.marks) {
          const mat=b.mesh.material as T.MeshBasicMaterial;
          mat.map=t; mat.needsUpdate=true;
        }
        redraw();
      });
    }
  }
  private mark(tile:number,x:number,y:number,z:number,angle:number,w:number,d=w) {
    if(this.atlas?.image && w>.01) stamp(this.marks[tile],x,y,z,angle,w,d);
  }
  // Only the last five seconds can still have a visible mark. Read the
  // recording in tick order, including when the viewer seeks backwards.
  begin(r:Recording|null, tick:number, log:SimEvent[]) {
    for(const b of this.batches) b.begin();
    if(!r || !log.length) return;
    let a=0,b=log.length;
    while(a<b) {const mid=(a+b)>>>1; if(log[mid].tick<=tick)a=mid+1;else b=mid;}
    for(let i=a-1; i>=0 && tick-log[i].tick<ttl; i--) {
      const e=log[i], age=tick-e.tick, [x,y,z]=e.pos;
      if(e.infernal==='windup' || e.infernal==='throw') {
        const flying=e.infernal==='throw', duration=e.castTicks??BELFRY.windup;
        if(age>=duration)continue;
        const id=flying?e.other:e.id;
        if(!id || (age>5 && (!bodyAt(r,id,tick) || Math.floor(sampled[8]+.001)!==(flying?ANIM.leap:ANIM.throw))))continue;
        const k=age/duration, progress=flying?.56+.44*k:.56*k;
        // The fixed landing point is where the defender needs to move from.
        // During descent the projected shadow expands to fill the gold circle.
        stamp(this.shadow,x,y+.054,z,0,.16+.76*progress**2);
        stamp(this.warning,x,y+.064,z,0,.98);
        stamp(this.warning,x,y+.064,z,0,1.29-.93*progress);
      } else if(e.infernal==='stamp') {
        const size=1.83*(1-ease(age,ttl*.8,ttl));
        this.mark(2,x,y+.06,z,e.tick*.1,size);
        this.embers(x,y,z,age/HZ);
      } else if(e.type==='blast') {
        const floor=y-.6, t=age/HZ, k=1-ease(age,ttl*.85,ttl);
        for(const side of [-1,1]) stamp(this.shoes,x+side*.15,floor+.02,z+.06*side,side*.36,k);
        // The latch tumbles in a short arc, then lies on its side.
        const flight=min(1,t/.88);
        Q.setFromAxisAngle(Y,flight*14).multiply(R.setFromAxisAngle(dir.set(1,0,0),flight*PI*4.5));
        this.latch.put(M.compose(p.set(x+.52*flight,floor+.04+(.64+3.1*flight)*(1-flight),z+.21*flight),Q,scale.setScalar(k)));
        this.embers(x,floor,z,t);
      }
    }
  }
  private embers(x:number,y:number,z:number,t:number) {
    if(t>2.5)return;
    for(let i=0;i<6;i++) {
      const a=i*2.4, k=t-i*.17;
      if(k<0 || k>1.6)continue;
      const size=.18*sin(k*PI/1.6);
      stamp(this.smoke,x+.2*cos(a)+k*.19,y+.14+k*.52,z+.2*sin(a),k,size);
      if(k<.72)stamp(this.sparks,x+.4*k*cos(a),y+.12+1.6*k*(1-k),z+.4*k*sin(a),k,.027*(1-k));
    }
  }
  // Position the hook before the skin and shadow palette is written.
  aim(r:Recording,tick:number,rig:HostRig|ClipRig,world:T.Matrix4,e?:SimEvent) {
    if(e?.infernal==='cut' && rig instanceof ClipRig && tick-e.tick<LOOSE){
      // A dwarf has cut himself loose: the end drops to the ground where he stood and is dragged home.
      const age=(tick-e.tick)/HZ, hook=rig.joints.tooth; if(!hook)return;
      const floor=ground(r,e.pos[0],e.pos[2],e.pos[1])+.07, home=ease(tick-e.tick,14,LOOSE);
      end.set(e.pos[0],max(floor,e.pos[1]+.2-4.9*age*age),e.pos[2]).applyMatrix4(M.copy(world).invert());
      start.setFromMatrixPosition(hook.world); dir.subVectors(end,start); const gap=dir.length(); dir.normalize();
      rig.place('tooth',p.copy(start).addScaledVector(dir,max(0,gap-HOOK_LONG)*(1-home)));
      Q.setFromRotationMatrix(M.extractRotation(hook.parent!.world)).invert().multiply(R.setFromUnitVectors(DOWN,dir));
      hook.q.slerp(Q,1-home);
      return rig.solve();
    }
    if(e?.infernal!=='hook' || !e.other || tick-e.tick>=HOOK.ticks || !bodyAt(r,e.other,tick))return;
    if(rig instanceof ClipRig){
      // Off his hand at .14, in the mark at a third, point first; home in the last eighth.
      const k=(tick-e.tick)/HOOK.ticks, flight=min(1,(k-HOOK_AWAY)/(1/3-HOOK_AWAY)), hook=rig.joints.tooth;
      if(!hook || flight<=0)return;
      const home=ease(k,.88,1), out=(1-(1-flight)**1.6)*(1-home);
      end.fromArray(sampled).applyMatrix4(M.copy(world).invert());
      start.setFromMatrixPosition(hook.world);
      const gap=dir.subVectors(end,start).length();
      if(gap<.001)return;
      dir.divideScalar(gap); side.copy(dir).setY(dir.y+.9*(1-flight)*(1-out)).normalize();
      rig.place('tooth',p.copy(start).addScaledVector(dir,max(0,gap-HOOK_LONG)*out).setY(start.y+dir.y*max(0,gap-HOOK_LONG)*out+.3*sin(PI*out)*(1-home)));
      // its parent's turn undone, then from hanging down to lying along the throw
      Q.setFromRotationMatrix(M.extractRotation(hook.parent!.world)).invert().multiply(R.setFromUnitVectors(DOWN,side));
      hook.q.slerp(Q,ease(flight,0,.3)*(1-home));
      return rig.solve();
    }
    castHook(rig,(tick-e.tick)/HOOK.ticks,end.fromArray(sampled).applyMatrix4(M.copy(world).invert()));
  }
  private chain(k:number) {
    // In flight the chain snakes out behind the hook. Then it comes up taut, hums with the bite, and
    // gives a little between his two hauls.
    const length=dir.subVectors(end,start).length();
    if(length<.04)return;
    dir.divideScalar(length); side.crossVectors(Y,dir).normalize();
    const flight=min(1,max(0,(k-HOOK_AWAY)/(1/3-HOOK_AWAY))), jerk=max(0,k-1/3), n=min(90,Math.ceil(length/.111));
    const loose=flight<1 ? .16*(1-.6*flight)*min(1,length) : 0;
    const sag=flight<1 ? .1*length*flight : length*(.012+.05*(k>.64 && k<.76 ? sin((k-.64)*PI/.12) : 0));
    const hum=.035*sin(jerk*150)*Math.exp(-jerk*22);
    const along=(t:number,out:T.Vector3)=>out.copy(start).addScaledVector(dir,length*t)
      .addScaledVector(side,loose*sin(t*9-k*46)*sin(PI*t)).addScaledVector(Y,-sag*4*t*(1-t)+hum*sin(PI*t));
    scale.set(1.72,1.72,1.72);
    for(let i=0;i<n;i++){
      along(i/n,p); along((i+1)/n,next); next.sub(p).normalize();
      Q.setFromUnitVectors(Y,next);
      this.links.put(M.compose(p,i%2?R.copy(Q).multiply(quarter):Q,scale));
    }
  }
  /** The chain with nobody on it: it hangs from his hand and lies on the ground. */
  private slack(floor:number,down:number) {
    const length=dir.subVectors(end,start).length(), n=min(90,Math.ceil(length/.111)); if(length<.04)return;
    const along=(t:number,out:T.Vector3)=>{out.lerpVectors(start,end,t); out.y=max(min(floor,out.y),out.y-.45*length*down*4*t*(1-t)); return out;};
    scale.set(1.72,1.72,1.72);
    for(let i=0;i<n;i++){
      along(i/n,p); along((i+1)/n,next); next.sub(p).normalize(); Q.setFromUnitVectors(Y,next);
      this.links.put(M.compose(p,i%2?R.copy(Q).multiply(quarter):Q,scale));
    }
  }
  draw(r:Recording, tick:number, b:BodyMeta, code:number, rig:HostRig|ClipRig, world:T.Matrix4, e?:SimEvent) {
    if(code===ANIM.down || tick>=b.died)return;
    const m=world.elements, x=m[12],y=m[13],z=m[14], yaw=Math.atan2(m[8],m[10]);
    const age=e ? tick-e.tick : Infinity;
    if(b.type==='hellhound' && rig.joints.tailEnd){
      p.copy(rig.joints.tailEnd.origin).applyMatrix4(rig.joints.tailEnd.matrix).applyMatrix4(world);
      const angle=yaw+PI;
      this.mark(1,p.x+.25*cos(angle)-.35*sin(angle),ground(r,x,z,y),p.z-.25*sin(angle)-.35*cos(angle),angle,1.34);
    } else if(b.type==='cinderborn' && code===ANIM.wall && rig.joints.wick){
      const wick=rig.joints.wick;
      start.copy(wick.origin).applyMatrix4(wick.matrix).applyMatrix4(world);
      for(let i=0;i<6;i++) {
        const f=(tick*2+i*11)%31/31;
        stamp(this.sparks,start.x+.14*f*sin(i*4),start.y+.32*f,start.z+.1*f*cos(i*4),i,.031*(1-f));
      }
    } else if(b.type==='gargoyle' && (code===ANIM.wall || code===ANIM.roof || code===ANIM.strike)) {
      this.mark(3,x,ground(r,x,z,y),z,yaw,2.7+.42*cos(tick*8/HZ),1.95);
    } else if(e?.infernal==='soul' && age<2*HZ) {
      const k=ease(age,0,15)-ease(age,HZ,2*HZ);
      const [fx,fy,fz]=e.pos;
      const fallen=e.other?bodyAt(r,e.other,e.tick):undefined;
      const foot=fallen?fy-fallen.dims[0]-fallen.dims[1]:ground(r,fx,fz,fy);
      this.mark(0,x+(fx-x)*k-.5, max(0,y+(foot-y)*k)+.05,z+(fz-z)*k,0,k*1.7);
      if(age<HZ && rig.joints.chapel) {
        end.copy(rig.joints.chapel.origin);end.y-=.195;end.applyMatrix4(rig.joints.chapel.matrix).applyMatrix4(world);
        for(let i=0;i<6;i++) {
          const t=ease(age-i*2,0,HZ-10);
          stamp(this.sparks,fx+(end.x-fx)*t,fy+(end.y-fy)*t+.6*sin(t*PI),fz+(end.z-fz)*t,0,.061*sin(t*PI));
        }
      }
    } else if(b.type==='chainFiend' && code===ANIM.pull && rig.joints.tooth && rig.joints.grip && (rig instanceof ClipRig ? e?.infernal==='hook' && age<HOOK.ticks : (rig as HostRig).joints.tooth.offset.lengthSq()>.0001)) {
      start.copy(rig.joints.grip.origin).applyMatrix4(rig.joints.grip.matrix).applyMatrix4(world);
      const hook=rig.joints.tooth;
      end.copy(hook.origin).applyMatrix4(hook.matrix).applyMatrix4(world);
      this.chain(e?.infernal==='hook' ? age/HOOK.ticks : 1);
    } else if(b.type==='chainFiend' && e?.infernal==='cut' && age<LOOSE && rig instanceof ClipRig && rig.joints.tooth && rig.joints.grip) {
      start.copy(rig.joints.grip.origin).applyMatrix4(rig.joints.grip.matrix).applyMatrix4(world);
      end.copy(rig.joints.tooth.origin).applyMatrix4(rig.joints.tooth.matrix).applyMatrix4(world);
      this.slack(ground(r,x,z,y)+.04,min(1,age/12));
    } else if(e?.infernal==='call' && code===ANIM.shoot && age<CALL.ticks && e.other && bodyAt(r,e.other,tick)) {
      const k=age/CALL.ticks;
      for(let i=0;i<3;i++) {
        const t=(2*k+i/3)%1;
        stamp(this.rings,sampled[0],sampled[1]+.77+.2*t,sampled[2],0,1.5*sin(t*PI));
      }
    }
  }
  end(){for(const b of this.batches)b.end();}
  dispose(){
    this.gone=true;
    for(const b of this.batches) {
      this.models.remove(b.mesh);
      (b.mesh.material as T.Material).dispose();
      b.dispose();
    }
    this.atlas?.dispose();
  }
}

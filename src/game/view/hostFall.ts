// Defeats follow the recorded centre of mass. The collider of a hound,
// a winged flier and a man is the same shape, but each comes to rest on
// a different surface. Articulate first, then support the skinned outline.
import * as T from 'three';
import { grounded } from './hostRest.ts';
import { ANIM, HZ, QP, QQ, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import type { InfernalKind } from '../../sim/roster.ts';
import { frameAt, type Recording } from '../recording.ts';
import type { HostRig } from './infernal.ts';
import { sagChain } from './hostMotion.ts';

type Kind=Exclude<InfernalKind,'imp'>;
const {max,min,sin,cos,PI,abs}=Math;
const ease=T.MathUtils.smoothstep;
const sides=[-1,1];
const up=new T.Vector3(0,1,0),axis=new T.Vector3(),prior=new T.Quaternion(),tip=new T.Quaternion();
const at=new T.Vector3(),delta=new T.Vector3();

// Stop on the last living sample, including a leap or a lifted weapon.
// A recoverable fall also needs a stable facing while the capsule rolls.
export class LastStep {
  readonly tick:number;
  private cursor=-1;
  private landed=Infinity;
  start=0;
  yaw=0;
  code:number=ANIM.move;
  k=0;
  speed=0;
  constructor(tick:number){this.tick=tick}
  read(r:Recording,b:BodyMeta,fi:number){
    const frames=r.frames,o=b.slot*STRIDE;
    if(this.cursor<0){
      let i=frameAt(r,this.tick);
      while(i>0 && Math.floor(frames[i].xf[o+8]*2/QS)===ANIM.down)i--;
      this.start=i;
      const f=frames[i],a=f.xf,p=frames[max(0,i-1)];
      if(b.slot<f.n){
        const state=a[o+8]*2/QS;
        this.code=Math.floor(state+.001);this.k=max(0,state-this.code);
        prior.fromArray(a,o+3).normalize();
        this.yaw=2*Math.atan2(prior.y,prior.w);
        if(p.tick<f.tick && b.slot<p.n)
          this.speed=Math.hypot(a[o]-p.xf[o],a[o+2]-p.xf[o+2])*HZ/(QP*(f.tick-p.tick));
      }
      this.cursor=i+1;
    }
    // Detect the first settled contact, not the first horizontal frame:
    // the Gargoyle can still be metres above the ground when it rolls.
    while(this.landed===Infinity && this.cursor<=fi && this.cursor<frames.length){
      const f=frames[this.cursor],p=frames[this.cursor-1],a=f.xf;
      this.cursor++;
      if(b.slot>=f.n || b.slot>=p.n || f.tick<this.tick)continue;
      const upright=1-2*(a[o+3]**2+a[o+5]**2)/(QQ*QQ);
      const dy=(a[o+1]-p.xf[o+1])*HZ/(QP*max(1,f.tick-p.tick));
      if(upright<.19 && dy> -1.72)this.landed=f.tick;
    }
  }
  // The get-up blends height and orientation independently. While a
  // grounded body rises the rotated capsule can briefly dip below the
  // surface. Hold the last nearby contact from the recording in that case.
  risingFloor(r:Recording,b:BodyMeta,fi:number,bottom:number,roll:number){
    const f=r.frames[fi];
    if(roll>.95 || f.tick<=this.landed || b.slot>=f.n)return bottom;
    const o=b.slot*STRIDE, a=f.xf;
    for(let i=fi-1;i>=0 && r.frames[i].tick>=max(this.landed,f.tick-.75*HZ);i--){
      const p=r.frames[i].xf;
      if(abs(a[o]-p[o])+abs(a[o+2]-p[o+2])>.25*QP)break;
      const up=abs(1-2*(p[o+3]**2+p[o+5]**2)/(QQ*QQ));
      if(up<.09){
        const h=p[o+1]/QP-b.dims[0]-up*b.dims[1];
        return max(bottom,min(h,bottom+.17*b.dims[1]));
      }
    }
    return bottom;
  }
  impact(tick:number){return (tick-this.landed)/HZ}
}

// Resting roll axis in actor space. Hounds land on their ribs, smiths on
// the pack, the others at the shoulder or the breast. Keep control with
// the recorded trajectory even when the body falls off a wall.
const axes:Record<Kind,number>={
  hellhound:1.57,cinderborn:.16,chainFiend:.18,gargoyle:.53,succubus:-2.24,
  hellsmith:2.89,infernalGolem:.73,soulReaper:-.11,pitLord:.13,
};

export function fallTransform(kind:Kind,step:LastStep,age:number,impact:number,b:BodyMeta,
  q:T.Quaternion,pos:T.Vector3,recoverable=false) {
  const upright=1-2*(q.x*q.x+q.z*q.z);
  const bottom=pos.y-b.dims[0]-b.dims[1]*abs(upright);
  const tilt=Math.acos(T.MathUtils.clamp(upright,0,1))/(PI*.5);
  const fall=ease(age,0,.24);
  // A body wedged against a wall must not be forced flat through it.
  const rest=recoverable?0:ease(impact,0,.09);
  const load=tilt+(1-tilt)*rest;
  const kick=(ease(impact,0,.077)-ease(impact,.077,.23));
  const angle=axes[kind];
  axis.set(cos(angle),0,sin(angle));
  prior.setFromAxisAngle(up,step.yaw).multiply(tip.setFromAxisAngle(axis,(PI*.5)*load-.071*kick));
  q.slerp(prior,recoverable?ease(tilt,0,.095)*ease(age,0,.12):fall);
  const size=b.dims[0]+b.dims[1];
  pos.add(delta.set(0,-size,0).applyQuaternion(q));
  return {bottom,load};
}

// Draw the last pose into scratch space only during the short transition.
// This is also used on a cold seek with no previously rendered frames.
let held=new Float64Array(0);
export function keepPose(rig:HostRig) {
  if(held.length<rig.order.length*7)held=new Float64Array(rig.order.length*7);
  let n=0;
  for(const {rotation:r,offset:o,scale} of rig.order){
    held[n++]=r.x;held[n++]=r.y;held[n++]=r.z;
    held[n++]=o.x;held[n++]=o.y;held[n++]=o.z;held[n++]=scale;
  }
}
export function blendPose(rig:HostRig,k:number) {
  let n=0;
  for(const j of rig.order){
    const a=j.rotation;
    a.set(a.x+(held[n++]-a.x)*k,a.y+(held[n++]-a.y)*k,a.z+(held[n++]-a.z)*k);
    j.offset.lerp(at.fromArray(held,n),k);
    n+=3;j.scale+=(held[n++]-j.scale)*k;
  }
}

export const DROP_IN=.235;
export function collapse(rig:HostRig,kind:Kind,age:number,roll:number,impact:number,
  seats:number,souls:number,missing:boolean){
  const j=rig.joints;
  const last=1-ease(age,0,DROP_IN);
  if(last===1)return;
  // Preserve the bow of the free links at the instant of interruption.
  // The two end links are constrained to the moving wrists throughout.
  let bowY=0,bowZ=0;
  if(last && kind==='chainFiend'){
    const a=j.link0.offset, b=j.link8.offset, middle=j.link4.offset;
    bowY=middle.y-(a.y+b.y)*.5;
    bowZ=middle.z-(a.z+b.z)*.5;
  }
  if(last)keepPose(rig);
  rig.reset();
  const sink=ease(age,.05,kind==='infernalGolem'?.92:kind==='pitLord'?.73:.37);
  const give=ease(roll,.17,.89);
  const land=ease(impact,0,.23),slack=ease(impact,0,.49);
  const jolt=ease(impact,0,.072)-ease(impact,.072,.26);
  const catchWeight=sink*(1-give);
  const flinch=ease(age,0,.13)-ease(age,.13,.39);
  const lag=ease(age,.18,.55)-ease(impact,.08,.47);
  if(j.bell)j.bell.rotation.set(.23*sink-.62*give+.29*slack,.24*flinch,.33*lag);
  switch(kind){
    case 'hellhound':
      // Front paws fold before the hindquarters. Let the jaw, tag and
      // tail keep moving briefly after the ribcage takes the impact.
      j.chest.rotation.set(.31*catchWeight,.16*give,-.14*sink);
      j.head.rotation.set(.28*sink-.14*land,.11+.15*give+.1*slack,.23*flinch-.29*land);
      j.jaw.rotation.x=.28*flinch+.062+.12*jolt;
      j.leash.rotation.set(.71*lag-.28*jolt,.27*give,-.58*slack);
      j.tail.rotation.set(.58*flinch-.37*land,.32*give-.14*slack,-.34*give);
      j.tailEnd.rotation.set(.49*lag-.39*slack,-.4*give+.26*jolt,0);
      for(const s of sides){
        const lead=s<0?1:.61;
        j['hip'+s+'F'].rotation.set(.91*sink*lead-.49*give,0,-.17*give);
        j['knee'+s+'F'].rotation.x=-1.29*sink*lead+.81*slack;
        j['ankle'+s+'F'].rotation.x=.37*sink-.66*land;
        j['hip'+s].rotation.set(-.84*sink+.93*give+.28*s*land,0,-.19*give);
        j['knee'+s].rotation.x=.77*sink-.6*slack;
        j['ankle'+s].rotation.x=-.27*sink+.31*give;
      }
      break;
    case 'gargoyle':
      j.chest.rotation.set(.19*flinch-.21*give,-.24*sink,.08*give);
      j.head.rotation.set(.35*sink-.24*give,.33*land,-.17*slack);
      j.tail.rotation.set(.53*lag-.57*land,.49*sink,.24*lag);
      for(const s of sides){
        const early=s<0?sink:land;
        j['wing'+s].rotation.set(.18*lag,s*(.26+.73*early-.16*slack),
          s*(.49*flinch+.13*lag-.24*early+.09*jolt));
        j['tip'+s].rotation.set(-.25*lag,s*(.36*early+.2*slack),s*(.31*lag-.38*slack));
        j['arm'+s].rotation.set(.29*lag-.063*give,.19*give*s,-s*(.31*early+.31*slack));
        j['elbow'+s].rotation.x=-.48*sink+.58*slack;
        j['hip'+s].rotation.x=.71*lag+.27*s*give;
        j['knee'+s].rotation.x=.45*sink+.38*lag-.36*land;
      }
      break;
    case 'cinderborn':
      j.belly.scale=1+.038*flinch-.112*land+.027*jolt;
      j.chest.rotation.set(.43*catchWeight-.16*land,.13*sink,-.19*flinch);
      j.head.rotation.set(.21*sink-.15*land,-.31*give,.09*lag);
      j.fuse.rotation.set(.15*lag-.47*land,0,.32*give);
      for(const s of sides){
        j['arm'+s].rotation.set(.16*lag,-s*(.48-.26*land),-s*(.72*sink-.37*give+.62*slack));
        j['elbow'+s].rotation.z=s*(.44*sink-.31*slack);
      }
      break;
    case 'succubus':
      j.chest.rotation.set(.33*sink-.45*give,.31*lag-.15*give,-.34*catchWeight);
      j.head.rotation.set(.29*sink-.37*land,.24*lag-.36*give,-.18*give-.27*jolt);
      j.cup.rotation.z=-.4*sink-.96*give-.31*slack;
      for(const s of sides){
        j['arm'+s].rotation.set(s<0?-.78*catchWeight:-.27*lag,.31*s*give,s*(.29*flinch-.42*give));
        j['elbow'+s].rotation.x=-.4*sink+.65*land;
        j['ribbon'+s].rotation.z=s*(.26*lag-.17*slack);
        j['hem'+s].rotation.set(-.21*give,.06*lag,.05*give);
        j['wing'+s].rotation.set(-.31*give,s*(.27-.48*give),-s*(.08+.41*land));
        j['tip'+s].rotation.z=-s*(.24*lag+.61*slack);
      }
      break;
    case 'chainFiend':
      j.chest.rotation.set(.47*catchWeight-.17*give,.39*sink,-.22*catchWeight);
      j.head.rotation.set(.33*sink-.4*land,-.39*give,.19*lag);
      j.cage.rotation.set(-.44*lag-.17*slack,0,.38*catchWeight-.29*land);
      j.arm1.rotation.set(.42*sink-.48*give,-.19*give,.19*lag-.11*land);
      j['arm-1'].rotation.set(-.65*catchWeight,.44*lag,-.36*sink);
      j['elbow-1'].rotation.x=.34*land;
      j.tooth.rotation.set(.28*lag+.37*land,0,.57*slack);
      break;
    case 'infernalGolem':
      j.basket.scale=missing?.001:1;
      for(let i=0;i<3;i++)j['rider'+i].scale=i<seats?1:.001;
      j.chest.rotation.set(.36*catchWeight-.24*give-.11*jolt,.26*sink-.14*land,-.21*catchWeight);
      j.head.rotation.set(.28*sink-.38*give+.15*jolt,-.17*land,.13*slack);
      j.arm1.rotation.set(.18*sink,.23*give,.38*lag-.27*slack);
      j['arm-1'].rotation.set(-.87*catchWeight+.28*land,.37*give,-.18*lag);
      j['elbow-1'].rotation.set(.23*catchWeight+.47*give,.18*lag,.23*land);
      j['wrist-1'].rotation.x=-.46*catchWeight+.24*jolt;
      j.toll.rotation.x=.43*lag-.47*give+.23*jolt;
      break;
    case 'pitLord':
      j.chest.rotation.set(.42*catchWeight-.18*give,-.34*lag+.12*give,.12*catchWeight);
      j.head.rotation.set(.34*sink-.36*land,.43*give,-.19*jolt);
      j.mantle.rotation.y=-.16*sink-.14*slack;
      j['arm-1'].rotation.x=.29*catchWeight+.25*give;
      j['wrist-1'].rotation.set(.42*catchWeight-.33*give,.22*lag,.26*sink);
      j.arm1.rotation.x=-.71*catchWeight+.18*give;
      j.elbow1.rotation.x=-.61*sink+.52*slack;
      for(const s of sides){
        const fold=s>0?give:sink;
        j['wing'+s].rotation.set(.26*lag,s*(.26+.65*fold),s*(.24*flinch-.34*fold));
        j['tip'+s].rotation.set(0,s*.35*slack,s*(.12*lag-.43*slack));
      }
      break;
    case 'soulReaper':
      j.chest.rotation.set(.51*catchWeight-.17*land,.21*lag-.12*sink,.15*lag);
      j.head.rotation.set(.44*sink-.48*give,.45*give,-.13*slack);
      j['arm-1'].rotation.z=.42*sink;
      j['elbow-1'].rotation.x=.43*sink;
      j.chapel.rotation.set(-.54*catchWeight+.49*give,-.49*lag,-.71*sink+.22*jolt);
      j.arm1.rotation.set(.17*lag+.16*land,-.25*catchWeight,.19*sink);
      j.wrist1.rotation.set(.13-.34*give,.36*lag-.12*give,-.26*land);
      j.mantle.rotation.set(.22*lag,.11*give,.12*slack);
      for(let i=0;i<6;i++){
        j['light'+i].scale=j['strip'+i].scale=i<souls?1:.001;
        j['strip'+i].rotation.z=(i%2?1:-1)*.24*lag-.29*give;
      }
      break;
    case 'hellsmith':
      j.chest.rotation.set(-.34*catchWeight+.23*give,-.22*lag,.21*sink);
      j.head.rotation.set(-.26*sink+.57*land,.41*give,.19*jolt);
      j.pack.rotation.x=-.17*lag+.23*jolt;
      j.pack.scale=1-.14*land+.037*jolt;
      j['arm-1'].rotation.set(.29*sink+.16*give,0,-.29*lag);
      j['wrist-1'].rotation.set(-.27*lag,.21*give,-.42*land);
      j.arm1.rotation.set(-.29*catchWeight+.22*land,.17*give,.13*lag);
      j.elbow1.rotation.x=-.38*lag+.41*slack;
      break;
  }
  if(kind!=='hellhound'&&kind!=='gargoyle'){
    const knee=kind==='infernalGolem'?1.17:kind==='soulReaper'?.43:kind==='cinderborn'?.86:1.06;
    for(const s of sides){
      const bend=knee*catchWeight*(s<0?1:.49);
      j['hip'+s].rotation.set(-bend-.15*give+.11*s*slack,0,.11*s*give);
      j['knee'+s].rotation.x=1.68*bend+(.29+s*.14)*give+.18*jolt;
      j['ankle'+s].rotation.x=-.68*bend-.21*slack;
    }
  }
  // Make space for the falling torso. If these long extremities stay
  // straight, a boot or a trailing hem can lever the body back into the air.
  const half=sin(PI*roll);
  if(kind==='infernalGolem'){
    const brace=ease(roll,.11,.51)*(1-land);
    j.arm1.rotation.z+=.23*sin(PI*min(1,age/1.84))*(1-give);
    j['hip-1'].rotation.z-=.35*half*ease(roll,.22,.43);
    j['knee-1'].rotation.x+=.57*half*ease(roll,.18,.39);
    j['arm-1'].rotation.x+=.37*brace-.123*(ease(roll,.225,.42)-ease(roll,.53,.77));
    j['arm-1'].rotation.z+=.12*brace+.43*(ease(roll,.225,.42)-ease(roll,.53,.77));
  }else if(kind==='succubus'){
    for(const s of sides){
      const hem=j['hem'+s].rotation;
      hem.x-=.26*half;hem.y+=.12*half;hem.z+=.39*half;
    }
  }else if(kind==='soulReaper'){
    j['hip-1'].rotation.x+=.28*half;
    j['knee-1'].rotation.x+=.21*half;
  }else if(kind==='pitLord'){
    j['knee-1'].rotation.x+=.23*half;
  }
  const settle=ease(roll,.13,.95);
  for(const [name,x,y,z] of grounded[kind]){
    const a=j[name].rotation;
    a.set(a.x+settle*x,a.y+settle*y,a.z+settle*z);
  }
  if(last)blendPose(rig,last);
  if(kind==='chainFiend')sagChain(j,
    (1-last)*(-.12*sink+.09*slack)+last*bowY,
    (1-last)*(.08*lag-.07*give)+last*bowZ);
}


// A living unit knocked off its feet can roll for several seconds. Follow
// the recorded tilt both ways, raise the head to look for footing and
// return the weight to the legs as soon as the capsule rights itself.
export function braceFall(rig:HostRig,kind:Kind,age:number,roll:number,impact:number,
  seats:number,souls:number,missing:boolean){
  const weight=ease(roll,0,.72);
  if(!weight)return;
  keepPose(rig);
  // The live pose is restored below. Skip collapse's separate death blend.
  collapse(rig,kind,max(DROP_IN,age),roll,impact,seats,souls,missing);
  const j=rig.joints,effort=ease(impact,.12,.51);
  const inhale=sin(age*4.6);
  j.head.rotation.x-=effort*(.22+.071*inhale);
  j.chest.rotation.x-=effort*(.047+.031*inhale);
  if(kind==='hellhound'){
    j['ear-1'].rotation.x+=effort*(.28+.16*sin(age*7));
    j.tailEnd.rotation.y+=effort*(.26*sin(age*4.2));
    j.jaw.rotation.x+=effort*(.072+.043*inhale);
    j['knee1F'].rotation.x-=effort*(.19+.13*inhale);
  }
  blendPose(rig,1-weight);
}

type SupportBox={joint:number,points:number[],box:T.Box3,low:number};

// Keep one index of the geometry per kind. A foot, a wing or the edge
// of a weapon can be the lowest point while the same body rolls over.
export class HostSupport {
  private readonly geo:T.BufferGeometry;
  private readonly plane:Float64Array;
  private readonly groups:SupportBox[];
  constructor(geo:T.BufferGeometry,n:number){
    this.geo=geo;
    this.plane=new Float64Array(n*4);
    const cells=new Map<number,SupportBox>();
    const {position,_bones,_blend}=geo.attributes, p=new T.Vector3();
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);
      // Small cells in normalized model space. A hash collision would
      // only enlarge the box, as each joint still has its own entry.
      const cell=Math.floor(p.x*5)+64*Math.floor(p.y*5)+4096*Math.floor(p.z*5);
      for(let k=0;k<4;k++){
        if(!_blend.getComponent(i,k))continue;
        const joint=_bones.getComponent(i,k),key=cell*n+joint;
        let group=cells.get(key);
        if(!group){
          group={joint,points:[],box:new T.Box3(),low:0};
          cells.set(key,group);
        }
        group.points.push(i);
        group.box.expandByPoint(p);
      }
    }
    this.groups=Array.from(cells.values());
  }

  lowest(rig:HostRig,world:T.Matrix4){
    const a=this.plane,m=world.elements,x=m[1],y=m[5],z=m[9];
    let first=0,lo=Infinity;
    for(let i=0;i<rig.order.length;i++){
      const r=rig.order[i].matrix.elements, j=i*4;
      for(let k=0;k<16;k+=4)a[j+k/4]=x*r[k]+y*r[k+1]+z*r[k+2];
    }
    for(let i=0;i<this.groups.length;i++){
      const group=this.groups[i],{min:l,max:h}=group.box,j=4*group.joint;
      group.low=a[j+3]+a[j]*(a[j]<0?h.x:l.x)
        +a[j+1]*(a[j+1]<0?h.y:l.y)+a[j+2]*(a[j+2]<0?h.z:l.z);
      if(group.low<this.groups[first].low)first=i;
    }
    // Start with the lowest projected box. A weighted average can't
    // undercut its lowest contributor, so skip whole boxes and skin
    // only points that could still lower the support plane.
    const {position,_bones,_blend}=this.geo.attributes;
    for(let i=0;i<this.groups.length;i++){
      const group=this.groups[(first+i)%this.groups.length],n=group.joint*4;
      if(group.low>=lo)continue;
      for(const id of group.points){
        const px=position.getX(id),py=position.getY(id),pz=position.getZ(id);
        const y0=a[n]*px+a[n+1]*py+a[n+2]*pz+a[n+3];
        if(y0>=lo||rig.order[_bones.getX(id)].scale<.01)continue;
        if(_blend.getX(id)===1){lo=y0;continue}
        let h=0;
        for(let k=0;k<4;k++){
          const w=_blend.getComponent(id,k);
          if(!w)continue;
          const b=4*_bones.getComponent(id,k);
          h+=w*(a[b]*px+a[b+1]*py+a[b+2]*pz+a[b+3]);
        }
        lo=min(lo,h);
      }
    }
    return m[13]+lo;
  }
}

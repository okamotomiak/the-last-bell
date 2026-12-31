// Joint-space animation for the nine fitted Host sculpts. Input is the
// recording only. Scrubbing needs neither a spring history nor a second clock.
import * as T from 'three';
import { ANIM, HZ, QS, SAMPLE, STRIDE, type Frame } from '../../sim/tune.ts';
import { INFERNAL_RIDERS } from '../../sim/model.ts';
import type { InfernalKind } from '../../sim/roster.ts';
import type { HostRig } from './infernal.ts';

type Joints = HostRig['joints'];
type Joint = Joints[string];
type Kind = Exclude<InfernalKind, 'imp'>;
const {sin,cos,atan2,acos,hypot,min,max,PI} = Math;
const ease = T.MathUtils.smoothstep;
const sides = [-1,1];
const from = new T.Vector3(), to = new T.Vector3(), point = new T.Vector3(), release = new T.Vector3();
const inverse = new T.Quaternion();

function forward(p:T.Vector3, joint:Joint) {
  return p.sub(joint.origin).applyEuler(joint.rotation).add(joint.origin).add(joint.offset);
}
function local(p:T.Vector3, joint:Joint) {
  return p.sub(joint.offset).sub(joint.origin).applyQuaternion(inverse.setFromEuler(joint.rotation).invert()).add(joint.origin);
}
// Position of the socket in chest space. Both the tether and the passengers
// share this space with the arms and must not inherit their transforms twice.
function socket(p:T.Vector3, socket:Joint, chest:Joint) {
  p.copy(socket.origin);
  for(let j=socket.parent;j && j!==chest;j=j.parent)forward(p,j);
  return p;
}

// Solve the two bone chain in its sagittal plane. Measure from the actual
// sculpt: some feet start ahead of the pelvis, and both hound elbows fold
// the opposite way to the back knees. Level the paws on contact.
function foot(j:Joints, id:string, phase:number, speed:number, step:number, lift:number, fold:number) {
  const hip=j['hip'+id], knee=j['knee'+id], ankle=j['ankle'+id];
  const a=hip.origin,b=knee.origin,c=ankle.origin;
  const upper=hypot(a.y-b.y,b.z-a.z), lower=hypot(b.y-c.y,c.z-b.z);
  const up=atan2(b.z-a.z,a.y-b.y), down=atan2(c.z-b.z,b.y-c.y);
  const free=max(0,-cos(phase))*speed;
  // Traverse the planted half of a step at nearly constant speed. Round off
  // the heel and toe reversals so the ankle never snaps to a new velocity.
  const z=c.z-a.z-Math.asin(.988*sin(phase))/Math.asin(.988)*step*speed;
  const h=max(.02,a.y-c.y+j.base.offset.y-lift*free*free);
  const d=min(upper+lower,max(Math.abs(upper-lower)+.0001,hypot(z,h)));
  const hipFlex=fold*acos(T.MathUtils.clamp((d*d+upper*upper-lower*lower)/(2*d*upper),-1,1));
  const shinFlex=fold*acos(T.MathUtils.clamp((d*d+lower*lower-upper*upper)/(2*d*lower),-1,1));
  const aim=atan2(z,h);
  hip.rotation.x=up-aim-hipFlex;
  knee.rotation.x=down-aim+shinFlex-hip.rotation.x;
  ankle.rotation.x=-hip.rotation.x-knee.rotation.x+.13*free;
  // The reach limit is exact. Take up the last few millimetres at the hip
  // instead of allowing the planted foot to lift on the long side of a step.
  const shortage=max(0,hypot(z,h)-d);
  hip.offset.y=-shortage*cos(aim);
  hip.offset.z=shortage*sin(aim);
}

function tracker(j:Joints,code:number,k:number,t:number,phase:number,walk:number,breath:number,hit:number,dead:boolean){
  const leap=code===ANIM.leap;
  const coil=code===ANIM.cower?ease(k,0,.5):leap?1-ease(k,0,.16):0;
  const reach=leap?sin(PI*k):0;
  const run=leap||coil?0:walk;
  const beat=sin(phase)*run;
  j.base.offset.set(0,-.29*coil-.067*beat*beat-.076*hit,-.125*coil+.19*hit);
  j.base.rotation.x=leap?-.4*cos(PI*k)*reach:0;
  j.chest.rotation.set(.045*breath-.3*coil-.13*beat+.09*hit,.065*beat,0);
  j.head.rotation.set(.032*breath+.12*run+.33*coil-.52*hit-.16*reach,.13*breath-.1*beat,.045*breath);
  j.jaw.rotation.x=.035+.05*breath+.36*reach+.28*hit;
  j.tail.rotation.set(.17*beat+.29*reach-.24*coil,.21*breath+.22*beat,0);
  j.tailEnd.rotation.y=.28*sin(t*3-.7)+.23*run*sin(phase-.65);
  j.leash.rotation.set(-.18*breath-.46*beat-.48*reach+.34*hit,0,.22*beat);
  for(const s of sides){
    const id=String(s),front=id+'F';
    j['ear'+s].rotation.x=-.25*run-.51*reach+.14*coil+s*.07*breath;
    // Offset left and right impacts slightly on both pairs during a bound.
    const offset=phase+s*.55;
    foot(j,id,offset,run,.35,.23,1);
    foot(j,front,offset+PI-.39,run,.39,.24,-1);
    if(leap){
      j['hip'+id].rotation.x+=.76*reach;
      j['knee'+id].rotation.x-=.62*reach;
      j['hip'+front].rotation.x-=1.17*reach;
      j['knee'+front].rotation.x+=.28*reach;
      j['ankle'+front].rotation.x+=.49*reach;
    }
    if(dead)j['hip'+front].rotation.z=s*.27;
  }
}

function winch(j:Joints,code:number,k:number,t:number,swing:number,lift:number,hit:number){
  const cast=code===ANIM.pull;
  const shoot=cast?ease(k,.05,.3)-ease(k,.42,.85):0;
  const brace=cast?ease(k,0,.32)-ease(k,.79,1):0;
  const reel=cast?sin(PI*k*5)*brace:0;
  j.chest.rotation.x+=.2*shoot-.27*brace;
  j.chest.rotation.y+=.29*brace-.51*shoot;
  j.arm1.rotation.x-=1.04*shoot+.33*brace+.85*lift+.65*hit;
  j.arm1.rotation.y-=.38*shoot;
  j.elbow1.rotation.x+=.23*shoot-.4*lift;
  j['arm-1'].rotation.x+=.2*reel-.34*brace-.15*lift;
  j['elbow-1'].rotation.x-=.22*brace+.19*reel;
  j.cage.rotation.z=.19*swing+.23*brace+.05*sin(4*t);
  j.cage.rotation.x=-j.chest.rotation.x+.11*swing;
  j.tooth.rotation.x=-.44*j.arm1.rotation.x+.19*swing+.24*lift;
  j.drum.rotation.z=.075*reel;
  const a=socket(from,j.feed,j.chest).sub(j.feed.origin);
  const b=socket(to,j.grip,j.chest).sub(j.grip.origin);
  for(let i=0;i<=8;i++){
    const link=j['link'+i], u=i/8;
    link.offset.lerpVectors(a,b,u);
    // Take up slack in the hanging loop as its end pays out.
    const free=sin(u*PI);
    link.offset.y+=free*(.2*brace+.11*shoot+.023*reel);
    link.offset.z+=free*(.07+.053*swing+.055*brace);
  }
}

const downAxis=new T.Vector3(0,-1,0);
const castRotation=new T.Quaternion();
function parentSpace(p:T.Vector3, joint:Joint) {
  if(joint.parent)parentSpace(p,joint.parent);
  local(p,joint);
}

// The barbed hook is a rigid part of the sculpt. Aim its own joint from
// the wrist so it can fly out, follow a moving guard and wind back in.
// The target is in actor space. Leave room for the curl to catch the chest.
export function castHook(rig: HostRig, k:number, target:T.Vector3) {
  const hook=rig.joints.tooth;
  const extension=ease(k,0,1/3)*(1-ease(k,.88,1));
  if(!extension)return;
  point.copy(target);
  point.y+=.32*sin(PI*extension)/extension;
  parentSpace(point,hook.parent!);
  point.sub(hook.origin);
  const length=point.length();
  if(length<.001)return;
  point.divideScalar(length);
  hook.offset.copy(point).multiplyScalar(max(0,length-.25)*extension);
  castRotation.setFromEuler(hook.rotation).slerp(inverse.setFromUnitVectors(downAxis,point),extension);
  hook.rotation.setFromQuaternion(castRotation);
}

// Four fitted poses for the asymmetric arm, in radians, chest to wrist.
// The last two frames straddle the actual release, so the Imp leaves an
// upward-moving hand and the arm continues through the shot.
const receive = [.046,.103,-.039, -.939,.424,.198, -1.082,.332,.428, .804,-.043,.688];
const dip = [.164,.097,.066, .291,.130,.216, -.373,.110,.210, -.344,.760,-.267];
const toss = [-.06,.21,-.122, .195,.320,.300, -1.162,.462,.812, .374,.351,-.081];
const through = [.124,.193,-.035, -.902,.416,.072, -.619,.346,.591, .436,-.282,.164];
const armBones = ['chest','arm-1','elbow-1','wrist-1'];

function belfry(j:Joints,code:number,k:number,t:number,swing:number,seats:number,missing:boolean,afterThrow:number){
  const cast=code===ANIM.throw && seats>0 && !missing;
  const finish=!missing && code===ANIM.move && afterThrow>=0 && afterThrow<.49;
  j.basket.scale=missing?.001:1;
  j.toll.rotation.z=cast?.85*sin(k*PI*4):.14*swing;
  if(cast||finish){
    const reach=finish?0:ease(k,0,.36);
    const crouch=finish?0:ease(k,.49,.78);
    const push=finish?0:ease(k,.8,1);
    const follow=finish?ease(afterThrow,0,.15):0;
    const rest=finish?ease(afterThrow,.15,.49):1-reach;
    const a=reach-crouch,b=crouch-push,c=finish?1-follow:push,d=follow-rest*(finish?1:0);
    for(let i=0;i<armBones.length;i++){
      const rot=j[armBones[i]].rotation, n=i*3;
      rot.set(rot.x*rest+receive[n]*a+dip[n]*b+toss[n]*c+through[n]*d,
        rot.y*rest+receive[n+1]*a+dip[n+1]*b+toss[n+1]*c+through[n+1]*d,
        rot.z*rest+receive[n+2]*a+dip[n+2]*b+toss[n+2]*c+through[n+2]*d);
    }
    j.arm1.rotation.x+=.23*(1-rest);
    j.head.rotation.y-=.21*a+.14*b;
  }
  for(let i=0;i<INFERNAL_RIDERS;i++){
    const seat=j['rider'+i];
    if(i>=seats){ seat.scale=.001;continue; }
    if(cast && i===seats-1){
      const take=ease(k,.235,.455), launch=ease(k,.93,1);
      const palm=socket(point,j.palm,j.chest);
      // Match the real capsule launch in throwImp(), including the rider's
      // foot offset. Undo the two parent transforms just once.
      release.set(-.8/2.35,(3.6-.55)/2.35,1.1/2.35);
      local(local(release,j.base),j.chest);
      seat.offset.copy(palm.lerp(release,launch)).sub(seat.origin).multiplyScalar(take);
      seat.offset.y+=.26*sin(take*PI);
      seat.offset.z+=.21*sin(take*PI);
      seat.rotation.x=-.17*(ease(k,.48,.74)-ease(k,.76,1))+.16*sin(take*PI);
    }else seat.rotation.z=.05*sin(4*t+i);
  }
}

const strideLength:Record<Kind,number>={
  hellhound:.37,cinderborn:.21,chainFiend:.29,gargoyle:.23,succubus:.196,
  hellsmith:.20,infernalGolem:.19,soulReaper:.09,pitLord:.235,
};

// One ground contact covers two step amplitudes. Cinderborn bounds between
// contacts on short legs. The Reaper floats and the Imp has its own gait.
export function hostPhase(kind:InfernalKind, distance:number) {
  if(kind==='imp'||kind==='soulReaper')return distance*4.18;
  if(kind==='cinderborn')return distance*4.72;
  return distance*PI/(2*strideLength[kind]);
}

// A victim falling or leaving reach can cancel the simulation's attack on
// the impact tick. Recover from its last sampled pose, including on a seek.
// Never extend damage, play another strike or read an upcoming frame.
export interface StrikeRelease { phase:number; weight:number }
export function swingRelease(frames:Frame[],slot:number,fi:number,tick:number):StrikeRelease|undefined {
  if(slot<0 || !frames[fi])return;
  const duration=.28*HZ;
  for(let i=fi;i>=0;i--) {
    const f=frames[i],age=tick-f.tick-SAMPLE*.5;
    if(slot>=f.n || age>=duration)return;
    const value=f.xf[slot*STRIDE+8]*2/QS, code=Math.floor(value+.001);
    if(code===ANIM.move)continue;
    if(code===ANIM.strike && value-code>.01 && value-code<.98)
      return {phase:value-code,weight:1-ease(age,0,duration)};
    return;
  }
}

export function poseSculpt(rig:HostRig,kind:Kind,code:number,k:number,t:number,phase:number,
  speed:number,seats:number,souls:number,missing:boolean,corpse:boolean,afterThrow:number,releaseStrike?:StrikeRelease) {
  const j=rig.joints, dead=code===ANIM.down||corpse;
  if(dead){t=0;code=ANIM.down;k=0}
  const flying=kind==='gargoyle' && (code===ANIM.wall||code===ANIM.roof||code===ANIM.strike||code===ANIM.work);
  const low=code===ANIM.crawl;
  const strike=code===ANIM.strike||code===ANIM.repair||code===ANIM.sweep||code===ANIM.capture;
  // Units.swing applies its hit at .55. Avoid hitting twice as the pose wraps.
  const unwind=code===ANIM.move?releaseStrike:undefined;
  const force=strike?1:unwind?.weight??0, progress=unwind?.phase??k;
  const lift=force*(ease(progress,0,.34)-ease(progress,.36,.55));
  const hit=force*(ease(progress,.36,.55)-ease(progress,.62,.98));
  const walk=dead||flying?0:min(1,speed*1.28);
  const breath=dead?0:sin(t*2.82);
  const swing=sin(phase)*walk;
  if(kind==='hellhound'){
    tracker(j,code,k,t,phase,walk,breath,hit,dead);
    return;
  }
  const reaper=kind==='soulReaper', heavy=kind==='infernalGolem';
  const call=kind==='succubus' && code===ANIM.shoot?sin(PI*k):0;
  const burn=kind==='cinderborn' && code===ANIM.wall?k:0;
  const crouch=code===ANIM.cower?.19:code===ANIM.pull?.088*sin(PI*k):0;
  const bob=walk*(.008+.042*sin(phase)**2);
  j.base.offset.set(.035*swing,reaper?.066+.051*breath:-bob-.064*hit-crouch,.097*hit-.052*lift);
  j.chest.rotation.set(.022*breath+.055*walk+.23*hit-.135*lift,
    .09*swing+.34*(hit-lift),.036*swing);
  j.head.rotation.set(-.036*breath-.063*walk-.13*hit,.09*breath-.081*swing-.24*(hit-lift),.024*breath);
  if(j.bell)j.bell.rotation.set(.18*swing-.16*hit,.08*breath,.095*swing);
  if(j.mantle)j.mantle.rotation.x=.048*breath+.16*walk;
  const tempo=kind==='gargoyle'?t*8.8:t*3;
  for(const s of sides) {
    const id=String(s),hip=j['hip'+id],knee=j['knee'+id],arm=j['arm'+id],elbow=j['elbow'+id],wrist=j['wrist'+id];
    const step=s*swing;
    if(flying){
      hip.rotation.x=.56-.37*hit+.095*s*sin(tempo);
      knee.rotation.x=.58-.32*hit;
    } else if(low){
      hip.rotation.x=-1.08+.43*step; knee.rotation.x=1.46-.46*step;
    } else if(reaper){
      hip.rotation.x=.115*step;knee.rotation.x=.084*max(0,-step);
    } else {
      foot(j,id,phase+(s<0?PI:0),walk,strideLength[kind],heavy?.125:.155,1);
    }
    arm.rotation.set(-.24*step-.041*walk,.037*breath*s,.04*s*breath);
    elbow.rotation.x=-.072*walk-.034*breath;
    if(j['wing'+id]){
      const wing=j['wing'+id],tip=j['tip'+id];
      const dive=code===ANIM.roof;
      wing.rotation.y=s*(dead?.84:flying?(dive?.79:.29)+.18*sin(tempo):.106+.068*breath);
      wing.rotation.z=s*(flying?(dive?.14:.53)*cos(tempo):.051*breath);
      tip.rotation.z=s*(flying?.30*cos(tempo-.96):.068*sin(tempo-.89));
      tip.rotation.y=s*(flying?.18*sin(tempo-.5):.04*breath);
    }
    switch(kind) {
      case 'gargoyle':
        arm.rotation.x-=.41*lift+.77*hit;
        arm.rotation.z+=s*(flying?.18-.52*hit:-.23);
        elbow.rotation.x-=.75*hit+.34*lift;
        wrist.rotation.x=.37*hit;
        break;
      case 'cinderborn':
        arm.rotation.z+=s*(-.48+.13*step+.58*burn+.074*breath);
        arm.rotation.y-=s*(.48+.48*burn+.06*step);
        elbow.rotation.z+=s*(.32+.23*burn);
        break;
      case 'chainFiend':
        arm.rotation.x*=.54;
        break;
      case 'succubus':
        arm.rotation.x*=.21;
        j['ribbon'+s].rotation.z=s*(.06*breath+.17*call);
        j['hem'+s].rotation.x=.077*walk+.025*sin(t*3+s);
        if(s<0){
          arm.rotation.y=.64*call+.43*hit;
          arm.rotation.z=.135-.28*lift-.14*call;
          elbow.rotation.y=.39*call;
          j.glove.rotation.z=.6*call*sin(PI*k*3);
        } else {
          arm.rotation.z+=.27*call;
          j.cup.rotation.z=-arm.rotation.z-j.chest.rotation.z;
          j.cup.rotation.x=-arm.rotation.x-elbow.rotation.x-j.chest.rotation.x;
        }
        break;
      case 'hellsmith':
        if(s<0){
          arm.rotation.x-=1.07*lift-.22*hit;
          arm.rotation.y+=.51*hit;
          elbow.rotation.x-=.59*lift-.38*hit;
          wrist.rotation.x=-.25*lift+.68*hit;
        }else arm.rotation.x-=.29*lift;
        break;
      case 'infernalGolem':
        arm.rotation.x*=.55;
        if(s<0){
          arm.rotation.x-=1.88*lift+.28*hit;
          arm.rotation.y+=.62*hit;
          elbow.rotation.x-=.55*lift;
        }else arm.rotation.x-=.25*lift+.39*hit;
        break;
      case 'soulReaper':
        arm.rotation.x*=.29;
        if(s>0) {
          // The blade curves back across the hood. Roll the shaft in the
          // hand to bring the tip forward and down past a fallen fighter.
          arm.rotation.x+=.031*hit-.42*lift;
          arm.rotation.y-=.038*hit;
          arm.rotation.z-=.092*hit;
          elbow.rotation.x-=.22*lift+.042*hit;
          elbow.rotation.y=.25*hit;
          wrist.rotation.set(.1+.31*lift+.361*hit,1.893*hit-.67*lift,.32*lift);
        }
        break;
      case 'pitLord':
        arm.rotation.x*=.35;
        if(s<0){
          // Carry the broad axe edge below shoulder height. The bottom
          // of the long haft clears the trunk on the backswing.
          arm.rotation.x+=.124*hit-.81*lift-.16*walk;
          arm.rotation.y+=.764*hit;
          arm.rotation.z+=.034*hit;
          elbow.rotation.set(elbow.rotation.x+.144*hit-.53*lift,.315*hit,-.096*hit);
          wrist.rotation.set(.12+.71*lift+1.723*hit,-.121*hit,.853*hit-.22*lift);
        }else arm.rotation.x-=.56*lift;
        break;
    }
    if(low||code===ANIM.climb)arm.rotation.x=-1.36+.48*step;
    if(dead)arm.rotation.set(-.23,0,s*.42);
  }
  if(low){j.base.offset.y=-.44;j.base.rotation.x=1.1;j.head.rotation.x=-.64}
  if(dead){j.chest.rotation.set(.18,.09,.07);j.head.rotation.x=.21}
  switch(kind) {
    case 'gargoyle':
      if(flying)j.base.rotation.x=code===ANIM.roof?.77:.34-.21*hit;
      j.tail.rotation.y=.25*breath+.13*swing;
      break;
    case 'cinderborn':
      j.belly.scale=1+.025*breath+.15*burn+.036*sin(burn*PI*8);
      j.fuse.scale=1-.95*burn;
      j.chest.rotation.x+=.34*ease(burn,.5,.91);
      break;
    case 'succubus':
      j.chest.rotation.y+=.21*call;
      j.head.rotation.z+=.18*call;
      break;
    case 'chainFiend':
      winch(j,code,k,t,swing,lift,hit);
      break;
    case 'hellsmith':
      j.pack.scale=1-.117*lift+.055*hit;
      j.grate.scale=1+.05*lift;
      break;
    case 'infernalGolem':
      belfry(j,code,k,t,swing,seats,missing,afterThrow);
      break;
    case 'soulReaper':
      j.chest.rotation.x+=.28*hit;
      j.chest.rotation.y+=.65*lift-.831*hit;
      j.chest.rotation.z-=.034*hit;
      j.chapel.rotation.x=.14*breath+.18*swing-j['arm-1'].rotation.x-j.chest.rotation.x;
      j.chapel.rotation.z=.19*sin(t*3.4)+.12*swing;
      for(let i=0;i<6;i++){
        j['light'+i].scale=j['strip'+i].scale=i<souls?1:.001;
        j['strip'+i].rotation.z=.21*sin(t*4+i);
      }
      break;
    case 'pitLord':
      j.chest.rotation.x+=.145*hit;
      j.chest.rotation.y+=.109*hit;
      j.chest.rotation.z+=.021*hit;
      j.office.rotation.x=.09*lift-.12*hit;
      break;
  }
}

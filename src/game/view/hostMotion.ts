// Joint-space animation for the nine fitted Host sculpts. Input is the
// recording only. Scrubbing needs neither a spring history nor a second clock.
import * as T from 'three';
import { reap } from './hostBlows.ts';
import { ANIM, HZ, QP, QQ, QS, SAMPLE, STRIDE, type Frame, type SimEvent } from '../../sim/tune.ts';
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

// Inverse kinematics in the plane of each leg. Both the front elbows and
// rear knees of the hound are measured from its fitted joints. Feet resist
// lateral load transfer too: the planted paw doesn't track the shoulder.
function plant(j:Joints,id:string,travel:number,height:number,angle:number,fold:number){
  const hip=j['hip'+id], knee=j['knee'+id], ankle=j['ankle'+id];
  const a=hip.origin,b=knee.origin,c=ankle.origin;
  const upper=hypot(a.y-b.y,b.z-a.z), lower=hypot(b.y-c.y,c.z-b.z);
  const up=atan2(b.z-a.z,a.y-b.y), down=atan2(c.z-b.z,b.y-c.y);
  const z=c.z-a.z+travel-j.base.offset.z;
  const h=max(.02,a.y-c.y+j.base.offset.y-height);
  const d=min(upper+lower,max(Math.abs(upper-lower)+.0001,hypot(z,h)));
  const hipFlex=fold*acos(T.MathUtils.clamp((d*d+upper*upper-lower*lower)/(2*d*upper),-1,1));
  const shinFlex=fold*acos(T.MathUtils.clamp((d*d+lower*lower-upper*upper)/(2*d*lower),-1,1));
  const aim=atan2(z,h);
  hip.rotation.x=up-aim-hipFlex;
  knee.rotation.x=down-aim+shinFlex-hip.rotation.x;
  hip.rotation.z=-atan2(j.base.offset.x,max(.24,h));
  // Cancel the full hip and knee orientation, including the sideways
  // lean. Subtracting Euler components made the Golem tip through a
  // planted heel during its throwing crouch.
  inverse.setFromEuler(hip.rotation).multiply(castRotation.setFromEuler(knee.rotation)).invert();
  ankle.rotation.setFromQuaternion(inverse.multiply(castRotation.setFromAxisAngle(toeAxis,angle)));
  // Finish the weight transfer at the hip socket. When out of reach keep
  // the leg straight and let the pelvis give before the foot leaves ground.
  // A counterstep can replant this foot after the walking pose.
  hip.offset.setScalar(0);
  forward(forward(point.copy(c),knee),hip);
  hip.offset.copy(c).sub(point).sub(j.base.offset);
  hip.offset.y+=height;hip.offset.z+=travel;
}

function foot(j:Joints,id:string,phase:number,walk:number,step:number,lift:number,blend=1,z=0,y=0){
  const free=max(0,-cos(phase))*walk;
  const travel=-Math.asin(.988*sin(phase))/Math.asin(.988)*step*walk;
  // Raise the heel before swinging the toe up for the next contact.
  plant(j,id,z+blend*travel,y+blend*lift*free*free,-y+blend*(.083+.21*sin(phase))*free*free,1);
}

// Same four beats as a chasing Warg. Each paw has a short stance, a
// tucked recovery, then a reach just before touchdown. The rear legs
// recover towards the belly while the front legs sweep backwards.
function bound(j:Joints,id:string,u:number,speed:number,front:boolean){
  u-=Math.floor(u);
  const step=front?.445:.406;
  const stance=step*houndCadence/PI,free=max(0,(u-stance)/(1-stance));
  const swing=sin(free*PI);
  const travel=(u<stance?1-2*u/stance:-cos(free*PI)) * step;
  const gather=front?-.14:.29;
  const height=(front?.32:.39)*swing*swing;
  const angle=swing*(front?.51:.18)+.26*sin(2*PI*free);
  plant(j,id,speed*(travel+gather*swing),speed*height,speed*angle,front?-1:1);
}

function tracker(j:Joints,code:number,k:number,t:number,phase:number,walk:number,breath:number,force:number,progress:number){
  const leap=code===ANIM.leap;
  const coil=code===ANIM.cower?ease(k,0,.78):leap?1-ease(k,0,.18):0;
  const reach=leap?ease(k,0,.32)-ease(k,.71,.99):0;
  const land=leap?ease(k,.57,.9)-ease(k,.9,1):0;
  const run=leap?0:code===ANIM.cower?walk*(1-ease(k,0,.17)):walk;
  const beat=sin(phase-.49)*run, gather=cos(phase-.34)*run;
  const stalk=force*(ease(progress,0,.33)-ease(progress,.33,.51));
  const bite=force*(ease(progress,.32,.54)-ease(progress,.59,.87));
  const tug=force*(ease(progress,.53,.72)-ease(progress,.72,.99));
  const gape=force*(ease(progress,.2,.46)-ease(progress,.51,.605));
  const lower=run*(.02+.081*cos(2*phase-.34));
  j.base.offset.set(.036*beat,-.31*coil-.074*stalk-.086*bite-.043*tug-lower,-.16*coil-.096*stalk+.185*bite-.096*tug);
  j.base.rotation.x=leap?-.37*cos(PI*k)*reach:0;
  j.chest.rotation.set(.038*breath-.26*coil-.145*beat+.2*stalk-.11*bite+.09*tug+.14*land,
    .054*gather-.12*stalk+.16*bite-.18*tug,.04*gather);
  j.head.rotation.set(.032*breath+.084*run+.24*coil-.22*stalk-.17*bite+.24*tug-.16*reach,
    .068*breath-.073*gather+.16*stalk-.18*bite+.38*tug,.045*breath+.27*tug);
  j.head.offset.z=.097*bite;
  j.jaw.rotation.x=.046+.029*breath+.082*run+.45*reach+.49*gape-.026*tug;
  j.tail.rotation.set(.34*gather+.29*reach-.24*coil-.13*tug,.12*breath+.14*beat+.18*tug,0);
  j.tailEnd.rotation.set(.21*run*cos(phase-1.11),.22*sin(t*3-.7)+.19*run*sin(phase-.65),0);
  j.leash.rotation.set(-.14*breath-.41*beat-.55*reach+.27*land-.48*bite+.39*tug,.16*tug,.22*beat-.11*tug);
  for(const s of sides){
    const id=String(s),front=id+'F';
    j['ear'+s].rotation.x=-.28*run-.51*reach+.14*coil+s*.07*breath-.36*tug;
    const cycle=phase/(2*PI)+s*.066;
    bound(j,id,cycle,run,false);
    bound(j,front,cycle-.49,run,true);
    if(leap){
      const kick=reach*(.98-.58*ease(k,.45,.87));
      j['hip'+id].rotation.x+=kick;
      j['knee'+id].rotation.x-=.77*kick;
      j['ankle'+id].rotation.x+=.26*kick;
      j['hip'+front].rotation.x-=(.97+s*.055)*reach+.24*land;
      j['knee'+front].rotation.x+=.25*reach+.19*land;
      j['ankle'+front].rotation.x+=.46*reach+.2*land;
    }
  }
}


function winch(j:Joints,code:number,k:number,t:number,swing:number,lift:number,hit:number){
  const cast=code===ANIM.pull;
  const draw=cast?ease(k,0,.123)-ease(k,.124,.3):0;
  const shoot=cast?ease(k,.105,.31)-ease(k,.39,.63):0;
  const brace=cast?ease(k,.29,.56)-ease(k,.8,1):0;
  const reel=cast?sin(PI*(k-.365)*5)*brace:0;
  const check=cast?sin(PI*(k-.34)*10)*brace:0;
  j.chest.rotation.x+=-.16*draw+.22*shoot-.33*brace+.067*check;
  j.chest.rotation.y+=-.22*draw+.46*brace-.39*shoot+.17*reel;
  j.head.rotation.x-=.62*j.chest.rotation.x;
  j.head.rotation.y-=.5*j.chest.rotation.y;
  j.arm1.rotation.x+=.17*draw-1.16*shoot-.39*brace-.17*reel-.85*lift-.65*hit;
  j.arm1.rotation.y-=.49*shoot-.27*brace;
  j.arm1.rotation.z+=.123*(1-shoot);
  j.elbow1.rotation.x+=.28*shoot-.4*lift-.31*brace+.24*reel;
  j.wrist1.rotation.y=.19*draw-.17*shoot+.2*reel;
  j['arm-1'].rotation.x+=.34*reel-.61*brace-.15*lift-.27*draw;
  j['arm-1'].rotation.y=.33*brace+.14*reel;
  j['elbow-1'].rotation.x-=.25*brace+.22*reel;
  j.cage.rotation.z=.19*swing+.29*brace+.05*sin(4*t)-.24*shoot;
  j.cage.rotation.x=-j.chest.rotation.x+.11*swing+.18*reel;
  j.tooth.rotation.x=-.44*j.arm1.rotation.x+.19*swing+.24*lift;
  j.drum.rotation.z=.23*reel-.15*shoot;
  sagChain(j,.23*brace+.17*shoot+.046*reel,.07+.053*swing+.055*brace);
}

export function sagChain(j:Joints,up:number,out:number){
  const a=socket(from,j.feed,j.chest).sub(j.feed.origin);
  const b=socket(to,j.grip,j.chest).sub(j.grip.origin);
  for(let i=0;i<=8;i++){
    const link=j['link'+i], u=i/8;
    link.offset.lerpVectors(a,b,u);
    // Take up slack in the hanging loop as its end pays out.
    const free=sin(u*PI);
    link.offset.y+=free*up;
    link.offset.z+=free*out;
  }
}


const toeAxis=new T.Vector3(1,0,0),downAxis=new T.Vector3(0,-1,0);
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

// Action codes switch at the midpoint of the recorded samples. The belfry
// event has the exact (often intermediate) release tick. Stay with the palm
// through the last half sample, but never extend an interrupted windup.
export function windupPhase(event:SimEvent|undefined, tick:number, code:number){
  if(event?.infernal!=='windup' || !event.castTicks)return;
  const elapsed=tick-event.tick, left=event.castTicks-elapsed;
  if(elapsed<0 || left<=0 || (code!==ANIM.throw && (code!==ANIM.move || left>SAMPLE*.5)))return;
  return elapsed/event.castTicks;
}

function belfry(j:Joints,code:number,k:number,t:number,swing:number,seats:number,missing:boolean,afterThrow:number,phase:number,walk:number){
  const finish=!missing && (code===ANIM.move || code===ANIM.throw) && afterThrow>=0 && afterThrow<.49;
  const cast=!finish && code===ANIM.throw && seats>0 && !missing;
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
    j.arm1.rotation.x+=.061*(1-rest);
    j.arm1.rotation.z+=.157*(1-rest);
    j.head.rotation.y-=.21*a+.14*b;
    loadThrow(j,k,afterThrow,cast,phase,walk,rest);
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

const houndCadence=1.655;
const strideLength:Record<Kind,number>={
  hellhound:.47,cinderborn:.308,chainFiend:.29,gargoyle:.23,succubus:.23,
  hellsmith:.216,infernalGolem:.236,soulReaper:.09,pitLord:.27,
};

// One ground contact covers two step amplitudes. The Hellhound bounds
// between staggered pairs of feet. The Reaper never touches the ground.
export function hostPhase(kind:InfernalKind, distance:number) {
  if(kind==='imp'||kind==='soulReaper')return distance*4.18;
  if(kind==='hellhound')return distance*houndCadence;
  return distance*PI/(2*strideLength[kind]);
}

// Flight uses distance thresholds, not the melee clock. The .55 held by
// rake() covers the entire approach to contact. Time the talons from the
// most recent contiguous approach and carry the flare into the climb.
export function rakeAge(frames:Frame[],slot:number,fi:number,tick:number){
  const key=slot*STRIDE+8;
  let start=Infinity;
  for(let i=fi;i>=0 && tick-frames[i].tick<=HZ*.72;i--){
    const f=frames[i];
    if(slot>=f.n)break;
    const code=Math.floor(f.xf[key]*2/QS);
    if(code===ANIM.strike){
      // A grounded swipe uses the ordinary changing melee phase.
      if(f.xf[key]!==Math.round((ANIM.strike+.55)*QS/2))return Infinity;
      start=f.tick;
    }else if(start!==Infinity || code!==ANIM.wall || tick-f.tick>HZ*.65)break;
  }
  return start===Infinity?Infinity:max(0,(tick-start+SAMPLE*.5)/HZ);
}

function gargoyle(j:Joints,code:number,t:number,age:number,walk:number,swing:number,lift:number,hit:number){
  const diving=code===ANIM.roof, taking=code===ANIM.strike && age!==Infinity;
  const airborne=diving||taking||code===ANIM.wall||code===ANIM.work;
  const rake=age===Infinity?0:ease(age,.019,.212)-ease(age,.304,.585);
  const flare=age===Infinity?0:ease(age,0,.235)-ease(age,.29,.6);
  const gather=age===Infinity?0:ease(age,.20,.32)-ease(age,.34,.64);
  const stroke=t*9.45;
  // Quick power stroke and a longer recovery. The outer wing folds on
  // recovery, then opens before the wrist takes the weight of the air.
  const beat=stroke+.26*sin(stroke-.65);
  const flap=sin(beat), flex=sin(beat-1.04);
  const chase=age===Infinity?(diving?1:0):1-ease(age,.22,.50);
  const drive=(1-flare)*(1-.32*chase);
  if(airborne){
    j.base.rotation.x=.36+.39*chase-.53*flare-.12*gather+.064*flap*drive;
    j.base.rotation.z=.09*sin(t*3)*(1-flare)-.18*rake;
    // The flight controller peels away while the centre is still above
    // the victim. Finish the stoop through the talons, then sweep clear.
    const stoop=age===Infinity?0:ease(age,0,.18)-ease(age,.338,.607);
    j.base.offset.y=.061*cos(beat)*drive-.74*stoop+.042*gather;
    j.chest.rotation.set(-.07*flap*drive+.19*rake,-.22*rake,.078*rake);
    j.head.rotation.set(-.23*chase+.24*rake-.084*flap,.14*rake,-.11*rake);
  }
  j.tail.rotation.set(.32*drive*flex-.36*flare,.17*sin(t*3)+.19*swing+.22*rake,0);
  j.bell.rotation.x-=.48*flare-.15*drive*flex;
  for(const s of sides){
    const wing=j['wing'+s],tip=j['tip'+s],arm=j['arm'+s],elbow=j['elbow'+s];
    if(airborne){
      const claw=s>0?rake:gather*.31+rake*.65;
      wing.rotation.set(-.16*drive*flex,s*(.34+.31*chase+.23*cos(beat)*drive-.48*flare),
        s*(.68*flap*drive+.21*flare-.11*chase)+.08*rake);
      tip.rotation.set(.28*flex*drive,s*(.24*cos(beat-.69)*drive+.31*chase-.34*flare),
        s*(.43*flex*drive-.22*flare+.12*gather));
      j['hip'+s].rotation.x=.52+.09*s*flap-.953*claw;
      j['hip'+s].rotation.z=-s*.415*claw;
      j['knee'+s].rotation.x=.89-.91*claw;
      j['ankle'+s].rotation.x=.28-.59*claw;
      arm.rotation.set(.31-1.08*claw,-s*(.17+.67*claw),s*(.16-.58*claw));
      elbow.rotation.set(-.51+.37*claw,0,s*.26*gather);
      j['wrist'+s].rotation.x=.6*claw-.25*gather;
    }else{
      arm.rotation.x-=.54*lift+.81*hit+.13*walk;
      arm.rotation.z-=s*.29;
      elbow.rotation.x-=.63*hit+.35*lift;
      j['wrist'+s].rotation.x=.37*hit;
      wing.rotation.y=s*(.93+.09*walk+.086*flap-.37*lift);
      tip.rotation.y=s*(.37+.07*flex);
    }
  }
}

// The Golem has one free arm, unlike the siege giant with its stone. A
// counterstep, knee dip and torso turn drive the reach of the fitted hand.
// Zero the extra displacement on release so the passenger meets throwImp.
function loadThrow(j:Joints,k:number,after:number,throwing:boolean,phase:number,walk:number,rest:number) {
  const dip=throwing?ease(k,.4,.74)-ease(k,.74,.987):0;
  const coil=throwing?ease(k,.33,.68)-ease(k,.71,.98):0;
  const step=throwing?ease(k,.34,.56)-ease(k,.78,1):0;
  const heel=throwing?sin(PI*ease(k,.34,.56)):0;
  const drive=throwing?ease(k,.65,.91)-ease(k,.91,1):0;
  const recover=!throwing?ease(after,0,.145)-ease(after,.145,.49):0;
  j.base.offset.multiplyScalar(rest).add(point.set(-.079*coil+.058*recover,-.155*dip-.048*recover,-.088*coil+.066*drive+.062*recover));
  j.arm1.rotation.x-=.64*coil+.43*drive;
  j.arm1.rotation.y+=.36*coil-.32*recover;
  j['elbow1'].rotation.x-=.23*step+.38*recover;
  j.wrist1.rotation.z+=.35*coil;
  j.chest.rotation.y-=.45*coil-.15*recover;
  j.chest.rotation.z+=.119*coil-.084*recover;
  j.head.rotation.y+=.41*coil-.13*recover;
  j.head.rotation.x-=.21*dip-.13*recover;
  plantFoot('1',.15*step,.067*heel);
  plantFoot('-1',-.038*step,.049*drive);
  function plantFoot(id:string,z:number,y:number){
    // Let the travelling foot take over gradually as the follow-through ends.
    const angle=phase+(id==='1'?0:PI);
    foot(j,id,angle,walk,strideLength.infernalGolem,.164,rest,z,y);
  }
}

function elevate(j:Joints,k:number,call:number,swing:number,t:number,walk:number,hit:number,lift:number){
  const cast=call*(ease(k,.12,.39)-ease(k,.46,.75));
  const draw=call*(ease(k,.41,.64)-ease(k,.75,1));
  const finger=call*(ease(k,.38,.51)-ease(k,.57,.69)+ease(k,.63,.715)-ease(k,.75,.88));
  const hint=call*(ease(k,0,.17)-ease(k,.18,.34));
  j.chest.rotation.y+=.45*cast-.19*draw;
  j.chest.rotation.x+=.066*cast-.12*draw;
  j.head.rotation.z+=.19*hint-.088*cast+.17*draw;
  j.head.rotation.y-=.32*cast-.19*draw;
  for(const s of sides){
    const arm=j['arm'+s],elbow=j['elbow'+s],tip=j['tip'+s];
    arm.rotation.x*=.23;
    j['ribbon'+s].rotation.z=s*(.035*sin(3*t)+.16*draw-.23*cast-.09*swing);
    j['hem'+s].offset.y=.073*walk+.049*hit+.03*draw+.014;
    j['hem'+s].rotation.x=.089*walk+.052*sin(t*3+s)+.102*swing*s;
    j['hem'+s].rotation.z=.055*swing-.092*draw;
    j['wing'+s].rotation.y=s*(.175+.18*draw-.23*cast+.053*cos(t*3.29));
    j['wing'+s].rotation.z=s*(.027*swing+.09*sin(t*3.29)+.27*cast);
    tip.rotation.z=s*(.086*sin(t*3.29-.83)-.18*draw);
    if(s<0){
      arm.rotation.y+=.81*cast+.32*draw+.48*hit;
      arm.rotation.z=.135-.33*hint-.28*lift-.18*cast+.12*draw;
      elbow.rotation.y=.29*cast+.33*draw;
      elbow.rotation.z=-.57*draw-.33*hint;
      j.glove.rotation.z=.18*cast-.78*finger;
      j.glove.rotation.x=-.27*draw;
    }else{
      arm.rotation.z+=.29*cast+.15*draw;
      // Cancel the full inherited orientation, including the yaw from the
      // hips. A single Euler subtraction would tip the cup on a turn.
      inverse.setFromEuler(j.chest.rotation);
      for(const joint of [arm,elbow,j.wrist1])inverse.multiply(castRotation.setFromEuler(joint.rotation));
      j.cup.rotation.setFromQuaternion(inverse.invert());
    }
  }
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

// Small motion windows, all read from recorded samples. Collisions can
// turn the measured speed from zero to a sprint in a single tick. Ease
// the amount of stride without shifting the distance-based foot phase.
export function gaitSpeed(frames:Frame[],slot:number,fi:number,tick:number) {
  const o=slot*STRIDE;
  let speed=0;
  const window=3*SAMPLE;
  // Include the travelled fraction of the current segment. At its start
  // the weight is zero, including when that frame has just streamed in.
  for(let i=min(frames.length-1,fi+1);i>0;i--){
    const a=frames[i-1],b=frames[i],dt=b.tick-a.tick;
    if(slot>=a.n || dt<=0 || tick-b.tick>=window)break;
    const state=b.xf[o+8]*2/QS,code=Math.floor(state);
    // Air travel and sliding while down must not count as a running start.
    if(code===ANIM.leap || code===ANIM.down || (code===ANIM.move && state>.05))continue;
    const mps=hypot(b.xf[o]-a.xf[o],b.xf[o+2]-a.xf[o+2])*HZ/(QP*dt);
    speed+=min(.8,mps)*(ease(tick-a.tick,0,window)-ease(tick-b.tick,0,window));
  }
  return speed;
}

// A pull or spell can be interrupted half way through. Cover only that
// discontinuity, or the first few frames of a rapid second swing. Retain
// the earlier blade choice even when a seek starts on the second blow.
export function outgoing(frames:Frame[],slot:number,fi:number,tick:number,kind:Kind,code:number){
  const again=code===ANIM.strike && kind!=='gargoyle';
  if(!again && kind!=='chainFiend' && kind!=='succubus' && kind!=='gargoyle')return;
  const o=slot*STRIDE+8, span=kind==='gargoyle'?.18*HZ:.14*HZ;
  for(let i=fi;i>0;i--){
    const a=frames[i-1],b=frames[i], age=tick-(a.tick+b.tick)*.5;
    if(slot>=a.n || age>=span)return;
    const value=a.xf[o]*2/QS,prev=Math.floor(value+.001);
    if(prev===code && value-b.xf[o]*2/QS<.3)continue;
    const interrupted=(kind==='chainFiend' && prev===ANIM.pull)
      || (kind==='succubus' && prev===ANIM.shoot)
      || (kind==='gargoyle' && (code===ANIM.roof || code===ANIM.move));
    const resume=again && prev===ANIM.move
      ? swingRelease(frames,slot,i-1,a.tick) : undefined;
    if(interrupted || resume)return {code:prev,k:max(0,value-prev),fi:i-1,resume,weight:1-ease(age,0,span)};
    return;
  }
}


// Each carrier loads a different part of its body. swing is the transfer
// between feet, weight peaks at full support and trails that transfer.
function carriage(j:Joints,kind:Exclude<Kind,'hellhound'>,phase:number,walk:number,t:number,breath:number){
  const swing=sin(phase)*walk, weight=cos(phase)*walk, drop=walk*sin(phase)**2;
  const lag=walk*sin(phase-.7);
  const back=j.chest.rotation;
  let height=.15;
  switch(kind){
    case 'cinderborn':
      j.base.offset.set(.072*weight,-.069*drop+.015*walk,0);
      back.set(.14*walk-.063*drop+.033*breath,.095*swing,.10*weight);
      height=.18;
      break;
    case 'chainFiend':
      j.base.offset.set(.063*weight,-.068*drop-.026*walk,0);
      back.set(.096*walk+.021*breath,.16*swing,-.075*weight-.026*walk);
      height=.161;
      break;
    case 'gargoyle':
      j.base.offset.set(.083*weight,-.074*drop-.041*walk,.01*walk);
      back.set(.17*walk+.035*breath,.15*swing,.084*weight);
      break;
    case 'succubus':
      j.base.offset.set(.058*weight,-.038*drop-.014*walk,0);
      back.set(.016*breath-.012*walk,-.103*swing,.067*weight);
      height=.122;
      break;
    case 'hellsmith':
      j.base.offset.set(-.029*walk+.103*weight,-.047*drop-.047*walk-.021*lag,0);
      back.set(.15*walk+.038*breath+.061*drop,.083*swing,-.097*weight+.09*walk);
      height=.124;
      break;
    case 'infernalGolem':
      j.base.offset.set(.126*weight,-.079*drop-.041*walk,0);
      back.set(.041*walk+.021*breath+.074*drop,.159*swing,-.088*weight-.035*lag);
      height=.164;
      break;
    case 'soulReaper':
      j.base.offset.set(.081*lag,.108+.046*breath+.05*weight,0);
      back.set(.017*breath+.081*walk,-.16*lag,.051*weight);
      break;
    case 'pitLord':
      j.base.offset.set(.067*weight,-.051*drop-.023*walk,0);
      back.set(.024*breath-.044*walk,.181*swing,-.051*weight+.021*walk);
      height=.186;
      break;
  }
  j.head.rotation.set(-.65*back.x-.022*breath,.062*breath-.82*back.y,-.67*back.z+.024*breath);
  if(j.bell)j.bell.rotation.set(.17*lag-.034*breath,.061*breath,.073*swing);
  if(j.mantle)j.mantle.rotation.set(.035*breath+.19*walk,.083*lag,.049*weight);
  return height;
}

export function poseSculpt(rig:HostRig,kind:Kind,code:number,k:number,t:number,phase:number,
  speed:number,seats:number,souls:number,missing:boolean,afterThrow:number,releaseStrike?:StrikeRelease,
  stroke=0,airAge=Infinity,lowMark=0) {
  const j=rig.joints;
  const flying=kind==='gargoyle' && (code===ANIM.wall||code===ANIM.roof||(code===ANIM.strike && airAge!==Infinity)||code===ANIM.work);
  const low=code===ANIM.crawl;
  const strike=!flying && (code===ANIM.strike||code===ANIM.repair||code===ANIM.sweep||code===ANIM.capture);
  const unwind=code===ANIM.move?releaseStrike:undefined;
  let force=strike?1:unwind?.weight??0, progress=unwind?.phase??k;
  // Follow through a committed hit even if its victim drops. A feint
  // simply unwinds. No part of this visual recovery deals damage.
  if(unwind && progress>=.5){
    progress+=(1-progress)*(1-unwind.weight);
    force=1;
  }
  const smith=kind==='hellsmith', lord=kind==='pitLord', reaper=kind==='soulReaper';
  const wind=smith?.41:lord?.37:.34;
  const lift=force*(ease(progress,0,wind)-ease(progress,wind,.55));
  const hit=force*(ease(progress,wind,.55)-ease(progress,.59,smith?.855:.966));
  const recoil=force*(ease(progress,.55,.69)-ease(progress,.69,1));
  const walk=flying?0:min(1,speed*1.28);
  const breath=sin(t*2.82);
  const swing=sin(phase)*walk;
  if(kind==='hellhound'){
    tracker(j,code,k,t,phase,walk,breath,force,progress);
    return;
  }
  const call=kind==='succubus' && code===ANIM.shoot?1:0;
  const burn=kind==='cinderborn' && code===ANIM.wall?k:0;
  const wrap=ease(burn,0,.46), flare=ease(burn,.7,.88)-ease(burn,.88,.995);
  const crouch=code===ANIM.cower?.19:code===ANIM.pull?.135*(ease(k,0,.33)-ease(k,.77,1)):0;
  const step=carriage(j,kind,phase,walk,t,breath);
  if(!reaper){
    j.base.offset.y+=lift*(smith?.027:lord?.042:-.008)-.064*hit-crouch-(smith?.043*recoil:0);
    j.base.offset.z+=.097*hit-.052*lift;
    j.chest.rotation.x+=.23*hit-.135*lift;
    j.chest.rotation.y+=.34*(hit-lift);
    j.head.rotation.x-=.13*hit;
    j.head.rotation.y-=.24*(hit-lift);
    if(j.bell)j.bell.rotation.x-=.16*hit-.11*recoil;
  }
  if(kind==='cinderborn'){
    j.base.offset.y-=.089*wrap+.047*flare;
    j.chest.rotation.x+=.35*wrap-.29*flare;
    j.head.rotation.x+=.25*wrap-.27*flare;
  }else if(kind==='chainFiend' && code===ANIM.pull){
    // Leave clearance for the long kilt when he stops on a short stride.
    j.base.offset.y=.115*Math.tanh(j.base.offset.y/.115);
    j.base.offset.z+=.075*(ease(k,.1,.31)-ease(k,.34,.59))-.095*(ease(k,.38,.57)-ease(k,.81,1));
  }
  for(const s of sides) {
    const id=String(s),hip=j['hip'+id],knee=j['knee'+id],arm=j['arm'+id],elbow=j['elbow'+id],wrist=j['wrist'+id];
    const forward=s*swing;
    if(low){
      hip.rotation.x=-1.08+.43*forward;knee.rotation.x=1.46-.46*forward;
    }else if(reaper){
      hip.offset.y=.067*walk;hip.rotation.x=.17*forward+.18*walk;knee.rotation.x=.11*max(0,-forward);
    }else if(!flying){
      foot(j,id,phase+(s<0?PI:0),walk,strideLength[kind],step);
    }
    arm.rotation.set(-.24*forward-.041*walk,.037*breath*s,.04*s*breath);
    elbow.rotation.x=-.072*walk-.034*breath;
    switch(kind) {
      case 'gargoyle':break;
      case 'cinderborn':
        arm.rotation.set(-.17*forward-.24*wrap,-s*(.48+.54*wrap+.055*forward),
          s*(-.48+.17*forward+.46*wrap+.19*flare+.074*breath));
        elbow.rotation.z=s*(.32+.23*wrap+.085*forward);
        wrist.rotation.x=.31*wrap;
        break;
      case 'chainFiend':
        arm.rotation.x*=.45;
        arm.rotation.z+=s*(s>0?.382:.071)*walk;
        break;
      case 'succubus':break;
      case 'hellsmith':
        if(s<0){
          // Lead with the elbow. Counter-rotate the short handle so the head
          // stays above the hand while the smith draws it over his shoulder.
          arm.rotation.x=arm.rotation.x*.41+.272*lift+.22*hit-.36*recoil;
          arm.rotation.z-=1.29*lift;
          arm.rotation.y+=.51*hit+.22*recoil;
          elbow.rotation.x-=1.29*lift-.38*hit+.23*recoil;
          wrist.rotation.x=.51*lift+.68*hit-.38*recoil;
          wrist.rotation.z+=1.19*lift;
        }else {
          arm.rotation.x-=.42*lift-.27*hit;
          arm.rotation.z+=.27*lift+.14*hit;
        }
        break;
      case 'infernalGolem':
        arm.rotation.x*=.74;
        elbow.rotation.x+=.126*s*walk*sin(phase-.74);
        if(s<0){
          arm.rotation.x-=1.88*lift+.28*hit;
          arm.rotation.y+=.62*hit;
          elbow.rotation.x-=.55*lift;
        }else {
          arm.rotation.x-=.25*lift+.39*hit;
          arm.rotation.z+=.19*walk-.15*min(0,swing);
          arm.rotation.x+=.072*min(0,swing);
        }
        break;
      case 'soulReaper':
        arm.rotation.x*=.33;
        if(s>0)wrist.rotation.x=.1;
        else arm.rotation.x-=.15*walk*sin(phase-.78);
        break;
      case 'pitLord':{
        arm.rotation.x*=.48;
        const wing=j['wing'+id],tip=j['tip'+id];
        wing.rotation.set(.14*lift-.08*hit,
          s*(.24+.093*forward+.036*breath-.33*lift+.31*hit-.105*recoil),
          s*(.049*breath+.09*walk*sin(phase-.41)+.27*lift-.14*hit+.17*recoil));
        tip.rotation.set(.035*breath,s*(.05*forward+.14*recoil),s*(.091*sin(t*2.5-.84)-.23*lift+.27*hit-.17*recoil));
        if(s<0){
          // Lead with the cutting edge. Guide the long butt of
          // the haft around the knee on the way down, then clear the wing.
          const arc=4*hit*lift;
          arm.rotation.x+=.382*lift+.062*hit-.16*walk-.023*recoil-.024*arc;
          arm.rotation.y+=.014*lift+.662*hit+.27*recoil-.06*arc;
          arm.rotation.z+=-1.145*lift+.109*hit-.069*walk+.03*recoil+.091*arc;
          elbow.rotation.set(elbow.rotation.x-1.021*lift+.061*hit-.011*recoil-.041*arc,
            -.043*lift+.149*hit-.084*recoil-.071*arc, .092*lift-.142*hit+.02*recoil+.02*arc);
          wrist.rotation.set(.12+.136*lift+1.744*hit+.295*recoil-.119*arc,
            .136*lift-.15*hit+.155*recoil-.029*arc, .625*lift+.446*hit+.065*recoil-.33*arc);
        }else arm.rotation.x-=.69*lift+.34*recoil;
        break;
      }
    }
    if(low||code===ANIM.climb)arm.rotation.x=-1.36+.48*forward;
  }
  switch(kind) {
    case 'gargoyle':
      gargoyle(j,code,t,airAge,walk,swing,lift,hit);
      break;
    case 'cinderborn':
      j.belly.scale=1+.021*breath+.106*wrap+.144*flare-.13*ease(burn,.9,1)+.031*sin(burn*PI*8);
      j.fuse.scale=1-.95*burn;
      j.fuse.rotation.z=.17*swing+.16*wrap*sin(t*22);
      j.bell.rotation.z+=.21*walk*cos(phase);
      break;
    case 'succubus':
      elevate(j,k,call,swing,t,walk,hit,lift);
      break;
    case 'chainFiend':
      winch(j,code,k,t,swing,lift,hit);
      break;
    case 'hellsmith':
      j.pack.scale=1-.127*lift+.066*hit;
      j.pack.rotation.x=.079*walk*sin(phase-.71)+.11*recoil;
      j.grate.scale=1+.05*lift;
      j.chest.rotation.y-=.18*lift-.15*recoil;
      j.head.rotation.x+=.17*lift-.11*recoil;
      break;
    case 'infernalGolem':
      belfry(j,code,k,t,swing,seats,missing,afterThrow,phase,walk);
      break;
    case 'soulReaper':
      reap(j,progress,force,stroke);
      if(stroke===2)j.base.offset.z+=.11*force*(ease(progress,.28,.53)-ease(progress,.58,.83));
      j.chapel.rotation.x=.11*breath+.17*swing-j['arm-1'].rotation.x-j.chest.rotation.x+.24*recoil;
      j.chapel.rotation.z=.13*sin(t*3.4)+.15*walk*sin(phase-.83)+.26*lift-.28*recoil;
      for(let i=0;i<6;i++){
        j['light'+i].scale=j['strip'+i].scale=i<souls?1:.001;
        j['strip'+i].rotation.z=.21*sin(t*4+i)+.25*recoil;
      }
      break;
    case 'pitLord':
      // The tabard bunches over the bent knees.
      j.mantle.offset.y=.054*hit+.041*walk;
      j.chest.rotation.x+=.145*hit+.094*recoil;
      j.chest.rotation.y+=.109*hit-.22*lift+.26*recoil;
      j.chest.rotation.z+=.021*hit+.15*lift;
      j.office.rotation.x=.09*lift-.12*hit+.14*recoil;
      break;
  }
  if(lowMark && force){
    const pitch=lowMark*force*(ease(progress,.29,.535)-ease(progress,.55,.70));
    j.chest.rotation.x+=pitch*(reaper?.44:lord?.39:smith?.32:0);
    j.head.rotation.x+=lowMark*force*.28*(ease(progress,.1,.37)-ease(progress,.67,.97))-pitch*.19;
  }
  if(low){j.base.offset.y=-.44;j.base.rotation.x=1.1;j.head.rotation.x=-.64}
}

// The victim can move out of the forward arc, or fall, before contact.
// Track the opponent from the actual windup, never a future damage event.
function attackTarget(frames:Frame[],slot:number,fi:number){
  const f=frames[fi];
  if(!f || slot<0)return;
  for(let i=fi;i>=0 && f.tick-frames[i].tick<2.5*HZ;i--){
    const list=frames[i].exchanges;
    if(!list)continue;
    for(let j=list.length-1;j>=0;j--){
      const e=list[j];
      if(e.from!==slot || e.result!=='windup')continue;
      if(e.to>=f.n || e.to<0)return;
      return {slot:e.to,start:i};
    }
  }
}

export function lowTarget(frames:Frame[],slot:number,fi:number){
  const foe=attackTarget(frames,slot,fi);
  if(!foe)return 0;
  const n=foe.slot*STRIDE;
  let weight=0,count=0;
  for(let k=fi;k>=foe.start && frames[fi].tick-frames[k].tick<=.105*HZ;k--){
    const a=frames[k].xf;
    if(foe.slot>=frames[k].n)break;
    const up=1-2*(a[n+3]**2+a[n+5]**2)/(QQ*QQ);
    weight+=1-ease(up,.1,.94);count++;
  }
  return count?weight/count:0;
}

// A shield check can knock the hound or lord sideways in the last few
// frames. Follow with the shoulders. Damp turns toward the rear to avoid
// flipping across the spine when the target crosses behind the fighter.
export function strikeTurn(frames:Frame[],slot:number,fi:number,tick:number){
  const foe=attackTarget(frames,slot,fi);
  if(!foe)return 0;
  const i=slot*STRIDE,n=foe.slot*STRIDE;
  let sum=0,w=0;
  for(let k=fi;k>=foe.start;k--){
    const f=frames[k],a=f.xf,age=tick-f.tick;
    if(age>=.225*HZ || f.n<=slot || f.n<=foe.slot)break;
    const dx=a[n]-a[i],dz=a[n+2]-a[i+2],d=hypot(dx,dz);
    if(d<.08*QP)continue;
    const x=2*(a[i+6]*a[i+4]+a[i+3]*a[i+5])/(QQ*QQ);
    const z=1-2*(a[i+3]**2+a[i+4]**2)/(QQ*QQ);
    const side=(z*dx-x*dz)/d,front=(x*dx+z*dz)/d;
    const weight=ease(age,0,.061*HZ)*(1-ease(age,.105*HZ,.225*HZ));
    sum+=weight*atan2(side,max(.08,front))*ease(front,-.82,-.15);
    w+=weight;
  }
  // Fade in a fresh windup until it has accumulated two full samples.
  return sum/max(2,w);
}

const yaw=new T.Quaternion(),upAxis=new T.Vector3(0,1,0);
export function turnBlow(rig:HostRig,kind:'hellhound'|'pitLord',angle:number,k:number,release?:StrikeRelease){
  if(release){
    k=release.phase;
    if(k>=.5)k+=(1-release.weight)*(1-k);
    else angle*=release.weight;
  }
  const turn=angle*(ease(k,.18,.485)-ease(k,.56,kind==='hellhound'?.84:.99));
  if(!turn)return;
  const j=rig.joints,hound=kind==='hellhound';
  j.base.rotation.y+=turn*(hound?.13:.35);
  inverse.setFromEuler(j.chest.rotation).premultiply(yaw.setFromAxisAngle(upAxis,turn*.65));
  j.chest.rotation.setFromQuaternion(inverse);
  if(hound)j.head.rotation.y+=turn*.43;
}

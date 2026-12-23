import { struggle } from './bearPose.ts';
import type { Exchange } from '../../sim/tune.ts';
import * as T from 'three';
import { ANIM,HZ,type BodyMeta } from '../../sim/tune.ts';
import type {Animal} from '../../sim/fittings.ts';
import type {Wound} from '../../sim/wounds.ts';
import {frameAt,pose,POSE,since,type Index,type Recording} from '../recording.ts';
import {Footfalls} from './footfalls.ts';
import {fateAt,KEEP,TUG} from './gore.ts';

export type AnimalModel = T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
const {smoothstep:s,clamp}=T.MathUtils;
const up=new T.Vector3(0,1,0),point=new T.Vector3(),angles=new T.Euler();
const start=new Float32Array(POSE),other=new Float32Array(POSE);
const ease=(a:number,b:number,t:number)=>s(t,a,b);
const keys=['step0','step1','step2','step3','step4','step5','step6','step7','step8','step9','step10','step11'];
const yaw=(a:Float32Array)=>Math.atan2(2*(a[3]*a[5]+a[4]*a[6]),1-2*(a[3]*a[3]+a[4]*a[4]));
const delta=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

// The state below contains distance checkpoints only. No time integration or
// random state: the same tick has the same contacts after seeking backwards.
export class AnimalMotion {
  private paths=new Map<number,Footfalls>();
  private current?:Recording;
  distance(r:Recording,b:BodyMeta,tick:number){
    if(this.current!==r){this.current=r;this.paths.clear()}
    let p=this.paths.get(b.slot);
    if(!p)this.paths.set(b.slot,p=new Footfalls());
    return p.at(r.frames,b.slot,frameAt(r,tick),tick);
  }

  apply(mesh:AnimalModel,k:Animal,b:BodyMeta,a:Float32Array,floor:number,speed:number,
    tick:number,seed:number,r:Recording|null|undefined,idx:Index|null,ws:readonly Wound[],gore:boolean){
    const dog=k==='dog',live=!!b.animal && b.slot>=0 && !!r?.frames.length && !!idx;
    const code=live?Math.floor(a[8]+.001):ANIM.move;
    const w=mesh.morphTargetInfluences!,names=mesh.morphTargetDictionary!;
    w.fill(0);
    const set=(name:string,value:number)=>{w[names[name]]=value};
    const down=live?idx.down.get(b.id):undefined;
    const dead=down!==undefined && tick>=down;
    const age=dead?(tick-down)/HZ:0;
    const collapse=dead?ease(0,dog?.33:.43,age):0;
    const roll=dead?ease(.17,dog?.76:.95,age):0;
    const rest=dead?ease(.34,dog?.83:1.1,age):0;
    const flop=live?clamp((.85-(1-2*(a[3]**2+a[5]**2)))/.35,0,1):0;
    const fold=dead?collapse:.63*flop;
    const hit=live?idx.hurts.get(b.id)?.findLast(t=>t<=tick):undefined;
    const recoil=hit===undefined?0:Math.sin(Math.PI*clamp((tick-hit)/21,0,1)**.66)*(1-fold);
    const last=ws.findLast(v=>v.part.startsWith('leg')||v.part.startsWith('arm'));
    const distance=live?this.distance(r,b,tick):0;
    const stride=(distance/(dog?1.37:1.45)+seed)%1;
    const beat=stride*2*Math.PI;
    let face=yaw(a), gap=dog?.92:1.45, pull=0,shake=0,carry=0;
    let phase=code===ANIM.strike?a[8]-code:0, side=seed<.5?'L':'R';
    let stamp=-Infinity, action:Exchange|undefined;
    if(live && !dead){
      const exchanges=idx.exchanges;
      for(let i=since(exchanges,tick+.001)-1;i>=0 && exchanges[i].tick>=tick-TUG-KEEP;i--){
        const e=exchanges[i];
        if(e.from!==b.slot)continue;
        const elapsed=tick-e.tick, target=r.bodies[e.to];
        if(!target)break;
        if(e.bear)action=e;
        if(e.result!=='windup'){
          // Keep the follow-through after the AI acquires its next target.
          stamp=e.tick;
          if(!action && elapsed<(dog?16:29))phase=.55+elapsed/(dog?43:72);
          if(dog && gore && e.result==='hit' && idx.down.get(target.id)===e.tick){
            const f=fateAt(r,target.id,tick),m=f?.maul;
            if(f && m?.dog && tick<m.drop){
              const end=f.off?f.tick:m.from+TUG;
              pull=(1-s(tick,end,end+8))*s(elapsed,0,4);
              carry=f.off?s(tick,end,end+7):0;
              shake=Math.sin(elapsed*.78)*(pull+carry*.23);
            }
          }
        }
        const strength=Math.max(action?struggle(action,tick)?.fade??0:0,!dog?s(phase,0,.17)*(1-s(phase,.69,.98)):0,pull,s(phase,.06,.43)*(1-s(phase,.56,.88)));
        if(strength && pose(r,e.to,tick,frameAt(r,tick),other)){
          const dx=other[0]-a[0],dz=other[2]-a[2];
          gap=Math.hypot(dx,dz);
          if(gap>.09)face+=delta(face,Math.atan2(dx,dz))*strength;
        }
        break;
      }
    }
    if(live && dead && pose(r,b.slot,down,frameAt(r,down),start))face=yaw(start);
    const grip=action && struggle(action,tick);
    const active=1-fold,attack=Math.max(grip?.fade??0,s(phase,.02,.25)*(1-s(phase,.78,.99)))*active;
    let approach=0;
    const gait=live?s(speed,.07,dog?1.15:.76)*(1-attack*.93)*active:0;
    const f=stride*12,index=Math.floor(f);
    set(keys[index],gait*(1-f+index));set(keys[(index+1)%12],gait*(f-index));
    set('breath',(1-gait)*(1-attack)*active*(.5+.5*Math.sin(tick/HZ*2.2+seed*6)));
    set('flinch',recoil*(1-.68*attack));
    if(last)set(last.part,active*(1-attack)*(.34+gait*(.4+.26*Math.cos(beat))));
    const reach=s(phase,.31,.55)*(1-s(phase,.56,.8))*active;
    const look=Math.sin(tick/HZ*1.52+seed*10)*.26*(1-attack)*(1-gait);
    if(dog){
      set('crouch',s(phase,0,.29)*(1-s(phase,.29,.51))*active);
      set('bite',reach*(1-.54*pull));
      set('gape',active*Math.max(.14*gait,.4*pull,.26*carry,s(phase,.15,.41)*(1-s(phase,.45,.56))));
      set('dip',pull*.75+carry*.24);
      set('look',active*(look+shake*.95));
    }else if(action){
      const elapsed=tick-action.tick;
      const leaving=action.result==='grapple';
      const age=grip?.age??0, fade=grip?.fade??1;
      const load=s(phase,0,.31), lunge=s(phase,.31,.55);
      const drive=grip?1-s(age,0,24):action.result==='windup'?lunge:1-s(elapsed,0,18);
      const pin=grip?1-drive:0;
      const kick=leaving?s(elapsed,0,14)-s(elapsed,14,39):0;
      const tug=(grip?.pull??0)+.75*(grip?.snap??0);
      set('gather',grip?0:(load-lunge)*active);
      set('drive',drive*fade*active);
      set('pin',pin*fade*active);
      set('tug',tug*fade*active);
      set('withdraw',kick*active);
      set('gape',active*(fade*(.7*drive+.55*(grip?.snap??0))+.58*kick));
      set('look',active*(look+.78*kick*Math.sin(elapsed*.14)));
      const closing=grip || action.result!=='windup'?drive:s(phase,0,.21);
      approach=active*fade*(closing*clamp(gap-1.46,-.66,.08)+pin*clamp(gap-1.23,-.34,.42));
    }else{
      // The forepaw starts outside the shoulder, crosses at 55%, then drops.
      if(last?.part==='armL'||last?.part==='armR')side=last.part==='armL'?'R':'L';
      const load=s(phase,.035,.31),lift=s(phase,.31,.45),strike=s(phase,.45,.55),through=s(phase,.55,.69);
      set('wind'+side,(load-lift)*active);
      set('reach'+side,(lift-strike)*active);
      set('strike'+side,(strike-through)*active);
      set('follow'+side,(through-s(phase,.69,.95))*active);
      set('gape',active*.88*load*(1-s(phase,.54,.84)));
      set('look',active*look);
    }
    set('fold',fold*(1-rest));set('rest',rest);
    const turn=(seed<.5?-1:1)*(roll*1.55+.13*Math.sin(Math.PI*rest));
    mesh.quaternion.setFromAxisAngle(up,face);
    mesh.position.set(a[0],floor,a[2]);
    if(turn)mesh.rotateZ(turn);
    if(dead || fold || (!dog && gait)){
      const sin=Math.sin(turn),cos=Math.cos(turn);
      let low=Infinity;
      for(const i of mesh.userData.support){
        mesh.getVertexPosition(i,point);
        low=Math.min(low,point.x*sin+point.y*cos);
      }
      mesh.position.y-=low;
      mesh.position.x+=Math.cos(face)*Math.sin(turn)*(dog?-.23:-.4);
      mesh.position.z-=Math.sin(face)*Math.sin(turn)*(dog?-.23:-.4);
    }
    // Stay within reach without burying the head in a close opponent.
    const space=dog?clamp(gap-.98,-.24,.06)*reach:
      clamp(gap-1.42,-.56,.06)*active*s(phase,0,.19)*(1-s(phase,.67,.97));
    mesh.translateZ(action?approach:space);
    mesh.scale.setScalar(1);
    if(dead && gore && r){
      const flat=fateAt(r,b.id,tick)?.flat??0;
      if(flat)mesh.scale.set(1-flat*roll*.82,1+flat*.12,1);
      mesh.position.y-=flat*roll*(dog?.11:.21);
    }
    return stamp;
  }
}

// A real, deformed muzzle vertex, evaluated before drawing either victim.
// Dropped items use the existing deterministic replay trajectory.
export function mouth(mesh:AnimalModel,out:T.Matrix4,tick:number,stamp:number){
  mesh.getVertexPosition(mesh.userData.muzzle,point);
  point.y-=.019;
  mesh.updateMatrix();
  return out.copy(mesh.matrix).multiply(newRotation.makeRotationFromEuler(angles.set(0,-.6,1.37+.16*Math.sin((tick-stamp)*.78)))).setPosition(point.applyMatrix4(mesh.matrix));
}
const newRotation=new T.Matrix4();

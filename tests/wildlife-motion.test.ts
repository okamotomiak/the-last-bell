import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import {bench,openDesign} from '../src/game/designer.ts';
import {applyTest,DesignTest} from '../src/game/designerTest.ts';
import {starterPlans} from '../src/game/starterPlans.ts';
import {frameAt,newRecording,pose,POSE} from '../src/game/recording.ts';
import {mouth} from '../src/game/view/animalMotion.ts';
import {strideAt} from '../src/game/view/beastGait.ts';
import {REST,dogPose} from '../src/game/view/dogPose.ts';
import {Duels} from '../src/game/view/duels.ts';
import {killed,path,stage} from './beasts.ts';
import {struggle} from '../src/game/view/bearPose.ts';
import {BEAR} from '../src/sim/bearCombat.ts';

await R.init();
const HZ=60;
type Stage=Awaited<ReturnType<typeof stage>>;
/** Everything drawn: every joint and where the model stands. */
const picture=(s:Stage)=>[...s.mesh.skeleton.bones.flatMap(b=>b.matrixWorld.toArray()),...s.mesh.matrix.toArray()];
/** The hardest jerk of any joint, in metres per tick per tick. */
function jerk(s:Stage,from:number,to:number,joints=s.mesh.skeleton.bones.map((_,i)=>i)){
  const back=joints.map(()=>[new T.Vector3(),new T.Vector3()]);
  let worst=0;
  for(let t=from;t<=to;t++){
    s.draw(t);
    joints.forEach((j,i)=>{
      const [a,b]=back[i],c=s.joint(j);
      if(t>from+1)worst=Math.max(worst,a.add(c).addScaledVector(b,-2).length());
      back[i]=[b,c];
    });
  }
  return worst;
}
type Foe='scout'|'squad'|'zombies'|'troll'|'golem';
const fights=new Map<string,ReturnType<typeof newRecording>>();
/** A real fight in the workshop, 27 seconds long. */
function fight(k:'dog'|'bear',foe:Foe){
  let r=fights.get(k+foe);
  if(r)return r;
  const bp=openDesign(starterPlans().find(p=>p.icon==='shop-'+k)!.plan);
  if(typeof bp==='string')assert.fail(bp);
  const d=new DesignTest(R,bp,[0,0,4.5],foe);
  r=newRecording(1,bp,bench);
  for(let i=0;i<4;i++)applyTest(r,d.advance(400));
  d.free();
  fights.set(k+foe,r);
  return r;
}
/** The hardest jerk of any joint beyond that of the simulated body, and the fastest turn that is drawn.
 *  Skips the ticks in which it is thrown: faster than it can run, or head over heels. */
function worst(s:Stage,from:number,to:number){
  const n=s.mesh.skeleton.bones.length,joints=[0,1,2].map(()=>Array.from({length:n},()=>new T.Vector3())),body=[0,1,2].map(()=>new T.Vector3()),front=[0,1].map(()=>new T.Vector3());
  const out={jerk:0,at:0,turn:0};
  let thrown=-99;
  for(let t=from;t<=to;t++){
    const [c,a,b]=[0,2,1].map(i=>(t-i+300)%3);
    s.draw(t);
    body[c].set(s.a[0],s.a[1],s.a[2]);
    joints[c].forEach((v,i)=>s.joint(i,v));
    front[t%2].set(0,0,1).applyQuaternion(s.mesh.quaternion);
    if(t>from && body[c].distanceTo(body[b])*HZ>(s.b.animal==='dog'?6.5:3.4) || Math.abs(s.a[3])+Math.abs(s.a[5])>.35)thrown=t;
    if(t<from+2 || t-thrown<20)continue;
    out.turn=Math.max(out.turn,front[0].angleTo(front[1]));
    const bump=body[a].clone().add(body[c]).addScaledVector(body[b],-2).length();
    joints[c].forEach((v,i)=>{const j=joints[a][i].clone().add(v).addScaledVector(joints[b][i],-2).length()-bump;if(j>out.jerk){out.jerk=j;out.at=t}});
  }
  return out;
}
const line=(k:'dog'|'bear',v:number)=>path(k,600,t=>[-10+v*t/HZ,0,Math.PI/2]);

for(const [k,speeds] of [['dog',[1.05,2.04,2.4,3.5,4.85]],['bear',[.8,1.28,2,2.7]]] as const){
  test(k+' keeps every planted paw on its spot at the speeds of the game',async()=>{
    for(const v of speeds){
      const s=await stage(k,line(k,v)),down=s.balls.map(()=>null as T.Vector3|null);
      let worst=0;
      for(let t=180;t<420;t++){
        s.draw(t);
        const {paw}=s.steps(t);
        s.balls.forEach((j,i)=>{
          if(paw[i].air>=0){down[i]=null;return}
          const at=s.joint(j);
          assert.ok(at.y<.075,'a paw that carries weight is on the ground');
          const from=down[i]??=at;
          worst=Math.max(worst,Math.hypot(at.x-from.x,at.z-from.z));
        });
      }
      assert.ok(worst<.006,k+' at '+v+' m/s slides '+(worst*100).toFixed(2)+' cm');
      // The drawn sole must agree: a paw in mid swing clears the ground instead of scraping along it.
      const g=s.mesh.geometry.attributes.position,q=new T.Vector3(),soles:number[][]=[[],[],[],[]];
      for(let i=0;i<g.count;i++)if(g.getY(i)<(k==='dog'?.03:.05))soles[(g.getZ(i)<0?2:0)+(g.getX(i)<0?1:0)].push(i);
      for(let t=200;t<320;t++){
        s.draw(t);
        s.steps(t).paw.forEach((p,i)=>{
          if(p.air<.3||p.air>.7)return;
          for(const j of soles[i])assert.ok(s.mesh.getVertexPosition(j,q).applyMatrix4(s.mesh.matrix).y>.015,k+' scrapes a paw at '+v+' m/s');
        });
      }
    }
  });
}

test('the order of the paws belongs to the speed',async()=>{
  const beats=async(k:'dog'|'bear',v:number)=>{
    const s=await stage(k,line(k,v)),was=[false,false,false,false],land:number[][]=[[],[],[],[]];
    let flight=0,most=0;
    for(let t=200;t<440;t+=.5){
      const {paw}=s.steps(t),up=paw.filter(p=>p.air>=0).length;
      paw.forEach((p,i)=>{if(p.air<0&&was[i])land[i].push(t);was[i]=p.air>=0});
      if(up===4)flight++;
      most=Math.max(most,up);
    }
    const stride=(land[2].at(-1)!-land[2][0])/(land[2].length-1);
    const phase=land.map(l=>{const d=(l.find(t=>t>=land[2][0])!-land[2][0])/stride;return d-Math.floor(d+.05)});
    return {phase,flight:flight/480,most,length:stride/HZ*v};
  };
  const walk=await beats('dog',1.05),trot=await beats('dog',2.4),run=await beats('dog',4.85),bear=await beats('bear',1.28);
  for(const w of [walk,bear]){
    // Left hind, left fore, right hind, right fore, evenly, with at least two paws always down.
    [.24,.74,0,.5].forEach((want,i)=>assert.ok(Math.abs(w.phase[i]-want)<.06,'walk '+w.phase));
    assert.equal(w.flight,0);assert.ok(w.most<=2);
  }
  assert.ok(Math.abs(trot.phase[0]-.5)<.06 && Math.abs(trot.phase[3]-.5)<.06 && Math.abs(trot.phase[1]-(trot.phase[1]>.5?1:0))<.06,'trot '+trot.phase);
  assert.ok(trot.flight>.05,'a trot springs off the ground');
  assert.ok(run.phase[3]>.06 && run.phase[1]>run.phase[3]+.2 && run.phase[0]>run.phase[1]+.06,'gallop '+run.phase);
  assert.ok(run.flight>.15 && Math.abs(run.length-strideAt('dog',4.85,2))<.05);
});

test('a bear leaves its pen on four beats, never on both forepaws at once',async()=>{
  const x=[0];
  for(let t=1;t<=400;t++)x.push(x[t-1]+2.5*Math.min(1,Math.max(0,t-60)/50)/HZ);
  const s=await stage('bear',path('bear',400,t=>[-10+x[t],0,Math.PI/2])),both=[0,0];
  for(let t=60;t<400;t++){const {paw}=s.steps(t);for(const i of [0,1])if(paw[i*2].air>=0&&paw[i*2+1].air>=0)both[i]++}
  assert.ok(both[0]+both[1]<20,'both paws of a pair off the ground for '+both+' ticks');
});

test('dog and bear pass through all their gaits without a jump',async()=>{
  for(const [k,top] of [['dog',4.85],['bear',2.7]] as const){
    const x=[0];
    for(let t=1;t<=900;t++)x.push(x[t-1]+top*(t<450?t/450:Math.max(0,1-(t-450)/300))/HZ);
    const s=await stage(k,path(k,900,t=>[-10+x[t],0,Math.PI/2]));
    const worst=jerk(s,3,880);
    assert.ok(worst<.1,k+' '+worst);
    s.draw(333);
    const at=picture(s);
    s.draw(870);s.draw(20);s.draw(333);
    assert.deepEqual(picture(s),at,'the same picture after rewinding');
  }
});

for(const k of ['dog','bear'] as const){
  test(k+' strikes on the recorded tick, looks the same on rewind and falls onto the ground',async t=>{
    const bp=openDesign(starterPlans().find(p=>p.icon==='shop-'+k)!.plan);
    if(typeof bp==='string')assert.fail(bp);
    const d=new DesignTest(R,bp,[0,0,4.5]);
    t.after(()=>d.free());
    const r=newRecording(1,bp,bench);
    applyTest(r,d.advance(880));
    const s=await stage(k,r),{mesh,idx,b}=s,hit=idx.exchanges.find(e=>e.from===b.slot&&e.result==='hit')!;
    assert.ok(hit);
    const v=new T.Vector3(),foe=new Float32Array(POSE),muzzle=()=>mesh.getVertexPosition(mesh.userData.muzzle,new T.Vector3()).applyMatrix4(mesh.matrix);
    const gapTo=(tick:number)=>{pose(r,hit.to,tick,frameAt(r,tick),foe);return muzzle().setY(foe[1]).distanceTo(v.set(foe[0],foe[1],foe[2]))};
    assert.equal(s.draw(hit.tick),hit.tick);
    const contact=picture(s);
    assert.ok(jerk(s,hit.tick-40,hit.tick+100)<.15,'no jump through the blow');
    if(k==='dog'){
      const stamp=s.draw(hit.tick,true),pos=new T.Vector3().setFromMatrixPosition(mouth(mesh,new T.Matrix4(),hit.tick,stamp));
      assert.ok(Math.abs(muzzle().distanceTo(pos)-.019)<1e-5);
      const pads=()=>s.balls.map(j=>s.joint(j).y-mesh.userData.rest[j*3+1]);
      s.draw(hit.tick-6);
      assert.ok(pads().every(y=>y>.06 && y<.5),'four paws leave the ground '+pads());
      const duels=new Duels();
      for(const age of [0,3,7,11]){
        const tick=hit.tick+age;
        s.draw(tick);
        const distance=gapTo(tick),{y}=muzzle();
        assert.ok(distance>.09 && distance<(age>7?.32:.22) && y>.34 && y<.7,'stay at the near leg '+age+' '+distance+' '+y);
        if(age===11)assert.ok(pads().every(y=>Math.abs(y)<.023),'plant both pairs of paws during the pull '+pads());
        duels.prepare(r,idx,tick,frameAt(r,tick));
        assert.equal(duels.get(hit.to)?.bite?.hold,1);
      }
      s.draw(hit.tick+20);
      {const free=gapTo(hit.tick+20);assert.ok(free>.24,'it lets go '+free)}
    }else{
      const paws=()=>[0,1].map(i=>s.joint(s.balls[i]));
      s.draw(hit.tick);
      {const [low,high]=paws().map(q=>q.y).sort((a,b)=>a-b);assert.ok(high>.8 && low<.25,'it strikes with one paw and leans on the other '+low+' '+high)}
      s.draw(hit.tick+50);
      assert.ok(muzzle().y<.6 && paws().every(q=>q.y<.5),'and holds it down');
    }
    s.draw(hit.tick+90);s.draw(hit.tick);
    assert.deepEqual(picture(s),contact);
    idx.down.set(b.id,hit.tick);
    // Bitten off in mid leap, it falls from where it was.
    for(const age of [0,12,25,36,48,60,75,140]){
      s.draw(hit.tick+age);
      let min=Infinity;
      for(let i=0;i<mesh.geometry.attributes.position.count;i++)
        min=Math.min(min,mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrix).y);
      assert.ok(Math.abs(min)<(age?.03:.06),'ground error at '+age+' ticks = '+min);
    }
    const back=mesh.skeleton.bones.findIndex(q=>q.name==='chest');
    assert.ok(s.joint(back).y<(k==='dog'?.25:.62),'it lies on its side, chest at '+s.joint(back).y);
  });
}

test('the bear swings its paw from outside the shoulder across to the far side',async()=>{
  // An unaimed swing of 72 ticks: the paw lands at 55% of it.
  const s=await stage('bear',path('bear',420,t=>[0,0,0,t<300||t>=372?0:1+(t-300)/72]));
  const near=(u:number)=>{s.draw(300+Math.round(u*72));return [0,1].map(i=>s.joint(s.balls[i]))};
  const hand=near(.55)[0].z>near(.55)[1].z?0:1,sign=hand?-1:1;
  const wind=near(.31)[hand],blow=near(.55)[hand],through=near(.68)[hand];
  assert.ok(wind.x*sign>.42 && wind.y>.6,'drawn back wide and high '+wind.toArray());
  assert.ok(blow.z>1.05 && blow.y>.7,'out in front at the blow '+blow.toArray());
  assert.ok(through.x*sign<0,'across the middle '+through.toArray());
  assert.ok(near(.31).length && s.joint(s.balls[2]).y<.08 && s.joint(s.balls[3]).y<.08,'it rears on planted hind paws');
});

test('only a confirmed dog bite can pull a standing opponent within reach',()=>{
  const hit={tick:110,to:2,from:3,bash:false,pos:[0,0,0],result:'hit'} as const;
  for(const result of ['parry','block','evade','windup','hit'] as const){
    const event={...hit,pos:[0,0,0] as [number,number,number],result};
    const missed=result!=='hit';
    const p=dogPose(event,missed?117:110+7*26/19,.42,.8)!;
    assert.equal(p.pull,missed?0:1);
    assert.equal(p.hold,missed?0:1);
    assert.equal(dogPose(event,117,.42,1.5)!.pull,0);
    assert.equal(dogPose(event,117,.42,.8,111)!.hold,0);
    assert.equal(dogPose(event,109,.42,.8),undefined);
    if(result!=='windup')assert.equal(dogPose(event,missed?129:136,.42,.8),undefined);
  }
});

for(const k of ['dog','bear'] as const){
  test(k+' never jumps to a new place or heading in a fight with any opponent',async()=>{
    for(const foe of ['scout','squad','zombies','troll','golem'] as const){
      const s=await stage(k,fight(k,foe)),end=Math.min(1590,(s.idx.down.get(s.b.id)??Infinity)+60),w=worst(s,3,end),what=k+' against '+foe+' ';
      assert.ok(w.jerk<.2,what+(w.jerk*100).toFixed(1)+' cm at '+w.at);
      assert.ok(w.turn<.24,what+(w.turn*180/Math.PI).toFixed(1)+' degrees in a tick');
      if(foe!=='squad')continue;
      // In the middle of a change of opponent too, any tick can be drawn from cold.
      const cold=await stage(k,fight(k,foe)),at=s.idx.exchanges.filter(e=>e.from===s.b.slot&&e.result==='windup')[4].tick+6;
      s.draw(at);cold.draw(at);
      assert.deepEqual(picture(cold),picture(s));
    }
  });

  test(k+' killed in the middle of an attack falls from the pose it was in',async()=>{
    const r=fight(k,'squad'),hits=(await stage(k,r)).idx.exchanges.filter(e=>r.bodies[e.from]?.animal===k&&e.result==='hit'&&!e.bear).slice(0,3);
    assert.equal(hits.length,3);
    for(const hit of hits)for(const early of [14,5,0]){
      const at=hit.tick-early,s=await killed(k,r,at),w=worst(s,at-6,at+80);
      assert.ok(w.jerk<.2 && w.turn<.24,k+' killed '+early+' ticks before the blow at '+hit.tick+': '+(w.jerk*100).toFixed(1)+' cm at '+(w.at-at));
    }
  });

  test(k+' sinks over its paws when it dies',async()=>{
    for(const v of [0,1.1]){
      const s=await stage(k,path(k,420,t=>[-3+Math.min(t,200)*v/HZ,0,Math.PI/2,t>=200?9:0])),g=s.mesh.geometry.attributes.position,q=new T.Vector3(),soles:number[][]=[[],[]];
      s.idx.down.set(s.b.id,200);
      for(let i=0;i<g.count;i++)if(g.getY(i)<(k==='dog'?.03:.05)&&g.getZ(i)<0)soles[g.getX(i)<0?1:0].push(i);
      const pelvis=s.mesh.skeleton.bones.findIndex(b=>b.name==='pelvis');
      s.draw(200);
      const top=s.joint(pelvis).y;
      let low=top;
      for(let t=201;t<300;t++){
        s.draw(t);
        const y=s.joint(pelvis).y,paw=Math.min(...soles.map(l=>Math.min(...l.map(i=>Math.abs(s.mesh.getVertexPosition(i,q).applyMatrix4(s.mesh.matrix).y)))));
        assert.ok(y<low+.018,k+' hips rise at '+(t-200)+' by '+(y-low));
        low=Math.min(low,y);
        if(y>top*.62)assert.ok(paw<.027,k+' hovers at '+(t-200)+', hind paws '+paw);
      }
      assert.ok(low<top*.54,`${k} hips end ${low} of ${top}`);
    }
  });
}

test('the bear comes down gradually when its attack is cut short',async()=>{
  for(const stop of [318,327,336]){
    const s=await stage('bear',path('bear',420,t=>[0,0,0,t<300||t>=stop?0:1+(t-300)/72])),j=jerk(s,stop-8,stop+40);
    assert.ok(j<.15,'stopped at '+(stop-300)+': '+j);
  }
});

test('the bear keeps its hind legs under it as it pulls up to strike',async()=>{
  for(const foe of ['scout','squad','zombies'] as const){
    const s=await stage('bear',fight('bear',foe)),rig=s.motion.rig('bear',s.mesh),{id}=rig;
    const hits=s.idx.exchanges.filter(e=>e.from===s.b.slot&&e.result==='hit'&&e.tick<(s.idx.down.get(s.b.id)??Infinity)).slice(0,4);
    assert.ok(hits.length);
    for(const hit of hits)for(let t=hit.tick-14;t<=hit.tick+4;t++){
      s.draw(t);
      for(const side of ['L','R']){
        const hip=rig.at[id['thigh'+side]],paw=rig.at[id['pad'+side]];
        assert.ok(hip.y>rig.hip*.78 && Math.abs(paw.z-hip.z)<rig.hip*.82,`${foe}, ${t-hit.tick} ticks from the blow at ${hit.tick}: hip ${hip.y.toFixed(2)} up, paw ${(paw.z-hip.z).toFixed(2)} ahead`);
      }
    }
  }
});

test('a bear comes round heavily and ignores a wobble in its heading',async()=>{
  // Thirty degrees to one side and back within a fifth of a second, then right round to the other side at once.
  const s=await stage('bear',path('bear',500,t=>[t*.02,0,t>=300&&t<312?.52:t>=400?-1.6:0]));
  let wobble=0,last=0,fast=0;
  for(let t=290;t<500;t++){const {yaw}=s.steps(t);if(t<400)wobble=Math.max(wobble,Math.abs(yaw));if(t>400)fast=Math.max(fast,Math.abs(yaw-last)*HZ);last=yaw}
  assert.ok(fast<7.4 && Math.abs(last+1.6)<.05,'it gets there: '+last);
  const quick=s.steps(406).yaw;
  assert.ok(quick>-1.1,'not in a tenth of a second: '+quick);
  assert.ok(wobble<.4,'wobble '+wobble);
});

test('a bear that slows down and turns sharply steps round on paws that stay where they are',async()=>{
  // Out of the gate at a gallop, down to a walk, then right round.
  const at:[number,number,number][]=[[-6,0,Math.PI/2]];
  for(let t=1;t<=560;t++){
    const [x,z,yaw]=at[t-1],v=(t<240?2.5:Math.max(1.1,2.5-(t-240)*.015))/HZ,spin=t>300&&t<420?-2.3/HZ:0;
    at.push([x+Math.sin(yaw)*v,z+Math.cos(yaw)*v,yaw+spin]);
  }
  const s=await stage('bear',path('bear',560,t=>at[t])),rig=s.motion.rig('bear',s.mesh),ahead=new T.Vector3();
  let both=0,twist=0,short=0,was:number[]=[];
  for(let t=242;t<470;t++){
    s.draw(t);
    const st=s.steps(t),paws=st.paw.map(p=>p.air<0&&p.since>.05),now=s.balls.map(i=>{ahead.setFromMatrixColumn(s.mesh.skeleton.bones[i].matrixWorld,0).transformDirection(s.mesh.matrix);return Math.atan2(ahead.x,ahead.z)});
    if(st.speed<2)both=Math.max(both,Math.min(s.joint(s.balls[0]).y,s.joint(s.balls[1]).y)-s.mesh.matrix.elements[13]);
    paws.forEach((on,i)=>{
      if(!on)return;
      short=Math.max(short,rig.short[i]);
      if(was[i]!==undefined)twist+=Math.abs(Math.atan2(Math.sin(now[i]-was[i]),Math.cos(now[i]-was[i])));
    });
    was=now.map((v,i)=>paws[i]?v:undefined!);
  }
  assert.ok(both<.2,'both forepaws '+both+' m up while it slows down');
  assert.ok(twist<1,'planted paws turned '+twist);
  assert.ok(short<.1,'a leg '+short+' m short of its paw');
});

test('a dog that already has its opponent in reach bites again from where it stands',async()=>{
  let bites=0;
  for(const foe of ['scout','squad','zombies'] as const){
    const r=fight('dog',foe),s=await stage('dog',r),a=new Float32Array(POSE),b=new Float32Array(POSE);
    const gap=(e:{from:number,to:number},t:number)=>pose(r,e.from,t,frameAt(r,t),a)&&pose(r,e.to,t,frameAt(r,t),b)?Math.hypot(a[0]-b[0],a[2]-b[2]):9;
    const again=s.idx.exchanges.filter(e=>e.from===s.b.slot&&e.result==='windup'&&gap(e,e.tick)<.72&&e.tick<(s.idx.down.get(s.b.id)??Infinity)-60).slice(0,6);
    bites+=again.length;
    for(const e of again){
      // The hop with which it lets go of its last bite may run on into this one.
      let high=0;const held=s.idx.exchanges.findLast(x=>x.from===e.from&&x.result==='hit'&&x.tick<e.tick);
      for(let t=Math.max(e.tick,(held?.tick??0)+REST);t<e.tick+42;t++){s.draw(t);high=Math.max(high,Math.min(...s.balls.map(i=>s.joint(i).y))-s.mesh.matrix.elements[13])}
      assert.ok(high<.1,foe+': all four paws '+high+' m up after '+e.tick);
    }
  }
  assert.ok(bites>1);
});

test('a dog that has its opponent in reach walks in for the next bite and does not glide in on four paws at once',async()=>{
  let glides=0,seen=0;const a=new Float32Array(POSE),b=new Float32Array(POSE);
  for(const foe of ['scout','squad','zombies','troll'] as const){
    const r=fight('dog',foe),s=await stage('dog',r),end=(s.idx.down.get(s.b.id)??Infinity)-60;
    for(const e of s.idx.exchanges)if(e.from===s.b.slot&&e.result==='windup'&&e.tick<end){
      const hit=s.idx.exchanges.find(x=>x.from===e.from&&x.result!=='windup'&&x.tick>e.tick);
      if(!hit||hit.tick-e.tick>45||!pose(r,e.from,e.tick,frameAt(r,e.tick),a)||!pose(r,hit.to,e.tick,frameAt(r,e.tick),b)||Math.hypot(a[0]-b[0],a[2]-b[2])>.78)continue;
      let was:T.Vector3[]|undefined;for(let t=hit.tick-14;t<=hit.tick;t++){s.draw(t);const now=s.balls.map(i=>s.joint(i));if(was){seen++;if(now.every((v,i)=>Math.hypot(v.x-was![i].x,v.z-was![i].z)>.02))glides++}was=now}
    }
  }
  assert.ok(seen>30&&glides<.4*seen,`all four paws move along the ground at once in ${glides} of ${seen} ticks`);
});

test('a dog that bites shakes its head, not its whole body, and hops back as it lets go',async()=>{
  const r=fight('dog','scout'),s=await stage('dog',r),pelvis=s.mesh.skeleton.bones.findIndex(b=>b.name==='pelvis'),head=s.motion.rig('dog',s.mesh).id.head,foe=new Float32Array(POSE);
  const hit=s.idx.exchanges.find(e=>e.from===s.b.slot&&e.result==='hit')!,far=(t:number)=>{s.draw(t);const q=s.joint(pelvis);pose(r,hit.to,t,frameAt(r,t),foe);return Math.hypot(q.x-foe[0],q.z-foe[2])};
  let slide=0,was:T.Vector3|undefined,left=9,right=-9;
  for(let t=hit.tick;t<=hit.tick+15;t++){
    s.draw(t);
    const q=s.joint(pelvis),h=s.joint(head),e=s.mesh.matrix.elements,yaw=Math.atan2(e[8],e[10]),side=(v:T.Vector3)=>v.x*Math.cos(yaw)-v.z*Math.sin(yaw);
    if(was)slide=Math.max(slide,Math.abs(side(q)-side(was)));
    was=q;const w=side(h)-side(q);left=Math.min(left,w);right=Math.max(right,w);
  }
  assert.ok(slide<.06,'the body slides sideways '+slide.toFixed(3)+' m in a tick');
  assert.ok(right-left>.18,'the head swings '+(right-left).toFixed(2)+' m');
  const back=far(hit.tick+24)-far(hit.tick);
  assert.ok(back>.4,'it hops back '+back.toFixed(2)+' m');
});

test('a bear closes in with its rump no higher than its shoulders, then hauls back with them',async()=>{
  const s=await stage('bear',fight('bear','scout')),{at,id}=s.motion.rig('bear',s.mesh),ex=s.idx.exchanges.filter(e=>e.from===s.b.slot&&e.bear);
  const rush=ex.find(e=>e.result==='windup')!,grip=ex.find(e=>e.result==='grapple'||e.start!==undefined);
  const mid=(a:number,b:number,k:'y'|'z')=>(at[a][k]+at[b][k])/2;
  let low=9;
  for(let t=rush.tick-60;t<rush.tick+30;t+=2){s.draw(t);low=Math.min(low,mid(id.upperL,id.upperR,'y')-mid(id.thighL,id.thighR,'y'))}
  assert.ok(low>-.1,'the shoulders are '+(-low).toFixed(2)+' m below the hips');
  const start=grip?.start??grip?.tick,at0=new T.Vector3();
  assert.ok(start);
  // Its chest goes back along the way it faces while it holds him down.
  const chest:number[]=[],{matrix}=s.mesh;
  for(let t=start+30;t<start+70;t+=2){s.draw(t);const e=matrix.elements;chest.push(s.joint(id.chest,at0).x*e[8]+at0.z*e[10])}
  const haul=Math.max(...chest)-Math.min(...chest);
  assert.ok(haul>.23,'it hauls '+haul.toFixed(2)+' m');
});

test('in a sharp turn a dog bends its back and throws a forepaw across the other',async()=>{
  const at:[number,number,number][]=[[0,0,0]];
  for(let t=1;t<=260;t++){const [x,z,y]=at[t-1],yaw=y+(t>200&&t<=230?5/HZ:0),v=2.4/HZ;at.push([x+Math.sin(yaw)*v,z+Math.cos(yaw)*v,yaw])}
  const s=await stage('dog',path('dog',260,t=>at[t])),{at:bone,id}=s.motion.rig('dog',s.mesh);let cross=9,bend=0;
  for(let t=205;t<232;t++){
    s.draw(t);const e=s.mesh.matrix.elements,yaw=Math.atan2(e[8],e[10]),[l,r]=[0,1].map(i=>{const q=s.joint(s.balls[i]);return q.x*Math.cos(yaw)-q.z*Math.sin(yaw)});
    cross=Math.min(cross,l-r);bend=Math.max(bend,Math.abs(bone[id.head].x-bone[id.pelvis].x));
  }
  if(process.env.SHOW)console.log('cross',cross,'bend',bend);
  assert.ok(cross<-.15,'its forepaws are never less than '+cross.toFixed(3)+' m apart');
  assert.ok(bend>.155,'its head is '+bend.toFixed(2)+' m to the side of its hips');
});

test('a dog hangs on to a leg for a third of a second, sits back against it and does not let go to wind up again',async()=>{
  const s=await stage('dog',fight('dog','scout')),{id}=s.motion.rig('dog',s.mesh),all=s.idx.exchanges,hit=all.find(e=>e.from===s.b.slot&&e.result==='hit')!,neck:number[]=[];
  s.draw(hit.tick);const hips=s.joint(id.pelvis).y;let low=9;
  const swings=()=>{let n=0,top=0,way=0;neck.length=0;
    for(let t=hit.tick+3;t<=hit.tick+20;t++){s.draw(t);const q=s.joint(id.pelvis),h=s.joint(id.head),e=s.mesh.matrix.elements,y=Math.atan2(e[8],e[10]);low=Math.min(low,q.y);neck.push((h.x-q.x)*Math.cos(y)-(h.z-q.z)*Math.sin(y))}
    for(const w of neck){if(way*(w-top)>=0)top=w;else if(Math.abs(w-top)>.1){n++;way=Math.sign(w-top);top=w}if(!way)way=Math.sign(w-neck[0])}
    return n};
  const n=swings(),was=[...neck];
  if(process.env.SHOW)console.log('swings',n,'hips',hips-low);
  assert.ok(n>=2,'it shakes the leg '+n+' times');assert.ok(hips-low>.25,'its hips go down by '+(hips-low).toFixed(2));
  // the recording may begin the next blow at once
  const next=all.findIndex(e=>e.tick>hit.tick),early={...hit,tick:hit.tick+6,result:'windup' as const};all.splice(next,0,early);
  swings();assert.deepEqual(neck,was);
});

test('a dog leaps with its forepaws up on his thigh and its hind paws on the ground, and treads as it waits to bite again',async()=>{
  const s=await stage('dog',fight('dog','squad')),all=s.idx.exchanges.filter(e=>e.from===s.b.slot),hit=all.find(e=>e.result==='hit')!,floor=()=>s.mesh.matrix.elements[13],up=()=>s.balls.map(i=>s.joint(i).y-floor());
  s.draw(hit.tick+1);const at=up();
  assert.ok(Math.min(at[0],at[1])>.3 && Math.min(at[2],at[3])<.12,'paws '+at.map(y=>y.toFixed(2)));
  const next=all.find(e=>e.tick>hit.tick+40&&e.result!=='windup')!,trod=[0,0];
  for(let t=next.tick-22;t<next.tick-8;t++){s.draw(t);up().slice(0,2).forEach((y,i)=>{trod[i]=Math.max(trod[i],y)})}
  if(process.env.SHOW)console.log('trod',trod,at);
  assert.ok(Math.min(...trod)>.09,'it lifts its forepaws '+trod.map(y=>y.toFixed(2)));
});

test('a dog that has hold of a leg backs up on one hind paw after the other',async()=>{
  const s=await stage('dog',fight('dog','scout')),hit=s.idx.exchanges.find(e=>e.from===s.b.slot&&e.result==='hit')!,up=[0,0];
  for(let t=hit.tick+4;t<=hit.tick+11;t++){s.draw(t);const h=[2,3].map(i=>s.joint(s.balls[i]).y-s.mesh.matrix.elements[13]);h.forEach((y,i)=>{up[i]=Math.max(up[i],y)});assert.ok(Math.min(...h)<.04,'one of them stands')}
  if(process.env.SHOW)console.log('hind',up);
  assert.ok(up.every(y=>y>.045),'hind paws lifted '+up.map(y=>y.toFixed(3)));
});

test('a bear comes at a man with one paw over the other and its muzzle in front of him, not in him',async()=>{
  const r=fight('bear','scout'),s=await stage('bear',r),rig=s.motion.rig('bear',s.mesh),hit=s.idx.exchanges.find(e=>e.from===s.b.slot&&e.bear==='rush'&&e.result==='hit')!,foe=new Float32Array(POSE),nose=new T.Vector3();let near=9;
  for(let t=hit.tick-16;t<=hit.tick;t++){s.draw(t);rig.nose(nose);nose.applyMatrix4(s.mesh.matrix);pose(r,hit.to,t,frameAt(r,t),foe);near=Math.min(near,Math.hypot(foe[0]-nose.x,foe[2]-nose.z))}
  const [l,q]=[0,1].map(i=>s.joint(s.balls[i]).y);if(process.env.SHOW)console.log('near',near,'paws',l,q);
  assert.ok(near>.25,'its nose is '+near.toFixed(2)+' m from the middle of him');
  assert.ok(Math.abs(l-q)>.2,'paws '+l.toFixed(2)+' and '+q.toFixed(2)+' m up');
});

test('a dog that is cut throws its head aside, and a man under a bear starts as each bite lands',async()=>{
  const s=await stage('dog',path('dog',400,()=>[0,0,0])),{at,id}=s.motion.rig('dog',s.mesh);
  const side=(t:number)=>{s.draw(t);return at[id.head].x-at[id.pelvis].x},still=side(306);s.idx.hurts.set(s.b.id,[300]);const cut=Math.abs(side(306)-still);if(process.env.SHOW)console.log('cut',cut);
  assert.ok(cut>.08,'its head goes '+cut.toFixed(2)+' m aside');
  const jolt=(age:number)=>struggle({tick:800,from:0,to:1,start:100,result:'hit',bear:'maul'} as never,100+age)!.jolt;
  assert.ok(jolt(60)<.4 && jolt(BEAR.first+3)>.9 && jolt(90)<.2 && jolt(BEAR.last+3)>.9);
});

test('the back of a dog bends and stretches with every bound, on the way out of its pen too',async()=>{
  const bend:number[]=[];
  for(const v of [2.4,4.85]){
    const s=await stage('dog',line('dog',v)),{at,id}=s.motion.rig('dog',s.mesh),a:number[]=[];
    for(let t=200;t<280;t++){s.draw(t);a.push((at[id.chest].clone().sub(at[id.spine2])).angleTo(at[id.spine2].clone().sub(at[id.pelvis]))*57.3)}
    bend.push(Math.max(...a)-Math.min(...a));
  }
  assert.ok(bend[0]>5&&bend[1]>30,'the back bends '+bend.map(x=>x.toFixed(1))+' degrees');
});

test('a bear that throws a man down swings a raised paw across him, and steps with its hind paws while it holds him',async()=>{
  const s=await stage('bear',fight('bear','scout')),ex=s.idx.exchanges.filter(e=>e.from===s.b.slot),hit=ex.find(e=>e.bear==='rush'&&e.result==='hit'&&e.start!==undefined)!,paw=(i:number)=>s.joint(s.balls[i]);
  const across=(t:number)=>{s.draw(t);const e=s.mesh.matrix.elements,l=Math.hypot(e[0],e[2]);return [0,1].map(i=>{const p=paw(i);return[((p.x-e[12])*e[0]+(p.z-e[14])*e[2])/l,p.y]})};
  const high=[0,1].map(i=>Math.max(...[16,14,12,10].map(n=>across(hit.tick-n)[i][1]))),k=high[0]>high[1]?0:1,out=across(hit.tick-12)[k][0],over=across(hit.tick+12)[k][0];
  let slid=0;const was=[2,3].map(paw);
  for(let t=hit.tick+13;t<hit.tick+160;t++){s.draw(t);[2,3].forEach((n,i)=>{const p=paw(n);if(t>hit.tick+13&&Math.max(p.y,was[i].y)-s.mesh.matrix.elements[13]<.08)slid+=Math.hypot(p.x-was[i].x,p.z-was[i].z);was[i].copy(p)})}
  if(process.env.SHOW)console.log('paw up',high[k],'swings',out-over,'hind paws slide',slid);
  // While it holds him its forepaws stand to either side of his legs.
  let apart=9;for(let t=hit.tick+45;t<hit.tick+90;t+=3){const [l,r]=across(t);apart=Math.min(apart,Math.abs(l[0]-r[0]));}
  if(process.env.SHOW)console.log('apart',apart);assert.ok(apart>.7,'its forepaws are '+apart.toFixed(2)+' m apart over him');
  assert.ok(high[k]>1,'its paw goes '+high[k].toFixed(2)+' m up');
  assert.ok(Math.abs(out-over)>.55,'and '+Math.abs(out-over).toFixed(2)+' m across');
  assert.ok(slid<.25,'its hind paws slide '+slid.toFixed(2)+' m');
});

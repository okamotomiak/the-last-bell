import nodeTest, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loader} from '../src/game/view/gltf.ts';
import {type Mesh, Vector3, Matrix4, Quaternion} from 'three';
import {ANIM, HZ, QP, QQ, QS, SAMPLE, STRIDE, type SimEvent, type BodyMeta} from '../src/sim/tune.ts';
import {INFERNAL as HOST, type InfernalKind} from '../src/sim/roster.ts';
import {strikeTurn,turnBlow,castHook,gaitSpeed,lowTarget,outgoing,hostPhase,rakeAge,swingRelease,windupPhase} from '../src/game/view/hostMotion.ts';
import {HostSupport, LastStep, braceFall, collapse, fallTransform} from '../src/game/view/hostFall.ts';
import {ReaperCuts} from '../src/game/view/hostBlows.ts';
import type {Recording} from '../src/game/recording.ts';
import {HostRig, poseHost, hostSkin} from '../src/game/view/infernal.ts';

// A unit with a skeleton and clips no longer moves by poseHost: tests/infernal-clips.test.ts looks at it instead.
class HasClips extends Error {}
const read = async (kind: InfernalKind) => loader.parseAsync(Uint8Array.from(await readFile(new URL('../public/actors/' + kind + '.glb', import.meta.url))).buffer,'');
const INFERNAL: InfernalKind[] = [];
for (const kind of HOST) if (!(await read(kind)).animations.length) INFERNAL.push(kind);
const test = (name: string, run: (t: TestContext) => unknown) => nodeTest(name, async t => {
  try { await run(t); } catch (e) { if (!(e instanceof HasClips)) throw e; t.skip(e.message); }
});

async function load(kind: InfernalKind) {
  if (!INFERNAL.includes(kind)) throw new HasClips(kind + ' has clips');
  const file = await readFile(new URL('../public/actors/' + kind + '.glb', import.meta.url));
  const gltf = await loader.parseAsync(Uint8Array.from(file).buffer,'');
  const actor = gltf.scene.children[0] as Mesh;
  const rig = new HostRig(JSON.parse(actor.userData.pivots));
  return {rig, geometry:actor.geometry, ...hostSkin(actor.geometry), index: actor.geometry.index!, triangles: actor.geometry.index!.count/3, attributes: actor.geometry.attributes};
}

test('each Host mesh uses a valid palette for its equipment and all animated poses', async () => {
  for (const kind of INFERNAL) {
    const {rig, bones, weights, attributes: {position, uv}} = await load(kind);
    for (const a of [uv, bones, weights]) assert.equal(a.count, position.count, kind);
    assert.equal(bones.itemSize,4);
    assert.equal(weights.itemSize,4);
    for (let i = 0; i < position.count; i++) {
      let sum=0;
      for(let k=0;k<4;k++){
        assert.ok(rig.order[bones.getComponent(i,k)], kind);
        const value=weights.getComponent(i,k);
        assert.ok(value>=0 && value<=1,kind);
        sum+=value;
      }
      assert.ok(Math.abs(sum-1)<1e-6,kind+' unnormalized skin');
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1, kind);
    }
    const palette = new Float32Array(rig.order.length * 16);
    for (const code of Object.values(ANIM)) {
      poseHost(rig, kind, code, .71, 3.2, 1.1, 2, 2, 3, false);
      rig.write(palette, 0);
      assert.ok(palette.every(Number.isFinite), kind + ' pose ' + code);
    }
  }
});

test('a throw, a broken basket and a rewind restore the right passengers', async () => {
  const {rig} = await load('infernalGolem');
  const palette = new Float32Array(rig.order.length * 16);
  const crew = (n: number, broken: boolean) => {
    poseHost(rig, 'infernalGolem', ANIM.throw, .48, 1, 1, 0, n, 0, broken);
    rig.write(palette, 0);
    return [0,1,2].map(i => rig.joints['rider'+i].matrix.determinant() > .1);
  };
  assert.deepEqual(crew(3, false), [true,true,true]);
  assert.deepEqual(crew(2, false), [true,true,false]);
  assert.deepEqual(crew(2, true), [false,false,false]);
  assert.deepEqual(crew(1, false), [true,false,false]);
  assert.deepEqual(crew(3, false), [true,true,true]);
});

test('each soul adds one light and name, rewind removes both', async () => {
  const {rig} = await load('soulReaper');
  for (const souls of [0,1,4,6,2,0]) {
    poseHost(rig, 'soulReaper', ANIM.move, 0, 1, 0, 0, 0, souls, false);
    for (let i = 0; i < 6; i++) for (const part of ['light','strip'])
      assert.equal(rig.joints[part+i].scale === 1, i < souls);
  }
});

test('Imp keeps one foot planted through the stride and the pick bound to the weapon arm', async () => {
  const {rig, attributes:{uv,_joint}}=await load('imp');
  const palette=new Float32Array(rig.order.length*16);
  let pickVertices=0;
  for(let i=0;i<uv.count;i++)if(uv.getY(i)>.96){
    assert.equal(rig.order[_joint.getX(i)],rig.joints['elbow-1']);
    pickVertices++;
  }
  assert.ok(pickVertices>0);
  for(const speed of [0,.35,1])for(let i=0;i<32;i++){
    poseHost(rig,'imp',ANIM.move,0,i/15,i*Math.PI/16,speed,0,0,false);
    rig.write(palette,0);
    const heights=[-1,1].map(s=>{
      const foot=rig.joints['ankle'+s];
      return foot.origin.clone().applyMatrix4(foot.matrix).y-foot.origin.y;
    });
    assert.ok(Math.abs(Math.min(...heights))<.001);
  }
});

const newHost = INFERNAL.filter((k): k is Exclude<InfernalKind,'imp'> => k!=='imp');

test('the nine fitted Host actors have individual textures and stay within the battle mesh budget', async () => {
  let tris=0;
  for(const kind of newHost){
    const {rig,triangles,bones,weights}=await load(kind);
    assert.ok(bones.array instanceof Uint8Array && weights.array instanceof Uint8Array && weights.normalized,kind);
    const image=await readFile(new URL('../public/actors/infernal/'+kind+'.webp',import.meta.url));
    assert.equal(image.toString('ascii',8,12),'WEBP',kind);
    assert.ok(triangles>12000 && triangles<=35000,kind+' triangles '+triangles);
    tris+=triangles;
    // This also catches a legacy atlas export accidentally replacing a fitted actor.
    const bone={hellhound:'jaw',cinderborn:'fuse',chainFiend:'tooth',gargoyle:'tail',
      succubus:'cup',hellsmith:'grate',infernalGolem:'basket',soulReaper:'chapel',pitLord:'wing1'}[kind];
    const j=rig.order.indexOf(rig.joints[bone]);
    assert.ok(j>=0 && Array.from(bones.array).includes(j),kind+' needs a skinned '+bone);
  }
  assert.ok(tris<225000,'aggregate triangle count '+tris);
});

test('the fitted poses rewind exactly, with grounded feet under the walking rigs', async () => {
  for(const kind of newHost){
    const {rig}=await load(kind);
    const pose=(code:number,t:number,phase:number)=>{
      poseHost(rig,kind,code,t,2.3,phase,1.3,3,4,false);
      const buffer=new Float32Array(rig.order.length*16);
      rig.write(buffer,0);
      return buffer;
    };
    const before=pose(ANIM.move,0,.31);
    assert.notDeepEqual(pose(ANIM.strike,.55,1.3),before,kind);
    pose(ANIM.down,.82,2.1);
    assert.deepEqual(pose(ANIM.move,0,.31),before,kind);
    if(kind==='soulReaper'||kind==='hellhound')continue; // hovering, bounding
    for(let k=0;k<20;k++){
      pose(ANIM.move,0,k*Math.PI/10);
      const contacts=[1,-1].map(s=>{
        const j=rig.joints['ankle'+s];
        return j.origin.clone().applyMatrix4(j.matrix).y-j.origin.y;
      });
      assert.ok(Math.abs(Math.min(...contacts))<.002,kind+' feet '+contacts);
    }
  }
});

test('the basalt Golem catches the next rider, dips and releases upward into the recorded flight', async () => {
  const {rig}=await load('infernalGolem'), buffer=new Float32Array(rig.order.length*16);
  const feet=(n:number,k:number)=>{
    poseHost(rig,'infernalGolem',ANIM.throw,k,2.3,0,0,n,0,false);
    rig.write(buffer,0);
    const passenger=rig.joints['rider'+(n-1)];
    return passenger.origin.clone().applyMatrix4(passenger.matrix).multiplyScalar(2.35);
  };
  for(const n of [1,2,3]){
    for(const k of [.47,.6,.76,.9]){
      const p=feet(n,k),hand=rig.joints.palm;
      assert.ok(p.distanceTo(hand.origin.clone().applyMatrix4(hand.matrix).multiplyScalar(2.35))<.01);
    }
    assert.ok(feet(n,.8).y<feet(n,.96).y);
    const p=feet(n,1);
    assert.ok(Math.hypot(p.x+.8,p.y+.55-3.6,p.z-1.1)<1e-4);
    const {palm}=rig.joints;
    const last=palm.origin.clone().applyMatrix4(palm.matrix);
    poseHost(rig,'infernalGolem',ANIM.move,0,2.3,0,0,n-1,0,false,false,0);
    rig.write(buffer,0);
    assert.ok(last.distanceTo(palm.origin.clone().applyMatrix4(palm.matrix))<.001);
  }
});

test('no triangles bridge the cast hook back to the Fiend’s wrist', async () => {
  const {rig,index,bones,weights}=await load('chainFiend');
  const hook=rig.order.indexOf(rig.joints.tooth);
  let faces=0;
  for(let i=0;i<index.count;i+=3){
    let hooked=0;
    for(let j=i;j<i+3;j++){
      const v=index.getX(j);
      if(bones.getX(v)===hook)hooked++;
      for(let k=0;k<4;k++)if(bones.getComponent(v,k)===hook)assert.equal(weights.getComponent(v,k),1);
    }
    if(hooked){
      assert.equal(hooked,3,'a stretched face would tether the hook to the arm');
      faces++;
    }
  }
  assert.ok(faces>100,'missing sculpted hook');
});

test('the chain follows both hands, the hook leaves the fist on cast and the lit fuse shortens', async () => {
  const {rig}=await load('chainFiend'),j=rig.joints;
  const buffer=new Float32Array(rig.order.length*16);
  for(const phase of [0,.2,.5,.78,1]){
    poseHost(rig,'chainFiend',ANIM.pull,phase,1.3,0,0,0,0,false);
    const target=j.tooth.origin.clone().set(.3,.95,4-phase);
    castHook(rig,phase,target);
    rig.write(buffer,0);
    for(const [link,hand] of [[j.link0,j.feed],[j.link8,j.grip]]){
      const drawn=hand.origin.clone().applyMatrix4(link.matrix);
      assert.ok(drawn.distanceTo(hand.origin.clone().applyMatrix4(hand.matrix))<1e-5);
    }
    const hook=j.tooth.origin.clone().applyMatrix4(j.tooth.matrix);
    const grip=j.grip.origin.clone().applyMatrix4(j.grip.matrix);
    assert.equal(j.tooth.scale,1);
    if(phase===0||phase===1)assert.ok(hook.distanceTo(grip)<.13);
    else if(phase>1/3)assert.ok(Math.abs(hook.distanceTo(target)-.25)<1e-4);
    else assert.ok(hook.distanceTo(grip)>.5 && hook.distanceTo(target)>.5);
  }
  const {rig:c}=await load('cinderborn');
  const remaining=(k:number)=>{
    poseHost(c,'cinderborn',ANIM.wall,k,1,0,0,0,0,false);
    return c.joints.fuse.scale;
  };
  assert.ok(remaining(0)>remaining(.5)&&remaining(.5)>remaining(.97));
});

test('loaded walkers hold the planted ankle in place as the body moves forward', async () => {
  for (const kind of ['infernalGolem','hellsmith','pitLord','chainFiend','succubus','cinderborn','gargoyle'] as const) {
    const {rig} = await load(kind);
    const buffer = new Float32Array(rig.order.length*16);
    for (let i=-6; i<=6; i++) {
      const distance=i*.2/hostPhase(kind,1);
      poseHost(rig,kind,ANIM.move,0,1,hostPhase(kind,distance),1,3,0,false);
      rig.write(buffer,0);
      const ankle=rig.joints.ankle1;
      const planted=ankle.origin.clone().applyMatrix4(ankle.matrix);
      assert.ok(Math.abs(planted.z+distance-ankle.origin.z)<.023,kind+' foot slide');
      assert.ok(Math.abs(planted.y-ankle.origin.y)<.002,kind+' contact');
    }
  }
});

test('the axe and scythe reach a guard, then recover smoothly if the target falls on contact',async()=>{
  const frames=Array.from({length:9},(_,i)=>{
    const xf=new Int32Array(STRIDE);
    xf[8]=i===0?Math.round((ANIM.strike+.55)*QS/2):0;
    return {xf,n:1,tick:i*3};
  });
  for(const [kind,joint,size,height,reach] of [
    ['pitLord','wrist-1',1.75,1.35,1.5],['soulReaper','wrist1',1.10,.7,1.55],
    ['hellsmith','wrist-1',1.07,1.1,1.2]
  ] as const) {
    const {rig,bones,weights,attributes:{position}}=await load(kind);
    const hand=rig.joints[joint],id=rig.order.indexOf(hand),palette=new Float32Array(rig.order.length*16);
    const blade=hand.origin.clone(),aim=blade.clone().set(0,height,reach);
    const draw=(tick:number)=>{
      const state=tick<2?ANIM.strike:ANIM.move;
      poseHost(rig,kind,state,tick<2 ? .55 : 0,0,0,0,0,0,false,false,Infinity,
        swingRelease(frames,0,Math.floor(tick/3),tick));
      rig.write(palette,0);
      return blade.clone().applyMatrix4(hand.matrix).multiplyScalar(size);
    };
    draw(0);
    let best=Infinity;
    const p=blade.clone();
    for(let i=0;i<position.count;i++){
      if(bones.getX(i)!==id || weights.getX(i)<.98 || position.getY(i)<hand.origin.y+.14)continue;
      p.fromBufferAttribute(position,i);
      const d=p.clone().applyMatrix4(hand.matrix).multiplyScalar(size).distanceTo(aim);
      if(d<best){best=d;blade.copy(p)}
    }
    assert.ok(best<.32,kind+' edge missed by '+best);
    const at=draw(0),interrupted=draw(2);
    assert.ok(at.distanceTo(interrupted)<.05,kind+' snapped on release');
    assert.ok(at.distanceTo(draw(21))>.5,kind+' did not recover');
    assert.deepEqual(draw(2),interrupted,kind+' rewound to a different pose');
  }
  assert.equal(swingRelease(frames,0,8,24),undefined);
  assert.equal(swingRelease(frames,-1,1,4),undefined);
  assert.equal(swingRelease([],0,0,0),undefined);
  frames[1].xf[8]=ANIM.down*QS/2;
  assert.equal(swingRelease(frames,0,2,6),undefined);
});

test('the ruff and basalt shoulder spread the pull of a leap or overhead swing',async()=>{
  for(const [kind,code,phase] of [['hellhound',ANIM.leap,.49],['infernalGolem',ANIM.strike,.35]] as const){
    const {rig,index,bones,weights,attributes:{position}}=await load(kind);
    poseHost(rig,kind,code,phase,2.3,phase*2*Math.PI,0,3,0,false);
    rig.write(new Float32Array(rig.order.length*16),0);
    // Skin the actual packed vertices. Joint positions alone miss stretches
    // between adjacent vertices that sit on opposite sides of a weight seam.
    const rest=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i));
    const point=new Vector3();
    const moved=rest.map((p,i)=>{
      const result=new Vector3();
      for(let c=0;c<4;c++){
        const weight=weights.getComponent(i,c);
        if(weight)result.addScaledVector(point.copy(p).applyMatrix4(rig.order[bones.getComponent(i,c)].matrix),weight);
      }
      return result;
    });
    let worst=0;
    for(let i=0;i<index.count;i++){
      const a=index.getX(i), b=index.getX(i%3===2?i-2:i+1);
      worst=Math.max(worst,moved[a].distanceTo(moved[b])-rest[a].distanceTo(rest[b]));
    }
    assert.ok(worst<.13,kind+' stretched a triangle edge by '+worst+' local units');
  }
});

function sampleAction(state:number,tick:number) {
  const xf=new Int32Array(STRIDE);
  xf[6]=QQ;
  xf[8]=Math.round(state*QS/2);
  return {xf,n:1,tick};
}

test('Reaper draws up, returns down and sweeps across the guard on the recorded hit frame',async()=>{
  const {rig}=await load('soulReaper'), palette=new Float32Array(16*rig.order.length);
  const tip=(stroke:number,k:number)=>{
    poseHost(rig,'soulReaper',ANIM.strike,k,0,0,0,0,0,false,false,Infinity,undefined,stroke);
    rig.write(palette,0);
    // Point on the cutting edge, in metres at the Reaper's battle scale.
    return new Vector3(-.745,2.05,-.155).divideScalar(1.1)
      .applyMatrix4(rig.joints.wrist1.matrix).multiplyScalar(1.1);
  };
  for(const stroke of [0,1,2]){
    const a=tip(stroke,.433), hit=tip(stroke,.55), b=tip(stroke,.665);
    assert.ok(Math.abs(hit.x)<.13 && hit.z>1.5 && Math.abs(hit.y-1)<.15,'miss '+stroke);
    assert.ok(a.x>.5 && b.x<-.3,'no follow-through '+stroke);
    if(stroke===0)assert.ok(a.y<.5 && b.y>2);
    if(stroke===1)assert.ok(a.y>2 && b.y<.5);
    if(stroke===2)assert.ok(Math.abs(a.y-b.y)<.15 && a.x-b.x>2);
    assert.deepEqual(hit,tip(stroke,.55));
  }
});

test('committed swings count once, including on a cold seek, streaming append or rewind',()=>{
  const frames=[.04,.32,-1,.1,.55,.55,.76,.03,.32,.55,-1,.05,.6,.9,-1,.1]
    .map((phase,i)=>sampleAction(phase<0?ANIM.move:ANIM.strike+phase,i*SAMPLE));
  const cuts=new ReaperCuts();
  assert.equal(cuts.at(frames,0,12),2);
  for(const [i,expected] of [[1,0],[3,0],[6,0],[7,1],[9,1],[15,0],[12,2],[0,0]])
    assert.equal(cuts.at(frames,0,i),expected,'sample '+i);
  const partial=frames.slice(0,7).map(f=>({...f}));
  assert.equal(cuts.at(partial,0,6),0);
  partial.push(...frames.slice(7));
  assert.equal(cuts.at(partial,0,11),2);
});

test('the Gargoyle flares through a held strike and carries that beat into the climb',()=>{
  const frames=[ANIM.move,...Array(6).fill(ANIM.strike+.55),ANIM.wall,ANIM.move]
    .map((state,i)=>sampleAction(state,i*SAMPLE));
  const age=(i:number)=>rakeAge(frames,0,i,frames[i].tick);
  assert.equal(age(0),Infinity);
  assert.ok(age(1)<.03 && age(6)>.26 && age(7)>age(6));
  assert.equal(age(8),Infinity);
  assert.equal(age(2),1.5*SAMPLE/HZ);
});

test('a falling flier keeps its final living pose and does not land while still losing height',()=>{
  const frames=[ANIM.move,ANIM.strike+.55,ANIM.down,ANIM.down,ANIM.down,ANIM.down]
    .map((state,i)=>{
      const f=sampleAction(state,i*SAMPLE);
      f.xf[1]=QP*[4,4,3,2,1,1][i];
      if(i>1)f.xf[3]=f.xf[6]=Math.round(QQ/Math.SQRT2);
      return f;
    });
  const rec={frames} as Recording, b={slot:0} as BodyMeta;
  const step=new LastStep(2*SAMPLE);
  step.read(rec,b,4);
  assert.equal(step.code,ANIM.strike);
  assert.ok(Math.abs(step.k-.55)<.001 && step.impact(4*SAMPLE)<0);
  step.read(rec,b,5);
  assert.equal(step.impact(5*SAMPLE),0);
  step.read(rec,b,3);
  assert.ok(step.impact(3*SAMPLE)<0);
  const seek=new LastStep(step.tick);
  seek.read(rec,b,5);
  assert.equal(step.impact(6*SAMPLE),seek.impact(6*SAMPLE));
});

test('nine different landings blend out of the last pose, rest on the mesh and stop moving',async()=>{
  for(const kind of INFERNAL){
    if(kind==='imp')continue;
    const {rig,geometry,bones,weights,attributes:{position}}=await load(kind);
    const support=new HostSupport(geometry,rig.order.length);
    const write=()=>{
      const out=new Float32Array(16*rig.order.length);
      rig.write(out,0);
      return out;
    };
    poseHost(rig,kind,ANIM.move,0,.52,.73,1.9,0,2,true);
    const alive=write();
    collapse(rig,kind,0,0,-Infinity,0,2,true);
    assert.deepEqual(write(),alive,kind+' popped at the start of the fall');
    const q=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI/2);
    const at=new Vector3(0,.34,0), step=new LastStep(0);
    const {bottom,load:roll}=fallTransform(kind,step,3,1,{dims:[.34,.66,0]} as BodyMeta,q,at);
    collapse(rig,kind,3,roll,1,0,2,true);
    const rested=write();
    collapse(rig,kind,6,roll,4,0,2,true);
    assert.deepEqual(write(),rested,kind+' kept moving');
    const world=new Matrix4().compose(at,q,new Vector3(1,1,1));
    world.elements[13]+=bottom-support.lowest(rig,world);
    let low=Infinity;
    const p=new Vector3(),v=new Vector3(),contacts=new Set<number>();
    // Compare the fast support query with every skinned vertex as the
    // body rolls. A protruding blade or toe can slide between samples.
    const axis=new Vector3(.8,0,-.6);
    const poses=[.27,.69,1.31,1.59].map(angle=>({
      matrix:new Matrix4().compose(at,new Quaternion().setFromAxisAngle(axis,angle),new Vector3(2,2,2)),
      low:Infinity,
    }));
    for(let i=0;i<position.count;i++){
      const id=bones.getX(i);
      if(rig.order[id].scale<.01)continue;
      p.setScalar(0);
      for(let k=0;k<4;k++){
        const w=weights.getComponent(i,k);
        if(w)p.addScaledVector(v.fromBufferAttribute(position,i).applyMatrix4(rig.order[bones.getComponent(i,k)].matrix),w);
      }
      for(const pose of poses)pose.low=Math.min(pose.low,v.copy(p).applyMatrix4(pose.matrix).y);
      const h=p.applyMatrix4(world).y-bottom;
      low=Math.min(low,h);
      if(h<.13)contacts.add(id);
    }
    for(const pose of poses)assert.ok(Math.abs(pose.low-support.lowest(rig,pose.matrix))<1e-5,kind);
    assert.ok(Math.abs(low)<1e-5 && contacts.size>=3,kind+' floor '+low+', contacts '+contacts.size);
  }
});


test('release falls between two recorded frames and leads continuously back into a stride',async()=>{
  const {rig}=await load('infernalGolem'), j=rig.joints;
  const event={tick:593,castTicks:90,infernal:'windup'} as SimEvent;
  assert.equal(windupPhase(event,654,ANIM.move),undefined,'interrupted windup');
  assert.equal(windupPhase(event,682.75,ANIM.move),89.75/90);
  assert.equal(windupPhase(event,683,ANIM.throw),undefined);
  const pose=(after:number,code:number)=>{
    poseHost(rig,'infernalGolem',code,0,1.1,.9,1.1,1,0,false,false,after);
    rig.write(new Float32Array(16*rig.order.length),0);
    return [j.palm,j.ankle1,j['ankle-1']].map(joint=>joint.origin.clone().applyMatrix4(joint.matrix));
  };
  const release=pose(0,ANIM.move);
  assert.deepEqual(release,pose(0,ANIM.throw));
  const recovering=pose(.4899,ANIM.move), walking=pose(.49,ANIM.move);
  for(let i=0;i<3;i++)assert.ok(walking[i].distanceTo(recovering[i])<.002,'snapped back to a walk');
});

test('stride weight varies continuously as a sample arrives and never converts flight to a run',()=>{
  const frames=Array.from({length:11},(_,i)=>{
    const f=sampleAction(i>=6 && i<=9?ANIM.leap+.2:ANIM.move,i*SAMPLE);
    f.xf[2]=i*QP/10;
    return f;
  });
  const speed=(i:number)=>gaitSpeed(frames,0,Math.floor(i),i*SAMPLE);
  assert.ok(speed(.5)>0 && speed(.5)<speed(1));
  for(let i=1;i<frames.length;i++){
    assert.ok(Math.abs(speed(i)-speed(i-.0001))<.001);
    assert.equal(speed(i),gaitSpeed(frames.slice(0,i+1),0,i,i*SAMPLE));
  }
  assert.ok(speed(5)>.78);
  assert.equal(speed(9),0);
});

test('a galloping Hellhound holds each paw on the ground for its own stance',async()=>{
  const {rig}=await load('hellhound'), palette=new Float32Array(rig.order.length*16);
  for(const side of [-1,1])for(const front of [false,true]){
    const paw=rig.joints['ankle'+side+(front?'F':'')];
    const start=2*Math.PI*((front?.49:0)-side*.066);
    let initial=0;
    for(let k=0;k<8;k++){
      const travelled=k*.1;
      poseHost(rig,'hellhound',ANIM.move,0,1,start+hostPhase('hellhound',travelled),4,0,0,false);
      rig.write(palette,0);
      const at=paw.origin.clone().applyMatrix4(paw.matrix);
      if(!k)initial=at.z;
      assert.ok(Math.abs(at.z+travelled-initial)<.001 && Math.abs(at.y-paw.origin.y)<.001);
    }
  }
});

test('interrupted hook, call and second swipe blend from their source without stealing the next hit',()=>{
  for(const [kind,prev,next] of [
    ['chainFiend',ANIM.pull+.43,ANIM.move],
    ['succubus',ANIM.shoot+.63,ANIM.move],
    ['soulReaper',ANIM.move,ANIM.strike],
    ['hellhound',ANIM.move,ANIM.strike],
    ['gargoyle',ANIM.wall+.12,ANIM.roof],
  ] as const){
    const frames=[ANIM.strike+.58,prev,next,next,next,next].map((v,i)=>sampleAction(v,i*SAMPLE));
    const start=outgoing(frames,0,2,SAMPLE*1.5,kind,next);
    assert.equal(start?.code,Math.floor(prev),kind);
    assert.equal(start?.weight,1);
    if(next===ANIM.strike)assert.ok(start?.resume && start.resume.phase>.5);
    const mid=outgoing(frames,0,3,SAMPLE*3,kind,next);
    assert.ok(mid && mid.weight>0 && mid.weight<1);
    assert.equal(outgoing(frames,0,5,SAMPLE*5+.4,kind,next),undefined);
  }
});

test('a recoverable spill uses the last local ground contact and gives control back to the living pose',async()=>{
  const frames=[0,1,2,3,4,5].map(i=>{
    const f=sampleAction(ANIM.move,i*SAMPLE);
    f.xf[1]=Math.round(QP*[1,1,.3,.3,.6,1][i]);
    if(i===2||i===3)f.xf[3]=f.xf[6]=Math.round(QQ/Math.SQRT2);
    return f;
  });
  const rec={frames} as Recording, b={slot:0,dims:[.3,.7,.3]} as BodyMeta;
  const step=new LastStep(SAMPLE);
  step.read(rec,b,5);
  assert.equal(step.impact(3*SAMPLE),0);
  // Standing up interpolates the centre and the quaternion separately.
  // The animated mesh should not follow the lower tip through the soil.
  assert.ok(Math.abs(step.risingFloor(rec,b,4,-.1,.51))<.001);
  frames[4].xf[0]=QP;
  assert.equal(step.risingFloor(rec,b,4,-.1,.51),-.1,'cannot borrow ground from across a ledge');
  for(const kind of ['hellhound','chainFiend','succubus','hellsmith'] as const){
    const {rig}=await load(kind);
    const write=()=>{
      const p=new Float32Array(16*rig.order.length);
      rig.write(p,0);
      return p;
    };
    const read=(tilt:number,age:number)=>{
      poseHost(rig,kind,ANIM.move,0,.71,.5,0,0,0,false);
      const at=new Vector3(0,1,0),q=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),tilt);
      const {load:roll}=fallTransform(kind,step,age,age-.3,b,q,at,true);
      braceFall(rig,kind,age,roll,age-.3,0,0,false);
      return write();
    };
    const standing=read(0,0),braced=read(Math.PI/2,.9);
    assert.notDeepEqual(braced,standing);
    assert.notDeepEqual(braced,read(Math.PI/2,1.28),kind+' should still breathe');
    assert.deepEqual(read(0,1.8),standing,kind+' must stand back up');
    assert.deepEqual(read(Math.PI/2,.9),braced,kind+' must rewind');
  }
});

test('a held air strike reaches the marked archer, a grounded slash keeps the feet down',async()=>{
  const {rig,attributes:{position},bones,weights}=await load('gargoyle');
  const palette=new Float32Array(16*rig.order.length);
  // At contact in the Sandbox battle the archer's upper capsule centre
  // is 1.464 m below the flier's centre. Compare actual skinned talons.
  const mark=new Vector3(0,-.664,.022), p=new Vector3(), v=new Vector3();
  const talon=rig.order.indexOf(rig.joints.ankle1);
  const nearest=(age:number)=>{
    poseHost(rig,'gargoyle',ANIM.strike,.55,447/HZ,.4,2,0,0,false,false,Infinity,undefined,0,age);
    rig.write(palette,0);
    let gap=Infinity;
    for(let i=0;i<position.count;i++){
      if(bones.getX(i)!==talon)continue;
      p.setScalar(0);
      for(let k=0;k<4;k++){
        const a=rig.order[bones.getComponent(i,k)];
        p.addScaledVector(v.fromBufferAttribute(position,i).applyMatrix4(a.matrix),weights.getComponent(i,k));
      }
      gap=Math.min(gap,p.multiplyScalar(.8).distanceTo(mark));
    }
    return gap;
  };
  assert.ok(nearest(0)>.54);
  assert.ok(nearest(.275)<.28);
  assert.ok(nearest(Infinity)>.58);
  const frames=[ANIM.strike+.39,ANIM.strike+.45,ANIM.strike+.55].map((v,i)=>sampleAction(v,i*SAMPLE));
  assert.equal(rakeAge(frames,0,2,frames[2].tick),Infinity);
});

test('a low cut follows the recorded opponent and ignores future and unrelated exchanges',async()=>{
  const frames=[0,1,2,3].map(i=>{
    const xf=new Int32Array(3*STRIDE);
    xf[6]=xf[STRIDE+6]=QQ;
    xf[2*STRIDE+3]=xf[2*STRIDE+6]=Math.round(QQ/Math.SQRT2);
    return {xf,n:3,tick:i*SAMPLE,exchanges:[{
      from:[1,0,1,0][i],to:i===3?1:2,result:'windup' as const,tick:i*SAMPLE,pos:[0,0,0] as [number,number,number],bash:false
    }]};
  });
  assert.equal(lowTarget(frames,0,0),0);
  assert.equal(lowTarget(frames,0,2),1);
  assert.equal(lowTarget(frames,0,3),0);
  assert.equal(lowTarget(frames,0,2),1);
  const {rig}=await load('soulReaper'),palette=new Float32Array(16*rig.order.length);
  function cut(height:number){
    poseHost(rig,'soulReaper',ANIM.strike,.55,0,0,0,0,0,false,false,Infinity,undefined,1,Infinity,height);
    rig.write(palette,0);
    return new Vector3(-.745,2.05,-.155).divideScalar(1.1).applyMatrix4(rig.joints.wrist1.matrix).multiplyScalar(1.1);
  }
  const high=cut(0),low=cut(1);
  assert.ok(low.y>0 && low.y<high.y-.4,'blade must follow the lower target');
  assert.deepEqual(cut(0),high);
});

test('the hammerhead and axe rise with the windup and the long haft clears the legs',async()=>{
  for(const [kind,windup] of [['hellsmith',.41],['pitLord',.37]] as const){
    const {rig,bones,weights,attributes:{position}}=await load(kind);
    const hand=rig.joints['wrist-1'],slot=rig.order.indexOf(hand);
    const palette=new Float32Array(rig.order.length*16);
    // Check the business end of the rigid prop. A raised wrist alone can
    // leave an upside-down hammer hidden behind the furnace.
    const head=new Vector3(), butt=new Vector3(), v=new Vector3();
    let n=0,m=0;
    for(let i=0;i<position.count;i++){
      if(bones.getX(i)!==slot || weights.getX(i)<.98)continue;
      v.fromBufferAttribute(position,i);
      if(v.y>1.64){head.add(v);n++}
      if(v.y<.21){butt.add(v);m++}
    }
    assert.ok(n>8);
    head.divideScalar(n);
    const at=(k:number)=>{
      poseHost(rig,kind,ANIM.strike,k,1.2+k,0,0,0,0,false);
      rig.write(palette,0);
      return head.clone().applyMatrix4(hand.matrix);
    };
    const ready=at(0), high=at(windup), blow=at(.55), follow=at(.66), rebound=at(.8);
    assert.ok(high.y>ready.y+.18 && high.y>1.93,kind+' needs a visible windup');
    assert.ok(high.y-blow.y>1 && blow.z-high.z>1,kind+' must swing down and forward');
    // The short hammer bounces. The axe follows through, then lifts free.
    assert.ok(kind==='hellsmith'?follow.y>blow.y+.42:follow.y<blow.y,kind+' follow-through');
    assert.ok(rebound.y>blow.y+.29,kind+' must lift off the target');
    if(kind==='pitLord'){
      assert.ok(m>8);
      butt.divideScalar(m);
      for(let i=0;i<=55;i++){
        at(i/100);
        const tail=butt.clone().applyMatrix4(hand.matrix);
        assert.ok(tail.x<-.4 || tail.y>1,kind+' shaft crossed the legs at '+i);
      }
    }
  }
});


test('a sidestep turns the blow in local space, without a snap on a feint or a rear crossing',async()=>{
  const frames=Array.from({length:10},(_,i)=>{
    const xf=new Int32Array(2*STRIDE);
    xf[6]=xf[STRIDE+6]=QQ;
    xf[STRIDE]=QP;
    return {xf,n:2,tick:i*SAMPLE,exchanges:i?[]:[{
      from:0,to:1,result:'windup' as const,tick:0,pos:[0,0,0] as [number,number,number],bash:false
    }]};
  });
  const angle=strikeTurn(frames,0,9,27);
  assert.ok(angle>1.3 && angle<Math.PI/2);
  assert.equal(strikeTurn(frames,1,9,27),0);
  // A recording sample arrives at this tick. It must not cause a sudden
  // change of direction just because its opponent switched sides.
  frames[9].xf[STRIDE]=-QP;
  assert.equal(strikeTurn(frames,0,9,27),angle);
  for(const f of frames)f.xf[4]=f.xf[6]=Math.round(QQ/Math.SQRT2);
  assert.ok(Math.abs(strikeTurn(frames,0,8,24))<.002);
  for(const f of frames)f.xf[STRIDE]=-QP;
  assert.equal(strikeTurn(frames,0,9,27),0);
  for(const kind of ['hellhound','pitLord'] as const){
    const {rig}=await load(kind);
    function turn(k:number,weight?:number){
      poseHost(rig,kind,ANIM.strike,k,1,0,0,0,0,false);
      turnBlow(rig,kind,angle,k,weight===undefined?undefined:{phase:k,weight});
      return rig.joints.base.rotation.y;
    }
    assert.ok(turn(.55)>.12);
    assert.ok(Math.abs(turn(.24,.5))<.04);
    assert.equal(turn(.55,0),turn(1));
  }
});

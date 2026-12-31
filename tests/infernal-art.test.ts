import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loader} from '../src/game/view/gltf.ts';
import {type Mesh, Vector3} from 'three';
import {ANIM, QS, STRIDE} from '../src/sim/tune.ts';
import {INFERNAL, type InfernalKind} from '../src/sim/roster.ts';
import {castHook,hostPhase,swingRelease} from '../src/game/view/hostMotion.ts';
import {HostRig, poseHost, hostSkin} from '../src/game/view/infernal.ts';

async function load(kind: InfernalKind) {
  const file = await readFile(new URL('../public/actors/' + kind + '.glb', import.meta.url));
  const gltf = await loader.parseAsync(Uint8Array.from(file).buffer,'');
  const actor = gltf.scene.children[0] as Mesh;
  const rig = new HostRig(JSON.parse(actor.userData.pivots));
  return {rig, ...hostSkin(actor.geometry), index: actor.geometry.index!, triangles: actor.geometry.index!.count/3, attributes: actor.geometry.attributes};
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
  for (const kind of ['infernalGolem','hellsmith','pitLord','chainFiend','succubus'] as const) {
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

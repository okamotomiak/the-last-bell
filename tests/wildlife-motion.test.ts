import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import {bench,openDesign} from '../src/game/designer.ts';
import {applyTest,DesignTest} from '../src/game/designerTest.ts';
import {starterPlans} from '../src/game/starterPlans.ts';
import {frameAt,indexOf,newRecording,pose,POSE} from '../src/game/recording.ts';
import {AnimalMotion,mouth,type AnimalModel} from '../src/game/view/animalMotion.ts';
import {loader} from '../src/game/view/gltf.ts';

await R.init();
for(const k of ['dog','bear'] as const){
  test(k+' uses the packed poses at contact, on rewind and when falling',async t=>{
    // Exercise the real exported morph targets without decoding textures in Node.
    const bytes=readFileSync(new URL('../public/actors/'+k+'.glb',import.meta.url));
    const end=20+bytes.readUInt32LE(12);
    const gltf=JSON.parse(bytes.toString('utf8',20,end));
    gltf.materials=[{}];
    bytes.write(JSON.stringify(gltf).padEnd(end-20),20,end-20);
    const {scene}=await loader.parseAsync(Uint8Array.from(bytes).buffer,'');
    const mesh=scene.children[0] as AnimalModel;
    if(k==='bear'){
      const weights=mesh.morphTargetInfluences!, names=mesh.morphTargetDictionary!;
      assert.equal(weights.length,35);
      assert.ok(weights.slice().every(w=>w===0),'load the rest mesh before the first animation update');
      const at=(name:string,i:number)=>{
        weights.fill(0);
        weights[names[name]]=1;
        return mesh.getVertexPosition(i,new T.Vector3());
      };
      const nose=mesh.userData.muzzle;
      assert.ok(at('look',nose).distanceTo(at('breath',nose))>.1);
      assert.ok(at('pin',nose).y<.5 && at('withdraw',nose).y>1);
      for(const [side,sign] of [['L',1],['R',-1]] as const){
        const base=mesh.geometry.attributes.position;
        const toes:number[]=[];
        for(let i=0;i<base.count;i++){
          if(base.getY(i)<.09 && base.getZ(i)>.18 && base.getX(i)*sign>0)toes.push(i);
        }
        assert.ok(toes.length>10);
        const center=(pose:string)=>toes.reduce((v,i)=>v.add(at(pose,i)),new T.Vector3()).divideScalar(toes.length);
        assert.ok(center('look').y<.1,'looking around must leave paws planted');
        assert.ok(center('wind'+side).x*sign>.45);
        assert.ok(center('strike'+side).z>1.2 && center('strike'+side).y>.75);
        assert.ok(center('follow'+side).x*sign<0,'swipe must cross the midline');
      }
      weights.fill(0);
    }
    const m=new AnimalMotion(),a=new Float32Array(POSE);
    const bp=openDesign(starterPlans().find(p=>p.icon==='shop-'+k)!.plan);
    if(typeof bp==='string')assert.fail(bp);
    const d=new DesignTest(R,bp,[0,0,4.5]);
    t.after(()=>d.free());
    const r=newRecording(1,bp,bench);
    applyTest(r,d.advance(880));
    const b=r.bodies.find(x=>x.animal===k)!,idx=indexOf(r);
    const hit=idx.exchanges.find(e=>e.from===b.slot&&e.result==='hit')!;
    assert.ok(hit);
    const sample=(tick:number,gore=true)=>{
      assert.ok(pose(r,b.slot,tick,frameAt(r,tick),a));
      const stamp=m.apply(mesh,k,b,a,0,1,tick,.32,r,idx,[],gore);
      mesh.updateMatrix();
      return {stamp,weights:mesh.morphTargetInfluences!.slice(),matrix:mesh.matrix.toArray()};
    };
    const weight=(name:string)=>mesh.morphTargetInfluences![mesh.morphTargetDictionary![name]];
    const contact=sample(hit.tick);
    assert.equal(contact.stamp,hit.tick);
    assert.ok(weight(k==='dog'?'bite':hit.bear==='rush'?'drive':'strikeL')>.99);
    if(k==='dog'){
      const pos=new T.Vector3().setFromMatrixPosition(mouth(mesh,new T.Matrix4(),hit.tick,contact.stamp));
      const jaw=mesh.getVertexPosition(mesh.userData.muzzle,new T.Vector3()).applyMatrix4(mesh.matrix);
      assert.ok(Math.abs(jaw.distanceTo(pos)-.019)<1e-5);
    }
    sample(hit.tick+90);
    assert.deepEqual(sample(hit.tick),contact);
    assert.deepEqual(sample(hit.tick,false),contact);
    idx.down.set(b.id,hit.tick);
    for(const age of [0,12,25,36,48,60,75]){
      sample(hit.tick+age,false);
      const v=new T.Vector3();
      let min=Infinity;
      for(let i=0;i<mesh.geometry.attributes.position.count;i++)
        min=Math.min(min,mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrix).y);
      assert.ok(Math.abs(min)<.025,'ground error at '+age+' ticks = '+min);
    }
    assert.equal(weight('rest'),1);
  });
}

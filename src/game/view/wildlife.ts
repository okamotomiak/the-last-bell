import * as T from 'three';
import { loader } from './gltf.ts';
import type { Animal } from '../../sim/fittings.ts';
import { ANIM,HZ } from '../../sim/tune.ts';

// Only load animals present in this yard. Share mesh and morph buffers between
// instances. Pose weights are evaluated at the recording clock, including seeks.
type Model = T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Pack = { base?: Model; pool: Model[]; used: number };
const up = new T.Vector3(0,1,0);
export class Wildlife {
  private packs = new Map<Animal,Pack>();
  redraw?: () => void;
  private group:T.Group;
  constructor(group:T.Group){this.group=group}
  begin(){
    for(const pack of this.packs.values()){
      for(let i=0;i<pack.used;i++) pack.pool[i].visible=false;
      pack.used=0;
    }
  }
  private request(k:Animal){
    const pack:Pack={pool:[],used:0};
    this.packs.set(k,pack);
    loader.loadAsync('/actors/'+k+'.glb').then(({scene})=>{
      const base=scene.children[0] as Model;
      if(!this.packs.has(k)){this.free(base);return}
      pack.base=base;
      this.redraw?.();
    }).catch(e=>console.warn('Using fallback quadruped',e));
    return pack;
  }
  draw(k:Animal,p:T.Vector3,q:T.Quaternion,floor:number,aux:number,speed:number,tick:number,
       seed:number,age:number,ghost:number,heat:number,selected:boolean){
    const pack=this.packs.get(k)??this.request(k);
    if(!pack.base)return false;
    let mesh=pack.pool[pack.used++];
    if(!mesh){
      mesh=pack.base.clone();
      mesh.material=pack.base.material.clone();
      mesh.castShadow=mesh.receiveShadow=true;
      pack.pool.push(mesh);
      this.group.add(mesh);
    }
    mesh.visible=true;
    const code=Math.floor(aux+.001),down=code===ANIM.down, strike=code===ANIM.strike;
    const w=mesh.morphTargetInfluences!;
    w.fill(0);
    const stride=down||strike?0:T.MathUtils.smoothstep(speed,.08,.85);
    const phase=(tick/HZ*(k==='bear'?1.45:2.15)+seed)*12;
    const frame=Math.floor(phase),frac=phase-frame;
    w[1+frame%12]=(1-frac)*stride;
    w[1+(frame+1)%12]=frac*stride;
    const pulse=strike?Math.sin(Math.PI*Math.min(1,(aux-code)/1.1))**3:0;
    w[13]=pulse;
    w[0]=(1-stride)*(1-pulse)*(.5+.5*Math.sin(tick/HZ*2.75+seed*6));
    mesh.quaternion.setFromAxisAngle(up,Math.atan2(2*(q.x*q.z+q.y*q.w),1-2*(q.x*q.x+q.y*q.y)));
    mesh.position.set(p.x,floor,p.z);
    if(down){
      const fall=T.MathUtils.smoothstep(age,0,.48);
      mesh.rotateZ(fall*Math.PI*.5*(seed>.5?1:-1));
      mesh.position.y+=fall*(k==='bear'?.36:.14);
    }else if(strike){
      mesh.translateZ(pulse*.14);
      mesh.rotateX(.12*pulse);
      mesh.position.y+=pulse*.055;
    }
    const mat=mesh.material;
    mat.emissive.set(heat>0?0xa32210:heat<0?0x16542a:selected?0x714211:0);
    mat.opacity=1-ghost;
    if(mat.transparent!==!!ghost){mat.transparent=!!ghost; mat.needsUpdate=true}
    mesh.castShadow=!ghost;
    return true;
  }
  private free(m:Model){m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}
  dispose(){
    for(const pack of this.packs.values()){
      if(pack.base)this.free(pack.base);
      for(const mesh of pack.pool){this.group.remove(mesh);mesh.material.dispose()}
    }
    this.packs.clear();
  }
}

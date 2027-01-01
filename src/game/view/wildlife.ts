import * as T from 'three';
import { Closeup, DETAILED } from './closeup.ts';
import { Kin } from './lod.ts';
import { loader, Retry } from './gltf.ts';
import { AnimalMotion,mouth } from './animalMotion.ts';
import { animalModel,type AnimalModel,type Beast,type Body } from './beastRig.ts';
import { bloodMaps,type BloodHistory } from './blood.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import type { Wound } from '../../sim/wounds.ts';
import { frameAt,pose,POSE,type Recording,type Index } from '../recording.ts';
import { sole } from './contact.ts';
import type { Drawn } from './bigFoes.ts';
import { bit,PARTS,tornOff } from './creatureLimbs.ts';
import { bake,capMesh,Cuts,endOf,fly,raw,Shed,type Loose } from './beastLimbs.ts';
import { flung,loadFight,loadHerd } from './duel.ts';
import { fateAt,STUMPS,type Fate } from './gore.ts';
import { PACKS } from '../../sim/packFight.ts';

// Sample the same masks and drying clocks as armour, in undeformed model
// coordinates so stains stay on the muzzle, shoulder or paw throughout a swing.
// A beast with zones of its `own` is far bigger than a wound: it gets patches, not a soaked part.
export function coat(mat:T.MeshStandardMaterial,k:Beast,stamp:T.Vector4,own?:string){
  mat.customProgramCacheKey=()=> 'wildlife-'+k;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.spots={value:stamp};
    shader.uniforms.tLarge=bloodMaps.tLarge;
    shader.uniforms.tFine=bloodMaps.tFine;
    shader.vertexShader='varying vec3 coatP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncoatP=position;');
    shader.fragmentShader='varying vec3 coatP; uniform vec4 spots; uniform sampler2D tLarge,tFine;\n'+shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      if(spots.x>.0){
        vec3 q=coatP;
        float dirt=0.,wet=0.;
        vec2 uv=vec2(q.x*.81+q.z,q.y+.21*q.x);
        float leftSide=smoothstep(-.05,.05,q.x);
        ${own??`float fore=smoothstep(-.1,.2,q.z);
        float head=smoothstep(${k==='dog'?'.42,.55':'.66,.94'},q.z)*smoothstep(${k==='dog'?'.42,.55':'.75,1.'},q.y);
        float leg=1.-smoothstep(${k==='dog'?'.27,.44':'.52,.99'},q.y);`}
        for(int i=0;i<6;i++){
          float packedSpot=mod(floor(spots[i/2]/(i%2==0?1.:4096.)),4096.);
          if(packedSpot<.5)break;
          float part=floor(packedSpot/512.),clock=mod(packedSpot,512.);
          float area=part<1.5?head:part<2.5?(1.-leg)*(1.-head):part<6.5?
            leg*(part<4.5?fore:1.-fore)*(mod(part,2.)>.5?leftSide:1.-leftSide):
            ${k==='dog'?'head*(1.-smoothstep(.55,.65,q.y))':'fore*leg*(1.-smoothstep(.24,.51,q.y))'};
          vec2 st=uv*1.3+vec2(float(i)*.313,spots.w*.91);
          float mask=texture2D(tLarge,st).r;
          float dots=texture2D(tFine,st*1.53).r;
          float weight=area*${own?'.6*smoothstep(.3,.8,mask)':'max(dots,.32+.68*smoothstep(.14,.74,mask))'}*clamp(1.-.25*(clock-508.),0.,1.);
          dirt+=weight;
          wet=max(wet,weight*min(1.,clock/508.));
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.047,.003,.002)+vec3(.19,.005,.001)*wet,min(.91,dirt));
        roughnessFactor=mix(roughnessFactor,.32,min(1.,wet));
      }
      #include <lights_physical_fragment>`);
  };
}

type Instance={mesh:AnimalModel;stamp:T.Vector4;jaw:T.Matrix4;cap?:ReturnType<typeof capMesh>};
/** A limb or a head lying about: the hide with its raw end. */
type Part={skin:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;end:T.Mesh};
type Pack={base?:Body; near?:Closeup<Body>; /** its levels */ kin?:Kin; asked?:boolean; retry?:Retry; pool:Instance[];used:number;cuts?:Cuts;/** stands in for one that is needed as it was at another moment */ still?:AnimalModel;parts:Part[];shown:number};
const was=new Float32Array(POSE),seen=new T.Vector3(),trunk=new T.Vector3();
const herdAsked=new WeakSet<Recording>();
export class Wildlife {
  private packs=new Map<Beast,Pack>();
  readonly motion=new AnimalMotion();
  /** Where the muzzle of every bear was last drawn, by its slot: whoever lies under it shoves at that. */
  readonly noses=new Map<number,T.Vector3>(); /** heads of dogs, for the dwarfs who strike at them */ drawn?:Drawn;
  redraw?:()=>void;
  private group:T.Group;
  private shed=new Shed();
  constructor(group:T.Group){this.group=group}
  begin(){
    for(const pack of this.packs.values()){
      pack.near?.tick(pack.used>0);
      for(let i=0;i<pack.used;i++)pack.pool[i].mesh.visible=false;
      for(let i=0;i<pack.shown;i++)pack.parts[i].skin.visible=false;
      pack.used=pack.shown=0;
    }
  }
  /** Fetches a model before the first one of its kind is in sight. */
  preload(k:Beast){this.request(k)}
  private request(k:Beast){
    const known=this.packs.get(k), pack:Pack=known??{pool:[],used:0,parts:[],shown:0};
    if(pack.base||pack.asked)return pack;
    pack.asked=true;
    this.packs.set(k,pack);
    if(DETAILED.has(k))pack.near??=new Closeup<Body>(k,{now:()=>pack.base,make:scene=>scene.children[0] as Body,free:m=>this.free(m),wear:base=>{this.clear(pack);pack.base=base;this.redraw?.()}});
    if(!known&&this.packs.has('bear')&&this.packs.has('zombear'))loadFight().then(()=>this.redraw?.());
    loader.loadAsync('/actors/'+k+'.glb').then(({scene})=>{
      const base=scene.children[0] as Body;
      if(!this.packs.has(k)||!base.userData.joints){this.free(base);return}
      pack.base=base;
      pack.kin=new Kin(k,base,DETAILED.has(k)?()=>loader.loadAsync('/campaign/detail/'+k+'.glb').then(({scene})=>scene.children[0] as Body):undefined);
      this.redraw?.();
    }).catch(e=>{
      console.warn('Using fallback quadruped until its model loads',e);
      (pack.retry??=new Retry()).later(()=>{pack.asked=false;this.redraw?.()});
    });
    return pack;
  }
  draw(k:Beast,b:BodyMeta,a:Float32Array,floor:number,tick:number,seed:number,
       ghost:number,heat:number,selected:boolean,r:Recording|null|undefined,idx:Index|null,
       ws:readonly Wound[],blood:BloodHistory,gore:boolean,jaws:Map<string,T.Matrix4>,/** how black the fire has left it, 0 to 1 */ char=0){
    const pack=this.request(k);
    if(!pack.base)return false;
    let item=pack.pool[pack.used++];
    if(!item){
      const mesh=animalModel(pack.base);
      mesh.castShadow=mesh.receiveShadow=true;
      item={mesh,stamp:new T.Vector4(),jaw:new T.Matrix4()};
      coat(mesh.material,k,item.stamp);
      pack.pool.push(item);
      this.group.add(mesh);
    }
    // A pack, and a bear, a troll or a giant to fight.
    if(k==='dog'&&r&&b.slot>=0&&!herdAsked.has(r)&&r.bodies.filter(x=>x?.animal==='dog').length>1){const foes=[r.bodies.some(x=>x?.animal==='bear'||x?.type==='zombear')&&PACKS.bear,r.bodies.some(x=>x?.type==='troll')&&PACKS.troll,r.bodies.some(x=>x?.type==='siegeGiant')&&PACKS.giant].filter(x=>!!x);if(foes.length){herdAsked.add(r);for(const F of foes)loadHerd(F).then(()=>this.redraw?.())}}
    const {mesh,stamp,jaw}=item;
    mesh.visible=true;
    const own=gore&&r&&b.slot>=0&&(idx?.down.get(b.id)??Infinity)<=tick?fateAt(r,b.id,tick):undefined;
    const lost=r&&idx&&b.slot>=0&&(k==='bear'||k==='zombear'||k==='dog')?tornOff(r,b.id,tick):[],off=own?.off&&own.tick<=tick?own:undefined;
    const mask=lost.reduce((a,l)=>a|bit(l.off),off?bit(off.off!):0),cut=mask?(pack.cuts??=new Cuts(pack.base)).without(mask):undefined;
    mesh.geometry=cut?.body??pack.base.geometry; mesh.userData=cut?.userData??pack.base.userData;
    const contact=this.motion.apply(mesh,k,b,a,floor,tick,seed,r,idx,ws,gore);
    if(k==='bear' && b.animal && !ghost){
      let at=this.noses.get(b.slot);
      if(!at)this.noses.set(b.slot,at=new T.Vector3());
      mesh.getVertexPosition(mesh.userData.muzzle,at);
      mesh.updateMatrix(); at.applyMatrix4(mesh.matrix);
    }
    if(k==='dog' && b.animal && this.drawn){ const {joints}=pack.base.userData; mesh.updateMatrix(); this.drawn.set(b.id,['head','neck1','chest','pelvis'].map(j=>new T.Vector3().setFromMatrixPosition(mesh.skeleton.bones[joints.indexOf(j)].matrixWorld).applyMatrix4(mesh.matrix))); }
    if(gore && (b.animal || k==='zombear') && !ghost){
      blood.select(b.id,seed);
      stamp.copy(blood.stamp);
      if(k==='dog' && Number.isFinite(contact))jaws.set(b.id,mouth(mesh,jaw,tick,contact));
    }else stamp.setScalar(0);
    const mat=mesh.material;
    (mat.userData.clean??=mat.color.clone()); mat.color.copy(mat.userData.clean).multiplyScalar(1-.85*char);
    mat.emissive.set(heat>0?0xa32210:heat<0?0x16542a:selected?0x714211:0);
    mat.opacity=1-ghost;
    if(mat.transparent!==!!ghost){mat.transparent=!!ghost; mat.needsUpdate=true}
    mesh.castShadow=!ghost;
    if(cut){
      const cap=item.cap??=capMesh(mesh);
      cap.geometry=cut.cap; cap.material=gore?k==='zombear'?raw.foul:raw.live:raw.plain;
      if(!ghost){
        // The blood comes from where the raw end is drawn.
        for(const f of off?[...lost,off]:lost){const end=cut.ends[PARTS.indexOf(f.off as typeof PARTS[number])]; if(end)this.stump(f===off?b.id:b.id+f.off,endOf(mesh,end,seen),tick)}
        if(gore)for(const f of off?[...lost,off]:lost)if(!('old' in f&&f.old)&&f.at)this.loose(pack,k,b,f,tick,seed,r!,idx!,ws);
      }
    }
    if(item.cap)item.cap.visible=!!cut&&!ghost;
    pack.kin?.fit(mesh,selected);
    return true;
  }
  private stump(id:string,p:T.Vector3,tick:number){
    let at=STUMPS.get(id);
    if(!at)STUMPS.set(id,at={x:0,y:0,z:0,tick:0});
    at.x=p.x; at.y=p.y; at.z=p.z; at.tick=tick;
  }
  /** What came off, from the place and the shape it had on the body to where it lies. */
  private loose(pack:Pack,k:Beast,b:BodyMeta,f:Fate,tick:number,seed:number,r:Recording,idx:Index,ws:readonly Wound[]){
    const q:Loose=this.shed.get(r,f,()=>{
      const mesh=pack.still??=animalModel(pack.base!),t=f.tick-.01;
      pose(r,b.slot,t,frameAt(r,t),was);
      this.motion.apart(()=>this.motion.apply(mesh,k,b,was,sole(was,b.dims),t,seed,r,idx,ws,true),b.slot);
      const part=PARTS.indexOf(f.off as typeof PARTS[number]); flung(idx,b.slot,f,endOf(mesh,pack.cuts!.piece(part).end,seen),mesh.localToWorld(trunk.setFromMatrixPosition(mesh.skeleton.bones[pack.base!.userData.joints.indexOf('spine2')].matrixWorld)));
      return bake(pack.cuts!,part,mesh);
    });
    let part=pack.parts[pack.shown++];
    if(!part){
      const skin=new T.Mesh(q.skin,pack.base!.material),end=new T.Mesh(q.cap,raw.live);
      skin.castShadow=skin.receiveShadow=end.receiveShadow=true;
      skin.add(end); this.group.add(skin); pack.parts.push(part={skin,end});
    }
    part.skin.visible=true; part.skin.geometry=q.skin; part.end.geometry=q.cap; part.end.material=k==='zombear'?raw.foul:raw.live;
    fly(f,tick,q,part.skin.position,part.skin.quaternion);
  }
  private free(m:Body){m.geometry.dispose();m.material.map?.dispose();m.material.normalMap?.dispose();m.material.dispose()}
  /** Lets go of everything drawn from the model of a pack, but not of the model itself. */
  private clear(pack:Pack){
    pack.cuts?.dispose(); pack.still?.skeleton.dispose(); pack.still?.material.dispose(); pack.cuts=pack.still=undefined;
    for(const {skin} of pack.parts)this.group.remove(skin);
    for(const {mesh} of pack.pool){this.group.remove(mesh);mesh.skeleton.dispose();mesh.material.dispose()}
    pack.parts.length=pack.pool.length=pack.used=pack.shown=0;
  }
  dispose(){
    for(const pack of this.packs.values()){
      pack.near?.end(); pack.kin?.dispose();
      if(pack.base)this.free(pack.base);
      this.clear(pack);
    }
    this.packs.clear(); this.shed.clear();
  }
}

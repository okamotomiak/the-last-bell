// The same ten meshes are used by the guide, yard and replay. Each instance
// occupies one row of the existing actor palette, including all three riders.
import * as T from 'three';
import { ANIM, HZ, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import { isInfernalKind, type InfernalKind } from '../../sim/roster.ts';
import { hostPhase, poseSculpt, swingRelease, type StrikeRelease } from './hostMotion.ts';
import { INFERNAL_RIDERS } from '../../sim/model.ts';
import { type Recording } from '../recording.ts';
import { Batch, pen } from './batch.ts';
import { InfernalEffects } from './infernalEffects.ts';
import { animate } from './actors.ts';
import { depth, modelMaterial } from './material.ts';
import { loader, Retry } from './gltf.ts';

const {sin,cos,PI,max,min} = Math;
const ease = T.MathUtils.smoothstep;
const v = new T.Vector3(), pos = new T.Vector3(), q = new T.Quaternion(), transform = new T.Matrix4();
const translate = new T.Matrix4();
const palette = (joints:number, rows:number) => new T.DataTexture(new Float32Array(rows*joints*16), joints*4, rows, T.RGBAFormat, T.FloatType);
type Pivots = Record<string, [string, [number, number, number]]>;
type Joint = { parent?: Joint; origin: T.Vector3; matrix: T.Matrix4; rotation: T.Euler; offset:T.Vector3; scale:number };

export class HostRig {
  readonly joints: Record<string, Joint> = {};
  readonly order: Joint[] = [];
  constructor(pivots:Pivots) {
    for (const [name, [parent, p]] of Object.entries(pivots)) {
      const joint = {parent:this.joints[parent],origin:new T.Vector3(...p),matrix:new T.Matrix4(), rotation:new T.Euler(),offset:new T.Vector3(),scale:1};
      this.joints[name] = joint;
      this.order.push(joint);
    }
  }
  reset() {
    for (const j of this.order) {
      j.rotation.set(0,0,0);
      j.offset.set(0,0,0);
      j.scale=1;
    }
  }
  write(buffer: Float32Array, start:number) {
    for (const j of this.order) {
      const p=j.origin;
      j.matrix.makeRotationFromEuler(j.rotation).scale(v.setScalar(j.scale)).setPosition(v.copy(p).add(j.offset))
        .multiply(translate.makeTranslation(-p.x,-p.y,-p.z));
      if (j.parent) j.matrix.premultiply(j.parent.matrix);
      j.matrix.toArray(buffer,start);
      start+=16;
    }
  }
}

const TWO = [-1,1];
export function poseHost(rig:HostRig, kind:InfernalKind, code:number, phase:number, time:number, stride:number,
  speed:number, seats:number, souls:number, missing:boolean, corpse=false, afterThrow=Infinity, unwind?:StrikeRelease) {
  rig.reset();
  if(kind!=='imp')return poseSculpt(rig,kind,code,phase,time,stride,speed,seats,souls,missing,corpse,afterThrow,unwind);
  const j=rig.joints;
  const low=code===ANIM.crawl, dead=code===ANIM.down||corpse, walk=dead?0:min(1,speed*1.35);
  const breathe=dead?0:sin(time*2.9), swing=dead?0:sin(stride)*walk;
  const strike=code===ANIM.strike || code===ANIM.repair || code===ANIM.sweep || code===ANIM.capture;
  const lift=strike?ease(phase,0,.36)-ease(phase,.43,.61):0;
  const hit=strike?ease(phase,.35,.54)-ease(phase,.56,.99):0;
  const reach=code===ANIM.leap, roll=code===ANIM.vault;
  const tuck=dead?0:roll?sin(PI*phase):reach?.58:!strike?.58*(1-walk):0;
  j.base.offset.y=.034*swing*swing-.44*tuck-(low?.56:0);
  j.base.rotation.x=roll?phase*2*PI:low?1.21:0;
  j.chest.rotation.set(.024*breathe+.23*tuck+.13*walk+.43*hit-.18*lift, .105*swing+.43*(hit-lift),.038*swing);
  if(dead)j.chest.rotation.set(.14,.08,.03);
  j.head.rotation.set(-.06*breathe-.1*walk-.21*tuck-(low?.75:0),.11*breathe-.085*swing,.025*breathe);
  j.ear.rotation.y=.56*breathe;
  j.clappers.rotation.x=.27*swing-.19*tuck;
  for(const s of TWO) {
    const h=j['hip'+s], k=j['knee'+s], arm=j['arm'+s], fore=j['elbow'+s];
    const step=s*swing;
    if(low){h.rotation.x=-.98+step*.63;k.rotation.x=1.49-.57*step}
    arm.rotation.x=-.42*step-.08-.13*walk;
    fore.rotation.x=-.17-.16*walk;
    if(low||reach||roll||code===ANIM.climb)arm.rotation.x=-1.63+.64*step;
    if(dead)arm.rotation.set(-.49,0,s*.87);
  }
  if(j.tailEnd) {
    // Finish the flight facing forward before starting the landing roll.
    if(reach)j.base.rotation.x=.57*sin(PI*phase);
    j.ear.rotation.y*=.22;
    j.clappers.rotation.x*=.55;
    j.tail.rotation.y=.17*breathe+.14*swing;
    j.tailEnd.rotation.z=dead?0:.18*sin(time*3-.6)+.19*swing;
    let floor=Infinity;
    for(const s of TWO) {
      const thigh=j['hip'+s], shin=j['knee'+s], foot=j['ankle'+s];
      const arm=j['arm'+s], fore=j['elbow'+s];
      if(!low){
        const bend=max(0,-s*cos(stride))*walk;
        thigh.rotation.x=.49*s*swing-.39*bend-.68*tuck;
        shin.rotation.x=1.17*tuck+.88*bend;
      }
      const a=thigh.rotation.x, b=a+shin.rotation.x;
      foot.rotation.x=-b;
      // Keep the lower foot planted as the pre-bent legs compress.
      const h=thigh.origin,k=shin.origin,f=foot.origin;
      floor=min(floor,(k.y-h.y)*(cos(a)-1)-(k.z-h.z)*sin(a)
        +(f.y-k.y)*(cos(b)-1)-(f.z-k.z)*sin(b));
      arm.rotation.z=-s*(.47-.05*breathe-.12*walk-.16*lift);
      fore.rotation.x-=.2;
      if(s<0 && strike){
        arm.rotation.x=-.08-1.14*lift-1.15*hit;
        fore.rotation.x=-.37-.85*lift+.09*hit;
      }
    }
    if(!low)j.base.offset.y=-floor;
  }
}

// The fitted actors are already packed in the vertex shader's format.
// Adapt the original two-weight Imp and older rigs once, at load time.
// Wound plates use this same palette so their equipment follows the body.
export function hostSkin(geo:T.BufferGeometry) {
  const {_bones,_blend,_joint,_second,_mix,position}=geo.attributes;
  if(_bones && _blend)return {bones:_bones,weights:_blend};
  const bones=new T.BufferAttribute(new Uint8Array(position.count*4),4);
  const weights=new T.BufferAttribute(new Float32Array(position.count*4),4);
  for(let i=0;i<position.count;i++){
    const mix=_mix.getX(i);
    bones.setXY(i,_joint.getX(i),_second.getX(i));
    weights.setXY(i,1-mix,mix);
  }
  return {bones,weights};
}

class Formation extends Batch {
  rig:HostRig;
  private surface:T.MeshStandardMaterial;
  private shadow = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  private poses:{value:T.DataTexture};
  constructor(actor:T.Mesh,map:T.Texture) {
    const geo=actor.geometry, count=geo.attributes.position.count;
    const {bones,weights}=hostSkin(geo);
    const shade=new T.BufferAttribute(new Uint8Array(count*3).fill(1),3);
    const finish=new T.BufferAttribute(new Int8Array(count*4),4);
    const names=Object.keys(JSON.parse(actor.userData.pivots));
    for(let i=0;i<count;i++){
      const joint=names[bones.getX(i)];
      if(joint.startsWith('light'))finish.setX(i,8);
      // Reserve a negative surface ID for embers on the furnace, basalt and fur.
      // Keep aS.w at zero: the shared vertex and shadow passes use it for wind.
      if(actor.name==='infernalGolem' || actor.name==='hellhound' || joint==='belly' || joint==='fuse' || joint==='grate')
        finish.setX(i,-1);
    }
    geo.setAttribute('_bones',bones);geo.setAttribute('_blend',weights);
    geo.setAttribute('aCol',shade);geo.setAttribute('aS',finish);
    geo.setAttribute('aOff',new T.BufferAttribute(new Uint8Array(count*3),3));
    const surface=modelMaterial(new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.78}));
    surface.color.setScalar(1.42);
    super(geo,{mat:surface});
    this.surface=surface;
    this.rig=new HostRig(JSON.parse(actor.userData.pivots));
    this.poses={value:palette(this.rig.order.length,16)};
    this.shadow.onBeforeCompile=depth.onBeforeCompile;
    animate(surface,this.poses,false);
    // Preserve the mesh's actual orange fissures at night. Keep the same
    // shadow and instancing paths, without adding an emissive texture.
    const skinned=surface.onBeforeCompile;
    surface.customProgramCacheKey=()=>'lb-host';
    surface.onBeforeCompile=(shader,renderer)=>{
      skinned.call(surface,shader,renderer);
      shader.fragmentShader=shader.fragmentShader.replace('totalEmissiveRadiance += fGlow;', `
        totalEmissiveRadiance += fGlow;
        vec3 cinder = diffuseColor.rgb;
        float hot = smoothstep(.35,.9,cinder.r) * smoothstep(.18,.66,cinder.r-cinder.b*4.);
        totalEmissiveRadiance += cinder * (.5 * max(0., -vS.x) * hot);
      `);
    };
    animate(this.shadow,this.poses,true);
    this.mesh.customDepthMaterial=this.shadow;
  }
  stamp(m:T.Matrix4) {
    let data=this.poses.value;
    if(this.n===data.image.height){
      const old=data;
      data=this.poses.value=palette(this.rig.order.length,this.n*2);
      data.image.data!.set(old.image.data!);
      old.dispose();
    }
    this.rig.write(data.image.data as Float32Array,this.n*this.rig.order.length*16);
    this.put(m);
  }
  override end() {super.end();if(this.n)this.poses.value.needsUpdate=true}
  override dispose() {super.dispose();this.surface.dispose();this.shadow.dispose();this.poses.value.dispose()}
}

export class InfernalHost {
  private models = new Map<InfernalKind,Formation>();
  private loading = new Set<InfernalKind>();
  private atlases = new Map<string,Promise<T.Texture>>();
  private gone=false;
  private rec?: Recording|null;
  private events=new Map<string,SimEvent[]>();
  private seen=0;
  private log:SimEvent[]=[];
  private effects?:InfernalEffects;
  private readonly passenger = new T.Matrix4();
  private group:T.Group;
  redraw?:()=>void;
  constructor(group:T.Group) { this.group=group }
  private async request(type:InfernalKind,retry=new Retry()) {
    if(typeof window==='undefined'||this.gone||this.loading.has(type))return;
    this.loading.add(type);
    if(type==='infernalGolem')void this.request('imp');
    try {
      const page=type;
      let atlas=this.atlases.get(page);
      if(!atlas){
        atlas=new T.TextureLoader().loadAsync('/actors/infernal/'+page+'.webp').catch(e=>{this.atlases.delete(page);throw e});
        this.atlases.set(page,atlas);
      }
      const [map,asset]=await Promise.all([atlas,loader.loadAsync('/actors/'+type+'.glb')]);
      const mesh=asset.scene.children[0] as T.Mesh<T.BufferGeometry,T.Material>;
      mesh.material.dispose();
      if(this.gone){mesh.geometry.dispose();return}
      map.colorSpace=T.SRGBColorSpace; map.flipY=false;
      const model=new Formation(mesh,map);
      this.models.set(type,model); this.group.add(model.mesh);
      this.redraw?.();
    }catch(e){
      console.warn('Retrying Infernal Host model',type,e);
      this.loading.delete(type);
      retry.later(()=>void this.request(type,retry));
    }
  }
  begin(r:Recording|null,tick:number) {
    if(this.rec!==r || (r && this.seen>r.events.length)){
      this.rec=r;this.seen=0;this.events.clear();this.log.length=0;
      if(r)for(const g of r.scenario.groups)if(isInfernalKind(g.type))void this.request(g.type);
    }
    if(r)while(this.seen<r.events.length){
      const e=r.events[this.seen++];
      if(!e.infernal && (e.type!=='blast' || !r.bodies.some(b=>b.id===e.id && b.type==='cinderborn')))continue;
      this.log.push(e);
      let list=this.events.get(e.id);
      if(!list)this.events.set(e.id,list=[]);
      list.push(e);
    }
    if(!this.effects && (this.log.length || this.loading.size))this.effects=new InfernalEffects(this.group,()=>this.redraw?.());
    this.effects?.begin(r,tick,this.log);
    for(const model of this.models.values())model.begin();
  }
  draw(kind:InfernalKind,b:BodyMeta,a:Float32Array,tick:number,time:number,seed:number,speed:number,distance:number,fi:number) {
    const model=this.models.get(kind);
    if(!model){void this.request(kind);return false}
    const size=b.dims[0]+b.dims[1],code=Math.floor(a[8]+.001);
    let seats=INFERNAL_RIDERS as number, souls=0, missing=false;
    let latest:SimEvent|undefined;
    for(const e of this.events.get(b.id)??[]){
      if(e.tick>tick)break;
      latest=e;
      if(e.infernal==='spill')missing=true;
      else if(e.infernal==='seats'||e.infernal==='throw'||e.infernal==='windup')seats=e.power??seats;
      else if(e.infernal==='soul')souls=e.power??0;
      else if(e.type==='blast'&&kind==='cinderborn')return true;
    }
    const unwind=code===ANIM.move && kind!=='imp' && this.rec && !pen.ghost
      ? swingRelease(this.rec.frames,b.slot,fi,tick) : undefined;
    poseHost(model.rig,kind,code,max(0,a[8]-code),time+seed*5,seed*6+hostPhase(kind,distance/size),speed,seats,souls,missing,tick>=b.died,
      latest?.infernal==='throw' ? (tick-latest.tick)/HZ : Infinity,unwind);
    q.fromArray(a,3).normalize();
    pos.set(a[0],a[1],a[2]).add(v.set(0,-size,0).applyQuaternion(q));
    transform.compose(pos,q,v.setScalar(size));
    // The basalt sculpt has empty seats. Stamp the same rigged Imp used on foot.
    const imps=kind==='infernalGolem' && !missing && seats>0 ? this.models.get('imp') : undefined;
    if(kind==='chainFiend' && code===ANIM.pull && this.rec && !pen.ghost)
      this.effects?.aim(this.rec,tick,model.rig,transform,latest);
    model.stamp(transform);
    if(imps){
      for(let i=0;i<seats;i++){
        const rider=model.rig.joints['rider'+i];
        // The seat follows the hand until the simulation emits a flying Imp.
        pos.copy(rider.origin).applyMatrix4(rider.matrix);
        this.passenger.makeRotationFromEuler(rider.rotation).setPosition(pos)
          .scale(v.setScalar(.55/size)).premultiply(transform);
        poseHost(imps.rig,'imp',ANIM.move,0,time+seed+i,0,0,0,0,false);
        imps.stamp(this.passenger);
      }
    }
    if(this.rec && !pen.ghost)this.effects?.draw(this.rec,tick,b,code,model.rig,transform,latest);
    return true;
  }
  end(){for(const model of this.models.values())model.end();this.effects?.end()}
  dispose(){
    this.gone=true;
    this.effects?.dispose();
    for(const model of this.models.values())model.dispose();
    for(const atlas of this.atlases.values())void atlas.then(t=>t.dispose(),()=>{});
    this.atlases.clear();
  }
}

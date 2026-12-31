// The same ten meshes are used by the guide, yard and replay. Each instance
// occupies one row of the existing actor palette, including all three riders.
import * as T from 'three';
import { ANIM, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import { isInfernalKind, type InfernalKind } from '../../sim/roster.ts';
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
// Apply a local rotation about a pivot without inheriting the chest a second
// time. A passenger and the throwing arm have the same grandparent.
function followJoint(point:T.Vector3, joint:Joint) {
  return point.sub(joint.origin).applyEuler(joint.rotation).add(joint.origin).add(joint.offset);
}
export function poseHost(rig:HostRig, kind:InfernalKind, code:number, phase:number, time:number, stride:number,
  speed:number, seats:number, souls:number, missing:boolean, corpse=false) {
  rig.reset();
  const j=rig.joints;
  const low=code===ANIM.crawl, fly=kind==='gargoyle' && (code===ANIM.wall || code===ANIM.roof || code===ANIM.strike);
  const dead=code===ANIM.down || corpse, walk=dead||fly ? 0 : min(1,speed*1.35);
  const breathe=dead?0:sin(time*2.9), swing=dead?0:sin(stride)*walk;
  const strike=code===ANIM.strike || code===ANIM.repair || code===ANIM.sweep || code===ANIM.capture;
  const lift=strike?ease(phase,0,.36)-ease(phase,.43,.61):0;
  const hit=strike?ease(phase,.35,.54)-ease(phase,.56,.99):0;
  const reach=kind==='imp' && code===ANIM.leap, roll=kind==='imp' && code===ANIM.vault;
  const load=kind==='infernalGolem' && code===ANIM.throw ? phase : 0;
  const call=kind==='succubus' && code===ANIM.shoot?sin(PI*phase):0;
  const hook=kind==='chainFiend' && code===ANIM.pull?sin(PI*phase):0;
  const reaper=kind==='soulReaper', hound=kind==='hellhound';
  const sit=hound && code===ANIM.cower ? ease(phase,0,.45) : 0;
  const tuck=kind==='imp' && !dead ? roll?sin(PI*phase):reach?.58:!strike?.58*(1-walk):0 : 0;
  j.base.offset.y=(reaper?.044*breathe:.034*swing*swing)-.44*tuck-.37*sit-(low?.56:0);
  j.base.rotation.x=roll?phase*2*PI:reach?phase*PI*1.3:fly?code===ANIM.roof?.91:.39:low?1.21:0;
  j.chest.rotation.set(.024*breathe+.23*tuck+.13*walk+.43*hit-.18*lift-.49*sit, .105*swing+.43*(hit-lift),.038*swing);
  if(reaper)j.chest.rotation.set(0,.07*swing,0);
  if(dead)j.chest.rotation.set(.14,.08,.03);
  j.head.rotation.set(-.06*breathe-.1*walk-.21*tuck-(low?.75:0),.11*breathe-.085*swing,.025*breathe);
  if(j.tail)j.tail.rotation.y=.38*breathe;
  if(j.office)j.office.rotation.x=-.55*hit+.23*lift;
  if(j.clappers)j.clappers.rotation.x=.27*swing-.19*tuck;
  if(j.ear)j.ear.rotation.y=.56*breathe;
  for(const s of TWO) {
    const h=j['hip'+s], k=j['knee'+s], arm=j['arm'+s], fore=j['elbow'+s];
    const step=s*swing, bend=max(0,-s*cos(stride))*walk;
    h.rotation.x=.56*step-.45*bend-1.34*tuck-.94*sit+(fly?.72:0);
    k.rotation.x=.89*bend+2.29*tuck+1.61*sit+(fly?.47:0);
    if(low){h.rotation.x=-.98+step*.63;k.rotation.x=1.49-.57*step}
    if(hound){
      j['hip'+s+'F'].rotation.x=-.64*step+.4*sit;
      j['knee'+s+'F'].rotation.x=.6*bend;
      continue;
    }
    arm.rotation.x=-.42*step-.08-.13*walk;
    fore.rotation.x=-.17-.16*walk;
    arm.rotation.z=s*(.12+.04*breathe);
    if(s<0) {
      arm.rotation.x-=1.88*lift+.84*hit+call*1.55;
      fore.rotation.x-=lift*.75+hit*.11+.55*call;
      arm.rotation.z-=.35*lift+.68*call;
      if(kind==='hellsmith' && strike && phase<.34)arm.rotation.x+=.35*sin(phase*PI*12);
      if(load){
        arm.rotation.x=-1.22*ease(load,0,.45)-1.62*ease(load,.54,.83)+1.34*ease(load,.84,1);
        fore.rotation.x=-.65*sin(load*PI);
        arm.rotation.z=-.34*sin(load*PI);
      }
      if(reaper)arm.rotation.x=-.29+.28*sin(time*3);
    } else {
      arm.rotation.x-=hook*1.27+call*1.01;
      if(reaper)arm.rotation.x=-.16-1.1*lift-.67*hit;
      if (kind==='chainFiend') arm.rotation.x-=1.24*lift+.71*hit;
    }
    if(low||reach||roll||code===ANIM.climb)arm.rotation.x=-1.63+.64*step;
    if(dead)arm.rotation.set(-.49,0,s*.87);
    const wing=j['wing'+s];
    if(wing) {
      wing.rotation.y=s*(dead?.92:fly?.09+.52*sin(time*8):-.04+.11*breathe);
      wing.rotation.z=s*(fly?.38*cos(time*8):.068*breathe);
    }
  }
  if(kind==='imp' && j.tailEnd) {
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
  if(hound) {
    for(const s of TWO) j['ear'+s].rotation.x=-.52*(1-sit);
    j.head.rotation.x=.19*(1-sit)-.41*hit;
    j.head.rotation.y=.43*sin(time*4)*walk;
    j.leash.rotation.x=.24*sin(stride)*walk-.28;
    j.chest.rotation.x-=.2*hit;
  }
  if(j.belly) {
    const burn=code===ANIM.wall?phase:0;
    j.belly.scale=1+.33*sin(burn*PI*.67)-.56*ease(burn,.88,1);
    j.fuse.scale=1-.97*burn;
    for(let i=0;i<6;i++) j['vent'+i].scale=burn>i/7?1.38:.57;
  }
  if(j.glove) {
    j.glove.rotation.set(-.22-call*.52,call*.44,.22*sin(phase*PI*2)*call);
    j.drop.offset.x=.103*sin(phase*PI*4)*call;
    j.drop.offset.y=.104*call;
    for(const s of TWO)j['ribbon'+s].rotation.z=s*(.14*breathe+.64*call);
  }
  if(j.cage) {
    for(const s of TWO) j['spur'+s].rotation.x=.94*(1-hook);
    j.drum.rotation.x=hook*PI*2.5;
    j.tooth.scale=hook>.012?.001:1;
    j.cage.rotation.z=.45*swing+.4*hook;
    j.prisoner.scale=walk>.1||hook>.1?1:.001;
  }
  if(j.pack) {
    j.pack.scale=1+.32*lift;
    j.grate.scale=1+.22*lift+.14*hit;
  }
  if(j.chapel) {
    j.chapel.rotation.x=.72*sin(time*3);
    for(let i=0;i<6;i++){
      j['light'+i].scale=i<souls?1:.001;
      j['strip'+i].scale=i<souls?1:.001;
      j['strip'+i].rotation.z=.07*sin(time*4+i);
    }
  }
  if(j.basket) {
    j.basket.scale=missing?.001:1;
    j.toll.rotation.z=load?.93*sin(load*PI*4):.11*swing;
    for(let i=0;i<INFERNAL_RIDERS;i++){
      const rider=j['rider'+i];
      if(i>=seats)rider.scale=.001;
      else if(load && i===seats-1) {
        const slide=ease(load,0,.54), fling=ease(load,.92,1);
        const hand=followJoint(followJoint(v.set(-.7,.7,.34),j['elbow-1']),j['arm-1']);
        hand.y+=.1;
        // Meet the capsule at the simulator's release position.
        hand.lerp(pos.set(-.8/2.35,3.6/2.35-.16,1.1/2.35),fling);
        // Leave the seat, run down the chain, and travel with the hand.
        rider.offset.copy(hand).sub(rider.origin).multiplyScalar(slide);
        rider.offset.x-=.23*sin(slide*PI);
        rider.offset.y+=.052*sin(slide*PI*6);
        rider.rotation.x=.28*sin(load*PI*6);
      } else rider.rotation.z=.14*sin(time*4+i);
    }
  }
}

class Formation extends Batch {
  rig:HostRig;
  private surface:T.MeshStandardMaterial;
  private shadow = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  private poses:{value:T.DataTexture};
  constructor(actor:T.Mesh,map:T.Texture) {
    const geo=actor.geometry, count=geo.attributes.position.count;
    const bones=new T.BufferAttribute(new Float32Array(count*4),4),weights=bones.clone();
    const shade=new T.BufferAttribute(new Float32Array(count*3).fill(1),3);
    for(let i=0;i<count;i++){
      const mix=geo.attributes._mix.getX(i);
      bones.setXY(i,geo.attributes._joint.getX(i),geo.attributes._second.getX(i));
      weights.setXY(i,1-mix,mix);
      if(actor.name==='imp'||geo.attributes.uv.getX(i)>=.5)continue;
      const tile=Math.floor(geo.attributes.uv.getX(i)*8)+4*Math.floor(geo.attributes.uv.getY(i)*8);
      if(tile===14 || tile===15)shade.setXYZ(i,2.4,2.4,2.4);
    }
    geo.setAttribute('_bones',bones);geo.setAttribute('_blend',weights);
    geo.setAttribute('aCol',shade);geo.setAttribute('aS',new T.BufferAttribute(new Float32Array(count*4),4));
    geo.setAttribute('aOff',new T.BufferAttribute(new Float32Array(count*3),3));
    const surface=modelMaterial(new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.78}));
    surface.color.setScalar(1.42);
    super(geo,{mat:surface});
    this.surface=surface;
    this.rig=new HostRig(JSON.parse(actor.userData.pivots));
    this.poses={value:palette(this.rig.order.length,16)};
    this.shadow.onBeforeCompile=depth.onBeforeCompile;
    animate(surface,this.poses,false);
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
      const page=type==='imp'?'imp':'host';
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
  draw(kind:InfernalKind,b:BodyMeta,a:Float32Array,tick:number,time:number,seed:number,speed:number,distance:number) {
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
    poseHost(model.rig,kind,code,max(0,a[8]-code),time+seed*5,seed*6+distance*4.18/size,speed,seats,souls,missing,tick>=b.died);
    q.fromArray(a,3).normalize();
    pos.set(a[0],a[1],a[2]).add(v.set(0,-size,0).applyQuaternion(q));
    transform.compose(pos,q,v.setScalar(size));
    // Keep the baked passengers as a fallback until the detailed Imp loads.
    const imps=kind==='infernalGolem' && !missing && seats>0 ? this.models.get('imp') : undefined;
    if(imps)for(let i=0;i<seats;i++)model.rig.joints['rider'+i].scale=.001;
    model.stamp(transform);
    if(imps){
      for(let i=0;i<seats;i++){
        const rider=model.rig.joints['rider'+i];
        // Reuse the animated seat pivot, without inheriting the hidden proxy's scale.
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

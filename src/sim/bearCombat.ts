import type {Person, Units} from './units.ts';
import {ANIM, HZ} from './tune.ts';
import {clawless} from './limbs.ts';

// One clock drives both sides of a hold. Damage is split across contact and
// two delayed bites, giving a nearby ally time to take the bear off its prey.
export const BEAR = {
  hp: 9, pace: 1.28, reach: 1.53, swipe: 72, damage: 3, bracedDamage: 2,
  rush:44, drag:23, plant:50, first:72, last:114, end:126, recoil:59,
};
type Hold = {bear:Person; prey:Person; start:number};
const rescuers=new Set(['footman','axeman','shield','captain','guard','knight','blackKnight','orc']);
const standing=(p:Person)=>!p.b.gone && p.hp>0 && !p.mem.hidden &&
  !['climb','recovering','fallen','down'].includes(p.state) && !p.leap && !p.vault;
const gap=(a:Person,b:Person)=>Math.hypot(b.x-a.x,b.z-a.z);
function visible(us:Units,a:Person,b:Person){
  return Math.abs(a.y-b.y)<1.12 && us.sim.shots.sees(us.at(a),us.at(b));
}
function impulse(p:Person,x:number,z:number){
  p.b.rb.applyImpulse({x:p.mass*x,y:0,z:p.mass*z},true);
}

export class BearCombat {
  private holds=new Map<Person,Hold>();
  private pinned=new Set<Person>();
  held(p:Person){return this.pinned.has(p)}
  busy(b:Person){return this.holds.has(b)}

  // Never immobilize through a closing gate or after a collapse or death.
  private release(us:Units,h:Hold,helper?:Person){
    const {bear,prey,start}=h,S=us.sim;
    this.holds.delete(bear);
    this.pinned.delete(prey);
    bear.mem.rush=0;
    bear.mem.scan=0;
    bear.mem.prey=null;
    bear.face=us.at(helper??prey);
    bear.mem.rest=S.tick+(helper?BEAR.recoil:34);
    prey.mem.safeFromPin=S.tick+3*HZ;
    us.sim.exchange({tick:S.tick,from:bear.b.slot,to:prey.b.slot,bash:false,
      result:'grapple',bear:helper?'rescue':'release',start,pos:us.at(prey)});
    if(helper){
      S.emit('order',prey.id,us.name(helper)+' freed '+us.name(prey)+' from the bear',us.at(prey),{other:helper.id});
      if(standing(bear)){
        const d=gap(bear,helper)||1;
        impulse(bear,(bear.x-helper.x)/d*1.42,(bear.z-helper.z)/d*1.42);
      }
    }
  }

  interrupted(us:Units,bear:Person,source:string){
    const h=this.holds.get(bear);
    if(!h)return;
    const ally=us.find(source);
    const saved=ally && ally!==h.prey && !ally.b.animal && ally.side===h.prey.side && h.prey.hp>0;
    if(saved || bear.hp<=0)this.release(us,h,saved?ally:undefined);
  }

  check(us:Units){
    for(const h of this.holds.values()){
      const {bear,prey}=h;
      if(!standing(bear)||prey.b.gone||prey.hp<=0||prey.state!=='fallen'||
          gap(bear,prey)>2.05||!visible(us,bear,prey))this.release(us,h);
    }
  }

  // Active melee soldiers may divert a few steps. Keep normal navigation,
  // weapon timing, morale, and line of sight. A missed swing never frees anyone.
  help(us:Units,u:Person){
    if(!this.holds.size && !u.mem.rescuing)return false;
    let target:Person|undefined,best=3.7;
    if(rescuers.has(u.type) && !u.engine && !u.seat && !u.mem.hidden &&
       u.state!=='retreat' && u.state!=='capture' && u.state!=='return'){
      for(const {bear,prey} of this.holds.values()){
        const d=gap(u,bear);
        if(prey.side===u.side && d<best && visible(us,u,bear)){target=bear;best=d}
      }
    }
    if(!target){
      if(u.mem.rescuing){u.mem.rescuing=null;us.go(u,null);u.face=null;u.next=us.sim.tick;u.plannedAt=-1}
      return false;
    }
    const bear=target,reason='Freeing '+us.name(this.holds.get(bear)!.prey)+' from the bear';
    u.mem.rescuing=bear.id;
    us.note(u,'fight',reason);
    u.face=us.at(bear);
    if(best>1.53){
      us.go(u,{x:bear.x,y:us.feet(bear),z:bear.z,r:1.1,why:reason});
      u.pose=ANIM.move;u.poseT=0;
      if(u.plannedAt<0)us.plan(u);
    }else{
      us.go(u,null);us.root(u);
      us.swing(u,u.type==='knight'?44:60,ANIM.strike,()=>{
        if(this.holds.has(bear) && gap(u,bear)<=1.53 && visible(us,u,bear))
          us.hurt(bear,u.type==='knight'?2:1,u.id,us.name(u)+' broke the bear’s grip','cut');
      },bear);
    }
    return true;
  }

  handle(us:Units,b:Person){
    const S=us.sim,t=S.tick,h=this.holds.get(b);
    if(!h){
      if(t>=Number(b.mem.rest??0))return false;
      us.go(b,null);us.root(b);
      us.note(b,'wait','Backing off to reassess');
      return true;
    }
    const {prey:p,start}=h,age=t-start,d=gap(b,p)||1,x=(p.x-b.x)/d,z=(p.z-b.z)/d;
    us.go(b,null);us.root(b);b.face=us.at(p);
    if(age===BEAR.drag){
      p.b.rb.setAngularDamping(3);p.b.rb.setLinearDamping(2.4);
      us.note(b,'fight','Dragging '+us.name(p));
    }
    if(age===BEAR.plant)us.note(b,'fight','Pinning '+us.name(p));
    if(age>=BEAR.drag && age<BEAR.plant){
      // Pull horizontally, never teleport either capsule. Ground friction,
      // obstacles and the weight of the victim limit the distance travelled.
      const v=p.b.rb.linvel(),toward=-(x*v.x+z*v.z);
      const dv=Math.max(0,Math.min(.235,(d-.72)*.52,(1.55-toward)*.34));
      impulse(p,-x*dv,-z*dv);
      if(d<1.55)impulse(b,-x*.092,-z*.092);
    }
    if(age===BEAR.first || age===BEAR.last){
      us.hurt(p,1,b.id,'Pinned by '+us.name(b),'cut','body');
      S.exchange({tick:t,from:b.b.slot,to:p.b.slot,bash:false,result:'hit',bear:'maul',start,pos:us.at(p)});
    }
    if(age>=BEAR.end||p.hp<=0)this.release(us,h);
    return true;
  }

  strike(us:Units,b:Person,p:Person,valid:()=>boolean){
    const S=us.sim,t=S.tick;
    if(b.mem.swung!==t-1 || (t-Number(b.mem.swing))%Number(b.mem.every)===0){
      b.mem.rush=b.mem.runAt && t-Number(b.mem.runAt)<20 && Math.hypot(b.vx,b.vz)>1.05 &&
        p.size<2 && p.type!=='zombear' && p.type!=='warg' && t>=Number(p.mem.safeFromPin??0) && standing(p) && !this.held(p)?1:0;
      b.mem.runAt=0;
    }
    const weak=clawless(b),charge=!!b.mem.rush && !weak;
    us.note(b,'fight',(charge?'Charging ':'Swiping at ')+us.name(p));
    us.swing(b,charge?BEAR.rush:BEAR.swipe,ANIM.strike,()=>{
      if(!valid()||this.held(p))return;
      const heavy=p.type==='knight'||p.type==='shield'||p.type==='guard'||p.type==='troll'||p.type==='zombear';
      const brace=heavy && p.limp>=.94 && p.hp>p.maxHp*.5;
      const d=gap(b,p)||1,x=(p.x-b.x)/d,z=(p.z-b.z)/d;
      if(charge && standing(p) && !brace && p.size<2){
        us.hurt(p,1,b.id,'Bowled over by '+us.name(b),'cut','body');
        if(p.hp<=0)return;
        us.topple(p,'Pinned by '+us.name(b),b.id);
        p.mem.flung=1;
        p.b.rb.setAngvel({x:z*4.5,y:0,z:-x*4.5},true);
        impulse(p,x*1.8,z*1.8);
        this.holds.set(b,{bear:b,prey:p,start:t});this.pinned.add(p);
        us.note(b,'fight','Holding down '+us.name(p));
      }else{
        const force=brace?1.5:heavy?2.45:3.45;
        if(p.type!=='golem'&&p.type!=='dornak')impulse(p,x*force*(weak?.6:1),z*force*(weak?.6:1));
        us.hurt(p,(brace?BEAR.bracedDamage:BEAR.damage)-+weak,b.id,(charge?'Charged by ':'Struck by ')+us.name(b),'cut');
        if(p.hp>0 && !brace && !weak && p.size<2)us.topple(p,'Knocked over by '+us.name(b),b.id);
      }
    },p,charge?'rush':undefined);
  }
}

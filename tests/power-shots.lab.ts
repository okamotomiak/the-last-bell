// How often shots hit somebody of ordinary build who stands still, for the power charts of the field guide. Each prints one line for a distance.
//   node --experimental-strip-types tests/power-shots.lab.ts archer post 0 4,6,8,10,12,14,15,16,18,20,22,24 18000 > <folder>/archer
//   the same with "bowman raid 0" > bowman, "archer saddle 0" > mounted, and "longbow post 1" from 14 metres on > longbow. Nearer, a longbow shoots like a bow.
import { RAPIER, D, yard, Simulation } from './people.lab.ts';
import { aimError } from '../src/sim/ranges.ts';
const [,, who='longbow', how='post', plunge='1', dists='14,15,20,26,32', N='1500']=process.argv;
for (const d of dists.split(',').map(Number)) {
 const bp:any=D('timber',[]); bp.units=[{id:who+'-1',kind:who,x:0,y:0,z:-1,yaw:0}];
 const s:any=new Simulation(RAPIER,bp,yard([],{id:'sandbox',duration:99999,units:[who]} as any)); for(let i=0;i<60;i++)s.step();
 const U=s.units; const had=new Set(U.list); U.recruit('bowman',0,d-1); s.step(); const f=U.list.find((x:any)=>!had.has(x)&&x.type==='bowman'),u=U.list.find((x:any)=>x.type===who);
 const base=f.b.rb.translation().y, uy=u.b.rb.translation().y; let hit=0,shot=0; const ids=new Set<number>(); const seen=new Set<number>();
 const old=s.shot.bind(s); s.shot=(k:any)=>{ if(k.end!==Infinity&&!seen.has(k.id)&&ids.has(k.id)){seen.add(k.id); if(k.hit===f.id)hit++;} old(k)};
 U.arrow=()=>{}; U.think=()=>{};
 for(let i=0;i<+N;i++){ for(const [p,z,y] of [[u,-1,uy],[f,d-1,base]] as any){p.b.rb.setTranslation({x:0,y,z},true);p.b.rb.setLinvel({x:0,y:0,z:0},true);p.b.rb.setAngvel({x:0,y:0,z:0},true);p.x=0;p.z=z;p.y=y;p.vx=p.vz=0;p.hp=p.maxHp;p.state=p===u?'guard':'seek';p.mem={};p.pose=0;p.climb=null;p.stamina=1;}
  if(i%3===0){const n=s.shots.n; if(U.loose(u,[f.x,f.y+.15,f.z],f,aimError(how as any,d),false,plunge==='1')&&s.shots.n>n){ids.add(s.shots.n);shot++}} s.step(); if(s.ended){console.log('ended');break} }
 for(let i=0;i<300;i++)s.step();
 console.log(who,how,plunge,d,shot,seen.size,(hit/Math.max(1,seen.size)).toFixed(3));
}

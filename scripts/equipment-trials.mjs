// node --experimental-strip-types scripts/equipment-trials.mjs [pairs] [role ...]
import {writeFileSync} from 'node:fs';
import { RAPIER, D, yard, Simulation } from '../tests/people.lab.ts';
import { equipment } from '../src/sim/equipment.ts';
import { UNIT_SPEC } from '../src/sim/model.ts';

const roles = {
  archer:['bowman',3,12], guard:['footman',3,4], knight:['footman',6,4],
  crossbow:['footman',6,21], longbow:['footman',6,32], pikeman:['footman',4,7],
  griffinKnight:['footman',6,11], vanguard:['troll',1,9], mountainMage:['footman',6,17],
};
if(process.env.SECOND) Object.assign(roles,{archer:['bowman',2,15],guard:['footman',1,5],knight:['footman',1,5],crossbow:['footman',4,14],longbow:['footman',6,22],pikeman:['warg',1,9]});
function trial(kind, seed, equipped) {
  const [foe,n,z]=roles[kind], bp=D('timber',[]);
  bp.seed=seed;
  bp.units=[{id:kind+'-1',kind,x:0,y:0,z:kind==='longbow'?-9:-3,yaw:0,...(equipped?{equipment:kind}:{})}];
  const s=new Simulation(RAPIER,bp,yard([],{id:'survival',duration:60,yard:{x0:-15,x1:15,z0:-14,z1:44},bell:[0,0,-11]}));
  try {
    const u=s.units.home[0], foes=Array.from({length:n},(_,i)=>s.units.recruit(foe,(i%3-(Math.min(3,n)-1)/2)*1.1,z+Math.floor(i/3)*1.3));
    const frames=[], fired=new Set(); let shots=0, alive=0, first=0;
    for(let t=0;t<1200&&!s.ended;t++) {
      s.step(); const d=s.drain();
      for(const shot of d.shots) if(shot.by===u.id&&!fired.has(shot.id)){fired.add(shot.id);shots++;first ||= t+1;}
      if(process.env.TRACE && t%3===0) frames.push([u,...foes].map(o=>[o.x,o.z,Math.max(0,o.hp)]));
      if(u.hp>0) alive++;
      if(u.hp<=0&&!shots || foes.every(o=>o.hp<=0))break;
    }
    if(process.env.TRACE) writeFileSync(process.env.TRACE+kind+seed+Number(equipped)+".json",JSON.stringify(frames));
    return [foes.reduce((a,o)=>a+Math.max(0,o.maxHp-Math.max(0,o.hp)),0),foes.filter(o=>o.hp<=0).length,Number(u.hp>0),alive/60,shots,first/60];
  } finally {s.free()}
}
const count=Number(process.argv[2]||20);
console.log('role,seed,equipped,price,enemy_hp_lost,kills,survived,seconds_alive,shots,first_shot_s');
for(const role of process.argv.length>3?process.argv.slice(3):Object.keys(roles)){
  for(let i=1;i<=count;i++) for(const on of [false,true]){
    const cost=UNIT_SPEC[role].cost+(on?equipment[role].cost:0);
    console.log([role,i,+on,cost,...trial(role,i,on)].join(','));
  }
}

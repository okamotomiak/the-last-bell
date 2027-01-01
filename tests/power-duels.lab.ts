// Who wins one against one, for the power charts of the field guide. By hand, in four parts at once, about half an hour in all:
//   node --experimental-strip-types tests/power-duels.lab.ts 0 4 4 <folder>     (then 1, 2 and 3 in place of 0)
//   node scripts/power-measured.mjs <folder> "<month day, year>"                 writes src/game/guide/powerMeasured.ts
import { RAPIER, D, yard, Simulation } from './people.lab.ts';
import type { Blueprint } from '../src/sim/model.ts';
import fs from 'node:fs';
import { FIGHTERS } from '../src/sim/roster.ts';
// one of each, 9 m apart on open ground, each kind on each side
const [,, part='0', of='1', N='4', dir='.']=process.argv, out:any[]=[];
// after a change to a few kinds: ONLY=gargoyle,chainFiend runs just the pairs they are in, for their own numbers
const ONLY=process.env.ONLY?.split(',');
const lost=(u:any)=>u.hp<=0||u.b.gone||u.state==='down'||u.state==='retreat';
FIGHTERS.forEach((a:string,i:number)=>{if(i%+of!==+part)return;for(const b of FIGHTERS){if(ONLY&&!ONLY.includes(a)&&!ONLY.includes(b))continue;for(let k=0;k<+N;k++){
const bp=D('timber',[]) as Blueprint;bp.units=[{id:a+'-1',kind:a,x:0,y:0,z:0,yaw:0}] as any;
const s:any=new Simulation(RAPIER,bp,yard([],{id:'sandbox',duration:200,units:[a]} as any));for(let i=0;i<100+k*7;i++)s.step();
const had=new Set(s.units.list);s.units.recruit(b,0,9);s.step();
const L=s.units.list.filter((x:any)=>!had.has(x)&&x.side==='raid'&&x.type===b),H=s.units.home.filter((x:any)=>x.type===a);let j=0;for(;j<2700&&!s.ended;j++){s.step();if(L.every(lost)||H.every(lost))break}
const hl=H.every(lost),rl=L.every(lost);out.push([a,b,hl===rl?.5:hl?0:1,+(j/60).toFixed(1),H.length,L.length]);s.free()}}
fs.writeFileSync(`${dir}/duel${part}.json`,JSON.stringify(out))});

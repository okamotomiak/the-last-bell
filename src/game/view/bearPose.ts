import { MathUtils } from 'three';
import { BEAR } from '../../sim/bearCombat.ts';
import type { Exchange } from '../../sim/tune.ts';
import { since, type Index } from '../recording.ts';

const s=MathUtils.smoothstep;
// Shared replay clock. A hold starts only on a confirmed knockdown, and
// release supersedes a bite even when both happened on the same tick.
export function struggle(e:Exchange,tick:number) {
  if(e.start===undefined)return;
  const exit=e.bear==='rescue'||e.bear==='release';
  const age=(exit?e.tick:tick)-e.start;
  const fade=exit?1-s(tick-e.tick,0,16):1;
  const bite=(at:number)=>s(age,at-14,at-6)-s(age,at-6,at+1);
  const pull=s(age,BEAR.drag,BEAR.drag+14)-s(age,BEAR.drag+14,BEAR.plant);
  const snap=bite(BEAR.first)+bite(BEAR.last);
  // What each bite does to him, and the two heaves between them: he jerks as it lands, and it wears off.
  const jolt=[[48,.6],[BEAR.first,1],[96,.6],[BEAR.last,1]].reduce((n,[at,k])=>n+k*(s(age,at-3,at+3)-s(age,at+3,at+18)),0);
  return {age,fade,pull,snap,jolt,bear:e.from};
}

export function pinned(ix:Index,slot:number,tick:number){
  const a=ix.exchanges;
  for(let i=since(a,tick+.001)-1;i>=0 && a[i].tick>=tick-BEAR.end-16;i--){
    const e=a[i];
    if(e.to===slot && e.start!==undefined)return struggle(e,tick);
  }
}

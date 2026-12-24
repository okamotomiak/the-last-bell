import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import {bench,blank,stock} from '../src/game/designer.ts';
import {applyTest,DesignTest} from '../src/game/designerTest.ts';
import {indexOf,newRecording} from '../src/game/recording.ts';
import {pinned} from '../src/game/view/bearPose.ts';
import {BEAR} from '../src/sim/bearCombat.ts';
import {SETTLE} from '../src/sim/tune.ts';
import {watch} from './over-wall.lab.ts';

await R.init();
function encounter(t:TestContext,kind:'footman'|'shield'|'golem'='footman'){
  const bp=blank(),part=stock(bp,'bear');
  part.y=.75;
  bp.pieces.push(part);
  const d=new DesignTest(R,bp),r=newRecording(1,bp,bench);
  t.after(()=>d.free());
  const advance=(n:number)=>applyTest(r,d.advance(n));
  advance(SETTLE);
  const us=d.sim.units,b=us.find(part.id)!,p=us.recruit(kind,0,4.5);
  for(let i=0;i<160 && p.hp===p.maxHp;i++)advance(1);
  assert.ok(p.hp<p.maxHp);
  return {b,p,us,r,advance,hit:d.sim.tick};
}

test('a running tackle leaves a rescue window, then two separate bites',t=>{
  const {p,advance,r,hit}=encounter(t);
  assert.equal(p.state,'fallen');
  assert.equal(p.hp,2);
  advance(BEAR.first-1);
  assert.equal(p.hp,2);
  advance(1);
  assert.equal(p.hp,1);
  advance(BEAR.last-BEAR.first+8);
  assert.equal(p.hp,0);
  const ix=indexOf(r);
  assert.deepEqual(ix.exchanges.filter(e=>e.bear==='maul').map(e=>e.tick-hit),[BEAR.first,BEAR.last]);
  assert.equal(pinned(ix,p.b.slot,hit-1),undefined);
  assert.equal(pinned(ix,p.b.slot,hit+BEAR.plant)?.age,BEAR.plant);
});

test('a nearby ally must land a blow to rescue, the freed soldier can fight again',t=>{
  const {b,p,us,advance,r,hit}=encounter(t);
  const helper=us.recruit('footman',b.x+1.25,b.z);
  advance(15);
  assert.match(helper.reason,/Freeing/);
  assert.ok(!r.events.some(e=>e.type==='order'));
  advance(120);
  assert.equal(p.hp,2);
  assert.ok(['fight','seek'].includes(p.state));
  const ix=indexOf(r);
  const rescue=ix.exchanges.find(e=>e.bear==='rescue')!;
  assert.equal(rescue.start,hit);
  assert.ok(ix.exchanges.some(e=>e.from===helper.b.slot && e.to===b.b.slot && e.tick===rescue.tick && e.result==='hit'));
  assert.equal(r.events.filter(e=>e.type==='order' && e.id===p.id && e.other===helper.id).length,1);
  assert.equal(pinned(ix,p.b.slot,rescue.tick+18)?.fade,0);
  assert.equal(pinned(ix,p.b.slot,rescue.tick-1)?.fade,1);
  assert.ok(!ix.exchanges.some(e=>e.bear==='maul'));
});

test('a healthy shield bearer braces against the first charge',t=>{
  const {p,advance,r}=encounter(t,'shield');
  assert.equal(p.hp,3);
  assert.notEqual(p.state,'fallen');
  advance(80);
  assert.equal(p.hp,1);
  assert.ok(!indexOf(r).exchanges.some(e=>e.bear==='maul'));
});

test('a dead bear cannot hold its victim or deliver delayed damage',t=>{
  const {b,p,advance,us}=encounter(t);
  us.hurt(b,99,'rock','Falling stone');
  advance(146);
  assert.equal(p.hp,2);
  assert.equal(p.state,'seek');
});

test('a forest golem takes a swipe without being pinned or toppled',t=>{
  const {p,r,b}=encounter(t,'golem');
  assert.notEqual(p.state,'fallen');
  const blows=indexOf(r).exchanges.filter(e=>e.from===b.b.slot && e.to===p.b.slot);
  assert.ok(blows.some(e=>e.result==='hit'));
  assert.ok(!blows.some(e=>e.bear==='rush'));
});

test('the sword is knocked out of the hand, lies still beside him while the bear holds him, and is taken up again',async t=>{
  const {b,p,us,advance,r,hit}=encounter(t);
  advance(60);us.recruit('footman',b.x+1.25,b.z);advance(150);
  const free=indexOf(r).exchanges.find(e=>e.bear==='rescue')!.tick,w=await watch(r,p.id),people=w.painter.people as unknown as {put(s:string,m:{elements:number[]},...a:unknown[]):void;draw(...a:unknown[]):void};
  let mine=false,at:number[]=[];const draw=people.draw,put=people.put;
  people.draw=function(...a){mine=a[25]===p.id;draw.apply(this,a);mine=false};
  people.put=function(s,m,...a){if(mine && s==='sword')at=[...m.elements].slice(12,15);put.call(this,s,m,...a)};
  const see=(tick:number)=>{const d=w.see(tick)!;return {at,from:Math.hypot(at[0]-d.hands[0].x,at[1]-d.hands[0].y,at[2]-d.hands[0].z)}};
  let was=see(hit-1).at,step=0;for(let k=hit;k<free+60;k++){const now=see(k).at;step=Math.max(step,Math.hypot(...now.map((v,i)=>v-was[i])));was=now}
  const lies=see(hit+45),later=see(free);
  assert.ok(lies.from>.3 && lies.at[1]<.15 && Math.hypot(...lies.at.map((v,i)=>v-later.at[i]))<.01,`${lies.from.toFixed(2)} m from the hand, ${lies.at[1].toFixed(2)} up`);
  assert.ok(see(free+60).from<.12 && step<.2,`back in the hand ${see(free+60).from.toFixed(2)}, ${step.toFixed(2)} m in a tick`);
});

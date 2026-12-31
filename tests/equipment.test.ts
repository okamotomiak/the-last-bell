import test from 'node:test';
import assert from 'node:assert/strict';
import { buy, newSurvival, outfit, parseSurvival } from '../src/sim/survival.ts';
import { equipment } from '../src/sim/equipment.ts';
import { newVillage, longScenario, readLong } from '../src/sim/village.ts';
import { fresh, XP } from '../src/sim/veterans.ts';
import { stage, D } from './reinforce.lab.ts';
import { Simulation, RAPIER } from './people.lab.ts';
import { points } from '../src/sim/pikes.ts';
import { explode } from '../src/sim/fuse.ts';
import { bowReach } from '../src/sim/ranges.ts';

test('a single purchase survives saving and preserves XP, health and the other recruit',()=>{
  const s=newSurvival('normal',57);
  s.blueprint.units=[-1,1].map((x,i)=>({id:'archer-'+(i+1),kind:'archer',x,y:0,z:0,yaw:0,hp:1,career:{...fresh(),xp:XP[6],spec:1}}));
  const id='archer-1', cost=equipment.archer.cost;
  for(const blocked of [{...s,credits:cost-.1},{...s,over:true}]) assert.equal(outfit(blocked,id),blocked);
  assert.equal(outfit(s,'missing'),s);
  const paid=outfit({...s,credits:cost},id);
  assert.equal(paid.credits,0);
  const saved=parseSurvival(JSON.stringify(paid));
  assert.equal(saved.blueprint.units[0].equipment,'archer');
  assert.equal(saved.blueprint.units[0].hp,1);
  assert.deepEqual(saved.blueprint.units[0].career?.spec,1);
  assert.equal(saved.blueprint.units[1].equipment,undefined);
  assert.equal(s.blueprint.units[0].equipment,undefined);
  saved.credits=100;
  assert.equal(outfit(saved,id),saved);
  const copy = {...saved.blueprint.units[0], id:"archer-3", x:3};
  const placed = buy(saved,{...saved.blueprint,units:[...saved.blueprint.units,copy]});
  if(typeof placed==="string") assert.fail(placed);
  assert.equal(placed.blueprint.units[0].equipment,"archer");
  assert.equal(placed.blueprint.units[2].equipment,undefined);
});
test('the Long Siege charges wood once and keeps the kit on the individual',t=>{
  const {blueprint,village}=newVillage('normal',17);
  const s=new Simulation(RAPIER,blueprint,longScenario(village)); t.after(()=>s.free());
  const v=s.realm!.s, stock=v.stock.wood;
  for(const id of ['villager-1','guard-1']) for(let i=0;i<2;i++) s.command({type:'equip',id});
  assert.equal(v.stock.wood,stock-equipment.guard.cost-equipment.villager.cost);
  const saved=readLong({village:v,blueprint:{...blueprint,...s.survey('live')}});
  assert.equal(saved.blueprint.units.find(u=>u.id==='villager-1')?.equipment,'villager');
  assert.equal(saved.blueprint.units.find(u=>u.id==='guard-1')?.equipment,'guard');
  v.stock.wood=0;
  s.command({type:'equip',id:'villager-2'});
  assert.equal(s.units.find('villager-2')?.equipment,undefined);
});
test('range is affected by weather and only the upgraded longbow gets the extension',()=>{
  assert.equal(bowReach('longbow',0,0,undefined,'longbow'),43);
  assert.equal(bowReach('longbow',0,1,undefined,'longbow'),43*.65);
  assert.equal(bowReach('archer',0,0,undefined,'archer'),24);
});
test('braced winged pike stops a charge, shrapnel reaches a footman at the blast edge',()=>{
  const hits=[false,true].map(on=>{
    const g=stage(null,[['pikeman',0,0],['demolitionist',-6,1]]);
    try {
      const [p,d]=g.us.home;
      if(on){p.equipment='pikeman'; d.equipment='demolitionist';}
      const target=g.us.recruit('footman',0,2.3);
      target.vz=-4;
      points(g.us);
      const edge=g.us.recruit('footman',0,6);
      explode(g.us,[0,.5,10],d.id,'home');
      return [target.hp,edge.hp];
    } finally {g.free();}
  });
  console.log('Remaining HP after charge and blast',hits);
  assert.ok(hits[0][0]>hits[1][0]);
  assert.ok(hits[0][1]>hits[1][1]);
});
test('master tools reduce elapsed time to repair a damaged post',()=>{
  const ticks=[false,true].map(on=>{
    const g=stage(D('timber',[['post',0,0]]),[['mason',1,0]]);
    try {
      if(on) g.us.home[0].equipment='mason';
      const post=g.s.body('post-1')!; post.wear=.6;
      assert.ok(g.step(600,()=>post.wear<.02),g.told());
      return g.s.tick-100;
    } finally {g.free();}
  });
  console.log('Repair ticks',ticks);
  assert.ok(ticks[1]<ticks[0]*.85);
});
test('pack frame speeds up a loaded trip to the stockpile',()=>{
  const times=[false,true].map(on=>{
    const {blueprint,village}=newVillage('normal',17);
    village.sites['lumber-1'].want=0;
    blueprint.units=blueprint.units.filter(u=>u.id==='villager-4');
    Object.assign(blueprint.units[0],{x:6,z:1});
    const s=new Simulation(RAPIER,blueprint,longScenario(village));
    try {
      const u=s.units.find('villager-4')!;
      if(on)s.command({type:'equip',id:u.id});
      Object.assign(u.mem,{load:4,good:'wood',lift:0});
      for(let i=0;i<600;i++){
        s.step();
        if(s.drain().events.some(e=>e.type==='delivered'&&e.id===u.id)) return s.tick;
      }
      throw Error(u.reason);
    } finally {s.free();}
  });
  console.log('Delivery ticks',times);
  assert.ok(times[1]<times[0]);
});

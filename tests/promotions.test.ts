import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { waveBudget, TROOP_COST } from '../src/sim/armies.ts';
import { gain, level, pending, promote, fresh, readCareer, effect } from '../src/sim/veterans.ts';
import { PACKS, spendShot } from '../src/sim/ammunition.ts';
import { learn, observe, stopped, credit } from '../src/sim/scouting.ts';
import { newSurvival, survivalScenario, applyResult, parseSurvival } from '../src/sim/survival.ts';
import { longScenario, newVillage, readLong, waveOf } from '../src/sim/village.ts';

test('kill credit is once per defeat, sharing a recent assist and preserving promotions on reload',()=>{
  const s=newSurvival('normal',17);
  for (const [i,x] of [-2,2].entries()) s.blueprint.units.push({id:'archer-'+(i+1),x,y:0,z:0,kind:'archer',yaw:0});
  const sim=new Simulation(RAPIER,s.blueprint,survivalScenario(s));
  try {
    const [a,b]=sim.units.home;
    const target=sim.units.recruit('troll',0,10);
    sim.units.hurt(target,1,b.id,'first hit');
    sim.units.hurt(target,99,a.id,'last hit');
    sim.units.hurt(target,99,a.id,'duplicate');
    assert.equal(a.career!.xp,TROOP_COST.troll);
    assert.equal(b.career!.xp,6);
    assert.equal(b.career!.assists,1);
    assert.equal(pending(a.career),2);
    const before=sim.units.combat(a).time;
    a.career=promote(a.career!,1,0)!;
    assert.ok(sim.units.combat(a).time<before);
    assert.equal(promote(a.career,1,0),undefined);
    assert.equal(promote(a.career,99,1),undefined);
    assert.ok(spendShot(sim,'arrows',a.id));
    const next=applyResult(s,{won:true,reason:'Held',tick:100,events:[],survey:sim.survey()});
    const read=parseSurvival(JSON.parse(JSON.stringify(next)));
    assert.equal(read.credits,s.credits+next.history[0].earned-1);
    assert.equal(read.rounds?.arrows,19);
    assert.deepEqual(read.blueprint.units[0].career,a.career);
    assert.equal(read.intel?.threat,'arrows');
  } finally {sim.free();}
});

test('the third path makes guards and pikemen land more blows, as its card says',()=>{
  const s=newSurvival('normal',17);
  for (const [i,kind] of (['guard','pikeman','knight'] as const).entries()) s.blueprint.units.push({id:kind+'-1',x:i*2-2,y:0,z:0,kind,yaw:0});
  const sim=new Simulation(RAPIER,s.blueprint,survivalScenario(s));
  try {
    for(const u of sim.units.home.filter(u=>u.type!=='villager')){
      const before=sim.units.combat(u).hit;
      const says=effect(u.type as 'guard',u.career!,2);
      u.career!.picks=[2];
      const gained=sim.units.combat(u).hit/before-1, promised=says.includes('melee hit chance')?parseFloat(says)/100:0;
      assert.ok(Math.abs(gained-promised)<1e-9,`${u.type}: ${says}, got ${gained}`);
    }
    assert.ok(effect('pikeman',fresh(),2).startsWith('7%'));
  } finally {sim.free();}
});

test('six orc kills earn 36 XP, title at six, eleven choices max, service alone cannot stack XP',()=>{
  const c=fresh();
  for(let i=0;i<6;i++){c.kills++;c.orcs++;gain(c,TROOP_COST.orc,0);}
  assert.equal(c.xp,36);assert.equal(c.title,undefined);
  gain(c,44,0);assert.equal(level(c.xp),6);assert.equal(c.title,'the Orc Slayer');
  gain(c,500,0);assert.equal(level(c.xp),12);assert.equal(pending(c),11);
  assert.equal(readCareer(fresh(),20).xp,0);
  assert.equal(readCareer(undefined,5).xp,56);
  assert.equal(readCareer({...c,picks:Array(20).fill(2)}).picks.length,11);
  const busy=fresh();
  for(let wave=1;wave<=12;wave++){
    gain(busy,5*TROOP_COST.footman+TROOP_COST.orc,0);
    assert.equal(level(busy.xp)===12,wave===12);
  }
});

test('all packs stop at zero, with no extra purchase on an empty purse',()=>{
  for(const key of Object.keys(PACKS) as (keyof typeof PACKS)[]){
    const [qty,cost]=PACKS[key];
    const s=newSurvival('normal',17);s.credits=cost;
    const sim=new Simulation(RAPIER,s.blueprint,survivalScenario(s));
    try{
      for(let i=0;i<qty;i++)assert.ok(spendShot(sim,key,'archer-1'));
      assert.equal(spendShot(sim,key,'archer-1'),false);
      assert.equal(sim.supply?.spent,cost);
      assert.equal(sim.supply?.credits,0);
    }finally{sim.free();}
  }
});

test('Long Siege can promote on pause and save mid-raid without charging twice or forgetting a purchase',()=>{
  const {blueprint,village}=newVillage('normal',7);
  const sim=new Simulation(RAPIER,blueprint,longScenario(village));
  try{
    const g=sim.units.find('guard-1')!;
    const attacker=sim.units.recruit('troll',0,12);
    sim.units.hurt(attacker,99,g.id,'sword');
    sim.command({type:'promote',id:g.id,path:0,at:0});
    assert.deepEqual(g.career?.picks,[0]);
    const stone=sim.realm!.s.stock.stone;
    assert.ok(spendShot(sim,'stones','mangonel-1'));
    const save=readLong(JSON.parse(JSON.stringify({blueprint:{...sim.bp,...sim.survey()},village:sim.realm!.save()})));
    const again=new Simulation(RAPIER,save.blueprint,longScenario(save.village));
    try{
      assert.deepEqual(again.units.find(g.id)?.career,g.career);
      assert.equal(again.study?.entered.troll,1);
      assert.ok(spendShot(again,'stones','mangonel-1'));
      assert.equal(again.realm!.s.stock.stone,stone-1);
    }finally{again.free();}
  }finally{sim.free();}
});

test('equal budgets learn different counters from previous losses and preserve the zombie bear escort',()=>{
  const o=observe();o.entered={footman:5,shield:2};
  credit(o,'footman',12,-1);credit(o,'shield',4,1);
  stopped(o,'archer-1');const arrows=learn(undefined,o)!;
  stopped(o,'guard-1');stopped(o,'guard-2');const blades=learn(arrows,o)!;
  assert.equal(arrows.best,'footman');assert.equal(blades.threat,'blades');
  for(const army of ['classic','fantasy'] as const){
    const wave=(intel:typeof arrows)=>waveOf(17,25,'normal',army,intel).people;
    assert.ok(wave(arrows).shield!>wave(blades).shield!);
    const bow=army==='fantasy'?'orcbow':'bowman';assert.ok(wave(blades)[bow]!>wave(arrows)[bow]!);
    assert.deepEqual(wave(arrows),wave(arrows));
  }
  const s={...newSurvival('normal',17,'zombies'),wave:15};
  const groups=survivalScenario({...s,intel:arrows}).groups;
  assert.equal(groups[0].from,'left');assert.ok(groups[0].count>groups[1].count);
  assert.ok(groups.every(g=>g.type==='zombie' || g.type==='zombear'));
  assert.equal(groups.find(g=>g.type==='zombear')?.count,4);
  assert.equal(groups[0].count+groups[1].count,survivalScenario(s).groups[0].count);
  for(const difficulty of ['easy','normal','hard'] as const)
    for(let i=1;i<100;i++)assert.ok(waveBudget(i+1,difficulty,false)>waveBudget(i,difficulty,false));
});

test('Survival Leadership boosts nearby allies, with only the strongest active knight counting', () => {
  const s = newSurvival('normal', 17);
  for (const [i, kind] of (['archer','guard','knight','knight'] as const).entries()) {
    s.blueprint.units.push({id:kind+'-'+(i+1), x:i, y:0, z:0, kind, yaw:0});
  }
  const sim = new Simulation(RAPIER, s.blueprint, survivalScenario(s));
  try {
    const us = sim.units, [archer, guard, leader, other] = us.home;
    const enemy = us.recruit('footman', 0, 2);
    const bow = us.combat(archer), sword = us.combat(guard), raider = us.combat(enemy), self = us.combat(leader);
    leader.x = 5;
    const near = (value:number, expected:number) => assert.ok(Math.abs(value - expected) < 1e-9, String(value));
    for (let i = 1; i <= 3; i++) {
      const text = effect('knight', leader.career!, 2, true);
      assert.ok(text.includes('+'+5*i+'% attack speed') && text.includes('+'+3*i+'% accuracy') && text.includes('5 m'));
      leader.career!.picks.push(2);
      near(bow.time / us.combat(archer).time, 1 + .05*i);
      near(us.combat(archer).spread / bow.spread, 1 - .03*i);
      near(us.combat(guard).hit / sword.hit, 1 + .03*i);
      assert.deepEqual(us.combat(leader), self);
      assert.deepEqual(us.combat(enemy), raider);
    }
    other.career!.picks = [2];
    near(us.combat(guard).hit / sword.hit, 1.09);
    leader.x = 5.01;
    near(us.combat(archer).spread / bow.spread, .97);
    other.state = 'fallen';
    assert.deepEqual(us.combat(archer), bow);
    assert.ok(effect('knight', fresh(), 2, false).includes('less fear'));
  } finally { sim.free(); }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER } from './lab.ts';
import { ENTRIES } from '../src/game/guide/entries.ts';
import { raidCount } from '../src/game/story.ts';
import { ARMIES, bodyCost, crewFor, engineCost, RAID_LIMIT, TROOP_COST, waveBudget } from '../src/sim/armies.ts';
import { aboard, POSTS } from '../src/sim/dornak.ts';
import { DORNAK_RIDERS, raidBodies, type RaiderType } from '../src/sim/model.ts';
import { type Intel } from '../src/sim/scouting.ts';
import { Simulation } from '../src/sim/sim.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { newVillage, longScenario, readLong, waveOf } from '../src/sim/village.ts';

// Price the bodies that actually enter. This catches charging twice for people
// who spawn recursively, and checks learned rosters, not just authored ones.
test('learned raids pay for every mount, rider, bear and crew member in both modes', () => {
  assert.equal(DORNAK_RIDERS,POSTS.length);
  for (const [best, threat] of [['dornak','walls'],['zombear','arrows'],['troll','blades'],['footman','traps']] as const) {
    const intel: Intel = {best, threat, waves:3, side:'left', returns:{[best]:5}};
    for (const army of ARMIES) for (const difficulty of ['easy','normal','hard'] as const) {
      const sv = newSurvival(difficulty,17,army);
      for (const wave of [3,4,5,9,10,12,24,40,60,80,100]) {
        const village = waveOf(sv.seed,wave,difficulty,army,intel);
        const sc = survivalScenario({...sv,wave,intel});
        for (const long of [false,true]) {
          const groups = long ? Object.entries(village.people) : sc.groups.map(g=>[g.type!,g.count] as const);
          const engines = long ? village.engines : sc.engines!.map(e=>e.type);
          let spent = 0, bodies = 0;
          for (const [key,n] of groups) {
            const type = key as RaiderType;
            assert.equal(type === 'zombie' || type === 'zombear',army === 'zombies');
            if (type === 'dornak') assert.equal(army,'classic');
            bodies += n * raidBodies(type);
            // Swarms pay by the bat, riders pay for their horse, and
            // the two carriers pay for different kinds of passengers.
            const passenger = type === 'infernalGolem' ? 'imp' : 'bowman';
            const own = bodyCost(type), price = type === 'batSwarm' ? raidBodies(type)*own : type === 'mountedArcher' ? own : own + (raidBodies(type)-1)*bodyCost(passenger);
            assert.equal(price,TROOP_COST[type]); spent += n * price;
          }
          for (const e of engines) { spent += engineCost(e,long); bodies += crewFor(e,long); }
          const left = waveBudget(wave,difficulty,long) - spent;
          // A commander with mercy keeps back up to 15 percent. The dead leave three in ten of what the bears do not cost, for the mound takes them over any wall.
          const bears = Object.fromEntries(groups).zombear ?? 0, kept = army === 'zombies' ? .3 * (waveBudget(wave,difficulty,long) - bears * TROOP_COST.zombear) : 0;
          assert.ok(left >= 0 && left < (army === 'zombies' ? TROOP_COST.zombie + kept : TROOP_COST.footman + .15 * waveBudget(wave,difficulty,long)),
            JSON.stringify({army,difficulty,wave,long,spent,left,best}));
          if (!long) assert.equal(raidCount(sc).total,bodies);
        }
      }
    }
  }
});

test('killing the riders and their mount earns exactly the price of one mounted formation', () => {
  const sv = newSurvival('normal',17);
  sv.blueprint.units.push({id:'guard-1',kind:'guard',x:0,y:0,z:0,yaw:0});
  const s = new Simulation(RAPIER,sv.blueprint,survivalScenario(sv));
  try {
    const g = s.units.home[0], c = g.career!;
    const mount = s.units.recruit('dornak',0,10);
    for (const rider of aboard(s.units,mount)) s.units.hurt(rider,99,g.id,'test');
    assert.equal(c.xp, DORNAK_RIDERS * TROOP_COST.bowman);
    s.units.hurt(mount,99,g.id,'test');
    assert.equal(c.xp,TROOP_COST.dornak);
    assert.equal(c.giants,1);
    const bear = s.units.recruit('zombear',0,6);
    s.units.hurt(bear,99,g.id,'test');
    assert.equal(c.xp,TROOP_COST.dornak+TROOP_COST.zombear);
    assert.equal(c.dead,1);
    assert.deepEqual(s.study?.entered,{dornak:1,bowman:DORNAK_RIDERS,zombear:1});
  } finally { s.free(); }
});

test('resuming a horde keeps the queued bear distinct from legacy walkers', () => {
  const {village,blueprint} = newVillage('normal',17,'zombies');
  village.zombieReserve = 6;
  village.waiting = [{type:'zombear',tough:0},{type:'zombie',tough:2}];
  const s = new Simulation(RAPIER,blueprint,longScenario(readLong({village,blueprint}).village));
  try {
    const save = s.realm!.save();
    assert.equal(save.zombieReserve,7);
    assert.deepEqual(save.waiting,[{type:'zombear',tough:0}]);
    for (let i=0;i<150;i++) s.step();
    assert.equal(s.units.raiders.filter(u=>u.type==='zombear').length,1);
    assert.equal(s.units.raiders.filter(u=>u.type==='zombie').length,7);
  } finally { s.free(); }
});

test('the Long Siege counts a waiting mount and riders as a group of four', () => {
  const {village,blueprint} = newVillage('normal',17);
  village.waiting = [{type:'dornak',tough:0}];
  const s = new Simulation(RAPIER,blueprint,longScenario(village));
  try {
    const before = s.realm!.report(true)!.ledger;
    assert.equal(before.reserves,4);
    assert.equal(before.left,4);
    for (let i=0;i<110;i++) s.step();
    const after = s.realm!.report(true)!.ledger;
    assert.equal(after.reserves,0);
    assert.equal(after.left,4);
    assert.equal(s.units.activeRaiders(),4);
    const save = s.realm!.save();
    assert.equal(save.raid.length,1);
    assert.equal(save.raid[0].crew,DORNAK_RIDERS);
    save.raid[0].crew = DORNAK_RIDERS+1;
    assert.throws(()=>readLong({village:save,blueprint}),/riders/);
  } finally { s.free(); }
});

test('three free slots cannot split a mounted formation or overflow the live field', () => {
  for (const long of [false,true]) {
    const run = newSurvival('normal',17);
    const {village,blueprint} = newVillage('normal',17);
    village.waiting = [{type:'dornak',tough:0}];
    const sc = long ? longScenario(village) : {...survivalScenario(run), groups:[{t:0,type:'dornak' as const,count:1}]};
    const s = new Simulation(RAPIER,long ? blueprint : run.blueprint,sc);
    try {
      for (let i=0;i<RAID_LIMIT-DORNAK_RIDERS;i++) s.units.recruit('footman',i%21-10,12+Math.floor(i/21));
      for (let i=0;i<140;i++) s.step();
      assert.equal(s.units.raidRoom(),DORNAK_RIDERS);
      assert.ok(!s.units.raiders.some(u=>u.type==='dornak'));
      s.units.hurt(s.units.raiders[0],99,'guard-1','Struck','blow');
      for (let i=0;i<48;i++) s.step();
      const mount = s.units.raiders.find(u=>u.type==='dornak')!;
      assert.ok(mount);
      assert.equal(aboard(s.units,mount).length,DORNAK_RIDERS);
      assert.equal(s.units.activeRaiders(),RAID_LIMIT);
    } finally { s.free(); }
  }
});

test('the field guide lists live wave prices and keeps the rider reward separate', () => {
  for (const type of Object.keys(TROOP_COST) as RaiderType[]) {
    const page = ENTRIES.find(e=>e.id===(type==='ladder'?'ladderman':type))!;
    const facts = Object.fromEntries(page.facts);
    assert.equal(parseInt(facts['Wave cost']),TROOP_COST[type]);
    assert.equal(parseInt(facts['Kill XP']),bodyCost(type));
  }
});

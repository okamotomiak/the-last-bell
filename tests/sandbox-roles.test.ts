import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { fit, headcount, LIMIT, maxGap, readSiege, setWaves, SIEGE0, siegeScenario, TROOPS } from '../src/game/siege.ts';
import { ordersFor } from '../src/game/story.ts';
import { plan } from '../src/sim/layout.ts';
import { defenderCount, DORNAK_RIDERS, parseBlueprint, UNIT_SPEC, unitError, type Fighter } from '../src/sim/model.ts';
import { FIGHTERS, HELPERS } from '../src/sim/roster.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { Simulation } from '../src/sim/sim.ts';
import { HZ, SETTLE } from '../src/sim/tune.ts';

const yard = (people:Partial<Record<Fighter,number>>) =>
  siegeScenario(readSiege({ people, engines:[], shape:'open', bell:true, duration:16 }));

test('Sandbox saves every fighter on either team, without opening other modes to reserves',()=>{
  assert.deepEqual(new Set(TROOPS),new Set(Object.keys(UNIT_SPEC).filter(t=>t!=='villager' && !HELPERS.has(t))));
  assert.equal(TROOPS.length,new Set(TROOPS).size);
  const s=yard(Object.fromEntries(FIGHTERS.map(t=>[t,1])));
  assert.deepEqual(new Set(s.groups.map(g=>g.type)),new Set(FIGHTERS));
  assert.deepEqual(s.units,FIGHTERS);
  for(const k of FIGHTERS){
    const bp=plan(s,[],null,[[k,0,0]]);
    assert.deepEqual(parseBlueprint(JSON.parse(JSON.stringify(bp)),{sandbox:s}).units,bp.units);
  }
  assert.ok(!survivalScenario(newSurvival('normal',5)).units?.includes('troll'));
  assert.ok(!new Set<string>(s.units).has('villager'));
  assert.equal(unitError(plan(s,[],null,[['golem',0,0]]).units[0],[],plan(s,[],null,[['guard',.7,0]]).units,s),'Someone already stands there');
});

test('the home lineup exposes relevant orders for its new roles',()=>{
  const menu=(kind:Fighter)=>ordersFor(plan(yard({}),[],null,[[kind,0,0]]));
  assert.ok(menu('troll').sally && menu('troll').target && !menu('troll').fire);
  assert.ok(menu('orcbow').fire && !menu('orcbow').sally);
  assert.ok(menu('dornak').fire && menu('dornak').sally);
});

test('saved attacker timing is stable, including multi-wave and mounted crew limits',()=>{
  const x=readSiege({people:{footman:3,shield:2},engines:[],waves:2,gap:12});
  assert.deepEqual(siegeScenario(x).groups.map(g=>[g.type,g.t,g.count]),[['footman',0,2],['shield',1.2,1],['footman',12,1],['shield',13.2,1]]);
  assert.equal(x.people.knight,0);
  assert.equal(yard({knight:1}).groups[0].t,0);
  const many=readSiege({people:{dornak:100,knight:100},engines:[]});
  assert.equal(headcount(many),LIMIT.people);
  assert.equal(many.people.dornak,Math.floor(LIMIT.people/(1+DORNAK_RIDERS)));
});

test('large Sandbox teams survive saving, ground edits and wave splits with crew counted',()=>{
  const siege=readSiege({large:true,people:{footman:999},engines:[{type:'catapult',at:0}],waves:3});
  const s=siegeScenario(siege);
  assert.equal(headcount(siege),LIMIT.people);
  assert.equal(s.groups.reduce((sum,g)=>sum+g.count,0),LIMIT.people-2);
  assert.deepEqual(readSiege(JSON.parse(JSON.stringify(siege))),siege);

  const bp=plan(s,[],null,Array.from({length:LIMIT.people},(_,i)=>['guard',i%24-11.5,Math.floor(i/24)-5]));
  assert.ok(bp.units.length>60);
  assert.deepEqual(parseBlueprint(JSON.parse(JSON.stringify(bp)),{sandbox:s}).units,bp.units);
  assert.deepEqual(fit(bp,s).units,bp.units);
  const first=bp.units[0];
  assert.equal(unitError(first,[],bp.units,s),null);
  assert.match(unitError({...first,id:'guard-999'},[],bp.units,s)!,/room for/);
  const mount={...first,id:'dornak-1',kind:'dornak' as const};
  assert.equal(defenderCount([mount]),1+DORNAK_RIDERS);
  assert.match(unitError(mount,[],bp.units.slice(DORNAK_RIDERS),s)!,/including riders/);
});

function battle(home:Fighter,raid:Fighter) {
  const s=yard({[raid]:1});
  s.entry={x0:-1.2,x1:13.2,z0:8,z1:11}; // Align the first approach lane with the defender.
  s.seed=5;
  return new Simulation(RAPIER,plan(s,[],null,[[home,0,1]]),s);
}

for (const kind of FIGHTERS) {
  test('Sandbox mirror match · '+kind,t=>{
    const sim=battle(kind,kind);
    t.after(()=>sim.w.free());
    const us=sim.units, home=us.home[0];
    let engaged=false;
    for(let i=0;i<SETTLE+16*HZ && !sim.ended;i++){
      sim.step();
      if(us.list.some(u=>u.state==='fight'||u.state==='shoot'||u.hp<u.maxHp)) engaged=true;
    }
    const raid=us.raiders.find(u=>u.type===kind)!;
    assert.ok(raid && home.type===kind && home.side==='home' && raid.side==='raid');
    assert.equal(new Set(us.list.map(u=>u.id)).size,us.list.length);
    assert.equal(home.maxHp,raid.maxHp);
    assert.ok(us.list.every(u=>[u.hp,u.x,u.y,u.z].every(Number.isFinite)));
    assert.ok(engaged,'No contact before time ran out');
  });
}

test('a home captain inspires only allies, and attacking knights charge a defending troll',t=>{
  const sim=battle('captain','knight');
  t.after(()=>sim.w.free());
  const ally=sim.units.enlist({id:'guard-1',kind:'guard',x:1,y:0,z:1,yaw:0});
  const enemy=sim.units.recruit('knight',-1,1);
  assert.ok(sim.units.led(ally));
  assert.ok(!sim.units.led(enemy));
  assert.equal(sim.units.war.captain(),undefined);
  const duel=battle('troll','knight');
  t.after(()=>duel.w.free());
  for(let i=0;i<SETTLE+12*HZ && !duel.ended;i++)duel.step();
  const knight=duel.units.raiders[0];
  assert.ok(knight.hp < knight.maxHp);
  assert.ok(duel.units.home[0].hp < duel.units.home[0].maxHp);
});

test('mounted bowmen belong to the correct team and leave IDs free for placed troops',t=>{
  const s=yard({});
  const sim=new Simulation(RAPIER,plan(s,[],null,[['dornak',0,0],['bowman',4,0]]),s);
  t.after(()=>sim.w.free());
  const mount=sim.units.home[0], riders=sim.units.list.filter(u=>u.mem.ride===mount.id);
  assert.equal(riders.length,DORNAK_RIDERS);
  assert.ok(riders.every(r=>r.side==='home' && r.type==='bowman' && r.id!=='bowman-1'));
  assert.equal(sim.units.raiders.length,0);
});

test('a sandbox battle can be set well past two minutes, up to ten', () => {
  assert.equal(readSiege({ ...SIEGE0, duration: 450 }).duration, 450);
  assert.equal(readSiege({ ...SIEGE0, duration: 9999 }).duration, 600);
});

test('waves can be minutes apart, and every wave still comes before the end', () => {
  const two = readSiege({ ...SIEGE0, waves: 2, gap: 9999 }), three = readSiege({ ...SIEGE0, waves: 3, gap: 9999 });
  assert.equal(two.gap, 540); assert.equal(three.gap, 270);
  assert.equal(readSiege({ ...SIEGE0, waves: 2, gap: 12 }).gap, 12, 'older saves keep their timing');
  for (const waves of [2, 3]) for (const gap of [4, 47, maxGap(waves)]) {
    const x = readSiege({ ...SIEGE0, ...setWaves(SIEGE0, { waves, gap }) });
    assert.equal(x.gap, gap); assert.ok(x.duration <= 600);
    assert.ok(Math.max(...siegeScenario(x).groups.map(g => g.t)) <= x.duration - 55);
  }
  const wide = { ...SIEGE0, ...setWaves(SIEGE0, { waves: 2, gap: 540 }) };
  assert.equal(setWaves(wide, { waves: 3 }).gap, 270, 'a third wave brings the others closer');
  assert.equal(setWaves({ ...SIEGE0, duration: 600 }, { waves: 2, gap: 30 }).duration, 600, 'never shortens a battle');
});

test('a yard that beat the first wave waits for one that comes much later', t => {
  const s = siegeScenario(readSiege({ ...SIEGE0, ...setWaves(SIEGE0, { waves: 2, gap: 120 }), people: { footman: 2 }, engines: [] }));
  const sim = new Simulation(RAPIER, plan(s, [], null, [['knight', -1, 3], ['knight', 0, 3], ['knight', 1, 3]]), s);
  t.after(() => sim.w.free());
  let quiet = false;
  while (!sim.result && sim.units.raiders.length < 2) {
    sim.step(); quiet ||= sim.tick > 60 * 60 && sim.units.raiders.every(u => u.state === 'down' || u.state === 'retreat' || u.b.gone);
  }
  assert.equal(sim.result, null); assert.ok(quiet, 'the first wave was beaten long before'); assert.ok(sim.tick >= 120 * 60 - 1);
});

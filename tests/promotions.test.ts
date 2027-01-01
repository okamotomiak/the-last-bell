import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { waveBudget, TROOP_COST } from '../src/sim/armies.ts';
import { GAIN, XP, gain, gainsSoFar, level, levelText, mods, pending, risenText, specialize, fresh, readCareer, DRILLS, SPECIALTIES, type Career, type Trade } from '../src/sim/veterans.ts';
import { PACKS, spendShot } from '../src/sim/ammunition.ts';
import { learn, observe, stopped, credit } from '../src/sim/scouting.ts';
import { tire } from '../src/sim/wind.ts';
import { boiler, spendSteam, steamAt, steamLeft } from '../src/sim/steam.ts';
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
    assert.equal(pending(a.career),false);
    assert.equal(specialize(a.career!,1),undefined,'nothing to choose before level 6');
    assert.ok(sim.units.combat(a).spread<sim.units.combat(b).spread,'levels count without a choice');
    a.career!.xp=XP[5];
    assert.equal(pending(a.career),true);
    assert.equal(specialize(a.career!,99),undefined);
    const before=sim.units.combat(a).time;
    a.career=specialize(readCareer(a.career),1)!;
    assert.ok(sim.units.combat(a).time<before);
    assert.equal(specialize(a.career,0),undefined,'the choice is for good');
    assert.ok(spendShot(sim,'arrows',a.id));
    const next=applyResult(s,{won:true,reason:'Held',tick:100,events:[],survey:sim.survey()});
    const read=parseSurvival(JSON.parse(JSON.stringify(next)));
    assert.equal(read.credits,s.credits+next.history[0].earned-1);
    assert.equal(read.rounds?.arrows,19);
    assert.deepEqual(read.blueprint.units[0].career,a.career);
    assert.equal(read.intel?.threat,'arrows');
  } finally {sim.free();}
});

test('six orc kills earn 36 XP, title at six, one choice in a whole career, service alone cannot stack XP',()=>{
  const c=fresh();
  for(let i=0;i<6;i++){c.kills++;c.orcs++;gain(c,TROOP_COST.orc,0);}
  assert.equal(c.xp,36);assert.equal(c.title,undefined);
  gain(c,44,0);assert.equal(level(c.xp),6);assert.equal(c.title,'the Orc Slayer');
  gain(c,500,0);assert.equal(level(c.xp),12);assert.equal(pending(c),true);
  assert.equal(pending(specialize(c,0)),false);
  assert.equal(readCareer(fresh(),20).xp,0);
  assert.equal(readCareer(undefined,5).xp,56);
  // A save from before specialties: the levels stay, the old picks go, and whoever is far enough chooses anew.
  const old=readCareer({...c,picks:Array(20).fill(2)} as never);
  assert.ok(!('picks' in old));assert.equal(level(old.xp),12);assert.equal(pending(old),true);
  assert.equal(readCareer({...c,spec:1}).spec,1);
  assert.equal(readCareer({...c,spec:7 as never}).spec,undefined);
  assert.equal(readCareer({...fresh(),xp:XP[4],spec:1}).spec,undefined,'level 5 has no specialty yet');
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
    sim.command({type:'promote',id:g.id,path:0});
    assert.equal(g.career?.spec,undefined,'level 3 is too early');
    g.career=readCareer({...g.career!,xp:XP[5]});
    sim.command({type:'promote',id:g.id,path:0});
    sim.command({type:'promote',id:g.id,path:1});
    assert.equal(g.career?.spec,0);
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

type Us = Simulation['units'];
/** People of these kinds in a row on open ground, two metres apart, all of them new. */
function yard(kinds: readonly Trade[], run: (us: Us, all: Us['home'], sim: Simulation) => void) {
  const s = newSurvival('normal', 17);
  for (const [i, kind] of kinds.entries()) s.blueprint.units.push({ id: kind+'-'+(i+1), x: i*2-4, y: 0, z: 0, kind, yaw: 0 });
  const sim = new Simulation(RAPIER, s.blueprint, survivalScenario(s));
  try { run(sim.units, sim.units.home.filter(u => u.type !== 'villager'), sim); } finally { sim.free(); }
}
const master = (lv: number, spec?: 0|1): Career => ({ ...fresh(), xp: XP[lv-1], ...(spec !== undefined && { spec }) });
const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-9, value+' is not '+expected);

test('every kind gains something at every level, and its card says what', () => {
  for (const kind of Object.keys(DRILLS) as Trade[]) for (const spec of [0,1] as const) {
    let last = mods(kind, fresh());
    for (let n = 2; n <= 12; n++) {
      const now = mods(kind, master(n, n > 5 ? spec : undefined));
      assert.notDeepEqual(now, last, `${kind} level ${n}`);
      assert.ok(levelText(kind, n, spec).length > 3);
      last = now;
    }
    const { base, cost, line, master: end } = SPECIALTIES[kind][spec];
    assert.ok(line && cost && end.line);
    assert.ok(Object.entries(base).some(([k, v]) => k === 'crowd' || v! < 0), kind+' pays for '+SPECIALTIES[kind][spec].name);
  }
  assert.deepEqual(mods('guard', master(9)), mods('guard', master(5)), 'nothing more until a specialty is chosen');
  assert.deepEqual(mods('footman', master(12, 1)), mods('villager', master(12, 1)));
});

test('the company window lists all that somebody has gained so far, and what it cost', () => {
  assert.deepEqual(gainsSoFar('archer', fresh()), []);
  const says = (kind: Trade, n: number, spec?: 0 | 1) => gainsSoFar(kind, { ...fresh(), xp: XP[n - 1], spec }).map(g => (g.worse ? '-' : '+') + g.text);
  assert.deepEqual(says('archer', 2), ['+10% less aiming error']);
  assert.deepEqual(says('archer', 5), ['+20% less aiming error', '+5% faster shots', '+1 m more range']);
  assert.deepEqual(says('archer', 6, 0), ['+40% less aiming error', '+1 m more range', '-10% slower shots']);
  for (const kind of Object.keys(DRILLS) as Trade[]) for (const spec of [0, 1] as const) for (let n = 1; n <= XP.length; n++) {
    const c = { ...fresh(), xp: XP[n - 1], spec }, m = mods(kind, c), all = gainsSoFar(kind, c);
    assert.deepEqual(all.map(g => g.stat).sort(), Object.keys(GAIN).filter(k => k !== 'bannerAim' && m[k as 'aim'] !== 0).sort(), `${kind} ${n}`);
    for (const g of all) { assert.equal(g.worse, m[g.stat] < 0); assert.doesNotMatch(g.text, /undefined|NaN|-/); }
  }
});
test('guards, knights and pikemen last longer with training, and dwarves hold more steam that comes back faster', () => {
  for (const kind of ['guard','knight','pikeman'] as const) assert.ok(DRILLS[kind].includes('wind'));
  yard(['guard','guard'], (us, [a, b]) => {
    b.career = master(3);
    for (const u of [a, b]) { u.stamina = 1; u.mem.press = 1; us.sim.tick = u.i + 1; tire(us, u, 0); }
    near((1 - a.stamina) / (1 - b.stamina), 1.2);
  });
  assert.deepEqual(boiler('vanguard', fresh()), { most: 100, rate: 8 });
  assert.deepEqual(boiler('vanguard', master(4)), { most: 110, rate: 8.8 });
  assert.deepEqual(boiler('demolitionist', master(4)), { most: 110, rate: 8.8 });
  yard(['vanguard'], (us, [u], sim) => {
    u.career = master(4);
    assert.equal(steamLeft(u, 0), 110);
    assert.ok(spendSteam(us, u, 10, 'travel'));
    const log = sim.drain().events;
    for (const t of [0, 60, 90, 200, 400, 2000]) near(steamAt(log, u.id, sim.tick + t), steamLeft(u, sim.tick + t));
    assert.equal(steamAt(log, u.id, sim.tick + 6000), 110);
  });
});

test('a banner helps everybody near it, only the strongest counts, and a fallen knight carries none', () => {
  yard(['archer','guard','knight','knight'], (us, [archer, guard, leader, other]) => {
    const enemy = us.recruit('footman', 0, 2), bow = us.combat(archer), sword = us.combat(guard), raider = us.combat(enemy);
    other.x = 1; leader.career = master(6, 0);
    near(bow.time / us.combat(archer).time, 1.10);
    near(us.combat(archer).spread / bow.spread, .94);
    near(us.combat(guard).hit / sword.hit, 1.06);
    assert.deepEqual(us.combat(enemy), raider);
    other.career = master(7, 0);
    near(bow.time / us.combat(archer).time, 1.15);
    other.x = leader.x = archer.x + 5.01;
    assert.deepEqual(us.combat(archer), bow);
    other.career = master(12, 0); // his reaches 9 metres
    assert.ok(us.combat(archer).time < bow.time);
    other.state = 'fallen';
    assert.deepEqual(us.combat(archer), bow);
  });
});

test('a champion and a duelist want room, a hedge wants another pike', () => {
  yard(['knight','pikeman','pikeman'], (us, [knight, pike, mate]) => {
    knight.career = master(6, 1); pike.career = master(6, 0);
    knight.x = pike.x + 1; const beside = us.combat(knight).time; knight.x = -30; const alone = us.combat(knight).time;
    assert.ok(alone < beside);
    const two = us.combat(pike).hit; mate.x = 30; assert.ok(two > us.combat(pike).hit);
  });
});

test('harm to foes: heartseeker doubles an arrow for anybody, a beast hunter only hurts the huge more', () => {
  yard(['archer','pikeman'], (us, [archer, pike]) => {
    archer.career = master(12, 0); pike.career = master(12, 1);
    const troll = us.recruit('troll', 0, 9), man = us.recruit('orc', 3, 9);
    const lost = (u: typeof troll, by: string) => { const hp = u.hp; us.hurt(u, 1, by, 'hit', 'cut'); return hp - u.hp; };
    assert.equal(lost(troll, archer.id), 2); assert.equal(lost(man, archer.id), 2);
    assert.equal(lost(troll, pike.id), 4); assert.equal(lost(man, pike.id), 1);
  });
});

test('a last stand saves somebody once in a wave and not twice', () => {
  yard(['guard'], (us, [guard]) => {
    guard.career = master(12, 0);
    const foe = us.recruit('footman', 0, 9);
    us.hurt(guard, 50, foe.id, 'axe'); assert.equal(guard.hp, 1); assert.ok(!guard.b.gone && guard.state !== 'down' && guard.state !== 'fallen');
    us.hurt(guard, 50, foe.id, 'axe'); assert.ok(guard.hp <= 0);
  });
});

test('a duelist strikes back after a block, and a shield wall covers those beside it', () => {
  yard(['guard','guard','archer'], (us, [duel, wall, archer], sim) => {
    duel.career = master(11, 1); wall.career = master(11, 0); wall.x = 20; archer.x = 20.5;
    const foe = us.recruit('axeman', duel.x, 1); foe.x = duel.x; foe.z = duel.z + 1; foe.hp = 50;
    let back = 0, shielded = 0;
    for (let i = 0; i < 300; i++) {
      sim.tick = i; duel.hp = archer.hp = 9; const was = foe.hp;
      us.hurt(duel, 1, foe.id, 'axe', 'cut'); if (duel.hp === 9) { assert.equal(was - foe.hp, 1); back++; } else assert.equal(foe.hp, was);
      foe.hp = 50; us.hurt(archer, 1, foe.id, 'arrow', 'arrow'); if (archer.hp === 9) shielded++;
    }
    assert.ok(back > 30 && back < 150, String(back)); assert.ok(shielded > 30 && shielded < 120, String(shielded));
  });
});

test('every third shot of a master of the volley is three arrows for the price of one', () => {
  yard(['archer'], (us, [archer], sim) => {
    archer.career = master(12, 1);
    assert.ok(spendShot(sim, 'arrows', archer.id));
    const foe = us.recruit('footman', 0, 12), left = () => sim.supply!.rounds!.arrows!, had = left(), sent: number[] = [];
    let n = 0; const loose = sim.shots.loose.bind(sim.shots); sim.shots.loose = (...a: Parameters<typeof loose>) => { n++; return loose(...a); };
    for (let i = 0; i < 6; i++) { n = 0; us.loose(archer, us.at(foe), foe, 0); sent.push(n); }
    assert.deepEqual(sent, [1,1,3,1,1,3]); assert.equal(had - left(), 6);
  });
});

test('a fire master keeps the wood near him from catching', () => {
  yard(['mason'], (us, [mason]) => {
    assert.equal(us.damp(us.at(mason)), 0);
    mason.career = master(6, 1); assert.equal(us.damp(us.at(mason)), .5);
    mason.career = master(12, 1); assert.equal(us.damp(us.at(mason)), 1);
    assert.equal(us.damp([mason.x+9, 1, mason.z]), 0);
  });
});

test('whoever levelled up in a wave is honoured once when it is held, and the history keeps it', () => {
  assert.equal(risenText([]), '');
  assert.equal(risenText(['archer','guard','archer']), '2 archers and 1 guard levelled up');
  const s = newSurvival('normal', 17);
  for (const [i, x] of [-2, 2].entries()) s.blueprint.units.push({ id: 'archer-'+(i+1), x, y: 0, z: 0, kind: 'archer', yaw: 0 });
  const sim = new Simulation(RAPIER, s.blueprint, survivalScenario(s));
  try {
    const troll = sim.units.recruit('troll', 0, 10); sim.units.hurt(troll, 99, 'archer-1', 'hit');
    const first = sim.drain().events, rank = first.find(e => e.type === 'rank')!; assert.match(rank.observed, /reached level 3 · 1 m more range/);
    sim.units.honours(); sim.units.honours();
    const log = [...first, ...sim.drain().events], told = log.filter(e => e.raised); assert.equal(told.length, 1);
    assert.deepEqual(told[0].raised, ['archer-1']); assert.equal(told[0].observed, '1 archer levelled up');
    const next = applyResult(s, { won: true, reason: 'Held', tick: 100, events: log, survey: sim.survey() });
    assert.deepEqual(next.history[0].rose, ['archer']);
    assert.deepEqual(parseSurvival(JSON.parse(JSON.stringify(next))).history[0].rose, ['archer']);
  } finally { sim.free(); }
});

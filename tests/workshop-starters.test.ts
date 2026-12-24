import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { cuttingList } from '../src/game/assembly.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { blank, bench, designPlan, openDesign } from '../src/game/designer.ts';
import { Simulation } from '../src/sim/sim.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { previewTrap, validTrapPlan, type TrapPlan } from '../src/game/trapPlans.ts';
import { cost, parseBlueprint, SPEC } from '../src/sim/model.ts';
import { buildLock, priceOf, PRICE } from '../src/sim/village.ts';

function read(plan: TrapPlan) {
  const bp = openDesign(JSON.parse(JSON.stringify(plan)));
  if (typeof bp === 'string') assert.fail(bp);
  return bp;
}

for (const { plan } of starterPlans()) {
  test(plan.name + ' can be edited, saved, reopened and rotated in another yard', () => {
    assert.ok(validTrapPlan(plan));
    const bp = read(plan);
    const saved = designPlan(bp, 'My copy');
    assert.ok(validTrapPlan(saved));
    const copy = read(saved);
    assert.equal(cost(copy), cost(plan));
    assert.equal(copy.fastenings.length, plan.fastenings.length);
    for (const yaw of [0,90,180,270]) {
      const result = previewTrap(saved, { x:0, z:0, yaw }, blank(), bench);
      assert.equal(result.error, null);
      assert.equal(result.next.pieces.length, plan.pieces.length);
      parseBlueprint(result.next, { [bench.id]: bench });
    }
    bp.pieces[0].x = 8;
    assert.deepEqual(starterPlans().find(s => s.plan.name === plan.name)!.plan, plan);
  });
}

test('all eleven plans can be assembled with ordinary stock, one operation at a time', () => {
  const all = starterPlans();
  assert.equal(all.length,11);
  for (const {plan} of all) {
    assert.ok(plan.pieces.length > 1);
    const expected = read(plan);
    let bp=blank();
    for (const step of cuttingList(plan)) {
      assert.ok(!['gate','logroll','bridge','slide'].includes(step.tool));
      assert.ok(step.targets.length && step.targets.every(at=>at.every(Number.isFinite)));
      const next=step.build(bp);
      if (typeof next==='string') assert.fail(plan.name+' '+step.detail+' '+next);
      assert.ok(next.pieces.length-bp.pieces.length<=1);
      bp=next;
    }
    assert.deepEqual(bp.pieces,expected.pieces);
    assert.equal(cost(bp),cost(expected));
    assert.deepEqual(priceOf(bp),priceOf(expected));
    const ties=(b:typeof bp)=>b.fastenings.map(f=>f.cable ? f :
      {ends:[f.a,f.b].sort(),kind:f.kind,hinge:!!f.hinge}).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
    const reloaded=read(designPlan(bp,plan.name));
    assert.deepEqual(ties(reloaded),ties(expected),plan.name);
  }
});

test('fitted gates use the gate permission even in yards without loose panels', () => {
  for(const {plan} of starterPlans().filter(s=>s.icon==='gate')){
    assert.equal(buildLock(plan,[])?.id,'gates');
    const available={...bench,allowed:bench.allowed.filter(k=>k!=='merlon')};
    const blocked={...bench,allowed:bench.allowed.filter(k=>k!=='gate')};
    assert.equal(previewTrap(plan,{x:0,z:0,yaw:0},blank(),available).error,null);
    assert.match(previewTrap(plan,{x:0,z:0,yaw:0},blank(),blocked).error!,/Gates/);
  }
});

test('legacy single gate and log rack plans retain costs, locks and permissions', () => {
  for (const kind of ['gate','logroll'] as const) {
    const plan: TrapPlan = {name:'Old save',workshop:true,fastenings:[],
      pieces:[{id:kind+'-1',kind,x:0,y:SPEC[kind].size[1]/2,z:0,yaw:0}]};
    assert.ok(validTrapPlan(plan));
    assert.equal(read(plan).pieces[0].kind,kind);
    assert.equal(cost(plan), SPEC[kind].cost);
    assert.deepEqual(priceOf(plan), PRICE[kind]);
    assert.equal(buildLock(plan, [])?.id, kind === 'gate' ? 'gates' : 'logs');
    const restricted = { ...bench, allowed: bench.allowed.filter(k => k !== kind) };
    assert.ok(previewTrap(plan, {x:0,z:0,yaw:0}, blank(), restricted).error);
  }
});

test('a gatehouse and a single gate respond independently and together after a save', t => {
  const gate = starterPlans().find(s => s.plan.name === 'Gate')!.plan;
  const house = starterPlans().find(s => s.plan.name === 'Timber gatehouse')!.plan;
  const left = previewTrap(house, {x:-3,z:0,yaw:0}, blank(), bench);
  assert.equal(left.error, null);
  const both = previewTrap(gate, {x:3,z:0,yaw:90}, left.next, bench);
  assert.equal(both.error, null);
  const bp = parseBlueprint(JSON.parse(JSON.stringify(both.next)), { [bench.id]: bench });
  const d = new DesignTest(RAPIER, bp);
  t.after(() => d.free());
  d.advance(100);
  const positions = () => bp.pieces.filter(p => p.gear?.kind === 'slide').map(p => d.sim.gateOpen(p.id));
  const weight = () => d.sim.pos(d.sim.body('stone-1')!)[1];
  const top = weight();
  assert.deepEqual(positions(), [0,0]);
  for (const kind of ['open','close'] as const) {
    d.advance(150,{kind,id:'merlon-1'});
    assert.ok(kind==='open' ? weight()<top-1.8 : Math.abs(weight()-top)<.2);
    assert.deepEqual(positions(), [kind === 'open' ? 1 : 0,0]);
  }
  for (const open of [true,false,true,false]) {
    d.sim.driveGate({id:null,open});
    d.advance(150);
    assert.deepEqual(positions(), open ? [1,1] : [0,0]);
  }
});

for (const [name, releases] of Object.entries({'Swinging log':1, 'Boulder deadfall':1, 'Dropping platform':2, 'Log ramp':1})) {
  test(name + ' holds until the raider trips the release, including after editing and saving', t => {
    const starter = starterPlans().find(s => s.plan.name === name)!.plan;
    const copy = designPlan(read(starter), 'My trap');
    const d = new DesignTest(RAPIER, read(copy), [0,0,4.5]);
    t.after(() => d.free());
    const before = d.advance(120);
    assert.ok(!before.data.events.some(e => e.rope === 'paid' || e.type === 'release'));
    const load = d.sim.body(name === 'Log ramp' || name === 'Swinging log' ? 'beam-1' : 'plank-1')!;
    const initial = d.sim.pos(load);
    assert.ok(initial[1] > 1);
    const after = d.advance(310);
    assert.equal(after.data.events.filter(e => e.rope === 'paid').length, releases);
    assert.ok(Math.hypot(...d.sim.pos(load).map((n,i) => n - initial[i])) > .45);
  });
}


test('the common wire holds three separate round bodies, then releases every line', t => {
  const plan=starterPlans().find(s=>s.plan.name==='Log roll')!.plan;
  const b=read(designPlan(read(plan),'My rollers'));
  const d=new DesignTest(RAPIER,b,[0,0,4.5]);
  t.after(()=>d.free());
  const logs=b.pieces.filter(p=>p.kind==='beam' && !p.sawn);
  assert.equal(logs.length,3);
  const start=d.advance(120);
  assert.ok(!start.data.events.some(e=>e.rope==='paid'||e.type==='release'));
  const positions=()=>logs.map(p=>d.sim.pos(d.sim.body(p.id)!));
  const held=positions();
  assert.ok(held.every(p=>p[1]>.6));
  const events=d.advance(170).data.events;
  assert.equal(events.filter(e=>e.rope==='paid').length,3);
  assert.ok(positions().every((p,i)=>Math.hypot(p[0]-held[i][0], p[2]-held[i][2])>1.4 && p[1]<.4));
});

test('removing a post or the header defeats a frame-mounted winch, including after rotation', t => {
  const gate = starterPlans()[0].plan;
  for (const yaw of [0,90,180,270]) {
    const yard = previewTrap(gate,{x:0,z:0,yaw},blank(),bench);
    assert.equal(yard.error,null);
    const d = new DesignTest(RAPIER, yard.next);
    t.after(()=>d.free());
    const id='merlon-1';
    d.advance(110);
    assert.equal(d.sim.gateOpen(id),0);
    const support=d.sim.body(yaw%180===0?'post-1':'beam-1')!;
    d.sim.remove(support);
    const result=d.advance(30);
    assert.ok(result.data.events.some(e=>e.type==='jam' && e.id===id));
    assert.ok(!d.sim.body(id) || d.sim.body(id)!.gone);
  }
});

test('a loaded ramp needs its posts, a light board stands on its clamp', () => {
  const settle = (plan: TrapPlan) => {
    const s = new Simulation(RAPIER, read(plan), bench), deck = s.body('plank-1')!, y = s.pos(deck)[1];
    for (let i = 0; i < 300; i++) s.step();
    return y - s.pos(deck)[1];
  };
  for (const name of ['Log roll', 'Log ramp']) {
    const plan = structuredClone(starterPlans().find(s => s.plan.name === name)!.plan);
    assert.ok(settle(plan) < .02, name);
    plan.pieces = plan.pieces.filter(p => p.kind !== 'post');
    plan.fastenings = plan.fastenings.filter(f => !f.a.startsWith('post'));
    assert.ok(settle(plan) > .4, name + ' without posts');
  }
  const a = 25 * Math.PI / 180;
  assert.ok(settle({ name: 'board', workshop: true, pieces: [{ id: 'plank-1', kind: 'plank', x: 0, z: 0, yaw: 0, roll: 25,
    y: +(1.25 * Math.sin(a) + .07 * Math.cos(a)).toFixed(6), cut: [2.5, .14, .9] }], fastenings: [{ id: 'foot-1', a: 'plank-1', b: 'ground', kind: 'iron' }] }) < .05);
});

test('both ramps bowl over soldiers wherever they come down the path', () => {
  // None of these starts were used to choose the slope and wire.
  for (const name of ['Log roll', 'Log ramp']) {
    let hits = 0;
    const starts: [number, number, 'scout' | 'squad'][] = [[-.3, 5, 'scout'], [.2, 5.7, 'scout'], [.5, 4.7, 'scout'], [-.2, 6.4, 'scout'], [.6, 6, 'scout'], [-.2, 4.8, 'squad'], [.2, 5.4, 'squad'], [-.4, 4.4, 'squad']];
    for (const [x, z, who] of starts) {
      const d = new DesignTest(RAPIER, read(starterPlans().find(s => s.plan.name === name)!.plan), [x, 0, z], who);
      if (d.advance(400).data.events.some(e => e.type === 'down' && e.id.startsWith('footman'))) hits++;
      d.free();
    }
    assert.ok(hits >= 6, `${name} hit on ${hits} of ${starts.length}`);
  }
});

test('building a log roll by hand costs about what the ready-made one does', () => {
  const own = cost(starterPlans().find(s => s.plan.name === 'Log roll')!.plan);
  assert.ok(own <= SPEC.logroll.cost * 1.3, `${own} against ${SPEC.logroll.cost}`);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER } from './lab.ts';
import { blank, half, openDesign, stock, designPlan, bench, parts } from '../src/game/designer.ts';
import { brushPart, tiltPart, turnPart } from '../src/game/workshopEdits.ts';
import { bridgeHoist, counterweightBridge } from '../src/game/hoist.ts';
import { yardFit } from '../src/game/designYard.ts';
import { canTilt, contacts, knotAt, linePath, parseBlueprint, sizeOf } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { rot } from '../src/sim/math.ts';

test('Tilt seats solid stock, round trips through saved plans, and leaves dedicated mechanisms alone', () => {
  for (const kind of ['post','beam','sawn','brace','plank','merlon','stone','block'] as const) {
    const bp = blank();
    const p = brushPart(bp,{stock:kind,tilt:25,roll:25,yaw:90,postHeight:2.4,foot:false});
    assert.equal(p.roll,25);
    p.y = half(p)[1];
    bp.pieces.push(p);
    const change = tiltPart(bp,p,-50);
    assert.equal(change.reason,undefined,kind);
    const q = change.bp.pieces[0];
    assert.ok(Math.abs(q.y-half(q)[1])<.00001);
    const saved = openDesign(designPlan(change.bp,kind));
    if (typeof saved === 'string') assert.fail(saved);
    assert.equal(saved.pieces[0].roll,-50);
    assert.equal(p.roll,25);
    assert.ok(tiltPart(bp,p,181).reason);
  }
  for(const kind of ['tree','cart','lever','slide'] as const) {
    const p = kind === 'tree' ? {...stock(blank(),'post'),postHeight:undefined,tree:true as const} : stock(blank(),kind);
    assert.equal(canTilt(p),false);
    assert.throws(()=>parseBlueprint({...blank(),pieces:[{...p,roll:35}]},{[bench.id]:bench}));
  }
});

test('Trees are no longer offered as parts, but older plans that hold one still open unchanged', () => {
  assert.ok(!(parts as readonly string[]).includes('tree'));
  const bp = blank();
  bp.pieces.push({id:'post-1',kind:'post',tree:true,x:0,y:2.4,z:0,yaw:0});
  const saved = openDesign(designPlan(bp,'Old tree'));
  if (typeof saved === 'string') assert.fail(saved);
  assert.equal(saved.pieces[0].tree,true);
  assert.equal(sizeOf(saved.pieces[0])[1],4.8);
  assert.equal(saved.pieces[0].y,2.4);
});

test('stock wall braces keep the original lever arm while custom braces use the actual foot', () => {
  for (const custom of [false, true]) {
    const bp = blank(), p = stock(bp, 'brace', 0, 3.6, 45);
    if (custom) p.cut = [...sizeOf(p)];
    p.y = half(p)[1];
    bp.pieces.push(p);
    bp.fastenings.push({id:'foot',kind:'rope',a:p.id,b:'ground'});
    const joint = contacts(bp.pieces, [])[0].p;
    const sim = new Simulation(RAPIER, bp, bench);
    try {
      const foot = sim.links.find(link => link.id === 'foot')!.pa;
      assert.ok(Math.abs(foot[0] - joint[0]) < .0001);
      if (custom) assert.ok(Math.abs(foot[0] - p.x) > .5);
      else assert.equal(foot[0], p.x);
    } finally {
      sim.free();
    }
  }
});

test('Turning and tilting a planted post leave its foot in place', () => {
  const bp = blank(), p = stock(bp,'post');
  p.y = half(p)[1];
  bp.pieces.push(p);
  bp.fastenings.push({a:p.id,b:'ground',kind:'iron',id:'foot'});
  const a = tiltPart(bp,p,30);
  assert.equal(a.reason, undefined);
  const b = turnPart(a.bp,{...a.bp.pieces[0],yaw:90});
  assert.equal(b.reason,undefined);
  const q = b.bp.pieces[0], [x,,z] = knotAt(q,[0,-sizeOf(p)[1]/2,0]);
  assert.ok(Math.hypot(x,z)<.00001 && q.roll===30);
});

function scenario() {
  const sc = SCENARIOS.moat;
  const bp = openDesign(counterweightBridge());
  if (typeof bp === 'string') assert.fail(bp);
  const base = {...blank(),scenario:sc.id,scenarioVersion:sc.version,seed:101};
  const placed = yardFit(bp,base,sc,{x:0,z:0});
  assert.equal(placed.error,null);
  const yard = parseBlueprint(placed.next,SCENARIOS);
  const deck = yard.pieces[0];
  const rig = bridgeHoist(yard,deck.id);
  assert.ok(rig?.lower);
  return {sc,yard,deck,rig};
}

test('Tilting a hinged deck keeps the stay length fixed and blocks edits past full extension', () => {
  const bp = openDesign(counterweightBridge());
  if (typeof bp === 'string') assert.fail(bp);
  const deck = bp.pieces[0], stay = bridgeHoist(bp,deck.id)!.lower!.line;
  const blocked = tiltPart(bp,deck,45);
  assert.equal(blocked.bp,bp);
  assert.match(blocked.reason!,/taut/);
  const {bp: raised,reason} = tiltPart(bp,deck,75);
  assert.equal(reason,undefined);
  const line = raised.fastenings.find(f=>f.id===stay.id)!;
  assert.ok(Math.abs(linePath(line,raised.pieces)+line.cable!.slack!-linePath(stay,bp.pieces))<.00001);
});

for (const start of [135, 210]) test('Guard lifts the bridge once with two pulleys, starting at tick ' + start, () => {
  const {sc,yard,deck,rig} = scenario();
  yard.units=[{id:'guard-1',kind:'guard',x:2.25,y:0,z:-2.1,yaw:0}];
  const s = new Simulation(RAPIER,yard,sc);
  const height = () => s.pos(s.body(rig.weight.id)!)[1];
  const slope = () => rot(s.rotation(s.body(deck.id)!),[1,0,0])[1];
  try {
    for(let i=0;i<830;i++){
      if(i===start){
        assert.ok(slope()>.85);
        s.command({type:'lever',id:rig.lower!.lever.id});
      }
      if(i===start+210){
        assert.ok(Math.abs(slope())<.05 && height()>2.6);
        s.command({type:'lever',id:rig.raise.lever.id});
      }
      if(i===start+220)assert.ok(height()>2.6);
      if(i===720)s.command({type:'lever',id:rig.raise.lever.id});
      s.step();
    }
    assert.ok(slope()>.78 && height()<.5);
    assert.ok(s.links.some(l=>l.id===rig.axle.id && l.hinge));
    assert.ok(s.links.some(l=>l.id===rig.haul.id && l.cable?.guides.length===2));
    assert.equal(s.drain().events.filter(e=>e.device==='trip').length,2);
  } finally {s.free();}
});

test('No operator means no lever motion. Rewiring the lift removes the shortcut.', () => {
  const {sc,yard,deck,rig} = scenario();
  const s = new Simulation(RAPIER,yard,sc);
  try {
    s.command({type:'lever',id:rig.lower!.lever.id});
    for(let i=0;i<255;i++)s.step();
    assert.ok(s.pos(s.body(deck.id)!)[1]>1.35);
    assert.ok(!s.machines.state(rig.lower!.lever.id)?.used);
  } finally {s.free();}
  rig.raise.lever.gear!.cords = [];
  assert.equal(bridgeHoist(yard,deck.id),undefined);
});

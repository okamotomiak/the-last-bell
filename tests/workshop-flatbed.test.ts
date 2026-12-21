import { test } from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { blank, stock, bench, designPlan, openDesign, locate, setPart } from '../src/game/designer.ts';
import { previewTrap, validTrapPlan } from '../src/game/trapPlans.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { runError, type Blueprint, type Piece } from '../src/sim/model.ts';
import { gearIssue } from '../src/sim/fittings.ts';
import { drawingSpace, fitView, viewpoint } from '../src/game/ui/designerSpace.ts';
import { HZ, SETTLE } from '../src/sim/tune.ts';
await R.init();

function put(bp: Blueprint, piece: Piece, z: number) {
  const p = locate(bp, piece, [0,0,z], true, true);
  const placed = setPart(bp, p);
  if (typeof placed === 'string') throw Error(placed);
  Object.assign(bp, placed);
  return p;
}
function ramp(drop = 2, endHeight = 0) {
  const bp = blank(), p = stock(bp, 'cart');
  Object.assign(p.gear!, {drop,endHeight});
  const cart = put(bp,p,-3);
  assert.equal(runError(bp,bench),null);
  return {bp,cart};
}

test('Fit keeps the entire single downhill rail and the cart at its stop in view', () => {
  const { bp, cart } = ramp(1);
  const view = fitView(viewpoint('Side'), bp.pieces, 930, 590);
  const space = drawingSpace(930, 590, view, 4);
  for (const z of [cart.z - .8, cart.z + 5 + .8]) {
    const { x } = space.screen([0, cart.y, z]);
    assert.ok(x > 0 && x < 930);
  }
});

test('Rail legs are real removable posts. Raised stops, rotation and supports survive blueprints', () => {
  const {bp,cart} = ramp(2,1.5);
  assert.equal(bp.fastenings.length, 6);
  const plan = designPlan(bp,'Raised end');
  assert.ok(validTrapPlan(plan));
  assert.equal(typeof openDesign(plan),'object');
  const {error,next} = previewTrap(plan,{x:0,z:0,yaw:90},blank(),bench);
  assert.ok(!error,error ?? '');
  assert.equal(runError(next,bench),null);
  const t = new DesignTest(R,next);
  try {
    const p = next.pieces.find(x=>x.gear)!;
    t.advance(SETTLE);
    t.advance(145);
    const [x,y] = t.sim.pos(t.sim.body(p.id)!);
    assert.ok(Math.abs(x-p.x-5)<.01 && Math.abs(y-1.78)<.01);
  } finally {t.free()}
  const lost = new DesignTest(R,bp);
  try {
    lost.advance(100);
    lost.sim.remove(lost.sim.body(bp.pieces[0].id)!);
    assert.ok(lost.advance(3).data.events.some(e=>e.device==='jam' && e.id===cart.id));
    assert.equal(lost.sim.body(cart.id),undefined);
  } finally {lost.free()}
  assert.match(runError({...bp,pieces:bp.pieces.slice(1)},bench)!,/posts/);
  for (const drop of [-1,NaN,Infinity,6]) assert.ok(gearIssue({...cart,gear:{...cart.gear!,drop}}));
});

test('Loose cargo rides by friction, flies beyond the high stop, then lands. No false jams', () => {
  const {bp,cart}=ramp(2,1.5);
  const stone=put(bp,stock(bp,'stone'),-3);
  const t=new DesignTest(R,bp);
  try {
    t.advance(SETTLE);
    const early=t.advance(70);
    assert.ok(!early.data.events.some(e=>e.device==='jam'));
    const deck=t.sim.body(cart.id)!, rock=t.sim.body(stone.id)!;
    assert.ok(Math.abs(t.sim.pos(deck)[2]-t.sim.pos(rock)[2])<.03);
    t.advance(66);
    assert.equal(deck.aux,1);
    assert.ok(t.sim.pos(rock)[2]>3 && t.sim.pos(rock)[1]<2.3);
    assert.ok(t.advance(60).data.events.some(e=>e.id===stone.id && e.type==='fracture'));
  } finally {t.free()}
});

test('A trip line releases a fastened front log. Impact is credited to the log',()=>{
  const {bp,cart}=ramp();
  const log=put(bp,stock(bp,'beam'),-2.25);
  bp.fastenings.push({a:log.id,b:cart.id,kind:'iron',id:'tie-1'});
  const trigger=put(bp,stock(bp,'trip'),3.5);
  trigger.gear!.cords=[{to:cart.id}];
  const t=new DesignTest(R,bp,[0,0,4.5]);
  try {
    const {data}=t.advance(250);
    assert.ok(data.events.some(e=>e.device==='trip' && e.id===trigger.id));
    assert.ok(data.wounds.some(w=>w.by===log.id && w.id==='footman-1'));
  } finally {t.free()}
});

test('A steeper slope gains speed. Towing a stone slows the cart while pulling the stone toward the rails',()=>{
  function distance(drop:number,tow=false){
    const {bp,cart}=ramp(drop);
    if(tow){
      const loose=stock(bp,'stone');
      loose.cut=[.38,.35,.35];
      const stone=put(bp,loose,-5);
      bp.fastenings.push({a:cart.id,b:stone.id,kind:'rope',id:'line-1',
        cable:{a:[0,-.24,-.8],b:[0,0,.17],material:'rope'}});
    }
    const t=new DesignTest(R,bp);
    try {
      t.advance(SETTLE);
      const deck=t.sim.body(cart.id)!;
      assert.equal(deck.aux,0);
      t.advance(96);
      if(tow) assert.ok(t.sim.pos(t.sim.body('stone-1')!)[2]>-3);
      return deck.aux;
    } finally {t.free()}
  }
  const free=distance(2);
  assert.ok(free>distance(1));
  assert.ok(free>distance(2,true));
  assert.equal(free,distance(2));
});

test('An unbraked slope starts under gravity, empty or loaded. A cord holds it until signalled', () => {
  for (const [cargo, wired] of [[false, false], [true, false], [true, true]]) {
    const { bp, cart } = ramp(1);
    if (cargo) for (let i = 0; i < 2; i++) {
      const stone = stock(bp, 'stone');
      stone.cut = [.64, .6, .6];
      put(bp, stone, -3);
    }
    const lever = wired ? put(bp, stock(bp, 'lever'), 4) : undefined;
    if (lever) lever.gear!.cords = [{ to: cart.id }];
    const t = new DesignTest(R, bp);
    try {
      const deck = t.sim.body(cart.id)!;
      t.advance(SETTLE);
      assert.equal(deck.aux, 0);
      if (lever) {
        t.advance(HZ);
        assert.equal(deck.aux, 0);
        t.sim.machines.tryPart(lever.id);
      }
      const events = t.advance(HZ).data.events;
      const run = t.sim.pos(deck)[2] - cart.z;
      assert.ok(run > .85 && run < 1.05, 'same gravity-driven start with no extra push');
      assert.equal(events.filter(e => e.id === cart.id && e.device === 'move').length, 1);
      assert.equal(t.advance(2 * HZ).data.events.filter(e => e.id === cart.id && e.device === 'stop').length, 1);
      assert.equal(deck.aux, 1);
    } finally { t.free(); }
  }
});

test('A level flatbed stays put under cargo but can be pulled without a launch command', () => {
  const { bp, cart } = ramp(0);
  put(bp, stock(bp, 'stone'), -3);
  const t = new DesignTest(R, bp);
  try {
    t.advance(SETTLE + HZ);
    const body = t.sim.body(cart.id)!;
    assert.ok(body.aux < .001);
    assert.equal(t.sim.machines.state(cart.id)?.used, undefined);
    body.rb.applyImpulse({x: 0, y: 0, z: 320}, true);
    t.advance(HZ);
    assert.ok(body.aux > .02);
    assert.ok(body.rb.linvel().z < 1.5, 'passive motion must not engage the launch push');
  } finally { t.free(); }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { bench, blank, stock, openDesign } from '../src/game/designer.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { signal } from '../src/game/workshopEdits.ts';
import { cableHost, runError } from '../src/sim/model.ts';
import { SETTLE } from '../src/sim/tune.ts';
import { materialPrice } from '../src/sim/village.ts';
import type { Animal } from '../src/sim/fittings.ts';

await R.init();
function pen(k:Animal) {
  const bp = openDesign(starterPlans().find(s => s.icon === 'shop-'+k)!.plan);
  if(typeof bp === 'string') assert.fail(bp);
  assert.equal(runError(bp,bench),null);
  return bp;
}

for (const k of ['dog','bear'] as const) {
  test(k+' stays inside until a gate opens and cannot be wired or fastened', t=>{
    const bp=pen(k), occupant=bp.pieces.find(p=>p.gear?.kind===k)!;
    const line=bp.pieces.find(p=>p.gear?.kind==='trip')!;
    delete line.gear!.cords;
    assert.equal(typeof signal(bp,line,{to:occupant.id}),'string');
    assert.equal(cableHost(occupant),false);
    assert.ok(materialPrice(occupant).food);
    const d=new DesignTest(R,bp,[0,0,4.5]);
    t.after(()=>d.free());
    d.advance(270);
    const u=d.sim.units.find(occupant.id)!;
    assert.equal(d.sim.units.home.length,0);
    assert.equal(d.sim.units.raiders.length,1);
    assert.equal(u.state,'wait');
    assert.ok(Math.abs(u.z+2)<.1);
    d.advance(420,{kind:'open',id:bp.pieces[0].id});
    assert.ok(u.z > 0 || Math.abs(u.x)>1.6 || u.z < -4);
  });

  test(k+' trip line, gate, pursuit and attack play back consistently',()=>{
    function run(){
      const d=new DesignTest(R,pen(k),[0,0,4.5]);
      try {
        const r=d.advance(880).data;
        const beast=r.bodies.find(b=>b.animal===k)!;
        assert.ok(beast && beast.kind==='unit' && !beast.side);
        assert.equal(d.sim.units.survivors().length,0);
        const gate=r.events.find(e=>e.type==='gate')!;
        const hit=r.events.find(e=>e.other===beast.id && (e.type==='hurt'||e.type==='down'))!;
        assert.ok(gate && hit && gate.tick<hit.tick);
        assert.equal(hit.id,'footman-1');
        return r.events.map(e=>[e.id,e.tick,e.type,e.other]);
      } finally { d.free(); }
    }
    assert.deepEqual(run(),run());
  });
}
test('a loose animal targets the nearest person on either side and ignores other beasts', t=>{
  for(const homeFirst of [true,false]){
    const bp=blank();
    const bear=stock(bp,'bear');
    bear.y=.75;
    bp.pieces.push(bear);
    const dog=stock(bp,'dog');
    Object.assign(dog,{x:1,y:.5});
    bp.pieces.push(dog);
    bp.units.push({kind:'guard',id:'guard-1',x:0,y:0,z:homeFirst?-1.15:-5,yaw:0});
    const d=new DesignTest(R,bp,[0,0,homeFirst?5:1.15]);
    t.after(()=>d.free());
    d.advance(SETTLE+2);
    const u=d.sim.units.find(bear.id)!;
    const id=homeFirst?'guard-1':'footman-1';
    assert.equal(u.mem.prey,id);
    const target=d.sim.units.find(id)!;
    const hp=target.hp;
    d.advance(46);
    assert.ok(target.hp<hp);
  }
});

test('a broken gate frees the dog without a trigger', t=>{
  const bp=pen('dog');
  delete bp.pieces.find(p=>p.gear?.kind==='trip')!.gear!.cords;
  const d=new DesignTest(R,bp,[0,0,4.5]);
  t.after(()=>d.free());
  d.advance(190);
  const u=d.sim.units.find(bp.pieces.find(p=>p.gear?.kind==='dog')!.id)!;
  assert.equal(u.state,'wait');
  d.sim.remove(d.sim.body(bp.pieces.find(p=>p.gear?.kind==='slide')!.id)!);
  const events=d.advance(700).data.events;
  assert.ok(events.some(e=>e.other===u.id && e.id==='footman-1' && (e.type==='hurt'||e.type==='down')));
});

test('a bear changes targets when its first opponent falls', t=>{
  const bp=blank(),bear=stock(bp,'bear');
  bear.y=.75;
  bp.pieces.push(bear);
  const d=new DesignTest(R,bp);
  t.after(()=>d.free());
  d.advance(SETTLE);
  const first=d.sim.units.recruit('footman',0,1.15);
  const second=d.sim.units.recruit('footman',0,4);
  const u=d.sim.units.find(bear.id)!;
  d.advance(2);
  assert.equal(u.mem.prey,first.id);
  d.advance(50);
  assert.equal(first.state,'down');
  assert.equal(u.mem.prey,second.id);
});

for (const k of ['dog','bear'] as const) {
  test(k+' waits inside a closed pen, runs out through an open gate and leaves alive', t=>{
    const bp=pen(k), id=bp.pieces.find(p=>p.gear?.kind===k)!.id;
    const d=new DesignTest(R,bp);
    t.after(()=>d.free());
    d.advance(SETTLE+120);
    const u=d.sim.units.find(id)!;
    assert.equal(u.state,'wait');
    assert.ok(Math.abs(u.z+2)<.1);
    d.advance(170,{kind:'open',id:bp.pieces[0].id});
    assert.equal(String(u.state),'retreat');
    assert.ok(u.z > -1);
    const r=d.advance(1250).data;
    assert.ok(u.b.gone && u.hp>0 && d.sim.units.escaped.has(id));
    assert.ok(!r.events.some(e=>e.id===id && e.type==='down'));
    assert.ok(!d.sim.survey('live').pieces.some(p=>p.id===id));
    assert.ok(!d.sim.survey('save').pieces.some(p=>p.id===id));
  });

  test(k+' ignores a person behind a shut gate and does not turn back for a late arrival', t=>{
    const bp=pen(k), beast=bp.pieces.find(p=>p.gear?.kind===k)!;
    delete bp.pieces.find(p=>p.gear?.kind==='trip')!.gear!.cords;
    bp.units.push({kind:'guard',id:'guard-1',x:0,y:0,z:beast.z,yaw:0});
    beast.z=3;
    const d=new DesignTest(R,bp);
    t.after(()=>d.free());
    d.advance(SETTLE+80);
    const u=d.sim.units.find(beast.id)!;
    assert.equal(u.state,'retreat');
    assert.equal(u.mem.prey,undefined);
    assert.ok(u.z>3);
    d.sim.units.recruit('footman',u.x+2,u.z);
    d.advance(24);
    assert.equal(u.state,'retreat');
    assert.equal(u.mem.prey,undefined);
  });

  test(k+' runs away after its last reachable target goes down', t=>{
    const bp=blank(), beast=stock(bp,k);
    beast.y=k==='bear'?.75:.5;
    bp.pieces.push(beast);
    const d=new DesignTest(R,bp);
    t.after(()=>d.free());
    d.advance(SETTLE);
    const foe=d.sim.units.recruit('footman',0,3);
    const u=d.sim.units.find(beast.id)!;
    d.advance(2);
    assert.equal(u.mem.prey,foe.id);
    d.sim.units.hurt(foe,99,'test','test');
    d.advance(90);
    assert.equal(u.state,'retreat');
    assert.equal(u.mem.prey,undefined);
    assert.ok(u.z>0);
  });
}

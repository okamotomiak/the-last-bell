// Reproducible Long Siege sandboxes. Run with node --experimental-strip-types --test tests/physics.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { forecast, longScenario, newVillage, readLong, SCAR_LIMIT } from '../src/sim/village.ts';
import { momentum, newRecording } from '../src/game/recording.ts';

function yard(configure?: (save: ReturnType<typeof newVillage>) => void) {
  const save = newVillage('normal', 5);
  save.village.next = save.village.grow = 999;
  configure?.(save);
  return new Simulation(RAPIER, save.blueprint, longScenario(save.village));
}
function reload(s: Simulation) {
  const save = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } })));
  s.free();
  return new Simulation(RAPIER, save.blueprint, longScenario(save.village));
}
function run(s: Simulation, ticks: number) { for (let i = 0; i < ticks; i++) s.step(); }

test('a jam survives cleanup and a crew can finish clearing it after reload', () => {
  let s = yard(({ blueprint }) => blueprint.pieces.push({ kind:'gate',id:'gate-1',x:-1,y:1.1,z:0,yaw:0 }));
  s.command({type:'gate',id:'gate-1',open:true}); run(s,148);
  s.make('wreck-1',null,'board',[1.6,0.42,0.56],[-1,0.33,0],[0,0,0,1],false,{type:'plank'}).shifted = true;
  run(s,32); s.command({type:'gate',id:'gate-1',open:false}); run(s,1500);
  assert.ok(s.gateOpen('gate-1') > 0.1);
  assert.equal(s.realm!.jams.size,1);
  s.command({type:'clear',id:'gate-1'}); s = reload(s); run(s,540);
  assert.equal(s.gateOpen('gate-1'),0); assert.ok(s.drain().events.some(e => e.type === 'salvage')); s.free();
});

test('a sustained load warns before release and permanently strains the post', () => {
  const s = yard(({blueprint:b}) => {
    b.pieces.push({kind:'post',id:'post-1',x:-1,y:1.2,z:0,yaw:0});
    b.fastenings.push({id:'foot',a:'post-1',b:'ground',kind:'rope'});
  });
  run(s,60); const post = s.body('post-1')!;
  for (let i=0; i<60 && s.links.some(l=>l.id==='foot'); i++) {
    post.rb.setRotation({x:0,y:0,z:Math.sin(0.04),w:Math.cos(0.04)},true); s.step();
  }
  const events=s.drain().events, a=events.find(e=>e.type==='strain'), b=events.find(e=>e.type==='release');
  assert.ok(a && b && b.tick-a.tick >= 30); assert.ok(post.wear>0); s.free();
});

test('a roof and wall can collapse separately without removing the house', () => {
  const s=yard(), b=s.body('house-1')!, room=s.realm!.room;
  s.damage(b,0.57,'storm','Damage'); const h=b.col.halfExtents()!.y;
  assert.equal(s.realm!.room,room-3);
  s.damage(b,0.25,'storm','Damage'); assert.ok(b.col.halfExtents()!.y<h);
  assert.equal(s.bodies.filter(p=>p.id.startsWith('wreck-')).length,4);
  assert.ok(!b.gone); s.free();
});

test('paid repairs take labor, do not charge twice and restore beds after reload', () => {
  let s=yard(); const b=s.body('house-1')!, cmd={type:'mend' as const,id:b.id};
  s.damage(b,0.66,'storm','Damage'); s.command(cmd);
  const paid=s.realm!.s.stock.wood; s.command(cmd); assert.equal(s.realm!.s.stock.wood,paid);
  run(s,270); assert.ok(b.wear>0 && b.wear<0.66);
  s=reload(s); run(s,600); assert.ok(s.body(b.id)!.wear<0.001);
  assert.equal(s.realm!.room,7); assert.deepEqual(s.realm!.s.repairs,{}); s.free();
});

test('the storm follows saved time, recovers, and leaves the original scenario untouched', () => {
  const start=forecast(5,0).until;
  let s=yard(({village})=>{village.time=start-11;}); run(s,90);
  assert.ok(s.drain().events.some(e=>e.type==='front')); s=reload(s); run(s,1400);
  assert.equal(s.grip(1),0.62); assert.equal(s.s.weather!.rain,0);
  assert.equal(forecast(5,start+65).rain,0); assert.equal(forecast(5,185).dusk,1); s.free();
});

test('a packed group yields without deadlocking or relying on the collision fallback', () => {
  const s=yard(({village,blueprint})=>{
    blueprint.units=[];
    for(let i=0;i<14;i++) village.raid.push({type:'footman',hp:3,x:(i%4-1.5)*0.57,z:9+Math.floor(i/4)*0.57});
  });
  run(s,5); assert.ok(s.units.list.some(u=>Number(u.mem.squeeze)>0));
  run(s,360); assert.equal(s.units.list.filter(u=>u.z<2).length,14);
  assert.ok(!s.units.list.some(u=>u.mem.thin)); s.free();
});

test('impacts leave bounded ground marks that survive saves and recording rollover', () => {
  let s=yard(); s.boulder([0,4,0],[0,-3,2],220,'raid'); run(s,100);
  assert.ok(s.realm!.s.scars!.some(m=>m.kind==='dent')); s=reload(s);
  assert.ok(s.drain().events.some(e=>e.type==='scar' && e.observed==='dent'));
  for(let i=0;i<120;i++) s.realm!.mark([i%12,0,Math.floor(i/12)],'ash');
  s.restart(); assert.equal(s.drain().events.filter(e=>e.type==='scar').length,SCAR_LIMIT); s.free();
});

test('a large fire triggers refilling and leaves cooling embers', () => {
  const s=yard(); run(s,65); const b=s.body('lumber-1')!; b.fire=0.94; run(s,420);
  const o=s.drain(); assert.equal(b.fire,0); assert.ok(o.notes.some(n=>n.reason.includes('Refilling')));
  assert.ok(o.events.some(e=>e.type==='smoulder')); s.free();
});

test('someone shoved up onto a farm gets off it again and goes on with their work', () => {
  for (const [x, z] of [[-8, -3], [-6.7, -4.3], [-8.5, -1.6]]) {
    const s = yard(({ village, blueprint }) => { blueprint.pieces.push({ kind: 'farm', id: 'farm-1', x: -8, y: 0.25, z: -3, yaw: 0 }); village.sites['farm-1'] = { done: 1, want: 2 }; });
    run(s, 600); const u = s.units.list.find(p => p.mem.site === 'farm-1')!;
    u.b.rb.setTranslation({ x, y: 0.5 + u.hh + u.r + 0.05, z }, true); run(s, 420);
    assert.ok(u.y < 1.2, `still up on the field at ${u.x.toFixed(1)}, ${u.z.toFixed(1)}`); s.free();
  }
});

test('production is buffered, delivered once, and carried forward in saves', () => {
  const s=yard(); run(s,1920); const waiting=s.realm!.s.sites['lumber-1'].waiting!;
  assert.ok(waiting>0); assert.equal(s.drain().events.filter(e=>e.type==='delivered').length,1);
  const t=reload(s); assert.equal(t.realm!.s.sites['lumber-1'].waiting,waiting); t.free();
});

test('replaying the same shove produces the same bounded lean in either scrub direction', () => {
  const s=yard(({village,blueprint})=>{blueprint.units=[]; village.raid.push({type:'shield',hp:4,x:0,z:8});});
  const u=s.units.list[0]; run(s,85); u.b.rb.applyImpulse({x:260,y:100,z:140},true); run(s,60);
  const r=newRecording(1,s.bp,s.s); r.frames=s.drain().frames;
  const a=new Float32Array(3), sample=(i:number)=>{momentum(r,u.b.slot,i,a);return a[1];};
  const values=r.frames.map((_,i)=>sample(i));
  assert.ok(values.some(n=>Math.abs(n)>0.05)); assert.ok(values.every(n=>Math.abs(n)<=0.201));
  for(let i=values.length-1;i>=0;i--) assert.equal(sample(i),values[i]); s.free();
});

test('villager repairs restore a lost engine arm only after the work is done', () => {
  const s = yard(({ blueprint }) => blueprint.pieces.push({
    kind: 'mangonel', id: 'mangonel-1', x: -2, y: 0.45, z: -2, yaw: 0, wear: 0.5,
  }));
  try {
    const e = s.engines.find('mangonel-1')!;
    e.b.lost = 1;
    s.command({ type: 'mend', id: e.id });
    run(s, 60);
    assert.ok(s.engines.lame(e));
    run(s, 540);
    assert.equal(e.b.wear, 0);
    assert.equal(e.hp, e.maxHp);
    assert.ok(!s.engines.lame(e));
  } finally { s.free(); }
});

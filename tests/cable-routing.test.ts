import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { plan } from '../src/sim/layout.ts';
import { parseBlueprint, wheels, linePath, cableError, type V3 } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { ropeKey } from '../src/sim/tune.ts';
import { addPulley, removePulley, rehang, knots, connect, lengthOf } from '../src/game/ropeEditor.ts';
import { extractTrap, previewTrap } from '../src/game/trapPlans.ts';
import { add, dist, rot } from '../src/sim/math.ts';
import { cableRoute, drawCable } from '../src/game/view/cableArt.ts';

const yard = {...SCENARIOS.sandbox, groups:[], impacts:[], engines:[]};
const at=(id:string,x=0,y=0,z=0)=>({id,point:[x,y,z] as V3});
function hoist() {
  const bp=plan(yard,[['post',-1,0],['post',1,0],['post',2,0],['stone',0,.2],['beam',3,.2,90]],null);
  for(const p of bp.pieces) {
    p.y=2.4;
    if(p.kind==='post') p.tree=true;
  }
  const f=connect(bp,at('post-1',0,2,.2),at('beam-1'));
  const line=[at('stone-1',0,.25),at('post-2',0,2,.2),at('post-3',0,2,.2)].reduce(addPulley,f);
  bp.fastenings.push(line);
  return {bp,line};
}
test('indexed pulley edits preserve other points, price length, snapshots and a legacy first guide',()=>{
  const {bp,line}=hoist();
  assert.equal(linePath(line,bp.pieces),lengthOf(bp.pieces,line));
  const shifted=rehang(bp,line,knots(line)[2].end,at('post-2',0,1,.2));
  assert.notEqual(ropeKey(line),ropeKey(shifted));
  const cut=removePulley(shifted,0);
  assert.deepEqual(cut.cable!.via,at('post-2',0,1,.2));
  assert.deepEqual(wheels(line.cable)[1],at('post-2',0,2,.2));
  const one=removePulley(cut,1);
  assert.ok(!one.cable!.more);
  assert.ok(!removePulley(one,0).cable!.via);
  assert.ok(cableError(addPulley(line,at('stone-1',0,.25)),bp.pieces));
  assert.ok(cableError(addPulley(line,at('missing')),bp.pieces));
  assert.throws(()=>parseBlueprint({...bp,fastenings:[{...line,cable:{...line.cable,more:[null]}}]},SCENARIOS));
});
test('long paths survive serialization and draw a wheel at every distinct point, including repeated mounts',()=>{
  const {bp,line}=hoist();
  let f=line;
  for(let i=0;i<40;i++)f=addPulley(f,at('post-'+(1+i%3),0,-2+Math.floor(i/3)*.24,.2));
  const copy=parseBlueprint(JSON.parse(JSON.stringify({...bp,fastenings:[f]})),SCENARIOS);
  const saved=copy.fastenings[0];
  assert.deepEqual(saved,f);
  const route=cableRoute(saved,copy.pieces[0],new Map(copy.pieces.map(p=>[p.id,p])))!;
  let hubs=0;
  drawCable(route,(a,b,w)=>{
    if(w===.357)hubs++;
    assert.ok(Number.isFinite(a.distanceTo(b)));
  },'#fff');
  assert.equal(hubs,43);
});
test('a plan found by a middle wheel remaps the whole line when copied',()=>{
  const {bp,line}=hoist();
  const trap=extractTrap(bp,'post-2','Lift')!;
  assert.equal(trap.pieces.length,5);
  const ret=previewTrap(trap,{x:0,z:4,yaw:0},bp,yard);
  assert.equal(ret.error,null);
  const next=ret.next.fastenings.find(f=>f.id!==line.id && f.cable)!;
  assert.equal(wheels(next.cable).length,3);
  assert.ok(knots(next).every(k=>!bp.pieces.some(p=>p.id===k.id)));
});
test('a moving pulley exchanges travel through two fixed ones, retains one length and releases once on losing the last guide',()=>{
  function run() {
    const {bp,line}=hoist();
    const s=new Simulation(RAPIER,bp,yard);
    try{
      const c=s.links.find(l=>l.cable)!.cable!;
      const frames=[];
      for(let tick=0;tick<31;tick++){
        s.step();
        const pts=c.path.map(p=>add(s.pos(p.body),rot(s.rotation(p.body),p.local)));
        const actual=pts.slice(1).reduce((sum,p,i)=>sum+dist(p,pts[i]),0);
        assert.ok(Math.abs(actual-c.length)<.04);
        frames.push([s.pos(s.body('stone-1')!)[1],s.pos(s.body('beam-1')!)[1],c.tension]);
      }
      const [stone,beam,tension]=frames.at(-1)!;
      assert.ok(stone<2.25 && beam>2.6 && tension>0);
      s.discard(s.body('post-3')!);
      s.step();
      assert.equal(s.links.filter(l=>l.cable).length,0);
      assert.equal(s.drain().events.filter(e=>e.type==='release'&&e.tie===line.id).length,1);
      return frames;
    }finally{s.free()}
  }
  assert.deepEqual(run(),run());
});

test('two pulleys on one moving block share the same length and their support forces combine', () => {
  const { bp } = hoist();
  const line = connect(bp, at('post-1', 0, 2, .2), at('beam-1'));
  bp.fastenings = [
    [at('stone-1', -.35, .22), at('post-2', 0, 2, .2), at('stone-1', .35, .22),
      at('post-3', 0, 2, .2)].reduce(addPulley, line),
  ];
  assert.equal(cableError(bp.fastenings[0], bp.pieces), null);
  const sim = new Simulation(RAPIER, bp, yard);
  try {
    const c = sim.links.find(l => l.cable)!.cable!;
    assert.deepEqual(c.guides.map(g => g.travelling), [true, false, true, false]);
    assert.equal(c.guides[0].body, c.guides[2].body);
    for (let i = 0; i < 42; i++) {
      sim.step();
      const points = c.path.map(p => add(sim.pos(p.body), rot(sim.rotation(p.body), p.local)));
      const length = points.slice(1).reduce((n, p, j) => n + dist(p, points[j]), 0);
      assert.ok(length <= c.length + .04);
    }
    assert.ok(c.tension > 0);
    assert.ok(!sim.drain().events.some(e => e.type === 'shift' && e.id === 'stone-1'));
  } finally {
    sim.free();
  }
});

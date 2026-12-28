import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RAPIER } from './lab.ts';
import { bench, blank, designPlan, openDesign, setPart } from '../src/game/designer.ts';
import { previewTrap, validTrapPlan } from '../src/game/trapPlans.ts';
import { newRecording, pose, POSE, readable } from '../src/game/recording.ts';
import { cableFor } from '../src/sim/cablePhysics.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SPEC, HIGHEST, cost, pieceCost, priceShare, parseBlueprint, placementError, type Piece, type Blueprint } from '../src/sim/model.ts';
import { drawingSpace, fitView, viewpoint } from '../src/game/ui/designerSpace.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { plan } from '../src/sim/layout.ts';
import { priceOf } from '../src/sim/village.ts';

const post: Piece = {id:'post-1', kind:'post', x:0, y:1.2, z:0, yaw:0};
const log: Piece = {id:'beam-1', kind:'beam', x:0, y:1, z:0, yaw:0};
function roundTrip(bp: Blueprint) {
  const saved = JSON.parse(JSON.stringify(designPlan(bp,'Raised drawbar')));
  const copy = openDesign(saved);
  if (typeof copy==='string') assert.fail(copy);
  const result=previewTrap(designPlan(copy,saved.name),{x:0,z:0,yaw:90},blank(),bench);
  assert.equal(result.error,null);
  return result.next;
}
test('custom cut pricing, short/standard/tall and solid volume vs round log',()=>{
  for (const [height,price] of [[1.2,2],[2.4,4],[4.8,7],[12,16]]) {
    const p:Piece={...post,cut:[.4,height,.4]};
    assert.equal(pieceCost(p),price);
    assert.equal(priceOf({pieces:[p]}).wood,pieceCost(p));
  }
  assert.equal(pieceCost({...post,cut:[.8,2.4,.8]}),13);
  assert.equal(pieceCost({...post,cut:[.1,.15,.1]}),1);
  assert.equal(pieceCost(log),3);
  assert.equal(pieceCost({...log,cut:[2.5,.3,.3],sawn:true}),4);
});
test('round logs remain cylinders and rectangular beams keep box colliders and correct eye positions at 90 degrees', t=>{
  for(const sawn of [false,true]){
    const p:Piece=sawn ? {...log,cut:[3,.5,.4],sawn:true} : log;
    const cable = {id:'tie-1',kind:'rope' as const,a:log.id,b:post.id,cable:{a:[.6,0,0] as [number,number,number],b:[0,1,0] as [number,number,number],material:'chain' as const}};
    const bp=roundTrip({...blank(),pieces:[p,{...post,x:2.6}],fastenings:[cable]});
    const sim=new Simulation(RAPIER,bp,bench);
    t.after(()=>sim.free());
    const beam=sim.body('beam-1')!;
    assert.equal(beam.kind,sawn?'board':'log');
    assert.ok(Math.abs(beam.rb.mass()-(sawn?3*.5*.4:Math.PI*.15**2*2.5)*600)<.1);
    const line=cableFor(sim,bp.fastenings[0])!;
    assert.ok(line);
    assert.equal(bp.fastenings[0].cable?.material,'chain');
    assert.ok(Math.abs(line.a.local[sawn?0:1])>.59);
    assert.equal(cost(bp),pieceCost(p)+4+Math.ceil(line.length*1.5));
  }
});
test('editor, collision checks, import and replay agree beyond normal post and frame heights',t=>{
  const p:Piece={...post,cut:[.5,160,.5],y:80};
  const added=setPart(blank(),p);
  if (typeof added==='string') assert.fail(added);
  const bp=roundTrip(added);
  const sim=new Simulation(RAPIER,bp,bench);
  t.after(()=>sim.free());
  const rec=newRecording(1,bp,bench);
  const d=sim.drain();
  rec.frames=d.frames;
  rec.bodies=d.bodies;
  const xf=new Float32Array(POSE);
  assert.ok(readable(rec));
  assert.ok(pose(rec,sim.body('post-1')!.slot,0,0,xf));
  assert.equal(xf[1],80);
  assert.equal(sim.body('post-1')!.dims[1],160);
  assert.match(placementError({...post,x:5},[{...log,cut:[12,.3,.3]}],bench)??'',/Overlaps/);
  assert.equal(placementError({...post,y:HIGHEST+1},[],bench),'Too high');
});
test('fit, pick the high eye, rotate into Sandbox and play back both standard and extended positions', t => {
  const yard = SCENARIOS.sandbox;
  for (const height of [12, 160]) {
    const p: Piece = { ...post, cut: [.4, height, .4], y: height / 2 };
    const frame = setPart(blank(), p);
    if (typeof frame === 'string') assert.fail(frame);
    const state = fitView(viewpoint('Angle'), frame.pieces, 1000, 600);
    for (const yaw of [0.48, 1.28]) {
      const space = drawingSpace(1000, 600, { ...state, yaw }, height);
      const pt = space.screen([0, height * .96, 0]);
      assert.ok(pt.y > 0 && pt.y < 300);
      assert.equal(space.hit(pt, frame.pieces)?.id, p.id);
      assert.deepEqual(space.knot(pt, frame.pieces, true), { id: p.id, point: [0, Math.round(height * 46) / 100, 0] });
    }
    const preview = previewTrap(designPlan(frame, 'Lookout'), { x: 2, z: 1, yaw: 90 }, plan(yard, [], null), yard);
    assert.equal(preview.error, null);
    assert.equal(cost(preview.next), cost(frame));
    const sim = new Simulation(RAPIER, preview.next, yard);
    t.after(() => sim.free());
    const body = sim.body('post-1')!;
    assert.equal(body.dims[1], height);
    assert.ok(Math.abs(body.rb.collider(0).halfHeight() - height / 2) < .001);
    const recording = newRecording(1, preview.next, yard);
    const batch = sim.drain();
    Object.assign(recording, { frames: batch.frames, bodies: batch.bodies });
    const output = new Float32Array(POSE);
    assert.ok(pose(recording, body.slot, 0, 0, output));
    assert.deepEqual(Array.from(output.slice(0, 3)), [2, height / 2, 1]);
  }
});
test('bad files cannot change shape or gain invalid dimensions',()=>{
  for(const invalid of [{cut:[1,2,3]}, {cut:[0,2,0]}, {cut:[1,Infinity,1]}, {sawn:true}, {cut:[1,2,1],postHeight:2.4}]) {
    const p={...post,...invalid} as Piece;
    assert.equal(validTrapPlan({name:'bad',workshop:true,pieces:[p],fastenings:[]}),false);
    assert.throws(()=>parseBlueprint({...blank(),pieces:[p]},{[bench.id]:bench}));
  }
});

test('a bigger part always costs more, but climbs a quarter slower than its weight', () => {
  const log = (length: number, thick: number) => priceShare({ kind: 'plank', cut: [length, thick, SPEC.plank.size[2]] }), [L, T] = SPEC.plank.size;
  assert.equal(log(L, T), 1);
  assert.ok(Math.abs(log(L / 2, T) - .5) < 1e-9, 'smaller parts keep their price');
  assert.ok(Math.abs(log(2 * L, T) - 1.75) < 1e-9);
  assert.ok(Math.abs(log(2 * L, 2 * T) - 3.25) < 1e-9);
});

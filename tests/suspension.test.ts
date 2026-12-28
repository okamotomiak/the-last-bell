import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { longScenario, newVillage, readLong } from '../src/sim/village.ts';
import { newSurvival, buy, parseSurvival, survivalScenario } from '../src/sim/survival.ts';
import { WALL, ghosts, place, removePiece, dragged, suspensionPreview } from '../src/game/editing.ts';
import { SIEGE0, siegeScenario, readDesign } from '../src/game/siege.ts';
import { Simulation } from '../src/sim/sim.ts';
import { tickOf } from '../src/sim/tune.ts';
import { plan } from '../src/sim/layout.ts';
import { add, dist, rot } from '../src/sim/math.ts';
import { cost, runError, type Piece } from '../src/sim/model.ts';
import { hungPiece, linesFor, type Load } from '../src/sim/suspension.ts';

const siege = {...SIEGE0, people:{...SIEGE0.people,footman:12},bell:true,engines:[],duration:23};
const yard = siegeScenario(siege);
const empty = plan(yard, []);
const spot = {x:0,z:1.5,yaw:0,roll:0};
function kit(swing:Load='beam',yaw=0,x=0) {
  return ghosts({tool:'logroll',wall:{...WALL,swing},yaw,lift:0,roll:null,fastenWith:'rope'},
    {...spot,x,yaw},spot,empty,yard);
}
const read = (pieces:Piece[],fastenings=place(kit(),yard)(empty).fastenings) =>
  readDesign({...empty,pieces,fastenings,siege,mode:'sandbox'},siege).bp;

test('rotated tree kits place atomically, price the load, and survive Sandbox export', () => {
  for (const kind of ['beam','plank','stone'] as const) {
    const g=kit(kind,45);
    assert.equal(g.length,3);
    for (const part of g) assert.equal(part.error,null);
    const bp=place(g,yard,'iron')(empty);
    assert.equal(bp.fastenings.length,1);
    assert.equal(bp.fastenings[0].rig?.mode,'wire');
    assert.equal(bp.fastenings[0].kind,'rope');
    assert.ok(cost(bp)>16);
    assert.equal(runError(bp,yard),null);
    const saved=read(bp.pieces,bp.fastenings);
    assert.deepEqual(saved.pieces,bp.pieces);
    assert.deepEqual(saved.fastenings,bp.fastenings);
    const [a,b,p]=bp.pieces;
    const aim={x:0,y:0,z:0,n:[0,1,0] as [number,number,number],id:null};
    assert.equal(dragged(a.id,aim,bp,yard),null);
    assert.throws(()=>read([a,p],bp.fastenings),/anchors/);
    assert.throws(()=>read([a,b,{...p,sling:{left:a.id,right:a.id}}],bp.fastenings),/anchors/);
    const removed=removePiece(a.id,yard)(bp);
    assert.deepEqual(removed.pieces,[b]);
    assert.equal(removed.fastenings.length,0);
  }
  // The former edge is now buildable. A kit straddling the actual edge
  // must still fail as a whole, without leaving a tree or a fastening.
  assert.equal(place(kit('beam',0,7),yard)(empty).pieces.length,3);
  const outside = place(kit('beam',0,yard.build.x1-1),yard)(empty);
  assert.equal(outside.pieces.length,0);
  assert.equal(outside.fastenings.length,0);
});

test('a pair of existing posts can carry one load, only while both supports exist',()=>{
  const base = plan(yard,[['post',-2,1],['post',2,1]]);
  const [a,b] = base.pieces;
  const load = hungPiece('beam-1','beam',a,b,38);
  const bp = place(suspensionPreview([load],base,yard),yard)(base);
  assert.equal(bp.pieces.length,3);
  assert.equal(runError(bp,yard),null);
  const other = hungPiece('stone-1','stone',b,a);
  assert.match(suspensionPreview([other],bp,yard)[0].error!,/one swing/);
});

test('a real tripwire drops a log into the charge, rebounds and replays identically',()=>{
  function run() {
    const bp=place(kit(),yard)(empty);
    const load=bp.pieces[2], lines=linesFor(load,bp.pieces);
    const sim=new Simulation(RAPIER,bp,yard);
    try {
      const log=sim.body(load.id)!;
      const events:string[]=[];
      const path:number[]=[];
      let stretch=0;
      while(!sim.ended && sim.tick<tickOf(18)) {
        sim.step();
        for (const e of sim.drain().events) {
          if (e.type==='release' && e.id===log.id) events.push('release'+e.tick);
          if ((e.type==='fall'||e.type==='down') && e.other===log.id) events.push(e.id+'@'+e.tick);
        }
        const at=sim.pos(log);
        path.push(at[2]);
        if(sim.tick===210) assert.ok(dist(at,log.home)<.02);
        for (const l of lines)
          stretch=Math.max(stretch,dist(l.pivot,add(at,rot(sim.rotation(log),l.hand)))-l.length);
      }
      assert.ok(stretch<.12);
      assert.equal(events.filter(e=>e.startsWith('release')).length,1);
      assert.ok(events.some(e=>e.startsWith('footman-')));
      assert.ok(Math.max(...path)>2 && path.at(-1)! < 1.5);
      assert.ok(!sim.survey().pieces.some(p=>p.sling));
      return {path,events};
    } finally {sim.free();}
  }
  assert.deepEqual(run(),run());
});

test('breaking a support drops the latch, one rope still holds, then the load falls',()=>{
  const bp=place(kit(),yard)(empty);
  const [a,b,p]=bp.pieces;
  const sim=new Simulation(RAPIER,bp,{...yard,groups:[],objective:false,repel:false});
  try {
    const log=sim.body(p.id)!;
    for(let i=0;i<25;i++)sim.step();
    assert.equal(sim.survey().pieces.length,3);
    sim.damage(sim.body(a.id)!,2,'test','Split');
    assert.ok(!sim.links.some(l=>l.b===log));
    const line=linesFor(p,bp.pieces)[1];
    for(let i=0;i<95;i++) {
      sim.step();
      assert.ok(dist(line.pivot,add(sim.pos(log),rot(sim.rotation(log),line.hand)))<line.length+.1);
    }
    assert.ok(dist(sim.pos(log),log.home)>1);
    sim.discard(sim.body(b.id)!);
    for(let i=0;i<180;i++)sim.step();
    const remains=sim.bodies.filter(b=>!b.gone && b.id.startsWith(log.id));
    assert.ok(remains.length>0);
    assert.ok(Math.min(...remains.map(b=>sim.pos(b)[1]))<.8);
    assert.equal(sim.survey().pieces.filter(q=>q.sling).length,0);
  }finally{sim.free();}
});

test('a broken load does not leave a fragment fixed to the old release point',()=>{
  const bp=place(kit(),yard)(empty);
  const sim=new Simulation(RAPIER,bp,yard);
  try {
    const log=sim.body(bp.pieces[2].id)!;
    sim.damage(log,2,'test','Split');
    assert.ok(log.gone);
    assert.ok(!sim.links.some(l=>l.b.parent===log.id));
  }finally{sim.free();}
});

test('Survival charges for a kit once and reloads both ropes and the release',()=>{
  const state=newSurvival('normal',5), s=survivalScenario(state);
  const next=place(kit(),s)(state.blueprint);
  const paid=buy(state,next);
  if(typeof paid==='string')assert.fail(paid);
  assert.equal(paid.credits,state.credits-cost(next));
  const saved=parseSurvival(JSON.parse(JSON.stringify(paid)));
  assert.deepEqual(saved.blueprint.fastenings,next.fastenings);
  assert.deepEqual(saved.blueprint.pieces.map(p=>p.sling),next.pieces.map(p=>p.sling));
});

test('The Long Siege respects research and restores a live kit after saving',t=>{
  const {village,blueprint}=newVillage('normal',42);
  village.stock.wood=200;
  const sim=new Simulation(RAPIER,blueprint,longScenario(village));
  t.after(()=>sim.free());
  const {pieces,fastenings}=place(kit(),yard)(empty);
  const build={type:'build' as const,pieces,fastenings,units:[]};
  sim.command(build);
  assert.ok(!sim.body(pieces[2].id));
  sim.realm!.s.known.push('logs');
  sim.command(build);
  assert.ok(sim.body(pieces[2].id));
  for(let i=0;i<90;i++)sim.step();
  const save=readLong({village:sim.realm!.save(),blueprint:{...sim.bp,...sim.survey()}});
  assert.equal(save.blueprint.pieces.filter(p=>p.tree).length,2);
  assert.equal(save.blueprint.pieces.filter(p=>p.sling).length,1);
  assert.equal(save.blueprint.fastenings.find(f=>f.a===pieces[2].id)?.rig?.mode,'wire');
});

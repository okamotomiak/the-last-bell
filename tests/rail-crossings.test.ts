import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
import { ANIM } from '../src/sim/tune.ts';
import { pen } from '../src/game/view/batch.ts';
import { blank, locate, stock, setPart } from '../src/game/designer.ts';
import { siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { railPose, trackFor } from '../src/sim/railCrossing.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';

function setup(height: number) {
  const bp = blank(), p = stock(bp, 'cart');
  p.yaw = 90;
  Object.assign(p.gear!, {endHeight:height, travel:9, stop:9});
  const result = setPart(bp,locate(bp,p,[-4.5,0,0],true,true));
  if (typeof result === 'string') assert.fail(result);
  return result;
}

for (const [height,action] of [[.28,'step'],[1.55,'duck'],[.94,'detour'],[2.45,'walk']] as const) {
  test(`Five raiders ${action} at ${height} m rails with the supports intact`, () => {
    const sc = siegeScenario({...SIEGE0,engines:[],bell:true,people:{...SIEGE0.people,footman:5}});
    const sim = new Simulation(RAPIER,setup(height),sc);
    try {
      const crossed = new Set<string>();
      for(let i=0;i<650 && crossed.size<5;i++) {
        sim.step();
        for(const u of sim.units.list) {
          if (u.side!=='raid' || u.z>0 || crossed.has(u.id)) continue;
          crossed.add(u.id);
          assert.equal(Math.abs(u.x)>4.5,action==='detour');
          const pose = railPose(sim.cartTracks,u.x,0,u.z,0,-1,1.74);
          if (action==='step' || action==='duck') {
            assert.equal(pose?.duck,action==='duck');
            assert.equal(pose?.weight,1);
          } else assert.equal(pose,undefined);
        }
      }
      assert.equal(crossed.size,5);
      assert.equal(sim.cartTracks.length,1);
    } finally { sim.free(); }
  });
}

test('Crossing follows the grade, yaw and local floor, including on reverse playback', () => {
  const p = setup(1.6).pieces.find(p=>p.gear)!;
  Object.assign(p.gear!,{drop:1.35,endHeight:.25,sections:[{run:3,rise:0}]});
  const tracks = [trackFor(p,p.cut!)];
  const at = (x:number,y=0,z=0) => railPose(tracks,x,y,z,0,-1,1.74);
  const start = at(-4,0,.23);
  assert.equal(start?.duck,true);
  assert.equal(at(3)?.duck,false);
  assert.equal(at(-4,1.2)?.duck,false);
  assert.equal(at(9),undefined);
  assert.deepEqual(at(-4,0,.23),start);
});

test('The footman rig lifts alternate boots and lowers the head under the track', () => {
  const art = new PeopleArt(), actor = art['actors'].footman;
  actor['binds'] = Array.from({length:14},()=>new Matrix4());
  const check = (height:number, z:number) => {
    const p = setup(height).pieces.find(p=>p.gear)!;
    const t=trackFor(p,p.cut!);
    const crossing = railPose([t],0,0,z,0,-1,1.74);
    for (const b of art.all) b.begin();
    pen.reset();
    const w = newWalk();
    w.d = 5-z;
    art.draw('footman',new Matrix4(),ANIM.move,0,1.2,w,1,.016,.23,1,0,0,1,
      [],0,undefined,undefined,undefined,undefined,undefined,undefined,undefined,false,undefined,undefined,undefined,false,crossing);
    actor.end();
    const data = actor['poses'].value.image.data as Float32Array;
    const joint = (i:number, down=0) => new Vector3(0,-down,0).applyMatrix4(new Matrix4().fromArray(data,i*16));
    return {head:joint(1).y, right:joint(5,.4).y, left:joint(9,.4).y};
  };
  try {
    const lead = check(.28,.274), trail = check(.28,-.274);
    assert.ok(lead.right > .4 && lead.left < .16);
    assert.ok(trail.left > .4 && trail.right < .16);
    const clear = check(2.45,0).head;
    for(const z of [-.55,0,.55]) assert.ok(check(1.55,z).head < clear-.28);
    assert.equal(check(1.55,2.1).head,check(2.45,2.1).head);
  } finally { for (const b of art.all) b.dispose(); }
});

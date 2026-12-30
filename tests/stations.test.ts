import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
import { BuildingArt } from '../src/game/view/buildings.ts';
import { WorkPose, Stations } from '../src/game/view/work.ts';
import { newRecording, frameAt, indexOf } from '../src/game/recording.ts';
import { pen } from '../src/game/view/batch.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { SPEC } from '../src/sim/model.ts';
import { newVillage, longScenario, SITE } from '../src/sim/village.ts';
import { RAPIER, Simulation } from './people.lab.ts';

const trades = ['lumber', 'quarry', 'farm', 'study', 'healer'] as const;
test('both villager rigs hold the five station tools through the stroke without a spare axe', () => {
  const people = new PeopleArt(), buildings = new BuildingArt(), job = new WorkPose();
  const batches = [...people.all, ...buildings.all];
  const root = new Matrix4().makeRotationY(1.37).setPosition(5, 0, -6);
  try {
    for (const name of ['villager', 'goodwife'] as const) {
      const worker = people['actors'][name], female = name === 'goodwife';
      worker['binds'] = Array.from({ length: 14 }, () => new Matrix4());
      const base = root.clone().scale(new Vector3().setScalar(female ? .95 : 1));
      for (const kind of trades) {
        const walk = newWalk();
        for (let i = 0; i < 120; i++) {
          for (const b of batches) b.begin();
          pen.reset();
          job.sample(kind, i / 120);
          buildings.work(job, base);
          people.draw('villager', root, ANIM.work, i / 120, 0, walk, i / 120, 1/120,
            female ? 1.2/997 : 0, 1, 0, 0, 1, [], 0, undefined, undefined, undefined, undefined, undefined, job);
          assert.equal(people['b'].mattock.n, 0);
          const tools = buildings['l'];
          const key = ({lumber:'saw', farm:'hoe', healer:'pestle', quarry:'chasingHammer', study:'crank'} as const)[kind];
          assert.equal(tools[key].n, 1);
          const m = new Matrix4();
          tools[key].mesh.getMatrixAt(0, m);
          const world = base.clone().multiply(job.tool);
          assert.ok(m.elements.every((x,j) => Math.abs(x-world.elements[j]) < .00001));
          for (const j of [3, 7]) {
            const arm = m.fromArray(worker['poses'].value.image.data as Float32Array, j*16);
            const palm = new Vector3(0,-.255,0).applyMatrix4(arm);
            const grip = (j === 3 ? job.right : job.left).clone().applyMatrix4(base);
            assert.ok(palm.distanceTo(grip) < .005, name + ' lost ' + kind + ' on frame ' + i);
          }
        }
      }
    }
  } finally { for (const b of batches) b.dispose(); }
});

test('staff follow their actual building at rotated doors, in legacy replays and after seeking away', () => {
  assert.deepEqual(Object.entries(SITE).filter(([,v]) => v.hands).map(([k]) => k).sort(), [...trades].sort());
  for (const kind of trades) {
    const {blueprint: bp, village} = newVillage('normal', 5);
    const id = kind+'-1';
    Object.assign(bp.pieces[1], {kind, id, yaw: 90, y: SPEC[kind].size[1]/2});
    delete village.sites['lumber-1'];
    village.sites[id] = {done: 1, want: SITE[kind].hands};
    // The workshop and healer release their staff as soon as their work ends.
    if (kind === 'study') village.study = { id: 'masonry', left: 20 };
    const sc = longScenario(village), sim = new Simulation(RAPIER, bp, sc, {});
    try {
      if (kind === 'healer') sim.units.find('guard-1')!.hp -= 1;
      // A skilled hand may walk further. Seek to a recorded stroke after the
      // whole crew reaches this door, before anybody leaves to deliver goods.
      let worked = 0;
      while (sim.tick < 10 * HZ && worked < HZ / 2) {
        sim.step();
        const onSite = sim.realm!.villagers.filter(u => u.mem.at === id && u.state === 'work');
        worked = onSite.length === SITE[kind].hands ? worked + 1 : 0;
      }
      assert.equal(worked, HZ / 2, kind);
      const stroke = sim.tick - HZ / 4;
      const r = newRecording(1, bp, sc), out = sim.drain();
      r.frames = out.frames;
      r.notes = out.notes;
      for (const b of out.bodies) r.bodies[b.slot] = b;
      const idx = indexOf(r), stations = new Stations();
      const at = (t: number) => stations.prepare(r, idx, t, frameAt(r,t));
      at(stroke);
      assert.equal(stations.workers.size, SITE[kind].hands, kind);
      for (const [slot, job] of stations.workers) {
        assert.equal(job.kind, kind);
        assert.equal(idx.note(r.bodies[slot].id, stroke)?.site, id);
      }
      const original = [...stations.workers.values()].map(j=>j.tool.clone());
      for (const note of r.notes) delete note.site;
      at(0);
      assert.equal(stations.workers.size, 0);
      at(stroke);
      assert.deepEqual([...stations.workers.values()].map(j=>j.tool), original);
    } finally { sim.free(); }
  }
});

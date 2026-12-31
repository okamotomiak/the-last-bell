import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import { ANIM } from '../src/sim/tune.ts';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
import { fittings } from '../src/game/view/equipmentArt.ts';

test('the guard carries the boss on the heater throughout the strike', () => {
  const art = new PeopleArt(), walk = newWalk(), batch = art['b'];
  const pose = (t:number) => art.draw('guard', new Matrix4(), ANIM.strike, t, 0, walk, 1, 1/60, .5, 1, 0, 0, 1);
  pose(0);
  assert.equal(batch.boss.n, 0);
  art.equipped = true;
  for (const t of [.1,.35,.5,.9]) {
    pose(t);
    const shield = new Matrix4(), fitting = new Matrix4();
    batch.heater.mesh.getMatrixAt(batch.heater.n-1,shield);
    batch.boss.mesh.getMatrixAt(batch.boss.n-1,fitting);
    assert.ok(shield.equals(fitting));
  }
  assert.equal(batch.boss.n, 4);
});

test('hammer faces and windlass gears share the original tool mounts', () => {
  const art = new PeopleArt(), b = art['b'];
  art.equipped = true;
  for (const role of ['mason','crossbow'] as const)
    art.draw(role,new Matrix4(),ANIM.move,0,0,newWalk(),1,1,.5,1,0,0,1);
  assert.equal(b.hammerFaces.n,1);
  assert.equal(b.mallet.n,0);
  assert.equal(b.windlass.n,1);
  assert.equal(b.gears.n,1);
});

test('every fitting builds finite geometry', () => {
  for (const [name,build] of Object.entries(fittings)) {
    const geometry = build();
    for (const attribute of Object.values(geometry.attributes))
      assert.ok(attribute.array.every(Number.isFinite),name);
    geometry.dispose();
  }
});

test('only a mounted, equipped griffin knight shows the saddle', () => {
  const art = new PeopleArt(), b = art['b'];
  const draw = () => art.draw('griffinKnight',new Matrix4(),ANIM.move,.2,1,newWalk(),1,1,.5,1,0,0,1);
  art.equipped = true;
  draw();
  assert.equal(b.saddle.n,0);
  art.astride = {turn:0,gait:.2,run:.5,rise:.1,air:.9,beat:.3};
  draw();
  assert.equal(b.saddle.n,1);
  art.equipped = false;
  draw();
  assert.equal(b.saddle.n,1);
});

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

test('horn tips keep to the bow and its bend all through a shot', () => {
  const art = new PeopleArt(), b = art['b'], walk = newWalk(), of = (k: 'bow' | 'horn') => {
    const m = new Matrix4(); b[k].mesh.getMatrixAt(b[k].n-1,m);
    return [...m.elements, b[k].mesh.geometry.getAttribute('iB').getZ(b[k].n-1)];
  };
  art.equipped = true;
  for (const t of [0,.2,.45,.6,.9]) {
    art.draw('longbow',new Matrix4(),ANIM.shoot,t,0,walk,1,1/60,.5,1,0,0,1);
    assert.deepEqual(of('horn'),of('bow'));
  }
  assert.equal(b.horn.n,5);
});

test('the racing saddle stays on the seat of the griffin while the rider leans', () => {
  const art = new PeopleArt(), b = art['b'], seat = new Matrix4().makeRotationY(.7).setPosition(3,1,-2), at = new Matrix4();
  art.equipped = true;
  art.astride = {turn:.4,gait:.2,run:1,rise:.3,air:.9,beat:.3};
  for (const t of [.1,.5,.8]) {
    art.draw('griffinKnight',seat,ANIM.strike,t,1,newWalk(),1,1,.5,1,0,0,1);
    b.saddle.mesh.getMatrixAt(b.saddle.n-1,at);
    assert.ok(at.elements.every((e,i) => Math.abs(e-seat.elements[i]) < 1e-6));
  }
});

test('each axe of the vanguard has its own steel, one the mirror of the other', () => {
  const art = new PeopleArt(), b = art['b'];
  for (const name of ['axeL','axeR']) art.dwarfKit('vanguard',new Matrix4(),name);
  assert.deepEqual([b.axeL.n,b.axeR.n],[1,1]);
  const [l,r] = [fittings.axeL(),fittings.axeR()].map(g => (g.computeBoundingBox(),g.boundingBox!));
  assert.ok(Math.abs(l.min.x+r.max.x) < 1e-6 && Math.abs(l.max.x+r.min.x) < 1e-6);
});

test('the fittings stay light enough for two hundred people', () => {
  for (const [name,build] of Object.entries(fittings)) assert.ok(build().getAttribute('position').count/3 < 1700,name);
});

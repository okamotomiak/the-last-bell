import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loader} from '../src/game/view/gltf.ts';
import type {Mesh} from 'three';
import {ANIM} from '../src/sim/tune.ts';
import {INFERNAL, type InfernalKind} from '../src/sim/roster.ts';
import {HostRig, poseHost} from '../src/game/view/infernal.ts';

async function load(kind: InfernalKind) {
  const file = await readFile(new URL('../public/actors/' + kind + '.glb', import.meta.url));
  const gltf = await loader.parseAsync(Uint8Array.from(file).buffer,'');
  const actor = gltf.scene.children[0] as Mesh;
  const rig = new HostRig(JSON.parse(actor.userData.pivots));
  return {rig, attributes: actor.geometry.attributes};
}

test('each Host mesh uses a valid palette for its equipment and all animated poses', async () => {
  for (const kind of INFERNAL) {
    const {rig, attributes: {position, uv, _joint, _second, _mix}} = await load(kind);
    for (const a of [uv, _joint, _second, _mix]) assert.equal(a.count, position.count, kind);
    for (let i = 0; i < position.count; i++) {
      assert.ok(rig.order[_joint.getX(i)] && rig.order[_second.getX(i)], kind);
      assert.ok(_mix.getX(i) >= 0 && _mix.getX(i) <= .5, kind);
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1, kind);
    }
    const palette = new Float32Array(rig.order.length * 16);
    for (const code of Object.values(ANIM)) {
      poseHost(rig, kind, code, .71, 3.2, 1.1, 2, 2, 3, false);
      rig.write(palette, 0);
      assert.ok(palette.every(Number.isFinite), kind + ' pose ' + code);
    }
  }
});

test('a throw, a broken basket and a rewind restore the right passengers', async () => {
  const {rig} = await load('infernalGolem');
  const palette = new Float32Array(rig.order.length * 16);
  const crew = (n: number, broken: boolean) => {
    poseHost(rig, 'infernalGolem', ANIM.throw, .48, 1, 1, 0, n, 0, broken);
    rig.write(palette, 0);
    return [0,1,2].map(i => rig.joints['rider'+i].matrix.determinant() > .1);
  };
  assert.deepEqual(crew(3, false), [true,true,true]);
  assert.deepEqual(crew(2, false), [true,true,false]);
  assert.deepEqual(crew(2, true), [false,false,false]);
  assert.deepEqual(crew(1, false), [true,false,false]);
  assert.deepEqual(crew(3, false), [true,true,true]);
});

test('each soul adds one light and name, rewind removes both', async () => {
  const {rig} = await load('soulReaper');
  for (const souls of [0,1,4,6,2,0]) {
    poseHost(rig, 'soulReaper', ANIM.move, 0, 1, 0, 0, 0, souls, false);
    for (let i = 0; i < 6; i++) for (const part of ['light','strip'])
      assert.equal(rig.joints[part+i].scale === 1, i < souls);
  }
});

test('Imp keeps one foot planted through the stride and the pick bound to the weapon arm', async () => {
  const {rig, attributes:{uv,_joint}}=await load('imp');
  const palette=new Float32Array(rig.order.length*16);
  let pickVertices=0;
  for(let i=0;i<uv.count;i++)if(uv.getY(i)>.96){
    assert.equal(rig.order[_joint.getX(i)],rig.joints['elbow-1']);
    pickVertices++;
  }
  assert.ok(pickVertices>0);
  for(const speed of [0,.35,1])for(let i=0;i<32;i++){
    poseHost(rig,'imp',ANIM.move,0,i/15,i*Math.PI/16,speed,0,0,false);
    rig.write(palette,0);
    const heights=[-1,1].map(s=>{
      const foot=rig.joints['ankle'+s];
      return foot.origin.clone().applyMatrix4(foot.matrix).y-foot.origin.y;
    });
    assert.ok(Math.abs(Math.min(...heights))<.001);
  }
});

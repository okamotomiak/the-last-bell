import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { pen } from '../src/game/view/batch.ts';
import { actorName } from '../src/game/view/cast.ts';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
import { ANIM } from '../src/sim/tune.ts';

// Load the shipped models the way the game does, with a blank picture for the texture.
const web = globalThis.fetch;
Object.assign(globalThis, {
  self: globalThis, ProgressEvent: globalThis.ProgressEvent ?? class {}, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }),
  window: globalThis,
  fetch: (r: Request | string, o?: RequestInit) => {
    const url = typeof r === 'string' ? r : r.url, name = /actors\/(\w+)\.glb/.exec(url)?.[1];
    return name ? Promise.resolve(new Response(readFileSync(new URL(`../public/actors/${name}.glb`, import.meta.url)))) : web(r, o);
  },
  Request: class extends Request { constructor(u: string | URL | Request, o?: RequestInit) { super(typeof u === 'string' && u[0] === '/' ? 'http://game' + u : u, o); } },
});
const art = new PeopleArt(), actors = art['actors'], SEED = .3;
type Kind = Parameters<PeopleArt['draw']>[0];
const kinds = ['archer', 'crossbow', 'guard', 'knight', 'mason', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'crew', 'torch', 'orc', 'orcbow', 'zombie', 'troll'] as Kind[];
for (const name of new Set(kinds.map(k => actorName(k, SEED)!))) await actors[name]['load'](name);

const at = new Matrix4(), V = new Vector3(), M = new Matrix4();
const slot = (kind: Kind, i: number) => M.fromArray(actors[actorName(kind, SEED)!]['poses'].value.image.data as Float32Array, i * 16);
/** Where the soles are, as drawn. */
function soles(kind: Kind) {
  const actor = actors[actorName(kind, SEED)!], { position, _bones: b, _blend: w } = actor.mesh.geometry.attributes, out: Vector3[] = [];
  const poses = Array.from({ length: 28 }, (_, i) => slot(kind, i).clone());
  for (let i = 0; i < position.count; i++) if (position.getY(i) < .03) {
    const p = new Vector3();
    for (let k = 0; k < 4; k++) if (w.getComponent(i, k)) p.addScaledVector(V.fromBufferAttribute(position as never, i).applyMatrix4(poses[b.getComponent(i, k)]), w.getComponent(i, k));
    out.push(p);
  }
  return out;
}
/** Ground covered by whichever part of the soles moves least on the ground, over the whole course. */
function slid(kind: Kind, ticks: number, each: (t: number, walk: ReturnType<typeof newWalk>) => number) {
  const walk = newWalk();
  let last: Vector3[] | undefined, far = 0, low = 0;
  for (let t = 0; t < ticks; t++) {
    const speed = each(t, walk);
    for (const b of art.all) b.begin();
    pen.reset();
    art.draw(kind, at, ANIM.move, 0, speed, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t);
    const now = soles(kind);
    let best = Infinity;
    if (last && t > 60) now.forEach((p, i) => { const q = last![i]; low = Math.min(low, p.y); if (p.y < .02 && q.y < .02) best = Math.min(best, Math.hypot(p.x - q.x, p.z - q.z)); });
    if (best < Infinity) far += best;
    last = now;
  }
  return { far, low };
}

test('everybody walks on boots that stay where they are put', () => {
  for (const kind of kinds) {
    const { far, low } = slid(kind, 180, (t, w) => { w.d = t * 1.1 / 60; at.makeTranslation(0, 0, w.d); return 1.1; });
    // Two metres of walking. The formula steps slid more than one of them.
    assert.ok(far < .06, `${kind} slides ${far}`);
    assert.ok(low > -.02, `${kind} sinks ${low}`);
  }
});

test('somebody turning on the spot picks up the feet', () => {
  for (const kind of kinds) {
    const { far } = slid(kind, 180, t => { at.makeRotationY(Math.max(0, t - 60) * .02); return 0; });
    assert.ok(far < .05, `${kind} swivels ${far}`);
  }
});

test('a held weapon is carried along with the chest, and never jumps to another place in the hand', () => {
  for (const kind of ['footman', 'guard', 'axeman', 'orc'] as Kind[]) {
    const walk = newWalk(), hand = new Vector3(), last = new Vector3(), reach: number[] = [];
    let jump = 0;
    for (let t = 0; t < 200; t++) {
      walk.d = t * 1.1 / 60;
      for (const b of art.all) b.begin();
      pen.reset();
      art.draw(kind, at.makeTranslation(0, 0, walk.d), t < 150 ? ANIM.move : t < 170 ? ANIM.strike : ANIM.move, t < 150 ? 0 : (t - 150) / 60, 1.1, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t);
      hand.setFromMatrixPosition(slot(kind, 10).multiply(actors[actorName(kind, SEED)!]['binds'][10].clone().invert()));
      hand.z -= walk.d;
      if (t > 80 && t < 150) reach.push(hand.z);
      if (t >= 168 && t < 175) jump = Math.max(jump, hand.distanceTo(last));
      last.copy(hand);
    }
    assert.ok(Math.max(...reach) - Math.min(...reach) > .025, `${kind} holds it stiffly`);
    // A sword held overhead has a long way to come down. A shaft in both hands has not.
    if (kind === 'axeman' || kind === 'orc') assert.ok(jump < .16, `${kind} hand jumps ${jump} after a blow broken off`);
  }
});

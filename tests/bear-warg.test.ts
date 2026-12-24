// The castle's bear and a warg of the horde: that they fight, no two alike, how often each wins, what is torn off, and that the warg as drawn neither jumps nor sinks nor goes through the bear on the way.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import * as T from 'three'; import R from '@dimforge/rapier3d-compat';
import { bench, blank, stock } from '../src/game/designer.ts'; import { applyTest, DesignTest } from '../src/game/designerTest.ts'; import { indexOf, newRecording } from '../src/game/recording.ts';
import { beatAt, GONE, joins, PACK } from '../src/sim/bearDuel.ts'; import { SETTLE } from '../src/sim/tune.ts'; import { loadPack } from '../src/game/view/duel.ts'; import { loader } from '../src/game/view/gltf.ts'; import { Painter } from '../src/game/view/painter.ts'; import { fateAt } from '../src/game/view/gore.ts'; import { stage } from './beasts.ts';
await R.init(); await loadPack(); console.warn = () => { }; // the other models cannot be fetched here
type Way = { hp?: number; seed?: number; /** so many ticks into it something else kills one */ kill?: ['bear' | 'warg', number] };
function duel({ hp, seed = 1, kill }: Way = {}) {
  const bp = blank(), part = stock(bp, 'bear'); bp.seed = seed; part.y = .75; bp.pieces.push(part); const d = new DesignTest(R, bp), r = newRecording(1, bp, bench), go = (n: number) => { for (let i = 0; i < n; i++) d.sim.step(); applyTest(r, d.advance(0)); }; go(SETTLE);
  const us = d.sim.units, a = us.find(part.id)!, b = us.recruit('warg', 0, 6); if (hp) a.hp = hp; const cues = () => indexOf(r).duels, met = () => cues().find(e => e.bear === 'duel');
  for (let i = 0; i < 500 && !met(); i++) go(1); const from = met(); assert.ok(from?.beat?.warg, 'they never went for each other');
  if (kill) { go(from.tick + kill[1] - d.sim.tick); us.hurt(kill[0] === 'bear' ? a : b, 98, 'ground', 'Test'); }
  for (let i = 0; i < 40 && !cues().some(e => e.bear === 'part'); i++) go(100); const over = cues().find(e => e.bear === 'part'); assert.ok(over, 'it never ended'); go(160);
  const out = { r, a: { hp: a.hp, id: a.id, slot: a.b.slot }, b: { hp: b.hp, id: b.id, slot: b.b.slot, state: b.state, gone: b.b.gone }, from: from.tick, over: over.tick, beats: cues().filter(e => e.bear === 'duel' && e.tick <= over.tick).map(e => ({ beat: beatAt(e.beat!.at, PACK), tick: e.tick })) }; d.free(); return out;
}
/** The whole yard with the real warg in it, without a screen. */
async function yard(x: ReturnType<typeof duel>, gore = true) {
  const bytes = readFileSync(new URL('../public/actors/warg.glb', import.meta.url)), end = 20 + bytes.readUInt32LE(12), gltf = JSON.parse(bytes.toString('utf8', 20, end)); gltf.materials = [{}]; bytes.write(JSON.stringify(gltf).padEnd(end - 20), 20, end - 20); const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const p = new Painter(), body = scene.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, batch = p.people.model('warg', 0)!, was = loader.loadAsync; body.material.map = new T.Texture(); loader.loadAsync = async () => ({ scene }) as never; await batch['load']('warg'); loader.loadAsync = was; p.people.gore = gore;
  const w = p['wargs'], m = new T.Matrix4(); return (tick: number) => {
    p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: x.r, still: [], ghosts: [], blueprint: x.r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never);
    const on = [...w['batches']].find(([, b]) => b.n), names = w['data']?.joints ?? [], rest = w['data']?.rest ?? []; return { mask: on?.[0], names, at: on ? names.map((_, j) => new T.Vector3().copy(rest[j]).multiplyScalar(1 / w['data']!.size).applyMatrix4(on[1].joint(j, m))) : [], parts: w['parts'].slice(0, w['shown']).map(q => { q.skin.updateMatrix(); return new T.Box3().setFromBufferAttribute((q.skin.geometry.attributes.position.clone() as T.BufferAttribute).applyMatrix4(q.skin.matrix)); }) };
  };
}
/** The most any joint of the warg changes its pace in a tick, from before they meet until it is over; how deep it gets into the ground and the trunk of the bear; and how far a paw that stands slides. */
async function smooth(x: ReturnType<typeof duel>, what: string) {
  const draw = await yard(x), bear = await stage('bear', x.r), trunk = ['pelvis', 'spine2', 'chest'].map(k => bear.mesh.skeleton.bones.findIndex(b => b.name === k)), spine = trunk.map(() => new T.Vector3()), line = new T.Line3(), near = new T.Vector3(); let was: T.Vector3[] = [], pace: T.Vector3[] = [], worst = 0, when = 0, bone = '', low = 0, deep = 9, slid = 0, stood = 0;
  for (let t = x.from; t < x.over + 60; t++) {
    const { at, names } = draw(t); if (!at.length) { was = []; pace = []; continue; } bear.draw(t); trunk.forEach((j, i) => bear.joint(j, spine[i]));
    at.forEach((v, j) => { assert.ok(Number.isFinite(v.x + v.y + v.z)); low = Math.min(low, v.y); if (!was[j]) return; const step = v.clone().sub(was[j]), d = pace[j] ? step.distanceTo(pace[j]) : 0; if (d > worst) { worst = d; when = t; bone = names[j]; } pace[j] = step;
      if (/^(toes|pad)/.test(names[j])) { for (let i = 0; i < 2; i++) { line.set(spine[i], spine[i + 1]).closestPointToPoint(v, true, near); deep = Math.min(deep, near.distanceTo(v)); } if (t > x.from + 40 && t < x.over && Math.max(v.y, was[j].y) < .08 && Math.hypot(step.x, step.z) < .006) { stood++; slid += Math.hypot(step.x, step.z); } } }); was = at;
  }
  const e = x.beats.findLast(b => b.tick <= when); console.log(`# ${what}: ${(worst * 100).toFixed(1)} cm at ${when - x.from} (${bone}, beat ${e?.beat} since ${when - (e?.tick ?? 0)}), lowest ${low.toFixed(2)}, nearest to the bear's spine ${deep.toFixed(2)}, a standing paw slides ${(slid / stood * 6000).toFixed(0)} cm a second`);
  assert.ok(worst < .3, `${what}: ${bone} jumps ${(worst * 100).toFixed(1)} cm`); assert.ok(low > -.1, 'through the ground'); assert.ok(deep > .2, 'a paw in the bear'); assert.ok(slid / stood * 60 < .17, 'its paws slide'); const t = x.from + 300, one = draw(t).at, cold = (await yard(x))(t).at; one.forEach((v, j) => assert.ok(v.distanceTo(cold[j]) < 1e-9, 'the same from cold'));
}
const all = Array.from({ length: 24 }, (_, i) => duel({ seed: i + 1 }));
test('they go for each other, no two fights are alike, and the bear usually wins', () => {
  const stories = all.map(x => x.beats.map(b => b.beat).join(' ')); let wins = 0; all.forEach((x, i) => { const bear = x.a.hp > 0; wins += +bear; console.log(`# seed ${i + 1}: ${bear ? x.b.hp > 0 ? 'the warg runs' : 'bear' : 'warg'}, ${((x.over - x.from) / 60).toFixed(0)} s: ${stories[i]}`); const last = x.beats.at(-1)!.beat; assert.ok(last === (bear ? x.b.hp > 0 ? GONE : 26 : 30), `seed ${i + 1} ends with ${last}`); for (let k = 1; k < x.beats.length; k++) assert.ok(joins(x.beats[k - 1].beat, PACK).some(j => j.to === x.beats[k].beat)); });
  console.log(`# the bear wins ${wins} of ${all.length}`); assert.ok(wins >= all.length * .6 && wins < all.length); assert.ok(new Set(stories).size >= all.length - 2); assert.ok(new Set(all.map(x => x.beats[0].beat)).size > 3, 'they open it in different ways');
  const weak = Array.from({ length: 8 }, (_, i) => duel({ seed: i + 1, hp: 3 })).filter(x => x.a.hp > 0).length; console.log(`# a hurt bear wins ${weak} of 8`); assert.ok(weak < 8 * wins / all.length, 'a hurt bear loses more often');
});
test('only the loser is torn, and what comes off ends on the ground beside it', async () => {
  const lost = all.map(x => (x.r.wounds ?? []).filter(w => w.off)); assert.ok(lost.filter(l => l.length).length > 8); all.forEach((x, i) => { for (const w of lost[i]) assert.ok((w.id === x.b.id ? x.b : x.a).hp <= 0 && w.part.startsWith('arm')); });
  const x = all.find((x, i) => lost[i].some(w => w.id === x.b.id))!, w = x.r.wounds!.find(w => w.off)!, draw = await yard(x); assert.equal(draw(w.tick - 1).mask, 0); const now = draw(w.tick + 1); assert.ok(now.mask! > 0); assert.equal(now.parts.length, 1); const shoulder = now.at[now.names.indexOf(w.part.replace('arm', 'fore'))]; assert.ok(now.parts[0].distanceToPoint(shoulder) < .25, 'it starts where it was');
  const later = draw(w.tick + 130).parts.at(0)!; assert.ok(later.min.y > -.05 && later.min.y < .06 && later.max.y < .6, `it lies from ${later.min.y.toFixed(2)} to ${later.max.y.toFixed(2)}`); const off = await yard(x, false); assert.equal(off(w.tick + 130).parts.length, 0, 'nothing flies with gore off'); assert.equal(off(w.tick + 130).mask, now.mask);
  assert.ok(all.some(x => x.b.hp <= 0 && fateAt(x.r, x.b.id, x.over)?.off === 'head'), 'some lose the head');
});
test('nothing jumps, sinks or goes through the other, whoever wins', async () => { for (const x of [all[0], all[1], all.find(x => x.a.hp <= 0)!, all.find(x => x.b.hp > 0 && x.a.hp > 0) ?? all[3]]) await smooth(x, `seed ${all.indexOf(x) + 1}`); });
test('when somebody else kills one of them the other lets go', async () => { const early = duel({ seed: 3, kill: ['bear', 150] }); assert.ok(early.b.hp > 0); await smooth(early, 'the bear is shot'); const late = duel({ seed: 4, kill: ['warg', 200] }); assert.ok(late.a.hp > 0); await smooth(late, 'the warg is shot'); });

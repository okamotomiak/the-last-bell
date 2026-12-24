// War dogs in a pack against a beast: staged fights, and how well they are drawn.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import * as T from 'three'; import R from '@dimforge/rapier3d-compat';
import { bench, blank, stock } from '../src/game/designer.ts'; import { applyTest, DesignTest } from '../src/game/designerTest.ts'; import { indexOf, newRecording } from '../src/game/recording.ts'; import { beatAt } from '../src/sim/bearDuel.ts'; import { longOf, PACKS } from '../src/sim/packFight.ts'; import { SETTLE } from '../src/sim/tune.ts';
import { loadHerd, loadPack } from '../src/game/view/duel.ts'; import { loader } from '../src/game/view/gltf.ts'; import { Painter } from '../src/game/view/painter.ts'; import { stage } from './beasts.ts';
await R.init(); console.warn = () => { }; await Promise.all([loadPack(PACKS.warg), loadHerd()]);
export type Foe = 'warg' | 'zombear' | 'bear';
/** So many dogs side by side and a beast eight metres from them. For the castle's own bear somebody has to be there, or it runs away. */
export function pack(n: number, foe: Foe, seed = 1, { kill, long = 5400 }: { /** so many ticks into it something else kills one: a dog by its place, or 4 for the beast */ kill?: [number, number]; long?: number } = {}) {
  const bp = blank(); bp.seed = seed; const parts = Array.from({ length: n }, (_, i) => { const p = stock(bp, 'dog'); p.id = `plank-${i + 1}`; p.x = i * 1.2 - n * .6 + .6; p.z = -2; p.y = .75; bp.pieces.push(p); return p; }), den = foe === 'bear' ? stock(bp, 'bear') : undefined; if (den) { den.id = 'plank-9'; den.y = .75; den.z = 5; bp.pieces.push(den); }
  const d = new DesignTest(R, bp), r = newRecording(1, bp, bench), us = d.sim.units, go = (k: number) => { for (let i = 0; i < k; i++) d.sim.step(); applyTest(r, d.advance(0)); }; if (den) us.recruit('footman', 0, 12.5); go(SETTLE);
  const dogs = parts.map(p => us.find(p.id)!), beast = den ? us.find(den.id)! : us.recruit(foe as 'warg', 0, 6), cues = () => indexOf(r).duels.filter(e => e.bear === 'duel' && e.beat!.pack !== undefined); let from = Infinity, over = 0;
  while (d.sim.tick < long && !over) { go(6); const l = cues(); if (l.length) from = l[0].tick; if (kill && d.sim.tick >= from + kill[1]) { const [who] = kill, p = who === 4 ? beast : dogs.find(p => p.b.slot === l.find(e => e.beat!.pack === who)!.from)!; us.hurt(p, 98, 'ground', 'Test'); kill = undefined; } if (from < Infinity && !us['packs'].busy(beast) && !dogs.some(p => us['packs'].busy(p))) over = d.sim.tick; } go(120);
  const beats: { tick: number; name: string; dogs: number }[] = []; for (const e of cues()) { const last = beats.at(-1); if (last?.tick === e.tick) last.dogs++; else beats.push({ tick: e.tick, name: PACKS[e.beat!.warg ? 'warg' : 'bear'].NAMES[beatAt(e.beat!.at, longOf(e))], dogs: 1 }); }
  const see = (p: typeof beast) => ({ id: p.id, slot: p.b.slot, hp: p.hp, state: p.state }), out = { r, foe, dogs: dogs.map(see), beast: see(beast), from, over: over || d.sim.tick, beats, story: beats.map(b => b.name).join(' ') }; d.free(); return out;
}
export type Fought = ReturnType<typeof pack>;
/** The yard as it is painted, for the warg, which has a way of its own to be drawn. */
async function yard(r: Fought['r'], gore: boolean) {
  const bytes = readFileSync(new URL('../public/actors/warg.glb', import.meta.url)), end = 20 + bytes.readUInt32LE(12), gltf = JSON.parse(bytes.toString('utf8', 20, end)); gltf.materials = [{}]; bytes.write(JSON.stringify(gltf).padEnd(end - 20), 20, end - 20); const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const p = new Painter(), body = scene.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, batch = p.people.model('warg', 0)!, was = loader.loadAsync; body.material.map = new T.Texture(); loader.loadAsync = async () => ({ scene }) as never; await batch['load']('warg'); loader.loadAsync = was; p.people.gore = gore; const w = p['wargs'], m = new T.Matrix4();
  return (tick: number) => { p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); const on = [...w['batches']].find(([, b]) => b.n), names = w['data']?.joints ?? []; return { mask: on?.[0] ?? 0, shown: w['shown'], at: new Map(on ? names.map((k, j) => [k, new T.Vector3().setFromMatrixPosition(on[1].joint(j, m).multiply(w['bind'][j].clone().invert()))] as const) : []) }; };
}
/** All of them as drawn: where every joint is at a tick. */
export async function drawn(x: Fought, gore = true) {
  const one = async (k: 'dog' | 'bear' | 'zombear', id: string) => { const s = await stage(k, x.r, id), names = s.mesh.skeleton.bones.map(b => b.name); return (t: number) => { s.draw(t, gore); return new Map(names.map((n, j) => [n, s.joint(j)])); }; }, dogs = await Promise.all(x.dogs.map(d => one('dog', d.id))), warg = x.foe === 'warg' ? await yard(x.r, gore) : undefined, bear = x.foe === 'warg' ? undefined : await one(x.foe, x.beast.id);
  return (t: number) => [...dogs.map(f => f(t)), warg ? warg(t).at : bear!(t)];
}
/** The most a joint changes its pace in a tick, the deepest one gets into the ground, how near a spine comes to another's, and how fast a paw slides that stands. */
export async function smooth(x: Fought, what: string) {
  const at = await drawn(x), worst = { jump: 0, of: '', low: 0, who: '', near: 9, both: '', slid: 0, stood: 0, slide: 0, foot: '' }, old: Map<string, T.Vector3>[] = [], pace: Map<string, T.Vector3>[] = [], l1 = new T.Line3(), l2 = new T.Line3(), a = new T.Vector3(), b = new T.Vector3(), beat = (t: number) => { const e = x.beats.findLast(b => b.tick <= t); return `${e?.name} +${t - (e?.tick ?? 0)}`; };
  for (let t = x.from - 30; t < x.over + 70; t++) {
    const all = at(t); all.forEach((m, i) => { const step = new Map<string, T.Vector3>(); for (const [k, v] of m) {
      assert.ok(Number.isFinite(v.x + v.y + v.z), `${what}: ${k}`); if (v.y < worst.low) { worst.low = v.y; worst.who = `${i} ${k} ${beat(t)}`; } const was = old[i]?.get(k); if (!was) continue; const s = v.clone().sub(was), had = pace[i]?.get(k); step.set(k, s); if (had && s.distanceTo(had) > worst.jump) { worst.jump = s.distanceTo(had); worst.of = `${i} ${k} ${beat(t)}`; }
      if (/^(toes|pad)[LR]/.test(k) && t > x.from + 40 && t < x.over && Math.max(v.y, was.y) < .07) { const far = Math.hypot(s.x, s.z); if (far < .006) { worst.stood++; worst.slid += far; } }
    } pace[i] = step; old[i] = m; });
    const spine = ['pelvis', 'spine2', 'chest']; for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { const p = [all[i].get(spine[u]), all[i].get(spine[u + 1]), all[j].get(spine[v]), all[j].get(spine[v + 1])]; if (p.some(q => !q)) continue; l1.set(p[0]!, p[1]!); l2.set(p[2]!, p[3]!); let d = 9; for (let k = 0; k <= 4; k++) { l1.at(k / 4, a); l2.closestPointToPoint(a, true, b); d = Math.min(d, a.distanceTo(b)); } if (d < worst.near) { worst.near = d; worst.both = `${j} and ${i} ${beat(t)}`; } }
  }
  const slide = worst.slid / worst.stood * 60; console.log(`# ${what}: a joint jumps ${(worst.jump * 100).toFixed(1)} cm (${worst.of}); lowest ${worst.low.toFixed(2)} m (${worst.who}); spines ${worst.near.toFixed(2)} m apart (${worst.both}); a paw that stands slides ${(slide * 100).toFixed(0)} cm a second`); return { ...worst, slide };
}

// Where blows land between dwarves and people of full height, as they are drawn: node --experimental-strip-types --no-warnings tests/dwarf-blows.lab.ts [foe,foe] [dwarf] [seeds]
// With 0 seeds the staged fights of ?gallery&scene=fighters.
// For every blow in a real fight: how near the edge comes to the body it goes for, how high up that is, and how high the edge is as it lands. Where a shield or a blade stops it, how near the axe comes to that. In centimetres.
import { Matrix4, Triangle, Vector3, type SkinnedMesh } from 'three';
import { studio } from './gore.lab.ts';
import { battle, model } from './wings.lab.ts';
import { D, yard } from './people.lab.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../src/game/recording.ts'; import { doing } from '../src/game/view/vanguardRig.ts'; import { fighterScene } from '../src/game/view/fighterScene.ts'; import { Show } from '../src/game/view/show.ts';
import type { Blueprint } from '../src/sim/model.ts';

export interface Landed { tick: number; seed: number; from: string; to: string; result: string; dwarf: 'gives' | 'takes'; /** nearest the edge comes to him within three ticks */ gap: number; /** where on him that is, above his feet */ at: number; /** the height of the edge there */ edge: number; /** how far apart the two stand */ far: number; /** nearest his axe comes to the shield or the blade that stops it, if one does */ stop?: number; /** which of his five swings it is */ turn?: number }
/** From the grip to the end of what each of them strikes with, along the blade. */
const BLADE: Record<string, [string, number, number][]> = { footman: [['sword', .1, .71]], captain: [['sword', .1, .71]], shield: [['sword', .1, .71]], axeman: [['axe', .3, .84]], orc: [['axe', .3, .84], ['cleaver', .3, .84]], knight: [['longsword', .15, .95]] };
/** What each of them holds a blow off with. */
const STOPS = /^(round|tower|sword|longsword|axe|cleaver)$/, tri = new Triangle(), on = new Vector3();
export async function fight(foe: string, dwarf: string, seed: number, ticks = 1500): Promise<{ r: Recording; blows: Landed[]; shapes: Set<string> }> {
  const bp = { ...D('timber', []), seed, units: [-1.2, 1.2].map((x, i) => ({ id: `${dwarf}-${i + 1}`, kind: dwarf, x, y: 0, z: -2, yaw: 0 })) } as unknown as Blueprint;
  const r = battle(bp, { ...yard([], { duration: 60, units: ['guard'], groups: [{ type: foe, count: 3, t: 0 }] as never }), seed } as never, ticks, { seed } as never, sim => { for (const u of sim.units.home) if (u.type === 'demolitionist') u.mem.spent = 1; /* with his barrel in his arms he strikes nobody */ for (const u of sim.units.list) if (u.type === dwarf || u.type === foe) { if (sim.tick < 9) u.hp = u.maxHp = 9; } });
  return measure(r, foe, dwarf, seed);
}
/** The same for one of the staged fights of ?gallery&scene=fighters: demolitionist-open-orc, or -duel- where the blows are stopped. */
export const staged = (only: string) => { const [dwarf, , foe] = only.split('-'); return measure(fighterScene(new Show({}), only).make(), foe, dwarf, 0); };
async function measure(r: Recording, foe: string, dwarf: string, seed: number): Promise<{ r: Recording; blows: Landed[]; shapes: Set<string> }> {
  const s = await studio(r), mounts = s.painter['mounts'], shapes = new Set<string>(); mounts.install(dwarf as never, await model(dwarf as never));
  const blows: Landed[] = [], a = new Float32Array(POSE), b = new Float32Array(POSE), v = new Vector3(), g = new Vector3(), h = new Vector3(), joints = (await model(dwarf as never)).userData.joints as string[];
  for (const e of indexOf(r).exchanges) { if (e.result === 'windup' || e.result === 'chop' || e.result === 'grapple') continue; const src = r.bodies[e.from], dst = r.bodies[e.to], gives = src?.type === dwarf; if (!src || !dst || gives === (dst.type === dwarf)) continue;
    let best = { gap: 9, at: 0, edge: 0 }, far = 0, stop = 9; for (let t = e.tick - 3; t <= e.tick + 3; t++) {
      const seen = s.at(t), him = gives ? src : dst, man = gives ? dst : src; if (!pose(r, him.slot, t, frameAt(r, t), a) || !pose(r, man.slot, t, frameAt(r, t), b)) continue; if (t === e.tick) far = Math.hypot(a[0] - b[0], a[2] - b[2]);
      const mesh = (mounts['group'].children as SkinnedMesh[]).filter(m => m.isSkinnedMesh && m.visible).sort((p, q) => Math.hypot(p.position.x - a[0], p.position.z - a[2]) - Math.hypot(q.position.x - a[0], q.position.z - a[2]))[0]; if (!mesh) continue; mesh.skeleton.update();
      const J = mesh.geometry.getAttribute('skinIndex'), W = mesh.geometry.getAttribute('skinWeight'), n = mesh.geometry.getAttribute('position').count, skin: [Vector3, boolean][] = [], gone = mesh.skeleton.bones.map(o => Math.hypot(o.matrixWorld.elements[0], o.matrixWorld.elements[1], o.matrixWorld.elements[2]) < .5); for (let i = 0; i < n; i += 5) { let k = 0; for (let c = 1; c < 4; c++) if (W.getComponent(i, c) > W.getComponent(i, k)) k = c; const ji = J.getComponent(i, k), j = joints[ji]; if (gone[ji]) continue; /* the axe on his belt while he has it in his hand, and the barrel he has not */ mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrix); skin.push([v.clone(), /^axe/.test(j)]); }
      for (const k of seen.keys()) if (k.startsWith(man.id + ' ')) shapes.add(k.slice(man.id.length + 1).replaceAll("'", ''));
      if (gives) { // his axes against a man's trunk and head: hips to crown, as thick as a man
        const hip = seen.get(man.id + ' #0'), head = seen.get(man.id + ' #1'); if (!hip || !head) continue; g.setFromMatrixPosition(hip); h.setFromMatrixPosition(head); const L = h.clone().sub(g), foot = b[1] - r.bodies[man.slot].dims[0] - r.bodies[man.slot].dims[1];
        for (const [p, axe] of skin) if (axe) { const u = Math.min(1, Math.max(-.6, p.clone().sub(g).dot(L) / L.lengthSq())), q = g.clone().addScaledVector(L, u), d = p.distanceTo(q) - .16; if (d < best.gap) best = { gap: d, at: q.y - foot, edge: p.y - foot }; }
        if (e.result === 'block' || e.result === 'parry') for (const [key, m] of seen) { const [who, raw] = [man.id, key.slice(man.id.length + 1).replaceAll("'", '')]; if (!key.startsWith(who + ' ') || !STOPS.test(raw) || (e.result === 'block') !== /round|tower/.test(raw)) continue; const c = s.points(raw, m), ix = s.people.b[raw].mesh.geometry.index?.array ?? c.map((_: unknown, i: number) => i); for (let i = 0; i + 2 < ix.length; i += 3) { tri.set(c[ix[i]], c[ix[i + 1]], c[ix[i + 2]]); for (const [p, axe] of skin) if (axe && p.distanceTo(tri.a) < stop + .6) stop = Math.min(stop, tri.closestPointToPoint(p, on).distanceTo(p)); } }
      } else { const foot = mesh.position.y; for (const [shape, lo, hi] of BLADE[foe] ?? []) { const m: Matrix4 | undefined = seen.get(`${man.id} ${shape}`); if (!m) continue; for (let i = 0; i <= 12; i++) { g.set(0, 0, lo + (hi - lo) * i / 12).applyMatrix4(m); for (const [p, axe] of skin) if (!axe) { const d = p.distanceTo(g); if (d < best.gap) best = { gap: d, at: p.y - foot, edge: g.y - foot }; } } } }
    }
    if (best.gap < 9) blows.push({ tick: e.tick, seed, from: src.id, to: dst.id, result: e.result, dwarf: gives ? 'gives' : 'takes', ...best, far, stop: stop < 9 ? stop : undefined, turn: gives ? doing(r, src.slot, e.tick, tell).now.turn : undefined });
  }
  s.painter.dispose(); return { r, blows, shapes };
}
const tell = { now: {}, was: {}, old: {} } as Parameters<typeof doing>[3];
export const middle = (x: number[]) => [...x].sort((a, b) => a - b)[x.length >> 1] ?? NaN;
if (process.argv[1]?.endsWith('dwarf-blows.lab.ts')) {
  const [foes = 'footman,axeman,orc,captain,shield', dwarf = 'vanguard', seeds = '2', tell] = process.argv.slice(2), cm = (x: number) => (x * 100).toFixed(0).padStart(4);
  for (const foe of foes.split(',')) { const all: Landed[] = []; let shapes = new Set<string>(); for (let s = 1; s <= +seeds; s++) { const f = await fight(foe, dwarf, s); all.push(...f.blows); shapes = f.shapes; }
    if (seeds === '0') for (const what of ['open', 'duel']) all.push(...(await staged(`${dwarf}-${what}-${foe}`)).blows);
    for (const side of ['takes', 'gives'] as const) for (const result of ['hit', 'parry', 'block', 'evade']) { const l = all.filter(b => b.dwarf === side && b.result === result); if (l.length) console.log(foe.padEnd(8), dwarf, side, result.padEnd(6), String(l.length).padStart(3), 'gap', cm(middle(l.map(b => b.gap))), 'worst', cm(Math.max(...l.map(b => b.gap))), ' on the body at', cm(middle(l.map(b => b.at))), ' edge at', cm(middle(l.map(b => b.edge))), ...(l.some(b => b.stop !== undefined) ? [' from what stops it', cm(middle(l.map(b => b.stop ?? 9))), 'worst', cm(Math.max(...l.map(b => b.stop ?? 9)))] : []), ' apart', cm(middle(l.map(b => b.far)))); }
    if (tell) console.log("SHAPES", foe, [...shapes].filter(s => s[0] !== "#").join(" "), all.map(b => `${b.seed}:${b.tick} ${b.from}>${b.to} ${b.result} ${cm(b.gap)} ${cm(b.edge)} ${cm(b.stop ?? NaN)} swing ${b.turn} apart ${cm(b.far)}`).join('\n')); }
  process.exit();
}

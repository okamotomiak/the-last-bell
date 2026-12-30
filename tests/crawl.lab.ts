// Somebody who crawls under a beam, staged and drawn as in the game: where every part of him is. node --experimental-strip-types --no-warnings tests/crawl.lab.ts [kind,kind]
import './warg.lab.ts';
import { Matrix4, Vector3 } from 'three';
import { watch } from './over-wall.lab.ts';
import { actorName } from '../src/game/view/cast.ts';
import type { Recording } from '../src/game/recording.ts';
import { fighterScene } from '../src/game/view/fighterScene.ts';
import { Show } from '../src/game/view/show.ts';

/** When he starts to get down, how long that takes and the crawl, and when he is up again, in ticks. */
export const START = 150, DOWN = 29, WAY = 157, END = START + DOWN + WAY + DOWN;
export interface Seen { hips: Vector3; head: Vector3; /** which way his face and his crown point */ nose: Vector3; crown: Vector3; /** right before left */ shoulders: Vector3[]; elbows: Vector3[]; hands: Vector3[]; knees: Vector3[]; ankles: Vector3[]; /** what he has with him: by name, its points */ things: Record<string, Vector3[]>; /** his skin, and the bone each point hangs on */ skin: () => [Vector3, number][] }
export const staged = (kind: string) => fighterScene(new Show({}), `${kind}-crawl`).make(8);
export async function crawl(kind: string, r: Recording = staged(kind), id = r.bodies.find(b => b?.type === kind)!.id, /** which of the bodies of his kind he has, if not his own */ seed?: number) {
  const w = await watch(r, id), people = w.painter.people as any, put = people.put, draw = people.draw; const seen = { lamp: null as Vector3 | null }; let own = false, things: Seen['things'] = {};
  people.draw = function (...a: unknown[]) { if (seed !== undefined && a[25] === id) a[8] = seed; own = a[25] === id && !people.rehearsing; draw.apply(this, a); if (own) seen.lamp = people.torch ? people.torch.clone() : null; own = false; };
  people.put = function (s: string, m: Matrix4, ...x: unknown[]) { if (own) { const g = people.b[s].mesh.geometry.attributes.position; things[s] = Array.from({ length: g.count }, (_, i) => new Vector3().fromBufferAttribute(g, i).applyMatrix4(m)); } return put.call(this, s, m, ...x); };
  return { r, id, /** the flame he has with him */ light: seen, done: () => w.painter.dispose(), at(tick: number): Seen {
    things = {}; const d = w.see(tick)!, actor = people.actors[actorName(kind as never, .5)!] ?? people.actors[d.kind], a = people.actors[d.kind] ?? actor, { data, width } = a.poses.value.image;
    const bone = (k: number) => new Matrix4().fromArray(data, (d.at * width + k * 4) * 4).multiply(a.binds[k].clone().invert()), on = (k: number, y = 0) => new Vector3(0, y, 0).applyMatrix4(bone(k)), to = (k: number, x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(bone(k));
    return { hips: on(0), head: on(1, .12), nose: to(1, 0, 0, 1), crown: to(1, 0, 1, 0), shoulders: [on(2), on(6)], elbows: [on(3), on(7)], hands: [on(3, -.255), on(7, -.255)], knees: [on(5), on(9)], ankles: [on(5, -.333), on(9, -.333)], things, skin: () => { const out: [Vector3, number][] = []; w.skin(d, (v, b) => out.push([v.clone(), b])); return out; } };
  } };
}
export const span = (v: Vector3[]) => { let lo = 9, hi = -9; for (const p of v) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); } return [lo, hi]; };
if (process.argv[1]?.endsWith('crawl.lab.ts')) {
  const f = (v: Vector3) => v.toArray().map(x => x.toFixed(2)).join(' ');
  for (const kind of (process.argv[2] ?? 'footman').split(',')) {
    const s = await crawl(kind); console.log('==', kind); s.at(START - 60);
    for (let t = START - 30; t < END + 30; t++) { const l = s.at(t); if ((t - START) % (t >= START && t <= START + DOWN || t >= END - DOWN && t <= END ? 4 : 12)) continue;
      const skin = l.skin(), all = span(skin.map(x => x[0])); console.log(t - START, 'hips', f(l.hips), 'head', f(l.head), 'nose', l.nose.y.toFixed(2), 'hands', l.hands.map(f).join(' | '), 'elb', l.elbows.map(e => e.y.toFixed(2)).join(' '), 'knees', l.knees.map(f).join(' | '), 'ank', l.ankles.map(f).join(' | '), 'skin', all.map(x => x.toFixed(2)).join('..'), Object.entries(l.things).map(([n, v]) => n + ' ' + span(v).map(x => x.toFixed(2)).join('..')).join(', ')); }
    s.done();
  }
  process.exit();
}

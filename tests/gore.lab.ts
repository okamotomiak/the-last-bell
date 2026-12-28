// The staged ways to die of ?gallery&scene=gore, and real battles, drawn with the shipped models: what was drawn where, by "<who> <shape>" or "<who> #<bone>".
import { data, id } from './warg.lab.ts';
import { readFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { frameAt, newRecording, pose, type Recording } from '../src/game/recording.ts';
import { goreScene } from '../src/game/view/goreScene.ts';
import { Show } from '../src/game/view/show.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';
import { watch } from './over-wall.lab.ts';

export const staged = (i: number) => goreScene(new Show({}), String(i)).make();
export function battle(yard: string, ticks: number, seed?: number): Recording {
  const { id, bp, scenario } = JSON.parse(readFileSync(new URL(`./${yard}.json`, import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, seed ? { ...bp, seed } : bp, sc, {});
  for (let i = 0; i < ticks && !sim.ended; i++) sim.step(); const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free(); return r;
}
export async function studio(r: Recording) {
  const w = await watch(r, ''), people = w.painter.people as any, seen = new Map<string, Matrix4>(); let who = '';
  const { put, draw, loosePart } = people; people.gore = true;
  people.draw = function (...a: unknown[]) { const was = who; who = String(a[25]); draw.apply(this, a); who = was; };
  people.loosePart = function (...a: unknown[]) { const was = who; who += '~'; const x = loosePart.apply(this, a); who = was; return x; };
  const note = (what: string, m: Matrix4) => { if (people.rehearsing || people.hidden) return; let k = `${who} ${what}`; while (seen.has(k)) k += "'"; seen.set(k, m.clone()); };
  people.put = function (s: string, m: Matrix4, ...x: unknown[]) { note(s, m); return put.call(this, s, m, ...x); };
  { const { stain } = people.b, was = stain.put; stain.put = function (m: Matrix4) { note('stain', m); return was.call(this, m); }; } // laid on without people.put
  for (const a of Object.values(people.actors) as any[]) if (a.bone) { const { bone } = a; a.bone = function (i: number, m: Matrix4, ...x: unknown[]) { note('#' + i, m); return bone.call(this, i, m, ...x); }; }
  // A man drawn whole from joints (headsman.ts) has his chest set, not posed.
  for (const n of ['knight', 'axeman']) { const a = people.actors[n], { set } = a; a.set = function (i: number, m: Matrix4, ...x: unknown[]) { if (i === 0 && people.brawl) note('#0', m); return set.call(this, i, m, ...x); }; }
  // Its new body, seen as the plain one: the middle of the trunk, a head whose teeth are where its teeth are, and the jaw.
  { const a = people.actors.warg, { set } = a; if (a.beast) a.set = function (i: number, m: Matrix4, ...x: unknown[]) {
    const at = (n: string) => new Vector3().fromArray(data.rest, id(n) * 3), snout = at('muzzle').sub(at('head')), straight = new Matrix4().makeRotationY(Math.atan2(snout.x, snout.z));
    if (i === id('body')) note('#0', m.clone().multiply(new Matrix4().setPosition(0, 0, -.045)));
    if (i === id('head')) { const h = m.clone().multiply(straight), t = at('bite').sub(at('head')).applyMatrix4(m); note('#1', h.setPosition(0, 0, 0).setPosition(t.sub(new Vector3(0, -.33, .36).applyMatrix4(h)))); }
    if (i === id('jaw')) note('#3', m.clone().multiply(straight)); return set.call(this, i, m, ...x); }; }
  return { painter: w.painter, people, at(tick: number) { seen.clear(); w.see(tick); return seen; }, points(shape: string, m: Matrix4) { const g = people.b[shape.replaceAll("'", '')].mesh.geometry.attributes.position; return Array.from({ length: g.count }, (_, i) => new Vector3().fromBufferAttribute(g, i).applyMatrix4(m)); } };
}
/** How deep a point is in a rock, a log or a deck at this tick; below 0 it is outside. */
export function depthIn(r: Recording, b: Recording['bodies'][number], tick: number): (v: Vector3) => number {
  const p = new Float32Array(16); if (tick < b.born || tick >= b.died || !pose(r, b.slot, tick, frameAt(r, tick), p)) return () => -9;
  const q = new Quaternion(p[3], p[4], p[5], p[6]).invert(), l = new Vector3(), [a, h, c] = b.dims;
  return v => { l.set(v.x - p[0], v.y - p[1], v.z - p[2]); if (b.kind === 'boulder') return a - l.length(); l.applyQuaternion(q); return b.kind === 'log' ? Math.min(a - Math.hypot(l.x, l.z), h / 2 - Math.abs(l.y)) : Math.min(a / 2 - Math.abs(l.x), h / 2 - Math.abs(l.y), c / 2 - Math.abs(l.z)); };
}

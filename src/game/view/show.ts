// The stage behind ?gallery: a recording made up by hand, without the simulator. Kept apart from the page so that tests can stand on it.
import { ENGINE, HZ, QP, QQ, QS, SAMPLE, STRIDE, tickOf, type BodyMeta, type EngineType, type SimEvent } from './types.ts';
import { archPieces, autoFasten, restY, type Blueprint, type Kind, type Piece, type Scenario, type V3 } from '../../sim/model.ts';
import { ballistic, hash } from '../../sim/math.ts';
import { towerBuild, isTower } from '../../sim/belfry.ts';
import { SCENARIOS } from '../../sim/scenarios.ts';
import type { Exchange, Shot } from '../../sim/tune.ts';
import { newRecording, type Recording } from '../recording.ts';
import type { Harm, Wound } from '../../sim/wounds.ts';
import { stillThings } from './painter.ts';

export type Anim = (t: number, a: number[]) => void; // a is px py pz qx qy qz qw load aux hp
export const LENGTH = 14;
export class Show {
  pieces: Piece[] = []; ties: Blueprint['fastenings'] = []; extra: { b: BodyMeta; a: number[]; f?: Anim }[] = []; anim = new Map<string, Anim>(); events: SimEvent[] = []; shots: Shot[] = []; aims: Recording['aims'] = []; s: Scenario; n = 0;
  constructor(over: Partial<Scenario>) { this.s = { ...SCENARIOS.sandbox, id: 'gallery', terrain: [], groups: [], impacts: [], ...over }; }
  put(kind: Kind, x: number, z: number, yaw = 0, o: Partial<Piece> = {}, f?: Anim) { const p: Piece = { id: `${kind}-${++this.n}`, kind, x, y: 0, z, yaw, ...o }; if (o.y === undefined) p.y = restY(p, this.pieces, this.s.terrain); this.pieces.push(p); if (f) this.anim.set(p.id, f); return p; }
  arch(x: number, y: number, z: number, yaw = 0) { const a = archPieces(x, y, z, yaw, this.n + 1); this.n += 7; this.pieces.push(...a); return a; }
  tie(kind: 'rope' | 'iron' | 'mortar', ids = this.pieces.map(p => p.id)) { this.ties.push(...autoFasten(ids, this.pieces, this.ties, this.s.terrain, kind).map(f => ({ ...f, id: `f-${++this.n}` }))); }
  body(kind: BodyMeta['kind'], type: BodyMeta['type'], side: 'home' | 'raid', dims: V3, p: V3, yaw: number, f?: Anim, more: Partial<BodyMeta> = {}) { const y = (yaw * Math.PI) / 360, id = `${type ?? kind}-${++this.n}`; this.extra.push({ b: { slot: 0, id, parent: null, kind, dims, born: 0, died: Infinity, frame: false, cut: [false, false], type, side, ...more }, a: [...p, 0, Math.sin(y), 0, Math.cos(y), 0, 0, 1], f }); return id; }
  man(type: BodyMeta['type'], side: 'home' | 'raid', x: number, z: number, yaw: number, f?: Anim, y = 0) { return this.body('unit', type, side, [0.27, 0.6, 0.27], [x, y + 0.87, z], yaw, f); }
  engine(type: EngineType, side: 'home' | 'raid', x: number, z: number, yaw: number, f?: Anim, storeys?: number) { const d = storeys && isTower(type) ? towerBuild(type, storeys).dims : ENGINE[type].dims; return this.body('engine', type, side, d, [x, d[1] / 2, z], yaw, f, storeys ? { storeys } : {}); }
  at(t: number, type: SimEvent['type'], id: string, pos: V3, power = 1500, other?: string) { this.events.push({ tick: tickOf(t), type, id, other, contacts: [], observed: type, pos, power }); }
  arrow(t: number, from: V3, to: V3, side: 'home' | 'raid', fire = false, hit: string | null = 'x') { const T = Math.hypot(to[0] - from[0], to[2] - from[2]) / 24 + 0.15, g = -9.8, v = ballistic(from, to, T); this.shots.push({ id: this.shots.length + 1, by: '', side, born: tickOf(t), end: tickOf(t + T), from, vel: v, acc: [0, g, 0], fire, hit }); }
  wounds: Wound[] = []; blows: Exchange[] = []; notes: Recording['notes'] = [];
  wound(t: number, id: string, part: Wound['part'], how: Harm, o: Partial<Wound> = {}) { this.wounds.push({ tick: tickOf(t), id, part, how, by: '', yaw: Math.PI + (hash(this.wounds.length, 1) - 0.5), pitch: -0.15, ...o }); }
  /** seconds: how long it lasts */
  make(seconds = LENGTH): Recording {
    const bp: Blueprint = { version: 2, scenario: 'gallery', scenarioVersion: 1, seed: 1, pieces: this.pieces, fastenings: this.ties, units: [], rubble: [] } as Blueprint, r = newRecording(1, bp, this.s), all = [...stillThings(bp, { ...this.s, engines: undefined }).map(x => ({ b: x.meta, a: [...x.pose], f: this.anim.get(x.meta.id) })), ...this.extra];
    r.bodies = all.map((x, i) => ({ ...x.b, slot: i })); const w = new Array<number>(10);
    for (let k = 0; k <= (seconds * HZ) / SAMPLE; k++) { const tick = k * SAMPLE, t = (tick - 90) / HZ, xf = new Int32Array(all.length * STRIDE); all.forEach((x, i) => { for (let j = 0; j < 10; j++) w[j] = x.a[j]; x.f?.(t, w); for (let j = 0; j < 10; j++) xf[i * STRIDE + j] = Math.round(w[j] * (j < 3 ? QP : j < 7 ? QQ : j === 8 && x.b.kind === 'unit' ? QS / 2 : QS)); }); r.frames.push({ tick, n: all.length, xf }); }
    for (const e of this.blows) { const f = r.frames[Math.ceil(e.tick / SAMPLE)]; if (f) (f.exchanges ??= []).push(e); } // none after the end
    r.events = this.events.sort((a, b) => a.tick - b.tick); r.shots = this.shots; r.wounds = this.wounds.sort((a, b) => a.tick - b.tick); r.aims = this.aims; r.notes = this.notes; r.ended = true; return r;
  }
}
export const cyc = (T: number, o = 0): Anim => (t, a) => { const u = ((t / T + o) % 1 + 1) % 1; a[8] = Math.max(0, u < 0.78 ? Math.min(1, u / 0.7) : u < 0.83 ? 1 - (u - 0.78) / 0.05 : 0); };
export const tip = (a: number[], ax: V3, ang: number) => { const s = Math.sin(ang / 2), [x, y, z, w] = [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)], [X, Y, Z, W] = a.slice(3, 7); a[3] = w * X + x * W + y * Z - z * Y; a[4] = w * Y - x * Z + y * W + z * X; a[5] = w * Z + x * Y - y * X + z * W; a[6] = w * W - x * X - y * Y - z * Z; };

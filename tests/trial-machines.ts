// Machines for the trap trials, built only from parts a player has at the bench. World coordinates, raiders come from +z.
import { withGear, type Fitting, type Gear } from '../src/sim/fittings.ts';
import { drawWire } from '../src/game/ropeEditor.ts';
import { knotAt, nextId, sizeOf, type Blueprint, type Fastening, type Piece, type Scenario, type UnitKind, type V3 } from '../src/sim/model.ts';

export class Rig {
  pieces: Piece[] = []; fastenings: Fastening[] = []; units: NonNullable<Blueprint['units']> = []; private n = 0;
  add(kind: Piece['kind'], x: number, y: number, z: number, more: Partial<Piece> = {}): Piece { const p: Piece = { id: nextId(kind, this.pieces), kind, x, y, z, yaw: 0, ...more }; this.pieces.push(p); return p; }
  tie(a: Piece, b: Piece | 'ground' = 'ground', kind: Fastening['kind'] = 'iron'): Fastening { const f: Fastening = { id: `f-${++this.n}`, a: a.id, b: b === 'ground' ? b : b.id, kind }; this.fastenings.push(f); return f; }
  post(x: number, z: number, h = 3.6, w = 0.4): Piece { const p = this.add('post', x, h / 2, z, w === 0.4 ? { postHeight: h } : { cut: [w, h, w] }); this.tie(p); return p; }
  /** A rope between two knots. With a wire (two points on the ground) it is let out by whoever crosses. */
  rope(a: Piece, b: Piece, ka: V3 = [0, 0, 0], kb: V3 = [0, 0, 0], wire?: [number, number, number, number], out = 3): Fastening {
    let f: Fastening = { id: `f-${++this.n}`, a: a.id, b: b.id, kind: 'rope', cable: { a: ka, b: kb } };
    if (wire) { f = drawWire(a, f, [wire[0], 0, wire[1]], [wire[2], 0, wire[3]]); f.rig!.payout = out; } this.fastenings.push(f); return f;
  }
  gear(k: Fitting, x: number, z: number, yaw = 0, set: Partial<Gear> = {}, y?: number): Piece { const p = withGear({ id: '', kind: 'post', x, y: 0, z, yaw }, k); p.id = nextId(p.kind, this.pieces); p.gear = { ...p.gear!, ...set }; p.y = y ?? sizeOf(p)[1] / 2; this.pieces.push(p); return p; }
  /** A trip line or plate that works everything it is corded to. Ropes come off altogether. */
  trigger(x: number, z: number, to: (Fastening | Piece)[], yaw = 0, k: Fitting = 'trip', set: Partial<Gear> = {}): Piece { return this.gear(k, x, z, yaw, { ...set, cords: to.map(t => 'a' in t ? { to: t.id, line: true as const } : { to: t.id }) }); }
  man(kind: UnitKind, x: number, z: number, y = 0): this { this.units.push({ id: `${kind}-${this.units.filter(u => u.kind === kind).length + 1}`, kind, x, y, z, yaw: 0 }); return this; }
  /** A log that swings from its rear post. `to` is the way it goes: 0 is towards the raiders, 90 to their left. */
  swing(x: number, z: number, wire: [number, number, number, number], to = 0, { span = 1.5, h = 3.6, low = 2.25, back = 1.5, w = 0.4, rear = 0, log = undefined as V3 | undefined } = {}): this {
    const a = to * Math.PI / 180, at = (u: number, v: number): [number, number] => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)], k = h / 2 - 0.144;
    const l = this.post(...at(-span, 0), h, w), r = this.post(...at(span, 0), h, w), tail = this.post(...at(0, -(rear || 2 * back)), h, w), [bx, bz] = at(0, -back);
    const b = this.add('beam', bx, low, bz, { yaw: to, ...(log && { cut: log }) }), e = sizeOf(b)[0] / 2 - 0.1;
    this.rope(l, b, [0, k, 0], [-e, 0, 0]); this.rope(r, b, [0, k, 0], [e, 0, 0]); this.rope(tail, b, [0, low - h / 2, 0], [0, 0, 0], wire, Math.min(6, 2 * back + 1)); return this;
  }
  /** Stones on a hung deck. A chute lets one end go, a grate both. */
  drop(x: number, z: number, wire: [number, number, number, number], type: 'chute' | 'grate' = 'grate', { yaw = 0, h = 3.6, stones = 2, w = 0.4, deck = undefined as V3 | undefined, span = 1.5 } = {}): this {
    const a = yaw * Math.PI / 180, at = (u: number): [number, number] => [x + u * Math.cos(a), z - u * Math.sin(a)], y = h - 1.35, k = h / 2 - 0.144;
    const d = this.add('plank', x, y, z, { yaw, ...(deck && { cut: deck }) }), [L, T] = sizeOf(d), e = L / 2 - 0.1;
    for (const s of [-1, 1]) { const p = this.post(...at(s * span), h, w); this.rope(p, d, [0, k, 0], [s * e, 0, 0], type === 'grate' || s > 0 ? wire : undefined); }
    for (let i = 0; i < stones; i++) { const [sx, sz] = at((i - (stones - 1) / 2) * 0.95); this.add('stone', sx, y + T / 2 + 0.25, sz, { yaw }); } return this;
  }
  /** A log on a slope, held by a rope that is given back for a trigger. It rolls towards `to`. */
  ramp(x: number, z: number, to = 0, { w = 2, r = 0.24, roll = 32, len = 3, deckW = 2.2 } = {}): Fastening {
    const t = roll * Math.PI / 180, deck = this.add('plank', x, len / 2 * Math.sin(t) + 0.07 * Math.cos(t), z, { yaw: 90 + to, roll, cut: [len, 0.14, deckW] }); this.tie(deck);
    // Props under the high end, or the log tips the whole deck over backwards.
    const a = to * Math.PI / 180, dx = (len / 2 - 0.35) * Math.cos(t), h = len / 2 * Math.sin(t) + 0.07 * Math.cos(t) + (dx - 0.15) * Math.tan(t) - 0.07 / Math.cos(t) - 0.005;
    for (const s of [-1, 1]) { const u = s * (deckW / 2 - 0.25); this.tie(this.post(x - dx * Math.sin(a) + u * Math.cos(a), z - dx * Math.cos(a) - u * Math.sin(a), +h.toFixed(3), 0.3), deck); }
    const c = r * (Math.sin(t) + Math.cos(t)), [lx, ly, lz] = knotAt(deck, [len / 2 - 0.6, 0.07 + c, 0]), log = this.add('beam', lx, ly, lz, { yaw: to, cut: [w, 2 * r, 2 * r] });
    return this.rope(deck, log, [len / 2 - 0.12, 0.07, 0], [0, 0, 0]);
  }
  bp(s: Scenario): Blueprint { return { version: 2, scenario: s.id, scenarioVersion: s.version, seed: s.seed, pieces: this.pieces.map(p => ({ ...p, assembly: 'rig-1' })), fastenings: this.fastenings, units: this.units, rubble: [] }; }
}

/** Hung from 4.8 m, passing `dip` above the road at its lowest, pulled `back` that far. */
export const arc = (dip: number, back: number) => { const k = 4.656, r = k - dip; return { h: 4.8, low: +(k - Math.sqrt(r * r - back * back)).toFixed(3), back, rear: back + 0.7 }; };
const guards = (r: Rig) => r.man('guard', -1, -5).man('guard', 1, -5);
/** Stones on a plank hung across the road. Gives back the ropes to let go. */
const deck = (r: Rig, z: number, span: number, w: number, d: number, stones: number, thick = 0.2) => {
  const h = 4.8, p = r.add('plank', 0, h - 1.35, z, { cut: [w, thick, d] }), ropes = [-1, 1].map(s => r.rope(r.post(s * span, z, h), p, [0, h / 2 - 0.144, 0], [s * (w / 2 - 0.1), 0, 0]));
  for (let i = 0; i < stones; i++) r.add('stone', (i - (stones - 1) / 2) * 0.95, p.y + thick / 2 + 0.25, z); return ropes;
};
/** A cask at `cask`, and a pan of coals hung at x, z over the ground it spills on. One trigger works both: the oil is quicker, the coals land in it. A burning bolt is no good here, for whoever trips the wire stands in its way. */
const fire = (r: Rig, cask: number, x: number, z: number, h = 3.4): (Fastening | Piece)[] => {
  const oil = r.gear('pitch', 0, cask), posts = [-1.75, 1.75].map(side => r.post(side, z, h, 0.3)), beam = r.add('beam', 0, h + 0.15, z, { sawn: true, cut: [3.9, 0.3, 0.3] }); for (const p of posts) r.tie(p, beam);
  const coals = r.gear('brazier', x, z, 0, {}, 2.6); return [oil, r.rope(beam, coals, [x, -0.15, 0], [0, +(sizeOf(coals)[1] / 2).toFixed(6), 0])];
};
/** One machine for each trial that wins it. */
export const ANSWERS: Record<string, () => Rig> = {
  ledge: () => guards(new Rig().swing(-1.3, 0.7, [-1.4, 1.7, 1.7, 1.7], 90, { ...arc(1.4, 2.7), log: [4, 0.45, 0.45], span: 2.35 })),
  column: () => { const r = new Rig(), f = r.ramp(-1.8 - 1.9 * Math.cos(35 * Math.PI / 180) - 0.5, 1.2, 90, { r: 0.36, w: 5.1, roll: 35, len: 3.8, deckW: 5.1 }); r.trigger(-0.95, 1.2, [f]); r.trigger(0.95, 1.5, [f]); return guards(r); },
  shields: () => guards(new Rig().drop(0, 2.5, [-1.9, 2.4, 1.9, 2.4], 'grate', { h: 4.8, stones: 3, deck: [3.15, 0.14, 1.8], span: 1.9 })),
  ramway: () => { const r = new Rig(); for (let i = 0; i < 6; i++) r.post(+(-2 + i * 0.8).toFixed(2), -2.4, 2.4); r.trigger(0, 2.4, deck(r, 2.6, 2.1, 3.6, 1, 3, 0.3), 0, 'plate', { threshold: 700 }); return guards(r); },
  oilroad: () => { const r = new Rig(); r.trigger(0, 2.6, fire(r, -0.3, 1, 0.6)); return guards(r); },
  gauntlet: () => { const r = new Rig().swing(-1.3, 4.2, [-1.9, 6.9, 1.9, 6.9], 90, { ...arc(0.9, 2.5), log: [2.6, 0.45, 0.45], span: 1.65 }), burn = fire(r, -0.3, 0, 0.9), ropes = deck(r, -1.9, 1.75, 3, 1.6, 2);
    r.trigger(0, 2.1, burn); r.trigger(0, -2.6, ropes, 0, 'plate', { threshold: 230 }); return guards(r); },
};

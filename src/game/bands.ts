// Groups of soldiers with a number, and the formations they stand in. A group is only a list of names kept in this browser;
// what the soldiers do is an order to move with a formation, see sim/formations.ts.
import { create } from 'zustand';
import { useMemo } from 'react';
import { MOST_WIDE, SHAPES, fileStep, places, spot, usualWidth, widens, type Form, type Shape } from '../sim/formations.ts';
import { label, type V3 } from '../sim/model.ts';
import { wrap } from '../sim/math.ts';
import { look } from './actions.ts';
import { frameAt, placeAt, type Recording } from './recording.ts';
import { play } from './sound.ts';
import { choose, canMove, MANY, soldiers, squadOf } from './squad.ts';
import { load, save } from './storage.ts';
import { coarse, modeOf, order, player, useGame } from './store.ts';
import { answer } from './voice.ts';

/** Where a formation was last sent. at is the middle of its front. */
export interface Drill { shape: Shape; at: V3; yaw: number; wide?: number }
export interface Band { n: number; ids: string[]; drill?: Drill }
interface Bands { key: string; list: Band[]; /** soldiers who were put in formation without being a group */ loose: { ids: string[]; drill: Drill } | null }
export const useBands = create<Bands>(() => ({ key: '', list: [], loose: null }));
export const MOST_BANDS = 9;
export const SHAPE: Record<Shape, { name: string; line: string }> = {
  wall: { name: 'Wall', line: 'Two ranks, shoulder to shoulder. They hold their ground, pikes in front' }, line: { name: 'Line', line: 'One long rank, to cover a wide front' }, column: { name: 'Column', line: 'Two or three side by side, for gates and stairs' },
  wedge: { name: 'Wedge', line: 'A point in front and broad behind, to push into a crowd' }, square: { name: 'Square', line: 'Faces every side at once and holds its ground' }, loose: { name: 'Loose', line: 'Far apart, so one boulder or volley hits few' },
};
/** What the wall is called when these stand in it. */
export const shapeName = (s: Shape, kinds: string[]) => (s === 'wall' && kinds.includes('pikeman') ? 'Pike wall' : s === 'wall' && kinds.includes('shield') ? 'Shield wall' : SHAPE[s].name);
const G = () => useGame.getState(), same = (a: string[], b: string[]) => a.length === b.length && a.every(i => b.includes(i));
const kindOf = (r: Recording, id: string) => r.bodies.find(b => b?.id === id)?.type as string | undefined;

/** Only groups that still have somebody in them, without the fallen. */
export const living = (list: Band[], r: Recording | null): Band[] => { if (!r) return []; const ok = new Set(soldiers(r).map(b => b.id)); return list.map(b => ({ ...b, ids: b.ids.filter(i => ok.has(i)) })).filter(b => b.ids.length); };
export const bands = () => living(useBands.getState().list, G().rec);
/** The group that is selected, when exactly that is. */
export const bandOf = (ids: string[], list = bands()) => list.find(b => same(b.ids, ids));
/** "Pikemen", or "Mixed" when there are several kinds. */
export const bandName = (ids: string[], r: Recording) => { const k = [...new Set(ids.map(i => kindOf(r, i) ?? ''))]; return k.length === 1 ? (MANY as Record<string, string>)[k[0]] ?? label(ids[0]).replace(/ \d+\w*$/, '') : 'mixed'; };
/** Puts soldiers in a group. They leave the one they were in, and a group that is added to keeps its number. */
export function joined(list: Band[], ids: string[]): Band[] | null {
  const whole = list.filter(b => b.ids.every(i => ids.includes(i))), rest = list.map(b => ({ ...b, ids: b.ids.filter(i => !ids.includes(i)) })).filter(b => b.ids.length);
  const free = Array.from({ length: MOST_BANDS }, (_, i) => i + 1).find(n => !rest.some(b => b.n === n)), n = whole[0]?.n ?? free; if (!n) return null;
  return [...rest, { n, ids, ...(whole.length === 1 && whole[0].drill ? { drill: whole[0].drill } : {}) }].sort((a, b) => a.n - b.n);
}
const put = (list: Band[]) => { useBands.setState({ list }); const { key } = useBands.getState(); if (key) void save(key.split('|')[0], { key, list }); };
/** Makes one group of everyone selected, or takes that group apart. */
export function regroupSoldiers() {
  const ids = squadOf(G()), list = bands(), now = bandOf(ids, list); if (now) { put(list.filter(b => b !== now)); useBands.setState({ loose: now.drill ? { ids, drill: now.drill } : null }); return play('knock', .25, 0, .7); }
  if (ids.length < 2) return G().say(coarse() ? 'Select two or more soldiers first. Tap their cards, or hold and drag a box around them.' : 'Select two or more soldiers first. Hold Shift and click to add one.');
  const was = drillOf(ids), next = joined(list, ids); if (!next) return G().say(`There are ${MOST_BANDS} groups already. Take one apart first.`);
  if (was) { const b = next.find(b => same(b.ids, ids)); if (b) b.drill = was; } put(next); play('knock', .3);
}
/** Gives whoever is selected this number, whoever had it before. */
export function numberBand(n: number) {
  const g = G(), ids = squadOf(g); if (!ids.length) return g.say('Select soldiers first, then press Ctrl and a number.');
  const drill = drillOf(ids), rest = bands().filter(b => b.n !== n).map(b => ({ ...b, ids: b.ids.filter(i => !ids.includes(i)) })).filter(b => b.ids.length);
  put([...rest, { n, ids, ...(drill && { drill }) }].sort((a, b) => a.n - b.n)); play('knock', .3); g.say(`Group ${n}: ${ids.length} ${ids.length === 1 ? 'soldier' : 'soldiers'}. Press ${n} to select them.`);
}
let again = { n: 0, at: 0 };
/** Selects a group. The second time in a row the camera goes there. */
export function chooseBand(n: number) {
  const g = G(), b = bands().find(b => b.n === n), r = g.rec; if (!canMove(g) || !r) return; if (!b) return g.say(`There is no group ${n}. Select soldiers and press Ctrl ${n}. Army orders are on Shift and a number.`);
  const now = performance.now(), twice = again.n === n && now - again.at < 500; again = { n, at: now }; choose(b.ids);
  if (twice) { const f = frameAt(r, player.cursor), at = b.ids.flatMap(i => { const s = r.bodies.find(x => x?.id === i), p = s && placeAt(r, s.slot, f); return p ? [p] : []; }); if (at.length) look([0, 1, 2].map(k => at.reduce((s, p) => s + p[k], 0) / at.length) as V3); }
}

// ---- formations ----
/** The formation the selected soldiers are in, if they are in one. */
export function drillOf(ids: string[]): Drill | undefined { const b = bandOf(ids); if (b) return b.drill; const l = useBands.getState().loose; return l && ids.length > 1 && ids.every(i => l.ids.includes(i)) ? l.drill : undefined; }
function note(ids: string[], drill?: Drill) {
  // whoever is sent off with others is no longer where their group stands, but a group that loses a few still is
  const list = bands(), mine = bandOf(ids, list); put(list.map(b => (b === mine ? { ...b, drill } : b.ids.every(i => ids.includes(i)) ? { ...b, drill: undefined } : b))); useBands.setState({ loose: mine || !drill ? null : { ids, drill } });
}
/** Sends the selected soldiers in their formation. Without one they go as they are, and nothing is sent here. */
export function marchInForm(ids: string[], at: V3, change?: Partial<Drill>, fight?: true, then?: true, run?: true): boolean {
  const was = drillOf(ids); if (ids.length < 2 || (!was && !change?.shape)) { note(ids); return false; }
  const d: Drill = { shape: 'wall', yaw: 0, ...was, ...change, at }; if (!widens(d.shape)) delete d.wide;
  if (!give(ids, d, undefined, fight, then, run)) return false; note(ids, d); return true;
}
const give = (ids: string[], d: Drill, back?: true, fight?: true, then?: true, run?: true) => { const form: Form = { shape: d.shape, yaw: d.yaw, ...(d.wide ? { wide: d.wide } : {}), ...(back ? { again: true } : {}) }; return order({ type: 'move', ids, x: d.at[0], y: d.at[1], z: d.at[2], form, ...(fight && { fight }), ...(then && { then }), ...(run && { run }) }); };
/** Which way soldiers here should look at first: to the nearest raider, or else to where raiders come from. */
export function outlook(at: V3): number {
  const g = G(), r = g.rec!, f = frameAt(r, player.cursor), e = r.scenario.entry; let to = [(e.x0 + e.x1) / 2, e.z0], best = 30;
  for (const b of r.bodies) if (b?.side === 'raid' && b.kind === 'unit') { const p = placeAt(r, b.slot, f), d = p ? Math.hypot(p[0] - at[0], p[2] - at[2]) : 99; if (d < best && b.died > player.cursor) { best = d; to = [p![0], p![2]]; } }
  return Math.atan2(to[0] - at[0], to[1] - at[2]);
}
/** The middle of where they are, at the height most of them stand at. */
function middle(ids: string[]): V3 | null {
  const r = G().rec!, f = frameAt(r, player.cursor), at = ids.flatMap(i => { const b = r.bodies.find(x => x?.id === i), p = b && placeAt(r, b.slot, f); return p ? [[p[0], p[1] - b.dims[1] - b.dims[0], p[2]] as V3] : []; }); if (!at.length) return null;
  const x = at.reduce((s, p) => s + p[0], 0) / at.length, z = at.reduce((s, p) => s + p[2], 0) / at.length, near = at.reduce((a, b) => (Math.hypot(b[0] - x, b[2] - z) < Math.hypot(a[0] - x, a[2] - z) ? b : a)); return [x, Math.max(0, near[1]), z];
}
function redo(change: Partial<Drill>) {
  const ids = squadOf(G()), was = drillOf(ids), at = was?.at ?? middle(ids); if (!at) return; if (ids.length < 2) return G().say('A formation needs two or more soldiers.');
  if (marchInForm(ids, at, { ...(was ? {} : { yaw: outlook(at) }), ...change })) { play('knock', .25); answer('together', ids[0]); }
}
/** Forms the selected soldiers up where they are. */
export const formUp = (shape: Shape) => redo({ shape, ...(drillOf(squadOf(G()))?.shape === shape ? {} : { wide: undefined }) });
export const nextShape = () => { const now = drillOf(squadOf(G()))?.shape; formUp(SHAPES[now ? (SHAPES.indexOf(now) + 1) % SHAPES.length : 0]); };
/** Turns the whole formation about the middle of its front. */
export const wheelAbout = (by: number) => { const d = drillOf(squadOf(G())); if (d) redo({ yaw: wrap(d.yaw + by) }); };
export const widen = (by: number) => { const ids = squadOf(G()), d = drillOf(ids); if (d && widens(d.shape)) redo({ wide: Math.max(1, Math.min(MOST_WIDE, ids.length, (d.wide ?? usualWidth(d.shape, ids.length)) + by)) }); };
/** What dragging a line over the ground asks for: the front lies along it, from their left to their right. */
export function dragged(ids: string[], a: V3, b: V3): Drill {
  const was = drillOf(ids), shape = was?.shape ?? 'line', dx = b[0] - a[0], dz = b[2] - a[2];
  return { shape, at: [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2], yaw: Math.atan2(dz, -dx), ...(widens(shape) ? { wide: Math.max(1, Math.min(MOST_WIDE, ids.length, Math.round(Math.hypot(dx, dz) / fileStep(shape)) + 1)) } : {}) };
}
/** Where everyone would stand on open ground, and which way each looks. */
export const footing = (n: number, d: Drill): [x: number, z: number, yaw: number][] => places(d.shape, n, d.wide).map(p => [...spot(p, d.at[0], d.at[2], d.yaw), d.yaw + p.turn]);

// ---- keeping them ----
/** Reads the groups of this siege. Another siege has other people with the same names, so its seed is part of the key. */
useGame.subscribe((s, p) => {
  if (s.sid !== p.sid || s.phase !== p.phase || s.rec?.id !== p.rec?.id) {
    const mode = modeOf(s.sid), march = mode === 'sandbox' || !!s.rec?.scenario.march, seed = s.long?.village.seed ?? s.sv?.blueprint.seed ?? (march ? s.bp.seed : undefined); if ((mode !== 'long' && mode !== 'survival' && !march) || seed === undefined || s.phase === 'review') return; const key = `bands:${s.sid}|${seed}`;
    const start = s.phase === 'run' && s.rec?.id !== p.rec?.id;
    if (useBands.getState().key !== key) { useBands.setState({ key, list: [], loose: null }); void load<{ key: string; list: Band[] }>(key.split('|')[0]).then(x => { if (useBands.getState().key !== key || useBands.getState().list.length) return; useBands.setState({ list: x?.key === key ? readBands(x.list) : [] }); if (start) resume(); }); }
    else if (start) resume();
  }
});
/** Only what makes sense, from a saved file. */
export const readBands = (x: unknown): Band[] => (Array.isArray(x) ? x : []).flatMap((b: Band) => {
  if (!b || !Number.isInteger(b.n) || b.n < 1 || b.n > MOST_BANDS || !Array.isArray(b.ids) || !b.ids.every(i => typeof i === 'string')) return []; const d = b.drill;
  return [{ n: b.n, ids: b.ids, ...(d && SHAPES.includes(d.shape) && Array.isArray(d.at) && d.at.length === 3 && [...d.at, d.yaw, d.wide ?? 1].every(Number.isFinite) ? { drill: d } : {}) }];
});
/** A saved siege or the next wave begins with everyone at their posts. Those who still stand where their formation was take it up again. */
function resume() {
  const units = G().rec?.blueprint.units ?? [];
  for (const b of useBands.getState().list) { const d = b.drill, men = units.filter(u => b.ids.includes(u.id)); if (!d || !men.length) continue; const want = footing(men.length, d); if (men.every(u => want.some(([x, z]) => Math.hypot(x - u.x, z - u.z) < 3))) give(men.map(u => u.id), d, true); }
}
/** The groups as they are now, for the screen. */
export const useLiving = (r: Recording | null, tick: number) => { const list = useBands(s => s.list); return useMemo(() => living(list, r), [list, r, tick]); }; // eslint-disable-line react-hooks/exhaustive-deps

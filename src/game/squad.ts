// Soldiers under orders while a siege runs: who is selected, sending them somewhere, and ordering new ones at a barracks.
import type { UnitKind, V3 } from '../sim/model.ts';
import type { Ledger } from '../sim/village.ts';
import { play } from './sound.ts';
import { answer } from './voice.ts';
import { alive, frameAt, placeAt, type Recording } from './recording.ts';
import { modeOf, order, player, useGame } from './store.ts';
import { isDown } from './story.ts';
import { label } from '../sim/model.ts';
import type { Leg } from '../sim/line.ts';
import { WORTH } from '../sim/demolition.ts';
import { loadAt } from './view/demolitionRig.ts';
import { marchInForm, type Drill } from './bands.ts';

type Game = ReturnType<typeof useGame.getState>;
const G = () => useGame.getState();
/** Soldiers can be sent about in the sieges that go on, in the Sandbox, and where a campaign stop allows it. Elsewhere only griffin knights can: they fly. */
const roams = (r: Recording | null, sid: Game['sid']) => ['long', 'survival', 'sandbox'].includes(modeOf(sid)) || !!r?.scenario.march;
export const canMove = (g: Pick<Game, 'phase' | 'sid' | 'rec'>) => g.phase === 'run' && !!g.rec && !g.rec.result && (roams(g.rec, g.sid) || soldiers(g.rec).length > 0);
/** Everyone who takes orders right now. */
export const soldiers = (r: Recording) => r.bodies.filter(b => b?.kind === 'unit' && !b.animal && b.side !== 'raid' && b.type !== 'villager' && (b.type === 'griffinKnight' || roams(r, G().sid)) && alive(b, player.cursor) && !isDown(r, b.id, player.cursor));
/** Who is selected. Selecting anything else lets them go, so nothing has to be cleared. */
export const squadOf = (g: Pick<Game, 'phase' | 'sid' | 'rec' | 'sel' | 'squad'>): string[] => {
  if (!g.sel || !canMove(g)) return []; const ok = new Set(soldiers(g.rec!).map(b => b.id)); return g.squad.includes(g.sel) ? g.squad.filter(i => ok.has(i)) : ok.has(g.sel) ? [g.sel] : [];
};
export const choose = (ids: string[]) => { if (ids.length) G().set({ squad: ids, sel: ids[0], tool: 'select' }); };
/** Adds one, or lets them go when they were in already. */
export const toggleOne = (id: string) => { const was = squadOf(G()), now = was.includes(id) ? was.filter(i => i !== id) : [...was, id]; if (now.length) choose(now); else G().set({ sel: null, squad: [] }); };
/** Everyone of a kind, or every soldier there is. */
export const chooseAll = (kind?: string) => { const r = G().rec; if (r) choose(soldiers(r).filter(b => !kind || b.type === kind).map(b => b.id)); };
export const MANY: Partial<Record<UnitKind, string>> = { archer: 'archers', longbow: 'longbowmen', guard: 'guards', mason: 'masons', crossbow: 'crossbows', knight: 'knights', pikeman: 'pikemen', griffinKnight: 'griffin knights', vanguard: 'vanguards', demolitionist: 'demolitionists', mountainMage: 'mountain mages' };
/** The barracks that is selected, if one is. Its flag goes wherever the next press lands. */
export const hallOf = (g: Pick<Game, 'sel' | 'ledger' | 'phase'>) => (g.phase === 'run' && g.sel?.startsWith('barracks-') && g.ledger?.sites[g.sel] ? g.sel : null);
/** Every barracks there is, the one with the shortest line first. */
export const halls = (L: Ledger) => Object.keys(L.sites).filter(i => i.startsWith('barracks-')).sort((a, b) => Number(L.sites[b].done >= 1) - Number(L.sites[a].done >= 1) || (L.sites[a].queue?.length ?? 0) - (L.sites[b].queue?.length ?? 0));
/** Orders a soldier at the selected barracks, or at the one with the shortest line. */
export const train = (kind: UnitKind) => { const g = G(), id = hallOf(g) ?? (g.ledger && halls(g.ledger)[0]); if (!id) return g.say('Build a barracks first'); if (order({ type: 'train', id, kind })) play('knock', 0.3); };
let before = { at: -1e9, who: '', id: '', p: [0, 0, 0] as V3 };
/** The same people sent to the same place or raider twice in quick succession, with the mouse, on the map or by finger: they run. */
const twice = (ids: string[], p: V3, id = ''): true | undefined => {
  const was = before, who = ids.join(), at = performance.now(), yes = at - was.at < 400 && was.who === who && was.id === id && (!!id || Math.hypot(p[0] - was.p[0], p[2] - was.p[2]) < 2.5);
  before = { at, who, id, p }; return yes || undefined;
};
/** Sends whoever is selected, or moves the flag of the selected barracks. Soldiers in formation go in formation. With `then` they first finish what they were told before. */
export const march = (p: V3, drill?: Partial<Drill>, fight?: true, then?: true) => { const ids = squadOf(G()), hall = hallOf(G()), [x, y, z] = p, run = ids.length ? twice(ids, p) : undefined; if (ids.length ? marchInForm(ids, p, drill, fight, then, run) || order({ type: 'move', ids, x, y, z, ...(fight && { fight }), ...(then && { then }), ...(run && { run }) }) : hall && order({ type: 'flag', id: hall, x, y, z })) { player.sent = { p, ok: null, text: '', at: performance.now() }; if (ids.length) answer(ids.length > 1 ? 'together' : 'go', ids[0]); } };
/** Those among the selected who still have their barrel of powder. */
export const kegs = (g: Pick<Game, 'phase' | 'sid' | 'rec' | 'sel' | 'squad'>): string[] => { const r = g.rec; return r ? squadOf(g).filter(i => { const b = i.startsWith('demolitionist') && r.bodies.find(b => b?.id === i); return b && loadAt(r, b.slot, player.cursor).laden; }) : []; };
/** Sends them to blow somebody or something up. */
export const blowUp = (id: string, ids = kegs(G()), then?: true) => { const g = G(); if (!ids.length || !order({ type: 'blast', ids, id, ...(then && { then }) })) return false; answer('keg', ids[0]); g.say(`${ids.length > 1 ? `${ids.length} barrels` : 'The barrel'} for ${label(id)}`); return true; };
/** Sends whoever is selected at one raider or engine. A barrel goes along only when nobody but demolitionists is selected, or when the target is worth one. */
export function strikeAt(id: string, then?: true): boolean {
  const g = G(), r = g.rec, b = r?.bodies.find(x => x?.id === id), ids = squadOf(g); if (!r || !b || !ids.length) return false;
  const laden = kegs(g), powder = laden.length === ids.length || b.kind === 'engine' || !!WORTH[b.type ?? ''] ? laden : [], rest = ids.filter(i => !laden.includes(i)), run = twice(ids, [0, 0, 0], id);
  const blown = powder.length > 0 && blowUp(id, powder, then), went = rest.length > 0 && order({ type: 'attack', ids: rest, id, ...(then && { then }), ...(run && { run }) }); if (!blown && !went) return false;
  const p = placeAt(r, b.slot, frameAt(r, player.cursor)); if (p) player.sent = { p, ok: null, text: '', at: performance.now(), foe: id }; if (went) answer(rest.length > 1 ? 'together' : 'go', rest[0]); return true;
}
/** Whoever is on the way runs, or walks again. */
export const hurry = () => { const ids = squadOf(G()); if (!ids.length) return G().say('Select soldiers first.'); if (order({ type: 'run', ids })) play('knock', .25, 0, 1.15); };
/** Stop, or hold the spot whoever comes near. */
export const stay = (hold = false) => { const ids = squadOf(G()); if (!ids.length) return G().say('Select soldiers first.'); if (order({ type: 'stay', ids, ...(hold && { hold: true as const }) })) { play('knock', .25, 0, hold ? .8 : .7); answer('ready', ids[0]); } };
/** Makes the next click an attack on the way there, or calls that off. */
export const charge = () => { const g = G(); if (!g.charging && !squadOf(g).length) return g.say('Select soldiers first.'); g.set({ charging: !g.charging, aiming: false, placing: false, tool: 'select' }); };
useGame.subscribe((s, p) => { if (s.charging && (s.sel !== p.sel || s.squad !== p.squad || s.aiming || s.tool !== 'select' || s.phase !== p.phase) && (s.aiming || s.tool !== 'select' || !squadOf(s).length)) s.set({ charging: false }); });
type Queue = { tick: number; ids: string[]; legs: Leg[] };
const queues = new WeakMap<Recording, { seen: number; list: Queue[] }>();
/** The orders one soldier has before them at that moment, the present one first. Only for those who were given orders with Shift. */
function queueOf(r: Recording, id: string, tick: number): Queue | undefined {
  let q = queues.get(r); if (!q || q.seen > r.events.length) queues.set(r, q = { seen: 0, list: [] });
  for (; q.seen < r.events.length; q.seen++) { const e = r.events[q.seen]; if (e.queue) q.list.push({ tick: e.tick, ...e.queue }); }
  return q.list.findLast(x => x.tick <= tick && x.ids.includes(id));
}
/** The last thing a soldier was told, up to that moment. Orders for later do not count until they are taken up. */
export function toldLast(r: Recording, id: string, tick: number) {
  const q = queueOf(r, id, tick);
  for (let i = r.commands.length - 1; i >= 0; i--) {
    const { cmd, tick: t } = r.commands[i]; if (t > tick) continue; if (q?.legs.length && q.tick >= t) return q.legs[0]; if (cmd.type === 'stance') return null;
    if ((cmd.type === 'move' || cmd.type === 'attack' || cmd.type === 'stay' || cmd.type === 'blast') && cmd.ids.includes(id) && (!('then' in cmd) || !q || q.tick < t)) return cmd;
  }
  return null;
}
/** What the selected soldiers will do after what they are at, each line of orders once. */
export const laterOf = (r: Recording, ids: string[], tick: number): Leg[][] => [...new Set(ids.map(i => queueOf(r, i, tick)))].flatMap(q => (q && q.legs.length > 1 ? [q.legs] : []));
/** Whom the selected soldiers are after. */
export const preyOf = (r: Recording, ids: string[], tick: number): string[] => [...new Set(ids.flatMap(i => { const c = toldLast(r, i, tick); return c && (c.type === 'attack' || c.type === 'blast') && c.id && !isDown(r, c.id, tick) ? [c.id] : []; }))];
/** Sends them to set the barrel down on a spot, whether anybody is there or not. */
export const placeKeg = (p: V3, then?: true) => { const g = G(), ids = kegs(g); if (!ids.length || !order({ type: 'blast', ids, id: null, at: p, ...(then && { then }) })) return false; player.sent = { p, ok: null, text: '', at: performance.now() }; answer('keg', ids[0]); return true; };
/** Waits for a press on the spot, or stops waiting. */
export const placing = () => { const g = G(); if (!g.placing && !kegs(g).length) return g.say('Select a demolitionist who still has his barrel first'); g.set({ placing: !g.placing, aiming: false, charging: false, tool: 'select' }); };
useGame.subscribe((s, p) => { if (s.placing && (s.sel !== p.sel || s.squad !== p.squad || s.aiming || s.tool !== 'select') && (s.aiming || s.tool !== 'select' || !kegs(s).length)) s.set({ placing: false }); });
// a soldier answers when picked, the whole group once when several are
useGame.subscribe((s, p) => { if (s.sel === p.sel || !s.sel) return; const ids = squadOf(s); if (ids.includes(s.sel)) answer(ids.length > 1 ? 'ready' : 'yes', s.sel); });

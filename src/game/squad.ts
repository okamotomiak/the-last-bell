// Soldiers under orders while a siege runs: who is selected, sending them somewhere, and ordering new ones at a barracks.
import type { UnitKind, V3 } from '../sim/model.ts';
import type { Ledger } from '../sim/village.ts';
import { play } from './sound.ts';
import { answer } from './voice.ts';
import { alive, type Recording } from './recording.ts';
import { modeOf, order, player, useGame } from './store.ts';
import { isDown } from './story.ts';
import { label } from '../sim/model.ts';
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
export const MANY: Partial<Record<UnitKind, string>> = { archer: 'archers', guard: 'guards', mason: 'masons', crossbow: 'crossbows', knight: 'knights', pikeman: 'pikemen', griffinKnight: 'griffin knights', vanguard: 'vanguards', demolitionist: 'demolitionists' };
/** The barracks that is selected, if one is. Its flag goes wherever the next press lands. */
export const hallOf = (g: Pick<Game, 'sel' | 'ledger' | 'phase'>) => (g.phase === 'run' && g.sel?.startsWith('barracks-') && g.ledger?.sites[g.sel] ? g.sel : null);
/** Every barracks there is, the one with the shortest line first. */
export const halls = (L: Ledger) => Object.keys(L.sites).filter(i => i.startsWith('barracks-')).sort((a, b) => Number(L.sites[b].done >= 1) - Number(L.sites[a].done >= 1) || (L.sites[a].queue?.length ?? 0) - (L.sites[b].queue?.length ?? 0));
/** Orders a soldier at the selected barracks, or at the one with the shortest line. */
export const train = (kind: UnitKind) => { const g = G(), id = hallOf(g) ?? (g.ledger && halls(g.ledger)[0]); if (!id) return g.say('Build a barracks first'); if (order({ type: 'train', id, kind })) play('knock', 0.3); };
/** Sends whoever is selected, or moves the flag of the selected barracks. Soldiers in formation go in formation. */
export const march = (p: V3, drill?: Partial<Drill>) => { const ids = squadOf(G()), hall = hallOf(G()), [x, y, z] = p; if (ids.length ? marchInForm(ids, p, drill) || order({ type: 'move', ids, x, y, z }) : hall && order({ type: 'flag', id: hall, x, y, z })) { player.sent = { p, ok: null, text: '', at: performance.now() }; if (ids.length) answer(ids.length > 1 ? 'together' : 'go', ids[0]); } };
/** Those among the selected who still have their barrel of powder. */
export const kegs = (g: Pick<Game, 'phase' | 'sid' | 'rec' | 'sel' | 'squad'>): string[] => { const r = g.rec; return r ? squadOf(g).filter(i => { const b = i.startsWith('demolitionist') && r.bodies.find(b => b?.id === i); return b && loadAt(r, b.slot, player.cursor).laden; }) : []; };
/** Sends them to blow somebody or something up. */
export const blowUp = (id: string) => { const g = G(), ids = kegs(g); if (!ids.length || !order({ type: 'blast', ids, id })) return false; answer('keg', ids[0]); g.say(`${ids.length > 1 ? `${ids.length} barrels` : 'The barrel'} for ${label(id)}`); return true; };
/** Sends them to set the barrel down on a spot, whether anybody is there or not. */
export const placeKeg = (p: V3) => { const g = G(), ids = kegs(g); g.set({ placing: false }); if (!ids.length || !order({ type: 'blast', ids, id: null, at: p })) return false; player.sent = { p, ok: null, text: '', at: performance.now() }; answer('keg', ids[0]); return true; };
/** Waits for a press on the spot, or stops waiting. */
export const placing = () => { const g = G(); if (!g.placing && !kegs(g).length) return g.say('Select a demolitionist who still has his barrel first'); g.set({ placing: !g.placing, aiming: false, tool: 'select' }); };
useGame.subscribe((s, p) => { if (s.placing && (s.sel !== p.sel || s.squad !== p.squad || s.aiming || s.tool !== 'select') && (s.aiming || s.tool !== 'select' || !kegs(s).length)) s.set({ placing: false }); });
// a soldier answers when picked, the whole group once when several are
useGame.subscribe((s, p) => { if (s.sel === p.sel || !s.sel) return; const ids = squadOf(s); if (ids.includes(s.sel)) answer(ids.length > 1 ? 'ready' : 'yes', s.sel); });

'use client';
// What buttons and keys do. Both call these, so touch, mouse and keyboard always behave the same.
import { SAMPLE, type Command } from '../sim/tune.ts';
import type { V3 } from '../sim/model.ts';
import { SCENARIOS } from '../sim/scenarios.ts';
import { applyGhost, isPlacing, removePiece, turned } from './editing.ts';
import { headTick } from './recording.ts';
import { FIXED, modeOf, open4work, order, player, useGame } from './store.ts';
import { isDown, isFoe, ordersFor } from './story.ts';

const G = () => useGame.getState();
const change = (by: { yaw?: number; roll?: number; lift?: number }) => {
  const g = G(), m = g.phase === 'build' && g.tool === 'select' && g.sel ? turned(g.sel, by, g.bp, g.scenario()) : null; if (!m) return false;
  if (m.error) g.say(m.error); else g.edit(applyGhost(m, g.scenario())); return true;
};
export const turn = (d = G().tool === 'select' ? 90 : 45) => { const g = G(); if (!change({ yaw: d })) g.set({ yaw: (g.yaw + d + 360) % 360 }); };
export const raise = (d: number) => { const g = G(); if (!change({ lift: d })) g.set({ lift: Math.max(0, +(g.lift + d).toFixed(2)) }); };
export const tilt = (d = 15) => { const g = G(); if (!change({ roll: d })) g.set({ roll: ((g.roll ?? (g.tool === 'brace' ? 45 : 0)) + d + 360) % 360 }); };
export const remove = () => { const g = G(); if (!g.sel) return; if (g.phase === 'run' && open4work(g)) { order({ type: 'sell', id: g.sel }); return g.set({ sel: null }); } if (g.sel.startsWith('rubble-')) return g.clear(g.sel); g.edit(removePiece(g.sel, g.scenario())); g.set({ sel: null }); };
export const duplicate = () => { const g = G(), p = g.bp.pieces.find(x => x.id === g.sel), u = g.bp.units?.find(x => x.id === g.sel); if (p?.fixed) g.say(FIXED); else if (p) g.set({ tool: p.kind, yaw: p.yaw, roll: p.roll ?? null, lift: 0, sel: null }); else if (u) g.set({ tool: u.kind, yaw: u.yaw, lift: 0, sel: null }); };
export const pickTool = (tool: ReturnType<typeof G>['tool']) => {
  const g = G(), closeBrief = isPlacing(tool) && modeOf(g.sid) === 'challenge';
  g.set({ tool, sel: tool === 'select' ? g.sel : null, lift: 0, roll: null, panel: closeBrief ? false : g.panel });
  if (isPlacing(tool)) g.meet(tool);
};
export const reset = () => { const g = G(), m = modeOf(g.sid), to = SCENARIOS[m === 'simulator' ? 'sandbox' : g.sid]?.starter; if (to) { g.edit(() => to); g.set({ sel: null }); } };
export const clearYard = () => { const g = G(); g.edit(b => ({ ...b, pieces: b.pieces.filter(p => p.fixed), units: [], fastenings: b.pieces.some(p => p.fixed) ? b.fastenings : [] })); g.set({ sel: null }); };

export const seek = (tick: number, focus?: V3) => { const r = G().rec; if (!r) return; player.cursor = Math.max(r.frames[0]?.tick ?? 0, Math.min(tick, headTick(r))); player.jumped++; if (focus) player.focus = focus; window.dispatchEvent(new Event('lb-tick')); };
/** Half a second before something happened, with the camera on it. */
export const jump = (e: { tick: number; id: string; pos: V3 }) => { const g = G(); g.set({ sel: e.id === 'bell' ? null : e.id, playing: false, cinema: false, ...(g.coach === 4 ? { coach: 5 } : {}) }); seek(e.tick - 30, e.pos); };
export const toggle = () => { const g = G(), r = g.rec; if (!g.playing && r?.ended && player.cursor >= headTick(r) - 1) seek(0); g.set({ playing: !g.playing }); };
export const step = (d: number) => { G().set({ playing: false }); seek(Math.round(player.cursor / SAMPLE) * SAMPLE + d * SAMPLE); };
export const again = () => { G().build(); G().start(); };

/** Which orders make sense right now. */
export const canOrder = () => { const g = G(), L = g.ledger, o = ordersFor(L ? g.bp : g.rec!.blueprint); return { ...o, fire: o.fire && (!L || L.known.includes('oil')) }; };
/** Order buttons by number, as shown on them. */
export const command = (n: number) => {
  const g = G(), r = g.rec, o = g.orders; if (g.phase !== 'run' || !r || r.result) return; const can = canOrder(), go = (c: Command) => order(c);
  if (n === 1 && can.target) { if (o.target && o.target !== g.sel && isFoe(r, g.sel)) go({ type: 'target', id: g.sel }); else if (o.target && !isDown(r, o.target, player.cursor)) go({ type: 'target', id: null }); else if (!g.aiming && isFoe(r, g.sel)) go({ type: 'target', id: g.sel }); else g.set({ aiming: !g.aiming, sel: null, tool: 'select' }); }
  if (n === 2 && can.stance) go({ type: 'stance', stance: o.stance === 'hold' ? 'back' : 'hold' });
  if (n === 3 && can.sally) go({ type: 'sally', on: !o.sally });
  if (n === 4 && can.fire) go({ type: 'fire', on: !o.fire });
  if (n === 5 && can.gates.length) go({ type: 'gate', id: null, open: o.open.length < can.gates.length });
};
export function exportJson() {
  const g = G(), m = modeOf(g.sid), a = document.createElement('a'), what = m === 'survival' ? g.sv : m === 'challenge' ? g.bp : { ...g.bp, siege: g.siege, mode: m };
  a.href = URL.createObjectURL(new Blob([JSON.stringify(what, null, 1)], { type: 'application/json' })); a.download = `last-bell-${g.sid}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function importFile(f: File | undefined) { if (!f) return; if (f.size > 4e6) return G().say('That file is too large to be a design.'); await G().importJson(await f.text()); }

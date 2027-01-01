'use client';
import { load, saved } from './storage.ts';
import { PLAY } from './playLog.ts';
import { canSally, isRaiderKind } from '../sim/roster.ts';
// What buttons and keys do. Both call these, so touch, mouse and keyboard always behave the same.
import { SAMPLE, type Command } from '../sim/tune.ts';
import { isBow, isTrap, type UnitKind, type V3 } from '../sim/model.ts';
import { isBuild } from '../sim/fortifications.ts';
import { SCENARIOS } from '../sim/scenarios.ts';
import { attached, applyGhost, isPieceTool, isPlacing, removePiece, type Tool } from './editing.ts';
import { chosen, copyBrush, group, grouped, isPerson, pickedToo, removeAll, similar, turnedAll, ungroup } from './groups.ts';
import { alive, frameAt, headTick, placeAt } from './recording.ts';
import { FIXED, camOf, coarse, modeOf, open4work, order, player, useGame, type Cam } from './store.ts';
import { highlights } from './view/director.ts';
import { live } from './view/live.ts';
import { starOf } from './view/operator.ts';
import { nextStar } from './view/soldier.ts';
import { call, clearSpeech, cueOfOrder } from './voice.ts';
import { ARMS, HELP, priceText, short } from '../sim/village.ts';
import { train } from './squad.ts';
import { linkTo } from './share.ts';
import { shootFilm, type Shoot } from './studio.ts';
import { findCollapse } from './view/cinema.ts';
import { foesToWatch, isDown, isFoe, marksOf, nextWave, ordersFor } from './story.ts';

const G = () => useGame.getState(), isUnit = (t: string): t is UnitKind => t in ARMS;
const change = (by: { yaw?: number; roll?: number; lift?: number }) => {
  const g = G(), m = g.phase === 'build' && g.tool === 'select' && g.sel ? turnedAll(chosen(g), by, g.bp, g.scenario())?.[0] : null; if (!m) return false;
  if (m.error) g.say(m.error); else g.edit(applyGhost(m, g.scenario()), by.lift ? `lift:${g.sel}` : undefined); return true;
};
/** The same step before and after a piece is put down. */
export const turn = (d = 45) => { const g = G(); if (g.tool === 'platform') d = Math.sign(d) * 90; if (!change({ yaw: d })) g.set({ yaw: (g.yaw + d + 360) % 360 }); };
/** True when there is something in hand or selected that can hang higher or lower. */
export const liftable = () => { const g = G(), p = g.phase === 'build' && g.tool === 'select' ? g.bp.pieces.find(x => x.id === g.sel) : null, k = p?.kind ?? g.tool, all = p ? chosen(g) : []; return all.length > 1 ? !g.bp.pieces.some(q => all.includes(q.id) && (q.fixed || q.tree || q.sling || q.cargo || q.mounted)) : p ? !p.fixed && !p.tree && !attached(p.id,g.bp) && !isTrap(p.kind) : k === 'arch' || isBuild(k) || (isPieceTool(k) && !isTrap(k)); };
export const raise = (d: number) => { const g = G(); if (liftable() && !change({ lift: d })) g.set({ lift: g.lift < 0 ? (d > 0 ? 0 : -1) : g.lift === 0 && d < 0 ? -1 : Math.max(0, +(g.lift + d).toFixed(2)) }); }; // lowering from the bottom goes under, -1 stands for that
export const tilt = (d = 15) => { const g = G(); if (!change({ roll: d })) g.set({ roll: ((g.roll ?? (g.tool === 'brace' ? 45 : 0)) + d + 360) % 360 }); };
export const remove = () => { const g = G(); if (!g.sel) return; if (g.phase === 'run' && open4work(g)) { order({ type: 'sell', id: g.sel }); return g.set({ sel: null }); } if (g.sel.startsWith('rubble-')) return g.clear(g.sel); const all = chosen(g); g.edit(all.length > 1 ? removeAll(all, g.scenario()) : removePiece(g.sel, g.scenario())); g.set({ sel: null }); };
/** Adds pieces or people to the selection. One that is in already goes out, with its group. */
export const pickToo = (...ids: string[]) => { const g = G(), now = pickedToo(g, ids); if (now) g.set(now); };
let tapped = { id: '', at: 0 };
/** A click that adds to the selection. The second one in a row brings in everything similar. */
export const pickMore = (id: string) => {
  const g = G(), now = performance.now(), twice = tapped.id === id && now - tapped.at < 400; tapped = { id, at: twice ? 0 : now };
  if (!twice) return pickToo(id); const has = chosen(g); pickToo(...similar(id, g.bp).filter(i => !has.includes(i)));
};
/** Makes one group of what is selected, or takes that group apart. */
export const regroup = () => {
  const g = G(), all = g.phase === 'build' && g.tool === 'select' ? chosen(g) : []; if (all.some(i => isPerson(i, g.bp))) return g.say('Only pieces can be grouped here. Selected people already move together.'); if (all.length < 2) return g.say(coarse() ? 'Select two or more pieces first. Hold, then drag a box around them.' : 'Select two or more pieces first. Hold Shift and click to add one.');
  if (grouped(all, g.bp)) { g.edit(ungroup(all)); g.set({ squad: [] }); } else g.edit(group(all));
};
// Letting go of the selection lets go of all of it.
useGame.subscribe((s, p) => { if (!s.sel && p.sel && (s.squad.length || s.adding)) s.set({ squad: [], adding: false }); });
/** Takes another of this one in hand. */
export const copy = (id: string | null) => {
  const g = G(), p = g.bp.pieces.find(x => x.id === id), u = g.bp.units?.find(x => x.id === id);
  if (p?.fixed) return g.say(FIXED);
  if (p?.tree) return g.say('Trees can’t be copied. Use a post.');
  if (p) {
    const brush = copyBrush(p, chosen({ ...g, sel: p.id }), g.bp, g.wall);
    if (typeof brush === 'string') return g.say(brush);
    g.set({ ...brush, lift: 0, sel: null });
  } else if (u && g.ledger && !isRaiderKind(u.kind)) train(u.kind);
  else if (u) g.set({ tool: u.kind, yaw: u.yaw, lift: 0, sel: null });
};
export const duplicate = () => copy(G().sel);
let last: Tool | null = null;
useGame.subscribe(g => {
  if (isPlacing(g.tool)) last = g.tool;
});
/** The piece or person that was in hand most recently. */
export const lastUsed = () => last;
export const pickTool = (tool: ReturnType<typeof G>['tool']) => {
  const g = G(), L = g.phase === 'run' && g.ledger; if (L && isUnit(tool)) return train(tool); // in the Long Siege they come from a barracks
  const closeBrief = isPlacing(tool) && modeOf(g.sid) === 'challenge';
  g.set({ ...((g.wall.plan || g.wall.shape) && { wall: { ...g.wall, plan: undefined, shape: undefined } }), tool, sel: tool === 'select' ? g.sel : null, lift: 0, roll: null, panel: closeBrief ? false : g.panel });
  // Plans share a placement slot with the log rack. Show the plan’s own tip.
  if (tool === 'logroll') g.set({ news: null });
  else if (isPlacing(tool)) g.meet(tool);
};
export const reset = () => { const g = G(), m = modeOf(g.sid), to = m === 'sandbox' || m === 'simulator' ? g.scenario().starter : SCENARIOS[g.sid]?.starter; if (to) { g.edit(() => to); g.set({ sel: null }); } };
export const clearYard = () => { const g = G(); g.edit(b => ({ ...b, pieces: b.pieces.filter(p => p.fixed), units: [], fastenings: b.pieces.some(p => p.fixed) ? b.fastenings : [] })); g.set({ sel: null }); };

export const seek = (tick: number, focus?: V3) => { const r = G().rec; if (!r) return; clearSpeech(); player.cursor = Math.max(r.frames[0]?.tick ?? 0, Math.min(tick, headTick(r))); player.jumped++; player.focus = focus ?? null; window.dispatchEvent(new Event('lb-tick')); };
/** Half a second before something happened, with the camera on it. */
export const jump = (e: { tick: number; id: string; pos: V3 }) => { const g = G(); g.set({ sel: e.id === 'bell' ? null : e.id, playing: false, cinema: false, cam: 'free', reel: null }); g.done('jump'); seek(e.tick - 30, e.pos); };
/** To the next or the previous big event of a replay. */
export const leap = (d: 1 | -1) => { const r = G().rec, at = player.cursor + 30; if (!r) return; const list = marksOf(r), e = d > 0 ? list.find(x => x.tick > at + 1) : list.findLast(x => x.tick < at - 1); if (e) jump(e); };
export const look = (pos: V3) => { G().set({ cinema: false, cam: 'free', reel: null }); player.focus = pos; };
/** Selects the next raider or engine that matters and looks at it. */
let watched = '';
export const nextThreat = () => {
  const g = G(), r = g.rec; if (!r) return; const ids = foesToWatch(r, player.cursor), id = ids[(ids.indexOf(watched) + 1) % ids.length]; if (!id) return g.say('No raiders in the yard.');
  const b = r.bodies.find(x => x?.id === id), p = b && placeAt(r, b.slot, frameAt(r, player.cursor)); watched = id;
  if (['follow', 'eyes'].includes(camOf(g)) && b?.kind === 'unit') return g.set({ star: id, ...(g.sel ? { sel: id } : {}) });
  if (g.tool === 'select') g.set({ sel: id });
  if (p) {
    look(p);
    if (g.tool === 'select' && b.kind === 'unit') player.focus = { id, slot: b.slot };
  }
};
/** Hands the camera to the game, or takes it back when the game has it like that already. */
export const shoot = (to: Cam) => {
  const g = G(), r = g.rec, now = camOf(g), cam = now === to ? 'free' : to; if (cam === 'free') return g.set({ cam, reel: null }); if (!r?.frames.length || g.phase === 'build') return;
  if (cam === 'movie') { if (g.phase === 'review') { if (player.cursor >= headTick(r) - 1) seek(0); g.set({ playing: true }); } return g.set({ cinema: false, cam, reel: null, tool: 'select' }); }
  const star = now === 'follow' || now === 'eyes' ? g.star : starOf(r, g.sel, player.cursor); if (!star) return g.say('Nobody is in the yard to follow.');
  g.set({ cinema: false, cam, star, reel: null });
};
/** Behind one soldier, then through their eyes, then back to the player. */
export const followOn = () => { const now = camOf(G()); shoot(now === 'follow' ? 'eyes' : now === 'eyes' ? 'free' : 'follow'); };
/** On to the next soldier, or to whoever just killed this one. */
export const hop = (back = false) => {
  const g = G(), r = g.rec, now = camOf(g); if (now !== 'follow' && now !== 'eyes') return shoot('follow'); if (!r) return;
  const id = nextStar(r, g.star, player.cursor, back); if (id) g.set({ star: id, ...(g.sel ? { sel: id } : {}) });
};
/** Films something that runs by itself in the yard and hands over the file. */
async function makeFilm(shot: Shoot, over: () => boolean, done: string) {
  G().set({ filming: true, filmed: 0 });
  try { const f = await shootFilm(shot, over); if (f) { download(f, f.name); G().say(done); } else G().say('The film was not saved.'); } catch (e) { console.warn('No film', e); G().say('The film could not be saved.'); } finally { G().set({ filming: false }); }
}
/** Shows the best of the battle as a short film, and saves it as a video when asked to. Afterwards everything is as it was. */
export function playReel(save = false) {
  const g = G(), r = g.rec; if (!r || g.filming) return; const reel = highlights(r); if (!reel.length) return g.say('Too little happened for a film.');
  const at = player.cursor, { sel, speed, panel } = g; let over = false;
  g.set({ cinema: false, cam: 'movie', reel, sel: null, tool: 'select', speed: 1, playing: !save, filming: save }); seek(reel[0].from);
  const back = () => { const s = G(); if (s.rec === r && s.phase === 'review') { s.set({ playing: false, cam: 'free', sel, speed, panel }); seek(at); } };
  const off = useGame.subscribe(s => { if (s.reel === reel) return; off(); live.reelDone = null; if (!save) back(); });
  live.reelDone = () => { over = true; G().set({ cam: 'free', reel: null }); }; if (!save) return;
  const long = reel.reduce((n, c) => n + c.to - c.from, 0), done = () => { let n = 0; for (const c of reel) n += Math.max(0, Math.min(player.cursor, c.to) - c.from); return n / long; };
  void makeFilm({ name: 'highlights', width: 1920, height: 804, peeks: reel.map(c => c.from), begin: () => { seek(reel[0].from); G().set({ playing: true }); }, running: () => G().reel === reel && camOf(G()) === 'movie', progress: done, great: reel.find(c => c.hero)?.hero ?? null }, () => over, 'Highlights saved to your downloads.').finally(back);
}
export const SPEEDS = [0.25, 1, 2, 4];
/** Runs fast to just before the next raiders come, or stops doing that. */
export const rush = () => { const g = G(), t = g.rec && nextWave(g.rec, player.cursor, g.ledger); if (g.rush !== null || !t) return g.set({ rush: null }); g.set({ rush: t, playing: true }); };
export const faster = (d: 1 | -1) => { const g = G(), i = SPEEDS.indexOf(g.speed); g.set({ speed: SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, (i < 0 ? 1 : i) + d))] }); };
export const toggle = () => { const g = G(), r = g.rec; if (g.filming) return; if (g.playing && g.phase === 'run') g.done('pause'); if (!g.playing && r?.ended && player.cursor >= headTick(r) - 1) seek(0); g.set({ playing: !g.playing }); };
export const step = (d: number) => { G().set({ playing: false }); seek(Math.round(player.cursor / SAMPLE) * SAMPLE + d * SAMPLE); };
export const again = () => { G().build(); G().start(); };

/** Which orders make sense right now. */
export const canOrder = () => {
  const g = G(), L = g.ledger, r = g.rec!, o = ordersFor(L ? g.bp : r.blueprint);
  // Reinforcements can arrive even if the starting lineup had no archers.
  const bows = o.fire || r.bodies.some(b => b?.kind === 'unit' && b.side === 'home' && isBow(b.type));
  return { ...o, holdFire: bows, fire: bows && (!L || L.known.includes('oil')) };
};
/** Keep hotkeys and buttons in sync when the last eligible soldier falls. */
export function orderLimits() {
  const { rec, orders } = G(), c = player.cursor;
  if (!rec || c <= 0) return {};
  const able = rec.bodies.filter(b => b?.kind === 'unit' && !b.animal && b.side !== 'raid' && b.type !== 'villager' && alive(b, c) && !isDown(rec, b.id, c));
  const bows = able.some(b => isBow(b.type));
  return {
    2: !able.length ? 'No soldiers' : '',
    3: !orders.sally && !able.some(b => canSally(b.type)) ? 'No melee troops' : '',
    4: !orders.fire && !bows ? 'No bows' : '',
    8: !orders.holdFire && !bows ? 'No bows' : '',
  };
}
/** Help that can be sent for in this siege: how often still, or what stands in the way right now. */
export function helpers() {
  const { rec: r, ledger: L } = G(), c = player.cursor;
  return (['horn', 'eagle'] as const).flatMap((who, i) => {
    if (L) {
      if (!L.known.includes(HELP[who].needs)) return [];
      const wait = Math.ceil((L.called?.[who] ?? 0) - L.time), g = short(L.stock, HELP[who].price);
      return [{ who, i: 6 + i, state: priceText(HELP[who].price), reason: wait > 0 ? `Ready in ${wait} s` : g ? `Not enough ${g}` : '' }];
    }
    const all = r?.scenario.calls?.[who] ?? 0; if (!all) return [];
    const left = all - r!.events.filter(e => e.type === 'order' && e.other === who && e.tick <= c).length;
    return [{ who, i: 6 + i, state: `${left} left`, reason: left > 0 ? '' : 'Used' }];
  });
}
/** Order buttons by number, as shown on them. */
export const command = (n: number) => {
  const g = G(), r = g.rec, o = g.orders; if (g.phase !== 'run' || !r || r.result) return; const can = canOrder(), go = (c: Command) => { const say = order(c) && cueOfOrder(c); if (say) call(say); };
  if ((n === 2 || n === 3 || n === 4 || n === 8) && orderLimits()[n]) return;
  if (n === 1 && can.target) { if (o.target && o.target !== g.sel && isFoe(r, g.sel)) go({ type: 'target', id: g.sel }); else if (o.target && !isDown(r, o.target, player.cursor)) go({ type: 'target', id: null }); else if (!g.aiming && isFoe(r, g.sel)) go({ type: 'target', id: g.sel }); else g.set({ aiming: !g.aiming, sel: null, tool: 'select' }); }
  if (n === 2 && can.stance) go({ type: 'stance', stance: o.stance === 'hold' ? 'back' : 'hold' });
  if (n === 3 && can.sally) go({ type: 'sally', on: !o.sally });
  if (n === 4 && can.fire) go({ type: 'fire', on: !o.fire });
  if (n === 8 && can.holdFire) go({ type: 'holdFire', on: !o.holdFire });
  if (n === 6 || n === 7) { const h = helpers().find(h => h.i === n); if (h && !h.reason) order({ type: 'summon', who: h.who }); }
  if (n === 5 && can.gates.length) go({ type: 'gate', id: null, open: can.gates.some(id=>!o.open.includes(id)) });
};
const design = () => { const g = G(), m = modeOf(g.sid); return m === 'survival' ? g.sv : m === 'challenge' ? g.bp : { ...g.bp, siege: g.siege, mode: m }; };
function download(b: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
export const exportJson = () => download(new Blob([JSON.stringify(design(), null, 1)], { type: 'application/json' }), `last-bell-${G().sid}.json`);
/** Every battle fought so far in one file, for whoever balances the game. */
export async function exportPlays() {
  const keys = (await saved()).filter(k => k.startsWith(PLAY)); if (!keys.length) return G().say('No battles in the play log yet');
  const parts: BlobPart[] = []; for (const k of keys) { const x = await load(k); if (x) parts.push(JSON.stringify(x) + '\n'); }
  download(new Blob(parts, { type: 'application/json' }), 'last-bell-play-log.jsonl');
}
/** Puts a link that holds this castle on the clipboard, or opens the share sheet where there is no clipboard. */
export async function copyLink() {
  try { const url = await linkTo(JSON.stringify(design())); if (navigator.clipboard) { await navigator.clipboard.writeText(url); G().say('Link copied. Whoever opens it gets a copy of this castle.'); } else await navigator.share({ url }); }
  catch (e) { if ((e as Error).name !== 'AbortError') G().say('The link could not be copied. Export saves the castle as a file.'); }
}
/** Plays the film of the biggest collapse and saves it as a video when it ends. */
export function saveFilm() {
  const g = G(), r = g.rec; if (!r || g.filming) return; const c = findCollapse(r); let over = false, begun = false; g.set({ sel: null });
  live.reelDone = () => { over = true; };
  void makeFilm({ name: 'collapse', width: 1920, height: 1080, peeks: [c.fromTick], begin: () => { begun = true; G().set({ cinema: true }); seek(c.fromTick); G().set({ playing: true }); }, running: () => !over && (!begun || G().cinema) && G().rec === r && G().phase === 'review' && G().filming, progress: () => Math.max(0, (player.cursor - c.fromTick) / (c.toTick - c.fromTick)), great: null }, () => over, 'Film saved to your downloads.').finally(() => { live.reelDone = null; G().set({ cinema: false, playing: false }); });
}
export async function importFile(f: File | undefined) { if (!f) return; if (f.size > 4e6) return G().say('That file is too large to be a design.'); await G().importJson(await f.text()); }

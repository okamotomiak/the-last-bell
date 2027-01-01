// Which achievements a wave earned, and when. Pure.
import { isBow, isTrap, SPEC } from '../sim/model.ts';
import { FEATS, type FeatId, type Feats } from '../sim/feats.ts';
import { large } from '../sim/morale.ts';
import type { SurvivalState } from '../sim/survival.ts';
import { HZ } from '../sim/tune.ts';
import { rootId, type Recording } from './recording.ts';
import { trapRead } from './trapRead.ts';

/** `history` ends with this wave once it has been booked. Without it only what happens during the fight is read. */
export function earned(r: Recording, history?: SurvivalState['history']): Map<FeatId, number> {
  const out = new Map<FeatId, number>(), got = (id: FeatId, tick: number) => { if (!out.has(id)) out.set(id, tick); }, end = r.result?.tick ?? Infinity, { whose } = trapRead(r);
  const raid = new Map(r.bodies.filter(b => b?.side === 'raid').map(b => [b.id, b])), pieces = new Map(r.blueprint.pieces.map(p => [p.id, p])), men = new Set(r.blueprint.units.map(u => u.id));
  const downs = new Map<string, number[]>(), seen = new Set<string>(); let trapped = 0, drowned = 0, rung = false;
  for (const e of r.events) {
    if (e.tick > end) break;
    if (e.type === 'capture-start') rung = true;
    if (e.infernal === 'cut') got('chain', e.tick);
    if (e.infernal === 'spill' && /^The belfry broke and/.test(e.observed)) got('belfry', e.tick);
    const foe = raid.get(e.id); if (!foe || (e.type !== 'down' && e.type !== 'wrecked') || seen.has(e.id)) continue; seen.add(e.id);
    const by = e.other ?? '', trap = whose(by), piece = pieces.get(rootId(by)), engine = !trap && piece && !isTrap(piece.kind) && SPEC[piece.kind].mat === 'engine';
    if (e.type === 'wrecked') { if (trap) got('trapEngine', e.tick); continue; }
    if (foe.type === 'captain') got('captain', e.tick); if (foe.type === 'pitLord') got('pitLord', e.tick);
    if (by === 'water' || e.inferred?.startsWith('Swept into the water')) { if (++drowned === 5) got('drown', e.tick); }
    if (trap) { trapped++; if (large({ type: foe.type ?? '' })) got('trapBig', e.tick); }
    const key = trap ?? (engine ? piece.id : men.has(by) ? by : null); if (!key) continue;
    const t = downs.get(key) ?? []; t.push(e.tick); downs.set(key, t); const n = t.length;
    if (trap) { if (n === 5) got('trap5', e.tick); if (n === 10) got('trap10', e.tick); if (n === 20) got('trap20', e.tick); }
    else if (engine) { if (n === 5) got('engine5', e.tick); if (n === 10) got('engine10', e.tick); }
    else { if (n === 5) got('hero5', e.tick); if (n === 10) got('hero10', e.tick); }
    if ((trap || engine) && n > 2 && e.tick - t[n - 3] <= 2 * HZ) got('blow', e.tick);
  }
  const h = history?.at(-1); if (!r.result?.won || !h?.won || h.wave !== r.scenario.survivalWave) return out;
  if (rung) got('thread', end);
  if (h.wave >= 5) {
    if (trapped >= 10 && trapped * 2 >= h.down) got('trapHalf', end);
    if (!r.blueprint.units.some(u => isBow(u.kind))) got('noBow', end);
    if (h.fell === 0) got('unhurt', end);
    if (h.wave === 5 && history!.every(x => x.fell === 0)) got('company', end);
  }
  if (h.wave >= 8 && h.fell === 0 && h.lost === 0) got('untouched', end);
  return out;
}
/** What this wave added to a siege, in the order it happened. */
export const fresh = (r: Recording, sv: { feats?: Feats; history: SurvivalState['history'] }) => {
  const wave = r.scenario.survivalWave ?? 0;
  return [...earned(r, sv.history)].filter(([id]) => !(sv.feats?.[id]! < wave)).sort((a, b) => a[1] - b[1]).map(([id, tick]) => ({ feat: FEATS.find(f => f.id === id)!, tick }));
};

'use client';
import { rosterLabel } from '../names.ts';
// Everything in the yard as a list, so a castle can be played without pointing at it.
import { useEffect, useRef, useState } from 'react';
import { SPEC, type V3 } from '../../sim/model.ts';
import { look } from '../actions.ts';
import { toYard } from '../keys.ts';
import { alive, frameAt, placeAt } from '../recording.ts';
import { canMove, choose, hallOf, march, soldiers, squadOf } from '../squad.ts';
import { player, useGame } from '../store.ts';
import { isDown } from '../story.ts';

interface Row { id: string; nameId?: string; p: V3; group: string }
/** Where things are right now. A piece is given by its top, since that is where somebody would stand. */
function rows(): Row[] {
  const g = useGame.getState(), r = g.phase === 'build' ? null : g.rec, bell = g.scenario().bell, out: Row[] = [{ id: 'bell', p: [bell[0], bell[1], bell[2]], group: 'Castle' }], half = (k: keyof typeof SPEC) => SPEC[k].size[1] / 2;
  if (!r) return [...g.bp.units.map((u): Row => ({ id: u.id, nameId: u.nameId, p: [u.x, u.y, u.z], group: 'Your people' })), ...g.bp.pieces.map((p): Row => ({ id: p.id, p: [p.x, p.y + half(p.kind), p.z], group: 'Castle' })), ...g.bp.rubble.map((q): Row => ({ id: q.id, p: q.p, group: 'Rubble' })), ...out];
  const f = frameAt(r, player.cursor), mine = new Set(soldiers(r).map(b => b.id)); for (const b of r.bodies) {
    if (!b || b.parent || !alive(b, player.cursor) || isDown(r, b.id, player.cursor) || !['unit', 'engine', 'building'].includes(b.kind) && !Object.hasOwn(SPEC, b.type ?? '')) continue; const p = placeAt(r, b.slot, f); if (!p) continue;
    out.push({ id: b.id, nameId: b.nameId, p: b.kind === 'unit' ? p : [p[0], p[1] + b.dims[1] / 2, p[2]], group: b.side === 'raid' ? 'Raiders' : b.kind === 'unit' ? (mine.has(b.id) ? 'Your soldiers' : 'Your people') : 'Castle' });
  } return out;
}
const ORDER = ['Raiders', 'Your soldiers', 'Your people', 'Castle', 'Rubble'];
/** Filled each time its menu opens. Moving through the list looks at things, Enter selects one. */
export function Choose() {
  const box = useRef<HTMLDivElement>(null), [list, setList] = useState<Row[]>([]), [at, setAt] = useState(''), go = useGame(g => canMove(g) && (squadOf(g).length > 0 || !!hallOf(g))), row = list.find(x => x.id === at);
  useEffect(() => { const d = box.current?.closest('details'); if (!d) return; const fill = () => { if (d.open) setList(rows()); else { setList([]); setAt(''); } }; d.addEventListener('toggle', fill); return () => d.removeEventListener('toggle', fill); }, []);
  const shut = () => { const d = box.current?.closest('details'); if (d) d.open = false; setList([]); setAt(''); toYard(); };
  const pick = () => { if (!row) return; const g = useGame.getState(); if (row.group === 'Your soldiers' && canMove(g)) choose([row.id]); else g.set({ sel: row.id, squad: [], tool: 'select' }); shut(); }, send = () => { if (row) { march(row.p); shut(); } };
  return <div ref={box} className="choose"><label>In the yard
    <select size={5} value={at} onChange={e => { const x = list.find(q => q.id === e.target.value); setAt(e.target.value); if (x) look(x.p); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); pick(); } }} onDoubleClick={pick}>{ORDER.map(k => [k, list.filter(x => x.group === k)] as const).filter(([, l]) => l.length).map(([k, l]) => <optgroup key={k} label={k}>{l.map(x => <option key={x.id} value={x.id}>{rosterLabel(x)}</option>)}</optgroup>)}</select></label>
    <div className="row2"><button type="button" className="btn" disabled={!row} onClick={pick}>Select</button>{go && <button type="button" className="btn" disabled={!row} onClick={send}>{row ? 'Send there' : 'Pick a destination'}</button>}</div></div>;
}

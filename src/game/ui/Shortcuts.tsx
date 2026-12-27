'use client';
// The list of keys, with the ones for what is happening now on top, and the way to change them.
import { useState, type KeyboardEvent } from 'react';
import { FIXED, KEYS, clash, hint, keysOf, nameOf, pressed, shown, type Key, type Page, type Where } from '../keys.ts';
import { modeOf, useGame } from '../store.ts';
import { Check, usePick } from './bits.tsx';

/** What is in use right now comes first and open, the rest is a press away. */
const order = (): { now: Page[]; rest: Page[]; here?: Where } => {
  const g = useGame.getState(), at = g.screen === 'guide' ? 'guide' : g.phase, now: Page[] = at === 'guide' ? ['Field guide'] : at === 'review' ? ['Replay'] : at === 'run' ? (modeOf(g.sid) === 'long' ? ['Siege', 'Build'] : ['Siege']) : ['Build'];
  if (at !== 'guide') now.push('Moving about'); return { now, here: g.screen !== 'play' ? undefined : at === 'build' ? 'build' : at === 'review' ? 'replay' : modeOf(g.sid) === 'long' ? 'long' : 'siege', rest: (['Build', 'Trap designer', 'Siege', 'Replay', 'Moving about', 'Field guide'] as Page[]).filter(p => !now.includes(p)) };
};
export function Shortcuts() {
  const { own, single, pref } = usePick('own', 'single', 'pref'), [edit, setEdit] = useState(false), [wait, setWait] = useState<string | null>(null), [bad, setBad] = useState(''), [{ now, rest, here }] = useState(order);
  const set = (id: string, key: string | null) => { const { [id]: _, ...more } = own; void _; pref({ own: key === null ? more : { ...more, [id]: key } }); setWait(null); setBad(''); };
  const press = (e: KeyboardEvent, k: Key) => {
    if (wait !== k.id) return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') { setWait(null); return setBad(''); } if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    const n = nameOf({ key: e.key, code: e.code, getModifierState: m => e.getModifierState(m as 'AltGraph') }), no = e.ctrlKey || e.metaKey ? 'One key only, without Ctrl or Cmd.' : clash(k.id, n, own); if (no) setBad(no); else set(k.id, n);
  };
  /** In a siege only the keys that do something in it. The rest of a page shows everything. */
  const page = (p: Page, w?: Where) => <dl className="keys">
    {KEYS.filter(k => k.page === p && (edit || !w || k.in.includes(w))).map(k => <div key={k.id}>
      <dt>{edit ? <><button type="button" className="btn" data-key={k.id} aria-label={`Change the key for: ${k.name}. Now ${hint(k.id, own) ?? 'none'}`} aria-pressed={wait === k.id} onKeyDown={e => press(e, k)} onKeyUp={e => { if (wait === k.id) e.preventDefault(); }} onBlur={() => { if (wait === k.id) { setWait(null); setBad(''); } }} onClick={e => { e.currentTarget.focus(); setWait(k.id); setBad(''); }}>{wait === k.id ? 'Press a key' : (hint(k.id, own) ?? 'None')}</button>{own[k.id] !== '' && <button type="button" className="btn" aria-label={`No key for: ${k.name}`} onClick={() => set(k.id, '')}>×</button>}{own[k.id] !== undefined && <button type="button" className="btn" onClick={() => set(k.id, null)}>Back</button>}</>
        : keysOf(k, own).filter(n => single || n.length > 1).map(n => <kbd key={n}>{pressed(k, n)}</kbd>)}{!edit && !keysOf(k, own).some(n => single || n.length > 1) && <span className="dim">None</span>}</dt>
      <dd>{k.name}{wait === k.id && bad && <span className="bad" role="alert">{bad}</span>}</dd></div>)}
    {!edit && FIXED.filter(f => f[0] === p).map(([, k, name]) => <div key={k + name}><dt><kbd>{k}</kbd></dt><dd>{name}</dd></div>)}
  </dl>;
  return <>
    {now.map(p => <section key={p}><h3>{p}</h3>{page(p, here)}</section>)}
    {rest.map(p => <details key={p}><summary>{p}</summary>{page(p)}</details>)}
    <hr />
    <div className="row2"><button type="button" className="btn" aria-pressed={edit} onClick={() => { setEdit(!edit); setWait(null); setBad(''); }}>{edit ? 'Done' : 'Change keys'}</button>{Object.keys(own).length > 0 && <button type="button" className="btn" onClick={() => { pref({ own: {} }); setBad(''); }}>Reset to defaults</button>}</div>
    <Check on={single} go={v => pref({ single: v })}>Letter, number and sign keys<small>Turn off if you use voice typing or press keys by accident. Everything also has a button.</small></Check>
  </>;
}

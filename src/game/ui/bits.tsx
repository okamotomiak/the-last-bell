'use client';
import { canMove } from '../squad.ts';
import { useEffect, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGame } from '../store.ts';
import { KEYS, hint } from '../keys.ts';
import { coarse, modeOf, small } from '../store.ts';
import type { UnitKind } from '../../sim/model.ts';
import { rankName, rankOf, skillOf } from '../../sim/veterans.ts';
import { stepped, typed } from '../count.ts';
import { Icon } from './icons.tsx';

/** What the waves have taught a defender. Nothing for somebody new. */
export const Rank = ({ held, kind }: { held?: number; kind: UnitKind }) => rankOf(held) ? <p className="rank"><Icon n="star" size={18} /><span><b>{rankName(held)}.</b> {skillOf(kind)}.</span></p> : null;

/** A small screen that is touched. It has its own arrangement of everything, see docs/mobile-controls.md. */
export const phone = () => coarse() && small();
const resized = (f: () => void) => { window.addEventListener('resize', f); const m = matchMedia('(pointer: coarse)'); m.addEventListener('change', f); return () => { window.removeEventListener('resize', f); m.removeEventListener('change', f); }; };
export const usePhone = () => useSyncExternalStore(resized, phone, () => false);

type All = ReturnType<typeof useGame.getState>;
/** Only the named parts of the store, so a panel redraws when one of them changes and not before. */
export const usePick = <K extends keyof All>(...keys: K[]) => useGame(useShallow(s => Object.fromEntries(keys.map(k => [k, s[k]])) as Pick<All, K>));
/** Redraws about ten times a second while a recording plays. */
export const useTick = () => { const [, f] = useReducer((n: number) => n + 1, 0); useEffect(() => { window.addEventListener('lb-tick', f); return () => window.removeEventListener('lb-tick', f); }, []); };
export const useScenario = () => { usePick('sid', 'siege', 'dials', 'sv', 'bp'); return useGame.getState().scenario(); };

/** The key for an action as the player has it now. Text that is no action comes back as it is. */
export const useKey = (k?: string) => { const { own, single } = usePick('own', 'single'); const n = hint(k, own, single)?.replace(/^Shift (?=\d$)/, ''), /* where numbers pick groups the orders on them go with Shift */ groups = useGame(g => /^[1-9]$/.test(n ?? '') && canMove(g)); return groups ? `⇧${n}` : n; };
/** The key on a button, only where that key works: the numbers build in the yard and give orders in a siege. */
export function Kbd({ k }: { k: string }) {
  const h = useKey(k), at = useGame(g => (g.phase === 'build' ? 'build' : g.phase === 'review' ? 'replay' : modeOf(g.sid) === 'long' ? 'long' : 'siege')); return h && KEYS.some(x => x.id === k && (x.in.includes(at) || x.in.includes('squad'))) ? <kbd aria-hidden>{h}</kbd> : null;
}
/** Icon button with a name for screen readers and a tooltip. `text` shows the name as well. */
export function B({ n, label, text, on, k, go, className = '', disabled }: { n: string; label: string; text?: ReactNode; on?: boolean; k?: string; go: () => void; className?: string; disabled?: boolean }) {
  const h = useKey(k);
  return <button type="button" className={`btn ico ${className}`} aria-label={label} title={h ? `${label} (${h})` : label} aria-pressed={on} disabled={disabled} onClick={go}><Icon n={n} size={20} />{text !== undefined && <span>{text}</span>}{text !== undefined && h?.length === 1 && <kbd aria-hidden>{h}</kbd>}</button>;
}
/** A small menu that closes on a press outside, on Escape and after a choice. */
export function Menu({ n, label, children, face, className = '' }: { n: string; label: string; children: ReactNode; /** shown beside the icon */ face?: ReactNode; className?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const shut = (e: Event) => { const d = ref.current; if (!d?.open) return; if (e instanceof KeyboardEvent) { if (e.key !== 'Escape') return; e.stopPropagation(); const had = d.contains(document.activeElement); d.open = false; if (had) d.querySelector('summary')?.focus(); } else if (!d.contains(e.target as Node)) d.open = false; };
    window.addEventListener('pointerdown', shut, true); window.addEventListener('keydown', shut, true); return () => { window.removeEventListener('pointerdown', shut, true); window.removeEventListener('keydown', shut, true); };
  }, []);
  return <details ref={ref} className={`menu ${className}`}><summary className="btn ico" aria-label={label} title={label}><Icon n={n} size={20} />{face}</summary><div className="panel drop scroll" onClick={e => { if ((e.target as HTMLElement).closest('[data-shut]')) ref.current!.open = false; }}>{children}</div></details>;
}
export const Item = ({ n, children, go, k, disabled }: { n: string; children: ReactNode; go: () => void; k?: string; disabled?: boolean }) => { const h = useKey(k); return <button type="button" className="item" data-shut onClick={go} disabled={disabled}><Icon n={n} size={18} /><span>{children}</span>{h && <kbd>{h}</kbd>}</button>; };
export const Check = ({ on, children, go }: { on: boolean; children: ReactNode; go: (v: boolean) => void }) => <label className="item"><input type="checkbox" checked={on} onChange={e => go(e.target.checked)} /><span>{children}</span></label>;
export const Meter = ({ v, tone, label }: { v: number; tone: string; label: string }) => <div className="meter" role="progressbar" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}><i className={tone} style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }} /></div>;
/** One of a few. */
export function Seg<T extends string | number | boolean>({ label, value, of, go }: { label: string; value: T | null; of: readonly (readonly [T, ReactNode])[]; go: (v: T) => void }) {
  return <div className="seg" role="group" aria-label={label}>{of.map(([v, name]) => <button type="button" key={String(v)} className="btn" aria-pressed={v === value} onClick={() => go(v)}>{name}</button>)}</div>;
}
/** A slider that shows its value while it moves and only commits when let go. */
export function Slide({ label, value, min, max, step, unit = '', help, go }: { label: string; value: number; min: number; max: number; step: number; unit?: string; help?: string; go: (v: number) => void }) {
  const ref = useRef<HTMLInputElement>(null), out = useRef<HTMLOutputElement>(null), show = (v: number) => `${+v.toFixed(2)}${unit ? ` ${unit}` : ''}`.replace(' ×', '×'), commit = () => { const v = +ref.current!.value; if (v !== value) go(v); };
  useEffect(() => { if (ref.current) ref.current.value = String(value); if (out.current) out.current.textContent = show(value); }, [value]); // eslint-disable-line
  return <label className="slide" title={help}><span>{label}</span><output ref={out} className="num">{show(value)}</output><input ref={ref} className="range" type="range" min={min} max={max} step={step} defaultValue={value} onInput={e => { out.current!.textContent = show(+e.currentTarget.value); }} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />{help && <small>{help}</small>}</label>;
}
/** So many of something. Double-click the number, or press Enter on it, to type one. */
export function Count({ label, icon, badge, value, max, go, shiftStep = 1 }: {
  badge?: ReactNode; label: string; icon: string; value: number; max: number;
  go: (v: number) => void; shiftStep?: number;
}) {
  const [typing, setTyping] = useState(false), left = useRef(false), out = useRef<HTMLOutputElement>(null);
  const start = () => { left.current = false; setTyping(true); };
  // taking the field away can blur it as well, so only the first way out counts
  const leave = (text: string | null, back = false) => { if (left.current) return; left.current = true; setTyping(false); if (back) requestAnimationFrame(() => out.current?.focus()); const n = text === null ? value : typed(text, value, max); if (n !== value) go(n); };
  return <div className="count">
    {badge ?? <Icon n={icon} size={20} />}<span>{label}</span>
    <button type="button" className="btn" aria-label={`Fewer: ${label}`} disabled={value <= 0}
      title={shiftStep > 1 ? `Shift-click to take away ${shiftStep}` : undefined}
      onClick={e => go(stepped(value, -1, max, e.shiftKey ? shiftStep : 1))}>−</button>
    {typing ? <input className="num" type="text" inputMode="numeric" aria-label={`How many: ${label}`} defaultValue={value} maxLength={4} autoFocus autoComplete="off"
      onFocus={e => e.currentTarget.select()} onBlur={e => leave(e.currentTarget.value)}
      onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); leave(e.key === 'Enter' ? e.currentTarget.value : null, true); } }} />
      : <output ref={out} className="num" tabIndex={0} title="Double-click to type a number" onDoubleClick={start} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); start(); } }}>{value}</output>}
    <button type="button" className="btn" aria-label={`More: ${label}`} disabled={value >= max}
      title={shiftStep > 1 ? `Shift-click to add ${shiftStep}` : undefined}
      onClick={e => go(stepped(value, 1, max, e.shiftKey ? shiftStep : 1))}>+</button>
  </div>;
}
export function Dialog({ title, close, children, className = '' }: { title: string; close: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null); useLayoutEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []); // closed while it is still on the page, so the browser gives the keyboard back
  return <dialog ref={ref} className={`panel dialog vellum ${className}`} aria-label={title} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === ref.current) close(); }}><div className="scroll"><header><h2>{title}</h2><B n="close" label="Close" go={close} /></header>{children}</div></dialog>;
}

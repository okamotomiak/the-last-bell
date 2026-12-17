'use client';
import { useEffect, useReducer, useRef, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGame } from '../store.ts';
import { effects, woundText, type Scar, type Wound } from '../../sim/wounds.ts';
import { Icon } from './icons.tsx';

type All = ReturnType<typeof useGame.getState>;
/** Only the named parts of the store, so a panel redraws when one of them changes and not before. */
export const usePick = <K extends keyof All>(...keys: K[]) => useGame(useShallow(s => Object.fromEntries(keys.map(k => [k, s[k]])) as Pick<All, K>));
/** Redraws about ten times a second while a recording plays. */
export const useTick = () => { const [, f] = useReducer((n: number) => n + 1, 0); useEffect(() => { window.addEventListener('lb-tick', f); return () => window.removeEventListener('lb-tick', f); }, []); };
export const useScenario = () => { usePick('sid', 'siege', 'dials', 'sv', 'bp'); return useGame.getState().scenario(); };

/** Icon button with a name for screen readers and a tooltip. `text` shows the name as well. */
export function B({ n, label, text, on, k, go, className = '', disabled }: { n: string; label: string; text?: ReactNode; on?: boolean; k?: string; go: () => void; className?: string; disabled?: boolean }) {
  return <button type="button" className={`btn ico ${className}`} aria-label={label} title={k ? `${label} (${k})` : label} aria-pressed={on} disabled={disabled} onClick={go}><Icon n={n} size={20} />{text !== undefined && <span>{text}</span>}{text !== undefined && k?.length === 1 && <kbd aria-hidden>{k}</kbd>}</button>;
}
/** A small menu that closes on a press outside, on Escape and after a choice. */
export function Menu({ n, label, children, face, className = '' }: { n: string; label: string; children: ReactNode; /** shown beside the icon */ face?: ReactNode; className?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const shut = (e: Event) => { const d = ref.current; if (!d?.open) return; if (e instanceof KeyboardEvent) { if (e.key !== 'Escape') return; e.stopPropagation(); d.open = false; d.querySelector('summary')?.focus(); } else if (!d.contains(e.target as Node)) d.open = false; };
    window.addEventListener('pointerdown', shut, true); window.addEventListener('keydown', shut, true); return () => { window.removeEventListener('pointerdown', shut, true); window.removeEventListener('keydown', shut, true); };
  }, []);
  return <details ref={ref} className={`menu ${className}`}><summary className="btn ico" aria-label={label} title={label}><Icon n={n} size={20} />{face}</summary><div className="panel drop scroll" onClick={e => { if ((e.target as HTMLElement).closest('[data-shut]')) ref.current!.open = false; }}>{children}</div></details>;
}
export const Item = ({ n, children, go, k, disabled }: { n: string; children: ReactNode; go: () => void; k?: string; disabled?: boolean }) => <button type="button" className="item" data-shut onClick={go} disabled={disabled}><Icon n={n} size={18} /><span>{children}</span>{k && <kbd>{k}</kbd>}</button>;
export const Check = ({ on, children, go }: { on: boolean; children: ReactNode; go: (v: boolean) => void }) => <label className="item"><input type="checkbox" checked={on} onChange={e => go(e.target.checked)} /><span>{children}</span></label>;
export const Meter = ({ v, tone, label }: { v: number; tone: string; label: string }) => <div className="meter" role="progressbar" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}><i className={tone} style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }} /></div>;
/** What someone carries, and what it does to them. Arrows in the shield are counted, not listed. */
export function Wounds({ list, bow }: { list: readonly { part: Wound['part']; how: Wound['how']; old?: boolean }[]; bow: boolean }) {
  const hurt = list.filter(w => w.part !== 'shield'), n = list.length - hurt.length, does = effects(hurt as Scar[], bow), seen = new Map<string, number>(); for (const w of hurt) { const t = woundText(w); seen.set(t, (seen.get(t) ?? 0) + 1); } if (!list.length) return null;
  return <ul className="wounds">{[...seen].map(([t, k]) => <li key={t}>{t}{k > 1 ? ` ×${k}` : ''}</li>)}{n > 0 && <li className="dim">{n === 1 ? 'An arrow' : `${n} arrows`} in the shield</li>}{does.length > 0 && <li className="warm">{does.join(', ').replace(/^./, c => c.toUpperCase())}</li>}</ul>;
}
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
export const Count = ({ label, icon, value, max, go }: { label: string; icon: string; value: number; max: number; go: (v: number) => void }) => <div className="count"><Icon n={icon} size={20} /><span>{label}</span><button type="button" className="btn" aria-label={`Fewer: ${label}`} disabled={value <= 0} onClick={() => go(value - 1)}>−</button><output className="num">{value}</output><button type="button" className="btn" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => go(value + 1)}>+</button></div>;
export function Dialog({ title, close, children, className = '' }: { title: string; close: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null); useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return <dialog ref={ref} className={`panel dialog ${className}`} aria-label={title} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === ref.current) close(); }}><div className="scroll"><header><h2>{title}</h2><B n="close" label="Close" go={close} /></header>{children}</div></dialog>;
}

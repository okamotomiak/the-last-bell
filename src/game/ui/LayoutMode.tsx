'use client';
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../store';
import { pathOf, report, type Tweak } from '../layout';

const KEY = 'lb.layout';
const load = (): Record<string, Tweak> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
const find = (p: string) => { try { return document.querySelector<HTMLElement>(p); } catch { return null; } };
const screenName = () => { const g = useGame.getState(); return g.screen === 'play' ? `play/${g.phase}` : g.screen; };

/** ?layout: Edit on, click a piece, drag to move, Shift+drag to resize, arrows nudge, type a note, Copy changes. */
export default function LayoutGate() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(new URLSearchParams(location.search).has('layout')), []);
  return on ? <LayoutMode /> : null;
}

function LayoutMode() {
  const [tweaks, setTweaks] = useState(load), [sel, setSel] = useState<string | null>(null), [editing, setEditing] = useState(true);
  const [hover, setHover] = useState<string | null>(null), [, tick] = useState(0), [copied, setCopied] = useState('');
  const bar = useRef<HTMLDivElement>(null), live = useRef({ tweaks, sel, editing });
  live.current = { tweaks, sel, editing };

  const put = (path: string, f: (t: Tweak) => Partial<Tweak>) => setTweaks(all => {
    const el = find(path), t = all[path] ?? { path, dx: 0, dy: 0, label: label(el) };
    return { ...all, [path]: { ...t, ...f(t) } };
  });

  // Keep every tweak applied, even after React re-renders a screen.
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(tweaks));
    const apply = () => { for (const t of Object.values(tweaks)) { const el = find(t.path); if (!el) continue;
      el.style.translate = t.dx || t.dy ? `${t.dx}px ${t.dy}px` : '';
      el.style.width = t.w ? `${t.w}px` : ''; el.style.height = t.h ? `${t.h}px` : ''; if (t.w || t.h) el.style.boxSizing = 'border-box';
      // A moved piece must stay visible past its panel's edge, so lift the clipping above it (layout mode only).
      if (t.dx || t.dy) for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') p.style.overflow = 'visible'; } };
    apply(); const mo = new MutationObserver(apply); mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [tweaks]);

  useEffect(() => { const id = setInterval(() => tick(n => n + 1), 120); return () => clearInterval(id); }, []);

  useEffect(() => {
    const ours = (e: Event) => !!bar.current?.contains(e.target as Node);
    const pick = (t: EventTarget | null) => { const el = t as HTMLElement | null; if (!el || !el.getBoundingClientRect) return null;
      const r = el.getBoundingClientRect(); return el.tagName === 'CANVAS' || r.width * r.height > innerWidth * innerHeight * 0.8 ? null : el; };
    let drag: { x: number; y: number; t: Tweak; resize: boolean; path: string } | null = null;
    const block = (e: Event) => { if (live.current.editing && !ours(e)) { e.preventDefault(); e.stopPropagation(); } };
    const down = (e: PointerEvent) => { if (!live.current.editing || ours(e)) return; block(e);
      const el = pick(e.target); if (!el) { setSel(null); return; }
      const path = pathOf(el), r = el.getBoundingClientRect(), t = live.current.tweaks[path] ?? { path, dx: 0, dy: 0, label: label(el) };
      setSel(path); drag = { x: e.clientX, y: e.clientY, t: { ...t, w: t.w ?? Math.round(r.width), h: t.h ?? Math.round(r.height) }, resize: e.shiftKey, path }; };
    const move = (e: PointerEvent) => { if (!live.current.editing || ours(e)) return;
      if (!drag) { const el = pick(e.target); setHover(el ? pathOf(el) : null); return; }
      block(e); const d = drag, mx = Math.round(e.clientX - d.x), my = Math.round(e.clientY - d.y);
      if (Math.abs(mx) + Math.abs(my) < 3) return;
      put(d.path, () => d.resize ? { w: Math.max(16, d.t.w! + mx), h: Math.max(16, d.t.h! + my) } : { dx: d.t.dx + mx, dy: d.t.dy + my }); };
    const up = (e: PointerEvent) => { if (drag) block(e); drag = null; };
    const key = (e: KeyboardEvent) => { if (ours(e)) { e.stopPropagation(); return; } if (!live.current.editing) return;
      const s = live.current.sel, step = e.shiftKey ? 10 : 1, k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      e.stopPropagation(); if (k && s) { e.preventDefault(); put(s, t => ({ dx: t.dx + k[0], dy: t.dy + k[1] })); } };
    const opts = { capture: true, passive: false } as const;
    addEventListener('pointerdown', down, opts); addEventListener('pointermove', move, opts); addEventListener('pointerup', up, opts);
    for (const n of ['click', 'dblclick', 'mousedown', 'mouseup', 'contextmenu', 'wheel'] as const) addEventListener(n, block, opts);
    addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', down, opts); removeEventListener('pointermove', move, opts); removeEventListener('pointerup', up, opts);
      for (const n of ['click', 'dblclick', 'mousedown', 'mouseup', 'contextmenu', 'wheel'] as const) removeEventListener(n, block, opts);
      removeEventListener('keydown', key, true); };
  }, []);

  const cur = sel ? tweaks[sel] : undefined, list = Object.values(tweaks);
  const changed = list.filter(t => t.dx || t.dy || t.w || t.h || t.note).length;
  const copy = async () => { const text = report(screenName(), list); console.log(text);
    try { await navigator.clipboard.writeText(text); setCopied('Copied. Paste it to Claude.'); } catch { setCopied(text); } };
  const box = (p: string | null, color: string, dash = false) => { const el = p && find(p); if (!el) return null; const r = el.getBoundingClientRect();
    return <div key={p + color} style={{ position: 'fixed', left: r.left, top: r.top, width: r.width, height: r.height, outline: `2px ${dash ? 'dashed' : 'solid'} ${color}`, pointerEvents: 'none', zIndex: 2147483646 }} />; };

  return <>
    {editing && hover !== sel && box(hover, '#f3d27a99', true)}
    {editing && box(sel, '#f3d27a')}
    {list.filter(t => t.note).map(t => { const el = find(t.path); if (!el) return null; const r = el.getBoundingClientRect();
      return <div key={'n' + t.path} title={t.note} style={{ position: 'fixed', left: r.right - 10, top: r.top - 10, width: 20, height: 20, borderRadius: 10, background: '#c0392b', color: '#fff', font: '700 13px/20px sans-serif', textAlign: 'center', zIndex: 2147483646, pointerEvents: 'none' }}>!</div>; })}
    <div ref={bar} className="layout-bar" style={{ position: 'fixed', right: 8, bottom: 8, zIndex: 2147483647, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', maxWidth: 'calc(100vw - 16px)', padding: 8, background: '#1b140cee', border: '1px solid #8b6d43', borderRadius: 6, color: '#f3e6c8', font: '14px/1.3 var(--font-ui), sans-serif' }}>
      <button onClick={() => { setEditing(e => !e); setHover(null); }}>{editing ? 'Editing (click to play)' : 'Playing (click to edit)'}</button>
      {sel && <>
        <button onClick={() => { const el = find(sel)?.parentElement; if (el && el.tagName !== 'BODY') setSel(pathOf(el)); }}>Select bigger</button>
        <input placeholder="Note for Claude" value={cur?.note ?? ''} onChange={e => put(sel, () => ({ note: e.target.value }))} style={{ minWidth: 200 }} />
        <button onClick={() => setTweaks(({ [sel]: _, ...rest }) => rest)}>Undo this piece</button>
      </>}
      <button onClick={copy} disabled={!changed}>Copy changes ({changed})</button>
      <button onClick={() => { if (confirm('Undo every layout change?')) { setTweaks({}); setSel(null); } }}>Reset all</button>
      <span style={{ opacity: 0.7 }}>Drag to move · Shift+drag to resize · Arrows nudge</span>
      {copied && <textarea readOnly value={copied} onFocus={e => e.target.select()} style={{ width: '100%', height: copied.startsWith('{') ? 120 : 24 }} />}
    </div>
  </>;
}

const label = (el: HTMLElement | null) => el ? `${el.className || el.tagName.toLowerCase()}: ${(el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40)}` : '';

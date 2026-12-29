'use client';
// Handles on the selected piece while Ctrl or Cmd is held: pull an end, turn it, lean it. A button does the same for fingers.
import { useEffect, useRef, useState, type PointerEvent as Press, type KeyboardEvent } from 'react';
import { create } from 'zustand';
import { SPEC, aabbHalf, cost, obb, sizeOf, type Piece, type Unit, type V3 } from '../../sim/model.ts';
import { add, mul } from '../../sim/math.ts';
import { spend } from '../../sim/survival.ts';
import { applyGhost, attached } from '../editing.ts';
import { dialsOf, leaned, leans, resized, stepped, type Change, type Dial } from '../fineTune.ts';
import { chosen, turnedAll } from '../groups.ts';
import { play } from '../sound.ts';
import { coarse, modeOf, useGame, type State } from '../store.ts';
import { onScreen } from '../view/camera.tsx';
import { underMouse } from '../view/editor.tsx';
import { live } from '../view/live.ts';
import { useHud } from './hud.ts';
import { usePick, useScenario } from './bits.tsx';

type Tune = { /** Ctrl or Cmd is down */ held: boolean; /** switched on with the button */ on: boolean };
export const useTune = create<Tune>(() => ({ held: false, on: false }));
export const flipTune = () => { useTune.setState(t => ({ on: !t.on })); useHud.setState({ card: false }); };
useGame.subscribe((g, was) => { if ((g.sel !== was.sel || g.tool !== was.tool || g.phase !== was.phase || g.sid !== was.sid) && useTune.getState().on) useTune.setState({ on: false }); });

/** Ctrl Z and the like should not flash the handles, m s. */
const WAIT = 180;
const may = (g: State) => g.screen === 'play' && g.phase === 'build' && !g.dialog && !g.ground && !g.locked && modeOf(g.sid) !== 'long';
export const tunable = (id: string, g: Pick<State, 'bp'>) => { const p = g.bp.pieces.find(q => q.id === id); return p ? !p.fixed && !p.tree && (dialsOf(p, g.bp).length > 0 || p.kind !== 'moat') : g.bp.units.some(u => u.id === id); };

export function Tune() {
  const { held, on } = useTune(), { bp, tool, sel, dialog, locked } = usePick('bp', 'tool', 'sel', 'dialog', 'locked');
  useEffect(() => {
    let timer = 0, back: State['tool'] | null = null, took: string | null = null, mine = false;
    const G = () => useGame.getState();
    /** With nothing selected, the piece under the mouse is the one meant. What was in hand waits until the key is let go. */
    const find = () => {
      const g = G(); if (!useTune.getState().held || g.sel || live.busy || !may(g)) return;
      const id = underMouse(); if (!id || !tunable(id, g)) return;
      if (g.tool !== 'select') back = g.tool; took = id; g.set({ tool: 'select', sel: id, squad: [] });
    };
    const off = () => {
      clearTimeout(timer); timer = 0; mine = false; if (!useTune.getState().held) return; useTune.setState({ held: false });
      const g = G(); if (back && g.tool === 'select' && g.sel === took && g.phase === 'build') g.set({ tool: back, sel: null }); back = took = null;
    };
    const wait = () => { clearTimeout(timer); timer = window.setTimeout(() => { timer = 0; if (mine && may(G())) { useTune.setState({ held: true }); find(); } }, WAIT); };
    const down = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') { if (!e.repeat && !e.getModifierState('AltGraph')) { mine = true; wait(); } }
      else if (mine && !useTune.getState().held) clearTimeout(timer); // a shortcut
    };
    const up = (e: globalThis.KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey) off(); };
    const move = (e: PointerEvent) => { if (!e.ctrlKey && !e.metaKey) { if (mine) off(); } else find(); }; // the key was let go in another window
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', off); window.addEventListener('pointermove', move);
    return () => { off(); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', off); window.removeEventListener('pointermove', move); };
  }, []);
  const p = bp.pieces.find(q => q.id === sel) ?? bp.units.find(u => u.id === sel), [busy, hold] = useState(false);
  if (dialog || locked || !(held || on || busy)) return null;
  if (!p || tool !== 'select') return held ? <p className="tune-note panel">Point at a piece to change it.</p> : null;
  if (!tunable(p.id, { bp })) return <p className="tune-note panel">{'fixed' in p && p.fixed ? 'That belongs to the castle.' : 'This cannot be changed here.'}</p>;
  return <Handles key={p.id} of={p} busy={hold} />;
}

/** What is being pulled: an end, the ring on the ground, or the arc that leans it. */
type Grip = Dial | 'turn' | 'lean';
const TURN = 15, FINE = 5, LEAN = 15, rad = Math.PI / 180;
const isPiece = (p: Piece | Unit): p is Piece => p.kind in SPEC;
const ground = (p: Piece | Unit) => isPiece(p) ? p.y - aabbHalf(obb(p))[1] : p.y;

function Handles({ of: p, busy }: { of: Piece | Unit; busy: (on: boolean) => void }) {
  const { bp, sv, squad, sel } = usePick('bp', 'sv', 'squad', 'sel'), sc = useScenario(), box = useRef<HTMLDivElement>(null), ring = useRef<SVGPathElement>(null), arc = useRef<SVGPathElement>(null);
  const piece = isPiece(p) ? p : null, dials = piece ? dialsOf(piece, bp) : [], all = chosen({ bp, squad, sel }), lean = !!piece && all.length < 2 && leans(piece, bp);
  const drag = useRef<{ grip: Grip; x: number; y: number; off: [number, number]; by: number; now: Change | null } | null>(null), [note, say] = useState<{ text: string; bad: boolean } | null>(null);
  /** The piece as it would become. */
  const shown = () => { const g = drag.current?.now?.ghosts.find(q => (q.piece ?? q.unit)?.id === p.id); return g?.piece ?? g?.unit ?? p; };
  /** From afar the ring and the arc stay large enough on the screen to get hold of, m. */
  const least = () => { const a = px([p.x, p.y, p.z]), w = a && Math.max(...([[1, 0], [0, 1]] as const).map(([x, z]) => { const b = px([p.x + x, p.y, p.z + z]); return b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0; })); return w ? Math.min(6, 66 / w) : 0; };
  const reach = (grip: 'turn' | 'lean') => Math.max(least(), grip === 'lean' ? Math.min(3, sizeOf(p as Piece)[0] / 2) * .6 : piece ? Math.min(3, Math.hypot(...[0, 2].map(i => aabbHalf(obb(piece))[i])) + .35) : .8);
  /** Where on the ring or the arc an angle is. The ring keeps to the piece as it was, so it holds still under the hand. */
  const spot = (grip: 'turn' | 'lean', a: number, r: number): V3 => {
    if (grip === 'turn') return [p.x + Math.sin(a * rad) * r, ground(p) + .05, p.z + Math.cos(a * rad) * r];
    const o = obb({ ...(p as Piece), roll: 0 }); return add([p.x, p.y, p.z], add(mul(o.ax[0], Math.cos(a * rad) * r), [0, Math.sin(a * rad) * r, 0]));
  };
  const angle = (grip: 'turn' | 'lean', by: number) => grip === 'turn' ? p.yaw + by : ((p as Piece).roll ?? 0) + by + 90;
  const px = (v: V3): [number, number] | null => { const b = box.current?.getBoundingClientRect(), s = onScreen(v); return !b || !s ? null : [b.left + s[0] * b.width, b.top + s[1] * b.height]; };
  useEffect(() => {
    let frame = 0; const draw = () => {
      frame = requestAnimationFrame(draw); const el = box.current; if (!el) return; const w = el.clientWidth, h = el.clientHeight, q = shown(), ends = isPiece(q) ? dialsOf(q, bp) : [];
      const size = { turn: reach('turn'), lean: lean ? reach('lean') : 0 };
      const at = (v: V3): [number, number] | null => { const s = onScreen(v); return s && [s[0] * w, s[1] * h]; };
      for (const b of el.querySelectorAll<HTMLElement>('[data-grip]')) {
        const key = b.dataset.grip!, d = ends.find(e => e.key === key); let to: [number, number] | null, turn = 0;
        if (d) { // just off the end, pointing the way it goes
          const a = at(d.at), c = at(add(d.at, mul(d.dir, .5))); if (a && c) { const l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = l > 3 ? [(c[0] - a[0]) / l, (c[1] - a[1]) / l] : [0, -1]; to = [a[0] + n[0] * 26, a[1] + n[1] * 26]; turn = Math.atan2(n[1], n[0]); } else to = null;
        } else to = key === 'turn' || key === 'lean' ? at(spot(key, angle(key, drag.current?.grip === key ? drag.current.by : 0), size[key])) : null;
        b.hidden = !to; if (to) { b.style.left = to[0] + 'px'; b.style.top = to[1] + 'px'; b.style.setProperty('--way', turn + 'rad'); }
      }
      for (const [el, grip] of [[ring.current, 'turn'], [arc.current, 'lean']] as const) el?.setAttribute('d', Array.from({ length: 49 }, (_, i) => at(spot(grip, i * 7.5, size[grip]))).flatMap((s, i) => s ? [`${i ? 'L' : 'M'}${s[0].toFixed(1)} ${s[1].toFixed(1)}`] : []).join(''));
    };
    draw(); return () => cancelAnimationFrame(frame);
  });
  useEffect(() => { live.tuning = true; return () => { live.tuning = false; }; }, []);
  const show = (c: Change | null) => { live.ghosts = c?.ghosts ?? []; live.hide = c ? new Set(c.ghosts.map(g => (g.piece ?? g.unit)!.id)) : null; };
  /** What a pull of this much would do, in metres or degrees. */
  const make = (grip: Grip, by: number): Change | null => {
    if (!by) return null; let c: Change | null;
    if (grip === 'turn') { const ghosts = turnedAll(all, { yaw: by }, bp, sc); c = ghosts?.length ? { ghosts, error: ghosts.find(g => g.error)?.error ?? null, lost: 0 } : null; }
    else c = grip === 'lean' ? leaned(p as Piece, by, bp, sc) : resized(p as Piece, grip, by, bp, sc);
    if (c && !c.error && sv) { const left = spend(sv, applyGhost(c.ghosts[0], sc)(bp)); if (typeof left === 'string') c = { ...c, error: left, ghosts: c.ghosts.map(g => ({ ...g, error: left })) }; }
    return c;
  };
  const read = (grip: Grip, by: number, c: Change | null) => {
    if (c?.error) return say({ text: '× ' + c.error, bad: true }); const more = c ? cost(applyGhost(c.ghosts[0], sc)(bp)) - cost(bp) : 0;
    const size = typeof grip === 'object' ? `${grip.name} ${(sizeOf(p as Piece)[grip.axis] + by).toFixed(2)} m` : `${grip === 'turn' ? 'Turned' : 'Tilted'} ${by}°`;
    say({ text: [size, more && `${more > 0 ? '+' : '−'}${+Math.abs(more).toFixed(1)} credits`, c?.lost && `${c.lost} ${c.lost > 1 ? 'ties come' : 'tie comes'} loose`].filter(Boolean).join(' · '), bad: false });
  };
  const put = (c: Change | null) => { const g = useGame.getState(); if (!c || g.bp !== bp) return; if (c.error) return g.say(c.error); g.edit(applyGhost(c.ghosts[0], sc)); play('place', .5); };
  const end = (keep: boolean) => {
    const d = drag.current; if (!d) return; drag.current = null; show(null); live.busy = false; say(null); busy(false); if (keep) put(d.now);
  };
  const stop = useRef(end); useEffect(() => { stop.current = end; });
  useEffect(() => { // Escape lets go of a handle before it does anything else
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape' && drag.current) { e.preventDefault(); e.stopImmediatePropagation(); stop.current(false); } }, away = () => stop.current(false);
    window.addEventListener('keydown', esc, true); window.addEventListener('blur', away); return () => { away(); window.removeEventListener('keydown', esc, true); window.removeEventListener('blur', away); };
  }, []);
  /** How far it is pulled: the step that puts the handle nearest to the pointer, so it works from any side. */
  const measure = (grip: Grip, x: number, y: number, from: [number, number], fine: boolean): number => {
    if (typeof grip === 'object') {
      const a = px(grip.at), b = px(add(grip.at, grip.dir)); if (!a || !b) return 0; let v = [b[0] - a[0], b[1] - a[1]]; if (Math.hypot(...v) < 12) v = [0, -40]; // seen end on: up is longer
      const l = v[0] ** 2 + v[1] ** 2, dx = x - from[0], dy = y - from[1]; return stepped(p as Piece, grip, (dx * v[0] + dy * v[1]) / l, fine ? .05 : grip.step);
    }
    const step = fine ? FINE : grip === 'turn' ? TURN : LEAN; const r = reach(grip); let best = 0, near = Infinity;
    for (let by = -180 + step; by <= 180; by += step) { const s = px(spot(grip, angle(grip, by), r)); if (!s) continue; const d = Math.hypot(s[0] - x, s[1] - y) + Math.abs(by) * 1e-4; if (d < near) { near = d; best = by; } }
    return best;
  };
  const grab = (e: Press<HTMLButtonElement>, grip: Grip) => {
    if (e.button && !(e.button === 2 && e.ctrlKey)) return; e.preventDefault(); e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId); drag.current = { grip, x: e.clientX, y: e.clientY, off: [r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY], by: 0, now: null }; live.busy = true; busy(true); read(grip, 0, null);
  };
  const pull = (e: Press<HTMLButtonElement>) => {
    const d = drag.current; if (!d) return; const round = typeof d.grip === 'string', by = measure(d.grip, e.clientX + (round ? d.off[0] : 0), e.clientY + (round ? d.off[1] : 0), [d.x, d.y], e.shiftKey);
    if (by === d.by) return; d.by = by; d.now = make(d.grip, by); show(d.now); read(d.grip, by, d.now);
  };
  const keys = (e: KeyboardEvent, grip: Grip) => {
    const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!way || drag.current) return; e.preventDefault(); e.stopPropagation();
    const step = typeof grip === 'object' ? e.shiftKey ? .05 : grip.step : e.shiftKey ? FINE : grip === 'turn' ? TURN : LEAN; put(make(grip, typeof grip === 'object' ? stepped(p as Piece, grip, way * step, step) : way * step));
  };
  const button = (key: string, grip: Grip, label: string, face: string) => <button key={key} type="button" data-grip={key} className={typeof grip === 'object' ? 'pull' : 'spin'} aria-label={label} title={`${label}. Shift for small steps`} hidden
    onPointerDown={e => grab(e, grip)} onPointerMove={pull} onPointerUp={() => end(true)} onPointerCancel={() => end(false)} onContextMenu={e => e.preventDefault()} onKeyDown={e => keys(e, grip)}><span>{face}</span></button>;
  const turns = !piece || (piece.kind !== 'moat' && (all.length > 1 || !attached(piece.id, bp)));
  return <div className="tune" ref={box}>
    <svg aria-hidden>{turns && <path ref={ring} />}{lean && <path ref={arc} className="lean" />}</svg>
    {turns && button('turn', 'turn', 'Drag to turn', '⟳')}{lean && button('lean', 'lean', 'Drag to tilt', '∠')}
    {dials.map(d => button(d.key, d, d.axis === 1 || piece?.round ? 'Drag to make it taller or shorter' : `Drag to change the ${d.name.toLowerCase()}`, '➜'))}
    <output className={`tune-note panel ${note?.bad ? 'bad' : ''}`}>{note?.text ?? `${[dials.length && 'Drag an arrow to resize', turns && `${dials.length ? 'the' : 'Drag the'} ring to turn`, lean && 'the arc to tilt'].filter(Boolean).join(', ')}.${coarse() ? '' : ' Shift for small steps.'}`}</output>
  </div>;
}

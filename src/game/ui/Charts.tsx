'use client';
// The charts of the review: ink and two old pigments on parchment. Madder is always the raiders, lapis is always your people, brown is a plain amount.
import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent as Press, type ReactNode } from 'react';
import { HZ, timeOf } from '../../sim/tune.ts';
import { jump, seek } from '../actions.ts';
import type { Bar, Battle, Lesson, Plan } from '../debrief.ts';
import { openGuide, canRead } from '../guide/open.tsx';
import { headTick, type Recording } from '../recording.ts';
import { player, useGame } from '../store.ts';
import { clock } from '../story.ts';
import { Dialog, useTick } from './bits.tsx';
import { Icon, UnitIcon } from './icons.tsx';

const whole = (tick: number) => { const s = Math.round(Math.max(0, timeOf(tick))); return s < 180 ? `${s} s` : clock(s); };
const at = (tick: number) => clock(Math.max(0, timeOf(tick)));
/** A round number a little above the most there is, so the top line of a chart can carry a name. */
export const roof = (n: number) => { if (n <= 4) return Math.max(2, Math.ceil(n / 2) * 2); const step = 10 ** Math.floor(Math.log10(n)), of = [1, 1.2, 1.6, 2, 2.4, 3, 4, 6, 8, 10].find(m => m * step >= n)!; return Math.round(of * step / 2) * 2; };
/** Places for labels along a line, at least `gap` apart, each as near as can be to where it belongs. */
export function spread(xs: number[], gap: number, lo: number, hi: number) { const out = [...xs]; for (let i = 0; i < out.length; i++) out[i] = Math.max(i ? out[i - 1] + gap : lo, out[i]); for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(i === out.length - 1 ? hi : out[i + 1] - gap, out[i]); return out; }

const W = 340, H = 168, L = 24, R = 312, T = 26, B = 146;
/** Both sides over time. Press or drag to move the replay there. */
export function Trend({ r, b }: { r: Recording; b: Battle }) {
  useTick(); const el = useRef<SVGSVGElement>(null), drag = useRef(false), [over, hover] = useState<number | null>(null), set = useGame(g => g.set);
  const from = b.ticks[0], to = b.ticks.at(-1)!, top = roof(Math.max(1, ...b.raid, ...b.home)), X = (t: number) => L + (Math.max(from, Math.min(to, t)) - from) / (to - from) * (R - L), Y = (n: number) => B - n / top * (B - T);
  const ours = b.home.some(n => n > 0), some = (n: number) => `${n} ${n === 1 ? 'raider' : 'raiders'}`;
  const line = (v: number[]) => v.map((n, i) => `${i ? 'L' : 'M'}${X(b.ticks[i]).toFixed(1)} ${Y(n).toFixed(1)}`).join(''), paths = useMemo(() => [line(b.raid), line(b.home)], [b]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = over ?? Math.max(from, Math.min(to, player.cursor)), i = b.ticks.reduce((m, t, k) => Math.abs(t - now) < Math.abs(b.ticks[m] - now) ? k : m, 0), badges = spread(b.marks.map(m => X(m.tick)), 18, L + 4, R);
  const tick = (e: Press) => { const f = el.current!.getBoundingClientRect(); return Math.round(from + Math.max(0, Math.min(1, ((e.clientX - f.left) / f.width * W - L) / (R - L))) * (to - from)); }, go = (t: number) => { set({ playing: false, cinema: false }); seek(Math.min(t, headTick(r))); };
  const key = (e: KeyboardEvent) => { const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key]; if (!by) return; e.preventDefault(); e.stopPropagation(); go(player.cursor + by * HZ); };
  return <figure className="fig">
    <figcaption><span className="key raid">Raiders</span>{ours && <span className="key home">Your people</span>}<output className="num">{at(now)}: {ours ? `${b.raid[i]} against ${b.home[i]}` : some(b.raid[i])}</output></figcaption>
    <svg ref={el} viewBox={`0 0 ${W} ${H}`} className="trend" role="slider" tabIndex={0} aria-label="How many stood on each side over time" aria-valuemin={Math.round(timeOf(from))} aria-valuemax={Math.round(timeOf(to))} aria-valuenow={Math.round(timeOf(now))} aria-valuetext={`${at(now)}, ${b.raid[i]} raiders and ${b.home[i]} of your people`} onKeyDown={key}
      onPointerDown={e => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); go(tick(e)); }} onPointerMove={e => { if (drag.current) go(tick(e)); else if (e.pointerType === 'mouse') hover(tick(e)); }} onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }} onPointerLeave={() => hover(null)}>
      {[0, top / 2, top].map(n => <g key={n}><line className="grid" x1={L} x2={R} y1={Y(n)} y2={Y(n)} data-base={n === 0} /><text x={L - 6} y={Y(n) + 4} textAnchor="end">{n}</text></g>)}
      <text x={L} y={H - 6}>{whole(from)}</text><text x={R} y={H - 6} textAnchor="end">{whole(to)}</text>
      {b.marks.map((m, k) => <path key={m.no} className="lead" d={`M${badges[k]} 18L${X(m.tick)} ${T}V${B}`} />)}
      <path className="wash raid" d={`${paths[0]}V${B}H${L}Z`} /><path className="trace raid" d={paths[0]} />{ours && <><path className="wash home" d={`${paths[1]}V${B}H${L}Z`} /><path className="trace home" d={paths[1]} /></>}
      <line className="cursor" x1={X(now)} x2={X(now)} y1={T - 4} y2={B} />{([['raid', b.raid[i]], ['home', b.home[i]]] as const).filter(x => ours || x[0] === 'raid').map(([side, n]) => <circle key={side} className={`dot ${side}`} cx={X(now)} cy={Y(n)} r={4.5} />)}
      <text className="strong" x={R + 6} y={spreadY(Y(b.raid.at(-1)!), Y(b.home.at(-1)!))[0] + 4}>{b.raid.at(-1)}</text>{ours && <text className="strong" x={R + 6} y={spreadY(Y(b.raid.at(-1)!), Y(b.home.at(-1)!))[1] + 4}>{b.home.at(-1)}</text>}
      {b.marks.map((m, k) => <Badge key={m.no} no={m.no} x={badges[k]} y={10} />)}
    </svg>
  </figure>;
}
/** Two numbers at the end of two lines, kept off each other. */
const spreadY = (a: number, b: number) => { const gap = 13, d = b - a; if (Math.abs(d) >= gap) return [a, b]; const mid = (a + b) / 2, s = d < 0 ? 1 : -1; return [mid + s * gap / 2, mid - s * gap / 2]; };
const Badge = ({ no, x, y }: { no: number; x: number; y: number }) => <g className="badge" transform={`translate(${x} ${y})`}><circle r={8} /><text y={4} textAnchor="middle">{no}</text></g>;
export const No = ({ children }: { children: ReactNode }) => <b className="no num" aria-hidden>{children}</b>;

/** Names with a bar each, the longest first. A row with a page in the field guide opens it. */
export function Bars({ rows, side, none, max = 7 }: { rows: Bar[]; side: 'raid' | 'home'; none: string; max?: number }) {
  const most = Math.max(1, ...rows.map(b => b.n)), read = canRead(); if (!rows.length) return <p className="dim">{none}</p>;
  return <ul className="bars">{rows.slice(0, max).map(b => { const body = <><UnitIcon n={b.face} size={30} /><span className="who">{b.name}{b.also && <small>{b.also}</small>}</span><span className="bed"><i className={b.plain ? '' : side} style={{ width: `${b.n / most * 100}%` }} /></span><b className="num">{b.n}</b></>; return <li key={b.key} data-none={!b.n}>{b.page && read ? <button type="button" className="row-open" title={`How to stop: ${b.name.toLowerCase()}`} onClick={() => openGuide(b.page)}>{body}</button> : <div className="row-open">{body}</div>}</li>; })}</ul>;
}

export interface Column { key: string | number; label: string; n: number | null; now?: boolean; title: string }
/** One column for each wave or attempt. The latest is dark, the others step back. */
export function Columns({ of, side, label }: { of: Column[]; side: 'raid' | 'home' | 'plain'; label: string }) {
  const most = Math.max(1, ...of.map(c => c.n ?? 0)), peak = of.findIndex(c => c.n === most), small = of.length > 14;
  return <figure className="fig columns" data-side={side}><figcaption>{label}</figcaption><ol style={{ gridTemplateColumns: `repeat(${Math.max(of.length, 5)}, minmax(0, 1fr))` }}>{of.map((c, i) => <li key={c.key} data-now={c.now} title={c.title}><b className="num">{(c.now || i === peak || !small && of.length < 9) && c.n !== null ? c.n : ''}</b><span className="well"><i style={{ height: `${(c.n ?? 0) / most * 100}%` }} /></span><small className="num">{small && i % 2 && !c.now ? '' : c.label}</small><span className="sr-only">{c.title}</span></li>)}</ol></figure>;
}

const Key = ({ children, text }: { children: ReactNode; text: string }) => <li><svg viewBox="-9 -7 18 14" width={22} height={17} aria-hidden>{children}</svg><span>{text}</span></li>;
/** The room the map is drawn in. The marks keep their size, so more room spreads a crowd of them out. */
const INLINE = { w: 326, h: 378 };
/** As much of the window as a map can have, with the marks drawn half as large again. */
const windowful = () => ({ w: Math.max(220, (innerWidth - 90) / 1.5), h: Math.max(200, (innerHeight - 190) / 1.5) });
/** The yard from above with everything that went wrong on it. The numbers belong to the lessons beside it. */
export function Yard(of: { r: Recording; p: Plan; lessons: Lesson[] }) {
  const [room, setRoom] = useState<typeof INLINE | null>(null), close = () => setRoom(null);
  return <>
    <YardMap {...of} room={INLINE} />
    <button type="button" className="btn larger-map" onClick={() => setRoom(windowful())}><Icon n="fit" size={18} /> Larger map</button>
    {room && <Dialog title="The yard from above" close={close} className="map-dialog"><YardMap {...of} room={room} wide picked={close} /></Dialog>}
  </>;
}
function YardMap({ r, p, lessons, room, wide, picked }: { r: Recording; p: Plan; lessons: Lesson[]; room: typeof INLINE; wide?: boolean; picked?: () => void }) {
  const { x0, x1, z0, z1 } = p.view, k = Math.min(room.w / (x1 - x0), room.h / (z1 - z0)), w = (x1 - x0) * k, h = (z1 - z0) * k, X = (x: number) => (x - x0) * k, Y = (z: number) => (z - z0) * k, el = useRef<SVGSVGElement>(null), sel = useGame(g => g.sel);
  const path = (l: [number, number][]) => l.map(([x, z], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(z).toFixed(1)}`).join(''), rect = (q: { x0: number; x1: number; z0: number; z1: number }) => ({ x: X(q.x0), y: Y(q.z0), width: (q.x1 - q.x0) * k, height: (q.z1 - q.z0) * k }), cross = (x: number, z: number) => `M${X(x) - 3.2} ${Y(z) - 3.2}l6.4 6.4m0-6.4l-6.4 6.4`;
  const inside = p.fallen.filter(f => f.x > x0 && f.x < x1 && f.z > z0 && f.z < z1), foes = inside.filter(f => f.raid), ours = inside.filter(f => !f.raid), gone = p.pieces.filter(q => q.gone), end = p.taker.length > 1 ? p.taker.slice(-2) : null, turn = end && Math.atan2(end[1][1] - end[0][1], end[1][0] - end[0][0]) * 180 / Math.PI;
  const pins: { no: number; x: number; y: number }[] = []; lessons.forEach((l, i) => { if (!l.at || l.key === 'idle') return; let x = X(l.at.pos[0]) + 12, y = Y(l.at.pos[2]) - 11; if (Math.hypot(x - 6 - X(r.scenario.bell[0]), y + 6 - Y(r.scenario.bell[2])) < 18) [x, y] = [X(r.scenario.bell[0]) + 20, Y(r.scenario.bell[2])]; for (const q of pins) if (Math.hypot(q.x - x, q.y - y) < 18) x = q.x + 19; pins.push({ no: i + 1, x: Math.max(10, Math.min(w - 10, x)), y: Math.max(10, Math.min(h - 10, y)) }); });
  /** A finger is wide, so the nearest one who fell is meant. */
  const pick = (e: MouseEvent) => { const f = el.current!.getBoundingClientRect(), x = (e.clientX - f.left) / f.width * w, y = (e.clientY - f.top) / f.height * h, near = inside.map(q => ({ q, d: Math.hypot(X(q.x) - x, Y(q.z) - y) })).sort((a, b) => a.d - b.d)[0]; if (near && near.d < 20) { picked?.(); jump(near.q); } };
  return <figure className="fig map-fig">
    <svg ref={el} viewBox={`0 0 ${w} ${h}`} style={wide ? { width: w * 1.5 } : undefined} onClick={pick} role="img" aria-label={`The yard from above. ${foes.length} raiders and ${ours.length} of your people fell here, and ${gone.length} pieces came down.`}>
      <defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="5" /></pattern></defs>
      {p.rock.map((q, i) => <rect key={i} className="rock" {...rect(q)} />)}{p.water.map((q, i) => <rect key={i} className="water" {...rect(q)} />)}
      {p.ways.map((l, i) => <path key={i} className="way" d={path(l)} />)}
      {p.pieces.map(q => <polygon key={q.id} className={`piece ${q.mat}`} data-gone={q.gone} points={q.at.map(([x, z]) => `${X(x).toFixed(1)},${Y(z).toFixed(1)}`).join(' ')} />)}
      {p.engines.map(e => <path key={e.id} className={`engine ${e.raid ? 'raid' : 'home'}`} data-gone={e.wrecked} d={`M${X(e.x)} ${Y(e.z) - 6}l6 6l-6 6l-6-6z`}><title>{e.type}</title></path>)}
      {foes.map(f => <path key={f.id} className="fell raid" data-sel={f.id === sel} d={cross(f.x, f.z)}><title>{`${f.name}, ${at(f.tick)}`}</title></path>)}
      {ours.map(f => <circle key={f.id} className="fell home" data-sel={f.id === sel} cx={X(f.x)} cy={Y(f.z)} r={4}><title>{`${f.name}, ${at(f.tick)}`}</title></circle>)}
      {p.taker.length > 1 && <><path className="taker under" d={path(p.taker)} /><path className="taker" d={path(p.taker)} /><path className="arrow" transform={`translate(${X(end![1][0])} ${Y(end![1][1])}) rotate(${turn})`} d="M-3 0L-12 -5.500V5.500Z" /></>}
      <g className="bell" transform={`translate(${X(r.scenario.bell[0])} ${Y(r.scenario.bell[2])})`}><circle r={8.500} /><path d="M0-5.500C3.200-5.500 3.400-1.500 3.700.6L5 2.800H-5L-3.700.6C-3.400-1.500-3.200-5.500 0-5.500ZM-1.500 3.600h3v1.400h-3z" /></g>
      {pins.map(q => <Badge key={q.no} {...q} />)}
    </svg>
    <ul className="map-key">
      {p.taker.length > 1 && <Key text="Who took the bell"><path className="taker" d="M-8 0H3" /><path className="arrow" d="M8 0L0-4V4Z" /></Key>}
      {p.ways.length > 0 && <Key text={p.taker.length > 1 ? 'Other raiders' : 'Their way in'}><path className="way" d="M-8 0H8" /></Key>}
      {foes.length > 0 && <Key text="Raiders down"><path className="fell raid" d="M-3.500-3.500l7 7m0-7l-7 7" /></Key>}
      {ours.length > 0 && <Key text="Your people down"><circle className="fell home" r={4} /></Key>}
      {gone.length > 0 && <Key text="Broke or fell"><rect className="piece" data-gone="true" x={-6} y={-3} width={12} height={6} /></Key>}
      {p.engines.some(e => e.raid && e.x > x0 && e.x < x1 && e.z > z0 && e.z < z1) && <Key text="Their engines"><path className="engine raid" d="M0-6l6 6l-6 6l-6-6z" /></Key>}
      {inside.length > 0 && <li className="dim">Press a mark to see that moment.</li>}
    </ul>
  </figure>;
}

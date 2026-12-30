'use client';

import { memo, useId, useRef, useState, type PointerEvent } from 'react';
import { isBuilding, sizeOf, SPEC, type Piece, type Rect, type Scenario } from '../../sim/model.ts';
import type { Ledger } from '../../sim/village.ts';
import { TRADES, withinArea, workArea } from '../../sim/villagers.ts';
import { buildPicture } from '../portraits.ts';
import { order, useGame } from '../store.ts';
import { BuildIcon, Icon } from './icons.tsx';
import './WorkArea.css';

type Point = { x: number; z: number };
const box = (r: Rect) => ({ x: r.x0, y: r.z0, width: r.x1 - r.x0, height: r.z1 - r.z0 });
const outline = (r: Rect) => `M${r.x0} ${r.z0}H${r.x1}V${r.z1}H${r.x0}Z`;
const between = (a: Point, b: Point): Rect => ({
  x0: Math.min(a.x, b.x), z0: Math.min(a.z, b.z), x1: Math.max(a.x, b.x), z1: Math.max(a.z, b.z),
});

/** The same orientation as the minimap. Keep the plan in metres so the work
 * boundary and the centre of each building agree at any display size. */
const Plan = memo(function Plan({ land, pieces }: { land: Scenario; pieces: Piece[] }) {
  const grid = useId(), stamp = useId(), yard = land.build;
  const [x, , z] = land.bell;
  return <>
    <defs>
      <pattern id={grid} width="5" height="5" patternUnits="userSpaceOnUse" x={yard.x0} y={yard.z0}>
        <path d="M0 5V0H5" stroke="#332c1b" strokeWidth=".11" opacity=".45" fill="none" />
      </pattern>
      <clipPath id={stamp}><circle r="1.02" /></clipPath>
    </defs>
    <rect {...box(yard)} fill={land.snow ? '#c7e3ef' : '#70885c'} opacity=".58" />
    <path d={`M${x} ${z}c3 11 -3 17 0 ${yard.z1 - z}`} fill="none" stroke="#ffe8b6" strokeWidth="3" opacity=".36" />
    {land.terrain.map(({ c, h, as }, i) => as === 'tree'
      ? <image key={i} x={c[0] - 1} y={c[2] - 1} width="2" height="2" href="/ui/guide/tree-mark.webp" />
      : <rect key={i} x={c[0] - h[0]} y={c[2] - h[2]} width={2 * h[0]} height={2 * h[2]}
          rx={as ? 0 : .5} fill={as === 'step' ? '#978e78' : '#756f59'} stroke="#524935" strokeWidth=".09" />)}
    {land.moats?.map((m, i) => <rect key={i} {...box(m)} fill="#488192" />)}
    <rect {...box(yard)} fill={`url(#${grid})`} />
    {pieces.map(p => {
      const [w, , d] = sizeOf(p);
      const tone = p.kind === 'moat' ? '#488192' : SPEC[p.kind].mat === 'stone' ? '#c9c2ac' : '#996537';
      return <rect key={p.id} x={-w / 2} y={-d / 2} width={w} height={d} transform={`translate(${p.x} ${p.z}) rotate(${-p.yaw})`}
        stroke="#48331e" strokeWidth=".09" fill={tone} />;
    })}
    {pieces.filter(p => isBuilding(p.kind)).map(p => <g key={p.id} transform={`translate(${p.x} ${p.z})`}>
      <circle r="1.09" fill="#ffe8bc" stroke="#492b15" strokeWidth=".14" />
      <image href={buildPicture(p.kind)} x="-1.02" y="-1.02" width="2.04" height="2.04" clipPath={`url(#${stamp})`} />
    </g>)}
    <image x={x - 1.25} y={z - 1.45} width="2.5" height="2.9" href="/woodcuts/crest.webp" />
  </>;
});

export function WorkArea({ L }: { L: Ledger }) {
  const land = useGame(g => g.rec?.scenario), pieces = useGame(g => g.bp.pieces);
  const [start, setStart] = useState<Point>(), [cursor, setCursor] = useState<Point>();
  const held = useRef<number | null>(null), hint = useId();
  if (!land) return null;
  const yard = land.build, { width, height } = box(yard);
  const draft = start && cursor && workArea(between(start, cursor), yard);
  const area = draft ?? L.area ?? yard;
  const trades = TRADES.flatMap(kind => {
    const sites = pieces.filter(p => p.kind === kind);
    return sites.length ? [{ kind, total: sites.length, inside: sites.filter(p => withinArea(area, p.x, p.z)).length }] : [];
  });
  const snap = (x: number, z: number) => ({
    x: Math.min(yard.x1, Math.max(yard.x0, Math.round(x * 2) / 2)),
    z: Math.min(yard.z1, Math.max(yard.z0, Math.round(z * 2) / 2)),
  });
  const point = (e: PointerEvent<HTMLButtonElement>) => {
    const bounds = e.currentTarget.getBoundingClientRect();
    return snap(yard.x0 + (e.clientX - bounds.left) / bounds.width * width,
      yard.z0 + (e.clientY - bounds.top) / bounds.height * height);
  };
  const cancel = () => { held.current = null; setStart(undefined); setCursor(undefined); };
  const finish = (p: Point) => {
    setCursor(p);
    if (!start) { setStart(p); return; }
    const rect = workArea(between(start, p), yard);
    if (!rect) return;
    order({ type: 'area', area: box(rect).width === width && box(rect).height === height ? null : rect });
    cancel();
  };
  const marker = cursor ?? snap((area.x0 + area.x1) / 2, (area.z0 + area.z1) / 2);
  return <div className="work-area">
    <div className="wa-plan">
      <button type="button" className="wa-map" aria-label="Mark the work area" aria-describedby={hint}
        onContextMenu={e => e.preventDefault()}
        onPointerDown={e => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          held.current = e.pointerId;
          const p = point(e); setStart(start ?? p); setCursor(p);
        }}
        onPointerMove={e => { if (start && e.isPrimary) setCursor(point(e)); }}
        onPointerUp={e => { if (held.current === e.pointerId) { held.current = null; finish(point(e)); } }}
        onPointerCancel={e => { if (held.current === e.pointerId) cancel(); }}
        onClick={e => { if (!e.detail) finish(marker); }}
        onKeyDown={e => {
          if (e.key === 'Escape' && start) { e.preventDefault(); cancel(); return; }
          if (!e.key.startsWith('Arrow')) return;
          e.preventDefault();
          const step = e.shiftKey ? 5 : .5;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dz = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          setCursor(snap(marker.x + dx, marker.z + dz));
        }}>
        <svg viewBox={`${yard.x0} ${yard.z0} ${width} ${height}`} aria-hidden="true">
          <Plan land={land} pieces={pieces} />
          <path d={outline(yard) + outline(area)} fillRule="evenodd" fill="#15130e" opacity=".56" />
          <rect {...box(area)} fill="none" stroke={draft ? '#ffe394' : '#094c40'} strokeWidth=".33" />
          <rect {...box(area)} fill="none" stroke="#ffffd6" strokeDasharray=".48 .32" strokeWidth=".12" />
          {start && <circle cx={start.x} cy={start.z} r=".43" fill="#ffe99b" stroke="#382412" strokeWidth=".2" />}
          <path className={cursor ? undefined : 'wa-centre'} transform={`translate(${marker.x} ${marker.z})`}
            d="M-1 0H1M0 -1V1" stroke="#291c10" strokeWidth=".2" />
        </svg>
      </button>
      <div className="wa-key">
        <div><img src="/woodcuts/crest.webp" alt="" width="20" />Bell</div>
        <div>5 m grid</div>
        <div><Icon n="footman" size={19} />Raider camp ↓</div>
      </div>
    </div>
    <div className="wa-info">
      <div className="wa-heading" aria-live="polite">
        <h3>{start ? 'Next corner' : L.area ? 'Marked area' : 'Whole yard'}</h3>
        <output>{+box(area).width.toFixed(2)} × {+box(area).height.toFixed(2)} m</output>
      </div>
      <p id={hint}>{start ? 'Allow at least 1 m each way.' : 'Drag or tap two opposite corners.'}
        <span className="wa-keys"> Arrow keys move the marker. Enter sets a corner.
          <span className="sr-only" aria-live="polite"> Marker {marker.x - yard.x0} m from left, {marker.z - yard.z0} m from top.</span>
        </span></p>
      <div className="wa-sites">
        <strong>Workplaces inside</strong>
        {!trades.length && <span>No workplaces built</span>}
        {trades.map(({ kind, inside, total }) => <span key={kind} className={!inside ? 'bad' : ''} title={SPEC[kind].name}>
          <BuildIcon n={kind} size={24} /><span className="wa-name">{SPEC[kind].name}</span> {inside}/{total}</span>)}
      </div>
      <p>Keep workplaces, repairs and rescues inside. Villagers may cross the line to travel, deliver goods, fight fires or shelter.</p>
      <div className="wa-actions">
        <button type="button" className="btn" disabled={!L.area && !start} onClick={() => { cancel(); order({ type: 'area', area: null }); }}>
          <Icon n="fit" size={18} />Use whole yard</button>
        {start && <button type="button" className="btn" onClick={cancel}>Cancel</button>}
      </div>
    </div>
  </div>;
}

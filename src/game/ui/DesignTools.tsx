'use client';
import { useEffect, useState } from 'react';
import {
  MAX_SLACK,
  FASTEN_COST,
  pieceCost,
  sizeOf,
  linePath,
  fasteningCost,
  pieceLabel,
  riseShare,
  type Blueprint,
  type Fastening,
  type Piece,
  type V3,
} from '../../sim/model.ts';
import { brushPart, measures, sized, shiftParts, resizeParts, turnPart, type Change } from '../workshopEdits.ts';
import { blank, bench, groupAt, half, join, joints, parts, round, type JointChoice } from '../designer.ts';
import { lineRating } from '../../sim/cablePhysics.ts';
import { readStress } from '../stressRead.ts';
import { TUNE } from '../../sim/tune.ts';
import { weight } from '../guide/entries.ts';
import { knots, setLine, lengthOf } from '../ropeEditor.ts';
import { Icon } from './icons.tsx';
import type { Brush, Tool } from './DesignBoard.tsx';
import type { Film } from './DesignScene.tsx';

const labels: Record<Tool, string> = {
  post: 'Post',
  tree: 'Tree',
  beam: 'Log',
  sawn: 'Beam',
  chain: 'Chain',
  plank: 'Deck',
  stone: 'Stone',
  block: 'Great stone',
  brace: 'Brace',
  merlon: 'Panel',
  rope: 'Rope',
  pulley: 'Pulley',
  wire: 'Tripwire',
  link: 'Link',
  select: 'Move',
  erase: 'Remove',
  pan: 'Pan',
  joint: 'Join',
  entry: 'Raider',
};
const photos: Partial<Record<Tool, string>> = {
  ...Object.fromEntries(parts.map((k) => [k, k])),
  merlon: 'trap-panel',
  sawn: 'beam',
  beam: 'post',
  plank: 'trap-deck',
  wire: 'tripwire',
  pulley: 'pulley',
  rope: 'rope',
};
export function ToolChoice({ tool, t, choose, mark }: { tool: Tool; t: Tool; choose: () => void; mark?: boolean }) {
  const image = photos[t];
  return (
    <button
      type="button"
      className="stock-choice"
      aria-label={labels[t]}
      data-focus={mark || undefined}
      data-stock={t}
      aria-pressed={tool === t}
      onClick={choose}
    >
      {image ? (
        <img src={'/ui/icons/' + image + '.webp'} alt="" draggable={false} />
      ) : (
        <Icon n={t === 'chain' ? 'fasten' : t === 'joint' ? 'hammer' : t} size={27} />
      )}
      <span>{labels[t]}</span>
    </button>
  );
}
export function NumberStep({
  label,
  value,
  min,
  max,
  change,
  step = 0.25,
  unit = 'm',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  change: (n: number) => void;
  step?: number;
  unit?: string;
}) {
  const [text, show] = useState(String(value));
  useEffect(() => show(String(value)), [value]);
  function set(next: number) {
    if (Number.isFinite(next) && next !== value) change(round(Math.max(min, Math.min(max, next))));
    show(String(value));
  }
  return (
    <div className="bench-nudge">
      <label>{label}</label>
      <button
        type="button"
        className="btn"
        aria-label={'Decrease ' + label}
        disabled={value <= min}
        onClick={() => set(value - step)}
      >
        −
      </button>
      <input
        aria-label={label}
        type="number"
        step="any"
        min={min}
        max={Number.isFinite(max) ? max : undefined}
        value={text}
        onChange={(e) => show(e.target.value)}
        onBlur={() => set(text.trim() === '' ? value : Number(text))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            show(String(value));
            e.currentTarget.value = String(value);
            e.stopPropagation();
          }
        }}
      />
      <span>{unit}</span>
      <button
        type="button"
        className="btn"
        aria-label={'Increase ' + label}
        disabled={value >= max}
        onClick={() => set(value + step)}
      >
        +
      </button>
    </div>
  );
}
function Dimensions({ p, fit, change }: { p: Piece; fit?: boolean; change: (axis: 0 | 1 | 2, n: number) => void }) {
  return measures(p).map(([label, axis, step]) =>
    fit && !axis ? null : (
      <NumberStep
        key={axis}
        label={label}
        value={sizeOf(p)[axis]}
        min={0.05}
        max={Infinity}
        change={(n) => change(axis, n)}
        step={step}
      />
    ),
  );
}
export function changeCut(brush: Brush, axis: 0 | 1 | 2, n: number) {
  const cut = sized(brushPart(blank(), brush), axis, n).cut!;
  return { ...brush, cuts: { ...brush.cuts, [brush.stock]: cut }, ...(brush.stock === 'post' && { postHeight: cut[1] }) };
}
export function StockControls({ brush, set }: { brush: Brush; set: (b: Brush) => void }) {
  const { stock, yaw, roll, foot } = brush;
  const p = brushPart(blank(), brush),
    fit = stock === 'brace' && !brush.manual;
  return (
    <div className="bench-stack">
      {!p.tree && !fit && (
        <b>
          {Math.round(weight(p.kind) * riseShare(p))} kg · {pieceCost(p)} credits
          {foot && (stock === 'post' || stock === 'brace') ? ' + ' + FASTEN_COST.iron + ' foot' : ''}
        </b>
      )}
      {stock === 'brace' && (
        <label className="bench-check">
          <input type="checkbox" checked={fit} onChange={(e) => set({ ...brush, manual: !e.target.checked })} />
          Fit both ends with iron
        </label>
      )}
      <Dimensions p={p} fit={fit} change={(i, n) => set(changeCut(brush, i, n))} />
      {!fit && ['post', 'brace'].includes(stock) && (
        <label className="bench-check">
          <input type="checkbox" checked={foot} onChange={(e) => set({ ...brush, foot: e.target.checked })} /> Fix foot with iron
        </label>
      )}
      {!fit && !['tree', 'post'].includes(stock) && (
        <button className="btn" onClick={() => set({ ...brush, yaw: (yaw + 90) % 360 })}>
          <Icon n="turn" size={20} /> Turn · {yaw}°
        </button>
      )}
      {!fit && stock === 'brace' && (
        <button className="btn" onClick={() => set({ ...brush, roll: -roll })}>
          Reverse slope
        </button>
      )}
      <small>
        {fit
          ? 'Pick two supports or a post and the ground. Drag either end later with Move.'
          : stock === 'sawn'
            ? 'A flat face for a crossbeam or track. Use Log for a round piece that rolls.'
            : stock === 'beam'
              ? 'Round timber. Rolls freely on a slope.'
              : stock === 'tree'
                ? 'Rooted all the way down. A tree won’t move under load.'
                : stock === 'post' || stock === 'brace'
                  ? 'Plant one at a time. Join it to other wood at a contact square.'
                  : stock === 'plank'
                    ? 'Loose by default. Lay stones on top or attach ropes at the edges.'
                    : stock === 'block' || stock === 'stone'
                      ? 'Stones stay loose on a deck. Press Test to see where they land.'
                      : stock === 'merlon'
                        ? 'An upright wooden panel. Join panels to form the sides of a box.'
                        : 'Front view sets the height. Top view sets the depth.'}
      </small>
    </div>
  );
}

type Inspector = {
  bp: Blueprint;
  piece?: Piece;
  rope?: Fastening;
  film?: Film;
  edit: (bp: Blueprint | string, id?: string) => boolean;
  activate: (t: Tool, id?: string) => void;
  remove: (id: string) => void;
  copy: (p: Piece) => void;
  step: number;
  ids: string[];
  apply: (v: Change, id?: string) => void;
  multi: boolean;
  addMore: (b: boolean) => void;
  reflect: () => void;
};
export function Selection({
  bp,
  piece: p,
  rope: f,
  film,
  edit,
  activate,
  remove,
  copy,
  step,
  ids,
  apply,
  multi,
  addMore,
  reflect,
}: Inspector) {
  const label = (id: string) =>
    id === 'ground'
      ? 'Ground'
      : pieceLabel(
          id,
          bp.pieces.find((p) => p.id === id),
        );
  if (f?.cable) {
    const gauge = film && readStress(film.rec, film.tick, 'live');
    const rating = lineRating(f.cable.material, TUNE.rope.limit);
    const load = gauge ? gauge.tie(f.id, (film?.tension[f.id] ?? 0) / rating) * rating : undefined;
    const feel =
      load === undefined
        ? ''
        : load < 1
          ? 'Loose'
          : load > rating * 0.75
            ? 'Straining'
            : load > rating * 0.35
              ? 'Heavy pull'
              : 'Light pull';
    const c = f.cable;
    const change = (next: Fastening) => edit(setLine(bp, bench, next), f.id);
    const connected = groupAt(bp, f);
    const path = linePath(f, bp.pieces);
    const ceiling = MAX_SLACK - (f.rig?.payout ?? 0);
    return (
      <div className="bench-stack bench-rope">
        <b>
          {knots(f)
            .map((k) => label(k.id))
            .join(' → ')}
        </b>
        <small>Holds {(rating / 1000).toFixed(1)} kN before strain</small>
        {c.via && <small>Both sides share one length of rope.</small>}
        {film ? (
          load !== undefined ? (
            <>
              <b title={Math.round(load) + ' N'}>
                {feel} · {Math.round((load / rating) * 100)}% of limit
              </b>
              {!!gauge?.fatigue(f.id) && <small>Strain · {Math.ceil(gauge.fatigue(f.id) * 100)}%</small>}
            </>
          ) : (
            <small>Return to Live to read the pull.</small>
          )
        ) : (
          <>
            {f.rig?.wire && (
              <b className="line-group">
                Tripwire · {connected.length} {connected.length === 1 ? 'rope' : 'ropes'}
              </b>
            )}
            <div className="bench-row">
              {(['rope', 'chain'] as const).map((material) => (
                <button
                  className="btn"
                  key={material}
                  aria-pressed={(c.material ?? 'rope') === material}
                  onClick={() => change({ ...f, cable: { ...c, material } })}
                >
                  {material === 'rope' ? 'Rope' : 'Chain'}
                </button>
              ))}
              <small>{fasteningCost(f, bp.pieces)} credits</small>
            </div>
            <NumberStep
              label="Line length"
              value={+lengthOf(bp.pieces, f).toFixed(3)}
              min={+path.toFixed(3)}
              max={+(path + ceiling).toFixed(3)}
              step={0.1}
              change={(n) => change({ ...f, cable: { ...c, slack: round(Math.min(ceiling, Math.max(0, n - path))) } })}
            />
            <div className="line-values">
              <NumberStep
                label="Slack"
                value={c.slack ?? 0}
                min={0}
                max={ceiling}
                step={0.1}
                change={(slack) => change({ ...f, cable: { ...c, slack } })}
              />
              {f.rig?.wire && (
                <NumberStep
                  label="Let out"
                  value={f.rig.payout ?? 0}
                  min={0.05}
                  max={Math.max(0.05, MAX_SLACK - (c.slack ?? 0))}
                  change={(payout) => change({ ...f, rig: { ...f.rig!, payout } })}
                />
              )}
            </div>
            {f.rig?.wire && (
              <>
                <small>Slack is loose rope at the start. When the wire trips, both ends stay tied and more rope comes out.</small>
                <button className="btn link-another" onClick={() => activate('link', f.id)}>
                  Link another rope
                </button>
                <div className="bench-row">
                  <button className="btn" onClick={() => activate('wire', f.id)}>
                    Redraw
                  </button>
                  <button className="btn" onClick={() => change({ ...f, rig: undefined })}>
                    Unlink
                  </button>
                </div>
              </>
            )}
            {!f.rig?.wire && (
              <>
                <small>Slack gives the rope room to move before it pulls tight.</small>
                <button className="btn" onClick={() => activate('wire', f.id)}>
                  Link tripwire
                </button>
              </>
            )}
            {c.via ? (
              <button className="btn" onClick={() => change({ ...f, cable: { ...c, via: undefined } })}>
                Remove pulley
              </button>
            ) : (
              <button className="btn" onClick={() => activate('pulley', f.id)}>
                Add pulley
              </button>
            )}
            <button className="btn" onClick={() => remove(f.id)}>
              Remove rope
            </button>
          </>
        )}
      </div>
    );
  }
  if (!p)
    return film ? (
      <small>Pick a rope to read its current length and tension.</small>
    ) : (
      <small>Choose a part to place. Select it again with Move to change its position or inspect its joints.</small>
    );
  const contacts = joints(bp).filter((j) => j.a === p.id || j.b === p.id);
  const move = (next: Piece) => apply(turnPart(bp, next), p.id);
  const ties = bp.fastenings.filter((f) => f.cable && knots(f).some((k) => k.id === p.id));
  return (
    <div className="bench-stack">
      <b>
        {label(p.id)} · {p.tree ? 'Rooted' : Math.round(weight(p.kind) * riseShare(p)) + ' kg · ' + pieceCost(p) + ' credits'}
      </b>
      {!film && (
        <>
          <div className="bench-row">
            <button className="btn" aria-pressed={multi} onClick={() => addMore(!multi)}>
              {ids.length > 1 ? ids.length + ' selected' : 'Select several'}
            </button>
            <button className="btn" onClick={reflect}>
              Mirror
            </button>
          </div>
          {ids.length > 1 && <small>Move together. Size edits apply to matching parts.</small>}
          <Dimensions p={p} change={(i, n) => apply(resizeParts(bp, ids, i, n), p.id)} />
          {(['x', 'y', 'z'] as const).map((key, i) =>
            key === 'y' && p.tree ? null : (
              <NumberStep
                key={key}
                label={['Across', 'Height', 'Depth'][i]}
                value={p[key]}
                min={[-10, half(p)[1], -7][i]}
                max={[10, Infinity, 7][i]}
                step={step}
                change={(value) => {
                  const d: V3 = [0, 0, 0];
                  d[i] = value - p[key];
                  apply(shiftParts(bp, ids, d), p.id);
                }}
              />
            ),
          )}
          {p.kind !== 'post' && (
            <NumberStep
              label="Turn"
              value={p.yaw}
              min={-360}
              max={360}
              unit="°"
              step={15}
              change={(yaw) => move({ ...p, yaw })}
            />
          )}
          {p.kind === 'brace' && (
            <NumberStep
              label="Tilt"
              value={p.roll ?? 0}
              min={-90}
              max={90}
              unit="°"
              step={5}
              change={(roll) => move({ ...p, roll })}
            />
          )}
          {contacts.map((j) => (
            <label key={j.a + j.b} className="bench-joint">
              {label(j.a === p.id ? j.b : j.a)}
              <select
                aria-label={'Joint to ' + label(j.a === p.id ? j.b : j.a)}
                value={j.tie?.pivot ? 'pin' : (j.tie?.kind ?? 'free')}
                onChange={(e) => edit(join(bp, j, e.target.value as JointChoice), p.id)}
              >
                <option value="free">Loose</option>
                {j.stone ? (
                  <option value="mortar">Mortar</option>
                ) : (
                  <>
                    <option value="iron">Iron</option>
                    <option value="pin">Pin · swivel</option>
                    <option value="rope">Lash</option>
                  </>
                )}
              </select>
            </label>
          ))}
          {ties.map((f) => (
            <button key={f.id} className="btn" onClick={() => activate('select', f.id)}>
              {f.rig?.wire ? 'Linked ' : ''}
              {f.cable?.material === 'chain' ? 'Chain' : 'Rope'} · {label(p.id === f.a ? f.b : f.a)}
            </button>
          ))}
          <div className="bench-row">
            <button className="btn" onClick={() => copy(p)}>
              Copy
            </button>
            <button className="btn" onClick={() => remove(p.id)}>
              Remove
            </button>
          </div>
        </>
      )}
    </div>
  );
}

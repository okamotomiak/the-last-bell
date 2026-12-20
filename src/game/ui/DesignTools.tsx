'use client';
import { useEffect, useState } from 'react';
import {
  MAX_SLACK,
  POST_HEIGHTS,
  pieceLabel,
  riseShare,
  type Blueprint,
  type Fastening,
  type Piece,
  type V3,
} from '../../sim/model.ts';
import { bench, groupAt, half, join, joints, parts, round, setPart, type JointChoice } from '../designer.ts';
import { TUNE } from '../../sim/tune.ts';
import { weight } from '../guide/entries.ts';
import { knots, lengthOf, setLine } from '../ropeEditor.ts';
import { Icon } from './icons.tsx';
import type { Brush, Tool } from './DesignBoard.tsx';
import type { Film } from './DesignScene.tsx';

const labels: Record<Tool, string> = {
  post: 'Post',
  tree: 'Tree',
  beam: 'Beam',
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
        <Icon n={t === 'joint' ? 'fasten' : t} size={27} />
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
        max={max}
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
function PostHeight({ height, change }: { height: number; change: (n: number) => void }) {
  return (
    <div className="bench-row" role="group" aria-label="Post height">
      {POST_HEIGHTS.map((n) => (
        <button key={n} className="btn" aria-pressed={height === n} onClick={() => change(n)}>
          {n} m
        </button>
      ))}
    </div>
  );
}
export function StockControls({ brush, set }: { brush: Brush; set: (b: Brush) => void }) {
  const { stock, yaw, roll, postHeight, foot } = brush;
  return (
    <div className="bench-stack">
      {stock === 'post' && (
        <>
          <b>Post height</b>
          <PostHeight height={postHeight} change={(n) => set({ ...brush, postHeight: n })} />
        </>
      )}
      {['post', 'brace'].includes(stock) && (
        <label className="bench-check">
          <input type="checkbox" checked={foot} onChange={(e) => set({ ...brush, foot: e.target.checked })} /> Fix foot with
          iron
        </label>
      )}
      {!['tree', 'post'].includes(stock) && (
        <button className="btn" onClick={() => set({ ...brush, yaw: (yaw + 90) % 360 })}>
          <Icon n="turn" size={20} /> Turn · {yaw}°
        </button>
      )}
      {stock === 'brace' && (
        <button className="btn" onClick={() => set({ ...brush, roll: -roll })}>
          Reverse slope
        </button>
      )}
      <small>
        {stock === 'tree'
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
};
export function Selection({ bp, piece: p, rope: f, film, edit, activate, remove, copy, step }: Inspector) {
  const label = (id: string) =>
    id === 'ground'
      ? 'Ground'
      : pieceLabel(
          id,
          bp.pieces.find((p) => p.id === id),
        );
  if (f?.cable) {
    const load = film?.tension[f.id];
    const feel =
      load === undefined
        ? ''
        : load < 1
          ? 'Loose'
          : load > TUNE.rope.limit * 0.75
            ? 'Straining'
            : load > TUNE.rope.limit * 0.35
              ? 'Heavy pull'
              : 'Light pull';
    const c = f.cable;
    const change = (next: Fastening) => edit(setLine(bp, bench, next), f.id);
    const connected = groupAt(bp, f);
    const ceiling = MAX_SLACK - (f.rig?.payout ?? 0);
    return (
      <div className="bench-stack bench-rope">
        <b>
          {knots(f)
            .map((k) => label(k.id))
            .join(' → ')}
        </b>
        <small>
          {lengthOf(bp.pieces, f).toFixed(2)} m long{c.via ? ' · shared across the pulley' : ''}
        </small>
        {film ? (
          film.tick === film.end && load !== undefined ? (
            <b title={Math.round(load) + ' N'}>{feel}</b>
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
                <small>
                  Slack is loose rope at the start. When the wire trips, both ends stay tied and more rope comes out.
                </small>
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
  const move = (next: Piece) => edit(setPart(bp, next), p.id);
  const ties = bp.fastenings.filter((f) => f.cable && knots(f).some((k) => k.id === p.id));
  return (
    <div className="bench-stack">
      <b>
        {label(p.id)} · {p.tree ? 'Rooted' : Math.round(weight(p.kind) * riseShare(p)) + ' kg'}
      </b>
      {!film && (
        <>
          {p.kind === 'post' && !p.tree && (
            <PostHeight
              height={p.postHeight ?? 2.4}
              change={(n) => {
                const d = n / (p.postHeight ?? 2.4);
                const adjusted = {
                  ...bp,
                  fastenings: bp.fastenings.map((f) => {
                    if (!f.cable) return f;
                    const fit = (id: string, k: V3): V3 => (id === p.id ? [k[0], round(k[1] * d), k[2]] : k);
                    const c = f.cable;
                    return {
                      ...f,
                      cable: {
                        ...c,
                        a: fit(f.a, c.a),
                        b: fit(f.b, c.b),
                        ...(c.via && { via: { ...c.via, point: fit(c.via.id, c.via.point) } }),
                      },
                    };
                  }),
                };
                edit(setPart(adjusted, { ...p, postHeight: n, y: round(p.y - half(p)[1] + n / 2) }), p.id);
              }}
            />
          )}
          {(['x', 'y', 'z'] as const).map((key, i) =>
            key === 'y' && p.tree ? null : (
              <NumberStep
                key={key}
                label={['Across', 'Height', 'Depth'][i]}
                value={p[key]}
                min={[-10, half(p)[1], -7][i]}
                max={[10, 8 - half(p)[1], 7][i]}
                step={step}
                change={(value) => move({ ...p, [key]: value })}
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
              {f.rig?.wire ? 'Linked rope' : 'Rope'} · {label(p.id === f.a ? f.b : f.a)}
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

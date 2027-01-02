'use client';
import { useEffect, useState } from 'react';
import {
  MAX_SLACK,
  groundDeckAngle,
  type JointStops,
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
  type Rect,
  type V3,
} from '../../sim/model.ts';
import { canRound, canTilt, RIM, SPEC, spillAngle } from '../../sim/model.ts';
import { brushPart, dressStones, raiseSides, groundHinged, leanPart, measures, sized, shiftParts, resizeParts, tiltPart, turnPart, type Change } from '../workshopEdits.ts';
import { blank, room, groupAt, half, join, joints, round, type JointChoice } from '../designer.ts';
import { lineRating } from '../../sim/cablePhysics.ts';
import { readStress } from '../stressRead.ts';
import { TUNE } from '../../sim/tune.ts';
import { purchaseOf } from '../tackles.ts';
import { weight } from '../guide/entries.ts';
import { isJoin, knots, rehang, removePulley, setLine, lengthOf } from '../ropeEditor.ts';
import { BuildIcon } from './icons.tsx';
import { workshopWoodcut } from '../portraits.ts';
import { toolHelp } from './designHints.ts';
import { jointHelp, jointHint, jointOptions, jointValue } from './jointHelp.ts';
import type { Brush, Tool } from './DesignBoard.tsx';
import type { Film } from './DesignScene.tsx';

import {
  fittings,
  PLATE_LOAD,
  type Fitting,
  type Gear,
  fitGear,
  liquid,
  cartBrake,
  movingGear,
  triggers,
  weightOfGear,
  cordStart,
  cordEnd,
  cordId,
} from '../../sim/fittings.ts';
import { RAIL_RATE, railCost, editRails, firstRun, railPoint, railProfile, startHeight, spans, trackIssue } from '../../sim/rail.ts';
import { orientCask, configureGear, spikeFace } from '../workshopEdits.ts';
import { canSpike, faceNames, spikeCost } from '../../sim/spikes.ts';
const mass = (p: Piece) => (p.gear ? weightOfGear(p) : Math.round(weight(p.kind) * riseShare(p)));
export const labels: Record<Tool, string> = {
  ...(Object.fromEntries(Object.entries(fittings).map(([k, v]) => [k, v.label])) as Record<Fitting, string>),
  signal: 'Cord',
  post: 'Post',
  gate: 'Gate',
  logroll: 'Log rack',
  beam: 'Log',
  sawn: 'Beam',
  chain: 'Chain',
  plank: 'Deck',
  stone: 'Stone',
  block: 'Great stone',
  arch: 'Arch',
  wedge: 'Arch stone',
  sand: 'Sand bed',
  brace: 'Brace',
  merlon: 'Panel',
  rope: 'Rope',
  pulley: 'Pulley',
  wire: 'Tripwire',
  link: 'Link',
  select: 'Select',
  erase: 'Remove',
  pan: 'Pan',
  joint: 'Join',
  spikes: 'Spikes',
  entry: 'Raider',
  route: 'Draw path',
};
export function ToolChoice({ tool, t, choose, mark, requirement }: { tool: Tool; t: Tool; choose: () => void; mark?: boolean; requirement?: string }) {
  return (
    <button
      type="button"
      className="stock-choice"
      aria-label={labels[t]}
      aria-description={requirement ? requirement + '. You can still design and test. ' + toolHelp[t] : toolHelp[t]}
      data-focus={mark || undefined}
      data-stock={t}
      aria-pressed={tool === t}
      onClick={choose}
    >
      <BuildIcon n={workshopWoodcut(t)} size={40} />
      <span>{labels[t]}</span>
      {requirement && <small className="warm">{requirement}</small>}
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
  // Handles leave exact angles. The field shows two decimals, and leaving it untouched keeps the exact one.
  const tidy = String(+value.toFixed(2));
  const [text, show] = useState(tidy);
  useEffect(() => show(tidy), [tidy]);
  function set(next: number) {
    if (Number.isFinite(next) && next !== value) change(round(Math.max(min, Math.min(max, next))));
    show(tidy);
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
        onBlur={() => set(text.trim() === '' || text === tidy ? value : Number(text))}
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
export function PlateLoad({ value, change }: { value: number; change: (kg: number) => void }) {
  return <NumberStep label="Trip load" value={value} {...PLATE_LOAD} unit="kg" step={10} change={change} />;
}

function RotationStops({ tie, part, change }: {
  tie: Fastening;
  part: Piece;
  change: (stops?: JointStops) => void;
}) {
  const start = groundDeckAngle(tie, part);
  const stops: JointStops = tie.stops ?? (tie.pivot
    ? { axes: [90, 90, 90], free: true }
    : { min: start === undefined ? -90 : 0, max: 90 });
  const free = !!stops.free;
  function toggle() {
    if (!free) return change({ ...stops, free: true });
    // The player may have changed the starting pose while the stops were off.
    change('axes' in stops ? { axes: stops.axes } : {
      min: Math.min(stops.min, start ?? 0), max: Math.max(stops.max, start ?? 0),
    });
  }
  return (
    <div className="bench-stops">
      <div className="bench-row">
        <label className="bench-check">
          <input type="checkbox" checked={free} onChange={toggle} />
          Free rotation
        </label>
        {tie.stops && <button type="button" className="btn" onClick={() => change()}>Reset stops</button>}
      </div>
      {free ? (
        <small>{tie.pivot ? 'Turns on all three axes.' : 'Swings around the axle without stops.'} Solid objects still block motion.</small>
      ) : 'axes' in stops ? (
        <>
          {/* The bench labels world up as Z and depth as Y. */}
          {[0, 2, 1].map((axis, i) => (
            <NumberStep key={axis} label={'XYZ'[i] + ' limit'} value={stops.axes[axis]} min={0} max={180} unit="°" step={5}
              change={n => {
                const axes: V3 = [...stops.axes];
                axes[axis] = n;
                change({ axes });
              }} />
          ))}
          <small>Each angle applies both ways on {pieceLabel(part.id, part)}’s local axes. Set 0° to lock an axis or 180° to let it spin.</small>
        </>
      ) : (
        <>
          <NumberStep label="Lower stop" value={stops.min} min={start === undefined ? -180 : 0}
            max={Math.min(start ?? 0, stops.max - 1)} step={5} unit="°" change={min => change({ ...stops, min })} />
          <NumberStep label="Upper stop" value={stops.max} min={Math.max(start ?? 0, stops.min + 1)}
            max={180} step={5} unit="°" change={max => change({ ...stops, max })} />
          <small>{start === undefined ? 'Angles count from the starting pose. Negative and positive swing opposite ways.'
            : '0° is flat, 90° upright, 180° flat on the other side. Keep the start angle between the stops.'}</small>
        </>
      )}
    </div>
  );
}

const StoneShape = ({ round, set }: { round: boolean; set: (round: boolean) => void }) => (
  <div className="bench-row" role="group" aria-label="Stone shape">
    <button type="button" className="btn" aria-pressed={!round} onClick={() => round && set(false)}>Squared</button>
    <button type="button" className="btn" aria-pressed={round} onClick={() => round || set(true)}>Round</button>
  </div>
);
const EDGES = ['Left end', 'Right end', 'Back side', 'Front side'];
/** Six buttons, one for each side, named by where that side faces now. */
function SpikeSides({ p, set }: { p: Piece; set: (face: number, on: boolean) => void }) {
  const price = spikeCost(p), names = faceNames(p);
  return (
    <div className="spike-sides" role="group" aria-label="Spikes">
      <small>{price ? `Spikes · ${price} ${price === 1 ? 'credit' : 'credits'}` : 'Spikes. Pick a side.'}</small>
      {names.map((name, i) => {
        const on = !!((p.spikes ?? 0) & (1 << i));
        return <button key={i} type="button" className="btn" aria-pressed={on} onClick={() => set(i, !on)}>{name}</button>;
      })}
    </div>
  );
}
/** Four tappable edges drawn as the deck looks from above, turned with it. */
function DeckSides({ p, set }: { p: Piece; set: (rim: number[]) => void }) {
  const rim = p.rim ?? [0, 0, 0, 0], h = Math.max(...rim) || .15;
  const ball = SPEC.stone.size[1], log = SPEC.beam.size[1];
  const tip = (r: number) => { const a = spillAngle(r / 2, h); return a >= 90 ? 'stays at any tilt' : `rolls over past ${Math.round(a)}°`; };
  return (
    <div className="deck-sides" role="group" aria-label="Raised sides">
      <div className="deck-plan" style={{ transform: `rotate(${-p.yaw}deg)` }}>
        {EDGES.map((label, i) => (
          <button key={i} type="button" className={'edge e' + i} aria-label={label} aria-pressed={!!rim[i]}
            onClick={() => set(rim.map((v, k) => (k === i ? (v ? 0 : h) : v)))} />
        ))}
      </div>
      <label>
        Sides {Math.round(h * 100)} cm
        <input type="range" min={RIM.min * 100} max={RIM.max * 100} step={RIM.step * 100} value={Math.round(h * 100)}
          onChange={(e) => set(rim.some((v) => v) ? rim.map((v) => (v ? +e.target.value / 100 : 0)) : rim)} />
      </label>
      <small>{rim.some((v) => v) ? `A ${ball * 100} cm ball ${tip(ball)}. A beam ${tip(log)}.` : 'Tap an edge to raise a side.'}</small>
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
function RailControls({ g, update }: { g: Gear; update: (g: Gear) => void }) {
  const [selection, select] = useState(0);
  const [error, explain] = useState('');
  const extra = g.sections ?? [],
    all = spans(g),
    index = Math.min(selection, extra.length);
  const span = all[index],
    first = firstRun(g),
    length = g.travel!;
  const heights = [startHeight(g)];
  for (const part of all) heights.push(round(heights[heights.length - 1] + part.rise));
  const { points, legs } = railProfile(g);
  const peak = Math.max(...heights, 1);
  const scale = 53 / peak;
  const xy = (x: number, y: number) => [11 + x * (218 / length), 67 - (y + heights[0]) * scale];
  const from = all.slice(0, index).reduce((a, b) => a + b.run, 0);
  const step = (target: number) => {
    select(target);
    explain('');
  };
  function send(next: Gear, focus = index) {
    const invalid = trackIssue(next);
    if (invalid) return explain(invalid);
    step(focus);
    update(next);
  }
  function change(run: number, rise: number) {
    const parts = extra.slice();
    parts[index - 1] = { run, rise: round(rise) };
    send(editRails(g, first, parts));
  }
  function append() {
    const run = round(Math.min(2, 30 - length));
    send(editRails(g, first, [...extra, { run, rise: 0 }]), all.length);
  }
  const end = heights[index + 1],
    start = heights[index],
    maxRun = round(30 - length + span.run);
  const remaining = extra.slice(index);
  let floor = 0,
    total = 0;
  for (const part of remaining) {
    total += part.rise;
    floor = Math.max(floor, -total);
  }
  const maxSlope = Math.floor(span.run * 0.75 * 100) / 100;
  return (
    <section className="bench-track">
      <div className="track-title">
        <b>Track · {length} m</b>
        <span>{legs.length * 2} posts</span>
      </div>
      <svg viewBox="0 0 240 76" role="img" aria-label={'Rail heights in metres, ' + heights.join(', ')}>
        <path d="M5 67H235" stroke="#9f8053" />
        {legs.map(({ x, y }, i) => (
          <line key={i} x1={xy(x, y)[0]} x2={xy(x, y)[0]} y1={xy(x, y)[1]} y2="67" stroke="#97714a" strokeWidth="3" />
        ))}
        {points.slice(1).map((p, i) => {
          const a = points[i],
            mid = (a.x + p.x) / 2;
          return (
            <line
              key={i}
              x1={xy(a.x, a.y)[0]}
              y1={xy(a.x, a.y)[1]}
              x2={xy(p.x, p.y)[0]}
              y2={xy(p.x, p.y)[1]}
              stroke={mid >= from && mid < from + span.run ? '#ffc763' : '#c5baa6'}
              strokeWidth="3"
              strokeLinecap="round"
            />
          );
        })}
        {all.map((s, i) => {
          const z = all.slice(0, i).reduce((a, r) => a + r.run, 0);
          const [x, y] = xy(z, railPoint(points, z).y);
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="4" fill="#192524" stroke="#f5cd83" strokeWidth="2" />
              <rect
                x={x}
                data-label={'Section ' + (i+1)}
                aria-description="Select this stretch of rail to edit its length and slope. The red mark shows the cart stop."
                width={(218 * s.run) / length}
                height="76"
                fill="transparent"
                onClick={() => step(i)}
                style={{ cursor: 'pointer' }}
              />
            </g>
          );
        })}
        <path d={'M' + xy(g.stop!, railPoint(points, g.stop!).y).join(' ') + 'v-10'} stroke="#f28c68" strokeWidth="4" />
      </svg>
      <div className="bench-row track-select">
        <button className="btn" aria-label="Previous section" disabled={!index} onClick={() => step(index - 1)}>
          ‹
        </button>
        <b>
          Section {index + 1} of {all.length}
        </b>
        <button className="btn" aria-label="Next section" disabled={index === extra.length} onClick={() => step(index + 1)}>
          ›
        </button>
      </div>
      {index === 0 ? (
        <>
          <NumberStep
            label="Track"
            value={first}
            min={extra.length ? 0.5 : 0.1}
            max={maxRun}
            change={(n) => send(editRails({ ...g, drop: Math.min(g.drop!, Math.floor(0.75 * n * 100) / 100) }, n, extra))}
          />
          <NumberStep label="Rail drop" value={g.drop!} min={0} max={maxSlope} change={(drop) => send({ ...g, drop })} />
          <NumberStep
            label="End height"
            value={g.endHeight ?? 0}
            min={round(floor)}
            max={Infinity}
            change={(endHeight) => send({ ...g, endHeight })}
          />
        </>
      ) : (
        <>
          <NumberStep
            label="Run"
            value={span.run}
            min={Math.max(0.5, Math.ceil((Math.abs(span.rise) / 0.75) * 100) / 100)}
            max={maxRun}
            change={(n) => change(n, span.rise)}
          />
          <div className="bench-row track-grade">
            <button
              className="btn"
              aria-pressed={span.rise < 0}
              disabled={start <= floor}
              onClick={() => change(span.run, -Math.min(start - floor, 1, maxSlope))}
            >
              Down
            </button>
            <button
              className="btn"
              aria-pressed={span.rise === 0}
              disabled={start < floor}
              onClick={() => change(span.run, 0)}
            >
              Level
            </button>
            <button
              className="btn"
              aria-pressed={span.rise > 0}
              onClick={() => change(span.run, Math.max(floor - start, Math.min(1, maxSlope)))}
            >
              Up
            </button>
          </div>
          <NumberStep
            label="End height"
            value={end}
            min={round(Math.max(floor, start - maxSlope))}
            max={round(start + maxSlope)}
            change={(n) => change(span.run, n - start)}
          />
        </>
      )}
      <small>
        Track timber · {railCost(g)} credits at {RAIL_RATE}/m<br />
        {start} → {end} m · {span.rise ? (span.rise > 0 ? 'rise ' : 'drop ') + Math.abs(span.rise) + ' m' : 'level'}
      </small>
      <div className="bench-row track-grade">
        <button className="btn" disabled={length > 29.5} onClick={append}>
          + Add rail
        </button>
        {index > 0 && (
          <button
            className="btn"
            onClick={() =>
              send(
                editRails(
                  g,
                  first,
                  extra.filter((_, i) => i !== index - 1),
                ),
                index - 1,
              )
            }
          >
            Remove
          </button>
        )}
      </div>
      {error && (
        <small className="track-alert" role="alert">
          {error}
        </small>
      )}
      <small>
        {index === 0 && !extra.length
          ? 'Raiders can vault waist-high rails. Axemen can break the track between posts.'
          : 'Each rail starts where the last one ends. A steep climb can send the cart back.'}
      </small>
    </section>
  );
}

function GearSettings({ p, update, braked, orient }: { orient: (sideways: boolean) => void; p: Piece; update: (gear: Gear) => void; braked?: boolean }) {
  const g = p.gear!;
  const patch = (changes: Partial<Gear>) => update({ ...g, ...changes });
  const check = (key: 'lowAim' | 'fireBolt' | 'armor' | 'follow' | 'latch' | 'winch' | 'framed', name: string) => (
    <label className="bench-check">
      <input type="checkbox" checked={!!g[key]} onChange={(e) => patch({ [key]: e.target.checked })} />
      {name}
    </label>
  );
  const hint: Record<Fitting, string> = {
    plate: 'Links fire when raiders on the plate weigh enough. A lone footman weighs roughly 80 kg.',
    trip: 'A raider crossing this span pulls every connected cord.',
    lever: 'Call a guard or mason to pull this lever during a raid.',
    contact: 'The first moving gate or cart to touch this switch pulls the cord.',
    ring: 'Ropes tied here share the load. A stretch that holds up several of them carries all of their weight.',
    dog: 'Fast bite · 3 health. Alone it bites either side or runs away. Two or more together hunt as a pack and spare your people.',
    bear: 'Heavy swipe · 9 health. Pen it behind a gate. It attacks either side or flees if nobody is in reach.',
    alarm: 'Connect a trigger to ring the bell and raise its flag.',
    water: 'Spilled water puts out nearby fires.',
    smokePot: 'Break it with a hard landing or a falling weight. Smoke blocks sight for both sides.',
    brazier: 'A standing bowl holds the coals. Tip or drop it onto wood or oil to start a fire.',
    powderKeg: 'Light the barrel to start a three-second fuse. Water can put it out.',
    pitch: 'Light spilled oil with a brazier or fire bolt.',
    bow: 'One shot per raid. A fire bolt can ignite wood or spilled oil where it lands.',
    cart: g.drop === undefined ? 'Moving cover. Iron armor trades speed for protection.'
      : (braked ? 'Brake on. The trigger cord releases the cart.'
          : g.drop ? 'Rolls downhill on its own. Connect a trigger cord to hold it.'
          : 'Level start. Pull with a rope or connect a trigger to launch.')
        + ' Use Top to load the bed. Join a log to keep it on.',
    slide: 'The winch moves the gate. The latch holds it open. Triggered gates are spent for the raid.',
  };
  return (
    <>
      {g.kind === 'slide' && (
        <>
          <div className="bench-row">
            {(['up', 'left', 'right'] as const).map((rail) => (
              <button className="btn" key={rail} aria-pressed={g.rail === rail} onClick={() => patch({ rail, framed:rail==='up'?g.framed:undefined })}>
                {rail[0].toUpperCase() + rail.slice(1)}
              </button>
            ))}
          </div>
          {g.rail === 'up' && check('framed', 'Mount on posts')}
          {g.framed && <small>Place a post within 15 cm of each edge. Rest a crossbeam above both rails. Losing the frame drops the mechanism.</small>}
          {check('follow', 'Follow gate orders')}
          {check('winch', 'Fit winch')}
          {check('latch', 'Fit latch')}
        </>
      )}
      {movingGear(g.kind) && (
        <>
          {g.drop !== undefined ? <RailControls key={p.id} g={g} update={update}/> :
            <NumberStep label={g.kind === 'cart' ? 'Track' : 'Rail'} value={g.travel!} min={0.1} max={30}
              change={(travel) => patch({ travel, stop: g.stop === g.travel ? travel : Math.min(travel, g.stop!) })}/>
          }
          <NumberStep label="End stop" value={g.stop!} min={0.1} max={g.travel!} change={(stop) => patch({ stop })} />
        </>
      )}
      {liquid(g.kind) && <>
        <div className="bench-row" role="group" aria-label="Cask lid">
          <button className="btn" aria-pressed={!g.sealed} onClick={() => patch({ sealed: false })}>Open</button>
          <button className="btn" aria-pressed={!!g.sealed} onClick={() => patch({ sealed: true })}>Sealed</button>
        </div>
        <div className="bench-row" role="group" aria-label="Cask position">
          <button className="btn" aria-pressed={!p.roll && !p.pitch} onClick={() => orient(false)}>Upright</button>
          <button className="btn" aria-pressed={Math.abs(p.roll ?? 0) === 90 && !p.pitch} onClick={() => orient(true)}>On side</button>
        </div>
        <small>{g.sealed ? 'Rolls without spilling. Break the cask to release its contents.' :
          p.roll || p.pitch ? 'An open cask spills when tipped. Seal it before rolling.' : 'Tip to spill. A cord adds a tipping stand.'}</small>
      </>}
      {g.kind === 'bow' && <>{check('fireBolt', 'Fire bolt')}{check('lowAim', 'Aim low')}</>}
      {g.kind === 'cart' && check('armor', 'Iron armor')}
      {g.kind === 'plate' && (
        <PlateLoad value={g.threshold!} change={(threshold) => patch({ threshold })} />
      )}
      <small>{hint[g.kind]}</small>
    </>
  );
}
function SignalSettings({
  bp,
  p,
  update,
  activate,
  area,
}: {
  area: Rect;
  bp: Blueprint;
  p: Piece;
  update: (g: Gear) => void;
  activate: Inspector['activate'];
}) {
  const g = p.gear!;
  return (
    <>
      <button type="button" className="btn" onClick={() => activate('signal', p.id)}>
        Connect cord
      </button>
      {g.cords?.map((c, index) => {
        const to = bp.pieces.find((q) => q.id === c.to),
          from = cordStart(p),
          end = cordEnd(c, bp.pieces, bp.fastenings);
        if (!end) return null;
        const via = c.via ?? (from.map((x, j) => round((end[j] - x) * 0.5)) as V3);
        const reroute = (v?: V3) => update({ ...g, cords: g.cords!.map((old, i) => (index === i ? { ...old, via: v } : old)) });
        return (
          <div key={cordId(c)} className="bench-stack cord-ends">
            <b>→ {c.line ? 'Release ' + c.to : pieceLabel(c.to, to) + (to?.gear?.kind === 'pitch' || to?.gear?.kind === 'water' ? ' stand' : '')}</b>
            <div className="bench-row">
              <button className="btn" onClick={() => reroute(c.via ? undefined : via)}>
                {c.via ? 'Straighten' : 'Reroute'}
              </button>
              <button className="btn" onClick={() => update({ ...g, cords: g.cords!.filter((t) => t !== c) })}>
                Unlink
              </button>
            </div>
            {c.via &&
              ([0, 1, 2] as const).map((i) => (
                <NumberStep
                  key={i}
                  label={['Bend across', 'Bend height', 'Bend depth'][i]}
                  value={round(via[i] + from[i])}
                  min={[Math.min(area.x0, via[0] + from[0]), 0.05, Math.min(area.z0, via[2] + from[2])][i]}
                  max={[Math.max(area.x1, via[0] + from[0]), Infinity, Math.max(area.z1, via[2] + from[2])][i]}
                  change={(n) => {
                    const next: V3 = [...via];
                    next[i] = round(n - from[i]);
                    reroute(next);
                  }}
                />
              ))}
          </div>
        );
      })}
    </>
  );
}
export function StockControls({ brush, set, footKind = 'iron' }: { footKind?: 'iron' | 'rope'; brush: Brush; set: (b: Brush) => void }) {
  const { stock, yaw, roll, foot } = brush;
  const p = brushPart(blank(), brush),
    feet = p.gear?.drop !== undefined ? railProfile(p.gear).legs.reduce((sum,pt) =>
      sum + 2*(FASTEN_COST.iron + pieceCost({kind:'post',cut:[.24,round(startHeight(p.gear!)+pt.y),.24]})), 0) : 0,
    fit = stock === 'brace' && !brush.manual;
  return (
    <div className="bench-stack">
      {!p.tree && !fit && (
        <b>
          {p.kind !== 'gate' && p.kind !== 'logroll' && p.kind !== 'sand' && mass(p) + ' kg · '}{pieceCost(p)+feet} credits{feet ? ' with posts' : ''}
          {foot && (stock === 'post' || stock === 'brace') ? ' + ' + FASTEN_COST[footKind] + ' foot' : ''}
        </b>
      )}
      {stock === 'brace' && (
        <label className="bench-check">
          <input type="checkbox" checked={fit} onChange={(e) => set({ ...brush, manual: !e.target.checked })} />
          Fit both ends with iron
        </label>
      )}
      {p.gear && <GearSettings p={p} orient={(side) => set({ ...brush, tilt: side ? 90 : 0, lean: 0 })} update={(g) => set({ ...brush, settings: { ...brush.settings, [stock]: g } })} />}
      <Dimensions p={p} fit={fit} change={(i, n) => set(changeCut(brush, i, n))} />
      {canSpike(p) && !fit && <SpikeSides p={p} set={(face, on) => { const had = p.spikes ?? 0; set({ ...brush, spikes: { ...brush.spikes, [stock]: on ? had | (1 << face) : had & ~(1 << face) } }); }} />}
      {canRound(p) && <StoneShape round={!!brush.round} set={(round) => set({ ...brush, round, cuts: { ...brush.cuts, stone: undefined, block: undefined } })} />}
      {!fit && ['post', 'brace'].includes(stock) && (
        <label className="bench-check">
          <input type="checkbox" checked={foot} onChange={(e) => set({ ...brush, foot: e.target.checked })} /> Fix foot with {footKind}
        </label>
      )}
      {!fit && (
        <button className="btn" onClick={() => set({ ...brush, yaw: (yaw + 90) % 360 })}>
          <BuildIcon n="turn" size={22} /> Turn · {yaw}°
        </button>
      )}
      {!fit && (canTilt(p) || p.kind === 'wedge') && (
        <NumberStep label="Tilt" value={p.roll ?? 0} min={-180} max={180} unit="°" step={5}
          change={(angle) => set({ ...brush, ...(stock === 'brace' ? {roll: angle} : {tilt: angle}) })} />
      )}
      {!fit && canTilt(p) && (
        <NumberStep label="Lean" value={p.pitch ?? 0} min={-90} max={90} unit="°" step={5} change={(lean) => set({ ...brush, lean })} />
      )}
      {!fit && stock === 'brace' && (
        <button className="btn" onClick={() => set({ ...brush, roll: -roll })}>
          Reverse slope
        </button>
      )}
      <small>
        {fit
          ? 'Pick two supports or a post and the ground. Drag either end later with Move.'
          : stock === 'gate' ? 'Opens and shuts on order. Keep the space above it clear. Choose Rail gate for custom travel.'
          : stock === 'logroll' ? 'Trip on the ground, or place this rack alone on a wall edge in the yard for a guard to release.'
          : stock === 'sand' ? 'Put it on the ground right under a hanging stone. It wears down with each landing and is cheap to top up.'
          : stock === 'sawn'
            ? 'A flat face for a crossbeam or track. Use Log for a round piece that rolls.'
            : stock === 'beam'
              ? 'Round timber. Rolls freely on a slope.'
                : stock === 'post' || stock === 'brace'
                  ? 'Fix the foot to anchor it. Use Join to change a connection.'
                  : stock === 'plank'
                    ? 'Use Join to make a hinge. Stones on top stay loose.'
                    : stock === 'block' || stock === 'stone'
                      ? brush.round ? 'Rolls on a slope. Hold it back with a rope, a gate or a stop until you want it.' : 'Stones stay loose on a deck. Press Test to see where they land.'
                      : stock === 'merlon'
                        ? 'An upright wooden panel. Join panels to form the sides of a box.'
                        : 'Front view sets the height. Top view sets the depth.'}
      </small>
    </div>
  );
}

type Inspector = {
  /** The ground parts may stand on. */
  area: Rect;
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
  autoDetach?: boolean;
  apply: (v: Change, id?: string) => void;
  multi: boolean;
  addMore: (b: boolean) => void;
  reflect: () => void;
};
export function Selection({
  area,
  autoDetach,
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
    const change = (next: Fastening) => edit(setLine(bp, room, next), f.id);
    const connected = groupAt(bp, f);
    const path = linePath(f, bp.pieces);
    const pull = purchaseOf(bp, f);
    const ceiling = MAX_SLACK - (f.rig?.payout ?? 0);
    return (
      <div className="bench-stack bench-rope">
        <b>
          {knots(f)
            .map((k) => label(k.id))
            .join(' → ')}
        </b>
        <small>Holds {(rating / 1000).toFixed(1)} kN before strain</small>
        {pull && <p className="tackle-read"><b>{pull.name} · {pull.ratio} to 1</b> {pull.ratio === 1 ? 'One rope lifts ' : pull.ratio + ' ropes lift '}{label(pull.load)}.</p>}
        {c.via && <small>All spans share one length. Drag a numbered wheel to move it.</small>}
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
            <details className="cord-ends">
              <summary>Fine-tune attachment points</summary>
              <small>Offsets in metres from the centre of each part, before turning or tilting it.</small>
              {knots(f).map(({id,point,end},i)=>{
                const host=bp.pieces.find(p=>p.id===id)!;
                const dims=sizeOf(host);
                const title=end==='a'?'Start':end==='b'?'End':'Pulley '+i;
                return <div key={i}>
                  <b>{title} · {pieceLabel(id,host)}</b>
                  {point.map((v,j)=><NumberStep key={j} label={title+' '+['across','height','depth'][j]}
                    value={v} min={-dims[j]/2} max={dims[j]/2} step={.01}
                    change={n=>{
                      const next:V3=[...point];
                      next[j]=n;
                      change(rehang(bp,f,end,{id,point:next}));
                    }}/>)}
                </div>;
              })}
            </details>
            <button className="btn" onClick={() => activate('pulley', f.id)}>Add pulley</button>
            {knots(f).slice(1,-1).map((wheel,i)=>(
              <button key={i} className="btn" onClick={()=>change(removePulley(f,i))}>
                Remove pulley {i+1} · {label(wheel.id)}
              </button>
            ))}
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
      <small>Place a part, then use Move to reposition it or inspect its joints.</small>
    );
  const contacts = joints(bp).filter((j) => j.a === p.id || j.b === p.id);
  const update = (g?: Gear) => edit(configureGear(bp, p, g), p.id);
  const move = (next: Piece) => apply(turnPart(bp, next), p.id);
  const nameOf = (id: string) => { const q = bp.pieces.find((q) => q.id === id); return isJoin(q) ? pieceLabel(id, q) : label(id); };
  const ties = bp.fastenings.filter((f) => f.cable && knots(f).some((k) => k.id === p.id));
  return (
    <div className="bench-stack">
      <b>
        {isJoin(p) ? pieceLabel(p.id, p) : label(p.id)} · {p.tree ? 'Rooted' : (p.kind === 'gate' || p.kind === 'logroll' || p.kind === 'sand' ? '' : mass(p) + ' kg · ') + pieceCost(p) + ' credits'}
      </b>
      {!film && (
        <>
          <div className="bench-row">
            <button className="btn" aria-pressed={multi} onClick={() => addMore(!multi)}>
              {ids.length > 1 ? ids.length + ' selected' : 'Select several'}
            </button>
            {!isJoin(p) && <button className="btn" onClick={reflect}>
              Mirror
            </button>}
          </div>
          {ids.length > 1 && <small>Move together. Size edits apply to matching parts.</small>}
          {p.gear && triggers(p.gear.kind) && <SignalSettings {...{ p, bp, activate, update, area }} />}
          {p.gear && <GearSettings p={p} orient={(side) => apply(orientCask(bp, p, side), p.id)} update={update} braked={cartBrake(p.id, bp.pieces)} />}
          {!p.gear && p.kind === 'merlon' && (
            <div className="bench-row">
              <button className="btn" onClick={() => update(fitGear('slide'))}>
                Fit rails
              </button>
              <button className="btn" onClick={() => update({ ...fitGear('cart'),drop:undefined })}>
                Fit axle
              </button>
            </div>
          )}
          {movingGear(p.gear?.kind) && p.gear?.drop === undefined && (
            <button className="btn" onClick={() => update()}>
              Return to panel
            </button>
          )}
          {!isJoin(p) && <Dimensions p={p} change={(i, n) => apply(resizeParts(bp, ids, i, n), p.id)} />}
          {p.kind === 'plank' && !p.gear && <DeckSides p={p} set={(rim) => apply(raiseSides(bp, ids, rim), p.id)} />}
          {canSpike(p) && <SpikeSides p={p} set={(face, on) => apply(spikeFace(bp, ids, face, on), p.id)} />}
          {canRound(p) && !p.gear && <StoneShape round={!!p.round} set={(round) => apply(dressStones(bp, ids, round), p.id)} />}
          {(['x', 'y', 'z'] as const).map((key, i) =>
            key === 'y' && p.tree ? null : (
              <NumberStep
                key={key}
                label={['Across', 'Height', 'Depth'][i]}
                value={p[key]}
                min={[Math.min(area.x0, p.x), half(p)[1], Math.min(area.z0, p.z)][i]}
                max={[Math.max(area.x1, p.x), Infinity, Math.max(area.z1, p.z)][i]}
                step={step}
                change={(value) => {
                  const d: V3 = [0, 0, 0];
                  d[i] = value - p[key];
                  apply(shiftParts(bp, ids, d, autoDetach), p.id);
                }}
              />
            ),
          )}
          {!p.tree && !isJoin(p) && (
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
          {canTilt(p) && (
            <NumberStep
              label={groundHinged(bp, p) ? 'Start angle' : 'Tilt'}
              value={p.roll ?? 0}
              min={groundHinged(bp, p) ? -90 : -180}
              max={groundHinged(bp, p) ? 90 : 180}
              unit="°"
              step={5}
              change={(angle) => apply(tiltPart(bp, p, angle), p.id)}
            />
          )}
          {canTilt(p) && !groundHinged(bp, p) && (
            <NumberStep label="Lean" value={p.pitch ?? 0} min={-90} max={90} unit="°" step={5} change={(angle) => apply(leanPart(bp, p, angle), p.id)} />
          )}
          {contacts.map((j) => {
            const target = label(j.a === p.id ? j.b : j.a);
            const value = jointValue(j.tie);
            const hint = jointHint(value, j.b === 'ground');
            return (
              <div key={j.a + j.b} role="group" aria-label={'Connection to ' + target}>
                <label className="bench-joint" data-label={target} aria-description={hint}>
                  {target}
                  <select
                    aria-label={'Joint to ' + target}
                    aria-description={hint}
                    value={value}
                    onChange={(e) => edit(join(bp, j, e.target.value as JointChoice), p.id)}
                  >
                    {jointOptions(j.stone).map((key) => (
                      <option key={key} value={key} title={jointHint(key, j.b === 'ground')}>
                        {jointHelp[key].name}
                      </option>
                    ))}
                  </select>
                </label>
                {(j.tie?.hinge || j.tie?.pivot) && (
                  <RotationStops tie={j.tie} part={bp.pieces.find(q => q.id === j.tie!.a)!}
                    change={stops => edit({ ...bp, fastenings: bp.fastenings.map(f => f === j.tie ? { ...f, stops } : f) }, p.id)} />
                )}
              </div>
            );
          })}
          {contacts.some(j=>j.b==='ground') && <small className="ground-tip">
            {jointHint(jointValue(contacts.find(j=>j.b==='ground')?.tie),true)}
          </small>}
          {contacts.length > 0 && (
            <details className="bench-joint-help">
              <summary>Which joint should I use?</summary>
              {Array.from(new Set(contacts.flatMap((j) => jointOptions(j.stone)))).map((key) => (
                <p key={key}>
                  <strong>{jointHelp[key].name}</strong> {jointHint(key,contacts.every(j=>j.b==='ground'))}
                </p>
              ))}
            </details>
          )}
          {ties.map((f) => (
            <button key={f.id} className="btn" onClick={() => activate('select', f.id)}>
              {f.rig?.wire ? 'Linked ' : ''}
              {f.cable?.material === 'chain' ? 'Chain' : 'Rope'} · {nameOf(p.id === f.a ? f.b : f.a)}
            </button>
          ))}
          <div className="bench-row">
            {!p.tree && !isJoin(p) && (
              <button className="btn" onClick={() => copy(p)}>
                {ids.length > 1 ? 'Copy group' : 'Use as brush'}
              </button>
            )}
            <button className="btn" onClick={() => remove(p.id)}>
              Remove
            </button>
          </div>
        </>
      )}
    </div>
  );
}

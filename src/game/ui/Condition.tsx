'use client';
import { useState, type CSSProperties } from 'react';
import type { EngineType } from '../../sim/model.ts';
import { bodyKind, PARTS, type BodyKind } from '../../sim/wounds.ts';
import { gearAt, KNIVES } from '../../sim/grapplerGear.ts';
import type { Recording } from '../recording.ts';
import { BOILER } from '../../sim/steam.ts';
import { MIGHT } from '../../sim/craft.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import { treatment } from '../trials.ts';
import { Icon } from './icons.tsx';
import { bodyChart, engineChart, portraitFor, type Injury, type Region } from '../condition.ts';

type DiagramProps = {
  kind: BodyKind | EngineType; portrait?: ReturnType<typeof portraitFor> | BodyMeta['animal']; fire?: boolean; hp: number; status: string; rows: Region[]; warning?: boolean; inactive?: boolean;
};

/** The first cell is the textured model. The following cells mask its visible parts. */
// The badge follows the opaque pixels of the exact model's wound mask.
// Sample a small copy once on load, never read back the game canvas.
function centers(img: HTMLImageElement, count: number) {
  const plate = document.createElement('canvas'), side = 48;
  plate.width = plate.height = side;
  const ctx = plate.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  const w = img.naturalWidth / (count + 1);
  return Array.from({length: count}, (_, i) => {
    ctx.clearRect(0, 0, side, side);
    ctx.drawImage(img, (i+1)*w, 0, w, img.naturalHeight, 0, 0, side, side);
    const data = ctx.getImageData(0, 0, side, side).data;
    let x = 0, y = 0, n = 0;
    for (let p = 0; p < side*side; p++) if (data[p*4+3] > 64) {
      x += p % side; y += Math.floor(p/side); n++;
    }
    return n ? { left: x/n/side*100 + '%', top: y/n/side*100 + '%' } : undefined;
  });
}
function Diagram({ kind, portrait, fire, hp, status, rows, warning, inactive }: DiagramProps) {
  const [pin, setPin] = useState(0), [hover, setHover] = useState(0);
  const [failed, setFailed] = useState(false);
  const person = !!portrait, count = person ? PARTS.length : rows.length;
  const plate = portrait ?? kind, src = `/condition/${plate}.webp`;
  const label = person ? 'Health' : 'Integrity', percent = Math.max(0, Math.min(100, Math.round(hp * 100)));
  const tone = hp > .67 ? 'good' : hp > .34 ? 'warm' : 'bad';
  const style = { '--plate': `url("${src}")`, '--sheet-width': `${100 * (count + 1)}%` } as CSSProperties;
  const [points, measure] = useState<ReturnType<typeof centers>>([]);
  const shown = !person && inactive ? rows.filter(r => r.state === 'hurt') : rows;
  const affected = shown.filter(r => r.state !== 'sound');
  const badges = treatment(3) && !failed && affected.length > 0 && affected.every(r => points[r.slot - 1]);
  const urgent = shown.filter(r => r.state === 'hurt' && (!person || r.slot !== 2 || hp <= .34 || affected.length === 1));
  const rest = shown.filter(r => !urgent.includes(r));
  const target = shown.find(r => r.slot === (hover || pin)) ?? urgent[0] ?? affected[0];
  const selected = target?.slot;
  const active = shown.find(r => r.slot === selected && r.state !== 'sound');
  const rowButton = ({ slot, name, state, detail }: Region) =>
    <button type="button" key={slot} data-state={state} data-lit={selected === slot} aria-pressed={pin === slot}
      onPointerEnter={e => { if (e.pointerType !== 'touch') setHover(slot); }} onPointerLeave={() => setHover(0)}
      onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setHover(slot); }} onBlur={() => setHover(0)}
      onClick={() => { setHover(0); setPin(pin === slot ? 0 : slot); }}>
      <b>{name}</b><span>{detail}</span>
    </button>;
  return (
    <section className="condition" aria-label={person ? 'Body condition' : 'Engine condition'} data-kind={kind} data-plate={plate} style={style}>
      <div className="engraving" data-out={inactive} data-fire={fire && !inactive}>
        {failed ? <Icon n={person ? 'people' : kind} size={48} /> : <>
          <span className="plate-cell"><img key={src + treatment(3)} src={src} alt="" onLoad={e => { if (treatment(3)) measure(centers(e.currentTarget, count)); }} onError={() => setFailed(true)} /></span>
          {shown.map(row => <i key={row.slot} data-state={row.state} data-lit={selected === row.slot}
            style={{ maskPosition: `${100 * row.slot / count}% 0` }} />)}
          {badges && affected.map((r, i) => <button type="button" key={r.slot} className="injury-mark" style={points[r.slot-1]}
            aria-label={r.name + ', ' + r.detail} aria-pressed={selected === r.slot}
            onClick={() => setPin(r.slot)}>{i+1}</button>)}
        </>}
        {active && <strong className="injury-label">{active.name}</strong>}
      </div>
      <div className={`vital ${tone}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <i style={{ height: `${percent}%` }} />
      </div>
      <div className="condition-list">
        <div className="reading">{label} <b className={tone}>{percent}%</b></div>
        <strong className={warning ? 'bad' : hp < 1 ? 'warm' : 'good'}>{status}</strong>
        {badges && active ? <p className="badge-note"><b>{affected.indexOf(active) + 1} · {active.name}</b><br/>{active.detail}</p> : urgent.map(rowButton)}
        {rest.length > 0 && !badges && <details>
          <summary>{rest.length} {person ? (rest.every(r => r.state === 'bound') ? 'bandaged' : rest.length === 1 ? 'other injury' : 'other injuries') : 'intact'}</summary>
          {rest.map(rowButton)}
        </details>}
      </div>
    </section>
  );
}

export function SteamGauge({ most = BOILER.capacity, value = most }: { value?: number; most?: number }) {
  const points = Math.floor(value);
  return <div className="steam-gauge" role="meter" aria-label="Steam" aria-valuenow={points} aria-valuemin={0}
    aria-valuemax={most} title="Longer pulls use more steam. The boiler refills between pulls.">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M4 12C7 9 1 8 4 5M9 12C13 8 5 6 9 2M14 12C17 9 11 8 14 5M2 15H16" />
    </svg>
    <strong>Steam</strong>
    <span className="steam-track"><i style={{ width: (value * 100 / most) + '%' }} /></span>
    <span className="num">{points} / {most}</span>
  </div>;
}

/** The strength of a mountain mage. */
export function MightGauge({ value = MIGHT.full }: { value?: number }) {
  const points = Math.floor(value);
  return <div className="steam-gauge might-gauge" role="meter" aria-label="Strength" aria-valuenow={points} aria-valuemin={0}
    aria-valuemax={MIGHT.full} title="Every rock and every stone he stops takes strength. It comes back while he rests.">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M2 15 7 4l3 5 2-3 4 9ZM7 4l1 5-2 6M12 6l-1 9" />
    </svg>
    <strong>Strength</strong>
    <span className="steam-track"><i style={{ width: (value * 100 / MIGHT.full) + '%' }} /></span>
    <span className="num">{points} / {MIGHT.full}</span>
  </div>;
}

function RangeKey({ arc }: { arc: boolean }) {
  return <div style={{ fontSize: '0.88em', margin: '0.35em 0', lineHeight: 1.3 }}>
    <span style={{ display: 'inline-block', width: '1.2em', height: '.8em', marginRight: '.35em', border: '1px solid #59321d', background: 'repeating-linear-gradient(-45deg,#673121 0 3px,#ffae55 3px 5px)' }} />
    Blocked sight{arc ? ' · High shots may clear cover' : ''}<br/>Beyond the line · Out of range
  </div>;
}

export function PersonCondition({ hp, list, bow, out = false, describesLeg = false, id, type, animal }: { animal?: BodyMeta['animal']; describesLeg?: boolean; id: string; type: BodyMeta['type']; hp: number; list: readonly Injury[]; bow: boolean; out?: boolean }) {
  const kind = bodyKind(type);
  const { rows, blocked, penalties } = bodyChart(list, bow, kind);
  // The movement effect comes first when a leg is injured. Keep any arm effect visible.
  const remaining = (describesLeg ? penalties.slice(1) : penalties).map(effect =>    (animal === 'bear' || type === 'zombear') && effect === 'slower to bite' ? 'slower to swipe' : effect);
  const status = kind === 'golem' ? (out ? 'Collapsed' : rows.some(r => r.detail === 'Broken off') ? 'Maimed' : hp <= .34 ? 'Core failing' : hp <= .67 ? 'Fractured' : hp < 1 ? 'Chipped' : 'Whole') : out ? 'Fallen' : hp <= .34 ? 'Critical' : rows.some(r => r.state === 'hurt') ? 'Wounded' : rows.length ? 'Bandaged' : hp < 1 ? 'Hurt' : 'Unhurt';
  return <>
    {!out && (bow || type === 'mountainMage') && <RangeKey arc={type === 'longbow' || type === 'mountainMage'} />}
    <Diagram kind={kind} portrait={animal ?? portraitFor(type, id)} inactive={out} hp={out ? 0 : hp} rows={rows} status={status} warning={out || hp <= .34} />
    {blocked > 0 && <p className="dim">Shield caught {blocked === 1 ? 'one arrow' : `${blocked} arrows`}</p>}
    {!out && remaining.length > 0 && <p className="warm">{remaining.join(', ').replace(/^./, c => c.toUpperCase())}</p>}
  </>;
}

export function EngineCondition({ type, hp, lost = 0, fire, wrecked }: {
  type: EngineType; hp: number; lost?: number; fire?: boolean; wrecked?: boolean;
}) {
  const { rows, penalty } = engineChart(type, lost);
  const status = wrecked ? 'Wrecked' : fire ? 'On fire' : penalty || (hp <= .34 ? 'Critical' : hp < 1 || lost ? 'Damaged' : 'Sound');
  return <>
    {!wrecked && ['ballista','volley','catapult','mangonel','trebuchet'].includes(type) && <RangeKey arc={type !== 'volley' && type !== 'ballista'} />}
    <Diagram kind={type} fire={fire} hp={hp} rows={rows} inactive={wrecked} status={status} warning={fire || wrecked || !!penalty || hp <= .34} />
    {fire && !wrecked && penalty && <p className="bad">{penalty}</p>}
  </>;
}

export function GrapplerTools({ r, id, tick }: { r: Recording; id: string; tick: number }) {
  const gear = gearAt(r.shots, r.events, id, tick);
  return <div className="grappler-tools" role="group" aria-label="Grappler tools remaining">
    <span>Knives <b>{gear.knives}/{KNIVES}</b></span>
    <span>Hook <b>{gear.hook}/1</b></span>
    <span>Smoke bomb <b>{gear.smoke}/1</b></span>
  </div>;
}

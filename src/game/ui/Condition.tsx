'use client';
import { useState, type CSSProperties } from 'react';
import type { EngineType } from '../../sim/model.ts';
import { bodyKind, PARTS, type BodyKind } from '../../sim/wounds.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import { Icon } from './icons.tsx';
import { bodyChart, engineChart, portraitFor, type Injury, type Region } from '../condition.ts';

type DiagramProps = {
  kind: BodyKind | EngineType; portrait?: ReturnType<typeof portraitFor>; fire?: boolean; hp: number; status: string; rows: Region[]; warning?: boolean; inactive?: boolean;
};

/** The first cell is the textured model. The following cells mask its visible parts. */
function Diagram({ kind, portrait, fire, hp, status, rows, warning, inactive }: DiagramProps) {
  const [pin, setPin] = useState(0), [hover, setHover] = useState(0);
  const [failed, setFailed] = useState(false);
  const person = !!portrait, count = person ? PARTS.length : rows.length;
  const plate = portrait ?? kind, src = `/condition/${plate}.webp`;
  const label = person ? 'Health' : 'Integrity', percent = Math.max(0, Math.min(100, Math.round(hp * 100)));
  const tone = hp > .67 ? 'good' : hp > .34 ? 'warm' : 'bad';
  const style = { '--plate': `url("${src}")`, '--sheet-width': `${100 * (count + 1)}%` } as CSSProperties;
  const selected = hover || pin, shown = !person && inactive ? rows.filter(r => r.state === 'hurt') : rows;
  return (
    <section className="condition" aria-label={person ? 'Body condition' : 'Engine condition'} data-kind={kind} data-plate={plate} style={style}>
      <div className="engraving" aria-hidden="true" data-out={inactive} data-fire={fire && !inactive}>
        {failed ? <Icon n={person ? 'people' : kind} size={48} /> : <>
          <img src={src} alt="" onError={() => setFailed(true)} />
          {shown.map(row => <i key={row.slot} data-state={row.state} data-lit={selected === row.slot}
            style={{ maskPosition: `${100 * row.slot / count}% 0` }} />)}
        </>}
      </div>
      <div className={`vital ${tone}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <i style={{ height: `${percent}%` }} />
      </div>
      <div className="condition-list">
        <div className="reading">{label} <b className={tone}>{percent}%</b></div>
        <strong className={warning ? 'bad' : hp < 1 ? 'warm' : 'good'}>{status}</strong>
        {shown.map(({ slot, name, state, detail }) => (
          <button type="button" key={slot} data-state={state} data-lit={selected === slot} aria-pressed={pin === slot}
            onPointerEnter={e => { if (e.pointerType !== 'touch') setHover(slot); }} onPointerLeave={() => setHover(0)}
            onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setHover(slot); }} onBlur={() => setHover(0)}
            onClick={() => { setHover(0); setPin(pin === slot ? 0 : slot); }}>
            <b>{name}</b><span>{detail}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function PersonCondition({ hp, list, bow, out = false, id, type }: { id: string; type: BodyMeta['type']; hp: number; list: readonly Injury[]; bow: boolean; out?: boolean }) {
  const kind = bodyKind(type);
  const { rows, blocked, penalties } = bodyChart(list, bow, kind);
  const status = out ? 'Fallen' : hp <= .34 ? 'Critical' : rows.some(r => r.state === 'hurt') ? 'Wounded' : rows.length ? 'Bandaged' : hp < 1 ? 'Hurt' : 'Unhurt';
  return <>
    <Diagram kind={kind} portrait={portraitFor(type, id)} inactive={out} hp={out ? 0 : hp} rows={rows} status={status} warning={out || hp <= .34} />
    {blocked > 0 && <p className="dim">Shield caught {blocked === 1 ? 'one arrow' : `${blocked} arrows`}</p>}
    {!out && penalties.length > 0 && <p className="warm">{penalties.join(', ').replace(/^./, c => c.toUpperCase())}</p>}
  </>;
}

export function EngineCondition({ type, hp, lost = 0, fire, wrecked }: {
  type: EngineType; hp: number; lost?: number; fire?: boolean; wrecked?: boolean;
}) {
  const { rows, penalty } = engineChart(type, lost);
  const status = wrecked ? 'Wrecked' : fire ? 'On fire' : penalty || (hp <= .34 ? 'Critical' : hp < 1 || lost ? 'Damaged' : 'Sound');
  return <>
    <Diagram kind={type} fire={fire} hp={hp} rows={rows} inactive={wrecked} status={status} warning={fire || wrecked || !!penalty || hp <= .34} />
    {fire && !wrecked && penalty && <p className="bad">{penalty}</p>}
  </>;
}

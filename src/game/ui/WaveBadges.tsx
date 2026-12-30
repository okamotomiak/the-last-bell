import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { newcomers, type Army } from '../../sim/armies.ts';
import { noticed, type Castle, type Sight } from '../../sim/commander.ts';
import { isEngine } from '../guide/commander.ts';
import { entryOf } from '../guide/entries.ts';
import { pageOf } from '../guide/faces.ts';
import { canRead, openGuide } from '../guide/open.tsx';
import { guidePicture } from '../portraits.ts';
import { scoutHint } from '../story.ts';
import { BuildIcon } from './icons.tsx';

// The yard scrolls independently of the viewport. Keep the tip outside its clip.
function Badge({ name, hint, page, children }: { name: string; hint: string; page?: string; children: ReactNode }) {
  const id = useId(), button = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<CSSProperties>();
  const show = () => {
    if (!button.current) return;
    const rect = button.current.getBoundingClientRect();
    const side = (button.current.closest('.yard')?.getBoundingClientRect().right ?? rect.right) + 8;
    setAnchor(side + 248 <= innerWidth ? {
      left: side, top: `clamp(96px, ${rect.top + rect.height / 2}px, 100vh - 96px)`, transform: 'translateY(-50%)',
    } : {
      left: Math.max(8, Math.min(innerWidth - 248, rect.left + rect.width / 2 - 120)),
      ...(rect.top > innerHeight / 2 ? { bottom: innerHeight - rect.top + 7 } : { top: rect.bottom + 7 }),
    });
  };
  const hide = () => setAnchor(undefined);
  useEffect(() => {
    if (!anchor) return;
    const dismiss = (e: PointerEvent) => { if (!button.current?.contains(e.target as Node)) hide(); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [anchor]);
  return <button type="button" className="wave-badge" ref={button}
    aria-label={page ? `Open ${name} in the Field Guide` : name} aria-describedby={anchor ? id : undefined}
    onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}
    onClick={() => { if (page && canRead()) { hide(); openGuide(page); } else show(); }}>
    {children}
    {anchor && createPortal(<span role="tooltip" id={id} className="wave-tip" style={anchor}>
      <strong>{name}</strong>{hint}
      {page && <small>Open Field Guide</small>}
    </span>, document.body)}
  </button>;
}

const sights: Record<Sight, [name: string, icon: string]> = {
  wood: ['Timber', 'timberWall'], stone: ['Stone walls', 'stone'], high: ['Wall height', 'watchtower'],
  gate: ['Gate', 'gate'], traps: ['Traps', 'snare'], bows: ['Archers', 'archer'],
  blades: ['Melee troops', 'guard'], crowd: ['Grouped archers', 'archer'],
  open: ['Open ground', 'post'], engines: ['Siege engines', 'mangonel'],
};

export function ScoutBadges({ castle }: { castle?: Castle }) {
  const seen = noticed(castle);
  if (!seen.length) return null;
  return <span className="wave-badges">Scouts noticed
    {seen.map(k => <Badge key={k} name={sights[k][0]} hint={scoutHint(k)}>
      {k === 'crowd' && <BuildIcon n="archer" size={28}/>}
      <BuildIcon n={sights[k][1]} size={k === 'crowd' ? 28 : 36}/>
    </Badge>)}
  </span>;
}

export function NewRaiders({ army, wave }: { army: Army; wave: number }) {
  const arrivals = wave > 1 ? newcomers(army, wave, false) : [];
  if (!arrivals.length) return null;
  return <div className="wave-badges">New among them
    {arrivals.map(k => {
      const page = pageOf(k, isEngine(k)), entry = entryOf(page);
      const portrait = guidePicture(page) ?? undefined;
      return <Badge key={k} name={entry.name} hint={entry.what} page={page}>
        <img className="unit-icon" alt="" src={portrait} width={40} height={40} draggable={false}/>
      </Badge>;
    })}
  </div>;
}

'use client';
// The enemy commander speaks: a card over the field while they do, and their last remark kept to read again while building.
import { commanderPortrait } from '../portraits.ts';
import { useGame } from '../store.ts';
import { afterWave, type Chief } from '../taunts.ts';
import { hushChief, taunt } from '../voice.ts';
import { Icon } from './icons.tsx';
import './taunt.css';

const face = (c: Chief) => { const [army, style] = c.split('-') as Parameters<typeof commanderPortrait>; return commanderPortrait(army, style); };

export function Taunting() {
  const t = useGame(g => g.taunt), ending = useGame(g => !!g.ending && g.phase === 'review'); if (!t || ending) return null;
  return <figure key={t.file} className="taunt rise" role="status"><img src={face(t.chief)} width={72} height={72} alt=""/><div><figcaption>{t.name}</figcaption><p>“{t.text}”</p></div></figure>;
}
/** Between two waves of Survival. */
export function Remark() {
  const sv = useGame(g => g.sv), last = useGame(g => g.remark), loud = useGame(g => g.sound && g.voice > 0), now = useGame(g => g.taunt); if (!sv?.history.length) return null;
  const t = last && last.seed === sv.seed && last.wave === sv.history.at(-1)!.wave ? last.taunt : afterWave(sv); if (!t) return null;
  const on = now?.file === t.file;
  return <figure className="remark"><img src={face(t.chief)} width={44} height={44} alt=""/><div><figcaption>{t.name}</figcaption><p>“{t.text}”</p></div>
    {loud && <button type="button" className="wave-voice" aria-label={on ? 'Stop the enemy commander' : 'Hear the enemy commander again'} onClick={() => on ? hushChief() : taunt(t)}><Icon n={on ? 'pause' : 'play'} size={17}/></button>}
  </figure>;
}

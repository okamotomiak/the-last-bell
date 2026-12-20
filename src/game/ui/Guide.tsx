'use client';
import { useEffect } from 'react';
import { coarse, endCoach, player, useGame } from '../store.ts';
import { about } from '../story.ts';
import { B, usePick, useTick } from './bits.tsx';
import { Icon } from './icons.tsx';
import { portrait } from '../portraits.ts';

/** Six steps, learned by doing them. [phase, title, with a mouse, with a finger] */
const STEPS: ['build' | 'run' | 'review', string, string, string][] = [
  ['build', 'Place a post', 'Pick Post below, then click beside the wall. It ties itself to the ground.', 'Tap Post below, then drag on the yard. Lift your finger and press Place.'],
  ['build', 'Make a row', 'Drag sideways to set several posts at once. Raiders walk through any gap they fit.', 'Set one more beside it. Raiders walk through any gap they fit.'],
  ['build', 'Start the siege', 'Press Start siege, below on the right. This wall may well fail, and that is how you learn.', 'Press Start siege. This wall may well fail, and that is how you learn.'],
  ['run', 'Watch it happen', 'See where the raiders go and what gives way. Drag the yard to look around.', 'See where the raiders go and what gives way. Drag the yard to look around, pinch to zoom.'],
  ['review', 'See why', 'Every line on the right is a moment. Click one to go there.', 'Every line on the right is a moment. Tap one to go there.'],
  ['build', 'Change one thing', 'Pick Beam and click the top of a post. It ties the posts together, so they hold each other up. Then try the same siege again.', 'Pick Beam, aim at the top of a post and press Place. It ties the posts together, so they hold each other up. Then try again.'],
];
const over = () => { const r = useGame.getState().rec?.result; return !!r && player.cursor >= r.tick; };
export function Coach() {
  useTick();   const { coach, sid, phase, set } = usePick('coach', 'sid', 'phase', 'set'), s = STEPS[coach]; if (!s || sid !== 'timber' || s[0] !== phase || (phase === 'run' && over())) return null;
  const rec = useGame.getState().rec;
  const watched = phase === 'run' && rec?.events.some(e => e.tick <= player.cursor && e.type === 'impact');
  return <div key={coach} data-watched={watched} className="panel coach rise" role="status"><b className="num">{coach + 1}<small>of 6</small></b><div><h3>{s[1]}</h3><p>{s[coarse() ? 3 : 2]}</p></div><div className="acts"><button type="button" className="btn" onClick={() => (coach === 5 ? endCoach() : set({ coach: coach + 1 }))}>{coach === 5 ? 'Got it' : 'Skip'}</button>{coach < 5 && <button type="button" className="btn quiet" onClick={endCoach}>Skip all</button>}</div></div>;
}
/** One line about something new, once. */
export function News() {
  const { news, coach, set } = usePick('news', 'coach', 'set'), a = news ? about(news) : null, pic = news?.startsWith('raid:') ? portrait(news.slice(5)) : null;
  useEffect(() => { if (!news || pic) return; const t = setTimeout(() => set({ news: null }), 7000); return () => clearTimeout(t); }, [news, set, pic]); // a raider's card stays until closed or replaced
  return a && coach < 0 ? <div key={news} className={'panel news rise' + (pic ? ' vellum raid-card' : '')} role="status">{pic ? <img className="portrait" src={pic} alt="" width={64} height={64} /> : <Icon n={news!.replace('raid:', '')} size={28} />}<p>{pic && <small>New raider</small>}<b>{a.name}. </b>{a.line}</p><B n="close" label="Close" go={() => set({ news: null })} /></div> : null;
}
/** What the captain or a soldier just said, for anyone who cannot hear it. */
export const Said = () => { const said = useGame(g => g.said); return said ? <p className="said" aria-live="polite">{said}</p> : null; };
export const Toast = () => { const toast = useGame(g => g.toast); return <div className="toast" role="alert">{toast && <p className="panel rise">{toast}</p>}</div>; };
export const Turned = () => <div className="turned"><Icon n="phone" size={48} /><h2>Turn your phone</h2><p>The yard needs the long side. Menus and reviews work either way.</p></div>;

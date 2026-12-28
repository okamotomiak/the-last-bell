'use client';
import { useEffect, useState } from 'react';
import { COUNTER, LESSONS, cardType, lessonAt, lessonKey, learnt, type Look } from '../campaign/lessons.ts';
import { coarse, player, skipLessons, useGame } from '../store.ts';
import { ENEMIES, about } from '../story.ts';
import { live } from '../view/live.ts';
import { B, usePick, useScenario, useTick } from './bits.tsx';
import { Icon } from './icons.tsx';
import { pageOf } from '../guide/faces.ts';
import { guidePicture } from '../portraits.ts';

const over = () => { const r = useGame.getState().rec?.result; return !!r && player.cursor >= r.tick; };
/** Where the camera stands, for the step that asks to look around. */
const eye = () => (live.orbit as unknown as { object?: { position: { x: number; y: number; z: number } } } | null)?.object?.position;
/** The steps of a campaign stop, one at a time. Each ticks itself off once it has been done. */
export function Coach() {
  useTick();
  const { sid, phase, arrival, lessons, taught, did, tool, bp, rec, runs, last, sel, squad, learn, done } = usePick('sid', 'phase', 'arrival', 'lessons', 'taught', 'did', 'tool', 'bp', 'rec', 'runs', 'last', 'sel', 'squad', 'learn', 'done'), s = useScenario(), [ticked, tick] = useState<string | null>(null);
  const on = lessons && !!LESSONS[sid], ended = phase === 'run' && over(), see: Look = { phase, s, bp, tool, rec, last: last ?? runs.at(-1) ?? null, sel, squad, did };
  const now = on ? learnt(see, taught).join() : '', at = on && !ended ? lessonAt(see, taught) : null, looking = at?.lesson.id === 'look' && !arrival;
  useEffect(() => {
    if (!now) return; const keys = now.split(','), shown = LESSONS[sid].find(x => lessonKey(sid, x.id) === keys[0]);
    learn(keys); tick(shown?.title ?? null);
  }, [now, sid, learn]);
  const point = at?.lesson.point;
  useEffect(() => { if (point) document.querySelector(point)?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [point]);
  useEffect(() => { if (!ticked) return; const t = setTimeout(() => tick(null), 1100); return () => clearTimeout(t); }, [ticked]);
  useEffect(() => {
    if (!looking) return; let from: { x: number; y: number; z: number } | null = null;
    const t = setInterval(() => { const p = eye(); if (!p) return; from ??= { x: p.x, y: p.y, z: p.z }; if (Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z) > 1.5) done('look'); }, 400);
    return () => clearInterval(t);
  }, [looking, done]);
  if (!on || (arrival && phase === 'build') || ended) return null;
  if (ticked) return <div className="panel coach ticked" role="status"><b><Icon n="check" size={30} /></b><div><h3>{ticked}</h3></div></div>;
  if (!at) return null; const { lesson: x, n, of } = at;
  return <div key={x.id} className="panel coach rise" data-lesson={x.id} role="status">{x.point && <style>{`:is(${x.point}):not(:disabled) { outline: 3px solid #ffcf6e; outline-offset: -2px; box-shadow: 0 0 16px 3px #ffb84a99; } .shell[data-phone='true'] .dock:not([data-drawer='true']):has(:is(.rail, .medals, .shelves, .designer-tile):is(${x.point}, :has(${x.point}))) .shelf { outline: 3px solid #ffcf6e; outline-offset: -2px; }`}</style>}
    <b className="num">{n}<small>of {of}</small></b><div><h3>{x.title}</h3><p>{(coarse() && x.touch) || x.text}</p></div>
    <div className="acts"><button type="button" className="btn" onClick={() => learn([lessonKey(sid, x.id)])}>Skip</button><button type="button" className="btn quiet" onClick={skipLessons}>Skip all</button></div></div>;
}
/** One line about something new, once. */
export function News() {
  const { news, sid, lessons, set } = usePick('news', 'sid', 'lessons', 'set'), type = cardType(news), a = news ? about(type ? 'raid:' + type : news) : null, pic = type ? guidePicture(pageOf(type, type === 'ballista' || type === 'volley')) : null, tip = type && news!.startsWith('edrun:') ? COUNTER[type] : null;
  useEffect(() => { if (!news || pic) return; const t = setTimeout(() => set({ news: null }), 7000); return () => clearTimeout(t); }, [news, set, pic]); // a raider's card stays until closed or replaced
  // a step of the campaign has the corner to itself, a raider's card has its own place
  return a ? <div key={news} className={'panel news rise' + (pic ? ' vellum raid-card' : '')} data-step={!pic && lessons && !!LESSONS[sid]} role="status">{pic ? <img className="portrait" src={pic} alt="" width={64} height={64} /> : <Icon n={type ?? news!} size={28} />}<p>{pic && <small>{type! in ENEMIES ? 'New engine' : 'New enemy'}</small>}<b>{a.name}. </b>{a.line}{tip && <em>{tip}</em>}</p><B n="close" label="Close" go={() => set({ news: null })} /></div> : null;
}
/** What the captain or a soldier just said, for anyone who cannot hear it. */
export const Said = () => { const said = useGame(g => g.said); return said ? <p className="said" aria-live="polite">{said}</p> : null; };
export const Toast = () => { const toast = useGame(g => g.toast); return <div className="toast" role="alert">{toast && <p className="panel rise">{toast}</p>}</div>; };
export const Turned = () => <div className="turned"><Icon n="phone" size={48} /><h2>Turn your phone</h2><p>The yard needs the long side. Menus and reviews work either way.</p></div>;

'use client';
// The buttons of the camera: who has it, who it follows, and the bars of the movie picture.
import { useEffect, useRef, useState } from 'react';
import { followOn, hop, playReel, shoot, toggle } from '../actions.ts';
import { humanName } from '../names.ts';
import { indexOf } from '../recording.ts';
import { label } from '../../sim/model.ts';
import { camOf, useGame } from '../store.ts';
import { B, usePick } from './bits.tsx';
import { Icon } from './icons.tsx';

export const useCam = () => useGame(camOf);
/** Two buttons beside the playback speeds. */
export function CameraButtons() {
  const cam = useCam();
  return <span className="cams"><B n="film" label="Movie camera: the game films the battle" k="movie" on={cam === 'movie'} go={() => shoot('movie')} /><B n="eye" label={cam === 'follow' ? 'See through their eyes' : cam === 'eyes' ? 'Let go of this soldier' : 'Follow one soldier'} k="follow" on={cam === 'follow' || cam === 'eyes'} go={followOn} /></span>;
}
/** What somebody is called: by name if they have one. */
function Whom() {
  const { star, rec: r } = usePick('star', 'rec'), k = star && r ? indexOf(r).slot.get(star) : undefined, b = k === undefined ? undefined : r!.bodies[k]; if (!b) return null;
  const name = humanName({ ...b }); return <span className="whom"><b>{name ?? label(b.id)}</b>{name && <small>{label(b.id)}</small>}</span>;
}
/** The small bar while the game has the camera. In a movie it goes away until the mouse moves. */
export function CameraBar() {
  const cam = useCam(), { playing, reel, filming, filmed } = usePick('playing', 'reel', 'filming', 'filmed'), [awake, wake] = useState(true), timer = useRef<ReturnType<typeof setTimeout>>(undefined), movie = cam === 'movie';
  useEffect(() => {
    if (!movie) return; const stir = () => { wake(true); clearTimeout(timer.current); timer.current = setTimeout(() => wake(false), 2600); }; stir();
    window.addEventListener('pointermove', stir); window.addEventListener('keydown', stir); return () => { clearTimeout(timer.current); window.removeEventListener('pointermove', stir); window.removeEventListener('keydown', stir); };
  }, [movie]);
  if (cam === 'free') return null;
  return <>
    {movie && <div className="letterbox" aria-hidden><i /><i /></div>}
    <div className="panel cambar" role="toolbar" aria-label="Camera" data-asleep={movie && !awake && playing && !filming}>
      {movie ? <>{!filming && <B n={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} k="Space" go={toggle} />}<span className="whom"><b>{filming ? 'Saving the highlights' : reel ? 'Highlights' : 'Movie camera'}</b><small>{filming ? filmed ? `${Math.floor(filmed * 100)}% done, picture by picture` : 'Getting ready' : 'Click the picture to take over'}</small></span></>
        : <><Whom /><B n="eye" label={cam === 'eyes' ? 'Back behind them' : 'Through their eyes'} text={cam === 'eyes' ? 'From behind' : 'First person'} on={cam === 'eyes'} go={() => shoot(cam === 'eyes' ? 'follow' : 'eyes')} /><B n="next" label="Next soldier, or whoever killed this one" text="Next" k="hop" go={() => hop()} /></>}
      <B n="close" label={filming ? 'Stop without saving' : movie ? 'End the film' : 'Take the camera back'} k="Esc" go={() => shoot('free')} />
    </div>
  </>;
}
/** The best of the battle, as a short film. */
export const Highlights = ({ save }: { save?: boolean }) => { const filming = useGame(g => g.filming); return <button type="button" className="btn" disabled={filming} onClick={() => playReel(save)}><Icon n={save ? 'lower' : 'film'} size={18} /> {save ? (filming ? 'Filming the highlights' : 'Save the highlights as a video') : 'Watch the highlights'}</button>; };

'use client';
import dynamic from 'next/dynamic';

const Game = dynamic(() => import('../game/Game'), {
  ssr: false,
  loading: () => <div className="loading">Opening the yard</div>,
});
/** ?gallery shows every model and state without a run. */
const Gallery = dynamic(() => import('../game/view/gallery'), { ssr: false });
/** ?feast plays the Prologue's opening shot in the engine. */
const Feast = dynamic(() => import('../game/view/feast'), { ssr: false });
/** ?animations shows each unit doing everything it can do, to judge how it moves. */
const Animations = dynamic(() => import('../game/view/animations'), { ssr: false });
const Bench = dynamic(() => import('../game/view/bench'), { ssr: false });
/** ?layout lets you drag and annotate the HUD, then copy the changes. */
const LayoutMode = dynamic(() => import('../game/ui/LayoutMode'), { ssr: false });
export default function Page() {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  return <>{q?.has('bench') ? <Bench /> : q?.has('feast') ? <Feast /> : q?.has('animations') ? <Animations /> : q?.has('gallery') ? <Gallery /> : <Game />}<LayoutMode /></>;
}

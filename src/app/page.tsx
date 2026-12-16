'use client';
import dynamic from 'next/dynamic';

const Game = dynamic(() => import('../game/Game'), {
  ssr: false,
  loading: () => <div className="loading">Opening the yard</div>,
});
export default function Page() {
  return <Game />;
}

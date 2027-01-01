import { useEffect, useState } from 'react';
import { speak } from '../sound.ts';
import { useGame } from '../store.ts';
import { hushChief } from '../voice.ts';
import { waveVoice } from '../waveVoice.ts';
import { Icon } from './icons.tsx';

// Closing the panel, opening the guide and selecting pieces all remount the yard.
let announced = '';

export function WaveWarning({ warning, weather, waveKey }: { warning: string; weather: string | null; waveKey: string }) {
  const call = waveVoice(warning), file = call?.file;
  const volume = useGame(g => g.sound && !g.dialog && !g.entering && g.screen === 'play' && g.phase === 'build' ? g.voice / 100 : 0);
  const taken = useGame(g => !!g.taunt); // the enemy commander has the word
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!file || !volume || taken || announced === waveKey) return;
    const timer = setTimeout(() => {
      if (document.hidden || announced === waveKey) return;
      announced = waveKey;
      setPlaying(true);
    }, 450);
    return () => clearTimeout(timer);
  }, [file, volume, taken, waveKey]);

  useEffect(() => {
    if (!playing) return;
    const end = () => setPlaying(false);
    if (!file || !volume) { end(); return; }
    const controller = new AbortController();
    let stop: (() => void) | undefined, timer: ReturnType<typeof setTimeout>;
    document.addEventListener('visibilitychange', end);
    void speak(file, volume, 0, controller.signal).then(take => {
      if (controller.signal.aborted) { take?.stop(); return; }
      if (!take) { end(); return; }
      stop = take.stop;
      timer = setTimeout(end, take.secs * 1000);
    });
    return () => {
      controller.abort();
      stop?.();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', end);
    };
  }, [file, volume, playing]);

  const label = playing ? 'Stop guide warning' : 'Play guide warning';
  return <div className="wave-alert warning">
    {call && volume > 0 ? <button type="button" className="wave-voice" aria-label={label}
      title={call.words} onClick={() => { announced = waveKey; hushChief(); setPlaying(!playing); }}>
      <Icon n={playing ? 'pause' : 'play'} size={17}/>
    </button> : <Icon n="warn" size={20}/>}
    <span>{warning}{weather && <small>{weather}</small>}</span>
  </div>;
}

import { useEffect } from 'react';
import { chapter } from '../../sim/campaign.ts';
import { reading } from '../sound.ts';
import { useGame } from '../store.ts';
import { voiceFile, yardLines } from './reel.ts';

// One last line over the playable yard. No modal, and it gets out of the way
// as soon as the player picks a tool or inspects something.
export function Arrival() {
  const sid = useGame((g) => g.sid),
    s = useGame((g) => g.scenario());
  const show = useGame((g) => g.arrival && !g.dialog && !g.sel && g.tool === 'select');
  const volume = useGame((g) => (g.sound && !g.journey.muted ? g.voice / 100 : 0));
  const [speaker, words] = yardLines[chapter(sid) - 1];
  useEffect(() => {
    const hide = () => useGame.setState({ arrival: false });
    if (!show) {
      hide();
      return;
    }
    let cancelled = false,
      stop: (() => void) | undefined;
    const begin = setTimeout(async () => {
      if (!volume || document.hidden) return;
      const take = await reading(voiceFile(speaker, words));
      if (!cancelled && take) stop = take.start(0, volume).stop;
    }, 550);
    const end = setTimeout(hide, 6900);
    document.addEventListener('visibilitychange', hide);
    return () => {
      cancelled = true;
      clearTimeout(begin);
      clearTimeout(end);
      stop?.();
      document.removeEventListener('visibilitychange', hide);
    };
  }, [show, speaker, words, volume]);
  return show ? (
    <aside className="edrun-order" role="status">
      <b>
        {s.lesson} · {s.duration} s · {s.convoy} carts
      </b>
      <p>
        <strong>{speaker}</strong> {words}
      </p>
    </aside>
  ) : null;
}

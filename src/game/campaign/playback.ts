import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sounds } from './living/cues.js';
import { reading, play, soundBed } from '../sound.ts';
import { useGame } from '../store.ts';
import { filmShot, holdTime, type Cue } from './reel.ts';

export type Frame = { cue?: Cue; time: number; progress: number; mouth: number; paused: boolean; screening?: boolean };
type Take = NonNullable<Awaited<ReturnType<typeof reading>>>;
const blank = (cue?: Cue): Frame => ({ cue, time: 0, progress: 0, mouth: 0, paused: false });

// One clock drives captions, camera, sound and motion. Suspending a tab must
// never advance a scene or leave the last speaker talking in another screen.
export function usePlayback(cue: Cue | undefined, ready: boolean, onFinish: () => void) {
  const sound = useGame((g) => g.sound),
    voice = useGame((g) => g.voice),
    muted = useGame((g) => g.journey.muted);
  const [paused, pause] = useState(false);
  const [hidden, hide] = useState(false);
  const frame = useRef<Frame>(blank()),
    finish = useRef(onFinish);
  const bar = useRef<HTMLDivElement>(null);
  const volume = sound && !muted ? voice / 100 : 0;
  useLayoutEffect(() => {
    finish.current = onFinish;
  });
  useEffect(() => {
    const check = () => hide(document.hidden);
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  useLayoutEffect(() => {
    frame.current = blank(cue);
    if (bar.current) bar.current.style.transform = 'scaleX(0)';
    if (!cue) pause(false);
  }, [cue]);
  useEffect(() => {
    const f = frame.current;
    f.paused = !!cue;
    if (!cue || paused || hidden || !ready) return;
    let stopBed: (() => void) | undefined;
    let closed = false,
      raf = 0,
      timeout = 0,
      voiceSource: ReturnType<Take['start']> | undefined;
    const run = async () => {
      const take =
        cue.voice && volume
          ? await Promise.race([
              reading(cue.voice),
              new Promise<null>((resolve) => {
                timeout = window.setTimeout(() => resolve(null), 1500);
              }),
            ])
          : null;
      if (closed) return;
      f.paused = false;
      if (volume) stopBed = soundBed(sounds(cue.id), () => f.time, volume);
      const lead = cue.id === '1b5-0' ? 0.9 : cue.saying ? 0.72 : 0.26;
      const film = filmShot(cue);
      const duration =
        film?.duration ??
        (take ? Math.max(take.duration + lead + (cue.id === '3e2-2' ? 1.65 : 0.68), holdTime(cue) * 0.86) : holdTime(cue));
      let start = performance.now() - 1000 * f.time;
      const tick = (now: number) => {
        if (closed) return;
        const prev = f.time;
        f.time = Math.max(prev, (now - start) / 1000);
        if (take && f.time >= lead && f.time < lead + take.duration && !voiceSource)
          voiceSource = take.start(Math.max(0, prev - lead), volume);
        if (voiceSource && take && voiceSource.elapsed() < take.duration) {
          f.time = lead + voiceSource.elapsed();
          // Carry the audio clock into the tail of the shot. A slow first
          // draw must not skip the reaction frames when the line ends.
          if (film) start = now - 1000 * f.time;
        }
        f.progress = Math.min(1, f.time / duration);
        f.mouth += ((voiceSource?.level() ?? 0) - f.mouth) * 0.49;
        if (bar.current) bar.current.style.transform = 'scaleX(' + f.progress + ')';
        if (cue.id === '1b1-1' && prev < 0.82 && f.time >= 0.82) play('knock', 0.25, 0.18, 1.36);
        if (cue.id === '1b5-0' && prev < 0.14 && f.time >= 0.14) play('horn', 0.15, -0.28, 0.84);
        if (cue.id === '1b8-0' && prev < 0.18 && f.time >= 0.18) play('gate', 0.18, 0.16);
        if (cue.id === '3e2-3' && prev < 2.1 && f.time >= 2.1) play('toll', 0.1, 0, 0.78);
        if (cue.id==='13e0-7'&&prev<duration*.4&&f.time>=duration*.4)play('toll',.47,0,.79)
        if (cue.id==='13e0-9'&&prev<.48&&f.time>=.48)play('toll',.31,0,.82)
        if (cue.id==='10b1-6'&&prev<duration*.32&&f.time>=duration*.32)play('gate',.14,-.42,.79)
        if (cue.id==='15e0-0'){
          for(const [at,rate] of [[.18,.93],[1.1,1.16],[2.08,1.39]])if(prev<at&&f.time>=at)play('toll',.1,0,rate)
        }
        if (f.progress >= 1) finish.current();
        else raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    void run();
    return () => {
      closed = true;
      clearTimeout(timeout);
      cancelAnimationFrame(raf);
      stopBed?.();
      voiceSource?.stop();
    };
  }, [ready, cue, hidden, volume, paused]);
  return { frame, bar, paused, pause };
}

import { useEffect, useRef, type RefObject } from 'react';
import { useGame } from '../store.ts';
import type { Frame } from './playback.ts';
import { candlePlate } from './living/plate.ts';
import { filmShot } from './reel.ts';

// Preload during the opening cue. The story clock owns audio,
// captions, navigation and saves whether the movie can play or not.
export default function CampaignFilm({ frame, src }: { frame: RefObject<Frame>; src: string }) {
  const layer = useRef<HTMLCanvasElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = player.current!;
    const moths = layer.current && candlePlate(layer.current);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0,
      lastGoodFrame = -Infinity,
      failed = false,
      closed = false;
    const suspend = () => {
      if (document.hidden) video.pause();
    };
    document.addEventListener('visibilitychange', suspend);
    const sync = () => {
      const f = frame.current;
      const shot = filmShot(f.cue);
      const still = useGame.getState().calm || reduced.matches;
      const stop = !shot || still || f.paused || document.hidden;
      if (stop && !video.paused) video.pause();
      let visible = false;
      if (shot && !failed && !video.error && video.readyState >= 1) {
        const target = still ? shot.still : shot.start + Math.min(f.time, shot.duration - 1 / 24);
        const delta = Math.abs(video.currentTime - target);
        const tolerance = stop ? 1 / 24 : 0.12;
        if (!video.seeking && delta > tolerance) {
          // Seek just inside the frame, even on browsers rounding to microseconds.
          const ranges = video.seekable;
          if (ranges.length && ranges.end(ranges.length - 1) > target) video.currentTime = target + 0.001;
        }
        const synced = !video.seeking && delta <= tolerance;
        const now = performance.now();
        if (synced && video.readyState >= 2) lastGoodFrame = now;
        // Keep the last decoded image through a quick seek. Longer waits
        // reveal the live performance without stalling the story clock.
        visible = now - lastGoodFrame < 180;
        // Ease away small decoder delays without a visible jump. Replaying
        // an ended video would flash the wide shot before the next scene.
        if (synced && !stop && !video.ended) {
          const drift = target - video.currentTime;
          const rate = Math.abs(drift) < 0.032 ? 1 : drift > 0 ? 1.04 : 0.96;
          if (Math.abs(video.playbackRate - rate) > 0.001) video.playbackRate = rate;
        }
        if (synced && !stop && !video.ended && video.paused) {
          video.play().catch((error) => {
            if (!closed && error.name !== 'AbortError') failed = true;
          });
        }
      }
      moths?.draw(visible && !still && (f.cue?.id === '1b0-1' || f.cue?.id === '1b0-2') ? video.currentTime : -1);
      if (f.screening !== visible) {
        f.screening = visible;
        video.style.opacity = visible ? '1' : '0';
      }
      if (!video.error && !failed) raf = requestAnimationFrame(sync);
      else video.pause();
    };
    sync();
    return () => {
      moths?.dispose();
      closed = true;
      document.removeEventListener('visibilitychange', suspend);
      cancelAnimationFrame(raf);
      video.pause();
      frame.current.screening = false;
    };
  }, [frame, src]);

  return (
    <>
      <video
        className="feast-film"
        ref={player}
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        aria-hidden="true"
        src={src}
      />
      {src.endsWith('kingsbell-feast.mp4') && (
        <canvas
          className="feast-film"
          style={{ opacity: 1, background: 'transparent' }}
          ref={layer}
          width={1920}
          height={1080}
          aria-hidden="true"
        />
      )}
    </>
  );
}

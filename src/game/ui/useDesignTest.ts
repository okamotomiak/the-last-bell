import { useCallback, useEffect, useRef, useState } from 'react';
import type { Blueprint, V3 } from '../../sim/model.ts';
import { HZ, SAMPLE } from '../../sim/tune.ts';
import {
  applyTest, trialRun, type TestWind,
  DesignTest,
  testLimit,
  type TestCommand,
  type Feedback,
  type Snip,
  type Opponent,
} from '../designerTest.ts';
import { newRecording, firstFailure, joinKind, since, type Recording } from '../recording.ts';
import type { Film } from './DesignScene.tsx';
import { testEntry, type Site } from '../designYard.ts';
import { loadPhysics } from '../view/wreck.ts';
import { play as effect, preload, soundOf, strainSound } from '../sound.ts';

function listen(rec: Recording, from: number, to: number) {
  strainSound(rec, from, to);
  for (let i = since(rec.events, from+1); i < rec.events.length; i++) {
    const event = rec.events[i];
    if (event.tick > to) break;
    if (event.type !== 'split' && event.type !== 'release' && event.type !== 'fracture') continue;
    const cue = soundOf(event, undefined, joinKind(rec, event));
    if (cue) effect(cue[0],cue[1],event.pos[0]/6,cue[2]);
  }
}

type Runner = { postMessage(command: TestCommand): void; terminate(): void };

// A page left open during an update may reference a retired worker chunk.
// Only retry before frame zero. A mid-run restart could silently lose cuts.
function runner(
  start: Extract<TestCommand, { start: Blueprint }>,
  receive: (data: Feedback) => void,
  fail: (reason: string) => void,
): Runner {
  let worker: Worker | undefined, trial: DesignTest | undefined;
  let stopped = false,
    started = false,
    retrying = false;
  const dispatch = (data: Feedback) => {
    if (stopped) return;
    started = true;
    receive(data);
  };
  const step = (steps: number, snip?: Snip) => {
    if (!trial || stopped) return;
    try {
      // Match the copy boundary of postMessage, including mutable shot data.
      dispatch(structuredClone(trial.advance(steps, snip)));
    } catch (e) {
      console.error('Trap test failed', e);
      fail('Physics stopped. Your design is intact. Press Test to retry.');
    }
  };
  const recover = () => {
    if (stopped || retrying) return;
    if (started) return fail('The test stopped. Your design is intact. Press Test to retry.');
    retrying = true;
    worker?.terminate();
    worker = undefined;
    loadPhysics()
      .then((R) => {
        if (stopped) return;
        const copy = structuredClone(start);
        trial = new DesignTest(R, copy.start, copy.scout, copy.opponent, copy.sc, copy.onBench, copy.route);
        step(0);
      })
      .catch((e) => {
        if (stopped) return;
        console.error('Could not load test physics', e);
        fail('Physics could not load. Save your design, then refresh and try again.');
      });
  };
  try {
    worker = new Worker(new URL('../designer.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Feedback & { error?: string }>) => {
      if (stopped || retrying) return;
      if (data.error) {
        console.error('Trap test worker', data.error);
        recover();
      } else dispatch(data);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      recover();
    };
    worker.onmessageerror = recover;
    worker.postMessage(start);
  } catch {
    recover();
  }
  return {
    postMessage(command) {
      if (worker) worker.postMessage(command);
      else if ('steps' in command) queueMicrotask(() => step(command.steps, command.snip));
    },
    terminate() {
      stopped = true;
      worker?.terminate();
      trial?.free();
      trial = undefined;
    },
  };
}

/** Message-driven stepping lets the player pause at a contact, cut a
 * particular line and rewind. Never run ahead while a slow worker catches up. */
export function useDesignTest(error: (message: string) => void) {
  const job = useRef<Runner | null>(null);
  const [film, setFilm] = useState<Film>();
  const [blocked, setBlocked] = useState<string>();
  const [playing, play] = useState(false),
    [speed, rate] = useState(1),
    [busy, wait] = useState(false);
  /** a line was cut or a mechanism worked by hand in this test */
  const helped = useRef(false);
  const live = useRef<Film | undefined>(undefined),
    pending = useRef(false);
  // Keep a pause/seek or manual cut requested while a worker step is in flight.
  const queued = useRef<{ seek?: number; cut?: Snip; step?: number }>({});
  const present = useCallback((f?: Film) => {
    live.current = f;
    setFilm(f);
  }, []);
  const stop = useCallback(() => {
    setBlocked(undefined);
    job.current?.terminate();
    job.current = null;
    pending.current = false;
    queued.current = {};
    play(false);
    wait(false);
    present(undefined);
  }, [present]);
  useEffect(() => () => job.current?.terminate(), []);
  const start = useCallback(
    (draft: Blueprint, wind: TestWind, scout?: V3, opponent?: Opponent, site?: Site, route?: V3[]) => {
      const { bp, sc } = trialRun(draft, wind, site);
      stop();
      preload();
      rate(1);
      let slow = false;
      helped.current = false;
      const rec: Recording = newRecording(1, bp, sc);
      wait(true);
      pending.current = true;
      job.current = runner(
        { start: bp, ...testEntry(scout, route, site), opponent, sc, onBench: !site },
        (data) => {
          const first = !live.current;
          applyTest(rec, data, !!site);
          if (!slow && data.data.events.length) {
            const failure = firstFailure(rec);
            if (failure && failure.type !== 'shift') {
              slow = true;
              rate(0.25);
            }
          }
          const q = queued.current;
          queued.current = {};
          if (q.seek === undefined) listen(rec, live.current?.tick ?? -1, data.tick);
          present({ rec, site, end: data.tick, helped: helped.current, tick: q.seek ?? data.tick, tension: data.tension, reset: data.reset ?? live.current?.reset });
          if (data.message) error(data.message);
          pending.current = false;
          wait(false);
          if (data.blocked) {
            setBlocked(data.message);
            play(false);
          } else if (first && !q.cut) play(true);
          if ((q.cut || q.step) && data.tick < testLimit) {
            if (q.seek !== undefined) queued.current = { seek: q.seek };
            pending.current = true;
            job.current?.postMessage({ steps: q.step ?? 0, snip: q.cut });
          }
          if (data.tick >= testLimit) play(false);
        },
        (reason) => {
          stop();
          error(reason);
        },
      );
    },
    [error, present, stop],
  );
  const advance = useCallback(
    (steps: number, snip?: Snip) => {
      const f = live.current;
      if (!job.current || !f) return;
      if (pending.current) {
        if (snip) queued.current = { cut: snip };
        else if (!queued.current.cut) queued.current = { step: steps };
        return;
      }
      if (f.tick < f.end) {
        if (snip) {
          error('Return to Live to cut a line.');
          return;
        }
        const tick = Math.min(f.end, f.tick + steps);
        listen(f.rec, f.tick, tick);
        present({ ...f, tick });
      } else if (f.end < testLimit) {
        pending.current = true;
        job.current.postMessage({ steps, snip });
      } else play(false);
    },
    [error, present],
  );
  useEffect(() => {
    if (!playing) return;
    let id = 0,
      t = performance.now(),
      carry = 0;
    function animate(now: number) {
      carry += Math.min(0.1, (now - t) / 1000) * HZ * speed;
      t = now;
      if (carry >= SAMPLE && !pending.current) {
        const steps = Math.min(9, Math.floor(carry / SAMPLE) * SAMPLE);
        carry = Math.min(SAMPLE, carry - steps);
        advance(steps);
      }
      id = requestAnimationFrame(animate);
    }
    id = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, advance]);
  const seek = (tick: number) => {
    play(false);
    const f = live.current;
    if (f) {
      const pos = Math.max(0, Math.min(f.end, tick));
      if (pending.current) queued.current = { cut: queued.current.cut, seek: pos };
      present({ ...f, tick: pos });
    }
  };
  return {
    start,
    blocked,
    playing,
    play,
    speed,
    rate,
    busy,
    stop,
    film,
    seek,
    step() {
      play(false);
      advance(SAMPLE);
    },
    cut(s: Snip) {
      helped.current = true;
      advance(0, s);
    },
  };
}

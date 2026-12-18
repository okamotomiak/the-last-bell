'use client';
import { useEffect, useState } from 'react';
import { layout, SCENARIOS } from '../sim/scenarios.ts';
import type { Impact, Kind, RaiderType } from '../sim/model.ts';
import { perf, player, useGame } from './store.ts';
import { headTick } from './recording.ts';

/** Open with ?bench to run the plan's prototype load: 200 pieces, 20 raiders, 50 pieces of active debris, recording on. */
export function Bench() {
  const [out, setOut] = useState<string | null>(null);
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('bench')) return;
    let stop = false;
    void (async () => {
      const puts: [Kind, number, number, number?][] = [];
      for (const z of [-3, 0]) for (let i = 0; i < 20; i++) puts.push(['post', -7.5 + i * 0.775, z]); // 40 posts
      for (let row = 0; row < 8; row++)
        for (let i = 0; i < 16; i++) puts.push(['stone', -7.3 + i * 0.95 + (row % 2) * 0, [-1.2, 1.4, 2.6, 3.8][row >> 1]]); // 128 stones
      for (let i = 0; i < 6; i++) for (const z of [-3, 0]) puts.push(['beam', -6.3 + i * 2.52, z]); // 12 beams
      for (let i = 0; i < 20; i++) puts.push(['post', -7.5 + i * 0.775, 5.4]);
      const impacts: Impact[] = Array.from({ length: 50 }, (_, i) => ({
        t: 8 + (i % 25) * 0.5,
        from: [((i * 7) % 15) - 7, 4, 17],
        target: [((i * 5) % 15) - 7, 0.6 + (i % 3) * 0.5, 3.8 - (i % 5) * 1.6],
        mass: 120 + (i % 4) * 40,
        flight: 1.1,
      }));
      const q = new URLSearchParams(location.search), many = +(q.get('n') ?? 20), type = (q.get('type') ?? undefined) as RaiderType | undefined; // ?n=60&type=zombie
      const s = { ...SCENARIOS.sandbox, duration: 45, groups: [{ t: 0, count: many, type }], impacts },
        bp = layout('sandbox', 1, 5, puts, []);
      const runs: string[] = [];
      for (let k = 0; k < 4 && !stop; k++) {
        // the first run warms up and is not reported
        const g = useGame.getState();
        if (g.phase !== 'build') g.build();
        useGame.setState({ screen: 'play', sid: 'sandbox', bp, scenario: () => s, coach: -1 });
        await new Promise((r) => setTimeout(r, 500));
        useGame.getState().start();
        const ft: number[] = [];
        let prev = performance.now(),
          t0 = 0,
          peak = 0;
        await new Promise<void>((done) => {
          const f = (n: number) => {
            const r = useGame.getState().rec;
            if (stop || !r) return done();
            if (player.cursor > 2) {
              if (!t0) t0 = n;
              else ft.push(n - prev);
            }
            prev = n;
            peak = Math.max(peak, r.bodies.length);
            if (r.result && player.cursor >= r.result.tick) return done();
            if (useGame.getState().phase !== 'run') return done();
            requestAnimationFrame(f);
          };
          requestAnimationFrame(f);
        });
        if (stop || !ft.length) return;
        const wall = (performance.now() - t0) / 1000,
          sorted = [...ft].sort((a, b) => a - b),
          r = useGame.getState().rec!,
          mb = r.frames.reduce((a, f) => a + f.xf.byteLength, 0) / 1e6,
          line = {
            run: k,
            pieces: bp.pieces.length,
            raiders: many,
            bodiesPeak: peak,
            frames: ft.length,
            avgFps: +(1000 / (ft.reduce((a, b) => a + b, 0) / ft.length)).toFixed(1),
            p95ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1),
            simSeconds: +((player.cursor - 2) / 60).toFixed(1),
            wallSeconds: +wall.toFixed(1),
            avgTickMs: +(perf.simMs / perf.simTicks).toFixed(2),
            worstTickMs: +perf.worst.toFixed(1),
            replayMB: +mb.toFixed(1),
            breaks: r.events.filter((e) => ['split', 'fracture', 'release'].includes(e.type)).length,
            reroutes: r.events.filter((e) => e.type === 'reroute').length,
            head: headTick(r),
          };
        if (k) runs.push(JSON.stringify(line));
        (window as unknown as { bench: string[] }).bench = runs;
        setOut(runs.length ? runs.join('\n') : 'Warming up');
      }
      (window as unknown as { benchDone: boolean }).benchDone = true;
    })();
    return () => {
      stop = true;
    };
  }, []);
  return out ? (
    <pre className="panel absolute left-3 top-24 p-3 text-xs max-w-[60vw] whitespace-pre-wrap" aria-label="Benchmark results">
      {out}
    </pre>
  ) : null;
}

import { useEffect, useRef } from 'react';
import type { Blueprint, Scenario } from '../../sim/model.ts';
import type { RaidPath } from '../../sim/raidPaths.ts';
import { open4work, useGame } from '../store.ts';
import { type Marks, TONE } from './marks.ts';

export function useRaidPaths(bp: Blueprint, scenario: Scenario) {
  const enabled = useGame(g => g.screen === 'play' && g.raidPaths && open4work(g) && !g.ledger?.fighting);
  const worker = useRef<Worker | null>(null);
  const paths = useRef<RaidPath[]>([]);
  const request = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    const fail = () => {
      useGame.getState().say('Could not preview the raider paths.');
      useGame.getState().set({ raidPaths: false });
    };
    try {
      const w = worker.current = new Worker(new URL('../../sim/raidPaths.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => {
        if (data.id !== request.current) return;
        if (data.paths) paths.current = data.paths;
        else fail();
      };
      w.onerror = fail;
      return () => { w.terminate(); worker.current = null; };
    } catch { fail(); }
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    const id = ++request.current;
    const timer = setTimeout(() => worker.current?.postMessage({ id, bp, scenario }), 160);
    return () => { clearTimeout(timer); paths.current = []; };
  }, [bp, scenario, enabled]);
  return paths;
}

export function drawRaidPaths(m: Marks, paths: RaidPath[]) {
  for (const { points, blocked, crawl } of paths) {
    m.dashes(points, .085, TONE.ochre, .34, .2);
    let gap = 0;
    for (let i = 1; i < points.length; i++) {
      const [x, y, z] = points[i], prev = points[i - 1];
      const dx = x - prev[0], dz = z - prev[2], len = Math.hypot(dx, dz);
      gap += len;
      if (gap < 3 || !len) continue;
      m.chevron(x, y, z, dx / len, dz / len, .21, .072, TONE.ochre);
      gap = 0;
    }
    if (crawl) m.ring(...crawl, .36, .06, TONE.verd, .25, 12);
    const end = points.at(-1);
    if (blocked && end) m.cross(...end, .29, .11, TONE.ember);
  }
}

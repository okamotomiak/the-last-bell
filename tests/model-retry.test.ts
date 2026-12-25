// A model that fails to load is asked for again, whoever it belongs to.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { ActorBatch } from '../src/game/view/actors.ts';
import { Dornaks } from '../src/game/view/dornakMotion.ts';
import { loader } from '../src/game/view/gltf.ts';
import { Mounts } from '../src/game/view/mounts.ts';
import { Wildlife } from '../src/game/view/wildlife.ts';

const settled = () => new Promise(r => setImmediate(r));
const cases: Record<string, () => { ask: () => void; redraw: (f: () => void) => void }> = {
  dornak: () => { const d = new Dornaks(new T.Group()); return { ask: () => d.request(), redraw: f => { d.redraw = f; } }; },
  warhorse: () => { const m = new Mounts(new T.Group()); return { ask: () => m.request('warhorse'), redraw: f => { m.redraw = f; } }; },
  bear: () => { const w = new Wildlife(new T.Group()); return { ask: () => w.preload('bear'), redraw: f => { w.redraw = f; } }; },
  warg: () => { const b = new ActorBatch(); return { ask: () => b.start('warg'), redraw: () => {} }; },
};
for (const [name, make] of Object.entries(cases)) test(`the ${name} is asked for again after a failed download, a little later each time`, async t => {
  const win = globalThis as { window?: unknown }, had = win.window, good = loader.loadAsync, warn = console.warn; let asks = 0;
  t.mock.timers.enable({ apis: ['setTimeout'] }); win.window ??= {}; console.warn = () => {}; loader.loadAsync = async () => { asks++; throw new Error('offline'); };
  t.after(() => { win.window = had; if (had === undefined) delete win.window; loader.loadAsync = good; console.warn = warn; });
  const { ask, redraw } = make(); redraw(ask);
  ask(); await settled(); ask(); await settled(); assert.equal(asks, 1, 'not on every picture');
  for (const [i, wait] of [2000, 4000, 8000, 16000, 30000, 30000].entries()) {
    t.mock.timers.tick(wait - 1); ask(); await settled(); assert.equal(asks, i + 1);
    t.mock.timers.tick(1); ask(); await settled(); assert.equal(asks, i + 2);
  }
});

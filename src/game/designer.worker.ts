import RAPIER from '@dimforge/rapier3d-compat';
import { DesignTest, type TestCommand } from './designerTest.ts';
const ready = RAPIER.init();
let test: DesignTest | undefined;
self.onmessage = async ({ data }: MessageEvent<TestCommand>) => {
  try {
    await ready;
    if ('start' in data) {
      test?.free();
      test = new DesignTest(RAPIER, data.start, data.scout, data.opponent, data.sc, data.onBench, data.route);
      self.postMessage(test.advance(0));
    } else if (test) self.postMessage(test.advance(data.steps, data.snip));
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Unable to run this test.' });
  }
};

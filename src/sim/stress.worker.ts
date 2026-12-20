import RAPIER from '@dimforge/rapier3d-compat';
import { testBuild } from './stress.ts';
const ready = RAPIER.init();
self.onmessage = async ({ data: { bp, scenario } }) => {
  try {
    await ready;
    self.postMessage(testBuild(RAPIER, bp, scenario));
  } catch {
    self.postMessage(null);
  }
};

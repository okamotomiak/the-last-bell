import RAPIER from '@dimforge/rapier3d-compat';
import { testBuild } from './stress.ts';
const ready = RAPIER.init();
self.onmessage = async ({ data: { bp, scenario, path } }) => {
  try {
    await ready;
    self.postMessage(testBuild(RAPIER, bp, scenario, path));
  } catch {
    self.postMessage(null);
  }
};

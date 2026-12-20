import RAPIER from '@dimforge/rapier3d-compat';
import { ropeTrial, type TrialInput } from './ropeTrial.ts';

const ready = RAPIER.init();
self.onmessage = async ({ data }: MessageEvent<TrialInput>) => {
  try {
    await ready;
    self.postMessage(ropeTrial(RAPIER, data));
  } catch {
    self.postMessage(null);
  }
};

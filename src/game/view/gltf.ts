// One loader for the yard's models, which are packed by scripts/pack-models.mjs.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** When to ask again for a model that failed to load: 2 s later at first, and then up to every 30 s. */
export class Retry {
  private wait = 2000;
  later(again: () => void) { setTimeout(again, this.wait); this.wait = Math.min(30000, this.wait * 2); }
}

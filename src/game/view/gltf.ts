// One loader for the yard's models, which are packed by scripts/pack-models.mjs.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

// Rook Keep, The Eyrie, the night after it and Harl's Ford: their sets, who stands in them, and
// the birds. They borrow the paint, stones and lights of the set they are built in.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { animalModel } from '../view/beastRig.ts';
import { ClipRig } from '../view/clipRig.ts';
import { MountRig, still } from '../view/mountRig.ts';

const { sin, cos, PI } = Math;
const ease = (t, a = 0, b = 1) => T.MathUtils.smoothstep(t, a, b);
const V = (...args) => new T.Vector3(...args);
export const laterShots = ['keep', 'eyrie', 'vigil', 'harl'];
export const nightfall = (key, ending) => key === 'vigil' || (key === 'keep' && !ending);
export const snowbound = (key) => key === 'eyrie' || key === 'vigil';

// Two people and two beasts that only these stops need.
const files = {
  Maela: '/campaign/detail/mountedArcher.glb',
  Lieutenant: '/campaign/detail/footman.glb',
  giantEagle: '/actors/giantEagle.glb',
  griffin: '/actors/griffin.glb',
};
const wanted = { 16: ['giantEagle'], 17: ['giantEagle'], 18: ['Maela', 'Lieutenant', 'griffin'] };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const pending = new Map();
export function visitors(stop, cast) {
  return Promise.all(
    (wanted[stop] ?? []).map((name) => {
      if (cast[name]) return;
      if (!pending.has(name))
        pending.set(
          name,
          loader
            .loadAsync(files[name])
            .then(({ scene }) => {
              cast[name] = scene.children[0];
              cast[name].material.map.anisotropy = 4;
            })
            // The scene plays without its bird, and a rider falls back to somebody already here.
            .catch(() => pending.delete(name)),
        );
      return pending.get(name);
    }),
  );
}

/** Grows as the visitors of a scene arrive, so that one entered in a hurry is set again with them in it. */
export const arrived = (cast) => Object.keys(files).filter((name) => cast[name]).length;

/** One animal in a scene, moved by the same skeleton as in the battles. */
function beast(models, type, scene, own) {
  const base = models[type];
  if (!base) return null;
  const mesh = animalModel(base);
  own(mesh.material);
  own(mesh.skeleton);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const rig = type === 'giantEagle' ? new ClipRig(base.userData) : new MountRig(base.userData, type);
  const state = still(type);
  return {
    mesh,
    pose(t, seed, change) {
      Object.assign(state, still(type, t), change);
      rig.pose(state, 0, 0, t, seed, 0);
      rig.write(mesh.skeleton.bones);
    },
  };
}

export function laterSet({ key, ending, scene, models, own, put, masonry, light, torch, bell, place, update, posts }) {
  const shaft = (x, y, z, long, thick, color, tilt = 0, turn = 0) => {
    const it = put(color, x, y, z, thick, long, thick, turn);
    it.rotation.z = tilt;
    return it;
  };
  if (key === 'keep') {
    // The gate arch still stands. The wall beside it has come down in steps.
    for (let i = -9; i <= 9; i++) {
      const tall = i < -1 ? 9 : i > 5 ? 7 : i > 1 ? 8 - (ending ? Math.max(0, i - 1) : (i * 5) % 3) : 9;
      // A plain core behind the chipped faces, so that no sky shows between them.
      const foot = Math.abs(i) < 2 ? 5 : 0;
      put(0x756b61, i * 0.98, (0.47 * (tall + foot)) / 2, -3.92, 0.98, 0.47 * (tall - foot) - 0.05, 0.6);
      for (let j = 0; j < tall; j++) {
        if (Math.abs(i) < 2 && j < 5) continue;
        put('body_ashlar', i * 0.98 + (j % 2 ? 0.12 : -0.08), 0.24 + j * 0.47, -3.9, 0.99, 0.472, 0.82);
      }
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 6; j++) masonry(side * 1.64, 0.24 + j * 0.48, -3.42, 0.52, 0.47, 0.5, j % 2 ? 0xa79a8c : 0xb9aaa0);
      torch(side * 2.35, -3.2, 2.3);
      for (let j = 0; j < 9 + side * 2; j++) masonry(side * 6.2, 0.4 + j * 0.62, -4.2, 2.2, 0.63, 2.2, j > 7 ? 0x554d49 : 0xa09488);
    }
    for (let n = -4; n <= 4; n++) {
      const a = (n * PI) / 9;
      const wedge = put('body_ashlar', 1.38 * sin(a), 1.62 + 1.18 * cos(a), -3.44, 0.5, 0.5, 0.46);
      wedge.rotation.z = -a;
    }
    put(0x120f11, 0, 1.3, -4.34, 2.8, 2.6, 0.1);
    // Two eagles with a bell between them, cut into the stone over the arch.
    masonry(0, 3.68, -3.45, 3.5, 1.32, 0.2, 0xb4a99b);
    if (models.giantEagle) {
      const stone = own(new T.MeshStandardMaterial({ color: ending ? 0xa59a88 : 0x8f867a, roughness: 1 }));
      for (const side of [-1, 1]) {
        const relief = new T.Mesh(models.giantEagle.geometry, stone);
        relief.scale.set(0.46, 0.66, 0.2);
        relief.position.set(side * 0.9, 3.12, -3.33);
        relief.rotation.y = -side * 0.3;
        relief.castShadow = true;
        scene.add(relief);
      }
    }
    const carved = put('body_bell', 0, 3.72, -3.28, 0.62);
    carved.material = own(new T.MeshStandardMaterial({ color: 0x978c7c, roughness: 1 }));
    carved.scale.z = 0.3;
    if (!ending) place('cart', -4.1, -2.3, 0.66, 1.2);
    else {
      // What is left of the siege tower, beyond the part of the wall that fell.
      for (const [u, v] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]])
        shaft(4.2 + u, 2.5, -6.9 + v, 5 - (u + v), 0.17, 0x1d1613, 0.07 * u);
      for (let j = 0; j < 5; j++) shaft(4.2, 0.8 + j * 0.95, -6.3, 1.9, 0.13, 0x241a15, PI / 2 + 0.12 * sin(j * 3));
      for (const [x, y, w] of [[3.7, 1.2, 2.4], [4.7, 2.6, 2], [4, 3.9, 1.6]]) light(x, -6.2, y, w);
      place('kettle', -0.3, -1.1, 0.005);
      light(-0.4, -1.4, 0.3);
    }
  }
  if (key === 'eyrie' || key === 'vigil') {
    for (const [x, z, w, h, turn] of [
      [-6.4, -7.2, 5.2, 6.4, 0.3],
      [-2.4, -8.6, 4.6, 4.2, 1.4],
      [1.6, -8.4, 4.9, 6.9, 2.2],
      [6.4, -7.4, 5.4, 5, 0.9],
    ])
      put('land_rock', x, h * 0.36, z, w, h, 3.4, turn);
    // The nest, wide enough to stand a cart in.
    for (let i = 0; i < 64; i++) {
      const a = i * 2.4,
        ring = i % 4,
        r = 1.02 + 0.13 * ring;
      const twig = put(i % 3 ? 0x5d4730 : 0x77603f, 2.05 + r * cos(a), 5.2 + 0.13 * ring, -8.2 + 0.86 * r * sin(a), 0.07, 1.35, 0.07);
      // Each lies along the rim, a little askew.
      twig.rotation.set(PI / 2 - 0.16 + 0.1 * sin(i * 5), -a + 0.35 * sin(i * 3), 0, 'YXZ');
    }
  }
  if (key === 'eyrie') {
    const hurt = beast(models, 'giantEagle', scene, own),
      brother = beast(models, 'giantEagle', scene, own);
    if (hurt && brother) {
      hurt.mesh.scale.setScalar(1.35);
      brother.mesh.scale.setScalar(1.35);
      update.push((t, f) => {
        const { line, saying } = f.cue,
          p = f.progress;
        const circle = (it, seed, up) => {
          const a = t * 0.34 + seed * 6.2;
          it.mesh.position.set(1.2 + 4.2 * cos(a), up + 0.4 * sin(a * 2), -9.5 + 2.2 * sin(a));
          it.mesh.rotation.set(0, -a, 0);
          it.pose(t, seed, { flap: 0.3, bank: 0.24 });
        };
        if (!ending) {
          const fall = saying || line < 5 ? 0 : line === 5 ? ease(p, 0.05, 0.62) : 1;
          const near = saying || line < 5 ? 0 : line === 5 ? ease(p, 0.35, 0.95) : 1;
          if (!fall) circle(hurt, 0.1, 6);
          else {
            hurt.mesh.position.set(1.6 - 1.5 * fall, 6 * (1 - fall) * (1 - 0.3 * fall) + 0.02, -8 + 5.1 * fall);
            hurt.mesh.rotation.set(0, 0.35 - 1.2 * (1 - fall), 0.35 * (1 - fall));
            // On the ground it lies over the wing that will not close, still breathing.
            hurt.pose(t, 0.1, fall < 1 ? { flap: 0.8, bank: 0.5 * (1 - fall) } : { dead: 2, laid: 0.3 + 0.02 * sin(t * 2.4) });
          }
          if (!near) circle(brother, 0.55, 6.6);
          else {
            brother.mesh.position.set(3.9 - 1.1 * near, 6.6 - 5 * near + 0.05 * sin(t * 3), -8 + 3.8 * near);
            brother.mesh.rotation.set(0, -0.5, 0);
            brother.pose(t, 0.55, { flap: 0.9, flare: near < 1 ? 0.3 : 0.65 });
          }
          return;
        }
        // Healed. They climb away together, then turn back at the whistle.
        const rise = line === 0 ? ease(p, 0, 1) : 1;
        for (const [it, seed, side] of [[hurt, 0.1, -1], [brother, 0.55, 1]]) {
          if (line < 5 || line === 5) {
            const turn = line === 5 ? ease(p, 0.35, 0.9) : 0;
            it.mesh.position.set(0.7 + side * 1.25, 1.5 + 2.7 * rise + 0.1 * sin(t * 2 + side), -3.2 - 3.9 * rise + 1.2 * turn);
            it.mesh.rotation.set(0, PI - 0.4 * side + turn * (PI - 0.4) * side, 0);
            it.pose(t, seed, { flap: line === 0 ? 1 : 0.7, climb: line === 0 ? 1.5 : 0, bank: 0.3 * turn * side });
          } else circle(it, seed, 5.2 + side * 0.4);
        }
      });
    }
  }
  if (key === 'vigil') {
    bell(-0.3, 2.25, -3.1);
    light(-0.9, -0.55, 0.32, 1.3);
    place('brazier', -0.9, -0.55, 0.007);
  }
  if (key === 'harl') {
    const water = put(0x6f8791, 0, 0.012, -7.2, 46, 0.01, 6.4);
    water.material = own(new T.MeshPhongMaterial({ color: 0x5f7a86, shininess: 80, specular: 0xaebac0, transparent: true, opacity: 0.93 }));
    for (let i = 0; i < 26; i++) {
      const stone = put('land_rock', -6.6 + ((i * 2.63) % 13), 0.03, -4.3 - ((i * 1.37) % 5.6), 0.5 + 0.3 * sin(i), 0.22, 0.46, i);
      stone.castShadow = false;
    }
    // The far bank, with the camp of the men who followed the column.
    put(0x5b5743, 0, 0.18, -16.4, 46, 0.7, 12);
    if (!ending) {
      for (const x of [-4.6, -1.5, 1.7, 4.8]) {
        shaft(x, 1.95, -11.2, 3.2, 0.07, 0x40301f);
        posts.push(put(0xb7231c, x + 0.6, 3.05, -11.2, 1.24, 0.92, 0.06));
      }
      for (const x of [-6.2, -3.1, 3.4, 6.5]) place('tent', x, -13, 0.05, 0.2 * x);
      for (let i = 0; i < 12; i++) {
        const man = put('captain', -5.5 + i * 1 + 0.2 * sin(i * 5), 0.52, -11.7 - (i % 3) * 0.5, 1.7);
        update.push((t) => { man.rotation.y = 0.24 * sin(i * 2 + t * 0.5); });
      }
    }
    // Pikes stacked where the front rank will stand, or stood.
    for (let i = 0; i < 6; i++) {
      shaft(2.6 + i * 0.2, 1.9, -2.7 - 0.12 * i, 3.9, 0.036, 0x70502f, 0.1 * sin(i * 2) + (ending ? 0.12 : 0));
      put(0x9da2a5, 2.6 + i * 0.2 - 1.95 * sin(0.1 * sin(i * 2) + (ending ? 0.12 : 0)), 3.86, -2.7 - 0.12 * i, 0.045, 0.2, 0.02);
    }
    const griffin = beast(models, 'griffin', scene, own);
    if (griffin) {
      griffin.mesh.scale.setScalar(1.1);
      update.push((t, f) => {
        const { line, saying } = f.cue;
        const here = ending || (!saying && line >= 5);
        griffin.mesh.visible = here;
        if (!here) return;
        const down = !ending && line === 5 ? ease(f.progress, 0, 0.55) : 1;
        griffin.mesh.position.set(-2.7, 3.4 * (1 - down), -2.5 - 3 * (1 - down));
        griffin.mesh.rotation.set(0, 0.75, 0);
        griffin.pose(t, 0.3, down < 1 ? { air: 1, up: 2, foot: 0, flare: 0.8, flap: 1, beat: t * 1.5 } : { air: 0, foot: 9, flap: 0 });
      });
    }
  }
}

/** Who stands where, one side of the picture and the other. */
export function laterCast(cue, ending) {
  const { shot, line } = cue;
  if (shot === 'keep') return !ending ? ['Brannoc Tam', 'Mary Teodor'] : line === 1 ? ['Hedda', 'Teodor Brannoc'] : ['Brannoc', 'Teodor'];
  if (shot === 'eyrie') return ['Wenna', 'Teodor Mary Brannoc'];
  if (shot === 'vigil') return ['Brannoc', 'Teodor'];
  if (!ending) return line < 5 ? ['Brannoc', 'Teodor'] : ['Maela', 'Teodor Brannoc'];
  return line === 6 || line === 7 ? ['Maela', 'Teodor'] : ['Lieutenant', 'Teodor'];
}
/** He is on his knees until he is told to go. */
export const humbled = (cue, ending, name, u) =>
  name === 'Lieutenant' && ending ? (cue.line < 4 ? 1 : cue.line === 4 ? 1 - ease(u, 0, 0.6) : 0) : 0;

/** Wider pictures, where there is more to see than a face. */
export function laterView(cue, ending, u) {
  const { shot, line, speaker, words } = cue;
  if (cue.saying) return null;
  if (shot === 'keep' && !ending && line === 0) return [V(-0.6 + 0.9 * u, 1.9, 6.4), V(0, 2.25, -3.2), 42];
  if (shot === 'keep' && !ending && line === 2) return [V(0.35 - 0.3 * u, 2.5, 0.9 - 0.3 * u), V(0, 3.62, -3.4), 36];
  if (shot === 'keep' && !speaker) return [V(-0.9 + 0.8 * u, 2.1, 5.6), V(1.7, 1.9, -5), 44];
  if (shot === 'eyrie' && !ending && line === 1) return [V(-1.3, 1.5, 1.4 - 0.4 * u), V(1.5, 4.7, -7.6), 44];
  if (shot === 'eyrie' && !ending && line === 5) return [V(-0.9 + 0.5 * u, 1.75, 3.9), V(0.9, 1.7 - 0.7 * u, -3.4), 46];
  if (shot === 'eyrie' && !ending && line === 6) return [V(0.05, 1.35, 1.3 - 0.3 * u), V(0.75, 0.85, -2.9), 48];
  if (shot === 'eyrie' && ending && line === 0) return [V(-0.5, 1.5, 4.6), V(0.7, 1.7 + 1.4 * u, -4), 48];
  if (shot === 'eyrie' && ending && line === 5) return [V(-0.35 + 0.2 * u, 1.55, 3), V(0.35, 1.9 + 0.8 * u, -2.6), 50];
  if (shot === 'harl' && words.startsWith('Whose')) return [V(-0.8 + u, 1.9, 4.2), V(0, 1.7, -9), 36];
  if (shot === 'harl' && !ending && line === 5) return [V(0.6 - 0.4 * u, 1.7, 4.4), V(-1.3, 1.45, -2), 45];
  if (shot === 'harl' && ending && line === 8) return [V(0.9 - 0.4 * u, 1.75, 4.8), V(-0.6, 1.1, -1.6), 40];
  return null;
}

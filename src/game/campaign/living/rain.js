import { campTracks } from './tracks.js';
import { retained } from './cues.js';
import * as T from 'three';
import { surface } from './wet.js';
import { heavens } from './sky.js';
import { rainfall, rainFrames } from './shower.js';
import { impact } from './impact.js';
let pending;
async function pack() {
  let a = {},
    loader = new T.TextureLoader();
  a.stone = await loader.loadAsync('/campaign/mossy_cobblestone_Diffuse.webp');
  a.stone.wrapS = a.stone.wrapT = T.RepeatWrapping;
  a.stone.colorSpace = T.SRGBColorSpace;
  await Promise.all(
    ['sky', 'bead', 'earth', 'rings', 'light', 'showers'].map(async (n) => {
      let base = '/campaign/living/';
      if (n === 'light') return (a[n] = await (await fetch(base + 'slim.json')).json());
      if (n === 'showers') {
        const response = await fetch(base + 'rain.bin');
        if (!response.ok) throw new Error('Missing rain bake');
        return (a[n] = rainFrames(await response.arrayBuffer()));
      }
      let tx = await loader.loadAsync(base + n + (n === 'sky' ? '.jpg' : '.webp'));
      a[n] = tx;
      tx.wrapS = tx.wrapT = T.MirroredRepeatWrapping;
      if (n === 'sky') {
        tx.colorSpace = T.SRGBColorSpace;
        tx.wrapS = T.RepeatWrapping;
      }
      if (n === 'rings') {
        tx.generateMipmaps = true;
        tx.minFilter = T.LinearMipMapLinearFilter;
      }
    }),
  );
  return a;
}
export function loadWeather() {
  return (pending ??= pack().catch((error) => {
    pending = null;
    throw error;
  }));
}
export function create(take, k, r, assets, high, id) {
  const { scene, ensemble } = take;
  const damp = retained[k];
  const zone = ['apron', 'keep', 'toll', 'brothers', 'varen', 'tower'].includes(k)
    ? 'tower'
    : ['house', 'tam', 'track', 'camp', 'lane', 'ash', 'gates'].includes(k)
      ? 'ash'
      : 'moor';
  const wide = high && ['bog', 'track', 'house', 'keep', 'toll'].includes(k);
  const root = new T.Group();
  scene.updateMatrixWorld(true);
  const ground = surface(scene, assets, k === 'gates' ? 'tower' : zone, wide, r, damp);
  const sky = damp ? null : heavens(root, scene, zone, k, assets);
  const rain = damp ? null : rainfall(root, zone, k, assets);
  const prints = k === 'track' ? campTracks(root, id) : null;
  const splash = impact(root, scene, ensemble, k, damp);
  root.visible = false;
  scene.add(root);
  const cast = [];
  if (!damp) for (const p of Object.values(ensemble.cast)) if (p.performanceRig) cast.push(p);
  let reflected = false;
  const leave = [];
  return {
    render(take, c, t, u, clock, reduced) {
      root.visible = true;
      const i = Math.floor(t * 24),
        flash = damp ? 0 : sky.frame(t, c);
      let strength = zone === 'moor' ? 0.95 : zone === 'ash' ? 0.41 : 0.83;
      for (let actor of cast) {
        const { b, expression } = actor.performanceRig;
        let phase = actor.performanceRig.name.charCodeAt(1),
          eff = strength * (0.78 + 0.22 * Math.sin(t * 3.09 + phase) + flash * 0.34);
        const q = b[0].quaternion.clone(),
          p = b[1].quaternion.clone(),
          lids = expression?.portrait?.lidPose.value,
          squint = lids?.z,
          e = expression?.y,
          j = expression?.brow.value;
        leave.push(() => {
          b[0].quaternion.copy(q);
          b[1].quaternion.copy(p);
          if (expression) {
            if (lids) lids.z = squint;
            expression.y = e;
            expression.brow.value = j;
          }
        });
        if (!['toll', 'tower', 'keep', 'gates'].includes(k)) {
          b[0].rotation.x += eff * 0.078;
          b[1].rotation.x += eff * 0.049;
          b[0].rotation.z += eff * 0.024;
        }
        if (expression) {
          if (lids) lids.z = Math.min(1, squint + eff * .23 + flash * .19);
          expression.y = e + (1 - e) * Math.min(0.57, eff * 0.295 + flash * 0.22);
          expression.brow.value -= eff * 0.56;
        }
      }
      scene.updateMatrixWorld(true);
      if (!damp) ensemble.actors.refreshLocks(clock);
      scene.updateMatrixWorld(true);
      ground.on(t, flash);
      rain?.(i, flash, take.distance, c, reduced);
      splash(i, t, u);
      prints?.(i);
      if (wide && (!reduced || i % 3 === 0 || !reflected)) {
        ground.reflection(c);
        reflected = true;
      }
    },
    restore() {
      root.visible = false;
      for (const f of leave) f();
      leave.length = 0;
      if (!damp) sky.restore();
      ground.off();
    },
    dispose() {
      root.removeFromParent();
      sky?.dispose();
      ground.dispose();
      root.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        o.geometry?.dispose();
        o.material?.dispose();
      });
    },
  };
}

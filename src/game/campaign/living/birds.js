import { approach } from './reaction.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
const { sin, cos, PI } = Math,
  ss = T.MathUtils.smoothstep;
const loaded = {},
  v = (...args) => new T.Vector3(...args);
let loader;
async function animal(key, r) {
  if (!loader)
    loader = new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .setKTX2Loader(
        new KTX2Loader().setTranscoderPath('/campaign/living/basis/').setWorkerLimit(1).detectSupport(r),
      );
  return (loaded[key] ??= loader.loadAsync('/campaign/living/' + key + '.glb').catch((error) => {
    delete loaded[key];
    throw error;
  }));
}
function place(model, group, scale, dark = false) {
  const body = clone(model.scene),
    root = new T.Group();
  group.add(root);
  root.add(body);
  root.scale.setScalar(scale);
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.userData.sharedAnimal = true;
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = true;
    if (dark) {
      o.userData.dark = true;
      o.material = o.material.clone();
      o.material.color.setRGB(0.065, 0.071, 0.09);
      o.material.fog = false;
    }
  });
  const mixer = new T.AnimationMixer(body),
    actions = {};
  for (const c of model.animations) actions[c.name] = mixer.clipAction(c).play().setEffectiveWeight(0);
  return {
    root,
    pose(...tracks) {
      for (let a of Object.values(actions)) a.setEffectiveWeight(0);
      for (const [name, t, w] of tracks) {
        const a = actions[name];
        a.time = ((t % a.getClip().duration) + a.getClip().duration) % a.getClip().duration;
        a.setEffectiveWeight(w);
      }
      mixer.update(0);
    },
  };
}
export async function birds(k, group, m, r) {
  const pos = v();
  function distance(obj, x, z) {
    if (!obj?.visible) return Infinity;
    obj.getWorldPosition(pos);
    return Math.hypot(pos.x - x, pos.z - z);
  }
  if (k === 'cart' || k === 'snowHare') {
    const snow = k === 'snowHare',
      sx = snow ? -0.87 : -30.68,
      sz = snow ? -4.48 : 9.68;
    const model = await animal('mountain-hare', r),
      { root, pose } = place(model, group, snow ? 0.84 : 0.545);
    const alarm = approach(snow ? 1.47 : 0.84);
    return (t, u, scene, take) => {
      // No travellers in the dawn cut. The low pass of a raven flushes the hare.
      const source = snow ? scene.getObjectByName('Wolf Road raven') : take?.approaching;
      const dt = alarm(t, distance(source, sx, sz));
      const hop = Math.max(dt - 0.14, 0),
        phase = hop / 0.385,
        blend = ss(dt, 0.03, 0.207);
      const q = phase % 1 > 0.49 && phase % 1 < 0.8 ? Math.round(phase * 16) / 16 : phase;
      pose(['idle', 0.44 + Math.min(t, 1.15), 1 - blend], ['hop', (q * 8) / 15, blend]);
      const stride = (phase - 0.035 * sin(phase * PI * 2)) * (snow ? 0.78 : 0.507);
      const x = sx - (snow ? 0.92 : 0.68) * stride,
        z = sz + (snow ? 0.392 : 0.74) * stride;
      root.position.set(x, (snow ? 0 : m.hm.h(x, z)) + 0.003 + 0.028 * Math.max(0, sin(PI * 2 * phase)), z);
      root.rotation.y = 1.29 - 0.09 * ss(t, 0.47, 1) - (snow ? 2.38 : 2.02) * ss(dt, 0, 0.3);
      root.rotation.x = -0.05 * ss(t, 0.54, 0.92) * (1 - blend);
    };
  }
  const model = await animal('crow-local', r);
  if (k === 'shelter') {
    // Stay in the lee of the wall, away from the children's path.
    const birds = [
      [-1.93, 0, 0.57, 0.99],
      [-1.55, 0, 0.88, -0.91],
    ].map(([x, y, z, yaw], i) => {
      const bird = place(model, group, 0.94 - 0.13 * i);
      bird.root.position.set(x, y, z);
      return { ...bird, yaw };
    });
    return (t, u, scene, take) =>
      birds.forEach(({ root, pose, yaw }, i) => {
        const actors = Object.values(take?.ensemble?.cast ?? {});
        const near = Math.min(...actors.map((o) => distance(o, root.position.x, root.position.z)));
        const watch = 1 - ss(near, 1.2, 2.4);
        const feed = i === 0 ? 0 : (1 - watch) * (0.46 + 0.45 * cos(2 * t));
        pose(['idle', t * 0.63 + i * 0.4, 1 - feed], ['peck', t * 0.82, feed]);
        root.rotation.y = yaw + 0.14 * sin(2 * t + i) + watch * 0.36;
      });
  }
  if (['bridge', 'woodland', 'winter'].includes(k)) {
    const winter = k === 'winter',
      mill = k === 'bridge';
    const sc = winter ? 1.12 : mill ? 0.72 : 0.61;
    const points = winter
      ? [
          [1.25, -4.38],
          [1.62, -4.94],
        ]
      : mill
        ? [
            [-24.62, 15.35],
            [-24.9, 14.77],
          ]
        : [
            [-36.94, 22.23],
            [-36.57, 22.56],
          ];
    const flock = points.map(([x, z], i) => {
      const bird = place(model, group, sc * (1 - i * 0.08));
      if (winter && !i) bird.root.name = 'Wolf Road raven';
      return { ...bird, x, z, y: winter ? 0 : mill ? 2.37 : m.hm.h(x, z), alarm: approach(mill ? 1.26 : 1.56) };
    });
    return (t, u, scene, take) =>
      flock.forEach(({ root, pose, x, y, z, alarm }, i) => {
        const dt = winter ? t - 1.47 - i * 0.32 : alarm(t, distance(take?.approaching, x, z));
        const f = Math.max(0, dt - 0.08),
          w = ss(dt, 0, 0.19),
          speed = (winter ? 3.15 : 1.94) + i * 0.27;
        const run = (speed * f * f) / (0.31 + f),
          dir = winter ? -1 : mill ? -0.72 : -0.18;
        const dz = winter ? 0.17 : mill ? (i ? -0.7 : 0.7) : 0.82;
        pose([i ? 'idle' : 'peck', t * 0.82 + i * 0.51, 1 - w], ['fly', f * 1.16 + i * 0.18, w]);
        root.position.set(
          x + dir * run,
          y + 0.004 + sc * (0.35 * (1 - Math.exp(-4 * f)) + 1.32 * f + 0.38 * f * f + 0.036 * w * sin(16.8 * f)),
          z + dz * run,
        );
        root.rotation.set(-0.18 * w, Math.atan2(dir, dz) + 0.43 * (1 - w) * sin(1.8 * t + i), -0.18 * w * dir, 'YXZ');
        root.visible = f < 3.8;
      });
  }
  if (k === 'stair' || k === 'toll') {
    const snowy = k === 'stair',
      sc = snowy ? 1 : 0.57;
    const list = (
      snowy
        ? [
            [-3.37, 3.165, -2.532, -1.12, 1.54],
            [-1.66, 3.108, -2.585, 1.1, 1.76],
          ]
        : [
            [-0.806, 5.6865, 18.01, -1.09, 1.92],
            [-0.335, 5.6865, 18.026, 1.27, 2.13],
            [0.372, 5.6865, 18.01, -1.27, 2.19],
            [0.765, 5.6865, 18.02, 1.39, 2.34],
          ]
    ).map(([x, y, z, yaw, start], i) => ({
      ...place(model, group, sc * (0.98 + 0.042 * sin(14 * i))),
      x,
      y,
      z,
      yaw,
      start,
    }));
    let perched = false;
    return (t, u, scene) => {
      if (snowy && !perched) {
        scene.updateMatrixWorld(true);
        const land = [];
        scene.traverse((o) => {
          if (o.userData.model === 'beam' && o.parent === scene) land.push(o);
        });
        for (const b of list) {
          const hits = new T.Raycaster(v(b.x, 3.62, b.z), v(0, -1, 0)).intersectObjects(land, false);
          if (hits.length) b.y = hits[0].point.y - 0.001;
        }
        perched = true;
      }
      list.forEach(({ root, pose, x, y, z, yaw, start }, j) => {
        const dt = t - start,
          f = Math.max(dt, 0),
          sg = Math.sign(yaw),
          w = ss(dt, -0.015, 0.111);
        const v = 1.22 + 0.13 * j,
          lift = 1 - Math.exp(-f * 2.4);
        pose([j % 2 ? 'idle' : 'peck', t * 0.92 + j * 0.53, 1 - w], ['fly', f * v + 0.055 * j, w]);
        const run = (0.69 * f + (1.73 * f * f) / (0.715 + f)) * (snowy ? 1.68 : 1);
        root.position.set(
          x + sg * run * (1 - 0.24 * lift),
          y +
            sc *
              (0.29 * lift +
                0.94 * f +
                0.28 * f * f +
                0.034 * w * sin(f * v * 14.49) -
                0.016 * sin(PI * ss(dt, -0.12, 0))),
          z + run * (0.65 + 0.14 * j),
        );
        root.rotation.set(-0.12 * w, yaw + (0.68 * sg - yaw) * lift, -0.15 * sg * lift, 'YXZ');
        root.visible = f < 1.48;
      });
    };
  }
  const shadow = k === 'shade',
    list = Array.from({ length: shadow ? 10 : 23 }, (_, i) => {
      const obj = place(model, group, (shadow ? 1.49 : i % 5 === 2 ? 0.96 : 1.18) * (1 + 0.11 * sin(i * 32)), true);
      return { ...obj, i };
    });
  return (t, u, scene) => {
    for (const { root, pose, i } of list) {
      const a = i * 4.28,
        b = i * 2.4;
      if (shadow) {
        const f = t - 0.38 - i * 0.261;
        const z = -3.13 + 1.31 * sin(a) - 0.45 * f;
        root.position.set(-2.16 + 4.27 * f, 4.69 + 0.42 * sin(b), z);
        root.rotation.y = 1.75;
        root.visible = f > -1.18 && f < 1.35;
      } else {
        const d = 5.45 + 1.7 * cos(a) + i * 0.365;
        const f = t - 1.03 - i * 0.177;
        root.position.set(
          -1.12 + 4.22 * f + sin(b) * 1.68,
          5.61 + 0.164 * i + sin(a) * 1.03 + 0.55 * f + 0.22 * sin(3 * f + i),
          -d - 2.37 * f,
        );
        root.visible = f > -4.5 && f < 6;
        root.rotation.set(-0.08, 2.09 + 0.12 * sin(f + i), -0.14 * sin(3 * f + i), 'YXZ');
      }
      if (!root.visible) continue;
      const clock = t * (1.1 + 0.084 * sin(a)) + i * 0.113;
      pose(['fly', clock - 0.063 * sin(6 * clock), 1]);
    }
  };
}

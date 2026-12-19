// Scene-only fittings. Templates stay with the map. New geometry belongs to one set.
import * as T from 'three';
import { volumeMaterial } from './blaze.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { sample } from './wind.js';

const { PI, sin, cos } = Math;

// The downloaded props have different authoring units. Keep their quantization
// transforms intact, and put the origin at the middle of the supporting surface.
export function fitting(parent, source, x, y, z, width, height, depth, yaw = 0) {
  if (!source) return null;
  const root = new T.Group();
  const object = source.userData.prop === 'bellows' ? clone(source) : source.clone();
  object.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(object, true);
  const size = bounds.getSize(new T.Vector3());
  if (Math.min(size.x, size.y, size.z) <= 0) return null;
  const centre = bounds.getCenter(new T.Vector3());
  object.position.sub(new T.Vector3(centre.x, bounds.min.y, centre.z));
  root.name = source.userData.prop ?? source.name;
  root.add(object);
  root.scale.set(width / size.x, height / size.y, depth / size.z);
  root.position.set(x, y, z);
  root.rotation.y = yaw;
  parent.add(root);
  return root;
}

// Shallow paired waves and stippling on the founder's mould. Keep the crown
// quieter than the handled rim. Use the same seed after a replay or a seek.
function mould(own) {
  const width = 768,
    height = 256,
    data = new Uint8Array(width * height);
  let seed = 7719;
  for (let j = 0; j < height; j++) {
    const h = (j / height) * 0.538;
    const belt = h > 0.393 && h < 0.439;
    for (let i = 0; i < width; i++) {
      const a = (i / width) * PI * 2;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grit = (seed / 4294967296 - 0.5) * (h > 0.46 ? 17 : 53);
      const line = Math.abs(Math.abs(h - 0.416) - 0.017 * Math.abs(sin(13 * a)));
      const relief = belt && line < 0.0036 ? 83 : 0;
      data[j * width + i] = Math.round(108 + grit + relief + 5 * sin(j * 2.18) + 9 * sin(3.7 * i + sin(j * 0.11) * 4));
    }
  }
  const tex = own(new T.DataTexture(data, width, height, T.RedFormat));
  tex.wrapS = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// A small cast bell with a split from the strike lip up to the waist.
// The broken edges follow the mouldings. The lining is visible inside the split.
export function practiceBell(own) {
  const body = new T.Group();
  body.name = 'Cracked practice bell';
  const bronze = own(
    new T.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: mould(own),
      bumpScale: 0.0017,
      roughness: 0.62,
      metalness: 0.29,
      side: T.DoubleSide,
    }),
  );
  const brass = own(new T.MeshStandardMaterial({ color: 0x987347, metalness: 0.36, roughness: 0.55 }));
  const recess = own(new T.MeshStandardMaterial({ color: 0x221814, roughness: 0.94, side: T.DoubleSide }));
  const profile = [
    [0, 0.339],
    [0.014, 0.342],
    [0.025, 0.341],
    [0.03, 0.328],
    [0.036, 0.328],
    [0.04, 0.334],
    [0.048, 0.333],
    [0.056, 0.316],
    [0.075, 0.299],
    [0.085, 0.293],
    [0.089, 0.297],
    [0.097, 0.294],
    [0.101, 0.284],
    [0.122, 0.273],
    [0.152, 0.263],
    [0.169, 0.26],
    [0.183, 0.252],
    [0.207, 0.247],
    [0.239, 0.238],
    [0.25, 0.237],
    [0.269, 0.233],
    [0.295, 0.229],
    [0.326, 0.225],
    [0.357, 0.222],
    [0.372, 0.222],
    [0.376, 0.228],
    [0.384, 0.228],
    [0.39, 0.222],
    [0.399, 0.22],
    [0.433, 0.214],
    [0.44, 0.221],
    [0.449, 0.22],
    [0.455, 0.211],
    [0.47, 0.207],
    [0.482, 0.2],
    [0.5, 0.175],
    [0.517, 0.133],
    [0.523, 0.104],
    [0.527, 0.095],
    [0.536, 0.095],
    [0.538, 0.001],
  ];
  const steps = 144,
    points = [],
    colors = [],
    uv = [],
    indices = [];
  const patina = new T.Color(0x4e7966);
  profile.forEach(([h, r], row) => {
    const fracture = -0.22 + 0.23 * h + 0.043 * sin(h * 92) + 0.011 * sin(h * 329);
    const gap = 0.039 * (1 - T.MathUtils.smoothstep(h, 0.01, 0.36));
    for (let i = 0; i <= steps; i++) {
      const a = fracture + gap + ((2 * PI - 2 * gap) * i) / steps;
      const relief = h > 0.398 && h < 0.44 ? 0.0015 * (1 + sin(a * 26)) : 0;
      uv.push(a / (2 * PI), h / 0.538);
      const radius = r + relief;
      points.push(radius * sin(a), h, radius * cos(a));
      const worn = h < 0.03 || (h > 0.039 && h < 0.05) || (h > 0.375 && h < 0.388) || (h >= 0.44 && h < 0.45);
      const c = new T.Color(worn ? 0xc49a62 : 0x936b47);
      const stain = sin(a * 13 + h * 19) + 0.73 * cos(a * 29 - h * 35) + 0.28 * sin(57 * a + h * 126);
      c.lerp(patina, T.MathUtils.smoothstep(stain, 0.29, 2) * 0.64).multiplyScalar(
        0.94 + 0.08 * sin(37 * a + 7 * h + sin(h * 157 + 11 * a) * 3) + 0.11 * cos(h * 219 + sin(a * 53)),
      );
      colors.push(c.r, c.g, c.b);
      const k = row * (steps + 1) + i;
      if (row && i) indices.push(k - steps - 2, k - steps - 1, k, k - steps - 2, k, k - 1);
    }
  });
  const geometry = own(new T.BufferGeometry());
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const shell = new T.Mesh(geometry, bronze);
  const inner = own(
    new T.LatheGeometry(
      profile.map(([h, r]) => new T.Vector2(Math.max(0.001, r - 0.007), h)),
      96,
    ),
  );
  body.add(shell, new T.Mesh(inner, recess));
  const handle = own(new T.TorusGeometry(0.058, 0.016, 10, 36));
  for (const angle of [0, PI / 2]) {
    const loop = new T.Mesh(handle, brass);
    loop.position.y = 0.558;
    loop.rotation.y = angle;
    body.add(loop);
  }
  body.traverse((n) => {
    if (n.isMesh) n.castShadow = n.receiveShadow = true;
  });
  return body;
}

// The light and its fallback are immediately available, even when the film
// atlas arrives late or WebP decoding fails. All motion uses the scene clock.
export function hearth(scene, assets, own, update, x, y, z, low, scale = 1) {
  const lamp = new T.PointLight(0xff9231, 5.5, 5);
  lamp.position.set(x, y + 0.17 * scale, z);
  const ember = new T.Mesh(own(new T.SphereGeometry(1, 9, 7)), own(new T.MeshBasicMaterial({ color: 0xffad42 })));
  ember.scale.set(0.057, 0.083, 0.057).multiplyScalar(scale);
  ember.position.set(x, y + 0.042 * scale, z);
  scene.add(lamp, ember);
  const phase = 3 * x + 2 * z;
  const wind = { value: 0 },
    time = { value: 0 },
    layers = [];
  function add(sheet, flame) {
    const uniforms = {
      sheet: { value: sheet },
      a: { value: 0 },
      b: { value: 0 },
      blend: { value: 0 },
      wind,
      time,
      phase: { value: phase },
      rise: { value: 0 },
    };
    const sprite = new T.Mesh(own(new T.PlaneGeometry(1, 1, 4, 6)), own(volumeMaterial(uniforms, flame, true)));
    sprite.name = flame ? 'Torch fire' : 'Torch smoke';
    sprite.position.set(x, y + scale * (flame ? 0.137 : 0.38), z);
    sprite.scale.set(flame ? 0.34 : 0.71, flame ? 0.43 : 0.72, 1).multiplyScalar(scale);
    sprite.renderOrder = flame ? 12 : 15;
    scene.add(sprite);
    layers.push({ sprite, flame, uniforms });
  }
  update.push((t) => {
    time.value = t;
    wind.value = sample(x, t);
    lamp.intensity = 5.5 * scale + 0.23 * sin(t * 4.2 + phase) + 0.12 * sin(t * 8.6 + x);
    if (!layers.length && assets?.fire) add(assets.fire, true);
    if (layers.length === 1 && !low && assets?.smoke) add(assets.smoke, false);
    ember.scale.y = scale * (layers.length ? 0.034 : 0.091 + 0.019 * sin(9 * t + phase));
    for (const { sprite, flame, uniforms } of layers) {
      const frame = T.MathUtils.euclideanModulo(t * (flame ? 24 : 10) + phase * 15, 88);
      uniforms.a.value = 8 + frame;
      uniforms.b.value = Math.max(0, frame - 80);
      uniforms.blend.value = T.MathUtils.smoothstep(frame, 80, 88);
      if (!flame) sprite.position.x = x + wind.value * 0.062;
    }
  });
}

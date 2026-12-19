import * as T from 'three';
import { finishes, handle, lip, regalia, wineRadius } from './regalia.js';

const { smoothstep, lerp } = T.MathUtils;

// A small reflection of the windows and the pools of candlelight. Restrict
// this to polished tableware so it doesn't change the cast's lighting.
function reflection() {
  const w = 256,
    h = 128,
    rgb = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const angle = (x / w) * Math.PI * 2;
      const window = Math.abs(Math.cos(angle)) < 0.38 && x % 8 > 1 && y > 58 && y < 103 && y % 12 > 0;
      const flame = Math.pow(Math.max(0, Math.sin(angle * 9)), 10) * Math.exp(-(((y - 65) / 15) ** 2));
      const warm = 0.3 + Math.exp(-(((y - 40) / 19) ** 2));
      rgb.set(
        window ? [152, 191, 244, 255] : [58 * warm + 163 * flame, 30 * warm + 95 * flame, 18 * warm + 33 * flame, 255],
        (y * w + x) * 4,
      );
    }
  }
  const env = new T.DataTexture(rgb, w, h);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  return env;
}

// Wind fine scratches around the turned pieces. Fade them towards the
// middle of the bowl where the raised cells shelter the metal from wear.
function turning() {
  const w = 256,
    bytes = new Uint8Array(w * w * 4);
  for (let i = 0; i < w * w; i++) {
    const u = i % w,
      v = Math.floor(i / w);
    const brush = 0.5 + 0.5 * Math.sin(v * 9.7 + 1.2 * Math.sin((u * Math.PI) / 32));
    const hammer = Math.sin(u * 0.59 + Math.sin(v * 0.94)) * Math.sin(v * 0.45 + Math.cos(u * 0.38));
    const shade = 224 + 14 * hammer + 12 * brush;
    const grain = 225 + brush * 26 - 0.18 * Math.max(0, 96 - Math.abs(v - 128));
    bytes.set([shade, grain, shade, 255], i * 4);
  }
  const texture = new T.DataTexture(bytes, w, w);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const rest = new T.Vector3(0.367, 0, -0.3);

// Keep all poses a function of shot time. A paused seek, reduced-motion
// still and the second pour must all put the lip and the hand in sync.
export function posePitcher(jug, grip, tip, seconds) {
  const draw = smoothstep(seconds, 2.53, 3.26);
  const tilt = smoothstep(seconds, 0, 0.58) * (1 - smoothstep(seconds, 2.03, 2.75));
  jug.rotation.set(0, 0.28, lerp(1.19 + 0.5 * tilt, 0, draw), 'YXZ');
  jug.rotateY(-0.21 * (1 - draw));
  tip.set(-0.47 + 0.7 * draw, 0.414 + 0.15 * Math.sin(draw * Math.PI) + 0.055 * draw, -0.294);
  jug.position.copy(lip).applyQuaternion(jug.quaternion).negate().add(tip);
  // Land clear of the raised hem before the fingers let go.
  jug.position.lerp(rest, smoothstep(seconds, 3.08, 3.37));
  tip.copy(lip).applyQuaternion(jug.quaternion).add(jug.position);
  grip.copy(handle).applyQuaternion(jug.quaternion).add(jug.position);
}

// A tapered, slightly curving strand. It grows downwards at the start and
// detaches from the lip at the end. The cup fills just after first contact.
export function wineStream(node, tip, surface, seconds) {
  const start = smoothstep(seconds, 2.42, 2.57),
    end = smoothstep(seconds, 0.22, 0.39);
  node.visible = end > start;
  if (!node.visible) return;
  const p = node.geometry.attributes.position;
  for (let j = 0; j <= 16; j++) {
    const u = lerp(start, end, j / 16);
    const x = tip.x + 0.02 * u - 0.05 * u * (1 - u),
      y = lerp(tip.y, surface - 0.004, u);
    const r =
      (0.009 - 0.003 * u) * (1 + 0.045 * Math.sin(seconds * 17 - 15 * u)) * Math.min(1, 2 * end, 2 * (1 - start));
    for (let k = 0; k <= 10; k++) {
      const a = (k * Math.PI) / 5;
      p.setXYZ(j * 11 + k, x + r * Math.sin(a), y, tip.z + r * Math.cos(a));
    }
  }
  p.needsUpdate = true;
  node.geometry.computeVertexNormals();
}

// Model templates and maps live with the campaign kit. Per-set materials
// own the reflection, so closing a set cannot invalidate a later replay.
function service(source) {
  if (!source) return null;
  const parts = Object.fromEntries(source.children.map((node) => [node.name, node]));
  if (!['cup', 'jug', 'fruit', 'loaf', 'platter', 'knife', 'wax'].every((name) => parts[name])) return null;
  const profile = parts.cup.userData.profile;
  if (
    !Array.isArray(profile) ||
    profile.length !== 61 ||
    !profile.every(
      (pair, i) =>
        Array.isArray(pair) && Math.abs(pair[0] - (159 + i) / 1000) < 0.00001 && pair[1] > 0 && pair[1] < 0.09,
    )
  )
    return null;
  return parts;
}

/** @param {T.Group} [source] */
export function highTable(scene, high, source) {
  const setPieces = service(source);
  const profile = setPieces?.cup.userData.profile;
  const settings = new Map();
  const shapes = regalia(high, { accentsOnly: !!setPieces });
  const env = high ? reflection() : null,
    marks = high ? turning() : null;
  const metals = {};
  for (const [name, [color, roughness, metalness]] of Object.entries(finishes)) {
    const shine = metalness > 0;
    metals[name] = new T.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      side: T.DoubleSide,
      envMap: shine ? env : null,
      envMapIntensity: 0.63,
      map: name === 'bronze' || name === 'crust' ? marks : null,
      roughnessMap: shine ? marks : null,
      bumpMap: name === 'bronze' || name === 'crust' ? marks : null,
      bumpScale: name === 'crust' ? 0.006 : 0.0013,
    });
  }
  // Short-range occlusion from the foot, including the moment the hand
  // sets the object down. A second, wider skirt softens the transition.
  const occlusion = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const values = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
    values.set(
      [255, 255, 255, 255 * (1 - smoothstep(r, 0.29, 0.53)) * 0.53 + 87 * (1 - smoothstep(r, 0.39, 0.96))],
      4 * i,
    );
  }
  const mask = new T.DataTexture(values, 64, 64);
  mask.magFilter = T.LinearFilter;
  mask.needsUpdate = true;
  const contacts = [];
  const feast = new T.Group();
  scene.add(feast);
  function place(name, x, y, z, parent = scene, angle = 0) {
    const group = new T.Group();
    group.name = name;
    group.position.set(x, y, z);
    group.rotation.y = angle;
    if (setPieces?.[name]) {
      const model = setPieces[name].clone();
      model.traverse((part) => {
        if (!part.isMesh) return;
        part.castShadow = part.receiveShadow = true;
        const original = part.material;
        if (!settings.has(original)) {
          const m = original.clone();
          if (m.metalness) {
            m.envMap = env;
            m.envMapIntensity = 0.74;
          }
          settings.set(original, m);
        }
        part.material = settings.get(original);
      });
      group.add(model);
    } else {
      for (const [key, geometry] of Object.entries(shapes[name])) {
        const m = new T.Mesh(geometry, metals[key]);
        m.castShadow = m.receiveShadow = true;
        group.add(m);
      }
    }
    const r = { cup: 0.07, jug: 0.084, platter: 0.154, candle: 0.081, crown: 0.132 }[name];
    if (r) {
      const shade = new T.Mesh(
        occlusion,
        new T.MeshBasicMaterial({
          color: 0x1b0c06,
          map: mask,
          transparent: true,
          depthWrite: false,
        }),
      );
      shade.position.set(x, y + 0.001, z);
      shade.scale.setScalar(r * 2.4);
      parent.add(shade);
      contacts.push({ group, shade, r });
    }
    parent.add(group);
    return group;
  }
  const wine = new T.MeshStandardMaterial({
    color: 0x67081a,
    roughness: 0.17,
    metalness: 0.23,
    envMap: env,
    envMapIntensity: 0.51,
  });
  const liquid = new T.CircleGeometry(1, high ? 56 : 28).rotateX(-Math.PI / 2);
  function cup(x, z) {
    const group = place('cup', x, 0, z);
    const surface = new T.Mesh(liquid, wine);
    surface.position.y = 0.218;
    surface.scale.setScalar(wineRadius(0.218, profile) + 0.0006);
    group.add(surface);
    return { group, surface };
  }
  const goblet = cup(1.525, -0.527),
    kingCup = cup(-0.45, -0.29),
    third = cup(-1.42, -0.35);
  const jug = place('jug', 0, 0, 0);
  const tip = new T.Vector3();
  const stream = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 10, 16, true), wine);
  stream.frustumCulled = false;
  const ripple = new T.Mesh(new T.TorusGeometry(1, 0.045, 5, 36).rotateX(Math.PI / 2), wine);
  ripple.position.set(-0.45, 0, -0.294);
  scene.add(stream, ripple);
  for (const [x, z, dish, a] of [
    [-1.27, 0.23, 'fruit', 0.31],
    [1.31, 0.24, 'fruit', 1.84],
    [0.61, 0.47, 'loaf', -0.26],
    [-0.65, 0.49, 'loaf', 0.34],
  ]) {
    place('platter', x, 0, z, feast);
    place(dish, x, setPieces ? 0.0035 : 0.011, z, feast, a);
    place('knife', x + (setPieces ? 0.262 : 0.28), 0, z - 0.01, feast, 0.04 + x * 0.06);
  }
  place('crown', -0.04, 0.009, 0.074, feast, -0.16);
  return {
    candle(x, z, h) {
      place('candle', x, 0, z);
      if (!setPieces) return false;
      const taper = place('wax', x, 0.098, z, scene, 37 * x);
      taper.scale.y = (h - 0.098) / 0.93;
      return true;
    },
    stage(cue, seconds, grip, hand) {
      set(cue, seconds, grip, hand);
      for (const { group, shade, r } of contacts) {
        const h = Math.max(0, group.position.y - shade.position.y);
        shade.visible = group.visible && h < 0.22;
        if (shade.visible) {
          shade.position.x = group.position.x;
          shade.position.z = group.position.z;
          shade.scale.setScalar(r * 2.4 + h);
          shade.material.opacity = 1 - smoothstep(h, 0, 0.22);
        }
      }
    },
    dispose() {
      for (const parts of Object.values(shapes)) for (const g of Object.values(parts)) g.dispose();
      for (const m of Object.values(metals)) m.dispose();
      for (const m of settings.values()) m.dispose();
      for (const { shade } of contacts) shade.material.dispose();
      mask.dispose();
      occlusion.dispose();
      liquid.dispose();
      stream.geometry.dispose();
      ripple.geometry.dispose();
      wine.dispose();
      env?.dispose();
      marks?.dispose();
    },
  };
  function set(cue, seconds, grip, hand) {
    const throne = cue.shot === 'throne',
      family = cue.shot === 'feast' || cue.shot === 'brothers';
    const pouring = cue.id === '1b2-0' || cue.id === '3e2-2';
    third.group.visible = feast.visible = family;
    goblet.group.visible = family || throne;
    goblet.group.position.y =
      cue.id === '1b1-0' ? 0.17 : cue.id === '1b1-1' ? 0.17 * (1 - smoothstep(seconds, 0.12, 0.82)) : 0;
    grip.copy(goblet.group.position);
    grip.x += 0.008;
    grip.y += 0.076;
    grip.z += 0.016;
    kingCup.group.visible = family || cue.shot === 'wine' || throne;
    const level = pouring ? lerp(0.159, 0.218, smoothstep(seconds, 0.38, 2.57)) : 0.218;
    kingCup.surface.position.y = level;
    kingCup.surface.scale.setScalar(wineRadius(level, profile) + 0.0006);
    jug.visible = family || cue.shot === 'wine' || throne;
    if (!pouring) {
      if (family) {
        jug.rotation.set(0, -0.58, 0);
        jug.position.set(0.72, 0, -0.065);
      } else {
        jug.rotation.set(0, 0.28, 0);
        jug.position.copy(rest);
      }
      stream.visible = ripple.visible = false;
      return;
    }
    posePitcher(jug, hand, tip, seconds);
    wineStream(stream, tip, level, seconds);
    const cycle = ((seconds - 0.38) * 3) % 1;
    ripple.visible = seconds > 0.38 && seconds < 2.69;
    ripple.position.y = level + 0.0004;
    ripple.scale.set(0.009 + cycle * 0.027, 0.029 * (1 - cycle), 0.009 + cycle * 0.027);
  }
}

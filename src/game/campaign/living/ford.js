import * as T from 'three';
import { info } from './insects.js';
const { min, max, sin, cos, PI, pow } = Math,
  ss = T.MathUtils.smoothstep,
  V = (...xyz) => new T.Vector3(...xyz);
function seed(n) {
  return () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
}
function bugLights() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of [
    [0, 1],
    [0.068, 1],
    [0.113, 0.6],
    [0.175, 0.159],
    [0.3, 0.064],
    [0.59, 0.014],
    [1, 0],
  ])
    g.addColorStop(t, 'rgba(255,255,255,' + a + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
export async function dusk(group) {
  const paths = await info('firefliesPaths'),
    rnd = seed(6183),
    map = bugLights();
  const bugs = Array.from({ length: 52 }, (_, j) => {
    const material = new T.SpriteMaterial({
      map,
      color: 0xffed61,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    material.color.setRGB(3.49 + rnd(), 2.42 + rnd(), 0.18 + rnd() * 0.28);
    const o = new T.Sprite(material);
    group.add(o);
    const idx = j,
      a = rnd() * PI * 2,
      w = 0.076 + rnd() * 0.075,
      rate = 1.55 + rnd() * 1.62;
    const base = V(-37.64 + rnd() * 0.37, 0.33 + rnd() * 0.11, -2.91 - rnd() * 0.43);
    if (j % 5 === 0) base.z -= 1.13;
    const off = j % 19;
    return (t) => {
      const [name, x, y, z] = paths[(Math.floor(t * 23) + off) % paths.length][idx];
      const light = pow(0.5 + 0.5 * cos(a + rate * t + 0.18 * sin(t * 5 + a)), 3.85);
      o.position.copy(base).add(V(x * 1.64, y * 1.15, z * 0.97));
      o.position.y += 0.061 * sin(0.79 * t + a);
      o.scale.setScalar(w * (0.67 + 0.51 * light));
      material.opacity = 0.035 + 0.92 * light;
    };
  });
  return (t) => bugs.forEach((f) => f(t));
}
function trout(group) {
  const geom = new T.BufferGeometry(),
    p = [],
    colors = [],
    faces = [],
    rings = 96,
    n = 38,
    rnd = seed(151);
  const skin = new T.Color(),
    white = new T.Color('#ded5a9'),
    green = new T.Color('#445339'),
    gold = new T.Color('#b39858');
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j <= n; j++) {
      const t = i / rings,
        a = (2 * PI * j) / n,
        dim = pow(sin(t * PI), 0.65) * (0.54 + 0.77 * t) * (1 - 0.36 * ss(t, 0.8, 1));
      p.push((t - 0.5) * 0.379, 0.054 * dim * cos(a), 0.0365 * dim * sin(a));
      skin
        .copy(green)
        .lerp(gold, ss(-cos(a), -0.89, 0.14))
        .lerp(white, ss(-cos(a), 0.21, 0.98))
        .multiplyScalar(0.75 + 0.35 * rnd());
      if (rnd() < 0.076 && cos(a) > -0.26) skin.multiplyScalar(0.55);
      colors.push(skin.r, skin.g, skin.b);
      if (j < n && i < rings) {
        let k = i * (n + 1) + j;
        faces.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
      }
    }
  geom.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geom.setIndex(faces);
  geom.computeVertexNormals();
  const root = new T.Group(),
    body = new T.Mesh(
      geom,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.29, metalness: 0.23 }),
    );
  root.add(body);
  group.add(root);
  const details = [];
  function detail(o, x, y, z) {
    root.add(o);
    o.position.set(x, y, z);
    details.push([o, x, y, z]);
  }
  function fin(pts, x, y, z, s = 0) {
    const shape = new T.Shape();
    pts.forEach(([a, b], i) => (i ? shape.lineTo(a, b) : shape.moveTo(a, b)));
    shape.closePath();
    const fin = new T.Mesh(
      new T.ShapeGeometry(shape),
      new T.MeshStandardMaterial({
        color: 0x805831,
        transparent: true,
        opacity: 0.86,
        side: T.DoubleSide,
        roughness: 0.42,
      }),
    );
    fin.rotation.x = s;
    detail(fin, x, y, z);
  }
  fin(
    [
      [0.042, 0.009],
      [0.014, 0.015],
      [-0.051, 0.043],
      [-0.047, 0.029],
      [-0.036, 0],
      [-0.049, -0.033],
      [-0.05, -0.045],
      [0.011, -0.013],
      [0.042, -0.009],
    ],
    -0.178,
    0,
    0,
  );
  fin(
    [
      [0.035, -0.023],
      [0.006, 0.009],
      [-0.027, 0.018],
      [-0.037, 0.012],
      [-0.043, -0.024],
    ],
    -0.032,
    0.04,
    0,
  );
  for (const sign of [-1, 1]) {
    fin(
      [
        [0.011, 0.013],
        [-0.05, -0.012],
        [-0.031, 0.013],
        [0, 0.019],
      ],
      0.043,
      -0.032,
      0.024 * sign,
      -0.98 * sign,
    );
    for (const [radius, color, z] of [
      [0.008, 0xe6c24b, 0.022],
      [0.0055, 0x140e08, 0.026],
    ])
      detail(
        new T.Mesh(new T.SphereGeometry(radius, 9, 7), new T.MeshStandardMaterial({ color, roughness: 0.27 })),
        0.132,
        0.011,
        sign * z,
      );
  }
  return (t) => {
    const u = t - 1.86,
      phase = u / 0.55;
    root.visible = u > -0.11 && u < 0.69;
    if (!root.visible) return;
    root.position.set(-38.291 + u * 1.52, 2.02 * u - 3.78 * u * u, -5.23 - 0.13 * u);
    root.rotation.set(0.18 * sin(12 * u), 0.085, Math.atan2(2.02 - 7.56 * u, 1.52), 'YZX');
    const bend = (x) => 0.048 * max(0, (0.048 - x) / 0.24) ** 2 * sin(u * 31 + x * 9);
    for (let j = 0; j < p.length; j += 3) {
      geom.attributes.position.setZ(j / 3, p[j + 2] + bend(p[j]));
      geom.attributes.position.setY(j / 3, p[j + 1] - 0.024 * Math.pow(p[j] / 0.19, 2) * sin(phase * PI));
    }
    geom.attributes.position.needsUpdate = true;
    geom.computeVertexNormals();
    for (const [o, x, y, z] of details)
      o.position.set(x, y - 0.024 * Math.pow(x / 0.19, 2) * sin(phase * PI), z + bend(x));
  };
}
export function fish(group, m) {
  const rnd = seed(777),
    tick = trout(group);
  const dots = new T.SphereGeometry(1, 7, 5),
    water = new T.MeshStandardMaterial({ color: 0xb9d9db, roughness: 0.16, transparent: true, opacity: 0.78 });
  const spray = Array.from({ length: 92 }, (_, i) => {
    const o = new T.Mesh(dots, water);
    group.add(o);
    const a = rnd() * 2 * PI,
      speed = 0.25 + rnd() * 1.16,
      high = 0.41 + rnd() * 1.42,
      s = 0.002 + rnd() * 0.006,
      big = i > 35;
    o.scale.set(s, s * 2.12, s);
    const when = (big ? 2.33 : 1.81) + 0.14 * rnd();
    return (t) => {
      const h = t - when,
        dy = high * h - 4.91 * h * h;
      o.visible = h > 0 && dy > 0;
      if (!o.visible) return;
      o.position.set(
        (big ? -37.5 : -38.29) + h * (speed * cos(a) + 0.28),
        dy,
        (big ? -5.3 : -5.23) + h * speed * sin(a),
      );
      o.quaternion.setFromUnitVectors(V(0, 1, 0), V(speed * cos(a), high - 9.81 * h, speed * sin(a)).normalize());
    };
  });
  const motes = Array.from({ length: 43 }, (_, i) => {
    const o = new T.Mesh(
      dots,
      new T.MeshBasicMaterial({ color: i % 3 ? 0xffe6ab : 0x342a18, transparent: true, depthWrite: false }),
    );
    const a = rnd() * PI * 2,
      x = -38.29 + 0.92 * rnd(),
      y = 0.102 + 0.197 * rnd(),
      z = -5.03 - 0.61 * rnd(),
      w = rnd() * 0.0028 + 0.002;
    o.scale.set(w, w * 0.64, w);
    group.add(o);
    return (t) => {
      const f = ss(t, 1.79, 2.13) * (1 - ss(t, 2.69, 4.66));
      o.position.set(
        x + 0.06 * cos(a + 3.1 * t) + f * 0.31 * sin(a),
        y + 0.042 * sin(4 * t + a) + 0.021 * sin(a * 8 + 10 * t) + f * (0.099 + 0.073 * sin(a)),
        z + 0.12 * sin(2.46 * t + a) + f * 0.15 * cos(a),
      );
      o.material.opacity = 0.44 + 0.27 * sin(a + 6 * t);
    };
  });
  return (t) => {
    tick(t);
    for (const f of [...spray, ...motes]) f(t);
  };
}

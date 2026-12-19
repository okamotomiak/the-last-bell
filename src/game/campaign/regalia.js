// Kingsbell's high table. The game and the Blender exporter use these same
// profiles in metres. Y is up, the feet sit at zero, and +Z faces the camera.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = 2 * Math.PI;
const { sin, cos } = Math;
const V = T.Vector3;
const radial = (a, r, y) => new V(sin(a) * r, y, cos(a) * r);
const polar = (a, r, y, x = 0) => radial(a, r, y).add(new V(cos(a) * x, 0, -sin(a) * x));
const side = Math.PI / 2 + 0.4;

// [colour, roughness, metalness]. Recesses are dark blue vitreous enamel.
export const finishes = {
  gilt: [0xf4bd64, 0.26, 0.68],
  bronze: [0xbe793c, 0.37, 0.67],
  chased: [0x774425, 0.47, 0.54],
  enamel: [0x144751, 0.24, 0.38],
  garnet: [0xa11e36, 0.18, 0.25],
  ivory: [0xffe3a3, 0.3, 0.18],
  pewter: [0x9c9281, 0.36, 0.65],
  walnut: [0x5e2a16, 0.54, 0],
  crust: [0xbb6025, 0.89, 0],
  crumb: [0xf0ae56, 0.9, 0],
  leaf: [0x52642d, 0.73, 0],
  fruit: [0xa32b18, 0.45, 0],
  berry: [0x482039, 0.44, 0],
};

export const lip = radial(side + Math.PI, 0.113, 0.416);
export const handle = radial(side, 0.202, 0.175);
export const cupInside = [
  [0.144, 0],
  [0.158, 0.039],
  [0.18, 0.059],
  [0.202, 0.068],
  [0.234, 0.074],
  [0.248, 0.081],
];
export function wineRadius(y, profile = cupInside) {
  for (let k = 1; k < profile.length; k++) {
    const [lo, a] = profile[k - 1],
      [hi, b] = profile[k];
    if (y <= hi) return T.MathUtils.lerp(a, b, T.MathUtils.clamp((y - lo) / (hi - lo), 0, 1));
  }
  return profile.at(-1)[1];
}

/** @returns {Record<string, Record<string, T.BufferGeometry>>} */
export function regalia(high = true, { fitChalice = false, accentsOnly = false } = {}) {
  const parts = new Map();
  const n = high ? 64 : 32;
  function add(key, g) {
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(g);
    return g;
  }
  // Batch the relief and jewels by finish instead of drawing each bead.
  function finish() {
    /** @type {Record<string, T.BufferGeometry>} */
    const out = {};
    for (const [name, items] of parts) {
      out[name] = items.length === 1 ? items[0] : mergeGeometries(items);
    }
    parts.clear();
    return out;
  }
  function turned(key, rows, count = n) {
    return add(
      key,
      new T.LatheGeometry(
        rows.map(([y, r]) => new T.Vector2(r, y)),
        count,
      ),
    );
  }
  function bead(key, p, x, y = x, z = x, a = 0, detail = high ? 8 : 6) {
    return add(key, new T.SphereGeometry(1, detail, Math.max(4, detail / 2)).scale(x, y, z).rotateY(a).translate(p.x, p.y, p.z));
  }
  function ring(key, y, r, wire, count = n) {
    return add(key, new T.TorusGeometry(r, wire, high ? 7 : 5, count).rotateX(Math.PI / 2).translate(0, y, 0));
  }
  function wire(key, points, width, steps, closed = false, sides = 5) {
    const path = new T.CatmullRomCurve3(points, closed);
    return add(key, new T.TubeGeometry(path, steps, width, sides, closed));
  }
  // Teardrops of garnet in scalloped gold cells, framed by a pair of
  // interlaced wires. Each cell sits tangent to a slightly different radius.
  function arcade(y, radius, h, count, slope = 0) {
    turned('enamel', [
      [y - h, radius - slope * h],
      [y + h, radius + slope * h],
    ]);
    for (const k of [-1, 1]) ring('gilt', y + k * h, radius + k * slope * h, 0.0021);
    for (let i = 0; i < count; i++) {
      const a = (i * tau) / count;
      const at = (x, v) => radial(a + (x * Math.PI) / count, radius + v * slope * h + 0.001, y + h * v);
      wire(
        'gilt',
        [at(-1, 0), at(-0.35, 0.64), at(0, 0.86), at(0.35, 0.64), at(1, 0), at(0.35, -0.64), at(0, -0.86), at(-0.35, -0.64)],
        0.00142,
        high ? 20 : 10,
        true,
      );
      bead('gilt', at(0, 0), h * 0.4, h * 0.59, 0.0035, a);
      bead(i % 2 ? 'ivory' : 'garnet', at(0, 0).add(radial(a, 0.003, 0)), h * 0.3, h * 0.45, 0.0035, a, high ? 12 : 6);
      if (high) for (let sign of [-1, 1]) bead('gilt', at(1, 0.63 * sign), 0.0019);
    }
  }
  function rope(y, r, width, repeats) {
    if (!high) return ring('gilt', y, r, width);
    for (const k of [-1, 1]) {
      const points = Array.from({ length: repeats * 6 }, (_, i) => {
        const a = (tau * i) / (repeats * 6);
        return radial(a, r + k * width * 0.46 * sin(repeats * a), y + k * width * 0.62 * cos(repeats * a));
      });
      wire('gilt', points, width * 0.54, points.length, true);
    }
  }

  // Cast candlestick with a flared drip pan and a baluster stem.
  turned('bronze', [
    [0, 0],
    [0, 0.076],
    [0.005, 0.081],
    [0.013, 0.077],
    [0.019, 0.052],
    [0.033, 0.032],
    [0.038, 0.019],
    [0.044, 0.027],
    [0.063, 0.015],
    [0.09, 0.021],
    [0.095, 0.051],
    [0.108, 0.069],
    [0.112, 0.067],
    [0.104, 0.051],
    [0.098, 0.04],
    [0.098, 0],
  ]);
  for (const [y, r] of [
    [0.008, 0.08],
    [0.045, 0.026],
    [0.087, 0.021],
    [0.11, 0.068],
  ])
    ring('gilt', y, r, 0.0026);
  const candle = finish();

  // An open circlet awaiting Teodor. Flared points grow out of the band.
  turned('bronze', [
    [0, 0.12],
    [0.004, 0.125],
    [0.063, 0.131],
    [0.064, 0.126],
    [0, 0.12],
  ]);
  ring('gilt', 0.005, 0.126, 0.004);
  ring('gilt', 0.064, 0.13, 0.004);
  arcade(0.034, 0.129, 0.024, 10, 0.095);
  const tines = turned(
    'gilt',
    [
      [0.062, 0.131],
      [0.068, 0.133],
      [0.068, 0.128],
      [0.062, 0.127],
    ],
    120,
  );
  const pts = tines.attributes.position;
  for (let i = 0; i < pts.count; i++) {
    if (i % 4 === 0 || i % 4 === 3) continue;
    const a = (Math.floor(i / 4) * tau) / 120;
    const h = (0.065 + 0.014 * cos(a * 5)) * Math.pow(0.5 + 0.5 * cos(a * 10), 3);
    pts.setXYZ(
      i,
      sin(a) * (0.133 + h * 0.22 - (i % 4 === 2 ? 0.005 : 0)),
      0.068 + h,
      cos(a) * (0.133 + h * 0.22 - (i % 4 === 2 ? 0.005 : 0)),
    );
  }
  tines.computeVertexNormals();
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10,
      h = i % 2 ? 0.051 : 0.079;
    bead('gilt', radial(a, 0.13 + h * 0.22, 0.066 + h), 0.007);
    bead('enamel', radial(a, 0.137, 0.085), 0.009, 0.017, 0.004, a);
  }
  const crown = finish();
  if (accentsOnly) return { candle, crown };

  // A narrow waist leaves the articulated glove a clear 68 mm of stem.
  turned('bronze', [
    [0, 0],
    [0, 0.066],
    [0.003, 0.07],
    [0.008, 0.069],
    [0.013, 0.057],
    [0.019, 0.051],
    [0.024, 0.034],
    [0.036, 0.019],
    [0.041, 0.015],
    [0.108, 0.015],
    [0.117, 0.024],
    [0.123, 0.034],
    [0.132, 0.038],
    [0.149, 0.055],
    [0.166, 0.067],
    [0.183, 0.074],
    [0.207, 0.077],
    [0.231, 0.08],
    [0.243, 0.084],
    [0.248, 0.085],
    [0.25, 0.083],
    ...cupInside.slice().reverse(),
  ]);
  for (const [y, r, w] of [
    [0.005, 0.069, 0.0024],
    [0.021, 0.043, 0.002],
    [0.043, 0.017, 0.003],
    [0.106, 0.017, 0.003],
    [0.12, 0.029, 0.003],
    [0.187, 0.075, 0.0025],
    [0.246, 0.084, 0.0025],
  ])
    ring('gilt', y, r, w);
  bead('chased', new V(0, 0.075, 0), 0.022, 0.021, 0.022, 0, 16);
  ring('gilt', 0.075, 0.022, 0.002);
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    wire(
      'gilt',
      [radial(a, 0.035, 0.125), radial(a, 0.057, 0.149), radial(a, 0.069, 0.168), radial(a, 0.075, 0.187)],
      0.0018,
      high ? 9 : 4,
    );
    if (high) wire('gilt', [radial(a, 0.018, 0.035), radial(a, 0.036, 0.024), radial(a, 0.06, 0.012)], 0.0012, 5);
  }
  arcade(0.211, 0.079, 0.0175, 12, 0.107);
  rope(0.236, 0.082, 0.0027, 28);
  const cup = finish();

  // Hollow pear-shaped ewer. Draw the near side of the open throat out
  // to a beak. The animation rotates about this actual vertex of the rim.
  const rows = [
    [0, 0],
    [0, fitChalice ? 0.043 : 0.079],
    [0.006, fitChalice ? 0.045 : 0.084],
    [0.015, fitChalice ? 0.047 : 0.08],
    [0.024, fitChalice ? 0.05 : 0.057],
    [0.04, 0.052],
    [0.052, 0.065],
    [0.079, 0.094],
    [0.12, 0.113],
    [0.151, 0.119],
    [0.181, 0.119],
    [0.22, 0.113],
    [0.253, 0.097],
    [0.282, 0.073],
    [0.304, 0.051],
    [0.329, 0.041],
    [0.35, 0.042],
    [0.369, 0.047],
    [0.385, 0.056],
    [0.39, 0.058],
    [0.39, 0.052],
    [0.382, 0.051],
    [0.366, 0.042],
    [0.35, 0.037],
    [0.327, 0.036],
    [0.3, 0.045],
    [0.267, 0.081],
    [0.204, 0.103],
    [0.154, 0.107],
    [0.108, 0.096],
    [0.061, 0],
  ];
  function mouth(a, r, y) {
    const pinch = T.MathUtils.smoothstep(y, 0.342, 0.39) * Math.max(0, cos(a)) ** 12;
    return radial(a + side + Math.PI, r + 0.055 * pinch, y + 0.026 * pinch);
  }
  const vessel = turned('bronze', rows);
  const attr = vessel.attributes.position;
  for (let i = 0; i < attr.count; i++) {
    const [y, r] = rows[i % rows.length];
    const v = mouth((Math.floor(i / rows.length) * tau) / n, r, y);
    attr.setXYZ(i, v.x, v.y, v.z);
  }
  vessel.computeVertexNormals();
  wire(
    'gilt',
    Array.from({ length: n }, (_, i) => mouth((i * tau) / n, 0.058, 0.39)),
    0.0036,
    n,
    true,
    8,
  );
  for (const [y, r, w] of [
    ...(fitChalice ? [] : [[0.007, 0.082, 0.004]]),
    [0.032, 0.054, 0.003],
    [0.053, 0.066, 0.003],
    [0.148, 0.119, 0.003],
    [0.216, 0.114, 0.003],
    [0.307, 0.05, 0.0035],
    [0.343, 0.042, 0.003],
  ])
    ring('gilt', y, r, w);
  // Leave the belly clear for the imported emerald frieze during packing.
  if (!fitChalice) arcade(0.182, 0.12, 0.024, 14, -0.08);
  rope(0.315, 0.046, 0.003, 20);
  for (let i = 0; i < 18; i++) {
    const a = (i * tau) / 18;
    wire(
      'gilt',
      [
        [0.054, 0.066],
        [0.08, 0.096],
        [0.122, 0.115],
        [0.146, 0.119],
      ].map(([y, r]) => radial(a, r, y)),
      0.0021,
      high ? 12 : 6,
    );
    const curl = [
      [0.217, 0.114],
      [0.253, 0.098],
      [0.282, 0.074],
      [0.304, 0.052],
    ];
    wire(
      i % 2 ? 'chased' : 'gilt',
      curl.map(([y, r], j) => radial(a + j * 0.085, r, y)),
      0.0024,
      high ? 14 : 6,
    );
  }
  // Open, recurved handle with a thickened palm rest and a thumb scroll.
  const ear = [
    [0.105, 0.111],
    [0.137, 0.105],
    [0.176, 0.13],
    [0.202, 0.175],
    [0.212, 0.242],
    [0.187, 0.317],
    [0.133, 0.358],
    [0.08, 0.357],
    [0.045, 0.339],
  ];
  const path = ear.map(([r, y]) => radial(side, r, y));
  wire(fitChalice ? 'gilt' : 'bronze', path, 0.014, high ? 48 : 24, false, 12);
  for (const j of [-1, 1])
    wire(
      'gilt',
      ear.map(([r, y]) => polar(side, r, y, 0.013 * j)),
      0.0025,
      high ? 42 : 20,
    );
  for (const k of [0, 8]) bead('gilt', path[k], 0.022, 0.026, 0.024, side);
  wire(
    'gilt',
    [
      [0.146, 0.352],
      [0.164, 0.378],
      [0.18, 0.372],
      [0.172, 0.361],
    ].map(([r, y]) => radial(side, r, y)),
    0.006,
    16,
  );
  const jug = finish();

  turned('pewter', [
    [0, 0],
    [0, 0.15],
    [0.006, 0.166],
    [0.022, 0.19],
    [0.031, 0.217],
    [0.042, 0.228],
    [0.045, 0.222],
    [0.038, 0.204],
    [0.035, 0.19],
    [0.013, 0.151],
    [0.011, 0],
  ]);
  ring('gilt', 0.044, 0.224, 0.003);
  ring('bronze', 0.035, 0.19, 0.002);
  if (high)
    for (let i = 0; i < 36; i++) {
      const a = (i * tau) / 36;
      bead('gilt', radial(a, 0.208, 0.04), 0.006, 0.002, 0.009, a + 0.42);
    }
  const platter = finish();

  // The loaf has a flat underside and three opened scores through the crust.
  const loaf = turned('crust', [
    [0, 0],
    [0, 0.102],
    [0.012, 0.127],
    [0.049, 0.138],
    [0.086, 0.124],
    [0.118, 0.095],
    [0.139, 0.06],
    [0.15, 0.025],
    [0.152, 0],
  ]).scale(1.28, 1, 0.86);
  const skin = loaf.attributes.position;
  for (let i = 0; i < skin.count; i++) {
    const x = skin.getX(i),
      y = skin.getY(i),
      z = skin.getZ(i);
    const split = Math.max(0, cos((x - z * 0.38) * 90)) * T.MathUtils.smoothstep(y, 0.085, 0.148);
    skin.setY(i, y * (1 + 0.019 * sin(63 * x + 17 * z)) - split * 0.009);
  }
  loaf.computeVertexNormals();
  for (let j of [-1, 0, 1]) {
    const p = bead('crumb', new V(), 0.012, 0.006, 0.076, 0.36, 16);
    const attr = p.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const x = attr.getX(i) + j * 0.067,
        z = attr.getZ(i);
      attr.setXYZ(i, x, attr.getY(i) + 0.149 - 1.85 * x * x - 4.73 * z * z, z);
    }
    p.computeVertexNormals();
  }
  const loafSet = finish();
  // Fruit stacked on a bed of grapes. Place stems against the dimples.
  for (let k = 0; k < 3; k++) {
    const a = (tau * k) / 3 + 0.2;
    const p = radial(a, 0.081, 0.051);
    const apple = turned(
      k === 1 ? 'crumb' : 'fruit',
      [
        [0.004, 0],
        [0, 0.023],
        [0.014, 0.047],
        [0.056, 0.062],
        [0.093, 0.059],
        [0.109, 0.042],
        [0.113, 0.024],
        [0.102, 0],
      ],
      high ? 22 : 12,
    );
    apple.rotateZ(0.11 * k).translate(p.x, p.y, p.z);
    const stem = new V(p.x - 0.011 * k, p.y + 0.102, p.z);
    wire('walnut', [stem, stem.clone().add(new V(0, 0.016, 0)), stem.clone().add(radial(a, 0.009, 0.043))], 0.003, 4);
    const l = stem.clone().add(radial(a, 0.022, 0.032));
    bead('leaf', l, 0.014, 0.003, 0.034, a);
  }
  for (let i = 0; i < 34; i++) {
    const inner = i >= 22,
      a = (tau * i) / (inner ? 12 : 22);
    bead('berry', radial(a, inner ? 0.076 : 0.138, inner ? 0.021 : 0.024 + 0.007 * sin(17 * a)), 0.022, 0.025, 0.022);
  }
  const fruit = finish();
  // Table knife, tang and three brass pins. Blade is wider at the heel.
  const blade = add('pewter', new T.BoxGeometry(0.034, 0.004, 0.178, 1, 1, 10));
  const edge = blade.attributes.position;
  for (let i = 0; i < edge.count; i++) {
    const x = edge.getX(i),
      z = edge.getZ(i);
    edge.setX(i, x > 0 ? x - 0.034 * T.MathUtils.smoothstep(-z, 0.042, 0.09) : x);
  }
  blade.translate(0, 0.009, -0.062);
  add(
    'walnut',
    new T.CapsuleGeometry(0.012, 0.109, 3, 8)
      .rotateX(Math.PI / 2)
      .scale(1, 0.72, 1)
      .translate(0, 0.009, 0.087),
  );
  add('gilt', new T.BoxGeometry(0.032, 0.018, 0.011).translate(0, 0.009, 0.029));
  for (let z of [0.05, 0.092, 0.132]) bead('gilt', new V(0, 0.017, z), 0.0027);
  const knife = finish();
  return { cup, jug, crown, platter, loaf: loafSet, fruit, candle, knife };
}

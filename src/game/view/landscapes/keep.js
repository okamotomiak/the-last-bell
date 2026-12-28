// Rook Keep: a ruined river castle at night. The yard's own walls and gate towers stand on the battle's measures and can
// be broken. All that hangs on them here (teeth, carving, fires) goes with the first stones they lose.
import * as T from 'three';
import * as K from './kit.js';

const { sin, cos, abs, min, max, PI, hypot, floor } = Math;
const { smooth, noise, fbm, ridge, inside, roadbed, rng, at } = K;

// The moat follows the three stretches of water in the battle, and runs on past the yard as a river.
const middle = (x) => 2.7 + 0.35 * sin(x * 0.35) * smooth(9.6, 14, x) + smooth(10.4, 40, x) * 7;
const half = (x) => 1.7 + 1.3 * smooth(12, 30, x);
const moat = (x, z) => {
  if (x < -5) return 0;
  const far = 0.4 * (1 - smooth(1.2, 1.6, abs(x))),
    mid = middle(x) - far,
    w = half(x) - far;
  return (
    (1 - smooth(w - 0.3, w + 0.12, abs(z - mid) + 0.08 * noise(x * 0.9, z * 0.4 + 7) + 0.06 * noise(x * 2.7, 4))) *
    smooth(-4.1, -3.75, x + 0.08 * noise(z * 2, 3))
  );
};
export function height(x, z) {
  const f = inside(x, z, -10.5, 10.5, -10.5, 13, 14),
    level = max(inside(x, z, -10.2, 10.2, -10, 12.2, 2.5), roadbed(x, z));
  const hills = (1 - f) * (2.2 * fbm(x * 0.045, z * 0.045) + 0.7) + smooth(34, 80, hypot(x, z)) * (6 + 10 * ridge(x * 0.018, z * 0.018));
  const mound = 1.5 * inside(x, z, -13, -2, -23, -13, 5.5) * (1 - level);
  return max(hills, -0.4) * (1 - level) + mound + 0.05 * fbm(x * 0.9, z * 0.9) * (1 - level) - 1.25 * moat(x, z);
}
const roadX = (z) => (z > 4 ? 0.9 * sin((z - 4) * 0.11) * smooth(4, 14, z) - smooth(5, 13, z) * 1.2 : 0);
function paint(x, z) {
  const wet = moat(x, z);
  return {
    mud:
      max(
        0.95 * (1 - smooth(0.8, 2.1, abs(x - roadX(z)))) * (z > -7 ? 1 : 0),
        0.9 * (1 - smooth(0.6, 1.6, abs(z + 8.75))),
        0.85 * inside(x, z, -7.2, -4.4, -2, 13, 1.6),
        0.62 * inside(x, z, -9, 9, -7.5, -1, 1.6),
        smooth(0.05, 0.4, wet),
      ) +
      0.1 * noise(x, z),
    gravel: 0.68 * (1 - smooth(1.4, 3.6, hypot(x + 5.9, (z + 1.1) * 0.75) + 0.8 * noise(x * 1.1, z * 1.1))),
    dark: max(0.7 * smooth(0.25, 0.8, wet), 0.35 * (1 - smooth(0.2, 0.5, abs(abs(x - roadX(z)) - 0.62)))),
  };
}

const LOOK = { stone: '#b9b8b2' };
/** A stretch of the curtain wall: foot, string course, teeth and arrow slits. */
function curtain(m, x0, x1, slits = []) {
  m.box(x0, x1, -0.4, 0.34, -3.6, -1.4, m.stone, 0.012).box(x0, x1, 2.36, 2.48, -3.55, -1.44);
  m.teeth(x0 + 0.05, x1 - 0.05, 2.6, -1.62);
  for (const x of slits) m.slit(x, 1.15, -1.5).box(x - 1.65, x - 1.25, -0.4, 2.1, -1.5, -1.16, m.stone, 0.04);
}
function gateTower(kit, m, s) {
  const x0 = s < 0 ? -3.9 : 1.5,
    x1 = x0 + 2.4;
  m.box(x0 - 0.1, x1 + 0.1, -0.5, 0.42, -3.9, -1.1, m.stone, 0.02)
    .box(x0 - 0.07, x1 + 0.07, 2.94, 3.1, -3.87, -1.13)
    .quoins(x0, x1, 0.42, 2.94, -3.8, -1.2);
  m.teeth(x0, x1, 3.2, -1.32).teeth(-3.5, -1.5, 3.2, s < 0 ? x0 + 0.13 : x1 - 0.13, 'z');
  m.slit((x0 + x1) / 2, 1.3, -1.2).slit((x0 + x1) / 2, 2.15, -1.2);
  // timber props of an old roof, so the tower reads as patched up
  m.beam([x0 + 0.35, 3.2, -3.5], [x0 + 0.35, 4.5, -3.5], 0.06).beam([x1 - 0.35, 3.2, -3.5], [x1 - 0.35, 4.5, -3.5], 0.06);
  m.beam([x0 + 0.2, 4.5, -3.5], [x1 - 0.2, 4.5, -3.5], 0.06);
}
/** The walk over the gate, and the two carved eagles that hold a bell between them. */
function archway(kit, m, group) {
  m.box(-1.5, 1.5, 2.35, 3.2, -3.3, -1.55).box(-1.56, 1.56, 3.02, 3.14, -3.36, -1.49);
  for (let i = 0; i < 9; i++) {
    const a = (PI * (i + 0.5)) / 9;
    m.put(0.3, 0.42, 0.5, new T.Matrix4().makeTranslation(-cos(a) * 1.34, 1.36 + sin(a), -1.78).multiply(new T.Matrix4().makeRotationZ(PI / 2 - a)));
  }
  for (let i = 0; i < 14; i++) {
    const x = -1.5 + ((i + 0.5) * 3) / 14;
    m.box(x - 0.11, x + 0.11, 1.4 + 1.12 * Math.sqrt(max(0, 1 - (x / 1.5) ** 2)), 2.4, -3.2, -1.62);
  }
  // the carving stands above the drawbridge's own beam, where raiders see it from the road
  m.box(-1.22, 1.22, 3.2, 4.06, -1.98, -1.72).box(-1.3, 1.3, 4.06, 4.16, -2.04, -1.66).box(-1.22, 1.22, 3.14, 3.26, -1.74, -1.28);
  for (const s of [-1, 1]) group.add(kit.carving(s * 0.6, 3.2, -1.44, ((-s * PI) / 2) * 0.86, 1.45));
  const bell = kit.parts.get('body_bell');
  if (bell) {
    const o = new T.Mesh(bell.geometry, K.rockface(new T.MeshStandardMaterial({ roughness: 1 }), kit.maps, { color: '#fff6e4' }));
    o.userData.shared = 'shape';
    o.scale.setScalar(0.5);
    o.position.set(0, 3.5, -1.44);
    o.castShadow = true;
    group.add(o);
  }
}
/** Where the walls run on past the yard, and fall to pieces. */
function ruins(m) {
  const r = rng(11);
  for (const s of [-1, 1])
    for (let k = 0; k < 7; k++) {
      const a = 10 + k * 1.3,
        top = [2.6, 2.6, 2.1, 1.7, 1.75, 0.9, 0.4][k],
        x0 = s > 0 ? a : -a - 1.3;
      m.box(x0, x0 + 1.3, -0.8, top, -3.4, -1.6);
      if (k < 2) m.teeth(x0 + 0.1, x0 + 1.2, top, -1.62);
    }
  return r;
}
function oldKeep(kit, m, group, r) {
  const [x0, x1, z0, z1] = [-12, -3.4, -21.5, -13.6],
    y = 1.2;
  m.box(x0, x1, y - 1.5, y + 8.6, z0, z1)
    .box(x0 - 0.3, x1 + 0.3, y - 1.5, y + 1.1, z0 - 0.3, z1 + 0.3, m.stone, 0.02)
    .quoins(x0, x1, y + 1.1, y + 8.6, z0, z1);
  for (const X of [x0, x1])
    for (const Z of [z0, z1]) {
      if (X === x1 && Z === z1) continue; // this corner has come down
      m.box(X - 0.95, X + 0.95, y - 1.5, y + 10.6, Z - 0.95, Z + 0.95).box(X - 1.08, X + 1.08, y + 10.1, y + 10.4, Z - 1.08, Z + 1.08);
      m.teeth(X - 0.95, X + 0.95, y + 10.6, Z + 0.82);
      for (const s of [-0.82, 0.82]) m.teeth(Z - 0.95, Z + 0.95, y + 10.6, X + s, 'z');
    }
  m.teeth(x0 + 1.1, x1 - 3, y + 8.6, z1 - 0.13).teeth(z0 + 1.1, z1 - 2.4, y + 8.6, x1 - 0.13, 'z');
  for (let v = 0; v < 3.4; v += 0.4) {
    const s = 2.7 - v * 0.8 + 0.4 * r();
    if (s > 0.2) m.box(x1 - s * 0.8, x1 + 0.02, y + 5.2 + v, y + 5.6 + v, z1 - s, z1 + 0.02);
  }
  m.box(x1 - 0.15, x1 + 0.85, y - 1.5, y + 5.6, z1 - 0.85, z1 + 0.8);
  const light = new T.MeshBasicMaterial({ color: '#ffb35c' });
  for (const [x, v] of [
    [-10, 3],
    [-7.7, 3],
    [-5.4, 3],
    [-10, 6],
    [-7.7, 6],
  ]) {
    m.box(x - 0.34, x + 0.34, y + v, y + v + 1.15, z1 - 0.06, z1 + 0.025, m.dark);
    m.box(x - 0.5, x + 0.5, y + v - 0.14, y + v, z1 - 0.1, z1 + 0.14).box(x - 0.5, x + 0.5, y + v + 1.15, y + v + 1.34, z1 - 0.1, z1 + 0.12);
    if (v !== 3 || x === -7.7) continue;
    const p = new T.Mesh(new T.PlaneGeometry(0.5, 0.95), light);
    p.position.set(x, y + v + 0.55, z1 + 0.03);
    group.add(p);
  }
}
/** What fell out of the gap in the wall. It lies low, so that people and the ram can cross it. */
function rubble(kit, r) {
  const list = [];
  for (let i = 0; i < 120; i++) {
    const a = r() * 6.3,
      R = r() ** 0.6,
      x = -5.9 + cos(a) * 2 * R,
      z = -1.5 + sin(a) * 2.6 * R,
      s = 0.13 + 0.26 * r() * (1.2 - R);
    list.push(
      new T.Matrix4().compose(
        new T.Vector3(x, s * 0.16, z),
        new T.Quaternion().setFromEuler(new T.Euler((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5)),
        new T.Vector3(s * 1.5, s, s * 1.1),
      ),
    );
  }
  return kit.loose('body_crenel', list);
}

export function build(kit) {
  const scene = new T.Group(),
    m = new K.Masonry(),
    r = ruins(m);
  scene.add(K.ground(kit, { height, paint, grass: '#76804f', grass2: '#8d8a55' }));
  const spans = [];
  for (let x = -3.95; x <= 70; x += x < 12 ? 0.7 : 1.5) spans.push({ x, z0: middle(x) - half(x) - 0.4, z1: middle(x) + half(x) + 0.4, y: -0.36 });
  const water = K.river(spans, { color: '#1b2b35', flow: [0.012, 0.004], rough: 0.07 });
  kit.ticks.push(water.userData.tick);
  scene.add(water);
  // stone piers at both ends of the bridge
  for (const s of [-1, 1]) m.box(s * 1.45 - 0.3, s * 1.45 + 0.3, -0.7, 0.05, 0.4, 1);
  m.box(-1.5, 1.5, -1.2, -0.015, 3.58, 4.3);
  oldKeep(kit, m, scene, r);

  // each stretch of wall that can fall on its own
  const wards = [],
    third = 6.1 / 3;
  const ward = (from, to, dress) => {
    const w = new K.Masonry(),
      group = new T.Group();
    dress(w, group);
    group.add(w.mesh(kit, LOOK));
    scene.add(group);
    wards.push({ from, to, group });
  };
  ward(-10, -7.9, (w) => {
    curtain(w, -10, -7.9);
    // the broken end: courses that step down into the gap
    for (let y = 0; y < 2.5; y += 0.26) w.box(-7.92, -7.86 + 0.3 * (1 - y / 2.7) + 0.12 * r(), y, y + 0.25, -3.4 + 0.2 * r(), -1.65 - 0.25 * r());
  });
  for (let i = 0; i < 3; i++)
    ward(3.9 + i * third, 3.9 + (i + 1) * third, (w) => curtain(w, 3.9 + i * third, 3.9 + (i + 1) * third, i === 0 ? [5.55] : i === 1 ? [7.6] : []));
  for (const s of [-1, 1])
    ward(s < 0 ? -3.9 : 1.5, s < 0 ? -1.5 : 3.9, (w) => {
      gateTower(kit, w, s);
      if (s < 0)
        for (let y = 0; y < 2.1; y += 0.26) w.box(-3.98 - 0.25 * (1 - y / 2.9) - 0.1 * r(), -3.88, y, y + 0.25, -3.3 + 0.2 * r(), -1.7 - 0.2 * r());
    });
  ward(-3.9, 3.9, (w, group) => archway(kit, w, group));

  scene.add(rubble(kit, r));
  scene.add(
    K.boulders(
      kit,
      [
        [-11.8, 6, 1.2],
        [12, -0.5, 1],
        [13.6, 7.8, 1.7],
        [-13.4, -5.2, 1.5],
        [11.4, 10.8, 0.9],
        [15.5, 6.6, 1.1],
        [-11, 12.8, 0.8],
      ],
      height,
    ),
  );
  for (const [name, x, z, s, yaw] of [
    ['live_barrel', 5.2, -5.3, 0.85, 0],
    ['live_barrel', 5.7, -5.1, 0.85, 1],
    ['live_crate', 6.5, -5.3, 1, 0.3],
    ['land_rack', 8.2, -5.3, 0.75, 0],
    ['live_coil', 4.6, -5.6, 1, 0],
    ['town_store', 8.4, -12.5, 1.05, -0.3],
    ['town_lumber', 3.6, -12.8, 1.1, 0.2],
  ])
    kit.stamp(name, x, height(x, z), z, s, yaw);

  // where it burns: beside the bell and in the siege lines
  kit.brazier(1.9, 0, -5.6);
  kit.brazier(-1.9, 0, -5.6);
  for (const [x, z] of [
    [-9.6, 9.6],
    [10.6, 9.6],
    [-3.4, 14.2],
    [0.8, 14.6],
    [-6.8, 15.4],
  ])
    kit.brazier(x, height(x, z), z, 1.15);
  for (const [i, x] of [-3.4, 3.4].entries()) {
    kit.hang(wards[4 + i], () => kit.brazier(x, 3.2, -2.9, 0.75));
    scene.add(kit.glow(x, 4.4, -1.6, '#ffa764', 6, 10));
  }
  kit.hang(wards[2], () => kit.brazier(8.9, 2.6, -2.9, 0.7));
  scene.add(kit.glow(0, 3.1, 0.2, '#ffb676', 5, 7), kit.glow(1.6, 1.6, -5.2, '#ffa764', 6, 9));
  const poles = new K.Masonry();
  for (const [i, x] of [-2.7, 2.7].entries()) kit.hang(wards[4 + i], (w) => kit.flag(w, x, 3.2, -3.4, 2.3));
  kit.flag(poles, -12, 11.8, -13.6, 2.6, 1.4);
  scene.add(poles.mesh(kit, LOOK), m.mesh(kit, LOOK));
  // torches far down the road
  const far = [],
    q = rng(5);
  for (let i = 0; i < 46; i++) {
    const z = 19 + i * 0.95 + q(),
      x = roadX(z) + (q() - 0.5) * 5;
    far.push([x, height(x, z) + 1.15, z, 0.3]);
  }
  scene.add(K.torches(kit, far));
  scene.add(
    K.trees(
      kit,
      K.scatter(
        210,
        5,
        [-60, 60, -58, 58],
        (x, z) =>
          (abs(x) > 13.5 || z < -24 || z > 17) &&
          abs(z + 8.75) > 2.4 &&
          abs(x - roadX(z)) > 5 &&
          moat(x, z) < 0.02 &&
          !(z < -9 && z > -26 && x > -18 && x < 12) &&
          fbm(x * 0.06, z * 0.06 + 4) > -0.08 &&
          hypot(x, z) > 15,
        (x, z, p) => at(x, height(x, z) - 0.05, z, 0.72 + 0.6 * p(), p() * 6),
      ),
    ),
  );
  const green = [6, 10, 11, 15, 12, 14, 7];
  scene.add(
    K.tufts(kit, [
      ...K.scatter(
        560,
        9,
        [-21, 21, -13, 22],
        (x, z) => {
          const p = paint(x, z);
          return p.mud < 0.3 && p.gravel < 0.2 && moat(x, z) < 0.05 && !(z > -4.4 && z < -1 && x > -11 && x < 20);
        },
        (x, z, p) => ({ x, z, y: height(x, z), w: 0.3 + 0.4 * p(), tile: green[floor(p() * 7)] }),
      ),
      ...K.scatter(
        50,
        19,
        [-3.5, 24, 0.3, 9],
        (x, z) => moat(x, z) > 0.05 && moat(x, z) < 0.5 && abs(x) > 1.6,
        (x, z, p) => ({ x, z, y: height(x, z), w: 0.7 + 0.4 * p(), tile: 7 }),
      ),
    ]),
  );
  scene.add(K.rooks(kit, 26, -7.6, 13.4, -17, 8), kit.done());
  return { scene, wards, cladding: K.cladding(kit.maps, LOOK.stone) };
}

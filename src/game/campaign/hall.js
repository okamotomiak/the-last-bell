// Still-life scenes from the prologue. The second cup is left on the table.
import * as T from 'three';
export function hall(kit) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x151a21);
  scene.fog = new T.FogExp2(0x201614, 0.048);
  const materials = new Map(),
    geometry = new Set();
  const block = new T.BoxGeometry(),
    woodMap = kit.beam.material.map;
  function mat(tint, texture = null, metal = 0, light = false) {
    const key = [tint, texture?.uuid, metal, light].join();
    if (!materials.has(key))
      materials.set(
        key,
        new T.MeshStandardMaterial({
          color: tint,
          map: texture,
          metalness: metal,
          roughness: metal ? 0.29 : 0.84,
          emissive: light ? tint : 0,
          emissiveIntensity: light ? 4 : 0,
          side: T.DoubleSide,
        }),
      );
    return materials.get(key);
  }
  const boards = mat(0xb48762, woodMap),
    brass = mat(0xc08b46, null, 0.54),
    wine = mat(0x520d20, null, 0.18);
  function add(g, m, x, y, z, w = 1, h = 1, d = 1) {
    const node = new T.Mesh(g, m);
    node.position.set(x, y, z);
    node.scale.set(w, h, d);
    node.castShadow = node.receiveShadow = true;
    scene.add(node);
    return node;
  }
  function part(name, ...args) {
    const m = kit[name];
    return add(m.geometry, m.material, ...args);
  }
  function shape(g) {
    geometry.add(g);
    return g;
  }
  const cylinder = shape(new T.CylinderGeometry(1, 1, 1, 24)),
    band = shape(new T.TorusGeometry(1, 0.065, 6, 32)),
    flame = shape(new T.OctahedronGeometry(1, 1));
  const ring = (x, y, z, r) => {
    const o = add(band, brass, x, y, z, r, r, r);
    o.rotation.x = Math.PI / 2;
  };
  for (let i = -4; i <= 4; i++) add(block, boards, i * 0.57, -0.09, 0, 0.563, 0.18, 3.62);
  for (let j = 0; j < 14; j++)
    for (let i = -5; i <= 5; i++) part('body_ashlar', (i + (j % 2) * 0.5) * 1.12, j * 0.51 - 1.28, -4.55, 1.14, 0.53, 0.58);
  for (const side of [-1, 1]) {
    for (const z of [-3.9, -0.8, 2.3]) add(block, boards, side * 3.88, 1.9, z, 0.49, 6, 0.49);
    const x = side * 0.95;
    add(block, boards, x, 1.18, -2.73, 0.145, 2.6, 0.155);
    add(block, boards, x * 0.71, 2.14, -2.73, 0.083, 0.606, 0.13).rotation.z = side * 0.78;
    add(cylinder, mat(0xbb884d), side * 0.616, 1.17, -2.62, 0.017, 2.45, 0.017);
    part('live_pulley', side * 0.616, 2.39, -2.62, 0.92, 0.9, 0.92).rotation.y = Math.PI / 2;
    add(block, mat(side === 1 ? 0x822c28 : 0x1f5952), side * 2.48, 2.3, -4.1, 1.25, 4, 0.09);
    for (let k of [-1, 1]) add(block, brass, side * 2.48 + k * 0.53, 2.3, -4.02, 0.041, 4, 0.04);
    add(block, brass, side * 2.48, 2.03, -4.035, 0.48, 0.48, 0.12).rotation.z = 0.785;
    for (let j = 0; j < 3; j++) part('body_crenel', side * 2.41, j * 0.25 - 0.59, -3.42, 1.67, 0.29, 1.18);
  }
  add(block, boards, 0, 2.45, -2.73, 2.32, 0.2, 0.25);
  part('body_bell', 0, 1.73, -2.73, 1.51, 1.51, 1.51);
  part('body_clapper', 0, 1.45, -2.73, 1.01, 1.01, 1.01);
  const bowl = shape(
    new T.LatheGeometry(
      [
        [0.01, 0.12],
        [0.077, 0.142],
        [0.125, 0.21],
        [0.138, 0.34],
        [0.127, 0.34],
        [0.115, 0.219],
        [0.066, 0.158],
        [0.01, 0.14],
      ].map((p) => new T.Vector2(...p)),
      32,
    ),
  );
  function cup(x, z) {
    add(cylinder, brass, x, 0.011, z, 0.093, 0.021, 0.093);
    add(cylinder, brass, x, 0.088, z, 0.017, 0.156, 0.017);
    add(bowl, brass, x, 0, z);
    ring(x, 0.336, z, 0.136);
    ring(x, 0.261, z, 0.13);
    ring(x, 0.112, z, 0.034);
    add(cylinder, wine, x, 0.31, z, 0.127, 0.004, 0.127);
  }
  cup(0.48, 0.727);
  cup(-0.7, 0.18);
  cup(-1.4, -0.58);
  const linen = mat(0x693030);
  add(block, linen, -0.03, 0.004, 0, 0.52, 0.01, 3.612);
  for (const dx of [-0.243, 0.18]) add(block, brass, dx, 0.012, 0, 0.018, 0.004, 3.61);
  const crown = shape(new T.CylinderGeometry(0.235, 0.215, 0.123, 24, 1, true));
  add(crown, brass, -0.06, 0.08, -0.56);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      x = -0.06 + 0.225 * Math.cos(a),
      z = -0.56 + 0.225 * Math.sin(a);
    add(flame, brass, x, 0.151, z, 0.07, 0.108, 0.046).rotation.y = -a + Math.PI / 2;
  }
  ring(-0.06, 0.023, -0.56, 0.214);
  const candles = [];
  for (const [x, z, h] of [
    [1.2, 0.1, 0.47],
    [1.37, -0.16, 0.23],
    [-1.33, 0.43, 0.36],
    [-0.94, -1.1, 0.68],
    [-0.75, -1.21, 0.31],
    [1.78, 1.4, 0.33],
  ]) {
    add(cylinder, brass, x, 0.015, z, 0.095, 0.03, 0.095);
    add(cylinder, mat(0xffdab1), x, h / 2, z, 0.047, h, 0.047);
    const wick = add(flame, mat(0xffba51, null, 0, true), x, h + 0.047, z, 0.021, 0.061, 0.021);
    const light = new T.PointLight(0xffac58, 1.07, 3);
    light.position.set(x, h + 0.107, z);
    scene.add(light);
    candles.push({ wick, light });
  }
  const key = new T.SpotLight(0xffcf84, 85, 16, 0.72, 0.48);
  key.position.set(-1.4, 3.74, 0.79);
  key.target.position.set(0, 1.65, -2.7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.006;
  scene.add(key, key.target, new T.HemisphereLight(0xbfdcff, 0x74604c, 0.94));
  const rim = new T.DirectionalLight(0xc6e4ff, 1.43);
  rim.position.set(3, 2, -4);
  scene.add(rim);
  return {
    scene,
    animate(t) {
      candles.forEach(({ light, wick }, i) => {
        const s = Math.sin(t * 5 + i * 2.3) * 0.088 + Math.cos(t * 14 - i * 4) * 0.038;
        light.intensity = 0.94 + s;
        wick.scale.y = 0.057 + s * 0.14;
        wick.rotation.z = s;
      });
    },
    dispose() {
      geometry.add(block);
      geometry.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      key.dispose();
    },
  };
}

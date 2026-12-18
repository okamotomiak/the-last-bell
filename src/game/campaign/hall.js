// The family table in Kingsbell. The bare yoke returns after the flight.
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
    wine = mat(0x4a0313);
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
  for (let i = -4; i <= 4; i++) add(block, boards, i * 0.57, -0.09, 0.31, 0.563, 0.18, 1.91);
  add(block, boards, 0, -1.015, 0, 12, 0.19, 12);
  const lead = mat(0x303940),
    blue = mat(0x25497c, null, 0, true);
  const beam = mat(0x865832, woodMap);
  for (const s of [-1, 1]) {
    // Tall windows create a cool silhouette behind the reverse angles.
    for (let j = -1; j <= 1; j++) {
      const z = -1 + j * 2.52;
      part('body_ashlar', s * 4.28, 1.57, z, 0.45, 6.6, 2.6);
      add(block, blue, s * 3.99, 1.58, z, 0.08, 3.04, 1.21);
      for (let i = -2; i <= 2; i++) add(block, lead, s * 3.926, 1.58, z + i * 0.299, 0.079, 3.25, i % 2 ? 0.024 : 0.068);
      for (let y of [0.08, 0.85, 1.61, 2.38, 3.07]) add(block, lead, s * 3.927, y, z, 0.083, 0.042, 1.31);
      for (let i of [-1, 1]) add(block, beam, s * 3.85, 2.63, z + i * 0.48, 0.3, 1.98, 0.22).rotation.x = i * 0.45;
      add(block, beam, s * 3.92, 0.01, z, 0.39, 0.13, 1.56);
    }
    const moon = new T.PointLight(0x89caff, 5.7, 5);
    moon.position.set(s * 3.21, 1.61, -1.04);
    scene.add(moon);
  }
  for (let j = 0; j < 14; j++)
    for (let i = -5; i <= 5; i++)
      part('body_ashlar', (i + (j % 2) * 0.5) * 1.12, j * 0.51 - 1.28, -4.55, 1.14, 0.53, 0.58).rotation.y =
        (i + j) % 2 ? Math.PI : 0;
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
  const bell = part('body_bell', 0, 1.73, -2.73, 1.51, 1.51, 1.51);
  const clapper = part('body_clapper', 0, 1.45, -2.73, 1.01, 1.01, 1.01);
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
    const start = scene.children.length;
    add(cylinder, brass, x, 0.011, z, 0.093, 0.021, 0.093);
    add(cylinder, brass, x, 0.088, z, 0.017, 0.156, 0.017);
    add(bowl, brass, x, 0, z);
    ring(x, 0.336, z, 0.136);
    ring(x, 0.261, z, 0.13);
    ring(x, 0.112, z, 0.034);
    const surface = add(cylinder, wine, x, 0.31, z, 0.122, 0.004, 0.122);
    const group = new T.Group();
    group.position.set(x, 0, z);
    const parts = scene.children.slice(start);
    for (const m of parts) {
      m.position.sub(group.position);
      group.add(m);
    }
    group.scale.setScalar(0.73);
    scene.add(group);
    return { group, surface };
  }
  const goblet = cup(1.432, -0.496),
    kingCup = cup(-0.45, -0.29),
    third = cup(-1.42, -0.35);
  const stream = add(cylinder, wine, -0.45, 0.55, -0.29, 0.008, 0.66, 0.008);
  const jug = new T.Group();
  const spout = add(cylinder, brass, 0, 0.119, 0, 0.038, 0.24, 0.038);
  const belly = add(shape(new T.SphereGeometry(1, 28, 16)), brass, 0, 0.31, 0, 0.129, 0.184, 0.129);
  const lip = add(band, brass, 0, 0, 0, 0.049, 0.049, 0.049);
  lip.rotation.x = Math.PI / 2;
  jug.add(spout, belly, lip);
  scene.add(jug);
  // A little bread and hammered plates, only present at the feast.
  const feast = new T.Group();
  scene.add(feast);
  const crust = mat(0xab5924, woodMap),
    rimPlate = mat(0xa39579, null, 0.44);
  for (let i of [-1, 1]) {
    const x = i * 1.32,
      z = 0.23;
    feast.add(add(cylinder, rimPlate, x, 0.02, z, 0.248, 0.024, 0.248));
    const edge = add(band, brass, x, 0.039, z, 0.235, 0.235, 0.235);
    edge.rotation.x = Math.PI / 2;
    feast.add(edge);
    for (let j of [-1, 1]) feast.add(add(belly.geometry, crust, x + 0.075 * j, 0.082, z, 0.08, 0.07, 0.166));
  }
  const linen = mat(0x693030);
  add(block, linen, -0.03, 0.004, 0.31, 0.52, 0.01, 1.91);
  for (const dx of [-0.243, 0.18]) add(block, brass, dx, 0.012, 0.31, 0.018, 0.004, 1.91);
  const crownStart = scene.children.length;
  const crown = shape(new T.CylinderGeometry(0.235, 0.215, 0.123, 24, 1, true));
  add(crown, brass, -0.06, 0.08, -0.56);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      x = -0.06 + 0.225 * Math.cos(a),
      z = -0.56 + 0.225 * Math.sin(a);
    add(flame, brass, x, 0.151, z, 0.045, 0.125, 0.046).rotation.y = -a + Math.PI / 2;
  }
  ring(-0.06, 0.023, -0.56, 0.214);
  for (const part of scene.children.slice(crownStart)) {
    part.scale.multiplyScalar(0.63);
    part.position.multiplyScalar(0.63);
    part.position.z += 0.42;
    feast.add(part);
  }
  const candles = [];
  const halo = new T.SpriteMaterial({ transparent: true, opacity: 0.43, blending: T.AdditiveBlending, depthWrite: false });
  const glow = document.createElement('canvas');
  glow.width = glow.height = 96;
  const ink = glow.getContext('2d'),
    wax = ink.createRadialGradient(48, 48, 0, 48, 48, 48);
  wax.addColorStop(0, '#ffed93');
  wax.addColorStop(0.17, '#ff982ca8');
  wax.addColorStop(0.48, '#ff8f2b37');
  wax.addColorStop(1, '#ff932000');
  ink.fillStyle = wax;
  ink.fillRect(0, 0, 96, 96);
  halo.map = new T.CanvasTexture(glow);
  halo.map.colorSpace = T.SRGBColorSpace;
  for (const [x, z, h] of [
    [1.82, 0.04, 0.46],
    [1.99, 0.16, 0.32],
    [-1.86, 0.32, 0.47],
    [-1.29, 1.01, 0.36],
    [-1.13, 1.06, 0.24],
    [1.29, 0.95, 0.34],
  ]) {
    add(cylinder, brass, x, 0.015, z, 0.095, 0.03, 0.095);
    add(cylinder, mat(0xffdab1), x, h / 2, z, 0.047, h, 0.047);
    const wick = add(flame, mat(0xffba51, null, 0, true), x, h + 0.047, z, 0.021, 0.061, 0.021);
    const light = new T.PointLight(0xffac58, 1.07, 3);
    light.position.set(x, h + 0.107, z);
    scene.add(light);
    const glint = new T.Sprite(halo);
    glint.position.copy(wick.position);
    glint.position.z += 0.025;
    scene.add(glint);
    candles.push({ wick, light, glint });
  }
  const key = new T.SpotLight(0xffcf84, 85, 16, 0.72, 0.48);
  key.position.set(-1.4, 3.74, 0.79);
  key.target.position.set(0, 1.65, -2.7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.006;
  scene.add(key, key.target, new T.HemisphereLight(0xbfdcff, 0x74604c, 0.55));
  const rim = new T.DirectionalLight(0xc6e4ff, 1.43);
  rim.position.set(3, 2, -4);
  scene.add(rim);
  const fill = new T.DirectionalLight(0xffe5ba, 1.06);
  fill.position.set(-2, 2, 4);
  scene.add(fill);
  return {
    scene,
    grip: new T.Vector3(),
    stage(cue, seconds) {
      const throne = cue.shot === 'throne';
      const family = cue.shot === 'feast' || cue.shot === 'brothers';
      bell.visible = clapper.visible = family;
      third.group.visible = feast.visible = family;
      goblet.group.visible = family || throne;
      goblet.group.position.y = cue.id === '1b1-1' ? 0.17 * (1 - T.MathUtils.smoothstep(seconds, 0.12, 0.82)) : 0;
      this.grip.copy(goblet.group.position).add(new T.Vector3(0.031, 0.077, -0.019));
      const pouring = cue.id === '1b2-0' || cue.id === '3e2-2';
      const pour = T.MathUtils.smoothstep(seconds, 0.24, 2.58);
      kingCup.group.visible = family || cue.shot === 'wine' || throne;
      kingCup.surface.position.y = pouring ? 0.199 + 0.11 * pour : 0.31;
      kingCup.surface.scale.x = kingCup.surface.scale.z = pouring ? 0.098 + 0.024 * pour : 0.122;
      jug.visible = pouring;
      jug.position.set(-0.45, 0.58 + 0.15 * T.MathUtils.smoothstep(seconds, 2.42, 3.38), -0.29);
      jug.rotation.z = -1.55 + 0.52 * Math.sin(Math.PI * pour);
      stream.visible = pouring && seconds > 0.23 && seconds < 2.58;
      stream.position.y = (0.58 + kingCup.surface.position.y * 0.73) / 2;
      stream.scale.y = 0.58 - kingCup.surface.position.y * 0.73;
      stream.scale.x = stream.scale.z = 0.009 * Math.min(1, Math.sin(Math.PI * pour) * 3);
    },
    animate(t) {
      candles.forEach(({ light, wick, glint }, i) => {
        const s = Math.sin(t * 5 + i * 2.3) * 0.088 + Math.cos(t * 14 - i * 4) * 0.038;
        glint.scale.setScalar(0.46 + s * 0.4);
        light.intensity = 0.94 + s;
        wick.scale.y = 0.057 + s * 0.14;
        wick.rotation.z = s;
      });
    },
    dispose() {
      geometry.add(block);
      geometry.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      halo.map.dispose();
      halo.dispose();
      key.dispose();
    },
  };
}

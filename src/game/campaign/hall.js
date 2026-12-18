// The family table in Kingsbell. The bare yoke returns after the flight.
import * as T from 'three';
export function hall(kit, high = true) {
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
    brass = mat(0xd2964e, null, 0.64),
    wine = mat(0x560719),
    gilt = mat(0xf2be65, null, 0.53),
    verdigris = mat(0x206567, null, 0.4);
  wine.roughness = 0.29;
  brass.roughness = 0.39;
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
  const edging = shape(new T.TorusGeometry(1, 0.025, 8, 56));
  function fillet(x, y, z, r, finish = gilt) {
    const trim = add(edging, finish, x, y, z, r, r, r);
    trim.rotation.x = Math.PI / 2;
    return trim;
  }
  // Raised mouldings, drawbored timber and the runner hanging past the table.
  for (const x of [-2.16, 2.16])
    for (const z of [-0.33, 0.97]) {
      add(block, boards, x, -0.54, z, 0.19, 0.79, 0.19);
      for (const y of [-0.28, -0.84]) add(block, brass, x, y, z, 0.21, 0.038, 0.21);
    }
  add(block, boards, 0, -0.19, 1.19, 5.02, 0.19, 0.08);
  for (const y of [-0.076, -0.23]) add(block, brass, 0, y, 1.264, 5.1, 0.021, 0.015);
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
      for (let i = -2; i <= 2; i++)
        add(block, lead, s * 3.926, 1.58, z + i * 0.299, 0.079, 3.25, i % 2 ? 0.024 : 0.068);
      for (let y of [0.08, 0.85, 1.61, 2.38, 3.07]) add(block, lead, s * 3.927, y, z, 0.083, 0.042, 1.31);
      for (let i of [-1, 1]) add(block, beam, s * 3.85, 2.63, z + i * 0.48, 0.3, 1.98, 0.22).rotation.x = i * 0.45;
      add(block, beam, s * 3.92, 0.01, z, 0.39, 0.13, 1.56);
    }
    const moon = new T.PointLight(0x92cfff, 7.3, 5);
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
    add(block, boards, x, 0.97, -2.73, 0.145, 3.78, 0.155);
    add(block, boards, x * 0.71, 2.49, -2.73, 0.083, 0.606, 0.13).rotation.z = side * 0.78;
    add(cylinder, mat(0xbb884d), side * 0.616, 1.495, -2.62, 0.017, 2.5, 0.017);
    part('live_pulley', side * 0.616, 2.74, -2.62, 0.92, 0.9, 0.92).rotation.y = Math.PI / 2;
    {
      const mount = add(cylinder, brass, side * 0.616, 0.235, -2.62, 0.032, 0.066, 0.032);
      mount.rotation.x = Math.PI / 2;
      add(block, boards, side * 0.78, 0.228, -2.69, 0.37, 0.044, 0.124);
    }
    const cloth = shape(new T.PlaneGeometry(1.26, 4.15, 48, 8));
    const pos = cloth.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i);
      pos.setY(i, y + Math.abs(x) * 0.53 * Math.max(0, -y - 1));
      pos.setZ(i, (0.045 + 0.006 * y) * Math.cos(x * 23) + 0.02 * Math.sin(11 * x));
    }
    cloth.computeVertexNormals();
    const bx = side * 2.48;
    add(cloth, mat(side === 1 ? 0x862c2c : 0x18534f), bx, 1.9, -4.1);
    for (const k of [-1, 1]) {
      add(block, gilt, bx + k * 0.568, 2.06, -4.04, 0.022, 3.85, 0.02);
      add(block, brass, bx + k * 0.225, 1.67, -4, 0.036, 0.66, 0.04).rotation.z = k * 0.78;
      add(block, brass, bx + k * 0.225, 1.2, -4, 0.036, 0.66, 0.04).rotation.z = -k * 0.78;
    }
    add(band, gilt, bx, 1.44, -3.99, 0.176, 0.176, 0.176);
    add(flame, brass, bx, 1.44, -3.96, 0.088, 0.134, 0.045);
    if (high)
      for (let j = -1; j <= 1; j++) {
        const z = -1 + j * 2.52;
        for (const sign of [-1, 1])
          for (let row = 0; row < 6; row++)
            add(block, lead, side * 3.89, 0.36 + row * 0.49, z, 0.02, 0.022, 1.28).rotation.x = sign * 0.39;
      }
    for (let j = 0; j < 3; j++) part('body_crenel', side * 2.41, j * 0.25 - 0.59, -3.42, 1.67, 0.29, 1.18);
  }
  add(block, boards, 0, 2.80, -2.73, 2.32, 0.2, 0.25);
  const bell = part('body_bell', 0, 2.08, -2.73, 1.51, 1.51, 1.51);
  const clapper = part('body_clapper', 0, 1.80, -2.73, 1.01, 1.01, 1.01);
  // The usurper takes the empty seat beneath the yoke.
  const chair = new T.Group();
  scene.add(chair);
  const oak = mat(0x6e3825, woodMap),
    velvet = mat(0x761622);
  const rail = (...args) => chair.add(add(...args));
  rail(block, oak, 0, 0.04, -2.15, 1.07, 1.94, 0.174);
  rail(block, velvet, 0, 0.26, -2.04, 0.8, 1.15, 0.07);
  rail(block, oak, 0, -0.42, -1.82, 1.08, 0.15, 0.73);
  rail(block, velvet, 0, -0.32, -1.82, 0.84, 0.09, 0.61);
  for (const side of [-1, 1]) {
    const x = side * 0.512;
    rail(block, oak, x, 0.14, -2.04, 0.122, 2.09, 0.16);
    rail(flame, gilt, x, 1.22, -2.04, 0.081, 0.162, 0.081);
    rail(block, oak, x, -0.54, -1.51, 0.13, 0.77, 0.14);
    rail(block, oak, x, -0.12, -1.76, 0.14, 0.1, 0.63);
    rail(block, gilt, side * 0.416, 0.34, -2, 0.024, 1.27, 0.02);
    rail(flame, brass, x, -0.12, -1.42, 0.087, 0.083, 0.094);
    const arch = add(block, oak, side * 0.26, 1.056, -2.057, 0.62, 0.139, 0.166);
    arch.rotation.z = -side * 0.46;
    chair.add(arch);
  }
  rail(band, gilt, 0, 0.696, -1.975, 0.165, 0.165, 0.165);
  rail(flame, gilt, 0, 0.696, -1.97, 0.094, 0.128, 0.046);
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
    fillet(x, 0.288, z, 0.134);
    fillet(x, 0.021, z, 0.088);
    fillet(x, 0.194, z, 0.116);
    add(cylinder, gilt, x, 0.102, z, 0.035, 0.032, 0.035);
    if (high)
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        add(
          flame,
          i % 3 ? gilt : verdigris,
          x + 0.124 * Math.sin(a),
          0.232,
          z + 0.124 * Math.cos(a),
          0.015,
          0.027,
          0.015,
        );
      }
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
  const goblet = cup(1.525, -0.527),
    kingCup = cup(-0.45, -0.29),
    third = cup(-1.42, -0.35);
  const stream = add(cylinder, wine, -0.45, 0.55, -0.29, 0.008, 0.66, 0.008);
  const jug = new T.Group();
  const spout = add(cylinder, brass, 0, 0.119, 0, 0.038, 0.24, 0.038);
  const belly = add(shape(new T.SphereGeometry(1, 28, 16)), brass, 0, 0.31, 0, 0.129, 0.184, 0.129);
  const lip = add(band, brass, 0, 0, 0, 0.049, 0.049, 0.049);
  lip.rotation.x = Math.PI / 2;
  jug.add(spout, belly, lip);
  const handle = add(shape(new T.TorusGeometry(0.12, 0.016, 10, 42)), gilt, -0.117, 0.306, -0.057);
  handle.rotation.y = -0.45;
  handle.scale.y = 1.09;
  jug.add(handle);
  for (const [y, r] of [
    [0.018, 0.044],
    [0.119, 0.041],
    [0.251, 0.123],
    [0.277, 0.129],
    [0.408, 0.11],
  ])
    jug.add(fillet(0, y, 0, r));
  jug.scale.setScalar(0.81);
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
  if (high) {
    const grapes = [mat(0x481a35), mat(0x582138), mat(0x7b3343)];
    for (const sign of [-1, 1])
      for (let j = 0; j < 23; j++) {
        const a = j * 2.4,
          r = Math.sqrt(j / 22) * 0.11;
        feast.add(
          add(
            belly.geometry,
            grapes[j % 3],
            sign * (0.74 + r * Math.sin(a)),
            0.094 - (0.062 * j) / 22,
            0.24 + 1.38 * r * Math.cos(a),
            0.032,
            0.034,
            0.032,
          ),
        );
      }
  }
  const linen = mat(0x693030);
  add(block, linen, -0.03, 0.004, 0.31, 0.52, 0.01, 1.91);
  for (const dx of [-0.243, 0.18]) add(block, brass, dx, 0.012, 0.31, 0.018, 0.004, 1.91);
  add(block, linen, -0.03, -0.29, 1.28, 0.52, 0.607, 0.024);
  for (const dx of [-0.243, 0.18]) add(block, brass, dx, -0.29, 1.294, 0.018, 0.607, 0.006);
  const crownStart = scene.children.length;
  const crown = shape(new T.CylinderGeometry(0.235, 0.215, 0.123, 24, 1, true));
  add(crown, brass, -0.06, 0.08, -0.56);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      x = -0.06 + 0.225 * Math.cos(a),
      z = -0.56 + 0.225 * Math.sin(a);
    add(flame, i % 2 ? verdigris : mat(0x841f25, null, 0.34), x, 0.082, z, 0.029, 0.047, 0.029);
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
  const halo = new T.SpriteMaterial({
    transparent: true,
    opacity: 0.43,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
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
    [2.13, 0.04, 0.4],
    [2.27, 0.16, 0.28],
    [-1.86, 0.32, 0.47],
    [-1.29, 1.01, 0.36],
    [-1.13, 1.06, 0.24],
    [1.29, 0.95, 0.34],
  ]) {
    add(cylinder, brass, x, 0.015, z, 0.095, 0.03, 0.095);
    add(cylinder, mat(0xffdab1), x, h / 2, z, 0.047, h, 0.047);
    fillet(x, 0.041, z, 0.074);
    add(cylinder, mat(0x402017), x, h + 0.009, z, 0.004, 0.029, 0.004);
    if (high)
      for (let i = 0; i < 5; i++) {
        const a = 1.257 * i + h * 17,
          extent = 0.018 + 0.012 * (1 + Math.sin(a * 3));
        add(
          belly.geometry,
          mat(0xffe6bf),
          x + 0.043 * Math.cos(a),
          h - extent,
          z + 0.043 * Math.sin(a),
          0.008,
          extent + 0.003,
          0.008,
        );
      }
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
  const key = new T.SpotLight(0xffd392, 92, 16, 0.72, 0.48);
  key.position.set(-1.4, 3.74, 0.79);
  key.target.position.set(0, 1.65, -2.7);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(high ? 2048 : 1024);
  key.shadow.radius = 2.25;
  key.shadow.normalBias = 0.006;
  scene.add(key, key.target, new T.HemisphereLight(0xbfdcff, 0x74604c, 0.55));
  const rim = new T.DirectionalLight(0xc6e4ff, 1.84);
  rim.position.set(3, 2, -4);
  scene.add(rim);
  const fill = new T.DirectionalLight(0xffe5bf, 0.94);
  fill.position.set(-2, 2, 4);
  scene.add(fill);
  return {
    scene,
    grip: new T.Vector3(),
    handle: new T.Vector3(),
    stage(cue, seconds) {
      const throne = cue.shot === 'throne';
      const family = cue.shot === 'feast' || cue.shot === 'brothers';
      chair.visible = throne;
      bell.visible = clapper.visible = family;
      third.group.visible = feast.visible = family;
      goblet.group.visible = family || throne;
      goblet.group.position.y =
        cue.id === '1b1-0' ? 0.17 : cue.id === '1b1-1' ? 0.17 * (1 - T.MathUtils.smoothstep(seconds, 0.12, 0.82)) : 0;
      this.grip.copy(goblet.group.position).add(new T.Vector3(0.04, 0.06, 0.009));
      const pouring = cue.id === '1b2-0' || cue.id === '3e2-2';
      const pour = T.MathUtils.smoothstep(seconds, 0.24, 2.58);
      kingCup.group.visible = family || cue.shot === 'wine' || throne;
      kingCup.surface.position.y = pouring ? 0.199 + 0.11 * pour : 0.31;
      kingCup.surface.scale.x = kingCup.surface.scale.z = pouring ? 0.098 + 0.024 * pour : 0.122;
      jug.visible = pouring;
      jug.position.set(-0.45, 0.47 + 0.09 * T.MathUtils.smoothstep(seconds, 2.42, 3.38), -0.29);
      jug.rotation.z = -1.55 + 0.37 * Math.sin(Math.PI * pour);
      const withdraw = T.MathUtils.smoothstep(seconds, 2.58, 3.62);
      jug.position.x += 0.44 * withdraw;
      jug.position.y += 0.068 * withdraw;
      jug.rotation.z -= 1.49 * withdraw;
      this.handle.set(-0.225, 0.307, -0.109).multiplyScalar(0.81).applyQuaternion(jug.quaternion).add(jug.position);
      stream.visible = pouring && seconds > 0.23 && seconds < 2.58;
      stream.position.y = (jug.position.y + kingCup.surface.position.y * 0.73) / 2;
      stream.scale.y = jug.position.y - kingCup.surface.position.y * 0.73;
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

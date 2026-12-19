import { braid } from './braid.js';
import { GroundContacts } from './outcrops.ts';
import { palace } from './props.js';
// The family table in Kingsbell. The bare yoke returns after the flight.
import { hangings } from './standards.js';
import * as T from 'three';
import { highTable } from './table.js';
// Fold a single continuous strip over the table edge. The pattern follows
// the warp across the turn and the folds start below the crown's footprint.
function runner(high) {
  const fabric = document.createElement('canvas');
  fabric.width = 384;
  fabric.height = 1792;
  const ctx = fabric.getContext('2d');
  ctx.fillStyle = '#711f27';
  ctx.fillRect(0, 0, 384, 1792);
  for (const x of [31, 353]) {
    ctx.strokeStyle = '#d6a865';
    ctx.fillStyle = '#b28852';
    for (const t of [-16, 16]) ctx.fillRect(x + t, 0, 2, 1792);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let y = 0; y < 1792; y += 14) ctx.lineTo(x + 10 * Math.sin((y * Math.PI) / 28), y);
    ctx.stroke();
    for (let y = 0; y < 1792; y += 28) {
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#d6a865';
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#9a4540';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 12; i++) {
    const y = i * 140;
    ctx.beginPath();
    ctx.moveTo(98, y);
    ctx.lineTo(192, y + 70);
    ctx.lineTo(286, y);
    ctx.lineTo(192, y - 70);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(192, y, 14, 36, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#d6a865';
  ctx.beginPath();
  ctx.moveTo(121, 1646);
  ctx.bezierCurveTo(159, 1610, 132, 1542, 192, 1542);
  ctx.bezierCurveTo(252, 1542, 225, 1610, 263, 1646);
  ctx.closePath();
  ctx.stroke();
  for (const [y, r] of [
    [1660, 11],
    [1531, 9],
  ]) {
    ctx.beginPath();
    ctx.arc(192, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const y of [1730, 1742]) ctx.fillRect(34, y, 316, 4);
  if (high) {
    ctx.fillStyle = '#ffdfab0d';
    for (let y = 0; y < 1792; y += 4) ctx.fillRect(0, y, 384, 1);
    ctx.fillStyle = '#310d1850';
    for (let x = 0; x < 384; x += 3) ctx.fillRect(x, 0, 1, 1792);
  }
  const map = new T.CanvasTexture(fabric);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = high ? 8 : 2;
  const rows = [
    [-0.636, 0.009],
    [1.241, 0.009],
    [1.264, 0.003],
    [1.28, -0.021],
    [1.283, -0.184],
    [1.285, -0.38],
    [1.284, -0.608],
  ];
  const g = new T.PlaneGeometry(1, 1, 32, rows.length - 1);
  for (const [i, [z, y]] of rows.entries())
    for (let j = 0; j <= 32; j++) {
      const u = j / 32;
      const fold = Math.max(0, -y);
      g.attributes.position.setXYZ(
        33 * i + j,
        -0.03 + 0.52 * (u - 0.5),
        y + fold * 0.021 * Math.cos(u * 13),
        z + fold * 0.039 * Math.sin(u * 34),
      );
      g.attributes.uv.setXY(33 * i + j, u, 1 - (z + 0.636 + fold) / 2.528);
    }
  g.computeVertexNormals();
  return { map, g };
}

export function hall(kit, high = true) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x151a21);
  scene.fog = new T.FogExp2(0x201614, 0.048);
  const panels = [], woven = new Set();
  let drift;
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
    gilt = mat(0xf2be65, null, 0.53);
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
  // Raised mouldings, drawbored timber and the runner hanging past the table.
  for (const x of [-2.16, 2.16])
    for (const z of [-0.33, 0.97]) {
      add(block, boards, x, -0.54, z, 0.19, 0.79, 0.19);
      for (const y of [-0.28, -0.84]) add(block, brass, x, y, z, 0.21, 0.038, 0.21);
    }
  add(block, boards, 0, -0.19, 1.19, 5.02, 0.19, 0.08);
  for (const y of [-0.076, -0.23]) add(block, brass, 0, y, 1.264, 5.1, 0.021, 0.015);
  for (let i = -4; i <= 4; i++) add(block, boards, i * 0.57, -0.09, 0.31, 0.563, 0.18, 1.91);
  const floor = boards.clone();
  materials.set('hall-floor', floor);
  const contacts = new GroundContacts(12, high ? 512 : 256);
  for (const side of [-1, 1]) {
    for (const z of [-0.33, 0.97]) contacts.stamp(side * 2.16, z, 0.25, 0.25, 0, 0.65, true);
    for (const z of [-3.9, -0.8, 2.3]) contacts.stamp(side * 3.88, z, 0.63, 0.63, 0, 0.68, true);
    contacts.stamp(side * 0.95, -2.73, 0.2, 0.21, 0, 0.55, true);
  }
  const contactMap = contacts.bind(floor);
  add(block, floor, 0, -1.015, 0, 12, 0.19, 12);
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
    const moon = new T.PointLight(0x92cfff, 7.3, 5);
    moon.position.set(s * 3.21, 1.61, -1.04);
    scene.add(moon);
  }
  const bellLines=[];
  for (let j = 0; j < 14; j++)
    for (let i = -5; i <= 5; i++)
      part('body_ashlar', (i + (j % 2) * 0.5) * 1.12, j * 0.51 - 1.28, -4.55, 1.14, 0.53, 0.58).rotation.y =
        (i + j) % 2 ? Math.PI : 0;
  for (const side of [-1, 1]) {
    for (const z of [-3.9, -0.8, 2.3]) add(block, boards, side * 3.88, 1.9, z, 0.49, 6, 0.49);
    const x = side * 0.95;
    add(block, boards, x, 0.97, -2.73, 0.145, 3.78, 0.155);
    add(block, boards, x * 0.71, 2.49, -2.73, 0.083, 0.606, 0.13).rotation.z = side * 0.78;
    bellLines.push(add(cylinder, mat(0xbb884d), side * 0.616, 1.495, -2.62, 0.017, 2.5, 0.017));
    part('live_pulley', side * 0.616, 2.74, -2.62, 0.92, 0.9, 0.92).rotation.y = Math.PI / 2;
    {
      const mount = add(cylinder, brass, side * 0.616, 0.235, -2.62, 0.032, 0.066, 0.032);
      mount.rotation.x = Math.PI / 2;
      add(block, boards, side * 0.78, 0.228, -2.69, 0.37, 0.044, 0.124);
    }
    const first = scene.children.length;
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
    panels.push(...scene.children.slice(first));
    if (high)
      for (let j = -1; j <= 1; j++) {
        const z = -1 + j * 2.52;
        for (const sign of [-1, 1])
          for (let row = 0; row < 6; row++)
            add(block, lead, side * 3.89, 0.36 + row * 0.49, z, 0.02, 0.022, 1.28).rotation.x = sign * 0.39;
      }
    for (let j = 0; j < 3; j++) part('body_crenel', side * 2.41, j * 0.25 - 0.59, -3.42, 1.67, 0.29, 1.18);
  }
  add(block, boards, 0, 2.8, -2.73, 2.32, 0.2, 0.25);
  const bell = part('body_bell', 0, 2.08, -2.73, 1.51, 1.51, 1.51);
  const clapper = part('body_clapper', 0, 1.8, -2.73, 1.01, 1.01, 1.01);
  // The usurper takes the empty seat beneath the yoke.
  const vase = new T.Mesh(
    shape(
      new T.LatheGeometry(
        [
          [0, 0],
          [0.066, 0],
          [0.077, 0.024],
          [0.046, 0.037],
          [0.069, 0.11],
          [0.041, 0.155],
          [0.055, 0.175],
          [0.043, 0.183],
          [0.032, 0.16],
        ].map(([r, y]) => new T.Vector2(r, y)),
        24,
      ),
    ),
    brass,
  );
  vase.castShadow = vase.receiveShadow = true;
  const dress = palace(scene, kit.props, vase);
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
  const table = highTable(scene, high, kit.tableware);
  const drip = shape(new T.SphereGeometry(1, 12, 8));
  const cloth = runner(high);
  add(shape(cloth.g), mat(0xffffff, cloth.map), 0, 0, 0);
  const fire = shape(
    new T.LatheGeometry(
      [
        [0, -0.87],
        [0.61, -0.76],
        [0.84, -0.43],
        [0.7, -0.07],
        [0.35, 0.48],
        [0, 1.07],
      ].map(([r, y]) => new T.Vector2(r, y)),
      14,
    ),
  );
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
  if (kit.props?.sconce)
    for (const x of [-0.95, 0.95]) {
      const wick = add(fire, mat(0xffbc60, null, 0, true), x, 1.16, -2.49, 0.014, 0.052, 0.015);
      const light = new T.PointLight(0xffbd66, 0.92, 1.41);
      light.position.set(x, 1.21, -2.42);
      const glint = new T.Sprite(halo);
      glint.position.copy(wick.position);
      scene.add(light, glint);
      candles.push({ light, wick, glint });
    }
  for (const [x, z, h] of [
    [2.13, 0.04, 0.4],
    [2.27, 0.16, 0.28],
    [-1.86, 0.32, 0.47],
    [-1.29, 1.01, 0.36],
    [-1.13, 1.06, 0.24],
    [1.29, 0.95, 0.34],
  ]) {
    const tapered = table.candle(x, z, h);
    if (!tapered) add(cylinder, mat(0xffdab1), x, (h + 0.098) / 2, z, 0.047, h - 0.098, 0.047);
    add(cylinder, mat(0x402017), x, h + 0.009, z, 0.004, 0.029, 0.004);
    if (high && !tapered)
      for (let i = 0; i < 5; i++) {
        const a = 1.257 * i + h * 17,
          extent = 0.018 + 0.012 * (1 + Math.sin(a * 3));
        add(drip, mat(0xffe6bf), x + 0.043 * Math.cos(a), h - extent, z + 0.043 * Math.sin(a), 0.008, extent + 0.003, 0.008);
      }
    const wick = add(fire, mat(0xffba51, null, 0, true), x, h + 0.047, z, 0.021, 0.061, 0.021);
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
    drape(assets, time) {
      if (!assets) return;
      if (bellLines.length && assets.prop_ropeD && assets.prop_ropeN) {
        // Both ends are fastened in the hall. Only the free lines outside swing.
        const yarn=new T.MeshStandardMaterial({map:assets.prop_ropeD,normalMap:assets.prop_ropeN,color:0xdab385,roughness:.88});
        woven.add(yarn);
        for (const line of bellLines.splice(0)) {
          const anchor=line.position.clone();
          const a=anchor.clone(),b=anchor.clone();
          a.y=2.74;b.y=.235;
          braid(scene,yarn,o=>(woven.add(o),o))([a,anchor,b],b);
          line.visible=false;
        }
      }
      drift ??= hangings(scene, panels, assets, o => (woven.add(o), o));
      drift?.(time);
    },
    stage(cue, seconds) {
      const throne = cue.shot === 'throne';
      const family = cue.shot === 'feast' || cue.shot === 'brothers';
      dress(throne, family);
      chair.visible = throne && !kit.props?.throne;
      bell.visible = clapper.visible = family;
      table.stage(cue, seconds, this.grip, this.handle);
    },
    animate(t) {
      candles.forEach(({ light, wick, glint }, i) => {
        const s = Math.sin(t * 5 + i * 2.3) * 0.088 + Math.cos(t * 14 - i * 4) * 0.038;
        glint.scale.setScalar(0.46 + s * 0.4);
        light.intensity = 0.94 + s * 0.12;
        wick.scale.y = 0.057 + s * 0.14;
        wick.rotation.z = s;
      });
    },
    dispose() {
      for (const o of woven) o.dispose();
      contactMap.dispose();
      cloth.map.dispose();
      table.dispose();
      geometry.add(block);
      geometry.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      halo.map.dispose();
      halo.dispose();
      key.dispose();
    },
  };
}

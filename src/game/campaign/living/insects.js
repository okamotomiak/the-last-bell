import * as T from 'three';
const { sin, cos, max, min, PI } = Math,
  ss = T.MathUtils.smoothstep;
const V = (...a) => new T.Vector3(...a),
  url = (n) => '/campaign/living/' + n;
export const info = (n) => fetch(url(n + '.json')).then((r) => r.json());
const tex = new T.TextureLoader();
async function meshset(n, amount) {
  const [pieces, raw, maps] = await Promise.all([
    info(n + 'Model'),
    fetch(url(n + '.bin')).then((r) => r.arrayBuffer()),
    Promise.all(
      Array.from({ length: amount }, (_, i) => (n === 'bee' && i === 1 ? null : tex.loadAsync(url(n + i + '.webp')))),
    ),
  ]);
  // Bee triangles share vertices. The final words are local indices per mesh.
  const indexStart = pieces.reduce((n, d) => n + d.count, 0) * 10;
  const vertices = new Float32Array(raw);
  for (let t of maps) {
    if (!t) continue;
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
  }
  const side = T.DoubleSide;
  function piece(g, d, i) {
    const { name, offset, count } = d,
      part = vertices.subarray(offset * 10, (offset + count) * 10);
    const geo = new T.BufferGeometry();
    for (const [key, start, len] of [
      ['position', 0, 3],
      ['normal', 3, 3],
      ['uv', 6, 2],
    ]) {
      const buf = new Float32Array(count * len);
      for (let j = 0; j < count; j++) for (let a = 0; a < len; a++) buf[j * len + a] = part[j * 10 + start + a];
      geo.setAttribute(key, new T.BufferAttribute(buf, len));
    }
    if (d.indices)
      geo.setIndex(new T.BufferAttribute(new Uint32Array(raw, 4 * (indexStart + d.first), d.indices), 1));
    let m;
    if (n === 'moths') {
      const map = maps[i];
      m = new T.MeshStandardMaterial({
        map,
        emissiveMap: map,
        emissive: 0x8d6142,
        color: i ? 0xffeed2 : 0xf6dfcb,
        roughness: 0.85,
        alphaTest: 0.48,
        side,
      });
    } else if (n === 'bee') {
      const wing = /flügel/i.test(name),
        rear = name.startsWith('Body-back'),
        thorax = name === 'body-front';
      m = new T.MeshStandardMaterial({
        color: wing ? 0xeee9df : rear ? 0xffd279 : thorax ? 0x966132 : 0x23180d,
        side,
        transparent: wing,
        opacity: wing ? 0.47 : 1,
        roughness: wing ? 0.25 : 0.68,
        map: wing ? maps[2] : rear ? maps[0] : null,
        depthWrite: !wing,
      });
      if (name === 'Bee-Head') {
        const color = [];
        for (let j = 0; j < count; j++) {
          const col = new T.Color(part[10 * j + 9] === 5 ? 0x09080b : 0x2f2010);
          color.push(...col.toArray());
        }
        geo.setAttribute('color', new T.Float32BufferAttribute(color, 3));
        m.color.set(0xffffff);
        m.vertexColors = true;
        m.roughness = 0.36;
      }
    } else
      m = new T.MeshStandardMaterial({
        map: maps[0],
        roughness: 0.83,
        alphaTest: 0.36,
        side,
        emissive: 0x272539,
        emissiveMap: maps[0],
      });
    let o = new T.Mesh(geo, m);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
    o.name = name;
    if (n === 'moths') o.userData.orig = part;
    return o;
  }
  return { pieces, piece };
}
export async function moths(group, lantern = false) {
  const [{ piece, pieces }, paths, flaps] = await Promise.all([
    meshset('moths', 2),
    info('mothsPaths'),
    info('wingTracks'),
  ]);
  const all = (
    lantern
      ? [
          [0, 1, 0.247, 0.093, 0.054, 0.72, 3.65],
          [1, 0, 0.084, 0.29, 0.18, 0.86, 3.12],
        ]
      : [
          [0, 1, -1.29, 0.47, 1.016, 0.77, 2.81],
          [1, 0, -1.164, 0.415, 1.075, 0.55, 1.98],
          [2, 1, -1.86, 0.56, 0.32, 1.1, 2.25],
        ]
  ).map(([idx, tex, x, y, z, sc, s]) => {
    const d = pieces.find((p) => p.name === paths[0][idx][0]),
      ob = piece(group, d, tex),
      vert = ob.geometry.attributes.position;
    const points = paths.map((f) => V(...f[idx].slice(1, 4))),
      orig = new T.Box3().setFromPoints(points).getCenter(V());
    const center = V(x, y, z);
    if (lantern) ob.material.emissive.set(0xffcd86);
    ob.scale.setScalar(s);
    ob.frustumCulled = false;
    return (t) => {
      const frame = 148 - Math.abs(148 - ((Math.round(t * 29) + [7, 3, 6][idx]) % 296));
      const p = points[frame].clone().sub(orig).multiplyScalar(sc);
      p.y *= 0.71;
      const drift = V(
        0.017 * cos(t * 7 + idx),
        0.02 * sin(5.4 * t + idx) + 0.012 * cos(t * 11),
        0.013 * sin(t * 5 + idx),
      );
      ob.position.copy(center).add(p).add(drift);
      if (lantern) {
        ob.position.x += 0.083 * sin(t * 5 + idx * 2);
        ob.position.z += 0.106 * cos(t * 5 + idx * 2);
      }
      for (const flame of lantern ? [V()] : [V(-1.29, 0.411, 1.01), V(-1.13, 0.29, 1.06), V(-1.86, 0.532, 0.32)]) {
        const d = ob.position.clone().sub(flame);
        if (d.length() < 0.071) ob.position.copy(flame).add(d.normalize().multiplyScalar(0.071));
      }
      const [, x0, y0, z0, w, qx, qy, qz] = paths[frame][idx];
      ob.quaternion.set(qx, qz, -qy, w);
      const pp = flaps[d.name][frame];
      for (let j = 0; j < vert.count; j++) vert.setXYZ(j, ...pp[ob.userData.orig[j * 10 + 8]]);
      vert.needsUpdate = true;
      ob.geometry.computeVertexNormals();
    };
  });
  return (t, u, scene, take) => {
    if (lantern) {
      const light = take?.ensemble?.lantern;
      group.visible = !!light?.visible;
      if (!group.visible) return;
      light.getWorldPosition(group.position);
    }
    all.forEach((tick) => tick(t));
  };
}
export async function butterfly(group, page = false) {
  const { pieces, piece } = await meshset('blue', 1);
  const root = new T.Group();
  group.add(root);
  const wings = [];
  for (const d of pieces) {
    const o = piece(root, d, 0);
    if (o.name.startsWith('wing')) {
      const sign = o.name[4] === 'L' ? 1 : -1,
        top = o.name.includes('top');
      o.position.set(0.00055 * sign, top ? 0.01055 : 0.00894, top ? -0.00071 : -0.0023);
      o.geometry.translate(...o.position.clone().negate().toArray());
      wings.push({ o, sign, top });
    }
  }
  if (page) {
    const curve = new T.CatmullRomCurve3([
      V(0.44, 0.23, -0.19),
      V(0.14, 0.097, -0.02),
      V(0.012, 0.13, 0.03),
      V(-0.053, 0.052, -0.032),
      V(),
    ]);
    root.scale.setScalar(0.86);
    return (t) => {
      const landing = ss(t, 1.23, 4.51),
        lift = ss(t, 6.13, 7.72),
        flight = 1 - ss(t, 4.16, 4.51) + ss(t, 5.94, 6.21);
      root.position
        .set(-36.56, 2.14, 20.09)
        .add(curve.getPoint(landing))
        .add(V(flight * 0.012 * sin(6 * t) - 0.47 * lift, flight * 0.016 * sin(t * 9) + 0.31 * lift, -0.21 * lift));
      const angle = T.MathUtils.lerp(
        0.66 + 0.32 * sin(4.2 * t),
        0.43 + 0.84 * sin(37 * t + 0.52 * sin(t * 3)),
        flight,
      );
      root.rotation.set(0.14 * flight * cos(t * 4), -0.57 - 1.14 * flight, 0.24 * flight * sin(t * 3), 'YXZ');
      for (const { o, sign, top } of wings) o.rotation.z = sign * (angle + (top ? -0.14 : 0.25));
    };
  }
  let shade,
    ready = false,
    end = V(-0.31, 1.19, -0.78),
    n = new T.Quaternion();
  return (t, u, scene) => {
    if (!ready) {
      scene.updateMatrixWorld(true);
      let parts = [];
      scene.getObjectByName('Thorn')?.traverse((o) => {
        if (o.isMesh && !o.material.transparent) parts.push(o);
      });
      const hit = new T.Raycaster(V(end.x, 1.4, end.z), V(0, -1, 0)).intersectObjects(parts, false)[0];
      if (!hit) {
        root.visible = false;
        return;
      }
      if (hit) {
        const top = (x, z) =>
          new T.Raycaster(V(x, 1.5, z), V(0, -1, 0)).intersectObjects(parts, false)[0]?.point.y ?? 1.1;
        let best = -1;
        for (let i = -4; i <= 4; i++)
          for (let j = -6; j <= 0; j++) {
            const x = -0.31 + i * 0.014,
              z = -0.78 + j * 0.013,
              y = top(x, z),
              w = 0.028;
            const dx = (top(x + w, z) - top(x - w, z)) / (2 * w),
              dz = (top(x, z + w) - top(x, z - w)) / (2 * w);
            let score = y - 0.04 * (dx * dx + dz * dz) - 0.001 * (Math.abs(i) + Math.abs(j));
            if (score > best) {
              best = score;
              end.set(x, y + 0.00035, z);
              n.setFromUnitVectors(V(0, 1, 0), V(-dx, 1, -dz).normalize());
            }
          }
      }
      const g = new T.PlaneGeometry(0.068, 0.053, 24, 24).rotateX(-Math.PI / 2),
        pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = end.x + pos.getX(i) + 0.001,
          z = end.z + pos.getZ(i) - 0.001;
        const y = new T.Raycaster(V(x, 1.44, z), V(0, -1, 0)).intersectObjects(parts, false)[0]?.point.y ?? end.y;
        pos.setXYZ(i, x, y + 0.00024, z);
      }
      shade = new T.Mesh(
        g,
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: { blend: { value: 0 } },
          vertexShader:
            'varying vec2 st; void main(){st=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            'varying vec2 st; uniform float blend;void main(){float a=exp(-22.*dot(st,st)); gl_FragColor=vec4(.023,.011,.005,blend*(.26*a+.53*pow(a,5.)));}',
        }),
      );
      group.add(shade);

      ready = true;
    }
    const a = ss(t, 0.2, 3.05),
      b = 1 - ss(t, 2.43, 3.14);
    shade.material.uniforms.blend.value = ss(t, 2.65, 3.1);
    const path = new T.CatmullRomCurve3([
      V(-0.51, 0.15, 0.01),
      V(-0.13, 0.071, 0.016),
      V(0.044, 0.146, -0.13),
      V(0.137, 0.07, -0.041),
      V(0.038, 0.093, 0.039),
      V(0, 0, 0),
    ]);
    root.position
      .copy(end)
      .add(path.getPoint(a))
      .add(V(0.011 * sin(t * 9) * b, 0.013 * sin(t * 10) * b, 0.009 * cos(6 * t) * b));
    const rest = 0.74 + 0.35 * sin(4.3 * t) + 0.096 * sin(8 * t),
      beat = 0.43 + 0.82 * sin(2 * PI * (6.15 * t + 0.12 * sin(5 * t)));
    const angle = rest + (beat - rest) * b;
    root.rotation.set(
      0.15 * b * cos(4 * t),
      -0.66 + 0.5 * b + 2.17 * (1 - a) - 0.5 * sin(t * 4) * b,
      -0.32 * b * sin(t * 4),
      'YXZ',
    );
    root.quaternion.premultiply(new T.Quaternion().slerp(n, 1 - b));
    for (const { o, sign, top } of wings) o.rotation.z = sign * (angle + (top ? -0.14 : 0.25));
  };
}
function prim(root, g, m, p, scale) {
  const o = new T.Mesh(g, m);
  o.position.copy(p);
  o.scale.fromArray(scale);
  o.receiveShadow = true;
  o.castShadow = true;
  root.add(o);
  return o;
}
function wildflower(scene, point, scale, angle, seed) {
  const g = new T.Group();
  scene.add(g);
  g.position.copy(point);
  g.scale.setScalar(scale);
  g.rotation.set(0.41 + seed * 0.073, angle, 0.12 + sin(seed) * 0.21, 'YXZ');
  const mat = (color, side = T.DoubleSide) => new T.MeshStandardMaterial({ color, side, roughness: 0.92 });
  const orb = new T.SphereGeometry(1, 14, 10),
    stem = mat(0x607032),
    disk = mat(0xd79614);
  const controls = [V(-0.031, -0.41, -0.048), V(0.017, -0.143, 0.01), V(0.008, -0.058, 0.012), V(0, 0, 0)];
  const stemG = new T.TubeGeometry(new T.CatmullRomCurve3(controls), 16, 0.0017, 7, false);
  prim(scene, stemG, stem, point, [1, 1, 1]);
  const colors = [0xfffaf0, 0xf7ebd2, 0xfcf8db, 0xece6d3].map((x) => mat(x)),
    seeds = [0xffbc21, 0xe88514, 0xffdb53, 0xfaba21];
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996,
      geo = new T.PlaneGeometry(1, 1, 6, 12),
      pos = geo.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const u = pos.getY(j) + 0.5,
        x = pos.getX(j),
        z = 0.006 + (0.024 + 0.0047 * sin(i * 33 + seed)) * u;
      pos.setXYZ(
        j,
        x * (0.002 + Math.pow(max(0, sin(PI * u * 0.81)), 0.78) * 0.0065) * (1 - 0.8 * ss(u, 0.91, 1)),
        0.002 * sin(u * 4.3 + i * 0.08) -
          0.006 * u * u +
          0.0029 * x * x +
          0.0011 * cos(x * 15) * u * z +
          0.00045 * cos(3 * x * PI) * u,
        0.0003 * sin(x * 20) + z,
      );
    }
    geo.computeVertexNormals();
    const f = prim(g, geo, colors[i % 4], V(0, (i % 2) * 0.0008, 0), [1, 1, 1]);
    f.rotation.set(0.14 * sin(i * 15), a, 0.18 * sin(i), 'YXZ');
  }
  prim(g, orb, disk, V(0, 0.001, 0), [0.0103, 0.0045, 0.0103]);
  const grains = new T.InstancedMesh(orb, mat(0xffffff), 135);
  grains.castShadow = true;
  g.add(grains);
  for (let i = 0; i < 135; i++) {
    const a = i * 2.39996,
      d = Math.sqrt(i / 135),
      p = V(0.0098 * d * cos(a), 0.001 + 0.0046 * Math.sqrt(1 - d * d), 0.0098 * d * sin(a));
    grains.setMatrixAt(i, new T.Matrix4().makeScale(0.00068, 0.0011, 0.00068).setPosition(p));
    grains.setColorAt(i, new T.Color(seeds[i % 4]));
  }
  return g;
}
export async function bee(group) {
  const { pieces, piece } = await meshset('bee', 3),
    root = new T.Group(),
    wings = [];
  group.add(root);
  root.scale.setScalar(1.42);
  for (const d of pieces) {
    const o = piece(root, d, 0);
    if (/flügel/i.test(d.name)) {
      const sign = d.name.endsWith('.001') ? -1 : 1;
      o.position.set(sign * 0.00156, 0.00612, 0.00342);
      o.geometry.translate(...o.position.clone().negate().toArray());
      wings.push({ o, sign });
    }
  }
  let blooms;
  return (t, u, scene) => {
    if (!blooms) {
      blooms = [
        [-2.451, 0.331, -0.149, 1, 0.17],
        [-2.377, 0.321, -0.188, 0.88, -0.17],
        [-2.532, 0.299, -0.219, 1.04, 0.35],
        [-2.327, 0.355, -0.285, 0.79, -0.26],
      ].map(([x, y, z, s, h], i) => wildflower(group, V(x, y, z), s, h, i));
    }
    blooms.forEach((b, j) => {
      b.rotation.z = 0.11 + 0.042 * sin(j * 9 + t * 2.75);
      b.rotation.x = 0.45 + 0.044 * cos(t * 3.2 + j);
    });
    const before = 1 - ss(t, 0.04, 1.42),
      a = ss(t, 2.54, 3.99),
      flight = 1 - ss(t, 1.19, 1.48) + ss(t, 2.49, 2.89) - ss(t, 3.75, 4.04);
    const x = sin(t * 4.08),
      z = cos(t * 5.34),
      hover = sin(t * 31) * 0.0021 + sin(t * 11) * 0.004;
    const p = (b) =>
      V(-0.0042, 0.00624, -0.0005).multiplyScalar(b.scale.x).applyQuaternion(b.quaternion).add(b.position);
    root.position
      .copy(p(blooms[0]))
      .lerp(p(blooms[1]), a)
      .add(
        V(
          -0.13 * before + flight * 0.012 * x,
          0.058 * before + 0.054 * sin(a * PI) + flight * hover,
          0.027 * before + 0.021 * sin(a * PI) + flight * 0.006 * z,
        ),
      );
    root.rotation.set(
      0.24 * (1 - flight) + 0.061 * cos(16 * t),
      1.49 + 0.29 * x - 0.42 * flight,
      0.11 * sin(t * 4.14),
      'YXZ',
    );
    for (const { o, sign } of wings) {
      o.rotation.set(
        -0.09,
        -sign * (0.14 + 0.48 * flight),
        -sign * (0.67 + flight * (0.21 + 0.51 * sin(t * 50))),
        'YXZ',
      );
      o.material.opacity = 0.51 - 0.3 * flight;
    }
  };
}

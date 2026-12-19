import * as T from 'three';
import { contacts } from './contacts.js';
const V = (...a) => new T.Vector3(...a);
const { sin, cos, PI, sqrt, abs } = Math;
function hash(i) {
  const v = Math.sin(i * 17.177 + 1.13) * 345612.43;
  return v - Math.floor(v);
}
export function impact(root, scene, ensemble, k) {
  const sprites = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.245, metalness: 0.14 }),
    1100,
  );
  const beads = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshBasicMaterial({ color: 0xe2f7ff, transparent: true, opacity: 0.62, depthWrite: false }),
    1150,
  );
  sprites.frustumCulled = beads.frustumCulled = false;
  root.add(sprites, beads);
  const matrix = new T.Object3D(),
    c = new T.Color(),
    up = V(0, 1, 0);
  function bead(q, w, h = w, vel = up, brightness = 1, earth = false) {
    const o = earth ? sprites : beads;
    if (o.count >= 1000) return;
    matrix.position.copy(q);
    matrix.scale.set(w, h, w);
    matrix.quaternion.setFromUnitVectors(up, vel.clone().normalize());
    matrix.updateMatrix();
    o.setMatrixAt(o.count, matrix.matrix);
    c.setRGB(...(earth ? [0.095, 0.055, 0.034] : [0.66, 0.78, 0.87])).multiplyScalar(brightness);
    o.setColorAt(o.count++, c);
  }
  const waves = [];
  for (let j = 0; j < 45; j++) {
    const m = new T.Mesh(
      new T.RingGeometry(0.905, 1, 60),
      new T.MeshBasicMaterial({ color: 0xddeafa, transparent: true, opacity: 0.4, depthWrite: false }),
    );
    const G = m.geometry.attributes.position;
    for (let n = 0; n < G.count; n++) {
      let a = Math.atan2(G.getY(n), G.getX(n)),
        r = 1 + 0.043 * Math.cos(7 * a + j) + 0.024 * Math.sin(11 * a + j * 0.56);
      G.setXY(n, G.getX(n) * r, G.getY(n) * r);
    }
    m.rotation.x = -PI / 2;
    waves.push(m);
    root.add(m);
  }
  let active = 0;
  function ring(x, z, t, range, amount, h = 0.007) {
    if (active === waves.length || t < 0 || t > 0.81) return;
    const o = waves[active++];
    o.position.set(x, h, z);
    o.visible = true;
    o.scale.setScalar(range * (0.087 + Math.pow(t, 0.75)));
    o.material.opacity = 0.52 * amount * (1 - t / 0.81) ** 1.8;
  }
  function ball(x, z, age, force, j, earth = false, y = 0.014) {
    const a = hash(j) * 6.28,
      sp = (0.31 + hash(j + 5) * 0.87) * force,
      vy = force * (0.72 + 1.69 * hash(j + 3));
    const h = y + age * vy - 4.905 * age * age;
    if (age < 0 || h < y * 0.45) return;
    const dx = cos(a) * sp,
      dz = sin(a) * sp;
    bead(
      V(x + dx * age, h, z + dz * age),
      (0.004 + 0.006 * hash(j + 1)) * force,
      (0.004 + 0.012 * hash(j + 7)) * force,
      V(dx, vy - 9.81 * age, dz),
      0.51 + hash(j + 6) * 0.64,
      earth,
    );
  }
  const pipes = [];
  if (['house', 'ash', 'tam'].includes(k)) {
    const house = scene.children.find((o) => o.userData.model === 'town_house');
    if (house) {
      let vert = house.geometry.attributes.position;
      for (let h = 0; h < 14; h++) {
        const contact = V(-2.94, 9, -1.9 - h * 0.14);
        for (let i = 0; i < vert.count; i++) {
          const v = V().fromBufferAttribute(vert, i).applyMatrix4(house.matrixWorld);
          if (v.x < -2.98 && v.y > 1.5 && v.y < contact.y && abs(v.z - contact.z) < 0.17) contact.copy(v);
        }
        if (contact.y !== 9) {
          contact.z = -1.9 - h * 0.14;
          pipes.push(contact);
        }
      }
    }
    for (let i = 0; i < 12; i++) pipes.push(V(-1.91 + i * 0.216, 2.19, -0.76));
  }
  if (['keep', 'toll', 'tower'].includes(k))
    for (let i = 0; i < 22; i++)
      pipes.push(V((i - 10.5) * 0.153, k === 'keep' ? 2.987 : 2.87, k === 'keep' ? -0.801 : -0.81));
  const dripEvents = [];
  for (const [key, p] of Object.entries(ensemble.cast)) {
    if (!p?.performanceRig || !p.visible || k === 'track' || k === 'toll' || k === 'keep') continue;
    const { mesh } = p.performanceRig,
      attr = mesh.geometry.attributes.position;
    for (const side of [-1, 1])
      for (const high of [false, true]) {
        if (high && !['Tam', 'Hedda', 'Varen', 'Brannoc', 'Sentry'].includes(key)) continue;
        let max = -999,
          vx = -1;
        for (let i = 0; i < attr.count; i++) {
          const x = attr.getX(i) * side,
            y = attr.getY(i),
            z = attr.getZ(i);
          const ymin = high ? (key === 'Tam' ? 0.943 : key === 'Sentry' ? 0.918 : 0.902) : 0.687,
            ymax = high ? 0.991 : 0.802;
          if (y < ymin || y > ymax || z < -0.022) continue;
          const score =
            high && key === 'Sentry'
              ? z * 1.42 + x * 0.43 - (y - ymin) * 0.27
              : x * 0.86 + z * 0.82 - (y - ymin) * 0.45;
          if (score > max) {
            vx = i;
            max = score;
          }
        }
        if (vx === -1) continue;
        for (let i = 0; i < 4; i++)
          dripEvents.push({
            mesh,
            vx,
            when: i * (key === 'Sentry' ? 0.77 : 1.49) + hash(vx + 92 * i) * (key === 'Sentry' ? 0.55 : 1.26),
            high,
          });
      }
  }
  const track = contacts(ensemble);
  return (i, t, progress) => {
    sprites.count = beads.count = 0;
    active = 0;
    waves.forEach((x) => (x.visible = false));
    for (let [f, x, z, w] of track(i)) {
      const t = (i - f) / 24;
      if (t < 0 || t > 1.06) continue;
      for (let a = 0; a < 46; a++) {
        const j = f * 144 + a;
        ball(
          x + 0.14 * (hash(j + 13) - 0.5),
          z + 0.1 * (hash(j + 17) - 0.5),
          t - 0.024 * hash(j + 15),
          w * 0.92,
          j,
          a % 4 !== 0,
        );
      }
      ring(x, z, t, 0.48, 0.49);
      ring(x, z, t - 0.082, 0.42, 0.25);
    }
    for (let n = 0; n < pipes.length; n++) {
      const p = pipes[n],
        dur = sqrt(p.y / 4.905),
        pulse = 0.19 + 0.51 * hash(n + 123),
        phase = (t + hash(n) * 7.41) % pulse;
      for (let a = phase; a <= dur + 0.23; a += pulse) {
        if (a < dur) {
          const y = p.y - 4.905 * a * a;
          bead(V(p.x + 0.13 * a * a, y, p.z + 0.11 * a), 0.0033, 0.009 + 0.054 * a, up, 1.16);
          if (n % 4 === 0) bead(V(p.x + 0.13 * a * a + 0.003, y + 0.041, p.z + 0.11 * a), 0.0025, 0.006 + 0.032 * a);
        } else {
          const x = p.x + 0.13 * dur * dur,
            z = p.z + 0.11 * dur;
          ring(x, z, a - dur, 0.14, 0.31);
          for (let j = 0; j < 6; j++) ball(x, z, a - dur, 0.432, n * 71 + j);
        }
      }
    }
    for (const d of dripEvents) {
      let a = t - d.when;
      if (a < -0.28 || a > 0.62) continue;
      if (!d.q || a < 0) {
        d.mesh.skeleton.update();
        d.q = d.mesh.getVertexPosition(d.vx, V()).applyMatrix4(d.mesh.matrixWorld);
      }
      const w = d.high ? 0.0024 : 0.003;
      if (a < 0) {
        bead(d.q.clone().add(V(0, -w, 0)), w * (1 + a / 0.28), w * (1 + a / 0.28) * 1.57, up, 1.52);
        continue;
      }
      const pt = d.q.clone().add(V(0.127 * a, -4.905 * a * a, 0.066 * a));
      if (pt.y < 0) continue;
      bead(pt, w, w * (1.8 + 22 * a), V(0.05, -1, 0.06), 1.57);
      if (a > 0.086) bead(pt.add(V(-0.005, 0.069, 0)), w * 0.69, w * 1.57, up, 1.2);
    }
    if (k === 'bog') {
      // Match the eased wall travel, including shorter voice and silent cuts.
      for (let n = 0; n < 32; n++) {
        let x = (hash(n) - 0.5) * 3.27,
          z = -1.59 + hash(n + 89) * 0.125;
        let age = (progress - (0.12 + hash(n + 52) * 0.63)) * 4.75;
        ring(x, z, age, 0.236, 0.21);
        for (let j = 0; j < 11; j++) ball(x, z, age, 0.62, n * 35 + j, true);
      }
    }
    for (const o of [sprites, beads]) {
      o.instanceMatrix.needsUpdate = true;
      if (o.instanceColor) o.instanceColor.needsUpdate = true;
    }
  };
}

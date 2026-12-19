import * as T from 'three';
import { ford, road, rng } from './land.js';

export function wildflowers(parent, props, h, low, wins) {
  const random = rng(9123),
    fields = {},
    wind = { value: 0 },
    near = new T.Group();
  parent.add(near);
  const scales = { daisy: 0.226, thistle: 0.0022, foxglove: 0.61, grasses: 0.415, fern: 0.034, cattail: 0.56 };
  function patch(key, x, z, r, count, edge = false) {
    const plant = props[key];
    if (!plant) return;
    const batch = (fields[key] ??= []);
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2,
        rad = r * Math.sqrt(random());
      const a = x + Math.cos(angle) * rad,
        b = z + Math.sin(angle) * rad,
        y = h(a, b);
      const size = scales[key] * (0.68 + random() * 0.65),
        yaw = random() * 6.28;
      if (
        (a > -32 && a < -26.6 && b > 8.55 && b < 9.64) ||
        (a > -42 && a < -35 && b > 21.34 && b < 22.48) ||
        (low && i % 2) ||
        y < -0.135 ||
        (!edge && y < 0.14) ||
        road(a, b) < 0.61
      )
        continue;
      if (key === 'cattail' && y > 0.32) continue;
      if (Math.abs(h(a + 0.12, b) - y) > 0.16 || Math.abs(h(a, b + 0.12) - y) > 0.16) continue;
      const o = new T.Object3D();
      o.position.set(a, y - 0.026, b);
      o.rotation.set((random() - 0.5) * 0.15, yaw, (random() - 0.5) * 0.23);
      o.scale.setScalar(size);
      o.updateMatrix();
      // The older grass model includes scattered satellites outside its pivot.
      // Retain it along the river but let the new meadow follow the cart road.
      if (key === 'grasses' && !edge) continue;
      batch.push(o.matrix);
    }
  }
  // Broken drifts under the cloister wall and along the edge of the fields.
  for (const [x, z, r] of [
    [-39.95, 20.58, 0.63],
    [-38, 20.67, 0.47],
    [-37.52, 21.23, 0.48],
    [-35.21, 20.65, 0.57],
    [-36.56, 21.05, 0.4],
    [-36.29, 18.23, 0.71],
    [-18.86, 15.84, 0.59],
    [-26.15, 14.1, 1.24],
    [-32.49, 8.05, 0.56],
    [-33.72, 9.01, 0.47],
    [-29.25, 8.04, 0.46],
    [-30.4, 10.44, 0.45],
    [-30.13, 7.52, 0.42],
    [-30.78, 7.95, 0.38],
    [-32.62, 9.72, 0.45],
    [-28.41, 10.44, 0.44],
    [-31.85, 10.15, 0.41],
    [-29.33, 10.38, 0.43],
    [-6.71, 21.62, 1.2],
    [-3.31, 23.66, 0.71],
  ]) {
    const burned = wins >= 3 && z < 12 && x < -26;
    patch('grasses', x, z, r, 5);
    patch('daisy', x, z, r, burned ? 4 : 14);
    if (!burned || z > 9.5) patch(x < -34 ? 'foxglove' : 'thistle', x - 0.09, z, r * 0.84, 5);
  }
  for (const [x, z] of [
    [-40, 21],
    [-35, 18.8],
    [-20.41, 16.45],
    [-30.71, 8.04],
    [-34.6, 8.62],
    [-32.45, ford(-35) - 6.7],
    [-37.92, ford(-35) + 5.16],
  ]) {
    patch('fern', x, z, 0.71, 4);
    patch('thistle', x + 0.29, z + 0.21, 0.41, 3);
  }
  for (let x = -42; x < -29; x += 0.38) {
    if (Math.abs(x + 35) < 0.92) continue;
    for (const sign of [-1, 1]) {
      let z = ford(x);
      for (let i = 0; i < 70 && h(x, z) < 0.09; i++) z += sign * 0.1;
      patch('cattail', x, z, 0.3, 4, true);
      patch('grasses', x, z + 0.29 * sign, 0.37, 2, true);
      if (random() < 0.32) patch('fern', x, z + 0.58 * sign, 0.41, 2);
    }
  }
  const materials = new Set();
  for (const [key, items] of Object.entries(fields)) {
    if (!items.length) continue;
    const source = props[key];
    source.updateWorldMatrix(true, true);
    const groups = new Map();
    for (const mat of items) {
      const z = mat.elements[14];
      const site = z < 3 ? 'ford' : z < 12 ? 'road' : mat.elements[12] < -34 ? 'abbey' : 'village';
      if (!groups.has(site)) groups.set(site, []);
      const tint = new T.Color().setRGB(0.86 + random() * 0.23, 0.88 + random() * 0.21, 0.78 + random() * 0.22);
      groups.get(site).push({ mat, tint });
    }
    source.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material.clone();
      materials.add(m);
      m.side = T.DoubleSide;
      m.roughness = 0.92;
      m.metalness = 0;
      // Petals and leaves can be different quantized meshes. Bend them
      // together relative to the same root, after the instance transform.
      const origin = new T.Vector3().applyMatrix4(o.matrixWorld.clone().invert());
      m.onBeforeCompile = (shader) => {
        shader.uniforms.breeze = wind;
        shader.uniforms.plantRoot = { value: origin };
        const project = T.ShaderChunk.project_vertex.replace(
          'mvPosition = instanceMatrix * mvPosition;',
          `mvPosition = instanceMatrix * mvPosition;
           vec3 stem = (instanceMatrix * vec4(plantRoot, 1.0)).xyz;
           float phase = stem.x * 1.27 + stem.z * 0.75;
           mvPosition.x += sin(phase + breeze * 1.84) * 0.054 * max(0.0, mvPosition.y - stem.y);`,
        );
        shader.vertexShader =
          'uniform float breeze; uniform vec3 plantRoot;\n' +
          shader.vertexShader.replace('#include <project_vertex>', project);
      };
      // Keep distant meadows outside the frustum during close-ups.
      for (const group of groups.values()) {
        const mesh = new T.InstancedMesh(o.geometry, m, group.length);
        mesh.name = key;
        mesh.receiveShadow = true;
        group.forEach((item, i) => {
          mesh.setMatrixAt(i, item.mat.clone().multiply(o.matrixWorld));
          mesh.setColorAt(i, item.tint);
        });
        near.add(mesh);
      }
    });
  }
  return {
    tick(t, camera) {
      wind.value = t;
      near.visible = camera.position.y < 26;
    },
    dispose() {
      for (const o of near.children) o.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

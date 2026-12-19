import * as T from 'three';
import { windGLSL } from './wind.js';

const { sin, cos, PI } = Math;
// Heights and spread of the nine rendered tufts. Keep the bottom edges
// rooted and plant a second angled plane for the low travelling camera.
const tufts = [
  [0.2049, 0.4377, 2],
  [0.3246, 0.2613, 2],
  [0.3668, 0.2762, 2],
  [0.1094, 0.163, 1],
  [0.1518, 0.1673, 1],
  [1.2246, 0.6194, 0],
  [0.9912, 0.5604, 0],
  [0.8191, 0.7248, 0],
  [0.0772, 0.1573, 1],
];

export function verges(map, grass, mud) {
  const root = new T.Group(),
    ht = map.hm.h,
    clock = { value: 0 };
  root.name = "Tam's road";
  let seed = 1011;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const dummy = new T.Object3D();
  const mat = new T.MeshBasicMaterial({ map: grass, color: 0xeed88a, side: T.DoubleSide, alphaTest: 0.37 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.gust = clock;
    s.vertexShader =
      'uniform float gust; varying float warmth;\n' +
      windGLSL +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    vec3 place=instanceMatrix[3].xyz;
    float f=clamp(position.y*2.7,0.,1.);
    float wave=filmGust(place.x+31.+.32*(place.z-9.38),gust);
    warmth=.52+.82*f+.08*wave;
    vec3 motion=vec3(.12+.5*wave,-.04*wave,.07*wave);
    transformed+=(motion*mat3(instanceMatrix))*position.y*f;`,
      );
    s.fragmentShader =
      'varying float warmth;\n' +
      s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb*=warmth;');
  };
  for (const [a, [width, height, which]] of tufts.entries()) {
    const geo = new T.PlaneGeometry(width, height, 1, 4).translate(0, height / 2, 0);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, ((a % 3) + 0.005 + uv.getX(i) * 0.99) / 3, (2 - Math.floor(a / 3) + 0.005 + uv.getY(i) * 0.99) / 3);
    const amount = which === 0 ? 41 : 93,
      mesh = new T.InstancedMesh(geo, mat, amount * (map.low ? 1 : 2));
    for (let i = 0; i < amount; i++) {
      let x = -33.6 + rand() * 6,
        z = rand() < 0.57 ? 9.79 + 0.54 * rand() : 8.42 + 0.26 * rand();
      if (x < -30.75 && x > -31.58) x += 1.48;
      dummy.position.set(x, ht(x, z) - 0.012, z);
      dummy.rotation.y = rand() * 6.28;
      dummy.scale.setScalar((0.37 + 0.66 * rand()) * (which === 0 ? 0.38 : which === 1 ? 1 : 0.6));
      const tint = new T.Color().setScalar(0.54 + rand() * 0.64);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint);
      if (!map.low) {
        dummy.rotation.y += 1.41;
        dummy.scale.multiplyScalar(0.88);
        dummy.updateMatrix();
        mesh.setMatrixAt(i + amount, dummy.matrix);
        mesh.setColorAt(i + amount, tint);
      }
    }
    root.add(mesh);
  }
  for (const side of [-1, 1]) {
    const geo = new T.PlaneGeometry(0.34, 4.32, 8, 55);
    const pos = geo.attributes.position,
      uv = geo.attributes.uv,
      cols = [];
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getY(i) + 9.5,
        x = -31.09 + 0.32 * side + pos.getX(i) + 0.028 * sin(z * 4 + 0.2 * side);
      pos.setXYZ(i, x, ht(x, z) + 0.012, z);
      const w = sin(PI * uv.getX(i)) * sin(PI * uv.getY(i));
      cols.push(1, 1, 1, Math.pow(Math.max(0, w), 1.12) * (0.78 + 0.18 * cos(z * 6 + side)));
      uv.setXY(i, uv.getX(i) * 0.41, uv.getY(i) * 3);
    }
    mud.wrapT = T.RepeatWrapping;
    geo.setAttribute('color', new T.Float32BufferAttribute(cols, 4));
    geo.computeVertexNormals();
    const m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        map: mud,
        side: T.DoubleSide,
        vertexColors: true,
        roughness: 0.5,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    m.receiveShadow = true;
    root.add(m);
  }

  return {
    enable(on) {
      if (on && !root.parent) map.scene.add(root);
      if (!on) root.removeFromParent();
    },
    tick(t) {
      clock.value = t;
    },
    dispose() {
      root.removeFromParent();
      for (const child of root.children) {
        child.geometry.dispose();
        if (child.isInstancedMesh) child.dispose();
        if (child.material !== mat) child.material.dispose();
      }
      mat.dispose();
    },
  };
}

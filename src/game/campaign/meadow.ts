// Individual tapered blades with a fixed root and a moving shoulder and tip.
// Rows measure height, reach / height and bend at half height. Columns
// hold the 15th, median and 85th percentiles measured by meadow.py.
import * as T from 'three';
import { windGLSL } from './wind.js';
import { hash } from '../../sim/math.ts';
import { mirrored } from '../view/yardLod.ts';

const habits = {
  lawn: [
    [0.036, 0.056, 0.082],
    [0.952, 1.801, 2.936],
    [0.335, 0.501, 0.651],
  ],
  meadow: [
    [0.036, 0.059, 0.094],
    [0.505, 0.936, 1.72],
    [0.298, 0.385, 0.537],
  ],
  bank: [
    [0.059, 0.11, 0.161],
    [0.27, 0.546, 1.348],
    [0.352, 0.577, 0.675],
  ],
  dry: [
    [0.061, 0.117, 0.248],
    [0.223, 0.521, 1.408],
    [0.326, 0.544, 0.805],
  ],
};
export type Grass = keyof typeof habits;
export interface Tuft {
  x: number;
  y: number;
  z: number;
  // A blade's neighbours need to sit on the same slope.
  dx: number;
  dz: number;
  height: number;
  tint: number;
  kind: Grass;
}

/** Beyond this a blade is thinner than a pixel. Fewer are drawn there, and wider by as much, so that they cover the same ground. */
const FULL = 12, FEWEST = 0.3;
/** What part of its blades a clump keeps this far away. */
export const kept = (away: number) => Math.min(1, Math.max(FEWEST, FULL / Math.max(away, 0.01)));

function blades(kind: Grass, high: boolean) {
  const p: number[] = [],
    color: number[] = [],
    n: number[] = [],
    indices: number[] = [],
    flex: number[] = [],
    // half the width at each corner, to either side
    side: number[] = [],
    // where in the index each blade ends
    ends: number[] = [];
  let seed = Object.keys(habits).indexOf(kind) * 1000;
  const next = () => hash(++seed, 903);
  const sample = (q: number[]) => {
    const v = next() * 2;
    return v < 1 ? T.MathUtils.lerp(q[0], q[1], v) : T.MathUtils.lerp(q[1], q[2], v - 1);
  };
  const [height, lean, bend] = habits[kind];
  const count = high ? 45 : 18;
  for (let i = 0; i < count; i++) {
    const a = next() * Math.PI * 2,
      r = Math.sqrt(next()) * 0.201;
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    const b = a + next() * 2.8 - 1.4,
      dx = Math.cos(b),
      dz = Math.sin(b);
    const stalk = i === 0 && (kind === 'dry' || kind === 'bank');
    const h = stalk ? 0.328 : sample(height) * (kind === 'meadow' ? 2.48 : kind === 'lawn' ? 1.2 : 1.46);
    const length = stalk ? 0.05 : Math.min(0.176, h * sample(lean) * 0.85);
    const w = (stalk ? 0.0022 : 0.0029 + next() * 0.0036) * (high ? 1 : 1.32);
    const brightness = 0.49 + next() * 0.75;
    const root = p.length / 3;
    const push = (t: number, d: number, s: number, offset: number, lum: number) => {
      p.push(x + dx * d - dz * s, t * h + offset, z + dz * d + dx * s);
      const tilt = 0.22 + 0.64 * t;
      n.push(dx * tilt, Math.sqrt(1 - tilt * tilt), dz * tilt);
      const glow = lum * brightness;
      color.push(glow * (0.53 + t * 0.74), glow, glow * (1.19 - t * 0.36));
      flex.push(t * t * Math.min(h * 6, 1.22));
      // the tip of a second shoot leans that far, it is not that wide
      side.push(Math.abs(s) > 0.02 ? 0 : s);
    };
    const middle = length * sample(bend);
    push(0, 0, -w, -0.019, 0.085);
    push(0, 0, w, -0.019, 0.085);
    push(0.5, middle, -w * 0.68, 0, 0.71);
    push(0.5, middle, w * 0.68, 0, 0.71);
    push(1, length, 0, 0, 1.72);
    indices.push(root, root + 1, root + 2, root + 2, root + 1, root + 3, root + 2, root + 3, root + 4);
    if (high && !stalk) {
      // Smaller second shoots fill in the roots without thickening the tips.
      push(0, 0, -w * 0.9, -0.011, 0.09);
      push(0, 0, w * 0.9, -0.011, 0.09);
      push(0.62, length * 0.54, (i % 2 ? -1 : 1) * h * 0.55, 0, 1.13);
      indices.push(root + 5, root + 6, root + 7);
    }
    if (stalk) {
      for (let j = 0; j < 5; j++) {
        const k = p.length / 3,
          t = 0.81 + 0.038 * j;
        const reach = middle + (length - middle) * (t - 0.5) * 2;
        push(t, reach, -0.003, 0, 1.44);
        push(t, reach, 0.003, 0, 1.42);
        push(t + 0.064, reach + 0.01, j % 2 ? 0.012 : -0.012, 0, 2);
        indices.push(k, k + 1, k + 2);
      }
    }
    ends.push(indices.length);
  }
  const g = new T.BufferGeometry();
  for (const [k, a] of Object.entries({ position: p, color, normal: n, flex, side }))
    g.setAttribute(k, new T.Float32BufferAttribute(a, k === 'flex' || k === 'side' ? 1 : 3));
  g.setIndex(indices);
  g.userData.ends = ends;
  return g;
}

export function meadow(parent: T.Object3D, plants: Tuft[], high: boolean, range: number, fieldWind = false) {
  const time = { value: 0 };
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.meadowTime = time;
    shader.uniforms.meadowRange = { value: range };
    shader.vertexShader =
      windGLSL +
      'attribute float flex, side; uniform float meadowTime, meadowRange;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     vec3 root=instanceMatrix[3].xyz;
     float breeze=dot(root.xz,vec2(1.54,.81))-meadowTime*2.;
     float wave=.62*sin(breeze)+.24*sin(breeze*2.2+root.z*2.)+.14*sin(root.x*6.+meadowTime*4.4);
     float inField=${fieldWind ? '1.' : '0.'}*(1.-smoothstep(3.,7.,distance(root.xz,vec2(-31.,9.38))));
     wave=mix(wave,filmGust(root.x+31.+.32*(root.z-9.38),meadowTime)-.4,inField);
     float farFade=smoothstep(.57,1.,distance(cameraPosition,root)/meadowRange);
     vec2 drift=vec2(.037,.012)*(wave+.27)*flex;
     // Those that are left stand in for the rest.
     transformed.xz+=normalize(vec2(-normal.z,normal.x)+1e-6)*side*(1./clamp(${FULL.toFixed(1)}/distance(cameraPosition,root),${FEWEST},1.)-1.);
     // Invert the yaw so each blade bends with the same passing gust.
     transformed.xz+=vec2(dot(instanceMatrix[0].xz,drift),dot(instanceMatrix[2].xz,drift));
     transformed.y=mix(transformed.y,-.1,farFade);
   `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
    );
  };
  const groups = new Map<string, Tuft[]>();
  for (const t of plants) {
    const key = t.kind + ':' + Math.floor(t.x / 8) + ':' + Math.floor(t.z / 8);
    const cell = groups.get(key);
    if (cell) cell.push(t);
    else groups.set(key, [t]);
  }
  const models = new Map<Grass, T.BufferGeometry>();
  const batches: T.InstancedMesh[] = [];
  const beds: { mesh: T.InstancedMesh; list: Tuft[]; gone: Uint8Array }[] = [];
  const m = new T.Matrix4(),
    eye = new T.Vector3(),
    c = new T.Color();
  for (const list of groups.values()) {
    const kind = list[0].kind;
    let model = models.get(kind);
    if (!model) {
      model = blades(kind, high);
      models.set(kind, model);
    }
    const mesh = new T.InstancedMesh(model, mat, list.length);
    mesh.name = 'Grass ' + kind;
    mesh.raycast = () => {};
    mesh.receiveShadow = true;
    list.forEach((t, i) => {
      m.makeRotationY(hash(t.x, t.z) * Math.PI * 2);
      const a = m.elements;
      a[1] = a[0] * t.dx + a[2] * t.dz;
      a[9] = a[8] * t.dx + a[10] * t.dz;
      a[5] = t.height;
      m.setPosition(t.x, t.y - 0.006, t.z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(t.tint).multiplyScalar(0.74 + 0.55 * hash(t.z, t.x)));
    });
    mesh.computeBoundingSphere();
    mesh.onBeforeRender = (_, __, camera, g) => {
      const { center, radius } = mesh.boundingSphere!, ends = g.userData.ends as number[];
      const some = kept(eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(center) - radius) * (mirrored(camera) ? 0.5 : 1);
      g.setDrawRange(0, ends[Math.ceil(some * ends.length) - 1]);
    };
    mesh.onAfterRender = (_, __, ___, g) => g.setDrawRange(0, Infinity);
    parent.add(mesh);
    batches.push(mesh);
    beds.push({ mesh, list, gone: new Uint8Array(list.length) });
  }
  return {
    tick(seconds: number, cam: T.Vector3) {
      time.value = seconds;
      for (const b of batches) {
        const s = b.boundingSphere!;
        b.visible = s.center.distanceToSquared(cam) < (range + s.radius) ** 2;
      }
    },
    /** Nothing grows in these: middle, radius, middle. The rest stands again. */
    clear(holes: readonly (readonly [number, number, number])[]) {
      for (const { mesh, list, gone } of beds) {
        const s = mesh.boundingSphere!,
          near = holes.filter(([x, r, z]) => Math.hypot(x - s.center.x, z - s.center.z) < s.radius + r);
        let changed = false;
        list.forEach((t, i) => {
          const now = +near.some(([x, r, z]) => (t.x - x) ** 2 + (t.z - z) ** 2 < r * r);
          if (now === gone[i]) return;
          gone[i] = now;
          changed = true;
          mesh.getMatrixAt(i, m);
          // deep enough that not even an open pit shows it
          m.elements[5] = now ? 0 : t.height;
          m.elements[13] = t.y - (now ? 3 : 0.006);
          mesh.setMatrixAt(i, m);
        });
        if (changed) mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const b of batches) {
        b.removeFromParent();
        b.dispose();
      }
      for (const model of models.values()) model.dispose();
      mat.dispose();
    },
  };
}

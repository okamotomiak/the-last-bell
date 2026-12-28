// A common tree is 6.7 units tall before the map or yard scales it.
// Boughs are fixed in the crown, including when the camera circles overhead.
import * as T from 'three';
import { hash } from '../../sim/math.ts';

const { sin, cos, PI } = Math;
const tau = PI * 2;
type Habit = 'fir' | 'spruce' | 'broadleaf';

function tree(habit: Habit, high: boolean, distant = false) {
  const leafy = habit === 'broadleaf',
    narrow = habit === 'spruce';
  const positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    flex: number[] = [],
    indices: number[] = [];
  let seed = 0;
  const random = () => hash(++seed, leafy ? 900 : narrow ? 71 : 37);
  const wood = new T.Color(leafy ? 0xc0a78d : 0xa48163);
  const leaf = new T.Color(leafy ? 0xb5d4ac : narrow ? 0xa6caca : 0xc2dbb1);
  function vertex(p: T.Vector3, normal: T.Vector3, tile: number, u: number, v: number, c: T.Color, light: number, spring = 0) {
    positions.push(p.x, p.y, p.z);
    normals.push(normal.x, normal.y, normal.z);
    colors.push(c.r * light, c.g * light, c.b * light);
    uv.push(((tile % 2) + 0.026 + 0.948 * u) / 2, (1 - Math.floor(tile / 2) + 0.026 + 0.948 * v) / 2);
    flex.push(spring);
  }
  function join(stride: number) {
    const i = positions.length / 3 - 1;
    indices.push(i - stride - 1, i - stride, i, i - stride - 1, i, i - 1);
  }
  const axis = (a: number) => new T.Vector3(cos(a), 0, sin(a));
  const stem = (t: number) => new T.Vector3((leafy ? 0.21 : 0.085) * sin(t * 5) * t, 6.7 * t, 0.14 * t * sin(t * 6.7));
  // Tapered, flared roots and an uneven, bark-covered bole.
  const sides = distant ? 4 : high ? 9 : 6;
  const levels = distant
    ? [-0.066, 0.42, 0.91]
    : high
      ? [-0.066, 0, 0.079, 0.18, 0.36, 0.56, 0.73, 0.87, 0.953]
      : [-0.066, 0.04, 0.28, 0.65, 0.91, 0.953];
  for (let i = 0; i < levels.length; i++) {
    const t = levels[i],
      origin = stem(t),
      r = (0.15 * (1 - t) ** 1.34 + 0.012) * (leafy ? 1.14 : 1);
    for (let j = 0; j <= sides; j++) {
      const angle = (tau * j) / sides + 0.16 * t;
      const outward = axis(angle),
        root = Math.max(0, 1 - t * 10) * (0.53 + 0.29 * sin(4 * angle));
      vertex(
        origin.clone().addScaledVector(outward, r * (1 + root)),
        outward,
        3,
        j / sides,
        (t + 0.066) / 1.04,
        wood,
        t < 0.04 ? 0.56 : 0.91,
      );
      if (i && j) join(sides + 1);
    }
  }
  // Tapered offshoots for the larger forks and root buttresses.
  function fork(from: T.Vector3, to: T.Vector3, a: number, r: number) {
    const right = axis(a + PI / 2),
      normal = new T.Vector3().crossVectors(right, to.clone().sub(from)).normalize();
    for (let j = 0; j <= 1; j++)
      for (let k = 0; k <= 4; k++) {
        const angle = k * PI * 0.5;
        const n = right.clone().multiplyScalar(cos(angle)).addScaledVector(normal, sin(angle));
        const p = (j ? to : from).clone().addScaledVector(n, r * (j ? 0.21 : 1));
        vertex(p, n, 3, 0.12 + 0.18 * k, 0.23 + j * 0.43, wood, 0.68);
        if (j && k) join(5);
      }
  }
  if (high)
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5 + 0.3;
      fork(
        stem(0.11),
        axis(a)
          .multiplyScalar(0.45 + 0.12 * random())
          .setY(-0.16),
        a,
        0.164,
      );
    }
  // A twig and two folded rows of sprays. Tilt changes around each whorl,
  // so light reaches the outer tips without exposing horizontal shelves.
  function fan(at: T.Vector3, a: number, len: number, rise: number, roll: number, tile: number, light: number, width: number) {
    const forward = axis(a),
      across = axis(a + PI / 2);
    const rows = high && Math.abs(roll) < 1 ? 2 : 1;
    const curve = (t: number) =>
      at
        .clone()
        .addScaledVector(forward, len * t)
        .addScaledVector(across, len * 0.081 * sin(PI * t));
    const normal = new T.Vector3();
    const flip = random() < 0.5;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const centre = curve(t);
      centre.y += rise * t - (leafy ? 0.06 : 0.12) * len * sin(PI * t);
      for (let k = -1; k <= 1; k++) {
        const d = width * k;
        const p = centre.clone().addScaledVector(across, d * cos(roll));
        p.y += d * sin(roll) - Math.abs(d) * 0.42;
        // Ease the droop of the lowest tips before they reach the roots.
        if (p.y < 1) p.y = 1 / (2 - p.y);
        normal
          .copy(forward)
          .multiplyScalar(0.33 + t * 0.16)
          .addScaledVector(across, 0.57 * k);
        normal.y = 0.81;
        vertex(p, normal.normalize(), tile, (1 + (flip ? -k : k)) * 0.5, t, leaf, light * (0.62 + 0.63 * t), t * t);
        if (j && k > -1) join(3);
      }
    }
  }
  if (leafy) {
    // Build a high, uneven crown around individual forks. Keep some air
    // under the canopy for camps and characters on the low roads.
    for (let j = 0; j < 10; j += distant ? 2 : 1) {
      const a = j * 2.4,
        t = 0.26 + j * 0.056;
      const root = stem(t),
        origin = axis(a)
          .multiplyScalar(0.72 + 0.29 * random() - t * 0.51)
          .add(root);
      origin.y += 0.6 + random() * 0.46;
      if (!distant) fork(root, origin, a, 0.098 - 0.063 * t);
      const count = distant ? 3 : high ? 6 : 4;
      for (let k = 0; k < count; k++) {
        const angle = a + (k === 0 ? PI : random() * 3.7 - 1.85);
        const len = (1.12 + 0.49 * random()) * (1.14 - 0.45 * t);
        const lift = 0.63 + random() * 0.97;
        const roll = (random() - 0.5) * 1.9;
        const light = (0.63 + 0.54 * t) * (0.91 + random() * 0.51);
        fan(origin, angle, len, lift, roll, 2, light, len * 0.73);
        if (high) fan(origin, angle + 0.08, len * 0.94, lift + 0.08, roll + PI * 0.5, 2, light * 0.91, len * 0.65);
      }
    }
  } else {
    // A spiral with local breaks keeps the lower branches heavy and
    // preserves the outline while avoiding regular, stacked rings.
    const count = (narrow ? 11 : 10) * (distant ? 1.5 : high ? 6 : 4);
    for (let j = 0; j < count; j++) {
      const v = j / count,
        a = j * 2.4 + random() * 0.38;
      const t = (narrow ? 0.205 : 0.155) + v * (narrow ? 0.736 : 0.8) + random() * 0.044;
      const origin = stem(t);
      const radius = 0.37 + (narrow ? 1.08 : 1.39) * (1 - v) ** 0.76;
      const len = radius * (0.78 + random() * 0.43);
      const lift = len * (-0.35 + 0.51 * v + random() * 0.38) + v * 0.09;
      const tile = random() < 0.46 ? 1 : 0;
      const light = 2.09 * (0.68 + v * 0.51) * (0.83 + random() * 0.39);
      const width = len * (0.52 + v * 0.13);
      const roll = (random() - 0.5) * 1.43;
      fan(origin, a, len, lift, roll, tile, light, width);
      if (high || j % 3 === 0) fan(origin, a + 0.12, len * 0.94, lift + 0.04, roll + PI * 0.5, tile, light * 0.91, width * 0.79);
    }
  }
  // A small upright leader finishes the crown and breaks the pointed outline.
  for (let k = 0; k < 5; k++)
    fan(
      stem(0.824 + k * 0.005),
      (k * tau) / 5,
      0.28,
      1.26 - k * 0.069,
      k * 0.42,
      leafy ? 2 : 0,
      leafy ? 1.32 : 1.94,
      leafy ? 0.74 : 0.44,
    );
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('flex', new T.Float32BufferAttribute(flex, 1));
  g.setIndex(indices);
  return g;
}

/** How far a crown reaches from its trunk, with a little room for the piece in hand, and how high it is. */
const CROWN = 2.7, TALL = 6.9;
/** How see-through a crown goes, 1 being gone. The foot of the trunk always stays, because nothing can be built in it. */
const CLEAR = 0.88;
type Spot = { x: number; y: number; z: number };
/** Whether a tree of this size stands over a spot, or between it and the eye. */
export function shades(tree: Spot & { wide: number; tall: number }, eye: Spot, at: Spot) {
  const up = eye.y - at.y, top = tree.y + TALL * tree.tall - at.y;
  // Only the part of the line of sight that is below the treetop can pass through the crown.
  const most = up > top ? Math.max(0, top / up) : 1, x = eye.x - at.x, z = eye.z - at.z, d = x * x + z * z;
  const t = d ? Math.max(0, Math.min(most, ((tree.x - at.x) * x + (tree.z - at.z) * z) / d)) : 0;
  return Math.hypot(at.x + x * t - tree.x, at.z + z * t - tree.z) < CROWN * tree.wide;
}

export function woodland(parent: T.Object3D, trees: T.Matrix4[], map: T.Texture, high: boolean, atlas?: T.IUniform<number>, only?: Habit, /** its trees can go see-through one by one */ parts = false) {
  const clock = { value: 0 };
  const mat = new T.MeshLambertMaterial({ map, alphaTest: 0.27, side: T.DoubleSide, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = clock;
    shader.vertexShader =
      'attribute float flex; uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    float phase = dot(instanceMatrix[3].xz,vec2(.68,.39));
    float wind = windTime*1.38+phase;
    float height = clamp(position.y / 6.7,0.,1.);
    transformed.x += height*height*.092*sin(wind)+flex*.029*sin(2.1*wind+position.y*2.);
    transformed.z += height*height*.044*sin(.8*wind)+flex*.014*sin(2.9*wind+position.z);
  `,
      );
    if (atlas) {
      shader.uniforms.atlas = atlas;
      shader.vertexShader =
        'uniform float atlas;\n' +
        shader.vertexShader.replace('#include <project_vertex>', 'transformed *= atlas;\n#include <project_vertex>');
      shader.vertexShader = shader.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nif(uv.x>.5 && uv.y<.5) vColor.rgb = color.rgb * .57;',
      );
    }
    if (parts) {
      shader.vertexShader =
        'attribute float gone; varying float vGone;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGone = gone * smoothstep(.7,1.5,position.y);');
      shader.fragmentShader = `varying float vGone;
float leafGrain(vec2 p) { vec2 q = floor(mod(p,4.)), a = mod(q,2.), b = floor(q*.5); return (4.*(2.*abs(a.x-a.y)+a.y)+2.*abs(b.x-b.y)+b.y+.5)/16.; }
` + shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (vGone > .01 && leafGrain(gl_FragCoord.xy) < vGone) discard;',
      );
    }
    // Lighting follows the crown, even on the underside of a two-sided spray.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
    );
  };
  // The close and overhead forests may share one renderer.
  mat.customProgramCacheKey = () => (atlas ? 'groves' : parts ? 'orchard' : 'woodland');
  const batches = new Map<string, { habit: Habit; at: T.Matrix4[] }>();
  for (const matrix of trees) {
    const x = matrix.elements[12],
      z = matrix.elements[14];
    const r = hash(x, z);
    const habit = only ?? (r < (atlas && z > -4 ? 0.78 : 0.18) && matrix.elements[13] < 4 ? 'broadleaf' : r > 0.57 ? 'spruce' : 'fir');
    const key = atlas ? habit : habit + ':' + Math.floor(x / 32) + ':' + Math.floor(z / 32);
    let batch = batches.get(key);
    if (!batch) batches.set(key, (batch = { habit, at: [] }));
    batch.at.push(matrix);
  }
  const models = new Map<Habit, T.BufferGeometry>();
  const meshes: T.InstancedMesh[] = [];
  const crowns: { gone: T.InstancedBufferAttribute; at: Parameters<typeof shades>[0][] }[] = [];
  for (const { habit, at } of batches.values()) {
    let model = models.get(habit);
    if (!model) models.set(habit, (model = tree(habit, high, !!atlas)));
    // The shape is shared, but every batch says for itself which of its trees are see-through.
    let shape = model;
    if (parts) {
      shape = new T.BufferGeometry().setIndex(model.index);
      for (const name in model.attributes) shape.setAttribute(name, model.attributes[name]);
      const gone = new T.InstancedBufferAttribute(new Float32Array(at.length), 1).setUsage(T.DynamicDrawUsage);
      shape.setAttribute('gone', gone);
      crowns.push({ gone, at: at.map(({ elements: e }) => ({ x: e[12], y: e[13], z: e[14], wide: Math.hypot(e[0], e[2]), tall: e[5] })) });
    }
    const mesh = new T.InstancedMesh(shape, mat, at.length);
    mesh.name = 'Edrun ' + habit;
    mesh.castShadow = high;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    at.forEach((m, j) => {
      mesh.setMatrixAt(j, m);
      const r = hash(m.elements[14], m.elements[12]);
      const tint = new T.Color().setRGB(0.79 + 0.39 * r, 0.89 + 0.19 * r, 1.17 - 0.32 * r);
      if (atlas && habit === 'broadleaf' && m.elements[14] > -4 && m.elements[12] < 15) {
        const fall = hash(Math.floor(m.elements[12] / 4), Math.floor(m.elements[14] / 4));
        tint.setRGB(1.52 + 2.52 * fall * fall, 1.32 - 0.34 * fall, 0.64 - 0.31 * fall);
      }
      mesh.setColorAt(j, tint);
    });
    parent.add(mesh);
    meshes.push(mesh);
  }
  return {
    tick(seconds: number) {
      clock.value = seconds;
      if (atlas) for (const mesh of meshes) mesh.visible = atlas.value > 0.01;
    },
    /** Trees go see-through while they hide one of these spots from the eye. `step` is how far they may change in this frame. */
    part(spots: readonly Spot[], eye: Spot, step: number) {
      for (const { gone, at } of crowns) for (let i = 0; i < at.length; i++) {
        const was = gone.getX(i), to = spots.some(p => shades(at[i], eye, p)) ? CLEAR : 0;
        if (was === to) continue;
        gone.setX(i, Math.abs(to - was) <= step ? to : was + Math.sign(to - was) * step); gone.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        if (parts) mesh.geometry.dispose();
        mesh.dispose();
      }
      for (const model of models.values()) model.dispose();
      mat.dispose();
    },
  };
}

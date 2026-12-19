import * as T from 'three';
import { sample } from './wind.js';
const V = (...v) => new T.Vector3(...v),
  { PI, sin, cos, abs, pow, min, max } = Math,
  e = T.MathUtils.smoothstep;
// The hair colour is low-frequency at a distance. Only add highlights where the
// strands are large enough to resolve. Never seed noise from the clock.
function coat(actor) {
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { tint: { value: actor ? new T.Color(0x522f1d) : new T.Color(0x341d17) } },
    vertexShader: `
   attribute vec3 info;
   varying vec2 uvLock;
   varying vec3 vInfo;
   void main(){vInfo=info;uvLock=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
   uniform vec3 tint;
   varying vec2 uvLock;varying vec3 vInfo;
   void main(){
    float u=uvLock.x,v=uvLock.y;
    float r=vInfo.z;
    float q=u+.021*sin(6.*v+4.*r)+.008*sin(12.*v+2.*u+13.*r);
    float fibre=1.+.18*cos(18.*q+r*21.)*(1.-smoothstep(.11,.38,fwidth(u)))+
      .128*cos(48.*q+r*17.)*(1.-smoothstep(.045,.16,fwidth(u)))+
      .097*sin(95.*q+15.*r)*(1.-smoothstep(.02,.081,fwidth(u)));
    float shine=exp(-25.*pow(abs(v-.4+.095*sin(5.*r+u*1.9)),2.));
    float broad=.72+.39*sin(u*3.141592);
    vec3 c=tint*(.47+1.12*vInfo.x)*broad*fibre*vInfo.y;
    c+=tint*vec3(.48,.65,.91)*shine*(.6+.4*fibre)*vInfo.y;
    gl_FragColor=vec4(c,1.);
   }`,
  });
  return mat;
}
function bind(parent, geo, who, curves, head, owned, tint) {
  const curvesHere = curves.filter((x) => x[0] === who);
  const actor = who === 1,
    pts = [],
    idx = [],
    uv = [],
    info = [],
    lookup = new Map();
  const use = (i) => {
    if (!lookup.has(i)) lookup.set(i, V());
    return lookup.get(i);
  };
  const data = curvesHere.map(([mode, axis, side, width, shade, seed, q], ix) => {
    const center = q.map(([i, j, k, b, c, dx, dy, dz]) => ({
      x: use(i),
      y: use(j),
      z: use(k),
      a: 1 - b - c,
      b,
      c,
      off: V(dx, dy, dz),
      p: V(),
    }));
    const start = pts.length / 3,
      rows = center.length;
    // Curved cross section and two trailing fibres. Each layer is tapered.
    for (let l = 0; l < 3; l++) {
      const n = l ? 2 : 5,
        j0 = pts.length / 3;
      for (let j = 0; j < rows; j++) {
        let v = j / (rows - 1);
        for (let k = 0; k < n; k++) {
          let u = k / (n - 1),
            m = j0 + j * n + k;
          pts.push(0, 0, 0);
          uv.push(u, v);
          info.push(
            shade + (l === 1 ? 0.25 : 0),
            (0.75 + 0.25 * sin(PI * v)) * (1 - 0.17 * v * v) * (l ? 0.91 : 1),
            seed,
          );
          if (k && j) idx.push(m - n - 1, m - n, m, m - n - 1, m, m - 1);
        }
      }
    }
    return { axis, side, width, shade, seed, center, start, ix };
  });
  const g = new T.BufferGeometry(),
    arr = new Float32Array(pts);
  const pos = new T.BufferAttribute(arr, 3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position', pos);
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('info', new T.Float32BufferAttribute(info, 3));
  g.setIndex(idx);
  const ob = new T.Mesh(g, coat(actor));
  if (tint) ob.material.uniforms.tint.value.setHex(tint);
  ob.name = actor ? 'Bound locks' : 'Neck mane';
  owned.push(ob);
  ob.frustumCulled = false;
  parent.add(ob);
  const inv = new T.Matrix4(),
    lift = new T.Matrix4(),
    rot = new T.Quaternion(),
    dx = V(),
    norm = V(),
    widthVec = V(),
    delta = V(),
    vtx = V(),
    probe = V();
  const basePoints = Array.from(lookup);
  return (t, walk, sample) => {
    // Sample the same skinned triangles the WebGL pass will draw, in the parent's space.
    inv.copy(parent.matrixWorld).invert();
    lift.multiplyMatrices(inv, geo.matrixWorld);
    if (actor)
      rot.setFromRotationMatrix(
        new T.Matrix4().extractRotation(new T.Matrix4().multiplyMatrices(inv, head.matrixWorld)),
      );
    for (const [i, p] of basePoints) geo.getVertexPosition(i, p).applyMatrix4(lift);
    let maxLift = 0,
      maxRoot = 0;
    for (const { axis, side, width, seed, center, start, ix } of data) {
      const n = center.length,
        phase = seed * 2 * PI;
      for (let j = 0; j < n; j++) {
        const { x, y, z, a, b, c, off, p } = center[j];
        const u = j / (n - 1),
          flow = sample(u * 0.49 + ix * 0.006, t - 0.106 * u - 0.065 * seed);
        p.copy(x).multiplyScalar(a).addScaledVector(y, b).addScaledVector(z, c);
        if (!j) probe.copy(p);
        delta.copy(off);
        if (actor) delta.clampLength(0, 0.00018 + (0.00345 + 0.00154 * u) * e(u, 0.01, 0.31));
        const gust = (flow - 0.36) * 0.88 + 0.16 * walk + 0.063 * sin(phase + 3.42 * t - u * 4);
        if (actor) {
          const flex = (axis === 2 ? 0.21 : 1) * u ** 2.42 * (axis === 1 ? 0.67 : 1) * (0.72 + 0.46 * seed);
          delta.x += side * flex * (0.00054 + 0.00059 * gust);
          delta.y += flex * (0.00265 * gust + 0.00043 * sin(phase + 3.03 * t - u * 3));
          delta.z -= flex * (0.00045 + 0.0046 * gust);
          delta.applyQuaternion(rot);
        } else {
          const flex = u ** 1.94;
          delta.x += side * flex * (0.005 + 0.012 * flow);
          delta.y +=
            flex * (0.024 * gust + 0.0023 * sin(phase + 3.3 * t - u * 4) + 0.005 * walk * sin(t * 9.1 - u * 2));
          delta.z -= flex * (0.006 + 0.028 * gust);
        }
        p.add(delta);
        if (!j) maxRoot = max(maxRoot, p.distanceTo(probe));
        if (j === n - 1) maxLift = max(maxLift, delta.length());
      }
      for (let j = 0; j < n; j++) {
        const v = j / (n - 1),
          p = center[j].p;
        dx.subVectors(center[min(n - 1, j + 1)].p, center[max(0, j - 1)].p).normalize();
        if (actor) {
          if (axis === 2) norm.set(0.08 * side, 0, 1);
          else if (axis === 1) norm.set(0, 1, 0.15 - v * 0.49);
          else norm.set(side, 0.22, -0.11 * v);
          norm.applyQuaternion(rot);
        } else norm.set(side * (0.13 + e(v, 0, 0.42)), 1 - e(v, 0.03, 0.53), -0.24 * (1 - v));
        widthVec.crossVectors(dx, norm).normalize();
        norm.crossVectors(widthVec, dx).normalize();
        const shape = (0.035 + 0.965 * e(v, -0.02, 0.28)) * (1 - 0.98 * pow(v, 2.26));
        const w = shape * width;
        for (let k = 0; k < 5; k++) {
          const a = (k - 2) * 0.5;
          vtx
            .copy(p)
            .addScaledVector(widthVec, w * a)
            .addScaledVector(norm, w * (0.15 - 0.24 * a * a));
          pos.setXYZ(start + 5 * j + k, vtx.x, vtx.y, vtx.z);
        }
        for (let l = 0; l < 2; l++) {
          const sign = l === 0 ? -1 : 1;
          const angle = phase + 1.8 * l + v * 4.2;
          const a = sign * (0.61 * w + width * v * v * (0.15 + 0.3 * seed + 0.17 * sin(angle + t * 2.15)));
          const spread = width * (0.068 + 0.028 * seed) * (1 - 0.88 * v);
          for (let k = 0; k < 2; k++) {
            vtx
              .copy(p)
              .addScaledVector(widthVec, a + (k - 0.5) * spread)
              .addScaledVector(norm, width * (0.08 * shape + 0.22 * v * v * (0.7 + 0.3 * sin(angle + 2.68 * t))));
            pos.setXYZ(start + 5 * n + l * n * 2 + 2 * j + k, vtx.x, vtx.y, vtx.z);
          }
        }
      }
    }
    pos.needsUpdate = true;
    ob.visible = Number.isFinite(maxRoot + maxLift) && maxRoot < (actor ? 0.001 : 0.0001);
    return [maxRoot, maxLift];
  };
}

// Unpack once per campaign. Never apply a dense binding to a simplified mesh.
export function decodeLocks(buffer, cast = false) {
  const values = new Float32Array(buffer),
    curves = [];
  if (
    (cast ? !values.length || values.length % 190 !== 0 : values.length !== 170 * 190) ||
    !values.every(Number.isFinite)
  )
    throw Error('Invalid lock atlas');
  for (let o = 0; o < values.length; o += 190) {
    const row = Array.from(values.subarray(o, o + 6));
    const mode = !cast && curves.length < 82 ? 0 : 1;
    if (row[0] !== mode) throw Error('Incorrect lock order');
    const knots = [];
    for (let i = o + 6; i < o + 190; i += 8) {
      const a = values.subarray(i, i + 8);
      if (!a.subarray(0, 3).every((v) => v >= 0 && Number.isInteger(v))) throw Error('Invalid lock index');
      knots.push(a);
    }
    curves.push([...row, knots]);
  }
  return curves;
}

function matches(mesh, curves, mode) {
  const size = mesh?.geometry.attributes.position.count;
  return size && curves.every((c) => c[0] !== mode || c[6].every((k) => k[0] < size && k[1] < size && k[2] < size));
}
export function detach(objects) {
  for (const obj of objects) {
    obj.removeFromParent();
    obj.geometry.dispose();
    obj.material.dispose();
  }
  objects.length = 0;
}

export function fitHorse(horse, bones, curves, owned) {
  const skin = horse.getObjectByName('Object_7');
  if (!curves || !skin?.isSkinnedMesh || !matches(skin, curves, 0)) return;
  const tail = brush(horse, bones, owned),
    mane = bind(horse, skin, 0, curves, null, owned);
  return (t, walk, wind) => {
    const air = (x, s) => sample(x, s + wind - t);
    tail(t, walk, air);
    mane(t, walk, air);
  };
}

const heads = {
  Aldwyn: [85098, 0xd9bb99],
  Brannoc: [81458, 0x736257],
  Varen: [82828, 0x39221c],
  Ilse: [87091, 0x8b4e2b],
  Mardek: [83729, 0x857263],
};
export function fitHead(person, head, curves, owned, name) {
  const profile = heads[name];
  if (!profile || !curves || person.geometry.attributes.position.count !== profile[0] || !matches(person, curves, 1))
    return;
  const pose = bind(person, person, 1, curves, head, owned, profile[1]);
  return (t, walk) => pose(t, walk, sample);
}

export function fitPrince(person, head, curves, owned) {
  if (!curves || person.geometry.attributes.position.count !== 82057 || !matches(person, curves, 1)) return;
  const locks = bind(person, person, 1, curves, head, owned);
  const base = person.geometry.attributes.position,
    tips = [];
  for (let i = 0; i < base.count; i++) {
    const x = base.getX(i),
      y = base.getY(i),
      z = base.getZ(i);
    const f = e(-z, 0.016, 0.059) * e(y, 0.876, 0.934) * (1 - e(y, 0.95, 1));
    if (f > 0) tips.push([i, x, y, z, f]);
  }
  return (t, walk) => {
    // Feather only the solid rear tips. Keep skin, brow, sideburns, ears and collar untouched.
    for (const [i, x, y, z, f] of tips) {
      const gust = sample((y - 0.9) * 4 + x * 2.3, t - 0.065);
      base.setXYZ(i, x, y + f * 0.0031 * (gust - 0.4), z + f * (0.0022 - 0.0053 * gust - 0.00048 * walk));
    }
    base.needsUpdate = true;
    locks(t, walk, sample);
  };
}
// A continuous brush from the surface of the croup to just above the fetlocks.
// Transport the cross section along the sweep so it never rolls at a sharp bend.
function brush(horse, rig, owned) {
  const skin = horse.getObjectByName('Object_7'),
    dock = 4377;
  const hair = coat(false);
  hair.uniforms.tint.value.setHex(0x40231b);
  const n = 34,
    verts = [],
    info = [],
    uv = [],
    ids = [],
    parts = [];
  let seed = 383;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < 75; i++) {
    const core = i === 0,
      thin = i > 43,
      angle = i * 2.39996,
      offset = core ? 0 : thin ? 0.74 + 0.42 * rand() : 0.91 * Math.sqrt(rand());
    const facets = core ? 14 : thin ? 3 : 6,
      first = verts.length / 3,
      len = core ? 0.91 : 0.71 + 0.29 * rand() ** 0.56;
    const radius = core ? 0.058 : thin ? 0.002 + 0.003 * rand() : 0.01 + 0.014 * rand(),
      tone = core ? 0.12 : 0.05 + 0.71 * rand() ** 2;
    const phase = rand();
    parts.push({ facets, first, angle, offset, len, radius, phase, core });
    for (let j = 0; j < n; j++) {
      for (let k = 0; k <= facets; k++) {
        const f = k / facets,
          v = j / (n - 1),
          id = verts.length / 3;
        verts.push(0, 0, 0);
        uv.push(f, v);
        info.push(tone, (0.98 + 0.19 * cos(2 * PI * f)) * (1 - 0.25 * v), phase);
        if (j * k !== 0) ids.push(id - facets - 2, id - facets - 1, id, id - facets - 2, id, id - 1);
      }
    }
  }
  const g = new T.BufferGeometry(),
    pos = new T.Float32BufferAttribute(verts, 3);
  g.setAttribute('position', pos);
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('info', new T.Float32BufferAttribute(info, 3));
  g.setIndex(ids);
  const tail = new T.Mesh(g, hair);
  tail.frustumCulled = false;
  horse.add(tail);
  tail.name = 'Rump brush';
  owned.push(tail);
  const origin = V(),
    guide = Array.from({ length: n }, () => V()),
    frameX = V(),
    frameZ = V(),
    tan = V(),
    q = V(),
    delta = new T.Matrix4();
  const bell = (t, k, s) => Math.exp(-(((t - k) / s) ** 2));
  return (time, walk, sample) => {
    delta.copy(horse.matrixWorld).invert().multiply(skin.matrixWorld);
    skin.getVertexPosition(dock, origin).applyMatrix4(delta);
    // The original animated dock runs down inside the hind legs. Use only its lateral turn.
    const yaw = horse.worldToLocal(rig.tail_06.getWorldPosition(q)).x - origin.x;
    const legs = ['L', 'R'].map((side) =>
      ['tibia', 'metatarsus', 'hind_pastern'].map((k) => horse.worldToLocal(rig[k + side].getWorldPosition(V()))),
    );
    let low = 10;
    for (const { facets, first, angle, offset, len, radius, phase, core } of parts) {
      for (let j = 0; j < n; j++) {
        const u = (j / (n - 1)) * len,
          t = time - 0.365 * u,
          v = phase * 2 * PI;
        const swish = bell(t, 1.72, 0.29) + 0.84 * bell(t, 4.88, 0.32) + 0.54 * bell(t, 6.82, 0.22);
        const gait = ((2 * PI) / 1.51) * ((1.12 * t + 1.45 * e(t, 0.44 * 4.21, 0.94 * 4.21)) / 0.97);
        const sway =
          walk * (0.084 * sin(gait + 0.38) + 0.026 * sin(2 * gait)) - 0.035 + 0.25 * swish + 0.042 * sin(3.2 * t - 0.8);
        const trail = 0.068 + 0.112 * walk + 0.145 * swish + 0.072 * sample(0.48 * u, t) + 0.046 * sin(2 * gait) * walk;
        const fall = 1.105 * u ** 1.17;
        const curl = 0.026 * sin(8.6 * u - 2.5 * t) + 0.018 * cos(3.1 * t - 6 * u);
        const h = 1 - Math.exp(-7 * u);
        const spread = (0.028 + 0.057 * Math.sin(PI * u * 0.88)) * (1 - 0.34 * u ** 2) * offset;
        const theta = angle + 0.38 * sin(5 * u + v) + 0.26 * u;
        const x = sway * u ** 1.42 + 1.2 * yaw * u + spread * cos(theta);
        const z =
          0.024 -
          0.171 * h -
          trail * u -
          0.028 * sin(PI * u) +
          curl * u -
          0.019 * sin(12 * u + v) * offset * u -
          0.023 * sin(6.4 * u + phase * 9 + t * 2.4) * offset * u * u +
          spread * sin(theta);
        const y =
          0.016 +
          0.081 * sin(3.1 * u) * Math.exp(-4 * u) -
          fall +
          (0.068 * swish + 0.035 * walk + 0.011 * sin(gait * 2) * walk) * u * u;
        guide[j].copy(origin).add(q.set(x, y, z));
        // Keep the brush behind the actual hocks as each one swings back.
        for (const [knee, hock, ankle] of legs) {
          const g = guide[j],
            a = g.y > hock.y ? knee : hock,
            b = g.y > hock.y ? hock : ankle;
          const q = min(1, max(0, (a.y - g.y) / max(0.001, a.y - b.y)));
          const back = a.z + (b.z - a.z) * q,
            sep = abs(g.x - a.x - (b.x - a.x) * q);
          const strength = e(u, 0.16, 0.43) * (1 - e(sep, 0.13, 0.21));
          const dz = g.z - back + 0.146;
          g.z -= strength * 0.5 * (dz + Math.sqrt(dz * dz + 0.00056));
        }

        low = min(low, guide[j].y);
      }
      for (let j = 0; j < n; j++) {
        const v = j / (n - 1);
        tan.subVectors(guide[min(n - 1, j + 1)], guide[max(j - 1, 0)]).normalize();
        frameZ.crossVectors(tan, q.set(1, 0, 0)).normalize();
        frameX.crossVectors(frameZ, tan).normalize();
        let r = radius * (0.64 + 0.42 * e(v, 0.01, 0.33)) * (1 - 0.986 * pow(v, core ? 4.2 : 2.75));
        for (let k = 0; k <= facets; k++) {
          const a = (k / facets) * 2 * PI;
          q.copy(guide[j])
            .addScaledVector(frameX, r * cos(a))
            .addScaledVector(frameZ, r * sin(a));
          pos.setXYZ(first + j * (facets + 1) + k, q.x, q.y, q.z);
        }
      }
    }
    tail.visible = Number.isFinite(low) && low > 0.04;
    pos.needsUpdate = true;
  };
}

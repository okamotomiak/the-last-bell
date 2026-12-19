import * as T from 'three';
const V = (...a) => new T.Vector3(...a),
  { cos, sin, max, min } = Math,
  τ = 2 * Math.PI;
// Lay three real strands around a sampled centreline. Phase is measured from the fist.
export function braid(scene, mat, own) {
  const n = 149,
    h = 7,
    geometry = new T.BufferGeometry(),
    N = h + 1,
    M = (n + 1) * N,
    L = 3 * M;
  let verts = new Float32Array(3 * L),
    norms = new Float32Array(3 * L),
    uv = new Float32Array(2 * L),
    indices = [];
  for (let s = 0; s < 3; s++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < h; j++) {
        let q = s * M + N * i + j;
        indices.push(q, q + 1, q + N, q + N, q + 1, q + N + 1);
      }
  geometry.setIndex(indices);
  for (let [key, b, l] of [
    ['position', verts, 3],
    ['normal', norms, 3],
    ['uv', uv, 2],
  ])
    geometry.setAttribute(key, new T.BufferAttribute(b, l).setUsage(T.DynamicDrawUsage));
  let mesh = new T.Mesh(own(geometry), mat);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  mesh.name = 'braided-bell-rope';
  mesh.frustumCulled = false;
  const normal = V(),
    point = V();
  return (path, joint) => {
    let curve = new T.CatmullRomCurve3(path),
      p = curve.getSpacedPoints(n),
      d = curve.getLength() / n;
    let anchor = 0,
      nearest = Infinity;
    for (let i = 0; i < n; i++) {
      const line = p[i + 1].clone().sub(p[i]);
      const f = T.MathUtils.clamp(joint.clone().sub(p[i]).dot(line) / max(1e-10, line.lengthSq()), 0, 1);
      const ds = line.multiplyScalar(f).add(p[i]).distanceToSquared(joint);
      if (ds < nearest) {
        nearest = ds;
        anchor = i + f;
      }
    }
    for (let i = 0; i <= n; i++) {
      let v = p[min(i + 1, n)]
        .clone()
        .sub(p[max(0, i - 1)])
        .normalize();
      const u = v
          .clone()
          .cross(V(0, 0, 1))
          .normalize(),
        w = v.clone().cross(u),
        len = (i - anchor) * d;
      for (let s = 0; s < 3; s++) {
        let angle = τ * (len / 0.137 + s / 3),
          R = 0.0105;
        const center = p[i]
          .clone()
          .addScaledVector(u, cos(angle) * R)
          .addScaledVector(w, sin(angle) * R);
        for (let j = 0; j < N; j++) {
          let a = (j * τ) / h + angle;
          normal.copy(u).multiplyScalar(cos(a)).addScaledVector(w, sin(a));
          let o = s * M + N * i + j;
          normal.toArray(norms, o * 3);
          point
            .copy(center)
            .addScaledVector(normal, 0.0107)
            .toArray(verts, 3 * o);
          uv[o * 2] = (i * d) / 0.13;
          uv[o * 2 + 1] = j / h;
        }
      }
    }
    for (let att of Object.values(geometry.attributes)) att.needsUpdate = true;
  };
}

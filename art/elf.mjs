// The griffin knight was sculpted in one piece, lunging, with a sword, a buckler and a scabbard grown on. Each limb is fitted
// where it lies, side by side rather than mirrored, so that the binds bring it to the same neutral stand as everybody else.
import * as T from 'three';
const V = (...p) => new T.Vector3(...p), s = T.MathUtils.smoothstep;
// Right hand at -x, forward +z, 1 unit = the height of someone standing.
const ARM = { '-1': [V(-.085, .735, -.13), V(-.097, .69, .005), V(-.062, .695, .15)], 1: [V(.125, .73, -.17), V(.17, .605, -.13), V(.105, .615, -.02)] };
const LEG = { '-1': [V(-.06, .455, -.175), V(-.13, .255, -.185), V(-.195, .03, -.4)], 1: [V(.065, .455, -.12), V(.13, .3, -.02), V(.155, .004, -.025)] };
const seg = (p, a, b) => { const d = b.clone().sub(a), t = T.MathUtils.clamp(p.clone().sub(a).dot(d) / d.lengthSq(), 0, 1); return [p.distanceTo(d.multiplyScalar(t).add(a)), t]; };

export function elf({ points, idx, uv, tex }, rest, simplify, most = 9000) {
  // sword and guard, buckler
  const shield = V(.16, .615, .005), face = V(.47, .02, .88).normalize();
  const gear = q => { const p = V(...q), hand = ARM[-1][2];
    if (p.z > .19 || (p.z > .1 && p.y > .62 && p.x < 0 && p.distanceTo(hand) > .052)) return p.y > .55;
    const d = p.clone().sub(shield), out = d.dot(face); return d.length() < .105 && out > -.022 && p.y > .5; };
  const off = points.map(gear), ids = [];
  for (let i = 0; i < idx.length; i += 3) if (!(off[idx[i]] && off[idx[i + 1]] && off[idx[i + 2]])) ids.push(idx[i], idx[i + 1], idx[i + 2]);
  // the back boot is bent up at the ankle and stands on its toes: straighten it on its shin
  const ankle = V(-.19, .07, -.375), turn = new T.Matrix4().makeRotationX(.36);
  const kept = points.map(q => { const p = V(...q), w = p.x < -.1 && p.z < -.25 ? 1 - s(p.y - (p.z + .375) * .6, .055, .1) : 0; return w ? p.lerp(p.clone().sub(ankle).applyMatrix4(turn).add(ankle), w).toArray() : q; });
  const base = V(.01, .49, -.15), trunk = rest(base), neck = V(.02, .79, -.115); trunk[5] = .48 / (.735 - base.y); trunk[13] = -base.y * trunk[5];
  const joints = [trunk, rest(neck)];
  for (const k of [-1, 1]) { const [a, b, c] = ARM[k], [h, n, f] = LEG[k]; joints.push(rest(a, b, .27), rest(b, c, .255), rest(h, n, .41), rest(n, f, .44)); }
  for (const k of [-1, 1]) { const [, b, c] = ARM[k]; joints.push(new T.Matrix4().makeTranslation(0, .255, 0).multiply(new T.Matrix4().fromArray(rest(b, c, .255))).toArray()); }
  for (const i of [10, 11]) joints.push(new T.Matrix4().makeTranslation(0, .045, 0).multiply(new T.Matrix4().fromArray(joints[i])).toArray());
  const weight = q => {
    const p = V(...q), w = Array(14).fill(0), near = (d, r) => 1 / (Math.max(0, d - r) + .006) ** 4, sheath = seg(p, V(.12, .49, -.14), V(.12, .13, -.49))[0] < .021 && p.z < -.17;
    if (sheath) { w[0] = 1; return w; }
    // chest, belly and the skirts of the coat, which hang from the belt and swing with neither leg
    const spine = Math.min(seg(p, V(.02, .7, -.15), V(.01, .5, -.16))[0], seg(p, V(.07, .7, -.16), V(-.05, .7, -.14))[0]);
    w[0] = near(spine, .065); w[1] = p.y > .77 ? near(seg(p, V(.03, .82, -.07), V(.03, .88, -.07))[0], .07) : p.y > .6 && p.z < -.19 ? 0 : 0;
    for (const k of [-1, 1]) {
      const o = k > 0 ? 4 : 0, [a, b, c] = ARM[k], [h, n, f] = LEG[k], [d1] = seg(p, a, b), [d2] = seg(p, b, c.clone().lerp(b, -.35));
      w[2 + o] = near(d1, .032); const along = p.clone().sub(c).dot(c.clone().sub(b).normalize()), curl = s(along, -.026, .007), tip = s(along, .016, .033), fore = near(d2, .028);
      w[3 + o] = fore * (1 - curl); w[k > 0 ? 11 : 10] = fore * curl * (1 - tip); w[k > 0 ? 13 : 12] = fore * curl * tip;
      const [d3] = seg(p, h, n), [d4] = seg(p, n, f), cloth = p.y > .25 && p.z < -.2 ? .15 : 1;
      w[4 + o] = near(d3, .045) * cloth * (1 - s(p.y, .43, .5)); w[5 + o] = near(d4, .04) * (1 - s(p.y, .33, .4));
      if (p.y < .07) w[5 + o] += 1e6 * +(Math.sign(p.x) === k);
    }
    const sum = w.reduce((a, b) => a + b); return w.map(x => x / sum);
  };
  const p = new Float32Array(kept.flat()), [inds] = simplify.simplifyWithAttributes(Uint32Array.from(ids), p, 3, uv, 2, [.07, .07], null, Math.min(3 * most, ids.length), .03, ['Prune']);
  const map = new Map(), verts = [], uvs = [], indices = [];
  for (const k of inds) { if (!map.has(k)) { map.set(k, verts.length); verts.push(kept[k]); uvs.push(uv[k * 2], uv[k * 2 + 1]); } indices.push(map.get(k)); }
  console.log('griffinKnight', inds.length / 3, 'triangles, cut', (idx.length - ids.length) / 3);
  return { points: verts, idx: indices, uv: uvs, tex, joints, weight };
}

import * as T from 'three';
import { optic } from './optic.js';

const keys = 23,
  channels = 5 * keys;
export function decodeFace(buffer) {
  const [version, count, n, poses] = new Uint32Array(buffer, 0, 4);
  const offset = 56 + channels * 4;
  if (version !== 1 || poses !== keys || !n || n > count || buffer.byteLength !== offset + n * (4 + channels))
    throw Error('Unexpected facial rig');
  const lids = new Float32Array(buffer, 16, 10),
    step = new Float32Array(buffer, 56, channels);
  const indices = new Uint32Array(buffer, offset, n),
    fields = new Int8Array(buffer, offset + n * 4);
  if (
    !lids.every(Number.isFinite) ||
    !step.every((x) => x > 0 && x < 0.01) ||
    ![2, 3, 7, 8].every((i) => lids[i] > 0.0001 && lids[i] < 0.03) ||
    indices.some((v, i) => v >= count || (i && v <= indices[i - 1]))
  )
    throw Error('Invalid facial fit');
  return { count, indices, step, fields, lids: [lids.subarray(0, 5), lids.subarray(5)] };
}

export async function loadPortrait(key, signal, loader) {
  const path = '/campaign/faces/' + key;
  if (key.startsWith('iris')) {
    const tex = await loader.loadAsync(path + '.webp');
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  const res = await fetch(path + '.bin', { signal, priority: 'low' });
  if (!res.ok) throw Error('Missing facial fit');
  const bytes = await res.arrayBuffer();
  // Some static hosts transparently decode a compressed asset.
  if (new Uint8Array(bytes)[0] === 31) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return decodeFace(await new Response(stream).arrayBuffer());
  }
  return decodeFace(bytes);
}

// Positions and normals are on the actor's own geometry. Walking, lip
// animation, the shadow pass and the hair guides all read the same pose.
export function fitPortrait(rig, assets) {
  const fit = assets['face' + rig.name];
  const { position: q, normal: n } = rig.mesh.geometry.attributes;
  if (!rig.expression || !fit || fit.count !== q.count || !assets.iris0 || !assets.iris1 || !assets.iris2) return;
  const { indices, step, fields, lids } = fit;
  const surface = optic(rig, lids, [assets.iris0, assets.iris1, assets.iris2]);
  const size = indices.length,
    base = new Float32Array(size * 6),
    delta = new Float32Array(size * 5);
  for (let i = 0; i < size; i++) {
    const j = indices[i];
    base.set([q.getX(j), q.getY(j), q.getZ(j), n.getX(j), n.getY(j), n.getZ(j)], 6 * i);
  }
  function apply(weights) {
    delta.fill(0);
    for (let k = 0; k < keys; k++) {
      if (Math.abs(weights[k]) < 0.0001) continue;
      for (let v = 0; v < 5; v++) {
        const layer = k * 5 + v,
          scale = weights[k] * step[layer],
          start = layer * size;
        for (let i = 0; i < size; i++) delta[v * size + i] += scale * fields[start + i];
      }
    }
    for (let i = 0; i < size; i++) {
      const j = indices[i],
        p = i * 6,
        a = delta[3 * size + i],
        b = delta[4 * size + i];
      q.setXYZ(j, base[p] + delta[i], base[p + 1] + delta[size + i], base[p + 2] + delta[2 * size + i]);
      n.setXYZ(
        j,
        base[p + 3] - a * base[p + 5],
        base[p + 4] - b * base[p + 5],
        base[p + 5] + a * base[p + 3] + b * base[p + 4],
      );
    }
    for (const attr of [q, n]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(3 * indices[0], 3 * (indices[size - 1] - indices[0] + 1));
      attr.needsUpdate = true;
    }
  }
  return { surface, apply };
}

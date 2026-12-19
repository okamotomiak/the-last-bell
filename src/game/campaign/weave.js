// Metres, Z up, sampled at 24fps. Skip the Blender settling interval at
// export. Interpolate in film time with a smooth overlap across the seam.
const sizes = { dry: 759, wet: 759, hall: 1716, flag: 693 };
function loop(count, rate, draw, length) {
  const out = new Float32Array(length),
    head = new Float32Array(length);
  const overlap = rate,
    period = count - 1 - overlap;
  let previous;
  return (seconds) => {
    if (seconds === previous) return out;
    previous = seconds;
    const f = (((seconds * rate) % period) + period) % period;
    draw(f + overlap, out);
    if (f > period - overlap) {
      draw(f - period + overlap, head);
      const u = (f - period + overlap) / overlap,
        w = u * u * (3 - 2 * u);
      for (let j = 0; j < length; j++) out[j] += (head[j] - out[j]) * w;
    }
    return out;
  };
}
export function unpack(key, buffer) {
  if (key === 'lite') return fourBones(buffer);
  const size = sizes[key] * 3,
    offset = size * 8;
  const samples = key === 'flag' ? new Uint16Array(buffer, offset) : new Uint8Array(buffer, offset);
  const count = samples.length / size;
  if (!Number.isInteger(count) || count < 50) throw Error('Invalid cloth cache ' + key);
  const base = new Float32Array(buffer, 0, size),
    step = new Float32Array(buffer, size * 4, size);
  return loop(
    count,
    24,
    (f, out) => {
      const i = Math.floor(f),
        t = f - i;
      for (let j = 0, k = i * size; j < size; k++, j++)
        out[j] = base[j] + step[j] * (samples[k] + t * (samples[k + size] - samples[k]));
    },
    size,
  );
}
// ClothBake Lite. Four affine skinning transforms at 8 Hz, interpolated
// before applying the weights. A single pose serves all distant standards.
function fourBones(buffer) {
  const n = 693,
    a = new Float32Array(buffer),
    count = (a.length - 7 * n) / 48;
  if (!Number.isInteger(count) || count < 18) throw Error('Invalid four-bone cache');
  const m = new Float32Array(48);
  return loop(
    count,
    8,
    (f, out) => {
      const i = Math.floor(f),
        t = f - i;
      for (let j = 0, k = n * 7 + 48 * i; j < 48; j++, k++) m[j] = a[k] + t * (a[k + 48] - a[k]);
      for (let j = 0; j < n; j++) {
        const x = a[j * 3],
          y = a[j * 3 + 1],
          z = a[j * 3 + 2];
        let u = 0,
          v = 0,
          w = 0;
        for (let b = 0; b < 4; b++) {
          const k = b * 12,
            h = a[n * 3 + j * 4 + b];
          if (!h) continue;
          u += h * (x * m[k] + y * m[k + 1] + z * m[k + 2] + m[k + 3]);
          v += h * (x * m[k + 4] + y * m[k + 5] + z * m[k + 6] + m[k + 7]);
          w += h * (x * m[k + 8] + y * m[k + 9] + z * m[k + 10] + m[k + 11]);
        }
        out[3 * j] = u;
        out[3 * j + 1] = v;
        out[3 * j + 2] = w;
      }
    },
    n * 3,
  );
}

export function weaveList(stop, dense) {
  if (!stop || stop === 5) return [];
  const keys = [];
  if (dense) {
    keys.push('dry');
    if ([8, 10, 12, 13].includes(stop)) keys.push('wet');
    if (stop === 1 || stop === 3 || stop === 13) keys.push('hall');
    if (stop === 11) keys.push('flag');
  }
  if (stop <= 4 || stop === 11) keys.push('lite', 'silk0', ...(dense && stop === 11 ? ['silk1', 'silk2'] : []));
  return keys;
}

export async function loadWeave(key, signal, loader) {
  const path = '/campaign/weave/' + key;
  if (key.startsWith('silk')) {
    const t = await loader.loadAsync(path + '.webp');
    if (key === 'silk0') t.colorSpace = 'srgb';
    t.anisotropy = 4;
    return t;
  }
  const response = await fetch(path + '.bin', { signal });
  if (!response.ok) throw Error(key);
  return unpack(key, await response.arrayBuffer());
}

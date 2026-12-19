import * as T from 'three';

// Each stop requests only its own additions. The stock prop stays available
// until all the geometry and paint for a replacement have arrived.
export function objectList(stop) {
  const list = [];
  if (stop === 7) list.push('skull', 'bones');
  if (stop === 14) list.push('spear', 'spade');
  if (stop === 11) list.push('cloak');
  if ([1, 7, 9, 10, 11, 13].includes(stop)) list.push('rope');
  return list.flatMap((key) => {
    if (key === 'rope') return ['ropeD', 'ropeN'];
    if (key === 'cloak') return ['cloak', 'woolD', 'woolN'];
    if (key === 'spear') return ['spear', 'spearD'];
    return [key, key + 'D', key + 'N'];
  });
}

export function readObject(buffer) {
  const [n, l] = new Uint32Array(buffer, 0, 2);
  if (!n || !l || l % 3 || buffer.byteLength !== 8 + 32 * n + 4 * l) throw Error('Unexpected campaign mesh');
  const a = new Float32Array(buffer, 8, 8 * n),
    ix = new Uint32Array(buffer, 8 + 32 * n, l);
  if (!a.every(Number.isFinite) || ix.some((i) => i >= n)) throw Error('Invalid campaign geometry');
  const g = new T.BufferGeometry(),
    z = new T.InterleavedBuffer(a, 8);
  for (const [name, k, offset] of [
    ['position', 3, 0],
    ['normal', 3, 3],
    ['uv', 2, 6],
  ])
    g.setAttribute(name, new T.InterleavedBufferAttribute(z, k, offset));
  g.setIndex(new T.BufferAttribute(ix, 1));
  return g;
}

export async function loadObject(key, signal, loader) {
  const path = '/campaign/objects/' + key;
  if (/[DN]$/.test(key)) {
    const t = await loader.loadAsync(path + (key === 'spearD' ? '.jpg' : '.webp'));
    if (key.endsWith('D')) t.colorSpace = T.SRGBColorSpace;
    t.wrapT = t.wrapS = T.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }
  const result = await fetch(path + '.bin', { signal, priority: 'low' });
  if (!result.ok) throw Error('Missing campaign mesh');
  let buffer = await result.arrayBuffer();
  if (new Uint8Array(buffer)[0] === 31)
    buffer = await new Response(
      new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer();
  return readObject(buffer);
}

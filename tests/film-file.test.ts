// The mp4 a film is packed into, read back box by box, and the sound that is written down beside it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mp4, type Chunk } from '../src/game/mp4.ts';
import { cue } from '../src/game/sound.ts';

const NEST = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'dinf', 'edts']);
interface Box { name: string; at: number; body: DataView; in: Box[] }
function boxes(b: Uint8Array, from = 0, to = b.length): Box[] { const out: Box[] = [], v = new DataView(b.buffer, b.byteOffset); for (let i = from; i < to;) { const n = v.getUint32(i), name = String.fromCharCode(...b.subarray(i + 4, i + 8)); assert(n >= 8 && i + n <= to, `${name} runs over`); out.push({ name, at: i, body: new DataView(b.buffer, b.byteOffset + i + 8, n - 8), in: NEST.has(name) ? boxes(b, i + 8, i + n) : [] }); i += n; } return out; }
const find = (list: Box[], path: string): Box => { const [head, ...rest] = path.split('/'), [name, n = '0'] = head.split(':'), b = list.filter(x => x.name === name)[+n]; assert(b, `no ${path}`); return rest.length ? find(b.in, rest.join('/')) : b; };
const whole = (parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts));
const pictures: Chunk[] = Array.from({ length: 90 }, (_, i) => ({ data: new Uint8Array(50 + i).fill(i), at: Math.round(i * 1e6 / 30), long: 33333, key: i % 30 === 0 })), sounds: Chunk[] = Array.from({ length: 150 }, (_, i) => ({ data: new Uint8Array(20).fill(200), at: i * 20000, long: 20000, key: true }));

test('every picture and every sound is where the file says it is', () => {
  const b = whole(mp4([{ kind: 'video', codec: 'avc1', about: new Uint8Array([1, 100, 0, 40]), chunks: pictures, width: 1920, height: 804 }, { kind: 'audio', codec: 'Opus', about: new Uint8Array(0), chunks: sounds, rate: 48000, channels: 2 }])), top = boxes(b);
  assert.deepEqual(top.map(x => x.name), ['ftyp', 'moov', 'mdat']); // the description first, so that it plays while it loads
  for (const [k, chunks] of [[0, pictures], [1, sounds]] as const) {
    const t = `moov/trak:${k}/mdia/minf/stbl`, sizes = find(top, `${t}/stsz`).body, per = find(top, `${t}/stsc`).body, at = find(top, `${t}/stco`).body, runs = Array.from({ length: per.getUint32(4) }, (_, i) => [per.getUint32(8 + i * 12), per.getUint32(12 + i * 12)]); assert.equal(sizes.getUint32(8), chunks.length); let n = 0;
    for (let c = 1; c <= at.getUint32(4); c++) { let p = at.getUint32(4 + c * 4); for (let j = runs.findLast(x => x[0] <= c)![1]; j--; n++) { assert.equal(sizes.getUint32(12 + n * 4), chunks[n].data.length); assert.deepEqual(b.slice(p, p + chunks[n].data.length), chunks[n].data); p += chunks[n].data.length; } } assert.equal(n, chunks.length);
  }
  assert.equal(find(top, 'moov/mvhd').body.getUint32(16) / 90000, 3); assert.equal(find(top, 'moov/trak:0/mdia/minf/stbl/stss').body.getUint32(4), 3); assert.equal(find(top, 'moov/trak:0/tkhd').body.getUint32(76) >> 16, 1920);
});
test('pictures that are stored before they are shown keep their time', () => {
  const swapped = pictures.slice(0, 6); [swapped[1], swapped[2]] = [swapped[2], swapped[1]]; const top = boxes(whole(mp4([{ kind: 'video', codec: 'avc1', about: new Uint8Array(4), chunks: swapped, width: 8, height: 8 }]))), c = find(top, 'moov/trak/mdia/minf/stbl/ctts').body, off: number[] = []; for (let i = 0; i < c.getUint32(4); i++) for (let k = c.getUint32(8 + i * 8); k--;) off.push(c.getUint32(12 + i * 8));
  assert.deepEqual(off.map((x, i) => Math.round((x + i * 3000 - find(top, 'moov/trak/edts/elst').body.getUint32(12)) / 3000)), [0, 2, 1, 3, 4, 5]);
});
test('a song begins so that it swells after the great moment', () => {
  const rate = 1000, song = new Float32Array(120 * rate).map((_, i) => (i > 70 * rate ? .8 : .2) * Math.sin(i)); const from = cue(song, rate, 40, 20); assert(Math.abs(from + 20 - 70) <= 1.5, `${from}`); assert.equal(cue(song.subarray(0, 10 * rate), rate, 40, 20), 0);
});

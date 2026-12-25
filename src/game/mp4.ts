// Packs finished pictures and sound into an mp4 file that starts playing at once. Knows nothing of the page, so it can be tested without one.
export interface Chunk { data: Uint8Array; /** when it is shown, and for how long, in microseconds */ at: number; long: number; key: boolean }
export interface Track { kind: 'video' | 'audio'; /** avc1, mp4a or Opus */ codec: string; /** what the encoder says about itself: avcC, AudioSpecificConfig or OpusHead */ about: Uint8Array; chunks: Chunk[]; width?: number; height?: number; rate?: number; channels?: number }

type Part = Uint8Array | number[];
const u8 = (...n: number[]) => n, u16 = (...n: number[]) => n.flatMap(x => [x >> 8 & 255, x & 255]), u32 = (...n: number[]) => n.flatMap(x => [x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255]);
const text = (s: string) => [...s].map(c => c.charCodeAt(0));
function join(parts: Part[]): Uint8Array { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; }
const box = (name: string, ...parts: Part[]) => { const body = join(parts); return join([u32(body.length + 8), text(name), body]); };
const full = (name: string, version: number, flags: number, ...parts: Part[]) => box(name, u32(version << 24 | flags), ...parts);
/** Equal neighbours written once, with how many there are. */
function runs(list: number[]) { const out: number[][] = []; for (const x of list) if (out.at(-1)?.[1] === x) out.at(-1)![0]++; else out.push([1, x]); return [u32(out.length), ...out.map(q => u32(...q))]; }
const SQUARE = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000), CLOCK = 90000;

function describe(t: Track): Uint8Array {
  if (t.kind === 'video') return box('avc1', u8(0, 0, 0, 0, 0, 0), u16(1), new Uint8Array(16), u16(t.width!, t.height!), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', t.about), box('colr', text('nclx'), u16(1, 1, 1), u8(0)));
  const head = [u8(0, 0, 0, 0, 0, 0), u16(1), new Uint8Array(8), u16(t.channels!, 16, 0, 0), u32(t.rate! * 65536 >>> 0)];
  if (t.codec === 'Opus') { // the same facts as in an OpusHead, but with the big end first
    const v = new DataView(t.about.buffer, t.about.byteOffset, t.about.length), known = t.about.length >= 19;
    return box('Opus', ...head, box('dOps', u8(0, t.channels!), u16(known ? v.getUint16(10, true) : 312), u32(known ? v.getUint32(12, true) : t.rate!), u16(0), u8(0)));
  }
  const tag = (id: number, ...parts: Part[]) => { const body = join(parts); return join([u8(id, 0x80, 0x80, 0x80, body.length), body]); };
  return box('mp4a', ...head, full('esds', 0, 0, tag(3, u16(1), u8(0), tag(4, u8(0x40, 0x15, 0, 0, 0), u32(256000, 192000), tag(5, t.about)), tag(6, u8(2)))));
}
/** The file in pieces, to be handed to a Blob. */
export function mp4(tracks: Track[]): Uint8Array[] {
  tracks = tracks.filter(t => t.chunks.length);
  // pictures and sound take turns, half a second each, so that a player never has to fetch far ahead
  const plan = tracks.map(t => { const groups: number[][] = []; let end = -1; t.chunks.forEach((c, i) => { if (c.at >= end) { groups.push([]); end = c.at + 5e5; } groups.at(-1)!.push(i); }); return groups; });
  const order = plan.flatMap((groups, k) => groups.map((g, j) => ({ k, j, at: tracks[k].chunks[g[0]].at, size: g.reduce((n, i) => n + tracks[k].chunks[i].data.length, 0) }))).sort((a, b) => a.at - b.at || a.k - b.k);
  const secs = (us: number) => Math.round(us * CLOCK / 1e6), ends = tracks.map(t => t.chunks.reduce((n, c) => Math.max(n, c.at + c.long), 0)), all = Math.max(...ends);
  const moov = (from: number) => {
    const starts = plan.map(g => new Array<number>(g.length)); let at = from; for (const o of order) { starts[o.k][o.j] = at; at += o.size; }
    const traks = tracks.map((t, k) => {
      const { chunks } = t, video = t.kind === 'video';
      // an encoder may hand over a picture before one that is shown earlier, so each has its place in the file and its time on the screen
      const shown = chunks.map(c => secs(c.at)), read = [...shown].sort((a, b) => a - b), late = shown.reduce((n, x, i) => Math.max(n, read[i] - x), 0), long = read.map((x, i) => (i + 1 < read.length ? read[i + 1] : secs(ends[k])) - x), off = shown.map((x, i) => x - read[i] + late), keys = chunks.flatMap((c, i) => c.key ? [i + 1] : []);
      let last = -1; const per = plan[k].flatMap((g, i) => { if (g.length === last) return []; last = g.length; return [[i + 1, last, 1]]; });
      const table = box('stbl', full('stsd', 0, 0, u32(1), describe(t)), full('stts', 0, 0, ...runs(long)), ...(off.some(x => x) ? [full('ctts', 0, 0, ...runs(off))] : []), ...(video ? [full('stss', 0, 0, u32(keys.length), ...keys.map(x => u32(x)))] : []),
        full('stsc', 0, 0, u32(per.length), ...per.map(x => u32(...x))), full('stsz', 0, 0, u32(0, chunks.length), ...chunks.map(c => u32(c.data.length))), full('stco', 0, 0, u32(plan[k].length), ...starts[k].map(x => u32(x))));
      return box('trak', full('tkhd', 0, 3, u32(0, 0, k + 1, 0, secs(ends[k]), 0, 0), u16(0, 0, video ? 0 : 0x100, 0), SQUARE, u32((t.width ?? 0) * 65536, (t.height ?? 0) * 65536)), ...(late ? [box('edts', full('elst', 0, 0, u32(1, secs(ends[k]), late), u16(1, 0)))] : []),
        box('mdia', full('mdhd', 0, 0, u32(0, 0, CLOCK, secs(ends[k])), u16(0x55c4, 0)), full('hdlr', 0, 0, u32(0), text(video ? 'vide' : 'soun'), u32(0, 0, 0), text(video ? 'Pictures\0' : 'Sound\0')),
          box('minf', video ? full('vmhd', 0, 1, u16(0, 0, 0, 0)) : full('smhd', 0, 0, u16(0, 0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), table)));
    });
    return box('moov', full('mvhd', 0, 0, u32(0, 0, CLOCK, secs(all), 0x10000), u16(0x100, 0), u32(0, 0), SQUARE, new Uint8Array(24), u32(tracks.length + 1)), ...traks);
  };
  const type = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41')), size = order.reduce((n, o) => n + o.size, 0), front = type.length + moov(0).length + 8;
  return [type, moov(front), join([u32(size + 8), text('mdat')]), ...order.flatMap(o => plan[o.k][o.j].map(i => tracks[o.k].chunks[i].data))];
}

// A castle packed into a web address. The part after # is never sent to the server, so nothing leaves the players' machines but the link itself.
const HASH = '#castle=', MOST = 4e6;
const pipe = (b: BufferSource, t: { readable: ReadableStream; writable: WritableStream }) => new Blob([b]).stream().pipeThrough(t as ReadableWritablePair<Uint8Array, BufferSource>);
export async function pack(text: string): Promise<string> {
  const b = new Uint8Array(await new Response(pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw'))).arrayBuffer());
  let s = ''; for (const c of b) s += String.fromCharCode(c);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** Throws on anything that is not a packed castle. Stops reading early, since a tiny link can unpack to something enormous. */
export async function unpack(code: string): Promise<string> {
  const raw = atob(code.replace(/-/g, '+').replace(/_/g, '/')), read = pipe(Uint8Array.from(raw, c => c.charCodeAt(0)), new DecompressionStream('deflate-raw')).getReader(), dec = new TextDecoder();
  let out = ''; for (;;) { const { done, value } = await read.read(); if (done) return out + dec.decode(); out += dec.decode(value, { stream: true }); if (out.length > MOST) { void read.cancel(); throw new Error('too large'); } }
}
export const linked = () => location.hash.startsWith(HASH) ? location.hash.slice(HASH.length) : null;
export const linkTo = async (text: string) => location.origin + location.pathname + HASH + await pack(text);

const TYPES = ['video/mp4;codecs=avc1.4D0028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
export const canFilm = () => typeof VideoEncoder !== 'undefined' || typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
/** Films what the canvas shows until the returned function is called. That gives back the finished file. Its size must not change meanwhile: an mp4 made this way keeps the first one, and every later picture falls to pieces. */
export function film(canvas: HTMLCanvasElement, name = 'collapse'): () => Promise<File> {
  const type = TYPES.find(t => MediaRecorder.isTypeSupported(t)), stream = canvas.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 }), parts: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  const ended = new Promise<void>(r => { rec.onstop = () => r(); rec.onerror = () => r(); }); rec.start();
  return async () => { if (rec.state !== 'inactive') rec.stop(); await ended; stream.getTracks().forEach(t => t.stop()); const kind = (type ?? 'video/webm').split(';')[0]; if (!parts.length) throw new Error('nothing was filmed'); return new File(parts, `last-bell-${name}.${kind.slice(6)}`, { type: kind }); };
}

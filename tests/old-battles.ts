// Battles as they were fought when the kills in headsman.ts were made (commit f220e0c), kept whole. The kills are drawn from the recording alone,
// so a test of one of them needs that very fight: seed, blow and where everybody stood. The same seed is fought out differently each time the rules of the battle change.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { Simulation } from '../src/sim/sim.ts';

type Out = ReturnType<Simulation['drain']>;
const file = (name: string) => new URL(`./old-battles/${name}.json.gz`, import.meta.url), SHORT = 'int16:', FOREVER = 'forever';
export const pack = (out: Out) => gzipSync(JSON.stringify(out, (_, v) => v instanceof Int16Array ? SHORT + Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64') : v === Infinity ? FOREVER : v), { level: 9 });
const unpack = (b: Buffer): Out => JSON.parse(gunzipSync(b).toString(), (_, v) => v === FOREVER ? Infinity : typeof v === 'string' && v.startsWith(SHORT) ? new Int16Array(Uint8Array.from(Buffer.from(v.slice(SHORT.length), 'base64')).buffer) : v);
/** What the battle had told after so many ticks. */
export function upTo(o: Out, ticks: number): Out {
  const till = <T extends { tick: number }>(l: T[]) => l.filter(e => e.tick <= ticks);
  return { ...o, frames: till(o.frames), events: till(o.events), notes: till(o.notes), aims: till(o.aims), wounds: till(o.wounds), moods: till(o.moods), bodies: o.bodies.filter((b, i, all) => b.born <= ticks && (b.died <= ticks || all.findIndex(a => a.slot === b.slot) === i) /* whoever is gone by the end is told of twice */).map(b => b.died > ticks ? { ...b, died: Infinity } : b) };
}
/** One of them, or nothing if there is none of that name: then it is to be fought out now. */
export const oldBattle = (name: string, ticks: number) => existsSync(file(name)) ? upTo(unpack(readFileSync(file(name))), ticks) : undefined;

// Reads the battles a person fought, and fights them again. See docs/play-log.md.
// node --experimental-strip-types tools/play-log.ts [file or folder ...]          what happened, siege by siege and ground by ground
// node --experimental-strip-types tools/play-log.ts [file or folder ...] --again  the same castles, orders and raids under the rules of today. Add a number for only the last so many
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Play } from '../src/game/playLog.ts';
import { survivalScenario } from '../src/sim/survival.ts';
import { timeOf } from '../src/sim/tune.ts';

const folder = () => process.env.BELL_SAVES || join(homedir(), 'The Last Bell Saves');
/** Saves of one battle each, and exported files with a battle on every line. */
export function read(paths: string[]): Play[] {
  const files = paths.flatMap(p => statSync(p).isDirectory() ? readdirSync(p, { recursive: true }).map(String).filter(n => /(^|[\\/])play [^\\/]*\.bell$/.test(n) && !/(^|[\\/])backups[\\/]/.test(n)).map(n => join(p, n)) : [p]), out = new Map<string, Play>();
  for (const f of files) for (const l of readFileSync(f, 'utf8').split('\n')) if (l.trim()) try { const x = JSON.parse(l) as Play; if (x?.v === 1) out.set(x.at + x.seed, x); } catch { console.error(`Skipped a damaged line in ${f}`); }
  return [...out.values()].sort((a, b) => a.at < b.at ? -1 : 1);
}
const pad = (x: unknown, n: number) => String(x).padEnd(n), num = (x: unknown, n: number) => String(x).padStart(n), clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0;
const place = (p: Play) => `${p.map} ${p.level ?? ''} ${p.army ?? ''}${p.merciless ? ' merciless' : ''}`;

/** Every siege with its waves, then how far each ground let people come. */
export function report(all: Play[]): string {
  const out: string[] = [], sieges = new Map<string, Play[]>(), yards = all.filter(p => p.mode !== 'survival');
  for (const p of all) if (p.mode === 'survival') { const k = `${p.seed} ${place(p)}${p.practice ? ' practice' : ''}`; sieges.set(k, [...sieges.get(k) ?? [], p]); }
  for (const [k, list] of sieges) {
    out.push(`\n${k.replace(/^\d+ /, '')} (${list[0].at.slice(0, 10)}, seed ${list[0].seed}, build ${[...new Set(list.map(p => p.build))].join(' ')})`, '  wave end   time  castle left over  paid  rebuild  people     raiders  orders  worst');
    for (const p of list) { const c = p.credits!, t = p.tally; out.push(`  ${num(p.wave, 4)} ${pad(p.end, 5)} ${num(clock(p.seconds), 5)} ${num(p.worth, 6)} ${num(c.before, 9)} ${num(c.earned, 5)} ${num(c.rebuild, 8)}  ${pad(`${p.people.before} -> ${p.people.after ?? '?'}`, 10)} ${pad(t ? `${t.raid[0]}/${t.raid[1]}` : '?', 8)} ${num(Object.values(p.orders).reduce((a, b) => a + b, 0), 5)}   ${p.harm?.[0] ? `${p.harm[0].who} ${p.harm[0].people}` : ''}${p.end === 'lost' ? `  (${p.reason})` : ''}`); }
  }
  const grounds = new Map<string, Play[][]>(); for (const l of sieges.values()) if (!l[0].practice) { const k = place(l[0]); grounds.set(k, [...grounds.get(k) ?? [], l]); }
  if (grounds.size) out.push('\nBy ground           (held: waves held in the middle one of its sieges. left over: credits nobody spent before a wave, the middle one)', `  ${pad('', 34)} sieges  lost  held  left over  people lost a wave`);
  for (const [k, list] of [...grounds].sort(([a], [b]) => a < b ? -1 : 1)) { const waves = list.flat().filter(p => p.end !== 'left'); out.push(`  ${pad(k, 34)} ${num(list.length, 6)} ${num(list.filter(l => l.some(p => p.end === 'lost')).length, 5)} ${num(middle(list.map(l => new Set(l.filter(p => p.end === 'held').map(p => p.wave)).size)), 5)} ${num(middle(waves.map(p => p.credits!.before)), 10)} ${num((waves.reduce((n, p) => n + (p.tally?.home[0] ?? 0), 0) / Math.max(1, waves.length)).toFixed(1), 20)}`); }
  if (yards.length) out.push('\nOther yards', ...yards.map(p => `  ${p.at.slice(0, 16)} ${pad(`${p.mode} ${p.yard}${p.wave ? ` wave ${p.wave}` : ''}`, 30)} ${pad(p.end, 5)} ${num(clock(p.seconds), 6)}  ${p.reason}`));
  return out.join('\n');
}
/** The battle as it would go now. Under the rules it was fought by it comes out the same to the tick. */
export async function again(p: Play) {
  if (!p.start) return null; const { run } = await import('../tests/lab.ts'), r = run(p.start.blueprint, survivalScenario(p.start), { script: p.commands }), out = { end: r.result!.won ? 'held' : 'lost', reason: r.result!.reason, seconds: +timeOf(r.result!.tick).toFixed(1), left: r.sim.survey().units.length };
  (r.sim as { free?: () => void }).free?.(); return out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), at = args.indexOf('--again'), last = at < 0 ? 0 : Number(args[at + 1]) || Infinity, paths = at < 0 ? args : args.slice(0, at), all = read(paths.length ? paths : [folder()]);
  if (!all.length) console.log('No battles found. They are kept from the first one fought with a build that has the play log.');
  else if (at < 0) console.log(report(all));
  else for (const p of all.filter(p => p.start && p.end !== 'left').slice(last === Infinity ? 0 : -last)) { const r = (await again(p))!; console.log(`${p.at.slice(0, 16)} ${pad(place(p), 30)} wave ${num(p.wave, 2)}  was ${pad(p.end, 5)} ${clock(p.seconds)} with ${p.people.after} left (${p.build})  now ${pad(r.end, 5)} ${clock(r.seconds)} with ${r.left}${r.end === p.end ? '' : `   CHANGED: ${r.reason}`}`); }
  process.exit();
}

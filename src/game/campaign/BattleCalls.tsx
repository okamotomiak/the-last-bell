import { useEffect } from 'react';
import { actOf, chapter } from '../../sim/campaign.ts';
import { HZ, timeOf } from '../../sim/tune.ts';
import { reading, play } from '../sound.ts';
import { useGame, order } from '../store.ts';
import { voiceFile } from './reel.ts';
import { battleLines, sights, turningPoints } from './calls.ts';
import type { Recording } from '../recording.ts';
import type { Line } from './script.ts';

const LASTS = 4;
/** The latest first sight at this moment. Nobody shouts over their own warning of a second before. */
function sighted(r: Recording, slot: number, cursor: number) {
  let latest: { line: Line; key: string; delay: number } | undefined;
  for (const { sight, line, after = 0 } of sights[slot] ?? []) {
    const engine = r.scenario.engines?.find((e) => e.id === sight);
    const at =
      (engine
        ? (engine.t ?? 0)
        : timeOf(
            r.events.find((e) => (e.type === 'spawn' ? e.id === sight : e.type === 'order' && e.id === 'bell' && e.other === sight))
              ?.tick ?? Infinity,
          )) + after;
    const delay = timeOf(cursor) - at;
    if (delay >= 0 && delay < LASTS && delay < (latest?.delay ?? LASTS)) latest = { line, key: line.join('-'), delay };
  }
  return latest;
}
// Use the recorded event tick. A replay jump must never read a line from
// the future, and several hits in one volley must not produce a chorus.
export function callAt(r: Recording, cursor: number) {
  const slot = chapter(r.scenario.id);
  const act = actOf(slot),
    seen = sighted(r, slot, cursor);
  if (act === 1) return seen;
  const lines = battleLines[act],
    mid = r.scenario.duration / 2;
  const age = timeOf(cursor) - mid;
  for (let i = r.commands.length - 1; i >= 0; i--) {
    const { cmd, tick } = r.commands[i];
    const delay = (cursor - tick) / HZ;
    if (delay > 2.3) break;
    if (delay < 0 || cmd.type !== 'road') continue;
    const line: Line =
      cmd.action === 'rally'
        ? [slot === 11 || slot === 13 ? 'Varen' : 'Teodor', 'With me!']
        : cmd.action === 'patch'
          ? ['Teodor', 'Patch it, quickly!']
          : ['', r.scenario.tollUpgrade ? 'The old song slows the raiders.' : 'The toll slows the raiders.'];
    return { key: cmd.action, delay, line };
  }
  if (seen) return seen;
  const midLines = turningPoints[slot];
  if (midLines && age >= 0) {
    const n = slot === 12 ? (age >= 10 ? 2 : age >= 4 ? 1 : 0) : 0;
    const offset = [0, 4, 10][n];
    if (age - offset < (n === 1 ? 6 : 4)) return { line: midLines[n], key: 'mid-' + n, delay: age - offset };
  }
  if (age >= 2 && age < 5.6 && slot === 13) return { key: 'tower', line: lines[6], delay: age - 2 };
  for (let i = r.events.length - 1; i >= 0; i--) {
    const e = r.events[i],
      delay = (cursor - e.tick) / HZ;
    if (delay > 3.25) break;
    if (delay < 0) continue;
    let line: Line | undefined;
    if (e.type === 'capture-start') line = lines[act === 2 ? 4 : 7];
    else if (e.type === 'captured') line = lines.at(-1);
    else if (e.type === 'win') line = lines.at(-2);
    else if (e.type === 'delivered' && slot === 10) line = lines[2];
    else if (e.type === 'down' && e.id.startsWith('refugee-')) line = lines[3];
    else if (e.type === 'fracture' && slot === 8 && e.observed.includes('ground gave way')) line = lines[6];
    else if (e.type === 'breach') line = lines[act === 2 ? 5 : 8];
    else if (e.type === 'spawn' && e.id === 'troll-1') line = lines[3];
    else if (e.type === 'spawn' && e.id === 'warg-1') line = lines[2];
    else if (e.type === 'down' && e.id === 'troll-1') line = lines[7];
    if (line) return { line, key: line.join('-'), delay };
  }
  if (slot === 11 && age >= -2.5 && age < 0) return { line: lines[4], key: 'palisade', delay: age + 2.5 };
  if (slot === 12 && age >= 14 && age < 17) return { line: lines[5], key: 'pack', delay: age - 14 };
  if (slot === 10 && age >= -14 && age < -11) return { line: lines[1], key: 'song', delay: age + 14 };
}
export function BattleCalls({ r, cursor }: { r: Recording; cursor: number }) {
  const volume = useGame((g) => (g.sound && g.playing && !g.journey.muted ? g.voice / 100 : 0));
  const cue = callAt(r, cursor);
  const file = cue && voiceFile(...cue.line);
  const toll =
    (cue?.key === 'toll' && cue.delay < 0.35) ||
    (r.scenario.tollUpgrade &&
      timeOf(cursor) >= r.scenario.duration / 2 &&
      timeOf(cursor) < r.scenario.duration / 2 + 0.35);
  useEffect(() => {
    if (toll && volume) play('toll', 0.31 * volume, 0, 0.84);
  }, [toll, volume]);
  useEffect(() => {
    if (!file || !volume || !cue) return;
    let cancelled = false,
      stop: (() => void) | undefined;
    const offset = cue.delay;
    void reading(file).then((take) => {
      if (!cancelled && take && offset < take.duration) stop = take.start(offset, volume).stop;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [file, volume, r]);
  return cue ? (
    <aside className="edrun-order road-call" role="status">
      <strong>{cue.line[0]}</strong> {cue.line[1]}
    </aside>
  ) : null;
}

export function RoadOrders({ r }: { r: Recording }) {
  return (
    <div className="gates" aria-label="Campaign abilities">
      {(
        [
          ['rally', 'Rally', 'Attack faster for six seconds'],
          ['patch', 'Mend', 'Repair up to 40% of wear on standing defenses'],
          ['toll', 'Toll', 'Slow raiders for ' + (r.scenario.tollUpgrade ? 8 : 4) + ' seconds'],
        ] as const
      ).map(([action, label, hint]) => {
        const used = r.commands.some(({ cmd }) => cmd.type === 'road' && cmd.action === action);
        return (
          <button
            key={action}
            type="button"
            className="btn"
            disabled={used}
            title={hint + '. Once per defense.'}
            onClick={() => order({ type: 'road', action })}
          >
            {label}
            {used ? ' ✓' : ''}
          </button>
        );
      })}
    </div>
  );
}

// The scores of the tests in the Trap designer, beside the test and as a list of every run.
import { bestOf, changes, comparable, finished, verdict, type RunScore, type TestRun } from '../testRuns.ts';
import type { Opponent } from '../designerTest.ts';
import { FOLK, INFERNAL, type InfernalKind } from '../../sim/roster.ts';

const FOES: Record<Opponent, string> = { scout: 'Soldier', squad: 'Squad', zombies: 'Zombies', troll: 'Troll', golem: 'Golem', dornak: 'Dornak', zombear: 'Zombie bear', ...Object.fromEntries(INFERNAL.map((k) => [k, FOLK[k].name])) as Record<InfernalKind, string> };
const ROWS: [string, (s: RunScore) => string][] = [
  ['Out of the fight', (s) => `${s.out} of ${s.raiders}`],
  ['Hurt, still up', (s) => '' + s.hurt],
  ['Knocked down', (s) => '' + s.knocked],
  ['Wounds in all', (s) => '' + s.wounds],
  ['First one out', (s) => (s.first === undefined ? '–' : s.first.toFixed(1) + ' s')],
];

/** The running test next to the last one like it, and next to the best. */
export function RunCompare({ now, runs, live, open }: { now: TestRun; runs: readonly TestRun[]; live: boolean; open: () => void }) {
  const like = comparable(runs, now.key), last = like.at(-1), best = bestOf(like), top = best && best !== last ? best : undefined;
  const say = last && verdict(now.score, last, live);
  return (
    <div className="run-compare">
      <table>
        <thead><tr><td /><th scope="col">Run {now.n}</th>{last && <th scope="col">Run {last.n}{!top && like.length > 1 && <small>best</small>}</th>}{top && <th scope="col">Run {top.n}<small>best</small></th>}</tr></thead>
        <tbody>{ROWS.map(([label, read]) => (
          <tr key={label}><th scope="row">{label}</th><td>{read(now.score)}</td>{last && <td>{read(last.score)}</td>}{top && <td>{read(top.score)}</td>}</tr>
        ))}</tbody>
      </table>
      <p data-mood={say?.mood}>{say ? say.text : runs.length ? 'First run with this enemy, start, path and wind.' : 'Change your trap and test again to compare.'}</p>
      {runs.length > 0 && <button type="button" className="btn" onClick={open}>All runs</button>}
    </div>
  );
}

/** Every run since this plan was opened, the newest first. */
export function RunList({ runs, now, use }: { runs: readonly TestRun[]; now?: TestRun; use?: (run: TestRun) => void }) {
  const all = now ? [...runs, now] : runs;
  return (
    <div className="run-list">
      <p>Only runs with the same enemy, start, path and wind are compared.</p>
      <ol>
        {[...all].reverse().map((r) => {
          const like = comparable(all, r.key), last = like[like.indexOf(r) - 1], before = all[all.indexOf(r) - 1], live = r === now, s = r.score;
          const say = last && verdict(s, last, live);
          return (
            <li key={r.n}>
              <div>
                <b>Run {r.n} · {FOES[r.opponent]}{like.length > 1 && bestOf(like) === r && <em>Best</em>}</b>
                <span>{s.out} of {s.raiders} out of the fight · {s.hurt} hurt · {s.knocked} knocked down</span>
                {say && <strong data-mood={say.mood}>{say.text}</strong>}
                <small>{[before && changes(before.bp, r.bp), live ? 'Running now' : !finished(s) && `Stopped at ${s.ran.toFixed(0)} s`, r.helped && 'You worked it by hand'].filter(Boolean).join(' · ')}</small>
              </div>
              {use && !live && <button type="button" className="btn" aria-label={`Go back to the build of run ${r.n}`} onClick={() => use(r)}>Use this build</button>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

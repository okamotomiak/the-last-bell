// The scores of the tests in the Trap designer, beside the test and as a list of every run.
import { bestOf, changes, comparable, finished, verdict, type RunScore, type TestRun } from '../testRuns.ts';
import { likelyReset, resetChange, resetText } from '../resetCost.ts';
import { cost } from '../../sim/model.ts';
import { priceOf, priceText } from '../../sim/village.ts';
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
export function RunCompare({ now, runs, live, village, open }: { now: TestRun; runs: readonly TestRun[]; live: boolean; /** prices in goods, as the Long Siege has them */ village: boolean; open: () => void }) {
  const like = comparable(runs, now.key), last = like.at(-1), best = bestOf(like), top = best && best !== last ? best : undefined;
  const say = last && verdict(now.score, last, live);
  return (
    <div className="run-compare">
      <table>
        <thead><tr><td /><th scope="col">Run {now.n}</th>{last && <th scope="col">Run {last.n}{!top && like.length > 1 && <small>best</small>}</th>}{top && <th scope="col">Run {top.n}<small>best</small></th>}</tr></thead>
        <tbody>{ROWS.map(([label, read]) => (
          <tr key={label}><th scope="row">{label}</th><td>{read(now.score)}</td>{last && <td>{read(last.score)}</td>}{top && <td>{read(top.score)}</td>}</tr>
        ))}
          {now.reset && <tr><th scope="row">Reset cost</th>{[now, last, top].map((r, i) => r && <td key={i}>{r.reset ? resetText(r.reset, village) : '–'}</td>)}</tr>}
        </tbody>
      </table>
      <p data-mood={say?.mood}>{say ? [say.text, !live && !village && resetChange(now.reset, last!.reset)].filter(Boolean).join(' ') : runs.length ? 'First run with this enemy, start, path and wind.' : 'Change your trap and test again to compare.'}</p>
      <LikelyReset now={now} runs={runs} village={village} />
      {runs.length > 0 && <button type="button" className="btn" onClick={open}>All runs</button>}
    </div>
  );
}

/** What each use of this build is likely to cost, and which parts make that up. */
function LikelyReset({ now, runs, village }: { now: TestRun; runs: readonly TestRun[]; village: boolean }) {
  const q = likelyReset([...runs, now], now.bp); if (!q) return null;
  const free = !q.lines.length, price = resetText(q, village), tests = q.runs === 1 ? '1 test' : `${q.runs} tests`;
  return (
    <section className="likely-reset" aria-label="Likely reset cost">
      <h3>Likely reset cost <b>{free ? 'Free' : village ? price : `${price} ${q.credits === 1 ? 'credit' : 'credits'}`}</b></h3>
      {free ? <p>{q.soFar ? 'Nothing has broken so far.' : `Nothing broke in ${tests} of this build.`}</p> : <>
        <ul>{q.lines.map((l) => (
          <li key={l.name + l.hits}><span>{l.name}{l.n > 1 && ` × ${l.n}`}{q.runs > 1 && <small>{l.hits === q.runs ? 'every time' : `${l.hits} of ${q.runs} tests`}</small>}</span><b>{resetText(l, village)}</b></li>
        ))}</ul>
        <p>{q.soFar ? 'So far, from one test that has not run to its end.' : `For each use, from ${tests} of this build.`} Building it costs {village ? priceText(priceOf(now.bp)) : cost(now.bp)}.</p>
      </>}
    </section>
  );
}

/** Every run since this plan was opened, the newest first. */
export function RunList({ runs, now, village, use }: { runs: readonly TestRun[]; now?: TestRun; village: boolean; use?: (run: TestRun) => void }) {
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
                <small>{[r.reset && (r.reset.credits ? `Costs ${resetText(r.reset, village)} to reset` : 'Free to reset'), before && changes(before.bp, r.bp), live ? 'Running now' : !finished(s) && `Stopped at ${s.ran.toFixed(0)} s`, r.helped && 'You worked it by hand'].filter(Boolean).join(' · ')}</small>
              </div>
              {use && !live && <button type="button" className="btn" aria-label={`Go back to the build of run ${r.n}`} onClick={() => use(r)}>Use this build</button>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

'use client';
import { useEffect, useRef, useState } from 'react';
import { CAMPAIGN, routes } from '../../sim/campaign.ts';
import { useGame } from '../store.ts';
import { Icon } from '../ui/icons.tsx';
import { usePick } from '../ui/bits.tsx';
import { before, after } from './script.ts';
import { bonus, held, nextStop, reached } from './journey.ts';
import MapView from './Map.tsx';

const sites = [
  ['gate', 'Kingsbell', 'Hold the west gate until the last cart is out.'],
  ['mill', 'The Bellmarch', 'Defend the bridge while the millers join you.'],
  ['fields', 'The Bellmarch', 'Keep the torch bearers away from the column.'],
  ['ford', 'The Greywater', 'Survive the volleys and cross the border.'],
  ['abbey', 'The Bellmarch', 'Save the monks who taught both princes. Earn one hero point.'],
];
const title = (stop: number) => CAMPAIGN[routes[stop - 1]].name;
export default function Campaign() {
  const { journey: j, checkpoint, set, open, storageOk } = usePick('journey', 'checkpoint', 'set', 'open', 'storageOk');
  const [view, setView] = useState<'road' | 'kingdom' | 'near'>('road');
  const [reset, recenter] = useState(0),
    [entering, enter] = useState(false);
  const [peek, select] = useState(j.stop);
  const [journal, read] = useState(false);
  const [advance, march] = useState(false);
  const storytelling = j.screen === 'before' || j.screen === 'after';
  const complete = j.screen === 'complete';
  const stop = storytelling ? j.stop : peek;
  const available = reached(j, stop),
    done = held(j, stop),
    end = j.screen === 'after';
  const pages = (end ? after : before)[j.stop],
    index = Math.min(j.page, pages.length - 1),
    page = pages[index];
  const [shot, region, text] = sites[stop - 1];
  const heading = storytelling ? page.location : complete ? 'Beyond the Greywater' : title(stop);
  const playingShot = storytelling ? page.shot : complete ? 'north' : view === 'near' ? shot : view;
  const goMap = (n = stop) => {
    march(!journal && end && j.stop === j.wins && n === nextStop(j));
    select(n);
    read(false);
    setView('road');
    recenter((v) => v + 1);
    checkpoint({ stop: n, screen: 'map', page: 0 });
  };
  const start = (isAfter = false, review = false) => {
    if (!available || (isAfter && !done)) return;
    march(false);
    read(review);
    checkpoint({ stop, screen: isAfter ? 'after' : 'before', page: 0 });
  };
  const build = () => {
    if (entering || !available) return;
    enter(true);
    void open(routes[stop - 1]).finally(() => enter(false));
  };
  const proceed = () => {
    if (journal) return goMap();
    if (!end) return build();
    if (j.stop === 4) return checkpoint({ screen: 'complete', page: 0 });
    goMap(nextStop(j));
  };
  const next = () => (index === pages.length - 1 ? proceed() : checkpoint({ page: index + 1 }));
  const prev = () => (index ? checkpoint({ page: index - 1 }) : goMap());
  const home = () => set({ screen: 'title' });
  const buttons = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (buttons.current) buttons.current.scrollTop = 0;
  }, [index, storytelling, stop]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || useGame.getState().dialog || e.defaultPrevented || entering) return;
      if ((e.target as HTMLElement)?.closest('select,input,summary') && e.key !== 'Escape') return;
      if ((e.target as HTMLElement)?.closest('button') && ['Enter', ' '].includes(e.key)) return;
      if (e.key === 'Escape') {
        if (storytelling || complete) goMap();
        else if (view !== 'road') {
          march(false);
          setView('road');
        } else home();
      } else if (storytelling && ['ArrowRight', 'Enter', ' '].includes(e.key)) next();
      else if (storytelling && e.key === 'ArrowLeft') prev();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const map = !complete && !storytelling;
  const again = done || j.begun.includes(stop);
  const saved = routes.reduce((sum, id, i) => sum + (held(j, i + 1) ? CAMPAIGN[id].convoy! : 0), 0);
  return (
    <section className="edrun" data-reading={!map}>
      <header className="road-top">
        <button className="btn" onClick={() => (map ? home() : goMap())} disabled={entering}>
          <Icon n="back" /> {map ? 'Title' : 'Map'}
        </button>
        <div>
          <span className="story-kicker">Act I</span>
          <h1>The Night of the Bell</h1>
        </div>
        <div className="road-score">
          {!storageOk && <span className="bad">Not saving</span>}
          {j.abbey && (
            <span className="good" title="Seven extra credits at the fields and ford">
              +1 hero point
            </span>
          )}
          <span className="num">
            {j.wins} / 4 <span>held</span>
          </span>
        </div>
      </header>
      <div className="landscape" data-view={playingShot}>
        <MapView advance={advance} shot={playingShot} reset={reset} wins={j.wins} />
        <div className="road-pins" hidden={!map || view === 'near'}>
          {routes.map((id, i) => {
            const n = i + 1,
              can = reached(j, n);
            return (
              <button
                key={id}
                data-stop={n}
                data-current={n === nextStop(j)}
                data-pursuit={n === j.wins}
                data-held={held(j, n)}
                data-locked={!can}
                aria-pressed={n === stop}
                aria-label={title(n) + (can ? '' : ' locked')}
                title={title(n)}
                onClick={() => {
                  march(false);
                  select(n);
                }}
              >
                <b>
                  {held(j, n) ? (
                    '✓'
                  ) : !can ? (
                    n === 5 ? (
                      '✦'
                    ) : (
                      n
                    )
                  ) : n === 5 ? (
                    '✦'
                  ) : n === nextStop(j) ? (
                    <Icon n="bell" size={23} />
                  ) : (
                    n
                  )}
                </b>
                <span>{n === 5 ? 'Hearth Abbey' : title(n)}</span>
              </button>
            );
          })}
        </div>
        {map && (
          <div className="road-tools">
            <button
              className="btn"
              aria-pressed={view === 'kingdom'}
              onClick={() => {
                march(false);
                setView(view === 'kingdom' ? 'road' : 'kingdom');
              }}
            >
              {view === 'kingdom' ? 'West Road' : 'All Edrun'}
            </button>
            <button
              className="btn"
              aria-pressed={view === 'near'}
              onClick={() => {
                march(false);
                setView(view === 'near' ? 'road' : 'near');
              }}
            >
              {view === 'near' ? 'Map' : 'Look closer'}
            </button>
            <button className="btn" title="Reset camera" aria-label="Reset camera" onClick={() => recenter((r) => r + 1)}>
              <Icon n="undo" size={18} />
            </button>
          </div>
        )}
        <div className="atlas-key" hidden={!map || view === 'near'}>
          <span>
            <Icon n="bell" size={20} />
            The column
          </span>
          {j.wins > 0 && (
            <span>
              <i />
              Varen’s army
            </span>
          )}
          {view === 'kingdom' && <span>Mist covers unexplored land</span>}
        </div>
      </div>
      {map ? (
        <footer className="road-brief">
          <div className="destination">
            <div className="story-kicker">
              {stop === 5 ? 'Optional' : `Mission ${stop}`} · {region} {done ? ' · Held' : ''}
            </div>
            <h2>{heading}</h2>
            <p>
              {available
                ? stop === 5 && done
                  ? 'The brothers’ supplies add ' + bonus + ' credits at the fields and the ford.'
                  : text
                : `Hold ${title(stop === 5 ? 2 : stop - 1)} to open this route.`}
            </p>
          </div>
          <div className="road-options">
            <select
              aria-label="Campaign destinations"
              value={stop}
              onChange={(e) => {
                march(false);
                select(Number(e.target.value));
              }}
            >
              {routes.map((id, i) => (
                <option key={id} value={i + 1}>
                  {i === 4 ? 'Optional' : i + 1} · {CAMPAIGN[id].name}
                  {held(j, i + 1) ? ' ✓' : reached(j, i + 1) ? '' : ' (locked)'}
                </option>
              ))}
            </select>
            {again && available && (
              <div className="road-reread">
                <button onClick={() => start(false, true)}>Read opening</button>
                {done && <button onClick={() => start(true, true)}>Read ending</button>}
              </div>
            )}
          </div>
          <div className="road-go">
            <button className="go" disabled={!available || entering} onClick={() => (again ? build() : start())}>
              {entering
                ? 'Opening…'
                : !available
                  ? 'Locked'
                  : done
                    ? 'Play again'
                    : again
                      ? 'Resume defense'
                      : stop === 1
                        ? 'Begin the story'
                        : stop === 5
                          ? 'Visit the abbey'
                          : 'Enter mission'}
            </button>
            {j.wins === 4 ? (
              <button className="road-link" onClick={() => checkpoint({ screen: 'complete' })}>
                Act I report
              </button>
            ) : (
              stop !== nextStop(j) && (
                <button className="road-link" onClick={() => goMap(nextStop(j))}>
                  Go to {title(nextStop(j))}
                </button>
              )
            )}
            {stop === 3 && !j.abbey && available && (
              <button
                className="road-link"
                onClick={() => {
                  march(false);
                  select(5);
                }}
              >
                Visit Hearth Abbey first
              </button>
            )}
          </div>
        </footer>
      ) : complete ? (
        <footer className="tale ending">
          <div>
            <small className="story-kicker">Act I complete · {saved} carts safe</small>
            <h2>Beyond the Greywater</h2>
            <p>
              {j.abbey ? 'The brothers of Hearth Abbey crossed with you.' : 'The monks at Hearth Abbey still need shelter.'} The
              road continues into the Thornwild in Act II. The playtest ends here.
            </p>
          </div>
          <div className="road-go">
            <button className="go" onClick={() => goMap(j.abbey ? 4 : 5)}>
              {j.abbey ? 'Revisit the road' : 'Hearth Abbey'}
            </button>
            <button className="road-link" onClick={home}>
              Back to title
            </button>
          </div>
        </footer>
      ) : (
        <footer className="tale">
          <div className="dialogue" ref={buttons} aria-live="polite">
            <div className="story-kicker">
              {heading} · {index + 1} / {pages.length}
            </div>
            {page.lines.map(([speaker, line], i) =>
              speaker ? (
                <p key={i}>
                  <b>{speaker}</b> {line}
                </p>
              ) : page.location === 'Aldwyn’s words' ? (
                <blockquote key={i}>“{line}”</blockquote>
              ) : (
                <p className="stage-note" key={i}>
                  {line}
                </p>
              ),
            )}
          </div>
          <div className="road-go">
            <button type="button" className="go" disabled={entering} onClick={next}>
              {index + 1 < pages.length
                ? 'Next'
                : journal
                  ? 'Back to map'
                  : end
                    ? j.stop === 4
                      ? 'Finish Act I'
                      : 'Onward'
                    : 'Build defenses'}
            </button>
            <div className="road-reread">
              <button disabled={entering} onClick={prev}>
                {index ? 'Back' : 'Map'}
              </button>
              {index + 1 < pages.length && (
                <button disabled={entering} onClick={proceed}>
                  {journal ? 'Close' : end ? 'Skip scene' : 'Skip to build'}
                </button>
              )}
            </div>
          </div>
        </footer>
      )}
    </section>
  );
}

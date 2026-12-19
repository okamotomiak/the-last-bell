'use client';
import { useEffect, useMemo, useState } from 'react';
import { CAMPAIGN, routes } from '../../sim/campaign.ts';
import { useGame } from '../store.ts';
import { Icon } from '../ui/icons.tsx';
import { usePick } from '../ui/bits.tsx';
import Feast from './Feast.tsx';
import { feastShot, sequence } from './reel.ts';
import { usePlayback } from './playback.ts';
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
  const journal = !!j.journal;
  const [advance, march] = useState(false);
  const storytelling = j.screen === 'before' || j.screen === 'after';
  const complete = j.screen === 'complete';
  const stop = storytelling ? j.stop : peek;
  const available = reached(j, stop),
    done = held(j, stop),
    end = j.screen === 'after';
  const [ready, loaded] = useState(false);
  const reel = useMemo(() => sequence(j.stop, end), [j.stop, end]);
  const index = Math.max(
    0,
    reel.findIndex((c) => c.page === j.page && c.line === (j.line ?? 0)),
  );
  const cue = storytelling ? reel[index] : undefined;
  const last = index === reel.length - 1;

  const [shot, region, text] = sites[stop - 1];
  const heading = cue ? cue.location : complete ? 'Beyond the Greywater' : title(stop);
  const playingShot = cue ? (cue.id === '1b0-0' ? 'arrival' : cue.shot) : complete ? 'north' : view === 'near' ? shot : view;
  const goMap = (n = stop) => {
    march(!journal && end && j.stop === j.wins && n === nextStop(j));
    select(n);
    setView('road');
    recenter((v) => v + 1);
    checkpoint({ stop: n, screen: 'map', page: 0, journal: undefined });
  };
  const start = (isAfter = false, review = false) => {
    if (!available || (isAfter && !done)) return;
    march(false);
    checkpoint({ stop, screen: isAfter ? 'after' : 'before', page: 0, journal: review || undefined });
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
  const seek = (i: number) => checkpoint({ page: reel[i].page, line: reel[i].line });
  const next = () => (last ? proceed() : seek(index + 1));
  const prev = () => (index ? seek(index - 1) : goMap());
  const home = () => set({ screen: 'title' });
  const { frame, bar, paused, pause } = usePlayback(cue, ready && !entering, () => {
    // Endings and journal reads wait for explicit confirmation.
    if (last && (journal || end)) return;
    next();
  });
  const silentAction = cue && ['1b1-1', '1b2-0', '1b4-2', '1e0-2'].includes(cue.id);
  const jump = journal ? 'Back to map' : end ? (stop === 4 ? 'Finish Act I' : 'Onward') : 'Build defenses';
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
    <section className="edrun" data-reading={!map} data-film={storytelling} data-show-controls={paused || last}>
      {!storytelling && (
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
      )}
      <div className="landscape" data-view={playingShot}>
        <MapView destination={available ? stop : 0} advance={advance} shot={playingShot} reset={reset} wins={j.wins} frame={frame} onReady={loaded} />
        {(cue?.id === '1b0-0' || feastShot(cue)) && <Feast frame={frame} />}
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
            <h2>
              {stop === 1 && available && !again && <Icon n="bell" size={34} />} {heading}
            </h2>
            <p>
              {available
                ? stop === 5 && done
                  ? 'The brothers’ supplies add ' + bonus + ' credits at the fields and the ford.'
                  : stop === 1 && !again
                    ? 'On the eve of a coronation, a king asks his sons to ring the Old Bell together.'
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
                <button onClick={() => start(false, true)}>Replay opening</button>
                {done && <button onClick={() => start(true, true)}>Replay ending</button>}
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
        <>
          <header className="film-bar">
            <button onClick={() => goMap()} disabled={entering}>
              <Icon n="back" size={17} /> Map
            </button>
            <span className="film-place">{heading}</span>
            {!storageOk && <span className="bad">Not saving</span>}
            <button onClick={() => checkpoint({ muted: !j.muted })} aria-pressed={!!j.muted}>
              {j.muted ? 'Unmute voices' : 'Mute voices'}
            </button>
            <button onClick={proceed} disabled={entering}>
              {journal ? 'Close' : end ? 'Skip scene' : 'Skip to build'}
            </button>
          </header>
          {ready && (
            <div
              className="film-caption"
              aria-live="polite"
              key={cue!.id}
              data-saying={cue!.saying}
              data-title={cue!.id === '1b0-0'}
            >
              {silentAction ? (
                <span className="sr-only">{cue!.words}</span>
              ) : (
                <>
                  <b>{cue!.id === '1b0-0' ? 'Kingsbell' : cue!.speaker}</b>
                  <p>{cue!.saying ? '“' + cue!.words + '”' : cue!.words}</p>
                </>
              )}
            </div>
          )}
          <footer className="film-controls">
            <button disabled={entering} onClick={prev} aria-label={index ? 'Back' : 'Return to map'}>
              <Icon n="back" size={18} />
              {index ? 'Back' : 'Map'}
            </button>
            <button onClick={() => pause(!paused)} disabled={entering}>
              <Icon n={paused ? 'play' : 'pause'} size={17} />
              {paused ? 'Play' : 'Pause'}
            </button>
            <div className="film-length" aria-hidden>
              <span>
                {index + 1} / {reel.length}
              </span>
              <i>
                <div ref={bar} />
              </i>
            </div>
            <button className="film-next" disabled={entering} onClick={next}>
              {entering ? 'Opening…' : last ? jump : 'Next'} <Icon n="next" size={18} />
            </button>
          </footer>
        </>
      )}
    </section>
  );
}

'use client';
import { useEffect, useMemo, useState } from 'react';
import { CAMPAIGN, sites as allSites, ACT, HOLD, FORGE, actEnds, orderOf, slotOf, required, actOf, story, visited } from '../../sim/campaign.ts';
import { useGame } from '../store.ts';
import { Icon } from '../ui/icons.tsx';
import { usePick } from '../ui/bits.tsx';
import CampaignFilm from './Feast.tsx';
import { filmSource, sequence } from './reel.ts';
import { usePlayback } from './playback.ts';
import { bonus, defenses, held, nextStop, reached, visit } from './journey.ts';
import MapView from './Map.tsx';

const sites = [
  ['gate', 'Kingsbell', 'Hold the west gate until the last cart is out.'],
  ['mill', 'The Bellmarch', 'Defend the bridge while the millers join you.'],
  ['fields', 'The Bellmarch', 'Keep the torch bearers away from the column.'],
  ['ford', 'The Greywater', 'Survive the volleys and cross the border.'],
  ['abbey', 'The Bellmarch', 'Save the monks who taught both princes. Earn one hero point.'],
  ['wolf', 'The Thornwild', 'Hold the torchlit road against the wargs.'],
  ['stair', 'The Thornwild', 'Defend the village until the stairs come down.'],
  ['moor', 'The Thornwild', 'Build a second line before the first sinks.'],
  ['bridge', 'The Thornwild', 'Clear the gorge before Ungar brings down the crossing.'],
  ['ash', 'The Ashen Reach', 'Escort six villagers through the mist. Four must reach the yard.'],
  ['camp', 'The Ashen Reach', 'Reinforce the north wall of your brother’s camp.'],
  ['gates', 'Kingsbell', 'Keep both bells out of the hands of the dead.'],
  ['tower', 'Kingsbell', 'Hold the stair until the Old Bell can ring.'],
  ['hut', 'The Thornwild', 'Clear the snow and mend a family’s roof. Unlock the mangonel.'],
  ['forge', 'The Ashen Reach', 'Learn the old song. A stronger toll will slow the dead.'],
  ['keep', 'The Bellmarch', 'Hold the old castle until dawn, against a ram and a siege tower.'],
  ['eyrie', 'The Thornwild', 'Shield the hurt eagle until the wyvern is driven off.'],
  ['harl', 'The Ashen Reach', 'Hold the ford against Mardek’s hundred until the King’s Riders come.'],
];
const actNames = ['', 'The Night of the Bell', 'The Wild Country', 'The Return'];
const roman = ['', 'I', 'II', 'III'];
const title = (stop: number) =>
  CAMPAIGN[allSites[stop - 1]]?.name ?? (stop === HOLD ? 'Shepherd’s Hold' : 'The Bellfounder’s Forge');
export default function Campaign() {
  const { journey: j, checkpoint, set, open, storageOk } = usePick('journey', 'checkpoint', 'set', 'open', 'storageOk');
  const [view, setView] = useState<'road' | 'kingdom' | 'near'>(j.missed?.includes(j.stop) ? 'kingdom' : 'road');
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
  const chapter = complete ? j.wins / ACT : actOf(stop),
    side = visited(stop);
  const report = ['', 'Beyond the Greywater', 'Across the gorge', 'The bells of Kingsbell'][chapter];
  const endAct = end && orderOf(stop) === j.wins && actEnds(j.wins);
  const help = stop === HOLD ? 'Clear snow and mend the roof' : 'Learn the song';
  const heading = cue ? cue.location : complete ? report : title(stop);
  // Opt into the live cut while reviewing changes ahead of the next movie bake.
  const preview = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('liveCloth') === '1';
  const movie = preview ? undefined : filmSource(cue);
  const playingShot = cue
    ? cue.id === '1b0-0'
      ? 'arrival'
      : cue.shot
    : complete
      ? chapter === 1
        ? 'north'
        : chapter === 2
          ? 'ash'
          : 'city'
      : view === 'near'
        ? shot
        : view;
  const goMap = (n = stop) => {
    march(!journal && end && orderOf(j.stop) === j.wins && n === nextStop(j));
    select(n);
    // A stop the column has already passed lies outside the view of this act.
    setView(j.missed?.includes(n) ? 'kingdom' : 'road');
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
    void open(allSites[stop - 1]).finally(() => enter(false));
  };
  const proceed = () => {
    if (journal) return goMap();
    if (!end && side) return checkpoint(visit(j, stop));
    if (!end) return build();
    if (endAct) return checkpoint({ screen: 'complete', page: 0 });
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
  // The picture tells the action. These lines are only for a screen reader.
  const silentAction = cue && (['1b1-1', '1b2-0', '1b4-2', '1e0-2'].includes(cue.id) || (!cue.speaker && j.stop > FORGE));
  const jump = journal
    ? 'Back to map'
    : end
      ? endAct
        ? 'Finish Act ' + roman[chapter]
        : 'Onward'
      : side
        ? help
        : 'Build defenses';
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || useGame.getState().dialog || e.defaultPrevented || entering)
        return;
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
  // While the story plays, the land it leads to loads.
  useEffect(() => {
    if (storytelling && !end && !side)
      void import('../view/landscapes/index.ts').then((l) => l.prepareLandscape(allSites[stop - 1])).catch(() => {});
  }, [storytelling, end, side, stop]);
  const map = !complete && !storytelling;
  const again = done || j.begun.includes(stop);
  const saved = allSites.reduce((sum, id, i) => sum + (held(j, i + 1) ? (CAMPAIGN[id]?.convoy ?? 0) : 0), 0);
  const passed = map ? j.missed?.find((n) => n !== stop && n !== nextStop(j)) : undefined;
  return (
    <section className="edrun" data-reading={!map} data-film={storytelling} data-show-controls={paused || last}>
      {!storytelling && (
        <header className="road-top">
          <button className="btn" onClick={() => (map ? home() : goMap())} disabled={entering}>
            <Icon n={map ? "back" : "map"} /> {map ? 'Title' : 'Map'}
          </button>
          <div>
            <span className="story-kicker">Act {roman[chapter]}</span>
            <h1>{actNames[chapter]}</h1>
          </div>
          <div className="road-score">
            {!storageOk && <span className="bad">Not saving</span>}
            {j.abbey && (
              <span className="good" title="Seven extra credits at the fields and ford">
                +1 hero point
              </span>
            )}
            <span className="num">
              {defenses(j)} / {story.length} <span>held</span>
            </span>
          </div>
        </header>
      )}
      <div className="landscape" data-view={playingShot}>
        <MapView
          destination={available ? stop : 0}
          advance={advance}
          shot={playingShot}
          reset={reset}
          wins={j.wins}
          frame={frame}
          onReady={loaded}
        />
        {movie && <CampaignFilm key={movie} frame={frame} src={movie} />}
        <div className="road-pins" hidden={!map || view === 'near'}>
          {allSites.map((id, i) => {
            const n = i + 1,
              can = reached(j, n);
            return (
              <button
                key={id}
                data-stop={n}
                data-current={n === nextStop(j)}
                data-pursuit={j.wins > 0 && j.wins <= ACT && n === slotOf(j.wins)}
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
                    !orderOf(n) ? (
                      '✦'
                    ) : (
                      orderOf(n)
                    )
                  ) : !orderOf(n) ? (
                    '✦'
                  ) : n === nextStop(j) ? (
                    <Icon n="bell" size={23} />
                  ) : (
                    orderOf(n)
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
            <button
              className="btn"
              title="Reset camera"
              aria-label="Reset camera"
              onClick={() => recenter((r) => r + 1)}
            >
              <Icon n="fit" size={18} />
            </button>
          </div>
        )}
        <div className="atlas-key" hidden={!map || view === 'near'}>
          <span>
            <Icon n="bell" size={20} />
            The column
          </span>
          <span><b aria-hidden>✦</b> Optional</span>
          {j.wins > 0 && j.wins <= ACT && (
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
              {!orderOf(stop) ? 'Optional' : `Mission ${orderOf(stop)}`} · {region} {done ? ' · Held' : ''}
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
                : `Hold ${title(slotOf(required(stop)))} to open this route.`}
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
              {allSites.map((id, i) => (
                <option key={id} value={i + 1}>
                  {orderOf(i + 1) || 'Optional'} · {title(i + 1)}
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
            <button
              className="go"
              disabled={!available || entering}
              onClick={() => (side ? start(false, done) : again ? build() : start())}
            >
              {entering
                ? 'Opening…'
                : !available
                  ? 'Locked'
                  : side
                    ? done
                      ? 'Revisit'
                      : 'Visit'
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
            {actEnds(j.wins) && stop === nextStop(j) ? (
              <button className="road-link" onClick={() => checkpoint({ screen: 'complete' })}>
                Act {roman[j.wins / ACT]} report
              </button>
            ) : (
              stop !== nextStop(j) && (
                <button className="btn road-link" onClick={() => goMap(nextStop(j))}>
                  Go to {title(nextStop(j))}
                </button>
              )
            )}
            {(stop === 17 || stop === 8) && !j.hold && available && (
              <button className="road-link" onClick={() => goMap(HOLD)}>
                Visit Shepherd’s Hold
              </button>
            )}
            {stop === 11 && !j.forge && available && (
              <button className="road-link" onClick={() => goMap(FORGE)}>
                Visit the forge
              </button>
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
            {passed && (
              <button className="road-link" onClick={() => goMap(passed)}>
                New: {title(passed)}
              </button>
            )}
          </div>
        </footer>
      ) : complete ? (
        <footer className="tale ending">
          <div>
            <small className="story-kicker">
              Act {roman[chapter]} complete · {saved} carts safe
            </small>
            <h2>{report}</h2>
            <p>
              {chapter === 1
                ? 'The column has crossed the Greywater. The road north disappears into the pines.'
                : chapter === 2
                  ? 'Ungar lets the column pass. The East Road leads home through the Ashen Reach.'
                  : 'The brothers rang together. The dead are at rest and the road home is open.'}
            </p>
          </div>
          <div className="road-go">
            <button className="go" onClick={() => goMap(nextStop(j))}>
              {j.wins === story.length ? 'Revisit Edrun' : 'Continue to Act ' + roman[chapter + 1]}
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
              <Icon n="map" size={17} /> Map
            </button>
            <span className="film-place">{heading}</span>
            {!storageOk && <span className="bad">Not saving</span>}
            <button onClick={() => checkpoint({ muted: !j.muted })} aria-pressed={!!j.muted}>
              {j.muted ? 'Unmute voices' : 'Mute voices'}
            </button>
            <button onClick={proceed} disabled={entering}>
              {journal ? 'Close' : end ? 'Skip scene' : side ? help : 'Skip to build'}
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
            <button disabled={entering || !index} onClick={prev} aria-label="Previous scene">
              <Icon n="back" size={18} /> Previous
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

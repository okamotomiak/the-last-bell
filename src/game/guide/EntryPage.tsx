import { useEffect, useRef } from 'react';
import { hardwareCost } from '../../sim/fittings.ts';
import { cost } from '../../sim/model.ts';
import { EXAMPLES } from '../mechanismPlans.ts';
import { guidePicture } from '../portraits.ts';
import { coarse, useGame } from '../store.ts';
import { Icon } from '../ui/icons.tsx';
import { CombatPanel, StatStrip } from './CombatPanel.tsx';
import { GROUPS, entryOf, words, type Entry, type Fact, type Group } from './entries.ts';
import { detailImages, entryStats } from './entryStats.ts';
import { benchShut, tryExample } from './open.tsx';
import { stories, type StoryPanel } from './stories.ts';
import './entry.css';

type Props = {
  entry: Entry;
  go: (id: string) => void;
  spot: { current: string | undefined };
  demo: boolean;
  watch: (panel: StoryPanel) => void;
};

function Example({ entry: { id }, demo, watch }: Pick<Props, 'entry' | 'demo' | 'watch'>) {
  const example = EXAMPLES[id];
  const shut = benchShut();
  const open = (build = false) => tryExample({ plan: structuredClone(example.plan), opponent: example.opponent, build });
  return <section id="g-example" className="entry-example">
    <div className="entry-heading"><h3>{example?.plan.name ?? 'In action'}</h3>
      {example && <span>{example.plan.pieces.length} parts · {cost(example.plan)} credits</span>}
    </div>
    <div className="entry-story" aria-label="Watch the trap in action" role="group">
      {stories[id].map((panel, i) =>
        <button key={panel.label} type="button" disabled={!demo} onClick={() => watch(panel)}
          aria-label={'Watch from “' + panel.label + '”'} aria-describedby={'story-tip-' + i}>
          <img src={panel.image} alt="" width={128} height={128} /><b>{panel.label}</b>
          <span role="tooltip" id={'story-tip-' + i}>{panel.hint}</span>
        </button>)}
    </div>
    <p className="entry-hint">{demo ? <><Icon n="play" size={15} />Choose a picture to watch that moment.</> : example?.hint ?? 'Watch the action in the yard.'}</p>
    {example && <>
      <div className="entry-actions">
        <button type="button" disabled={!!shut} onClick={() => open()}>Open in designer</button>
        <button type="button" disabled={!!shut} onClick={() => open(true)}>Build step by step</button>
      </div>
      <small>{shut ?? 'Your yard stays unchanged.'}</small>
    </>}
  </section>;
}

function Safety({ entry: { id, uses }, go }: Pick<Props, 'entry' | 'go'>) {
  if (!uses) return null;
  const animal = id === 'bear' || id === 'dog';
  return <div className="entry-warning" data-safe={uses.safe}>
    <Icon n={uses.safe ? 'shield' : 'warn'} size={26} />
    {animal ? <><strong>{id === 'bear' ? 'Attacks both sides' : 'A lone dog bites either side'}</strong>
      <span>{['guard', 'footman'].map(target => <button key={target} type="button" onClick={() => go(target)}
        aria-label={'Open ' + entryOf(target).name} title={entryOf(target).name}>
        <img src={guidePicture(target)!} alt="" width={44} height={44} />
      </button>)}</span></> : <p>{uses.own}</p>}
  </div>;
}

const portraits: Record<string, string> = {
  Guard: 'guard', Knight: 'knight', Pikeman: 'pikeman', 'Relief knight': 'reliefCavalry',
  Crossbow: 'crossbow', 'Archer, mason': 'archer', 'A captain steadies': 'captain',
  'Pike wall ranks': 'pikeman', 'Your people': 'guard', 'Two bad legs': 'wounds', 'One bad leg': 'wounds',
  'Bad sword arm': 'wounds', 'First promotion': 'promotions', 'Highest level': 'promotions',
};
function FactRows({ facts, replacement }: { facts: Fact[]; replacement?: number }) {
  if (!facts.length) return null;
  return <dl className="entry-facts">
    {facts.map(([label, value]) => {
      const picture = portraits[label] ? guidePicture(portraits[label]) : detailImages[label];
      const mode = label === 'In Survival' ? 'Survival' : label === 'In the Long Siege' ? 'The Long Siege' : null;
      return <div className="entry-row" key={label}>
        <dt>{picture && <img src={picture} alt="" width={34} height={34} />}<strong>{mode ?? label}</strong></dt>
        <dd>{value}{mode && replacement && ' · ' + replacement + (mode === 'Survival' ? ' credits' : ' food')}</dd>
      </div>;
    })}
  </dl>;
}

export function EntryPage({ entry, go, spot, demo, watch }: Props) {
  const page = useRef<HTMLElement>(null);
  const { id, name, group, uses } = entry;
  const [steps, good, bad] = GROUPS[group as Group].heads;
  const foe = group === 'raiders' || group === 'siege';
  const animal = id === 'bear' || id === 'dog';
  const { top, stats, more, modes, power } = entryStats(entry);
  const touch = coarse(), own = useGame(g => g.own);
  const say = (t: string) => words(t, touch, own);
  useEffect(() => {
    const root = page.current!;
    root.querySelector<HTMLElement>('#g-name')?.focus({ preventScroll: true });
    const target = spot.current && root.querySelector<HTMLElement>('#g-' + spot.current);
    spot.current = undefined;
    if (target) {
      const section = target.closest('details');
      if (section) section.open = true;
      target.scrollIntoView({ block: 'start' });
    }
  }, [spot]);

  return <article ref={page} className="g-page scroll entry-page" aria-labelledby="g-name" tabIndex={-1}>
    <header>
      <img className="g-face" src={guidePicture(id)!} alt="" width={72} height={72} />
      <div><h2 id="g-name" tabIndex={-1}>{name}</h2>
        <p>{id === 'bear' ? 'Slow, heavy and on nobody’s side.' : say(entry.what)}</p></div>
    </header>
    <StatStrip primary values={top} />
    <Safety entry={entry} go={go} />
    <CombatPanel entry={entry} stats={stats} power={power} go={go} />
    {foe && <details id="g-stop">
      <summary><Icon n="shield" size={26} />{bad}</summary>
      <ul>{entry.bad.map(t => <li key={t}>{say(t)}</li>)}</ul>
    </details>}
    {stories[id] && <Example entry={entry} demo={demo} watch={watch} />}
    {uses && <div className="entry-row"><Icon n="turn" size={30} /><div>
      <strong>{uses.label === 'Once each raid' ? 'One use per raid' : uses.label}</strong>
      <p>{animal ? 'Replace after release, even if it survives.' : say(uses.note)}</p>
    </div></div>}
    <FactRows facts={more} />
    <FactRows facts={modes} replacement={animal ? hardwareCost({ kind: id }) : undefined} />
    <details>
      <summary><Icon n={foe ? 'target' : 'hammer'} size={26} />
        {foe ? 'Tactics' : group === 'lead' || group === 'nerve' ? 'Practical advice' : 'Setup & tactics'}
      </summary>
      <h3 id="g-how">How it works</h3>
      {entry.how.map(t => <p key={t}>{say(t)}</p>)}
      <h3 id="g-steps">{steps}</h3>
      <ol>{entry.steps.map(t => <li key={t}>{say(t)}</li>)}</ol>
      <h3 id="g-good">{good}</h3>
      <ul>{entry.good.map(t => <li key={t}>{say(t)}</li>)}</ul>
    </details>
    {!foe && <details id="g-bad">
      <summary><Icon n="warn" size={26} />{bad}</summary>
      <ul>{entry.bad.map(t => <li key={t}>{say(t)}</li>)}</ul>
    </details>}
    <details>
      <summary><Icon n="book" size={26} />{id === 'bear' ? 'Bears in history' : 'Did you know?'}</summary>
      <p>{say(entry.know.text)}</p><a href={entry.know.url} target="_blank" rel="noopener noreferrer">{entry.know.source}</a>
    </details>
    {entry.also && <nav className="g-also" id="g-also" aria-label="Related pages"><h3>See also</h3>
      <div>{entry.also.map(entryOf).map(x => <button type="button" key={x.id} onClick={() => go(x.id)}><img className="g-face" src={guidePicture(x.id)!} alt="" width={30} height={30} />{x.name}</button>)}</div>
    </nav>}
  </article>;
}

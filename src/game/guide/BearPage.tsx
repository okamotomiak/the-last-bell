import { useEffect, useRef } from 'react';
import { hardwareCost } from '../../sim/fittings.ts';
import { cost } from '../../sim/model.ts';
import { FOLK } from '../../sim/roster.ts';
import { HZ, SETTLE } from '../../sim/tune.ts';
import { EXAMPLES } from '../mechanismPlans.ts';
import { guidePicture } from '../portraits.ts';
import type { Recording } from '../recording.ts';
import { Icon } from '../ui/icons.tsx';
import { entryOf } from './entries.ts';
import { benchShut, tryExample } from './open.tsx';
import './bear.css';

const bear = entryOf('bear');
const facts = Object.fromEntries(bear.facts);
const health = parseInt(facts.Health, 10);
const replacement = hardwareCost({ kind: 'bear' });
const { plan, opponent } = EXAMPLES.bear;
const art = (name: string) => `/ui/guide/bear/${name}.webp`;
const steps = [
  ['trip', 'Trip the line', 'A raider catches the low cord stretched across the path.'],
  ['open', 'Gate opens', 'The trip line starts the winch, which lifts the gate. Keep the opening clear.'],
  ['charge', 'Bear charges', 'The bear goes for the nearest person it can reach, even a guard.'],
] as const;

function Hearts({ count }: { count: number }) {
  return <span className="bear-hearts" role="img" aria-label={`${count} health`}>
    {Array.from({ length: count }, (_, i) => <img key={i} src={art('heart')} alt="" />)}
  </span>;
}

type Props = {
  go: (id: string) => void;
  spot: { current: string | undefined };
  demo: Recording | null;
  watch: (tick: number) => void;
};

export function BearPage({ go, spot, demo, watch }: Props) {
  const page = useRef<HTMLElement>(null);
  const shut = benchShut();
  const open = (build = false) => tryExample({ plan: structuredClone(plan), opponent, build });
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

  // The release and the first bite are several seconds apart. Cue the action
  // from the recording so a changed approach speed doesn't break the links.
  const cue = (step: number) => {
    const event = demo?.events.find(e => step === 0 ? e.type === 'trap' : step === 1 ? e.type === 'gate' : e.type === 'hurt' && e.id.startsWith('footman'));
    const lead = [1, 0.1, 1.6][step];
    watch(event ? Math.max(SETTLE, event.tick - Math.round(lead * HZ)) : SETTLE);
  };

  return <article ref={page} className="g-page scroll bear-page" aria-labelledby="g-name" tabIndex={-1}>
    <header>
      <img className="g-face" src={guidePicture('bear')!} alt="" width={72} height={72} />
      <div><h2 id="g-name" tabIndex={-1}>{bear.name}</h2><p>Slow, heavy and on nobody’s side.</p></div>
    </header>
    <div className="bear-warning">
      <Icon n="warn" size={26} /><strong>Attacks both sides</strong>
      <span>{['guard', 'footman'].map(id => <button key={id} type="button" onClick={() => go(id)} aria-label={`Open ${entryOf(id).name}`} title={entryOf(id).name}>
        <img src={guidePicture(id)!} alt="" width={44} height={44} />
      </button>)}</span>
    </div>
    <div className="bear-stats">
      <span><img src={art('coins')} alt="Cost" />{facts.Cost}</span>
      <span><img src={art('weight')} alt="Weight" />{facts.Weight}</span>
      <span><img src={art('heart')} alt="" />{health} HP</span>
    </div>
    <div className="bear-health">
      <span>Bear <Hearts count={health} /></span>
      <span>Footman <Hearts count={FOLK.footman.hp} /></span>
    </div>
    <section id="g-example" className="bear-example">
      <div className="bear-heading"><h3>{plan.name}</h3><span>{plan.pieces.length} parts · {cost(plan)} credits</span></div>
      <div className="bear-story" aria-label="Watch the trap in action" role="group">
        {steps.map(([icon, label, hint], i) => <button key={icon} type="button" disabled={!demo} onClick={() => cue(i)}
          aria-label={`Watch from “${label}”`} aria-describedby={`bear-tip-${i}`}>
          <img src={art(icon)} alt="" /><b>{label}</b>
          <span role="tooltip" id={`bear-tip-${i}`}>{hint}</span>
        </button>)}
      </div>
      <p className="bear-hint"><Icon n="play" size={15} />Choose a picture to watch that moment.</p>
      <div className="bear-actions">
        <button type="button" disabled={!!shut} onClick={() => open()}>Open in designer</button>
        <button type="button" disabled={!!shut} onClick={() => open(true)}>Build step by step</button>
      </div>
      <small>{shut ?? 'Your yard stays unchanged.'}</small>
    </section>
    <div className="bear-row"><Icon n="turn" size={30} /><div><strong>One use per raid</strong><p>Replace after release, even if it survives.</p></div></div>
    <div className="bear-row"><img src={guidePicture('watchtower')!} alt="" /><strong>Survival</strong><span>{facts['In Survival']} · {replacement} credits</span></div>
    <div className="bear-row"><img src={guidePicture('trebuchet')!} alt="" /><strong>The Long Siege</strong><span>{facts['In the Long Siege']} · {replacement} food</span></div>
    <details>
      <summary><Icon n="hammer" size={26} />Setup &amp; tactics</summary>
      <h3 id="g-how">How it works</h3>
      <p>{bear.how[0]} It fights until it falls or runs off.</p>
      <h3 id="g-steps">Set it up</h3>
      <ol>{bear.steps.map(t => <li key={t}>{t}</li>)}</ol>
      <h3 id="g-good">Good for</h3>
      <ul>{bear.good.map(t => <li key={t}>{t}</li>)}</ul>
    </details>
    <details id="g-bad">
      <summary><Icon n="warn" size={26} />Common mistakes</summary>
      <ul>{bear.bad.map(t => <li key={t}>{t}</li>)}</ul>
    </details>
    <details>
      <summary><Icon n="book" size={26} />Bears in history</summary>
      <p>{bear.know.text}</p><a href={bear.know.url} target="_blank" rel="noopener noreferrer">{bear.know.source}</a>
    </details>
    <nav className="g-also" id="g-also" aria-label="Related pages"><h3>See also</h3>
      <div>{bear.also?.map(entryOf).map(x => <button type="button" key={x.id} onClick={() => go(x.id)}><img className="g-face" src={guidePicture(x.id)!} alt="" width={30} height={30} />{x.name}</button>)}</div>
    </nav>
  </article>;
}

'use client';
// The power score in the field guide: how it adds up on the page of each fighter, and a page of flat charts that compares them all.
// The numbers are worked out in power.ts. Blue is always your people and red the raiders, as in the charts of the review.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { INFERNAL_RIDERS } from '../../sim/model.ts';
import { guidePicture } from '../portraits.ts';
import { Icon } from '../ui/icons.tsx';
import { entryOf } from './entries.ts';
import { POWER, TAGS, tagged } from './find.ts';
import { MEASURED } from './powerMeasured.ts';
import type { ScoreFacts } from './entryStats.ts';
import { BLOWS, POWERS, RIDER, WEIGHTS, powerOf, rank, worthText, type Power } from './power.ts';
import './power.css';

type Go = (to: string, spot?: string) => void;
const num = (v: number, d = 1) => String(+v.toFixed(d)), big = (v: number) => v.toLocaleString('en-US'), share = (v: number) => `${Math.round(v * 100)}%`;
const nameOf = (p: Power) => entryOf(p.id).name;

/** Per-unit calculations stay folded until requested, including on the Stats tab. */
export function PowerCard({ id, score, perCredit, showScore, go }: ScoreFacts & { id: string; showScore: boolean; go: Go }) {
  const p = powerOf(id), rider = RIDER[id];
  if (rider) return <button type="button" id="g-power" className="p-rider" onClick={() => go(rider, 'power')}>
    <img className="g-face" src={guidePicture(rider)!} alt="" width={38} height={38} />
    <span><b>Power score</b>{score}</span> →
  </button>;
  if (!p) return null;
  const [at, all] = rank(p, 'power');
  const valueRank = p.worth !== null ? rank(p, 'worth') : null;
  const rows = [
    ['Toughness', num(p.tough), 'Health after armour and shields'],
    ['Attack', num(p.attack, 2), 'Expected damage per second across all targets'],
    ['Reach', `×${num(p.reach, 2)}`, 'Advantage at a distance'],
    ['Movement', `×${num(p.move, 2)}`, 'Travel speed and flight'],
    ['Skills', `×${num(p.skill)}`, p.skills.length ? p.skills.join(', ').replace(/^./, c => c.toUpperCase()) : 'No bonus'],
  ];
  return <details className="p-card" id="g-power">
    <summary>
      <Icon n="research" size={26} />
      <span className="p-title">{showScore ? `Power ${score}` : 'Power breakdown'}</span>
      {perCredit && <small>{perCredit} / credit</small>}
    </summary>
    <div className="p-rank">
      <div>Power <b>{score}</b><small>Rank {at} of {all}</small></div>
      {valueRank && <div>Per credit <b>{perCredit}</b><small>Rank {valueRank[0]} of {valueRank[1]}</small></div>}
    </div>
    <p>{basis(p)}</p>
    <dl>{rows.map(([label, value, meaning]) => <div key={label}>
      <dt>{label}</dt><dd><b>{value}</b><span>{meaning}</span></dd>
    </div>)}</dl>
    <button type="button" onClick={() => go(POWER.id)}><Icon n="research" size={22} />Power charts</button>
  </details>;
}

function basis(p: Power) {
  if (p.cost === null) return 'Villagers cost food, so they have no score per credit.';
  const cost = num(p.cost);
  switch (p.id) {
    case 'longbow': return `One longbowman at ${cost} credits, half the price of a pair.`;
    case 'reliefCavalry': return `The call costs ${cost} credits per knight, including the warhorse.`;
    case 'giantEagle': return `The call costs ${cost} credits per eagle.`;
    case 'griffinKnight': return `Knight and griffin together for ${cost} credits.`;
    case 'bear': return `One bear at ${cost} credits. Only ordinary swipes count.`;
    case 'dog': return `One dog at ${cost} credits. Pack tactics are excluded.`;
    case 'batSwarm': return `One swarm of ${BLOWS.bat.swarm} bats for ${cost} Sandbox credits.`;
    case 'infernalGolem': return `Golem and ${INFERNAL_RIDERS} Imps for ${cost} Sandbox credits. The score assumes all the riders join the fight.`;
    case 'dornak': return `Dornak and ${BLOWS.dornak.riders} riders for ${cost} Sandbox credits.`;
    case 'mountedArcher': return `Archer and horse together for ${cost} Sandbox credits.`;
    case 'pikeman': return `One pikeman at ${cost} credits, braced beside another pikeman.`;
    default: return p.own ? `One fighter at ${cost} credits.` : `Sandbox price · ${cost} credits. Wave points are separate.`;
  }
}

const GROUPS = { all: 'Everyone', own: 'Your side', classic: TAGS.classic.name, fantasy: TAGS.fantasy.name, zombies: TAGS.zombies.name, infernal: TAGS.infernal.name } as const;
type Pick = keyof typeof GROUPS;
const CHARTS = {
  power: 'Power score', worth: 'Power per credit', harm: 'Damage per credit', duels: 'Duels won',
  price: 'Power vs. price', attack: 'Toughness vs. attack', aim: 'Accuracy by distance',
} as const;
type Chart = keyof typeof CHARTS;
// Keep both choices when opening a unit's score and coming back to the charts.
let kept: Pick = 'all', lastChart: Chart = 'power';
const within = (g: Pick) => POWERS.filter(p => g === 'all' || (g === 'own' ? p.own : !p.own && tagged(p.id, g)));

function Bars({ of, metric, say, go }: { of: Power[]; metric: 'power' | 'worth' | 'harm' | 'duels'; say: (v: number) => string; go: Go }) {
  const rows = of.filter(p => p[metric] !== null).sort((a, b) => b[metric]! - a[metric]!);
  // Keep the axis fixed when filtering by faction, just as on the radar.
  const most = metric === 'duels' ? 1 : Math.max(...POWERS.map(p => p[metric] ?? 0));
  if (!rows.length) return <p className="c-note">No results for this group.</p>;
  return <ol className="p-bars">{rows.map(p => {
    const v = p[metric]!;
    return <li key={p.id}><button type="button" onClick={() => go(p.id, 'power')} aria-label={`${nameOf(p)}, ${say(v)}`}>
      <img className="g-face" src={guidePicture(p.id)!} alt="" width={30} height={30} loading="lazy" />
      <span>{nameOf(p)}</span>
      <i data-own={p.own}><u style={{ width: `${100 * v / most}%` }} /></i>
      <b>{say(v)}</b>
    </button></li>;
  })}</ol>;
}

/** The width a picture has to fill, so that its letters stay the size of the page's. */
function useWide() {
  const box = useRef<HTMLDivElement>(null), [wide, set] = useState(0);
  useLayoutEffect(() => { const el = box.current!, see = () => set(el.clientWidth), o = new ResizeObserver(see); see(); o.observe(el); return () => o.disconnect(); }, []);
  return [box, wide] as const;
}
const STEPS = (lo: number, hi: number) => { const out: number[] = []; for (let e = -3; e < 5; e++) for (const m of [1, 2, 5]) { const v = +(m * 10 ** e).toPrecision(1); out.push(v); } const a = Math.max(0, out.findLastIndex(v => v <= lo)), b = out.findIndex(v => v >= hi); return out.slice(a, b + 1); };
type Axis = readonly [name: string, get: (p: Power) => number];

/** Everybody as a dot. Both scales multiply: each step is about twice the last. Pressing a dot says who it is and leads to the page. */
function Scatter({ of, x, y, line, say, go }: { of: Power[]; x: Axis; y: Axis; line?: (readonly [string, number]); say: (p: Power) => string; go: Go }) {
  const [box, W] = useWide(), [on, pick] = useState<string | null>(null), [over, hover] = useState<string | null>(null);
  const H = Math.min(560, Math.max(380, W * .56)), L = 48, R = 14, T = 12, B = 46, all = line ? POWERS.filter(p => p.cost !== null) : POWERS, ends = (a: Axis) => STEPS(Math.min(...all.map(a[1])), Math.max(...all.map(a[1])));
  const xs = ends(x), ys = ends(y), at = (v: number, s: number[], a: number, b: number) => a + Math.log(v / s[0]) / Math.log(s.at(-1)! / s[0]) * (b - a), X = (v: number) => at(v, xs, L, W - R), Y = (v: number) => at(v, ys, H - B, T);
  const dots = of.map(p => ({ p, x: X(x[1](p)), y: Y(y[1](p)) })).sort((a, b) => b.p.power - a.p.power), taken = dots.map(d => [d.x - 7, d.y - 7, d.x + 7, d.y + 7]); taken.push([L, T, L + y[0].length * 8.4 + 12, T + 22]);
  const from = line && Math.max(xs[0], ys[0] / line[1]), to = line && Math.min(xs.at(-1)!, ys.at(-1)! / line[1]);
  const names = dots.flatMap(d => { const t = nameOf(d.p), w = t.length * 7.4; const c = [[d.x + 10, d.y - 8], [d.x - 10 - w, d.y - 8], [d.x - w / 2, d.y - 25], [d.x - w / 2, d.y + 9]].find(([a, b]) => a > L && a + w < W && b > T && b + 16 < H - B && !taken.some(k => a < k[2] && a + w > k[0] && b < k[3] && b + 16 > k[1])); if (!c) return []; taken.push([c[0], c[1], c[0] + w, c[1] + 16]); return [{ t, id: d.p.id, x: c[0], y: c[1] + 13 }]; });
  // Press to pin. The transparent touch targets overlap on a narrow screen,
  // and some fighters have identical stats even at full width. Make every
  // point under the hit area available from the pinned readout.
  const tip = dots.find(d => d.p.id === (on ?? over));
  const nearby = on && tip ? dots.filter(d => Math.hypot(d.x - tip.x, d.y - tip.y) <= 22)
    .sort((a, b) => nameOf(a.p).localeCompare(nameOf(b.p), 'en')) : [];
  const toggle = (id: string) => pick(on === id ? null : id);
  return <>
    {line && <ul className="p-key"><li><svg width="34" height="10" aria-hidden>
      <line className="p-usual" x1="1" x2="33" y1="5" y2="5" />
    </svg>{line[0]}</li></ul>}
    <div className="p-plot" ref={box} data-picked={on ?? undefined}
      onKeyDown={e => { if (e.key === 'Escape' && on) { e.stopPropagation(); pick(null); hover(null); } }}>
      {W > 0 && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${y[0]} against ${x[0]}`}
        onClick={e => { if (!(e.target as Element).closest('.p-dot')) pick(null); }}>
        {xs.map(v => <g key={v}><line x1={X(v)} x2={X(v)} y1={T} y2={H - B} /><text x={X(v)} y={H - B + 18} textAnchor="middle">{big(v)}</text></g>)}
        {ys.map(v => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text x={L - 7} y={Y(v) + 5} textAnchor="end">{big(v)}</text></g>)}
        <text className="p-axis" x={W - R} y={H - 5} textAnchor="end">{x[0]}</text>
        <text className="p-axis" x={L + 7} y={T + 16}>{y[0]}</text>
        {line && <line className="p-usual" x1={X(from!)} y1={Y(from! * line[1])} x2={X(to!)} y2={Y(to! * line[1])} />}
        {names.map(n => <text key={n.id} className="p-name" x={n.x} y={n.y}>{n.t}</text>)}
        {dots.map(({ p, x: dx, y: dy }) => <g key={p.id} className="p-dot" role="button" tabIndex={0}
          data-own={p.own} data-on={on === p.id || undefined} aria-label={nameOf(p)} aria-pressed={on === p.id}
          onPointerEnter={e => { if (e.pointerType === 'mouse') hover(p.id); }} onPointerLeave={() => hover(null)}
          onFocus={e => { if (e.currentTarget.matches(':focus-visible')) hover(p.id); }} onBlur={() => hover(null)}
          onClick={() => toggle(p.id)} onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggle(p.id);
              if (on !== p.id) requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('.p-tip select, .p-tip button')?.focus({ preventScroll: true }));
            }
          }}>
          <circle cx={dx} cy={dy} r={15} /><circle cx={dx} cy={dy} r={6.5} />
        </g>)}
        {tip && <circle cx={tip.x} cy={tip.y} r={10} pointerEvents="none" stroke="var(--ink)" fill="none" strokeWidth={2} />}
      </svg>}
      {tip && <div className="p-tip" data-below={tip.y < H / 2 || undefined}
        style={{ left: Math.max(4, Math.min(W - 214, tip.x - 105)), top: tip.y }}>
        {nearby.length > 1
          ? <select aria-label="Nearby fighters" value={tip.p.id} onChange={e => pick(e.target.value)}>
              {nearby.map(({ p }) => <option key={p.id} value={p.id}>{nameOf(p)}</option>)}
            </select>
          : <b>{nameOf(tip.p)}</b>}
        <span role="status">{say(tip.p)}</span>
        {on && <button type="button" onClick={() => go(tip.p.id, 'power')}>Open the page</button>}
      </div>}
    </div>
  </>;
}

const LINES = [['longbow', 'Longbowman', true, true], ['archer', 'Archer and crossbow', true, false], ['bowman', 'Bowman and orc archer', false, false], ['mounted', 'Mounted archer', false, true]] as const;
/** Read the measured shots at any sampled distance. Keep the results in
 *  the key so a tooltip can't cover the curves on a small phone. */
function Aim() {
  const [box, W] = useWide();
  const [distance, set] = useState(14);
  const H = Math.min(420, Math.max(270, W * .42)), L = 48, R = 18, T = 14, B = 52;
  const samples = MEASURED.aim.archer.map(([d]) => d);
  const min = samples[0], max = samples.at(-1)!;
  const X = (d: number) => L + (d - min) / (max - min) * (W - L - R);
  const Y = (v: number) => H - B - v * (H - B - T);
  const spot = (e: { clientX: number }) => {
    const x = e.clientX - box.current!.getBoundingClientRect().left;
    set(samples.reduce((a, b) => Math.abs(X(b) - x) < Math.abs(X(a) - x) ? b : a));
  };
  const readout = LINES.map(([k, name, own, dash]) => ({
    k, name, own, dash, value: MEASURED.aim[k].find(([d]) => d === distance)![1],
  }));
  return <>
    <div className="p-aim">
      <b>{distance} m</b>
      <ul className="p-key">{readout.map(({ k, name, own, dash, value }) => <li key={k}>
        <svg width="30" height="10" aria-hidden><line className="p-line" data-own={own} data-dash={dash || undefined} x1="1" x2="29" y1="5" y2="5" /></svg>
        {name}<strong>{share(value)}</strong>
      </li>)}</ul>
    </div>
    <div className="p-plot p-aim-plot" ref={box} onPointerMove={spot} onPointerDown={spot}
      role="slider" tabIndex={0} aria-label="Shooting distance in metres"
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={distance}
      aria-valuetext={[`${distance} m`, ...readout.map(r => r.name + ' ' + share(r.value))].join(', ')}
      onKeyDown={e => {
        const n = samples.indexOf(distance);
        switch (e.key) {
          case 'ArrowLeft': case 'ArrowDown': set(samples[n - 1] ?? min); break;
          case 'ArrowRight': case 'ArrowUp': set(samples[n + 1] ?? max); break;
          case 'Home': set(min); break;
          case 'End': set(max); break;
          default: return;
        }
        e.preventDefault();
      }}>
      {W > 0 && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {[0, .25, .5, .75, 1].map(v => <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} />
          <text x={L - 7} y={Y(v) + 5} textAnchor="end">{share(v)}</text>
        </g>)}
        {samples.filter((_, i) => i % 2 === 0).map(d =>
          <text key={d} x={X(d)} y={H - B + 18} textAnchor="middle">{d}</text>)}
        <text className="p-axis" x={W - R} y={H - 6} textAnchor="end">Distance, metres</text>
        {readout.map(({ k, own, dash }) => <polyline key={k} className="p-line" data-own={own} data-dash={dash || undefined}
          points={MEASURED.aim[k].map(([d, v]) => `${X(d)},${Y(v)}`).join(' ')} />)}
        <line className="p-here" x1={X(distance)} x2={X(distance)} y1={T} y2={H - B} />
        {readout.map(({ k, own, value }) => <circle key={k} cx={X(distance)} cy={Y(value)} r={4}
          fill={own ? 'var(--own)' : 'var(--foe)'} stroke="var(--paper)" strokeWidth="1.5" />)}
      </svg>}
    </div>
  </>;
}

const middle = (l: number[]) => { const s = [...l].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
/** What a credit usually buys, over everybody. */
const USUAL = middle(POWERS.flatMap(p => p.worth ?? []));

/** One comparison at a time. All seven charts still use the same scores and measured results. */
export function PowerPage({ go }: { go: Go }) {
  const [g, set] = useState<Pick>(kept);
  const [chart, choose] = useState<Chart>(lastChart);
  const of = within(g), title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  return <article className="g-page g-wide c-page p-page scroll" aria-labelledby="g-name" tabIndex={-1}>
    <div className="p-head">
      <h2 id="g-name" ref={title} tabIndex={-1}>{POWER.name}</h2>
      <select aria-label="Choose a chart" value={chart} onChange={e => { lastChart = e.target.value as Chart; choose(lastChart); }}>
        {(Object.keys(CHARTS) as Chart[]).map(k => <option key={k} value={k}>{CHARTS[k]}</option>)}
      </select>
    </div>
    {chart !== 'aim' && <div className="p-top">
      <div className="g-tags" role="group" aria-label="Whom the charts show">
        {(Object.keys(GROUPS) as Pick[]).map(k => <button type="button" key={k} aria-pressed={g === k} onClick={() => { kept = k; set(k); }}>{GROUPS[k]}</button>)}
      </div>
      {g === 'all' && <ul className="p-key"><li><i data-own="true" />Defenders, allies &amp; traps</li><li><i data-own="false" />Raiders</li></ul>}
    </div>}
    <details className="p-how">
      <summary>How Power works</summary>
      <p className="p-sum">Raw score = √(toughness × attack × reach) × movement × skills</p>
      <p>Each raw score is scaled so a footman scores 100. The weights are estimates. Formations, cover and positioning can change a fight.</p>
      <ul>
        <li><b>Toughness</b> includes any mount and accounts for arrows, blades and heavy blows that get past armour and shields.</li>
        <li><b>Attack</b> estimates damage per second. Shots are measured at {WEIGHTS.shot} m. Sweeps count up to {WEIGHTS.crowd} targets. One-off attacks count over {WEIGHTS.once} seconds.</li>
        <li><b>Reach</b> adds one to the multiplier per {WEIGHTS.reach} m beyond arm’s length.</li>
        <li><b>Movement</b> gives about 19% more for double speed and 20% for flying.</li>
        <li><b>Skills</b> add {Math.round(100 * WEIGHTS.skill)}% each for abilities such as climbing walls or repairing joints.</li>
      </ul>
      <p className="c-note">Duels and shots measured in game on {MEASURED.on}.</p>
    </details>
    <section className="p-fig" aria-label={CHARTS[chart]}>
      {chart === 'power' && <><p>A footman scores 100. Select a fighter for the breakdown.</p><Bars of={of} metric="power" say={big} go={go} /></>}
      {chart === 'worth' && <><p>Power per credit. Pairs and calls split their cost. Raiders use Sandbox prices.</p><Bars of={of} metric="worth" say={worthText} go={go} /></>}
      {chart === 'harm' && <><p>Expected damage per second per credit against one target. Only repeatable main attacks count.</p><Bars of={of} metric="harm" say={v => v.toFixed(3)} go={go} /></>}
      {chart === 'duels' && <><p>Fighters started 9 m apart on open ground and took turns on each side. Each opponent counts equally. A draw counts as half a win.</p><Bars of={of} metric="duels" say={share} go={go} /></>}
      {chart === 'price' && <>
        <p>Above the dashed line, each credit buys more Power than usual. Each step roughly doubles the value.</p>
        <Scatter key={g} of={of.filter(p => p.cost !== null)} x={['Price in credits', p => p.cost!]} y={['Power score', p => p.power]}
          line={[`Median · ${worthText(USUAL)} per credit`, USUAL]}
          say={p => `${big(p.power)} Power for ${num(p.cost!)} credits`} go={go} />
      </>}
      {chart === 'attack' && <>
        <p>Fighters at the top right hit hard and can take a beating. Each step roughly doubles the value.</p>
        <Scatter key={g} of={of} x={['Attack, damage per second', p => p.attack]} y={['Toughness', p => p.tough]}
          say={p => `Toughness ${num(p.tough)}, attack ${num(p.attack, 2)}`} go={go} />
      </>}
      {chart === 'aim' && <>
        <p>Shots at one stationary, unshielded target in still air. Longbowmen switch to high volleys at 14 m.</p>
        <Aim />
      </>}
    </section>
  </article>;
}

'use client';
// The power score in the field guide: how it adds up on the page of each fighter, and a page of flat charts that compares them all.
// The numbers are worked out in power.ts. Blue is always your people and red the raiders, as in the charts of the review.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { guidePicture } from '../portraits.ts';
import { Icon } from '../ui/icons.tsx';
import { entryOf } from './entries.ts';
import { POWER, TAGS, tagged } from './find.ts';
import { MEASURED } from './powerMeasured.ts';
import { POWERS, WEIGHTS, powerOf, rank, worthText, type Power } from './power.ts';
import './power.css';

type Go = (to: string, spot?: string) => void;
const num = (v: number, d = 1) => String(+v.toFixed(d)), big = (v: number) => v.toLocaleString('en-US'), share = (v: number) => `${Math.round(v * 100)}%`;
const nameOf = (p: Power) => entryOf(p.id).name;

/** On the page of a fighter: the parts of the score, and where that puts them. */
export function PowerCard({ id, go }: { id: string; go: Go }) {
  const p = powerOf(id); if (!p) return null;
  const [at, all] = rank(p, 'power'), [good, priced] = rank(p, 'worth'), place = (n: number, of: number) => (n === 1 ? `the highest of ${of}` : `number ${n} of ${of}`);
  const rows: [string, string, string][] = [['Toughness', num(p.tough), 'Health, a mount’s too, after shields and armour'], ['Attack', num(p.attack, 2), 'Damage a second, on everybody a blow reaches'], ['Reach', `× ${num(p.reach, 2)}`, 'For striking before anybody is close'], ['Movement', `× ${num(p.move, 2)}`, 'Speed next to a footman’s, and flight'], ['Skills', `× ${num(p.skill)}`, p.skills.length ? p.skills.join(', ').replace(/^./, c => c.toUpperCase()) : 'None that count']];
  return <section className="p-card" id="g-power"><h3>Power score</h3>
    <p><b>{big(p.power)}</b>, {place(at, all)}. A footman is 100. {p.worth !== null ? <>For every credit that is <b>{worthText(p.worth)}</b>, {place(good, priced)}. {p.id === 'reliefCavalry' || p.id === 'giantEagle' ? `One counts as ${num(p.cost!)} credits of the call.` : p.own ? `The price is ${num(p.cost!)} credits.` : `In the Sandbox ${p.kind === 'batSwarm' ? 'the swarm' : 'one'} costs ${num(p.cost!)} credits.`}</> : 'They cost no credits.'}</p>
    <table><tbody>{rows.map(([a, b, c]) => <tr key={a}><th scope="row">{a}</th><td>{b}</td><td>{c}</td></tr>)}</tbody></table>
    <button type="button" onClick={() => go(POWER.id)}><Icon n="research" size={22} />Compare them all in charts</button></section>;
}

const GROUPS = { all: 'Everyone', own: 'Your people', classic: TAGS.classic.name, fantasy: TAGS.fantasy.name, zombies: TAGS.zombies.name } as const;
type Pick = keyof typeof GROUPS;
/** Stays as it was left while the game is open. */
let kept: Pick = 'all';
const within = (g: Pick) => POWERS.filter(p => p.cost !== null && (g === 'all' || (g === 'own' ? p.own : !p.own && tagged(p.id, g))));

function Bars({ of, get, say, go }: { of: Power[]; get: (p: Power) => number | null; say: (v: number) => string; go: Go }) {
  const rows = of.filter(p => get(p) !== null).sort((a, b) => get(b)! - get(a)!), most = Math.max(...rows.map(p => get(p)!));
  if (!rows.length) return <p className="c-note">Nobody here was tested.</p>;
  return <ol className="p-bars">{rows.map(p => { const v = get(p)!; return <li key={p.id}><button type="button" onClick={() => go(p.id, 'power')} aria-label={`${nameOf(p)}, ${say(v)}`}><img className="g-face" src={guidePicture(p.id)!} alt="" width={26} height={26} loading="lazy" /><span>{nameOf(p)}</span><i data-own={p.own}><u style={{ width: `${100 * v / most}%` }} /></i><b>{say(v)}</b></button></li>; })}</ol>;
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
function Scatter({ of, x, y, line, say, go }: { of: Power[]; x: Axis; y: Axis; line?: (readonly [string, number]); say: (p: Power) => ReactNode; go: Go }) {
  const [box, W] = useWide(), [on, pick] = useState<string | null>(null), [over, hover] = useState<string | null>(null);
  const H = Math.min(560, Math.max(380, W * .56)), L = 48, R = 14, T = 12, B = 46, all = POWERS.filter(p => p.cost !== null), ends = (a: Axis) => STEPS(Math.min(...all.map(a[1])), Math.max(...all.map(a[1])));
  const xs = ends(x), ys = ends(y), at = (v: number, s: number[], a: number, b: number) => a + Math.log(v / s[0]) / Math.log(s.at(-1)! / s[0]) * (b - a), X = (v: number) => at(v, xs, L, W - R), Y = (v: number) => at(v, ys, H - B, T);
  const dots = of.map(p => ({ p, x: X(x[1](p)), y: Y(y[1](p)) })).sort((a, b) => b.p.power - a.p.power), taken = dots.map(d => [d.x - 7, d.y - 7, d.x + 7, d.y + 7]); taken.push([L, T, L + y[0].length * 8.4 + 12, T + 22]);
  const from = line && Math.max(xs[0], ys[0] / line[1]), to = line && Math.min(xs.at(-1)!, ys.at(-1)! / line[1]);
  const names = dots.flatMap(d => { const t = nameOf(d.p), w = t.length * 7.4; const c = [[d.x + 10, d.y - 8], [d.x - 10 - w, d.y - 8], [d.x - w / 2, d.y - 25], [d.x - w / 2, d.y + 9]].find(([a, b]) => a > L && a + w < W && b > T && b + 16 < H - B && !taken.some(k => a < k[2] && a + w > k[0] && b < k[3] && b + 16 > k[1])); if (!c) return []; taken.push([c[0], c[1], c[0] + w, c[1] + 16]); return [{ t, id: d.p.id, x: c[0], y: c[1] + 13 }]; });
  const tip = dots.find(d => d.p.id === (over ?? on));
  return <>{line && <ul className="p-key"><li><svg width="34" height="10" aria-hidden><line className="p-usual" x1="1" x2="33" y1="5" y2="5" /></svg>{line[0]}</li></ul>}<div className="p-plot" ref={box} onKeyDown={e => { if (e.key === 'Escape' && on) { e.stopPropagation(); pick(null); } }}>{W > 0 && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${y[0]} against ${x[0]}`}>
    {xs.map(v => <g key={v}><line x1={X(v)} x2={X(v)} y1={T} y2={H - B} /><text x={X(v)} y={H - B + 18} textAnchor="middle">{big(v)}</text></g>)}
    {ys.map(v => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text x={L - 7} y={Y(v) + 5} textAnchor="end">{big(v)}</text></g>)}
    <text className="p-axis" x={W - R} y={H - 5} textAnchor="end">{x[0]}</text><text className="p-axis" x={L + 7} y={T + 16}>{y[0]}</text>
    {line && <line className="p-usual" x1={X(from!)} y1={Y(from! * line[1])} x2={X(to!)} y2={Y(to! * line[1])} />}
    {names.map(n => <text key={n.id} className="p-name" x={n.x} y={n.y}>{n.t}</text>)}
    {dots.map(d => <g key={d.p.id} className="p-dot" role="button" tabIndex={0} data-own={d.p.own} data-on={on === d.p.id || undefined} aria-label={nameOf(d.p)} aria-pressed={on === d.p.id} onPointerEnter={e => { if (e.pointerType === 'mouse') hover(d.p.id); }} onPointerLeave={() => hover(null)}
      onClick={() => pick(on === d.p.id ? null : d.p.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(on === d.p.id ? null : d.p.id); } }}><circle cx={d.x} cy={d.y} r={15} /><circle cx={d.x} cy={d.y} r={6.5} /></g>)}
  </svg>}
    {tip && <div className="p-tip" role="status" data-below={tip.y < 130 || undefined} style={{ left: Math.max(4, Math.min(W - 214, tip.x - 105)), top: tip.y }}><b>{nameOf(tip.p)}</b>{say(tip.p)}{on === tip.p.id && <button type="button" onClick={() => go(tip.p.id, 'power')}>Open the page</button>}</div>}
  </div></>;
}

const LINES = [['longbow', 'Longbowman', true, true], ['archer', 'Archer and crossbow', true, false], ['bowman', 'Bowman and orc archer', false, false], ['mounted', 'Mounted archer', false, true]] as const;
/** How many shots hit somebody who stands still, by how far off they are. */
function Aim() {
  const [box, W] = useWide(), [near, set] = useState<number | null>(null), H = Math.min(420, Math.max(300, W * .42)), L = 48, R = 14, T = 12, B = 46, xs = [4, 8, 12, 16, 20, 24], X = (v: number) => L + (v - 4) / 20 * (W - L - R), Y = (v: number) => H - B - v * (H - B - T), all = MEASURED.aim.archer.map(a => a[0]);
  const spot = (e: { clientX: number }) => { const v = 4 + (e.clientX - box.current!.getBoundingClientRect().left - L) / (W - L - R) * 20; set(all.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))); };
  const at = (k: typeof LINES[number][0], d: number) => MEASURED.aim[k].find(a => a[0] === d)?.[1];
  return <><ul className="p-key">{LINES.map(([k, name, own, dash]) => <li key={k}><svg width="30" height="10" aria-hidden><line className="p-line" data-own={own} data-dash={dash || undefined} x1="1" x2="29" y1="5" y2="5" /></svg>{name}</li>)}</ul>
    <div className="p-plot" ref={box} onPointerMove={spot} onPointerDown={spot} onPointerLeave={e => { if (e.pointerType === 'mouse') set(null); }}>{W > 0 && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={LINES.map(([k, name]) => `${name}: ${share(at(k, 10)!)} at 10 m, ${share(at(k, 20)!)} at 20 m`).join('. ')}>
      {[0, .25, .5, .75, 1].map(v => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text x={L - 7} y={Y(v) + 5} textAnchor="end">{share(v)}</text></g>)}{xs.map(v => <text key={v} x={X(v)} y={H - B + 18} textAnchor="middle">{v}</text>)}<text className="p-axis" x={W - R} y={H - 5} textAnchor="end">Distance, metres</text>
      {LINES.map(([k, , own, dash]) => <polyline key={k} className="p-line" data-own={own} data-dash={dash || undefined} points={MEASURED.aim[k].map(([d, v]) => `${X(d)},${Y(v)}`).join(' ')} />)}
      {near !== null && <line className="p-here" x1={X(near)} x2={X(near)} y1={T} y2={H - B} />}</svg>}
      {near !== null && W > 0 && <div className="p-tip" data-below style={{ left: Math.max(4, Math.min(W - 214, X(near) + (X(near) > W / 2 ? -222 : 12))), top: T }}><b>{near} m</b>{LINES.map(([k, name]) => <span key={k}>{name} <strong>{share(at(k, near)!)}</strong></span>)}</div>}
    </div></>;
}

const middle = (l: number[]) => { const s = [...l].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
/** What a credit usually buys, over everybody. */
const USUAL = middle(POWERS.flatMap(p => p.worth ?? []));
const Fig = ({ name, line, children }: { name: string; line: string; children: ReactNode }) => <section className="p-fig"><h3>{name}</h3><p>{line}</p>{children}</section>;

/** The page of charts. */
export function PowerPage({ go }: { go: Go }) {
  const [g, set] = useState<Pick>(kept), of = within(g), title = useRef<HTMLHeadingElement>(null); useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  return <article className="g-page g-wide c-page p-page scroll" aria-labelledby="g-name" tabIndex={-1}>
    <h2 id="g-name" ref={title} tabIndex={-1}>{POWER.name}</h2>
    <p className="g-lead">The power score puts health, damage, reach, speed and skills in one number. A footman is 100. Press a bar or a dot to find out more.</p>
    <div className="p-top"><div className="g-tags" role="group" aria-label="Whom the charts show">{(Object.keys(GROUPS) as Pick[]).map(k => <button type="button" key={k} aria-pressed={g === k} onClick={() => { kept = k; set(k); }}>{GROUPS[k]}</button>)}</div>
      <ul className="p-key"><li><i data-own="true" />Your people and called help</li><li><i data-own="false" />Raiders</li></ul></div>
    <div className="p-pair">
      <Fig name="Power score" line="How strong one of them is, everything counted."><Bars of={of} get={p => p.power} say={big} go={go} /></Fig>
      <Fig name="Power score / cost" line="How much power a credit buys. Raiders count at their Sandbox price."><Bars of={of} get={p => p.worth} say={worthText} go={go} /></Fig>
    </div>
    <Fig name="Power against price" line="Above the dashed line you get more than usual for the price. On both scales each step is about twice the last."><Scatter key={g} of={of} x={['Price in credits', p => p.cost!]} y={['Power score', p => p.power]} line={[`Usual, ${worthText(USUAL)} a credit`, USUAL]} say={p => <span>{big(p.power)} power for {num(p.cost!)} credits</span>} go={go} /></Fig>
    <Fig name="Toughness against attack" line="Top right is strong both ways. Bottom right hits hard but falls fast."><Scatter key={g} of={of} x={['Attack, damage a second', p => p.attack]} y={['Toughness', p => p.tough]} say={p => <span>Toughness {num(p.tough)}, attack {num(p.attack, 2)}</span>} go={go} /></Fig>
    <div className="p-pair">
      <Fig name="Damage a second for each credit" line="Their main attack on one ordinary person. A powder goblin only strikes once, so it is left out."><Bars of={of} get={p => p.harm} say={v => v.toFixed(3)} go={go} /></Fig>
      <Fig name="Duels won" line="One against one on open ground, from 9 metres apart, against every other fighter. A draw counts half. Called help was not tested."><Bars of={of} get={p => p.duels} say={share} go={go} /></Fig>
    </div>
    <Fig name="Shots that hit, by distance" line="At somebody ordinary who stands still, without a shield or wind. A longbowman volleys high from 14 metres on, which is meant for crowds."><Aim /></Fig>
    <section className="p-how"><h3>How the score is worked out</h3><p className="p-sum">Power = √(toughness × attack × reach) × movement × skills</p>
      <ul className="c-blind"><li><b>Toughness</b> is health, a mount’s too, divided by how much of an arrow, a blade and a heavy blow gets through.</li><li><b>Attack</b> is damage a second. Shooters are counted at {WEIGHTS.shot} metres. A blow that sweeps counts up to {WEIGHTS.crowd} people, and what is done once in a battle is spread over {WEIGHTS.once} seconds.</li><li><b>Reach</b> adds one for every {WEIGHTS.reach} metres beyond arm’s length.</li><li><b>Movement</b> adds about a fifth for twice the speed, and a fifth for flying.</li><li><b>Skills</b> add a tenth each, such as climbing walls or mending joints.</li></ul>
      <p className="c-note">It is a guide, not a verdict. Pikemen are scored in a rank and are much weaker alone. Archers are worth more on a wall. Masons, captains and necromancers earn their price through others, and dwarves are made for giants. Crew only ever come with an engine. The duels and shots were measured on {MEASURED.on}.</p></section>
  </article>;
}

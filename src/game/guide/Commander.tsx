'use client';
// The pages about the enemy commander. The planner runs the game's own rules (commander.ts), the pictures are drawn here.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ARRIVES, LAST_WAVE, newcomers } from '../../sim/armies.ts';
import { DUO_FROM, FEINT, TWICE, counter, noticed, type Asset, type Castle, type Style } from '../../sim/commander.ts';
import { CAPTAIN_RADIUS } from '../../sim/morale.ts';
import { useGame } from '../store.ts';
import { commanderOf } from '../story.ts';
import { commanderPortrait, guidePicture, subjectPicture } from '../portraits.ts';
import { Icon } from '../ui/icons.tsx';
import { CASTLES, COMMANDER, FITS, FROM, LEADERS, NAMES, START, TO, TOPICS, called, castleOf, earliest, fitOf, isEngine, leaderOf, list, plan, topicOf, topicPortrait, type Plan } from './commander.ts';
import { pageOf } from './faces.ts';
import { fromYard } from './open.tsx';

type Go = (to: string, spot?: string) => void;
type Set = (p: Partial<Plan>) => void;
/** The castle and the enemy of the planner stay as they were left while the game is open. */
let kept: Plan = START;

// Open on the army in the yard. Keep manual changes while browsing between pages.
export function useRaidPlan() {
  const [p, setP] = useState(() => {
    const g = useGame.getState(), siege = fromYard() && (g.ledger ?? g.sv);
    const leader = siege && commanderOf(siege);
    return leader ? { ...kept, army: leader.army, style: leader.style } : kept;
  });
  const set: Set = v => { kept = { ...p, ...v }; setP(kept); };
  return { p, set };
}
const pageFor = (k: Asset) => pageOf(k, isEngine(k));
const Pic = ({ k, size = 56 }: { k: Asset; size?: number }) => <img className="g-face" src={guidePicture(pageFor(k))!} alt="" width={size} height={size} loading="lazy" />;
/** A raider that opens its page, at how to stop it. */
const Foe = ({ k, go, children, size, className = '' }: { k: Asset; go: Go; children?: ReactNode; size?: number; className?: string }) => <button type="button" className={`c-foe ${className}`} title={`How to stop: ${NAMES[k]![1].toLowerCase()}`} onClick={() => go(pageFor(k), 'stop')}><Pic k={k} size={size} />{children ?? <span>{NAMES[k]![1]}</span>}</button>;
function Pills<T extends string>({ label, value, of, set }: { label: string; value: T | ''; of: readonly (readonly [T | '', string])[]; set: (v: T | '') => void }) {
  return <div className="c-pick" role="group" aria-label={label}><b>{label}</b><div>{of.map(([v, name]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => set(v)}>{name}</button>)}</div></div>;
}
function ArmyChoice({ p, set }: { p: Plan; set: Set }) {
  return <Pills label="Army" value={p.army} of={[['classic', 'Classic'], ['fantasy', 'Fantasy'], ['infernal', 'Infernal Host']]} set={v => v && set({ army: v })} />;
}
function Range({ label, value, min = 0, max, step = 1, unit = '', set }: { label: string; value: number; min?: number; max: number; step?: number; unit?: string; set: (v: number) => void }) {
  return <label className="c-range"><span>{label}</span><output>{+value.toFixed(1)}{unit}</output><input type="range" min={min} max={Math.max(max, Math.ceil(value))} step={step} value={value} onChange={e => set(+e.target.value)} /></label>;
}
const Tick = ({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) => <label className="c-tick"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} /><span>{children}</span></label>;

// ---- pictures ----
const INK = '#2b2519', WOOD = ['#a9733c', '#96622f'], STONE = ['#b9b5a8', '#a5a193'], LINE = { stroke: INK, strokeWidth: 2.5 } as const;
const Img = ({ src, x, y, s }: { src: string; x: number; y: number; s: number }) => <image href={src} x={x} y={y} width={s} height={s} />;
const Bell = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <g transform={`translate(${x} ${y}) scale(${s})`}><path d="M-3 0h6v8h-6z" fill={INK} /><path d="M-24 46c8-7 7-18 9-27C-12 9-6 5 0 5s12 4 15 14c2 9 1 20 9 27z" fill="#d79a2b" {...LINE} /><circle cy="51" r="6" fill="#8a5a12" {...LINE} /></g>;
const Sky = ({ w, h, ground }: { w: number; h: number; ground: number }) => <><path d={`M0 0h${w}v${h}H0z`} fill="#dccfae" /><path d={`M0 ${ground}V${ground * .62}l${w * .14}-44 ${w * .1} 26 ${w * .17}-54 ${w * .15} 48 ${w * .16}-34 ${w * .13} 40 ${w * .15}-30V${ground}z`} fill="#c6bb95" /><path d={`M0 ${ground}h${w}v${h - ground}H0z`} fill="#9c9160" /></>;
/** The castle the scouts see. */
function Drawing({ c }: { c: Castle }) {
  const n = c.wood + c.stone, g = 270, cols = 14, cw = 28, rows = Math.min(9, Math.max(1, Math.round(c.high / .72))), h = 24, x0 = 300 - cols * cw / 2, full = Math.min(1, n / 16), share = n ? c.stone / n : 0, top = n ? g - rows * h : g, tight = c.crowd > 2;
  const some = (k: number, most: number) => Math.min(k, most), bows = some(c.bows, 12), men = some(c.blades, 12), traps = some(c.traps, 12), engines = some(c.engines, 4), blocks: ReactNode[] = [];
  if (n) for (let i = 0; i < cols; i++) if ((i * 5) % cols / cols < full) for (let r = 0; r < rows; r++) {
    const x = x0 + i * cw, y = g - (r + 1) * h, stone = (r * cols + i + .5) / (rows * cols) < share;
    blocks.push(<rect key={`${i}-${r}`} x={x} y={y} width={cw} height={h} fill={(stone ? STONE : WOOD)[(i + (stone ? r : 0)) % 2]} {...LINE} />); if (!stone && r === rows - 1) blocks.push(<path key={`t${i}`} d={`M${x} ${y}l${cw / 2}-13 ${cw / 2} 13z`} fill={WOOD[i % 2]} {...LINE} />);
  }
  return <svg className="c-art" viewBox="0 0 600 340" role="img" aria-label={`A castle with ${c.wood} timber pieces, ${c.stone} stones, ${c.bows} archers, ${c.blades} fighters and ${c.traps} traps`}><Sky w={600} h={340} ground={g} />
    <path d={`M272 ${g}V74h56v${g - 74}z`} fill="#8b8674" {...LINE} /><path d="M262 78l38-38 38 38z" fill="#8e4429" {...LINE} /><path d="M282 132V98a18 16 0 0136 0v34z" fill={INK} /><Bell x={300} y={90} s={.66} />{blocks}
    {c.gates > 0 && <Img src={guidePicture('gate')!} x={258} y={g - 82} s={84} />}
    {Array.from({ length: bows }, (_, i) => <Img key={`b${i}`} src={guidePicture('archer')!} x={tight ? x0 + 22 + i * 17 : x0 + (i + .5) * (cols * cw / bows) - 27} y={(n ? top : g) - (n ? 48 : 44)} s={54} />)}
    {Array.from({ length: men }, (_, i) => <Img key={`m${i}`} src={guidePicture('guard')!} x={i % 2 ? 484 + (i >> 1) * 17 : 60 - (i >> 1) * 17} y={g - 44 + (i % 4 > 1 ? 7 : 0)} s={58} />)}
    {Array.from({ length: engines }, (_, i) => <Img key={`e${i}`} src={guidePicture(i % 2 ? 'ballista' : 'mangonel')!} x={i % 2 ? 508 - (i >> 1) * 14 : 22 + (i >> 1) * 14} y={g - 112 - (i >> 1) * 52} s={66} />)}
    {Array.from({ length: traps }, (_, i) => <Img key={`p${i}`} src={guidePicture(['caltrops', 'pit', 'snare'][i % 3])!} x={300 - traps * 21 + i * 42} y={290} s={40} />)}</svg>;
}
const wall = (gaps: number[], y: number, of = WOOD) => Array.from({ length: 15 }, (_, i) => !gaps.includes(i) && <rect key={i} x={20 + i * 24} y={y} width="24" height="28" fill={of[i % 2]} {...LINE} />);
const Way = ({ d, on }: { d: string; on?: boolean }) => <path d={d} fill="none" stroke={on ? '#b4472c' : INK} strokeWidth={on ? 7 : 4} strokeDasharray={on ? undefined : '3 10'} strokeLinecap="round" />;
const Says = ({ x, y, children, on }: { x: number; y: number; children: string; on?: boolean }) => <text x={x} y={y} textAnchor="middle" fontSize="18" fontWeight="700" fill={on ? '#7a2612' : INK}>{children}</text>;
const Men = ({ of, x, y, s = 46, gap = 40 }: { of: string[]; x: number; y: number; s?: number; gap?: number }) => <>{of.map((k, i) => <g key={i}><rect x={x + i * gap} y={y} width={s} height={s} rx="5" fill="#fff" {...LINE} /><Img src={subjectPicture(k)!} x={x + i * gap} y={y} s={s} /></g>)}</>;
const Ground = ({ children, label }: { children: ReactNode; label: string }) => <svg className="c-art" viewBox="0 0 400 300" role="img" aria-label={label}><path d="M0 0h400v300H0z" fill="#b9ad7c" /><path d="M20 0h360v112H20z" fill="#dccfae" />{children}</svg>;
function tactics(army: Plan['army']): Partial<Record<Style, ReactNode>> {
  const classic = army === 'classic', host = army === 'infernal';
  return {
    pair: <Ground label={host ? 'Cinderborn blast a gap for the Imps to rush through.' : classic ? 'Shield bearers take the arrows while axemen break the wall.' : 'Trolls walk in front and take the arrows. Orc archers behind them shoot the fighters.'}><Bell x={200} y={8} />{wall([], 86)}<Way d="M130 216Q130 160 150 124" on /><Way d="M280 216Q280 160 250 124" /><Men of={host ? ['cinderborn', 'cinderborn'] : classic ? ['shield', 'shield'] : ['troll', 'troll']} x={78} y={214} s={56} gap={62} /><Men of={host ? ['imp', 'imp', 'imp'] : classic ? ['axeman', 'axeman', 'axeman'] : ['orcbow', 'orcbow', 'orcbow']} x={220} y={222} /><Says x={137} y={291} on>{host ? 'Blast a gap' : 'Take the blows'}</Says><Says x={284} y={291}>{host ? 'Rush through' : classic ? 'Break the wall' : 'Shoot past them'}</Says></Ground>,
    wary: <Ground label="A gap on the left is full of caltrops and stands open. The raiders leave it and attack the wall on the right."><Bell x={200} y={8} />{wall([3, 4, 5], 86)}{[92, 126].map(x => <Img key={x} src={guidePicture('caltrops')!} x={x} y={80} s={38} />)}<Says x={128} y={148}>Open, but refused</Says><Way d="M200 226Q290 210 290 126" on /><Way d="M290 82Q288 50 236 36" on /><Men of={host ? ['imp', 'chainFiend', 'hellsmith', 'chainFiend', 'imp'] : classic ? ['footman', 'axeman', 'ladder', 'captain', 'footman'] : ['footman', 'orc', 'shield', 'orc', 'footman']} x={78} y={232} s={48} gap={50} /></Ground>,
    trickster: <Ground label={`A few raiders attack on the left at once. The larger force attacks on the right ${FEINT.wait} seconds later.`}><Bell x={200} y={8} />{wall([4, 11], 86)}<Way d="M96 204Q100 170 126 122" /><Way d="M296 196Q302 160 296 92Q288 50 238 36" on /><Men of={host ? ['imp', 'hellhound'] : ['footman', classic ? 'bowman' : 'orcbow']} x={50} y={208} /><Men of={host ? ['chainFiend', 'succubus', 'hellhound', 'imp'] : classic ? ['axeman', 'captain', 'ladder', 'footman'] : ['orc', 'troll', 'shield', 'footman']} x={206} y={204} s={48} gap={46} /><Says x={94} y={284}>First, loud</Says><Says x={298} y={284} on>{`Then, after ${FEINT.wait} s`}</Says></Ground>,
  };
}
function Breach() {
  const ways = [[100, 'ladder', 'Ladder', '26 s'], [280, 'ram', 'Ram', '38 s'], [460, 'axeman', 'Axemen', '14 s']] as const, words = { textAnchor: 'middle', fontSize: 21, fontWeight: 700 } as const;
  return <svg className="c-art" viewBox="0 0 560 420" role="img" aria-label="Raiders compare three ways in. The axemen at the timber wall need the least time, so everybody gathers there."><path d="M0 0h560v420H0z" fill="#b9ad7c" /><path d="M16 0h528v130H16z" fill="#dccfae" /><Bell x={280} y={14} s={1.2} />
    {Array.from({ length: 22 }, (_, i) => <rect key={i} x={16 + i * 24} y={118} width="24" height="30" fill={(i > 13 ? WOOD : STONE)[i % 2]} {...LINE} />)}<text x={100} y={104} fill={INK} {...words}>Stone</text><text x={500} y={104} fill={INK} {...words}>Timber</text><Way d="M452 116Q438 56 326 50" on />
    {ways.map(([x, k, name, t]) => { const on = k === 'axeman'; return <g key={k}><Way d={`M280 352Q${x} 338 ${x} 288`} on={on} />{k === 'ram' ? <><Img src={guidePicture('ram')!} x={x - 32} y={154} s={64} /><rect x={x - 32} y={154} width="64" height="64" rx="5" fill="none" {...LINE} /></> : <Men of={[k]} x={x - 32} y={154} s={64} />}<rect x={x - 62} y={224} width="124" height="62" rx="5" fill={on ? '#b4472c' : '#efe7d2'} {...LINE} /><text x={x} y={249} fill={on ? '#fff' : INK} {...words}>{name}</text><text x={x} y={275} fill={on ? '#fff' : INK} {...words}>{t}</text></g>; })}
    <Men of={['footman', 'shield', 'axeman', 'captain', 'bowman', 'ladder', 'footman']} x={94} y={352} s={52} gap={54} /></svg>;
}

// ---- the pages ----
const SIDES = [['', 'Neither'], ['left', 'Left'], ['right', 'Right']] as const, BY = [['', 'Nothing yet'], ['arrows', 'Arrows'], ['blades', 'Blades'], ['traps', 'Traps'], ['walls', 'Walls']] as const;
const SAW = { stone: 'Stone', wood: 'Timber', high: 'High walls', gate: 'Gate', traps: 'Traps', bows: 'Bows', crowd: 'Archers close together', blades: 'Fighters', engines: 'Engines', open: 'Open ground' };
const x1 = (v: number) => v.toFixed(1);

function Planner({ p, set, go }: { p: Plan; set: Set; go: Go }) {
  const bp = useGame(g => g.bp), sv = useGame(g => g.sv), mine = useMemo(() => (fromYard() ? castleOf(bp) : null), [bp]), r = useMemo(() => plan(p), [p]), c = p.castle, tight = c.crowd > 2;
  const put = (v: Partial<Castle>) => { const n = { ...c, thin: undefined, ...v }; if ('bows' in v) n.crowd = tight ? n.bows : Math.min(1, n.bows); if (n.wood + n.stone === 0) n.high = 0; else if (!n.high) n.high = 2; set({ castle: n }); };
  const same = (x: Castle) => (['wood', 'stone', 'high', 'gates', 'traps', 'bows', 'blades', 'engines', 'crowd'] as const).every(k => x[k] === c[k]), wave = Math.max(p.wave, earliest(p)), who = leaderOf(p.style, p.army);
  const parts = [['engines', 'Engines and their crews', r.spent.engines], ['special', 'Specialists and beasts', r.spent.special], ['ranks', 'Foot soldiers', r.spent.ranks], ['kept', 'Not spent', r.budget - r.spent.engines - r.spent.special - r.spent.ranks]].filter(x => +x[2] > 0) as [string, string, number][];
  const best = Math.max(...(r.pairs ?? r.scores).map(x => ('all' in x ? x.all : x.fit))), saw = noticed(c);
  return <div className="c-plan">
    <div className="c-col">
      <section className="c-castle"><h3>Your castle</h3><div className="c-pills" role="group" aria-label="Ready made castles">{mine && <button type="button" className="c-mine" aria-pressed={same(mine)} onClick={() => set({ castle: mine, ...(sv && { wave: Math.min(TO, Math.max(FROM, sv.wave)), ...(sv.army && sv.army !== 'zombies' ? { army: sv.army } : {}), merciless: !!sv.merciless }) })}>The yard you are in</button>}{Object.entries(CASTLES).map(([name, x]) => <button type="button" key={name} aria-pressed={same(x)} onClick={() => set({ castle: x })}>{name}</button>)}</div>
        <Drawing c={c} /><p className="c-saw"><b>What strikes the scouts:</b> {saw.length ? list(saw.map(k => SAW[k].toLowerCase())) : 'nothing much'}</p></section>
      <section className="c-set"><h3>Change it</h3><div className="c-ranges"><Range label="Timber pieces" value={c.wood} max={40} set={wood => put({ wood })} /><Range label="Stones" value={c.stone} max={40} set={stone => put({ stone })} /><Range label="Wall height" value={c.high} max={5} step={.2} unit=" m" set={high => put({ high })} /><Range label="Traps" value={c.traps} max={12} set={traps => put({ traps })} /><Range label="Archers" value={c.bows} max={12} set={bows => put({ bows })} /><Range label="Fighters" value={c.blades} max={12} set={blades => put({ blades })} /><Range label="Your engines" value={c.engines} max={4} set={engines => put({ engines })} /></div>
        <Tick on={c.gates > 0} set={v => put({ gates: Number(v) })}>It has a gate</Tick><Tick on={tight} set={v => put({ crowd: v ? Math.max(3, c.bows) : Math.min(1, c.bows), ...(v && c.bows < 3 && { bows: 3 }) })}>Archers stand close together</Tick></section>
      <section className="c-set"><h3>The enemy</h3><Range label="Wave" value={wave} min={earliest(p)} max={TO} set={v => set({ wave: v })} />
        <ArmyChoice p={p} set={set} />
        <Pills label="Commander" value={p.style} of={LEADERS.map(l => [l.style, leaderOf(l.style, p.army).name.replace('The ', '')] as const)} set={v => v && set({ style: v })} />
        <Pills label="What stopped the last raid" value={p.by ?? ''} of={BY} set={v => set({ by: v || undefined })} />
        {(p.army === 'classic' || p.style === 'trickster') && <Pills label="The side that held best" value={p.side ?? ''} of={SIDES} set={v => set({ side: v || undefined })} />}
        <Tick on={p.merciless} set={merciless => set({ merciless })}>No mercy</Tick>{p.style === 'wary' && <Tick on={p.deadly} set={deadly => set({ deadly })}>Two raids died in a gap on your left</Tick>}</section>
    </div>
    <div className="c-col">
      <section className="c-raid" aria-label="The raid"><h3>Wave {wave}, led by {p.army === 'infernal' ? who.name : who.name.replace('The', 'the')}</h3><p className="c-word"><img className="g-face" src={commanderPortrait(p.army, p.style)} alt="" width={60} height={60} /><span><b>Word from the road</b>{r.says.join(' ')}</span></p>
        <ul className="c-men">{r.men.map(m => <li key={m.k}><Foe k={m.k} go={go} size={64}><strong>{m.n}</strong><span>{called(m.k, m.n)}</span><small data-more={m.n > m.usual || undefined} data-less={m.n < m.usual || undefined}>{m.usual ? (m.n === m.usual ? 'as usual' : `usually ${m.usual}`) : 'usually none'}</small></Foe></li>)}</ul>
        {r.missing.length > 0 && <p className="c-note">Left at home: {list(r.missing.map(m => NAMES[m.k]![1].toLowerCase()))}.</p>}
        {(r.flank.length > 0 || r.feint) && <p className="c-secret"><b>What the game does not tell you:</b> {r.feint ? `${list(r.feint.men.map(m => `${m.n} ${called(m.k, m.n).toLowerCase()}`))} attack on your ${r.feint.side} first. The rest come on your ${r.feint.side === 'left' ? 'right' : 'left'} ${FEINT.wait} seconds later.` : r.flank.map(f => `${NAMES[f.k]![1]} come round your ${f.side}.`).join(' ')}</p>}
        <div className="c-purse" role="img" aria-label={parts.map(x => `${x[1]} ${x[2]}`).join(', ')}>{parts.map(([k, , v]) => <i key={k} data-k={k} style={{ width: `${100 * v / r.budget}%` }} />)}</div>
        <ul className="c-key"><li><b>{r.budget} to spend</b></li>{parts.map(([k, name, v]) => <li key={k}><i data-k={k} />{name} {v}</li>)}</ul>
        <p className="c-note">A cleverer raid never costs more than a usual one. “Usually” is the same wave when nobody has seen your castle, and the arrows show who comes in larger or smaller numbers than that.</p></section>
      <section className="c-why"><h3>Why these raiders</h3><p>{r.pairs ? `From wave ${DUO_FROM} ${p.army === 'infernal' ? 'the Twins weigh' : 'the Matchmaker weighs'} pairs. The one that suits your castle best gets nine tenths of the money.` : 'Everyone they have gets a score, and a higher score gets more of the money. The castle, the commander’s taste and the last raid multiply together.'}{wave === LAST_WAVE && ' This is the Survival finale, whose biggest guests always come. The scores decide the rest.'}</p>
        <ol className="c-rank">{r.pairs ? r.pairs.map((x, i) => <li key={x.a}><span><Pic k={x.a} size={40} /><Pic k={x.b} size={40} /></span><div><b>{NAMES[x.a]![1]} and {NAMES[x.b]![1].toLowerCase()}</b><small>{i ? 'not this time' : 'chosen'}</small><i><u style={{ width: `${100 * x.fit / best}%` }} /></i></div><strong>{x1(x.fit)}</strong></li>)
          : r.scores.slice(0, 9).map(x => <li key={x.k}><Pic k={x.k} size={40} /><div><b>{NAMES[x.k]![1]}</b><small>castle {x1(x.fit)}{x.taste !== 1 && <em> × favourite {x1(x.taste)}</em>}{x.answer !== 1 && <em> × lesson {x1(x.answer)}</em>}</small><i><u style={{ width: `${100 * x.all / best}%` }} /></i></div><strong>{x1(x.all)}</strong></li>)}</ol></section>
      <p className="c-note">These are Survival waves on Normal, worked out by the game’s own rules. In your own siege, luck and what they remember of every raid change it a little.</p>
    </div>
  </div>;
}

function Fits({ set, go }: { set: Set; go: Go }) {
  const all = Object.entries(CASTLES);
  return <><p className="g-lead">The bigger the mark, the more harm a raider does there for the same money. Red is better than ordinary. Press a castle to plan a raid against it, or a raider to read how to stop it.</p>
    <div className="g-table c-fits scroll"><table><thead><tr><th scope="col"><span className="sr-only">Raider</span></th>{all.map(([name, c]) => <th scope="col" key={name}><button type="button" onClick={() => { set({ castle: c }); go('commander-plan'); }}><img className="g-face" src={guidePicture(({ 'Timber fort': 'post', 'High stone keep': 'stone', 'Open yard': 'guard', 'Crowd of archers': 'archer', 'Trap yard': 'caltrops' } as Record<string, string>)[name])!} alt="" width={44} height={44} /><span>{name}</span></button></th>)}</tr></thead>
      {FITS.map(f => <tbody key={f.name}><tr className="c-head"><th scope="colgroup" colSpan={6}>{f.name}</th></tr>{f.of.map(k => <tr key={k}><th scope="row"><button type="button" onClick={() => go(pageFor(k), 'stop')}><Pic k={k} size={34} /><span>{NAMES[k]![1]}</span></button></th>{all.map(([name, c]) => { const v = fitOf(c, k), d = Math.min(38, Math.sqrt(v) * 22); return <td key={name}><i className="c-dot" data-on={v > 1.05 || undefined} style={{ width: d, height: d }} role="img" aria-label={`${NAMES[k]![1]} against ${name}: ${x1(v)}`} title={x1(v)} /></td>; })}</tr>)}</tbody>)}</table></div>
    <p className="c-note">None of these castles has engines. Build three, and wyverns become one of the worst things that can come. What a ram gains from a gate and a tower from a high wall is an estimate, not measured in test raids.</p></>;
}

function Waves({ p, set, go }: { p: Plan; set: Set; go: Go }) {
  const [long, setLong] = useState(false), ends = p.army === 'infernal' ? ['All ten kinds of demon', ['infernalGolem', 'soulReaper', 'pitLord']] as const : p.army === 'classic' ? ['Two siege towers, a ram and two trebuchets', ['tower', 'ram', 'trebuchet']] as const : ['A forest golem, a siege giant and a wyvern', ['golem', 'siegeGiant', 'wyvern']] as const;
  return <><p className="g-lead">A commander can only choose from raiders you have already met. Somebody new always comes on their first wave, and the game names them before it starts.</p>
    <div className="c-two"><Pills label="Siege" value={long ? 'long' : 'survival'} of={[['survival', 'Survival'], ['long', 'The Long Siege']]} set={v => setLong(v === 'long')} /><ArmyChoice p={p} set={set} /></div>
    <ol className="c-waves">{Array.from({ length: 14 }, (_, i) => { const who = newcomers(p.army, i + 1, long); return <li key={i}><b>{i + 1}</b><div>{who.map(k => <Foe key={k} k={k} go={go} size={48} />)}{!who.length && <em>Nobody new</em>}</div></li>; })}
      <li className="c-end"><b>15</b><div>{long ? <em>Nobody new from here on. The raids keep growing and never end.</em> : <><span>{ends[1].map(k => <Pic key={k} k={k} size={48} />)}</span><em><strong>The finale.</strong> {ends[0]}, whoever leads. Hold it and you win.</em></>}</div></li></ol>
    <p className="c-note">{Object.values(ARRIVES[p.army]).filter(w => w[Number(long)] < 99).length} kinds in all. Zombie hordes bring the walking dead from the start, and zombie bears from wave 4.</p></>;
}

function Six({ p, set, go }: { p: Plan; set: Set; go: Go }) {
  const rules = tactics(p.army);
  return <><ArmyChoice p={p} set={set} />
    <p className="g-lead">{p.army === 'infernal' ? 'A demon leads for five waves. The Pit Lord fights in the ranks, whoever commands.' : p.army === 'classic' ? 'A human captain leads until they fall.' : 'An orc, troll or goblin warlord leads for five waves.'} Match the portrait in Word from the road to the commander below.</p>
    {[[0, 'The first of a siege is always one of these', 'They have favourites, but no strict rules.'], [3, 'These may come later', 'About seven in ten of the later commanders follow a rule of their own.']].map(([from, name, line]) => <section key={name}><h3>{name}</h3><p>{line}</p><div className="c-six">{LEADERS.slice(+from, +from + 3).map(l => leaderOf(l.style, p.army)).map(l => <article key={l.style}>
      <div className="c-bust"><img src={commanderPortrait(p.army, l.style)} alt="" width={150} height={150} loading="lazy" /></div><h4>{l.name}</h4><p className="c-heard">“… {l.heard}.”</p><p>{l.what}</p>
      {rules[l.style]}
      <div className="c-likes"><b>Favourites</b>{l.likes.filter(k => k in ARRIVES[p.army]).map(k => <Foe key={k} k={k} go={go} size={40}><span className="sr-only">{NAMES[k]![1]}</span></Foe>)}</div><p className="c-answer"><b>Your answer</b>{l.answer}</p>
      <button type="button" className="c-do" onClick={() => { set({ style: l.style }); go('commander-plan'); }}>Plan a raid with them</button></article>)}</div></section>)}</>;
}

const STEPS = [['eye', 'Look', 'As a raid ends, scouts count your walls, gates, traps, engines, archers and fighters.'], ['research', 'Remember', 'Who did most harm for their price, and what stopped the most raiders.'], ['dial', 'Score', 'Every raider and engine is weighed against your castle.'], ['coin', 'Spend', 'The wave has a fixed purse. Being clever earns no extra money.'], ['sally', 'Attack', 'On the field they look for the quickest way to your bell. Then it starts again.']] as const;
function Learns({ go }: { go: Go }) {
  const answers = [['arrows', 'archer'], ['blades', 'guard'], ['traps', 'caltrops'], ['walls', 'stone']] as const;
  return <><p className="g-lead">Every raid teaches the next one. A commander sees only what scouts can count from the road, and only once a wave.</p>
    <ol className="c-loop">{STEPS.map(([i, name, t]) => <li key={name}><Icon n={i} size={44} /><b>{name}</b><p>{t}</p></li>)}</ol>
    <p className="c-call"><b>The scouts look once.</b> In Survival, whatever you build between waves is a surprise. In The Long Siege they look when the fighting stops, or when the next wave sets out if it has not stopped by then.</p>
    <div className="c-half"><section><h3>They answer what beat them</h3><p>Whatever stopped most of the last raid gets an answer, which counts 1.7 times as much.</p><ul className="c-answers">{answers.map(([key, icon]) => <li key={key}>
        <img className="g-face" src={guidePicture(icon)!} alt="" width={48} height={48} /><b>{key[0].toUpperCase() + key.slice(1)}</b><Icon n="next" size={18} />
        <div>{(['classic', 'fantasy', 'infernal'] as const).map(army => {
          const k = counter(key, army);
          if (army === 'fantasy' && k === counter(key, 'classic')) return null;
          return <Foe key={army} k={k} go={go} size={40}><span>{NAMES[k]![1]}{army !== 'classic' && <small>{army === 'infernal' ? 'in the Infernal Host' : 'in Fantasy'}</small>}</span></Foe>;
        })}</div>
      </li>)}</ul></section>
      <section><h3>Old lessons fade</h3><p>After every raid, what they learned before counts for 65% of what it did.</p><div className="c-fade" role="img" aria-label="The last raid counts fully, the one before 65%, then 42%, 27% and 18%">{['Last raid', '2 ago', '3 ago', '4 ago', '5 ago'].map((t, i) => { const v = Math.round(100 * .65 ** i); return <div key={t}><b>{v}%</b><i style={{ height: v * 1.2 }} /><small>{t}</small></div>; })}</div>
        <p><b>A fallen captain takes it all along.</b> The next one has another taste and only knows what the scouts see. One thing survives: where raiders keep dying. Only the Wary One acts on it.</p></section></div>
    <section><h3>No mercy: the same purse, better spent</h3><div className="c-mercy scroll"><table><thead><tr><th scope="col"><span className="sr-only">What</span></th><th scope="col">Ordinary</th><th scope="col">No mercy</th></tr></thead><tbody>
      {[['Money spent', '85%', 'All of it'], ['Foot soldiers picked for your castle', 'Two thirds', 'All but a fifth, who are footmen that run for the bell'], ['Engines', 'About what the wave usually brings', 'Up to 45% of the money, before the commander’s taste'], ['Specialists', 'The best two kinds', 'The best three kinds'], ['Money for a foot soldier who scores double', '4 times as much', '8 times as much']].map(([a, b, c]) => <tr key={a}><th scope="row">{a}</th><td>{b}</td><td>{c}</td></tr>)}</tbody></table></div>
      <p className="c-note">The Matchmaker is an exception from wave {DUO_FROM}: outside the finale no engines come, except a new kind on its first wave.</p></section></>;
}

function Field() {
  const facts = [[`${CAPTAIN_RADIUS} m`, 'How near a captain must be to steady raiders. Frights then hit them half as hard, and they recover sooner.'], ['3 s', 'How often the way in is chosen again. The present one counts as a quarter quicker, so that they do not waver.'], ['7 m', 'When a captain falls, everyone this near takes a bad fright.'], ['0', 'Arrows that hurt a captain. Plate turns them. Crossbow bolts, blades and fire get through.']];
  return <><p className="g-lead">If the bell can be reached, everybody goes by their own best route. If not, the captain picks the way in that looks quickest, and whoever has nothing else to do gathers there.</p>
    <figure className="c-fig"><Breach /><figcaption>The times are an example. The real ones add walking, danger, chopping, ladders and engines.</figcaption></figure>
    <p>It is a meeting point, not an order. Axemen, ladder carriers and engine crews still work on ways of their own, so a raid can open your castle in several places at once. Without a captain, the choice is made from the thick of the crowd.</p>
    <ul className="c-facts">{facts.map(([n, t]) => <li key={n}><b>{n}</b>{t}</li>)}</ul></>;
}

const TIPS = [['hammer', 'Build after they look', 'A wall or a few traps added once the fighting stops are not in the plan for the next wave.'], ['captain', 'Bring the captain down', 'It wipes out what they learned and shakes the raiders around. Crossbows are the safest way.'], ['turn', 'Vary what kills them', 'If arrows win every wave, shield bearers get the extra 1.7 every wave.'], ['people', 'Spread your archers', 'Three or more within 2.5 m look like a crowd, and that invites bat swarms.'], ['hold', 'Balance your sides', 'When one side has half as much again as the other, scouts mark the thin one.'],
  ['scroll', 'Read the word from the road', 'It tells you the commander’s taste, what the scouts noticed and what they remember.'], ['caltrops', 'Do not live off one trapped gap', 'The Wary One learns to walk around it.'], ['guard', 'Keep a reserve', `Against the Trickster, hold some fighters on the quiet side for the first ${FEINT.wait} seconds.`], ['clock', 'Let a deadly gap rest', 'After three raids that hardly lost anybody there, the place is forgotten.']] as const;
function Outwit() {
  const blind = [['Zombies have no commander.', 'In Survival most of them go to the side where they got furthest last time.'], ['The first raid is always the usual one.', 'Nobody has seen your castle yet. In a Classic Long Siege the commander starts to choose from wave 3.'], ['The Survival finale is fixed.', `Wave ${LAST_WAVE} always brings its biggest guests. The commander only chooses the rest.`], ['The Long Siege has no flanking orders.', 'Commanders choose who comes there, not which side they start from. Only the Trickster does.'], ['Places take two raids.', `A gap is only refused after ${TWICE} raids in which at least five fell, half or more of them in that one place.`]];
  return <><p className="g-lead">The commander plays by rules, and rules can be used.</p><ul className="c-tips">{TIPS.map(([i, name, t]) => <li key={name}><Icon n={i} size={46} /><div><b>{name}</b><p>{t}</p></div></li>)}</ul>
    <section><h3>Where the commander is blind</h3><ul className="c-blind">{blind.map(([a, b]) => <li key={a}><b>{a}</b> {b}</li>)}</ul></section></>;
}

/** One of the pages, with the way to the others above it. */
export function CommanderPage({ id, go, p, set }: { id: string; go: Go; p: Plan; set: Set }) {
  const t = topicOf(id)!, n = TOPICS.indexOf(t), next = TOPICS[n + 1], page = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { page.current?.scrollTo(0, 0); title.current?.focus({ preventScroll: true }); const bar = page.current?.querySelector('.c-tabs'), b = bar?.querySelector<HTMLElement>('[aria-current]'); if (bar && b) bar.scrollLeft = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2; }, [id]);
  return <article ref={page} className="g-page g-wide c-page scroll" aria-labelledby="g-name" tabIndex={-1}>
    <header><img className="g-face" src={topicPortrait(t, p)} alt="" width={64} height={64} /><div><p>{COMMANDER}</p><h2 id="g-name" ref={title} tabIndex={-1}>{t.name}</h2></div></header>
    <nav className="c-tabs" aria-label={COMMANDER}>{TOPICS.map(x => <button type="button" key={x.id} aria-current={x === t ? 'page' : undefined} onClick={() => go(x.id)}>{x.name}</button>)}</nav>
    {id === 'commander-plan' ? <Planner p={p} set={set} go={go} /> : id === 'commander-fits' ? <Fits set={set} go={go} /> : id === 'commander-waves' ? <Waves p={p} set={set} go={go} /> : id === 'commander-six' ? <Six p={p} set={set} go={go} /> : id === 'commander-learns' ? <Learns go={go} /> : id === 'commander-field' ? <Field /> : <Outwit />}
    {next && <button type="button" className="c-next" onClick={() => go(next.id)}><img className="g-face" src={topicPortrait(next, p)} alt="" width={44} height={44} /><span><small>Next</small><b>{next.name}</b></span><Icon n="next" size={22} /></button>}
  </article>;
}

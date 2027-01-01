'use client';
import { archAlone } from '../editing.ts';
import { withinArea } from '../../sim/villagers.ts';
import { VillageButton } from './VillageBook.tsx';
import { Company, Scouts } from './Promotions.tsx';
import { humanName, namesIn } from '../names.ts';
import { armyName, joining, scoreKey, type Army } from '../../sim/armies.ts';
import { ArmyPicker, NoMercy } from './ArmyPicker.tsx';
import { MapPicker } from './MapPicker.tsx';
import { LONG_GROUNDS, longGround, readLongMap, type LongMap } from '../../sim/longMaps.ts';
// The Long Siege on screen: stores, the next wave, what can be built, the ideas, and the end of it.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { hireCount, DORNAK_RIDERS, postShare, riseShare, SPEC, isBuilding, isKind, isWreck, type Blueprint, type BuildingKind, type Kind, type Piece, type UnitKind } from '../../sim/model.ts';
import { exitRopes, useDrawing } from './RopeWorkshop.tsx';
import { trainingPrice, materialPrice, priceOf, HOUSE_UPGRADE, houseRoom, ARMS, LINE, forecast, BRANCHES, GOODS, IDEAS, PRICE, SITE, startingStock, add, lockOf, open as openTo, priceText, short, times, type Good, type Idea, type Ledger, type Level, type Price, type Wave } from '../../sim/village.ts';
import { HZ, type EvType } from '../../sim/tune.ts';
import { TrapResets } from './TrapResets.tsx';
import { DesignerTile, PlansButton } from './TrapPlans.tsx';
import { pickTool } from '../actions.ts';
import { BUILDS, crenels, isBuild, partStock } from '../../sim/fortifications.ts';
import { piecesOf, storeyAlone, floorOf, stoneCrenels, type Tool, type Wall } from '../editing.ts';
import { alive, capLeader, hpAt, indexOf, since, type Recording } from '../recording.ts';
import { order, player, small, useGame, type Long } from '../store.ts';
import { ENEMIES, RAIDERS, about, isDown, threatAt } from '../story.ts';
import { halls, train } from '../squad.ts';
import { calm } from '../view/live.ts';
import { GROUPS } from '../siege.ts';
import { StairSize, Shelf, FastenMore, choose, useFar, useInSight } from './Build.tsx';
import { AgainButtons, AgainCards } from './Again.tsx';
import { useHud } from './hud.ts';
import { usePhone, B, Kbd, Menu, Meter, Seg, usePick, useTick } from './bits.tsx';
import { BuildIcon, CategorySymbol, DifficultyIcon, Icon, ResultBell, UnitIcon } from './icons.tsx';
import { Picked } from './Review.tsx';
import { Transport } from './Run.tsx';
import { Page } from './Title.tsx';

const GOOD: Record<Good, [icon: string, name: string]> = { wood: ['wood', 'Wood'], stone: ['rock', 'Stone'], food: ['food', 'Food'] };
const span = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const named = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** A price as small pictures. Red where the stores fall short. */
export function Cost({ p, have, size = 14 }: { p: Price; have?: Ledger['stock']; size?: number }) {
  const list = GOODS.filter(g => Math.ceil(p[g] ?? 0)); return <span className="cost" aria-label={priceText(p)}>{list.length ? list.map(g => <span key={g} className={have && have[g] < p[g]! ? 'bad' : ''}><Icon n={GOOD[g][0]} size={size} /><b className="num">{Math.ceil(p[g]!)}</b></span>) : 'Free'}</span>;
}

// ---- top bar ----
export function LongStatus() {
  useTick(); const { ledger: L, rec: r } = usePick('ledger', 'rec'); if (!L || !r) return <div className="status" />; const weather = forecast(L.seed, L.time), c = capLeader(r, player.cursor), cap = (g: Good) => L.stock[g] >= L.cap - 1;
  return (
    <div className="status long">
      <Company />
      {L.practice && <p className="warm" title="This siege does not count for your best">Practice</p>}
      <Menu n="store" className="stores" label="Stores and production" face={<>
        {GOODS.map(g => <span key={g} className="good-of" title={GOOD[g][1]}>
          <Icon n={GOOD[g][0]} size={18} /><b className={`num ${cap(g) ? 'warm' : ''}`}>{Math.floor(L.stock[g])}</b>
        </span>)}
        <Icon n="lower" size={16} />
      </>}>
        <h3>Stores and production</h3>
        {GOODS.map(g => <p key={g}><Icon n={GOOD[g][0]} size={20} />{GOOD[g][1]}
          <b>{Math.floor(L.stock[g])}/{L.cap}</b>
          <span className={cap(g) ? 'warm' : 'good'}>{cap(g) ? 'Full' : `+${L.income[g].toFixed(1)}/s`}</span>
        </p>)}
        <small>{Object.keys(L.sites).some(id => id.startsWith('pile') || id.startsWith('store')) ? 'Goods count once they are set down on a stockpile. A short walk earns more. Each stockpile has room for 250 of everything, a storehouse for 150.' : 'You have no stockpile, so goods go to the bell, where little fits. Build one under Village.'}</small>
        <small>{weather.rain > 0 ? 'Rain · reduced grip and range' : weather.until > 0 ? `Rain in ${Math.ceil(weather.until)} s` : 'Clear skies'}</small>
      </Menu>
      <VillageButton L={L} />
      <Menu n="timer" label={`Wave ${L.coming.n} in ${span(L.next)}`} className="next" face={<><span className="dim">Wave {L.coming.n}</span><b className={`num ${L.next < 10 ? 'bad' : ''}`}>{span(L.next)}</b></>}>
        <h3>Wave {L.coming.n}{L.coming.big ? ', a large one' : ''}</h3>{L.wave ? <Scouts of={L}/> : <p className="dim">Nobody can say whom they will bring.</p>}
        {joining(L.army ?? 'classic', L.coming.n, true) && <p className="warm">{joining(L.army ?? 'classic', L.coming.n, true)}.</p>}
        <button type="button" className="btn" data-shut disabled={L.next <= 5} onClick={() => order({ type: 'call' })}>Let them come now</button>
      </Menu>
      {L.army === 'zombies' || !!L.reserves ? <p title={`${L.left} ${L.army === 'zombies' ? 'zombies' : 'raiders'} left, including reinforcements`}><Icon n="footman" size={18} /><b className="num">{L.left - (L.reserves ?? 0)}</b><span className="dim">active</span>{!!L.reserves && <><b className="num warm">+{L.reserves}</b><span className="dim">waiting</span></>}</p>
        : <p title="Raiders in the yard or on the road"><Icon n="footman" size={18} /><b className="num">{L.left}</b><span className="dim">raiders</span></p>}
      <div className={`bellbox ${c ? 'bad' : 'good'}`}><Icon n="bell" size={18} />{c ? <Meter v={c.p} tone="bad" label="Raiders taking the bell" /> : <span>Safe</span>}</div>
    </div>
  );
}

// ---- dock ----
const ARMY: UnitKind[] = ['archer', 'guard', 'mason', 'longbow', 'crossbow', 'knight', 'pikeman', 'griffinKnight', 'vanguard', 'demolitionist', 'mountainMage'];
type Cat = 'Village' | (typeof GROUPS)[number]['name'] | 'Units';
const CATS: { name: Cat; icon: string; kinds: Tool[] }[] = [
  { name: 'Village', icon: 'house', kinds: ['farm', 'lumber', 'quarry', 'pile', 'house', 'study', 'store', 'healer'] },
  // Village construction offers full arches and battlements, never loose shields or a drawbridge.
  ...GROUPS.map(g => ({ ...g, kinds: g.kinds.filter(k => k !== 'merlon' && k !== 'bridge') })),
  { name: 'Units', icon: 'guard', kinds: ['barracks', ...ARMY] },
];
/** Everything that can be built by now, in the order of the dock. */
export const onLongBar = (known: string[]) => CATS.flatMap(k => k.kinds).filter(t => !lockOf(isBuild(t) ? BUILDS[t].base : t === 'arch' ? 'wedge' : t, known));
const priceOfTool = (t: Tool, wall: Wall, known?: readonly string[]): Price => (t === 'platform' ? storeyAlone(wall).reduce<Price>((sum, p) => add(sum, materialPrice(p)), {}) : t === 'crenels' ? crenels(2, stoneCrenels(wall, undefined, known && { known })).reduce<Price>((sum, part) => add(sum, materialPrice(partStock(part) as Piece)), {}) : t === 'roof' || t === 'hoarding' ? piecesOf(t, wall).reduce<Price>((sum, p) => add(sum, materialPrice(p as Piece)), {}) : isBuild(t) ? BUILDS[t].parts.reduce<Price>((sum, part) => add(sum, materialPrice(partStock(part) as Piece)), {}) : t === 'arch' ? priceOf(archAlone(wall)) : PRICE[t as Kind]);
function Tile({ t, L, call }: { t: Tool; L: Ledger; /** the first steps ask for it */ call?: boolean }) {
  const wall = useGame(g => g.wall), { postHeight } = wall;
  const on = useGame(g => g.tool === t), a = about(t)!;
  const name = t === 'longbow' ? 'Longbow pair' : a.name;
  const lock = lockOf(isBuild(t) ? BUILDS[t].base : t === 'arch' ? 'wedge' : t, L.known);
  const p = ARMY.includes(t as UnitKind) ? trainingPrice(t as UnitKind) : t === 'platform' ? priceOfTool(t, { ...wall, storey: floorOf(wall, L) }) : t === 'post' ? times(PRICE.post, riseShare({kind:t,postHeight})) : priceOfTool(t, wall, L.known);
  const picture = <BuildIcon n={t} />;
  const tile = ARMY.includes(t as UnitKind) ? 'tile unit-tile' : 'tile';
  if (lock) return <button type="button" className={tile + ' shut'} data-call={call} title={`${name}. Work out ${lock.name} in a workshop first.`} aria-label={`${name}, locked. Needs ${lock.name}.`} onClick={() => useGame.setState({ ideas: true, tool: 'select' })}>{picture}<span>{name}</span><i><BuildIcon n="research" size={15} />{lock.name.startsWith(name) ? 'Research' : lock.name.replace(' and ', ' & ')}</i></button>;
  if (ARMY.includes(t as UnitKind)) { // ordered at a barracks, not set down in the yard
    const hall = halls(L)[0], n = Object.values(L.sites).reduce((s, o) => s + (o.queue ?? []).filter(k => k === t).length, 0); if (!hall) return <button type="button" className={tile + ' shut'} data-call={call} title={`${name}. Build a barracks first.`} aria-label={`${name}. Build a barracks first.`} onClick={() => pickTool('barracks')}>{picture}<span>{name}</span><i>Barracks first</i></button>;
    return <button type="button" className={tile} data-call={call} title={`Order: ${name.toLowerCase()}, ${priceText(p)}. ${a.line}`} aria-label={`Order: ${name.toLowerCase()}, ${priceText(p)}. ${n} ordered.`} data-dear={!!short(L.stock, p)} onClick={() => train(t as UnitKind)}>{picture}<span>{name}</span>{n > 0 && <b className="num queued">{n}</b>}<i><Cost p={p} have={L.stock} size={12} /></i><Kbd k={t} /></button>;
  }
  const label=a.name+', '+priceText(p)+'. '+a.line;
  return <button type="button" className={tile} data-call={call} aria-pressed={on} title={label} aria-label={label} data-dear={!!short(L.stock, p)} onClick={e => choose(e, on ? 'select' : t)}>{picture}<span>{a.name}</span><i><Cost p={p} have={L.stock} size={12} /></i><Kbd k={t} /></button>;
}
/** What it costs to mend everything that is worn, read off the recording. */
function mending(r: Recording, L: Ledger, only?: string): Price {
  let p: Price = {};
  for (const b of r.bodies) {
    if (!b || L.repairs?.[b.id] || isWreck(b.id) || b.frame || b.parent || b.side === 'raid' ||
        !b.type || !alive(b, player.cursor) || !isKind(b.type) || (only && b.id !== only)) continue;
    if (SPEC[b.type].mat === 'trap' && b.type !== 'sand' && b.type !== 'moat') continue;
    const wear = 1 - hpAt(r, b.slot, player.cursor);
    if (wear <= 0.03) continue;
    const part = r.blueprint.pieces.find(piece => piece.id === b.id);
    if (part && !withinArea(L.area, part.x, part.z)) continue;
    p = add(p, part?.cut || part?.rise ? priceOf({ pieces: [part] }) : PRICE[b.type],
      wear * 0.6 * (!part?.cut && b.type === 'post' ? postShare(b.dims[1]) : 1));
  }
  return p;
}
export function LongDock() {
  const tight = usePhone(), drawer = useHud(h => h.drawer);
  const drawing = useDrawing();
  useTick(); const { tool, ledger: L, rec: r, ideas, set } = usePick('tool', 'ledger', 'rec', 'ideas', 'set'), [cat, setCat] = useState<Cat>('Village'), rail = useRef<HTMLDivElement>(null); useEffect(() => { const k = CATS.find(x => x.kinds.includes(tool)); if (k) setCat(k.name); }, [tool]); useInSight(rail, tool);
  const { bp, seen } = usePick('bp', 'seen'), wanted = L && !seen.includes('long-steps') ? nextStep(L, bp)?.[2] : undefined, more = useFar(rail, `${cat} ${!!L} ${L?.known.length}`);
  // the first steps open the shelf they talk about, once for each step
  useEffect(() => { const k = CATS.find(x => wanted && x.kinds.includes(wanted)); if (k) setCat(k.name); }, [wanted]);
  useEffect(() => { rail.current?.querySelector('[data-call="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }, [wanted, cat]);
  if (!L || !r) return <section className="dock long" />;
  const jam = L.jams?.find(j => !j.clearing) ?? L.jams?.[0];
  const fix = mending(r, L), worn = !!GOODS.find(g => (fix[g] ?? 0) >= 0.5), next = IDEAS.some(i => openTo(i, L.known)) && !L.study && Object.entries(L.sites).some(([id, s]) => id.startsWith('study') && s.done >= 1), all = small();
  return (
    <section className="dock long" aria-label="Build" data-drawer={drawer}>
      <Transport />
      <div className="fixed-tools" role="toolbar" aria-label="Tools">
        {([['select', 'Select'], ['fasten', 'Fasten'], ['erase', 'Remove']] as const).map(([t, name]) => <button type="button" key={t} className="tile" aria-pressed={tool === t && !drawing} title={name} data-tool={t} onClick={() => {exitRopes();pickTool(tight && tool === t ? 'select' : t)}}><BuildIcon n={t} size={34} /><span>{tight && tool === t && t !== 'select' ? 'Done' : name}</span></button>)}
        <DesignerTile />
        {jam && <button type="button" className="tile" data-call="true" title={`${jam.gate} is blocked. Send a villager to move the debris.`} disabled={jam.clearing} onClick={() => order({ type: 'clear', id: jam.gate })}><BuildIcon n="gate" size={32} /><span>{jam.clearing ? 'Clearing' : 'Clear gate'}</span><i>{jam.gate}</i></button>}
        <button type="button" className="tile" disabled={!worn} title={worn ? `Mend worn pieces in the work area, ${priceText(fix)}` : 'Nothing is worn'} onClick={() => order({ type: 'mend', id: null })}><BuildIcon n="repair" size={34} /><span>Repair{Object.keys(L.repairs ?? {}).length ? ` (${Object.keys(L.repairs!).length})` : ''}</span>{worn && <i><Cost p={fix} have={L.stock} size={12} /></i>}</button>
        {L.broke > 0 && <button type="button" className="tile" data-call="true" title={`Clear the rubble, mend what is worn and put back ${L.broke} broken piece${L.broke > 1 ? 's' : ''}, as far as the stores go`} onClick={() => order({ type: 'rebuild' })}><BuildIcon n="rebuild" size={34} /><span>Rebuild ({L.broke})</span><i><Cost p={L.again} have={L.stock} size={12} /></i></button>}
        <button type="button" className="tile ideas" aria-pressed={ideas} data-call={next} title="Ideas" onClick={() => set({ ideas: !ideas })}><BuildIcon n="research" size={34} /><span>Ideas</span><Kbd k="ideas" />{L.study ? <Meter v={1 - L.study.left / IDEAS.find(i => i.id === L.study!.id)!.secs} tone="good" label="Being worked out" /> : next ? <i className="warm">choose</i> : null}</button>
        {tight && <Shelf />}
      </div>
      <div className="shelves">
        <div className="tabs" role="toolbar" aria-label="Kinds of things to build">{CATS.map(k => <button type="button" key={k.name} className="tab-of" aria-pressed={cat === k.name} data-call={!!wanted && k.kinds.includes(wanted)} onClick={() => { setCat(k.name); rail.current?.querySelector(`[aria-label="${k.name}"]`)?.scrollIntoView({ inline: 'start', block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }}><CategorySymbol name={k.name} />{k.name}</button>)}</div>
        <PlansButton />
        <div ref={rail} className="rail" onWheel={e => { if (!e.deltaX) rail.current!.scrollLeft += e.deltaY; }}>{CATS.filter(k => all || k.name === cat).map(k => <div key={k.name} className="group" role="group" aria-label={k.name}>{all && <h3>{k.name}</h3>}<div>{k.kinds.filter(t => t !== 'gate' && t !== 'logroll').map(t => <Tile key={t} t={t} L={L} call={t === wanted} />)}</div></div>)}</div>
        {more}
      </div>
    </section>
  );
}

// ---- ideas ----
export function Ideas() {
  const { ledger: L, ideas, set } = usePick('ledger', 'ideas', 'set'), [branch, setBranch] = useState<Idea['branch']>('Walls'); if (!ideas || !L) return null;
  const sites = Object.entries(L.sites).filter(([id]) => id.startsWith('study')), ready = sites.filter(([, s]) => s.done >= 1), hands = ready.reduce((n, [id]) => n + (L.hands[id] ?? 0), 0), now = L.study && IDEAS.find(i => i.id === L.study!.id)!, thin = small();
  const card = (i: Idea) => {
    const has = L.known.includes(i.id), on = L.study?.id === i.id, can = openTo(i, L.known), lack = short(L.stock, i.price), need = i.needs.filter(n => !L.known.includes(n)).map(n => IDEAS.find(x => x.id === n)!.name);
    return <li key={i.id} className="idea" data-state={has ? 'known' : on ? 'now' : can ? 'open' : 'shut'}><h4>{i.gives?.[0] && <BuildIcon n={i.gives[0] === 'wedge' ? 'arch' : i.gives[0]} size={26} />}{i.name}{has && <Icon n="check" size={18} className="good" />}</h4><p>{i.line}</p>
      {has ? null : on ? <><Meter v={1 - L.study!.left / i.secs} tone="good" label={`${i.name}, progress`} /><button type="button" className="btn" onClick={() => order({ type: 'study', id: null })}>Stop, keep what is left</button></> : can ? <button type="button" className="btn" disabled={!ready.length || !!lack || !!L.study} title={!ready.length ? 'Build a workshop first' : L.study ? 'One idea at a time' : lack ? `Not enough ${lack}` : undefined} onClick={() => order({ type: 'study', id: i.id })}><Cost p={i.price} have={L.stock} /><span className="dim">{i.secs} s</span></button> : <small>Needs {need.join(' and ')}</small>}</li>;
  };
  return (
    <section className="panel ideas-sheet rise" aria-label="Ideas">
      <header><h2>Ideas</h2><p className={ready.length && hands ? 'dim' : 'warm'}>{!sites.length ? 'Build a workshop to work these out.' : !ready.length ? 'The workshop is going up.' : !hands ? 'Nobody works in the workshop. Select it to send someone.' : now ? `Working out ${now.name}. ${Math.ceil(L.study!.left / (hands * SITE.study.rate))} s to go.` : 'Pick one. The siege goes on meanwhile, or pause to think.'}</p><span className="num dim">{L.known.length} of {IDEAS.length}</span><B n="close" label="Close" go={() => set({ ideas: false })} /></header>
      {thin && <Seg label="Branch" value={branch} of={BRANCHES.map(b => [b, b] as const)} go={setBranch} />}
      <div className="branches scroll">{BRANCHES.filter(b => !thin || b === branch).map(b => <section key={b}>{!thin && <h3>{b}</h3>}<ul>{IDEAS.filter(i => i.branch === b).map(card)}</ul></section>)}</div>
    </section>
  );
}

// ---- over the yard ----
/** Ordering soldiers: who comes next, who waits, and where they go. */
function Hall({ id, L }: { id: string; L: Ledger }) {
  const site = L.sites[id], q = site.queue ?? [], state = L.arms[id], left = Math.ceil(site.left ?? ARMS[q[0]] ?? 0); return <>
    <div className="hire">{ARMY.filter(k => !lockOf(k, L.known)).map(k => { const name = k === 'longbow' ? 'Longbow pair' : about(k)!.name, price = trainingPrice(k), lack = short(L.stock, price); return <button type="button" key={k} className="btn" disabled={q.length + hireCount(k) > LINE} data-dear={!!lack} title={`${name}, ${priceText(price)}, ${ARMS[k]} s per soldier`} aria-label={`Order: ${name.toLowerCase()}, ${priceText(price)}`} onClick={() => train(k)}><UnitIcon n={k} size={20} /><span>{name}</span><Cost p={price} have={L.stock} size={12} /></button>; })}</div>
    {q.length > 0 && <><small>{site.done < 1 ? 'They start when it is ready' : L.alarm === 'shelter' ? 'Training paused until the all clear' : state === 'inside' ? `${about(q[0])!.name} ready in ${left} s` : state ? 'A villager is on the way' : L.villagers ? 'Waiting to start' : 'Waiting for a villager'}</small>{state === 'inside' && <Meter v={1 - (site.left ?? 0) / ARMS[q[0]]!} tone="good" label="Putting on gear" />}<div className="line-up">{q.map((k, i) => <button type="button" key={i} className="btn" title={`Call off: ${about(k)!.name.toLowerCase()}. You get everything back.`} aria-label={`Call off: ${about(k)!.name.toLowerCase()}`} onClick={() => order({ type: 'untrain', id, at: i })}><UnitIcon n={k} size={18} /><Icon n="close" size={10} /></button>)}</div></>}
    <small>{matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Right click'} the ground or a wall to move the flag, where new soldiers gather.</small>
  </>;
}
/** Workers, repairs and taking down, for whatever is selected. */
/** Stairs that stand can still take more or fewer steps while the siege goes on. */
function LiveStairs({ id, L }: { id: string; L: Ledger }) {
  const { bp, say, set } = usePick('bp', 'say', 'set'), p = bp.pieces.find(q => q.id === id); if (!p || p.cut) return null;
  return <StairSize p={p} go={q => {
    const lack = short(L.stock, { wood: (PRICE.stairs.wood ?? 0) * (riseShare(q) - riseShare(p)) }); if (lack) return say(`Not enough ${lack}`);
    const to = { ...q, id: 'stairs-' + (1 + Math.max(L.used.stairs ?? 0, ...bp.pieces.filter(o => o.kind === 'stairs').map(o => +o.id.split('-')[1]))) };
    if (order({ type: 'restep', id, piece: to })) set({ bp: { ...bp, pieces: bp.pieces.map(o => o.id === id ? to : o) }, sel: to.id });
  }} />;
}
function Handle({ r, L }: { r: Recording; L: Ledger }) {
  useTick(); const sel = useGame(g => g.sel), b = r.bodies.find(x => x?.id === sel), set = useGame(g => g.set); if (!sel || !b || b.side === 'raid' || b.frame || b.kind === 'bell' || !alive(b, player.cursor) || !b.type) return null;
  if (b.kind === 'unit') return isDown(r, b.id, player.cursor) ? null : b.type === 'villager'
    ? <VillageButton L={L} initial={b.id}/> : <div className="tools"><button type="button" className="btn" onClick={() => { order({ type: 'sell', id: sel }); set({ sel: null }); }}>Back to village work</button></div>;
  if (!isKind(b.type)) return null;
  const original = r.blueprint.pieces.find(p=>p.id===sel);
  const outside = original && !withinArea(L.area, original.x, original.z);
  const k = b.type, site = isBuilding(k) ? L.sites[sel] : undefined, K = isBuilding(k) ? SITE[k as BuildingKind] : null, at = L.hands[sel] ?? 0, wear = Math.max(0, 1 - hpAt(r, b.slot, player.cursor)), fix = b.parent ? {} : mending(r, L, sel);
  const cost = site?.expanded ? add(PRICE[k], HOUSE_UPGRADE.price)
    : original?.cut ? priceOf({pieces:[original]})
    : k === 'post' ? times(PRICE.post, postShare(b.dims[1]))
    : original?.tree || original?.sling || (original?.rise && !b.parent) ? priceOf({pieces:[original]}) : PRICE[k];
  // Fragments have individual salvage shares known only to the simulation.
  const back = isWreck(b.id) || b.parent ? {} : L.fullRefunds?.includes(sel) ? cost : times(cost, 0.5 * (1 - wear));
  const burning = k === 'house' && indexOf(r).fires.get(sel)?.some(([from, to]) => from <= player.cursor && player.cursor < to);
  return <>
    {outside && wear > .03 && <small className="warm">{L.repairs?.[sel] ? 'Repair paused' : 'Repair unavailable'} · outside the work area</small>}
    {!outside && L.repairs?.[sel] && <small>Repair ordered · up to {Math.ceil(L.repairs[sel] / 0.14)} s of work left</small>}
    {site && wear >= 0.55 && <small className="bad">Unsafe · repair to reopen</small>}
    {site && site.done >= 1 && L.ways[sel] !== undefined && <small className={L.ways[sel] > 9 ? 'warm' : ''}>{Object.keys(L.sites).some(id => id.startsWith('pile') || id.startsWith('store')) ? 'Stockpile' : 'No stockpile. The bell is'} {Math.round(L.ways[sel])} m away{L.ways[sel] > 9 ? '. One closer by would bring in more' : ''}</small>}
    {k === 'house' && site && site.done >= 1 && <>
      <small>{site.expanded ? 'Upgraded · ' : ''}{wear >= .55 ? 'When repaired, room for ' : 'Room for '}{houseRoom(site, L.known.includes('lofts'))} people</small>
      {!site.expanded && <div className="tools">
        <button type="button" className="btn" disabled={burning || wear >= .55 || !!short(L.stock, HOUSE_UPGRADE.price)}
          aria-label={`Upgrade +${HOUSE_UPGRADE.places} places for ${priceText(HOUSE_UPGRADE.price)}`}
          title={burning ? 'Put out the fire first' : 'Upgrade this house once'} onClick={() => order({ type: 'expand', id: sel })}>
          Upgrade +{HOUSE_UPGRADE.places} <Icon n="people" size={18} /> <Cost p={HOUSE_UPGRADE.price} have={L.stock} />
        </button>
      </div>}
    </>}
    {k === 'pile' && site && site.done >= 1 && <small>Raiders can burn it or carry goods off. Keep soldiers close.</small>}
    {k === 'barracks' && site && wear < 0.55 && <Hall id={sel} L={L} />}
    {site && site.done < 1 && <><Meter v={site.done} tone="warm" label="Going up" /><small>Ready in {Math.ceil((1 - site.done) * K!.build)} s</small></>}
    {site && site.done >= 1 && K!.hands > 0 && <div className="count"><Icon n="villager" size={20} /><span>{at} assigned · limit</span><button type="button" className="btn" aria-label="Fewer workers" disabled={site.want <= 0} onClick={() => order({ type: 'hands', id: sel, want: site.want - 1 })}>−</button><output className="num">{site.want}</output><button type="button" className="btn" aria-label="More workers" disabled={site.want >= K!.hands} onClick={() => order({ type: 'hands', id: sel, want: site.want + 1 })}>+</button></div>}
    {site && site.done >= 1 && K!.hands > 0 && wear < .55 && <small>
      {L.hiding ? 'Taking shelter' : L.pausedSites[sel] ?? (at
        ? L.roster.filter(u => u.site === sel).map(u => humanName({ id: u.key })).filter(Boolean).join(', ') || 'Away from the site'
        : 'Waiting for a free worker')}
    </small>}
    {wear > 0.03 && b.kind !== 'engine' && !b.parent && <div className="gauge"><span>Condition</span><Meter v={1 - wear} tone={wear > 0.5 ? 'bad' : 'warm'} label="Condition" /></div>}
    {k === 'stairs' && !b.parent && !isWreck(sel) && <LiveStairs id={sel} L={L} />}
    <div className="tools">{GOODS.some(g => (fix[g] ?? 0) > 0.2) && <button type="button" className="btn" disabled={!!short(L.stock, fix)} onClick={() => order({ type: 'mend', id: sel })}><Icon n="repair" size={18} /><Cost p={fix} have={L.stock} /></button>}<button type="button" className="btn sell" title="Undamaged new pieces return their full cost for ten seconds. Later refunds depend on wear." onClick={() => { order({ type: 'sell', id: sel }); set({ sel: null }); }}><Icon n="erase" size={18} /><span>{isWreck(sel) ? 'Clear rubble' : `Sell ${SPEC[k].name.toLowerCase()}`}</span>{GOODS.some(g => (back[g] ?? 0) >= 1) ? <span>· +{priceText(Object.fromEntries(GOODS.map(g => [g, Math.floor(back[g] ?? 0)])))}</span> : null}</button></div>
  </>;
}
const TOLD: Partial<Record<EvType, number>> = { front: 6, strain: 2, ruin: 4, jam: 5, wave: 5, learnt: 6, rank: 4, wrecked: 4, lost: 5, looted: 3.5, recovered: 2.5, hide: 4, born: 2.5 };
/** The last thing worth knowing, then the thing to watch. */
function Crier({ r }: { r: Recording }) {
  useTick(); const c = player.cursor, th = threatAt(r, c); let said: ReactNode = null, tone = 'l0';
  for (let i = since(r.events, c - 6 * HZ); i < r.events.length && r.events[i].tick <= c; i++) { const e = r.events[i], s = TOLD[e.type]; if (!s || c - e.tick > s * HZ || (e.type === 'wrecked' && !isBuilding(e.id.split('-')[0]))) continue; said = e.type === 'learnt' ? <><b>{e.observed}. </b>{e.inferred}</> : e.observed; tone = ['wave', 'wrecked', 'hide', 'lost', 'looted'].includes(e.type) ? 'l1' : 'l0'; }
  if (!th.spatial && (th.level === 2 || (!said && th.level))) { said = th.text; tone = `l${th.level}`; } return said ? <p className={`panel crier threat ${tone}`} role="status">{typeof said === 'string' ? namesIn(said, r, true) : said}</p> : null;
}
type Has = (k: string) => number;
const STEPS: [text: string, done: (L: Ledger, has: Has) => boolean, tool: Tool][] = [
  ['Build a farm, so you can feed more people', (_, has) => has('farm') > 0, 'farm'], ['Build a stone yard', (_, has) => has('quarry') > 0, 'quarry'], ['Build a barracks under Units', (_, has) => has('barracks') > 0, 'barracks'], ['Order an archer there', (_, has) => has('archer') > 0, 'archer'],
  ['Close a gap in front with posts', (_, has) => has('post') + has('stone') >= 4, 'post'], ['Build a workshop and choose an idea', L => !!L.study || L.known.length > 0, 'study'],
];
const hasIn = (bp: Blueprint): Has => k => bp.pieces.filter(p => p.kind === k).length + bp.units.filter(u => u.kind === k).length;
/** The first of the first steps that is not done yet. */
const nextStep = (L: Ledger, bp: Blueprint) => STEPS.find(([, done]) => !done(L, hasIn(bp)));
/** The first ten minutes in five lines. Goes away when they are done or not wanted. */
function FirstSteps({ L }: { L: Ledger }) {
  const { bp, seen, sel, tool } = usePick('bp', 'seen', 'sel', 'tool'), has = hasIn(bp), left = STEPS.filter(s => !s[1](L, has)).length, over = seen.includes('long-steps'), stop = () => { if (!useGame.getState().seen.includes('long-steps')) { useGame.getState().meet('long-steps'); useGame.setState({ news: null }); } };
  useEffect(() => { if (!left && !over) stop(); }, [left, over]); if (over || !left || sel || (small() && tool !== 'select')) return null;
  const next = nextStep(L, bp)!;
  return <aside className="panel steps" aria-label="First steps">
    <B n="close" label="Hide" go={stop} />
    <details><summary>First steps · {STEPS.length - left} of {STEPS.length}</summary><ol>{STEPS.map(([text, done]) => <li key={text} data-done={done(L, has)}><Icon n={done(L, has) ? 'check' : 'dot'} size={16} />{text}</li>)}</ol></details>
    <p>{next[0]}</p>
  </aside>;
}
export function LongRun() {
  const { rec: r, ledger: L, playing, ideas, tool } = usePick('rec', 'ledger', 'playing', 'ideas', 'tool'), drawing = useDrawing(); if (!r || !L || r.result) return null;
  return <><Picked><Handle r={r} L={L} /></Picked>{!ideas && (L.pending?.length ? <details className="panel restore-plans" open={!L.fighting}><summary>{L.pending.length} inactive {L.pending.length === 1 ? 'trap' : 'traps'}</summary><TrapResets village={L} /></details> : <FirstSteps L={L} />)}<Crier r={r} />{!playing && <p className="panel paused" role="status"><Icon n="pause" size={18} /> Paused. You can still build and choose ideas.</p>}{!playing && !drawing && tool === 'fasten' && <div className="above"><FastenMore /></div>}<Ideas /></>;
}

// ---- before and after ----
export function LongEnding() {
  const { ending, ledger: L, longBests, set, build, phase } = usePick('ending', 'ledger', 'longBests', 'set', 'build', 'phase'); if (!ending || !L || phase !== 'review') return null; const best = longBests[scoreKey(L.level, L.army, L.merciless, L.map)];
  return (
    <div className="ending"><div className="panel rise vellum" role="dialog" aria-label="The siege is over">
      <ResultBell won={false} /><h2>The bell is lost</h2><p>Your village held for {span(L.time)}{L.wave ? `, through ${named(Math.max(0, L.wave - 1), 'wave')}` : ''}.</p>
      {L.practice && <p className="dim">Practice. This siege does not count for your best.</p>}
      <dl><div><dt>Held for</dt><dd className="num">{span(L.time)}</dd></div><div><dt>Reached</dt><dd className="num">Wave {L.wave}</dd></div><div><dt>Raiders down</dt><dd className="num">{L.downed}</dd></div><div><dt>Most people</dt><dd className="num">{L.peak}</dd></div><div><dt>Ideas</dt><dd className="num">{L.known.length} of {IDEAS.length}</dd></div><div><dt>Best</dt><dd className="num">{best ? span(best.minutes * 60) : L.practice ? '–' : span(L.time)}</dd></div></dl>
      <div className="row2"><button type="button" className="go" autoFocus onClick={() => set({ ending: null })}>See why it fell</button><AgainButtons mode="long" seed={L.seed} /><button type="button" className="btn" onClick={build}>New siege</button></div>
    </div></div>
  );
}
const LEVELS: [Level, string, string][] = [['easy', 'Easy', 'Smaller waves, further apart'], ['normal', 'Normal', 'The siege as it was meant'], ['hard', 'Hard', 'Bigger waves and bare stores']];
export function LongMenu() {
  const [army, setArmy] = useState<Army>('classic'), [mercy, setMercy] = useState(true), [map, setMap] = useState<LongMap>('pass'), ground = readLongMap(map), cruel = !mercy && army !== 'zombies';
  const { long, longBests, beginLong, open, early, brink } = usePick('long', 'longBests', 'beginLong', 'open', 'early', 'brink'), [ask, setAsk] = useState<Level | null>(null), [old, setOld] = useState<Long | null>(long), lost = old ? null : early.long ?? brink.long;
  useEffect(() => { if (long) setOld(long); else void import('../storage.ts').then(s => s.load<Long>('long')).then(l => setOld(l?.village ? l : null)); }, [long]);
  return (
    <Page title="The Long Siege" note="Waves never stop. Your farms, saw pits and stone yards pay for everything, so guard them as well as the bell.">
      {old && <button type="button" className="go wide" onClick={() => void open('long')}>Continue {armyName[old.village.army ?? 'classic']} at wave {old.village.wave}<small>{old.village.practice ? 'Practice, ' : ''}{longGround(old.village.map).name}, {old.village.merciless ? 'No mercy, ' : ''}{LEVELS.find(l => l[0] === old.village.level)?.[1]}, held for {span(old.village.time)}</small></button>}
      {lost && <AgainCards mode="long" seed={lost.village.seed} place={longGround(lost.village.map).name} army={lost.village.army} merciless={lost.village.merciless} level={LEVELS.find(l => l[0] === lost.village.level)?.[1]} />}
      <MapPicker grounds={LONG_GROUNDS} folder="long/" map={map} choose={v => { setMap(v); setAsk(null); }} />
      <ArmyPicker army={army} choose={v => { setArmy(v); setAsk(null); }} />
      <NoMercy army={army} on={cruel} set={v => { setMercy(!v); setAsk(null); }} />
      <ul className="cards three">{LEVELS.map(([d, name, text]) => <li key={d}><button type="button" className="card" onClick={() => (old || lost ? setAsk(d) : beginLong(d, army, cruel, map))}><DifficultyIcon level={d} /><b>{name}</b><small>{text}</small><small>Starts with {priceText(startingStock(d, map))}</small><span className="foot"><span>{longBests[scoreKey(d, army, cruel, ground)] ? `Best ${span(longBests[scoreKey(d, army, cruel, ground)]!.minutes * 60)}, wave ${longBests[scoreKey(d, army, cruel, ground)]!.wave}` : 'Not tried yet'}</span></span></button></li>)}</ul>
      {ask && <div className="ask" role="alertdialog" aria-label="Start a new siege"><p>{old ? `A new siege replaces the one you held to wave ${old.village.wave}.` : 'A new siege replaces the village you can retry with.'}</p><button type="button" className="btn danger" autoFocus onClick={() => beginLong(ask, army, cruel, map)}>Start a new siege</button><button type="button" className="btn" onClick={() => setAsk(null)}>Keep the old one</button></div>}
      <ul className="how"><li><Icon n="villager" size={22} /><span><b>Villagers do the work.</b> They choose their own jobs. Open Village at the population count to change their priorities or sound the alarm.</span></li><li><Icon n="food" size={22} /><span><b>Food brings people.</b> Spare food and a free bed in a house, and someone new moves in.</span></li><li><Icon n="research" size={22} /><span><b>A workshop finds ideas.</b> They unlock stone, traps, engines and better soldiers.</span></li><li><Icon n="pause" size={22} /><span><b>Pause whenever you like.</b> You can build and choose while time stands still. The siege saves itself.</span></li></ul>
    </Page>
  );
}

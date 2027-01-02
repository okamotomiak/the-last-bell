'use client';
import { YardCopy } from '../trapPlans.ts';
import { PlateLoad } from './DesignTools.tsx';
import { ArchControls } from './ArchControls.tsx';
import { animal, weightOfGear, triggers, type Gear } from '../../sim/fittings.ts';
import { dropTitle, dropHint } from '../deadfalls.ts';
import { TrapPicker, PlansButton, SaveTrap, DesignerTile } from './TrapPlans.tsx';
import { openRopes, exitRopes, useDrawing } from './RopeWorkshop.tsx';
import { Ropes } from './Ropes.tsx';
import { Company, Equipment } from './Promotions.tsx';
import { Arrival } from '../campaign/Arrival.tsx';
import { bonus } from '../campaign/journey.ts';
import { CAMPAIGN, chapter, orderOf, actOf } from '../../sim/campaign.ts';
import { humanName } from '../names.ts';
import { useMemo, useEffect, useRef, useState, type RefObject } from 'react';
import { BUILDS, isBuild, buildCost } from '../../sim/fortifications.ts';
import { RISE, ROOF, spanOf, lockedCastle, pieceLabel, trapCapacity, trapDepletion, pieceCost, sizeOf, POST_HEIGHTS, riseShare, FASTEN_COST, SPEC, UNIT_KINDS, UNIT_SPEC, contacts, cost, isBow, isStone, isTrap, isWood, label, runIssue, type Blueprint, type Piece, type RunIssue, type EngineType, type FastenKind, type Kind, type Scenario, type Unit } from '../../sim/model.ts';
import { goalText, taskText } from '../../sim/goals.ts';
import { survivalOnlyUnits, unlockAfter, waveLock } from '../../sim/unlocks.ts';
import { healCost, repairCost, salvageValue } from '../../sim/survival.ts';
import { lockOf, stoneFloors, tieLock } from '../../sim/village.ts';
import { HEIGHTS, STOREY, type Storey } from '../../sim/storeys.ts';
import { duplicate, liftable, pickTool, raise, regroup, remove, tilt, turn } from '../actions.ts';
import { LESSONS, lessonKey } from '../campaign/lessons.ts';
import { chosen, grouped } from '../groups.ts';
import { MANY } from '../squad.ts';
import { handles } from '../triggers.ts';
import { attached, isPieceTool, isPlacing, isUnitTool, listPrice, movePiece, removePiece, reroof, setPlateLoad, floorOf, spanFor, standing, stoneCrenels, type Tool } from '../editing.ts';
import { refit, restep } from '../stairs.ts';
import { weight } from '../guide/entries.ts';
import { FIGHTERS, isRaiderKind } from '../../sim/roster.ts';
import { subjectPicture, woodcut } from '../portraits.ts';
import { toYard } from '../keys.ts';
import { treatment } from '../trials.ts';
import { GROUPS, attackCost, defenseCost } from '../siege.ts';
import { Extend } from './Extend.tsx';
import { Tune, flipTune, tunable, useTune } from './Tune.tsx';
import { canRead, openGuide } from '../guide/open.tsx';
import { coarse, modeOf, stones, useGame } from '../store.ts';
import { about, coming, raidCount, weatherWords } from '../story.ts';
import { cancelPending, nudgeSelected, placePending, turnPending } from '../view/editor.tsx';
import { focusSelected } from '../view/camera.tsx';
import { calm } from '../view/live.ts';
import { Hand } from './Touch.tsx';
import { flip, useHud } from './hud.ts';
import { usePhone, B, Kbd, Meter, Rank, Seg, usePick, useScenario } from './bits.tsx';
import { EngineCondition, PersonCondition, SteamGauge, MightGauge } from './Condition.tsx';
import { BuildIcon, CategorySymbol, Icon, Star } from './icons.tsx';
import { Dials, SiegeEditor } from './Lab.tsx';
import { Between } from './Survival.tsx';

export const toolCost = (t: Tool) => (isBuild(t) ? buildCost(t) : isPieceTool(t) ? SPEC[t].cost : isUnitTool(t) ? UNIT_SPEC[t].cost : t === 'arch' ? 7 * SPEC.wedge.cost : 0);
export const allowed = (t: Tool, s: Scenario) => (t === 'crenels' ? s.allowed.includes('merlon') || s.allowed.includes('stone') : isBuild(t) ? BUILDS[t].parts.every(([kind]) => s.allowed.includes(kind)) : isPieceTool(t) ? s.allowed.includes(t) : isUnitTool(t) ? !!s.units?.includes(t) : t === 'arch' ? s.allowed.includes('wedge') : t !== 'fasten' || !lockedCastle(s));
const PALETTE: { name: string; kinds: Tool[] }[] = [...GROUPS, { name: 'Units', kinds: [...UNIT_KINDS,...survivalOnlyUnits,...FIGHTERS.filter(isRaiderKind)] }];
/** Keeps the chosen tile in sight when a key chose it. */
export const useInSight = (rail: RefObject<HTMLDivElement | null>, tool: Tool) => useEffect(() => { rail.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }, [rail, tool]);
// Page to the first cut-off tile, even when the preceding group uses different widths.
export function useFar(rail: RefObject<HTMLDivElement | null>, shown: unknown) {
  const [edges, setEdges] = useState({ back: false, next: false });
  useEffect(() => {
    const r = rail.current;
    if (!r) return;
    const look = () => {
      const back = r.scrollLeft > 1, next = r.scrollLeft + r.clientWidth < r.scrollWidth - 1;
      setEdges(old => old.back === back && old.next === next ? old : { back, next });
    };
    const observer = new ResizeObserver(look);
    observer.observe(r);
    for (const group of r.children) observer.observe(group);
    look();
    r.addEventListener('scroll', look, { passive: true });
    return () => { observer.disconnect(); r.removeEventListener('scroll', look); };
  }, [rail, shown]);
  function page(forward: boolean) {
    const r = rail.current!;
    const { left, right } = r.getBoundingClientRect();
    const tiles = Array.from(r.querySelectorAll('.tile'));
    const edge = (forward ? tiles : tiles.reverse()).find(tile => {
      const rect = tile.getBoundingClientRect();
      return forward ? rect.right > right + 1 : rect.left < left - 1;
    });
    if (edge) edge.scrollIntoView({ inline: forward ? 'start' : 'end', block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    else r.scrollLeft = forward ? r.scrollWidth : 0;
  }
  return (edges.next || edges.back) && <div className="more rail-pages">
    <B n="back" label="Previous pieces" go={() => page(false)} disabled={!edges.back} />
    <B n="next" label="More pieces" go={() => page(true)} disabled={!edges.next} />
  </div>;
}
const HOW: Partial<Record<Tool, [mouse: string, touch: string]>> = {
  post: ['Click to set one post. Drag to set a row.', 'Tap where it goes. The dashed grip draws a row.'], beam: ['Point at a post to set a beam on top. Drag across posts for a row.', 'Aim at a post to set a beam on top.'], stone: ['Click for one block. Drag a rectangle for a course.', 'Tap where it goes. The dashed grip draws a course.'],
  brace: ['Point at the side of a wall or post. The brace leans in from there.', 'Aim at the side of a wall. The brace leans in from there.'], arch: ['Point at the middle of the opening. Both feet need the same height.', 'Aim at the middle of the opening. Both feet need the same height.'],
  timberWall: ['Press where it begins and drag to where it ends. Turn it to put the braces on the other side.', 'Tap where it goes. The dashed grip makes it longer. Turn it to put the braces on the other side.'],
  crenels: ['Click the top of a wall or a floor for two metres at the nearest edge. Drag along the edge for a longer row.', 'Tap near the edge of a floor or a wall top. The dashed grip makes the row longer.'],
  platform: ['Press at one corner and drag to the opposite one. Drag on top of a platform to build the next floor. Turn it to move the stairs.', 'Tap where it goes. The dashed grip makes it larger. Tap on top of a platform to build the next floor.'],
  roof: ['Click to set a roof on its own posts. Point at a floor and its posts find room there. Point at a post or a beam to lay it on top. Drag for a row.', 'Aim at the ground or a floor for a roof on its own posts, or at a post to lay it on top.'], hoarding: ['Point at the top of a wall or near the edge of a floor. It hangs out over that edge and moves along to where it fits. Turn it to change the side. Drag for a row.', 'Aim at the top of a wall or near the edge of a floor. It hangs out over that edge.'],
  fasten: ['Click a joint. Each click steps through rope, iron or mortar, and none.', 'Tap a joint. Each tap steps through rope, iron or mortar, and none.'], erase: ['Click anything to take it away for a full refund.', 'Tap anything to take it away for a full refund.'],
};
/** Steps of stairs that stand already, and a way to fit them again once the wall beside them has changed. */
export function StairSize({ p, go }: { p: Piece; go?: (to: Piece) => void }) {
  const { bp, edit, say } = usePick('bp', 'edit', 'say'), s = useScenario(), n = p.rise ?? 6;
  const put = (g: ReturnType<typeof refit>) => !g ? say('No wall beside these stairs') : g.error ? say(g.error) : go ? go(g.piece!) : edit(movePiece(g.piece!, s));
  return <div className="wall-size"><Count label={`Steps, ${(n * RISE.step).toFixed(1)} m`} n={n} min={RISE.min} max={RISE.max} go={v => put(restep(p, v, bp, s))} /><button type="button" className="btn" onClick={() => put(refit(p, bp, s))}>Fit the wall</button></div>;
}
const COVER = [[false, 'Wet hides'], [true, 'Slate']] as const, SPANS = [[2, 1], [2, 2], [3, 2], [4, 3]] as const;
const FAST: Record<FastenKind, string> = { rope: 'Rope', iron: 'Iron', mortar: 'Mortar' };

const swingIcon = (k: string) => k === 'beam' ? 'swing' : k === 'stone' ? 'swing-stone' : 'swing-deck';
function Tile({ t, left, wave }: { t: Tool; left: number; wave?:number }) {
  const on = useGame(g => g.tool === t), a = about(t)!;
  const name = t === 'longbow' ? 'Longbow pair' : a.name;
  const wall = useGame(g=>g.wall), fasten = useGame(g=>g.fastenWith);
  const credits = useMemo(() => listPrice(t, wall, fasten), [wall,fasten,t]);
  const lock = wave && waveLock(t, wave);
  const tile = isUnitTool(t) ? 'tile unit-tile' : 'tile';
  if (lock) return <button type="button" className={tile + ' wave-lock'} data-tool={t} aria-disabled="true"
      title={lock} aria-label={lock} onClick={()=>useGame.getState().say(lock)}>
      <BuildIcon n={t} /><span>{name}</span><i>After wave {unlockAfter(t)}</i></button>;
  const price = isUnitTool(t) ? `${name}, ${credits} credits. ${a.line}` : `${a.name}, ${credits} credits on flat ground, ties included. ${a.line}`;
  return <button type="button" className={tile} data-tool={t} aria-pressed={on} title={price} aria-label={price} data-dear={credits > left} onClick={e => choose(e, on ? 'select' : t)}>
    <BuildIcon n={t} /><span>{name}</span><i className="num"><Icon n="coin" size={14} />{credits}</i><Kbd k={t} />
  </button>;
}
/** Takes a tool in hand. Chosen with the keyboard, the yard gets the keyboard next, so arrows and Enter put the piece down. */
export const choose = (e: { detail: number }, t: Tool) => { pickTool(t); if (!e.detail && isPlacing(t)) toYard(); };
/** Phone: everything there is to build, folded away until it is asked for. */
export function Shelf() { const drawer = useHud(h => h.drawer); return <button type="button" className="tile shelf" aria-expanded={drawer} onClick={() => flip('drawer')}>{drawer ? <Icon n="close" size={26} /> : <Icon n="hammer" size={32} />}<span>{drawer ? 'Close' : 'Build'}</span></button>; }
/** Starts the siege. When one piece stands in the way, the first press goes to it and the next takes it away. */
function Start({ issue, text, go }: { issue: RunIssue | null; text: string; go: () => void }) {
  const { sel, bp } = usePick('sel', 'bp'), s = useScenario(), p = issue?.id ? bp.pieces.find(x => x.id === issue.id) : undefined;
  if (!issue) return <button type="button" className="go start" onClick={go}>{text}</button>;
  if (!p) return <button type="button" className="go start" disabled>{issue.error}</button>;
  const name = pieceLabel(p.id, p).replace(/ \d+$/, '').toLowerCase(), here = sel === p.id, sell = here && issue.loose && !p.inactive;
  const press = (e: { detail: number }) => {
    if (e.detail > 1) return; // a double click only shows it
    const g = useGame.getState();
    if (sell) { g.edit(removePiece(p.id, s)); return g.set({ sel: null }); }
    g.set({ tool: 'select', sel: p.id, squad: [] }); focusSelected();
    g.say(issue.loose ? `This ${name} has nothing under it. ${p.gear ? 'Drag it to set it down' : 'Hang it on a wall edge'}, or take it away.` : issue.error);
  };
  return <button type="button" className="go start" onClick={press}>{issue.error}<small>{sell ? `Take the ${name} away` : 'Show me'}</small></button>;
}
export function Dock() {
  const tight = usePhone(), drawer = useHud(h => h.drawer);
  const drawing = useDrawing();
  const { tool, bp, sv, sid, start } = usePick('tool', 'bp', 'sv', 'sid', 'start'), s = useScenario(), issue = runIssue(bp, s), live = modeOf(sid) === 'survival', left = live ? (sv?.credits ?? 0) : s.budget === null ? Infinity : s.budget - cost(bp), rail = useRef<HTMLDivElement>(null), more = useFar(rail, s);
  const [recent, remember] = useState<Tool[]>([]);
  useEffect(() => useGame.subscribe((next, prev) => {
    if (prev.sid !== next.sid) return remember([]);
    if (prev.tool === 'gate' || prev.tool === 'logroll') return;
    if (next.bp === prev.bp || next.future.length || prev.future.length > next.future.length || !isPlacing(prev.tool)) return;
    if (next.bp.pieces.length + next.bp.units.length > prev.bp.pieces.length + prev.bp.units.length)
      remember(old => [prev.tool, ...old.filter(t => t !== prev.tool)].slice(0, 3));
  }), []);
  const showPlans = allowed('gate', s) || allowed('logroll', s) || !!s.must;
  const groups = PALETTE.map(g => ({
    ...g, kinds: g.kinds.filter(k => k !== 'gate' && k !== 'logroll' && (allowed(k, s) || (live && unlockAfter(k)>0))),
  })).filter(g => g.kinds.length);
  useInSight(rail, tool);
  return (
    <section className="dock" aria-label="Pieces" data-drawer={drawer}>
      <div className="fixed-tools" role="toolbar" aria-label="Tools">
        {recent.length > 0 && <div className="recent" role="group" aria-label="Recently used"><span>Recent</span>
          {recent.map(t => <button type="button" key={t} aria-label={'Use ' + about(t)!.name} title={about(t)!.name}
            onClick={e => choose(e, t)}><BuildIcon n={t} size={24} /></button>)}
        </div>}
        {([['select', 'Select'], ['fasten', 'Fasten'], ['erase', 'Remove']] as const).filter(([t]) => allowed(t, s)).map(([t, name]) => <button type="button" key={t} className="tile" data-tool={t} aria-pressed={tool === t && !drawing} title={name} onClick={() => {exitRopes();pickTool(tight && tool === t ? 'select' : t)}}><BuildIcon n={t} size={34} /><span>{tight && tool === t && t !== 'select' ? 'Done' : name}</span><Kbd k={t} /></button>)}{!lockedCastle(s) && <DesignerTile />}{tight && <Shelf />}</div>
      {(groups.length > 1 || showPlans) && <nav className="medals" aria-label="Jump to">
        {groups.length > 1 && groups.map(g => <button type="button" key={g.name} className="medal" title={g.name}
          aria-label={'Jump to ' + g.name} aria-current={g.kinds.includes(tool)}
          onClick={() => rail.current?.querySelector(`[aria-label="${g.name}"]`)?.scrollIntoView({ inline: 'start', block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })}>
          <CategorySymbol name={g.name} />
        </button>)}
        {showPlans && <PlansButton />}
      </nav>}
      <div ref={rail} className="rail" role="toolbar" aria-label="Pieces and people" onWheel={e => { if (!e.deltaX) rail.current!.scrollLeft += e.deltaY; }}>
        {groups.map(g => <div key={g.name} className="group" role="group" aria-label={g.name}><h3>{g.name}</h3><div>{g.kinds.map(t => <Tile key={t} t={t} left={left} wave={live?sv?.wave:undefined} />)}</div></div>)}
      </div>
      {more}
      <Start issue={issue} text={live ? `Begin wave ${sv?.wave ?? 1}` : 'Start siege'} go={start} />
    </section>
  );
}
/** Opens this object's page in the field guide. */
export const About = ({ id }: { id: string }) => (id === 'erase' || !canRead() ? null : <button type="button" className="about" onClick={() => openGuide(id)}>About this</button>);
/** What the chosen tool does, or what the ghost would cost, or why it cannot stand there. */
function LogHint() {
  const s=useScenario();
  return <p className="tip panel"><b>Log roll. </b>{!lockedCastle(s) && s.allowed.includes('post') && s.allowed.includes('beam') ? 'Hook the rack onto a wall edge. For your own design choose Designer.' : about('logroll')?.line} <About id="logroll"/></p>;
}
export function Tip() {
  const { tool, tag, seen, ledger, wall } = usePick('tool', 'tag', 'seen', 'ledger', 'wall', 'dialog'); void seen; if (tool === 'select') return null; const a = about(tool), how = tool === 'erase' && ledger ? `${coarse() ? 'Tap' : 'Click'} anything to take it away. Half of it comes back, all of it in the first ten seconds.` : (tool === 'stone' || tool === 'block') && (wall.wide > 1 || wall.high > 1) ? `${coarse() ? 'Tap' : 'Click'} to set a wall ${wall.wide} wide and ${wall.high} high. Drag along the ground to make it wider.` : HOW[tool]?.[coarse() ? 1 : 0];
  if (!tag && tool==='logroll' && !wall.plan && !wall.swing && !wall.deadfall && !ledger) return <LogHint/>;
  if (!tag && tool==='logroll' && wall.plan) return <p className="tip panel"><b>{wall.plan.name}</b> · {wall.plan instanceof YardCopy ? (coarse() ? 'Swipe to orbit. Tap the ground or something to stand it on, then Place.' : 'Drag to orbit. Click the ground or something to stand it on.') : coarse() ? 'Swipe to orbit. Tap level ground, then Place.' : 'Drag to orbit. Click level ground to place.'}</p>;
  if (!tag && tool==='logroll' && wall.deadfall) return <p className="tip panel"><b>{dropTitle(wall.deadfall)}</b> · {dropHint(wall.deadfall)} Select the deck to change its release.</p>;
  if (!tag && tool==='logroll' && wall.swing) return <p className="tip panel">Place both trees together. Select the hanging load to adjust its release.</p>;
  if (tag?.error) return <p className="tip panel blocked" role="status"><b>× {tag.error}</b>{tag.n > 0 && <span> · {tag.n} valid</span>}</p>;
  if (tag && tag.base !== undefined) return <aside className="tip panel quote" aria-label="Placement details" role="status">
    <header><b>{tool==='logroll' && wall.plan ? wall.plan.name : tool==='logroll' && wall.deadfall ? dropTitle(wall.deadfall) : tool==='logroll' && wall.swing ? 'Swinging '+(wall.swing==='beam'?'log':SPEC[wall.swing].name.toLowerCase()) : <>{a?.name}{tool === 'platform' || tool === 'timberWall' || tool === 'crenels' ? `, ${tag.n} pieces` : tag.n > 1 ? ' × ' + tag.n : ''}</>}</b>
      {tag.left !== null && <strong className={tag.left < 0 ? 'bad' : ''}>{Math.abs(tag.left)} {tag.left < 0 ? 'over' : 'left'}</strong>}
    </header>
    {!treatment(0) && <p>{tag.base} base{tag.fees > 0 && <> + {tag.fees} for ties</>}{tag.compare && <em>{tag.compare}</em>}</p>}
    {wall.shape?.kind === tool && wall.shape.cut && <small>{wall.shape.cut.join(' × ')} m</small>}
    {tag.detail && <small>{tag.detail.replace(' added automatically', ' · automatic')}</small>}
    <span className="sr-only">{tag.total}</span>
  </aside>;
  if (tag?.detail) return <p className="tip panel" role="status">
    <span className="sr-only">{tag.error || (tag.breakdown ?? '') + tag.price}</span>
    <b>{tag.detail}</b>
  </p>;
  return <p className="tip panel" role="status">{tag && <span className="sr-only">{tag.error || (tag.breakdown ?? '') + tag.price}</span>}{a && <b>{a.name}. </b>}{how ?? a?.line} <About id={tool==='ladder'?'ladderman':tool} /></p>;
}
const Count = ({ label, n, min, max, go }: { label: string; n: number; min: number; max: number; go: (n: number) => void }) => <div className="count" role="group" aria-label={label}><span>{label}</span><button type="button" className="btn" aria-label={`${label}: fewer`} disabled={n <= min} onClick={() => go(n - 1)}>−</button><output>{n}</output><button type="button" className="btn" aria-label={`${label}: more`} disabled={n >= max} onClick={() => go(n + 1)}>+</button></div>;
/** Beside the thumb: what can be done with the piece in hand. */
export const FastenMore = () => <div className="adjust fasten-more"><span>Click where two pieces meet to tie them.</span>
  <button type="button" className="btn ico" onClick={() => openRopes()}><img src="/ui/build/rope.webp" alt="" width={22} height={22} draggable={false} /><span>Draw ropes, pulleys and tripwires</span></button></div>;
export function Adjust() {
  const tight = usePhone(), options = useHud(h => h.options);
  const { tool, pending, fastenWith, set, lift, snap, pref, ledger, stand, wall, phase, playing } = usePick('tool', 'pending', 'fastenWith', 'set', 'lift', 'snap', 'pref', 'ledger', 'stand', 'wall', 'phase', 'playing'), s = useScenario(), drawing = useDrawing(), size = (w: Partial<typeof wall>) => set({ wall: { ...wall, shape: undefined, ...w } }), floor = floorOf(wall, ledger), shape = (w: Partial<Storey>) => size({ storey: { ...(wall.storey ?? STOREY), ...w } }), masonry = stoneCrenels(wall, s.allowed, ledger), span = spanFor(tool, wall); if (tool === 'fasten') return drawing || lockedCastle(s) || (phase === 'run' && playing) ? null : <FastenMore />;
    if (!isPlacing(tool)) return null; const k = isBuild(tool) ? BUILDS[tool].base : isPieceTool(tool) ? tool : null, can = (f: FastenKind) => !ledger || !tieLock(f, ledger.known), wood = isWood(k ?? undefined) && can('iron') && !(tool === 'platform' && floor.stone) && !(tool === 'crenels' && masonry), stone = isStone(k ?? undefined) && k !== 'wedge' && can('mortar');
  const settings = <>
      {tool === 'logroll' && <TrapPicker/>}
      {tool === 'arch' && <ArchControls size={wall.arch} piers={s.allowed.includes('stone')} change={arch => size({ arch })} />}
      {tool === 'post' && !lockedCastle(s) &&
        <Seg label="Post height" value={wall.postHeight ?? SPEC.post.size[1]}
          of={POST_HEIGHTS.map(h => [h, h + ' m'] as const)} go={postHeight => size({postHeight})} />}
      {tool === 'platform' && s.allowed.includes('stone') && (!ledger || stoneFloors(ledger.known)) && <Seg label="Built of" value={floor.stone} of={[[false, 'Wood'], [true, 'Stone, slate deck']]} go={stone => shape({ stone })} />}
      {tool === 'crenels' && s.allowed.includes('merlon') && s.allowed.includes('stone') && (!ledger || !lockOf('stone', ledger.known)) && <Seg label="Built of" value={masonry} of={[[false, 'Wood'], [true, 'Stone']]} go={masonry => size({ masonry })} />}
      {tool === 'platform' && <div className="wall-size"><Seg label="Height" value={floor.height} of={HEIGHTS.map(h => [h, h.toFixed(1) + ' m'] as const)} go={height => shape({ height })} />
        <Seg label="Below the floor" value={floor.walled} of={[[false, 'Open below'], [true, 'Walls below']]} go={walled => shape({ walled })} />
        <Seg label="Battlements" value={floor.battlements} of={[[true, 'Battlements'], [false, 'Bare edge']]} go={battlements => shape({ battlements })} />
        <Seg label="Stairs" value={floor.stairs} of={[[true, 'Stairs'], [false, 'No stairs']]} go={stairs => shape({ stairs })} /></div>}
      {wood && <Seg label="Tie new wood with" value={fastenWith === 'iron' ? 'iron' : 'rope'} of={[['rope', 'Rope'], ['iron', 'Iron']]} go={v => set({ fastenWith: v })} />}
      {(tool === 'stone' || tool === 'block') && <Seg label="Stone shape" value={!!wall.round} of={[[false, 'Squared'], [true, 'Round']]} go={round => size({ round })} />}
      {(tool === 'stone' || tool === 'block') && !wall.round && <div className="wall-size"><Count label="Wide" n={wall.wide} min={1} max={8} go={wide => size({ wide })} /><Count label="High" n={wall.high} min={1} max={6} go={high => size({ high })} />
        <Seg label="Wall size" value={`${wall.wide}x${wall.high}`} of={[['1x1', '1×1'], ['1x3', 'Stack of 3'], ['4x3', '4×3']]} go={v => { const [wide, high] = v.split('x').map(Number); size({ wide, high }); }} /></div>}
      {tool === 'timberWall' && <div className="wall-size"><Seg label="Braces" value={wall.braces} of={[[true, 'Braces behind'], [false, 'No braces']]} go={braces => size({ braces })} />{s.allowed.includes('plank') && <Seg label="Walkway" value={wall.deck} of={[[false, 'No walkway'], [true, 'Walkway on top']]} go={deck => size({ deck })} />}{wall.deck && s.allowed.includes('merlon') && <Seg label="Shields" value={!!wall.shields} of={[[false, 'No shields'], [true, 'Timber shields']]} go={shields => size({ shields })} />}</div>}
      {(tool === 'roof' || tool === 'hoarding') && <><Seg label="Covering" value={!!wall.slate} of={COVER} go={slate => size({ slate })} />
        <div className="wall-size"><Count label="Wide, m" n={span[0]} min={1} max={ROOF.wide} go={n => size({ span: [n, span[1]] })} /><Count label="Deep, m" n={span[1]} min={tool === 'hoarding' ? 2 : 1} max={ROOF.deep} go={n => size({ span: [span[0], n] })} />
          <Seg label="Roof size" value={span.join('x')} of={SPANS.filter(s => tool === 'roof' || s[1] > 1).map(s => [s.join('x'), s.join('×')] as const)} go={v => { const [wide, deep] = v.split('x').map(Number); size({ span: [wide, deep] }); }} /></div>
        {tool === 'roof' && <Seg label="Posts" value={!!wall.bare} of={[[false, 'With posts'], [true, 'Roof only']]} go={bare => size({ bare })} />}</>}
      {tool === 'stairs' && <div className="wall-size"><Seg label="Height" value={wall.steps > 0} of={[[false, 'Fit the wall'], [true, 'Set steps']]} go={set => size({ steps: set ? 6 : 0 })} />{wall.steps > 0 && <Count label={`Steps, ${(wall.steps * 0.4).toFixed(1)} m`} n={wall.steps} min={2} max={10} go={steps => size({ steps })} />}</div>}
      {stone && !wall.round && <Seg label="Set new stone" value={fastenWith === 'mortar' ? 'mortar' : 'rope'} of={[['rope', 'Dry'], ['mortar', 'Mortar']]} go={v => set({ fastenWith: v })} />}
    </>, level = <>{!isUnitTool(tool) && k && !isTrap(k) && <><B n="raise" label="Raise 25 cm" k="raise" go={() => raise(0.25)} on={lift > 0} /><B n="lower" label="Lower 25 cm" k="lower" go={() => raise(-0.25)} /></>}{(k === 'brace' || k === 'wedge') && <B n="tilt" label="Tilt" k="tilt" go={() => tilt()} />}</>;
  if (tight) return <div className="adjust">{options && <div className="panel options">{settings}<Seg label="Snapping" value={snap} of={[[true, 'Snap into line'], [false, 'Set freely']]} go={v => pref({ snap: v })} /></div>}<Hand>{level}</Hand></div>;
  return (
    <div className="adjust">
      {settings}
      <div className="hand">{k && !isTrap(k) && <output className="panel stand">{stand?.replace(' · +0.00 m', '').replace(/^Raised [^·]+ · /,'')}</output>}<div className="cluster">
        {k && <B n="snap" label={snap ? 'Snapping is on' : 'Snapping is off'} text={snap ? 'Snap on' : 'Snap off'} k="snap" on={snap} go={() => pref({ snap: !snap })} />}{level}
        {pending ? <><B n="close" label="Cancel" text="Cancel" go={cancelPending} /><B n="turn" label="Turn" text="Turn" go={() => turnPending()} /><button type="button" className="go place" onClick={placePending}>Place</button></> : <B n="turn" label="Turn" text="Turn" k="turn" go={() => turn()} />}
      </div></div>
    </div>
  );
}
function hardwareHint(g: Gear) {
  switch (g.kind) {
    case 'lever': return 'Select during a siege to send a guard or mason to pull the lever.';
    case 'plate': return 'Presses when raiders on it weigh at least ' + g.threshold + ' kg together.';
    case 'trip': return 'A raider crossing the red line pulls every attached cord.';
    case 'contact': return 'A moving gate or cart must reach the switch to pull the cord.';
    case 'slide': return (g.follow ? 'Follows gate orders.' : 'Independent gate.') +
      ' Moves ' + g.stop + ' m ' + g.rail + '. ' + (!g.winch ? 'Needs a winch.' : !g.latch ? 'Falls shut without a latch.' : 'The latch holds it open.');
    case 'cart': return g.sections ? 'Open cart · ' + (g.sections.length+1) + ' sections · stop at ' + g.stop + ' m.' : g.drop !== undefined ? 'Open cart · ' + g.drop + ' m drop · stop at ' + g.stop + ' m.' : (g.armor ? 'Armored cover.' : 'Wheeled cover.') + ' Follows its rails for up to ' + g.stop + ' m.';
    case 'alarm': return 'Rings and raises a red flag when the cord pulls.';
    case 'bow': return g.fireBolt ? 'One fire bolt. Can light wood or spilled oil on impact.' : 'Fires one bolt when the cord pulls. Reloads free between raids.';
    case 'smokePot': return 'Break it with a hard landing or a falling weight. Smoke blocks sight for both sides.';
    case 'brazier': return 'A standing bowl holds the coals. Tip or drop it onto wood or oil to start a fire.';
    case 'powderKeg': return 'Light the barrel to start a three-second fuse. Water can put it out.';
    case 'pitch': return g.sealed ? 'Sealed. Break to spill oil, then light it.' : 'Tip to spill oil. A burning cask leaves a trail as it rolls.';
    case 'water': return g.sealed ? 'Sealed. Break to put out nearby fires.' : 'Tips or breaks to put out nearby fires.';
    case 'dog': return 'Once loose, it attacks the nearest person it can see and reach on either side. Two or more loose dogs close together form a pack: they go for beasts first and spare your people.';
    case 'bear': return 'Once loose, it attacks the nearest person it can see and reach on either side. With nobody nearby, it runs away.';
  }
}
/** What moves together with the selected piece, and the way in and out of that. */
function Together({ all }: { all: string[] }) {
  const { bp, adding, set } = usePick('bp', 'adding', 'set'), one = grouped(all, bp), touch = coarse(), s = useScenario();
  return <div className="together" role="group" aria-label="Group">
    {all.length > 1 && <p><b>{one ? 'Group' : 'Selected'} of {all.length}</b> <span className="dim">{one ? 'Moves and turns as one.' : 'Group them to keep them together.'}</span></p>}
    <div>{all.length > 1 && <B n={one ? 'ungroup' : 'group'} label={one ? 'Ungroup' : 'Group'} text={one ? 'Ungroup' : 'Group'} k="group" go={regroup} />}
    <B n="more" label="Select more pieces" text="Add" on={adding} go={() => set({ adding: !adding })} /></div>
    {adding ? <small className="dim">{touch ? 'Tap' : 'Click'} pieces to add them, or to take them out again. {touch ? 'Double tap' : 'Double-click'} for everything similar.</small> : handles(bp, s).some(h => all.includes(h.p)) ? <small className="dim">Drag a ringed tripwire, plate or lever to move only that.</small> : !touch && all.length < 2 && <small className="dim">Or hold Shift and click, to group pieces.</small>}
  </div>;
}
/** Several people selected together. */
function Crowd({ ids }: { ids: string[] }) {
  const { bp, set, adding } = usePick('bp', 'set', 'adding'), n = new Map<Unit['kind'], number>(); for (const u of bp.units) if (ids.includes(u.id)) n.set(u.kind, (n.get(u.kind) ?? 0) + 1);
  return <aside className="panel inspect vellum" aria-label="Selected people">
    <header><Icon n="people" /><b>{ids.length} people</b><B n="close" label="Let them go" k="Esc" go={() => set({ sel: null })} /></header>
    <p>{[...n].map(([k, v]) => `${v} ${v === 1 ? about(k)!.name.toLowerCase() : (MANY as Record<string, string>)[k] ?? about(k)!.name.toLowerCase()}`).join(', ')}</p>
    <div className="tools"><B n="turn" label="Turn" k="turn" go={() => turn()} /><B n="more" label="Select more people" on={adding} go={() => set({ adding: !adding })} /><B n="eye" label="Look closer" k="focus" go={focusSelected} /><B n="erase" label={`Remove all ${ids.length}`} k="remove" go={remove} /></div>
    <small className="dim">{coarse() ? 'Drag one and the others come along.' : 'Drag one and the others come along. Arrow keys move them 25 cm, with Shift 5 cm.'}</small>
  </aside>;
}
export function Inspector() {
  const squad = useGame(g => g.squad), tuning = useTune(t => t.on);
  const canEditLoad = useGame(g => g.phase === 'build' && !g.locked && g.sid !== 'long');
  const { sel, bp, sv, sid, edit, mend, heal, set, tool } = usePick('sel', 'bp', 'sv', 'sid', 'edit', 'mend', 'heal', 'set', 'tool'), s = useScenario(); if (!sel || tool !== 'select') return null;
  const p = bp.pieces.find(x => x.id === sel), u = bp.units.find(x => x.id === sel), r = bp.rubble.find(x => x.id === sel), live = modeOf(sid) === 'survival', kind = p?.kind ?? u?.kind; if (r) return <aside className="panel inspect vellum" aria-label="Selected"><header><Icon n="broken" /><b>Rubble</b><B n="close" label="Close" go={() => set({ sel: null })} /></header><p className="dim">What is left of a {SPEC[r.from].name.toLowerCase()}. It blocks building.</p>{live && <button type="button" className="btn" onClick={remove}>Clear for {salvageValue(r) < 1 ? "under 1" : Math.round(salvageValue(r))} credits</button>}</aside>;
  if (u && squad.length > 1 && squad.includes(u.id)) return <Crowd ids={chosen({ sel, squad, bp })} />;
  if (!kind) return null; const name = u && humanName(u), a = about(kind)!, joints = p ? bp.fastenings.filter(f => f.a === sel || f.b === sel) : [], wood = p && isWood(p.kind), fix = live && sv && p ? repairCost(sv, p.id) : 0;
  const capacity = live && p ? trapCapacity(p.kind) : 0;
  const left = capacity && p ? Math.round(capacity * (1 - trapDepletion(p))) : 0;
  const fitting = p?.gear;
  const connections = fitting && (triggers(fitting.kind)
    ? (fitting.cords ?? []).map(c => c.line ? 'Release line' : pieceLabel(c.to, bp.pieces.find(q => q.id === c.to)))
    : bp.pieces.filter(q => q.gear?.cords?.some(c => c.to === sel && !c.line)).map(q => pieceLabel(q.id, q)));
  const pic = fitting ? woodcut(fitting.kind) : p?.kind === 'beam' && p.cut ? woodcut(p.sawn ? 'beam' : 'log') : p ? p.tree ? woodcut('tree') : p.sling ? woodcut(p.sling.deadfall ?? swingIcon(p.kind)) : subjectPicture(p.kind) : subjectPicture(kind);
  const linked = p && attached(p.id,bp), all = p ? chosen({ sel, squad, bp }) : [], many = all.length > 1, stuck = linked && !many;
  const ties = wood && !p?.sling ? joints.filter(f => !f.cable && f.kind !== 'mortar') : [], dry = p && isStone(p.kind) ? !joints.some(f=>!f.cable) : false, touches = p && isStone(p.kind) ? contacts(bp.pieces, s.terrain).filter(c => (c.a === p.id || c.b === p.id) && isStone(bp.pieces.find(q => q.id === (c.a === p.id ? c.b : c.a))?.kind)).length : 0;
  const tieAll = (k: 'rope' | 'iron') => { const ids = new Set(ties.map(f => f.id)); edit(b => ({ ...b, fastenings: b.fastenings.map(f => (ids.has(f.id) ? { ...f, kind: k, ...(k !== 'rope' && f.rig && {rig: undefined}) } : f)) })); };
  const tools = <div className="tools">
    {!p?.fixed && !stuck && (many || !p?.tree) && <B n="turn" label="Turn" k="turn" go={() => turn()} />}{p && (many ? liftable() : !p.fixed && !linked && !p.tree && !isTrap(p.kind)) && <><B n="raise" label="Raise 25 cm" k="raise" go={() => raise(0.25)} /><B n="lower" label="Lower 25 cm" k="lower" go={() => raise(-0.25)} /></>}{!p?.fixed && !many && (kind === 'brace' || kind === 'wedge') && <B n="tilt" label="Tilt" k="tilt" go={() => tilt()} />}{p && tunable(p.id, { bp }) && <B n="grip-size" label="Resize and turn by hand (hold Ctrl or Cmd)" on={tuning} go={flipTune} />}
    {!p?.fixed && (many || !p?.tree) && <B n="copy" label={many ? 'Copy group' : 'Copy piece'} text={many ? 'Copy group' : 'Copy piece'} k="copy" className="copy-piece" go={duplicate} />}<B n="eye" label="Look closer" k="focus" go={focusSelected} />{!p?.fixed && <B n="erase" label={many ? `Remove all ${all.length}` : 'Remove'} k="remove" go={remove} />}
  </div>;
  return (
    <aside className="panel inspect vellum" aria-label="Selected">
      <header>{pic ? <img className="pic" src={pic} alt="" width={44} height={44} draggable={false} /> : <Icon n={kind} />}<b className={name ? 'folk-name' : undefined}>{name ? <>{name}<small>{label(sel)}</small></> : pieceLabel(sel,p)}</b>{!p?.fixed && <span className="num">{p ? pieceCost(p) : toolCost(kind)}</span>}<B n="close" label="Close" go={() => set({ sel: null })} /></header>
      {p?.designName && <small>{p.designName}{p.inactive ? ' · Awaiting restoration' : ''}</small>}
      {canEditLoad && p && !p.fixed && !p.inactive && fitting?.kind === 'plate' &&
        <PlateLoad key={p.id} value={fitting.threshold!} change={kg => edit(setPlateLoad(p.id, kg))} />}
      {p && !p.fixed && <Together all={all} />}
      {many && tools}
      <p className="dim">{fitting ? hardwareHint(fitting) : p?.kind === 'beam' && p.cut ? (p.sawn ? 'Rectangular beam. Rests on a flat face.' : 'Round log. Rolls on a slope.') : p?.round ? 'Dressed to a ball. Rolls on a slope, and mortar will not hold it.' : p?.tree ? linked ? 'Two ropes carry the load. Removing this tree also removes the load.' : 'A rooted anchor. Choose Fasten, then Draw ropes to tie a line or add a pulley.' : p?.cargo ? 'Loose boulder. Select the deck to adjust the release.' : p?.sling?.deadfall ? dropHint(p.sling.deadfall) : p?.sling ? 'The release frees the load to swing. Both supporting ropes stay attached.' : p?.mounted ? 'Wall rack. Select it in battle and choose Release. Leave a path to the cord behind the wall.' : p?.kind === 'post' ? sizeOf(p)[1] + ' m post. ' + a.line : a.line}</p>
      {p && !p.tree && !isTrap(p.kind) && <p className="figures">{fitting?.kind === 'plate' ? 'Plate weight' : 'Weight'} <b>{Math.round(fitting ? weightOfGear(p) : p.cargo ? 4/3*Math.PI*.27**3*2100 : p.sling && p.kind==='beam' ? Math.PI*.31**2*3.2*600 : weight(p.kind)*riseShare(p))} kg</b></p>}
      {p?.cut && !fitting && <p className="figures">Size <b>{sizeOf(p).map(v => +v.toFixed(3)).join(' × ')} m</b></p>}
      {p?.kind === 'roof' && <p className="figures">Size <b>{spanOf(p).join(' × ')} m</b></p>}
      {p?.kind === 'stairs' && !p.cut && !p.fixed && <StairSize p={p} />}
      {p?.kind === 'roof' && !p.fixed && <Seg label="Covering" value={!!p.slate} of={COVER} go={slate => edit(b => ({ ...b, pieces: b.pieces.map(q => q.id === p.id ? reroof(q, slate) : q) }))} />}
      {fitting && !animal(fitting.kind) && <p className="joints">{connections?.length ? (triggers(fitting.kind) ? 'Pulls ' : fitting.drop ? 'Held by ' : 'Linked to ') + connections.join(', ') : fitting.kind === 'slide' ? (fitting.follow ? 'Responds to gate orders' : 'Individual control') : fitting.drop ? 'Rolls downhill automatically' : 'No trigger cord'}</p>}
      {!fitting && !p?.tree && !p?.sling && !p?.cargo && !(p?.kind === 'beam' && p.cut) && <About id={kind==='ladder'?'ladderman':kind} />}
      {p && (!fitting || joints.length > 0) && !p.sling && !p.tree && !p.cargo && <p className="joints">{joints.length ? joints.slice(0, 5).map(f => `${f.cable?.material==='chain'?'Chain':FAST[f.kind]} to ${label(f.a === sel ? f.b : f.a)}`).join(', ') + (joints.length > 5 ? ` and ${joints.length - 5} more` : '') : isStone(p.kind) ? 'Held by weight and friction only' : wood ? 'Not fastened to anything' : ''}</p>}
      {p && !p.fixed && <SaveTrap key={'save-' + p.id} id={p.id} bp={bp} />}
      {p && !animal(fitting?.kind) && <Ropes key={'ropes-' + p.id} id={p.id} />}
      {ties.length > 0 && !p?.fixed && <Seg label="Tied with" value={ties.every(f => f.kind === 'iron') ? 'iron' : ties.every(f => f.kind === 'rope') ? 'rope' : null} of={[['rope', 'Rope'], ['iron', `Iron +${ties.filter(f => f.kind !== 'iron').length * (FASTEN_COST.iron - FASTEN_COST.rope)}`]]} go={tieAll} />}
      {touches > 0 && p && !p.fixed && <Seg label="Set" value={!dry} of={[[false, 'Dry'], [true, dry ? `Mortar +${touches}` : 'Mortar']]} go={v => edit(v ? movePiece(p, s, 'mortar') : b => ({ ...b, fastenings: b.fastenings.filter(f => !(f.kind === 'mortar' && (f.a === p.id || f.b === p.id))) }))} />}
      {p && SPEC[p.kind].shape === 'engine'
        ? <EngineCondition key={p.id} type={p.kind as EngineType} hp={1 - (p.wear ?? 0)} />
        : capacity > 0 ? <p>{!left ? <strong className="bad">{p?.kind === 'sand' ? 'Most of the sand is gone. Top it up.' : p?.kind === 'moat' ? 'Filled up. Raiders can walk across. Dig it out.' : 'Spent. Rearm before the next wave.'}</strong> : p?.kind === 'sand' ? left + ' of ' + capacity + ' landings left' : p?.kind === 'moat' ? (left < capacity ? 'Partly filled. It takes ' + left + ' more bundles to fill it.' : 'Clear water. It takes ' + capacity + ' bundles of brushwood to fill it.') : p?.kind === 'oil' ? 'Ready to ignite' : left + ' of ' + capacity + ' uses left'}</p>
        : p?.wear ? <><Meter v={1 - p.wear} tone={p.wear > 0.5 ? 'bad' : 'warm'} label="Condition" /><small className="dim">{Math.round((1 - p.wear) * 100)}% sound</small></> : null}
      {(u?.kind === 'vanguard' || u?.kind === 'demolitionist') && <SteamGauge />}
      {u?.kind === 'mountainMage' && <MightGauge />}
      {u && <PersonCondition key={u.id} id={u.id} type={u.kind} hp={(u.hp ?? UNIT_SPEC[u.kind].hp) / UNIT_SPEC[u.kind].hp}
        list={(u.wounds ?? []).map(w => ({ ...w, old: true }))} bow={isBow(u.kind)} />}
      {live && u && <Equipment unit={u}/>}
      {u && !isRaiderKind(u.kind) && (u.career ? <Company initial={u.id}/> : <Rank held={u.held} kind={u.kind} />)}
      {live && sv && u && healCost(sv, u.id) > 0 && <button type="button" className="btn" onClick={() => heal(u.id)}><Icon n="people" size={18} /> Heal for {healCost(sv, u.id)}</button>}
      {fix > 0 && <button type="button" className="btn" onClick={() => mend(sel)}><Icon n="repair" size={18} /> {p?.kind === 'sand' ? 'Top up' : p?.kind === 'moat' ? 'Dig out' : capacity ? 'Rearm' : 'Repair'} for {fix}</button>}
      {p?.fixed ? <p>Built into the castle. It can break in battle.</p> : stuck ? null : <><div className="pad" role="group" aria-label="Move 5 cm"><span>Move 5 cm</span>{([['back', 'left', -1, 0], ['away', 'away', 0, 1], ['closer', 'closer', 0, -1], ['next', 'right', 1, 0]] as const).map(([n, w, x, z]) => <B key={w} n={n} label={`Move ${w}`} k="Shift and arrow key" go={() => nudgeSelected(x * 0.05, z * 0.05)} />)}</div>{!coarse() && <small className="dim">Arrow keys move it 25 cm, with Shift 5 cm.</small>}{p && !many && !isTrap(p.kind) && <p className="stands">{standing(p, bp.pieces, s)}</p>}</>}
      {!many && tools}
    </aside>
  );
}
export function Coming({ s }: { s: Scenario }) {
  const list = coming(s), sky = weatherWords(s), { troops, crew, total } = raidCount(s);
  return <><h3>What is coming</h3>{s.secret ? <>{sky && <p className="sky">{sky}</p>}<p className="dim">Nobody can say whom they will bring.</p></> : <>{crew > 0 && <p><b>{total} raiders</b> · {troops} troops + {crew} crew</p>}{sky && <p className="sky">{sky}</p>}{list.length ? <ol className="coming">{list.map((c, i) => <li key={i}><span className="num">{Number(c.t.toFixed(1))} s</span>{subjectPicture(c.icon) ? <img className="face" src={subjectPicture(c.icon)!} alt="" width={22} height={22} /> : <Icon n={c.icon} size={20} />}<span>{c.text}</span></li>)}</ol> : <p className="dim">Nobody. The yard stays quiet.</p>}</>}<p className="dim">{s.objective ? `Hold the bell for ${s.duration} seconds${s.repel === false ? '' : ', or drive everyone off'}.` : `The run lasts ${s.duration} seconds.`}</p></>;
}
/** Use the starting layout as the baseline, so removing starter pieces
 * also shows a credit and a fixed castle still costs nothing. */
export function Budget({ s, bp }: { s: Scenario; bp: Blueprint }) {
  if (s.budget === null) return null;
  const start = s.starter ? cost(s.starter) : 0, spent = cost(bp), change = spent - start;
  const ties = spent - cost({ ...bp, fastenings: [] });
  return <div className="budget">
    <p>Starting yard <b>{start}</b> · Your changes <b>{change > 0 ? '+' : ''}{change}</b></p>
    <p><b>{spent} of {s.budget}</b> credits spent{ties > 0 && `, including ${ties} for ties`}</p>
  </div>;
}
/** What there is to learn at this stop, and how much of it is done. */
function Learn({ s }: { s: Scenario }) {
  const { taught, lessons } = usePick('taught', 'lessons'), list = (LESSONS[s.id] ?? []).filter(x => x.phase !== 'review' && x.id !== 'fix'); if (!lessons || !list.length) return null;
  return <><h3>New here</h3><ol className="learn">{list.map(x => { const done = taught.includes(lessonKey(s.id, x.id)); return <li key={x.id} data-done={done}><Icon n={done ? 'check' : 'dot'} size={16} />{x.title}{done && <span className="sr-only">, done</span>}</li>; })}</ol></>;
}
function Brief({ s }: { s: Scenario }) {
  const bp = useGame(g => g.bp), not = PALETTE.filter(g => !g.kinds.some(k => allowed(k, s))).map(g => g.name.toLowerCase());
  if(s.convoy)return <>
    <small className="story-kicker">{chapter(s.id)===5?'Optional defense':'Act '+['','I','II','III'][actOf(chapter(s.id))]+' · Mission '+orderOf(chapter(s.id))}</small>
    <h2>{s.lesson}</h2><p>{s.brief}</p>
    {s.roadOrders&&<p className="dim">Once each, Rally speeds attacks, Mend repairs standing defenses and Toll slows raiders for {s.tollUpgrade?8:4} seconds.</p>}
    {s.tollUpgrade&&<p className="good">Osk’s song also sounds halfway through the fight.</p>}
    {s.march&&<p className="dim">You can move people during this battle. Select them, then choose where they go.</p>}
    <Learn s={s}/>
    {s.budget!==CAMPAIGN[s.id].budget&&<p className="good">Hearth Abbey · +{bonus} credits included</p>}
    <Budget s={s} bp={bp}/><Coming s={s}/>
    {s.allowed.some(isStone)&&<p>Stones used: {stones(bp)} of {s.stoneSupply}.</p>}</>;
  return <><h2>{s.lesson}</h2><p>{s.brief}</p>{s.must && <p className="task"><b>{taskText(s.must)}.</b></p>}<Budget s={s} bp={bp} /><Coming s={s} /><h3>Stars</h3><ul className="wants"><li><Star on size={16} /> {taskText(s.must)}</li><li><Star on size={16} /> Spend {s.thrift} credits or less</li><li><Star on size={16} /> {goalText(s.goal)}</li></ul>{not.length > 0 && !lockedCastle(s) && <p className="dim">Not in this yard: {not.join(', ')}.</p>}{Number.isFinite(s.stoneSupply) && s.allowed.some(isStone) && <p className="dim">Stones used: {stones(bp)} of {s.stoneSupply}.</p>}</>;
}
/** The panel on the left while building. It slides away. */
function Yard() {
  const { panel, sid, set } = usePick('panel', 'sid', 'set'), s = useScenario(), m = modeOf(sid), [tab, setTab] = useState<'dials' | 'siege'>('dials'), sv = useGame(g => g.sv?.wave); useEffect(() => setTab('dials'), [sid]);
  const name = { challenge: s.convoy?'Objective':'This yard', survival: `Wave ${sv ?? 1}`, long: 'Siege', sandbox: 'Siege', simulator: 'Rules' }[m];
  if (!panel) return <B n={m === 'challenge' ? 'scroll' : m === 'survival' ? 'bell' : 'dial'} label={`Open: ${name}`} text={name} className="panel tab" go={() => set({ panel: true })} />;
  return <aside className={'panel yard scroll' + (m === 'challenge' ? ' vellum' : '')} aria-label={name}><B n="close" label="Close this panel" className="x" go={() => set({ panel: false })} />{m === 'challenge' ? <Brief s={s} /> : m === 'survival' ? <Between /> : m === 'sandbox' ? <><h2>Your siege</h2><SiegeEditor /></> : <><h2>Simulator</h2><Seg label="Show" value={tab} of={[['dials', 'Rules'], ['siege', 'Siege']]} go={setTab} />{tab === 'dials' ? <Dials /> : <SiegeEditor sky={false} />}</>}</aside>;
}
/** Resources in the top bar. */
export function Purse() {
  const { bp, sv, sid } = usePick('bp', 'sv', 'sid'), s = useScenario();
  if (modeOf(sid) === 'survival') return <p className="purse"><Icon n="coin" size={18} /><b className="num">{Math.floor(sv?.credits ?? 0)}</b> credits<span className={bp.units.length >= (s.crew ?? 99) ? 'warm' : 'dim'}> {bp.units.length} of {s.crew} defenders</span></p>;
  if (sid === 'sandbox') {
    const attack = attackCost(s), defense = defenseCost(bp);
    return <p className="purse siege-costs" aria-live="polite" aria-atomic="true">
      <span title={`${attack.troops} credits for troops + ${attack.engines} for engines and crew across all waves`}>
        <i className="team-diamond" aria-hidden="true"/>Attackers <b className="num">{attack.total}</b> credits
      </span>
      <span title={`${defense.troops} credits for troops + ${defense.construction} for pieces and fastenings. Terrain is free.`}>
        <i className="team-circle" aria-hidden="true"/>Defenders <b className="num">{defense.total}</b> credits
      </span>
      <span className="dim">{bp.pieces.length} pieces</span>
    </p>;
  }
  const spent = cost(bp), n = stones(bp);
  if (s.budget === null) return <p className="purse"><b className="num">{bp.pieces.length}</b> pieces<span className="dim"> worth {spent} credits</span></p>;
  const left = s.budget - spent, over = left < 0, rock = Number.isFinite(s.stoneSupply) && s.allowed.some(isStone);
  return <div className="purse" title={`Spent ${spent} of ${s.budget}. The second star needs ${s.thrift} or less.`}><p className={over ? 'bad' : ''}><b className="num">{Math.abs(left)}</b> {over ? 'credits over' : 'credits left'}<span className="dim budget-spent"> · {spent}/{s.budget} spent</span>{rock && <span className={n > s.stoneSupply ? 'bad' : 'dim'}> {Math.max(0, s.stoneSupply - n)} stones</span>}{s.crew !== undefined && <span className={bp.units.length > s.crew ? 'bad' : 'dim'}> {bp.units.length} of {s.crew} defenders</span>}</p><div className="bar"><i className={over ? 'bad' : spent <= s.thrift ? 'good' : 'warm'} style={{ width: `${Math.min(100, (spent / s.budget) * 100)}%` }} /><u style={{ left: `${(s.thrift / s.budget) * 100}%` }} /></div></div>;
}
export function Build() { const arrival=useGame(g=>g.arrival&&!!chapter(g.sid)), ground=useGame(g=>!!g.ground); if (ground) return null; return <>{arrival&&<Arrival />}<Yard /><Inspector />{process.env.NODE_ENV === 'development' && <Extend />}<Tune /><div className="above"><Tip /><Adjust /></div></>; }

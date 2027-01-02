'use client';
import { trapCapacity, trapDepletion } from '../../sim/model.ts';
import { survivalUnlocks, unlockName } from '../../sim/unlocks.ts';
import { LAST_WAVE, scoreKey } from '../../sim/armies.ts';
import { featPoints, featsFor, type FeatId } from '../../sim/feats.ts';
import type { Call } from '../../sim/saddle.ts';
import { WaveCredits, signedCredits } from './WaveCredits.tsx';
import { waveNet, waveEarnings, CALLS, brokenCount, heal as healed, healCost, rebuildBill, lodging, repair, repairCost, salvageValue, type RebuildLine, type SurvivalState } from '../../sim/survival.ts';
import { Company, Scouts } from './Promotions.tsx';
import { RAIDERS, weatherWords } from '../story.ts';
import { openBrush } from '../rebuildBrush.ts';
import { useGame } from '../store.ts';
import { AgainButtons } from './Again.tsx';
import { usePick, useScenario } from './bits.tsx';
import { BuildIcon, Icon, ResultBell, UnitIcon } from './icons.tsx';
import { TrapResets } from './TrapResets.tsx';
import { NewRaiders } from './WaveBadges.tsx';
import { WaveWarning } from './WaveWarning.tsx';
import { risenText } from '../../sim/veterans.ts';
import { Remark } from './Taunt.tsx';
import './survival.css';

const s1 = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** A price as it changes the purse: what it costs is below 0. */
export const signed = (cost: number) => cost >= 0 ? `−${cost}` : `+${-cost}`;
export const billed = ({ what, name, n }: RebuildLine) => what === 'piece' ? n > 1 ? `${name} × ${n}` : name : what === 'ties' ? `${s1(n, 'joint or rope', 'joints and ropes')} on them`
  : what === 'masons' ? `${n === 1 ? 'Your mason does' : `Your ${n} masons do`} part of the work`
  : what === 'repair' ? `${s1(n, 'repair')} to what still stands` : `${s1(n, 'broken part')} cleared away`;
function Feats({ sv }: { sv: SurvivalState }) {
  const all = featsFor(sv.army), when = (id: string) => sv.feats?.[id as FeatId];
  return (
    <details className="wave-path feats">
      <summary>Achievements · {all.filter(f => when(f.id)).length} of {all.length}{sv.feats ? ` · +${featPoints(sv.feats)} score` : ''}</summary>
      <p>Each one adds to your score once in a siege. They change nothing else.</p>
      {all.map(f => <div key={f.id}><span><strong>{f.name}</strong><small>{f.text}</small></span><b className={when(f.id) ? 'good num' : 'dim num'}>{when(f.id) ? `Wave ${when(f.id)}` : `+${f.points}`}</b></div>)}
    </details>
  );
}

function Unlocks({ wave }: { wave: number }) {
  const gained = survivalUnlocks.filter(([,n]) => wave === n + 1);
  const upcoming = survivalUnlocks.filter(([,n]) => wave === n);
  return (
    <details className="wave-unlocks">
      <summary>
        {gained.length > 0 && <span className="wave-new">
          <span>Unlocked</span>
          {gained.map(([kind]) => <span key={kind} title={unlockName(kind)}>
            <BuildIcon n={kind} size={26}/><span className="sr-only">{unlockName(kind)}</span>
          </span>)}
        </span>}
        {upcoming.length ? <span className="wave-next">
          <span className="wave-pictures">{upcoming.map(([kind]) =>
            <BuildIcon key={kind} n={kind} size={upcoming.length === 1 ? 46 : 32}/>)}</span>
          <span><small>After wave {wave}</small>{upcoming.map(([kind]) => unlockName(kind)).join(', ')}</span>
        </span> : <span>All equipment unlocked</span>}
      </summary>
      {survivalUnlocks.map(([kind,n]) => <div key={kind}>
        <BuildIcon n={kind} size={24}/><span>{unlockName(kind)}</span>
        <small className={n < wave ? 'good' : 'dim'}>{n < wave ? 'Ready' : 'After wave ' + n}</small>
      </div>)}
    </details>
  );
}

function DefenderRoom({ sv }: { sv: SurvivalState }) {
  const { room, more } = lodging(sv);
  const free = room - sv.blueprint.units.length;
  return <div className="wave-room">
    <BuildIcon n="guard" size={32}/>
    {free > 0 ? <>Defender slots <b>{free} open</b></>
      : <>Next defender <b title="The first extra slot needs 24 credits in structures. Each following slot needs 2 more than the last. This is how much you still need to build.">
        <Icon n="coin" size={18}/>{more} <span className="sr-only">credits </span>in walls
      </b></>}
  </div>;
}

/** Between two waves: what happened, what it paid, what is broken, what comes next. */
export function Between() {
  const { sv, mend, heal, clear, restore, locked, bespeak, bests } = usePick('sv', 'bests', 'bespeak', 'mend', 'heal', 'clear', 'restore', 'locked'), s = useScenario(); if (!sv) return null;
  const h = sv.history.at(-1), income = h && waveEarnings(sv, h), fix = repairCost(sv), rubble = sv.blueprint.rubble, back = rubble.reduce((n, r) => n + salvageValue(r), 0), worn = sv.blueprint.pieces.filter(p => p.wear).length, care = healCost(sv), ill = sv.blueprint.units.filter(u => healCost(sv, u.id)).length;
  const used = sv.blueprint.pieces.filter(p => !p.inactive && p.wear && trapCapacity(p.kind));
  const spent = used.filter(p => trapDepletion(p) === 1).length;
  const bill = (all: number, after: typeof sv) => { const paid = Math.round(sv.credits - after.credits); return { paid, all: paid >= all }; }, mends = bill(fix, repair(sv)), cures = bill(care, healed(sv)), fell = h?.fell ?? 0;
  const calls = (Object.keys(CALLS) as Call[]).filter(k => sv.wave >= CALLS[k].from || sv.calls?.[k]);
  // Give advice without claiming we measured the current gaps in the walls.
  const warning = sv.wave === 1 && sv.army !== 'zombies' && sv.army !== 'infernal' ? 'Watch both side paths.' : s.brief;
  const weather = weatherWords(s);
  const best = bests[scoreKey(sv.difficulty, sv.army, sv.merciless, sv.map)]?.score ?? 0;
  const lost = brokenCount(sv), redo = lost ? rebuildBill(sv) : null;
  return (
    <>
      <h2>Before wave {sv.wave}</h2>
      <WaveWarning key={sv.wave} warning={warning} weather={weather} waveKey={`${sv.seed}-${sv.army}-${sv.wave}`}/>
      <Remark />
      {locked && <p className="warning">Resume this wave with your current castle.</p>}
      {sv.practice && <p className="warm">Practice · No high scores</p>}
      <Unlocks wave={sv.wave} />
      <DefenderRoom sv={sv}/>
      {!!h?.rose?.length && <p className="good rose"><Icon n="star" size={18}/> {risenText(h.rose)}.</p>}
      <Company />
      <Scouts of={sv} compact />
      <NewRaiders army={sv.army ?? 'classic'} wave={sv.wave}/>
      <TrapResets survival={sv}/>
      {used.length > 0 && <p className="warning">{spent > 0 && `${s1(spent, 'spent trap')}. `}{used.length > spent && `${s1(used.length - spent, 'partly used trap')}. `}Repair to rearm.</p>}
      {(fix > 0 || care > 0 || rubble.length > 0 || lost > 0) && <div className="chores">
        {redo && <><button type="button" className="btn" aria-label="Choose pieces to rebuild" disabled={locked} onClick={() => {
          useGame.setState({ tool: 'select', sel: null, squad: [], placing: false, aiming: false, up: null });
          openBrush(sv);
        }}><Icon n="repair" size={18} /><span>Choose pieces to rebuild</span><b className="num">{lost}</b></button>
          <button type="button" className="go" aria-describedby="rebuild-bill" onClick={() => restore()}><Icon n="repair" size={18} /><span>Rebuild what broke: {redo.left ? `${lost - redo.left} of ${s1(lost, 'piece')}` : s1(lost, 'piece')}{rubble.length ? ', rubble cleared' : ''}</span><b className="num">{signed(redo.total)}</b></button>
          <ul id="rebuild-bill" className="rebuild-bill" aria-label="What makes up this price">
            {redo.lines.map(l => <li key={l.what + l.name}><span>{billed(l)}</span><b className="num">{signed(l.credits)}</b></li>)}
            {redo.left > 0 && <li className="warm">{s1(redo.left, 'piece')} can’t go back yet: too few credits, or something is in the way.</li>}
          </ul></>}
        {fix > 0 && <button type="button" className="btn" disabled={!mends.paid} onClick={() => mend()}><Icon n="repair" size={18} /><span>{mends.all || !mends.paid ? 'Repair' : 'Repair some of'} {used.length && used.length === worn ? s1(used.length, 'trap') : worn ? s1(worn, 'worn piece') : 'loose joints'}</span><b className="num">−{mends.paid || fix}</b></button>}
        {care > 0 && <button type="button" className="btn" disabled={!cures.paid} onClick={() => heal()}><Icon n="people" size={18} /><span>{cures.all || !cures.paid ? 'Heal' : 'Heal some of'} {s1(ill, 'wounded defender')}</span><b className="num">−{cures.paid || care}</b></button>}
        {rubble.length > 0 && <button type="button" className="btn" onClick={() => clear()}><Icon n="erase" size={18} /><span>Clear {s1(rubble.length, 'broken part')}</span><b className="num">+{Math.round(back)}</b></button>}
      </div>}
      {calls.length > 0 && <div className="chores">{calls.map(k => { const had = !!sv.calls?.[k], { name, price } = CALLS[k];
        return <button type="button" key={k} className="btn" aria-pressed={had} disabled={!had && sv.credits < price} title={RAIDERS[k === 'horn' ? 'reliefCavalry' : 'giantEagle'].line} onClick={() => bespeak(k)}><UnitIcon n={k === 'horn' ? 'reliefCavalry' : 'giantEagle'} size={18} /><span>{had ? `${name} ready. Give it back` : `${name}, for one battle`}</span><b className="num">{had ? '+' : '−'}{price}</b></button>; })}</div>}
      {h && <details className="wave-recap">
        <summary>Wave {h.wave} {h.won ? 'held' : 'lost'}<b><Icon n="coin" size={18}/>{signedCredits(waveNet(sv, h.earned))} net</b></summary>
        {income && <ul className="rebuild-bill wave-income" aria-label="Credits earned">
          <li>Wave held<b className="num">+{income.held}</b></li>
          {!!income.ground && <li>Hard ground<b className="num">+{income.ground}</b></li>}
          {income.raiders > 0 && <li>Raider bounties<b className="num">+{income.raiders}</b></li>}
          {income.engines > 0 && <li>Engines wrecked<b className="num">+{income.engines}</b></li>}
          {income.frame > 0 && <li>Bell frame intact<b className="num">+{income.frame}</b></li>}
        </ul>}
        <WaveCredits sv={sv} earned={h.earned}/>
        <p>{s1(h.down, 'raider')} down{h.wrecked ? `, ${s1(h.wrecked, 'engine')} wrecked` : ''}{fell ? `, ${s1(fell, 'defender')} fell` : ''}{h.lost ? `, ${s1(h.lost, 'piece')} lost` : fell ? '' : ', nothing lost'}.</p>
        <p>Score {Math.round(sv.score)}{!sv.practice && best > 0 && ` · Best ${Math.max(best, Math.round(sv.score))}`}</p>
        <p className="dim">{sv.won ? 'Siege won' : sv.wave === LAST_WAVE ? 'Final wave' : `${LAST_WAVE - sv.wave + 1} waves to go`}</p>
      </details>}
    </>
  );
}
/** Ending card over the replay. */
export function Ending() {
  const { ending, sv, set, build, bests, phase } = usePick('ending', 'sv', 'set', 'build', 'bests', 'phase'); if (!ending || !sv || phase !== 'review') return null; const held = sv.history.filter(h => h.won).length, down = sv.history.reduce((n, h) => n + h.down, 0), wrecked = sv.history.reduce((n, h) => n + h.wrecked, 0), best = bests[scoreKey(sv.difficulty, sv.army, sv.merciless, sv.map)];
  return (
    <div className="ending"><div className="panel rise vellum" role="dialog" aria-label={ending === 'won' ? 'You held fifteen waves' : 'The siege is over'}>
      <ResultBell won={ending === 'won'} /><h2>{ending === 'won' ? 'The last bell still rings' : 'The bell is lost'}</h2>
      <p>{ending === 'won' ? 'Fifteen waves broke on your walls. The raiders have gone home, and the yard is yours.' : `${held ? `Your castle held ${s1(held, 'wave')}.` : 'The first wave broke through.'} Look at what gave way, then build a better one.`}</p>
      <p>Wave {sv.history.at(-1)?.wave} ammo cost · <b className="num">{s1(sv.ammoSpent ?? 0, 'credit')}</b></p>
      {sv.practice && <p className="dim">Practice. This siege does not count for your best.</p>}
      <dl><div><dt>Score</dt><dd className="num">{Math.round(sv.score)}</dd></div><div><dt>Raiders down</dt><dd className="num">{down}</dd></div><div><dt>Engines wrecked</dt><dd className="num">{wrecked}</dd></div><div><dt>Best</dt><dd className="num">{best?.score ?? 0}</dd></div></dl>
      <Feats sv={sv} />
      <div className="row2">{ending === 'won' ? <><button type="button" className="go" autoFocus onClick={build}>Keep going</button><button type="button" className="btn" onClick={() => set({ ending: null })}>Watch the last wave</button></> : <><button type="button" className="go" autoFocus onClick={() => set({ ending: null })}>See why it fell</button><AgainButtons mode="survival" seed={sv.seed} /><button type="button" className="btn" onClick={() => { build(); useGame.setState({ screen: 'survival' }); }}>New siege</button></>}</div>
    </div></div>
  );
}
/** Asked before a running wave is left. */
export function Leaving() {
  const { leaving, stay, leave, resume, waveFault, recoverWave } = usePick('leaving', 'stay', 'leave', 'resume', 'waveFault', 'recoverWave');
  if (!leaving) return null;
  if (waveFault) return (
    <div className="ending"><div className="panel rise vellum" role="alertdialog" aria-label="Wave interrupted">
      <h2>Wave interrupted</h2>
      <p>The simulation stopped. Your castle and credits are as they were before the wave.</p>
      <p style={{ overflowWrap: 'anywhere' }}>{waveFault}</p>
      <div className="row2">
        <button type="button" className="go" onClick={() => recoverWave(true)}>Retry wave</button>
        <button type="button" className="btn" onClick={() => recoverWave(false)}>Back to Build</button>
      </div>
    </div></div>
  );
  return (
    <div className="ending"><div className="panel rise vellum" role="dialog" aria-label="Leave this wave?">
      <h2>Leave this wave?</h2><p>It starts over when you come back, with the castle you sent into it. You can build again once it is fought.</p>
      <div className="row2"><button type="button" className="go" autoFocus onClick={stay}>{resume ? 'Keep fighting' : 'Stay here'}</button><button type="button" className="btn" onClick={() => leave(leaving)}>Leave</button></div>
    </div></div>
  );
}

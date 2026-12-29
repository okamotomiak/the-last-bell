'use client';
import { PACKS } from '../../sim/ammunition.ts';
import { trapCapacity, trapDepletion } from '../../sim/model.ts';
import { survivalUnlocks, unlockName } from '../../sim/unlocks.ts';
import { LAST_WAVE, scoreKey } from '../../sim/armies.ts';
import { featPoints, featsFor, type FeatId } from '../../sim/feats.ts';
import type { Call } from '../../sim/saddle.ts';
import { CALLS, brokenCount, heal as healed, healCost, rebuild, lodging, preview, repair, repairCost, salvageValue, type SurvivalState } from '../../sim/survival.ts';
import { Company, Scouts } from './Promotions.tsx';
import { RAIDERS } from '../story.ts';
import { useGame } from '../store.ts';
import { AgainButtons } from './Again.tsx';
import { usePick, useScenario } from './bits.tsx';
import { BuildIcon, Icon, ResultBell, UnitIcon } from './icons.tsx';
import {TrapResets} from './TrapResets.tsx';
import { Coming } from './Build.tsx';

const s1 = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Every achievement of this siege, and what the last wave added. */
function Feats({ sv, brief }: { sv: SurvivalState; brief?: boolean }) {
  const all = featsFor(sv.army), when = (id: string) => sv.feats?.[id as FeatId], last = sv.history.at(-1)?.wave, now = all.filter(f => last && when(f.id) === last);
  return <>
    {!brief && now.map(f => <p key={f.id} className="warm"><Icon n="star" size={18} /> {f.name} · <b className="num">+{f.points}</b> score</p>)}
    <details className="wave-path feats">
      <summary>Achievements · {all.filter(f => when(f.id)).length} of {all.length}{sv.feats ? ` · +${featPoints(sv.feats)} score` : ''}</summary>
      <p>Each one adds to your score once in a siege. They change nothing else.</p>
      {all.map(f => <div key={f.id}><span><strong>{f.name}</strong><small>{f.text}</small></span><b className={when(f.id) ? 'good num' : 'dim num'}>{when(f.id) ? `Wave ${when(f.id)}` : `+${f.points}`}</b></div>)}
    </details>
  </>;
}
/** Between two waves: what happened, what it paid, what is broken, what comes next. */
export function Between() {
  const { sv, mend, heal, clear, restore, locked, bespeak, bests } = usePick('sv', 'bests', 'bespeak', 'mend', 'heal', 'clear', 'restore', 'locked'), s = useScenario(); if (!sv) return null;
  const h = sv.history.at(-1), next = preview(sv), fix = repairCost(sv), rubble = sv.blueprint.rubble, back = rubble.reduce((n, r) => n + salvageValue(r), 0), worn = sv.blueprint.pieces.filter(p => p.wear).length, care = healCost(sv), ill = sv.blueprint.units.filter(u => healCost(sv, u.id)).length;
  const used = sv.blueprint.pieces.filter(p => !p.inactive && p.wear && trapCapacity(p.kind));
  const spent = used.filter(p => trapDepletion(p) === 1).length;
  const bill = (all: number, after: typeof sv) => { const paid = Math.round(sv.credits - after.credits); return { paid, all: paid >= all }; }, mends = bill(fix, repair(sv)), cures = bill(care, healed(sv)), fell = h?.fell ?? 0, { room, more } = lodging(sv), here = sv.blueprint.units.length;
  const namesAfter = (wave: number) => survivalUnlocks.filter(([,n]) => n === wave).map(([kind]) => unlockName(kind)).join(', ');
  const upcoming = namesAfter(sv.wave);
  const gained = survivalUnlocks.filter(([,n]) => sv.wave === n + 1);
  const best = bests[scoreKey(sv.difficulty, sv.army, sv.merciless, sv.map)]?.score ?? 0;
  const lost = brokenCount(sv), redo = lost || fix > 0 || rubble.length ? Math.round(sv.credits - rebuild(sv).credits) : 0;
  return (
    <>
      <h2>{sv.wave === 1 ? 'Before the first wave' : `Before wave ${sv.wave}`}</h2>
      {sv.practice && <p className="warm">Practice. This siege does not count for your best.</p>}
      {gained.map(([kind]) => <p key={kind} className="warm"><BuildIcon n={kind} size={22}/> Now available · {unlockName(kind)}</p>)}
      <details className="wave-path">
        <summary>{upcoming?'After wave '+sv.wave+' · '+upcoming:'All equipment unlocked'}</summary>
        <p>Hold a wave to unlock new options. Pay the usual price when you build.</p>
        {survivalUnlocks.map(([kind,n])=><div key={kind}>
          <BuildIcon n={kind} size={22}/><span>{unlockName(kind)}</span>
          <b className={n<sv.wave?'good':'dim'}>{n<sv.wave?'Ready':'After wave '+n}</b>
        </div>)}
      </details>
      <Company />
      <p className={sv.credits<1?'warning':'dim'}>Ammo · {PACKS.arrows[0]} arrows per credit. {h ? s1(sv.ammoSpent ?? 0, 'credit') + ' spent last wave.' : 'Keep credits in reserve.'}</p>
      <Scouts of={sv}/>
      {locked && <p className="warning"><Icon n="warn" size={18} /> You left this wave half way. Fight it with the castle as it stands, then build again.</p>}
      {h ? <><p>Wave {h.wave} {h.won ? 'held' : 'lost'}. {s1(h.down, 'raider')} down{h.wrecked ? `, ${s1(h.wrecked, 'engine')} wrecked` : ''}{fell ? `, ${s1(fell, 'defender')} fell` : ''}{h.lost ? `, ${s1(h.lost, 'piece')} lost` : fell ? '' : ', nothing lost'}.</p><p className="earned"><Icon n="coin" size={18} /><b className="num">+{h.earned}</b> credits for holding, for raiders and engines stopped{h.lost ? '' : ', and for a whole castle'}.</p></> : <p>Build your first wall. Take your time, the raiders wait until you are ready. Wood goes up fast and tall. Stone is dear and slow, so keep it for where the heavy throws land.</p>}
      <Feats sv={sv} />
      {!!sv.lastReset?.count&&<p className="dim">{s1(sv.lastReset.count,'trap')} reset · {sv.lastReset.credits?s1(sv.lastReset.credits,'credit'):'Free'}. Intact parts and bolts return free.</p>}
      <TrapResets survival={sv}/>
      {used.length > 0 && <p className="warning">{spent > 0 && `${s1(spent, 'spent trap')}. `}{used.length > spent && `${s1(used.length - spent, 'partly used trap')}. `}Repair restores all uses. Select a trap to rearm it separately.</p>}
      {(fix > 0 || care > 0 || rubble.length > 0 || lost > 0) && <div className="chores">
        {lost > 0 && <button type="button" className="go" onClick={() => restore()}><Icon n="repair" size={18} /><span>Rebuild what broke: {s1(lost, 'piece')}{rubble.length ? ', rubble cleared' : ''}</span><b className="num">{redo >= 0 ? `−${redo}` : `+${-redo}`}</b></button>}
        {fix > 0 && <button type="button" className="btn" disabled={!mends.paid} onClick={() => mend()}><Icon n="repair" size={18} /><span>{mends.all || !mends.paid ? 'Repair' : 'Repair some of'} {used.length && used.length === worn ? s1(used.length, 'trap') : worn ? s1(worn, 'worn piece') : 'loose joints'}</span><b className="num">−{mends.paid || fix}</b></button>}
        {care > 0 && <button type="button" className="btn" disabled={!cures.paid} onClick={() => heal()}><Icon n="people" size={18} /><span>{cures.all || !cures.paid ? 'Heal' : 'Heal some of'} {s1(ill, 'wounded defender')}</span><b className="num">−{cures.paid || care}</b></button>}
        {rubble.length > 0 && <button type="button" className="btn" onClick={() => clear()}><Icon n="erase" size={18} /><span>Clear {s1(rubble.length, 'broken part')}</span><b className="num">+{Math.round(back)}</b></button>}
        <small className="dim">Select one thing in the yard to mend, heal or clear it alone.</small>
      </div>}
      <p className="room"><Icon n="people" size={18} /> {here} of {Math.max(room, here)} defenders. {more === null ? 'That is all the yard can feed this wave.' : `Your walls shelter ${room}. Add ${more} credits of wood or stone to make room for one more.`}</p>
      {next.joining && <p className="warm">{next.joining}.</p>}
      <p className="warning"><Icon n="warn" size={18} /> {next.warning}</p>
      <div className="chores">{(Object.keys(CALLS) as Call[]).filter(k => sv.wave >= CALLS[k].from || sv.calls?.[k]).map(k => { const had = !!sv.calls?.[k], { name, price } = CALLS[k];
        return <button type="button" key={k} className="btn" aria-pressed={had} disabled={!had && sv.credits < price} title={RAIDERS[k === 'horn' ? 'reliefCavalry' : 'giantEagle'].line} onClick={() => bespeak(k)}><UnitIcon n={k === 'horn' ? 'reliefCavalry' : 'giantEagle'} size={18} /><span>{had ? `${name} ready. Give it back` : `${name}, for one battle`}</span><b className="num">{had ? '+' : '−'}{price}</b></button>; })}</div>
      <Coming s={s} />
      <p className="dim">Score {Math.round(sv.score)}.{!sv.practice && best > 0 ? best > sv.score ? ` Your best here is ${best}.` : ' That is your best here.' : ''} {sv.won ? `The siege is won.${sv.practice ? '' : ' Every wave from here counts for your best.'}` : sv.wave === LAST_WAVE ? 'This is the last wave.' : `${LAST_WAVE - sv.wave + 1} waves to go.`}</p>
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
      <Feats sv={sv} brief />
      <div className="row2">{ending === 'won' ? <><button type="button" className="go" autoFocus onClick={build}>Keep going</button><button type="button" className="btn" onClick={() => set({ ending: null })}>Watch the last wave</button></> : <><button type="button" className="go" autoFocus onClick={() => set({ ending: null })}>See why it fell</button><AgainButtons mode="survival" seed={sv.seed} /><button type="button" className="btn" onClick={() => { build(); useGame.setState({ screen: 'survival' }); }}>New siege</button></>}</div>
    </div></div>
  );
}
/** Asked before a running wave is left. */
export function Leaving() {
  const { leaving, stay, leave, resume } = usePick('leaving', 'stay', 'leave', 'resume'); if (!leaving) return null;
  return (
    <div className="ending"><div className="panel rise vellum" role="dialog" aria-label="Leave this wave?">
      <h2>Leave this wave?</h2><p>It starts over when you come back, with the castle you sent into it. You can build again once it is fought.</p>
      <div className="row2"><button type="button" className="go" autoFocus onClick={stay}>{resume ? 'Keep fighting' : 'Stay here'}</button><button type="button" className="btn" onClick={() => leave(leaving)}>Leave</button></div>
    </div></div>
  );
}

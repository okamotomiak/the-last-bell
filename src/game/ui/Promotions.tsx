'use client';
import { equipment } from '../../sim/equipment.ts';
import { isRaiderKind } from '../../sim/roster.ts';
import { useRef, useState } from 'react';
import { CHOICE, MASTER, SPECIALTIES, XP, fresh, gainsSoFar, grade, level, levelText, pending, readCareer, type Career, type Trade } from '../../sim/veterans.ts';
import { kindName, label } from '../../sim/model.ts';
import { PACKS } from '../../sim/ammunition.ts';
import { humanName } from '../names.ts';
import { commanderPortrait } from '../portraits.ts';
import { commanderOf, commandSays, type CommandIntel } from '../story.ts';
import { canRead, openGuide } from '../guide/open.tsx';
import { useGame } from '../store.ts';
import { B } from './bits.tsx';
import { Icon, UnitIcon } from './icons.tsx';
import { ScoutBadges } from './WaveBadges.tsx';
import './promotions.css';

/** What is known of the raiders' plans. */
export function Scouts({ of, compact }: { of: CommandIntel | null; compact?: boolean }) {
  if (!of) return null;
  const lines = commandSays(of, !compact), commander = commanderOf(of);
  if (!lines.length) return null;
  const size = compact ? 36 : commander ? 56 : 44;
  const face = commander
    ? <img className="unit-icon" src={commanderPortrait(commander.army, commander.style)} width={size} height={size} alt="" />
    : <UnitIcon n="zombie" size={size} />;
  const report = <p className="scout-note">
    {!compact && <>{face}<b>Word from the road</b><br/></>}
    {lines.join(' ')}
    {compact && commander && <ScoutBadges castle={of.scouted}/>}
    {commander && canRead() && <>{!compact && <br/>}<button type="button" className="about" onClick={() => openGuide('commander-six')}>How this commander thinks</button></>}
  </p>;
  return compact ? <details className="wave-scout">
    <summary>{face}Word from the road</summary>{report}
  </details> : report;
}

/** All twelve levels of one soldier, what has been reached and what is still to come. */
function Ladder({role,c}:{role:Trade;c:Career}) {
  const lv=level(c.xp);
  return <ol className="levels" aria-label="What each level brings">
    {XP.slice(1).map((xp,i)=>{const n=i+2,got=n<=lv&&(n<=CHOICE-1||c.spec!==undefined);
      return <li key={n} data-got={got} data-key={n===CHOICE||n===MASTER}><b className="num">{n}</b><span>{levelText(role,n,c.spec)}</span>
        <small className="num">{got?<Icon n="check" size={16}/>:xp+' XP'}</small></li>;})}
  </ol>;
}

/** Everything the levels add up to by now, against a recruit. */
function Gains({role,c}:{role:Trade;c:Career}) {
  const all=gainsSoFar(role,c);
  return <div className="gains"><b>Gained so far</b>{all.length
    ? <ul>{all.map(g=><li key={g.stat} className={g.worse?'bad':'good'}>{g.text}</li>)}</ul>
    : <span>Nothing yet. The first gain comes at level 2.</span>}</div>;
}

export function Equipment({unit}:{unit:import('../../sim/model.ts').Unit}) {
  const siege = useGame(s=>s.ledger), survival = useGame(s=>s.sv);
  const locked = useGame(s=>s.locked), equip = useGame(s=>s.equip);
  if ((!survival && !siege) || isRaiderKind(unit.kind)) return null;
  const item = equipment[unit.kind], owned = unit.equipment === unit.kind;
  const funds = siege?.stock.wood ?? survival?.credits ?? 0;
  return <div className="outfit">
    <div><strong>{item.name}</strong><small>{item.effect}</small></div>
    {owned ? <b role="status">✓ Equipped</b> :
      <button className="btn" type="button" disabled={(!siege && locked) || funds < item.cost}
        title={funds < item.cost ? 'Not enough supplies' : 'One-time purchase for this unit'}
        onClick={()=>equip(unit.id)}>Equip · {item.cost} {siege?'wood':'credits'}</button>}
  </div>;
}

export function Company({initial}:{initial?:string}) {
  const units=useGame(s=>s.bp.units), sv=useGame(s=>s.sv), L=useGame(s=>s.ledger);
  const promote=useGame(s=>s.promote), locked=useGame(s=>s.locked);
  const ref=useRef<HTMLDialogElement>(null), resume=useRef(false);
  const [id,pick]=useState(initial), [message,say]=useState('');
  const [asked,ask]=useState<string>(), clicked=useRef('');
  const rows=units.flatMap(u=>isRaiderKind(u.kind)?[]:[{u,role:u.kind,c:u.kind==='villager'?fresh():readCareer(u.career,u.held)}])
    .sort((a,b)=>Number(pending(b.c))-Number(pending(a.c))||b.c.xp-a.c.xp);
  const count=rows.filter(r=>pending(r.c)).length;
  const active=rows.find(r=>r.u.id===id)??rows[0];
  if(!L&&!sv)return null;
  const ready=rows.find(r=>pending(r.c));
  // Go on only once the choice shows: in the Long Siege it returns from the worker.
  if(asked && active && (active.u.id!==asked || !pending(active.c))) {
    ask(undefined);
    if(active.u.id===asked && ready) pick(ready.u.id);
  }
  const rounds=L?.rounds??sv?.rounds;
  const show=()=>{
    const g=useGame.getState();
    resume.current=!!L&&g.playing;
    if(resume.current) g.set({playing:false});
    pick(initial??rows[0]?.u.id);say('');ask(undefined);ref.current?.showModal();
  };
  return <>
    <button type="button" className={'company-open btn'+(count?' go':'')} onClick={show} title="Equipment, specialties and ammunition">
      <Icon n={count?'star':'people'} size={20}/>{count?'Choose a specialty · '+count:'Company'}</button>
    <dialog className="company panel vellum" aria-label="Your defenders" ref={ref}
      onKeyDown={e=>e.stopPropagation()} onClose={()=>{if(resume.current)useGame.getState().set({playing:true});}}>
      <header><h2>{count?'Choose a specialty':'Your company'}</h2>
        <B n="close" label="Close" go={()=>ref.current?.close()} /></header>
      {active && (()=>{
        const {u,c,role}=active, lv=level(c.xp), open=pending(c), mine=role==='villager'||c.spec===undefined?undefined:SPECIALTIES[role][c.spec];
        return <>
          <div className="muster"><UnitIcon n={role} size={50}/>
            <select aria-label="Defender" value={u.id} onChange={e=>{pick(e.target.value);say('');}}>
              {rows.map(r=><option key={r.u.id} value={r.u.id}>{humanName(r.u)??r.u.id} · {kindName(r.role)}{r.role==='villager'?'':' · '+level(r.c.xp)}{r.u.equipment?' ✓':''}{pending(r.c)?' ✦':''}</option>)}
            </select>
            {ready && ready!==active && <button className="btn" onClick={()=>{pick(ready.u.id);say('');}}>Next ready</button>}
          </div>
          <Equipment unit={u}/>
          {role !== 'villager' && <>
          <div className="record"><b>Level {lv} · {mine?.name??grade(lv)}</b>
            <span>{c.kills} kills · {c.assists} assists{role==='mason'?' · '+c.repairs+' repairs':''}</span>
            <b>{c.xp}{lv<MASTER?' / '+XP[lv]:''} XP</b>
          </div>
          <progress aria-label="Experience to the next level" value={c.xp-XP[lv-1]+Number(lv===MASTER)} max={lv===MASTER?1:XP[lv]-XP[lv-1]}/>
          <Gains role={role} c={c}/>
          <p aria-live="polite">{message} {open?'Choose one. It is for good.':lv<CHOICE?`Each level makes them better by itself. At level ${CHOICE} you choose a specialty.`:lv===MASTER?'Maximum level reached.':'Every new level now follows the specialty.'}</p>
          {(open || lv<CHOICE) && <div className="training" onKeyDown={e=>{if(e.repeat&&e.key==='Enter')e.preventDefault();}}>{SPECIALTIES[role].map((s,i)=>
            <button key={s.name} type="button" className="btn" disabled={!open||(!L&&locked)} onClick={e=>{
              // A double click must not also choose for the defender who appears next.
              if(e.detail>1 && clicked.current!==u.id) return;
              clicked.current=u.id;
              ask(u.id);say((humanName(u)??u.id)+': '+s.name+'.');
              promote(u.id,i);}}>
              <Icon n={s.icon} size={44}/><strong>{s.name}</strong>
              <span>{s.line}</span><span className="cost">{s.cost}</span>
              <small>Level {MASTER} · {s.master.name}: {s.master.line}</small>
            </button>)}</div>}
          {mine && <div className="mastery"><Icon n={mine.icon} size={40}/><p><b>{mine.name}.</b> {mine.line} {mine.cost}<br/><b>Level {MASTER} · {mine.master.name}.</b> {mine.master.line}</p></div>}
          <details open={!!mine}><summary>What each level brings</summary><Ladder role={role} c={c}/></details></>}
        </>;
      })()}
      <Scouts of={L??sv}/>
      {L?.empty && <p className="warning">Out of {PACKS[L.empty][3].toLowerCase()}. Need {PACKS[L.empty][1]} {PACKS[L.empty][2]}.</p>}
      <details><summary>Ammunition · bought automatically on release</summary>
        {!L && sv && sv.history.length > 0 && <p>Last wave · {sv.ammoSpent ?? 0} {sv.ammoSpent === 1 ? 'credit' : 'credits'} spent</p>}
        {Object.entries(PACKS).map(([k,[qty,price,good,name]])=><p key={k}>{name} · {qty} for {price} {L?good:'credit'+(price>1?'s':'')} · {rounds?.[k as keyof typeof PACKS]??0} left</p>)}
        <p>Unused rounds carry over. Without supplies, shooters wait.</p></details>
    </dialog>
  </>;
}

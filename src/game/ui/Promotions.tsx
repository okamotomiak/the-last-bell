'use client';
import { equipment } from '../../sim/equipment.ts';
import { isRaiderKind } from '../../sim/roster.ts';
import { useRef, useState } from 'react';
import { XP, depth, effect, grade, level, paths, pending, readCareer } from '../../sim/veterans.ts';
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

const marks = {
  longbow:['target','timer','eye'], archer:['target','timer','eye'], crossbow:['target','gear','store'],
  guard:['shield','timer','guard'], knight:['shield','knight','captain'], pikeman:['shield','timer','target'], griffinKnight:['shield','knight','captain'], vanguard:['shield','gear','captain'], demolitionist:['shield','fire','captain'], mountainMage:['shield','gear','captain'], mason:['hammer','fire','shield']
};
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
  const [asked,ask]=useState<{id:string;at:number}>(), clicked=useRef('');
  const rows=units.flatMap(u=>isRaiderKind(u.kind)?[]:[{u,role:u.kind,c:readCareer(u.career,u.held)}])
    .sort((a,b)=>pending(b.c)-pending(a.c)||b.c.xp-a.c.xp);
  const count=rows.reduce((n,r)=>n+pending(r.c),0);
  const active=rows.find(r=>r.u.id===id)??rows[0];
  if(!L&&!sv)return null;
  const ready=rows.find(r=>pending(r.c));
  // Go on only once the choice shows: in the Long Siege it returns from the worker.
  if(asked && active && (active.u.id!==asked.id || active.c.picks.length>asked.at)) {
    ask(undefined);
    if(active.u.id===asked.id && !pending(active.c)) {
      if(ready) pick(ready.u.id);
      else say(message+' Everyone is promoted.');
    }
  }
  const rounds=L?.rounds??sv?.rounds;
  const show=()=>{
    const g=useGame.getState();
    resume.current=!!L&&g.playing;
    if(resume.current) g.set({playing:false});
    pick(initial??rows[0]?.u.id);say('');ask(undefined);ref.current?.showModal();
  };
  return <>
    <button type="button" className={'company-open btn'+(count?' go':'')} onClick={show} title="Equipment, promotions and ammunition">
      <Icon n={count?'star':'people'} size={20}/>{count?'Promote · '+count:'Company'}</button>
    <dialog className="company panel vellum" aria-label="Your defenders" ref={ref}
      onKeyDown={e=>e.stopPropagation()} onClose={()=>{if(resume.current)useGame.getState().set({playing:true});}}>
      <header><h2>{count?'Choose a promotion':'Your company'}</h2>
        <B n="close" label="Close" go={()=>ref.current?.close()} /></header>
      {active && (()=>{
        const {u,c,role}=active, lv=level(c.xp), avail=pending(c);
        return <>
          <div className="muster"><UnitIcon n={role} size={50}/>
            <select aria-label="Defender" value={u.id} onChange={e=>{pick(e.target.value);say('');}}>
              {rows.map(r=><option key={r.u.id} value={r.u.id}>{humanName(r.u)??r.u.id} · {kindName(r.role)} {r.u.equipment?'✓ ':''}{pending(r.c)?'✦ '+pending(r.c):''}</option>)}
            </select>
            {ready && ready!==active && <button className="btn" onClick={()=>{pick(ready.u.id);say('');}}>Next ready</button>}
          </div>
          <Equipment unit={u}/>
          {role !== 'villager' && <>
          <div className="record"><b>Level {lv} · {grade(lv)}</b>
            <span>{c.kills} kills · {c.assists} assists{role==='mason'?' · '+c.repairs+' repairs':''}</span>
            <b>{c.xp}{lv<12?' / '+XP[lv]:''} XP</b>
          </div>
          <progress value={c.xp-XP[lv-1]+Number(lv===12)} max={lv===12?1:XP[lv]-XP[lv-1]}/>
          <p aria-live="polite">{message} {avail?avail+' ready. Choose one skill per level.':lv===12?'Maximum level reached.':'Earn XP from kills, assists or work as a mason.'}</p>
          <div className="training" onKeyDown={e=>{if(e.repeat&&e.key==='Enter')e.preventDefault();}}>{paths[role].map((names,i)=>{
            const n=depth(c,i), title=names[Math.min(2,avail?n:Math.max(0,n-1))];
            const current={...c,picks:c.picks.filter((_,j)=>j!==c.picks.lastIndexOf(i))};
            return <button key={i} type="button" className="btn" disabled={!avail||(!L&&locked)} onClick={e=>{
              // A double click must not also choose for the defender who appears next.
              if(e.detail>1 && clicked.current!==u.id) return;
              clicked.current=u.id;
              ask({id:u.id,at:c.picks.length});say((humanName(u)??u.id)+': '+title+' chosen.');
              promote(u.id,i,c.picks.length);}}>
              <Icon n={marks[role][i]} size={44}/><strong>{title}</strong>
              <span>{effect(role,!avail && n ? current : c,i,!!sv && !L)}</span>
              <small>{n?'Rank '+n:'Untrained'}{avail?' → '+(n+1):''}</small>
            </button>;
          })}</div>
          <p className="dim">Bonuses show the total after training. {sv && !L && role==='knight' && 'Only the strongest nearby knight helps each ally. '}At level 6, deeds earn a title.</p></>}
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

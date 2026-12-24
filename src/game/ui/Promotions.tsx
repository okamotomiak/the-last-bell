'use client';
import { isRaiderKind } from '../../sim/roster.ts';
import { useRef, useState } from 'react';
import { XP, depth, effect, grade, level, paths, pending, readCareer } from '../../sim/veterans.ts';
import { counter, type Intel } from '../../sim/scouting.ts';
import type { Army } from '../../sim/armies.ts';
import { label } from '../../sim/model.ts';
import { PACKS } from '../../sim/ammunition.ts';
import { humanName } from '../names.ts';
import { useGame } from '../store.ts';
import { Icon } from './icons.tsx';
import './promotions.css';

const marks = {
  archer:['target','timer','eye'], crossbow:['target','gear','store'],
  guard:['shield','timer','guard'], knight:['shield','knight','captain'], pikeman:['shield','timer','target'], griffinKnight:['shield','knight','captain'], mason:['hammer','fire','shield']
};
const tactic = {shield:'shield bearers',bowman:'bowmen',ladder:'ladder carriers',axeman:'axemen',warg:'wargs',orc:'orcs',zombie:'zombies'};
const losses = {arrows:'Missile fire',blades:'Close combat',walls:'Your fortifications',traps:'Traps'};
export function Scouts({intel,army='classic'}:{intel?:Intel;army?:Army}) {
  if (!intel) return null;
  return <p className="scout-note"><Icon n="captain" size={26}/><span><b>Enemy scouts · {intel.waves} {intel.waves===1?'wave':'waves'} observed</b><br/>
    {army==='zombies' ? 'The dead made more progress on the '+intel.side+'. Expect a heavier rush there.' :
     losses[intel.threat]+' stopped the most raiders. Expect more '+tactic[counter(intel,army)]+'.'}
    {army!=='zombies' && !!intel.returns[intel.best] && <small style={{display:'block'}}>Best results per point · {label(intel.best+'-1').replace(/ 01$/,'')}</small>}</span></p>;
}

export function Company({initial}:{initial?:string}) {
  const units=useGame(s=>s.bp.units), sv=useGame(s=>s.sv), L=useGame(s=>s.ledger);
  const promote=useGame(s=>s.promote), locked=useGame(s=>s.locked);
  const ref=useRef<HTMLDialogElement>(null), resume=useRef(false);
  const [id,pick]=useState(initial), [message,say]=useState('');
  const [asked,ask]=useState<{id:string;at:number}>(), clicked=useRef('');
  const rows=units.flatMap(u=>u.kind==='villager'||isRaiderKind(u.kind)?[]:[{u,role:u.kind,c:readCareer(u.career,u.held)}])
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
    <button type="button" className={'company-open btn'+(count?' go':'')} onClick={show} title="Defenders, promotions and ammunition">
      <Icon n={count?'star':'people'} size={20}/>{count?'Promote · '+count:'Company'}</button>
    <dialog className="company" aria-label="Your defenders" ref={ref}
      onKeyDown={e=>e.stopPropagation()} onClose={()=>{if(resume.current)useGame.getState().set({playing:true});}}>
      <header><h2>{count?'Choose a promotion':'Your company'}</h2>
        <button className="btn" onClick={()=>ref.current?.close()}>Done</button></header>
      {active && (()=>{
        const {u,c,role}=active, lv=level(c.xp), avail=pending(c);
        return <>
          <div className="muster"><Icon n={role} size={50}/>
            <select aria-label="Defender" value={u.id} onChange={e=>{pick(e.target.value);say('');}}>
              {rows.map(r=><option key={r.u.id} value={r.u.id}>{humanName(r.u)??r.u.id} · {r.role} {pending(r.c)?'✦ '+pending(r.c):''}</option>)}
            </select>
            {ready && ready!==active && <button className="btn" onClick={()=>{pick(ready.u.id);say('');}}>Next ready</button>}
          </div>
          <div className="record"><b>Level {lv} · {grade(lv)}</b>
            <span>{c.kills} kills · {c.assists} assists{role==='mason'?' · '+c.repairs+' repairs':''}</span>
            <b>{c.xp}{lv<12?' / '+XP[lv]:''} XP</b>
          </div>
          <progress value={c.xp-XP[lv-1]+Number(lv===12)} max={lv===12?1:XP[lv]-XP[lv-1]}/>
          <p aria-live="polite">{message} {avail?avail+' ready. Choose one skill per level.':lv===12?'Maximum level reached.':'Earn XP from kills, assists or work as a mason.'}</p>
          <div className="training" onKeyDown={e=>{if(e.repeat&&e.key==='Enter')e.preventDefault();}}>{paths[role].map((names,i)=>{
            const n=depth(c,i), title=names[Math.min(2,avail?n:Math.max(0,n-1))];
            const current={...c,picks:c.picks.filter((_,j)=>j!==c.picks.lastIndexOf(i))};
            return <button key={i} type="button" disabled={!avail||(!L&&locked)} onClick={e=>{
              // A double click must not also choose for the defender who appears next.
              if(e.detail>1 && clicked.current!==u.id) return;
              clicked.current=u.id;
              ask({id:u.id,at:c.picks.length});say((humanName(u)??u.id)+': '+title+' chosen.');
              promote(u.id,i,c.picks.length);}}>
              <Icon n={marks[role][i]} size={44}/><strong>{title}</strong>
              <span>{avail?effect(role,c,i):n?effect(role,current,i):effect(role,c,i)}</span>
              <small>{n?'Rank '+n:'Untrained'}{avail?' → '+(n+1):''}</small>
            </button>;
          })}</div>
          <p className="dim">Bonuses show the total after training. At level 6, deeds earn a title.</p>
        </>;
      })()}
      <Scouts intel={L?.intel??sv?.intel} army={L?.army??sv?.army}/>
      {L?.empty && <p className="warning">Out of {PACKS[L.empty][3].toLowerCase()}. Need {PACKS[L.empty][1]} {PACKS[L.empty][2]}.</p>}
      <details><summary>Ammunition · bought automatically on release</summary>
        {Object.entries(PACKS).map(([k,[qty,price,good,name]])=><p key={k}>{name} · {qty} for {price} {L?good:'credit'+(price>1?'s':'')} · {rounds?.[k as keyof typeof PACKS]??0} left</p>)}
        <p>Unused rounds carry over. Without supplies, shooters wait.</p></details>
    </dialog>
  </>;
}

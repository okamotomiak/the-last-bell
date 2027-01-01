'use client';
import './designerEntry.css';
import { armyName, scoreKey, type Army } from '../../sim/armies.ts';
import { ArmyPicker, NoMercy } from './ArmyPicker.tsx';
import { MapPicker } from './MapPicker.tsx';
import { GROUNDS, groundOf, type SurvivalMap } from '../../sim/survivalMaps.ts';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useState, type ReactNode } from 'react';
import { goalText, taskText } from '../../sim/goals.ts';
import { CHALLENGES, SCENARIOS, TRIAL_YARDS } from '../../sim/scenarios.ts';
import { groundWage, startingCredits, type Difficulty, type SurvivalState } from '../../sim/survival.ts';
import { raidCount } from '../story.ts';
import { AgainCards, useAgain } from './Again.tsx';
import { load } from '../storage.ts';
import { coarse, useGame } from '../store.ts';
import { calm } from '../view/live.ts';
import { B, usePick } from './bits.tsx';
import { DifficultyIcon, Icon, Stars } from './icons.tsx';
import { LongMenu } from './Long.tsx';
import { Tower } from './Tower.tsx';

const MARK: Record<string, string> = { timber: 'post', steps: 'stone', lean: 'brace', high: 'archer', ladders: 'ladder', arch: 'arch', traps: 'caltrops', sally: 'gate', moat: 'bridge', fire: 'fire', duel: 'mangonel', last: 'bell', narrows: 'hold', lantern: 'tower', ledge: 'beam', column: 'logroll', shields: 'stone', ramway: 'ram', oilroad: 'oil', gauntlet: 'snare' };
export const MODE = { challenge: 'Challenge', survival: 'Survival', long: 'The Long Siege', sandbox: 'Sandbox', simulator: 'Simulator' };
/** Leaves the yard. Everything is already saved. */
export const toMenu = (screen: 'title' | 'challenges' | 'survival' = 'title') => { const g = useGame.getState(); if (g.phase !== 'build') g.build(); g.set({ screen, sel: null, tool: 'select', toast: null }); };
/** The yard sways slowly behind the menus. */
export function Sway() {
  const controls = useThree(s => s.controls) as { autoRotate: boolean; autoRotateSpeed: number } | null, screen = useGame(s => s.screen);
  useEffect(() => { if (controls && screen !== 'play' && screen !== 'guide') return () => { controls.autoRotate = false; }; }, [controls, screen]);
  useFrame(({ clock }) => { if (controls && screen !== 'play' && screen !== 'guide') { controls.autoRotate = !calm(); controls.autoRotateSpeed = 0.35 * Math.cos(clock.elapsedTime * 0.08); } }, -3);
  return null;
}
export const Page = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => <div className="page scroll rise"><header><B n="back" label="Back to the title" go={() => useGame.getState().set({ screen: 'title' })} /><div><h2>{title}</h2><p>{note}</p></div></header>{children}</div>;
function Challenges() {
  const { progress, open, sid } = usePick('progress', 'open', 'sid'), got = CHALLENGES.reduce((n, id) => n + (progress[id]?.stars ?? 0), 0);
  const [preview, show] = useState(CHALLENGES.includes(sid) ? sid : CHALLENGES[0]);
  const yard = SCENARIOS[preview], best = progress[preview], { crew, total } = raidCount(yard);
  return (
    <Page title="Challenges" note={`${got} of ${CHALLENGES.length * 3} stars. Select a yard, then enter.${coarse() ? '' : ' Double-click to play immediately.'}`}>
      <div className="atlas">
        <ol className="yards">{CHALLENGES.map((id, i) => {
          const s = SCENARIOS[id], p = progress[id], old = p && p.v !== s.version;
          return <li key={id}>
            {id === TRIAL_YARDS[0] && <h3 className="yard-group">Trap trials<small>Design a machine that beats them. Ready-made plans open after your first win.</small></h3>}
            <button type="button" data-current={id === preview} data-here={id === sid}
              aria-pressed={id === preview}
              onClick={() => show(id)}
              onDoubleClick={() => void open(id)}>
              <span className="num">{i + 1}</span><Icon n={MARK[id]} size={26} />
              <picture>
                <source media="(max-width: 900px), (max-height: 545px)" srcSet={`/yards/${id}.jpg`} />
                <img loading="lazy" alt="" width="78" height="48" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" />
              </picture>
              <span><b>{s.name}</b><small>{s.lesson}</small>
                {old && <small>The yard has changed since</small>}
                {p && <small className="best">Best {p.cost} credits</small>}
              </span>
              <Stars n={p?.stars ?? 0} size={19} />
            </button>
          </li>;
        })}</ol>
        <article className="prospect">
          <figure><img src={`/yards/${preview}.jpg`} width="960" height="570" alt={`${yard.name} before building`} /></figure>
          <div className="folio">
            <h3>{yard.name}</h3>
            <p>{yard.brief}</p>
            <div className="terms">
              {crew > 0 && <span><Icon n="people" />{total} raiders incl. {crew} crew</span>}
              <span><Icon n="clock" />Hold for {yard.duration} s</span>
              <span><Icon n="coin" />{yard.budget} credits</span>
              {yard.must && <span><Icon n="check" />{taskText(yard.must)}</span>}
              <span title="The third star of this yard"><Icon n="star" />{goalText(yard.goal)}</span>
              <span><Icon n="bell" />{best ? `Best ${best.cost} credits` : 'Not held yet'}</span>
            </div>
            <button type="button" className="go" onClick={() => void open(preview)}>Enter yard <Icon n="next" /></button>
          </div>
        </article>
      </div>
    </Page>
  );
}
const LEVELS: [Difficulty, string, string][] = [['easy', 'Easy', 'Fewer raiders and better pay'], ['normal', 'Normal', 'The siege as it was meant'], ['hard', 'Hard', 'More raiders and less to spend']];
function SurvivalMenu() {
  const [army, setArmy] = useState<Army>('classic'), [map, setMap] = useState<SurvivalMap>('yard'), [mercy, setMercy] = useState(true), cruel = !mercy && army !== 'zombies';
  const { bests, begin, open } = usePick('bests', 'begin', 'open'), [last, setLast] = useState<SurvivalState | null>(null), old = last?.over ? null : last, again = useAgain('survival', last?.seed, last?.over), lost = again.first || again.wave ? last : null, [ask, setAsk] = useState<Difficulty | null>(null);
  useEffect(() => { void load<SurvivalState>('survival').then(s => setLast(s?.wave ? s : null)); }, []);
  return (
    <Page title="Survival" note="Your castle keeps its scars. Earn credits, mend what broke, and hold fifteen waves.">
      {old && <button type="button" className="go wide" onClick={() => void open('survival')}>Continue {armyName[old.army ?? 'classic']} at wave {old.wave}<small>{old.practice ? 'Practice, ' : ''}{groundOf(old.map).name}, {old.merciless ? 'No mercy, ' : ''}{LEVELS.find(l => l[0] === old.difficulty)?.[1]}, {Math.floor(old.credits)} credits</small></button>}
      {lost && <AgainCards mode="survival" seed={lost.seed} place={groundOf(lost.map).name} army={lost.army} merciless={lost.merciless} level={LEVELS.find(l => l[0] === lost.difficulty)?.[1]} />}
      <MapPicker grounds={GROUNDS} map={map} choose={v => { setMap(v); setAsk(null); }} />
      <ArmyPicker army={army} choose={v => { setArmy(v); setAsk(null); }} />
      <NoMercy army={army} on={cruel} set={v => { setMercy(!v); setAsk(null); }} />
      <ul className="cards three">{LEVELS.map(([d, name, text]) => <li key={d}><button type="button" className="card" onClick={() => (old || lost ? setAsk(d) : begin(d, army, cruel, map))}><DifficultyIcon level={d} /><b>{name}</b><small>{text}</small><small>Starts with {startingCredits(d, map)} credits{groundWage(d, map) > 0 && `, and every wave held pays ${groundWage(d, map)} more here`}</small><span className="foot"><span>{bests[scoreKey(d, army, cruel, map)] ? `Best ${bests[scoreKey(d, army, cruel, map)]!.score}, ${bests[scoreKey(d, army, cruel, map)]!.wave} ${bests[scoreKey(d, army, cruel, map)]!.wave === 1 ? 'wave' : 'waves'} held` : 'No score yet'}</span></span></button></li>)}</ul>
      {ask && <div className="ask" role="alertdialog" aria-label="Start a new siege"><p>{old ? `A new siege replaces the one waiting at wave ${old.wave}.` : 'A new siege replaces the castle you can retry with.'}</p><button type="button" className="btn danger" autoFocus onClick={() => begin(ask, army, cruel, map)}>Start a new siege</button><button type="button" className="btn" onClick={() => setAsk(null)}>Keep the old one</button></div>}
    </Page>
  );
}
export function Menus() { const screen = useGame(s => s.screen); return <div className="menus">{screen === 'title' ? <Tower /> : screen === 'challenges' ? <Challenges /> : screen === 'long' ? <LongMenu /> : <SurvivalMenu />}</div>; }

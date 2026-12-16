'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useState, type ReactNode } from 'react';
import { CHALLENGES, SCENARIOS } from '../../sim/scenarios.ts';
import type { Difficulty, SurvivalState } from '../../sim/survival.ts';
import { load } from '../storage.ts';
import { modeOf, useGame } from '../store.ts';
import { openGuide } from '../guide/open.tsx';
import { calm } from '../view/live.ts';
import { B, usePick } from './bits.tsx';
import { Icon, Stars } from './icons.tsx';
import { LongMenu } from './Long.tsx';

const MARK: Record<string, string> = { timber: 'post', steps: 'stone', lean: 'brace', high: 'archer', ladders: 'ladder', arch: 'arch', traps: 'caltrops', sally: 'gate', moat: 'bridge', fire: 'fire', duel: 'mangonel', last: 'bell' };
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
const Mode = ({ n, name, text, go }: { n: string; name: string; text: string; go: () => void }) => <button type="button" className="mode" onClick={go}><Icon n={n} size={30} /><span><b>{name}</b><small>{text}</small></span></button>;
function TitleMenu() {
  const { sid, coach, open, set } = usePick('sid', 'coach', 'open', 'set'), name = modeOf(sid) === 'challenge' ? SCENARIOS[sid].name : MODE[modeOf(sid)];
  return (
    <div className="title rise">
      <div className="masthead">
        <svg className="standard" aria-hidden="true" width="76" height="98" viewBox="0 0 76 98">
          <path fill="#551d16" d="M3 5h70v67L38 96 3 72z"/>
          <path fill="#983c24" d="M7 6h62v63L38 91 7 69z"/>
          <path fill="#732716" d="M38 6h31v63L38 91z"/>
          <g fill="none" stroke="#efbd6d" strokeWidth="2">
            <path d="M11 8v59l27 19 27-19V8M1 5h74M22 65l16 11 16-11"/>
            <circle cx="38" cy="23" r="4"/>
          </g>
          <path fill="#edb559" d="M19 59v-4c11-4 0-28 19-28s8 24 19 28v4zM33 61h10a5 5 0 0 1-10 0"/>
          <path fill="#ffdf96" d="M25 52c5-6 1-20 13-23-6 3-3 16-6 23z"/>
          <path fill="#9b5622" d="M44 34q5 3 5 14l2 4h-7zM20 55h36v1H20z"/>
          <path fill="#ebc078" d="M0 1h76v6H0zM35 14l3-4 3 4-3 4z"/>
        </svg>
        <h1>The Last Bell</h1>
      </div><p>Build a castle one log and stone at a time, then find out what breaks first.</p>
      {coach >= 0 && sid !== 'long' ? <button type="button" className="go" autoFocus onClick={() => void open('timber')}>Start building</button> : <button type="button" className="go" autoFocus onClick={() => void open(sid)}>Continue<small>{name}</small></button>}
      <div className="modes">
        <Mode n="bell" name="Challenges" text={`${CHALLENGES.length} yards, one idea each`} go={() => set({ screen: 'challenges' })} />
        <Mode n="hold" name="Survival" text="One castle, wave after wave" go={() => set({ screen: 'survival' })} />
        <Mode n="house" name="The Long Siege" text="Run a village while waves never stop" go={() => set({ screen: 'long' })} />
        <Mode n="stone" name="Sandbox" text="Every piece, any siege" go={() => void open('sandbox')} />
        <Mode n="dial" name="Simulator" text="Compare rule changes" go={() => void open('simulator')} />
      </div>
      <div className="title-links"><B n="gear" label="Settings" text="Settings" go={() => set({ dialog: 'settings' })} /><B n="scroll" label="How to play" text="How to play" go={() => set({ dialog: 'help' })} /><B n="eye" label="Field guide" text="Field guide" go={() => openGuide()} /></div>
    </div>
  );
}
export const Page = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => <div className="page scroll rise"><header><B n="back" label="Back to the title" go={() => useGame.getState().set({ screen: 'title' })} /><div><h2>{title}</h2><p>{note}</p></div></header>{children}</div>;
function Challenges() {
  const { progress, open, sid } = usePick('progress', 'open', 'sid'), got = CHALLENGES.reduce((n, id) => n + (progress[id]?.stars ?? 0), 0);
  const [preview, show] = useState(CHALLENGES.includes(sid) ? sid : CHALLENGES[0]);
  const yard = SCENARIOS[preview], best = progress[preview];
  return (
    <Page title="Challenges" note={`${got} of ${CHALLENGES.length * 3} stars. Open them in any order.`}>
      <div className="atlas">
        <ol className="yards">{CHALLENGES.map((id, i) => {
          const s = SCENARIOS[id], p = progress[id], old = p && p.v !== s.version;
          return <li key={id}>
            <button type="button" data-current={id === preview} data-here={id === sid}
              onFocus={() => show(id)}
              // Scrolling to a focused row can move another row under a stationary mouse.
              onPointerMove={e => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) show(id); }}
              onClick={() => void open(id)}>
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
              <span><Icon n="clock" />Hold for {yard.duration} s</span>
              <span><Icon n="coin" />{yard.budget} credits</span>
              <span><Icon n="bell" />{best ? `Best ${best.cost} credits` : 'Not held yet'}</span>
            </div>
            <button type="button" className="go" onClick={() => void open(preview)}>Enter yard <Icon n="next" /></button>
          </div>
        </article>
      </div>
    </Page>
  );
}
const LEVELS: [Difficulty, string, string, string][] = [['easy', 'Easy', '260 credits to start', 'Fewer raiders and better pay'], ['normal', 'Normal', '200 credits to start', 'The siege as it was meant'], ['hard', 'Hard', '150 credits to start', 'More raiders and less to spend']];
function SurvivalMenu() {
  const { bests, begin, open } = usePick('bests', 'begin', 'open'), [old, setOld] = useState<SurvivalState | null>(null), [ask, setAsk] = useState<Difficulty | null>(null);
  useEffect(() => { void load<SurvivalState>('survival').then(s => setOld(s?.wave && !s.over ? s : null)); }, []);
  return (
    <Page title="Survival" note="Your castle keeps its scars. Earn credits, mend what broke, and hold ten waves.">
      {old && <button type="button" className="go wide" onClick={() => void open('survival')}>Continue at wave {old.wave}<small>{LEVELS.find(l => l[0] === old.difficulty)?.[1]}, {Math.floor(old.credits)} credits</small></button>}
      <ul className="cards three">{LEVELS.map(([d, name, purse, text]) => <li key={d}><button type="button" className="card" onClick={() => (old ? setAsk(d) : begin(d))}><Icon n={{ easy: 'post', normal: 'hold', hard: 'tower' }[d]} size={34} /><b>{name}</b><small>{purse}</small><small>{text}</small><span className="foot"><span>{bests[d] ? `Best ${bests[d]!.score}, ${bests[d]!.wave} ${bests[d]!.wave === 1 ? 'wave' : 'waves'} held` : 'No score yet'}</span></span></button></li>)}</ul>
      {ask && <div className="ask" role="alertdialog" aria-label="Start a new siege"><p>A new siege replaces the one waiting at wave {old?.wave}.</p><button type="button" className="btn danger" autoFocus onClick={() => begin(ask)}>Start a new siege</button><button type="button" className="btn" onClick={() => setAsk(null)}>Keep the old one</button></div>}
    </Page>
  );
}
export function Menus() { const screen = useGame(s => s.screen); return <div className="menus">{screen === 'title' ? <TitleMenu /> : screen === 'challenges' ? <Challenges /> : screen === 'long' ? <LongMenu /> : <SurvivalMenu />}</div>; }

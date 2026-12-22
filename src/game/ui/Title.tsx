'use client';
import './designerEntry.css';
import { openDesigner } from '../designMode.ts';
import { armyName, scoreKey, type Army } from '../../sim/armies.ts';
import { toRoad } from '../campaign/navigation.ts';
import { ArmyPicker } from './ArmyPicker.tsx';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useState, type ReactNode } from 'react';
import { goalText, taskText } from '../../sim/goals.ts';
import { CHALLENGES, SCENARIOS, TRIAL_YARDS } from '../../sim/scenarios.ts';
import type { Difficulty, SurvivalState } from '../../sim/survival.ts';
import { raidCount } from '../story.ts';
import { load } from '../storage.ts';
import { modeOf, useGame } from '../store.ts';
import { openGuide } from '../guide/open.tsx';
import { calm } from '../view/live.ts';
import { B, usePick } from './bits.tsx';
import { Icon, Stars } from './icons.tsx';
import { LongMenu } from './Long.tsx';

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
type ModeEmblem = 'challenges' | 'survival' | 'long-siege' | 'sandbox' | 'simulator';
const Mode = ({ emblem, name, text, go }: { emblem: ModeEmblem; name: string; text: string; go: () => void }) => (
  <button type="button" className="mode" onClick={go}>
    <img className="emblem" src={`/woodcuts/${emblem}.webp`} width={56} height={56} alt="" draggable={false} />
    <span><b>{name}</b><small>{text}</small></span>
  </button>
);
function TitleMenu() {
  const { sid, coach, open, set, journey } = usePick('sid', 'coach', 'open', 'set','journey'), name = modeOf(sid) === 'challenge' ? SCENARIOS[sid].name : MODE[modeOf(sid)];
  return (
    <div className="title rise">
      <div className="masthead">
        <img className="standard" src="/woodcuts/crest.webp" alt="" width={80} height={100} draggable={false} />
        <h1>The Last Bell</h1>
      </div><p>Build a castle one log and stone at a time, then find out what breaks first.</p>
      <button type="button" className="go campaign-entry" autoFocus onClick={()=>toRoad()}>Campaign<small>{journey.wins===12?'Campaign complete':journey.begun.length?'Act '+(journey.wins<4?'I':journey.wins<8?'II':'III')+' · '+journey.wins+' of 12 held':'Act I · The Night of the Bell'}</small></button>
      <div className="resume-line">{coach >= 0 && sid !== 'long' || SCENARIOS[sid]?.convoy ? <button type="button" className="btn" onClick={() => void open('timber')}>Start building</button> : <button type="button" className="btn" onClick={() => void open(sid)}>Continue<small>{name}</small></button>}
        <button type="button" className="btn learn-trap" onClick={() => openDesigner()}><img src="/ui/icons/designer.webp" alt="" width={24} height={24}/>Trap designer</button>
        <button type="button" className="btn learn-trap" onClick={() => openDesigner({lesson:true})}><img src="/ui/icons/rope.webp" alt="" width={24} height={24}/>Trap lessons</button>
      </div><div className="modes">
        <Mode emblem="challenges" name="Challenges" text={`${CHALLENGES.length} yards to hold, ${CHALLENGES.filter(id => SCENARIOS[id].fixed).length} with a castle already built`} go={() => set({ screen: 'challenges' })} />
        <Mode emblem="survival" name="Survival" text="One castle, wave after wave" go={() => set({ screen: 'survival' })} />
        <Mode emblem="long-siege" name="The Long Siege" text="Run a village while waves never stop" go={() => set({ screen: 'long' })} />
        <Mode emblem="sandbox" name="Sandbox" text="Every piece, any siege" go={() => void open('sandbox')} />
        <Mode emblem="simulator" name="Simulator" text="Compare rule changes" go={() => void open('simulator')} />
      </div>
      <div className="title-links"><B n="gear" label="Settings" text="Settings" go={() => set({ dialog: 'settings' })} /><B n="scroll" label="How to play" text="How to play" go={() => set({ dialog: 'help' })} /><B n="eye" label="Field guide" text="Field guide" go={() => openGuide()} /></div>
    </div>
  );
}
export const Page = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => <div className="page scroll rise"><header><B n="back" label="Back to the title" go={() => useGame.getState().set({ screen: 'title' })} /><div><h2>{title}</h2><p>{note}</p></div></header>{children}</div>;
function Challenges() {
  const { progress, open, sid } = usePick('progress', 'open', 'sid'), got = CHALLENGES.reduce((n, id) => n + (progress[id]?.stars ?? 0), 0);
  const [preview, show] = useState(CHALLENGES.includes(sid) ? sid : CHALLENGES[0]);
  const yard = SCENARIOS[preview], best = progress[preview], { crew, total } = raidCount(yard);
  return (
    <Page title="Challenges" note={`${got} of ${CHALLENGES.length * 3} stars. Select a yard, then enter. Double-click to play immediately.`}>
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
const LEVELS: [Difficulty, string, string, string][] = [['easy', 'Easy', '360 credits to start', 'Fewer raiders and better pay'], ['normal', 'Normal', '280 credits to start', 'The siege as it was meant'], ['hard', 'Hard', '210 credits to start', 'More raiders and less to spend']];
function SurvivalMenu() {
  const [army, setArmy] = useState<Army>('classic');
  const { bests, begin, open } = usePick('bests', 'begin', 'open'), [old, setOld] = useState<SurvivalState | null>(null), [ask, setAsk] = useState<Difficulty | null>(null);
  useEffect(() => { void load<SurvivalState>('survival').then(s => setOld(s?.wave && !s.over ? s : null)); }, []);
  return (
    <Page title="Survival" note="Your castle keeps its scars. Earn credits, mend what broke, and hold ten waves.">
      {old && <button type="button" className="go wide" onClick={() => void open('survival')}>Continue {armyName[old.army ?? 'classic']} at wave {old.wave}<small>{LEVELS.find(l => l[0] === old.difficulty)?.[1]}, {Math.floor(old.credits)} credits</small></button>}
      <ArmyPicker army={army} choose={v => { setArmy(v); setAsk(null); }} />
      <ul className="cards three">{LEVELS.map(([d, name, purse, text]) => <li key={d}><button type="button" className="card" onClick={() => (old ? setAsk(d) : begin(d, army))}><Icon n={{ easy: 'post', normal: 'hold', hard: 'tower' }[d]} size={34} /><b>{name}</b><small>{purse}</small><small>{text}</small><span className="foot"><span>{bests[scoreKey(d, army)] ? `Best ${bests[scoreKey(d, army)]!.score}, ${bests[scoreKey(d, army)]!.wave} ${bests[scoreKey(d, army)]!.wave === 1 ? 'wave' : 'waves'} held` : 'No score yet'}</span></span></button></li>)}</ul>
      {ask && <div className="ask" role="alertdialog" aria-label="Start a new siege"><p>A new siege replaces the one waiting at wave {old?.wave}.</p><button type="button" className="btn danger" autoFocus onClick={() => begin(ask, army)}>Start a new siege</button><button type="button" className="btn" onClick={() => setAsk(null)}>Keep the old one</button></div>}
    </Page>
  );
}
export function Menus() { const screen = useGame(s => s.screen); return <div className="menus">{screen === 'title' ? <TitleMenu /> : screen === 'challenges' ? <Challenges /> : screen === 'long' ? <LongMenu /> : <SurvivalMenu />}</div>; }

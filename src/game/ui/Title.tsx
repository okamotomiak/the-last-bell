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
      <h1>The Last Bell</h1><p>Build a castle one log and stone at a time, then find out what breaks first.</p>
      {coach >= 0 && sid !== 'long' ? <button type="button" className="go" autoFocus onClick={() => void open('timber')}>Start building</button> : <button type="button" className="go" autoFocus onClick={() => void open(sid)}>Continue<small>{name}</small></button>}
      <div className="modes">
        <Mode n="bell" name="Challenges" text={`${CHALLENGES.length} yards, one idea each`} go={() => set({ screen: 'challenges' })} />
        <Mode n="hold" name="Survival" text="One castle, wave after wave" go={() => set({ screen: 'survival' })} />
        <Mode n="house" name="The Long Siege" text="Run a village while waves never stop" go={() => set({ screen: 'long' })} />
        <Mode n="stone" name="Sandbox" text="Every piece, any siege you like" go={() => void open('sandbox')} />
        <Mode n="dial" name="Simulator" text="Change the rules and compare" go={() => void open('simulator')} />
      </div>
      <div className="flex flex-wrap gap-2"><B n="gear" label="Settings" text="Settings" go={() => set({ dialog: 'settings' })} /><B n="scroll" label="How to play" text="How to play" go={() => set({ dialog: 'help' })} /><B n="eye" label="Field guide" text="Field guide" go={() => openGuide()} /></div>
    </div>
  );
}
export const Page = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => <div className="page scroll rise"><header><B n="back" label="Back to the title" go={() => useGame.getState().set({ screen: 'title' })} /><div><h2>{title}</h2><p>{note}</p></div></header>{children}</div>;
function Challenges() {
  const { progress, open, sid } = usePick('progress', 'open', 'sid'), got = CHALLENGES.reduce((n, id) => n + (progress[id]?.stars ?? 0), 0);
  return (
    <Page title="Challenges" note={`${got} of ${CHALLENGES.length * 3} stars. Open them in any order.`}>
      <ol className="cards">{CHALLENGES.map((id, i) => { const s = SCENARIOS[id], p = progress[id], old = p && p.v !== s.version; return (
        <li key={id}><button type="button" className="card" data-here={id === sid} onClick={() => void open(id)}>
          <Icon n={MARK[id]} size={34} /><span className="num">{i + 1}</span><b>{s.name}</b><small>{s.lesson}</small>
          <span className="foot"><Stars n={p?.stars ?? 0} size={17} /><span>{p?.cost ? `Best ${p.cost} credits` : 'Not held yet'}</span></span>{old && <small>The yard has changed since</small>}
        </button></li>); })}</ol>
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

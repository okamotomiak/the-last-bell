'use client';
import { useEffect, useRef } from 'react';
import { SCENARIOS } from '../sim/scenarios.ts';
import { clearYard, command, duplicate, exportJson, importFile, pickTool, raise, remove, reset, step, tilt, toggle, turn } from './actions.ts';
import { Bench } from './Bench.tsx';
import Scene from './Scene.tsx';
import { modeOf, useGame } from './store.ts';
import { B, Check, Item, Menu, usePick, useScenario } from './ui/bits.tsx';
import { Build, Dock, KEYED, Purse, allowed } from './ui/Build.tsx';
import { Dialogs } from './ui/Dialogs.tsx';
import { Guide, GuideRig, openGuide } from './guide/open.tsx';
import { Coach, News, Toast, Turned } from './ui/Guide.tsx';
import { Picked, Review } from './ui/Review.tsx';
import { Lookout, Run, Status, Timeline, Transport } from './ui/Run.tsx';
import { Ending, Leaving } from './ui/Survival.tsx';
import { MODE, Menus, Sway, toMenu } from './ui/Title.tsx';
import type { Tool } from './editing.ts';
import { nudgeKey } from './view/editor.tsx';

function Top() {
  const { phase, sid, past, future, undo, redo, leave, runs, watch, side, overlay, set, pref, home, storageOk, sound, sv, snap } = usePick('phase', 'sid', 'past', 'future', 'undo', 'redo', 'leave', 'runs', 'watch', 'side', 'overlay', 'set', 'pref', 'home', 'storageOk', 'sound', 'sv', 'snap'), file = useRef<HTMLInputElement>(null), m = modeOf(sid), name = m === 'challenge' ? SCENARIOS[sid].name : m === 'survival' && sv ? `Survival, wave ${phase === 'build' ? sv.wave : (sv.history.at(-1)?.wave ?? sv.wave)}` : MODE[m], last = runs.at(-1);
  return (
    <header className="top">
      {phase === 'build' ? <B n="home" label="Back to the menu" go={() => toMenu(m === 'challenge' ? 'challenges' : 'title')} /> : <B n="back" label="Back to building" text="Build" k="B" go={() => leave('build')} />}
      {phase !== 'run' && <h1>{name}</h1>}{phase === 'build' ? <Purse /> : phase === 'run' ? <Status /> : null}
      <div className="right">
        {phase === 'build' && <><B n="undo" label="Undo" k="Ctrl Z" disabled={!past.length} go={undo} /><B n="redo" label="Redo" k="Ctrl Shift Z" disabled={!future.length} go={redo} /></>}
        <Menu n="eye" label="View"><Item n="home" k="H" go={() => set({ home: home + 1, cinema: false })}>Whole yard</Item><Check on={side} go={v => set({ side: v })}>Side view</Check>{phase !== 'build' && <Check on={overlay} go={v => pref({ overlay: v })}>Show the load on each piece</Check>}{phase === 'build' && <Check on={snap} go={v => pref({ snap: v })}>Snap pieces into line</Check>}<Check on={sound} go={v => pref({ sound: v })}>Sound</Check></Menu>
        <Menu n="menu" label="More">
          {phase === 'build' && <>{m !== 'survival' && <><Item n="scroll" go={() => set({ dialog: 'drafts' })}>Drafts</Item><Item n="undo" go={reset}>Back to the starter</Item></>}<Item n="erase" go={clearYard}>{m === 'survival' ? 'Sell everything' : 'Clear the yard'}</Item><Item n="lower" go={exportJson}>Export</Item><Item n="raise" go={() => file.current?.click()}>Import</Item>{last && <Item n="play" go={() => watch(last)}>Watch the last run</Item>}<hr /></>}
          {phase === 'build' && <Item n="eye" go={() => openGuide()}>Field guide</Item>}<Item n="gear" go={() => set({ dialog: 'settings' })}>Settings</Item><Item n="people" go={() => set({ dialog: 'help' })}>How to play</Item>{phase !== 'build' && <Item n="home" go={() => leave('title')}>Leave to the title</Item>}{!storageOk && <p className="warn">This browser is not saving your castles. Export to keep one.</p>}
        </Menu>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Import design file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void importFile(f); }} />
      </div>
    </header>
  );
}
function keys(e: KeyboardEvent) {
  const el = e.target as HTMLElement, g = useGame.getState(), mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(); if (g.screen !== 'play' || g.dialog || el.matches('input:not([type=range],[type=checkbox]),select,textarea')) return;
  if (mod && k === 'z') { if (g.phase === 'build') { e.preventDefault(); if (e.shiftKey) g.redo(); else g.undo(); } return; } if (mod || e.altKey) return;
  if (e.code === 'Space') { if (g.leaving || el.closest('.ending, summary, .menu')) return; e.preventDefault(); if (e.repeat) return; if (g.phase === 'build') g.start(); else toggle(); return; }
  if (g.phase === 'build') {
    if (nudgeKey(e)) return;
    const t = (Object.keys(KEYED) as Tool[]).find(x => KEYED[x] === e.key); if (t) { if (allowed(t, g.scenario())) pickTool(t); return; }
    if (k === 'r') turn(); else if (k === 'e') raise(0.25); else if (k === 'q') raise(-0.25); else if (k === 't') tilt(e.shiftKey ? -15 : 15); else if (k === 'c') duplicate(); else if (k === 'g') g.pref({ snap: !g.snap }); else if (k === 'delete' || k === 'backspace') remove(); else if (k === 'escape') g.set({ tool: 'select', sel: null }); return;
  }
  if (g.phase === 'run' && k >= '1' && k <= '5') return command(+k); if (k === 'escape' && g.aiming) return g.set({ aiming: false }); if (k === 'escape' && g.leaving) return g.set({ leaving: null, playing: true }); if (k === 'escape' && g.phase === 'run') return g.set({ playing: false }); if (k === 'b' || k === 'escape') g.leave('build'); else if (k === ',' || (e.key === 'ArrowLeft' && g.phase === 'review')) step(-1); else if (k === '.' || (e.key === 'ArrowRight' && g.phase === 'review')) step(1);
}
// Space belongs to the run, not to whichever button was pressed last
const space = (e: KeyboardEvent) => { const g = useGame.getState(), el = e.target as HTMLElement; if (e.code === 'Space' && g.screen === 'play' && !g.dialog && el.tagName === 'BUTTON' && !el.closest('.ending, .menu')) e.preventDefault(); };
export default function Game() {
  const { phase, screen, rec, loaded, boot, calm, big, panel } = usePick('phase', 'screen', 'rec', 'loaded', 'boot', 'calm', 'big', 'panel'), scenario = useScenario(), play = screen === 'play';
  useEffect(() => { void boot(); window.addEventListener('keydown', keys); window.addEventListener('keyup', space); const hide = () => { const g = useGame.getState(); if (document.hidden && g.phase === 'run' && g.playing && !new URLSearchParams(location.search).has('bench')) g.set({ playing: false }); }; document.addEventListener('visibilitychange', hide); return () => { window.removeEventListener('keydown', keys); window.removeEventListener('keyup', space); document.removeEventListener('visibilitychange', hide); }; }, [boot]);
  useEffect(() => { document.documentElement.dataset.calm = String(calm); document.documentElement.dataset.big = String(big); }, [calm, big]);
  if (!loaded) return <div className="loading">Opening the yard</div>;
  return (
    <main className="shell" data-screen={screen} data-phase={screen === 'guide' ? undefined : phase} data-panel={panel}>
      {play && <Top />}
      <div className="stage"><Scene scenario={phase === 'build' || !rec ? scenario : rec.scenario}><Sway /><Lookout /><GuideRig s={phase === 'build' || !rec ? scenario : rec.scenario} /></Scene>{play && <><Coach /><News />{phase === 'build' ? <Build /> : phase === 'run' ? <Run /> : null}{phase !== 'build' && <Picked />}<Ending /><Leaving /></>}</div>
      {play && phase === 'review' && <Review />}
      {play && (phase === 'build' ? <Dock /> : rec && <footer className="dock play"><Transport frames={phase === 'review'} /><Timeline r={rec} scrub={phase === 'review'} /></footer>)}
      {play && <Turned />}{screen === 'guide' ? <Guide /> : !play && <Menus />}<Dialogs /><Toast /><Bench />
    </main>
  );
}

'use client';
import { useEffect, useRef } from 'react';
import { SCENARIOS } from '../sim/scenarios.ts';
import { isBuilding, label } from '../sim/model.ts';
import { again, clearYard, command, copy, duplicate, exportJson, faster, importFile, lastUsed, leap, look, nextThreat, pickTool, raise, remove, reset, step, tilt, toggle, turn } from './actions.ts';
import { Bench } from './Bench.tsx';
import { mountMusic } from './music.ts';
import Scene from './Scene.tsx';
import { modeOf, open4work, saveNow, useGame } from './store.ts';
import { B, Check, Item, Menu, usePick, useScenario } from './ui/bits.tsx';
import { Build, Dock, KEYED, Purse, onBar, allowed } from './ui/Build.tsx';
import { Dialogs } from './ui/Dialogs.tsx';
import { Guide, GuideRig, canRead, openGuide } from './guide/open.tsx';
import { Coach, News, Toast, Turned } from './ui/Guide.tsx';
import { Picked, Review } from './ui/Review.tsx';
import { Lookout, Run, Status, Timeline, Transport } from './ui/Run.tsx';
import { Ending, Leaving } from './ui/Survival.tsx';
import { MODE, Menus, Sway, toMenu } from './ui/Title.tsx';
import type { Tool } from './editing.ts';
import { nudgeKey, underMouse } from './view/editor.tsx';
import { isPlacing } from './editing.ts';
import { LongDock, LongEnding, LongRun, LongStatus, onLongBar } from './ui/Long.tsx';

function Top() {
  const { phase, sid, past, future, undo, redo, leave, runs, watch, side, overlay, set, pref, home, storageOk, sound, sv, snap } = usePick('phase', 'sid', 'past', 'future', 'undo', 'redo', 'leave', 'runs', 'watch', 'side', 'overlay', 'set', 'pref', 'home', 'storageOk', 'sound', 'sv', 'snap'), file = useRef<HTMLInputElement>(null), m = modeOf(sid), name = m === 'challenge' ? SCENARIOS[sid].name : m === 'survival' && sv ? `Survival, wave ${phase === 'build' ? sv.wave : (sv.history.at(-1)?.wave ?? sv.wave)}` : MODE[m], last = runs.at(-1);
  return (
    <header className="top">
      {phase === 'build' || (m === 'long' && phase === 'run') ? <B n="home" label="Back to the menu" go={() => (m === 'long' ? leave('title') : toMenu(m === 'challenge' ? 'challenges' : 'title'))} /> : <B n="back" label={m === 'long' ? 'Leave this siege' : 'Back to building'} text={m === 'long' ? 'Leave' : 'Build'} k="B" go={() => leave('build')} />}
      {phase !== 'run' && <h1>{name}</h1>}{phase === 'build' ? <Purse /> : phase === 'run' ? (m === 'long' ? <LongStatus /> : <Status />) : null}
      <div className="right">
        {phase === 'build' && <><B n="undo" label="Undo" k="Ctrl Z" disabled={!past.length} go={undo} /><B n="redo" label="Redo" k="Ctrl Shift Z" disabled={!future.length} go={redo} /></>}
        {m === 'long' && phase === 'run' && <B n="undo" label="Take back what you just built" k="Ctrl Z" go={undo} />}
        <Menu n="eye" label="View"><Item n="home" k="H" go={() => set({ home: home + 1, cinema: false })}>Whole yard</Item><Item n="bell" k="J" go={() => look(useGame.getState().scenario().bell)}>The bell</Item><Check on={side} go={v => set({ side: v })}>Side view</Check>{phase !== 'build' && <Check on={overlay} go={v => pref({ overlay: v })}>Show the load on each piece</Check>}{(phase === 'build' || m === 'long') && <Check on={snap} go={v => pref({ snap: v })}>Snap pieces into line</Check>}<Check on={sound} go={v => pref({ sound: v })}>Sound</Check></Menu>
        <Menu n="menu" label="More">
          {phase === 'build' && <>{m !== 'survival' && <><Item n="scroll" go={() => set({ dialog: 'drafts' })}>Drafts</Item><Item n="undo" go={reset}>Back to the starter</Item></>}<Item n="erase" go={clearYard}>{m === 'survival' ? 'Sell everything' : 'Clear the yard'}</Item><Item n="lower" go={exportJson}>Export</Item><Item n="raise" go={() => file.current?.click()}>Import</Item>{last && <Item n="play" go={() => watch(last)}>Watch the last run</Item>}<hr /></>}
          {canRead() && <Item n="eye" go={() => openGuide()}>Field guide</Item>}<Item n="gear" go={() => set({ dialog: 'settings' })}>Settings</Item><Item n="people" go={() => set({ dialog: 'help' })}>How to play</Item><Item n="menu" k="?" go={() => set({ dialog: 'keys', ...(phase === 'run' ? { playing: false } : {}) })}>Shortcuts</Item>{phase !== 'build' && <Item n="home" go={() => leave('title')}>Leave to the title</Item>}{!storageOk && <p className="warn">This browser is not saving your castles. Export to keep one.</p>}
        </Menu>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Import design file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void importFile(f); }} />
      </div>
    </header>
  );
}
/** The building that Del was pressed on once. */
let sure: string | null = null;
/** The keys that put something in hand, the same in every yard. True when it was one of them. */
function inHand(e: KeyboardEvent) {
  const g = useGame.getState(), long = modeOf(g.sid) === 'long', bar = long ? onLongBar(g.ledger?.known ?? []) : onBar(g.scenario());
  if (e.key === 'Tab') { // only with a piece in hand: otherwise Tab belongs to whoever plays without a mouse
    if (!isPlacing(g.tool) || !bar.length) return false; e.preventDefault(); pickTool(bar[(Math.max(0, bar.indexOf(g.tool)) + (e.shiftKey ? -1 : 1) + bar.length) % bar.length]); return true;
  }
  if (e.key.toLowerCase() === 'v') { const id = underMouse(); if (id) copy(id); else g.say('Point at something to copy it.'); return true; }
  const t = e.key === '0' ? lastUsed() : e.key >= '7' && e.key <= '9' ? (Object.keys(KEYED) as Tool[]).find(x => KEYED[x] === e.key) : null;
  if (t && bar.includes(t)) pickTool(t); else if (t) g.say(long ? 'That has to be worked out in a workshop first.' : 'That is not allowed in this yard.'); return !!t;
}
function keys(e: KeyboardEvent) {
  const el = e.target as HTMLElement, g = useGame.getState(), mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (k === '?' && !mod && (!g.dialog || g.dialog === 'keys') && !el.matches('input:not([type=range],[type=checkbox]),select,textarea')) { e.preventDefault(); return g.set({ dialog: g.dialog ? null : 'keys', ...(g.phase === 'run' ? { playing: false } : {}) }); }
  if (g.screen !== 'play' || g.dialog || el.matches('input:not([type=range],[type=checkbox]),select,textarea')) return;
  if (mod && k === 'z') { if (open4work(g)) { e.preventDefault(); if (e.shiftKey) g.redo(); else g.undo(); } return; } if (mod || e.altKey) return;
  if (e.code === 'Space') { if (g.leaving || el.closest('.ending, summary, .menu')) return; e.preventDefault(); if (e.repeat) return; if (g.phase === 'build') g.start(); else toggle(); return; }
  if (k === 'j') return look(g.scenario().bell);
  if (g.phase !== 'build') { if (k === 'x') return nextThreat(); if (k === '-' || k === '_') return faster(-1); if (k === '=' || k === '+') return faster(1); }
  if (g.phase === 'review') { if (k === '[') return leap(-1); if (k === ']') return leap(1); if (k === 'n' && !e.repeat && !['survival', 'long'].includes(modeOf(g.sid))) return again(); }
  if (g.phase === 'build') {
    if (nudgeKey(e) || inHand(e)) return;
    const t = (Object.keys(KEYED) as Tool[]).find(x => KEYED[x] === e.key); if (t) { if (allowed(t, g.scenario())) pickTool(t); return; }
    if (k === 'r') turn(); else if (k === 'e') raise(0.25); else if (k === 'z') raise(-0.25); else if (k === 't') tilt(e.shiftKey ? -15 : 15); else if (k === 'c') duplicate(); else if (k === 'g') g.pref({ snap: !g.snap }); else if (k === 'delete' || k === 'backspace') remove(); else if (k === 'q' || k === 'escape') g.set({ tool: 'select', sel: null }); return;
  }
  if (g.phase === 'run' && open4work(g)) { // the Long Siege: the same keys as building, and the numbers give orders
    if ((isPlacing(g.tool) && nudgeKey(e)) || inHand(e)) return;
    if (k === 'r') return turn(); if (k === 'e') return raise(0.25); if (k === 'z') return raise(-0.25); if (k === 'q') return g.set({ tool: 'select', sel: null }); if (k === 't') return tilt(e.shiftKey ? -15 : 15); if (k === 'c') return duplicate(); if (k === 'g') return g.pref({ snap: !g.snap }); if (k === 'i') return g.set({ ideas: !g.ideas }); if (k === 'delete' || k === 'backspace') { // there is no undo for an old building, so one stray key must not cost a house
      if (e.repeat) return;
      if (g.sel && isBuilding(g.sel.split('-')[0]) && sure !== g.sel) { sure = g.sel; return g.say(`Press ${e.key === 'Backspace' ? 'Backspace' : 'Del'} again to take ${label(g.sel)} down.`); }
      sure = null; return remove();
    }
    sure = null; if (k === 'b') return;
    if (k === 'escape') { if (g.ideas) return g.set({ ideas: false }); if (g.tool !== 'select' || g.sel) return g.set({ tool: 'select', sel: null }); }
  }
  if (g.phase === 'run' && k >= '1' && k <= '5') return command(+k); if (k === 'escape' && g.aiming) return g.set({ aiming: false }); if (k === 'escape' && g.leaving) return g.set({ leaving: null, playing: true }); if (k === 'escape' && g.phase === 'run') return g.set({ playing: false }); if (k === 'b' || k === 'escape') g.leave('build'); else if (k === ',' || (e.key === 'ArrowLeft' && g.phase === 'review')) step(-1); else if (k === '.' || (e.key === 'ArrowRight' && g.phase === 'review')) step(1);
}
// Space belongs to the run, not to whichever button was pressed last
const space = (e: KeyboardEvent) => { const g = useGame.getState(), el = e.target as HTMLElement; if (e.code === 'Space' && g.screen === 'play' && !g.dialog && el.tagName === 'BUTTON' && !el.closest('.ending, .menu')) e.preventDefault(); };
export default function Game() {
  const { phase, screen, rec, loaded, boot, calm, big, panel, sid } = usePick('phase', 'screen', 'rec', 'loaded', 'boot', 'calm', 'big', 'panel', 'sid'), long = modeOf(sid) === 'long', scenario = useScenario(), play = screen === 'play';
  useEffect(() => { void boot(); window.addEventListener('keydown', keys); window.addEventListener('keyup', space); const hide = () => { const g = useGame.getState(); if (document.hidden) saveNow(); if (document.hidden && g.phase === 'run' && g.playing && !new URLSearchParams(location.search).has('bench')) g.set({ playing: false }); }; document.addEventListener('visibilitychange', hide); return () => { window.removeEventListener('keydown', keys); window.removeEventListener('keyup', space); document.removeEventListener('visibilitychange', hide); }; }, [boot]);
  useEffect(() => { document.documentElement.dataset.calm = String(calm); document.documentElement.dataset.big = String(big); }, [calm, big]);
  useEffect(() => { if (loaded) return mountMusic(); }, [loaded]);
  if (!loaded) return <div className="loading">Opening the yard</div>;
  return (
    <main className="shell" data-screen={screen} data-phase={screen === 'guide' ? undefined : phase} data-panel={panel} data-mode={modeOf(sid)}>
      {play && <Top />}
      <div className="stage"><Scene scenario={phase === 'build' || !rec ? scenario : rec.scenario}><Sway /><Lookout /><GuideRig s={phase === 'build' || !rec ? scenario : rec.scenario} /></Scene>{play && <><Coach /><News />{phase === 'build' ? <Build /> : phase === 'run' ? <Run /> : null}{phase === 'run' && long ? <LongRun /> : phase !== 'build' && <Picked />}{long ? <LongEnding /> : <Ending />}<Leaving /></>}</div>
      {play && phase === 'review' && <Review />}
      {play && (phase === 'build' ? !long && <Dock /> : long && phase === 'run' ? <LongDock /> : rec && <footer className="dock play"><Transport frames={phase === 'review'} /><Timeline r={rec} scrub={phase === 'review'} /></footer>)}
      {play && <Turned />}{screen === 'guide' ? <Guide /> : !play && <Menus />}<Dialogs /><Toast /><Bench />
    </main>
  );
}

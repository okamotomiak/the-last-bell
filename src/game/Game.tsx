'use client';
import { Minimap } from './ui/Minimap.tsx';
import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { toRoad } from './campaign/navigation.ts';
import { waveLock } from '../sim/unlocks.ts';
import { SCENARIOS } from '../sim/scenarios.ts';
import { isBuilding, label } from '../sim/model.ts';
import { linked } from './share.ts';
import { clearYard, command, copy, copyLink, duplicate, exportJson, faster, followOn, hop, importFile, lastUsed, leap, look, nextThreat, pickTool, raise, remove, reset, regroup, shoot, rush, step, tilt, toggle, turn } from './actions.ts';
import { Bench } from './Bench.tsx';
import { mountMusic } from './music.ts';
import { SuspensionView } from './view/SuspensionView.tsx';
import { useDesign } from './designMode.ts';
const TrapDesigner=dynamic(()=>import('./ui/TrapDesigner.tsx'),{ssr:false,loading:()=><div className="bench-loading" role="status">Opening the workshop…</div>});
import { RopeWorkshop } from './ui/RopeWorkshop.tsx';
import { RiggingView } from './view/Rigging.tsx';
import { LoadKey } from './ui/Ropes.tsx';
import Scene from './Scene.tsx';
import { useBrush, closeBrush, undoStroke } from './rebuildBrush.ts';
import { BrushPanel } from './ui/BrushPanel.tsx';
import { camOf, coarse, modeOf, open4work, saveNow, noteOpen, useGame } from './store.ts';
import { Grips, Swing } from './ui/Touch.tsx';
import { usePhone, B, Check, Item, Menu, usePick, useScenario } from './ui/bits.tsx';
import { Build, Dock, Purse, allowed } from './ui/Build.tsx';
import { Dialogs } from './ui/Dialogs.tsx';
import { GroundBar } from './ui/Ground.tsx';
import { groundKey } from './view/ground-input.ts';
import { Guide, GuideRig, canRead, openGuide } from './guide/open.tsx';
import { Coach, News, Said, Toast, Turned } from './ui/Guide.tsx';
import { Taunting } from './ui/Taunt.tsx';
import { Picked, Review } from './ui/Review.tsx';
import { Lookout, Run, Status, Timeline, Transport } from './ui/Run.tsx';
import { Ending, Leaving } from './ui/Survival.tsx';
import { MODE, Menus, Sway, toMenu } from './ui/Title.tsx';
import type { Tool } from './editing.ts';
import { meaning, nameOf, onControl, shown, typing, type Where } from './keys.ts';
import { chooseBand, nextShape, numberBand, regroupSoldiers, wheelAbout } from './bands.ts';
import { canMove, charge, placing, squadOf, hurry, stay } from './squad.ts';
import { cancelPending, nudgeKey, underMouse } from './view/editor.tsx';
import { Floors } from './ui/Floors.tsx';
import { nextFloor } from './floors.ts';
import { CameraBar, useCam } from './ui/Camera.tsx';
import { Choose } from './ui/Choose.tsx';
import { LongDock, LongEnding, LongRun, LongStatus, onLongBar } from './ui/Long.tsx';

const Campaign = dynamic(()=>import('./campaign/Campaign'),{ssr:false,loading:()=> <div className="loading">Opening Edrun…</div>});
function Top() {
  const { phase, sid, past, future, undo, redo, leave, runs, watch, side, overlay, set, pref, home, storageOk, sound, sv, snap, clearMap } = usePick('phase', 'sid', 'past', 'future', 'undo', 'redo', 'leave', 'runs', 'watch', 'side', 'overlay', 'set', 'pref', 'home', 'storageOk', 'sound', 'sv', 'snap', 'clearMap'), file = useRef<HTMLInputElement>(null), m = modeOf(sid), name = m === 'challenge' ? SCENARIOS[sid].name : m === 'survival' && sv ? `Survival, wave ${phase === 'build' ? sv.wave : (sv.history.at(-1)?.wave ?? sv.wave)}` : MODE[m], last = runs.at(-1);
  const campaign=SCENARIOS[sid]?.convoy;
  const paths = useGame(g => g.raidPaths);
  const canPreview = useGame(g => open4work(g) && !g.ledger?.fighting);
  function preview(on: boolean) {
    set({ raidPaths: on });
    if (on) useGame.getState().say('Likely infantry paths · Red X means blocked · Green ring means crawl');
  }
  return (
    <header className="top">
      {phase === 'build' || (m === 'long' && phase === 'run') ? <B n={campaign ? "map" : "home"} text={campaign ? "Map" : undefined} label={campaign?"Back to campaign map":"Back to the menu"} go={() => (campaign?toRoad():m === 'long' ? leave('title') : toMenu(m === 'challenge' ? 'challenges' : 'title'))} /> : <B n="back" label={m === 'long' ? 'Leave this siege' : 'Back to building'} text={m === 'long' ? 'Leave' : 'Build'} k="rebuild" go={() => leave('build')} />}
      {phase !== 'run' && <h1>{name}</h1>}{phase === 'build' ? <Purse /> : phase === 'run' ? (m === 'long' ? <LongStatus /> : <Status />) : null}
      <div className="right">
        {phase === 'build' && <><B n="undo" label="Undo" text="Undo" className="history" k="Ctrl Z" disabled={!past.length} go={undo} /><B n="redo" label="Redo" text="Redo" className="history" k="Ctrl Shift Z" disabled={!future.length} go={redo} /><B n="stress" label="Structural stress" text="Stress" className="history" k="stress" on={overlay} go={() => pref({ overlay: !overlay })} /></>}
        {m === 'long' && phase === 'run' && <B n="undo" label="Take back what you just built" k="Ctrl Z" go={undo} />}
        {canPreview && <B n="paths" label="Preview likely raider paths" text="Paths" className="history" on={paths} go={() => preview(!paths)} />}
        <Menu n="eye" label="View">{canPreview && <Check on={paths} go={preview}>Raider paths</Check>}<Item n="fit" k="yard" go={() => set({ home: home + 1, cinema: false, cam: 'free', reel: null })}>Whole yard</Item>{coarse() && <Swing />}<Item n="bell" k="bell" go={() => look(useGame.getState().scenario().bell)}>The bell</Item><Check on={side} go={v => set({ side: v })}>Side view</Check><Floors />{phase !== 'build' && <><Item n="film" k="movie" go={() => shoot('movie')}>Movie camera</Item><Item n="people" k="follow" go={() => shoot('follow')}>Follow one soldier</Item><Item n="eye" go={() => shoot('eyes')}>First person</Item></>}<Check on={overlay} go={v => pref({ overlay: v })}>Structural stress</Check>{(phase === 'build' || m === 'long') && <Check on={snap} go={v => pref({ snap: v })}>Snap pieces into line</Check>}<Check on={sound} go={v => pref({ sound: v })}>Sound</Check><hr /><Choose /></Menu>
        <button type="button" className="btn help" aria-label="Keys and help" title="Keys and help (?)" onClick={() => set({ dialog: 'keys', ...(phase === 'run' ? { playing: false } : {}) })}>?</button>
        <Menu n="menu" label="More">
          {campaign && <Item n="map" go={()=>toRoad()}>Campaign map</Item>}{phase === 'build' && <>{m !== 'survival' && <><Item n="drafts" go={() => set({ dialog: 'drafts' })}>{m === 'challenge' ? 'Drafts' : 'Saved maps'}</Item><Item n="undo" go={reset}>Back to the starter</Item></>}<Item n="erase" go={clearYard}>{m === 'survival' ? 'Sell everything' : m === 'challenge' ? 'Clear the yard' : 'Clear my castle only'}</Item>{(m === 'sandbox' || m === 'simulator') && <Item n="erase" go={clearMap}>Clear the whole map</Item>}{m !== 'survival' && <Item n="next" go={() => void copyLink()}>Copy a link to this castle</Item>}<Item n="lower" go={exportJson}>Export</Item><Item n="raise" go={() => file.current?.click()}>Import</Item>{last && <Item n="play" go={() => watch(last)}>Watch the last run</Item>}<hr /></>}
          {canRead() && <Item n="book" go={() => openGuide()}>Field guide</Item>}<Item n="gear" go={() => set({ dialog: 'settings' })}>Settings</Item><Item n="scroll" go={() => set({ dialog: 'help' })}>How to play</Item><Item n="keys" k="?" go={() => set({ dialog: 'keys', ...(phase === 'run' ? { playing: false } : {}) })}>Shortcuts</Item>{phase !== 'build' && <Item n="home" go={() => leave('title')}>Leave to the title</Item>}{!storageOk && <p className="warn">This browser is not saving your castles. Export to keep one.</p>}
        </Menu>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Import design file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void importFile(f); }} />
      </div>
    </header>
  );
}
/** The building that Del was pressed on once. */
let sure: string | null = null;
const here = (g: ReturnType<typeof useGame.getState>): Where => (g.phase === 'build' ? 'build' : g.phase === 'review' ? 'replay' : open4work(g) ? 'long' : 'siege');
/** Takes a piece or a person in hand, or says why not. */
function take(t: Tool | null) {
  const g = useGame.getState(), long = modeOf(g.sid) === 'long'; if (!t) return g.say('You have not used a piece yet.');
  const locked = g.sid === 'survival' && g.sv && waveLock(t,g.sv.wave);
  if (locked) return g.say(locked);
  if (long ? onLongBar(g.ledger?.known ?? []).includes(t) : allowed(t, g.scenario())) return pickTool(t); g.say(long ? 'That has to be worked out in a workshop first.' : 'That is not allowed in this yard.');
}
/** Closes one thing, the top one. It never leaves a siege or a replay. */
function escape() {
  const g = useGame.getState(); if (g.ground) return g.groundDone(); if (g.leaving) return g.stay(); if (g.ending) return g.set({ ending: null }); if (g.ideas) return g.set({ ideas: false }); if (g.aiming || g.charging || g.placing) return g.set({ aiming: false, charging: false, placing: false });
  if (camOf(g) !== 'free') return shoot('free'); if (cancelPending()) return; if (g.tool !== 'select' || g.sel) return g.set({ tool: 'select', sel: null, isolate: false }); if (g.phase === 'run' && g.playing) g.set({ playing: false });
}
const order = (n: number) => { const g = useGame.getState(); if (g.tool === 'select') command(n); else g.say('Put away what is in your hand first, then give orders.'); };
const DO: Record<string, (e: KeyboardEvent) => void> = {
  bell: () => look(useGame.getState().scenario().bell), last: () => take(lastUsed()), turn: e => turn(e.shiftKey ? -45 : 45), raise: e => raise(e.shiftKey ? 0.05 : 0.25), lower: e => raise(e.shiftKey ? -0.05 : -0.25), tilt: e => tilt(e.shiftKey ? -15 : 15),
  floor: () => { const g = useGame.getState(); g.set({ up: nextFloor(g.bp, g.up) }); }, snap: () => { const g = useGame.getState(); g.pref({ snap: !g.snap }); }, stress: () => { const g = useGame.getState(); g.pref({ overlay: !g.overlay }); }, copy: duplicate, pick: () => { const id = underMouse(); if (id) copy(id); else useGame.getState().say('Point at something to copy it.'); }, away: () => useGame.getState().set({ tool: 'select', sel: null, isolate: false }),
  remove: e => { // only what is seen to be selected, and never while a button has the keyboard
    const g = useGame.getState(); if (g.tool !== 'select' || !g.sel || onControl(e.target as HTMLElement)) return;
    if (g.phase === 'run' && isBuilding(g.sel.split('-')[0]) && sure !== g.sel) { sure = g.sel; return g.say(`Press ${shown(nameOf(e))} again to take ${label(g.sel)} down.`); } sure = null; remove(); // there is no undo for an old building
  },
  keg: placing, group: regroup, band: regroupSoldiers, charge, run: hurry, stop: () => stay(), stay: () => stay(true), shape: e => (e.shiftKey ? wheelAbout(Math.PI / 4) : nextShape()), ideas: () => { const g = useGame.getState(); g.set({ ideas: !g.ideas }); }, threat: nextThreat, slower: () => faster(-1), faster: () => faster(1), rush, movie: () => shoot('movie'), follow: followOn, hop: e => hop(e.shiftKey), rebuild: () => useGame.getState().leave('build'),
  frameback: () => step(-1), framenext: () => step(1), eventback: () => leap(-1), eventnext: () => leap(1), again: () => document.querySelector<HTMLElement>('[data-again]')?.click(), // only while that button is there
};
for (let n = 1; n <= 8; n++) DO[`order${n}`] = () => order(n);
for (const t of ['select', 'post', 'beam', 'stone', 'fasten', 'erase', 'archer', 'guard', 'mason'] as Tool[]) DO[t] = () => take(t);
/** Keys that go on while they are held down. Everything else happens once. */
const HELD = new Set(['turn', 'raise', 'lower', 'tilt', 'frameback', 'framenext']);
function keys(e: KeyboardEvent) {
  if (useBrush.getState().brush) {
    if (e.key === 'Escape') closeBrush();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undoStroke(); }
    return;
  }
  if(useDesign.getState().request)return;
  const el = e.target as HTMLElement, g = useGame.getState(), alt = e.altKey && !e.getModifierState('AltGraph'), mod = (e.metaKey || e.ctrlKey) && !e.getModifierState('AltGraph'), k = e.key.toLowerCase();
  if (g.filming && k !== 'escape') return; // a film in the making is only ever called off
  if (e.defaultPrevented || e.isComposing || k === 'tab' || (k !== 'escape' && onControl(el))) return;
  if (k === '?' && !mod && !alt && g.single && !g.leaving && (!g.dialog || g.dialog === 'keys') && !typing(el)) { e.preventDefault(); return g.set({ dialog: g.dialog ? null : 'keys', ...(g.phase === 'run' ? { playing: false } : {}) }); }
  if (g.screen !== 'play' || g.dialog || typing(el) || alt) return;
  const digit = g.phase === 'run' && g.single && canMove(g) ? +(/^Digit([1-9])$/.exec(e.code)?.[1] ?? 0) : 0;
  if (digit && e.ctrlKey && !e.metaKey && !g.leaving && !g.ending) { e.preventDefault(); if (!e.repeat) numberBand(digit); return; }
  if (mod) { if (g.ground || g.leaving || g.ending || !open4work(g) || !(k === 'z' || (k === 'y' && e.ctrlKey))) return; e.preventDefault(); if (k === 'y' || e.shiftKey) g.redo(); else g.undo(); return; }
  if (k === 'escape') { if (!e.repeat) escape(); return; } if (g.leaving || g.ending || el.closest('.menu[open]')) return;
  if (e.code === 'Space') { // on a button it presses that button. In the yard it pauses a siege, and never starts one
    if (el.closest('button, summary, a, input')) return; e.preventDefault(); if (e.repeat) return; if (g.phase === 'build') g.say('Press the start button when you are ready.'); else toggle(); return;
  }
  if (g.ground) { if (groundKey(e, meaning(e, here(g), g.own, g.single))) e.preventDefault(); return; }
  if (nudgeKey(e)) return; if (g.phase === 'review' && (k === 'arrowleft' || k === 'arrowright') && !el.matches('input')) return step(k === 'arrowleft' ? -1 : 1);
  // numbers alone are groups. With Shift they do what the list of keys says
  if (digit && !e.shiftKey) { e.preventDefault(); if (!e.repeat) { if (g.tool !== 'select') g.set({ tool: 'select' }); chooseBand(digit); } return; }
  const id = (g.phase === 'run' && g.tool === 'select' && squadOf(g).length ? meaning(e, 'squad', g.own, g.single) : undefined) ?? meaning(e, here(g), g.own, g.single); if (id !== 'remove') sure = null; if (!id || !DO[id] || (e.repeat && !HELD.has(id))) return; if (e.key.startsWith('Page')) e.preventDefault(); DO[id](e);
}
/** A button pressed with the mouse gives the keyboard back, so the next Space pauses the siege and does not press it again. */
const letGo = (e: MouseEvent) => { const el = document.activeElement; if (e.detail > 0 && el instanceof HTMLElement && el.matches('button, summary') && !el.closest('dialog')) el.blur(); };
export default function Game() {
  const tight = usePhone();
  const { entering, phase, screen, rec, loaded, boot, calm, big, panel, sid, ground } = usePick('entering', 'phase', 'screen', 'rec', 'loaded', 'boot', 'calm', 'big', 'panel', 'sid', 'ground'), long = modeOf(sid) === 'long', cam = useCam(), filming = useGame(g => g.filming), scenario = useScenario(), play = screen === 'play';
  useEffect(() => { void boot(); window.addEventListener('hashchange', () => linked() && location.reload()); window.addEventListener('keydown', keys); window.addEventListener('click', letGo, true); const hide = () => { const g = useGame.getState(); if (document.hidden) { saveNow(); noteOpen(); } if (document.hidden && g.phase === 'run' && g.playing && !new URLSearchParams(location.search).has('bench')) g.set({ playing: false }); }; document.addEventListener('visibilitychange', hide); return () => { window.removeEventListener('keydown', keys); window.removeEventListener('click', letGo, true); document.removeEventListener('visibilitychange', hide); }; }, [boot]);
  useEffect(() => { document.documentElement.dataset.calm = String(calm); document.documentElement.dataset.big = String(big); }, [calm, big]);
  useEffect(() => { if (loaded) return mountMusic(); }, [loaded]);
  const brushing = useBrush(b => !!b.brush);
  const design=useDesign(g=>g.request);
  if(design)return <TrapDesigner request={design}/>;
  if (!loaded) return <div className="loading">Opening the yard</div>;
  return (
    <main className="shell" data-hosted={location.hostname.endsWith('.sites.unification.org')} data-screen={screen} data-phase={screen === 'guide' ? undefined : phase} data-panel={panel} data-cam={cam} data-filming={filming} data-mode={modeOf(sid)} data-phone={tight}>
      {play && (brushing ? <BrushPanel /> : <Top />)}
      {screen==='campaign'?<Campaign/>:<div className="stage"><Scene scenario={phase === 'build' || !rec ? scenario : rec.scenario}><Sway />{!brushing && (play || screen === 'guide') && <><RiggingView /><SuspensionView /></>}<Lookout /><GuideRig s={phase === 'build' || !rec ? scenario : rec.scenario} /></Scene>{play && !brushing && <><Coach /><News /><LoadKey />{phase === 'build' ? <Build /> : phase === 'run' ? <Run /> : null}{phase === 'run' && long ? <LongRun /> : phase !== 'build' && <Picked />}{long ? <LongEnding /> : <Ending />}<Leaving /><RopeWorkshop /><CameraBar /><Minimap /><Grips /></>}</div>}
      {play && phase === 'review' && <Review />}
      {play && !brushing && (phase === 'build' ? !long && (ground ? <GroundBar /> : <Dock />) : long && phase === 'run' ? <LongDock /> : rec && <footer className="dock play"><Transport frames={phase === 'review'} /><Timeline r={rec} scrub={phase === 'review'} /></footer>)}
      {play && <Turned />}{screen === 'guide' ? <Guide /> : !play && screen!=='campaign' && <Menus />}<Dialogs />{play && <Said />}{play && <Taunting />}{entering !== null && <div className="entering" role="status"><div className="vellum"><b>{entering}</b><span>Preparing the yard</span></div></div>}<Toast /><Bench />
    </main>
  );
}

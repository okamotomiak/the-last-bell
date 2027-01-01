'use client';
import { Players } from './Players.tsx';
import { storage } from '../storage.ts';
import { preload } from '../sound.ts';
import { openDesigner } from '../designMode.ts';
import { exportPlays } from '../actions.ts';
import { useState } from 'react';
import { canRead, openGuide } from '../guide/open.tsx';
import { useGame, coarse, modeOf, presetOf } from '../store.ts';
import { PRESETS, SETTINGS, type Step } from '../graphics.ts';
import { headcount, locationName } from '../siege.ts';
import { B, Check, Dialog, Seg, Slide, usePick } from './bits.tsx';
import { Icon } from './icons.tsx';
import { choices, defaults, switchTrial, trialCode } from '../trials.ts';
import { PlanShelf } from './PlanShelf.tsx';
import { Shortcuts } from './Shortcuts.tsx';

function Trials() {
  const [code, update] = useState(trialCode);
  return <details><summary>Compare treatments · {code}</summary>
    {choices.map((name, i) => <div className="row" key={name}><span>{name}</span>
      <Seg label={name} of={['A','B'].map(letter => [letter, letter + (defaults[i] === letter ? ' ★' : '')])}
        value={code[i]} go={v => { switchTrial(i, v); update(trialCode()); }} />
    </div>)}
  </details>;
}

const PRESET_NAMES = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' } as const;
/** One preset for everything, and each setting by itself for who wants it. */
function GraphicsRows() {
  const { quality, fine, auto, drop, pref, set } = usePick('quality', 'fine', 'auto', 'drop', 'pref', 'set'), base = PRESETS[presetOf({ quality, drop })], own = Object.keys(fine).length;
  return <>
    <div className="row wrap"><span>Graphics{own ? ' · with your own changes' : ''}</span><Seg label="Graphics" value={quality} of={(['low', 'medium', 'high', 'ultra'] as const).map(p => [p, PRESET_NAMES[p]] as const)} go={v => { set({ drop: 0 }); pref({ quality: v, fine: {} }); }} /></div>
    {drop > 0 && <p className="dim">Running at {PRESET_NAMES[presetOf({ quality, drop })]} now to keep the yard moving smoothly. Choose a setting to try again.</p>}
    <Check on={auto} go={v => { set({ drop: 0 }); pref({ auto: v }); }}>Lower graphics when the game slows down<small>Distant soldiers first. Your choice comes back on the next visit</small></Check>
    <details className="fold"><summary>Graphics, one by one</summary>
      {SETTINGS.map(({ key, name, steps, help }) => <div className="row wrap" key={key}><span title={help}>{name}</span><Seg label={name} value={fine[key] ?? base[key]} of={steps.map((n, i) => [i, n] as const)} go={v => { const next = { ...fine, [key]: v as Step }; if (v === base[key]) delete next[key]; pref({ fine: next }); }} /></div>)}
    </details>
  </>;
}
function Settings({ close }: { close: () => void }) {
  const { sound, music, voice, shake, calm, big, gore, reducedFX, lessons, minimap, edge, pauseOnBell, pref, wipe, storageOk, set } = usePick('sound', 'music', 'voice', 'shake', 'calm', 'big', 'gore', 'reducedFX', 'lessons', 'minimap', 'edge', 'pauseOnBell', 'pref', 'wipe', 'storageOk', 'set'), [sure, setSure] = useState(false);
  return (
    <Dialog title="Settings" close={close}>
      <Check on={sound} go={v => pref({ sound: v })}>Sound</Check>
      <Slide label="Music volume" value={music} min={0} max={100} step={5} unit="%" go={music => pref({ music })} help={sound ? 'Music by RandomMind · CC0' : 'Turn on Sound to hear music'} />
      <Slide label="Voices" value={voice} min={0} max={100} step={5} unit="%" go={voice => pref({ voice })} help={sound ? 'The captain and your soldiers. Lines also show as text.' : 'Turn on Sound to hear voices'} />
      <Check on={shake} go={v => pref({ shake: v })}>Camera shake</Check>
      <Check on={calm} go={v => pref({ calm: v })}>Reduced motion<small>Also follows your device setting</small></Check><Check on={big} go={v => pref({ big: v })}>Larger text</Check>
      <Check on={reducedFX} go={v => pref({ reducedFX: v })}>Reduced effects<small>Less smoke and debris. Burning pieces stay marked.</small></Check>
      {!coarse() && <><Check on={minimap} go={v => pref({ minimap: v })}>Map in battle<small>Click it to look there, right click to send soldiers. Needs a large window</small></Check>
      <Check on={edge} go={v => pref({ edge: v })}>Move the view at the edges<small>Hold the mouse at the edge of the window. Works best in full screen</small></Check></>}
      <Check on={pauseOnBell} go={v => pref({ pauseOnBell: v })}>Pause when a raider rings the bell<small>Stop the battle each time a raider starts ringing. Replays keep playing.</small></Check>
      <Check on={lessons} go={v => pref({ lessons: v })}>Campaign lessons<small>Short steps for what is new at each stop</small></Check>
      {process.env.NODE_ENV === 'development' && <Trials />}
      <Check on={gore} go={v => { pref({ gore: v }); if (v) preload(); }}>Blood and gore<small>Bleeding, crushed bodies, broken bones and severed limbs, with the sounds to match</small></Check>
      <GraphicsRows />
      <button type="button" className="item" onClick={() => { const g = useGame.getState(); g.relearn(); g.pref({ lessons: true }); set({ dialog: null }); g.say('Every campaign stop shows its steps and new enemies again.'); }}><Icon n="scroll" size={18} /><span>Show the campaign lessons again</span></button>
      <details className="fold"><summary>Credits</summary><p className="dim">Forest golem: “Ancient Forest Golem - Guardian of the Woods” by <a href="https://sketchfab.com/3d-models/ancient-forest-golem-guardian-of-the-woods-bad042da35f3454ea7e2f3666e389a9f" target="_blank" rel="noreferrer">LBruene on Sketchfab</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Adapted for this game with a new skeleton, animation, glowing runes and moss. The adaptation is shared under the same licence. No endorsement is implied. <a href="/actors/golem-credits.txt" target="_blank" rel="noreferrer">Full credit</a></p><p className="dim">Dornak: supplied by the project owner.</p><p className="dim">Zombie bear: model supplied by the project owner. Skeleton and movement made for this game.</p></details>
      {!storageOk && <p className="warn">Your castles are not being saved. Use Export to keep one.</p>}
      {storage.folder && <p className="dim">Your saves are files on this computer, in {storage.folder}</p>}
      <button type="button" className="item" onClick={() => void exportPlays()}><Icon n="scroll" size={18} /><span>Export play log<small>Every battle you fought, to help balance the game. It stays on this computer unless you share it</small></span></button>
      <hr />
      {sure ? <div role="alert"><p>This removes every castle, trap plan, star and score, and the play log, of the player you are now. Other players keep theirs. It cannot be undone.</p><div className="flex gap-2 mt-2"><button type="button" className="btn danger" onClick={() => void wipe()}>Clear everything</button><button type="button" className="btn" autoFocus onClick={() => setSure(false)}>Keep it</button></div></div> : <button type="button" className="item" onClick={() => setSure(true)}><Icon n="erase" size={18} /><span>Clear saved data</span></button>}
    </Dialog>
  );
}
/** Named copies of a yard. In the sandbox each one is the whole map: castle, soldiers, ground, army and weather. */
function Drafts({ close }: { close: () => void }) {
  const { drafts, keepDraft, openDraft, setDrafts, bp, sid, storageOk } = usePick('drafts', 'keepDraft', 'openDraft', 'setDrafts', 'bp', 'sid', 'storageOk'), map = modeOf(sid) !== 'challenge', word = map ? 'Map' : 'Draft', [sure, setSure] = useState<{ i: number; how: 'over' | 'drop' } | null>(null);
  const list = drafts.map((d, i) => ({ d, i })).filter(x => x.d).sort((a, b) => b.d.at - a.d.at), empty = !map && !bp.pieces.length && !bp.units.length;
  return (
    <Dialog title={map ? 'Saved maps' : 'Drafts'} close={close}><p className="dim">{map ? 'A saved map keeps your castle and soldiers, the ground, the enemy army and the weather.' : 'Keep a few versions of this yard and switch between them.'}</p>
      {!storageOk && <p className="warn">The game is not saving. Use Export in the menu to keep a map.</p>}
      <form className="save-map" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; keepDraft(drafts.length, String(new FormData(f).get('name'))); f.reset(); }}><input name="name" placeholder={`${word} ${drafts.length + 1}`} maxLength={40} aria-label={`Name for this ${word.toLowerCase()}`} /><button className="btn go" disabled={empty}>Save this {word.toLowerCase()}</button></form>
      {list.length ? <ol className="slots">{list.map(({ d, i }) => <li key={i}>
        <div className="about"><b>{d.name}</b><small>{map ? `${locationName(d.siege?.location ?? 'yard')} · ` : ''}{d.bp.pieces.length} pieces, {d.bp.units.length} defenders{d.siege ? `, ${headcount(d.siege)} attackers` : ''} · {new Date(d.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small></div>
        {sure?.i === i ? <div role="alert"><small>{sure.how === 'drop' ? `Delete ${d.name}? It cannot be undone.` : `Replace ${d.name} with the ${word.toLowerCase()} you have open?`}</small><button type="button" className="btn danger" onClick={() => { if (sure.how === 'drop') setDrafts(drafts.filter((_, j) => j !== i)); else keepDraft(i, d.name); setSure(null); }}>{sure.how === 'drop' ? 'Delete' : 'Replace'}</button><button type="button" className="btn" autoFocus onClick={() => setSure(null)}>Cancel</button></div>
          : <div><button type="button" className="btn go" aria-label={`Load ${d.name}`} onClick={() => { openDraft(i); close(); }}>Load</button><button type="button" className="btn" disabled={empty} onClick={() => setSure({ i, how: 'over' })}>Save over</button><B n="erase" className="delete-draft" label={`Delete ${d.name}`} go={() => setSure({ i, how: 'drop' })} /></div>}
      </li>)}</ol> : <p>Nothing saved yet.</p>}
    </Dialog>
  );
}
function LearnTraps() {
  const ok=useGame(g=>g.phase==='build'&&!g.ground&&!g.arrival&&(g.screen==='play'||g.screen==='title'));
  return ok ? <button type="button" className="item" onClick={() => openDesigner({lesson:true})}><img src="/ui/build/rope.webp" alt="" width={23} height={23}/><span>Trap lessons · Practice without changing your yard</span></button> : null;
}
function Help({ close }: { close: () => void }) {
  const touch = matchMedia('(pointer: coarse)').matches;
  return (
    <Dialog title="How to play" close={close}><LearnTraps />
      <p>New here? The <b>Campaign</b> teaches everything one step at a time, starting with your first wall.</p>
      <p><b>Build</b> a castle around the bell. <b>Start the siege</b> and give orders while it runs. Then see <b>why it fell</b>, change one thing, and try again.</p>
      <p>Raiders take the bell by ringing it. The more who pull together, the faster it falls. Weight, rope, iron and mortar hold your walls up, and nothing else does.</p>
      {touch ? <ul className="dim list"><li>One finger slides the view. Two fingers slide it, pinch to zoom and twist to turn. Two fingers up or down together tilt it.</li><li>Choose a piece and it waits in the middle of the view. Tap the ground to set it somewhere else, or drag the round grip under it. The dashed grip draws out a row. Then press Place.</li><li>Pieces line up with each other by themselves. The magnet turns that off.</li><li>Tap a piece to select it. Hold it and drag to carry it. The arrow buttons move a waiting piece in small steps.</li><li>In a siege, tap a soldier or their card at the bottom, then the ground to send them, or a raider to attack. Tap the spot twice and they run. Tap more cards to add them, or hold the ground and drag a box.</li><li>Hold on anybody to see how they are. The siege slows down while you choose.</li></ul> : <ul className="dim list"><li>Click to place one, drag to place a row. Pieces line up with each other by themselves, and G turns that off.</li><li>Select a piece and use the arrow keys to move it, with Shift for small steps. Shift and scroll, or Page Up and Page Down, raise and lower it.</li><li>Drag empty ground to turn the view, right drag to move it, scroll to zoom.</li><li>Where you can send soldiers, drag a box or click to select them. Right click sends them, and on a raider they attack. Double right click makes them run. The middle button, or Alt and drag, turns the view.</li></ul>}
      <p>{touch ? 'Tap' : 'Click'} someone during a siege to see their wounds and moodlets. A bad leg slows them down, and a bad arm slows their blows. Scared fighters hesitate and miss more often. A captain can inspire nearby raiders to attack faster and aim better. In Survival your people keep their wounds until you pay to heal them.</p>
      <p>In <b>the Long Siege</b> you run a village while the waves keep coming. Villagers work your farms, woodcutters and stone yards, food and houses bring more people, a barracks turns them into soldiers, and a workshop finds ideas that unlock new pieces, traps and soldiers. Raiders burn and wreck what they reach. Pause to think, and leave whenever you like: it saves itself.</p>
      {canRead() && <button type="button" className="btn" onClick={() => openGuide()}><Icon n="book" size={18} /> Field guide: every piece, trap and raider</button>}
      <details open={!touch}><summary>Keyboard</summary><Shortcuts /></details>
    </Dialog>
  );
}
export function Dialogs() { const { dialog, set } = usePick('dialog', 'set'), close = () => set({ dialog: null }); return dialog === 'settings' ? <Settings close={close} /> : dialog === 'players' ? <Players close={close} /> : dialog === 'drafts' ? <Drafts close={close} /> : dialog === 'help' ? <Help close={close} /> : dialog === 'plans' ? <PlanShelf close={close} /> : dialog === 'keys' ? <Dialog title="Keyboard shortcuts" close={close}><LearnTraps /><Shortcuts /></Dialog> : null; }

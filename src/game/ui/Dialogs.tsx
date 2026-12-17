'use client';
import { useState } from 'react';
import { canRead, openGuide } from '../guide/open.tsx';
import { useGame } from '../store.ts';
import { B, Check, Dialog, Seg, Slide, usePick } from './bits.tsx';
import { Icon } from './icons.tsx';

function Settings({ close }: { close: () => void }) {
  const { sound, music, shake, quality, calm, big, gore, pref, wipe, storageOk, set } = usePick('sound', 'music', 'shake', 'quality', 'calm', 'big', 'gore', 'pref', 'wipe', 'storageOk', 'set'), [sure, setSure] = useState(false);
  return (
    <Dialog title="Settings" close={close}>
      <Check on={sound} go={v => pref({ sound: v })}>Sound</Check>
      <Slide label="Music volume" value={music} min={0} max={100} step={5} unit="%" go={music => pref({ music })} help={sound ? 'Music by RandomMind · CC0' : 'Turn on Sound to hear music'} />
      <Check on={shake} go={v => pref({ shake: v })}>Camera shake</Check>
      <Check on={calm} go={v => pref({ calm: v })}>Reduced motion<small>Also follows your device setting</small></Check><Check on={big} go={v => pref({ big: v })}>Larger text</Check>
      <Check on={gore} go={v => pref({ gore: v })}>Blood and gore<small>Bleeding wounds, blood on the ground, severed limbs</small></Check>
      <div className="row"><span>Detail</span><Seg label="Detail" value={quality} of={[['low', 'Faster'], ['high', 'Richer']]} go={v => pref({ quality: v })} /></div>
      <button type="button" className="item" onClick={() => { set({ coach: 0, dialog: null }); void useGame.getState().open('timber'); }}><Icon n="scroll" size={18} /><span>Show the tutorial again</span></button>
      {!storageOk && <p className="warn">This browser is not saving your castles. Use Export to keep one.</p>}
      <hr />
      {sure ? <div role="alert"><p>This removes every castle, draft, star and score on this device. It cannot be undone.</p><div className="flex gap-2 mt-2"><button type="button" className="btn danger" onClick={() => void wipe()}>Clear everything</button><button type="button" className="btn" autoFocus onClick={() => setSure(false)}>Keep it</button></div></div> : <button type="button" className="item" onClick={() => setSure(true)}><Icon n="erase" size={18} /><span>Clear saved data</span></button>}
    </Dialog>
  );
}
function Drafts({ close }: { close: () => void }) {
  const { drafts, keepDraft, openDraft, setDrafts, bp } = usePick('drafts', 'keepDraft', 'openDraft', 'setDrafts', 'bp'), slots = [...drafts, ...Array(Math.max(1, 3 - drafts.length)).fill(null)].slice(0, 12) as (typeof drafts[number] | null)[];
  return (
    <Dialog title="Drafts" close={close}><p className="dim">Keep a few versions of this yard and switch between them.</p>
      <ol className="slots">{slots.map((d, i) => <li key={i}>
        <form onSubmit={e => { e.preventDefault(); keepDraft(i, String(new FormData(e.currentTarget).get('name'))); }}><input name="name" key={d?.name} defaultValue={d?.name ?? ''} placeholder={`Draft ${i + 1}`} maxLength={40} aria-label={`Name of draft ${i + 1}`} /><button className="btn" disabled={!bp.pieces.length && !bp.units.length}>{d ? 'Save over' : 'Save here'}</button></form>
        {d && <div><small>{d.bp.pieces.length} pieces, {new Date(d.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small><button type="button" className="btn" onClick={() => { openDraft(i); close(); }}>Open</button><B n="erase" label={`Delete ${d.name}`} go={() => setDrafts(drafts.filter((_, j) => j !== i))} /></div>}
      </li>)}</ol>
    </Dialog>
  );
}
const KEYS: [string, string][] = [['Space', 'Start, play and pause'], ['B', 'Back to building'], ['Q', 'Put the piece away and let go of the selection'], ['Esc', 'The same, or pause a siege'], ['Arrows and Enter', 'Move the next piece and put it down, Shift for small steps'], ['Arrows', 'Move the selected piece 5 cm, with Shift 25 cm'], ['G', 'Snapping on and off'], ['1 2 3 4 5 6', 'Select, post, beam, stone, fasten, remove'], ['7 8 9', 'Archer, guard, mason'], ['0', 'The last piece you used'], ['Tab', 'With a piece in hand, the next one in the bar, with Shift the one before'], ['V', 'Copy what is under the mouse'], ['R', 'Turn'], ['E and Z', 'Raise and lower, in hand or selected'], ['T', 'Tilt, with Shift the other way'], ['C and Del', 'Duplicate and remove'], ['Ctrl or Cmd Z', 'Undo, with Shift redo'], [', and .', 'One frame back and forward'], ['[ and ]', 'Big event before and after, in a replay'], ['- and =', 'Slower and faster'], ['N', 'Try again with the same castle, after a siege'], ['X', 'Look at the next threat in a siege'], ['W A S D', 'Move the camera'], ['F, H and J', 'Look at the selection, the whole yard, the bell'], ['1 to 5 in a siege', 'Give the orders shown on the buttons'], ['I', 'Ideas, in the Long Siege'], ['?', 'This list']];
const Keys = () => <dl className="keys">{KEYS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl>;
function Help({ close }: { close: () => void }) {
  const touch = matchMedia('(pointer: coarse)').matches;
  return (
    <Dialog title="How to play" close={close}>
      <p><b>Build</b> a castle around the bell. <b>Start the siege</b> and give orders while it runs. Then see <b>why it fell</b>, change one thing, and try again.</p>
      <p>A raider who stands at the bell for a few seconds takes it. Weight, rope, iron and mortar hold your walls up, and nothing else does.</p>
      {touch ? <ul className="dim list"><li>Tap a piece below, then drag on the yard. Lift your finger and press Place.</li><li>Pieces line up with each other by themselves. The magnet turns that off.</li><li>Tap something to select it. Drag it, or use the Move buttons for small steps.</li><li>One finger on empty ground turns the view. Two fingers move and zoom.</li></ul> : <ul className="dim list"><li>Click to place one, drag to place a row. Pieces line up with each other by themselves, and G turns that off.</li><li>Select a piece and use the arrow keys to move it a little.</li><li>Drag empty ground to turn the view, right drag to move it, scroll to zoom.</li></ul>}
      <p>{touch ? 'Tap' : 'Click'} anyone during a siege to see their wounds and morale. A bad leg slows them down, and a bad arm slows their blows. In Survival your people keep their wounds until you pay to heal them.</p>
      <p>In <b>the Long Siege</b> you run a village while the waves keep coming. Villagers work your farms, woodcutters and stone yards, food and houses bring more people, and a workshop finds ideas that unlock new pieces, traps and soldiers. Raiders burn and wreck what they reach. Pause to think, and leave whenever you like: it saves itself.</p>
      {canRead() && <button type="button" className="btn" onClick={() => openGuide()}><Icon n="eye" size={18} /> Field guide: every piece, trap and raider</button>}
      <details open={!touch}><summary>Keyboard</summary><Keys /></details>
    </Dialog>
  );
}
export function Dialogs() { const { dialog, set } = usePick('dialog', 'set'), close = () => set({ dialog: null }); return dialog === 'settings' ? <Settings close={close} /> : dialog === 'drafts' ? <Drafts close={close} /> : dialog === 'help' ? <Help close={close} /> : dialog === 'keys' ? <Dialog title="Keyboard shortcuts" close={close}><Keys /></Dialog> : null; }

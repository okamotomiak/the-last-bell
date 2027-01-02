'use client';
// The title screen. The tower is drawn in view/bellTower.ts and every sign on it is a real button.
import './tower.css';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ACT, story } from '../../sim/campaign.ts';
import { CHALLENGES, SCENARIOS } from '../../sim/scenarios.ts';
import { toRoad } from '../campaign/navigation.ts';
import { openDesigner } from '../designMode.ts';
import { defenses } from '../campaign/journey.ts';
import { openGuide } from '../guide/open.tsx';
import { play } from '../sound.ts';
import { me, playAs, players, storage } from '../storage.ts';
import { modeOf, presetOf, useGame } from '../store.ts';
import { ahead, arrivals, roomy, saving } from '../arrivals.ts';
import { loadKit } from '../view/field-kit.ts';
import { loadSoil } from '../view/field.ts';
import { YARD } from '../view/expected.ts';
import { raiseTower, type Room, type TowerView } from '../view/bellTower.ts';
import { calm } from '../view/live.ts';
import { B, usePick } from './bits.tsx';
import { MODE } from './Title.tsx';

/** The room last gone into, so coming back starts at its window. */
let from: Room | null = null;
/** The animation room is a tool for whoever makes the game: its button shows on a copy that runs on their own machine, and elsewhere only the keys open it. */
const OWN = typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname), animations = () => { location.search = '?animations'; };

export function Tower() {
  const { sid, played, open, set, journey } = usePick('sid', 'played', 'open', 'set', 'journey'), wins = defenses(journey), all = story.length, mode = modeOf(sid);
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef<TowerView | null>(null), signs = useRef(new Map<Room, HTMLButtonElement>()), [stands, setStands] = useState(false), [leaving, setLeaving] = useState(false), [note, setNote] = useState(''), dragged = useRef(false);
  const dialog = useGame(s => s.dialog), [who, setWho] = useState('');
  useEffect(() => { void players().then(l => { const p = l.find(p => p.id === me); if (p) setWho(p.name); else if (storage.usable) void playAs(''); }); }, [dialog]); // read again after a new name
  useEffect(() => {
    try {
      view.current = raiseTower(canvas.current!, { wins, high: ['high', 'ultra'].includes(presetOf(useGame.getState())), calm, from, toll: loud => play('bell', loud, 0, 0.8), say: setNote, place: (r, x, y, w, h, squash, slope) => { const s = signs.current.get(r)?.style; if (s) { s.transform = `translate(${(x - w / 2).toFixed(1)}px, ${(y - h / 2).toFixed(1)}px) skewY(${Math.atan(slope).toFixed(4)}rad) scaleX(${squash.toFixed(4)})`; s.width = `${w.toFixed(1)}px`; s.height = `${h.toFixed(1)}px`; } } });
      setStands(true);
    } catch (e) { console.warn('Showing the menu without the tower', e); setStands(false); }
    return () => { view.current?.dispose(); view.current = null; };
  }, [wins]);
  useEffect(() => { // while somebody looks at the menu, a yard is got ready behind it (see Scene.tsx), or, with less memory, what every yard is made of is fetched and unpacked, one after the other
    let here = true; const soon = setTimeout(async () => { if (saving()) return; while (here && arrivals.busy) await new Promise(r => setTimeout(r, 200)); /* the tower's own things first */ if (!here) return; if (roomy()) { if (useGame.getState().behind === 'none') set({ behind: 'begun' }); return; } for (const job of [() => loadKit('yard'), () => loadKit('land'), () => loadSoil(), () => ahead(...YARD)]) if (here) await job()?.catch(() => { /* the yard asks again */ }); }, 2500); return () => { here = false; clearTimeout(soon); };
  }, []);
  useEffect(() => { // a room that would not open must not leave the menu faded out
    if (!leaving) return; const back = setTimeout(() => { setLeaving(false); view.current?.stay(); }, 4000); return () => clearTimeout(back);
  }, [leaving]);
  useEffect(() => { if (!note) return; const gone = setTimeout(() => setNote(''), 5000); return () => clearTimeout(gone); }, [note]);
  const act = journey.wins < ACT ? 'I' : journey.wins < 2 * ACT ? 'II' : 'III';
  const rooms: [Room, string, string, () => void][] = [
    // nothing to continue yet: a new player starts with the campaign, which teaches the game
    played ? ['bell', 'Continue', mode === 'challenge' ? SCENARIOS[sid].name : MODE[mode], () => void open(sid)] : ['bell', 'Begin the story', 'Learn the game as you go', () => toRoad()],
    ['campaign', 'Campaign', wins === all ? 'Campaign complete' : journey.begun.length ? `Act ${act} · ${wins} of ${all} held` : 'Act I · The Night of the Bell', () => toRoad()],
    ['challenges', 'Challenges', `${CHALLENGES.length} yards to hold`, () => set({ screen: 'challenges' })],
    ['survival', 'Survival', 'One castle, wave after wave', () => set({ screen: 'survival' })],
    ['long', 'The Long Siege', 'Run a village under siege', () => set({ screen: 'long' })],
    ['sandbox', 'Sandbox', 'Every piece, any siege', () => void open('sandbox')],
    ['simulator', 'Simulator', 'Compare rule changes', () => void open('simulator')],
    ['designer', 'Trap designer', 'Build a machine', () => openDesigner()],
    ['lessons', 'Trap lessons', 'Learn the parts', () => openDesigner({ lesson: true })],
  ];
  const enter = (r: Room, go: () => void) => { from = r; play('bell', 0.4, 0, 0.8); setLeaving(true); if (view.current) view.current.enter(r, go); else go(); };
  // a drag looks around or pulls the bell, and never presses the sign it started on
  const toy = () => view.current?.play, idle = (e: PointerEvent) => leaving || !e.isPrimary || !!(e.target as HTMLElement).closest('.tower-links');
  const down = (e: PointerEvent) => { dragged.current = false; if (!idle(e) && e.button === 0) toy()?.press(e.clientX, e.clientY, !!(e.target as HTMLElement).closest('.sign')); };
  const move = (e: PointerEvent<HTMLElement>) => {
    if (idle(e)) return; const el = e.currentTarget;
    if (toy()?.drag(e.clientX, e.clientY)) { dragged.current = true; el.dataset.hand = 'held'; if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId); }
    else if (!e.buttons) el.dataset.hand = (e.target as HTMLElement).closest('.sign') ? '' : toy()?.over(e.clientX, e.clientY) ?? 'look';
  };
  const up = (e: PointerEvent<HTMLElement>) => { toy()?.release(); e.currentTarget.dataset.hand = ''; };
  const step = (e: KeyboardEvent) => {
    if (e.shiftKey && e.altKey && e.code === 'KeyA') return animations();
    if (e.key.toLowerCase() === 'b' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return toy()?.ring();
    const way = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], i = rooms.findIndex(([r]) => signs.current.get(r) === document.activeElement);
    if (way && i >= 0) { e.preventDefault(); signs.current.get(rooms[(i + way + rooms.length) % rooms.length][0])?.focus(); }
  };
  return (
    <div className="tower" data-stands={stands} data-leaving={leaving} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => toy()?.drop()} onDoubleClick={() => toy()?.face()} onClickCapture={e => { if (dragged.current && e.detail) { e.stopPropagation(); e.preventDefault(); } dragged.current = false; }}>
      <canvas ref={canvas} aria-hidden />
      <div className="masthead"><img className="standard" src="/woodcuts/crest.webp" alt="" width={80} height={100} draggable={false} /><div><h1>The Last Bell</h1><p>Build a castle one log and stone at a time, then find out what breaks first.</p>{wins < all && <p className="works">{wins} of {all} courses laid<span>. Hold a campaign yard to raise the tower.</span></p>}{stands && <p className="nudge">Pull the bell. Drag to look around.</p>}</div></div>
      <p className="whisper" role="status">{note}</p>
      <nav className="floors" aria-label="Ways to play" onKeyDown={step}>
        {rooms.map(([r, name, text, go]) => <button type="button" key={r} className="sign" data-room={r} autoFocus={r === 'campaign'} ref={el => { if (el) signs.current.set(r, el); else signs.current.delete(r); }}
          onPointerEnter={() => view.current?.hover(r)} onPointerLeave={() => view.current?.hover(null)} onFocus={() => view.current?.hover(r)} onBlur={() => view.current?.hover(null)} onClick={() => enter(r, go)}><b>{name}</b><small>{text}</small></button>)}
      </nav>
      <div className="tower-links"><B n="people" className="who" label={`Player: ${who}. Change player`} text={who || 'Player'} go={() => set({ dialog: 'players' })} /><B n="gear" label="Settings" text="Settings" go={() => set({ dialog: 'settings' })} /><B n="scroll" label="How to play" text="How to play" go={() => set({ dialog: 'help' })} /><B n="book" label="Field guide" text="Field guide" go={() => openGuide()} />{OWN && <B n="eye" label="Animations: every unit, move by move" text="Animations" go={animations} />}</div>
    </div>
  );
}

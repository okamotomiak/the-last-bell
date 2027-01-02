'use client';
// The animation room, at ?animations: every unit and engine doing each thing it can do, drawn by the painter of the game itself. Moves go round and round, slower if wanted,
// and what is said about one is kept with the moment and the camera it was said at. The title links here on a copy of the game that runs on the player's own machine.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls } from 'three-stdlib';
import { HZ, STRIDE } from '../../sim/tune.ts';
import { FIGHTERS } from '../../sim/roster.ts';
import { alive, frameAt, headTick, pose, POSE, type Recording } from '../recording.ts';
import { pick, player, useGame } from '../store.ts';
import { load } from '../storage.ts';
import { B, Seg, usePick, useTick } from '../ui/bits.tsx';
import { ACTORS, ROOM, actorOf, movesOf, record, span, type Actor } from './moves.ts';
import { LONGEST, WALLS, breach, breaks, callOff, example, fight, fights, versus } from './fights.ts';
import { MOST, asText, isBattle, keepNotes, query, readNotes, readSpot, titleOf, type Note, type Spot } from './animationNotes.ts';
import { live } from './live.ts';
import Scene from '../Scene.tsx';
import './animations.css';

/** What is on the stage: a recording, the part of it that is shown, and how to look at it first. */
interface Act { rec: Recording; from: number; to: number; eye?: number[]; at?: number[]; battle: boolean; /** something large before it would hide it from the front */ behind?: boolean }
type Side = 'front' | 'quarter' | 'side' | 'back' | 'top';
/** The camera as the page asks for it. cam: eye and target from whoever is followed, or from the yard. */
interface Wish { side?: Side; cam?: number[]; n: number }

const SPEEDS = [[.1, '⅒×'], [.25, '¼×'], [.5, '½×'], [1, '1×'], [2, '2×']] as const, SIDES = [['front', 'Front'], ['quarter', 'Corner'], ['side', 'Side'], ['back', 'Back'], ['top', 'Above']] as const;
const TURN: Record<Side, [number, number]> = { front: [0, .12], quarter: [.7, .25], side: [Math.PI / 2, .12], back: [Math.PI, .12], top: [.5, 1.15] };
const BEHIND = new Set(['climb', 'big', 'club', 'pound', 'low', 'over']);
const P = new Float32Array(POSE), Q = new THREE.Quaternion(), V = new THREE.Vector3(), clock = (t: number) => t.toFixed(2);
const jump = (tick: number) => { player.cursor = tick; player.jumped++; };

/** The one that is watched: the first of its kind, and in a battle the first who still stands. */
function starOf(r: Recording, a: Actor, tick: number) {
  const mine = r.bodies.filter(b => b && b.type === a.type && (b.kind === 'unit' || b.kind === 'engine') && alive(b, tick)); if (mine.length < 2) return mine[0];
  const f = r.frames[frameAt(r, tick)]; return mine.find(b => f && b.slot < f.n && f.xf[b.slot * STRIDE + 9] > 0) ?? mine[0];
}
/** Where it is, for the camera to keep up with. A crouch or a fall leaves the camera where it is, a flight takes it along. */
function spotOf(r: Recording, a: Actor, tick: number, out: THREE.Vector3) {
  const b = starOf(r, a, tick); if (!b || !pose(r, b.slot, tick, frameAt(r, tick), P)) return null; const up = P[1] - a.tall / 2; return out.set(P[0], up > 1 ? Math.min(up, (up - 1) * 2) : 0, P[2]);
}

/** The tick at which one side of a battle has nobody left standing. */
function decided(r: Recording) {
  const folk = r.bodies.filter(b => b?.kind === 'unit'), f = r.frames.find(f => (['home', 'raid'] as const).some(side => !folk.some(b => b.side === side && (b.born + 12 > f.tick || b.slot < f.n && f.xf[b.slot * STRIDE + 9] > 0)))); return f?.tick ?? Infinity;
}

function Watcher({ act, actor, follow, wish, loop, eye }: { act: Act; actor: Actor; follow: boolean; wish: Wish; loop: boolean; eye: React.RefObject<number[]> }) {
  const { camera, size } = useThree(), aspect = size.width / Math.max(1, size.height), from = useRef(new THREE.Vector3()), first = useRef(true), aim = useRef(new THREE.Vector3());
  // the yard's own camera looks at the whole castle each time the window changes shape, so this one is put back after it
  useEffect(() => { first.current = true; }, [aspect, wish, act, follow, actor]);
  const asked = useRef<{ wish?: Wish; act?: Act; follow?: boolean }>({});
  useFrame(() => { if (useGame.getState().playing && player.cursor >= act.to) { if (loop) jump(act.from); else { jump(act.to); useGame.setState({ playing: false }); } } const o = live.orbit as OrbitControls | null; if (o) aim.current.copy(o.target); }, -2.5);
  // after the clock has moved on and before anything is drawn
  useFrame(() => {
    const o = live.orbit as OrbitControls | null; if (!o) return; o.minDistance = .5; player.focus = null; const now = (follow && spotOf(act.rec, actor, player.cursor, V)) || V.copy(follow ? from.current : V.set(0, 0, 0));
    if (follow && !live.keys.size) { aim.current.sub(o.target); camera.position.add(aim.current); o.target.add(aim.current); } // the yard's camera stops at the edge of the yard, and this one goes on with who it follows
    if (first.current) {
      first.current = false; const was = asked.current, same = was.wish === wish && was.act === act, last = eye.current; asked.current = { wish, act, follow };
      if (same && was.follow !== follow) { from.current.copy(now); return look(); } // it stays where it is, and only what it holds on to changes
      const put = (c: number[]) => { camera.position.set(c[0] + now.x, c[1] + now.y, c[2] + now.z); o.target.set(c[3] + now.x, c[4] + now.y, c[5] + now.z); };
      if (same && last.length) put(last); else if (wish.cam) put(wish.cam);
      else if (act.battle && !wish.side && act.eye && act.at) { const k = Math.max(1, 1.2 / aspect); put([...[0, 1, 2].map(i => act.at![i] + (act.eye![i] - act.at![i]) * k - now.getComponent(i)), ...act.at.map((v, i) => v - now.getComponent(i))]); }
      else {
        const b = starOf(act.rec, actor, act.from), [yaw, tilt] = !wish.side && act.behind ? [2.4, .3] : TURN[wish.side ?? 'quarter'], far = (actor.tall * 1.55 + .9) * Math.max(1, 1.15 / aspect) / Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)) * .54; let way = 0;
        if (b && pose(act.rec, b.slot, act.from, frameAt(act.rec, act.from), P)) { V.set(0, 0, 1).applyQuaternion(Q.set(P[3], P[4], P[5], P[6])); if (Math.hypot(V.x, V.z) > .2) way = Math.atan2(V.x, V.z); }
        const mid = actor.tall * .5, at = follow ? [0, 0] : b ? [P[0], P[2]] : [0, 0]; V.copy(now); put([at[0] + Math.sin(way + yaw) * Math.cos(tilt) * far, mid + Math.sin(tilt) * far, at[1] + Math.cos(way + yaw) * Math.cos(tilt) * far, at[0], mid, at[1]]);
      }
      from.current.copy(now); camera.lookAt(o.target); return look();
    }
    camera.position.add(now).sub(from.current); o.target.add(now).sub(from.current); from.current.copy(now); look();
    function look() { const e = camera.position, a = o!.target, f = from.current; eye.current = [e.x - f.x, e.y - f.y, e.z - f.z, a.x - f.x, a.y - f.y, a.z - f.z]; }
  }, -.7);
  return null;
}

function Bar({ act, loop, setLoop }: { act: Act; loop: boolean; setLoop: (v: boolean) => void }) {
  useTick(); const { playing, speed } = usePick('playing', 'speed'), [, redraw] = useState(0), at = Math.min(act.to, Math.max(act.from, player.cursor)), go = (t: number) => { useGame.setState({ playing: false }); jump(Math.min(act.to, Math.max(act.from, t))); redraw(n => n + 1); };
  return <div className="an-bar panel" role="toolbar" aria-label="Playback">
    <div className="an-time"><input type="range" className="range" aria-label="Moment" min={act.from} max={act.to} step={1} value={Math.round(at)} onChange={e => go(+e.target.value)} /><output className="num">{clock((at - act.from) / HZ)} / {clock((act.to - act.from) / HZ)} s</output></div>
    <div className="an-keys"><B n={playing ? 'pause' : 'play'} label={playing ? 'Pause (Space)' : 'Play (Space)'} go={() => toggle(act)} /><B n="frameBack" label="Back one frame (left arrow)" go={() => go(Math.round(at) - 1)} /><B n="frameNext" label="Forward one frame (right arrow)" go={() => go(Math.round(at) + 1)} />
      <Seg label="Speed" value={speed} of={SPEEDS} go={v => useGame.setState({ speed: v })} /><button type="button" className="btn" aria-pressed={loop} onClick={() => setLoop(!loop)}>Repeat</button></div>
  </div>;
}
const toggle = (act: Act) => { const g = useGame.getState(); if (!g.playing && player.cursor >= act.to - 1) jump(act.from); useGame.setState({ playing: !g.playing }); };

/** Picks what goes up against the unit, and how many of each. */
function Versus({ spot, go }: { spot: Spot; go: (s: Spot) => void }) {
  const on = spot.move === 'fight', [pair, setPair] = useState({ foe: spot.foe ?? (actorOf(spot.unit)?.group === 'Castle' ? 'footman' : 'guard'), many: spot.many ?? 1, foes: spot.foes ?? 1 }), set = (p: Partial<typeof pair>) => setPair({ ...pair, ...p });
  const amount = (k: 'many' | 'foes', label: string) => <input type="number" min={1} max={MOST} value={pair[k]} aria-label={label} onChange={e => set({ [k]: Math.min(MOST, Math.max(1, Math.round(+e.target.value) || 1)) })} />;
  return <form className="an-versus" onSubmit={e => { e.preventDefault(); go({ unit: spot.unit, move: 'fight', ...pair, seed: on ? (spot.seed ?? 1) + 1 : 1 }); }}>
    <p>{amount('many', `How many of ${actorOf(spot.unit)!.name}`)} <span>{actorOf(spot.unit)!.name} against</span></p>
    <p>{amount('foes', 'How many opponents')} <select aria-label="Opponent" value={pair.foe} onChange={e => set({ foe: e.target.value })}>{[...new Set(ACTORS.map(a => a.group))].map(g => { const l = ACTORS.filter(a => a.group === g && (FIGHTERS as readonly string[]).includes(a.id)); return l.length ? <optgroup key={g} label={g}>{l.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup> : null; })}</select></p>
    <button type="submit" className="btn" aria-pressed={on}>{on ? 'Fight again, another way' : 'Fight'}</button>
  </form>;
}

function Notes({ spot, act, eye, follow, open }: { spot: Spot; act: Act | null; follow: boolean; eye: React.RefObject<number[]>; open: (n: Note) => void }) {
  const [notes, setNotes] = useState(readNotes), [text, setText] = useState(''), [mark, setMark] = useState<{ spot: Spot; t: number; cam: number[]; follow: boolean } | null>(null), [said, setSaid] = useState(''), [gone, setGone] = useState<{ n: Note; i: number } | null>(null), [plain, setPlain] = useState(false);
  const save = (l: Note[]) => { setNotes(l); setPlain(false); setSaid(keepNotes(l) ? '' : 'This browser did not keep the note. Copy it out before you close the page.'); };
  const hold = () => { if (!act || mark) return; useGame.setState({ playing: false }); setMark({ spot, t: (player.cursor - act.from) / HZ, cam: eye.current, follow }); };
  const add = () => { if (!text.trim() || !mark) return; save([...notes, { id: Date.now(), ...mark, text: text.trim() }]); setText(''); setMark(null); setGone(null); };
  const copy = async () => { try { await navigator.clipboard.writeText(asText(notes)); setSaid('Copied. Paste them into the chat.'); } catch { setPlain(true); setSaid('Select the text below and copy it.'); } };
  return <section className="an-notes" aria-label="Notes"><h2>Notes</h2>
    <textarea aria-label="Write a note on this move" placeholder="What should look different here?" value={text} rows={3} disabled={!act} onFocus={hold} onBlur={() => { if (!text.trim()) setMark(null); }} onChange={e => { hold(); setText(e.target.value); }} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add(); }} />
    {mark && <p className="dim">{titleOf(mark.spot)}, at {clock(mark.t)} s</p>}
    <div className="an-row"><button type="button" className="btn" disabled={!text.trim() || !mark} onClick={add}>Add note</button>{notes.length > 0 && <button type="button" className="btn" onClick={() => void copy()}>Copy all notes ({notes.length})</button>}</div>
    <p role="status" className="dim">{said}</p>{plain && <textarea aria-label="All notes as text" readOnly rows={8} value={asText(notes)} onFocus={e => e.target.select()} />}
    {gone && <p className="an-row"><span className="dim">Note deleted.</span><button type="button" className="btn" onClick={() => { const l = [...notes]; l.splice(gone.i, 0, gone.n); save(l); setGone(null); }}>Undo</button></p>}
    <ol>{notes.map((n, i) => <li key={n.id}><button type="button" onClick={() => open(n)}><b>{titleOf(n.spot)}</b> <span className="num">{clock(n.t)} s</span><br />{n.text}</button><B n="close" label={`Delete note ${i + 1}`} go={() => { setGone({ n, i }); save(notes.filter(x => x !== n)); }} /></li>)}</ol>
  </section>;
}

export default function Animations() {
  const start = useMemo(() => readSpot(location.search), []), [spot, setSpot] = useState(start.spot), [wish, setWish] = useState<Wish>({ n: 0, cam: start.cam }), [follow, setFollow] = useState(start.follow ?? !isBattle(start.spot.move)), [loop, setLoop] = useState(true), [find, setFind] = useState('');
  const [battle, setBattle] = useState<{ spot: Spot; act?: Act; failed?: string } | null>(null), eye = useRef<number[]>([]), [cue, setCue] = useState(start.t), actor = actorOf(spot.unit)!, moves = movesOf(spot.unit), { sound } = usePick('sound');
  const still = useMemo<Act | null>(() => { const m = movesOf(spot.unit).find(m => m.id === spot.move); if (!m) return null; const [from, to] = span(m); return { rec: record(m), from, to, battle: false, behind: BEHIND.has(m.id) }; }, [spot]), act = still ?? (battle?.spot === spot ? battle.act ?? null : null), failed = battle?.spot === spot ? battle.failed : undefined;
  useEffect(() => { void load<object>('prefs').then(p => useGame.setState(pick(p))).catch(() => {}); return callOff; }, []);
  useEffect(() => {
    if (still) { callOff(); return; } let off = false; const b = spot.move === 'guide' ? example(spot.unit) : spot.move !== 'fight' ? breach(spot.unit, spot.move as keyof typeof WALLS) : versus(spot.unit, spot.many ?? 1, spot.foe ?? 'footman', spot.foes ?? 1, spot.seed);
    if (b) fight(b).then(rec => { if (!off) { const last = Math.min(headTick(rec) - 2, spot.move === 'fight' ? decided(rec) + 4 * HZ : Infinity); setBattle({ spot, act: { rec, from: 1, to: last, eye: b.eye, at: b.at, battle: true } }); } }, (e: Error) => { if (!off) setBattle({ spot, failed: e.message }); });
    return () => { off = true; };
  }, [spot, still]);
  useEffect(() => {
    if (!act) { useGame.setState({ playing: false }); return; } const t = cue; jump(t === undefined ? act.from : Math.min(act.to, act.from + Math.max(0, t) * HZ));
    useGame.setState({ screen: 'play', phase: 'review', rec: act.rec, bp: act.rec.blueprint, sel: null, cinema: false, cam: 'free', playing: t === undefined }); Object.assign(window, { lb: { useGame, player, act } });
  }, [act, cue]);
  const go = (s: Spot, at?: { t: number; cam: number[]; follow?: boolean }) => {
    setCue(at?.t); const was = isBattle(spot.move), now = isBattle(s.move); setSpot(s); if (at) { setFollow(at.follow ?? !now); setWish(w => ({ n: w.n + 1, cam: at.cam })); } else if (now || was || s.unit !== spot.unit) { setFollow(!now); setWish(w => ({ n: w.n + 1 })); } else setWish(w => ({ n: w.n + 1, side: w.side }));
    history.replaceState(null, '', `?${query(s, at?.t, at?.cam, at?.follow)}`);
  };
  const look = (side?: Side) => setWish(w => ({ n: w.n + 1, side }));
  const step = (by: number) => { const ids = moves.map(m => m.id), i = ids.indexOf(spot.move); go({ unit: spot.unit, move: ids[(Math.max(0, i) + by + ids.length) % ids.length] }); };
  const keys = useRef<(e: KeyboardEvent) => void>(() => {}); useEffect(() => { keys.current = e => {
    const el = e.target as HTMLElement; if (e.metaKey || e.ctrlKey || e.altKey || el.closest('input,textarea,select') || !act) return;
    if (e.code === 'Space') { if (el.closest('button,a')) el.blur(); toggle(act); } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { useGame.setState({ playing: false }); jump(Math.min(act.to, Math.max(act.from, Math.round(player.cursor) + (e.code === 'ArrowLeft' ? -1 : 1)))); window.dispatchEvent(new Event('lb-tick')); } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') step(e.code === 'ArrowUp' ? -1 : 1); else return; e.preventDefault();
  }; });
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true); }, []);
  const wanted = find.trim().toLowerCase(), shown = ACTORS.filter(a => !wanted || a.name.toLowerCase().includes(wanted) || a.group.toLowerCase().includes(wanted));
  return <main className="an-room">
    <header><h1>Animations</h1><p>{titleOf(spot)}</p><B n="bell" label={sound ? 'Turn the sound off' : 'Turn the sound on'} text={sound ? 'Sound on' : 'Sound off'} go={() => useGame.setState({ sound: !sound })} /><a className="btn" href={location.pathname}>Back to the game</a></header>
    <nav className="an-units scroll" aria-label="Units"><input type="search" placeholder="Find a unit" aria-label="Find a unit" value={find} onChange={e => setFind(e.target.value)} />
      {[...new Set(shown.map(a => a.group))].map(g => <section key={g}><h2>{g}</h2><ul>{shown.filter(a => a.group === g).map(a => <li key={a.id}><button type="button" aria-current={a.id === spot.unit || undefined} onClick={() => { const same = movesOf(a.id).some(m => m.id === spot.move); go({ unit: a.id, move: same ? spot.move : movesOf(a.id)[0].id }); }}>{a.name}</button></li>)}</ul></section>)}{!shown.length && <p className="dim">No unit by that name.</p>}</nav>
    <div className="an-stage"><Scene scenario={act?.battle ? act.rec.scenario : ROOM}>{act && <Watcher act={act} actor={actor} follow={follow} wish={wish} loop={loop} eye={eye} />}</Scene>
      {!act && <div className="an-wait" role="status">{failed ? `The battle stopped: ${failed}` : 'Fighting the battle…'}</div>}
      <div className="an-cams"><div className="seg" role="group" aria-label="Look from">{SIDES.map(([v, name]) => <button key={v} type="button" className="btn" onClick={() => look(v)}>{name}</button>)}</div><button type="button" className="btn" aria-pressed={follow} onClick={() => setFollow(!follow)}>Follow</button></div>
      {act && <Bar key={`${spot.unit}-${spot.move}`} act={act} loop={loop} setLoop={setLoop} />}</div>
    <aside className="an-side scroll"><section aria-label="Moves">{[...new Set(moves.map(m => m.group))].map(g => <div key={g}><h2>{g}</h2><ul>{moves.filter(m => m.group === g).map(m => <li key={m.id}><button type="button" aria-current={m.id === spot.move || undefined} onClick={() => go({ unit: spot.unit, move: m.id })}>{m.name}</button></li>)}</ul></div>)}
      <h2>In a real battle</h2><p className="dim">Fought by the rules of the game, up to {LONGEST} seconds.</p>{example(spot.unit) && <ul><li><button type="button" aria-current={spot.move === 'guide' || undefined} onClick={() => go({ unit: spot.unit, move: 'guide' })}>The one from the field guide</button></li>{Object.entries(WALLS).filter(([move]) => breaks(spot.unit, move)).map(([move, name]) => <li key={move}><button type="button" aria-current={spot.move === move || undefined} onClick={() => go({ unit: spot.unit, move })}>{name}</button></li>)}</ul>}{fights(spot.unit) && <Versus key={spot.unit} spot={spot} go={go} />}</section>
      <Notes spot={spot} act={act} eye={eye} follow={follow} open={n => go(n.spot, n)} /></aside>
  </main>;
}

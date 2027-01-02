'use client';
import { hollows } from './pitfall.ts';
import { actSounds } from './acts.ts';
import { crashes, slideSounds } from './aslide.ts';
import { deathSounds, dies } from './deaths.ts';
import { hush, goreCues } from './gore.ts';
import { woman } from './cast.ts';
import { murmur } from '../murmur.ts';
import { humanName } from '../names.ts';
// The one frame loop: playback, then painter, particles, marks, labels and weather.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SPEC, isKnight, dugOf, inRect, type Rect, aabbHalf, sizeOf, canFasten, contacts, label, pieceLabel, obb, pairKey, rolls as onWheels, type Blueprint, type ContactSpot, type OBB, type Piece, type Scenario, type V3 } from '../../sim/model.ts';
import { timeOf, type SimEvent } from '../../sim/tune.ts';
import { hulk } from '../../sim/roster.ts';
import { windOf } from '../../sim/wind.ts';
import { POWDER } from '../../sim/fuse.ts';
import { ballistic, hash } from '../../sim/math.ts';
import { isPlacing, rectOf } from '../editing.ts';
import { treatment } from '../trials.ts';
import { Labels, type Tone } from './labels.ts';
import { CHEER, honoured } from './cheer.ts';
import { flow, waterAt, clubAt, placeAt, POSE, alive, capLeader, flops, frameAt, headTick, indexOf, joinKind, pose, rootId, since, touched, windAt, type Recording } from '../recording.ts';
import { onward, ambience, play, heft, preload, sizeHeard, soundOf, strainSound, throat } from '../sound.ts';
import { heard, shout, shoutOf, yell } from '../voice.ts';
import { loadAt } from './demolitionRig.ts';
import { camOf, advance, pauseAtBell, open4work, player, presetOf, turnOver, useGame } from '../store.ts';
import { landHeight } from './world.ts';
import { isDown } from '../story.ts';
import { hallOf, laterOf, preyOf, squadOf } from '../squad.ts';
import { drillOf, footing } from '../bands.ts';
import { stalemate } from '../story.ts';
import { cutAt } from '../floors.ts';
import { useBrush } from '../rebuildBrush.ts';
import { calm, live, usePicked } from './live.ts';
import { boundsOf } from '../groups.ts';
import { handles } from '../triggers.ts';
import {billText} from '../ui/TrapResets.tsx';
import { Governor } from '../governor.ts';
import { graphics } from '../graphics.ts';
import { useRaidPaths, drawRaidPaths } from './raidPaths.ts';
import { aim, finery, sight } from './lod.ts';
import { DRAWN, Marks, personBox, TONE } from './marks.ts';
import { RangeArt, fansBuilt, fansInHand, fansLive } from './ranges.ts';
import { loadKit, partFile, PARTS } from './field-kit.ts';
import { ahead, arrivals } from '../arrivals.ts';
import { expectedFiles } from './expected.ts';
import { Prepare } from './prepare.ts';
import { groundOf } from './ground.ts';
import { Sheets } from './sheet.ts';
import { loadCharred } from './timberSkin.ts';
import { loadEarth } from './earth.ts';
import { loadField, loadSoil } from './field.ts';
import { uniforms } from './material.ts';
import { practising } from './headsman.ts';
import { Rest } from './rest.ts';
import { Painter, makeTies, pieceThing, stillThings, unitThing, type PaintState, type Thing } from './painter.ts';
import { Murk } from './murk.ts';
import { Particles, planted } from './particles.ts';
import { knocks } from './pikework.ts';
import { rideOf } from './riding.ts';
import { LEAD, slowAt } from './response.ts';
import { HZ, tickOf } from './types.ts';
import { WIDE } from './operator.ts';
import { atmosphere } from './atmosphere.js';
import { loadBlood } from './blood.ts';
import { warm } from './warm.ts';
import { World } from './world.ts';
/** The ground for building as it is marked out: up to the foot of the cliff, though walls may run a little way into it. */
const plot = (s: Scenario) => ({ ...s.build, z0: Math.max(s.build.z0, s.yard.z0 - .4) });

/** Small things a player may build that a yard rarely has from the start. */
const LATER = ['Trolley', 'Wheel', 'Barrel', 'Bow'].map(n => `/workshop/${n}.glb`).concat(['clay', 'iron', 'coals'].map(n => `/workshop/${n}.webp`), ['hide', 'slate'].flatMap(n => ['', '-normal', '-orm'].map(e => `/roofs/${n}${e}.webp`)));
// from the start, as the first pictures are asked for while the yard is still being put together
arrivals.watch(THREE.DefaultLoadingManager as Parameters<typeof arrivals.watch>[0]);
/** how fast a siege with nothing going on runs */
const SKIP = 14;
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), buf = new Float32Array(POSE), AX: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
interface Lane { pts: V3[]; to: V3; text: string }
/** Paths of the stones the player knows about before a run. */
function lanes(s: Scenario): Lane[] {
  const path = (from: V3, to: V3, T: number) => { const v = ballistic(from, to, T); return Array.from({ length: 25 }, (_, i): V3 => { const t = (i / 24) * T; return [from[0] + v[0] * t, from[1] + v[1] * t - 4.905 * t * t, from[2] + v[2] * t]; }); };
  return [...s.impacts.map((m, i) => ({ pts: path(m.from, m.target, m.flight), to: m.target, text: `Boulder ${i + 1}, ${m.t} s` })), ...(s.engines ?? []).flatMap(e => {
    const shots = [...(e.shots ?? [])].sort((a, b) => a.t - b.t);
    const times = shots.slice(0, 5).map(k => k.t).join(' / ');
    const badge = `${label(e.id)} · ${times} s${shots.length > 5 ? ' +' + (shots.length - 5) : ''}`;
    return shots.map((k, i) => ({ pts: path([e.x, e.type === 'trebuchet' ? 5 : 2.2, e.z], k.target, k.flight), to: k.target, text: i ? '' : badge }));
  })];
}
const NONE: SimEvent[] = [], NOWATER: Rect[] = [];
/** Catapult stones that have just come down, for the ripple in the air. */
function landings(r: Recording, tick: number) {
  const list = indexOf(r).thumps, out: { p: V3; age: number; power: number }[] = [];
  for (let i = since(list, tick - 0.45 * HZ); i < list.length && list[i].tick <= tick; i++) if (list[i].stone && list[i].power > 1.3) out.push({ p: list[i].p, age: (tick - list[i].tick) / HZ, power: list[i].power });
  // most of them burst where they land, so they never come to rest
  const loud = r.events;
  for (let i = since(loud, tick - 0.45 * HZ); i < loud.length && loud[i].tick <= tick; i++) if (loud[i].type === 'shatter' && loud[i].id.startsWith('boulder')) out.push({ p: loud[i].pos, age: (tick - loud[i].tick) / HZ, power: 2.4 });
  return out.slice(-3);
}
export interface Still { bp: Blueprint; /** ditches including the ones under bridges */ dug: Rect[]; things: Thing[]; spots: ContactSpot[]; ties: PaintState['ties'] }
export function Stage({ s, labels }: { s: Scenario; labels: React.RefObject<HTMLDivElement | null> }) {
  const { gl, scene, camera, size, get } = useThree(), bp = useGame(q => q.bp), sel = useGame(q => q.sel), rec = useGame(q => q.rec), phase = useGame(q => q.phase), isolate = useGame(q => q.isolate), preset = useGame(presetOf), fine = useGame(q => q.fine), quality = preset === 'ultra' ? 'high' : preset, high = quality === 'high', building = phase === 'build' || !rec, rev = useGame(q => q.rev), filming = useGame(q => q.filming), tying = useGame(q => q.tool === 'fasten'), look = building || tying;
  const raidPaths = useRaidPaths(bp, s);
  const painter = useMemo(() => new Painter(), []), fx = useMemo(() => new Particles(), []), marks = useMemo(() => new Marks(), []), murk = useMemo(() => new Murk(), []), ranges = useMemo(() => new RangeArt(s), [s]), rest = useMemo(() => new Rest(), []), land = groundOf(s), world = useMemo(() => new World(land, high, quality), [land, high, preset, fine]), tags = useRef<Labels | null>(null), prev = useRef({ cursor: 0, jump: -1, hud: 0});
  const prepare = useMemo(() => new Prepare(gl), [gl]); useEffect(() => () => prepare.dispose(), [prepare]);
  useEffect(() => {
    let current = true;
    arrivals.begin(); prepare.begin();
    // Whatever stands in the yard is asked for by whoever draws it first. This only gets the things that every yard has on their way before that.
    painter.workshop(() => current);
    void arrivals.hold(loadSoil(world.soils));
    void arrivals.hold(loadField().catch(error => console.warn('Using built-in surface colours', error)));
    painter.want('yard'); world.hurry();
    live.kit = arrivals.hold(loadKit(...world.parts).then(kit => { if (current) world.installKit(kit); }).catch(error => console.warn('Using standard equipment', error)));
    return () => { current = false; };
  }, [painter, world, prepare]);
  // Everybody who is still to come, and what the player may build next, once the yard itself is complete.
  useEffect(() => {
    const coming = expectedFiles(s);
    arrivals.later(() => { if (s.groups.length || s.engines?.length) { painter.want('people'); painter.want('figures'); } if (s.engines?.length || s.impacts.length) painter.want('engines'); });
    arrivals.later(() => ahead(...coming)); arrivals.later(loadCharred); arrivals.later(loadEarth); if (heard.current) arrivals.later(preload);
    arrivals.later(() => ahead(...PARTS.filter(p => p !== 'castle').map(partFile), partFile('figures'), ...LATER));
  }, [s, world, painter]);
  useEffect(() => () => { painter.dispose(); fx.dispose(); marks.dispose(); murk.dispose(); }, [painter, fx, marks, murk]);
  useEffect(() => () => ranges.dispose(), [ranges]);
  useEffect(() => { live.stage = get; return () => { live.stage = null; }; }, [get]);
  const air = useRef<ReturnType<typeof atmosphere> | null>(null);
  useEffect(() => {
    const pass = atmosphere(gl, quality, 'all', undefined, true);
    air.current = pass; live.air = pass.ready;
    return () => { air.current = null; pass.dispose(); };
  }, [gl, world, preset, fine, filming]); // a film gets the full sky back, even when the yard has given some of it up to run smoothly
  const show = (raw: number) => {
    if (!air.current) return gl.render(scene, camera);
    const w = uniforms.uWind.value; murk.fill(rec && !building ? rec : null, player.cursor, [w.x * 9, w.z * 9], s.snow || s.land === 'ice' ? .5 : 1 - Math.min(1, uniforms.uWet.value * 1.4), painter.flames, painter.nFlames);
    if (!live.studio) air.current.observe(raw);
    air.current.draw(scene, camera, world, rec && !building ? player.cursor / HZ : live.t, { battle: true, calm: calm(), wind: uniforms.uWind.value,
      air: { murk, shine: fx, runes: painter.glows, nRunes: painter.nGlows, flames: painter.flames, n: painter.nFlames, still: calm() || painter.reduced, hits: rec && !building ? landings(rec, player.cursor) : [], focus: live.soft.at, soft: live.soft.k, bars: useGame.getState().filming && !live.studio && useGame.getState().cam === 'movie' ? WIDE : 0 } });
  };
  // Render after all camera, particle and picking updates. The native draw
  // remains available while the sky textures load and on low-end hardware.
  useFrame((_, raw) => {
    gl.toneMappingExposure = world.sky.exp * 1.04 * live.fade;
    Sheets.fit();
    let whole = false; const unseen = useGame.getState().screen === 'title'; // got ready behind the title, however long it takes
    if (!arrivals.ready && !live.studio && (arrivals.early || unseen || !arrivals.late)) { const all = prepare.step(scene as THREE.Scene, camera, arrivals.early ? undefined : () => show(raw), unseen); if (arrivals.early || !all) return; whole = true; }
    arrivals.drawn(); if (whole && arrivals.ready && !unseen) return; // the whole picture is on the canvas already: the cover can go without waiting for another
    if (unseen) { if (arrivals.ready) useGame.setState({ behind: 'done' }); return; }
    show(raw);
  }, 1);
  useEffect(() => { scene.fog = world.fog; scene.environment = world.bake(gl); scene.environmentIntensity = 0.34; fx.density = high ? 1 : 0.5; return () => { scene.environment = null; world.dispose(); }; }, [world, gl, scene, fx, high]);
  useEffect(() => { if (s.groups.some(g => g.type === 'golem')) painter.golems.warm(gl, scene as THREE.Scene, camera); }, [s, painter, gl, scene, camera, world]);
  useEffect(() => { let gone = false, drop = () => {}; void live.kit?.then(() => painter.people.gore ? loadBlood() : undefined).then(() => { if (!gone) drop = warm(gl, scene as THREE.Scene, camera); }); return () => { gone = true; drop(); }; }, [world, painter, gl, scene, camera]);
  useEffect(() => { if (labels.current) { labels.current.textContent = ''; tags.current = new Labels(labels.current); } }, [labels]);
  // Retain the complete build while the worker prepares its first frame.
  const waiting = building || !rec?.frames.length;
  const still = useMemo<Still>(() => ({ bp, dug: dugOf(bp.pieces), things: waiting ? stillThings(bp, s) : [], spots: look ? contacts(bp.pieces, s.terrain) : [], ties: waiting ? makeTies(bp, s.terrain) : [] }), [bp, s, waiting, look]), runTies = useMemo(() => (rec ? makeTies(rec.blueprint, rec.scenario.terrain) : []), [rec, rev]), threat = useMemo(() => lanes(s), [s]);
  const only = useMemo(() => (isolate && sel && rec && phase === 'review' ? touched(rec, sel) : null), [isolate, sel, rec, phase]);
  useEffect(() => painter.setStill(still.things), [painter, still]);
  useEffect(() => world.groom((rec ? rec.blueprint : bp).pieces), [world, rec, bp, rev]);
  const picked = usePicked();
  const st = useMemo<PaintState>(() => ({ time: 0, dt: 0, tick: 0, rec: null, still: [], ghosts: [], blueprint: bp, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null }), []); // eslint-disable-line
  // sounds wait for the first touch, as browsers want it, and for the yard
  const heard = useRef(false);
  useEffect(() => { /* the click that opened the yard counts */ if (navigator.userActivation?.hasBeenActive) { heard.current = true; arrivals.later(preload); return; } const go = () => { heard.current = true; arrivals.later(preload); }; addEventListener('pointerdown', go, { once: true }); addEventListener('keydown', go, { once: true }); return () => { removeEventListener('pointerdown', go); removeEventListener('keydown', go); }; }, []);
  const pace = useMemo(() => new Governor(), []), setDpr = useThree(q => q.setDpr);
  const plan = useBrush(b => b.brush?.plan), base = useBrush(b => b.brush?.base);
  const rebuilding = useMemo(() => plan && base?.broken?.pieces.map(p =>
    pieceThing(p, plan.ready.has(p.id) ? 4 : plan.rejected.has(p.id) ? 5 : 3)), [base, plan]);
  const waitingParts=useMemo(()=>bp.pieces.filter(p=>p.inactive).map(p=>pieceThing(p,2)),[bp]);
  const ghostThings = useRef<{ of: unknown; list: Thing[] }>({ of: null, list: [] });
  useFrame((_, raw) => {
    const g = useGame.getState(), r = building ? null : rec, dt = Math.min(raw, 0.1), p = prev.current; let rate = 1; // a hidden tab stops this loop, so time never jumps
    if (r) {
      if (p.jump !== player.jumped) { p.jump = player.jumped; p.cursor = player.cursor; painter.people.noises.length = painter.people.trod.length = 0; } const endless = !!r.scenario.village, still = !endless && g.phase === 'run' && g.playing && g.speed >= 1 && !g.aiming && stalemate(r, player.cursor), rushing = g.phase === 'run' && g.playing && g.rush !== null, skip = still && !g.patient || rushing; if (g.rush !== null && (player.cursor >= g.rush || !g.playing || r.result || capLeader(r, player.cursor))) g.set({ rush: null }); if (still !== g.skipping) g.set({ skipping: still }); if (g.phase === 'run' && g.playing) advance(player.cursor + (skip ? 90 : g.speed > 2 ? 48 : 18)); rate = g.playing ? (live.film ?? (skip ? SKIP : g.speed)) : 0; if (g.phase === 'run' && !skip && (live.ponder || (live.touch && (g.charging || g.aiming || g.placing)))) rate = Math.min(rate, .25); /* fingers need longer than a mouse */ if (rate === 1 && !calm() && !g.reducedFX) rate = g.phase === 'review' ? live.slow : slowAt(indexOf(r).falls, player.cursor);
      if (g.playing) { const head = headTick(r); player.cursor = Math.min(player.cursor + dt * HZ * rate, head); if (r.ended && player.cursor >= head) { if (g.phase === 'run') g.review(); else g.set({ playing: false }); } }
      else if (endless && g.phase === 'run') player.cursor = Math.min(player.cursor + dt * HZ, headTick(r)); // paused: catch up with what was just built
      if (g.phase === 'run') pauseAtBell();
      if (endless && g.phase === 'run') turnOver(player.cursor);
      onward(p.cursor, player.cursor, painter.people.noises, noises => { hear(r, p.cursor, player.cursor, camera); murmur(noises, camera, player.cursor, play, by => { live.shake = Math.max(live.shake, by); }); }); p.cursor = player.cursor; const now = performance.now(); if (now - p.hud > 90) { p.hud = now; window.dispatchEvent(new Event('lb-tick')); }
    }
    // too slow: distant detail goes first, then a preset at a time, then sharpness. A film keeps everything.
    const turn = g.auto && !live.studio && arrivals.ready /* the pictures under the cover are slow on purpose */ ? pace.see(raw, presetOf(g) === 'low') : null; graphics.ease = g.auto && !live.studio ? pace.ease : 1;
    if (turn === 'preset') { g.set({ drop: g.drop + 1 }); g.say('Graphics lowered to keep the yard moving smoothly. You can change this in Settings.'); } else if (turn === 'pixels') setDpr(1);
    live.t += dt * rate; const t = live.t, w = uniforms.uWind.value; uniforms.uTime.value = t % 1000;
    const village = r?.scenario.village ?? s.village;
    const rain = village ? world.season(village.seed, village.time + (r ? player.cursor / HZ : 0)) : s.weather?.rain ?? 0;
    world.column?.update(r ? Math.max(0, timeOf(Math.min(player.cursor, r.result?.tick ?? Infinity))) : 0);
    world.castle?.update(r ? indexOf(r).masonry : [], player.cursor); world.castle?.fall(r, player.cursor);
    world.tracks(r ? indexOf(r).marks : [], player.cursor); world.bare(painter.holes.mouths, hollows.bare());
    const yaw = Math.atan2(-w.z, w.x); if (ghostThings.current.of !== live.ghosts) ghostThings.current = { of: live.ghosts, list: live.ghosts.flatMap(x => { const k = x.error ? 2 : 1; return x.piece ? [pieceThing(x.piece, k)] : x.unit ? [unitThing(x.unit, k)] : []; }) };
    if (r) flow(r, player.cursor);
    painter.reduced = painter.people.reduced = fx.reduced = g.reducedFX;
    painter.people.gore = fx.gore = g.gore; st.time = t; st.dt = r && !g.playing ? 1 : dt; st.tick = r ? player.cursor : 0; st.rec = r; st.still = still.things; st.ghosts = rebuilding ?? (building || open4work(g) ? waitingParts.length?(ghostThings.current.list.length?[...waitingParts,...ghostThings.current.list]:waitingParts):ghostThings.current.list : []); st.blueprint = r ? r.blueprint : still.bp; st.ties = r ? runTies : still.ties; st.sel = live.clean || g.sel === g.star && camOf(g) === 'follow' ? null : g.sel; st.eyes = painter.people.eyes = live.eyes; st.target = r && !live.clean && live.film === null ? targetAt(r, player.cursor) : null; st.bare = camOf(g) === 'movie' || g.cinema; const cut = live.clean || live.film !== null || st.bare ? Infinity : cutAt(g.bp, g.up); st.cut = cut === Infinity ? undefined : cut; st.overlay = g.overlay && !!r && !live.clean; st.only = only; st.wind = yaw; st.lens = live.film === null && camOf(g) !== 'movie' ? null : camera.position; st.hide = live.hide; st.picked = picked; const hall = hallOf(g), site = hall && g.ledger!.sites[hall], pc = hall && g.bp.pieces.find(p => p.id === hall); st.flag = !site || !pc || live.film !== null || live.clean ? null : site.flag ?? [pc.x + Math.sin((pc.yaw * Math.PI) / 180) * 3.4, 0, pc.z + Math.cos((pc.yaw * Math.PI) / 180) * 3.4]; painter.engines.view = camera.position;
    // Paused, with the camera at rest: what was painted last still stands, and nothing of it has to be sent to the card again.
    if (!r || !rest.still([r, r.frames.length, r.bodies.length, r.events.length, r.commands.length, rev, st.tick, st.time, st.blueprint, st.ties, st.ghosts, st.sel, st.target, st.overlay, st.only, st.wind, st.hide, st.picked, !st.lens, st.cut, st.bare, String(st.flag), g.quality, graphics.now.detail, graphics.ease, gl.domElement.height, g.gore, g.reducedFX, ...camera.matrixWorld.elements, ...camera.projectionMatrix.elements], g.playing || !!live.eyes || live.film !== null || finery.busy /* somebody's detailed model is on its way, and is mixed in when it comes */ || practising())) {
      const pool = world.water?.mesh; aim(camera, gl.domElement.height, { sun: world.sun, mirror: pool?.visible && 'getReflectionCamera' in pool ? pool.position.y : undefined }); painter.holes.on(world.turf); painter.uproots.on(world.turf); painter.paint(st, world.column); sight.on = false;
    }
    const ft = r ? player.cursor / HZ : t;
    // The stream stays under the brushwork. Filling a tile mustn't grow an earth bank through its sides.
    world.dig?.(r ? (waterAt(r, player.cursor, true) ?? NOWATER).filter(m => 'id' in m) : still.dug);
    fx.begin(); fx.eye.copy(camera.position); fx.sun.set(...world.sky.sun).normalize(); if (r) { fx.play(r, player.cursor, only ? 0.84 : 0, painter.mounts.cables.contacts); fx.trodden(painter.people.trod, player.cursor); } if (world.sky.lamp > 0.5 || world.torches.length) fx.fires(world.torches, world.torches.length, t, w.x, w.z); fx.prints(painter.dornaks.prints, painter.dornaks.nPrints); fx.prints(painter.overWall.prints, painter.overWall.nPrints); fx.hearths(painter.puffs, painter.nPuffs, ft, w.x, w.z); if (world.hearths.length) fx.hearths(world.hearths, world.hearths.length, t, w.x, w.z); fx.fires(painter.flames, painter.nFlames, ft, w.x, w.z); fx.end();
    world.country?.battle(r?.events ?? NONE, r ? player.cursor : 0);
    if (!world.country) world.water?.update(ft, fx);
    world.update(t, camera.position as THREE.Vector3, yaw, painter.flames, painter.nFlames, calm(), painter.glows, painter.nGlows); ambience({ fire: Math.min(1, painter.nFlames / 24), rain, wind: Math.min(1, w.length() * 0.8) });
    world.part(sought(camera, s), camera.position as THREE.Vector3, calm() ? 1 : dt * 4);
    const L = tags.current; camera.layers.enable(DRAWN); marks.begin(); L?.begin(); if (!live.film && !live.clean && g.screen === 'play') { const tag = (x: number, y: number, z: number, text: string, tone: Tone = '', above = false) => L?.put(x, y, z, text, tone, camera, size.width, size.height, above); if(waitingParts.length && open4work(g)){
      const bills=g.sid==='long'?g.ledger?.pending:g.sv?.pending;
      for(const bill of bills??[]){
        const pieces=bp.pieces.filter(p=>p.inactive&&bill.rigs.includes(p.assembly!));
        for(const p of pieces)marks.brackets(obb(p),.04,.025,TONE.ochre);
        const v=pieces[0];if(v)tag(v.x,v.y+sizeOf(v)[1]/2+.4,v.z,bill.id.slice(4)+' · '+bill.name+' · '+billText(bill,g.sid==='long'),'danger',true);
      }
    }
    if (r) { runMarks(marks, tag, r, player.cursor, g.sel); if (g.tool !== 'select' && open4work(g)) { marks.dashes(rectOf(plot(s)), 0.035, TONE.chalk); handMarks(marks, tag, s, still); } } else buildMarks(marks, tag, s, still, threat, t, picked);
    drawRaidPaths(marks, raidPaths.current);
    } marks.end(); L?.end();
    // how far whoever is selected or in hand can shoot, unless the game has the camera
    ranges.show(live.film || live.clean || g.screen !== 'play' || camOf(g) !== 'free' ? [] : [...(r ? fansLive(r, player.cursor, g.sel, squadOf(g), rain, g.bp) : live.hide ? [] : fansBuilt(g.bp, picked, rain)), ...(!r || open4work(g) ? fansInHand(live.ghosts, rain) : [])], g.bp, r, r ? player.cursor : 0);
  }, -1);
  return (<><primitive object={world.group} /><primitive object={painter.group} /><primitive object={fx.mesh} /><primitive object={fx.arrows.mesh} /><primitive object={ranges.group} /><primitive object={marks.group} /></>);
}
type Tag = (x: number, y: number, z: number, text: string, tone?: Tone, above?: boolean) => void;
/** What the trees must not hide: the pieces in hand, and the ground under the mouse. Films and the title screen leave the trees whole. */
const seeker = new THREE.Raycaster(), NDC = new THREE.Vector2();
function sought(cam: THREE.Camera, s: Scenario) {
  const g = useGame.getState(); if (live.film !== null || live.clean || g.screen !== 'play' || camOf(g) === 'movie' || g.cinema) return [];
  const spots: { x: number; y: number; z: number }[] = live.ghosts.flatMap(h => h.piece ?? h.unit ?? []);
  if (live.mouse) { seeker.setFromCamera(NDC.set(live.mouse.x, live.mouse.y), cam); const { origin: o, direction: d } = seeker.ray, t = d.y < -1e-4 ? -o.y / d.y : 0; const x = o.x + d.x * t, z = o.z + d.z * t; if (t && inRect(s.yard, x, z)) spots.push({ x, y: 0, z }); }
  return spots;
}
const targetAt = (r: Recording, tick: number) => { let id: string | null = null; for (const c of r.commands) if (c.tick <= tick && c.cmd.type === 'target') id = c.cmd.id; return id; };
const ARMOURED = new Set(['guard', 'knight', 'blackKnight', 'captain', 'shield', 'footman']);
/** A loose log that rolls along the ground rumbles. Looked at ten times a second. */
function rolls(r: Recording, a: number, b: number, cam: THREE.Camera) {
  const t = Math.floor(b / 6) * 6; if (t <= a || t < 6) return; const f = frameAt(r, t), g = frameAt(r, t - 6);
  for (let i = 0; i < r.bodies.length; i++) {
    const m = r.bodies[i]; if (m.kind !== 'log' || m.born > t - 6 || m.died <= t || !pose(r, i, t, f, ROLL) || !pose(r, i, t - 6, g, WAS)) continue;
    const pace = Math.hypot(ROLL[0] - WAS[0], ROLL[2] - WAS[2]) * 10, lies = Math.abs(1 - 2 * (ROLL[3] ** 2 + ROLL[5] ** 2)) < .5; if (pace < 1.5 || !lies || ROLL[1] > m.dims[0] * 1.6 || Math.abs(ROLL[1] - WAS[1]) > .3) continue;
    V.set(ROLL[0], ROLL[1], ROLL[2]); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 40); V.project(cam); play('rumble', Math.min(1, .4 + pace * .12) * near, V.x * .7); return;
  }
}
const ROLL = new Float32Array(POSE), WAS = new Float32Array(POSE);
/** A Dornak is heard in layers: weight, voice and the planks on its back. */
function groaning(e: Recording['events'][number], near: number, pan: number) {
  if (e.type === 'bellow') play('groan', .7 * near, pan, .5);
  else if (e.type === 'kneel') { play('grunt', .5 * near, pan, .42); play('thud', .5 * near, pan, .7); }
  else if (e.type === 'hurt') play('grunt', .6 * near, pan, .55);
  else if (e.type === 'slam' && e.power! > .7) { play('collapse', .6 * near, pan, 1.3); play('golem-slam', .8 * near, pan, .8); }
  else if (e.type === 'slam' && e.power! > .5) play('slam', .8 * near, pan, .7);
}
/** What a dwarf shouts about it, if he is still on his feet. */
function dwarfCry(r: Recording, e: SimEvent, near: number, pan: number) {
  const said = shoutOf(e, r.events), ix = indexOf(r), slot = said ? ix.slot.get(said.by) : undefined; if (!said || slot === undefined || ix.down.get(said.by)! <= e.tick) return;
  if (said.cue === 'leap' && said.by.startsWith('demolitionist') && !loadAt(r, slot, e.tick).laden) return; // he shouts about the barrel
  shout(said.cue, said.by, near, pan, said.line);
}
function hear(r: Recording, a: number, b: number, cam: THREE.Camera) {
  strainSound(r,a,b);
  const quiet = () => useGame.getState().gore ? hush(r, b) : 1;
  if (indexOf(r).falls.some(t => t - LEAD > a && t - LEAD <= b)) play('creak', .95);
  for (let i = since(r.events, a); i < r.events.length; i++) { const e = r.events[i]; if (e.tick <= a) continue; if (e.tick > b) break; V.set(...e.pos); const near = Math.max(0.15, 1 - cam.position.distanceTo(V) / 60), slot = indexOf(r).slot.get(e.id), body = slot === undefined ? undefined : r.bodies[slot], k = dies(e, body) ? undefined : soundOf(e, body?.type, joinKind(r, e), body && sizeHeard(body)); V.project(cam); if (k) play(k[0] === 'fall' && body && woman(body) ? 'thud' /* a man grunts in the other */ : k[0], k[1] * near * (k[0] === 'charge' ? quiet() : 1), V.x * 0.7, k[2]); if (e.type === 'part' && body?.type === 'golem') { play('golem-break', near, V.x * .7); play('crack', .7 * near, V.x * .7, .5); live.shake = Math.max(live.shake, .4 * near); } if (body?.type === 'dornak') groaning(e, near, V.x * .7); if (e.type === 'hurt' && throat(body?.type)) play(`${throat(body?.type)!}-hurt`, .6 * near, V.x * .7); if (e.type === 'slam' && body?.type === 'reliefCavalry') { play('collapse', .6 * near, V.x * .7, 1.45); play('thud', .9 * near, V.x * .7, .62); } if (b - a < HZ) { heard(e, body); if (e.testudo) yell(e, r.bodies[indexOf(r).slot.get(e.other ?? '') ?? -1]?.type, near, V.x * .7); dwarfCry(r, e, near, V.x * .7); } if (e.type === 'split' || e.type === 'fracture') live.shake = Math.max(live.shake, e.masonry ? 0.22 : 0.26 * heft(body && sizeHeard(body)) ** 2 * near); if (e.type === 'wrecked') live.shake = Math.max(live.shake, 0.35); if (e.type === 'slam') live.shake = Math.max(live.shake, 0.65 * (e.power ?? 0) * near); }
  for (const c of deathSounds(r, a, b, useGame.getState().gore)) { V.set(...c.e.pos); const near = Math.max(0.15, 1 - cam.position.distanceTo(V) / 60); V.project(cam); play(c.name, c.vol * near, V.x * 0.7, c.rate); if (c.vol > 1) live.shake = Math.max(live.shake, 0.6 * near); }
  for (const c of actSounds(r, a, b)) { V.set(c.x, c.y, c.z); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 45); if (!near) continue; V.project(cam); play(c.name, c.vol * near, V.x * .7, c.rate); if (c.shake) live.shake = Math.max(live.shake, c.shake * near); }
  if (useGame.getState().gore) for (const c of goreCues(r, a, b)) { V.set(...c.e.pos); const near = Math.max(0.12, 1 - cam.position.distanceTo(V) / 50); V.project(cam); play(c.name, c.vol * near, V.x * 0.7, c.rate); if (c.name === 'slam') live.shake = Math.max(live.shake, 0.5 * c.vol * near); /* a blade that goes through is felt a little */ else if (c.name === 'sever' && c.vol > 0.8) live.shake = Math.max(live.shake, 0.32 * near); }
  if (b - a < HZ) for (const c of slideSounds(r, a, b, (slot, t) => pose(r, slot, t, frameAt(r, t), WAS) ? WAS : undefined)) { V.set(c.x, c.y, c.z); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 40); V.project(cam); play(c.name, c.vol * near, V.x * .7, c.rate); }
  if (b - a < HZ) for (const c of crashes(r, a, b)) { V.set(...c.at); const near = Math.max(.15, 1 - cam.position.distanceTo(V) / 60); V.project(cam); play('planks', near, V.x * .7, .82); play('collapse', .5 * near, V.x * .7, 1.15); live.shake = Math.max(live.shake, .3 * near); }
  // it runs onto the point: into the flesh, and then four metres of timber take the weight with a jolt
  const met = knocks(r); for (let i = since(met, a); i < met.length && met[i].tick <= b; i++) if (met[i].tick > a && pose(r, met[i].slot, met[i].tick, frameAt(r, met[i].tick), WAS)) { V.set(WAS[0], WAS[1], WAS[2]); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 38); V.project(cam); play('thud', .6 * near, V.x * .7, 1.15); play('stick', .5 * near, V.x * .7, .8); play('flex', .6 * near, V.x * .7, .8); play('planks', .55 * near, V.x * .7, .72); }
  const blows = indexOf(r).exchanges;
  for (let i = since(blows, a - 50); i < blows.length && blows[i].tick <= b; i++) {
    const e = blows[i];
    if (e.tick > a && e.result === 'windup' && useGame.getState().gore && r.bodies[e.from]?.type === 'warg' && !(indexOf(r).down.get(r.bodies[e.to]?.id)! <= e.tick)) { V.set(...e.pos); const near = 1 - cam.position.distanceTo(V) / 38; V.project(cam); play('snarl', 0.6 * near, V.x * 0.7); }
    if (e.tick > a && e.result === 'windup' && r.bodies[e.from]?.type === 'golem') { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 50); V.project(cam); play('golem-wind', 0.7 * near, V.x * 0.7); }
    if (e.tick > a && e.result === 'windup' && r.bodies[e.from]?.type === 'dornak') { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 40); V.project(cam); play('grunt', .8 * near, V.x * .7, .48); play('creak', .3 * near, V.x * .7, .8); }
    const type = r.bodies[e.from]?.animal ?? r.bodies[e.from]?.type;
    if (e.tick > a && e.result === 'windup' && (type === 'zombie' || type === 'bear')) { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 34); V.project(cam); play(type === 'bear' ? 'roar' : 'groan', (type === 'bear' ? .75 : .45) * near, V.x * .7, type === 'bear' ? 1 : 1.12); }
    // its own dead voice: a bear's roar run slow, with a groan under it
    if (e.tick > a && e.result === 'windup' && type === 'zombear') { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 38); V.project(cam); play('roar', .7 * near, V.x * .7, .74); play('groan', .5 * near, V.x * .7, .6); }
    if (e.tick > a && e.result === 'hit' && type === 'zombear') { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 38); V.project(cam); play('gnash', .75 * near, V.x * .7, .72); play('thud', .8 * near, V.x * .7, .7); }
    // a warg and a bear or a dog in a fight of their own: teeth and weight with every blow, and now and then one of them is heard as they close in
    if (e.tick > a && (e.bear === 'blow' && (type === 'warg' || r.bodies[e.to]?.type === 'warg') || e.bear === 'duel' && e.beat?.warg)) { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 38), pan = V.project(cam).x * .7; if (e.bear === 'blow') { play('gnash', .7 * near, pan, type === 'warg' ? 1 : type === 'dog' ? 1.2 : .85); play('thud', (e.beat?.dog || type === 'dog' ? .35 : .6) * near, pan, .85); } else if (i % 2) play('snarl', .6 * near, pan); else if (e.beat?.dog) play('growl', .7 * near, pan, 1.1); else play('roar', .55 * near, pan); }
    // a troll or a giant with a pack at him: his fist or his foot on a dog, and his voice or theirs as each goes in again
    if (e.tick > a && (e.bear === 'blow' && hulk(type) || e.bear === 'duel' && e.beat?.hulk && !e.beat.pack)) { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 40), pan = V.project(cam).x * .7; if (e.bear === 'blow') { play('thud', .9 * near, pan, .62); play('cry', .7 * near, pan); live.shake = Math.max(live.shake, .12 * near); } else if (e.tick % 2) play('growl', .7 * near, pan, 1.1); else play('grunt', .8 * near, pan, e.beat!.hulk === 'giant' ? .54 : .62); }
    // and then both its forepaws come down, see SLAM in zombearMotion.ts
    if (e.tick + 15 > a && e.tick + 15 <= b && type === 'zombear' && e.result !== 'windup' && !(indexOf(r).down.get(r.bodies[e.from].id)! <= e.tick + 15)) { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 38); V.project(cam); play('land', .7 * near, V.x * .7, .7); play('pound', near, V.x * .7, .74); live.shake = Math.max(live.shake, .16 * near); }
    if (e.tick > a && e.result === 'hit' && type === 'dog') { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 34); V.project(cam); play('gnash', .7 * near, V.x * .7); play('cry', .45 * near, V.x * .7); }
    // stone fists on a man; the one that lies on its front has him between both, and the air goes with them as it throws him down again
    if (e.bash && type === 'golem') { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 50); V.project(cam); if (e.tick > a) { play('thud', .8 * near, V.x * .7, .62); play('boulder', .5 * near, V.x * .7, 1.3); if (ARMOURED.has(r.bodies[e.to]?.type!)) play('mail', .8 * near, V.x * .7, .75); } if (e.tick + 20 > a && e.tick + 20 <= b && r.wounds?.some(w => w.off && w.id === r.bodies[e.from].id && w.part.startsWith('leg') && w.tick <= e.tick)) play('swing', .9 * near, V.x * .7, .8); }
    // breath goes out with the blow
    if (e.result === 'windup' && e.tick + 20 > a && e.tick + 20 <= b && (type === 'orc' || type === 'troll' || ARMOURED.has(type!) || type === 'axeman' || throat(type))) { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 26); V.project(cam); play(throat(type) ? `${throat(type)!}-effort` : type === 'orc' || type === 'troll' ? 'grunt' : 'effort', (type === 'troll' ? .8 : .34 * quiet()) * near, V.x * .7, type === 'troll' ? .62 : 1); }
    // the blade is heard coming, and the club, loudest just before it lands
    if (e.result === 'windup' && useGame.getState().gore) { const by = r.bodies[e.from]?.type, at = e.tick + 24; if (at > a && at <= b && (isKnight(by) || by === 'orc' || by === 'axeman' || by === 'captain')) { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 38); V.project(cam); play('whoosh', .5 * near, V.x * .7, 1.05); } }
    if (e.result === 'windup' && type === 'troll') { const at = clubAt(r, i); if (at > a && at <= b) { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 42); V.project(cam); play('club', near, V.x * .7, .95); } }
    if (e.tick > a && e.result === 'hit' && throat(type)) { V.set(...e.pos); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 38); V.project(cam); play(type === 'mountainMage' ? 'thud' : 'axebite', .6 * near, V.x * .7, type === 'mountainMage' ? .9 : 1.15); }
    if (e.tick <= a || e.result === 'windup' || (e.result === 'hit' && !e.bash)) continue;
    V.set(...e.pos);
    const near = Math.max(0, 1 - cam.position.distanceTo(V) / 38);
    if (!near) continue;
    V.project(cam);
    const claws = type === 'zombie' && e.result === 'block', sound = e.result === 'chop' ? 'chop' : e.bash ? 'shove' : claws ? 'claw' : e.result === 'block' ? 'knock' : e.result === 'parry' ? 'clash' : 'whoosh';
    play(sound, (e.bash ? .8 : claws ? .7 : .32) * near, V.x * .7, e.bash || claws ? 1 : 1.06);
  }
  // a zombie bear skids on both forepaws before a wall
  for (let i = since(r.events, a); i < r.events.length && r.events[i].tick <= b + 40; i++) { const e = r.events[i]; if (!e.claws) continue; const at = planted(r, e, WAS); if (at > a && at <= b) { V.set(WAS[0], WAS[1], WAS[2]); const near = Math.max(0, 1 - cam.position.distanceTo(V) / 38); V.project(cam); play('skid', .8 * near, V.x * .7, .85); } }
  rolls(r, a, b, cam);
  // arrows are many and are not events: one launch entry each, then one for the landing
  for (let i = r.shots.length - 1, n = 0; i >= 0 && n < 120; i--, n++) { const x = r.shots[i], land = x.hit !== null && x.end > a && x.end <= b; if (!land && !(x.born > a && x.born <= b)) continue; const t = land ? (x.end - x.born) / HZ : 0; V.set(x.from[0] + x.vel[0] * t + x.acc[0] * t * t / 2, x.from[1], x.from[2] + x.vel[2] * t + x.acc[2] * t * t / 2); const near = Math.max(0.1, 1 - cam.position.distanceTo(V) / 45) ** 2; V.project(cam); play(land ? 'stick' : 'arrow', (land ? 0.22 : 0.45) * near, V.x * 0.7); }
  const steps = indexOf(r).treads; for (let i = since(steps, a); i < steps.length && steps[i].tick <= b; i++) { const t = steps[i]; if (t.tick <= a) continue; V.set(...t.p); const d = cam.position.distanceTo(V), near = Math.max(0.1, 1 - d / 50); V.project(cam); if (t.power > 1.5) play('golem-slam', near, V.x * .7, .9); play(t.water ? 'splash' : 'golem-step', 0.7 * near, V.x * 0.7, t.stone ? .8 : 1); if (t.stone) play('golem-drag', (.6 + .3 * hash(t.tick, 3)) * near, V.x * .7, .7 + .5 * hash(t.tick, t.slot)); /* its bulk scrapes after the fist */ live.shake = Math.max(live.shake, 0.2 * near); }
  const th = indexOf(r).thumps; for (let i = since(th, a); i < th.length && th[i].tick <= b; i++) { const t = th[i]; if (t.tick <= a) continue; V.set(...t.p); const near = Math.max(0.15, 1 - cam.position.distanceTo(V) / 60); V.project(cam); if (t.power > 0.5) play(t.water ? 'splash' : r.bodies[t.slot]?.kind === 'boulder' ? 'boulder' : t.power > 1.5 ? 'collapse' : 'thud', Math.min(0.9, t.power * (t.water ? 0.75 : 0.4)) * near, V.x * 0.7); if (flops(r, t)) { play('thud', .9 * near, V.x * .7, .58); live.shake = Math.max(live.shake, .3 * near); } if (r.bodies[t.slot]?.id.startsWith('limb-')) play('golem-slam', .8 * near, V.x * .7, 1.2); if (t.power > 1.3) live.shake = Math.max(live.shake, 0.3); }
}
const put = { c: [0, 0, 0] as V3, h: [0, 0, 0] as V3, ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] } as OBB;
function buildMarks(m: Marks, tag: Tag, s: Scenario, q: Still, threat: Lane[], t: number, picked: ReadonlySet<string>) {
  const g = useGame.getState(), b = s.bell, e = s.entry; m.dashes(rectOf(plot(s)), 0.035, TONE.chalk); m.dashes(rectOf(e), 0.035, TONE.ember, 0.5, 0.25); for(const point of s.watchBell?[b,s.watchBell]:[b])m.ring(point[0],point[1]+.035,point[2],s.ring,.045,TONE.chalk,0,48);
  const ex = (e.x0 + e.x1) / 2; for (let i = 0; i < 3; i++) m.chevron(ex, 0.05, e.z0 - 0.5 - i * 0.6 - ((t * 0.5) % 0.6), 0, -1, 0.4, 0.07, TONE.ember); if (live.ghosts.length === 0) tag(ex, 0.2, e.z0 + 0.4, 'Raiders come this way', 'danger');
  if (s.objective) { m.dashes([[b[0] - 1.3, b[1] + s.markY, b[2]], [b[0] + 1.3, b[1] + s.markY, b[2]]], 0.03, TONE.chalk, 0.12, 0.08); }
  for (const l of threat) { m.dashes(l.pts.slice(8), 0.028, TONE.ember, 0.35, 0.25); m.ring(l.to[0], l.to[1], l.to[2], 0.34, 0.04, TONE.ember, 0.35, 12, t * 0.4); m.cross(l.to[0], l.to[1], l.to[2], 0.17, 0.04, TONE.ember); if (!live.ghosts.length && l.text) tag(l.to[0], l.to[1] + 1.9, l.to[2], l.text, 'schedule', true); }
  for (const x of s.secret ? [] : s.engines ?? []) { if (x.shots?.length) continue; const z = x.from ?? x.z, dx = b[0] - x.x, dz = b[2] - z, L = Math.hypot(dx, dz) || 1; if (onWheels(x.type)) for (let i = 0; i < 6; i++) { const k = 2.4 + i * 0.8 + ((t * 0.4) % 0.8); m.chevron(x.x + (dx / L) * k, 0.05, z + (dz / L) * k, dx / L, dz / L, 0.35, 0.06, TONE.ember); } if (!live.ghosts.length) tag(x.x, x.type === 'bastion' ? 9.2 : x.type === 'tower' || x.type === 'trebuchet' ? 4.6 : 2.4, z, label(x.id), 'danger'); }
  const p = g.bp.pieces.find(x => x.id === g.sel), u = g.bp.units?.find(x => x.id === g.sel); const many = !live.hide && picked.size > 1;
  if (many && u) { let [x, y, z] = [0, 0, 0]; for (const v of g.bp.units) if (picked.has(v.id)) { m.brackets(personBox(v), 0.02, 0.03, TONE.ochre); x += v.x / picked.size; z += v.z / picked.size; y = Math.max(y, v.y); } tag(x, y + 2.4, z, `${picked.size} people`); }
  else if (many) { for (const x of g.bp.pieces) if (x.kind === 'moat' && picked.has(x.id)) m.rim(obb(x), 0.04, TONE.ochre); const all = g.bp.pieces.filter(x => picked.has(x.id)), b = boundsOf(all); if (all.some(x => x.kind !== 'moat')) m.brackets(b, 0.08, 0.04, TONE.ochre); tag(b.c[0], b.c[1] + b.h[1] + 0.5, b.c[2], `${picked.size} pieces`); }
  if (p && !live.hide) { if (!many) { const o = obb(p); if (p.kind === 'moat') m.rim(o, 0.05, TONE.ochre); else m.brackets(o, 0.05, 0.03, TONE.ochre); if (!live.tuning) tag(p.x, p.y + sizeOf(p)[1] / 2 + 0.5, p.z, pieceLabel(p.id,p)); } if (p.kind === 'rocks') m.ring(p.x, p.y - 0.15, p.z, 2.2, 0.04, TONE.verd, 0.4, 20); }
  if (u && !live.hide && !many) { m.brackets(personBox(u), 0.02, 0.03, TONE.ochre); if (!live.tuning) tag(u.x, u.y + 2.2, u.z, humanName(u) ?? label(u.id)); }
  if (g.tool === 'select' && !live.hide) triggerMarks(m, tag, g.bp, s, picked);
  handMarks(m, tag, s, q);
}
/** Where to take hold of a tripwire, plate or lever, and where it is going. */
function triggerMarks(m: Marks, tag: Tag, bp: Blueprint, s: Scenario, picked: ReadonlySet<string>) {
  const hot = live.trigger, to = live.slide, grip = (h: { at: V3 }, lift: number, r: number, c: typeof TONE.ochre) => m.ring(h.at[0], h.at[1] - lift + 0.05, h.at[2], r, 0.055, c, 0, 20);
  if (hot && to) { const c = to.error ? TONE.ember : TONE.verd; if (to.line) m.dashes(to.line, 0.07, c, 0.3, 0.08); grip(to, hot.lift, 0.34, c); if (to.error) tag(to.at[0], to.at[1] + 0.9, to.at[2], to.error, 'danger', true); return; }
  for (const h of handles(bp, s)) { const on = h.key === hot?.key; if (!on && !picked.has(h.p)) continue; grip(h, h.lift, on ? 0.36 : 0.26, on ? TONE.verd : TONE.ochre); if (on && h.line) m.dashes(h.line, 0.07, TONE.verd, 0.3, 0.08); if (on) tag(h.at[0], h.at[1] + 0.6, h.at[2], 'Drag to move', 'good', true); }
}
/** What goes with the thing in hand: its price and the joints. */
function handMarks(m: Marks, tag: Tag, s: Scenario, q: Still) {
  const g = useGame.getState(), gh = live.ghosts; if (gh.length) guides(m, gh.length === 1 ? gh[0].piece : undefined, g.bp.pieces, s, g.snap); if (gh.length) { const bad = gh.find(x => x.error), a = bad ?? gh[gh.length - 1], o = a.piece ?? a.unit!;
    const quote = g.tag, error = quote?.error ?? bad?.error;
    const extra = treatment(0);
    const total = extra ? (quote?.breakdown ?? '') + (quote?.total ?? quote?.price ?? '') : quote?.total ?? quote?.price;
    const bottom = a.piece ? a.piece.y - aabbHalf(obb(a.piece))[1] : o.y;
    const text = [error ? '×' : '✓', total, Number(bottom.toFixed(2)) + ' m', extra && quote?.compare].filter(Boolean).join(' · ');
    for (const item of gh) {
      const thing = item.piece ?? item.unit!;
      const invalid = !!item.error || (!!error && !bad);
      const { x, z, yaw } = thing, angle = yaw * Math.PI / 180;
      const dx = Math.sin(angle), dz = Math.cos(angle);
      const shape = item.piece && obb(item.piece);
      const y = thing.y - (shape ? aabbHalf(shape)[1] : 0) + .055;
      const color = invalid ? TONE.ember : TONE.verd;
      let reach = .39;
      if (shape) {
        const radius = (x: number, z: number) => shape.ax.reduce((r, axis, i) => r + Math.abs(axis[0]*x + axis[2]*z) * shape.h[i], .055);
        const across = radius(dz, -dx); reach = radius(dx, dz);
        const corner = (u: number, v: number): V3 => [x + dz*across*u + dx*reach*v, y, z - dx*across*u + dz*reach*v];
        const edge = [corner(-1,-1), corner(1,-1), corner(1,1), corner(-1,1), corner(-1,-1)];
        for (let i = 1; i < edge.length; i++) m.bar(...edge[i-1], ...edge[i], .063, color);
      } else m.ring(x, y, z, reach, .065, color, invalid ? .4 : 0, 16);
      if (invalid) m.cross(x, y+.015, z, .31, .095, color);
      else if (item === a) m.chevron(x+dx*(reach+.46), y, z+dz*(reach+.46), dx, dz, .32, .105, TONE.verd);
    }
    const top = a.piece ? obb(a.piece) : null;
    const y = top ? top.c[1] + aabbHalf(top)[1] : o.y + 1.95;
    if (quote?.n) tag(o.x, y, o.z, text, error ? 'danger' : 'good', true);
    if (error && top) m.brackets(top, .05, .045, TONE.ember);
  }
  const tool = g.tool === 'fasten'; if (!tool && (!g.sel || live.hide)) return; const fast = new Map(g.bp.fastenings.filter(f=>!f.cable).map(f => [pairKey(f.a, f.b), f.kind])), kinds = new Map(g.bp.pieces.map(x => [x.id, x.kind])), kindOf = (id: string) => kinds.get(id);
  // shape tells the kind: square rope, cross iron, bar mortar, hollow ring nothing yet
  for (const c of q.spots) { const mine = c.a === g.sel || c.b === g.sel; if (!tool && !mine) continue; const k = pairKey(c.a, c.b), f = fast.get(k), can = canFasten(c, kindOf), hot = live.joint === k, [x, y0, z] = c.p, y = y0 + (c.b === 'ground' ? 0.12 : 0), w = hot ? 1.5 : 1; if (!can) { if (tool) m.bar(x - 0.04, y, z, x + 0.04, y, z, 0.05, TONE.dim); continue; } if (!f) m.ring(x, y, z, 0.13 * w, 0.03, TONE.chalk, 0, 8); else if (f === 'iron') m.cross(x, y, z, 0.12 * w, 0.055, TONE.ochre); else if (f === 'mortar') m.bar(x - 0.16 * w, y, z, x + 0.16 * w, y, z, 0.09, TONE.chalk); else m.bar(x - 0.08 * w, y, z, x + 0.08 * w, y, z, 0.16 * w, TONE.ochre); if (hot) tag(x, y + 0.5, z, f ? { rope: 'Rope', iron: 'Iron', mortar: 'Mortar' }[f] : 'Not fastened'); }
}
/** The grid around a piece in hand, and a line to each nearby piece it is in line with. */
function guides(m: Marks, p: Piece | undefined, all: Piece[], s: Scenario, snap: boolean) {
  if (!p || !snap) return; const R = 1.75, b = s.build, x0 = Math.round(p.x / 0.5) * 0.5, z0 = Math.round(p.z / 0.5) * 0.5; for (let x = x0 - R; x <= x0 + R; x += 0.5) for (let z = z0 - R; z <= z0 + R; z += 0.5) { const gx = Math.round(x / 0.5) * 0.5, gz = Math.round(z / 0.5) * 0.5; if (gx > b.x0 && gx < b.x1 && gz > b.z0 && gz < b.z1) m.bar(gx - 0.035, 0.03, gz, gx + 0.035, 0.03, gz, 0.07, TONE.chalk, 0.8); }
  for (const i of [0, 2] as const) { let best: Piece | null = null, d = 6; for (const q of all) { if (live.hide?.has(q.id)) continue; const a = [p.x, 0, p.z], c = [q.x, 0, q.z], n = Math.abs(a[2 - i] - c[2 - i]); if (Math.abs(a[i] - c[i]) < 0.006 && n > 0.3 && n < d) { d = n; best = q; } } if (best) { const y = Math.max(0.08, Math.min(p.y, best.y)); m.dashes([[p.x, y, p.z], [best.x, y, best.z]], 0.045, TONE.verd, 0.2, 0.1); } }
}
const R0: V3[] = [], under = new Float32Array(POSE);
/** Labels of a Dornak stand clear of the heads of its riders. */
const HEADS = 3.6;
/** The ring at the feet of someone selected is as full as they have wind left: green, then yellow once winded, then red once spent. */
function windRing(m: Marks, r: Recording, b: Recording['bodies'][number], tick: number) {
  const n = 20, wind = windAt(r, b, tick) ?? 1, full = Math.max(1, Math.ceil(wind * n)), w = windOf(wind), c = w === 'fresh' ? TONE.verd : w === 'winded' ? TONE.ochre : TONE.ember, on = rideOf(indexOf(r), b.id, tick), mount = on && tick < on.to ? r.bodies[indexOf(r).slot.get(on.on)!] : undefined;
  let [x, y, z] = [buf[0], buf[1] - 0.8, buf[2]], R = .42;
  // that of a vanguard on somebody's back lies round the feet of whoever carries them
  if (mount && pose(r, mount.slot, tick, frameAt(r, tick), under)) { [x, y, z] = [under[0], under[1] - mount.dims[0] - mount.dims[1] + .06, under[2]]; R = mount.dims[0] * 1.5; }
  for (let i = 0; i < n; i++) { const on = i < full, a = i / n * 6.2832 - 1.57, e = (i + 1) / n * 6.2832 - 1.57; m.bar(x + Math.cos(a) * R, y, z + Math.sin(a) * R, x + Math.cos(e) * R, y, z + Math.sin(e) * R, on ? .06 : .025, on ? c : TONE.dim); }
}
function runMarks(m: Marks, tag: Tag, r: Recording, tick: number, sel: string | null) {
  if (live.replayMark) {
    const [x,y,z] = live.replayMark;
    m.ring(x, y + .06, z, .52, .055, TONE.ochre, 0, 24);
    m.bar(x, y + .09, z, x, y + 5.2, z, .085, TONE.ochre);
    m.ring(x, y + 5.2, z, .26, .075, TONE.chalk, 0, 12);
  }
  const s = r.scenario, ix = indexOf(r), fi = frameAt(r, tick); if (s.objective) for(const b of s.watchBell?[s.bell,s.watchBell]:[s.bell]) { m.ring(b[0], b[1] + 0.035, b[2], s.ring, 0.04, TONE.chalk, 0, 48); const c = capLeader(r, tick,b===s.watchBell); if (c) { const n = Math.ceil(c.p * 48); for (let i = 0; i < n; i++) { const u = (i / 48) * 6.2832 - 1.57, v = ((i + 1) / 48) * 6.2832 - 1.57, q = s.ring - 0.16; m.bar(b[0] + Math.cos(u) * q, b[1] + 0.05, b[2] + Math.sin(u) * q, b[0] + Math.cos(v) * q, b[1] + 0.05, b[2] + Math.sin(v) * q, 0.2, TONE.ember); } tag(b[0], b[1] + 3.2, b[2], `Taking the bell ${Math.round(c.p * 100)}%`, 'danger'); } }
  const cheer = honoured(r, tick); if (cheer && tick - cheer.at >= CHEER.after) for (const id of cheer.ids) { const k = ix.slot.get(id); if (k !== undefined && alive(r.bodies[k], tick) && pose(r, k, tick, fi, buf)) tag(buf[0], buf[1] + 1.35, buf[2], 'Level up', 'good', true); }
  const village = useGame.getState().ledger;
  if (s.village && village && village.next <= 10 && village.next > 0) {
    tag((s.entry.x0 + s.entry.x1) / 2, 0.6, s.entry.z0, `Wave ${village.coming.n} approaching`, 'danger');
  }
  const land = (x: number, y: number, z: number, left: number, all: number, home: boolean, text: string) => { const c = home ? TONE.verd : TONE.ember, k = Math.max(0, Math.min(1, left / all)), R = 0.4 + k * 1.9; m.ring(x, y, z, R, home ? 0.04 : 0.07, c, 0.3, 24, tick * 0.01); m.ring(x, y, z, 0.4, 0.05, c, 0, 16); m.cross(x, y, z, 0.26, 0.05, c); if (!home) for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.2832 + 0.785; m.chevron(x + Math.cos(a) * (R + 0.12), y, z + Math.sin(a) * (R + 0.12), -Math.cos(a), -Math.sin(a), 0.2, 0.06, c); } if (!home) tag(x, y + 1.5, z, `${text} ${(left / HZ).toFixed(1)} s`, 'danger impact'); };
  for (let i = r.aims.length - 1, seen = ''; i >= 0; i--) { const a = r.aims[i]; if (a.tick > tick) continue; if (tick - a.tick > 1500) break; if (seen.includes(`|${a.id}|`)) continue; seen += `|${a.id}|`; const at = a.fireAt + a.flight * HZ; if (at < tick) continue; const big = ix.golemsAt(tick).some(b => { const p = placeAt(r, b.slot, fi); return !!p && Math.hypot(p[0] - a.target[0], p[2] - a.target[2]) < 2.5; }); /* a golem's middle is over people's heads, so its mark lies at its feet */ land(a.target[0], Math.max(0.06, a.target[1] - (big ? 2.29 : 0)), a.target[2], at - tick, Math.max(60, at - a.tick), a.side === 'home', 'Stone lands in'); }
  for (const x of s.impacts) { const at = tickOf(x.t), left = at - tick; if (left > 0 && left < 180) land(x.target[0], x.target[1], x.target[2], left, 180, false, 'Boulder lands in'); }
  const tg = targetAt(r, tick), ts = tg ? ix.slot.get(tg) : undefined; if (ts !== undefined && alive(r.bodies[ts], tick) && pose(r, ts, tick, fi, buf)) { const d = r.bodies[ts].dims, huge = r.bodies[ts].type === 'dornak', y = huge ? buf[1] - .97 : buf[1] - d[1] / 2 + 0.06, q = huge ? 2.2 : Math.max(d[0], d[2]) * 0.75; m.ring(buf[0], y, buf[2], q, 0.08, TONE.verd, 0.5, 8, tick * 0.012); for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.2832; m.bar(buf[0] + Math.cos(a) * (q + 0.1), y, buf[2] + Math.sin(a) * (q + 0.1), buf[0] + Math.cos(a) * (q + 0.5), y, buf[2] + Math.sin(a) * (q + 0.5), 0.08, TONE.verd); } tag(buf[0], buf[1] + (huge ? HEADS : d[1] / 2 + 0.9), buf[2], `Focus: ${humanName(r.bodies[ts]) ?? label(tg!)}`, 'good'); }
  const at = player.sent, age = at ? (performance.now() - at.at) / 1000 : 9; if (at && age < (at.ok === false ? 3 : 1.6)) { const on = at.foe ? ix.slot.get(at.foe) : undefined, [x, y, z] = (on !== undefined && placeAt(r, on, fi)) || at.p, c = at.ok === false || at.foe ? TONE.ember : at.ok ? TONE.verd : TONE.chalk; if (at.ok === false) { m.cross(x, y + 0.08, z, 0.35, 0.09, c); tag(x, y + 1.2, z, at.text, 'danger'); } else { m.ring(x, y + 0.08, z, 0.75 - Math.min(0.4, age * 0.5), 0.07, c, 0, 24); m.ring(x, y + 0.08, z, 0.12, 0.06, c, 0, 10); } }
  if (live.keg && useGame.getState().placing) { const [x, y, z] = live.keg; m.ring(x, y + .08, z, .24, .07, TONE.ember, 0, 14); m.ring(x, y + .08, z, POWDER.reach, .06, TONE.ember, .4, 28, tick * .01); }
  const band = squadOf(useGame.getState()), plan = live.drill, form = plan ?? drillOf(band);
  // the arrow shows which way the front looks, and while it is dragged out everyone's place is shown as well
  if (form) { const [x, y, z] = form.at, s = Math.sin(form.yaw), c = Math.cos(form.yaw), k = plan ? 1.5 : 1.1; m.chevron(x + s * k, y + .08, z + c * k, s, c, plan ? .42 : .28, .08, plan ? TONE.chalk : TONE.verd); if (plan) for (const [px, pz, yaw] of footing(band.length, plan)) { m.ring(px, y + .07, pz, .3, .05, TONE.chalk, 0, 14); m.chevron(px + Math.sin(yaw) * .5, y + .07, pz + Math.cos(yaw) * .5, Math.sin(yaw), Math.cos(yaw), .13, .04, TONE.chalk); } }
  for (const id of preyOf(r, band, tick)) { const k = ix.slot.get(id); if (k === undefined || !alive(r.bodies[k], tick) || !pose(r, k, tick, fi, buf)) continue; const d = r.bodies[k].dims, unit = r.bodies[k].kind === 'unit', q = unit ? Math.max(.42, d[0] * 1.5) : Math.max(d[0], d[2]) * .6, y = unit ? buf[1] - d[1] - d[0] + .07 : buf[1] - d[1] / 2 + .07; m.ring(buf[0], y, buf[2], q, .07, TONE.ember, .35, 12, tick * .012); }
  // orders given with Shift: from what they are at to each of the next
  for (const legs of laterOf(r, band, tick)) {
    let from: V3 | null = null; for (const [i, l] of legs.entries()) {
      const k = l.type === 'move' ? undefined : ix.slot.get(l.id ?? ''), at: V3 | null = l.type === 'move' ? [l.x, l.y, l.z] : l.type === 'blast' && l.at ? l.at : k === undefined || isDown(r, l.id!, tick) ? null : placeAt(r, k, fi); if (!at) continue; const c = l.type === 'move' && !l.fight ? TONE.verd : TONE.ember, y = l.type === 'move' || (l.type === 'blast' && l.at) ? at[1] + .08 : landHeight(s, at[0], at[2]) + .08;
      if (i) { m.ring(at[0], y, at[2], .34, .06, c, 0, 16); m.ring(at[0], y, at[2], .1, .05, c, 0, 8); } const to: V3 = [at[0], y, at[2]];
      if (from) { const L = Math.hypot(to[0] - from[0], to[2] - from[2]), n = Math.floor((L - .8) / .7); for (let j = 0; j < n; j++) { const a = (.5 + j * .7) / L, b = (.5 + j * .7 + .38) / L, p = (q: number): V3 => [0, 1, 2].map(x => from![x] + (to[x] - from![x]) * q) as V3; m.bar(...p(a), ...p(b), .06, c); } } from = to;
    }
  }
  for (const id of band) { const k = ix.slot.get(id); if (k !== undefined && pose(r, k, tick, fi, buf)) windRing(m, r, r.bodies[k], tick); }
  if (!sel) return; let o: (typeof r.bodies)[number] | undefined; for (const x of r.bodies) if (x && alive(x, tick) && (x.id === sel || (!o && rootId(x.id) === sel))) { o = x; if (x.id === sel) break; } if (!o || !pose(r, o.slot, tick, fi, buf)) return;
  const unit = o.kind === 'unit', huge = o.type === 'dornak', d = o.dims; Q.set(buf[3], buf[4], buf[5], buf[6]); put.c = [buf[0], buf[1], buf[2]]; put.h = huge ? [1.2, 1.4, 2.7] : unit ? [0.34, d[1] + d[0], 0.34] : o.kind === 'log' ? [d[0], d[1] / 2, d[0]] : o.kind === 'boulder' ? [d[0], d[0], d[0]] : [d[0] / 2, d[1] / 2, d[2] / 2]; for (let k = 0; k < 3; k++) put.ax[k] = V.set(...AX[k]).applyQuaternion(Q).toArray() as V3; if (huge) { put.c[0] -= put.ax[2][0] * .5; put.c[1] += .35; put.c[2] -= put.ax[2][2] * .5; } if (o.type === 'moat') m.rim(put, 0.05, TONE.ochre); else m.brackets(put, 0.06, 0.032, TONE.ochre); tag(buf[0], buf[1] + (huge ? HEADS : unit ? 1.35 : 0.75), buf[2], unit && !o.animal ? humanName(o) ?? label(o.id) : pieceLabel(o.id,o.fitting??r.blueprint.pieces.find(p=>p.id===sel)));
  if (!unit) return; const note = ix.note(o.id, tick, true), now = ix.note(o.id, tick); if (!note?.route || !now || ['fallen', 'recovering', 'down'].includes(now.state)) return; const R = note.route; let k = 0, best = 1e9; for (let i = 0; i < R.length; i += 3) { const e = Math.hypot(R[i] - buf[0], R[i + 2] - buf[2], (R[i + 1] - buf[1] + 0.87) * 0.5); if (e < best) { best = e; k = i; } }
  R0.length = 0; R0.push([buf[0], buf[1] - 0.8, buf[2]]); for (let i = k + 3; i < R.length; i += 3) R0.push([R[i], R[i + 1] + 0.09, R[i + 2]]); m.dashes(R0, 0.07, TONE.ochre, 0.3, 0.22); const z = R0.length; if (z > 2) { const a = R0[z - 2], e = R0[z - 1], L = Math.hypot(e[0] - a[0], e[2] - a[2]) || 1; m.chevron(e[0], e[1], e[2], (e[0] - a[0]) / L, (e[2] - a[2]) / L, 0.3, 0.08, TONE.ochre); }
}

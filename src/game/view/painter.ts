import { ramGrip } from './ramPush.ts';
import { InfernalHost } from './infernal.ts';
import { isInfernalKind } from '../../sim/roster.ts';
import { hypot2, hypot3 } from '../hypot.ts';
import {dropped,pinned} from './bearPose.ts';
import { atLens } from './cinema.ts';
import { Wildlife } from './wildlife.ts';
import { WargDuels } from './wargDuel.ts';
import { Golems, actAge, isAct } from './golem.ts';
import { ACT } from '../../sim/golem.ts';
import { Mounts } from './mounts.ts';
import { hung as dangling } from './wings.ts';
import { leaves, pikeOf, takesPike } from './pikework.ts';
import { makesRoom, standsBack, takesPost } from './sapwork.ts';
import { HoleArt, standsIn } from './holes.ts';
import { TornEarth } from './tornEarth.ts';
import { hollows } from './pitfall.ts';
import { lays } from './aslide.ts';
import { drawnAt, fits, follows, laidAt, type Hands, takesWork, workOf } from './crewWork.ts';
import { haulBar, haulOf, takesHaul } from './hauling.ts';
import { flingsAway, footingOf, takesFooting, type Footing } from './footing.ts';
import { aimOf } from './horseArcher.ts';
import { lanceOf, splinters } from './lance.ts';
import { spearOf } from './griffinSpear.ts';
import { tumble, unhorsed } from './unhorsed.ts';
import { creature } from './mountRig.ts';
import { Dornaks } from './dornakMotion.ts';
import { offItsBack } from './dornakCrew.ts';
import { act, legless, limbOf, lodged, lying, type Loss } from './golemLimbs.ts';
import { animal } from '../../sim/fittings.ts';
import { supple, type Bow } from '../../sim/timber.ts';
import { hingeSeat } from '../../sim/hinge.ts';
import { trackFor, railPose, type Track } from '../../sim/railCrossing.ts';
import {TimberArt} from './timberArt.ts';
import {anchorShift,timberAt} from '../recording.ts';
import { Stations } from './work.ts';
import { Footfalls, Strides } from './footfalls.ts';
import { ail, ailing } from './gait.ts';
import { cues, walksAs } from './folkCues.ts';
import { act as doing, forget } from './folkPoses.ts';
import { actorName, seedOf, villagerSeed } from './cast.ts';
import { ballModel, castleColor, Crumbs, GREAT_BALL, ROCK } from './crumbs.ts';
import { brokenOff, ShardArt } from './shardArt.ts';
import { outside, solid } from '../../sim/shards.ts';
import { fitKit, loadGear, loadKit, loadLances, type Part } from './field-kit.ts';
import { Retry } from './gltf.ts';
import { FIGURES, loadRetinue } from './retinue.ts';
// Draws every body of a blueprint or a recording at one moment. Nothing here keeps React state or allocates per frame.
import { lookOf } from './variety.ts';
import * as THREE from 'three';
import { isKnight, sizeOf, shapeOfPart, RACK, ARCH, SPEC, trapDepletion, isBuilding, aabbHalf, contacts, obb, pairKey, pieceQ, rimBoxes, tilted, treads, type Blueprint, type Box, type BuildingKind, type OBB, type Piece, type Scenario, type Unit, type V3 } from '../../sim/model.ts';
import { HZ, ENGINE, STRIDE, QP, QS, type BodyMeta, type EngineType, type SimEvent } from './types.ts';
import { loadVessels } from './vessels.ts';
import { barrelStave, loadCart, loadWorkshop, type Stonewatch } from './stonewatch.ts';
import { bays } from '../../sim/masonry.ts';
import { stones, stoneColor } from '../../sim/ashlar.ts';
import { ANIM, QQ, SAMPLE } from '../../sim/tune.ts';
import { ZUP, hash, qmul, rot } from '../../sim/math.ts';
import { bodySpikes, spikeSpots } from '../../sim/spikes.ts';
import { sole } from './contact.ts';
import { HEWS, hewsAt, stoopOf } from './lowcut.ts';
import { Notches } from './notch.ts';
import { TearArt } from './tearArt.ts';
import { placed } from './timberSkin.ts';
import { cutInset, fireStage, groan, heaveAt } from './response.ts';
import { blowWay, capLeader, fireLevel, momentum, since, POSE, alive, frameAt, indexOf, pose, rootId, tieKey, type Index, type Recording } from '../recording.ts';
import { bodyShape, hulk } from '../../sim/roster.ts';
import { SHIELDS } from '../../sim/shields.ts';
import { Batch, HOME, pen } from './batch.ts';
import { fxSmooth, fxCloth } from './material.ts';
import { isRough, loadRough } from './roughRock.ts';
import { Launch } from './launch.ts';
import { LadderGrips } from './ladder-grips.ts';
import { tempo } from './shooting.ts';
import { careHands } from './firstAid.ts';
import { handsOn } from './bastion.ts';
import { towerBuild, isTower } from '../../sim/belfry.ts';
import { TowerCrossing, landingAt, CrewGrips, EngineArt, joint, WheelTrack } from './engines.ts';
import { BuildingArt } from './buildings.ts';
import { RUNS_ON } from './combat.ts';
import { Duels, faceOpponent, shielded } from './duels.ts';
import { DWARF } from './dwarfBlows.ts';
import type { Drawn as Struck } from './bigFoes.ts';
import { RockTransfers } from './rocks.ts';
import { loadBlood } from './blood.ts';
import { loadSkins, type Skins } from './roofSkins.ts';
import { roofOver, weightOver } from './crush.ts';
import { dragged, elbowRoom, hunting, standOff } from './bites.ts';
import { driven, struckBack } from './mauled.ts';
import { riddenOf, thrownOn, under } from './ridden.ts';
import { drives, falling, laid, near, plain, shotOf, sooner } from './shot.ts';
import { HELD, dread, hurtled, steady, flungLow, lifted, topples, spun, bowled, bumped, crash, grounded, shoved, swept, underfoot } from './deaths.ts';
import { logsAt } from './overlog.ts';
import { LamePose } from './trollLame.ts';
import { poised, takesKnife } from './knifework.ts';
import { gripOf, hookOf, riseOf, ropeOver } from './rope.ts';
import { threw } from './grapplePoses.ts';
import { beforePickup, club, clubPose, inHands, ripping, takesClub } from './clubwork.ts';
import { holdsAt } from './ropework.ts';
import { StaffFall } from './staffFall.ts';
import { PlateRise } from './plateRises.ts';
import { LIMPS, PALES, Rises, stirred, TURNED, WAKES } from './rises.ts';
import { PickFall } from './sapperMoves.ts';
import { GiantFall } from './giantFall.ts';
import { brawlAt, woundIn } from './brawl.ts';
import { GOES, guardLeft, rideOf, shaking, struggleAt, type Backs } from './riding.ts';
import { swatAt, tossAt } from './toss.ts';
import { flung, headingOf } from './duel.ts';
import { kneels, tornOff, WHOLE } from './creatureLimbs.ts';
import { missing } from './beastLame.ts';
import { OverWall } from './overWall.ts';
import { slumps, WRING, cleft, fateAt, lyingAt } from './gore.ts';
import { ablaze, flamesOn, type Blaze } from './ablaze.ts';
import { faces, swats } from './swarmed.ts';
import { HEAVY, felledOf } from './plateFell.ts';
import { PlateFall, PlateWin } from './plateFinish.ts';
import { ROUND, keepStance, leaveStance } from './stance.ts';
import { wargStride } from './wargRig.ts';
import { dying } from './wargDeath.ts';
import { acting, beheading, drawnAs, endOf, readies, shutsLeft, type Drawn } from './headsman.ts';
import { PeopleArt, buildOf, newWalk, shoulderSword, type Walk } from './people.ts';
import { headed } from './soldier.ts';
import { activeWounds } from '../condition.ts';
import { isLimb, type Wound } from '../../sim/wounds.ts';
import * as G from './shapes.ts';
import { hardware,drawGear,trackLeft } from './gearArt.ts';
import { Bits } from './bits.ts';
import { BITS, bitMiddle, bitOf, type BitKind } from '../../sim/wreckage.ts';
import { ruinOf } from '../../sim/ruins.ts';
import { burstBand, burstRope, crumble, facing, kick, thrown, type Seat } from './joinBreak.ts';

/** How see-through a roof goes, 1 being gone. */
const CLEAR = 0.74;
/** A body at rest: something in the blueprint, a ghost under the cursor, or a gallery exhibit. */
export interface Thing { meta: BodyMeta & { cargo?: string; grate?: boolean }; pose: Float32Array; wear?: number; tone?: number }
/** tone: 0 normal, 1 allowed, 2 not allowed, 3 missing, 4 selected, 5 blocked */
export interface Flame { /** one more flame of a fire that has a glow, smoke and sparks already */ licks?: boolean; source?: string; stage?: number; x: number; y: number; z: number; k: number; r: number; seed: number }
export interface PaintState {
  time: number; dt: number; tick: number; rec: Recording | null; still: Thing[]; ghosts: Thing[]; blueprint: Blueprint; ties: Tie[];
  sel: string | null; target: string | null; overlay: boolean; only: Set<string> | null; wind: number; hide: ReadonlySet<string> | null; /** everything selected along with `sel` */ picked?: ReadonlySet<string>;
  /** the film camera: whoever it would go through fades, see atLens */
  lens: THREE.Vector3 | null;
  /** whose eyes the camera sits behind */
  eyes?: { id: string; m: THREE.Matrix4; on: boolean } | null;
  /** nothing of the castle over this height is drawn, to look at the floor below */
  cut?: number;
  /** a film shows no rings that tell the sides apart */
  bare?: boolean;
  /** where the selected barracks sends its soldiers */
  flag?: V3 | null;
}
const PLAIN = new THREE.Color('#ffffff');
const OPEN_AIR = new Set(['bolt', 'boulder', 'bell', 'ladder']);
const blockTint = new THREE.Color(), MIDDLE: V3 = [0, 0, 0];
/** The bed of a wheel cart is older and darker than fresh planks. */
const DECK = new THREE.Color('#74503b');
/** Whoever lay where one of the risen came from, with `at` left as he lay then. */
function corpseOf(r: Recording, z: BodyMeta, at: Float32Array) {
  const f = frameAt(r, z.born), o = pose(r, z.slot, z.born + 2, frameAt(r, z.born + 2), at) ? [at[0], at[2]] : undefined; let near = 1, best: BodyMeta | undefined; if (!o) return;
  for (const c of r.bodies) if (c?.kind === 'unit' && c !== z && c.type !== 'zombie' && !hulk(c.type) && c.slot >= 0 && c.born < z.born && c.died >= z.born && pose(r, c.slot, z.born, f, at) && Math.floor(at[8] + 1e-3) === ANIM.down) { const d = hypot2(at[0] - o[0], at[2] - o[1]); if (d < near) { near = d; best = c; } }
  if (best) pose(r, best.slot, z.born, f, at); return best;
}
/** Got up again at the call of a necromancer: nothing is left lying there. */
const risen = (r: Recording, b: BodyMeta, at: ArrayLike<number>) => r.bodies.some(z => { if (z?.type !== 'zombie' || Math.abs(z.born - b.died) > 2) return false; const f = r.frames[frameAt(r, z.born + 2)], o = z.slot * STRIDE; return z.slot < f.n && hypot2(f.xf[o] / QP - at[0], f.xf[o + 2] / QP - at[2]) < 1; });
const meta = (id: string, kind: BodyMeta['kind'], dims: V3, type?: BodyMeta['type'], side: BodyMeta['side'] = 'home', frame = false): BodyMeta => ({ slot: -1, id, parent: null, kind, dims, born: 0, died: Infinity, frame, cut: [false, false], type, side });
const at = (p: V3, q: readonly number[], aux = 0) => { const a = new Float32Array(POSE); a.set(p); a.set(q, 3); a[8] = aux; a[9] = 1; return a; };
export function pieceThing(p: Piece, tone = 0): Thing {
  const s = SPEC[p.kind], dims = sizeOf(p), q = pieceQ(p), log = shapeOfPart(p) === 'log', post = p.kind === 'post';
  if(p.gear)return {meta:{...meta(p.id,'board',dims,p.kind),fitting:p},pose:at([p.x,p.y,p.z],q),wear:p.wear,tone};
  if (p.cargo) return { meta: { ...meta(p.id, 'stone', dims, p.kind), cargo: p.cargo }, pose: at([p.x, p.y, p.z], q), wear: p.wear, tone };
  if (p.sling?.deadfall === 'grate') return { meta: { ...meta(p.id, 'board', dims, p.kind), grate: true }, pose: at([p.x, p.y, p.z], q), wear: p.wear, tone };
  return { meta: { ...meta(p.id, shapeOfPart(p), log ? (post ? [dims[0]/2, dims[1], dims[0]/2] : [dims[1]/2, dims[0], dims[1]/2]) : dims, p.kind), cord: p.mounted ? .4 : undefined, round: p.round, slate: p.slate, rim: p.rim, spikes: bodySpikes(p) }, pose: at([p.x, p.y, p.z], log && !post ? qmul(q, ZUP) : q, isBuilding(p.kind) ? 1 : trapDepletion(p)), wear: p.wear, tone };
}
const tilt = new THREE.Quaternion();
export const unitThing = (u: Unit, tone = 0): Thing => { const {r,hh} = bodyShape(u.kind); const t = { meta: meta(u.id, 'unit', [r,hh,r], u.kind), pose: at([u.x, u.y + r + hh + .02, u.z], [0, Math.sin((u.yaw * Math.PI) / 360), 0, Math.cos((u.yaw * Math.PI) / 360)]), tone }; t.pose[9] = u.hp !== undefined ? Math.min(1, u.hp / 3) : 1; return t; };
export function stillThings(bp: Blueprint, s: Scenario): Thing[] {
  const b = s.bell, log = (id: string, d: V3, p: V3, q: readonly number[]) => ({ meta: meta(id, 'log', d, undefined, 'home', true), pose: at(p, q) });
  return [
    ...bp.pieces.filter(p=>!p.inactive).map(p => pieceThing(p)), ...(bp.units ?? []).map(u => unitThing(u)),
    ...(bp.rubble ?? []).map(r => ({ meta: { ...meta(r.id, r.kind, r.dims, r.from), wreckPart:r.wreckPart, round:r.round, spikes:r.spikes, shard:r.shard, cut: r.cut, ends: r.ends }, pose: at(r.p, r.q), wear: r.wear })),
    ...(s.secret ? [] : s.engines ?? []).map(e => { const z = e.from ?? e.z, tall = isTower(e.type) && e.storeys ? { storeys: e.storeys } : undefined, d = tall && isTower(e.type) ? towerBuild(e.type, e.storeys).dims : ENGINE[e.type].dims, a = e.yaw !== undefined ? (e.yaw * Math.PI) / 180 : Math.atan2(b[0] - e.x, b[2] - z); return { meta: { ...meta(e.id, 'engine', d, e.type, 'raid'), ...tall }, pose: at([e.x, d[1] / 2, z], [0, Math.sin(a / 2), 0, Math.cos(a / 2)]) }; }),
    ...[b, ...(s.watchBell ? [s.watchBell] : [])].flatMap((b, i) => {
      const prefix = i ? 'east-' : '';
      return [
    log(prefix + 'frame-post-1', [0.2, 2.4, 0.2], [b[0] - 0.95, b[1] + 1.2, b[2]], [0, 0, 0, 1]), log(prefix + 'frame-post-2', [0.2, 2.4, 0.2], [b[0] + 0.95, b[1] + 1.2, b[2]], [0, 0, 0, 1]), log(prefix + 'frame-beam-1', [0.15, 2.4, 0.15], [b[0], b[1] + 2.55, b[2]], ZUP),
    { meta: meta(prefix + 'bell', 'bell', [0.36, 0.7, 0.36]), pose: at([b[0], b[1] + 1.85, b[2]], [0, 0, 0, 1]) },
      ];
    }),
  ];
}

// ---- fastenings, each fixed to the piece it hugs ----
type TieShape = 'hinge' | 'hingeLeaf' | 'swivel' | 'collar' | 'rope' | 'strap' | 'footRope' | 'footIron' | 'mound' | 'loopRope' | 'loopIron' | 'mortar';
interface TiePart { groundY?: number; host: string; shape: TieShape; along: number; local: THREE.Matrix4 }
export interface Tie { key: string; parts: TiePart[] }
export function makeTies(bp: Blueprint, terrain: Box[]): Tie[] {
  const byId = new Map(bp.pieces.map(p => [p.id, p])), spot = new Map(contacts(bp.pieces, terrain).map(c => [pairKey(c.a, c.b), c.p])), one = new THREE.Vector3(1, 1, 1);
  const frame = (p: Piece) => { const t = pieceThing(p).pose; return new THREE.Matrix4().compose(new THREE.Vector3(t[0], t[1], t[2]), new THREE.Quaternion(t[3], t[4], t[5], t[6]), one); };
  const roped = new Set<string>();
  return bp.fastenings.flatMap(f => {
    if (f.cable) return [];
    const p = spot.get(pairKey(f.a, f.b)), a = byId.get(f.a), b = f.b === 'ground' ? null : byId.get(f.b); if (!p || !a || a.sling || b === undefined) return [];
    const parts: TiePart[] = [], P = new THREE.Vector3(...p), iron = f.kind === 'iron';
    let deck: string | undefined;
    if (f.hinge) {
      // Keep the barrel attached to the leaf. Its support may be split
      // into several pieces during a siege, or the rope alone may be cut.
      const { leaf, at } = hingeSeat(a, b, p, f.stops);
      P.set(...at);
      const [length, thick, width] = sizeOf(leaf);
      const span = leaf.kind === 'plank' ? width + .08 : Math.max(.48, width + .16);
      const local = new THREE.Matrix4().compose(P, new THREE.Quaternion(...pieceQ(leaf)),
        new THREE.Vector3(1, 1, span)).premultiply(frame(leaf).invert());
      parts.push({ host: leaf.id, shape: 'hinge', along: local.elements[shapeOfPart(leaf) === 'log' ? 13 : 12], local });
      if (leaf.kind === 'plank' && !leaf.gear) {
        // Straps run from the axle along the top of the deck.
        const x = local.elements[12], end = Math.abs(x) > length / 2 - .05;
        const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), x > 0 ? Math.PI : 0);
        deck = leaf.id;
        parts.push({ host: leaf.id, shape: 'hingeLeaf', along: x, local: new THREE.Matrix4().compose(
          new THREE.Vector3(end ? Math.sign(x) * length / 2 : x, thick / 2, 0), turn, new THREE.Vector3(1, thick, width)) });
      }
    } else if (f.pivot) {
      const half = (q: Piece) => { const d = [...sizeOf(q)].sort((x, y) => x - y); return d[0] / 2; };
      const size = THREE.MathUtils.clamp(1.15 * Math.min(half(a), b ? half(b) : Infinity), .13, .4);
      const local = new THREE.Matrix4().compose(P, new THREE.Quaternion(), new THREE.Vector3(size, size, size)).premultiply(frame(a).invert());
      parts.push({ host: a.id, shape: 'swivel', along: local.elements[shapeOfPart(a) === 'log' ? 13 : 12], local });
    }
    if (f.kind === 'mortar') {
      const m = frame(a), inv = m.clone().invert(), l = P.clone().applyMatrix4(inv), box = new THREE.Matrix4();
      if (a.kind === 'wedge' || b?.kind === 'wedge') {
        // A foot bed is concealed by the stone. A full block-sized plate
        // here would jut out onto the walkway. Only show radial seams.
        if (a.kind !== 'wedge' || b?.kind !== 'wedge' || Math.abs(l.z) > .2) return [];
        const side = Math.sign(l.x) || 1, scale = sizeOf(a)[1] / ARCH.thick;
        const x = ARCH.outerChord * (1 + ARCH.taper) / 4;
        box.compose(new THREE.Vector3(side * x * scale, 0, 0),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * Math.PI / (2 * ARCH.n)),
          new THREE.Vector3(.032, .49 * scale, .48));
      } else {
        const A = obb(a), ha = aabbHalf(A), square = (q: Piece) => !tilted(q) && q.yaw % 90 === 0, c = [p[0], p[1], p[2]], s = [0, 0, 0];
        if (b && square(a) && square(b)) { const B = obb(b), hb = aabbHalf(B); for (let i = 0; i < 3; i++) { const lo = Math.max(A.c[i] - ha[i], B.c[i] - hb[i]), hi = Math.min(A.c[i] + ha[i], B.c[i] + hb[i]); c[i] = (lo + hi) / 2; s[i] = hi - lo > 0.07 ? hi - lo - 0.018 : 0.042; } }
        else {
          const q = b && sizeOf(b)[0] < sizeOf(a)[0] ? b : a, d = sizeOf(q);
          s[0] = d[0] - 0.01; s[1] = 0.05; s[2] = d[2] - 0.01;
          c[0] = b ? p[0] : a.x; c[2] = b ? p[2] : a.z;
        }
        const turn = b && square(a) && square(b) ? new THREE.Quaternion() : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (a.yaw * Math.PI) / 180); box.compose(new THREE.Vector3(...c), turn, new THREE.Vector3(...s)).premultiply(inv);
      }
      parts.push({ host: a.id, shape: 'mortar', along: l.x, local: box });
    } else for (const h of b ? [a, b] : [a]) {
      const shape = shapeOfPart(h); if ((shape !== 'log' && shape !== 'board') || h.id === deck) continue; const m = frame(h), l = P.clone().applyMatrix4(m.clone().invert()), s = sizeOf(h);
      // round the beam under a roof that the post stands against, not round the whole roof
      if (h.kind === 'roof') { parts.push({ host: h.id, shape: iron ? 'loopIron' : 'loopRope', along: l.x, local: new THREE.Matrix4().compose(new THREE.Vector3(THREE.MathUtils.clamp(l.x, 0.12 - s[0] / 2, s[0] / 2 - 0.12), 0.06 - s[1] / 2, l.z), new THREE.Quaternion(), new THREE.Vector3(1, 0.13, 0.2)) }); continue; }
      if (h.kind === 'merlon' && b && (h === a ? b : a).kind !== 'plank' && Math.abs(l.y) < s[1] / 2 - 0.05) continue; // side by side: the post has the rope round it
      if (h.kind === 'merlon' && b && l.y < 0.05 - s[1] / 2) { if (roped.has(h.id)) continue; roped.add(h.id); l.x = 0; } // it stands across two boards, and one rope over it is enough
      if (shape === 'board') { const edge = Math.max(0,s[0]/2-.1), x = THREE.MathUtils.clamp(l.x, -edge, edge); parts.push({ host: h.id, shape: iron ? 'loopIron' : 'loopRope', along: x, local: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, 0), new THREE.Quaternion(), new THREE.Vector3(1, s[1], s[2])) }); continue; }
      const post = h.kind === 'post', L = post ? s[1] : s[0], r = post ? s[0] / 2 : s[1] / 2, up = new THREE.Vector3(0, 1, 0).transformDirection(m).y, foot = !b && !f.hinge && !f.pivot && Math.abs(up) > 0.3, y = foot ? (up > 0 ? -L / 2 : L / 2) : THREE.MathUtils.clamp(l.y, -L / 2 + 0.14, L / 2 - 0.14);
      const turn = new THREE.Quaternion(); if (foot && up < 0) turn.set(1, 0, 0, 0); const local = new THREE.Matrix4().compose(new THREE.Vector3(0, y, 0), turn, new THREE.Vector3(r * 1.01, 1, r * 1.01));
      // A diagonal brace needs a level shoe. Tilting the pegs with the
      // timber used to leave the upper pair hovering over the soil.
      if (foot && (h.kind === 'brace' || tilted(h))) {
        parts.push({host: h.id, shape: iron ? 'footIron' : 'footRope', along: y, local, groundY: p[1]});
        parts.push({host: h.id, shape: 'mound', along: y, local, groundY: p[1]});
        continue;
      }
      parts.push({ host: h.id, shape: foot ? (iron ? 'footIron' : 'footRope') : iron ? (f.hinge || f.pivot ? 'strap' : 'collar') : 'rope', along: y, local }); if (foot && post) parts.push({ host: h.id, shape: 'mound', along: y, local });
    }
    return [{ key: tieKey(f), parts }];
  });
}

const UNDYED = new THREE.Color('#ffffff');
const C = Object.fromEntries(Object.entries(G.COL).map(([k, v]) => [k, new THREE.Color(v)])) as Record<keyof typeof G.COL, THREE.Color>, OIL = new THREE.Color('#3a2c1d'), BURNT = new THREE.Color('#463a2c');
/** Whose killing blow is no cut that runs on through. */
/** In or on the mound of the dead the body lies at any angle, and that is no fall. */
const tangled = (type: string | undefined, code: number) => type === 'zombie' && (code === ANIM.cower || code === ANIM.climb);
const THRUSTS = new Set<string | undefined>(['guard', 'zombie']);
/** Both arms at somebody's sides: how they are turned beside the chest and how far the elbows are bent. */
const HANGING = [-.06, 0, -.07, .996, -.48, -.06, 0, .07, .996, -.48], /** and of one who has just got up inside the wall */ STOOD = [.08, .36, -.13, .92, -.61, -.08, -.36, .13, .92, -.61], /** his left with a shield on it */ SHIELDED = [-.01, -.1, .26, .96, -1.65];
/** Who has something from public/reinforce-kit.glb about them, and whose flame is their own. */
const CARRIERS = new Set(['sapper', 'stealthGrappler', 'necromancer']), OWN_GLOW = new Set(['sapper', 'powderGoblin']);
/** Bundles drawn in a section that is filled up, in layers of five. */
const HEAP = 25, TILT = new THREE.Euler();
/** Up to so far above the ground the dead lie as they are thrown, and from there on as the battle has them. */ const LOW = .6, HIGH = 1.2, CRUMPLES = 14, LEANT = new THREE.Quaternion();
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), NEAR = new THREE.Vector3(), FACED = new THREE.Quaternion(), Z = new THREE.Vector3(), q2 = new THREE.Quaternion(), FLIPX = new THREE.Quaternion(1, 0, 0, 0), FLAT = new THREE.Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2), IDQ = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

// A short impulse with a smaller rebound. Always evaluate from replay time.
/** How high the foot end of somebody recorded is, `o` being where his height is kept. In the units of the recording. */
function footEnd(xf: ArrayLike<number>, o: number, legs: number) {
  const x = xf[o + 2], y = xf[o + 3], z = xf[o + 4], w = xf[o + 5];
  return xf[o] - legs * QP * (1 - 2 * (x * x + z * z) / (x * x + y * y + z * z + w * w || 1));
}
function vibration(age: number, frequency = .31, decay = 14) {
  return age < 0 || age >= decay * 5 ? 0 : Math.sin(age * frequency) * Math.exp(-age / decay);
}

/** Ticks the dead are still drawn for once the battle has let go of them. */
const LIE = 720;
/** Ticks walked again after a seek. */
const REHEARSAL = 240, /** and tick by tick, until nothing of where his boots stood before that is left in how he stands */ RETRACED = 600, /** and his arms with it for the last of them */ ARMED = 12;
const UNIT = new THREE.Matrix4(), BENT = new THREE.Matrix4(), TORN = new THREE.Quaternion(), OUT_HIGH = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2), OUT_LOW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), QUARTER = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
const LATELY = new Float32Array(POSE), HAND = new THREE.Vector3(), HOOK = new THREE.Vector3();
/** Roofs without their covering, and the coverings, empty until roofSkins.ts has the pictures. */
const roofSkins = () => { const at = [1, 2, 3].flatMap(d => [...[false, true].map(slate => [`${slate ? 'slates' : 'hides'}Bare${d}`, G.roofGeo(d, slate, true)] as const), ...['hide', 'slate'].flatMap(k => ['a', 'b'].map(o => [`${k}${d}${o}`, new THREE.BufferGeometry()] as const))]); return Object.fromEntries([...at, ['rag', new THREE.BufferGeometry()] as const].map(([k, g]) => [k, new Batch(g, { cap: 8 })])) as Record<keyof Skins['skins'] | `${'hides' | 'slates'}Bare${1 | 2 | 3}` | 'rag', Batch>; };
export class Painter {
  group = new THREE.Group(); engines = new EngineArt(); holes = new HoleArt(); uproots = new TornEarth(); people = new PeopleArt(); buildings = new BuildingArt(); flames: Flame[] = []; nFlames = 0; puffs: Flame[] = []; nPuffs = 0;
  private wildlife = new Wildlife(this.group); private wargs: WargDuels;
  private infernals = new InfernalHost(this.group);
  golems = new Golems(this.group);
  dornaks = new Dornaks(this.group);
  mounts = new Mounts(this.group);
  /** cold light from a golem's runes, for the yard's lamps */ glows: Flame[] = []; nGlows = 0;
  private detailed = false;
  private crowns = new Set<string>();
  private fitted = new Set<string>();
  private b = {
    // Mixed Sandbox teams can field identical models. Shape also encodes the side.
    allyMark: new Batch(new THREE.RingGeometry(.83,1,28).rotateX(-Math.PI/2), {
      mat:new THREE.MeshBasicMaterial({color:0x48e7cb,toneMapped:false}), cast:false, receive:false }),
    raidMark: new Batch(new THREE.RingGeometry(.80,1,4).rotateX(-Math.PI/2), {
      mat:new THREE.MeshBasicMaterial({color:0xff7954,toneMapped:false}), cast:false, receive:false }),
    ...hardware(),
    drum: new Batch(new THREE.BufferGeometry()), snarePost: new Batch(G.snareGeo(false,false)),
    peg: new Batch(new THREE.BufferGeometry()), mount: new Batch(new THREE.BufferGeometry()),
    caltrop: new Batch(new THREE.BufferGeometry(),{cap:96,cast:false}),
    noose: new Batch(new THREE.BufferGeometry()), crenel: new Batch(new THREE.BufferGeometry()),
    post: new Batch(new THREE.BufferGeometry()), beam: new Batch(new THREE.BufferGeometry()),
    brace: new Batch(new THREE.BufferGeometry()), roller: new Batch(new THREE.BufferGeometry()),
    ashlar: new Batch(new THREE.BufferGeometry()), great: new Batch(new THREE.BufferGeometry()),
    west: new Batch(new THREE.BufferGeometry()), east: new Batch(new THREE.BufferGeometry()), lintel: new Batch(new THREE.BufferGeometry()),
    log: new Batch(G.logGeo(), { cap: 256 }), frame: new Batch(G.frameGeo(), { cap: 8 }), splinter: new Batch(G.splinterGeo(), { cap: 64, cast: false }), spike: new Batch(G.spikeGeo(), { cap: 64 }), stone: new Batch(G.stoneGeo(), { cap: 256 }), ringStone: new Batch(G.ringStoneGeo()), wedge: new Batch(G.wedgeGeo(), { cap: 32 }),
    ...roofSkins(),
    hides1: new Batch(G.roofGeo(1, false), { cap: 8 }), hides2: new Batch(G.roofGeo(2, false), { cap: 8 }), hides3: new Batch(G.roofGeo(3, false), { cap: 8 }), slates1: new Batch(G.roofGeo(1, true), { cap: 8 }), slates2: new Batch(G.roofGeo(2, true), { cap: 8 }), slates3: new Batch(G.roofGeo(3, true), { cap: 8 }),
    slates: new Batch(G.slateFloorGeo(), { cap: 64 }), merlon: new Batch(G.merlonGeo(), { cap: 16 }), deck: new Batch(G.deckGeo(4), { cap: 64 }), slab: new Batch(G.deckGeo(1), { cap: 32 }), boulder: new Batch(G.boulderGeo(), { cap: 32 }), ball: new Batch(new THREE.BufferGeometry(), { cap: 4 }), lump: new Batch(G.boulderGeo(), { cap: 24 }), rough0: new Batch(G.roughGeo(0), { cap: 8 }), rough1: new Batch(G.roughGeo(1), { cap: 8 }), rough2: new Batch(G.roughGeo(2), { cap: 8 }), bell: new Batch(G.bellGeo(), { cap: 2, mat: fxSmooth }), clapper: new Batch(G.clapperGeo(), { cap: 2 }),
    strand: new Batch(G.strandGeo(), { cap: 256 }), scrap: new Batch(G.scrapGeo(), { cap: 64 }), bent: new Batch(G.scrapGeo('#3d3935'), { cap: 16 }), sliver: new Batch(G.sliverGeo(), { cap: 256 }),
    rope: new Batch(G.ropeGeo(), { cap: 256, cast: false }), strap: new Batch(G.strapGeo(), { cap: 128, cast: false }), footRope: new Batch(G.footRopeGeo(), { cap: 64, cast: false }), footIron: new Batch(G.footIronGeo(), { cap: 64, cast: false }), mound: new Batch(G.moundGeo(), { cap: 64, cast: false }), loopRope: new Batch(G.loopGeo(false), { cap: 64, cast: false }), hinge: new Batch(G.hingeGeo(), { cap: 64, cast: false }), hingeLeaf: new Batch(G.hingeLeafGeo(), { cap: 32, cast: false }), collar: new Batch(G.collarGeo(), { cap: 64, cast: false }), swivel: new Batch(G.swivelGeo(), { cap: 32, cast: false }), loopIron: new Batch(G.loopGeo(true), { cap: 64, cast: false }), mortar: new Batch(G.mortarGeo(), { cap: 128, cast: false }),
    winch: new Batch(G.winchGeo(), { cap: 8 }), gate: new Batch(G.gateGeo(), { cap: 8 }), gateFrame: new Batch(G.gateFrameGeo(), { cap: 8 }), bridge: new Batch(G.bridgeGeo(), { cap: 4 }), bridgeFrame: new Batch(G.bridgeFrameGeo(), { cap: 4 }), link: new Batch(G.linkGeo(), { cap: 256, cast: false }),
    caltrops: new Batch(G.caltropsGeo(), { cap: 16, cast: false }), pitLid: new Batch(G.pitLidGeo(), { cap: 8, cast: false, mat: fxCloth }), pitHole: new Batch(G.pitHoleGeo(), { cap: 8, cast: false }), pitRim: new Batch(G.pitRimGeo(), { cap: 8, cast: false }), snare: new Batch(G.snareGeo(false), { cap: 16 }), snareUp: new Batch(G.snareGeo(true), { cap: 16 }), spill: new Batch(G.oilGeo(false), { cap: 8, cast: false }), oil: new Batch(G.oilGeo(), { cap: 8, cast: false }), sand: new Batch(G.sandGeo(), { cap: 8 }), fascine: new Batch(G.fascineGeo(), { cap: 64 }), causeway: new Batch(G.causewayGeo(), { cap: 16, cast: false }), fascineEdge: new Batch(G.fascineEdgeGeo(), { cap: 16, cast: false }), tread: new Batch(G.treadGeo(), { cap: 16, cast: false }), moatPlan: new Batch(G.moatPlanGeo(), { cap: 16, cast: false }), sandBags: new Batch(G.sandBagsGeo(), { cap: 8 }), hooks: new Batch(G.wallRackGeo(), { cap: 8 }), cord: new Batch(G.pullCordGeo(), { cap: 8 }), toggle: new Batch(G.toggleGeo(), { cap: 8 }), rack: new Batch(G.rackGeo(), { cap: 8 }), trip: new Batch(G.tripGeo(), { cap: 8, cast: false }),
    ladder: new Batch(G.ladderGeo(), { cap: 16 }), bolt: new Batch(G.boltGeo(), { cap: 16 }),
  };
  private bits = new Bits(this.b);
  private timber=new TimberArt(this.group);
  private readonly tears = new TearArt(this.group);
  private readonly notches = new Notches(this.group, b => this.timber.forget(b));
  private fi=0;
  private readonly duels = new Duels(); private readonly before = new Duels();
  private readonly rocks = new RockTransfers();
  private readonly rails = new LadderGrips();
  private readonly grips = new CrewGrips();
  private readonly steps = new Map<number,Footfalls>();
  private readonly strides = new Map<number,Strides>();
  private walker = '';
  private readonly earlier = new Float32Array(POSE);
  private readonly ills = (tick: number, hp: number) => {
    const ws = activeWounds(this.idx!, this.walker, tick, this.injuries);
    ailing(ws, hp < .67 && !ws.length, tick); ail.about = walksAs(this.idx!, this.walker, tick);
  };
  private follow(b: BodyMeta, w: Walk, tick: number, fi: number, seed: number) {
    const { rec } = this.s;
    let feet = this.steps.get(b.slot), stride = this.strides.get(b.slot);
    if (!feet) this.steps.set(b.slot, feet = new Footfalls());
    w.d = feet.at(rec!.frames, b.slot, fi, tick);
    if (b.type === 'golem' || !this.people.recorded || !this.idx) return;
    if (!stride) this.strides.set(b.slot, stride = new Strides());
    this.walker = b.id; w.told = true;
    stride.at(rec!.frames, b.slot, fi, tick, b.type!, seed, buildOf(b.type!, seed, (b.dims[0] + b.dims[1]) * 2 / 1.74), this.ills, w);
  }
  /** How someone faces the enemy in reach. Turns Q to them and moves V. */
  private onGuard(duels: Duels, slot: number, code: number, flop: number, tick: number, prog = .5) {
    const r = this.s.rec, d = r && flop < 1 && (code === ANIM.strike || code === ANIM.move || code === ANIM.shield || code === ANIM.sweep || shielded(r.bodies[slot].type, code, prog)) ? duels.get(slot) : undefined;
    if (!r || !d) return;
    // whoever has a vanguard on their back turns with him up there, and does not turn round to him
    const ride = this.idx && rideOf(this.idx, r.bodies[slot].id, tick); if (ride && tick < ride.to + GOES + 14) return; // and the fight he put up there is over by then
    // Knocked off their feet, they are back on guard as they get up.
    // The guard goes with the first lean: held until he is half way over, it would let him snap down in a few ticks.
    const tips = 1 - this.upright(Q); if (tips > .02) { const up = 1 - THREE.MathUtils.smoothstep(tips, .02, .5); d.ready *= up; d.turn *= up; d.weight *= up; d.guard *= up; if (flop > .05) d.swing = d.bite = undefined; }
    if (this.plate.by > 0 || this.plateWin.by > 0) { const up = 1 - Math.max(this.plate.by, this.plateWin.by); d.ready *= up; d.turn *= up; d.weight *= up; d.guard *= up; if (up < .5) d.swing = d.bite = undefined; }
    const left = this.idx ? guardLeft(this.idx, r.bodies[slot].id, tick) : 1; if (left < 1) { if (left <= 0) return; d.ready *= left; d.turn *= left; d.weight *= left; d.guard *= left; d.back *= left; d.aside *= left; }
    if (d.foe === 'batSwarm' && swats(r.bodies[slot])) return; // he does not spin after them, and one that darts in and out of reach does not have him jump on guard and off it again
    const by = r.bodies[slot].type === 'pikeman' ? leaves(r, slot, tick) : 1; if (by < 1) { NEAR.copy(V); FACED.copy(Q); } faceOpponent(d, Q, V); if (by < 1) { V.lerp(NEAR, 1 - by); Q.slerp(FACED, 1 - by); } d.enters = by; if (this.idx) driven(r, this.idx, d, slot, tick, V);
    const hit = d.lands, comes = d.comes, cut = (e?: typeof hit) => this.people.gore && e ? cleft(fateAt(r, r.bodies[e.to].id, Math.max(tick, e.tick)), e.tick) : undefined;
    d.cleave = cut(hit); d.cut = d.since! < RUNS_ON && code !== ANIM.sweep && !THRUSTS.has(r.bodies[slot].type) ? cut(d.last) : undefined; d.cloven = comes?.result === 'hit' ? cut(comes) : undefined;
    d.chop = !!hit && this.people.gore && r.bodies[slot].type === 'guard' && fateAt(r, r.bodies[hit.to].id, Math.max(tick, hit.tick))?.off === 'armL' /* the one across from his spear */ && fateAt(r, r.bodies[hit.to].id, Math.max(tick, hit.tick))!.tick === hit.tick;
    return d;
  }
  /** A hit nobody saw coming rocks whoever faces Q back on his heels for a moment. */
  private flinches(b: BodyMeta, duel: ReturnType<Painter['onGuard']>, code: number, flop: number, tick: number, w: Walk) {
    let to = 0;
    const hurts = code === ANIM.sweep || duel?.incoming?.result === 'hit' || duel?.hurt ? undefined : this.idx?.hurts.get(b.id);
    if (hurts) for (const t of hurts) { const u = (tick - t) / 22; if (u >= 0 && u < 1) to += (b.type === 'warg' ? flop > .1 ? 0 : -0.09 : b.type === 'necromancer' ? -.03 /* the rest is in his clip */ : b.type === 'sapper' ? 0 : -0.28) * Math.sin(u * Math.PI); }
    // A fight he is in shows the hit by itself. As that is over, or begins, he does not whip over to this.
    const since = Math.abs(tick - w.rockedAt), most = .045 * since; w.rocked = w.fresh || !(since < 6) ? to : w.rocked + THREE.MathUtils.clamp(to - w.rocked, -most, most); w.rockedAt = tick;
    if (w.rocked) Q.multiply(q2.setFromAxisAngle(U.set(1, 0, 0), w.rocked));
  }
  /** Puts whoever stands at V, facing Q, down on a deck that has gone from under him. Whether it did. */
  private lain(foot: Footing | undefined, flop: number, tall: number, w: Walk) {
    if (!foot?.lie) return false;
    if (flop) foot.lie *= THREE.MathUtils.smoothstep(this.upright(Q), .05, .6); if (foot.tuck && foot.lie < .5) foot.tuck *= 4 * foot.lie * (1 - foot.lie); lays(foot, V, Q, tall); this.people.slack = Math.max(this.people.slack, foot.lie); w.free = false; return true;
  }
  /** Whether a knight standing at V, facing Q, has a body at his feet: then the sword lies on his shoulder. */
  private overBody(down: boolean, tick: number) {
    U.set(0, 0, .45).applyQuaternion(Q); shoulderSword(this.s.rec && !down ? underfoot(this.s.rec, tick, V.x + U.x, V.y, V.z + U.z) : 0);
  }
  private lame = new LamePose(); private readonly fall = new GiantFall(); private readonly stood = new THREE.Vector3();
  private pulled = new Map<number, [number, number]>();
  /** See giantFall.ts. `at` and `turn` are his soles as the battle has them, and then as he is drawn. */
  private readonly slides = new StaffFall(); private readonly picks = new PickFall();
  /** Whether nothing crushes, throws or parts them as they die. */
  private whole(r: Recording, id: string) { const f = this.people.gore ? fateAt(r, id, this.s.tick) : undefined; return !f?.flat && !f?.flung && !f?.half && !f?.maul; }
  /** Struck by an arrow he stays on his feet for a moment, and then falls a little faster than the battle has him until both are at the same place. Returns how upright he is. */
  private shotDown(r: Recording, b: BodyMeta, shot: import('./shot.ts').Shot, onset: number, t: number, at: THREE.Vector3, turn: THREE.Quaternion, middle: THREE.Vector3, tall: number, floor: number, seed: number) {
    const a = this.fallStart, into = falling(shot, t), tick = onset + into * HZ, p = this.shotAt, step = drives(shot, t), k = THREE.MathUtils.smoothstep(t, shot.holds - .05, shot.holds + (shot.over ? .5 : .7)), end = onset + 110, rest = this.shotRest;
    this.stood.set(0, -tall / 2, 0).applyQuaternion(q2.set(a[3], a[4], a[5], a[6])); const x = a[0] + this.stood.x, z = a[2] + this.stood.z;
    if (into < t && pose(r, b.slot, tick, frameAt(r, tick), p)) turn.set(p[3], p[4], p[5], p[6]); steady(r, b.slot, onset, Math.min(tick, onset + t * HZ), turn);
    topples(r, b.slot, onset, turn, sooner(shot, into), seed, a[1]); laid(turn, shot, t); if (shot.over) { if (r.frames[r.frames.length - 1].tick >= end && pose(r, b.slot, end, frameAt(r, end), rest)) middle.set(middle.x + (rest[0] - middle.x) * (1 - THREE.MathUtils.smoothstep(t, 1.5, 1.8)), middle.y, middle.z + (rest[2] - middle.z) * (1 - THREE.MathUtils.smoothstep(t, 1.5, 1.8))); /* where he will lie, or he would slide there after he is down */ near(shot, middle); /* he goes over about his heels, and his feet stay where they are */ at.x = x + middle.x - shot.x; at.z = z + middle.z - shot.z; }
    at.x += (x - at.x) * (1 - k) + Math.sin(shot.way) * step; at.z += (z - at.z) * (1 - k) + Math.cos(shot.way) * step; const up = this.upright(turn); at.y = floor + b.dims[0] * (1 - up); return up;
  }
  private shotAt = new Float32Array(POSE); private shotRest = new Float32Array(POSE);
  private giantFalls(r: Recording, b: BodyMeta, w: Walk, onset: number, tick: number, at: THREE.Vector3, turn: THREE.Quaternion, tall: number, floor: number) {
    const a = this.fallStart, on = grounded(r, b.id), after = on === undefined ? -1 : tick - on; at.y += (tall * .104 - b.dims[0]) * (1 - Math.abs(this.upright(turn)));
    this.stood.set(0, -tall / 2, 0).applyQuaternion(q2.set(a[3], a[4], a[5], a[6])); this.stood.x += a[0]; this.stood.z += a[2];
    const yaw = Math.atan2(2 * (a[3] * a[5] + a[6] * a[4]), 1 - 2 * (a[3] * a[3] + a[4] * a[4])); if (b.type !== 'siegeGiant') { const falls = b.type === 'sapper' ? this.picks : this.slides; falls.at((tick - onset) / HZ, at, turn, this.stood, yaw, tall / 1.74, floor); leaveStance(w, ANIM.down, tick - onset, at, turn); return falls; }
    const fall = this.fall.at((tick - onset) / HZ, at, turn, this.stood, yaw, tall / 1.74, floor, after);
    leaveStance(w, ANIM.down, tick - onset, at, turn); return fall;
  }
  /** Whoever drags a heavy body along is heard at every pull. `pulls` counts them, or is how far it is through the one it is at. */
  private hauls(b: BodyMeta, pulls: number, tick: number, p: THREE.Vector3) {
    const was = this.pulled.get(b.slot); this.pulled.set(b.slot, [pulls, tick]); if (was && tick > was[1] && tick - was[1] < 8 && (Math.floor(pulls) > Math.floor(was[0]) || pulls < was[0] - .5)) this.people.noise('haul', b.type!, p.x, p.y, p.z, 0);
  }
  /** Tells the drawing what a troll has lost, and gives the way it gets about when that is a leg. It stands at V and faces Q. */
  private hobble(r: Recording, b: BodyMeta, tick: number, seed: number, flop: number, code: number, p: number) {
    const ls = this.people.maimed = hulk(b.type) && b.slot >= 0 ? tornOff(r, b.id, tick) : WHOLE;
    return b.type === 'troll' && ls.length && code !== ANIM.down ? this.lame.at(r, b, ls, tick, V, Q, (b.dims[0] + b.dims[1]) * 2 / 1.74, flop, code, p, seed) : undefined;
  }
  /** How far he leans into it as he starts, stops and turns. He stands facing Q. */
  private leans(r: Recording, slot: number, tick: number) {
    const lean = this.lean, i = frameAt(r, tick), older = r.frames[i - 2], o = slot * STRIDE; momentum(r, slot, i, lean);
    if (older && older.n > slot) { const yaw = 2 * Math.atan2(older.xf[o + 4], older.xf[o + 6]), turn = 2 * Math.atan2(Q.y, Q.w) - yaw; lean[1] -= .092 * Math.sin(turn); }
    return lean;
  }
  /** After a jump in the recording nobody knows where the boots were put down. Walk the last moments again, unseen. `exact`: tick by tick, on guard and leaning as he is seen in play, and he comes out just as if it had been played. It takes about nine milliseconds, so it is for the few who are in the middle of a death of headsman.ts. */
  private rehearse(b: BodyMeta, w: Walk, seed: number, at: Float32Array, exact = false) {
    const r = this.s.rec!, until = this.s.tick, tall = (b.dims[0] + b.dims[1]) * 2;
    this.plateWin.by = 0; this.people.rehearsing = true; const { whirl } = this.people, { nPrints } = this.overWall; this.people.whirl = [0, 0, 0];
    w.fresh = true; if (b.type === 'pikeman') w.from = NaN; // where his boots stood before the jump counts for nothing
    let last = -1, since = 0, climbed = -99;
    // Every third tick finds the right footing, and every single one in the last second finds just how they stand on it. A pikeman's boots stay down for longer than that, and those of a grappler for as long as she has knives to throw from the wall.
    const rooted = b.type === 'pikeman' ? 900 : b.type === 'stealthGrappler' ? 600 : 0;
    for (let t = Math.max(b.born, exact ? Math.floor(until) - RETRACED : until - (this.peeks ? 90 /* for a look at him in between: the whole walk takes too long for one picture */ : Math.max(REHEARSAL, rooted))), by = 1; t < until; t += by) {
      by = !exact && until - t > Math.max(60, rooted) ? 3 : 1;
      const fi = frameAt(r, t);
      if (!pose(r, b.slot, t, fi, at)) continue; faces(r, b, t, at); if (b.type === 'stealthGrappler') poised(r, b, t, at);
      const code = Math.floor(at[8] + 1e-3), upy = 1 - 2 * (at[3] * at[3] + at[5] * at[5]);
      if (code !== last) { last = code; since = t; }
      // The stance they fell from still shows in the first moments of the fall.
      if (code === ANIM.down && until - t < ROUND) { this.people.whirl = whirl; this.overWall.nPrints = nPrints; return void (this.people.rehearsing = false); }
      if (code === ANIM.down || code === ANIM.hide) { w.fresh = true; continue; }
      this.follow(b, w, t, fi, seed);
      Q.set(at[3], at[4], at[5], at[6]); V.set(0, -tall / 2, 0).applyQuaternion(Q); V.x += at[0]; V.y += at[1]; V.z += at[2];
      const flop = code === ANIM.crawl || tangled(b.type, code) ? 0 : THREE.MathUtils.clamp((.85 - upy) / .35, 0, 1);
      this.people.logs = logsAt(r, t, fi); this.people.dread = b.animal ? 0 : dread(r, b.id, b.slot, t);
      if (exact || until - t < Math.max(90, rooted)) this.before.prepare(r, this.idx!, t, fi, b.slot, this.peeks ? this.known - t : undefined); else this.before.clear();
      const heavy = this.gathers(r, b, at, t), win = this.plateWin, wins = !heavy && code !== ANIM.down && !this.getsUp(r, b, t, code) && win.ready(r, b, t), duel = this.onGuard(this.before, b.slot, code, heavy ? 0 : flop, t, at[8] - code); if (b.type === 'pikeman') this.flinches(b, duel, code, flop, t, w);
      const lame = this.hobble(r, b, t, seed, flop, code, at[8] - code);
      const job = b.side !== 'home' ? this.overWall.at(r, this.idx!, b, at, t, V, Q, seed, buildOf(b.type ?? 'footman', seed, tall / 1.74)) : undefined; this.people.slack = lame && !job ? lame.into : this.overWall.slack; if (job?.landed) climbed = t;
      const turned = b.side !== 'home' && !job && (code === ANIM.move || code === ANIM.carry) && this.rails.hold(b.slot)?.turns[t & 255]; if (turned) Q.premultiply(q2.setFromAxisAngle(U.set(0, 1, 0), turned));
      if (b.type === 'sapper') { const p = standsBack(r, b, t); V.x += p.x; V.z += p.z; V.y -= standsIn(r, at[0], at[1], at[2], t, code === ANIM.down ? .3 : b.dims[0] + b.dims[1]); }
      keepStance(w.stance, at, tall, V, Q);
      const gets = this.getsUp(r, b, t, code); this.people.low = undefined; if (gets) { this.getting(b, at, t); this.people.slack = this.rises.slack; } else if (heavy) { this.people.low = this.plate; this.people.slack = this.plate.slack; }
      let walks = this.speed(r, b.slot, fi); if (wins) { win.moves(V, Q); this.people.low = win; this.people.slack = win.slack; walks = Math.max(walks * (1 - win.by), win.speed); w.phase += win.walked; w.pace = Math.max(w.pace, win.speed); }
      /* whoever hangs in claws has no ground under the boots here either */ this.people.aloft = code === ANIM.cower && at[8] - code > .8; if (this.people.aloft) this.people.slack = 1;
      if (isKnight(b.type)) this.overBody(false, t); if (code !== ANIM.down) cues(r, this.idx!, b, t);
      if (b.type === 'stealthGrappler') takesKnife(r, this.idx, b.id, b.slot, t, at);
      const foot = b.animal || hulk(b.type) || job ? undefined : footingOf(r, b, t, code); takesFooting(foot); const haul = b.side !== 'home' ? haulOf(r, this.idx!, b, at, t, tall / 1.74, seed) : undefined; takesHaul(haul); this.lain(foot, flop, tall, w); if (b.type === 'pikeman') takesPike(pikeOf(r, b, t, code)); else if (b.type === 'sapper' && code === ANIM.strike) takesPost(r, b, t);
      takesClub(r, this.idx, b, t, code);
      this.people.paired = acting(r, b.slot, t); this.people.leansOn = careHands(r, this.idx!, b, at, code, t);
      // The last few with his arms and what he holds as well, where nobody sees it: how far that is kept off his own body goes on from one tick to the next.
      const arms = exact && until - t <= ARMED, look = arms ? { ...pen } : undefined, n = arms ? this.list.map(b => b.n) : undefined, was = this.people.hidden, heard = this.people.noises.length; if (arms) { this.people.rehearsing = false; this.people.hidden = true; }
      this.people.draw((b.type ?? 'footman') as 'footman', M.compose(V, Q, S.set(1, 1, 1)), job ? ANIM.climb : heavy && this.plate.by > .3 || wins && win.by > .3 || code === ANIM.carry && b.side !== 'home' ? ANIM.move : code, code === ANIM.shoot ? tempo(at[8] - code, seed) : at[8] - code, walks, w, t / HZ, by / HZ, seed, at[9],
        gets || heavy ? 0 : flop, this.s.wind, tall / 1.74, activeWounds(this.idx!, b.id, t, this.injuries), t, exact && flop < .1 && code === ANIM.move ? this.leans(r, b.slot, t) : undefined, undefined, haulBar(haul), lame ? undefined : duel, undefined, job ?? lame);
      if (arms) { this.people.rehearsing = true; this.people.hidden = was; this.people.noises.length = heard; this.list.forEach((b, i) => { b.n = n![i]; }); Object.assign(pen, look); }
      forget();
    }
    this.people.rehearsing = false; this.people.whirl = whirl; this.overWall.nPrints = nPrints;
    // Hands that went to a rail or a tool within the last moments are still on their way there.
    if (until - climbed < 18 && pose(r, b.slot, until, frameAt(r, until), at) && Math.floor(at[8] + 1e-3) === ANIM.move) { w.task = -2; w.busy = (until - climbed - 1) / HZ; w.arms.set(STOOD); if (SHIELDS[b.type ?? '']) w.arms.set(SHIELDED, 5); }
    else if (last === ANIM.climb || last === ANIM.push || last === ANIM.work || last === ANIM.repair) { w.task = -2; w.busy = (until - since) / HZ; w.arms.set(HANGING); }
    else if (last === ANIM.carry && until - since < 18 && SHIELDS[b.type ?? '']) { w.task = -2; w.busy = (until - since) / HZ; w.arms.set(HANGING); w.arms.set(SHIELDED, 5); }
  }
  private readonly tracks = new Map<number, WheelTrack>();
  private lean = new Float32Array(3);
  private buf = new Float32Array(POSE); private walks = new Map<number | string, Walk>(); private recId: unknown = null; private map = new Map<string, Piece>(); private equipped = new Set<string>(); private scars = new Map<string, Wound[]>(); private mapOf: Blueprint | null = null; private s!: PaintState; private idx: Index | null = null;
  private readonly finished = new Set<string>();
  private moatCell(x: number, z: number) { return Math.round(x * 100) + ',' + Math.round(z * 100); }
  /** Use this frame's completed tiles so no stakes remain in a widened lane. */
  private retainBrush() {
    const { tread, fascineEdge } = this.b;
    if (!tread.n) return;
    pen.reset();
    for (let i = 0; i < tread.n; i++) {
      tread.mesh.getMatrixAt(i, M);
      const e = M.elements;
      pen.seed = tread.mesh.geometry.getAttribute('iA').getZ(i);
      for (const side of [-1, 1]) {
        const step = side * SPEC.moat.pitch;
        if (!this.finished.has(this.moatCell(e[12] + step * e[0], e[14] + step * e[2]))) {
          fascineEdge.put(joint(M2, M, 0, 0, 0, 0, side > 0 ? 0 : Math.PI));
        }
      }
    }
  }
  private readonly acrossZ = new Set<string>();
  /** Dug squares have no yaw. Use the original ditch, so widening and rewinding never turn an existing mat. */
  private layMats(pieces: readonly Piece[]) {
    this.acrossZ.clear();
    const ditch = pieces.filter(p => p.kind === 'moat' && !p.inactive);
    const step = SPEC.moat.pitch;
    const tiles = new Set(ditch.map(p => this.moatCell(p.x, p.z)));
    const has = (x: number, z: number) => Number(tiles.has(this.moatCell(x, z)));
    for (const { x, z, id } of ditch) {
      if (has(x, z - step) + has(x, z + step) > has(x - step, z) + has(x + step, z)) this.acrossZ.add(id);
    }
  }
  private crossing = new TowerCrossing(); readonly overWall = new OverWall();
  constructor() { this.b.ball.install(ballModel(), true); for (const b of [...Object.values(this.b), ...this.bits.all]) b.bounded = true; this.wargs = new WargDuels(this.group, this.people.blood.stamp); this.engines.bolt = this.b.bolt; this.wildlife.motion.noises = this.mounts.noises = this.mounts.hooves.noises = this.dornaks.noises = this.people.noises; this.group.add(this.shards.mesh, this.crumbs.group, this.holes.group, this.uproots.group, ...[...Object.values(this.b), ...this.bits.all].map(b => b.mesh), this.engines.group, this.people.group, this.buildings.group); this.group.matrixAutoUpdate = false; }
  installKit(kit: import('./retinue.ts').Retinue) {
    fitKit(kit, 'body', this.b); const block = kit.get('body_crenel'); if (block) this.b.stone.install(block);
    this.fitted = new Set([...kit.keys()].filter(key => key.startsWith('body_')).map(key => key.slice(5)));
    this.detailed ||= ['west','east','lintel'].every(k=>this.fitted.has(k));
    this.people.installKit(kit);
    this.engines.installKit(kit);
    this.buildings.installKit(kit);
  }
  /** Everything is fetched when it is first drawn: `active` until the painter is let go, `redraw` where nobody draws all the time. */
  workshop(active:()=>boolean,redraw?:()=>void) {
    const kits = new Map<Part | 'figures', () => void>(), b = this.b;
    // whoever could not get theirs asks again with the next picture, a while later
    const ask = (batches: Batch[], what: string, get: () => Promise<unknown>) => { let on = false; const retry = new Retry(), go = () => { if (on || !active()) return; on = true; get().then(() => { if (active()) redraw?.(); }).catch(error => { console.warn('Still drawing the built-in ' + what, error); retry.later(() => { on = false; for (const x of batches) if (!x.fit) x.ask = go; }); }); }; for (const x of batches) x.ask = go; return go; };
    const part = (p: Part, batches: Batch[]) => kits.set(p, ask(batches, p, () => loadKit(p).then(kit => { if (active()) this.installKit(kit); })));
    part('yard', Object.values(b)); part('town', this.buildings.all); part('engines', this.engines.kitted);
    const mine = Object.entries(this.people.gearing), worn = mine.filter(([k]) => FIGURES.has(k)).map(([, x]) => x);
    part('people', mine.filter(([k]) => !FIGURES.has(k)).map(([, x]) => x)); kits.set('figures', ask(worn, 'figures', () => loadRetinue().then(models => { if (active()) this.people.install(models); })));

    this.infernals.redraw=this.wargs.redraw=this.wildlife.redraw=this.golems.redraw=this.dornaks.redraw=this.mounts.redraw=()=>{if(active()) redraw?.()};
    ask([b.cartFrame, b.cartBase, b.cartBed, b.cartWheel, b.cartCaster], 'cart', () => loadCart().then(({Trolley,Flatbed,Planks,CartWheel,Caster}) => {
      if (!active()) return;
      this.b.cartFrame.install(Trolley);
      this.b.cartBase.install(Flatbed);
      this.b.cartBed.install(Planks);
      this.b.cartWheel.install(CartWheel);
      this.b.cartCaster.install(Caster);
    }));
    ask([b.hides1, b.hides2, b.hides3, b.slates1, b.slates2, b.slates3], 'roofs', () => loadSkins().then(({ skins, rag }) => { if (!active()) return; for (const k of Object.keys(skins) as (keyof Skins['skins'])[]) this.b[k].install(skins[k]); this.b.rag.install(rag); this.skins = true; }));
    ask([b.rough0, b.rough1, b.rough2], 'rough rocks', () => loadRough().then(k => { if (!active() || !k) return; k.forEach((m, i) => this.b[`rough${i as 0 | 1 | 2}`].install(m)); }));
    ask([b.smokePot, b.brazier], 'pots', () => loadVessels().then(({ smokePot, brazier }) => { if (!active()) return; this.b.smokePot.install(smokePot); this.b.brazier.install(brazier); }));
    for (const [name, batches] of [['Bow', [b.bowHead]], ['Wheel', [b.wheel]], ['Barrel', [b.cask, b.stave]]] as const) ask([...batches], name.toLowerCase(), () => loadWorkshop(name).then(model => {
      if (!active()) return;
      batches[0].install(model); if (name === 'Barrel') b.stave.install(barrelStave(model));
    }));
    this.want = p => kits.get(p)?.();
  }
  /** The older gate and bell of public/stonewatch.glb, which the yard no longer fetches: the kit has finer ones. */
  install(models: Stonewatch) {
    const b = this.b;
    b.bell.install(models.Bell);
    b.clapper.install(models.Clapper);
    b.west.install(models.WestPost);
    b.east.install(models.EastPost);
    b.lintel.install(models.Lintel);
    b.gate.install(models.Gate);
    b.stone.install(models.Ashlar);
    b.ringStone.install(models.Wedge);
    this.detailed = true;
  }
  /** Fetches a part of the kit before anything of it is in sight. */
  want: (p: Part | 'figures') => void = () => {};
  get batches(): Batch[] { return [...Object.values(this.b), ...this.bits.all, ...this.engines.all, ...this.people.all, ...this.buildings.all]; }
  private cartTracks: Track[] = [];
  private stations = new Stations();
  private list = this.batches;

  /** The tick painted last. */ private shown = -1;
  /** Where a body lies in the moments after a warg let go of it hangs on how the two were drawn just before: the body trails the jaws. After a jump into those moments the last few ticks are drawn first, unseen. */
  private torn(s: PaintState, column?: import('./column.ts').Column) {
    const r = s.rec, ws = r?.wounds, last = s.rec === this.recId ? this.shown : -1; if (!r || !ws || !this.people.gore) return;
    for (let i = since(ws, s.tick - WRING - 30); i < ws.length && ws[i].tick < s.tick; i++) {
      const w = ws[i], f = w.last && w.how === 'cut' ? fateAt(r, w.id, s.tick) : undefined; if (!f?.maul || f.maul.dog) continue;
      const end = f.off ? f.tick : f.maul.from + WRING; if (s.tick < end || s.tick >= end + 30 || last >= end - 2 && last <= s.tick) continue;
      const heard = this.people.noises.length; for (let t = end - 5; t < end; t++) this.paint({ ...s, tick: t, time: s.time - (s.tick - t) / HZ }, column); this.people.noises.length = heard; return;
    }
  }
  paint(s: PaintState, column?: import('./column.ts').Column) {
    this.torn(s, column); this.shown = s.tick;
    this.wildlife.begin(); this.wargs.begin(); this.people.dogJaws.clear(); this.drawn.clear(); this.people.drawn = this.wildlife.drawn = this.mounts.drawn = this.drawn;
    this.infernals.begin(s.rec,s.tick); this.golems.begin(); this.dornaks.begin(); this.mounts.begin(); this.overWall.begin(); this.nGlows = 0;
    if (s.rec?.scenario.groups.some(g => g.type === 'golem')) this.golems.request();
    if (s.rec?.scenario.groups.some(g => g.type === 'dornak')) this.dornaks.request();
    if (s.rec?.scenario.groups.some(g => g.type === 'zombear')) this.wildlife.preload('zombear');
    this.timber.begin(); this.tears.begin(); this.notches.begin(); this.finished.clear();
    this.cartTracks.length = 0;
    if (s.rec) for (const b of s.rec.bodies) {
      if (b?.fitting?.gear?.kind === 'cart' && b.fitting.gear.drop !== undefined && (alive(b,s.tick) || trackLeft(s.rec,b,s.tick)))
        this.cartTracks.push(trackFor(b.fitting,b.dims,indexOf(s.rec).mechanismAt(b,s.tick)?.mechanism?.brokenRails));
    }
    this.uproots.begin(); this.holes.draw(s.rec ?? null, s.tick); hollows.begin();
    this.unveil(s); this.s = s; this.over.clear(); this.facingCount = this.alight = this.nFlames = this.nPuffs = 0; for (const b of this.list) b.begin(); this.shards.fine = !this.reduced; this.shards.begin();
    if (s.blueprint !== this.mapOf) { this.mapOf = s.blueprint;
      this.equipped = new Set((s.blueprint.units ?? []).filter(u => u.equipment === u.kind).map(u => u.id));
      this.layMats(s.blueprint.pieces); this.map = new Map(s.blueprint.pieces.map(p => [p.id, p])); this.scars = new Map((s.blueprint.units ?? []).filter(u => u.wounds?.length).map(u => [u.id, u.wounds!.map(w => ({ tick: 0, id: u.id, ...w, by: '', yaw: 0, pitch: 0, old: true as const }))])); }
    if (s.rec !== this.recId) {
      this.crowns.clear();
      if(s.rec?.scenario.fixed) for(const b of bays(s.rec.scenario)) {
        for(const o of stones(b)) if(o.role==='merlon') this.crowns.add('ashlar-'+b.index+'-'+o.key);
      }
      this.recId = s.rec; this.walks.clear(); this.beds.clear(); this.tracks.clear(); this.steps.clear(); this.strides.clear(); this.preys.clear(); }
    const r = s.rec; this.idx = r ? indexOf(r) : null;
    this.carriedLogs.clear();
    if (this.people.gore && r) void loadBlood();
    this.people.blood.update(this.people.gore ? r?.wounds : undefined, s.tick, this.idx ?? undefined, r?.bodies);
    if (!r?.frames.length) this.stations.clear();
    if (r && r.frames.length) {
      const fi = this.fi = frameAt(r, s.tick);
      for (const e of this.idx!.masonry) {
        if (e.tick > s.tick) break;
        const fallen = e.masonry!.fallen;
        if (fallen && !e.masonry!.loose /* those stones fall by themselves */ && s.tick - e.tick < HZ * 3) this.facing(fallen, (s.tick - e.tick) / HZ, e.tick + e.masonry!.index);
      }
      this.bellCord.set(Infinity, 0, 0); this.eastCord.set(Infinity,0,0);
      this.rails.prepare(r, this.idx!, s.tick, fi);
      this.rocks.prepare(r, this.idx!, s.tick, fi);
      this.stations.prepare(r, this.idx!, s.tick, fi);
      if (this.people.gore) readies(r, this.idx!, s.tick, this.peek);
      this.duels.prepare(r, this.idx!, s.tick, fi);
      // Calculate the jaw socket before any victim, regardless of spawn order.
      for (const b of r.bodies) if (b?.animal && alive(b,s.tick) && pose(r,b.slot,s.tick,fi,this.buf))
        this.body(b,this.buf,this.speed(r,b.slot,fi),undefined,0);
      for (const b of r.bodies) if (b?.type === 'warg' && !b.animal && alive(b,s.tick) && pose(r,b.slot,s.tick,fi,this.buf))
        this.body(b,this.buf,this.speed(r,b.slot,fi),undefined,0);
      // Before the bowmen who stand on its back.
      for (const b of r.bodies) if (b?.type === 'dornak' && alive(b,s.tick) && pose(r,b.slot,s.tick,fi,this.buf))
        this.body(b,this.buf,0,undefined,0);
      // And whatever has somebody in the saddle.
      for (const b of r.bodies) if (creature(b?.type) && !DWARF.has(b!.type!) && alive(b,s.tick) && pose(r,b.slot,s.tick,fi,this.buf)) this.body(b,this.buf,0,undefined,0);
      if (this.idx!.tossed.length) this.tossed(); pen.reset(); splinters(r, s.tick, (what, m) => this.people.hurled(what, m));
      // Ladders last: they ride on the shoulders of whoever has them.
      for (const last of [false, true]) for (const b of r.bodies) if (b && (b.kind === 'ladder') === last && !b.animal && b.type !== 'warg' && b.type !== 'dornak' && !creature(b.type) && alive(b, s.tick) && this.lies(r, b.slot, s.tick, fi)) {
        this.body(b, this.buf, this.speed(r, b.slot, fi), undefined, 0);
        if (b.parent && s.tick - b.born < 13 && b.id === b.parent + 'a' && (b.kind === 'log' || b.kind === 'board') && (b.ends?.[1]?.how ?? 'bend') === 'bend')
          this.tornFibres(b, r, fi, s.tick);
      }
      // The dwarfs after everybody they strike at.
      for (const b of r.bodies) if (DWARF.has(b?.type ?? '') && alive(b, s.tick) && pose(r, b.slot, s.tick, fi, this.buf)) this.body(b, this.buf, 0, undefined, 0);
      for (const b of r.bodies) if (b?.fitting?.gear?.kind === 'cart' && trackLeft(r, b, s.tick)) { const f = b.fitting; drawGear(this.b, b, P.set(f.x, f.y, f.z), Q.identity(), s, this.idx, this.flame, true); }
      // With blood on the dead are left lying a while after the battle is done with them, then go into the ground.
      // One who has been called up goes pale within a moment, and gets up from where he lay.
      for (const b of r.bodies) if (b && b.kind === 'unit' && b.type !== 'golem' && b.type !== 'dornak' && s.tick >= b.died && s.tick < b.died + (this.people.gore ? LIE : PALES)) {
        const at = frameAt(r, b.died - 1); if (!this.lies(r, b.slot, r.frames[at].tick, at) || Math.floor(this.buf[8] + 1e-3) !== ANIM.down) continue; const pales = risen(r, b, this.buf) ? (s.tick - b.died + 1) / PALES : 0; if (pales >= 1 || !pales && !this.people.gore) continue;
        this.people.sink = 0.5 * THREE.MathUtils.smoothstep(s.tick, b.died + LIE - 110, b.died + LIE); this.buf[1] -= this.people.sink; this.fades = pales; this.body(b, this.buf, 0, undefined, 0); this.people.sink = this.fades = 0;
      }
      for(const [id,events] of this.idx!.engineDamage){
        const slot=this.idx!.slot.get(id), body=slot===undefined?null:r.bodies[slot];
        if(body && s.tick>=body.died && events.some(e=>e.type==='wrecked'&&e.tick<=s.tick))
          this.engines.wreck({body,r,idx:this.idx!,tick:s.tick});
      }

      for (const b of r.bodies) if (b && (b.kind === 'gate' || b.kind === 'bridge') && s.tick >= b.died) this.leftStanding(b, (s.tick - b.died) / HZ);
      const broken: { t: Tie; at: number }[] = [];
      for (const t of s.ties) {
        const at = this.idx!.released.get(t.key) ?? Infinity, again = r.retied?.[t.key] ?? -1;
        if (at > s.tick || again >= at && again <= s.tick) for (const p of t.parts) this.tie(p, r, fi); else broken.push({ t, at });
      }
      // Only the newest breaks are drawn in full. A wall coming down keeps plain ends on the older ones.
      broken.sort((a, b) => b.at - a.at);
      const full = this.reduced ? 6 : 24, splits = this.idx!.splits;
      for (let i = splits.length - 1, n = 0; i >= 0 && n < full; i--) if (splits[i].tick <= s.tick) { this.splinters(splits[i], r); n++; }
      this.crumbs.draw(r, this.idx!.rubble, s.tick, this.reduced, e => blowWay(r, this.idx!, e, this.blown));
      broken.forEach(({ t, at }, i) => { if (i < full * 5) this.snapped(t, at, r, fi, i < full); });
    } else {
      this.crumbs.draw(null, [], 0, false, () => this.blown);
      for (const t of s.still) if (!s.hide?.has(t.meta.id)) this.body(t.meta, t.pose, 0, t.wear, 0);
      for (const t of s.ties) for (const p of t.parts) if (!s.hide?.has(p.host)) this.tie(p, null, 0);
    }
    pen.reset(); this.uproots.draw(r, this.idx, s.tick, this.reduced, this.stroke); this.retainBrush();
    if (s.flag) this.buildings.flag(s.flag);
    for (const t of s.ghosts) this.body(t.meta, t.pose, 0, t.wear, t.tone ?? 0);
    this.mounts.settle(s.rec, this.backs, (on, at, turn, w) => this.dornaks.bears(on, at, turn, w)); this.backs.clear();
    if (s.rec) this.mounts.cables.stains(s.rec, s.tick);
    this.timber.end(); this.tears.end(); this.notches.end();
    column?.draw(this.people);
    for (const b of this.list) b.end(); this.shards.end(); this.wargs.end(); this.infernals.end();
  }
  // Thin courses peel off the core as it breaks. Only the large blocks
  // that can hit people or obstruct a path need live physics bodies.
  private facing(t: Box, age: number, key: number) {
    const [x,y,z] = t.c, [a,h,d] = t.h, floor = y - h, round = t.as === 'tower';
    const rows = Math.min(17, Math.ceil(2 * h / 0.63)), count = round ? Math.ceil(a * 7) : Math.max(2, Math.ceil(2 * a / 0.86));
    pen.reset(); pen.wear = 0.48;
    for (let row = 0; row < rows; row++) {
      const lift = (row + 0.5) * 2 * h / rows, roof = t.as === 'spire' && lift > 0.31 * 2 * h;
      const radius = round ? a * (1.25 - 0.11 * row / rows) : roof ? a * (1 - row / rows) / 0.69 : a;
      const width = radius * (round ? 6.2 : 1.96) / count;
      for (let i = 0; i < count; i++) {
        const id = key + row * 37 + i, spin = hash(id, 0) * 2 - 1, yaw = round ? (i + 0.5 * (row % 2)) * 2 * Math.PI / count : 0;
        const dt = Math.max(0, age - lift * 0.017 - 0.06 * hash(id, 1)), hit = Math.sqrt(lift / 4.905);
        const fade = Math.min(1, (hit + 0.28 - dt) * 5);
        if (fade <= 0) continue;
        if (this.facingCount >= (this.reduced ? 32 : 176)) break;
        if (this.reduced && (id & 3) !== 0) continue;
        this.facingCount++;
        const time = Math.min(dt, hit), scatter = (0.2 + 1.25 * hash(id, 2)) * time;
        const dx = round ? Math.sin(yaw) * (radius + scatter) : (i + 0.5 - count / 2) * width + time * spin;
        const dz = round ? Math.cos(yaw) * (radius + scatter) : (roof ? radius : d) - 0.14 + scatter;
        P.set(x + dx, floor + Math.max(0.14, lift - 4.905 * time * time), z + dz);
        Q.setFromAxisAngle(UP, yaw + spin * time).multiply(q2.setFromAxisAngle(V.set(1, 0, spin).normalize(), spin * 3 * time));
        pen.seed = hash(id, 3); pen.tint(roof ? C.pitch : C.block, 0.62 + pen.seed * 0.36);
        this.b.stone.put(M.compose(P, Q, S.set(width, h * 1.9 / rows, Math.min(0.42, d)).multiplyScalar(fade)));
      }
    }
    pen.reset();
  }

  private speed(r: Recording, slot: number, fi: number) { const a = r.frames[Math.max(0, fi - 1)], b = r.frames[Math.min(fi + 1, r.frames.length - 1)], o = slot * STRIDE; return slot < a.n && slot < b.n && b.tick > a.tick ? (hypot2(b.xf[o] - a.xf[o], b.xf[o + 2] - a.xf[o + 2]) / QP / (b.tick - a.tick)) * 60 : 0; }
  private spot(l: Flame[], n: number, x: number, y: number, z: number, k: number, r: number, seed: number) { const f = (l[n] ??= { x: 0, y: 0, z: 0, k: 0, r: 0, seed: 0 }); f.x = x; f.y = y; f.z = z; f.k = k; f.r = r; f.seed = seed; f.stage = this.stage; f.source = this.source; f.licks = false; }
  private bellCord = new THREE.Vector3();
  private eastCord = new THREE.Vector3();
  private stage = 1;
  private source?: string;
  reduced = false;
  private facingCount = 0;
  private flame = (x: number, y: number, z: number, k: number, r: number, seed: number) => this.spot(this.flames, this.nFlames++, x, y, z, k, r, seed);
  /** how many of the flames are on people */ private alight = 0;
  private puff = (x: number, y: number, z: number, k: number, r: number, seed: number) => this.spot(this.puffs, this.nPuffs++, x, y, z, k, r, seed);

  /** On the floors that are not shown. */
  private readonly over = new Set<string>();
  private body(b: Thing['meta'], a: Float32Array, speed: number, wear: number | undefined, tone: number, carried = false) {
    if (!tone && !carried && this.s.cut !== undefined && a[1] > this.s.cut && !OPEN_AIR.has(b.kind) && !b.animal && !creature(b.type) && !b.id.startsWith('ashlar-')) { this.over.add(b.id); return; }
    if (b.kind === 'log' && !carried && !tone && this.s.rec && this.idx?.clubs.size) {
      if (inHands(this.s.rec, this.idx, b.id, this.s.tick)) return;
      beforePickup(this.s.rec, this.idx, b, this.s.tick, a);
    }
    if (!tone && this.s.eyes?.id === b.id && b.kind === 'unit' && !headed(b)) return; // their own body would fill the picture
    const piece = this.map.get(b.id);
    if (!tone && (piece?.tree || (piece?.sling && b.type === 'beam'))) return;
    if (b.kind === 'log' && !tone && this.idx?.ripped.length && this.idx.ripped.some(e => e.other === b.id)) this.uproots.sees(b.id, a);
    const s = this.s, B = this.b, root = rootId(b.id), seed = seedOf(root), aux = a[8], lit = fireLevel(b.kind, aux);
    pen.reset(); pen.seed = seed; pen.wear = wear ?? (b.kind === 'unit' || b.kind === 'bell' ? 0 : 1 - a[9]); pen.fire = lit; pen.sel = s.sel && (s.sel === b.id || s.sel === root || s.picked?.has(b.id)) ? (b.kind === 'unit' ? 0.35 : 1) : 0; pen.ghost = tone === 3 ? .56 : tone >= 4 ? .18 : tone ? 0.3 : s.only && !s.only.has(root) ? 0.84 : s.lens && b.kind === 'unit' ? atLens(a, b.dims, s.lens) : 0; if (pen.ghost > 0.98) return; pen.ghost = Math.max(pen.ghost, this.fades); pen.heat = tone >= 3 ? -8 - tone : tone === 1 ? -0.75 : tone === 2 ? 0.75 : s.overlay && b.kind !== 'unit' && b.kind !== 'building' ? a[7] : 0;
    const fires = this.idx?.fires.get(root);
    const ignition = lit && fires ? fires.findLast(f => f[0] <= s.tick && f[1] >= s.tick) : undefined;
    this.source = ignition ? root : undefined;
    this.stage = ignition ? fireStage(s.tick - ignition[0]) : 1;
    pen.fire *= .05 + .5 * this.stage;
    if (lit || fires) {
      const burnTime = this.idx?.scorch(b.id, s.tick) ?? 0;
      pen.scorch = Math.max(lit * this.stage * .42, Math.min(1, burnTime * 2.65));
    } else if ((b.kind === 'stone' || b.kind === 'wedge') && this.idx?.fires.size) pen.scorch = this.idx.soot(root, s.tick) * .7;
    if (b.ends) pen.scorch = Math.max(pen.scorch, this.tears.soot(b));
    P.set(a[0], a[1], a[2]); Q.set(a[3], a[4], a[5], a[6]); const d = b.dims, j = 0.86 + seed * 0.28;
    if (b.kind==='unit' && b.side && !s.bare && !pen.ghost && s.rec?.scenario.id==='sandbox' &&
        Math.floor(aux+.001)!==ANIM.down && Math.floor(aux+.001)!==ANIM.hide && !(b.type==='vanguard' && this.idx && s.tick<(rideOf(this.idx,b.id,s.tick)?.to ?? 0)) /* on somebody's back it would lie in the air */) {
      const radius = b.type==='dornak' ? 1.6 : b.type==='golem' ? 1.1 : b.type==='troll' || b.type==='siegeGiant' || b.type==='zombear' || creature(b.type) && b.type!=='batSwarm' ? .76 : .45;
      const mark = b.side==='home' ? B.allyMark : B.raidMark;
      mark.put(M2.makeScale(radius,1,radius).setPosition(a[0],sole(a,d)+.045,a[2]));
    }
    const species=b.type==='zombear' ? b.type : b.animal ?? b.fitting?.gear?.kind, alone=!!b.animal || species==='zombear';
    if(species==='zombear' || animal(species)){
      const floor=alone ? sole(a,d) : P.y-d[1]/2;
      const wounds=this.idx && alone ? activeWounds(this.idx,b.id,s.tick,this.injuries) : [];
      const burns=alone && s.rec?.wounds?.length && this.idx && b.slot>=0 && !pen.ghost ? ablaze(this.idx.wounds.get(b.id),s.tick) : undefined;
      if(burns && !this.peeks)this.engulfs(b,a,burns,seed);
      if(this.wildlife.draw(species,b,a,floor,s.tick,seed,pen.ghost,pen.heat,!!pen.sel,s.rec,this.idx,
        wounds,this.people.blood,this.people.gore,this.people.dogJaws,burns?.char)){
        const gone=alone && s.rec && Math.floor(a[8]+1e-3)===ANIM.move ? missing(tornOff(s.rec,b.id,s.tick)) : 0; // on two legs or fewer it drags itself
        if(gone & gone-1)this.hauls(b,this.wildlife.motion['tracks'].get(b.slot)?.out.phase ?? 0,s.tick,P);
        return;
      }
      if(!b.animal){
        const r=species==='dog'?.25:.34; // a warg stands in until the model is here
        this.person({...b,kind:'unit',type:'warg',dims:alone ? d : [r,d[1]/2-r,r]},a,alone ? speed : 0,seed);
        return;
      }
    }
    const bit = bitOf(b.wreckPart);
    if (bit) {
      const [kind, i] = b.wreckPart!.split('-') as [BitKind, string];
      this.settle(b, kind, +i, M.compose(P, Q, S.set(1, 1, 1))); this.bits.put(kind, +i, M);
      for (let k = 0; k < 2; k++) if (bit.torn[k]) this.tear(b, M, k, bit.upright);
      if (lit) this.blaze(b.id, lit, d, seed);
      return;
    }
    const ruin = ruinOf(b.wreckPart);
    if (ruin) {
      if (lit) this.blaze(b.id, lit, d, seed);
      if (this.buildings.ruins.has(ruin.kind)) { this.buildings.ruins.bit(ruin.kind, ruin.i, M.compose(P, Q, S.set(1, 1, 1))); return; }
      this.want('town');
    }
    if (b.wreckPart === 'wheel') {
      const own = B.cartWheel.genuine, kind = !own ? B.wheel : d[1] < .27 ? B.cartCaster : B.cartWheel;
      kind.put(M.compose(P, Q, S.setScalar(d[1] / 2 / (!own ? .28 : d[1] < .27 ? .1087 : .16505))));
      if (lit) this.blaze(b.id, lit, d, seed);
      return;
    }
    if (b.wreckPart && b.wreckPart !== 'deck' && !ruin) {
      (b.wreckPart==='bow'?B.bowHead:B.stave).put(M.compose(P,Q,S.setScalar(1)));
      if(lit)this.blaze(b.id,lit,d,seed);
      return;
    }
    if(b.fitting){
      if (b.fitting.gear?.kind !== 'powderKeg' || !this.mounts.barrel(P,Q))
        drawGear(B,b,P,Q,s,this.idx,this.flame);
      if(lit)this.blaze(b.id,lit,d,seed);
      return;
    }
    if (this.people.gore && s.rec?.wounds && (b.kind === 'log' || b.kind === 'board' || b.kind === 'boulder')) { const { r, g, b: blue } = pen; this.people.smears(b.id, s.rec, s.tick, P, Q, d, b.kind === 'boulder'); pen.r = r; pen.g = g; pen.b = blue; }
    if (b.spikes) for (const { at, out } of spikeSpots(b, b.spikes))
      B.spike.put(M2.compose(V.set(...at).applyQuaternion(Q).add(P), q2.setFromUnitVectors(UP, U.set(...out)).premultiply(Q), S.setScalar(1)));
    switch (b.kind) {
      case 'log': {
        if (this.people.gore && s.rec) P.y += bumped(s.rec, b.id, s.tick);
        if(b.parent && b.id.endsWith('h') && !pen.sel && !s.overlay && this.idx && s.rec) {
          const parent=this.idx.slot.get(b.parent);
          if(parent!==undefined && this.idx.engineDamage.get(b.parent)?.some(e=>e.type==='part' && e.tick===b.born)
            && this.engines.replacesArm(s.rec.bodies[parent].type)) break;
        }
        const inset = cutInset(d[1], d[0], s.rec ? s.tick - b.born : Infinity);
        const lo = this.tears.reach(b, 0) ?? inset, hi = this.tears.reach(b, 1) ?? inset;
        const length = d[1] - lo - hi;
        if (lo !== hi) P.add(V.set(0, (lo-hi)/2, 0).applyQuaternion(Q));
        M.compose(P, Q, S.set(d[0], length, d[0])); pen.tint(b.frame ? C.frame : d[0] < 0.18 ? C.barkB : C.bark, j * (b.frame ? 1.15 : 1));
        const hewn = !tone && s.rec && this.idx ? this.notches.of(s.rec, this.idx, b, s.tick, pen.wear, length, (lo - hi) / 2) : undefined;
        const c = this.idx?.chops.get(b.id); if (hewn) pen.bite = placed(0); else if (c && pen.wear > 0.04) { V.set(c[0], c[1], c[2]).sub(P).applyQuaternion(q2.copy(Q).invert()); pen.bite = THREE.MathUtils.clamp(V.y, -d[1] / 2, d[1] / 2); }
        // Negative values below the unused -99 sentinel carry the bell's
        // presentation masks without allocating another instance attribute.
        if (b.frame && pen.bite === -99) {
          // A split creates fresh, full-health fragments. Carry the fracture
          // onto those pieces and onto the beam when its fastening gives way.
          const cut = b.cut[0] || b.cut[1];
          const prefix = b.id.startsWith('east-') ? 'east-' : '';
          const loose = b.id === prefix+'frame-beam-1' && this.idx &&
            (s.tick >= (this.idx.released.get(prefix+'frame-beam-1|'+prefix+'frame-post-1') ?? Infinity) ||
             s.tick >= (this.idx.released.get(prefix+'frame-beam-1|'+prefix+'frame-post-2') ?? Infinity));
          const fracture = Math.max(pen.wear, cut ? .78 : loose ? .45 : 0);
          if (fracture > .03) pen.bite = -101 - fracture;
        }
        // Split frame fragments have their own lengths and cut ends. Only
        // the three original supports carry the complete fittings.
        const fitting=b.id.replace(/^east-/,'');
        const fitted = this.detailed && b.frame && (
          fitting === 'frame-post-1' ? B.west : fitting === 'frame-post-2' ? B.east : fitting === 'frame-beam-1' ? B.lintel : null
        );
        if (fitted) fitted.put(M.compose(P, Q, S.set(1, 1, 1)));
        else if (b.frame) B.frame.put(M);
        else if (hewn) this.timber.put(hewn, M, 1, this.bowed(b));
        else if (b.parent && this.map.get(b.parent)?.kind === 'logroll' && this.fitted.has('roller')) B.roller.put(M);
        else if ((b.type === 'post' || b.type === 'beam' || b.type === 'brace') && this.fitted.has(b.type)) this.timber.put(B[b.type],M,1,s.rec&&!tone?this.bowed(b):piece?.warp);
        else this.timber.put(B.log,M,1,s.rec&&!tone?this.bowed(b):piece?.warp);
        pen.bite = -99;
        this.brokenEnds(b, a, lo, hi);
        for (let k = 0; k < 2; k++) if (b.cut[k] && !b.ends?.[k]) { V.set(0, (k ? .5 : -.5) * length, 0).applyQuaternion(Q).add(P); q2.copy(Q); if (!k) q2.multiply(FLIPX);
          pen.tint(C.cutWood, 1.24);
          B.splinter.put(M2.compose(V, q2, S.set(d[0], Math.min(inset * .73, d[0] * .42), d[0]))); this.stakes(b, q2, d[0] * .8, d[0] * .8); }
        this.burnAlong(lit, 1, length, d[0], seed); break;
      }
      case 'board': {
        if (b.type === 'roof' && !b.parent) {
          pen.ghost = Math.max(pen.ghost, tone ? 0 : this.clear(b.id)); const n = Math.round(d[0]), deep = Math.round(d[2]) as 1 | 2 | 3;
          for (let i = 0; i < n; i++) {
            M.compose(V.set((i + 0.5 - n / 2) * (d[0] / n), 0, 0).applyQuaternion(Q).add(P), Q, S.set(d[0] / n, 1, 1)); B[`${b.slate ? 'slates' : 'hides'}${this.skins ? 'Bare' : ''}${deep}`].put(M);
            if (this.skins) B[`${b.slate ? 'slate' : 'hide'}${deep}${i % 2 ? 'b' : 'a'}`].put(M);
          }
          this.burnAlong(lit, 0, d[0], 0.3, seed); break;
        }
        if (!b.grate && (tone || piece?.sling?.deadfall !== 'grate')) {
          const inset=Math.min(d[0]*.14,d[1]*.32);
          const lo=this.tears.reach(b,0)??inset,hi=this.tears.reach(b,1)??inset,L=d[0]-lo-hi;
          P.add(V.set((lo-hi)*.5,0,0).applyQuaternion(Q));
          M.compose(P,Q,S.set(L,d[1],d[2])); pen.tint(b.wreckPart==='deck' ? DECK : C.sawn,j);
          const shield = b.type === 'merlon' && !b.parent, hewn = !shield && !tone && s.rec && this.idx ? this.notches.of(s.rec, this.idx, b, s.tick, pen.wear, L, (lo - hi) / 2) : undefined; if (hewn) pen.bite = placed(0);
          this.timber.put(hewn ?? (shield ? B.merlon : d[2]>.7 ? B.deck:B.slab),M,0,
            s.rec&&!tone?this.bowed(b):piece?.warp);
          pen.bite = -99;
          if (this.skins && b.parent && this.map.get(b.parent)?.kind === 'roof' && !this.map.get(b.parent)!.slate) B.rag.put(M2.compose(V.set(0, d[1] / 2 + 0.012, 0).applyQuaternion(Q).add(P), Q, S.set(L + 0.04, 1, d[2] + 0.05)));
          if (b.rim) for (const r of rimBoxes(d, b.rim))
            B.slab.put(M2.compose(V.set(...r.c).applyQuaternion(Q).add(U.set(a[0], a[1], a[2])), Q, S.set(2 * r.h[0], 2 * r.h[1], 2 * r.h[2])));
          this.brokenEnds(b, a, lo, hi);
          for(let k=0;k<2;k++)if(b.cut[k]&&!b.ends?.[k]){
            V.set((k?.5:-.5)*L,0,0).applyQuaternion(Q).add(P);
            q2.copy(Q).multiply(new THREE.Quaternion().setFromAxisAngle(Z.set(0,0,1),k?-Math.PI/2:Math.PI/2));
            pen.tint(C.cutWood,1.17);
            B.splinter.put(M2.compose(V,q2,S.set(d[1]*.51,inset*1.27,d[2]*.51))); this.stakes(b, q2, d[1] * .4, d[2] * .42);
          }
        }
        this.burnAlong(lit, 0, d[0], 0.2, seed); break;
      }
      case 'stone': {
        // The balls use their own recorded rigid body, never a projectile's launch offset.
        if (b.round || piece?.cargo || b.cargo || (b.parent && this.map.get(root)?.cargo)) {
          const great = Math.min(...d) >= GREAT_BALL; if (great) pen.tint(ROCK.ball); else pen.tint(C.boulder, 0.9 + seed * 0.2);
          B[great ? 'ball' : 'boulder'].put(M.compose(P, Q, S.set(...d).multiplyScalar(.5)));
          break;
        }
        if (b.id.startsWith('roof-')) break; // drawn with the castle
        if (b.id.startsWith('ashlar-')) {
          const [,section,key] = b.id.split('-');
          pen.seed = hash(+section, +key);
          pen.tint(blockTint.set(stoneColor(s.rec?.scenario.land, +section, +key)), 1 - pen.wear * 0.56);
          (b.ring ? B.ringStone : this.crowns.has(b.id) && this.fitted.has('crenel') ? B.crenel : B.stone).put(M.compose(P,Q,S.set(...d)));
          break;
        }
        if (b.slate && !b.parent) { // in squares of about a metre, so that slates are the same size on every slab
          const nx = Math.max(1, Math.round(d[0])), nz = Math.max(1, Math.round(d[2])); pen.tint(PLAIN, j);
          for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) B.slates.put(M.compose(V.set(((x + 0.5) / nx - 0.5) * d[0], 0, ((z + 0.5) / nz - 0.5) * d[2]).applyQuaternion(Q).add(P), Q, S.set(d[0] / nx, d[1], d[2] / nz)));
          break;
        }
        const corner = this.idx && s.rec ? this.idx.chips.get(b.id)?.findLast(e => e.tick <= s.tick && e.tick >= b.born)?.shard : undefined, plain = !b.shard && (b.cut[0] || b.cut[1]) ? brokenOff(d, b.cut) : undefined, shard = plain ?? corner ?? b.shard;
        if (shard && (plain || !b.slate)) { // what is left of a broken stone, or one that lost a corner
          const { of } = shard, at = b.shard ?? plain ? solid((b.shard ?? plain)!)!.at : MIDDLE, fell = b.parent?.startsWith('masonry-');
          pen.tint(fell ? castleColor(s.rec?.scenario.land, +(/^\D+(\d+)/.exec(b.id)?.[1] ?? 0), 1) : b.type !== 'stone' && of[1] > .6 ? ROCK.great : ROCK.small);
          this.shards.put(shard, M.compose(P.sub(V.set(at[0], at[1], at[2]).applyQuaternion(Q)), Q, S.set(1, 1, 1))); break;
        }
        const great = b.type === 'stone' ? false : d[1] > .6; // a stone stood on end is still a stone
        pen.tint(great ? C.block : C.stone, j * (0.98 + 0.1 * hash(Math.floor(seed * 999), 3)));
        const fitted = great ? 'great' : 'ashlar';
        (this.fitted.has(fitted) ? B[fitted] : B.stone).put(M.compose(P, Q, S.set(...d))); break;
      }
      case 'wedge': pen.tint(C.wedge, j); B.wedge.put(M.compose(P, Q, S.set(d[1] / ARCH.thick, d[1] / ARCH.thick, d[2] / SPEC.wedge.size[2]))); break;
      case 'boulder':
        if (s.rec && this.idx) this.launch.handoff(s.rec, this.idx, b, s.tick, P);
        if (s.rec && this.idx && b.parent) this.rocks.release(s.rec, this.idx, b, s.tick, P);
        { const l = limbOf(b.id); if (l && this.golems.limb(l, b.parent!, P, Q, (s.tick - b.born) / HZ, pen.ghost, pen.heat > 0 ? 0xa32210 : pen.sel ? 0x4a2c0a : 0)) { const w = s.rec && l !== 'head' && lodged(s.rec, this.idx?.wounds.get(b.parent!), l, s.tick); if (w) B.bolt.put(this.golems.stuck(w.yaw, M)); break; } }
        if (b.parent?.startsWith('golem') || b.parent?.startsWith('siegeGiant')) { pen.tint(b.parent[0] === 'g' ? C.golem : C.boulder, (b.parent[0] === 'g' ? .85 : .95) + seed * 0.3); P.y -= d[0] * .28; B.lump.put(M.compose(P, Q, S.set(1.35 + seed * .3, .8 + seed * .25, 1.1).multiplyScalar(d[0]))); break; } // broken lumps, not shot
        if (isRough(b)) { pen.tint(UNDYED, .92 + seed * .16); B[`rough${Math.floor(seed * 2.999) as 0 | 1 | 2}`].put(M.compose(P, Q, S.setScalar(d[0]))); break; } // broken out of the ground, not dressed for an engine
        pen.tint(C.boulder, 0.9 + seed * 0.2); B.boulder.put(M.compose(P, Q, S.setScalar(d[0]))); if (aux >= 1) this.flame(P.x, P.y, P.z, 0.8, d[0], seed); break;
      case 'bolt':
        if (s.rec && this.idx && b.parent && this.inLimb(b, s.rec, s.tick)) break; // drawn with the arm it stuck in
        if (s.rec && this.idx) this.launch.handoff(s.rec, this.idx, b, s.tick, P);
        if (b.type === 'barrel' && this.mounts.barrel(P, Q)) break;
        if (b.type === 'fascine') { B.fascine.put(M.compose(P, Q, S.set(d[0], d[1], d[0]))); break; }
        B.bolt.put(M.compose(P, Q, S.set(Math.max(0.035, d[0]), d[1], Math.max(0.035, d[0])))); break;
      case 'bell': {
        const east = b.id==='east-bell';
        const pressure = s.rec ? capLeader(s.rec, s.tick,east)?.p ?? 0 : 0;
        const tug = pressure ? heaveAt(s.tick) : 0;
        const impact = east?this.idx?.eastHits:this.idx?.bellHits;
        const hit = impact?.[since(impact, Math.floor(s.tick) + 1) - 1];
        const knock = hit ? vibration(s.tick - hit.tick, .116, 42) : 0;
        const cues = east?this.idx?.eastRinging:this.idx?.ringing;
        const i = cues ? since(cues, Math.floor(s.tick) + 1) - 1 : -1;
        const cue = cues?.[i], ringing = cue?.type === 'capture-start';
        const start = ringing ? cue : cues?.[i - 1];
        // Very short, interrupted grabs omit the lost event. Let each tug
        // decay even when there is no matching release in the recording.
        const fade = cue && !ringing ? Math.exp((cue.tick - s.tick) / 27) : 1;
        const ring = start ? vibration(s.tick - start.tick, .15, 99) * .38 * fade : 0;
        const swing = ring * .78 + .17 * knock + .083 * tug;
        M.compose(P, Q, S.setScalar(1.08));
        M.multiply(M2.makeTranslation(0, .4, 0)).multiply(M2.makeRotationX(swing))
          .multiply(M2.makeRotationZ(-.31 * swing)).multiply(M2.makeTranslation(0, -.4, 0));
        if (pressure) pen.bite = -110 - (.25 + .75 * tug) * (.65 + .6 * pressure);
        B.bell.put(M);
        joint(M2, M, 0, .2, 0, ring + .16 * knock - .31 * tug, 0, ring * .45);
        B.clapper.put(joint(M3, M2, 0, -.2, 0));
        (east?this.eastCord:this.bellCord).set(0, -.39, 0).applyMatrix4(M3);
        break;
      }
      case 'ladder': {
        const held = s.rec && this.rails.display(b.slot);
        if (held) {
          P.setFromMatrixPosition(held);
          Q.setFromRotationMatrix(held);
        }
        const placed = !held && this.idx?.impact(b.id, s.tick);
        if (placed && placed.type === 'ladder-up') {
          // Keep the foot planted when the head meets the parapet.
          V.set(0, -d[1] / 2, 0).applyQuaternion(Q).add(P);
          Q.multiply(q2.setFromAxisAngle(U.set(1, 0, 0), .025 * vibration(s.tick - placed.tick, .39, 10)));
          P.set(0, d[1] / 2, 0).applyQuaternion(Q).add(V);
        }
        B.ladder.put(M.compose(P, Q, S.set(d[0] / 0.55, d[1], 1))); if (lit) this.burnAlong(lit, 1, d[1], 0.1, seed); break;
      }
      case 'stairs': { // a board for each step, two sloping strings under them and posts at the high end
        const T = treads(d as V3), L = hypot2(d[1], d[2]) - 0.15, high = d[2] / 2 - 0.1, log = (x: number, y: number, z: number, len: number, w: number, tip: number) => { M.compose(V.set(x, y, z).applyQuaternion(Q).add(P), q2.copy(Q).multiply(tilt.setFromAxisAngle(U.set(1, 0, 0), tip)), S.set(w, len, w)); B.log.put(M); };
        pen.tint(C.sawn, j); for (const t of T) { M.compose(V.set(0, t.c[1] + t.h[1] - 0.045, t.c[2]).applyQuaternion(Q).add(P), Q, S.set(d[0], 0.09, t.h[2] * 2 + 0.04)); B.slab.put(M); }
        pen.tint(C.barkB, j); for (const s of [-1, 1]) { log(s * (d[0] / 2 - 0.12), -0.2, -0.05, L, 0.085, Math.atan2(d[2], d[1])); log(s * (d[0] / 2 - 0.12), -0.05, high, d[1] - 0.1, 0.09, 0); if (T.length > 4) log(s * (d[0] / 2 - 0.12), -d[1] / 4 - 0.05, 0, d[1] / 2 - 0.1, 0.08, 0); }
        if (lit) this.blaze(b.id, lit, d, seed); break;
      }
      case 'gate': this.gate(b, a, lit); break;
      case 'bridge': this.bridge(b, lit); break;
      case 'trap': this.trap(b, aux, lit, seed, a[7]); break;
      case 'building': pen.fire *= 0.35; V.set(0, -d[1] / 2, 0).applyQuaternion(Q).add(P); this.buildings.draw(b.type as BuildingKind, M.compose(V, Q, S.set(1, 1, 1)), aux % 2, a[7], s.rec ? s.tick / 60 : s.time, seed, lit, pen.ghost > 0, this.flame, this.puff, this.stations.staffed.has(b.slot)); break;
      case 'engine': {
        V.set(0, -d[1] / 2, 0).applyQuaternion(Q).add(P); M.compose(V, Q, S.set(1, 1, 1)); if (b.side === 'raid') pen.sel = Math.max(pen.sel, s.target === b.id ? 0.4 : 0);
        V.set(0, 0, 1).applyQuaternion(Q); const turn = this.idx && Math.abs(V.y) < 0.5 ? this.idx.turn(b.id, s.tick, P.x, P.z, Math.atan2(V.x, V.z)) : 0;
        const impact = this.idx?.impact(b.id, s.tick);
        if (impact) {
          const age = s.tick - impact.tick;
          if (impact.type === 'docked') joint(M, M, 0, 0, 0, .021 * vibration(age, .21, 15));
          else if (impact.type === 'part') joint(M, M, 0, 0, 0, 0, 0, .043 * vibration(age));
          else if (impact.type === 'fired' || impact.type === 'impact') {
            // Small carriage kick on top of any movement in the physics body.
            const kick = vibration(age, .36, 9);
            joint(M, M, 0, 0, -.058 * kick, -.018 * kick);
          }
        }
        let travel: WheelTrack | undefined;
        const rolling = b.type === 'tower' || b.type === 'ram' || b.type === 'bastion';
        if (s.rec && b.slot >= 0 && (rolling || b.type === 'catapult')) {
          travel = this.tracks.get(b.slot);
          if (!travel) this.tracks.set(b.slot, travel = new WheelTrack());
          travel.at(s.rec, b.slot, s.tick);
        }
        let ramStop: number | undefined;
        if (b.type === 'ram' && this.idx) {
          // The log extends 2.18 m past its origin. The cart normally parks
          // 35 cm from the target. Adjust for the actual stop on each blow.
          ramStop = d[2] / 2 + .35 - 2.18;
          const blow = this.idx.ramContact(b.id, s.tick);
          if (blow) {
            const age = s.tick - blow.tick;
            const stop = THREE.MathUtils.clamp(U.fromArray(blow.pos).sub(P).dot(V) - 2.18, -.38, .54);
            ramStop += (stop - ramStop) * (1 - THREE.MathUtils.smoothstep(Math.abs(age), 1, 32));
            if (age > 0) ramStop -= .14 * Math.abs(vibration(age, .24, 10));
          }
        }
        pen.fire *= lit * .5;
        const launch = this.idx && s.rec && !rolling && b.type !== 'rocks' ? this.launch.at(b, s.rec, this.idx, s.tick, drawnAt(b.type, aux % 2)) : undefined;
        this.engines.draw((b.type ?? 'catapult') as EngineType, b.side === 'home', M, launch?.progress ?? drawnAt(b.type, aux % 2), s.time, s.wind,
          rolling || b.type === 'rocks' ? 0 : turn, a[10] || 0,
          this.idx && b.type === 'rocks' ? this.rocks.remaining.get(b.slot) : undefined, travel, ramStop, launch?.loaded ?? laidAt(b.type, aux % 2),
          this.idx && (b.type === 'tower' || b.type === 'bastion') ? landingAt(this.idx, b.id, M.elements[13], s.tick, b) : undefined,
          s.rec && this.idx && b.slot>=0 ? {body:b,r:s.rec,idx:this.idx,tick:s.tick}:undefined, b.storeys);
        if (lit) this.blaze(b.id, lit, d, seed); break;
      }
      case 'unit': if (b.type === 'zombie' && s.rec) this.wakes(s.rec, b); this.person(b, a, speed, b.type === 'villager' && b.nameId ? villagerSeed(b.nameId) : seed); break;
    }
  }
  /** Flames on an engine start where it was hit and take the rest of it step by step, nearest first. */
  /** The recorded bend, and past it a deepening bow in the moment before the timber snaps. Reads Q, the pose being drawn. */
  private bowed(b: Thing['meta']): Bow | undefined {
    const bow = timberAt(this.s.rec!, b.slot, this.s.tick, this.fi), snap = this.idx!.snaps.get(b.id), k = snap === undefined || this.reduced ? 0 : groan(snap - this.s.tick);
    if (!k) return bow;
    // sag towards the ground; an upright buckles sideways instead
    const v = V.set(0, -1, 0).applyQuaternion(q2.copy(Q).invert()), ax = b.kind === 'log' ? 'y' : 'x'; v[ax] = 0; if (v.length() < .3) v.set(0, 0, b.slot % 2 ? 1 : -1); v.setLength(k * .075 * b.dims[ax === 'y' ? 1 : 0] * supple(b));
    return [(bow?.[0] ?? 0) + v.x, (bow?.[1] ?? 0) + v.y, (bow?.[2] ?? 0) + v.z, bow?.[3] ?? 0];
  }
  private blaze(id: string, lit: number, d: readonly number[], seed: number) {
    const at = this.idx?.source(id, this.s.tick), n = Math.round(lit * 6), [x, y, z] = at ?? [0, -d[1] * 0.2, 0];
    const all = [[x, y, z], ...Array.from({ length: 5 }, (_, i) => [(hash(i, 3) - 0.5) * d[0], (i / 5 - 0.35) * d[1], (hash(i, 7) - 0.5) * d[2]]).sort((p, q) => hypot3(p[0] - x, p[1] - y, p[2] - z) - hypot3(q[0] - x, q[1] - y, q[2] - z))];
    for (let i = 0; i < n; i++) { V.set(all[i][0], all[i][1], all[i][2]).applyQuaternion(Q).add(P); this.flame(V.x, V.y, V.z, 0.35 + lit * 0.6, 0.18 + lit * 0.22, (seed + i * 0.21) % 1); }
  }
  private burnAlong(lit: number, axis: number, L: number, r: number, seed: number) { if (lit < 0.03) return; const n = L > 1.6 ? 3 : L > 0.8 ? 2 : 1; for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * L; V.set(axis ? 0 : t, axis ? t : 0, 0).applyQuaternion(Q).add(P); this.flame(V.x, V.y + 0.05, V.z, lit, r, (seed + i * 0.317) % 1); } }
  private chain(a: THREE.Vector3, b: THREE.Vector3, sway = 0) {
    U.subVectors(b, a);
    const length = U.length(), n = Math.min(60, Math.floor(length / .1));
    if (!n) return;
    U.divideScalar(length);
    q2.setFromUnitVectors(UP, U);
    for (let i = 0; i < n; i++) {
      const f = (i + .5) / n;
      Z.copy(a).addScaledVector(U, f * length);
      if (sway) Z.x += sway * Math.sin(f * Math.PI);
      Q.setFromAxisAngle(UP, i % 2 ? Math.PI / 2 : 0);
      this.b.link.put(M3.compose(Z, Q.premultiply(q2), S.set(1, 1, 1)));
    }
  }
  /** The torn end of a bit: k 0 for its low end, 1 for its high end. The bit lies along x. */
  private tear(b: BodyMeta, m: THREE.Matrix4, k: number, upright: boolean) {
    const wide = (upright ? b.dims[1] : b.dims[2]) / 2, deep = (upright ? b.dims[2] : b.dims[1]) / 2, { r, g, b: blue } = pen;
    pen.tint(C.cutWood);
    V.set((k - .5) * b.dims[0], 0, 0).applyMatrix4(m);
    // stakes grow along y, with the width along x
    TORN.setFromRotationMatrix(m).multiply(k ? OUT_HIGH : OUT_LOW); if (!upright) TORN.multiply(q2.setFromAxisAngle(UP, Math.PI / 2));
    this.stakes(b, TORN, wide * .85, deep * .85);
    pen.r = r; pen.g = g; pen.b = blue;
  }
  /** Where the blows on a gate or a drawbridge began, in its own space. */
  private firstBlow(id: string, whole: THREE.Matrix4) {
    const first = this.idx?.impacts.get(id)?.find(e => e.tick <= this.s.tick), at = new THREE.Vector3(0, 0, 1);
    return first ? at.fromArray(first.pos).applyMatrix4(new THREE.Matrix4().copy(whole).invert()) : at;
  }
  /** How far a bit has come loose, and where it then is in the whole: the bits by the first blow go soonest, and each hangs on by the end that is not torn. */
  private bend(kind: BitKind, i: number, wear: number, at: THREE.Vector3, to: THREE.Matrix4) {
    const bit = BITS[kind][i], c = bitMiddle(bit), high = bit.torn[1], broken = high || bit.torn[0], gate = kind === 'gate', l = gate ? 1 : 0, a = gate ? 0 : 2;
    const loose = THREE.MathUtils.smoothstep(wear * 1.3 - Math.abs(c[a] - at.getComponent(a)) * .28, .2, 1.05), k = loose * (.7 + .6 * hash(i, 5)), pin = high ? bit.lo[l] : bit.hi[l], turn = high ? -1 : 1;
    if (gate) joint(BENT, UNIT, c[0], pin, 0, broken ? turn * (at.z < 0 ? -1 : 1) * .2 * k : 0, 0, (hash(i, 6) - .5) * .09 * k);
    else joint(BENT, UNIT, pin, 0, c[2], 0, 0, broken ? turn * .13 * k : 0);
    to.makeTranslation(gate ? 0 : c[0] - pin, gate ? c[1] - pin : c[1], gate ? c[2] : 0).premultiply(BENT); if (gate) to.multiply(QUARTER);
    return broken ? loose : 0;
  }
  /** A gate or a drawbridge that has taken blows but still stands: its timbers split and bend where it will come apart. */
  private cracked(kind: BitKind, b: BodyMeta, whole: THREE.Matrix4) {
    const wear = pen.wear; if (wear < .25) { this.b[kind].put(whole); return; }
    const at = this.firstBlow(b.id, whole), m = new THREE.Matrix4(), gate = kind === 'gate', w = gate ? 0 : 1, l = gate ? 1 : 0;
    BITS[kind].forEach((bit, i) => {
      const loose = this.bend(kind, i, wear, at, m); this.bits.put(kind, i, m.premultiply(whole));
      if (loose > .25) this.tear({ ...b, id: b.id + i, dims: [bit.hi[l] - bit.lo[l], bit.hi[w] - bit.lo[w], bit.hi[2] - bit.lo[2]] }, m, bit.torn[1] ? 1 : 0, gate);
    });
  }
  /** A bit goes from the way it hung in the whole into its fall, without a jump. */
  private settle(b: BodyMeta, kind: BitKind, i: number, m: THREE.Matrix4) {
    const r = this.s.rec, t = r ? (this.s.tick - b.born) / 16 : 1, p = b.parent ? this.map.get(b.parent) : undefined; if (t >= 1 || !p) return;
    const whole = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(UP, p.yaw * Math.PI / 180), new THREE.Vector3(1, 1, 1)), at = this.firstBlow(b.parent!, whole), hung = new THREE.Matrix4(), rest = new THREE.Matrix4();
    this.bend(kind, i, 1 - THREE.MathUtils.smoothstep(t, 0, 1), at, hung); this.bend(kind, i, 0, at, rest); m.multiply(rest.invert().multiply(hung));
  }
  /** The posts, the winch and the loose chains of a gate or a drawbridge that is gone. */
  private leftStanding(b: BodyMeta, age: number) {
    const p = this.map.get(b.id); if (!p) return;
    pen.reset(); Q.setFromAxisAngle(UP, p.yaw * Math.PI / 180); const gate = b.kind === 'gate', sway = Math.sin(age * 5) * Math.exp(-age * 1.1), at = new THREE.Vector3(), end = new THREE.Vector3();
    if (gate) V.set(p.x, p.y, p.z); else V.set(0, 0, -SPEC.bridge.size[2] / 2).applyQuaternion(Q).add(at.set(p.x, p.y, p.z));
    const frame = new THREE.Matrix4().compose(V, Q, S.set(1, 1, 1)); this.b[gate ? 'gateFrame' : 'bridgeFrame'].put(frame);
    const top = 4.82 - SPEC.gate.size[1] / 2; if (gate) { this.b.winch.put(joint(M3, frame, 0, top, 0)); if (this.fitted.has('drum')) this.b.drum.put(M3); }
    for (const x of [-1, 1]) {
      if (gate) at.set(x * .8, top, 0); else at.set(x * 1.22, 2.6, -.02);
      const long = gate ? 1.5 : 1.3; end.set(at.x + sway * .3 * x, at.y - long, at.z + sway * .5); this.chain(end.applyMatrix4(frame), at.applyMatrix4(frame), 0);
    }
  }
  private gate(b: BodyMeta, a: Float32Array, lit: number) {
    const s = this.s, p = this.map.get(b.id), half = SPEC.gate.size[1] / 2;
    M.compose(P, Q, S.set(1, 1, 1));
    if (p) { V.set(p.x, p.y, p.z); Q.setFromAxisAngle(UP, (p.yaw * Math.PI) / 180); }
    else V.copy(P);
    M2.compose(V, Q, S);
    const rise = P.y - V.y;
    const hit = this.idx?.impact(b.id, s.tick);
    let sway = 0;
    if (hit) {
      const age = s.tick - hit.tick;
      // Convert the strike to the local side of a rotated gate. Hang the
      // leaf from its top edge while the posts and winch stay fixed.
      U.fromArray(hit.pos).sub(P).applyQuaternion(q2.copy(Q).invert());
      const side = U.z < 0 ? -1 : 1;
      const strength = hit.type === 'jam' ? .25 : Math.min(1.24, (hit.power ?? 0) / 1300) * (1 + .4 * (1 - a[9]));
      const kick = side * strength * vibration(age, .29, 15);
      sway = strength * vibration(age, .42, 22);
      joint(M3, M, 0, half + .023 * Math.abs(kick), -.033 * kick, .105 * kick, .042 * kick * U.x, .013 * sway);
      joint(M, M3, 0, -half, 0);
    }
    this.cracked('gate', b, M);
    if (lit) for (let i = 0; i < 4; i++) {
      V.set((i - 1.5) * .55, ((i * 7) % 4) * .4 - .7, .1).applyMatrix4(M);
      this.flame(V.x, V.y, V.z, lit, .3, i * .23);
    }
    const keep = pen.wear, top = 4.82 - half;
    pen.wear = 0;
    this.b.gateFrame.put(M2);
    this.b.winch.put(joint(M3, M2, 0, top, 0, rise / .14 + .1 * sway));
    if (this.fitted.has('drum')) this.b.drum.put(M3);
    for (const x of [-.8, .8]) {
      P.set(x, half, 0).applyMatrix4(M);
      V.set(x, top, 0).applyMatrix4(M2);
      this.chain(P, V, x * .12 * sway);
    }
    pen.wear = keep;
  }
  private bridge(b: BodyMeta, lit: number) {
    const hit = this.idx?.impact(b.id, this.s.tick);
    const sway = hit ? vibration(this.s.tick - hit.tick) : 0;
    M.compose(P, Q, S.set(1, 1, 1));
    if (sway) {
      joint(M3, M, 0, 0, -b.dims[2] / 2, .036 * sway);
      joint(M, M3, 0, 0, b.dims[2] / 2);
    }
    this.cracked('bridge', b, M); if (lit) for (let i = 0; i < 4; i++) { V.set((i % 2 ? 1 : -1) * 0.6, 0.1, (i - 1.5) * 0.65).applyMatrix4(M); this.flame(V.x, V.y, V.z, lit, 0.3, i * 0.27); }
    const p = this.map.get(b.id), h = SPEC.bridge.size[2] / 2; if (p) { Q.setFromAxisAngle(UP, (p.yaw * Math.PI) / 180); V.set(0, 0, -h).applyQuaternion(Q); V.x += p.x; V.y += p.y; V.z += p.z; } else { V.set(0, 0, -h).applyMatrix4(M); Q.copy(IDQ); }
    const keep = pen.wear; pen.wear = 0; this.b.bridgeFrame.put(M2.compose(V, Q, S.set(1, 1, 1))); for (const x of [-1, 1]) { P.set(x * 1.12, 0.16, 1.38).applyMatrix4(M); V.set(x * 1.22, 2.6, -0.02).applyMatrix4(M2); this.chain(P, V, x * .1 * sway); } pen.wear = keep;
  }
  /** The water itself belongs to the ground, see World.dig. This is what the raiders have thrown into it. */
  private moat(at: THREE.Matrix4, filled: number, id: string) {
    const B = this.b; if (pen.ghost) B.moatPlan.put(at); if (filled <= 0) return;
    if (this.s.rec && !this.idx?.slot.has('fascine-1') && this.s.rec.events.some(e => e.type === 'splash')) {
      if (filled >= 1) B.causeway.put(at);
      return; // the dead filled it, and they are drawn already
    }
    if (filled >= 1) {
      this.finished.add(this.moatCell(at.elements[12], at.elements[14]));
      B.causeway.put(joint(M2, at, 0, -.073, 0));
      const turn = (this.acrossZ.has(id) ? Math.PI / 2 : 0) + (pen.seed < .5 ? 0 : Math.PI);
      B.tread.put(joint(M2, at, 0, 0, 0, 0, turn));
      return; // The bank and the mat now hide every bundle underneath.
    }
    // Leave out the layers buried under two complete courses of brushwood.
    const n = Math.round(Math.min(1, filled) * HEAP);
    for (let i = Math.max(0, Math.floor(n / 5) - 2) * 5; i < n; i++) {
      const layer = Math.floor(i / 5), across = layer % 2 === 0, off = ((i % 5) - 2) * 0.38 + (hash(i, 3) - 0.5) * 0.1, y = -1.28 + layer * 0.27, slip = (hash(i, 5) - 0.5) * 0.14, long = 1.62 + hash(i, 6) * 0.22;
      q2.setFromEuler(TILT.set(Math.PI / 2 + (hash(i, 7) - .5) * .13, hash(i, 9) * Math.PI * 2, (across ? Math.PI / 2 : 0) + (hash(i, 8) - .5) * .24, 'XZY'));
      V.set(across ? slip : off, y, across ? off : slip);
      B.fascine.put(M3.multiplyMatrices(at, M2.compose(V, q2, S.set(0.19, long, 0.19))));
    }
  }
  private trap(b: BodyMeta, aux: number, lit: number, seed: number, pull: number) {
    const B = this.b, d = b.dims, up = b.type === 'caltrops' ? aux >= 1 : aux % 2 > 0.5; V.set(0, -d[1] / 2, 0).applyQuaternion(Q).add(P); M.compose(V, Q, S.set(1, 1, 1)); pen.wear = 0;
    const trigger = this.idx?.impact(b.id, this.s.tick);
    const age = trigger ? this.s.tick - trigger.tick : Infinity;
    if (b.type === 'caltrops') { if (up) pen.tint(C.hide);
      if (this.fitted.has('caltrop') && !up) {
        for(let i=0;i<24;i++) B.caltrop.put(joint(M2,M,(i%6-2.5)*.255,0,(Math.floor(i/6)-1.5)*.295,0,i*2.4));
      } else B.caltrops.put(M); }
    else if (b.type === 'pit') {
      const first = this.idx?.impacts.get(b.id)?.[0];
      const open = aux > 0 || trigger;
      // a plan that is only held over the yard digs nothing yet
      if (!pen.ghost && hollows.add(V.x, V.y, V.z, Math.atan2(M.elements[8], M.elements[10]))) B.pitHole.put(M);
      if (open) B.pitRim.put(M);
      if (trigger && trigger === first && age < 16) {
        const fall = THREE.MathUtils.smoothstep(age, 0, 16);
        joint(M2, M, 0, -.15 * fall, -.55, 1.36 * fall);
        B.pitLid.put(joint(M3, M2, 0, 0, .55));
      } else if (!open) B.pitLid.put(M);
    } else if (b.type === 'snare') {
      if (up) {
        const spring = vibration(age, .51, 10);
        joint(M2, M, 0, 0, 0, 0, 0, -.13 * spring);
        M2.scale(S.set(1, .5 + .5 * THREE.MathUtils.smoothstep(age, 0, 6) + .12 * spring, 1));
        B.snareUp.put(M2);
      } else if (this.fitted.has('noose')) { B.snarePost.put(M); B.noose.put(M); }
      else B.snare.put(M);
    }
    else if (b.type === 'moat') this.moat(M, aux, b.id);
    else if (b.type === 'sand') { B.sandBags.put(M); B.sand.put(M2.copy(M).scale(S.set(1, 1 - 0.65 * Math.min(1, aux), 1))); }
    else if (b.type === 'oil') { pen.tint(up && !lit ? BURNT : OIL); (b.id.startsWith('slick-') ? B.spill : B.oil).put(M); if (lit) for (let i = 0; i < 9; i++) { V.set(((i % 3) - 1) * 0.55 + (hash(i, 1) - 0.5) * 0.3, 0.05, (Math.floor(i / 3) - 1) * 0.55 + (hash(i, 2) - 0.5) * 0.3).applyMatrix4(M); this.flame(V.x, V.y, V.z, lit * (i === 4 ? .7 : .5), 0.3, (seed + i * 0.13) % 1); this.flames[this.nFlames - 1].licks = i !== 4; /* low flames and one glow for the whole patch, or nobody is seen who burns in it */ } }
    else {
      B.rack.put(M);
      if (b.cord !== undefined) {
        B.hooks.put(M);
        if (this.fitted.has('mount')) B.mount.put(M);
        const drop = this.cordDrop(b.cord, up, pull);
        B.cord.put(joint(M2, M, 0, .55, -RACK.cord).scale(S.set(1, drop, 1)));
        B.toggle.put(joint(M2, M, 0, .55 - drop, -RACK.cord, 0, 0, up ? .52 : 0));
      }
      if (!up) { pen.tint(C.bark); for (let i = 0; i < 3; i++) { V.set(0, i === 2 ? .62 : .225, [.23, -.23, 0][i]).applyMatrix4(M); q2.set(0, 0, Math.SQRT1_2, Math.SQRT1_2); Q.multiply(q2); (this.fitted.has('roller') ? B.roller : B.log).put(M2.compose(V, Q, S.set(0.22, 2.3, 0.22))); Q.multiply(q2.invert()); } pen.r = pen.g = pen.b = 1; if (b.cord === undefined) B.trip.put(joint(M2, M, 0, 0, 1.6)); }
    }
  }
  private cordDrop(length: number, up: boolean, pull: number) {
    return length + (up ? -.08 : .36 * THREE.MathUtils.smoothstep(pull, .4, .95));
  }

  private launch = new Launch();
  private fallStart = new Float32Array(POSE);
  private lying = { yaw: 0, spill: 0 };
  /** A capsule that lies there rolls about and says nothing of which way the beast faces. It faces as it did when it still stood, and comes round to where it is going. */
  private sprawl(r: Recording, slot: number, tick: number, x: number, z: number) {
    const o = slot * STRIDE; let going: number | undefined;
    for (let i = this.fi; i >= 0 && r.frames[i].n > slot && tick - r.frames[i].tick < 20 * HZ; i--) {
      const { xf, tick: at } = r.frames[i], dx = x - xf[o] / QP, dz = z - xf[o + 2] / QP;
      if (going === undefined && tick - at >= 24) going = hypot2(dx, dz) > .12 ? Math.atan2(dx, dz) : NaN;
      if (1 - 2 * ((xf[o + 3] / QQ) ** 2 + (xf[o + 5] / QQ) ** 2) < .8) continue;
      const age = tick - at, yaw = 2 * Math.atan2(xf[o + 4], xf[o + 6]), by = going === undefined || going !== going ? 0 : Math.atan2(Math.sin(going - yaw), Math.cos(going - yaw));
      this.lying.yaw = yaw + by * THREE.MathUtils.smoothstep(age, 24, 70); this.lying.spill = THREE.MathUtils.smoothstep(age, 0, 14) * (1 - THREE.MathUtils.smoothstep(age, 30, 58)); return this.lying;
    }
  }
  private rackPose = new Float32Array(POSE);
  private handle = new THREE.Matrix4();
  private cutting = false;
  private pullGrip(id: string, r: Recording, idx: Index, tick: number) {
    this.cutting = false;
    // Use the recorded order, including resumed orders, rather than guessing
    // which of two adjacent racks the worker has been sent to.
    for (let i = since(r.events, Math.floor(tick) + 1) - 1; i >= 0; i--) {
      const e = r.events[i];
      if (e.other === id && (e.rope === 'cutting' || e.rope === 'pulling')) {
        this.cutting = e.rope === 'cutting';
        const x = e.pos[0] + (this.cutting ? 0 : .24 - .48 * Math.min(1, (tick - e.tick) / 38));
        return this.handle.identity().setPosition(x, e.pos[1] + (this.cutting ? 0 : .08), e.pos[2]);
      }
      if (e.other !== id || e.rack !== 'pulling') continue;
      const slot = idx.slot.get(e.id), a = this.rackPose;
      if (slot === undefined || !pose(r, slot, tick, frameAt(r, tick), a)) return;
      const rack = r.bodies[slot];
      if (rack.cord === undefined || a[8] % 2 > .5 || !alive(rack, tick)) return;
      this.handle.makeRotationFromQuaternion(q2.fromArray(a, 3)).setPosition(U.fromArray(a));
      return joint(this.handle, this.handle, 0, .55 - rack.dims[1] / 2 - this.cordDrop(rack.cord, false, a[7]), -RACK.cord);
    }
  }
  /** How the battle has somebody, or where he stays lying. */ private lies(r: Recording, slot: number, tick: number, fi: number) { const at = lyingAt(r, slot, tick); return pose(r, slot, at, at === tick ? fi : frameAt(r, at), this.buf); }
  private readonly injuries: Wound[] = [];
  private prior = new Float32Array(POSE);
  private lost: Loss[] = []; private whose!: BodyMeta;
  /** How the golem being drawn was a while ago. Its fists are planted there. */
  private past = (ago: number, out: Float32Array) => {
    const s = this.s, r = s.rec, b = this.whose, t = Math.max(b.born, s.tick - ago), q = this.prior; if (!r || b.slot < 0 || !pose(r, b.slot, t, frameAt(r, t), q)) return false;
    out[0] = q[0]; out[1] = q[1] - b.dims[0] - b.dims[1]; out[2] = q[2]; out[3] = 2 * Math.atan2(q[4], q[6]); out[4] = q[8]; return true;
  };
  private preys = new Map<string, number>(); /** the backs somebody hangs on, as they were drawn */ private backs: Backs = new Map(); /** and what the dwarfs strike at */ private drawn: Struck = new Map();
  /** The middle of whoever the golem being drawn grabs at: the nearest one in front of it as its fist sets out. */
  private prey = (ago: number, u: number, out: THREE.Vector3) => {
    const r = this.s.rec!, b = this.whose, t = this.s.tick - ago, q = this.prior, from = Math.round(t + (.4 - u) * ACT.grab), key = `${b.id} ${Math.round(from / 8)}`; let slot = this.preys.get(key);
    if (slot === undefined) {
      slot = -1; const f = frameAt(r, from); if (pose(r, b.slot, from, f, q)) { const yaw = 2 * Math.atan2(q[4], q[6]), x = q[0] + Math.sin(yaw) * 2.2, z = q[2] + Math.cos(yaw) * 2.2; let near = 1.7;
        for (const o of r.bodies) if (o?.kind === 'unit' && o.side !== b.side && !o.animal && from >= o.born && from < o.died && !((this.idx?.down.get(o.id) ?? Infinity) < from) && pose(r, o.slot, from, f, q)) { const d = hypot2(q[0] - x, q[2] - z); if (d < near) { near = d; slot = o.slot; } } }
      this.preys.set(key, slot);
    }
    if (slot < 0 || !pose(r, slot, t, frameAt(r, t), q)) return false;
    out.set(0, .28, 0).applyQuaternion(q2.set(q[3], q[4], q[5], q[6])); out.x += q[0]; out.y += q[1]; out.z += q[2]; return true;
  };
  private inLimb(b: BodyMeta, r: Recording, tick: number) { return this.idx!.golemsAt(tick).some(g => { const w = this.idx!.wounds.get(g.id); return w?.some(x => x.off && x.how === 'bolt' && isLimb(x.part) && lodged(r, w, x.part, tick)?.bolt === b); }); }
  /** Its whole pose comes from the recorded act and the ground it has covered. */
  private golem(b: BodyMeta, a: Float32Array, speed: number, seed: number, walked: number) {
    const s = this.s, r = s.rec, onset = r ? this.idx?.down.get(b.id) : undefined, fell = onset === undefined ? undefined : Math.max(0, s.tick - onset) / HZ;
    const off = this.lost; off.length = 0; if (r) for (const w of this.idx?.wounds.get(b.id) ?? []) if (w.off && w.tick <= s.tick && isLimb(w.part)) off.push({ part: w.part, age: (s.tick - w.tick) / HZ });
    const ride = this.idx && rideOf(this.idx, b.id, s.tick); if (ride?.how === 'done' && fell !== undefined && ride.to <= s.tick) off.push({ part: 'head', age: fell });
    let before: number | undefined, pace: number | undefined, next: number | undefined; const leg = legless(off, fell);
    if (r && b.slot >= 0 && (fell !== undefined || isAct(a[8]))) {
      const t = s.tick - (fell === undefined ? actAge(a[8]) : (leg || fell) * HZ) - 5;
      if (t > b.born && pose(r, b.slot, t, frameAt(r, t), this.prior)) { before = this.prior[8]; pace = this.speed(r, b.slot, frameAt(r, t)); }
      if (act(a[8]) === 'torn') { const end = s.tick - actAge(a[8]) + ACT.torn; next = end + SAMPLE > r.frames.at(-1)!.tick ? pace : this.speed(r, b.slot, frameAt(r, end) + 1); } // watched live nobody knows yet: it most likely walks on as it came
    }
    this.whose = b;
    const yaw = 2 * Math.atan2(a[4], a[6]), floor = a[1] - b.dims[0] - b.dims[1], hp = fell === undefined ? a[9] : 0;
    const power = this.golems.draw(a[0], floor, a[2], yaw, { aux: a[8], speed, walked, seconds: (r ? s.tick / HZ : s.time) + seed * 9, fell, before, pace, next, off, past: off.length ? this.past : undefined, prey: r && off.length ? this.prey : undefined, shakes: this.idx ? shaking(this.idx, b, s.tick) ?? swatAt(this.idx, b.id, s.tick) : undefined }, hp, pen.ghost, pen.heat, !!pen.sel, this.reduced, b.id, s.tick);
    if (power === undefined) return false;
    if (ride) this.golems.back(b.id, this.backs); if (fell === undefined) this.golems.legs(b.id, this.drawn);
    if (power > .02) this.spot(this.glows, this.nGlows++, a[0] + Math.sin(yaw) * 1.5, floor + 2.7 - 1.5 * lying(off, fell), a[2] + Math.cos(yaw) * 1.5, power, 0, seed);
    return true;
  }
  /** How much someone alive is tossed about in the air at this moment, by how fast he rises or falls and how far he has tipped. Whoever only goes over where he stands sinks as well, but not at the foot end. */
  private whirl(r: Recording, slot: number, flop: number) {
    const i = this.fi, o = slot * STRIDE + 1, legs = r.bodies[slot].dims[1]; let most = 0; this.people.whirl[0] = this.s.tick / HZ;
    // a little way back too, so that he does not stiffen at the top of the arc
    for (let k = Math.max(1, i - 5); k <= Math.min(r.frames.length - 1, i + 1); k++) { const p = r.frames[k - 1], q = r.frames[k]; if (p.n > slot && q.n > slot) most = Math.max(most, Math.min(Math.abs(q.xf[o] - p.xf[o]), Math.abs(footEnd(q.xf, o, legs) - footEnd(p.xf, o, legs))) / QP * HZ / Math.max(1, q.tick - p.tick)); }
    // whoever was thrown has first gone up by most of a metre, whoever only topples over his heels by half of one at most
    let low = Infinity, up = 0; if (most > 1) for (let k = Math.max(0, i - 24); k <= i; k++) { const f = r.frames[k]; if (f.n > slot) { const y = f.xf[o] / QP; low = Math.min(low, y); up = Math.max(up, y - low); } } this.people.whirl[2] = THREE.MathUtils.smoothstep(up, .65, .9);
    return Math.min(1, flop * 4) * THREE.MathUtils.smoothstep(most, 1, 2.4);
  }
  /** Until its model arrives, a plain back with a head and a platform. */
  private dornak(b: BodyMeta, a: Float32Array, seed: number) {
    const s = this.s, floor = sole(a, b.dims);
    if (this.dornaks.draw(b, a, floor, s.tick, seed, pen.ghost, pen.heat, !!pen.sel, s.rec, this.idx, this.idx ? activeWounds(this.idx, b.id, s.tick, this.injuries) : [], this.people.blood, this.people.gore, this.people.blaze?.char)) {
      const z = this.people.blaze, k = z ? Math.max(z.fire, .4 * z.singe) : 0;
      if (z && k >= .03 && !this.peeks) this.dornaks.flames(z.fire > .03 ? this.reduced ? 4 : 10 : 1, (at, n) => { this.flame(at.x, at.y - .22, at.z, .8 * k, .3, (seed + n * .37) % 1); this.flames[this.nFlames - 1].licks = n % 5 > 0; });
      return;
    }
    if (this.people.blaze && !this.peeks) this.engulfs(b, a, this.people.blaze, seed);
    const part = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => this.b.lump.put(M.compose(V.set(x, y, z).applyQuaternion(Q).add(U.set(a[0], floor, a[2])), Q, S.set(sx / 2, sy / 2, sz / 2)));
    pen.tint(C.golem, .8); part(0, 1.55, -.8, 1.7, 1.5, 3.4); part(0, 1.45, 1.6, .9, .9, 1.3); part(0, 2.4, -.41, 1.5, .16, 1.9);
    for (const x of [.7, -.7]) for (const z of [.7, -1.5]) part(x, .6, z, .45, 1.3, .45);
  }
  /** How many knives she still has at a tick, and how far she is from her wall. Her pose goes by it, unseen steps before a jump included. */
  private readonly plate = new PlateRise(); private readonly plateFall = new PlateFall(); private readonly plateWin = new PlateWin();
  /** Somebody in plate who was knocked down gets to his feet: where they are and the way he faces go to V and Q. */
  private gathers(r: Recording | null | undefined, b: BodyMeta, a: Float32Array, tick: number) {
    this.plate.by = this.plateWin.by = 0; if (!r || b.slot < 0 || !HEAVY.has(b.type ?? '')) return false; const face = this.plate.at(r, b.slot, b.type!, tick, a); if (face === undefined || this.plate.by <= 0) return false;
    V.set(a[0], sole(a, b.dims), a[2]); Q.setFromAxisAngle(Z.set(0, 1, 0), face); if (Math.abs(this.plate.rolled.w) < 1) { const up = b.dims[0]; V.set(0, -up, 0).applyQuaternion(this.plate.rolled).add(U.set(a[0], sole(a, b.dims) + up, a[2])); Q.premultiply(this.plate.rolled); } return true;
  }
  private readonly rises = new Rises(); private readonly lay = new Float32Array(POSE);
  /** Whether it lay on the ground when it came into the battle: called up by a necromancer's bell. */
  private getsUp(r: Recording | null | undefined, b: BodyMeta, tick: number, code: number) { const l = this.lay, t = tick - b.born; return r && b.type === 'zombie' && code === ANIM.move && b.slot >= 0 && t >= 0 && t < LIMPS && b.born > 0 && pose(r, b.slot, b.born + 2, frameAt(r, b.born + 2), l) && 1 - 2 * (l[3] * l[3] + l[5] * l[5]) < .5; }
  /** Its feet and the way it faces go to V and Q, and the pose to `people`. */
  private getting(b: BodyMeta, a: Float32Array, tick: number) {
    const face = this.rises.at(tick - b.born, this.lay, 3, Math.atan2(2 * (a[3] * a[5] + a[6] * a[4]), 1 - 2 * (a[3] * a[3] + a[4] * a[4]))); this.people.low = this.rises;
    if (tick - b.born < TURNED) { V.set(a[0], sole(a, b.dims), a[2]); Q.setFromAxisAngle(Z.set(0, 1, 0), face); } // once it is round it stands and turns like anybody, and only limps
  }
  /** The bones of the dead one it was, as they lay when the bell called: it gets up out of that very pose. */
  private skins = false; // whether the painted roof coverings have loaded
  private readonly veil = new Map<string, number>(); private veiled = false;
  private clear = (id: string) => this.veil.get(id) ?? 0;
  /** A roof goes see-through while somebody under it is hidden behind it, and all of them do while people are in hand who may be sent there. Not in films. */
  private unveil(s: PaintState) {
    const eye = this.engines.view, roofs: { id: string; box: OBB }[] = [], heads: V3[] = []; let sending = s.ghosts.some(g => g.meta.kind === 'unit');
    const look = (b: BodyMeta, a: ArrayLike<number>) => {
      if (b.type === 'roof' && b.kind === 'board' && !b.parent) roofs.push({ id: b.id, box: { c: [a[0], a[1], a[2]], h: [b.dims[0] / 2, b.dims[1] / 2, b.dims[2] / 2], ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => rot([a[3], a[4], a[5], a[6]], v as V3)) as OBB['ax'] } });
      else if (b.kind === 'unit' || b.kind === 'engine') { heads.push([a[0], a[1], a[2]]); if (b.kind === 'unit' && b.side !== 'raid' && (s.sel === b.id || s.picked?.has(b.id))) sending = true; }
    };
    if (eye && !s.bare && !s.lens) { if (s.rec) { const fi = frameAt(s.rec, s.tick); for (const b of s.rec.bodies) if (b && (b.type === 'roof' || b.kind === 'unit' || b.kind === 'engine') && alive(b, s.tick) && pose(s.rec, b.slot, s.tick, fi, this.earlier)) look(b, this.earlier); } else for (const t of s.still) look(t.meta, t.pose); }
    const dt = this.veiled ? Math.min(0.1, s.dt) : 1; this.veiled = true; // frame time, so that it works while the game is paused
    for (const { id, box } of roofs) {
      const up = eye!.y > box.c[1], hides = up && (sending || heads.some(p => { if (p[1] > box.c[1]) return false; const d: V3 = [p[0] - eye!.x, p[1] - eye!.y, p[2] - eye!.z]; let t0 = 0, t1 = 1; for (let k = 0; k < 3; k++) { const x = box.ax[k], h = box.h[k] + 0.15, o = (eye!.x - box.c[0]) * x[0] + (eye!.y - box.c[1]) * x[1] + (eye!.z - box.c[2]) * x[2], v = d[0] * x[0] + d[1] * x[1] + d[2] * x[2]; if (Math.abs(v) < 1e-6) { if (Math.abs(o) > h) return false; continue; } const a = (-h - o) / v, b = (h - o) / v; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t0 > t1) return false; } return true; }));
      const was = this.veil.get(id) ?? 0, to = hides ? CLEAR : 0; this.veil.set(id, this.reduced ? to : was + Math.max(-dt * 3, Math.min(dt * 3, to - was)));
    }
    if (!roofs.length && this.veil.size) this.veil.clear();
  }
  private fades = 0; private readonly beds = new Map<string, (THREE.Matrix4 | undefined)[]>();
  private wakes(r: Recording, b: BodyMeta) {
    const t = this.s.tick - b.born, a = new Float32Array(POSE); if (t < 0 || t > WAKES || b.born <= 0 || this.beds.has(b.id)) return;
    const c = corpseOf(r, b, a), seed = c && seedOf(rootId(c.id)), model = c && this.people.model(c.type!, seed!); if (!model?.fine || !this.whole(r, c!.id)) return;
    const { s, fi } = this, was = this.walks.get(c!.slot), p = P.clone(), q = Q.clone(), look = { ...pen }, n = model.n, heard = this.people.noises.length;
    this.s = { ...s, tick: b.born }; this.fi = frameAt(r, b.born); this.walks.delete(c!.slot); P.set(a[0], a[1], a[2]); Q.set(a[3], a[4], a[5], a[6]); pen.ghost = 1; this.person(c!, a, 0, seed!); // drawn once where nobody sees it
    this.beds.set(b.id, model.lies(n)); if (was) this.walks.set(c!.slot, was); else this.walks.delete(c!.slot); this.people.noises.length = heard; this.s = s; this.fi = fi; P.copy(p); Q.copy(q); Object.assign(pen, look);
  }
  /** Set while somebody is drawn only to learn how he stands, and then how that is. */ private peeks: Drawn | true | undefined; /** and which heads he has taken by then */ private heads = 0; /** and up to when anything is known */ private known = 0;
  /** Draws somebody of the battle as he is at a tick, from the recording alone, where nobody sees it: the same however one got there. */
  private readonly peek = (slot: number, tick: number, before: number, known: number): Drawn | undefined => {
    const r = this.s.rec!, b = r.bodies[slot], a = new Float32Array(POSE), at = frameAt(r, tick); if (!pose(r, slot, tick, at, a) || !this.people.model(b.type!, seedOf(rootId(b.id)))?.fine) return;
    const { s, fi, facingCount, nFlames, nPuffs } = this, was = this.walks.get(slot), look = { ...pen }, heard = this.people.noises.length;
    this.s = { ...s, tick, time: tick / HZ, dt: 1 / HZ /* he breathes by that tick too, not by the picture that asks */ }; this.fi = at; this.walks.delete(slot); this.duels.prepare(r, this.idx!, tick, at, -1, known - tick); P.set(a[0], a[1], a[2]); Q.set(a[3], a[4], a[5], a[6]); this.peeks = true; this.heads = before; this.known = known;
    this.person(b, a, this.speed(r, slot, at), seedOf(rootId(b.id))); const d = this.peeks as Drawn | true | undefined; this.peeks = undefined;
    if (was) this.walks.set(slot, was); else this.walks.delete(slot); this.people.noises.length = heard; this.s = s; this.fi = fi; Object.assign(pen, look); Object.assign(this, { facingCount, nFlames, nPuffs });
    return d === true ? undefined : d;
  };
  private unseen(b: BodyMeta, how: Parameters<PeopleArt['draw']>, before: number): Drawn | undefined {
    const { people } = this, model = people.model(how[0], how[8]), { tool = 'longsword', shield } = endOf(b.type) ?? {}, arm = people.gearing[tool], look = { ...pen }, n = this.list.map(b => b.n), i = model?.n ?? 0, k = arm.n, board = shield && new THREE.Matrix4(), at = shield && people.gearing[shield].n; if (!model?.fine) return;
    const was = people.hidden; people.hidden = true; if (!this.beheads(b, how, before)) people.draw(...how); people.hidden = was; const d = model.n > i && arm.n > k ? drawnAs(model.bones(i), new THREE.Matrix4().fromArray(arm.mesh.instanceMatrix.array, k * 16), [1, how[5].pose[31]]) : undefined; if (d && board && people.gearing[shield!].n > at!) d.shield = board.fromArray(people.gearing[shield!].mesh.instanceMatrix.array, at! * 16);
    this.list.forEach((b, i) => { b.n = n[i]; }); Object.assign(pen, look); return d;
  }
  /** A knight who takes the head off an axeman or the arm off a footman or a shield bearer, and whoever loses it: both drawn from headsman.ts, out of the way they stand here and back into it. */
  private beheads(b: BodyMeta, how: Parameters<PeopleArt['draw']>, before?: number) {
    const { people, s } = this, end = endOf(b.type); if (!b.type || !isKnight(b.type) && !end || !people.gore || !s.rec || !this.idx || b.slot < 0 || !people.model(b.type, how[8])?.fine) return false;
    let plain: Drawn | undefined, drew = false; const heard = people.noises.length, now = [...how] as typeof how; now[1] = how[1].clone(); const { low, mauled, last, lost, leansOn } = people, bare = (at: number) => { if (!drew) { drew = true; Object.assign(people, { low, mauled, last, lost, leansOn }); plain = this.unseen(b, now, at); } return plain; };
    const is = beheading(s.rec, this.idx, b.slot, s.tick, bare, before); if (!is) { if (!drew) return false; people.noises.length = heard; Object.assign(people, { low, mauled, last, lost, leansOn }); how[1] = now[1]; return false; }
    if (isKnight(b.type)) bare(is.at); /* so that his steps go on unseen */ if (is.w > .5) people.noises.length = heard;
    const model = people.model(b.type, how[8])!, n = model.n, feet = is.feet.clone(), arm = is.weapon, /** what is off is the arm with his weapon, and the one with the shield stays */ right = end?.off === 'armR'; for (const m of [feet, arm, is.shield, ...is.arm ?? [], ...right && is.limb || []]) if (m) m.elements[13] -= people.sink;
    people.brawl = { feet, row: is.row, w: 1, lies: true, turn: 0 }; people.low = { apply() {}, drawn: () => arm }; people.mauled = people.lost = undefined; people.last = is.fate ? last : undefined; now[1] = feet.clone().scale(S.setScalar(1 / S.setFromMatrixScale(feet).x));
    now[2] = ANIM.move; now[3] = now[4] = now[10] = 0; now[5] = newWalk(); now[15] = now[16] = now[17] = now[18] = now[19] = now[20] = now[21] = now[23] = now[27] = now[29] = undefined; now[28] = is.fate; const tool = people.gearing[end?.tool ?? 'longsword'], nth = tool.n, board = end?.shield && people.gearing[end.shield], held = board && board.n; people.draw(...now);
    // The arm with his shield, on him or off, and its raw end: PeopleArt has each of them go its own way.
    if (board && is.shield && is.arm) { const off = is.fate?.off === end.off, root = people.gearing.stump, loose = right && is.limb || is.arm; if (right) model.arm(n, is.arm, false); if (!off && !right || off && model.n > n + 1) model.arm(off ? n + 1 : n, loose, off, right); if (board.n > held!) is.shield.toArray(board.mesh.instanceMatrix.array, held! * 16); if (off && root.n) loose[0].clone().multiply(M.makeRotationZ(Math.PI)).scale(S.setScalar(1.45)).toArray(root.mesh.instanceMatrix.array, (root.n - 1) * 16);
      /* the bone of the one on him would stick out of his armour above and below: raw flesh closes the shoulder instead */ if (right && off && root.n > 1) { const all = root.mesh.instanceMatrix.array, o = (root.n - 2) * 16; people.gearing.chunk.put(M.fromArray(all, o).scale(S.setScalar(.8))); all.fill(0, o, o + 12); } }
    model.eases(n, shutsLeft(model.bones(n), arm, b.type), 0);
    if (is.bones && is.k < 1) { model.eases(n, is.bones, is.k); /* and the weapon stays in the hand */ S.set(0, -.255, 0).applyMatrix4(model.bones(n)[3]); U.set(0, 0, is.grip!).applyMatrix4(arm); arm.setPosition(V.setFromMatrixPosition(arm).add(S).sub(U)).toArray(tool.mesh.instanceMatrix.array, nth * 16); } people.brawl = people.low = undefined; return true;
  }
  private person(b: BodyMeta, a: Float32Array, speed: number, seed: number) {
    if (Math.floor(a[8] + 1e-3) === ANIM.hide) { this.walks.delete(b.slot >= 0 ? b.slot : b.id); return; }
    // The creature shaders use negative heat for a valid placement ghost.
    if (b.side === 'home' && b.type !== 'dornak' && b.type !== 'golem' && !creature(b.type) && !pen.heat && !pen.ghost) pen.heat = HOME;
    const blaze = this.s.rec && this.idx && b.slot >= 0 && !pen.ghost ? ablaze(this.idx.wounds.get(b.id), this.s.tick) : undefined; this.people.blaze = blaze;
    if (blaze) pen.scorch = Math.max(pen.scorch, blaze.char);
    if (blaze && !this.peeks && (b.type === 'warg' || b.type === 'golem' || creature(b.type))) this.engulfs(b, a, blaze, seed);
    if (b.type === 'dornak') return this.dornak(b, a, seed);
    if (CARRIERS.has(b.type ?? '') && !this.geared) { this.geared = true; loadGear().then(kit => { fitKit(kit, 'person', this.people.gearing); this.mounts.redraw?.(); }).catch(e => console.warn('Using plain tools', e)); }
    if ((b.type === 'reliefCavalry' || b.type === 'griffinKnight') && !this.lanced) { this.lanced = true; loadLances().then(kit => { fitKit(kit, 'person', this.people.gearing); this.mounts.redraw?.(); }).catch(e => console.warn('Using plain lances', e)); }
    if ((b.type === 'warhorse' || b.type === 'reliefCavalry') && this.s.rec && this.s.tick - b.born < 26) pen.ghost = Math.max(pen.ghost, 1 - (this.s.tick - b.born) / 26); // they come out of the brush
    this.people.equipped = b.side === 'home' && (this.equipped.has(b.id) ||
      !!this.s.rec && (this.idx?.equippedAt.get(b.id) ?? Infinity) <= this.s.tick);
    if (creature(b.type)) { this.mounts.draw(b, a, this.s.tick, seed, pen.ghost, pen.heat, !!pen.sel, this.s.rec, this.people.blood, this.people.gore, DWARF.has(b.type!) && this.idx && b.slot >= 0 && !pen.ghost ? this.duels.get(b.slot) : undefined, this.people.equipped ? this.people.dwarfKit : undefined); return; }
    const s = this.s, key = b.slot >= 0 ? b.slot : b.id; let w = this.walks.get(key); if (!w) this.walks.set(key, (w = newWalk()));
    if (isInfernalKind(b.type)) {
      // Rewinding to a pounce or a throw must land on the same foot.
      if (s.rec && b.slot >= 0) {
        let feet = this.steps.get(b.slot);
        if (!feet) this.steps.set(b.slot, feet = new Footfalls());
        w.d = feet.at(s.rec.frames, b.slot, this.fi, s.tick);
      } else {
        const d = Math.hypot(a[0]-w.x, a[2]-w.z);
        if (w.tick >= 0 && d < 1 && Math.abs(s.tick-w.tick) < 30) w.d += s.tick<w.tick ? -d : d;
      }
      w.tick=s.tick; w.x=a[0]; w.z=a[2];
      if (this.infernals.draw(b.type,b,a,s.tick,s.rec ? s.tick/HZ : s.time,seed,speed,w.d,this.fi,this.idx,this.backs)) return;
      // Always show a placement and a hittable body while its mesh streams in.
      b={...b,type:'footman'};
    }
    const dtick = s.tick-w.tick, riding = b.type === 'bowman' && s.rec ? this.dornaks.ride(b.id, a[0], sole(a, b.dims), a[2], w, Math.floor(a[8] + 1e-3) === ANIM.climb ? a[8] - ANIM.climb : -1) : 0;
    // A warg eases from one gait to the next, or it would drop out of a gallop into standing within a tick: its speed is that of the last two fifths of a second.
    if (b.type === 'warg' && s.rec && b.slot >= 0) { const t = Math.max(b.born, s.tick - 24); if (s.tick > t && pose(s.rec, b.slot, t, frameAt(s.rec, t), LATELY)) speed = hypot2(a[0] - LATELY[0], a[2] - LATELY[2]) * HZ / (s.tick - t); }
    if (riding > .5) speed = 0; if (s.rec) { faces(s.rec, b, s.tick, a); if (b.type === 'stealthGrappler') poised(s.rec, b, s.tick, a); if (swats(b) || b.type === 'stealthGrappler') Q.set(a[3], a[4], a[5], a[6]); }
    const acts = !!s.rec && !this.peeks && acting(s.rec, b.slot, s.tick); let jumped = false;
    if (s.rec && b.slot>=0 && b.type!=='warg') {
      if (this.people.recorded && this.idx && b.type !== 'golem' && !riding && (dtick < -10 || dtick > 120 || w.tick < 0 || acts && (dtick < 0 || dtick > s.dt * HZ * 14 + .5 /* further than it goes in that time even while skipping, see SKIP in stage.tsx */ || dtick && s.dt === 1 /* paused, and moved by hand */))) {
        this.people.astride = undefined; if (acts) this.walks.set(key, w = newWalk()); this.rehearse(b, w, seed, this.earlier, acts); jumped = true; if (b.type === 'mountedArcher' || b.type === 'reliefCavalry') { w.fresh = Math.floor(a[8] + 1e-3) !== ANIM.down; for (const f of w.feet) f.ox = f.oz = 0; } // the saddle of a moment ago is not known, and there is no step to finish
        Q.set(a[3], a[4], a[5], a[6]);
        w.tick = acts ? Math.ceil(s.tick) - 1 : s.tick - 1;
      }
      this.follow(b, w, s.tick, frameAt(s.rec, s.tick), seed);
    } else {
      const step=hypot2(a[0]-w.x,a[2]-w.z);
      if(w.tick>=0 && step<.6) { w.d+=dtick<0?-step:step; w.phase+=(dtick<0?-step:step)/wargStride(speed); }
      if (s.rec && b.slot >= 0) { let feet = this.steps.get(b.slot); if (!feet) this.steps.set(b.slot, feet = new Footfalls(wargStride)); w.phase = feet.at(s.rec.frames, b.slot, frameAt(s.rec, s.tick), s.tick); }
    }
    if(s.tick<w.tick || s.tick>w.tick+30)w.fresh=true;
    const dt = acts && (jumped || dtick === 0) ? (s.tick - w.tick) / HZ /* while paused no time goes by for him */ : s.dt; w.x=a[0];w.z=a[2];w.tick=s.tick;
    if (b.type === 'golem' && this.golem(b, a, speed, seed, w.d)) return;
    const recorded = Math.floor(a[8] + 1e-3);
    // A crew member can have a walking frame between decisions while still
    // assigned to push. Never replace a dodge, attack or fall.
    const pushing = recorded === ANIM.push || (recorded === ANIM.move && this.idx?.note(b.id, s.tick)?.state === 'push');
    let code = pushing ? ANIM.push : ripping(this.idx, b, s.tick, recorded) ? ANIM.uproot : recorded;
    // From the moment a hand goes to a ladder until it is back they carry, and nobody carries one that is out of reach.
    const hold = b.slot >= 0 && s.rec && b.side !== 'home' && (code === ANIM.move || code === ANIM.carry || (code === ANIM.climb && !this.rails.holding(b.slot))) ? this.rails.hold(b.slot) : undefined;
    if (hold?.busy) code = ANIM.carry; else if (b.side !== 'home' && code === ANIM.carry && s.rec) code = ANIM.move;
    const haul = pushing && b.side !== 'home' && s.rec && this.idx && b.slot >= 0 ? haulOf(s.rec, this.idx, b, a, s.tick, (b.dims[0] + b.dims[1]) * 2 / 1.74, seed) : undefined; takesHaul(haul);
    let bar = haul ? haulBar(haul) : pushing && b.side !== 'home' && s.rec && this.idx ? this.grips.at(s.rec, this.idx, a, s.tick) : undefined;
    if (recorded === ANIM.pull && s.rec && this.idx) bar = this.pullGrip(b.id, s.rec, this.idx, s.tick);
    if (code !== ANIM.down && this.people.gore && s.rec && this.idx!.down.get(b.id)! <= s.tick && fateAt(s.rec, b.id, s.tick)?.flung) code = ANIM.down; // a club has them on the tick it lands, not two later when the nearer frame says so
    const tall = (b.dims[0] + b.dims[1]) * 2, upy = 1 - 2 * (Q.x * Q.x + Q.z * Q.z); let flop = THREE.MathUtils.clamp((0.85 - upy) / 0.35, 0, 1); const left = b.died - s.tick, gets = this.getsUp(s.rec, b, s.tick, code), heavy = this.gathers(s.rec, b, a, s.tick); if (gets || heavy || code === ANIM.crawl || tangled(b.type, code)) flop = 0;
    if (!this.people.gore && b.died < Infinity && code === 9 && left < 100 && !(s.rec && risen(s.rec, b, a))) pen.ghost = Math.max(pen.ghost, 1 - left / 100);
    const down = code === ANIM.down, onset = down ? this.idx?.down.get(b.id) : undefined;
    const elapsed = onset === undefined ? 2 : Math.max(0, s.tick - onset) / HZ;
    let floor = sole(a, b.dims); const low = onset !== undefined && b.slot >= 0 && (b.type === 'troll' ? kneels(s.rec!, b.id, onset) : (b.type === 'siegeGiant' || (b.type === 'necromancer' || b.type === 'sapper') && floor < .6) && this.whole(s.rec!, b.id));
    this.people.shot = undefined; this.people.waits = false; this.people.spill = this.people.air = this.people.over = this.people.slump = 0; this.people.lay = false;
    this.people.logs = s.rec && b.kind === 'unit' && !b.animal ? logsAt(s.rec, s.tick, frameAt(s.rec, s.tick)) : undefined;
    if (down && s.rec && onset !== undefined && b.slot >= 0) {
      // A capsule that tips over may dip into the ground on its way. The body lies on what it stood on, unless that has gone from under it.
      const o = b.slot * STRIDE, fi = this.fi, start = this.fallStart;
      if (pose(s.rec, b.slot, onset, frameAt(s.rec, onset), start)) { this.people.lay = Math.abs(1 - 2 * (start[3] ** 2 + start[5] ** 2)) < .5; const dip = sole(start, b.dims) - floor; if (dip > 0) floor += dip * (1 - THREE.MathUtils.smoothstep(dip, .15, .32)) * (1 - THREE.MathUtils.smoothstep(elapsed, .6, 1.1));
        const off = b.type === 'bowman' && this.dornaks.fell(s.rec, start, onset); if (off) P.y -= b.dims[1] * offItsBack(Q);
        if (off && elapsed < 1.2) { this.people.slump = THREE.MathUtils.smoothstep(elapsed, .04, .22) * (1 - THREE.MathUtils.smoothstep(elapsed, .5, .85)); floor -= .8 * this.people.slump; } }
      // The ground stops him all at once, but he folds up on it over some ticks.
      for (let i = fi, late = 0; i > 0 && (late = Math.max(0, s.tick - s.rec.frames[i].tick)) < CRUMPLES; i--) { const one = s.rec.frames[i - 1], two = s.rec.frames[i]; if (one.n <= b.slot || two.n <= b.slot || one.tick < onset) break;
        this.people.air = Math.max(this.people.air, THREE.MathUtils.clamp(((one.xf[o + 1] - two.xf[o + 1]) / QP * HZ / Math.max(1, two.tick - one.tick) - 3) / 1.5, 0, 1) * (1 - THREE.MathUtils.smoothstep(late, 2, CRUMPLES))); }
    }
    tumble.t = -1; this.people.low = this.people.ridden = this.people.dying = undefined; this.people.airy = 0; this.people.whirl[1] = !down && b.type !== 'warg' && b.slot >= 0 && s.rec ? this.whirl(s.rec, b.slot, flop) : 0;
    V.set(0, -tall / 2, 0).applyQuaternion(Q).add(P);
    if (riding) { V.add(this.dornaks.moved); this.dornaks.hang(Q); }
    if (b.type === 'bowman' && b.slot >= 0) V.y += this.dornaks.clears(V, Q, tall);
    if (b.type === 'warg') { // knocked over but alive, it goes down on its side and scrambles on
      // The collider tips along its vertical axis, a little on every slope and
      // bump and wholly in a fall. A four-legged animal's
      // spine runs forward, so keep its heading and roll about the spine.
      const start = this.fallStart;
      if (s.rec && onset !== undefined && pose(s.rec, b.slot, onset, frameAt(s.rec, onset), start))
        Q.set(start[3], start[4], start[5], start[6]);
      U.set(0, 0, 1).applyQuaternion(Q); let yaw = Math.atan2(U.x, U.z);
      if (!down && flop > .1 && s.rec && b.slot >= 0) { const k = this.sprawl(s.rec, b.slot, s.tick, P.x, P.z); if (k) { yaw = k.yaw; this.people.spill = k.spill; } }
      Q.setFromAxisAngle(Z.set(0, 1, 0), yaw);
      V.set(P.x, floor, P.z);
    } else if (low && b.type !== 'troll') this.people.low = this.giantFalls(s.rec!, b, w, onset!, s.tick, V, Q, tall, floor);
    else if (low) { // the battle has it standing yet, and lets it tip over later
      const a = this.fallStart; Q.setFromAxisAngle(Z.set(0, 1, 0), Math.atan2(2 * (a[3] * a[5] + a[6] * a[4]), 1 - 2 * (a[3] * a[3] + a[4] * a[4]))); leaveStance(w, ANIM.down, elapsed * HZ, V, Q); this.people.low = this.lame.sinks(s.rec!, b, onset!, V, Q, floor, tall / 1.74, seed, elapsed * HZ);
    } else if (down) {
      const threw = s.rec && onset !== undefined && b.slot >= 0 && !!this.idx && unhorsed(s.rec, b, onset, s.tick, a, V, Q, tall / 2); if (threw && elapsed < 1.6) floor = Math.min(floor, tumble.floor);
      let upy = this.upright(Q); const f = this.people.gore && s.rec ? fateAt(s.rec, b.id, s.tick) : undefined;
      const drop = s.rec && onset !== undefined && b.slot >= 0 ? hurtled(s.rec, b.slot, onset, s.tick) : undefined, rode = this.people.ridden = !threw && s.rec && onset !== undefined ? riddenOf(s.rec, b) : undefined, shot = !threw && !rode && s.rec && onset !== undefined && b.slot >= 0 && (!f || plain(f)) && !drop ? shotOf(s.rec, b.id) : undefined, fells = shot && felledOf(s.rec!, b); this.people.shot = fells ? undefined : shot;
      const settles = !fells && !threw && !rode && s.rec && onset !== undefined && b.slot >= 0 && !hulk(b.type) && b.type !== 'golem' && b.type !== 'bowman' && !(drop && drop.landed === undefined) && !f?.flat && !f?.flung && !f?.half && !f?.maul; this.people.airy = drop && settles !== undefined ? drop.landed === undefined ? -THREE.MathUtils.smoothstep(s.tick - drop.from, 0, 12) : (drop.landed - onset!) / HZ : 0; if (settles && !shot) { steady(s.rec!, b.slot, drop?.landed ?? onset!, s.tick, Q); upy = this.upright(Q); V.set(0, -tall / 2, 0).applyQuaternion(Q).add(P); }
      if (shot) floor = Math.min(floor, shot.floor); // the battle's round body may climb over somebody, two steps from where he is seen to lie
      if (fells) { this.people.low = this.plateFall.at(s.rec!, b, fells, s.tick, V, Q, floor); upy = 1; }
      else if (shot) upy = this.shotDown(s.rec!, b, shot, onset!, elapsed, V, Q, P, tall, floor, seed);
      else if (settles && floor < HIGH) { LEANT.copy(Q); topples(s.rec!, b.slot, drop?.landed ?? onset!, Q, elapsed - (drop ? (drop.landed! - onset!) / HZ : f?.neck !== undefined && f.cues.some(c => c[1] === 'snap') ? HELD /* he stays on his feet until the second crack */ : f?.fell && f.landed !== undefined ? (f.landed - f.tick) / 60 /* off a wall it is the ground that throws him over, not the time he spent in the air */ : 0), seed, drop ? drop.high : this.fallStart[1]); /* what falls towards the ground is not thrown flat between one picture and the next */ Q.slerp(LEANT, Math.max(this.people.air, THREE.MathUtils.clamp((floor - LOW) / (HIGH - LOW), 0, 1))); const now = this.upright(Q); V.y += b.dims[0] * (upy - now); upy = now; }
      // Match the chest thickness rather than the radius of the upright capsule.
      if (!fells) V.y += (tall * .104 - b.dims[0]) * (1 - Math.abs(upy)) - .17 * this.people.slump; // shot on a Dornak's back he sinks onto the rail and goes over that
    } else if (gets) this.getting(b, a, s.tick);
    else if (heavy) { this.gathers(s.rec, b, a, s.tick); this.people.low = this.plate; if (this.plate.by > .3) code = ANIM.move; /* no hand goes to a hilt while it still holds him up */ }
    else V.y -= flop * .1;
    const wins = !down && !!s.rec && b.slot >= 0 && !heavy && !gets && this.plateWin.ready(s.rec, b, s.tick); if (wins && this.plateWin.by > .3) code = ANIM.move; // what he does with whoever he has beaten: plateFinish.ts
    if (s.rec && this.idx && b.slot >= 0 && !down) cues(s.rec, this.idx, b, s.tick); else forget();
    const work = s.rec && this.idx && b.slot >= 0 && !down && !flop && !haul && !hulk(b.type) && (code === ANIM.crank || code === ANIM.push || code === ANIM.move && speed < .18 && this.idx.note(b.id, s.tick)?.state === 'crew') ? workOf(s.rec, this.idx, b, a, V, s.tick, tall, seed) : undefined;
    this.mans(b.slot, work, V, Q, tall / 1.74); takesWork(work); if (work) { bar = work.bar; if (code === ANIM.move) code = ANIM.crank; }
    const span = code === ANIM.climb && this.idx ? this.rails.across(this.idx, b.id, s.tick, V, Q) : undefined;
    if (!span && code === ANIM.climb && s.rec && this.idx && this.crossing.step(s.rec, this.idx, V, s.tick)) { code = ANIM.move; floor = V.y; /* the planks of the tower, not the wall he is on in the battle */ }
    else if (!span && !down && recorded !== ANIM.climb && s.rec && this.idx && this.crossing.stands(s.rec, this.idx, V, s.tick)) floor = V.y; // he strikes at somebody from the ramp
    this.overWall.slack = 0;
    const over = !span && s.rec && this.idx && b.slot >= 0 && b.side !== 'home' ? this.overWall.at(s.rec, this.idx, b, a, s.tick, V, Q, seed, buildOf(b.type ?? 'footman', seed, tall / 1.74), down) : undefined;
    this.people.slack = gets ? this.rises.slack : heavy ? this.plate.slack : wins ? this.plateWin.slack : this.overWall.slack; if (down) floor += this.overWall.sunk;
    if (over) { code = ANIM.climb; if (this.overWall.cue) this.people.noise(this.overWall.cue, b.type ?? '', V.x, V.y, V.z, tall / 1.74); }
    if (!span && s.rec && (code === ANIM.carry || code === ANIM.climb)) {
      bar = (code === ANIM.climb ? this.crossing.rail : undefined) ?? this.rails.at(b.slot, V, Q, code === ANIM.carry);
    }
    const duel = this.idx ? this.onGuard(this.duels, b.slot, code, flop, s.tick, a[8] - Math.floor(a[8] + 1e-3)) : undefined;
    // Keep the planted feet and committed swing plane when several blows
    // land in the same wind-up. Wounds still affect the arm and grip.
    this.people.paired = !!s.rec && b.slot >= 0 && acting(s.rec, b.slot, s.tick);
    if (!down && !over) this.flinches(b, duel, code, flop, s.tick, w);
    // Placement previews have no recorded body. Reading slot -1 would give
    // the skeleton NaN joint angles once enough frames exist for momentum.
    if (code === ANIM.shoot && riding > .5 && this.dornaks.landing(a[8] - code)) { code = ANIM.move; speed = 0; }
    const lean = !down && b.slot >= 0 && s.rec && b.type !== 'warg' && flop < 0.1 && (code === ANIM.move || code === ANIM.carry || code === ANIM.push || riding > .5) ? this.lean : undefined;
    if (lean && riding > .5) this.dornaks.sway(lean, code === ANIM.shoot ? a[8] - code : 0);
    else if (lean && s.rec) this.leans(s.rec, b.slot, s.tick);
    if (hold?.turn && !down && !over && !span) Q.premultiply(q2.setFromAxisAngle(U.set(0, 1, 0), hold.turn));
    const lift = this.idx && code === ANIM.throw ? this.rocks.get(b.slot) : undefined;
    let job = code === ANIM.work && flop < .05 ? this.stations.workers.get(b.slot) : undefined;
    if (job?.chops) { // a step back from the shed, where a log lies
      V.copy(job.position).addScaledVector(U.set(0, 0, -1).applyQuaternion(job.facing), .95); Q.copy(job.facing); doing.cue = 'log'; doing.u = s.tick / 132 + seed * 5; job = undefined;
    }
    if (job) {
      V.copy(job.position);
      Q.copy(job.facing);
      this.buildings.work(job, M.compose(V, Q, S.setScalar(tall / 1.74 * (actorName('villager', seed) === 'goodwife' ? .95 : 1))));
    }
    const rail = code === ANIM.move && recorded === ANIM.climb && this.crossing.low ? this.crossing.low : this.cartTracks.length && !down && !job && !lift && !span && !flop && code !== ANIM.climb && !hulk(b.type)
      ? railPose(this.cartTracks, V.x, V.y, V.z, 2*(Q.x*Q.z+Q.w*Q.y), 1-2*(Q.x*Q.x+Q.y*Q.y), tall)
      : undefined;
    this.people.dread = s.rec && b.slot >= 0 && !b.animal ? dread(s.rec, b.id, b.slot, s.tick) : 0;
    this.people.last = down ? this.idx?.wounds.get(b.id)?.findLast(w => w.last) : undefined;
    const own = down && this.people.gore && s.rec ? fateAt(s.rec, b.id, s.tick) : undefined; if (own?.flat && s.rec) this.people.over = weightOver(s.rec, b.slot, this.idx?.wounds.get(b.id)?.findLast(w => w.last)?.by ?? '', (own.whole ?? own).tick, s.tick); this.people.roof = own?.falls && s.rec && b.type !== 'warg' ? roofOver(s.rec, b.slot, this.idx?.wounds.get(b.id)?.findLast(w => w.last)?.by ?? '', own.whole!.tick, s.tick) : undefined;
    if (b.type === 'warg' && !b.animal && s.rec && b.slot >= 0) {
      this.people.dying = down && this.idx && onset !== undefined ? dying(s.rec, this.idx, b, onset, s.tick) : undefined;
      this.people.waits = this.idx?.note(b.id, s.tick)?.reason === 'Waiting for an opening';
      const p = elbowRoom(s.rec, b.slot, s.tick, frameAt(s.rec, s.tick), V.x, V.z, Math.atan2(2 * (a[3] * a[5] + a[6] * a[4]), 1 - 2 * (a[3] * a[3] + a[4] * a[4])), this.people.gore);
      const h = this.people.hunt = this.people.gore && !down ? hunting(s.rec, b.id, b.slot, s.tick) : undefined, k = h ? 1 - h.firm : 1; V.x += p.x * k + (h?.dx ?? 0); V.y += h?.dy ?? 0; V.z += p.z * k + (h?.dz ?? 0);
      const o = standOff(s.rec, b.slot, s.tick, this.people.gore); V.x += o.x; V.z += o.z;
    } else if (own?.maul && !own.maul.dog && s.rec) { const p = dragged(s.rec, own, b.slot, s.tick); V.x += p.x; V.z += p.z; }
    else if (own?.flung && own.at) { const by = shoved(own, s.tick), a = own.at[3] + own.yaw - (own.swung ?? 0); V.x += Math.sin(a) * by; V.y += lifted(own, s.tick); V.z += Math.cos(a) * by; const round = swept(own, s.tick); V.x += Math.cos(a) * round; V.z -= Math.sin(a) * round;
      const over = bowled(own, s.tick); if (over) { V.x -= Math.sin(a) * Math.sin(over) * .5; V.z -= Math.cos(a) * Math.sin(over) * .5; V.y += tall / 2 * (1 - Math.cos(over)); Q.premultiply(q2.setFromAxisAngle(U.set(Math.cos(a), 0, -Math.sin(a)), over)); }
      if (slumps(own)) { floor = Math.min(floor, own.at[1]); flungLow(own, s.tick, V, Q, tall / 2, a); } const spin = slumps(own) ? 0 : spun(own, s.tick); if (spin) Q.multiply(q2.setFromAxisAngle(U.set(0, 1, 0), spin)); }
    else if (b.type === 'sapper' && s.rec && b.slot >= 0) { const p = standsBack(s.rec, b, s.tick, down ? elapsed * HZ : 0); V.x += p.x; V.z += p.z; const in_ = standsIn(s.rec, a[0], a[1], a[2], s.tick, down ? .3 : b.dims[0] + b.dims[1]); V.y -= in_; if (down) floor -= in_; }
    else if (HEWS[b.type!] && s.rec && b.slot >= 0) { const p = makesRoom(s.rec, b, s.tick, down ? elapsed * HZ : 0, HEWS[b.type!]!, t => hewsAt(s.rec!, this.idx, b, t)); V.x += p.x; V.z += p.z; }
    if (down && !low && hulk(b.type) && s.rec) V.y += crash(grounded(s.rec, b.id), s.tick);
    if (s.rec && b.type !== 'warg' && !low) { if (down) leaveStance(w, ANIM.down, elapsed * HZ, V, Q); else keepStance(w.stance, a, tall, V, Q); }
    if (wins) { const win = this.plateWin; win.moves(V, Q); this.people.low = win; speed = Math.max(speed * (1 - win.by), win.speed); w.phase += win.walked; w.pace = Math.max(w.pace, win.speed); }
    if (this.people.ridden) floor = under(s.rec!, b, this.people.ridden, s.tick, floor); if (this.people.ridden) thrownOn(s.rec!, b, this.people.ridden, s.tick, V, Q, tall / 2, floor);
    this.people.mauled = down && !low && !this.people.low && s.rec && b.kind === 'unit' && b.side === 'home' ? struckBack(s.rec, this.idx?.wounds.get(b.id)?.findLast(w => w.last), b.slot, s.tick, V, Q, tall / 2, floor) : undefined;
    if (isKnight(b.type)) this.overBody(down, s.tick);
    const held = !down && flop && this.idx ? pinned(this.idx, b.slot, s.tick) : undefined; this.people.nose = held && this.wildlife.noses.get(held.bear); this.people.lost = this.idx && s.rec && b.kind === 'unit' && (down || this.idx.hurts.has(b.id)) ? dropped(s.rec, this.idx, b.slot, s.tick, this.idx.down.get(b.id) ?? Infinity) : undefined; if (!this.people.lost && s.rec && b.kind === 'unit' && b.slot >= 0) this.people.lost = flingsAway(s.rec, b, s.tick);
    const climb = code === ANIM.climb && b.type === 'bowman' ? this.dornaks.cling(M.compose(V, Q, S.setScalar(tall / 1.74)), a[8] - code, s.tick - w.seen) : riding > .5 && this.dornaks.holds(code) ? this.dornaks.brace(M.compose(V, Q, S.setScalar(tall / 1.74))) : undefined; if (climb) { code = ANIM.move; speed = 0; bar = undefined; }
    this.people.grasp = code === ANIM.carry && !flop && !span ? hold : undefined; this.people.slung = climb?.slung ?? (b.type === 'bowman' && s.rec && !down ? this.dornaks.fetch(s.rec, b.slot, s.tick, code) : 0); this.people.fetching = climb || b.type !== 'bowman' || down ? 0 : this.dornaks.fetching;
    this.people.maimed = WHOLE; const lame = s.rec ? this.hobble(s.rec, b, s.tick, seed, flop, recorded, a[8] - recorded) : undefined; if (lame) { this.people.slack = lame.into; if (pen.ghost < .3) this.hauls(b, lame.pulls, s.tick, V); }
    this.people.beset = down || flop > .1 || over || span || hulk(b.type) ? undefined : this.mounts.beset(b, V, Q, tall, s.tick);
    const seat = s.rec && !down && b.slot >= 0 ? this.mounts.ride(b, a, s.rec) : undefined, hung = down ? undefined : this.mounts.carried(a, tall, s.rec, b.slot, s.tick), at = seat ? seat.at : hung ?? M.compose(V, Q, S.set(1, 1, 1)); if (seat || hung) speed = 0;
    takesPike(b.type === 'pikeman' && s.rec && !down && b.slot >= 0 ? pikeOf(s.rec, b, s.tick, code) : undefined);
    const foot = b.animal || hulk(b.type) || seat || hung || span || job || riding > .5 ? undefined : footingOf(s.rec, b, s.tick, code); takesFooting(foot);
    if (this.lain(foot, flop, tall, w)) at.compose(V, Q, S.set(1, 1, 1));
    takesClub(down ? null : s.rec, this.idx, b, s.tick, code);
    if (b.type === 'sapper' && code === ANIM.strike) takesPost(s.rec, b, s.tick);
    doing.low = code === ANIM.strike && !down && !hulk(b.type) && b.slot >= 0 ? stoopOf(this.idx, b, s.tick, a[1] - tall / 2, tall / 1.74) : 0;
    this.people.aloft = !!hung; if (hung) this.people.slack = dangling.free; /* or his boots would look for ground in the air, and hold on to it */ this.people.astride = seat && { turn: seat.turn, gait: seat.gait, run: seat.run, rise: seat.rise, lance: b.type === 'reliefCavalry' ? lanceOf(s.rec, b, s.tick) : undefined, spear: b.type === 'griffinKnight' ? spearOf(s.rec, b, s.tick, seat.at, code === ANIM.strike ? a[8] - code : 1) : undefined, aim: code === ANIM.shoot && s.rec ? aimOf(s.rec, b, s.tick, a[8] - code, seat.at) : undefined, heave: seat.heave, nose: seat.nose, rush: seat.rush, veer: seat.veer, air: seat.air, beat: seat.beat };
    if (b.type === 'stealthGrappler') this.people.knives = takesKnife(s.rec, this.idx, b.id, b.slot, s.tick, a); this.people.keg = !((this.idx?.blown.get(b.id) ?? Infinity) <= s.tick);
    this.people.look = lookOf(b.nameId ?? rootId(b.id), b.type ?? 'footman', this.s.blueprint.seed);
    const tracked = hulk(b.type) && !down && !pen.ghost && !!this.idx?.barbs.length, alight = !!blaze && b.type !== 'warg';
    const bed = gets ? this.beds.get(b.id) : undefined, mine = bed || tracked || alight ? this.people.model(b.type!, seed) : undefined, nth = mine?.n ?? 0;
    const brawl = this.people.brawl = hulk(b.type) && this.idx && b.slot >= 0 && s.rec ? brawlAt(s.rec, this.idx, b, s.tick, tall / 1.74, headingOf([Q.x, Q.y, Q.z, Q.w], 0), this.people.sink) ?? tossAt(this.idx, b, s.tick, tall / 1.74, U.set(V.x, V.y - this.people.sink, V.z), headingOf([Q.x, Q.y, Q.z, Q.w], 0)) ?? struggleAt(this.idx, b, s.tick, tall / 1.74, U.set(V.x, V.y - this.people.sink, V.z), headingOf([Q.x, Q.y, Q.z, Q.w], 0)) : undefined, lies = brawl?.lies; for (const l of this.people.maimed) { const from = s.rec && !l.from && woundIn(this.idx!, b.slot, l.tick, l.off, tall / 1.74); if (from && l.at) flung(this.idx!, b.slot, l, U.fromArray(from), S.fromArray(l.at)); } if (brawl) { speed *= 1 - brawl.w; bar = this.people.lost = undefined; /* whoever is seized drops what he holds, but he does not */ if (!seat && !hung) at.compose(V, Q.premultiply(q2.setFromAxisAngle(U.set(0, 1, 0), brawl.turn)), S.set(1, 1, 1)); } if (lies) { code = ANIM.move; flop = 0; this.people.low = this.people.mauled = this.people.last = undefined; } // he lies as the clip leaves him, and not as the battle tips him over
    const ram = this.people.ram = !down && pushing && !bar && s.rec && this.idx
      ? ramGrip(s.rec, this.idx, b.id, b.type ?? '', V, s.tick) : undefined;
    this.people.lowerForRam = (code === ANIM.setDown || code === ANIM.setStone) && !!this.idx?.note(b.id, s.tick)?.engine;
    this.people.leansOn = !down && s.rec && this.idx
      ? pushing ? ram?.palms ?? handsOn(s.rec, this.idx, b.type, V, code, s.tick) : careHands(s.rec, this.idx, b, a, code, s.tick)
      : undefined;
    const shooting = code === ANIM.shoot ? this.idx?.note(b.id, s.tick)?.reason : undefined;
    this.people.plunging = !!shooting?.startsWith('Rain of');
    const how: Parameters<PeopleArt['draw']> = [(b.type === 'golem' ? 'troll' : b.type ?? 'footman') as 'footman', at, code, down && !lies ? elapsed : code===ANIM.crank && bar ? (s.tick%80)/80 : code === recorded ? code === ANIM.shoot ? riding > .5 ? this.dornaks.tempo(a[8] - code) : tempo(a[8] - code, seed) : a[8] - code : (s.tick % 80) / 80, speed, w, s.time, dt, seed, a[9], flop, s.wind, tall / 1.74, this.idx ? activeWounds(this.idx, b.id, s.tick, this.injuries) : this.scars.get(b.id), s.tick, lean, lift, bar, lame ? undefined : duel, !lies && (down || flop || w.lies) ? floor : undefined, job ?? climb ?? lame ?? over, span,
      !!shooting?.startsWith('Fire arrows') || !!shooting?.startsWith('Rain of fire arrows'),
      code === ANIM.climb && bar && !span ? this.crossing.rail && this.crossing.ascent.poles ? this.crossing.ascent : this.rails.ascent(b.slot, V) : undefined,
      code !== ANIM.capture ? undefined : V.distanceToSquared(this.bellCord)<12 ? this.bellCord : V.distanceToSquared(this.eastCord)<12 ? this.eastCord : undefined, b.id, code === ANIM.pull && this.cutting, rail, lies && !own?.off ? undefined : own, held];
    if (this.peeks) this.peeks = this.unseen(b, how, this.heads); else if (!this.beheads(b, how)) this.people.draw(...how); this.people.maimed = WHOLE; if (brawl && this.idx && rideOf(this.idx, b.id, s.tick)) this.people.back(b.id, this.backs); this.people.brawl = undefined; if (bed && mine?.fine && mine.n > nth) mine.wakes(nth, bed, stirred(s.tick - b.born));
    if (alight && !this.peeks) {
      const K = buildOf(b.type ?? 'footman', seed, tall / 1.74);
      flamesOn(blaze, this.reduced || this.alight > 60, seed, (bone, y, k, r, n) => { V.set(0, y, 0); if (!mine?.spot(nth, bone, V)) V.set((n % 2 - .5) * .2, tall * (.35 - .1 * n), 0).applyQuaternion(Q).add(P); const big = Math.max(0, K - 1.15); /* out of the flesh of a giant */ this.flame(V.x + big * .42 * Math.sin(n * 2.4 + seed * 6), V.y + big * .18, V.z + big * .42 * Math.cos(n * 2.4 + seed * 6), k * (1 + .6 * Math.min(1.5, big)), r * K, (seed + n * .37) % 1); this.alight++; this.flames[this.nFlames - 1].licks = n > 0 && blaze.fire > .02; });
    }
    if (tracked && mine && mine.n > nth) this.mounts.cables.hides.set(b.id, { actor: mine, instance: nth, gore: this.people.gore });
    if (club.on && !down) {
      const log = clubPose(s.rec!, this.people.shaft, s.tick);
      if (log) {
        // Broken bindings still on the wood follow the drawn club. Its
        // collision body stays parked by the giant's chest.
        const i = this.carriedLogs.size;
        const at = this.logSockets[i] ??= new Float32Array(POSE);
        at.set(log.pose);
        this.carriedLogs.set(log.meta.slot, at);
        this.body(log.meta, log.pose, 0, undefined, 0, true);
      }
    }
    if (b.type === 'warg' && !b.animal && s.rec && this.idx && b.slot >= 0) this.wargs.draw(this.people.model('warg', seed)!, b, s.tick, s.rec, this.idx, this.people.gore, pen.ghost, this.people.look, this.people.sink);
    if (this.people.stone) { pen.tint(C.boulder); this.b.boulder.put(this.people.stone); } forget();
    if (lift?.held) { pen.tint(C.boulder); this.b.boulder.put(lift.matrix); }
    const f = this.people.torch; if (f && pen.ghost < 0.3 && flop < 0.8) this.flame(f.x, f.y, f.z, b.type && OWN_GLOW.has(b.type) ? this.people.glow : code === ANIM.shoot ? .045 : .14, 0, seed);
    const t = this.people.brand; if (t && pen.ghost < .3 && flop < .8) this.flame(t.x, t.y, t.z, .039, 0, seed);
  }
  /** Flames on a beast, or on anybody else who is no person with a skeleton of ours: along the back and the flanks. */
  private engulfs(b: BodyMeta, a: Float32Array, blaze: Blaze, seed: number) {
    const k = b.type === 'golem' ? 0 /* stone */ : Math.max(blaze.fire, .4 * blaze.singe); if (k < .03) return;
    const [r, hh] = b.dims, tall = b.animal === 'dog' ? .56 : b.animal === 'bear' ? 1.6 : (r + hh) * 2, man = tall > r * 2.6 && DWARF.has(b.type!), long = man ? r * .5 : Math.max(.5, r * 1.5), N = this.reduced ? 2 : blaze.fire > .03 ? 5 : 1;
    const yaw = Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4])), lies = Math.floor(a[8] + 1e-3) === ANIM.down, low = sole(a, b.dims);
    for (let i = 0; i < N; i++) { const at = (N > 1 ? i / (N - 1) - .5 : 0) * 2 * long, side = (i % 2 - .5) * r * (man ? .9 : 1.5), stood = tall * (man ? .3 + .1 * i : .62 + .1 * (i % 2)), lain = (b.animal === 'bear' ? .6 : .15) + .1 * (i % 2), up = lies ? stood + (lain - stood) * Math.min(1, (blaze.dead ?? 60) / 48) /* they sink with it as it falls */ : stood; this.flame(a[0] + Math.sin(yaw) * at + Math.cos(yaw) * side, low + up, a[2] + Math.cos(yaw) * at - Math.sin(yaw) * side, (b.animal === 'dog' ? .36 : .7) * k, b.animal === 'dog' ? .1 : .1 + r * .3, (seed + i * .37) % 1); this.flames[this.nFlames - 1].licks = i > 0; }
  }
  /** How far those at an engine are drawn from where the battle has them, which way round, and when that was. */
  private posts = new Map<number, Hands & { x: number; z: number; yaw: number; tick: number; idle: boolean }>();
  private posted = [-1e4, -1e4];
  /** Takes somebody to where his work at an engine is, a step at a time, and back when he leaves it. */
  private mans(slot: number, work: ReturnType<typeof workOf>, at: THREE.Vector3, facing: THREE.Quaternion, K: number) {
    const tick = this.s.tick, p = this.posted; if (p[1] !== tick) { p[0] = p[1]; p[1] = tick; }
    let o = this.posts.get(slot); if (!work && !o) return; const own = 2 * Math.atan2(facing.y, facing.w), wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
    const x = work ? work.at.x - at.x : 0, z = work ? work.at.z - at.z : 0, yaw = work ? wrap(work.yaw - own) : 0; if (!o) this.posts.set(slot, o = { x: 0, z: 0, yaw: 0, tick: p[0], idle: true, right: new THREE.Vector3(), left: new THREE.Vector3(), on: [0, 0] });
    const ticks = tick - o.tick, snap = ticks < 0 || ticks > 40; o.tick = tick;
    if (snap) { o.x = x; o.z = z; o.yaw = yaw; } else { const dx = x - o.x, dz = z - o.z, d = hypot2(dx, dz), k = d ? Math.min(1, .034 * ticks / d) : 1, turn = wrap(yaw - o.yaw); o.x += dx * k; o.z += dz * k; o.yaw = wrap(o.yaw + THREE.MathUtils.clamp(turn, -.085 * ticks, .085 * ticks)); }
    if (!work && hypot2(o.x, o.z) < .001 && Math.abs(o.yaw) < .001) { this.posts.delete(slot); return; }
    at.x += o.x; at.z += o.z; facing.premultiply(q2.setFromAxisAngle(U.set(0, 1, 0), o.yaw)); if (work) { follows(work, o, ticks, snap, o.idle); fits(work, at, own + o.yaw, K); this.engines.props(work.props, work.n); } o.idle = !work;
  }
  private upright(q: THREE.Quaternion) { return 1 - 2 * (q.x * q.x + q.z * q.z); }
  /** Hooks with their ropes, and knives, from the hand to wherever they stick. */
  private tossed() {
    const { rec: r, tick } = this.s, ix = this.idx; if (!r || !ix) return;
    for (const id of ix.tossed) {
      const s = ix.shots.get(id)!; if (tick < s.born) continue; const t = (Math.min(tick, s.end) - s.born) / HZ, stuck = tick >= s.end; V.set(s.from[0] + s.vel[0] * t + s.acc[0] * t * t / 2, s.from[1] + s.vel[1] * t + s.acc[1] * t * t / 2, s.from[2] + s.vel[2] * t + s.acc[2] * t * t / 2);
      const yaw = Math.atan2(s.vel[0], s.vel[2]); pen.reset();
      if (s.what === 'knife') { if (tick > s.end + 240 || tick - s.born > 900 || stuck && s.hit && r.bodies[ix.slot.get(s.hit) ?? -1]?.kind === 'unit') continue; Q.setFromAxisAngle(U.set(0, 1, 0), yaw).multiply(q2.setFromAxisAngle(U.set(1, 0, 0), stuck ? .25 : t * 26)); this.people.hurled('dagger', M.compose(V, Q, S.setScalar(1))); continue; }
      const next = ix.tossed.some(i => { const o = ix.shots.get(i)!; return o !== s && o.what === 'hook' && o.by === s.by && o.born > s.born && o.born <= tick; }); if (next || ix.unhooked.get(s.by)?.some(d => d > s.born && d <= tick)) continue;
      const slot = ix.slot.get(s.by), b = slot === undefined ? undefined : r.bodies[slot]; if (!b) continue;
      // the battle throws it from the middle of her: it is drawn from where it left her, and the rope from her hand
      const flies = !stuck && pose(r, b.slot, tick, frameAt(r, tick), this.cast); if (flies) {
        const c = this.cast, feet = c[1] - b.dims[0] - b.dims[1], by = Math.max(0, 1 - t / .45); threw(Math.floor(c[8] + 1e-3) === ANIM.roof ? c[8] % 1 : 1, HAND, HOOK); HAND.applyAxisAngle(U.set(0, 1, 0), yaw).add(U.set(c[0], feet, c[2]));
        V.addScaledVector(HOOK.applyAxisAngle(U.set(0, 1, 0), yaw).add(U.set(c[0] - s.from[0], feet - s.from[1], c[2] - s.from[2])), by * by);
      }
      // caught by a claw over the edge, the shank hanging down outside; in the air it turns over once
      Q.setFromAxisAngle(U.set(0, 1, 0), yaw + Math.PI).multiply(q2.setFromAxisAngle(U.set(1, 0, 0), stuck ? -Math.PI / 2 - .25 : t * 9)); this.people.hurled('hook', M.compose(stuck ? V.addScaledVector(U.set(Math.sin(yaw), 0, Math.cos(yaw)), -.09).setY(V.y - .14) : V, Q, S.setScalar(1)));
      if (stuck) { // over the edge, and while somebody hangs on it, taut through their hands
        const g = gripOf(r, s), low = s.from[1] - 1.45, feet: number[] = []; let on = false;
        for (const id of new Set([s.by, ...ix.borrowed.keys()])) { // everybody whose hands are on this rope
          const o = r.bodies[ix.slot.get(id) ?? -1], c = this.cast; if (!o || tick >= o.died || tick < o.born || hookOf(ix, id, tick) !== s || !pose(r, o.slot, tick, frameAt(r, tick), c)) continue;
          if (Math.floor(c[8] + 1e-3) === ANIM.work && c[1] < V.y - .1 && hypot2(c[0] - V.x, c[2] - V.z) < .9) feet.push(c[1]);
        }
        feet.sort((p, q) => q - p); // from hand to hand down the rope, and only what is under the lowest of them hangs slack
        const way = feet.length ? feet.flatMap((y, i) => ropeOver(V.y, g.deep, low, y, holdsAt(riseOf(s, y) / .96), this.s.time).slice(i ? 2 : 0, i < feet.length - 1 ? -6 : undefined)) : ropeOver(V.y, g.deep, low);
        for (const [out, h, left] of way) { U.set(V.x + g.x * out - g.z * left, h, V.z + g.z * out + g.x * left); if (on) this.people.line(Z, U); Z.copy(U); on = true; } continue;
      }
      if (flies) { Z.copy(HAND).lerp(V, .5); Z.y -= Math.min(.25, .12 * HAND.distanceTo(V)); this.people.line(HAND, Z); this.people.line(Z, V); }
    }
  }
  private cast = new Float32Array(POSE); private geared = false; private lanced = false;
  /** Taut slivers across the split peel apart from the outside in. The
   * face positions come from the replay, so pausing and rewinding work. */
  private tornFibres(b: BodyMeta,r: Recording,fi:number,tick:number) {
    const i=this.idx!.liveSlot(b.parent+'b',tick);
    if(i===undefined||r.bodies[i].born!==b.born||!pose(r,b.slot,tick,fi,this.buf))return;
    const other=r.bodies[i],ax=b.kind==='log'?1:0;
    const radius=ax===1?b.dims[0]:Math.min(b.dims[1],b.dims[2])*.5;
    const base=P.fromArray(this.buf),left=Q.fromArray(this.buf,3);
    if(!pose(r,i,tick,fi,this.buf))return;
    const end=U.fromArray(this.buf),right=q2.fromArray(this.buf,3);
    pen.reset();
    for(let j=0;j<9;j++){
      if(tick-b.born>5+j)continue;
      const a=j*2.4,w=radius*.79;
      V.setScalar(0).setComponent(ax,b.dims[ax]/2-.37*radius).setComponent(1-ax,w*Math.sin(a)).setZ(w*Math.cos(a));
      Z.copy(V).setComponent(ax,-other.dims[ax]/2+.37*radius).applyQuaternion(right).add(end);
      V.applyQuaternion(left).add(base);
      const length=V.distanceTo(Z);
      if(length>radius*(1.45+j*.23)||length<.002)continue;
      const thickness=radius*(j%2?.07:.105);
      pen.tint(C.cutWood,j%2?1.12:.6);
      this.b.log.put(M.compose(S.lerpVectors(V,Z,.5),this.strand.setFromUnitVectors(UP,Z.sub(V).normalize()),this.girth.set(thickness,length,thickness)));
    }
  }
  private strand=new THREE.Quaternion();
  private readonly shards = new ShardArt(); private readonly crumbs = new Crumbs(); private readonly blown = new THREE.Vector3();
  private girth=new THREE.Vector3();
  private shift = 0; private ax: 0 | 1 = 1;
  private readonly carriedLogs = new Map<number, Float32Array>();
  private readonly logSockets: Float32Array[] = [];
  /** Follows a fastening down to whichever part of a broken piece still carries it, and leaves that part's pose in M. */
  private host(t: TiePart, r: Recording, tick: number, fi: number): string | undefined {
    let along = t.along, slot = this.idx!.slot.get(t.host), off: V3 = [0, 0, 0]; this.shift = 0; if (slot === undefined) return; let b = r.bodies[slot];
    while (b.died <= tick) { const kids = this.idx!.kids.get(slot); if (!kids || kids.length < 2) return;
      if (r.bodies[kids[0]].shard) { // of a broken stone, the piece it lies on
        const { elements: e } = t.local, from = b.shard ? solid(b.shard)!.at : MIDDLE, p: V3 = [e[12] + from[0] - off[0], e[13] + from[1] - off[1], e[14] + from[2] - off[2]];
        const to = kids.map(k => r.bodies[k]).filter(o => o.shard).reduce((m, o) => outside(o.shard!, p) < outside(m.shard!, p) ? o : m), at = solid(to.shard!)!.at; off = [off[0] + at[0] - from[0], off[1] + at[1] - from[1], off[2] + at[2] - from[2]]; slot = to.slot; b = to; continue;
      }
      const ax = this.ax = b.kind === 'log' ? 1 : 0, L = b.dims[ax], lo = r.bodies[kids[0]], cut = -L / 2 + lo.dims[ax], low = along < cut, n = low ? lo : r.bodies[kids[1]], mid = low ? (-L / 2 + cut) / 2 : (cut + L / 2) / 2; along -= mid; this.shift += mid; slot = n.slot; b = n; }
    const drawn = tick === this.s.tick ? this.carriedLogs.get(slot) : undefined;
    if (!drawn && !pose(r, slot, tick, fi, this.buf)) return;
    const a = drawn ?? this.buf;
    if (!drawn && b.kind === 'log' && this.idx!.clubs.size) beforePickup(r, this.idx!, b, tick, a);
    P.fromArray(a);Q.fromArray(a,3);
    const offset=anchorShift(r,slot,tick,fi,t.local.elements.slice(12,15));
    if(offset)P.add(V.fromArray(offset).applyQuaternion(Q));
    if(off[0]||off[1]||off[2])P.sub(V.fromArray(off).applyQuaternion(Q));
    M.compose(P,Q,S.set(1,1,1));
    return b.id;
  }
  private seat(t: TiePart, r: Recording, tick: number, fi: number): (Seat & { local: THREE.Matrix4 }) | null {
    if (!this.host(t, r, tick, fi)) return null;
    const local = t.local.clone(); if (this.shift) local.elements[12 + this.ax] -= this.shift;
    const e = local.elements, board = t.shape === 'loopRope' || t.shape === 'loopIron', foot = t.shape === 'footRope' ? 0.14 * Math.sign(e[5]) : 0;
    return { pose: M.clone(), board, local, at: e[board ? 12 : 13] + foot, h: board ? e[5] / 2 : e[0], w: board ? e[10] / 2 : e[0] };
  }
  /** A join that has let go: the rope whips open, the band bursts, the mortar crumbles. */
  private snapped(t: Tie, at: number, r: Recording, fi: number, full: boolean) {
    const s = this.s, age = (s.tick - at) / HZ, then = frameAt(r, at), where = this.idx!.breaks.get(t.key), fly = full && !this.reduced, energy = this.reduced ? 0.25 : 1.35;
    const old = t.parts.map(p => this.seat(p, r, at, then)), point = new THREE.Vector3(...(where ?? [0, 0, 0]));
    let floor = 0; for (const b of r.scenario.terrain) if (Math.abs(point.x - b.c[0]) < b.h[0] && Math.abs(point.z - b.c[2]) < b.h[2] && b.c[1] + b.h[1] <= point.y) floor = Math.max(floor, b.c[1] + b.h[1]);
    t.parts.forEach((p, i) => {
      const key = Math.round(at) * 13 + i * 101 + seedOf(p.host) * 977 | 0, was = old[i];
      // Turned towards whatever it held. At the foot of a post there is no other side, so any will do.
      const tight = (b: Seat) => { V.setFromMatrixPosition(b.pose); return where && (Math.abs(point.y - V.y) < 0.02 || !p.shape.startsWith('foot')) ? facing(b, point) : hash(key, 77) * 6.283; };
      pen.reset(); pen.scorch = this.idx!.scorch(p.host, at);
      const box = (shape: 'scrap' | 'mortar') => (m: THREE.Matrix4) => this.b[shape].put(m);
      if (p.shape === 'hingeLeaf') return this.tie(p, r, fi);
      if (p.shape === 'hinge' || p.shape === 'swivel') {
        if (!was || !full) return;
        M2.multiplyMatrices(was.pose, was.local); const size = new THREE.Vector3().setFromMatrixScale(p.local); this.b[p.shape].put(thrown(M3, M2, kick(was, tight(was), key, 1.6, new THREE.Vector3()), age, floor + 0.07, key).scale(size)); return;
      }
      if (p.shape === 'mound' || p.shape === 'footRope' && this.fitted.has('peg')) {
        // What was dug in or pegged down stays in the ground.
        if (was) { M3.multiplyMatrices(was.pose, was.local); if (p.groundY !== undefined) { P.setFromMatrixPosition(M3); P.y = p.groundY; M3.compose(P, IDQ, S.setFromMatrixScale(p.local)); }
          if (p.shape === 'mound') return this.b.mound.put(M3);
          this.b.peg.put(joint(M2, M3, 1.19, 0, 0, 0, 0, -.19).scale(S.set(1 / p.local.elements[0], 1, 1 / p.local.elements[10]))); }
      }
      if (p.shape === 'mortar') {
        const now = this.seat(p, r, s.tick, fi), bed = (q: typeof now) => new THREE.Matrix4().multiplyMatrices(q!.pose, q!.local);
        if (now) crumble(bed(now), fly && was ? bed(was) : null, age, key, floor, box('mortar')); return;
      }
      const seat = this.seat(p, r, s.tick, fi); if (!seat || !was) return;
      if (p.shape === 'rope' || p.shape === 'loopRope' || p.shape === 'footRope') burstRope(seat, tight(was), age, key, energy, this.stroke, G.COL.rope, full);
      else burstBand(seat, tight(was), age, key, floor, p.shape === 'collar' ? 0.17 : p.shape === 'footIron' ? 0.24 : 0.11, fly ? was : null, box('scrap'));
    });
  }
  /** The broken ends of a timber that shows what broke it. The pen holds the colour of its outside. */
  private brokenEnds(b: BodyMeta, a: Float32Array, lo: number, hi: number) {
    if (!b.ends) return; V.set(a[0], a[1], a[2]);
    for (let k = 0; k < 2; k++) { const t = b.cut[k] && b.ends[k]; if (t) this.tears.put(b, k, t, V, Q, k ? hi : lo, this.s.rec ? (this.s.tick - b.born) / HZ : Infinity, k ? lo : hi); }
  }
  /** Torn fibres left standing on a broken end: V is the middle of the end and q its way out. */
  private stakes(b: BodyMeta, q: THREE.Quaternion, wide: number, deep: number) {
    const key = seedOf(b.id) * 9973 | 0, n = 7 + Math.min(6, Math.round(deep * 6)), at = V.clone(), out = q.clone(), k = Math.min(1, 0.4 + Math.min(wide, deep) * 2.4);
    for (let i = 0; i < n; i++) {
      const a = hash(key, i * 5) * 6.283, r = Math.sqrt(hash(key, i * 5 + 1)), long = (0.1 + 0.26 * hash(key, i * 5 + 2) ** 2) * k, lean = q2.set((hash(key, i * 5 + 3) - 0.5) * 0.3, 0, (hash(key, i * 5 + 4) - 0.5) * 0.3, 1).normalize();
      P.set(Math.cos(a) * wide * r, long * 0.35, Math.sin(a) * deep * r).applyQuaternion(this.strand.copy(out)).add(at);
      this.b.sliver.put(M3.compose(P, this.strand.multiply(lean), S.set(0.05 * k, long, 0.035 * k)));
    }
  }
  /** What flies off a gate or a drawbridge as it bursts: long splinters from every tear, and iron bands bent out of shape. */
  private burst(e: SimEvent, r: Recording, kids: number[]) {
    const age = (this.s.tick - e.tick) / HZ, start = new THREE.Matrix4(), fly = new THREE.Vector3(), way = new THREE.Vector3(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), end = new THREE.Vector3(), off = new THREE.Matrix4();
    pen.reset(); blowWay(r, this.idx!, e, way); const calm = this.reduced;
    kids.forEach((slot, n) => {
      const b = r.bodies[slot], bit = bitOf(b.wreckPart); if (!bit || !pose(r, slot, b.born, frameAt(r, b.born), this.buf)) return;
      at.fromArray(this.buf); turn.fromArray(this.buf, 3); const key = e.tick * 31 + n * 211;
      for (let k = 0; k < 2; k++) if (bit.torn[k]) for (let i = 0; i < (calm ? 1 : 5); i++) {
        const h = (j: number) => hash(key + k * 97, i * 9 + j), long = .16 + .42 * h(1) ** 2;
        end.set((k - .5) * b.dims[0], (h(2) - .5) * b.dims[1], (h(3) - .5) * b.dims[2]).applyQuaternion(turn).add(at);
        fly.copy(way).multiplyScalar(1.5 + 3.4 * h(4)); fly.x += (h(5) - .5) * 2.6; fly.z += (h(6) - .5) * 2.6; fly.y = .6 + 2.6 * h(7);
        start.compose(end, turn, S.set(1, 1, 1)); pen.tint(i % 3 ? C.cutWood : C.barkB, .8 + .4 * h(8)); pen.seed = h(0);
        thrown(M3, start, fly, age, .025, key + i * 3 + k, FLAT); this.b.sliver.put(M3.scale(S.set(.03 + .035 * h(1), long, .03)));
      }
    });
    if (!r.bodies[kids[0]]?.wreckPart?.startsWith('gate') || !pose(r, kids[0], r.bodies[kids[0]].born, frameAt(r, r.bodies[kids[0]].born), this.buf)) return;
    pen.reset(); turn.fromArray(this.buf, 3).multiply(q2.setFromAxisAngle(Z.set(0, 0, 1), -Math.PI / 2));
    for (let i = 0; i < (calm ? 2 : 5); i++) {
      const h = (j: number) => hash(e.tick * 13 + 7, i * 11 + j), arc = .3 + .35 * h(1);
      at.set((i - 2) * .42, i % 2 ? .72 : -.6, .12).applyQuaternion(turn).add(end.fromArray(e.pos));
      fly.copy(way).multiplyScalar(1.2 + 2.4 * h(2)); fly.x += (h(3) - .5) * 2; fly.z += (h(4) - .5) * 2; fly.y = .8 + 1.8 * h(5);
      start.compose(at, turn, S.set(1, 1, 1)); thrown(M3, start, fly, age, .03, e.tick + i * 5);
      // three plates on a curve make a bent strip
      for (let j = -1; j <= 1; j++) this.b.bent.put(off.makeRotationY(j * arc).setPosition(j * .17, 0, Math.abs(j) * .17 * Math.sin(arc)).premultiply(M3).scale(S.set(.19, .1, .022)));
    }
  }
  /** A breaking timber throws splinters from the tear. They land and lie there. */
  private splinters(e: SimEvent, r: Recording) {
    const slot = this.idx!.slot.get(e.id), whole = slot === undefined ? undefined : r.bodies[slot], kids = slot === undefined ? undefined : this.idx!.kids.get(slot);
    if (whole && kids?.length && (whole.kind === 'gate' || whole.kind === 'bridge')) { this.burst(e, r, kids); return; }
    if (!whole || !kids?.length || whole.kind !== 'log' && whole.kind !== 'board') return;
    const burnt = e.how === 'fire', hewn = e.how === 'axe';
    const half = r.bodies[kids[0]]; if (!pose(r, half.slot, half.born, frameAt(r, half.born), this.buf)) return;
    const ax = whole.kind === 'log' ? 1 : 0, d = whole.dims, wide = ax ? d[0] : d[1] / 2, deep = ax ? d[0] : d[2] / 2, thick = Math.min(wide, deep), age = (this.s.tick - e.tick) / HZ, key = e.tick * 37 + seedOf(e.id) * 997 | 0;
    const at = new THREE.Vector3().fromArray(this.buf), turn = new THREE.Quaternion().fromArray(this.buf, 3), grain = new THREE.Vector3().setComponent(ax, 1).applyQuaternion(turn), start = new THREE.Matrix4(), fly = new THREE.Vector3(), from = new THREE.Vector3(), lie = new THREE.Quaternion().setFromUnitVectors(UP, grain);
    const n = Math.round((this.reduced ? 5 : burnt ? 9 : hewn ? 15 : e.how === 'crush' ? 34 : 26) * Math.min(1.5, 0.6 + thick * 2)), way = blowWay(r, this.idx!, e, new THREE.Vector3());
    pen.reset();
    for (let i = 0; i < n; i++) {
      const a = hash(key, i * 9) * 6.283, k = 0.5 + 0.5 * hash(key, i * 9 + 1), big = i % 5 === 0 && !burnt && !hewn, long = (big ? 0.28 + 0.3 * hash(key, i * 9 + 2) : 0.09 + 0.16 * hash(key, i * 9 + 2)) * Math.min(1.3, 0.6 + thick * 2);
      if (ax) from.set(Math.cos(a) * wide * k, half.dims[1] / 2, Math.sin(a) * deep * k); else from.set(half.dims[0] / 2, Math.sin(a) * wide * k, Math.cos(a) * deep * k);
      fly.copy(from).setComponent(ax, 0).normalize().applyQuaternion(turn).multiplyScalar((big ? 1.3 : 2.6) * (0.5 + hash(key, i * 9 + 3))).addScaledVector(grain, (hash(key, i * 9 + 4) - 0.5) * 2.4); fly.addScaledVector(way, (big ? 1.4 : 2.6) * (0.4 + hash(key, i * 9 + 8))); fly.y += (big ? 1.2 : 2.2) * hash(key, i * 9 + 5);
      start.compose(from.applyQuaternion(turn).add(at), lie, S.set(1, 1, 1));
      pen.scorch = +burnt; pen.tint(i % 4 === 3 ? C.sawnB : C.cutWood, 0.8 + 0.4 * hash(key, i * 9 + 6)); pen.seed = hash(key, i);
      const width = big ? 0.045 : hewn ? 0.05 + 0.03 * hash(key, i * 9 + 7) : 0.02 + 0.012 * hash(key, i * 9 + 7);
      // Lying down, a sliver's length runs along the floor.
      thrown(M3, start, fly, age, 0.02, key + i * 3, FLAT); this.b.sliver.put(M3.scale(S.set(width, long, width * 0.7)));
    }
  }
  private tints = new Map<string, THREE.Color>();
  private stroke = (a: THREE.Vector3, b: THREE.Vector3, width: number, tint: string) => {
    const length = a.distanceTo(b); if (length < 1e-4) return;
    let c = this.tints.get(tint); if (!c) this.tints.set(tint, c = new THREE.Color(tint));
    pen.tint(c); width *= 0.8;
    this.b.strand.put(M2.compose(S.lerpVectors(a, b, 0.5), this.strand.setFromUnitVectors(UP, Z.subVectors(b, a).normalize()), this.girth.set(width, length + width * 0.3, width)));
  };
  private tie(t: TiePart, r: Recording | null, fi: number) {
    const s = this.s; let shift = 0, id = t.host, ax = 1;
    if (r) { const on = this.host(t, r, s.tick, fi); if (!on) return; id = on; shift = this.shift; ax = this.ax; }
    else { const h = this.at.get(t.host); if (!h) return; M.compose(P.set(h[0], h[1], h[2]), Q.set(h[3], h[4], h[5], h[6]), S.set(1, 1, 1)); }
    if (this.over.has(id)) return; pen.reset(); const root = rootId(id); pen.seed = seedOf(root); pen.ghost = s.only && !s.only.has(root) ? 0.84 : this.clear(root); pen.scorch = this.idx?.fires.size ? this.idx.scorch(id, s.tick) : 0; pen.sel = s.sel === root || s.sel === id ? 0.6 : 0;
    if (s.rec?.scenario.village && (t.shape === 'rope' || t.shape === 'footRope' || t.shape === 'loopRope')) {
      const stress = this.buf[7];
      if (stress > 0.52) {
        const pull = Math.min(1,(stress - 0.52) * 3);
        pen.wear = Math.max(pen.wear, pull);
        pen.tint(C.cutWood, 0.78 + pull * 0.35);
      }
    }
    M2.copy(t.local); if (shift) M2.elements[12 + ax] -= shift; M3.multiplyMatrices(M, M2);
    if (t.groundY !== undefined) {
      P.setFromMatrixPosition(M3); P.y = t.groundY;
      M3.compose(P, IDQ, S.setFromMatrixScale(t.local));
    }
    this.b[t.shape].put(M3);
    if (t.shape === 'footRope' && this.fitted.has('peg')) {
      // Cancel the host radius so each peg is the same thickness.
      this.b.peg.put(joint(M2,M3,1.19,0,0,0,0,-.19).scale(S.set(1/t.local.elements[0],1,1/t.local.elements[10])));
    }
  }
  /** Poses of the pieces in the blueprint being edited, by id. */
  at = new Map<string, Float32Array>();
  setStill(t: Thing[]) { this.at = new Map(t.map(x => [x.meta.id, x.pose])); }
  dispose() {
    this.holes.dispose(); this.uproots.dispose();
    for (const mark of [this.b.allyMark,this.b.raidMark]) (mark.mesh.material as THREE.Material).dispose();
    this.wildlife.dispose(); this.wargs.dispose(); this.infernals.dispose(); this.golems.dispose(); this.dornaks.dispose(); this.mounts.dispose(); this.timber.dispose(); this.tears.dispose(); this.notches.dispose(); for (const b of this.list) b.dispose(); this.shards.dispose(); this.crumbs.dispose(); }
}

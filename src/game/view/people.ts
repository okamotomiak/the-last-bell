import { hypot2, hypot3 } from '../hypot.ts';
import type { RailPose } from '../../sim/railCrossing.ts';
import { CRAWLS } from './grappler-moves.ts';
import { bootsUp, downFor, goesUnder, trails } from './crawling.ts';
import { whirled } from './grapplePoses.ts';
import { bowShock, heaveAt, heavyRung, rungOffset } from './response.ts';
import type { Ascent } from './ladder-grips.ts';
import type { WorkPose } from './work.ts';
import type { OverPose } from './overWall.ts';
import { clips } from './stride-data.ts';
import { hacking, hacks } from './sapperMoves.ts';
import { burning, torn, writhes, type Blaze } from './ablaze.ts';
import { panics } from './beastFire.ts';
import type { RamGrip } from './ramPush.ts';
import { heaveRam, cranks, ducks, PICK_HAFT, sit, special, type Astride } from './reinforcePoses.ts';
import type { Beset } from './wings.ts';
import { flung, lets, struckDown } from './unhorsed.ts';
import { HULKS, type Drawn } from './bigFoes.ts';
import { shortens, stands as rests, swordOut, STUB, type Part } from './lance.ts';
import { blows as clubbing, clenched, club, liftTimber, onClub, reachForBell, ringStance, strikingLength, shoulders as shoulderClub } from './clubwork.ts';
import { atWall, blow, fellWith, strikeWith, wallStance } from './wallBlow.ts';
import { elbow, hands, woodBoots } from './woodcut.ts';
import { pryTimber } from './breachMotion.ts';
import { strainsAt, wraps } from './uproot.ts';
import { onTimber, timberGrip } from './timberGrip.ts';
import { cinch, dressing } from './firstAid.ts';
import { roundHouse } from './clubSweep.ts';
import { braced, act, alike, burden, cheers, CLUB_HAFT, folk, HANDY, OWN_BLOWS, raising } from './folkPoses.ts';
import { ORCS, actorName, movesLike, outfits, villagerIndex } from './cast.ts';
import { bell as knells, cane, leans } from './necromancer.ts';
import { CAUGHT, WICK, astraddle, heaves, smaller, thrower, thrownDown, underStone } from './footPoses.ts';
import { ailing, Gait, hold, jogShare, newFoot, newLeg, newShares, nudge, sidestep, footholds, plants, stepOf, strideOf, tread, type Foot, type Noise } from './gait.ts';
import { fitKit, inOrder, level } from './field-kit.ts';
// Figures: shared limbs, gear per type, and poses from ANIM codes. Right hand is at -x, forward is +z.
import * as THREE from 'three';
import type { RaiderType, UnitKind } from '../../sim/model.ts';
import { hulk } from '../../sim/roster.ts';
import { ANIM } from '../../sim/tune.ts';
import { locked, LOCKED, type Lock } from '../../sim/shields.ts';
import { clamp, hash } from '../../sim/math.ts';
import { caughtKnife, type Wound } from '../../sim/wounds.ts';
import type { Dying } from './wargDeath.ts';
import { openAt, wargShapes, drawWarg, maw, type Bite } from './warg.ts';
import { BloodHistory, StainLayer, receivesBlood } from './blood.ts';
import { ActorBatch } from './actors.ts';
import { Batch, HOME, pen } from './batch.ts';
import type { Crossing } from './ladder-grips.ts';
import { fittings } from './equipmentArt.ts';
import { Kit, COL, LADDER_RUNGS, arrowGeo, cordGeo } from './shapes.ts';
import { onStone, sprayed } from './stoneStain.ts';
import { joint, span } from './engines.ts';
import { shielded, type Duel } from './duels.ts';
import { carriage, carry } from './carriage.ts';
import { behind, clear, combat, hunger, mauled, LOW } from './combat.ts';
import { BLADE_SCALE, RELEASE_Y, RELEASE_Z, type Lift } from './rocks.ts';
import { GUARDS, SHIELDS, guardGear, paintShield } from './variety.ts';
import { fx, fxCloth, fxSmooth } from './material.ts';
import * as aim from './shooting.ts';
import { crankShape, paviseAt, paviseShape, PROP, propShape, stands, topples, WINDLASS, windlassShape } from './pavise.ts';
import { bentPike, biteOf, brisk, hurry } from './pikework.ts';
import { SLING, type Hold } from './ladder-grips.ts';
import type { Lost } from './bearPose.ts';
import { POSE, frameAt, indexOf, pose, type Recording } from '../recording.ts';
import { bared, liftOff, offWall, pushOut, rideOver, shunned, slideOff, stepOver, type Trunks } from './overlog.ts';
import { KEEP, STUMPS, TUG, WRING, closed, fateAt, parted, partHeight, type Fate, tossed } from './gore.ts';
import type { Loss } from './creatureLimbs.ts';
import { leftFist } from './trollLame.ts';
import { stoops } from './lowcut.ts';
import { flies, hews, spareSpear, stumbles } from './mauled.ts';
import { hurled, lands, type Ridden } from './ridden.ts';
import type { Roof } from './crush.ts';
import { atWork, gripped, works } from './crewWork.ts';
import { hauls, heavily, palm } from './hauling.ts';
import { keeps, legsApart, scrambles, strolls, treads } from './footing.ts';
import { boardOver, braces, down as crushedDown } from './underDeck.ts';
import { ROCK, bearing, bitten, buckles, dying, lastBreath, settle, planted, maimed, flails, folded, halfTurned, strewn, rises, snapped, spent, type Last } from './deaths.ts';
import { bounces } from './shot.ts';
import { HEAVY } from './plateFell.ts';
import { LIMP, bendOf, easeLimb, newStance, type Stance } from './stance.ts';
import { SHIN, WRIST, backed, digs, faces, gripHeight, haul, haulIn, limbInto, muzzle, wring, type Hunt } from './bites.ts';
import { heaped, scales } from './zombiePoses.ts';

const kit = (f: (k: Kit) => void) => { const k = new Kit(); f(k); return k.done(); }, PI = Math.PI, HIP = 0.84;
const lathe = (pts: [number, number][], n = 9, z = 1) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n).scale(1, 1, z);
// In shield space the decorated face points along +z. Both the mesh and
// the two-bone arm solver use the same handle behind the board.
const GRIP_DEPTH = 0.115, TOWER_DEPTH = 0.155;
function shieldGrip(k: Kit, depth = GRIP_DEPTH) {
  k.bar([0, -0.1, -depth], [0, 0.1, -depth], 0.019, { c: COL.dark });
  for (const y of [-0.1, 0.1]) k.bar([0, y, -depth], [0, y, 0], 0.017, { c: COL.iron, s: 'iron' });
}
// Creature heads use their own silhouettes, jaws and skin instead of a
// human face underneath a helmet. Forward is local +Z.
const brute = (troll: boolean) => kit(k => {
  const skin = troll ? '#889082' : '#73844b', jaw = troll ? '#6c776b' : '#586636';
  const w = troll ? .18 : .137;
  k.geo(new THREE.IcosahedronGeometry(w, 1).scale(1, 1.05, 1), { c: skin, at: [0, .126, .04] });
  k.box(w * 1.67, .124, .19, { c: jaw, at: [0, .06, w + .01] }, .035);
  k.box(w * 1.16, .027, .025, { c: COL.soot, at: [0, .081, w + .102] }, .005);
  k.box(.093, .068, .08, { c: skin, at: [0, .125, w + .051] }, .016);
  for (const s of [-1, 1]) {
    k.box(.056, .022, .039, { c: '#ffc159', at: [s * w * .45, .157, w + .018] }, .004);
    k.box(w * .84, .044, .08, { c: jaw, at: [s * w * .47, .189, w + .006], r: [0, s * .2, s * .23] }, .012);
    k.geo(new THREE.ConeGeometry(.022, troll ? .14 : .084, 5), { c: '#f2dfab', at: [s * w * .61, .108, w + .097], r: [.16, 0, -s * .18] });
    if (!troll) k.geo(new THREE.ConeGeometry(.057, .185, 5), { c: skin, at: [s * .155, .164, -.006], r: [-.35, 0, -s * 1.12] });
  }
  if (!troll) {
    k.pole(.084, .153, .09, 8, { c: COL.iron, at: [0, .265, .03] });
    k.pole(.159, .159, .036, 8, { c: COL.ironL, at: [0, .223, .03] });
    k.box(.043, .093, .24, { c: COL.emberD, at: [0, .321, .016] }, .017);
  }
});
const shapes = {
  ...fittings,
  sheaf: () => new THREE.BufferGeometry(),
  ...wargShapes,
  rags: (): THREE.BufferGeometry => shapes.torso(),
  orcHead: () => brute(false),
  trollHead: () => brute(true),
  deadHead: () => kit(k => {
    k.geo(new THREE.IcosahedronGeometry(.137, 1).scale(.94, 1.08, 1), { c: '#a8b190', at: [0, .146, .014] });
    k.box(.163, .076, .114, { c: '#75836c', at: [0, .032, .067], r: [.16, 0, .08] }, .02);
    k.box(.129, .043, .032, { c: '#31252a', at: [0, .076, .123], r: [0, 0, -.13] }, .007);
    for (const s of [-1, 1]) {
      k.box(.076, .057, .05, { c: '#414a45', at: [s * .054, .154, .12], r: [0, s * .27, -.11] }, .014);
      k.ball(.016, { c: '#efda99', at: [s * .049, .151, .145] });
      k.box(.026, .019, .016, { c: COL.chalk, at: [s * .033, .089, .14] });
    }
    k.box(.10, .035, .145, { c: '#454a3f', at: [.036, .276, -.015], r: [-.24, 0, -.31] }, .009);
  }),
  claws: () => kit(k => {
    k.pole(.068, .049, .24, 7, { c: '#99a783', at: [0, -.117, 0] });
    k.box(.103, .105, .059, { c: '#99a783', at: [0, -.254, 0] }, .018);
    for (const x of [-.036, 0, .036]) k.bar([x, -.28, 0], [x * 1.29, -.37 + Math.abs(x), .015], .013, { c: '#b4b79a' }, 4);
  }),
  hideSleeve: () => kit(k => {
    k.pole(.089, .065, .23, 7, { c: COL.hideB, at: [0, -.102, 0] });
    for (const y of [-.04, -.19]) k.pole(.091, .089, .042, 7, { c: COL.iron, at: [0, y, 0] });
    k.ball(.078, { c: '#717747', at: [0, -.255, 0] });
  }),
  mantle: () => kit(k => {
    k.geo(new THREE.DodecahedronGeometry(.34, 0).scale(1.06, .86, .85), { c: '#717c70', at: [0, .38, -.025] });
    k.box(.26, .19, .39, { c: COL.hide, at: [-.24, .51, -.01], r: [0, 0, .34] }, .046);
    for (const z of [-.12, 0, .12]) k.geo(new THREE.ConeGeometry(.046, .15, 5), { c: COL.chalk, at: [-.267, .64, z], r: [0, 0, .39] });
  }),
  club: () => kit(k => {
    k.bar([0, 0, -.23], [0, 0, .78], .047, { s: 'wood', c: COL.barkB });
    k.pole(.15, .085, .38, 7, { c: COL.bark, s: 'wood', at: [0, 0, .59], r: [PI / 2, 0, 0] });
    for (const z of [.46, .71]) k.pole(z * .223, z * .223, .059, 7, { c: COL.iron, at: [0, 0, z], r: [PI / 2, 0, 0] });
  }),
  torso: () => kit(k => { k.geo(lathe([[0.275, -0.26], [0.23, -0.04], [0.19, 0.06], [0.215, 0.3], [0.235, 0.46], [0.15, 0.56], [0.07, 0.6]], 9, 0.74), { c: '#ffffff', tint: true }).geo(lathe([[0.2, 0.0], [0.212, 0.01], [0.212, 0.075], [0.2, 0.085]], 9, 0.78), { c: COL.dark, s: 'skin' }).box(0.07, 0.065, 0.03, { c: COL.ochre, s: 'bronze', at: [0, 0.042, 0.165] }, 0.008).pole(0.06, 0.075, 0.1, 6, { c: COL.skin, s: 'skin', at: [0, 0.6, 0] }); }),
  head: () => kit(k => k.geo(new THREE.IcosahedronGeometry(0.132, 1).scale(0.92, 1.1, 1), { c: COL.skin, s: 'skin', at: [0, 0.13, 0.01] }).box(0.035, 0.05, 0.045, { c: '#c9906a', s: 'skin', at: [0, 0.115, 0.14] }, 0.01).box(0.035, 0.022, 0.02, { c: COL.soot, at: [-0.05, 0.15, 0.125] }, 0.003).box(0.035, 0.022, 0.02, { c: COL.soot, at: [0.05, 0.15, 0.125] }, 0.003)),
  thigh: () => kit(k => k.pole(0.098, 0.075, 0.46, 7, { c: '#ffffff', tint: true, at: [0, -0.2, 0] })),
  shin: () => kit(k => k.pole(0.074, 0.06, 0.36, 7, { c: '#ffffff', tint: true, at: [0, -0.16, 0] }).pole(0.078, 0.07, 0.2, 7, { c: COL.dark, s: 'skin', at: [0, -0.27, 0] }).box(0.12, 0.1, 0.25, { c: COL.dark, s: 'skin', at: [0, -0.37, 0.045] }, 0.028)),
  upper: () => kit(k => k.geo(new THREE.IcosahedronGeometry(0.095, 1), { c: '#ffffff', tint: true, at: [0, -0.01, 0] }).pole(0.082, 0.066, 0.27, 7, { c: '#ffffff', tint: true, at: [0, -0.14, 0] })),
  fore: () => kit(k => k.pole(0.064, 0.05, 0.22, 7, { c: '#ffffff', tint: true, at: [0, -0.1, 0] }).geo(new THREE.IcosahedronGeometry(0.066, 0), { c: COL.skin, s: 'skin', at: [0, -0.255, 0.005] })),
  helm: () => kit(k => k.geo(lathe([[0.155, 0.12], [0.16, 0.19], [0.12, 0.29], [0.0, 0.4]], 8), { c: COL.ironL, s: 'iron' }).geo(lathe([[0.155, 0.12], [0.172, 0.125], [0.172, 0.16], [0.155, 0.17]], 8), { c: COL.iron, s: 'iron' }).box(0.032, 0.14, 0.025, { c: COL.iron, s: 'iron', at: [0, 0.1, 0.165] }, 0.005)),
  kettle: () => kit(k => k.geo(lathe([[0.25, 0.165], [0.16, 0.2], [0.15, 0.27], [0.08, 0.34], [0, 0.35]], 10), { c: COL.ironL, s: 'iron' }).geo(lathe([[0.15, 0.17], [0.25, 0.155], [0.25, 0.168]], 10), { c: COL.iron, s: 'iron' })),
  hood: () => kit(k => k.geo(lathe([[0.21, -0.06], [0.175, 0.04], [0.165, 0.16], [0.13, 0.27], [0.03, 0.34]], 8), { c: '#ffffff', tint: true, at: [0, 0, -0.035] }).geo(new THREE.ConeGeometry(0.075, 0.24, 6), { c: '#e0e0e0', tint: true, at: [0, 0.26, -0.15], r: [-1.9, 0, 0] })),
  cap: () => kit(k => k.geo(lathe([[0.15, 0.15], [0.155, 0.2], [0.11, 0.27], [0, 0.29]], 8), { c: '#ffffff', tint: true }).geo(lathe([[0.15, 0.14], [0.17, 0.15], [0.168, 0.195], [0.15, 0.2]], 8), { c: '#cfc8ba', tint: true })),
  plume: () => kit(k => { k.geo(lathe([[0.155, 0.0], [0.165, 0.12], [0.16, 0.22], [0.1, 0.32], [0, 0.35]], 9), { c: COL.ironL, s: 'iron', at: [0, 0.02, -0.012] }).box(0.2, 0.035, 0.03, { c: COL.ochre, s: 'bronze', at: [0, 0.17, 0.15] }, 0.008); for (let i = 0; i < 6; i++) { const a = -0.75 + i * 0.42; k.box(0.06, 0.2 - Math.abs(i - 2) * 0.016, 0.11, { c: i % 2 ? '#d65a35' : COL.ember, at: [0, 0.27 + Math.cos(a) * 0.2, -0.02 - Math.sin(a) * 0.23], r: [-a, 0, 0] }, 0.02); } }),
  beard: () => kit(k => k.box(0.17, 0.16, 0.08, { c: '#8a4a24', at: [0, 0.03, 0.11], r: [0.15, 0, 0] }, 0.03).geo(lathe([[0.14, 0.12], [0.148, 0.2], [0.1, 0.27], [0, 0.285]], 7), { c: '#8a4a24', at: [0, 0, -0.018] })),
  fur: () => kit(k => { for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; k.geo(new THREE.ConeGeometry(0.1, 0.2, 5), { c: i % 2 ? '#4a3a2e' : '#5d4a3a', at: [Math.cos(a) * 0.2, 0.47, Math.sin(a) * 0.15], r: [PI + Math.sin(a) * 0.5, 0, Math.cos(a) * 0.55] }); } }),
  apron: () => kit(k => k.box(0.3, 0.36, 0.035, { c: '#ffffff', tint: true, at: [0, 0.27, 0.165], r: [0.06, 0, 0] }, 0.012).box(0.36, 0.36, 0.035, { c: '#ffffff', tint: true, at: [0, -0.12, 0.19], r: [-0.12, 0, 0] }, 0.012).box(0.12, 0.09, 0.03, { c: COL.dark, at: [0.06, -0.06, 0.215] }, 0.01)),
  tabard: () => kit(k => { for (const z of [1, -1]) k.box(0.27, 0.82, 0.025, { c: COL.chalk, at: [0, 0.12, z * 0.185], r: [z * -0.02, 0, 0] }, 0.01).box(0.075, 0.46, 0.02, { c: COL.verdD, at: [0, 0.24, z * 0.201] }, 0.004).box(0.21, 0.075, 0.02, { c: COL.verdD, at: [0, 0.3, z * 0.202] }, 0.004); }),
  pauldron: () => kit(k => { for (const x of [-0.25, 0.25]) k.geo(new THREE.SphereGeometry(0.125, 7, 4, 0, PI * 2, 0, PI * 0.55), { c: COL.ironL, s: 'iron', at: [x, 0.48, 0], r: [0, 0, x * -1.6] }); }),
  cape: () => kit(k => k.cloth(0.95, 0.46, { c: '#ffffff', tint: true, r: [0, 0, -PI / 2] }, 'square', 0.7)),
  // Only the modular ladder bearer needs a coil. Lash it flat against the
  // back of his belt. The textured bearer already has a fitted harness.
  rope: () => kit(k => {
    for (let i = 0; i < 3; i++) {
      k.geo(new THREE.TorusGeometry(.092 + i * .024, .013, 6, 24).scale(.87, 1.12, 1),
        { c: i % 2 ? '#bfa573' : COL.rope, s: 'rope', at: [0, .195, -.18] });
    }
    k.box(.048, .09, .094, { c: COL.dark, at: [0, .325, -.155] }, .009);
  }),
  quiver: () => kit(k => { k.pole(0.065, 0.05, 0.42, 7, { c: COL.hide, s: 'skin', at: [0.06, 0.28, -0.2], r: [0, 0, -0.45] }); for (let i = 0; i < 5; i++) k.box(0.014, 0.2, 0.03, { c: i % 2 ? COL.chalk : COL.ember, at: [0.15 + (i % 3) * 0.022, 0.55 - (i % 3) * 0.02, -0.2 + (i - 2) * 0.016], r: [0, 0, -0.45] }, 0.002); }),
  sword: () => kit(k => k.box(0.035, 0.018, 0.62, { c: '#a9b6bd', s: 'iron', at: [0, 0, 0.4] }, 0.006).box(0.16, 0.035, 0.04, { c: COL.ochre, s: 'bronze', at: [0, 0, 0.08] }, 0.008).pole(0.02, 0.02, 0.15, 6, { c: COL.dark, at: [0, 0, 0], r: [PI / 2, 0, 0] })),
  /** Hangs like the sword in it: throat behind the guard, chape at the point. */
  scabbard: () => kit(k => k.box(.058, .036, .6, { c: '#4a2f22', s: 'skin', at: [0, 0, .42] }, .01).box(.066, .044, .05, { c: COL.ochre, s: 'bronze', at: [0, 0, .13] }, .008).box(.064, .042, .06, { c: COL.ochre, s: 'bronze', at: [0, 0, .7] }, .008)),
  axe: () => kit(k => { k.pole(0.022, 0.026, 1.02, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, 0.28], r: [PI / 2, 0, 0] }).box(0.05, 0.13, 0.12, { c: COL.iron, s: 'iron', at: [0, -0.01, 0.7] }, 0.01); for (const s of [1, -1]) { const x = 0.018 * s, w = (a: number[][]) => (s > 0 ? a : [...a].reverse()); k.raw(w([[x, -0.05, 0.64], [x, -0.05, 0.77], [0, -0.25, 0.86]]), { c: COL.ironL, s: 'iron' }).raw(w([[x, -0.05, 0.64], [0, -0.25, 0.86], [0, -0.28, 0.7]]), { c: '#a9b6bd', s: 'iron' }).raw(w([[x, -0.05, 0.64], [0, -0.28, 0.7], [0, -0.23, 0.53]]), { c: COL.ironL, s: 'iron' }); } }),
  /* in lengths, so that it can bend */
  pike: () => kit(k => Array.from({ length: 8 }, (_, i) => k.pole(.0205 - .0005 * i, .021 - .0005 * i, 3.62 / 8, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, .91 + (i - 3.5) * 3.62 / 8], r: [PI / 2, 0, 0] })).at(-1)!.geo(new THREE.ConeGeometry(.036, .24, 4).scale(1, 1, .5), { c: '#a9b6bd', s: 'iron', at: [0, 0, 2.82], r: [PI / 2, 0, 0] }).pole(.024, .02, .1, 6, { c: COL.iron, s: 'iron', at: [0, 0, 2.66], r: [PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(.022, .1, 5), { c: COL.iron, s: 'iron', at: [0, 0, -.94], r: [-PI / 2, 0, 0] })),
  pick: () => kit(k => k.pole(.02, .026, 1, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, .2], r: [PI / 2, 0, 0] }).box(.05, .5, .06, { c: COL.iron, s: 'iron', at: [0, 0, .67] }, .01)),
  hook: () => kit(k => { k.pole(.014, .018, .26, 5, { c: COL.iron, s: 'iron', at: [0, 0, .13], r: [PI / 2, 0, 0] }); for (const y of [1, -1]) k.box(.025, .12, .03, { c: COL.iron, s: 'iron', at: [0, y * .06, .22], r: [y * .6, 0, 0] }, .004); }),
  staff: () => kit(k => k.pole(.02, .026, 1.8, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, -.1], r: [PI / 2, 0, 0] })),
  toll: () => kit(k => k.pole(.035, .075, .15, 8, { c: COL.ochre, s: 'bronze', at: [0, 0, -.1], r: [PI / 2, 0, 0] })),
  dagger: () => kit(k => {
    // Local +Z points down the blade. A diamond section gives both edges a highlight.
    const section = (z: number, w: number, h: number) => [[w, 0, z], [0, h, z], [-w, 0, z], [0, -h, z]];
    const heel = section(.05, .019, .007), belly = section(.152, .023, .006), tip = [0, 0, .25];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      k.raw([heel[i], heel[j], belly[j], heel[i], belly[j], tip],
        { s: 'iron', c: i % 2 ? '#afbfcc' : '#eff6f9' });
    }
    k.box(.081, .025, .016, { c: '#ba894c', s: 'bronze', at: [0, 0, .044] }, .005);
    const ring = (z: number, r: number, h: number, c: string) =>
      k.pole(r, r, h, 8, { c, at: [0, 0, z], r: [PI / 2, 0, 0] });
    ring(-.018, .015, .112, '#48261c');
    for (let i = 0; i < 6; i++) ring(.022 - .017 * i, .016, .009, '#865039');
    ring(.033, .018, .009, '#d7a35d');
    ring(-.079, .02, .016, '#bd8b51');
  }),
  keg: () => kit(k => { k.pole(.15, .15, .36, 10, { c: '#8a6238', s: 'wood', ax: 1 }).pole(.17, .17, .16, 10, { c: '#7a5530', s: 'wood', ax: 1 }); for (const y of [-.13, .13]) k.pole(.166, .166, .035, 10, { c: COL.iron, s: 'iron', at: [0, y, 0] }); k.pole(.008, .008, .12, 4, { c: COL.rope, s: 'rope', at: [.03, .23, 0], r: [0, 0, -.3] }); for (const x of [-.1, .1]) k.box(.03, .4, .02, { c: COL.dark, at: [x, .02, .155] }, .004); }),
  /** The lance and what it breaks into, only until public/lance.glb is there: see scripts/pack-lance.mjs. In lengths, so that it can bend. */
  lance: () => kit(k => Array.from({ length: 6 }, (_, i) => k.pole(.034 - .016 * (i + 1) / 6, .034 - .016 * i / 6, .5, 7, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, -.3 + .5 * i], r: [PI / 2, 0, 0] })).at(-1)!.geo(new THREE.ConeGeometry(.11, .09, 12), { c: COL.ironL, s: 'iron', at: [0, 0, .14], r: [PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(.034, .22, 4).scale(1, 1, .6), { c: '#a9b6bd', s: 'iron', at: [0, 0, 2.55], r: [PI / 2, 0, 0] })),
  /** The front half from its point back, the half in the hand, and a chip, one long. */
  lanceHead: () => kit(k => k.pole(.018, .025, 1.1, 7, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, -.7], r: [PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(.034, .22, 4).scale(1, 1, .6), { c: '#a9b6bd', s: 'iron', at: [0, 0, -.1], r: [PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(.024, .22, 5), { c: '#cdb98d', s: 'wood', at: [.006, 0, -1.34], r: [-PI / 2, 0, 0] })),
  lanceButt: () => kit(k => k.pole(.027, .034, 1.05, 7, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, -.02], r: [PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(.11, .09, 12), { c: COL.ironL, s: 'iron', at: [0, 0, .14], r: [PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(.026, .3, 5), { c: '#cdb98d', s: 'wood', at: [-.006, 0, .64], r: [PI / 2, 0, 0] })),
  lanceChip: () => kit(k => k.geo(new THREE.ConeGeometry(.034, 1, 5), { c: '#cdb98d', s: 'wood', r: [PI / 2, 0, 0] })),
  /** A griffin knight's, as long as a pike: out of the same file. */
  longSpear: () => shapes.pike(),
  spear: () => kit(k => k.pole(0.018, 0.02, 2.0, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, 0.2], r: [PI / 2, 0, 0] }).geo(new THREE.ConeGeometry(0.048, 0.26, 4).scale(1, 1, 0.45), { c: '#a9b6bd', s: 'iron', at: [0, 0, 1.31], r: [PI / 2, 0, 0] }).box(0.12, 0.02, 0.03, { c: COL.ochre, s: 'bronze', at: [0, 0, 1.16] }, 0.005)),
  hammer: () => kit(k => k.pole(0.018, 0.022, 0.46, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, 0.14], r: [PI / 2, 0, 0] }).box(0.085, 0.2, 0.09, { c: COL.ironL, s: 'iron', at: [0, 0, 0.36] }, 0.014)),
  bow: () => kit(k => { const p = (i: number): [number, number, number] => { const a = (i / 8) * 2 - 1; return [0, -0.07 + a * a * 0.2, a * 0.66]; }; for (let i = 0; i < 8; i++) k.bar(p(i), p(i + 1), 0.018 - Math.abs(i - 3.5) * 0.0018, { c: i === 3 || i === 4 ? COL.dark : COL.sawn, s: 'wood', ax: 2 }, 5); }),
  round: () => kit(k => { shieldGrip(k); k.pole(0.3, 0.3, 0.035, 12, { c: '#ffffff', tint: true, r: [PI / 2, 0, 0] }).geo(new THREE.TorusGeometry(0.3, 0.02, 5, 12), { c: COL.iron, s: 'iron' }).geo(new THREE.SphereGeometry(0.085, 7, 4, 0, PI * 2, 0, PI / 2), { c: COL.ironL, s: 'iron', at: [0, 0, 0.015], r: [PI / 2, 0, 0] }); for (const a of [0.785, -0.785]) k.box(0.52, 0.06, 0.012, { c: COL.soot, at: [0, 0, 0.02], r: [0, 0, a] }, 0.003); }),
  // Curved like a slice of a barrel, so that shields held side by side lock edge to edge.
  tower: () => kit(k => {
    shieldGrip(k, TOWER_DEPTH); const R = 0.45, at = (a: number, out: number): [number, number] => [(R + out) * Math.sin(a), (R + out) * Math.cos(a) - R - 0.01];
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.36, [x, z] = at(a, 0); k.box(0.168, i === 0 ? 1.24 : 1.22, 0.04, { c: '#ffffff', tint: true, s: 'wood', at: [x, 0, z], r: [0, a, 0] }, 0.01);
      const [bx, bz] = at(a, 0.024); for (const y of [-0.58, 0.58]) k.box(0.176, 0.055, 0.05, { c: COL.iron, s: 'iron', at: [bx, y, bz], r: [0, a, 0] }, 0.008); if (i) k.box(0.176, 0.05, 0.03, { c: COL.iron, s: 'iron', at: [bx, 0.02, bz], r: [0, a, 0] }, 0.006);
    }
    k.box(0.06, 1.16, 0.05, { c: COL.iron, s: 'iron', at: [0, 0, 0.012] }, 0.012); k.box(0.26, 0.26, 0.03, { c: COL.soot, at: [0, 0.02, 0.04], r: [0, 0, 0.785] }, 0.004).box(0.13, 0.13, 0.05, { c: COL.ochre, s: 'bronze', at: [0, 0.02, 0.062], r: [0, 0, 0.785] }, 0.012);
  }),
  heater: () => kit(k => { shieldGrip(k); const o: [number, number][] = [[-0.24, 0.32], [0.24, 0.32], [0.23, 0.02], [0.14, -0.22], [0, -0.38], [-0.14, -0.22], [-0.23, 0.02]]; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; k.raw([[0, 0, 0.055], [b[0], b[1], 0], [a[0], a[1], 0]], { c: '#ffffff', tint: true }).raw([[0, 0, -0.005], [a[0], a[1], 0], [b[0], b[1], 0]], { c: COL.dark }).bar([a[0], a[1], 0], [b[0], b[1], 0], 0.016, { c: COL.ironL, s: 'iron' }, 4); } k.box(0.075, 0.5, 0.02, { c: COL.chalk, at: [0, 0.02, 0.05] }, 0.004).box(0.32, 0.075, 0.02, { c: COL.chalk, at: [0, 0.1, 0.05] }, 0.004); }),
  bannerPole: () => kit(k => k.pole(0.018, 0.022, 2.1, 6, { c: COL.dark, s: 'wood', at: [0, 1.15, -0.2] }).box(0.05, 0.14, 0.05, { c: COL.ochre, s: 'bronze', at: [0, 2.24, -0.2] }, 0.018)),
  banner: () => kit(k => { k.cloth(0.62, 0.8, { c: '#ffffff', tint: true }, 'tail'); }),
  // The old solid diagonal crossed the inside of the chest and projected
  // through armour. Overlap two open linen strips around the ribs instead.
  sash: () => kit(k => k.geo(lathe([[.19, -.036], [.209, -.03], [.213, .031], [.19, .034]], 18, .82),
    { c: '#c6b796', at: [0, .25, 0], r: [.04, 0, -.14] })
    .geo(lathe([[.19, -.03], [.216, -.024], [.215, .024], [.19, .028]], 18, .82),
      { c: '#ecdfbf', at: [0, .28, 0], r: [-.03, 0, -.04] })),
  // ---- the people of the Long Siege ----
  straw: () => kit(k => k.geo(lathe([[0.33, 0.16], [0.24, 0.2], [0.15, 0.215], [0.14, 0.31], [0.08, 0.35], [0, 0.355]], 11), { c: '#dcb565', s: 'thatch' }).geo(lathe([[0.15, 0.205], [0.235, 0.188], [0.328, 0.148], [0.335, 0.162]], 11), { c: '#b8904a', s: 'thatch' }).geo(lathe([[0.152, 0.215], [0.153, 0.25]], 11), { c: '#ffffff', tint: true })),
  scarf: () => kit(k => k.geo(lathe([[0.125, -0.01], [0.15, 0.06], [0.155, 0.16], [0.132, 0.25], [0.06, 0.295], [0, 0.3]], 9), { c: '#ffffff', tint: true, at: [0, 0, -0.022] }).ball(0.035, { c: '#e6e0d4', tint: true, at: [0, 0.05, -0.17] }, 0).geo(new THREE.ConeGeometry(0.055, 0.17, 4), { c: '#e6e0d4', tint: true, at: [0.035, -0.03, -0.185], r: [0.25, 0, 0.3] }).geo(new THREE.ConeGeometry(0.05, 0.14, 4), { c: '#d8d0c2', tint: true, at: [-0.04, -0.02, -0.18], r: [0.2, 0, -0.35] })),
  hair: () => kit(k => { k.geo(lathe([[0.12, 0.03], [0.143, 0.1], [0.15, 0.19], [0.105, 0.275], [0, 0.3]], 8), { c: '#ffffff', tint: true, at: [0, 0, -0.024] }); for (const s of [-1, 1]) k.box(0.125, 0.045, 0.045, { c: '#f0ece6', tint: true, at: [s * 0.058 + 0.012, 0.218, 0.108], r: [0.3, s * 0.35, s * -0.5] }, 0.014); }),
  braid: () => kit(k => { k.ball(0.07, { c: '#ffffff', tint: true, at: [0, 0.06, -0.14] }, 0); for (let i = 0; i < 4; i++) k.ball(0.046 - i * 0.005, { c: i % 2 ? '#e8e2d8' : '#ffffff', tint: true, at: [0.012 * (i % 2 ? 1 : -1), -0.02 - i * 0.07, -0.175 - i * 0.008] }, 0); }),
  whiskers: () => kit(k => k.box(0.15, 0.11, 0.07, { c: '#ffffff', tint: true, at: [0, 0.035, 0.1], r: [0.2, 0, 0] }, 0.028).box(0.1, 0.022, 0.03, { c: '#ffffff', tint: true, at: [0, 0.085, 0.142] }, 0.008)),
  cuff: () => kit(k => k.pole(0.079, 0.076, 0.065, 8, { c: '#ffffff', tint: true, at: [0, -0.02, 0] })),
  smock: () => kit(k => { for (const s of [-1, 1]) k.box(0.035, 0.36, 0.025, { c: COL.dark, s: 'skin', at: [s * 0.085, 0.3, 0.148], r: [-0.06, 0, s * -0.09] }, 0.006); k.box(0.11, 0.13, 0.07, { c: COL.hide, s: 'skin', at: [0.2, -0.06, 0.06], r: [0, 0.9, 0.06] }, 0.02).box(0.1, 0.05, 0.02, { c: COL.dark, s: 'skin', at: [0.225, -0.025, 0.09], r: [0, 0.9, 0.06] }, 0.006); }),
  skirt: () => kit(k => { const p: [number, number][] = [[0.345, -0.58], [0.335, -0.5], [0.3, -0.26], [0.25, -0.08], [0.19, 0.05]]; k.geo(lathe(p, 11, 0.9), { c: '#ffffff', tint: true }).geo(lathe([[0.35, -0.59], [0.347, -0.53]], 11, 0.9), { c: '#cfc6b6', tint: true }); const A = (x: number, i: number) => { const r = p[i][0] + 0.016; return [x * r * 0.95, p[i][1] + (i ? 0 : 0.11), Math.sqrt(1 - x * x * 0.8) * r * 0.93]; }; for (let i = 0; i < 4; i++) for (const [a, b] of [[-0.62, 0], [0, 0.62]]) k.raw([A(a, i), A(b, i), A(b, i + 1), A(a, i), A(b, i + 1), A(a, i + 1)], { c: COL.chalk }); }),
  mattock: () => kit(k => { k.pole(0.02, 0.026, 0.96, 6, { c: COL.sawn, s: 'wood', ax: 2, at: [0, 0, 0.06], r: [PI / 2, 0, 0] }).box(0.065, 0.1, 0.085, { c: COL.iron, s: 'iron', at: [0, 0, 0.5] }, 0.012).geo(new THREE.ConeGeometry(0.034, 0.27, 4), { c: COL.ironL, s: 'iron', at: [0, 0.17, 0.485], r: [-0.14, 0, 0] }).box(0.1, 0.17, 0.022, { c: COL.ironL, s: 'iron', at: [0, -0.12, 0.49], r: [-0.14, 0, 0] }, 0.006).box(0.112, 0.045, 0.014, { c: '#b9c6cd', s: 'iron', at: [0, -0.215, 0.476], r: [-0.14, 0, 0] }, 0.004); }),
  dressing: () => kit(k => k.pole(.088, .085, .14, 12, { c: '#c7b68f' })
    .pole(.092, .09, .055, 12, { c: '#fff1cf', at: [0, .035, 0], r: [0, 0, .12] })
    .pole(.094, .092, .056, 12, { c: '#ebdcba', at: [0, -.019, 0], r: [.15, 0, -.12] })),
  mallet: () => kit(k => k.pole(0.018, 0.02, 0.4, 6, { c: COL.cutWood, s: 'wood', ax: 2, at: [0, 0, 0.12], r: [PI / 2, 0, 0] }).pole(0.06, 0.06, 0.18, 8, { c: COL.sawnB, s: 'wood', at: [0, 0, 0.32] }).pole(0.064, 0.064, 0.025, 8, { c: COL.iron, s: 'iron', at: [0, -0.06, 0.32] }).pole(0.064, 0.064, 0.025, 8, { c: COL.iron, s: 'iron', at: [0, 0.06, 0.32] })),
  load: () => kit(k => k.pole(0.1, 0.11, 1.1, 8, { c: COL.bark, s: 'wood', ax: 2, r: [PI / 2, 0, 0] }).pole(0.086, 0.086, 1.11, 8, { c: COL.cutWood, s: 'wood', ax: 2, r: [PI / 2, 0, 0] }).pole(0.014, 0.022, 0.12, 5, { c: COL.bark, s: 'wood', at: [0.06, 0.12, 0.24], r: [0, 0, -0.4] })),
  bucket: () => kit(k => {
    k.pole(0.16,0.13,0.26,10,{ c:COL.sawn, s:'wood' });
    for (const h of [-0.09, 0.09]) k.pole(0.155 + h*0.1,0.155 + h*0.1,0.022,10,{at:[0,h,0],s:'iron',c:COL.iron});
    for (const side of [-1, 1]) k.bar([side * .14, .035, 0], [side * .195, .035, 0], .023, { c: COL.iron }, 6);
  }),
  water: () => kit(k => k.pole(.145, .145, .012, 10, { at: [0, .133, 0], s: 'plain', c: '#83afbf' })),
  splash: () => kit(k => k.ball(.04, { c: '#95c9d6' }, 0)),
  bag: () => kit(k => k.geo(lathe([[0, -0.3], [0.15, -0.27], [0.19, -0.1], [0.17, 0.12], [0.07, 0.24], [0.045, 0.26], [0.09, 0.33], [0, 0.31]], 8, 0.8), { c: '#d3bd8c', s: 'skin', r: [1.35, 0, 0] }).pole(0.06, 0.06, 0.03, 6, { c: COL.rope, s: 'rope', at: [0, 0.055, 0.245], r: [1.35, 0, 0] })),
  quilt: () => kit(k => { const n = 22, p: [number, number][] = [[0.305, -0.38], [0.285, -0.22], [0.232, -0.03], [0.21, 0.06], [0.235, 0.3], [0.248, 0.46], [0.15, 0.57], [0.085, 0.63]]; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, b = ((i + 1) / n) * PI * 2, v = (t: number, j: number, q: number) => [Math.sin(t) * p[j][0] * q, p[j][1], Math.cos(t) * p[j][0] * q * 0.76]; for (let j = 0; j < p.length - 1; j++) for (const [t0, t1, q0, q1] of [[a, (a + b) / 2, 0.955, 1.03], [(a + b) / 2, b, 1.03, 0.955]]) k.raw([v(t0, j, q0), v(t1, j, q1), v(t1, j + 1, q1), v(t0, j, q0), v(t1, j + 1, q1), v(t0, j + 1, q0)], { c: '#ffffff', tint: true }); } k.geo(lathe([[0.243, -0.005], [0.24, 0.075]], 11, 0.79), { c: COL.dark, s: 'skin' }).box(0.075, 0.075, 0.03, { c: COL.bronze, s: 'bronze', at: [0, 0.038, 0.192] }, 0.008).geo(lathe([[0.118, 0.56], [0.1, 0.65]], 9), { c: COL.verdD }); for (let i = 0; i < 3; i++) k.box(0.09, 0.02, 0.02, { c: COL.dark, s: 'skin', at: [0, 0.18 + i * 0.12, 0.176 + i * 0.006] }, 0.005); }),
  boltCase: () => kit(k => { k.box(0.13, 0.27, 0.085, { c: COL.hide, s: 'skin', at: [-0.245, -0.12, 0.03], r: [0.12, 0.25, -0.12] }, 0.02).box(0.14, 0.04, 0.095, { c: COL.verdD, at: [-0.232, -0.01, 0.018], r: [0.12, 0.25, -0.12] }, 0.01); for (let i = 0; i < 5; i++) k.box(0.02, 0.1, 0.02, { c: i % 2 ? COL.chalk : COL.ochre, at: [-0.27 + i * 0.022, 0.04 + 0.012 * (i % 2), 0.012], r: [0.12, 0.25, -0.12] }, 0.003); }),
  /** right hand at the trigger, bow towards +z, groove on top */
  crossbow: () => kit(k => { k.box(0.05, 0.06, 0.5, { c: '#8a5a34', s: 'wood', ax: 2, at: [0, 0, 0.23] }, 0.012).box(0.048, 0.095, 0.26, { c: '#8a5a34', s: 'wood', ax: 2, at: [0, -0.028, -0.12], r: [-0.1, 0, 0] }, 0.018).box(0.02, 0.012, 0.36, { c: COL.cutWood, s: 'wood', ax: 2, at: [0, 0.033, 0.26] }, 0.003).pole(0.026, 0.026, 0.054, 8, { c: '#e6dcc4', at: [0, 0.028, 0.07], r: [0, 0, PI / 2] }).box(0.012, 0.015, 0.2, { c: COL.ironL, s: 'iron', at: [0, -0.06, -0.03], r: [0.16, 0, 0] }, 0.003);
    const p = (i: number): [number, number, number] => { const a = i / 4; return [a * 0.37, 0.02, 0.46 - a * a * 0.12]; }; for (let i = -4; i < 4; i++) k.bar(p(i), p(i + 1), 0.021 - Math.abs(i + 0.5) * 0.0024, { c: '#93a2aa', s: 'iron' }, 5); k.geo(new THREE.TorusGeometry(0.04, 0.017, 4, 8), { c: COL.rope, s: 'rope', at: [0, 0.0, 0.445], r: [0, PI / 2, 0] }).geo(new THREE.TorusGeometry(0.074, 0.01, 4, 10), { c: COL.ironL, s: 'iron', at: [0, 0, 0.545], r: [PI / 2, 0, 0] }); }),
  pavise: () => kit(paviseShape), prop: () => kit(propShape), windlass: () => kit(windlassShape), cranks: () => kit(crankShape),
  quarrel: () => kit(k => { k.box(0.026, 0.026, 0.34, { c: COL.cutWood, s: 'wood', ax: 2, at: [0, 0, 0.17] }, 0.003).geo(new THREE.ConeGeometry(0.026, 0.1, 4), { c: COL.ironL, s: 'iron', at: [0, 0, 0.38], r: [PI / 2, 0, 0] }); for (const s of [-1, 1]) k.box(0.05, 0.006, 0.11, { c: COL.ochre, at: [s * 0.022, 0.006, 0.06], r: [0, 0, s * 0.4] }, 0.001); }),
  /** chalk on one side, ochre on the other, the bell of the keep on the chest and steel showing at the neck */
  surcoat: () => kit(k => { const p: [number, number][] = [[0.335, -0.5], [0.3, -0.26], [0.232, -0.02], [0.212, 0.06], [0.24, 0.3], [0.255, 0.45], [0.19, 0.535]], half = (a: number, c: string) => k.geo(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), 5, a, PI).scale(1, 1, 0.76), { c }).geo(new THREE.LatheGeometry([new THREE.Vector2(0.34, -0.51), new THREE.Vector2(0.333, -0.45)], 5, a, PI).scale(1, 1, 0.76), { c: COL.verdD }); half(0, COL.chalk); half(PI, '#dd9a3f');
    k.geo(lathe([[0.2, 0.52], [0.125, 0.57], [0.115, 0.66]], 10, 0.82), { c: COL.ironL, s: 'iron' }).geo(lathe([[0.122, 0.635], [0.126, 0.665], [0.11, 0.67]], 10, 0.82), { c: COL.bronze, s: 'bronze' }).geo(lathe([[0.228, 0.0], [0.232, 0.075]], 10, 0.79), { c: COL.dark, s: 'skin' }).box(0.09, 0.085, 0.03, { c: COL.bronze, s: 'bronze', at: [0, 0.038, 0.185] }, 0.01);
    k.geo(lathe([[0.112, 0], [0.105, 0.025], [0.07, 0.055], [0.056, 0.13], [0.028, 0.17], [0, 0.175]], 8, 0.22), { c: COL.verdD, at: [0, 0.22, 0.178] }).geo(new THREE.OctahedronGeometry(0.026).scale(1, 1, 0.5), { c: COL.verdD, at: [0, 0.205, 0.185] }); }),
  spaulder: () => kit(k => { for (const x of [-1, 1]) for (let i = 0; i < 3; i++) k.geo(new THREE.SphereGeometry(0.15 - i * 0.012, 8, 3, 0, PI * 2, 0, PI * 0.5), { c: i % 2 ? COL.iron : '#9aa8af', s: 'iron', at: [x * (0.245 + i * 0.035), 0.5 - i * 0.055, 0], r: [0, 0, x * (-0.75 - i * 0.32)] }).geo(new THREE.TorusGeometry(0.15 - i * 0.012, 0.009, 4, 12), { c: i ? COL.ironL : COL.bronze, s: i ? 'iron' : 'bronze', at: [x * (0.245 + i * 0.035), 0.5 - i * 0.055, 0], r: [PI / 2, x * (-0.75 - i * 0.32), 0] }); }),
  /** The open cap the scanned footmen wear, for when it comes off. */
  skullcap: () => kit(k => k.geo(lathe([[0.121, 0.15], [0.123, 0.2], [0.1, 0.27], [0.052, 0.312], [0.0, 0.325]], 10), { c: COL.ironL, s: 'iron' }).geo(lathe([[0.121, 0.15], [0.131, 0.152], [0.131, 0.178], [0.121, 0.182]], 10), { c: COL.iron, s: 'iron' }).box(0.022, 0.075, 0.014, { c: COL.iron, s: 'iron', at: [0, 0.135, 0.126] }, 0.004)),
  greatHelm: () => kit(k => { k.geo(lathe([[0.15, -0.05], [0.168, 0.02], [0.178, 0.12], [0.17, 0.215], [0.14, 0.29], [0.07, 0.335], [0, 0.345]], 10), { c: '#9fadb4', s: 'iron' }).box(0.25, 0.026, 0.03, { c: '#141110', at: [0, 0.158, 0.163] }, 0.004).box(0.036, 0.36, 0.026, { c: COL.bronze, s: 'bronze', at: [0, 0.12, 0.178], r: [-0.06, 0, 0] }, 0.006).box(0.28, 0.026, 0.02, { c: COL.bronze, s: 'bronze', at: [0, 0.187, 0.165] }, 0.005).geo(new THREE.TorusGeometry(0.166, 0.011, 4, 12), { c: COL.bronze, s: 'bronze', at: [0, -0.02, 0], r: [PI / 2, 0, 0] }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(0.013, 0.013, 0.02, { c: '#141110', at: [s * (0.05 + (i % 3) * 0.028), 0.06 + Math.floor(i / 3) * 0.035, 0.169 - (i % 3) * 0.012] }, 0.002);
    k.pole(0.02, 0.028, 0.07, 6, { c: COL.bronze, s: 'bronze', at: [0, 0.37, -0.02] }); for (let i = 0; i < 6; i++) { const a = -0.35 + i * 0.42, r = 0.2; k.box(0.05, 0.17 - i * 0.008, 0.1, { c: i % 2 ? COL.chalk : COL.verd, at: [0, 0.3 + Math.cos(a) * r, -0.03 - Math.sin(a) * r], r: [-a, 0, 0] }, 0.02); } }),
  cuisse: () => kit(k => k.geo(lathe([[0.085, -0.42], [0.094, -0.3], [0.112, -0.1], [0.108, 0.03]], 8), { c: '#93a1a8', s: 'iron' }).geo(new THREE.SphereGeometry(0.092, 7, 5).scale(1, 1, 1.05), { c: '#a9b7be', s: 'iron', at: [0, -0.41, 0.018] }).geo(new THREE.TorusGeometry(0.09, 0.008, 4, 9), { c: COL.bronze, s: 'bronze', at: [0, -0.33, 0.005], r: [PI / 2, 0, 0] })),
  greave: () => kit(k => k.geo(lathe([[0.07, -0.34], [0.066, -0.28], [0.086, -0.12], [0.078, 0.01]], 8), { c: '#9fadb4', s: 'iron' }).box(0.02, 0.3, 0.02, { c: COL.ironL, s: 'iron', at: [0, -0.15, 0.082], r: [0.02, 0, 0] }, 0.005).box(0.13, 0.085, 0.16, { c: '#93a1a8', s: 'iron', at: [0, -0.37, 0.0] }, 0.028).box(0.115, 0.07, 0.15, { c: '#a9b7be', s: 'iron', at: [0, -0.38, 0.115], r: [0.14, 0, 0] }, 0.028)),
  rerebrace: () => kit(k => k.geo(new THREE.IcosahedronGeometry(0.098, 1), { c: COL.iron, s: 'iron', at: [0, -0.01, 0] }).geo(lathe([[0.072, -0.25], [0.084, -0.12], [0.092, 0.0]], 8), { c: '#93a1a8', s: 'iron' }).geo(new THREE.SphereGeometry(0.08, 7, 5), { c: '#a9b7be', s: 'iron', at: [0, -0.27, -0.008] })),
  gauntlet: () => kit(k => k.geo(lathe([[0.056, -0.2], [0.06, -0.14], [0.074, -0.03]], 8), { c: '#9fadb4', s: 'iron' }).geo(lathe([[0.062, -0.24], [0.085, -0.15], [0.07, -0.145]], 8), { c: COL.ironL, s: 'iron' }).geo(new THREE.IcosahedronGeometry(0.07, 0), { c: '#93a1a8', s: 'iron', at: [0, -0.255, 0.005] })),
  /** right hand at the origin, the left one below it, blade along +z */
  longsword: () => kit(k => { const w = 0.042, t = 0.014, z0 = 0.11, z1 = 1.02, z2 = 1.17, q = (s: number, e: number, c: string) => { const f = (a: number[][]) => (s * e > 0 ? a : [...a].reverse()); k.raw(f([[e * w, 0, z0], [0, s * t, z1], [0, s * t, z0]]), { c, s: 'iron' }).raw(f([[e * w, 0, z0], [e * w * 0.8, 0, z1], [0, s * t, z1]]), { c, s: 'iron' }).raw(f([[e * w * 0.8, 0, z1], [0, 0, z2], [0, s * t, z1]]), { c, s: 'iron' }); }; for (const s of [-1, 1]) for (const e of [-1, 1]) q(s, e, e > 0 ? '#c3d0d6' : '#97a6ae');
    k.box(0.3, 0.035, 0.04, { c: COL.bronze, s: 'bronze', at: [0, 0, 0.09] }, 0.01); for (const s of [-1, 1]) k.ball(0.028, { c: COL.bronze, s: 'bronze', at: [s * 0.155, 0, 0.095] }, 0); k.pole(0.018, 0.022, 0.3, 6, { c: COL.verdD, s: 'rope', at: [0, 0, -0.06], r: [PI / 2, 0, 0] }).ball(0.04, { c: COL.bronze, s: 'bronze', at: [0, 0, -0.23] }, 1); }),
  brand: () => kit(k => { k.pole(0.024, 0.02, 0.58, 6, { c: COL.barkB, s: 'wood', ax: 2, at: [0, 0, 0.12], r: [PI / 2, 0, 0] }).geo(lathe([[0.03, 0.36], [0.058, 0.4], [0.062, 0.5], [0.03, 0.56]], 7), { c: COL.soot, s: 'rope', r: [PI / 2, 0, 0] }).geo(new THREE.TorusGeometry(0.06, 0.008, 4, 8), { c: COL.iron, s: 'iron', at: [0, 0, 0.42] }); }),
  // A loop on the rear of the belt keeps each flask clear of the swinging arm.
  oilGear: () => kit(k => {
    for (const [x, z, size] of [[.145, -.14, .79], [.025, -.19, .67]]) {
      k.bar([x, .1, z + .075], [x, .006, z], .017, { c: COL.hide, s: 'skin' }, 6);
      k.geo(lathe([[0, -.1], [.07, -.085], [.085, -.01], [.06, .05], [.026, .08], [.034, .11]], 7).scale(size, size, size),
        { c: '#7a4630', s: 'stone', at: [x, -.06, z] });
      k.pole(.02 * size, .024 * size, .04, 5, { c: '#d8c79c', at: [x, -.06 + .125 * size, z] });
      k.geo(new THREE.TorusGeometry(.083 * size, .007, 4, 8),
        { c: COL.rope, s: 'rope', at: [x, -.07, z], r: [PI / 2, 0, 0] });
    }
  }),
  mask: () => kit(k => k.geo(lathe([[0.1, -0.03], [0.142, 0.03], [0.148, 0.1], [0.135, 0.118]], 8), { c: '#ffffff', tint: true, at: [0, 0, 0.018] })),
  arrow: arrowGeo,
  band: () => kit(k => k.geo(lathe([[0.98, -0.5], [1.06, -0.42], [1.06, 0.42], [0.98, 0.5]], 8), { c: COL.chalk }).box(0.3, 0.5, 0.5, { c: '#cfc7b0', at: [0, 0, 1.02] }, 0.06)),
  stain: () => kit(k => { const o = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * PI * 2, r = i % 3 === 0 ? 1 : 0.66 + (i % 2) * 0.14; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }); for (let i = 0; i < 9; i++) k.raw([[0, 0, 0.22], o[i], o[(i + 1) % 9]], { c: '#ffffff', tint: true, s: 'skin' }); }),
  /** a torn end: rags of flesh round a stub of bone */
  stump: () => kit(k => { k.pole(0.03, 0.05, 0.034, 8, { c: '#6d1412', s: 'skin' }).pole(0.014, 0.017, 0.1, 5, { c: '#cbbb99', s: 'skin', at: [0.004, 0.02, 0], r: [0.12, 0, 0.1] });
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3; k.geo(new THREE.ConeGeometry(0.02, 0.05 + (i % 3) * 0.022, 4), { c: i % 2 ? '#7d1f1b' : '#560d0c', s: 'skin', at: [Math.sin(a) * 0.036, 0.012 + (i % 2) * 0.008, Math.cos(a) * 0.036], r: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5] }); } }),
  /** a splinter of bone standing out of a break */
  /** Someone cut through at the waist, seen from the cut: torn edges, what was inside, and the end of the spine. */
  waist: () => kit(k => { k.pole(0.135, 0.15, 0.05, 9, { c: '#4d0c0c', s: 'skin' }).pole(0.026, 0.03, 0.17, 6, { c: '#b7a684', s: 'skin', at: [0, 0.05, -0.07] }).ball(0.036, { c: '#a8977a', s: 'skin', at: [0, 0.13, -0.07] });
    // torn, not sawn: flaps of every length stand up round the edge and hang over it
    for (let i = 0; i < 13; i++) { const a = i * 0.483 + 0.3 * hash(i, 1), long = 0.05 + 0.1 * hash(i, 2) ** 1.6, out = 0.15 + 0.5 * hash(i, 3); k.geo(new THREE.CylinderGeometry(0.012 + 0.016 * hash(i, 5), 0.045 + 0.02 * hash(i, 4), long, 4), { c: ['#6d1412', '#560d0c', '#7d2a22'][i % 3], s: 'skin', at: [Math.sin(a) * 0.125, 0.015 + 0.3 * long, Math.cos(a) * 0.125], r: [Math.cos(a) * out, 0, -Math.sin(a) * out] }); }
    for (let i = 0; i < 5; i++) k.ball(0.042 + (i % 2) * 0.014, { c: i % 2 ? '#8d3029' : '#741d1a', s: 'skin', at: [Math.sin(i * 1.3) * 0.065, 0.04, 0.02 + Math.cos(i * 1.3) * 0.05] }); }),
  shard: () => kit(k => { k.pole(0.02, 0.026, 0.125, 5, { c: '#e9dfc8', s: 'skin', at: [0, -0.06, 0], r: [PI, 0, 0] }).pole(0.046, 0.072, 0.075, 5, { c: '#4a0908', s: 'skin' });
    // it snapped, so its end is a ragged edge of short teeth and dark inside, not a point
    for (const [a, long] of [[0.4, 0.032], [2.3, 0.018], [4.4, 0.025]]) k.geo(new THREE.ConeGeometry(0.0115, long, 3), { c: '#d8c8a8', s: 'skin', at: [Math.sin(a) * 0.01, -0.12 - long / 2, Math.cos(a) * 0.01], r: [PI, 0, 0] }); k.pole(0.011, 0.011, 0.008, 5, { c: '#4a0908', s: 'skin', at: [0, -0.121, 0] }); }),
  gob: () => kit(k => k.geo(new THREE.TetrahedronGeometry(0.075, 1).scale(1.7, 0.3, 0.8), { c: '#4a0a0c', s: 'skin' }).geo(new THREE.TetrahedronGeometry(0.05, 0).scale(1.2, 0.5, 1), { c: '#6d1614', s: 'skin', at: [0.07, 0.012, 0.03], r: [0.4, 0.9, 0] })),
  chunk: () => kit(k => k.geo(new THREE.IcosahedronGeometry(0.06, 0).scale(1.3, 0.75, 1), { c: '#5e0f10', s: 'skin' }).geo(new THREE.IcosahedronGeometry(0.035, 0), { c: '#7d1f1b', s: 'skin', at: [0.05, 0.02, 0.02] }).geo(new THREE.TetrahedronGeometry(0.045, 0), { c: '#3f0809', s: 'skin', at: [-0.055, 0.01, -0.02], r: [0.5, 0, 0.7] })),
  wrap: () => kit(k => k.geo(lathe([[.131, .15], [.144, .158], [.144, .202], [.133, .209]], 16), { c: '#d6c7a7' })
    .geo(lathe([[.141, .159], [.146, .163], [.146, .187], [.141, .19]], 16), { c: '#fff1cf', r: [.05, 0, .04] })),
};
type Shape = keyof typeof shapes;
interface Look { tunic: string; sleeve: string; leg: string; head: Shape; headC?: string; extra: [Shape, string?][]; right?: Shape; shield?: Shape; shieldC?: string; bow?: boolean; banner?: boolean; cape?: string; k?: number; torso?: Shape; limbs?: readonly [Shape, Shape, Shape, Shape]; /** bare arms below a rolled sleeve */ bare?: boolean; skirt?: string; hair?: string; under?: Shape[] }
/** Drawn as animals, see mountRig.ts. */
type Flown = import('../../sim/roster.ts').InfernalKind | 'batSwarm' | 'harpy' | 'wyvern' | 'giantEagle' | 'warhorse' | 'bayHorse' | 'griffin' | 'vanguard' | 'demolitionist' | 'mountainMage';
const SPOTTED = new THREE.Vector3(), /** the head of whoever is drawn */ SKULL = new THREE.Matrix4();
const LOOK: Record<Exclude<RaiderType, 'warg' | 'golem' | 'dornak' | 'zombear' | Flown> | Exclude<UnitKind, Flown>, Look> = {
  zombie: { torso: 'rags', tunic: '#776751', sleeve: '#839273', leg: '#47483c', head: 'deadHead', extra: [], limbs: ['thigh', 'shin', 'upper', 'claws'] },
  orc: { tunic: '#853e28', sleeve: '#758449', leg: '#3d3833', head: 'orcHead', extra: [['pauldron']], right: 'axe', limbs: ['thigh', 'shin', 'upper', 'hideSleeve'] },
  orcbow: { tunic: '#5e3a24', sleeve: '#758449', leg: '#3d3833', head: 'orcHead', extra: [['quiver']], bow: true, limbs: ['thigh', 'shin', 'upper', 'hideSleeve'] },
  troll: { tunic: '#6d503c', sleeve: '#727f73', leg: '#564533', head: 'trollHead', extra: [['mantle']], right: 'club', limbs: ['thigh', 'shin', 'upper', 'hideSleeve'] },
  footman: { tunic: '#b5452f', sleeve: '#8f3526', leg: '#3b3230', head: 'helm', extra: [], right: 'sword', shield: 'round', shieldC: '#a23a26' },
  axeman: { tunic: '#3a322e', sleeve: '#5a4030', leg: '#4d2a22', head: 'beard', extra: [['fur']], right: 'axe', k: 1.06 },
  shield: { tunic: '#7c2a20', sleeve: '#59605f', leg: '#2b2727', head: 'kettle', extra: [['pauldron']], right: 'sword', shield: 'tower', shieldC: '#b8452e', k: 1.04 },
  ladder: { tunic: '#8c6238', sleeve: '#b5452f', leg: '#3f3129', head: 'cap', headC: '#b5452f', extra: [['rope']] },
  bowman: { tunic: '#4a2f2a', sleeve: '#33292a', leg: '#2e2a2a', head: 'hood', headC: '#8f3526', extra: [['quiver']], bow: true, k: 0.97 },
  captain: { tunic: '#8e2f1f', sleeve: '#59605f', leg: '#2b2523', head: 'plume', extra: [['pauldron'], ['bannerPole']], right: 'sword', banner: true, cape: '#c04a2c', k: 1.09 },
  crew: { tunic: '#b59a72', sleeve: '#b59a72', leg: '#5a3d2c', head: 'cap', headC: '#7c2a20', extra: [['apron', '#6b4a30']], right: 'hammer' },
  longbow: { tunic: '#364360', sleeve: '#ceb171', leg: '#42342e', head: 'hood', headC: '#394568', extra: [['quiver']], bow: true },
  archer: { tunic: '#e0d8c2', sleeve: '#3d8570', leg: '#5b5a4c', head: 'hood', headC: '#3d8570', extra: [['quiver']], bow: true },
  guard: { tunic: '#4f9c82', sleeve: '#7b858b', leg: '#4a5154', head: 'kettle', extra: [['tabard'], ['pauldron']], right: 'spear', shield: 'heater', shieldC: '#3d8570', k: BLADE_SCALE.guard },
  mason: { tunic: '#e0d8c2', sleeve: '#e0d8c2', leg: '#54665f', head: 'cap', headC: '#3d8570', extra: [['apron', '#c78b3e']], right: 'hammer' },
  crossbow: { tunic: '#bf8741', sleeve: '#3d8570', leg: '#5b4a3a', head: 'kettle', extra: [['boltCase']], torso: 'quilt', right: 'crossbow', k: 1.01 },
  knight: { tunic: '#e9e2cf', sleeve: '#7b858b', leg: '#59605f', head: 'greatHelm', extra: [['spaulder']], torso: 'surcoat', limbs: ['cuisse', 'greave', 'rerebrace', 'gauntlet'], right: 'longsword', k: BLADE_SCALE.knight },
  blackKnight: { tunic: '#2a1a1a', sleeve: '#34383d', leg: '#2b2e31', head: 'greatHelm', extra: [['spaulder']], torso: 'surcoat', limbs: ['cuisse', 'greave', 'rerebrace', 'gauntlet'], right: 'longsword', k: BLADE_SCALE.knight },
  pikeman: { tunic: '#4f9c82', sleeve: '#c9b184', leg: '#5b4a3a', head: 'kettle', extra: [], torso: 'quilt', right: 'pike' },
  griffinKnight: { tunic: '#148574', sleeve: '#7b858b', leg: '#59605f', head: 'helm', extra: [], right: 'sword', shield: 'round', shieldC: '#148574', k: 1.03 },
  reliefCavalry: { tunic: '#e9e2cf', sleeve: '#7b858b', leg: '#59605f', head: 'greatHelm', extra: [], right: 'sword', k: 1.04 },
  sapper: { tunic: '#6b4a30', sleeve: '#8c6238', leg: '#3b3230', head: 'cap', headC: '#5a4030', extra: [], right: 'pick' },
  stealthGrappler: { tunic: '#332a27', sleeve: '#2b2727', leg: '#2b2727', head: 'hood', headC: '#2b2727', extra: [], k: .96 },
  mountedArcher: { tunic: '#8c6238', sleeve: '#b5452f', leg: '#3f3129', head: 'cap', headC: '#8f3526', extra: [['quiver']], bow: true, k: .97 },
  powderGoblin: { tunic: '#5a4030', sleeve: '#758449', leg: '#3d3833', head: 'orcHead', extra: [], right: 'brand', k: .85 },
  siegeGiant: { tunic: '#6d503c', sleeve: '#758449', leg: '#564533', head: 'trollHead', extra: [] },
  necromancer: { tunic: '#332a27', sleeve: '#332a27', leg: '#2b2727', head: 'hood', headC: '#332a27', extra: [], right: 'staff', k: 1.05 },
  villager: { tunic: '#c9b184', sleeve: '#e0d8c2', leg: '#6b5a45', head: 'straw', extra: [] },
  torch: { tunic: '#332a27', sleeve: '#a53c26', leg: '#2b2727', head: 'hood', headC: '#4a1d17', extra: [['oilGear']], under: ['mask'], hair: '#a53c26', right: 'brand', k: 0.97 },
};
/** Those whose codes for a raised shield mean something of their own. */
const OWN: Record<string, 1> = { pikeman: 1, griffinKnight: 1, reliefCavalry: 1, sapper: 1, stealthGrappler: 1, mountedArcher: 1, powderGoblin: 1, siegeGiant: 1, necromancer: 1 }, feet0 = new THREE.Matrix4(), ZUP = new THREE.Vector3(0, 0, 1);
const FOLK: Look[] = outfits.map(([tunic, sleeve, leg, head, headC, hair, x]) => ({ tunic, sleeve, leg: leg || '#5d4c3a', head, headC, hair, under: [...(head === 'straw' || head === 'cap' ? ['hair' as const] : []), ...(leg ? (x ? ['whiskers' as const] : []) : ['braid' as const])], extra: leg ? [['smock']] : [], bare: true, skirt: leg ? undefined : x, k: leg ? 1 : 0.95 }));
const look = Object.fromEntries([...Object.entries(LOOK), ...FOLK.map((l, i) => [`folk${i}`, l] as const)].map(([k, l]) => [k, { ...l, T: new THREE.Color(l.tunic), S: new THREE.Color(l.sleeve), L: new THREE.Color(l.leg), H: new THREE.Color(l.headC ?? '#fff'), D: new THREE.Color(l.shieldC ?? '#fff'), C: new THREE.Color(l.cape ?? '#fff'), R: new THREE.Color(l.hair ?? '#fff'), K: new THREE.Color(l.skirt ?? '#fff'), X: l.extra.map(([s, c]) => ({ s, c: new THREE.Color(c ?? '#fff') })) }])) as unknown as Record<string, Look & Record<'T' | 'S' | 'L' | 'H' | 'D' | 'C' | 'R' | 'K', THREE.Color> & { X: { s: Shape; c: THREE.Color }[] }>;
type Worn = (typeof look)[string];
const RAGS = ['#80674f', '#666f6a', '#8e8463', '#6e4d3e', '#554b4f'].map(c => new THREE.Color(c));
const CORD = new THREE.Color('#e9e2cf'), EMB = new THREE.Color(COL.ember), CASTLE_CLOTH = new THREE.Color('#148574'), FLESH = new THREE.Color(COL.skin);

// pose slots
export const HY = 0, TP = 1, TR = 2, TY = 3, HP = 4, RX = 5, RZ = 6, RE = 7, RY = 8, LX = 9, LZ = 10, LE = 11, LY = 12, RH = 13, RK = 14, LH = 15, LK = 16, WR = 17, WL = 18, SX = 19, SYY = 20, SZ = 21, SR = 22, HW = 23,
  /** what both hands hold: where it is above the soles, how it is turned, how firmly each hand has it, and two more for the crossbow */
  GX = 24, GY = 25, GZ = 26, GP = 27, GW = 28, GO = 29, GR = 30, GL = 31, GS = 32, GB = 33, RA = 34, LA = 35, /** how far the elbows are held up and out in front, clear of the chest */ GE = 36,
  /** the shield of someone fighting: where it is above the soles, how it is turned and how far that counts, then how far the whole body has stepped and turned from where they stand */ BX = 37, BY = 38, BZ = 39, BP = 40, BW = 41, BO = 42, OX = 43, OZ = 44, OW = 45, /** how far the hips and boots stand round from the way they face */ ST = 46, /** where on his pike a pikeman's right and left hand are */ PR = 47, PL = 48, /** how far each thigh is turned about the upright and lifted out to its side */ UR = 49, UL = 50, OR = 51, OL = 52, N = 53;
export const J = new Float32Array(N), /** Hangs a thigh from the hips. */ thigh = (out: THREE.Matrix4, P: ArrayLike<number>, s: number, pelvis: number, splay: number) => joint(out, R0, s * .105, pelvis + .01, 0, P[s < 0 ? RH : LH], P[s < 0 ? UR : UL], s * (.05 + splay) + P[s < 0 ? OR : OL]), ease = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, seg = (p: number, a: number, b: number) => ease((p - a) / (b - a));
export interface Walk {
  /** Keep the weight over the lower foot while rising from a breach. */
  bracedUntil?: number;
  /** Last haft pose while the edge was still in the obstacle. */
  lodged?: THREE.Matrix4;
  /** Where the hands of a woodcutter are on the haft, and whether he was at it last: then the boots stay where he had them. */
  haft?: [number, number]; hewed?: boolean; /** ticks he has been at it */ hews: number;
  /** how each arm was turned on its way to or from what it holds, and when, and what an archer's let go of */ over: [Float64Array, Float64Array]; /** whether his right boot is still up from a kick */ kicks: boolean; /** how far a hit rocks him back on his heels, in radians, and when that was */ rocked: number; rockedAt: number; /** what he was to look like in the last picture, what he was up to then, and what is still left of where he had been going before he changed his mind: see changesOver() */ goal: Float32Array; /** how fast that was changing by itself, a tick */ drift: Float32Array; meant: number; stake: number; owes: Float32Array; owed: number; /** whether the last thing his hands let go of was the rope of the bell */ rope: boolean; /** how far a spear is held off its owner's own shoulder, and when that was */ off: THREE.Vector3; offAt: number; /** ticks since he left off what he was doing, and that */ rests: number; did: number; /** and what he did before that */ done: number; /** 1 with a crossbowman's shield on his back, 0 with it standing before him, and where it stood when he was last on his feet */ paved: number; stood: THREE.Matrix4; stands: boolean; /** how far the standard is out of its place on the back and in the hand, and where that has it, seen from the chest */ staff: number; held: THREE.Matrix4; /** 1 with shield and weapon slung on the back, 0 with both in hand, and between on the way */ slung: number; /** How far the shield is held out of the way of the own weapon. */ aside: number; /** How far each ankle, and then each knee, is kept out of a log. */ clear: Float32Array; /** What the hands are busy with, for how many seconds, and how both arms were turned in the last picture. */ task: number; busy: number; arms: Float32Array; /** How far the last shot had got when last drawn. */ shot: number; d: number; tick: number; x: number; z: number; pose: Float32Array; fresh: boolean; code: number;
  /** Recorded stride: where in it, the distance already walked, the eased speed, which recordings and how much of each, how much
      shows in the legs and how much above them. told: the painter reads the first of these from the recording, so they are not to be counted here. */ told?: boolean; phase: number; from: number; pace: number; shares: Float32Array; gait: number; high: number; striding: boolean; sway: number[];
  /** Where each boot stands, when and where the last picture was, which way the walk goes and how far the hips turn with it. yaw: where the recording faced, how far behind the body still is, and whether nothing held it. */ feet: [Foot, Foot]; seen: number; px: number; pz: number; vx: number; vz: number; turned: number; slip: number; short: number; yaw: number; lies: number; gives: number; /** how far each hand is held out with nothing to do beside a load */ spare: [number, number]; along: number; behind: number; /** how fast it is coming round, in radians a tick */ spin: number; /** how far the head is ahead of it, -1 to 1 */ leads: number; /** where a pikeman's pike was, see heft() */ ash?: number[]; /** a shield locked with others: how far, and where and how it is held */ shut: Float32Array; free: boolean; /** how they stood when last seen alive */ stance: Stance }
export const newWalk = (): Walk => ({ hews: 0, over: [new Float64Array(11), new Float64Array(11)], kicks: false, rocked: 0, rockedAt: NaN, goal: new Float32Array(N), drift: new Float32Array(N), meant: -1, stake: 0, owes: new Float32Array(N), owed: 99, rope: false, off: new THREE.Vector3(), offAt: NaN, rests: 99, did: -1, done: -1, staff: 0, held: new THREE.Matrix4(), slung: 0, paved: 0, stood: new THREE.Matrix4(), stands: false, aside: 0, task: 0, busy: 9, arms: new Float32Array(10), shot: 0, d: 0, tick: -1, x: 0, z: 0, pose: new Float32Array(N), fresh: true, code: -1, phase: 0, from: NaN, pace: 0, shares: newShares(), gait: 0, high: 0, striding: false, sway: [0, 0, 0, 0, 0],
  feet: [newFoot(), newFoot()], seen: 0, px: NaN, pz: 0, vx: 0, vz: 0, turned: 0, slip: 0, short: 1, yaw: 0, lies: 0, gives: 0, spare: [0, 0], along: 0, behind: 0, spin: 0, leads: 0, shut: new Float32Array(6), free: false, stance: newStance(N), clear: new Float32Array(12) });
/** How an arm that carries something hangs on the march: shoulder, elbow and out to the side. It still swings, but less than a free one. */
const CARRIED: Partial<Record<UnitKind | RaiderType, [number, number, number]>> = { footman: [.02, -.55, -.18], captain: [.02, -.55, -.18], shield: [-.02, -.86, -.17], guard: [-.35, -1.15, -.22], torch: [-.75, -1.15, -.2],
  mason: [-.05, -.62, -.16], crew: [-.05, -.62, -.16], archer: [-.14, -.68, .17], longbow: [-.14, -.68, .17], bowman: [-.14, -.68, .17], orcbow: [-.14, -.68, .2] };
const grip = (x: number, y: number, z: number, pitch: number, yaw = 0, roll = 0, r = 1, l = 1) => { J[GX] = x; J[GY] = y; J[GZ] = z; J[GP] = pitch; J[GW] = yaw; J[GO] = roll; J[GR] = r; J[GL] = l; }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
// Which slots the keys of a shot go to. A shield's slots are free on people who shoot: for a bow the pull and where the drawing hand is off
// the string, for a crossbow the hand laying the bolt, both hands on the string and the boot in the stirrup.
const BODY = [TY, HW, ST, TP, TR, HP, RH, RK, LH, LK, GX, GY, GZ, GP, GE], SHOTS = [...BODY, GB, SX, SYY, SZ, SR, GS, OZ], SPANS = [...BODY, GW, GO, GS, GB, SX, SYY, SZ];
/** Moves the hips over boots that stay where they are, by d along the way the hips face. They sink a little, or the far leg would not reach. */
export function sway(d: number) {
  const a = .41, b = .333, drop = .25 * Math.abs(d);
  for (let i = 0; i < 2; i++) {
    const H = i ? LH : RH, K = i ? LK : RK, back = a * Math.sin(J[H]) + b * Math.sin(J[H] + J[K]) + d, down = a * Math.cos(J[H]) + b * Math.cos(J[H] + J[K]) - drop;
    const k = Math.acos(clamp((back * back + down * down - a * a - b * b) / (2 * a * b), -1, 1));
    const hip = Math.atan2(back, down) - Math.atan2(b * Math.sin(k), a + b * Math.cos(k)); J[i ? LA : RA] += J[H] + J[K] - hip - k; J[H] = hip; J[K] = k; // the ankle gives what hip and knee took, and the sole lies as it did
  }
  J[OX] = Math.sin(J[ST]) * d; J[OZ] = Math.cos(J[ST]) * d;
}
/** Both soles flat, the hips round to the side and the face to the mark, with a breath and a little sway in the aim. */
function stand(p: number, time: number, seed: number) {
  const still = seg(p, .4, .46) * (1 - seg(p, .52, .55)), breath = Math.sin(time * 1.9 + seed * 20), own = seed * 37 % 1 - .5;
  // The weight wanders from leg to leg while the string is slack, and no two set their feet at the same angle.
  if (J[OZ]) { J[ST] += .3 * own; sway(J[OZ] + (.035 * Math.sin(time * 1.1 + seed * 53) + .05 * own) * (1 - still)); }
  J[RA] = -J[RH] - J[RK]; J[LA] = -J[LH] - J[LK];
  // Everybody breathes, and stands and holds his head a little in his own way.
  J[TP] += .02 * breath * (1 - .7 * still) + .1 * own * (1 - still); J[TR] += .012 * Math.sin(time * .8 + seed * 40) * (1 - still); J[HP] += .012 * breath - .08 * own; J[GY] += .006 * breath * (1 - still) + still * (.004 * breath + (.001 + .006 * seg(p, .44, .54)) * Math.sin(time * 41 + seed * 9)); J[GX] += still * .004 * Math.sin(time * 1.3 + seed * 31);
  J[HW] -= J[TY] * .96; J[TY] -= J[ST];
}
/** The people who lead with what is in their hands. The arms follow, see reach. */
/** Where along an axe or a club the right and the left hand are, from the point it is posed by. Near the butt, so that the head swings. */
export const HAFT = [-.16, .1] as const, PIKE_HAFT = [-.36, .24], /** and at a post, where the right one goes up it and down again */ AXE_HAFT = [-.16, .1], haft = (type: string) => type === 'pikeman' ? PIKE_HAFT : type === 'sapper' ? PICK_HAFT : type === 'troll' ? CLUB_HAFT : type === 'axeman' || type === 'orc' ? AXE_HAFT : HAFT;
/** In so many ticks a woodcutter gets from his walk into the stroke. */
const SETS = 30;
const usesShaft = (type: string) => type === 'pikeman' || type === 'sapper' || type === 'axeman' || type === 'orc' || type === 'troll';
/** 1 where the point of a long sword would come to stand in someone who lies there. */
export let shouldered = 0;
export const shoulderSword = (by: number) => { shouldered = by; };
function setGrip(type: string, code: number, p: number, gait: number, amp: number, time: number, seed: number) {
  const bob = J[HY] + Math.sin(time * 1.7 + seed * 20) * 0.006, st = Math.sin(gait) * amp;
  if (type === 'knight') {
    const g = Math.max(seg(amp, 0.08, 0.4), shouldered); // at rest the point stands on the ground, on the march the blade lies on the shoulder
    if (code === ANIM.move) { J[TP] += 0.02 - 0.05 * g; J[RZ] = -0.2; grip(mix(0, -.29, g), mix(1.174, 1.2, g) + bob * g, mix(0.34, 0.27, g) + st * 0.03 * g, mix(PI / 2, -2.62, g), 0.05 * g, 0, 1, 1 - g); J[LX] = mix(J[LX], -st * 0.5 - 0.1, g); J[HW] *= 0.8; }
    else if (code === ANIM.strike) {
      const up = seg(p, 0.02, 0.42) * (1 - seg(p, 0.46, 0.57)), hit = seg(p, 0.46, 0.57) * (1 - seg(p, 0.72, 0.98));
      J[TP] = 0.08 - 0.2 * up + 0.4 * hit; J[TY] = 0.1 - 0.5 * up + 0.5 * hit; J[HY] = -0.04 + 0.03 * up - 0.11 * hit; J[RH] = 0.25 + 0.2 * hit; J[RK] = 0.12; J[LH] = -0.35 - 0.35 * hit; J[LK] = 0.35 + 0.3 * hit; J[HP] = -0.02; J[HW] = 0;
      grip(-0.14 - 0.06 * up + 0.2 * hit, 1.16 + 0.48 * up - 0.16 * hit, 0.34 + 0.035 * up + 0.2 * hit, -0.95 - 0.72 * up + 1.5 * hit, -0.5 * up + 0.35 * hit, 0.5 * hit);
    } else if (code === ANIM.cower || code === ANIM.repair || code === ANIM.shield) grip(-.11, .98 + J[HY] * .5, .47, .59, -.2);
  } else if (type === 'crossbow') {
    if (code === ANIM.move) grip(-0.16 + st * 0.02, 1.06 + bob, 0.25, -0.5 - 0.1 * amp, 0.75);
    else if (code === ANIM.shoot) {
      aim.shoot(J, SPANS, p, aim.SPAN); stand(p, time, seed); J[GR] = J[GL] = 1;
    } else if (code !== ANIM.down) grip(-0.12, 0.92 + J[HY] * 0.6, 0.3, 0.3, 0.6);
  } else if (usesShaft(type)) {
    if (code === ANIM.move) {
      grip(-.045, 1.11 + bob, .34 + .025 * st, -.68 + .06 * st, .64);
    } else if (code === ANIM.strike) {
      const wind = seg(p, 0, .41) * (1 - seg(p, .42, .56));
      const chop = seg(p, .42, .56) * (1 - seg(p, .69, .99));
      grip(-.045 - .11 * wind, 1.11 + .48 * wind - .16 * chop, .34 + .15 * chop,
        -.68 - 1.41 * wind + 1.18 * chop, .64 - .52 * wind - .54 * chop);
    }
  } else if (LOOK[type as keyof typeof LOOK]?.bow) {
    if (code === ANIM.shoot) {
      aim.shoot(J, SHOTS, p, seated ? aim.RIDER : type === 'bowman' ? aim.BOWMAN : type === 'orcbow' ? aim.ORC : type === 'longbow' ? aim.LONGBOW : aim.ARCHER); stand(p, time, seed); J[GR] = J[GL] = 1;
      J[GP] -= PI / 2;
    }
  } else if (type === 'villager') {
    if (code === ANIM.water || code === ANIM.throw) {
      const pouring = code === ANIM.throw;
      const wind = pouring ? seg(p, 0, .28) * (1 - seg(p, .28, .46)) : 0;
      const pour = pouring ? seg(p, .27, .51) * (1 - seg(p, .59, .94)) : 0;
      J[TP] = .08 - .19 * wind + .32 * pour;
      J[TY] = -.18 * wind; J[HP] = .08 - .24 * pour;
      // Full, it hangs from straight arms against the thighs, and they lean back and give at the knees under it.
      const low = pouring ? 1 - seg(p, 0, .2) + seg(p, .85, 1) : 1;
      J[TP] -= .15 * low; J[HP] += .06 * low;
      if (!pouring) { J[RH] -= .17; J[LH] -= .2; J[RK] += .3; J[LK] += .34; }
      if (pouring) {
        J[HY] = -.05 - .07 * wind; J[RH] = .15 * pour; J[LH] = -.34;
        J[RK] = .22 + .4 * wind; J[LK] = .39 + .32 * wind;
      }
      grip(-.065 * wind, 1.04 - .09 * low + J[HY] + .32 * pour, .4 - .1 * low - .12 * wind + .18 * pour,
        -.12 * wind + 1.73 * pour, 0, .045 * st);

    } else if (code === ANIM.strike) {
      // Brace over the back foot. Both the diagonal cut and the overhead
      // blow reach chest height in front at the simulation's 55% hit tick.
      const high = seed * 31 % 1 < .5;
      const wind = seg(p, .025, .36) * (1 - seg(p, .39, .55));
      const hit = seg(p, .39, .55) * (1 - seg(p, .55, .73));
      const through = seg(p, .55, .73) * (1 - seg(p, .74, 1));
      const drive = hit + .8 * through;
      J[HY] = -.055 - .063 * wind - .077 * drive;
      J[RH] = -.15 - .31 * wind + .37 * drive; J[RK] = .4 + .53 * wind - .15 * drive;
      J[LH] = -.45 + .14 * wind - .35 * drive; J[LK] = .49 + .41 * drive;
      J[TP] = .08 - .17 * wind + .28 * drive;
      J[TY] = -.12 - (high ? .3 : .62) * wind + .29 * hit + .74 * through;
      J[TR] = -.09 * wind + .14 * through;
      J[HW] = -.74 * J[TY]; J[HP] = -.6 * J[TP];
      grip(-.08 - (high ? .11 : .26) * wind + .08 * hit + .35 * through,
        1.16 + (high ? .53 : .24) * wind - .04 * hit - .24 * through,
        .34 - .1 * wind + .17 * hit, -.56 - (high ? 1.46 : .14) * wind + .5 * hit + .98 * through,
        -.32 - (high ? .05 : 1.08) * wind + .32 * hit + 1.12 * through, high ? 0 : .68 * (wind + hit));
    } else if (code === ANIM.work) {
      const up = seg(p, 0.04, 0.46) * (1 - seg(p, 0.5, 0.6)), hit = seg(p, 0.5, 0.6) * (1 - seg(p, 0.7, 0.98));
      J[TP] = 0.28 - 0.36 * up + 0.22 * hit; J[TY] = 0.12 - 0.3 * up; J[HY] = -0.07 + 0.05 * up - 0.06 * hit; J[RH] = 0.2; J[RK] = 0.22; J[LH] = -0.42; J[LK] = 0.5; J[HP] = 0.1 + 0.12 * up; J[HW] = 0;
      grip(-0.05 - 0.07 * up, 0.96 + 0.5 * up - 0.14 * hit, 0.42 - 0.025 * up + 0.06 * hit, 0.42 - 2.12 * up + 0.42 * hit, -0.1 * up);
    } else if (code === ANIM.carry) { J[TP] = 0.2 + 0.04 * amp; J[HP] = 0.02; J[TR] = -0.13; J[RH] -= .2; J[LH] -= .14; J[RK] += .32; J[LK] += .26; J[LX] = -st * 0.55 - 0.1; J[LE] = -0.45; J[LZ] = 0.2; grip(-0.3, 1.55 + bob, .055, -.04 + st * .045, 0, 0, 1, 0); }
  }
}
// Turn to the tray, squat under the weight, draw it in, then step through.
// An obstructed throw returns the stone to its tray instead of dropping it.
function heave(p: number, lift: Lift, feet: THREE.Matrix4, scale: number) {
  const q = !lift.released && p > 0.56 ? 0.56 - (p - 0.56) * 0.42 / 0.36 : p;
  const scoop = seg(q, 0, 0.14) * (1 - seg(q, 0.16, 0.38));
  const load = seg(q, 0.13, 0.36) * (1 - seg(q, 0.4, 0.54));
  const push = seg(q, 0.42, 0.55) * (1 - seg(q, 0.61, 0.9));
  const follow = seg(q, 0.55, 0.67) * (1 - seg(q, 0.67, 0.95));
  T.copy(lift.source).applyMatrix4(INV.copy(feet).invert()).divideScalar(scale);
  const turn = lift.released ? 0 : Math.atan2(T.x, T.z) * scoop;
  const distance = hypot2(T.x, T.z), reach = clamp(distance, .46, .69);
  // Step to the selected stone on the far side of a tray. The simulation
  // root and the pose at release stay put.
  const step = scoop * (distance - reach) / Math.max(.001, distance) * scale;
  joint(R0, feet, T.x * step, 0, T.z * step, 0, turn, 0, scale);
  J[HY] = -0.39 * scoop - 0.12 * load - 0.095 * follow;
  J[TP] = 0.06 + 0.72 * scoop - 0.15 * load + 0.24 * push + 0.39 * follow;
  J[HP] = 0.28 * scoop - 0.13 * push;
  J[TY] = -0.12 * load + 0.09 * follow;
  J[RH] = -0.95 * scoop - 0.38 * load + 0.23 * push;
  J[LH] = J[RH] - 0.14 - 0.48 * push - 0.32 * follow;
  J[RK] = 1.98 * scoop + 0.78 * load + 0.12;
  J[LK] = J[RK] + 0.16 * push + 0.54 * follow;
  J[RX] = J[LX] = -0.38 - 1.23 * push - 0.61 * follow;
  J[RE] = J[LE] = -0.32 + 0.22 * push;
  J[RZ] = -0.16; J[LZ] = 0.16;
  const hands = seg(q, 0, 0.12) * (1 - seg(q, 0.56, 0.7));
  grip(0, mix(mix(1.05, clamp(T.y, 0.43, 0.75), scoop) + load * 0.18, RELEASE_Y, push),
    mix(mix(0.41, reach, scoop) - load * 0.08, RELEASE_Z, push), 0, 0, 0, hands, hands);
}

// The original takes travel through world space. Retarget in character space
// and advance by measured distance. Stance stays under the IK solver. A
// wounded gait replaces those steps downstream, including its shorter reach.
function sampleTrack(track: number[][], phase: number, loop: boolean) {
  const n = track.length, x = (loop ? n : n - 1) * clamp(phase, 0, 1);
  const i = Math.floor(x), a = track[i % n], b = track[(i + 1) % n];
  for (let j = 0; j < a.length; j++) take[j] = mix(a[j], b[j], x - i) * .001;
}
const take = new Float32Array(14);
function stridePose(type: string, phase: number, stance: number, weight: number, free: boolean, amp: number) {
  const civilian = type === 'villager' || type === 'crew' || type === 'mason';
  const heavy = hulk(type) || type === 'orc' || type === 'shield';
  const style = type === 'zombie' ? .36 : heavy ? .64 : civilian ? 1 : .87;
  const blend = weight * style, body = free ? blend : blend * .38;
  sampleTrack(civilian ? clips.villager : clips.knight, phase, true);
  J[TP] = mix(J[TP], take[0] + .07 * amp + (heavy ? .056 : 0), body);
  J[TY] = mix(J[TY], take[1] - .035, body);
  J[TR] += take[2] * body;
  J[HP] += (.037 - take[0]) * body;
  J[HY] += (take[3] - (civilian ? .579 : .547)) * blend;
  for (let i = 0; i < 2; i++) {
    const t = (phase + i * .5) % 1, k = 4 + i * 5;
    const swing = seg(t, stance, stance + .12) * (1 - seg(t, .87, 1));
    const hip = i ? LH : RH, knee = hip + 1;
    J[hip] = mix(J[hip], take[k+2], swing * blend * .64);
    J[knee] = mix(J[knee], take[k+3], swing * blend * .64);
    // Roll from heel to toe, leaving the ankle free during recovery.
    J[i ? LA : RA] = clamp(-J[hip]-J[knee] + .24 * seg(t,.33,stance), -.85,.58)
      * weight * (1 - swing) * (1 - seg(t, stance, stance+.1) + seg(t,.87,1));
    if (!free || usesShaft(type) || type === 'zombie' || type === 'ladder' ||
        (i ? LOOK[type as keyof typeof LOOK]?.shield || LOOK[type as keyof typeof LOOK]?.bow : type === 'guard' || type === 'torch')) continue;
    const arm = i ? LX : RX;
    J[arm] = mix(J[arm], take[k] - .055, blend);
    J[arm+2] = mix(J[arm+2], take[k+1], blend * (civilian ? .96 : .42));
  }
}

// Sample the torso and support leg of the active take. Keep the authored
// weapon path and solve the hands against it, especially through contact.
function actionPose(type: string, code: number, p: number) {
  const work = type === 'villager' && code === ANIM.work;
  if (!work && !(code === ANIM.strike && ['knight','captain','footman','axeman'].includes(type))) return;
  const weight = seg(p,0,.18) * (1-seg(p,.75,1)) * (1-.83*seg(p,.42,.54)*(1-seg(p,.57,.7)));
  sampleTrack(work ? clips.chop : clips.slash, p, false);
  J[TP] = mix(J[TP], clamp(take[0] - .15, -.21,.72), weight*.48);
  J[TR] += take[2]*weight*.41;
  J[TY] = mix(J[TY], clamp(take[1],-.7,.7), weight*.36);
  J[HP] -= take[0]*weight*.14;
  J[RH] = mix(J[RH], take[6], weight*.42);
  J[RK] = mix(J[RK], take[7], weight*.48);
  J[LH] = mix(J[LH], take[11], weight*.45);
  J[LK] = mix(J[LK], take[12], weight*.48);
}

/** Whoever is posed next sits on a horse. */
let seated = false, /** borne through the air, where a lean is no fall */ borne = false, /** in the mound of the dead, where they lie at any angle and nobody stands on anything */ mounded = false;
/** Whoever is posed next works at a bench. */
let busy = false;
/** A shot over the heads of others. It is not the arms that go up: he leans back from the hips over the rear leg, and bow, arrow and face go along. */
function raiseBow(prog: number) {
  const up = aim.laidBack(prog), a = .78 * up, back = .22 * up, sin = Math.sin(a), cos = Math.cos(a);
  // About the hand that draws, so that the nock stays at the cheek. His shoulders go back and a little down as he leans, and the bow with them, or his arm would not reach and the string come only half way.
  const y = J[GY] - 1.37, z = J[GZ];
  J[GY] = 1.37 + y * cos + z * sin - .01 * up; J[GZ] = z * cos - y * sin - 1.2 * Math.sin(back); J[GP] -= a;
  // His chest is turned away from the mark: to lean back from that is to lean to his right.
  J[TP] -= .2 * back; J[TR] += back; J[HP] -= .36 * a; J[OZ] += .05 * up;
}

function setPose(type: string, code: number, p: number, gait: number, stride: number, amp: number, time: number, seed: number, hurt: boolean, flop: number) {
  J.fill(0); footholds.length = plants.length = 0; const s = Math.sin(gait), c = Math.cos(gait), br = Math.sin(time * 1.7 + seed * 20), big = type === 'shield', two = usesShaft(type);
  J[RH] = -s * 0.62 * amp; J[LH] = s * 0.62 * amp; J[RK] = Math.max(0, c) * 0.95 * amp + 0.04; J[LK] = Math.max(0, -c) * 0.95 * amp + 0.04; J[HY] = -Math.abs(s) * 0.035 * amp; J[TP] = 0.04 + 0.13 * amp; J[TY] = s * 0.1 * amp; J[TR] = hurt ? 0.08 + s * 0.07 * amp : 0; J[HP] = -0.04 - 0.08 * amp; J[HW] = Math.sin(time * 0.6 + seed * 30) * 0.35 * (1 - amp);
  J[RX] = s * 0.45 * amp - 0.12; J[LX] = -s * 0.45 * amp - 0.12; J[RE] = -0.5 - 0.3 * amp + br * 0.03; J[LE] = -0.5 - 0.3 * amp; J[RZ] = -0.14; J[LZ] = 0.14;
  J[SX] = 0.4; J[SYY] = 0.255; J[SZ] = 0.35; J[SR] = 0.75; // shield at the side
  if (LOOK[type as keyof typeof LOOK]?.shield) { J[LX] = -0.55; J[LE] = -1.1; J[LZ] = 0.2; }
  if (big) { J[SX] = 0.25; J[SYY] = 0.26; J[SZ] = 0.56; J[SR] = 0.1; J[LX] = -0.8; J[LE] = -0.9; J[LZ] = -0.05; J[TP] += 0.08; }
  if (two) { J[RX] = -0.45 + s * 0.12 * amp; J[RE] = -1.15; J[RZ] = -0.05; J[LX] = -0.75; J[LE] = -0.9; J[LZ] = -0.35; J[WR] = 0.45; }
  if (type === 'guard') { J[RX] = -0.35; J[RE] = -1.15; J[RZ] = -0.22; J[WR] = -0.02; }
  if (LOOK[type as keyof typeof LOOK]?.bow) { J[LX] = -0.3 - s * 0.2 * amp; J[LE] = -0.7; J[WL] = 0.5; }
  if (type === 'torch') { J[RX] = -0.75 + s * 0.12 * amp; J[RE] = -1.15; J[RZ] = -0.2; J[WR] = 0.2 - J[TP]; }
  if (type === 'captain' || type === 'footman') { J[RX] -= 0.15; J[RE] = -0.95; J[WR] = -0.35; }
  if (code === ANIM.strike) {
    const up = seg(p, 0, 0.45) * (1 - seg(p, 0.48, 0.62)), hit = seg(p, 0.46, 0.6) * (1 - seg(p, 0.72, 1));
    if (type === 'guard') { J[TY] = 0.35 * up - 0.45 * hit; J[RX] = -0.5 + 0.9 * up - 1.0 * hit; J[RE] = -1.2 * (1 - hit); J[WR] = .15 + .87 * hit; J[TP] = 0.1 + 0.25 * hit; J[RH] = 0.35 * hit; J[LH] = -0.5 * hit; J[LK] = 0.4 * hit; }
    else if (type === 'torch') { J[RX] = -0.75 + 0.5 * up - 0.75 * hit; J[RE] = -1.15 - 0.5 * up + 0.95 * hit; J[WR] = 0.2 + 0.1 * up + 0.95 * hit; J[TP] = -0.06 * up + 0.4 * hit; J[TY] = -0.35 * up + 0.4 * hit; J[RH] = 0.4 * hit; J[LH] = -0.55 * hit; J[LK] = 0.6 * hit; J[HY] = -0.07 * hit; J[LX] = 0.3 * hit; }
    else { J[RX] = -0.7 - 2.0 * up - 0.35 * hit; J[RE] = -0.9 * up - 0.35; J[WR] = -0.4 * up + 0.65 * hit; J[TP] = -0.16 * up + 0.42 * hit; J[TY] = 0.3 * up - 0.25 * hit; J[RH] = 0.22; J[LH] = -0.32; J[LK] = 0.3; J[RK] = 0.15; J[HY] = -0.05 - 0.05 * hit; if (two) { J[LX] = J[RX] - 0.1; J[LE] = J[RE] - 0.1; J[LZ] = -0.42; J[RZ] = 0.1; } }
    // Load the rear leg before committing to a swing. Leave the contact
    // frame untouched so the blade still meets the opponent's guard.
    const load = seg(p, .01, .28) * (1 - seg(p, .3, .48));
    J[TP] -= .16 * load; J[TY] += .18 * load; J[HP] += .13 * load;
    J[RH] -= .32 * load; J[RK] += .5 * load;
  } else if (code === ANIM.climb) {
    const a = Math.sin(p * PI * 2), step = Math.sin((p - .09) * PI * 2);
    J[TP] = .14 + .06 * a * a; J[TR] = .08 * a; J[TY] = -.12 * a;
    J[RX] = -2.3 - a * .53; J[LX] = -2.3 + a * .53;
    J[RE] = -.57 + a * .44; J[LE] = -.57 - a * .44;
    J[RH] = -.8 + step * .61; J[LH] = -.8 - step * .61;
    J[RK] = 1.07 - step * .66; J[LK] = 1.07 + step * .66; J[HP] = -.4;
  } else if (code === ANIM.pull) {
    // Reach for the knot, plant a foot, then pull down with both hands.
    const grasp = seg(p, 0, .38), tug = seg(p, .42, .95);
    J[TP] = .28 * grasp - .37 * tug; J[HP] = -.22 + .53 * tug;
    J[HY] = -.13 * tug; J[RH] = .27; J[LH] = -.42; J[LK] = .41 + .28 * tug;
    J[RX] = J[LX] = -.6 - 1.03 * grasp + 1.13 * tug;
    J[RE] = J[LE] = -.76 + .43 * grasp - .71 * tug;
    J[RZ] = -.31; J[LZ] = .31;
  } else if (code === ANIM.push) {
    const drive = Math.sin(2 * PI * p);
    J[TP] = .49 + .065 * drive; J[HP] = -.38; J[HY] = -.07 - .02 * drive;
    J[RX] = J[LX] = -1.75 + .09 * drive; J[RE] = J[LE] = -.37 - .16 * drive;
    J[RZ] = -.1; J[LZ] = .1;
    if (amp < .2) { J[RH] = .36; J[LH] = -.5; J[LK] = .6 + .15 * drive; }
  }
  else if (code === ANIM.capture) { const a = Math.sin(time * 4.4 + seed * 9); J[RX] = -2.55 + a * 0.35; J[LX] = -2.3 + a * 0.35; J[RE] = -0.5 - a * 0.3; J[LE] = -0.7 - a * 0.3; J[RZ] = 0.12; J[LZ] = -0.12; J[TP] = 0.05 + a * 0.13; J[HY] = -0.05 - a * 0.04; J[RK] = J[LK] = 0.22 + a * 0.16; J[RH] = J[LH] = -0.12 - a * 0.08; J[HP] = -0.35; }
  else if (code === ANIM.carry) { J[RX] = -2.75; J[LX] = -2.75; J[RE] = J[LE] = -0.35; J[TP] = 0.08 + 0.05 * amp; J[HP] = 0.05; }
  else if (code === ANIM.repair) { const beat = (p * 2) % 1, h = seg(beat, .05, .59) * (1 - seg(beat, .62, .83)); J[HY] = -.36 + .04 * h; J[RH] = -0.1; J[RK] = 1.5; J[LH] = -1.45; J[LK] = 1.45; J[TP] = .38 - .21 * h; J[TY] = .16 * h; J[RX] = -.94 - h * .57; J[RE] = -.68 - h * .54; J[WR] = 1.68 - h * .31; J[RZ] = -.25; J[LX] = -1.05; J[LE] = -0.5; J[HP] = 0.1; }
  else if (code === ANIM.shield) { J[HY] = -0.2; J[RH] = -0.5; J[LH] = -0.85; J[RK] = 1.15; J[LK] = 1.05; J[TP] = 0.28; J[HP] = big ? 0.1 : -0.15; J[SX] = 0.02; J[SYY] = big ? 0.29 : 0.34; J[SZ] = big ? 0.57 : 0.48; J[SR] = 0; J[LX] = -1.2; J[LE] = -0.9; J[LZ] = -0.25; }
  else if (code === ANIM.crank) {
    const a = p * PI * 2, pull = Math.sin(a), side = Math.cos(a);
    J[TP] = .37 + pull * .12; J[TY] = .22 * side; J[TR] = -.08 * side;
    J[HY] = -.12 - pull * .045; J[HP] = -.15;
    J[RX] = -1.05 + side * .38; J[LX] = -1.05 - side * .38;
    J[RE] = -.6 + pull * .35; J[LE] = -.6 - pull * .35;
    J[RH] = .15; J[LH] = -.55; J[LK] = .55 + .18 * pull; J[RK] = .22 + .15 * pull;
  }
  else if (code === ANIM.cower) { // the first half of it is how far he is down; the battle always gives him all the way down
    const a = Math.sin(time * 21 + seed * 30) * 0.02, k = type === 'zombie' ? 1 : clamp(p * 2, 0, 1), to = (i: number, v: number) => { J[i] += (v - J[i]) * k; };
    to(HY, -0.4); to(RH, -1.35 + a); to(LH, -1.5); to(RK, 1.95); to(LK, 1.95); to(TP, 0.62 + a); to(HP, 0.45); to(RX, -2.5); to(LX, -2.5); to(RE, -1.75); to(LE, -1.75); to(RZ, 0.2); to(LZ, -0.2);
    // Behind cover between two shots: down on bent knees, the bow held low before him and his eyes on the wall.
    if (p > .55 && p < .8) { J[TP] = .34; J[TR] = 0; J[HP] = -.12; J[RX] = -.62; J[RE] = -1.05; J[RZ] = -.12; J[LX] = -.85; J[LE] = -.62; J[LZ] = .12; }
    // Keep a tucked shield in front of the bent knees and out of the helmet.
    if (LOOK[type as keyof typeof LOOK]?.shield) { to(SX, 0.2); to(SYY, big ? 0.63 : 0.47); to(SZ, 0.51); to(SR, 0.15); }
  }
  if (code === ANIM.move && amp < .25 && flop < .01) {
    const rest = 1 - seg(amp, 0, .25);
    const shift = Math.sin(time * .86 + seed * 17);
    J[TP] += .017 * br * rest;
    J[TR] += .026 * shift * rest;
    J[HP] -= .022 * br * rest;
    J[RK] += .08 * Math.max(0, shift) * rest;
    J[LK] += .08 * Math.max(0, -shift) * rest;
  }
  if (amp > 0 && (code === ANIM.move || code === ANIM.carry || code === ANIM.water || code === ANIM.push || code === ANIM.escort)) {
    // Tie the support foot to distance travelled. Shift the shoulders over it
    // before lifting the opposite heel. Spend longer on both feet under a load.
    const cycle = gait / (2 * PI) - 0.25, phase = cycle - Math.floor(cycle);
    const loaded = code !== ANIM.move, weight = seg(amp, .04, .45);
    const stance = loaded ? .56 : .51;
    J[HY] -= (loaded ? .038 : .027) * weight;
    J[TR] += .043 * Math.sin(2 * PI * phase) * weight;
    stepLeg(true, phase, stance, stride, loaded ? .085 : .12, weight);
    stepLeg(false, (phase + .5) % 1, stance, stride, loaded ? .085 : .12, weight);
    stridePose(type, phase, stance, weight, !loaded, amp);
  }
  if (type === 'crossbow') J[SX] = J[SYY] = J[SZ] = J[SR] = 0;
  else if (LOOK[type as keyof typeof LOOK]?.bow) { J[SX] = 0; J[SYY] = -.36; J[SZ] = .3; J[SR] = .15; }
  setGrip(type, code, p, gait, amp, time, seed); special(type, code, p, gait, amp, time, seed); burden.what = '';
  if (!OWN_BLOWS.has(type)) actionPose(type, code, p); if (flop < .01 && !busy) { folk(type, code, p, gait, amp, time, seed); if (act.cue === 'cheer') cheers(type, amp); }
  if (code === ANIM.sweep && type !== 'siegeGiant') {
    // Plant, load the back leg, then drive the club across chest height.
    // The blow lands at 55% of the recorded swing, as the near side of the club's head touches.
    const load = seg(p, 0, .4), cross = .5 * seg(p, .49, .58) + .5 * seg(p, .59, .71) /* held back until it goes, then all at once, checked in him for a moment, and through */, recover = seg(p, .82, 1), through = seg(p, .56, .74) * (1 - recover);
    const weight = load * (1 - recover), turn = (2 * cross - 1) * weight;
    const dip = seg(p, .43, .555) * (1 - seg(p, .65, .97)) /* it stays up where it is seen until the swing */;
    J[TY] = turn * (.84 + .36 * through); J[HW] = -turn * .65;
    J[TP] = .14 + .26 * dip; J[HP] = -.13 - .14 * dip;
    J[RH] = .11 - .32 * weight; J[RK] = .31 + .45 * weight;
    J[LH] = -.25 - .38 * dip; J[LK] = .27 + .47 * dip;
    grip(-.045 + .314 * turn, 1.11 + .12 * weight - .34 * dip + .18 * through, .34 + .19 * dip - (.13 + .1 * through) * Math.abs(turn),
      -.68 + .47 * weight + .68 * dip, .64 * (1 - weight) + turn * 1.45);
  }
  if (type !== 'zombie') carry(type, code, seed, amp, gait, time);
  if (code === ANIM.haul) {
    if (timberGrip.radius && timberGrip.upright) strainsAt(p); else pryTimber(p, type === 'siegeGiant' && club.on);
    if (type === 'siegeGiant' && club.on) shoulderClub(0, 0, time, seg(p, .04, .32) * (1 - seg(p, .72, 1)));
  }
  if (code === ANIM.escort) {
    // Steady the injured walker with one arm, keeping the other free for balance.
    J[RX] = -1.28; J[RE] = -.46; J[RZ] = -.14; J[TP] = .23; J[HP] = -.14; J[TY] = .21;
  } else if (code === ANIM.bandage || code === ANIM.patient) {
    const hold = dressing(p), tug = cinch(p);
    J[GR] = J[GL] = 0; // careHands supplies the two world-space targets.
    if (code === ANIM.bandage) {
      const wrap = Math.sin(4 * PI * seg(p, .18, .71));
      J[HY] = -.39 * hold + .035 * tug;
      J[RH] = -.16 * hold; J[RK] = 1.49 * hold; J[LH] = -1.19 * hold; J[LK] = 1.38 * hold;
      J[TP] = (.32 - .08 * wrap) * hold - .19 * tug; J[TY] = .16 * wrap + .23 * tug;
      J[HP] = .19 * hold; J[HW] = -.62 * J[TY];
    } else {
      J[HY] = -.19 * hold; J[RH] = -.59 * hold; J[RK] = 1.17 * hold;
      J[LH] = -.9 * hold; J[LK] = 1.1 * hold;
      J[TP] = .22 * hold - .09 * tug; J[HP] = .33 * hold - .38 * tug;
      J[TY] = .17 * hold; J[HW] = -.28 * hold; J[TR] = -.08 * tug;
    }
  } else if (type === 'villager' && code === ANIM.repair) {
    // Brace with the free arm and let the shoulder absorb each mallet strike.
    const beat = p * 2 % 1, tap = seg(beat, .63, .83) * (1 - seg(beat, .83, 1));
    J[TP] += .1 * tap; J[TY] -= .19 * tap; J[TR] = -.08 * tap;
    J[LX] = -1.13 + .14 * tap; J[LE] = -.34 - .24 * tap; J[LZ] = .25;
    J[HP] = .24 - .17 * tap; J[WR] += .19 * tap;
  }
  if (type === 'zombie') {
    if (code === ANIM.move || code === ANIM.strike) hunger(code === ANIM.strike ? p : -1, seed, time * 60, amp, s), carry(type, code, seed, amp, gait, time);
    else if (code === ANIM.cower && p < .8) heaped(p / .75, seed, time);
    else if (code === ANIM.climb) scales(p, seed);
  }
  if (flop > 0.01) { const f = flop, k = (i: number, v: number) => { J[i] += (v - J[i]) * f; }; k(HY, 0); k(TP, 0.1); k(TR, 0.12); k(RX, -0.5 - seed); k(LX, 0.2 - seed * 0.8); k(RZ, -0.95); k(LZ, 0.7); k(RE, -0.5); k(LE, -0.25); k(RH, -0.15); k(LH, 0.12 - seed * 0.4); k(RK, 0.5); k(LK, 0.25 + seed * 0.5); k(HP, 0.15); k(HW, 0.5); k(WR, 0.9); k(SX, 0.52); k(SYY, 0.2); k(SZ, 0.29); k(SR, 0.92); k(GR, 0); k(GL, 0); }
}
// The recorded capsule still drives translation, impact direction and bounce.
// Use independent joint timings for the buckle, the reach and the final rest.
// t is elapsed recording time, so pausing or seeking never advances a fall.
/** On the way down, or back up, nobody goes over like a plank: the seat drops, the knees fold, the chin comes down on the chest. Backwards the arms fly out and what he
    carries swings off his chest; forwards the hands go ahead to meet the ground. */
function tumble(up: number, tall: number, by: number, seed: number) {
  const back = seg(up, -.3, .3), one = seed < .5 ? 1 : 0;
  by *= seg(1 - tall, .1, .4) * seg(tall, -.1, .3);
  const k = (i: number, v: number, w = by) => { J[i] += (v - J[i]) * w; };
  k(HY, -.2); k(TP, mix(-.1, .5, back)); k(HP, mix(-.35, .45, back));
  k(RH, mix(-.3, -1.05 - .25 * one, back)); k(LH, mix(-.1, -1.3 + .25 * one, back)); k(RK, mix(.7, 1.25, back)); k(LK, mix(.45, 1.45, back));
  k(RX, mix(-1.7, .55, back)); k(LX, mix(-1.5, -.5, back)); k(RZ, mix(-.35, -.8, back)); k(LZ, mix(.35, 1.15, back)); k(RE, -.5); k(LE, -.4);
  k(SX, .74, by * back); k(SZ, .16, by * back); k(SR, .5, by * back);
}
/** Stunned and flat on the ground nobody holds himself up like a board: the head is down on the grass and rolls to one side, one knee is drawn up and falls outward, the other leg trails. */
function stunned(e: ArrayLike<number>, by: number, seed: number) {
  if (!by) return;
  const up = e[9] / hypot3(e[8], e[9], e[10]); tumble(up, e[5] / hypot3(e[4], e[5], e[6]), Math.min(1, by * 4), seed); by *= seg(Math.abs(up), .5, .9); if (!by) return;
  const k = (i: number, v: number) => { J[i] += (v - J[i]) * by; }, s = seed < .5 ? 1 : -1, back = up > 0;
  k(TP, back ? -.05 : .15); k(TR, .14 * s); k(HP, back ? -.3 : .5); k(HW, (back ? .6 : 1.2) * s);
  // face down there is grass under the knees: the legs trail flat, one a little drawn up
  k(s > 0 ? RH : LH, back ? -.6 : -.8); k(s > 0 ? RK : LK, back ? 1.1 : .9); k(s > 0 ? LH : RH, back ? .06 : -.2); k(s > 0 ? LK : RK, back ? .14 : .1);
}
const FOLDS = [HY, TP, HP, RH, LH, RK, LK];
/** Knocked over alive, before he lies: the knees give at the first lean and the hips sit down under him, the back rounds against the fall and a free arm goes out. */
function gives(e: ArrayLike<number>, w: Walk, ticks: number, seed: number, shield: boolean, /** nothing gives under him in the air */ stands: number) {
  if (borne || mounded) { w.gives = 0; return; } const had = w.gives, falls = 1 - seg(w.lies, .1, .7); // whoever lay already is on his way up again, and takes his time
  const K = hypot3(e[4], e[5], e[6]), tall = e[5] / K, back = seg(e[9] / K, -.25, .25), to = seg(1 - tall, mix(.02, .018, falls), mix(.3, .1, falls)) * seg(tall, .05, .45), by = stands * keeps() * (w.gives = w.fresh || ticks > 30 ? to : w.gives + clamp(to - w.gives, -ticks / 12, ticks / 8)); if (by <= 0) return; // tipped over at a stroke he still needs a moment to fold
  const s = seed < .5 ? 1 : -1, k = (i: number, v: number, w = by) => { J[i] += (v - J[i]) * w; };
  k(HY, mix(-.06, -.52 - .14 * falls * seg(1 - tall, .1, .5), Math.max(back, seg(Math.abs(e[1]) / K, .2, .6)))); k(TP, mix(.3, .5 + .25 * falls - .35 * falls * seg(1 - tall, .3, .8), back)); /* seat to the ground first, then the back */ k(HP, mix(-.3, .4, back)); k(TR, -e[1] / K); /* and over sideways it bends the other way */
  const lay = .45 * seg(1 - tall, .35, .75); k(RH, mix(-.12, lay - 1.42 - .1 * s, back)); k(LH, mix(-.05, lay - 1.32 + .1 * s, back)); k(RK, mix(.5, 2, back)); k(LK, mix(.25, 1.85, back)); // the legs go down as the back does
  if (!shield) { k(LX, mix(-1.3, -.95, back)); k(LZ, .85); k(LE, -.5); }
  k(RX, mix(-.6, -1, back)); k(RE, -.7);
  if (w.gives < had || w.fresh) { // on his way up again the hands leave the place they sank to bit by bit
    if (!w.fresh && w.pose[GR]) { J[GY] = mix(J[GY], w.pose[GY], by); J[GZ] = mix(J[GZ], w.pose[GZ], by); }
    return;
  }
  // the ground does not wait for him, and what he holds in front of him sinks with him instead of meeting his face
  const P = w.pose, sat = P[HY], bent = P[TP]; for (const i of FOLDS) P[i] += (J[i] - P[i]) * by * (1 - Math.exp(-ticks / 5)); if (P[GR]) { P[GY] = J[GY] = P[GY] + 3 * (P[HY] - sat); P[GZ] = J[GZ] = P[GZ] + .5 * Math.max(0, P[TP] - bent); }
}
/** Thrown through the air alive nobody is a board: hips and knees fold, first one leg and then the other, the arms beat about and the back rounds. Each does it at his own pace. */
export function flail(t: number, by: number, seed: number, /** how far up something has flung him, 0 to 1: then his legs trail after him and kick, he does not sit there */ far = 0) {
  const k = (i: number, v: number) => { J[i] += (v - J[i]) * by; }, w = t * (7 + 4 * seed) + seed * 40, s = Math.sin(w), c = Math.cos(w), up = hash(seed * 997, 3) < .5 ? 1 : -1;
  k(TP, .34 + .16 * s); k(TR, .22 * up); k(TY, .3 * c); k(HP, .3 - .25 * s); k(HW, -.4 * up);
  k(RH, -.75 - .55 * s); k(LH, -.55 + .6 * s); k(RK, 1.05 + .55 * c); k(LK, .95 - .6 * c);
  k(RX, -1 - .8 * c); k(LX, -1.1 + .8 * s); k(RZ, -.85 - .3 * s); k(LZ, .9 - .3 * c); k(RE, -.55 - .35 * s); k(LE, -.5 + .35 * c);
  if (far) { by *= far; const S = Math.sin(1.4 * w), C = Math.cos(1.4 * w); k(TP, .04 + .3 * S); k(RH, -.2 - .85 * S); k(LH, -.1 + .8 * S); k(RK, .7 + .6 * C); k(LK, .6 - .5 * C); k(RX, -1.2 - 1.1 * C); k(LX, -1.3 + 1.1 * S); }
}
/** The shock of a terrible blow on top of the collapse: arms thrown wide, legs kicking, for as long as they are held or in the air. */
function reel(f: Fate, tick: number, t: number, seed: number, squash: number, /** gone at once: nothing left to throw the arms with */ out = false, /** how far the front of it faces up, -1 to 1 */ up = 0, /** thrown over: his knees have given way in that fall already */ thrown = false) {
  const air = (f.landed !== undefined && tick < f.landed) || (f.flung && f.landed === undefined && t < 1), held = f.maul?.dog && tick < f.tick;
  const drops = air && !f.flung, edge = drops ? .3 + .7 * seg(t, .3, .7) : 1; // over an edge the arms only trail along at first: thrown up they would make a leap of it
  const a = drops ? seg(t, .25, .75) : Math.max(Math.exp(-t * 3.4), air || held ? 1 : f.landed === undefined ? 0 : Math.exp((f.landed - tick) / 9)) * seg(t, 0, .07) * (out ? .12 : 1), w = t * 19 + seed * 9;
  // the knees go first, and a last twitch comes when it is all over
  const buckle = f.maul || air || out || thrown ? 0 : Math.sin(PI * seg(t, 0, .42)), twitch = f.half ? 0 : Math.exp(-(((t - 1.05 - seed * .35) / .13) ** 2)) * Math.sin(t * 46);
  J[HY] -= .13 * buckle; { const has = f.flat ? 0 : 1 / 1.5, r = buckle * clamp(1 - J[RK] * has, 0, 1), l = buckle * clamp(1 - J[LK] * has, 0, 1); /* knees that are folded already fold no further */ J[RH] -= .62 * r; J[LH] -= .5 * l; J[RK] += 1.15 * r; J[LK] += .95 * l + .22 * twitch; } J[LH] -= .1 * twitch; J[RE] -= .3 * twitch;
  // thrown through the air they curl up and tumble. Whoever drops off a wall goes limp over the edge first
  const fly = air ? 1 : f.landed === undefined ? 0 : a, tuck = fly * (f.flung ? (out ? .3 : f.off ? .2 /* struck that hard he trails after his own hips */ : 1) * seg(t, .06, .4) : .6 * seg(t, .35, .8));
  // what hits him up there arches him before he goes
  if (drops) { const hit = seg(t, 0, .04) * (1 - seg(t, .12, .36)); /* on the very tick: chest thrown out, head snapped back, elbows flung */ J[TP] -= .85 * hit; J[HP] -= .7 * hit; J[RX] += 1.1 * hit; J[LX] += 1.1 * hit; J[RE] -= 1.2 * hit; J[LE] -= 1.2 * hit; }
  const wide = (1 - .55 * squash) * (1 - .5 * fly) * edge, limp = squash * seg(tick - f.tick, 0, 9);
  // held fast it does not hang there spread out: one arm beats at the beast, the other fends for balance
  const beat = held ? 1 : 0;
  const jolt = f.neck === undefined || tick < f.neck ? 0 : 1.7 * Math.sin((tick - f.neck) * .5) * Math.exp((f.neck - tick) / 9);
  // a weight on the head is felt before the neck goes: he sags under it at the first touch
  if (f.neck !== undefined && !f.flat && !f.flung && !drops && f.landed === undefined) { const dent = Math.sin(PI * seg(tick - f.tick, -1, 9)); J[HY] -= .08 * dent; J[TP] += .2 * dent; J[RK] += .3 * dent; J[LK] += .3 * dent; J[RH] -= .15 * dent; J[LH] -= .15 * dent; }
  J[HP] -= .42 * a; J[TP] -= .2 * a; J[TY] += a * .28 * Math.sin(w * .7) + .3 * jolt; J[TR] += a * .14 * Math.sin(w * .9) + .16 * jolt;
  J[RX] += a * (-1.25 + (.75 + .3 * beat) * Math.sin(w * (1 + .5 * beat)) - J[RX]); J[LX] += a * (-1.05 + .75 * Math.sin(w + 2.3) - J[LX]);
  J[RZ] += a * (-(beat ? .12 : .95) * wide + .3 * Math.cos(w) - J[RZ]); J[LZ] += a * ((beat ? .5 : .95) * wide + .3 * Math.cos(w + 1.4) - J[LZ]);
  J[RE] += a * (-.55 + .35 * Math.sin(w * 1.3) - J[RE]); J[LE] += a * (-.55 + .35 * Math.sin(w * 1.3 + 2) - J[LE]);
  J[TP] += .5 * tuck; J[HP] += .6 * tuck; J[TR] += .3 * tuck * (seed < .5 ? 1 : -1); J[RH] -= .95 * tuck; J[RK] += 1.35 * tuck; J[LH] -= .5 * tuck; J[LK] += 1 * tuck; J[RE] -= .5 * tuck; J[LE] -= .7 * tuck;
  const k = air ? .4 : .24; J[RH] += a * k * Math.sin(w * .9) - .3 * jolt; J[LH] -= a * k * Math.sin(w * .9 + .6); J[RK] += a * k * (1 + Math.cos(w)) * .8; J[LK] += a * k * (1 + Math.cos(w + 2)) * .8 + .4 * jolt;
  // jaws on the throat hold it up
  if (held && (f.maul!.part === 'head' || f.maul!.part === 'body')) { const by = seg(tick - f.maul!.from, 0, 8); J[TP] *= 1 - .9 * by; J[TR] *= 1 - .7 * by; J[TY] *= 1 - .6 * by; J[HP] *= 1 - .6 * by; }
  // one a club has sent up does not fly as one stiff thing: the legs kick past each other and the arm that is left wheels, until he strikes the ground
  if (f.flung && !f.hung && f.off !== 'head') { const fly = seg(t, .08, .2) * (f.landed === undefined ? 1 - seg(t, .6, .9) : 1 - seg(tick - f.landed, -6, 2)), q = Math.sin(t * 14 + seed * 6), p = Math.sin(t * 14 + seed * 6 + 2.2); if (fly > 0) { J[RH] += fly * .7 * q; J[LH] -= fly * .7 * q; J[RK] += fly * .5 * (1 + p); J[LK] += fly * .5 * (1 - p); J[RX] += fly * 1.4 * p; J[LX] -= fly * 1.4 * p; J[TR] += fly * .45 * p; J[HP] += fly * .5 * q; } }
  // whoever is pressed flat lies spread out, with nothing left to prop them up
  // a log takes the legs out from under them
  if ((f.slow ?? 0) > 3) { const swept = Math.sin(PI * seg(tick - f.tick, -1, 16)), way = Math.cos(f.yaw); J[RH] -= .75 * way * swept; J[LH] -= .6 * way * swept; J[TR] += .5 * Math.sin(f.yaw) * swept; J[RK] += .4 * swept; J[LK] += .3 * swept; }
  if (limp) sprawl(limp, f.tick);
  // a rock pins the chest: the knees stay bent and fall outwards, one further than the other (see fallen)
  if (limp && f.slow === ROCK) { const r = seed < .5; J[RH] = mix(J[RH], -.15, limp); J[LH] = mix(J[LH], -.15, limp); J[RK] = mix(J[RK], r ? 1.5 : .55, limp); J[LK] = mix(J[LK], r ? .55 : 1.5, limp); }
}
function fells(e: number[], f: Fate, tick: number, over: number, seed: number, lies: Parameters<typeof buckles>[4], roof?: Roof, K = 1, board = false, thrown = false) { if (roof) braces(roof, tick, K, seed, lies, board); else bearing(e, f, tick, over, seed); buckles(f, tick, over, seed, lies); planted(e, f); halfTurned(e, f, tick, seed); maimed(f, tick, e, thrown); flails(f, tick); folded(f, tick); strewn(e, f, tick); }
/** Nothing holds the limbs any more: they trail after the body. */
function sprawl(by: number, seed: number) { for (let i = 0; i < SPRAWL.length; i++) J[SPRAWL[i][0]] = mix(J[SPRAWL[i][0]], SPRAWL[i][1] * (.8 + .4 * hash(seed, i)), by); }
/** How far the upper half jumps off the lower as the blade goes through, so that the cut is seen at once. */
const PARTED = .16;
/** The upper half is off the legs in seven ticks, and from then on nothing holds it up: it falls as fast as anything does, whatever the battle still has of the body standing. */
function dropped(f: Fate, y: number, tick: number, K: number) {
  const t = tick - f.tick, u = clamp(t / 32, 0, 1), up = y + (f.driven ? .25 : .22) * u * (1 - u) + PARTED * ease((t + 1) / 9.8) * (1 - ease((t - 5) / 18)), g = f.at?.[1]; if (g === undefined || t < 3) return up;
  return Math.min(up, Math.max(g + .2 * K, g + .92 * K - 6.8 * ((t - 3) / 60) ** 2));
}
/** Legs with nothing on them stand for so long, in seconds, before the knees give. The half above them does not wait. */
const BALANCED = .13, buckled = (t: number) => ease((t - BALANCED) * 3);
function halfStands(P: Float32Array, was: Float32Array, t: number) { for (const i of [HY, RH, LH, RK, LK]) P[i] = mix(was[i], J[i], buckled(t)); }
/** Whoever a warg lets go of is on their knees already: this many seconds into the way down. */
const KNELT = .4;
/** How high a body lies that nothing weighs on. */
const LYING = .34;
const HEADLESS: Last = { part: 'head', how: 'cut', yaw: 0 };
const SPRAWL = [[HY, 0], [TP, 0], [TR, 0], [TY, .1], [HP, .05], [RX, -.2], [LX, .15], [RZ, -1.15], [LZ, 1.3], [RE, -.35], [LE, -.6], [RH, -.08], [LH, .06], [RK, .12], [LK, .3]];
function collapse(type: string, t: number, feet: THREE.Matrix4, seed: number) {
  const e = feet.elements, back = e[9], side = e[1], roll = seed < .5 ? -1 : 1;
  const age = t / (hulk(type) ? 1.27 : .91 + .17 * seed);
  const flat = 1 - seg(Math.abs(e[5]), .03, .71);
  const fold = seg(age, 0, .32) * (1 - flat), catchArm = seg(age, .06, .38) * (1 - flat);
  const settle = seg(age, .36, 1.15), recoil = Math.sin(PI * seg(age, 0, .26));
  const rest = Math.max(settle, flat), faceUp = seg(back, -.6, .55);
  J.fill(0);
  J[HY] = -(.14 + .055 * seed) * fold * fold;
  J[TP] = (.49 + back * .16) * fold - .18 * recoil + .045 * back * flat;
  J[TR] = roll * (.18 * fold - .09 * recoil) - .20 * side * flat;
  J[TY] = roll * (.23 * recoil - .32 * fold + .12 * flat);
  J[HP] = -.27 * recoil + .37 * seg(age, .12, .51) * (1 - flat) + .09 * back * flat;
  J[HW] = roll * (.28 * fold + (.41 + .32 * seed) * rest);
  for (const s of [-1, 1]) {
    const right = s < 0, lead = s === roll, lag = lead ? 0 : .06;
    const knee = seg(age, lag, .28 + lag) * (1 - flat);
    const kick = 1 - seg(age, .58 + lag, 1.31 + lag);
    const curl = (.08 + .23 * faceUp + (lead ? .45 : .16) * kick + .13 * seed) * flat;
    J[right ? RH : LH] = -(lead ? .83 : .53) * knee + (.02 - .66 * faceUp) * curl;
    J[right ? RK : LK] = .05 + (lead ? 1.65 : 1.46) * knee + curl;
    const lower = seg(age, .38 + lag, .98 + lag);
    J[right ? RX : LX] = -.21 - (lead ? .91 : .58) * catchArm + .25 * recoil + (.12 - .18 * seed) * lower;
    J[right ? RZ : LZ] = s * (.17 + (lead ? .68 : .43) * catchArm + (lead ? .74 : .39) * flat);
    J[right ? RE : LE] = -.79 + .53 * catchArm + (lead ? .48 : .16) * rest;
  }
  // A late shoulder roll and loose limbs absorb the impact. Rapier owns
  // the root, while landBoot and the palm constraints own floor contact.
  const catchWeight = seg(age, .11, .37) * (1 - seg(age, .42, .78));
  const bounce = Math.sin(PI * seg(age, .54, 1.03)) * flat;
  J[TY] += roll * (.32 * catchWeight - .16 * bounce);
  J[TR] += roll * (.22 * catchWeight - .12 * bounce);
  J[HP] += .21 * catchWeight - .16 * bounce;
  J[roll > 0 ? LE : RE] -= .53 * catchWeight;
  J[roll > 0 ? RX : LX] -= .58 * catchWeight + .23 * bounce;
  J[roll > 0 ? LK : RK] += .48 * catchWeight + .29 * bounce;
  J[roll > 0 ? LH : RH] -= .31 * catchWeight + .16 * bounce;
  J[WR] = -.38 + 1.26 * seg(age, .14, .69);
  J[WL] = .4 + .62 * rest;
  J[SX] = .32 + .19 * catchArm + .28 * flat;
  J[SYY] = .25 - .14 * fold;
  J[SZ] = (type === 'shield' ? .55 : .4) - .14 * flat;
  J[SR] = (type === 'shield' ? .1 : .59) + .22 * fold;
  return flat;
}

/** How many times faster than anybody else someone gives who has a rock come down on them: it does not wait for them to go limp. */
const under = (f: Fate | null | undefined) => f?.slow === ROCK && !f.burst && f.off !== 'head' ? 3 : 1;
/** Someone pressed flat has no room to stand a knee up: a bent leg lies out to the side, knee outwards and the foot back in. */
function fallen(upper: THREE.Matrix4, s: number, knee: number, by: number) {
  O.setFromMatrixPosition(upper); const out = s * by * clamp(knee / 1.5, 0, 1); upper.premultiply(M3.makeRotationY(.75 * out)).setPosition(O).multiply(M3.makeRotationY(1.45 * out));
}
// Rotate the entire leg at the hip so a lifted boot comes to rest as
// the body rolls onto its side. Keep the knee bend and both segment lengths.
const turned = new THREE.Quaternion();
function landBoot(upper: THREE.Matrix4, knee: number, floor: number, scale: number, weight: number, solid = 1, /** how far the sole is turned on the shin */ ankle = 0) {
  joint(M2, upper, 0, -.41, 0, knee);
  const e = M2.elements;
  const bottom = floor + .04 * (1 - .6 * seg(ankle, .9, 1.3)) /* a foot stretched out behind has no sole under it */ * scale + .09 * Math.abs(e[9] * Math.cos(ankle) - e[5] * Math.sin(ankle)) + .058 * Math.abs(e[1]);
  O.setFromMatrixPosition(upper);
  T.set(0, -.392, .045).applyMatrix4(M2).sub(O);
  const len = T.length(), y = Math.max(mix(T.y, bottom - O.y, solid), mix(T.y, bottom - O.y, weight));
  const lateral = hypot2(T.x, T.z);
  if (lateral < .001 || Math.abs(y) >= len) return;
  const k = Math.sqrt(len * len - y * y) / lateral;
  V1.set(T.x * k, y, T.z * k);
  // A leg folded so short that it cannot reach that height is not thrown round for it, and one that hardly can only a little.
  QW.setFromUnitVectors(T.normalize(), V1.normalize()); turned.identity().slerp(QW, seg(1 - Math.abs(y) / len, 0, .3));
  upper.premultiply(M3.makeRotationFromQuaternion(turned)).setPosition(O);
}

// Opposite feet take alternate rungs. During the support part of each
// step the boot stays over one fixed point in ladder space, even on rewind.
function balance(span: Crossing, scale: number, seed: number) {
  const pitch = span.length / LADDER_RUNGS, stance = .57;
  const cycle = (span.distance / pitch - .5) / 2 + stance / 2;
  const phase = cycle - Math.floor(cycle);
  const load = Math.cos((phase - stance / 2) * 2 * PI);
  const turn = Math.sin((phase - stance / 2) * 2 * PI);
  const sway = Math.sin(3.7 * span.distance + seed * 31);
  J[TP] = .21 + .04 * turn * turn;
  J[TY] = -.12 * turn;
  J[TR] = .086 * load + .026 * sway;
  J[HP] = .21 + .048 * Math.sin(phase * 4 * PI);
  J[HW] = .055 * sway;
  J[RX] = -.28 + .34 * turn; J[LX] = -.22 - .34 * turn;
  J[RZ] = -1.02 + .15 * load + .11 * sway;
  J[LZ] =  1.02 + .15 * load - .11 * sway;
  J[RE] = -.35 - .12 * turn; J[LE] = -.35 + .12 * turn;
  J[RY] = J[LY] = J[GR] = J[GL] = 0;
  J[WR] = .19; J[WL] = .04;
  J[SX] = .64 + .035 * sway; J[SYY] = .28 + .072 * load;
  J[SZ] = .24 + .055 * turn; J[SR] = 1.18 - .12 * turn;
  const down = .69 - .025 * turn * turn;
  for (let side = 0; side < 2; side++) {
    const t = (phase + .5 * side) % 1, swing = clamp((t - stance) / (1 - stance), 0, 1);
    const lift = Math.sin(PI * swing);
    const z = (stance / 2 - t + ease(swing)) * 2 * pitch / scale - .035;
    // Match the knee and ankle pivots in the textured rig. Keep the sole
    // level under load, roll through toe-off, then clear the next rung.
    const y = down - .114 * lift;
    const knee = Math.acos(clamp((y*y + z*z - .41**2 - .333**2) / (2 * .41 * .333), -1, 1));
    const hip = -Math.atan2(z, y) - Math.atan2(.333 * Math.sin(knee), .41 + .333 * Math.cos(knee));
    J[side ? LH : RH] = hip;
    J[side ? LK : RK] = knee;
    J[side ? LA : RA] = -hip - knee + lift * (.16 - .25 * swing);
  }
}

const tugGrip = new THREE.Matrix4(), toBoot = new THREE.Matrix4();
/** Whether it is one in plate that climbs, who moves one hand or foot at a time. */
let laden = false;
function gripStep(a: Ascent, right: boolean) {
  const pitch = a.length / LADDER_RUNGS;
  return clamp(a.grip + (laden ? heavyRung(a.grip, pitch, right, true) : rungOffset(a.grip, pitch, right)), pitch / 2, a.length - pitch / 2) - a.grip;
}
/** How far from the middle of the ladder a hand is: on a rung, or on the pole beside the way in. */
function gripWide(a: Ascent, right: boolean) {
  if (!a.poles) return .165; const y = a.grip + gripStep(a, right) - a.poles.from; return mix(.165, a.poles.x + a.poles.spread * Math.max(0, y), seg(y, -.16, .02));
}

/** A hand on its way from the ladder in GM to the edge of the wall in T. */
function fromRung(over: OverPose, a: Ascent, right: boolean, scale: number) {
  const k = right ? over.handR : over.handL; if (k === 1) return;
  T.lerp(V1.set(right ? -.165 : .165, gripStep(a, right), 0).applyMatrix4(GM), 1 - k); T.y += .09 * scale * Math.sin(PI * k);
}

/** Shield and weapon go to the back and come off it in the hands, at the pace of an arm. In the last part the hand alone has the longest way: slow is how fast that goes. */
function sling(w: Walk, goal: number, ticks: number, slow: number) {
  for (; ticks > 0 && w.slung !== goal; ticks--) { const by = Math.min(1, ticks) * (w.slung > FOUND ? slow : 1); w.slung = clamp(goal, w.slung - by / 34, w.slung + by / 28); }
}
/** Slung further than this the shield lies on the back and the hand is on its way to it. Below that the hand has it, and pulls it round. */
const FOUND = .72;
/** Hauling a ladder down over a wall he sits back into it with bent knees. Set before the pose is taken from J. */
function strains(g: number) { J[HY] -= .2 * g; J[TP] -= .42 * g; J[RH] -= .42 * g; J[LH] -= .15 * g; J[RK] += .7 * g; J[LK] += .5 * g; }
/** While a man takes hold of a ladder, the shield is as far round on to his back as the ladder's own count has it, which a jump or a rewind finds again. */
function bearsDown(w: Walk, hold: Hold) {
  if (hold.taken < SLING && w.slung < 1) w.slung = hold.taken / SLING;
}
/** Where shield and weapon belong just now: on the back of whoever rides with a spear or needs both hands. */
function slings(w: Walk, L: Look, ride: Astride | undefined, over: OverPose | undefined, flop: number, code: number, stowed: boolean, ticks: number, hold?: Hold) {
  if (code === ANIM.crawl) ticks = Math.min(ticks, downFor()) * (L.right === 'sword' ? 1.8 : 1.25); // his hands must be free before they come to the ground. Over the shoulder is the longer way
  sling(w, ride?.spear ? 1 : ride?.lance ? 1 - swordOut(ride.lance) : over ? 1 - over.armed : flop > .01 && L.banner ? w.slung : +(stowed || !!L.banner && code === ANIM.move && !act.armed), ride ? 99 : ticks, over ? 1 : .6);
  if (hold) bearsDown(w, hold);
}
/** Where the shield is: before the body or, slung, on the back. Between them it goes round by the left side, never through the ribs. */
function boardAt(w: Walk, P: Float32Array, tower: boolean, walks: boolean, raise: number, lock: Lock | null, swung: number, secs: number, anew: boolean) {
  const slung = w.slung, back = tower ? -.38 : -.28; if (slung === 1) { joint(SH, PV, .12, tower ? .16 : .26, back, 0, PI); return; }
  // Tip the lower rim away from the advancing boot. Limit the tilt near the helmet as the bearer leans forward to strike or block.
  const tilt = walks ? Math.min(.46, P[TP] + .16) : Math.min(.32, P[TP] + .07);
  // The board rides on the ribs and gives a little with the arm that carries it.
  const tip = raise === ANIM.roof && !lock ? -PI / 6 : tower ? -tilt : 0;
  const give = raise ? .3 * swung : swung, z = P[SZ] - .07 * give, pitch = tip + .1 * give, roll = P[SR] + .16 * give;
  if (!slung) { joint(SH, PV, P[SX], P[SYY], z, pitch, roll); shut(w, lock, secs, anew); return; }
  const k = seg(slung, 0, FOUND), a = mix(Math.atan2(P[SX], z), Math.atan2(.12, back), k), far = mix(hypot2(P[SX], z), hypot2(.12, back), k);
  joint(SH, PV, far * Math.sin(a), mix(P[SYY], tower ? .16 : .26, k), far * Math.cos(a), pitch * (1 - k), mix(roll, PI, k));
}
/** A hand as an arm turned and bent like that has it, seen from the chest. */
function handOf(upper: THREE.Matrix4, bend: number) { return V1.set(0, -FA, 0).applyMatrix4(joint(M2, upper, 0, -UA, 0, bend)).applyMatrix4(INV.copy(PV).invert()); }
/** The arm with nothing to carry is held out from the side against the weight on the other shoulder. How much of the recorded swing it keeps. */
function offLoad(upper: THREE.Matrix4, chest: THREE.Matrix4, s: number, shoulder: number, free: number) { joint(M2, chest, s * shoulder, .48, 0, -.12, 0, s * 1.05); turnArm(upper, free, M2); return 1 - .2 * free; }
/** How far that is by now. It does not sink all at once when the load goes. */
function idle(w: Walk, side: number, grasp: Hold | undefined, ticks: number) { return w.spare[side] = Math.max(grasp ? grasp.spare(side) : 0, w.spare[side] - ticks / 12); }
/** Puts T where the left hand holds the shield. On the back it is taken by the rim over the shoulder, and the hand slips down to the grip as it comes round. */
function onBoard(upper: THREE.Matrix4, bend: number, slung: number, depth: number) {
  const back = seg(slung, .3, FOUND), u = seg(slung, FOUND, 1); T.set(-.22 * back, .16 * back, -depth * (1 - back)).applyMatrix4(SH).applyMatrix4(INV.copy(PV).invert()); if (!u) return;
  T.lerp(handOf(upper, bend), u); const up = Math.sin(PI * u); T.x += .2 * up;
}
const STONE = new THREE.Matrix4(), STAFF = new THREE.Matrix4(), OVERHEAD = new THREE.Quaternion(), CHEST = new THREE.Matrix4(), drawn = new THREE.Quaternion();
const POLE = new THREE.Matrix4();
/** The banner on the back of whoever is on the ground lies there under him, and its point never goes into the earth. */
function laidPole(floor: number, K: number, lies: number) {
  if (lies <= 0) return PV; const e = PV.elements, up = hypot3(e[4], e[5], e[6]), low = floor + .02 * K;
  T.set(0, .1, -.2).applyMatrix4(PV); lies *= 1 - seg(T.y - floor, .8 * K, 1.3 * K); if (lies <= 0) return PV;
  const by = lies * (1 - seg(Math.abs(e[5]) / up, .1, .7)), tip = V1.set(0, 2.28, -.2).applyMatrix4(PV), foot = T.y; tip.y += (Math.max(tip.y, low) - tip.y) * lies; tip.y += (low - tip.y) * by; T.y += (Math.max(low, foot + (low - foot) * by) - T.y) * lies;
  B2.subVectors(tip, T).normalize(); B3.setFromMatrixColumn(PV, 2); B1.crossVectors(B2, B3).normalize(); B3.crossVectors(B1, B2);
  POLE.makeBasis(B1, B2, B3).scale(SV.setScalar(up)); return POLE.setPosition(T.x - up * (.1 * B2.x - .2 * B3.x), T.y - up * (.1 * B2.y - .2 * B3.y), T.z - up * (.1 * B2.z - .2 * B3.z));
}
/** The sword in its sheath at the left hip, drawn a stretch out of it. */
const atHip = (out: THREE.Matrix4, bare = 0) => joint(out, PV, .2, .1 + .5 * bare, .1 + .34 * bare, 2.17, -.1, 0);
/** The empty sheath of the dead comes to lie along the leg as they go over: hung the way it is on the living it would stand up out of whoever lies on his face. */
function fallenSheath(out: THREE.Matrix4, K: number, since: number, fate?: Fate) {
  const over = 1 - seg(PV.elements[5] / K, .1, .9), e = joint(out, PV, .2, .1, .1 - .08 * over, 2.17 - .6 * over, -.1, 0).elements, l = LEFT.elements, p = PV.elements, by = fate?.flat ? .16 : fate?.stones || fate?.bleeds /* he falls over it (shorn.ts) */ ? .08 : 0; if (!by) return out;
  // head over heels or pressed flat it goes beside the leg, a little outwards, wherever that is by now, but never held up in the air on the side that is uppermost
  V1.set(e[8], e[9], e[10]).normalize();
  V2.set(CALF.x - l[12] + by * p[0], CALF.y - l[13] + by * Math.min(p[1], 0), CALF.z - l[14] + by * p[2]).normalize(); V2.lerp(V1, 1 - ease(since / 14)).normalize(); T.setFromMatrixPosition(out);
  return out.premultiply(M2.makeRotationFromQuaternion(drawn.setFromUnitVectors(V1, V2))).setPosition(T);
}
/** The left thigh of whoever is being drawn, and the middle of the shin. */
const LEFT = new THREE.Matrix4(), CALF = new THREE.Vector3();
/** The empty sheath. Of a man on his knees it swings up at the hip rather than into the ground under him. */
function sheath(out: THREE.Matrix4, K: number, dead = 0, fate?: Fate, /** the feet of whoever falls head first are far above the ground */ floor = Infinity) {
  if (!dead && fate?.bleeds) dead = 14 * (1 - seg(PV.elements[5] / K, .1, .9)); /* headsman.ts has him go down: as far as he is over */ if (dead > 0) fallenSheath(out, K, dead, fate); else atHip(out); const e = out.elements, dip = (floor < Infinity ? floor : R0.elements[13]) + .03 * K - (e[13] + .72 * e[9]); if (dip <= 0) return out;
  V1.set(e[8], e[9], e[10]).normalize(); V2.copy(V1); V2.y = clamp(V1.y + dip / (.72 * K), -1, .95); const flat = hypot2(V1.x, V1.z) || 1, k = Math.sqrt(1 - V2.y * V2.y) / flat; V2.x *= k; V2.z *= k;
  T.setFromMatrixPosition(out); out.premultiply(M2.makeRotationFromQuaternion(drawn.setFromUnitVectors(V1, V2))); return out.setPosition(T);
}
/** The standard, on its way from the back into the hand or from there to the back. */
function standard(w: Walk) {
  const u = ease(w.staff); if (!u) return PV;
  PV.decompose(O, boardQ, SV); STAFF.multiplyMatrices(PV, w.held).decompose(T, boardTurn, V1); return STAFF.compose(O.lerp(T, u), boardQ.slerp(boardTurn, u), SV);
}
/** What somebody has in hand, slung on the back out of the way, a sword at the hip. Coming off it, it goes with the hand that has hold of it and turns on the way. */
function onBack(out: THREE.Matrix4, type: string, L: { right?: string; shield?: string; banner?: unknown }, slung: number, hand: THREE.Matrix4) {
  if (L.right === 'sword') {
    const a = 1 - slung; atHip(out, seg(a, .34, .62)); if (a <= .55) return out;
    // Clear of the sheath the point comes round by the front.
    out.decompose(O, boardQ, SV); hand.decompose(T, boardTurn, V1); const u = seg(a, .55, .98); OVERHEAD.setFromRotationMatrix(CHEST.extractRotation(PV)).multiply(drawn.set(.2, 0, 0, .98));
    drawn.copy(OVERHEAD); boardQ.slerp(OVERHEAD, u).slerp(drawn.slerp(boardTurn, u), u); return out.compose(O.lerp(T, seg(a, .55, .7)), boardQ, SV);
  }
  if (L.shield) joint(out, PV, -.29, .45, -.21, L.right === 'spear' ? -1.48 : 1.68);
  else if (L.banner) joint(out, PV, -.215, .13, .02, 1.95);
  else if (type === 'crossbow') joint(out, PV, -.12, .48, -.23, 1.05, PI / 2, PI / 2);
  else if (type === 'torch') joint(out, PV, -.22, .28, -.185, -1.24, -PI / 2);
  else joint(out, PV, -.12, .48, -.215, 1.05, PI / 2, .5);
  if (slung < 1) { out.decompose(O, boardQ, SV); hand.decompose(T, boardTurn, V1);
    // By way of straight up over the shoulder. The straight way round is now one way and now the other as the hand turns, and it would jump.
    const u = seg(1 - slung, .38, .95); OVERHEAD.setFromRotationMatrix(CHEST.extractRotation(PV)).multiply(drawn.set(-.34, 0, 0, .94));
    drawn.copy(OVERHEAD); boardQ.slerp(OVERHEAD, u).slerp(drawn.slerp(boardTurn, u), u);
    out.compose(O.lerp(T, seg(1 - slung, .3, .45)), boardQ, SV);
  }
  return out;
}
/** Brings the weapon in GM to the right hand, which holds it so far along the shaft. An axe slides through the fist to there as he comes on guard, and not all at once when he is. */
function inFist(at: number, K: number) { T.setFromMatrixColumn(GM, 2).normalize().multiplyScalar(at * K); GM.setPosition(O.setFromMatrixPosition(HR).sub(T)); }
/** Where along the shaft the right hand has it. As it comes off the back it is held where he took it, since it still turns in the fist, and slides to its place at the end. A troll has its club by the end all along: its blows are measured by that. */
function onHaft(type: string, slung: number) { return type === 'troll' ? 0 : haft(type)[0] * (1 - seg(slung, 0, .25)); }
/** Turns the weapon in GM from the way it hangs in the fist to where the pose has it. The dying by way of straight ahead: the straight way round is now one way and now the other, and it would jump. */
function comeRound(u: number, alive: boolean) {
  GM.decompose(O, boardTurn, SV); HR.decompose(T, boardQ, V1); if (alive) { GM.compose(O, boardQ.slerp(boardTurn, u), SV); return; } OVERHEAD.setFromRotationMatrix(CHEST.extractRotation(PV)); drawn.copy(OVERHEAD);
  GM.compose(O, boardQ.slerp(OVERHEAD, u).slerp(drawn.slerp(boardTurn, u), u), SV);
}
/** Reaches for T, but the elbow comes round to where that wants it, `by`, instead of swapping sides the moment the reaching starts. */
function comeTo(upper: THREE.Matrix4, s: number, shoulder: number, by: number, was: number, grounded = 0, high = 0) {
  if (by < 1) HUNG.copy(upper); const bend = reach(upper, PV, s, T, shoulder, grounded, high); if (by >= 1) return bend;
  SOLVED.extractRotation(upper); turnArm(upper.copy(HUNG), by, SOLVED); return mix(was, bend, by);
}
/** The hand of somebody who sinks down comes to the ground and stays on it instead of going in. */
function offFloor(upper: THREE.Matrix4, s: number, shoulder: number, bend: number, floor: number, K: number) {
  T.set(0, -FA, 0).applyMatrix4(joint(M2, upper, 0, -UA, 0, bend)); const deep = floor + .07 * K - T.y; if (deep <= 0) return bend;
  T.y += deep; T.applyMatrix4(INV.copy(PV).invert()); return comeTo(upper, s, shoulder, Math.min(1, deep / (.05 * K)), bend, 1);
}
const ARM_LAIN = new THREE.Matrix4(), HUNG = new THREE.Matrix4(), SOLVED = new THREE.Matrix4();
/** An arm that lies on the ground, ARM_LAIN, stays there. It gets there as the last stride fades, and not at once when that has gone. */
function stays(upper: THREE.Matrix4, lain: number, bend: number, yet: number) { SOLVED.extractRotation(upper); turnArm(upper.copy(ARM_LAIN), yet, SOLVED); return mix(lain, bend, yet); }
/** The right hand goes back over the shoulder or across to the hip to the hilt, and from there to where the arm has it. */
function toHilt(upper: THREE.Matrix4, bend: number, type: string, L: Parameters<typeof onBack>[2], slung: number, shoulder: number) {
  const a = 1 - slung, hip = L.right === 'sword', k = seg(a, 0, .32) * (1 - (hip ? seg(a, .6, 1) : seg(a, .38, .95))); if (!k) return bend;
  H1.setFromMatrixPosition(hip ? atHip(M3, seg(a, .34, .62)) : onBack(M3, type, L, 1, HR)); const from = handOf(upper, bend); T.copy(H1).applyMatrix4(INV); T.lerpVectors(from, T, k);
  // Out beside the hip on the way there and back, not through it. Over the shoulder it goes a little up and out with the elbow to the side: close by the joint the elbow would not know which side to be on, and swap.
  if (hip) T.z += .16 * Math.sin(PI * k); else { T.x -= .14 * Math.sin(PI * k); T.y += .15 * Math.sin(PI * k); } return comeTo(upper, -1, shoulder, seg(k, 0, .3), bend, 0, hip ? 0 : .7);
}

function plantBoots(a: Ascent, feet: THREE.Matrix4, scale: number) {
  const pitch = a.length / LADDER_RUNGS;
  toBoot.copy(feet).invert().multiply(a.frame);
  // Pitch the shoulders into a sloping ladder, especially near the lip.
  J[TP] += .38 * Math.abs(toBoot.elements[6]);
  // Near the top he looks up at what he has to get over.
  J[HP] -= .17 + .3 * seg(a.distance / a.length, .3, .6);
  const distance = a.distance + .21 * scale;
  for (const left of [false, true]) {
    const target = clamp(distance + (laden ? heavyRung(distance, pitch, left, false) : rungOffset(distance, pitch, left)), pitch / 2, a.poles?.top ?? a.length - pitch / 2);
    V1.set(0, target - a.length / 2, 0).applyMatrix4(toBoot);
    const y = HIP - V1.y / scale - .09, z = V1.z / scale - .11;
    const knee = Math.acos(clamp((y*y + z*z - .41**2 - .333**2) / (2 * .41 * .333), -.83, .99));
    const hip = -Math.atan2(z, y) - Math.atan2(.333 * Math.sin(knee), .41 + .333 * Math.cos(knee));
    const weight = 1 - seg(Math.abs(target - distance), laden ? .32 : .22, laden ? .52 : .46);
    const h = left ? LH : RH, k = left ? LK : RK;
    J[h] = mix(J[h], hip, weight); J[k] = mix(J[k], knee, weight);
    J[left ? LA : RA] = (-hip - knee) * weight;
  }
  // The straighter leg is the one that carries him: his weight hangs over it while the other boot goes up.
  const over = clamp(J[RK] - J[LK], -1, 1);
  J[TR] = -.13 * over; J[TY] = .1 * over;
}

function bootReach(hip: number, knee: number) {
  const pitch = hip + knee, toe = Math.sin(pitch);
  // Lowest point of the bevelled boot under the two leg segments.
  return .41 * Math.cos(hip) + .392 * Math.cos(pitch) + .045 * toe + .097 * Math.abs(toe) + .028;
}

// During stance the support foot moves back at walking speed.
function stepLeg(right: boolean, phase: number, stance: number, stride: number, lift: number, weight: number) {
  const swing = clamp((phase - stance) / (1 - stance), 0, 1);
  const z = stride * (stance * 0.5 - phase + ease(swing));
  const down = HIP + J[HY] - 0.04 - lift * Math.sin(PI * swing);
  // Solve the two 41 cm leg segments, allowing room for the toe as the shin tips.
  const bend = Math.acos(clamp(hypot2(z, down) / 0.82, 0, 1));
  const toe = Math.max(0, Math.sin(bend - Math.atan2(z, down))) * 0.11;
  const height = down - toe, half = Math.acos(clamp(hypot2(z, height) / 0.82, 0, 1));
  const hip = right ? RH : LH, knee = right ? RK : LK;
  J[hip] = mix(J[hip], -Math.atan2(z, height) - half, weight);
  J[knee] = mix(J[knee], 2 * half, weight);
}

// The capsule already follows the recorded arc. Draw the leading knee
// first, then fold the trailing leg and reach down to absorb the landing.
function vaultPose(p: number) {
  const tuck=seg(p,0,.23)*(1-seg(p,.73,1));
  const land=seg(p,.76,.95)*(1-seg(p,.95,1));
  const lead=seg(p,.02,.23)*(1-seg(p,.55,.89));
  const trail=seg(p,.14,.42)*(1-seg(p,.76,1));
  J[HY]=-.15*tuck-.08*land;
  J[TP]=.12+.50*tuck+.28*land;
  J[HP]=-.19*tuck;
  J[TR]=.15*tuck;
  J[TY]=-.24*lead+.23*trail;
  J[RH]=-.18-1.68*lead-.44*land;
  J[RK]=.27+1.63*lead+.58*land;
  J[LH]=.09-.95*trail-.38*land;
  J[LK]=.24+1.91*trail+.61*land;
  J[RA]=.2*lead; J[LA]=-.48*trail;
  J[RX]+=.72*tuck; J[RZ]-=.41*tuck;
  J[SYY]+=.19*tuck; J[SX]+=.1*tuck;
  J[GY]-=.1*tuck;
}

// Fold at hips and knees together to keep the helmet clear. On low
// track, alternate the planted foot in the gaps between the three rails.
function negotiateRail(rail: RailPose, scale: number, distance: number, moving: boolean) {
  const {duck, weight, height, phase, spacing} = rail;
  const fold = duck ? clamp((2.1-height/scale)*1.35,.18,1) : 0;
  const stride = duck ? .86 : clamp(2*spacing/scale,.72,1.34);
  const cycle = duck || rail.transverse < .4 ? (moving ? distance/(stride*scale) % 1 : 0) : phase;
  const lift = duck ? .065 : Math.min(.56, height/scale+.13);
  const hy = J[HY];
  J[HY] = duck ? -.265*fold : -.035;
  for (const right of [true,false]) {
    const t = (cycle+(right ? 0 : .5))%1;
    stepLeg(right,t,.5,moving || !duck ? stride : .28,lift,weight);
    const h = right ? RH : LH, k = right ? RK : LK, a = right ? RA : LA;
    J[a] = mix(J[a],clamp(-J[h]-J[k],-1.18,.62),weight);
  }
  J[HY] = mix(hy,J[HY],weight);
  J[TP] = mix(J[TP],.16+.94*fold,weight);
  J[HP] = mix(J[HP],-.26*fold,weight);
  J[TR] += .075*weight*Math.sin(2*PI*cycle);
  if (duck) {
    // Keep the shield near the ribs as the shoulders travel forward.
    J[SYY] += .12*fold*weight;
    J[SZ] -= .15*fold*weight;
    J[GY] -= .45*fold*weight;
    J[RX] -= .52*fold*weight;
    J[WR] += .58*fold*weight;
  } else J[SYY] += .13*weight;
}

function limp(right: boolean, both: boolean, distance: number, amp: number, code: number) {
  const side = both ? 0 : right ? 1 : -1;
  // Favour the sound side even when bracing for a blow.
  J[TR] -= side * 0.11;
  if (code === ANIM.strike || code === ANIM.shoot) {
    J[right ? RK : LK] += 0.2;
    if (both) J[LK] += 0.2;
    return;
  }
  J[TP] += both ? 0.15 : 0.065;
  const stride = both ? 0.82 : 1.12, cycle = distance / stride, phase = cycle - Math.floor(cycle);
  const moving = seg(amp, 0.04, 0.5);
  const dip = both ? Math.sin(phase * 2 * PI) ** 2 : Math.sin(PI * Math.min(1, phase / 0.4)) ** 2;
  J[HY] -= (both ? 0.095 : 0.046) + moving * (0.018 + dip * 0.092);
  J[TP] += moving * dip * 0.1;
  J[TR] += moving * (both ? 0.14 * Math.sin(phase * 2 * PI) : side * (0.24 * dip - 0.05));
  J[HP] -= 0.08 * moving * dip;
  const other = both ? 0.5 : 0.34;
  stepLeg(right, phase, both ? 0.56 : 0.39, stride, 0.026, moving);
  stepLeg(!right, (phase + 1 - other) % 1, both ? 0.56 : 0.7, stride, both ? 0.026 : 0.115, moving);
  // At rest keep the injured knee bent rather than marching in place.
  const rest = 1 - moving;
  J[right ? RH : LH] -= 0.48 * rest;
  J[right ? RK : LK] += 0.82 * rest;
  J[right ? LH : RH] -= (both ? 0.48 : 0.12) * rest;
  J[right ? LK : RK] += (both ? 0.82 : 0.23) * rest;
}

/** The simulation already slows attacks. Show the effort on either side
 * of the hit at 55%, leaving the point of contact and release intact. */
function strain(type: string, code: number, p: number, right: boolean, left: boolean, gait: number, amp: number) {
  const side = right ? 1 : -1, strength = right && left ? 1.25 : 1;
  if (code === ANIM.shoot) {
    const struggle = seg(p, 0.1, 0.22) * (1 - seg(p, 0.33, 0.51));
    const sag = strength * (struggle + seg(p, 0.59, 0.71) * (1 - seg(p, 0.78, 1)));
    J[TR] += side * 0.13 * sag;
    J[TP] += 0.14 * sag;
    if (type === 'crossbow') {
      // The muzzle sags in both hands, but the stock stays at his cheek: lower, his arm would go through his chest. Leave the reload and string attached.
      J[GP] += 0.34 * struggle;
    } else {
      J[GY] -= (left ? .24 : .13) * sag;
      J[GZ] -= .09 * sag;
      J[GO] += side * .18 * sag;
      J[SX] *= 1 - 0.48 * struggle;
    }
    return;
  }
  if (code !== ANIM.move && code !== ANIM.strike && code !== ANIM.shield && code !== ANIM.work) return;
  if (left && LOOK[type as keyof typeof LOOK]?.shield) {
    J[SYY] -= type === 'shield' ? 0.055 : code === ANIM.shield ? 0.09 : 0.19;
    J[SR] += 0.3;
    J[LX] += 0.45;
    J[LE] += 0.32;
  }
  if (code === ANIM.move) {
    J[TR] += 0.12 * side;
    if (right) {
      J[RX] = -0.04 + 0.08 * Math.sin(gait) * amp;
      J[RE] = -0.32; J[RZ] = -0.09;
      J[WR] = type === 'guard' ? 0.54 : 0.81;
    }
    if (left && !LOOK[type as keyof typeof LOOK]?.shield) { J[LX] = -0.08; J[LE] = -0.34; J[LZ] = 0.07; }
    if (usesShaft(type)) {
      J[GY] -= .13; J[GP] += .39; J[GW] += .12 * side;
    }
    if (type === 'crossbow' || type === 'knight') {
      J[GY] -= type === 'crossbow' ? 0.19 : 0.06 * amp;
      J[GP] += type === 'crossbow' ? 0.5 : 0.48 * amp;
    }
    return;
  }
  if (code === ANIM.shield) return;
  const shared = usesShaft(type) || type === 'knight' || type === 'villager';
  const effort = right || shared ? strength : 0.35;
  const lift = seg(p, 0, 0.22) * (1 - seg(p, 0.29, 0.49));
  const recover = seg(p, 0.61, 0.82) * (1 - seg(p, 0.89, 1));
  const load = effort * (lift + recover);
  J[TR] += side * 0.19 * load;
  J[TP] += (0.18 * lift + 0.23 * recover) * effort;
  J[HP] += 0.12 * load;
  if (shared) {
    J[GY] -= 0.19 * load;
    J[GP] += effort * (0.48 * lift + 0.21 * recover);
  } else if (right) {
    const lag = (type === 'guard' ? -0.46 : 0.94) * lift * effort;
    J[RX] += lag + 0.38 * recover;
    J[RE] += 0.22 * load;
    J[WR] += 0.26 * load;
  }
}

const healthy = new Float32Array(N);
function ail(type: string, code: number, p: number, ws: readonly Wound[], tick: number, distance: number, amp: number) {
  if (code === ANIM.down) return;
  let legs = 0, first = Infinity;
  let legR = false, legL = false, armR = false, armL = false, chest = false, head = false;
  for (const w of ws) {
    if (w.tick > tick) continue;
    if (w.part === 'legR' || w.part === 'legL') { first = Math.min(first, w.tick); legs++; }
    if (w.part === 'shield') {
      const shock = bowShock(tick - w.tick);
      J[TP] -= .24 * shock; J[TR] += .14 * shock; J[HP] += .2 * shock;
      J[RK] += .34 * shock; J[RH] -= .16 * shock;
      J[SYY] += .08 * shock; J[SR] -= .16 * shock;
    }
    switch (w.part) {
      case 'armR': armR = true; break;
      case 'armL': armL = true; break;
      case 'legR': legR = true; break;
      case 'legL': legL = true; break;
      case 'body': chest = true; break;
      case 'head': head = true; break;
    }
  }
  if (!(armR || armL || legR || legL || head || chest)) return;
  if (code === ANIM.move) {
    if (chest) J[TP] += 0.21;
    if (head) J[HP] += 0.26;
  }
  if (legR || legL) J[RA] = J[LA] = 0;
  if ((legR || legL) && (code === ANIM.move || code === ANIM.carry || code === ANIM.water ||
      code === ANIM.strike || code === ANIM.shoot || (code === ANIM.push && amp > 0.2))) {
    healthy.set(J);
    limp(legR, legR && legL, distance, amp, code);
    const load = (.84 + .16 * Math.min(1, legs - 1)) * seg(tick - first, 0, 14);
    // The sore foot must plant before the slower weight shift through the torso.
    const plant = seg(tick - first, 0, 8);
    for (let i = 0; i < N; i++) J[i] = mix(healthy[i], J[i], i === LH || i === RH || i === LK || i === RK ? plant : load);
  }
  if (armR || armL) strain(type, code, p, armR, armL, distance * 4.6, amp);

  // Long weapons and tower shields need ground clearance as the shoulders sink.
  if (code === ANIM.move || code === ANIM.strike) {
    if (type === 'guard') {
      const pitch = J[TP] + J[RX] + J[RE] + J[WR];
      if (code === ANIM.move) J[WR] += clamp(pitch, -0.68, 0.38 + J[HY]) - pitch;
      else J[WR] -= seg(p, 0.61, 0.72) * Math.max(0, pitch - 0.38);
    }
    if (code === ANIM.move && armR && LOOK[type as keyof typeof LOOK]?.right === 'sword') {
      const limit = 0.64 + J[HY];
      J[WR] = Math.min(J[WR], limit - J[TP] - J[RX] - J[RE]);
    }
    if (type === 'shield') {
      if (code === ANIM.move) J[TP] = Math.min(0.45, J[TP]);
      const drop = Math.sin(J[TP]) * J[SZ] + Math.abs(Math.sin(J[TR])) * 0.38;
      J[SYY] = Math.max(J[SYY], 0.68 - HIP - J[HY] + drop + (armL ? 0.05 : 0));
    }
  }
}
/** A shadow falls on him: he looks up, and the shield begins to rise. */
function looksUp(k: number, board: boolean) { J[HP] -= .6 * k; J[TP] -= .12 * k; if (board) { J[SYY] += .1 * k; J[LX] -= .2 * k; J[LE] -= .1 * k; } }
/** Shield held up on the march, as shields.ts holds it. */
function shieldUp(big: boolean, raise: number, lock: Lock | null) {
  const over = raise === ANIM.roof; J[SX] = over ? 0.05 : 0.02; J[SYY] = over ? 0.71 : big ? 0.29 : 0.34; J[SZ] = over ? 0.48 : big ? 0.57 : 0.48; J[SR] = 0; J[LX] = over ? -1.9 : -1.2; J[LE] = over ? -0.6 : -0.9; J[LZ] = -0.25; if (lock) { const h = LOCKED[lock]; J[SX] = h[0]; J[SYY] = h[1] - HIP; J[SZ] = h[2]; J[SR] = h[3]; J[WR] = 2.05 - J[TP]; /* sword down, clear of the shield ahead */ }
}
/** Shields locked together keep to their place in the block and not to the chest behind them, which turns with every step. In and out of it they take a moment. */
function shut(w: Walk, lock: Lock | null, secs: number, /** after a jump */ anew: boolean) {
  const s = w.shut, near = anew ? 1 : 1 - Math.exp(-secs * 8); if (!lock && s[0] < .002) { s[0] = 0; return; }
  if (lock) { const h = LOCKED[lock]; for (let i = 0; i < 5; i++) s[i + 1] += ((h[i] ?? 0) - s[i + 1]) * (s[0] ? near : 1); }
  s[0] += ((lock ? 1 : 0) - s[0]) * near;
  joint(M3, R0, s[1], s[2], s[3], 0, s[4]); joint(BA, M3, 0, 0, 0, -s[5]);
  SH.decompose(O, boardQ, SV); BA.decompose(T, boardTurn, V1); T.y = mix(T.y, O.y, .6); /* it rides up and down with him */ SH.compose(O.lerp(T, s[0]), boardQ.slerp(boardTurn, s[0]), SV);
}
/** An arrow or a blow knocks the board back for a moment, and one that is locked with others less. */
function jolt(ws: readonly Wound[], tick: number, locked: boolean) {
  for (const w of ws) {
    const age = tick - w.tick;
    if (w.old || w.part !== 'shield' || age < 0 || age > 25) continue;
    const kick = Math.sin(.54 * age) * Math.exp(-age / 6);
    joint(SH, SH, 0, 0, -.074 * kick, .115 * kick, (locked ? .03 : .13) * kick);
  }
}
/** How tall this kind of person is beside the skeleton, on a body so many times the ordinary height. */
export const buildOf = (type: string, seed: number, scale: number) => (((type === 'villager' ? look[`folk${villagerIndex(seed)}`] : look[type]) ?? look.footman).k ?? 1) * scale;
/** Worn on the head, so it flies off whole when the head does not. */
const HATS = new Set<Shape>(['helm', 'kettle', 'greatHelm', 'plume', 'cap', 'straw']);
const RED = new THREE.Color('#6d0f0d'), CLOT = new THREE.Color('#3d0706'), DRY = new THREE.Color('#5a0f0d'), CHAR = new THREE.Color('#2b211c');
const DV = new THREE.Vector3(), PW = new THREE.Vector3(), SV = new THREE.Vector3(), QW = new THREE.Quaternion(), YUP = new THREE.Vector3(0, 1, 0), ZF = new THREE.Vector3(0, 0, 1), EW = new THREE.Euler(), NONE: readonly Wound[] = [];
/** Somebody who came down off a wall in one piece. */
const fell = (f: Fate) => f.landed !== undefined && !f.maul && !f.flung && !f.flat && !parted(f);
/** A club gives him no time to sag, nor does what knocks him off a wall. */
const sudden = (f: Fate) => f.flung && !f.hung || fell(f);
/** How a round shield sits on the hand that holds it. */
const STRAPPED = new THREE.Matrix4().compose(new THREE.Vector3(.06, .04, -.05), new THREE.Quaternion(.292, .795, .431, .312).normalize(), new THREE.Vector3(1, 1, 1));
const R0 = new THREE.Matrix4(), PV = new THREE.Matrix4(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), HR = new THREE.Matrix4(), HL = new THREE.Matrix4(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), O = new THREE.Vector3();
const SH = new THREE.Matrix4(), GM = new THREE.Matrix4(), INV = new THREE.Matrix4(), BA = new THREE.Matrix4(), BB = new THREE.Matrix4(), T = new THREE.Vector3(), H = new THREE.Vector3(), B1 = new THREE.Vector3(), B2 = new THREE.Vector3(), B3 = new THREE.Vector3(), XA = new THREE.Vector3(1, 0, 0), UA = 0.27, FA = 0.255, H1 = new THREE.Vector3(), BASE = new THREE.Vector3();
/** Bends an arm so the hand gets to t, in the frame of the chest. s is the side. Writes the upper arm into out and returns the bend of the elbow. */
/** Turns an upper arm about its shoulder, part of the way to the one worked out in ARM. */
function turnArm(arm: THREE.Matrix4, t: number, to = ARM) { arm.decompose(O, boardTurn, SV); arm.compose(O, boardTurn.slerp(boardQ.setFromRotationMatrix(to), t), SV); }
/** The same for a hand that lets go or takes hold. Once the two ways lie half a turn apart the shortest one changes sides, and the arm would jump across.
    So it turns no faster than an arm can, from how it was towards the chest, i telling which arm. An archer's hand lets go of the string where it was:
    the arrow it held is gone, and the place where it would be by now swings right round the shoulder. Returns the bend of the elbow at what it holds. */
function goesOver(arm: THREE.Matrix4, t: number, w: Walk, i: number, tick: number, bend: number, string: boolean) {
  arm.decompose(O, boardTurn, SV); boardQ.setFromRotationMatrix(ARM); const was = w.over[i];
  if (string) {
    const since = tick - was[4], live = SPARE.setFromRotationMatrix(BA.extractRotation(PV)).invert().multiply(boardQ), share = since >= 0 && since < 4 ? t <= was[5] ? 0 : t : 1;
    GRASPED.set(was[6], was[7], was[8], was[9]).slerp(live, share); was[10] = bend = share < 1 ? mix(was[10], bend, share) : bend; was[5] = t;
    if (share === 1) GRASPED.copy(live); was[6] = GRASPED.x; was[7] = GRASPED.y; was[8] = GRASPED.z; was[9] = GRASPED.w; boardQ.setFromRotationMatrix(BA).multiply(GRASPED);
  }
  boardTurn.slerp(boardQ, t); const chest = boardQ.setFromRotationMatrix(BA.extractRotation(PV)), gone = tick - was[4], now = SPARE.copy(chest).invert().multiply(boardTurn);
  if (gone >= 0 && gone < 4) now.copy(GRASPED.set(was[0], was[1], was[2], was[3]).rotateTowards(now, .35 * gone));
  was[0] = now.x; was[1] = now.y; was[2] = now.z; was[3] = now.w; was[4] = tick; arm.compose(O, chest.multiply(now), SV); return bend;
}
export function reach(out: THREE.Matrix4, chest: THREE.Matrix4, s: number, t: THREE.Vector3, shoulder: number, grounded = 0, high = 0, fights = 0, /** how much the elbow goes the way `elbow` says */ fells = 0) {
  t.x -= s * shoulder; t.y -= 0.48; const L = clamp(t.length(), 0.14, UA + FA - 0.004), e = Math.acos(clamp((L * L - UA * UA - FA * FA) / (2 * UA * FA), -1, 1)); B2.copy(t).normalize(); H.set(0, -UA - FA * Math.cos(e), FA * Math.sin(e)).normalize();
  B3.set(s * 0.55, -0.8 + 0.8 * high, -0.35 + 0.7 * high);
  if (fights) {
    // Down and out with the hand in front, and carried round with the hand from there by the shortest turn. The one place where that
    // would flip the elbow over is straight behind the shoulder blade, where no hand gets.
    const out = mix(.6, 1.4, high), y = -.95 * Math.cos(out), z = -.31 * Math.cos(out), along = B2.z * .95 - B2.y * .31;
    B1.set(s * Math.sin(out), y, z); H1.set(0, -.31, .95).cross(B2);
    const turn = H1.dot(B1) / Math.max(.1, 1 + along); BASE.copy(B1).multiplyScalar(along).add(B1.crossVectors(H1, B1)).addScaledVector(H1, turn);
    B3.addScaledVector(B2, -B3.dot(B2)).normalize().lerp(BASE, Math.min(1, fights * 2));
  }
  if (fells) B3.normalize().lerp(elbow.way, fells);
  if (grounded) {
    // Reject the downward component of the elbow bend as the arm lands.
    const m = chest.elements;
    B1.set(m[1], m[5], m[9]).normalize();
    B3.addScaledVector(B1, grounded * Math.max(0, .15 - B3.dot(B1)));
  }
  B3.addScaledVector(B2, -B3.dot(B2)).normalize(); B1.crossVectors(B2, B3); BB.makeBasis(B1, B2, B3); B3.crossVectors(XA, H); BA.makeBasis(XA, H, B3).transpose(); BB.multiply(BA).setPosition(s * shoulder, 0.48, 0); out.multiplyMatrices(chest, BB); return -e;
}

/** A hand on the ground right under its own shoulder leaves the arm no way to point, and the elbow would swap sides in one tick. It lies out beside the head instead. */
export function clearOf(hand: THREE.Vector3, upper: THREE.Matrix4, chest: THREE.Matrix4, s: number, laid: number, K: number, /** how near is too near */ room = .22) {
  const near = 1 - V2.setFromMatrixPosition(upper).distanceTo(hand) / (room * K); if (near <= 0) return hand;
  V1.setFromMatrixColumn(chest, 0).multiplyScalar(s); V2.setFromMatrixColumn(chest, 1); V1.addScaledVector(V2, .7); V1.y = 0;
  return hand.addScaledVector(V1.normalize(), room * K * near * laid);
}

/** How far the string of a crossbow is back. */
// He is recorded as at the wall while he winds, see sim/spanning.ts.
const tautness = (code: number, P: Float32Array) => code === ANIM.shoot || code === ANIM.wall ? clamp(P[GS], 0, 1.05) : code === ANIM.move || code === ANIM.shield ? 1 : 0;
// While spanning, both hands follow the string on either side of the rail.
// Use these exact points for reach limits and for the final elbow solve.
function crossbowGrip(out: THREE.Vector3, side: number, code: number, pose: Float32Array) {
  if (code === ANIM.wall && cranks.held > .001) { const a = Math.PI + cranks.turn, d = -side * WINDLASS.crank; V1.set(side * WINDLASS.handle, WINDLASS.y - d * Math.sin(a), WINDLASS.z + d * Math.cos(a)); out.set(0, -.045, side < 0 ? -.02 : .25).lerp(V1, cranks.held); return; }
  const haul = code === ANIM.shoot || code === ANIM.move ? clamp(pose[SYY], 0, 1) : 0, pull = STRING * clamp(pose[GS], 0, 1.05), nock = .335 - pull;
  out.set(side * .07 * haul, mix(-.045, .043, haul),
    mix(side < 0 ? -.02 : .25, mix(nock, .345 - aim.GIVE * pull, .07 / aim.together(.37, pull)), haul));
}
/** Stands the stirrup of the crossbow in GM on the ground around the ball of the left boot, wherever that is. */
function intoStirrup(P: Float32Array, solved: boolean, pelvis: number, K: number, code: number) {
  if (code === ANIM.wall) { V2.set(0, 0, .625).applyMatrix4(GM); V1.setFromMatrixPosition(GM); V1.y += (R0.elements[13] - V2.y) * P[SZ] ** 4; GM.setPosition(V1); return; } // its nose on the ground
  if (solved) M3.copy(LEG[1].toe); else { joint(M1, R0, .105, pelvis + .01, 0, P[LH], 0, .05); joint(M3, M1, 0, -.41, 0, P[LK]); }
  V1.set(0, -.44, .115).applyMatrix4(M3); V2.set(0, 0, .545).applyMatrix4(GM); V1.y += .09 * K;
  GM.setPosition(V2.subVectors(V1, V2).multiplyScalar(P[SZ]).add(V1.setFromMatrixPosition(GM)));
}
/** How far the left hand is up over the shoulder, for the bow on the back. */
let fetching = 0; const OVER = new THREE.Matrix4();
/** Turns the upper arm in M1 from where it was in the last picture, part of the way to where it is now, and the elbow with it. Remembers that for the next one. */
function settleArm(a: Float32Array, o: number, settling: number, bend: number) {
  if (o && fetching) { const by = reach(OVER, PV, 1, T.set(.17, .62, -.14), .25, 0, 1); ARM.extractRotation(OVER); turnArm(M1, fetching); bend = mix(bend, by, fetching); }
  M1.decompose(O, boardTurn, SV);
  if (settling < 1) {
    M1.compose(O, boardTurn.copy(boardQ.fromArray(a, o).premultiply(TRUNK).slerp(boardTurn, settling)), SV); bend = mix(a[o + 4], bend, settling);
  }
  boardTurn.premultiply(boardQ.copy(TRUNK).invert()).toArray(a, o); a[o + 4] = bend;
  return bend;
}
/** How far a crossbow's string comes back to the nut. */
const STRING = .26;

// Pull a long handle into the common reach of both arms before solving
// the elbows. Otherwise the far hand can let go at the top of a swing.
function fitShaft(right: number, left: number | undefined, scale: number, shoulder: number, stock?: Float32Array, code = 0) {
  const max = (UA + FA - .006) * scale;
  for (let pass = 0; pass < 9; pass++) {
    let moved = false;
    for (let s = -1; s <= (left === undefined ? -1 : 1); s += 2) {
      V1.set(s * shoulder, .48, 0).applyMatrix4(PV);
      if (stock) crossbowGrip(V2, s, code, stock);
      else V2.set(0, 0, s < 0 ? right : left!);
      V2.applyMatrix4(GM).sub(V1);
      const length = V2.length();
      if (length > max) {
        GM.setPosition(V1.setFromMatrixPosition(GM).addScaledVector(V2, max / length - 1));
        moved = true;
      }
    }
    if (!moved) break;
  }
}

/** Brings what is held by its shaft into reach of both hands, as far as the left one has got to it. */
function onShaft(right: number, left: number, scale: number, shoulder: number, both: number, sword: boolean) {
  O.setFromMatrixPosition(GM); if (sword) fitShaft(0, -.14, scale, shoulder); else fitShaft(right, left, scale, shoulder);
  if (both < 1) GM.setPosition(V1.setFromMatrixPosition(GM).lerp(O, 1 - both));
}
function giantGrip(feet: THREE.Matrix4, pull: number) {
  return joint(tugGrip, feet, 0, 1.79 - .39 * pull, .76 - .37 * pull);
}
/** Hauling on the rope of the bell. Returns where the hands hold it. */
function ringing(tick: number, seed: number, feet: THREE.Matrix4, K: number, giant: boolean) {
  const pull = heaveAt(tick, seed);
  if (giant) {
    ringStance(pull);
    return giantGrip(feet, pull);
  }
  // The capture ring is wider than arm reach. Pull a shared line rather
  // than stretch the skeleton or move the recorded unit.
  J[TP] = .28 - .54 * pull; J[TR] = .075 * Math.sin(seed * 28);
  J[HP] = -.29 + .31 * pull; J[TY] = -.08 + .12 * pull;
  J[RH] = -.06 - .23 * pull; J[RK] = .26 + .62 * pull;
  J[LH] = -.36 - .32 * pull; J[LK] = .38 + .58 * pull;
  return joint(tugGrip, feet, 0, K * (1.58 - .48 * pull), K * (.54 - .24 * pull));
}
/** The same turn written so that no joint has more than half a turn to go to the next pose: she has been head over heels. */
function unwind(P: Float32Array) { P[HP] -= PI * Math.round((P[TP] - J[TP]) / 2 / PI); for (const i of [TP, RX, RY, RZ, LX, LY, LZ, RH, LH]) P[i] -= 2 * PI * Math.round((P[i] - J[i]) / 2 / PI); }
/** A pike is nearly four metres of ash: but for the thrust itself it comes round and goes along no faster than this, whatever the arms are up to. The hands slide along it. fresh: nobody has seen him before. */
const ASH = [GX, GY, GZ, PR, PL, GP, GW];
function heft(w: Walk, secs: number, fresh: boolean, type: string, post: number) {
  const P = w.pose; if (type === 'sapper') { if (post >= 0) { /* once they have changed over, his hands slide along it as fast as he swings it */ const by = Math.abs(P[PR] - J[PR]) < .05 ? 1 : seg(post, .02, .3); P[PR] = mix(P[PR], J[PR], by); P[PL] = mix(P[PL], J[PL], by); } PICK_HAFT[0] = P[PR]; PICK_HAFT[1] = P[PL]; } if (type !== 'pikeman') return; const was = w.ash, most = secs * hurry(); ASH.forEach((i, n) => { if (!fresh && was) P[i] = clamp(P[i], was[n] - (n > 4 ? secs * 3.4 : most), was[n] + (n > 4 ? secs * 3.4 : most)); });
  w.ash = ASH.map(i => P[i]); PIKE_HAFT[0] = P[PR] || -.36; PIKE_HAFT[1] = P[PL] || .24;
}
/** The own shield short of theirs. The feet were moved from where the recording has them to make room. left: how much of the last pose is still in this one. */
function keepBehind(P: Float32Array, type: string, d: Duel, k: number, w: Walk, left: number, ticks: number) {
  P[BX] -= w.aside * left;
  const e = R0.elements, s = Math.sin(d.facing), c = Math.cos(d.facing);
  w.aside = behind(P, type, d, k, Math.atan2(e[8], e[10]), c * d.aside - s * d.back, -s * d.aside - c * d.back, w.aside, w.fresh ? Infinity : ticks);
}
/** From one tick to the next the battle has him do something else: a blow turns out to be one he can parry, whoever he fought is gone, he sets off.
    Then the whole pose he is on his way to is another one. What there is between the two is given up over some ticks and not at once. */
const RESULTS = ['windup', 'hit', 'block', 'parry', 'evade', 'chop', 'grapple'], CHANGES = 8, OWES = [TP, TR, TY, HP, RX, RZ, RE, RY, LX, LZ, LE, LY, WR, WL, HW], HOLDS = [GX, GY, GZ, GP, GW, GO], /** the giant's arms come after him by themselves, see drops */ SWARM = [...OWES, HY, RH, RK, LH, LK, OX, OZ, OW], HULK = [HY, TP, TR, TY, HP, RH, RK, LH, LK, HW, OX, OZ, OW];
function changesOver(w: Walk, type: string, code: number, p: number, d: Duel | undefined, ticks: number, held: boolean, /** a death for two goes on from just this pose: nothing new begins */ still: boolean) {
  const of = (e: { result: string } | undefined) => e ? 1 + RESULTS.indexOf(e.result) : 0, stake = d?.mob ? d.mob.front + 2 * d.mob.beside + 3 * d.mob.behind + (d.mob.left ? 5 : 0) /* which of the dead has hold of him in front and which at his side */ : d?.ready ?? 0, moves = Math.abs(stake - w.stake) > (d?.mob ? .1 : .3), meant = held ? -1 : ((code * 8 + of(d?.swing)) * 8 + of(d?.comes)) * 8 + of(d?.incoming) + (d ? .5 : 0);
  const { goal, owes, drift } = w, round = (i: number, by: number) => i < GP ? by : Math.atan2(Math.sin(by), Math.cos(by)), giant = type === 'siegeGiant', all = giant ? HULK : type === 'zombie' ? SWARM : OWES, grips = !giant && J[GR] > .3 && w.pose[GR] > .3 && goal[GR] > .3;
  // A blow that is just landing goes where it lands, and whoever shoots has his hands exactly where they belong.
  const changes = !still && !(code !== ANIM.strike && (type === 'crossbow' || LOOK[type as keyof typeof LOOK]?.bow)) && !(d && (type === 'knight' && d.foe === 'axeman' || type === 'axeman' && d.foe === 'knight') /* so are these two, who may come to it any moment */) && !d?.cleave && !d?.cloven && w.meant >= 0 && (meant !== w.meant || moves) && !(d?.swing && p > .4 && p < .62 && !(d.mob && moves));
  if (held || w.fresh || !(ticks < 4)) { w.owed = 99; drift.fill(0); }
  else if (changes) {
    const left = 1 - ease(w.owed / CHANGES), from = (i: number) => giant ? w.pose[i] /* he does as he is told at once, and was behind until then */ : goal[i] + drift[i] * ticks /* he does not stop short on the way */ + owes[i] * left;
    for (const i of all) owes[i] = from(i) - J[i];
    for (const i of HOLDS) { const by = from(i) - J[i]; owes[i] = grips ? round(i, by) : 0; }
    w.owed = 0;
  } else if (ticks > 0) { for (const i of all) drift[i] = (J[i] - goal[i]) / ticks; for (const i of HOLDS) drift[i] = round(i, J[i] - goal[i]) / ticks; }
  // The troll's hands slide along the club to where the next blow has them.
  if (type === 'troll') [PR, PL].forEach((i, k) => { const most = .04 * ticks, by = CLUB_HAFT[k] - goal[i]; goal[i] = CLUB_HAFT[k] = w.fresh || !(ticks < 4) ? CLUB_HAFT[k] : goal[i] + clamp(by, -most, most); });
  for (const i of all) goal[i] = J[i]; for (const i of HOLDS) goal[i] = J[i]; goal[GR] = J[GR]; w.meant = meant; w.stake = stake;
  if (w.owed < CHANGES) { const left = 1 - ease((w.owed += ticks) / CHANGES); for (const i of all) J[i] += owes[i] * left; if (grips) for (const i of HOLDS) J[i] += owes[i] * left; }
}
/** How those who carry a ladder stand under it, from the ground to upright. */
function underLadder(bar: THREE.Matrix4, feet: THREE.Matrix4, K: number) {
  const lower = 1 - seg((bar.elements[13] - feet.elements[13]) / K, .86, 1.5);
  J[TP] += .34 * lower; J[HP] += .1 * lower;
  J[RH] -= .58 * lower; J[LH] -= .42 * lower;
  J[RK] += .92 * lower; J[LK] += .95 * lower;
  // Under a ladder on its way up they brace one leg behind and drive the shoulders in after it.
  const up = seg(Math.abs(bar.elements[5]), .05, .5) * (1 - lower);
  J[TP] += .2 * up; J[HP] -= .3 * up; J[RH] += .34 * up; J[LH] -= .46 * up; J[LK] += .62 * up; J[RK] += .1 * up; raising();
}
/** Whoever climbs over: trunk and legs as overWall.ts has them. */
function onTheWall(job: { lean: number; twist: number; look: number; knee: number; step: ArrayLike<number> }) {
  J[TP] = job.lean;
  J[TY] = job.twist;
  J[HP] = job.look;
  J[RK] = job.knee;
  J[LK] = job.knee * .84;
  J[RH] = -.56 * J[RK];
  J[LH] = -.46 * J[LK];
  J[RH] -= 1.35 * job.step[0]; J[RK] += 1.5 * job.step[0];
  J[LH] -= 1.35 * job.step[1]; J[LK] += 1.5 * job.step[1];
  J[WR] = J[WL] = -.22;
}
/** How much of the way he goes he runs, for folkPoses.ts. */
function running(w: Walk, speed: number) { act.run = w.fresh || !w.gait ? seg(speed, 1.6, 1.9) : jogShare(w.shares); }
/** With nobody to fence with, an axeman keeps the axe well clear of his own face. */
const hewing = (type: string, code: number) => type === 'axeman' && code === ANIM.strike;
/** The last word on where a weapon is, once chest, parry and arms are known: off the own body and in both hands. */
function inHand(type: string, scale: number, shoulder: number, left: number, slid: number, free = 0, /** how firmly it is held: a sword that is only just being taken up again does not leap to its place */ grip = 1, w?: Walk, tick = 0) {
  const x = GM.elements[12], y = GM.elements[13], z = GM.elements[14], by = seg(grip, .3, .9);
  const axe = usesShaft(type), right = axe ? haft(type)[0] : 0, other = !left ? 0 : axe ? haft(type)[1] : -.14;
  const fit = (other: number) => { for (let i = 0; i < 6; i++) { clear(GM.elements, PV.elements, type, scale, other, slid, free); if (type !== 'guard') fitShaft(right, other || undefined, scale, shoulder); } };
  if (left > 0 && left < 1) { // the other hand is on its way to it, and pulls it into its own reach only as it gets there
    fit(0); V3.setFromMatrixPosition(GM); GM.setPosition(x, y, z); fit(other); GM.setPosition(V1.setFromMatrixPosition(GM).lerp(V3, 1 - left));
  } else fit(other);
  if (w) {
    // A fist goes past the shoulder, or a haft past the head, now on this side of it and now on that: what holds it off there changes sides bit by bit.
    V3.set(GM.elements[12] - x, GM.elements[13] - y, GM.elements[14] - z).divideScalar(scale); const { off } = w, far = V3.sub(off).length(), since = Math.abs(tick - w.offAt), most = .05 * since;
    if (tick && since < 6 && far > most) V3.multiplyScalar(most / far); off.add(V3); w.offAt = tick;
    GM.elements[12] = x + off.x * scale; GM.elements[13] = y + off.y * scale; GM.elements[14] = z + off.z * scale;
    if (type !== 'guard') { if (left > 0 && left < 1) { O.setFromMatrixPosition(GM); fitShaft(right, other || undefined, scale, shoulder); GM.setPosition(V1.setFromMatrixPosition(GM).lerp(O, 1 - left)); } for (let i = 0; i < 3; i++) fitShaft(right, left < 1 ? undefined : other || undefined, scale, shoulder); }
  }
  if (by < 1) { GM.elements[12] = mix(x, GM.elements[12], by); GM.elements[13] = mix(y, GM.elements[13], by); GM.elements[14] = mix(z, GM.elements[14], by); }
}

/** The hands of a woodcutter slide along the haft, and back to where they belong once he is done. */
function slidesOn(w: Walk, ticks: number) {
  const hews = !!blow.tool && blow.hews, was = w.haft; if (!hews && !was) { AXE_HAFT[0] = HAFT[0]; AXE_HAFT[1] = HAFT[1]; w.hews = 0; return; }
  const at = w.haft ??= [...HAFT], most = w.hews > 24 ? 1 : .02 * ticks; w.hews = hews ? w.hews + ticks : 0; let back = true;
  for (let i = 0; i < 2; i++) { const to = hews ? hands[i] : HAFT[i]; at[i] = !(ticks < 9) ? to : at[i] + clamp(to - at[i], hews ? -most : -.02 * ticks, hews ? most : .02 * ticks); AXE_HAFT[i] = at[i]; if (at[i] !== HAFT[i]) back = false; }
  if (!hews && back) w.haft = undefined;
}

/** The enemy is gone, and what held the haft off its owner until then lets go of it by and by. */
function letsGo(w: Walk, scale: number, tick: number) {
  const { off } = w, since = Math.abs(tick - w.offAt), far = off.length(); if (!(since < 6) || !(far > .001)) return;
  off.multiplyScalar(Math.max(0, 1 - .05 * since / far)); w.offAt = tick;
  GM.elements[12] += off.x * scale; GM.elements[13] += off.y * scale; GM.elements[14] += off.z * scale;
}

/** Whoever turns on somebody else looks there first, the chest goes after the head and the hips come last, low over both knees. to: how far the head is ahead, -1 to 1. */
function fight(type: string, code: number, p: number, d: Duel, scale: number, seed: number, tick: number, amp: number, to: number) {
  blows(type, code, p, d, scale, seed, tick, amp); if (d.mobbed) mauled(d, seed, tick, FIGHTS.has(type)); if (!to || d.bite) return;
  const low = Math.abs(to) * (1 - amp); J[HW] = clamp(J[HW] + .6 * to, -1.1, 1.1); J[TY] += .16 * to; J[TR] -= .1 * to; J[HY] -= .05 * low;
}
// Whoever came to fight is posed in combat.ts. Anyone else only puts their weight behind what they do.
function blows(type: string, code: number, p: number, d: Duel, scale: number, seed: number, tick: number, amp: number) {
  p = d.after ?? p; const attack = d.swing, incoming = d.incoming, recoil = d.reaction, impact = incoming?.result === 'hit';
  if (type === 'zombie') { hunger(attack ? p : -1, seed, tick, amp, 0, d, scale); if (!d.bite) return; }
  else if (type === 'siegeGiant' && code === ANIM.sweep) return; // has a pole in his hands, see clubwork.ts
  else if (d.ready || code === ANIM.sweep) { combat(type, code === ANIM.sweep, p, d, scale, seed, tick, seg(amp, .3, .8)); if (type === 'guard' && d.foe === 'zombear') spareSpear(d, attack ? p : -1); else if (attack && d.foe === 'zombear') hews(d, p, scale); if (!d.bite && d.ready && FIGHTS.has(type)) return; }
  if (type === 'sapper' && (attack || d.begins && code === ANIM.strike)) hacks(p);
  else if (attack && !FIGHTS.has(type)) {
    const contact = seg(p, .34, .55) * (1 - seg(p, .58, .83)), wind = seg(p, .02, .34) * (1 - seg(p, .34, .53)); braced(p);
    J[TP] = .07 - .31 * wind + .17 * contact; J[TR] -= .14 * wind;
    J[TY] = .32 * wind - .27 * contact; J[HW] = -J[TY] * .87; J[HP] = -.07 * contact;
  }
  if (d.bite) {
    // Track the low approach. Only a recorded bite pulls the near knee.
    // Catch the weight with the opposite boot before resuming the swing.
    const { side, reach, pull, step, hold, settle } = d.bite;
    const caught = Math.max(reach, hold);
    const right = side > 0;
    const thigh = right ? RH : LH, knee = right ? RK : LK;
    const other = right ? LH : RH, support = right ? LK : RK;
    J[HP] += .36 * caught + .1 * pull;
    J[HW] -= side * .12 * caught;
    J[TP] += .08 * caught - .24 * settle + .37 * pull;
    J[TY] += side * (.32 * settle - .21 * step);
    J[TR] += side * (.16 * pull - .13 * step);
    J[thigh] = mix(J[thigh], -.09 - .42 * pull, caught);
    J[knee] = mix(J[knee], .18 + .69 * pull, caught);
    J[other] = mix(J[other], -.14 + .28 * step, settle);
    J[support] = mix(J[support], .3 + .53 * step, settle);
    // He bends down to what has him by the leg, and turns the shield edge on beside him, out of the way of its ears. The sword stays
    // low until it comes down.
    const clear = Math.max(d.bite.spring, reach), stoop = attack ? 1 - seg(p, .36, .5) : 1; J[BX] += .1 * clear; J[BY] -= .08 * clear; J[BZ] -= .2 * clear; J[BW] += .75 * clear;
    J[TP] += .34 * clear * stoop + .24 * settle; J[GY] -= .26 * clear * stoop;
  } else if (incoming && type !== 'sapper') {
    const hard = incoming.bash ? 1.42 : 1;
    J[TP] -= recoil * hard * (impact ? .37 : .17);
    J[HP] -= recoil * (impact ? .26 : .1);
    J[TR] += recoil * (incoming.result === 'evade' ? .38 : .1);
    J[RK] += recoil * .47; J[RH] -= recoil * .35;
    J[LK] += recoil * .15;
    J[TY] -= recoil * .21;
  }
}
/** Moves the free hand onto the muzzle of the bear, shoving it off with a bent elbow, again and again. */
function fendOff(hand: THREE.Vector3, arm: THREE.Matrix4, nose: THREE.Vector3, tick: number, weight: number, K: number) {
  O.setFromMatrixPosition(arm); V1.copy(nose).sub(O); const far = V1.length() || 1;
  V1.multiplyScalar(Math.min(far - .05 * K, (.46 + .05 * Math.sin(tick * .23)) * K) / far).add(O); hand.lerp(V1, weight);
}
/** Whether someone thrown down alive is on his way to the ground, 1, or lies or gets up again, 0. What he holds tips over with him on the way down. */
const going = (w: Walk, flop: number) => seg(flop - w.lies, 0, .3);
/** The battle ends a blow as it lands. Fighters carry it through in combat.ts, and those who only defend themselves do so here: else both hands would be back at rest in a single tick. */
const LASHES = new Set(['crew', 'torch', 'villager', 'mason', 'archer', 'longbow', 'bowman']), finishes = (type: string, code: number, speed: number) => LASHES.has(type) && (code === ANIM.strike || code === ANIM.move && speed < 1);
const FIGHTS = new Set(['footman', 'captain', 'shield', 'guard', 'knight', 'axeman', 'orc', 'troll', 'zombie']);

/** A bow slung over the shoulder: flat on the back beside the quiver and along it, its upper tip no higher than the head.
 *  Of someone bent forward it slides up and round towards the other hip: straight along him it would stick out behind him like a tail. */
export function bowOnBack(back = PV) { const e = back.elements, bent = seg(-e[9] / hypot3(e[8], e[9], e[10]), .3, .75); return joint(M3, back, -.11, .16 + .2 * bent, -.2, -1.94 - .35 * bent, -PI / 2); }
const boardTarget = new THREE.Matrix4(), boardQ = new THREE.Quaternion(), SPARE = new THREE.Quaternion(), GRASPED = new THREE.Quaternion(), boardTurn = new THREE.Quaternion();
/** Whoever runs up to somebody and strikes at once has to stop his own weight first: the chest goes back over the boot that brakes, in some ticks, and comes up again when the next blow follows at once. */
const checks = (code: number, w: Walk, ticks: number, type: string) => w.sway[4] += ((code === ANIM.strike ? (type === 'guard' ? .1 : type === 'zombie' ? -.3 : .55) * w.sway[3] : 0) - w.sway[4]) * (1 - Math.exp(-ticks / 2));
/** How far the arms and the weapon of someone thrown down alive lie on the ground. He may be stood up again in a tenth of a second:
    they come after him instead of whipping round, from the way he lay: someone upright lies no way at all. */
function lie(w: Walk, to: number, ticks: number, e: ArrayLike<number>) {
  if (to > 0) w.along = Math.atan2(e[4], e[6]);
  return w.lies = w.fresh || ticks > 30 ? to : w.lies + clamp(to - w.lies, -ticks / 22, ticks / 8);
}
/** Brings the body round to where the recording faces. It gathers speed and never spins faster than the feet can step. */
export function turnRound(w: Walk, ticks: number, most: number, fast = .13) {
  const by = Math.atan2(Math.sin(w.behind), Math.cos(w.behind)), far = Math.abs(by), step = Math.min(far * (1 - Math.exp(-ticks * .16)), Math.min(fast, w.spin + .15 * fast * ticks) * ticks);
  w.behind = clamp(by - Math.sign(by) * step, -most, most); w.spin = ticks ? step / ticks : w.spin;
  w.leads += clamp(clamp(-w.behind, -1, 1) - w.leads, -.1 * ticks, .1 * ticks); // a head does not whip round, however often he is told to face another way
}
/** Whether a turn of so much since the last picture is one the body has to come round to. The giant, the troll and the grappler up on her wall step round to everything. */
const TURNS = new Set<number>([ANIM.move, ANIM.work, ANIM.strike, ANIM.shield, ANIM.shoot, ANIM.sweep, ANIM.capture]), comesRound = (type: string, code: number, by: number, fences: boolean, ticks: number) =>
  type === 'siegeGiant' ? (TURNS.has(code) || clubbing(code)) && by > 0 : type === 'troll' ? TURNS.has(code) && by > .02 : type === 'stealthGrappler' && code === ANIM.leap ? by > .15 : type === 'stealthGrappler' && thrower.up && (code === ANIM.crank || code === ANIM.move || code === ANIM.wall) ? by > .01 : TURNS.has(code) && by > (fences ? .05 : .19) + .06 * Math.max(1, ticks);
/** Radians through the stride. The staff of the necromancer and the goblin's keg go by the steps that are drawn, not by the ground covered. */
const turnsOf = (w: Walk, type: string, stride: number, seed: number, code = 0) => { const his = type === 'necromancer'; if (his) cane.stride = strideOf(w.shares, w.pace) * stepOf(seed, type) * w.short || 1.24; return 2 * PI * (type === 'stealthGrappler' && code === ANIM.wall && !thrower.up ? w.d / (stride / 1.37 * CRAWLS) /* elbows and knees stay where they are put */ : w.told || his || w.striding && type === 'powderGoblin' ? w.phase : w.d / stride); };
/** Whose pose says itself how high the hips are, whatever the boots do: the grappler on her rope, and the goblin that dives with its fuse burning, from the moment that has caught. */
const aloof = (type: string, code: number, p: number) => (mounded = type === 'zombie' && code === ANIM.cower && p < .8, type === 'stealthGrappler' ? code === ANIM.work : type === 'powderGoblin' && code === ANIM.wall && p > .36);
/** How closely the drawn pose keeps up: exact while something lands, looser between blows, so that nothing jumps when a blow is broken off.
    After a blow that went home the weight comes back over about a third of a second. */
const keen = (code: number, p: number, d: Duel) => (d.enters ?? 1) < 1 ? 13 : (p = d.after ?? p, 15 * (1 - .9 * seg(d.since ?? 0, 0, 2) * (1 - seg(d.since ?? 0, 6, 26))) + (d.cut ? 60 * (1 - seg(d.since!, 9, 21)) : 0) + 60 * stumbles(d) + 100 * (d.swing ? seg(p, .42, .53) * (1 - seg(p, .6, .72)) : 0) + 45 * Math.max(d.bite ? 1 : d.incoming ? seg(d.guard, .5, .95) * (d.comes?.result === 'hit' && !d.paw ? 0 : 1 - (d.hurt ?? 0)) : 0, d.swing || code === ANIM.sweep ? seg(p, .32, .5) * (1 - seg(p, .66, .85)) : 0));
/** How much of the recorded swing somebody's arm has: the dead each their own share, and the giant's and the grappler's go as reinforcePoses.ts has them. */
const recorded = (type: string, seed: number, r: boolean) => type === 'zombie' ? .1 + .5 * (seed * (r ? 311 : 173) % 1) : type === 'siegeGiant' || type === 'stealthGrappler' ? .1 : 1;
/** The siege giant gives at the knees under his own weight as each foot takes it, a hand or so and up again, and the goblin a little under its keg. */
const sinks = (type: string, low: number, phase: number, weight: number, bent: number) => { if (type === 'stealthGrappler') return low - .07 * seg(bent, .9, 1.35); /* on her belly she lies on the side of her boots */ if (type !== 'siegeGiant' && type !== 'powderGoblin') return low; const x = phase * 2 % 1; return low + (type === 'powderGoblin' ? .1 : .15) * weight * seg(x, .02, .2) * (1 - seg(x, .22, .62)); };
/** The same for everybody who does not fence. The giant's hand is where its blow lands, and all that weight takes its time to come back. */
/** Acts in which the boots stay where they stand and are lifted to go anywhere else. */
const ROOTED = new Set<number>([ANIM.bandage, ANIM.patient, ANIM.shoot, ANIM.repair, ANIM.sweep, ANIM.cower, ANIM.capture, ANIM.move]), rooted = (type: string, code: number) => !mounded && ROOTED.has(code) || type === 'pikeman' && (code === ANIM.wall || code === ANIM.roof) || type === 'crossbow' && (code === ANIM.wall || code === ANIM.shield) || type === 'stealthGrappler' && (code === ANIM.crank || code === ANIM.wall && !!thrower.up);
/** How far apart somebody has his legs. */
const legsOut = (type: string, code: number, p: number) => legsApart() || astraddle(type, code, p);
/** A crossbowman goes down on his knee and gets up again by his own pace, starting slowly. Everybody else as below. */
const stirs = (type: string, code: number, p: number, quick: boolean, w: Walk) => type !== 'crossbow' || code !== ANIM.wall && code !== ANIM.shield && (code !== ANIM.shoot || p >= .16) || struckDown() ? eager(type, code, p, quick, w)
  : code === ANIM.wall ? 2.5 + 5.5 * seg(p, 0, .06) : code === ANIM.shoot ? 3 + 10 * seg(p, 0, .08) : 8;
function eager(type: string, code: number, p: number, quick: boolean, w: Walk) {
  const P = w.pose; if (type === 'siegeGiant') return code === ANIM.strike || clubbing(code) ? 26 + 400 * seg(p, .1, .35) : code === ANIM.move ? 6 - 4.6 * seg(P[TY], .15, 1.4) /* the battle breaks his swing off at the end of it, and all that weight starts back slowly */ : code === ANIM.wall || code === ANIM.crank ? 13 + 200 * seg(p, .02, .1) : 13; if (type === 'pikeman' && (code === ANIM.wall || code === ANIM.roof)) return brisk(p);
  if (act.armed === 1 && P[GR] > .1) return 5; // the shock goes through him before his hand opens
  return struckDown() || type === 'sapper' && code === ANIM.strike && (hacking.on ? p > .1 : p > .36 && p < .72) ? 60 : quick && type !== 'necromancer' ? 26 : treads() < 1 ? 30 - 17 * treads() /* arms that beat the air are fast */ : w.lies ? 18 : type === 'necromancer' ? code === ANIM.wall ? 6 + 34 * seg(p, .01, .15) : 9 + 31 * seg(act.since, 2, 18) - 30 * seg(act.since, 2, 18) * clamp(Math.abs(P[GW]) * 3 + (P[GY] - 1.18) * 5, 0, 1) /* broken off in the middle of ringing, the staff has a way to come back */ : type === 'stealthGrappler' && code === ANIM.wall && !thrower.up ? 3 + 5 * seg(P[TP], .1, .6) + 400 * seg(P[TP] / J[TP], .88, 1) /* down on her belly in half a second, and then she stays with the ground */ : type === 'stealthGrappler' && code === ANIM.roof ? 2 + 11 * seg(p, 0, .12) + 400 * seg(p, .2, .42) ** 2 /* out of the crawl she gets up while the hook begins to swing */ : type === 'stealthGrappler' && code === ANIM.crank ? 13 + 45 * seg(p, .1, .35) * (1 - seg(p, .8, 1)) : code !== ANIM.move ? 13 : type === 'crossbow' ? 13 - 8 * clamp(P[TP], 0, 1) : P[RK] > .6 && P[LK] > .6 ? 7 - (type === 'stealthGrappler' ? 4 * seg(P[TP], .8, 1.3) : 0) : 4 + 9 * seg(w.rests, 0, 9) /* arms gather speed on their way back to rest */;
}
function cover(pose: Float32Array) {
  joint(boardTarget, R0, pose[BX], pose[BY], pose[BZ], pose[BP], pose[BW]);
  SH.decompose(O, boardQ, SV);
  boardTarget.decompose(T, boardTurn, V1);
  SH.compose(O.lerp(T, pose[BO]), boardQ.slerp(boardTurn, pose[BO]), SV);
}

/** A cape hangs from the shoulders of whoever stands. Of someone who lies on his side it does not stand up from his back like a board: it turns about
    the length of him until it lies flat, and sinks to the ground behind him. */
function drape(out: THREE.Matrix4, swing: number, turn: number, tilt: number) {
  const e = PV.elements, k = hypot3(e[0], e[1], e[2]), flat = 1 - seg(e[5] / k, .3, .75), side = e[1] / k, up = Math.abs(e[9] / k);
  joint(out, PV, -.14 * side * flat, .52, -.17, swing * (1 - flat), -.46 * turn * (1 - flat) + Math.atan2(side, up) * flat, -.32 * tilt * (1 - flat));
}
const wornGear = new Set<Shape>(['quiver', 'boltCase', 'bannerPole', 'oilGear']);
/** What people do with their own weapon in hand. */
const ARMED = new Set<number>([ANIM.move, ANIM.strike, ANIM.shoot, ANIM.throw, ANIM.shield, ANIM.sweep]);
/** Four metres of ash are never put down: from the wall of points to a thrust and back it is the same pike in the same hands. */
const sameArm = (type: string, was: number, code: number) => ARMED.has(was) && ARMED.has(code) || (type === 'pikeman' || type === 'crossbow') && [was, code].every(c => ARMED.has(c) || c === ANIM.wall || c === ANIM.roof || c === ANIM.cower);
const TEETH = new THREE.Vector3();
const LEG = [newLeg(), newLeg()], SOLE = [0, 0], DOWN = [0, 0], STOOD = new THREE.Matrix4(), SWAY = new THREE.Matrix4();
/** What a load does to somebody walking: how far it makes them lean forward and to the left, and how much it bends the knees. */
const LOADS = { ladder: [.24, 0, .06], shoulder: [.26, .14, .045], sack: [.13, -.1, .05], bucket: [-.08, 0, .05] };
/** Seconds for the hands to get to a new job. */
const CLOSED = new THREE.Color('#33271f'), TAKE = .3, HELD = new THREE.Vector3(), TRUNK = new THREE.Quaternion(), ARM = new THREE.Matrix4(), FACED = new THREE.Matrix4(), SQUARE = new THREE.Matrix4();
const SPOT = new Float32Array(POSE);
const LET: Fate = { tick: 0, yaw: 0, flat: 0, broken: {}, cues: [] };
const PRESS = new THREE.Matrix4(), PRESSED = new THREE.Matrix4(), SHUT = new THREE.Matrix4(), HALF = [0, 1, 2, 3].map(() => new THREE.Matrix4()), LOOSE = new THREE.Matrix4(), TUGGED = new THREE.Matrix4(), LAID = new THREE.Matrix4(), STOOP = new THREE.Matrix4();
/** Held down by a bear, he starts as each bite lands: head back, chest up, arms and knees flung. */
const startle = (k: number) => { J[TP] += .3 * k; J[HP] -= .75 * k; J[TR] += .2 * k; J[RX] -= .8 * k; J[LX] += .5 * k; J[LZ] += .6 * k; J[RH] -= .5 * k; J[RK] += .6 * k; J[LH] -= .35 * k; };
/** The leg a warg does not have lies out to its own side, clear of the snout that shakes the other one. */
const spare = (m: NonNullable<Fate['maul']>, right: boolean, tick: number) => m.dog || m.part !== (right ? 'legL' : 'legR') ? 0 : .62 * seg(tick, m.from + 6, m.from + 26);
/** How far a body is swung from side to side while a dog has hold of it. */
const worry = (f: Fate, tick: number) => { const from = f.maul!.from, u = (tick - from) / TUG; return u < 0 ? 0 : Math.sin((tick - from) * 0.78) * (u < 1 ? Math.min(1, u * 4) : Math.exp((1 - u) * 3)) + (u > 1 ? 0.7 * Math.sin((tick - from) * 0.6) * Math.exp(-(((tick - from - TUG - 34) / 11) ** 2)) : 0); };
/** Brings a blade to the point where it was parried. `shoulder` is given for a sword, which must stay within reach of the arm. */
function meet(duel: Duel, prog: number, tick: number, shoulder: number, K: number) {
  // At a parry the blades meet at one recorded point. Rotate around the
  // grip before solving the elbows so the hand follows even in slow motion.
  const mid = duel.swing ? seg(prog, .15, .34) * (1 - seg(prog, .6, .8)) : 0, met = mid > .5 ? duel.lands : duel.comes, cross = met?.result === 'parry' ? met : undefined;
  if (cross && Math.abs(tick - cross.tick) < 9) {
    GM.decompose(O, boardQ, SV);
    if (shoulder) { V1.set(-shoulder, .48, 0).applyMatrix4(PV); const far = O.distanceTo(V1), most = (UA + FA - .006) * K; if (far > most) O.sub(V1).multiplyScalar(most / far).add(V1); }
    T.fromArray(cross.pos).sub(O);
    T.y += .12;
    V1.copy(ZF).applyQuaternion(boardQ);
    const near = T.lengthSq() > .035 ? seg(T.normalize().dot(V1), .1, .5) * seg(Math.abs(2 * mid - 1), 0, .5) : 0;
    if (near) {
      boardTurn.setFromUnitVectors(V1, T).multiply(boardQ);
      // Never a wild swing of the blade to get there.
      GM.compose(O, boardQ.slerp(boardTurn, Math.min(1, .9 / Math.max(.01, boardQ.angleTo(boardTurn))) * near * (tick < cross.tick ? seg(tick - cross.tick, -9, 0) : 1 - seg(tick - cross.tick, 1, 9))), SV);
    }
  }
}
/** Turns a weapon in a falling hand until it lies along the ground: how far it reaches beyond the hand each way, and how thick the hand is. */
function layFlat(hand: THREE.Matrix4, feet: THREE.Matrix4, floor: number, landed: number, tip: number, heel: number, thick: number, along?: number, /** how far it has settled pointing out from his side, wherever the wrist turns */ aside = 0) {
  // Pivot the shaft at the wrist. Its long axis is local +Z.
  hand.decompose(O, boardQ, SV);
  T.set(0, 0, 1).applyQuaternion(boardQ);
  V1.copy(T).setY(0);
  // On its way past the vertical it comes round by his right side instead of turning end for end in one tick.
  // Someone alive rolls about, and which way his wrist points would throw the shaft round. It goes the way he lies.
  if (along !== undefined) V1.set(Math.sin(along), 0, Math.cos(along)); else { V2.setFromMatrixColumn(feet, 0).setY(0); V1.addScaledVector(V2, -.7 * (1 - landed) * clamp(1 - V1.length() / .8, 0, 1) / Math.max(1e-6, V2.length())); if (V1.lengthSq() < .001) V1.setFromMatrixColumn(feet, 1).setY(0); }
  if (aside) { V2.setFromMatrixColumn(feet, 2).setY(0).normalize().multiplyScalar(-.55); V3.setFromMatrixColumn(feet, 0).setY(0).normalize(); V1.normalize().lerp(V2.addScaledVector(V3, -.85).normalize(), aside); }
  boardTurn.setFromUnitVectors(T, V1.normalize()).multiply(boardQ);
  const reach = Math.max(-T.y * tip, T.y * heel);
  const clearance = O.y - floor - thick;
  const limit = reach > clearance ? 1 - clamp(clearance / Math.max(.001, reach), 0, 1) : 0;
  hand.compose(O, boardQ.slerp(boardTurn, along !== undefined ? landed : Math.max(landed, Math.sqrt(limit))), SV);
}
/** On its way to a rail a hand swings out in front of the shoulder, not through it. */
function toRail(there: number, s: number) { T.copy(HELD).applyMatrix4(INV).sub(V1).multiplyScalar(there).add(V1); T.z += .22 * Math.sin(PI * there); T.x += s * .1 * Math.sin(PI * there); }
/** Long things keep level as they fall, or they would stand on end halfway down. */
const long = (L: (typeof look)[string]) => L.bow ? -PI / 2 : L.right === 'axe' ? PI / 2 : 0;
/** Where a dog has pulled him to who hangs in its teeth. */
function tugged(fate: Fate, m: NonNullable<Fate['maul']>, feet: THREE.Matrix4, tick: number, apart: boolean) {
  const pull = 0.24 * ease((tick - m.from) / TUG), side = apart ? 0 : 0.11 * worry(fate, tick); return TUGGED.makeTranslation(Math.sin(m.toward) * pull + Math.cos(m.toward) * side, 0, Math.cos(m.toward) * pull - Math.sin(m.toward) * side).multiply(feet);
}
/** Which side a break is bent to: a rock bends one knee and elbow the wrong way, plain to see. Out here to keep draw small. */
/** How far down what lands on them presses them: a rock all but to the ground. */
const flatness = (f: Fate) => f.slow === ROCK ? Math.min(.82, f.flat! * 1.2) : f.flat!;
const sided = (f: Fate, limb: 'legL' | 'legR' | 'armL' | 'armR', s: number) => f.slow === ROCK || limb.startsWith('leg') && f.broken![limb] === f.landed ? s : 0;
/** Where what he has in hand is: on its way to or from his back, or in the hand. A mason takes his hammer straight up in his hand. */
function heldAt(type: string, L: Parameters<typeof onBack>[2], slung: number, code: number, hand: THREE.Matrix4, low: { drawn?(hand: THREE.Matrix4): THREE.Matrix4 | null | undefined } | null | undefined) {
  return slung && code !== ANIM.repair && !(type === 'mason' && code === ANIM.work) ? onBack(M3, type, L, slung, hand) : low?.drawn?.(hand) ?? hand;
}
/** Where a slung hammer is drawn: nowhere while both hands push an engine, at his belt, head up, while they hold a stone. Out here to keep draw small. */
function stowedAt(right: string, slung: number, code: number, carries: string, lying: { old?: unknown } | null | undefined, arms: THREE.Matrix4) {
  if (lying?.old) return null; const at = lying ? HR : arms;
  if (right === 'hammer' && act.cue === 'stone' && !carries && (code === ANIM.work || code === ANIM.repair)) { // at a hole he hangs it there and takes it back with his hand, a few frames each way
    const w = act.at < 40 ? seg(act.at, 9, 17) : 1 - seg(act.at, 62, 71); if (w <= 0) return at; joint(M3, PV, -.25, -.22, .02, -PI / 2); if (w >= 1) return M3;
    at.decompose(O, boardQ, SV); M3.decompose(T, boardTurn, V1); return M3.compose(O.lerp(T, w), boardQ.slerp(boardTurn, w), SV);
  }
  return !slung || right !== 'hammer' || code === ANIM.work ? at : code === ANIM.push ? null : code === ANIM.repair && carries ? joint(M3, PV, -.25, -.22, .02, -PI / 2) : at;
}
export class PeopleArt {
  equipped = false;
  private readonly fitting = new THREE.Matrix4();
  dwarfKit = (kind:string, joint:THREE.Matrix4, name:string) => {
    this.put(kind === 'demolitionist' ? 'shards' : kind === 'mountainMage' ? 'runes' : name as 'axeL' | 'axeR', joint, null);
  };
  readonly blood = new BloodHistory();
  private wheat = false;
  look = 0;
  private guardTrim = GUARDS.map(() => new Batch(new THREE.BufferGeometry(), { cap: 8 }));
  private actors = Object.fromEntries([...Object.keys(LOOK).filter(k => k !== 'orcbow' && k !== 'longbow' && k !== 'blackKnight'), 'goodwife', 'warg', ...ORCS].map(name => [name, new ActorBatch()]));
  /** People walk, jog and limp with recorded motion. ?gait=classic keeps the older steps, to compare. */
  recorded = typeof location === 'undefined' || new URLSearchParams(location.search).get('gait') !== 'classic';
  private gait = new Gait();
  /** Only find out where the boots would be by now, and draw nothing. */
  /** Whose eyes the camera sits behind. */ eyes: { id: string; m: THREE.Matrix4; on: boolean } | null = null;
  /** Notes where that head is, then leaves it out of the picture. */
  private looks(owner?: string) { SKULL.copy(M1); const e = this.eyes; if (!e || e.id !== owner) return; e.m.copy(M1); e.on = true; M1.scale(SV.setScalar(1e-3)); }
  rehearsing = false; /** The logs that lie about. */ logs?: Trunks;
  group = new THREE.Group(); /** where the last torch drawn burns, if it was one */ torch: THREE.Vector3 | null = null; private tv = new THREE.Vector3(); /** and the one that lights a fuse with it */ brand: THREE.Vector3 | null = null; private bv = new THREE.Vector3(); /** blood and gore */ gore = false; /** fewer pieces */ reduced = false; private ws: readonly Wound[] = NONE; private tick = 0; private b = {} as Record<Shape, Batch>; private cord = new Batch(cordGeo(), { cap: 64, cast: false });
  /** Set by the painter for the one drawn next: how they ride, how many knives they have left, whether the keg has gone up. */
  astride: Astride | undefined; /** how far each leg is out to its side */ private splay = 0; /** held by the shoulders */ aloft = false; /** bats in his face */ beset: Beset | undefined; /** on fire, see ablaze.ts */ blaze: Blaze | undefined; knives = 3; keg = true; /** how big the flame at `torch` is */ glow = .14;
  /** What only the reinforcements carry. A: the thing in the right hand. */
  private gear(type: string, code: number, prog: number, A: THREE.Matrix4, K: number, down: boolean, gait: number, amp: number, time: number, seed: number) {
    const held = (s: Shape, m: THREE.Matrix4) => this.put(s, m, null);
    const l = this.astride?.lance; if (l?.held) { const bite = pen.bite; pen.bite = biteOf(l.bend); held('lance', shortens(joint(M3, rests(feet0, GM, l.rest, M3), 0, -l.bend * Math.sin(.9 / 3.7 * PI), 0), l.slide)); pen.bite = bite; }
    else if (l?.broke && l.gone < STUB) held('lanceButt', GM);
    else if (this.astride?.spear) held('longSpear', joint(M3, GM, 0, 0, this.astride.spear.slide));
    else if (type === 'necromancer') { // the bell hangs straight down from the crook and swings after every move
      const own = down ? this.low?.over : undefined, sway = own !== undefined ? 1.5 * own ** 3 + .4 * (1 - own) * Math.sin(time * 14) : .3 * amp * Math.sin(gait - .8) + .05 * Math.sin(time * 1.9 + seed * 9) - knells(code, prog); joint(M3, A, 0, -.074, .701); O.setFromMatrixPosition(M3);
      if (!down || own !== undefined) { B3.setFromMatrixColumn(own ? A : feet0, code === ANIM.wall ? 0 : 2).normalize(); V1.set(0, Math.cos(sway), 0).addScaledVector(B3, Math.sin(sway)); B1.crossVectors(B3, V1).normalize().negate(); B2.crossVectors(V1, B1); M3.makeBasis(B1, B2, V1).setPosition(O).scale(SV.setScalar(K)); } held('toll', M3);
    } else if (type === 'stealthGrappler') {
      const casts = code === ANIM.roof, spin = casts && prog < .55;
      if (spin) { const [w, r] = whirled(prog); O.setFromMatrixPosition(HR); B1.setFromMatrixColumn(feet0, 1).normalize(); B2.setFromMatrixColumn(feet0, 2).normalize(); V1.set(0, 0, 0).addScaledVector(B1, -Math.cos(w)).addScaledVector(B2, Math.sin(w)); V2.copy(O).addScaledVector(V1, r * K); pen.tint(CORD); span(this.cord, O, V2, .008); QW.setFromUnitVectors(ZUP, V1); held('hook', M3.compose(V2, QW, SV.setScalar(K))); }
      else if (!casts && code !== ANIM.work) held('hook', joint(M3, PV, .19, .02, .02, PI / 2 + amp * .5 * Math.sin(gait * 2 - 1.2), 0, .2 + amp * .25 * Math.sin(gait - 1.2)));
      for (let i = 0; i < this.knives - +!!thrower.armed; i++) held('dagger', joint(M3, PV, -.13 + .045 * i, .03, .135, PI / 2 + .15, 0, .1 * (i - 1))); if (thrower.armed) held('dagger', joint(M3, HR, 0, -.02, .02, -.3));
    } else if (type === 'powderGoblin' && this.keg) { const k = heaves(gait, amp); held('keg', joint(M3, PV, k[0], k[1], -.27, k[2], k[3], k[4])); this.fuse(code === ANIM.wall ? prog : 0); if (!down) this.brand = this.bv.set(0, 0, .47).applyMatrix4(A); }
    else if (type === 'sapper' && !down) { this.torch = this.tv.set(0, .32, .155).applyMatrix4(SKULL); /* on his helmet, wherever he looks */ this.glow = .035; }
  }
  /** The fuse of the keg at M3, so far into the act: out of the bung, up and over to the hand that lights it. */
  private fuse(p: number) {
    const burnt = p < CAUGHT ? 0 : .02 + .98 * clamp((p - CAUGHT) / (.97 - CAUGHT), 0, 1);
    O.set(-.03, .16, 0).applyMatrix4(M3); V1.set(-.05, .3, -.02).applyMatrix4(M3); V2.set(-.13, .36, .06).applyMatrix4(M3); const at = 2 * (1 - burnt); pen.tint(CORD);
    if (at > 1) { span(this.cord, O, V1, .008); V1.lerp(V2, at - 1); span(this.cord, O.set(-.05, .3, -.02).applyMatrix4(M3), V1, .008); } else span(this.cord, O, V1.lerp(O, 1 - at), .008);
    if (burnt) { this.torch = this.tv.copy(V1); this.glow = WICK; }
  }
  private drawTrim(actor: ActorBatch) {
    const i = this.look;
    if (!i || !(GUARDS[i][5] || GUARDS[i][6])) return;
    const trim = this.guardTrim[i];
    if (!trim.mesh.geometry.index) {
      const g = guardGear(i)!;
      trim.install({ geometry: g, materials: [fx] }); level(trim, 'trim_' + i);
      g.dispose();
    }
    pen.r = pen.g = pen.b = 1;
    trim.put(actor.joint(1, M2));
  }
  get gearing() { return this.b; }
  /** Something of theirs that has left the hand. */
  hurled(s: 'hook' | 'dagger' | Part, m: THREE.Matrix4) { this.put(s, m, null); } line(a: THREE.Vector3, b: THREE.Vector3) { pen.tint(CORD); span(this.cord, a, b, .011); }
  constructor() { for (const k in shapes) this.b[k as Shape] = new Batch(shapes[k as Shape](), { cap: 48, mat: k === 'cape' || k === 'banner' ? fxCloth : k in fittings ? fxSmooth : undefined, cast: !['sash', 'wrap', 'quiver', 'rope', 'cuff', 'whiskers', 'boltCase', 'quarrel', 'mask', 'smock', 'arrow', 'band', 'stain', 'stump', 'shard', 'gob', 'chunk', 'water', 'splash', 'horn', 'gears', 'greatsword', 'hammerFaces', 'toolRoll'].includes(k) }); this.group.add(...this.all.map(b => b.mesh));
    for (const b of Object.values(this.actors)) b.stain = new StainLayer('actor', this.blood.stamp);
    for (const [name,b] of Object.entries(this.b)) if (receivesBlood(name)) b.stain = new StainLayer(name,this.blood.stamp);
  }
  installKit(kit: import('./retinue.ts').Retinue) {
    { const { pavise } = this.b, g = pavise.mesh.geometry; if (!g.index) { g.setIndex(inOrder(g)); level(pavise, 'made_pavise'); } } // made here and not in the kit, and the finest thing in a crowd of crossbowmen
    const paint = (m?: THREE.Material) => { if (m && m.name in SHIELDS && !m.userData.lbLooks) { m.userData.lbLooks = true; paintShield(m, SHIELDS[m.name]); } };
    fitKit(kit, 'person', this.b, (_, { materials }) => materials.forEach(paint));
    for (const s of ['heater', 'round', 'tower'] as const) paint((this.b[s].mesh.material as THREE.Material[])[0]);
    this.wheat = kit.has('person_sheaf');
  }
  install(models: import('./retinue.ts').Retinue) {
    for (const name of Object.keys(this.b) as Shape[]) {
      const model = models.get(name);
      if (model) this.b[name].install(model);
    }
  }
  /** The batch somebody is drawn in. */ model(type: string, seed: number) { return this.actors[actorName(type as UnitKind, seed)] as ActorBatch | undefined; }
  get all() { return [...Object.values(this.b), this.cord, ...Object.values(this.actors), ...this.guardTrim]; }
  private put(s: Shape, m: THREE.Matrix4, c: THREE.Color | null, j = 1) { if (c) pen.tint(c, j); else pen.r = pen.g = pen.b = 1; this.b[s].put(m); }
  /** Everything that sticks in or is tied round one stretch of a limb. m is the limb, y0 to y1 the stretch, r its thickness. */
  private marks(part: string, seg: number, m: THREE.Matrix4, y0: number, y1: number, r: number, deep = 1) {
    for (const w of this.ws) {
      if (w.part !== part || w.tick > this.tick || w.last && !this.last) continue; /* the blow that kills shows as they go down from it, not a moment before */ const k = w.tick * 13 + Math.round(w.yaw * 50), h = hash(k, 3); if (seg >= 0 && +(h > 0.55) !== seg) continue; const y = y0 + (y1 - y0) * hash(k, 5), c = Math.cos(w.pitch), age = this.tick - w.tick;
      DV.set(Math.sin(w.yaw) * c, Math.sin(w.pitch), Math.cos(w.yaw) * c); pen.r = pen.g = pen.b = 1;
      if (w.old) { this.band(m, y, r, w.how === 'burn'); continue; } const stuck = w.how === 'arrow';
      if (stuck) { QW.setFromUnitVectors(YUP, DV); PW.copy(DV).multiplyScalar(-r * 0.25); PW.y += y; pen.r = pen.g = pen.b = 1; this.b.arrow.put(M3.multiplyMatrices(m, M3.compose(PW, QW, SV.setScalar(0.85 / Math.max(1, SV.setFromMatrixColumn(m, 0).length()) /* a big body does not make the arrow in it any longer */)))); }
      if (w.how === 'burn') { pen.tint(CHAR); this.blot(m, y, r, 0.1); } else if (this.gore && part === 'head' && !stuck) this.gash(m, y, r, h); else if (this.gore) { pen.tint(part !== 'body' ? CLOT /* bright, it lies on a thin limb as a flat red plate */ : age > 900 ? DRY : RED); this.blot(m, y, r, stuck && part === 'head' ? .022 /* it is no plate on his brow */ : (stuck ? 0.06 : 0.1) + Math.min(0.05, age * 0.0002), deep); if (!stuck && age > 30) { y - 0.1 > y0 && this.blot(m, y - 0.08, r, 0.05, deep); } } else if (!stuck) this.band(m, y, r, false);
    }
  }
  private band(m: THREE.Matrix4, y: number, r: number, dark: boolean) { pen.r = pen.g = pen.b = dark ? 0.75 : 1; QW.identity(); this.b.band.put(M3.multiplyMatrices(m, M3.compose(PW.set(0, y, 0), QW, SV.set(r * 1.14, 0.105, r * 1.14)))); }
  /** A face is small: a cut and what runs down from it, three dark streaks and no patch over all of it. */
  private gash(m: THREE.Matrix4, y: number, r: number, h: number) {
    pen.tint(CLOT); const a = Math.atan2(DV.x, DV.z);
    for (let i = 0; i < 3; i++) { const b = a + (i - 1) * (.26 + .12 * h), long = [.03, .052, .022][i]; DV.set(Math.sin(b), 0, Math.cos(b)); QW.setFromUnitVectors(ZF, DV); PW.copy(DV).multiplyScalar(r * .95).setY(y + .02 * h - long * .7 * i); this.b.stain.put(M3.multiplyMatrices(m, M3.compose(PW, QW, SV.set(.011 - .002 * i, long, .02)))); }
  }
  private blot(m: THREE.Matrix4, y: number, r: number, size: number, /** a chest is not as deep as it is wide */ deep = 1) { size = Math.min(size, r * 0.8); DV.y *= 0.3; DV.normalize(); QW.setFromUnitVectors(ZF, DV.negate()); PW.copy(DV).multiplyScalar(r * 0.93); PW.z *= deep; PW.y += y; this.b.stain.put(M3.multiplyMatrices(m, M3.compose(PW, QW, SV.set(size, size * 1.25, size * (deep < 1 ? .25 : .5))))); }
  private killers = new Map<string, Wound[]>(); private read?: readonly Wound[]; private seen = -1;
  /** What a log, a deck or a rock carries away from those it crushed. d is half its size. */
  smears(id: string, r: Recording, tick: number, p: THREE.Vector3, q: THREE.Quaternion, d: readonly number[], rock: boolean) {
    const wounds = r.wounds!; if (this.read !== wounds || this.seen !== wounds.length) { this.read = wounds; this.seen = wounds.length; this.killers.clear(); for (const w of wounds) if (w.last && w.how === 'blow') { const l = this.killers.get(w.by); if (l) l.push(w); else this.killers.set(w.by, [w]); } }
    const all = this.killers.get(id); if (!all) return;
    // logs lie along any of their sides, and decks have one thin one
    const long = d.indexOf(Math.max(...d)), thin = d.indexOf(Math.min(...d)), s = (long + 1) % 3, u = (long + 2) % 3, flat = d[thin] * 2.5 < d[0] + d[1] + d[2] - d[long] - d[thin];
    for (const w of all) { if (w.tick > tick) break; const f = fateAt(r, w.id, tick), from = !f?.flat ? w.tick + (rock && f?.burst ? 3 : 0) /* a skull has to give first */ : rock || f.falls ? f.pressed ?? Infinity : f.slow ? w.tick + 6 : w.tick; if (tick < from /* not before it is on them */ || w.part === 'head' && rock && closed(f)) continue; /* a neck broken without a wound leaves nothing on the stone */ const hit = this.touched(r, w, from), part = clamp(hit.getComponent(long) / d[long], -.42, .42), turned = Math.atan2(hit.getComponent(u), hit.getComponent(s)); pen.tint(tick - w.tick > 900 ? DRY : RED); if (rock && parted(f) && !f!.flat) sprayed(r, w, indexOf(r).slot.get(id)!, tick, d[0], m => this.b.stain.put(M3.compose(p, q, SV.setScalar(1)).multiply(m)));
      for (let i = 0; i < (this.reduced ? 6 : rock ? 30 : 34); i++) {
        // one cluster of drops for each of them, thick in the middle
        const c0 = w.tick * 13 + Math.round(w.yaw * 50) + w.id.length, c = rock ? c0 + (i % 3) * 61 : c0, k = c0 + i * 7 + 1, far = hash(k, 3), a = turned + (hash(k, 1) - .5) * 6.28, y = clamp(part + (hash(k, 2) - .5) * .8 * far / d[long], -.46, .46), size = (.014 + .05 * (1 - far) * hash(k, 7)) * (rock ? 1.4 : 1.1);
        if (rock) { const lump = i % 3; DV.copy(hit).normalize(); for (let n = 0; n < 3; n++) DV.setComponent(n, DV.getComponent(n) + (lump ? .8 * (hash(c, 1 + n) - .5) : 0) + (hash(k, 4 + n) - .5) * .9 * far); const on = this.onRock(w, i, d[0], size * 1.5); this.b.stain.put(M3.compose(p, q, SV.setScalar(1)).multiply(on)); continue; } // round where it touched
        else if (flat) { const face = i % 2 ? 1 : -1; for (let n = 0; n < 3; n++) PW.setComponent(n, n === thin ? d[n] * face * .51 : d[n] * clamp(hit.getComponent(n) / d[n] + (hash(k, 4 + n) - .5) * .4 * far, -.46, .46)); DV.set(0, 0, 0).setComponent(thin, face); }
        else { DV.set(0, 0, 0).setComponent(s, Math.cos(a)).setComponent(u, Math.sin(a)); PW.copy(DV).multiplyScalar(d[s] * .97).setComponent(long, y * d[long]); }
        QW.setFromUnitVectors(ZF, DV); this.b.stain.put(M3.compose(p, q, SV.setScalar(1)).multiply(PRESS.compose(PW, QW, SV.set(size, size * 1.9, .012))));
      } }
  }
  private stoned = new WeakMap<Wound, THREE.Matrix4[]>();
  /** Where drop i of a wound lies on the rock that made it, in the direction DV. It stays there, so it is worked out once. */
  private onRock(w: Wound, i: number, r: number, size: number) { let l = this.stoned.get(w); if (!l) this.stoned.set(w, l = []); return l[i] ??= onStone(DV.normalize(), r, size); }
  /** Where whoever it was stood when it hit them, seen from the thing itself. Logs and decks are measured by their whole length. */
  private touched(r: Recording, w: Wound, tick: number) {
    let at = this.spots.get(w); if (at) return at; const ix = indexOf(r), a = ix.slot.get(w.by), b = ix.slot.get(w.id), fi = frameAt(r, tick);
    this.spots.set(w, at = new THREE.Vector3()); if (a === undefined || b === undefined || !pose(r, b, tick, fi, SPOT)) return at;
    at.set(SPOT[0], SPOT[1], SPOT[2]); if (pose(r, a, tick, fi, SPOT)) { at.sub(O.set(SPOT[0], SPOT[1], SPOT[2])); if (tick > w.tick) at.y = Math.min(at.y, -.15); /* it lies on them */ at.applyQuaternion(QW.set(SPOT[3], SPOT[4], SPOT[5], SPOT[6]).invert()); } return at;
  }
  private spots = new WeakMap<Wound, THREE.Vector3>();
  /** Keep the impact in shield space so the handle follows recoil and turns. */
  private caught(m: THREE.Matrix4, w0: number, h0: number) {
    pen.r = pen.g = pen.b = 1;
    for (const w of this.ws) {
      if (w.part !== 'shield' || w.tick > this.tick) continue;
      const k = w.tick * 13 + Math.round(w.yaw * 50), x = hash(k, 3) - .5, y = hash(k, 5) - .5;
      const knife = caughtKnife(w);
      DV.set(-x * .5, Math.sin(w.pitch) + y * .3, -1).normalize();
      QW.setFromUnitVectors(knife ? ZUP : YUP, DV);
      PW.set(x * w0, y * h0, .02);
      if (knife) PW.addScaledVector(DV, -.195); // bury the last 55 mm of steel
      this.b[knife ? 'dagger' : 'arrow'].put(M3.multiplyMatrices(m, M3.compose(PW, QW, SV.setScalar(knife ? 1 : .85))));
    }
  }
  /** How far a body that has lain long enough has gone into the ground, and all that came off it. */ sink = 0;
  /** Whoever is drawn now is not to be seen: see unseen in painter.ts. */ hidden = false;
  /** What was heard since the last picture. Whoever plays them empties it. */
  readonly noises: Noise[] = [];
  /** How far the legs of somebody who has just come off a wall still hang free. */ slack = 0; /** a death for two has taken over from him, see headsman.ts */ paired = false; /** A troll or a giant with a pack of dogs at him. */ brawl?: import('./brawl.ts').Brawl;
  /** Where and when the siege giant's feet last came down: x, y, z, tick. Steps found out unseen count too, so that their dust is there after a jump. */
  readonly trod: number[][] = [];
  private treads(x: number, y: number, z: number) {
    const all = this.trod, t = this.tick; for (let i = all.length; i--;) if (Math.abs(all[i][3] - t) > 400) all.splice(i, 1);
    if (!all.some(p => Math.abs(t - p[3]) < 12 && hypot2(p[0] - x, p[2] - z) < .3)) all.push([x, y, z, t]);
  }
  noise(what: Noise['what'], type: string, x: number, y: number, z: number, speed: number) { if (what === 'step' && type === 'siegeGiant') this.treads(x, y, z); if (this.rehearsing || this.noises.length > 63) return; this.noises.push({ what, type, x, y, z, speed }); if (type === 'necromancer' && what === 'step' && cane.u < .3) this.noises.push({ what, type: 'staff', x, y, z, speed }); }
  readonly dogJaws = new Map<string,THREE.Matrix4>(); /** legs of giants and heads of wargs, for the dwarfs who strike at them */ drawn?: Drawn;
  /** The teeth of each warg, by its name. Wargs are drawn before anyone they hold. */
  private jaws = new Map<string, THREE.Matrix4 & { ghost?: number }>();
  /** The muzzle of the bear that has the next person drawn on the ground. */ nose?: THREE.Vector3;
  /** What the warg about to be drawn has hold of. */
  hunt?: Hunt; /** How a dead warg came down. */ dying?: Dying; /** Whether this warg only waits for a way in. */ waits = false; /** How far somebody has looked up at a rock that comes down on him, 0 to 1. */ dread = 0; /** How far a warg that is knocked over but lives has gone down on its side, 0 to 1. */ spill = 0; /** Ticks since the paw of a zombie bear struck him dead and threw him back. */ mauled?: number; /** 1 while a dying body drops through the air. */ air = 0; /** The same while it hangs limp over a rail and slides off it. */ slump = 0; /** The same for someone alive who has been thrown: which moment of it, and how much. */ whirl = [0, 0, 0]; /** How high over the ground whatever crushes them still is. */ over = 0; /** The deck they hold up. */ roof?: Roof; /** The wound that ended whoever is about to be drawn. */ last: Last; private bite: Bite = { at: new THREE.Vector3(), reach: 0, shake: 0, carry: 0, haul: 0, yank: 0, back: 0, thick: false };
  /** Where something that came off is by now: thrown the way of the blow, one bounce, then lying still. `up` is the height it left from; `lay` turns its long side to the ground. */
  private thrown(out: THREE.Matrix4, w: Fate, up: number, K = 1, i = 0, lay = PI / 2, push = 1, roll = 0, spin = 1 + Math.floor(hash(w.tick * 17 + Math.round(w.yaw * 50) + i * 101, 4) * 2)) {
    const { x, y, z, a, u, key: k } = tossed(w, this.tick, up, K, i, push); const arm = !i && w.off?.startsWith('arm');
    // a shield a warg knocks up has turned over once by the middle of its way and comes down flat, or it would be seen to stand on its point
    EW.set(arm ? lay * Math.min(1, u * 2.2) /* swung out level and round, it never stands on end in the air */ : spin ? (lay + PI * spin) * (i === 33 && (w.maul || w.flat) ? Math.min(1, u * 1.7) : u) : lay + (lay ? .75 : -.5) * Math.sin(PI * Math.min(1, u * 1.25)), arm ? a + 2.6 * (1 - u) * (w.off === 'armR' ? 1 : -1) : spin ? a : a + (lay ? 2.4 : w.half && w.swung ? .9 * Math.sin(w.yaw) /* flat round him, it would go through him */ : roll < 0 || w.slow === 6 || w.half && w.driven ? 1.5 * PI /* a bow, or whatever a log knocked loose, comes to lie across: end on it would seem to stand upright */ : 2 * PI /* it ends pointing away from them */) * u, (hash(k, 5) - 0.5) * (1.4 * Math.sin(PI * u) + (i === 33 ? .16 * u : 0) /* no two in one plane */) + roll * u, 'YXZ');
    return out.makeRotationFromEuler(EW).scale(SV.setScalar(K)).setPosition(x, y - this.sink, z);
  }
  /** A head rolls on over the ground about its own middle, and an arm turns until its elbow bends along the ground: any other way the hand sticks up. */
  private settles(out: THREE.Matrix4, f: Fate, up: number, K: number) {
    if (f.off?.startsWith('arm')) return out.multiply(M3.makeRotationY((f.off === 'armR' ? -PI : PI) / 2 * ease((this.tick - (f.gone ?? f.tick)) / 36)));
    if (f.burst) return this.rocks(out, f, up, K);
    if (f.off !== 'head') return out; const { a, rolls } = tossed(f, this.tick, up, K); if (!rolls) return out;
    V1.set(0, .12, 0).applyMatrix4(out); return out.premultiply(M3.makeTranslation(-V1.x, -V1.y, -V1.z)).premultiply(M3.makeRotationAxis(V2.set(Math.cos(a), 0, -Math.sin(a)), -rolls)).premultiply(M3.makeTranslation(V1.x, V1.y, V1.z));
  }
  /** An empty helmet does not stand on its rim: it tips over onto its open side, rocks and lies still, crown up. */
  private rocks(out: THREE.Matrix4, f: Fate, up: number, K: number) {
    const on = (this.tick - f.tick) / 60 - tossed(f, this.tick, up, K).T, e = out.elements; if (on <= 0) return out; const by = ease(on / .3);
    V1.set(0, .195, 0).applyMatrix4(out); V2.set(e[6], 0, -e[4]).normalize();
    return out.premultiply(M3.makeTranslation(-V1.x, -V1.y, -V1.z)).premultiply(M3.makeRotationAxis(V2, -1.35 * by - .25 * Math.sin(on * 14) * Math.exp(-5 * on))).premultiply(M3.makeTranslation(V1.x, V1.y - .014 * K * by, V1.z));
  }
  /** Where a severed part is: thrown, or in the jaws that tore it off until they let it fall. */
  private severed(out: THREE.Matrix4, f: Fate, up: number, K: number) {
    const m = f.maul; if (!m) { this.thrown(out, f, up, K);
      if (f.seat) { // off a neck it leaves as it sat on that and goes over once in the air about its own middle, and more and more askew, so that it never stands on that neck again but comes to lie on its cheek: about its neck it would bob up and down and seem to hang there
        const { x, y, z, a, u, rolls } = tossed(f, this.tick, up, K), round = (2.5 * PI - rolls) * u; QW.fromArray(f.seat.q); V1.set(0, .12 * K, 0).applyQuaternion(QW).multiplyScalar(1 - u); boardTurn.setFromAxisAngle(YUP, a + PI).invert().multiply(QW);
        boardQ.setFromEuler(EW.set(-round, a + PI, 1.3 * ease(u), 'YZX')).multiply(QW.identity().slerp(boardTurn, 1 - ease(u))); return out.compose(V1.add(V2.set(x, y - this.sink, z)), boardQ, SV.setScalar(K)).multiply(M3.makeTranslation(0, -.12, 0)); }
      return this.settles(out, f, up, K); }
    const socket = m.dog ? this.dogJaws.get(m.by) : this.jaws.get(m.by);
    // it lies across the teeth by its middle and swings a little behind the head
    if (this.tick < m.drop && socket && !m.dog) {
      const half = f.off?.startsWith('leg') ? .2 : f.off?.startsWith('arm') ? .24 : 0, lag = .34 * wring(f, this.tick - 3) + .1 * Math.sin(this.tick * .16); // no wider, or one end of it would go into the neck
      // it keeps the angle it was torn off at, and only then swings round across them
      const firm = 1 - ease((this.tick - f.tick - KEEP + 24) / 18), torn = 1 - ease((this.tick - f.tick) / 16); joint(M3, socket, 0, 0, .02 * K * firm, .3 * lag, lag - .75 * torn, .1 + .2 * firm + .4 * lag);
      return (half ? joint(out, joint(out, M3, half * K, 0, 0, 0, 0, -PI / 2), 0, 0, 0, 0, -PI / 2, 0) : joint(out, M3, 0, -.2 * K, .06, 0, .4, .2)).scale(SV.setScalar(K));
    }
    if (this.tick < m.drop && socket) return joint(out, socket, 0, f.off?.startsWith('arm') ? 0.2 * K : f.off?.startsWith('leg') ? 0.16 * K : 0, 0, 0, f.off?.startsWith('leg') ? PI / 2 : 0).scale(SV.setScalar(K));
    const [x, g, z] = f.at ?? [0, -9, 0], s = Math.max(0, this.tick - m.drop) / 60, at = m.spot ?? [x, z, 0];
    const mid = !m.spot || m.dog || f.off === 'head' ? 0 : .4 * K; // the head hangs a little to that side as it lets go, and the jaws had it by its middle
    return out.makeRotationFromEuler(EW.set(PI / 2, at[2] + PI / 2, 0, 'YXZ')).scale(SV.setScalar(K)).setPosition(at[0] + mid * Math.cos(at[2]), g + Math.max(0.085, (m.dog ? .64 : .85) - 4.9 * s * s) - this.sink, at[1] - mid * Math.sin(at[2]));
  }
  /** The pole of a banner that is no longer carried upright. */ private pole?: THREE.Matrix4;
  /** It topples from upright, the way it is thrown, faster and faster until it lies. */
  /** Where the standard is that nobody has in hand. lies: 1 once he is down, less as he goes over. */
  private poleAt(w: Walk, fate: Fate | undefined, K: number, floor: number | undefined, lies: number) {
    if (fate && !this.lay) return this.poleOf(fate, K, standard(w));
    return this.pole = w.code === ANIM.crawl ? trails(standard(w), PV, K) : floor === undefined ? standard(w) : laidPole(floor, K, seg(lies, .1, .5));
  }
  private poleOf(fate: Fate, K: number, from: THREE.Matrix4) { this.pole = this.thrown(POLE, fate, 1, K, 57, PI / 2, .7); const { a, u } = tossed(fate, this.tick, 1, K, 57, .7), way = V1.set(Math.sin(a), 0, Math.cos(a)); T.setFromMatrixPosition(POLE); POLE.makeRotationAxis(V2.set(way.z, 0, -way.x), PI / 2 * u * u).multiply(M3.makeRotationY(fate.at?.[3] ?? a)).decompose(V1, boardTurn, SV); /* out of the lean it was carried at */ from.decompose(V1, boardQ, V2); const k = ease((this.tick - fate.tick) / 9); POLE.compose(V1.lerp(T, k), boardQ.slerp(boardTurn, k), SV.setScalar(K)); POLE.elements[13] += .2 * POLE.elements[9]; /* it was carried behind the back: lying, it would hang that far over the grass */ return POLE; }
  /** The whole hoist follows the pole, however far that has gone over, and the fly the wind. It stays on it, and lies on the ground beside it. */
  private flag(pole: THREE.Matrix4, windYaw: number, K: number, c: THREE.Color) {
    V1.set(0, 1.78, -.2).applyMatrix4(pole); B2.setFromMatrixColumn(pole, 1).normalize(); const over = 1 - seg(Math.abs(B2.y), .1, .6);
    B1.set(Math.cos(windYaw), 0, -Math.sin(windYaw)); B3.crossVectors(B1, B2); if (over) B3.y += (B3.y < 0 ? -1 : 1) * over; B3.normalize(); // down, it spreads on the grass and never stands on its edge, whatever the wind
    B1.crossVectors(B2, B3); B3.crossVectors(B1, B2); V1.y += .03 * over;
    M3.makeBasis(B1, B2, B3).setPosition(V1).scale(SV.setScalar(K)); this.put('banner', M3, c);
  }
  /** Nobody keeps hold of anything through this: it leaves from wherever the hand was and comes to lie flat. */
  private letGo(at: THREE.Matrix4, f: Fate, K: number, i: number, lay: number, roll: number, spin: number, gone = 1) {
    f = f.whole ?? f; // it left the hands at the blow, whatever came off later
    // whoever drops from a height keeps hold of it until they hit the ground
    const falls = fell(f); if (falls && this.tick < f.landed!) return;
    const reels = !falls && !f.maul && !f.flat && !f.flung && !parted(f) && f.neck! > f.tick + 20; if (reels && !f.gives) return; // nor does one who is still on his feet let go
    LET.tick = falls ? f.landed! : f.maul ? f.maul.from : reels ? f.neck! : f.tick; LET.yaw = f.yaw; LET.at = falls ? f.fell : reels ? f.gives : f.at; LET.moats = f.moats; LET.walls = f.walls; LET.maul = f.maul; LET.swung = f.swung; LET.driven = f.driven; LET.flung = f.flung; LET.half = f.half; LET.hung = f.hung; LET.burst = f.burst; LET.slow = f.slow; LET.slips = f.slips || !!this.shot && i === 71 && !this.lost;
    // a warg's head comes in under the shield and knocks it up and out of its way
    const butted = i === 33 && f.maul && !f.maul.dog, /* the shield of somebody cut in two drops: thrown up it would hang beside him through the whole of it */ drops = i === 33 && f.half, u = gone * ease((this.tick - LET.tick) / (butted ? 4 : i === 33 && f.driven ? 2.7 : f === this.lost?.fate ? 12 : LET.slips ? 10 : 6)); this.thrown(M3, LET, (falls ? .25 : LET.slips ? .85 : drops ? .3 : butted ? 1.05 : f === this.lost?.fate && f.up || .85) * K, K, i, lay, falls ? .8 : reels ? .3 : drops ? f.driven ? .4 /* short of where the chest comes down */ : .85 : butted ? 1.7 : f === this.lost?.fate ? .4 : LET.slips ? .25 : i === 71 && f.off === 'head' && !f.flung ? .3 /* nothing struck it: it drops beside him, not after the head */ : .85, roll, falls ? 0 : spin);
    if (reels) { const s = (this.tick - f.neck!) / 60, y = Math.max(0, .72 - 4.9 * s * s); M3.makeRotationFromEuler(EW.set(Math.min(.55, y), f.gives![3], roll, 'YXZ')).scale(SV.setScalar(K)).setPosition(f.gives![0], f.gives![1] - this.sink + .045 * K + y, f.gives![2]); } // it slips out of his fingers and falls where he held it, the heavy end first
    if (i === 33 && this.roof && boardOver(at, M3, this.roof, this.tick, f.at![1] - this.sink, f.at![3], K)) return;
    at.decompose(O, boardQ, SV); M3.decompose(T, boardTurn, SV); at.compose(O.lerp(T, u), boardQ.slerp(boardTurn, u), SV); if (falls && i !== 33) slideOff(at, PV, T, K, u);
    if (i === 71 && this.logs?.n) liftOff(at, this.logs, .95 * K);
  }
  /** What was knocked out of his hand while he lives, and how much of it is still on the ground. */ lost?: Lost;
  /** What a dead man held falls beside him, unless he had lost it before. */
  private disarmed(L: (typeof look)[string], fate: Fate, K: number, slung: number) {
    if (!this.lost) this.letGo(L.bow ? HL : HR, fate, K, 71, 0, long(L), 0);
    if (L.shield) { if (!slung && fell(fate)) SH.copy(HL).multiply(STRAPPED); /* it hangs on his forearm all the way down, wherever that goes */ this.letGo(SH, fate, K, 33, PI / 2, 0, 1); }
  }
  /** Bits of whoever it was, thrown wide and left lying. */
  private chunks(w: Fate, n: number, up = 1.1) {
    if (this.reduced) n = Math.ceil(n / 3);
    // mostly scraps and a lump or two, no two alike
    for (let i = 1; i <= n; i++) { const k = w.tick + i * 7, h = hash(k, 7), size = 0.3 + 1.2 * h * h;
      this.put(hash(k, 9) < 0.55 ? 'gob' : 'chunk', this.thrown(M3, w, up * (0.86 + 0.2 * hash(k, 6)), 1, i, PI / 2, 1.3).scale(SV.set(size * (0.8 + 0.7 * hash(k, 8)), size, size * (0.7 + 0.5 * hash(k, 5)))), null); }
  }
  /** Knocked over the way the weight was going, sooner than the battle tips them: a log sweeps the legs along with it, a deck comes straight down. It ends where the battle leaves them. */
  private laid(feet: THREE.Matrix4, floor: number, f: Fate, K: number) {
    const e = feet.elements, log = (f.slow ?? 0) > 3, on = this.tick - f.tick, a = Math.atan2(e[8], e[10]) + f.yaw + (log ? PI : 0); if (this.roof) return this.driven(feet, floor, f, K, a, this.lies = crushedDown(this.roof, this.tick));
    if (f.slow === ROCK && !f.burst && f.off !== 'head' && f.at) return this.driven(feet, floor, f, K, a, this.lies = Math.max(clamp((1.35 - this.over / K) / .93, 0, 1) /* first he folds up over his boots */, ease((on - 6) / 44)));
    const by = Math.min(ease((on + 1) / (log ? 17 : 11)), Math.max(1 - seg(this.over / K, .35, 1.7), f.slow ? log ? ease((on - 2) / 32) : ease((on - 6) / 44) : ease((on - spent(f)) / 34))); // only the deck itself lays them down under it, unless they are past standing
    return this.tipped(feet, floor, K, a, by);
  }
  /** How far whoever a rock came down on lies down already. */ private lies = 0;
  /** Under a rock nobody tips over like a plank: they stay over their feet, folding, until it has them down (see buckles), and then come to lie where the battle has them. */
  private driven(feet: THREE.Matrix4, floor: number, f: Fate, K: number, a: number, by: number) {
    const e = feet.elements, x = this.roof?.x ?? e[12] + e[4] * .87, z = this.roof?.z ?? e[14] + e[6] * .87;
    STOOP.makeRotationY(f.at![3]).scale(SV.setScalar(hypot3(e[4], e[5], e[6]))).setPosition(x, floor, z); if (by <= 0) return STOOP;
    this.tipped(feet, floor, K, a, 1).decompose(O, boardQ, SV); STOOP.decompose(V1, boardTurn, V2);
    // out from under a deck he goes over about his middle, which stays where it is: about his boots, folded up as he is, he would be thrown forwards and pulled back
    if (this.roof) { const half = .87 * K; O.add(V3.set(0, half, 0).applyQuaternion(boardQ)); V1.y += half; V1.lerp(O, by); boardTurn.slerp(boardQ, by); return STOOP.compose(V1.sub(V3.set(0, half, 0).applyQuaternion(boardTurn)), boardTurn, SV); }
    return STOOP.compose(V1.lerp(O, by), boardTurn.slerp(boardQ, Math.min(by * 1.5, .66 + .34 * by)), SV); // the back leans away as fast as the rock comes down and no faster, or there would be air between them
  }
  /** A warg that has a leg pulls it out from under them: on their back in half a second, however long the battle takes to tip them, and the rest of the way with it once the leg is off.
      One that has an arm drags them over onto the side of that arm. Whoever is down stays down, also when the battle still has them half on their feet. */
  private felled(feet: THREE.Matrix4, floor: number, f: Fate, K: number) {
    const m = f.maul; if (!m || m.dog || m.part === 'body' || m.part === 'head') return feet; const arm = m.part[0] === 'a';
    const held = Math.sin((f.at?.[3] ?? 0) + (m.part[3] === 'L' ? PI / 2 : -PI / 2) - m.toward) < 0 ? -1 : 1;
    return this.tipped(feet, floor, K, m.toward + (arm ? held * 1.8 : PI), seg(this.tick, m.from - (arm ? 1 : 3), m.from + 28) /* for good: the way the battle has them lie is up to half a turn from this, and nothing is there to turn them any more */, arm);
  }
  /** Laid down by this much, the head towards `a`. */
  private tipped(feet: THREE.Matrix4, floor: number, K: number, a: number, by: number, /** straight that way, whatever the battle does with them */ held = false) {
    const e = feet.elements, tall = .9 * K, up = V1.set(e[4], e[5], e[6]).normalize(); by *= 1 - seg(-up.y, .15, .9); // whoever drops off an edge head first is left to it: laid down, they would turn end for end in one tick as they came past plumb
    if (by <= 0) return feet;
    const x = e[12] + up.x * tall, z = e[14] + up.z * tall;
    const own = held ? .1 : 2, lead = held ? 1 : .3 * (1 - by);
    // the head falls towards the log that takes the feet, or away from a rock
    T.set(up.x * own + Math.sin(a) * lead, .001, up.z * own + Math.cos(a) * lead); if (T.x * T.x + T.z * T.z < 1e-4) T.set(Math.sin(a), 0, Math.cos(a)); T.setY(0).normalize();
    const tip = Math.acos(clamp(up.dot(T), -1, 1)) * by, axis = V2.crossVectors(up, T); if (axis.lengthSq() < 1e-6) return feet;
    LAID.makeRotationAxis(axis.normalize(), tip); LAID.multiply(M3.makeTranslation(-x, -(e[13] + up.y * tall), -z));
    const high = mix(e[13] + up.y * tall, Math.min(e[13] + up.y * tall, floor + .17 * K), by); return LAID.premultiply(M3.makeTranslation(x, high, z)).multiply(feet);
  }
  /** Squashed towards the floor and spread sideways, all joints with it. */
  private pressed(feet: THREE.Matrix4, floor: number, by: number) {
    const e = feet.elements, wide = 1 + by * 0.35, low = 1 - by;
    return PRESSED.multiplyMatrices(PRESS.makeScale(wide, low, wide).setPosition(e[12] * (1 - wide), floor * (1 - low), e[14] * (1 - wide)), feet);
  }
  private limpHead(m: THREE.Matrix4, chest: THREE.Matrix4, P: ArrayLike<number>, n: ReturnType<typeof snapped>) { joint(m, chest, 0, .58, .01, (P[HP] - P[TP] * .5) * (1 - n.by), P[HW] * (1 - n.by) + n.yaw, n.roll).multiply(M3.makeRotationY(n.turn)); }
  /** Where a warg has its teeth and what it does with them, for drawWarg. Gives back where it stands, turned to what it holds. */
  private bites(h: Hunt, f: Fate, feet: THREE.Matrix4, tick: number) {
    // It faces what it has hold of, then turns with the rest of the body.
    const from = f.maul!.from, end = f.off ? f.tick : from + WRING, e = feet.elements, dx = h.x - e[12], dz = h.z - e[14], aim = Math.atan2(dx, dz), by = aim - Math.atan2(e[8], e[10]);
    const turn = faces(h, by) * (1 - ease((tick - end) / 22)) * ease((tick - from + 4) / 6);
    if (Math.abs(turn) > 0.01) feet = TUGGED.copy(feet).multiply(M3.makeRotationY(turn));
    const bite = this.bite; bite.haul = haul(f, tick) * (1 - ease((tick - end) / 6)); bite.shake = wring(f, tick); bite.back = backed(f, Math.min(tick, end)); bite.yank = f.off ? ease((tick - end + 1) / 4) * (1 - ease((tick - end - 5) / 20)) : 0;
    bite.thick = f.maul!.part === 'body' || f.maul!.part === 'head';
    const far = muzzle(hypot2(dx, dz), f, tick), side = (bite.thick ? .18 : f.maul!.part[0] === 'l' ? .21 : .1) * bite.shake;
    bite.at.set(e[12] + Math.sin(aim) * far + Math.cos(aim) * side, e[13] + gripHeight(f, tick), e[14] + Math.cos(aim) * far - Math.sin(aim) * side);
    bite.reach = Math.min(1, (tick - from + 2) / 4) * (1 - ease((tick - end) / 14)); bite.carry = f.off ? ease((tick - end) / 10) : 0;
    return feet;
  }
  private mine = '';
  /** What a troll has lost while it fought on. */ maimed: readonly Loss[] = []; /** How one without a leg goes down that dies. */ low?: { apply(J: Float32Array, /** as he was drawn last */ was?: ArrayLike<number>): void; /** whether it has the last word, over what he does in a fight too */ late?: boolean; /** what it does to his recorded walk */ strides?(): void; /** how far its limbs already ease into what they do next, as anybody's do */ loose?: number; /** what he carried, once it goes its own way, and how far that has gone */ drawn?(held: THREE.Matrix4): THREE.Matrix4; over?: number; /** how far the weapon in his hand has settled on the ground, pointing out from his side */ aside?: number }; /** Whether he already lay on the ground when he was killed. */ lay = false;
  private torn(part: string) { return this.maimed.some(l => l.off === part); }
  /** Where the leg of a giant is, for the dwarfs. Apart from draw(), which has to stay small. */
  private shown(owner: string, type: string, n: number) {
    if (!this.drawn || this.rehearsing || !HULKS.has(type)) return; let at = this.drawn.get(owner); if (!at) this.drawn.set(owner, at = Array.from({ length: 6 }, () => new THREE.Vector3())); at[n].setFromMatrixPosition(M1); at[n + 1].setFromMatrixPosition(M2); at[n + 2].set(0, -.4, 0).applyMatrix4(M2);
  }
  /** A warg, in whatever it does. Kept out of draw(), which has to stay small. */
  private beast(feet: THREE.Matrix4, code: number, prog: number, w: Walk, speed: number, time: number, seed: number, flop: number, ws: readonly Wound[], tick: number, duel: Duel | undefined, fate: Fate | undefined, owner: string | undefined) {
      const h = this.gore ? this.hunt : undefined; let bite: Bite | undefined;
      if (h?.fate) { feet = this.bites(h, h.fate, feet, tick); bite = this.bite; if (h.holding) { code = ANIM.move; prog = 0; speed = 0; flop = 0; } }
      drawWarg(this.b, feet, code, prog, w.d, speed, time, seed, flop, ws, tick, this.actors.warg.start('warg', undefined, this.look), bite, duel?.swing ? clamp(1.5 - Math.max(duel.gap, 1.37 * (duel.short ?? 0) /* a dwarf and it stand that far apart, see standOff() */), 0, .75) : 0, this.spill, w.phase, this.waits, fate?.flat ? undefined : this.dying, fate?.flat || fate?.half ? undefined : panics(this.blaze, 'warg', code, tick ? tick / 60 : time, seed));
      if (owner) this.muzzled(owner, feet); const rig = this.actors.warg.beast; if (this.mine && rig && fate?.off) { const p = openAt(rig, fate.off, SPOTTED); STUMPS.set(this.mine, { x: p.x, y: p.y, z: p.z, tick }); } // it bleeds from where that is drawn
      if (fate?.flat) this.chunks(fate, 5, 0.5);
  }
  /** Keeps where the teeth of this warg are drawn: for whoever hangs in them, and for the blood that runs out of them. */
  private muzzled(owner: string, feet: THREE.Matrix4) {
    const beast = this.actors.warg.beast; if (this.drawn && beast) this.drawn.set(owner, ['head', 'neck1', 'chest', 'hips'].map(j => beast.at[beast.id[j]].clone().applyMatrix4(feet)));
    let j = this.jaws.get(owner); if (!j) this.jaws.set(owner, j = new THREE.Matrix4()); j.copy(maw); j.ghost = pen.ghost;
    if (this.mine) STUMPS.set(owner + ' jaws', { x: j.elements[12], y: j.elements[13], z: j.elements[14], tick: this.tick });
  }
  private raw(m: THREE.Matrix4, part = '') {
    this.put('stump', m, this.gore ? null : CLOSED); if (!this.mine) return; if (!this.torn(part)) part = ''; let at = STUMPS.get(this.mine + part); if (!at) STUMPS.set(this.mine + part, at = { x: 0, y: 0, z: 0, tick: 0 });
    const e = m.elements; at.x = e[12]; at.y = e[13]; at.z = e[14]; at.tick = this.tick;
  }
  /** A raw end at the joint. A scanned body folds the rest of the limb into it. */
  private sever(m: THREE.Matrix4, scanned: boolean, part?: string) { if (scanned) M3.copy(m).scale(SV.setScalar(1.3)); this.raw(scanned ? M3 : m, part); if (scanned) m.scale(SV.setScalar(1e-3)); }
  private lowerHalf(actor: ActorBatch, name: string, type: string, cloth: THREE.Color, pelvis: number, P: Float32Array) {
    this.actors[name].start(name, type === 'villager' || type === 'zombie' ? cloth : undefined, this.look, type === 'longbow' || this.black);
    actor.shut(joint(M3, R0, 0, pelvis + 0.02, 0)); actor.bone(0, joint(M3, R0, 0, pelvis + 0.05, 0).scale(SV.set(0.62, 0.05, 0.8)));
    actor.bone(4, HALF[0]); actor.shin(true, HALF[1], P[RA]); actor.bone(8, HALF[2]); actor.shin(false, HALF[3], P[LA]);
  }
  /** The part that came off is the same scanned body with everything else folded away. */
  private loosePart(fate: Fate, lost: string, name: string, cloth: THREE.Color | undefined, K: number, longbow: boolean) {
    const actor = this.actors[name], m = fate.maul, up = partHeight(fate), r = lost === 'armR' || lost === 'legR';
    // It no longer stands out as one of ours, and the blood has left it.
    const { r: red, g: green, b: blue, heat, ghost } = pen; pen.heat = 0; if (m && this.tick < m.drop) pen.ghost = Math.max(ghost, this.jaws.get(m.by)?.ghost ?? 0); pen.r *= 0.7; pen.g *= 0.62; pen.b *= 0.62;
    this.severed(LOOSE, fate, up * K, K); actor.start(name, cloth, this.look, longbow); actor.shut(LOOSE);
    if (lost === 'head') {
      actor.bone(1, LOOSE);
      if (name === 'guard') this.drawTrim(actor);
    }
    else if (lost === 'legL' || lost === 'legR') actor.shin(r, LOOSE, 0);
    else { actor.bone(r ? 2 : 6, LOOSE); joint(M2, LOOSE, 0, -UA, 0, -0.35); actor.elbow(r, M2, -0.35); actor.bone(r ? 10 : 11, joint(M3, M2, 0, -FA, 0)); if (name !== 'zombie') actor.bone(r ? 12 : 13, joint(M3, M3, 0, -0.045, 0)); }
    this.put('stump', joint(M3, LOOSE, 0, 0, 0, PI).scale(SV.setScalar(lost.startsWith('arm') ? 1.45 : 1.2)), null);
    pen.r = red; pen.g = green; pen.b = blue; pen.heat = heat; pen.ghost = ghost;
  }
  /** A broken limb lies turned about the break, flat along the ground. m is the lower part, upper the part it hangs from. */
  private snapped(m: THREE.Matrix4, upper: THREE.Matrix4, since: number, key: number, /** which leg, of someone whose legs broke as they came down on them: one shin is folded right round and the other a third as far */ side = 0) {
    const e = m.elements, x0 = e[12], y0 = e[13], z0 = e[14], worst = hash(key - side, 1) < .5 ? -1 : 1, u = upper.elements, turn = (side ? Math.sign(side * (e[4] * u[2] - e[6] * u[0])) : hash(key, 1) < 0.5 ? -1 : 1) * (side ? side === worst ? 2.15 : -.78 : 1.15 + hash(key, 2) * 1.1) * ease(since / 9);
    m.premultiply(M3.makeRotationY(turn)).setPosition(x0, y0, z0);
  }
  /** The bone that comes through where a limb is broken. */
  private shard(upper: THREE.Matrix4, y: number, key: number, s: number, f: Fate) {
    // under a log it comes through one of the two legs and not out of both side by side
    if (y < -.3 && f.slow === 6 && s > 0 === hash(f.tick, 31) < .5 && f.broken.legL! + f.broken.legR! < Infinity) return;
    bared(joint(M3, upper, 0, y, 0), s, (y < -.3 ? .6 : 1.2) + .2 * hash(key, 3)); M3.scale(SV.setScalar(.2 + .8 * ease((this.tick - f.tick) / 14))) /* it works its way out */; if (this.logs?.n) shunned(M3, this.logs); this.put('shard', M3, null); }
  /** What the next person drawn has of a ladder that is carried. */
  grasp: Hold | undefined;
  // What follows is kept out of draw: past a certain size a browser no longer speeds a function up, and draw is close to it.
  /** The string of a crossbow and its bolt, on the way from the case into the groove too. B: the stock. */
  private drawString(B: THREE.Matrix4, P: Float32Array, code: number, prog: number, K: number) {
    if (code === ANIM.wall) { if (prog > aim.WINDING[2]) { code = ANIM.shoot; prog = aim.laying(prog); } } else if (code === ANIM.shield) code = ANIM.move;
    const d = tautness(code, P);
    const pull = STRING * d, tip = aim.together(.37, pull), back = .345 - aim.GIVE * pull;
    V1.set(tip, 0.034, back).applyMatrix4(B); V2.set(-tip, 0.034, back).applyMatrix4(B); V3.set(0, 0.045, .335 - pull).applyMatrix4(B); pen.tint(CORD); span(this.cord, V1, V3, 0.0065); span(this.cord, V3, V2, 0.0065);
    const loading = code === ANIM.shoot && prog > .55, fetched = loading && prog >= aim.BOLT[0] && prog < aim.BOLT[1];
    if (d > 0.9 && (code === ANIM.move || (code === ANIM.shoot && (!loading || prog >= aim.BOLT[1])))) { joint(M3, B, 0, 0.048, 0.085); this.put('quarrel', M3, null); }
    else if (fetched) {
      // Out of the case point down and over into the groove, held behind the head.
      const u = seg(prog, aim.BOLT[0] + .01, aim.BOLT[1]);
      joint(M3, B, 0, .048, .085).decompose(PW, boardQ, SV); joint(M3, PV, 0, 0, 0, PI / 2 + .1).decompose(O, boardTurn, SV);
      V3.setFromMatrixPosition(HR); QW.slerpQuaternions(boardTurn, boardQ, u);
      O.set(0, -.02, -.05).multiplyScalar(K).applyQuaternion(QW).add(V3).lerp(PW, seg(u, .8, 1));
      this.put('quarrel', M3.compose(O, QW, SV), null);
    }
  }
  /** How far the bow is on its way from the hand to the back. */
  slung = 0;
  set fetching(by: number) { fetching = by; }
  /** A bow in the left hand or across the back, its string, and the arrow while a hand has it. */
  private drawBow(dyed: THREE.Color, P: Float32Array, free: boolean, shooting: boolean, led: boolean, prog: number, K: number, fireArrow: boolean, over = 0, stave = 1) {
    const bite = pen.bite, nocked = shooting && prog >= aim.NOCK && prog < aim.LOOSE;
    // Carry by the wrapped centre, which sits 7 cm off the mesh origin.
    // Sling across the back outside the quiver when both hands are busy.
    if (free) bowOnBack();
    else {
      joint(M3, HL, 0, .07, 0);
      if (led && P[GL] > .001) {
        // Turn it from the way it is carried to the way it is held, always in the hand.
        M3.decompose(O, boardQ, SV); GM.decompose(O, boardTurn, SV); boardQ.slerp(boardTurn, seg(P[GL], 0, 1));
        M3.compose(V1.setFromMatrixPosition(HL).add(O.set(0, .07, 0).multiplyScalar(K).applyQuaternion(boardQ)), boardQ, SV);
      }
      const back = Math.max(this.slung, over); if (back) { M3.decompose(V1, boardQ, SV); bowOnBack().decompose(O, boardTurn, SV); M3.compose(V1.lerp(O, back), boardQ.slerp(boardTurn, back), SV); }
    }
    if (stave !== 1) M3.scale(SV.set(1, 1, stave));
    const B = GM.copy(M3), age = prog - aim.LOOSE;
    if (nocked) V3.setFromMatrixPosition(HR); else V3.set(0, .13 + (shooting && age >= 0 ? .067 * Math.sin(age * 118) * Math.exp(-age * 24) : 0), 0).applyMatrix4(B);
    const pull = clamp(nocked ? V1.copy(V3).applyMatrix4(M3.invert()).y - .13 : shooting && age >= 0 ? .05 * Math.exp(-age * 60) * Math.cos(age * 190) : 0, -.05, .6);
    pen.bite = aim.bentBow(pull); this.put('bow', B, null); if (this.equipped && stave > 1) this.put('horn', B, null); pen.bite = bite;
    const tip = aim.together(.66, pull, aim.YIELD), give = .13 + aim.YIELD * pull;
    V1.set(0, give, tip).applyMatrix4(B); V2.set(0, give, -tip).applyMatrix4(B);
    pen.tint(CORD); span(this.cord, V1, V3, .009); span(this.cord, V3, V2, .009);
    if (nocked || shooting && prog >= aim.GRAB && prog < aim.NOCK) {
      // The same arrow mesh used for impacts, with its nock at the fingers from the quiver on.
      V3.setFromMatrixPosition(HR); DV.set(-.045, -.07, .065).applyMatrix4(B).sub(V3).normalize();
      if (!nocked) {
        // Up out of the quiver, then the point swings out past the arm and over the bow, where it can be seen, not down along the body.
        const u = seg(prog, .115, aim.NOCK);
        DV.multiplyScalar(u * u).addScaledVector(V1.set(.43, -.9, 0).transformDirection(PV), (1 - u) * (1 - u)).addScaledVector(V1.set(-1.1, .15, 1.1).transformDirection(PV), 2 * u * (1 - u)).normalize();
      }
      QW.setFromUnitVectors(YUP, DV);
      PW.copy(V3).addScaledVector(DV, .8 * K);
      if (fireArrow && prog > .34) this.torch = this.tv.copy(PW);
      this.put('arrow', M3.compose(PW, QW, SV.setScalar(K)), dyed);
    }
  }
  /** What is heard of somebody who shoots or winds a crossbow back. */
  private heard(w: Walk, type: string, code: number, prog: number, feet: THREE.Matrix4) {
    const winds = type === 'crossbow' && code === ANIM.wall; if (code !== ANIM.shoot && !winds || !prog) { w.shot = 0; return; }
    const what = winds ? aim.wheel(w.shot, prog) : aim.heard(type === 'crossbow', w.shot, prog), e = feet.elements;
    if (what) this.noise(what, type, e[12], e[13] + (winds ? .6 : 1), e[14], 0); w.shot = prog;
  }
  /** The shield a crossbowman stands behind, and his windlass: on the butt while he winds, else at his left hip. arms: the crossbow. */
  private behindShield(w: Walk, feet: THREE.Matrix4, arms: THREE.Matrix4, code: number, speed: number, prog: number, K: number, ticks: number, down: boolean, floor: number) {
    const fell = down ? seg(prog * 60, 3, 30) : 0;
    if (!down) { w.paved = clamp(w.paved + (stands(code, speed) ? -ticks : ticks) / 26, 0, 1); joint(M3, feet, 0, 0, 0, 0, 0, 0, K); paviseAt(SH, M3, PV, w.paved); w.stood.copy(SH); w.stands = w.paved < .5; }
    else if (w.paved > .5) paviseAt(SH, feet, PV, 1); else { if (ticks > 60 || !w.stands) { const e = feet.elements; M3.makeRotationY(Math.atan2(-e[2], e[0])).setPosition(e[12], floor, e[14]); joint(w.stood, M3, 0, 0, .1 * K, -.08, 0, 0, K); w.stands = true; } topples(SH, w.stood, prog * 60, floor); }
    this.put('pavise', SH, null); this.put('prop', joint(M3, SH, 0, PROP.y, PROP.z, PROP.out * (1 - Math.max(w.paved, fell))), null); if (this.ws.length) this.caught(joint(M2, SH, 0, .7, .06), .5, .9);
    const on = code === ANIM.wall ? seg(prog, .01, .075) * (1 - seg(prog, aim.WINDING[1] + .01, aim.WINDING[1] + .075)) : 0; joint(M2, PV, .15, -.03, -.17, PI / 2, 0, .75);
    if (on) { joint(M3, arms, 0, WINDLASS.y, WINDLASS.z); M2.decompose(O, boardQ, SV); M3.decompose(T, boardTurn, SV); M2.compose(O.lerp(T, on), boardQ.slerp(boardTurn, on), SV); }
    this.put('windlass', M2, null); this.put('cranks', joint(M3, M2, 0, 0, 0, PI + cranks.turn), null);
    if (this.equipped) this.put('gears', M3, null);
    if (on < .99) return;
    pen.tint(CORD); const nock = .335 - STRING * clamp(w.pose[GS], 0, 1); for (const x of [-.03, .03]) span(this.cord, V1.set(x, .01, WINDLASS.z).applyMatrix4(arms), V2.set(x * .7, .045, nock).applyMatrix4(arms), .005);
  }
  /** The spot a hand holds, into T in the frame of the chest: on the grip, on the string while it is hauled back, or in the bolt case. */
  private held(type: string, r: boolean, code: number, P: Float32Array, slide: number) {
    const s = r ? -1 : 1;
    if (type === 'crossbow') crossbowGrip(T, s, code, P);
    else if (type === 'knight') T.set(0, 0, r ? 0 : -0.14);
    else if (type === 'guard') T.set(0, 0, P[GS]);
    else if (LOOK[type as keyof typeof LOOK]?.right === 'sword' || type === 'torch') T.set(0, 0, 0); else if (type === 'necromancer') T.set(0, 0, r ? 0 : P[PL]);
    else if (type === 'siegeGiant') {
      if (club.on || club.fetching || blow.tool === 'log') onClub(T, r, P[PR], P[PL]);
      else if (code === ANIM.setStone) {
        // Cup the sides so the lower wrist clears the ground on release.
        T.set(r ? -.16 : .10, r ? -.03 : -.078 * seg(P[GY], .17, .43), r ? 0 : -.085);
      } else underStone(T, r, P[GY]);
    }
    else if (usesShaft(type)) T.set(0, 0, haft(type)[r ? 0 : 1]);
    else if (code === ANIM.carry) T.set(-.045, -.09, .19);
    else if (code === ANIM.throw || code === ANIM.water) T.set(s * .175, .035, 0);
    else if (LOOK[type as keyof typeof LOOK]?.bow) T.set(r ? -.012 : 0, r ? .13 + P[SX] : -.07, r ? .065 : 0); else T.set(0, 0, r ? .12 - slide : -.28 - .3 * slide);
    T.applyMatrix4(GM).applyMatrix4(INV);
    if (!r) return;
    if (type === 'crossbow') {
      if (P[GB] > .01) { const by = Math.min(1, P[GB]); T.lerp(O.set(-.216, .127, .014), by); if (code === ANIM.wall) { T.x -= .16 * Math.sin(PI * by); T.z += .06 * Math.sin(PI * by); } }
      if (P[SX] > .01) T.lerp(O.set(-.02, .075, .2).applyMatrix4(GM).applyMatrix4(INV), Math.min(1, P[SX]));
    } else if (LOOK[type as keyof typeof LOOK]?.bow && P[GS] < .999) T.lerp(O.set(P[SYY], P[SZ], P[SR]), 1 - Math.max(0, P[GS]));
  }
  /** World targets for the next pair of hands, for pushing and first aid. */
  ram?: RamGrip;
  lowerForRam = false;
  leansOn?: readonly [THREE.Vector3, THREE.Vector3];
  private leaning(P: Float32Array, busy: unknown) { const on = busy ? undefined : this.leansOn; this.leansOn = undefined; if (on) P[GR] = P[GL] = 1; return on; }
  private onto(on: readonly [THREE.Vector3, THREE.Vector3], right: boolean) { T.copy(on[right ? 0 : 1]).applyMatrix4(INV); }
  /** A stone in somebody's hands, for the painter to draw with the others. */
  stone?: THREE.Matrix4;
  /** Where the shaft in somebody's hands was as they were last drawn. */
  get shaft() { return GM; }
  private burdened(none: boolean, /** still on the standard as he gets down, see crawling.ts, or as he goes for his sword */ lets: boolean) { this.stone = undefined; if (none || this.astride) burden.what = ''; else if (lets) burden.what = 'pole'; return burden.what; }
  private fits(what: string, P: Float32Array, K: number, shoulder: number) { if (!burden.wide && what !== 'pole') fitShaft(P[PR], P[PL], K, shoulder); }
  /** Where a hand is on it, into T in the frame of the chest: one each side of a stone, or along a shaft. */
  private onLoad(s: number, P: Float32Array) {
    if (Math.abs(P[PR] - P[PL]) < .1 && burden.wide) T.setFromMatrixColumn(R0, 0).multiplyScalar(s * burden.wide).add(O.setFromMatrixPosition(GM));
    else T.set(0, 0, s < 0 ? P[PR] : P[PL]).applyMatrix4(GM);
    T.applyMatrix4(INV);
  }
  /** Centre the rock between the palms, even when elbow reach is limited. */
  private inPalms(lift: Lift, prog: number, K: number) {
    const take = seg(prog, 0.14, 0.24) * (1 - seg(prog, 0.82, 0.92));
    O.setFromMatrixPosition(HR).lerp(T.setFromMatrixPosition(HL), 0.5);
    O.y += 0.035 * K;
    O.lerp(lift.source, 1 - take);
    lift.matrix.makeScale(1, 1, 1).setPosition(O).scale(SV.setScalar(mix(lift.radius, 0.166, take)));
  }
  /** What is held besides weapons and the usual tools. */
  private goods(seed: number) { return this.wheat && seed * 31 % 1 > .72 ? 'sheaf' : seed * 31 % 1 < .5 ? 'load' : 'bag'; }
  private lugs(what: string, type: string, seed: number, w: Walk, K: number, j: number) {
    if (what === 'stone') this.stone = STONE.copy(GM).scale(SV.setScalar(burden.wide * K / GM.getMaxScaleOnAxis()));
    else if (what === 'sack') this.put(type === 'villager' ? this.goods(seed) : 'bag', GM, null);
    else if (what === 'log') { this.put('axe', GM, null); joint(M3, SQUARE, -.3, .12, .92, 0, PI / 2, 0, 1.15); this.put('load', M3, null); }
    else if (what !== 'pole') this.put(what as 'axe', GM, null);
    else { joint(M3, GM, 0, 0, 0, PI / 2); w.held.copy(PV).invert().multiply(M3.multiply(M2.makeTranslation(0, -.1, .2))); const at = standard(w); this.put('bannerPole', this.pole = w.code === ANIM.crawl ? trails(at, PV, K) : at, null); }
  }
  /** What a villager has in hand. */
  private tools(code: number, prog: number, seed: number, P: Float32Array, digs: boolean) {
    if (code === ANIM.water || code === ANIM.throw) {
      this.put('bucket', GM, null);
      const pouring = code === ANIM.throw;
      if (prog < (pouring ? .4 : .7)) this.put('water', GM, null);
      // The throw ends on the douse tick. Let the leading edge of the
      // splash arrive then, with a little spray trailing the lip.
      if (pouring) for (let i = 0; i < 12; i++) {
        const age = (prog - .36 - i * .006) / .14;
        if (age < 0 || age > 1) continue;
        const lateral = (hash(i, 3) - .5) * (.19 + .24 * age);
        joint(M3, R0, P[GX] + lateral, P[GY] + .065 + age * (.57 - .82 * age),
          P[GZ] + .17 + age * (1.18 + .31 * hash(i, 8)), 0, 0, 0, 1.45 - age * .75);
        this.put('splash', M3, null);
      }
    } else if (code === ANIM.repair) this.put('mallet', HR, null);
    else if (code === ANIM.carry) this.put(this.goods(seed), GM, null);
    else if (digs && (code === ANIM.work || code === ANIM.strike)) this.put('mattock', GM, null);
  }
  /** The linen on the forearm in M2: wound onto the one, unrolled from the hand of the other. Kept out of `draw`, which must stay small (tests/shooting.test.ts). */
  private bandaged(code: number, prog: number) {
    if (code !== ANIM.patient && code !== ANIM.bandage) return;
    const wrapped = seg(prog, .2, .69);
    if (code === ANIM.patient && wrapped > .01) {
      // Wind along the arm from the wrist, keeping the inner edge fixed.
      joint(M3, M2, 0, -FA + .04 + .07 * wrapped, 0);
      const radius = .77 + .11 * wrapped;
      this.put('dressing', M3.scale(SV.set(radius, wrapped, radius)), null);
    } else if (code === ANIM.bandage && wrapped < .99) {
      this.put('dressing', joint(M3, M2, 0, -FA - .045, 0, 0, 0, 0, .68 * (1 - wrapped)), null);
    }
  }
  /** A skirt hangs from the hips and shortens as they sink. */
  private skirted(P: Float32Array, pelvis: number, walked: number, speed: number, colour: THREE.Color | null, j: number) {
    const up = (pelvis - 0.24) / (HIP - 0.24);
    joint(M3, R0, 0, pelvis, 0, P[TP] * 0.3 - clamp(-P[RH] - P[LH], 0, 2) * 0.22, P[TY] * 0.5, Math.sin(walked * 4.6) * 0.04 * clamp(speed, 0, 1)); M3.scale(SV.set(1 + (1 - up) * 0.3, up, 1 + (1 - up) * 0.75)); this.put('skirt', M3, colour, j);
  }
  /** The upper half of a body cut in two slides off the legs. R0 is where the feet are, PV the hips. */
  private halve(fate: Fate, tick: number, pelvis: number, K: number, sword: boolean, floor?: number) {
    // The legs hang from the feet and the chest from PV, so the cut is just PV leaving.
    const e = R0.elements, u = clamp((tick - fate.tick) / 32, 0, 1), a = (fate.at?.[3] ?? Math.atan2(e[8], e[10])) + fate.yaw, far = (fate.driven ? 2.1 : 1.15) * K * (1 - (1 - u) ** 2);
    joint(M2, R0, 0, pelvis + 0.01, 0).scale(SV.set(1.08, 1, 0.84)); this.put('waist', M2, null); if (sword) this.put('scabbard', sheath(M3, K, tick - fate.tick + .01, fate, floor), null); // the belt stays with the legs
    const p = PV.elements, x = p[12], y = p[13], z = p[14]; PV.premultiply(M3.makeRotationY((fate.yaw < 0 ? -1 : 1) * 1.25 * u)).setPosition(x + Math.sin(a) * far, dropped(fate, y, tick, K), z + Math.cos(a) * far);
    // it tips over the way it slides from the very first tick
    const tips = (fate.driven ? 1.05 : .68) * Math.sin(PI * Math.min(1, u * 1.35)); PV.multiply(M3.makeRotationX(tips * Math.cos(fate.yaw))); if (!fate.driven) PV.multiply(M3.makeRotationZ(-tips * Math.sin(fate.yaw)));
    joint(M2, PV, 0, -0.05, 0, PI).scale(SV.set(1.02, 1, 0.8)); this.put('waist', M2, null); this.chunks(fate, 9, 0.95 * K);
  }
  /** Where the neck is of whoever was just drawn out of a row, and how the back is turned. */
  back(id: string, backs: import('./riding.ts').Backs) { const { chest, neck } = this.gait.w; backs.set(id, { neck: new THREE.Vector3().setFromMatrixPosition(neck), turn: new THREE.Quaternion().setFromRotationMatrix(M1.extractRotation(chest)) }); }
  // These two stand outside draw, which must stay small enough for the browser to speed up.
  private faces(feet: THREE.Matrix4, w: Walk, type: string, code: number, prog: number, ticks: number, flop: number, free: boolean, fences: boolean) {
    // They may be told to face another way from one moment to the next. Let the body come round, unless it holds on to
    // something, or did so until now. A blow still lands exactly where it is aimed.
    const e = feet.elements, yaw = Math.atan2(e[8], e[10]) - (this.brawl?.turn ?? 0) /* that comes round by itself */, by = Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw));
    if (w.fresh || ticks > 30 || !free || !w.free) w.behind = w.spin = w.leads = 0;
    else {
      // Rolling on the ground is no turn: the heading of a lying body flips over by itself.
      if (flop < .05 && ((type === 'zombie' || !fences && type !== 'ladder') && Math.abs(w.behind) > .1 /* still coming round to the last one */ || comesRound(type, shielded(type, code, prog) ? ANIM.shield : code, Math.abs(by), fences, ticks))) w.behind -= by;
      const most = (code === ANIM.strike || code === ANIM.shoot || code === ANIM.sweep) && prog < .56 ? PI * (1 - seg(prog, .3, .5)) : PI;
      turnRound(w, ticks, most, type === 'siegeGiant' ? .034 : type === 'troll' ? .075 : .13);
      if (Math.abs(w.behind) > .01) feet = FACED.makeRotationY(w.behind * (1 - (this.brawl?.w ?? 0))).premultiply(feet); else w.behind = 0;
    }
    w.yaw = yaw; w.free = free;
    return feet;
  }
  /** The clips of a pack fight take over the legs from however he stands or walks. */
  private seized(brawl: import('./brawl.ts').Brawl, actor: NonNullable<PeopleArt["actors"][string]>, P: ArrayLike<number>, pelvis: number, strides: boolean, solved: boolean) {
    const k = brawl.w, gait = this.gait; gait.act(brawl.feet, brawl.row, k, strides);
    for (const [i, s] of [-1, 1].entries()) {
      const r = s < 0, leg = LEG[i]; if (!solved) { thigh(leg.thigh, P, s, pelvis, this.splay); joint(leg.shin, leg.thigh, 0, -.41, 0, r ? P[RK] : P[LK]); leg.toe.copy(leg.heel.copy(actor.boot(leg.shin, r ? P[RA] : P[LA]))); }
      gait.steps(r, leg, k);
    }
    return gait;
  }
  /** Apart from draw() as well: what an arrow or a blade has made of him is let down onto the ground, and jumps off it once more. */
  private lays(prog: number, root: THREE.Matrix4, P: ArrayLike<number>, pelvis: number, floor: number, K: number, t: number, soles: number, held: Fate | undefined, tick: number) { if (this.ridden) { lands(this.ridden, root, P, pelvis, floor, K); return 0; } const by = settle(root, P, pelvis, floor, K, t, soles, held, tick, this.shot ? this.shot.dead ? -.012 /* thin as they are */ : .015 : undefined, this.shot?.over); if (this.shot) root.elements[13] += bounces(this.shot, prog); return by; }
  /** His hand opens. */
  private opens(L: (typeof look)[string], K: number, slung: number) { const lets = (this.shot ?? this.ridden)?.lets; if (lets && this.tick >= lets.tick && !this.lost && (L.right || L.bow)) this.letGo(L.bow ? HL : HR, lets, K, 71, 0, long(L), 0); if (this.ridden && L.shield && !slung && this.tick >= this.ridden.lets.tick) this.letGo(SH, this.ridden.lets, K, 33, PI / 2, 0, 1); }
  /** On his back a round shield leans on his arm with the outer rim in the grass: level, it would hang in the air beside him. */
  private leans(feet: THREE.Matrix4, face: number) { V2.setFromMatrixColumn(feet, 0).setY(0); if (V2.lengthSq() > 1e-4) V1.addScaledVector(V2.normalize(), .1 * face).normalize(); }
  plunging = false;
  /** Seconds after the blow that whoever is drawn came down on the ground again, below nothing while he is in the air, down to -1: only from there does he sink down. */ airy = 0;
  /** How a horseman sent whoever is drawn flying. */ ridden?: Ridden;
  /** What an arrow did to whoever is drawn, before they go down from it. */ shot?: import('./shot.ts').Shot;
  /** How he sinks down with his last breath. Apart from draw(), which has to stay small. */
  private dies(fate: Fate | undefined, root: THREE.Matrix4, type: RaiderType | UnitKind, prog: number, seed: number, tick: number, apart: boolean, floor: number | undefined, squash: number, skull: 'gone' | 'neck' | undefined) {
    const m = fate?.maul, since = m ? (tick - (apart ? fate!.tick : m.from + WRING)) / 60 + (m.dog ? 0 : KNELT) : Math.max(0, prog - Math.max(0, this.airy)); dying(root.elements, since, type, seed, this.last, (this.airy > 0 ? seg(prog - this.airy, 0, .15) : (1 + this.airy) * (1 - this.air)) * (1 - squash) * (1 - seg(root.elements[13] - (floor ?? root.elements[13]), .2, .6)), fate?.flat && (skull || fate.off || fate.falls) ? 'under' : skull === 'neck' && !m && !fate!.flung && fate!.cues.some(c => c[1] === 'snap') ? 'reels' : skull, fate?.flat || m, this.shot); lastBreath(root.elements, prog, seed, fate && (fate.falls || fate.neck !== undefined || fate.burst || fate.off === 'head') ? HEADLESS : this.last);
  }
  /** In the colours of a black knight, who is a knight in all else. */
  private black = false;
  private dressed<T extends string>(type: T) { this.black = type === 'blackKnight'; return movesLike(type); }
  /** feet: matrix at the soles, facing +z. speed in m/s. w keeps stride and easing between frames. dt is real seconds. */
  draw(type: RaiderType | UnitKind, feet: THREE.Matrix4, code: number, prog: number, speed: number, w: Walk, time: number, dt: number, seed: number, hp: number, flop: number, windYaw: number, scale: number, ws: readonly Wound[] = NONE, tick = 0, lean?: Float32Array, lift?: Lift, bar?: THREE.Matrix4, duel?: Duel, floor?: number, job?: WorkPose, crossing?: Crossing, fireArrow = false, ascent?: Ascent, bell?: THREE.Vector3, owner?: string, cutting = false, rail?: RailPose, fate?: Fate, grip?: ReturnType<typeof import('./bearPose.ts').struggle>) {
    type = this.dressed(type); const brawl = this.brawl; if (type === 'siegeGiant') smaller(duel); if (type === 'siegeGiant' || brawl) duel = undefined; // he does not fence: his blows are his own
    if (type === 'zombie' && tick) time = tick / 60; // by the clock of the battle, so that a jump shows it as it was
    this.tick = tick; const m = fate?.maul, apart = !!fate && tick >= fate.tick;
    if (m?.dog && fate) feet = tugged(fate, m, feet, tick, apart);
    // Seconds since the last picture of this person, by the clock of the battle where there is one, so that neither the
    // speed of the replay nor a pause changes what is drawn.
    const ticks = tick ? Math.abs(tick - w.seen) : dt * 60, secs = ticks / 60;
    const cradling = type === 'siegeGiant' && (code === ANIM.setStone || code === ANIM.move && prog > .7 && !club.on);
    if (this.recorded) feet = this.faces(feet, w, type, code, prog, ticks, flop, !lift && !bar && !job && !fate && !cradling, !!duel);
    // whatever weighs on them, they go down before it and lie flat, and only then are they pressed
    const squash = fate?.flat ? type === 'warg' ? 1 : clamp((1 - this.over / (LYING * scale)) / fate.flat, 0, 1) * ease((tick - (fate.pressed ?? -9)) / (fate.slow === ROCK ? 4 /* a rock gives him no time */ : 9)) : 0;
    if (fate && floor !== undefined && type !== 'warg') feet = fate.flat ? this.laid(feet, floor, fate, scale) : this.felled(feet, floor, fate, scale);
    const root = feet; if (fate?.flat && floor !== undefined) { const on = tick - fate.tick - (fate.slow ?? 0); feet = this.pressed(feet, floor, squash * flatness(fate) * (ease(on / (fate.slow === ROCK ? 5 : 10)) + .16 * Math.sin(PI * clamp((on - 4) / 16, 0, 1)))); }
    this.mine = this.rehearsing ? '' : owner ?? '';
    this.blood.select(this.gore && !pen.ghost ? owner ?? '' : '',seed);
    this.torch = this.brand = null;
    const raise = (code === ANIM.wall || code === ANIM.roof) && !(type in OWN) && type !== 'crossbow' ? code : 0; if (raise) code = ANIM.move; // walking legs, shield held up
    const lock = raise && type === 'shield' ? locked(raise, prog) : null;
    if (duel?.after !== undefined && finishes(type, code, speed)) { code = ANIM.strike; prog = Math.min(duel.after, .999); }
    if (type === 'warg') { this.beast(feet, code, prog, w, speed, time, seed, flop, ws, tick, duel, fate, owner);
      w.fresh = false; if (tick) w.seen = tick;
      return;
    }
    const halved = apart && !!fate?.half;
    this.ws = ws; const L = (type === 'villager' ? look[`folk${villagerIndex(seed)}`] : look[type]) ?? look.footman, hurt = hp < 0.67 && !ws.length && !fate, lost = !apart || tick < fate!.gone! ? undefined : fate?.burst ? 'head' : fate?.off;
    const amp = clamp(speed / 1.6, 0, 1), K = (L.k ?? 1) * scale;
    if (code === ANIM.throw && type !== 'villager' && !lift) code = ANIM.move;
    const down = code === ANIM.down;
    // Someone thrown down alive lies on the ground too, hands and weapon with him.
    const landed = down ? collapse(type, prog, root, seed) : lie(w, seg(flop, .3, 1), ticks, feet.elements), shoves = grip ? 1 - grip.fade : 1;
    const skull = !fate ? undefined : fate.burst || fate.off === 'head' ? 'gone' : fate.neck !== undefined && this.last?.part === 'head' ? 'neck' : undefined;
    if (down && this.ridden) hurled(this.ridden); else if (down && this.mauled !== undefined) flies(this.mauled, seed);
    else if (down && !fate?.flung && squash < 1 && !halved && (!m || apart || tick > m.from + WRING)) this.dies(fate, root, type, prog, seed, tick, apart, floor, squash, skull);
    if (this.slump) sprawl(this.slump, seed * 997);
    if (down && fate) reel(fate, tick, prog, seed, squash, !!skull && !fate.flung && !m || !!this.ridden || this.mauled !== undefined, root.elements[9] / scale, this.shot?.over);
    if (down && fate) fells(root.elements, fate, tick, this.over / scale, seed, this.lies, this.roof, scale, !!L.shield, this.shot?.over);
    if (down && this.blaze && !fate?.flat && !fate?.half) writhes(this.blaze, type, tick ? tick / 60 : time, seed);
    if (down && this.low) this.low.apply(J);
    this.splay = down ? this.keg ? flung(fate?.flung || m || squash ? 0 : 1) : thrownDown(prog, seed) : this.astride ? .44 : legsOut(type, code, prog);
    if (down && m && !m.dog) bitten(root.elements, fate!, tick, seed);
    const stride = (L.skirt ? 1.14 : type === 'zombie' ? 1.07 : hulk(type) ? 1.24 : type === 'knight' ? 1.46 : 1.37);
    const over = job && 'apply' in job ? job as OverPose : undefined;
    const ropes = aloof(type, code, prog), flips = ropes || code === ANIM.leap && type === 'stealthGrappler'; seated = !!this.astride || this.aloft; busy = !!job; act.armed = duel ? Math.max(duel.ready, .001) : +!!this.lost; act.slung = w.fresh ? 1 : w.slung; running(w, speed / K); borne = this.aloft || seated && type === 'griffinKnight'; if (!down) setPose(type, job && !over || code===ANIM.vault ? ANIM.move : code, prog, turnsOf(w, type, stride * K, seed, code), stride, job ? 0 : amp, time, seed, hurt, flop);
    if (!down && !job && code === ANIM.push && this.ram) heaveRam(type, this.ram.wind, this.ram.hit, amp, time, seed);
    this.ram = undefined;
    if (!down && this.low && !this.low.late) this.low.apply(J);
    if (!down && this.plunging && type === 'longbow' && code === ANIM.shoot) raiseBow(prog);
    const prone = code === ANIM.crawl, carries = this.burdened(down || !!raise || flop > .01, !!L.banner && (prone ? w.pose[GR] > .03 : code === ANIM.move && act.armed > 0 && w.staff === 1 && w.pose[GR] > .15 /* an enemy comes up: his hand opens bit by bit */));
    const ride = down ? undefined : this.astride; if (ride) sit(type, code, prog, ride, time, seed);
    if (!down) stunned(root.elements, w.lies * (1 - this.whirl[1]), seed);
    if (this.whirl[1]) flail(this.whirl[0], this.whirl[1], seed, this.whirl[2]);
    if (this.dread) looksUp(this.dread, !!L.shield);
    if (!down) hauls(seed, tick), works(seed, tick, amp), scrambles(code, prog, flop, time, seed);
    if (!down && raise) shieldUp(type === 'shield', raise, lock);
    if (crossing) balance(crossing, K, seed);
    laden = HEAVY.has(type); if (ascent) plantBoots(ascent, feet, K);
    if (code === ANIM.capture && bell) bar = ringing(tick, seed, feet, K, type === 'siegeGiant');
    else if (code === ANIM.setDown || code === ANIM.setStone) giantGrip(feet, heaveAt(tick, seed));
    if (this.grasp) { const [x, e, z] = CARRIED[type] ?? [-.1, -.35, -.05]; J[RX] = J[LX] = x; J[RE] = J[LE] = e; J[RZ] = z; J[LZ] = -z; strains(this.grasp.pull); }
    if (bar && code === ANIM.carry && type === 'ladder') underLadder(bar, feet, K);
    if (job && !over) onTheWall(job);
    this.heard(w, type, code, fate ? 0 : prog, feet);
    if (lift) heave(prog, lift, feet, K);
    else joint(R0, feet, 0, 0, 0, 0, 0, 0, K);
    if (duel) fight(type, code, prog, duel, K, seed, tick, amp, w.leads);
    if (type === 'troll' && !this.lost && !down) roundHouse(code, prog, duel, K, amp, w.goal);
    if (!down && !ride && !ascent && !crossing && code !== ANIM.climb && !prone && code !== ANIM.vault) gives(root.elements, w, ticks, seed, type === 'shield', duel?.foe === 'golem' ? 0 : 1 - this.whirl[1]); // a golem does not knock him over, it has him in its hand
    if (this.low?.late) this.low.apply(J, w.pose);
    if (this.beset) ducks(this.beset, code, time, seed, !!this.astride);
    if (this.blaze && !down && !job && !bar && !lift && flop < .1) burning(this.blaze, type, code, tick ? tick / 60 : time, seed, amp, !!ride);
    // A shield and a step that are no longer called for go back from where they are.
    if (!J[BO]) for (let i = BX; i < BO; i++) J[i] = w.pose[i];
    if (ws.length && flop < 0.3) ail(type, code, prog, ws, tick, w.d, amp);
    if (this.maimed.length && !down && !job) leftFist(J, this.maimed, code, prog, tick, seed);
    if (lean) {
      J[TP] += lean[0]; J[TR] += lean[1]; J[HP] -= lean[0]*0.5; J[HY] -= lean[2];
      J[RK] += lean[2]*3; J[LK] += lean[2]*3;
      J[RH] -= lean[2]*1.35; J[LH] -= lean[2]*1.35; // the hips give with the knees, or the boots trail behind
    }
    if (act.low && type !== 'sapper' && code === ANIM.strike && !down && !duel && flop < .1) stoops(prog, act.low);
    if (blow.tool && !down && !duel && flop < .1 && !this.maimed.length) wallStance(prog, feet);
    else blow.tool = undefined;
    if (blow.tool) w.hewed = blow.hews; else if (code !== ANIM.move || w.fresh) w.hewed = false;
    if (blow.tool || code === ANIM.setDown || code === ANIM.setStone || code === ANIM.uproot || code === ANIM.haul && timberGrip.radius) w.bracedUntil = tick + 22;
    else if (w.fresh || code !== ANIM.move || speed > .25 && tick + 8 > (w.bracedUntil ?? -1) || duel?.comes || down) w.bracedUntil = undefined;
    const recovering = code === ANIM.move && tick < (w.bracedUntil ?? -1);
    if (!recovering && !blow.tool) w.lodged = undefined;
    if (grip && grip.fade) {
      // One hand shoves at the bear while the other keeps the weapon down beside him, and the legs kick in turn.
      const {age,pull,snap,jolt,fade}=grip, beat=Math.sin(age*.23), turn=Math.sin(age*.16);
      const mix=(i:number,n:number)=>{J[i]+=(n-J[i])*fade*flop};
      mix(RX,-.5+.4*beat);mix(LX,-1.4-.4*beat);
      mix(RE,-.7-.3*turn);mix(LE,-.5+.4*beat);
      mix(RZ,-.85);mix(LZ,.23);mix(TP,.16+.2*pull+.16*snap);
      mix(HP,.31+.22*beat);mix(TR,.38*turn);
      mix(RH,-.6-.6*beat);mix(LH,-.6+.6*beat);
      mix(RK,.85+.7*beat);mix(LK,.85-.7*beat);
      startle(jolt*fade*flop);
    }
    if (!down && !job && L.skirt && flop < 0.3 && !carries && !(code === ANIM.move || code === ANIM.carry || code === ANIM.water || code === ANIM.cower)) { const low = code === ANIM.repair; for (const i of [RH, LH]) J[i] = low ? -0.12 : J[i] * 0.6; if (low) { J[RK] = J[LK] = code === ANIM.repair ? 1.88 : 1.5; J[HY] = -0.4; } else { J[RK] *= 0.7; J[LK] *= 0.7; } }
    if (code===ANIM.vault) vaultPose(prog);
    if (prone) goesUnder(type, root.elements, w.d, K, scale, amp, time, seed);
    if (over) over.apply(J);
    if (rail && !rail.vault && !prone && code!==ANIM.vault && (rail.duck || code === ANIM.move || code === ANIM.carry)) negotiateRail(rail,K,w.d,code === ANIM.move || code === ANIM.carry);
    else rail = undefined;
    if (brawl) { J[GR] *= 1 - brawl.w; J[GL] *= 1 - brawl.w; } // the club goes where the fist of the clip has it
    changesOver(w, type, code, prog, duel, ticks, type === 'sapper' /* see heft() */ || type === 'pikeman' /* has his hands exactly where they belong */ || !!(down || fate || brawl || job || bar || lift || carries || ascent || crossing || rail || prone || flips || this.low || this.grasp || flop > .05), this.paired);
    // A new prop needs a valid transform immediately. Easing its local
    // position from an unrelated tool would pull the hands through the body.
    const P = w.pose;
    if (down && w.code !== code) { w.stance.pose.set(P); if (L.banner && w.slung) w.stance.pose[GR] = w.stance.pose[GL] = 0; /* he lets go of the standard */ if (w.fresh) w.stance.seen = 0; }
    if (!w.fresh && w.code !== code && (type === 'necromancer' || sameArm(type, w.code, code))) {
      // The same weapon before and after a blow: carry it over, or both hands would jump. Hands that were not
      // on it yet reach for it.
      if (!P[GR] && !P[GL]) { for (let i = GX; i < GR; i++) P[i] = J[i]; P[GS] = J[GS]; }
      w.code = code;
    } else if (prone) w.code = code; // his hands leave what they hold bit by bit
    else if (w.code !== code || (J[GR] > 0 && P[GR] < .001)) {
      for (let i = GX; i <= GE; i++) P[i] = J[i];
      if (type === 'footman' && code === ANIM.move || type === 'guard' && w.lies > 0) P[GR] = 0; else if (w.code === ANIM.crawl) P[GR] = P[GL] = 0; // as he sets off, his arm goes over to the clip bit by bit. So it does as he gets up
      w.code = code;
    }
    if (!J[GR] && !J[GL] && (P[GR] > .01 || prone && P[GL] > .01)) {
      // Fade the constraint, never interpolate a grip through the feet.
      for (let i = GX; i < GR; i++) J[i] = P[i];
      J[GS] = P[GS];
    }
    const shooter = L.bow || type === 'crossbow';
    if (w.did !== code) { w.done = w.did; w.did = code; w.rests = w.fresh ? 99 : 0; } else w.rests += ticks;
    const quick = !(shooter && prog < .07) && (code === ANIM.sweep || code === ANIM.strike || code === ANIM.throw || code === ANIM.work || code === ANIM.shoot);
    // Getting up off the knees takes a moment, and from a crossbow half spanned the longer the deeper they are bent over it.
    const follow = recovering ? 1 - Math.exp(-secs * 8) : w.fresh || (code === ANIM.haul || blow.tool) && (blow.hews ? w.hews > SETS : prog > .12) || type === 'siegeGiant' && (club.fetching || code === ANIM.uproot || code === ANIM.setDown || code === ANIM.setStone || code === ANIM.wall && prog > .1 || code === ANIM.work || code === ANIM.roof || code === ANIM.shield) ? 1 /* the stone does not wait for its hands */ : blow.tool && blow.hews ? Math.min(1, ticks / Math.max(1, SETS - w.hews + ticks)) /* he takes his stand before the first stroke */ : 1 - Math.exp(-dt * (duel && !(code === ANIM.move && (LASHES.has(type) || type === 'stealthGrappler')) ? keen(code, prog, duel) : stirs(type, code, prog, quick, w)));
    // Ease out of the approach on the bank. Beyond the first rung,
    // distance drives the pose directly so faster playback cannot slide a boot.
    if (type === 'stealthGrappler') unwind(P);
    const k = prone ? mix(follow, 1, seg(prog, 0, .3)) : code===ANIM.vault || flips ? 1 : over ? mix(follow, 1, over.into) : rail ? mix(follow,1,rail.weight) : crossing ? mix(follow, 1, seg(crossing.distance, .08, .36))
      : down ? mix(follow, 1, seg(prog, .02, .18)) : this.low ? mix(1, follow, this.low.loose ?? 0) : follow;
    if ((carries || HANDY.has(type)) && P[GR] + P[GL] > 0) alike(P, GP, J);
    const right = P[GR], left = P[GL], struck = under(fate), limps = fate && sudden(fate) ? 3 : LIMP / struck;
    if (down && w.stance.seen && tick) { const by = ease(prog * 60 / limps), was = w.stance.pose; for (let i = 0; i < N; i++) P[i] = mix(was[i], J[i], by); if (halved) halfStands(P, was, prog); }
    else for (let i = 0; i < N; i++) P[i] += (J[i] - P[i]) * k;
    heft(w, ticks / 60, w.fresh, type, code === ANIM.strike && !hacking.on ? prog : -1);
    if (duel) keepBehind(P, type, duel, K, w, 1 - k, dt * 60); else w.aside = 0;
    if (P[OX] || P[OZ] || P[OW]) joint(R0, R0, P[OX], 0, P[OZ], 0, P[OW]);
    // Hands go to a bow and leave it at an even pace instead of snatching at it.
    if (L.bow && !w.fresh) { P[GR] = clamp(J[GR], right - dt * 4.2, right + dt * 4.2); P[GL] = clamp(J[GL], left - dt * 5, left + dt * 5); } else if (type === 'guard' && !w.fresh) P[GR] = Math.min(P[GR], right + dt * 3.5);
    else if (!w.fresh && !duel && (code === ANIM.move || code === ANIM.strike) && usesShaft(type)) P[GL] = Math.min(P[GL], left + dt * 6); // the left hand goes to the axe as he sets off, it is not there at once
    SQUARE.copy(R0); if (Math.abs(P[ST]) > .001 && !lift) R0.multiply(M3.makeRotationY(P[ST]));
    if (blow.tool && blow.hews) woodBoots(SQUARE, P[OX], P[OZ]);
    if (type === 'axeman' || type === 'orc') slidesOn(w, ticks);
    // A replay stepping backwards also arrives fresh, but the person has hardly moved: keep easing.
    // Someone drawn without a clock has always been doing this.
    const jumped = w.fresh && !(Math.abs(w.d - w.from) < .6) || !dt && !tick || w.from !== w.from, anew = w.fresh; // no number: the model has only just arrived
    w.fresh = false;
    const name = actorName(type, seed);
    const cloth = type === 'zombie' ? RAGS[Math.floor(seed * 997) % RAGS.length] : L.T;
    const actor = this.rehearsing ? this.actors[name] : this.actors[name]?.start(name, type === 'villager' || type === 'zombie' ? cloth : undefined, this.look, type === 'longbow' || this.black);
    // Match the ground after interpolation, even on the way into a squat.
    // Keep the original root on ladders and on bodies driven by physics.
    const loose = prone || code === ANIM.vault || flips && (ropes || prog < .5) || (code === ANIM.climb && !crossing) || code === ANIM.down || flop > .01 || !!ride;
    // Getting up again the boots take the weight bit by bit, and he does not shoot up in the tick he is upright.
    const hangs = loose && !down && !ride && !flips && !prone && code !== ANIM.vault && (code !== ANIM.climb || crossing) ? seg(flop, .01, 1) : 1;
    let pelvis = loose && hangs >= 1 ? HIP + P[HY]
      : Math.max(
          actor?.support(-1, P[RH], P[RK], P[RA]) ?? bootReach(P[RH], P[RK]),
          actor?.support(1, P[LH], P[LK], P[LA]) ?? bootReach(P[LH], P[LK]),
        ) - .01;
    if (loose ? hangs < 1 : this.slack) pelvis += (HIP + P[HY] - pelvis) * (loose ? Math.max(hangs, this.slack) : this.slack);
    if (prone) bootsUp(R0, P, pelvis += w.stance.hips * (1 - seg(prog, 0, .3))); // from as high as the last step had him
    if (down && tick && w.stance.seen) pelvis += w.stance.hips * (1 - (halved ? buckled(prog) : ease(prog * 60 / limps)));
    if (down && !this.low && this.mauled === undefined && floor !== undefined && !halved && squash < 1 && !(m?.dog && !apart)) pelvis += (1 - squash) * this.lays(prog, R0, P, pelvis, floor, K, prog * struck, root.elements[13], m && !m.dog ? fate : undefined, tick);
    if (down && fate?.at && fate.at[1] > .6 && !fate.flung && !m) R0.elements[13] -= rises(R0, P, pelvis, fate.at[1], K);
    // The other parts are dyed brighter than the scanned bodies they stand in for.
    const j = 0.88 + seed * 0.24;
    joint(PV, R0, 0, pelvis, 0, P[TP], P[TY], P[TR]);
    if (m && !m.dog) haulIn(R0, PV, pelvis, fate!, this.jaws.get(m.by), w.stance.hauled, tick, K);
    if (fate?.slow === 6 && this.logs?.n) rideOver(R0, PV, this.logs, K);
    let gait: Gait | undefined, solved = false; const hauling = !!bar && code === ANIM.carry && type === 'ladder', load = hauling ? (this.grasp?.shoulder ?? 0) > .5 ? LOADS.shoulder : LOADS.ladder : type !== 'villager' ? undefined : code === ANIM.carry ? LOADS.sack : code === ANIM.water ? LOADS.bucket : undefined;
    // A body in two halves has nothing left to stride with.
    // the last stride leaves a falling body soon, or it would push the boots into the ground
    if (brawl && brawl.w >= 1) { w.gait = w.high = 0; w.striding = false; w.feet[0].x = w.feet[1].x = NaN; }
    else if (down) w.gait = Math.min(w.gait, Math.max(0, 1 - prog / (fate?.flat ? .1 : .25)));
    else if (this.recorded && actor?.fine) { pelvis = this.strides(code, type, flop, ride, job, lift, crossing, ascent, rail, fate, speed, duel, bar, jumped, w, secs, prone, ws, hurt, tick, raise, seed, K, feet, ticks, lean, load, name, loose, P, pelvis, down, actor, hauling); solved = this.solved; if (w.striding) gait = this.gait; }
    if (brawl && actor?.fine) { gait = this.seized(brawl, actor, P, pelvis, !!gait, solved); solved = true; }
    if (!down && !prone) w.stance.hips = pelvis - HIP - P[HY] + (gait?.rise(PV, R0) ?? 0); // as drawn: a stride carries them higher than its pose says
    const free = prone || code === ANIM.haul || code === ANIM.patient || code === ANIM.pull || (code === ANIM.climb && !crossing) || code === ANIM.push || code === ANIM.capture || code === ANIM.carry || code === ANIM.throw, stowed = free || code === ANIM.crank || code === ANIM.repair;
    if (L.banner && !down) w.staff = jumped || !tick ? +(carries === 'pole') : clamp(w.staff + (carries === 'pole' ? ticks : -ticks) / 24, 0, 1);
    slings(w, L, ride, over, down && !fate ? 1 /* the dead do not draw a sword any more */ : flop, code, stowed || carries !== '', jumped || !tick ? 99 : ticks, this.grasp);
    if (this.rehearsing) { w.task = -1; w.spare.fill(0); shut(w, lock, secs, anew); return; }
    if (halved && fate) this.halve(fate, tick, pelvis, K, L.right === 'sword', floor);
    this.torch = this.brand = null;
    // Front and back panels follow the leading leg on each side of the belt.
    // The loose cut clears the first .2 radians. Pack centiradians into iB.z.
    const front = clamp(P[TP] - Math.min(P[RH], P[LH]) - .2, 0, 1.37);
    const back = clamp(Math.max(P[RH], P[LH]) - P[TP] - .2, 0, 1.37);
    const bite = pen.bite;
    const hem = Math.round(front * 100) + Math.round(back * 100) * 256;
    // Detached limbs need the original separable parts. Otherwise the same
    // solved poses drive the textured body and the independent held items.
    // The narrower villager rig needs the same shoulder pivot for free swings,
    // hand constraints and two-handed tool placement.
    const fittedWorker = actor && name === 'goodwife';
    const shoulder = fittedWorker ? .178 : .25;
    pen.bite = hem;
    if (gait) { STOOD.copy(PV); gait.trunk(actor!, PV); }
    else if (actor) actor.bone(0, PV);
    else this.put(L.torso ?? 'torso', PV, cloth, j);
    pen.bite = bite;
    if (this.equipped && !halved) {
      if (type === 'archer') this.put('breastplate',PV,null);
      if (type === 'villager') this.put('packFrame',PV,null);
      if (type === 'mason') this.put('toolRoll',PV,null);
      if (type === 'griffinKnight' && this.astride) this.put('saddle',feet,null); // on the griffin, which does not lean with him
    }
    if (!halved) this.marks('body', -1, PV, 0.12, 0.44, 0.17, .66); // the cut is the wound: a stain of its own would hang over the open waist
    for (const x of L.X) {
      if (actor && !wornGear.has(x.s) || carries === 'pole' && x.s === 'bannerPole') continue;
      if (x.s === 'tabard' || x.s === 'apron') pen.bite = hem;
      if (actor && x.s === 'boltCase') {
        joint(M3, PV, .043, .038, -.046);
        this.put(x.s, M3, x.c, j);
      } else if (x.s === 'quiver') {
        // Its mouth behind the shoulder of the hand that draws.
        this.put(x.s, joint(M3, PV, 0, 0, -.4, 0, PI), x.c, j);
      } else this.put(x.s, x.s === 'bannerPole' ? this.poleAt(w, apart ? fate : undefined, K, floor, down ? 1 : flop) : PV, x.c, j);
      pen.bite = bite;
    }
    if (!actor && L.skirt) this.skirted(P, pelvis, w.d, speed, L.K, j);
    if (fate?.neck === undefined) joint(M1, PV, 0, 0.58, 0.01, P[HP] - P[TP] * 0.5, P[HW]); else this.limpHead(M1, PV, P, snapped(PV, tick, fate, seed));
    gait?.hang(M1, 'head', PV, 'chest');
    this.grasp?.tilt(M1, PV); this.looks(owner);
    if (lost === 'head') {
      joint(M2, PV, 0, 0.6, 0.01); if (actor) { actor.bone(1, SHUT.copy(M2).scale(SV.setScalar(1e-3))); M2.scale(SV.setScalar(1.25)); } this.raw(M2);
      this.severed(M1, fate!, partHeight(fate!) * K, K); if (fate!.burst) { this.chunks(fate!, 9, (partHeight(fate!) + .05) * K); if (actor && HATS.has(L.head)) this.put(L.head === 'helm' ? 'skullcap' : L.head, M1, L.H, j); } // the scanned head has its helmet grown on: an empty one is a shape of its own
    } else if (actor) {
      actor.bone(1, M1);
      if (name === 'guard') this.drawTrim(actor);
    }
    if (!actor) {
      if (lost === 'head' && fate?.burst) { if (HATS.has(L.head)) this.put(L.head, M1, L.H, j); }
      else {
      if (type !== 'knight' && type !== 'orc' && type !== 'orcbow' && type !== 'troll' && type !== 'zombie') this.put('head', M1, null);
      this.put(L.head, M1, L.H, j);
      if (L.under) for (const u of L.under) { if (u === 'hair') joint(M2, M1, 0, 0.012, -0.03).scale(SV.set(0.97, 0.78, 0.97)); this.put(u, u === 'hair' ? M2 : M1, L.R); }
      }
    }
    if (lost !== 'head') this.marks('head', -1, M1, 0.08, 0.2, 0.13);
    if (hurt && this.keg) { this.put('wrap', M1, null); if (hp < 0.4) this.put('sash', PV, null); }
    const tower = L.shield === 'tower', depth = tower ? TOWER_DEPTH : GRIP_DEPTH;
    const swung = gait ? gait.swing * w.high : 0;
    const holding = L.shield && w.slung < 1 && lost !== 'armL' && !fate && !(down && this.ridden && tick >= this.ridden.lets.tick);
    if (L.shield) {
      boardAt(w, P, tower, code === ANIM.move, raise, lock, swung, secs, anew);
      if (landed && floor !== undefined && holding) {
        // Turn the board flat around its handle before solving the elbow.
        SH.decompose(O, boardQ, SV);
        // Follow a rolling body continuously through side-on contact.
        const turn = seg(feet.elements[9], -.56, .56) * PI, face = -Math.cos(turn);
        T.set(0, 0, 1).applyQuaternion(boardQ);
        V1.setFromMatrixColumn(feet, 2).setY(0).normalize().multiplyScalar(Math.sin(turn)).setY(face);
        if (!tower && face > 0) this.leans(feet, face);
        boardTurn.setFromUnitVectors(T, V1).multiply(boardQ);
        O.y = mix(O.y, floor + K * (.075 + Math.max(0, face) * (tower ? depth + .08 : .045)), landed);
        SH.compose(O, boardQ.slerp(boardTurn, landed), SV);
      }
      if (floor !== undefined && holding) {
        const e = SH.elements;
        const rim = Math.abs(e[1]) * .35 + Math.abs(e[5]) * (tower ? .64 : .36) + Math.abs(e[9]) * .092;
        e[13] = Math.max(e[13], floor + rim);
      }
      if (P[BO] > .002 && !w.slung) cover(P);
      if (holding) {
        // Kick the board before the elbow solve so the grip and every
        // previously embedded shaft follow the same short recoil.
        jolt(ws, tick, !!lock);
        INV.copy(PV).invert();
      }
    }
    const grasp = this.grasp; this.grasp = undefined;
    const against = this.leaning(P, down || job || bar);
    const led = !job && (!!bar || !!grasp || !!carries || P[GR] > 0.01 || P[GL] > 0.01);
    if (bar) {
      GM.copy(bar);
      INV.copy(PV).invert();
    } else if (led) {
      joint(GM, Math.abs(P[ST]) > .001 && !lift ? SQUARE : R0, P[GX], P[GY], P[GZ], 0, P[GW], 0); if (L.bow && P[GB]) GM.multiply(M3.makeRotationZ(P[GB])); joint(M3, GM, 0, 0, 0, P[GP]); joint(GM, M3, 0, 0, 0, 0, 0, P[GO]);
      // What the hands hold goes with the recorded chest and a little with the arms, but the arms soak up part of the twist.
      // The stone follows a recorded body. Sway the shoulders around it
      // without rocking the wrists off its surface during the last step.
      if (gait && type !== 'necromancer' && !cradling) {
        const a = PV.elements, b = STOOD.elements, twist = Math.atan2(a[8], a[10]) - Math.atan2(b[8], b[10]);
        GM.premultiply(SWAY.copy(PV).multiply(M3.makeRotationFromEuler(EW.set(-.1 * swung, .12 * swung - .45 * Math.atan2(Math.sin(twist), Math.cos(twist)), 0))).multiply(STOOD.invert()));
      }
      if (type === 'siegeGiant') liftTimber(GM);
      if (type === 'crossbow' && P[SZ] > .001) intoStirrup(P, solved, pelvis, K, code);
      INV.copy(PV).invert();
    }
    if (type === 'villager' && code === ANIM.carry && !carries) {
      // Seat the load on the moving shoulder instead of leaving it at
      // a fixed world height when the carrier steps down or limps.
      const sack = seed * 31 % 1 >= .5;
      GM.setPosition(V1.set(-shoulder - (sack ? .119 : .042), sack ? .669 : .638, 0).applyMatrix4(PV));
    }
    let slide = 0;
    const shafted = !carries && (usesShaft(type) || type === 'knight'), both = shafted ? seg(P[GL], .08, .92) : +(P[GL] > .4);
    if (led && both) {
      if (carries) this.fits(carries, P, K, shoulder);
      else if (shafted) { if (type !== 'knight' || !lift) onShaft(haft(type)[0], haft(type)[1], K, shoulder, both, type === 'knight'); }
      else if (type === 'villager' && (code === ANIM.work || code === ANIM.strike)) {
        // Slide the forward hand down the mattock as it swings past the
        // chest. The butt must clear the smock even when leaning forward.
        fitShaft(.12, -.28, K, shoulder);
        if (actor) {
          V1.set(0, 0, -.42).applyMatrix4(GM).applyMatrix4(INV);
          V2.set(0, 0, 0).applyMatrix4(GM).applyMatrix4(INV);
          slide = clamp((.186 - V1.z) * .42 / Math.max(.15, V2.z - V1.z), 0, .30);
          GM.setPosition(V1.set(0, 0, slide).applyMatrix4(GM));
          fitShaft(.12 - slide, -.28 - .3 * slide, K, shoulder);
        }
      }
      else if (type === 'crossbow' && code !== ANIM.wall && !free && !bar) { O.setFromMatrixPosition(GM); fitShaft(0, 0, K, shoulder, P, code); GM.setPosition(V1.setFromMatrixPosition(GM).lerp(O, clamp(P[SZ], 0, 1))); }
    }
    if (led && P[GR] > .3 && carries !== 'pole' && (duel || code === ANIM.sweep || hewing(type, code))) inHand(type, K, shoulder, both, P[GS], duel ? 0 : .12, P[GR], w, tick);
    else if (led && usesShaft(type)) letsGo(w, K, tick);
    if (duel && led && (L.right === 'sword' || L.right === 'longsword' || L.right === 'axe')) meet(duel, prog, tick, L.right === 'sword' ? shoulder : 0, K);
    if (led && blow.tool && blow.tool !== 'fist') {
      if (blow.hews) { fellWith(GM, SQUARE, prog, K); fitShaft(haft(type)[0], haft(type)[1], K, shoulder); } else club.slide = strikeWith(GM, R0, prog, K, strikingLength());
      if (blow.tool !== 'log') (w.lodged ??= new THREE.Matrix4()).copy(GM);
    } else if (recovering && w.lodged && led) {
      // Destroying a post ends a swing right at contact. Give the hands
      // time to lift the blade out even when the next pose is walking.
      // Ease from the last drawn grip. Interpolating from a fixed
      // orientation can flip the axe as the moving wrist passes 180°.
      const back = 1 - Math.exp(-secs * (6 + 22 * seg(22 - (w.bracedUntil! - tick), 0, 18)));
      w.lodged.decompose(T, boardQ, V1);
      GM.decompose(O, boardTurn, SV);
      GM.compose(T.lerp(O, back), boardQ.slerp(boardTurn, back), SV);
      w.lodged.copy(GM);
    }
    // Hands that start or leave a job, a load or a ladder go there in a moment instead of being there at once.
    // What the giant or an archer in the saddle had in his hands is out of them from one tick to the next. The arms need longer.
    const drops = (type === 'siegeGiant' || type === 'mountedArcher' || type === 'crossbow' && code === ANIM.strike || code === ANIM.cower || w.done === ANIM.cower || !!L.bow && code === ANIM.shoot && prog > .15) && !w.rests && !down && !fate && tick > 0;
    const task = down || fate ? -1 : job ? over ? 2 + code : 1 : grasp ? 1 : bar || against ? 2 + code : type === 'villager' && (P[GR] > .5 || P[GL] > .5) ? 2 + code : 0, rope = 2 + ANIM.capture, quits = task !== rope && (drops || w.task === rope || w.rope && w.busy < TAKE), follows = (!duel || quits) && (!L.bow || !!job || quits) && task >= 0, cold = w.task === -2;
    if (task !== w.task) { if (w.task > -2) w.busy = task < 0 || w.task < 0 ? 9 : 0; w.rope = w.task === rope; w.task = task; }
    if (drops) { w.busy = 0; w.rope = true; }
    if (jumped) w.busy = 9;
    // From where the arm was last towards where it belongs by now: the place may move meanwhile without throwing the arm round.
    const been = cold ? 0 : ease(w.busy / TAKE), /* hands on a carried ladder have their own way there, which a jump finds again */ settling = been < 1 && follows && !grasp ? (ease((w.busy += secs) / TAKE) - been) / (1 - been) : 1, taken = been < 1 && follows && !grasp ? ease(w.busy / TAKE) : 1; TRUNK.setFromRotationMatrix(BA.extractRotation(PV));
    const undone = !down ? -1 : m && apart ? tick - fate!.tick : prog * 60; // since they were killed, or torn loose
    this.limbs(P, solved, pelvis, m, tick, gait, apart, feet, K, landed, floor, squash, fate, down, prog, struck, w, undone, halved, actor, L, j, lost, flop, ticks, dt, jumped, owner, type, shoulder, grasp, job, bar, code, led, over, ascent, cutting, against, lift, carries, slide, duel, holding, shoves, depth, seed, brawl, ws, follows, settling, taken, free, name, cloth, prone, bite, bell, stride, amp, time, speed, tower, fireArrow, windYaw);
  }
  /** Whether the last strides have set the legs already. */ private solved = false;
  // This and `limbs` below belong to `draw`. They stand by themselves since the engine leaves a function of more than 60 KB of bytecode
  // in its slowest form for good, and `draw`, which runs for everybody in every picture, had grown just beyond that.
  /** The stride of somebody on his feet, and the hips on top of it: how high they are. */
  private strides(code: number, type: RaiderType | UnitKind, flop: number, ride: Astride | undefined, job: WorkPose | undefined, lift: Lift | undefined, crossing: Crossing | undefined, ascent: Ascent | undefined, rail: RailPose | undefined, fate: Fate | undefined, speed: number, duel: Duel | undefined, bar: THREE.Matrix4 | undefined, jumped: boolean, w: Walk, secs: number, prone: boolean, ws: readonly Wound[], hurt: boolean, tick: number, raise: number, seed: number, K: number, feet: THREE.Matrix4, ticks: number, lean: Float32Array | undefined, load: number[] | undefined, name: ReturnType<typeof actorName>, loose: boolean, P: Float32Array, pelvis: number, down: boolean, actor: ActorBatch, hauling: boolean): number {
    let gait: Gait | undefined, solved = false;
    const walks = code === ANIM.move || code === ANIM.carry || code === ANIM.water || code === ANIM.push || code === ANIM.escort;
    const able = (walks || code === ANIM.strike || code === ANIM.shield && type !== 'siegeGiant') && flop < .01 && !ride && !job && !lift && !crossing && !ascent && !rail && !fate;
    const show = able ? walks ? seg(speed, .12, .5) : seg(speed, .5, 1.1) : 0;
    // A blow, a braced shield and a shoulder to the ram keep the trunk and the arms. Only the legs walk.
    const above = !able || !walks || code === ANIM.push || code === ANIM.escort || duel?.bite || this.lost ? 0 : (duel ? 1 - Math.max(duel.ready, duel.weight) : bar ? mix(.6, 1, this.grasp?.shoulder ?? 0) : strolls()) * (1 - torn(this.blaze, type, code));
    if (jumped) { w.gait = show; w.high = above; }
    else { w.gait += clamp(show - w.gait, -secs / (prone ? .12 : code === ANIM.strike && type === 'guard' ? .2 : .4), secs / .4); w.high += clamp(above - w.high, -secs / .16, secs / .3); }
    if (!w.told) { ailing(ws, hurt, tick); tread(w, (jumped ? w.d : w.d - w.from) / w.short, speed, secs, type, raise || code, seed, K, jumped); }
    // Ease in and out: starting to let go at full rate would kick the legs.
    const weight = w.gait * w.gait * (3 - 2 * w.gait), high = weight * w.high * w.high * (3 - 2 * w.high);
    w.striding = weight > .004;
    w.from = w.d;
    // Which way they go, seen from where they face. The hips turn with it, but nobody can turn them right round: then they step back.
    const e = feet.elements, past = tick < w.seen ? -ticks : ticks;
    if (jumped) { w.vx = w.vz = 0; }
    else if (past) {
      const q = 1 - Math.exp(-ticks * .2);
      w.vx += ((e[12] - w.px) / past - w.vx) * q; w.vz += ((e[14] - w.pz) / past - w.vz) * q;
    }
    w.seen = tick; w.px = e[12]; w.pz = e[14];
    let way = 0;
    if (hypot2(w.vx, w.vz) > .003) { way = Math.atan2(w.vx, w.vz) - Math.atan2(e[8], e[10]); way = Math.atan2(Math.sin(way), Math.cos(way)); }
    const back = Math.abs(way) > (Math.abs(w.turned - way) > 1.7 ? 1.6 : 1.9);
    const hips = clamp(back ? way - Math.sign(way) * PI : way, -1, 1), come = jumped ? 1 : 1 - Math.exp(-secs * 8);
    w.turned += (hips - w.turned) * come;
    // A sudden change of direction must not throw the swinging leg across.
    w.slip += Math.atan2(Math.sin(way - w.turned - w.slip), Math.cos(way - w.turned - w.slip)) * come;
    w.short = sidestep(w.turned + w.slip);
    // The recording already leans into its own speed. Add only braking, turning and landing. They are known
    // every few ticks, so ease between them.
    for (let i = 0; i < 3; i++) {
      // A load bends the knees. A ladder overhead or a sack also pushes the shoulders forward and away from it, a bucket pulls them back.
      const goal = (!lean ? 0 : i === 1 && !load ? clamp(lean[1] * 2, -.3, .3) : i ? lean[i] : clamp(lean[0] - speed * .042, -.18, .2)) + (load ? i === 1 && this.grasp?.hands[0].idle ? -load[i] : load[i] : 0);
      w.sway[i] += (goal - w.sway[i]) * (jumped ? 1 : 1 - Math.exp(-secs * 13));
    }
    w.sway[3] += ((able ? clamp((w.pace - speed / K) * .9, 0, 1) : 0) - w.sway[3]) * (jumped ? 1 : 1 - Math.exp(-secs * 13));
    carriage(type, seed, w.pace, w.sway[3], !walks || code !== ANIM.move || !!raise); heavily(); this.low?.strides?.();
    if (w.striding) {
      gait = this.gait;
      gait.pose(R0, w.phase, w.pace, w.shares, stepOf(seed, type) * w.short, name === 'goodwife' ? .178 : .25, w.sway[0], w.sway[1], w.sway[2], weight, high, w.turned, w.slip);
    }
    // Someone knocked over in mid step keeps the last of it, or the boots would jump to where the fall wants them.
    const R = w.feet[0], L = w.feet[1], spare = Math.abs(R.ox) + Math.abs(R.oz) + Math.abs(L.ox) + Math.abs(L.oz) > .001;
    if (!loose || spare && !jumped && code !== ANIM.climb && code !== ANIM.vault) {
      // Solve the legs here, while the body can still be set down on them. Half way between two strides both boots can be
      // under the ground or over it. Stand on whichever carries the weight, else on the lower one, except where a jog takes off.
      for (let s = -1; s < 2; s += 2) {
        const r = s < 0, leg = LEG[r ? 0 : 1];
        // A stride in full swing leaves nothing of the ordinary legs. Otherwise each part hangs from the one before as eased.
        const plain = weight <= .999;
        if (plain) thigh(leg.thigh, P, s, pelvis, (down || this.astride ? 0 : this.splay) - s * leans(type, P));
        gait?.ease(leg.thigh, r ? 'thR' : 'thL');
        if (plain) joint(leg.shin, leg.thigh, 0, -0.41, 0, r ? P[RK] : P[LK]);
        gait?.hang(leg.shin, r ? 'shR' : 'shL', leg.thigh, r ? 'thR' : 'thL');
        if (plain) { leg.heel.copy(actor.boot(leg.shin, r ? P[RA] : P[LA])); leg.toe.copy(leg.heel); }
        if (gait) { gait.sole(r, leg.heel, leg.shin); leg.heel.copy(gait.heel); leg.toe.copy(gait.toe); }
        SOLE[r ? 0 : 1] = actor.lowest(r, leg.heel, leg.toe, R0) + .01 * (1 - weight); DOWN[r ? 0 : 1] = gait ? mix(1, gait.stand[r ? 0 : 1], weight) : 1;
      }
      // After the last hit the battle can cut straight from a deep squat
      // to idle. Let the keyed feet settle before the gait solver tries to
      // step both of them out of the debris. A real stride takes over at once.
      const braced = !w.hewed && tick <= (w.bracedUntil ?? -1);
      const planted = !braced && (able || rooted(type, code))
        && !loose && !job && !rail && !crossing && !ascent && !fate && !lift && !this.slack;
      // The kicking boot carries no weight. Pinning both soles here pulls
      // the raised knee down and sinks the hips halfway into a crouch.
      // So it is until that boot is down again, though the battle breaks the kick off.
      const kicking = w.kicks = !!(duel?.swing?.kick || w.kicks && !w.fresh && ticks < 4) && SOLE[0] > SOLE[1] + .02;
      if (kicking) { DOWN[0] = 0; DOWN[1] = 1; R.step = 0; }
      const firm = DOWN[0] + DOWN[1]; let low = loose ? 0 : Math.min(SOLE[0], SOLE[1]);
      if (low > 0) low *= 1 - jogShare(w.shares) * weight;
      if (firm && planted) low = mix(low, (SOLE[0] * DOWN[0] + SOLE[1] * DOWN[1]) / firm, Math.min(1, firm));
      pelvis -= low = sinks(type, low * (1 - this.slack), w.phase, braced ? 0 : weight, P[TP]); joint(PV, R0, 0, pelvis, 0, P[TP] - checks(code, w, ticks, type), P[TY], P[TR]);
      const up = T.setFromMatrixColumn(R0, 1).multiplyScalar(-low); gait?.lift(up);
      solved = true;
      // Between two steps, or half way between two walks, neither boot may count as standing while one is still on the ground. That one holds.
      const lower = SOLE[0] <= SOLE[1] ? 0 : 1;
      if (planted && DOWN[0] <= .5 && DOWN[1] <= .5 && SOLE[lower] - low < .012) DOWN[lower] = .51;
      for (let i = 0; i < 2; i++) {
        const leg = LEG[i];
        nudge(leg.thigh, up); nudge(leg.shin, up); nudge(leg.heel, up); nudge(leg.toe, up);
        if (planted) {
          const f = w.feet[i];
          // While one boot is carried to a new spot the other bears the weight, whatever the stride wants of it.
          if (!kicking && w.feet[1 - i].step && !f.step && !f.air) DOWN[i] = Math.max(DOWN[i], .51);
          hold(leg, f, w.feet[1 - i], K, (low - SOLE[i]) * K, DOWN[i], DOWN[1 - i], weight, ticks, w.vx, w.vz, jumped);
          if (DOWN[i] > .5 && !f.step) { if (f.air > 5 && ticks < 8 && !jumped) this.noise('step', hauling ? 'bar' : type, f.x, feet.elements[13], f.z, speed); f.air = 0; }
          else f.air += ticks;
        } else if (braced || ascent || crossing || rail || lift) w.feet[i].x = NaN;
        else hold(leg, w.feet[i], w.feet[1 - i], K, 0, 0, 0, 1, ticks, 0, 0, jumped);
        if (planted && this.logs?.n) stepOver(leg, this.logs, w.clear, i, K, feet.elements[13], DOWN[i] < .5, w.vx, w.vz, ticks, jumped, treads());
      }
    } else w.feet[0].x = w.feet[1].x = NaN;
    this.solved = solved; return pelvis;
  }
  /** The limbs and everything that is worn or held, on the trunk that has just been drawn. */
  private limbs(P: Float32Array, solved: boolean, pelvis: number, m: Fate['maul'], tick: number, gait: Gait | undefined, apart: boolean, feet: THREE.Matrix4, K: number, landed: number, floor: number | undefined, squash: number, fate: Fate | undefined, down: boolean, prog: number, struck: number, w: Walk, undone: number, halved: boolean, actor: ActorBatch | undefined, L: Worn, j: number, lost: Fate['off'] | 'head', flop: number, ticks: number, dt: number, jumped: boolean, owner: string | undefined, type: RaiderType | UnitKind, shoulder: number, grasp: Hold | undefined, job: WorkPose | undefined, bar: THREE.Matrix4 | undefined, code: number, led: boolean, over: OverPose | undefined, ascent: Ascent | undefined, cutting: boolean, against: ReturnType<PeopleArt['leaning']>, lift: Lift | undefined, carries: ReturnType<PeopleArt['burdened']>, slide: number, duel: Duel | undefined, holding: boolean | undefined, shoves: number, depth: number, seed: number, brawl: PeopleArt['brawl'], ws: readonly Wound[], follows: boolean, settling: number, taken: number, free: boolean, name: ReturnType<typeof actorName>, cloth: THREE.Color, prone: boolean, bite: number, bell: THREE.Vector3 | undefined, stride: number, amp: number, time: number, speed: number, tower: boolean, fireArrow: boolean, windYaw: number): void {
    for (const s of [-1, 1]) {
      const r = s < 0, hip = r ? P[RH] : P[LH]; let knee = r ? P[RK] : P[LK]; if (solved) M1.copy(LEG[r ? 0 : 1].thigh); else { thigh(M1, P, s, pelvis, this.splay + (m ? spare(m, r, tick) : 0)); gait?.ease(M1, r ? 'thR' : 'thL'); }
      const grip = !!m && !apart && m.part === (r ? 'legR' : 'legL'), into = grip || (!!m && !apart && m.part === (r ? 'armR' : 'armL')) ? this.jaws.get(m!.by) : undefined; if (into) TEETH.setFromMatrixPosition(into); if (grip && into) { joint(M1, R0, s * 0.105, pelvis + 0.01, 0, hip, 0, s * 0.05); knee = mix(knee, limbInto(M1, .41, SHIN, TEETH, V1.setFromMatrixColumn(feet, 2), 1, ease((tick - m!.from) / 5), K), ease((tick - m!.from) / 5)); }
      else if (grip) joint(M1, R0, s * 0.105, pelvis + 0.01, 0, hip - 0.75 * ease((tick - m.from) / 8), 0, s * 0.05);
      else if ((landed || this.low?.over) && floor !== undefined) { if (squash && fate!.slow === ROCK) fallen(M1, s, knee, squash); landBoot(M1, knee, floor, K, down ? landed * (this.shot ? 1 : seg(prog, .31, 1.13)) : 0, mix(Math.max(seg(landed, 0, .1), seg(this.low?.over ?? 0, .14, .34)), 1, squash), struck > 1 || this.low ? P[r ? RA : LA] : 0); if (m && !m.dog) knee = digs(M1, knee, fate!, tick, floor, feet, K); }
      knee = easeLimb(w.stance.limbs[r ? 0 : 1], M1, R0, solved && !grip ? bendOf(M1, LEG[r ? 0 : 1].shin) : knee, tick, squash > .5 && down ? LIMP : undone, into ? 3 : struck);
      if (halved && actor) { HALF[r ? 0 : 2].copy(M1); actor.bone(r ? 4 : 8, joint(M3, PV, s * 0.1, -0.02, 0).scale(SV.set(1, 0.02, 1))); }
      else if (actor) actor.bone(r ? 4 : 8, M1);
      else this.put(L.limbs?.[0] ?? 'thigh', M1, L.L, j);
      const leg = r ? 'legR' : 'legL', arm = r ? 'armR' : 'armL', shin = lost === leg || this.torn(leg), sleeve = lost === arm || this.torn(arm); if (solved && !grip) M2.copy(LEG[r ? 0 : 1].shin); else { joint(M2, M1, 0, -0.41, 0, knee); gait?.hang(M2, r ? 'shR' : 'shL', M1, r ? 'thR' : 'thL'); }
      if (m?.part !== leg /* the teeth are in the shin */) this.marks(leg, 0, M1, -0.1, -0.34, 0.088); if (shin) { this.sever(M2, !!actor, leg); if (!actor && fate) this.severed(M2, fate!, 0.5 * K, K); } else if (fate && tick >= fate.broken[leg]!) this.snapped(M2, M1, tick - fate.broken[leg]!, fate.tick + s, sided(fate, leg, s));
      if ((down || flop > .01) && floor !== undefined && this.logs?.n && !halved && !shin) { pushOut(M1, M2, solved && !grip ? LEG[r ? 0 : 1] : undefined, this.logs, w.clear, r ? 0 : 1, K, Math.min(ticks, dt * 60), jumped, fate?.slow === 6 ? seg(tick - fate.tick, 2, 7) : 0 /* not from when it presses them: that is only known once it has */); if (actor) actor.bone(r ? 4 : 8, M1); }
      if (fate?.stones && !shin) offWall(M1, M2, solved && !grip ? LEG[r ? 0 : 1] : undefined, fate.stones, K);
      if (owner && !down) this.shown(owner, type, r ? 0 : 3);
      if (!r) { LEFT.copy(M1); CALF.set(0, -.2, 0).applyMatrix4(M2); }
      if (fate && !shin && tick >= fate.broken[leg]!) this.shard(M1, -.39, fate.tick + s, s, fate); // where a log has pushed the leg to by now
      if (halved && actor) { HALF[r ? 1 : 3].copy(M2); actor.shin(r, joint(M3, PV, s * 0.1, -0.02, 0).scale(SV.setScalar(1e-3)), 0); }
      else if (actor) actor.shin(r, M2, r ? P[RA] : P[LA], solved && !grip && !shin ? LEG[r ? 0 : 1] : undefined);
      else this.put(L.limbs?.[1] ?? 'shin', M2, L.L, j);
      if (!shin) this.marks(leg, 1, M2, -0.06, -0.26, 0.07);
      joint(M1, PV, s * shoulder, 0.48, 0, r ? P[RX] : P[LX], r ? P[RY] : P[LY], r ? P[RZ] : P[LZ]); let bend = r ? P[RE] : P[LE], nod = 0; const there = grasp ? grasp.grasp(r ? 0 : 1, HELD) : 1, held = job ? 1 : grasp ? Math.min(1, there * 5) : bar ? (code === ANIM.pull ? seg(prog, .02, .34) : gripped(r)) : r ? P[GR] : P[GL];
      const taking = (!!L.bow || !!grasp || !down) && !job && led && held > .01 && held < .99; let solvedBend = bend;
      if (blow.tool === 'fist' || code === ANIM.haul && timberGrip.radius && !(r && club.on) && !down) {
        const fist = blow.tool === 'fist';
        const weight = fist ? atWall(T, prog, r) : onTimber(prog, r);
        joint(M2, M1, 0, -UA, 0, bend);
        V1.set(0, -FA, 0).applyMatrix4(M2);
        if (!fist) T.copy(r ? timberGrip.right : timberGrip.left);
        T.lerp(V1, 1 - weight).applyMatrix4(INV.copy(PV).invert());
        bend = reach(M1, PV, s, T, shoulder);
      } else if (job) {
        T.copy(r ? job.right : job.left).applyMatrix4(R0); if (over && bar && ascent) fromRung(over, ascent, r, K);
        T.applyMatrix4(INV.copy(PV).invert());
        bend = reach(M1, PV, s, T, shoulder);
      } else if (led && held > 0.01) { joint(M2, M1, 0, -UA, 0, bend); V1.set(0, -FA, 0).applyMatrix4(M2).applyMatrix4(INV);
        // To a carried ladder it sets out from where a hand hangs, not from the posed one, which a jump does not find again.
        if (grasp) { V1.set(s * (shoulder + .05), .48 - UA - FA + .06, .05); toRail(there, s); }
        else if (bar) {
          const rail = code === ANIM.carry || code === ANIM.climb;
          const step = ascent ? gripStep(ascent, r) : code === ANIM.climb ? s * .146 * Math.sin(prog * 2 * PI) : 0;
          T.set(s * (ascent ? gripWide(ascent, r) : rail ? .24 : code === ANIM.capture ? .058 : code === ANIM.pull ? .106 : .17), step, 0).applyMatrix4(GM);
          if (cutting && r) T.y += .28 * (1 - seg(prog, .37, .73)) - .05;
          if (palm(r, HELD) || atWork(r, HELD)) T.copy(HELD);
          T.applyMatrix4(INV);
        }
        else if (against) this.onto(against, r);
        else if (lift) T.set(s * 0.138, -0.035, -0.016).applyMatrix4(GM).applyMatrix4(INV);
        else if (carries) this.onLoad(s, P);
        else this.held(type, r, code, P, slide);
        bend = reach(M1, PV, s, T.sub(V1).multiplyScalar(taking ? 1 : Math.min(1, held)).add(V1), shoulder, 0, L.bow && !r ? 0 : P[GE], grasp ? 1 : duel?.ready, r && blow.tool && blow.hews ? elbow.on : 0);
        // A hand goes to a weapon, and from it, by turning the arm there. Moving only the target would throw the elbow over.
        if (taking) { const t = seg(held, 0, 1); solvedBend = bend; ARM.extractRotation(M1); joint(M1, PV, s * shoulder, 0.48, 0, r ? P[RX] : P[LX], r ? P[RY] : P[LY], r ? P[RZ] : P[LZ]); solvedBend = goesOver(M1, t, w, r ? 0 : 1, tick, bend, r && !!L.bow); bend = mix(r ? P[RE] : P[LE], solvedBend, t); } }
      const caught = !!m && !apart && m.part === (r ? 'armR' : 'armL');
      if (caught && into) { joint(M1, PV, s * shoulder, 0.48, 0, r ? P[RX] : P[LX], 0, r ? P[RZ] : P[LZ]); bend = mix(bend, limbInto(M1, UA, WRIST, TEETH, V1.setFromMatrixColumn(feet, 2), -1, ease((tick - m!.from) / 5), K), ease((tick - m!.from) / 5)); }
      else if (caught) joint(M1, PV, s * shoulder, 0.48, 0, -1.15 * ease((tick - m.from) / 8), 0, s * 0.3);
      else if (landed && floor !== undefined && (r || !holding)) {
        const laid = r ? landed : landed * shoves;
        // Let the hand find the ground while the elbow can still bend.
        joint(M2, M1, 0, -UA, 0, bend);
        T.set(0, -FA, 0).applyMatrix4(M2);
        T.y = mix(T.y, floor + K * (r && hulk(type) ? .16 : .085), laid);
        if (!r && shoves < 1 && this.nose) fendOff(T, M1, this.nose, tick, (1 - shoves) * seg(flop, .2, .9), K);
        clearOf(T, M1, PV, s, laid, K, fate?.slow === 6 ? .46 : .22 /* swept off their feet they throw the arms out ahead, round by the side */).applyMatrix4(INV.copy(PV).invert()); bend = comeTo(M1, s, shoulder, seg(landed, 0, .3), bend, laid);
      }
      if (down && floor !== undefined && !caught && (r || !holding)) bend = offFloor(M1, s, shoulder, bend, floor, K);
      if (!r && holding) {
        onBoard(M1, bend, w.slung, depth);
        bend = reach(M1, PV, s, T, shoulder, landed, 0, duel?.ready);
      }

      // A free arm swings as recorded. One with something in it keeps its own bend and swings less, and one on a grip or a load
      // goes where that goes. An arm that is caught or cut has nothing left to swing with.
      const kept = r ? L.right : L.bow || holding, swing = caught || sleeve || (!r && holding) ? undefined : gait;
      // Every zombie reaches out in its own way, somewhere between the recorded one and the old stagger.
      const idles = idle(w, r ? 0 : 1, grasp, ticks); let share = idles ? offLoad(M1, PV, s, shoulder, idles) * (1 - clamp(held, 0, 1)) : kept && CARRIED[type] && held < .99 && (grasp || code !== ANIM.carry) ? 0 : (1 - clamp(held, 0, 1)) * recorded(type, seed, r); if (brawl && swing) share = mix(share, 1, brawl.w / swing.high); share *= 1 - act.up;
      if (swing && !share && held < .99) {
        const lain = landed ? bend : NaN; if (landed) ARM_LAIN.copy(M1);
        const sore = ws.some(w => w.part === arm && w.tick <= tick), easy = w.high * w.gait * (1 - held) * (1 - act.up), by = (r ? -.62 : .42) * swing.swing, [x, y, z] = CARRIED[type]!;
        const tilt = sore ? 0 : (x + by - (r ? P[RX] : P[LX])) * easy;
        joint(M1, PV, s * shoulder, .48, 0, (r ? P[RX] : P[LX]) + tilt, r ? P[RY] : P[LY], mix(r ? P[RZ] : P[LZ], z, sore ? 0 : easy)); bend = mix(bend, y + by * .8, sore ? 0 : easy);
        nod = -(by * .7) * easy;
        // The bow comes up on one path instead of only once the hand has all of it.
        if (taking) { const t = seg(held, 0, 1); turnArm(M1, t); bend = mix(bend, solvedBend, t); }
        if (landed) bend = stays(M1, lain, bend, mix(1, w.gait ** 3, landed ** 2));
      }
      if (r && L.right && L.right !== 'hammer' && (!bar && !grasp || !follows) && w.slung && w.slung < 1 && !fate && !(L.banner && (down || flop > .01))) bend = toHilt(M1, bend, type, L, w.slung, shoulder);
      // Use the last third of setting the load down to reach for the rope.
      // The free hand leads, then the hand that just released the timber.
      const toRope = !this.lowerForRam && !down && (code === ANIM.setDown || code === ANIM.setStone) ? reachForBell(prog, r) : 0;
      if (toRope > 0) {
        joint(M2, M1, 0, -UA, 0, bend);
        V1.set(0, -FA, 0).applyMatrix4(M2);
        T.set(s * .058, 0, 0).applyMatrix4(tugGrip).lerp(V1, 1 - toRope).applyMatrix4(INV.copy(PV).invert());
        bend = reach(M1, PV, s, T, shoulder);
      }
      if (share) swing?.hang(M1, r ? 'uaR' : 'uaL', PV, 'chest', share);
      if (!caught && !sleeve) { bend = settleArm(w.arms, r ? 0 : 5, settling, bend); share *= taken; }
      if (!sleeve) bend = easeLimb(w.stance.limbs[r ? 2 : 3], M1, PV, bend, tick, undone, into ? 3 : 1);
      const bare = !!actor && sleeve; if (bare) { joint(M3, M1, 0, -0.02, 0).scale(SV.setScalar(1.5)); this.raw(M3, arm); M1.scale(SV.setScalar(1e-3)); }
      if (actor) actor.bone(r ? 2 : 6, M1);
      else this.put(L.limbs?.[2] ?? 'upper', M1, L.S, j);
      this.marks(arm, 0, M1, -0.06, -0.22, 0.075); joint(M2, M1, 0, -0.27, 0, bend); if (share && swing) { swing.hang(M2, r ? 'faR' : 'faL', M1, r ? 'uaR' : 'uaL', share); if (settling === 1) w.arms[r ? 4 : 9] = bendOf(M1, M2); /* the next thing the hands do sets out from the elbow as drawn */ } if (sleeve && !bare) { this.sever(M2, false, arm); if (fate) this.severed(M2, fate, 1.15 * K, K); } else if (!bare && fate && tick >= fate.broken[arm]!) this.snapped(M2, M1, tick - fate.broken[arm]!, fate.tick + s + 7, sided(fate, arm, s)), fate.slow === ROCK || this.shard(M1, -.25, fate.tick + s + 7, s, fate);
      if (actor) actor.elbow(r, M2, bend, swing && M1);
      else this.put(L.limbs?.[3] ?? 'fore', M2, L.bare ? FLESH : L.S, L.bare ? 1 : j);
      if (!actor && L.bare && !sleeve) this.put('cuff', M2, L.S, j);
      if (!sleeve) this.marks(arm, 1, M2, -0.04, -0.18, 0.06);
      const hand = r ? HR : HL;
      joint(hand, M2, 0, -FA, 0, (r ? P[WR] : P[WL]) + nod);
      if (r && against && !sleeve) this.bandaged(code, prog);
      if (settling < 1 && r && led && !bar && !against && type === 'villager' && code !== ANIM.carry) {
        // The tool comes along in the hand that reaches the work first.
        this.held(type, r, code, P, slide); T.applyMatrix4(PV);
        GM.setPosition(V1.setFromMatrixPosition(GM).add(O.setFromMatrixPosition(HR)).sub(T));
      }
      if (swing && share) { swing.hang(hand, r ? 'haR' : 'haL', M2, r ? 'faR' : 'faL', share); swing.wrist(actor!, r, M2, hand); }
      if (actor) {
        if (type === 'zombie') {
          joint(M3, hand, 0, 0, 0, 0, 0, -s * held);
          actor.bone(r ? 10 : 11, M3);
        } else {
          // Offset the knuckles outside the shaft, then hook the fingertips
          // back around it. The palm socket itself stays on the handle.
          const equipped = r ? L.right || (type === 'villager' && code === ANIM.repair) : L.bow || holding;
          let squeeze = !free && equipped && code !== ANIM.down ? 1 : held;
          if (L.bow && r && code === ANIM.shoot) squeeze *= prog < .3 ? seg(prog, .06, aim.GRAB) : 1 - seg(prog, .548, .565);
          if (code === ANIM.pull) squeeze = seg(prog, .24, .4) * (1 - seg(prog, .92, 1));
          if (type === 'siegeGiant') squeeze = clenched(code, held, r); else if (code === ANIM.crank) squeeze = 1;
          if (blow.tool === 'fist') squeeze = r === blow.alternate ? .18 : 1;
          if (code === ANIM.haul && !(r && club.on)) squeeze = onTimber(prog, r) * .78;
          if (lift) squeeze *= .4;
          if (type === 'villager' && code === ANIM.carry) squeeze *= .42;
          const close = clamp(squeeze, 0, 1);
          const pitch = r ? P[WR] : P[WL];
          // Extreme wrist pitches aim a prop, they shouldn't fold the
          // fingers back through the cuff.
          joint(M3, M2, 0, -FA, 0, clamp(pitch, -.55, .55));
          if (share) swing?.hang(M3, r ? 'haR' : 'haL', M2, r ? 'faR' : 'faL', share);
          joint(M3, M3, s * .029 * close, -.022 * close, 0, 0, 0, -s * mix(.17, 1.24, close));
          const round = type === 'siegeGiant' ? wraps(M3, GM, r, close) : 0;
          actor.bone(r ? 10 : 11, M3);
          joint(M3, M3, 0, -.045, 0, 0, 0, -s * mix(mix(.18, 1.29, close), .42, round));
          actor.bone(r ? 12 : 13, M3);
        }
      }
    }
    if (halved && actor) this.lowerHalf(actor, name, type, cloth, pelvis, P);
    if (actor && fate && lost && !fate.burst) this.loosePart(fate, lost, name, type === 'villager' || type === 'zombie' ? cloth : undefined, K, type === 'longbow' || this.black);
    if (actor && this.gore) for (const l of this.maimed) if (!l.old) this.loosePart(l, l.off, name, undefined, K, type === 'longbow' || this.black);
    if (lift?.held) this.inPalms(lift, prog, K);
    if (carries) this.lugs(carries, type, seed, w, K, j); else if (type === 'villager') this.tools(code, prog, seed, P, led && P[GL] > .4);
    if ((down || landed) && floor !== undefined && (L.right || L.bow)) layFlat(L.bow ? HL : HR, feet, floor, down ? Math.max(landed, this.low?.aside ?? 0) : landed + landed * (1 - landed) * going(w, flop), (L.right === 'spear' || L.right === 'longsword' ? 1.35 : .83) * K, (L.right === 'spear' || L.right === 'longsword' ? .8 : L.bow ? .72 : .21) * K, (type === 'troll' ? .155 : .07) * K, down ? undefined : w.along, down ? this.low?.aside : 0);
    if (fate && (apart || (m && tick >= m.from))) this.disarmed(L, fate, K, w.slung);
    if (down && !fate) this.opens(L, K, w.slung);
    const lying = this.maimed.find(l => l.off === 'armR'); if (lying && !fate) this.letGo(HR, lying, K, 71, 0, 0, 0); // its club goes with the arm
    const inGrip = led && P[GR] > (duel || down || type === 'guard' || prone ? .001 : .4) && (!free || prone);
    if (inGrip && (P[GR] < .999 || w.gives) && FIGHTS.has(type) && L.right) {
      // Coming on guard: from hanging in the fist to pointing where the pose has it.
      comeRound(ease(P[GR]) * (down ? 1 : (1 - flop * going(w, flop)) * (1 - .5 * w.gives)), !down);
      inFist(L.right === 'spear' ? Math.abs(P[GS] * P[GR]) : usesShaft(type) ? onHaft(type, w.slung) * seg(P[GR], .4, .99) : 0, K);
    } else if (inGrip && (L.right === 'sword' || L.right === 'spear')) {
      // Reach limits or injury can shift the palm away from the ideal pose.
      O.setFromMatrixPosition(HR).sub(T.set(0, 0, L.right === 'spear' ? P[GS] : 0).applyMatrix4(GM));
      GM.setPosition(O.add(T.setFromMatrixPosition(GM)));
    } else if (inGrip && w.slung && usesShaft(type)) inFist(onHaft(type, w.slung), K); // the hand is still up at his shoulder with it
    const arms = heldAt(type, L, w.slung, code, inGrip ? GM : HR, this.low);
    if (this.lost) this.letGo(L.bow ? HL : arms, this.lost.fate, K, 71, 0, long(L), 0, this.lost.gone);
    if (cutting) {
      // A short descending stroke. Orient from the body, not the bent wrist,
      // and keep the pommel in the palm throughout the reach.
      joint(M3, R0, 0, 0, 0, -1.31 + 1.56 * seg(prog,.32,.81), .25, .8, .85);
      M3.setPosition(O.setFromMatrixPosition(HR));
      this.put('sword', M3, null);
    } else if (L.right && !(code === ANIM.crank)) { if (type === 'pikeman') pen.bite = biteOf(bentPike()); if (type === 'crossbow' && inGrip) pen.bite = aim.bentSteel(STRING * tautness(code, P)); const at = stowedAt(L.right, w.slung, code, carries, lying, arms); if (at) {
      const sword = this.equipped && type === 'knight';
      this.put(L.right, sword ? this.fitting.copy(at).scale(SV.set(1.22,1.42,1.14)) : at, null);
      if (sword) this.put('greatsword',this.fitting,null);
      if (this.equipped && type === 'mason') this.put('hammerFaces',at,null);
      if (this.equipped && type === 'pikeman') this.put('wingedPoint',at,null);
    } pen.bite = bite; }
    if (L.right === 'sword' && !halved) this.put('scabbard', sheath(M3, K, down ? Math.max(.01, undone) : 0, fate, floor), null);
    if (code === ANIM.capture && bell) {
      V1.setFromMatrixPosition(HR); V2.setFromMatrixPosition(HL);
      pen.tint(CORD);
      span(this.cord, V1, V2, .014);
      span(this.cord, V1.lerp(V2, .5), bell, .014);
    }
    if (type === 'torch' && code !== ANIM.crank) this.torch = this.tv.set(0, 0, 0.5).applyMatrix4(arms);
    if (type in OWN) { feet0.copy(feet); this.gear(type, code, prog, arms, K, down, turnsOf(w, type, stride * K, seed), amp, time, seed); }
    if (type === 'crossbow') { this.drawString(arms, P, code, prog, K); this.behindShield(w, feet, arms, code, speed, prog, K, jumped ? 99 : ticks, down, floor ?? feet.elements[13]); }
    if (L.shield) {
      // reach clamps an overextended arm. Bring the board back to the hand
      // in that case, including during transitions between poses.
      if (holding) {
        O.setFromMatrixPosition(HL).sub(T.set(0, 0, -depth).applyMatrix4(SH)).multiplyScalar(1 - seg(w.slung, .2, .9));
        SH.setPosition(O.add(T.setFromMatrixPosition(SH)));
      }
      // A painted board reads its look from the instance colour (variety.ts); kit colour is not dyed.
      if (this.look && (this.b[L.shield].mesh.material as THREE.Material[])[0]?.userData.lbLooks) { pen.tint(L.D!, j); pen.r = 10 + this.look; this.b[L.shield].put(SH); }
      else this.put(L.shield, SH, L.D, j);
      if (this.equipped && type === 'guard') this.put('boss',SH,null);
      if (this.ws.length) this.caught(SH, tower ? 0.5 : 0.32, tower ? 1 : 0.36);
    }
    if (L.bow) { lets(HL);
      this.drawBow(L.T, P, free && !prone, code === ANIM.shoot && led, led, prog, K, fireArrow, code === ANIM.shoot ? 0 : w.slung, type === 'longbow' ? 1.28 : 1);
    }
    if (L.cape) {
      const sweep = duel ? .16 * duel.reaction + .1 * Math.abs(P[TY]) : 0;
      drape(M3, .16 + clamp(speed, 0, 2) * .22 + sweep, P[TY], P[TR]);
      this.put('cape', M3, L.banner && pen.heat===HOME ? CASTLE_CLOTH : L.C, j);
    }
    if (L.banner) this.flag(this.pole ?? PV, windYaw, K, pen.heat===HOME ? CASTLE_CLOTH : EMB); this.pole = undefined;
  }
}

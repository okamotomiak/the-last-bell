// What is heard of the giant, the grappler, the goblin and the necromancer at the moments of what they do, read off the recorded act.
import { ANIM } from '../../sim/tune.ts';
import { frameAt, pose, POSE, since, type Recording } from '../recording.ts';
import type { SoundName } from '../sound.ts';
import { CAUGHT } from './footPoses.ts';
import { TOLLS } from './necromancer.ts';
import { REEL } from '../../sim/vanguard.ts';
import { CLUBS } from '../../sim/clubs.ts';
import { CRAFT } from '../../sim/craft.ts';
import { riseOf } from './rope.ts';
import { ropeSounds } from './ropework.ts';

/** How far the act is when it is heard, what, how loud, how high, and how hard the ground shakes. */
type Cue = readonly [number, SoundName, number, number, number?];
/** Every heave rings louder than the one before, and the dead rise with the last. */
const swings = (at: number, n: number): Cue => [at, 'knell', [.5, .6, .65, .9][n], n % 2 ? .66 : .72];
/** Both boots of a dwarf come down, and his engine lets go of what steam is left. */
const LANDS: readonly Cue[] = [[.01, 'land', .7, .8], [.01, 'dwarfstep', .9, .8], [.02, 'mail', .4, .9], [.25, 'vent', .35, .85]];
const HAMMER: readonly Cue[] = [[.086,'hammer',.34,1.21],[.245,'hammer',.38,1.15],[.55,'hammer',.83,.71]];
const ACTS: Record<string, Record<number, readonly Cue[]>> = {
  imp: { [ANIM.vault]: [[.12,'land',.48,1.34]], [ANIM.strike]: [[.53,'axebite',.28,1.36]] },
  hellhound: { [ANIM.cower]: [[.1,'beastbreath',.56,.82]], [ANIM.leap]: [[.09,'beast',.58,.94]] },
  cinderborn: { [ANIM.wall]: [[.05,'fuse',.62,1],[.21,'vent',.48,.8],[.47,'vent',.53,1.14],[.69,'vent',.58,1.45]] },
  chainFiend: { [ANIM.pull]: [[.02,'hookshot',.64,.75],[.44,'hookbite',.58,.95],[.64,'winch',.65,1.08]] },
  gargoyle: { [ANIM.roof]: [[.29,'wingbeat',.51,.73]], [ANIM.strike]: [[.33,'crack',.55,1.4]] },
  succubus: { [ANIM.shoot]: [[.21,'knell',.48,1.48]] },
  hellsmith: { [ANIM.strike]: [[.5,'whoosh',.45,.7],[.55,'hammer',.83,.71]], [ANIM.repair]: HAMMER },
  infernalGolem: { [ANIM.throw]: [[.02,'knell',.78,.88],[.65,'heft',.65,.71],[.9,'whoosh',.8,.72]], [ANIM.strike]: [[.55,'golem-slam',.74,.81,.24]] },
  soulReaper: { [ANIM.strike]: [[.41,'swing',.61,.56]] },
  pitLord: { [ANIM.strike]: [[.35,'whoosh',.78,.61],[.55,'thud',.7,.65,.17]] },
  siegeGiant: { [ANIM.wall]: [[.24, 'heft', .7, .9], [.33, 'boulder', .35, 1.2], [.66, 'heft', .8, 1]], [ANIM.roof]: [[.14, 'heft', .7, 1.12], [.44, 'whoosh', .7, .55], [.6, 'golem-step', .7, .9, .2]], /** the stone groans and goes, and then a long step and the arm */ [ANIM.shield]: [[.05, 'heft', .6, .8], [.12, 'grunt', .6, .5], [.18, 'boulder', .35, .8], [.44, 'heft', .5, 1.05], [.65, 'golem-step', .8, .9, .22], [.7, 'whoosh', 1, .5], [.72, 'grunt', .7, .6], [.78, 'boulder', .4, 1.3]], [ANIM.strike]: [[.14, 'grunt', .5, .55], [.4, 'swing', .9, .85], [.56, 'thud', .7, .7, .25], [.56, 'boulder', .6, .8]],
    [CLUBS.grab]: [[.3, 'heft', .5, .95], [.44, 'effort', .4, .5]], [CLUBS.smash]: [[.16, 'grunt', .5, .55], [.45, 'whoosh', .9, .5], [.56, 'thud', .9, .6, .3]], [CLUBS.sweep]: [[.18, 'grunt', .55, .52], [.44, 'whoosh', 1, .48], [.56, 'thud', .8, .7, .3], [.6, 'whoosh', .4, .6]], [CLUBS.breach]: [[.2, 'grunt', .5, .55], [.44, 'whoosh', .9, .55], [.56, 'thud', .9, .6, .25], [.56, 'boulder', .4, .8]], [CLUBS.pound]: [[.3, 'grunt', .35, .6], [.56, 'thud', .8, .65, .2], [.56, 'boulder', .4, .85]] },
  stealthGrappler: { [ANIM.work]: [[.927, 'scuff', .3, 1]] /* the second boot on the top of the wall */, [ANIM.leap]: [[.04, 'effort', .25, 1.25], [.12, 'whoosh', .25, 1.3], [.53, 'land', .5, .95], [.56, 'scuff', .2, 1.1]], [ANIM.crank]: [[.46, 'effort', .16, 1.35], [.5, 'whoosh', .28, 1.7]] },
  vanguard: { [REEL.aim]: [[.3, 'latch', .4, 1.1], [.55, 'hookshot', .8, 1.05], [.92, 'hookbite', .7, 1]], [REEL.fly]: [[.03, 'vent', .6, 1.05], [.04, 'winch', .7, 1.08], [.06, 'dwarf-effort', .4, 1], [.5, 'whoosh', .6, .8]], [REEL.smash]: [[.3, 'dwarf-effort', .8, .95], [.44, 'whoosh', .6, .7], [.55, 'clash', .3, .7]], [REEL.flip]: [[.04, 'vent', .5, 1.2], [.06, 'dwarf-effort', .4, 1.05], [.4, 'whoosh', .35, 1.1]], [REEL.alight]: LANDS, [REEL.slide]: LANDS,
    /** both axes over the rail, up, and down on the boards */ [REEL.rail]: [[.16, 'clash', .5, 1.15], [.22, 'dwarf-effort', .5, 1], [.5, 'dwarf-effort', .6, .95], [.74, 'land', .55, .85], [.74, 'dwarfstep', .8, .85], [.76, 'mail', .35, .95]],
    [REEL.latch]: [[.55, 'whoosh', .5, .75], [.93, 'hookbite', .8, .85], [.95, 'dwarf-effort', .6, .95]], /** and in between its own groans as it heaves */ [REEL.cling]: [[.12, 'whoosh', .4, .9], [.17, 'dwarf-effort', .6, 1], [.24, 'grunt', .5, .48], [.43, 'whoosh', .4, .95], [.48, 'dwarf-effort', .6, 1], [.62, 'grunt', .45, .42], [.8, 'whoosh', .8, .5], [.83, 'grunt', .7, .5], [.86, 'clash', .3, 1.1]] },
  demolitionist: { [REEL.aim]: [[.3, 'latch', .4, 1], [.55, 'hookshot', .8, .95], [.92, 'hookbite', .7, .95]], [REEL.fly]: [[.03, 'vent', .6, .95], [.04, 'winch', .7, .95], [.06, 'miner-effort', .45, 1], [.5, 'whoosh', .6, .75]], [REEL.smash]: [[.2, 'miner-effort', .7, .95], [.55, 'keg', 1, 1], [.55, 'fuse', .9, 1]], [REEL.flip]: [[.04, 'vent', .5, 1.1], [.06, 'miner-effort', .4, 1.05], [.45, 'hookshot', .7, .95], [.47, 'whoosh', .4, 1.6]], [REEL.alight]: [...LANDS, [.6, 'clash', .15, 1.5]] },
  /** the ground opens, and then his fist on the rock */ mountainMage: { [CRAFT.heave]: [[.03, 'earthstir', .6, .9], [.22, 'crack', .5, .75], [.24, 'boulder', .5, 1.25], [.46, 'miner-effort', .6, .9], [.55, 'thud', .7, .75, .06]],
    [CRAFT.catch]: [[.12, 'miner-effort', .7, .85], [.5, 'whoosh', .5, .5], [.55, 'heft', .8, .7, .1]], [CRAFT.hold]: [[.02, 'rumble', .3, 1.2], [.5, 'scrape', .15, .6]],
    [CRAFT.hurl]: [[.3, 'miner-effort', .8, .8], [.5, 'whoosh', .9, .5], [.55, 'heft', .7, .85]], [CRAFT.aside]: [[.1, 'miner-effort', .6, .9], [.5, 'whoosh', .8, .55]], [CRAFT.lower]: [[.2, 'rumble', .25, 1.1]] },
  sapper: { [ANIM.strike]: [[.4, 'effort', .2, .9], [.86, 'wrench', .32, 1]] },
  powderGoblin: { [ANIM.wall]: [[.06, 'whoosh', .2, 1.5], [CAUGHT, 'fuse', .8, 1], [.62, 'whoosh', .4, 1.2]] },
  necromancer: { [ANIM.wall]: TOLLS.map(swings) },
};
/** Ticks after one of the dead is called: the earth stirs under its fingers, it growls low, and scrapes a leg in under it. */
const WAKES: readonly (readonly [number, SoundName, number, number])[] = [[2, 'earthstir', .5, 1], [3, 'stir', .6, 1], [20, 'growl', .4, .62], [42, 'stir', .7, .85], [70, 'groan', .3, .8]];
const A = new Float32Array(POSE), B = new Float32Array(POSE);
export interface Heard { name: SoundName; vol: number; rate: number; shake: number; x: number; y: number; z: number }
/** Everything of theirs that begins after tick a and by tick b. */
export function actSounds(r: Recording, a: number, b: number): Heard[] {
  const out: Heard[] = []; if (b <= a || b - a > 60) return out; const fa = frameAt(r, a), fb = frameAt(r, b);
  for (const m of r.bodies) {
    const acts = m && ACTS[m.type ?? '']; if (!acts || m.born > b || m.died <= b || !pose(r, m.slot, b, fb, B)) continue;
    const code = Math.floor(B[8] + 1e-3), cues = acts[code];
    if (code === ANIM.work && m.type === 'stealthGrappler' && B[8] % 1 < .99 && m.born <= a && pose(r, m.slot, a, fa, A)) {
      const whose = r.events.findLast(e => e.type === 'climb' && e.id === m.id && e.tick <= b)?.line ?? m.id, hook = r.shots.filter(s => s.what === 'hook' && s.by === whose && s.end !== null && s.end <= b).at(-1); if (hook) ropeSounds(riseOf(hook, A[1]) / .96, riseOf(hook, B[1]) / .96, (name, vol, rate) => out.push({ name, vol, rate, shake: 0, x: B[0], y: B[1], z: B[2] }));
    } if (!cues) continue;
    // an act that was not on yet, or has begun over again, is heard from its beginning
    const p = B[8] - code, q = m.born <= a && pose(r, m.slot, a, fa, A) && Math.floor(A[8] + 1e-3) === code && A[8] - code <= p ? A[8] - code : -1;
    for (const [at, name, vol, rate, shake = 0] of cues) if (at > q && at <= p) out.push({ name, vol, rate, shake, x: B[0], y: B[1], z: B[2] });
  }
  for (let i = since(r.events, a - 71); i < r.events.length && r.events[i].tick <= b; i++) { const e = r.events[i];
    if (e.tick > a && e.infernal === 'cut') { // the axe goes through a link
      const [x,y,z] = e.pos;
      out.push({ name:'hookbite', vol:.95, rate:1.45, shake:.05, x,y,z });
    }
    if (e.tick > a && e.infernal === 'spill') {
      const [x,y,z] = e.pos;
      out.push({ name:'planks', vol:.88, rate:.87, shake:.1, x,y,z });
    }
    if (e.tick > a && !e.infernal && (e.castTicks || e.steam?.swing?.linked)) {
      // Recasting on the glide has no separate aiming clip.
      const [x, y, z] = e.pos;
      out.push({ name: e.castTicks ? 'hookshot' : 'hookbite', vol: .68, rate: 1.12, shake: 0, x, y, z });
    }
    if (e.type === 'spawn' && /from the dead/.test(e.observed)) for (const [late, name, vol, rate] of WAKES) if (e.tick + late > a && e.tick + late <= b) out.push({ name, vol, rate, shake: 0, x: e.pos[0], y: e.pos[1], z: e.pos[2] }); }
  return out;
}

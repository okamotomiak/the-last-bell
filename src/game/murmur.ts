// Boots, paws and bows: small sounds, heard from close by. In a crowd the nearest few carry and the rest go under.
import * as THREE from 'three';
import type { SoundName } from './sound.ts';
import type { Noise } from './view/gait.ts';

type Say = (n: SoundName, vol: number, pan?: number, rate?: number) => void;
const V = new THREE.Vector3(), ARMOURED = new Set(['guard', 'knight', 'blackKnight', 'captain', 'shield', 'footman', 'pikeman', 'reliefCavalry', 'vanguard', 'demolitionist']);
/** What a foot of each kind sounds like: which sound, how loud, how deep. Anyone else walks in boots. */
const FEET: Record<string, readonly [SoundName, number, number]> = {
  orc: ['stomp', .8, .9], orcbow: ['stomp', .65, .96], pikeman: ['tread', .66, .82], zombie: ['tread', .4, .86], ladder: ['tread', .6, .9], /* a ladder on the shoulder */ bar: ['tread', .6, .9], knight: ['tread', .6, .88], blackKnight: ['tread', .6, .84], shield: ['tread', .56, .92],
  bear: ['plod', .8, 1], zombear: ['plod', .8, .88], dog: ['paw', .6, 1], warhorse: ['hoof', .62, .8], bayHorse: ['hoof', .36, 1.12], griffin: ['paw', .8, .7], wyvern: ['plod', .8, .8], powderGoblin: ['paw', .8, 1.5], stealthGrappler: ['paw', .3, 1.1], reliefCavalry: ['tread', .6, .88], vanguard: ['dwarfstep', .7, 1.06], demolitionist: ['dwarfstep', .7, .94], mountainMage: ['pad', .8, .7],
};
/** Wings beating down: how loud, how deep. The big ones are heard from further off. */
const WINGS: Record<string, readonly [SoundName, number, number, number]> = { wyvern: ['wingbeat', .66, .44, 45], griffin: ['wingbeat', .62, .52, 40], giantEagle: ['wingbeat', .34, .95, 34], harpy: ['wingbeat', .28, 1.2, 28], batSwarm: ['bats', 1, 1, 34] };
const BOOT = ['tread', .5, 1] as const;
/** What was just heard covers anything fainter for a while: how loud that was and when, by the clock of the battle. */
interface Cover { vol: number; tick: number; /** ticks until it covers nothing a third as loud */ fades: number }
const feet: Cover = { vol: 0, tick: -1e9, fades: 48 }, bows: Cover = { vol: 0, tick: -1e9, fades: 60 }, walls: Cover = { vol: 0, tick: -1e9, fades: 100 }, flocks: Cover = { vol: 0, tick: -1e9, fades: 60 };
/** Pikemen come in ranks: one man's boots do not cover the next one's. */
const ranks: Cover = { vol: 0, tick: -1e9, fades: 9 };
/** War horses at a gallop: the hooves of one roll on through those of the next. */
const herd: Cover = { vol: 0, tick: -1e9, fades: 7 };
/** A running bear's two paws land as one. */
const bounds: Cover = { vol: 0, tick: -1e9, fades: 88 };
/** Whether a sound this loud gets through, which then covers the next. A clock that went back starts over. */
function carries(c: Cover, vol: number, tick: number) {
  const since = tick - c.tick;
  if (since >= 0 && vol < 1.12 * c.vol * Math.exp(-since / c.fades)) return false;
  c.vol = vol; c.tick = tick; return true;
}
/** Plays what was noted since the last picture. say: play() of sound.ts. shake: how hard the ground shakes the view. */
export function murmur(noises: readonly Noise[], cam: THREE.Camera, tick: number, say: Say, shake: (by: number) => void) {
  const all = noises.map(n => {
    const d = cam.position.distanceTo(V.set(n.x, n.y, n.z)); V.project(cam);
    // What nobody sees is kept behind what is shown.
    const seen = V.z < 1 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.3 ? 1 : .4, far = (reach: number, by: number) => Math.max(0, 1 - d / reach) ** by;
    return { ...n, pan: V.x * .7, seen, far, near: far(28, 1.3), soft: far(20, 1.7) * seen * Math.min(1, .55 + n.speed * .2) };
  }).sort((a, b) => b.soft - a.soft);
  for (const { what, type, speed, pan, seen, far, near, soft } of all) {
    const hard = near * Math.min(1, .55 + speed * .2);
    if (what === 'draw') { const v = .42 * far(14, 1.5) * seen ** 1.5; if (v > .02 && carries(bows, v, tick)) say('bend', v, pan); }
    else if (what === 'span' || what === 'latch') { if (near) say(what, .9 * far(20, 1.3) * seen, pan); }
    else if (what === 'wing') { const w = WINGS[type], v = w ? w[1] * far(w[3], 1.3) * seen * (.5 + .5 * speed) : 0; if (v > .02 && (type !== 'batSwarm' || carries(flocks, v, tick))) { if (type === 'batSwarm') { /* no two of them pass alike: one close and shrill, the next low and half heard */ const u = Math.random(); say(w[0], v * (.4 + .6 * u), pan, .72 + .35 * u + .3 * Math.random()); } else say(w[0], v, pan, w[2] * (.95 + .1 * Math.random())); } }
    else if (what === 'settle') { const v = far(34, 1.3) * seen; if (v > .02) { if (speed > 1.5) { say('planks', .8 * v, pan, type === 'griffin' ? .9 : .8); say('creak', .3 * v, pan, .75); } say('thud', (type === 'griffin' ? .75 : .55) * v, pan, type === 'griffin' ? .72 : .65); say('rake', .3 * v, pan, .8); } }
    else if (what === 'step' && type === 'griffin' && speed >= 5) { const v = far(34, 1.3) * seen; if (v > .02) say('thud', .6 * v, pan, .84); /* its hind feet come down, and right after them the front */ }
    else if (what === 'jaws') { const v = far(45, 1.2) * seen; if (v > .02) { if (type === 'harpy') say('rake', .7 * v, pan, 1.15); /* she has claws, no jaws */ else say('jaws', .95 * v, pan, .9); } }
    else if (what === 'cry') { const v = speed * far(60, 1.1) * (.5 + .5 * seen); if (v > .02) { if (type === 'wyvern') { say('screech', .8 * v, pan, .62 + .08 * Math.random()); if (speed > 1) say('roar', .7 * v, pan, .72); } else if (type === 'harpy') say('screech', .6 * v, pan, 1.1 + .1 * Math.random()); else say('eagle', .8 * v, pan, .84 + .1 * Math.random()); } }
    else if (what === 'ruffle' || what === 'beastbreath') { const v = (what === 'ruffle' ? .5 : .34) * far(24, 1.3) * seen; if (v > .02) say(what, v, pan); }
    else if (what === 'startle') { const v = .6 * far(30, 1.3) * seen; if (v > .02) say('startle', v, pan, .94 + .12 * Math.random()); }
    else if (what === 'growl') { const v = .6 * far(20, 1.3) * seen; if (v > .02) say('growl', v, pan, .94 + .12 * Math.random()); }
    else if (what === 'haul') { const v = .85 * far(18, 1.3) * seen; if (v > .02) say('haul', v, pan, type === 'troll' ? .92 : 1); }
    else if (what === 'edge' || what === 'land') { // over the wall: cloth and leather dragged across the edge, both boots on the ground inside
      const v = (what === 'land' ? .75 : .5) * far(28, 1.3) * seen; if (v < .02 || !carries(walls, v, tick)) continue;
      const deep = type === 'orc' || type === 'captain' || type === 'blackKnight' || type === 'shield' ? .82 : .95;
      if (what === 'edge') { say('drag', 1.3 * v, pan, deep); say(type === 'zombie' ? 'groan' : type === 'orc' ? 'grunt' : 'effort', .5 * v, pan, deep); }
      else { say('land', v, pan, deep); if (type === 'orc') say('stomp', .7 * v, pan, deep); if (ARMOURED.has(type)) say('mail', .4 * v, pan, .9); }
    }
    else if (type === 'dornak') { // told of its forefeet only: they carry the weight and are what one looks at
       const big = far(45, 1.3), h = big * Math.min(1, .55 + speed * .2); if (big) { say('beast', h, pan); say('creak', .1 * big, pan, .8); shake(.12 * big * Math.min(2, speed)); } }
    else if (!near) continue;
    else if (type === 'siegeGiant') { say('golem-step', 1.1 * hard, pan, .8); say('thud', .5 * hard, pan, .55); shake(.09 * near); }
    else if (type === 'troll') say('troll-step', 1.5 * hard, pan);
    else if (type === 'claws') say('rake', (.3 + .6 * Math.random() ** 1.5) * near, pan, .68 + .5 * Math.random()); // claws bite the wall and drag before they hold: one hold hard and deep, the next a light scratch
    else if (type === 'scales') say('scuff', .3 * soft, pan, 1 + .2 * Math.random()); // a boot finding its foothold on the way down a flank
    else if (type === 'staff') say('stick', .3 * soft, pan, .8); // the necromancer's, on the ground
    else if (type === 'zombear' && speed > 2.5) { if (carries(bounds, near, tick)) { say('bound', .8 * near, pan, .74); say('pound', 1.15 * near, pan, .74); /* deeper than a club on earth: half a ton comes down */ } }
    else if (type === 'warhorse' && speed > 3.5) { // half a ton and a man in mail on every hoof: the ground first, the ring of the shoe over it
      const v = .62 * near * (.4 + .6 * seen); if (carries(herd, v, tick)) { say('plod', 1.25 * v, pan, .64); say('hoof', v, pan, .7); }
    }
    else {
      const [name, vol, rate] = FEET[type] ?? BOOT, v = vol * soft;
      if (v < .02 || !carries(type === 'pikeman' ? ranks : feet, v, tick)) continue;
      say(name, v, pan, rate);
      if (ARMOURED.has(type)) say('mail', (type === 'pikeman' ? .22 : .13) * soft, pan, .95);
      if ((type === 'vanguard' || type === 'demolitionist') && Math.random() < .14) say('vent', .22 * soft, pan, 1.3); // the boiler on his back lets off a little
      if (type === 'warhorse') say('plod', .7 * v, pan, .8); // the weight of him under the ring of the shoe
      if (type === 'powderGoblin') say('flex', .22 * soft, pan, 1.5); // the staves of the keg on its back
      if (type === 'bar') say('flex', .5 * soft, pan); // the long poles give with every step
      if (type === 'zombie' && Math.random() < .45) say('scuff', .5 * soft, pan, .9); // the bad leg drags
      if (type === 'zombie' && Math.random() < .12) say('groan', .3 * near, pan);
      if (type === 'zombear' && Math.random() < .07) say('groan', .4 * near, pan, .62);
      if (type === 'orc' && speed > 1.6 && Math.random() < .12) say('grunt', .3 * near, pan);
    }
  }
}

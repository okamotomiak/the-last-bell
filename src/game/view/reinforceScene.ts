// The reinforcements by themselves, for filming: ?gallery&scene=units&only=pikes|pikemarch. Made up by hand, like the rest of the gallery.
import type { Show, Anim } from './show.ts';
import { tip } from './show.ts';
import { ANIM } from '../../sim/tune.ts';
import { bodyShape } from '../../sim/roster.ts';
import { CLUBS, GRAB, GRIPS, POUND, SMASH } from '../../sim/clubs.ts';
import { DOES, TAKES } from '../../sim/irregulars.ts';
import { RELOAD, SPAN, WINDS } from '../../sim/spanning.ts';
import { sapperScene } from './sapperScene.ts';
import { MOUNTS, SEAT, SEATED, type Rider } from '../../sim/saddle.ts';
import { HZ, tickOf, type Shot } from '../../sim/tune.ts';

/** How high the wall is that the grappler climbs over here. */
const EDGE = 2.5;
const clamp = (x: number) => Math.max(0, Math.min(.999, x));
/** Down to the ground on his back or face from time t on. */
const fall = (at: number, lean = -1.5, drop = .6): Anim => (t, a) => { const s = Math.max(0, t - at), u = Math.min(1, s * s * 2.6 + s * .8); if (s > 0) { tip(a, [1, 0, 0], lean * u); a[1] -= drop * u; a[8] = ANIM.down; a[9] = 0; } };

/** What a harpy does to people, a second in, at the pace of a battle: harpy-rake tears at somebody in passing, -grab seizes him and flies off with him, -carry has him already, and in -robbed an eagle takes him from her. */
function harpyScene(g: Show, act: string) {
  const { r, hh } = bodyShape('harpy'), y = r + hh, robbed = act === 'robbed', taken = act === 'grab' ? 33 : act === 'carry' ? -300 : NaN, up = (n: number) => Math.min(1.5, Math.max(0, n - taken - 40) * .025), on = (n: number) => Math.max(0, n - taken - 40) * .06;
  const her: Anim = (t, a) => {
    const n = (t - 1) * HZ; // in ticks, as the battle counts
    if (act === 'rake') { a[1] += n < -15 ? 2.3 - (n + 15) * .034 : n < 0 ? 2.3 - .036 * (n + 15) : 1.76 + Math.min(1.9, n * .022); a[2] += n < 0 ? n * .085 : n * .055; a[8] = n < -45 ? ANIM.wall + .8 : n < -15 ? ANIM.roof + .5 : n < 0 ? ANIM.strike + .55 : ANIM.wall + .8; return; }
    if (robbed) { a[1] += 3; a[2] += n * .05; a[8] = n < 0 ? ANIM.crank + .8 : ANIM.wall + .5; return; }
    if (n < taken) { const u = Math.max(0, n / 33); a[1] += 2.05 - .43 * u + Math.max(0, -n) * .012; a[2] += n < 0 ? n * .09 - 2.2 : -2.2 * (1 - u) ** 1.5; a[8] = n < 0 ? ANIM.wall + .8 : ANIM.roof + .83 * u; return; }
    a[1] += 1.62 + up(n); a[2] += on(n); a[8] = ANIM.crank + .8;
  };
  g.body('unit', 'harpy', 'raid', [r, hh, r], [0, y, 0], 0, her);
  if (robbed) { const e = bodyShape('giantEagle'); g.body('unit', 'giantEagle', 'home', [e.r, e.hh, e.r], [0, e.r + e.hh, 0], 0, (t, a) => { const n = (t - 1) * HZ; a[1] += Math.max(3.4, 3.4 - n * .03); a[2] += n * .05; a[8] = n < 0 ? ANIM.roof + .62 : ANIM.crank + .9; }); }
  g.man('archer', 'home', 0, 0, 180, (t, a) => { const n = (t - 1) * HZ; if (robbed) { a[1] += n < 0 ? 1.45 : 1.85; a[2] += n * .05; a[8] = ANIM.cower + .9; } else if (n >= taken) { a[1] += .1 + up(n); a[2] += on(n); a[8] = ANIM.cower + .9; } });
  return g;
}

export function reinforceScene(g: Show, only: string) {
  if (only === 'pikes' || only === 'pikemarch') {
    const spots = [[-.45, 0], [.45, 0], [-.45, -.95], [.45, -.95]];
    spots.forEach(([x, z], i) => { const rear = i > 1; g.man('pikeman', 'home', x, z, 0, (t, a) => {
      const walk = Math.min(0, t - 2) * 1.3; a[2] += walk; if (t < 2) { a[8] = ANIM.move; return; }
      const s = t - 2 - i * .06, set = clamp(s / .67) * .49, blow = (s - 2 - i * .35) / 1.3, u = blow > 0 && s < 9 ? blow % 1 : -1;
      a[8] = (rear ? ANIM.roof : ANIM.wall) + (u >= 0 ? .5 + u * .4995 : Math.max(0, set));
    }); });
    if (only === 'pikes') { const id = g.body('unit', 'warg', 'raid', [.25, .32, .25], [0, .57, 14], 180, (t, a) => { const s = Math.max(0, t - 4), run = Math.min(s * 5.2, 9.2); a[2] -= run; const j = Math.max(0, Math.min(1, (run - 7.2) / 2)); a[1] += Math.sin(j * Math.PI) * .7; if (run >= 9.2) fall(4 + 9.2 / 5.2, .001)(t, a); }); g.wound(4 + 9.2 / 5.2, id, 'body', 'cut', { last: true }); g.at(4 + 9.2 / 5.2, 'down', id, [0, .5, 4.8]); }
  }
  // Five bats in an archer's face, and one of them shot: as sim/air.ts has them fly.
  if (only === 'bat-swarm') {
    const { r, hh } = bodyShape('batSwarm'); g.man('archer', 'home', 0, 0, 0, (_, a) => { a[8] = ANIM.shoot + .5; });
    for (let n = 0; n < 5; n++) {
      const id = g.body('unit', 'batSwarm', 'raid', [r, hh, r], [0, r + hh, 0], 0, (t, a) => {
        const s = n || t < 3 ? t : 3, k = s * HZ, turn = k * (.034 + n * .004) * (n % 2 ? 1 : -1) + n * 1.26, bob = Math.sin(k * .07 + n * 2.1), beat = ((k + n * 31) % 96 + 96) % 96, near = beat < 40 ? Math.sin(beat / 40 * Math.PI) : 0, far = (1.7 + bob * .5) * (1 - .8 * near);
        a[0] += Math.sin(turn) * far; a[2] += Math.cos(turn) * far; a[1] += 1.9 + bob * .5 * (1 - near) - .5 * near; a[8] = beat < 40 ? ANIM.roof + .6 : ANIM.wall + .6; if (s < t) { a[1] = Math.max(r, a[1] - 4.9 * (t - s) ** 2); a[8] = ANIM.down; a[9] = 0; }
      }); if (!n) { g.wound(3, id, 'body', 'arrow', { last: true }); g.at(3, 'down', id, [0, 1.5, 0]); }
    }
    return g;
  }
  // Creatures: <kind>-go crosses the picture, <kind>-stay stands or hovers, <kind>-die is struck down. Horses walk first and then run.
  if (/^harpy-(grab|carry|rake|robbed)$/.test(only)) return harpyScene(g, only.slice(6));
  const [who, act] = only.split('-'), type = ({ griffin: 'griffin', eagle: 'giantEagle', bat: 'batSwarm', harpy: 'harpy', wyvern: 'wyvern', warhorse: 'warhorse', horse: 'bayHorse' } as const)[who];
  if (type) {
    const { r, hh } = bodyShape(type), y = r + hh, sky = !['griffin', 'wyvern', 'warhorse', 'bayHorse'].includes(type), legs = type === 'warhorse' || type === 'bayHorse', fly = type === 'giantEagle' ? 8 : 5.5;
    const id = g.body('unit', type, 'raid', [r, hh, r], [0, y, 0], act === 'go' ? 90 : 0, (t, a) => {
      if (act === 'stay') { if (sky) { a[1] += 1.6 + .06 * Math.sin(t * 4); a[8] = ANIM.wall + .6; } return; }
      if (act === 'go') {
        if (legs) { const s = Math.max(0, t), v = s < 4 ? 1.5 * s : 6 + (s - 4) * (type === 'warhorse' ? 5.2 : 4.6); a[0] += v - 14; return; }
        const u = Math.max(0, t), up = sky ? 1 : Math.min(1, Math.max(0, (u - 2) / 1.2)), far = sky ? u * fly : Math.max(0, u - 2) * 5 + (type === 'wyvern' ? Math.min(u, 2) * .8 : Math.min(u, 2) * 1), land = sky ? 0 : Math.max(0, Math.min(1, (u - 5) / 1.4)), lift = up * (1 - land) * 2.6;
        a[0] += far - 14 - (u > 5.8 && !sky ? (u - 5.8) * 5 : 0); a[1] += sky ? 2.2 : lift; a[8] = sky ? ANIM.wall + .42 : lift > .02 && u < 6.4 ? (u > 5 ? ANIM.work + .7 : ANIM.wall + (u < 3.2 ? .85 : .42)) : 0; return;
      }
      if (act === 'bite' || act === 'shove') { const u = t < 1 ? 0 : (t - 1) / 1.4 % 1; a[8] = (act === 'bite' ? ANIM.strike : ANIM.sweep) + Math.min(.999, u); return; }
      if (act === 'dive') { const u = Math.max(0, Math.min(1, t / 1.4)); a[1] += 5 - 4 * u; a[2] += u * 7 - 7; a[8] = t < 0 ? ANIM.wall + .4 : u < .75 ? ANIM.roof + .5 : ANIM.crank + .8; return; }
      const drop = sky ? 3 : 0, s = Math.max(0, t - 1), fallen = Math.min(drop, 4.9 * s * s); a[1] += drop - fallen; if (s > 0) { const q = Math.min(1, s * 2); tip(a, [0, 0, 1], 1.5 * q); a[1] -= hh * q * (fallen >= drop ? 1 : 0); a[8] = ANIM.down; a[9] = 0; } else if (sky) a[8] = ANIM.wall + .5;
    });
    if (act === 'die') { g.wound(1, id, 'body', 'cut', { last: true }); g.at(1, 'down', id, [0, y, 0]); }
  }
  // The siege giant at a wall: giant-club picks up a pole, walks and breaks stones with it, giant-pound uses his fists, on a wall as high as he is or, with giant-low, on what is left of one. giant-smash is the club on one man, giant-sweep on several.
  if (who === 'giant' && (act === 'club' || act === 'smash' || act === 'sweep' || act === 'pound' || act === 'low')) {
    const { r, hh } = bodyShape('siegeGiant'), y = r + hh, armed = act === 'club' || act === 'smash' || act === 'sweep', near = armed ? 2 : 1.25, wall = 6, k = g.pieces.length, begins = armed ? 5.6 : 1, T = armed ? SMASH : POUND, rows = act === 'smash' || act === 'sweep' ? 0 : act === 'low' ? 2 : 6;
    for (let j = 0; j < rows; j++) for (let i = 0; i < 5; i++) g.put('stone', (i - 2) * .91, wall + .25, 0, { y: .25 + j * .502 }); if (rows) g.tie('mortar', g.pieces.slice(k).map(p => p.id));
    const id = g.body('unit', 'siegeGiant', 'raid', [r, hh, r], [0, y, wall - near], 0, (t, a) => {
      const u = (t - .6) * HZ; if (armed && t < begins) { a[2] -= Math.max(0, Math.min(3.2, (begins - .4 - t) * 1.1)); a[8] = u < 0 ? ANIM.move : u < GRAB ? CLUBS.grab + clamp(u / GRAB) : ANIM.move + CLUBS.bears; return; }
      const n = (t - begins) * HZ / T; if (n >= 0) a[8] = (armed ? act === 'smash' ? CLUBS.smash : act === 'sweep' ? CLUBS.sweep : CLUBS.breach : CLUBS.pound) + clamp(n % 1);
    });
    if (armed) { const log = g.body('log', 'post', 'home', [.2, 2.4, .2], [.1, .2, wall - near - 2.2], 0, (_, a) => tip(a, [0, 0, 1], 1.45)), e = g.events.length; g.at(.6 + GRAB * GRIPS / HZ, 'grab', id, [0, .2, 1.8], 1500, log); g.events[e].club = 'takes'; }
    if (rows) for (let i = 0; i < 6; i++) g.at(begins + (i + .55) * T / HZ, 'chop', id, [0, rows > 2 ? 2 : .9, wall], 1500, g.pieces[k].id); return g;
  }
  if (who === 'sapper' && sapperScene(g, act)) return g;
  // People: <name>-go walks, <name>-<act> does that one thing over and over, <name>-die falls. Riders: -go, -shoot, -charge, -strike.
  const folk = ({ sapper: 'sapper', grappler: 'stealthGrappler', goblin: 'powderGoblin', giant: 'siegeGiant', necro: 'necromancer' } as const)[who];
  if (folk) {
    const { r, hh } = bodyShape(folk), y = r + hh, ACTS: Record<string, [number, number]> = { strike: [ANIM.strike, 70], crawl: [DOES.crawl, 60], cast: [DOES.cast, TAKES.cast + 30], climb: [DOES.rope, 90], over: [DOES.rope, 240], knife: [DOES.knife, TAKES.knife + 20], fuse: [DOES.fuse, TAKES.fuse], lift: [DOES.lift, TAKES.lift + TAKES.hurl + 40], ring: [DOES.ring, TAKES.ring + 20] }, k = ACTS[act];
    const id = g.body('unit', folk, 'raid', [r, hh, r], [0, y, 0], act === 'go' ? 90 : 0, (t, a) => {
      if (act === 'go' || act === 'crawl') { const v = act === 'crawl' ? .7 : folk === 'powderGoblin' ? 3.6 : folk === 'siegeGiant' ? 1.1 : folk === 'necromancer' ? 1 : 1.5; a[act === 'go' ? 0 : 2] += Math.max(0, t) * v - 3; if (act === 'crawl' && t > 0) a[8] = DOES.crawl; return; }
      if (act === 'die') return fall(1, 1.5, hh)(t, a); if (!k || t < 0) return;
      const n = Math.floor(t * HZ / k[1]), p = t * HZ % k[1];
      if (act === 'lift') { a[8] = p < TAKES.lift ? DOES.lift + clamp(p / TAKES.lift) : p < TAKES.lift + 25 ? DOES.hold : DOES.hurl + clamp((p - TAKES.lift - 25) / TAKES.hurl); return; }
      if (act === 'climb') { a[1] += .4 + n * .5 + p / k[1] * .5; a[8] = DOES.rope + a[1] * .62 % 1 * .78; return; } if (act === 'over') { // up the last of a rope and in over the edge of a wall, as irregulars.ts takes her there
        const s = p / HZ, up = Math.min(EDGE + y + .03, EDGE + y - 1.5 + 1.1 * s), rise = EDGE + y + .03 - up, on = Math.max(0, s - 1.53 / 1.1) * .9; a[1] = up; a[2] = Math.min(1.2, .3 + on); a[8] = on >= .9 ? 0 : DOES.rope + (rise > 0 ? .8 + .099 * (1 - rise / 1.45) : .9 + .09 * Math.min(1, on / .9)); return;
      }
      if (act === 'fuse' && n) { a[9] = 0; return fall(1, -1.5, hh)(t, a); }
      const T = act === 'strike' ? k[1] : TAKES[act as keyof typeof TAKES] ?? k[1]; a[8] = p < T ? k[0] + clamp(p / T) : 0;
    });
    if (act === 'die') { g.wound(1, id, 'body', 'cut', { last: true }); if (folk === 'sapper' || folk === 'necromancer') g.at(1, 'down', id, [0, folk === 'sapper' ? y : .6, 0]); } if (act === 'fuse') { g.at(1, 'blast', id, [0, .6, 0], 1); g.at(1, 'down', id, [0, .6, 0]); g.wound(1, id, 'body', 'burn', { last: true }); }
    const toss = (what: Shot['what'], t: number, to: [number, number, number], T: number) => g.shots.push({ id: g.shots.length + 1, by: id, side: 'raid', born: tickOf(t), end: tickOf(t + T), from: [0, 1.45, 0], vel: [to[0] / T, (to[1] - 1.45) / T + 4.9 * T, to[2] / T], acc: [0, -9.8, 0], fire: false, hit: null, what });
    if (act === 'cast') for (let i = 0; i < 5; i++) toss('hook', (k[1] * i + TAKES.cast * .55) / HZ, [0, 3, 1.4], .7); if (act === 'knife') for (let i = 0; i < 3; i++) toss('knife', (k[1] * i + TAKES.knife * .55) / HZ, [0, 1, 6], .4);
    if (act === 'climb') toss('hook', -1, [0, 6, .35], .7);
    if (act === 'over') { const n = g.pieces.length; for (let j = 0; j < EDGE * 2; j++) for (let i = 0; i < 5; i++) g.put('stone', (i - 2) * .91, 1, 0, { y: .25 + j * .5 }); g.tie('mortar', g.pieces.slice(n).map(p => p.id)); toss('hook', -1, [0, EDGE, .85], .7); }
    if (act === 'lift') g.body('boulder', undefined, 'raid', [.42, .42, .42], [0, .42, 1.15], 0, (t, a) => { const u = Math.max(0, t * HZ) % k[1], p = Math.min(1, u / TAKES.lift), q = Math.max(0, u - TAKES.lift - 25) / TAKES.hurl, e = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); }, lap = e((p - .3) / .3), chest = e((p - .62) / .3), up = e(q / .42), out = e((q - .42) / .13), s = Math.max(0, q - .55) * TAKES.hurl / HZ; a[1] = .47 + .68 * lap + 1.2 * chest + 2.15 * up - .3 * out - 4.9 * s * s; a[2] = 1.05 + .1 * (1 - lap) - .15 * chest - .75 * up * (1 - out) + .55 * out + 9 * s; if (a[1] < .42) a[1] = .42; });
  }
  // The crossbowman: crossbow-drill shoots, winds and shoots again; -go carries his shield there and sets it down; -die falls behind it.
  if (who === 'crossbow') {
    const shot = SPAN.aim * SPAN.kick, id = g.man('crossbow', 'home', 0, 0, act === 'go' ? 90 : 0, (t, a) => {
      if (act === 'go') { a[0] += Math.min(6, Math.max(0, t) * 1.3) - 5; return; } if (t < 0) return; if (act === 'die' && t > 4) return fall(4, -1.5, .6)(t, a);
      const u = t % RELOAD; a[8] = u < shot ? ANIM.shoot + clamp(u / SPAN.aim) : WINDS + clamp((u - shot) / SPAN.wind);
    });
    if (act === 'die') { g.wound(4, id, 'body', 'arrow', { last: true }); g.at(4, 'down', id, [0, .87, 0]); }
    for (const t of [2, 5]) if (act === 'drill') g.wound(t, id, 'shield', 'arrow');
  }
  const rider = ({ elf: 'griffinKnight', relief: 'reliefCavalry', archer: 'mountedArcher' } as const)[who] as Rider | undefined;
  if (rider && act === 'foot') { const R = bodyShape(rider); g.body('unit', rider, 'home', [R.r, R.hh, R.r], [0, R.r + R.hh, 0], 0, (t, a) => { a[8] = ANIM.strike + clamp(Math.max(0, t) / 1.2 % 1); }); }
  else if (rider) {
    const mount = MOUNTS[rider], R = bodyShape(rider), H = bodyShape(mount), sits = SEAT[mount as keyof typeof SEAT] + R.r + R.hh, fly = rider === 'griffinKnight' && act === 'go', /* elf-spear and elf-stab: his spear at somebody who stands and at somebody who lies there; elf-hit: he is struck */ armed = rider === 'griffinKnight' && (act === 'spear' || act === 'stab'), every = armed ? (act === 'stab' ? 66 : 60) / HZ : 1.2;
    const way: Anim = (t, a) => { const s = Math.max(0, t); if (act === 'die' && t > 1) return; if (act === 'charge') a[2] += s * 6 - 14; else if (act !== 'strike' && act !== 'die' && !armed && act !== 'hit') { a[2] += s * (fly ? 5 : 3.4) - 12; if (fly) a[1] += 2.6 * Math.min(1, Math.max(0, (s - 1) / 1.2)) * (1 - Math.max(0, Math.min(1, (s - 4) / 1.4))); } };
    const man = g.body('unit', rider, 'home', [R.r, R.hh, R.r], [0, sits, 0], 0, (t, a) => { way(t, a); const u = Math.max(0, t); a[8] = act === 'shoot' ? ANIM.shoot + clamp(u / 2.9 % 1) : act === 'strike' || armed && t >= 1 ? ANIM.strike + clamp((act === 'strike' ? u : t - 1) / every % 1) : act === 'charge' && u < 2.4 ? ANIM.wall + clamp(u / 1.6) : ANIM.leap; if (act === 'shoot') { a[4] = Math.sin(.55); a[6] = Math.cos(.55); }
      if (act === 'die' && t > 1) { const s = t - 1, y = Math.max(R.r + .02, sits + 1.3 * s - 4.9 * s * s); /* as a battle lets go of him */ a[0] += Math.min(.7, s) * 2.3 + .25 * clamp(s - .7); a[1] = y; const q = Math.min(1, s * 2); tip(a, [0, 0, 1], -1.57 * q); a[8] = ANIM.down; a[9] = 0; } });
    g.body('unit', mount, 'home', [H.r, H.hh, H.r], [0, H.r + H.hh, 0], 0, (t, a) => { way(t, a); const s = Math.max(0, t); a[8] = fly && s > .8 && s < 5.4 ? (s > 4 ? ANIM.work + .7 : ANIM.wall + (s < 2.2 ? .85 : .42)) : 0; }); if (act === 'die') { g.wound(1, man, 'body', 'arrow', { last: true }); g.at(1, 'down', man, [0, sits, 0]); }
    if (act === 'hit') for (const t of [1, 2.5]) { g.wound(t, man, 'body', 'cut'); g.at(t, 'hurt', man, [0, sits, .3]); }
    if (armed) {
      const low = act === 'stab', x = -1.45, z = 2.05, foe = g.man('axeman', 'raid', x, z, 215, low ? (_, a) => { tip(a, [1, 0, 0], -1.5); a[1] = .3; a[8] = ANIM.down; } : undefined), still = g.make().bodies.length - g.extra.length, slot = (id: string) => still + g.extra.findIndex(e => e.b.id === id);
      for (let t = 1; t < 9; t += every) g.blows.push({ tick: tickOf(t), from: slot(man), to: slot(foe), bash: false, result: 'windup', pos: [x, 1, z] });
    }
  }
  return g;
}

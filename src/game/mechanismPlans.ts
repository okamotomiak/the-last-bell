// One example trap for each page about the Trap designer in the field guide. They are ordinary parts, like the starter
// blueprints, so a player can open one, take it apart and change it. Raiders come from +z.
// tests/mechanism-guide.test.ts runs every one of them the way the designer's own Test button does.
import { fitGear, trestles, withGear, type Fitting, type Gear } from '../sim/fittings.ts';
import { knotAt, nextId, sizeOf, type Fastening, type Piece, type V3 } from '../sim/model.ts';
import type { Opponent } from './designerTest.ts';
import { starterPlans } from './starterPlans.ts';
import { tacklePlan } from './tackles.ts';
import type { TrapPlan } from './trapPlans.ts';

class Build {
  pieces: Piece[] = [];
  fastenings: Fastening[] = [];
  add(kind: Piece['kind'], x: number, y: number, z: number, more: Partial<Piece> = {}): Piece {
    const p: Piece = { id: nextId(kind, this.pieces), kind, x, y, z, yaw: 0, ...more };
    this.pieces.push(p);
    return p;
  }
  gear(k: Fitting, x: number, z: number, set: Partial<Gear> = {}, more: Partial<Piece> = {}): Piece {
    const p = withGear({ id: '', kind: 'post', x, y: 0, z, yaw: 0 }, k);
    p.id = nextId(p.kind, this.pieces);
    p.gear = { ...fitGear(k), ...set };
    Object.assign(p, more);
    if (more.y === undefined) p.y = +(sizeOf(p)[1] / 2).toFixed(6);
    this.pieces.push(p);
    return p;
  }
  join(a: Piece, b?: Piece, more: Partial<Fastening> = {}): Fastening {
    const f: Fastening = { id: 'joint-' + (this.fastenings.length + 1), a: a.id, b: b?.id ?? 'ground', kind: 'iron', ...more };
    this.fastenings.push(f);
    return f;
  }
  post(x: number, z: number, h = 3.6, w = 0.4): Piece {
    const p = this.add('post', x, h / 2, z, { cut: [w, h, w] });
    this.join(p);
    return p;
  }
  line(a: Piece, b: Piece, ka: V3, kb: V3, more: Partial<NonNullable<Fastening['cable']>> = {}): Fastening {
    const f: Fastening = { id: 'line-' + (this.fastenings.length + 1), a: a.id, b: b.id, kind: 'rope', cable: { a: ka, b: kb, ...more } };
    this.fastenings.push(f);
    return f;
  }
  /** Something that works every rope and device it is corded to. */
  trigger(k: Fitting, x: number, z: number, to: (Piece | Fastening)[], set: Partial<Gear> = {}, more: Partial<Piece> = {}): Piece {
    return this.gear(k, x, z, { ...set, cords: to.map((t) => ('a' in t ? { to: t.id, line: true as const } : { to: t.id })) }, more);
  }
  /** Two posts with a loaded deck hung between them. Returns the two ropes. */
  drop(z: number, stones = 2, high = 3): Fastening[] {
    const h = high + 1.2, deck = this.add('plank', 0, high, z, { cut: [2.5, 0.14, 1.1] });
    const ropes = [-1, 1].map((s) => this.line(this.post(s * 1.7, z, h), deck, [0, h / 2 - 0.15, 0], [s * 1.15, 0, 0]));
    for (let i = 0; i < stones; i++) this.add('stone', (i - (stones - 1) / 2) * 0.95, high + 0.32, z);
    return ropes;
  }
  /** A log hung from two posts, where it waits once it is pulled back. That is above head height, or raiders would walk round it. */
  hang(z: number, low = 2.05, back = 2.1): Piece {
    const log = this.add('beam', 0, low + 0.35, z - back, { cut: [2.5, 0.4, 0.4] });
    for (const s of [-1, 1]) this.line(this.post(s * 1.6, z, 3.6), log, [0, 1.65, 0], [s * 1.15, 0, 0]);
    return log;
  }
  /** The same log with two posts behind it. Returns the two ropes that hold it back. */
  swing(z: number, low = 2.05, back = 2.1): Fastening[] {
    const log = this.hang(z, low, back);
    return [-1, 1].map((s) => this.line(this.post(s * 1.6, z - 2 * back, 3), log, [0, log.y - 1.5, 0], [s * 1.15, 0, 0]));
  }
  /** The posts a raised track stands on, where the designer would put them. */
  track(cart: Piece): Piece {
    cart.y = +(sizeOf(cart)[1] / 2 + cart.gear!.drop!).toFixed(6);
    for (const [x, y, z] of trestles(cart)) this.join(this.add('post', +x.toFixed(6), y / 2, +z.toFixed(6), { yaw: cart.yaw, cut: [0.24, y, 0.24] }));
    return cart;
  }
  /** A deck that slopes down towards the middle of the path, with two posts under its high end. */
  slope(x: number, z: number, long: number, tilt: number, wide = 2.2): Piece {
    const a = (tilt * Math.PI) / 180, w = 0.2;
    const deck = this.add('plank', x, +((long / 2) * Math.sin(a) + 0.07 * Math.cos(a)).toFixed(6), z, { yaw: x < 0 ? 180 : 0, roll: tilt, cut: [long, 0.14, wide] });
    this.join(deck);
    for (const s of [-1, 1]) {
      const [px, py, pz] = knotAt(deck, [long / 2 - 0.3, -0.07, s * (wide / 2 - 0.25)]);
      this.join(this.post(px, pz, +(py - (w / 2) * Math.tan(a)).toFixed(3), w), deck);
    }
    return deck;
  }
  /** A deck standing on its end at x and leaning over the path. */
  lean(x: number, z: number, long: number, tilt: number): Piece {
    const a = (tilt * Math.PI) / 180;
    return this.add('plank', x + (long / 2) * Math.cos(a), +((long / 2) * Math.sin(a) + 0.07 * Math.cos(a)).toFixed(6), z, { roll: tilt, cut: [long, 0.14, 1.9] });
  }
  /** Two posts and a beam with something hung from it on one rope. Returns the rope. */
  gallows(load: Piece, half = 1.7): Fastening {
    const posts = [-half, half].map((s) => this.post(load.x + s, load.z, 3.8)), beam = this.add('beam', load.x, 4, load.z, { sawn: true, cut: [2 * half + 0.4, 0.4, 0.4] });
    for (const p of posts) this.join(p, beam);
    return this.line(beam, load, [0, -0.2, 0], [0, +(sizeOf(load)[1] / 2).toFixed(6), 0]);
  }
  /** Two oil casks, and a burning bolt from the side to light what they spill. */
  fire(): void {
    const casks = [-1, 1].map((s) => this.gear('pitch', s * 1.5, -0.2, {}, { yaw: -90 * s })), bow = this.gear('bow', -5.3, 0.6, { fireBolt: true, lowAim: true }, { yaw: 90 });
    this.trigger('trip', 0, 2, casks);
    this.trigger('trip', 0, 1.1, [bow]);
  }
  plan(name: string): TrapPlan {
    return { name, workshop: true, resetAfterRaid: true, pieces: this.pieces, fastenings: this.fastenings };
  }
}

export interface Example {
  plan: TrapPlan;
  /** what happens, in a sentence */
  hint: string;
  /** who the designer should send against it */
  opponent: Opponent;
}
const make: Record<string, () => Example> = {
  trip: () => {
    const b = new Build();
    b.trigger('trip', 0, 1.6, b.swing(0));
    return { plan: b.plan('Trip line log'), hint: 'The line lets go of the two rear ropes and the log swings into whoever crossed it.', opponent: 'scout' };
  },
  plate: () => {
    const b = new Build();
    b.trigger('plate', 0, 1.7, b.drop(0.4), { threshold: 65 });
    return { plan: b.plan('Falling stones'), hint: 'One step on the plate drops the whole deck.', opponent: 'scout' };
  },
  lever: () => {
    const b = new Build(), ropes = b.drop(1);
    b.trigger('lever', 1.2, -3.2, ropes);
    return { plan: b.plan('Lever drop'), hint: 'Nothing falls until one of your people pulls the lever.', opponent: 'scout' };
  },
  bow: () => {
    const b = new Build(), bows = [b.gear('bow', 0, -4), b.gear('bow', -3, 1.2, {}, { yaw: 90 })];
    b.trigger('trip', 0, 1.4, bows);
    return { plan: b.plan('Crossbow ambush'), hint: 'One trip line looses two bolts straight up the path.', opponent: 'scout' };
  },
  pitch: () => {
    const b = new Build();
    b.fire();
    return { plan: b.plan('Oil and flame'), hint: 'The first line spills the oil. The second sends a burning bolt into it.', opponent: 'squad' };
  },
  smokePot: () => {
    const b = new Build(), rope = b.gallows(b.add('stone', 2.6, 2.6, 0), 0.8);
    b.gear('smokePot', 2.6, 0);
    b.trigger('trip', 0, 1.6, [rope]);
    return { plan: b.plan('Smoke screen'), hint: 'The line drops a stone on the pot. The smoke hides the path from archers on both sides.', opponent: 'squad' };
  },
  brazier: () => {
    const b = new Build(), cask = b.gear('pitch', 0.8, -1);
    // Off to the side, where no raider's head is in the way of the coals.
    b.trigger('trip', 0, 1.4, [cask, b.gallows(b.gear('brazier', 1.4, 0.45, {}, { y: 2.9 }), 2.6)]);
    return { plan: b.plan('Falling fire'), hint: 'One line tips the oil and drops the brazier. The coals land in it a moment later.', opponent: 'squad' };
  },
  powderKeg: () => {
    const b = new Build(), bow = b.gear('bow', -3.4, -0.5, { fireBolt: true, lowAim: true }, { yaw: 90 });
    b.gear('powderKeg', 1.1, -0.5);
    b.trigger('trip', 0, 3.6, [bow]);
    return { plan: b.plan('Powder ambush'), hint: 'The burning bolt lights the barrel. Three seconds later it blows up beside whoever has come that far.', opponent: 'squad' };
  },
  alarm: () => {
    const b = new Build(), bell = b.gear('alarm', 3, 1.5), bows = [b.gear('bow', 0, -6), b.gear('bow', -3.4, 1.9, {}, { yaw: 90 })];
    b.trigger('plate', 0, 1.5, [bell, ...bows], { threshold: 250 }, { cut: [3, 0.09, 1.3] });
    return { plan: b.plan('Troll bell'), hint: 'Soldiers cross it unnoticed. A troll rings the bell and looses both bolts.', opponent: 'troll' };
  },
  contact: () => {
    const b = new Build(), bow = b.gear('bow', 3, -0.35, {}, { yaw: -90 }), cart = b.gear('cart', -2.6, -2.5, { travel: 2.5, stop: 2.5 });
    b.trigger('contact', -2.6, 0.86, [bow], {}, { y: 0.3 });
    b.trigger('trip', 0, 3.2, [cart]);
    return { plan: b.plan('Slow fuse'), hint: 'The cart takes a second to reach the switch. That gives the raider time to walk in front of the bow.', opponent: 'scout' };
  },
  cart: () => {
    const b = new Build(), cart = b.track(b.gear('cart', -4.2, 0, { drop: 1.5, travel: 6, stop: 6 }, { yaw: 90 }));
    b.add('stone', cart.x, cart.y + 0.28 + 0.25, 0, { yaw: 90 });
    b.trigger('trip', 0, 2.8, [cart]);
    return { plan: b.plan('Runaway cart'), hint: 'The cord holds the brake. Let go, the cart runs downhill across the path.', opponent: 'scout' };
  },
  slide: () => {
    const b = new Build(), wall = b.lean(-1.7, -1, 3.4, 65);
    b.join(wall, undefined, { hinge: true });
    const gate = b.gear('slide', -0.987, -1, { rail: 'left', travel: 2.6, stop: 2.4 }, { yaw: 90, cut: [0.6, 1.16, 0.2] });
    b.trigger('trip', 0, 3.2, [gate]);
    return { plan: b.plan('Wall on a sliding prop'), hint: 'The gate is all that holds the heavy deck up. It slides out sideways and the deck comes down across the path.', opponent: 'scout' };
  },
  water: () => {
    const b = new Build(), water = [-1.7, 1.7].map((x) => b.gear('water', x, -3.1));
    b.fire();
    for (const x of [-2.2, -1.75, -1.3, 1.3, 1.75, 2.2]) b.post(x, -1.4, 2);
    b.trigger('lever', 2.6, -5, water);
    return { plan: b.plan('Fire and water'), hint: 'Your lever tips the water. Pull it once the fence is burning and the fire goes out.', opponent: 'squad' };
  },
  chain: () => {
    const b = new Build(), posts = [-1.7, 1.7].map((x) => b.post(x, 0, 3.8)), beam = b.add('beam', 0, 4, 0, { sawn: true, cut: [3.8, 0.4, 0.4] });
    for (const p of posts) b.join(p, beam);
    const block = b.add('block', 0, 2.65, 0, { cut: [1.4, 0.9, 0.8] });
    b.trigger('trip', 0, 0.8, [b.line(beam, block, [0, -0.2, 0], [0, 0.45, 0], { material: 'chain' })]);
    return { plan: b.plan('Great stone drop'), hint: 'A rope would snap under this stone. The iron chain holds it until the line is crossed.', opponent: 'scout' };
  },
  sand: () => {
    const b = new Build(), posts = [-1.7, 1.7].map((x) => b.post(x, 0, 3.8)), beam = b.add('beam', 0, 4, 0, { sawn: true, cut: [3.8, 0.4, 0.4] });
    for (const p of posts) b.join(p, beam);
    const stone = b.add('stone', 0, 2.8, 0);
    b.add('sand', 0, 0.15, 0);
    b.trigger('trip', 0, 0.95, [b.line(beam, stone, [0, -0.2, 0], [0, 0.25, 0])]);
    return { plan: b.plan('Stone over sand'), hint: 'The stone hits the raider first and then sinks into the sand. It stays whole, so it can be hung up again.', opponent: 'scout' };
  },
  pulley: () => {
    const b = new Build(), posts = [-2.4, 2.4].map((x) => b.post(x, 0, 4, 0.5)), beam = b.add('beam', 0, 4.25, 0, { sawn: true, cut: [5.2, 0.5, 0.5] });
    for (const p of posts) b.join(p, beam);
    const block = b.add('block', 0, 2.75, 0, { cut: [0.9, 0.7, 0.7] }), hold = b.post(3.8, 0, 1.4);
    const rope = b.line(hold, block, [0, 0.5, 0], [0, 0.35, 0], { via: { id: beam.id, point: [2.5, -0.25, 0] }, more: [{ id: beam.id, point: [0, -0.25, 0] }] });
    b.trigger('trip', 0, 0.8, [rope]);
    return { plan: b.plan('Stone on a side rope'), hint: 'The rope runs over two wheels, so the stone hangs over the path and its catch sits off to the side.', opponent: 'scout' };
  },
  tackle: () => ({ plan: tacklePlan('luff'), hint: 'The raider lets go of the small stone. Three ropes share the great stone, so the small one lifts it, though it weighs two and a half times as much.', opponent: 'scout' }),
  ring: () => {
    const b = new Build(), log = b.hang(0), hold = b.post(0, -4.2, 3), left: V3 = [-1.15, log.y, log.z];
    // The rope runs from the post to the left end. Close to the post, a second rope is tied to it and runs to the right end.
    const from: V3 = [0, log.y, hold.z], t = 0.15, at = from.map((v, i) => +(v + (left[i] - v) * t).toFixed(6)), up: V3 = [0, log.y - 1.5, 0];
    const join = b.gear('ring', at[0], at[2], {}, { y: at[1] }), rope = b.line(hold, join, up, [0, 0, 0]);
    for (const s of [-1, 1]) b.line(join, log, [0, 0, 0], [s * 1.15, 0, 0]);
    b.trigger('trip', 0, 1.6, [rope]);
    return { plan: b.plan('Log on a forked rope'), hint: 'One rope forks to both ends of the log, so a single cord lets go of all of it.', opponent: 'scout' };
  },
  spikes: () => {
    const b = new Build(), deck = b.add('plank', 0, 2.9, 0.4, { cut: [2.5, 0.05, 1.3], spikes: 4 });
    const ropes = [-1, 1].map((s) => b.line(b.post(s * 1.7, 0.4, 4.4), deck, [0, 2.05, 0], [s * 1.15, 0, 0]));
    b.trigger('trip', 0, 1.7, ropes);
    return { plan: b.plan('Spiked deck'), hint: 'A thin deck falls with iron points underneath. Without them the raider only gets a bump.', opponent: 'scout' };
  },
  hinge: () => {
    const b = new Build(), long = 3.4, wall = b.lean(-1.7, 0, long, 65);
    b.join(wall, undefined, { hinge: true });
    const post = b.post(-2.4, 0, 3.6);
    b.trigger('trip', 0, 2.2, [b.line(post, wall, [0, 1.65, 0], [long / 2 - 0.2, 0, 0])]);
    return { plan: b.plan('Falling wall'), hint: 'The deck turns on a hinge at its foot. When the rope lets go, it slams down across the path.', opponent: 'scout' };
  },
  signal: () => {
    const b = new Build(), hold = b.swing(0), bell = b.gear('alarm', 2.6, 1.2), bow = b.gear('bow', 0, -4.4);
    b.trigger('plate', 0, 1.6, [...hold, bell, bow], { threshold: 65 }, { cut: [2, 0.09, 1] });
    return { plan: b.plan('One step, three traps'), hint: 'One plate has three cords, so one step swings the log, rings the bell and looses the bolt.', opponent: 'scout' };
  },
  bear: () => ({ plan: starter('Bear pen'), hint: 'The line opens the gate and the bear does the rest.', opponent: 'squad' }),
  dog: () => ({ plan: starter('War dog kennel'), hint: 'One line opens the gate for three dogs.', opponent: 'troll' }),
  wire: () => ({ plan: starter('Dropping platform'), hint: 'One red wire lets out both ropes at once.', opponent: 'scout' }),
};
function starter(name: string): TrapPlan {
  return structuredClone(starterPlans().find((s) => s.plan.name === name)!.plan);
}
export const EXAMPLES: Record<string, Example> = Object.fromEntries(Object.entries(make).map(([id, f]) => [id, f()]));

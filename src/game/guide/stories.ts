import { HZ, SETTLE, type EvType, type SimEvent } from '../../sim/tune.ts';

export type StoryPanel = {
  image: string;
  label: string;
  hint: string;
  event: EvType;
  lead: number;
  subject?: string;
};
type Story = readonly [StoryPanel, StoryPanel, StoryPanel];

// Each illustration jumps to the real recording. A lead is in seconds before
// the event, so the build-up remains visible even if the scenario changes.
const frame = (art: string, label: string, hint: string, event: EvType, lead: number, subject?: string): StoryPanel => ({
  image: '/ui/' + (art.includes('/') ? art : 'guide/story/' + art) + '.webp', label, hint, event, lead, subject,
});
const trip = frame('guide/bear/trip', 'Trip the line', 'A raider catches the low cord stretched across the path.', 'trap', 1);
const plate = frame('plate', 'Step on plate', 'The load on the board reaches the trigger weight.', 'trap', 1);
const lift = frame('guide/bear/open', 'Gate opens', 'The line starts the winch. Keep the opening clear.', 'gate', .1);
const release = frame('loose', 'Rope lets go', 'The catch releases the rope holding the load.', 'release', .2);
const stone = frame('break', 'Stone breaks', 'The block hits the ground hard enough to split.', 'fracture', .2, 'stone');
const swing = frame('swing', 'Log swings', 'The log sweeps through the crossing at chest height.', 'down', .48);
const cart = frame('cart', 'Cart rolls', 'The brake comes off and the loaded cart picks up speed.', 'gate', .1);
const fire = frame('fire', 'Oil ignites', 'The burning slick spreads fire to anyone standing in it.', 'ignite', .08);
const bolt = frame('build/bow', 'Bolts fly', 'The catch lets the crossbows fire straight up the lane.', 'fired', .38);
const strike = frame('shield', 'Bolt hits', 'Watch the bolt reach the raider in the crossing.', 'hurt', .08);
const lever = frame('flag', 'Call for help', 'A defender has to reach the lever before anything moves.', 'order', .45);

export const stories: Record<string, Story> = {
  caltrops: [
    frame('walk', 'Raiders enter', 'The front rank walks onto the scattered points.', 'trap', 1.45),
    frame('build/caltrops', 'Points catch', 'Each raider can take one wound from these spikes.', 'hurt', .26),
    frame('slow', 'March slows', 'Watch the wounded raiders fall behind.', 'trap', -.42),
  ],
  pit: [
    frame('cover', 'Hidden pit', 'The lid hides the drop from approaching raiders.', 'trap', 1.65),
    frame('caught', 'Two fall in', 'The pit catches the first two raiders to cross the lid.', 'trap', .24),
    frame('raider', 'Next one passes', 'Once both spaces are full the rest can cross.', 'trap', -.68),
  ],
  moat: [
    frame('moat', 'Road ends', 'The water blocks the only way through the pass.', 'muster', 0),
    frame('bundle', 'Bring bundles', 'Raiders throw bundles into the same section of the ditch.', 'breach', 5.5),
    frame('crossing', 'Path opens', 'Once they fill a section, the others can walk across.', 'breach', .52),
  ],
  snare: [
    frame('walk', 'Step inside', 'A raider steps into the loop.', 'trap', 1.45),
    frame('snared', 'Loop closes', 'The rope catches the ankle and holds the raider still.', 'trap', .33),
    frame('aim', 'Archer fires', 'A defender has time to line up another shot.', 'hurt', -.35),
  ],
  oil: [
    frame('oil', 'Oil slick', 'The oil lies in the path before the first burning arrow arrives.', 'fall', 1.36),
    frame('slip', 'Raider slips', 'Even before it burns, oil can take a raider off his feet.', 'fall', .26),
    frame('fire', 'Slick burns', 'A fire arrow lights the whole patch of oil.', 'hurt', .12),
  ],
  logroll: [
    trip, frame('build/logroll', 'Rack opens', 'All three logs come free together.', 'trap', .26),
    frame('logs', 'Logs roll', 'The narrow lane leaves the raiders little room to turn aside.', 'down', .09),
  ],
  rocks: [
    frame('axe', 'Axes strike', 'Axemen stop to chop at the posts below the deck.', 'chop', .65),
    frame('units/guard', 'Guard tips', 'A guard stands behind the pile and pushes one rock at a time.', 'drop', .78),
    frame('rock', 'Rock falls', 'The boulder drops over the edge onto the attackers.', 'hurt', .48),
  ],
  trip: [trip, release, swing],
  plate: [plate, release, frame('drop', 'Stones fall', 'The whole deck comes down on the crossing.', 'hurt', .35)],
  lever: [lever, frame('lever', 'Pull the lever', 'The defender pulls the lever and releases the deck.', 'trap', .26), stone],
  bow: [trip, bolt, strike],
  pitch: [trip, frame('oil', 'Oil spills', 'The first line tips the cask. A second line fires a burning bolt.', 'shift', .3), fire],
  smokePot: [trip, frame('build/stone', 'Stone falls', 'The stone falls straight onto the clay pot.', 'shift', .36),
    frame('smoke', 'Smoke spreads', 'Smoke from the broken pot blocks archers on both sides.', 'smoulder', .12)],
  brazier: [trip, frame('coals', 'Coals fall', 'The same cord drops the brazier and tips an oil cask.', 'release', .14), fire],
  powderKeg: [frame('build/bow', 'Bolt flies', 'The crossbow sends a burning bolt into the barrel.', 'fired', .7),
    frame('build/powderKeg', 'Fuse lights', 'The burning fuse gives the raiders time to move closer.', 'ignite', .1),
    frame('burst', 'Barrel bursts', 'The blast reaches both sides. Keep your people clear.', 'blast', .42)],
  alarm: [frame('plate', 'Troll steps', 'The heavy troll presses a plate set to ignore lighter troops.', 'trap', 1.1),
    frame('bell', 'Alarm rings', 'The flag goes up as the crossbows fire.', 'trap', .32, 'merlon'), strike],
  contact: [trip, cart, frame('switch', 'Switch trips', 'When the wheel reaches the switch, the crossbow fires.', 'fired', .5)],
  cart: [trip, cart, frame('build/cart', 'Cart strikes', 'The cart crosses the path just as the raider arrives.', 'fall', .53)],
  slide: [trip, frame('slide', 'Prop slides', 'The sliding gate pulls sideways from under the platform.', 'gate', .16),
    frame('slam', 'Deck drops', 'The unsupported deck crashes across the path.', 'shift', .18)],
  water: [frame('fence', 'Fence burns', 'Watch the burning oil spread fire to the fence.', 'ignite', .55, 'post'),
    lever, frame('water', 'Water spills', 'The casks tip and water puts out the fire below.', 'doused', .4)],
  chain: [trip, frame('chain', 'Chain releases', 'The iron chain holds the great stone until the line trips.', 'release', .25),
    frame('break', 'Stone shatters', 'The block breaks apart on the hard ground.', 'fracture', .28)],
  sand: [trip, release, frame('sand', 'Sand cushions', 'Sand catches the stone after it hits the raider. The stone stays whole.', 'trap', .42, 'sand')],
  pulley: [trip, frame('pulley', 'Rope runs', 'Two wheels let the catch sit safely off to the side.', 'release', .25),
    frame('break', 'Stone falls', 'The weight drops straight down over the crossing.', 'down', .13)],
  tackle: [trip, frame('tackle', 'Weight drops', 'The small counterweight pulls on three supporting strands.', 'release', .15),
    frame('lift', 'Block rises', 'Three strands lift a block heavier than the falling counterweight.', 'release', -.27)],
  ring: [trip, frame('fork', 'Fork releases', 'The rope join releases both ends of the log at once.', 'release', .2), swing],
  spikes: [trip, frame('spikes', 'Points drop', 'The deck falls with its points facing down.', 'shift', .33),
    frame('burst', 'Spikes hit', 'The iron points turn a light bump into a deep wound.', 'hurt', .11)],
  hinge: [trip, frame('hinge', 'Wall pivots', 'The hinge keeps the foot of the wall in place as it tips.', 'shift', .44),
    frame('slam', 'Wall lands', 'The deck lands flat across the crossing.', 'fall', .25)],
  signal: [plate, frame('bell', 'Alarm & bolt', 'The same plate rings the alarm, fires the crossbow and releases the log.', 'fired', .24), swing],
  bear: [trip, lift, frame('guide/bear/charge', 'Bear charges', 'The bear goes for the nearest person it can reach, even a guard.', 'hurt', 1.6, 'footman')],
  dog: [trip, lift, frame('hound', 'Pack hunts', 'Dogs released together form a pack and go after the troll.', 'hurt', 2.8, 'troll')],
  wire: [frame('build/wire', 'Cross the wire', 'A single red wire controls both ropes.', 'order', 1),
    frame('spool', 'Ropes run', 'Both ropes pay out together and the weight drops.', 'order', .12), stone],
};
export function storyCue(panel: StoryPanel, events: readonly SimEvent[]) {
  const event = events.find(e => e.type === panel.event && (!panel.subject || e.id.startsWith(panel.subject + '-')));
  return event ? Math.max(SETTLE, event.tick - Math.round(panel.lead * HZ)) : undefined;
}

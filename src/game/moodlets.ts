import { isBow, kindName } from '../sim/model.ts';
import { CAPTAIN_RADIUS, closeToFire, combatMood, type Fear } from '../sim/morale.ts';
import { HZ, QQ, QS, STRIDE, type BodyMeta } from '../sim/tune.ts';
import { tires, windOf } from '../sim/wind.ts';
import { caughtKnife, partName, type Wound } from '../sim/wounds.ts';
import { alive, fearAt, fireLevel, frameAt, indexOf, moodAt, noteAt, placeAt, windAt, type Recording } from './recording.ts';
import { injuriesAt } from './condition.ts';
import { humanName } from './names.ts';

// Columns and rows in the dedicated moodlet sheet. The title always explains
// the symbol, even if a player can't distinguish the colours or load the art.
export const signs = {
  calm:       [0, 0, 'Calm', 'good'],
  happy:      [1, 0, 'Happy', 'good'],
  focused:    [2, 0, 'Focused', 'good'],
  determined: [3, 0, 'Determined', 'good'],
  inspired:   [4, 0, 'Inspired', 'good'],

  worried:    [0, 1, 'Worried', 'warm'],
  scared:     [1, 1, 'Scared', 'bad'],
  terrified:  [2, 1, 'About to run', 'bad'],
  fleeing:    [3, 1, 'Running away', 'bad'],
  hiding:     [4, 1, 'Hiding', 'warm'],

  fire:       [0, 2, 'Scared of fire', 'bad'],
  bucket:     [1, 2, 'Fighting fire', 'warm'],
  dizzy:      [2, 2, 'Dizzy', 'warm'],
  relieved:   [3, 2, 'Relieved', 'good'],
  zombie:     [4, 2, 'No fear', 'warm'],

  limp:       [0, 3, 'Limping', 'warm'],
  legs:       [1, 3, 'Both legs hurt', 'bad'],
  arm:        [2, 3, 'Hurt arm', 'warm'],
  head:       [3, 3, 'Head injury', 'warm'],
  chest:      [4, 3, 'Chest injury', 'warm'],
} as const;

export type MoodIcon = keyof typeof signs;
function thought(icon: MoodIcon, text: string, title: string = signs[icon][2]) {
  return { icon, title, tone: signs[icon][3], text };
}
export type Moodlet = ReturnType<typeof thought>;

// Only inspect the selected person's surroundings. Read the actual frame, so
// extinguished oil, sunken timber and a moving gate all follow the picture.
function surroundings(r: Recording, b: BodyMeta, tick: number) {
  const fi = frameAt(r, tick), f = r.frames[fi], p = placeAt(r, b.slot, fi);
  let fire = false, captain = false;
  if (!p) return { fire, captain };
  for (let s = 0; s < f.n; s++) {
    const other = r.bodies[s];
    if (!other || s === b.slot || !alive(other, tick)) continue;
    if (other.kind === 'unit') {
      if (!b.side || other.side !== b.side || other.type !== 'captain' || captain || (indexOf(r).down.get(other.id) ?? Infinity) <= tick) continue;
      const q = placeAt(r, s, fi)!;
      const state = noteAt(r, other.id, tick)?.state;
      captain = !['fallen', 'recovering', 'climb', 'retreat', 'hesitate', 'regroup', 'down'].includes(state ?? '') && Math.hypot(p[0] - q[0], p[2] - q[2]) < CAPTAIN_RADIUS;
      continue;
    }
    const o = s * STRIDE, a = f.xf;
    if (fire || fireLevel(other.kind, a[o + 8] / QS) <= .03) continue;
    // Distance to the nearest face, not the middle of a long beam.
    const q = placeAt(r, s, fi)!;
    fire = closeToFire([p[0]-q[0], p[1]-q[1], p[2]-q[2]],
      [a[o+3]/QQ, a[o+4]/QQ, a[o+5]/QQ, a[o+6]/QQ], other.dims);
  }
  return { fire, captain };
}

function cause(w: Wound) {
  if (w.part === 'shield') return '';
  const at = partName(w.part, 'person').toLowerCase().replace('leg', w.how === 'spike' ? 'foot' : 'leg');
  if (w.old) return 'a bandaged ' + at;
  return {
    arrow: 'a massive arrow in the ', bolt: 'a crossbow bolt in the ', cut: 'a nasty cut on the ',
    blow: 'a hard hit to the ', burn: 'a burn on the ', spike: 'an iron spike in the ',
  }[w.how] + at;
}

function aches(wounds: Wound[], who: string, type: BodyMeta['type']) {
  const leg = wounds.findLast(w => w.part.startsWith('leg'));
  const arm = wounds.findLast(w => w.part.startsWith('arm'));
  if (leg) {
    const both = wounds.some(w => w.part.startsWith('leg') && w.part !== leg.part);
    if (both) return thought('legs', who + ' can barely walk. Every step hurts.');
    return thought('limp', who + ' is slowed by ' + cause(leg) + '.');
  }
  if (arm) {
    const task = type === 'archer' || type === 'longbow' || type === 'bowman' || type === 'orcbow' ? 'draw the bow' : type === 'crossbow' ? 'reload' :
      type === 'villager' || type === 'crew' || type === 'mason' ? 'grip tools' : 'swing';
    return thought('arm', who + ' struggles to ' + task + ' with ' + cause(arm) + '.');
  }
  const hit = wounds.findLast(w => w.part !== 'shield');
  if (!hit) return;
  if (hit.part === 'head' && !hit.old && (hit.how === 'arrow' || hit.how === 'bolt')) {
    return thought('head', who + ' felt that ' + hit.how + ' rattle the helmet.');
  }
  return thought(hit.part === 'head' ? 'head' : 'chest', who + ' has ' + cause(hit) + '.');
}

const shaken: Record<Fear, string> = {
  hurt: 'getting hurt', fall: 'being knocked down', others: 'seeing others go down', captain: 'losing the captain',
  arrows: 'arrows flying close by', stones: 'stones flying close by', fire: 'burning oil', breaking: 'things breaking apart nearby', engine: 'a siege engine being wrecked nearby', beast: 'a zombie bear close by',
};

/** What goes through the mind of a creature. It is the rider who worries. */
const BEASTS: Record<string, [MoodIcon, string, string?]> = {
  warhorse: ['calm', 'It has done this before. It listens to the knees of its rider.'], bayHorse: ['calm', 'It keeps its stride and lets the archer do the work.'],
  griffin: ['calm', 'It watches the field for a crowd to land on.'], giantEagle: ['calm', 'It stays until the wave is over, and then it flies home.'],
  batSwarm: ['zombie', 'All it wants is to be somewhere darker.'], harpy: ['zombie', 'It is looking for somebody who stands alone.'], wyvern: ['zombie', 'It is hungry, and people who work engines cannot run.'],
};
/** Read the same morale thresholds as combat, using only the selected replay tick. */
export function moodletsAt(r: Recording, b: BodyMeta, tick: number, wounds = injuriesAt(r, b.id, tick)): Moodlet[] {
  if (b.kind !== 'unit' || !alive(b, tick) || (indexOf(r).down.get(b.id) ?? Infinity) <= tick) return [];
  const note = noteAt(r, b.id, tick), state = note?.state;
  if (state === 'down') return [];
  if (b.type === 'zombie') return [thought('zombie', 'This zombie is only thinking about dinner.')];
  if (b.type === 'zombear') return [thought('zombie', 'It smells somebody alive. Nothing else matters to it.')];
  const beast = BEASTS[b.type ?? '']; if (beast) return [thought(...beast)];
  if (b.type === 'golem') return [thought('zombie', 'Stone does not feel fear. It walks until its core goes dark.')];
  if (b.type === 'dornak') return [state === 'retreat'
    ? note!.reason.startsWith('Charging') ? thought('worried', 'That hurt. The Dornak turns on whoever did it.', 'Angry') : thought('fleeing', 'Nobody drives the Dornak any more. It wants grass and quiet.', 'Going home')
    : indexOf(r).wounds.get(b.id)?.some(w => w.tick <= tick && tick - w.tick < 4 * HZ) ? thought('scared', 'The Dornak is in pain and frightened. That makes it more dangerous.', 'In pain') : thought('calm', 'A gentle grazer that goes where its riders lead it.', 'Led by its riders')];
  const name = humanName(b), who = name?.split(' ')[0] ?? 'This ' + (b.type ? kindName(b.type).toLowerCase() : 'fighter');
  const nerve = moodAt(r, b.id, tick), raid = b.side === 'raid', { fire, captain } = surroundings(r, b, tick);
  const list: Moodlet[] = [], fear = fearAt(r, b.id, tick), why = fear ? 'Shaken by ' + shaken[fear] + '. ' : '';
  const bucket = fire && note?.reason.startsWith('Throwing water');
  // Fire explains ordinary fear. Keep an impending or actual retreat visible alongside it.
  const afraidOfFire = fire && !bucket;
  const mood = combatMood(nerve, raid, afraidOfFire, captain);
  if (raid && state === 'retreat') list.push(thought('fleeing', why + who + ' has had enough and is heading for the exit.'));
  else if (state === 'hesitate') list.push(thought('scared', why + who + ' ducks and takes a moment to recover.', 'Hesitating'));
  else if (state === 'regroup') list.push(thought('worried', why + who + ' is trying to get back alongside an ally.', 'Regrouping'));
  else if (mood === 'terrified') list.push(thought('terrified', why + who + ' hesitates and looks for a way out.'));
  else if (!afraidOfFire && mood === 'scared') list.push(thought('scared', why + who + (raid ? ' hesitates and misses more often.' : ' hesitates but will stand fast.')));
  else if (mood === 'worried') list.push(thought('worried', why + who + ' is a little slower to attack.'));
  else if (mood === 'inspired' && state !== 'fallen' && state !== 'recovering') {
    list.push(thought('inspired', who + ' attacks faster and more accurately near the captain.'));
  }
  if (bucket) list.push(thought('bucket', who + ' is putting out the flames, one bucket at a time.'));
  else if (afraidOfFire) list.push(thought('fire', who + (state === 'retreat' ? ' wants to get away from the flames.' : ' struggles to fight near the flames.')));
  else if (state === 'hide') list.push(thought('hiding', who + ' wants four walls between here and the raiders.'));
  else if (state === 'fallen' || state === 'recovering') list.push(thought('dizzy', who + ' is seeing stars after that fall.'));
  else if (tires(b) && windOf(windAt(r, b, tick) ?? 1) === 'spent') list.push(thought('dizzy', who + (b.type === 'pikeman' ? ' can hardly lift the pike. It will not stop a charge.' : ' can hardly lift an arm, and misses often.'), 'Exhausted'));
  const hurt = name && aches(wounds, who, b.type);
  if (hurt) list.push(hurt);
  if (nerve > .5 && state !== 'retreat' && !fire && !hurt && state !== 'hide' && state !== 'fallen' && state !== 'recovering') {
    const block = wounds.findLast(w => w.part === 'shield' && tick - w.tick < 4 * HZ);
    if (block) list.push(thought('relieved', who + ' owes that shield a pint. It caught ' + (caughtKnife(block) ? 'a knife.' : 'an arrow.')));
  }
  if (!list.length && r.moods) {
    if (note?.reason === 'Waiting for work') list.push(thought('calm', who + ' is perfecting the art of looking busy.'));
    else if (state === 'work' && note?.reason.startsWith('Working at Woodcutters')) list.push(thought('happy', who + ' likes the smell of fresh sawdust.'));
    else if (state === 'capture') list.push(thought('determined', who + ' can almost hear that bell ringing.'));
    else if (state === 'climb') list.push(thought('determined', who + ' is taking it one rung at a time.'));
    else if (isBow(b.type) && state === 'shoot') list.push(thought('focused', who + ' has a steady aim.'));
    else if (state === 'guard' && b.type === 'guard') list.push(thought('calm', who + ' reckons the bell is in good hands.'));
    else list.push(thought('calm', who + (name ? ' has both nerves and breakfast under control.' : ' shows no fear.')));
  }
  return list;
}

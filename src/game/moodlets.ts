import { isBow } from '../sim/model.ts';
import { rot } from '../sim/math.ts';
import { HZ, QQ, QS, STRIDE, type BodyMeta } from '../sim/tune.ts';
import { partName, type Wound } from '../sim/wounds.ts';
import { alive, fireLevel, frameAt, indexOf, moodAt, noteAt, placeAt, type Recording } from './recording.ts';
import { injuriesAt } from './condition.ts';
import { humanName } from './names.ts';

export type Moodlet = { icon: string; tone: 'good' | 'warm' | 'bad'; title: string; text: string };
const thought = (icon: string, tone: Moodlet['tone'], title: string, text: string): Moodlet => ({ icon, tone, title, text });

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
      if (b.side !== 'raid' || other.type !== 'captain' || captain || (indexOf(r).down.get(other.id) ?? Infinity) <= tick) continue;
      const q = placeAt(r, s, fi)!;
      const state = noteAt(r, other.id, tick)?.state;
      captain = !['fallen', 'recovering', 'climb', 'retreat', 'down'].includes(state ?? '') && Math.hypot(p[0] - q[0], p[2] - q[2]) < 6;
      continue;
    }
    const o = s * STRIDE, a = f.xf;
    if (fire || fireLevel(other.kind, a[o + 8] / QS) <= .03) continue;
    // Distance to the nearest face, not the middle of a long beam.
    const q = placeAt(r, s, fi)!;
    const d = rot([-a[o+3]/QQ, -a[o+4]/QQ, -a[o+5]/QQ, a[o+6]/QQ], [p[0]-q[0], p[1]-q[1], p[2]-q[2]]);
    fire = Math.hypot(...d.map((v, i) => Math.max(0, Math.abs(v) - other.dims[i] / 2))) < 3.5;
  }
  return { fire, captain };
}

function cause(w: Wound) {
  if (w.part === 'shield') return '';
  const at = partName(w.part, 'person').toLowerCase().replace('leg', w.how === 'spike' ? 'foot' : 'leg');
  if (w.old) return 'a bandaged ' + at;
  return {
    arrow: 'a massive arrow in the ', bolt: 'a crossbow bolt in the ', cut: 'a nasty cut on the ',
    blow: 'a clout to the ', burn: 'a burn on the ', spike: 'an iron spike in the ',
  }[w.how] + at;
}

function aches(wounds: Wound[], who: string, type: BodyMeta['type']) {
  const leg = wounds.findLast(w => w.part.startsWith('leg'));
  const arm = wounds.findLast(w => w.part.startsWith('arm'));
  if (leg) {
    const both = wounds.some(w => w.part.startsWith('leg') && w.part !== leg.part);
    return both ? thought('healer', 'bad', 'Hobbled', who + ' can barely walk. Both legs are hurt.')
      : thought('healer', 'warm', leg.how === 'arrow' && !leg.old ? 'Pincushion' : 'Bad leg', who + ' is limping thanks to ' + cause(leg) + '.');
  }
  if (arm) {
    const task = type === 'archer' || type === 'bowman' ? 'draw the bow' : type === 'crossbow' ? 'reload' :
      type === 'villager' || type === 'crew' || type === 'mason' ? 'get a grip' : 'swing';
    return thought('healer', 'warm', 'Sore arm', who + ' struggles to ' + task + ' with ' + cause(arm) + '.');
  }
  const hit = wounds.findLast(w => w.part !== 'shield');
  if (!hit) return;
  if (hit.part === 'head' && !hit.old && (hit.how === 'arrow' || hit.how === 'bolt')) {
    return thought('healer', 'warm', 'Ears ringing', who + ' felt that ' + hit.how + ' rattle the helmet.');
  }
  return thought('healer', 'warm', 'Sore', who + ' is nursing ' + cause(hit) + '.');
}

/** Current feelings, not new attack or movement modifiers. Nothing here draws
 * randomness or reads the wall clock. Healing and old wounds use the chart's list. */
export function moodletsAt(r: Recording, b: BodyMeta, tick: number, wounds = injuriesAt(r, b.id, tick)): Moodlet[] {
  if (b.kind !== 'unit' || !alive(b, tick) || (indexOf(r).down.get(b.id) ?? Infinity) <= tick) return [];
  const note = noteAt(r, b.id, tick), state = note?.state;
  if (state === 'down') return [];
  if (b.type === 'zombie') return [thought('people', 'warm', 'Mindless', 'No fear. No plans for supper beyond the obvious.')];
  const name = humanName(b), who = name?.split(' ')[0] ?? 'This ' + (b.type || 'fighter');
  const nerve = moodAt(r, b.id, tick), raid = b.side === 'raid', { fire, captain } = surroundings(r, b, tick);
  const list: Moodlet[] = [];
  if (raid && state === 'retreat') list.push(thought('fall', 'bad', 'Panicked', who + ' has had enough and is running for it.'));
  else if (nerve <= .25 && raid) list.push(thought('warn', 'bad', 'Breaking', who + ' is close to turning tail.'));
  else if (nerve <= .5) list.push(thought('warn', 'bad', 'Shaken', who + (raid ? ' is losing heart.' : ' is rattled but will stand fast.')));
  else if (nerve <= .75) list.push(thought('eye', 'warm', 'Uneasy', who + ' is getting twitchy.'));
  if (fire) {
    const bucket = note?.reason.startsWith('Throwing water');
    list.push(thought('fire', 'bad', bucket ? 'Braving the heat' : 'Spooked',
      who + (bucket ? ' is fighting the flames, one bucket at a time.' : ' is scared of the nearby fire.')));
  } else if (state === 'hide') list.push(thought('house', 'warm', 'Alarmed', who + ' wants four walls between here and the raiders.'));
  else if (state === 'fallen' || state === 'recovering') list.push(thought('fall', 'warm', 'Dazed', who + ' is seeing stars after that fall.'));
  const hurt = name && aches(wounds, who, b.type);
  if (hurt) list.push(hurt);
  if (nerve > .5 && state !== 'retreat' && !fire && !hurt && state !== 'hide' && state !== 'fallen' && state !== 'recovering') {
    if (wounds.some(w => w.part === 'shield' && tick - w.tick < 4 * HZ)) {
      list.push(thought('shield', 'good', 'Relieved', who + ' owes that shield a pint. It caught an arrow.'));
    } else if (captain) list.push(thought('captain', 'good', 'Reassured', who + ' takes heart from the captain nearby.'));
  }
  if (!list.length && r.moods) {
    if (note?.reason === 'Waiting for work') list.push(thought('timer', 'good', 'At ease', who + ' is perfecting the art of looking busy.'));
    else if (state === 'work' && note?.reason.startsWith('Working at Woodcutters')) list.push(thought('lumber', 'good', 'Content', who + ' likes the smell of fresh sawdust.'));
    else if (state === 'capture') list.push(thought('bell', 'good', 'Determined', who + ' can almost hear that bell ringing.'));
    else if (state === 'climb') list.push(thought('ladder', 'good', 'Focused', who + ' is concentrating on the next rung.'));
    else if (isBow(b.type) && state === 'shoot') list.push(thought('target', 'good', 'Focused', who + ' has a steady aim.'));
    else if (state === 'guard' && b.type === 'guard') list.push(thought('guard', 'good', 'Steady', who + ' reckons the bell is in good hands.'));
    else list.push(thought('hold', 'good', 'Steady', who + (name ? ' has both nerves and breakfast under control.' : ' shows no fear.')));
  }
  return list;
}
